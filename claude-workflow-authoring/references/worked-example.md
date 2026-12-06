# Worked example: failure patterns a compliant process prevents

The case is a static inspection of a research workflow against its brief: twelve parallel research tracks, two verification lenses per claim, ten writers and a final critic. The reviewer had the brief, the workflow script and the previous version of this skill, but **no agent execution logs and no generated research artifacts**. Do not write that an observed run failed a specific test without those records. Every row below is a static finding or a risk.

## Findings that a compliant authoring process should prevent

| ID | Where it shows | Failure mode or risk | Required preventive action |
|---|---|---|---|
| P01 | Verification stage | Research and verification are chained as two stages of one `pipeline(...)`. That is valid runtime use, but a claim's verification can start before the other tracks' research has passed its gate, and the claim registry needs every track first. | Research in one awaited `pipeline(...)`, a gate over all of its results, then verification in a **separate** `pipeline(...)`. The barrier is justified because the gate needs every result at once. |
| P02 | Worker prompts | Workers are told not to re-read the brief; the brief was reduced to manually selected prompts. | The lead reads the original brief in full and builds a leaf-level requirements ledger. Each worker receives its relevant exact IDs and acceptance rows. |
| P03 | Claim selection | A constant caps verification at six claims per track, unknown claims are filtered out, extra claims are logged but not verified, and final outputs can still include unchecked findings. | All-material-claims registry. Never truncate silently. Mark excluded or unchecked claims and keep unverified ones out of established assertions. |
| P04 | Verifier schema | `source` may be empty even for a `supported` verdict; verifier outputs need no opened-source locator, and the ledger loses source IDs. | Semantic validation before a claim counts as supported; source, revision and locator evidence and independent verdicts kept in JSON. |
| P05 | Aggregation | `filter(Boolean)` and success-shaped defaults hide missing verifier outcomes. | Keep original input indices, explicit failed statuses and missing IDs. Block dependent stages until repaired or an approved partial scope is recorded. |
| P06 | Writer output | Writer output is a name and a summary; the script never checks that the written file exists, parses, or tests as intended. | A dedicated artifact checker, a semantic reviewer and a required file manifest. |
| P07 | Critic | The critic reports at most 15 gaps, and the final code returns them with no owner-assigned repair, recheck or overall completion status. | Bounded fix, rerun of the gates, and an explicit `incomplete` if blocking gaps remain. |
| P08 | Engineering deliverable | The deliverable is specified as an **index** with inline schemas, while the brief asks for reusable scripts and fixtures. Isolated source files are not mandatory. | Separate runnable source artifacts and fixture outputs, with tests. |
| P09 | Between verification and synthesis | No cross-track adjudication against source-level evidence runs before the deliverables are written; there are only per-claim vote labels. | Normalize claims, resolve or qualify contradictions, and pass one canonical ledger to every writer. |
| P10 | Setup | Hard-coded absolute paths, a specific model name and ephemeral tool IDs with no capability preflight; a cleanup promise with no cleanup implementation. | Check the runtime, the model, tools and path permissions, and side effects. Promise nothing the code does not do. |
| P11 | Result schemas | `sourcesOpened` and the synthesis `openQuestions` are optional; claim IDs and sources are not semantically constrained. | Stricter result contracts, deterministic post-schema checks, and source and requirement reconciliation. |
| P12 | Final return | The return value presents per-track and writer summaries even for incomplete work, with no `outcome`, no missing-artifact totals and no list of checks executed. | Final certification with `complete`, `incomplete`, `failed` or `not_executed`, exact coverage and test evidence. |

## What worked on paper and is worth keeping

- Independently scoped research topics and one writer assignment per deliverable.
- Two-lens adversarial verification: one lens replicates, the other tries to refute.
- An explicit evidence confidence vocabulary and a clear separation of the layers under study.
- Read-only handling of public repositories.
- Stable expected writer paths and separate synthesis and critic stages.

These are **design strengths**, not proof that they executed successfully.

## Runtime documentation consulted at design time

- https://code.claude.com/docs/en/workflows (the public example shows a single-stage `pipeline(items, worker)`; the built-in skill documents the multi-stage form)
- https://code.claude.com/docs/en/skills (supports `SKILL.md` with supporting scripts and references)

This example must not cause an unrelated workflow to inherit its requirements. Every project gets its own brief-derived ledger and acceptance manifest.
