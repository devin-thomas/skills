# Cost and model choice for Claude API usage

## What this covers

- Ranked levers for cutting Claude API cost without losing quality: free wins (caching, batch, tool deferral, Files API, prompt audits) and tradeoffs (model, effort, max_tokens, multimodel).
- Per-model cache multipliers, what invalidates the cache, and a cost-per-task formula over the usage fields.
- Starting-model guidance and per-model default effort.
- All results are Anthropic-internal and directional: measure on your own workload (see "Method").
- Status tags: [not stated in docs: ...] and [inference: ...] mark claims the docs do not settle. Untagged claims were checked against the docs or are low-risk.

## Recognize the opportunity

- Agent or tool loop with many turns and `cache_read_input_tokens` zero or tiny -> "Prompt caching", "Cache health".
- Cost per turn does not fall after enabling caching, or `cache_creation` tokens equal the whole conversation each turn -> "What breaks the cache".
- Human-in-the-loop chat or agents with pauses (approvals, user thinking) -> "Choosing cache duration", "Keep-alive".
- Nightly jobs, evals, backfills, bulk classification on synchronous `messages.create` with no latency need -> "Batch API".
- Dozens to hundreds of tool schemas or several MCP servers on every request -> "Tool deferral".
- Large CSV/JSON/table pasted into a prompt for sums, counts, group-bys -> "Files API plus code execution".
- Haiku 5.5 sessions with growing context, or an unexplained 5x cost jump -> "Haiku 5.5 long-context cliff".
- Custom code that truncates or replaces old `tool_result` contents on a thinking model -> "Pruning".
- Prompt carried across a model upgrade, or `budget_tokens` / scratchpads in old code -> "Prompt audit".
- Model chosen from per-million-token price lists -> "Compare on cost per solved task".
- Production pinned to claude-sonnet-4-6, claude-opus-4-7/4-8, claude-haiku-4-5 or other old IDs -> "Upgrade the model string".
- Every call on default effort, or effort set globally without evals -> "Effort".
- `stop_reason: max_tokens` in logs, small `max_tokens` on agent turns, empty text from Haiku 5.5 -> "max_tokens".
- Tests, validators or schema checks exist, uniform high effort -> "Low effort, re-run failures".
- Proposals for routers, advisors or subagents with no measured effort curve -> "Multimodel patterns", "Method".
- A few runs cost far more than the median, no spend ceiling -> "Spend backstops".
- Cost reports from usage totals look too low after enabling compaction or the advisor -> "Usage accounting".

## Rules and numbers

### Order of levers

Free wins first: prompt caching, cache duration choice, tool deferral, Files API plus code execution, Batch API, prompt audits. Then tradeoffs: model by cost per solved task, effort sweeps, low-then-high rerun, `max_tokens`, elapsed-time prompting, fast mode, advisor and orchestrator patterns.

### Prompt caching (do this first)

- Agent loops resend the whole growing conversation each turn: "A 40-turn task sends its first turn 40 times", so task cost grows roughly with the square of turn count.
- Writes: 1.25x input (5-minute default), 2x input (1-hour). A miss on either duration bills the whole prefix at the write price.
- Uncached cost multiples versus cached (repriced from recorded token counts at default effort; savings vary with turn count): SWE-bench Pro Opus 5.5 3.3x, Sonnet 5.5 3.1x; Haiku 5.5 short Managed Agents sessions 1.7x; small triage agent on Sonnet 5.5 7.3x.
- Quick enablement: automatic caching, or `/claude-api add prompt caching to this integration` in Claude Code (puts one breakpoint on the system block and one on each of the two most recent user turns). Use cache diagnostics to see where the prefix diverged.

Cache-read multiplier per model (of input price):

| Model | Cache read |
|---|---|
| Haiku 5.5 | 0.1x |
| Opus 5.5, Sonnet 5.5 | 0.05x |
| Fable 5.2, Fable 5.1, Mythos 5.2, Mythos 5.1 | 0.025x |
| Other models (incl. Fable 5, Mythos 5) | 0.1x |

Write-versus-read ratio: 50x on Fable 5.2/5.1, 25x on Opus/Sonnet 5.5, 12.5x on Haiku 5.5.

### Cache health

- Median healthy agent loop reads 84% of input from cache (top 10%: 94% or more). Below about 80%, look for something breaking the cache.
- Monitor `cache_read_input_tokens` against `input_tokens` + `cache_creation_input_tokens`. Deep in a task a good loop pays full price on under 1% of input.

### Choosing cache duration

Count gaps between consecutive requests.

| Gap pattern | Use |
|---|---|
| Seconds apart | 5-minute default |
| About 1 turn in 20 follows a pause of 5 min to 1 hour, few gaps over an hour | 1-hour duration |
| Gaps over an hour common | 5-minute default (both durations expire) |

- Break-even is about 1 turn in 30 on Sonnet 5.5 and Opus 5.5.
- At 1 pause in 10 the 5-minute setting cost 54% more; at 1 in 20 about the same. Turns seconds apart: default about 19% cheaper than 1-hour on Sonnet 5.5, 15 to 18% on Opus 5.5.
- Choose the duration when the conversation starts: adding a 1-hour breakpoint to a 5-minute-cached conversation rewrites the whole prompt once. Example: $0.80 to rewrite 100,000 tokens on Opus 5.5 versus $0.02 for a cache-read turn.

### Keep-alive instead of 1-hour

On Opus 5.5, Sonnet 5.5, Fable 5.1 and Fable 5.2, keeping the 5-minute cache warm can cost less than the 1-hour duration.

- Opus 5.5 and Sonnet 5.5: keep-alive wins only when 1 or 2 gaps in 20 fall between 5 minutes and an hour AND none lasts more than about half an hour. Figures: Opus 8 to 13% cheaper, Sonnet 8 to 16% cheaper, at default effort. If a pause over 5 minutes precedes every turn, the 1-hour duration wins (keep-alive a few percent more at 6 minutes, over 50% more at 45 minutes).
- Fable 5.1 and 5.2 (rows apply to both; the figures were measured on Fable 5.2 only): when pauses run for minutes, keep-alive cost about 4.5 to 19% less than the 1-hour cache (10% of turns paused, and a 6-minute pause before every turn). The 1-hour cache won only with a 45-minute pause before every turn, by about $0.12 on a session of 5 bug reports.
- Haiku 5.5: use the generic rows (cache reads 0.1x, so a keep-alive costs twice as much relative to input).

### Haiku 5.5 long-context cliff

On the Messages API, past 100,000 prompt tokens every token of the request costs 5x, output included; cache reads and writes count toward the 100,000. Compact between tasks before that. With compaction at a token threshold, set the trigger a little below 100,000 minus the largest per-request growth (default trigger 150,000). A 90,000 trigger cost 70% less per request than the default with 10,000-token turns.

### Batch API

- 50% off every token including cached ones; results within 24 hours. Second-largest free lever after caching (the page's own ranking).
- Does not combine with fast mode, message threads, or Claude Managed Agents sessions.
- Batches expire if processing does not complete within 24 hours (expired requests are not billed); cache hits inside batches are best-effort (docs suggest the 1-hour duration); `max_tokens: 0` is not supported in batches (each request needs `max_tokens` of at least 1); stable on the Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed). Bedrock and Foundry are not listed in the page's supportedPlatforms.

### Tool deferral

Every tool definition is input on every turn. Mark rarely used tools `defer_loading` behind the tool search tool; keep the 3 to 5 most used loaded.

- Measured on an earlier model (the docs do not name it; not Opus 5.5 or Sonnet 5.5): up to 502 tools, run cost $0.55 -> $1.02 loaded, $0.56 with tool search. 45% saving at 500 tool definitions; 20% from deferring a GitHub MCP toolset.
- At least one tool (normally the tool search tool) must stay non-deferred. If a toolset is deferred and no tool search tool is in the request, no run called the server's tools. On Bedrock, server-side tool search works only via InvokeModel, not Converse.

### Files API plus code execution

Do not paste tables for computation. A 1,862-row CSV (about 91,000 tokens per request) pasted: 7 of 25 right at $5.01. Uploaded via Files API with code execution: 25 of 25 at $0.40 (92% saving; caching off in both).

### Context hygiene

Only pays on long sessions. Short 20-issue run: context editing made cost 73% higher. Long run: compaction saved 32%, pruning 39%, context editing nothing. If using context editing, clear in a few large batches (each clear costs a cache write).

- The 73/32/39% figures were measured on an earlier model (the docs do not name it), with the prune being a short function in the test agent's own code; treat as directional. Context editing is beta (header `context-management-2025-06-27`). Compaction at a token threshold is beta (header `compact-2026-01-12`); compaction on demand uses `compact-2026-09-04` (compaction.md).
- Pruning: do not rewrite earlier tool results on Fable 5.2/5.1, Mythos 5.2/5.1, Opus 5.5, Sonnet 5.5 or Haiku 5.5; it invalidates thinking blocks after the result and the request may fail. Use server-side compaction or context editing; send assistant turns back exactly.

### Compare on cost per solved task

Compare models per completed task, not per token. Price the hard tail, not the median (in one WideSearch run two problems carried 43% of spend). Same text uses about 30% more tokens on Claude 4.7 and later, so per-token comparisons make new models look pricier. Opus 5.5 token prices are 2x Sonnet 5.5's.

SWE-bench Pro subset:

| Config | Solved | Cost per solved |
|---|---|---|
| Sonnet 5.5 high | 87.6% | $0.11 |
| Opus 5.5 low | 87.4% | $0.12 |
| Opus 5.5 medium | 92.8% | $0.22 |
| Fable 5.1 high | 92.3% | $1.19 |

Opus 5.5 at default (medium) matched Fable 5.1 at about a fifth of the cost; Opus 5.5 low roughly matched Sonnet 5.5 default for about 7% more per solved task.

### Choosing a starting model

| Need | Start with |
|---|---|
| Highest capability, long-horizon agentic, deep research | Fable 5.2 (`claude-fable-5-2`) |
| Complex agentic coding, most workloads | Opus 5.5 (`claude-opus-5-5`) |
| Everyday coding and agents | Sonnet 5.5 |
| Lowest latency and price, subagent tasks | Haiku 5.5 |
| Verified organizations only | Mythos 5.2 (`claude-mythos-5-2`) |

- "Most workloads start with Claude Opus 5.5." Efficiency-first: prototype on Haiku 5.5, upgrade only for capability gaps. If xhigh or max on Opus 5.5 falls short, move to Fable 5.2. Build evals first.
- Haiku 5.5 suits high-volume, latency-sensitive work with checkable outputs: GPQA Diamond 85% versus 91% for Opus 5.5 and Sonnet 5.5, at about a twentieth of Opus's and a tenth of Sonnet's cost per correct answer; Managed Agents task set 93% pass at about $0.011 per passed attempt. Haiku 4.5 -> 5.5: 62% -> 93% pass, about 84% less per passed attempt.

### Upgrade the model string

Cheapest lever if a model or two behind: each newer model solved at least as many tasks, most cost less per solved task. Opus 5 -> 5.5: 78% less (SWE-bench Pro); Sonnet 5 -> 5.5: 87% less; Fable 5 -> 5.1: 43% less; Opus 4.8 -> Opus 5 on Terminal-Bench 3: $63 -> $28 per solved task. Typical workloads: up to 40% less (Opus 5 -> 5.5), up to 30% less (Sonnet 5 -> 5.5). Exceptions: Fable 5.2 at high costs more than Fable 5.1 on SWE-bench Pro, and scored lower (while costing less) on a research benchmark.

### Effort

Default effort per model:

| Model | Default |
|---|---|
| Fable 5.2, Fable 5.1, Opus 5, Sonnet 5.5 | high |
| Opus 5.5, Haiku 5.5 | medium |

- Sweep effort on your own workload before adding a second model, each level in a separate session (changing top-level effort mid-session invalidates the cache).
- Opus 5.5 SWE-bench Pro: low 87.4% $0.11; medium 92.8% $0.21; high 95.3% $0.29; xhigh 96.7% $0.74.
- Fable 5.2 DeepResearch II: low 54.5% $1.49; medium 55.0% $2.16; high 57.7% $4.82.
- Sonnet 5.5 medium: about 7 points lower than high for about 59% of the cost.
- Opus 5.5 low took 84% less time on DRACO but scored 34 points lower on a defect-search benchmark at about a fifth the cost. On Opus 4.8/4.7 xhigh is the best coding and agentic setting.

### max_tokens

- `max_tokens` caps one response invisibly to the model, so lowering it does not make the model economize. Truncated turns are discarded but still billed.
- Set `max_tokens` to 64,000 for agentic work (128,000 maximum), stream, and treat `stop_reason: max_tokens` as a failure. Retrying capped attempts rarely helps. Only 7 of about 18,000 turns exceeded 64,000.
- Opus 5.5: 16,384 cap ended 25% of attempts, 57.6% solved; 64,000 ended 0%, 75.6% solved, same $5.38 per solved.
- Fable 5.2: 16,384 ended 85%, 20.3% solved at $27.96; 64,000 ended 2%, 77.4% at $24.42.
- Haiku 5.5: thinking is on by default and counts toward the cap, so a small `max_tokens` can end before any text.

### Output length

Output tokens cost five times input on Haiku 5.5, Sonnet 5.5, Opus 5.5, Fable 5.2 and Fable 5.1, and every output token returns as input on every later turn. Final-answer format at same accuracy: one line $0.49, two lines $0.57, six-section memo $1.40. Shorter answers: about 13% less cost from 39% fewer output tokens. Use effort, not `max_tokens`, to save money.

### Elapsed-time awareness

Tell the agent time matters and show elapsed time on every request (first user message or system prompt). Single Opus 5.5 agent at medium: median DRACO task 47% less time, 60% less cost, 4.1-point lower average score. HLE and physics: 14% and 7% less time. Low effort saved more but lost more score.

### Fast mode

`speed: "fast"` on Fable 5.2 or Opus 5.5: up to 2.5x output tokens per second at twice the standard token prices. Switching speed mid-conversation misses the cache; cannot combine with Batch API. When `usage.speed` is `"fast"`, price at fast-mode rates.

### Multimodel patterns

Advisor tool (beta): helps only if the executor consults it.
- Opus 5.5 high + Fable 5.1 advisor: +1.7 points (edge of noise) at about 2.1x cost; GPQA consulted on 0 of 198 questions; chart reading 7 points lower.
- Tool definition adds about 1,000 prompt tokens per request even if never consulted. Lowering executor effort can collapse the consult rate. Measure consult rate first.

Orchestrator with cheaper subagents paid off only for routine work with a long cost tail, or work larger than one context window. For a single dependent chain, the orchestrator model alone at lower effort won.
- Opus 5.5 + Sonnet 5.5 subagents: about a third less cost than one Opus 5.5 session per part, similar score.
- Fable 5.2 as orchestrator: 19% more cost, similar score.
- Haiku 5.5 subagents under Opus 5.5 at medium: cost per attempt down 32%, pass rate down about 4 points, no better than lowering effort.
- Up to 25 subagents at a time (Managed Agents multiagent orchestration).

### Low effort, re-run failures at high

When outcomes are checkable: all tasks at low, re-run only failures at high. About 97% solved at about $0.17 per task versus 95.3% at $0.29 all-high (about 40% cheaper). Medium then high: about 97% at about $0.24. At low 13% failed. Needs a trustworthy failure signal; failures take two runs' wall-clock. It saves cost, not lift: re-running high failures at high scored about the same for more money.

### Spend backstops

Claude Managed Agents session budget: dollar cap on list cost; session pauses with `stop_reason: budget_reached`; raising the budget resumes. Metered for tokens, web searches and session running time; works on any model with a list price. Add a workspace spend limit as final backstop.

### Prompt audit

Audit prompts and tool descriptions/skills on every model change: stale instructions ("verify twice", "be maximally thorough", mandatory step-by-step scripts, hand-rolled scratchpads) make newer models do extra tool rounds you pay for. Cut cost about 14% on both tested upgrades; removing "verify twice" cut Opus 5's cost per ticket. Retired thinking settings (`budget_tokens` returned a 400 on Opus 5), contradictory rules and scratchpads cost accuracy. Run `/claude-api prompt-audit`.

## Gotchas that cause silent waste or failure

- Per-request text at the front of the prompt (timestamp, queue position, status line) turns every request into a full cache write. A 25-token status line at the front made each request write the whole conversation. Put it at the end of the newest user turn after the last cache breakpoint; leave earlier turns as sent.
- Mid-conversation changes to effort, thinking config, speed, tools or system prompt all invalidate the cache. Editing the system prompt cost 25 to 50x the same text as a mid-conversation system message; a top-level effort change cost 20 to 40x a per-message effort change (up to $1.26 and $1.02 versus $0.026 on a 100,000-token conversation).
  - Multiples were measured only on Fable 5.1, Opus 5.5 and Sonnet 5.5 with a roughly 100,000-token Messages API conversation. The cheap alternatives are not universal: per-message effort is beta (header `mid-conversation-output-config-2026-07-01`); mid-conversation system messages are limited to the models and platforms listed on their page.
  - On prefix-check models, editing system or tools can return a 400 error, even at a natural break such as just after compaction.
- 1-hour cache is not always better for paused workloads (see Keep-alive).
- Haiku 5.5 over 100,000 prompt tokens: every token 5x.
- Pruning old tool results on thinking models invalidates thinking blocks.
- `max_tokens` too low discards billed turns; Haiku 5.5 thinking eats the cap.
- Advisor tool can add about 2.1x cost with no gain if never consulted.
- Fast mode toggled per turn misses cache; fast mode on batch work is not combinable.
- Context editing on short runs raised cost 73%.
- With the advisor tool or compaction, some tokens appear only in `usage.iterations`, not top-level totals. Sum over `usage.iterations`; price `advisor_message` entries at the advisor model's rates.
- Breaking changes to expect: Opus 5.5 and Fable models have always-on adaptive thinking. Forced `tool_choice` (any/tool), disabling thinking, or the `computer_20251124` tool on Opus 5.5 produce errors (400s); Fable 5.2 also affects code that changes system/tools/earlier messages, moves conversations between models, or uses the advisor tool.

## Recipes

### Cost per call from usage fields

Price each of five token counts at its own rate: `usage.input_tokens`, `cache_creation.ephemeral_5m_input_tokens` (1.25x), `ephemeral_1h_input_tokens` (2x), `cache_read_input_tokens`, `output_tokens`. Haiku 5.5 uses long-context rates by per-request prompt length. The Usage and Cost Analytics API gives aggregates.

```python
cost = (
    usage.input_tokens * INPUT_PER_MTOK
    + writes_1h * INPUT_PER_MTOK * 2.0
    + writes_5m * INPUT_PER_MTOK * 1.25
    + (usage.cache_read_input_tokens or 0) * CACHE_READ_PER_MTOK
    + usage.output_tokens * OUTPUT_PER_MTOK
) / 1_000_000
```

### Cache keep-alive request

Take the previous request, set `max_tokens` to 0, drop `stream` if set. Keep the prefix byte-identical, same headers including `anthropic-beta`. Send within 4 minutes of the previous request's start (count from start, not end) and every 4 minutes thereafter. Once the cache expires, the next request rewrites the prefix at write price.
- `max_tokens: 0` is rejected with `thinking.type: "enabled"`, structured outputs, forced tool choice, or the top-level compaction parameter; use the 1-hour duration for those.
- `max_tokens: 1` was used for the Opus/Sonnet figures.

### Defer an MCP toolset

```json
default_config: {defer_loading: true}
```
Set on the MCP connector; keep a tool search tool in the request.

### Claude Code skill commands

```
/claude-api add prompt caching to this integration
/claude-api cost-optimize
/claude-api hillclimb
/claude-api prompt-audit
```
`cost-optimize` profiles token use and applies levers caching-first; `hillclimb` runs in the eval directory. Hold out a split the search never reads and repeat the baseline before the first change to get a noise bar. In tau2-bench retail the savings came from effort and model-tier changes, not prompt edits; a second search kept nothing.

### Method

1. Sample production tasks with outcome checks; record cost per task.
2. Baseline tiers across effort levels (sweep effort on the current model first).
3. Add a multimodel pairing only if it beats the single model's whole score-versus-spend curve, judged against the same model at lower effort and the next model down alone. Recheck at every model release.
4. Shadow-run on a traffic slice before cutover.

## Qualifiers checked against the docs

These points were checked against the docs and folded in above:

- Cache read 0.025x applies to Fable/Mythos 5.2 and 5.1 only; Fable 5 and Mythos 5 are $1 on a $10 input price (0.1x). Source: about-claude/pricing.md.
- Keep-alive conditions and the Fable 5.2-only measurements: optimizing-for-cost-and-intelligence, cache duration table.
- 25-50x and 20-40x multiples, and the beta and model limits of the cheaper alternatives: effort-per-message and mid-conversation-system-messages pages.
- Batch API platforms, expiry and cache caveats: build-with-claude/batch-processing.
- Tool deferral, context editing, compaction and pruning figures come from an earlier model that the docs do not name.

## Sources

- https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence
- https://platform.claude.com/docs/en/about-claude/models/choosing-a-model
