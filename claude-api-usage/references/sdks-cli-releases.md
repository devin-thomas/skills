# SDKs, CLI and release notes (through Nov 17, 2026)

## What this covers

- Official client tooling: the `ant` CLI, Python and TypeScript SDKs (retries, timeouts, httpx2, request IDs), SDK middleware, and the OpenAI SDK compatibility layer.
- Claude Platform release notes: prices, cache read price cuts, automatic caching, cache diagnostics, fast mode, refusal billing, removed parameters, tokenizer inflation, message threads, compaction, usage analytics.
- Evidence status: this file began as a release-note digest read by a single reader. The price table, cache read multipliers, the 300k batch header model list, automatic caching platform support, fast mode status and the sampling-parameter rule were re-checked against about-claude/pricing.md, build-with-claude/batch-processing.md, prompt-caching.md, fast-mode.md and api/migration-2026-10-21.md on 2026-11-17 and corrected. Other numbers are still single-reader; where a release note is superseded, the current page is named inline.
- Other-language SDK samples were stripped from the source, so some details (for example the TypeScript timeout formula) are absent.

## Recognize the opportunity

- Same large system prompt, tool definitions or document resent on every call, bill is mostly uncached input: see "Caching" and the price table.
- Multi-turn chat or agent loop with no `cache_control`, or hand-managed breakpoints that drift: see "Automatic caching".
- Low `cache_read_input_tokens` despite repeated prefixes: see "Cache diagnostics" and "Mid-conversation changes".
- Agent edits `tools`, `system` or effort mid-session and sees cost spikes: see "Mid-conversation changes that keep the cache".
- Offline evals, bulk classification, backfills calling `messages.create` in a loop: see "Batches".
- Code uses the `openai` client with `base_url` at api.anthropic.com: see "OpenAI compatibility layer".
- Upgrading models and seeing 400s or higher spend at the same price: see "Breaking changes by model" and "Tokenizer inflation".
- Long non-streaming requests timing out, or doubled cost on 429/5xx: see "Retries and timeouts".
- Agent loops resending a growing messages array: see "Message threads" and "Compaction".
- Top-model agent where most tokens are routine: see "Advisor tool and task budgets".
- Agents using web search/fetch, or paying separately for code execution: see "Server tools".
- One key shared by many workloads, no cost attribution: see "Measuring usage and cost" and "CLI auth".
- Shell scripts hand-building curl+jq calls: see "ant CLI".

## Rules and numbers

### Prices (per MTok, from release notes)

| Model | Input | Output | Cache read | Notes |
|---|---|---|---|---|
| Fable 5.2, Mythos 5.2 | $8 | $40 | $0.20 (0.025x) | fast mode (Fable 5.2, Mythos 5.2): $16 / $80 |
| Fable 5.1, Mythos 5.1 | $10 | $50 | $0.25 (0.025x) | |
| Fable 5, Mythos 5 | $10 | $50 | $1 (0.1x) | |
| Opus 5.5 | $4 | $20 | $0.20 (0.05x) | cheaper than Opus 5 |
| Opus 5, Opus 4.8 | $5 | $25 | $0.50 (0.1x) | |
| Sonnet 5.5 | $2 | $10 | $0.10 (0.05x) | Sonnet 5 reads at $0.20 (0.1x) |
| Sonnet 5 | $2 | $10 | $0.20 (0.1x) | permanent; the planned rise to $3/$15 on Sept 1, 2026 was cancelled |

- All listed models: 1M context, 128k max output.
- Cache read multiplier (about-claude/pricing.md): 0.1x on other models, 0.05x on Opus 5.5 and Sonnet 5.5, 0.025x on Fable 5.2, Mythos 5.2, Fable 5.1 and Mythos 5.1. Cache writes unchanged (1.25x for 5m, 2x for 1h).
- Batch processing: 50% of standard cost, and prompt caching works inside batches.
- Code execution is free when used with web search or web fetch.

### Caching

- Minimum cacheable prompt on Opus 4.8: 1,024 tokens (lower than Opus 4.7). Minimums differ per model; check each before assuming a short prefix caches.
- Setting a breakpoint now automatically reads the longest previously cached prefix.
- `tool_result` and `document.source` cache control must sit on the parent content block; cache control on other nested blocks gives a validation error.

### Automatic caching (Feb 19, 2026 release note; superseded by build-with-claude/prompt-caching.md)

One top-level `cache_control` field on the request: the system caches the last cacheable block and moves the cache point forward as the conversation grows. Works alongside block-level `cache_control`. Current platform support (prompt-caching.md): every platform except Amazon Bedrock `bedrock-runtime`, where a top-level `cache_control` returns 400; use explicit breakpoints there. The Feb 19 "Claude API and Microsoft Foundry preview" wording is stale.

```json
{"model": "...", "cache_control": {"type": "ephemeral"}, "messages": [ ... ]}
```

### Cache diagnostics (out of beta Sept 23, 2026)

- Include a `diagnostics` object on every Messages request; `previous_message_id` is `null` on turn 1. No beta header needed on the Claude API.
- Response `diagnostics` carries `cache_miss_reason` explaining where the cached prefix diverged; it is `null` if you did not opt in.
- A fingerprint is stored only when the request includes `diagnostics`. A request that sent only the old `cache-diagnosis-2026-04-07` header yields `previous_message_not_found` next turn.

### Mid-conversation changes that keep the cache

| Feature | Beta header | Models |
|---|---|---|
| Add/remove tools between turns | `mid-conversation-tool-changes-2026-07-01` | Fable 5, Mythos 5, Opus 4.8, Opus 5 |
| Inline tool definitions in system messages (`tool_addition` block with `tool_definition`) | `inline-tools-2026-09-15` (add MCP toolsets with `mcp-client-2026-09-15`) | not stated |
| Per-message effort (role `system` message with `output_config.effort`) | `mid-conversation-output-config-2026-07-01` | Fable 5.1, Mythos 5.1, Opus 5 |
| Turn-scoped system message (`clear_at: 'next_user_message'`, renders for current turn only) | `mid-conversation-system-clear-at-2026-08-21` | not stated |
| Plain mid-conversation system messages | none | not stated |

### Batches

- Each request is `{custom_id, params}`; read results with `client.messages.batches.results(batch_id)` once `processing_status == 'ended'`; entries have `result.type == 'succeeded'`.
- Header `output-300k-2026-03-24` raises batch `max_tokens` to 300k on Opus 5.5, Opus 5, Opus 4.8, Opus 4.7, Opus 4.6, Sonnet 5.5, Sonnet 5, Sonnet 4.6 and Haiku 5.5 (build-with-claude/batch-processing.md, current list; the original release note named only Opus 4.6 and Sonnet 4.6). Fable and Mythos are not on the list.
- `fallbacks` (refusal feature) is not supported on batches.

### Fast mode

- `speed: 'fast'` on the request: up to 2.5x output tokens/sec at premium price. Fable 5.2 and Mythos 5.2: no beta header, $16 in / $80 out. Opus 5.5 ($8 / $40) is generally available with no header; fast-mode.md lists `fast-mode-2026-02-01` as required only on Opus 5 and Opus 4.8.
- Opus 5: research preview. Opus 4.8: deprecated, fast mode removal date November 30, 2026 (see below); both still need the header.
- Opus 4.7 fast mode is removed and errors. Opus 4.6 `fast` silently runs at standard speed and price (check `usage.speed`). Opus 4.8 `fast` errors after Nov 30, 2026 (migrate to Opus 5.5).

### Effort and thinking

- Effort ladder: `low`, `medium`, `high`, `xhigh`, `max`. `xhigh` (added on Opus 4.7) suits long agentic coding runs; Opus 4.8 defaults to `high`; Opus 5 supports the full ladder. No beta header needed. Managed Agents accept `effort` inside the `model` object.
- `thinking.display`: `summarized`, `omitted`, beta `updates` (header `thinking-display-updates-2026-08-18`). `omitted` returns empty thinking text, keeps the signature, billing unchanged; default on Fable 5, Opus 4.7/4.8 and Mythos Preview.
- Billed thinking is visible in `usage.output_tokens_details.thinking_tokens`. When streaming, the breakdown appears only on the final `message_delta` event.

### Breaking changes by model

| Change | Applies to | Result |
|---|---|---|
| `tool_choice` `any` or `tool` | Fable 5.1, Mythos 5.1, Opus 5.5, Sonnet 5.5 (OpenAI compat table also lists Fable 5.2, Mythos 5.2) | 400; `auto` and `none` unchanged |
| Thinking disabled/enabled | Opus 5.5 | 400; omit `thinking`, use effort |
| `thinking: disabled` | Opus 5 | allowed only at `high` effort or below; with `xhigh`/`max` gives 400 |
| Turn off up-front thinking | Sonnet 5.5 | use `thinking: {"type": "between_tools"}` at `high` or below |
| `budget_tokens` | Haiku 5.5, Sonnet 5, Fable 5 (and Mythos 5) | 400 |
| `temperature`, `top_p`, `top_k` | Non-default values: Opus 4.7 and later, Fable 5, Sonnet 5, Haiku 5.5 (older API versions). Any value, even a default, on every model under `anthropic-version: 2026-10-21` | 400 |
| Assistant-message prefill | Fable 5, Opus 4.6+, Haiku 5.5 | 400 |

- Models API reports `capabilities.thinking.types.disabled` and `.between_tools`.
- Use `auto` plus strict tool use or structured outputs for schema-conformant inputs instead of forced `tool_choice`.
- Python SDK v1 removed `temperature`, `top_p`, `top_k` from Messages methods. OpenAI compat: `top_p` must be 0.99, and `temperature` below 1 gives 400 on 4.7+.

### Tokenizer inflation

Opus 4.7 and later tokenizers (Fable 5, Mythos 5, Sonnet 5; Haiku 5.5 also produces more tokens) yield about 30% more tokens for the same text, up to about 35% (the Opus 5.5 migration guide says roughly 1x to 1.35x); exact increase depends on content. Prices are unchanged, so effective cost and context use rise. Re-measure budgets and `max_tokens`:

```python
n = client.messages.count_tokens(model="claude-fable-5", messages=[...]).input_tokens
```

### Refusals

- `stop_reason: "refusal"` with no output is not billed, except billing resumed Sept 24, 2026 for pre-output refusals with `stop_details.category` of `bio`, `frontier_llm`, `reasoning_extraction`. Mid-stream refusals are billed. Categories also include `cyber`.
- Opt-in `fallbacks` (beta) re-runs refused requests on another model at that model's rates; `default` mode needs header `server-side-fallback-2026-07-01`. Not supported on Message Batches.
- The SDK ships refusal-fallback middleware for client-side retry on a fallback model.

### Thinking blocks and prefix check

- If code edits `system`, `tools` or an earlier message and then replays a Fable 5.2, Mythos 5.2 or Haiku 5.5 thinking block, the request returns 400. Fable 5.2 and Mythos 5.2 enforce this for every account; Fable 5.1 only for accounts created on or after Aug 31, 2026.
- Blocks only work in the account that produced them; the API silently drops other models' blocks. Fable 5.2 reads other models' blocks; no other model reads Fable 5.2 blocks (dropped, request succeeds).
- Header `thinking-binding-controls-2026-08-01` adds `input_transformations` in the response (entry type `thinking_mismatch_allowed`) and `thinking.block_binding.prefix_mismatch_behavior`.

### Message threads (server-side state)

Header `message-threads-2026-08-12`. Each later request sends only new messages: smaller requests, lower time to first token. A thread expires 5 minutes after its last request and is deleted within 1 hour of last use. Available on Claude API, Claude Platform on AWS, Google Cloud (Anthropic managed) and Microsoft Foundry. Max request size for Messages and Token Counting rose from 32 MB to 128 MB on the first-party API (Oct 28, 2026).

### Compaction

Beta header `compact-2026-09-04`. Send top-level `compaction`; the API returns a signed `compaction` block summarizing the messages, which you send first on later requests in place of them. You choose when to compact; it can run in the background; recent turns can be kept verbatim. Python v1 SDK removed the tool runner's client-side `compaction_control`. Context editing (clearing old tool results near token limits) is a separate beta.

### Advisor tool and task budgets

- Advisor (header `advisor-tool-2026-03-01`): cheaper executor plus stronger advisor, so most tokens are generated at executor rates. Cap advisor output with `tools[].max_tokens`.
- Pairing: every executor accepts Fable 5.2 as advisor. A Fable 5.2 or Mythos 5.2 executor accepts only Fable 5.2 or Mythos 5.2. Sonnet 5.5 rejects Opus 4.8, Opus 4.7 and Sonnet 5 as advisors. Wrong pairs return 400.
- Task budgets (header `task-budgets-2026-03-13`; Opus 4.7 and 4.8): advisory token budget for a whole agentic loop; the model sees a running countdown.

### Server tools

- Web search and fetch support dynamic filtering (code filters results before they reach context). `web_search_20260318` and `web_fetch_20260318` add `response_inclusion` to drop consumed result blocks from the response.
- `code_execution_20260120` (REPL persistence; minimum for programmatic tool calling), `code_execution_20260521` (90-second per-cell limit disclosed). No beta header. Web fetch can be disabled org-wide in Console (then 400).

### Measuring usage and cost

- Usage and Cost Analytics API (header `analytics-usage-cost-2026-08-24`) at `/v1/organizations/analytics/usage` and `/cost`; filter and group by model, workspace, API key, user. Old Usage and Cost API is legacy but supported.
- Responses carry `anthropic-workspace-id` and `usage.speed`. Console Usage and Cost pages group by API key; rate-limit charts show caching rates; the Rate Limits API lets admins query limits.
- Admin API: `client.organization` / `ant organization`, reads an admin key from `ANTHROPIC_API_KEY`.

### SDK versions

- Each SDK major sends one API version by default. For API version 2026-10-21: Python 2.x, TypeScript 1.x, C# 13.x, Go 2.x, Java 3.x, PHP 1.x, Ruby 2.x, ant CLI 2.x. New SDKs are Apache 2.0 with more breaking changes.
- Latest: ant 2.10.0, Python 2.10.0, TypeScript 1.10.0, C# 13.10.0, Go 2.11.0 (module path `/v2`), Java 3.10.0, PHP 1.10.0, Ruby 2.10.0. List: https://platform.claude.com/docs/sdk-versions.json. Check with `anthropic.__version__`.
- Overriding the `anthropic-version` header manually is warned to cause wrong types.

### Retries and timeouts

- SDKs retry connection errors, 408, 409, 429 and >=500 twice by default with short exponential backoff.
- Default timeout 10 minutes (Python). TypeScript scales it dynamically up to 60 minutes with large `max_tokens`. Timed-out requests are retried, so a hung request can cost about 3 attempts.
- Python: `Anthropic(max_retries=0)` or `client.with_options(max_retries=5)`; `timeout=20.0` or `httpx2.Timeout(...)`; raises `APITimeoutError`. TypeScript: `maxRetries`; `APIConnectionTimeoutError`.
- Large `max_tokens` without streaming: the SDK raises (Python `ValueError`, TypeScript error) if a non-streaming request is expected to exceed about 10 minutes. `stream=True` or an explicit `timeout` disables the check. `messages.stream(...)` accumulates (`get_final_message()`); `create(stream=True)` uses less memory. SDK sets TCP keep-alive.

### Python SDK HTTP layer

- Uses `httpx2`, not `httpx`. A custom `http_client` must be httpx2 (use `DefaultHttpxClient` / `DefaultAsyncHttpxClient`), else `TypeError`.
- Tools patching `httpx` (OpenTelemetry `HTTPXClientInstrumentor`, Sentry, respx, pytest-httpx) do not see SDK requests unless you call `httpx2.alias_httpx()` before anything imports httpx.
- Async throughput: `pip install "anthropic[aiohttp]"` and `AsyncAnthropic(http_client=DefaultAioHttpClient())`. Python 3.10+. On the async client, `.with_raw_response` results need `await response.parse()`.

### Middleware

Python `Anthropic(middleware=[fn])` with `def mw(request, call_next) -> response`. Uses: logging, custom retries, request annotation, fallback-model retry. Order as listed; client-level runs before per-request; a custom HTTP client sees requests after all middleware. Managed Agents middleware sees only your SDK client's Managed Agents calls, not model calls inside the agent loop. Messages API: Available; Managed Agents: Beta.

### ant CLI

- Input: typed flags, piped YAML/JSON on stdin (flags win), or `@file` (binaries auto-base64; `@file://` text, `@data://` base64). Stdin documents can name any readable file, so trust the source.
- Output: `--transform` (GJSON path, per item on lists), `-r/--raw-output`, `--transform-error`/`--format-error`. List endpoints auto-paginate; `--format jsonl` for pipes; `--debug` shows HTTP exchange with keys redacted. Beta resources live under `beta:` and auto-send the right `anthropic-beta` header.

```
ant messages create --model ... --max-tokens 1024 --message '{role: user, content: "..."}'
ant beta:agents list --transform id --raw-output | head -1
```

### CLI auth

- `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN` in the environment overrides every profile, so `--profile` switching still uses the env credential. `ant auth status` shows which credential and workspace won (do not script against its exit code).
- `ant auth login` is for local use; CI, servers and containers should use Workload Identity Federation.
- Workspace-scoped token per profile: `ant auth login --profile other-ws`, `ant profile activate other-ws`, or `ANTHROPIC_PROFILE`. Admin: `ant auth login --profile admin --scope "org:admin"` (separate profile). Keys not scoped to a workspace need `ANTHROPIC_WORKSPACE_ID` or `--workspace-id` (header `anthropic-workspace-id`).
- `ant auth print-credentials --access-token` gives a bearer token for curl (Authorization header, not `x-api-key`).

### OpenAI compatibility layer

Base URL `https://api.anthropic.com/v1/`. Prompt caching not supported; `strict` for function calling ignored; thinking not returned; no OpenTelemetry spans. Meant for testing and comparison, not cost-sensitive production. Use the native API for caching, PDF, citations and thinking. `tool_choice` `required` or a named function also 400s on the models in the breaking-changes table.

## Gotchas that cause silent waste or failure

- Cache reads are not a flat 0.1x anymore; Opus 5.5 and Sonnet 5.5 read at 0.05x, and Fable/Mythos 5.1 and 5.2 at 0.025x, so large stable prefixes pay off most there.
- OpenAI compat path has no caching and ignores `strict`: you pay full input every call.
- Opus 4.6 `speed: 'fast'` does not error; it silently runs at standard speed and price. Check `usage.speed`.
- Env `ANTHROPIC_API_KEY` beats `--profile`: runs land in the wrong workspace or key.
- Diagnostics header alone stores no fingerprint; include the `diagnostics` object every turn.
- Editing history or system prompt, then replaying a thinking block, 400s on Fable/Mythos 5.2 and Haiku 5.5.
- Hung long non-streaming request plus 2 default retries is about 3x the wait; stack app-level retries on top and it multiplies.
- Python SDK: passing an `httpx` client raises `TypeError`; httpx mocks stop intercepting.
- Thinking tokens bill as output but may be hidden (`display: omitted`); read `output_tokens_details.thinking_tokens`.
- Legacy `temperature=0`, prefill and `budget_tokens` 400 on newer models; omit them.

## Recipes

Log the request ID for any failed or odd request:

```python
msg = client.messages.create(...)
print(msg._request_id)  # public despite underscore, from request-id header
raw = client.messages.with_raw_response.create(...)
raw.headers.get("request-id"); msg = raw.parse()
```
Enable SDK logging with env `ANTHROPIC_LOG=debug|info` (TypeScript levels: debug, info, warn default, error, off; debug logs bodies).

Cut retry cost and hangs:

```python
client = Anthropic(max_retries=0)                      # if you retry elsewhere
client.with_options(max_retries=5).messages.create(...)
with client.messages.stream(...) as s: s.get_final_message()   # large max_tokens
```

Bulk work at 50%: build `{custom_id, params}` requests, submit a batch, poll until `processing_status == 'ended'`, iterate `client.messages.batches.results(batch_id)`.

Central cost logging or refusal fallback: add SDK middleware once instead of editing every call site.

## Disputed or unverified

- Disputed claims: 0.
- Still single-reader: `tool_choice` and thinking restrictions per model (define-tools.md and thinking.md are the current pages), and the refusal billing categories. Price table, cache read multipliers and the Nov 30, 2026 Opus 4.8 fast mode removal now match about-claude/pricing.md and fast-mode.md.
- The top-level `cache_control` value shape is not in the release note; prompt-caching.md and the example above use `{"type": "ephemeral"}`.

## Sources

- https://platform.claude.com/docs/en/release-notes/overview
- https://platform.claude.com/docs/en/cli-sdks-libraries/overview
- https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python
- https://platform.claude.com/docs/en/cli-sdks-libraries/middleware
- https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk
- https://platform.claude.com/docs/en/cli-sdks-libraries/cli/using
- https://platform.claude.com/docs/en/cli-sdks-libraries/cli/authentication
- https://platform.claude.com/docs/sdk-versions.json
