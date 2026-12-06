# Skill catalog files

The catalog files:

| File | What it is |
| --- | --- |
| [`catalog.json`](catalog.json) | The 2.x catalog (schema 2): the catalog skills with their category, order, summary, relations and version, and the list of retired skills. Hand-edited. Described by [`catalog.schema.json`](catalog.schema.json). |
| `catalog.lock.json` | Written by `npm run release`, never by hand: the released package version and, per catalog skill, its version, source (`repository`, folder `path`, and `commit` for a skill kept in another repository), folder tree id, file blob ids and executable files. The next release is compared with it. |
| [`skills.json`](skills.json) | The final 1.x catalog, frozen. 1.x installers keep reading it. Never edit it. |
| [`skills.json.sha256`](skills.json.sha256) | The recorded SHA-256 of `skills.json`. `tests/test_manifest_freeze.py` fails when the bytes differ. |

Pointer entries are in the [`pointers/`](../pointers/) folder at the repository root, described by [`pointer.schema.json`](pointer.schema.json).

## Catalog (schema 2)

[`catalog.json`](catalog.json) has these top-level fields:

| Field | Type | Description |
| --- | --- | --- |
| `schemaVersion` | integer | Always `2` |
| `categories` | array | `plan`, `build`, `specialized` |
| `skills` | array | One entry per catalog skill, below |
| `retired` | array | Skills that left the catalog, below |

Each skill entry:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Stable skill identity; the skill's folder is `<id>/SKILL.md` and its route slug is the same |
| `title` | string | Display title |
| `summary` | string | Concise catalog summary |
| `category` | string | `plan`, `build` or `specialized` |
| `order` | integer | Unique within the category; ascending order is display order |
| `version` | string | The skill's version, `1.0.0` or higher. This is the only place it is edited |
| `relatedSkills` | array | Ordered ids of related catalog skills |
| `prerequisites` | array | Structured prerequisites: a `skillId`, `platform` or `application`, with a `reason` |

Each retired entry has `id`, `retiredIn` (the package version in which the id left the catalog) and `pointer` (the id of the pointer entry that stands for it). A retired skill stays in `skills` until the release that removes it, so its pointer entry may share its id until then.

The source repository, path, commit and file hashes of each skill are not edited here: the skill is the `<id>/` folder of this repository, and the release command writes the pins to `manifest/catalog.lock.json`.

## Pointer entries

A pointer entry is one file, `pointers/<id>.json`, for a product that ships its own skills. It names the product, lists the skills with where each lives (`repository`, the `SKILL.md` `path`, a `dvnSelector` or `null`, a `hostedUrl` or `null`), gives the product's install steps (`kind` of `pypi`, `npm`, `app-download`, `plugin-marketplace` or `repository`, a one-line `text` and the product page that documents it as `url`), and lists in `replaces` the retired catalog ids it stands for. It copies no skill files and carries no version: the product versions its own skills. The folder holds no `SKILL.md`, so dvn discovery and the installers never read it.

`python3 scripts/validate-catalog.py` (run by `npm run check`) validates both against their schemas and fails when a pointer id equals a catalog skill id (a retired id is the one exception, until its release removes it), two pointers share an id, a retired id is in no pointer's `replaces` or in more than one, a `dvnSelector` is not `public/<id>`, or a `SKILL.md` sits under `pointers/`. The release command separately checks that each pointer's repository and path exist and that each `dvnSelector` resolves on the live dvn.

## The frozen 1.x catalog

The remaining sections describe `skills.json` as it was frozen.

## Format

`skills.json` is the canonical manifest. Each skill entry contains:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Stable unique skill identity |
| `slug` | string | Public route slug |
| `title` | string | Human display title |
| `summary` | string | Concise teaching/catalog summary |
| `category` | string | One of: `plan`, `build`, `specialized`, `fun` |
| `order` | integer | Deterministic ordering within the category |
| `sourceRepo` | string | Canonical public repository (`owner/repo`) |
| `sourcePath` | string | Entry-point path within that repository |
| `sourceVersion` | string or null | Optional friendly version |
| `sourceRevision` | string | Immutable 40-char hex SHA |
| `public` | boolean | Whether the skill is intentionally public |
| `ownedBy` | string | Ownership attribution |
| `relatedSkills` | array | Ordered IDs of related skills |
| `prerequisites` | array | Structured prerequisites |
| `recommendationOnly` | boolean | True for recommendation-only records |

## Source-of-truth rules

- **Source-derived facts** (repo, path, revision, declared name/description) are checked against canonical sources when practical.
- **Editorial decisions** (slug, category, order, teaching summary, related-skill presentation) are explicit and never silently overwritten from source text.
- Skills implemented in this repository have their SKILL.md name validated against the manifest ID.
- External skills (Starter Pack, product-bound) contain references only — no implementation is copied.

## Validation

Run `python scripts/validate-manifest.py` or the standard `python scripts/validate-skills.py` (which invokes manifest validation automatically).

Tests: `python tests/test-manifest.py`

## Categories

1. **Plan** — Skills that establish how work begins and how it will be executed.
2. **Build** — Skills for constructing, executing, and quality-checking implementations.
3. **Specialized** — Skills tied to particular platforms or product domains.
4. **Fun** — Skills whose primary role is enjoyment.
