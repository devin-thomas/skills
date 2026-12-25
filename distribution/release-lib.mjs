// Shared code for the release command (scripts/release.mjs), the bundle compiler
// (distribution/build-bundle.mjs) and the release gate (distribution/release-gate.mjs).
//
// Everything here reads git objects, never working-tree bytes, so Windows and macOS
// checkouts produce the same lock, bundle and distribution artifact.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

export const PACKAGE_NAME = '@uppercut-labs/skills';
export const CATALOG_REPOSITORY = 'devin-thomas/skills';
export const PLUGIN_NAME = 'starterpack';
export const LOCK_PATH = 'manifest/catalog.lock.json';
export const BUNDLE_PATH = 'packages/skills-cli/src/generated/bundle.ts';
export const VERSION_MODULE_PATH = 'packages/skills-cli/src/generated/version.ts';
export const RELEASE_NOTES_PATH = 'docs/skills-package/RELEASE.md';
// The files whose package-version mentions the release command writes. `npm run check`
// fails when any of them names a different version than packages/skills-cli/package.json.
export const VERSIONED_DOCUMENTS = ['README.md', 'packages/skills-cli/README.md'];
// Hosted skill versions released before this package version are served from the
// folders the site committed; the artifact carries every version from here on.
export const FIRST_ARTIFACT_RELEASE = '2.0.0';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_BUNDLE_BYTES = 20 * 1024 * 1024;
const MAX_FILES_PER_SKILL = 500;

// ---------------------------------------------------------------------------
// git

export function git(cwd, args, { input, encoding = 'utf8', allowFailure = false } = {}) {
  const result = spawnSync('git', args, {
    cwd, input, encoding: encoding === 'buffer' ? undefined : encoding, maxBuffer: 256 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (allowFailure) return null;
    const stderr = Buffer.isBuffer(result.stderr) ? result.stderr.toString('utf8') : result.stderr;
    throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${String(stderr).trim()}`);
  }
  return result.stdout;
}

export function gitBlobId(bytes) {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Read many blobs with one `git cat-file --batch`. Returns Map<blobId, Buffer>. */
export function readBlobs(cwd, ids) {
  const unique = [...new Set(ids)];
  const blobs = new Map();
  if (!unique.length) return blobs;
  const output = git(cwd, ['cat-file', '--batch'], { input: `${unique.join('\n')}\n`, encoding: 'buffer' });
  let offset = 0;
  for (const id of unique) {
    const newline = output.indexOf(0x0a, offset);
    const header = output.subarray(offset, newline).toString('utf8');
    const match = /^([0-9a-f]{40}) (\w+) (\d+)$/.exec(header);
    if (!match || match[1] !== id || match[2] !== 'blob') throw new Error(`git cat-file could not read blob ${id}: ${header}`);
    const size = Number(match[3]);
    const start = newline + 1;
    blobs.set(id, Buffer.from(output.subarray(start, start + size)));
    offset = start + size + 1;
  }
  return blobs;
}

/** Files under `prefix` (a folder path ending in "/") in a tree-ish: Map<relativePath, {blob, mode}>. */
export function listTreeFiles(cwd, treeish, prefix) {
  const files = new Map();
  const output = git(cwd, ['ls-tree', '-r', '-z', '--full-tree', treeish, '--', prefix]);
  for (const record of output.split('\0')) {
    if (!record) continue;
    const match = /^(\d{6}) (\w+) ([0-9a-f]{40})\t(.+)$/s.exec(record);
    if (!match) throw new Error(`Unreadable tree record in ${treeish}:${prefix}: ${record}`);
    const [, mode, type, blob, path] = match;
    if (type !== 'blob' || (mode !== '100644' && mode !== '100755')) {
      throw new Error(`Unsupported tree object ${mode} ${type} at ${path} (only regular files are distributed)`);
    }
    if (!path.startsWith(prefix)) throw new Error(`Escaping path ${path} under ${prefix}`);
    files.set(path.slice(prefix.length), { blob, mode });
  }
  return files;
}

export function treeId(cwd, treeish, folder) {
  return git(cwd, ['rev-parse', `${treeish}:${folder.replace(/\/$/, '')}`]).trim();
}

export function isCommit(cwd, revision) {
  return git(cwd, ['cat-file', '-t', revision], { allowFailure: true })?.trim() === 'commit';
}

export function remoteDefaultRef(cwd) {
  const head = git(cwd, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'], { allowFailure: true });
  return head?.trim() || 'origin/main';
}

// ---------------------------------------------------------------------------
// versions

const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function parseVersion(version) {
  const match = VERSION_PATTERN.exec(String(version));
  if (!match) return null;
  return {
    major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

/** Semantic-version precedence: negative, zero or positive like a comparator. */
export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) throw new Error(`Cannot compare versions ${left} and ${right}`);
  for (const key of ['major', 'minor', 'patch']) if (a[key] !== b[key]) return a[key] - b[key];
  if (!a.prerelease.length || !b.prerelease.length) return b.prerelease.length - a.prerelease.length;
  for (let index = 0; index < Math.max(a.prerelease.length, b.prerelease.length); index += 1) {
    const x = a.prerelease[index];
    const y = b.prerelease[index];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn && Number(x) !== Number(y)) return Number(x) - Number(y);
    if (xn !== yn) return xn ? -1 : 1;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** The highest `v<semver>` tag reachable from `treeish`, or null. */
export function lastReleaseTag(cwd, treeish = 'HEAD', exclude = null) {
  const tags = git(cwd, ['tag', '--merged', treeish, '--list', 'v*']).split('\n').map((tag) => tag.trim()).filter(Boolean)
    .filter((tag) => tag !== exclude && parseVersion(tag.slice(1)));
  tags.sort((left, right) => compareVersions(left.slice(1), right.slice(1)));
  return tags.length ? tags[tags.length - 1] : null;
}

/** Every `v<semver>` release tag reachable from `treeish` at or above `minimum`, oldest first. */
export function releaseTagsSince(cwd, minimum, treeish = 'HEAD') {
  return git(cwd, ['tag', '--merged', treeish, '--list', 'v*']).split('\n').map((tag) => tag.trim())
    .filter((tag) => parseVersion(tag.slice(1)) && compareVersions(tag.slice(1), minimum) >= 0)
    .sort((left, right) => compareVersions(left.slice(1), right.slice(1)));
}

// ---------------------------------------------------------------------------
// catalog sources

export function readJsonAt(cwd, treeish, path) {
  const text = git(cwd, ['show', `${treeish}:${path}`], { allowFailure: true });
  return text === null ? null : JSON.parse(text);
}

/** Read the hand-edited catalog files from a tree-ish (HEAD, an index tree, or a tag). */
export function readSources(root, treeish) {
  const catalog = readJsonAt(root, treeish, 'manifest/catalog.json');
  const policy = readJsonAt(root, treeish, 'distribution/source-policy.json');
  if (!catalog || catalog.schemaVersion !== 2) throw new Error('manifest/catalog.json (schema 2) is missing');
  if (!policy || policy.schemaVersion !== 2) throw new Error('distribution/source-policy.json (schema 2) is missing');
  const pointerNames = git(root, ['ls-tree', '--name-only', '-z', treeish, '--', 'pointers/']).split('\0').filter((name) => name.endsWith('.json'));
  // In file-name order, without the editor-only $schema reference.
  const pointers = pointerNames.sort().map((name) => {
    const { $schema, ...pointer } = readJsonAt(root, treeish, name);
    return pointer;
  });
  return { catalog, policy, pointers };
}

/** Where each catalog skill's files come from. External skills keep the pin of the last release. */
export function skillSource(policy, id) {
  const external = policy.external?.[id];
  if (external) return { repository: external.repository, path: external.path, external: true };
  return { repository: policy.catalogRepository, path: `${id}/`, external: false };
}

/** Top-level folders of a tree-ish that hold a SKILL.md. */
export function skillFolders(root, treeish) {
  return git(root, ['ls-tree', '--name-only', '-z', treeish]).split('\0').filter(Boolean)
    .filter((name) => git(root, ['cat-file', '-e', `${treeish}:${name}/SKILL.md`], { allowFailure: true }) !== null);
}

// ---------------------------------------------------------------------------
// the last release

/**
 * The last release's skills, as { tag, packageVersion, skills: Map<id, {version, files, source}> }.
 * A 2.x tag carries manifest/catalog.lock.json. A 1.x tag carries only the generated bundle,
 * whose file bytes give the same git blob ids.
 */
export function previousRelease(root, tag) {
  const lock = readJsonAt(root, tag, LOCK_PATH);
  if (lock) {
    const skills = new Map();
    for (const [id, entry] of Object.entries(lock.skills)) {
      skills.set(id, { version: entry.version, source: entry.source, tree: entry.tree, files: lockFiles(entry) });
    }
    return { tag, packageVersion: lock.packageVersion, skills };
  }
  const packageJson = readJsonAt(root, tag, 'packages/skills-cli/package.json');
  const text = git(root, ['show', `${tag}:${BUNDLE_PATH}`]);
  const bundle = JSON.parse(text.slice(text.indexOf('= {') + 2, text.lastIndexOf('}') + 1));
  const skills = new Map();
  for (const entry of bundle.manifest.skills) {
    const files = new Map();
    for (const file of bundle.skills[entry.id].files) {
      files.set(file.path, { blob: gitBlobId(Buffer.from(file.contentBase64, 'base64')), mode: file.executable ? '100755' : '100644' });
    }
    skills.set(entry.id, {
      version: entry.sourceVersion,
      source: { repository: entry.sourceRepo, path: entry.sourcePath.slice(0, -'SKILL.md'.length), commit: entry.sourceRevision },
      files,
    });
  }
  return { tag, packageVersion: packageJson.version, skills };
}

function lockFiles(entry) {
  const executable = new Set(entry.executable ?? []);
  return new Map(Object.entries(entry.files).map(([path, blob]) => [path, { blob, mode: executable.has(path) ? '100755' : '100644' }]));
}

export function sameFiles(left, right) {
  if (left.size !== right.size) return false;
  for (const [path, file] of left) {
    const other = right.get(path);
    if (!other || other.blob !== file.blob || other.mode !== file.mode) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// the release rules

/**
 * Compare the planned release with the last one. Returns { problems, changes } where problems
 * are the refusals and changes lists added, changed, unchanged and retired skills.
 */
export function checkReleaseRules({ version, previous, catalog, current }) {
  const problems = [];
  const parsed = parseVersion(version);
  if (!parsed) problems.push(`${version} is not a semantic version (for example 2.0.0)`);
  else if (parsed.major < 1) problems.push(`${version} is below 1.0.0; nothing ships below 1.0.0`);
  if (parsed && previous && compareVersions(version, previous.packageVersion) <= 0) {
    problems.push(`${version} is not greater than the last release ${previous.packageVersion} (${previous.tag})`);
  }
  const changes = { added: [], changed: [], unchanged: [], retired: [] };
  for (const entry of catalog.skills) {
    const files = current.get(entry.id)?.files;
    const before = previous?.skills.get(entry.id);
    if (!parseVersion(entry.version) || parseVersion(entry.version).major < 1) {
      problems.push(`${entry.id}: version ${entry.version} is below 1.0.0`);
      continue;
    }
    if (!before) { changes.added.push({ id: entry.id, version: entry.version }); continue; }
    const order = compareVersions(entry.version, before.version);
    if (order < 0) {
      problems.push(`${entry.id}: version went down from ${before.version} to ${entry.version}`);
      continue;
    }
    const same = files && sameFiles(files, before.files);
    if (same && order === 0) changes.unchanged.push({ id: entry.id, version: entry.version });
    else if (!same && order === 0) {
      problems.push(`${entry.id}: its folder changed since ${previous.tag} but its version is still ${entry.version}; raise "version" in manifest/catalog.json`);
    } else changes.changed.push({ id: entry.id, from: before.version, version: entry.version, contentChanged: !same });
  }
  const ids = new Set(catalog.skills.map(({ id }) => id));
  for (const [id, before] of previous?.skills ?? []) {
    if (!ids.has(id)) changes.retired.push({ id, version: before.version, pointer: catalog.retired.find((item) => item.id === id)?.pointer ?? null });
  }
  return { problems, changes };
}

// ---------------------------------------------------------------------------
// dvn.json declarations

/**
 * Recompute the hashes a dvn.json declares for files in its own skill folder: skillBlobSha and
 * every resource without a `repository`. `files` maps paths inside the skill folder to blob ids.
 * Resources in other repositories are refreshed only when `externalHeads` names that repository
 * (a Map<repository, (path) => blobId|null>); otherwise they are kept as declared.
 * Returns the new bytes, or the original bytes when nothing changed.
 */
export function regenerateDeclaration(bytes, files, { externalHeads = null, label = 'dvn.json' } = {}) {
  const declaration = JSON.parse(bytes.toString('utf8'));
  const problems = [];
  const skill = files.get('SKILL.md');
  if (!skill) problems.push(`${label}: SKILL.md is missing`);
  else declaration.skillBlobSha = skill.blob;
  for (const resource of declaration.resources ?? []) {
    const relative = `${resource.root ? `${resource.root}/` : ''}${resource.path}`;
    if (resource.repository) {
      const lookup = externalHeads?.get(resource.repository);
      if (!lookup) continue;
      const blob = lookup(relative);
      if (!blob) problems.push(`${label}: resource ${resource.repository}/${relative} does not exist on its default branch`);
      else resource.gitBlobSha = blob;
      continue;
    }
    const file = files.get(relative);
    if (!file) problems.push(`${label}: resource ${relative} is declared but not in the skill folder`);
    else resource.gitBlobSha = file.blob;
  }
  if (problems.length) throw new Error(problems.join('\n'));
  const text = `${JSON.stringify(declaration, null, 2)}\n`;
  return text === bytes.toString('utf8') ? bytes : Buffer.from(text, 'utf8');
}

/** Resources of a declaration that live in other repositories: [{repository, path, blob}]. */
export function externalResources(bytes) {
  const declaration = JSON.parse(bytes.toString('utf8'));
  return (declaration.resources ?? []).filter((resource) => resource.repository).map((resource) => ({
    repository: resource.repository,
    path: `${resource.root ? `${resource.root}/` : ''}${resource.path}`,
    blob: resource.gitBlobSha,
  }));
}

/**
 * Every catalog skill's dvn.json names its own folder's files by their git blob ids. Files it
 * names in other repositories are compared with that repository's default branch for skills this
 * release adds or changes, and a difference fails the release. For the other skills the same
 * comparison runs and a difference is reported as drift, which never fails a release: it says a
 * file the skill names (for example a Starter Pack page) changed after the skill's last release.
 */
export function verifyDeclarations({ catalog, policy, skills, changedIds, provide, record }) {
  const bundled = new Set(catalog.skills.map(({ id }) => id));
  const problems = [];
  const external = new Set();
  const skipped = [];
  const drift = [];
  let resources = 0;
  for (const entry of catalog.skills) {
    const skill = skills.get(entry.id);
    const declarationFile = skill.files.get('dvn.json');
    if (!declarationFile) continue;
    const bytes = readBlobs(skill.root, [declarationFile.blob]).get(declarationFile.blob);
    const declaration = JSON.parse(bytes.toString('utf8'));
    if (declaration.skillName !== entry.id) problems.push(`${entry.id}: declaration skillName ${declaration.skillName}`);
    if (declaration.skillBlobSha !== skill.files.get('SKILL.md').blob) problems.push(`${entry.id}: skillBlobSha ${declaration.skillBlobSha} != ${skill.files.get('SKILL.md').blob}`);
    for (const resource of declaration.resources ?? []) {
      resources += 1;
      const relativePath = `${resource.root ? `${resource.root}/` : ''}${resource.path}`;
      if (!resource.repository) {
        const actual = skill.files.get(relativePath)?.blob;
        if (actual !== resource.gitBlobSha) problems.push(`${entry.id}: local resource ${relativePath} is ${actual || 'missing'}, declared ${resource.gitBlobSha}`);
      }
    }
    const others = externalResources(bytes);
    if (!others.length) {
      // nothing in other repositories
    } else if (skill.source.commit) {
      skipped.push(entry.id);
    } else if (!changedIds.has(entry.id)) {
      skipped.push(entry.id);
      for (const resource of others) {
        if (!policy.resourceRepositories.includes(resource.repository)) continue;
        try {
          const root = provide(resource.repository);
          const ref = record.sources[resource.repository].compareRef;
          const current = spawnSync('git', ['rev-parse', `${ref}:${resource.path}`], { cwd: root, encoding: 'utf8' }).stdout.trim();
          if (current !== resource.blob) drift.push(`${entry.id}: ${resource.repository}/${resource.path} is ${current || 'missing'} on ${ref}, declared ${resource.blob}`);
        } catch (error) {
          drift.push(`${entry.id}: ${resource.repository}/${resource.path} could not be compared (${error.message.split('\n')[0]})`);
        }
      }
    } else {
      for (const resource of others) {
        if (!policy.resourceRepositories.includes(resource.repository)) { problems.push(`${entry.id}: resource repository ${resource.repository} is not listed in distribution/source-policy.json`); continue; }
        const root = provide(resource.repository);
        const ref = record.sources[resource.repository].compareRef;
        const current = spawnSync('git', ['rev-parse', `${ref}:${resource.path}`], { cwd: root, encoding: 'utf8' }).stdout.trim();
        if (current !== resource.blob) problems.push(`${entry.id}: ${resource.repository}/${resource.path} is ${current || 'missing'} on ${ref}, declared ${resource.blob}`);
      }
    }
    for (const dependency of declaration.dependencies ?? []) {
      const [namespace, id] = String(dependency.canonicalId).split('/');
      if (namespace === 'private') problems.push(`${entry.id}: public bundle depends on ${dependency.canonicalId}`);
      else if (namespace === 'public') {
        if (!bundled.has(id)) problems.push(`${entry.id}: dependency ${dependency.canonicalId} is not bundled`);
      } else external.add(dependency.canonicalId);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
  const driftLine = drift.length
    ? `; drift in unchanged skills, not blocking (${drift.length}): ${drift.join(' | ')}`
    : '; drift in unchanged skills: none';
  return `${resources} resources; unchanged skills compared with other repositories for drift only: ${skipped.join(', ') || 'none'}${driftLine}; external stage references: ${[...external].sort().join(', ') || 'none'}`;
}

// ---------------------------------------------------------------------------
// skill trees

/**
 * The files of every catalog skill at `treeish`, with external skills read at the commit the
 * last release pinned (or `pins`, a Map<id, commit>). Returns Map<id, {source, tree, files, root}>.
 */
export function collectSkills({ root, treeish, catalog, policy, pins, sourceRoots }) {
  const skills = new Map();
  for (const entry of catalog.skills) {
    const source = skillSource(policy, entry.id);
    if (!source.external) {
      skills.set(entry.id, {
        source: { repository: source.repository, path: source.path },
        tree: treeId(root, treeish, source.path),
        files: listTreeFiles(root, treeish, source.path),
        root,
        revision: treeish,
      });
      continue;
    }
    const commit = pins.get(entry.id);
    if (!commit) throw new Error(`${entry.id}: no pinned commit for its external source ${source.repository}; external skills keep the pin of the last release`);
    const sourceRoot = sourceRoots.get(source.repository);
    if (!sourceRoot) throw new Error(`${entry.id}: a checkout of ${source.repository} is needed (pass --source-repo ${source.repository}=PATH or allow the fresh clone)`);
    if (!isCommit(sourceRoot, commit)) throw new Error(`${entry.id}: ${commit} is not a commit in ${source.repository}`);
    skills.set(entry.id, {
      source: { repository: source.repository, path: source.path, commit },
      tree: treeId(sourceRoot, commit, source.path),
      files: listTreeFiles(sourceRoot, commit, source.path),
      root: sourceRoot,
      revision: commit,
    });
  }
  for (const [id, skill] of skills) {
    if (!skill.files.has('SKILL.md')) throw new Error(`${id}: SKILL.md is missing from ${skill.source.repository}/${skill.source.path}`);
    if (skill.files.size > MAX_FILES_PER_SKILL) throw new Error(`${id}: more than ${MAX_FILES_PER_SKILL} files`);
    const folded = new Set();
    for (const path of skill.files.keys()) {
      if (!isSafePath(path)) throw new Error(`${id}: unsafe path ${path}`);
      const key = path.toLocaleLowerCase('en-US');
      if (folded.has(key)) throw new Error(`${id}: case-colliding path ${path}`);
      folded.add(key);
    }
  }
  return skills;
}

/** The commits external skills are pinned to: the last release's pins. */
export function externalPins(previous, policy) {
  const pins = new Map();
  for (const id of Object.keys(policy.external ?? {})) {
    const commit = previous?.skills.get(id)?.source?.commit;
    if (commit) pins.set(id, commit);
  }
  return pins;
}

// ---------------------------------------------------------------------------
// generated files

function sortedObject(entries) {
  return Object.fromEntries([...entries].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)));
}

export function buildLock({ packageVersion, catalog, skills }) {
  const lock = {
    schemaVersion: 1,
    description: 'Written by `npm run release`; do not edit. The package version and, per catalog skill, its version, source, folder tree id and file blob ids.',
    package: PACKAGE_NAME,
    packageVersion,
    skills: {},
  };
  for (const entry of [...catalog.skills].sort((left, right) => (left.id < right.id ? -1 : 1))) {
    const skill = skills.get(entry.id);
    const executable = [...skill.files].filter(([, file]) => file.mode === '100755').map(([path]) => path).sort();
    lock.skills[entry.id] = {
      version: entry.version,
      source: skill.source,
      tree: skill.tree,
      files: sortedObject([...skill.files].map(([path, file]) => [path, file.blob])),
      ...(executable.length ? { executable } : {}),
    };
  }
  return `${JSON.stringify(lock, null, 2)}\n`;
}

/** The 1.x-shaped catalog entry the installer reads, projected from a schema 2 entry. */
export function projectEntry(entry, skill) {
  return {
    id: entry.id,
    slug: entry.id,
    title: entry.title,
    summary: entry.summary,
    category: entry.category,
    order: entry.order,
    sourceRepo: skill.source.repository,
    sourcePath: `${skill.source.path}SKILL.md`,
    sourceVersion: entry.version,
    sourceRevision: skill.source.commit ?? skill.tree,
    public: true,
    ownedBy: 'devin-thomas',
    relatedSkills: entry.relatedSkills,
    prerequisites: entry.prerequisites,
    recommendationOnly: false,
  };
}

/** packages/skills-cli/src/generated/bundle.ts: every catalog skill's files, read from git objects. */
export function buildBundle({ catalog, skills, pointers }) {
  const bundle = {
    schemaVersion: '1.0.0',
    manifest: {
      version: '1.0.0',
      categories: catalog.categories,
      skills: catalog.skills.map((entry) => projectEntry(entry, skills.get(entry.id))),
    },
    skills: {},
    retired: catalog.retired,
    pointers,
  };
  let total = 0;
  for (const entry of catalog.skills) {
    const skill = skills.get(entry.id);
    const blobs = readBlobs(skill.root, [...skill.files.values()].map(({ blob }) => blob));
    const files = [];
    for (const path of [...skill.files.keys()].sort()) {
      const file = skill.files.get(path);
      const content = blobs.get(file.blob);
      if (content.length > MAX_FILE_BYTES) throw new Error(`${entry.id}: ${path} is larger than 2 MiB`);
      total += content.length;
      files.push({
        path,
        contentBase64: content.toString('base64'),
        sha256: sha256(content),
        ...(file.mode === '100755' ? { executable: true } : {}),
      });
    }
    const revision = skill.source.commit ?? skill.tree;
    bundle.skills[entry.id] = {
      sourceRevision: revision,
      attribution: skill.source.commit ? `${skill.source.repository}@${revision}` : `${skill.source.repository} ${skill.source.path} (git tree ${revision})`,
      files,
    };
  }
  if (total > MAX_BUNDLE_BYTES) throw new Error('Bundled content exceeds the 20 MiB review limit');
  const text = [
    '// Generated by `npm run release` from manifest/catalog.json and the skill folders; do not edit.',
    "import type { CatalogBundle } from '../catalog/types.js';",
    '',
    `export const catalogBundle: CatalogBundle = ${JSON.stringify(bundle, null, 2)};`,
    '',
  ].join('\n');
  return { text, skillCount: catalog.skills.length, bytes: total };
}

/** packages/skills-cli/src/generated/version.ts: the installer's version constant. */
export function buildVersionModule({ packageVersion }) {
  return [
    '// Generated by `npm run release` from packages/skills-cli/package.json; do not edit.',
    `export const packageVersion = ${JSON.stringify(packageVersion)};`,
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// version propagation

const VERSION_TEXT = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?`;
// Each pattern names one place a package version is written; group 1 and 3 surround it.
export const VERSION_MENTIONS = [
  new RegExp(String.raw`(@uppercut-labs/skills@)(${VERSION_TEXT})()`, 'g'),
  new RegExp(String.raw`(uppercut-labs-skills-)(${VERSION_TEXT})(\.tgz)`, 'g'),
  new RegExp(String.raw`(/releases/download/v)(${VERSION_TEXT})(/)`, 'g'),
];

export function writeVersionMentions(text, version) {
  let result = text;
  for (const pattern of VERSION_MENTIONS) result = result.replace(pattern, (_, before, _old, after) => `${before}${version}${after}`);
  return result;
}

export function versionMentions(text) {
  const found = [];
  for (const pattern of VERSION_MENTIONS) for (const match of text.matchAll(pattern)) found.push(match[2]);
  return found;
}

export function writePackageLock(text, version) {
  const lock = JSON.parse(text);
  lock.version = version;
  if (lock.packages?.['']) lock.packages[''].version = version;
  return `${JSON.stringify(lock, null, 2)}\n`;
}

export function writePackageJson(text, version) {
  const json = JSON.parse(text);
  json.version = version;
  return `${JSON.stringify(json, null, 2)}\n`;
}

// ---------------------------------------------------------------------------
// release notes

export const NOTES_INTRO_END = '<!-- releases start below; `npm run release` adds each section here -->';

export function releaseNotesSection({ version, previous, changes, prose }) {
  const lines = [`## ${version}`, '', `<!-- prose for ${version}: what this release means for users -->`];
  lines.push(prose ? prose.trim() : '', `<!-- end of prose for ${version} -->`, '');
  lines.push(`Generated from \`${LOCK_PATH}\`${previous ? ` against ${previous.tag}` : ''}:`, '');
  const list = (title, items, format) => {
    lines.push(`- ${title}: ${items.length ? items.map(format).join(', ') : 'none'}`);
  };
  list('Skills added', changes.added, (item) => `\`${item.id}\` ${item.version}`);
  list('Skills changed', changes.changed, (item) => `\`${item.id}\` ${item.from} to ${item.version}`);
  list('Skills retired', changes.retired, (item) => `\`${item.id}\` (last ${item.version}${item.pointer ? `; ships with its product, see pointer \`${item.pointer}\`` : ''})`);
  lines.push(`- Unchanged: ${changes.unchanged.length} skills keep their version`);
  lines.push('');
  return lines.join('\n');
}

export function insertReleaseNotes(text, section) {
  const index = text.indexOf(NOTES_INTRO_END);
  if (index < 0) throw new Error(`${RELEASE_NOTES_PATH} has no "${NOTES_INTRO_END}" marker`);
  const head = text.slice(0, index + NOTES_INTRO_END.length);
  const tail = text.slice(index + NOTES_INTRO_END.length).replace(/^\n+/, '');
  return `${head}\n\n${section}\n${tail}`;
}

export function extractReleaseNotes(text, version) {
  const start = text.indexOf(`\n## ${version}\n`);
  if (start < 0) return null;
  const rest = text.slice(start + 1);
  const next = rest.indexOf('\n## ', 1);
  return (next < 0 ? rest : rest.slice(0, next)).trim();
}

// ---------------------------------------------------------------------------
// the distribution artifact

/**
 * Build skills-distribution-<version>.tgz. `releases` is the list of releases whose hosted
 * skill versions it carries: [{ tag, skills: Map<id, {version, files, root, revision}> }],
 * oldest first, ending with the current one.
 */
export function buildArtifact({ packageVersion, catalog, pointers, skills, hostedReleases }) {
  const entries = new Map();
  const add = (path, bytes, mode = '100644') => {
    if (entries.has(path)) throw new Error(`Duplicate artifact path ${path}`);
    entries.set(path, { bytes, mode });
  };
  const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');

  const lockSkills = [];
  for (const entry of catalog.skills) {
    const skill = skills.get(entry.id);
    const blobs = readBlobs(skill.root, [...skill.files.values()].map(({ blob }) => blob));
    for (const path of [...skill.files.keys()].sort()) {
      const file = skill.files.get(path);
      add(`plugin/skills/${entry.id}/${path}`, blobs.get(file.blob), file.mode);
    }
    lockSkills.push({
      id: entry.id,
      source: skill.source.repository,
      revision: skill.source.commit ?? skill.tree,
      files: [...skill.files.keys()].sort().map((path) => ({ path, gitBlobSha: skill.files.get(path).blob })),
    });
  }
  add('plugin/starterpack.lock.json', json({ schemaVersion: 1, plugin: PLUGIN_NAME, version: packageVersion, skills: lockSkills }));
  add('plugin/bundled-skill-ids.json', json(catalog.skills.map(({ id }) => id)));

  const hosted = new Map(); // `${id}@${version}` -> files
  for (const release of hostedReleases) {
    for (const [id, skill] of release.skills) {
      const key = `${id}@${skill.version}`;
      const seen = hosted.get(key);
      if (seen) {
        if (!sameFiles(seen.files, skill.files)) throw new Error(`${id} ${skill.version} was released twice with different files (${seen.tag} and ${release.tag})`);
        continue;
      }
      hosted.set(key, { ...skill, tag: release.tag });
      const blobs = readBlobs(skill.root, [...skill.files.values()].map(({ blob }) => blob));
      for (const path of [...skill.files.keys()].sort()) {
        const file = skill.files.get(path);
        add(`hosted/${id}/${skill.version}/${path}`, blobs.get(file.blob), file.mode);
      }
    }
  }

  const { $schema, ...catalogData } = catalog;
  add('catalog/site-catalog.json', json({
    schemaVersion: 1,
    package: PACKAGE_NAME,
    packageVersion,
    categories: catalogData.categories,
    skills: catalog.skills.map((entry) => ({
      kind: 'skill', ...entry,
      hosted: { current: `/skills/${entry.id}/current/SKILL.md`, versioned: `/skills/${entry.id}/${entry.version}/SKILL.md` },
      hostedVersions: [...hosted.values()].filter((item) => item.id === entry.id).map((item) => item.version),
    })),
    pointers: pointers.map((pointer) => ({ kind: 'pointer', ...pointer })),
    retired: catalog.retired.map((item) => ({ kind: 'retired', ...item })),
  }));
  add('catalog/install.json', json({ package: PACKAGE_NAME, version: packageVersion, command: `npx ${PACKAGE_NAME}@${packageVersion}` }));

  const files = [...entries].sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([path, { bytes, mode }]) => ({ path, blob: gitBlobId(bytes), mode, bytes: bytes.length }));
  add('files.json', json({ schemaVersion: 1, package: PACKAGE_NAME, packageVersion, files }));

  const ordered = [...entries].sort(([left], [right]) => (left < right ? -1 : 1));
  return { tgz: tarGzip(ordered), files, hosted: [...hosted.keys()].sort() };
}

/** The releases whose hosted skill versions the artifact carries, oldest first. */
export function hostedReleaseSkills({ root, treeish, currentVersion, catalog, skills, sourceRoots }) {
  const releases = [];
  for (const tag of releaseTagsSince(root, FIRST_ARTIFACT_RELEASE, treeish)) {
    if (tag === `v${currentVersion}`) continue;
    const lock = readJsonAt(root, tag, LOCK_PATH);
    if (!lock) continue;
    const tagged = new Map();
    for (const [id, entry] of Object.entries(lock.skills)) {
      const external = entry.source.commit;
      const sourceRoot = external ? sourceRoots.get(entry.source.repository) : root;
      if (!sourceRoot) throw new Error(`${tag} ${id}: a checkout of ${entry.source.repository} is needed for its hosted files`);
      const revision = external ? entry.source.commit : tag;
      tagged.set(id, { id, version: entry.version, files: listTreeFiles(sourceRoot, revision, entry.source.path), root: sourceRoot, revision });
    }
    releases.push({ tag, skills: tagged });
  }
  const current = new Map(catalog.skills.map((entry) => [entry.id, { id: entry.id, version: entry.version, ...skills.get(entry.id) }]));
  releases.push({ tag: `v${currentVersion}`, skills: current });
  return releases;
}

// ---------------------------------------------------------------------------
// a reproducible tar.gz (ustar, fixed owner and time, gzip with no name or time)

export function tarGzip(entries) {
  const blocks = [];
  for (const [path, { bytes, mode }] of entries) {
    blocks.push(tarHeader(path, bytes.length, mode === '100755' ? 0o755 : 0o644));
    blocks.push(bytes);
    const padding = (512 - (bytes.length % 512)) % 512;
    if (padding) blocks.push(Buffer.alloc(padding));
  }
  blocks.push(Buffer.alloc(1024));
  const gz = gzipSync(Buffer.concat(blocks), { level: 9 });
  gz[9] = 0xff; // operating system "unknown", so the bytes do not depend on the platform
  return gz;
}

function tarHeader(path, size, mode) {
  const header = Buffer.alloc(512);
  let name = path;
  let prefix = '';
  if (Buffer.byteLength(name) > 100) {
    let split = -1;
    for (let index = path.indexOf('/'); index >= 0; index = path.indexOf('/', index + 1)) {
      if (Buffer.byteLength(path.slice(index + 1)) <= 100 && Buffer.byteLength(path.slice(0, index)) <= 155) { split = index; break; }
    }
    if (split < 0) throw new Error(`Path too long for the artifact: ${path}`);
    prefix = path.slice(0, split);
    name = path.slice(split + 1);
  }
  const write = (value, offset, length) => header.write(value, offset, length, 'utf8');
  const octal = (value, length) => value.toString(8).padStart(length - 1, '0');
  write(name, 0, 100);
  write(octal(mode, 8), 100, 8);
  write(octal(0, 8), 108, 8);
  write(octal(0, 8), 116, 8);
  write(octal(size, 12), 124, 12);
  write(octal(0, 12), 136, 12);
  header.fill(0x20, 148, 156);
  write('0', 156, 1);
  write('ustar\u0000', 257, 6);
  write('00', 263, 2);
  write(prefix, 345, 155);
  let checksum = 0;
  for (const byte of header) checksum += byte;
  write(`${checksum.toString(8).padStart(6, '0')}\u0000 `, 148, 8);
  return header;
}

/** Read a tar.gz written by tarGzip (or any plain ustar archive): Map<path, Buffer>. */
export function readTarGzip(gz) {
  const tar = gunzipSync(gz);
  const files = new Map();
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const text = (start, length) => header.subarray(start, start + length).toString('utf8').replace(/\0.*$/s, '');
    const name = text(0, 100);
    const prefix = text(345, 155);
    const size = Number.parseInt(text(124, 12).trim() || '0', 8);
    const path = prefix ? `${prefix}/${name}` : name;
    if (text(156, 1) === '0' || text(156, 1) === '') files.set(path, Buffer.from(tar.subarray(offset + 512, offset + 512 + size)));
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

// ---------------------------------------------------------------------------
// misc

export function isSafePath(path) {
  if (!path || path.startsWith('/') || path.includes('\\') || /^[a-zA-Z]:/.test(path)) return false;
  return path.split('/').every((part) => part !== '' && part !== '.' && part !== '..'
    && !/[<>:"|?*\x00-\x1f]/.test(part) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));
}

export function readText(root, path) {
  return readFileSync(join(root, path), 'utf8');
}

export function fileExists(root, path) {
  return existsSync(join(root, path));
}

/** Call `probe` now and then every `everySeconds` until it is true (returns true) or `minutes` have passed (false). */
export function waitUntil(probe, { minutes, everySeconds, sleep = sleepSeconds }) {
  for (let waited = 0; ; waited += everySeconds) {
    if (probe()) return true;
    if (waited + everySeconds > minutes * 60) return false;
    sleep(everySeconds);
  }
}

function sleepSeconds(seconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000);
}

/** [node, npm-cli.js]: npm without a shell on every platform. */
export function npmCommand() {
  // npm on PATH is a symlink to npm-cli.js on macOS/Linux and an npm.cmd shim beside node_modules on Windows.
  const onPath = (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean).flatMap((directory) => {
    const shim = join(directory, 'npm');
    const resolved = existsSync(shim) ? realpathSync(shim) : '';
    return [resolved, join(directory, 'node_modules', 'npm', 'bin', 'npm-cli.js')];
  });
  const candidates = [
    process.env.npm_execpath,
    join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    ...onPath,
  ].filter((path) => path && path.endsWith('npm-cli.js') && existsSync(path));
  if (!candidates.length) throw new Error('Cannot locate npm-cli.js next to this Node.js');
  return [process.execPath, candidates[0]];
}
