---
name: style
description: Apply Devin Thomas's coding style guide for the language or framework being written. Use when writing, reviewing, refactoring or checking code and the user asks to follow their style, conventions, or style guide. In an existing codebase it refactors to the guide until the style check is clean; ask for an audit to get a report without edits.
---

# Style

## Find the guide

Read the [style catalog](https://starter.uppercut-labs.com/style/catalog.json) and the `.md` guide for every language or framework in scope. All eleven published guides are finalized and authoritative: TypeScript, Godot, Kotlin, React + TypeScript, Python, Swift + SwiftUI, JavaScript, Dart + Flutter, Rust, C, and C++. Apply their accepted rules without further guide-level approval.

When invoked through `dvn`, activate the matching guide stages before changing or writing code: `typescript`, `godot`, `kotlin`, `react-typescript`, `python`, `swift-swiftui`, `javascript`, `dart-flutter`, `rust`, `c`, or `cpp`. Read the returned guide resources and their required companions. React + TypeScript supplements TypeScript; use both for React components. JavaScript also uses the TypeScript companion for shared contracts. C++ starts from the C guide, so the `cpp` stage brings C with it; use C alone for C code and for headers that C includes. Direct skill installations read those same guides from the catalog's Markdown URLs.

For JavaScript, TypeScript, and React website/application UI, apply TypeScript D026 and its companion rules JS029/RX034 before generating labels or choosing icons: default to text and proper icons; emoji require an explicit user request. Follow the rule's content exceptions and source/rendered handoff check.

If no guide matches a language, say so and leave that code out of scope.

Explicit user instructions and documented project rules (AGENTS.md, CLAUDE.md, linter or formatter configuration) take precedence over a guide where they conflict. Undocumented habits in existing code do not; those are what a refactor changes.

## Run the check

Every guide rule says how it is checked. `uppercut-style-check` is the style checker those lines name. Run it in the repository, and let it find what it can decide before you read code for those rules:

```sh
uvx uppercut-style-check --changed        # the lines changed since the last commit: new code, a diff
uvx uppercut-style-check --changed main   # the lines changed since a branch: a pull request
uvx uppercut-style-check src/player.ts    # named files or folders; no path checks the whole repository
```

- **Findings** break a rule for certain, and the exit code is 1 until none are left. Fix the code. When the rule truly does not fit a line, allow it there with a comment, `style-allow: D023 the framework loads this default export`, and list that line in your report.
- **Places to read** need your judgment. Open each one and decide.
- **Rules left to review** are the ones whose line says "review". `uvx uppercut-style-check --rules typescript` lists them. The check says nothing about these, so read the code in scope against each.
- When a documented project rule overrides a guide rule, record it in `uppercut-style-check.toml` under `[rules-off]` with the reason, so every later run agrees.
- A repository that pins its own version of the check, or has its own style command, uses that one. Without `uv`, use `python -m pip install uppercut-style-check`. If it cannot run at all, say so in the report and check every rule by reading.

## Choose the mode

- **Writing new code** with no existing code in scope: write it to the guide, then run the check with `--changed`.
- **Existing code, default (refactor):** apply the changes, run the checks, then report them.
- **Existing code when the user asks for an audit, scan or review only:** report what would change. Do not edit files.

A stable guide is authoritative. Do not hold back a refactor because a guide is new, and do not ask for an extra argument before editing. When the change is too large to finish in one pass, refactor in reviewable batches by rule or directory and say what is left.

Scope is what the user names (a file, directory, or diff); otherwise the whole repository, excluding generated, vendored, and dependency code.

## Audit

Run the check, read the code in scope for the rules left to review, and report deviations grouped by guide rule:

- the rule, quoted or paraphrased briefly;
- each affected location as `path:line`;
- the proposed change, with a short before/after when it is not obvious;
- whether the change could alter behavior or a public interface.

Order groups by impact, collapse repeated mechanical fixes into one group with a count, and end with a one-line summary of totals. If nothing deviates, say so. The audit is done when every finding and place to read is accounted for and every rule left to review has a verdict: followed, broken with locations, or not present in this code.

## Refactor

1. Record the starting state (`git status`, and the check's summary line) so changes can be reviewed and reverted.
2. Apply the guide's changes, starting with the check's findings. Keep edits to style: no feature changes or unrelated fixes. Skip changes that would alter a public interface or runtime behavior unless the user approved them, and list what was skipped.
3. Run the style check again until it exits 0 for the code in scope, then the project's formatter, linter, type checker, and tests where they exist. Fix failures introduced by the refactor; report failures that were already present.
4. Report what changed by rule, what was skipped or allowed and why, the check's summary line before and after, a verdict on each rule left to review, and the other results. Do not commit unless asked.
