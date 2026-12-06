# Message Batches, batch results and count_tokens

## What this covers

- Creating a Message Batch (`POST /v1/messages/batches`), reading its results (`.jsonl` stream), and counting tokens before sending (`POST /v1/messages/count_tokens`).
- Cost-relevant plumbing: asynchronous bulk runs, `service_tier: "batch"` in usage, cache usage fields, cache-miss diagnostics, thinking-token breakdown.
- Source pages are API reference pages. They contain no prices, discount percentages, rate limits or lifecycle guide, so no pricing figures appear here.
- Tags: [not stated in docs: ...] marks what the docs do not settle and [inference: ...] marks a claim that is not in the docs. Everything else was checked against the docs listed under Sources.

## Recognize the opportunity

- A large offline workload (evals, backfills, bulk classification, many-subagent fan-out) runs as thousands of synchronous calls: see "Batch limits and lifecycle" and "Batch recipes".
- Thousands of requests share a long system prompt, tool list or document, yet `cache_read_input_tokens` is 0 on every result: see "Prompt caching in batches".
- Cache creation tokens keep reappearing for the same prefix: see "Prompt caching in batches" and "Cache diagnostics".
- Cost dashboards show small `input_tokens`, or output cost far exceeds visible response length: see "Usage accounting".
- Prompt size is guessed with chars/4, requests fail on context overflow, or cost is estimated by sending real requests: see "count_tokens".
- Agents with dozens of tools show a large fixed `input_tokens` on every call: see "count_tokens" (defer_loading).
- Batch code zips results by position, reads only `result.message`, or retries by matching error text: see "Batch results".
- Hard-coded model strings like `claude-sonnet-4-5` in configs, tests or batch jobs: see "Model IDs".
- Every call runs at default or high effort: see "Effort and thinking".
- Agent web research with unbounded search or fetch loops: see "Server tool controls".

## Batch limits and lifecycle

| Item | Value | Status |
|---|---|---|
| Requests per batch | `minItems` 1, `maxItems` 100000 | confirmed |
| Size cap | 256 MB, whichever of 100,000 requests or 256 MB is reached first | confirmed (batch-processing guide; the create page states only the 100,000 request limit) |
| Processing time | up to 24 hours; starts immediately on creation | confirmed |
| Typical completion | most batches complete within 1 hour (not guaranteed) | confirmed (batch-processing guide) |
| `expires_at` | 24 hours after creation; unfinished requests expire | confirmed |
| Results availability | downloadable for 29 days after `created_at` (not `ended_at`); after that the batch can still be viewed but results cannot be downloaded | confirmed (batch-processing guide) |
| `custom_id` | pattern `^[a-zA-Z0-9_-]{1,64}$`, minLength 1, maxLength 64, unique within the batch | confirmed |

MessageBatch fields: `archived_at`, `cancel_initiated_at`, `ended_at`, `expires_at`, `results_url`. After archiving, results become unavailable. Download and persist results promptly; do not plan to re-read `results_url` days later.

`custom_id` rules: file paths, URLs and text keys with dots, slashes or spaces fail the pattern, as do keys over 64 characters. Hash or slug the key and keep a local map. The page says `custom_id` is "useful for matching results to requests, as results may be given out of request order". It does not say it is the only way, but joining on it is the practical approach.

### Polling

- `processing_status`: `in_progress` | `canceling` | `ended`.
- `request_counts`: only `processing` is live. `succeeded`, `errored`, `canceled` and `expired` stay at zero until the entire batch ends. A progress bar reading `succeeded` mid-run shows 0.
- `results_url` is null until processing ends. Read it only after `ended`.
- Counts sum to the batch total.

### Attribution headers on batch creation

- `anthropic-version` (the sample request uses `2026-10-21`, not the older `2023-06-01`).
- `anthropic-workspace-id` (e.g. `wrkspc_...`): needed only for credentials that span multiple workspaces. Use workspaces to separate batch spend.
- `anthropic-user-profile-id`: applies to every request in the batch. A request whose `user_profile_id` body field conflicts with the header is errored.

## Batch results

- `GET /v1/messages/batches/{message_batch_id}/results` streams `.jsonl`: one object per request, with `custom_id` and `result`.
- Order is not guaranteed to match the request order. Join on `custom_id`, never by index or line number.
- `result.type` is one of `succeeded`, `errored`, `canceled`, `expired`. Only `succeeded` carries a message.
- `errored` carries `error.type` (`invalid_request_error`, `authentication_error`, `billing_error`, `permission_error`, `not_found_error`, `rate_limit_error`, `timeout_error`, `api_error`, `overloaded_error`) and `request_id`.
- Branch on `error.type`, never on message text. The docs say wording can change.
- Collect `errored`, `canceled` and `expired` by `custom_id` and resubmit them in a new batch.
- A `max_tokens` stop is a `succeeded` result with truncated output, not an error. Check `stop_reason` on every succeeded result.

### stop_reason values to handle

`end_turn`, `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal`, `model_context_window_exceeded`.

- `pause_turn`: a long-running turn was paused; provide the response back as-is in a subsequent request to continue. An agent loop that stops on `pause_turn` truncates work.
- `refusal` adds `stop_details` `{type: "refusal", category}` with category `cyber`, `bio`, `frontier_llm`, `reasoning_extraction` or `general_harms`.
- `reasoning_extraction` fires when the prompt asks the model to reproduce its internal reasoning in the response text (for example "show your chain of thought"). Use adaptive thinking instead.

## Usage accounting

- Total input tokens = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`. `input_tokens` alone understates prompt size.
- `cache_creation` splits into `ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`.
- `usage.service_tier`: `standard` | `priority` | `batch` | `null`. Aggregate it to verify bulk work was served on `batch`. Handle null when aggregating.
  - Request-side `service_tier` is `auto` (default) or `standard_only`. Priority Tier needs a capacity commitment, and the service-tiers page says commitments are no longer available for purchase. For most accounts the useful signal is whether `usage.service_tier` equals `batch`.
- `usage.output_tokens_details.thinking_tokens` is the part of output tokens spent on reasoning (at most `output_tokens`). `output_tokens` stays the inclusive billed total. Thinking text may be summarized, so visible thinking understates the real count.

## Prompt caching in batches

- Batch requests accept the full Messages parameters, including `cache_control` (top-level or per block). `ttl` is `"5m"` or `"1h"`, default `5m`. The two TTLs are reported separately in usage.
- Top-level `cache_control` automatically applies a marker to the last cacheable block in the request. No per-block placement is needed. Also available in `count_tokens`.
- `max_tokens` minimum in the create schema is 0, and the page says 0 populates the prompt cache without generating a response.
  - This does not apply inside a batch. The batch-processing and prompt-caching guides say `max_tokens: 0` is not supported in Message Batches (it returns a validation error); each batched request needs `max_tokens` of at least 1, because a cache entry written during batch processing would likely expire before the follow-up request runs. The schema's minimum of 0 is the general Messages minimum.
- Warm-up recipe (prompt-caching guide FAQ): send a batch with a single request carrying the shared prefix with a 1-hour cache block (`max_tokens` >= 1), monitor it until it completes, then submit the rest. Cache hits in batches are best-effort because requests run concurrently and in any order.
- Use `1h` for batches: the prompt-caching guide says it is typically better than the 5-minute cache because batch requests commonly take between 5 minutes and 1 hour to complete. [inference: the same reasoning for non-batch agent loops with more than 5 minutes between requests is not stated in the docs.]
- Check all three input fields to confirm the cache works; a persistently zero `cache_read_input_tokens` means no hits.

## Cache diagnostics

- Request: `diagnostics: {previous_message_id: "<msg_id>"}` (maxLength 256). Pass `null` on the first turn to opt in.
- Response: `diagnostics.cache_miss_reason.type` is one of `model_changed`, `system_changed`, `tools_changed`, `messages_changed`, `previous_message_not_found`, `unavailable`.
- `cache_missed_input_tokens` is carried only by `model_changed`, `system_changed`, `tools_changed` and `messages_changed`. The other two carry only a type.
- `cache_miss_reason: null` means the diagnosis is still pending. The whole `diagnostics` object is null when no diagnostics were supplied, on the first turn, or when no divergence was detected.
- `model_changed` also fires when speed differs. `tools_changed` includes added, removed or reordered tools. `messages_changed` means earlier entries changed. `unavailable` covers a match on model, system and tools where other parameters differ (`thinking`, `tool_choice`, `context_management`, `output_config`, `output_format`, active beta headers).
- Every turn must include the `diagnostics` object to opt in; the fingerprint is stored only for requests that include it.
- Cache diagnostics is listed for the Claude API only (the availability table shows no other cloud platform) and is not available in Managed Agents. [not stated in docs: whether `diagnostics` is accepted inside a batch request.]

Keep model, system and tools byte-stable and only append messages. Triggers for misses: tool lists built from unordered sets or maps, timestamps in the system prompt, switching model or speed mid-conversation, toggling thinking per call.

## count_tokens

- `POST /v1/messages/count_tokens` returns `{"input_tokens": N}` for messages + system + tools (including images and documents) without creating a message.
- Accepts `model`, `messages`, `system`, `tools`, `thinking`, `tool_choice`, `output_config`, `speed`, `cache_control`.
- Use it to size prompts, check cache-eligibility size and budget before spending. The summary describes it as a free pre-flight estimator.
- It counts tool definitions. Pass the same `tools` and `system` as the real call to measure true overhead.
- A tool with `"defer_loading": true` is left out of the initial prompt and loaded only when returned via `tool_reference` from tool search. Large tool lists can dominate `input_tokens`.

## Effort and thinking

- `output_config.effort`: `low` | `medium` | `high` | `xhigh` | `max`. Lower effort cuts token use, latency and cost.
- Not every model supports every level. `xhigh` is not listed for Mythos Preview, Opus 4.6 and Sonnet 4.6 (`max` is). Default is `medium` on Opus 5.5 and Haiku 5.5, `high` on the others. At `xhigh` or `max`, `thinking: disabled` (Opus 5, Haiku 5.5) and `between_tools` (Sonnet 5.5) return 400, and a large `max_tokens` is advised.
- `thinking.type`: `enabled` (with `budget_tokens`), `adaptive`, `disabled`, `between_tools`. `budget_tokens` must be at least 1024 and less than `max_tokens`; thinking tokens count toward `max_tokens`. `display`: `summarized` | `omitted`.
- Support varies by model (thinking page, per-model table). `enabled` with `budget_tokens` returns 400 on Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2, Mythos 5.2 and also Opus 4.7 and 4.8; Mythos Preview, Opus 4.6 and Sonnet 4.6 still accept it (extended thinking). `adaptive` is accepted on all current models. `between_tools` is accepted only on Sonnet 5.5, at effort `high` or below. `disabled` returns 400 on Opus 5.5, Sonnet 5.5, Fable 5.2 and Mythos 5.2; Haiku 5.5 accepts it only at effort `high` or below. `display` is invalid with `disabled` and `between_tools`.
- A small `max_tokens` with thinking gives truncation (`stop_reason: max_tokens`) or 400 on `budget_tokens`.

## Gotchas

- Fast mode (`speed: "fast"`): not available with the Batch API; the batch-processing guide lists `speed` as unsupported and including it returns a validation error, though the create schema still lists the field. Elsewhere some models need beta header `fast-mode-2026-02-01`. Changing speed or model breaks the cache prefix (`model_changed`).
- Prefill (final assistant message) returns 400 on models that do not support it. Use structured outputs or instructions instead.
- Images over the maximum size are silently downscaled by default. Set `transformations.oversized_image` to `"error"` to get a 400 with the maximum fitting dimensions, and pre-scale yourself. Poor OCR or off computer-use coordinates can come from silent downscaling.
- `output_config.format` with `{type: "json_schema", schema}` constrains output. A tool's `strict: true` guarantees schema validation on tool names and inputs. Together they remove parse-and-retry loops.
- `metadata.user_id`: opaque identifier (uuid or hash), maxLength 512, no name, email or phone number.
- Container skills: `maxItems` 20 per request; `skill_id` maxLength 64.
- Tools take `allowed_callers`: array of `"direct"`, `code_execution_20250825`, `code_execution_20260120`, `code_execution_20260521`. Using code execution as the caller keeps intermediate tool results out of context.

## Server tool controls

Tool versions: `web_search_20260318`, `web_fetch_20260318` (also `20260309`, `20260209`, `20250910` for fetch).

- `max_uses`: caps tool calls per request, on all listed search and fetch versions (minimum 1).
- `max_content_tokens`: web_fetch only, approximate, does not apply to binary content such as PDFs.
- `allowed_domains` / `blocked_domains`: scope results; cannot be used together on web_search.
- `use_cache: false`: bypasses the fetch cache. Only on `web_fetch_20260309` and `web_fetch_20260318`. Set false only when the user wants fresh content or the source changes rapidly; it adds latency.
- `response_inclusion: "excluded"`: only on the `20260318` search and fetch versions. Drops the nested `server_tool_use` and result pair only when a completed `code_execution` call in the same turn consumed it. Direct or paused calls are returned in full.

## Model IDs

- Current IDs: `claude-fable-5-2` (most ambitious work), `claude-opus-5-5` (long-running agents), `claude-sonnet-5-5` (coding and agents), `claude-haiku-5-5` (fastest, high-volume).
- `claude-sonnet-4-5` and `claude-sonnet-4-5-20250929`: retired on the Claude API on November 30, 2026, so requests return an error; migrate to `claude-sonnet-5-5`.
- `claude-mythos-preview`: deprecated 2026-06-09 per about-claude/model-deprecations.md, retirement date "to be announced" (the batch API schema text says June 30, 2026, which the deprecations page does not confirm). Migrate to `claude-mythos-5`; do not assume it is already retired or still available.
- `claude-mythos-5-2` is listed as current with no deprecation notice. The deprecations page shows it Active, with retirement not sooner than November 9, 2027.

## Batch recipes

Request shape (create page schema): each entry has a `custom_id` and `params` with normal Messages parameters (`model`, `max_tokens`, `messages`, top-level `cache_control`, `output_config`, and so on).

```json
{"custom_id": "doc-0001", "params": {"model": "claude-haiku-5-5", "max_tokens": 1024, "output_config": {"effort": "low"}, "cache_control": {"type": "ephemeral", "ttl": "1h"}, "messages": [{"role": "user", "content": "..."}]}}
```

The `cache_control` object follows the create schema (`type: "ephemeral"`, optional `ttl` of `"5m"` or `"1h"`). The page shows field definitions rather than a full batch-entry sample, so this entry is assembled from the schema.

Result handling skeleton (field names from the results page; control flow is illustrative):

```python
retry = []
for line in results_jsonl:
    r = json.loads(line)
    cid, res = r["custom_id"], r["result"]
    if res["type"] == "succeeded":
        msg = res["message"]
        if msg["stop_reason"] == "max_tokens":
            retry.append(cid)          # truncated, not an error
        tier = msg["usage"].get("service_tier")   # expect "batch"
    else:                               # errored | canceled | expired
        retry.append(cid)               # resubmit in a new batch
```

Cache-diagnostics opt-in fragment:

```json
"diagnostics": {"previous_message_id": "msg_..."}
```

Image strictness fragment:

```json
"transformations": {"oversized_image": "error"}
```

## Left to re-check

- [not stated in docs: whether `diagnostics` (cache diagnostics) is accepted inside a batch request.]
- [inference: using `1h` TTL for non-batch agent loops that exceed 5 minutes between requests.]

## Sources

- https://platform.claude.com/docs/en/api/messages/batches/create
- https://platform.claude.com/docs/en/api/messages/batches/results
- https://platform.claude.com/docs/en/api/messages/count_tokens
- https://platform.claude.com/docs/en/build-with-claude/batch-processing
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics
- https://platform.claude.com/docs/en/api/service-tiers
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://platform.claude.com/docs/en/build-with-claude/thinking
- https://platform.claude.com/docs/en/build-with-claude/fast-mode
- https://platform.claude.com/docs/en/about-claude/model-deprecations
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool
