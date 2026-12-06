"""Validate the schema 2 catalog (manifest/catalog.json) and the pointer entries (pointers/).

Offline checks only. The release command separately checks that each pointer's
repository and path exist on the repository's default branch and that each
dvnSelector resolves on the live dvn.

Usage: python3 scripts/validate-catalog.py [repository-root]
Exit status 0 when every check passes, 1 otherwise; each failure is one line on stderr.
"""
from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import schema_lite  # noqa: E402

root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
manifest_dir = root / 'manifest'
pointers_dir = root / 'pointers'

errors = []


def err(message):
    errors.append(message)


def no_duplicate_keys(pairs):
    """json.loads keeps the last of two equal keys; refuse them so no value is silently dropped."""
    seen = set()
    for key, _ in pairs:
        if key in seen:
            raise ValueError(f'duplicate key "{key}"')
        seen.add(key)
    return dict(pairs)


def load_json(path, label):
    try:
        return json.loads(path.read_text(encoding='utf-8'), object_pairs_hook=no_duplicate_keys)
    except FileNotFoundError:
        err(f'{label}: file not found')
    except (ValueError, UnicodeDecodeError) as exc:
        err(f'{label}: not valid JSON: {exc}')
    return None


def load_schema(name):
    schema = load_json(manifest_dir / name, f'manifest/{name}')
    if schema is not None:
        try:
            schema_lite.check_schema_keywords(schema)
        except ValueError as exc:
            err(f'manifest/{name}: {exc}')
            return None
    return schema


catalog_schema = load_schema('catalog.schema.json')
pointer_schema = load_schema('pointer.schema.json')
catalog = load_json(manifest_dir / 'catalog.json', 'manifest/catalog.json')

catalog_ids = set()
retired_by_id = {}

# --- Catalog -----------------------------------------------------------------

if catalog is not None and catalog_schema is not None:
    for problem in schema_lite.validate(catalog, catalog_schema):
        err(f'manifest/catalog.json: {problem}')

    skills = catalog.get('skills') if isinstance(catalog, dict) else None
    skills = skills if isinstance(skills, list) else []
    seen_orders = {}
    for skill in skills:
        if not isinstance(skill, dict):
            continue
        sid = skill.get('id')
        if not isinstance(sid, str):
            continue
        if sid in catalog_ids:
            err(f'manifest/catalog.json: duplicate skill id "{sid}"')
        catalog_ids.add(sid)
        key = (skill.get('category'), skill.get('order'))
        if isinstance(skill.get('order'), int):
            if key in seen_orders:
                err(f'manifest/catalog.json: {sid}: duplicate order {key[1]} in category "{key[0]}" (also {seen_orders[key]})')
            seen_orders[key] = sid
    for skill in skills:
        if not isinstance(skill, dict) or not isinstance(skill.get('id'), str):
            continue
        sid = skill['id']
        for ref in skill.get('relatedSkills', []) if isinstance(skill.get('relatedSkills'), list) else []:
            if ref == sid:
                err(f'manifest/catalog.json: {sid}: relatedSkills names itself')
            elif ref not in catalog_ids:
                err(f'manifest/catalog.json: {sid}: unknown related skill "{ref}"')
        for pre in skill.get('prerequisites', []) if isinstance(skill.get('prerequisites'), list) else []:
            if isinstance(pre, dict) and 'skillId' in pre and pre['skillId'] not in catalog_ids:
                err(f'manifest/catalog.json: {sid}: unknown prerequisite skill "{pre["skillId"]}"')

    retired = catalog.get('retired') if isinstance(catalog, dict) else None
    for item in retired if isinstance(retired, list) else []:
        if not isinstance(item, dict) or not isinstance(item.get('id'), str):
            continue
        if item['id'] in retired_by_id:
            err(f'manifest/catalog.json: duplicate retired id "{item["id"]}"')
        retired_by_id[item['id']] = item

# --- Pointer entries -----------------------------------------------------------

pointers = {}          # id -> (file label, data)
id_files = {}          # id -> [file labels]

if not pointers_dir.is_dir():
    err('pointers: folder not found')
else:
    for path in sorted(pointers_dir.rglob('*')):
        label = path.relative_to(root).as_posix()
        if path.is_dir():
            err(f'{label}: pointers/ holds only <id>.json files, not folders')
            continue
        if path.name.lower() == 'skill.md':
            err(f'{label}: SKILL.md must not be placed under pointers/ (pointer entries copy no skill files)')
            continue
        if path.parent != pointers_dir or path.suffix != '.json':
            err(f'{label}: unexpected file; pointers/ holds only <id>.json files')
            continue
        data = load_json(path, label)
        if data is None:
            continue
        if pointer_schema is not None:
            for problem in schema_lite.validate(data, pointer_schema):
                err(f'{label}: {problem}')
        pid = data.get('id') if isinstance(data, dict) else None
        if not isinstance(pid, str):
            continue
        if path.stem != pid:
            err(f'{label}: file name must be {pid}.json to match the pointer id "{pid}"')
        id_files.setdefault(pid, []).append(label)
        pointers.setdefault(pid, (label, data))
        skill_ids = set()
        for entry in data.get('skills', []) if isinstance(data.get('skills'), list) else []:
            if isinstance(entry, dict) and isinstance(entry.get('id'), str):
                if entry['id'] in skill_ids:
                    err(f'{label}: duplicate skill id "{entry["id"]}" in skills')
                skill_ids.add(entry['id'])

for pid, files in sorted(id_files.items()):
    if len(files) > 1:
        err(f'duplicate pointer id "{pid}" in {", ".join(files)}')

# --- Cross-checks between the catalog and the pointers ----------------------------------

if catalog is not None:
    for pid, (label, data) in sorted(pointers.items()):
        # A retired id is not a catalog skill, so a pointer may carry its name (perfect-playlist);
        # a pointer may never take the id of a skill the catalog still lists.
        if pid in catalog_ids:
            err(f'{label}: pointer id equals catalog skill id "{pid}"; a pointer entry may not reuse a catalog skill id')

    for rid in sorted(retired_by_id):
        if rid in catalog_ids:
            err(f'manifest/catalog.json: retired id "{rid}" is still a catalog skill; a retired id leaves "skills"')

    claims = {}  # retired id -> pointer ids that list it in replaces
    for pid, (label, data) in sorted(pointers.items()):
        replaces = data.get('replaces') if isinstance(data.get('replaces'), list) else []
        for rid in replaces:
            if rid not in retired_by_id:
                err(f'{label}: replaces "{rid}", which is not on the catalog retired list')
            claims.setdefault(rid, []).append(pid)

    for rid, item in sorted(retired_by_id.items()):
        owners = claims.get(rid, [])
        if not owners:
            err(f'manifest/catalog.json: retired id "{rid}" is in no pointer entry\'s replaces')
        elif len(owners) > 1:
            err(f'manifest/catalog.json: retired id "{rid}" is in more than one pointer entry\'s replaces ({", ".join(owners)})')
        else:
            if item.get('pointer') not in pointers:
                err(f'manifest/catalog.json: retired id "{rid}" names pointer "{item.get("pointer")}", which does not exist')
            elif item['pointer'] != owners[0]:
                err(f'manifest/catalog.json: retired id "{rid}" names pointer "{item["pointer"]}", but "{owners[0]}" replaces it')

if errors:
    for message in errors:
        print(message, file=sys.stderr)
    print(f'FAIL: {len(errors)} problem(s) in the catalog and pointer entries', file=sys.stderr)
    sys.exit(1)

print(f'PASS: {len(catalog_ids)} catalog skills, {len(retired_by_id)} retired ids, {len(pointers)} pointer entries validated')
