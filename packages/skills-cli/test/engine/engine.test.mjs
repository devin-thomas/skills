import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join, resolve, sep } from 'node:path';
import test from 'node:test';
import { installSkills, removeSkills, updateSkills } from '../../dist/engine/index.js';

const revision = 'b'.repeat(40);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
function skill(id, prerequisites = []) {
  return { id, slug: id, title: id, summary: id, category: 'build', order: 1, sourceRepo: 'devin-thomas/skills', sourcePath: `${id}/SKILL.md`, sourceVersion: null, sourceRevision: revision, sourceRef: 'main', public: true, ownedBy: 'devin-thomas', relatedSkills: [], prerequisites, recommendationOnly: false };
}

function fixture() {
  const base = skill('surface-sweep');
  const root = skill('surface-sweep-showcase', [{ skillId: base.id }]);
  const snapshot = { version: '1.0.0', categories: ['plan', 'build', 'specialized', 'fun'], skills: [base, root] };
  const skills = Object.fromEntries(snapshot.skills.map((entry) => {
    const bytes = Buffer.from(`# ${entry.id}\n`);
    return [entry.id, { sourceRevision: revision, files: [{ path: 'SKILL.md', contentBase64: bytes.toString('base64'), sha256: digest(bytes) }] }];
  }));
  const bundle = { schemaVersion: '1.0.0', manifest: snapshot, skills };
  const files = new Map();
  const states = new Map();
  const journals = new Map();
  const ports = {
    fs: {
      readFile: async (path) => files.get(path),
      listFiles: async (directory) => [...files.keys()].filter((path) => path.startsWith(`${resolve(directory)}${sep}`)),
      assertSafePath: async () => {},
      writeFile: async (path, bytes) => files.set(path, Uint8Array.from(bytes)),
      mkdir: async () => {},
      remove: async (path) => { files.delete(path); },
      removeEmptyDirectory: async () => false,
    },
    state: { load: async (key) => states.get(key), save: async (key, state) => { states.set(key, structuredClone(state)); } },
    lock: { withLock: async (_key, action) => action() },
    journal: {
      load: async (key) => journals.get(key),
      save: async (key, journal) => { journals.set(key, structuredClone(journal)); },
      clear: async (key) => { journals.delete(key); },
    },
  };
  const request = { requestedIds: ['surface-sweep-showcase'], snapshot, bundle, target: { id: 'cursor', scope: 'project', rootPath: '/project', installDir: '/project/.agents/skills' }, stateKey: '/project/.uppercut-skills' };
  return { request, ports, files, states, journals };
}

function seedBundledFiles(request, files, ids = ['surface-sweep', 'surface-sweep-showcase']) {
  for (const id of ids) {
    for (const file of request.bundle.skills[id].files) {
      files.set(join(resolve(request.target.installDir), id, ...file.path.split('/')), Buffer.from(file.contentBase64, 'base64'));
    }
  }
}

test('install adopts a complete byte-identical bundle without rewriting files', async () => {
  const { request, ports, files, states, journals } = fixture();
  seedBundledFiles(request, files);
  let writes = 0;
  const write = ports.fs.writeFile;
  ports.fs.writeFile = async (...args) => { writes += 1; await write(...args); };
  const before = new Map([...files].map(([path, bytes]) => [path, Uint8Array.from(bytes)]));

  const result = await installSkills(request, ports);

  assert.equal(result.outcome, 'complete');
  assert.deepEqual(result.changes.map(({ skillId }) => skillId), ['surface-sweep', 'surface-sweep-showcase']);
  assert.equal(writes, 0);
  assert.deepEqual([...files.keys()], [...before.keys()]);
  for (const [path, bytes] of before) assert.deepEqual(Uint8Array.from(files.get(path)), bytes);
  assert.deepEqual(states.get(request.stateKey), result.state);
  assert.equal(journals.has(request.stateKey), false);
  assert.deepEqual(Object.keys(result.state.skills), ['surface-sweep', 'surface-sweep-showcase']);
});

test('install refuses adoption when an existing skill has different bytes', async () => {
  const { request, ports, files, states, journals } = fixture();
  seedBundledFiles(request, files);
  files.set(join(resolve(request.target.installDir), 'surface-sweep-showcase', 'SKILL.md'), Buffer.from('local edit'));

  await assert.rejects(installSkills(request, ports), /differs from the planned bundle/i);

  assert.equal(states.has(request.stateKey), false);
  assert.equal(journals.has(request.stateKey), false);
});

test('install refuses partial and extra-file skill trees during adoption', async (t) => {
  await t.test('partial bundle', async () => {
    const { request, ports, files, states } = fixture();
    const extraBytes = Buffer.from('extra planned file');
    request.bundle.skills['surface-sweep'].files.push({
      path: 'README.md',
      contentBase64: extraBytes.toString('base64'),
      sha256: digest(extraBytes),
    });
    files.set(join(resolve(request.target.installDir), 'surface-sweep', 'SKILL.md'), Buffer.from('# surface-sweep\n'));

    await assert.rejects(installSkills({ ...request, requestedIds: ['surface-sweep'] }, ports), /do not exactly match/i);
    assert.equal(states.has(request.stateKey), false);
  });

  await t.test('extra unowned file', async () => {
    const { request, ports, files, states } = fixture();
    seedBundledFiles(request, files);
    const notePath = join(resolve(request.target.installDir), 'surface-sweep-showcase', 'NOTES.md');
    files.set(notePath, Buffer.from('keep me'));

    await assert.rejects(installSkills(request, ports), /do not exactly match/i);
    assert.equal(states.has(request.stateKey), false);
    assert.equal(files.get(notePath).toString(), 'keep me');
  });
});

test('install refuses adoption when listing detects a symlinked entry', async () => {
  const { request, ports, files, states } = fixture();
  seedBundledFiles(request, files);
  const listFiles = ports.fs.listFiles;
  ports.fs.listFiles = async (directory) => {
    if (directory.endsWith(`${sep}surface-sweep`)) throw new Error('Managed path is a symlink');
    return listFiles(directory);
  };

  await assert.rejects(installSkills(request, ports), /symlink/i);

  assert.equal(states.has(request.stateKey), false);
});

test('install resolves dependencies, repeats as unchanged, and remove retains promoted roots', async () => {
  const { request, ports, files } = fixture();
  const first = await installSkills(request, ports);
  assert.deepEqual(first.resolvedIds, ['surface-sweep', 'surface-sweep-showcase']);
  assert.equal(files.size, 2);
  assert.equal((await installSkills(request, ports)).outcome, 'unchanged');
  await installSkills({ ...request, requestedIds: ['surface-sweep'] }, ports);
  await removeSkills(request, ports);
  assert.equal(files.size, 1);
});

test('remove preserves modified managed bytes and rejects the operation', async () => {
  const { request, ports, files } = fixture();
  await installSkills(request, ports);
  const path = [...files.keys()][0];
  files.set(path, Buffer.from('user edit'));
  await assert.rejects(removeSkills(request, ports), /modified/i);
  assert.equal(files.get(path).toString(), 'user edit');
});

test('remove uses saved dependency receipts when the selected ID is absent from a stale catalog', async () => {
  const { request, ports, files } = fixture();
  await installSkills(request, ports);
  await installSkills({ ...request, requestedIds: ['surface-sweep'] }, ports);
  const staleRequest = { ...request, snapshot: { ...request.snapshot, skills: [request.snapshot.skills[0]] } };
  await removeSkills(staleRequest, ports);
  assert.equal(files.size, 1);
});

test('a partially written dependency transaction restores every touched destination', async () => {
  const { request, ports, files } = fixture();
  const write = ports.fs.writeFile;
  let writes = 0;
  ports.fs.writeFile = async (path, bytes) => {
    await write(path, bytes);
    writes += 1;
    if (writes === 2) throw new Error('simulated disk failure');
  };
  await assert.rejects(installSkills(request, ports), /simulated disk failure/);
  assert.equal(files.size, 0);
});

test('no-dependencies installs only explicit roots and reports a degraded result', async () => {
  const { request, ports, files } = fixture();
  const result = await installSkills({ ...request, includeDependencies: false }, ports);
  assert.equal(result.outcome, 'degraded');
  assert.deepEqual(result.resolvedIds, ['surface-sweep-showcase']);
  assert.equal(files.size, 1);
});

test('tampered receipts cannot direct removal outside the selected install directory', async () => {
  const { request, ports, files, states } = fixture();
  await installSkills(request, ports);
  const state = states.get(request.stateKey);
  const receipt = state.skills['surface-sweep-showcase'];
  const originalPath = Object.keys(receipt.files)[0];
  const outsidePath = '/outside/keep.txt';
  receipt.files[outsidePath] = receipt.files[originalPath];
  delete receipt.files[originalPath];
  files.set(outsidePath, Buffer.from('user data'));
  await assert.rejects(removeSkills(request, ports), /escapes installation target/i);
  assert.equal(files.get(outsidePath).toString(), 'user data');
});

test('an interrupted transaction journal restores original bytes before the next update', async () => {
  const { request, ports, files, states, journals } = fixture();
  await installSkills(request, ports);
  const path = [...files.keys()][0];
  const original = Uint8Array.from(files.get(path));
  const stateBefore = structuredClone(states.get(request.stateKey));
  const partial = Buffer.from('partially written bytes');
  files.set(path, partial);
  journals.set(request.stateKey, {
    version: 1,
    stateBefore,
    files: [{ path, existed: true, afterExisted: true, bytesBase64: Buffer.from(original).toString('base64'), sha256: digest(original), afterSha256: digest(partial) }],
  });
  const result = await installSkills(request, ports);
  assert.equal(result.outcome, 'unchanged');
  assert.deepEqual(files.get(path), original);
  assert.equal(journals.has(request.stateKey), false);
});

test('recovery preserves bytes that do not match either the before or planned result', async () => {
  const { request, ports, files, states, journals } = fixture();
  await installSkills(request, ports);
  const path = [...files.keys()][0];
  const original = Uint8Array.from(files.get(path));
  const unexpected = Buffer.from('user edit after interruption');
  files.set(path, unexpected);
  journals.set(request.stateKey, {
    version: 1,
    stateBefore: structuredClone(states.get(request.stateKey)),
    files: [{ path, existed: true, afterExisted: true, bytesBase64: Buffer.from(original).toString('base64'), sha256: digest(original), afterSha256: digest(Buffer.from('planned bytes')) }],
  });
  await assert.rejects(installSkills(request, ports), /preserving it for manual recovery/i);
  assert.equal(files.get(path).toString(), unexpected.toString());
  assert.equal(journals.has(request.stateKey), true);
});

function channelSource(revision, label, githubRootDependsOnBundled = false) {
  const entries = [
    skill('surface-sweep'),
    skill('quick-build', githubRootDependsOnBundled ? [{ skillId: 'surface-sweep' }] : []),
  ].map((entry) => ({ ...entry, sourceRevision: revision }));
  const snapshot = { version: '1.0.0', categories: ['plan', 'build', 'specialized', 'fun'], skills: entries };
  const skills = Object.fromEntries(entries.map((entry) => {
    const bytes = Buffer.from(`# ${entry.id} ${label}\n`);
    return [entry.id, { sourceRevision: revision, files: [{ path: 'SKILL.md', contentBase64: bytes.toString('base64'), sha256: digest(bytes) }] }];
  }));
  return { snapshot, bundle: { schemaVersion: '1.0.0', manifest: snapshot, skills } };
}

test('one update refreshes disjoint bundled and GitHub roots from their own sources', async () => {
  const { request, ports, files, states } = fixture();
  const bundledV1 = channelSource('b'.repeat(40), 'bundled-v1');
  const githubV1 = channelSource('c'.repeat(40), 'github-v1');
  const sourcesV1 = { bundled: bundledV1, github: githubV1 };
  await installSkills({ ...request, requestedIds: ['surface-sweep'], ...bundledV1, sources: sourcesV1, channel: 'bundled' }, ports);
  await installSkills({ ...request, requestedIds: ['quick-build'], ...githubV1, sources: sourcesV1, channel: 'github' }, ports);

  const bundledV2 = channelSource('d'.repeat(40), 'bundled-v2');
  const githubV2 = channelSource('e'.repeat(40), 'github-v2');
  const updated = await updateSkills({ ...request, requestedIds: [], ...bundledV2, sources: { bundled: bundledV2, github: githubV2 } }, ports);
  assert.deepEqual(updated.changes.map(({ skillId }) => skillId), ['surface-sweep', 'quick-build']);
  assert.equal(updated.state.rootChannels['surface-sweep'], 'bundled');
  assert.equal(updated.state.rootChannels['quick-build'], 'github');
  assert.equal(updated.state.skills['surface-sweep'].sourceRevision, 'd'.repeat(40));
  assert.equal(updated.state.skills['quick-build'].sourceRevision, 'e'.repeat(40));
  assert.equal(updated.state.skills['surface-sweep'].channel, 'bundled');
  assert.equal(updated.state.skills['quick-build'].channel, 'github');
  const bundledPath = Object.keys(updated.state.skills['surface-sweep'].files)[0];
  const githubPath = Object.keys(updated.state.skills['quick-build'].files)[0];
  assert.equal(Buffer.from(files.get(bundledPath)).toString(), '# surface-sweep bundled-v2\n');
  assert.equal(Buffer.from(files.get(githubPath)).toString(), '# quick-build github-v2\n');
  assert.deepEqual(states.get(request.stateKey), updated.state);
});

test('mixed-channel shared dependency conflict stops before any writes', async () => {
  const { request, ports, files, states, journals } = fixture();
  const bundled = channelSource('b'.repeat(40), 'bundled');
  const github = channelSource('c'.repeat(40), 'github');
  const sources = { bundled, github };
  await installSkills({ ...request, requestedIds: ['surface-sweep'], ...bundled, sources, channel: 'bundled' }, ports);
  await installSkills({ ...request, requestedIds: ['quick-build'], ...github, sources, channel: 'github' }, ports);
  const beforeFiles = new Map([...files].map(([path, bytes]) => [path, Uint8Array.from(bytes)]));
  const beforeState = structuredClone(states.get(request.stateKey));
  const conflictingGithub = channelSource('d'.repeat(40), 'github-next', true);
  await assert.rejects(
    updateSkills({ ...request, requestedIds: [], ...bundled, sources: { bundled, github: conflictingGithub } }, ports),
    /Conflicting content channels for shared skill surface-sweep/,
  );
  assert.deepEqual(files, beforeFiles);
  assert.deepEqual(states.get(request.stateKey), beforeState);
  assert.equal(journals.has(request.stateKey), false);
});

function retiredEngineFixture() {
  const { request, ports, files, states, journals } = fixture();
  const sweep = skill('surface-sweep');
  const showcase = skill('surface-sweep-showcase', [{ skillId: 'surface-sweep' }]);
  const consumer = skill('execute-task-cycles', [{ skillId: 'surface-sweep' }]);
  const catalogOf = (...entries) => {
    const snapshot = { version: '1.0.0', categories: ['plan', 'build', 'specialized'], skills: entries };
    const skills = Object.fromEntries(entries.map((entry) => {
      const bytes = Buffer.from(`# ${entry.id}\n`);
      return [entry.id, { sourceRevision: revision, files: [{ path: 'SKILL.md', contentBase64: bytes.toString('base64'), sha256: digest(bytes) }] }];
    }));
    return { snapshot, bundle: { schemaVersion: '1.0.0', manifest: snapshot, skills } };
  };
  const before = catalogOf(sweep, showcase, consumer);
  const after = catalogOf(sweep, consumer);
  const withBefore = { ...request, ...before, sources: { bundled: before }, channel: 'bundled' };
  const withAfter = { ...request, ...after, sources: { bundled: after }, channel: 'bundled', retiredIds: ['surface-sweep-showcase'] };
  const path = (id) => join(resolve(request.target.installDir), id, 'SKILL.md');
  return { withBefore, withAfter, ports, files, states, journals, path };
}

test('update removes a retired root with the dependency only it needed, and keeps one a root still needs', async () => {
  const { withBefore, withAfter, ports, files, states, journals, path } = retiredEngineFixture();
  await installSkills({ ...withBefore, requestedIds: ['surface-sweep-showcase', 'execute-task-cycles'] }, ports);
  const result = await updateSkills({ ...withAfter, requestedIds: [] }, ports);
  assert.deepEqual(result.retired, [{ skillId: 'surface-sweep-showcase', action: 'removed' }]);
  assert.equal(files.has(path('surface-sweep-showcase')), false);
  assert.equal(files.has(path('surface-sweep')), true, 'execute-task-cycles still needs it');
  assert.deepEqual(states.get(withAfter.stateKey).roots, ['execute-task-cycles']);
  assert.deepEqual(Object.keys(states.get(withAfter.stateKey).skills).sort(), ['execute-task-cycles', 'surface-sweep']);
  assert.equal(journals.has(withAfter.stateKey), false);

  const alone = retiredEngineFixture();
  await installSkills({ ...alone.withBefore, requestedIds: ['surface-sweep-showcase'] }, alone.ports);
  const removed = await updateSkills({ ...alone.withAfter, requestedIds: [] }, alone.ports);
  assert.deepEqual(removed.retired, [{ skillId: 'surface-sweep-showcase', action: 'removed' }]);
  assert.equal(alone.files.size, 0);
  assert.deepEqual(alone.states.get(alone.withAfter.stateKey).skills, {});
});

test('update keeps a changed retired root and what only it needed, unmanaged and untouched', async () => {
  const { withBefore, withAfter, ports, files, states, path } = retiredEngineFixture();
  await installSkills({ ...withBefore, requestedIds: ['surface-sweep-showcase'] }, ports);
  files.set(path('surface-sweep-showcase'), Buffer.from('local edit'));
  const result = await updateSkills({ ...withAfter, requestedIds: [] }, ports);
  assert.deepEqual(result.retired, [{ skillId: 'surface-sweep-showcase', action: 'kept' }]);
  assert.deepEqual(result.changes, [{ action: 'unmanaged', skillId: 'surface-sweep-showcase' }]);
  assert.equal(Buffer.from(files.get(path('surface-sweep-showcase'))).toString(), 'local edit');
  assert.equal(files.has(path('surface-sweep')), true);
  assert.deepEqual(states.get(withAfter.stateKey), { version: 1, roots: [], rootChannels: {}, skills: {} });
});

test('a failed update restores a retired root it was removing', async () => {
  const { withBefore, withAfter, ports, files, states, path } = retiredEngineFixture();
  await installSkills({ ...withBefore, requestedIds: ['surface-sweep-showcase', 'execute-task-cycles'] }, ports);
  const stateBefore = structuredClone(states.get(withAfter.stateKey));
  const save = ports.state.save;
  let failures = 1;
  ports.state.save = async (key, state) => { if (failures-- > 0) throw new Error('disk full'); return save(key, state); };
  await assert.rejects(updateSkills({ ...withAfter, requestedIds: [] }, ports), /disk full/);
  assert.equal(Buffer.from(files.get(path('surface-sweep-showcase'))).toString(), '# surface-sweep-showcase\n');
  assert.deepEqual(states.get(withAfter.stateKey), stateBefore);
});

test('add carries an installed retired root through untouched and refuses to request one', async () => {
  const { withBefore, withAfter, ports, files, states, path } = retiredEngineFixture();
  await installSkills({ ...withBefore, requestedIds: ['surface-sweep-showcase'] }, ports);
  const retiredReceipt = structuredClone(states.get(withAfter.stateKey).skills['surface-sweep-showcase']);
  const result = await installSkills({ ...withAfter, requestedIds: ['execute-task-cycles'] }, ports);
  assert.deepEqual(result.state.roots, ['surface-sweep-showcase', 'execute-task-cycles']);
  assert.deepEqual(result.state.skills['surface-sweep-showcase'], retiredReceipt);
  assert.equal(files.has(path('surface-sweep-showcase')), true);
  assert.ok(result.state.skills['execute-task-cycles']);
  await assert.rejects(installSkills({ ...withAfter, requestedIds: ['surface-sweep-showcase'] }, ports), /Retired skill cannot be installed/);
});

test('after removals the engine asks for each emptied folder, innermost first, and never above the skill folder', async () => {
  const { withBefore, withAfter, ports, files } = retiredEngineFixture();
  const root = resolve(withBefore.target.installDir);
  // A skill with a nested file, installed by hand-written receipts so the folders are deeper than the fixture's.
  const deep = join(root, 'surface-sweep-showcase', 'references', 'extra', 'note.md');
  await installSkills({ ...withBefore, requestedIds: ['surface-sweep-showcase'] }, ports);
  files.set(deep, Buffer.from('x'));
  const state = await ports.state.load(withBefore.stateKey);
  state.skills['surface-sweep-showcase'].files[deep] = { sha256: digest(Buffer.from('x')), executable: false };
  await ports.state.save(withBefore.stateKey, state);

  const asked = [];
  ports.fs.removeEmptyDirectory = async (path) => { asked.push(path); return true; };
  await updateSkills({ ...withAfter, requestedIds: [] }, ports);
  assert.deepEqual(asked, [
    join(root, 'surface-sweep-showcase', 'references', 'extra'),
    join(root, 'surface-sweep-showcase', 'references'),
    join(root, 'surface-sweep-showcase'),
    join(root, 'surface-sweep'),
  ].sort((left, right) => right.length - left.length));
  assert.ok(asked.every((path) => path.startsWith(`${root}${sep}`) && path !== root), 'the install directory itself is never asked about');

  const removed = retiredEngineFixture();
  await installSkills({ ...removed.withBefore, requestedIds: ['surface-sweep-showcase'] }, removed.ports);
  const folders = [];
  removed.ports.fs.removeEmptyDirectory = async (path) => { folders.push(path); return true; };
  await removeSkills({ ...removed.withBefore, requestedIds: ['surface-sweep-showcase'] }, removed.ports);
  assert.ok(folders.includes(join(resolve(removed.withBefore.target.installDir), 'surface-sweep-showcase')));
});
