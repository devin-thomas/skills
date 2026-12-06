import { createHash } from 'node:crypto';
import { dirname, join, resolve, sep } from 'node:path';
import { materializeSkill, resolveClosure, validateCatalog } from '../catalog/index.js';
import type { CatalogBundle, CatalogEntry, CatalogSnapshot, SourceChannel } from '../catalog/types.js';
import type {
  EnginePorts,
  InstallRequest,
  InstallState,
  ManagedFileReceipt,
  TransactionJournal,
  ManagedSkillReceipt,
  OperationResult,
  RetiredRootOutcome,
} from './types.js';

const EMPTY_STATE: InstallState = { version: 1, roots: [], rootChannels: {}, skills: {} };
const MAX_JOURNAL_BACKUP_BYTES = 40 * 1024 * 1024;

export async function installSkills(request: InstallRequest, ports: EnginePorts): Promise<OperationResult> {
  if (request.requestedIds.length === 0) throw new Error('At least one skill ID is required');
  return ports.lock.withLock(request.stateKey, async () => {
    validateRequest(request);
    await recoverInterruptedTransaction(request, ports);
    const previous = await loadState(ports, request.stateKey);
    const retiredIds = new Set(request.retiredIds ?? []);
    for (const id of request.requestedIds) if (retiredIds.has(id)) throw new Error(`Retired skill cannot be installed: ${id}`);
    const roots = [...new Set([...previous.roots, ...request.requestedIds])];
    const rootChannels = { ...previous.rootChannels };
    for (const id of request.requestedIds) rootChannels[id] = request.channel ?? rootChannels[id] ?? 'bundled';
    const includeDependencies = request.includeDependencies !== false;
    const addedDependencyIds = includeDependencies ? [] : resolveClosure(request.snapshot, request.requestedIds)
      .filter((entry) => !request.requestedIds.includes(entry.id) && !previous.skills[entry.id])
      .map((entry) => entry.id);
    const heldRetired = previous.roots.filter((id) => retiredIds.has(id));
    const result = await applyDesiredRoots(request, ports, previous, roots, rootChannels, request.requestedIds, includeDependencies, { heldRetired });
    return includeDependencies || !addedDependencyIds.length ? result : { ...result, outcome: 'degraded' };
  });
}

export async function updateSkills(request: InstallRequest, ports: EnginePorts): Promise<OperationResult> {
  return ports.lock.withLock(request.stateKey, async () => {
    validateRequest(request);
    await recoverInterruptedTransaction(request, ports);
    const previous = await loadState(ports, request.stateKey);
    const selected = request.requestedIds.length ? request.requestedIds : previous.roots;
    if (!selected.length) throw new Error('No managed roots are installed');
    for (const id of selected) if (!previous.roots.includes(id)) throw new Error(`Cannot update unmanaged root: ${id}`);
    const retired = await planRetiredRoots(request, ports, previous);
    const retiredRoots = new Set(retired.roots);
    const rootChannels = Object.fromEntries(Object.entries(previous.rootChannels).filter(([id]) => !retiredRoots.has(id)));
    for (const id of selected) if (request.channel && !retiredRoots.has(id)) rootChannels[id] = request.channel;
    const roots = previous.roots.filter((id) => !retiredRoots.has(id));
    return applyDesiredRoots(request, ports, previous, roots, rootChannels, selected.filter((id) => !retiredRoots.has(id)), true, { retired });
  });
}

export interface RetiredRootPlan {
  /** Retired roots in the install state. */
  roots: string[];
  /** One outcome per retired root. */
  outcomes: RetiredRootOutcome[];
  /** Managed skills that stop being managed, the retired roots and dependencies only they needed. */
  dropIds: string[];
  /** Files to delete: those of every dropped skill whose root is removed. */
  deletePaths: string[];
}

/**
 * Decides, from the install receipts alone, what `update` does with each retired root: a root whose
 * files all match their receipt is removed with the dependencies only it needed; a root with a
 * locally changed file is kept, unmanaged and no longer updated. Writes nothing.
 */
export async function planRetiredRoots(request: InstallRequest, ports: EnginePorts, previous?: InstallState): Promise<RetiredRootPlan> {
  const state = previous ?? await loadState(ports, request.stateKey);
  const retiredIds = new Set(request.retiredIds ?? []);
  const roots = state.roots.filter((id) => retiredIds.has(id));
  const plan: RetiredRootPlan = { roots, outcomes: [], dropIds: [], deletePaths: [] };
  if (!roots.length) return plan;
  const stillNeeded = resolveManagedStateClosure(state.roots.filter((id) => !retiredIds.has(id)), state.skills);
  for (const root of roots) {
    const owned = [...resolveManagedStateClosure([root], state.skills)].filter((id) => !stillNeeded.has(id));
    const rootEdited = await hasLocalChanges(request, ports, root, state.skills[root]!);
    plan.outcomes.push({ skillId: root, action: rootEdited ? 'kept' : 'removed' });
    for (const id of owned) {
      if (plan.dropIds.includes(id)) continue;
      plan.dropIds.push(id);
      if (rootEdited) continue;
      const receipt = state.skills[id]!;
      if (id !== root && await hasLocalChanges(request, ports, id, receipt)) continue;
      for (const path of Object.keys(receipt.files)) if (await ports.fs.readFile(path) !== undefined) plan.deletePaths.push(path);
    }
  }
  return plan;
}

/** True when a file of the skill differs from its receipt. A receipt path outside the skill's own folder is an error, so update never deletes it. */
async function hasLocalChanges(request: InstallRequest, ports: EnginePorts, skillId: string, receipt: ManagedSkillReceipt): Promise<boolean> {
  const skillFolder = resolve(request.target.installDir, skillId);
  for (const [path, fileReceipt] of Object.entries(receipt.files)) {
    assertWithinBoundary(path, request.target.installDir);
    assertWithinBoundary(path, skillFolder);
    await ports.fs.assertSafePath(path, request.target.installDir);
    const bytes = await ports.fs.readFile(path);
    if (bytes !== undefined && hash(bytes) !== fileReceipt.sha256) return true;
  }
  return false;
}

export async function removeSkills(request: InstallRequest, ports: EnginePorts): Promise<OperationResult> {
  if (!request.requestedIds.length) throw new Error('At least one skill ID is required');
  return ports.lock.withLock(request.stateKey, async () => {
    validateRequest(request);
    await recoverInterruptedTransaction(request, ports);
    const previous = await loadState(ports, request.stateKey);
    for (const id of request.requestedIds) if (!previous.roots.includes(id)) throw new Error(`Cannot remove unmanaged root: ${id}`);
    const roots = previous.roots.filter((id) => !request.requestedIds.includes(id));
    const retained = resolveManagedStateClosure(roots, previous.skills);
    const next: InstallState = {
      version: 1,
      roots,
      rootChannels: Object.fromEntries(Object.entries(previous.rootChannels).filter(([id]) => roots.includes(id))),
      skills: Object.fromEntries(Object.entries(previous.skills).filter(([id]) => retained.has(id))),
    };
    const changes = Object.keys(previous.skills).filter((id) => !retained.has(id)).map((skillId) => ({ action: 'removed' as const, skillId }));
    const deletes: string[] = [];
    for (const [id, receipt] of Object.entries(previous.skills)) {
      if (retained.has(id)) continue;
      for (const [path, fileReceipt] of Object.entries(receipt.files)) {
        assertWithinBoundary(path, request.target.installDir);
        await ports.fs.assertSafePath(path, request.target.installDir);
        const bytes = await ports.fs.readFile(path);
        if (bytes === undefined) continue;
        if (hash(bytes) !== fileReceipt.sha256) throw new Error(`Managed file was modified; refusing removal: ${path}`);
        deletes.push(path);
      }
    }
    await commitFilesAndState(deletes.map((path) => ({ path, bytes: undefined })), ports, request.stateKey, previous, next, request.target.installDir);
    await removeEmptyFolders(request, ports, deletes);
    return result(request, previous, next, changes, roots);
  });
}

async function applyDesiredRoots(
  request: InstallRequest,
  ports: EnginePorts,
  previous: InstallState,
  roots: string[],
  rootChannels: Record<string, SourceChannel>,
  rootsBeingChanged: string[],
  includeDependencies = true,
  retiredRoots: { heldRetired?: string[]; retired?: RetiredRootPlan } = {},
): Promise<OperationResult> {
  const held = retiredRoots.heldRetired ?? [];
  const retired = retiredRoots.retired;
  // The skills `update` drops (retired roots) no longer count as installed while planning the others.
  const dropped = new Set(retired?.dropIds ?? []);
  const installed: Record<string, ManagedSkillReceipt> = Object.fromEntries(Object.entries(previous.skills).filter(([id]) => !dropped.has(id)));
  const planRoots = roots.filter((id) => !held.includes(id));
  const assignments = resolveChannelAssignments(request, planRoots, rootChannels);
  const closure = includeDependencies
    ? [...assignments.values()]
    : [...assignments.values()].filter(({ entry }) => planRoots.includes(entry.id) || !!installed[entry.id]);
  const desiredIds = new Set(closure.map(({ entry }) => entry.id));
  const newSkills: Record<string, ManagedSkillReceipt> = {};
  // `add` leaves an installed retired root and what it needs exactly as it is; `update` cleans it up.
  for (const id of resolveManagedStateClosure(held, installed)) {
    newSkills[id] = installed[id]!;
    desiredIds.add(id);
  }
  const writes = new Map<string, { bytes: Uint8Array | undefined; executable?: boolean }>();
  const changes: OperationResult['changes'] = [];
  for (const path of retired?.deletePaths ?? []) writes.set(path, { bytes: undefined });
  for (const outcome of retired?.outcomes ?? []) changes.push({ action: outcome.action === 'removed' ? 'removed' : 'unmanaged', skillId: outcome.skillId });

  for (const { entry, channel, source } of closure) {
    const prior = installed[entry.id];
    const shouldRefresh = rootsBeingChanged.some((root) => {
      const rootChannel = rootChannels[root] ?? request.channel ?? 'bundled';
      if (rootChannel !== channel) return false;
      return root === entry.id || dependsOn(source.snapshot.skills, root, entry.id);
    });
    if (prior && !shouldRefresh && desiredIds.has(entry.id)) {
      newSkills[entry.id] = prior;
      continue;
    }
    const materialized = materializeSkill(entry, source.bundle);
    let adopting = false;
    if (!prior) {
      const skillDirectory = resolve(request.target.installDir, entry.id);
      assertWithinBoundary(skillDirectory, request.target.installDir);
      await ports.fs.assertSafePath(skillDirectory, request.target.installDir);
      const existingPaths = [...await ports.fs.listFiles(skillDirectory)];
      if (existingPaths.length) {
        const plannedByPath = new Map(materialized.files.map((file) => [
          destinationFor(request.target.installDir, entry.id, file.path),
          file,
        ]));
        const existingSet = new Set(existingPaths);
        if (existingSet.size !== existingPaths.length || existingPaths.some((path) => !plannedByPath.has(path))
          || plannedByPath.size !== existingPaths.length) {
          throw new Error(`Existing skill files do not exactly match the planned bundle: ${skillDirectory}`);
        }
        for (const path of existingPaths) {
          assertWithinBoundary(path, skillDirectory);
          await ports.fs.assertSafePath(path, request.target.installDir);
          const existing = await ports.fs.readFile(path);
          const planned = plannedByPath.get(path)!;
          if (existing === undefined || !equalBytes(existing, planned.bytes)) {
            throw new Error(`Existing skill file differs from the planned bundle: ${path}`);
          }
        }
        adopting = true;
      }
    }
    const files: Record<string, ManagedFileReceipt> = {};
    let changed = !prior;
    for (const file of materialized.files) {
      const destination = destinationFor(request.target.installDir, entry.id, file.path);
      assertWithinBoundary(destination, request.target.installDir);
      await ports.fs.assertSafePath(destination, request.target.installDir);
      const existing = await ports.fs.readFile(destination);
      const oldReceipt = prior?.files[destination];
      if (existing !== undefined && !oldReceipt && !adopting) throw new Error(`Destination is not owned by this installer: ${destination}`);
      if (existing !== undefined && oldReceipt && hash(existing) !== oldReceipt.sha256) {
        throw new Error(`Managed file was modified; refusing update: ${destination}`);
      }
      if (existing !== undefined && adopting && !equalBytes(existing, file.bytes)) {
        throw new Error(`Existing skill file differs from the planned bundle: ${destination}`);
      }
      const fileChanged = existing === undefined || hash(existing) !== file.sha256 || (!!oldReceipt && oldReceipt.executable !== file.executable);
      if (fileChanged) writes.set(destination, { bytes: file.bytes, executable: file.executable });
      files[destination] = { sha256: file.sha256, executable: file.executable };
      changed ||= fileChanged;
    }
    if (prior) {
      for (const path of Object.keys(prior.files)) {
        if (files[path]) continue;
        assertWithinBoundary(path, request.target.installDir);
        await ports.fs.assertSafePath(path, request.target.installDir);
        const existing = await ports.fs.readFile(path);
        if (existing === undefined) continue;
        if (hash(existing) !== prior.files[path]!.sha256) throw new Error(`Managed file was modified; refusing update: ${path}`);
        writes.set(path, { bytes: undefined });
        changed = true;
      }
    }
    newSkills[entry.id] = {
      channel,
      sourceRevision: materialized.sourceRevision,
      requiredSkills: entry.prerequisites.flatMap((prerequisite) => prerequisite.skillId ? [prerequisite.skillId] : []),
      files,
    };
    if (changed) changes.push({ action: prior ? 'updated' : 'installed', skillId: entry.id });
  }

  for (const [id, prior] of Object.entries(installed)) {
    if (desiredIds.has(id)) continue;
    for (const [path, receipt] of Object.entries(prior.files)) {
      assertWithinBoundary(path, request.target.installDir);
      await ports.fs.assertSafePath(path, request.target.installDir);
      const bytes = await ports.fs.readFile(path);
      if (bytes === undefined) continue;
      if (hash(bytes) !== receipt.sha256) throw new Error(`Managed file was modified; refusing removal: ${path}`);
      writes.set(path, { bytes: undefined });
    }
    changes.push({ action: 'removed', skillId: id });
  }
  const next: InstallState = { version: 1, roots, rootChannels, skills: newSkills };
  await commitFilesAndState([...writes].map(([path, change]) => ({ path, ...change })), ports, request.stateKey, previous, next, request.target.installDir);
  await removeEmptyFolders(request, ports, [...writes].filter(([, change]) => change.bytes === undefined).map(([path]) => path));
  const outcome = result(request, previous, next, changes, closure.map(({ entry }) => entry.id));
  return retired?.outcomes.length ? { ...outcome, retired: retired.outcomes } : outcome;
}

async function commitFilesAndState(
  changes: Array<{ path: string; bytes: Uint8Array | undefined; executable?: boolean }>,
  ports: EnginePorts,
  stateKey: string,
  previous: InstallState,
  next: InstallState,
  boundary: string,
): Promise<void> {
  const backups = new Map<string, { bytes: Uint8Array | undefined; executable?: boolean }>();
  let backupBytes = 0;
  for (const change of changes) {
    assertWithinBoundary(change.path, boundary);
    await ports.fs.assertSafePath(change.path, boundary);
    const executable = Object.values(previous.skills).map((skill) => skill.files[change.path]?.executable).find((value) => value !== undefined);
    const bytes = await ports.fs.readFile(change.path);
    backupBytes += bytes?.byteLength ?? 0;
    if (backupBytes > MAX_JOURNAL_BACKUP_BYTES) throw new Error(`Transaction backup exceeds the ${MAX_JOURNAL_BACKUP_BYTES} byte limit`);
    backups.set(change.path, { bytes, ...(executable === undefined ? {} : { executable }) });
  }
  const journal: TransactionJournal = {
    version: 1,
    stateBefore: previous,
    files: [...backups].map(([path, backup]) => ({
      path,
      existed: backup.bytes !== undefined,
      afterExisted: changes.find((change) => change.path === path)!.bytes !== undefined,
      ...(backup.bytes === undefined ? {} : { bytesBase64: toBase64(backup.bytes), sha256: hash(backup.bytes) }),
      ...(changes.find((change) => change.path === path)!.bytes === undefined ? {} : { afterSha256: hash(changes.find((change) => change.path === path)!.bytes!) }),
      ...(backup.executable === undefined ? {} : { executable: backup.executable }),
    })),
  };
  await ports.journal.save(stateKey, journal);
  const applied: string[] = [];
  try {
    for (const change of changes) {
      applied.push(change.path);
      await ports.fs.assertSafePath(change.path, boundary);
      if (change.bytes === undefined) await ports.fs.remove(change.path);
      else {
        await ports.fs.mkdir(parentOf(change.path));
        await ports.fs.writeFile(change.path, change.bytes, change.executable === undefined ? undefined : { executable: change.executable });
      }
    }
    await ports.state.save(stateKey, next);
    await ports.journal.clear(stateKey);
  } catch (error) {
    const rollbackErrors: unknown[] = [];
    for (const path of applied.reverse()) {
      try {
        assertWithinBoundary(path, boundary);
        await ports.fs.assertSafePath(path, boundary);
        const backup = backups.get(path)!;
        if (backup.bytes === undefined) await ports.fs.remove(path);
        else await ports.fs.writeFile(path, backup.bytes, backup.executable === undefined ? undefined : { executable: backup.executable });
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    try {
      await ports.state.save(stateKey, previous);
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError);
    }
    if (!rollbackErrors.length) {
      try {
        await ports.journal.clear(stateKey);
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], 'Installation failed and rollback was incomplete');
    throw error;
  }
}

/**
 * After files were removed, removes the folders they left empty, innermost first. It goes no higher
 * than the folder of the skill the file belonged to, and it never removes a folder that still holds
 * anything, so a file the installer did not write keeps its folder. Runs after the commit: the
 * folders are not part of the transaction and a skipped one costs nothing.
 */
async function removeEmptyFolders(request: InstallRequest, ports: EnginePorts, removedPaths: readonly string[]): Promise<void> {
  const installDir = resolve(request.target.installDir);
  const folders = new Set<string>();
  for (const path of removedPaths) {
    const absolute = resolve(path);
    if (!absolute.startsWith(installDir + sep)) continue;
    const skillFolder = join(installDir, absolute.slice(installDir.length + 1).split(sep)[0]!);
    for (let folder = dirname(absolute); folder === skillFolder || folder.startsWith(skillFolder + sep); folder = dirname(folder)) {
      folders.add(folder);
      if (folder === skillFolder) break;
    }
  }
  for (const folder of [...folders].sort((left, right) => right.length - left.length)) {
    await ports.fs.assertSafePath(folder, request.target.installDir);
    await ports.fs.removeEmptyDirectory(folder);
  }
}

async function recoverInterruptedTransaction(request: InstallRequest, ports: EnginePorts): Promise<void> {
  const journal = await ports.journal.load(request.stateKey);
  if (journal === undefined) return;
  if (journal.version !== 1 || !Array.isArray(journal.files) || !isInstallState(journal.stateBefore)) {
    throw new Error('Interrupted transaction journal is invalid or unsupported');
  }
  for (const backup of journal.files) {
    if (typeof backup.path !== 'string' || !backup.path || typeof backup.existed !== 'boolean' || typeof backup.afterExisted !== 'boolean') {
      throw new Error('Interrupted transaction journal contains an invalid file record');
    }
    assertWithinBoundary(backup.path, request.target.installDir);
    await ports.fs.assertSafePath(backup.path, request.target.installDir);
    const current = await ports.fs.readFile(backup.path);
    const currentHash = current === undefined ? undefined : hash(current);
    if (backup.afterExisted && (typeof backup.afterSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(backup.afterSha256))) {
      throw new Error(`Interrupted transaction record is incomplete: ${backup.path}`);
    }
    if (backup.existed) {
      if (typeof backup.bytesBase64 !== 'string' || typeof backup.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(backup.sha256)) {
        throw new Error(`Interrupted transaction backup is incomplete: ${backup.path}`);
      }
      const bytes = fromBase64(backup.bytesBase64);
      if (hash(bytes) !== backup.sha256) throw new Error(`Interrupted transaction backup failed integrity verification: ${backup.path}`);
      if (currentHash !== undefined && currentHash !== backup.sha256 && (!backup.afterExisted || currentHash !== backup.afterSha256)) {
        throw new Error(`File changed after interruption; preserving it for manual recovery: ${backup.path}`);
      }
      await ports.fs.mkdir(parentOf(backup.path));
      await ports.fs.writeFile(backup.path, bytes, backup.executable === undefined ? undefined : { executable: backup.executable });
    } else {
      if (currentHash === undefined) continue;
      if (!backup.afterExisted || currentHash !== backup.afterSha256) {
        throw new Error(`File changed after interruption; preserving it for manual recovery: ${backup.path}`);
      }
      await ports.fs.remove(backup.path);
    }
  }
  await ports.state.save(request.stateKey, journal.stateBefore);
  await ports.journal.clear(request.stateKey);
}

async function loadState(ports: EnginePorts, key: string): Promise<InstallState> {
  const state = await ports.state.load(key);
  if (state === undefined) return structuredClone(EMPTY_STATE);
  if (state.version !== 1 || !Array.isArray(state.roots) || !state.skills || !state.rootChannels) {
    throw new Error('Managed installation state is invalid or unsupported');
  }
  return state;
}

function validateRequest(request: InstallRequest): void {
  validateCatalog(request.snapshot);
  if (request.bundle.manifest.version !== request.snapshot.version) throw new Error('Catalog and bundled content snapshots differ');
  for (const source of Object.values(request.sources ?? {})) {
    if (!source) continue;
    validateCatalog(source.snapshot);
    if (source.bundle.manifest.version !== source.snapshot.version) throw new Error('Catalog and bundled content snapshots differ');
  }
  if (request.target.scope !== 'project' && request.target.scope !== 'global') throw new Error('Invalid installation scope');
  if (!request.target.installDir || !request.stateKey) throw new Error('Installation target and state key are required');
}

type AssignedSkill = {
  entry: CatalogEntry;
  channel: SourceChannel;
  source: { snapshot: CatalogSnapshot; bundle: CatalogBundle };
};

function resolveChannelAssignments(request: InstallRequest, roots: string[], rootChannels: Record<string, SourceChannel>): Map<string, AssignedSkill> {
  const assignments = new Map<string, AssignedSkill>();
  for (const root of roots) {
    const channel = rootChannels[root] ?? request.channel ?? 'bundled';
    const source = request.sources?.[channel] ?? (request.sources ? undefined : { snapshot: request.snapshot, bundle: request.bundle });
    if (!source) throw new Error(`Missing content source for ${channel} root ${root}`);
    for (const entry of resolveClosure(source.snapshot, [root])) {
      const existing = assignments.get(entry.id);
      if (existing && existing.channel !== channel) {
        throw new Error(`Conflicting content channels for shared skill ${entry.id}: ${existing.channel} and ${channel}`);
      }
      if (!existing) assignments.set(entry.id, { entry, channel, source });
    }
  }
  return assignments;
}

function resolveManagedStateClosure(roots: string[], skills: Record<string, ManagedSkillReceipt>): Set<string> {
  const retained = new Set<string>();
  const visit = (id: string): void => {
    if (retained.has(id)) return;
    const receipt = skills[id];
    if (!receipt) throw new Error(`Managed state is missing an installed root or dependency: ${id}`);
    retained.add(id);
    for (const dependency of receipt.requiredSkills ?? []) if (skills[dependency]) visit(dependency);
  };
  for (const root of roots) visit(root);
  return retained;
}

function destinationFor(installDir: string, skillId: string, filePath: string): string {
  const root = resolve(installDir);
  const destination = resolve(root, skillId, ...filePath.split('/'));
  if (destination !== root && !destination.startsWith(root + sep)) throw new Error(`Installation path escapes target: ${filePath}`);
  return destination;
}

function assertWithinBoundary(path: string, boundary: string): void {
  const root = resolve(boundary);
  const destination = resolve(path);
  if (destination !== root && !destination.startsWith(root + sep)) {
    throw new Error(`Managed file path escapes installation target: ${path}`);
  }
}

function parentOf(path: string): string {
  const normalized = path.replace(/[\\/]$/, '');
  const index = Math.max(normalized.lastIndexOf('/'), normalized.lastIndexOf('\\'));
  return index <= 0 ? normalized.slice(0, 1) : normalized.slice(0, index);
}

function dependsOn(entries: CatalogEntry[], root: string, target: string): boolean {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const seen = new Set<string>();
  const visit = (id: string): boolean => {
    if (id === target) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (byId.get(id)?.prerequisites ?? []).some((prerequisite) => prerequisite.skillId && visit(prerequisite.skillId));
  };
  return visit(root);
}

function result(
  request: InstallRequest,
  previous: InstallState,
  state: InstallState,
  changes: OperationResult['changes'],
  resolvedIds: string[],
): OperationResult {
  const channels = new Set(resolvedIds.map((id) => state.skills[id]?.channel).filter((channel): channel is SourceChannel => channel !== undefined));
  const channel = request.channel ?? (channels.size === 1 ? [...channels][0] : undefined);
  return {
    outcome: changes.length ? 'complete' : 'unchanged',
    requestedIds: [...request.requestedIds],
    resolvedIds,
    target: request.target,
    ...(channel ? { channel } : {}),
    changes,
    state,
  };
}

function hash(bytes: Uint8Array): string {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return createHash('sha256').update(copy).digest('hex');
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

function isInstallState(value: unknown): value is InstallState {
  if (typeof value !== 'object' || value === null) return false;
  const state = value as Partial<InstallState>;
  return state.version === 1 && Array.isArray(state.roots) && typeof state.rootChannels === 'object' && state.rootChannels !== null && typeof state.skills === 'object' && state.skills !== null;
}

function toBase64(bytes: Uint8Array): string {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return Buffer.from(copy.buffer).toString('base64');
}

function fromBase64(text: string): Uint8Array {
  const decoded = Buffer.from(text, 'base64');
  if (decoded.toString('base64') !== text) throw new Error('Interrupted transaction backup is not valid base64');
  const bytes = new Uint8Array(decoded.byteLength);
  bytes.set(decoded);
  return bytes;
}

export type { EnginePorts, InstallRequest, InstallState, InstallTarget, OperationResult } from './types.js';
