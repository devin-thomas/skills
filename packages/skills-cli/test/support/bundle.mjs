// Test bundles. The generated bundle is produced by the release command, so these tests build the bundle
// the 2.x installer reads from it: the retired ids of manifest/catalog.json and every pointers/*.json file
// attached, and the retired skills' content absent. They read the repository's own files, so a pointer
// edit that breaks the installer's reading fails here too.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { catalogBundle as generatedBundle } from '../../dist/generated/bundle.js';

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const readJson = (...parts) => JSON.parse(readFileSync(join(repositoryRoot, ...parts), 'utf8'));

export const retired = readJson('manifest', 'catalog.json').retired;
export const pointers = readdirSync(join(repositoryRoot, 'pointers'))
  .filter((name) => name.endsWith('.json')).sort()
  .map((name) => readJson('pointers', name));

/** The generated bundle as the 2.x installer reads it. Safe to modify: every call returns a copy. */
export function bundle2x() {
  const bundle = structuredClone(generatedBundle);
  const retiredIds = new Set(retired.map(({ id }) => id));
  bundle.manifest.skills = bundle.manifest.skills.filter(({ id }) => !retiredIds.has(id));
  for (const id of retiredIds) delete bundle.skills[id];
  bundle.retired = structuredClone(retired);
  bundle.pointers = structuredClone(pointers);
  return bundle;
}

/** Replaces the bytes of one bundled file, keeping the bundle internally consistent. */
export function changeBundledFile(bundle, skillId, path, text) {
  const bytes = Buffer.from(text);
  const file = bundle.skills[skillId].files.find((candidate) => candidate.path === path);
  file.contentBase64 = bytes.toString('base64');
  file.sha256 = createHash('sha256').update(bytes).digest('hex');
}

export const catalogBundle = bundle2x();
