# Messages API, streaming and structured outputs

## What this covers

- Core Messages API request shapes: stateless history, mid-conversation system messages, prefill removal, sampling-parameter removal, message threads (beta).
- Streaming: SSE event flow, delta types, cumulative usage, `get_final_message`, interrupted-stream recovery.
- Structured outputs: `output_config.format` JSON schema, limits, failure modes, incompatibilities.
- API overview: required headers, request size limits, batch discount, token counting, Models API.
- Evidence status: every claim here came from a single reader of the official docs (status "reader-only"); none was disputed. No second verifier pass.

## Recognize the opportunity

- Code passes `output_format=` or sends `anthropic-beta: structured-outputs-2025-11-13`, or json.loads Claude text with retry loops: see "Structured outputs: rules".
- Intermittent JSONDecodeError in extraction: see "Structured outputs: gotchas" (refusal, max_tokens).
- 400 "Schema is too complex for compilation": see "Schema limits" and "Reducing complexity".
- Latency spike on first call of each schema, or schemas generated per request: see "Grammar cache".
- Agent loop edits the system prompt or injects reminders each turn and loses cache hits: see "Mid-conversation system messages".
- Agent loop switches schemas between turns with `cache_control`: see "Structured outputs and prompt caching".
- Input tokens grow every turn with no `cache_read` tokens: see "Stateless API and message threads".
- Huge history re-sent each turn, slow time to first token: see "Message threads (beta)".
- 400 after a model upgrade from code that ends with an assistant stub like `{`: see "Prefill".
- Shared wrapper or eval harness always sets `temperature=0` and breaks: see "Sampling parameters".
- SDK says streaming is required, or long generations hit HTTP timeouts: see "Streaming: long outputs".
- Long generation dies on a network error and is restarted from scratch: see "Interrupted stream recovery".
- Stalls between stream events during long tool arguments: see "Streaming tool input".
- Offline evals, bulk extraction or classification via synchronous `create()`: see "Batch".
- 413 `request_too_large` with repeated base64 images/PDFs: see "Size limits".
- Raw curl/fetch integration or usage landing in the wrong workspace: see "Headers".
- Hardcoded model allowlists: see "Models API".

## Rules and numbers

### Headers (api/overview)

| Header | Value / note |
|---|---|
| `anthropic-version` | e.g. `2026-10-21` (required) |
| `content-type` | `application/json` (required) |
| auth | `Authorization: Bearer` or `x-api-key` |
| `anthropic-workspace-id` | `wrkspc_...`; required with an API key not scoped to a workspace |

- SDKs set version, content-type and auth automatically.
- Response headers `anthropic-workspace-id` and `request-id` show where usage landed.

### Size limits (first-party)

| Endpoint | Limit |
|---|---|
| Messages, Token Counting | 128 MB |
| Batches | 256 MB |
| Files API | 500 MB |
| Sessions / Agents / Environments | 32 MB |

- Exceeding returns 413 `request_too_large`.
- Partner limits are lower: Bedrock 20 MB, Google-managed 30 MB, others 32 MB.
- Fix: upload recurring large files once via the Files API and reference `file_id`.

### Batch

- `POST /v1/messages/batches`: asynchronous Messages requests at a 50 percent cost reduction; max batch request size 256 MB.
- Structured outputs work in batches. Use for non-interactive evals, extraction and test workloads.

### Token counting

- `POST /v1/messages/count_tokens` counts tokens before sending, to manage cost and rate limits.
- With structured outputs it counts without compiling the grammar.

### Models API

- `GET /v1/models` returns `max_input_tokens`, `max_tokens` and a `capabilities` object per model. Check feature support programmatically instead of hardcoding model lists.
- Pagination there uses `after_id` / `before_id` with `has_more`, not `page` / `next_page`.

### Stateless API and message threads

- The Messages API is stateless: send the full history every request. Earlier assistant turns may be synthetic (not actually from Claude).
- Resending history is where cost accrues; pair with prompt caching or compaction.
- Message threads (beta): the conversation is kept server-side and later requests send only new messages. A thread expires 5 minutes after its last request and is deleted no more than 1 hour after its last use. Listed as giving long-running agents faster time to first token.

### Mid-conversation system messages

- A message with `role: system` placed right after a user turn adds instructions mid-conversation with the same authority as top-level `system`.
- It is appended, so it does not invalidate the cached prefix before it. It cannot be the first entry; use top-level `system` for turn-1 instructions.
- Listed models: Fable 5.2/5.1/5, Mythos 5.2/5.1/5, Opus 5.5, Opus 5, Opus 4.8, Sonnet 5.5, Haiku 5.5.

### Prefill

- Prefilling the assistant turn is not supported on Claude 4.6 and later or Mythos Preview; requests return 400.
- Replace with structured outputs or system-prompt instructions. Prefill is also incompatible with JSON outputs.

### Sampling parameters

- `temperature`, `top_p`, `top_k` are unsupported on Claude 4.7+ and Mythos Preview: a non-default value returns 400.
- Starting with `anthropic-version: 2026-10-21`, any value returns 400 on all models. Omit them.

### Cost levers listed in the features overview

- Prompt caching: 5-minute default, 1-hour option at a higher write price.
- Automatic caching via one top-level `cache_control` field; the breakpoint sits on the last cacheable block and moves forward as the conversation grows.
- Cache diagnostics for misses.
- Batch at half price.
- Effort, and per-message effort (keeps the cache).
- Task budgets via `output_config.task_budget`.
- Tool search, compaction.
- Fast mode: up to 2.5x output tokens/sec at premium pricing.
- Session budgets for Managed Agents.
- The overview is a catalog; details of each live in other pages (not covered by this file's claims).

### Streaming: events

- Order: `message_start`, content blocks (`content_block_start` / `content_block_delta` / `content_block_stop`, each with `index`), one or more `message_delta`, `message_stop`.
- Streams may contain `ping` events and in-stream `error` events (e.g. `overloaded_error`, equivalent to HTTP 529). New event types may be added: handle unknown types gracefully. Do not treat HTTP 200 as success without watching for error events.
- `usage` in `message_delta` is cumulative, not incremental. Do not sum across events (e.g. `message_delta.usage.output_tokens`).

### Streaming: long outputs

- For large `max_tokens` the SDK requires streaming to avoid HTTP timeouts.
- If incremental text is not needed, stream and take the final message: same `Message` object as `create()`.

### Streaming tool input

- `tool_use` deltas arrive as `input_json_delta.partial_json` strings. Accumulate and parse at `content_block_stop`, or use SDK helpers.
- By default the API buffers each key/value until complete, causing pauses. Set `eager_input_streaming` on an individual tool for fine-grained streaming without server-side buffering.

### Streaming thinking

- `thinking_delta` events, then a `signature_delta` just before `content_block_stop`.
- With `display` omitted, thinking text is empty but a `signature_delta` still arrives; `summarized` streams a condensed summary. Other value listed: `updates` (beta).
- Preserve the signature when replaying blocks.

### Structured outputs: rules

- JSON outputs use `output_config.format = {type: "json_schema", schema: {...}}`. No beta header needed.
- Legacy `output_format` is deprecated and needs beta header `structured-outputs-2025-11-13` or returns 400. Python SDK v1.0+ raises TypeError for a dict `output_format`.
- Constrained decoding: output is valid JSON with correct types and required fields, which removes parse-error retries.
- Compatible with: Batch (50 percent discount), token counting (no compilation), streaming, strict tool use.
- Incompatible with: citations (400 error) and message prefill. Not available in Managed Agents.
- Reading results: SDK `client.messages.parse()` with a Pydantic model (Python) or `zodOutputFormat` (TS), then `parsed_output`.

### Schema limits

| Limit | Value |
|---|---|
| Strict tools per request | 20 (non-strict tools do not count) |
| Optional parameters total | 24 (across all strict tool and JSON output schemas) |
| Parameters using union types (`anyOf` or type arrays) | 16 |
| Grammar compile timeout | 180 seconds |

- Exceeding internal grammar limits: 400 "Schema is too complex for compilation".
- Unsupported: recursive schemas; `minimum` / `maximum` / `multipleOf`; `minLength` / `maxLength`; external `$ref`; `minItems` other than 0 or 1; `additionalProperties` other than `false` (must be `false`).
- Regex: no backreferences, lookaround or `\b`.
- Formats listed: date-time, time, date, duration, email, hostname, uri, ipv4, ipv6, uuid.
- SDK helpers move unsupported constraints into the description and validate client-side.

### Reducing complexity

Ordered tips from the docs:

1. Mark only critical tools `strict`.
2. Make parameters required instead of optional (each optional roughly doubles part of the grammar state space).
3. Flatten nesting.
4. Split strict tools across requests or subagents.

### Grammar cache

- First request with a new schema pays grammar compile latency. Compiled grammars are cached 24 hours from last use.
- Changing schema structure (or the tool set when combined with tools) invalidates it; changing only `name` or `description` does not.
- Keep schemas stable across calls; avoid per-request generated schemas.

### Structured outputs and prompt caching

- Changing `output_config.format` invalidates the prompt cache for that conversation thread.
- Structured outputs inject an extra system prompt that costs input tokens.
- Keep the format constant within a cached conversation. Symptom: unexpectedly low `cache_read_input_tokens`.

### Structured outputs and ZDR/HIPAA

- JSON schemas are cached up to 24 hours and do not get PHI protections. Never put PHI in property names, enum/const values or `pattern` regexes. Prompts and outputs are not stored.

## Gotchas that cause silent waste or failure

- Non-conforming output still occurs on `stop_reason: refusal` (HTTP 200, billed, may not match schema) and `stop_reason: max_tokens` (truncated JSON). Check `stop_reason` before parsing; retry `max_tokens` with a higher limit.
- A schema property asking for the model's thinking or step-by-step reasoning can trigger a `reasoning_extraction` refusal. Use a short explanation field; keep real reasoning in thinking blocks.
- Enum/const capitalization is not guaranteed (e.g. first letter after a space may differ), with no error and no `stop_reason` signal. Compare case-insensitively; avoid enums that differ only by case.
- Required properties are emitted before optional ones regardless of schema order. Do not rely on key order.
- `dict` / `Map` / `z.record` fields: `additionalProperties` must be `false`, so they are sent with empty `properties` and Claude can return only `{}` (Python/TS send it; Java/Ruby raise an error). List keys explicitly via nested models, or use an array of `{key, value}` objects.
- Summing `message_delta` usage across events overcounts versus billing.
- Dropping thinking blocks or signatures when rebuilding history breaks replay.
- Tool use and thinking blocks cannot be partially recovered after an interrupted stream.
- Prefill stubs, `temperature` / `top_p` / `top_k`, or `output_format=` left in shared wrappers break on newer models or after bumping `anthropic-version`.
- Citations plus `output_config.format` in one request returns 400.
- Message thread expiry (5 minutes after last request) means idle agents lose the thread.

## Recipes

### Structured output, raw request

```python
output_config={"format": {"type": "json_schema", "schema": {"type": "object", "properties": {"name": {"type": "string"}}, "required": ["name"], "additionalProperties": False}}}
```

### Structured output, SDK parse helper

```python
response = client.messages.parse(model="claude-opus-5-5", max_tokens=1024, messages=[...], output_format=ContactInfo)
print(response.parsed_output)
```

(Snippet as given in the docs for the SDK helper; the raw-API parameter is `output_config.format`, see above.)

### Long output without incremental text

```python
with client.messages.stream(max_tokens=128000, messages=[...], model="claude-opus-5-5") as stream:
    message = stream.get_final_message()
```

TS equivalent: `finalMessage()`.

### Interrupted stream recovery

- Claude 4.5 and earlier: put the partial text in a final assistant message and resume.
- Claude 4.6 and later (no prefill): send a user message containing the partial response plus an instruction to continue. Prompt from the docs: "Your previous response was interrupted and ended with [previous_response]. Continue from where you left off."
- Resume from the last complete text block.

### Replace a retry/parse loop

1. Define the schema (Pydantic / Zod) with required fields.
2. Call `messages.parse()`; read `parsed_output`.
3. Branch on `stop_reason` (`refusal`, `max_tokens`) instead of try/except around `json.loads`.
4. For bulk work, submit through `/v1/messages/batches` for 50 percent off.

## Disputed or unverified

None disputed. All 30 claims are single-reader; none was independently double-checked. Re-check before relying on them in production:

- Model-support list for mid-conversation system messages, and the 4.6+/4.7+ cutoffs for prefill and sampling parameters: https://platform.claude.com/docs/en/build-with-claude/working-with-messages
- Schema limits (20 / 24 / 16 / 180 s) and 24-hour grammar cache: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- Message thread timings (5 minutes / 1 hour) and fast-mode multiplier: working-with-messages and build-with-claude/overview.
- The parse() snippet uses `output_format=` while the API parameter moved to `output_config.format`; confirm current SDK helper naming in the structured-outputs page.

## Sources

- https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- https://platform.claude.com/docs/en/build-with-claude/working-with-messages
- https://platform.claude.com/docs/en/build-with-claude/streaming
- https://platform.claude.com/docs/en/build-with-claude/overview
- https://platform.claude.com/docs/en/api/overview
