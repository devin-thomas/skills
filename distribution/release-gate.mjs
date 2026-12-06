// Local release gate for @uppercut-labs/skills and the distribution artifact. Runs without GitHub Actions.
//
//   node distribution/release-gate.mjs [--out DIR] [--source-repo owner/repo=PATH ...]
//   node distribution/release-gate.mjs --compare RECORD.json --artifact FILE.tgz | --npm VERSION
//
// Gate mode checks a Release commit made by `npm run release` (scripts/release.mjs) on a clean
// checkout. It regenerates the lock, the bundle and the version module from git objects and
// requires them byte for byte, re-applies the release rules against the last release tag, packs
// exactly one npm tarball and builds the distribution artifact, and runs every check against
// those files. Skills that did not change since the last release are compared with other
// repositories for drift only: a changed file is reported and never blocks a release. It
// writes release-record.json and RELEASE-RECORD.md beside the files and exits nonzero on any failure.
// Compare mode checks a downloaded registry or GitHub file against a recorded candidate without
// rebuilding anything.
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { platform, release, tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkBundleInvocability } from './invocability.mjs';
import {
  BUNDLE_PATH, VERSION_MODULE_PATH, LOCK_PATH, PACKAGE_NAME, VERSIONED_DOCUMENTS,
  buildArtifact, buildBundle, buildVersionModule, buildLock, checkReleaseRules, collectSkills, externalResources,
  git, gitBlobId, hostedReleaseSkills, lastReleaseTag, npmCommand, previousRelease, readBlobs,
  readJsonAt, readSources, readTarGzip, remoteDefaultRef, sha256, skillSource, versionMentions,
} from './release-lib.mjs';

const repositoryRoot = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const packageRoot = join(repositoryRoot, 'packages', 'skills-cli');
const PACKAGE_FILES = new Set(['LICENSE', 'NOTICE.md', 'README.md', 'package.json']);

const options = parseArguments(process.argv.slice(2));
if (options.compare) {
  process.exitCode = compareArtifact(options) ? 0 : 1;
} else {
  process.exitCode = runGate(options) ? 0 : 1;
}

function runGate({ out, sourceRepos }) {
  const startedAt = new Date().toISOString();
  const outDir = resolve(out ?? join(tmpdir(), `uppercut-skills-release-${startedAt.slice(0, 10)}-${process.pid}`));
  mkdirSync(outDir, { recursive: true });
  // Resolve macOS /var -> /private/var: the installer refuses paths through symlinks.
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'uppercut-skills-gate-')));
  const record = {
    schemaVersion: '2.0.0',
    package: PACKAGE_NAME,
    startedAt,
    checkout: {},
    tools: toolVersions(),
    lastRelease: null,
    changes: null,
    sources: {},
    checks: [],
    artifact: null,
    distribution: null,
    unverified: [
      'Native host registration and discovery in Codex, Claude Code, Grok Build (Agents Window and grok CLI), Antigravity and Grok Bot (record separately).',
      'Runtime behavior on operating systems other than the one this gate ran on.',
      'Registry and GitHub release bytes until compare mode is run against the published files.',
    ],
    outcome: 'failed',
  };
  const check = (name, fn) => {
    const started = Date.now();
    try {
      const detail = fn();
      record.checks.push({ name, status: 'passed', durationMs: Date.now() - started, ...(detail ? { detail } : {}) });
      log(`PASS ${name}${detail && typeof detail === 'string' ? `: ${detail}` : ''}`);
      return true;
    } catch (error) {
      record.checks.push({ name, status: 'failed', durationMs: Date.now() - started, error: String(error?.message ?? error).slice(0, 4000) });
      log(`FAIL ${name}: ${String(error?.message ?? error).split('\n')[0]}`);
      return false;
    }
  };

  try {
    const packageJson = readJson(join(packageRoot, 'package.json'));
    const version = packageJson.version;

    // Fail closed on a dirty or unidentifiable checkout: the record must name the exact source.
    if (!check('clean candidate checkout', () => {
      const status = git(repositoryRoot, ['status', '--porcelain', '--untracked-files=normal']).trim();
      if (status) throw new Error(`Working tree is not clean:\n${status}`);
      record.checkout = {
        commit: git(repositoryRoot, ['rev-parse', 'HEAD']).trim(),
        branch: git(repositoryRoot, ['rev-parse', '--abbrev-ref', 'HEAD']).trim(),
        tree: git(repositoryRoot, ['rev-parse', 'HEAD^{tree}']).trim(),
        packageVersion: version,
      };
      return `${record.checkout.commit} (${record.checkout.branch}), package ${version}`;
    })) return finish();

    let sources;
    let lock;
    if (!check('Release commit: lock, package version and every written version agree', () => {
      sources = readSources(repositoryRoot, 'HEAD');
      lock = readJsonAt(repositoryRoot, 'HEAD', LOCK_PATH);
      if (!lock) throw new Error(`${LOCK_PATH} is missing; the gate checks a Release commit made by: npm run release -- <version>`);
      const problems = [];
      if (lock.packageVersion !== version) problems.push(`${LOCK_PATH} is for ${lock.packageVersion}, packages/skills-cli/package.json says ${version}`);
      const packageLock = readJson(join(packageRoot, 'package-lock.json'));
      if (packageLock.version !== version || packageLock.packages?.['']?.version !== version) problems.push('packages/skills-cli/package-lock.json has another version');
      for (const path of VERSIONED_DOCUMENTS) {
        const wrong = versionMentions(readFileSync(join(repositoryRoot, path), 'utf8')).filter((mention) => mention !== version);
        if (wrong.length) problems.push(`${path} names ${[...new Set(wrong)].join(', ')}`);
      }
      const catalogIds = sources.catalog.skills.map(({ id }) => id).sort();
      if (JSON.stringify(Object.keys(lock.skills).sort()) !== JSON.stringify(catalogIds)) problems.push(`${LOCK_PATH} skills differ from manifest/catalog.json`);
      for (const entry of sources.catalog.skills) {
        if (lock.skills[entry.id] && lock.skills[entry.id].version !== entry.version) problems.push(`${entry.id}: lock ${lock.skills[entry.id].version}, catalog ${entry.version}`);
      }
      if (problems.length) throw new Error(problems.join('\n'));
      return `${version}, ${catalogIds.length} skills`;
    })) return finish();
    const { catalog, policy, pointers } = sources;

    // Approved checkouts: external skills at their pins, and other repositories a changed skill's dvn.json names.
    const roots = new Map([[policy.catalogRepository, repositoryRoot]]);
    const pins = new Map(Object.entries(lock.skills).filter(([, entry]) => entry.source.commit).map(([id, entry]) => [id, entry.source.commit]));
    const provide = (identity) => {
      if (roots.has(identity)) return roots.get(identity);
      const supplied = sourceRepos.get(identity);
      const path = supplied ?? join(work, 'sources', identity.replace('/', '__'));
      if (!supplied) {
        mkdirSync(dirname(path), { recursive: true });
        run('git', ['clone', '--quiet', '--filter=blob:none', `https://github.com/${identity}.git`, path], { cwd: work, timeout: 300_000 });
      } else {
        run('git', ['fetch', '--quiet', 'origin'], { cwd: path, timeout: 300_000 });
      }
      roots.set(identity, realpathSync(path));
      const compareRef = identity === policy.catalogRepository ? 'HEAD' : remoteDefaultRef(path);
      record.sources[identity] = { checkout: supplied ? 'supplied' : 'fresh clone', compareRef, compareCommit: git(path, ['rev-parse', compareRef]).trim() };
      return roots.get(identity);
    };

    let previous;
    let changes;
    let skills;
    if (!check('release rules against the last release', () => {
      const tag = lastReleaseTag(repositoryRoot, 'HEAD', `v${version}`);
      if (!tag) throw new Error('No earlier release tag (v<version>) is reachable from HEAD; fetch tags with: git fetch --tags origin');
      previous = previousRelease(repositoryRoot, tag);
      record.lastRelease = { tag, packageVersion: previous.packageVersion };
      for (const id of pins.keys()) provide(skillSource(policy, id).repository);
      skills = collectSkills({ root: repositoryRoot, treeish: 'HEAD', catalog, policy, pins, sourceRoots: roots });
      const current = new Map([...skills].map(([id, skill]) => [id, { files: skill.files }]));
      const result = checkReleaseRules({ version, previous, catalog, current });
      const problems = [...result.problems];
      for (const [id, commit] of pins) {
        const before = previous.skills.get(id)?.source?.commit;
        if (before && before !== commit) problems.push(`${id}: its external pin moved from ${before} to ${commit}; external skills keep the pin of the last release`);
      }
      if (problems.length) throw new Error(problems.join('\n'));
      changes = result.changes;
      record.changes = changes;
      return `against ${tag} (${previous.packageVersion}): ${changes.added.length} added, ${changes.changed.length} changed, ${changes.unchanged.length} unchanged, ${changes.retired.length} retired`;
    })) return finish();
    const changedIds = new Set([...changes.added, ...changes.changed].map(({ id }) => id));

    check('external pins are commits on their source', () => {
      const notes = [];
      for (const [id, commit] of pins) {
        const repository = skillSource(policy, id).repository;
        const root = provide(repository);
        const compareRef = record.sources[repository].compareRef;
        if (spawnSync('git', ['merge-base', '--is-ancestor', commit, compareRef], { cwd: root }).status !== 0) {
          throw new Error(`${id}: ${commit} is not reachable from ${repository} ${compareRef}`);
        }
        const upstream = git(root, ['rev-parse', `${compareRef}:${skillSource(policy, id).path.replace(/\/$/, '')}`], { allowFailure: true })?.trim();
        notes.push(`${id}@${commit.slice(0, 12)}${upstream === lock.skills[id].tree ? '' : ' (upstream has moved on; the release keeps its pin)'}`);
      }
      return notes.join(', ') || 'no external skills';
    });

    check('lock regenerates byte-identically', () => {
      const text = buildLock({ packageVersion: version, catalog, skills });
      if (text !== readFileSync(join(repositoryRoot, LOCK_PATH), 'utf8')) throw new Error(`${LOCK_PATH} differs from a fresh build from git objects`);
      return sha256(Buffer.from(text));
    });

    check('bundle and version module regenerate byte-identically', () => {
      const bundle = buildBundle({ catalog, skills, pointers });
      if (bundle.text !== readFileSync(join(repositoryRoot, BUNDLE_PATH), 'utf8')) throw new Error(`${BUNDLE_PATH} differs from a fresh build of manifest/catalog.json`);
      const module = buildVersionModule({ packageVersion: version, catalog, pointers });
      if (module !== readFileSync(join(repositoryRoot, VERSION_MODULE_PATH), 'utf8')) throw new Error(`${VERSION_MODULE_PATH} differs from a fresh build`);
      return `${bundle.skillCount} skills, ${bundle.bytes} bytes; bundle ${sha256(Buffer.from(bundle.text))}`;
    });

    check('declarations match their files (other repositories: changed skills fail, unchanged skills report drift)', () => verifyDeclarations({ catalog, policy, skills, changedIds, provide, record }));

    check('NOTICE names external pins and has no pending grant', () => {
      const notice = readFileSync(join(packageRoot, 'NOTICE.md'), 'utf8');
      if (/PENDING-OWNER/.test(notice)) throw new Error('NOTICE.md still contains a PENDING-OWNER marker; the owner must record the license grant');
      const missing = [...pins].filter(([, commit]) => !notice.includes(commit)).map(([id, commit]) => `${id}@${commit}`);
      if (missing.length) throw new Error(`NOTICE.md does not name: ${missing.join(', ')}`);
      if (!/MIT License/.test(readFileSync(join(packageRoot, 'LICENSE'), 'utf8'))) throw new Error('LICENSE is not the MIT license');
      return 'MIT; external snapshot commits listed';
    });

    const python = pythonCommand();
    const sourceChecks = [
      ['repository checks (npm run check)', process.execPath, ['scripts/check.mjs']],
      ['freshness tests', python, ['tests/test-freshness.py']],
      ['grill artifact contract', python, ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_grill_artifact_contract.py']],
      ['agent-cli contract', python, ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_agent_cli_contract.py']],
      ['dvn declaration hashes', python, ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_dvn_declarations.py']],
      ['PWA helpers', process.execPath, ['--test', 'tests/pwa-helpers.test.mjs']],
      ['blocked resources', process.execPath, ['--test', 'tests/blocked-resources.test.mjs']],
      ['model invocability rules', python, ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_invocability.py']],
      ['model invocability bundle check', process.execPath, ['--test', 'tests/invocability.test.mjs']],
    ];
    for (const [name, command, args] of sourceChecks) {
      check(name, () => summarize(run(command, args, { cwd: repositoryRoot, timeout: 300_000, env: { ...process.env, PYTHONUTF8: '1' } })));
    }
    check(`whitespace since ${record.lastRelease.tag}`, () => { run('git', ['diff', '--check', record.lastRelease.tag, 'HEAD'], { cwd: repositoryRoot }); return 'clean'; });

    const npm = npmCommand();
    check('package install, typecheck and tests', () => {
      run(npm[0], [...npm.slice(1), 'ci', '--no-audit', '--no-fund'], { cwd: packageRoot, timeout: 600_000 });
      run(npm[0], [...npm.slice(1), 'run', 'typecheck'], { cwd: packageRoot, timeout: 300_000 });
      return summarize(run(npm[0], [...npm.slice(1), 'test'], { cwd: packageRoot, timeout: 600_000 }));
    });

    check('candidate version is not yet on npm', () => {
      // npm versions are immutable. Only a definite E404 counts as available; a network error is not proof.
      const lookup = spawnSync(npm[0], [...npm.slice(1), 'view', `${PACKAGE_NAME}@${version}`, 'version', '--json'], {
        cwd: packageRoot, encoding: 'utf8', timeout: 60_000,
      });
      if (lookup.status === 0 && lookup.stdout.trim()) throw new Error(`${PACKAGE_NAME}@${version} is already published; release a higher version`);
      if (!/E404|404 Not Found/.test(`${lookup.stdout}${lookup.stderr}`)) throw new Error(`Could not confirm ${version} is unpublished: ${(lookup.stderr || lookup.stdout).trim().split('\n')[0]}`);
      return `${version} absent from the registry`;
    });

    let tarball;
    if (!check('pack candidate tarball', () => {
      const packed = JSON.parse(run(npm[0], [...npm.slice(1), 'pack', '--json', '--pack-destination', outDir], { cwd: packageRoot, timeout: 300_000 }));
      const artifact = packedEntry(packed);
      tarball = join(outDir, artifact.filename);
      const bytes = readFileSync(tarball);
      const unexpected = artifact.files.map(({ path }) => path).filter((path) => !PACKAGE_FILES.has(path) && !path.startsWith('bin/') && !path.startsWith('dist/'));
      if (unexpected.length) throw new Error(`Unexpected packed files: ${unexpected.join(', ')}`);
      if (artifact.name !== PACKAGE_NAME || artifact.version !== version) throw new Error(`Packed ${artifact.name}@${artifact.version}`);
      record.artifact = {
        file: artifact.filename, bytes: bytes.length, sha256: sha256(bytes), integrity: artifact.integrity,
        shasum: artifact.shasum, files: artifact.files.length, version: artifact.version,
      };
      writeFileSync(`${tarball}.sha256`, `${record.artifact.sha256}  ${artifact.filename}\n`);
      return `${artifact.filename} ${record.artifact.sha256}`;
    })) return finish();

    // Everything below uses the exact tarball; nothing is rebuilt.
    const consumer = join(work, 'consumer');
    const fakeHome = join(work, 'home');
    mkdirSync(consumer, { recursive: true });
    mkdirSync(fakeHome, { recursive: true });
    // npm's cache lives outside the fake home so the home stays empty unless the package itself writes there.
    const isolatedEnv = {
      ...process.env, npm_config_cache: join(work, 'npm-cache'), HOME: fakeHome, USERPROFILE: fakeHome, XDG_CONFIG_HOME: join(fakeHome, '.config'),
      APPDATA: join(fakeHome, 'AppData', 'Roaming'), LOCALAPPDATA: join(fakeHome, 'AppData', 'Local'),
    };
    if (!check('install candidate in clean consumer', () => {
      run(npm[0], [...npm.slice(1), 'install', '--prefix', consumer, '--no-audit', '--no-fund', tarball], { cwd: consumer, env: isolatedEnv, timeout: 300_000 });
      const installed = readJson(join(consumer, 'node_modules', '@uppercut-labs', 'skills', 'package.json'));
      const missing = Object.entries(installed.dependencies ?? {}).filter(([name]) => !existsSync(join(consumer, 'node_modules', ...name.split('/'), 'package.json')));
      if (missing.length) throw new Error(`Missing runtime dependencies: ${missing.map(([name]) => name).join(', ')}`);
      const loose = Object.entries(installed.dependencies ?? {}).filter(([, range]) => !/^\d+\.\d+\.\d+$/.test(range));
      if (loose.length) throw new Error(`Runtime dependencies must be exact versions: ${loose.map(([name, range]) => `${name}@${range}`).join(', ')}`);
      if (readdirSync(fakeHome).length) throw new Error(`Ordinary install wrote to the user home: ${readdirSync(fakeHome).join(', ')}`);
      return `dependencies: ${Object.entries(installed.dependencies ?? {}).map(([name, value]) => `${name}@${value}`).join(', ') || 'none'}`;
    })) return finish();

    const installedRoot = join(consumer, 'node_modules', '@uppercut-labs', 'skills');
    const installedBundle = () => {
      // Load the installed bundle in a child process so this script stays synchronous.
      const script = `import(${JSON.stringify(pathToFileURL(join(installedRoot, 'dist', 'generated', 'bundle.js')).href)}).then((m) => process.stdout.write(JSON.stringify(m.catalogBundle)))`;
      return JSON.parse(run(process.execPath, ['--input-type=module', '-e', script], { cwd: installedRoot, maxBuffer: 64 * 1024 * 1024 }));
    };
    check('bundled skills match the lock and git bytes', () => verifyInstalledBundle(installedBundle(), catalog, lock, skills));
    check('no private files, credentials or owner identifiers', () => scanForPrivateContent(installedRoot, installedBundle()));
    check('bundled skills stay model-invocable', () => checkBundleInvocability(installedBundle()));

    const cli = (args, env = isolatedEnv) => spawnSync(process.execPath, [join(installedRoot, 'bin', 'uppercut-skills.js'), ...args, '--json'], {
      cwd: consumer, env, encoding: 'utf8', timeout: 60_000, maxBuffer: 4 * 1024 * 1024,
    });
    check('offline bundled installs match the lock', () => {
      // Route any network attempt to a closed local port so a hidden fetch fails loudly.
      const offline = { ...isolatedEnv, HTTPS_PROXY: 'http://127.0.0.1:9', HTTP_PROXY: 'http://127.0.0.1:9', https_proxy: 'http://127.0.0.1:9', http_proxy: 'http://127.0.0.1:9', NO_PROXY: '', no_proxy: '' };
      const project = join(work, 'offline-project');
      mkdirSync(project);
      const ids = ['starter-pack', 'computer-setup', 'style', 'quick-build'].filter((id) => lock.skills[id]);
      const result = cli(['add', ...ids, '--host', 'codex', '--project', project], offline);
      const parsed = JSON.parse(result.stdout || '{}');
      if (result.status !== 0 || parsed.outcome !== 'complete') throw new Error(`add failed: ${result.stdout || result.stderr}`);
      const notes = [];
      for (const id of ids) {
        const destination = join(project, '.agents', 'skills', id);
        for (const [path, blob] of Object.entries(lock.skills[id].files)) {
          const installed = join(destination, ...path.split('/'));
          if (!existsSync(installed)) throw new Error(`${id}: ${path} was not installed`);
          if (gitBlobId(readFileSync(installed)) !== blob) throw new Error(`${id}: installed ${path} differs from the lock`);
        }
        notes.push(`${id} ${lock.skills[id].version}: ${Object.keys(lock.skills[id].files).length} files`);
      }
      const doctor = JSON.parse(cli(['doctor', '--host', 'codex', '--project', project], offline).stdout);
      if (!doctor.data?.healthy) throw new Error(`doctor reported unhealthy: ${JSON.stringify(doctor).slice(0, 500)}`);
      return notes.join(', ');
    });

    check('host scope fails closed without writes', () => {
      const project = join(work, 'no-host-project');
      mkdirSync(project);
      const before = listTree(fakeHome).concat(listTree(project));
      const result = cli(['add', 'style', '--project', project], { ...isolatedEnv, CI: 'true' });
      const after = listTree(fakeHome).concat(listTree(project));
      if (result.status === 0) throw new Error(`add without --host succeeded: ${result.stdout}`);
      if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('add without --host wrote files');
      const dry = cli(['add', 'style', '--host', 'claude', '--global', '--dry-run']);
      if (dry.status !== 0) throw new Error(`global dry run failed: ${dry.stdout || dry.stderr}`);
      if (listTree(fakeHome).length !== before.filter((path) => path.startsWith(fakeHome)).length) throw new Error('--dry-run wrote files');
      return 'no host: refused without writes; --global --dry-run: no writes';
    });

    check('packed consumer smoke (CLI, dependencies, MCP read-only boundary)', () => {
      const env = { ...isolatedEnv, npm_execpath: npm[1] };
      return run(process.execPath, [join(repositoryRoot, 'distribution', 'smoke-package.mjs'), '--tarball', tarball], { cwd: packageRoot, env, timeout: 600_000 }).trim().split('\n').pop();
    });

    check('distribution artifact: files.json blob ids equal git ls-tree ids', () => {
      const releases = hostedReleaseSkills({ root: repositoryRoot, treeish: 'HEAD', currentVersion: version, catalog, skills, sourceRoots: roots });
      const built = buildArtifact({ packageVersion: version, catalog, pointers, skills, hostedReleases: releases });
      const file = `skills-distribution-${version}.tgz`;
      const path = join(outDir, file);
      writeFileSync(path, built.tgz);
      record.distribution = { file, bytes: built.tgz.length, sha256: sha256(built.tgz), files: built.files.length, hosted: built.hosted };
      writeFileSync(`${path}.sha256`, `${record.distribution.sha256}  ${file}\n`);
      return verifyArtifact({ path, catalog, lock, releases, version, work, roots });
    });

    check('candidate files unchanged during checks', () => {
      const now = sha256(readFileSync(tarball));
      if (now !== record.artifact.sha256) throw new Error(`Tarball changed: ${now}`);
      if (record.distribution && sha256(readFileSync(join(outDir, record.distribution.file))) !== record.distribution.sha256) throw new Error('Distribution artifact changed');
      if (git(repositoryRoot, ['rev-parse', 'HEAD']).trim() !== record.checkout.commit) throw new Error('HEAD moved during the gate');
      if (git(repositoryRoot, ['status', '--porcelain']).trim()) throw new Error('Checks modified tracked files');
      return now;
    });
    return finish();
  } catch (error) {
    record.checks.push({ name: 'gate', status: 'failed', error: String(error?.stack ?? error) });
    log(`FAIL gate: ${String(error?.message ?? error).split('\n')[0]}`);
    return finish();
  } finally {
    removeTemp(work, 'uppercut-skills-gate-');
  }

  function finish() {
    record.finishedAt = new Date().toISOString();
    record.outcome = record.checks.length && record.checks.every((entry) => entry.status === 'passed') ? 'accepted' : 'failed';
    writeFileSync(join(outDir, 'release-record.json'), `${JSON.stringify(record, null, 2)}\n`);
    writeFileSync(join(outDir, 'RELEASE-RECORD.md'), markdownRecord(record));
    log(`\n${record.outcome.toUpperCase()}: ${record.checks.filter((entry) => entry.status === 'passed').length}/${record.checks.length} checks. Record: ${join(outDir, 'release-record.json')}`);
    return record.outcome === 'accepted';
  }
}

function compareArtifact({ compare, artifact, npmVersion }) {
  const record = readJson(resolve(compare));
  if (record.outcome !== 'accepted' || !record.artifact?.sha256) {
    log('FAIL compare: the record is not an accepted candidate');
    return false;
  }
  const work = mkdtempSync(join(tmpdir(), 'uppercut-skills-compare-'));
  try {
    let file = artifact && resolve(artifact);
    if (npmVersion) {
      if (npmVersion !== record.artifact.version) throw new Error(`Record is for ${record.artifact.version}, not ${npmVersion}`);
      const npm = npmCommand();
      const packed = JSON.parse(run(npm[0], [...npm.slice(1), 'pack', `${PACKAGE_NAME}@${npmVersion}`, '--json', '--pack-destination', work], { cwd: work, timeout: 300_000 }));
      file = join(work, packedEntry(packed).filename);
    }
    if (!file) throw new Error('Pass --artifact FILE or --npm VERSION');
    const digest = sha256(readFileSync(file));
    const expected = basename(file).startsWith('skills-distribution-') ? record.distribution?.sha256 : record.artifact.sha256;
    const match = digest === expected;
    log(`${match ? 'PASS' : 'FAIL'} compare ${npmVersion ? `npm ${PACKAGE_NAME}@${npmVersion}` : file}: ${digest} ${match ? '==' : '!='} ${expected} (candidate ${record.checkout.commit})`);
    return match;
  } catch (error) {
    log(`FAIL compare: ${error.message}`);
    return false;
  } finally {
    removeTemp(work, 'uppercut-skills-compare-');
  }
}

/**
 * Every catalog skill's dvn.json names its own folder's files by their git blob ids. Files it
 * names in other repositories are compared with that repository's default branch for skills this
 * release adds or changes, and a difference fails the release. For the other skills the same
 * comparison runs and a difference is reported as drift, which never fails a release: it says a
 * file the skill names (for example a Starter Pack page) changed after the skill's last release.
 */
function verifyDeclarations({ catalog, policy, skills, changedIds, provide, record }) {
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

function verifyInstalledBundle(bundle, catalog, lock, skills) {
  const expected = catalog.skills.map(({ id }) => id).sort();
  const actual = Object.keys(bundle.skills).sort();
  if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error(`Bundled skills ${actual.join(',')} != catalog ${expected.join(',')}`);
  const manifestIds = bundle.manifest.skills.map(({ id }) => id);
  if (JSON.stringify(manifestIds) !== JSON.stringify(catalog.skills.map(({ id }) => id))) throw new Error('Bundled catalog order differs from manifest/catalog.json');
  let files = 0;
  for (const entry of catalog.skills) {
    const skill = bundle.skills[entry.id];
    const locked = lock.skills[entry.id];
    const manifestEntry = bundle.manifest.skills.find(({ id }) => id === entry.id);
    if (manifestEntry.sourceVersion !== entry.version) throw new Error(`${entry.id}: bundled version ${manifestEntry.sourceVersion}`);
    if (skill.sourceRevision !== (locked.source.commit ?? locked.tree)) throw new Error(`${entry.id}: bundled revision ${skill.sourceRevision}`);
    const lockedPaths = Object.keys(locked.files).sort();
    const bundledPaths = skill.files.map(({ path }) => path).sort();
    if (JSON.stringify(lockedPaths) !== JSON.stringify(bundledPaths)) throw new Error(`${entry.id}: bundled file list differs from the lock`);
    const blobs = readBlobs(skills.get(entry.id).root, Object.values(locked.files));
    for (const file of skill.files) {
      const content = Buffer.from(file.contentBase64, 'base64');
      if (gitBlobId(content) !== locked.files[file.path] || sha256(content) !== file.sha256) throw new Error(`${entry.id}: ${file.path} differs from the lock`);
      if (!content.equals(blobs.get(locked.files[file.path]))) throw new Error(`${entry.id}: ${file.path} differs from its git object`);
      if (Boolean(file.executable) !== (locked.executable ?? []).includes(file.path)) throw new Error(`${entry.id}: ${file.path} executable bit differs from the lock`);
      files += 1;
    }
  }
  return `${actual.length} skills, ${files} files byte-identical to their git objects and the lock`;
}

/** Read the artifact with this gate's reader and the system tar, and compare every file with git. */
function verifyArtifact({ path, catalog, lock, releases, version, work, roots }) {
  const archive = readTarGzip(readFileSync(path));
  const index = JSON.parse(archive.get('files.json').toString('utf8'));
  const problems = [];
  const listed = new Map(index.files.map((file) => [file.path, file]));
  for (const [name, bytes] of archive) {
    if (name === 'files.json') continue;
    const file = listed.get(name);
    if (!file) { problems.push(`${name} is not in files.json`); continue; }
    if (file.blob !== gitBlobId(bytes)) problems.push(`${name}: files.json blob ${file.blob} != ${gitBlobId(bytes)}`);
  }
  for (const name of listed.keys()) if (!archive.has(name)) problems.push(`files.json lists ${name}, which is not in the artifact`);

  // The skill files against `git ls-tree`, run here separately from the code that built the artifact.
  let compared = 0;
  const lsTree = (root, revision, prefix) => {
    const ids = new Map();
    for (const line of git(root, ['ls-tree', '-r', '--full-tree', revision, '--', prefix]).split('\n').filter(Boolean)) {
      const [meta, name] = line.split('\t');
      ids.set(name.slice(prefix.length), meta.split(' ')[2]);
    }
    return ids;
  };
  const expectFolder = (artifactPrefix, ids) => {
    const inArtifact = [...listed.keys()].filter((name) => name.startsWith(artifactPrefix)).map((name) => name.slice(artifactPrefix.length)).sort();
    if (JSON.stringify(inArtifact) !== JSON.stringify([...ids.keys()].sort())) problems.push(`${artifactPrefix}: file list differs from git ls-tree`);
    for (const [name, blob] of ids) {
      if (listed.get(`${artifactPrefix}${name}`)?.blob !== blob) problems.push(`${artifactPrefix}${name}: blob differs from git ls-tree ${blob}`);
      compared += 1;
    }
  };
  for (const entry of catalog.skills) {
    const locked = lock.skills[entry.id];
    const root = locked.source.commit ? roots.get(locked.source.repository) : repositoryRoot;
    expectFolder(`plugin/skills/${entry.id}/`, lsTree(root, locked.source.commit ?? 'HEAD', locked.source.path));
  }
  for (const releaseEntry of releases) {
    for (const [id, skill] of releaseEntry.skills) {
      const source = releaseEntry.tag === `v${version}` ? lock.skills[id].source : null;
      const root = source?.commit ? roots.get(source.repository) : skill.root;
      const revision = source ? (source.commit ?? 'HEAD') : skill.revision;
      const prefix = source ? source.path : (readJsonAt(repositoryRoot, releaseEntry.tag, LOCK_PATH)?.skills[id]?.source.path ?? `${id}/`);
      expectFolder(`hosted/${id}/${skill.version}/`, lsTree(root, revision, prefix));
    }
  }

  const pluginLock = JSON.parse(archive.get('plugin/starterpack.lock.json').toString('utf8'));
  if (pluginLock.version !== version) problems.push(`plugin lock version ${pluginLock.version}`);
  for (const skill of pluginLock.skills) {
    for (const file of skill.files) {
      if (listed.get(`plugin/skills/${skill.id}/${file.path}`)?.blob !== file.gitBlobSha) problems.push(`plugin lock ${skill.id}/${file.path} differs from files.json`);
    }
  }
  const ids = JSON.parse(archive.get('plugin/bundled-skill-ids.json').toString('utf8'));
  if (JSON.stringify(ids) !== JSON.stringify(catalog.skills.map(({ id }) => id))) problems.push('bundled-skill-ids.json differs from the catalog');
  const install = JSON.parse(archive.get('catalog/install.json').toString('utf8'));
  if (install.package !== PACKAGE_NAME || install.version !== version) problems.push(`install.json names ${install.package}@${install.version}`);

  // An independent reader: the platform's tar must list and extract the same bytes.
  const extracted = join(work, 'artifact');
  mkdirSync(extracted, { recursive: true });
  run(tarCommand(), ['-xzf', path, '-C', extracted], { cwd: work });
  for (const file of index.files) {
    const on = join(extracted, ...file.path.split('/'));
    if (!existsSync(on) || gitBlobId(readFileSync(on)) !== file.blob) problems.push(`system tar: ${file.path} differs`);
  }
  if (problems.length) throw new Error(problems.slice(0, 40).join('\n'));
  return `${index.files.length} files; ${compared} skill files equal git ls-tree ids; plugin lock, skill ids and install.json agree; system tar extracts the same bytes`;
}

function scanForPrivateContent(installedRoot, bundle) {
  const rules = [
    ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ['GitHub token', /\b(?:ghp|gho|ghs|ghu|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/],
    ['npm token', /\bnpm_[A-Za-z0-9]{36}\b/],
    ['Anthropic/OpenAI key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/],
    ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
    ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
    ['tailnet host', /\b[a-z0-9-]+\.ts\.net\b/i],
    ['personal email', /\b[A-Za-z0-9._%+-]+@(?:gmail|icloud|outlook|hotmail|yahoo)\.com\b/i],
    ['owner mailbox', /\b(?:devin|gohan|claude)@uppercut-labs\.com\b/i],
    ['home directory', /(?:\/Users\/(?!me\b|you\b|name\b|user\b|username\b|<)[a-z][a-z0-9._-]+\/|[A-Z]:\\\\?Users\\\\?(?!me\b|you\b|name\b|user\b|username\b|<)[A-Za-z][A-Za-z0-9._-]+)/],
    ['private dvn identity', /"canonicalId":\s*"private\//],
  ];
  const disallowedNames = /(^|\/)(\.env(\..*)?|\.npmrc|id_[a-z0-9]+|.*\.pem|.*\.key|credentials(\.json)?|\.git)(\/|$)/i;
  const findings = [];
  let scanned = 0;
  const visit = (label, text) => {
    scanned += 1;
    for (const [name, pattern] of rules) {
      const match = pattern.exec(text);
      if (match) findings.push(`${label}: ${name} (${match[0].slice(0, 40)})`);
    }
  };
  for (const path of listTree(installedRoot)) {
    const rel = relative(installedRoot, path).split(sep).join('/');
    if (rel.startsWith('node_modules/')) continue;
    if (disallowedNames.test(rel)) findings.push(`${rel}: disallowed file name`);
    visit(rel, readFileSync(path, 'utf8'));
  }
  for (const [id, skill] of Object.entries(bundle.skills)) {
    for (const file of skill.files) {
      if (disallowedNames.test(file.path)) findings.push(`${id}/${file.path}: disallowed file name`);
      visit(`${id}/${file.path}`, Buffer.from(file.contentBase64, 'base64').toString('utf8'));
    }
  }
  if (findings.length) throw new Error(findings.join('\n'));
  return `${scanned} package and bundled skill files scanned`;
}

function markdownRecord(record) {
  const lines = [
    `# ${record.package} release gate: ${record.outcome}`,
    '',
    `- Candidate: \`${record.checkout.commit ?? 'unknown'}\` (${record.checkout.branch ?? '?'}), package ${record.checkout.packageVersion ?? '?'}`,
    `- Last release: ${record.lastRelease ? `${record.lastRelease.tag} (${record.lastRelease.packageVersion})` : 'unknown'}`,
    `- Run: ${record.startedAt} to ${record.finishedAt}`,
    `- Tools: ${Object.entries(record.tools).map(([name, version]) => `${name} ${version}`).join(', ')}`,
  ];
  if (record.changes) {
    lines.push(`- Skills added: ${record.changes.added.map(({ id, version }) => `${id} ${version}`).join(', ') || 'none'}`);
    lines.push(`- Skills changed: ${record.changes.changed.map(({ id, from, version }) => `${id} ${from} to ${version}`).join(', ') || 'none'}`);
    lines.push(`- Skills retired: ${record.changes.retired.map(({ id }) => id).join(', ') || 'none'}`);
  }
  if (record.artifact) {
    lines.push(`- npm tarball: \`${record.artifact.file}\`, ${record.artifact.bytes} bytes, ${record.artifact.files} files, SHA-256 \`${record.artifact.sha256}\``);
    lines.push(`- Integrity: \`${record.artifact.integrity}\``);
  }
  if (record.distribution) lines.push(`- Distribution artifact: \`${record.distribution.file}\`, ${record.distribution.bytes} bytes, ${record.distribution.files} files, SHA-256 \`${record.distribution.sha256}\``);
  lines.push('', '## Sources', '');
  for (const [identity, source] of Object.entries(record.sources)) lines.push(`- ${identity}: ${source.checkout}, compared against ${source.compareRef} \`${source.compareCommit}\``);
  if (!Object.keys(record.sources).length) lines.push('- This repository only');
  lines.push('', '## Checks', '');
  for (const entry of record.checks) {
    const detail = entry.status === 'passed' ? (typeof entry.detail === 'string' ? entry.detail : '') : entry.error.split('\n').slice(0, 6).join('; ');
    lines.push(`- ${entry.status === 'passed' ? 'PASS' : 'FAIL'} ${entry.name}${detail ? `: ${detail}` : ''}`);
  }
  lines.push('', '## Not verified by this gate', '', ...record.unverified.map((item) => `- ${item}`), '');
  lines.push('After publication, run compare mode against the npm registry and the GitHub release files. Do not rebuild.', '');
  return `${lines.join('\n')}\n`;
}

function parseArguments(argv) {
  const parsed = { sourceRepos: new Map() };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!value && flag !== '--help') throw new Error(`Missing value for ${flag}`);
    if (flag === '--out') parsed.out = argv[++index];
    else if (flag === '--compare') parsed.compare = argv[++index];
    else if (flag === '--artifact') parsed.artifact = argv[++index];
    else if (flag === '--npm') parsed.npmVersion = argv[++index];
    else if (flag === '--source-repo') {
      const option = argv[++index];
      const delimiter = option.indexOf('=');
      if (delimiter <= 0) throw new Error(`Invalid --source-repo ${option}`);
      parsed.sourceRepos.set(option.slice(0, delimiter), realpathSync(resolve(option.slice(delimiter + 1))));
    } else {
      process.stdout.write('Usage: node distribution/release-gate.mjs [--out DIR] [--source-repo owner/repo=PATH ...]\n       node distribution/release-gate.mjs --compare release-record.json (--artifact FILE.tgz | --npm VERSION)\n');
      process.exit(flag === '--help' ? 0 : 2);
    }
  }
  return parsed;
}

function toolVersions() {
  const version = (command, args) => {
    const result = spawnSync(command, args, { encoding: 'utf8' });
    return result.status === 0 ? (result.stdout || result.stderr).trim().split('\n')[0] : 'unavailable';
  };
  const npm = npmCommand();
  return {
    os: `${platform()} ${release()} ${process.arch}`,
    node: process.version,
    npm: run(npm[0], [...npm.slice(1), '--version'], { cwd: repositoryRoot }).trim(),
    git: version('git', ['--version']),
    python: version(pythonCommand(), ['--version']),
    tar: version(tarCommand(), ['--version']),
  };
}

function tarCommand() {
  // Windows ships bsdtar in System32; a GNU tar earlier on PATH would read "C:" as a remote host.
  const system = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  return platform() === 'win32' && existsSync(system) ? system : 'tar';
}

function pythonCommand() {
  for (const candidate of ['python3', 'python']) {
    if (spawnSync(candidate, ['--version'], { encoding: 'utf8' }).status === 0) return candidate;
  }
  throw new Error('Python 3 is required for the source validators');
}

function summarize(output) {
  const lines = output.trim().split('\n').map((line) => line.trim()).filter(Boolean);
  const counts = lines.filter((line) => /^(ℹ (tests|pass|fail)|# (tests|pass|fail)|PASS:|Results:|Ran \d+ tests|OK$)/.test(line));
  return (counts.length ? counts : lines.slice(-1)).join('; ');
}

function run(command, args, { cwd, env = process.env, timeout = 120_000, maxBuffer = 16 * 1024 * 1024 } = {}) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout, maxBuffer });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${basename(command)} ${args.join(' ')} exited ${result.status}\n${(result.stdout ?? '').slice(-3000)}\n${(result.stderr ?? '').slice(-3000)}`);
  }
  return result.stdout;
}

/** `npm pack --json` prints an array, or (npm 12 inside `npm run`) an object keyed by package name. */
function packedEntry(packed) {
  const entry = Array.isArray(packed) ? packed[0] : (packed?.filename ? packed : Object.values(packed ?? {})[0]);
  if (!entry?.filename) throw new Error(`Unrecognized npm pack output: ${JSON.stringify(packed).slice(0, 300)}`);
  return entry;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function listTree(root) {
  if (!existsSync(root)) return [];
  const files = [];
  const walk = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const path = join(directory, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(root);
  return files;
}

function removeTemp(path, prefix) {
  const tempRoot = realpathSync(tmpdir());
  const target = realpathSync(path);
  if (!target.startsWith(tempRoot + sep) || !basename(target).startsWith(prefix)) throw new Error(`Refusing to remove ${target}`);
  rmSync(target, { recursive: true, force: true });
}

function log(message) {
  process.stdout.write(`${message}\n`);
}
