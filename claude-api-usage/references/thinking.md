# Thinking: adaptive, manual, cost and failure modes

## What this covers

- Adaptive thinking on Claude 5-series models and legacy manual extended thinking (`thinking.type: enabled` + `budget_tokens`).
- Per-model matrix: what each model does with no `thinking` field, which `thinking.type` values return 400, and the `display` field.
- Billing (thinking is billed as full output tokens), how to measure it, and the levers that bound it (`effort` soft, `max_tokens` hard).
- Silent waste or failure: cache invalidation, dropped thinking blocks in tool loops, filtered `redacted_thinking`, `max_tokens` truncation, context growth.
- Related 400s: sampling params, forced tool use, prefill, preserved-thinking prefix checks, cross-model block readability.

## Recognize the opportunity

- Output-token bill far above visible reply length, or someone set `display: omitted` expecting savings -> Billing, Cost levers.
- Pipeline migrated 4.x -> 5.x with no code change and output tokens or latency rose -> Defaults per model.
- Cheap classification/extraction calls that should use zero thinking, or a 400 mentioning `thinking.type.disabled` -> Turning thinking off.
- `cache_read_input_tokens` drops to zero after a deploy that varies `effort` or `thinking` per request -> Cache gotchas.
- Agent loops with many tool calls and unbounded per-turn spend -> Cost levers (`max_tokens` is per request).
- Long agent sessions whose input tokens grow faster than visible text -> Context window.
- Streaming UI with a long pause before the first text token -> `display: omitted`.
- Truncated/empty text with `stop_reason: max_tokens` after enabling or upgrading to thinking -> max_tokens gotcha.
- 400s after a model upgrade from `temperature`, `top_p`, `tool_choice`, or prefill -> Request-shape rejections.
- 400 "block is bound to a different conversation" after rewriting system prompts or reordering tools -> Preserved thinking prefix check.
- Router/fallback layers moving a conversation between Haiku/Sonnet/Opus/Fable -> Switching models.
- Code still using `budget_tokens` or the `interleaved-thinking-2025-05-14` header -> Migration recipe.
- Batch jobs hitting the output ceiling or thinking above ~32k per request -> Limits.

## Rules and numbers

### Defaults per model (no `thinking` field)

| Models | Default |
|---|---|
| Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable/Mythos 5.x, Opus 5, Sonnet 5 | Adaptive thinking ON |
| Opus 4.8, 4.7, 4.6, 4.5; Sonnet 4.6, 4.5; Haiku 4.5 | OFF until you set it |

- Omitting `thinking` on a 5-series model means you pay for adaptive thinking.
- `display` default: `omitted` on Fable/Mythos 5.x, Opus 5.5, Opus 5, Sonnet 5.5, Sonnet 5, Opus 4.8, Opus 4.7, Mythos Preview, Haiku 5.5. `summarized` on Opus 4.6, Sonnet 4.6 and earlier.
- With `omitted`, `response.thinking` is an empty string. You still pay for the full thinking tokens.
- Default `effort`: medium on Opus 5.5 and Haiku 5.5, high on most others.

### Turning thinking off

| Model | `thinking: {type: "disabled"}` |
|---|---|
| Opus 5.5, Fable/Mythos 5/5.1/5.2, Mythos Preview | Cannot turn off; disabled returns 400 |
| Sonnet 5 | Works |
| Opus 5, Haiku 5.5 | Works only at effort `high` or below (`xhigh`/`max` -> 400) |
| Sonnet 5.5 | disabled -> 400 at every effort. Use `thinking: {type: "between_tools"}` at effort `high` or below |

- `between_tools` is the lowest thinking setting on Sonnet 5.5. `display` is invalid with `disabled` and `between_tools`, and `between_tools` accepts no other field.
- Check `capabilities.thinking.types.disabled.supported` / `between_tools.supported` via the Models API.
- Sonnet 5.5 with `between_tools` and Haiku 5.5 with `disabled`: 400 at `xhigh`/`max` ("`output_config.effort` ... not supported when thinking is disabled"), and 400 if a per-message `output_config.effort` differs from the level already in effect. To vary effort per turn or run `xhigh`/`max`, use adaptive (omit `thinking`).
- Opus 5 with thinking disabled: tool calls can leak into text or XML tags like `<thinking>` appear in visible text, mostly on tool-heavy work such as search. System-prompt rules telling the model not to think increase leakage. Leaked tool calls never run and stay in history. Re-enable thinking and lower effort instead. Haiku 5.5 with thinking off and JSON output may skip a needed tool call.

### Billing and observability

- Thinking tokens are billed as output tokens at the full amount generated, whether `display` is omitted or summarized. The summary is not charged separately. Omitting reduces latency only, never cost.
- `usage.output_tokens_details.thinking_tokens` shows how much billed output was reasoning. It is <= `output_tokens`, which stays the billing total. Non-reasoning portion ~ `output_tokens` minus `thinking_tokens`.
- When streaming, `thinking_tokens` appears only on the final `message_delta` event.

```json
{"usage": {"input_tokens": 25, "output_tokens": 348, "output_tokens_details": {"thinking_tokens": 312}}}
```

### Cost levers

- No thinking token budget exists on adaptive models. `max_tokens` is the hard cap (thinking plus text, per request). `effort` is soft guidance.
- In a tool loop each request has its own `max_tokens`, so it does not bound the whole turn's spend.
- To cut cost or latency on a thinking workload, lower `effort` first (it scales the whole response including thinking). Pass it at `output_config.effort`, not inside the `thinking` object. Values: `low|medium|high|xhigh|max`. Never pass "adaptive" as an effort value.

| Effort | Behavior |
|---|---|
| `max` | Thinks most readily, no constraint on length |
| `xhigh` | More than high; extended exploration |
| `high` | Default on most models; thinks on most requests that benefit |
| `medium` | May skip thinking for simple queries |
| `low` | Minimizes thinking |

- No level guarantees a thinking block on every request. Follow-up tool-result requests can skip thinking even at `xhigh`/`max`. In a tool loop the first request after new user input carries most reasoning; thinking per request decreases as a conversation grows.

```json
{"model": "claude-opus-5-5", "max_tokens": 4096, "output_config": {"effort": "medium"}, "messages": [{"role": "user", "content": "..."}]}
```

### Display and latency

- Set `display: omitted` when your app does not show thinking: the server skips streaming thinking tokens and sends only the signature, so time-to-first-text-token is faster. Cost is unchanged.
- `summarized` returns summary text. `updates` (beta) returns progress-update text only.
- Thinking text is always a summary from a different model. No `display` setting returns raw chain of thought.

### Limits

| Item | Value |
|---|---|
| Max output tokens 128K | Fable/Mythos 5.x, Mythos Preview, Opus 5.5/5/4.8/4.7/4.6, Sonnet 5.5/5/4.6, Haiku 5.5 |
| Max output tokens 64K | Opus 4.5, Sonnet 4.5, Haiku 4.5 |
| 300K on Message Batches | Beta header `output-300k-2026-03-24`; Opus 5.5/5/4.8/4.7/4.6, Sonnet 5.5/5/4.6, Haiku 5.5. Not Fable/Mythos, 4.5 models, Mythos Preview |
| SDK streaming requirement | `max_tokens` > 21,333 (client-side validation, not an API rule); use `.stream()` + `.get_final_message()` if you need no events |
| Use Batches | Thinking above roughly 32k tokens per request (avoids timeouts and open-connection limits) |
| Context overflow | On Claude 4.5+, input + `max_tokens` over the window is accepted and ends with `stop_reason: model_context_window_exceeded`; earlier models return a validation error. `max_tokens` is strict and includes thinking. Use the token counting API |

### Request-shape rejections (400)

- Sampling: on Fable/Mythos 5.x, Mythos Preview, Opus 5.5, Opus 5, Opus 4.8, Opus 4.7, Sonnet 5.5, Sonnet 5, Haiku 5.5, non-default `temperature`, `top_p` or `top_k` return 400 on every request regardless of thinking. `top_p` default is 0.99 so `top_p: 1` errors; sending both `temperature` and `top_p` errors even at defaults. From API version 2026-10-21 any value returns 400 on every model. Older models: `temperature` and `top_k` are incompatible with thinking; `top_p` allowed 0.95-1.
- Forced tool use (`tool_choice` any or a named tool): Opus 5.5, Sonnet 5.5, Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1 reject it with 400 on every request. Use `tool_choice: auto` with strict tool use or structured outputs, and state in the prompt when to use the tool. On other adaptive models forced tool use works but returns no thinking block. Manual extended thinking supports only `auto` or `none`.
- Prefill: Claude 4.6 and later and Mythos Preview reject a prefilled final assistant turn with 400, thinking or not. Earlier models cannot prefill while thinking is on. Use prompt instructions or structured outputs.
- Reasoning extraction: on Fable 5.2, Fable 5.1, Opus 5.5, Opus 5, Sonnet 5.5, Fable 5, prompts that try to elicit internal reasoning in the text may be refused with `stop_details.category: reasoning_extraction`. Read thinking blocks (`display: summarized`) instead.

### Manual extended thinking (legacy)

- `thinking: {type: "enabled", budget_tokens: N}` is deprecated on Opus/Sonnet 4.6 and returns 400 on Claude 4.7+ and all 5-series models except Mythos Preview. Error text: `"thinking.type.enabled" is not supported for this model`.
- Extended-only models (400 on adaptive): Opus 4.5, Sonnet 4.5, Haiku 4.5.
- `budget_tokens` must be >= 1,024 and < `max_tokens` (except interleaved manual mode). It is a target, not a strict cap. It cannot combine with `max_tokens: 0` cache pre-warming. Start near 1,024 for simple tasks, 16,000+ for complex; above 32k use Batches.
- Interleaved thinking: with adaptive it is automatic, no beta header. In manual mode Sonnet 4.6, Opus 4.5, Sonnet 4.5 need `interleaved-thinking-2025-05-14` (deprecated on Sonnet 4.6); Opus 4.6 manual mode has no interleaving; Haiku 4.5 does not support it. Without it Claude thinks once at turn start and later tool-result steps carry no thinking. In manual interleaved mode `budget_tokens` can exceed `max_tokens`.

### Progress updates (beta)

- On Fable 5.2/5.1, Mythos 5.2/5.1, Opus 5.5, Sonnet 5.5, Fable 5, the model can write a progress update between tool calls as its own thinking block (own signature) just before `tool_use`, counted in `output_tokens` at full length. At most one precedes each tool call and any may be skipped. They appear less at higher effort and in long tool chains.
- `display: updates` with beta header `thinking-display-updates-2026-08-18` returns only these as readable text while reasoning stays empty. Without the header, `updates` gives 400.
- Pass these blocks back unchanged. A truncated turn can end with text "This part of the response was interrupted before it finished."

## Gotchas that cause silent waste or failure

- Prompt cache invalidation: changing thinking config (adaptive/enabled/disabled), `budget_tokens`, or the resolved top-level `effort` invalidates cache breakpoints. Message-level breakpoints always miss on a mode or budget change; effort changes can miss message-level on any model and tool/system breakpoints on Opus 5, Sonnet 5, Fable 5, Mythos 5 and earlier. Docs example: effort medium -> low on Opus 5.5 gave `cache_creation_input_tokens=3546`, `cache_read=0`. Setting a parameter explicitly to its default equals omitting it. Pick one thinking config and effort per conversation. Per-message effort in a `role: system` message inside `messages` (beta) keeps the cache.
- Cache TTL in tool loops: thinking blocks are cached automatically with tool results on the follow-up request even without `cache_control`, and count as input tokens when read. Thinking-heavy steps often outlast the default 5-minute TTL; use the 1-hour cache duration.
- Tool loops: pass every thinking block back complete and unmodified with its `tool_use` block. A whole tool loop is one assistant turn with a single thinking mode. Toggling thinking mid-turn does not error: the API silently disables thinking for that request or strips blocks, and invalidates the cache. Toggle between turns; check responses for thinking blocks.
- `redacted_thinking`: filtering blocks by `type == "thinking"` silently drops `redacted_thinking` and breaks the protocol. Include it (field `data`) unchanged. A modified block returns 400 "thinking or redacted_thinking blocks in the latest assistant message cannot be modified"; the consecutive thinking blocks in the latest assistant message must match the original sequence (no rearranging, editing, partial dropping).
- Do not assume every assistant turn has a thinking block. Adaptive mode never requires one, so histories without thinking, mixed configs or a prior non-thinking session are valid as-is. Parsers indexing `content[0]` as thinking will crash. Manual mode does require the final assistant turn to start with one.
- `max_tokens` truncation: thinking counts toward `max_tokens`, so a budget sized for a non-thinking reply often yields `stop_reason: max_tokens` and a missing text block. Raise `max_tokens` (if the reasoning mattered) or lower effort (if over-thought). `high` and above are more likely to exhaust it. Docs examples use 16000.
- Prompt steering is unreliable on Sonnet 5.5, Haiku 5.5, Fable 5.2: telling the model to think less often does not work (Fable 5.2 kept thinking at medium and above despite an answer-directly instruction). Lower effort instead. Steering is wording-sensitive; measure before shipping. For routine turns on Haiku 5.5 / Fable 5.2 use per-message effort (beta), which also keeps the cache.
- Context growth: on keep-all models (Opus 4.5+ Opus, Sonnet 4.6+ Sonnet, Haiku 5.5, Fable/Mythos) prior-turn thinking blocks stay in context and are billed as input. On last-turn-only models (earlier Opus/Sonnet and all Haiku through 4.5) the API strips older blocks. Override with context-editing strategy `clear_thinking_20251015`. Do not strip blocks yourself.
- Switching models: do not strip thinking blocks. The API drops unreadable blocks without billing them, and a model that can read them still gets them; stripping loses fallback credit. Readability is asymmetric: Haiku 5.5 blocks are read by Opus 5.5, Sonnet 5.5, Fable 5.2, Mythos 5.2; Fable/Mythos 5.2 blocks only by each other; switching from Fable 5.1 down to Opus 5.5 drops reasoning. Sonnet 5.5, Haiku 5.5, Fable 5.2, Mythos 5.2 blocks work only in the producing account or a linked account.
- Preserved thinking prefix check (Fable/Mythos 5.2 and 5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5): editing system, tools or an earlier message makes every following thinking block fail with 400 "The block is bound to a different conversation" (also seen as "Invalid `signature` in `thinking` block"). Retrying the same body does not clear it. Keep history append-only; add instructions via a mid-conversation system message; let server-side context editing or compaction trim. Escape hatch: beta header `thinking-binding-controls-2026-08-01` plus `thinking.block_binding.prefix_mismatch_behavior: "drop_block"`. On Sonnet 5.5 and Haiku 5.5 `block_binding` works only with adaptive thinking.

## Recipes

Disable thinking (Sonnet 5):

```python
response = client.messages.create(
    model="claude-sonnet-5",
    max_tokens=4096,
    thinking={"type": "disabled"},
    messages=[{"role": "user", "content": "Summarize this article in one sentence."}],
)
```

Lowest setting on Sonnet 5.5: `thinking={"type": "between_tools"}` with `output_config={"effort": "high"}` or lower.

Migrate `budget_tokens` to adaptive: remove `budget_tokens`, set `thinking={"type": "adaptive"}`, control depth with `output_config.effort`, remove the `interleaved-thinking-2025-05-14` header.

Audit thinking spend: log `usage.output_tokens_details.thinking_tokens` against `usage.output_tokens` per request (final `message_delta` when streaming).

Cache-friendly effort routing: choose one effort per conversation, or use per-message effort (beta) via a `role: system` message in `messages`.

Long thinking agents: use the 1-hour cache duration; keep `thinking` and `effort` constant; pass all blocks back.

## Disputed or unverified

- [disputed: needs-qualifier] Disabling thinking per model (thinking-5). The per-model disable rules all matched the docs (table at thinking.md lines 81-125, prose 164-200; effort.md line 155). Corrections applied: Mythos Preview also cannot disable (400); Haiku 5.5 per-message effort that differs from the current level also 400s while thinking is off. The claim that `between_tools` rejects `budget_tokens` and `block_binding` with a 400 is not stated verbatim; the page says only that `display` is invalid and `between_tools` "accepts no other field". `block_binding` is documented as working on Sonnet 5.5/Haiku 5.5 only with adaptive thinking (errors.md ~303, compaction-thinking-blocks.md ~196). Re-check the exact 400 for `between_tools` + `block_binding` in thinking.md around line 228.
- Several items above come from a single reader (not double-checked): pricing/cost-control text, effort-level descriptions, prompt steering, tool-loop toggling, redacted_thinking, prefill, max_tokens truncation, context-window overflow, model switching, prefix-check/escape hatch, manual-mode and interleaved details, progress updates, Opus 5 leakage, turn validation, reasoning extraction, effort-with-disabled errors. Treat exact version/model lists as a re-check against the thinking pages before hard-coding.

## Sources

- https://platform.claude.com/docs/en/build-with-claude/thinking
- https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost
- https://platform.claude.com/docs/en/build-with-claude/thinking-troubleshooting
- https://platform.claude.com/docs/en/build-with-claude/extended-thinking
