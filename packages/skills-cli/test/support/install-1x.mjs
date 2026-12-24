// The install a 1.7.0 installer made: `add perfect-playlist vidchopper-cli no-useless-copy --host codex`
// with the bundled channel. test/fixtures/install-1.7.0.json holds its files and its receipts, with paths
// relative to the install directory because 1.7.0 wrote absolute ones.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const fixture = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/install-1.7.0.json', import.meta.url)), 'utf8'));

export function makeProject(t) {
  // The installer resolves the project with fs/promises realpath, which expands a short Windows name such as
  // RUNNER~1. realpathSync does not, so use its native form to get the same path and the same state folder.
  const project = realpathSync.native(mkdtempSync(join(tmpdir(), 'uppercut-skills-retired-')));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  return project;
}

export const installDirectory = (project) => join(project, '.agents', 'skills');
export const skillFile = (project, relativePath) => join(installDirectory(project), ...relativePath.split('/'));

/** Where the installer keeps the state of this project's codex install (the same key the installer derives). */
export function statePath(project) {
  const target = resolve(installDirectory(project));
  const key = createHash('sha256').update(process.platform === 'win32' ? target.toLocaleLowerCase('en-US') : target).digest('hex').slice(0, 32);
  return join(project, '.uppercut-skills', 'targets', key, 'state.json');
}

export function readState(project) {
  return JSON.parse(readFileSync(statePath(project), 'utf8'));
}

/** Restores the 1.7.0 install into `project`. `change(state)` may edit the receipts before they are written. */
export function restoreInstall(project, change = () => {}) {
  for (const [relativePath, base64] of Object.entries(fixture.files)) {
    const destination = skillFile(project, relativePath);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, Buffer.from(base64, 'base64'));
  }
  const state = structuredClone(fixture.state);
  for (const receipt of Object.values(state.skills)) {
    receipt.files = Object.fromEntries(Object.entries(receipt.files).map(([relativePath, value]) => [skillFile(project, relativePath), value]));
  }
  change(state);
  mkdirSync(dirname(statePath(project)), { recursive: true });
  writeFileSync(statePath(project), JSON.stringify(state, null, 2));
  writeFileSync(join(project, '.uppercut-skills', '.gitignore'), '*\n!.gitignore\n');
}
