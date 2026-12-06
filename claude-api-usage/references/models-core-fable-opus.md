# Fable 5.2 and Opus 5.5: prices, defaults, gotchas, migration

## What this covers

- Current lineup (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5): IDs, prices, cache multipliers, Batch and fast-mode pricing.
- Defaults that silently differ between models (effort, thinking display, cache minimum).
- Request-shape changes that return 400 (thinking, tool_choice, sampling, prefill) and the thinking-block binding rules that cost money when history is edited or models are switched.
- Advisor pairing, refusals and fallback, subagent cost, deprecation dates.
- Facts are from the Claude API docs; items not confirmed are tagged inline.

## Recognize the opportunity

- Spend sits on older IDs (claude-opus-4-x, claude-fable-5-1, claude-sonnet-4-5, claude-haiku-4-5), or every subagent and test call uses the flagship: see Prices and Model choice.
- Same system prompt, tools or document resent on every call with no `cache_control`: see Caching.
- Offline work (evals, bulk extraction, nightly sweeps) on synchronous Messages calls: see Batch.
- Cost or latency changed after a model-ID swap with no code change: see Effort defaults.
- Prompts of 512-1,023 tokens never cached before: see Caching.
- 400s after a model-ID bump (thinking disabled, `budget_tokens`, forced `tool_choice`, temperature, prefill): see Request-shape rules.
- Empty text with stop_reason `max_tokens`, or output tokens up after migrating: see max_tokens and thinking.
- Multi-turn agent rebuilds system/tools per turn, cache hit rate near zero, or 400s mentioning "bound to a different conversation": see Thinking-block binding and Keeping the cache valid.
- Router, retry or refusal fallback hops conversations between models: see Model switches.
- Agent UI goes quiet between tool calls on the new models: see Thinking display.
- Hardcoded old model IDs, 404s on retired IDs: see Deprecations.
- Fable 5.2 sessions where total spend far exceeds main-thread tokens: see Subagent cost.
- `speed: "fast"` set globally including background traffic: see Fast mode.

## Prices and IDs

Dateless IDs from the 4.6 generation on are pinned snapshots, not evergreen aliases. `claude-fable-5-2`, `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` each map to one fixed snapshot; weights never change, updates ship under a new ID. Pre-4.6 dated aliases (e.g. `claude-sonnet-4-5`) resolve to the latest dated snapshot. Aliases such as `haiku` or `opus` are not safe to rely on. Infrastructure (router, classifiers) can still shift behavior slightly. Mythos: `claude-mythos-5-2` (limited access).

Platform IDs: Bedrock bedrock-runtime Fable is `global.anthropic.claude-fable-5-2` (or `us.`), Opus 5.5 is `anthropic.claude-opus-5-5`; Foundry, Google and Claude Platform on AWS use the Claude API ID.

All four current models: 1M context window, 128K max output. Per MTok, base:

| Model | Input | Output | Notes |
|---|---|---|---|
| claude-fable-5-2 | $8 | $40 | prior Fable 5.1 is $10/$50 |
| claude-opus-5-5 | $4 | $20 | Opus 5, 4.8, 4.7, 4.6 are $5/$25 |
| claude-sonnet-5-5 | $2 | $10 | same price as Sonnet 5 |
| claude-haiku-5-5 | $0.10 | $0.50 | tiered, see below |
| Haiku 4.5 (old) | $1 | $5 | |

- Haiku 5.5 is tiered by prompt length: $0.10 input / $0.50 output applies only to prompts up to 100,000 tokens; prompts over 100,000 tokens cost $0.50 input / $2.50 output (cache reads and writes count toward the length; about-claude/pricing.md). Every other 4.6+ model has flat pricing across the 1M window.
- Upgrading in place lowers cost for Opus (4.x/5 to 5.5), Fable (5.1 to 5.2) and Haiku 4.5 to 5.5. It does not for Sonnet 5 to 5.5 (same price).
- Opus 4.7 and later (incl. Fable 5.2, Opus 5.5) use a newer tokenizer: about 30% more tokens for the same text, up to about 35% (the Opus 5.5 migration guide says roughly 1x to 1.35x versus pre-4.7 models). 1M tokens is roughly 555k words versus about 750k. Re-benchmark cost, `max_tokens`, compaction triggers and client-side token estimators.
- Images on Opus 4.7+: up to 2,576 px long edge (was 1,568), up to about 3x more image tokens per full-resolution image. Downsample if fidelity is not needed.

## Model choice

Docs guidance: start with Opus 5.5 for most workloads (half the price of Fable 5.2). Use Fable 5.2 only for demanding reasoning and long-horizon agentic work, or when evals on Opus 5.5 at higher effort still fall short. Sonnet 5.5 is the speed/intelligence mix. Haiku 5.5 is for high-volume, latency-sensitive classification, extraction and routing.

| Model | Default effort | Latency |
|---|---|---|
| Fable 5.2 | high | Moderate |
| Opus 5.5 | medium (Opus 5 was high) | Moderate |
| Sonnet 5.5 | high | Fast |
| Haiku 5.5 | medium | Fastest |

Query capabilities from the Models API instead of hardcoding: `max_input_tokens`, `max_tokens`, `capabilities.thinking.types.disabled.supported`, `capabilities.thinking.types.between_tools.supported`, `capabilities.server_tools`, `capabilities.code_execution`, and `line` (groups models; use it instead of parsing the ID). Sonnet 5.5 reports `thinking.types.disabled.supported=false` but `between_tools=true`. For server tools, read `capabilities.server_tools.<tool>.supported`; the top-level `capabilities.code_execution` is a different field (whether code in the tool can call your other tools).

## Caching

Cache read multiplier differs per model. Cache writes are 1.25x (5m) and 2x (1h) base input.

| Model | Read | Write 5m | Write 1h |
|---|---|---|---|
| Fable 5.2 (also 5.1, Mythos) | 2.5% of input = $0.20/MTok | $10 | $16 |
| Opus 5.5 | 5% = $0.20/MTok | $5 | $8 |
| Sonnet 5.5 | 5% | | |
| Older models | 10% | | |

- Minimum cacheable prompt is 512 tokens on Fable 5.2 and Opus 5.5 (also Sonnet 5.5, Haiku 5.5, Opus 5, Fable 5.1, Mythos); it was 1,024 on Opus 4.8 and Sonnet 5. Short prompts that never cached before can now create entries with no code change. This holds on the Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Google managed) and Microsoft Foundry; for Amazon Bedrock the docs defer to AWS's prompt-caching docs for per-model minimums, so do not assume 512 there.
- Cache anything repeated: system prompts, tool definitions, shared documents, agent and subagent loops, batch jobs, tests. Without `cache_control`, cost scales linearly with call count.
- Changing the `tools` array loses cache hits (see Keeping the cache valid).

## Batch

- Batch API is 50% off input and output: Fable 5.2 $4/$20, Opus 5.5 $2/$10 per MTok. Haiku 5.5 batch is also tiered: $0.05/$0.25 up to 100k prompt tokens, $0.25/$1.25 above.
- Use for evals, bulk extraction, offline agent test runs, anything not latency-sensitive.
- Up to 300k output tokens on Batches with header `output-300k-2026-03-24` for Opus 5.5, Sonnet 5.5, Haiku 5.5 and earlier Opus/Sonnet. Fable 5.2 is not in that list.
- Limits: Batches is stable on the Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed). Fast mode (`speed`), server-side fallbacks (`fallbacks`) and `max_tokens: 0` cache pre-warming are not supported in batches.

## Fast mode

`speed: "fast"` on the Messages API (Claude API) is exactly 2x standard price: Fable 5.2 and Mythos 5.2 $16 in / $80 out per MTok; Opus 5.5 $8/$40 (Opus 5 and 4.8 $10/$50). No beta header for Fable 5.2 or Opus 5.5; `fast-mode-2026-02-01` is required only on Opus 5 and 4.8. On Fable 5.2, requests that send the header keep working (Fable 5.2 migration guide).
- Not available with the Batch API. Set it only on latency-driven traffic, not background batch/test calls.
- Managed Agents: fast mode is listed for Opus 5.5, Opus 5 and Opus 4.8 there, not for Fable 5.2 (so remove `speed` for Fable 5.2); Opus 5.5 supports it via the agent's model object, e.g. `{"id":"claude-opus-5-5","speed":"fast"}`.
- Foundry: separate model ID `claude-fable-5-2-fast` (Anthropic-hosted deployments only), no `speed` field; Opus 5.5 fast on Foundry is `claude-opus-5-5-fast` (Azure-hosted). Google Cloud sets its own fast-mode prices.

## Effort, thinking and max_tokens

Adaptive thinking is always on for Fable 5.2 and Opus 5.5.
- `thinking: {"type": "disabled"}` and `{"type": "enabled", "budget_tokens": N}` both return 400 `invalid_request_error` (`"thinking.type.disabled" is not supported for this model`). Opus 5 and Sonnet 5 accepted disabled. Omit `thinking` or send `{"type": "adaptive"}`.
- To cut spend where you used to disable thinking, lower effort. Levels: low, medium, high, xhigh, max.
- Effort defaults differ (table above): a request omitting `output_config.effort` runs one level higher on Fable 5.2 than on Opus 5.5. Set effort explicitly everywhere and sweep it. Fable 5.2 guidance: start at high, xhigh only for the hardest measured work, max only to measure the ceiling.
- Prompt lines such as "answer directly without deliberating" do not stop Fable 5.2 from thinking at medium and above; at high and above it thinks before almost every reply. Use lower effort for easy turns and drop those lines.
- Thinking tokens bill as output even when the text is not returned, and `max_tokens` covers thinking plus text. A small `max_tokens` can end with stop_reason `max_tokens` after a thinking block and before any text. At xhigh or max start `max_tokens` at 64k. Workloads that ran without thinking (Opus 4.8 and earlier) emit more output tokens per request.
- Per-message effort (beta) changes effort mid-conversation through a `role: "system"` message without breaking cache hits; changing `output_config.effort` between requests costs cache. Task budgets (header `task-budgets-2026-03-13`) tell the model how many tokens it has for a whole agentic loop. Both are beta (per-message effort header `mid-conversation-output-config-2026-07-01`) and list Opus 5.5 as supported.

```python
response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=[{"role": "user", "content": "..."}],
    output_config={"effort": "medium"},
)
```

## Request-shape rules (400s)

On Fable 5.2 and Opus 5.5:
- `tool_choice` type `any` or `tool` returns 400 (also on token counting): `tool_choice: type "tool" and "any" are not supported for this model.` Use `auto` (default) or `none`. For schema-valid output use `strict: true` on tools (`additionalProperties: false` on every object) or structured outputs. The same applies to Sonnet 5.5, Fable 5.1, Mythos 5.2 and Mythos 5.1. To require a call on one turn, append a mid-conversation system message naming the tool, only on platforms supporting mid-conversation system messages (Sonnet 5 does not); check availability first. In CMEK orgs structured outputs (strict and `output_config.format`) are unavailable for Fable 5.2 (supported on Opus 5.5); validate in code.
- Omit `temperature`, `top_p`, `top_k`. Under `anthropic-version: 2026-10-21` any value, even a default, returns 400; before that version, non-default values return 400 on these models (`top_p` default is 0.99, so `top_p=1` is a 400, and sending both `temperature` and `top_p` is a 400 even at defaults). The same list covers Sonnet 5.5, Sonnet 5, Haiku 5.5, Opus 5, 4.8 and 4.7, Fable 5.1 and 5, and the Mythos models (build-with-claude/thinking.md). Do not end messages with a prefilled assistant turn (400); prefill rejection covers Claude 4.6 and later. `temperature=0` never guaranteed identical outputs.
- `computer_20251124` returns 400 on every platform except Amazon Bedrock; use `{"type": "computer_toolset_20260801"}` with no beta header, name or display dimensions. Handle every member `tool_use` block, read the action from the block name (not `input.action`), echo `toolset_name` on results. `computer_20250124` is not accepted anywhere on Opus 5.5. Error: `'claude-opus-5-5' does not support tool types: computer_20251124.`
- Legacy: 1M context is default, context-window beta headers do nothing. Remove `effort-2025-11-24`, `fine-grained-tool-streaming-2025-05-14`, `interleaved-thinking-2025-05-14` (adaptive enables interleaving), `token-efficient-tools-2025-02-19`, `output-128k-2025-02-19`. Move `client.beta.messages.create()` to `client.messages.create()`; `output_format` becomes `output_config.format`.
- Fable 5.2 (and Mythos 5.2) require 30-day data retention; an org or workspace without it gets 400 `invalid_request_error` (not available under ZDR unless Anthropic authorizes). No Priority Tier on Fable 5.2 or Opus 5.5 (Opus 4.8 and Fable 5 had it). Fable 5.2 has its own rate-limit pool, separate from Fable 5.1/5, with lower token limits per tier than Opus.

## Reading responses

- Responses can start with thinking blocks; `content[0].text` breaks. Select by type.

```python
for block in response.content:
    if block.type == "text":
        print(block.text)
```

- In tool-use loops, send the assistant turn back exactly as received, including empty thinking blocks. Edited, reordered or dropped thinking blocks get a 400.
- Refusals: a declined request returns HTTP 200 with stop_reason `refusal` and a `stop_details` object whose `category` you must handle (cyber, bio, reasoning_extraction ...). Agent loops that assume end_turn/tool_use break on this. Server-side fallback (beta, header `server-side-fallback-2026-07-01`) with `fallbacks: "default"` retries on the recommended model; permitted targets for Fable 5.2 are `claude-opus-4-8` and `claude-opus-5`. `reasoning_extraction` refusals are not retried. Billing for a pre-output refusal depends on category, it counts against rate limits either way, and fallback credit refunds cache-switch cost.

## Thinking display

- `thinking.display` defaults to `omitted` on Opus 4.7+ and later: the `thinking` field is empty plus a signature.
- Text written between tool calls arrives as progress-update thinking blocks, not text blocks, on Opus 5.5 and Fable 5.2. Streaming progress UIs go silent with no error.
- Set `display` to `updates` (beta, header `thinking-display-updates-2026-08-18`; at most one update before each tool call, reasoning stays hidden) or `summarized` (both). Render non-empty thinking blocks before the `tool_use` they precede.

```python
thinking = {"type": "adaptive", "display": "summarized"}
```

## Thinking-block binding

On Fable 5.2 and Mythos 5.2, if `system`, `tools` or any earlier message changed since a thinking block was produced and you send the block back, the request fails with 400: `The block is bound to a different conversation`. Retrying the same body fails the same way. Not a concern when Claude Code, claude.ai, Managed Agents or the Agent SDK build the requests.
- Keep history append-only, freeze system and tools, return assistant turns exactly as returned, use mid-conversation system messages. Risky patterns: editing earlier turns, per-turn system rewrites, reordering or filtering assistant blocks, client-side compaction, MCP connector with an unpinned tool list.
- Stopgap: beta header `thinking-binding-controls-2026-08-01` plus `thinking.block_binding.prefix_mismatch_behavior: "drop_block"`. Dropped blocks are listed in the response array `input_transformations`, but output tokens can rise. `prefix_mismatch_behavior` has no fixed default of `error`. Left unset, Fable 5.2, Mythos 5.2 and Mythos 5.1 return 400; Fable 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5 may or may not 400 and otherwise pass the stale blocks to the model and bill them. Set `"error"` explicitly to get the 400 on every model with preserved thinking. In Message Batches with it unset there is no error and the API can drop the blocks. The prefix check also runs on Opus 5.5, Sonnet 5.5 and Haiku 5.5. Send the setting on every later request; on Sonnet 5.5 and Haiku 5.5 `block_binding` works only with thinking type `adaptive`; the beta header is required (build-with-claude/preserved-thinking/prefix-checks.md, api/errors.md).
- Compaction on demand (beta, header `compact-2026-09-04`, top-level `compaction` parameter) returns a signed `compaction` block summarizing the conversation, sent first in place of the summarized messages. You choose when; can run in the background; keeps history append-only. On Opus 5.5 and Fable 5.2 (the page lists more supported models).

## Model switches

Thinking blocks record the model that made them.
- Switching away from Fable 5.2 to anything except Mythos 5.2 (Opus 5.5, Fable 5.1, fallbacks Opus 4.8/Opus 5) drops the reasoning. The request succeeds and dropped blocks are not billed, but the first turn after can cost more and be slower.
- Fable 5.2 reads blocks from Opus 5.5, Sonnet 5.5, Haiku 5.5 and earlier on the Claude API. Opus 5.5 does not read Fable/Mythos blocks.
- Fable 5.2 blocks are account-bound too. `input_transformations` reasons: `model_binding_mismatch`, `organization_binding_mismatch`, `prefix_binding_mismatch`.

## Keeping the cache valid mid-conversation

- Add or remove tools via `role: "system"` messages (beta): header `inline-tools-2026-09-15` on the Claude API, Claude Platform on AWS, Google Cloud (Anthropic managed) and Foundry; `mid-conversation-tool-changes-2026-07-01` elsewhere (Bedrock, Google managed) for by-reference changes.
- Update instructions with a mid-conversation system message right after a user turn, not by rebuilding history (can 400 and loses hits). Supported on Opus 5.5 and Fable 5.2 (the page also lists Fable 5.1, Sonnet 5.5, Haiku 5.5 and Opus 4.8), not Opus 4.7 or Sonnet 5.

## Advisor tool (beta)

- The advisor must be at least as capable as the executor. A Fable 5.2 or Mythos 5.2 executor accepts only Fable 5.2 or Mythos 5.2 as advisor; anything else, even Fable 5.1, returns 400.
- To keep your executor and only add a stronger advisor, set the advisor `model` to `claude-fable-5-2` (every executor accepts it); the other option is `claude-mythos-5-2`.
- Fable 5.2 advice comes back encrypted (`advisor_redacted_result`); code that reads advice text breaks.
- Changing the advisor model is a tools edit: do it in new conversations.

## Subagent cost

On Fable 5.2, in harnesses that invite delegation, it delegates readily and at xhigh and max was observed spawning subagents to review its own work. Subagents can be a large part of session cost. Set subagent expectations in the prompt (guide: "Set expectations for subagents") and avoid xhigh/max unless a gain is measured.

Calibration after migration: Fable 5.2 turns can end before long tasks finish (lists what remains, offers to continue), more at low and medium effort; hard style rules are followed closely; without ownership instructions it adds to existing code and reports nearby problems instead of fixing them. Use the prompting-guide patterns (finish the whole task, say who owns the code, keep users informed during long turns) rather than raising effort blindly.

## Deprecations

Anthropic gives at least 60 days' notice before retiring a publicly released model. Dates below are from about-claude/model-deprecations.md; "not sooner than" is a floor, not a scheduled retirement. Status as of 2026-12-06.

| Model | Status |
|---|---|
| claude-sonnet-4-5-20250929 | Retired 2026-11-30 (deprecated 2026-09-30): requests on the Claude API return an error; replace with claude-sonnet-5-5 |
| claude-opus-4-5-20251101 | Deprecated 2026-11-23, retirement 2027-01-22 (47 days away; replace with claude-opus-5-5) |
| claude-haiku-4-5-20251001 | Active, not sooner than 2026-10-15: that floor has passed and no new date is listed; treat as retirable on 60 days' notice |
| claude-opus-4-6 | Active, not sooner than 2027-02-05 |
| claude-opus-4-8 | Active, not sooner than 2027-05-28 (fast mode removed 2026-11-30) |
| claude-opus-5-5 | Active, not sooner than 2027-09-22 |
| claude-sonnet-5-5 | Active, not sooner than 2027-09-28 |
| claude-haiku-5-5 | Active, not sooner than 2027-10-07 |
| claude-fable-5-2 | Active, not sooner than 2027-11-09 |
| claude-mythos-preview | Deprecated 2026-06-09, retirement date to be announced |

Already retired: Sonnet 4.5, Opus 4.1, Opus 4, Sonnet 4, Haiku 3/3.5, Sonnet 3.7. Audit use via Console > Usage > Export (CSV by API key and model).

## Pages where the qualifiers were checked

The qualifiers above were checked against these pages on 2026-12-06:
- Haiku 5.5 tiered pricing and batch tiers: about-claude/pricing.md (price table, long-context pricing section).
- 512-token minimum outside Bedrock: build-with-claude/prompt-caching.md.
- Batch platform support and 300k header list: build-with-claude/batch-processing.md.
- `prefix_mismatch_behavior` default per model and which models run the prefix check: build-with-claude/preserved-thinking/prefix-checks.md.
- Forced `tool_choice` model list and mid-conversation system message availability: agents-and-tools/tool-use/define-tools.md.
- Sampling-parameter 400 rule for default versus non-default values: build-with-claude/thinking.md.
- Fast mode header acceptance on Fable 5.2, Managed Agents availability, Foundry IDs: build-with-claude/fast-mode.md.

## Sources

- https://platform.claude.com/docs/en/models/overview
- https://platform.claude.com/docs/en/models/fable-5-2/overview
- https://platform.claude.com/docs/en/models/fable-5-2/migration-guide
- https://platform.claude.com/docs/en/models/fable-5-2/whats-new-fable-5-2
- https://platform.claude.com/docs/en/models/opus-5-5/migration-guide
- https://platform.claude.com/docs/en/models/opus-5-5/whats-new-opus-5-5
- https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions
- https://platform.claude.com/docs/en/about-claude/model-deprecations
