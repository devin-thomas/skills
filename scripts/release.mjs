// The release command for @uppercut-labs/skills and every form generated from this repository.
//
//   npm run release -- <version> [--notes FILE] [--out DIR] [--source-repo owner/repo=PATH ...]
//   npm run release -- <version> --publish [--dry-run] [--out DIR] [--source-repo owner/repo=PATH ...]
//
// Prepare (the first form), on a clean checkout of a release branch:
//   1. refuses a dirty tree, a version below 1.0.0 or not greater than the last release, a skill
//      whose folder changed since the last release without a higher version, and a lowered version;
//   2. regenerates every skill's dvn.json hashes from git objects;
//   3. writes manifest/catalog.lock.json;
//   4. writes the bundle, the generated version module and the package version everywhere it appears;
//   5. writes the release notes section in docs/skills-package/RELEASE.md from the lock diff;
//   6. makes one commit, `Release <version>`, and runs the release gate on it (upstream changes
//      in other repositories never block it). If the gate fails, the commit is undone.
//
// Publish (after that commit is merged to main): reruns the gate on the merge commit, tags
// v<version>, creates the GitHub release with the npm tarball, the distribution artifact and their
// SHA-256 files, waits until npm serves the version, and compares what was published. Publishing the
// GitHub release starts .github/workflows/publish.yml, which uploads the attached tarball to npm.
// --dry-run does everything except the tag, the GitHub release and npm, and leaves the files in --out.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUNDLE_PATH, VERSION_MODULE_PATH, LOCK_PATH, PACKAGE_NAME, RELEASE_NOTES_PATH, VERSIONED_DOCUMENTS,
  buildBundle, buildVersionModule, buildLock, checkReleaseRules, collectSkills, compareVersions, externalPins,
  externalResources, extractReleaseNotes, git, gitBlobId, insertReleaseNotes, lastReleaseTag, listTreeFiles,
  npmCommand,
  parseVersion, previousRelease, readBlobs, readJsonAt, readSources, regenerateDeclaration, releaseNotesSection,
  remoteDefaultRef, sha256, skillFolders, skillSource, waitUntil, writePackageJson, writePackageLock, writeVersionMentions,
} from '../distribution/release-lib.mjs';

const NPM_WORKFLOW = 'Publish to npm'; // the name in .github/workflows/publish.yml
const NPM_WAIT_MINUTES = 10;

const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const options = parseArguments(process.argv.slice(2));
const temporary = [];

try {
  process.exitCode = options.publish ? publish(options) : prepare(options);
} catch (error) {
  fail(error.message);
} finally {
  for (const path of temporary) removeTemp(path);
}

// ---------------------------------------------------------------------------

function prepare({ version, notes, out, sourceRepos }) {
  preflight({ publish: false });
  refuseInvalidVersion(version);
  requireCleanTree();
  const branch = git(root, ['symbolic-ref', '--quiet', '--short', 'HEAD'], { allowFailure: true })?.trim();
  if (!branch) throw new Error('HEAD is detached; check out a release branch first (git switch -c release-<version>)');
  if (branch === 'main') throw new Error('Run the release on a release branch, not main: git switch -c release-' + version);
  const startHead = git(root, ['rev-parse', 'HEAD']).trim();

  const tag = lastReleaseTag(root);
  if (!tag) throw new Error('No release tag (v<version>) is reachable from HEAD; fetch tags with: git fetch --tags origin');
  const previous = previousRelease(root, tag);
  const headLock = readJsonAt(root, 'HEAD', LOCK_PATH);
  if (headLock?.packageVersion === version) throw new Error(`HEAD is already the Release ${version} commit; after it is merged, run: npm run release -- ${version} --publish`);

  const { catalog, policy, pointers } = readSources(root, 'HEAD');
  checkFolders(catalog, policy);

  // External skills keep the pin of the last release; read them from a checkout of their source.
  const pins = externalPins(previous, policy);
  const sourceRoots = new Map([[policy.catalogRepository, root]]);

  // Plan every file in memory first, so a refusal writes nothing.
  log(`Release ${version}: comparing with ${tag} (${previous.packageVersion})`);
  const writes = new Map(); // repository path -> bytes
  const current = new Map();
  for (const entry of catalog.skills) {
    const source = skillSource(policy, entry.id);
    if (source.external) {
      // Its pin does not move, so its files are the last release's; nothing is fetched to refuse.
      if (!pins.has(entry.id)) throw new Error(`${entry.id}: is external in distribution/source-policy.json but the last release pinned no commit for it; move the skill into this repository instead`);
      current.set(entry.id, { files: previous.skills.get(entry.id).files });
      continue;
    }
    const files = listTreeFiles(root, 'HEAD', source.path);
    regenerate(entry.id, files, null);
    current.set(entry.id, { files });
  }
  const { problems, changes } = checkReleaseRules({ version, previous, catalog, current });
  if (problems.length) {
    for (const problem of problems) log(`REFUSED ${problem}`);
    throw new Error(`Release ${version} refused (${problems.length} problem${problems.length === 1 ? '' : 's'}); nothing was written`);
  }

  for (const id of pins.keys()) provideSource(sourceRoots, sourceRepos, skillSource(policy, id).repository);

  // A skill that changes in this release also takes the current blob ids of the files its
  // dvn.json names in other repositories. Unchanged skills keep theirs: upstream changes in
  // another repository never force a release to touch a skill it does not change.
  for (const item of changes.changed.concat(changes.added)) {
    const source = skillSource(policy, item.id);
    if (source.external) continue;
    const files = current.get(item.id).files;
    const declaration = declarationBytes(item.id, files);
    if (!declaration) continue;
    const repositories = [...new Set(externalResources(declaration).map(({ repository }) => repository))];
    if (!repositories.length) continue;
    const heads = new Map();
    for (const repository of repositories) {
      if (!policy.resourceRepositories.includes(repository)) throw new Error(`${item.id}: dvn.json names ${repository}, which distribution/source-policy.json does not list in resourceRepositories`);
      const sourceRoot = provideSource(sourceRoots, sourceRepos, repository);
      const ref = remoteDefaultRef(sourceRoot);
      heads.set(repository, (path) => git(sourceRoot, ['rev-parse', '--verify', '--quiet', `${ref}:${path}`], { allowFailure: true })?.trim() || null);
    }
    regenerate(item.id, files, heads);
  }

  // From the first write to the commit, any failure (an unsafe path, an oversized file, a failed
  // commit) puts the branch back where it started, so a refused release leaves nothing behind.
  const touched = new Set();
  const writeTracked = (path, bytes) => {
    touched.add(path);
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
  };
  let bundle;
  let commit;
  try {
    // Write the regenerated declarations and take every skill tree from the index.
    for (const [path, bytes] of writes) writeTracked(path, bytes);
    if (writes.size) git(root, ['add', '--', ...writes.keys()]);
    const tree = git(root, ['write-tree']).trim();
    const skills = collectSkills({ root, treeish: tree, catalog, policy, pins, sourceRoots });

    const generated = new Map();
    generated.set(LOCK_PATH, buildLock({ packageVersion: version, catalog, skills }));
    bundle = buildBundle({ catalog, skills, pointers });
    generated.set(BUNDLE_PATH, bundle.text);
    generated.set(VERSION_MODULE_PATH, buildVersionModule({ packageVersion: version, catalog, pointers }));
    generated.set('packages/skills-cli/package.json', writePackageJson(readFileSync(join(root, 'packages/skills-cli/package.json'), 'utf8'), version));
    generated.set('packages/skills-cli/package-lock.json', writePackageLock(readFileSync(join(root, 'packages/skills-cli/package-lock.json'), 'utf8'), version));
    for (const path of VERSIONED_DOCUMENTS) generated.set(path, writeVersionMentions(readFileSync(join(root, path), 'utf8'), version));
    const prose = notes ? readFileSync(resolve(notes), 'utf8') : '';
    const section = releaseNotesSection({ version, previous, changes, prose });
    generated.set(RELEASE_NOTES_PATH, insertReleaseNotes(readFileSync(join(root, RELEASE_NOTES_PATH), 'utf8'), section));
    for (const [path, text] of generated) writeTracked(path, text);
    git(root, ['add', '--', ...generated.keys()]);
    git(root, ['commit', '--quiet', '-m', `Release ${version}`]);
    commit = git(root, ['rev-parse', 'HEAD']).trim();
  } catch (error) {
    restore(startHead, touched);
    throw new Error(`${error.message}\nNothing was kept: the branch is back at ${startHead.slice(0, 12)} with a clean tree.`);
  }
  log(`Committed Release ${version} as ${commit} (tree ${git(root, ['rev-parse', 'HEAD^{tree}']).trim()}): ${bundle.skillCount} skills, ${changes.added.length} added, ${changes.changed.length} changed, ${changes.retired.length} retired, ${writes.size} dvn.json regenerated`);

  const outDir = resolve(out ?? join(tmpdir(), `uppercut-skills-release-${version}`));
  log(`Running the release gate (record in ${outDir})`);
  if (!runGate(outDir, sourceRoots)) {
    restore(startHead, touched);
    throw new Error(`The release gate failed, so the Release ${version} commit was undone and the branch is back at ${startHead.slice(0, 12)}. Read ${join(outDir, 'RELEASE-RECORD.md')}, fix the cause, and run the command again.`);
  }
  log('');
  log(`Release ${version} is ready: ${commit} on ${branch}.`);
  log('Next: push this branch, open a pull request and merge it. Then, on the merge commit of main:');
  log(`  npm run release -- ${version} --publish`);
  return 0;

  function regenerate(id, files, heads) {
    const original = declarationBytes(id, files);
    if (!original) return;
    const pending = writes.get(`${id}/dvn.json`);
    const bytes = regenerateDeclaration(pending ?? original, files, { externalHeads: heads, label: `${id}/dvn.json` });
    if (bytes.equals(pending ?? original)) return;
    writes.set(`${id}/dvn.json`, bytes);
    files.set('dvn.json', { blob: gitBlobId(bytes), mode: files.get('dvn.json').mode });
  }

  function declarationBytes(id, files) {
    const pending = writes.get(`${id}/dvn.json`);
    if (pending) return pending;
    const file = files.get('dvn.json');
    return file ? readBlobs(root, [file.blob]).get(file.blob) : null;
  }
}

function publish({ version, dryRun, out, sourceRepos }) {
  preflight({ publish: !dryRun });
  refuseInvalidVersion(version);
  requireCleanTree();
  const head = git(root, ['rev-parse', 'HEAD']).trim();
  if (!dryRun) {
    git(root, ['fetch', '--quiet', '--tags', 'origin', 'main']);
    const mainline = git(root, ['rev-list', '--first-parent', 'origin/main']).split('\n');
    if (!mainline.includes(head)) throw new Error(`HEAD ${head.slice(0, 12)} is not a commit of origin/main; check out the merge commit that brought Release ${version} onto main`);
  }
  const lock = readJsonAt(root, 'HEAD', LOCK_PATH);
  if (lock?.packageVersion !== version) throw new Error(`HEAD is not a Release ${version} commit (${LOCK_PATH} says ${lock?.packageVersion ?? 'nothing'}); run npm run release -- ${version} first`);
  // Publish exactly the commit that brought Release <version> in: a later commit would publish
  // changes the reviewed Release commit did not contain.
  const brought = git(root, ['rev-list', '--first-parent', '-1', 'HEAD', '--', LOCK_PATH]).trim();
  if (brought !== head) throw new Error(`HEAD ${head.slice(0, 12)} is not the commit that brought Release ${version} (${brought.slice(0, 12)}); check out that commit (git switch --detach ${brought.slice(0, 12)}) and run again`);
  const tagName = `v${version}`;
  const existingTag = git(root, ['rev-parse', '--verify', '--quiet', `refs/tags/${tagName}^{commit}`], { allowFailure: true })?.trim();
  if (existingTag && existingTag !== head) throw new Error(`${tagName} already exists at ${existingTag.slice(0, 12)}, not at HEAD`);
  const previousTag = lastReleaseTag(root, 'HEAD', tagName);
  if (previousTag && compareVersions(version, previousTag.slice(1)) <= 0) throw new Error(`${version} is not greater than the last release ${previousTag}`);

  const notes = extractReleaseNotes(readFileSync(join(root, RELEASE_NOTES_PATH), 'utf8'), version);
  if (!notes) throw new Error(`${RELEASE_NOTES_PATH} has no section for ${version}`);
  if (!dryRun) {
    if (run('gh', ['auth', 'status']).status !== 0) throw new Error('gh is not signed in (gh auth status failed); set GH_TOKEN for devin-thomas/skills and run again');
  }

  const outDir = resolve(out ?? join(tmpdir(), `uppercut-skills-publish-${version}`));
  const sourceRoots = new Map();
  log(`Running the release gate on ${head.slice(0, 12)} (record in ${outDir})`);
  if (!runGate(outDir, sourceRoots, sourceRepos)) throw new Error(`The release gate failed; nothing was published. Read ${join(outDir, 'RELEASE-RECORD.md')}`);
  const record = JSON.parse(readFileSync(join(outDir, 'release-record.json'), 'utf8'));
  const tarball = join(outDir, record.artifact.file);
  const artifact = join(outDir, record.distribution.file);
  const assets = [tarball, `${tarball}.sha256`, artifact, `${artifact}.sha256`];
  for (const asset of assets) if (!existsSync(asset)) throw new Error(`Missing release file ${asset}`);
  const notesFile = join(outDir, `release-notes-${version}.md`);
  writeFileSync(notesFile, `${notes}\n`);

  if (dryRun) {
    log('');
    log(`Dry run: nothing was tagged, released or published. The release would publish from ${head}:`);
    for (const asset of assets) log(`  ${asset}`);
    log(`  npm ${PACKAGE_NAME}@${version} (${record.artifact.sha256})`);
    log(`  GitHub release ${tagName} with notes ${notesFile}`);
    return 0;
  }

  if (!existingTag) {
    git(root, ['tag', '-a', tagName, '-m', `Release ${version}`, head]);
    log(`Tagged ${tagName} at ${head}`);
  }
  git(root, ['push', '--quiet', 'origin', `refs/tags/${tagName}`]);
  const repository = 'devin-thomas/skills';
  const view = run('gh', ['release', 'view', tagName, '--repo', repository, '--json', 'assets,isDraft']);
  if (view.status !== 0) {
    must(run('gh', ['release', 'create', tagName, ...assets, '--repo', repository, '--title', version, '--notes-file', notesFile, '--verify-tag']), 'gh release create');
    log(`Created the GitHub release ${tagName}`);
  } else {
    const existing = JSON.parse(view.stdout);
    const present = new Set(existing.assets.map(({ name }) => name));
    // Files an earlier run already uploaded must be the bytes this gate accepted, or npm would
    // receive a tarball the GitHub release does not carry.
    const uploaded = assets.filter((asset) => present.has(basename(asset)));
    if (uploaded.length) {
      const earlier = mkdtempSync(join(tmpdir(), 'uppercut-skills-download-'));
      temporary.push(earlier);
      must(run('gh', ['release', 'download', tagName, '--repo', repository, '--dir', earlier, ...uploaded.flatMap((asset) => ['--pattern', basename(asset)])]), 'gh release download');
      const differing = uploaded.filter((asset) => !readFileSync(join(earlier, basename(asset))).equals(readFileSync(asset)));
      if (differing.length) throw new Error(`The GitHub release ${tagName} already holds ${differing.map((asset) => basename(asset)).join(', ')} with other bytes than this gate accepted; nothing was published to npm`);
    }
    const missing = assets.filter((asset) => !present.has(basename(asset)));
    if (missing.length) must(run('gh', ['release', 'upload', tagName, ...missing, '--repo', repository]), 'gh release upload');
    log(`GitHub release ${tagName} already existed; uploaded ${missing.length} missing file(s)`);
    // An interrupted run can leave a draft, and only publishing the release starts the npm upload.
    if (existing.isDraft) must(run('gh', ['release', 'edit', tagName, '--repo', repository, '--draft=false']), 'gh release edit');
  }
  log(`Waiting for the "${NPM_WORKFLOW}" workflow to put ${PACKAGE_NAME}@${version} on npm (at most ${NPM_WAIT_MINUTES} minutes)`);
  const served = waitUntil(() => {
    const lookup = run('npm', ['view', `${PACKAGE_NAME}@${version}`, 'version']);
    return lookup.status === 0 && lookup.stdout.trim() === version;
  }, { minutes: NPM_WAIT_MINUTES, everySeconds: 15 });
  if (!served) {
    throw new Error([
      `npm does not serve ${PACKAGE_NAME}@${version} after ${NPM_WAIT_MINUTES} minutes. Read the "${NPM_WORKFLOW}" run for ${tagName}: https://github.com/${repository}/actions/workflows/publish.yml`,
      'Fix the cause and rerun that workflow run. When npm serves the version, compare it with what the gate accepted:',
      `  node distribution/release-gate.mjs --compare "${join(outDir, 'release-record.json')}" --npm ${version}`,
    ].join('\n'));
  }
  log(`npm serves ${PACKAGE_NAME}@${version}`);
  const compareNpm = spawnSync(process.execPath, [join(root, 'distribution', 'release-gate.mjs'), '--compare', join(outDir, 'release-record.json'), '--npm', version], { cwd: root, stdio: 'inherit' });
  const download = mkdtempSync(join(tmpdir(), 'uppercut-skills-download-'));
  temporary.push(download);
  must(run('gh', ['release', 'download', tagName, '--repo', repository, '--dir', download, '--pattern', basename(tarball), '--pattern', basename(artifact)]), 'gh release download');
  const githubTarball = sha256(readFileSync(join(download, basename(tarball)))) === record.artifact.sha256;
  const githubArtifact = sha256(readFileSync(join(download, basename(artifact)))) === record.distribution.sha256;
  log(`${githubTarball ? 'PASS' : 'FAIL'} GitHub tarball equals the gate-accepted tarball`);
  log(`${githubArtifact ? 'PASS' : 'FAIL'} GitHub distribution artifact equals the gate-accepted artifact`);
  if (compareNpm.status !== 0 || !githubTarball || !githubArtifact) throw new Error('A published file differs from what the gate accepted; see above');
  log(`Released ${version}. Site and plugin: npm run sync-skills -- ${version} in devin-thomas/starter-pack and devin-thomas/starter-pack-v2.`);
  return 0;
}

// ---------------------------------------------------------------------------

/**
 * Every tool the command and its gate need, checked before anything is read or written, so a
 * missing one stops the run at the start with the line that installs it, not partway through.
 */
function preflight({ publish: publishing }) {
  const missing = [];
  const probe = (command, args) => {
    const result = spawnSync(command, args, { encoding: 'utf8' });
    return result.status === 0 ? `${result.stdout}${result.stderr}`.trim() : null;
  };
  if (Number(process.versions.node.split('.')[0]) < 22) missing.push(`Node.js 22 or newer (this is ${process.version}): https://nodejs.org/`);
  if (!probe('git', ['--version'])) missing.push('git: https://git-scm.com/downloads');
  try {
    npmCommand();
  } catch {
    missing.push('npm beside this Node.js: reinstall Node.js from https://nodejs.org/');
  }
  const python = ['python3', 'python'].find((candidate) => probe(candidate, ['-c', 'import sys; assert sys.version_info >= (3, 9)']) !== null);
  if (!python) missing.push('Python 3.9 or newer on PATH as python3 or python: https://www.python.org/downloads/');
  else if (probe(python, ['-c', 'import yaml']) === null) missing.push(`PyYAML: ${python} -m pip install --user -r requirements-dev.txt`);
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  if (!probe(tar, ['--version'])) missing.push('tar (bsdtar or GNU tar) on PATH');
  if (publishing && !probe('gh', ['--version'])) missing.push('gh, the GitHub CLI: https://cli.github.com/');
  if (missing.length) throw new Error(`Missing before the release can start:\n${missing.map((item) => `  - ${item}`).join('\n')}`);
}

/**
 * Put the branch back at `startHead` after a failed prepare. The tree was clean when the command
 * started, so a hard reset restores every tracked file; a file the command created and had not
 * staged yet is removed by name. Nothing else is touched.
 */
function restore(startHead, touched) {
  git(root, ['reset', '--quiet', '--hard', startHead]);
  for (const path of touched) {
    const tracked = git(root, ['cat-file', '-e', `${startHead}:${path}`], { allowFailure: true }) !== null;
    if (!tracked) rmSync(join(root, path), { force: true });
  }
}

function refuseInvalidVersion(version) {
  const parsed = parseVersion(version);
  if (!parsed) throw new Error(`${version} is not a semantic version (for example 2.0.0)`);
  if (parsed.major < 1) throw new Error(`${version} is below 1.0.0; nothing ships below 1.0.0`);
  if (parsed.prerelease.length) throw new Error(`${version} is a prerelease; releases go to npm as full versions only (for example ${parsed.major}.${parsed.minor}.${parsed.patch})`);
}

function requireCleanTree() {
  const status = git(root, ['status', '--porcelain', '--untracked-files=normal']).trim();
  if (status) throw new Error(`The working tree is not clean; commit or stash first:\n${status}`);
}

/** Every top-level skill folder is a catalog skill, and every in-repository catalog skill has its folder. */
function checkFolders(catalog, policy) {
  const folders = new Set(skillFolders(root, 'HEAD'));
  const problems = [];
  for (const entry of catalog.skills) {
    const source = skillSource(policy, entry.id);
    if (source.external) {
      if (folders.has(entry.id)) problems.push(`${entry.id}: is listed as external in distribution/source-policy.json but also has a folder here`);
    } else if (!folders.has(entry.id)) problems.push(`${entry.id}: is in manifest/catalog.json but ${entry.id}/SKILL.md does not exist`);
    folders.delete(entry.id);
  }
  for (const folder of folders) problems.push(`${folder}/SKILL.md is not in manifest/catalog.json; add an entry or remove the folder`);
  if (problems.length) throw new Error(problems.join('\n'));
}

/** A checkout of `repository`: --source-repo if given, else a fresh partial clone. */
function provideSource(sourceRoots, supplied, repository) {
  if (sourceRoots.has(repository)) return sourceRoots.get(repository);
  let path = supplied.get(repository);
  if (path) git(path, ['fetch', '--quiet', 'origin']);
  else {
    const parent = mkdtempSync(join(tmpdir(), 'uppercut-skills-sources-'));
    temporary.push(parent);
    path = join(parent, repository.replace('/', '__'));
    git(parent, ['clone', '--quiet', '--filter=blob:none', `https://github.com/${repository}.git`, path]);
  }
  const real = realpathSync(path);
  sourceRoots.set(repository, real);
  return real;
}

function runGate(outDir, sourceRoots, supplied = new Map()) {
  const args = [join(root, 'distribution', 'release-gate.mjs'), '--out', outDir];
  const roots = new Map([...supplied, ...sourceRoots]);
  for (const [repository, path] of roots) if (path !== root) args.push('--source-repo', `${repository}=${path}`);
  return spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' }).status === 0;
}

function run(command, args) {
  const [program, ...prefix] = command === 'npm' ? npmCommand() : [command];
  return spawnSync(program, [...prefix, ...args], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

function must(result, label) {
  if (result.status !== 0) throw new Error(`${label} failed: ${(result.stderr || result.stdout || '').trim().split('\n').slice(-3).join(' ')}`);
  return result;
}

function parseArguments(argv) {
  const parsed = { sourceRepos: new Map(), publish: false, dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === '--publish') parsed.publish = true;
    else if (flag === '--dry-run') parsed.dryRun = true;
    else if (flag === '--notes' || flag === '--out') {
      if (!argv[index + 1]) usage(`Missing value for ${flag}`);
      parsed[flag.slice(2)] = argv[++index];
    } else if (flag === '--source-repo') {
      const option = argv[++index] ?? '';
      const delimiter = option.indexOf('=');
      if (delimiter <= 0) usage(`Invalid --source-repo ${option}`);
      parsed.sourceRepos.set(option.slice(0, delimiter), realpathSync(resolve(option.slice(delimiter + 1))));
    } else if (flag === '--help' || flag === '-h') usage();
    else if (!flag.startsWith('-') && !parsed.version) parsed.version = flag.replace(/^v/, '');
    else usage(`Unknown argument ${flag}`);
  }
  if (!parsed.version) usage('Give the package version to release, for example: npm run release -- 2.0.0');
  if (parsed.dryRun && !parsed.publish) usage('--dry-run applies to --publish; the prepare step only makes a local commit');
  if (parsed.notes && parsed.publish) usage('--notes applies to the prepare step');
  return parsed;
}

function usage(problem) {
  if (problem) process.stderr.write(`${problem}\n\n`);
  process.stderr.write([
    'Usage:',
    '  npm run release -- <version> [--notes FILE] [--out DIR] [--source-repo owner/repo=PATH ...]',
    '  npm run release -- <version> --publish [--dry-run] [--out DIR] [--source-repo owner/repo=PATH ...]',
    '',
  ].join('\n'));
  process.exit(problem ? 2 : 0);
}

function removeTemp(path) {
  const tempRoot = realpathSync(tmpdir());
  const target = realpathSync(path);
  if (!target.startsWith(tempRoot + sep) || !basename(target).startsWith('uppercut-skills-')) throw new Error(`Refusing to remove ${target}`);
  rmSync(target, { recursive: true, force: true });
}

function log(message) {
  process.stdout.write(`${message}\n`);
}

function fail(message) {
  process.stderr.write(`release: ${message}\n`);
  process.exitCode = 1;
}
