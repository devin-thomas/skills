---
name: better-ui
description: "Make web UI look and behave like a finished product, with the full run: library selection, components built to their contracts, interface guidelines and a measured polish review, closed by a gate script. Use before writing the first line of a new web screen, page, dashboard or app; when redesigning, restyling or reviewing web UI; when picking components or UI libraries (toasts, drawers, menus, dialogs, command menus, animated numbers); and whenever the user names better-ui. Not for brand identity, Material 3, desktop window rules or non-web UI."
---

# Better UI

Takes a web UI from "it works" to **finished**: the quality of Linear, Raycast, Vercel or the products the user names. Naming this skill asks for **the full run**. A single job runs alone only when the user names that job ("run the polish review on this page").

## Before the first line of UI code

1. **Start the run record.** `python <skill>/scripts/better_ui_gate.py PROJECT --init` writes `better-ui-run.md` at the project root. Every step below fills a section of it. Done when the file exists.
2. **Set the bar.** In the record's "Bar" section, list the products the user named as the standard (or, when none were named, the two or three best-known finished products of the same kind) and what this UI takes from each: density, navigation, overlay patterns, motion. The result is judged against these, never against "it works". Done when each product has a line.
3. **Install the foundation.** Every UI gets a component foundation before any screen is written:
   - A project with components or a UI library already: use those.
   - A new UI, or a page written as plain HTML and script: scaffold Vite, React, TypeScript, Tailwind and shadcn on Radix (commands in [library-selection.md](references/library-selection.md), Prerequisites). When the server expects one file, build to a single inlined `index.html` with `vite-plugin-singlefile`.
   - An existing non-React stack: keep it and use that stack's established libraries for the same jobs.
   Done when the project builds with the foundation installed and `python <skill>/scripts/ui_library_audit.py PROJECT` exits 0.

## The full run

Read each step's reference whole before starting the step; the reference holds the procedure, the script is its checker. Run the steps in order; each assumes the one before it passed.

| Step | Read | Evidence in the run record | Done when |
| --- | --- | --- | --- |
| 1. Library selection | [library-selection.md](references/library-selection.md) | One row per need: the task, the interaction, the platform control, component or library chosen, and why. The audit output, the build output, click-through screenshots. | The audit shows no `install` or `use-installed` finding, the build passes, and every added control was opened in a browser |
| 2. Components to contract | [component-patterns.md](references/component-patterns.md) | `component_check.mjs` summary lines for the page and for every dialog, menu and drawer (`--open`) | Each summary reads `0 fail`; each warn is fixed or explained |
| 3. Interface guidelines | [interface-guidelines.md](references/interface-guidelines.md) | `guidelines_check.mjs` summary lines; the manual walk; the papercuts closed | `0 fail`, each warn fixed or explained, at least one papercut closed |
| 4. Polish review | [polish-review.md](references/polish-review.md) | The seven probe lines before and after; screenshots at 1280×800 and 390×844 in light and dark | Every question `PASS`, or an exception with its reason; every screenshot looked at against the bar |

**Finished** means `python <skill>/scripts/better_ui_gate.py PROJECT` exits 0 and you have compared every screenshot with the bar. Report the gate's output with the result. When the gate is red, the UI is unfinished: say which step and what remains.

Supporting files, opened from the reference that names them:

- Library selection: [library-selection-evidence.md](references/library-selection-evidence.md) (source and test evidence), [library-selection-tooling.md](references/library-selection-tooling.md) (when an install, scaffold or typecheck fails).
- Component patterns: [component-contracts.md](references/component-contracts.md) (every rule by family, with `GEIST-` ids), [component-foundations.md](references/component-foundations.md) (colour scale, type ladder, elevation, grid).
- Polish review: [polish-review-prompts.md](references/polish-review-prompts.md) (one fix prompt per question), [polish-review-evidence.md](references/polish-review-evidence.md).

Where two references disagree, the reference names the exception: a type-to-confirm submit is disabled on purpose (component patterns), although the guidelines checker flags pre-disabled submits.

## Running the scripts

Run every command from the skill folder, or prefix paths with it (`node <skill>/scripts/...`).

- Python helpers need Python 3.11+ and the standard library only.
- Browser scripts need Node and a folder whose `node_modules` has `playwright` (or `playwright-core` for the component and guidelines checkers); run them from that folder. They run headless and muted.
- Prove a checker on the machine before trusting it: `node <skill>/tests/component_selftest.mjs` and `node <skill>/tests/guidelines_selftest.mjs` must catch every planted failure and raise nothing on the clean fixture.
- With no browser on the machine, the run is unfinished: record each browser step as `unverified` and say so in the report.

## Boundaries

- **Brand identity and visual direction:** apply the project's own tokens and brand; use a frontend design skill, if installed, to invent a direction. Vercel's colors, logos and look stay Vercel's.
- **Material 3:** a dedicated Material 3 skill, if installed.
- **Desktop window and native-seam rules:** the `desktop-app` skill owns them and wins where the two disagree.
- **Screen-by-screen visual QA across a whole product:** the `surface-sweep` skill.
- **Non-web UI:** out of scope.
- Taste, brand fit, copy tone and feel still need a person; the gate proves the run, not the taste.
