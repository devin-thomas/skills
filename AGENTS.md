# Working in this skill collection

The product and package name `dvn` and its declaration filename `dvn.json` are
always lowercase. Correct uppercase voice-transcription spellings in copy.

This repository contains reusable agent instructions, not an application. Use [README.md](README.md) to select a skill for the user's actual task. Merely reading this repository does not invoke every skill or authorize its external actions.

- When creating or revising a skill, load and apply `writing-for-agents` from the active host catalog before drafting its instructions, including when Skill Creator is selected. Skill Creator covers packaging and validation; Writing for Agents governs authoring.
- Read only the selected skill's entry point and references relevant to the current branch.
- Preserve each skill's scope and completion contract. Do not run build, deployment, or account setup workflows while merely reviewing these files.
- Preserve the portable Agent Skills subset documented in [host compatibility](docs/host-compatibility.md). Grok Bot repository skills, its separate account library, and Grok Build have distinct discovery routes.
- When installing a requested skill, include its declared required skill dependencies automatically, without a dependency-specific confirmation: `surface-sweep-showcase` needs `surface-sweep`; `execute-task-cycles` needs `execute-task`; `watch-this` needs `watch-this-video`. Resolve installed skills through the active host catalog if they are not adjacent. This does not authorize installing external applications, adding credentials, or changing host permissions.
- Keep public methods separate from personal preferences, machine paths, account identifiers, and credentials. Do not copy local preference files into the public collection.
- Preserve existing public skills. Do not vendor upstream skill bundles just because they are installed locally.
- Keep source attribution and snapshot versions for adapted resources. Starter Pack remains authoritative for curriculum requirements; Quick Build's standalone mode does not certify curriculum completion.
- The catalog is `manifest/catalog.json` (schema 2) plus one file per product in `pointers/`; edit them by hand and run `npm run check`, which validates both against `manifest/catalog.schema.json` and `manifest/pointer.schema.json` and runs their tests. `manifest/skills.json` is the frozen final 1.x catalog: never edit it, and never put a `SKILL.md` under `pointers/`.
- Release with one command, never by hand: `npm run release -- <version>` on a clean release branch, then after merge `npm run release -- <version> --publish` (see `distribution/README.md`). It writes `manifest/catalog.lock.json`, every `dvn.json` hash, the installer bundle, every package-version mention and the release notes; do not edit those by hand. A skill change needs only its files and a higher `version` in `manifest/catalog.json`.
- The checks need Node.js 22 or newer, git, and Python 3.9 or newer with PyYAML: `python3 -m pip install --user -r requirements-dev.txt`. `npm run release` checks for every tool it needs before it starts.
- Before publishing, run `python3 scripts/validate-skills.py`, `python3 -m unittest discover -s tests -p 'test_grill_artifact_contract.py'`, `python3 -m unittest discover -s tests -p 'test_agent_cli_contract.py'`, `python3 -m unittest discover -s tests -p 'test_dvn_declarations.py'`, `python3 -m unittest discover -s tests -p 'test_invocability.py'`, `node --test tests/pwa-helpers.test.mjs`, `node --test tests/invocability.test.mjs`, `node --test tests/blocked-resources.test.mjs`, `npm run check`, and `git diff --check`. Every skill must stay model-invocable: never ship `disable-model-invocation: true`, `user-invocable-only`, `allow_implicit_invocation: false` in `agents/openai.yaml`, or an equivalent; the validator and release gate fail on them. Browser probe changes additionally need real-browser verification; syntax checks are insufficient.

No global instructions, specific model, paid connector, or personal account setup is assumed. Respect the active host's tool restrictions and the user's existing authorization.
