# Caching-adjacent: append-only prefixes, mid-conversation changes, preserved thinking, threads

## What this covers
- Keeping a long conversation cheap and valid when instructions, tools, model, or account change mid-session.
- Central rule: treat the request prefix (tools, then system, then messages) as append-only. Any edit to an earlier byte misses the prompt cache and, on preserved-thinking models, invalidates earlier thinking blocks (400 error or extra output tokens).
- Mid-conversation system messages, tool_addition/tool_removal, turn-scoped reminders (clear_at), preserved-thinking prefix checks, model/account switching, message threads, and an orchestration example (journal, fan-out cap, verification wave).
- Prompt caching is opt-in and never on by default.
- Claims marked reader-only had a single reader; confirmed ones passed two checks. Inline tags mark disputed items.

## Recognize the opportunity
- Usage shows `cache_creation_input_tokens` and `cache_read_input_tokens` always 0, or no `cache_control` in the codebase. See "Prompt caching is opt-in".
- System prompt rebuilt each turn (date, mode, branch, loaded files) or tools added/removed between turns; cache hit rate drops after each change. See "Append, never edit" and "Tool changes by reference".
- Harness re-injects the same reminder after every tool result and history grows. See "Turn-scoped messages".
- Sporadic 400 "Invalid `signature` in `thinking` block. The block is bound to a different conversation", or no errors but rising output tokens after editing system/tools/history. See "Preserved thinking".
- Migrating to `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` with `thinking: {type: enabled}`. See "Gotchas".
- Model router, cheap-model delegation, or multi-account failover over one history. See "Switching models and accounts".
- Context trimming code that drops old messages and then hits thinking 400s. See "Trimming history".
- Agent loops of dozens of turns where TTFT grows and the full transcript is re-uploaded each turn. See "Message threads".
- Fan-out of many subagents with no total cap, or restarts from scratch after a crash. See "Orchestration example".
- Batch jobs replaying stored thinking conversations, or token-count estimates that disagree with billing. See "Batches and token counting".

## Core rules and numbers

### Prompt caching is opt-in
- Nothing is cached unless the request carries `cache_control`: the top-level field (automatic caching) or an explicit breakpoint on a block. Without it every request pays full input price for the whole conversation.
- Verify with `cache_creation_input_tokens` and `cache_read_input_tokens`. Below the minimum cacheable prompt length both stay 0 until the conversation grows.

```python
response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    cache_control={"type": "ephemeral"},  # automatic caching
    system="You are a code review assistant. Be concise.",
    messages=[...],
)
```

### Append, never edit system or tools
- Hash order of the prefix: tools, then system, then messages. A hit needs a byte-exact prefix. Editing `system` (even appending a sentence) or `tools` mid-conversation misses the cache for everything after it. A `tools` edit invalidates the whole conversation.
- Instead append a message with role `"system"` at the point the instruction applies (after a user turn). Earlier turns stay identical and still read from cache. Later system messages win over earlier ones and over the top-level `system`.

```json
{"role":"user","content":"Now review the calling code that invokes process()."},
{"role":"system","content":"From now on, every suggestion must include explicit type annotations."}
```

- Place cache breakpoints before the appended system message (end of system, end of tools, or a stable history point). Once sent, the message is stable history: move the breakpoint past it next turn.
- Never edit or remove a sent system message (invalidates cache from that point and, on preserved-thinking models, later thinking). To change guidance append a new message. Consecutive system messages count as one system section. A mid-conversation system message does not create a cache entry by itself.
- Availability: mid-conversation system messages are not available on Claude Sonnet 5. Available on Opus 4.8, Opus 5, Opus 5.5, Sonnet 5.5, Haiku 5.5 and the Fable and Mythos models.

### Placement and trust rules for system messages
- A system message with content must directly follow a user turn (a user turn of tool_result blocks counts) or an assistant turn ending in a server tool result, and must precede an assistant turn or end the array. It cannot be first, and cannot sit between a tool_use and its tool_result: both 400.
- A message with empty content that only sets `output_config.effort` can follow any turn.
- Never put untrusted text (raw tool output, retrieved docs, web content, editable AGENTS.md/CLAUDE.md) in a system message: it gets operator authority. Keep it in tool_result blocks. Phrase relayed user input as a fact ("new input arrived from the user: X"), not an override.

### Tool changes by reference (beta)
- Declare every tool in `tools` up front. Offer or withdraw tools later with a role `system` message holding `tool_addition` / `tool_removal` blocks (`tool: {type: tool_reference, name}`). `tools` never changes, so cache and thinking stay valid. Tools with `defer_loading: true` stay withheld until a `tool_addition` surfaces them.
- Beta header: `inline-tools-2026-09-15` (Claude API, AWS, Google Anthropic-managed, Foundry) or `mid-conversation-tool-changes-2026-07-01` (also Bedrock and Google-managed).
- Tool-change blocks are not accepted right after a paused (`pause_turn`) assistant turn.

```json
{"role":"system","content":[{"type":"tool_removal","tool":{"type":"tool_reference","name":"get_weather"}}]}
```

Define a tool by value (`inline-tools-2026-09-15`): `tool: {type: "tool_definition", definition: {...}}` inside a `tool_addition`, for a tool unknown at the start (custom, Anthropic-defined, or a schema change). Tools and earlier messages stay untouched.
- Keep at least one non-deferred tool in `tools`. If every tool is deferred, 400 unless the header and a `tool_addition` are present, and then one full cache miss.
- Same name with a different definition replaces the earlier one. Reusing a name for a different tool type: 400, `error_code` `tool_name_conflict`.
- Limits (any one returns `available_tools_limit_exceeded`): more than 10,000 deferred tools; more than 10,000 tools defined after the first user message; more than 4 MB (4,194,304 bytes) of definitions or rendered tool text.
- `cache_control` goes on the block or the definition, not both. Computer use and browser use tools cannot be defined this way.

Add an MCP server mid-conversation: list it in `mcp_servers` and append a `tool_addition` with definition `{type: "mcp_toolset", mcp_server_name}`. Send `inline-tools-2026-09-15` and `mcp-client-2026-09-15` on the Claude API.
- `mcp-client-2026-09-15` includes `mcp-client-2025-11-20`; do not send both.
- Responses may start with `mcp_tool_listing` blocks. Send the assistant message back unchanged, keep sending `mcp-client-2026-09-15` on every request that carries one, and do not read `content[0]` blindly. Later requests use the recorded list, not the server. A `tool_addition` never holds a URL or token.

```json
{"role":"system","content":[{"type":"tool_addition","tool":{"type":"tool_definition","definition":{"type":"mcp_toolset","mcp_server_name":"calendar"}}}]}
```

### Turn-scoped messages (clear_at)
- Append a system message with `clear_at: "next_user_message"` after each tool_result message for per-turn nudges. It renders only until a later user message exists, then costs no input tokens while staying in the array, so reminders do not pile up and the prefix is unchanged. A user message holding only tool_result blocks counts as a user message. A message that ends `messages` always renders. Cleared messages add nothing to `usage.input_tokens` or token counts.
- Beta header `mid-conversation-system-clear-at-2026-08-21`; without it `clear_at` is rejected as an unknown field. Values: `"never"` (default) or `"next_user_message"`. On Bedrock InvokeModel put the header in the `anthropic_beta` body array.

```json
{"role": "system", "clear_at": "next_user_message", "content": "Request independent reads in one turn."}
```

- [disputed: needs qualifier] On Claude Sonnet 5.5, do not send a reminder after every tool result: Sonnet 5.5 can ignore your own instructions and reminders that follow every tool result (change-tools-or-instructions.md lines 189, 209; prompting-claude-sonnet-5-5.md line 137). The feature exists only on models that support mid-conversation system messages (not Claude Sonnet 5).
- Resend cleared messages verbatim forever. Rebuilding, dropping or changing `clear_at` counts as editing an earlier message (cache miss; later thinking fails the prefix check).
- Text-only: no `tool_addition`, `tool_removal`, `output_config` or `cache_control`. Put the cache breakpoint on the last block of the preceding user turn. Automatic top-level `cache_control` skips turn-scoped messages when picking a breakpoint.
- An assistant turn does not clear them, only a later user message. No user message may directly follow the turn-scoped message (400). Put all of a round's tool results in one user message, reminders after it. During `pause_turn` or server-side tool loops nothing clears it.

### User input arriving mid-loop
- Most models: relay user text typed during a tool loop as a system message after the tool-result user message.
- Claude Sonnet 5.5 and Haiku 5.5: append it as a `text` block after the last `tool_result` in the same user message; those models can treat a system message right after a tool result as untrusted and ignore it. Keep harness notices in a separate system message, never in the same block as the user's words.
- If the turn used a server tool with no result yet, or programmatic tool calling, the tool-result user message must hold only tool_result blocks; add the text in the next user message.

```json
{"role":"user","content":[
  {"type":"tool_result","tool_use_id":"toolu_01","content":"12 passed, 0 failed"},
  {"type":"text","text":"Also update the changelog before you finish."}
]}
```

### Per-message effort
- A role `system` message can carry `output_config.effort` to change effort partway through (beta; see the Per-message effort page). Effort at request top level (`output_config={"effort": ...}`) needs no beta header and is not part of the prefix, so changing it breaks neither cache nor thinking.

### Preserved thinking and the prefix check
- Models: Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5. Each thinking block is bound to system, tools and every earlier message. If any changes, the block fails the prefix check. Usable blocks stay in context and are billed as input. Like caching, except a change invalidates the thinking after it instead of only missing the cache.
- [disputed: platform scope] Outcome with `prefix_mismatch_behavior` unset (as documented for the Claude API and some cloud platforms, not every platform):

| Model | Unset behavior |
|---|---|
| Fable 5.2, Mythos 5.2, Mythos 5.1 | 400 error |
| Fable 5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5 | possible 400, or no error: stale blocks reach Claude and are billed |
| Opus 5 and other models | no check run |

- Claude Code, claude.ai, Managed Agents and the Agent SDK (stable system prompt) need no change.
- `thinking: {"type": "enabled"}` returns 400 on all seven models. Send `"adaptive"` or omit `thinking` (adaptive is the default).

Three append-only habits:
1. Send each assistant turn back exactly as returned, including thinking blocks with empty text (the signature holds the reasoning). Serializers, filters and custom stream parsers that drop unknown block types, reorder/merge blocks, or skip empty-text thinking break this. SDK stream helpers keep empty thinking.
2. Build `system` and `tools` once per conversation and send that copy every time. Keep each running conversation on the system/tools of its last successful request across releases.
3. Put every update in a new message at the end. Put changed context (date, branch) in its own text block of the next user message, only when it changes, and store what your code adds with that message. Editable instruction files go only in tool_result blocks.

```json
{"role": "user", "content": [
  { "type": "text", "text": "Environment update: the current branch is now release-2." },
  { "type": "text", "text": "Run the tests again." }
]}
```

What counts as a prefix change:

| Does not invalidate | Does invalidate |
|---|---|
| model, effort, max_tokens, tool_choice, metadata, `thinking.display`, JSON formatting or key order, `cache_control` markers | one-word tool-description change; inserting, moving or deleting any earlier message (any role); `system` edits |
| `defer_loading: true` tool nothing has referred to (not in prefix) | a referenced deferred tool changed; toggling `defer_loading` |
| compaction at a token threshold, context editing (change only what Claude reads) | |
| signed URLs that expire, refreshed for the same file | file URL whose fetched bytes change (API compares bytes) |

- If URL content can change, use `file_id` or base64 from the first request. Declare at least one non-deferred tool or the request can 400 naming `defer_loading`.

### prefix_mismatch_behavior and input_transformations
- Beta header `thinking-binding-controls-2026-08-01` adds `thinking.block_binding.prefix_mismatch_behavior` (`"error"`, `"drop_block"`, or unset) and the response array `input_transformations`.
- `"error"`: 400 naming the first invalid block. `"drop_block"`: drops invalid blocks (unbilled) and succeeds; needs `thinking.type` `"adaptive"`; must be sent on every later request (API stores nothing).

```python
thinking={
    "type": "adaptive",
    "block_binding": {"prefix_mismatch_behavior": "drop_block"},
},
betas=["thinking-binding-controls-2026-08-01"],
```

- Monitor silent failures: send the header with the setting unset and log `input_transformations` for `thinking_mismatch_allowed` entries.
- Entry types: `thinking_dropped` + `prefix_binding_mismatch` (yours to fix); `thinking_mismatch_allowed` (billed, yours to fix); `thinking_dropped` + `model_binding_mismatch` or `organization_binding_mismatch` (not yours).
- Setting with thinking disabled or `between_tools`: 400 on every model. Stripping the header but forwarding the setting: 400. Blocks are checked against what their signature recorded, not your previous request. Test builds with `"error"`.
- `drop_block` is a stopgap: Claude can spend more output tokens re-deriving reasoning it cannot read, and dropping invalidates the prompt cache from the first dropped block onward. If something changes every turn the loss repeats every turn. Run evals before relying on it. Fine for existing conversations while fixing a change and for a planned drop after your own summary; stop sending it once invalid blocks are out of history. To remove secrets or injected text, delete thinking by hand (`drop_block` leaves it in stored history).

### Switching models and accounts
- Keep sending the whole conversation when switching model (routers, fallbacks, cost tiering). A thinking block the new model or account cannot read is dropped for that request, not billed, no error, and is read again if you switch back. Do not keep a separate history per model.
- Blocks from Fable 5.2, Mythos 5.2, Sonnet 5.5 and Haiku 5.5 are bound to the producing account (or a linked one); elsewhere silently dropped.
- [disputed: needs qualifiers] The matrix below is labelled "on the Claude API"; the account rule varies by platform (your organization, AWS account, or Google Cloud project; preserved-thinking.md l.55-59, platform table ~l.160). The API may also drop blocks from an account no longer in good standing on Fable, Mythos, Opus 5, Opus 5.5, Sonnet 5.5 and Haiku 5.5.

| Block produced by | Readable by |
|---|---|
| Haiku 5.5 | Fable 5.2, Mythos 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 (not Fable/Mythos 5.1) |
| Sonnet 5.5 | Fable 5.2, Mythos 5.2, Opus 5.5, Sonnet 5.5 (not Haiku 5.5) |
| Opus 5.5 | Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5 |
| Fable 5.2 | Fable 5.2, Mythos 5.2 only |

- After a refusal, fallback models cannot read the refusing model's thinking. A model that does not accept system messages needs them omitted from its requests only, while kept in stored history.
- "Do not strip thinking" has one exception: when removing secrets, personal data or injected text, delete every thinking block after the first occurrence (change-tools-or-instructions.md l.109-117).

### Trimming history without breaking validity
- Thinking must be an unbroken run: leave out the oldest, the newest, or all blocks, never one in between. Blocks with no other block between them in one turn go together.
- If your code summarizes or cuts older turns, remove the kept turns' thinking or send `drop_block`, and cut rarely in large steps.
- To keep recent turns' thinking, use on-demand compaction (start messages with the returned compaction block, remove the messages it summarizes). To clear old tool results use context editing: `context_management` edit type `clear_tool_uses_20250919`, beta header `context-management-2025-06-27`. Shorten or downscale tool results and images before first sending. While a tool call is open, send that turn's thinking back.

### Batches and token counting
- Message Batches: an item leaving `prefix_mismatch_behavior` unset never gets the 400; the API drops invalid blocks, or on the "possible 400" models lets them through silently. An item setting `"error"` resolves as errored. Put `block_binding` in the item's `params.thinking`. Batch items need the same append-only discipline because failures are silent.
- [disputed: scope] Token counting on the Claude API can return the same 400, accepts `prefix_mismatch_behavior` under the same header, leaves dropped blocks out of the count, and returns no `input_transformations`. Source scopes this to the Claude API only; do not generalize to other platforms.

### Message threads (beta)
- Thread parameter keeps the conversation server-side: continue requests send only new messages plus `previous_message_id`. Lowers and steadies time to first token and shrinks requests. It is latency/bandwidth, not token cost: no pricing or rate-limit change.
- Create: `thread: {type: "create"}` with full conversation, system and tools. Continue: `thread: {type: "continue", previous_message_id: <id>}`. Beta header `message-threads-2026-08-12` on every request. SDK helper `client.beta.messages.thread(...)` does this and replays automatically.
- Supported: Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed), Foundry; Fable/Mythos 5.x, Opus 4.5 through 5.5, Sonnet 4.5 through 5.5, Haiku 4.5 and 5.5.

```python
thread = client.beta.messages.thread(
    model="claude-opus-5-5", max_tokens=1024,
    cache_control={"type": "ephemeral"},
    system="You are a support agent for Acme.",
)
thread.send({"role": "user", "content": "Hi!"})
```

- Lifetime: best-effort. Expires 5 minutes after last request; deleted no more than 1 hour after last use. A continue after that returns 404 `error_code` `thread_not_found`; replay the full conversation from your own stored copy in a new create request. Keep your own copy of every message. Each response id can be continued once, and only after `message_stop` when streaming. No API to list, read or delete a thread. The retry of a dropped continue can return `thread_already_continued` or `thread_continue_in_flight`; replay then.
- `thread_not_found` causes: expiry, unstored turn (e.g. tool call cut off by `max_tokens`), fallback-written response, still generating, different org/workspace/user/key, or content the stored conversation cannot take. A thread made with a legacy workspace key stays with that key. After `stop_reason` refusal start a new thread.
- Caching is still manual. Send the same top-level `cache_control` on every request of the thread so each turn reads the earlier conversation and writes the new turn. Max 4 `cache_control` breakpoints per thread request, counting the top-level one; system and tools breakpoints from the create request count again on every continue. Exceeding: 400 `thread_unsupported_request`. Breakpoints cannot move or be removed after sending. When replaying with a new create request, remove breakpoints from earlier messages and keep one on the last block. Nothing caches until conversation + system + tools reach the minimum cacheable length.
- Field rules:

| Class | Fields |
|---|---|
| Create-only (400 on continue, even `null`) | `system`, `tools` |
| Fixed (must match create, else 400 `thread_fingerprint_mismatch`) | `model`, `tool_choice`, `thinking`, `mcp_servers` (except authorization tokens), `context_management`, `output_config`, container skills, top-level `cache_control`, set of `anthropic-beta` values |
| Free | `max_tokens`, `stop_sequences`, `stream`, `metadata`, `service_tier` |

- To change a create-only or fixed field, start a new thread. Changing system or tools also requires removing all `thinking` and `redacted_thinking` blocks from the new create request on preserved-thinking models.
- MCP URLs, tokens and container id are not stored: resend `mcp_servers` and `container` every request. Send `fallbacks` on every request of a thread or none. A continue sends only new messages (resending duplicates or errors). Resume after `pause_turn` with `messages: []`.
- Unsupported with threads: Message Batches (item ends `invalid_request_error`), token counting (400; count the full conversation), compaction and on-demand compaction (400 on `compaction` or `compact-2026-09-04` block), context editing except `clear_thinking_20251015` with keep `"all"`, HIPAA-ready orgs, orgs with inference hooks. Not ZDR eligible; held in memory only, encrypted, deleted within 1 hour. To compact, start a new thread from your own summary.
- `error.details.unsupported` values: `context_management`, `cache_control`, `fallbacks`, `hipaa`, `inference_hooks`. For an unrecognized value send the full conversation without `thread`. SDK option `unsupported_request_behavior=continue_unthreaded` sends unthreaded after a failed replay. A fallback-written response is not stored; replay with a new create.

### Orchestration example (journal, fan-out, verification)
- Journal: key each subagent result by SHA-256 of its prompt in a local JSON file, return recorded result on a hit, write atomically (temp file + `os.replace`, under a lock). An interrupted run recomputes only unfinished subtasks. Dedupes across runs, not within one wave. Use a durable multi-writer store in production. Failed subagents degrade to an error string; a journal write failure must not lose the computed result. Delete the file to start fresh. Per-request timeout (`REQUEST_TIMEOUT_SECONDS = 600` in the example) stops a dropped connection stalling the run.

```python
key = hashlib.sha256(prompt.encode()).hexdigest()
cached = _load_journal().get(key)
if cached is not None:
    return cached
result = compute()
```

- Fan-out caps in the example: `MAX_CONCURRENT` 10, `MAX_TOTAL_SUBTASKS` 200, `MAX_SUBAGENT_TURNS` 15, `MAX_MAIN_TURNS` 30. Size subtasks by concern, not per line or file (about ten for a few-hundred-line module). Enforce budget across the whole session, not per call (refuse above a hard cap). A single request can spawn many subagent conversations, multiplying token use; subagents inherit the main loop's effort.
- Second adversarial verification wave refutes each result, defaulting to refuted when uncertain.
- Gate the mode behind an explicit on-signal and an exit notice so trivial turns stay solo. Mode reminders are plain role system messages after the user turn: full text once on entry, a one-line refresher every `TURNS_BETWEEN_REFRESHERS = 10` user turns, an exit notice when off. Top-level `system` stays static so the cache holds.
- Handle `pause_turn` by continuing; drop a truncated (`max_tokens`) assistant message before the next turn. The example's bash runs unsandboxed: add sandboxing and a hard session-wide cap before production.

## Gotchas that cause silent waste or failure
- No `cache_control` anywhere means zero caching and full price every turn.
- One reworded sentence in a tool description misses the cache for the entire conversation (`tools` is hashed first).
- On Fable 5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5 a changed prefix may silently pass: stale thinking is billed with no error. Log `input_transformations`.
- Date or mode text in `system` flips the prefix at midnight (or on any toggle), invalidating thinking and cache. Build `system` once; state changes in the newest user message.
- Sonnet 5.5 and Haiku 5.5 can ignore user words in a system message right after a tool result; use a text block after the last tool_result.
- A turn-scoped message is never part of a cache key and cannot carry `cache_control`, yet must be resent byte-for-byte or later thinking fails the prefix check.
- Removing thinking yourself is the only way to lose reasoning permanently; switching models never errors on thinking.
- `drop_block` left on globally hides a bug and re-pays cache and reasoning each turn.
- Threads do not cache for you; they are not ZDR eligible; Batches, token counting, compaction and most context editing are unsupported with them. Treat a thread id as disposable, not durable state.

## Disputed or unverified
Four claims were disputed; qualifiers are applied inline above.
- Turn-scoped reminders (clear_at): re-check change-tools-or-instructions.md l.189, 209 and prompting-claude-sonnet-5-5.md l.137 for the Sonnet 5.5 "no reminder after every tool result" guidance.
- Preserved-thinking 400 / possible-400 table: re-check prefix-checks.md ~l.66-110 and the preserved-thinking feature availability page for which platforms it covers.
- Model/account compatibility matrix: re-check preserved-thinking.md l.35-65, 85-131, ~160 for per-platform account rules and the good-standing drop rule.
- Token counting 400 behavior: stated for the Claude API only (fix-bound-to-a-different-conversation.md l.250-253); no independent second source.

## Sources
- https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages
- https://platform.claude.com/docs/en/build-with-claude/mid-conversation-effort-example
- https://platform.claude.com/docs/en/build-with-claude/preserved-thinking
- https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks
- https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/fix-bound-to-a-different-conversation
- https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions
- https://platform.claude.com/docs/en/build-with-claude/message-threads
