import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { main } from '../../dist/cli/main.js';
import { packageVersion } from '../../dist/generated/version.js';

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const stream = () => ({ chunks: [], write(text) { this.chunks.push(text); } });

test('the generated version module says what package.json says', () => {
  assert.equal(packageVersion, version);
});

test('--version prints the installer version without reading the catalog or any install', async (t) => {
  const previous = process.exitCode;
  t.after(() => { process.exitCode = previous; });
  process.exitCode = 0;
  const stdout = stream();
  const stderr = stream();
  await main(['--version'], { stdout, stderr, catalogBundle: undefined });
  assert.equal(stdout.chunks.join(''), `uppercut-skills ${version}\n`);
  assert.deepEqual(stderr.chunks, []);
  assert.equal(process.exitCode, 0);
});

test('--version --json prints one versioned result', async () => {
  const stdout = stream();
  await main(['--version', '--json'], { stdout, stderr: stream() });
  const result = JSON.parse(stdout.chunks.join(''));
  assert.equal(result.schema, 'uppercut.skills.result/v1');
  assert.equal(result.command, 'version');
  assert.equal(result.outcome, 'complete');
  assert.deepEqual(result.data, { version });
});
