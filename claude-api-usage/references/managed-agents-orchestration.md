# Managed Agents orchestration, outcomes, deployments, skills, dreams

## What this covers
- Claude Managed Agents features for coordinating and automating agents: multiagent orchestration (subagents, dynamic workflows, advisor), outcomes (grader + rubric), scheduled (cron) deployments, skills on agents or from GitHub repos, dreams (memory store consolidation), and workflow runs (events, limits, budgets, interrupts).
- Most cost levers bound spend and fan-out: session and per-deployment budgets, cheap predefined subagents, inline-agent limits, advisor billing, attaching only needed skills.
- Beta header `managed-agents-2026-04-01` for everything here (dreams are a research preview and need more headers). Not ZDR or HIPAA eligible.
- Evidence level: every claim below is "reader-only" (one reader, quote-backed from the official docs, low risk), none confirmed by a second check and none disputed. Re-check parameter names against the live docs before shipping.

## Recognize the opportunity
- Agent created with only `{"multiagent":{"type":"multiagent_20261001"}}`, or a workflow fanning out on an expensive lead model: see "Cost levers" and "Defaults".
- Session with workflows enabled and no budget, surprise token bills, session idle with `budget_reached`: see "Budgets".
- Recurring agent job (weekly scan, report) with no cap: see "Scheduled deployments".
- Agent stops at first draft, or manual QA loop on generated files (xlsx, reports): see "Outcomes".
- Long session with an advisor and rising cost, or 400 on advisor pairing: see "Advisor".
- Memory store noisy, contradictory or stale: see "Dreams".
- Dozens of skills attached, slow sandbox start, repo skills not appearing: see "Skills".
- Client exits on first `session.status_idle`, treats `completed` as success, or polls and hits 429: see "Workflow runs".
- Scheduled job silently stopped, or fires twice or never around DST: see "Scheduled deployments gotchas".

## Beta headers and availability
| Feature | Header(s) |
|---|---|
| Multiagent, outcomes, scheduled deployments | `managed-agents-2026-04-01` |
| Dreams | `managed-agents-2026-04-01` AND `dreaming-2026-04-21` (the first alone does not grant dreams access) |
| Memory store calls | `agent-memory-2026-07-22` |

- Endpoints: `/v1/agents`, `/v1/sessions`, `/v1/environments`. The SDK sets the right header per call; raw HTTP needs them by hand (missing header gives 4xx, 403/404 on `/dreams`).
- Not ZDR or HIPAA eligible (ZDR exception only for self-hosted Managed Agents). Sessions are stateful; transcripts persist until you delete them.
- Supported on Claude API, Claude Platform on AWS and Google Cloud (Anthropic managed). Dreams: Claude API only, research preview, access via the request form at claude.com/form/claude-managed-agents.
- Multiagent supported models include `claude-fable-5-2`, `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`, plus older.

## Cost levers (rules and numbers)

### Choose the structure
| Need | Use |
|---|---|
| Many pieces, parallel work, long task that should finish sooner | Dynamic workflow (most multi-piece work) |
| Agent must follow up with a subagent, or needs listed specialists | Subagents (threads persist until archived; follow up via `send_to_agent`) |
| One agent does the work, stronger model's judgment at key moments | Advisor (only the primary thread can consult it) |

- Workflow runs are programmatic: the session agent cannot send follow-ups to a run's threads; the server archives them by end of run.

### Inline workflow agents inherit the session model
- An inline agent defined by a workflow uses the model of the session's agent. A `claude-opus-5-5` lead makes every inline worker Opus-5.5.
- To run workflow agents on a cheaper model, create them as agents and list them in `workflows.predefined_agents`. They keep their own model, system prompt, tools, MCP servers, skills. Doc examples use `claude-haiku-5-5` reviewer/researcher subagents under a `claude-opus-5-5` lead.

### Defaults of multiagent_20261001 (high risk)
- Workflows: enabled. Subagents: enabled. Advisor: disabled. `inline_agents` is enabled under both subagents and workflows.
- `{"multiagent":{"type":"multiagent_20261001"}}` alone therefore lets the agent start many-agent runs without opt-in.
- Allow only listed agents: set `inline_agents {"type":"disabled"}` (needs at least one predefined agent in that list, else 400). Workflows only: set `subagents {"type":"disabled"}`.
- Sending `null` for a setting resets it to the default (enabled). It does not disable.

### Budgets
- Set a session budget at session creation to cap spend including all workflow-run agents. You cannot add one to an existing session.
- Runs pause at the budget (session idle with `budget_reached`) and resume when you raise or remove it.
- Each working thread can overshoot by one in-flight model request.
- While idle with `budget_reached`, a `user.message` returns 400 until the budget is raised or removed.
- A paused run's lifetime keeps ticking, so it can end with `timeout_error`.
- Models with no list price: only removing the budget resumes paused runs.
- A run has no price of its own: tokens bill at each model's rates and count toward the session budget. Per-run usage: list session threads and sum usage for threads with that `workflow_run_id` (archived threads included, paginate with `next_page`). Summing `list_cost` omits session runtime and is rounded per figure; prefer token counts.

### Steer the agent (no approval gate)
- No approval step before a run starts; the agent starts it in the same turn it writes the workflow. Permission policies apply to tools the run's agents call, not to starting a run.
- Guide via system prompt: when to use a run, how to split work, failure handling, time limit. You can ask it to describe the plan and wait, but nothing enforces that.
- Every agent in a run uses tokens, so keep runs for tasks that need them.

```
You review contracts. When you're asked to review more than a few contracts, start a workflow run that reads them in parallel and combines the findings. Review one or two contracts yourself, without a run.
```

### Advisor billing
- Billed at the advisor model's rates; counts against the session budget at list price.
- Each consultation sends the whole primary-thread conversation, so late consultations in a long session cost more input tokens. Prompt caching on the advisor side is automatic.
- Advisor model must be at least as capable as the agent's model. Invalid pairing: 400 at save and at session create; if it becomes invalid later, the consultation fails but the session continues.
- Config has exactly two fields; no `max_uses`, `max_tokens` or caching fields (unlike the Messages API advisor tool). Reserved name `anthropic.advisor`.

```yaml
multiagent:
  type: multiagent_20261001
  advisor:
    type: enabled
    model: claude-opus-5-5
```

### Skills
- Up to 500 skills per session (deduplicated across all agents). Every skill costs context-window space; mounting more increases sandbox start time. Attach only what each agent needs.
- `agent.skills[]`: `{type: 'anthropic'|'custom', skill_id, version}`. Pre-built Anthropic ids: `pptx`, `xlsx`, `docx`, `pdf`. Custom ids are `skill_*`. `version` defaults to latest; pin one for reproducibility. Bundles upload to the Skills API, not Files API. Commit `claude-lock.json` so `ant apply` uploads a new version instead of a second skill.

```yaml
skills:
  - type: anthropic
    skill_id: xlsx
  - type: custom
    skill_id: skill_01AbCdEfGhIjKlMnOpQrStUv
    version: latest
```

### Dreams billing
- Standard API token rates for the chosen model; cost scales roughly linearly with number and length of input sessions. Start with a small batch and scale up. Runtime is minutes to hours.
- `usage` on the dream resource reports exact totals (input/output/cache tokens). Default rate limits apply (research preview).
- Models: a subset (Fable 5.x, Opus 5/5.5/4.8/4.7, Sonnet 5/5.5/4.6); Haiku not in the front-matter list.

## Limits
| Limit | Value |
|---|---|
| Concurrent threads per workflow run | 64 (excess queued) |
| Agents started over a run's life | 1,000, then `thread_limit_error` |
| Run lifetime | 24 h default or agent-set, then `timeout_error` |
| Open runs per session (idle count) | 10; more refused with `workflow_run.error` type `max_workflow_runs_error` |
| Child threads per session (idle included) | 25 (advisor and workflow-run threads excluded) |
| `predefined_agents` per list | 20 unique, for subagents and separately for workflows |
| Subagent depth | one level |
| Skills per session | 500 |
| Scheduled deployments per org | 1,000 |
| Outcome `max_iterations` | default 3, max 20 |
| Dream input sessions | 1 to 100 |

- Failed agents are retried on new threads, so thread count can exceed 1,000. Runs do not nest; a run's threads are exempt from the 25-child limit.
- An agent with `multiagent` set cannot be listed as a subagent (400). All listed agents must pin the same `inference_geo`.

## Workflow runs: gotchas that cause silent failure or waste
- `{"type":"completed"}` does not mean the work passed. A failed thread is retried once on a new thread; if it fails again the program may handle it and the run still ends completed. Tell the agent to report failures; check each thread's events. Other end results: `timeout_error`, `program_error`, `thread_limit_error`, `unknown_error`; `stopped` = agent stopped or session archived.
- Make tools safe to call twice (a run can create more than one thread per piece of work).
- Detecting done: not a single `session.status_idle`. Done = every created run has `workflow_run.status_ended` AND then a `session.status_idle` with `stop_reason` `end_turn` not caused by your own interrupt. Paused runs do not keep the session running, so it can go idle (`budget_reached`) with a run open. The agent may start another run after reading results, so re-check. Idle + `requires_action` = a thread waits on the client. `retries_exhausted` idle: the server may start a new turn automatically.
- Follow runs on the session event stream, not by polling. The stream does not replay missed events: after reconnect, list events with a types filter and page `next_page`. Retrieve/list calls count toward the Managed Agents read rate limit; run model requests count toward Messages API limits per model. Run events do not trigger webhooks.
- Answer tool calls and confirmations from a run's thread on the primary stream promptly (event id as `tool_use_id` / `custom_tool_use_id`) without waiting for idle.
- `user.interrupt` stops the agent's turn but ends no run; runs may pause or keep running and keep consuming tokens. To stop them, send a `user.message` asking the agent to stop its runs (result `stopped`). Answer or deny waiting tool calls first (while idle with `requires_action`, `user.message` returns 400; answer custom tool calls with `is_error` true). No client event ends a run directly; archiving the session can (400 `workflow_run_open` possible on archive/delete or session agent update).
- A run's threads: archived by the server by end of run, cannot be archived by you while open, cannot be stopped by thread ID. Thread events show `workflow_run_id`; no field says which phase a thread belongs to.
- You cannot see the workflow code or the start/manage tool calls. After the run ends and the session is idle, ask:

```
Print the workflow that you started the run with, word for word, in one code block. Do not start another run.
```

## Multiagent config gotchas
- Moving from the coordinator type to `multiagent_20261001` replaces the whole `multiagent` block: omitted `subagents.predefined_agents` become empty and advisor becomes disabled. Resend the agent list and advisor. After that, updates keep stored values for omitted settings. A `predefined_agents` list you send replaces the stored list. The migration also turns on workflows and inline agents by default (set disabled to keep off).
- Existing sessions copy the setting at creation and do not change. Referenced agents are snapshotted at create/update unless `version` is given.
- MCP: servers are agent-scoped, vault credentials are session-scoped. Include a vault credential for every MCP server used by any agent. Inline agents inherit the session agent's MCP servers and tools and cannot be restricted. To limit access, declare only needed servers per predefined agent and disable `inline_agents` in both subagents and workflows. Credential `mcp_server_url` must match the agent's `mcp_servers[].url` (normalized) or MCP auth fails. With a limited environment, session creation 400s if any listed agent declares a disallowed MCP host.
- Advisor output: a redacted-result advisor model gives your client only `[{"type":"redacted"}]` on every surface while the agent reads the full advice server-side. Use a plaintext-result advisor to read it. Advice arrives as `agent.thread_message_received` from `anthropic.advisor`; delivery may land after thread idle/terminated events, so do not use those as the signal. No `agent.tool_use` event for a consultation; a failed or interrupted consultation never fails the turn.

## Outcomes (rubric and grader)
- Send a `user.define_outcome` event: `description`, `rubric` (required: `{type:'text', content}` inline or `{type:'file', file_id}` via Files API), optional `max_iterations` (default 3, max 20). A separate-context grader scores the artifact per criterion and feeds failures back until satisfied. Write explicit, gradeable criteria; vague rubrics give noisy evaluations.
- The agent starts on receipt with no extra `user.message`. You can pass a single `user.define_outcome` in `initial_events` at session create. One outcome at a time; chain by sending a new one after terminal `span.outcome_evaluation_end`.

```json
{
  "type": "user.define_outcome",
  "description": "Build a DCF model for Costco in .xlsx",
  "rubric": { "type": "file", "file_id": "file_01..." },
  "max_iterations": 5
}
```

- `span.outcome_evaluation_end` result: `satisfied` -> idle; `needs_revision` -> new iteration; `max_iterations_reached` -> one final acknowledgment turn then idle (no further evaluation); `failed` -> idle when the rubric does not apply or contradicts the description; `interrupted` -> `user.interrupt`.
- `iteration` is 0-indexed. Grader tokens are consumed and reported in the event's `usage`, so each iteration costs. Poll `GET /v1/sessions/{id}` `outcome_evaluations[].result` (pending/running/evaluating until done). While a workflow run is open no evaluation starts.
- Deliverables go to `/mnt/session/outputs/`; list via Files API with `scope_id` = session id and the `managed-agents-2026-04-01` header.

## Scheduled deployments
- Needs `agent`, `environment_id`, a `schedule`, and at least one initial event (`user.message` or `user.define_outcome`). `ant apply deployment.md`: body text below frontmatter becomes the `user.message`. Use webhooks for run outcomes instead of polling.
- Test first with the manual run: `ant beta:deployments run` / `client.beta.deployments.run(id)` creates a session now with `trigger_context.type` `manual`. Allowed while paused.
- On Claude Platform on AWS the agent needs `execution_identity {type:'aws_role', role_arn}` set at agent creation, or deployment create returns 400.
- Budget is copied onto every session the deployment starts, so it caps each run separately, not cumulatively. Amount is in cents: a `"2000"` cap is up to about $20 USD on every run. Run pauses with `budget_reached`. Changing it affects only later runs; a deployment budget (unlike a session budget) can be removed. Set one on every scheduled deployment.

```yaml
budget:
  type: limit
  max_list_cost:
    amount: "2000"
    currency: USD
```

### Scheduled deployments gotchas
- Schedule: POSIX cron plus IANA timezone, minute granularity, literal wall-clock matching. Nonexistent spring-forward times do not fire; repeated fall-back times fire twice. Avoid the 1-3 AM local window or use UTC. Check `upcoming_runs_at` in the create response.
- Execution jitter: up to 15 percent of the interval, min 5 seconds, max 9 minutes. Not for exact-second jobs.

```yaml
schedule:
  type: cron
  expression: "0 20 * * 5"
  timezone: America/New_York
```

- Auto-pause: session creation hitting unrecoverable errors (archived environment, vault or subagent) pauses the deployment and records a failed run (`environment_archived_error`, `agent_archived_error`, `session_rate_limited_error`). Rate-limited creation is not retried until the next occurrence. Unpause does not backfill missed triggers.
- Archiving the agent archives the deployment; a deleted agent archives it at next trigger with no run recorded. Archive is terminal.
- A deployment pins one agent version and keeps it when the agent changes. To pick up the latest, update the deployment passing the same agent ID again, then unpause.
- Audit with `deployment-runs list --has-error`; watch `paused_reason`.

## Skills from a GitHub repo
- Mounting a repo via the `github_repository` resource auto-discovers skills at exactly `.claude/skills/<skill-name>/SKILL.md` (repo root, one level deep), scanned once at session start; no upload or `skills[]` entry needed.
- Not discovered: `.claude/skills/SKILL.md`, nested `.claude/skills/tools/x/SKILL.md`, `skills/x/SKILL.md` outside `.claude`. Commits pushed mid-session are not picked up. Uses the checkout branch/commit or default branch. Not supported on self-hosted sandboxes. Same-name skills from attached and repo stay available at separate paths. `mount_path` defaults to `/workspace/<repo-name>`.
- No review step: anyone who can commit can change a skill, so a mounted repo is part of the trust boundary. Avoid mounting repos that accept external PRs.

## Dreams
- Use when a memory store has accumulated duplicates, contradictions and stale entries. A dream reads an input memory store plus 1 to 100 past sessions and writes a NEW output store; the input is never modified, so review and discard freely.
- `ant beta:dreams create` with `inputs` `[{type:memory_store, memory_store_id}, {type:sessions, session_ids}]`, `model`, optional `instructions`. Needs an existing store (create an empty one if you only have transcripts). The output store id appears in `outputs` once running (may briefly be empty). Use it by attaching as a `memory_store` resource to new sessions.

```yaml
inputs:
  - type: memory_store
    memory_store_id: $store_id
  - type: sessions
    session_ids: [$session_a, $session_b]
model: claude-opus-5-5
instructions: Focus on coding-style preferences; ignore one-off debugging notes.
```

- Instructions: high-level synthesis guidance (focus, content to preserve, output conventions). Line-level directives ("change sentence X to Y") generally produce no change; use the Memory Stores API for targeted edits.
- Statuses: pending, running, completed, failed, canceled. Errors: `timeout`, `internal_error`, `memory_store_org_limit_exceeded`, `input_memory_store_too_large`, `input_memory_store_unavailable`, `input_session_unavailable`.
- Do not archive/delete the input store or delete an input session while the dream is pending or running, or it fails.
- Cancel moves pending/running to canceled; cancelling completed/failed returns 400; archiving a pending/running dream returns 400 (cancel first); no unarchive. Failed/canceled dreams leave a partial output store you must clean up. Usage may update a few seconds after cancel.

## Disputed or unverified
- No claim is disputed. All 30 claims are reader-only (single reader, quoted from the docs, low risk) rather than two-check confirmed. Highest-value items to re-check against the live docs before relying on them: the multiagent defaults and `null` reset behavior, the `"2000"` = about $20 per run budget semantics, the DST cron behavior, and the dream header requirement.

## Sources
- https://platform.claude.com/docs/en/managed-agents/multiagent-orchestration
- https://platform.claude.com/docs/en/managed-agents/workflow-runs
- https://platform.claude.com/docs/en/managed-agents/define-outcomes
- https://platform.claude.com/docs/en/managed-agents/scheduled-deployments
- https://platform.claude.com/docs/en/managed-agents/skills
- https://platform.claude.com/docs/en/managed-agents/dreams
