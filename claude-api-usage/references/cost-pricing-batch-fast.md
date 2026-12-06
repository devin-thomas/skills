# Cost, pricing, Batch API and fast mode

## What this covers

- Per-model API rates, cache multipliers (which differ by model), data-residency 1.1x, Haiku 5.5 length tiers, tokenizer inflation.
- Token overheads for tools, web search and code-execution charges, Managed Agents session-hour billing.
- Message Batches API: 50 percent discount, limits, result handling, caching inside batches, 300k extended output.
- Fast mode (2x price, up to 2.5x output speed), its rate limits and fallback gotcha; fallback credit for refusal retries.
- Subscriber API credits, per-project spend isolation, latency levers, legacy Priority Tier.

Claim status tags: unmarked = checked against the docs or low-risk single-reader fact; [inference: ...] and [not stated in docs: ...] are inline. Prices are USD per MTok.

## Recognize the opportunity

- Eval suites, nightly pipelines, backfills, bulk classification, agent fan-outs, test workloads run through synchronous `messages.create` where nobody waits: use Batch (see "Batch API").
- A large repeated system prompt, tool definitions, document or conversation prefix with `cache_read_input_tokens` always 0 in `usage`: add caching (see "Caching and prices").
- Estimating caching ROI or choosing a model for a prefix-heavy agent loop, or assuming a flat 90 percent discount: read the per-model cache-hit table.
- Code or budgets that still hardcode Opus 4.x or Sonnet 4.x prices, or assume Sonnet 5 rises to $3/$15: see the price table.
- Long-context Haiku 5.5 work where cost per token jumps about 5x: see "Haiku 5.5 length tiers".
- Migrating from Sonnet 4.6/Opus 4.6 and seeing more tokens for the same prompt: see "Tokenizer inflation".
- `inference_geo: "us"` set globally with no compliance need: 10 percent over budget (see "Data residency").
- Agents defining dozens of tools, or running computer/browser toolsets without caching: see "Tool token overhead".
- `code_execution` alone with attached files, or `web_fetch` on big pages/PDFs: see "Web search, fetch, code execution".
- Long-lived Managed Agent sessions waiting on confirmations: see "Managed Agents".
- Interactive, output-heavy, latency-sensitive streaming (coding assistants, live agents): see "Fast mode".
- Hand-written refusal-retry over a long cached prefix showing big `cache_creation_input_tokens` after each retry: see "Fallback credit".
- Paying by card for API tests while holding an unclaimed Max/Ultra/Team plan, or "credit balance is too low" at month end: see "Subscriber API credits".
- Classification/summarization/routing or trivial subagent work on Opus or Fable: see "Latency and cheap-model levers".
- Many projects sharing one Console org with no per-project cap: see "Isolating spend".
- Book-length drafts or exhaustive extraction hitting `max_tokens`: see "300k extended output".

## Prices and multipliers

### Base prices (input / output per MTok)

| Model | Input | Output | Notes |
|---|---|---|---|
| Fable 5.2 | $8 | $40 | 5m write $10, 1h write $16 |
| Fable 5.1, Fable 5 | $10 | $50 | |
| Opus 5.5 | $4 | $20 | 5m write $5, 1h write $8 |
| Opus 5 | $5 | $25 | |
| Opus 4.5, 4.6, 4.7, 4.8 | $5 | $25 | |
| Opus 4.1, Opus 4 | $15 | $75 | retired except on some clouds (Google-managed, Bedrock) |
| Sonnet 5.5, Sonnet 5 | $2 | $10 | 5m write $2.50, 1h write $4 |
| Sonnet 4.6, 4.5 | $3 | $15 | |
| Haiku 5.5 | $0.10 | $0.50 | up to 100,000-token prompts; $0.50/$2.50 above |
| Haiku 4.5 | $1 | $5 | |

Opus 4.5 to 4.8 are $5/$25; Opus 4.1 and 4 are $15/$75 (about-claude/pricing.md rows). Opus 5.5 is $4/$20 versus Opus 5 $5/$25 [inference: about 20 percent cheaper is arithmetic on the listed prices; the page does not state it].

Sonnet 5 at $2/$10 is the standard price: the previously scheduled increase to $3/$15 on September 1, 2026 will not occur.

### Caching multipliers

- Cache write: 1.25x base input (5-minute TTL) or 2x (1-hour TTL).
- Cache read: 0.1x on most models, but model-specific (below).
- Break-even: 5m caching pays after one cache read; 1h caching after two reads.
- Multipliers stack with the Batch discount and data residency.

| Model | Cache-hit multiplier | Cache read per MTok |
|---|---|---|
| Fable 5.2 / Mythos 5.2 | 0.025x | $0.20 |
| Fable 5.1 | 0.025x | $0.25 |
| Opus 5.5 | 0.05x | $0.20 |
| Sonnet 5.5 | 0.05x | $0.10 |
| Sonnet 5 | 0.1x | $0.20 |
| Opus 5 | 0.1x | $0.50 |
| Fable 5 | 0.1x | $1 |
| Haiku 5.5 | 0.1x | $0.01 (up to 100k; $0.05 above) |
| Haiku 4.5 | 0.1x | $0.10 |

Mythos 5.1 is listed in the claim as 0.025x with Fable 5.1 ($0.25).

Automatic caching: add a single top-level `cache_control` field to the request (recommended starting point). Explicit control: `cache_control` on individual content blocks.

### Haiku 5.5 length tiers

- Prompt up to 100,000 tokens: $0.10 in / $0.50 out. Above: $0.50 / $2.50.
- Cache read $0.01 (<=100k) / $0.05 (>100k). Batch: $0.05/$0.25 and $0.25/$1.25.
- Prompt length counts all input tokens including cache reads and writes. Each request is priced independently. 1.1x data residency applies to both tiers.
- Other 4.6+ models have flat 1M-context pricing.

### Tokenizer inflation

Claude 4.7+ models (and Mythos Preview) produce about 30 percent more tokens for the same text than Sonnet 4.6 and earlier. A per-token price drop can be offset in real spend. Count tokens against the target model ID with the token counting endpoint before estimating cost or context fit.

### Data residency

`inference_geo: "us"` on Claude 4.6+ costs 1.1x on all token categories (input, output, cache writes, cache reads). Default `"global"` is standard price. It also draws 1.1 tokens per token from Priority Tier capacity and applies to Managed Agents when `model.inference_geo` is `"us"`. Set it only with a compliance need.

### Tool token overhead

Any request with tools adds a tool-use system prompt:

| Model | auto/none |
|---|---|
| Opus 5.5, Sonnet 5.5, Haiku 5.5, Opus 5 | 286 tokens |
| Opus 4.8 | 290 |
| Sonnet 5 | 354 |
| Opus 4.7 | 675 |
| 4.5/4.6 models | about 496-497 |

`tool_choice` `any`/`tool` adds more per model (Opus 5 and Haiku 5.5 406, Opus 4.8 410, Sonnet 5 474, Opus 4.7 804; see tool-use-core.md). Opus 5.5 and Sonnet 5.5 reject `any`/`tool` with a 400, so there is no overhead figure for them. `tool_choice: none` with no tools adds 0. Tool schemas, `tool_use` and `tool_result` blocks all count as input.

Built-in tool extras: Bash +325 tokens (4.7+) / 244 (4.6 and earlier); text editor `text_editor_20250728` +974 (4.7+) / 745; `computer_toolset_20260801` about 4,500; `browser_toolset_20260801` about 6,600 (with default members).

### Web search, fetch, code execution

- Web search: $10 per 1,000 searches plus token costs. Failed searches are not billed.
- Web fetch: no extra charge beyond tokens. Cap with `max_content_tokens`. About 2,500 tokens per 10 kB page; a 500 kB PDF is about 125,000 tokens.
- Code execution: free when `web_search_20260209`+ or `web_fetch_20260209`+ is in the request. Otherwise 1,550 free hours/month, then $0.05 per hour per container, 5-minute minimum. File preloading bills container time even if the tool goes unused.

### Managed Agents

Tokens bill at normal model rates (caching multipliers and fast mode apply; 1.1x data residency applies) plus $0.08 per session-hour. Runtime is measured to the millisecond and accrues only while status is `running`; idle time is free. The Batch discount does not apply. Session-hour billing replaces container-hour code-execution billing. Batch is not available for Managed Agents.

## Batch API

### Rules and numbers

- 50 percent of standard price on input, output and all special tokens. Stacks with caching and data residency. Example batch rates: Opus 5.5 $2/$10, Sonnet 5.5 $1/$5, Haiku 5.5 $0.05/$0.25 (up to 100k prompt), Fable 5.2 $4/$20.
- Use for evals, bulk classification, moderation, bulk generation, any non-interactive work.

| Limit | Value |
|---|---|
| Size per batch | 100,000 requests or 256 MB, whichever first (over size returns 413 `request_too_large`) |
| Typical completion | most within 1 hour |
| Expiry | 24 hours |
| Result retention | 29 days from `created_at` |
| Scope | a Workspace; batches may slightly exceed the workspace spend limit |

- Result types: `succeeded`, `errored`, `canceled`, `expired`. Only `succeeded` is billed. [reader-only] Errored results with `invalid_request_error` need a fixed body; other server errors can be resubmitted as-is. Validation errors only surface after the whole batch ends.
- Results come back in any order. Match by `custom_id`: 1-64 chars matching `^[a-zA-Z0-9_-]{1,64}$`, unique. Never zip results to inputs by index.
- Results are `.jsonl` at `results_url`; stream with `client.messages.batches.results(id)` instead of loading everything.
- A batch cannot be modified after submission (cancel and resubmit). Cancel gives `processing_status` `canceling` then `ended` with partial results. In-progress batches must be canceled before `DELETE /v1/messages/batches/{batch_id}`.
- Not ZDR or HIPAA eligible; request and response data stored up to 29 days.

### Unsupported in batch requests

`stream: true`, `speed` (fast mode), `fallbacks` (server-side fallback) and `max_tokens: 0` (cache pre-warming) return a validation error. Each batched request needs `max_tokens >= 1`. Vision, tools, server tools, thinking and most betas work. Test one request shape on the synchronous Messages API first.

### Caching inside batches

[reader-only] Works but is best-effort (typical hit rates 30 to 98 percent). Put identical `cache_control` blocks in every request, share as much prefix as possible, keep a steady request stream, and prefer the 1-hour TTL because batches can run past 5 minutes.

### Server tools and pause_turn

[reader-only] Web search, fetch, code execution, MCP connector, advisor and tool search work in batches, with more loop iterations than sync before `pause_turn`. If a result is `stop_reason: pause_turn`, resubmit the paused assistant content to continue. Web search is throttled per org in batches (retried automatically).

### 300k extended output

Beta header `output-300k-2026-03-24` raises `max_tokens` to 300,000 on Batches only (Opus 5.5/5/4.8/4.7/4.6, Sonnet 5.5/5/4.6, Haiku 5.5) versus the standard 128k cap. One 300k generation can take over an hour. Standard 50 percent batch pricing applies. Extended output is stated as available on the Claude API and Claude Platform on AWS; other platforms are not listed [not stated in docs: whether Bedrock, Google Cloud or Foundry support it]. Fable and Mythos are not in the supported list. Not on synchronous Messages.

```python
client.beta.messages.batches.create(
    betas=["output-300k-2026-03-24"],
    requests=[Request(custom_id="long-form-request", params=...)],  # max_tokens=300_000 inside params
)
```

## Fast mode

### Price and use

- `speed: "fast"` gives up to 2.5x output tokens per second (OTPS, not time to first token) at 2x standard price. The premium applies across the full context window; caching and data-residency multipliers stack on top.
- Prices: Fable 5.2 / Mythos 5.2 $16/$80; Opus 5.5 $8/$40; Opus 5 $10/$50.
- Models: `claude-fable-5-2`, `claude-mythos-5-2`, `claude-opus-5-5` (GA), `claude-opus-5` (research preview). Fast mode for `claude-opus-4-8` was removed on 2026-11-30.
- Use for interactive, latency-sensitive streaming where output generation dominates. Not for background or batch jobs.

Opus 5 fast mode is a research preview: contact your account manager or join the waitlist, and send the `fast-mode-2026-02-01` beta header. Opus 4.8 fast mode was removed on 30 Nov 2026. On Claude Models on Google Cloud (Google managed), Google sets fast-mode prices and the page lists fast mode there for Fable 5.2 and Mythos 5.2 but not for Opus 5.5.

```python
response = client.messages.create(
    model="claude-opus-5-5", max_tokens=4096, speed="fast",
    messages=[...])
```

### Deprecation, betas and platform IDs

- `claude-opus-4-8` with `speed: "fast"` has errored since November 30, 2026; the model itself stays available. Remove `speed`, or migrate to Opus 5.5.
- Beta header `fast-mode-2026-02-01` for Opus 5 only. Opus 5.5, Fable 5.2, Mythos 5.2 need no header.
- Microsoft Foundry: use `-fast` model IDs (`claude-opus-5-5-fast`, `claude-fable-5-2-fast`, `claude-mythos-5-2-fast`) and omit `speed`.
- Managed Agents: `model: {"id": "claude-opus-5-5", "speed": "fast"}`.
- On Opus 4.6, fast mode silently runs at standard speed (no error) and `usage.speed` reports `standard`; elsewhere an unsupported speed errors.

### Exclusions and rate limits

- Incompatible with the Batch API and with Priority Tier.
- Dedicated rate limit separate from standard limits, with its own headers: `anthropic-fast-input-tokens-{limit,remaining,reset}` and `anthropic-fast-output-tokens-{limit,remaining,reset}`. Default on Start/Build/Scale tiers, not Evaluation tier.
- Exceeding it returns 429 with `retry-after`; the SDK retries 429 twice by default.

### Fallback from fast is a cache miss

Different speeds do not share cached prefixes. Dropping `speed` on a 429 over a long cached prefix triggers a fresh cache write at standard speed. Set `max_retries=0` on the fast call, catch `RateLimitError`, and decide deliberately. Check `response.usage.speed` (`"fast"` or `"standard"`) to confirm what was billed.

## Fallback credit

When you retry a refused request on another model yourself, the retry can be billed as if the conversation had been on the new model from the start (new model's cache write billed as a read).

1. Send beta header `fallback-credit-2026-07-01`.
2. Read `stop_details.fallback_credit_token` and `fallback_has_prefill_claim` from the refusal.
3. Send the token as top-level `fallback_credit_token` on the retry, same header.

Skip this if using server-side fallback or SDK fallback middleware (automatic).

- Token expires in 5 minutes.
- `fallback_has_prefill_claim` true: append an assistant message echoing the content (strip trailing whitespace of the final text block; drop `tool_use` without `tool_result`). False: body unchanged.
- Permitted targets: Fable 5.x and Opus 5.5 to `claude-opus-4-8` or `claude-opus-5`; Opus 5 to `claude-opus-4-8`; Sonnet 5.5 to `claude-sonnet-5`.

Redemption rules [reader-only]:

- Retry must match the refused request exactly on `system`, `messages`, `tools`, `tool_choice`, `thinking`, `cache_control` (plus `output_config`, `mcp_servers`, `context_management`, `container` if used). Only `model`, `max_tokens`, `stop_sequences`, `stream`, `metadata`, `service_tier` may change.
- Beta headers must match too: do not add or drop based on target model. Do not strip thinking blocks.
- On "redemption temporarily unavailable", retry the same request with the same token within 5 minutes; otherwise degrade: unchanged body with token, then no token.
- Haiku 5.5 refusals carry no credit. Batch refusals mint no tokens (a token on a batch request is ignored).
- If server tools ran, a tokenless retry re-runs and re-bills them.
- Verify credit via lower `cache_creation_input_tokens` and higher `cache_read_input_tokens`. A 400 saying the request body "does not match" means a field diverged.

## Subscriber API credits

- Max ($100/mo), Ultra ($200/mo) and Team (Standard seat $20, Premium seat $100, pooled, capped at $500/mo) include monthly Claude Platform API credits, claimed by linking a Console organization.
- Cover Claude API, Managed Agents, Agent SDK and Playground. Do NOT cover Claude Code or app extra usage.
- Expire each cycle, no rollover, spent before purchased credits, no payment method required.
- New subscribers can claim after 7 days. One plan links to one Console org (cannot self-change). Linked orgs go to at least Start tier (Build if credits over $200); credits do not count toward a higher tier.

### Isolating spend

All API keys and workspaces in a Console org draw from one credit balance. To cap a project, give it its own workspace and set that workspace's spend limit. Auto-reload considers only purchased balance, not included credits. Spend caps reset on the 1st of each calendar month; credits refresh per billing cycle.

## Latency and cheap-model levers

- Speed-critical or high-volume simple tasks: `claude-haiku-5-5` with `output_config={"effort": "low"}` (cheapest, fastest level). Leave room in `max_tokens` for thinking. Engineer for quality first, then optimize latency.
- Stream responses; ask for paragraph/sentence limits, not word counts; use `max_tokens` only as a blunt cap for short answers.
- Agent cost strategy: cheapest adequate model (Haiku simple, Sonnet most production, Opus hardest reasoning), caching, Batch for non-urgent work, monitor token usage. Batch and caching discounts combine.

```python
message = client.messages.create(
    model="claude-haiku-5-5",
    max_tokens=1024,
    output_config={"effort": "low"},
    messages=[...])
```

## Priority Tier

Legacy; capacity commitments are no longer available for purchase. Works only for existing commitments. Unsupported on Fable 5.2/5.1, Haiku 5.5, Mythos models, Opus 5.5, Opus 5, Sonnet 5.5 and Sonnet 5. Cannot be combined with fast mode.

- `service_tier` request field: `auto` (default) or `standard_only` (skips priority capacity). Response carries `usage.service_tier`.
- Priority token burn: cache reads 0.1, 5m writes 1.25, 1h writes 2.0 per token.
- Commitments 1/3/6/12 months, 99.5 percent uptime target. Headers `anthropic-priority-input-tokens-*` and `anthropic-priority-output-tokens-*`.

## Gotchas that cause silent waste or failure

- Cache-hit price is not a uniform 0.1x: 0.025x on Fable 5.2/Mythos 5.2 and 5.1, 0.05x on Opus 5.5 and Sonnet 5.5, 0.1x elsewhere (Fable 5, Opus 5, Sonnet 5 still 0.1x).
- Cheaper per-token models can still cost more per text: 4.7+ tokenizer is about 30 percent more tokens.
- Haiku 5.5 jumps to $0.50/$2.50 above 100,000 prompt tokens, counting cache reads and writes.
- Porting a pipeline with `speed`, `fallbacks`, `stream` or `max_tokens: 0` into a batch errors only after the batch ends. Test shape on Messages first.
- Fast to standard fallback is a cache miss. Fast is not in Batch and not with Priority Tier.
- Opus 4.6 fast silently runs standard (no error).
- Batch refusals mint no fallback-credit tokens.
- 300k output exists only on Batches (beta header), not synchronous Messages.
- Code execution file preloading bills container time even if unused unless web search/fetch 20260209+ is in the request.
- Subscriber credits do not cover Claude Code and expire with no rollover.
- `inference_geo: "us"` adds 10 percent to everything.
- Batch results are unordered; `custom_id` is the only join key.

## Where the qualifiers were checked

The qualifiers above were checked against the docs; the pages are https://platform.claude.com/docs/en/about-claude/pricing (lines 15-38 table, 160-168 cache hit table), https://platform.claude.com/docs/en/build-with-claude/batch-processing (542-556, 578-579) and https://platform.claude.com/docs/en/build-with-claude/fast-mode (36-45, 215-232, waitlist note near 238).

- Price list: Opus 4.1 and Opus 4 are $15/$75; Opus 4.5 to 4.8 are $5/$25. "20 percent cheaper" for Opus 5.5 is derived.
- 300k extended output: stated for Claude API and Claude Platform on AWS; Fable and Mythos are not in the supported list.
- Fast mode: Opus 5 research preview (waitlist plus header), Opus 4.8 fast mode removed 30 Nov 2026, Google-managed pricing and model list differ.

Single-reader (reader-only) claims, lower risk but not independently double-checked: batch failed-request billing, caching inside batches, pause_turn handling, ZDR/HIPAA and deletion rules, fast-mode fallback cache miss, Sonnet 5 price, tokenizer inflation, data residency, tool token overheads, web/code-execution charges, Managed Agents billing, fallback credit details, subscriber credits, spend isolation, latency recipe, Priority Tier. The Mythos 5.1 cache-hit rate ($0.25) comes from the claim summary and was not itemized in the specifics.

## Sources

- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/build-with-claude/batch-processing
- https://platform.claude.com/docs/en/build-with-claude/fast-mode
- https://platform.claude.com/docs/en/build-with-claude/fallback-credit
- https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers
- https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-latency
- https://platform.claude.com/docs/en/api/service-tiers
