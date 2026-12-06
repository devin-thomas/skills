# Sonnet 5.5 and Haiku 5.5: cost levers and 400 traps

## What this covers

- The two cheaper current models: Claude Sonnet 5.5 (`claude-sonnet-5-5`) and Claude Haiku 5.5 (`claude-haiku-5-5`).
- Prices, cache minimums and multipliers, Batch API limits, effort tuning, Haiku's tiered long-prompt pricing.
- Request shapes that return HTTP 400 after a model upgrade, and changes that cost money or hide output without any error.
- Choosing between Haiku and Sonnet. Facts come from the model overview, what's-new and migration-guide pages only.
- Every claim below was checked against the model pages, prompt-caching, pricing, thinking, effort, preserved-thinking and service-tiers pages. No tags remain.

## Recognize the opportunity

- Many short repeated system prompts or tool lists (classifiers, routers, subagents) under 4,096 tokens that never cached, or `cache_read_input_tokens` of 0 on a repeated prefix: see "Prompt caching".
- Large shared prefix (agent loops, many calls over the same document) on Sonnet 5.5: see "Prices" and "Prompt caching".
- Bulk non-latency-sensitive generation, or output hitting the 128K cap: see "Batch API".
- Fan-out classification, routing, extraction or subagent work running on Sonnet or Opus: see "Choosing Haiku vs Sonnet".
- Haiku jobs stuffing many documents into one prompt (cost jumps 5x past 100,000 tokens): see "Haiku 5.5 tiered pricing".
- High output-token bills on agent loops at default effort: see "Effort".
- Code that passes `temperature`, `top_p`, `top_k`, `budget_tokens`, a prefilled assistant turn, `thinking: {type: disabled}`, or forced `tool_choice`: see "Request rules that return 400".
- Cost or truncation changes after switching model ID with identical prompts, or image-heavy pipelines: see "Silent cost changes".
- Router handing one conversation between Haiku, Sonnet and Opus, or lost reasoning after a switch: see "Thinking blocks".
- Agent UI that streams text between tool calls and went quiet on Sonnet 5.5: see "Progress text".
- Computer/browser agents erroring on tool types: see "Computer use".
- Long-running agents near context limits: see "New features".

## Model facts

| | Sonnet 5.5 | Haiku 5.5 |
|---|---|---|
| API ID | `claude-sonnet-5-5` | `claude-haiku-5-5` |
| Bedrock ID | `anthropic.claude-sonnet-5-5` | `anthropic.claude-haiku-5-5` |
| Context / max output (sync) | 1M / 128K | 1M / 128K |
| Knowledge cutoff | Jun 2026 | Jun 2026 |
| Default effort | `high` | `medium` |
| Latency tier | Fast | Fastest |
| Intended use | everyday coding, agents, data analysis, content creation, visual understanding, agentic tool use | high-volume, latency-sensitive classification, routing, extraction, subagent tasks |

- IDs have no date suffix and no separate alias. They replace `claude-haiku-4-5-20251001` / `claude-haiku-4-5`.
- Haiku 5.5 context went from 200k to 1M and output from 64k to 128k versus Haiku 4.5.

## Prices

Per MTok (Sonnet 5.5 column is the doc table; multipliers derived):

| | Sonnet 5.5 | Haiku 5.5, prompt up to 100,000 tokens | Haiku 5.5, prompt over 100,000 tokens |
|---|---|---|---|
| Input | $2 | $0.10 | $0.50 |
| Output | $10 | $0.50 | $2.50 |
| 5m cache write (1.25x input) | $2.50 | $0.125 | $0.625 |
| 1h cache write (2x input) | $4 | $0.20 | $1 |
| Cache read | $0.10 | $0.01 | $0.05 |
| Batch API | 50% off input and output | 50% off | 50% off |

- Long-prompt tier on Haiku is 5x on input, cache writes and cache reads; output goes $0.50 to $2.50. 1M context makes it easy to cross 100,000 tokens without noticing.
- Haiku is about 20x cheaper on base input than Sonnet, but the gap narrows on prompts over 100,000 tokens.

### Cache read discount by model

- Default cache read multiplier is 0.10 of base input. Opus 5.5 and Sonnet 5.5: 0.05. Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1: 0.025.
- Sonnet 5.5 cache read ($0.10) is 5% of base input and half Sonnet 5's rate (stated in the Sonnet 5.5 migration guide).
- Haiku 5.5 is not in the 5% group; its $0.01 is the standard 0.1x of $0.10 (pricing page footnote 2 lists only Opus 5.5 and Sonnet 5.5 at 0.05x; the Haiku 5.5 overview says reads cost 10% of base input).

## Prompt caching

- Minimum cacheable prompt is 512 tokens on Sonnet 5.5 and Haiku 5.5. Earlier: Sonnet 5, 4.6, 4.5 = 1,024; Haiku 4.5 = 4,096. Prompts that previously were too short now qualify.
  - Qualifier 1: the full per-model list is on the prompt-caching page and applies to the Claude API, Claude Platform on AWS, Google-managed Google Cloud and Microsoft Foundry. On Amazon Bedrock (`bedrock-mantle`) the page points to the AWS Bedrock prompt caching documentation, so check AWS for minimums there.
  - Qualifier 2: caching is opt-in via `cache_control`. A prompt under the minimum is processed uncached silently, with no error.
  - Sonnet 4.5 is retired on the Claude API (2026-11-30).
- Break-even: write costs 1.25x (5m) or 2x (1h) input; reads cost 0.05x on Sonnet 5.5. Restructure so the large static prefix comes first.
- Keep conversations append-only (see "Thinking blocks"); editing history or tools invalidates thinking blocks and hurts hit rate.

## Batch API

- Message Batches API: 50% discount on input and output on both models.
- Sonnet 5.5 and Haiku 5.5 support up to 300k output tokens on batches with beta header `output-300k-2026-03-24`. Synchronous max output is 128K.
- Use for long reports and large code/doc generation that is not latency-sensitive.

## Effort

- Control thinking spend with `output_config.effort`: `low`, `medium`, `high`, `xhigh`, `max` on Sonnet 5.5. Default `high` (Sonnet 5.5), `medium` (Haiku 5.5).
- Levels are recalibrated versus Sonnet 5: re-run your effort sweep. There is no fixed mapping from old `budget_tokens`; evaluate two or three levels.
- Starting points: start at `high`; agentic coding or multistep tool use: `medium` for well-specified tasks, `high` for harder; chat or latency-sensitive: `medium` or `low`. For Haiku, lower effort where 4.5 ran without thinking.
- Source: the Sonnet 5.5 what's-new page ("Effort levels are recalibrated") and the effort page; both give the same starting points.

```python
output_config={"effort": "medium"}
```

## Choosing Haiku vs Sonnet

- Haiku 5.5: classification, routing, extraction, subagents, high volume, latency-sensitive.
- Sonnet 5.5: everyday coding, agents, data analysis, content creation, visual understanding, agentic tool use.
- Haiku limits to plan around: no Priority Tier, no server-side fallback, cannot be an advisor to a Sonnet 5.5 executor, tiered pricing past 100,000 prompt tokens.

## Request rules that return 400

| Request | Sonnet 5.5 | Haiku 5.5 |
|---|---|---|
| `temperature`, `top_p`, `top_k` | 400 | 400 (must be omitted) |
| `thinking: {type: enabled, budget_tokens}` | 400 | 400 |
| `thinking: {type: disabled}` | 400 | accepted at `high` effort or below |
| Forced `tool_choice` (`any` or named tool) | 400 | accepted, but no `thinking` block |
| Final assistant turn (prefill) | 400 | 400, even with thinking off |

Details:

- Sampling: steer behavior with prompting instead.
- Thinking disabled on Sonnet 5.5: use `thinking: {"type": "between_tools"}` (lowest setting), only at `low`, `medium` or `high` effort. At `xhigh` or `max` it returns 400; use adaptive instead. `between_tools` accepts no other fields (`display`, `budget_tokens`, `block_binding` => 400). A per-message `output_config.effort` differing from the level in effect also 400s. Thinking-off requests with tools still return progress-update thinking blocks. Haiku 5.5 accepts `thinking: {type: disabled}` at `low`, `medium` or `high` effort and returns 400 at `xhigh` or `max` (thinking page).
- Forced tool use on Sonnet 5.5: supported are `{type: auto}` (default) and `{type: none}`. Error text: `tool_choice: type "tool" and "any" are not supported for this model.` Also on token counting. Use `auto` plus `strict: true` tools and say in the prompt when to call the tool. Max 20 strict tools per request; MCP, computer use and browser use toolset entries do not accept `strict`. Strict needs `additionalProperties: false` on every object. Structured outputs is the alternative.
- Haiku forced tool: response starts straight with the tool call and has no thinking block. To let it think first, use `auto` and instruct when to call.
- Prefill error: `This model does not support assistant message prefill. The conversation must end with a user message.` Replace with structured outputs or enum tools (format), system-prompt instructions (preambles), user-turn continuation text.
- Legacy parameters and headers: `output_format` is deprecated, use `output_config.format`; using `output_format` needs beta header `structured-outputs-2025-11-13` or it 400s. Remove `token-efficient-tools-2025-02-19`, `output-128k-2025-02-19`, `interleaved-thinking-2025-05-14` and context-window beta headers. Adaptive thinking interleaves automatically.

```python
client.messages.create(
    model="claude-sonnet-5-5",
    max_tokens=16000,
    thinking={"type": "between_tools"},
    output_config={"effort": "high"},
    messages=[{"role": "user", "content": "..."}],
)
```

```python
tools=[{**tool, "strict": True} for tool in tools],
tool_choice={"type": "auto"},
```

## Silent cost changes

- Adaptive thinking is on by default when no `thinking` field is sent. Responses can start with thinking blocks; thinking tokens count toward `max_tokens` and are billed as output. A small `max_tokens` can end with `stop_reason: "max_tokens"` after thinking and before text. Read blocks by type, not `content[0]`. Earlier models ran with no thinking when omitted. Lower effort or raise `max_tokens`.
- Tokenizer: Sonnet 5.5 produces about 30 percent more tokens than Sonnet 4.6, Sonnet 4.5 and Haiku 4.5 for the same text. For Haiku 5.5 the docs compare only to Haiku 4.5 (about 30 percent more, tokenizer shared with Claude 4.7 and later), not to Sonnet 4.6 or 4.5. "About 30 percent" depends on content. 1M tokens is about 555k words on the current tokenizer versus 750k earlier. Recount with token counting using the new model ID, and revisit `max_tokens`, chunk sizes and cost baselines.
- Images: both models use the high-resolution tier, up to 2,576 px long edge and up to 4,784 visual tokens per image, versus 1,568 px / 1,568 tokens on Sonnet 4.6, Sonnet 4.5 and Haiku 4.5. A 2000x1500 image costs about 2.5x more tokens on Sonnet 5.5. Downscale when detail is not needed.
- Haiku 5.5 keeps thinking blocks from all earlier assistant turns in context, counted as input tokens (Haiku 4.5 kept only the latest turn). Multi-turn input grows faster. Use thinking block clearing (context editing) to remove older blocks; lower effort also reduces thinking volume.
- Haiku 5.5 does not inject context awareness tags. For an explicit budget in an agentic loop use task budgets (beta).

## Thinking blocks

- A thinking block stays valid only if everything before it is unchanged: system prompt, tools and every earlier message. Failing the prefix check might or might not return 400 on Sonnet 5.5 and Haiku 5.5. When no error is returned, the failing blocks still reach the model and are billed, and Claude works from reasoning about content that has since changed. Keep conversations append-only; change instructions or tools with mid-conversation system messages (supported on Sonnet 5.5, not Sonnet 5). Beta header `inline-tools-2026-09-15` lets a `tool_addition` block define a full tool without losing the prompt cache.
- Blocks record the producing model. Sonnet 5.5 reads blocks from Sonnet 5 or earlier, Opus 4.8 or earlier, Haiku 4.5 or earlier, and Haiku 5.5 (Claude API and Google-managed only); it does not read Opus 5/5.5 or Fable/Mythos. Unreadable blocks are dropped before the model sees them; the request succeeds and they are not billed. Haiku 5.5 to Sonnet 5.5, Opus 5.5, Fable 5.2 keeps reasoning on those platforms. Beta header `thinking-binding-controls-2026-08-01` reports drops in a top-level `input_transformations` array.
- Blocks from Sonnet 5.5, Haiku 5.5, Fable 5.2 and Mythos 5.2 work only in the producing account or a linked one. Another account's block is dropped silently, so replay stored conversations through the producing account (evals, batch replays, multi-tenant stores). The same beta header reveals drops with reason `organization_binding_mismatch`.

## Progress text

- On Sonnet 5.5, notes longer than a sentence or two between tool calls come back as progress-update thinking blocks, empty at the default display `omitted`. UIs streaming those notes go quiet with no error. Shorter remarks stay text.
- Fix: `thinking.display` `"summarized"`, or `"updates"` (beta, header `thinking-display-updates-2026-08-18`, returns updates alone), or thinking type `between_tools`. Render each non-empty thinking block before the `tool_use` block after it.
- Default display is `omitted` on Sonnet 5.5, Sonnet 5 and Haiku 5.5; `summarized` on Sonnet 4.6 and earlier.

## Computer use

- Sonnet 5.5 uses `computer_toolset_20260801`. `computer_20251124` returns 400 on the Claude API (works on Amazon Bedrock with beta header `computer-use-2025-11-24`); Sonnet 5.5 does not accept `computer_20250124` on any platform. Haiku 5.5 uses the same toolset, returns 400 for `computer_20250124`, and supports `browser_toolset_20260801`.
- Remove `fine-grained-tool-streaming-2025-05-14` (400 alongside a toolset entry); use `eager_input_streaming: true` per tool.
- Dispatch on the member `tool_use` name and `toolset_name`, not `input.action`; echo `toolset_name` on results; zoom is on by default (`configs.zoom.enabled` false to disable).

```json
{"type": "computer_toolset_20260801"}
```

## Advisor, refusals, tiers

- Advisor tool (beta). A Sonnet 5.5 executor accepts advisors: Opus 5, Opus 5.5, Sonnet 5.5, Fable 5/5.1/5.2, Mythos 5/5.1/5.2. Opus 4.8/4.7/4.6, Sonnet 5, Sonnet 4.6 and Haiku 5.5 advisors return 400 `invalid_request_error`. Haiku 5.5 as advisor works with Sonnet 5, not Sonnet 5.5. Advice returns encrypted as `advisor_redacted_result`; clients cannot read it.
- Sonnet 5.5 declines in more categories (cyber, bio, frontier_llm, reasoning_extraction, general_harms): HTTP 200 with `stop_reason: "refusal"` and `stop_details`. Handle in code; pipelines that only check for text see empty output. Refusals count against rate limits and are billed in some categories. Server-side fallback (`fallbacks: "default"`, beta) re-runs cyber and frontier_llm declines on Sonnet 5 only. `between_tools` falls back to Sonnet 5 with thinking disabled. The Cyber Verification Program is for legitimate security work blocked by the `cyber` classifier.
- Priority Tier is not supported on Haiku 5.5 or Sonnet 5.5 (service-tiers page); plan capacity separately for any Haiku 4.5 commitment. Haiku 5.5 has no server-side fallback.

## New features

- Sonnet 5.5 (not Sonnet 5): per-message effort (beta), mid-conversation system messages, and mid-conversation tool changes (beta). Per-message effort cannot change under `between_tools`.
- Compaction on demand (beta): beta header `compact-2026-09-04`; a top-level `compaction` parameter returns a signed `compaction` block replacing earlier messages. Kept turns' thinking blocks can stay valid on Sonnet 5.5. Useful when agents near context limits or resend huge histories.

## Sources

- https://platform.claude.com/docs/en/models/sonnet-5-5/overview
- https://platform.claude.com/docs/en/models/sonnet-5-5/whats-new-sonnet-5-5
- https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide
- https://platform.claude.com/docs/en/models/haiku-5-5/overview
- https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5
- https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/build-with-claude/thinking
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://platform.claude.com/docs/en/build-with-claude/preserved-thinking
- https://platform.claude.com/docs/en/api/service-tiers
