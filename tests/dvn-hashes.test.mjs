// Tests scripts/dvn-hashes.mjs in a throwaway repository: run with `node --test tests/dvn-hashes.test.mjs`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'dvn-hashes.mjs');

function run(cwd, ...args) {
  return spawnSync(process.execPath, ['scripts/dvn-hashes.mjs', ...args], { cwd, encoding: 'utf8' });
}

function fixture() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'dvn-hashes-')));
  mkdirSync(join(dir, 'scripts'));
  mkdirSync(join(dir, 'demo', 'references'), { recursive: true });
  cpSync(script, join(dir, 'scripts', 'dvn-hashes.mjs'));
  writeFileSync(join(dir, 'demo', 'SKILL.md'), '# demo\n');
  writeFileSync(join(dir, 'demo', 'references', 'a.md'), 'a\n');
  spawnSync('git', ['init', '-q'], { cwd: dir });
  const declaration = { schemaVersion: 1, skillName: 'demo', skillBlobSha: '0', resources: [{ key: 'a', path: 'references/a.md', gitBlobSha: '0', required: 'optional' }] };
  writeFileSync(join(dir, 'demo', 'dvn.json'), `${JSON.stringify(declaration, null, 2)}\n`);
  return dir;
}

test('the check names the skill, file, declared and actual hash and the fix command; the fix command makes it pass', () => {
  const dir = fixture();
  try {
    const stale = run(dir, '--check');
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, /STALE demo: demo\/dvn\.json declares demo\/SKILL\.md as 0, but the file hashes to [0-9a-f]{40}/);
    assert.match(stale.stderr, /STALE demo: demo\/dvn\.json declares demo\/references\/a\.md as 0/);
    assert.match(stale.stderr, /npm run dvn:hashes/);

    const fixed = run(dir);
    assert.equal(fixed.status, 0, fixed.stderr);
    assert.equal(run(dir, '--check').status, 0);

    writeFileSync(join(dir, 'demo', 'references', 'a.md'), 'changed\n');
    const after = run(dir, '--check');
    assert.equal(after.status, 1);
    assert.match(after.stderr, /demo\/references\/a\.md/);
    assert.doesNotMatch(after.stderr, /demo\/SKILL\.md/);

    run(dir);
    assert.equal(run(dir, '--check').status, 0);
    assert.match(readFileSync(join(dir, 'demo', 'dvn.json'), 'utf8'), /"gitBlobSha": "[0-9a-f]{40}"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a declared file that does not exist fails and is not something the fix command can repair', () => {
  const dir = fixture();
  try {
    run(dir);
    rmSync(join(dir, 'demo', 'references', 'a.md'));
    const result = run(dir, '--check');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /MISSING demo: demo\/dvn\.json names demo\/references\/a\.md/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
