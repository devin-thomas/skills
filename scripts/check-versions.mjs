// Checks that every package version and catalog size in this repository is derived, not typed.
// Run by `npm run check`; offline.
//
// - packages/skills-cli/package.json is the package version. package-lock.json, the README install
//   examples and the generated catalog module must say the same; `npm run release` writes them.
// - manifest/catalog.lock.json (written by the release command) is for that version, and no catalog
//   skill's version is lower than the version the last release locked.
// - The files SPEC section 17 lists for this repository state no catalog size, and name the package
//   version only where the release command writes it.
// - The README routing table links exactly the catalog skills that live in this repository.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VERSION_MODULE_PATH, LOCK_PATH, VERSIONED_DOCUMENTS, VERSION_MENTIONS, compareVersions, versionMentions,
} from '../distribution/release-lib.mjs';

const root = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
const read = (path) => readFileSync(join(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const problems = [];

const version = json('packages/skills-cli/package.json').version;
const packageLock = json('packages/skills-cli/package-lock.json');
if (packageLock.version !== version || packageLock.packages?.['']?.version !== version) {
  problems.push(`packages/skills-cli/package-lock.json says ${packageLock.version}, package.json says ${version}`);
}
for (const path of VERSIONED_DOCUMENTS) {
  for (const mention of new Set(versionMentions(read(path)))) {
    if (mention !== version) problems.push(`${path} names package version ${mention}; package.json says ${version} (npm run release writes these)`);
  }
}
if (existsSync(join(root, VERSION_MODULE_PATH))) {
  const match = /export const packageVersion = "([^"]+)"/.exec(read(VERSION_MODULE_PATH));
  if (match?.[1] !== version) problems.push(`${VERSION_MODULE_PATH} says ${match?.[1]}; package.json says ${version}`);
}

const catalog = json('manifest/catalog.json');
if (existsSync(join(root, LOCK_PATH))) {
  const lock = json(LOCK_PATH);
  if (lock.packageVersion !== version) problems.push(`${LOCK_PATH} is for ${lock.packageVersion}; package.json says ${version}`);
  for (const entry of catalog.skills) {
    const locked = lock.skills[entry.id];
    if (locked && compareVersions(entry.version, locked.version) < 0) {
      problems.push(`manifest/catalog.json: ${entry.id} ${entry.version} is lower than the released ${locked.version}`);
    }
  }
}

// Sizes that a typed count would repeat: the catalog, its in-repository part, and the frozen 1.x catalog.
const policy = json('distribution/source-policy.json');
const external = new Set(Object.keys(policy.external ?? {}));
const inRepository = catalog.skills.filter(({ id }) => !external.has(id)).map(({ id }) => id);
const frozen = json('manifest/skills.json').skills.length;
const sizes = new Set([catalog.skills.length, inRepository.length, frozen]);
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
const word = (n) => (n < 20 ? words[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? `-${words[n % 10]}` : ''}`);
const sizePattern = new RegExp(String.raw`\b(?:${[...sizes].flatMap((n) => [String(n), word(n)]).join('|')})\b`, 'i');

const derivedFiles = [
  'tests/test-manifest.py',
  'packages/skills-cli/test/cli/catalog.test.mjs',
  'NOTICE.md',
  'packages/skills-cli/NOTICE.md',
  'README.md',
  'packages/skills-cli/README.md',
];
for (const path of derivedFiles) {
  read(path).split('\n').forEach((line, index) => {
    const where = `${path}:${index + 1}`;
    if (/skill/i.test(line) && sizePattern.test(line)) problems.push(`${where}: states a catalog size; derive it from manifest/catalog.json instead`);
    let stripped = line;
    for (const pattern of VERSION_MENTIONS) stripped = stripped.replace(pattern, '');
    if (new RegExp(String.raw`(?<![\w.])${version.replace(/\./g, '\\.')}(?![\w.-])`).test(stripped)) {
      problems.push(`${where}: names the package version ${version} outside a release-written install example`);
    }
  });
}

// The README routing table is hand-written prose, so check its coverage against the catalog.
const linked = new Set([...read('README.md').matchAll(/\]\(([a-z][a-z0-9-]*)\/SKILL\.md\)/g)].map((match) => match[1]));
for (const id of inRepository) if (!linked.has(id)) problems.push(`README.md: the routing table has no row linking ${id}/SKILL.md`);
for (const id of linked) if (!inRepository.includes(id)) problems.push(`README.md: links ${id}/SKILL.md, which is not a catalog skill in this repository`);

if (problems.length) {
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  process.stderr.write(`FAIL: ${problems.length} version or count problem(s)\n`);
  process.exit(1);
}
process.stdout.write(`PASS: package ${version}; versions written by the release command agree; no typed catalog size\n`);
