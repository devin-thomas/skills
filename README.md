# Agent Skills

Practical skills by Devin Thomas for shaping an idea, building a bounded piece of work, checking the result, and making it useful to someone else. Start with an observable outcome, keep decisions and progress in files you own, and introduce tools when the work needs them.

For guided onboarding, start at [Starter Pack](https://starter.uppercut-labs.com). This repository is a toolbox, not a required installation bundle.

## Choose by the job

| User's need | Skill | Output / boundary |
| --- | --- | --- |
| Start, resume or check progress in the Starter Pack course | [starter-pack](starter-pack/SKILL.md) | Learner progress inspected or resumed, and the current phase routed to its focused resources |
| Prepare a computer for the Starter Pack course | [computer-setup](computer-setup/SKILL.md) | Approved capability installs, cross-context command checks, private saving, file transfer and phone-to-harness control |
| Build a small meaningful app | [quick-build](quick-build/SKILL.md) | Compact interview, approved plan, working build and requested delivery |
| Resolve uncertainty in a larger idea | [grill-to-build](grill-to-build/SKILL.md) | GLOSSARY.md terminology, PROJECT.md brief, decisions, specification and tickets; implementation when requested |
| Complete the next scoped task | [execute-task](execute-task/SKILL.md) | One verified task pass from local Markdown, GitHub, or Linear |
| Establish a repeatable project workflow | [task-execution-prompt](task-execution-prompt/SKILL.md) | Repository execution contract and read-only rehearsal |
| Keep every statement of a long request | [request-trace](request-trace/SKILL.md) | The request quoted as numbered rows with a reading, owner, status and evidence, checked against the work before anything is reported finished |
| Take over a failed attempt | [rescue](rescue/SKILL.md) | Recovered intent, a diagnosis of what went wrong, and the finished work with proof for each requirement |
| Run several bounded task passes | [execute-task-cycles](execute-task-cycles/SKILL.md) | Sequential passes with stop conditions; requires execute-task |
| Follow extended work and resume safely | [Long Horizon Dashboard](long-horizon-dashboard/SKILL.md) | Committed status snapshots, checked localhost serving; optional Claude artifacts or private Tailscale access |
| Find and fix visual/interaction defects | [surface-sweep](surface-sweep/SKILL.md) | Corrected app, reviewed browser evidence including pages that break under ad blockers, honest coverage gaps |
| Present a working product | [surface-sweep-showcase](surface-sweep-showcase/SKILL.md) | Corrected app and screenshot-led showcase; requires surface-sweep |
| Check a web flow or keep a browser regression | [browser-verification](browser-verification/SKILL.md) | The flow exercised with the project's own browser tooling, and a durable check added to its test suite |
| Delegate a bounded task or hand off an agent session | [agent-cli](agent-cli/SKILL.md) | Supported vendor CLI workflow with separate execution, output and handoff evidence |
| Preserve plans and verification history | [immutable-reports](immutable-reports/SKILL.md) | Append-only snapshots and a mutable evidence-linked index |
| Finish setup that needs a third-party dashboard's values | [credential-handoff](credential-handoff/SKILL.md) | One human login, then values captured, routed to their destinations and verified without being shown |
| Follow my coding conventions | [style](style/SKILL.md) | Code refactored to the guide (starter.uppercut-labs.com/style), or a report of deviations when you ask for an audit |
| Build or refine account interfaces | [branded-sign-in](branded-sign-in/SKILL.md) | Branded auth methods, account linking across sign-in methods, authorization screens that show the requesting app, original logo geometry and browser acceptance |
| Build branded agent handoffs | [agent-prompt](agent-prompt/SKILL.md) | Short guide-backed prompts, authentic product marks, host styling with optional defaults |
| Make a web UI look and behave finished | [better-ui](better-ui/SKILL.md) | The full run before and after building any web UI: a component foundation, library choices, components built to their behaviour contracts, interface-guideline and polish checks, closed by a gate script |
| Give an interface the Material 3 look | [material-design](material-design/SKILL.md) | Official Material Symbols vendored into the repository, Material 3 shapes and surfaces, icon-only controls that keep their accessible names; web and Android, including TV |
| Make a single-page app readable without JavaScript | [prerender-for-agents](prerender-for-agents/SKILL.md) | Build-time HTML snapshots of every route, sitemap.xml, robots.txt and llms.txt, with before and after reader measurements and regression guards |
| Remove unhelpful UI wording | [no-useless-copy](no-useless-copy/SKILL.md) | Scoped copy improvements with necessary guidance preserved |
| Reuse a shared package before writing new code | [kits](kits/SKILL.md) | A fit, partial or no-kit verdict per need, with the catalog's install line, from the Uppercut Labs kits |
| Get a person's verdicts on finished work | [review-page](review-page/SKILL.md) | Phone-friendly review page for videos, renders, apps and files; answers read back and acted on |
| Make an interactive page for planning or review | [claude-artifact-workflows](claude-artifact-workflows/SKILL.md) | Single-file HTML artifact proven in a real browser; reviewer decisions turned into an execution plan |
| Split work across parallel sub-agents | [subagent-orchestration](subagent-orchestration/SKILL.md) | Bounded workers with model and effort routing, supervised and verified before results are merged |
| Write or audit a Claude Code dynamic workflow script | [claude-workflow-authoring](claude-workflow-authoring/SKILL.md) | A workflow checked against its brief: requirement ledger, phase barriers, evidence registry, artifact checks, bounded repair and an honest final outcome; adds to the built-in `/workflow-authoring` skill |
| Find which Claude API feature replaces hand-written code | [claude-api-features](claude-api-features/SKILL.md) | Feature cards with status, exact enable syntax, models, limits and incompatibilities, from the docs as of 2026-12-06 |
| Cut wasted Claude API usage | [claude-api-usage](claude-api-usage/SKILL.md) | Audit of call sites, a live caching probe and usage summaries; levers chosen from the docs as of 2026-12-06 |
| Build or improve a desktop app | [desktop-app](desktop-app/SKILL.md) | SwiftUI on macOS, a Rust utility on Windows, or an Electron content app over a bundled tool on Windows, macOS and Linux; starters, a 112-rule premium bar and per-system verdicts |
| Analyze a video with evidence | [watch-this-video](watch-this-video/SKILL.md) | Local Whisper transcript, glossary correction, direct visual review and a timestamped evidence report |
| Turn a video into a skill | [watch-this](watch-this/SKILL.md) | A tested, reusable skill built from a video's evidence; requires watch-this-video |
| Make screen footage readable on a phone | [mobile-readability-check](mobile-readability-check/SKILL.md) | Phone-size frames and measured text heights for each screen shot, with recapture requests for the ones that fail |
| Build or repair PWA behavior | [pwa-development](pwa-development/SKILL.md) | Install, offline, update, and recovery behavior with platform evidence |

Quick Build and Grill to Build are alternative starting points, not mandatory consecutive interviews. Use a sweep when an app exists; add a showcase when requested. Repeated execution and specialist tools are optional. See each skill's README where supplied for examples and dependencies.

Skills that belong to a product are kept in that product's repository, not here. [`pointers/`](pointers) has one file for each (Perfect Playlist, VidChopper, Cappy, EditBay and Agent Native) with where its skills live and how to install it; the installer's `list` prints the same names under "Ships with its product".

## Install and invoke

Ask the active skill-capable agent to install the selected skill for its own supported host. Include declared required sibling skills automatically; do not ask the user to identify or approve each dependency. For example:

```text
Install quick-build from https://github.com/devin-thomas/skills for this host.
Install surface-sweep-showcase from https://github.com/devin-thomas/skills for this host, including its required skills.
```

Use the host's supported installation mechanism; for Codex, skill-installer is one available route when installed. Each skill is a directory whose entry point is `SKILL.md`. Keep its references, templates, scripts, and agent metadata together. Required skill dependencies belong to the same installation operation; external applications and service access remain separate prerequisites. Native discovery varies by host: verify it through the host's supported mechanism instead of treating a copied file as proof of activation.

The portable skill content targets **Codex, Claude Code, Grok Build (formerly Cursor), Google Antigravity, and Grok Bot**. Grok Bot can load project skills while working in a repository; its chat-wide private library is a separate account surface. Grok Build's desktop app and `grok` CLI both read `.agents/skills`. See [host compatibility](docs/host-compatibility.md) for researched paths and the native acceptance boundary.

The public npm installer, [`@uppercut-labs/skills`](https://www.npmjs.com/package/@uppercut-labs/skills), uses this repository's catalog ([`manifest/catalog.json`](manifest/catalog.json)), installs required skill dependencies automatically, and bundles every catalog skill. Run `npx @uppercut-labs/skills@2.4.0 list` to browse the collection. Each installer version installs the skills bundled in it, offline; to move to newer skills, run `npx @uppercut-labs/skills@latest update`. See the [CLI guide](packages/skills-cli/README.md) and [release record](docs/skills-package/RELEASE.md).

Agent Prompt's [public guide](https://starter.uppercut-labs.com/skills/agent-prompt) gives the npm installation command.

No skill requires the author's global AGENTS.md, account memory, or private setup. Grill-to-Build now uses Matt Pocock skills v1.3-compatible `GLOSSARY.md`/`GLOSSARY-MAP.md` for terminology and `PROJECT.md` for broader discovery state. This is a [breaking artifact-contract migration](grill-to-build/references/migration-from-context.md) for existing `Context.md` projects. Grill to Build uses [automatic host-native presentation](grill-to-build/references/presentation-and-interaction.md) (rich ChatGPT chat, Claude Artifacts where supported, or text fallback) while preserving an editable Markdown/Mermaid living model by default. [Explicit model preferences](grill-to-build/references/preferences-and-diagrams.md) travel in project or skill files. External services still require the user's own access and authorization.

## Starter Pack relationship

[Quick Build](quick-build/README.md) is a standalone adaptation derived from Starter Pack 0.2.0. For Starter Pack Phase 2 learners, Grill to Build and Quick Build point to the course's Phase 2 planning reference; Starter Pack remains authoritative for phase requirements and graduation. Standalone use does not require the curriculum's computer setup or private progress protocol.

[starter-pack](starter-pack/SKILL.md), the course's progress-aware companion, and [computer-setup](computer-setup/SKILL.md) are maintained here like every other public skill; the Starter Pack site serves the released copies at [/skills/starter-pack/current/](https://starter.uppercut-labs.com/skills/starter-pack/current/SKILL.md) and [/skills/computer-setup/current/](https://starter.uppercut-labs.com/skills/computer-setup/current/SKILL.md). The course repository holds no hand-edited copy.

Upstream engineering skills, including selected Matt Pocock skills, can complement this collection. They are not vendored or required as a full bundle. Additional recommendations belong to the curriculum and should identify their source/version and the job they help with.

## For agents and contributors

Use this table as a routing index, then read the selected entry point and only relevant references. Do not activate every workflow just because this repo is open. [AGENTS.md](AGENTS.md) explains maintenance checks.

Releasing is one command, `npm run release -- <version>`, which writes the lock, `dvn.json` hashes, installer bundle, package-version mentions and release notes. After the merge, the same command with `--publish` creates the GitHub release, and that release's tarball goes to npm from GitHub. See [distribution/README.md](distribution/README.md#release-command). By hand you edit only skill files, `manifest/catalog.json`, `pointers/`, this routing table, NOTICE lines and the release prose.

```sh
python3 -m pip install --user -r requirements-dev.txt   # PyYAML, once
python3 scripts/validate-skills.py
python3 -m unittest discover -s tests -p 'test_grill_artifact_contract.py'
python3 -m unittest discover -s tests -p 'test_dvn_declarations.py'
npm run check
node --test tests/pwa-helpers.test.mjs
node --test tests/invocability.test.mjs
git diff --check
```

The skill validator enforces the portable frontmatter subset used by the supported hosts in addition to local-link and machine-path checks. It also fails any skill hidden from the model (`disable-model-invocation: true`, `user-invocable-only`, `allow_implicit_invocation: false` in `agents/openai.yaml`, or an equivalent); `user-invocable: false` only hides a skill from the slash menu and is allowed. The release gate applies the same rule to every bundled skill. The PWA tests require Node.js 22+ and use temporary local fixtures. They do not prove installability or physical-device behavior. Browser-probe validation needs a permitted real browser. See [validation notes](docs/validation.md) for observed publication checks.

Keep project evidence, credentials, private preferences, local runtimes, and generated artifacts out of this repository. Preserve attribution and source revisions. The approved `@uppercut-labs/skills` bundle is [MIT licensed](packages/skills-cli/LICENSE); see the [source notice](NOTICE.md) for its scope and attribution. This repository as a whole has no blanket license.
