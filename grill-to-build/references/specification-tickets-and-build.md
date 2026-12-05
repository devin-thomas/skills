# Specification, Tickets, and Build

## Contents

- Specification discipline
- Acceptance criteria
- Ticket sizing and ordering
- Prerequisites and human actions
- Implementation authority
- Feedback routing
- Completion

## Specification discipline

Generate `SPEC.md` from synchronized `PROJECT.md`, `GLOSSARY.md` (when present), and ADR decisions. The specification must not invent major product behavior. If drafting reveals a high-impact unresolved choice, stop that section, resolve the choice with the user, update `PROJECT.md` and ADR when consequential, plus affected glossary terms, then continue.

Minor, reversible implementation choices may be resolved directly. For every feature, ask whether another capable implementation agent could build it without guessing product behavior.

## Acceptance criteria

Write observable rules. Prefer explicit outcomes such as `Cancel leaves the record unchanged` over vague criteria such as `Handle cancellation appropriately.` Include required error behavior and tests where risk warrants them.

## Ticket sizing and ordering

A useful ticket creates a coherent increment, is independently understandable, and has observable completion criteria. Avoid both `Build the entire application` and file-level chores such as `Create one text field`.

Prefer vertical capabilities. Order tickets as an executable dependency graph: foundation, data model, core behavior, workflows, external/platform features, migrations, conflict handling, accessibility, and release polish as applicable. State dependencies explicitly.

## Prerequisites and human actions

After the tickets exist and before any starts, run the prerequisite scout in [prerequisite-scout.md](prerequisite-scout.md). Its ledger and each ticket's `## Human actions` section belong to the build pack.

## Implementation authority

During implementation, SPEC defines required behavior, `GLOSSARY.md` (or a mapped domain glossary) defines terminology, `PROJECT.md` preserves accepted project boundaries and discovery state, ADR explains decisions, ticket criteria define completion, and Ideas remains outside current scope. `PREREQUISITES.md` tracks outside needs and open human actions. Start with the first incomplete ticket unless dependencies, open human actions or repository state require another order.

## Feedback routing

- New requirement: update `PROJECT.md` and SPEC; adjust ADR/tickets if affected, and glossary terms only if they changed.
- New architectural decision: update ADR and `PROJECT.md`; adjust SPEC/tickets.
- New future idea: update Ideas only unless promoted.
- Implementation detail: do not change product documents unless it changes shared understanding.
- New or changed ticket: rerun the prerequisite scout for it and update `PREREQUISITES.md` in place.

Resolve any conflict among artifacts immediately.

## Completion

For each ticket, implement the complete scoped outcome, exercise failure and migration paths proportional to risk, run repository-standard validation, confirm every acceptance criterion with evidence, and update artifacts if an assumption changed.

Finish with a synchronized pack and working implementation when implementation was requested, and repeat any human action still open.
