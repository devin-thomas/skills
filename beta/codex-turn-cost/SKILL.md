---
name: codex-turn-cost
description: Report a Codex turn's recorded model, reasoning level, token usage, elapsed time, file additions, subscription-meter observations, and estimated API token cost from local rollout logs. Use for usage reports and experiment comparisons; distinguish unavailable measurements from zero and estimates from invoices.
---

# Codex Turn Cost

Produce a shareable report for the requested turn, keeping this reporting turn outside its scope. Read local logs without exporting prompts, tool payloads, raw reasoning, account identifiers, or the logs themselves. Generated reports belong in the experiment project, never the skills repository.

## Recover the measured turn

Locate the relevant JSONL rollout under `${CODEX_HOME:-$HOME/.codex}/sessions/` using file search and timestamp/model metadata. Identify the completed target `turn_id`; do not assume the last turn is the one the user means. Confirm scope from `task_started`, `task_complete`, and the user's task. Prefer a known thread/log reference over scanning every session. If the request covers delegated agents, identify their logs separately and label parent and child usage rather than treating the parent as the whole run.

Run the stdlib helper from this skill folder:

```sh
python3 scripts/turn_cost.py /absolute/path/rollout.jsonl --turn-id TARGET --output /absolute/project/turn-usage.json
```

It sums `token_usage_record.payload.usage` once per response ID, cross-checks turn cumulative counters, and never adds `turn_token_usage`, `thread_token_usage`, or legacy token events to those sums. Legacy-only logs require a provable cumulative baseline. An incomplete turn fails by default; `--allow-incomplete` reports observed usage with an explicit incomplete status. If the exact target counts are unavailable, state the limitation instead of subtracting this report's counters from account totals.

Input includes cache reads and, where recorded, cache writes. Output includes reasoning tokens. Report these as subsets, never extra tokens. Missing cache-write or reasoning fields mean unavailable, not zero. Model or service-tier changes require per-request attribution; unknown values remain unknown.

## Estimate API cost only when requested

Verify current official OpenAI pricing for each recorded model, service tier, and relevant context threshold. Use official documentation or the OpenAI Docs skill when available. Pricing is dated evidence, not a permanent rule in this skill.

Pass `--pricing /absolute/project/pricing.json`; its schema and a synthetic example are in the helper's `--help`. Include the official source URL, verification date, rates per million tokens, and an explicitly assumed tier if the log lacks one. Context premiums apply per request, not to the turn's summed input. A model/tier mismatch or missing cache field prevents an exact estimate and is surfaced by the helper. Label the result **estimated model-token cost**, separate from an invoice, subscription debit, hosted-tool fees, taxes, rendering costs, and local compute. Do not infer that a subscription run used an API tier or incurred an API charge.

## Subscription and files

Rate-limit readings are rounded, shared account observations. Compare matching windows/reset epochs, note that the first sample may follow the first request, and report percentage-point movement only. Current account limits cannot reconstruct a historical per-turn debit. A monthly plan price cannot convert a weekly quota change into dollars or an exact monthly-plan percentage.

For files, obtain a pre-task manifest or known-new paths. A current directory listing cannot prove which files the turn created. The helper can inventory explicit roots with `--inventory-root PATH` and optional `--baseline MANIFEST.json`; it excludes dependency/runtime directories and symlinks. Repeat `--exclude PATH_COMPONENT` to omit report files or project-specific caches. Label an inventory without a baseline as a current snapshot, not a created-file count. Count unique surviving deliverable/source/review files separately from installed packages; exclude artifacts made by this reporting turn.

## Share the result

Lead with model, reasoning level, elapsed time, and estimated cost. Include input, uncached input when known, cache reads/writes, output, reasoning subset, total, request count, file additions/layout, and subscription limitations. Cite the official dated pricing source. Explain repeated cached context when large input counts could be mistaken for unique prompt text. For comparisons, add only verified output specifications, rendering hardware/time, tool versions, subagent usage, and validation results. Separate exact records, approximations, assumptions, and unavailable data. Save a concise Markdown report and sanitized JSON when useful.

Validate changes to the helper with `python3 -m unittest discover -s tests -v` from this skill folder. Synthetic fixtures stay in tests; personal experiment data stays out of the skill repository.
