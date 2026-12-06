# Prompt caching on the Claude API (core)

## What this covers
- How to turn prompt caching on (top-level automatic `cache_control` or block-level breakpoints), TTLs (5m, 1h), per-model prices, minimum cacheable lengths.
- What invalidates a cache, tool-definition caching (`mcp_toolset`, `defer_loading`, server-tool auto-breakpoints), thinking-block rules, workspace isolation.
- Pre-warming with `max_tokens: 0`, Batch API and parallel-request behaviour, and the beta cache diagnostics feature that reports why a request missed.
- Caching is opt-in on the Messages API. Code that never sets `cache_control` is not opted in (see "Enabling caching"). Only Managed Agents has it always on.
- Tags: [inference: ...] marks a claim that is not stated in the docs. Everything else was checked against the prompt-caching, tool-use-with-prompt-caching, cache-diagnostics, pricing and mid-conversation-system-messages pages.

## Recognize the opportunity
- `client.messages.create` in loops, agents, subagents, evals or tests with no `cache_control` anywhere, `cache_read_input_tokens` always 0, large repeated system prompt, tools or documents. See "Enabling caching".
- Estimating whether caching pays off, or choosing a model for a cache-heavy workload. See "Prices".
- Haiku 5.5 with large documents: crossing 100,000 prompt tokens (cached tokens count) multiplies cost 5x. See "Prices".
- Both cache fields 0 with `cache_control` set, small prompts, especially Haiku 4.5 or Opus 4.5/4.6. See "Minimum cacheable length".
- `cache_creation_input_tokens` large on every request and reads 0. See "Gotchas".
- Agent loops adding many blocks per turn, reads dropping to 0 mid-session. See "20-block lookback".
- Gaps over 5 minutes between calls, scheduled jobs sharing a big prefix, input-token rate limits. See "1-hour TTL".
- Fan-out of parallel subagents or evals with an identical prefix. See "Gotchas".
- Batch jobs with thousands of requests sharing a prefix. See "Batch API".
- Harness edits the system prompt, tool list, `tool_choice`, thinking or effort between turns. See "What invalidates" and "Mid-conversation system messages".
- Large tool catalogs or MCP toolsets resent every turn. See "Tool definitions".
- Latency-sensitive first request. See "Pre-warming".
- Cache reads unexpectedly drop and you cannot tell why. See "Cache diagnostics".
- Cost dashboards logging only `input_tokens`. See "Usage fields".

## Core rules and numbers

### Enabling caching
- On the Messages API caching is opt-in via `cache_control`, at the top level or on blocks. [inference: that a request with no `cache_control` is processed uncached, at full input price and with no error, follows from "opt in"; the docs do not state it verbatim. The no-error wording is explicit only for prompts under the minimum length.]
- One top-level `cache_control: {"type": "ephemeral"}` field enables automatic caching: the breakpoint goes on the last cacheable block and moves forward as the conversation grows. An ineligible last block is skipped backward silently; if none is found, nothing is cached.
- `ephemeral` is the only cache type.
- Top-level `cache_control` works on every platform except Amazon Bedrock (`bedrock-runtime`), which returns 400. Use block-level breakpoints there.
- Prompt caching is on `client.messages`, no beta prefix and no `anthropic-beta` header. `client.beta.prompt_caching.messages` in old samples causes `AttributeError: 'Beta' object has no attribute 'prompt_caching'` (prompt-caching FAQ). Cache diagnostics is the exception (see below).

```python
client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    cache_control={"type": "ephemeral"},
    system="...",
    messages=[...],
)
```

### Prices
Multipliers on base input: 5m write 1.25x, 1h write 2x, read 0.1x by default. Breakpoints are free; you pay for writes, reads and uncached tokens. Multipliers stack with the Batch API discount, long-context pricing and data residency. A prefix reused once within 5 minutes already pays off; one-shot prompts just pay the 25% write premium.

Read multiplier exceptions: 0.025x on Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1; 0.05x on Opus 5.5 and Sonnet 5.5; 0.1x on everything else.

Per MTok:

| Model | Base | 5m write | 1h write | Read | Output |
|---|---|---|---|---|---|
| Fable 5.2 | $8 | $10 | $16 | $0.20 | $40 |
| Fable 5.1 | $10 | $12.50 | $20 | $0.25 | $50 |
| Fable 5 | $10 | $12.50 | $20 | $1 | $50 |
| Opus 5.5 | $4 | $5 | $8 | $0.20 | $20 |
| Opus 5, 4.5-4.8 | $5 | $6.25 | $10 | $0.50 | $25 |
| Sonnet 5.5 | $2 | $2.50 | $4 | $0.10 | $10 |
| Sonnet 5 | $2 | $2.50 | $4 | $0.20 | $10 |
| Sonnet 4.6, 4.5 | $3 | $3.75 | $6 | $0.30 | $15 |
| Haiku 4.5 | $1 | $1.25 | $2 | $0.10 | $5 |
| Haiku 5.5, up to 100,000 prompt tokens | $0.10 | $0.125 | $0.20 | $0.01 | $0.50 |
| Haiku 5.5, over 100,000 prompt tokens | $0.50 | $0.625 | $1 | $0.05 | $2.50 |

- Haiku 5.5 is priced by prompt length. Cache reads and writes count toward prompt length.
- Caching on Sonnet 5.5 or Opus 5.5 gives a 20x discount versus base on the cached portion.
- Mythos 5 has its own price row on the pricing page: $10 base, $12.50 5m write, $20 1h write, $1 read (0.1x, same as Fable 5), $50 output (limited availability).

### Minimum cacheable length
Shorter prompts are processed without caching and no error is returned, even with `cache_control` set. If both `cache_creation_input_tokens` and `cache_read_input_tokens` are 0, suspect the minimum. Applies on Claude API, AWS Claude Platform, Google-managed, Foundry.

| Minimum tokens | Models |
|---|---|
| 512 | Fable 5.2/5.1/5, Mythos 5.2/5.1/5, Opus 5.5, Opus 5, Sonnet 5.5, Haiku 5.5 |
| 1,024 | Opus 4.8, Sonnet 5, Sonnet 4.6, Sonnet 4.5 |
| 2,048 | Mythos Preview, Opus 4.7 |
| 4,096 | Opus 4.6, Opus 4.5, Haiku 4.5 |

Padding or consolidating content to reach the threshold can be worthwhile.

### TTL and refresh
- Default lifetime 5 minutes, refreshed free on each read. There is no way to clear the cache manually.
- Lifetime is measured from the start of the request that writes or reads the entry, not the end of its response. A 4-minute streaming response leaves about 1 minute for the follow-up.

### 1-hour TTL
- Syntax: `"cache_control": {"type": "ephemeral", "ttl": "1h"}`. Write costs 2x base. Latency is the same for both TTLs.
- Available on Claude API, Bedrock (both), AWS Claude Platform, Google-managed, Foundry.
- Keep 5m for prompts used more often than every 5 minutes (free refresh). Use 1h for prompts used every 5 minutes to every hour, slow side-agents, idle chat users, or better rate-limit utilization: cache hits are not deducted against your rate limit.
- Mixing: 1h and 5m can share a request but longer-TTL entries must appear before shorter-TTL ones. Billing: reads up to position A (last hit), 1h writes for B minus A, 5m writes for C minus B (C is the last breakpoint).
- A read of a 5m entry restarts its 5-minute lifetime even if the request now sets 1h. A 5m hit does not count if a later 1h block is a miss.
- `usage.cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens` break down writes; `cache_creation_input_tokens` is their sum.

### Usage fields
- `total_input_tokens = cache_read_input_tokens + cache_creation_input_tokens + input_tokens`.
- `input_tokens` counts only tokens after the last breakpoint, so a tiny value is normal with caching. Rate limits and cost use the sum.
- Both cache fields 0 means not cached. When streaming, read them on `message_start`.

### Hierarchy and what is cacheable
- Prefix order: `tools`, `system`, `messages`. A change at one level invalidates it and everything after. Put static content first, varying content last. Hits need 100% identical segments (text and images) up to and including the breakpoint block.
- Cacheable: tool definitions, system blocks, text in user and assistant turns, images and documents (user turns), `tool_use` and `tool_result` blocks.
- Not directly cacheable: thinking blocks, sub-content blocks such as citations (cache the top-level document instead), empty text blocks.

### Breakpoints: limits and combining
- Maximum 4 breakpoints per request. Automatic caching uses one slot.
- Automatic plus block-level can be combined (explicit breakpoint on system prompt, top-level for the growing tail). Errors: last block has explicit `cache_control` with a different TTL returns 400; 4 explicit breakpoints already present returns 400; same TTL on the last block is a no-op.

```json
{
  "cache_control": { "type": "ephemeral" },
  "system": [{"type": "text", "text": "You are a helpful assistant.",
    "cache_control": { "type": "ephemeral" }}]
}
```

### 20-block lookback
- For each breakpoint the system checks at most 20 positions backward (counting the breakpoint) for a prior write. A turn that adds 20 or more blocks since the last write misses; add a second explicit breakpoint nearer that earlier position.
- On the Claude API a run of consecutive `tool_use` blocks counts as one position, as does a run of consecutive `tool_result` blocks.

### Automatic vs explicit
- Start with automatic caching for multi-turn conversations; one breakpoint at the end of static content is usually enough. Use explicit breakpoints when sections change at different rates (tools rarely, RAG context daily), when you need control, or when turns can add 20+ blocks. Typical 4-breakpoint layout: tools, system, RAG context, conversation tail. Varying per-request blocks go after the breakpoint.

### What invalidates the cache
The thinking and effort effect on tools and system caches is model-specific (prompt-caching page, "Thinking and prompt caching"). The `disable_parallel_tool_use` row comes from the tool-use-with-prompt-caching page, not the main caching page. Toggling citations or web search invalidates system and messages; tools stay valid.

| Change | Invalidates |
|---|---|
| Tool definitions (names, descriptions, parameters) | everything |
| Web search toggle, citations toggle, speed (fast mode) | system and messages |
| `tool_choice`, adding/removing images, `disable_parallel_tool_use` | messages |
| Thinking config, `output_config.effort` | messages; on some models also system/tools |

- Setting effort explicitly to the model default equals omitting it and does not invalidate. On models supporting per-message effort, an effort change in a `role: system` message inside `messages` keeps the prefix intact.

### Mid-conversation system messages
- On Fable 5.2/5.1/5, Mythos 5.2/5.1/5, Opus 5.5, Opus 5, Opus 4.8, Sonnet 5.5 and Haiku 5.5, append a `{"role": "system"}` message to `messages` instead of editing the top-level `system` field to add an instruction without invalidating caches. Not available on Sonnet 5.
- Mid-conversation tool changes are beta on the same models. Beta header `inline-tools-2026-09-15` (Claude API, Claude Platform on AWS, Google Cloud Anthropic managed, Microsoft Foundry) lets a `tool_addition` block in a mid-conversation system message add or change a tool while `tools` stays unchanged, including defining a tool by value. On Google Cloud (Google managed) and Amazon Bedrock use `mid-conversation-tool-changes-2026-07-01`, which does not cover defining a tool inside `tool_addition`. Exception: a `tools` array with no non-deferred tool pays one full cache miss for the first tool defined this way.

### Thinking blocks
- Thinking blocks cannot carry `cache_control` but are cached as request content when passed back, and count as input tokens when read from cache.
- Opus 4.5+ Opus models, Sonnet 4.6+ Sonnet models, Haiku 5.5 and all Fable/Mythos models keep prior thinking blocks by default, so a non-tool-result user message keeps the cache valid. On other models, adding non-tool-result user content strips earlier thinking blocks and invalidates the cache after them. Tool-result-only user turns never invalidate. Echo assistant content back unchanged.

### Tool definitions
- Put `cache_control: {"type": "ephemeral"}` on the last tool in `tools`; it caches everything from the first tool through that one. For `mcp_toolset`, computer use and browser use toolsets, put it on the toolset entry itself (order inside an MCP toolset is not controllable); it is not accepted inside a member's `configs` entry.
- Computer-use batch actions: a marker on any member `tool_use`/`tool_result` takes effect at end of batch; several markers act as one breakpoint but each counts toward the limit of 4, so use at most one per turn.
- `defer_loading` tools are not in the prefix; discovered tools are appended inline as `tool_reference` blocks, so prefix and cache stay intact (also true for strict-mode grammar caching). Start with a small cached always-loaded set.
- Server tools (web search, web fetch, code execution): when prompt caching is enabled on the request, the API adds a 5-minute breakpoint on the server tool result before the next loop iteration, regardless of your TTL. Shows as `ephemeral_5m_input_tokens` writes even if all markers are 1h. [inference: a request with no `cache_control` at all gets none; the docs say "when your request has prompt caching enabled".]

```json
"tools": [
  {"name": "get_weather", "...": "..."},
  {"name": "get_time", "...": "...",
   "cache_control": { "type": "ephemeral" }}
]
```

### Workspace isolation
- Caches are isolated per workspace on Claude API, Claude Platform on AWS and Microsoft Foundry; Google-managed Claude and Bedrock isolate by organization. Separate prod/test workspaces or per-project keys never share entries. Diagnostics needs the same workspace; compare the `anthropic-workspace-id` response header.

## Gotchas that cause silent waste or failure
- Under the minimum: no error, no caching (see table).
- Breakpoint on a per-request-varying block (timestamp, request id, incoming user message): writes every time, never reads. Lookback only finds earlier writes, not stable content behind the breakpoint. Automatic caching has the same flaw if the last block varies; put an explicit breakpoint at the end of the static prefix.
- Long agent turns beyond 20 blocks miss the lookback.
- Concurrent requests: a cache entry becomes available only after the first response starts. For parallel requests sharing a prefix, send one, wait for its response to begin, then send the rest; otherwise each pays a write.
- Clock starts at request start; long generations and slow tool gaps eat the 5 minutes.
- A per-request value (timestamp, request ID) interpolated into the system prompt changes it and invalidates everything after it (`system_changed`); nondeterministically serialized tool `input_schema` JSON does the same for tools (`tools_changed`). [inference: a date, user name or session id early in the system prompt behaves the same way; the docs name timestamps and request IDs.]
- Nondeterministic serialization: some languages (for example Swift and Go) randomize key order in `tool_use` content blocks during JSON conversion, breaking caches. Sort keys, keep tool order fixed, treat history as append-only, echo assistant content and tool results verbatim, do not truncate earlier messages (prompt-caching troubleshooting list and cache-diagnostics table).
- Toggling `tool_choice`, thinking, effort, images, web search or citations mid-conversation drops reads.
- 400s after adding top-level `cache_control` to code that already has explicit blocks with a different TTL or four explicit breakpoints.
- Unexpected `ephemeral_5m` writes with 1h markers are the server-tool auto-breakpoint.
- Logging only `input_tokens` under-reports spend.
- Different workspaces do not share cache; the first call in each is a miss.

## Recipes

### Pre-warming
`max_tokens: 0` writes the cache without generating: empty `content`, `stop_reason: "max_tokens"`, full `usage`, no output tokens billed. Preferred over the old `max_tokens=1` trick. Put the breakpoint on the last block shared with the follow-up (system or tools), not the placeholder user message, and use the same thinking config and `output_config.effort`. Rejected with `invalid_request_error` if `stream: true`, `thinking.type` enabled, `output_config.format` (structured outputs), or `tool_choice` type `tool` or `any`; also rejected inside Message Batches. A pre-warm still incurs a write charge. The 5-minute lifetime counts from the start of the request, so re-warm at least every 5 minutes (docs) or use the 1h TTL. [inference: re-warming every 4 minutes leaves margin; the docs do not give 4.]

```python
client.messages.create(
    model="claude-opus-5-5",
    max_tokens=0,
    system=[{"type": "text", "text": "...", "cache_control": {"type": "ephemeral"}}],
    messages=[{"role": "user", "content": "warmup"}],
)
```

### Batch API
Caching works in Message Batches but hits are best-effort because requests run concurrently in any order. Cheapest recipe: submit one request carrying the shared prefix with a 1h cache block, wait for completion, then submit the rest. Batches commonly take 5 minutes to 1 hour, so 1h beats 5m. The batch discount stacks with cache multipliers.

### Cache diagnostics (beta)
Namespace `client.beta.messages` / `ant beta:messages`. Claude API only (not Managed Agents), every model, same workspace; fingerprints expire quickly so compare closely spaced requests. Never blocks or fails the request. Opt in on every turn including turn 1: pass `diagnostics={"previous_message_id": None}` on turn 1, then the prior response id. The API stores a fingerprint only for requests that include the object. When streaming it arrives on `message_start`. Response field `diagnostics.cache_miss_reason`.

```python
r2 = client.beta.messages.create(
    model="claude-opus-5-5", max_tokens=1024,
    cache_control={"type": "ephemeral"},
    system=SYSTEM, messages=messages,
    diagnostics={"previous_message_id": r1.id},
)
print(r2.diagnostics)
```

`cache_miss_reason.type` values (earliest divergence only; fix it first):

| Type | Meaning |
|---|---|
| `model_changed` | cache is per model |
| `system_changed` | e.g. timestamp or request id in system |
| `tools_changed` | tools added/removed/reordered, or nondeterministic schema serialization |
| `messages_changed` | history edited or truncated, assistant/tool_result re-serialized |
| `previous_message_not_found` | no fingerprint; not evidence your request changed |
| `unavailable` | other differences (`tool_choice`, thinking, `context_management`, `output_config`, `output_format`, different `anthropic-beta` headers) or very long conversations |

- The four `*_changed` types carry `cache_missed_input_tokens` (byte-length estimate, magnitude only). `diagnostics` null means no divergence or no opt-in; `{cache_miss_reason: null}` means comparison pending, check next turn.
- Triage with a real `previous_message_id`, combined with `usage.cache_read_input_tokens`:
  - null and high reads: hit.
  - null and low/zero reads: requests match but the entry expired or the prompt is under the minimum.
  - `*_changed` and low reads: fix the change.
  - `*_changed` and high reads: rare, low impact.
  - First turn always null.

## Sources
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching
- https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics
- https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages
- https://platform.claude.com/docs/en/about-claude/pricing
