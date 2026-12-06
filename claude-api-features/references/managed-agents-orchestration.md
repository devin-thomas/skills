# managed agents orchestration: Claude API features

Built from the Claude docs on 2026-11-17. Each card was checked against its docs page by three Haiku verifiers, and fields they disagreed on were decided by Sonnet. Unstable features (beta, preview, Managed Agents) were read by Sonnet.

## Feature index

| Feature | Status | Enable | Use when |
| --- | --- | --- | --- |
| Dreams (Managed Agents memory curation) | research preview (Claude API only; | client.beta.dreams.create(inputs=[{"type":"memory_store","memory_store_id":...},{"type":"sessions",... | Agent memory store has accumulated duplicates, contradictions or stale entries after many sessions |
| Event deltas | beta. | Add the event_deltas[] query param to the stream request, repeated once per event type (values: age... | Chat UI over a Managed Agents session where users wait for buffered agent.message events with no visible progress |
| Multiagent orchestration (Managed Agents) | beta. | Agent definition: `multiagent={"type": "multiagent_20261001"}`. | Work with many independent pieces (audits, migrations, reviewing hundreds of documents, cross-checking many sources) that should run in para |
| Dynamic workflows (Managed Agents workflow runs) | beta. | Set the `workflows` setting in the agent's `multiagent` block (optional `predefined_agents` list in... | Task too large for one conversation, e.g. review/classify hundreds of documents (example: 300 contracts for a change-of-control clause) |
| Session threads (Managed Agents) | beta; | Send header managed-agents-2026-04-01; | Multiagent session where you need to see what one subagent is doing or reasoning |
| Outcomes (Managed Agents) | beta. | Send a user.define_outcome event to a session (client.beta.sessions.events.send) with description, ... | You want an agent to keep iterating on a deliverable (xlsx model, report, code artifact) until it meets a checkable quality bar. |
| Scheduled deployments | beta; | client.beta.deployments.create(name=, agent=agent.id, environment_id=, initial_events=[user.message... | Agent work needs to run on a recurring cadence (weekly compliance scan, nightly report) without a client kicking it off |
| Webhooks (Managed Agents) | beta. | Register an endpoint in Claude Console (platform.claude.com/settings/workspaces/default/webhooks): ... | You poll GET /v1/sessions to detect idle, finished or terminated sessions |

## Dreams (Managed Agents memory curation)

Docs page: managed-agents/dreams (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

research preview (Claude API only; request access via form). Requires beta headers managed-agents-2026-04-01 AND dreaming-2026-04-21; dream endpoints need dreaming-2026-04-21 (managed-agents-2026-04-01 alone does not grant access). Session calls use managed-agents-2026-04-01, memory store calls use agent-memory-2026-07-22; the SDK sets the right header per call. Dates beyond header names not stated in docs.

Claude API: research preview. Bedrock, Vertex/Google Cloud, Foundry, Claude Platform on AWS: not stated in docs (only Claude API listed). ZDR: not eligible (except self-hosted Managed Agents; transcripts persist until deleted). HIPAA: not eligible.

### What it does

A dream is an asynchronous job that reads an existing memory store plus 1-100 past session transcripts and writes a new, reorganized output memory store (duplicates merged, stale entries replaced, insights surfaced). The input store is never modified.

### Enable

client.beta.dreams.create(inputs=[{"type":"memory_store","memory_store_id":...},{"type":"sessions","session_ids":[...]}], model="claude-opus-5-5", instructions="...") ; CLI: ant beta:dreams create

### Models

claude-fable-5-2, claude-fable-5-1, claude-fable-5, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-opus-4-8, claude-opus-4-7, claude-sonnet-4-6 (model you pass runs the pipeline; haiku not listed)

### Cost impact

Standard API token rates for the selected model, no extra per-use charge stated; the resource's usage object (input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens) reports exact totals. Cost scales roughly linearly with number and length of input sessions; start with a small batch.

### Limits

- 1 to 100 sessions per dream
- list: limit default 20, max 100
- Runtime typically minutes to a few hours (scales with transcript count); a timeout error exists, exact budget not stated in docs
- Input memory store size limit exists (input_memory_store_too_large); number not stated in docs
- Default rate limits on dream creation during preview; contact support for more

### Cannot combine with

- Archiving or deleting the input memory store mid-run fails the dream with error.type input_memory_store_unavailable
- Deleting an input session mid-run fails the dream with input_session_unavailable
- Archiving a pending/running dream returns 400 (cancel first)
- Canceling a completed or failed dream returns 400 (canceled is idempotent no-op)
- No unarchive for dreams
- Not usable under ZDR or HIPAA
- Imperative line-level instructions (change sentence X to Y) generally produce no change

### Gotchas

- Wrong/missing header: managed-agents-2026-04-01 alone does not grant dream access; need dreaming-2026-04-21
- Output is a separate new store; attach output_store_id (from dream.outputs entry with type memory_store) to future sessions yourself, or delete/archive it to discard
- outputs can be an empty array while status is running (store appears shortly after clone of input); read it only after completed
- failed or canceled leaves a partial output store that persists and must be cleaned up via Memory Stores API
- usage may keep updating a few seconds after cancel
- instructions steer synthesis only (focus areas, preserve, conventions); for targeted edits use the Memory Stores API on the output store
- Archiving a dream does not touch its output store
- Poll retrieve until status leaves pending/running; running dream exposes session_id whose events can be streamed; that session is archived at terminal state
- No existing store: create an empty memory store first and pass it as input
- Error types: timeout, internal_error, memory_store_org_limit_exceeded, input_memory_store_too_large (non-exhaustive)

### Use when

- Agent memory store has accumulated duplicates, contradictions or stale entries after many sessions
- Want to fold insights from past session transcripts into long-term memory
- Memory recall quality degrades or store is bloated and you want a reviewable cleanup without touching the original
- Periodic memory consolidation job over recent sessions
- You have only session transcripts and want to bootstrap a memory store (use an empty store as input)

### Not when

- Targeted edits to individual memories: use the Memory Stores API directly on the store
- You need control over when it runs, which transcripts are read and what happens to them: use the Cookbook recipe 'Dreaming with a dynamic workflow' (custom prompts and models)
- ZDR or HIPAA workloads, or non-Claude-API platforms

### Example

```python
import anthropic
client = anthropic.Anthropic()

dream = client.beta.dreams.create(
    inputs=[
        {"type": "memory_store", "memory_store_id": store_id},
        {"type": "sessions", "session_ids": [session_a, session_b]},
    ],
    model="claude-opus-5-5",
    instructions="Focus on coding-style preferences; ignore one-off debugging notes.",
)
while dream.status in ("pending", "running"):
    time.sleep(10)
    dream = client.beta.dreams.retrieve(dream.id)
output_store_id = next(
    o.memory_store_id for o in dream.outputs if o.type == "memory_store"
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/dreams (lines 1-30 (frontmatter), 31-60 (how it works), 61-125 (create/instructions), 126-170 (progress/lifecycle), 171-225 (use output/cancel/archive/list), 226-260 (errors/billing/limits), 261-311 (availability/headers/ZDR))


## Event deltas

Docs page: managed-agents/event-deltas (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Required beta header: managed-agents-2026-04-01. Beta on Claude API, Claude Platform on AWS, and Claude Models on Google Cloud (Anthropic managed); no platform differences stated.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock, Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents). HIPAA: not eligible.

### What it does

Live previews of the agent's response text on a Managed Agents session event stream while the model is still generating it. The buffered agent.message stays the authoritative record; previews are a best-effort display aid.

### Enable

Add the event_deltas[] query param to the stream request, repeated once per event type (values: agent.message, agent.thinking). SDK: event_deltas=["agent.message"]; CLI: --event-delta agent.message. Send the managed-agents beta header.

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Availability section: "beta on every model".

### Cost impact

Not stated in docs.

### Limits

- event_deltas[] accepts at most 100 values; more returns 400
- Accepted values only agent.message and agent.thinking; any other value returns 400

### Cannot combine with

- Wire format differs from Messages API streaming: single event_start then event_delta only; no per-content-block start/stop and no stop event; delta type is content_delta, not content_block_delta. Messages API accumulator code does not carry over unchanged.
- agent.thinking previews give only event_start; no event_delta follows and the buffered agent.thinking carries no thinking content
- Tool use, tool results and MCP results are never previewed
- Child thread previews are never cross-posted to the session-level stream
- No /threads/{thread_id}/events/stream endpoint exists; /events/stream is session level only

### Gotchas

- Opt-in is per stream connection, not per session; a stream without event_deltas[] shows only buffered events
- Previews are best effort: deltas may be shed under load, leaving a contiguous prefix of the text; never treat accumulated text as final
- No replay on reconnect; a connection opened mid-request gets no deltas for that in-flight event. On drop, reopen the stream and list event history to get the buffered agent.message
- event_start/event_delta are never persisted and do not appear in GET /v1/sessions/{session_id}/events history
- event_start and event_delta have no id or processed_at; link them via event_id (matches event_start.event.id and the buffered agent.message id)
- On agent.message, discard the preview and render the buffered content; on span.model_request_end close any unreconciled preview (buffered event may never arrive on error or interrupt)
- Key preview text by (event_id, delta.index); Python, TypeScript and PHP SDK helpers do not key by event id, so keep that map yourself (Go, Java, Ruby, C# helpers do)
- To see a subagent's text, open that subagent's own thread stream (child threads have non-null parent_thread_id); run one accumulator per connection
- Quote the URL in shells because [] is a glob, or percent-encode as %5B%5D
- 404 on stream URL can mean no managed-agents beta header; thread endpoints are beta-gated

### Use when

- Chat UI over a Managed Agents session where users wait for buffered agent.message events with no visible progress
- You want typewriter-style streaming of the agent's reply text
- You need to show that the model is thinking (agent.thinking event_start signal)
- Multiagent session where you want to watch a subagent's text live via its thread stream
- Reading GET /v1/sessions/{session_id}/events/stream and seeing only whole messages after each model request completes

### Not when

- You need a complete, authoritative or persisted transcript: use the buffered agent.message events and event history
- You want previews of tool use, tool results or MCP results: not supported
- You want token streaming on the plain Messages API: use Streaming messages (build-with-claude/streaming), a different wire format
- You need ZDR or HIPAA: Managed Agents is not eligible

### Example

```python
import anthropic
client = anthropic.Anthropic()

previews = {}
with client.beta.sessions.events.stream(
    session.id, event_deltas=["agent.message"]
) as stream:
    client.beta.sessions.events.send(
        session.id,
        events=[{"type": "user.message",
                 "content": [{"type": "text", "text": "Describe the repo in one sentence."}]}],
    )
    for event in stream:
        match event.type:
            case "event_start":
                snapshot = accumulate_managed_agents_event(None, event)
                if snapshot is not None:
                    previews[event.event.id] = snapshot
            case "event_delta":
                preview = accumulate_managed_agents_event(previews.get(event.event_id), event)
                if preview is not None:
                    previews[event.event_id] = preview
            case "agent.message":
                previews.pop(event.id, None)  # buffered event is the record
            case "span.model_request_end":
                previews.clear()
            case "session.status_idle":
                break
```

### Source

https://platform.claude.com/docs/en/managed-agents/event-deltas (lines L39-L47 opt-in and 400s; L49-L96 event shapes and wire-format note; L98-L135 reconcile and guarantees; L137-L196 SDK helper and snippet; L198-L250 thread streams; L252-L259 limitations; L261-L268 troubleshooting; L284-L321 availability, beta header, data handling)


## Multiagent orchestration (Managed Agents)

Docs page: managed-agents/multiagent-orchestration (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Required beta header: `managed-agents-2026-04-01`. Beta on Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); no platform differences stated. Bedrock, Foundry, Vertex: not stated in docs.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. ZDR: not eligible, except self-hosted Managed Agents (transcripts persist until you delete them). HIPAA: not eligible. Bedrock, Foundry: not stated in docs. Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

Lets the agent of a Managed Agents session hand work to other agents: persistent subagents in their own session threads, dynamic workflows (agent-written programs run server-side as background workflow runs), or a consulted advisor model. Configured through the `multiagent` block of the agent definition.

### Enable

Agent definition: `multiagent={"type": "multiagent_20261001"}`. `subagents` and `workflows` default to enabled; `advisor` is disabled by default (enable with `"advisor": {"type": "enabled", "model": "<id>"}`). Predefined agents go in `subagents.predefined_agents` / `workflows.predefined_agents`. CLI: `ant apply`. The older `coordinator` type is still accepted (subagents and advisor only).

### Models

Page says beta on every model. Supported list: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Advisor: advisor model must meet a minimum capability level and the agent's own model must not be more capable than its advisor (equal is fine); see the advisor tool model-compatibility table.

### Cost impact

No separate fee stated. Every agent in a subagent set or workflow run uses its own tokens. Advisor consultations are billed at the advisor model's rates (counted at advisor list price against a session budget); each consultation sends the primary thread's conversation so far, so late-session consultations cost more input tokens. Set a session budget at session creation to cap spend, runs included. Advisor prompt caching is automatic.

### Limits

- Delegation is one level deep (an agent with `multiagent` set cannot be listed as a subagent or workflow agent; 400 error)
- Max 25 child threads per session at a time, idle ones included (advisor threads and workflow-run threads do not count)
- Up to 20 unique agents in `subagents.predefined_agents`, and separately up to 20 in `workflows.predefined_agents`
- Advisor setting has exactly two fields: `type` and `model` (no `max_uses`, `max_tokens`, `caching`)
- Session budget can only be set at session creation, not added later

### Cannot combine with

- Listing an agent that has `multiagent` set as a subagent / workflow agent: 400 validation error
- Disabling `inline_agents` with an empty `predefined_agents` list: 400 error
- Mismatched `inference_geo` between the agent and any listed agent (either list): 400 validation error, checked on save and on session-create overrides
- Custom tool name starting with `ant__` (reserved prefix): update fails with 400 and new sessions are refused with 400 until renamed
- Listing an agent literally named `anthropic.advisor` while advisor is enabled: 400
- Invalid advisor/agent model pairing: 400 on save and on session create; later invalid consultation fails but session continues
- Limited environment: session create fails with 400 if any agent (or listed agent) declares an MCP server whose host is not in `allowed_hosts`, unless `allow_mcp_servers` is true
- Advisor cannot be listed in `predefined_agents`; `send_to_agent`/`list_agents` do not reach it; subagents cannot consult it

### Gotchas

- Predefined agent references are pinned at create/update time (to latest version if `version` omitted) and do not pick up later agent updates; re-send the list to bump versions
- `subagents.predefined_agents` and `workflows.predefined_agents` are separate lists; both empty by default; an agent in one is not in the other
- Inline agents are on by default under both settings; an inline agent has no definition so it uses the session agent's model, tools, MCP servers and skills (you cannot limit its MCP access); a workflow's inline agents use the session agent's model, so use predefined agents in `workflows.predefined_agents` for other models
- Update semantics: omitted fields keep stored values; `null` resets to default (workflows/subagents null = enabled); a sent `predefined_agents` list replaces the stored one; each object needs `type`; enabled `advisor` needs `model`
- Migrating from `coordinator` replaces the whole `multiagent` block: resend subagent list and advisor or they reset (empty list, advisor disabled); also workflows and inline agents become enabled by default
- Changing the agent does not change existing sessions (setting copied at session creation)
- MCP servers are agent-scoped but vault credentials are session-scoped: `vault_ids` apply to every thread; include a credential for every MCP server used by all agents; credential `mcp_server_url` must match the agent's `mcp_servers[].url` (normalized: host case, default port, trailing slash ignored; different path/subdomain/non-default port does not match)
- All agents share the same sandbox, filesystem and vault credentials, but each has its own context-isolated thread
- Workflow runs: the agent cannot send follow-ups to a run's threads; the server archives each by end of run. Subagent threads persist until archived and accept follow-ups
- No approval step before a run starts; a system-prompt 'plan first, wait for go-ahead' is not enforced. Permission policies apply to tools run's agents call, not to starting the run
- Runs pause at the session budget and resume when it is raised or removed, unless an interrupt also paused them
- Advisor advice can be a `[{"type": "redacted"}]` placeholder on the client (newest Opus advisors return redacted; Opus 4.8 returns plaintext); handle both `text` and `redacted` blocks; the agent still reads the full advice server-side
- Advisor thread idle/terminated events may arrive before the advice delivery event (`agent.thread_message_received`); do not use them as a signal that the advice arrived
- Failed or interrupted advisor consultation never fails the turn; session-level `user.interrupt` terminates it with no advice; interrupt with the advisor thread's `session_thread_id` abandons only that consultation
- Advisor defaults leave subagents and workflows enabled; set both to `{"type": "disabled"}` for advisor-only agents
- Turning workflows off: `{"type": "disabled"}` stays off until an update re-enables; to get workflows only, also set `subagents` to disabled

### Use when

- Work with many independent pieces (audits, migrations, reviewing hundreds of documents, cross-checking many sources) that should run in parallel: use dynamic workflows
- One agent should follow up with a specialist after it reports, or you need specialist agents with their own system prompts, tools and MCP servers: use subagents
- A long single-agent task that could finish sooner by fanning out subtasks with isolated context
- One agent should do the work but needs a stronger model's judgment at key moments (planning, unblocking, final review): use advisor
- You want security / documentation / test-writing specialists instead of one agent loaded with every capability
- Moving an existing `coordinator`-type agent to also start workflow runs or define subagents itself

### Not when

- Small tasks (one or two items): the agent should do them itself without a run (docs' own contract-review prompt says so); every agent uses tokens
- You need nested delegation deeper than one level: not supported
- You need ZDR or HIPAA: not eligible (except self-hosted Managed Agents for ZDR)
- Single Messages API call wanting an advisor: use the advisor server tool on the Messages API instead (different config and delivery)

### Example

```python
import anthropic
client = anthropic.Anthropic()

lead_agent = client.beta.agents.create(
    name="Engineering Lead",
    model="claude-opus-5-5",
    system="You coordinate engineering work. Delegate code review to the reviewer agent and test writing to the test agent.",
    tools=[
        {"type": "agent_toolset_20260401"},
    ],
    multiagent={
        "type": "multiagent_20261001",
        "subagents": {
            "type": "enabled",
            "predefined_agents": [
                {"type": "agent", "id": reviewer_agent.id},
                {"type": "agent", "id": test_writer_agent.id},
            ],
        },
    },
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/multiagent-orchestration (lines 1-40 (frontmatter: status, header, models, platforms, ZDR); 44-135 (approaches, multiagent block, predefined/inline); 137-330 (subagents, rules, limits, MCP/vault); 338-470 (dynamic workflows, update semantics, budget); 480-570 (advisor); 570-620 (coordinator migration); 620-654 (availability, headers, data handling))


## Dynamic workflows (Managed Agents workflow runs)

Docs page: managed-agents/workflow-runs (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

beta. Required beta header managed-agents-2026-04-01. Beta on Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); no platform differences stated. Not eligible for ZDR (except self-hosted Managed Agents) or HIPAA.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock, Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents). HIPAA: not eligible. Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

The session's agent writes a program (a workflow) that fans out many agents in session threads, passes results between them and combines them, executing server-side as a background "workflow run". You follow runs through workflow_run.* events on the session event stream.

### Enable

Set the `workflows` setting in the agent's `multiagent` block (optional `predefined_agents` list inside `workflows`). Exact value shape not stated on this page (see multiagent-orchestration#turn-on-dynamic-workflows). Send header managed-agents-2026-04-01.

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Availability text: "beta on every model".

### Cost impact

A run has no price of its own. Its agents' tokens bill like the session's other tokens at each model's rates and count toward the session budget. At the budget all open runs pause (session idle with budget_reached); each working thread finishes its in-flight request, so the budget can be passed by one request per working thread.

### Limits

- 64 threads working at once in one run (not guaranteed by API)
- 1,000 agents a workflow may start over a run's life (more -> thread_limit_error); retries on new threads can push thread count above 1,000
- Run lifetime: 24 hours by default, or the lifetime the agent sets (then timeout_error)
- 10 open runs at once per session by default (idle runs count); beyond that workflow_run.error with error.type max_workflow_runs_error
- Run/phase name truncated to 64 characters; description to 256 characters
- Only the primary-thread agent starts runs; runs do not nest
- Run threads are exempt from the session's child-thread limit

### Cannot combine with

- Archive/delete session while a run is open: may return 400 with error.details.error_code "workflow_run_open" (might also succeed, which ends runs with {"type":"stopped"})
- Archive one of a run's threads while run open: 400 workflow_run_open
- Update session's `agent` while any run is open (even paused): 400 workflow_run_open; a request that also sends other fields such as `budget` is rejected whole
- user.message while session idle with requires_action or budget_reached: 400 (answer tool calls / raise or remove budget first)
- Defined outcomes: no evaluation starts while a run is open
- Webhooks: run events do not trigger webhooks (thread webhooks fire as for any child thread)
- You cannot stop a run thread by ID; no client event ends a run
- ZDR and HIPAA not eligible

### Gotchas

- No approval step: the agent starts a run in the same turn it writes the workflow. To review first, tell the agent to describe the run and wait for approval
- Run can end result {"type":"completed"} even if threads failed or could not be created; check each thread's events
- Session idle does not mean done. Done = every seen workflow_run.created has workflow_run.status_ended AND a later session.status_idle with stop_reason end_turn not caused by your interrupt
- Stream does not replay missed events: after reconnect, rebuild state by listing events with a types filter and paging next_page
- Run events appear on the primary thread stream only; thread message events stay on each thread's own stream; no field says which phase a thread belongs to
- workflow_run.phase_ended does not say whether the phase's work completed. Both phase events carry workflow_run_phase_id, and phase_ended also carries phase_started_id (the id of the start event it closes); neither has the phase name, so look it up by workflow_run_phase_id in phases of workflow_run.created
- user.interrupt stops the agent's turn but ends no run; paused runs keep their lifetime clock and can end with timeout_error; ask the agent to stop runs via user.message ({"type":"stopped"})
- Time a run waits on your client counts toward its lifetime; answer agent.custom_tool_use / confirmations immediately (answers arrive on primary stream with session_thread_id); late answers after thread archive are refused with 400
- A run can create more than one thread for the same work (failed agent retried once on a new thread): make tools idempotent
- retries_exhausted idle: a run may still be running; if run ended and agent has not read result, server starts a new turn on its own
- Session `running` even when no thread is working while a run runs; the agent can start a new run after reading a result, so re-check
- Run name/description are model-written text and may echo your request
- You cannot see the workflow code; ask the agent to print it after the run ends and session is idle
- Auto-allow branches in your tool-confirmation handler turn always_ask into always allow
- Org-wide per-minute server limit stops a thread with a session.error naming a rate limit; wait a minute; polling reads count toward Managed Agents read rate limit, so stream instead
- Sibling session.error (model_rate_limited_error/model_overloaded_error) with retry_status exhausted -> thread fails -> run ends program_error without naming cause

### Use when

- Task too large for one conversation, e.g. review/classify hundreds of documents (example: 300 contracts for a change-of-control clause)
- Need fan-out of many parallel agents with results combined in a later phase
- Need draft-review-revise loops repeated until a check passes or a round cap
- Want server-side background orchestration that keeps running while the agent ends its turn
- Context overflow or serial-loop slowness in a single-agent session over many items

### Not when

- Small tasks that fit one conversation (a single agent is enough)
- Fixed, hand-written orchestration with known subagents: see multiagent orchestration / session threads (not detailed on this page)
- Workloads needing ZDR or HIPAA (not eligible)

### Example

```python
import anthropic
client = anthropic.Anthropic()

open_runs: dict[str, str] = {}  # workflow_run_id -> run name
phase_names: dict[tuple[str, str], str] = {}  # (run ID, phase ID) -> phase name

# Open the stream first, then send the user message
with client.beta.sessions.events.stream(session_id) as stream:
    client.beta.sessions.events.send(
        session_id,
        events=[
            {
                "type": "user.message",
                "content": [
                    {
                        "type": "text",
                        "text": "Which contracts in /contracts have a change-of-control clause?",
                    },
                ],
            },
        ],
    )

    for event in stream:
        match event.type:
            case "workflow_run.created":
                open_runs[event.workflow_run_id] = event.name
                for phase in event.phases:
                    phase_names[event.workflow_run_id, phase.id] = phase.name
                print(f"Run started: {event.name}")
            case "workflow_run.phase_started":
                phase_id = event.workflow_run_phase_id
                key = (event.workflow_run_id, phase_id)
                print(f"  Phase: {phase_names.get(key, phase_id)}")
            case "workflow_run.status_ended":
                name = open_runs.pop(event.workflow_run_id, event.workflow_run_id)
                print(f"Run ended: {name} ({event.result.type})")
            case "agent.custom_tool_use":
                # Answer when the event arrives. A run's thread can wait on your
                # client while the session stays running.
                result = call_tool(event.name, event.input)
                try:
                    client.beta.sessions.events.send(
                        session_id,
                        events=[
                            {
                                "type": "user.custom_tool_result",
                                "custom_tool_use_id": event.id,
                                "content": [{"type": "text", "text": result}],
                            },
                        ],
                    )
                except anthropic.BadRequestError as error:
                    # The server refuses a result that comes too late, after it
                    # archived the call's thread. Keep following the run.
                    print(f"  Answer to {event.name} refused: {error.message}")
            case "session.status_idle":
                # Done when every run has ended and the agent has finished its turn
                if not open_runs and event.stop_reason.type == "end_turn":
                    break
                # An idle with requires_action waits on your client, so keep reading.
                # On any other stop reason, print it and stop.
                if event.stop_reason.type not in ("end_turn", "requires_action"):
                    print(f"Session idle: {event.stop_reason.type}")
                    break
            case "session.status_terminated":
                break
```

### Source

https://platform.claude.com/docs/en/managed-agents/workflow-runs (lines 1-37 (frontmatter), 44-70 (how it works), 72-157 (states, run events, results), 158-177 (threads), 178-189 (done), 190-282 (follow a run), 283-304 (interrupt, open-run requests), 305-352 (cost, limits), 353-388 (availability))


## Session threads (Managed Agents)

Docs page: managed-agents/session-threads (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta; header managed-agents-2026-04-01. Beta on Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); no per-platform differences stated. Page notes "Always on" for Managed Agents.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock, Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents; transcripts persist until you delete them). HIPAA: not eligible. Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

In a multiagent session (or workflow run) each agent works in its own session thread. You can list, stream, interrupt and archive threads, and answer subagent tool-permission and custom-tool requests that are cross-posted to the primary thread.

### Enable

Send header managed-agents-2026-04-01; use client.beta.sessions.threads.list/archive, client.beta.sessions.threads.events.stream/list, and user.interrupt with session_thread_id. CLI: ant beta:sessions:threads ...

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929 ("beta on every model").

### Cost impact

No separate charge stated. Session budget is one shared cap across all threads; threads pause independently as the cap is reached, and each thread's cost is priced at that thread's own served model.

### Limits

- At most 25 child threads per session at a time; idle threads count until archived
- Primary thread does not count toward the 25
- Advisor consultation threads and workflow-run threads are exempt from the 25 limit

### Cannot combine with

- Interrupt naming a terminated thread: 400 error
- user.tool_confirmation for a call whose agent.tool_use/agent.mcp_tool_use event has not yet arrived can return 400
- Archiving a running thread fails (only idle threads can be archived); interrupt first
- Cannot archive a workflow run's threads while the run is open (the server archives them itself)
- Not eligible for ZDR (except self-hosted) or HIPAA

### Gotchas

- Omitting session_thread_id on user.interrupt interrupts EVERY non-archived thread, including the primary
- Interrupt does not end a workflow run; naming a run's thread stops nothing; do not rely on it closing a run thread's pending tool calls
- Interrupt on a child blocked on requires_action closes pending calls with error 'Tool execution was interrupted before completion. Please retry.' and re-emits session.thread_status_idle with stop_reason end_turn without sampling the model; on a child idle with end_turn or budget_reached it is a no-op
- An interrupted child does not send the primary agent its end-of-turn report, so the primary agent that waits on it will not start another turn until a user.message or another thread's report arrives
- Primary stream /v1/sessions/{id}/events/stream is only a condensed view (start and end of subagent work plus blocking events such as tool permission requests and custom tool calls that need your client, which are cross-posted); other subagent reasoning and tool calls are only on /v1/sessions/{id}/threads/{thread_id}/stream
- Thread streams do not replay earlier events: open the stream first, then list events, and skip streamed events whose id the list returned (a new run thread's event list can be empty right after session.thread_created)
- Previews (event_deltas[]) of a child thread never appear on the session-level stream; open its own thread stream
- Subagent tool permission and custom tool requests are cross-posted to the primary thread with session_thread_id; match the primary and subagent copies of a response by type plus tool_use_id (or custom_tool_use_id), not by id
- A subagent's session.thread_status_idle can arrive before the tool-use events its stop_reason.event_ids lists; answer each call with evaluated_permission ask when its own event arrives
- Session status is idle only when no thread is running, so session.status_idle can arrive long after a subagent's call; send user.custom_tool_result as soon as agent.custom_tool_use arrives
- Under auto permissions, a denied subagent call is NOT cross-posted; it appears only on the subagent's own thread stream and the subagent keeps running
- Under auto, nothing in a subagent thread counts as user intent (the primary agent's messages to the subagent do not count)
- Idle threads keep occupying a slot of the 25 limit until archived; a thread waiting on requires_action counts as idle and can be archived directly
- Do not parse a workflow run thread's first agent.thread_message_received prompt text (not guaranteed); no event records the result a run thread returned to the workflow

### Use when

- Multiagent session where you need to see what one subagent is doing or reasoning
- Subagent is blocked on requires_action and your client must answer user.tool_confirmation or user.custom_tool_result
- Hitting the 25-child-thread limit with finished idle subagents (archive them)
- Need to stop one runaway subagent without killing the whole session (user.interrupt with session_thread_id)
- Need to list thread statuses (statuses[]=running&statuses[]=idle) or pull a complete per-agent history
- Primary stream shows only starts/ends of subagent work and you need the detail

### Not when

- Single-agent session with no subagents: use the ordinary session event stream
- Setting up delegation, advisors or subagents: see multiagent-orchestration
- Running dynamic workflows: see workflow-runs (interrupt and archive behave differently for run threads)

### Example

```python
import anthropic
client = anthropic.Anthropic()

for thread in client.beta.sessions.threads.list(session.id):
    agent = thread.agent
    label = agent.type if agent.type == "advisor" else agent.name
    print(f"[{label}] {thread.status}")

client.beta.sessions.events.send(
    session.id,
    events=[{"type": "user.interrupt", "session_thread_id": thread.id}],
)
archived = client.beta.sessions.threads.archive(thread.id, session_id=session.id)
print(archived.status, archived.archived_at)
```

### Source

https://platform.claude.com/docs/en/managed-agents/session-threads (lines 1-316 (frontmatter 1-40; threads/limit 42-60; list 62-82; interrupt 84-110; archive 112-150; primary events 152-175; thread events 177-235; permissions 237-300; availability 280-316))


## Outcomes (Managed Agents)

Docs page: managed-agents/define-outcomes (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta. Requires beta header managed-agents-2026-04-01. Beta on Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); the page's availability table says all supported platforms are beta.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Anthropic managed): beta. Bedrock, Foundry: not stated in docs. ZDR: not eligible, except self-hosted Managed Agents (sessions are stateful and transcripts persist until deleted). HIPAA: not eligible (applies to all Managed Agents sub-features). Endpoints: /v1/agents, /v1/sessions, /v1/environments.

### What it does

You give a Managed Agents session a target result and a markdown rubric. The harness provisions a separate-context grader that checks the agent's artifact against the rubric and feeds the feedback back until the outcome is met or iterations run out.

### Enable

Send a user.define_outcome event to a session (client.beta.sessions.events.send) with description, rubric ({type:"text",content} or {type:"file",file_id}) and optional max_iterations; or pass one in initial_events at session create.

### Models

"Outcomes are in beta on every model." Frontmatter lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

No per-use charge or price stated in docs. Grader runs consume tokens: span.outcome_evaluation_end carries a usage object (input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens). Each iteration adds agent revision work plus a grader evaluation; the docs state no exact numbers.

### Limits

- max_iterations: default 3, max 20
- Only one outcome at a time per session (chain by sending a new user.define_outcome after the terminal span.outcome_evaluation_end)
- Rubric is required
- iteration field is 0-indexed (0 = first evaluation)
- The agent writes output files to /mnt/session/outputs/ in the sandbox; retrieve them through the Files API by listing with the session ID as scope_id and downloading by file ID

### Cannot combine with

- Not eligible for ZDR (except self-hosted Managed Agents) or HIPAA.
- A second outcome cannot run concurrently with an active one. Sending one early is not stated in docs to raise an error.

### Gotchas

- The rubric is required. Vague criteria give noisy grading because each criterion is scored independently. Write explicit, gradeable criteria.
- The agent starts working as soon as user.define_outcome arrives; no extra user.message is needed.
- Result `failed` means the rubric does not apply to the deliverables (for example the description and rubric contradict each other), and the session goes idle.
- On `max_iterations_reached`, one final acknowledgment turn runs and then the session goes idle with no further evaluation. The outcome may be unmet.
- user.interrupt sets the result to `interrupted`, even if evaluation never started. In that case outcome_evaluation_start_id is an empty string.
- Listing session files with scope_id requires the managed-agents-2026-04-01 beta header on the files list request, so use client.beta.files.list(..., betas=[...]).
- Files can show up in the list a few seconds after the session goes idle. List again after a short delay.
- Poll GET /v1/sessions/{id}: outcome_evaluations[].result is pending, running or evaluating until an evaluation completes.
- The grader's reasoning is opaque; only heartbeats (span.outcome_evaluation_ongoing) and the final explanation are visible.
- After the final evaluation the session continues as a normal conversation. History of the prior outcome is retained.

### Use when

- You want an agent to keep iterating on a deliverable (xlsx model, report, code artifact) until it meets a checkable quality bar.
- You hand-write a generate, critique, regenerate loop around a managed session.
- Output quality is variable and you can express 'done' as a list of criteria.
- You want an independent evaluator with a separate context so the author agent does not grade itself.
- You want to reuse one rubric across many sessions, via a Files API upload.

### Not when

- You need a ZDR or HIPAA-compliant workload: Managed Agents Outcomes are not eligible.
- The task is a single-shot answer with no deliverable to grade; a plain session with user.message is enough.
- You cannot state gradeable criteria; refine the rubric first (give a known-good artifact and have Claude derive the rubric).

### Example

```python
import anthropic
client = anthropic.Anthropic()

session = client.beta.sessions.create(
    agent=agent.id,
    environment_id=environment.id,
    title="Financial analysis on Costco",
)

client.beta.sessions.events.send(
    session_id=session.id,
    events=[
        {
            "type": "user.define_outcome",
            "description": "Build a DCF model for Costco in .xlsx",
            "rubric": {"type": "text", "content": RUBRIC},
            # or: "rubric": {"type": "file", "file_id": rubric.id},
            "max_iterations": 5,  # optional; default 3, max 20
        }
    ],
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/define-outcomes (lines L1-45 (frontmatter: status, header, models, ZDR); L47-165 (rubric, define_outcome, max_iterations, initial_events, events); L167-250 (evaluation end results, status polling); L252-290 (deliverables, scope_id); L300-358 (availability, headers, ZDR/HIPAA))


## Scheduled deployments

Docs page: managed-agents/scheduled-deployments (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

beta; required beta header managed-agents-2026-04-01. Beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed).

Claude API: beta. Claude Platform on AWS: beta (agent needs execution_identity aws_role). Claude Models on Google Cloud (Anthropic managed): beta. Bedrock, Vertex, Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents). HIPAA: not eligible.

### What it does

A deployment lets a Managed Agents agent start sessions on its own on a cron schedule (minute granularity, IANA timezone). Each attempt is logged as a deployment run, with optional per-run budget, pause/unpause/archive and manual run.

### Enable

client.beta.deployments.create(name=, agent=agent.id, environment_id=, initial_events=[user.message or user.define_outcome], schedule={"type":"cron","expression":"0 20 * * 5","timezone":"America/New_York"}); or `ant apply deployment.md` (frontmatter + body becomes the user.message)

### Models

Beta on every model; supportedModels lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

No separate scheduling charge or billing terms stated in docs. A session started by a deployment behaves exactly like any other budgeted session. Optional budget (same shape as session budget) caps list cost per run, e.g. amount "2000" USD = about $20 per run, not cumulative.

### Limits

- Max 1,000 scheduled deployments per organization (contact support for more)
- Cron granularity: minute level
- Jitter on actual execution: up to 15% of the interval between runs, minimum 5 seconds, maximum 9 minutes
- schedule.upcoming_runs_at returns the next fire times (3 in example)
- At least one initial event required (user.message or user.define_outcome)

### Cannot combine with

- file and github_repository resources require a cloud environment (not self-hosted); self-hosted can attach memory stores only
- Claude Console deployment form does not offer memory stores for self-hosted environments (use API/SDK)
- On Claude Platform on AWS, creating a deployment for an agent with no execution_identity returns 400; role can only be set at agent creation, not in Console
- Archived deployment cannot be modified

### Gotchas

- Cron uses wall-clock matching: nonexistent spring-forward times (e.g. 2 AM) are not triggered; fall-back repeated times fire twice. Schedule outside 1-3 AM local or use UTC.
- Unpause does not backfill missed triggers; resumes from next occurrence.
- Pause stops scheduled triggers only; running sessions continue and manual runs via run endpoint still work.
- Archive is terminal (unlike pause).
- Deployment budget applies per run, not cumulatively; changing it only affects later runs, running sessions keep the old cap. Remove with budget null.
- Deployment pins one agent version and keeps it when the agent changes; to move to latest, update the deployment passing the same agent ID again.
- Rate-limited session creation is recorded as session_rate_limited_error run with no retry until next occurrence.
- Archived subagent, archived environment or vault: failed run recorded and deployment is paused (paused_reason.error.type mirrors run error.type).
- Archiving the agent archives the deployment; deleting the agent archives it at next trigger; neither records a run.
- Actual run time differs from upcoming_runs_at due to jitter.

### Use when

- Agent work needs to run on a recurring cadence (weekly compliance scan, nightly report) without a client kicking it off
- A cron job or external scheduler currently calls sessions.create on a timer
- Need run history and failure reasons per scheduled attempt (deployment_runs, --has-error)
- Need to test a scheduled job on demand (deployments.run) before committing to the schedule
- Need to pause/resume or cap spend per automated run

### Not when

- One-off or user-triggered tasks: create a session directly (Managed Agents sessions)
- Event-driven or sub-minute cadence: cron granularity is one minute; react to events via webhooks instead
- Needs ZDR or HIPAA: not eligible

### Example

```python
import anthropic
client = anthropic.Anthropic()

deployment = client.beta.deployments.create(
    name="Weekly compliance scan",
    agent=agent.id,
    environment_id=environment.id,
    initial_events=[
        {
            "type": "user.message",
            "content": [{"type": "text", "text": "Run the weekly compliance scan."}],
        },
    ],
    schedule={
        "type": "cron",
        "expression": "0 20 * * 5",
        "timezone": "America/New_York",
    },
)
```

### Source

https://platform.claude.com/docs/en/managed-agents/scheduled-deployments (lines 1-40 (frontmatter), 44-135 (create, limits, jitter, cron/DST), 137-185 (budget), 187-250 (runs), 252-300 (lifecycle, failure behavior), 302-364 (manual run, availability, ZDR))


## Webhooks (Managed Agents)

Docs page: managed-agents/webhooks (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

beta. Beta header: managed-agents-2026-04-01. Beta on Claude API and Claude Platform on AWS.

Claude API: beta. Claude Platform on AWS: beta. Bedrock/Vertex/Foundry: not stated in docs. ZDR: not eligible (except self-hosted Managed Agents). HIPAA: not eligible.

### What it does

Anthropic POSTs signed HTTPS notifications to your endpoint when Managed Agents resources change (sessions, vaults, agents, deployments, environments, memory stores). Payloads carry only the event type and id, so you GET the object yourself.

### Enable

Register an endpoint in Claude Console (platform.claude.com/settings/workspaces/default/webhooks): HTTPS URL + subscribed data.type list; store the whsec_ secret in ANTHROPIC_WEBHOOK_SIGNING_KEY; verify with client.beta.webhooks.unwrap(body, headers=...). Registration is only documented via Console (API registration not stated in docs).

### Models

Webhooks are in beta on every model (page lists claude-fable-5-2, claude-mythos-5-2, claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5, claude-opus-4-8, and older)

### Cost impact

Not stated in docs.

### Limits

- URL must be HTTPS on port 443 with a publicly resolvable hostname
- Signing secret: 32-byte, whsec_-prefixed, shown only once
- unwrap() rejects payloads older than 5 minutes
- Up to 3 delivery attempts per endpoint per event
- Retry backoff: jittered exponential, 5 to 120 seconds
- One endpoint belongs to one workspace

### Cannot combine with

- Endpoint returning 3xx: auto-disabled immediately on first attempt (reason 'auto-disabled: endpoint URL returned a redirect (3xx)'); redirects never followed
- URL resolving to non-public IP: auto-disabled immediately ('auto-disabled: endpoint URL resolved to an invalid address')
- Sustained failures: auto-disabled ('auto-disabled after sustained delivery failures'); events during disabled period are not replayed
- C# SDK has no Unwrap(); use a Standard Webhooks library
- Not ZDR or HIPAA eligible

### Gotchas

- Payload has only type and id: always GET the object (e.g. client.beta.sessions.retrieve(event.data.id))
- Dedupe on top-level event.id (same as webhook-id header); it is per event, not per delivery
- Not ordered: .deleted can arrive before .archived; derive state from the fetched resource
- After the last failed attempt the event is dropped silently; not a durable log, reconcile via list/get
- Events emitted while no endpoint is subscribed to that type are never delivered; subscribing later does not backfill
- webhook-timestamp is regenerated per retry; use payload created_at for when it happened
- Webhook names differ from SSE stream names: session.status_idled / session.status_run_started vs stream session.status_idle / session.status_running
- *.deleted events have no object left to fetch; treat the event as final
- Individual memories, memory versions and environment work items emit no events; manual deployment runs emit no deployment_run events
- Changing a budget re-arms session.budget_reached (fires once per budget value)
- Replacing an endpoint after a 3xx: new endpoint gets a new signing secret, update ANTHROPIC_WEBHOOK_SIGNING_KEY
- Return any 2xx to acknowledge; non-2xx counts against the endpoint

### Use when

- You poll GET /v1/sessions to detect idle, finished or terminated sessions
- You need to notify a user when a session awaits tool-permission approval or input (session.status_idled)
- Scheduled deployments need alerting on pause or failed runs (deployment.paused, deployment_run.failed)
- MCP OAuth vault credentials expire and you need a signal (vault_credential.refresh_failed)
- Long-running agents hit a budget and you must react (session.budget_reached)
- You want to audit agent/environment/memory-store lifecycle changes

### Not when

- You need real-time token-level or per-tool output: use the SSE event stream (events-and-streaming)
- You need every transition guaranteed: webhooks can drop events; list/fetch the resource through the API
- You need ZDR or HIPAA compliance: not eligible

### Example

```python
import anthropic
client = anthropic.Anthropic()

@app.route("/webhook", methods=["POST"])
def webhook():
    try:
        # unwrap() raises if the signature is invalid or the payload is stale
        event = client.beta.webhooks.unwrap(
            request.get_data(as_text=True),
            headers=dict(request.headers),
        )
    except standardwebhooks.WebhookVerificationError:
        return "invalid signature", 400

    if event.data.type == "session.status_idled":
        print("session idled:", event.data.id)
    # handle other event types

    return "", 200
```

### Source

https://platform.claude.com/docs/en/managed-agents/webhooks (lines 1-37 (frontmatter), 42-147 (event types), 148-178 (register, verify), 179-217 (handle event, snippet), 219-251 (delivery behavior), 252-282 (availability, ZDR/HIPAA))
