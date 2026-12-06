# Claude API tools: web search, web fetch, MCP connector, bash, text editor

Evidence level: every claim below is reader-only (one reader, no second check). None was disputed. Re-check version strings and prices against the live docs before hard-coding them.

## What this covers

- Server-run tools: `web_search` (versions 20250305, 20260209, 20260318) and `web_fetch` (20250910, 20260209, 20260309, 20260318).
- The MCP connector: `mcp_servers` plus `mcp_toolset`, with betas `mcp-client-2025-11-20` and `mcp-client-2026-09-15`.
- Client-run tools: `bash` (`bash_20250124`) and the text editor (`text_editor_20250728`, tool name `str_replace_based_edit_tool`). Your app owns execution, sessions, timeouts, truncation and sandboxing.
- Cost, limits, batch behavior, ZDR/HIPAA eligibility, and error handling.

## Recognize the opportunity

- Bill is growing on an agent that has `web_search` in `tools`, or `usage.server_tool_use.web_search_requests` is high per request -> "Web search: cost and caps".
- `input_tokens` is large on search or fetch turns, or code uses `web_search_20250305` / `web_fetch_20250910` -> "Dynamic filtering and versions".
- Agent fetches PDFs or long docs in a loop -> "Web fetch: cost and limits".
- Open-ended research agent with no `max_uses` -> "Web search: cost and caps".
- Response payloads/storage full of `server_tool_use` and `web_search_tool_result` blocks nobody reads -> `response_inclusion`.
- 400 mentioning `allowed_callers` after a tool-version upgrade or model switch -> "Gotchas" item 1.
- Dashboards show 0 errors but answers lack sources -> "Gotchas" item 3 (errors arrive as HTTP 200).
- Code still uses `mcp-client-2025-04-04`, `allowed_tools`, or `tool_configuration` -> "MCP connector".
- MCP server exposes dozens of tools, or write-capable tools in a read-only agent -> "MCP toolset trimming".
- Same MCP toolset sent on every request -> `cache_control` on the `mcp_toolset`.
- Need local stdio MCP servers, MCP prompts, or resources -> "Client-side MCP helpers".
- Building a shell or code-editing agent -> "Bash tool" and "Text editor tool".
- Search-heavy Message Batches finishing slowly -> "Batches, ZDR, HIPAA".

## Rules and numbers

### Web search: cost and caps

| Item | Value |
|---|---|
| Price | $10 USD per 1,000 searches (Claude API), plus standard token costs |
| Billing unit | One use per search regardless of result count; failed searches with an error are not billed |
| Usage field | `usage.server_tool_use.web_search_requests` |
| Context cost | Search results in context count as input tokens on every later turn |
| `max_uses` | Caps searches. Failed searches count against it. Searches before a `pause_turn` count in the same turn |
| Typical use | Single-fact query 1-3 searches; comparative research 10+ |
| Over the limit | `web_search_tool_result` with error `max_uses_exceeded` (direct calls), or the code execution run ends with an error (filtered calls) |
| Dynamic-filtering searches | Not counted across requests |

```python
tools=[{"type": "web_search_20250305", "name": "web_search", "max_uses": 5}]
```

Domain controls: `allowed_domains` and `blocked_domains` are mutually exclusive (400 if both). Entries are bare domains with optional path, no scheme (`example.com`, `example.com/blog`). Very long lists can trigger `request_too_large`. For fetch, `blocked_domains` also cannot combine with `allowed_domains`.

### Dynamic filtering and versions

| Tool | Version | Adds |
|---|---|---|
| web_search | `web_search_20250305` | basic |
| web_search | `web_search_20260209` | dynamic filtering (Claude filters results with code before they reach context) |
| web_search | `web_search_20260318` | `response_inclusion` |
| web_fetch | `web_fetch_20250910` | basic (only version on Azure-hosted Foundry) |
| web_fetch | `web_fetch_20260209` | dynamic filtering |
| web_fetch | `web_fetch_20260309` | `use_cache` (cache bypass) |
| web_fetch | `web_fetch_20260318` | `response_inclusion`; the version with dynamic filtering, `response_inclusion` and `use_cache` together |

- Dynamic filtering needs Claude 4.6+ or Mythos Preview.
- The code execution it uses is auto-provisioned. Do not add a code execution tool yourself. No extra charge beyond standard token costs.
- Dynamic filtering is not ZDR/HIPAA eligible when it runs.
- `response_inclusion` defaults to `"full"`. `"excluded"` drops the nested search/fetch blocks from the response. It applies only to results consumed by a completed code execution call; direct or paused results always come back in full. Token usage is unchanged, because Claude reads the code's output, not those blocks.

```python
tools=[{"type": "web_search_20260318", "name": "web_search"}]
# trim response payload only:
{"type":"web_search_20260318","name":"web_search","response_inclusion":"excluded"}
```

### Web fetch: cost and limits

- No per-call charge. Fetched content bills as input tokens.
- Size rule of thumb: 10 kB page ~2,500 tokens; 100 kB doc ~25,000; 500 kB PDF ~125,000.
- `max_content_tokens` bounds text content. It does not apply to binary PDFs.
- No default `max_uses` on fetch. Set one.

```python
{"type":"web_fetch_20250910","name":"web_fetch","max_content_tokens":100000}
```

- Supports text, HTML and PDF only. Other types return `unsupported_content_type`. A PDF breaking PDF limits returns `content_too_large`. PDFs and images already in the conversation count toward PDF page/size limits.
- Does not render JavaScript pages. Use the browser use tool for JS-heavy pages.
- Citations are off by default for fetch (on for search). Enable with `citations.enabled: true`.
- `use_cache` defaults to `true`. Check `retrieved_at` in the result. Set `false` (`web_fetch_20260309`+) only when freshness is required, since it adds latency.

```python
{"type":"web_fetch_20260309","name":"web_fetch","use_cache":False}
```

### URL validation (fetch)

- Fetches only URLs already seen in user messages, client tool results, or prior search/fetch results.
- Fails for URLs only in the system prompt, in Claude's own output, or in other server tool results (MCP, code execution, tool search). Put system-prompt URLs in a user message.
- Errors: `url_not_in_prior_context`; `url_not_allowed` (also robots.txt, private addresses, URLs with credentials not in a user message/system prompt); `url_too_long` (over 250 chars).
- Exfiltration control when untrusted input meets sensitive data: use `allowed_domains`, `max_uses`, and `url_sources`. Keys: `user_input`, `client_tool_results`, `server_tool_results`, each defaulting to `{"type":"all"}`. Types: `all`/`none`, plus `only`/`except` for tool filters using `tool_reference`. Under `except`, tools added later count as sources.

```json
"url_sources": {"client_tool_results": {"type": "none"}}
```

### Server tool control flow

- `pause_turn`: resend the paused assistant message unchanged in a new request. Applies to search and fetch.
- Server and client tools called in parallel: you get `tool_use`, and the server tool runs only after you return the client `tool_result` blocks.
- Multi-turn: echo assistant content back unmodified. Missing or edited `encrypted_content` (on `web_search_result`) or `encrypted_index` (on citations) gives a 400. Do not summarize or prune search result blocks between turns.

### MCP connector

Request shape: `mcp_servers` entry (type `url`, `name`, `authorization_token`) plus exactly one `mcp_toolset` per server in `tools`, with a beta header.

```python
mcp_servers=[{"type":"url","url":"https://example-server.modelcontextprotocol.io/sse",
              "name":"example-mcp","authorization_token":"YOUR_TOKEN"}],
tools=[{"type":"mcp_toolset","mcp_server_name":"example-mcp"}],
betas=["mcp-client-2025-11-20"]
```

- URL must start with `https://`. Server `type` is only `url`. SSE and Streamable HTTP both work.
- Every server must be referenced by exactly one `mcp_toolset` (400 otherwise); `name` must match.
- `mcp-client-2025-11-20` replaces `mcp-client-2025-04-04`. `tool_configuration` / `allowed_tools` moved out of the server definition into the toolset.
- Only tool calls are supported (no prompts/resources). Only public HTTPS servers; local stdio servers cannot be used.
- You obtain and refresh OAuth tokens yourself and pass them as `authorization_token`. Expired tokens fail mid-workload. For testing, `npx @modelcontextprotocol/inspector` (Quick OAuth Flow, copy `access_token`).
- Prices in Message Batches are the same as the Messages API.

### MCP toolset trimming and caching

- `enabled` defaults `true`; `defer_loading` defaults `false`. Precedence: `configs` > `default_config` > system defaults.
- Unknown tool names in `configs` only log a backend warning, so typos fail silently.
- Allowlist: `default_config.enabled: false` plus `configs` enabling chosen tools. Denylist: disable write/destructive tools for read-only agents.
- For large tool sets (dozens of tools), enable `defer_loading` with the Tool search tool.
- `cache_control` is accepted on the `mcp_toolset` object, so a prompt caching breakpoint can cache the large MCP tool definitions.

```json
{"type":"mcp_toolset","mcp_server_name":"google-calendar-mcp","default_config":{"enabled":false},"configs":{"search_events":{"enabled":true}}}
{"type":"mcp_toolset","mcp_server_name":"example-mcp","cache_control":{"type":"ephemeral"}}
```

### MCP tool-list pinning (beta `mcp-client-2026-09-15`)

- Responses start with `mcp_tool_listing` blocks. Echo assistant messages back unchanged, or copy the tools into the toolset's `tools` field to pin them. The server is then not re-queried, and a server that changes its tools cannot change what Claude sees mid-conversation. Pinning plus `cache_control` gives a stable prefix.
- Header replaces `mcp-client-2025-11-20` (superset). Claude API only. Keep sending it on every request that carries a listing block.
- Pinned entry fields: `name` (without the server name), `description`, `input_schema`.
- Code reading `content[0]` must skip `mcp_tool_listing` blocks.

```json
{"type":"mcp_toolset","mcp_server_name":"example-mcp","tools":[{"name":"echo","description":"...","input_schema":{}}]}
```

### Client-side MCP helpers

Use the `mcp_servers` parameter only for public remote servers that need tool calls. For stdio/local servers, prompts, or resources, use the SDK helpers: `async_mcp_tool` (with `tool_runner`), `mcp_message`, `mcp_resource_to_content`, `mcp_resource_to_file`. Python: `pip install "anthropic[mcp]"` (Python 3.10+). Conversion errors raise `UnsupportedMCPValueError`; resolve resource links with your MCP client first.

```python
tools=[async_mcp_tool(tool, mcp_client) for tool in tools_result.tools]
```

### Bash tool

- Schema-less: pass only `type` and `name`. No beta header on `bash_20250124`. `bash_20241022` is only for retired Sonnet 3.5 and needs `computer-use-2024-10-22`.
- Fixed input overhead on top of the per-model tool-use system prompt: +325 tokens (Claude 4.7+ and Mythos Preview), +244 (Claude 4.6 and earlier).
- Input fields: `command`, `restart`. On `restart: true`, kill and start fresh (cwd, env, processes lost).
- Your app owns the persistent shell. A command that never completes (for example waiting on stdin) blocks the session forever because its sentinel line never arrives. Give every command a deadline, kill the process group, restart, return `is_error: true`. Docs example: 30 s default timeout, `start_new_session=True`, `os.killpg`.
- Not supported: interactive commands (vim, less, password prompts), GUI, streaming output.
- The API does not truncate tool results; an oversized request is rejected. Truncate yourself (docs example: 100 lines with a "... Output truncated (N total lines) ..." marker). Redact credentials from output.
- Security: run in a container or VM with a least-privileged user. Allowlist validation is a tripwire, not a boundary (the example tokenizer misses glued operators like `cat data.txt|grep x`). Set `ulimit`, log commands, redact secrets.
- Multiple `tool_use` blocks in one response run in order; return all results in one user message.
- If both bash and the code execution tool are present, Claude has two environments (local session vs Anthropic sandbox container) with no shared state. Say which is which in the prompt.

```python
tools=[{"type": "bash_20250124", "name": "bash"}]
```

### Text editor tool

- `type: text_editor_20250728`, `name: str_replace_based_edit_tool`, for Claude 4+. `undo_edit` was removed in `text_editor_20250429`.
- Overhead: +974 input tokens (Claude 4.7+ and Mythos Preview), +745 (4.6 and earlier).
- Commands: `view` (`view_range` 1-indexed, `-1` = end), `str_replace` (`old_str` must match exactly once), `create` (`file_text`), `insert` (`insert_line`, 0 = start).
- `max_characters` (only `text_editor_20250728`+) caps file views; you implement the truncation. Return clear errors for no match and for multiple matches.

```python
tools=[{"type": "text_editor_20250728", "name": "str_replace_based_edit_tool", "max_characters": 10000}]
```

### Batches, ZDR, HIPAA

- Web search works in Message Batches at the same price, but the Batches API throttles web search per organization, so search-heavy batches finish slower. Check the org web search rate limit on the Console Rate limits page; higher limits via sales.
- MCP connector (`mcp_servers`) works in Batches at regular price. It is not ZDR eligible (definitions and results retained under standard policy). Beta on all listed platforms.
- Dynamic filtering for search and fetch is not ZDR/HIPAA eligible. Setting `allowed_callers: ["direct"]` avoids it.

## Gotchas that cause silent waste or failure

1. `web_search_20260209`+ defaults `allowed_callers` to `["code_execution_20260120"]`. A model without programmatic tool calling gets a 400 unless you set `{"type":"web_search_20260209","name":"web_search","allowed_callers":["direct"]}`. Set `direct` too if you need ZDR/HIPAA.
2. "Free" fetch is not free: unbounded fetches (a 500 kB PDF ~125,000 tokens) dominate cost, and `max_content_tokens` does not cap PDFs. Cap with `max_uses` and `allowed_domains`.
3. Search and fetch errors return HTTP 200 with an error object in the result block, so status-code alerting misses them. Inspect result content. Search codes: `too_many_requests`, `invalid_tool_input`, `max_uses_exceeded`, `query_too_long`, `request_too_large`, `unavailable`. A no-match search returns an empty content list, not an error. An admin-disabled tool gives 400 `invalid_request_error`.

```json
{"type":"web_search_tool_result","tool_use_id":"srvtoolu_a93jad","content":{"type":"web_search_tool_result_error","error_code":"max_uses_exceeded"}}
```

4. Fetch URL provenance: URLs only in the system prompt, Claude's output, or MCP/code-execution/tool-search results are rejected.
5. Trimming or re-serializing history that holds `web_search_tool_result` blocks breaks `encrypted_content`/`encrypted_index` (400). Old search results also keep costing input tokens every turn.
6. Treating any non-`end_turn` stop reason as an error drops `pause_turn` continuations.
7. Using `mcp-client-2025-04-04`, `allowed_tools`, or `tool_configuration` is deprecated. A server with no toolset, or two toolsets for one server, returns 400.
8. Typos in MCP `configs` tool names fail silently.
9. Expired OAuth tokens kill long or batch MCP jobs; the connector does not refresh them.
10. Switching to `mcp-client-2026-09-15` adds `mcp_tool_listing` blocks and breaks code that assumes `content[0]` is text.
11. Bash/editor output returned unbounded is rejected by the API, not trimmed. Large outputs are the main token waste in bash loops.
12. `str_replace` fails on zero or multiple matches; return an explicit error so the model can retry.
13. Local bash and the code execution sandbox do not share files.

## Recipes

Search plus fetch together (locate a named page, then read it in full):

```python
tools=[
 {"type":"web_search_20250305","name":"web_search","max_uses":3},
 {"type":"web_fetch_20250910","name":"web_fetch","max_uses":5,"citations":{"enabled":True}},
]
```

Cheapest search-heavy setup: `web_search_20260318` (no `allowed_callers` override needed on 4.6+ or Mythos Preview), plus `max_uses`, plus `response_inclusion: "excluded"` if you never read raw results.

Read-only MCP assistant: set `default_config.enabled: false`, enable only read tools in `configs`, add `cache_control`, and pin `tools` if the server's tool list changes between requests.

## Disputed or unverified

- Disputed claims: 0.
- [unverified] "Web fetch is not HIPAA eligible" appeared in reader notes but not in any claim. Only dynamic filtering is stated as not ZDR/HIPAA eligible here. Re-check the ZDR/HIPAA eligibility table in the web-fetch doc before a compliance decision.
- [unverified] All other items are single-reader. Re-check version strings (`web_search_20260318`, `web_fetch_20260318`, `mcp-client-2026-09-15`), the $10 per 1,000 price, and token overheads (325/244, 974/745) on the pages below.

## Sources

- https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool
- https://platform.claude.com/docs/en/agents-and-tools/mcp-connector
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/bash-tool
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/text-editor-tool
