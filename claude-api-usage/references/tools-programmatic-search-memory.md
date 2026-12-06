# Tool-use mechanics: programmatic calling, tool search, server tools, code execution, memory

## What this covers
- Levers that cut input tokens and model round trips in tool-heavy agents: programmatic tool calling, tool search (`defer_loading`), dynamic filtering in web tools, fine-grained tool streaming, the client-side memory tool.
- The code execution tool: versions, pricing, container limits, reuse, file capture.
- Message-format rules whose violation gives a 400 (tool_result-only user turns, srvtoolu_ ids, pause_turn replay).
- Prompt caching appears only in one interaction (deferred tools cannot carry `cache_control`).
- Confidence: every claim below is status reader-only (single reader of the docs, low risk). None was independently confirmed or disputed. Re-check numbers against the source URLs before relying on them for billing decisions.

## Recognize the opportunity
- Request carries many tool definitions (several MCP servers, 30+ tools), a large fixed `input_tokens` every turn, or wrong-tool picks: see "Tool search".
- Agent fans out over many records/endpoints, or tool results are large rows/logs that Claude only filters or aggregates: see "Programmatic tool calling".
- Agent makes only 1-2 sequential tool calls per turn: do NOT enable programmatic calling (can cost more), see "When programmatic calling does not pay".
- Web research agent whose fetched pages bloat input: move to `web_search_20260209` / `web_fetch_20260209` (dynamic filtering, free code execution), see "Server tools".
- ZDR/compliance requirement while upgrading web tool versions: see "Dynamic filtering and ZDR".
- Agent re-explores the same project each session or loses progress on context reset: see "Memory tool".
- Long agent session approaching the context window: pair memory with context editing/compaction.
- Large tool arguments (file writes, long code) show long latency before streaming starts: see "Fine-grained tool streaming".
- Code execution attached to requests that do not need it, or files in the request: see "Pricing".
- 400 errors after enabling any of the above: see "Gotchas".

## Cost and usage levers (summary)
| Lever | Effect | Section |
|---|---|---|
| Tool search + `defer_loading` | Typically cuts tool-definition tokens by over 85 percent; loads 3-5 tools per request | Tool search |
| Programmatic tool calling | Programmatic tool results not counted as input/output tokens; ~38% fewer billed input tokens on a 75-tool benchmark; 20-40% typical for 10-49 tool defs | Programmatic tool calling |
| `web_search_20260209` / `web_fetch_20260209` | Filter inside code execution before context; code execution free with them | Server tools |
| `allowed_domains` / `blocked_domains` | Fewer low-quality pages in context | Server tools |
| Memory tool | Persist context across sessions instead of re-injecting/re-deriving | Memory tool |
| Container reuse (`container` param) | Keep files/state, avoid re-upload and re-derive | Code execution tool |

## Tool search

### Rules and numbers
- A multiserver setup (GitHub+Slack+Sentry+Grafana+Splunk) can burn about 55k tokens of definitions before work starts. Tool search typically reduces this by over 85 percent, loading only the 3-5 tools needed.
- Enable at 10+ tools, or definitions over 10k tokens, or 200+ tools from MCP servers. Skip when under 10 tools or under 100 tokens total definitions. Selection accuracy degrades beyond 30-50 tools.
- Search types: `tool_search_tool_regex_20251119` (Python `re.search` patterns, max 200 chars, case-insensitive) and `tool_search_tool_bm25_20251119` (natural language, max 500 chars). Search matches tool names, descriptions, argument names and argument descriptions.
- Set `defer_loading: true` on tools to hide. You still send EVERY tool definition in `tools` on every request, deferred ones included: deferral does not shrink the request, it keeps definitions out of the model's context/prefix.
- At least one tool must be non-deferred (400: "At least one tool must have defer_loading=false"). Never defer the search tool itself. Keep the 3-5 most-used tools non-deferred.
- Limits: search returns up to 5 tools by default (Claude can set `limit` 1-10,000 in its input); up to 10,000 deferred tools per request. Also usable in Message Batches. Not available through Bedrock Converse API (InvokeModel only).
- Not separately metered: loaded definitions count as normal input tokens.
- Prompt caching: a tool with `defer_loading: true` cannot also carry `cache_control` (400). Put the breakpoint on a non-deferred tool. Deferred tools are excluded from the system-prompt prefix, which is how deferral preserves caching; discovered tools are appended inline as `tool_reference` blocks.
- The search is server-side. Never return a `tool_result` for its `srvtoolu_...` id (API rejects). Replay `tool_search_tool_result` blocks unchanged in history.

### Recipe: request shape
```python
tools=[
  {"type": "tool_search_tool_regex_20251119", "name": "tool_search_tool_regex"},
  {"name": "get_weather", "description": "...", "input_schema": {...}, "defer_loading": True},
]
```

### Recipe: discoverability and custom search
- Name tools with consistent service prefixes (`github_`, `slack_`) so one search matches the group; put task keywords in descriptions; tell the system prompt which tool categories exist.
- Embeddings-based search: implement a custom tool returning `tool_reference` blocks in a standard tool_result: `{type: tool_result, content: [{type: tool_reference, tool_name: ...}]}`. Every referenced tool still needs a definition in top-level `tools`.
- MCP: set `defer_loading` in the `mcp_toolset` `default_config`, not per tool.

## Programmatic tool calling

### What it does
Claude writes Python in the code execution container that calls your tools (loops, `asyncio.gather`), so only the final code output enters context. Tools appear as async Python functions taking one dict and returning a string. Tool results from programmatic calls are not counted as input/output tokens.

Reported numbers:
- ~38% fewer billed input tokens, no accuracy change, on a 75-tool PM-agent benchmark.
- 20-40% typical savings for requests with 10-49 tool definitions.
- Calling 10 tools directly costs roughly 10x the tokens of programmatic with a summary.
- BrowseComp/DeepSearchQA: +11% performance and 24% fewer input tokens when added on top of basic search tools.

### Setup
- Needs code execution tool `code_execution_20260120` or later, plus `allowed_callers` on each tool. Values: `["direct"]` (default), `["code_execution_20260120"]`, or both; choose one per tool rather than both. `code_execution_20260521` is also accepted and interchangeable; the response caller is always tagged `code_execution_20260120`.
- Haiku 4.5 accepts the tool type but does NOT support programmatic calling. Check the Models API capability field (see Disputed or unverified for the exact field name).
- `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` appear in the supported list in the claims. Not ZDR/HIPAA eligible. Not on Managed Agents.
- `allowed_callers` is guidance, not a security boundary: direct `tool_use` for any tool can still arrive.
```json
{"name": "query_database", "description": "...", "input_schema": {...}, "allowed_callers": ["code_execution_20260120"]}
```

### Tool description design
Claude parses results in code. Document the exact output format (JSON structure, field types) in the tool description and return concise structured JSON. Vague output descriptions cause parse failures.

### When programmatic calling does not pay
- Sequential single-call workflows: on tau2-bench it left scores unchanged and cost roughly 8 percent MORE.
- Weak fits: strictly sequential reasoning between calls; few small calls on the first turn (container+script overhead); tools needing immediate user feedback.
- Strong fits: fan-out, large filterable results, agentic search.
- Measure billed input tokens with and without `allowed_callers` on representative traffic before rolling out.

### Continuation rules
- While code awaits a tool result, the pending call times out after about 4 minutes (TimeoutError "no response after 270s"). The clock starts when the code makes the call, not when you receive the paused response. Do not use `expires_at` as the deadline.
- The continuation must pass the container ID, or the API rejects it.
- The user message answering pending programmatic calls must contain ONLY `tool_result` blocks (no text, even after), each with text-only content (string or text blocks; no images/documents). Same `tools` array and container ID; answer every pending call in one user message. The restriction applies to programmatic calls, not regular client tool calls.

### Incompatibilities
- `strict: true` tools; `disable_parallel_tool_use: true`; forcing a specific tool via `tool_choice` (400 if the tool lacks `"direct"` in `allowed_callers`); MCP connector tools; computer/browser toolsets (`computer_toolset_20260801`, `browser_toolset_20260801` accept only `"direct"`).
- Recursive `$ref` in `input_schema` gives 400 "Circular $ref detected": keep such tools direct-only.

## Server tools

### pause_turn and mixed turns
- Server-tool loops (web search, code execution) can end with `stop_reason: pause_turn`. Resend the assistant content as-is, with the same `tools` array (and container ID if returned), repeat until a different stop reason; cap continuations. Keep every paused response in `messages` in order; omitting one loses work and can give a 400. Tools must be repeated because a paused turn can end with a not-yet-run `server_tool_use` block. Batch requests have a higher per-turn iteration limit but can still return `pause_turn`.
- Mixed server+client calls: `stop_reason` is `tool_use` (not `pause_turn`) and the `server_tool_use` block has no result block yet. Reply with a user message containing ONLY `tool_result` blocks for the client `tool_use` ids, same tools. Any other block (e.g. text) fails 400 "found without a corresponding ... tool_result block". Detect by a `server_tool_use` id with no matching result block; send further user input as a separate message afterward. Also applies to `mcp_tool_use`.

### Dynamic filtering and ZDR
- `web_search_20260209` / `web_fetch_20260209` and later filter results inside code execution before they reach context. You do not add a code execution tool: the API provisions it and both tools share one container. If you add one, use `code_execution_20260120` or later (older versions are rejected alongside these web tool versions).
- ZDR: `web_search_20250305` and `web_fetch_20250910` are ZDR-eligible. The `_20260209`+ versions default to the code-execution caller only, so they are NOT ZDR-eligible by default. Set `allowed_callers: ["direct"]` to bypass the code execution step and restore eligibility; it is required on models without programmatic tool calling or the API errors.
```json
{"type": "web_search_20260209", "name": "web_search", "allowed_callers": ["direct"]}
```

### Domain filtering
- `allowed_domains` or `blocked_domains`, never both in one request.
- Bare domains, no scheme; subdomains auto-included; wildcards only in the path (`example.com/*`, not `*.example.com`); a specific subdomain restricts to only that subdomain. Subpaths supported for web search only; web fetch matches domain only. Invalid formats give 400 `invalid_request_error`.
- Request-level `allowed_domains` must be a subset of the org-level allowed list. Use ASCII-only domains to avoid homograph bypass.
```json
{"type": "web_search_20250305", "name": "web_search", "allowed_domains": ["example.com", "docs.python.org"]}
```

## Code execution tool

### Versions
No version needs an `anthropic-beta` header; all are accepted by every supported model.

| Version | Adds |
|---|---|
| `code_execution_20250825` | Bash + file ops |
| `code_execution_20260120` | REPL state persistence, programmatic tool calling |
| `code_execution_20260521` | Same runtime; description tells Claude about the 90-second per-cell wall-clock limit |

- Legacy `code_execution_20250522` is Python-only; migrate. Drop beta header `code-execution-2025-05-22`.
- Tool name must be `code_execution`. 90s wall-clock per Python cell in programmatic calling gives non-zero `return_code` with `detection_timeout`. On Haiku 4.5 newer versions behave like `code_execution_20250825`.

### Pricing
- Free (beyond normal token costs) when `web_search_20260209`/`web_fetch_20260209` or later is in the request.
- Otherwise billed by container execution time: 5-minute minimum, 1,550 free hours per organization per month, then $0.05 per hour per container. Same pricing in Batches API. Usage in `usage.server_tool_use.code_execution_requests`.
- Files in the request are billed even if the tool is never called, because they are preloaded. Do not attach code execution or `container_upload` files to requests that do not need them.

### Container limits

| Item | Value |
|---|---|
| Runtime | Python 3.11, Linux x86_64 |
| RAM / disk / CPU | 5 GiB / 5 GiB / 1 CPU |
| Network | none (cannot pip install; pre-installed libs only: pandas, numpy, scipy, scikit-learn, matplotlib, openpyxl, pypdf, etc.; CLI tools incl. rg, fd, sqlite) |
| Expiry | 30 days after creation |

Error codes: `unavailable`, `execution_time_exceeded`, `invalid_tool_input`, `too_many_requests`, `output_file_too_large`, `file_not_found`.

### Container reuse
Pass the previous response's `container.id` as top-level `container` to keep files (and, with `code_execution_20260120`+ and programmatic calling, interpreter state). Checkpointed after ~5 min idle, restorable within 30 days. `expires_at` is a shorter rolling value that does not report the 30-day limit. An expired container errors: resend without `container`. Omitting it on `pause_turn` continuations loses files from earlier in the turn. Otherwise each request gets a new container.
```python
response2 = client.messages.create(container=response1.container.id, model=..., messages=[...],
    tools=[{"type": "code_execution_20250825", "name": "code_execution"}])
```

### File capture
Only files at the TOP level of `$OUTPUT_DIR` (a new empty directory per `bash_code_execution` call) are captured and returned as `file_id` entries in result `content`; files elsewhere stay in the container. Prompt Claude to copy then list in the same command, download via Files API. Uploads use a `container_upload` content block. Claude does not receive the content list. Image/video/audio downloads get C2PA Content Credentials, changing size/checksum.
```
python /tmp/make_report.py && cp /tmp/report.pdf "$OUTPUT_DIR/" && ls "$OUTPUT_DIR"
```

### Beside your own shell or REPL tool
With both `code_execution` and a client-side shell/REPL, Claude may use the wrong one or assume shared state. Add a system-prompt note that state and files do not persist between environments. Applies to `web_search_20260209`/`web_fetch_20260209`, which auto-provision code execution.

## Fine-grained tool streaming
- Set `eager_input_streaming: true` on a tool to stream its input as generated, without server-side buffering or JSON validation. Cuts time to first fragment for large parameters. Fragments may be partial/invalid JSON, and `max_tokens` can cut a parameter midway: accumulate and guard the parse.
- Older beta header `fine-grained-tool-streaming-2025-05-14` enables it for tools with the field unset (explicit `false` overrides); cannot combine with computer-use/browser-use toolsets. Available on all models; ZDR and HIPAA eligible (excluding covered models).
- Invalid JSON: return a `tool_result` with `is_error: true` and content `{"INVALID_JSON": "<raw>"}` built with a JSON library.
- On `content_block_start` for tool_use, `input` is a placeholder `{}`. Concatenate `input_json_delta.partial_json` per content block index; parse on `content_block_stop`. Use the SDK accumulator when available.
```python
{"name": "make_file", "description": "Write text to a file", "eager_input_streaming": True, "input_schema": {...}}

case "content_block_delta" if event.delta.type == "input_json_delta":
    tool_inputs[event.index] += event.delta.partial_json
case "content_block_stop" if event.index in tool_inputs:
    parsed = json.loads(tool_inputs[event.index])  # guard this
```

## Memory tool
- Whole config: `{"type": "memory_20250818", "name": "memory"}` (name must be `memory`; no input schema; no beta header). Works on all models; ZDR and HIPAA eligible (excluding covered models).
- Client-side: your handler executes `view` (optional `view_range`), `create`, `str_replace` (`new_str` optional), `insert` (`insert_line` 0 = start), `delete`, `rename` against storage you control, mapping the `/memories` prefix. Claude checks `/memories` before starting work.
- SDK helpers: `BetaAbstractMemoryTool` (Python, C#), `betaMemoryTool` (TS), `BetaMemoryToolHandler` (Java), `BetaLocalFilesystemMemoryTool` (Python/TS).
```python
tools=[{"type": "memory_20250818", "name": "memory"}]
memory = BetaLocalFilesystemMemoryTool(base_path="./memory")
runner = client.beta.messages.tool_runner(model=..., tools=[memory], ...)
```
- The API auto-injects a system-prompt protocol telling Claude to ALWAYS VIEW ITS MEMORY DIRECTORY FIRST and assume interruption. Do not send it yourself; it adds prompt tokens on every request that includes the tool and can cost a memory-view round trip per request. To limit clutter, tell Claude: keep memory up-to-date, coherent and organized, rename/delete obsolete files, do not create new files unless necessary. You can also restrict what is written (e.g. only info relevant to a topic). Claude may call `create` on existing paths (returning an error is the reference behavior; overwrite is valid).
- Security (you implement it): validate every path in every command against traversal (`/memories/../../secrets.env`): require the `/memories` prefix, canonicalize and verify it stays inside the root, reject `../`, `..\`, and URL-encoded `%2e%2e%2f`; use `pathlib.Path.resolve()` and `relative_to()`. Also cap file sizes and view output, reject delete/rename of `/memories` itself, expire stale files, strip sensitive data before writing. Return errors with `is_error: true`. View of long files truncates at 16,000 characters per Claude's tool description; more than 999,999 lines returns an error; line numbers width 6, tab separator.
- With context editing (client-side clearing of tool results) and/or compaction (server-side summary near the limit): compaction keeps active context small, memory preserves what must survive summarization.
- Multisession pattern: an initializer session creates a progress log, feature checklist and a startup/init script reference; each later session reads those first and updates the progress log before ending. One feature at a time; mark complete only after end-to-end verification.

## Gotchas (silent waste or 400s)
- Programmatic calling can cost more (~8% on tau2-bench sequential 1-2 call turns). Measure first.
- `defer_loading` does not shrink the request; a deferred tool with `cache_control` is a 400.
- `expires_at` on a paused response is not the programmatic-result deadline; timeout is ~4 min (270s).
- Container `expires_at` is a rolling value, not the 30-day lifetime.
- A user message answering programmatic or mixed server/client calls must hold only `tool_result` blocks; extra text gives 400.
- Never send `tool_result` for a `srvtoolu_` id.
- `_20260209` web tools lose ZDR eligibility by default; set `allowed_callers: ["direct"]` (required without programmatic-calling support).
- `allowed_callers` is not a security boundary.
- Haiku 4.5 takes `code_execution_20260120` but has no programmatic calling or REPL state persistence.
- Programmatic tools cannot be strict, force-chosen without `"direct"`, MCP connector tools, or recursive-schema.
- Code execution files in a request are billed even if unused.
- Code execution container has no network; only top-level `$OUTPUT_DIR` files are returned.
- Memory tool is client-side: path validation is yours, and the auto-injected memory instruction adds tokens.

## Disputed or unverified
No claim was marked disputed or unverified; all 30 are reader-only. Items worth re-checking against the source pages:
- Capability field name for code execution support: the programmatic-calling claim says `capabilities.code_execution.supported`; the code-execution claim says check `capabilities.server_tools.code_execution.supported`, not `capabilities.code_execution`. Re-check the Models API response and use whichever it returns.
- Model support list for programmatic calling (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` "listed") sits beside the statement that Haiku 4.5 does not support it. Re-check the supported-models table on the programmatic-tool-calling page.
- Benchmark figures (38%, 20-40%, 8%, 11%/24%) are vendor-reported; re-measure on your traffic.

## Sources
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/fine-grained-tool-streaming
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool
