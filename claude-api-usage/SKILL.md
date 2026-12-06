---
name: claude-api-usage
description: Find and fix wasted Claude API usage and recognize when a cost or reliability feature applies. Use when writing, reviewing or debugging any code or workflow that calls the Claude API, Agent SDK or headless `claude -p`; when spend, token volume or the cache read ratio looks wrong; when the Console shows "prompt cache hit rate dropped"; when planning agent fan-outs, evals, backfills or batch jobs; when choosing model, effort, thinking, batch, caching, tool search or compaction; or after a model or SDK upgrade returns 400s. Covers prompt caching (opt-in, easy to miss), Batch API, effort, model choice, context management, tool-use cost levers, rate limits and retries. Complements the stock claude-api skill (SDK syntax and migration) with decisions, audits and docs-verified numbers as of 2026-12-06.
---

# Claude API usage: audit, tune, measure

The Messages API does nothing for cost by default. Caching is opt-in, Batch is opt-in, effort and thinking have per-model defaults, and nothing warns you when a repeated prefix is billed in full. Treat every API call site as a cost decision.

The reference files in `references/` were written from 186 Claude docs pages, each group read by one agent, and last checked against the live pages on 2026-12-06: cited page paths, model IDs and beta header names, prices, retirement dates and fast-mode status. In 12 of the 26 groups (caching, context, cost, effort, thinking, models, batch, limits, usage APIs) the first 12 price, limit, TTL and parameter claims were also checked by two independent verifiers against the docs, and the rest are single-reader. Corrections were applied inline; a remaining tag says what is still open. They describe a platform newer than most model training data (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5, API version 2026-10-21). Read the files; do not answer from memory. Anything tagged `[unverified]` or `[disputed]` inside a reference needs a re-check before you build on it: `python -I scripts/check_doc.py <page-path> "<regex>"`.

## Procedure

1. Audit the code: `python -I scripts/audit_repo.py <repo>`. It flags call sites with no `cache_control`, calls in loops, timestamps or ids in system prompts, removed sampling parameters, old model IDs, top-tier models in loops, headless `claude -p` without `--model`, and missing usage logging. These are leads, not proof.
2. Probe caching live when in doubt: `python -I scripts/cache_probe.py --model claude-haiku-5-5 --tokens 6000`. It sends one prefix three times and prints `cache_creation_input_tokens` and `cache_read_input_tokens`. Use Haiku and the API key for tests. Exit 0 means reads happen.
3. Measure real usage: `python -I scripts/usage_summary.py <logs-or-transcripts>` totals tokens per model, cache read ratio, cost with caching, cost without, and what you would pay on Batch.
4. Pick levers with the table below, read the named reference section, apply, then repeat step 3. A fix that does not move the cache read ratio or cost did not work.
5. Before shipping a number, price or header into code, re-check it against the live page with `check_doc.py`.

## Opportunity map

Match what you see to a lever. The reference file holds the exact parameter names, per-model values and gotchas.

| Signal | Lever | Read |
|---|---|---|
| `messages.create` in a loop, agent, subagent, eval or test; same system prompt, tools or documents each call; `cache_read_input_tokens` is 0 or never read | Add `cache_control` (top-level automatic caching, or block breakpoints). Break-even is about one read | `references/caching-core.md` |
| Many parallel calls share a prefix | Send one request first, wait until its response starts, then fan out. Parallel first requests all pay the write | `references/caching-core.md` (parallel and batch) |
| Gaps over 5 minutes between calls, side agents, scheduled jobs | 1-hour TTL, or keep-warm; compare cost per model | `references/caching-core.md`, `references/cost-model-choice.md`, `references/cost-formula.md` |
| Hit ratio fell mid-session; Console says cache hit rate dropped | Find the invalidator: edited system prompt or tools, changed `tool_choice`, thinking or effort, reordered or re-serialized history, a per-request value above the breakpoint. Use beta cache diagnostics (`diagnostics.cache_miss_reason`) | `references/caching-core.md`, `references/caching-adjacent.md` |
| Harness edits system prompt or tools between turns | Append-only history, mid-conversation system messages, per-message effort | `references/caching-adjacent.md`, `references/effort-budgets-advisor.md` |
| Nobody is waiting on the answer: evals, backfills, bulk classification, nightly jobs | Message Batches, 50 percent off, stacks with caching | `references/cost-pricing-batch-fast.md`, `references/batch-api-and-token-count.md` |
| Large tool catalog or MCP toolset sent every turn | Cache the tools, defer rarely used tools (tool search) | `references/tool-use-core.md`, `references/tools-programmatic-search-memory.md` |
| Many tool round trips with bulky intermediate results | Programmatic tool calling, context editing, compaction | `references/tools-programmatic-search-memory.md`, `references/context-management.md` |
| Long agent loops near the context window | Compaction, context editing, token counting before sending | `references/context-management.md` |
| Thinking or output tokens dominate spend | `output_config.effort`, `max_tokens`, task budgets, adaptive thinking settings | `references/effort-budgets-advisor.md`, `references/thinking.md` |
| Top-tier model on mechanical or repetitive stages | Cheaper model, lower effort, or a cheaper executor with the advisor tool | `references/cost-model-choice.md`, `references/models-core-fable-opus.md`, `references/models-sonnet-haiku.md` |
| Haiku 5.5 prompts over 100,000 tokens | Long-prompt price tier applies | `references/models-sonnet-haiku.md`, `references/cost-pricing-batch-fast.md` |
| Same images or PDFs re-sent each call | Files API | `references/inputs-files-vision-pdf.md` |
| 400s after a model, SDK or API-version upgrade | Removed or restricted parameters (sampling, prefill, thinking shapes, forced `tool_choice`) | `references/models-core-fable-opus.md`, `references/ops-limits-errors.md` |
| 429s, throttling | Cache-aware input rate limits, ramp limits, spend caps, retry recipe | `references/ops-limits-errors.md`, `references/retries-and-errors.md` |
| Refusal retries over a long cached prefix | Fallback credit, server-side fallbacks | `references/stop-reasons-citations.md`, `references/cost-pricing-batch-fast.md` |
| Do not know what is being spent, or by whom | Log `usage` on every call; workspaces, spend limits, Usage and Cost API (admin key) | `references/usage-cost-rate-spend-apis.md`, `references/opentelemetry-profiles-webhooks.md` |
| Hosted agent loops | Managed Agents session budgets, built-in caching | `references/managed-agents-core.md`, `references/managed-agents-orchestration.md` |
| Streaming, structured output, citations, stop reasons | Correct handling avoids retries and wasted tokens | `references/messages-streaming-structured.md`, `references/stop-reasons-citations.md` |
| Writing prompts or configuring a current model | Per-model prompting and config advice | `references/prompting.md` |
| Estimating what a job will cost | Formula with worked examples | `references/cost-formula.md`, `references/prices.json` |
| A model you use is deprecated | Dated retirement table | `references/retirement-planner.md` |

## Rules that hold across the references

- Log `usage` on every call: `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens`. Total input is the sum of the first three; `input_tokens` alone counts only tokens after the last breakpoint and hides a 0 percent hit ratio.
- A prefix is tools, then system, then messages. Treat it as append-only. Put anything that varies per request (time, ids, the user turn) after the last breakpoint.
- Prompts under the model's minimum cacheable length are silently uncached and return no error. Check the model's minimum in `caching-core.md` before assuming caching works.
- Pin the model ID and the effort explicitly on every call. Defaults differ between models and change on upgrade.
- Cache multipliers differ by model (some read at 0.05x or 0.025x, not 0.1x). Use `prices.json` or `cost-formula.md`, not a flat 90 percent assumption.
- For tests, use the cheapest model that exercises the feature (Haiku) and the API key, not a subscription session.
- On API version 2026-10-21, `temperature`, `top_p` and `top_k` return 400 on every model. SDK upgrades can switch the version for you.

## Reading the Console

The Caching view groups tokens as uncached input, cache read and cache miss. A falling cache read ratio with steady traffic means something upstream of the breakpoint changed: system prompt text, tool definitions, `cache_control` placement, a new per-request value, or a model or workspace switch (caches are per workspace). A high ratio over a low token volume can still be waste: the uncached remainder is where to look, and the per-model view shows which workload owns it.

## Reference index

| File | Contents |
|---|---|
| `caching-core.md` | Enabling caching, per-model prices and minimums, TTLs, invalidation, tool caching, pre-warming, batch and parallel behavior, cache diagnostics |
| `caching-adjacent.md` | Append-only history, mid-conversation changes, preserved thinking, threads |
| `context-management.md` | Compaction, context editing, windows, token counting |
| `cost-pricing-batch-fast.md` | Prices, multipliers, Batch API, fast mode, fallback credit, subscriber credits |
| `cost-model-choice.md` | Ranked cost levers, model choice, default effort |
| `cost-formula.md`, `prices.json` | Per-request and per-job cost formula, machine-readable prices |
| `effort-budgets-advisor.md` | Effort, per-message effort, task budgets, advisor tool |
| `thinking.md` | Adaptive and manual thinking, billing, per-model matrix |
| `models-core-fable-opus.md`, `models-sonnet-haiku.md` | Current models, defaults, 400 traps, migration |
| `retirement-planner.md` | Deprecations and retirement dates |
| `batch-api-and-token-count.md` | Message Batches and count_tokens reference |
| `tool-use-core.md`, `tools-programmatic-search-memory.md`, `tools-web-mcp-bash.md` | Tool use contract and cost levers, server tools, MCP connector |
| `messages-streaming-structured.md`, `stop-reasons-citations.md` | Messages API, streaming, structured outputs, stop reasons, refusals |
| `inputs-files-vision-pdf.md` | Files API, PDF, vision, embeddings |
| `prompting.md`, `evals-and-use-cases.md` | Prompting current models, evals, workload-shaped guides |
| `ops-limits-errors.md`, `retries-and-errors.md` | Rate limits, errors, versions, workspaces, retry recipe |
| `usage-cost-rate-spend-apis.md`, `opentelemetry-profiles-webhooks.md` | Usage and cost reporting, tracing, profiles, webhooks |
| `managed-agents-core.md`, `managed-agents-orchestration.md`, `managed-agents-events-ops.md` | Hosted agents |
| `sdks-cli-releases.md`, `skills-and-primer.md` | SDKs, CLI, release notes, primer, Agent Skills |

Open a reference by reading its "Recognize the opportunity" list first; it points to the section you need. Not read when this skill was built: org admin and compliance APIs, CMEK, workload identity federation, OAuth apps, MCP tunnels, self-hosted Managed Agents, cloud-provider pages, other languages, system-prompt history. Use `check_doc.py --list` to find those pages.

## Scripts

All stdlib Python, no installs. Run with `python -I`.

| Script | Use |
|---|---|
| `scripts/audit_repo.py <dir> [--json]` | Static scan for missed caching, batching and other waste |
| `scripts/cache_probe.py [--model M] [--tokens N] [--ttl 5m\|1h]` | Live proof that caching works, reads `ANTHROPIC_API_KEY` |
| `scripts/usage_summary.py <paths>` | Token, cache and cost summary from response logs or Claude Code transcripts |
| `scripts/check_doc.py <page> <regex>` | Re-check a fact against the live docs page |
