# Claude Managed Agents: core, budgets, environments, memory

## What this covers

- Managed Agents is the Anthropic-hosted agent loop plus sandbox. Beta header: `managed-agents-2026-04-01` on `/v1/agents`, `/v1/sessions`, `/v1/environments` (SDKs set it automatically).
- Covers session budgets, usage tracking, environment networking and packages, the built-in toolset, custom tools, agent versioning, per-session overrides, memory stores, and migration from a Messages API loop.
- Cost-relevant facts: the harness has built-in prompt caching and compaction; budgets are hard caps priced at list rates; tool and network scoping cut waste and risk.
- Silent traps: unrestricted networking by default via the API, `read_write` memory, `always_allow` bash.
- Evidence status: all claims below are reader-only (one reader of the docs, low risk, not independently double-checked). None were disputed. Re-check against the docs before building on any number.

## Recognize the opportunity

- Autonomous or scheduled agent runs with no spend ceiling, or you are polling usage to stop sessions yourself: see Budgets.
- Hand-written `while` loop over `messages.create` with manual history, no caching, no compaction: see Choosing Managed Agents vs Messages API.
- Agent pauses more than about 5 minutes between turns and cost per turn is high: see Usage tracking and cache.
- Environment-creation code passing only `type: cloud` and `packages`: see Environments (networking default trap).
- 400 on environment create with `packages`: see Environments (`allow_package_managers`).
- Agents run `pip install` at the start of every session: preinstall via environment `packages`.
- Coding or data agent carrying `web_search`/`web_fetch` it never needs: see Toolset scope.
- Huge tool outputs bloating context: see Tool output limit.
- Agent updates silently resetting effort or inference geo: see Agent versions and model override.
- Want to test a cheaper model for one run without creating an agent version: see Session overrides.
- Agent notes growing into a few huge files, or one monolithic memory store: see Memory stores.
- 400s on `memory_stores` calls when both beta headers are set globally: see Memory beta header.
- Unexplained "Managed Agents" API key line or null account IDs on usage: see Cost attribution.
- Model upgrade or cost-down move for agent workloads: see Model migration.
- ZDR or HIPAA workload considering Managed Agents: see Platform constraints.

## Platform constraints

| Item | Value |
|---|---|
| Beta header (all agents/sessions/environments endpoints) | `managed-agents-2026-04-01` |
| Beta header (memory store endpoints only) | `agent-memory-2026-07-22` |
| ZDR | Not eligible, except self-hosted Managed Agents |
| HIPAA BAA | Not eligible |
| Transcript retention | Persist until you delete them (sessions and uploaded files can be deleted via the API) |
| Availability (beta) | Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed) |
| Dreaming, MCP tunnels | Limited research preview, access request needed |

Supported models: Claude 4.5 and later only. IDs listed in the docs: `claude-fable-5-2`, `claude-mythos-5-2`, `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-haiku-4-5-20251001`, `claude-opus-4-8`, `claude-opus-4-6`, `claude-sonnet-4-6`.

Raw HTTP clients must send the beta header themselves. Regulated or ZDR workloads: do not use the Anthropic-managed cloud environment.

## Budgets

Rules and numbers:

- A session budget is a hard spend cap, set only at session creation through the `budget` object. It is priced at public list rates, so spend billed under negotiated discounts can be lower than the cap.
- `amount` is a whole number of US cents as a string, no leading zeros. `"125"` = $1.25. Decimals such as `"25.00"` are rejected with 400. USD only.
- List cost counts: model tokens at each model's list price, web searches at $10 USD per 1,000, session running time at $0.08 USD per hour (`active_seconds`). Web fetch is not metered.
- On hitting the cap the session goes idle with stop_reason `budget_reached`.
- Enforcement is between model requests: the in-flight request finishes, so cost lands slightly over (example: cap `"50"` pauses at `"53"`). Overshoot is at most one model request per thread plus that response's tool calls (searches, runtime). Size the cap with margin.
- Session-level stop_reason is `budget_reached`; the thread may report `end_turn`. Events seen: `session.thread_status_idle`, `session.usage`, `session.status_idle`.
- Multiagent session: one shared budget across all threads, no per-thread caps. Each thread is priced at its own model; advisor consultations count against the same budget.
- A budgeted create returns 400 ("no list price is available") if the agent, any predefined subagent/workflow agent or the advisor uses a model with no public list price. If usage later includes an unpriced model the session can pause `budget_reached` and budget changes are rejected; remove the budget to resume.
- Deployments accept the same `budget` object, but it is copied onto each session the deployment starts: it bounds each run separately, not cumulative deployment spend. Changing it applies only to sessions started afterward. Unlike a session, a deployment budget can be cleared and set again.

Gotchas:

| Trap | Effect |
|---|---|
| Adding a budget to an existing session without one | 400 |
| Removing a budget (`budget=None` / `--budget null`) | One-way: re-adding returns 400. To keep a cap, change it, do not remove it |
| Sending `user.message` while at/over budget | 400. Only `user.tool_confirmation`, `user.tool_result`, `user.custom_tool_result`, `user.interrupt` are accepted |
| Raising the cap to a value not above consumed cost | 400 `budget.max_list_cost must be greater than the session's consumed list cost` |
| Assuming a deployment budget limits monthly total | It limits each session only |

Recipe, create with budget:

```python
session = client.beta.sessions.create(
    agent=agent.id,
    environment_id=environment.id,
    budget={
        "type": "limit",
        "max_list_cost": {"amount": "125", "currency": "USD"},
    },
)
```

Recipe, resume a paused session: base the new cap on `usage.list_cost`, a cent or more above it (not on the old cap). An accepted update auto-resumes paused work.

```bash
ant beta:sessions update \
  --session-id "$SESSION_ID" \
  --budget '{type: limit, max_list_cost: {amount: "500", currency: USD}}'
```

## Usage tracking and cache

- The harness has built-in prompt caching. You do not set `cache_control` (it is unavailable on web tools). Cache entries use a 5-minute TTL by default, so back-to-back turns inside that window get cache reads.
- Read cache effectiveness from the session `usage` object: `cache_read_input_tokens` versus `input_tokens` (uncached), and `cache_creation.ephemeral_5m_input_tokens` / `ephemeral_1h_input_tokens`.
- Other usage fields: `output_tokens`, `list_cost`, `active_seconds`, `server_tool_use.web_search_requests` / `web_fetch_requests`.
- Trap: pauses longer than about 5 minutes between turns (human-in-the-loop, tool-confirmation waits) lose cache hits and raise cost per turn. Low `cache_read_input_tokens` is the symptom.
- The `session.usage` event pushes cumulative usage and list cost on idle transitions (emitted immediately before every idle, and when a thread pauses at budget). It is not on a timer. Do not poll; fetch the session after idle for totals.
- Session-level `list_cost` is authoritative. Per-thread figures are rounded independently and exclude runtime cost, so they do not sum to it.
- Session `stats.active_seconds` sums per-thread time (double counts overlap); `usage.active_seconds` counts overlap once.

## Cost attribution

- Console Usage page: set Group by to Agent. Or use the Usage and Cost Analytics API grouped by `agent_id` or `session_id`.
- Legacy usage report: sessions started with a workspace key or by a deployment appear under `service_account_id` (`svac_...`) with `api_key_id` and `account_id` null, labeled "Managed Agents" when grouped by API key. `account_id` is the member who started the session (Console or personal key); `service_account_id` is the Anthropic-managed service account.

## Environments

Rules:

- Create the environment once and reuse its ID; it is not per-task. Each session gets its own fresh sandbox container even when sessions share an environment, so filesystem state is not shared.
- Environments persist until archived or deleted; archive makes it read-only with no new sessions. Environments are not versioned, so keep your own record of changes to know which config a session used.
- `networking.type` is `limited` or `unrestricted`. Trap: an API create request that omits `networking` gets `unrestricted` (full outbound internet); only the Console form starts at Limited. Always set it explicitly, preferring `limited` with `allowed_hosts`.
- `limited` with no hosts means no hosts allowed. Blocked requests on ports 80/443 return 403 naming the host.
- `allowed_hosts`: bare hostnames or wildcards, no scheme, port or path. `example.com` does not match `www.example.com`; `*.example.com` matches subdomains but not the apex.
- With limited networking, `allowed_hosts` also governs the server-side `web_search` and `web_fetch` tools. With no hosts listed they return no pages or results. `allow_package_managers` and `allow_mcp_servers` add no hosts for those tools, and any host added for them is also open to the sandbox.
- `allow_mcp_servers` defaults false: session creation fails 400 if an agent (or delegate agent) declares an MCP server host not in `allowed_hosts`.
- If an environment specifies `packages`, `networking.allow_package_managers` must be true under limited networking, else 400, even if registry hosts are in `allowed_hosts`.
- Package managers run in alphabetical order: apt, cargo, gem, go, npm, pip. Versions can be pinned: `hyperfine@1.18.0` (cargo), `rails:7.1.0` (gem), `express@4.18.0` (npm), `sqlalchemy==2.0.30` (pip).
- Preinstalling packages in the environment saves the agent turns spent installing them each session.

Recipe:

```yaml
config:
  type: cloud
  packages:
    pip:
      - pandas
      - numpy
  networking:
    type: limited
    allowed_hosts:
      - api.example.com
    allow_package_managers: true
```

### Cloud vs self-hosted

- Start with a cloud environment. Pick self-hosted only if tools or files must run on infrastructure you control (compliance, data residency, internal network access).
- Self-hosted still sends conversation history and tool results to Anthropic, and `web_search`/`web_fetch` still run on Anthropic's side.
- Self-hosted loses `file`/`github_repository` resources, repository skill discovery, env-variable vault credentials and preinstalled runtimes. It accepts only `memory_store` resources, synced by the worker (default interval 15 seconds).
- Switching: keep the agent, create a `self_hosted` environment and an environment key, run a worker.

## Tools

### Permission policy

- The agent toolset defaults to `permission_policy` `always_allow`, so bash runs without approval. Values: `always_allow`, `always_ask`, `auto`.
- To gate calls set the `bash` tool's policy to `always_ask` or `auto` (server evaluates each call; calls judged safe run without reaching your client). Reply to paused calls with `user.tool_confirmation`.
- Most relevant with unrestricted networking or untrusted input: prompt injection can exfiltrate via any allowed host.

### Toolset scope

- Enable the toolset with `agent_toolset_20260401`. Tools: `bash`, `read`, `write`, `edit`, `glob`, `grep`, `web_fetch`, `web_search`, all enabled by default.
- Disable per tool via `configs` (`enabled: false`), or start from `default_config: {enabled: false}` and enable an allowlist. Disabling the web tools avoids searches (billed $10/1,000) and fetch exposure when the task needs no web.
- Web fetch requests are not metered or charged per request (`web_fetch_requests` reads 0); web searches are.

```json
{
 "type": "agent_toolset_20260401",
 "default_config": { "enabled": false },
 "configs": [
  { "name": "bash", "enabled": true },
  { "name": "read", "enabled": true },
  { "name": "write", "enabled": true }
 ]
}
```

### Tool output limit

Tool output over 100,000 characters (about 25,000 tokens) is automatically written to a file in the sandbox. The model gets a truncated preview plus the file path and reads the rest from there.

### Custom tools

- Client-executed: Claude emits `agent.custom_tool_use`, your code runs it and replies with `user.custom_tool_result`.
- New names cannot start with `mcp__` or `ant__` or match a built-in tool name (400). An existing `ant__` tool blocks new sessions (400) and agent updates unless removed or renamed.
- Practices: 3-4 sentence descriptions (what, when/when not, parameters, caveats); consolidate related operations into one tool with an `action` param; namespace names (`db_query`, `storage_read`); return only high-signal fields with stable IDs to avoid context bloat.

## Agent definition, versions, model

Update semantics:

- An update creates a new version only if config changes; no-op updates return the existing version.
- Pass `version` for optimistic concurrency (409 on mismatch); omit for unconditional last-write-wins. 429 is possible under heavy concurrent writes.
- Pin sessions to `{type: agent, id, version}` to stage rollouts; a plain ID string uses the latest version.
- Array fields (`tools`, `mcp_servers`, `skills`) are fully replaced. `metadata` merges per key (null deletes).
- Updating a subagent does not update agents that list it in `predefined_agents`; they stay pinned to the old version.
- A `model` update replaces the whole model object, so `inference_geo` is cleared if omitted. `effort` is kept only when the model `id` is unchanged; changing the id resets an omitted `effort` to the new model's default.

```python
updated_agent = client.beta.agents.update(
    agent.id,
    version=agent.version,
    system="You are a helpful coding agent. Always write tests.",
)
```

Model, effort, speed:

| Field | Values / notes |
|---|---|
| `effort` | `low`, `medium`, `high`, `xhigh`, `max` (string or `{type: ...}`). Create response fills omitted fields (example default effort `medium`, speed `standard`) |
| `speed` | `"fast"` for fast mode. Fast mode on Claude Opus 4.8 is deprecated |
| `inference_geo` | `"us"` or `"global"`; 400 on models that do not support it; unset follows workspace default |

```python
model={"id": "claude-opus-5-5", "effort": "high"}
model={"id": "claude-opus-5-5", "speed": "fast"}
```

Set `model` as an object when you want control of effort, speed or geo. Agents left at default effort may be overpaying (or underpowered) for the task.

### Model migration

- Switching model versions is typically a one-field change to the agent's `model`, effective on the next session created. Still-running sessions keep their config; pin versions to stage rollouts.
- `max_tokens` defaults, thinking config, assistant prefill and tool-argument JSON escaping need no action: the runtime handles them and the agent definition does not expose them.

```python
client.beta.agents.update(agent.id, version=agent.version, model="claude-opus-5-5")
```

## Sessions

### Per-session overrides

- `agent_with_overrides` tries a different model/system/tools/mcp_servers/skills for one session without versioning the agent. Good for A/B testing a cheaper model per run.
- Overrides replace fields in full, never merge. A `tools` override must list every tool wanted; a `model` override without `effort` runs at that model's default effort.
- `model` cannot be cleared (null gives 400 `agent_model_required`). Clearing `tools` while `skills` is non-empty gives 400 (skills need `read`). Clearing `mcp_servers` while an `mcp_toolset` references them gives 400.
- The response `agent` shows the resolved snapshot with base id/version.

```python
agent={"type": "agent_with_overrides", "id": agent.id,
       "model": {"id": "claude-sonnet-5-5"}, "system": None}
```

### Create and start in one call

- `initial_events` creates the session directly in `running` and saves a round trip.
- Limits: max 50 events; only `user.message` and `user.define_outcome`; at most one `define_outcome` (needs a rubric); over 100 file-sourced document blocks gives 400; body over 32 MB gives 413; validation is all-or-nothing.
- `initial_events` are not echoed in the create response (list events to read). The sandbox begins provisioning at session create even without them. `system.message` is not accepted.

```python
initial_events=[{"type": "user.message",
  "content": [{"type": "text", "text": "List the files in the working directory."}]}]
```

## Memory stores

- Memory store calls use beta header `agent-memory-2026-07-22`. Sending it together with `managed-agents-2026-04-01` on a memory store request returns 400. If you set headers explicitly, replace rather than add. Session endpoints (including attaching a store) still use `managed-agents-2026-04-01`.
- Stores attach only at session creation (`resources` array), not to a running session. On Claude Platform on AWS and Claude Models on Google Cloud, self-hosted sessions cannot attach memory stores.

Limits:

| Limit | Value |
|---|---|
| Single memory | 100 kB (about 25k tokens) |
| Memories per store | 10,000 (at cap, new-memory writes fail; reads and edits still work) |
| Stores per session | 8 |
| Per-attachment `instructions` | 4,096 characters |
| Version retention | 30 days (recent versions of a live memory are always kept) |

- Use many small focused files and multiple purpose-scoped stores. Mount path is `/mnt/memory/<slug>/` (read `mount_path` from the resource). Dreaming can consolidate into a new output store; attach the old store `read_only` when growth outpaces scope.
- Security trap: stores attach as `read_write` by default. With untrusted input, a prompt injection can write content that later sessions trust. Use `access: read_only` for reference material and shared lookups; access is enforced at the filesystem level. Writes to read_write mounts create memory versions attributed to the session.
- Every mutation creates an immutable version (`memver_...`). There is no restore endpoint: roll back by writing a prior version's content back. Export if you need history beyond 30 days.
- Create does not overwrite (update by `memory_id`). For concurrent edits use `precondition: {type: content_sha256, ...}` on update. List `path_prefix` must end with `/`; `depth` is omitted/0 (whole subtree) or 1, other values 400. Redact cannot target a live memory's current head version.

```python
resources=[{"type": "memory_store", "memory_store_id": store.id,
  "access": "read_only", "instructions": "Shared conventions."}]

precondition={"type": "content_sha256", "content_sha256": mem.content_sha256}
```

## Choosing Managed Agents vs Messages API

- Managed Agents: long-running, asynchronous, tool-heavy work where you do not want to maintain the loop, sandbox and history. Messages API: custom agent loops and fine-grained control.
- The harness supplies built-in prompt caching and compaction, which a hand-rolled loop must implement itself. A loop that resends long history without them wastes tokens.
- Replaced by the platform: history array (server-side), `tool_use`/`tool_result` loop (built-in tools run in the sandbox), sandbox provisioning, done-detection (`session.status_idle`).
- Moves to your client: plan mode, hooks, `max_turns` (count turns client-side), output styles, slash commands.
- Web tool fields `max_uses`, `citations`, `cache_control` are unavailable. `allowed_domains`, `blocked_domains`, `max_content_tokens`, `user_location` are set once on the toolset config.

## Disputed or unverified

No claim was marked disputed. All 30 input claims are reader-only (single reader, low risk). Re-check at the source before relying on:

- Exact prices and caps ($10 per 1,000 searches, $0.08 per hour, 100 kB / 10,000 / 8 memory limits) at the budgets and memory pages.
- Model ID list and the Fast-mode deprecation note at the agent-setup and migration pages (beta docs change often).
- Cache TTL: the session-observability docs say 5-minute default; cache_creation also reports a 1h bucket, so confirm whether 1-hour entries are available to Managed Agents.

## Sources

- https://platform.claude.com/docs/en/managed-agents/overview
- https://platform.claude.com/docs/en/managed-agents/budgets
- https://platform.claude.com/docs/en/managed-agents/session-observability
- https://platform.claude.com/docs/en/managed-agents/environments
- https://platform.claude.com/docs/en/managed-agents/choosing-an-environment
- https://platform.claude.com/docs/en/managed-agents/tools
- https://platform.claude.com/docs/en/managed-agents/agent-setup
- https://platform.claude.com/docs/en/managed-agents/sessions
- https://platform.claude.com/docs/en/managed-agents/memory
- https://platform.claude.com/docs/en/managed-agents/migration
