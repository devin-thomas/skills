"""Schema 2 catalog, pointer entries and their validator.

Every seeded fault runs scripts/validate-catalog.py against a temporary copy of
the catalog files and expects exit status 1 with a message naming the fault.
Later work relies on these cases, so a fault that stops failing here is a defect.
"""
from pathlib import Path
import copy
import json
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
VALIDATOR = ROOT / 'scripts' / 'validate-catalog.py'
sys.path.insert(0, str(ROOT / 'scripts'))
import schema_lite  # noqa: E402

REQUIRED_POINTERS = {'perfect-playlist', 'vidchopper', 'cappy', 'editbay', 'agent-native'}
INSTALL_KINDS = {'pypi', 'npm', 'app-download', 'plugin-marketplace', 'repository'}


def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def save(path, data):
    Path(path).write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')


def run_validator(root):
    return subprocess.run([sys.executable, str(VALIDATOR), str(root)], capture_output=True, text=True)


class Fixture:
    """A temporary repository root holding copies of the catalog files."""

    def __init__(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        (self.root / 'manifest').mkdir()
        for name in ('catalog.json', 'catalog.schema.json', 'pointer.schema.json'):
            shutil.copy(ROOT / 'manifest' / name, self.root / 'manifest' / name)
        shutil.copytree(ROOT / 'pointers', self.root / 'pointers')

    def close(self):
        self._tmp.cleanup()

    @property
    def catalog_path(self):
        return self.root / 'manifest' / 'catalog.json'

    def pointer_path(self, pointer_id):
        return self.root / 'pointers' / f'{pointer_id}.json'

    def edit_catalog(self, change):
        data = load(self.catalog_path)
        change(data)
        save(self.catalog_path, data)

    def edit_pointer(self, pointer_id, change):
        data = load(self.pointer_path(pointer_id))
        change(data)
        save(self.pointer_path(pointer_id), data)


class ValidatorTestCase(unittest.TestCase):
    def setUp(self):
        self.fx = None
        self.reset()

    def reset(self):
        """Start again from a clean temporary copy (used between sub-cases)."""
        if self.fx is not None:
            self.fx.close()
        self.fx = Fixture()
        self.addCleanup(self.fx.close)

    def assertFails(self, *fragments):
        result = run_validator(self.fx.root)
        self.assertEqual(result.returncode, 1, f'validator passed but should fail: {result.stdout}')
        for fragment in fragments:
            self.assertIn(fragment, result.stderr)
        return result.stderr

    def assertPasses(self):
        result = run_validator(self.fx.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout


class RealCatalogTest(unittest.TestCase):
    def test_repository_catalog_and_pointers_pass(self):
        result = run_validator(ROOT)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('PASS', result.stdout)

    def test_catalog_is_schema_2_with_three_categories(self):
        catalog = load(ROOT / 'manifest' / 'catalog.json')
        self.assertEqual(catalog['schemaVersion'], 2)
        self.assertEqual(catalog['categories'], ['plan', 'build', 'specialized'])
        self.assertEqual({s['category'] for s in catalog['skills']} - set(catalog['categories']), set())

    def test_every_catalog_skill_has_a_version_of_at_least_1_0_0(self):
        for skill in load(ROOT / 'manifest' / 'catalog.json')['skills']:
            major = int(skill['version'].split('.')[0])
            self.assertGreaterEqual(major, 1, f'{skill["id"]} {skill["version"]}')

    def test_catalog_keeps_every_frozen_1x_skill_unless_retired(self):
        frozen_ids = {s['id'] for s in load(ROOT / 'manifest' / 'skills.json')['skills']}
        catalog = load(ROOT / 'manifest' / 'catalog.json')
        catalog_ids = {s['id'] for s in catalog['skills']}
        retired_ids = {r['id'] for r in catalog['retired']}
        self.assertEqual(frozen_ids - catalog_ids - retired_ids, set())

    def test_retired_list_names_the_two_2_0_0_retirements(self):
        retired = {r['id']: r for r in load(ROOT / 'manifest' / 'catalog.json')['retired']}
        self.assertEqual(retired['perfect-playlist'], {'id': 'perfect-playlist', 'retiredIn': '2.0.0', 'pointer': 'perfect-playlist'})
        self.assertEqual(retired['vidchopper-cli'], {'id': 'vidchopper-cli', 'retiredIn': '2.0.0', 'pointer': 'vidchopper'})

    def test_catalog_lists_none_of_the_retired_skills(self):
        catalog = load(ROOT / 'manifest' / 'catalog.json')
        catalog_ids = {s['id'] for s in catalog['skills']}
        self.assertEqual(catalog_ids & {'perfect-playlist', 'vidchopper-cli'}, set())

    def test_no_skill_folder_or_policy_entry_is_left_for_a_retired_skill(self):
        catalog = load(ROOT / 'manifest' / 'catalog.json')
        policy = load(ROOT / 'distribution' / 'source-policy.json')
        for entry in catalog['retired']:
            self.assertFalse((ROOT / entry['id']).exists(), f'{entry["id"]}/ is still a folder')
            self.assertNotIn(entry['id'], policy['external'])

    def test_pointers_folder_has_the_five_entries_and_only_json(self):
        files = sorted(p.name for p in (ROOT / 'pointers').iterdir())
        self.assertTrue(all(name.endswith('.json') for name in files), files)
        self.assertTrue({f'{pid}.json' for pid in REQUIRED_POINTERS} <= set(files), files)

    def test_vidchopper_pointer_covers_three_skills_and_replaces_the_cli_skill(self):
        pointer = load(ROOT / 'pointers' / 'vidchopper.json')
        self.assertEqual({s['id'] for s in pointer['skills']}, {'vidchopper', 'vidchopper-mcp', 'vidchopper-cli'})
        self.assertEqual(pointer['replaces'], ['vidchopper-cli'])

    def test_perfect_playlist_pointer_replaces_its_own_id(self):
        self.assertEqual(load(ROOT / 'pointers' / 'perfect-playlist.json')['replaces'], ['perfect-playlist'])

    def test_product_repositories_have_the_right_owner(self):
        owners = {pid: {s['repository'].split('/')[0] for s in load(ROOT / 'pointers' / f'{pid}.json')['skills']}
                  for pid in REQUIRED_POINTERS}
        self.assertEqual(owners['cappy'], {'uppercut-labs'})
        self.assertEqual(owners['agent-native'], {'uppercut-labs'})
        for pid in ('perfect-playlist', 'vidchopper', 'editbay'):
            self.assertEqual(owners[pid], {'devin-thomas'})

    def test_dvn_serves_only_the_five_documented_selectors(self):
        selectors = {}
        for pid in REQUIRED_POINTERS:
            for skill in load(ROOT / 'pointers' / f'{pid}.json')['skills']:
                selectors[skill['id']] = skill['dvnSelector']
        served = {sid for sid, sel in selectors.items() if sel}
        self.assertEqual(served, {'perfect-playlist', 'vidchopper', 'vidchopper-mcp', 'vidchopper-cli', 'cappy'})
        for sid in served:
            self.assertEqual(selectors[sid], f'public/{sid}')

    def test_every_pointer_has_an_install_step_with_a_known_kind_and_a_link(self):
        for path in sorted((ROOT / 'pointers').glob('*.json')):
            pointer = load(path)
            self.assertTrue(pointer['install'], path.name)
            for step in pointer['install']:
                self.assertIn(step['kind'], INSTALL_KINDS, path.name)
                self.assertTrue(step['text'].strip(), path.name)
                self.assertTrue(step['url'].startswith('https://'), path.name)

    def test_pointers_carry_no_version_and_no_skill_files(self):
        for path in sorted((ROOT / 'pointers').rglob('*')):
            self.assertNotEqual(path.name.lower(), 'skill.md')
        for path in sorted((ROOT / 'pointers').glob('*.json')):
            self.assertNotIn('version', load(path), path.name)

    def test_pointer_ids_are_not_catalog_skill_ids_except_retired_ones(self):
        catalog = load(ROOT / 'manifest' / 'catalog.json')
        catalog_ids = {s['id'] for s in catalog['skills']}
        retired_ids = {r['id'] for r in catalog['retired']}
        for path in sorted((ROOT / 'pointers').glob('*.json')):
            pid = load(path)['id']
            self.assertTrue(pid not in catalog_ids or pid in retired_ids, pid)


class SeededFaultTest(ValidatorTestCase):
    """The six faults named by the ticket, then the rest of the rules."""

    def test_clean_copy_passes(self):
        self.assertIn('PASS', self.assertPasses())

    def test_duplicate_pointer_id(self):
        shutil.copy(self.fx.pointer_path('cappy'), self.fx.root / 'pointers' / 'cappy-copy.json')
        self.assertFails('duplicate pointer id "cappy"')

    def test_pointer_id_equal_to_a_catalog_skill_id(self):
        self.fx.edit_pointer('editbay', lambda p: p.update(id='kits'))
        (self.fx.root / 'pointers' / 'editbay.json').rename(self.fx.root / 'pointers' / 'kits.json')
        self.assertFails('pointer id equals catalog skill id "kits"')

    def test_retired_id_in_no_pointer(self):
        self.fx.edit_pointer('vidchopper', lambda p: p.update(replaces=[]))
        self.assertFails('retired id "vidchopper-cli" is in no pointer')

    def test_retired_id_in_two_pointers(self):
        self.fx.edit_pointer('cappy', lambda p: p.update(replaces=['vidchopper-cli']))
        self.assertFails('retired id "vidchopper-cli" is in more than one pointer')

    def test_malformed_dvn_selector(self):
        for bad in ('private/cappy', 'public/', 'public/Cappy', 'cappy', 'public/cappy/extra', ''):
            with self.subTest(selector=bad):
                self.reset()
                self.fx.edit_pointer('cappy', lambda p, bad=bad: p['skills'][0].update(dvnSelector=bad))
                self.assertFails('dvnSelector')

    def test_skill_md_placed_under_pointers(self):
        (self.fx.root / 'pointers' / 'SKILL.md').write_text('---\nname: x\n---\n', encoding='utf-8')
        self.assertFails('SKILL.md must not be placed under pointers/')

    def test_skill_md_in_a_pointer_subfolder_and_with_other_case(self):
        sub = self.fx.root / 'pointers' / 'cappy'
        sub.mkdir()
        (sub / 'skill.md').write_text('x', encoding='utf-8')
        self.assertFails('SKILL.md must not be placed under pointers/')

    def test_other_file_types_under_pointers(self):
        (self.fx.root / 'pointers' / 'notes.txt').write_text('x', encoding='utf-8')
        self.assertFails('unexpected file')


class RuleTest(ValidatorTestCase):
    def test_pointer_id_equal_to_a_retired_id_is_allowed(self):
        self.assertIn('PASS', self.assertPasses())  # perfect-playlist is both a pointer id and a retired id

    def test_retired_id_that_is_still_a_catalog_skill_fails(self):
        def change(c):
            skill = dict(c['skills'][0])
            skill['id'] = 'perfect-playlist'
            skill['relatedSkills'] = []
            skill['prerequisites'] = []
            skill['category'] = 'specialized'
            skill['order'] = 99
            c['skills'].append(skill)
        self.fx.edit_catalog(change)
        self.assertFails('retired id "perfect-playlist" is still a catalog skill')
        self.assertFails('pointer id equals catalog skill id "perfect-playlist"')

    def test_pointer_id_equal_to_a_non_retired_catalog_id_fails_even_with_a_replaces_list(self):
        self.fx.edit_pointer('perfect-playlist', lambda p: p.update(id='surface-sweep'))
        (self.fx.root / 'pointers' / 'perfect-playlist.json').rename(self.fx.root / 'pointers' / 'surface-sweep.json')
        self.assertFails('pointer id equals catalog skill id "surface-sweep"')

    def test_file_name_must_match_pointer_id(self):
        (self.fx.root / 'pointers' / 'cappy.json').rename(self.fx.root / 'pointers' / 'capture.json')
        self.assertFails('file name must be cappy.json')

    def test_pointer_replaces_an_id_that_is_not_retired(self):
        self.fx.edit_pointer('editbay', lambda p: p.update(replaces=['kits']))
        self.assertFails('replaces "kits", which is not on the catalog retired list')

    def test_retired_entry_names_the_wrong_pointer(self):
        def change(c):
            c['retired'][1]['pointer'] = 'cappy'
        self.fx.edit_catalog(change)
        self.assertFails('names pointer "cappy", but "vidchopper" replaces it')

    def test_retired_entry_names_a_missing_pointer(self):
        def change(c):
            c['retired'][1]['pointer'] = 'nothing-here'
        self.fx.edit_catalog(change)
        self.assertFails('names pointer "nothing-here", which does not exist')

    def test_duplicate_retired_id(self):
        self.fx.edit_catalog(lambda c: c['retired'].append(dict(c['retired'][0])))
        self.assertFails('duplicate retired id "perfect-playlist"')

    def test_pointers_folder_missing(self):
        shutil.rmtree(self.fx.root / 'pointers')
        self.assertFails('pointers: folder not found')

    def test_catalog_missing(self):
        self.fx.catalog_path.unlink()
        self.assertFails('manifest/catalog.json: file not found')

    def test_catalog_not_json(self):
        self.fx.catalog_path.write_text('{ nope', encoding='utf-8')
        self.assertFails('not valid JSON')

    def test_duplicate_json_key_is_refused_rather_than_last_one_winning(self):
        path = self.fx.pointer_path('cappy')
        text = path.read_text(encoding='utf-8')
        path.write_text(text.replace('"title": "Cappy",', '"title": "Cappy",\n  "title": "Other",', 1), encoding='utf-8', newline='\n')
        self.assertFails('pointers/cappy.json', 'duplicate key "title"')

    def test_a_value_ending_in_a_newline_does_not_match_an_anchored_pattern(self):
        self.fx.edit_pointer('cappy', lambda p: p['skills'][0].update(dvnSelector='public/cappy\n'))
        self.assertFails('pointers/cappy.json', 'dvnSelector')
        self.reset()
        self.fx.edit_catalog(lambda c: c['skills'][0].update(version='1.0.0\n'))
        self.assertFails('manifest/catalog.json', 'version')

    def test_pointer_missing_required_field(self):
        for field in ('id', 'title', 'summary', 'homepage', 'skills', 'install', 'replaces'):
            with self.subTest(field=field):
                self.reset()
                self.fx.edit_pointer('cappy', lambda p, field=field: p.pop(field))
                self.assertFails(f'missing required field "{field}"' if field != 'id' else 'missing required field "id"')

    def test_pointer_skill_missing_a_required_field(self):
        for field in ('id', 'repository', 'path', 'dvnSelector', 'hostedUrl'):
            with self.subTest(field=field):
                self.reset()
                self.fx.edit_pointer('cappy', lambda p, field=field: p['skills'][0].pop(field))
                self.assertFails(f'missing required field "{field}"')

    def test_null_selector_and_null_hosted_url_are_allowed(self):
        self.fx.edit_pointer('cappy', lambda p: p['skills'][0].update(dvnSelector=None, hostedUrl=None))
        self.assertPasses()

    def test_install_kind_must_be_known(self):
        self.fx.edit_pointer('cappy', lambda p: p['install'][0].update(kind='homebrew'))
        self.assertFails('install[0].kind')

    def test_install_needs_a_step_text_and_an_https_link(self):
        self.fx.edit_pointer('cappy', lambda p: p['install'][0].update(text='', url='http://example.test'))
        self.assertFails('install[0].text', 'install[0].url')

    def test_pointer_needs_at_least_one_install_step_and_one_skill(self):
        self.fx.edit_pointer('cappy', lambda p: p.update(install=[]))
        self.assertFails('install: needs at least 1 items')
        self.fx.edit_pointer('cappy', lambda p: p.update(install=[{'kind': 'npm', 'text': 'x', 'url': 'https://e.test'}], skills=[]))
        self.assertFails('skills: needs at least 1 items')

    def test_pointer_may_not_carry_a_version_or_any_unknown_field(self):
        self.fx.edit_pointer('cappy', lambda p: p.update(version='1.0.0'))
        self.assertFails('unknown field "version"')

    def test_pointer_skill_path_must_be_a_skill_md_entry_point_inside_the_repository(self):
        for bad in ('../SKILL.md', '/SKILL.md', 'skills/cappy', 'skills/cappy/README.md', 'a\\b/SKILL.md', './SKILL.md'):
            with self.subTest(path=bad):
                self.reset()
                self.fx.edit_pointer('cappy', lambda p, bad=bad: p['skills'][0].update(path=bad))
                self.assertFails('path')

    def test_pointer_skill_repository_must_be_owner_slash_name(self):
        self.fx.edit_pointer('cappy', lambda p: p['skills'][0].update(repository='cappy'))
        self.assertFails('repository')

    def test_duplicate_skill_id_inside_one_pointer(self):
        self.fx.edit_pointer('vidchopper', lambda p: p['skills'].append(dict(p['skills'][0])))
        self.assertFails('duplicate skill id "vidchopper" in skills')

    def test_catalog_duplicate_skill_id(self):
        self.fx.edit_catalog(lambda c: c['skills'].append(dict(c['skills'][0], order=99)))
        self.assertFails('duplicate skill id')

    def test_catalog_duplicate_order_in_a_category(self):
        def change(c):
            plan = [s for s in c['skills'] if s['category'] == 'plan']
            plan[1]['order'] = plan[0]['order']
        self.fx.edit_catalog(change)
        self.assertFails('duplicate order')

    def test_catalog_rejects_the_fun_category(self):
        self.fx.edit_catalog(lambda c: c['skills'][0].update(category='fun'))
        self.assertFails('category')

    def test_catalog_categories_are_exactly_plan_build_specialized(self):
        self.fx.edit_catalog(lambda c: c.update(categories=['plan', 'build', 'specialized', 'fun']))
        self.assertFails('categories')

    def test_catalog_rejects_a_version_below_1_0_0(self):
        for bad in ('0.9.0', '0.1.0', '1.0', '1.0.0-rc', 'v1.0.0', ''):
            with self.subTest(version=bad):
                self.reset()
                self.fx.edit_catalog(lambda c, bad=bad: c['skills'][0].update(version=bad))
                self.assertFails('version')

    def test_catalog_rejects_retired_in_below_1_0_0(self):
        self.fx.edit_catalog(lambda c: c['retired'][0].update(retiredIn='0.9.0'))
        self.assertFails('retiredIn')

    def test_catalog_unknown_related_skill_and_self_reference(self):
        self.fx.edit_catalog(lambda c: c['skills'][0].update(relatedSkills=['nonexistent-skill']))
        self.assertFails('unknown related skill "nonexistent-skill"')
        self.fx.edit_catalog(lambda c: c['skills'][0].update(relatedSkills=[c['skills'][0]['id']]))
        self.assertFails('relatedSkills names itself')

    def test_catalog_unknown_prerequisite_skill(self):
        self.fx.edit_catalog(lambda c: c['skills'][0].update(prerequisites=[{'skillId': 'nonexistent-skill'}]))
        self.assertFails('unknown prerequisite skill "nonexistent-skill"')

    def test_catalog_skill_missing_a_required_field(self):
        for field in ('id', 'title', 'summary', 'category', 'order', 'version', 'relatedSkills', 'prerequisites'):
            with self.subTest(field=field):
                self.reset()
                self.fx.edit_catalog(lambda c, field=field: c['skills'][0].pop(field))
                self.assertFails(f'missing required field "{field}"')

    def test_catalog_schema_version_must_be_2(self):
        self.fx.edit_catalog(lambda c: c.update(schemaVersion=1))
        self.assertFails('schemaVersion')

    def test_catalog_skill_may_not_carry_source_pins(self):
        self.fx.edit_catalog(lambda c: c['skills'][0].update(sourceRevision='0' * 40))
        self.assertFails('unknown field "sourceRevision"')

    def test_catalog_requires_the_retired_list(self):
        self.fx.edit_catalog(lambda c: c.pop('retired'))
        self.assertFails('missing required field "retired"')


class SchemaLiteTest(unittest.TestCase):
    def test_every_keyword_in_the_real_schemas_is_supported(self):
        for name in ('catalog.schema.json', 'pointer.schema.json'):
            schema_lite.check_schema_keywords(load(ROOT / 'manifest' / name))

    def test_unsupported_keyword_is_refused_rather_than_ignored(self):
        with self.assertRaises(ValueError):
            schema_lite.check_schema_keywords({'type': 'string', 'format': 'uri'})
        with self.assertRaises(ValueError):
            schema_lite.check_schema_keywords({'properties': {'a': {'anyOf': []}}})

    def test_ref_beside_other_keywords_is_refused(self):
        with self.assertRaises(ValueError):
            schema_lite.check_schema_keywords({'$ref': '#/$defs/a', 'pattern': 'x'})

    def test_forms_of_a_keyword_that_are_not_enforced_are_refused(self):
        for schema in (
            {'type': 'object', 'additionalProperties': {'type': 'integer'}},
            {'type': 'array', 'items': [{'type': 'string'}]},
            {'type': 'number'},
            {'type': 'object', 'required': 'id'},
            {'oneOf': {'type': 'string'}},
            [],
        ):
            with self.subTest(schema=schema):
                with self.assertRaises(ValueError):
                    schema_lite.check_schema_keywords(schema)

    def test_pattern_end_means_end_of_string_and_true_is_not_one(self):
        self.assertTrue(schema_lite.validate('abc\n', {'type': 'string', 'pattern': '^[a-z]+$'}))
        self.assertEqual(schema_lite.validate('abc', {'type': 'string', 'pattern': '^[a-z]+$'}), [])
        self.assertTrue(schema_lite.validate(True, {'enum': [1]}))
        self.assertTrue(schema_lite.validate(True, {'const': 1}))

    def test_basic_validation(self):
        schema = {
            'type': 'object', 'required': ['a'], 'additionalProperties': False,
            'properties': {
                'a': {'type': 'integer', 'minimum': 1},
                'b': {'type': ['string', 'null'], 'pattern': '^x'},
                'c': {'oneOf': [{'type': 'string'}, {'type': 'null'}]},
            },
        }
        self.assertEqual(schema_lite.validate({'a': 1, 'b': None, 'c': 'z'}, schema), [])
        self.assertTrue(schema_lite.validate({'a': 0}, schema))
        self.assertTrue(schema_lite.validate({'a': True}, schema))
        self.assertTrue(schema_lite.validate({'a': 1, 'b': 'y'}, schema))
        self.assertTrue(schema_lite.validate({'a': 1, 'd': 1}, schema))
        self.assertTrue(schema_lite.validate({'a': 1, 'c': 3}, schema))
        self.assertTrue(schema_lite.validate({}, schema))


if __name__ == '__main__':
    unittest.main()
