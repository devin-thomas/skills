// Keeps every skill's dvn.json hashes equal to the files they name.
//
//   npm run dvn:hashes            rewrite each stale hash in place (working tree, no commit)
//   npm run dvn:hashes -- --check report stale hashes and exit 1; `npm run check` runs this
//
// A declaration holds the git blob id of SKILL.md (skillBlobSha) and of each resource in the
// skill's folder (gitBlobSha). The id is `git hash-object` of the working-tree file, the same id
// `git add` stores, so it holds on any checkout. dvn refuses to resolve a skill whose declared id
// differs from the file (INVALID_REFERENCE_DECLARATION).
//
// Resources that name another repository (a `repository` field) are left as declared; the release
// command and its gate compare those with the other repository.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = 'npm run dvn:hashes';
const check = process.argv.includes('--check');

function git(args, input) {
  const result = spawnSync('git', args, { cwd: root, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${String(result.stderr).trim()}`);
  return result.stdout;
}

const declarations = git(['ls-files', '--cached', '--others', '--exclude-standard', '-z'])
  .split('\0')
  .filter((path) => /^[^/]+\/dvn\.json$/i.test(path))
  .sort();

// Every file a declaration names, hashed with one git process.
const entries = [];
for (const declarationPath of declarations) {
  const skill = declarationPath.split('/')[0];
  const declaration = JSON.parse(readFileSync(join(root, declarationPath), 'utf8'));
  const files = [];
  if ('skillBlobSha' in declaration) files.push({ path: `${skill}/SKILL.md`, target: declaration, field: 'skillBlobSha' });
  for (const resource of declaration.resources ?? []) {
    if (resource.repository) continue;
    const base = resource.root ? `${skill}/${resource.root}` : skill;
    files.push({ path: `${base}/${resource.path}`, target: resource, field: 'gitBlobSha' });
  }
  entries.push({ skill, declarationPath, declaration, files });
}

const paths = entries.flatMap(({ files }) => files.map(({ path }) => path));
const present = new Set(git(['ls-files', '--cached', '--others', '--exclude-standard', '-z']).split('\0'));
const hashable = [...new Set(paths)].filter((path) => present.has(path));
const actual = new Map();
if (hashable.length) {
  const ids = git(['hash-object', '--stdin-paths'], `${hashable.join('\n')}\n`).trim().split('\n');
  hashable.forEach((path, index) => actual.set(path, ids[index]));
}

const stale = [];
const missing = [];
let rewritten = 0;
for (const { skill, declarationPath, declaration, files } of entries) {
  let changed = false;
  for (const { path, target, field } of files) {
    const id = actual.get(path);
    if (!id) {
      missing.push({ skill, declarationPath, path });
      continue;
    }
    if (target[field] === id) continue;
    stale.push({ skill, declarationPath, path, declared: target[field], actual: id });
    if (!check) {
      target[field] = id;
      changed = true;
    }
  }
  if (changed) {
    writeFileSync(join(root, declarationPath), `${JSON.stringify(declaration, null, 2)}\n`);
    rewritten += 1;
  }
}

for (const { skill, declarationPath, path } of missing) {
  console.error(`MISSING ${skill}: ${declarationPath} names ${path}, which does not exist. Restore the file or remove the resource from ${declarationPath}; ${FIX} cannot fix this.`);
}

if (check) {
  for (const item of stale) {
    console.error(`STALE ${item.skill}: ${item.declarationPath} declares ${item.path} as ${item.declared}, but the file hashes to ${item.actual}.`);
  }
  if (stale.length) console.error(`\n${stale.length} stale hash${stale.length === 1 ? '' : 'es'} in ${new Set(stale.map(({ skill }) => skill)).size} skill${new Set(stale.map(({ skill }) => skill)).size === 1 ? '' : 's'}. dvn refuses to resolve these skills until they match. Fix: run \`${FIX}\` and commit the changed dvn.json files.`);
  if (stale.length || missing.length) process.exit(1);
  console.log(`dvn.json hashes match: ${declarations.length} declarations, ${actual.size} files.`);
} else {
  for (const item of stale) console.log(`${item.skill}: ${item.path} ${item.declared} -> ${item.actual}`);
  console.log(stale.length ? `Rewrote ${stale.length} hash${stale.length === 1 ? '' : 'es'} in ${rewritten} dvn.json file${rewritten === 1 ? '' : 's'}. Commit them with the skill change.` : `dvn.json hashes already match: ${declarations.length} declarations, ${actual.size} files.`);
  if (missing.length) process.exit(1);
}
