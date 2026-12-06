import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { parseArgs } from '../../dist/cli/args.js';
import { main } from '../../dist/cli/main.js';
import { runCli } from '../../dist/cli/node-runtime.js';
import { formatResult } from '../../dist/cli/output.js';
import { bundle2x, changeBundledFile } from '../support/bundle.mjs';
import { fixture, installDirectory, makeProject, readState, restoreInstall, skillFile } from '../support/install-1x.mjs';

const PLAYLIST = 'perfect-playlist left the Uppercut Labs skills catalog in 2.0.0. It ships with Perfect Playlist: python -m pip install perfect-playlist. Details: https://starter.uppercut-labs.com/skills/perfect-playlist';
const VIDCHOPPER_INSTALL = 'Download the latest release for Windows 10/11 x64 or Apple silicon macOS; the app includes the three skills';
const VIDCHOPPER = `vidchopper-cli left the Uppercut Labs skills catalog in 2.0.0. It ships with VidChopper: ${VIDCHOPPER_INSTALL}. Details: https://starter.uppercut-labs.com/skills/vidchopper-cli`;
const REMOVED = 'Removed perfect-playlist: it left the catalog in 2.0.0 and ships with Perfect Playlist. To keep using it: python -m pip install perfect-playlist. Details: https://starter.uppercut-labs.com/skills/perfect-playlist';
const KEPT = `Kept vidchopper-cli because its files were changed locally; it is no longer updated. It left the catalog in 2.0.0 and ships with VidChopper: ${VIDCHOPPER_INSTALL}. Details: https://starter.uppercut-labs.com/skills/vidchopper-cli`;
const UNKNOWN_PREREQUISITE = /Unknown or missing prerequisite skill/;

const SKILL_FILES = (id) => Object.keys(fixture.files).filter((path) => path.startsWith(`${id}/`));

/** A bundle whose no-useless-copy differs from the 1.7.0 bytes, so update has something to refresh. */
function newerBundle() {
  const bundle = bundle2x();
  changeBundledFile(bundle, 'no-useless-copy', 'SKILL.md', '# No Useless Copy, refreshed\n');
  return bundle;
}

async function run(bundle, project, argv) {
  const invocation = parseArgs([...argv, '--host', 'codex', '--project', project, '--json']);
  const outcome = await runCli(invocation, { catalogBundle: bundle });
  return { ...outcome, text: formatResult(outcome.result, false) };
}

function editRetiredRoot(project) {
  writeFileSync(skillFile(project, 'vidchopper-cli/SKILL.md'), 'edited locally\n');
}

function assertFixtureUntouched(project) {
  for (const [relativePath, base64] of Object.entries(fixture.files)) {
    const bytes = readFileSync(skillFile(project, relativePath));
    if (relativePath === 'vidchopper-cli/SKILL.md' && bytes.toString() === 'edited locally\n') continue;
    assert.deepEqual(bytes, Buffer.from(base64, 'base64'), relativePath);
  }
}

test('the fixture is a 1.7.0 bundled-channel install holding both retired skills as managed roots', () => {
  assert.deepEqual(fixture.state.roots, ['perfect-playlist', 'vidchopper-cli', 'no-useless-copy']);
  assert.ok(Object.values(fixture.state.skills).every((receipt) => receipt.channel === 'bundled'));
  assert.ok(Object.values(fixture.state.skills).every((receipt) => Object.values(receipt.files).every(({ sha256 }) => /^[0-9a-f]{64}$/.test(sha256))));
});

test('add of a retired id writes nothing, exits 2 with code retired-skill and prints one line per id on stderr', async (t) => {
  const project = makeProject(t);
  const single = await run(bundle2x(), project, ['add', 'perfect-playlist']);
  assert.equal(single.exitCode, 2);
  assert.equal(single.result.error.code, 'retired-skill');
  assert.equal(single.text, `${PLAYLIST}\nNothing was installed.`);
  assert.equal(existsSync(installDirectory(project)), false);
  assert.equal(existsSync(`${project}/.uppercut-skills`), false);

  const mixed = await run(bundle2x(), project, ['add', 'quick-build', 'vidchopper-cli', 'perfect-playlist', 'execute-task']);
  assert.equal(mixed.exitCode, 2);
  assert.equal(mixed.text, `${VIDCHOPPER}\n${PLAYLIST}\nNothing was installed.`);
  assert.deepEqual(mixed.result.data.retired.map(({ id }) => id), ['vidchopper-cli', 'perfect-playlist']);
  assert.equal(existsSync(installDirectory(project)), false);
});

test('add of a retired id is refused before a host is needed and under --dry-run and --no-dependencies', async () => {
  for (const argv of [['add', 'perfect-playlist'], ['add', 'perfect-playlist', '--dry-run'], ['add', 'perfect-playlist', '-nd']]) {
    const outcome = await runCli(parseArgs([...argv, '--json']), { catalogBundle: bundle2x() }, process.cwd(), process.cwd());
    assert.equal(outcome.exitCode, 2, argv.join(' '));
    assert.equal(outcome.result.error.code, 'retired-skill');
  }
});

test('add of a retired id prints on stderr and nothing on stdout; with --json the envelope is on stdout', async (t) => {
  const project = makeProject(t);
  const capture = () => { const chunks = []; return { chunks, write: (text) => chunks.push(text) }; };
  const previous = process.exitCode;
  t.after(() => { process.exitCode = previous; });

  const stdout = capture();
  const stderr = capture();
  await main(['add', 'perfect-playlist', '--host', 'codex', '--project', project], { catalogBundle: bundle2x(), stdout, stderr });
  assert.equal(process.exitCode, 2);
  assert.deepEqual(stdout.chunks, []);
  assert.equal(stderr.chunks.join(''), `${PLAYLIST}\nNothing was installed.\n`);

  const jsonOut = capture();
  const jsonErr = capture();
  await main(['add', 'perfect-playlist', '--host', 'codex', '--project', project, '--json'], { catalogBundle: bundle2x(), stdout: jsonOut, stderr: jsonErr });
  assert.equal(process.exitCode, 2);
  assert.deepEqual(jsonErr.chunks, []);
  assert.equal(JSON.parse(jsonOut.chunks.join('')).error.code, 'retired-skill');
});

test('--latest and --channel github exit 2 and print the removal message alone on stderr', async (t) => {
  const previous = process.exitCode;
  t.after(() => { process.exitCode = previous; });
  for (const argv of [['list', '--latest'], ['add', 'quick-build', '--latest', '--host', 'codex'], ['update', '--channel', 'github']]) {
    const stdout = { chunks: [], write(text) { this.chunks.push(text); } };
    const stderr = { chunks: [], write(text) { this.chunks.push(text); } };
    process.exitCode = 0;
    await main(argv, { catalogBundle: bundle2x(), stdout, stderr });
    assert.equal(process.exitCode, 2, argv.join(' '));
    assert.deepEqual(stdout.chunks, []);
    assert.equal(stderr.chunks.join(''), '--latest was removed in 2.0.0. Each installer version carries its own pinned catalog; run npx @uppercut-labs/skills@latest update to get the newest skills.\n');
  }
});

test('list shows catalog skills, a blank line, then the pointer entries', async () => {
  const outcome = await runCli(parseArgs(['list']), { catalogBundle: bundle2x() });
  assert.equal(outcome.exitCode, 0);
  assert.ok(!outcome.result.data.some(({ id }) => id === 'perfect-playlist' || id === 'vidchopper-cli'));
  const lines = formatResult(outcome.result, false).split('\n');
  const header = lines.indexOf('Ships with its product:');
  assert.ok(header > 1);
  assert.equal(lines[header - 1], '');
  assert.deepEqual(lines.slice(header + 1), [
    'agent-native  Agent Native  npm install @uppercut-labs/agent-native',
    'cappy  Cappy  npm install --save-dev @uppercut-labs/cappy',
    'editbay  EditBay  claude plugin marketplace add devin-thomas/editbay, then claude plugin install editbay@editbay',
    'perfect-playlist  Perfect Playlist  python -m pip install perfect-playlist',
    `vidchopper  VidChopper  ${VIDCHOPPER_INSTALL}`,
  ]);
  assert.ok(lines.slice(0, header - 1).every((line) => !line.startsWith('Ships')));
  assert.equal(outcome.result.pointers.length, 5);
});

test('show of a retired id prints the pointer and exits 0, without the closing add line', async () => {
  const shown = await runCli(parseArgs(['show', 'perfect-playlist', 'quick-build']), { catalogBundle: bundle2x() });
  assert.equal(shown.exitCode, 0);
  const [retired, skill] = shown.result.data;
  assert.equal(retired.kind, 'retired');
  assert.equal(retired.message, PLAYLIST);
  assert.equal(retired.install[0].kind, 'pypi');
  assert.equal(skill.id, 'quick-build');
  const text = formatResult(shown.result, false);
  assert.ok(text.startsWith(`${PLAYLIST}\n\nQuick Build (quick-build)`));
  assert.doesNotMatch(text, /Nothing was installed/);
  assert.doesNotMatch(text, UNKNOWN_PREREQUISITE);
});

test('doctor reports a retired root as a warning and the install stays healthy', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  editRetiredRoot(project);
  const outcome = await run(newerBundle(), project, ['doctor']);
  assert.equal(outcome.exitCode, 0);
  assert.equal(outcome.result.data.healthy, true);
  assert.deepEqual(outcome.result.data.problems, []);
  assert.deepEqual(outcome.result.warnings, [
    'Retired skill installed: perfect-playlist (ships with Perfect Playlist; run update to remove the unchanged copy)',
    'Retired skill installed: vidchopper-cli (ships with VidChopper; run update to remove the unchanged copy)',
  ]);
  assert.equal(formatResult(outcome.result, false), ['Managed skills are healthy.', ...outcome.result.warnings].join('\n'));
  assertFixtureUntouched(project);
});

test('doctor still reports a modified file of an ordinary root as a problem', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  writeFileSync(skillFile(project, 'no-useless-copy/SKILL.md'), 'edited locally\n');
  const outcome = await run(newerBundle(), project, ['doctor']);
  assert.equal(outcome.result.data.healthy, false);
  assert.ok(outcome.result.data.problems.some((problem) => problem.startsWith('Modified managed file')));
  assert.equal(outcome.result.data.warnings.length, 2);
});

test('update removes the unchanged retired root, keeps and unmanages the edited one, and updates every other root', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  editRetiredRoot(project);

  const outcome = await run(newerBundle(), project, ['update']);
  assert.equal(outcome.exitCode, 0, outcome.text);
  assert.equal(outcome.text, [REMOVED, KEPT, 'update completed.'].join('\n'));
  assert.deepEqual(outcome.result.notices, [REMOVED, KEPT]);
  assert.deepEqual(outcome.result.data.retired, [{ skillId: 'perfect-playlist', action: 'removed' }, { skillId: 'vidchopper-cli', action: 'kept' }]);

  for (const path of SKILL_FILES('perfect-playlist')) assert.equal(existsSync(skillFile(project, path)), false, path);
  assert.equal(readFileSync(skillFile(project, 'vidchopper-cli/SKILL.md'), 'utf8'), 'edited locally\n');
  for (const path of SKILL_FILES('vidchopper-cli').filter((file) => file !== 'vidchopper-cli/SKILL.md')) {
    assert.deepEqual(readFileSync(skillFile(project, path)), Buffer.from(fixture.files[path], 'base64'), path);
  }
  assert.equal(readFileSync(skillFile(project, 'no-useless-copy/SKILL.md'), 'utf8'), '# No Useless Copy, refreshed\n');

  const state = readState(project);
  assert.deepEqual(state.roots, ['no-useless-copy']);
  assert.deepEqual(Object.keys(state.skills), ['no-useless-copy']);
  assert.deepEqual(Object.keys(state.rootChannels), ['no-useless-copy']);
  assert.deepEqual(outcome.result.data.changes, [{ action: 'removed', skillId: 'perfect-playlist' }, { action: 'unmanaged', skillId: 'vidchopper-cli' }, { action: 'updated', skillId: 'no-useless-copy' }]);

  const again = await run(newerBundle(), project, ['update']);
  assert.equal(again.exitCode, 0);
  assert.equal(again.text, 'Already up to date.');
  assert.equal(again.result.notices, undefined);

  const doctor = await run(newerBundle(), project, ['doctor']);
  assert.equal(doctor.result.data.healthy, true);
  assert.equal(doctor.result.warnings, undefined);
  assert.equal(doctor.result.data.installed.includes('vidchopper-cli'), false);
});

test('update removes every file of an unchanged retired root and can leave nothing managed', async (t) => {
  const project = makeProject(t);
  restoreInstall(project, (state) => {
    state.roots = ['perfect-playlist'];
    state.rootChannels = { 'perfect-playlist': 'bundled' };
    delete state.skills['vidchopper-cli'];
    delete state.skills['no-useless-copy'];
  });
  const outcome = await run(bundle2x(), project, ['update']);
  assert.equal(outcome.exitCode, 0);
  assert.equal(outcome.text, `${REMOVED}\nupdate completed.`);
  for (const path of SKILL_FILES('perfect-playlist')) assert.equal(existsSync(skillFile(project, path)), false, path);
  assert.deepEqual(readState(project).roots, []);
});

test('update removes a retired root that is missing a file the receipt lists', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  rmSync(skillFile(project, 'perfect-playlist/agents/openai.yaml'));
  const outcome = await run(bundle2x(), project, ['update']);
  assert.equal(outcome.exitCode, 0);
  assert.equal(outcome.result.data.retired.find(({ skillId }) => skillId === 'perfect-playlist').action, 'removed');
  assert.equal(existsSync(skillFile(project, 'perfect-playlist/SKILL.md')), false);
});

test('update with an id, and --dry-run, handle retired roots the same way and never print the 1.x wording', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  editRetiredRoot(project);

  const plan = await run(newerBundle(), project, ['update', '--dry-run']);
  assert.equal(plan.exitCode, 0, plan.text);
  assert.deepEqual(plan.result.data.retired, [{ skillId: 'perfect-playlist', action: 'removed' }, { skillId: 'vidchopper-cli', action: 'kept' }]);
  assert.deepEqual(plan.result.resolvedIds, ['no-useless-copy']);
  assertFixtureUntouched(project);
  assert.deepEqual(readState(project).roots, fixture.state.roots);

  const named = await run(newerBundle(), project, ['update', 'no-useless-copy']);
  assert.equal(named.exitCode, 0, named.text);
  assert.equal(named.text, [REMOVED, KEPT, 'update completed.'].join('\n'));
  assert.deepEqual(readState(project).roots, ['no-useless-copy']);
});

test('add of an ordinary skill leaves installed retired roots exactly as they are', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  const outcome = await run(newerBundle(), project, ['add', 'execute-task-cycles']);
  assert.equal(outcome.exitCode, 0, outcome.text);
  assert.doesNotMatch(outcome.text, UNKNOWN_PREREQUISITE);
  assertFixtureUntouched(project);
  const state = readState(project);
  assert.deepEqual(state.roots, ['perfect-playlist', 'vidchopper-cli', 'no-useless-copy', 'execute-task-cycles']);
  assert.deepEqual(
    Object.values(state.skills['perfect-playlist'].files).map(({ sha256 }) => sha256),
    Object.values(fixture.state.skills['perfect-playlist'].files).map(({ sha256 }) => sha256),
  );
  assert.ok(state.skills['execute-task'], 'the dependency is installed');
  assert.equal(state.skills['no-useless-copy'].channel, 'bundled');
  assert.equal(readFileSync(skillFile(project, 'no-useless-copy/SKILL.md'), 'utf8').startsWith('# No Useless Copy, refreshed'), false, 'add does not refresh other roots');
});

test('remove works for a retired root from the managed state alone', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  editRetiredRoot(project);
  const removed = await run(newerBundle(), project, ['remove', 'perfect-playlist']);
  assert.equal(removed.exitCode, 0, removed.text);
  assert.equal(removed.text, 'Removed perfect-playlist.');
  assert.equal(existsSync(skillFile(project, 'perfect-playlist/SKILL.md')), false);
  assert.deepEqual(readState(project).roots, ['vidchopper-cli', 'no-useless-copy']);

  const refused = await run(newerBundle(), project, ['remove', 'vidchopper-cli']);
  assert.equal(refused.exitCode, 5);
  assert.equal(refused.result.error.code, 'local-conflict');
  assert.match(refused.text, /Managed file was modified; refusing removal/);
});

test('update converts a 1.x GitHub-channel receipt to the bundled channel', async (t) => {
  const project = makeProject(t);
  restoreInstall(project, (state) => {
    state.rootChannels['no-useless-copy'] = 'github';
    state.skills['no-useless-copy'].channel = 'github';
    state.skills['no-useless-copy'].sourceRevision = 'c'.repeat(40);
  });
  const outcome = await run(newerBundle(), project, ['update', 'no-useless-copy']);
  assert.equal(outcome.exitCode, 0, outcome.text);
  const state = readState(project);
  assert.equal(state.rootChannels['no-useless-copy'], 'bundled');
  assert.equal(state.skills['no-useless-copy'].channel, 'bundled');
  assert.notEqual(state.skills['no-useless-copy'].sourceRevision, 'c'.repeat(40));
  assert.equal(readFileSync(skillFile(project, 'no-useless-copy/SKILL.md'), 'utf8'), '# No Useless Copy, refreshed\n');
});

test('a GitHub-channel root that update does not select still resolves from the bundle', async (t) => {
  const project = makeProject(t);
  restoreInstall(project, (state) => {
    state.rootChannels['no-useless-copy'] = 'github';
    state.skills['no-useless-copy'].channel = 'github';
  });
  const outcome = await run(newerBundle(), project, ['add', 'execute-task']);
  assert.equal(outcome.exitCode, 0, outcome.text);
  assert.equal(readState(project).rootChannels['no-useless-copy'], 'bundled');
});


test('update never deletes a file outside the retired skill own folder, even when a receipt names it with the right hash', async (t) => {
  for (const place of ['outside the install directory', 'in another skill folder']) {
    const project = makeProject(t);
    const victim = place === 'outside the install directory' ? join(project, 'victim.txt') : skillFile(project, 'no-useless-copy/SKILL.md');
    const victimBytes = place === 'outside the install directory' ? 'not a skill file\n' : null;
    restoreInstall(project, (state) => {
      if (victimBytes !== null) writeFileSync(victim, victimBytes);
      const bytes = readFileSync(victim);
      state.skills['perfect-playlist'].files[victim] = { sha256: createHash('sha256').update(bytes).digest('hex'), executable: false };
    });
    const before = readFileSync(victim);
    const outcome = await run(newerBundle(), project, ['update']);
    assert.notEqual(outcome.exitCode, 0, place);
    assert.match(outcome.text, /escapes installation target/, place);
    assert.deepEqual(readFileSync(victim), before, place);
    assertFixtureUntouched(project);
    assert.deepEqual(readState(project).roots, fixture.state.roots, place);
  }
});

test('update refuses to touch a retired root whose file was replaced by a symlink, and leaves the link target alone', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  const outside = join(project, 'outside.txt');
  writeFileSync(outside, 'keep me\n');
  const target = skillFile(project, 'perfect-playlist/dvn.json');
  rmSync(target);
  try { symlinkSync(outside, target); } catch (error) {
    if (error?.code === 'EPERM' || error?.code === 'EACCES') return t.skip('symlinks need a privilege this account lacks');
    throw error;
  }
  const outcome = await run(newerBundle(), project, ['update']);
  assert.notEqual(outcome.exitCode, 0);
  assert.match(outcome.text, /symlink/i);
  assert.equal(readFileSync(outside, 'utf8'), 'keep me\n');
  assert.equal(existsSync(skillFile(project, 'perfect-playlist/SKILL.md')), true);
  assert.deepEqual(readState(project).roots, fixture.state.roots);
});

test('update leaves no empty folder behind a removed retired root, and keeps a folder that holds a file of the user', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  const installed = installDirectory(project);
  const subfolders = [...new Set(SKILL_FILES('perfect-playlist').map((path) => path.split('/').slice(0, -1).join('/')).filter((folder) => folder.includes('/')))];
  assert.ok(subfolders.length > 0, 'the fixture has a subfolder to leave empty');
  const keptNote = skillFile(project, 'vidchopper-cli/mine/notes.txt');
  mkdirSync(dirname(keptNote), { recursive: true });
  writeFileSync(keptNote, 'my notes\n');

  const outcome = await run(newerBundle(), project, ['update']);
  assert.equal(outcome.exitCode, 0, outcome.text);
  for (const folder of subfolders) assert.equal(existsSync(join(installed, ...folder.split('/'))), false, folder);
  assert.equal(existsSync(join(installed, 'perfect-playlist')), false, 'the skill folder goes with its last file');
  assert.equal(existsSync(join(installed, 'no-useless-copy')), true);
  assert.equal(readFileSync(keptNote, 'utf8'), 'my notes\n');
  assert.equal(existsSync(installed), true, 'the install directory is never removed');
});

test('an empty folder of the user inside a removed skill stays, and so does the skill folder that holds it', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  const mine = skillFile(project, 'perfect-playlist/mine');
  mkdirSync(mine);
  const outcome = await run(newerBundle(), project, ['update']);
  assert.equal(outcome.exitCode, 0, outcome.text);
  assert.equal(existsSync(mine), true, 'a folder the installer did not empty is never removed');
  for (const path of SKILL_FILES('perfect-playlist')) assert.equal(existsSync(skillFile(project, path)), false, path);
});

test('remove leaves no empty folder behind the skill it removes and keeps the install directory', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  const removed = await run(newerBundle(), project, ['remove', 'perfect-playlist']);
  assert.equal(removed.exitCode, 0, removed.text);
  assert.equal(existsSync(join(installDirectory(project), 'perfect-playlist')), false);
  assert.equal(existsSync(skillFile(project, 'no-useless-copy/SKILL.md')), true);
  assert.equal(existsSync(installDirectory(project)), true);
});

test('a folder that cannot be removed stays and the update still succeeds', async (t) => {
  if (process.platform === 'win32' || process.getuid?.() === 0) return t.skip('needs POSIX permissions that bind the current account');
  const project = makeProject(t);
  restoreInstall(project);
  const installed = installDirectory(project);
  chmodSync(installed, 0o555);
  let outcome;
  try { outcome = await run(newerBundle(), project, ['update']); }
  finally { chmodSync(installed, 0o755); }
  assert.equal(outcome.exitCode, 0, outcome.text);
  assert.match(outcome.text, /Removed perfect-playlist/);
  for (const path of SKILL_FILES('perfect-playlist')) assert.equal(existsSync(skillFile(project, path)), false, path);
  assert.equal(existsSync(join(installed, 'perfect-playlist')), true, 'the folder its parent will not let go of stays');
  assert.deepEqual(readState(project).roots, ['no-useless-copy']);
});

test('an extra file in a removed skill keeps its own folder and every folder above it up to the skill folder', async (t) => {
  const project = makeProject(t);
  restoreInstall(project);
  const note = skillFile(project, 'perfect-playlist/agents/notes.txt');
  writeFileSync(note, 'mine\n');
  const outcome = await run(newerBundle(), project, ['update']);
  assert.equal(outcome.exitCode, 0, outcome.text);
  assert.equal(readFileSync(note, 'utf8'), 'mine\n');
  for (const path of SKILL_FILES('perfect-playlist')) assert.equal(existsSync(skillFile(project, path)), false, path);
});
