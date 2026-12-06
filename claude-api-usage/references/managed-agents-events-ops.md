# Managed Agents: events, sessions, webhooks, vaults, MCP, web tools

## What this covers

Operating Claude Managed Agents sessions (beta header `managed-agents-2026-04-01`): streaming and sending events, live text previews, session lifecycle (statuses, update, archive, delete), multiagent threads, vaults and credentials, webhooks, the MCP connector, and `web_search`/`web_fetch` domain restrictions.
Cost relevance is indirect: avoiding wasted runs (polling, missed events, sessions stuck waiting on confirmation, dead MCP auth, over-broad tool exposure) and silent failures (dropped webhooks, unreplayed deltas, placeholder secrets that never substitute, conflicting domain lists).
No page in this group covers prompt caching or batch pricing. Session budgets are only referenced here; they are documented on another page.
Status of all claims below: reader-only (single reader, low risk). None were disputed.

## Recognize the opportunity

- Client sends `user.message` then opens the stream and sometimes hangs or misses output: see "Streams".
- Worker restarts mid-session and loses tool-call requests or the idle event, or re-processes events: see "Reconnect recipe".
- Headless or batch run never completes, session idle with `requires_action`, MCP tools in use: see "Stalled sessions".
- Treating every `session.status_idle` as done, or waiting for `terminated`: see "Statuses and idle stop reasons".
- Polling `sessions.retrieve` for hours-long jobs: see "Webhooks".
- Webhook endpoint registered but receives nothing, or silently stops: see "Webhook gotchas".
- Chat UI wants token-by-token text: see "Event deltas".
- Fan-out orchestrator fails to create new subagent threads: see "Threads".
- Agent needs a new MCP server or a fixed web domain list without restarting: see "Updating a live session".
- Cost-capped session paused at `budget_reached`, or wanting to add a cap: see "Budget".
- Per-user tokens for MCP or third-party APIs: see "Vaults".
- MCP server exposes dozens of tools the agent barely uses, or huge MCP results: see "MCP connector".
- Research agent fetching junk domains or burning context on huge pages; `url_not_allowed` on every call: see "Web tool restrictions".
- Cleanup of many finished sessions: see "Archive vs delete" and "Session list pagination".

## Streams and sending events

- A stream delivers only events emitted after it opens. Open the stream first, then send `user.message`, or early events (including fast completions) are missed.
  Endpoint: `GET /v1/sessions/{session_id}/events/stream`.
- Streams never replay. Thread streams do not either (see Threads).
- Send `user.custom_tool_result` as soon as `agent.custom_tool_use` arrives; do not wait for `session.status_idle`. With workflow runs open, the session may stay `running` and never emit the `requires_action` idle. A second result for the same call is accepted but has no effect.

```python
with client.beta.sessions.events.stream(session.id) as stream:
    client.beta.sessions.events.send(
        session.id,
        events=[{"type": "user.message", "content": [{"type": "text", "text": "Summarize the repo README"}]}],
    )
    for event in stream: ...
```

### Reconnect recipe

1. Open a new stream.
2. `events.list(session.id)` to seed a seen-ID set.
3. Tail the stream, skipping seen IDs. Skip `event_start`/`event_delta` (they have no `id`).

```python
with client.beta.sessions.events.stream(session.id) as stream:
    history = client.beta.sessions.events.list(session.id)
    seen_event_ids = {past_event.id for past_event in history}
    for event in stream:
        if event.type == "event_start" or event.type == "event_delta":
            continue
        if event.id in seen_event_ids:
            continue
        seen_event_ids.add(event.id)
```

### Interrupt and redirect

- Send `user.interrupt` then `user.message` in one `events` array to redirect an agent going down a wrong path.
- The interrupt ends the turn with `session.status_idle`, `stop_reason.type` = `end_turn`: indistinguishable from natural completion. It may take longer to apply while tools run (`processed_at` stays null until applied). It does not end open workflow runs.

```python
client.beta.sessions.events.send(session.id, events=[
    {"type": "user.interrupt"},
    {"type": "user.message", "content": [{"type": "text", "text": "Instead, focus on fixing the bug in line 42."}]},
])
```

### system.message (mid-session context)

- Appends privileged system context; applies to the accompanying and all later turns; does not replace the agent system prompt. `content` takes 1-1,000 text items.
- Rejected with `model_does_not_support_mid_conversation_system` on unsupported primary models. While paused on `requires_action` it must trail a tool result in the same request.
- Supported: Fable 5.2/5.1/5, Mythos 5.2/5.1/5, Opus 5.5, Opus 5, Opus 4.8, Sonnet 5.5, Haiku 5.5.
- Not in the list: `claude-sonnet-5`, `claude-opus-4-7`, `claude-opus-4-6`, `claude-sonnet-4-6`, haiku 4.5.

## Statuses and idle stop reasons

| Session status | Meaning |
|---|---|
| `idle` | Waiting; also what a finished session shows. May also mean a workflow run is still open. |
| `running` | Working. |
| `rescheduling` | Transient error, auto-retrying. |
| `terminated` | Unrecoverable error or archived. NOT the completion state. |

`session.status_idle` `stop_reason.type`:

| Value | Handling |
|---|---|
| `end_turn` | Done, or interrupted. |
| `requires_action` | You must answer the tool calls in `stop_reason.event_ids`. |
| `budget_reached` | Change or remove the budget. No event you send resumes it. |

### Stalled sessions (silent waste)

- Custom tool calls and tool calls needing confirmation under a permission policy pause the session (idle, `requires_action`). An unattended client that does not answer leaves it stuck.
- Events: `agent.custom_tool_use`, `agent.tool_use`, `agent.mcp_tool_use`. Replies: `user.custom_tool_result` (`custom_tool_use_id`), `user.tool_confirmation` (`tool_use_id`, `result` `"allow"` or `"deny"`).
- MCP toolsets default to `always_ask`, so unattended agents using MCP stall unless a policy or confirmation handler is set. For `tool_use`/`mcp_tool_use`, answer when `evaluated_permission` is `ask`.

```python
client.beta.sessions.events.send(session.id, events=[{
    "type": "user.tool_confirmation",
    "tool_use_id": event_id,
    "result": "allow",
}])
```

## Event deltas (live text previews)

- Opt in per stream connection with repeated query param `event_deltas[]`. Accepted values: `agent.message`, `agent.thinking`. Any other value, or more than 100 values, returns 400. For `agent.thinking` only an `event_start` fires, with no content.
- Quote the URL in shells or use `%5B%5D`. SDK: `event_deltas=["agent.message"]`. CLI: `--event-delta agent.message`.

```python
with client.beta.sessions.events.stream(
    session.id, event_deltas=["agent.message"]
) as stream:
```

- Wire format differs from Messages API streaming: `event_start`/`event_delta`, delta type `content_delta` (not `content_block_delta`), no stop events. Messages API accumulators do not carry over. Key accumulators by `(event_id, delta.index)`.
- Previews are best-effort: deltas can be shed under load (you get a contiguous prefix, then nothing), are not replayed on reconnect, cover only assistant text on the thread being read, and are never persisted in history. Never treat an accumulated preview as final. Replace it with the buffered `agent.message` by matching `id`; close leftovers on `span.model_request_end`.
- A connection previews only the thread it reads. The session stream previews the primary thread; child previews are never cross-posted. For a subagent open `GET /v1/sessions/{session_id}/threads/{thread_id}/stream` with `event_deltas[]`. There is no `/threads/{thread_id}/events/stream` path (404). Run one accumulator per connection.
  CLI: `ant beta:sessions:threads:events stream --session-id ... --thread-id ... --event-delta agent.message`; loop exits on `session.thread_status_idle`.

## Session operations

### Updating a live session

- Only `agent.tools` and `agent.mcp_servers` can change after creation. Full replacement semantics: GET, modify the array, POST back. Model, system and skills need creation-time overrides; `system.message` is the only mid-session system guidance.
- Session must be idle. If running, send `user.interrupt` alone and wait for idle. An open workflow run makes the update return 400 even when idle.

```python
client.beta.sessions.update(
    session.id,
    agent={
        "tools": [{"type": "agent_toolset_20260401"}, {"type": "mcp_toolset", "mcp_server_name": "linear"}],
        "mcp_servers": [{"type": "url", "name": "linear", "url": "https://mcp.linear.app/sse"}],
    },
)
```

### Budget

- A session created with a budget accepts replacing `budget.max_list_cost` (must be strictly greater than consumed list cost) or removal with `budget: null` (Python `budget=None`). Either automatically resumes paused work.
- Removal is one-way. You cannot add a budget to a session created without one, or re-add a removed one.
- One session budget is shared across all threads; each thread's cost is priced at that thread's own model.

### Archive vs delete

- A running session can be neither archived nor deleted: send `user.interrupt` alone, wait for idle. Open workflow runs can cause 400 or silently end the run.
- Archive preserves history and blocks new events. Delete is permanent: removes record, events, sandbox, and session-produced files. Vaults, memory stores, skills, environments, agents and Files-API uploads survive.
- Download outputs first; they can take seconds to appear after idle.
- Sandbox state is preserved only 30 days after sandbox creation; activity does not extend it. After that a resumed session gets a fresh sandbox (installed packages and files gone), so write deliverables to outputs earlier. Conversation history persists until the session is deleted.

### Session list pagination

`GET /v1/sessions` is cursor-paginated: pass `next_page` or `prev_page` as `page`. Params: `limit`, `page`, `order` (`asc`|`desc`, default `desc`, by creation time), `agent_id`. `order` is encoded in the cursor: reusing a cursor with a different `order`, or a `created_at` filter that excludes its position, returns 400. Other filters and `limit` may change between pages.

## Threads (multiagent)

- Max 25 child threads per session. Idle threads count until archived. Exempt: primary thread, advisor consultation threads, workflow-run threads. Archive finished subagent threads (only when idle; interrupt a running one first).

```python
client.beta.sessions.events.send(session.id, events=[{"type": "user.interrupt", "session_thread_id": thread.id}])
archived = client.beta.sessions.threads.archive(thread.id, session_id=session.id)
```

- `user.interrupt` with `session_thread_id` stops one thread; omitting it interrupts every non-archived thread including the primary. An interrupted child sends no report to the primary, which will not start another turn until another message arrives. Interrupting an idle child (`end_turn` or `budget_reached`) is a no-op; naming a terminated thread returns 400.
- Subagent confirmation and custom tool requests are cross-posted to the primary thread with `session_thread_id`; reply there and the server routes it. Match duplicate responses on `type` + `tool_use_id` (not `id`).
- A subagent's `session.thread_status_idle` can arrive before the `agent.tool_use` event it lists, so confirming by `stop_reason.event_ids` can 400. Instead answer each call whose `evaluated_permission` is `ask` when its own event arrives.
- Under `auto`, denied calls are not cross-posted and appear only on the subagent's thread stream.
- Thread streams do not replay, and right after `session.thread_created` a run thread's event list can be empty. Open `.../threads/{thread_id}/stream` first, then list `.../threads/{thread_id}/events`, skip streamed events whose `id` the list returned.

## Webhooks

- Use instead of holding SSE streams or polling long jobs. Payload carries only type and id: `{type:"event", id:"whe_...", created_at, data:{type, id, organization_id, workspace_id}}`. Fetch the resource with GET.
- Covers session idle, budget reached, thread events, and vault/agent/deployment/environment/memory_store lifecycle. `session.budget_reached` fires at most once per budget value.
- Webhook names differ from stream names: stream `session.status_idle` = webhook `session.status_idled`; stream `session.status_running` = webhook `session.status_run_started` (fires on every transition to running). Others: `session.status_rescheduled`, `session.status_terminated`, `session.thread_idled`, `session.thread_terminated`, `session.outcome_evaluation_ended`. Subscribing to the stream name never matches.

### Webhook gotchas (lossy)

- At-least-once, at most 3 attempts per endpoint/event, jittered exponential backoff 5-120 s, then the event is dropped with no signal and no queue.
- Order not guaranteed (`.deleted` can precede `.archived`). Events emitted while not subscribed are never backfilled.
- Deduplicate on top-level `event.id` (same as `webhook-id` header); drive state by fetching the resource; reconcile via list/get. `webhook-timestamp` is regenerated per retry; use `created_at` for event time.
- Endpoint must be HTTPS, port 443, publicly resolvable hostname. A 3xx disables the endpoint on the first attempt (redirects never followed); a non-public IP disables it immediately; sustained failures disable it. Events during the disabled period are not replayed. Moving an endpoint needs a new endpoint with a new signing secret.
- Signing secret: 32-byte `whsec_` prefix, shown once; env `ANTHROPIC_WEBHOOK_SIGNING_KEY`. Headers: `webhook-id`, `webhook-timestamp`, `webhook-signature`. `unwrap()` rejects payloads older than 5 minutes. Return any 2xx.

```python
event = client.beta.webhooks.unwrap(
    request.get_data(as_text=True),
    headers=dict(request.headers),
)
if event.data.type == "session.status_idled":
    print("session idled:", event.data.id)
```

## Vaults and credentials

- Per-end-user credentials referenced at session creation via `vault_ids`. Types: `mcp_oauth` and `static_bearer` (keyed by `mcp_server_url`), `environment_variable` (keyed by `secret_name`).
- Max 20 credentials per vault. Key unique among active credentials (409 on duplicate), immutable (archive and recreate to change). First vault with a matching credential wins. Vaults are workspace-scoped: any workspace API key can reference them. Archive purges secrets, keeps the record; delete is hard.

```python
session = client.beta.sessions.create(
    agent=agent.id,
    environment_id=environment.id,
    vault_ids=[vault.id],
)
```

### Environment-variable credentials

- Stored in the sandbox as an opaque placeholder swapped for the real secret at egress; the agent never sees it. Restrict with `networking.allowed_hosts` (type `limited`) and enable only `injection_location {header: true}`. The domain must also be allowed at environment level.
- `injection_location` on create: omit the object = both header and body enabled; provide it and omitted fields default to false; both false or explicit null = 400. Console-created credentials are header-only.
- Placeholders in a disabled location or uncovered host are sent literally to the third party (symptom: auth errors showing a placeholder string). Clients that sign requests with the secret (SigV4) or validate key format at startup break.
- Substitution is outbound only. If a client uses the secret to fetch a session token (OAuth client-credentials), the token returns to the sandbox unredacted: do the exchange yourself and store the token in the vault.
- Not supported with self-hosted sandboxes; run your own egress proxy.

```yaml
auth:
  type: environment_variable
  secret_name: NOTION_API_KEY
  secret_value: ntn_your-secret-here
  injection_location:
    header: true
  networking:
    type: limited
    allowed_hosts: [api.notion.com]
```

### Rotation, refresh, validation

- Credentials are re-resolved periodically: rotation, archival, deletion and `injection_location` updates take effect in running sessions without restart.
- `mcp_oauth` with a `refresh` block refreshes automatically; `refresh.token_endpoint` is immutable. `refresh.token_endpoint_auth.type` in `none`, `client_secret_basic`, `client_secret_post`.
- Credentials are not validated until runtime. Subscribe to `vault_credential.refresh_failed` and call `POST /v1/vaults/{vault_id}/credentials/{credential_id}/mcp_oauth_validate`: `valid`; `invalid` (grant gone or refresh rejected with 4xx: re-authorize the user); `unknown` (transient, retry).

```python
validation = client.beta.vaults.credentials.mcp_oauth_validate(
    credential.id,
    vault_id=vault.id,
)
print(validation.status)  # "valid", "invalid", or "unknown"
```

## MCP connector

- Declare on the agent: `mcp_servers[]` with `type: url`, unique `name` (1-255 chars), `url` (up to 2,048 chars); max 20 servers. Each needs a matching `{type: mcp_toolset, mcp_server_name}` in `tools`. Unreferenced servers or dangling toolsets are rejected.
- Auth is supplied at session creation via `vault_ids`. Match is by normalized URL (case, default port, trailing slash ignored; path, subdomain, non-default port must match). No match = unauthenticated.
- Session creation does not validate connectivity or credentials. Failures surface only as `session.error` (`mcp_connection_failed_error` or `mcp_authentication_failed_error`); the connection retries on the next idle-to-running transition.
- With limited networking, a host outside `allowed_hosts` returns 400 unless `allow_mcp_servers` is true.
- Toolset default permission policy is `always_ask` (see Stalled sessions).

```yaml
mcp_servers:
  - type: url
    name: github
    url: https://api.githubcopilot.com/mcp/
tools:
  - type: agent_toolset_20260401
  - type: mcp_toolset
    mcp_server_name: github
```

### Limit tool exposure and output

- By default all tools a server exposes are enabled. Allowlist with `default_config.enabled: false` plus `configs[]` entries (`name`, `enabled`, `permission_policy` only). Keeps newly added server tools off, drops destructive ones (e.g. `delete_repository`), and reduces tool-definition context.
- MCP tool output over 100,000 characters (about 25,000 tokens) is written to a sandbox file; the model gets a truncated preview plus the path.

```json
{
  "type": "mcp_toolset",
  "mcp_server_name": "github",
  "default_config": { "enabled": false },
  "configs": [
    { "name": "get_issue", "enabled": true },
    { "name": "list_issues", "enabled": true }
  ]
}
```

## Web tool restrictions (`web_search`, `web_fetch`)

- On the `agent_toolset_20260401` entries (`configs[]`, name `web_search` or `web_fetch`) set `allowed_domains` or `blocked_domains`, never both (400 `invalid_request_error`: "Only one of allowed_domains or blocked_domains may be set").
- Each list: 1-64 domains, 1-255 chars each. Empty lists rejected (omit or null = no restriction). Duplicates rejected. A listed domain matches itself and all subdomains (`www.example.com` does not cover `example.com`).
- Format: plain ASCII hostnames; no scheme, port, wildcard, IP, bare TLD, single label, `localhost`/`.local`/`.internal`. `web_fetch` domains cannot carry a path.
- Other fields: `max_content_tokens` (`web_fetch`, positive int; caps page size in context), `user_location` (`web_search`). `max_uses`, `citations`, `cache_control` are unavailable on the toolset. Blocked calls return `url_not_allowed` with `is_error: true`.

```yaml
- type: web_search
  name: web_search
  allowed_domains: [docs.example.com, arxiv.org]
- type: web_fetch
  name: web_fetch
  blocked_domains: [ads.example.com]
  max_content_tokens: 50000
```

- Though both tools run on Anthropic's servers, in a cloud environment with limited networking the environment's `allowed_hosts` also applies: session create/update returns 400 if a web tool `allowed_domains` entry is outside `allowed_hosts`. Org Console web search/fetch settings also apply; a fetch URL (and any redirect target) must pass org and per-tool lists.
- Multiagent: combined `allowed_domains` is an intersection (all lists must cover a host); `blocked_domains` add up. If the intersection is empty every call fails with `url_not_allowed` ("no domain is permitted") while the tool stays enabled. Subagent lists can only narrow. Update lists mid-session via session tools update (a subagent's own lists are unchanged).

## Cost and usage levers (summary)

- Use webhooks, not polling or held streams, for long jobs; dedupe on `event.id` and reconcile by GET.
- Answer tool confirmations promptly; set permission policies for unattended MCP use so sessions do not sit idle.
- Interrupt and redirect a wrong-path agent instead of letting it burn tokens.
- Allowlist MCP tools and cap `web_fetch` with `max_content_tokens` and domain lists.
- Archive idle child threads to stay under the 25-thread cap; one shared budget covers all threads.
- Cap sessions with `budget.max_list_cost` at creation (cannot be added later).

## Disputed or unverified

None. All claims in this file are single-reader (reader-only) and low risk, not independently double-checked. Re-check against the source pages before relying on exact limits (25 threads, 20 credentials, 20 servers, 64 domains, 30-day sandbox, 100,000-char MCP output, 3 webhook attempts, supported-model list for `system.message`).

## Sources

- https://platform.claude.com/docs/en/managed-agents/events-and-streaming
- https://platform.claude.com/docs/en/managed-agents/event-deltas
- https://platform.claude.com/docs/en/managed-agents/session-operations
- https://platform.claude.com/docs/en/managed-agents/session-threads
- https://platform.claude.com/docs/en/managed-agents/webhooks
- https://platform.claude.com/docs/en/managed-agents/vaults
- https://platform.claude.com/docs/en/managed-agents/mcp-connector
- https://platform.claude.com/docs/en/managed-agents/tools-web-restrictions
