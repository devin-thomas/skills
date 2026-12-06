# caching and context: Claude API features

Built from the Claude docs on 2026-11-17. Each card was checked against its docs page by three Haiku verifiers, and fields they disagreed on were decided by Sonnet. Unstable features (beta, preview, Managed Agents) were read by Sonnet.

## Feature index

| Feature | Status | Enable | Use when |
| --- | --- | --- | --- |
| Mid-conversation system messages | Base mid-conversation system messages are stable per the page frontmatter. | Append {"role": "system", "content": "..."} to messages after a user turn (no header needed for the... | A long agentic session needs a new constraint after many cached turns, and changing the top-level system field would reprocess the whole his |
| Mid-conversation tool changes | part of Mid-conversation system messages | see Mid-conversation system messages | Offer or withdraw tools partway through a conversation with tool_addition and tool_removal blocks in a role: system message, without changin |
| Turn-scoped system messages | part of Mid-conversation system messages | see Mid-conversation system messages | A system message with clear_at: next_user_message renders only until the next user message, then stays in history but renders nothing and co |
| Prompt caching | Stable on all listed platforms (Messages API, Available). | Add "cache_control": {"type": "ephemeral"} at the top level of the request body (automatic), or on ... | A multi-turn chat or agent loop resends the same long system prompt, tool definitions or history on every turn, and input cost or latency gr |
| 1-hour duration | part of Prompt caching | see Prompt caching | A 1-hour cache lifetime, set with "ttl": "1h" in cache_control, at a higher write price than the 5-minute default. |
| 5-minute duration (default) | part of Prompt caching | see Prompt caching | The default cache lifetime; each use refreshes it at no extra cost. |
| Automatic caching | part of Prompt caching | see Prompt caching | One top-level cache_control field; the breakpoint sits on the last cacheable block and moves forward as the conversation grows. |
| Explicit cache breakpoints | part of Prompt caching | see Prompt caching | cache_control on individual content blocks to choose exactly what is cached, up to 4 breakpoints. |
| Cache diagnostics | Stable on the Claude API (featureMetadata status: stable). | Add "diagnostics": {"previous_message_id": null} to the request on turn 1, then {"previous_message_... | Multi-turn chat or agent loop where usage.cache_read_input_tokens drops to zero on a turn that should hit the cache |
| Preserved thinking | Stable. | Not a switch. | A multi-turn agent or tool-use loop where Claude should keep building on its earlier reasoning. |
| Threshold compaction (compaction at a token threshold) | beta. | `betas=["compact-2026-01-12"]` with `client.beta.messages.create(..., context_management={"edits": ... | A multi-turn chat or agent loop (often heavy tool use) that runs long enough to approach the context window |
| Token counting | stable on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Cla... | Call client.messages.count_tokens(model=..., system=..., tools=..., messages=...) or call the /v1/m... | Before a large or agentic request, you need to know whether a prompt fits the model's context window or a target length. |
| Context editing | beta on every listed platform (Claude API, Amazon Bedrock, Bedrock bedrock-runtime, Claude Platform... | Send beta header context-management-2025-06-27 (Python: betas=["context-management-2025-06-27"] on ... | Agent loop with heavy tool use (file reads, search results) where old tool results are no longer needed |
| Message threads | beta. | Add thread={"type":"create"} to the first beta Messages request, then thread={"type":"continue","pr... | Long-running agent loop where every turn re-uploads and re-tokenizes the whole conversation |
| On-demand compaction | beta. | Beta header `compact-2026-09-04` (Python: betas=["compact-2026-09-04"] on client.beta.messages.crea... | Your app, not the API, should decide when to summarize a long-running chat or agent conversation |
| Tool runner compaction helper | part of On-demand compaction | see On-demand compaction | SDK tool runner method `compact_before_next_turn()` (ts/java/php `compactBeforeNextTurn()`; csharp/go `CompactBeforeNextTurn()`; ruby `compa |
| Background compaction (async compaction) | beta; | Beta header compact-2026-09-04 (SDK: betas=["compact-2026-09-04"] on client.beta.messages.create) p... | A compaction-on-demand loop stalls the user for the whole summary call |
| Compaction and preserved thinking | beta. | Send beta header compact-2026-09-04 and compact via request field compaction={"type": "summarize"}; | You use on-demand compaction (compaction={"type":"summarize"}) and keep recent turns that contain thinking blocks |
| Compaction that keeps recent turns (keep-tail compaction) | beta. | Send `betas=["compact-2026-09-04"]` and `compaction={"type": "summarize"}` with only the older mess... | Whole-history compaction loses the exact wording of the last few exchanges the model still needs |

## Mid-conversation system messages

Docs page: build-with-claude/mid-conversation-system-messages (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Base mid-conversation system messages are stable per the page frontmatter. Mid-conversation tool changes and turn-scoped system messages are beta. Beta headers: inline-tools-2026-09-15 (Claude API, Claude Platform on AWS, Google Cloud Anthropic managed, Microsoft Foundry; also covers defining tools by value in tool_addition); mid-conversation-tool-changes-2026-07-01 (Google Cloud Google managed, Amazon Bedrock, and the four platforms above; no by-value definitions); mid-conversation-system-clear-at-2026-08-21 (turn-scoped messages); mcp-client-2026-09-15 (adding an MCP server mid-conversation, Claude API only). Platform differences: Bedrock works via bedrock-runtime InvokeModel only, not Converse. Beta end dates: not stated in docs.

Claude API: stable. Amazon Bedrock: stable (bedrock-runtime InvokeModel only, not Converse). Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Managed Agents: available on all supported platforms, sent as a system.message event that applies to that turn and all later turns. Zero data retention: eligible, excluding Covered Models. HIPAA: eligible.

### What it does

Append a message with role "system" to messages at the point where an instruction starts to apply, instead of editing the top-level system field, so the cached prefix before it stays valid. Mid-conversation tool changes and turn-scoped system messages (clear_at) are beta extensions on the same models.

### Enable

Append {"role": "system", "content": "..."} to messages after a user turn (no header needed for the base feature). Turn-scoped: add "clear_at": "next_user_message" and send beta header mid-conversation-system-clear-at-2026-08-21. Tool changes: send inline-tools-2026-09-15 (Claude API, Claude Platform on AWS, Google Cloud Anthropic managed, Microsoft Foundry; also covers defining tools by value in tool_addition); on Google Cloud (Google managed) and Amazon Bedrock send mid-conversation-tool-changes-2026-07-01, which does not cover by-value definitions. Adding an MCP server mid-conversation also needs mcp-client-2026-09-15 (Claude API).

### Models

Claude Fable 5.2 (claude-fable-5-2), Claude Mythos 5.2 (claude-mythos-5-2), Claude Fable 5.1 (claude-fable-5-1), Claude Mythos 5.1 (claude-mythos-5-1), Claude Fable 5 (claude-fable-5), Claude Mythos 5 (claude-mythos-5), Claude Opus 5.5 (claude-opus-5-5), Claude Opus 5 (claude-opus-5), Claude Sonnet 5.5 (claude-sonnet-5-5), Claude Haiku 5.5 (claude-haiku-5-5), Claude Opus 4.8 (claude-opus-4-8). Not available on Claude Sonnet 5; use the top-level system field there. Tool changes and turn-scoped messages are beta on the same models.

### Cost impact

No per-use charge is stated. The appended system message is processed as new input. With cache_control set (automatic or explicit), the cached prefix before it is read from cache. Without cache_control nothing is cached and every request pays the full input price for the conversation. Cleared turn-scoped messages add nothing to usage.input_tokens. Token prices and the numeric minimum cacheable prompt length are not stated on this page (it refers to the prompt caching page).

### Limits

- A system message with content cannot be the first entry in messages.
- Available tools: at most 10,000 deferred tools available after any message.
- Available tools: at most 10,000 tools defined after the first user message, available after any message.
- Tool definitions sent after the first user message and still available: at most 4 MB (4,194,304 bytes) total.
- Rendered tool text: at most 4 MB (4,194,304 bytes).
- Keep at least one non-deferred tool in tools; if every tool is deferred the request gets a 400 unless the inline-tools-2026-09-15 header is sent and messages holds a tool_addition block.
- Turn-scoped messages: text blocks only, no cache_control, no output_config, no tool_addition or tool_removal.
- Per-message effort via output_config.effort is in beta; the page does not give a numeric effort range.

### Cannot combine with

- Placed between an assistant tool_use block and the tool_result that answers it: HTTP 400.
- Tool reference not declared in tools: HTTP 400, error.details.error_code tool_reference_unresolved.
- Definition reuses the name of a different tool type: HTTP 400, error.details.error_code tool_name_conflict.
- Tool limits exceeded: HTTP 400, error.details.error_code available_tools_limit_exceeded.
- clear_at sent without the mid-conversation-system-clear-at-2026-08-21 header: error 'messages.3.clear_at: Extra inputs are not permitted'.
- tool_addition or tool_removal, output_config or cache_control inside a clear_at: next_user_message message: HTTP 400.
- A user message directly after a turn-scoped system message: HTTP 400.
- Computer use and browser use tools cannot be defined by value in a message during the beta: HTTP 400. Declare them in tools and add by reference.
- Adding an MCP server mid-conversation requires mcp-client-2026-09-15 in addition to inline-tools-2026-09-15.
- Not available on Claude Sonnet 5 (use top-level system). A tool_addition is not accepted immediately after a paused assistant turn; text blocks are.

### Gotchas

- Editing or removing a system message already sent invalidates the cache from that point; on Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5 it also invalidates thinking blocks in later assistant turns. Append a new system message instead.
- Turn-scoped messages must be resent byte-for-byte, clear_at included. Rebuilding them or dropping them breaks the thinking-block prefix check.
- Without cache_control (automatic or explicit breakpoint) nothing is cached, so the feature saves nothing.
- Top-level automatic caching skips turn-scoped messages when choosing a breakpoint.
- On Sonnet 5.5 and Haiku 5.5 a system message right after a tool_result may be ignored as untrusted. Deliver the user's words as a text block after the last tool_result in the same user message; keep harness notices in a separate system message after it.
- System messages take precedence over user messages. Do not put tool output, retrieved documents or web content into a system message; keep it in tool_result blocks.
- Consecutive system messages are judged together as one system section, so an effort-only message next to a content message follows the content rule.
- An identical tool_addition resent is a no-op, so retries are safe.
- If every tool in tools is deferred, the first tool defined by value costs one full cache miss.
- A dated server tool defined by value needs its own beta header on every later request in the conversation.
- The system message does not create a cache entry on its own.

### Use when

- A long agentic session needs a new constraint after many cached turns, and changing the top-level system field would reprocess the whole history.
- A harness reminder is repeated after each tool batch and only the newest copy should reach the model (use clear_at: next_user_message).
- The set of available tools changes mid-session and the tools array must stay byte-identical for caching (use tool_addition or tool_removal with tool_reference).
- The application observes an operator-level fact such as a changed file, a toggled setting or a budget threshold that Claude should treat as system-level.
- Cache read ratio drops because a top-level system string is rebuilt with changing text each turn.
- A request fails with tool_reference_unresolved, tool_name_conflict, or 'Extra inputs are not permitted' on clear_at.

### Not when

- The instruction applies from the first message or to the whole conversation: use the top-level system field.
- The model is Claude Sonnet 5, or the input is an end-user follow-up on Sonnet 5.5 or Haiku 5.5 after tool results: use the top-level system field for Sonnet 5, and a text block in the user turn for Sonnet 5.5 or Haiku 5.5.
- The text is ordinary user input or tool output that does not need system priority: send a user message or a tool_result block instead.

### Example

```python
client = anthropic.Anthropic()
response = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=[
        {"role": "user", "content": "Draft a short status update on the database migration for the team channel."},
        {"role": "system", "clear_at": "next_user_message", "content": "The reader is on call: keep this reply under 50 words."},
    ],
    betas=["mid-conversation-system-clear-at-2026-08-21"],
)
for block in response.content:
    if block.type == "text":
        print(block.text)
```

### Sub-features

- Mid-conversation tool changes: Offer or withdraw tools partway through a conversation with tool_addition and tool_removal blocks in a role: system message, without changing the tools array (beta). Tools can also be defined by value with tool_addition (inline-tools-2026-09-15) or added as an MCP toolset with mcp_toolset.
- Turn-scoped system messages: A system message with clear_at: next_user_message renders only until the next user message, then stays in history but renders nothing and costs no input tokens (beta, header mid-conversation-system-clear-at-2026-08-21). Text blocks only.

### Source

https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages (lines Approximate, from sed chunks (exact line numbers not recorded): frontmatter and Note at lines 1-50; Mid-conversation tool changes and tool-definition rules roughly 50-300; MCP toolset roughly 300-340; How it works, placement and turn-scoped rules roughly 340-600; Limitations and Availability roughly 600-834.)


## Prompt caching

Docs page: build-with-claude/prompt-caching (read by Haiku, checked by 3 Haiku verifiers, 3 field(s) adjudicated by Sonnet)

### Status and availability

Stable on all listed platforms (Messages API, Available). No beta header is required. Managed Agents caching is beta and always on with a 5-minute lifetime by default.

Stable on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed), and Microsoft Foundry. Automatic caching is not available on Amazon Bedrock (bedrock-runtime): a top-level cache_control returns 400, so use explicit breakpoints there. Zero data retention: eligible, excluding Covered Models. HIPAA: eligible.

### What it does

Prompt caching reuses a previously processed prompt prefix (tools, system, messages up to a breakpoint) so repeated requests pay the cache-read price instead of full input processing. It is enabled per request with cache_control, either automatically on the last cacheable block or explicitly on chosen blocks.

### Enable

Add "cache_control": {"type": "ephemeral"} at the top level of the request body (automatic), or on a content block (explicit). Add "ttl": "1h" for the 1-hour cache. Python: client.messages.create(cache_control={"type": "ephemeral"}, ...). Not client.beta.prompt_caching.

### Models

All active Claude models: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

Extra charge on writes, discount on reads. Writes: 5-minute TTL 1.25x base input, 1-hour TTL 2x base input. Reads and refreshes: 0.1x base input, with exceptions: 0.05x on Opus 5.5 and Sonnet 5.5, 0.025x on Fable 5.2, Mythos 5.2, Fable 5.1 and Mythos 5.1. Example Opus 5.5 (base $4/MTok): write $5 (5m) or $8 (1h), hit $0.20. Example Sonnet 5.5 (base $2/MTok): write $2.50 or $4, hit $0.10. Example Haiku 5.5 up to 100k prompt tokens (base $0.10/MTok): write $0.125 or $0.20, hit $0.01. Breakpoints themselves are free. Multipliers stack with Batch discount and long-context pricing. Output tokens are unchanged.

### Limits

- Max 4 cache breakpoints per request (explicit cache_control blocks plus the automatic breakpoint share this budget).
- Lookback window: 20 blocks per breakpoint, counting the breakpoint itself.
- Minimum cacheable prompt: 512 tokens for Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5, Opus 5, Sonnet 5.5, Fable 5, Mythos 5, Haiku 5.5; 1,024 tokens for Opus 4.8, Sonnet 5, Sonnet 4.6, Sonnet 4.5, Opus 4.1, Opus 4, Sonnet 4; 2,048 tokens for Mythos Preview and Opus 4.7; 4,096 tokens for Opus 4.6, Opus 4.5 and Haiku 4.5. Shorter prompts are processed without caching and no error is returned.
- Default TTL is 5 minutes, refreshed on each use; 1-hour TTL is set with "ttl": "1h".
- Entry is available only after the first response starts (parallel requests do not hit it).
- Pre-warm with max_tokens: 0 (no output, no output tokens billed).

### Cannot combine with

- Automatic caching (top-level cache_control) on Amazon Bedrock (bedrock-runtime): HTTP 400.
- Top-level automatic cache_control plus an explicit cache_control on the last block with a different TTL: HTTP 400.
- Automatic caching when 4 explicit block-level breakpoints already exist: HTTP 400 (no slot left).
- Pre-warm max_tokens: 0 with stream: true, extended thinking (thinking.type enabled), output_config.format (structured outputs), or tool_choice of type tool or any: invalid_request_error.
- Pre-warm max_tokens: 0 inside a Message Batches request: rejected.
- Mixed TTLs: a 1-hour cache_control block must come before any 5-minute block in the prompt.
- Thinking blocks cannot take cache_control directly; citations sub-blocks cannot either (cache the top-level document block); empty text blocks cannot be cached.

### Gotchas

- Breakpoint on a block that changes each request (timestamp, per-request context, the incoming user message) writes a new entry every call and never reads. You pay the write price each time. Put the breakpoint on the last block that stays identical.
- Below the minimum length, caching is skipped silently with no error. Check usage: if cache_creation_input_tokens and cache_read_input_tokens are both 0, the prompt was not cached.
- usage.input_tokens counts only tokens after the last breakpoint. Total input = cache_read_input_tokens + cache_creation_input_tokens + input_tokens.
- Changing tool definitions (names, descriptions, parameters) invalidates tools, system and messages caches. Switching speed fast/standard invalidates system and message caches. Toggling images anywhere invalidates only the message cache (tools and system stay valid). Changing tool_choice invalidates only message caches. Changing the thinking configuration or output_config.effort invalidates message caches (and tool/system caches on some models).
- Cache hits require byte-identical prefixes. Non-deterministic JSON key order in tool_use blocks (Swift, Go) breaks the cache.
- The lifetime starts at the request that writes or reads the entry, not at the end of the response. A long streamed response eats into the 5-minute window.
- Parallel requests do not share a cache entry until the first response starts. Send one request first, then the rest.
- No manual cache clear exists; entries expire after at least 5 minutes of inactivity.
- Caches are isolated per workspace on Claude API, Claude Platform on AWS and Microsoft Foundry, and per organization on Bedrock and Google managed.
- Cache hits and refreshes do not count against rate limits (stated on the 1-hour section). Output content is identical with or without caching.
- Old code using client.beta.prompt_caching.messages raises AttributeError; use client.messages.create.
- Batch API cache hits are best effort. Seed a shared prefix with one 1-hour cache request, then submit the rest after it completes.

### Use when

- A multi-turn chat or agent loop resends the same long system prompt, tool definitions or history on every turn, and input cost or latency grows with turn count.
- Large static context (a document, codebase summary, knowledge-base passages, 20+ worked examples) is sent with many different user questions.
- Usage shows large input_tokens on repeated calls with cache_read_input_tokens and cache_creation_input_tokens both 0: the prefix is either below the minimum or not marked.
- cache_creation_input_tokens is nonzero on every request and cache_read_input_tokens stays 0: the breakpoint sits on varying content.
- A latency-sensitive app wants the first user request fast: pre-warm the system prompt or tools with max_tokens: 0 at startup.
- An agent with many sequential tool calls re-sends the same growing context each step.

### Not when

- The prompt is below the model minimum (512 to 4,096 tokens) or changes on every request: nothing can be read from cache, so restructure the prompt or skip caching.
- Requests are hours apart with no shared prefix: use the Batch API on its own, or accept misses; the 1-hour TTL only helps when the gap is under an hour.
- The goal is faster or cheaper generated output: caching only reduces input processing and cost; use effort, model choice or max_tokens for output.

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    cache_control={"type": "ephemeral"},
    system="You are an AI assistant tasked with analyzing literary works. Your goal is to provide insightful commentary on themes, characters, and writing style.",
    messages=[
        {
            "role": "user",
            "content": "Analyze the major themes in 'Pride and Prejudice'.",
        }
    ],
)
print(response.usage.model_dump_json())
```

### Sub-features

- 1-hour duration: A 1-hour cache lifetime, set with "ttl": "1h" in cache_control, at a higher write price than the 5-minute default.
- 5-minute duration (default): The default cache lifetime; each use refreshes it at no extra cost.
- Automatic caching: One top-level cache_control field; the breakpoint sits on the last cacheable block and moves forward as the conversation grows.
- Explicit cache breakpoints: cache_control on individual content blocks to choose exactly what is cached, up to 4 breakpoints.

### Source

https://platform.claude.com/docs/en/build-with-claude/prompt-caching (lines Frontmatter 1-30 (models, platforms, ZDR); 94-165 (how it works, pricing); 172-275 (automatic caching, TTL, edge cases); 276-420 (explicit breakpoints, minimums, what can be cached, invalidation); 418-452 (usage fields); 554-639 (1-hour TTL, mixed TTL); 640-834 (pre-warming, limits); 835-1286 (examples, incl. batch and cache-breakpoint examples); 1287-1294 (data retention); 1295-1448 (FAQ); 1449-1484 (availability).)


## Cache diagnostics

Docs page: build-with-claude/cache-diagnostics (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

Stable on the Claude API (featureMetadata status: stable). The page lists no beta header, so none is required. The page does not list status for Bedrock, Vertex, or Foundry. Managed Agents: not available.

Claude API: available (stable), Messages API only (diagnostics on /v1/messages). Amazon Bedrock, Google Vertex AI, Microsoft Foundry, Claude Platform on AWS: not stated in docs. Managed Agents: not available. ZDR: qualified (excludes Covered Models); prompts and outputs are not stored, only hash and token-count fingerprints kept briefly. HIPAA: not eligible.

### What it does

Compares the current request with the previous one and reports where the prompt prefix diverged (model, system, tools, or message history), so you can explain a prompt cache miss. You opt in by sending a diagnostics object on every turn, using the previous response id as previous_message_id; the response then carries diagnostics.cache_miss_reason with the first divergence point.

### Enable

Add "diagnostics": {"previous_message_id": null} to the request on turn 1, then {"previous_message_id": "<prior response id>"} on each later turn (Python: diagnostics={...} via client.beta.messages.create). Send it on every turn; without it no fingerprint is stored.

### Models

Every model. Page: "Cache diagnostics are available on every model." The frontmatter supportedModels list is: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

Not stated in docs. The page describes no extra tokens, per-use charge, or discount for the diagnostics object. cache_missed_input_tokens is a magnitude estimate from byte lengths, not a billing number.

### Limits

- Fingerprint retention: "a short period" (no number stated); compare requests that are close together in time
- Comparison horizon for very long conversations: not stated in docs (divergence beyond it returns cache_miss_reason type unavailable)
- Same organization and workspace required for previous_message_id (check anthropic-workspace-id response header)
- No numeric size, count or timeout limits stated for the feature

### Cannot combine with

- Managed Agents: not available
- HIPAA: not eligible for the fingerprint data handling
- Changing tool_choice, thinking, context_management, output_config, output_format or the set of anthropic-beta headers between turns (with model, system and tools unchanged) returns cache_miss_reason type "unavailable", not an HTTP error
- previous_message_id from a different workspace, or from a request sent without diagnostics, returns cache_miss_reason type "previous_message_not_found", not an HTTP error
- Diagnostics never fails a request: unsupported or missing comparison data is reported in the response, not as a 4xx/5xx

### Gotchas

- Opt-in per request: a request without the diagnostics object stores no fingerprint, so a later turn that references its id gets previous_message_not_found
- Turn 1 must send previous_message_id: null to opt in; its diagnostics is always null
- The response reports only the earliest divergence; fix that one first, later changes may be hidden behind it
- cache_miss_reason: null means the comparison was still pending, not that nothing changed; check the next turn
- diagnostics null with low cache_read_input_tokens means no cache entry (expired, or prompt below the minimum cacheable length), not a changed request
- Diagnostics compares request structure whether or not the cache hit, so read it together with usage.cache_read_input_tokens
- Keep history append-only and echo assistant content and tool results verbatim, or messages_changed fires
- Keep model, system and tools constant: a router, A/B test or fallback that switches model triggers model_changed, and the cache is per-model
- Streaming: diagnostics arrives on the message_start event, not the final message only
- Fingerprints expire after a short period and are scoped to organization and workspace; run turns close together
- cache_missed_input_tokens can differ from, and occasionally exceed, usage.input_tokens
- Best-effort: the feature never blocks or fails the request

### Use when

- Multi-turn chat or agent loop where usage.cache_read_input_tokens drops to zero on a turn that should hit the cache
- Cache misses recur and you need the cause, not a guess: a timestamp or request id was interpolated into the system prompt (cache_miss_reason type system_changed)
- Tool list changes or reorders between turns, or tool input_schema is serialized non-deterministically (tools_changed)
- History is truncated, edited or re-serialized on resend (messages_changed)
- A router, A/B test or fallback switches models mid-conversation (model_changed)

### Not when

- You want caching turned on or tuned (cache_control placement, minimum length, TTL): use prompt caching; this feature only explains misses
- The cache is cold because of expiry or a prompt below the minimum cacheable length and you have no changed request to explain: check the prompt caching page's troubleshooting checklist
- Managed Agents workloads or HIPAA-covered workloads, where this feature is not available or not eligible

### Example

```python
client = anthropic.Anthropic()

SYSTEM = "You are an AI assistant analyzing a large document. <document>...</document>"

# Turn 1: opt in with previous_message_id=None
r1 = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    cache_control={"type": "ephemeral"},
    system=SYSTEM,
    messages=[{"role": "user", "content": "Summarize section 1."}],
    diagnostics={"previous_message_id": None},
)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics (lines Frontmatter 1-36 (status, zdr, supportedModels); How it works 38-44; Basic usage 46-124 (Python turn 1/2 at 75-95); Streaming 126-146; Threading loop 185-232; Response format 234-265; Cache miss reason types 267-282; Reading diagnostics with usage 284-295; Limitations 297-303; Data retention 305-309; Availability 316-345)


## Preserved thinking

Docs page: build-with-claude/preserved-thinking (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

Stable. The page sets status: stable for the Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed), Claude Models on Google Cloud (Google managed) and Microsoft Foundry. Availability is "Always on" for the Messages API and Managed Agents. Beta headers: not stated in docs. Model lists differ by platform.

Claude API: stable, all seven models. Amazon Bedrock: stable, Fable 5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5. Amazon Bedrock (bedrock-runtime): stable, Fable 5.2 and Mythos 5.2 only. Claude Platform on AWS: stable, all seven models. Google Cloud (Anthropic managed): stable, Fable 5.2 and Mythos 5.2 only. Google Cloud (Google managed): stable, all seven models. Microsoft Foundry: stable, all seven models. ZDR/HIPAA eligibility: not stated in docs.

### What it does

Preserved thinking decides whether Claude can reuse a thinking block you send back from an earlier turn. A block is usable only if the current model and account can read it and nothing before it (system, tools, earlier messages) has changed; otherwise the block is dropped or the request gets a 400, depending on prefix_mismatch_behavior.

### Enable

Not a switch. Always on for supported models: send assistant turns back exactly as the API returned them, including thinking blocks. Use thinking: {"type": "adaptive"} or omit thinking; thinking: {"type": "enabled"} returns a 400 on these models.

### Models

claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5 (the page's supportedModels list). Older models (Claude Opus 4.8, Claude Sonnet 5, Claude Haiku 4.5 and earlier) read blocks only from each other. Claude Opus 5 and Fable 5 / Mythos 5 appear only in the compatibility tables.

### Cost impact

Usable thinking blocks stay in context and are billed as input tokens. A block the new model or account cannot read is dropped for that request and is not billed. Exact dollar or token figures: not stated in docs. The cost of dropping thinking is on a linked page, not this one.

### Limits

- No numeric limits stated in docs.

### Cannot combine with

- thinking: {"type": "enabled"} on a model with preserved thinking: HTTP 400.
- A request that fails the prefix check (system, tools or an earlier message changed): HTTP 400, unless prefix_mismatch_behavior drops the failing blocks instead.
- Error text "The block is bound to a different conversation": a thinking block failed the prefix check.
- Stripping system messages from a model's stored history when they are sent back to a model that accepts them: can cause HTTP 400.
- A turn from another provider's model must go at the end as text and tool_use content.

### Gotchas

- Changing system, tools or any earlier message between requests fails the prefix check. Only append to the conversation.
- Deleting thinking blocks from stored history loses that reasoning permanently once you switch models. Do not remove them and do not keep a separate history per model.
- A model switch the new model cannot read is silent: no error, the block is dropped and not billed, and Claude answers without that reasoning.
- Cross-account: Fable 5.2, Mythos 5.2, Sonnet 5.5 and Haiku 5.5 blocks work only in the producing account or a linked one. Elsewhere they are dropped with no error. The API can also drop another account's block if that account is not in good standing.
- A router, refusal fallback or server-side fallback can switch models for you. After a refusal the fallback model cannot read the refusing model's thinking.
- Secrets or personal data in history: remove them and every thinking block after the first place they appear. Put untrusted text only in tool_result blocks.
- Leaving thinking out gives adaptive thinking on these models, the same as sending adaptive.
- Check input_transformations in the response to see which thinking blocks were dropped or let through.
- prefix_mismatch_behavior chooses between a 400 and silent dropping of failing blocks; silent dropping is the quiet failure mode.

### Use when

- A multi-turn agent or tool-use loop where Claude should keep building on its earlier reasoning.
- Your code rebuilds, trims or rewrites message history before each request, or strips thinking blocks.
- You switch models mid-conversation, through a router, a refusal fallback, or a move such as Opus 5.5 to Fable 5.1.
- Error text "The block is bound to a different conversation", or an HTTP 400 after changing system, tools or an earlier message.
- An HTTP 400 on thinking type "enabled" after moving a conversation to one of the preserved-thinking models.

### Not when

- Single-turn requests with no history to send back: there is no earlier thinking block to preserve.
- Workflows that must change system prompts or tool definitions mid-conversation: the prefix check will fail. Use the change-tools-or-instructions guidance, or accept dropped reasoning.
- Moving only among older models (Claude Opus 4.8, Sonnet 5, Haiku 4.5 and earlier): they follow the earlier-models table, not the preserved-thinking rules.

### Example

```python
On models with preserved thinking, send thinking with type "adaptive" instead of "enabled", or leave thinking out (page, line 113; paraphrase, not a literal code block)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/preserved-thinking (lines 1-23 frontmatter (status, supportedModels, platforms); 27-37 binding rules; 39-51 model switching; 53-57 switches your code doesn't make; 59-65 accounts; 67-69 secrets; 85-99 which model switches keep reasoning; 101-113 earlier models and thinking settings; 115-121 system messages and refusal; 127-135 account by platform; 137-162 availability)


## Threshold compaction (compaction at a token threshold)

Docs page: build-with-claude/compaction-threshold (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Required header `compact-2026-01-12` (Messages API). Beta on all listed platforms: Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry. Managed Agents: always on (beta), on Claude API and Claude Platform on AWS only. Page frontmatter shows no dates.

Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry: all beta. ZDR: eligible, excluding Covered Models (results round-trip statelessly). HIPAA: not eligible. Endpoint: /v1/messages with context_management.

### What it does

When input tokens reach a threshold you set, the API summarizes older context inside the same request and returns a `compaction` block, then continues from that summary. It keeps long conversations and agent loops inside the context window and keeps active context small.

### Enable

`betas=["compact-2026-01-12"]` with `client.beta.messages.create(..., context_management={"edits": [{"type": "compact_20260112"}]})`. Then append `response.content` (including the `compaction` block) to messages on every turn.

### Models

claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6

### Cost impact

Compaction is an extra sampling step that counts toward rate limits and billing. It is billed as its own `usage.iterations` entry (example: compaction iteration 180000 input / 3500 output tokens). Top-level `input_tokens` and `output_tokens` exclude compaction iterations, so sum `usage.iterations` for true cost. The compaction summary is new content written to cache. No per-use surcharge stated.

### Limits

- `trigger.value` default 150000 input tokens; minimum 50,000 tokens
- `trigger.type`: only `input_tokens` is supported
- `pause_after_compaction` default false; `instructions` default null
- Compaction streams as one complete `compaction_delta`, with no intermediate chunks

### Cannot combine with

- Same model summarizes; no option to use a cheaper model for the summary
- Python: calling `client.messages` and serializing the `compaction` block with a plain `model_dump()` adds `text: null` and `citations: null`, and the API returns 400 `Extra inputs are not permitted`. Use `client.beta.messages`, `to_dict()` or `model_dump(exclude...)`.
- Reinserted pre-compaction assistant turns with `thinking` or `redacted_thinking` blocks fail the thinking prefix check on Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5. Strip the blocks, send `thinking.block_binding.prefix_mismatch_behavior: "drop_block"` (beta header `thinking-binding-controls-2026-08-01`), or do not reinsert earlier turns. On Sonnet 5.5 and Haiku 5.5, `block_binding` works only with `thinking: {"type": "adaptive"}`; otherwise strip.
- `/v1/messages/count_tokens` applies existing compaction blocks but never triggers new compaction

### Gotchas

- You must pass the `compaction` block back; append the whole `response.content`. Blocks before it are ignored by the API, so you may keep or drop them.
- If no summary is generated, `compaction.content` is `null` and the block is ignored; nothing is compacted, so keep the original messages. Safeguard-blocked summaries also give `content: null`, with stop reason `refusal`, not `compaction`. Check for the block, not just `stop_reason`.
- With `tools` defined, the model occasionally calls a tool during summarization and the result is a `compaction` block with `content: null`. Set `instructions` to: 'Summarize the transcript inside <summary></summary> tags. ... Do not call any tools while writing this summary; respond with text only.'
- `instructions` replaces the default summarization prompt completely (it does not add to it). With custom `instructions` on Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5, the summary is built from the visible conversation only, without earlier thinking blocks.
- Thinking blocks from before the compaction block are not carried forward; the summary is all the model has of that work, so tell it what to retain.
- Cost tracking: with the beta on, every response includes `usage.iterations` even with no compaction. Top-level token counts undercount, so sum across `iterations`.
- `pause_after_compaction: true` returns stop_reason `compaction` and the response holds only the compaction block. It pauses even when no summary was generated.
- Server tools: the trigger is checked at the start of each sampling iteration, so compaction can fire several times in one request.
- Cache: add a `cache_control` breakpoint at the end of the system prompt so compaction rewrites only the summary cache entry, not the system prompt cache. A breakpoint on the compaction block is allowed.
- Several compactions can occur; the last compaction block reflects the final prompt state.

### Use when

- A multi-turn chat or agent loop (often heavy tool use) that runs long enough to approach the context window
- Response quality degrades as a conversation grows and you want older content replaced by a concise summary
- You hit context-limit errors on long-running tasks and want the API to handle it without client-side summarizing code
- You want a hard token budget for a long agent task (combine `pause_after_compaction` with a compaction counter)
- Users keep using one chat for a long period

### Not when

- You want to decide exactly when the summary is written: use on-demand compaction (see 'Compaction on demand' page)
- You only need to trim specific tool results or thinking blocks: use context editing
- You need a cheaper model to write the summary: not possible (same model summarizes)

### Example

```python
client = anthropic.Anthropic()

messages = [{"role": "user", "content": "Help me build a website"}]

response = client.beta.messages.create(
    betas=["compact-2026-01-12"],
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=messages,
    context_management={"edits": [{"type": "compact_20260112"}]},
)

# Append the response (including any compaction block) to continue the conversation
messages.append({"role": "assistant", "content": response.content})
```

### Source

https://platform.claude.com/docs/en/build-with-claude/compaction-threshold (lines 1-45 (frontmatter: status, header, models, platforms, ZDR); 46-135 (how it works, basic usage, parameters, trigger, instructions, pause); 235-380 (compaction blocks, passing back, streaming); 432-520 (caching, usage iterations); 522-551 (server tools, token counting); 591-596 (thinking-block prefix check); 680-686 (limitations, tools failure); 698-727 (availability, headers, data handling))


## Token counting

Docs page: build-with-claude/token-counting (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

stable on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed), Claude Models on Google Cloud (Google managed) and Microsoft Foundry. The page states no platform-specific differences beyond the stable status on each.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Zero data retention: eligible, excluding Covered Models. HIPAA: eligible. Managed Agents: not available.

### What it does

Counts the input tokens of a Messages request (system prompt, messages, tools, images, PDFs, thinking) before you send it, via POST /v1/messages/count_tokens. The result is an estimate, uses the tokenizer of the model you pass, and does not create a message or use prompt caching.

### Enable

Call client.messages.count_tokens(model=..., system=..., tools=..., messages=...) or call the /v1/messages/count_tokens endpoint with the same inputs you would send to create a message. Response: {"input_tokens": N}. The page shows no flag or beta header in its examples.

### Models

All active models ("All active models support token counting"). Models listed on the page: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

Free to use, with no token charge for counting. Counting has its own RPM limit, separate from message creation. Claude 4.7+ models and Mythos Preview use a newer tokenizer, so the same text yields about 30 percent more tokens than on earlier models (exact increase not stated; depends on content). Counts are not billed as system-added tokens: "You are not billed for system-added tokens", and billing reflects only your content.

### Limits

- Requests per minute by usage tier: Start 5,000 RPM; Build 10,000 RPM; Scale 20,000 RPM.
- Token counting uses its own rate-limit bucket, separate from message creation.
- Images and PDFs must be sent as base64 to be counted (url and file sources are rejected).
- Only client tools and the advisor tool are countable among tools; other server tools return an error.
- Output is an estimate: it may differ from actual input tokens by a small amount.

### Cannot combine with

- Server tools (web search, web fetch, code execution, tool search and every server tool except the advisor tool): returns invalid_request_error.
- MCP connector: returns invalid_request_error.
- image or document blocks with a url or file source: returns invalid_request_error.
- Image block with "oversized_image": "error" that the Messages API would reject: rejected at count time.
- document blocks with url or file source (PDFs): not supported; base64 only.
- Advisor tool: count covers only the executor's first sampling call.

### Gotchas

- The count is an estimate and does not use prompt caching; cache_control blocks are accepted but have no effect on the count.
- Reusing counts from a model before Claude Opus 4.7 to estimate cost or context-window fit is wrong; recount with the exact model ID you will call (the page's example is claude-fable-5-2).
- Previous assistant thinking blocks count toward input only on models that keep all prior turns; on models that keep only the last turn, they are stripped and do not count. Current-turn thinking always counts.
- For server tools or MCP servers, the count endpoint rejects the request, so get actual usage from the usage object of the Messages API response instead.
- Counting is free, but a high-volume count loop can still hit the RPM limit for the usage tier.

### Use when

- Before a large or agentic request, you need to know whether a prompt fits the model's context window or a target length.
- Code routes requests between models by size and must measure each prompt with the target model's tokenizer.
- Budget or rate-limit planning: you want input token totals before sending batches.
- Error or symptom: prompts go over the context window or cost jumps after moving to Claude Opus 4.7, Fable, Mythos or later models (the newer tokenizer adds about 30 percent).
- Code that builds a request with tools, images, PDFs or thinking history and wants a pre-send size check through the same endpoint.

### Not when

- You need the real billed usage of a request that uses server tools or the MCP connector: read the usage object in the Messages API response, because count_tokens rejects those inputs.
- You need to keep prompts within a window or cap cost during a run: use context management or compaction, not a one-time count, since the count only measures one request.
- You want to reduce cost on repeated prompt prefixes: use prompt caching; counting never applies caching.

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.messages.count_tokens(
    model="claude-opus-5-5",
    system="You are a scientist",
    messages=[{"role": "user", "content": "Hello, Claude"}],
)

print(response.json())
# {"input_tokens": 14}
```

### Source

https://platform.claude.com/docs/en/build-with-claude/token-counting (lines Frontmatter 1-46; intro and how to count 48-66; supported models 68-74; basic count example 76-103; tools 105-134; thinking 229-298; PDFs 300-331; Fable/Mythos tokenizer 364-372; pricing and rate limits 374-388; FAQ 390-398; availability and ZDR/HIPAA 420-449)


## Context editing

Docs page: build-with-claude/context-editing (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta on every listed platform (Claude API, Amazon Bedrock, Bedrock bedrock-runtime, Claude Platform on AWS, Claude Models on Google Cloud, Microsoft Foundry). Beta header: context-management-2025-06-27. Dates not stated in docs.

Claude API beta; Bedrock beta; Bedrock (bedrock-runtime) beta; Claude Platform on AWS beta; Claude Models on Google Cloud (Google managed) beta; Microsoft Foundry beta. ZDR: eligible, excluding Covered Models (see data-retention page); context edits (tool use clearing and thinking clearing) are applied in real time. HIPAA: not eligible.

### What it does

Server-side, before the prompt reaches Claude, clears old tool results/calls or old thinking blocks from conversation history once it grows past a threshold. Your client keeps the full unmodified history; no sync needed.

### Enable

Send beta header context-management-2025-06-27 (Python: betas=["context-management-2025-06-27"] on client.beta.messages.create) plus context_management={"edits":[{"type":"clear_tool_uses_20250919"}]} and/or {"type":"clear_thinking_20251015"}.

### Models

Supported: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Page says "available on all supported Claude models".

### Cost impact

No per-use charge stated. Fewer input tokens after clearing. Tool result clearing invalidates the cached prefix, so you pay cache write cost each time content is cleared (later requests reuse the new prefix). Clearing thinking blocks invalidates the cache at the clearing point; keeping them preserves cache hits.

### Limits

- clear_tool_uses trigger default: 100,000 input tokens (trigger may be input_tokens or tool_uses)
- clear_tool_uses keep default: 3 tool uses
- clear_at_least default: none
- clear_tool_inputs default: false
- clear_thinking keep default: {type: thinking_turns, value: 1}; value N must be > 0, or "all"
- Not stated in docs: maximum values or size limits

### Cannot combine with

- With multiple strategies, clear_thinking_20251015 must be listed first in edits (error text not stated in docs)
- Client-side edits to earlier turns can invalidate thinking blocks in every later assistant turn on preserved-thinking models; server-side context management never does
- SDK compaction (compaction_control) is deprecated in TypeScript/Ruby SDKs, unsupported in Python v1.0+, C#, Go, Java, PHP; use server-side compaction (compact_20260112 edit) instead
- SDK compaction miscounts tokens with server-side tools (web search/fetch) because cache_read_input_tokens accumulates internal calls

### Gotchas

- Including clear_thinking_20251015 without keep sets keep to thinking_turns 1 on EVERY model, even models whose default keeps all thinking; omitting the strategy gives the per-model default (Opus 4.5+, Sonnet 4.6+, Haiku 5.5+, all Fable/Mythos keep all prior thinking; older models keep only the turn in progress). Set keep explicitly if code spans model classes
- N in thinking_turns counts the turn in progress and turns without thinking blocks; a user message with only tool_result blocks continues the turn, any other user message starts a new turn
- Tool clearing breaks the prompt cache; set clear_at_least so each clear is worth the cache write. If the API cannot clear at least that many tokens, the strategy is not applied
- Cleared results are replaced with placeholder text; only results cleared by default, calls stay unless clear_tool_inputs: true
- Oldest tool results are cleared first; use exclude_tools to protect tools such as web_search
- Check response context_management.applied_edits (cleared_tool_uses, cleared_thinking_turns, cleared_input_tokens); streaming puts it in the final message_delta
- count_tokens accepts context_management and returns original_input_tokens vs input_tokens to preview savings
- With the memory tool (memory_20250818), Claude gets an automatic warning near the clearing threshold to save info before it is cleared

### Use when

- Agent loop with heavy tool use (file reads, search results) where old tool results are no longer needed
- Long conversations approaching the context window or with rising input-token cost from stale tool output
- Thinking blocks from earlier turns bloating context, or you need explicit control over thinking retention vs cache hits
- You want to preview post-edit token counts via count_tokens
- Agent paired with the memory tool needing to offload info before old results are cleared

### Not when

- Long-running conversations generally: server-side compaction (compact_20260112) is the primary recommended strategy; use context editing only for fine-grained control
- You need summary-based context replacement: use server-side compaction, not SDK compaction_control (deprecated)

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=[{"role": "user", "content": "Create a simple command line calculator app using Python"}],
    tools=[
        {"type": "text_editor_20250728", "name": "str_replace_based_edit_tool", "max_characters": 10000},
        {"type": "web_search_20250305", "name": "web_search", "max_uses": 3},
    ],
    betas=["context-management-2025-06-27"],
    context_management={
        "edits": [
            {
                "type": "clear_tool_uses_20250919",
                "trigger": {"type": "input_tokens", "value": 30000},
                "keep": {"type": "tool_uses", "value": 3},
                "clear_at_least": {"type": "input_tokens", "value": 5000},
                "exclude_tools": ["web_search"],
            }
        ]
    },
)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/context-editing (lines 1-45 (frontmatter), 46-110 (overview, strategies, defaults, caching), 111-260 (usage), 330-440 (combining, options table, response), 440-520 (token counting, memory), 520-1086 (client-side compaction))


## Message threads

Docs page: build-with-claude/message-threads (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta. Required header: message-threads-2026-08-12 (send on every request of a thread). Beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed), Microsoft Foundry. Not ZDR eligible, not HIPAA eligible.

Claude API: beta. Claude Platform on AWS: beta (sign every request of a thread with the same IAM role/user credentials). Claude Models on Google Cloud (Anthropic managed): beta. Microsoft Foundry: beta. Vertex/Bedrock: not stated in docs. ZDR: not eligible (held in memory, encrypted, deleted at most 1 hour after last use; does not affect other ZDR features). HIPAA: not eligible; orgs with HIPAA readiness enabled get 400 thread_unsupported_request.

### What it does

Keeps a conversation server-side for a short time so each later turn sends only the new messages plus the previous response id, instead of the whole conversation. Gives lower and steadier time to first token in long agent loops.

### Enable

Add thread={"type":"create"} to the first beta Messages request, then thread={"type":"continue","previous_message_id":"<prev id>"}, plus betas=["message-threads-2026-08-12"]. SDK helper: client.beta.messages.thread(...) then thread.send(msg).

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Page also says "in beta on every model".

### Cost impact

None: threads do not change pricing or rate limits. Prompt caching is NOT automatic: nothing is cached unless you send top-level cache_control or breakpoints, and a minimum cacheable length applies.

### Limits

- Thread expires 5 minutes after its last request (each stored response restarts the 5 min)
- API deletes a thread no more than 1 hour after last use
- Each response id can be continued once
- At most 4 cache_control breakpoints per request with thread (top-level cache_control counts as 1; system/tools breakpoints from create count again on every continue; breakpoints on earlier stored messages do not count)
- No API to list, read, or delete a thread

### Cannot combine with

- Sending system or tools on a continue request, even as null: 400
- Changing a fixed field (model, tool_choice, thinking, mcp_servers apart from auth token, context_management, output_config, container skills, top-level cache_control, set of anthropic-beta values): 400 thread_fingerprint_mismatch
- Adding or dropping fallbacks between requests of a thread: 400 thread_fingerprint_mismatch
- Message Batches: item ends with invalid_request_error
- Token counting with thread: 400
- Compaction / compaction on demand (compaction parameter or compaction block with compact-2026-09-04): 400
- Context editing except clear_thinking_20251015 with keep: "all": 400 thread_unsupported_request
- Orgs with HIPAA readiness or Inference hooks: 400 thread_unsupported_request (details.unsupported: hipaa / inference_hooks)
- More than 4 cache_control blocks: 400 thread_unsupported_request (unsupported: cache_control)
- Continue request without previous_message_id: 400 with no error_code
- Continue request after stop_reason refusal: do not continue; start new thread

### Gotchas

- Continue request returns 404 with error.details.error_code thread_not_found when the thread expired, the previous turn was not stored, a fallback model wrote the previous response, previous response still generating, different org/workspace/user/key, or new messages add something the stored conversation cannot take (e.g. first image); replay full conversation in a new create request. Also check error_code because a nonexistent model also gives 404.
- Responses do not say whether the turn was stored; you only find out on the next continue. Keep your own full copy of the conversation as source of truth.
- Do not resend earlier messages on continue: not checked, can appear twice or error (e.g. starting with the previous response errors).
- A response that ends in a tool call cut off by max_tokens is not stored.
- Thread is append-only; to edit or branch earlier messages, or compact via summary, start a new create request.
- Streaming: continue only after message_stop; a continue sent earlier can return a 404. If stream drops, resend same continue; thread_already_continued or thread_continue_in_flight means replay with a create request.
- mcp_servers URLs/auth tokens and container id are not stored: send mcp_servers and container on every request (auth token may change).
- Fallbacks (server-side-fallback-2026-07-01): a fallback model's turn is not stored; if usage.iterations has a fallback_message entry, replay in a new create request. Send fallbacks on every request or none. Sticky routing may cause full-conversation sends every turn.
- pause_turn: continue with messages: [] ; sending a new user message while paused is rejected; SDK send() with no messages does this.
- On changing system/tools (new create), strip thinking and redacted_thinking blocks for Fable 5.2/5.1, Mythos 5.2/5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5; if you send them anyway the create request can get a 400.
- When replaying, remove cache_control breakpoints from earlier messages and keep one on the last block to stay within 4; breakpoints cannot be moved or removed after sending.
- SDK helper holds the conversation only in memory; persist your own copy if it must outlive the process.
- SDK helper replays every turn if API cannot store conversation unless unsupported_request_behavior=continue_unthreaded. Beta tool runner uses a thread by default (thread=False to disable).
- Files are held by reference: keep every file the conversation uses available during the thread.
- Wait for stream end in SDK helper; helper records response at message_stop.

### Use when

- Long-running agent loop where every turn re-uploads and re-tokenizes the whole conversation
- Time to first token grows as the conversation grows
- Large request payloads dominated by repeated history, system prompt and tools
- Multi-turn chat or tool-use loop on one model with stable system, tools and settings
- Want to cut upload size per turn without changing application logic (SDK thread helper or tool runner)

### Not when

- You need ZDR or HIPAA (not eligible): send the full conversation each turn
- Batch workloads: Message Batches don't support thread
- You need context editing or compaction on the same conversation: use compaction / context-editing without thread, or start a new thread from a summary
- Conversations that rarely exceed one or two turns or run longer than 5 minutes between turns (replays cost the same as unthreaded); for cost reduction use prompt caching, which threads do not do for you

### Example

```python
client = anthropic.Anthropic()

# Turn 1: send the full conversation and create a thread
first = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    cache_control={"type": "ephemeral"},
    system="You are a support agent for Acme. Keep replies short.",
    messages=[{"role": "user", "content": "Hi! I have a question about an order."}],
    thread={"type": "create"},
    betas=["message-threads-2026-08-12"],
)

# Turn 2: send only the new message and the id of the turn 1 response.
# Leave out system and tools: the thread keeps them.
second = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    cache_control={"type": "ephemeral"},
    messages=[{"role": "user", "content": "How long does standard shipping usually take?"}],
    thread={"type": "continue", "previous_message_id": first.id},
    betas=["message-threads-2026-08-12"],
)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/message-threads (lines 1-37 (frontmatter: status, header, models, platforms, ZDR); 39-52 (how it works); 53-87 (SDK helper); 88-152 (thread field, what to send table, fixed/free fields, pause_turn); 153-170 (prompt caching, 4 breakpoints); 171-185 (streaming); 186-232 (recovery, 404, refusal, fallbacks); 233-290 (compaction, SDK helper behavior); 291-330 (errors); 331-365 (unsupported features, limitations, pricing, retention))


## On-demand compaction

Docs page: build-with-claude/compaction-on-demand (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

beta. Required beta header `compact-2026-09-04`: on the request that asks for the summary and on every later request carrying the signed block. Beta on Claude API, Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry. Bedrock has a shorter model list.

Claude API, Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry: all beta. ZDR/HIPAA: not stated in docs.

### What it does

Your app sends one request with `compaction: {"type": "summarize"}`; Claude returns a single signed `compaction` block (the summary) instead of a reply. You then use that block in place of the summarized messages in later requests.

### Enable

Beta header `compact-2026-09-04` (Python: betas=["compact-2026-09-04"] on client.beta.messages.create) plus request field `compaction={"type": "summarize"}`; optional `compaction.instructions` string

### Models

Claude API, Claude Platform on AWS, Google Cloud, Foundry: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6. Amazon Bedrock: fable-5-1, mythos-5-1, fable-5, mythos-5, opus-5-5, opus-5, sonnet-5-5, sonnet-5, haiku-5-5, opus-4-8, opus-4-7 only. Check at runtime: Models API (with beta header) `capabilities.compaction`.

### Cost impact

The summarization call is billed and rate-limited like any other request and appears as the `compaction` entry in `usage.iterations` (example: input_tokens 144, output_tokens 276). Top-level `input_tokens` and `output_tokens` are 0, so sum across `usage.iterations`. Sending the block back later adds no compaction cost. Calls that return no summary are still billed. No per-use surcharge stated.

### Limits

- `instructions`: non-blank string, max 16,384 characters; replaces the built-in summarization prompt entirely
- `max_tokens` caps the whole summarization call including thinking: allow several thousand (docs examples use 4096 and 8192)
- Exactly 1 `compaction` block per later request
- Conversation must still fit the model's context window when compacting
- Tool-runner SDK floor: Python 1.8.0, TypeScript 0.128.0, C# 12.50.0, Go 1.75.0, Java 2.65.0 (older versions send rejected params on the compaction request)

### Cannot combine with

- `context_management` on the same request as `compaction`: not allowed (status code and exact text not stated in docs)
- Threshold compaction (`compact_20260112`) cannot run on a request that carries a signed block
- `stop_sequences`, structured-output `output_config.format`, and `tool_choice` of type `any` or `tool` on a compaction request: rejected by the API
- `output_config.task_budget.remaining` with `compaction` or on requests carrying the block: 400
- Last assistant turn ends in a tool call with no result yet: 400
- More than one `compaction` block: 400
- Summarized messages left before the block: 400 `compaction_block_misplaced`
- Block `signature` or `content` modified: 400 `compaction_signature_invalid` or `compaction_content_mismatch`
- Block sent back with extra fields such as `citations: null`: 400 validation error
- `messages` with no user or assistant content: 400 `compaction_nothing_to_summarize`
- Missing beta header on compaction request: 400 saying `compaction` requires anthropic-beta: compact-2026-09-04
- Missing beta header on a later request carrying the block: 400 validation error saying `compaction` is not one of the expected content block types (message does not mention the header)
- Transient server problem: 529 `overloaded_error` with `error.details.error_code` `compaction_unavailable`; retry
- Tool runner cannot compact while its `context_management` has a compaction edit

### Gotchas

- A failed summary is still HTTP 200 with empty `content`: check `stop_reason == "compaction"` before looking for the block. Other values: `max_tokens` (raise max_tokens), `model_context_window_exceeded` (shorter instructions or fewer messages), `tool_use` (add 'do not call tools' to instructions), `refusal` and `end_turn` (continue without a summary)
- Silent mistake 1: omitting the block from later requests means Claude gets no summary
- Silent mistake 2: leaving summarized messages after the block means the API sends them to Claude again
- Block must go first in `messages` (own assistant message or first content block of the first message); remove exactly the summarized messages
- Replace history with the returned message; do not append to it
- Send the same `system` prompt and `tools` as the rest of the conversation. The summarizer reads them (never runs tools). With preserved thinking, kept-turn thinking stays valid only if `system` and `tools` match
- On preserved-thinking models, omitting the block invalidates thinking since the swap; leaving summarized messages in invalidates thinking in and after them
- Thinking block failing prefix check in the compaction request: 400 'bound to a different conversation'
- Python: if you serialize blocks yourself, use to_dict() or model_dump(exclude_none=True); plain model_dump() adds citations: null and text: null and the API rejects it. Use client.beta.messages
- Images, documents, `container_upload` blocks and fetched URLs in summarized messages are lost: re-upload or restate
- `role: "system"` messages in the summarized range are summarized too and stop applying; per-message effort they set is lost (turns fall back to top-level `output_config.effort` or the model default). Restate in a `role: "system"` message right after the next new user turn and keep it
- Token counting endpoint ignores the `compaction` parameter
- With prompt caching, `input_tokens` counts only tokens after the last cache breakpoint: add `cache_read_input_tokens` and `cache_creation_input_tokens` when estimating size. `cache_control` on the block places a breakpoint after the summary
- Streaming: block arrives whole in one `content_block_start`, then `content_block_stop`, no `content_block_delta` events; `ping` events may interleave
- Compact before you outgrow the context window, not after
- Second compaction summarizes the old summary plus everything after it; send only the newest block
- Tool runner: create it with the `compact-2026-09-04` beta (the runner does not add it); `compact_before_next_turn()` runs after the current turn and its tool calls complete

### Use when

- Your app, not the API, should decide when to summarize a long-running chat or agent conversation
- Input tokens (input_tokens + output_tokens + cache tokens of the last response) keep growing each turn and approach the context window
- You want to write your own summary prompt via `instructions` (e.g. preserve entity names and the open request)
- You need a client-side loop: check a token budget after each turn, then compact
- Using the SDK tool runner and want `compact_before_next_turn()` to compact after the current turn and its tool calls finish

### Not when

- You want the API to compact automatically at a token threshold: use threshold compaction (`compact_20260112`)
- You need the last turns kept word for word: use Compaction that keeps recent turns (separate page)
- You can't pause the conversation while the summary is written: use Compaction in the background (separate page)
- You only need to clear old tool results or thinking: that is `context_management` (context editing), which cannot share a request with `compaction`

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.beta.messages.create(
    model="claude-opus-5-5",
    # max_tokens caps the whole call, including any thinking, so allow several thousand tokens.
    max_tokens=4096,
    betas=["compact-2026-09-04"],
    messages=history,
    compaction={"type": "summarize"},
)
print(f"Stop reason: {response.stop_reason}")
```

### Sub-features

- Tool runner compaction helper: SDK tool runner method `compact_before_next_turn()` (ts/java/php `compactBeforeNextTurn()`; csharp/go `CompactBeforeNextTurn()`; ruby `compact_before_next_turn`) that sends the compaction request after the current turn and its tool calls finish and replaces the runner's history; create the runner with the `compact-2026-09-04` beta.

### Source

https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand (lines lines 1-29 (frontmatter: status, header, models, platforms); 31-110 (how it works, request, errors, streaming); 112-165 (swap rules, warnings, compact again); 167-243 (loop, tool runner helper, when to compact, instructions); 245-289 (stop_reason table and error table); 291-322 (usage, limits, interactions); 324-346 (availability, models, header))


## Background compaction (async compaction)

Docs page: build-with-claude/compaction-background (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta; beta header compact-2026-09-04 (no dates stated). Beta on every listed platform (Claude API, Bedrock, Claude Platform on AWS, Google Cloud (Google managed), Foundry); only the Bedrock model list differs.

Beta on Claude API, Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry. ZDR/HIPAA eligibility: not stated in docs.

### What it does

Runs the on-demand compaction request (compaction={"type":"summarize"}) in the background while the conversation keeps going on its full history. When the summary block arrives, you swap it in for exactly the messages that request held and keep the turns appended since.

### Enable

Beta header compact-2026-09-04 (SDK: betas=["compact-2026-09-04"] on client.beta.messages.create) plus compaction={"type":"summarize"} on the compaction request only; run it concurrently on a copy of history and splice the result with history[:sent] = [{"role":"assistant","content":summary.content}] when stop_reason == "compaction".

### Models

Claude API, AWS Platform, Google Cloud, Foundry: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6. Bedrock: same list minus fable-5-2, mythos-5-2, mythos-preview, opus-4-6, sonnet-4-6.

### Cost impact

Not stated in docs beyond: the compaction request is a separate request that counts against rate limits like any other, and two requests are open at once while it runs. No numbers given.

### Limits

- No numeric limits stated in docs
- Example only: COMPACT_AT_TOKENS = 2500 (deliberately low so a short demo compacts; set near your real input budget)
- Example only: max_tokens 8192 for conversation turns, 4096 for the compaction request
- Only one compaction request at a time (do not start another until swapped in or failed)

### Cannot combine with

- PHP SDK cannot do it: requests are synchronous, so no background compaction request
- Editing anything already in the history while the request runs breaks the swap (rule, no error text stated)
- Any stop_reason other than "compaction" means no summary: treat as failure, keep full history (causes and handling are on compaction-on-demand 'Handle a missing summary or an error')
- No HTTP status or error text stated in docs

### Gotchas

- Record the message count (sent) when you send the request; swap replaces only history[:sent], never the whole history, or you lose turns added meanwhile
- Append only while pending; never edit existing messages
- Send the request on history.copy() so concurrent appends do not mutate what was sent
- Do not start another compaction until the pending one is swapped or failed
- Send the swapped history on the first request after the block arrives so thinking produced during summarizing stays valid
- Preserved-thinking blocks in kept turns stay valid only while the 'conditions for kept thinking' hold (see compaction-thinking-blocks)
- Start compaction while the context window still has room for turns that arrive meanwhile
- Check for the finished request at the top of each turn and swap before sending that turn's request
- If still pending when the loop ends, wait and swap before saving or continuing, or the summary is lost
- Count assistant output tokens too (input_tokens + output_tokens) since the next request sends the reply
- Compaction request counts against rate limits; two requests are open at once

### Use when

- A compaction-on-demand loop stalls the user for the whole summary call
- Long chat or agent loop near its context limit that must keep responding
- You already run the 'compact in a loop' pattern and want it off the critical path
- Latency spikes on the turn that triggers compaction
- Multi-turn agent where history grows while a summary is being produced

### Not when

- Short conversations that never approach the context limit (no compaction needed)
- PHP SDK (synchronous requests), or when you can tolerate blocking: use the plain loop in compaction-on-demand
- You are near the context limit with no headroom for turns arriving during the summary (compact earlier, or use the blocking loop)

### Example

```python
import anthropic
client = anthropic.Anthropic()

def swap_in(history, summary, sent):
    if summary.stop_reason == "compaction":
        # Replace exactly the messages the compaction request held.
        # Later turns stay after the block.
        history[:sent] = [{"role": "assistant", "content": summary.content}]

# when over budget and nothing pending:
sent = len(history)
pending = executor.submit(
    client.beta.messages.create,
    model="claude-opus-5-5",
    max_tokens=4096,
    system=SYSTEM,
    betas=["compact-2026-09-04"],
    messages=history.copy(),
    compaction={"type": "summarize"},
)
# top of each turn:
if pending is not None and pending.done():
    swap_in(history, pending.result(), sent)
    pending = None
```

### Source

https://platform.claude.com/docs/en/build-with-claude/compaction-background (lines 1-28 (frontmatter: status, header, models), 30-52 (swap rules), 54-137 (rate limits, code, loop steps), 139-143 (thinking validity), 145-172 (availability, header))


## Compaction and preserved thinking

Docs page: build-with-claude/compaction-thinking-blocks (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Required beta header: compact-2026-09-04. Also thinking-binding-controls-2026-08-01 for thinking.block_binding.prefix_mismatch_behavior, and inline-tools-2026-09-15 to carry tool changes from mid-conversation system messages. Beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Google managed) and Microsoft Foundry. No dates stated in docs.

Beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry. Bedrock, Vertex AI by name, ZDR/HIPAA: not stated in docs.

### What it does

Describes when thinking blocks in turns kept after an on-demand compaction block (or after your own summary or cut) stay valid on models with preserved thinking, so the prefix check passes. Also gives a test recipe to verify the kept thinking held.

### Enable

Send beta header compact-2026-09-04 and compact via request field compaction={"type": "summarize"}; send the returned compaction block back first in messages, followed by the kept turns unchanged. For testing, add header thinking-binding-controls-2026-08-01 and thinking={"type":"adaptive","block_binding":{"prefix_mismatch_behavior":"error"}} (or "drop_block" in production).

### Models

claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6. Kept thinking only stays valid on models with preserved thinking (a model without it drops thinking blocks silently).

### Cost impact

No fee stated. Cost risk: if kept thinking is dropped (drop_block, or removing thinking/redacted_thinking blocks), Claude reads those turns without that thinking and output tokens can increase. No numbers stated.

### Limits

- On claude-sonnet-5-5 and claude-haiku-5-5, block_binding works only with thinking: {"type": "adaptive"}
- Test recipe keeps at least 1 kept turn holding a thinking block
- No numeric size or count limits stated in docs

### Cannot combine with

- Changing system or tools between the compaction request and the kept-thinking requests invalidates kept thinking (exception: a tool marked defer_loading: true that nothing has referenced)
- Mid-conversation role: "system" message placed before or between kept turns invalidates every kept thinking block after it
- First kept message with the same role as the last summarized message gets merged into it; it also cannot be a mid-conversation role: "system" message
- Summary written by your own code: kept thinking fails the prefix check; with prefix_mismatch_behavior "error" the failure is a 400 'block is bound to a different conversation'
- Summarized mid-conversation system messages: text instructions and per-message effort levels stop applying

### Gotchas

- Every compaction request since a thinking block was produced must run on a model with preserved thinking, not just the latest
- Send kept messages exactly as in history; do not resend summarized messages; no skipped or added message between last summarized and first kept
- A changed system/tools or edited message can fail the compaction request itself, not only later requests
- The API still accepts the compaction block when conditions break; the failure surfaces on the first later request that sends the kept thinking
- The compaction response does not say whether kept thinking held; the first request after the swap does
- Models that cannot read a thinking block drop it with no error, so use the same preserved-thinking model for every test step
- To change system or tools safely, compact the whole conversation first (no kept turns), then change them
- To re-state instructions, effort or tool changes: put a role: "system" message directly after the new user message (order: compaction block, kept turns, user message, system message); never before or between kept turns
- Carrying tool changes from summarized system messages needs header inline-tools-2026-09-15 on the compaction request AND every request including the block; return the block unmodified; if tool_changes field is missing nothing is applied
- Compacting again: both compactions must have run on a preserved-thinking model for a turn's thinking to stay valid; compactions from before a thinking block was produced do not count
- If your code writes the summary (including pause-after-compaction at a token threshold, turns produced while code summarized in background, or turns after a cut): strip thinking and redacted_thinking blocks from kept turns or send "drop_block" on every request including them
- Sending only your summary plus next instruction as one user message sends no earlier thinking, so later thinking is valid

### Use when

- You use on-demand compaction (compaction={"type":"summarize"}) and keep recent turns that contain thinking blocks
- You use background compaction or pause-after-compaction and turns arrive after the summary
- You get a 400 'block is bound to a different conversation' after compacting or truncating history
- input_transformations in responses contains entries with reason "prefix_binding_mismatch" in a kept turn's path
- Output tokens jump after compaction (thinking silently dropped from kept turns)
- You swap system prompt or tools around a compaction or cut the history with your own summary on a preserved-thinking model

### Not when

- You do not send thinking blocks back, or the model has no preserved thinking: skip this page
- You compact the whole conversation and keep no turns: nothing to preserve, and system/tools can change freely
- You only need the compaction mechanics: see compaction-on-demand, compaction-keep-recent-turns, compaction-background, compaction-threshold pages

### Example

```python
import anthropic
client = anthropic.Anthropic()

summary = client.beta.messages.create(
    model=MODEL, max_tokens=4096, system=SYSTEM, betas=BETAS, thinking=THINKING,
    messages=history[:2],
    compaction={"type": "summarize"},
)
if summary.stop_reason != "compaction":
    raise SystemExit(f"No summary: {summary.stop_reason}")
history = [
    {"role": "assistant", "content": summary.content},
    *history[2:],
    {"role": "user", "content": "Which day should the release go out?"},
]
third = client.beta.messages.create(
    model=MODEL, max_tokens=8192, system=SYSTEM, betas=BETAS, thinking=THINKING,
    messages=history,
)
print(f"Dropped thinking blocks: {len(third.input_transformations or [])}")
```

### Source

https://platform.claude.com/docs/en/build-with-claude/compaction-thinking-blocks (lines 1-33 (frontmatter, models, header); 34-60 (conditions); 61-95 (compact again, change system/tools); 96-107 (own summary); 108-210 (check recipe and example))


## Compaction that keeps recent turns (keep-tail compaction)

Docs page: build-with-claude/compaction-keep-recent-turns (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Beta header `compact-2026-09-04` required on both the compaction request and later requests. Beta on Claude API, Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry; Bedrock supports a shorter model list.

Claude API: beta. Amazon Bedrock: beta (fewer models). Claude Platform on AWS: beta. Claude Models on Google Cloud (Google managed): beta. Microsoft Foundry: beta. ZDR/HIPAA eligibility: not stated in docs.

### What it does

On-demand compaction where you summarize only the older turns and send the last few turns word for word after the returned compaction block. No parameter selects the kept turns; you choose a cut point in your own history.

### Enable

Send `betas=["compact-2026-09-04"]` and `compaction={"type": "summarize"}` with only the older messages; then build history as `[{"role": "assistant", "content": summary.content}, *recent_turns]`. Check `summary.stop_reason == "compaction"`.

### Models

Claude API, Claude Platform on AWS, Google Cloud, Foundry: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6. Bedrock: Fable 5.1, Mythos 5.1, Fable 5, Mythos 5, Opus 5.5, Opus 5, Sonnet 5.5, Sonnet 5, Haiku 5.5, Opus 4.8, Opus 4.7 (not Opus 4.6, Sonnet 4.6, Fable 5.2, Mythos 5.2, Mythos Preview).

### Cost impact

Not stated in docs beyond: kept turns go back to Claude at full length, so the more you keep, the less room compaction frees. The compaction request is a separate API call over the older turns.

### Limits

- Docs example: COMPACT_AT_TOKENS = 2500 (deliberately low for demo; set near your real input budget)
- Docs example: KEEP_TURNS = 2; a turn = one user message + its assistant reply; split = -2 * KEEP_TURNS
- Docs example: compaction request max_tokens=4096; normal requests max_tokens=8192
- Compact only when turn count > KEEP_TURNS so the older part is never empty

### Cannot combine with

- Messages sent in the compaction request must not end in an assistant turn with an open tool call (no result yet): the API rejects the compaction request (error text/HTTP status not stated in docs)
- Cut must keep each tool call and its result on the same side
- Thinking blocks in kept turns stay valid only under the 'conditions for kept thinking' (preserved-thinking models); the cut must fall between a reply and the next user message, or at the end of a request you already made

### Gotchas

- The API summarizes every message it is sent, so you must leave the kept turns OUT of the compaction request yourself
- Kept turns must be sent exactly as they are in history, thinking blocks included
- Block goes first, then kept turns, then the new user message
- Both the compaction request and later requests need the beta header
- Cut so kept turns start with a user message (splitting by -2*KEEP_TURNS)
- Keeping more turns frees less context
- Check stop_reason == 'compaction' before swapping history
- Kept thinking can become invalid if the cut falls in the wrong place

### Use when

- Whole-history compaction loses the exact wording of the last few exchanges the model still needs
- A long chat/agent loop crosses an input-token budget and you want recent turns verbatim after a summary
- Follow-up questions refer to 'what you just said' and a summary-only history breaks them
- You already run the on-demand compaction loop and want to preserve a verbatim tail
- Preserved-thinking conversations where recent thinking blocks must survive compaction

### Not when

- You don't need a verbatim tail: use plain on-demand compaction (compaction-on-demand page)
- Tail turns are huge and you need maximum context freed: keeping them negates savings

### Example

```python
import anthropic
client = anthropic.Anthropic()

summary = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    system=SYSTEM,
    betas=["compact-2026-09-04"],
    messages=older,
    compaction={"type": "summarize"},
)
if summary.stop_reason == "compaction":
    history = [{"role": "assistant", "content": summary.content}, *recent]
```

### Source

https://platform.claude.com/docs/en/build-with-claude/compaction-keep-recent-turns (lines 1-31 (frontmatter: status, header, models, platforms); 33-47 (cut rules, tool-call constraint); 49-134 (JSON and loop example); 136-140 (thinking validity); 142-163 (availability))
