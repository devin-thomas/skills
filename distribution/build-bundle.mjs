// Rebuild the generated installer files of the current Release commit from git objects:
// packages/skills-cli/src/generated/bundle.ts and version.ts. `npm run release` writes them;
// this command only reproduces them, for review or to check a commit by hand.
//
//   node distribution/build-bundle.mjs [--check] [--source-repo owner/repo=/path/to/checkout ...]
//
// The skill folders come from HEAD; an external skill comes from its pinned commit in
// manifest/catalog.lock.json, read from the supplied checkout. --check compares instead of writing.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUNDLE_PATH, VERSION_MODULE_PATH, LOCK_PATH, buildBundle, buildVersionModule, collectSkills, readJsonAt, readSources,
} from './release-lib.mjs';

const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const sourceRoots = new Map();
let checkOnly = false;
for (let index = 2; index < process.argv.length; index += 1) {
  const flag = process.argv[index];
  if (flag === '--check') { checkOnly = true; continue; }
  const option = process.argv[index + 1];
  if (flag !== '--source-repo' || !option || option.indexOf('=') <= 0) {
    throw new Error('Usage: node distribution/build-bundle.mjs [--check] [--source-repo owner/repo=/absolute/checkout ...]');
  }
  index += 1;
  sourceRoots.set(option.slice(0, option.indexOf('=')), realpathSync(resolve(option.slice(option.indexOf('=') + 1))));
}

const { catalog, policy, pointers } = readSources(root, 'HEAD');
const lock = readJsonAt(root, 'HEAD', LOCK_PATH);
if (!lock) throw new Error(`${LOCK_PATH} is missing; it is written by npm run release`);
sourceRoots.set(policy.catalogRepository, root);
const pins = new Map(Object.entries(lock.skills).filter(([, entry]) => entry.source.commit).map(([id, entry]) => [id, entry.source.commit]));
const skills = collectSkills({ root, treeish: 'HEAD', catalog, policy, pins, sourceRoots });
const outputs = [
  [BUNDLE_PATH, buildBundle({ catalog, skills, pointers }).text],
  [VERSION_MODULE_PATH, buildVersionModule({ packageVersion: lock.packageVersion, catalog, pointers })],
];
let differs = false;
for (const [path, text] of outputs) {
  if (checkOnly) {
    const same = readFileSync(join(root, path), 'utf8') === text;
    differs ||= !same;
    process.stdout.write(`${same ? 'same' : 'DIFFERS'} ${path}\n`);
  } else {
    writeFileSync(join(root, path), text);
    process.stdout.write(`wrote ${path}\n`);
  }
}
process.exitCode = differs ? 1 : 0;
