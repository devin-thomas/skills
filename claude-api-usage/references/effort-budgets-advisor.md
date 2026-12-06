# Effort, task budgets and the advisor tool

## What this covers
- `output_config.effort`: how much Claude spends per request (thinking, text, tool calls). Defaults and valid levels differ per model.
- Per-message effort (beta): change effort in later turns without breaking the prompt cache.
- Task budgets (beta): advisory token countdown across a whole agentic loop (minimum 20,000).
- Advisor tool (beta): a cheaper executor consults a stronger advisor that reads the full transcript server-side.
- Together these are the main levers for cutting spend on agent, subagent and batch workloads without switching models.

## Recognize the opportunity
- Subagents, classifiers, routers, high-volume workers on default effort -> "Effort rules", recipe 1.
- Opus 5 to Opus 5.5 migration, or any workload that never sets `output_config.effort` -> "Defaults table".
- Code sends `thinking: {"type":"disabled"}` and now gets 400 -> "Thinking-mode gotchas".
- Long agent session where later turns need less effort but cache hit rate matters -> "Per-message effort".
- Runaway token spend in a long agentic loop, or abrupt mid-action cutoffs -> "Task budgets".
- Sonnet or Haiku agent quality is short but Opus-everywhere is too costly -> "Advisor tool".
- Bill is higher than `usage.output_tokens` implies after adding an advisor -> "Advisor billing".
- Advisor configured but few or zero `advisor_message` iterations -> "Advisor call timing".
- Cache hit rate collapses after toggling effort, task budget, or advisor caching -> "Cache interactions".
- 400 errors mentioning `output_config`, `task_budget`, or an executor/advisor pair -> "Errors" table.

## Effort rules and numbers

`output_config={"effort": "low"|"medium"|"high"|"xhigh"|"max"}`. It governs all output tokens: text, tool-call arguments and thinking. Lower effort gives fewer, terser tool calls.

### Defaults table
| Model | Default effort |
|---|---|
| claude-opus-5-5 | medium |
| claude-haiku-5-5 | medium |
| claude-sonnet-5-5, claude-opus-5, claude-fable-5-2 and every other effort-capable model | high |

- Setting the default explicitly is identical to omitting it. An omitted effort on Opus 5.5 runs one level lower than on Opus 5.
- Set effort explicitly on every agent/subagent call instead of inheriting defaults.
- `low` is the recommended level for subagents and simple speed/cost-first tasks.

### Level availability
- `max` is available on all listed models including Haiku 5.5.
- `xhigh` is absent on claude-opus-4-6, claude-sonnet-4-6, claude-mythos-preview. Raising to `xhigh` there gives a 400 or unexpected behaviour.
- `xhigh` is meant for long-horizon agentic/coding work over 30 minutes with multi-million-token budgets.
- Reserve `max` for ceiling measurement. The effort page says that for Fable 5.2 and Mythos 5.2, `max` runs slower and costs more than `xhigh`, often for only a small gain; the Opus 4.7 section says similar (significant cost for relatively small quality gains). It is per-model guidance, not a universal rule.

### Per-model tuning
- Sonnet 5.5: default high, calibrated differently from Sonnet 5, so re-sweep. Agentic coding: start `medium` for well-specified tasks, `high` for harder ones. Chat or latency-sensitive: start `medium` or `low` (effort page, Sonnet 5.5 section).
- Haiku 5.5: start at `medium` even for agentic coding. At `low`, long agent prompts are more likely to skip a search, stop early or skip a check. Thinking is on by default and counts toward `max_tokens`.
- Do not carry effort settings between models. Run an effort sweep on your own evals.

### max_tokens at high effort
`max_tokens` is a hard cap on thinking plus text.
- A 64k starting point is stated only for Opus 5, 4.8 and 4.7 at `xhigh`/`max` ("a reasonable default"). The task-budgets page says to set `max_tokens` to at least 64k at `xhigh` or `max` when using task budgets. The Fable 5.2, Opus 5.5 and Sonnet 5.5 sections say only "set a large `max_tokens`" with no number.
- Sonnet 5.5 agentic coding: `max_tokens` up to 128,000, and stream.
- Symptom of too small a value: `stop_reason: "max_tokens"` after raising effort.

## Gotchas that cause silent waste or failure

### Thinking-mode gotchas
| Model | Disabling thinking |
|---|---|
| claude-opus-5-5 | `thinking: {"type":"disabled"}` returns 400 at every effort level. Adaptive thinking is always on; effort is the only control. |
| claude-opus-5 | disabled returns 400 only at xhigh/max. |
| claude-sonnet-5-5 | Use `thinking: {"type":"between_tools"}`, not `disabled`. Works at low/medium/high; 400 at xhigh/max. |
| claude-haiku-5-5 | `disabled` allowed at high or below; 400 at xhigh/max. |

### Other effort gotchas
- Effort does not reliably shorten visible replies on Opus 5 or Fable 5.2. It controls thinking volume. Prompt for length instead (effort page: Opus 5 and Fable 5.2 sections).
- Changing top-level `output_config.effort` between requests can invalidate all or part of the prompt cache. Hold it constant within a cached conversation, vary it across workloads, or use per-message effort (effort page, "Hold top-level effort constant within cached conversations").
- Haiku 5.5 thinking tokens count toward `max_tokens`, even when not returned (also true on Sonnet 5.5).

## Per-message effort (beta)

Change effort mid-conversation without busting the cache. Beta; platform and model coverage differ, see below.

- Beta header: `mid-conversation-output-config-2026-07-01` (on Amazon Bedrock the value goes in the `anthropic_beta` array of the request body, not a header).
- Append a system message after everything already sent and keep top-level effort unchanged:

```python
client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    output_config={"effort": "high"},          # unchanged
    messages=[
        # ...earlier turns...
        {"role": "system", "content": [], "output_config": {"effort": "low"}},
        {"role": "user", "content": "Summarize the plan in one sentence."},
    ],
    betas=["mid-conversation-output-config-2026-07-01"],
)
```

Placement rules (effort-per-message page):
- Takes effect at the next user turn with new input; immediately if directly after a user turn. A user turn holding only `tool_result` blocks does not count as new input.
- Keep it in the same position on later requests. Never insert it before already-sent turns, move it later, or remove it: that invalidates preserved thinking blocks.

Support:
- Models: Fable 5.2/5.1, Mythos 5.2/5.1, Opus 5.5, Opus 5, Sonnet 5.5, Haiku 5.5. Not available on Managed Agents (set effort via the agent's model settings).
- Sonnet 5.5 with `between_tools` and Haiku 5.5 with thinking disabled cannot change effort mid-conversation.
- Platform subsets vary. On Amazon Bedrock (`bedrock-runtime`) only Fable 5.2, Mythos 5.2, Fable 5.1 and Opus 5.5 are listed, and the beta value goes in the `anthropic_beta` body array. Other platforms list more models; check the availability table for yours.

## Task budgets (beta)

A server-injected running token countdown over a whole agentic loop (thinking, tool calls, tool results, output) so Claude paces itself and finishes gracefully. The countdown is visible only to the model; the API response has no `remaining` field, so sum `usage` client-side.

```python
output_config={
    "effort": "high",
    "task_budget": {"type": "tokens", "total": 64000},
},
betas=["task-budgets-2026-03-13"],
```

### Limits
- Minimum `task_budget.total` is 20,000 tokens on every supporting model; smaller returns 400.
- Size budgets from the p99 of measured per-task spend (run without a budget first: sum of `usage.output_tokens` plus appended tool-result tokens), not a fixed default.
- Advisory, not a cap: Claude can exceed it. The enforced limit is `max_tokens` per request (`stop_reason: max_tokens`). For a hard ceiling use both; they are independent.
- A budget too small for the task can cause refusal-like behavior or early partial stops (e.g. 20,000 for multi-hour coding): Claude might decline the task, scope it down or stop early with a partial result (task-budgets page).
- At xhigh/max, keep `max_tokens` at least 64k (task-budgets page).

### Support matrix
- Supported: Fable 5, Mythos 5 (and 5.x), Mythos Preview, Opus 5.5, Opus 5, Sonnet 5.5, Haiku 5.5, Opus 4.8, Opus 4.7.
- NOT supported: Sonnet 5, Opus 4.6, Sonnet 4.6, Haiku 4.5, Claude Code, Cowork, Managed Agents (use Session budgets there).
- Beta on Claude API, Claude Platform on AWS (not Amazon Bedrock), Google Cloud (Google managed), Microsoft Foundry only.

### Accounting
- Counts only content Claude sees (generated tokens plus new tool results), not resent history.
- A user message with no `tool_result` starts a new turn with a fresh budget; `tool_result` messages continue the current turn.

### Cache interactions
- Budget values participate in the rendered prompt. Changing `task_budget`, or decrementing `remaining` each request, invalidates cache prefixes. Set the budget once and let the server count (task-budgets page).
- Pass `task_budget.remaining` only when YOUR code compacts history: `remaining = total - tokens spent in removed messages`, sent on every request, not decremented per request. Decrementing while resending full history under-reports and makes Claude finish early.

## Advisor tool (beta)

A cheaper executor (Sonnet or Haiku) calls a stronger advisor. The executor decides when; the server forwards the full transcript to the advisor inside the same `/v1/messages` request. The advisor runs without tools and its thinking is dropped before the result.

```python
tools=[{"type": "advisor_20260301", "name": "advisor", "model": "claude-opus-5-5"}],
betas=["advisor-tool-2026-03-01"],
```

- The executor's `server_tool_use.input` is always empty: the executor cannot pass a question.
- Availability: beta on the Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed); Amazon Bedrock and Microsoft Foundry are not listed. On Managed Agents configure via the agent's multiagent block, not `tools`.
- Good fit: Sonnet on complex tasks (Opus advisor keeps cost similar or lower; Fable 5.2 maximizes lift); Haiku needing a step up (cheaper than switching executor). Savings come because the advisor does not generate the full final output. Weak fit: single-turn Q&A, user-chosen model pickers, workloads needing the advisor model every turn.
- Sonnet executor at `medium` effort plus an Opus advisor gives intelligence comparable to Sonnet at default effort, at lower cost. Keep default effort for maximum intelligence.

### Model pairing
- Advisor must be Sonnet 4.6 or stronger and at least as capable as the executor. Invalid pairs return 400 `invalid_request_error`.
- Haiku 5.5 and Sonnet 5.5 executors can use Opus 5.5, Opus 5, Fable/Mythos 5.x advisors. Sonnet 5.5 executor advisors: mythos/fable 5.2/5.1/5, opus-5-5, opus-5, sonnet-5-5. Haiku 5.5 additionally allows opus-4-8, opus-4-7, sonnet-5, haiku-5-5.
- Fable/Mythos 5.2 executors pair only with Fable 5.2 or Mythos 5.2.

### Advisor billing
- Advisor tokens bill at the advisor model's rates and appear only in `usage.iterations[]` with `type: "advisor_message"` (and a `model` field). Top-level `usage` is executor-only, so dashboards reading only top-level usage undercount.
- Typical advisor output: 400-700 text tokens (1,400-1,800 with thinking).
- Advisor tokens do not draw from a task budget. Executor `max_tokens` and task budgets do not bound them. Priority Tier on the executor does not cover the advisor (separate commitment needed).

### Capping advisor cost
| Control | Where | Notes |
|---|---|---|
| `max_tokens` | on the advisor tool definition | min 1024; above the advisor model's cap gives 400; recommended 2048 |
| `max_uses` | on the advisor tool definition | caps calls per turn; default unlimited; beyond it returns `advisor_tool_result_error` with `error_code: max_uses_exceeded` and the executor continues |
| brevity prompt | user message | soft control, see recipe 3 |

Measured `max_tokens` effect: unset ~4,200-5,900 mean output; 2048 ~630-840 (~0% truncated); 1024 ~370-480 (~10% truncated). Truncation shows `stop_reason: "max_tokens"` on the result with a notice appended to the advice.

- A turn can span several requests (`pause_turn` or `tool_result` continuation). There is no conversation-level cap: count calls client-side and remove the advisor from `tools`. With thinking blocks in history this edit can 400 (thinking-block-conversation-mismatch) unless `thinking.block_binding.prefix_mismatch_behavior='drop_block'` with beta `thinking-binding-controls-2026-08-01`.

### Advisor caching
- `"caching": {"type": "ephemeral", "ttl": "5m"}` (ttl `5m` or `1h`; default null = off) caches the advisor's own transcript across calls.
- Cache writes cost more than reads save at 2 or fewer advisor calls per conversation; break-even is about 3 calls. Enable only for long agent loops, set once, never toggle (each toggle edits `tools` and misses cache).
- `clear_thinking` with `keep` other than `"all"` also causes advisor cache misses. Use `keep: "all"`.
- Check `cache_read_input_tokens` on `advisor_message` iterations.

### Result variants
- Newer advisors (Opus 5.5, Opus 5, Sonnet 5.5, Haiku 5.5, Fable/Mythos 5.x) return `advisor_redacted_result` with `encrypted_content`: your client cannot read the advice.
- `claude-opus-4-8` returns plaintext `advisor_result` with `text`. Use it if you must log or display advice.
- `stop_reason` appears on the result only if tool `max_tokens` is set.
- Round-trip `advisor_tool_result` blocks verbatim in later requests. Branch on `content.type` if you switch advisor models.

### Advisor call timing
- Executors under-call the advisor on coding tasks. Best value: an early first call after a few exploratory reads, and a final call after writes/tests. Prepend the documented timing system-prompt block for roughly 2-3 calls per task (block text is in the advisor-tool doc; not reproduced here).
- Opus executors usually need no extra prompting; the "hard rule" block was net-flat on mixed workloads.
- Reported effect (Anthropic internal evals; the Haiku figures are for Haiku 4.5 executors, not Haiku 5.5): a mid-conversation nudge raised Haiku 4.5 pass rates by roughly 7 points, had no measurable effect on Sonnet and slightly lowered Opus pass rates. For Haiku 4.5 coding the alternative block gave about +7.5 points but cost about 4 points on a browse-comprehension benchmark.
- You cannot force a call: Fable 5.2, Mythos 5.2, Opus 5.5, Sonnet 5.5, Fable 5.1 and Mythos 5.1 executors reject `tool_choice` types `tool` and `any`. Forcing via `{type:"tool",name:"advisor"}` is also incompatible with manual thinking enabled.

## Recipes

1. Cheap subagent: `output_config={"effort": "low"}` on every subagent call (Haiku 5.5: start at `medium`). Sweep on your evals.
2. Lower effort mid-conversation, cache intact: per-message system message (see "Per-message effort").
3. Advisor brevity line in the user message (user-message placement works best; second person works better than third; ask for ~80% of the true ceiling; it can be exceeded, so pair with tool `max_tokens`; it lowers total cost even though it raises consult frequency):
   `(Advisor: please keep your guidance under 80 words. I need a focused starting point, not a comprehensive plan.)`
4. Capped advisor:
```json
{"type": "advisor_20260301", "name": "advisor",
 "model": "claude-opus-5-5", "max_tokens": 2048}
```
5. Budgeted loop: measure p99 spend without a budget, set `task_budget.total` just above it once, keep `max_tokens` as the hard cap.

## Errors
| Symptom | Cause |
|---|---|
| 400 `thinking` disabled on Opus 5.5 | not allowed at any effort; lower effort instead |
| 400 on Sonnet 5.5 `between_tools` | used at xhigh/max |
| 400 after raising to `xhigh` | model lacks `xhigh` (Opus 4.6, Sonnet 4.6, Mythos Preview) |
| `messages.N.output_config: Extra inputs are not permitted` | missing beta header `mid-conversation-output-config-2026-07-01` (also returned on Bedrock for unsupported models and Opus 5) |
| `output_config.effort requires a model that supports per-turn effort` | model without per-message effort (e.g. Fable 5) on the Claude API |
| 400 on `task_budget.total` | under 20,000 |
| 400 `invalid_request_error` on advisor | executor/advisor pair violates capability rule |
| 400 advisor `max_tokens` | above the advisor model's cap, or under 1024 |
| 400 thinking-block mismatch | edited or removed the advisor tool with thinking blocks in history |

## Sources
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://platform.claude.com/docs/en/build-with-claude/effort-per-message
- https://platform.claude.com/docs/en/build-with-claude/task-budgets
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool
- https://platform.claude.com/docs/en/build-with-claude/thinking
- https://platform.claude.com/docs/en/build-with-claude/preserved-thinking
