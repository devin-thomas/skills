# Skills package releases

Each release below is accepted by the local [release gate](../../distribution/README.md#release-gate) unless its entry says otherwise. Earlier entries record the checks that were run at the time. From 2.0.0 on, `npm run release` writes each section: its list of added, changed and retired skills comes from `manifest/catalog.lock.json`, and the marked place at its top holds the prose (`--notes FILE`, or written in the release pull request).

<!-- releases start below; `npm run release` adds each section here -->

## 2.4.3

<!-- prose for 2.4.3: what this release means for users -->
Surface Sweep 1.4.0 saves review screenshots as JPEG at quality 90, which took about a third of the time of PNG on a real homepage. Pixel comparisons, exact-color crops and captures meant for a showcase stay PNG. A capture taller than JPEG allows, 65,535 pixels, falls back to PNG.
<!-- end of prose for 2.4.3 -->

Generated from `manifest/catalog.lock.json` against v2.4.2:

- Skills added: none
- Skills changed: `surface-sweep` 1.3.0 to 1.4.0
- Skills retired: none
- Unchanged: 34 skills keep their version

## 2.4.2

<!-- prose for 2.4.2: what this release means for users -->
Starter Pack 1.2.3 points Level 4 of the course at Agent Native 1.5.0.
<!-- end of prose for 2.4.2 -->

Generated from `manifest/catalog.lock.json` against v2.4.1:

- Skills added: none
- Skills changed: `starter-pack` 1.2.2 to 1.2.3
- Skills retired: none
- Unchanged: 34 skills keep their version

## 2.4.1

<!-- prose for 2.4.1: what this release means for users -->
The installer has no runtime dependencies any more: the parts of Agent Native it uses ship inside it, at version 1.5.0. No skill changes in this version.
<!-- end of prose for 2.4.1 -->

Generated from `manifest/catalog.lock.json` against v2.4.0:

- Skills added: none
- Skills changed: none
- Skills retired: none
- Unchanged: 35 skills keep their version

## 2.4.0

<!-- prose for 2.4.0: what this release means for users -->
- **Style 1.3.0** runs `uppercut-style-check`, which decides 213 of the 384 style-guide rules in full or in part, and leaves an agent to review only the rest.
- **Desktop app 1.0.3** covers resizable side panes, wheel input, drag handles and named buttons.
- Releases upload to npm from GitHub through trusted publishing.
<!-- end of prose for 2.4.0 -->

Generated from `manifest/catalog.lock.json` against v2.3.2:

- Skills added: none
- Skills changed: `style` 1.2.2 to 1.3.0, `desktop-app` 1.0.2 to 1.0.3
- Skills retired: none
- Unchanged: 33 skills keep their version

## 2.3.3

<!-- prose for 2.3.3: what this release means for users -->
Releases now upload to npm from GitHub through trusted publishing. The npm tarball is still built and checked before the release is made, and npm receives the same file that the GitHub release carries. No skill changes in this version.
<!-- end of prose for 2.3.3 -->

Generated from `manifest/catalog.lock.json` against v2.3.2:

- Skills added: none
- Skills changed: none
- Skills retired: none
- Unchanged: 35 skills keep their version

## 2.3.2

<!-- prose for 2.3.2: what this release means for users -->
Style 1.2.2 points the C stage at Uppercut C 2.0.0, which replaces the 1.0.0 that put a function's brace on its own line. Every brace, a function's included, now opens on the same line (C031), and the guide's examples follow. The guide no longer carries an approval line or internal references in its header and text, matching the engine's own copy.
<!-- end of prose for 2.3.2 -->

Generated from `manifest/catalog.lock.json` against v2.3.1:

- Skills added: none
- Skills changed: `style` 1.2.1 to 1.2.2
- Skills retired: none
- Unchanged: 34 skills keep their version

## 2.3.1

<!-- prose for 2.3.1: what this release means for users -->
Style 1.2.1 points the C++ stage at Uppercut C++ 2.0.0, which replaces the 1.0.0 that 2.2.0 shipped before its rules were decided. Functions open their brace on the same line, exceptions and RTTI are off in all first-party C++, and one size rule decides what may cross a call by value: it must fit in the smallest pointer of every target that builds the file. Namespaces are PascalCase, a type used by one file lives in a namespace named for the file, and called-now callbacks are template parameters. Every example compiles with GCC, Clang and the PS2 EE compiler.
<!-- end of prose for 2.3.1 -->

Generated from `manifest/catalog.lock.json` against v2.3.0:

- Skills added: none
- Skills changed: `style` 1.2.0 to 1.2.1
- Skills retired: none
- Unchanged: 34 skills keep their version

## 2.3.0

<!-- prose for 2.3.0: what this release means for users -->
Grill to Build 1.4.0 numbers every question and lets every question be answered outside its options.

Each discovery question carries a permanent number written into its own text, such as "Question 6", in chat, an Artifact, a review page or a form. The number comes from the running total in `PROJECT.md`, is never renumbered or reused, and is never left to a list or form that numbers its own items. `PROJECT.md` records each round's question numbers and the running total, and answers and decision records cite them. A comment box is a comment, not a numbered question.

Every question now lets the user answer in their own words and add a comment. A comment can override the selected option and is read before acting on it. Information such as a recommendation or a summary is shown as information, not forced into approve-or-reject verdicts.

Starter Pack 1.2.2 and Computer Setup 1.2.2 declare the same version in their SKILL.md frontmatter as in the catalog, so the course site can take the release.

Review Page 1.1.0 documents the review page kit's 1.2.0 fields. Authors set a question's `number` by hand from the project's running total, keep the Something else choice and the question comment on, mark information-only items with `verdict: false` so they carry no Approve or Needs changes, and read `comments` and `other` before acting on a selected option.
<!-- end of prose for 2.3.0 -->

Generated from `manifest/catalog.lock.json` against v2.2.0:

- Skills added: none
- Skills changed: `starter-pack` 1.2.1 to 1.2.2, `computer-setup` 1.2.1 to 1.2.2, `grill-to-build` 1.3.0 to 1.4.0, `review-page` 1.0.1 to 1.1.0
- Skills retired: none
- Unchanged: 31 skills keep their version

## 2.2.0

<!-- prose for 2.2.0: what this release means for users -->
Style 1.2.0 adds the C and C++ guides, so it now covers eleven languages and frameworks. C is Uppercut Engine's approved C23 guide, C001–C039. C++ has 52 rules, CPP001–CPP052, that start from the C rules. The `cpp` stage also loads C.

Style now refactors an existing codebase to the guide by default and runs the project's checks. Ask for an audit to get a report without edits.

Starter Pack 1.2.1 and Computer Setup 1.2.1 pin the current learner progress schema, which now records the companion app.
<!-- end of prose for 2.2.0 -->

Generated from `manifest/catalog.lock.json` against v2.1.0:

- Skills added: none
- Skills changed: `starter-pack` 1.2.0 to 1.2.1, `computer-setup` 1.2.0 to 1.2.1, `style` 1.1.2 to 1.2.0, `review-page` 1.0.0 to 1.0.1
- Skills retired: none
- Unchanged: 31 skills keep their version

## 2.1.0

<!-- prose for 2.1.0: what this release means for users -->
Skills for Starter Pack 2.1.

- starter-pack 1.2.0 leads the learner into Phase 3 after Phase 2, because Phase 3 is part of the course. It asks for the most useful agent interface for the chosen level, starts Level 1 with Prerender for Agents, names the guided /phase-2 and /phase-3 pages, and teaches Tailscale (Internal) hosting for a private Phase 2 project.
- computer-setup 1.2.0 drops the Cloudflare Access route. The Workbench reaches a phone only over Tailscale Serve, and the same tailnet can serve a private Phase 2 project.
- no-useless-copy 1.2.0 adds a rule: do not reassure people about a harm they had no reason to expect.
- style 1.1.2, better-ui 1.1.1 and desktop-app 1.0.2 use United States spelling in their prose.
<!-- end of prose for 2.1.0 -->

Generated from `manifest/catalog.lock.json` against v2.0.0:

- Skills added: none
- Skills changed: `starter-pack` 1.1.3 to 1.2.0, `computer-setup` 1.1.3 to 1.2.0, `no-useless-copy` 1.1.0 to 1.2.0, `style` 1.1.1 to 1.1.2, `branded-sign-in` 1.2.0 to 1.3.1, `better-ui` 1.1.0 to 1.1.1, `desktop-app` 1.0.1 to 1.0.2
- Skills retired: none
- Unchanged: 28 skills keep their version

## 2.0.0

<!-- prose for 2.0.0: what this release means for users -->
2.0.0 moves two skills out of the catalog into the products they belong to, removes the `--latest` option, and adds eight skills. `update` does the rest for an existing install.

### Skills that left, and where they went

`perfect-playlist` and `vidchopper-cli` are no longer in the catalog or in the package. Each lives only in its product's own repository and installs with the product:

- Perfect Playlist: `python -m pip install perfect-playlist`. The skill is the `SKILL.md` at the root of `devin-thomas/perfect-playlist`.
- VidChopper: download the latest release for Windows 10/11 x64 or Apple silicon macOS. The app includes three skills (`vidchopper`, `vidchopper-mcp` and `vidchopper-cli`).

The catalog now also lists the products that ship their own skills: Perfect Playlist, VidChopper, Cappy, EditBay and Agent Native. `list` prints them after the skills under "Ships with its product", with each product's install step. They are never installed by this package.

### If you used a retired skill

- `update` removes an installed copy of either skill when its files are unchanged, and prints `Removed <id>` with the product's install step. A copy you edited stays where it is, is no longer managed or updated, and prints `Kept <id>` with the same step. The rest of the install updates as usual and the command exits 0. `doctor` lists an installed retired skill as a warning, not a problem.
- `add perfect-playlist` or `add vidchopper-cli` installs nothing, prints where the skill went and exits 2. `show` prints the same line and exits 0.
- To keep using a skill, install its product as above. If you want its text from before this release, `npx @uppercut-labs/skills@1.7.0 add <id>` still installs the 1.7.0 copy.

### `--latest` is removed

Each installer version now carries its own catalog and skills, so `npx @uppercut-labs/skills@latest update` is how an install gets the newest skills. `--latest` and `--channel github` exit with status 2 and print `--latest was removed in 2.0.0. Each installer version carries its own pinned catalog; run npx @uppercut-labs/skills@latest update to get the newest skills.` An install made through the GitHub channel is read as bundled and rewritten by the next `update`.

Installers older than 2.0.0 that still run with `--latest` read a skill's text from the `main` branch of `devin-thomas/skills`, not from their own package, and that branch no longer holds `perfect-playlist`. With a 1.x installer, `add` or `show` of `perfect-playlist` with `--latest`, and `update` of an install that holds a GitHub-channel copy of it, now stop with `Pinned source is missing perfect-playlist/SKILL.md`. `list --latest` still works. The same would apply to `vidchopper-cli` if VidChopper's repository stopped carrying that skill; today it still does, and a 1.x `--latest` read gets its current text rather than version 1.2.0. Installs without `--latest` are not affected. Upgrade to 2.0.0, or install the skill from its product.

### New in the installer

- `uppercut-skills --version` prints the installer version.
- `update` and `remove` delete the empty folders a removed skill leaves behind. A folder that still holds a file of yours stays.
- The local MCP server's `catalog.list` returns the product entries after the skills, as `list` does on the command line, and marks each entry `skill` or `pointer`.

### Added and changed skills

- Added: `request-trace`, `browser-verification`, `rescue` and `credential-handoff` (graduated from the beta branch); `claude-api-features` and `claude-api-usage` (what the Claude API and Managed Agents offer, and how to cut wasted usage, checked against the live Claude docs on 2026-12-06); `claude-workflow-authoring`; and `mobile-readability-check`.
- `starter-pack` and `computer-setup` 1.1.3 now live in this repository and carry the text the Starter Pack site serves. `grill-to-build` 1.3.0 makes its prerequisite scout stop re-asking things already decided. `style` 1.1.1 follows the Starter Pack course files. `desktop-app` 1.0.1 moves its starter to the 1.0.0 releases of the Uppercut Labs packages it uses.
- Retired skills and the new skills are listed from `manifest/catalog.lock.json` below.
<!-- end of prose for 2.0.0 -->

Generated from `manifest/catalog.lock.json` against v1.7.0:

- Skills added: `request-trace` 1.0.0, `browser-verification` 1.0.0, `rescue` 1.0.0, `credential-handoff` 1.0.0, `claude-api-features` 1.0.0, `claude-api-usage` 1.0.0, `mobile-readability-check` 1.0.0, `claude-workflow-authoring` 1.0.0
- Skills changed: `starter-pack` 1.1.1 to 1.1.3, `computer-setup` 1.1.1 to 1.1.3, `grill-to-build` 1.2.0 to 1.3.0, `style` 1.1.0 to 1.1.1, `desktop-app` 1.0.0 to 1.0.1
- Skills retired: `vidchopper-cli` (last 1.2.0; ships with its product, see pointer `vidchopper`), `perfect-playlist` (last 1.1.0; ships with its product, see pointer `perfect-playlist`)
- Unchanged: 22 skills keep their version

## 1.7.0 Grill to Build scouts prerequisites after tickets

`grill-to-build` (1.2.0) adds a prerequisite scout once the tickets exist and before any starts. It reads every ticket in build order, probes read-only for what each needs from outside the repository, and separates what the agent can supply from human actions only the user can take (sign-ins, access grants, keys, payments, terms, DNS, approvals, device checks). It writes `PREREQUISITES.md`, gives every ticket a `## Human actions` section, and ends with a handoff naming where the tickets are and which tickets will need the user. During the build, open actions are raised before their ticket starts, the scout reruns when tickets change, and anything still open is repeated at the end. Repinned to `995f716`.

`vidchopper-cli` stays at `428963b` under a recorded freeze: VidChopper 1.4.0 splits it into three skills that join the collection together later.

Published to [npm as 1.7.0](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.7.0), with `latest` pointing to 1.7.0, from the gate-accepted tarball of `6408ab7` (27 of 27 checks, on macOS with Node 24.22.3 and npm 11.19.1). The registry and [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.7.0) archives are byte-identical to it: 1304554 bytes, 74 files, SHA-256 `8ca97953dcaa1e604dba830877be0a0f77b9cc7f79efde8caec6e5f9fd8eb8d4` (release gate `--compare` against both). A clean `npx @uppercut-labs/skills@1.7.0 add grill-to-build --host codex` installs `references/prerequisite-scout.md` and the stage 6 entry point. The `starterpack` Claude Code plugin ships the same Grill to Build in 1.7.0, pinned to `995f716`.

## 1.6.0 better-ui runs in full and closes with a gate

`better-ui` (1.1.0) now treats naming the skill as a request for the full run: library selection, components built to their contracts, the interface guidelines and the polish review, in order. Before any screen is written it starts a run record, sets a bar of named finished products and installs a component foundation; a plain HTML page gets a Vite, React, Tailwind and shadcn scaffold. The new `better_ui_gate.py` stays red until the record holds that evidence and `ui_library_audit.py`, which now reports a page with no foundation as an install finding and exits 1 on open findings, is clean. `better-ui` is pinned to `fab09f9`. The other snapshots keep their pins.

Published to [npm as 1.6.0](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.6.0), with `latest` pointing to 1.6.0, from the gate-accepted tarball of `b75596c` (27 of 27 checks, on macOS with Node 24.22.3 and npm 11.19.1). The registry and [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.6.0) archives are byte-identical to it: 1298887 bytes, 74 files, SHA-256 `e858dd9a5ec995486be415542aad4a86bd08ed783a8b494eefe0c3bc50927376` (release gate `--compare` against both). A clean `npx @uppercut-labs/skills@1.6.0 list` lists `better-ui`. The `starterpack` Claude Code plugin 1.6.0 bundles this release.

## 1.5.0 Grok Build host, Grok Build skill references

Cursor is now Grok Build, so the installer adds a `grok-build` host. It writes `.agents/skills` in a project or `~/.agents/skills` for the user, the roots both the Grok Build desktop app and its `grok` CLI read. The `cursor` and `grokcli` hosts still work so installs made with them can update or be removed, but they are no longer offered when choosing a host. `agent-cli` (1.2.0) replaces its Cursor reference with a Grok Build reference built from a live run of `grok` 2.0.9 on December 4, 2026; it checks the result envelope rather than the exit code, because a headless write blocked for approval exits 0. `agent-prompt` (1.1.1) and `subagent-orchestration` (1.0.1) use the Grok Build name and the `grok-build` ID; subagent-orchestration still accepts the old `cursor` and `grok-cli` config keys. `surface-sweep` (1.3.0) adds the blocked-resource pass. These four are pinned to `bd74162`. Starter Pack and Computer Setup move to `devin-thomas/starter-pack` `7c602ca` (1.1.1, Grok Build copy). The other snapshots keep their pins.

Published to [npm as 1.5.0](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.5.0) and attached to the [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.5.0) from `99d94e1`.

## 1.4.0 material-design and prerender-for-agents, kits and better-ui refreshed

Adds two skills that graduated to public on `main`; the bundle has twenty-nine skills. `material-design` gives web and Android interfaces the Material 3 look with official Material Symbols vendored into the repository. `prerender-for-agents` prerenders a client-rendered site at build time so readers without JavaScript get its content, with a sitemap, robots.txt, llms.txt and regression guards. `kits` now checks the kit repositories' `packages/` folders before calling a catalog miss "no kit". `better-ui`'s component check no longer reads shadcn/ui's invalid-state classes (`aria-invalid:border-destructive` and the like) as a destructive action. `material-design` and `prerender-for-agents` are pinned to `4ee766c`, `kits` and `better-ui` to `a0ee8c2`. The other snapshots keep their pins.

Published to [npm as 1.4.0](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.4.0) and attached to the [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.4.0).

## 1.3.0 seven graduated skills, authorization screens in branded-sign-in

Adds seven skills that graduated to public on `main`; the bundle has twenty-seven skills. `review-page` puts finished work on a phone-friendly review page and reads the verdicts back. `desktop-app` builds or improves a desktop app, with its starters and its `release` and `data-architecture` references. `watch-this-video` analyzes a video through local transcription and visual review, and `watch-this` turns a video into a reusable skill; installing `watch-this` also installs `watch-this-video`. `better-ui` makes generic web UI look and behave like a finished product. `claude-artifact-workflows` builds a single-file interactive page, proves it in a browser and turns a reviewer's decisions into work. `subagent-orchestration` plans and supervises bounded parallel sub-agents. `branded-sign-in` moves to `d7b79ed` (1.2.0), which adds authorization screens. `review-page` is pinned to `bbac0b8`, where its tree matches `main`. The other `devin-thomas/skills` snapshots keep `5c691dd`, Starter Pack and Computer Setup keep `devin-thomas/starter-pack` `eafca0f`, and `vidchopper-cli` keeps `428963b`.

Published to [npm as 1.3.0](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.3.0), with `latest` pointing to 1.3.0, from the gate-accepted tarball of `466a808` (npm publish time `2026-12-01T21:12:23Z`). The registry and [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.3.0) archives are byte-identical to it: SHA-256 `81ee04017f69e6dac83e135aae5401b273fc7c0de9c261eabf95197aaa3b3d98` (release gate `--compare` against both). A clean `npx @uppercut-labs/skills@1.3.0 list` lists all twenty-seven skills, including `desktop-app` and `better-ui`.

## 1.2.0 the kits skill, snapshots repinned to published commits

Adds `kits`, which checks the Uppercut Labs kits catalog for a released package before an agent writes new code; the bundle has twenty skills. The `devin-thomas/skills` history was rewritten after 1.1.0, so its recorded pins no longer existed on GitHub and the compiler could not read them. Every `devin-thomas/skills` snapshot is repinned to published commit `5c691dd`, where each skill tree is identical to the tree at its old pin; no skill content changes. Starter Pack and Computer Setup keep `devin-thomas/starter-pack` `eafca0f`, and `vidchopper-cli` keeps `428963b`.

Published to [npm as 1.2.0](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.2.0), with `latest` pointing to 1.2.0, from the gate-accepted tarball of `712274c` (27 of 27 checks). The registry and [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.2.0) archives are byte-identical to it: SHA-256 `79193c29d4fc8bb88be006760657b37bae006f76449f7795bb22bdb2ffd04643` (release gate `--compare` against both). A clean `npx @uppercut-labs/skills@1.2.0 list` lists `kits`, and `add kits --host claude` installs it.

## 1.1.0 every skill at 1.1.0, programmatic harness retired

Every owned skill and the installer move to 1.1.0. The catalog format version stays 1.0.0, because that is the format installers read. The programmatic harness skill is retired; `agent-cli` already covers driving Codex and other agent CLIs, so the bundle has nineteen skills. Quick Build drops its harness sentence and moves to `7d121b9`. Starter Pack and Computer Setup move to `devin-thomas/starter-pack` `eafca0f` (Starter Pack 1.1.0). The other snapshots keep their pins.

Published to [npm as 1.1.0](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.1.0), with `latest` pointing to 1.1.0, from the gate-accepted tarball of `8c1f0c4` (27 of 27 checks). The registry and [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.1.0) archives are byte-identical to it: SHA-256 `77e84a4aadc6ee5ddf22c8159f63d3502b94784904fd45ec91b3c16c5d408738` (release gate `--compare` against npm, and a direct hash of the GitHub download). A clean `npx @uppercut-labs/skills@1.1.0 list` installs and lists all nineteen skills.

## 1.0.4 installer dependency and refreshed Starter Pack snapshots

npm no longer serves `@uppercut-labs/agent-native` 0.1.0: the package was recreated on November 10, 2026 with only `0.0.0-stage` and `1.1.0`. The published 1.0.3 already depended on 1.1.0, but the repository source still pinned 0.1.0, so `npm ci` from source failed with a 404 and the release gate could not run. 1.0.4 brings the source in line with 1.1.0. The installer compiles against it unchanged and passes all 50 package tests and the packed CLI and MCP consumer smoke.

Published to [npm as 1.0.4](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.0.4), with `latest` pointing to 1.0.4, from the gate-accepted tarball of `1b9bc2b`. The registry and [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.0.4) archives are byte-identical to it: SHA-256 `dee2d90bb1811ff6f565942e9f46bb7ae42c449d649c28b71aa9bf1eb85dae9d` (release gate `--compare` against both). A clean `npx @uppercut-labs/skills@1.0.4 list` installs and lists the catalog.

Snapshots: Grill to Build and Quick Build move from `2f245b5` to `f078c00`, the revision Starter Pack serves and bundles (it adds the course planning pointer). Starter Pack and Computer Setup move to `devin-thomas/starter-pack` `c1576a8` (companion 0.2.22, Computer Setup 0.2.7). The other snapshots keep their pins.

## 1.0.2 public Agent Prompt

Adds the portable `agent-prompt` skill, its implementation references and optional scoped light/dark defaults. The bundle contains twenty skills; existing snapshots retain their source pins. The public skill has no private dependencies.

Published to [npm as 1.0.2](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.0.2), with `latest` pointing to 1.0.2. The registry archive is byte-identical to the tested [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.0.2): SHA-256 `6229cdc8a9b172b356d873c92554fc277d9ecae43d4a0352811478d2c517bca3`. Older installers do not permit the new root in the expanded `--latest` catalog; use 1.0.2 for that channel.

Validation: twenty-entry catalog and 27 manifest checks, six artifact-contract tests, four PWA-helper tests, fifty installer tests and packed consumer verification.

## 1.0.1 complete public skill refresh

All sixteen public-repository skill snapshots are pinned to source commit `2f245b58d25cf0da5aeb61f137e8909ef7a10891`, including the new portable `agent-cli` and `immutable-reports` additions. Together with the three retained external snapshots, the package contains nineteen skills. The public style skill references all nine finalized guides. The execution skills default to automatic repair and asynchronous human questions while independent ready work continues; an unspecified backlog run follows its authorized scope endpoint.

Published to [npm](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.0.1), with `latest` pointing to 1.0.1. Registry publication timestamp: `2026-10-24T01:25:21.886Z`. The [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.0.1) tags release source `3e2c4846e798a94110b6d57fde51b83fca7af241` and includes the exact tested archive and SHA-256 sidecar.

The tested, GitHub-downloaded and registry-downloaded archives are byte-identical: 283820 bytes, 74 files, SHA-256 `06cc15e3d2171cb614941066afe5c998ac9ce1cc45b1006a3c8db9bea58e098c`. Registry integrity is `sha512-rP+Wv4m0bPBsoVdEhXxQGq8Z6xBXSeAKhcSXamPVYO0PjgOWy3zD0bv7QK22aZgTCP46SlkHYSGsPSfwAd1tcQ==`.

Validation passed: 16 source entry points; the 19-entry catalog and 27 manifest checks; 6 artifact-contract tests; 4 PWA-helper tests; TypeScript checks and 50 package tests; packed consumer CLI/MCP checks. A fresh npm-registry consumer installed all 19 skills, passed doctor/update/remove, and matched all 107 public source files against their pinned Git bytes. Both legacy and current read-only MCP protocols and the loopback launcher passed from the registry installation. Node 26.10.0/npm 11.19.1 built the release. No new native-host acceptance is claimed.

## 1.0.0 stable public release

This release promotes the existing installer,
CLI, read-only MCP catalog and reviewed bundled skill snapshots to 1.0.0.
The repository and CLI guides now describe the published installer and show
pinned 1.0.0 commands. Bundled source revisions and runtime behavior are unchanged.

Published to npm as [`@uppercut-labs/skills@1.0.0`](https://www.npmjs.com/package/@uppercut-labs/skills/v/1.0.0),
with `latest` pointing to 1.0.0. npm accepted the upload at
2026-10-21T02:58:37.711Z; its publish-time processing completed with registry
publication timestamp 2026-10-21T03:02:46.460Z. Fresh registry consumer verification
finished at 2026-10-21T03:04:55.554Z. The matching
[GitHub release](https://github.com/devin-thomas/skills/releases/tag/v1.0.0) is tagged
at source commit `3bac53a9b330acd4e09f1884a4b8d32c90c7aae0` and includes the exact
archive plus its adjacent SHA-256 checksum.

Both GitHub- and registry-downloaded archives match the retained tested archive
byte-for-byte: 226181 bytes, 74 files, SHA-256
`479573713445487a57c9a7c1df2f98189492cd0206cbab62d60b3486aca59443`.
Registry integrity is
`sha512-Oib6/hf8YYpyUrCOF2aU55A2lvOiD2yaG+Y6zgKD70Zm+6ZYHJLUbb+3955mz0ZYHVjXo0K1OQAbAS8MxFltQA==`.

Validation passed: 14 skill entry points and the 17-entry catalog, 6 artifact
contract tests, 4 PWA helper tests, 50 package tests, TypeScript checks, and
packed consumer verification. A fresh consumer installed exact npm version
1.0.0, listed all 17 skills, installed `execute-task-cycles` with `execute-task`,
passed doctor/update/remove, and exercised legacy and current read-only MCP
protocols plus the CLI loopback launcher. Node 26.10.0/npm 11.19.1 built the
archive. This release adds no new native-host acceptance claim.

Historical 0.1.2 was distributed through GitHub only; npm previously served 0.1.1.

## 0.1.2 autonomous task recovery

Released from tag `v0.1.2` at `d86ef8b4951d8a9b97760f159ba1a33889256f62`,
with the three updated execution skill snapshots pinned to
`2a5aea5ceb22a76a6635d24a089dfe13394a82f7`. `execute-task-cycles` counts completed
tasks, keeping diagnosis, retries and recovery inside the current task.
`execute-task` and the task-prompt authoring skill/template preserve current user
intent and existing authorization without manufacturing confirmation checkpoints.
Required checks and genuine access, decision and protected-data boundaries remain.

The exact GitHub-downloaded 74-file archive is 226157 bytes with SHA-256
`277412f79c443df1463d313a9ddbe9b45d6d4e8039eaf93a01e37e624ba45489`.
Its adjacent `.sha256` verified. A fresh consumer installed the cycle skill,
its execute-task dependency and task-execution-prompt from that downloaded
archive; every tracked resource matched the reviewed source commit byte-for-byte.
The bundle now includes all 17 catalog skills; the installer's source allowlist
also recognizes the already-approved `branded-sign-in` catalog entry.

Local checks passed: three Skill Creator validations, the 17-entry catalog/source
validator, 27 manifest checks, 6 artifact-contract checks, 4 PWA helper checks,
50 package tests, packed CLI/MCP consumer verification and diff checks. An
independent instruction review exercised dependency/test repair, an unavailable
external permission, scoped continuation, prompt revision and tracker timeout.
GitHub Actions was manually disabled before this change and remains in that
configured state; no CI run is claimed. Node 26.9.0/npm 11.19.1 built the artifact.

The authorized npm publish of the retained archive returned `ENEEDAUTH`; no npm
0.1.2 publication is claimed. The GitHub release archive/checksum and current
GitHub source channel deliver these changes now. A later npm publication should
use this verified archive and verify registry bytes rather than rebuilding it.

## 0.1.1 registry and GitHub distribution

Released from source tag `v0.1.1` at `f5d64828ebb915c10b6797199fea4ce5d2e6f84e`.
The registry-downloaded 74-file archive matches the reviewed GitHub archive exactly:
SHA-256 `ab9afb090c9ad7081489774e1f2f92e6c3fbb715f21dff050dfff1175123c9f9`,
217214 bytes. The official compiler pins all six `programmatic-harness` resources
to source commit `50ce5dce91c49fcf896aa887e11b4c3a529e40e5`.

A fresh public registry consumer ran the pinned CLI to install `programmatic-harness`
for Codex. Project package.json stayed byte-identical and no project runtime
node_modules were created. Actual Codex discovery found the enabled repo skill
with zero errors. Adapter installation and inference remain separate opt-ins.
The existing installer Agent Native 0.1.0 dependency is unchanged.

The [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v0.1.1)
archive and adjacent SHA-256 file remain a fallback. Verify the sidecar before
invoking the archive with `npm exec --package=./uppercut-labs-skills-0.1.1.tgz --
uppercut-skills ...`. Initial unauthenticated attempts failed; subsequent
authenticated publication succeeded and registry availability was verified.

## Historical 0.1.0 release

Released from source tag `v0.1.0` at `c5f4358bfff6c9d97995e19915b15baeea2f2b17`.
The reviewed and registry-downloaded 74-file archive has SHA-256
`a86386d38125e978a6b835f184f3a7ed8097e3ac24dd0d5b02f2eb1cd9b48055`.
The [GitHub release](https://github.com/devin-thomas/skills/releases/tag/v0.1.0)
includes that archive and `SHA256SUMS`; npm `latest` pointed to `0.1.0` at that release.

## Native acceptance

Grok Bot installed `0.1.0-rc.2` globally and invoked `starter-pack` from its
account library, leaving a conflicting `grill-to-build` folder unmanaged. The
other advertised hosts were tested without recorded versions or results, so
release notes and support answers should not claim more than that.

## Historical 0.1.0 candidate gate

1. Confirm the selected collection license and the rights notices for every
   bundled skill. Keep the Starter Pack grant scoped to the bundled skills; its
   upstream repository has its own rights notice.
2. Record acceptance of the remaining advertised hosts separately from the
   Grok Bot account-library invocation.
3. Confirm the candidate commit is on `main`, the tree is clean, and the
   `Skills CLI` checks passed on that commit.
4. In a clean checkout of that commit, run `npm ci`, the repository validators,
   `npm test`, and `npm run smoke` from `packages/skills-cli` as applicable.
   Review the actual `npm pack --json` file list, package metadata, license,
   notices, and the packed consumer result. Retain the exact `.tgz`, its SHA-256,
   source commit, and Node/npm versions outside the repository.

## Historical 0.1.0 publish sequence

1. Check that `@uppercut-labs/skills@0.1.0` is absent from npmjs.com. A network
   or authentication failure is not proof that a version is available.
2. Publish the retained tarball to the public npm registry with the authorized
   `uppercut-labs` account. Do not rebuild a different archive for publication.
3. Verify `npm view @uppercut-labs/skills@0.1.0` and install that exact version
   in a new consumer. Compare its registry integrity and packed file list with
   the candidate, then run `list`, an offline bundled add/doctor/remove flow,
   and the read-only MCP consumer check with its optional peer installed.
4. Tag the reviewed source commit `v0.1.0` and create a GitHub release with the
   candidate tarball and checksum. Record the registry URL, source commit,
   tarball digest, and native-host acceptance evidence in the release notes.

If npm accepts the package but a later verification step fails, treat it as a
partial release. Inspect the registry before retrying; npm versions cannot be
replaced in place.
