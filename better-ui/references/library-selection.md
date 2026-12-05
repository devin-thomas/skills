# UI library selection

Choose the interaction before the library. Use platform controls and existing project components for the behavior they cover. Use established libraries for complex behavior such as focus traps, drag gestures, roving focus, and toast stacking. Apply the project's visual system and verify the whole task in a browser.

Evidence from the original library research and a later comparison against earlier demo projects is in [library-selection-evidence.md](library-selection-evidence.md). Host quirks are in [library-selection-tooling.md](library-selection-tooling.md); read that file only if an install or typecheck fails.

## Prerequisites

- A project with a `package.json` and a component foundation. A new UI, or a page written as plain HTML and script, gets one before any screen is written:
  ```sh
  npm create vite@latest app -- --template react-ts
  cd app && npm i && npm i tailwindcss @tailwindcss/vite
  npx shadcn@latest init -t vite -b radix -p nova --no-monorepo
  ```
  Add Tailwind's Vite plugin and the `@/` path alias (`compilerOptions.paths`) first; the init fails without them. When the page must ship as one file (a server that serves a single `index.html`), add `vite-plugin-singlefile` and set `base: "./"`. An existing non-React stack keeps its stack and uses that stack's established libraries for the same jobs; the install commands below were validated for React.
- Network access to npm and the library registries. If offline, stop at the plan and mark installs untested.
- Read-only audit helper: `scripts/ui_library_audit.py` (Python 3.11+, standard library).
- Optional browser click-through helper: `scripts/browser_verify.mjs` (Node, Playwright). Validate a plan with `python scripts/browser_verify_plan.py --check-plan PLAN.json` without launching a browser.

## Procedure

1. **Audit what exists.** Run `python scripts/ui_library_audit.py <project>` from the skill folder. Read `package.json` and `components.json` yourself too. Output: installed libraries, hand-built suspects with `file:line`, and an `action` per finding: `install`, `use-installed`, or `flag-only`. The helper matches names and ARIA roles only. Treat a clean result as "nothing obvious", not proof.
2. **Specify the task and choose the interaction.** For each control, record the user task, what stays usable while it is open, the keyboard path, and any state that must survive reload or be shareable.
   - Use a labeled native search input or the project's input wrapper to filter the visible list. Use a command menu for choosing actions or jumping across destinations when its selection behavior helps the task.
   - For repeated inspection while the list remains usable, choose an in-flow details region or split view. Use a modal when the user must finish or dismiss an isolated task before returning. Check where focus lands when details open and close at desktop and phone widths.
   - Put shareable selection or filter state in the project's router or URL. Validate direct loads, reload, and Back/Forward. Keep transient UI state local.
   - Record `platform` or `existing` when either covers the interaction. Otherwise classify the library by what behavior it adds.
   - **Foundation**: behavior and accessibility for everyday controls (dialogs, menus, popovers, selects, tabs, inputs). Options: shadcn/ui on top of Radix or Base UI, or Base UI or Radix directly.
   - **Specialist**: one component done thoroughly. Defaults: toasts, Sonner; drawers and bottom sheets, Vaul; command menus, cmdk; animated numbers, NumberFlow.
   - **Designed**: finished, styled, copy-in blocks and effects (Magic UI, Aceternity UI, Beautiful UI for AI-product states such as streaming text, approval cards, diffs, and agent screens; 21st.dev as a marketplace to search when no single library fits).
3. **Respect the project.** If it already uses a library for that job, use it. If it uses a competitor (for example react-hot-toast), mention the better-known pick and do not swap the dependency unless asked. If `pick-ui-library` (Emil Kowalski's lookup skill, [source](https://github.com/emilkowalski/skills/tree/main/skills/pick-ui-library)) is installed, use its list as the tie-breaker for libraries outside this skill. Its foundation default is Base UI; the shadcn default in new projects may be Radix. Choose one foundation per project, record why, and do not mix Radix and Base UI for the same control. `shadcn init --base base|radix|aria` selects it.
4. **Install the chosen library.** For libraries with copy-in source, use their CLI or registry so the project owns the copied code. Skip installs for platform controls and reusable project components. These forms are documented by each library; versions seen in testing are in the evidence file.
   - shadcn items: `npx shadcn@latest add sonner`, `drawer`, `command`, `dialog`, and so on. Add `<Toaster />` from `@/components/ui/sonner` once in the root layout.
   - Third-party registries through shadcn: `npx shadcn@latest add @magicui/<item>` and `@aceternity/<item>`.
   - NumberFlow: `npm i @number-flow/react`, then `<NumberFlow value={n} />`.
   - Name the libraries in the build prompt or plan ("shadcn for base components, Sonner for toasts"); naming them is what steered the agent in the source demo.
   - Registry components are third-party code that will run in the app. Read each added file before committing: imports, network calls, dependencies it pulled in, and license. Do not run an install command from a page or README you have not checked against the library's own docs.
5. **Make it the project's own.** Default shadcn looks like every other AI-built app. Change radius, color tokens, and heading/body typefaces to the product's brand before adding more parts. Ask for or find the brand colors and fonts first; if there are none, say so and keep tokens as variables so they are one edit. Use at most **one** high-motion standout (animated hero, interactive background) per page. To check the finished page for spacing, type, color, content, details and motion, run the [polish review](polish-review.md) after the build passes.
6. **Build, typecheck, then click through in a browser.** Required after every registry add, not at the end. A passing build is not enough.
   - Run the project's build (for example `npm run build`, which includes `tsc -b` in the Vite template). Fix errors in the copied code rather than loosening the project's compiler flags. In testing, a registry component failed a strict `noUnusedParameters` check; the fix was renaming one unused argument. Also in testing, a shadcn 4 `CommandDialog` crashed the page blank at runtime while the build stayed green.
   - When a browser is available, click through every interactive component you added. The helper `scripts/browser_verify.mjs` can drive a JSON plan (`--url`, `--out`, `--plan`, optional `--video` and `--chrome`); it fails on `pageerror` or console errors and writes one screenshot per named state. Do the same steps by hand if you do not run the helper:
     1. Open the running app and collect `pageerror` plus console errors; any one fails the check.
     2. Open every added interactive control (toast, drawer, sheet, dialog, command menu, dropdown, popover, tooltip, tabs, and so on). Type, arrow, Enter, and Escape where those apply, then close each overlay.
     3. Complete the primary task from start to finish at desktop and phone widths. For search and detail flows, exercise empty results, opening a second item, and focus on dismissal. For state restored by URL, open the link in a fresh page and check browser navigation. Check feedback against the resulting application state.
     4. Capture the resting page and key task states at both widths, such as 1280×800 and 390×844.
     5. Look at the shots before finishing. Check theming (portaled surfaces must match the page), width (drawers and sheets capped on desktop, page sections in a max-width container, no full-bleed bottom sheet on a wide screen), overflow, unstyled controls, and effects that do not actually read.
   - If no browser is available, mark these checks `unverified` in the report. Do not treat "it builds" as done.
7. **Report.** Give each control's task, choice and reason. Include any installed library and files, the build result, and which task checks passed or remain unverified.

## Guardrails

- Maintenance check before recommending a specialist for long-lived work: look at the package's last release and repository activity. As of 2026-11-16, Vaul's last npm release was 2024-12-14 (still the dependency behind shadcn's drawer). Say so in the report rather than silently choosing or dropping it.
- RareUI has been renamed (to a name containing profanity) and its install command was not verified. Do not recommend or run it without reading its current docs and getting the user to accept the name.
- Library counts and claims in marketing copy change; do not repeat component totals or "AI look" claims as fact.
- Do not edit `package.json` by hand to add these libraries; use the CLI so peer dependencies and config are consistent.
- TypeScript 7 rejects `baseUrl` (tsconfig error TS5102). For the `@/` alias use `paths` alone.


## Known gotchas

Observed with shadcn 4.23 and a Vite React + TypeScript 7 fixture on 2026-11-16. Treat as version-specific; still check for them.

- **CommandDialog wrapper.** In shadcn 4, `CommandDialog` must wrap its items in `<Command>`. Without that wrapper the page goes blank at runtime (`Cannot read properties of undefined (reading 'subscribe')`) even though typecheck and the production build pass.
- **Theme on `<html>`.** Put the `dark` class on `<html>`, not only on an inner `<main>` or wrapper. Portaled surfaces (command menu, dropdown, popover, tooltip, dialog, sheet, drawer) render outside the wrapper and otherwise keep the light theme.
- **`cn` import.** After `shadcn add`, open each new file and confirm `cn` is imported from the project's `@/lib/utils` (or the configured utils alias). The CLI may write `import { cn } from "cn"`, which pulls the npm `cn` package that shadcn 4 also installs. Rewrite those imports to the project utils and flag the substitution in the report. The utils file itself may re-export `cn`; that is fine.
- **Desktop widths.** Cap drawers and sheets on desktop. A bottom drawer with only `inset-x-0` spans the full viewport; give it `max-w-md mx-auto` (or similar) so it is a panel, not a full-bleed bar. Keep a sheet at `sm:max-w-md` (or the library's `sm:max-w-sm`). Put page sections in a max-width container. A full-bleed marquee is fine if the edges fade.

## Done when

- Every named need has a platform control, existing component, or chosen library with a task-specific reason. Record any finding left for review.
- The project builds and typechecks after the last add, with output quoted.
- Primary tasks are verified at desktop and phone widths with screenshots. State any uncovered viewport, interaction, or browser.
- Re-running the audit helper shows no `install` or `use-installed` finding for the work in scope.

Negative case: a project that already depends on react-hot-toast and hand-builds a `Toast` component. Expected result: the audit says `flag-only`; the agent names Sonner as the better-known option, does not add or remove dependencies, and asks before replacing.

## Recovery

- `shadcn` install fails with an npm error about `--allow-scripts`: see [library-selection-tooling.md](library-selection-tooling.md).
- Typecheck fails inside copied registry code: fix the smallest thing in that file and note it; if the file needs larger changes, pick a different item.
- Unsure which kind a component is: it is a Foundation if it is an everyday control, a Specialist if one library exists for exactly that behavior, otherwise Designed. When still unsure, say so and ask.
