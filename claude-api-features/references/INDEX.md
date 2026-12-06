# Feature index

One row per feature page, checked against the live Claude docs on 2026-12-06. Open the category file for the full card, or run `python -I scripts/feature_lookup.py "<feature name>"` to print just that card. Status is the docs status on that day; beta features change faster than the rest.

## tools server and mcp

File: `references/tools-server-and-mcp.md`

| Feature | Tier | Status | Enable | Use when |
| --- | --- | --- | --- | --- |
| Advisor tool | unstable (Sonnet) | beta. | Messages API: betas=["advisor-tool-2026-03-01"] and tools=[{"type":"advisor_20260301","name":"advis... | Long-horizon agentic workloads (coding agents, computer use, multistep research pipelines) where most turns are mechanical but the plan matt |
| MCP connector | unstable (Sonnet) | beta. | Beta header mcp-client-2025-11-20 (SDK: betas=["mcp-client-2025-11-20"] on client.beta.messages.cre... | You want Claude to call a remote HTTPS MCP server (Jira, Notion, Calendar) from the Messages API without writing an MCP client or tool loop |
| MCP tunnels | unstable (Sonnet) | research preview (Claude API only). | Create a tunnel in Claude Console (or API), deploy cloudflared + proxy (Helm or Docker Compose), re... | MCP server lives in a private network/VPC and security forbids opening inbound firewall ports |
| Programmatic tool calling | stable (Haiku) | Stable. | Add {"type": "code_execution_20260120", "name": "code_execution"} to tools, and set "allowed_caller... | A loop over many items, such as looking up 20 records or checking 50 endpoints, where each call would otherwise be its own model turn. |
| Tool search tool | stable (Haiku) | Stable on the page (no beta header). | Add a tool entry {"type": "tool_search_tool_regex_20251119", "name": "tool_search_tool_regex"} (or ... | The request carries 10 or more tools, or tool definitions above about 10k tokens. |
| Web fetch tool | stable (Haiku) | Stable per the page frontmatter. | Add {"type": "web_fetch_20260318", "name": "web_fetch"} to the tools array of a Messages API reques... | A request contains a URL and asks to summarize, analyze or extract from that page or PDF (for example "Summarize this article: <url>"). |
| Web search tool | stable (Haiku) | stable (frontmatter status: stable). | Add to tools: {"type": "web_search_20250305", "name": "web_search"} (or web_search_20260209 / web_s... | Question depends on current events, prices, scores, or statistics beyond the model's knowledge cutoff |
| Code execution tool | stable (Haiku) | stable | Add to tools: {"type": "code_execution_20250825", "name": "code_execution"}. | Request needs non-trivial computation, precise math, or simulation (or says "run code to verify" or "compute"). |

## reliability skills sdk

File: `references/reliability-skills-sdk.md`

| Feature | Tier | Status | Enable | Use when |
| --- | --- | --- | --- | --- |
| Agent Skills | stable (Haiku) | stable on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed), an... | Messages API: set container with skill_ids (pptx, xlsx, docx or pdf for pre-built, or your uploaded... | A prompt keeps repeating the same procedure or house standard across many conversations, and you want it loaded on demand instead of pasted  |
| Agent Skills (Skills API) | unstable (Sonnet) | Out of beta: the Skills API needs no beta header. | Messages request: container={"skills":[{"type":"anthropic"/"custom","skill_id":"...","version":"lat... | Generating pptx, xlsx, docx or pdf files through the API |
| Classifier refusals and fallback | stable (Haiku) | Refusals: always on, stable on all listed platforms. | Server-side: fallbacks="default" (or fallbacks=[{"model": "..."}], max 3) plus betas=["server-side-... | Response has stop_reason 'refusal' with HTTP 200 and empty content |
| Data residency | stable (Haiku) | stable. | Add inference_geo: "us" to the request body of POST /v1/messages (Python: inference_geo="us" in cli... | A contract or compliance rule requires model inference to stay in the US (for example, a HIPAA or data-residency requirement), so each reque |
| OpenTelemetry tracing (SDK tracing and API tracing) | unstable (Sonnet) | beta (no beta header named on this page). | SDK tracing: install the SDK and register a tracer provider (page sdk). | You need to debug failed or slow Messages API requests or agent runs |
| API tracing (OpenTelemetry telemetry destinations) | unstable (Sonnet) | beta on Claude API and Claude Platform on AWS (frontmatter status: beta; | Console: open the organization's OpenTelemetry settings page (platform.claude.com/settings/telemetr... | You want per-request and per-tool-use spans from Messages API calls or Managed Agents sessions in Datadog/Honeycomb/Grafana-style OTLP backe |
| SDK tracing (OpenTelemetry with the Anthropic SDK) | unstable (Sonnet) | beta (SDK options and span schema can change in breaking ways between SDK versions; | Upgrade the SDK (pip install --upgrade anthropic), register an OpenTelemetry TracerProvider before ... | You want Anthropic SDK requests and tool-runner tool calls as spans nested in your existing distributed traces |
| SDK middleware | stable (Haiku) | Stable (Available) for the Messages API on all supported platforms. | Client-side only, no request field: pass a function in the client constructor, e.g. | You need to log every request and response to the Claude API across one client, e.g. timing or status-code logs. |
| Streaming refusals | stable (Haiku) | Stable on the Messages API (Claude API, Bedrock, Bedrock bedrock-runtime, Claude Platform on AWS, G... | Always on | Your streaming loop receives a message_delta with stop_reason "refusal" and the reply ends early or is empty |
| Apple Foundation Models (Claude for Foundation Models Swift package) | unstable (Sonnet) | beta. | Add Swift package ClaudeForFoundationModels, import it with FoundationModels, pass `ClaudeLanguageM... | Building a Swift app on iOS/macOS/visionOS/watchOS 27 that already uses Apple's Foundation Models `LanguageModelSession`/`@Generable`/`Tool` |
| OpenAI SDK compatibility | stable (Haiku) | Stable on the Claude API (page frontmatter status: stable). | Point the OpenAI client at base_url="https://api.anthropic.com/v1/" with a Claude API key in api_ke... | Existing code uses client.chat.completions.create and you want to run the same prompts against a Claude model without rewriting the client. |

## thinking effort cost

File: `references/thinking-effort-cost.md`

| Feature | Tier | Status | Enable | Use when |
| --- | --- | --- | --- | --- |
| Batch processing (Message Batches API) | stable (Haiku) | Stable per the page frontmatter on Claude API, Claude Platform on ... | No flag. | A job needs thousands of Messages calls and no answer right away: evals, bulk labeling, content moderation backfill, dataset summaries. |
| Fallback credit | unstable (Sonnet) | beta. | Send anthropic-beta: fallback-credit-2026-07-01 on the original request and on the retry; | You hand-roll a retry on another model after stop_reason == 'refusal' (raw HTTP or custom retry logic) |
| Effort | stable (Haiku) | Stable on every listed platform (Claude API, Amazon Bedrock, Bedrock runtime, Claude Platform on AW... | Messages API: set output_config.effort (e.g. | Simple, high-volume calls (classification, extraction, routing, chat) where latency and cost matter: start at low or medium. |
| Per-message effort | unstable (Sonnet) | beta. | Append {"role": "system", "content": [], "output_config": {"effort": "low"}} to `messages` (Python ... | Multi-turn conversation where later turns are routine (e.g. summarize) after a hard first turn run at high effort |
| Fast mode | stable (Haiku) | Stable on Claude Fable 5.2, Claude Mythos 5.2 and Claude Opus 5.5 (Messages API). | Set "speed": "fast" on the Messages API request (Python: client.messages.create(..., speed="fast")). | Streaming or interactive responses from Opus 5.5, Fable 5.2 or Mythos 5.2 where output speed is the bottleneck |
| Service tiers | stable (Haiku) | Frontmatter and API status: stable (Claude API). | Set request field service_tier: "auto" (default) or "standard_only". | Your organization has a Priority Tier commitment and you need guaranteed capacity during peak load |
| Task budgets | unstable (Sonnet) | beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microso... | output_config={"task_budget": {"type": "tokens", "total": 64000}} plus beta header task-budgets-202... | Long-horizon multi-tool-call agent loops where token spend per task is unpredictable |
| Thinking | stable (Haiku) | Stable on all listed platforms. | Claude 5.x models: on by default, no config (set thinking={"type": "adaptive", "display": "summariz... | A request on Claude 5.x or Opus 4.6+ needs multi-step reasoning: math, proofs, tricky debugging, planning, or long agentic tool loops where  |
| Adaptive thinking, steered by effort | stable (Haiku) | Not stated in docs for adaptive thinking itself. | Send thinking={"type": "adaptive"} and, optionally, output_config={"effort": "<level>"} at the top ... | A workload mixes trivial and hard requests and you pay for deep thinking on simple ones, or latency is too high at the current effort |
| Extended thinking (manual mode) | stable (Haiku) | Legacy and deprecated for budget_tokens on some models. | Request field thinking: {"type": "enabled", "budget_tokens": N} with N at least 1024 and less than ... | A workload needs predictable latency or precise control over thinking costs per request (budget_tokens is a target, not a strict cap; max_to |

## tools client

File: `references/tools-client.md`

| Feature | Tier | Status | Enable | Use when |
| --- | --- | --- | --- | --- |
| Browser and computer use SDK toolsets | unstable (Sonnet) | beta on Claude API, Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Google m... | Subclass BetaAbstractBrowserToolset20260801 (or BetaAbstractComputerToolset20260801), or use a part... | You want Claude to operate a web app or desktop app with no API, using a browser or VM you control |
| Browser use tool | stable (Haiku) | stable (page frontmatter: status stable). | Add {"type": "browser_toolset_20260801"} with no name to the tools array of a Messages API request,... | Claude must click, type, fill forms or navigate multi-step flows on live websites inside a browser your app controls |
| Computer use tool | stable (Haiku) | Toolset computer_toolset_20260801 is listed as stable (no beta header needed) on the Messages API. | Add {"type": "computer_toolset_20260801"} to the tools array of a Messages API request (optionally ... | The agent must drive a native desktop app or a GUI with no API (legacy software, cross-app workflows) |
| Custom (client) tools | stable (Haiku) | stable on all platforms listed (Claude API, Amazon Bedrock, Bedrock bedrock-runtime, Claude Platfor... | Messages API: add `tools=[{"name","description","input_schema"}]` to the request; | You need Claude to call your own function, API or database |
| Parallel tool use | stable (Haiku) | Messages API: stable (frontmatter supportedPlatforms lists stable for the Claude API, Amazon Bedroc... | On by default, nothing to enable. | A response has stop_reason tool_use with more than one tool_use block and your loop only handles the first one or errors on the rest. |
| Tool runner | unstable (Sonnet) | beta on every model and every listed platform (Claude API, Amazon Bedrock, Bedrock bedrock-runtime,... | Python: client.beta.messages.tool_runner(model=..., max_tokens=..., tools=[...], messages=[...]) wi... | You hand-write a while loop that checks stop_reason == tool_use, runs tools and appends tool_result blocks |
| Bash tool | stable (Haiku) | Stable. | Add {"type": "bash_20250124", "name": "bash"} to the tools array of a Messages API request. | You are building an agent that must run build, test or package commands such as pytest, npm run build or git status in a project on your own |
| Memory tool | stable (Haiku) | stable. | Add {"type": "memory_20250818", "name": "memory"} to the Messages API tools array, and implement a ... | An agent must keep project context or progress across separate sessions or conversations |
| Fine-grained tool streaming | stable (Haiku) | Stable. | Set "eager_input_streaming": true on each user-defined tool, and call the API with streaming enable... | A tool takes a large string parameter (a document, a block of code, a generated file body) and the user waits on time to first fragment. |
| Strict tool use | stable (Haiku) | stable. | Add "strict": true as a top-level property of the tool definition, next to name, description and in... | You parse tool inputs and get "2" where an integer was expected, or a required field is missing, and the code then throws. |
| Text editor tool | stable (Haiku) | stable (no beta header). | Add to the Messages API request: tools=[{"type": "text_editor_20250728", "name": "str_replace_based... | A request needs Claude to read, debug or fix a local source file, such as 'There's a syntax error in my primes.py file. Can you fix it?' |

## inputs and outputs

File: `references/inputs-and-outputs.md`

| Feature | Tier | Status | Enable | Use when |
| --- | --- | --- | --- | --- |
| Citations | stable (Haiku) | Stable on all listed platforms. | Set "citations": {"enabled": true} on each document content block. | Answers about uploaded PDFs or long documents must show which passage supports each claim. |
| Files API | stable (Haiku) | Stable and out of beta. | Upload with client.files.upload(file=("doc.pdf", open(path,"rb"), "application/pdf")), then pass th... | Same large PDF, dataset or image is sent in many Messages calls and the request re-uploads it each time |
| Multilingual support | stable (Haiku) | stable on all listed platforms (Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claud... | Always on. | An app serves users who write in several languages, such as a customer support chatbot that must answer in each customer's language. |
| PDF support | stable (Haiku) | Stable on the Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic manag... | Add a content block {"type":"document","source":{...}} to a user message in the Messages API, with ... | A financial report, filing or slide deck needs answers that depend on charts, tables or diagrams, not only the text. |
| Search results | stable (Haiku) | stable. | No flag. | A custom tool (for example search_knowledge_base) returns your own documents and Claude must answer with citations to them (RAG over your ow |
| Structured outputs (JSON outputs) | stable (Haiku) | stable on every listed platform (Claude API, Bedrock, Bedrock bedrock-runtime, Claude Platform on A... | output_config={"format": {"type": "json_schema", "schema": {...}}}; | Parsing errors (json.loads failures) or retry loops on model JSON output |
| Vision (images) | stable (Haiku) | Stable. | Always on. | A request sends screenshots, charts, scanned forms, receipts, photos or diagrams and asks for a description, data extraction or a comparison |
| Message streaming | stable (Haiku) | stable. | Set "stream": true in the Messages API request body. | Chat or UI code that must show text as it is generated (a typing effect, or first-token latency matters). |

## caching and context

File: `references/caching-and-context.md`

| Feature | Tier | Status | Enable | Use when |
| --- | --- | --- | --- | --- |
| Mid-conversation system messages | stable (Haiku) | Base mid-conversation system messages are stable per the page frontmatter. | Append {"role": "system", "content": "..."} to messages after a user turn (no header needed for the... | A long agentic session needs a new constraint after many cached turns, and changing the top-level system field would reprocess the whole his |
| Prompt caching | stable (Haiku) | Stable on all listed platforms (Messages API, Available). | Add "cache_control": {"type": "ephemeral"} at the top level of the request body (automatic), or on ... | A multi-turn chat or agent loop resends the same long system prompt, tool definitions or history on every turn, and input cost or latency gr |
| Cache diagnostics | stable (Haiku) | Stable on the Claude API (featureMetadata status: stable). | Add "diagnostics": {"previous_message_id": null} to the request on turn 1, then {"previous_message_... | Multi-turn chat or agent loop where usage.cache_read_input_tokens drops to zero on a turn that should hit the cache |
| Preserved thinking | stable (Haiku) | Stable. | Not a switch. | A multi-turn agent or tool-use loop where Claude should keep building on its earlier reasoning. |
| Threshold compaction (compaction at a token threshold) | unstable (Sonnet) | beta. | `betas=["compact-2026-01-12"]` with `client.beta.messages.create(..., context_management={"edits": ... | A multi-turn chat or agent loop (often heavy tool use) that runs long enough to approach the context window |
| Token counting | stable (Haiku) | stable on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Cla... | Call client.messages.count_tokens(model=..., system=..., tools=..., messages=...) or call the /v1/m... | Before a large or agentic request, you need to know whether a prompt fits the model's context window or a target length. |
| Context editing | unstable (Sonnet) | beta on every listed platform (Claude API, Amazon Bedrock, Bedrock bedrock-runtime, Claude Platform... | Send beta header context-management-2025-06-27 (Python: betas=["context-management-2025-06-27"] on ... | Agent loop with heavy tool use (file reads, search results) where old tool results are no longer needed |
| Message threads | unstable (Sonnet) | beta. | Add thread={"type":"create"} to the first beta Messages request, then thread={"type":"continue","pr... | Long-running agent loop where every turn re-uploads and re-tokenizes the whole conversation |
| On-demand compaction | unstable (Sonnet) | beta. | Beta header `compact-2026-09-04` (Python: betas=["compact-2026-09-04"] on client.beta.messages.crea... | Your app, not the API, should decide when to summarize a long-running chat or agent conversation |
| Background compaction (async compaction) | unstable (Sonnet) | beta; | Beta header compact-2026-09-04 (SDK: betas=["compact-2026-09-04"] on client.beta.messages.create) p... | A compaction-on-demand loop stalls the user for the whole summary call |
| Compaction and preserved thinking | unstable (Sonnet) | beta. | Send beta header compact-2026-09-04 and compact via request field compaction={"type": "summarize"}; | You use on-demand compaction (compaction={"type":"summarize"}) and keep recent turns that contain thinking blocks |
| Compaction that keeps recent turns (keep-tail compaction) | unstable (Sonnet) | beta. | Send `betas=["compact-2026-09-04"]` and `compaction={"type": "summarize"}` with only the older mess... | Whole-history compaction loses the exact wording of the last few exchanges the model still needs |

## managed agents core

File: `references/managed-agents-core.md`

| Feature | Tier | Status | Enable | Use when |
| --- | --- | --- | --- | --- |
| Session budgets | unstable (Sonnet) | beta. | Pass budget={"type":"limit","max_list_cost":{"amount":"125","currency":"USD"}} to sessions.create (... | Autonomous or long-running Managed Agents sessions where a runaway loop could burn unbounded spend |
| Web domain restrictions (allowed_domains / blocked_domains on web_search and web_fetch) | unstable (Sonnet) | Managed Agents: Beta, requires beta header managed-agents-2026-04-01. | In the agent toolset (type agent_toolset_20260401) add a configs entry {"name": "web_search" / "web... | Agent should only research a fixed set of sites (docs, arxiv) -> allowed_domains on web_search/web_fetch |
| Agent configurations (Managed Agents) | unstable (Sonnet) | beta. | client.beta.agents.create(name=..., model=..., system=..., tools=[{"type": "agent_toolset_20260401"... | You launch many sessions with the same model, system prompt, tools and skills and want one reusable resource referenced by ID |
| Agent toolset (Managed Agents built-in tools) | unstable (Sonnet) | beta. | In agent tools: {"type": "agent_toolset_20260401"} (all 8 tools on by default). | You need an agent that runs shell commands and edits files in a sandbox (coding assistant) |
| Cloud sandboxes (Managed Agents cloud environments, type: cloud) | unstable (Sonnet) | beta. | client.beta.environments.create(name=..., config={"type": "cloud", "networking": {...}}) or `ant ap... | Agent must pip/npm/apt-install dependencies before it starts (config.packages) |
| Console agent builder (Managed Agents) | unstable (Sonnet) | beta on Claude API and Claude Platform on AWS. | Open https://platform.claude.com/workspaces/default/agent-quickstart/ in the Console. | You want to prototype an agent's system prompt, tool selection and MCP servers interactively before writing code |
| GitHub access (Managed Agents) | unstable (Sonnet) | beta; | Session `resources=[{"type":"github_repository","url":"https://github.com/<owner>/<repo>","authoriz... | An agent must clone, read, edit and push code from a GitHub repo inside a Managed Agents sandbox |
| Memory stores (Managed Agents) | unstable (Sonnet) | beta. | Create a store (client.beta.memory_stores.create(name=..., description=...)), then attach it at ses... | Agent sessions start from scratch and lose user preferences, project conventions or prior mistakes between runs |
| Permission policies (Managed Agents) | unstable (Sonnet) | beta; | Set permission_policy: {"type": "always_allow" / "always_ask" / "auto"} in tools[].default_config (... | Agent runs bash/file tools and you need a human to approve risky commands (always_ask on bash) |
| Self-hosted Claude Managed Agents | unstable (Sonnet) | Access-gated; | Request access via your Anthropic account team, download the release, run `cma-server` (setup gener... | You must store agents, sessions and session history on your own infrastructure |
| Self-hosted sandboxes (Managed Agents) | unstable (Sonnet) | Beta. | Create an environment with `config={"type": "self_hosted"}` (Python: `client.beta.environments.crea... | Compliance or data-residency rules require agent tool execution, files and network egress to stay in your infrastructure |
| Self-hosted workers (Managed Agents self-hosted sandboxes) | unstable (Sonnet) | beta. | Run `ant beta:worker poll --workdir /workspace` (CLI), or the SDK `EnvironmentWorker(client, enviro... | You want Managed Agents tool calls to execute on your own infrastructure instead of Anthropic's |
| Session viewer (Console) and session usage tracking | unstable (Sonnet) | beta; | Always on for Managed Agents (Availability: Always on). | You need to see why a managed agent did something unexpected (transcript, tool calls and results, failures) |
| Vaults (and credentials) | unstable (Sonnet) | beta (Managed Agents). | client.beta.vaults.create(display_name=...), then client.beta.vaults.credentials.create(vault_id=..... | Multi-tenant product where each end user's agent session must act with that user's own Slack/Linear/Notion/etc. credentials |

## managed agents orchestration

File: `references/managed-agents-orchestration.md`

| Feature | Tier | Status | Enable | Use when |
| --- | --- | --- | --- | --- |
| Dreams (Managed Agents memory curation) | unstable (Sonnet) | research preview (Claude API only; | client.beta.dreams.create(inputs=[{"type":"memory_store","memory_store_id":...},{"type":"sessions",... | Agent memory store has accumulated duplicates, contradictions or stale entries after many sessions |
| Event deltas | unstable (Sonnet) | beta. | Add the event_deltas[] query param to the stream request, repeated once per event type (values: age... | Chat UI over a Managed Agents session where users wait for buffered agent.message events with no visible progress |
| Multiagent orchestration (Managed Agents) | unstable (Sonnet) | beta. | Agent definition: `multiagent={"type": "multiagent_20261001"}`. | Work with many independent pieces (audits, migrations, reviewing hundreds of documents, cross-checking many sources) that should run in para |
| Dynamic workflows (Managed Agents workflow runs) | unstable (Sonnet) | beta. | Set the `workflows` setting in the agent's `multiagent` block (optional `predefined_agents` list in... | Task too large for one conversation, e.g. review/classify hundreds of documents (example: 300 contracts for a change-of-control clause) |
| Session threads (Managed Agents) | unstable (Sonnet) | beta; | Send header managed-agents-2026-04-01; | Multiagent session where you need to see what one subagent is doing or reasoning |
| Outcomes (Managed Agents) | unstable (Sonnet) | beta. | Send a user.define_outcome event to a session (client.beta.sessions.events.send) with description, ... | You want an agent to keep iterating on a deliverable (xlsx model, report, code artifact) until it meets a checkable quality bar. |
| Scheduled deployments | unstable (Sonnet) | beta; | client.beta.deployments.create(name=, agent=agent.id, environment_id=, initial_events=[user.message... | Agent work needs to run on a recurring cadence (weekly compliance scan, nightly report) without a client kicking it off |
| Webhooks (Managed Agents) | unstable (Sonnet) | beta. | Register an endpoint in Claude Console (platform.claude.com/settings/workspaces/default/webhooks): ... | You poll GET /v1/sessions to detect idle, finished or terminated sessions |
