# managed agents core: Claude API features

Last checked against the live Claude docs pages on 2026-12-06: page paths, model lists, beta header names, platform statuses and the deprecation and fast-mode facts. Each card was first checked against its docs page by three Haiku verifiers, and fields they disagreed on were decided by Sonnet. Unstable features (beta, preview, Managed Agents) were read by Sonnet.

## Feature index

| Feature | Status | Enable | Use when |
| --- | --- | --- | --- |
| Session budgets | beta. | Pass budget={"type":"limit","max_list_cost":{"amount":"125","currency":"USD"}} to sessions.create (... | Autonomous or long-running Managed Agents sessions where a runaway loop could burn unbounded spend |
| Web domain restrictions (allowed_domains / blocked_domains on web_search and web_fetch) | Managed Agents: Beta, requires beta header managed-agents-2026-04-01. | In the agent toolset (type agent_toolset_20260401) add a configs entry {"name": "web_search" / "web... | Agent should only research a fixed set of sites (docs, arxiv) -> allowed_domains on web_search/web_fetch |
| Agent configurations (Managed Agents) | beta. | client.beta.agents.create(name=..., model=..., system=..., tools=[{"type": "agent_toolset_20260401"... | You launch many sessions with the same model, system prompt, tools and skills and want one reusable resource referenced by ID |
| Agent toolset (Managed Agents built-in tools) | beta. | In agent tools: {"type": "agent_toolset_20260401"} (all 8 tools on by default). | You need an agent that runs shell commands and edits files in a sandbox (coding assistant) |
| Cloud sandboxes (Managed Agents cloud environments, type: cloud) | beta. | client.beta.environments.create(name=..., config={"type": "cloud", "networking": {...}}) or `ant ap... | Agent must pip/npm/apt-install dependencies before it starts (config.packages) |
| Console agent builder (Managed Agents) | beta on Claude API and Claude Platform on AWS. | Open https://platform.claude.com/workspaces/default/agent-quickstart/ in the Console. | You want to prototype an agent's system prompt, tool selection and MCP servers interactively before writing code |
| GitHub access (Managed Agents) | beta; | Session `resources=[{"type":"github_repository","url":"https://github.com/<owner>/<repo>","authoriz... | An agent must clone, read, edit and push code from a GitHub repo inside a Managed Agents sandbox |
| Memory stores (Managed Agents) | beta. | Create a store (client.beta.memory_stores.create(name=..., description=...)), then attach it at ses... | Agent sessions start from scratch and lose user preferences, project conventions or prior mistakes between runs |
| Permission policies (Managed Agents) | beta; | Set permission_policy: {"type": "always_allow" / "always_ask" / "auto"} in tools[].default_config (... | Agent runs bash/file tools and you need a human to approve risky commands (always_ask on bash) |
| Self-hosted Claude Managed Agents | Access-gated; | Request access via your Anthropic account team, download the release, run `cma-server` (setup gener... | You must store agents, sessions and session history on your own infrastructure |
| Self-hosted sandboxes (Managed Agents) | Beta. | Create an environment with `config={"type": "self_hosted"}` (Python: `client.beta.environments.crea... | Compliance or data-residency rules require agent tool execution, files and network egress to stay in your infrastructure |
| Self-hosted workers (Managed Agents self-hosted sandboxes) | beta. | Run `ant beta:worker poll --workdir /workspace` (CLI), or the SDK `EnvironmentWorker(client, enviro... | You want Managed Agents tool calls to execute on your own infrastructure instead of Anthropic's |
| Session viewer (Console) and session usage tracking | beta; | Always on for Managed Agents (Availability: Always on). | You need to see why a managed agent did something unexpected (transcript, tool calls and results, failures) |
| Inspector tabs | part of Session viewer (Console) and session usage tracking | see Session viewer (Console) and session usage tracking | Five tabs in the viewer: Session, Events, Tools, Resources, Threads. |
| Per-thread usage | part of Session viewer (Console) and session usage tracking | see Session viewer (Console) and session usage tracking | Each session thread's `usage` has its own `list_cost` and `active_seconds`. |
| session.usage event | part of Session viewer (Console) and session usage tracking | see Session viewer (Console) and session usage tracking | Stream/history event carrying the cumulative usage snapshot (plus `budget` if set), emitted on idle transitions and budget pauses. |
| Organization-wide usage | part of Session viewer (Console) and session usage tracking | see Session viewer (Console) and session usage tracking | Usage and Cost pages and the Usage and Cost Analytics API, grouped by `agent_id` or `session_id`. |
| Vaults (and credentials) | beta (Managed Agents). | client.beta.vaults.create(display_name=...), then client.beta.vaults.credentials.create(vault_id=..... | Multi-tenant product where each end user's agent session must act with that user's own Slack/Linear/Notion/etc. credentials |

## Session budgets

Docs page: managed-agents/budgets (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta. Required beta header: managed-agents-2026-04-01. Beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed); no platform differences stated. Not available on the Messages API (use task budgets). No dates stated in docs.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock/Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents). HIPAA: not eligible.

### What it does

A hard US-dollar cap (in cents, as a string) set when creating a Managed Agents session. The platform prices the session at public list rates and pauses it (idle, stop_reason budget_reached) once the cap is reached.

### Enable

Pass budget={"type":"limit","max_list_cost":{"amount":"125","currency":"USD"}} to sessions.create (CLI: --budget '{type: limit, max_list_cost: {amount: "125", currency: USD}}'); also accepted on deployment create/update.

### Models

Beta on every model; page lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. A budgeted create returns 400 (no list price available for the model) only if the session's agent, any agent in predefined_agents (subagents or workflows), or the advisor in the multiagent config uses a model with no public list price. If a budgeted session's usage later comes to include such a model, it can pause with budget_reached and budget changes are rejected until the budget is removed.

### Cost impact

No surcharge; it is a spend limiter. List cost = model tokens at list price + web searches at $10 per 1,000 + session running time at $0.08 per hour. Measured at list price, not your contracted price, so billed spend may be lower than the cap.

### Limits

- amount: whole number of US cents as a string, no leading zeros, greater than zero ('125' = $1.25, '50' = 50 cents)
- currency: USD only
- Overshoot: at most one model request per thread past the cap (example: cap '50' can pause at list_cost '53')
- Reported list_cost is rounded to whole cents (up to 0.5 cent off the exact value enforced)
- Update value must be strictly greater than consumed list cost

### Cannot combine with

- Messages API: not available (use task budgets, which are advisory and token-denominated)
- Adding a budget to an existing session without one, or re-adding after removal: 400
- Decimal amount like '25.00', zero/negative amount, or non-USD currency: 400
- user.message or other work-starting event while at/over budget: 400 (only user.tool_confirmation, user.tool_result, user.custom_tool_result, user.interrupt accepted)
- Updating budget to a value at or below consumed list cost: 400 'budget.max_list_cost must be greater than the session's consumed list cost'
- Budgeted create with agent, predefined_agents (subagents/workflows) or advisor on a model with no public list price: 400 (no list price available for the model)
- ZDR and HIPAA: not eligible

### Gotchas

- Budget can only be attached at session creation; cannot be added later
- Removing the budget (budget=None / null) is one-way: it cannot be re-added to that session; change it instead to keep a cap
- Enforcement is between model requests, so the final list_cost lands at or a fraction past the cap; tool calls in the last response still run and their web searches and running time count
- A session at budget goes idle with stop_reason budget_reached, not terminated; history and sandbox are preserved
- When raising the cap, base the new value on usage.list_cost (not the old max_list_cost) and set it a cent or more above that figure; rounding can make reported cost sit below the exact consumed cost
- A user.interrupt sent while paused at budget is accepted but does nothing and is not listed; it can pause open workflow runs, and a run paused by an interrupt does not resume on budget change: send a user.message asking the agent to continue
- Deployment budget is copied onto each session it starts, so it caps each run, not cumulative deployment spend; changing it affects only later sessions; deployment budget can be cleared and set again
- Multiagent sessions share one budget across all threads (no per-thread caps); advisor consultations count at the advisor model's rates
- Session-level stop_reason is the signal; a thread can report end_turn while the session reports budget_reached
- Pending requires_action outranks the cap at session level; answering it is allowed
- If a budgeted session later uses a model with no list price, it can pause with budget_reached and budget changes are rejected: remove the budget to resume
- web_fetch_requests reads 0 (not metered); web_search_requests are priced per request
- Per-thread usage excludes running-time cost, so thread figures do not sum to session list_cost; session figure is what is enforced

### Use when

- Autonomous or long-running Managed Agents sessions where a runaway loop could burn unbounded spend
- Scheduled deployments that start sessions unattended and each run needs a cost ceiling
- Multiagent/advisor sessions where total spend across threads must be bounded
- You need a platform-enforced hard dollar stop rather than the model self-regulating
- You see a session go idle with stop_reason budget_reached or session.status_idle after a session.usage event
- A user.message gets a 400 naming settle events on a session that stopped

### Not when

- Messages API loops: use task budgets (advisory, token-denominated) instead
- You need an exact stopping point or per-thread caps: budgets overshoot by up to one request per thread and are shared across threads
- ZDR or HIPAA workloads: Managed Agents (including budgets) are not eligible

### Example

```python
import anthropic
client = anthropic.Anthropic()

session = client.beta.sessions.create(
    agent=agent.id,
    environment_id=environment.id,
    budget={
        "type": "limit",
        "max_list_cost": {"amount": "125", "currency": "USD"},
    },
)
print(session.id, session.budget.max_list_cost.amount)  # sesn_01... 125

# Change cap (must exceed usage.list_cost); budget=None removes it permanently
updated_session = client.beta.sessions.update(
    session.id,
    budget={"type": "limit", "max_list_cost": {"amount": "500", "currency": "USD"}},
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/budgets (lines L1-34 (frontmatter: status, header, models, ZDR); L36-70 (set budget, amount format); L72-85 (list cost pricing); L87-120 (budget reached, settle events, interrupt); L122-165 (change/remove budget); L167-175 (monitor spend); L177-183 (multiagent); L185-200 (deployments); L202-212 (unpriced models); L214-224 (error table); L226-267 (availability, ZDR/HIPAA))


## Web domain restrictions (allowed_domains / blocked_domains on web_search and web_fetch)

Docs page: managed-agents/tools-web-restrictions (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Managed Agents: Beta, requires beta header managed-agents-2026-04-01. Messages API: Available (same fields set directly on the web_search / web_fetch tool). Frontmatter platforms: stable on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed) and Microsoft Foundry.

Claude API: stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Managed Agents table: Beta on "All supported platforms". Bedrock, ZDR/HIPAA: not stated in docs.

### What it does

Per-tool allow or block lists of domains control which sites an agent's web_search and web_fetch tools can reach. Also supports max_content_tokens (web_fetch) and user_location (web_search) settings on the same toolset entries.

### Enable

In the agent toolset (type agent_toolset_20260401) add a configs entry {"name": "web_search" | "web_fetch", "allowed_domains": [...]} OR {"blocked_domains": [...]}; the page lists beta header value managed-agents-2026-04-01 as required (the header name itself is not stated in the docs; the SDK example uses client.beta.agents.create). Console: Built-in tools card; max_content_tokens/user_location in Raw view.

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Availability table for Managed Agents says "All models".

### Cost impact

Not stated in docs (no per-use charge or discount mentioned). max_content_tokens caps fetched page content included in context, which limits input tokens.

### Limits

- Each list: 1 to 64 domains (Managed Agents; Messages API has no 64 cap)
- Each domain: 1 to 255 characters
- max_content_tokens: positive integer (example 50000), web_fetch only
- Max one of allowed_domains / blocked_domains per entry
- Path in web_search domain cannot contain spaces, ?, #, or $ , | ^ !

### Cannot combine with

- Setting both allowed_domains and blocked_domains on one entry: 400 invalid_request_error 'Only one of allowed_domains or blocked_domains may be set.'
- Empty list: 400 'allowed_domains: Empty list of domains is ambiguous. Provide at least one domain or null.' (omit field or send null for no restriction)
- Format violations (scheme, port, wildcard *.example.com, IP address, bare TLD like com/co.uk, single-label name, non-ASCII IDN, credentials, whitespace, localhost and .localhost/.local/.internal/.localdomain/.invalid hosts): 400, message like 'allowed_domains.0: IP addresses are not supported; provide a plain hostname like "example.com"'
- Duplicate domain in a list rejected (www.example.com and example.com count as different)
- Path on a web_fetch domain (e.g. example.com/*) not accepted; web_search may carry a path suffix
- Domain in allowed_domains that Anthropic's crawler is not allowed to access: rejected
- user_location.country unsupported: 400 'user_location.country: not a country the search provider supports'; invalid IANA user_location.timezone rejected
- Limited-networking cloud environment: session create/update returns 400 if an enabled web tool's allowed_domains entry is not within the environment's allowed_hosts
- max_uses, citations, cache_control are not available on the Managed Agents toolset

### Gotchas

- A listed domain matches the host and all subdomains: example.com covers docs.example.com, but docs.example.com does not cover example.com; www.example.com does not cover example.com (list the bare domain).
- Blocked web_fetch does not throw: returns agent.tool_result with is_error: true and error code url_not_allowed; web_search silently omits disallowed results.
- environment allowed_hosts matches one exact host unless it starts with *.; tool entry docs.example.com is NOT within allowed_hosts ["example.com"] but is within ["docs.example.com"] or ["*.example.com"].
- Limited-networking environment allowed_hosts also applies to web tools (they run on Anthropic servers, not the sandbox); unrestricted networking and self-hosted environments do not limit them.
- Org settings on Console Capabilities page also apply: disabled web search/fetch returns an error result and the session continues; org domain lists and redirect targets must also pass for web_fetch; web_search returns only results allowed by both org and per-tool lists.
- Config accepted at create can fail later: on first tool init an invalid setting emits session.error and session returns to idle without retry; fix by updating session tools, update the agent too, then send a new user.message.
- Multiagent: allowed_domains intersect across the agent, its callers and the session agent; blocked_domains add up; max_content_tokens/user_location are not combined (own value, else caller's, else session agent's current config). If intersection is empty the tool stays available but every call fails with url_not_allowed containing 'no domain is permitted'.
- {"type":"self"} subagent entry follows the session agent's current settings; mid-session list updates (on idle session) do not change a listed predefined agent's own lists.
- Outcome grader in outcome-driven sessions runs without web_search and web_fetch regardless of settings.
- Prefer plain hostnames for web_search too: search provider matches path suffixes as URL patterns, not strict host rules.
- Differences from Messages API: 64 cap, no path on web_fetch domains, ASCII only (use xn-- Punycode).

### Use when

- Agent should only research a fixed set of sites (docs, arxiv) -> allowed_domains on web_search/web_fetch
- Need to keep an agent away from ad, competitor, or untrusted hosts -> blocked_domains
- Prompt-injection or data-exfiltration concern from arbitrary fetched pages
- Seeing web_fetch results with is_error true and url_not_allowed
- Need localized search results -> user_location on web_search
- Large fetched pages bloating context -> max_content_tokens on web_fetch
- Compliance requires different restrictions for search vs fetch (each tool has its own list)

### Not when

- You need to restrict the sandbox's own outbound network access (curl, pip, etc.): use environment networking `limited` with allowed_hosts instead
- You want to control when tools run or require approval: use permission policies
- You need max_uses/citations/cache_control limits: not available on the Managed Agents toolset (Messages API server tools have them)

### Example

```python
client = Anthropic()

agent = client.beta.agents.create(
    name="Research Agent",
    model="claude-opus-5-5",
    tools=[
        {
            "type": "agent_toolset_20260401",
            "configs": [
                {
                    "name": "web_search",
                    "allowed_domains": ["docs.example.com", "arxiv.org"],
                    "user_location": {
                        "type": "approximate",
                        "country": "US",
                        "timezone": "America/Los_Angeles",
                    },
                },
                {
                    "name": "web_fetch",
                    "blocked_domains": ["ads.example.com"],
                    "max_content_tokens": 50_000,
                },
            ],
        }
    ],
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/tools-web-restrictions (lines 1-314 (frontmatter 1-37; overview and org settings 38-60; example 61-140; allowed_hosts rule 142-146; settings table 148-160; domain rules 162-220; validation errors 222-262; multiagent 264-296; mid-session and Messages API differences 298-312; availability 314+))


## Agent configurations (Managed Agents)

Docs page: managed-agents/agent-setup (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 3 field(s) adjudicated by Sonnet)

### Status and availability

beta. Header managed-agents-2026-04-01 required. Beta on Claude API, Amazon Bedrock, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); no platform differences stated. Managed Agents on Amazon Bedrock is operated and billed by AWS (page: managed-agents/amazon-bedrock).

Claude API: beta. Amazon Bedrock: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Vertex, Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents). HIPAA: not eligible. Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

An agent is a reusable, versioned configuration bundling model, system prompt, tools, MCP servers and skills, created once and referenced by ID when starting sessions. Updates create new versions; archiving makes the agent read-only.

### Enable

client.beta.agents.create(name=..., model=..., system=..., tools=[{"type": "agent_toolset_20260401"}]) (endpoint /v1/agents; HTTP method not stated in docs) with beta header managed-agents-2026-04-01; or `ant apply file.md`. Then reference the agent ID when starting a session.

### Models

claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Page says "Claude 4.5 and later models are supported" and "beta on every model".

### Cost impact

Not stated in docs for the agent resource itself. Sessions are stateful; transcripts persist until you delete them. inference_geo pricing is covered on the Data residency page (not stated here).

### Limits

- version on update must be >= 1 when supplied
- No numeric size/count limits stated in docs
- Fast mode on claude-opus-4-8 is deprecated

### Cannot combine with

- Update with version that does not match the current version: 409 (even if fields already match); reread and retry
- Updating an archived agent: rejected by the API
- Too many concurrent writes to one agent: 429
- inference_geo set on a model that does not support it: 400
- inference_geo pin not in workspace allowed_inference_geos: cannot set it, cannot create new sessions from the agent, and running sessions refuse further turns
- In multiagent, the agent and every agent in subagents/workflows predefined_agents must all pin the same inference_geo, or all be unpinned

### Gotchas

- Supplying model replaces the whole model object: omitted speed and inference_geo are dropped, and supplying model without inference_geo clears the pin. Exception: effort. If the model id is unchanged, omitting effort leaves the stored effort unchanged; if the id changes, an omitted effort resets to the new model's default
- A session-level model override replaces the agent's model object in full, so the agent's effort is not carried over; set effort inside the override's model object
- Array fields (tools, mcp_servers, skills) are fully replaced on update, not merged; null or [] clears
- Omit version for unconditional update: concurrent updates to the same field/metadata key are last-write-wins with no error
- metadata merges per key; delete a key by setting it to null
- No-op updates create no new version
- Other agents' predefined_agents lists are not updated: they stay pinned to the version set when the listing agent was created/updated; a reference without version binds to latest at that moment and does not follow later versions; update the listing agent to adopt the new version
- multiagent update with both stored and update type multiagent_20261001 merges; with coordinator type replaces whole block; omitted settings then take defaults; set workflows to null to turn dynamic workflows on (default on for multiagent_20261001)
- ant apply sends null for omitted description/metadata keys but nothing for omitted settings inside multiagent
- Commit claude-lock.json so the next ant apply updates the agent instead of creating a second one
- Archive cannot be undone; existing sessions keep running, new sessions cannot reference it
- Create response fills defaults, e.g. effort {"type":"medium"}, speed "standard"; toolset default permission_policy is always_allow
- System prompt is for persona; describe the work in user messages instead
- Setting effort via model object: {"id":..., "effort":"high"}; levels low, medium, high, xhigh, max

### Use when

- You launch many sessions with the same model, system prompt, tools and skills and want one reusable resource referenced by ID
- You need version history/audit of agent config changes (list versions)
- Config is checked into git and synced declaratively (ant apply + claude-lock.json, CI sync loop)
- You must pin inference geo (us or global) for an agent
- You want to override model/system/tools/mcp_servers/skills for a single session without changing the agent
- You need to retire an agent so no new sessions use it (archive)

### Not when

- Zero data retention or HIPAA is required: not eligible (self-hosted Managed Agents is the ZDR exception)
- You want a one-off stateless call with no persisted config: use the plain Messages API (not stated in docs as the alternative)
- One-time per-session tweaks: use session override instead of updating the agent

### Example

```python
import anthropic
client = anthropic.Anthropic()

agent = client.beta.agents.create(
    name="Coding Assistant",
    model="claude-opus-5-5",
    system="You are a helpful coding agent.",
    tools=[
        {"type": "agent_toolset_20260401"},
    ],
)

updated_agent = client.beta.agents.update(
    agent.id,
    version=agent.version,
    system="You are a helpful coding agent. Always write tests.",
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/agent-setup (lines 1-37 (frontmatter), 42-60 (fields), 62-140 (create, effort, geo), 142-262 (update, semantics), 264-312 (lifecycle), 355-419 (availability, headers, data handling))


## Agent toolset (Managed Agents built-in tools)

Docs page: managed-agents/tools (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta. Required beta header: managed-agents-2026-04-01. Claude API, Amazon Bedrock and Claude Platform on AWS are beta (page lists no other platforms). On Amazon Bedrock the web fetch and web search tools are not available.

Claude API: beta. Amazon Bedrock: beta (no web fetch or web search tools). Claude Platform on AWS: beta. Vertex/Google Cloud, Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents; sessions are stateful, transcripts persist until you delete them). HIPAA: not eligible (all Managed Agents sub-features). Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

Built-in tools the agent runs autonomously in its sandbox: bash, read, write, edit, glob, grep, web_fetch, web_search. Enable with one toolset entry in the agent config; per-tool configs disable or override tools. Custom client-run tools are also supported on the same page.

### Enable

In agent tools: {"type": "agent_toolset_20260401"} (all 8 tools on by default). Python: client.beta.agents.create(..., tools=[...]). CLI: ant apply agent.md.

### Models

claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Page says "beta on every model".

### Cost impact

not stated in docs

### Limits

- Tool output over 100,000 characters (about 25,000 tokens) is auto-written to a file in the sandbox; model gets a truncated preview plus file path and can read the rest
- Custom tool description guidance: 3-4 sentences or more per tool

### Cannot combine with

- New custom tool names cannot start with mcp__ or ant__, or match a built-in tool name (bash, read, write, edit, glob, grep, web_fetch, web_search): 400 error
- Existing custom tool named ant__*: agent update accepted only if the update sends tools without that name; a new session is refused with 400 if such a tool is on its agent (after overrides), or in predefined_agents of subagents or workflows. Existing sessions unaffected
- MCP server tools: use the MCP connector instead of custom tools

### Gotchas

- All 8 tools are ON by default once the toolset is included, including web_fetch and web_search; disable explicitly if not wanted
- To allowlist, set default_config.enabled=false then enable each tool in configs; per-tool configs override default_config
- Each configs entry is identified by name (bash, read, write, edit, glob, grep, web_fetch, web_search); type is optional (server infers from name)
- Custom tools are not run by Claude: it emits a request, your code runs it and returns the result to the session
- Each configs entry can set permission_policy, which controls whether the tool's calls run without confirmation, require confirmation, or go to the server, which evaluates each call; policy type names are on the permission-policies page
- Domain lists, fetched-content cap and search location for web tools live on the tools-web-restrictions page
- Sessions are stateful; transcripts persist until deleted (no ZDR)
- SDK field naming differs: csharp/go use Configs/Name/Type/PermissionPolicy; java/php use permissionPolicy; Go/Java/C#/PHP build entries from typed per-tool members

### Use when

- You need an agent that runs shell commands and edits files in a sandbox (coding assistant)
- You need an agent that can search and fetch web content on its own
- You want to restrict an agent to a subset of tools (e.g. only bash, read, write)
- Large tool outputs are overflowing context (auto file spill-over applies)
- You need your own application to execute operations (use type: custom with input_schema)

### Not when

- You need tools from an MCP server: use the MCP connector, not custom tools
- You need to restrict web domains or cap fetched content: that is configured per tools-web-restrictions, not just on/off
- You need ZDR or HIPAA: not eligible

### Example

```python
import anthropic
client = anthropic.Anthropic()

agent = client.beta.agents.create(
    name="Coding Assistant",
    model="claude-opus-5-5",
    tools=[
        {
            "type": "agent_toolset_20260401",
            "configs": [
                {"name": "web_fetch", "enabled": False},
            ],
        },
    ],
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/tools (lines tools.md 1-37 (frontmatter), 39-62 (tools table, 100k spill), 64-170 (configuring, default_config), 172-250 (custom tools, name rules), 252-285 (availability, beta header, ZDR/HIPAA))


## Cloud sandboxes (Managed Agents cloud environments, type: cloud)

Docs page: managed-agents/environments (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Required beta header: managed-agents-2026-04-01. Beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed); no platform differences stated.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock/Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents; transcripts persist until deleted). HIPAA: not eligible (all Managed Agents sub-features).

### What it does

An environment defines the sandbox config (packages, networking) for a Managed Agents session. Each session gets its own isolated fresh Linux container, even when sessions share one environment ID.

### Enable

client.beta.environments.create(name=..., config={"type": "cloud", "networking": {...}}) or `ant apply environment.yaml`; then pass environment_id=environment.id to client.beta.sessions.create (CLI: ant beta:sessions create --agent "$AGENT_ID" --environment-id "$ENVIRONMENT_ID"). Endpoint /v1/environments.

### Models

Beta on every model ("All models"). Frontmatter lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101.

### Cost impact

Not stated in docs (no pricing figures on this page).

### Limits

- Package managers run in alphabetical order: apt, cargo, gem, go, npm, pip
- allowed_hosts entries: bare hostnames or wildcards only (no scheme, port or path)
- Blocked limited-networking request on port 80/443 returns 403 naming the blocked host

### Cannot combine with

- packages set with limited networking but allow_package_managers not true: API rejects with 400 (even if allowed_hosts lists the registry hosts)
- Agent declares an MCP server (or a delegate agent does) whose host is not in allowed_hosts while allow_mcp_servers is false: session creation fails with 400
- limited with allowed_hosts not matching: web_fetch returns an error result; web_search omits results from non-matching hosts
- Self-hosted sandboxes are a different type; this page covers only type: cloud

### Gotchas

- Omitting networking in an API create request gives unrestricted (Console form defaults to Limited)
- limited with no other fields allows no hosts; attached files, memory stores and GitHub repos stay available
- allowed_hosts also governs web_search and web_fetch (run on Anthropic servers); a host added there is also open to the sandbox; empty list means no web_fetch/web_search results
- allow_package_managers and allow_mcp_servers add no hosts for web_search/web_fetch
- Bare host example.com does not match www.example.com; *.example.com matches subdomains but not example.com itself
- Network access is per host not per operation: git push and package publishing work on allowed hosts (exfiltration risk via prompt injection); mitigate with bash permission policy always_ask or auto
- unrestricted still has a safety blocklist only (not an allowlist); default permission policy is always_allow so bash runs unapproved
- Environments are NOT versioned; keep your own change record
- Environments persist until archived or deleted; archive makes it read-only with no new sessions
- Sessions do not share filesystem state; one environment, separate sandbox per session
- Package manager host list is maintained by Anthropic and can change
- Field names differ by SDK (java/php camelCase, csharp/go PascalCase, e.g. allowedHosts / AllowedHosts)
- ant apply records the ID in claude-lock.json; commit it so the next apply updates instead of re-creating

### Use when

- Agent must pip/npm/apt-install dependencies before it starts (config.packages)
- You need to restrict an agent's outbound network to specific hosts (limited + allowed_hosts)
- Many sessions should share one reusable sandbox configuration by environment_id
- Session creation fails with 400 about an MCP server host not in allowed_hosts
- Sandbox request gets 403 naming a blocked host
- API rejects environment create with 400 because packages are set without allow_package_managers

### Not when

- You need to run sandboxes on your own infrastructure: use Self-hosted sandboxes (type differs; see choosing-an-environment page)
- You need ZDR or HIPAA eligibility: cloud environments are not eligible
- Only restricting web_search/web_fetch per tool: use allowed_domains/blocked_domains on the agent toolset entry (tools-web-restrictions page)

### Example

```python
import anthropic
client = anthropic.Anthropic()

environment = client.beta.environments.create(
    name="api-access",
    config={
        "type": "cloud",
        "networking": {
            "type": "limited",
            "allowed_hosts": ["api.example.com"],
            "allow_mcp_servers": True,
            "allow_package_managers": True,
        },
    },
)
session = client.beta.sessions.create(
    agent=agent.id,
    environment_id=environment.id,
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/environments (lines L1-36 frontmatter; L38-100 create/use; L102-150 packages; L152-215 networking; L216-260 package hosts and unrestricted risks; L262-300 lifecycle/manage; L330-370 availability)


## Console agent builder (Managed Agents)

Docs page: managed-agents/onboarding (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta on Claude API and Claude Platform on AWS. Required beta header: managed-agents-2026-04-01. No dates given. Not stated in docs whether the Console UI itself needs the header; the header applies to the API endpoints.

Claude API: beta. Claude Platform on AWS: beta. Bedrock, Vertex/Google Cloud, Foundry: not listed (not stated in docs). ZDR: not eligible, except self-hosted Managed Agents; sessions are stateful and transcripts persist until you delete them. HIPAA: not eligible (applies to all Managed Agents sub-features).

### What it does

A visual interface in the Claude Console for creating, configuring and testing Managed Agents (model, system prompt, MCP servers, tools, skills) with an inline session runner. It shows the equivalent API request so you can copy the agent and environment IDs into code.

### Enable

Open https://platform.claude.com/workspaces/default/agent-quickstart/ in the Console. In code, reference the agent ID and environment ID: client.beta.sessions.create(agent=..., environment_id=..., title=...) or CLI `ant beta:sessions create --agent ... --environment-id ...`

### Models

"Beta on every model." Supported list: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101

### Cost impact

Not stated in docs.

### Limits

- Not stated in docs.

### Cannot combine with

- Not stated in docs.

### Gotchas

- Sessions are stateful resources; transcripts persist until you delete them (not ZDR or HIPAA eligible).
- To move from Console to code, copy the agent ID and environment ID from Console and reference them when creating sessions (e.g. agent=..., environment_id=...). The page does not say whether both are required or that this applies only to production code.
- As you configure, Console shows the equivalent API request so you can copy it into your code once you're satisfied.
- Applicable endpoints: /v1/agents, /v1/sessions, /v1/environments; the beta header managed-agents-2026-04-01 is required for API use.

### Use when

- You want to prototype an agent's system prompt, tool selection and MCP servers interactively before writing code
- You need to quickly check agent behavior by sending messages and watching the event stream in a test session
- You want a ready-made API request for an agent definition to copy into your codebase
- You need to attach Anthropic or custom skills from your organization's library to an agent
- You want to add remote MCP servers by URL and authenticate the agent to act on your behalf

### Not when

- You need ZDR or HIPAA eligibility: Managed Agents are not eligible (except self-hosted Managed Agents for ZDR)
- You want to create agents programmatically or in CI: use the /v1/agents API instead of the Console UI

### Example

```python
import anthropic
client = anthropic.Anthropic()

session = client.beta.sessions.create(
    agent="agent_01J8XkN5uT3vHpLqRfWdY2",
    environment_id="env_01K2mPsT7hNwR4jXuLvCqD8",
    title="My first session",
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/onboarding (lines 1-37 (frontmatter); 39-80 (build, test, from Console to code); 82-117 (availability, beta header, data handling, endpoints))


## GitHub access (Managed Agents)

Docs page: managed-agents/github (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta; header `managed-agents-2026-04-01`. Beta on Claude API, Claude Platform on AWS, and Claude Models on Google Cloud (Anthropic managed); no platform differences stated.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock, Foundry: not stated in docs. ZDR: not eligible, except self-hosted Managed Agents (transcripts persist until deleted). HIPAA: not eligible.

### What it does

Mounts a GitHub repository into the session sandbox via a `github_repository` session resource and lets the agent open PRs through the GitHub MCP server. Repositories are cached so later sessions using the same repo start faster.

### Enable

Session `resources=[{"type":"github_repository","url":"https://github.com/<owner>/<repo>","authorization_token":"..."}]`; plus agent `mcp_servers=[{"type":"url","name":"github","url":"https://api.githubcopilot.com/mcp/"}]` and tool `{"type":"mcp_toolset","mcp_server_name":"github"}` for PRs.

### Models

Beta on every model; listed: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101.

### Cost impact

Not stated in docs.

### Limits

- `url` must be `https://github.com/<owner>/<repo>` with no `.git` suffix
- `mount_path` is under `/workspace`; default `/workspace/<repo-name>`
- Repos attached for the lifetime of the session; changing mounted repos requires a new session
- Skills discovered once per session from root `.claude/skills` at the checked-out state at session start

### Cannot combine with

- Environment networking `limited`: session creation fails with 400 if the agent declares an MCP server whose host is not in `allowed_hosts`; set `allow_mcp_servers` true in environment networking to disable the check
- SSH URLs or `.git`-suffixed/other URL forms: rejected with `invalid_request_error`
- Not ZDR or HIPAA eligible

### Gotchas

- Agent definition holds the MCP server URL only, no auth token; the token goes on the session resource
- No `authorization_token`: private repo fails to clone AFTER session creation (no creation error); public repo clones but `git push` fails
- `authorization_token` is not echoed in API responses
- Rotate tokens on a running session via `client.beta.sessions.resources.update(resource_id, session_id=..., authorization_token=...)`; resource `id` (e.g. `sesrsc_01ABC...`) comes from creation or `GET /v1/sessions/{session_id}/resources`
- Default checkout is the default branch; override with `checkout` `{"type":"branch","name":"main"}` or `{"type":"commit","sha":"..."}`
- Token scopes: `repo` for cloning private repos, creating PRs, and issues (`public_repo` suffices for public issues); docs recommend fine-grained PATs with minimum permissions
- Docs sample disables `web_search` and `web_fetch` in `agent_toolset_20260401` configs (optional)

### Use when

- An agent must clone, read, edit and push code from a GitHub repo inside a Managed Agents sandbox
- Building a code-review or bug-fix agent that opens branches and pull requests
- Agent needs to read or create GitHub issues
- Multiple repos (e.g. frontend and backend) must be mounted in one session
- Repo-stored skills in root `.claude/skills` should load into the session
- A GitHub token expires mid-session and needs rotating without a new session

### Not when

- Need to change which repos are mounted mid-session: not possible; create a new session
- Need ZDR or HIPAA compliance: not eligible
- Just need loose files in the sandbox: use the Adding files feature (managed-agents/files) instead

### Example

```python
import anthropic
client = anthropic.Anthropic()

session = client.beta.sessions.create(
    agent=agent.id,
    environment_id=environment.id,
    resources=[
        {
            "type": "github_repository",
            "url": "https://github.com/org/repo",
            "mount_path": "/workspace/repo",
            "authorization_token": "ghp_your_github_token",
        },
    ],
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/github (lines 1-37 (frontmatter: status, models, platforms); 41-142 (MCP agent, session resource, fields, token scopes); 143-210 (multiple repos, token rotation, PRs); 244-330 (availability, headers, data handling))


## Memory stores (Managed Agents)

Docs page: managed-agents/memory (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Required beta header on memory store calls: `agent-memory-2026-07-22`. Session endpoints (including attaching a store) still use `managed-agents-2026-04-01`. Beta on Claude API, Amazon Bedrock, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); no GA date stated in docs. On Amazon Bedrock memory store requests use `managed-agents-2026-04-01`, not `agent-memory-2026-07-22`, and the agent reaches a store through memory tools the service runs, not a directory mounted in the sandbox.

Claude API: beta. Amazon Bedrock: beta. Claude Platform on AWS: beta, but sessions on self-hosted environments can't attach memory stores. Claude Models on Google Cloud (Anthropic managed): beta, memory stores not supported for sessions on self-hosted environments. Vertex, Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents). HIPAA: not eligible. Self-hosted sandboxes on Claude API: supported (memory_store resources only), via a synced local copy rather than a live mount.

### What it does

Memory stores are workspace-scoped collections of text documents that a Managed Agents session mounts as a directory under /mnt/memory/, so the agent keeps information across sessions using its normal file tools. Each memory is addressable by path, editable via API or Console, and every change creates an immutable memory version.

### Enable

Create a store (client.beta.memory_stores.create(name=..., description=...)), then attach it at session creation: resources=[{"type":"memory_store","memory_store_id":store.id,"access":"read_write","instructions":"..."}]. Agent toolset must be enabled on the agent. Send header agent-memory-2026-07-22 on memory store calls.

### Models

Listed: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Page also says "beta on every model".

### Cost impact

Not stated in docs.

### Limits

- Max 100 kB (~25k tokens) per memory
- Max 10,000 memories per store
- Max 8 memory stores per session
- `instructions` on a store resource: max 4,096 characters
- Memory versions retained 30 days (recent versions of a live memory always kept)
- Self-hosted sync interval: 15 seconds by default, plus a final sync at session end
- list `depth`: omit or 0 = whole subtree, 1 = immediate children; other values return 400

### Cannot combine with

- Sending `managed-agents-2026-04-01` together with `agent-memory-2026-07-22` on a memory store call returns 400.
- Stores can only be attached at session creation; adding or removing on a running session is not supported.
- Self-hosted environments on Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed) can't use memory stores.
- Not ZDR or HIPAA eligible.
- Self-hosted environments accept only `memory_store` resources (no file resources).
- The agent toolset is required for the agent to access memory.

### Gotchas

- `access` defaults to `read_write`: a prompt injection via untrusted input can write malicious content that later sessions trust. Use `read_only` for reference material.
- Beta headers differ: memory store calls need `agent-memory-2026-07-22` only; session calls (attach) still need `managed-agents-2026-04-01`. Replace, don't add.
- Read `mount_path` from the session's memory-store resource; don't construct it (mount is /mnt/memory/<slugified store name>/).
- Writes elsewhere under /mnt/memory/ fail (read-only parent); on self-hosted, bash writes there are never synced.
- Create does not overwrite; use update by memory ID. Use `precondition` {type: content_sha256, content_sha256: ...} on update to avoid clobbering concurrent writes.
- At 10,000 memories, writes to new paths fail (both API create and agent file writes); existing memories remain readable and editable.
- Archiving a store is one-way (no unarchive) and blocks attaching to new sessions.
- No restore endpoint: roll back by retrieving a version and writing its content back. Versions older than 30 days may be deleted, so export if needed.
- A version that is the current head of a live memory can't be redacted; write a new version or delete the memory first.
- `path_prefix` must end with `/` and matches whole path segments.
- Self-hosted: write/edit change only the local copy until the next sync; other sessions see changes only after both workers sync.
- Delete store permanently removes all its memories and versions.

### Use when

- Agent sessions start from scratch and lose user preferences, project conventions or prior mistakes between runs
- You need per-user, per-team or per-project agent memory while sharing one agent config
- You want shared read-only reference material (standards, domain knowledge) across many sessions
- You need an audit trail, point-in-time recovery or PII redaction of what an agent remembered
- You want to seed an agent with reference content before any session runs
- You want humans to review or correct agent memory via API or Console

### Not when

- Store is nearing 10,000 memories or individual notes exceed 100 kB: split into focused stores or run a dreaming session (managed-agents/dreams) to consolidate
- Workload needs ZDR or HIPAA eligibility, or runs on self-hosted environments on AWS/Google Cloud platforms
- Information only matters within a single session: normal context is enough

### Example

```python
import anthropic
client = anthropic.Anthropic()

store = client.beta.memory_stores.create(
    name="User Preferences",
    description="Per-user preferences and project context.",
)
session = client.beta.sessions.create(
    agent=agent.id,
    environment_id=environment.id,
    resources=[
        {
            "type": "memory_store",
            "memory_store_id": store.id,
            "access": "read_write",
            "instructions": "User preferences and project context. Check before starting any task.",
        }
    ],
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/memory (lines 1-45 (frontmatter: status, models, platforms), 46-90 (overview, create, seed, 100 kB and 10,000 limits), 91-165 (attach, access, 8 stores, mount), 166-330 (list, create, update, precondition, delete), 331-400 (versions, redact), 401-516 (manage, archive, best practices, availability, ZDR))


## Permission policies (Managed Agents)

Docs page: managed-agents/permission-policies (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta; required beta header managed-agents-2026-04-01. Beta on Claude API, Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed); no differences stated. Foundry not listed.

Claude API: beta. Amazon Bedrock: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. ZDR: not eligible (except self-hosted Managed Agents; session transcripts persist until deleted). HIPAA: not eligible. Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

Per-toolset or per-tool setting that decides whether server-executed tool calls (agent toolset, MCP toolsets) run automatically (always_allow), pause for your approval (always_ask), or are evaluated by the server on each call (auto). Does not apply to custom tools.

### Enable

Set permission_policy: {"type": "always_allow" | "always_ask" | "auto"} in tools[].default_config (whole toolset) or tools[].configs[] {name, permission_policy} (one tool), on agent_toolset_20260401 or mcp_toolset entries when creating/updating the agent (client.beta.agents.create). Respond to pauses with a user.tool_confirmation event.

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101 ("beta on every model").

### Cost impact

not stated in docs (no extra charge or discount mentioned)

### Limits

- always_ask / unanswered auto-ask: session waits indefinitely for a confirmation (no timeout)
- Several user.tool_confirmation events can be sent in one events request (no count limit stated)

### Cannot combine with

- Custom tools: policies do not apply; app receives agent.custom_tool_use and must send user.custom_tool_result itself
- Sending user.tool_confirmation for an event whose evaluated_permission is not 'ask' (including server-denied auto calls) -> 400 error
- Client cannot override an auto denial

### Gotchas

- Defaults differ: agent toolset = always_allow (everything runs unprompted if default_config omitted); MCP toolsets = always_ask
- auto is not a human checkpoint: calls judged safe run before anyone sees them, effects may be irreversible; use always_ask where a person must review
- auto reads intent only from user.message events, not tool results, fetched pages, MCP responses or inter-thread messages; relaying untrusted end-user text in user.message can get a call allowed
- Running sessions keep the toolset config they were created with; agent updates apply only to sessions created afterward
- mcp_server_name must match a name in mcp_servers
- Policy controls when an enabled tool runs; to remove a tool, disable it instead
- auto denial returns error tool result 'Permission to use {tool_name} has been denied.' with is_error: true; session keeps running
- Inspect evaluated_permission (allow/ask/deny) and evaluation.type on agent.tool_use / agent.mcp_tool_use; evaluation absent for tools not enabled in session (denied) and old events; tolerate unknown evaluation.type or reason_code values (known: indeterminate, high_risk); do not show reason_code to end users
- Paused session emits session.status_idle with stop_reason.type requires_action and stop_reason.event_ids; if other work is running the session may stay running with no status_idle, so answer the tool-use event itself
- Workflow-run thread calls surface on the primary stream; the call waits only until the run finishes with that thread or run ends; an interrupt may leave it waiting
- deny_message is passed to the agent in the rejection tool result

### Use when

- Agent runs bash/file tools and you need a human to approve risky commands (always_ask on bash)
- Connecting an MCP server and tools pause unexpectedly (MCP default is always_ask) or you want to trust a server (always_allow)
- Need a human-in-the-loop approval flow via user.tool_confirmation
- Want the server to auto-screen calls and only escalate uncertain ones (auto)
- Session stuck idle with stop_reason requires_action
- Auditing why a tool call ran or was blocked (evaluated_permission / evaluation fields)

### Not when

- Gating custom tools: implement approval in your own app before sending user.custom_tool_result
- Removing a tool entirely: disable the tool (see managed-agents/tools, Disabling specific tools)
- Mandatory human review of every call: use always_ask, not auto

### Example

```python
import anthropic
client = anthropic.Anthropic()

agent = client.beta.agents.create(
    name="Ops Agent",
    model="claude-opus-5-5",
    mcp_servers=[
        {"type": "url", "name": "github", "url": "https://mcp.example.com/github"},
    ],
    tools=[
        {
            "type": "agent_toolset_20260401",
            "default_config": {"permission_policy": {"type": "auto"}},
            "configs": [
                {"name": "bash", "permission_policy": {"type": "always_ask"}},
            ],
        },
        {
            "type": "mcp_toolset",
            "mcp_server_name": "github",
            "default_config": {"permission_policy": {"type": "auto"}},
        },
    ],
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/permission-policies (lines 1-37 (metadata); 40-62 (policy types, defaults); 64-185 (set/override policies); 187-262 (auto, evaluation); 264-330 (confirmations); 332-340 (custom tools); 360-464 (availability, headers, ZDR))


## Self-hosted Claude Managed Agents

Docs page: managed-agents/self-hosted (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Access-gated; no stable/beta label and no beta header stated. Contact your Anthropic account team, or sign in to the Claude Console and switch to an org that already has access. Some features exist only on the hosted service (see /managed-agents/self-hosted/differences).

Model calls go to Claude API (default), Amazon Bedrock, Claude Models on Google Cloud, Microsoft Foundry, or your own gateway. Server runs in your cloud account or on-prem. `cma-server-admin` runs on Linux (x86-64 and Arm) and macOS on Apple silicon. ZDR/HIPAA eligibility and Claude Platform on AWS: not stated in docs.

### What it does

Runs the whole Managed Agents service (API, agent loop, storage for agents/sessions/history) plus the sandboxes on your own infrastructure (cloud account or on-prem). Same API as the hosted service, so the SDK and `ant` CLI work against your server; the model runs at Anthropic or an inference provider you choose.

### Enable

Request access via your Anthropic account team, download the release, run `cma-server` (setup generates the server API key), create environments and environment keys with `cma-server-admin`, start workers with `ant beta:worker` or an SDK worker. Follow /managed-agents/self-hosted/quickstart.

### Models

Model runs at Anthropic (Claude API, default) or a provider you choose: Amazon Bedrock, Claude Models on Google Cloud (Google managed), Microsoft Foundry, or your own model gateway. Specific model IDs: not stated in docs.

### Cost impact

Not stated in docs (no prices on this page). The page says you run and secure a server, its database and your sandboxes yourself (L41), but does not say who pays for them or how model usage is billed. Server software is under the Software License Agreement: Claude Managed Agents Server (L94).

### Limits

- Database: PostgreSQL 16 or later
- Without a database the server keeps data in memory; a restart erases it
- Each trust level needs its own deployment

### Cannot combine with

- Some features exist only on the hosted service; check /managed-agents/self-hosted/differences (list not on this page)
- No error codes stated in docs

### Gotchas

- The agent `bash` tool is a real shell with the worker process's permissions and network access; the worker does not isolate it. The Docker Compose stack and `cma-sandboxes` Helm chart start each session's worker in its own container/pod; a worker you start yourself must run in a disposable container or VM holding nothing you need to protect.
- The server never runs the agent's shell or file tools; workers do.
- Each model call sends the conversation so far, including tool inputs and results, to the inference provider; Claude API calls also carry session, agent and environment IDs.
- Three separate credentials: server API key (apps, `ant` CLI, admin CLI), inference credential (server only), environment key (workers; scoped to one environment's queue and sessions).
- What the self-hosted sandboxes security page assigns to Anthropic is your job here: securing the server, hosting memory stores, detecting unusual usage.
- A separate workspace/environment per trust boundary is not enough; each trust level needs its own deployment.
- You install each release yourself. Each release archive includes operator-guide.md; have Claude read it to configure the server and write connecting code.

### Use when

- You must store agents, sessions and session history on your own infrastructure
- Model calls must go to Amazon Bedrock, Claude Models on Google Cloud, Microsoft Foundry or your own model gateway
- Compliance or on-prem requirement rules out the hosted Managed Agents API
- You need both the service and the sandboxes inside your network, not just tool execution

### Not when

- You only need tools to run on your infrastructure: use self-hosted sandboxes (Anthropic runs the service); see Choosing an agent environment
- You need hosted-only features or don't want to run and patch a server, database and sandboxes: use default hosted Managed Agents (cloud sandboxes)

### Example

Not stated in docs.

### Source

https://platform.claude.com/docs/en/managed-agents/self-hosted (lines L7-9 access; L11-26 options table; L32-41 when to choose; L43-64 components; L66-72 security; L74-80 credentials; L82-84 data egress; L86-94 start and license)


## Self-hosted sandboxes (Managed Agents)

Docs page: managed-agents/self-hosted-sandboxes (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

Beta. Required beta header: `managed-agents-2026-04-01`. Beta on Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); no per-platform status difference, but auth differs (see platforms/gotchas).

Claude API: beta. Claude Platform on AWS: beta (worker auths with AWS IAM SigV4 or an API key from the AWS Console; attach managed policy `AnthropicSelfHostedEnvironmentAccess`). Claude Models on Google Cloud (Anthropic managed): beta (worker auths with Google Cloud credentials, roles `roles/claude.user` or `roles/claude.admin`, which include `environments.processWork`; no prebuilt worker, implement your own against the Environments Work endpoints). Bedrock, Vertex, Foundry: not stated in docs. ZDR: not eligible, except for self-hosted Managed Agents (sessions are stateful; transcripts persist until deleted). HIPAA: not eligible.

### What it does

Moves a Managed Agents session's tool execution from Anthropic-managed cloud sandboxes to infrastructure you control, while Claude still runs on Anthropic's side. A `self_hosted` environment acts as a work queue that your environment worker (a process you run) claims, executes tool calls for, and posts results back.

### Enable

Create an environment with `config={"type": "self_hosted"}` (Python: `client.beta.environments.create(name="self-hosted", config={"type": "self_hosted"})`; CLI: `ant apply environment.yaml`; or Console Environments page, Hosting = Self-hosted). Generate an environment key in the Console, then run the worker: `ant beta:worker poll --workdir /workspace` with `ANTHROPIC_ENVIRONMENT_KEY` and `ANTHROPIC_ENVIRONMENT_ID` exported. Create sessions with `environment_id=<env id>`.

### Models

Every Claude model available in Managed Agents ("beta on every model"). Model is configured on the agent, not the environment. Frontmatter lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101.

### Cost impact

Not stated in docs.

### Limits

- Host needs /bin/bash at that exact path; worker needs only outbound HTTPS
- Linux default working dir /workspace; macOS root volume is read-only so use a home dir such as ~/workspace
- macOS bash tool runs system Bash 3.2 at /bin/bash even if newer Bash is installed
- `ant` release version in the doc's install snippet: 2.10.0; `go install` needs Go 1.26.10 or later
- Session `resources`: only `memory_store` supported

### Cannot combine with

- Session resources of type `file` or `github_repository` on a self-hosted environment: 400 error `Environment env_... is a self-hosted environment. `resources` are not supported with self-hosted environments.`
- Deployments (scheduled) targeting a self-hosted environment follow the same resources rule
- Environment keys from the Claude Console do not work on the Claude Platform on AWS or Claude Models on Google Cloud endpoints
- Environment key can be generated only in the Console, even for an environment created through the API
- Not ZDR/HIPAA eligible (ZDR exception: self-hosted Managed Agents)

### Gotchas

- If no worker is connected, a session stays queued rather than failing
- Tool inputs and outputs still flow to Anthropic's side so the model can see results; Anthropic stores skills and memory stores, the sandbox holds a per-session copy
- Keep the Claude API key off the worker host, where agent tool calls could read it; use the API key (not the environment key) on your own machine for creating sessions and reading stats
- Without --workdir the worker uses the current directory
- On macOS, if the agent uses skills, add the workdir's full path to its system prompt; memory stores on macOS need a prepared host (self-hosted-sandboxes-memory)
- Verify the worker with `ant beta:environments:work stats --environment-id "$ANTHROPIC_ENVIRONMENT_ID"`; `workers_polling` must be at least 1, else see troubleshooting
- Self-hosting (where code runs) is independent of MCP tunnels (how Anthropic reaches private MCP servers); skip the tunnel by wrapping the MCP server as custom tools served by the worker
- Session files must be staged another way (see 'Stage files for a session' in self-hosted-sandboxes-workers)

### Use when

- Compliance or data-residency rules require agent tool execution, files and network egress to stay in your infrastructure
- You want agent tool calls to run inside your own network, next to private databases or internal APIs, rather than in Anthropic's cloud sandboxes (note: a cloud-sandbox session can also reach private MCP servers through an MCP tunnel)
- You want to use your own sandbox provider (Cloudflare, Daytona, E2B, Modal, Vercel, AWS Lambda MicroVMs, GKE, etc.)
- You need custom tool environments (specific binaries, filesystem layout) on a host you control
- A session on a self-hosted environment includes `file` or `github_repository` resources and fails with the 400 `resources are not supported with self-hosted environments` error

### Not when

- You want the entire Managed Agents service (not just sandboxes) on your infrastructure: use self-hosted Claude Managed Agents (managed-agents/self-hosted)
- You only need Anthropic's cloud sandbox to reach private MCP servers: use MCP tunnels
- You need `file` or `github_repository` session resources or HIPAA eligibility: use an Anthropic-managed environment

### Example

```python
client = anthropic.Anthropic()

environment = client.beta.environments.create(
    name="self-hosted", config={"type": "self_hosted"}
)
print(environment.id)

session = client.beta.sessions.create(
    agent=agent_id,
    environment_id=environment.id,
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/self-hosted-sandboxes (lines 1-36 (frontmatter), 38-52 (how it works), 54-84 (prereqs, platform notes), 86-250 (quickstart steps), 252-262 (session resources), 264-274 (MCP tunnels), 276-292 (platform guides), 330-390 (availability, headers, data handling))


## Self-hosted workers (Managed Agents self-hosted sandboxes)

Docs page: managed-agents/self-hosted-sandboxes-workers (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Required beta header: managed-agents-2026-04-01 (no dates stated). Beta on Claude API and Claude Platform on AWS; other platforms not listed.

Claude API: beta. Claude Platform on AWS: beta. Bedrock, Vertex/Google Cloud, Foundry: not listed. ZDR: not eligible, except for self-hosted Managed Agents (sessions are stateful; transcripts persist until you delete them). HIPAA: not eligible. Applicable endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

A worker process you run on your own infrastructure claims sessions from a self-hosted environment's queue and runs their tool calls. You choose how it claims work (always-on polling or webhook-triggered) and where sessions run (one shared process or one sandbox per session).

### Enable

Run `ant beta:worker poll --workdir /workspace` (CLI), or the SDK `EnvironmentWorker(client, environment_id=..., environment_key=..., workdir=...).run()`; authenticate with ANTHROPIC_ENVIRONMENT_KEY as auth_token (not your API key). Per-session sandbox: `ant beta:worker poll --on-work ./spawn.sh` with an image whose entrypoint is `ant beta:worker run`.

### Models

Page says "beta on every model"; frontmatter lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101.

### Cost impact

Not stated in docs (no billing numbers on this page). Webhook-triggered mode avoids an idle poller.

### Limits

- Not stated in docs (no numeric limits); example values only: webhook poller uses reclaim_older_than_ms=2000, Dockerfile ANT_VERSION=2.10.0

### Cannot combine with

- Webhook-triggered mode: not supported by the ant CLI (SDK Python/TypeScript/Go only).
- Custom tools: not supported by the ant CLI worker (SDK only).
- Memory stores: CLI supports only default sync settings; configurable sync needs the SDK worker.
- C#, Java, PHP, Ruby SDKs have no EnvironmentWorker and no work poller helper; use the ant CLI or call the Environments Work endpoints directly.
- Anthropic does not mount files or GitHub repos into self-hosted sandboxes.
- Error codes for combining incompatible options: not stated in docs.

### Gotchas

- Each claimed work item may carry a per-session `secret`; needed to mount memory stores. When your own code sits between claim and worker (`--on-work`, SDK work.poller()), forward it: ANTHROPIC_WORK_SECRET env in the sandbox, or work_secret arg (typescript workSecret, go WorkSecret) to handle_item(). `ant beta:worker poll` without --on-work and EnvironmentWorker.run() forward it themselves.
- Pass the secret only into the sandbox serving that session, never log it.
- With --on-work, the work item JSON arrives on stdin (read `.secret // empty` with jq; jq required on poller host). The poller sets the other ANTHROPIC_* vars (ANTHROPIC_SESSION_ID, ANTHROPIC_ENVIRONMENT_KEY, ANTHROPIC_WORK_ID, ANTHROPIC_ENVIRONMENT_ID, ANTHROPIC_BASE_URL) which the script must forward into the sandbox.
- Use the environment key, never your API key, for workers/sandboxes.
- SDK poller launching sandboxes: set auto_stop=False because the launched sandbox owns the stop call.
- Webhook handler: poller(block_ms=None, reclaim_older_than_ms=2000, drain=True, auto_stop=False), then handle_item(work_id, environment_id, session_id, environment_key, work_secret).
- Cancel the asyncio task (not kill the process) on SIGINT/SIGTERM so the worker stops in-flight work and uploads changed memory files; in the webhook handler call shutdown() from host shutdown hook and set uvicorn --timeout-graceful-shutdown.
- Webhook handler must verify signatures (ANTHROPIC_WEBHOOK_SIGNING_KEY, `pip install "anthropic[webhooks]"`), return 401 on failure, and subscribe to session.status_run_started. Endpoint must be reachable by Anthropic.
- The claimed work item carries session ID but not metadata: GET /v1/sessions/{session_id} to read `metadata` (e.g. S3 path, commit SHA) and stage files before any tool runs.
- In-process mode runs all sessions in one shared working directory; webhook handler runs every item in one process on one host. Sessions sharing a memory store need isolation (see self-hosted-sandboxes-memory 'Isolate sessions that share a store').
- Sandbox base image must provide /bin/bash; mount a host dir at /workspace to retrieve deliverables (also holds downloaded skills/ tree).

### Use when

- You want Managed Agents tool calls to execute on your own infrastructure instead of Anthropic's
- Sessions need stronger isolation: fresh filesystem, resource limits, per-session network controls (sandbox per session)
- You want to avoid an idle poller and can expose a webhook endpoint (session.status_run_started)
- Environment can only make outbound HTTPS and you need a simple always-on poller
- Sessions need custom tools or configurable memory-store sync (use SDK worker)
- You need to stage per-session input files via session metadata

### Not when

- You don't need your own infrastructure: use Anthropic-managed cloud environments instead (not detailed on this page)
- Need ZDR or HIPAA eligibility for the feature (not eligible except self-hosted ZDR carve-out noted)
- Language is C#/Java/PHP/Ruby and you need in-code workers: use the ant CLI worker or Environments Work endpoints

### Example

```python
ant beta:worker poll --workdir /workspace

# one sandbox per session
ant beta:worker poll --on-work ./spawn.sh

# spawn.sh
#!/bin/bash
ANTHROPIC_WORK_SECRET="$(jq -r '.secret // empty')"
export ANTHROPIC_WORK_SECRET
mkdir -p "/host/outputs/$ANTHROPIC_SESSION_ID"
exec docker run --rm \
  -e ANTHROPIC_SESSION_ID -e ANTHROPIC_ENVIRONMENT_KEY \
  -e ANTHROPIC_WORK_ID -e ANTHROPIC_ENVIRONMENT_ID -e ANTHROPIC_BASE_URL \
  -e ANTHROPIC_WORK_SECRET \
  -v "/host/outputs/$ANTHROPIC_SESSION_ID":/workspace \
  your-image
```

### Source

https://platform.claude.com/docs/en/managed-agents/self-hosted-sandboxes-workers (lines 1-48 (frontmatter, status, models), 18-50 (deployment patterns, CLI vs SDK table), 51-90 (always-on), 91-200 (webhook), 200-285 (sandbox per session, secret forwarding), 286-380 (SDK poller, in-sandbox worker), 380-420 (stage files), 440-491 (availability, headers, data handling))


## Session viewer (Console) and session usage tracking

Docs page: managed-agents/session-observability (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta; beta header `managed-agents-2026-04-01`; Claude API and Claude Platform on AWS both beta (no platform differences stated)

Claude API: beta. Claude Platform on AWS: beta. Bedrock, Vertex/Google Cloud, Foundry: not stated in docs (not listed). ZDR: not eligible, except self-hosted Managed Agents; transcripts persist until you delete them. HIPAA: not eligible. Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

The Claude Console session viewer shows what a Managed Agents session did (timeline, transcript, inspector). The session object's `usage` field and `session.usage` stream event report cumulative tokens, active time and list cost.

### Enable

Always on for Managed Agents (Availability: Always on). Console: platform.claude.com/sessions (Developers and Admins only). API: read `usage` on the session object (fetch after idle) or listen for `session.usage` events. Requires the `managed-agents-2026-04-01` beta header.

### Models

Beta on every model; supported list: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101

### Cost impact

No charge for viewing stated. `usage.list_cost` prices consumption at public list rates (whole cents as a string, e.g. "187" with currency "USD"). Runtime cost is priced on `active_seconds`. Web search requests are priced into list cost per request; web fetch has no per-request charge and is not metered (`web_fetch_requests` reads 0).

### Limits

- Cache entries use a 5-minute TTL by default
- list_cost is a whole number of cents, as a string
- Session viewer access: Developers and Admins only

### Cannot combine with

- Not eligible for ZDR (except self-hosted Managed Agents) or HIPAA
- No errors or conflicting parameters stated in docs

### Gotchas

- Fetch the session after it goes idle to read the latest `usage` totals
- Per-thread `usage.list_cost` is rounded independently and excludes the session's running-time cost, so thread figures do not sum to the session `list_cost`; the session figure is authoritative
- Session `usage.active_seconds` counts overlapping concurrent-thread activity once; `stats.active_seconds` sums each thread's own active time
- `session.usage` events fire only on idle transitions (one immediately before idle, whatever the stop reason) and when a thread pauses at a budget, not on a timer
- `web_fetch_requests` always reads 0 because fetches are not metered
- To enforce a spend limit, set a session budget; do not poll usage and stop the session yourself (budget pauses each thread before its next model request once list cost reaches the cap)
- Usage by service account: sessions started with a workspace key or by a deployment report `service_account_id` (`svac_...`) with `api_key_id` and `account_id` null; this service account is not returned by the Admin API; labeled 'Managed Agents' when grouping by API key
- Group by `account_id` covers sessions started in the Console or with a personal key scoped to one workspace
- Append `?event={event_id}` to a session URL to open at a specific event

### Use when

- You need to see why a managed agent did something unexpected (transcript, tool calls and results, failures)
- You need per-session token counts or cost, including cache read/creation tokens
- You need cumulative usage and cost snapshots from the session stream via `session.usage` events, emitted on idle transitions and budget pauses (not on a timer, so not a continuous live feed), instead of polling the session
- You need to attribute Managed Agents spend by agent or session (Usage page Group by Agent, or Usage and Cost Analytics API grouped by `agent_id` / `session_id`)
- You need to find who started a session (Created by column on Sessions page)
- You are debugging multiagent sessions and need one lane per thread (timeline minimap, Threads tab)

### Not when

- Hard spend caps: use session budgets, not usage polling
- Spans in your own observability platform: use OpenTelemetry tracing
- Zero data retention or HIPAA workloads: not eligible

### Example

```python
{
  "id": "sesn_01...",
  "status": "idle",
  "usage": {
    "input_tokens": 5000,
    "output_tokens": 3200,
    "cache_read_input_tokens": 20000,
    "cache_creation": {
      "ephemeral_5m_input_tokens": 2000,
      "ephemeral_1h_input_tokens": 0
    },
    "list_cost": {
      "amount": "187",
      "currency": "USD"
    },
    "active_seconds": 342.5,
    "server_tool_use": {
      "web_search_requests": 3,
      "web_fetch_requests": 0
    }
  }
}
```

### Sub-features

- Inspector tabs: Five tabs in the viewer: Session, Events, Tools, Resources, Threads.
- Per-thread usage: Each session thread's `usage` has its own `list_cost` and `active_seconds`.
- session.usage event: Stream/history event carrying the cumulative usage snapshot (plus `budget` if set), emitted on idle transitions and budget pauses.
- Organization-wide usage: Usage and Cost pages and the Usage and Cost Analytics API, grouped by `agent_id` or `session_id`.

### Source

https://platform.claude.com/docs/en/managed-agents/session-observability (lines 1-37 (frontmatter); 41-61 (Console viewer, inspector tabs); 63-134 (usage fields, per-thread, stream, budget, org usage); 136-141 (debugging); 155-190 (availability, headers, data handling))


## Vaults (and credentials)

Docs page: managed-agents/vaults (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta (Managed Agents). Required beta header: managed-agents-2026-04-01. Beta on Claude API, Claude Platform on AWS, and Claude Models on Google Cloud (Anthropic managed). Bedrock, Foundry: not stated in docs.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock/Vertex (non-managed)/Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents; transcripts persist until deleted). HIPAA: not eligible. Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

A vault is a per-end-user collection of third-party credentials (MCP OAuth, MCP static bearer, environment variable) registered once and referenced by ID at session creation via vault_ids. Secrets are injected at runtime (MCP token injection, or opaque placeholder substituted at egress) so you don't run your own secret store.

### Enable

client.beta.vaults.create(display_name=...), then client.beta.vaults.credentials.create(vault_id=..., auth={...}), then pass vault_ids=[vault.id] to client.beta.sessions.create(...). CLI: ant apply vaults/x.yaml; ant beta:vaults:credentials create; ant beta:sessions create --vault-id.

### Models

Page says "Vaults are in beta on every model." Frontmatter lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101.

### Cost impact

Not stated in docs.

### Limits

- Maximum 20 credentials per vault
- mcp_server_url (MCP credentials) or secret_name (env var credentials) must be unique among active credentials in a vault; duplicate returns 409
- injection_location must enable at least one of header/body, else 400

### Cannot combine with

- environment_variable credentials are not yet supported with self-hosted sandboxes (run your own egress proxy to replace placeholders instead)
- Env var credentials do not work for clients that validate the secret format at startup or sign requests with it (e.g. AWS SigV4): they see only the opaque placeholder
- Substitution is outbound only: tokens fetched via a stored secret (e.g. OAuth client-credentials grant) arrive in the sandbox unredacted; do the exchange yourself and store the resulting token
- Passing explicit null for injection_location or either field returns 400 (omit the field instead)
- Not eligible for ZDR or HIPAA

### Gotchas

- Vaults/credentials are workspace-scoped: any API key with workspace access can reference them; revoke by deleting the vault or credential
- Credentials are not validated until session runtime; an invalid one emits an auth/downstream error but does not block the session
- No MCP credential matching mcp_server_url: connection is attempted unauthenticated and errors if the server requires auth
- Multiple vaults with a matching credential: first vault with a match wins
- Keys (mcp_server_url, secret_name) and structural fields (token_endpoint, client_id) are immutable; archive and recreate to change
- allowed_hosts in a credential's networking scopes where the secret is substituted, not what is reachable: the host must ALSO be allowed at the environment level, or the request fails
- Create: if you pass injection_location, omitted fields default to false ({"header": true} is header-only); omit the object entirely and both header and body are enabled. Update merges field by field
- A placeholder in a disabled location or non-allowed host is neither substituted nor stripped: the literal placeholder string reaches the third party
- Credentials created in the Claude Console enable header injection only; body-sent secrets (e.g. form-encoded token request) pass the placeholder literally. Update with {"injection_location": {"body": true}}
- mcp_oauth: refresh.token_endpoint cannot be changed after creation; Anthropic sends every refresh to that URL
- Secret fields (token, access_token, refresh_token, client_secret, secret_value) are write-only and never returned
- Archive vault: cascades to credentials, secrets purged, future sessions referencing it fail, running sessions continue. Delete is a hard delete with no audit record
- Rotation (secret values, display_name, injection_location) takes effect in running sessions without restart via periodic re-resolution
- In multiagent sessions vault credentials apply to every thread
- Prefer limited networking with specific allowed_hosts over unrestricted, and scope keys to minimum permissions

### Use when

- Multi-tenant product where each end user's agent session must act with that user's own Slack/Linear/Notion/etc. credentials
- You are about to pass tokens on every session/API call or build your own secret store for agents
- Agent connects to an MCP server needing OAuth (mcp_oauth, with refresh handled by Anthropic) or a fixed bearer token (static_bearer)
- Agent's CLI/SDK/direct API calls in the sandbox need an API key from an env var that the agent must never see (environment_variable)
- Need to map sessions back to your end users (vault metadata like external_user_id) and rotate/revoke tokens without restarting sessions
- MCP tool calls failing with auth errors or vault_credential.refresh_failed webhooks

### Not when

- Self-hosted sandbox needing env var secrets: environment_variable credentials unsupported there; use your own placeholder-replacing egress proxy
- Clients that sign requests with the secret (AWS SigV4) or validate key format locally: placeholder substitution breaks them
- ZDR or HIPAA workloads: Managed Agents is not eligible

### Example

```python
import anthropic
client = anthropic.Anthropic()

vault = client.beta.vaults.create(
    display_name="Alice",
    metadata={"external_user_id": "usr_abc123"},
)
credential = client.beta.vaults.credentials.create(
    vault_id=vault.id,
    display_name="Linear API key",
    auth={
        "type": "static_bearer",
        "mcp_server_url": "https://mcp.linear.app/mcp",
        "token": "lin_api_your_linear_key",
    },
)
session = client.beta.sessions.create(
    agent=agent.id,
    environment_id=environment.id,
    vault_ids=[vault.id],
    title="Alice's Slack digest",
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/vaults (lines 1-37 (frontmatter), 41-80 (create vault), 82-107 (credential types), 126-215 (mcp_oauth, static_bearer, env var, injection_location), 217-230 (constraints), 232-275 (vault_ids, runtime behavior), 277-312 (rotate), 314-340 (lifecycle webhooks), 342-400 (mcp_oauth_validate), 402-410 (archive/delete), 412-470 (availability, data handling))
