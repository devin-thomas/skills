import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { materializeSkill, readBundledCatalog, resolveClosure, validateCatalog } from '../../dist/catalog/index.js';
import { catalogBundle as generatedBundle } from '../../dist/generated/bundle.js';
import { readRetiredCatalog, retiredAddMessage } from '../../dist/catalog/retired.js';
import { retired } from '../support/bundle.mjs';

const revision = 'a'.repeat(40);
function skill(id, prerequisites = [], relatedSkills = []) {
  return {
    id, slug: id, title: id, summary: id, category: 'build', order: 1,
    sourceRepo: 'devin-thomas/skills', sourcePath: `${id}/SKILL.md`, sourceVersion: null,
    sourceRevision: revision, sourceRef: 'main', public: true, ownedBy: 'devin-thomas',
    relatedSkills, prerequisites, recommendationOnly: false,
  };
}

test('catalog closure follows only required skill edges and detects cycles', () => {
  const prerequisite = skill('execute-task');
  const root = skill('execute-task-cycles', [{ skillId: prerequisite.id }], ['surface-sweep']);
  const snapshot = { version: '1.0.0', categories: ['plan', 'build', 'specialized', 'fun'], skills: [root, prerequisite] };
  validateCatalog(snapshot);
  assert.deepEqual(resolveClosure(snapshot, [root.id]).map(({ id }) => id), ['execute-task', 'execute-task-cycles']);
  const cyclic = { ...snapshot, skills: [skill('execute-task', [{ skillId: root.id }]), root] };
  assert.throws(() => resolveClosure(cyclic, [root.id]), /cycle/i);
  assert.throws(() => validateCatalog({ ...snapshot, version: '2.0.0' }), /unsupported catalog manifest version/i);
});

test('materialization verifies the complete bundled file digest', () => {
  const entry = skill('quick-build');
  const bytes = Buffer.from('# Quick Build\n');
  const bundle = {
    schemaVersion: '1.0.0',
    manifest: { version: '1.0.0', categories: ['plan', 'build', 'specialized', 'fun'], skills: [entry] },
    skills: { 'quick-build': { sourceRevision: revision, files: [{ path: 'SKILL.md', contentBase64: bytes.toString('base64'), sha256: createHash('sha256').update(bytes).digest('hex') }] } },
  };
  assert.equal(Buffer.from(materializeSkill(entry, bundle).files[0].bytes).toString(), bytes.toString());
  bundle.skills['quick-build'].files[0].sha256 = '0'.repeat(64);
  assert.throws(() => materializeSkill(entry, bundle), /hash mismatch/i);
});

test('the default policy no longer approves the VidChopper repository, whose skill left the catalog', () => {
  const base = { version: '1.0.0', categories: ['plan', 'build', 'specialized'] };
  const vidChopper = { ...skill('vidchopper-cli'), sourceRepo: 'devin-thomas/vid-chopper', sourcePath: '.agents/skills/vidchopper-cli/SKILL.md' };
  assert.throws(() => validateCatalog({ ...base, skills: [vidChopper] }), /Unapproved source repository: devin-thomas\/vid-chopper/);
  assert.throws(() => validateCatalog({ ...base, skills: [{ ...skill('quick-build'), sourceRepo: 'devin-thomas/other' }] }), /Unapproved source repository: devin-thomas\/other/);
});

test('the committed bundle passes the default policy, so a CLI built from it starts', () => {
  const catalog = readBundledCatalog(generatedBundle);
  assert.ok(catalog.skills.length > 0);
  // The release command writes the retired ids and the pointer entries into the bundle from manifest/catalog.json and pointers/.
  const retiredIds = retired.map(({ id }) => id);
  assert.deepEqual([...readRetiredCatalog(generatedBundle, catalog).retired.keys()].sort(), [...retiredIds].sort());
  for (const id of retiredIds) assert.equal(generatedBundle.skills[id], undefined, `${id} has no bundled content`);
  assert.ok(retiredIds.length > 0 && catalog.skills.every(({ id }) => !retiredIds.includes(id)));
});

test('a catalog with the three schema 2 categories is valid and an unknown category is not', () => {
  const skills = [skill('quick-build')];
  validateCatalog({ version: '1.0.0', categories: ['plan', 'build', 'specialized'], skills });
  validateCatalog({ version: '1.0.0', categories: ['plan', 'build', 'specialized', 'fun'], skills });
  assert.throws(() => validateCatalog({ version: '1.0.0', categories: ['plan', 'build'], skills }), /categories/);
  assert.throws(() => validateCatalog({ version: '1.0.0', categories: ['plan', 'build', 'specialized', 'games'], skills }), /categories/);
});

const pointer = (id, text = 'pip install thing') => ({
  id, title: `Product ${id}`, summary: 'A product.', homepage: 'https://example.com',
  skills: [{ id, repository: 'owner/repo', path: 'SKILL.md', dvnSelector: null, hostedUrl: null }],
  install: [{ kind: 'pypi', text, url: 'https://example.com/install' }, { kind: 'repository', text: 'second step', url: 'https://example.com/two' }],
  replaces: [],
});

test('retired ids and pointers are read from the bundle, with the first install step and the details URL', () => {
  const snapshot = { version: '1.0.0', categories: ['plan', 'build', 'specialized'], skills: [skill('quick-build')] };
  const bundle = {
    schemaVersion: '1.0.0', manifest: snapshot, skills: {},
    retired: [{ id: 'old-skill', retiredIn: '2.0.0', pointer: 'old-product' }],
    pointers: [pointer('old-product', 'pip install old-product'), pointer('other')],
  };
  const read = readRetiredCatalog(bundle, snapshot);
  const notice = read.retired.get('old-skill');
  assert.equal(notice.install, 'pip install old-product');
  assert.equal(notice.url, 'https://starter.uppercut-labs.com/skills/old-skill');
  assert.deepEqual(read.pointers.map(({ id }) => id), ['old-product', 'other']);
  assert.equal(retiredAddMessage([notice]), [
    'old-skill left the Uppercut Labs skills catalog in 2.0.0. It ships with Product old-product: pip install old-product. Details: https://starter.uppercut-labs.com/skills/old-skill',
    'Nothing was installed.',
  ].join('\n'));
  assert.equal(readRetiredCatalog({ schemaVersion: '1.0.0', manifest: snapshot, skills: {} }, snapshot).retired.size, 0);
});

test('an id the catalog still lists is not retired, and malformed retired data is refused', () => {
  const snapshot = { version: '1.0.0', categories: ['plan', 'build', 'specialized'], skills: [skill('quick-build')] };
  const base = { schemaVersion: '1.0.0', manifest: snapshot, skills: {}, pointers: [pointer('product')] };
  assert.equal(readRetiredCatalog({ ...base, retired: [{ id: 'quick-build', retiredIn: '2.0.0', pointer: 'product' }] }, snapshot).retired.size, 0);
  assert.throws(() => readRetiredCatalog({ ...base, retired: [{ id: 'old', retiredIn: '2.0.0', pointer: 'missing' }] }, snapshot), /missing pointer entry/);
  assert.throws(() => readRetiredCatalog({ ...base, retired: [{ id: 'old', retiredIn: '0.9.0', pointer: 'product' }] }, snapshot), /retired-skill entry is invalid/);
  assert.throws(() => readRetiredCatalog({ ...base, retired: [{ id: 'old', retiredIn: '2.0.0', pointer: 'product' }, { id: 'old', retiredIn: '2.0.0', pointer: 'product' }] }, snapshot), /Duplicate retired skill/);
  assert.throws(() => readRetiredCatalog({ ...base, pointers: [pointer('product'), pointer('product')], retired: [] }, snapshot), /Duplicate pointer entry/);
  assert.throws(() => readRetiredCatalog({ ...base, pointers: [{ ...pointer('product'), install: [] }], retired: [] }, snapshot), /pointer entry is invalid/);
});

test('the catalog repository approves any skill in its own top-level folder, and nothing else', () => {
  const base = { version: '1.0.0', categories: ['plan', 'build', 'specialized'] };
  // A skill added to manifest/catalog.json needs no installer change.
  validateCatalog({ ...base, skills: [skill('a-skill-added-later')] });
  const elsewhere = { ...skill('a-skill-added-later'), sourcePath: 'another-folder/SKILL.md' };
  assert.throws(() => validateCatalog({ ...base, skills: [elsewhere] }), /Unapproved source path for a-skill-added-later/);
  const nested = { ...skill('a-skill-added-later'), sourcePath: 'a-skill-added-later/nested/SKILL.md' };
  assert.throws(() => validateCatalog({ ...base, skills: [nested] }), /Unapproved source path for a-skill-added-later/);
  const outside = { ...skill('a-skill-added-later'), sourceRepo: 'someone/else' };
  assert.throws(() => validateCatalog({ ...base, skills: [outside] }), /Unapproved source repository: someone\/else/);
});
