// Runs the repository's catalog checks: `npm run check`.
//
// It finds a Python 3 interpreter (python3, python or the Windows launcher), then runs
// each step below and reports every failure before exiting with status 1.
// Needs Node.js 22 or newer, git, and Python 3.9 or newer with PyYAML (requirements-dev.txt).
// Nothing here uses the network.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function findPython() {
  const candidates = [['python3'], ['python'], ['py', '-3']];
  for (const [command, ...prefix] of candidates) {
    const probe = spawnSync(command, [...prefix, '-c', 'import sys; print(sys.version_info[0] * 100 + sys.version_info[1])'], {
      encoding: 'utf8',
    });
    if (probe.status === 0 && Number.parseInt(probe.stdout, 10) >= 309) return { command, prefix };
  }
  return null;
}

const python = findPython();
if (!python) {
  console.error('npm run check needs Python 3.9 or newer on PATH as python3, python or py.');
  process.exit(1);
}
if (spawnSync(python.command, [...python.prefix, '-c', 'import yaml'], { encoding: 'utf8' }).status !== 0) {
  console.error('npm run check needs PyYAML. Install it with: python3 -m pip install --user -r requirements-dev.txt');
  process.exit(1);
}

const steps = [
  ['skill entry points and the frozen 1.x manifest', ['scripts/validate-skills.py']],
  ['catalog schema 2 and pointer entries', ['scripts/validate-catalog.py']],
  ['frozen 1.x manifest bytes', ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_manifest_freeze.py']],
  ['catalog and pointer validator tests', ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_catalog.py']],
  ['1.x manifest validator tests', ['tests/test-manifest.py']],
  ['dvn.json hashes equal the files they name', ['scripts/dvn-hashes.mjs', '--check'], 'node'],
  ['dvn.json hash check tests', ['--test', 'tests/dvn-hashes.test.mjs'], 'node'],
  ['derived versions and counts', ['scripts/check-versions.mjs'], 'node'],
  ['release command tests', ['--test', 'tests/release-command.test.mjs'], 'node'],
];

const failed = [];
for (const [label, args, runtime] of steps) {
  console.log(`\n== ${label}`);
  const [command, prefix] = runtime === 'node' ? [process.execPath, []] : [python.command, python.prefix];
  const result = spawnSync(command, [...prefix, ...args], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PYTHONUTF8: '1' },
  });
  if (result.status !== 0) failed.push(label);
}

if (failed.length > 0) {
  console.error(`\nFAILED: ${failed.join('; ')}`);
  process.exit(1);
}
console.log('\nPASS: every check passed');
