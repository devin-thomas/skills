# Tooling notes (conditional)

Read only when an install or typecheck fails. Host details below were observed on a Linux test host on 2026-11-16 and may not apply elsewhere.

## npm `allow-scripts` conflict (host-specific)

Symptom: `npx shadcn@latest init` ends with `npm error code EALLOWSCRIPTS ... --allow-scripts is not allowed in project-scoped installs`. Cause: the host's user-level `~/.npmrc` sets `allow-scripts=...`, and the shadcn CLI's own `npm install` call then fails. Workaround that worked: run the shadcn commands with an empty user config, `NPM_CONFIG_USERCONFIG=/path/to/empty-file`. Do not copy or print the real `~/.npmrc` (it can hold auth). On a machine without that setting this step is unnecessary.

## `shadcn init` waits for a preset (no TTY)

Symptom: `npx shadcn@latest init -t vite -b radix -y` never returns over ssh or in a headless agent shell; the last output is "Which preset would you like to use?". Fix: name the preset and the monorepo answer, `init -t vite -b radix -p nova --no-monorepo`, and close stdin (`< /dev/null`) so any other prompt fails fast instead of hanging. Observed with shadcn 4.24.1 on 2026-12-04.

## Rewriting `cn` imports in bulk

When fixing `import { cn } from "cn"` across generated files, leave `src/lib/utils.ts` out: it is the file that re-exports `cn`, and rewriting it to import from `@/lib/utils` makes it import itself. Rewrite only the files under the ui folder.

## Observations to treat as version-specific

- shadcn CLI 4.23.0 `init` added a package named `cn` to dependencies alongside `class-variance-authority`, `radix-ui`, `lucide-react`, `tw-animate-css`. The shadcn CLI docs mention a `cn` migration, so this may be intentional. `shadcn add` then wrote `import { cn } from "cn"` in generated files instead of the project's `@/lib/utils`. The project's `src/lib/utils.ts` re-exported `cn` from that package. Treat the direct npm import as a substitution to flag and rewrite; see Known gotchas in [library-selection.md](library-selection.md).
- TypeScript 7.0.2 (what the Vite react-ts template installed) rejects `baseUrl`. Use `compilerOptions.paths` only.
- `shadcn add` re-run on an existing `components.json` prompts before overwrite; pass `-y` only after reading what it will overwrite.
- Runtime issues that a passing build does not catch (CommandDialog wrapper, `dark` on `<html>`, drawer width) are in Known gotchas in [library-selection.md](library-selection.md), not only install failures.

## Source of truth

Each library's own docs: ui.shadcn.com/docs/cli, base-ui.com, sonner.emilkowal.ski, number-flow.barvian.me, magicui.design/docs/installation, ui.aceternity.com/docs/cli.
