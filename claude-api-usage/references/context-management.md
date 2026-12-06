# Context management: compaction, context editing, context windows, token counting

## What this covers

- Keeping long chats and agent loops inside the context window and cheap: server-side compaction (two systems), context editing (clearing tool results and thinking), window sizes and overflow, and the free token counting endpoint.
- Tag legend: no tag = checked against the docs. [not stated in docs: ...] and [inference: ...] mark anything the docs do not settle (none remain in this file).
- Base URL for all sources: https://platform.claude.com/docs/en/build-with-claude/

## Recognize the opportunity

- Agent loop whose input tokens grow every turn from big file reads, searches or web results: see "Context editing" and recipe 3.
- Chat or agent nearing the window, hand-written summarization code, or "prompt is too long" 400s: see "Compaction" and "Context windows and overflow".
- Cost dashboard reads only `usage.input_tokens`/`usage.output_tokens` and spend looks low after enabling compaction: see gotcha 1.
- Cache read rate drops after each compaction or after enabling tool clearing: see "Prompt caching interactions".
- Migrating from a pre-4.7 model and the bill or context usage jumps with no prompt change: see "Token counting" (tokenizer).
- Old code with a `context-1m` beta header, or budgeting Haiku 5.5 with long prompts: see "Context windows and overflow".
- Runaway agent with no cost ceiling: see recipe 5.
- Agent forgets recent code, an image, or a mid-conversation instruction after compaction: see recipe 2 and gotchas 5, 6.
- Pre-flight routing or budget checks that fail on web search, fetch or MCP requests: see "Token counting".

## Compaction: two systems

Compaction replaces older turns with a server-written summary. Two distinct systems exist, with different beta headers. They cannot be combined on one request (`compaction` cannot be combined with `context_management`).

| | On-demand | Threshold |
|---|---|---|
| Beta header | `compact-2026-09-04` | `compact-2026-01-12` |
| Parameter | top-level `compaction={"type": "summarize"}` | `context_management.edits=[{"type": "compact_20260112", ...}]` |
| When it runs | You decide; separate request | Automatically inside the request that reaches the threshold |
| Response | lone compaction block, `stop_reason: "compaction"` | compaction block in the normal response content |
| Keep recent turns | Yes (you choose the cut) | No |
| Background | Yes | No |
| Kept thinking | Supported | Not supported (strip thinking or use `drop_block`) |

Choosing a mode: the docs say "Use on-demand compaction wherever it is available." Use on-demand when your app controls timing, cannot pause for a summary inside a request, or must keep recent turns and thinking. Use threshold when you want the API to manage context inside ordinary requests with one parameter. Use your own summarizer only if you already have one. Check on-demand model support via Models API `capabilities.compaction`.

Server-side compaction is preferred over the SDK `compaction_control` parameter (deprecated in the TypeScript and Ruby SDKs, removed in Python v1.0).

### Threshold compaction

- Header `compact-2026-01-12`, edit type `compact_20260112`. Default trigger 150,000 input tokens; `value` must be at least 50,000. `input_tokens` is the only supported trigger type.
- Fields: `trigger:{type:'input_tokens', value:N}`, `pause_after_compaction:false`, `instructions:null`. `instructions` replaces the default summarization prompt entirely.
- Append `response.content` (including the compaction block) to messages each turn; the API drops everything before the block.

```python
response = client.beta.messages.create(
    betas=["compact-2026-01-12"],
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=messages,
    context_management={"edits": [{"type": "compact_20260112"}]},
)
messages.append({"role": "assistant", "content": response.content})
```

### On-demand compaction

- Send the conversation with `compaction={"type": "summarize"}` and header `compact-2026-09-04`. The response is a lone compaction block with `stop_reason: "compaction"`.
- The header must be sent on the compaction request and on every later request that carries the block.
- Keep the block exactly as returned (signature included). Put it FIRST in messages and remove exactly the summarized messages. Exactly one compaction block per request.
- `instructions` up to 16,384 characters.
- `count_tokens` ignores the `compaction` parameter.

```python
response = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    betas=["compact-2026-09-04"],
    messages=history,
    compaction={"type": "summarize"},
)
```

When to trigger: estimate next-request size as last response `input_tokens + output_tokens`, plus `cache_read_input_tokens` and `cache_creation_input_tokens` when prompt caching is on (with caching, `input_tokens` counts only tokens after the last cache breakpoint), or use the token counting endpoint. The conversation must already fit the window to be compacted, so compact before the window is hit.

### Cost facts

- The request's own model writes the summary: "There is no option to use a different (for example, cheaper) model for the summary." Compaction is an extra billed, rate-limited sampling step, so on Opus/Fable-class models you pay that model's rates. The deprecated SDK `compaction_control` did allow a different model.
- SDK `compaction_control`: `context_token_threshold` default 100,000. With server tools (web_search, code execution) it miscounts: `cache_read_input_tokens` accumulates across internal calls (example 63,000+270,000+1,400=334,400 vs real ~63,000), so compaction fires far too early.

## Context editing

Server-side clearing by rule; client history stays unmodified, no sync needed.

### Tool result clearing

- Edit `clear_tool_uses_20250919`, beta header `context-management-2025-06-27`.
- Defaults: `trigger` 100,000 input_tokens (or tool_uses), `keep` 3 tool uses, `clear_at_least` none, `exclude_tools` none, `clear_tool_inputs` false. Oldest cleared first; placeholder text replaces results.
- Response reports `context_management.applied_edits` with `cleared_tool_uses` and `cleared_input_tokens`.

```python
context_management={"edits": [{
  "type": "clear_tool_uses_20250919",
  "trigger": {"type": "input_tokens", "value": 30000},
  "keep": {"type": "tool_uses", "value": 3},
  "clear_at_least": {"type": "input_tokens", "value": 5000},
  "exclude_tools": ["web_search"]
}]}
```

### Thinking block clearing

- Edit `clear_thinking_20251015`. `keep={type:'thinking_turns', value:N>0}` or `'all'`; N counts the turn in progress. When combining strategies, list `clear_thinking_20251015` first in `edits`.
- Defaults WITHOUT the strategy are per model: Opus 4.5+, Sonnet 4.6+, Haiku 5.5+ and all Fable/Mythos keep all prior thinking; Opus 4.1 and earlier, Sonnet 4.5 and earlier, Haiku 4.5 and earlier keep only the current turn.
- Including the strategy without `keep` forces `{type:"thinking_turns", value:1}` on every model, even those whose default keeps all. Set `keep` explicitly if code spans model classes.

## Prompt caching interactions

- Clearing tool results invalidates the cached prefix. Set `clear_at_least` so each clearing frees enough tokens to justify the cache rewrite; if it cannot clear that many, the strategy is not applied. You pay cache write costs each time content is cleared; later requests reuse the new prefix.
- Thinking clearing: keeping thinking preserves the cache; clearing invalidates it at that point.
- Compaction: put a `cache_control` breakpoint at the end of the system prompt so a compaction only rewrites the summary cache entry, not the system prompt. Optionally add `cache_control: {"type": "ephemeral"}` on the compaction block itself to cache the summary.

```json
"system": [{"type": "text", "text": "You are a helpful coding assistant...", "cache_control": {"type": "ephemeral"}}]
```

## Gotchas that cause silent waste or failure

1. Usage undercount. With the compaction beta on, top-level `input_tokens`/`output_tokens` exclude the compaction sampling step. Sum `usage.iterations` (entries of type `compaction` and `message`) for true billed tokens. Every response includes iterations even without compaction; on on-demand compaction requests the top-level fields are zero.
2. Round-trip 400s. Send compaction blocks back unmodified. In Python use `client.beta.messages` and `to_dict()`/`model_dump(exclude_none=True)`: plain `model_dump()` adds `text: null` and `citations: null` and gives 400 "Extra inputs are not permitted". Other error codes: `compaction_block_misplaced` (block not first, or wrong messages removed), `compaction_signature_invalid`, `compaction_content_mismatch`.
3. Silent swap mistakes (no error): omitting the block from a later request (Claude gets no summary), or leaving summarized messages after the block (sent again, so no token savings). On preserved-thinking models each mistake also invalidates thinking.
4. Tools defined. The summarization step may call a tool instead of writing a summary, giving a compaction block with `content: null` (on-demand: `stop_reason: "tool_use"`). `pause_after_compaction` also returns null content; keep the original messages then. Fix by setting `instructions`, for example:
   `Summarize the transcript inside <summary></summary> tags. Include relevant information in the summary for continuing the task in the next context window. Do not call any tools while writing this summary; respond with text only.`
5. Lost content. Images, documents, `container_upload` blocks and fetched URLs in summarized messages are gone; restate or re-upload what later turns need. Mid-conversation `role:'system'` messages in the summarized range are summarized too, so their instructions and per-message effort stop applying; restate in a system message after the next user turn. Do not send `output_config.task_budget.remaining` with compaction (400).
6. Missing summary. An on-demand compaction call can return HTTP 200 with empty `content` and still bill; check `stop_reason` first:
   - `max_tokens`: resend larger (it caps the whole call including thinking; allow several thousand).
   - `model_context_window_exceeded`: shorter `instructions` or fewer messages.
   - `tool_use`: instruct no tools.
   - `refusal`/`end_turn`: continue without a summary.
   - 529 `compaction_unavailable`: retry.
   - The compaction request rejects `stop_sequences`, `output_config.format`, `tool_choice` any/tool, and a trailing unresolved tool call.
7. Thinking prefix check. On Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5, reinserted pre-compaction turns fail the thinking prefix check (400 "bound to a different conversation"). Options: strip `thinking`/`redacted_thinking`; send `thinking.block_binding.prefix_mismatch_behavior: "drop_block"` (needs beta header `thinking-binding-controls-2026-08-01`; on Sonnet 5.5 and Haiku 5.5 only with `thinking {type:'adaptive'}`); or do not reinsert turns. Dropping thinking can raise output tokens. With API-written on-demand summaries, kept thinking stays valid only if system and tools are unchanged and kept turns are sent unmodified.
8. Changing system or tools with kept thinking. Compact the whole conversation first (keep no turns), or append changes in messages. To carry mid-conversation tool changes across a block, send beta `inline-tools-2026-09-15` on the compaction request and every request with the block; without it the block lacks `tool_changes` and nothing carries over. A restated system message must sit directly after the new user message, never between kept turns.
9. SDK compaction_control with server tools fires early (see Cost facts).
10. Cache hit collapse after enabling tool clearing with a low `trigger` or no `clear_at_least` (see Prompt caching interactions).
11. Context rot: accuracy and recall degrade as token count grows, so curate context with compaction or clearing instead of filling the window. Agents can get worse late in a session while still under the limit.

## Recipes

### 1. Add threshold compaction to a loop
Use the threshold snippet above; append `response.content` each turn. Add a system-prompt `cache_control` breakpoint. Sum `usage.iterations` for cost.

### 2. Keep the last N turns verbatim (on-demand)
Send only older messages in the compaction request, then put the returned block first followed by untouched recent turns. No parameter selects kept turns; you choose the cut. Cut where no tool call is open (call and result on the same side), after a reply and before the next user message. Kept turns return at full length, so keeping more frees less room.

```python
split = -2 * KEEP_TURNS
older, recent = history[:split], history[split:]
# compaction request carries only `older`
history = [{"role": "assistant", "content": summary.content}, *recent]
```

### 3. Clear old tool results and save facts first
Use the clearing edit above with `clear_at_least`. Pair with the memory tool `memory_20250818` so Claude is warned near the threshold and saves key results to memory first:

```python
tools=[{"type": "memory_20250818", "name": "memory"}],
context_management={"edits": [{"type": "clear_tool_uses_20250919"}]}
```

### 4. Run compaction in the background (on-demand)
Run the compaction request in a thread while the conversation continues. Record the message count sent; never edit history meanwhile; start while the window still has room for arriving turns. On arrival replace only the first N messages the request held; keep later turns after the block. One pending compaction at a time. It counts against rate limits and needs two concurrent requests. Swap before the next request so thinking stays valid. The PHP SDK is synchronous so cannot do this.

```python
history[:sent] = [{"role": "assistant", "content": summary.content}]
```

### 5. Total token budget on an agent run (threshold)
Use `pause_after_compaction` with a counter. Estimate = `n_compactions * trigger threshold`; pause returns `stop_reason: "compaction"`. Docs example: trigger 100_000, budget 3_000_000.

```python
if response.stop_reason == "compaction":
    n_compactions += 1
    messages.append({"role": "assistant", "content": response.content})
    if n_compactions * TRIGGER_THRESHOLD >= TOTAL_TOKEN_BUDGET:
        messages.append({"role": "user", "content": "Please wrap up your current work and summarize the final state."})
```

### 6. Preview savings without live traffic
`count_tokens` accepts `context_management` and returns `input_tokens` after editing and `context_management.original_input_tokens` before. Use beta header `context-management-2025-06-27` for clearing and `compact-2026-01-12` for threshold compaction. For compaction it applies existing blocks but never triggers a new one.

```python
print(f"Original tokens: {response.context_management.original_input_tokens}")
print(f"After clearing: {response.input_tokens}")
```

## Context windows and overflow

| Item | Value |
|---|---|
| 1M-token window, default, no beta header | Fable/Mythos 5.x, Opus 4.6+/5.x, Sonnet 4.6/5/5.5, Haiku 5.5, Mythos Preview |
| 200k window | other models (e.g. Sonnet 4.5) |
| Output | up to 128k tokens (on the 1M models) |
| Images or PDF pages per request | up to 600 (100 on 200k models); request size limits may bite before the token limit |
| Long-context price | standard, except Haiku 5.5: prompts over 100,000 tokens cost more |

- Cached prefixes still count toward the window.
- Overflow: if input alone exceeds the window the API returns 400 `invalid_request_error` "prompt is too long". On Claude 4.5+ models, input + `max_tokens` beyond the window is accepted and generation stops with `stop_reason: "model_context_window_exceeded"`. Older models return a validation error unless beta header `model-context-window-exceeded-2025-08-26` is sent.
- Thinking tokens: part of `max_tokens`, billed as output (once, when generated), count toward rate limits and the window. On models that keep prior thinking (Opus 4.5+, Sonnet 4.6+, Haiku 5.5, Fable, Mythos) kept blocks are re-billed as input each turn; otherwise stripped automatically. Override with thinking block clearing. Tool-use turns must return the full unmodified thinking block with signature.
- Context awareness: only Sonnet 5, Sonnet 4.6, Sonnet 4.5 and Haiku 4.5 get injected tags: `<budget:token_budget>` in the system prompt and `<system_warning>Token usage: X/Y; Z remaining</system_warning>` after tool calls. Never send these tags yourself. Opus 4.7+, Sonnet 5.5, Haiku 5.5, Fable and Mythos models get none; use explicit task budgets (beta) for budget-aware behavior.

## Token counting

- `count_tokens` is free, subject to RPM limits: Start 5,000, Build 10,000, Scale 20,000.
- It errors with `invalid_request_error` on server tools (the advisor tool is the one allowed), the MCP connector, and url/file image or document sources. Send images and PDFs as base64 to count them.
- It returns an estimate, ignores prompt caching (`cache_control` has no caching effect in a count request), and system-added tokens are not billed.
- Tokenizer: Claude 4.7 and later models and Claude Mythos Preview use a newer tokenizer that produces approximately 30 percent more tokens for the same text (relative to models before Opus 4.7). The token-counting page states that Fable 5.2, 5.1 and 5 and Mythos 5.2, 5.1 and 5 share it and count the same prompt identically; the model migration guides and overviews carry the same statement for the other 4.7+ models. The figure is approximate and content-dependent; the Opus 5.5 migration guide gives about 1x to 1.35x. Sonnet 4.6 and earlier use the previous tokenizer. Billing reflects the new tokenizer. Recount prompts with the target model ID, counting the same request on current and target model and comparing `input_tokens`, before estimating cost or context fit.

## Checks against the docs

- Tokenizer model list and the "30 percent" figure: build-with-claude/token-counting.md says approximately 30 percent more tokens than earlier models, content-dependent; the Opus 5.5 migration guide gives roughly 1x to 1.35x.
- Compaction beta headers: `compact-2026-09-04` for on-demand compaction, `compact-2026-01-12` for threshold compaction, `context-management-2025-06-27` for context editing.
- Verified in the compaction, context-editing, context-windows and token-counting pages: usage accounting through `usage.iterations`, same-model summarizer, cache breakpoint advice, keep-recent-turns cut rule, background compaction, lost content, thinking-token accounting, context awareness model list, count_tokens RPM limits (Start 5,000, Build 10,000, Scale 20,000), and the count_tokens preview.

## Sources

- https://platform.claude.com/docs/en/build-with-claude/compaction
- https://platform.claude.com/docs/en/build-with-claude/compaction-threshold
- https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand
- https://platform.claude.com/docs/en/build-with-claude/compaction-keep-recent-turns
- https://platform.claude.com/docs/en/build-with-claude/compaction-background
- https://platform.claude.com/docs/en/build-with-claude/compaction-thinking-blocks
- https://platform.claude.com/docs/en/build-with-claude/context-editing
- https://platform.claude.com/docs/en/build-with-claude/context-windows
- https://platform.claude.com/docs/en/build-with-claude/token-counting
