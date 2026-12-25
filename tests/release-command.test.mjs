// Tests for the release command (scripts/release.mjs) and its library (distribution/release-lib.mjs).
//
// The unit tests need nothing. The refusal tests clone this repository into a temporary folder,
// copy the working-tree release code into the clone, and run `npm run release` there; every
// refusal happens before anything is fetched or written, so they run offline.
//
// Run: node --test tests/release-command.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildLock, checkReleaseRules, collectSkills, compareVersions, extractReleaseNotes, gitBlobId, insertReleaseNotes, LOCK_PATH, lastReleaseTag, NOTES_INTRO_END,
  previousRelease, readSources, readTarGzip, regenerateDeclaration, releaseNotesSection, tarGzip, verifyDeclarations, versionMentions, waitUntil, writeVersionMentions,
} from '../distribution/release-lib.mjs';

const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const files = (entries) => new Map(Object.entries(entries).map(([path, blob]) => [path, { blob, mode: '100644' }]));
const skill = (id, version, extra = {}) => ({ id, version, title: id, summary: id, category: 'build', order: 1, relatedSkills: [], prerequisites: [], ...extra });

test('semantic versions compare by precedence, prereleases below their release', () => {
  assert.ok(compareVersions('2.0.0', '1.7.0') > 0);
  assert.ok(compareVersions('2.0.0-rc', '1.7.0') > 0);
  assert.ok(compareVersions('2.0.0-rc', '2.0.0') < 0);
  assert.ok(compareVersions('2.0.0-rc.2', '2.0.0-rc.10') < 0);
  assert.ok(compareVersions('1.10.0', '1.9.9') > 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
});

test('waiting ends as soon as the probe succeeds, and gives up at the time limit', () => {
  const slept = [];
  const sleep = (seconds) => slept.push(seconds);
  let probes = 0;
  assert.equal(waitUntil(() => { probes += 1; return probes === 3; }, { minutes: 10, everySeconds: 15, sleep }), true);
  assert.deepEqual(slept, [15, 15]);

  slept.length = 0;
  assert.equal(waitUntil(() => false, { minutes: 10, everySeconds: 15, sleep }), false);
  assert.equal(slept.reduce((total, seconds) => total + seconds, 0), 600);
});

test('release rules refuse each case the specification names, and only those', () => {
  const previous = {
    tag: 'v1.7.0', packageVersion: '1.7.0',
    skills: new Map([
      ['kept', { version: '1.1.0', files: files({ 'SKILL.md': 'a'.repeat(40) }) }],
      ['edited', { version: '1.1.0', files: files({ 'SKILL.md': 'b'.repeat(40) }) }],
      ['gone', { version: '1.0.0', files: files({ 'SKILL.md': 'c'.repeat(40) }) }],
    ]),
  };
  const current = new Map([
    ['kept', { files: files({ 'SKILL.md': 'a'.repeat(40) }) }],
    ['edited', { files: files({ 'SKILL.md': 'd'.repeat(40) }) }],
    ['new', { files: files({ 'SKILL.md': 'e'.repeat(40) }) }],
  ]);
  const catalog = (editedVersion, keptVersion = '1.1.0') => ({
    skills: [skill('kept', keptVersion), skill('edited', editedVersion), skill('new', '1.0.0')],
    retired: [{ id: 'gone', retiredIn: '2.0.0', pointer: 'product' }],
  });

  const accepted = checkReleaseRules({ version: '2.0.0', previous, catalog: catalog('1.2.0'), current });
  assert.deepEqual(accepted.problems, []);
  assert.deepEqual(accepted.changes.added, [{ id: 'new', version: '1.0.0' }]);
  assert.deepEqual(accepted.changes.changed.map(({ id, from, version }) => [id, from, version]), [['edited', '1.1.0', '1.2.0']]);
  assert.deepEqual(accepted.changes.unchanged.map(({ id }) => id), ['kept']);
  assert.deepEqual(accepted.changes.retired, [{ id: 'gone', version: '1.0.0', pointer: 'product' }]);

  const below = checkReleaseRules({ version: '0.9.0', previous: null, catalog: catalog('1.2.0'), current });
  assert.match(below.problems.join('\n'), /below 1\.0\.0/);
  const notGreater = checkReleaseRules({ version: '1.7.0', previous, catalog: catalog('1.2.0'), current });
  assert.match(notGreater.problems.join('\n'), /not greater than the last release 1\.7\.0/);
  const lower = checkReleaseRules({ version: '1.6.0', previous, catalog: catalog('1.2.0'), current });
  assert.match(lower.problems.join('\n'), /not greater than the last release/);
  const noBump = checkReleaseRules({ version: '2.0.0', previous, catalog: catalog('1.1.0'), current });
  assert.match(noBump.problems.join('\n'), /edited: its folder changed since v1\.7\.0 but its version is still 1\.1\.0/);
  const lowered = checkReleaseRules({ version: '2.0.0', previous, catalog: catalog('1.2.0', '1.0.9'), current });
  assert.match(lowered.problems.join('\n'), /kept: version went down from 1\.1\.0 to 1\.0\.9/);
  const bumpOnly = checkReleaseRules({ version: '2.0.0', previous, catalog: catalog('1.2.0', '1.1.1'), current });
  assert.deepEqual(bumpOnly.problems, []);
  assert.deepEqual(bumpOnly.changes.changed.map(({ id, contentChanged }) => [id, contentChanged]), [['kept', false], ['edited', true]]);
});

test('dvn.json regeneration rewrites only hashes of its own folder unless told otherwise', () => {
  const declaration = {
    schemaVersion: 1, skillName: 's', skillBlobSha: 'old', auditComplete: true,
    resources: [
      { key: 'local', path: 'references/a.md', gitBlobSha: 'old' },
      { key: 'rooted', path: 'b.md', root: 'references', gitBlobSha: 'old' },
      { key: 'other', path: 'c.md', root: 'content', repository: 'owner/site', gitBlobSha: 'keep' },
    ],
  };
  const bytes = Buffer.from(`${JSON.stringify(declaration, null, 2)}\n`);
  const tree = files({ 'SKILL.md': '1'.repeat(40), 'references/a.md': '2'.repeat(40), 'references/b.md': '3'.repeat(40) });
  const regenerated = JSON.parse(regenerateDeclaration(bytes, tree).toString());
  assert.equal(regenerated.skillBlobSha, '1'.repeat(40));
  assert.deepEqual(regenerated.resources.map(({ gitBlobSha }) => gitBlobSha), ['2'.repeat(40), '3'.repeat(40), 'keep']);
  const again = regenerateDeclaration(Buffer.from(`${JSON.stringify(regenerated, null, 2)}\n`), tree);
  assert.equal(again.toString(), `${JSON.stringify(regenerated, null, 2)}\n`, 'a second regeneration changes nothing');
  const heads = new Map([['owner/site', (path) => (path === 'content/c.md' ? '4'.repeat(40) : null)]]);
  assert.equal(JSON.parse(regenerateDeclaration(bytes, tree, { externalHeads: heads }).toString()).resources[2].gitBlobSha, '4'.repeat(40));
  assert.throws(() => regenerateDeclaration(bytes, files({ 'SKILL.md': '1'.repeat(40) })), /references\/a\.md is declared but not in the skill folder/);
});

test('the artifact archive is reproducible and readable, including long paths', () => {
  const long = `hosted/desktop-app/1.0.0/${'starters/web-three-systems/scripts/linux-container/'}Dockerfile.dockerignore`;
  const entries = [['a.txt', { bytes: Buffer.from('a\n'), mode: '100644' }], [long, { bytes: Buffer.from('#!/bin/sh\n'), mode: '100755' }]];
  const first = tarGzip(entries);
  assert.ok(first.equals(tarGzip(entries)), 'same input, same bytes');
  assert.equal(first[9], 0xff, 'gzip operating-system byte is fixed');
  const read = readTarGzip(first);
  assert.deepEqual([...read.keys()], ['a.txt', long]);
  assert.equal(gitBlobId(read.get(long)), gitBlobId(Buffer.from('#!/bin/sh\n')));
});

test('package version mentions are found and rewritten only in their install forms', () => {
  const text = 'npx @uppercut-labs/skills@1.7.0 list\ncurl -o uppercut-labs-skills-1.7.0.tgz https://github.com/devin-thomas/skills/releases/download/v1.7.0/x\nOther 1.7.0 stays.\n';
  assert.deepEqual(versionMentions(text), ['1.7.0', '1.7.0', '1.7.0']);
  const written = writeVersionMentions(text, '2.0.0-rc');
  assert.deepEqual(versionMentions(written), ['2.0.0-rc', '2.0.0-rc', '2.0.0-rc']);
  assert.match(written, /Other 1\.7\.0 stays\./);
});

test('release notes are written from the lock diff under the marker, with a place for prose', () => {
  const changes = { added: [{ id: 'n', version: '1.0.0' }], changed: [{ id: 'g', from: '1.2.0', version: '1.3.0' }], unchanged: [{ id: 'k' }], retired: [] };
  const section = releaseNotesSection({ version: '2.0.0', previous: { tag: 'v1.7.0' }, changes, prose: '' });
  const document = `# Releases\n\n${NOTES_INTRO_END}\n\n## 1.7.0 earlier\n\nText.\n`;
  const written = insertReleaseNotes(document, section);
  assert.equal(written, insertReleaseNotes(document, section));
  assert.match(written, /## 2\.0\.0\n\n<!-- prose for 2\.0\.0/);
  assert.match(written, /Skills changed: `g` 1\.2\.0 to 1\.3\.0/);
  assert.ok(written.indexOf('## 2.0.0') < written.indexOf('## 1.7.0'));
  assert.match(extractReleaseNotes(written, '2.0.0'), /Skills added: `n` 1\.0\.0/);
});

// ---------------------------------------------------------------------------
// The release gate's declaration check for files a skill names in other repositories. Two
// throwaway Git repositories stand in for the skill's repository and the other one; nothing is
// fetched. The gate fails a release only when verifyDeclarations throws.

const SITE = 'owner/site';
const SITE_FILE = 'content/page.md';

function declarationFixture(t, { siteText }) {
  const parent = mkdtempSync(join(tmpdir(), 'uppercut-skills-declaration-test-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const git = (cwd, args, input) => {
    const result = spawnSync('git', ['-c', 'user.name=Gate Test', '-c', 'user.email=gate-test@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8', input });
    assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  const skillRoot = join(parent, 'skills');
  const siteRoot = join(parent, 'site');
  for (const directory of [skillRoot, siteRoot]) {
    mkdirSync(directory);
    git(directory, ['init', '--quiet']);
  }
  mkdirSync(join(siteRoot, 'content'));
  writeFileSync(join(siteRoot, SITE_FILE), siteText);
  git(siteRoot, ['add', '--', SITE_FILE]);
  git(siteRoot, ['commit', '--quiet', '-m', 'site']);

  const skillBlob = gitBlobId(Buffer.from('skill\n'));
  const declared = gitBlobId(Buffer.from('declared\n'));
  const declaration = Buffer.from(`${JSON.stringify({
    schemaVersion: 1, skillName: 'demo', skillBlobSha: skillBlob, auditComplete: true,
    resources: [{ key: 'page', path: 'page.md', root: 'content', repository: SITE, gitBlobSha: declared }],
  }, null, 2)}\n`);
  const declarationBlob = git(skillRoot, ['hash-object', '-w', '--stdin'], declaration.toString());
  assert.equal(declarationBlob, gitBlobId(declaration));
  const skills = new Map([['demo', {
    root: skillRoot,
    source: { repository: 'devin-thomas/skills', path: 'demo/' },
    files: files({ 'SKILL.md': skillBlob, 'dvn.json': declarationBlob }),
  }]]);
  const current = git(siteRoot, ['rev-parse', `HEAD:${SITE_FILE}`]);
  const verify = ({ changed, provide = () => siteRoot }) => verifyDeclarations({
    catalog: { skills: [skill('demo', '1.0.0')] },
    policy: { resourceRepositories: [SITE] },
    skills,
    changedIds: new Set(changed ? ['demo'] : []),
    provide,
    record: { sources: { [SITE]: { compareRef: 'HEAD' } } },
  });
  return { verify, declared, current };
}

test('an unchanged skill whose named file differs on the other repository is reported as drift and passes', (t) => {
  const { verify, declared, current } = declarationFixture(t, { siteText: 'newer\n' });
  assert.notEqual(current, declared);
  const detail = verify({ changed: false });
  assert.match(detail, /unchanged skills compared with other repositories for drift only: demo/);
  assert.ok(detail.includes(`drift in unchanged skills, not blocking (1): demo: ${SITE}/${SITE_FILE} is ${current} on HEAD, declared ${declared}`), detail);
});

test('an unchanged skill whose named file matches reports no drift', (t) => {
  const { verify, declared } = declarationFixture(t, { siteText: 'declared\n' });
  const detail = verify({ changed: false });
  assert.match(detail, /; drift in unchanged skills: none;/);
  assert.ok(!detail.includes(declared), 'no blob ids are listed when nothing drifted');
});

test('an unchanged skill whose other repository cannot be fetched is reported as could not be compared and passes', (t) => {
  const { verify } = declarationFixture(t, { siteText: 'declared\n' });
  const detail = verify({ changed: false, provide: () => { throw new Error('could not clone owner/site: offline'); } });
  assert.ok(detail.includes(`drift in unchanged skills, not blocking (1): demo: ${SITE}/${SITE_FILE} could not be compared (could not clone owner/site: offline)`), detail);
});

test('a changed skill whose named file differs on the other repository fails the gate', (t) => {
  const { verify, declared, current } = declarationFixture(t, { siteText: 'newer\n' });
  assert.throws(() => verify({ changed: true }), (error) => {
    assert.ok(error.message.includes(`demo: ${SITE}/${SITE_FILE} is ${current} on HEAD, declared ${declared}`), error.message);
    return true;
  });
});

test('a changed skill whose named file matches passes the gate', (t) => {
  const { verify } = declarationFixture(t, { siteText: 'declared\n' });
  assert.doesNotThrow(() => verify({ changed: true }));
});

// ---------------------------------------------------------------------------
// The command itself, in a temporary clone.

const RELEASE_CODE = ['scripts/release.mjs', 'distribution/release-lib.mjs', 'distribution/source-policy.json', 'manifest/catalog.json'];

function cloneFixture(t) {
  const parent = mkdtempSync(join(tmpdir(), 'uppercut-skills-release-test-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const clone = join(parent, 'skills');
  const run = (args, cwd = clone) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  run(['-c', 'core.autocrlf=false', 'clone', '--quiet', '--no-hardlinks', root, clone], parent);
  run(['config', 'user.name', 'Release Test']);
  run(['config', 'user.email', 'release-test@example.invalid']);
  run(['switch', '--quiet', '-c', 'release-test']);
  // Test the working-tree release code, not the committed copy.
  for (const path of RELEASE_CODE) {
    mkdirSync(dirname(join(clone, path)), { recursive: true });
    copyFileSync(join(root, path), join(clone, path));
  }
  const tags = run(['tag', '--list', 'v*']);
  run(['add', '--', ...RELEASE_CODE]);
  run(['commit', '--quiet', '--allow-empty', '-m', 'fixture']);
  if (!tags) run(['tag', 'v1.7.0', 'HEAD']);
  const release = (...args) => spawnSync(process.execPath, [join(clone, 'scripts', 'release.mjs'), ...args], { cwd: clone, encoding: 'utf8' });
  const head = () => run(['rev-parse', 'HEAD']);
  const status = () => run(['status', '--porcelain']);
  const edit = (path, change, message) => {
    writeFileSync(join(clone, path), change(readFileSync(join(clone, path), 'utf8')));
    run(['add', '--', path]);
    run(['commit', '--quiet', '-m', message]);
  };
  return { clone, release, head, status, edit, run };
}

function assertRefused(fixture, result, pattern) {
  assert.equal(result.status, 1, `expected a refusal, got ${result.status}: ${result.stdout}${result.stderr}`);
  assert.match(`${result.stdout}${result.stderr}`, pattern);
}

test('the command refuses a version below 1.0.0 and one not greater than the last release, writing nothing', (t) => {
  const fixture = cloneFixture(t);
  const before = fixture.head();
  assertRefused(fixture, fixture.release('0.9.0'), /below 1\.0\.0/);
  const last = fixture.run(['describe', '--tags', '--abbrev=0', '--match', 'v*']).slice(1);
  // The last release itself: on its own Release commit (main right after a release) the command says so;
  // on a later commit it refuses the version as not greater.
  assertRefused(fixture, fixture.release(last), /not greater than the last release|is already the Release/);
  // A version below the last release, but not below 1.0.0, is refused as not greater wherever HEAD is.
  if (compareVersions(last, '1.0.0') > 0) assertRefused(fixture, fixture.release('1.0.0'), /not greater than the last release/);
  assert.equal(fixture.head(), before);
  assert.equal(fixture.status(), '');
});

// A skill whose catalog version still equals the one in the last release (above 1.0.0, so it can be lowered),
// so that editing its folder is a change the release rules must refuse. A skill bumped since the last release
// would pass, so the test must not name one.
function skillAtReleasedVersion() {
  const tag = lastReleaseTag(root);
  if (!tag) return 'style';
  const previous = previousRelease(root, tag);
  const catalog = JSON.parse(readFileSync(join(root, 'manifest', 'catalog.json'), 'utf8'));
  const entry = catalog.skills.find((skill) => previous.skills.get(skill.id)?.version === skill.version
    && compareVersions(skill.version, '1.0.0') > 0 && existsSync(join(root, skill.id, 'SKILL.md')));
  assert.ok(entry, 'no skill is still at its last released version');
  return entry.id;
}

test('the command refuses a prerelease version, when preparing and when publishing', (t) => {
  const fixture = cloneFixture(t);
  const before = fixture.head();
  assertRefused(fixture, fixture.release('9.0.0-rc.1'), /9\.0\.0-rc\.1 is a prerelease/);
  assertRefused(fixture, fixture.release('9.0.0-rc.1', '--publish', '--dry-run'), /9\.0\.0-rc\.1 is a prerelease/);
  assert.equal(fixture.head(), before);
  assert.equal(fixture.status(), '');
});

test('the command refuses a changed skill folder without a higher version, and a lowered version', (t) => {
  const fixture = cloneFixture(t);
  const id = skillAtReleasedVersion();
  fixture.edit(`${id}/SKILL.md`, (text) => `${text}\nOne more line.\n`, `edit ${id}`);
  const before = fixture.head();
  assertRefused(fixture, fixture.release('9.0.0'), new RegExp(`REFUSED ${id}: its folder changed since v[0-9.]+ but its version is still`, 'm'));
  assert.equal(fixture.head(), before);
  assert.equal(fixture.status(), '', 'a refusal writes no file');

  fixture.run(['reset', '--quiet', '--hard', 'HEAD~1']);
  fixture.edit('manifest/catalog.json', (text) => text.replace(new RegExp(`("id": "${id}",[^]*?"version": ")[^"]+(")`), '$11.0.0$2'), `lower ${id}`);
  assertRefused(fixture, fixture.release('9.0.0'), new RegExp(`REFUSED ${id}: version went down from [0-9.]+ to 1[.]0[.]0`, 'm'));
  assert.equal(fixture.status(), '');
});

test('the command refuses a dirty tree and a run on main', (t) => {
  const fixture = cloneFixture(t);
  writeFileSync(join(fixture.clone, 'style', 'SKILL.md'), 'dirty\n');
  assertRefused(fixture, fixture.release('9.0.0'), /working tree is not clean/);
  fixture.run(['checkout', '--quiet', '--', 'style/SKILL.md']);
  fixture.run(['switch', '--quiet', '-C', 'main']);
  assertRefused(fixture, fixture.release('9.0.0'), /release branch, not main/);
});

test('the command stops before reading anything when a required tool is missing, naming how to install it', (t) => {
  const empty = mkdtempSync(join(tmpdir(), 'uppercut-skills-release-test-path-'));
  t.after(() => rmSync(empty, { recursive: true, force: true }));
  const env = { ...process.env, PATH: empty, Path: empty };
  const result = spawnSync(process.execPath, [join(root, 'scripts', 'release.mjs'), '9.0.0'], { cwd: root, encoding: 'utf8', env });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing before the release can start/);
  assert.match(result.stderr, /Python 3\.9 or newer/);
  assert.match(result.stderr, /git: https:\/\/git-scm\.com/);
});

// A release that fails after it has written files leaves the branch where it started. The last release is
// made to equal the working tree (a lock committed and tagged in the clone), so no skill changed, nothing
// is cloned from another repository and the run reaches the writing step offline. A pre-commit hook then
// refuses the Release commit, the way a failed commit or the failed gate does.
test('a release that fails after writing its files puts the branch back and leaves nothing behind', (t) => {
  const fixture = cloneFixture(t);
  const { catalog, policy } = readSources(fixture.clone, 'HEAD');
  const skills = collectSkills({ root: fixture.clone, treeish: 'HEAD', catalog, policy, pins: new Map(), sourceRoots: new Map([[policy.catalogRepository, fixture.clone]]) });
  writeFileSync(join(fixture.clone, LOCK_PATH), buildLock({ packageVersion: '8.0.0', catalog, skills }));
  fixture.run(['add', '--', LOCK_PATH]);
  fixture.run(['commit', '--quiet', '-m', 'fixture lock']);
  fixture.run(['tag', 'v8.0.0', 'HEAD']);

  const staged = join(dirname(fixture.clone), 'staged-at-refusal.txt');
  const hook = join(fixture.clone, '.git', 'hooks', 'pre-commit');
  // The hook records what the Release commit would have contained, then refuses it.
  writeFileSync(hook, ['#!/bin/sh', `git diff --cached --name-only > "${staged.split(sep).join('/')}"`, 'exit 1', ''].join('\n'), { mode: 0o755 });
  const before = fixture.head();
  const lockBefore = readFileSync(join(fixture.clone, LOCK_PATH), 'utf8');

  const result = fixture.release('9.0.0');
  assertRefused(fixture, result, /Nothing was kept: the branch is back at [0-9a-f]{12} with a clean tree/);
  const written = readFileSync(staged, 'utf8').split('\n').filter(Boolean);
  // The bundle is not listed: it is rebuilt from the same skills, so it can equal the committed one and stage nothing.
  for (const path of [LOCK_PATH, 'packages/skills-cli/src/generated/version.ts', 'packages/skills-cli/package.json', 'packages/skills-cli/package-lock.json', 'docs/skills-package/RELEASE.md']) {
    assert.ok(written.includes(path), `${path} was written and staged before the refusal`);
  }
  assert.equal(fixture.head(), before, 'no Release commit remains');
  assert.equal(fixture.status(), '', 'the tree is clean again');
  assert.equal(readFileSync(join(fixture.clone, LOCK_PATH), 'utf8'), lockBefore, 'the lock is the last release\'s again');
  assert.equal(JSON.parse(readFileSync(join(fixture.clone, 'packages/skills-cli/package.json'), 'utf8')).version, JSON.parse(fixture.run(['show', 'HEAD:packages/skills-cli/package.json'])).version);
});
