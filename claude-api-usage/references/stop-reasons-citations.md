# Stop reasons, refusals, fallbacks and citations

## What this covers

- How to read and react to each Messages API `stop_reason`: `end_turn`, `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal`, `model_context_window_exceeded`.
- How classifier refusals are structured and billed, and how to recover: server-side `fallbacks`, SDK middleware, or a manual retry with fallback credit.
- Refusals in streams, batches and subagents.
- Source-grounded citations from `document` blocks (plain text, PDF, custom content) and from `search_result` blocks for RAG.
- Evidence status: every claim here comes from one reader of the Anthropic docs (status reader-only, none independently re-verified). No claim was found disputed. Refusal billing is dated "as of September 2026" in the docs and may change.

## Recognize the opportunity

- Agent or batch outputs are silently empty, `output_tokens` is 0, dashboards show no errors: refusals are HTTP 200. See "Refusal rules" and "Gotchas".
- Cost report shows charges on requests that returned empty content, or a retry loop re-sends a refused request: see "Refusal billing" and "Retry recipes".
- Hand-rolled retry on a large cached prompt after a refusal: use fallback credit (see "Fallback credit").
- Agent prompts or tool schemas with a `reasoning`, `scratchpad` or `<thinking>` field, and benign tasks refuse: see "reasoning_extraction".
- Orchestrator or subagent code calling the API from tool handlers: `fallbacks` does not carry over (see "Gotchas").
- Message Batches with some `succeeded` results that are empty: see "Batches".
- Agent loop returns `end_turn` with empty content after tool results, or 400 in mixed server and client tool loops: see "tool_use and empty end_turn".
- web_search or code_execution agents return partial answers or end on a `server_tool_use` block: `pause_turn`.
- Truncated JSON or partial tool input: `max_tokens` on a `tool_use` block.
- Code sets `max_tokens` near context size and guesses input size: `model_context_window_exceeded`.
- Prompts say "quote the supporting passage" in RAG or document Q&A: replace with citations (output-token savings).
- Repeated Q&A over the same long document or RAG context at full price: `cache_control` on the cited block.
- Extraction pipeline wants JSON schema plus source attribution: citations conflict with structured outputs.
- A custom retrieval tool returns plain strings and answers lack sources: `search_result` blocks.

## Stop reasons: what to do

| stop_reason | Meaning | Reaction |
|---|---|---|
| `end_turn` | Normal finish | If empty (2-3 tokens, no content), see "tool_use and empty end_turn" |
| `max_tokens` | Cut off at the limit | Raise `max_tokens` or continue; if last block is an incomplete `tool_use`, retry with higher `max_tokens`, do not execute it |
| `stop_sequence` | A stop sequence matched | Normal |
| `tool_use` | Client (or server) tool call | Reply with a user message of only `tool_result` blocks |
| `pause_turn` | Server-tool loop hit its iteration limit | Echo response back and call again (see recipe) |
| `refusal` | Classifier declined | Branch on `stop_reason`; retry on a fallback model; reset context if not retrying |
| `model_context_window_exceeded` | Hit the context window before `max_tokens` | Response is valid but truncated |

- Streaming: `stop_reason` is null in `message_start` and appears only in the `message_delta` event (`event.delta.stop_reason`). No other event carries it. Refusal `stop_details` also arrives on `message_delta`.

### max_tokens
- Continuation pattern: re-send with the partial assistant text plus a user message "Please continue from where you left off.", up to a max-attempts cap.
- Truncated `tool_use` input is incomplete: retry the whole request with a higher `max_tokens`.

### tool_use and empty end_turn
- A `tool_use` response needs one user message containing only `tool_result` blocks, one per `tool_use` block, with the same `tools` array.
- Extra content after the results ends the turn. With an unresolved server tool it returns 400 `invalid_request_error`. Messages seen: "`web_search` tool use with id ... was found without a corresponding `web_search_tool_result` block" and "but no `web_search` tool was provided" (dropping the server tool definition on resume also 400s). Send extra input as a separate user message after the turn completes.
- Programmatic tool calling: also pass the response's container id.
- Empty `end_turn` (exactly 2-3 tokens, no content) usually follows text added right after `tool_result` blocks, or re-sending Claude's completed response unchanged. Fixes: no text after `tool_result`; do not retry with the empty response; as a last resort add a continuation prompt ("Please continue") in a NEW user message.

### pause_turn
- Arises only from server-tool loops (web search, code execution); the default limit is 10 iterations per request. Client `tool_use` never produces it.
- Continue by appending the response content unchanged as an assistant message, then call again. If `response.container` exists, pass its id back or files from earlier in the turn are lost. Cap the continuation loop (docs example `max_requests=5`).

```python
messages.append({"role": "assistant", "content": response.content})
# pass container=container_id on the next call when response.container exists
```

### model_context_window_exceeded
- Lets you request a large `max_tokens` without computing input size, then treat this stop reason as "truncated".
- No beta header on Sonnet 4.5 and newer. Earlier models need beta header `model-context-window-exceeded-2025-08-26`.
- The SDK types it only under the beta namespace (`client.beta.messages`).
- Python SDK requires streaming for `max_tokens` above about 21k (docs example uses 20000).

## Refusal rules

- A refusal is HTTP 200 with `stop_reason == "refusal"`. Error-rate and 5xx monitoring never sees it. Emit separate events for refusals and for fallback-served responses (`usage.iterations[].type == "fallback_message"`) and alert on the gap.
- `stop_details`: `type` `"refusal"`, `category` (`cyber`, `bio`, `frontier_llm`, `reasoning_extraction`, `general_harms`, or null), `explanation` (unstable text; display it, do not parse; may be null), optional `recommended_model` (only when `fallbacks` was set). `stop_details` is null for all other stop reasons. Branch on `stop_reason`, not on content or category.
- Benign cyber, life-science and ML work can trigger `cyber`, `bio`, `frontier_llm` or `general_harms`.
- Discard partial output from a mid-stream refusal. Usage metrics are still returned.
- Without retrying on another model you must reset the conversation (remove or rephrase the triggering turn, or clear history). Continuing without a reset produces continued refusals.
- Managed Agents: a refused turn ends and the session goes idle. Check `stop_details.type` or `stop_reason.type` on `session.status_idle` (`stop_reason.type` can be `end_turn`).
- Re-sending a refused request unchanged to the same model usually yields another refusal and may be billed. Retry on a fallback model, and keep using it for later turns of the conversation. Models covered: Fable 5.2/5.1/5, Opus 5.5/5, Sonnet 5.5, Haiku 5.5.

### Refusal billing

| Category | Billed when refusal arrives before any output |
|---|---|
| `cyber` | No |
| `bio` | Yes |
| `frontier_llm` | Yes |
| `reasoning_extraction` | Yes |
| `general_harms` | No |
| null | No |

- Mid-stream refusals bill input plus output already streamed at normal rates. Billing uses the rates of the model that ran. Set "as of September 2026".
- Repeated refused retries in a loop burn money on the billed categories.

### reasoning_extraction
- Triggered by prompts that ask the model to write its reasoning into the output: `<thinking>`/`<reasoning>`/scratchpad sections, `reasoning`/`thinking`/`trace` JSON or tool-input fields, running logs of reasoning. Check system prompts, skills and tool descriptions too.
- No recommended fallback and it is billed. Change the prompt rather than retry. Ask for a short explanation, or use adaptive thinking with `display: "summarized"`.

## Fallback options

| Option | Use when | Notes |
|---|---|---|
| Server-side `fallbacks` | Claude API or Claude Models on Google Cloud (Anthropic managed); beta | One request, one response; credit applied automatically |
| SDK middleware | Any platform with an Anthropic SDK; Bedrock, Foundry; Haiku 5.5 | Client-wide, applies credit automatically |
| Manual retry | Hand-rolled code | Must redeem fallback credit yourself |

Never use middleware and server-side fallbacks on the same request.

### Server-side fallback
- Set `fallbacks="default"` plus beta header `server-side-fallback-2026-07-01`. The API retries a classifier decline on the model Anthropic recommends for that category. For categories with no recommended fallback, the refusal stands.
- CLI: `--fallbacks default --beta server-side-fallback-2026-07-01`.
- Header values: `server-side-fallback-2026-07-01` (supports `"default"` and explicit list) or `server-side-fallback-2026-06-01` (explicit list only). Any other `server-side-fallback-*` value makes `fallbacks` return 400. Update earlier preview request/response shapes together with the header.
- Detect fallback via `usage.iterations` type `fallback_message` and `response.model`.

```python
response = client.beta.messages.create(
    model="claude-fable-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello, Claude"}],
    fallbacks="default",
    betas=["server-side-fallback-2026-07-01"],
)
```

- Named chain: `fallbacks=[{"model": "claude-opus-4-8"}]`, up to three entries tried in order. Each must be distinct, a permitted target of the requested model (`allowed_fallback_models` on the Models API with the beta header), and the request must be valid for every model named. Each entry may override `max_tokens`, `thinking`, `output_config`, `speed` for that attempt only.
- `thinking` `{"type":"between_tools"}` is accepted only by Sonnet 5.5. Under the 2026-07-01 header a Sonnet 5 fallback auto-sets thinking disabled with display omitted.
- Only a safety-classifier decline triggers fallback. Rate-limit, overload or server errors on the requested model are returned as-is. If the fallback model is rate limited or overloaded, no fallback attempt occurs and the refusal is returned with `stop_details.recommended_model`. Every attempt counts against its own model's rate limits: size the fallback model's limits for expected refusal volume.
- Sticky routing: after a conversation falls back, later requests with `fallbacks` go straight to the fallback model (saves a predictably declined attempt). Retained about 1 hour, scoped to the organization, keyed by a content hash of the conversation prefix, best-effort (code must tolerate the requested model being retried). Such turns have no `fallback` content block; identify via `fallback_message` in `usage.iterations` and the response `model` field.

### Echoing fallback responses back
Send assistant content back as received, with these rules:
- Keep the fallback block exactly where it appeared; omitting or moving it can get the request rejected.
- Keep `text` blocks.
- Drop `thinking`, `redacted_thinking`, `connector_text` and client `tool_use` blocks that precede the final fallback block.
- Keep `server_tool_use` before it only if paired with its result.
- Blocks after the final fallback block are kept.

### Streaming with fallback
- The retry happens on the same stream. A pre-output decline makes time-to-first-byte include the declined attempt (`message_start` waits for the fallback attempt).
- A mid-output decline closes the open block, inserts a fallback block, and the fallback continues with only the partial text blocks as context. Non-streaming mid-output declines omit the declined partial output.
- A refusal while a tool-use block is still open on the stream is returned directly, not retried.
- Read the serving model from the fallback block's `to.model` and the final `message_delta` `usage.iterations`, because `message_start` names the requested model for mid-output declines.

### Client-side middleware

```python
client = Anthropic(
    middleware=[BetaRefusalFallbackMiddleware([{"model": "claude-opus-4-8"}])],
)
state = BetaFallbackState()  # share one per conversation; used via client.beta.messages
```

- Retries refused requests down your list, splices streams, and sends `fallback-credit-2026-07-01` automatically. A shared `BetaFallbackState` pins follow-ups to the accepting model. If all models refuse, the final refusal is returned (no exception).
- Required for Haiku 5.5, which has no server-side fallback.

### Fallback credit (manual retries)
- A manual retry on a fallback model writes that model's prompt cache in full, which costs more than reading an existing cache. On a large cached prompt (long system prompt, big documents) that doubles cache-write cost after every refusal.
- Redeem fallback credit on every retry you build: beta header `fallback-credit-2026-07-01`, token field `stop_details.fallback_credit_token`. Send the body unchanged (exact match required, do not strip thinking blocks).
- Claude Haiku 5.5 refusals carry no fallback credit. Batch refusals never mint credits.

### Batches
- `fallbacks` is not supported on Message Batches (the item returns an errored result).
- A refused batch item returns `result.type: "succeeded"` with `stop_reason: "refusal"` and never includes a `fallback_credit_token`. Counting only errored results as failures misses them.
- Collect refused items and resubmit on a fallback model as a new batch or direct requests. If a refused item used `thinking` `{"type":"between_tools"}`, omit it or use a value the fallback accepts. Thinking blocks in histories can be left or stripped.

## Gotchas that cause silent waste or failure

- Refusals are HTTP 200; error monitoring misses them. Billed categories (`bio`, `frontier_llm`, `reasoning_extraction`) cost money even with zero output.
- `reasoning_extraction` can be triggered by your own prompt or tool schema, and has no fallback.
- `fallbacks` does not carry over to model calls made from inside tool execution (subagents). Configure fallback on every request path (retry handlers, error recovery, background workers), per request, not via ambient global state. A single turn can yield several refusals (agent plus subagents): budget retries per request, not per turn or session.
- Wrong beta header date gives 400 on `fallbacks`.
- Fallback does not cover 429/529/server errors; refusals reappear under load if the fallback model lacks capacity.
- Mixing middleware and server-side fallback on one request is unsupported.
- Text after `tool_result` blocks causes empty `end_turn`, and a 400 with unresolved server tools.
- `stop_reason` read from `message_start` is always null when streaming.
- Citations combined with `output_config.format` (or deprecated `output_format`) return 400. A "JSON only" prompt can suppress citations with no error (see below).
- Search result citations are disabled by default; mixing enabled and disabled results errors.

## Citations

### Why use them
- `cited_text` does not count toward output tokens and is not counted as input tokens when passed back in later turns. It can replace prompt-based quoting ("quote the supporting passage"), which inflates output tokens.
- Citations are parsed by the API, so pointers into your documents are guaranteed valid. Citation count and presence per field are not guaranteed.
- Enabling citations adds a slight input-token increase (system prompt additions, chunking).

### Document block citations
- Set `citations: {"enabled": true}` on each `document` block. Enabled on all or none of the documents in a request.
- Plain text and PDF documents are auto-chunked into sentences. Custom content documents (`source.type: "content"`) get no extra chunking, so you control granularity (bullets, transcripts, RAG chunks). For RAG chunks: plain text docs let Claude cite sentences inside; custom content docs give no further chunking.
- Scanned PDFs without extractable text are not citable. Image citations are unsupported.

| Citation type | Indexing |
|---|---|
| `char_location` | 0-indexed chars, exclusive end |
| `page_location` | 1-indexed pages, exclusive end |
| `content_block_location` | 0-indexed blocks, exclusive end |

- `document_index` is 0-indexed across all document blocks in the whole request. `title` is length-limited; use `context` for metadata (not citable).
- Responses split into multiple text blocks, only some carrying citations. Streaming delivers each citation as a `citations_delta` in `content_block_delta`, appended to the current text block's citations list.
- Not available for the citations document feature in Managed Agents; eligible for ZDR (excluding Covered Models) and HIPAA.

### Citations with structured outputs and JSON prompts
- `output_config.format` / `output_format` with citations: 400.
- Prompts demanding only JSON can make a citation request succeed with few or no citations.
- Per-field citations recipe: ask for one `field: value` line per field, cite each line, then parse in code (read text blocks in order, split at newlines, attach block citations to the lines they touch). Verify each field has a value and at least one citation.

### Caching cited sources
Citation blocks in responses cannot be cached, but source documents can. Put `cache_control` on the top-level document block (same for `search_result`). See the prompt-caching page for minimum lengths.

```json
"citations": {"enabled": true},
"cache_control": {"type": "ephemeral"},
```

## Search results for RAG

- Return `search_result` blocks from a custom tool (method 1) or place them top-level in user messages (method 2) to get `search_result_location` citations.
- Shape: `type`, `source` (any stable string, URL or `kb://article-1234`), `title`, `content[]` of text blocks.
- Citations are disabled by default: set `citations.enabled` true on every result. All results in a request share one setting; mixing errors. If the web search tool is in the same request, citations must be enabled on all `search_result` blocks.
- `search_result_index` counts all `search_result` blocks across all messages. Blocks are the minimal citable unit: split content into smaller text blocks for finer citations.
- `search_result` is allowed only in user messages and tool results (assistant messages rejected); text only.
- In a `tool_result`, if any block is a `search_result`, all must be (mixing returns a validation error). Put supporting text inside a result's `content` array, where it becomes citable.
- No hits: return `{"type":"text","text":"No results found."}` rather than raising an error. Return only the most relevant results to avoid context overflow. Use `tool_choice` to force the retrieval tool when retrieval must always run. Cache results with `cache_control` to cut repeat cost.

```json
{
  "type": "search_result",
  "source": "https://docs.company.com/guide",
  "title": "User Guide",
  "content": [{ "type": "text", "text": "..." }],
  "citations": { "enabled": true },
  "cache_control": { "type": "ephemeral" }
}
```

## Disputed or unverified

No claim was marked disputed. All 30 claims are reader-only (single reader of the docs, not cross-checked), so treat as likely but re-check before relying on them:
- Beta header names and dates (`server-side-fallback-2026-07-01`, `server-side-fallback-2026-06-01`, `fallback-credit-2026-07-01`) and model IDs in examples (`claude-fable-5`, `claude-opus-4-8`): re-check on the refusals-and-fallback page.
- Billed-category table: dated "as of September 2026"; re-check the "Refusal billing" section of that page.
- Sticky-routing TTL (about 1 hour) and the three-entry chain limit.
- Beta status of the fallbacks feature and platform availability.

## Sources

- https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback
- https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/handle-streaming-refusals
- https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons
- https://platform.claude.com/docs/en/build-with-claude/citations
- https://platform.claude.com/docs/en/build-with-claude/search-results
