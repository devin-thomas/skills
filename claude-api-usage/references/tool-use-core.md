# Tool use: core contract, cost and failure rules

## What this covers

- The tool-use contract: client tools, Anthropic-schema tools, server tools; the agentic loop keyed on `stop_reason`.
- Defining tools (descriptions, `input_examples`, `strict`, `tool_choice`), formatting `tool_result` blocks, parallel calls, the SDK tool runner.
- Context and cost levers: prompt caching on tools, tool search (`defer_loading`), programmatic tool calling, context editing/compaction.
- Silent-waste and 400-error gotchas, per-model overhead numbers, version-dated tool type strings and beta headers.
- Evidence status: every claim in this file is `reader-only` (one reader, low risk, not double-checked). Re-verify numbers and model lists against the live docs before hard-coding them. Items marked [reader-only] below are the high-impact ones to re-check first.

## Recognize the opportunity

- `cache_read_input_tokens` near zero on an agent that toggles `tool_choice`, thinking, or `output_config.effort` per request: see "Cache invalidators".
- Cache hit rate collapses after the agent appends a tool to `tools` mid-task: see "Cache invalidators".
- Thousands of requests resend the same large `tools` array/system prompt with no `cache_control`: see "Prompt caching on tools".
- Many MCP/custom tools (10+) or large baseline input tokens each call: see "Tool search and defer_loading".
- Hundreds of stale `tool_result` blocks, or input tokens growing linearly each turn: see "Context levers" and "Tool runner compaction".
- Chains of 5+ small tool calls whose intermediate output the model never needs: see "Programmatic tool calling".
- Tool returns tens of KB of retrieved text re-sent every turn: see "Caching tool results".
- Trace shows serial independent reads, 1.0 tool_use blocks per message: see "Parallel tool calls".
- Code uses `tool_choice` `any`/`tool` as forced-JSON trick and is migrating to Opus 5.5 / Sonnet 5.5 / Fable or Mythos 5.x: see "Forced tool use".
- Retry/validate-JSON loops around tool inputs, `"2"` instead of `2`: see "Strict mode".
- Hand-written `while stop_reason == "tool_use"` loop with no iteration cap: see "Tool runner".
- Small high-volume calls with tools and surprising input token counts: see "Per-model tool-use overhead".
- Pinned old tool type strings (`web_search_20250305`, `text_editor_20250124` on Claude 4+) or missing-beta-header errors: see "Tool type strings and beta headers".

## Rules and numbers

### The loop

- Drive client tools with `while response.stop_reason == "tool_use"`. Exit on `end_turn`, `max_tokens`, `stop_sequence`, `refusal` and handle each.
- Iterate over EVERY `tool_use` block, not the first. Re-send the full assistant content unchanged.
- Thinking blocks in the latest assistant message cannot be modified: altering them gives 400 `thinking or redacted_thinking blocks in the latest assistant message cannot be modified`.
- Server tools (`web_search`, `web_fetch`, `code_execution`, `tool_search`) run an internal loop with an iteration cap. At the cap the response has `stop_reason: "pause_turn"`: re-send the conversation including the paused response to continue. `pause_turn` is not completion; treating it as done returns truncated answers.
- If Claude calls a server tool and a client tool in the same parallel group, you get `stop_reason: "tool_use"` with a `server_tool_use` block lacking a result. Return only the client `tool_result`s.

### tool_result formatting (400 errors)

- `tool_result` blocks come FIRST in the user message content array, immediately after the assistant `tool_use` turn, no messages in between. Any text goes AFTER all tool results. Violation: 400 `tool_use ids were found without tool_result blocks immediately after`.
- If the assistant turn also called a server tool with no result block yet, the user message must contain ONLY `tool_result` blocks, else 400 (`was found without a corresponding <name>_tool_result block`). Keep the same `tools` array when resuming.
- Every `tool_use` gets a `tool_result`, even unrun ones (`is_error: true` with an explanation).
- `content` may be a string or a list of text, image, document or `search_result` blocks; it is optional. To return structured data from a runner tool, encode it as a string.
- Errors: return `is_error: true` with an instructive message ("Rate limit exceeded. Retry after 60 seconds."), not "failed". For invalid calls Claude retries 2-3 times before apologizing. Server tools need no `is_error` handling.
- Keep results high-signal: stable identifiers (slugs, UUIDs), only fields needed for the next step.
- Computer/browser toolset member results allow only text and image blocks (browser adds one `browser_state` block) and must echo `toolset_name`.

### Defining tools

- Descriptions are the largest factor in tool performance: at least 3-4 sentences covering what it does, when to use / not use it, what each parameter means, caveats.
- Consolidate related operations into one tool with an `action` parameter; namespace names (`github_list_prs`, `slack_send_message`). `name` must match `^[a-zA-Z0-9_-]{1,128}$`.
- `input_examples`: array of valid example inputs for tools with nested objects, optional params or format-sensitive inputs. Each must validate against `input_schema` or the API returns 400. Cost: about 20-50 tokens simple, 100-200 complex nested. Not supported on server tools, `computer_toolset_20260801`, `browser_toolset_20260801`.
- Do not put a parameter asking for the model's "reasoning" or step-by-step thinking in a tool schema: it can trigger a `reasoning_extraction` refusal. Ask for a short explanation or supporting evidence.
- Always parse tool input with `json.loads()`/`JSON.parse()`. Unicode and forward-slash escaping differs between model versions, so raw string comparison on serialized input breaks.

### Strict mode

- `strict: true` is a top-level property of the tool definition (beside `name`, `description`, `input_schema`). It gives grammar-constrained, schema-valid inputs and guaranteed-valid tool names, and removes validate-and-retry loops. Include `additionalProperties: false`. Without it: `"2"` instead of `2`, missing required fields.
- Available on all models. Not accepted on `mcp_toolset`, `computer_toolset_20260801`, `browser_toolset_20260801`. A user-defined strict tool cannot list a code-execution caller in `allowed_callers`.
- Schemas are cached up to 24 hours since last use. No PHI in schema property names, `enum`, `const` or `pattern` values.
- `pattern` supports only a regex subset: anchored patterns with basic quantifiers, classes, groups. Backreferences, lookarounds, word boundaries and large `{n,m}` ranges fail with 400 `Unsupported regex feature in pattern field`.

### tool_choice

| Value | Behavior |
|---|---|
| `auto` | Model decides. Works on every model. |
| `none` | No tool calls. Works on every model. |
| `any` / `tool` | Forces a call. 400 on Fable 5.2, Mythos 5.2, Opus 5.5, Sonnet 5.5, Fable 5.1, Mythos 5.1. Also rejected with manual extended thinking (`thinking: {type: "enabled"}`). Opus 5, Haiku 5.5 and others still accept it. |

- Forced (`any`/`tool`) prefills the assistant turn: no text before `tool_use`, and thinking is skipped on every model that accepts it (including models with thinking on by default, per reader notes). To keep thinking or a preamble, use `auto` and instruct in the user message ("Use the get_weather tool in your response.").
- Guaranteed structured call: `tool_choice {"type": "any"}` + `strict: true` on models that accept forced use. On the newest models use `auto` + `strict`, or structured outputs for a fixed JSON shape.
- `disable_parallel_tool_use: true` goes INSIDE the `tool_choice` object, not top-level. `auto`: at most one call (text still allowed). `any`/`tool`: exactly one. Set it on the request that returns the `tool_use`; later has no effect on earlier calls.

### Per-model tool-use overhead [reader-only]

Hidden tool-use system prompt tokens, added on top of `tools` tokens, `tool_use` and `tool_result` blocks. `tool_choice: none` with no tools adds 0.

| Model | auto / none | any / tool |
|---|---|---|
| Opus 5.5 | 286 | n/a (unsupported) |
| Sonnet 5.5 | 286 | n/a (unsupported) |
| Opus 5 | 286 | 406 |
| Haiku 5.5 | 286 | 406 |
| Sonnet 5 | 354 | 474 |
| Opus 4.8 | 290 | 410 |
| Opus 4.7 | 675 | 804 |
| Opus 4.6, Sonnet 4.6 | 497 | 589 |
| Opus 4.5, Haiku 4.5 | 496 | 588 |

### Parallel tool calls

- On by default on Claude 4 and later.
- Return ALL `tool_result`s for a batch in ONE user message: `[{assistant: [tool_use_1, tool_use_2]}, {user: [tool_result_1, tool_result_2]}]`. One user message per result "teaches" Claude to stop parallelizing and silently raises turns and cost. Execution order/concurrency is your choice.
- Measure: average `tool_use` blocks per tool-calling message (should be above 1.0).
- Prompt to raise parallelism: "For maximum efficiency, whenever you need to perform multiple independent operations, invoke all relevant tools simultaneously rather than sequentially." A stronger `<use_parallel_tool_calls>` block exists in the docs for when that is not enough.
- Claude Fable 5.1 may issue fewer parallel calls in long agent loops where next reads are only implied (custom coding agents, bash/text-editor harnesses, computer use); the docs point to a batching instruction in the Fable 5.1 prompting guide.

### Tool type strings and beta headers [reader-only]

| Tool | Type string(s) | Beta header |
|---|---|---|
| web_search | `web_search_20260318` / `20260209` / `20250305` | none |
| web_fetch | `web_fetch_20260318` / `20260309` / `20260209` / `20250910` | none |
| code_execution | `code_execution_20260521` / `20260120` / `20250825` | none |
| advisor | `advisor_20260301` | `advisor-tool-2026-03-01` |
| MCP | `mcp_toolset` | `mcp-client-2025-11-20` |
| memory / bash | `memory_20250818`, `bash_20250124` | none stated |
| text editor | `text_editor_20250728` (Claude 4+), `text_editor_20250124` (older) | none stated |
| computer / browser | `computer_toolset_20260801`, `browser_toolset_20260801` | none |
| legacy computer | `computer_20251124` / `computer_20250124` | `computer-use-2025-11-24` / `computer-use-2025-01-24` |
| tool search | `tool_search_tool_regex_20251119`, `tool_search_tool_bm25_20251119` (undated aliases `tool_search_tool_regex`, `tool_search_tool_bm25` resolve to latest) | none stated |

- Newer web versions: `20260209` dynamic content filtering; `web_fetch_20260309` cache-bypass; `20260318` response-inclusion control. `code_execution_20260120` adds programmatic tool calling; `20260521` discloses the per-cell time limit; `code_execution_20250522` is Python-only legacy.

### Computer / browser toolsets

- `computer_toolset_20260801` and `browser_toolset_20260801` are single entries with no `name`. Dispatch on `toolset_name` AND `name` (names like `screenshot` collide); echo `toolset_name` in results.
- They reject `strict`, `input_examples`, `tool_choice` type `tool` naming them, entry-level `defer_loading`, and `fine-grained-tool-streaming-2025-05-14`. `configs` keys are member names with only `enabled`/`defer_loading`; disabling every member is rejected. Run batch actions sequentially, stop at first failure. `allowed_callers` accepts only `["direct"]`.
- `defer_loading` is per member in `configs`, same value for all enabled members. `cache_control` goes on the entry, not in member configs; do not put it on an entry whose members defer.

## Gotchas that cause silent waste or failure

### Cache invalidators

- Changing `tool_choice`, the thinking configuration, or `output_config.effort` between requests causes cache misses on message content. Tool definitions and system prompts stay cached; message blocks are reprocessed. Keep them constant for a cached conversation, or put the `cache_control` breakpoint before the variation point.
- Adding a tool to `tools` mid-conversation breaks the cache. Declare it with `defer_loading: true` from the first request and let tool search load it inline.
- A `defer_loading: true` tool cannot also carry `cache_control`; put breakpoints on non-deferred tools.

### Prompt injection and tool results

- Instructions inside `tool_result` content are treated as untrusted; Claude may refuse or ask for confirmation. Send your instructions in a `user` turn after the `tool_result` (or a mid-conversation system message on supported models). Keep untrusted content inside `tool_result` blocks, not system prompts or plain user text.

### Migration traps

- Forced `tool_choice` breaks on Opus 5.5 / Sonnet 5.5 / Fable 5.x / Mythos 5.x (see table). Replace with `auto` + `strict` or structured outputs.
- Extraction/classification agents forced to call a tool get no thinking and may degrade on hard cases.
- Pinned old tool versions miss newer features (see type-string table).

## Recipes

### Prompt caching on tool definitions

For a high-volume agent with stable tools, enable caching from the start. `cache_control` is accepted on all tools. Cache write is a 25 percent markup over base input pricing and pays back on the second request that hits the cache.

### Tool search and defer_loading

- Add tool search at 10+ tools, or once baseline context is noticeable. It costs one extra turn per lookup.
- Set `defer_loading: true` on tools and include a tool search tool that is NOT deferred. At least one tool must load immediately, else 400 `All tools have defer_loading: true`.

### Context levers (recommended order for a high-volume agent)

1. Prompt caching (repeat cost of stable definitions).
2. Tool search at 10+ tools (definition bloat).
3. Context editing for long conversations (stale `tool_result` blocks).
4. Programmatic tool calling for repetitive chains of small calls (round trips).

### Programmatic tool calling

- `allowed_callers`: `"direct"` (default) or `"code_execution_20260120"`. Omitting `"direct"` (`{"allowed_callers": ["code_execution_20260120"]}`) guides Claude to call the tool only from code execution. Either caller string works with either code-execution version; response blocks always tag `caller` as `code_execution_20260120`. Intermediate results stay out of conversation history. Server `tool_use` blocks include a `caller` field.

### Caching tool results

Large results (document search hits) can carry `cache_control`. Python/TS: modify the result inside the runner loop. C#: no hook. Go: `cache_control` only on inner content blocks. Java: `ofBlocks()` with `cacheControl` on the inner text block. PHP: build the `tool_result` yourself and `pushMessages()`.

### Tool runner

```python
@beta_tool
def calculate_sum(a: int, b: int) -> str:
    """Add two numbers together."""
    return str(a + b)

runner = client.beta.messages.tool_runner(
    model="claude-opus-5-5", max_tokens=1024,
    tools=[calculate_sum], messages=messages)
final = runner.until_done()
```

- Use instead of a hand-written loop: `@beta_tool` (Python; `@beta_async_tool` for async), `betaZodTool`/`betaTool` (TypeScript). It runs tools, manages history, wraps exceptions as `is_error` results, handles parallel results. `until_done()` returns the final message; `max_iterations` bounds the loop (runaway-cost guard).
- Still beta on every model and platform. TypeScript runner does not validate Claude's input at runtime.
- Exceptions return only the message (Python also the type); Python logs the stack trace. `ANTHROPIC_LOG=info|debug` works in Python, TypeScript, Java only; elsewhere log inside the tool.

### Tool runner compaction

- Threshold mode: add an entry of type `compact_20260112` to `context_management.edits`; create the runner with beta `compact-2026-01-12` (the runner does not add it).
- On-demand mode: `compact_before_next_turn()`. A runner cannot compact on demand while `context_management` holds a `compact_20260112` entry: pick one mode.

### Strict tool definition

```json
{
  "name": "get_weather",
  "strict": true,
  "input_schema": {
    "type": "object",
    "properties": {"location": {"type": "string"}},
    "required": ["location"],
    "additionalProperties": false
  }
}
```

### Disable parallel calls

```python
tool_choice={"type": "auto", "disable_parallel_tool_use": True}
```

## Disputed or unverified

No claim is disputed. All 30 claims are `reader-only` (single reader, low risk), none independently double-checked. Re-check against the live docs before relying on them:

- Per-model overhead table and the model list that rejects `any`/`tool`: `overview.md` (lines 248-272) and `define-tools.md` (266-271) on platform.claude.com.
- Type strings and beta headers: `tool-reference.md` (lines 13-44, 54-101).
- 25 percent cache-write markup and the lever order: `manage-tool-context.md` (92-124).
- The note that forced tool use skips thinking "on every model that accepts it, including models with thinking on by default" mixes the claim with reader notes; confirm in `define-tools.md` (350-354).
- Beta header and entry-type names for compaction (`compact-2026-01-12`, `compact_20260112`): `tool-runner.md` (367-374).

## Sources

- https://platform.claude.com/docs/en/agents-and-tools/tool-use/troubleshooting-tool-use
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-tool-context
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-runner
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-reference
