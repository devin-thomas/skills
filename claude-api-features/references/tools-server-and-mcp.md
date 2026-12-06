# tools server and mcp: Claude API features

Last checked against the live Claude docs pages on 2026-12-06: page paths, model lists, beta header names, platform statuses and the deprecation and fast-mode facts. Each card was first checked against its docs page by three Haiku verifiers, and fields they disagreed on were decided by Sonnet. Unstable features (beta, preview, Managed Agents) were read by Sonnet.

## Feature index

| Feature | Status | Enable | Use when |
| --- | --- | --- | --- |
| Advisor tool | beta. | Messages API: betas=["advisor-tool-2026-03-01"] and tools=[{"type":"advisor_20260301","name":"advis... | Long-horizon agentic workloads (coding agents, computer use, multistep research pipelines) where most turns are mechanical but the plan matt |
| MCP connector | beta. | Beta header mcp-client-2025-11-20 (SDK: betas=["mcp-client-2025-11-20"] on client.beta.messages.cre... | You want Claude to call a remote HTTPS MCP server (Jira, Notion, Calendar) from the Messages API without writing an MCP client or tool loop |
| Client-side MCP helpers | part of MCP connector | see MCP connector | SDK helpers (Python: async_mcp_tool, mcp_message, mcp_resource_to_content, mcp_resource_to_file from anthropic.lib.tools.mcp; install anthro |
| MCP tunnels | research preview (Claude API only). | Create a tunnel in Claude Console (or API), deploy cloudflared + proxy (Helm or Docker Compose), re... | MCP server lives in a private network/VPC and security forbids opening inbound firewall ports |
| Programmatic tool calling | Stable. | Add {"type": "code_execution_20260120", "name": "code_execution"} to tools, and set "allowed_caller... | A loop over many items, such as looking up 20 records or checking 50 endpoints, where each call would otherwise be its own model turn. |
| Tool search tool | Stable on the page (no beta header). | Add a tool entry {"type": "tool_search_tool_regex_20251119", "name": "tool_search_tool_regex"} (or ... | The request carries 10 or more tools, or tool definitions above about 10k tokens. |
| Web fetch tool | Stable per the page frontmatter. | Add {"type": "web_fetch_20260318", "name": "web_fetch"} to the tools array of a Messages API reques... | A request contains a URL and asks to summarize, analyze or extract from that page or PDF (for example "Summarize this article: <url>"). |
| Web search tool | stable (frontmatter status: stable). | Add to tools: {"type": "web_search_20250305", "name": "web_search"} (or web_search_20260209 / web_s... | Question depends on current events, prices, scores, or statistics beyond the model's knowledge cutoff |
| Code execution tool | stable | Add to tools: {"type": "code_execution_20250825", "name": "code_execution"}. | Request needs non-trivial computation, precise math, or simulation (or says "run code to verify" or "compute"). |

## Advisor tool

Docs page: agents-and-tools/tool-use/advisor-tool (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta. Required beta header: `advisor-tool-2026-03-01` (Messages API). Beta on Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); Managed Agents shown as beta on Claude API and Claude Platform on AWS only. Dates not stated in docs beyond the header name.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock, Foundry: not stated in docs. ZDR: eligible (excludes Covered Models; nothing stored server-side). HIPAA: not eligible.

### What it does

A faster, cheaper executor model consults a higher-intelligence advisor model server-side mid-generation, within one /v1/messages request. The advisor reads the full transcript and returns a plan or course correction; the executor continues and writes the bulk of the output at its own rate.

### Enable

Messages API: betas=["advisor-tool-2026-03-01"] and tools=[{"type":"advisor_20260301","name":"advisor","model":"<advisor model id>"}] (client.beta.messages.create). Managed Agents: set "advisor": {"type":"enabled","model":...} in the agent's `multiagent` block.

### Models

Executor and advisor must be a valid pair: advisor must be Claude Sonnet 4.6 or newer and at least as capable as the executor (equal-capability models can advise each other); invalid pair returns 400 invalid_request_error. Supported models list: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6. Examples: Fable 5.2/Mythos 5.2 executors take only claude-mythos-5-2 or claude-fable-5-2 advisors; Opus 5.5 executor takes Fable/Mythos 5.x, claude-opus-5-5, claude-opus-5. Haiku 5.5 and Sonnet 5.5 executors accept higher-tier advisors per the page's per-executor table.

### Cost impact

Each advisor call is a separate sub-inference billed at the advisor model's rates (usage.iterations entries with type "advisor_message"); executor iterations type "message" are billed at executor rates. Top-level usage = executor tokens only. Typical advisor output 400-700 text tokens, 1,400-1,800 including thinking (hard reasoning tasks: ~4,200-5,900 uncapped). Advisor-side caching write costs more than reads save at 2 or fewer calls per conversation; breaks even at ~3 calls. Top-level max_tokens does not bound advisor tokens.

### Limits

- tool max_tokens (advisor cap, thinking+text, per call): minimum 1024; above the advisor model's output cap returns 400; recommended 2048 (~630-840 mean output tokens vs ~4,200-5,900 unset; 1024 truncated ~10% of calls)
- max_uses: cap on advisor calls per turn (default unlimited); a turn can span several requests (pause_turn resume or tool_result-only last message)
- caching.ttl: "5m" or "1h"
- advisor input is the full executor transcript; exceeding advisor context window gives prompt_too_long
- SSE ping keepalives roughly every 30 seconds during advisor pause

### Cannot combine with

- Forced tool_choice {"type":"tool","name":"advisor"} with manual extended thinking (thinking: {type:"enabled"}) returns 400 invalid_request_error; adaptive thinking is OK
- Claude Fable 5.2, Mythos 5.2, Opus 5.5, Sonnet 5.5, Fable 5.1, Mythos 5.1 executors reject tool_choice types tool and any; use a prompt nudge instead
- Omitting the advisor tool when resuming a pause_turn with a pending server_tool_use returns 400 invalid_request_error
- Editing `tools` (remove advisor, change model/max_tokens/max_uses/caching) when history holds thinking blocks can return 400 (thinking block conversation mismatch) if executor runs the prefix check; fix: thinking.block_binding.prefix_mismatch_behavior="drop_block" on every later request, needs beta header thinking-binding-controls-2026-08-01
- Context editing: clear_tool_uses not fully compatible with advisor blocks; clear_thinking with keep other than "all" causes advisor cache misses (cost only)
- Dropping the advisor tool from tools while history has advisor_tool_result blocks still requires the advisor-tool-2026-03-01 header
- Invalid executor/advisor pair returns 400 invalid_request_error
- Advisor itself runs without tools and without context management; executor top-level rate limit failure is HTTP 429 for whole request

### Gotchas

- server_tool_use.input is always empty: nothing the executor passes reaches the advisor; the server forwards the full transcript (system prompt, tools, prior turns, tool results)
- Advisors Claude Fable 5.2, Mythos 5.2, Sonnet 5.5, Fable 5.1, Mythos 5.1, Opus 5.5, Opus 5, Fable 5, Mythos 5 and Haiku 5.5 return encrypted advisor_redacted_result; your client cannot read the advice. Every other advisor model in Model compatibility (for example claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-sonnet-5, claude-haiku-4-5-20251001, claude-mythos-preview) returns plaintext advisor_result. Executors Fable 5.2, Mythos 5.2, Sonnet 5.5, Fable 5.1, Mythos 5.1, Opus 5.5, Opus 5, Fable 5 and Mythos 5 pair only with encrypted-form advisors, so their advice text is not readable in the response
- Round-trip advisor_tool_result blocks verbatim in later requests; branch on content.type if switching advisor models
- Advisor failures do not fail the request: advisor_tool_result_error with error_code max_uses_exceeded, too_many_requests, overloaded, prompt_too_long, execution_time_exceeded, model_not_found, unavailable; executor continues without advice
- Advisor sub-call does not stream; executor stream pauses, then result arrives in one content_block_start
- pause_turn with dangling advisor server_tool_use: append assistant message unchanged and resend with same tool and header; if executor also called your tool, stop_reason is tool_use and advisor runs on next request
- Advisor rate limits share the per-model bucket with direct calls to that advisor model; Priority Tier does not extend from executor to advisor
- Advisor tokens do not count against task budgets
- Token counting returns executor first-iteration input only
- Setting caching: toggling it mid-conversation causes cache misses and is an edit to tools
- Executor under-calls advisor on coding tasks without system-prompt steering; Haiku nudge (user message at NUDGE_TURN=2) raised pass rate ~7 pts for Haiku 4.5, no effect on Sonnet, slightly hurt Opus; skip nudge if system prompt says to call sparingly
- Advisor sees your user messages: put '(Advisor: please keep your guidance under 80 words...)' in the user message to shorten output (soft limit)
- Truncation with tool max_tokens: result carries stop_reason "max_tokens" and text gets '[Advisor output truncated at max_tokens=N.]' appended (stop_reason only present when tool max_tokens is set)
- No conversation-level cap built in: count calls client-side and remove the tool at your ceiling
- Batch processing supported; usage.iterations reported per item

### Use when

- Long-horizon agentic workloads (coding agents, computer use, multistep research pipelines) where most turns are mechanical but the plan matters
- You run Sonnet on complex tasks and want a quality lift (Opus advisor keeps cost similar or lower; Fable 5.2 maximizes lift)
- You run Haiku and want more intelligence cheaper than switching the executor to a larger model
- Executor makes early wrong commitments or needs a final review after writes and tests
- You want advisor-level guidance without paying advisor rates for the full output

### Not when

- Single-turn Q&A with nothing to plan
- Pass-through model pickers where users already choose their own cost/quality tradeoff
- Workloads where every turn genuinely needs the advisor model's full capability (use the larger model as executor)

### Example

```python
client = anthropic.Anthropic()

response = client.beta.messages.create(
    model="claude-sonnet-5",
    max_tokens=16000,
    betas=["advisor-tool-2026-03-01"],
    tools=[
        {
            "type": "advisor_20260301",
            "name": "advisor",
            "model": "claude-opus-5-5",
        }
    ],
    messages=[
        {
            "role": "user",
            "content": "Build a concurrent worker pool in Go with graceful shutdown. Keep it brief.",
        }
    ],
)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool (lines 1-30 (frontmatter: status, header, models, platforms); 60-110 (quick start); 120-160 (parameters); 160-260 (result variants, errors); 262-340 (multi-turn, thinking-block exception, pause_turn); 340-430 (nudge, forced tool_choice); 430-480 (streaming, usage and billing); 480-526 (caching); 560-570 (combining tools table); 570-690 (prompting, max_tokens cap, cost control); 725-925 (model compatibility, platforms); 929-998 (Managed Agents, availability, ZDR/HIPAA))


## MCP connector

Docs page: agents-and-tools/mcp-connector (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Header mcp-client-2025-11-20 (current; replaces deprecated mcp-client-2025-04-04). mcp-client-2026-09-15 (superset: adds mcp_tool_listing blocks and toolset `tools` pinning; Claude API only; send in place of 2025-11-20). Claude Platform on AWS, Google Cloud (Anthropic managed) and Foundry list only mcp-client-2025-11-20. Managed Agents: declare MCP servers on the agent, credentials via vault (beta).

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Microsoft Foundry: beta. Bedrock: not stated in docs. ZDR: not eligible. HIPAA: not eligible. Data exchanged with MCP servers (tool definitions, results) retained per standard policy.

### What it does

Connect Claude to remote MCP servers directly from the Messages API (no MCP client needed) by passing mcp_servers plus a matching mcp_toolset in tools. Claude calls the server's tools; supports allowlist/denylist, per-tool config, OAuth bearer tokens, multiple servers.

### Enable

Beta header mcp-client-2025-11-20 (SDK: betas=["mcp-client-2025-11-20"] on client.beta.messages.create); request fields mcp_servers=[{type:"url",url:"https://...",name:"x",authorization_token:"..."}] AND tools=[{type:"mcp_toolset",mcp_server_name:"x"}]

### Models

Beta on every model. Listed: claude-fable-5-2/5-1/5, claude-mythos-5-2/5-1/5, claude-mythos-preview, claude-opus-5-5/5, claude-sonnet-5-5/5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8/4-7/4-6, claude-sonnet-4-6, claude-opus-4-5-20251101

### Cost impact

No separate connector charge stated. Batches API: MCP tool calls priced the same as regular Messages API requests. Tool definitions/results presumably count as tokens (not stated explicitly); defer_loading reduces upfront tool-description tokens.

### Limits

- Server url must start with https://
- mcp_servers[].type: only `url` supported
- Only MCP tool calls supported (no prompts/resources) of the MCP spec
- Server must be publicly reachable over HTTP (Streamable HTTP or SSE); local STDIO not supported
- Each mcp_servers entry referenced by exactly one mcp_toolset

### Cannot combine with

- Not ZDR or HIPAA eligible
- mcp_servers entry with no matching mcp_toolset, a toolset naming a nonexistent server, or two toolsets for one server fails validation (error code/HTTP status not stated in docs)
- Deprecated mcp-client-2025-04-04 with tool_configuration in the server definition: must migrate to mcp_toolset
- Toolset `tools` pinning and mcp_tool_listing blocks require mcp-client-2026-09-15 (Claude API only)
- Local STDIO servers, MCP prompts and resources: use client-side helpers instead

### Gotchas

- Every server in mcp_servers MUST be referenced by exactly one mcp_toolset, or the request is rejected
- Unknown tool names in configs only log a backend warning, no error: typos in allowlists silently do nothing (with default_config.enabled:false the tool stays disabled)
- You must obtain and refresh the OAuth access token yourself; connector only passes authorization_token
- Config precedence: configs[tool] > default_config > system defaults (enabled true, defer_loading false)
- Denylist write/destructive tools for read-only assistants or human-confirm flows
- With 2026-09-15 header: responses start with mcp_tool_listing blocks (do not read content[0] blindly); send assistant messages back unchanged including those blocks, and keep sending the 2026-09-15 header on every request carrying one
- Pinned toolset `tools` means the API does not ask the server; entries use the tool name without server name, plus description and input_schema
- Response content types are mcp_tool_use (has server_name) and mcp_tool_result, not tool_use/tool_result
- Claude does not call MCP tools for general knowledge questions about a service; steer via system prompt
- Many tools across servers hurts selection: use defer_loading with the Tool search tool

### Use when

- You want Claude to call a remote HTTPS MCP server (Jira, Notion, Calendar) from the Messages API without writing an MCP client or tool loop
- You are hand-writing glue that proxies MCP tools into tool definitions for a remote server
- You need to restrict an MCP server to certain tools (allowlist) or block dangerous ones (denylist)
- A server changing its tools mid-conversation causes drift and you want to pin the tool list (mcp-client-2026-09-15)
- Multiple remote MCP servers in one request with different defer_loading settings
- Migrating from mcp-client-2025-04-04 tool_configuration/allowed_tools

### Not when

- Local stdio servers, or MCP prompts/resources: use the client-side MCP helpers (async_mcp_tool, mcp_message, mcp_resource_to_content, mcp_resource_to_file) with your own MCP client
- Zero-data-retention or HIPAA workloads: connector is not eligible
- Large tool sets: combine with defer_loading and the Tool search tool rather than loading all tools upfront

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=1000,
    messages=[{"role": "user", "content": "What tools do you have available?"}],
    mcp_servers=[
        {
            "type": "url",
            "url": "https://example-server.modelcontextprotocol.io/sse",
            "name": "example-mcp",
            "authorization_token": "YOUR_TOKEN",
        }
    ],
    tools=[{"type": "mcp_toolset", "mcp_server_name": "example-mcp"}],
    betas=["mcp-client-2025-11-20"],
)
```

### Sub-features

- Client-side MCP helpers: SDK helpers (Python: async_mcp_tool, mcp_message, mcp_resource_to_content, mcp_resource_to_file from anthropic.lib.tools.mcp; install anthropic[mcp], Python 3.10+) convert MCP tools, prompts and resources to Claude API types when you run your own MCP client (local stdio servers, prompts, resources). Conversion failures raise UnsupportedMCPValueError.

### Source

https://platform.claude.com/docs/en/agents-and-tools/mcp-connector (lines 1-45 (metadata), 46-120 (limits, basic example), 121-300 (server/toolset config, patterns, validation), 300-350 (response blocks), 350-520 (pinning, multi-server), 520-580 (auth), 580-850 (client-side helpers), 850-987 (batch, retention, migration, availability))


## MCP tunnels

Docs page: agents-and-tools/mcp-tunnels/overview (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

research preview (Claude API only). Provided as-is with no uptime, support or continuity commitment; Anthropic may modify or discontinue it. Depends on Cloudflare as transport/subprocessor. Access by request form. Messages API usage needs beta header mcp-client-2025-11-20 (or mcp-client-2026-09-15); the Tunnels API uses a separate mcp-tunnels beta (see reference page, not stated here).

Claude API: research preview (Messages API and Managed Agents). Bedrock, Vertex, Foundry, Claude Platform on AWS: not stated in docs (only Claude API listed). ZDR: not eligible. HIPAA: not eligible. Not available as connectors in claude.ai.

### What it does

Connects Claude to MCP servers inside a private network over an outbound-only connection (cloudflared plus Anthropic's proxy), with no inbound ports, public exposure or Anthropic IP allowlisting. Each MCP server gets a hostname under your tunnel domain that you use in an agent or in mcp_servers.

### Enable

Create a tunnel in Claude Console (or API), deploy cloudflared + proxy (Helm or Docker Compose), register a CA certificate, then pass https://<subdomain>.<your-tunnel-domain>/<path> in mcp_servers with {"type":"url","url":...,"name":...}, tools=[{"type":"mcp_toolset","mcp_server_name":...}], betas=["mcp-client-2025-11-20"]. In Managed Agents Console: MCP servers > select tunnel > Subdomain + Path.

### Models

Page says research preview on every model; lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101.

### Cost impact

Not stated in docs.

### Limits

- cloudflared egress: 7844 TCP and UDP to tunnel edge 198.41.192.0/19 and 2606:4700:a0::/44
- Setup component egress: api.anthropic.com 443 TCP
- Proxy validates upstream IPs fall within an allowed range (range not stated on this page)
- Tunnel subdomain format: *.tunnel.anthropic.com

### Cannot combine with

- Tunnels created in Console are not available as connectors in claude.ai
- Not ZDR or HIPAA eligible
- Anthropic does not connect to a tunnel until a CA certificate is registered (no explicit HTTP error stated)

### Gotchas

- Tunnel carries traffic but does NOT authenticate to the MCP server: supply upstream OAuth/bearer yourself (authorization_token in mcp_servers)
- Tunnel is usable only once it has an active CA certificate and the stack is connected
- Tunnel must be used in the workspace it was created in: use that workspace's API key or set the anthropic-workspace-id header
- The mcp-client beta (Messages API) is separate from the mcp-tunnels beta (Tunnels API)
- Path is not tunnel-specific: FastMCP streamable-http serves at /mcp, others use / or custom; proxy forwards the path untouched
- You must renew the server certificate before it expires and secure tunnel tokens and TLS private keys; an attacker with tunnel token plus a TLS private key could impersonate the proxy and read payloads
- Cloudflare cannot read payloads but sees egress IP, host fingerprint, timing, byte volume and the tunnel subdomain
- Programmatic setup (Workload Identity Federation, recommended) needs permission to manage federation rules, a registered OIDC issuer and a rule with scope workspace:manage_tunnels
- Configure OAuth on each MCP server yourself; it is the third security layer

### Use when

- MCP server lives in a private network/VPC and security forbids opening inbound firewall ports
- Cannot expose an internal MCP server to the public internet or allowlist Anthropic IP ranges on the origin
- Need Claude Managed Agents or Messages API (mcp_servers) to reach internal tools (docs, databases, internal APIs)
- Need payloads hidden from the transport provider (inner TLS with a cert only you hold)
- Have an OIDC identity provider (Kubernetes, cloud IAM, SPIFFE) and want short-lived programmatic provisioning

### Not when

- MCP server is already publicly reachable: use the plain MCP connector (mcp_servers) directly
- Need claude.ai connectors: Console tunnels are not available there
- Need ZDR or HIPAA eligibility, or a production SLA/support commitment (research preview, not eligible)

### Example

```python
client = anthropic.Anthropic()

response = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=1000,
    messages=[{"role": "user", "content": "Use the hello tool to greet tunnel."}],
    mcp_servers=[
        {
            "type": "url",
            "url": "https://echo.YOUR_TUNNEL_DOMAIN_HERE/mcp",
            "name": "echo",
        }
    ],
    tools=[{"type": "mcp_toolset", "mcp_server_name": "echo"}],
    betas=["mcp-client-2025-11-20"],
)

print(response)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/mcp-tunnels/overview (lines 1-45 (frontmatter: status, headers, models), 46-75 (how it works, prerequisites, network), 76-125 (security), 150-215 (usage, Messages API snippet), 236-281 (availability, beta headers, ZDR))


## Programmatic tool calling

Docs page: agents-and-tools/tool-use/programmatic-tool-calling (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

Stable. No beta header is required. Requires the code execution tool version code_execution_20260120 or later. Platform status is the same on all three listed platforms (all stable).

Claude API: stable. Claude Platform on AWS: stable. Microsoft Foundry (hosted on Anthropic): stable, and requires a Hosted on Anthropic deployment. Managed Agents: not available. Google Vertex AI and Amazon Bedrock: not stated in docs. Zero data retention: not eligible (container data kept up to 30 days). HIPAA: not eligible.

### What it does

Claude writes Python in a code execution container that calls your tools as async functions, so loops, filters and parallel calls run without a model round trip per call. Only the final code output and Claude's reply enter the context window, which cuts latency and input tokens on multi-tool workflows.

### Enable

Add {"type": "code_execution_20260120", "name": "code_execution"} to tools, and set "allowed_callers": ["code_execution_20260120"] on each custom tool to allow programmatic calls. No SDK helper is stated in the docs.

### Models

Per the page's supportedModels and Messages API table: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Claude Haiku 4.5 accepts the tool version but does not support programmatic calling. Check capabilities.code_execution.supported from the Models API.

### Cost impact

Priced the same as code execution (page refers to the code execution pricing page; no per-unit numbers on this page). Tool results from programmatic calls do not count toward input or output tokens; only the final code output and Claude's response do. Reported benchmark effects: 75-tool project-management agent cut billed input tokens by about 38 percent with no accuracy change; 10 to 49 tool definitions typically saw 20 to 40 percent token savings; BrowseComp-style search improved about 11 percent with 24 percent fewer input tokens; sequential single-call workflows (tau2-bench) cost about 8 percent more.

### Limits

- Pending programmatic tool call times out after about 4 minutes (the page's example error reads 'no response after 270s'); the timeout starts when the code makes the call and raises TimeoutError inside the code.
- Container lifetime: 30 days after creation; checkpointed after about 5 minutes of inactivity and restorable by container ID within the 30 days.
- Container data retained up to 30 days.
- Tool results answering a programmatic call: content must be a string or text blocks; image and document blocks are rejected.
- Each programmatic tool call counts toward rate limits individually, same limits as direct tool calls.
- Maximum number of tools and maximum result size: not stated in docs.

### Cannot combine with

- strict: true tools (structured outputs): not supported with programmatic calling.
- tool_choice naming a tool whose allowed_callers omits "direct": HTTP 400 invalid_request_error.
- disable_parallel_tool_use: true: not supported with programmatic calling.
- Forcing a specific programmatic tool through tool_choice: not possible.
- Tools from an MCP connector: cannot be called programmatically.
- Computer use and browser use toolsets (computer_toolset_20260801, browser_toolset_20260801): allowed_callers accepts only "direct".
- Custom tool input_schema with a recursive $ref cycle, when a code execution version is in allowed_callers: HTTP 400 invalid_request_error containing 'Circular $ref detected'. Unroll the recursion or set allowed_callers to ["direct"].
- Text blocks in the same user message as programmatic tool_result blocks: rejected (the message must contain only tool_result blocks).

### Gotchas

- While a programmatic call is pending, the request must include the container ID from the paused response; the API rejects it without the container field.
- Resend the same tools array (including the code_execution tool) on every continuation request, or the paused code cannot resume.
- Answer every pending programmatic call in one user message containing only tool_result blocks. Adding any text to that message is rejected.
- Respond within about 4 minutes. Do not treat the paused response's expires_at as your deadline; it falls after the call times out.
- allowed_callers is guidance, not a security boundary: handle a direct tool_use for any tool you define.
- Choose either ["direct"] or ["code_execution_20260120"] per tool, not both, for clearer guidance to Claude.
- Tool output is returned to the code as a string. Validate external or user-supplied data before anything executes it.
- Sequential workflows where each call needs Claude's reasoning gain nothing and can cost about 8 percent more.
- Response blocks always tag caller as code_execution_20260120, even if the request declared code_execution_20260521 (also accepted in allowed_callers and interchangeable).
- The caller field on each tool_use links it to the code execution run (tool_id matches the server_tool_use id); use it to confirm a call was programmatic.
- Reusing a container keeps state across requests; a new container is created per request otherwise.

### Use when

- A loop over many items, such as looking up 20 records or checking 50 endpoints, where each call would otherwise be its own model turn.
- Tool results are large (hundreds of KB, such as full expense or log lists) and only a summary, filter or count is needed by the model.
- Agentic search or retrieval with iterative querying and result filtering, like BrowseComp-style multistep research.
- Conditional logic that depends on intermediate tool results (for example, call a read tool only if a file is under a size threshold).
- The tools array has 10 to 49 tool definitions and the workload is multi-tool: the page reports typical 20 to 40 percent token savings.

### Not when

- Strictly sequential turns where each tool result needs Claude's reasoning before the next call; use plain direct tool use (the page reports about 8 percent higher cost with no gain).
- A few tool calls with small responses, especially on the first turn; container startup and script overhead can outweigh the savings. Measure billed input tokens first.
- The tool is an MCP connector tool, a computer use or browser use toolset, or needs a strict: true schema; those cannot be called from code, so use direct tool calling.

### Example

```python
tools=[
    {"type": "code_execution_20260120", "name": "code_execution"},
    {
        "name": "query_database",
        "description": "Execute a SQL query against the sales database. Returns a list of rows as JSON objects.",
        "input_schema": {
            "type": "object",
            "properties": {
                "sql": {"type": "string", "description": "SQL query to execute"}
            },
            "required": ["sql"],
        },
        "allowed_callers": ["code_execution_20260120"],
    },
],
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling (lines Requirements and intro 36-45; how it works 118-136; allowed_callers and caller field 140-200; container lifecycle and 4-minute timeout 204-215; example workflow 217-270; errors 551-595; incompatibilities and tool restrictions 599-620; message formatting 621-660; token efficiency and pricing 673-696; when to use 707-723; troubleshooting 730-753; data retention 811-813; availability and data handling 835-864)


## Tool search tool

Docs page: agents-and-tools/tool-use/tool-search-tool (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

Stable on the page (no beta header). Platform differences are listed in the platforms field.

Claude API: stable. Amazon Bedrock: stable, InvokeModel only (not Converse). Amazon Bedrock (bedrock-runtime): available. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Managed Agents: not available. Zero data retention: eligible, excluding Covered Models (the tool runs server-side and nothing is stored after the response). HIPAA: not eligible.

### What it does

The tool search tool lets Claude search your tool catalog (names, descriptions, argument names and argument descriptions) and load only the tool definitions it needs, instead of loading every definition up front. Tools marked defer_loading: true enter context only when a search discovers them, and the API expands the matches into full definitions.

### Enable

Add a tool entry {"type": "tool_search_tool_regex_20251119", "name": "tool_search_tool_regex"} (or the BM25 variant "tool_search_tool_bm25_20251119" with name "tool_search_tool_bm25") to tools, and set "defer_loading": true on each tool that should load on demand. Keep at least one tool non-deferred; never set defer_loading on the search tool itself. No header or SDK helper is stated.

### Models

Every model in the page's compatibility table: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929 (the page still lists it, but the model was retired on the Claude API on 2026-11-30), claude-haiku-4-5-20251001. Claude Opus 4.1 and earlier do not support it. The page also lists claude-mythos-preview in supportedModels.

### Cost impact

No separate per-search charge: tool search is not metered as a server tool, and usage.server_tool_use has no tool-search field. Tool definitions that search loads into context count as ordinary input tokens. The page cites a typical five-server MCP setup at about 55k tokens of definitions before any work, which tool search typically reduces by over 85 percent by loading only 3-5 tools.

### Limits

- Maximum 10,000 tools with defer_loading: true per request
- Default 5 matching tools per search; Claude may set limit from 1 to 10,000 in its search input
- Regex pattern maximum 200 characters (Python re.search, case-insensitive)
- BM25 query maximum 500 characters
- At least 1 tool must have defer_loading false
- Use tool search when there are 10 or more tools, or tool definitions exceed about 10k tokens; standard tool calling fits under 10 tools or under 100 total definition tokens (page guidance)

### Cannot combine with

- Setting defer_loading: true on every tool, including the search tool: HTTP 400 'At least one tool must have defer_loading=false. All tools cannot be deferred.'
- A tool_reference naming a tool absent from the tools array: HTTP 400 "Tool reference 'unknown_tool' not found in available tools"
- defer_loading: true combined with cache_control on the same tool: HTTP 400 (put the cache breakpoint on a non-deferred tool)
- Converse API on Amazon Bedrock: not supported
- Managed Agents: not available
- Computer use and browser toolsets: defer_loading goes inside each member's configs entry; setting it at the entry level is rejected
- Claude Opus 4.1 and earlier models: not supported
- HIPAA-eligible workloads: not eligible
- Search-time errors come back as HTTP 200 tool_search_tool_result_error with error_code invalid_tool_input, unavailable or too_many_requests

### Gotchas

- Never return a tool_result for a server_tool_use srvtoolu_... ID; the API rejects the request.
- Resend the full tools array, including every deferred definition, on every request. defer_loading only controls what enters context; the API needs the definitions to run the search and expand references.
- Pass the assistant's content back unchanged, including server_tool_use and tool_search_tool_result blocks, on the next request.
- Regex variant: Claude writes Python regex patterns, not natural language. Broad patterns such as '.*weather.*' work; a malformed pattern returns invalid_tool_input.
- A search that matches nothing returns an empty tool_references array, not an error.
- Keep the 3-5 most-used tools non-deferred so Claude can call them without a search round trip.
- For MCP tools via the MCP connector, do not set defer_loading per tool; set it on the mcp_toolset default_config or per tool in configs.
- Custom client-side search: return a standard tool_result whose content holds tool_reference blocks, and make sure each referenced tool is defined in the top-level tools array. Do not use the server-side tool_search_tool_result format for custom search.
- Tool names, descriptions and argument descriptions are what gets searched; add task keywords to descriptions to improve discovery.
- Discovered tools stay expanded in later turns, so Claude does not re-search for them.

### Use when

- The request carries 10 or more tools, or tool definitions above about 10k tokens.
- Several MCP servers are aggregated (the page's example of GitHub, Slack, Sentry, Grafana and Splunk is about 55k tokens of definitions before work starts).
- Tool selection gets worse past roughly 30-50 available tools, or the tool library keeps growing.
- Symptom: a large share of input tokens goes to tool definitions that a given request never uses.
- Need to scale to hundreds or thousands of tools with search-based discovery, including a custom embeddings-based search that returns tool_reference blocks.

### Not when

- Fewer than 10 tools, every tool used on every request, or definitions under 100 tokens in total: use standard tool calling.
- Tools come from MCP servers through the MCP connector: use defer_loading on mcp_toolset (default_config or configs) rather than per-tool flags on the request.
- Cost or reliability problems that are really about caching or repeated context: see prompt caching (tool use with prompt caching) rather than this feature.

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=2048,
    messages=[{"role": "user", "content": "What is the weather in San Francisco?"}],
    tools=[
        {"type": "tool_search_tool_regex_20251119", "name": "tool_search_tool_regex"},
        {
            "name": "get_weather",
            "description": "Get the weather at a specific location",
            "input_schema": {
                "type": "object",
                "properties": {"location": {"type": "string"}, "unit": {"type": "string", "enum": ["celsius", "fahrenheit"]}},
                "required": ["location"],
            },
            "defer_loading": True,
        },
    ],
)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool (lines Frontmatter and platforms 1-66; model compatibility 68-93; how it works 95-110; quick start 112-199; tool definition, variants and limits 201-235; deferred loading 237-269; response format and continuing 271-326; MCP integration and custom search 328-350; errors 352-452; prompt caching 454-458; streaming and batch 460-483; limits and when to use 485-512; usage 515-517; availability and ZDR/HIPAA 543-575)


## Web fetch tool

Docs page: agents-and-tools/tool-use/web-fetch-tool (read by Haiku, checked by 3 Haiku verifiers, 5 field(s) adjudicated by Sonnet)

### Status and availability

Stable per the page frontmatter. Versions: web_fetch_20250910 (basic fetch), web_fetch_20260209 (dynamic filtering), web_fetch_20260309 (adds use_cache, cache bypass), web_fetch_20260318 (adds response_inclusion). Release dates not stated in docs. Deployments on Azure-hosted Microsoft Foundry support only web_fetch_20250910.

Claude API: stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Microsoft Foundry hosted on Anthropic: stable, all versions. Microsoft Foundry hosted on Azure: only web_fetch_20250910. Managed Agents (Claude API and Claude Platform on AWS): on by default in the agent toolset; max_uses, citations and cache_control not available. ZDR: eligible, excluding Covered Models; dynamic filtering is not ZDR-eligible. HIPAA: not eligible.

### What it does

A server tool that fetches the full text of a web page or PDF at a URL and puts it into Claude's context, with optional citations. With web_fetch_20260209 or later, Claude can write and run code to filter the page before it reaches the context window.

### Enable

Add {"type": "web_fetch_20260318", "name": "web_fetch"} to the tools array of a Messages API request.

### Models

Page lists supportedModels: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Availability section says every model. Dynamic filtering needs Claude 4.6 or later or Claude Mythos Preview. Mythos Preview is on Claude API and Microsoft Foundry only.

### Cost impact

No per-fetch charge; the web fetch tool itself is at no additional cost. You pay standard input tokens for fetched content that enters context. Page examples: average webpage (10 kB) about 2,500 tokens; large documentation page (100 kB) about 25,000 tokens; research paper PDF (500 kB) about 125,000 tokens. Batch API pricing matches Messages API. Code execution cost for dynamic filtering is not stated in docs.

### Limits

- max_uses: no default limit; counts failed fetches; applies per turn, across pause_turn or tool_result-only continuation requests
- url length: 250 characters maximum
- max_content_tokens: approximate cap on text content in tokens; default not stated in docs; does not apply to PDFs
- PDF size and page limits: defer to the PDF support page (numbers not on this page)
- use_cache: default true; requires web_fetch_20260309 or later
- response_inclusion: default "full"; "excluded" requires web_fetch_20260318 or later
- url_sources: every key defaults to {"type": "all"}; works with web_fetch_20250910, 20260209, 20260309 and 20260318
- Content types supported: text, HTML and PDF only
- Citations: disabled by default

### Cannot combine with

- allowed_domains and blocked_domains cannot be combined (error text not stated)
- Web fetch disabled by org admin on the Capabilities page: HTTP 400 invalid_request_error saying web fetch is not enabled
- Azure-hosted Microsoft Foundry: no dynamic filtering, response_inclusion or use_cache; only web_fetch_20250910
- Managed Agents: max_uses, citations and cache_control not available on the web_fetch entry
- use_cache needs web_fetch_20260309+; response_inclusion needs web_fetch_20260318+ (error text not stated for older versions)
- url_sources filter naming a tool not in the tools array: request fails (error text not stated)
- Dynamic filtering runs on code execution, which the API enables automatically; you do not need to add the code execution tool to tools

### Gotchas

- Errors return HTTP 200. Check content.type for web_fetch_tool_result_error and error_code (for example url_not_accessible, url_not_in_prior_context, max_uses_exceeded, content_too_large), not the HTTP status.
- Claude can only fetch URLs that already appeared in user messages, client tool results, or earlier web search/fetch results. A URL only in Claude's output or only in the system prompt is not an allowed source (url_not_in_prior_context is the code for a URL that did not appear earlier in the conversation); put it in a user message. url_not_allowed is for domain rules, private addresses, robots.txt and credential-looking URLs.
- Failed fetches count against max_uses. Over the limit, a direct call returns max_uses_exceeded; a fetch from code execution ends the code run with an error.
- Fetches from earlier requests in the same turn count toward max_uses, unless they ran from code execution under dynamic filtering.
- The tool does not render JavaScript pages and cannot click or fill forms. It may return stale cached content; use_cache false adds latency.
- Citations are off by default (unlike web search). When showing output to end users, include citations.
- response_inclusion excluded removes nested blocks from the response only; it does not change token usage.
- If Claude calls web fetch and a client tool in one parallel group, the response returns stop_reason tool_use before the fetch runs. The fetch runs after you send back the client tool_result blocks.
- Exfiltration risk: enabling this where Claude handles untrusted input alongside sensitive data is discouraged. Mitigate with allowed_domains, max_uses, url_sources or disabling the tool.
- max_content_tokens truncation is approximate and does not apply to PDFs; an oversized PDF fails with content_too_large.
- Fetching a named page without a URL needs web search enabled too, so Claude can find the URL first.

### Use when

- A request contains a URL and asks to summarize, analyze or extract from that page or PDF (for example "Summarize this article: <url>").
- An agent needs the current text of a known documentation page, README, pricing page or spec at a URL.
- A large document or PDF is involved and only a few facts are needed; use dynamic filtering (web_fetch_20260209 or later) to keep tokens out of context.
- The app must limit fetching to known domains (allowed_domains) or cap fetches per turn (max_uses) for safety or cost.
- A tool result says content_too_large for a PDF: PDFs and images already in the conversation count toward the PDF limits, so removing them can let the fetch succeed. The page states no fix for url_not_accessible or unsupported_content_type.
- The user names a page without a URL and web search is also enabled, so Claude can locate and then fetch it.

### Not when

- The page is JavaScript-rendered or needs clicks or form filling: use the browser use tool (client tool that drives a real browser).
- The question is general or open-ended and names no specific page: Claude answers directly without a fetch, or use the web search tool to find sources first.
- You need a search across many sources rather than a known URL: use the web search tool.

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=[
        {
            "role": "user",
            "content": "Fetch the content at https://example.com/research-paper and extract the key findings.",
        }
    ],
    tools=[{"type": "web_fetch_20260318", "name": "web_fetch"}],
)
print(response)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool (lines Frontmatter 1-38; overview and versions 40-51; exfiltration warning 53-74; how it works and dynamic filtering 77-145; admin toggle 147-151; tool definition 186-220; max_uses and domain filtering 221-232; content limits 233-240; use_cache 241-260; response_inclusion 261-280; citations 281-287; errors 398-424; URL validation and url_sources 426-483; streaming and batch 549-580; pricing 582-608; availability and ZDR 626-660)


## Web search tool

Docs page: agents-and-tools/tool-use/web-search-tool (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

stable (frontmatter status: stable). Beta header: not stated in docs. Versions: web_search_20250305 (basic), web_search_20260209 (adds dynamic filtering), web_search_20260318 (adds response_inclusion). Google Cloud (Google managed) supports only web_search_20250305, without dynamic filtering. Microsoft Foundry deployments hosted on Azure support only web_search_20250305, without dynamic filtering; Foundry deployments hosted on Anthropic support all versions.

Claude API: stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Google Cloud (Google managed): basic tool only (web_search_20250305), no dynamic filtering. Microsoft Foundry: deployments hosted on Azure support only the basic tool (web_search_20250305), no dynamic filtering; deployments hosted on Anthropic support all versions. Managed Agents available on Claude API and Claude Platform on AWS. ZDR: eligible (excludes Covered Models). HIPAA: eligible. Dynamic filtering is not eligible for ZDR or HIPAA. Bedrock: not stated in docs.

### What it does

A server tool (run by Anthropic) that lets Claude search the web for current information during a request and answer with cited sources. Newer versions let Claude filter results with code before they reach context (dynamic filtering) and drop raw result blocks from the response.

### Enable

Add to tools: {"type": "web_search_20250305", "name": "web_search"} (or web_search_20260209 / web_search_20260318). Managed Agents: on by default in the agent toolset. Admin must not have disabled it in Claude Console.

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Dynamic filtering: Claude 4.6 and later and Claude Mythos Preview. Check capabilities.server_tools.web_search.supported in the Models API.

### Cost impact

$10 USD per 1,000 searches on the Claude API, plus standard token costs. Search results count as input tokens in the iteration and in later turns. Each search is one use regardless of result count. Failed searches (error result) are not billed. Batch API is priced the same. Dynamic filtering: no extra code execution charges beyond tokens. Citation fields cited_text, title, url do not count toward tokens.

### Limits

- max_uses: caps searches per turn; single-fact queries typically use 1-3 searches, multi-entity research 10+
- cited_text: up to 150 characters
- user_location.country: two-letter ISO 3166-1 alpha-2 code
- Batches API throttles web search per organization (limit shown on Rate limits page)

### Cannot combine with

- allowed_domains and blocked_domains together: 400 error (use one)
- Web search disabled by admin in Console: 400 invalid_request_error saying web search is not enabled
- Models without programmatic tool calling on web_search_20260209+: 400 unless allowed_callers is ["direct"]
- Missing or modified encrypted_content in a later request: 400 validation error
- Unsupported user_location.country code: 400
- Managed Agents: max_uses, citations and cache_control not available

### Gotchas

- On web_search_20260209+, allowed_callers defaults to ["code_execution_20260120"], not ["direct"]; set ["direct"] to skip dynamic filtering (required for ZDR/HIPAA and for models lacking programmatic tool calling)
- Tool errors return HTTP 200 with content as a single web_search_tool_result_error object (not a list); codes: too_many_requests, invalid_tool_input, max_uses_exceeded, query_too_long, request_too_large (often long domain list), unavailable
- Zero results is an empty content list, not an error
- Failed searches count against max_uses
- max_uses counts across requests in one turn (pause_turn resume or tool_result-only last message), except searches run via code execution
- Send assistant content blocks back unchanged including encrypted_content and encrypted_index
- stop_reason pause_turn: resend the paused assistant message unchanged to continue
- Search plus a client tool in the same parallel group returns stop_reason tool_use and the search has not run yet
- response_inclusion: "excluded" drops nested server_tool_use/result pairs only for completed code execution calls; token usage unchanged; direct or paused results always returned in full
- Citations always enabled; must display citations to end users
- Domain entries are bare domains with optional path, no scheme
- user_location needs at least one of city, region, country, timezone; type must be approximate

### Use when

- Question depends on current events, prices, scores, or statistics beyond the model's knowledge cutoff
- Answers about specific organizations, people or products that may have changed
- Users complain the model gives outdated or stale answers
- You need cited, source-attributed answers (web_search_result_location citations)
- You need to restrict sources to trusted domains (allowed_domains) or block some (blocked_domains)
- Search-heavy agents bloating context with irrelevant results: use web_search_20260209+ dynamic filtering
- Agentic workflow that does not need raw search blocks in the response: response_inclusion excluded

### Not when

- You already know the specific URL to read: use the web fetch tool
- Task is under ZDR/HIPAA constraints and would use dynamic filtering: set allowed_callers ["direct"] instead
- Stable knowledge, math, coding concepts, creative writing, or analysis of content already in the conversation (Claude answers directly without searching)

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=[{"role": "user", "content": "What's the weather in NYC?"}],
    tools=[{"type": "web_search_20250305", "name": "web_search", "max_uses": 5}],
)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool (lines L1-37 frontmatter (models, platforms, ZDR); L39-80 versions and dynamic filtering; L131-150 admin disable and tool definition; L152-212 max_uses, domains, location, response_inclusion; L258-345 response, encrypted_content, citations, errors, pause_turn; L380-420 batch and pricing; L436-503 availability and data handling)


## Code execution tool

Docs page: agents-and-tools/tool-use/code-execution-tool (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

stable

Claude API: stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Microsoft Foundry (hosted on Anthropic): stable. Bedrock: not stated in docs. ZDR: not eligible (container data retained up to 30 days). HIPAA: not eligible. Message Batches API: supported, priced the same as regular Messages requests.

### What it does

Lets Claude run Bash commands and file operations (Python runs through Bash) in a sandboxed Linux container with pre-installed data libraries and no internet access. Use it for calculations, analysis of uploaded files, and generating files you download back. Code execution is free when a web_search_20260209 or web_fetch_20260209 (or later) tool is in the same request.

### Enable

Add to tools: {"type": "code_execution_20250825", "name": "code_execution"}. Use code_execution_20260120 or later for programmatic tool calling and REPL state persistence. No SDK helper or header needed; type and name are fixed.

### Models

Every supported model accepts all three tool versions. Listed: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Exception: on Claude Haiku 4.5, programmatic tool calling and REPL state persistence are unavailable, so newer versions behave like code_execution_20250825.

### Cost impact

Free when web_search_20260209+ or web_fetch_20260209+ is in the request: no code-execution charge beyond standard token costs, including dynamic filtering. Otherwise billed by execution time, separate from tokens: minimum 5 minutes per execution; 1,550 free hours per organization per month; $0.05 USD per hour per container beyond that. If files are included in the request, execution time is billed even when the tool is never called, because files are preloaded onto the container. Usage shows in usage.server_tool_use.code_execution_requests.

### Limits

- Memory: 5 GiB RAM per container
- Disk: 5 GiB workspace storage
- CPU: 1 CPU
- Python version: 3.11
- Minimum billed execution time per execution: 5 minutes
- Free usage: 1,550 hours per organization per month
- Overage: $0.05 USD per hour per container
- Container lifetime: 30 days after creation
- Container checkpoint: after about 5 minutes of inactivity; restored by container ID within the 30-day window
- Programmatic tool calling: 90-second wall-clock limit per Python REPL cell
- Max execution time per tool call: not stated in docs (error execution_time_exceeded when exceeded)
- Max command output and file size: not stated in docs (error output_file_too_large for output)

### Cannot combine with

- Client-provided Bash or REPL tools in the same request: two execution environments do not share state and Claude may use the wrong one. Mitigate with a system prompt.
- Web search and web fetch dynamic filtering provisions code execution automatically; if you also add a code_execution tool to the same request, it must be code_execution_20260120 or later (the API rejects older versions alongside).
- Haiku 4.5: programmatic tool calling and REPL state persistence unavailable.
- Zero data retention and HIPAA: not eligible.
- Expired container ID in the container parameter: request returns an error; send again without container.
- Legacy code_execution_20250522 (Python only) is superseded; its response block types differ.

### Gotchas

- Outputs are captured only from the top level of $OUTPUT_DIR. Files written elsewhere stay in the container and are not returned. Ask Claude to copy into $OUTPUT_DIR and ls it in the same command.
- Without web search or web fetch in the request, every execution is billed with a 5-minute minimum, and files attached to the request are billed even if the tool is never called.
- Each request gets a new container unless you pass the earlier response's container.id in the top-level container parameter. Files and state are lost otherwise.
- On pause_turn, send the container ID back. Without it, the turn runs in a new container and earlier files are lost.
- expires_at in the response container object is a short rolling value, not the 30-day limit.
- Expired containers cannot be restored; retry without the container parameter.
- No internet access: Claude cannot pip install or download. Only pre-installed libraries are available.
- A Python cell over 90 seconds returns a normal result with non-zero return_code and a detection_timeout message, not an error. A whole tool call over the limit returns execution_time_exceeded.
- Generated image, video and audio files carry C2PA Content Credentials when downloaded via the Files API; re-encoding strips them. Text, PDF and office files are not signed.

### Use when

- Request needs non-trivial computation, precise math, or simulation (or says "run code to verify" or "compute").
- You upload CSV, Excel, JSON, XML, image or text files through the Files API and want them parsed or analyzed (container_upload block).
- You need files back (charts as PNG, reports as PDF, spreadsheets as xlsx), downloaded with the Files API using the file IDs in the bash_code_execution_result content list.
- You use web_search_20260209 or web_fetch_20260209 and want their code execution free.
- Multi-turn work on the same files that should reuse one container by container ID.
- Error symptoms: server_tool_use blocks named bash_code_execution or text_editor_code_execution, or errors file_not_found, unavailable, invalid_tool_input, too_many_requests.

### Not when

- Claude must run code on your own machine, read your local files or reach the internet: use a client-provided Bash tool; this sandbox has no network and sees only uploads.
- You want Claude to call your own tools from inside the sandbox: use programmatic tool calling, which needs code_execution_20260120 or later.
- Simple arithmetic or factual questions: the docs say Claude answers those directly without running code.

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=[
        {
            "role": "user",
            "content": "Use the code execution tool to calculate the mean and standard deviation of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]",
        }
    ],
    tools=[{"type": "code_execution_20250825", "name": "code_execution"}],
)

print(response.to_json())
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool (lines Tool versions 49-59; quick start 71-109; how it works 111-149; files 151-290; tool definition 292-310; errors 434-462; pause_turn 464-466; containers and limits 470-508; container reuse 510-514; batch 610-612; pricing 614-637; retention 673-675; availability 697-718; frontmatter supportedModels 1-27.)
