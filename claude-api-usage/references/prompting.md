# Prompting and configuring current Claude models

## What this covers
- How to configure and prompt Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5: effort, thinking modes, max_tokens, caching-safe history, progress updates, early stopping, subagents, verification, JSON output, refusals.
- General prompt structure changes (prefill removal, long-context layout, multiwindow agents) and hardening (injection, pasted text, payments).
- Evidence level: all 30 claims are reader-only (one reader, no second check). None were disputed. Treat numbers as documented values to re-test, not guarantees.
- Cost levers: effort level, max_tokens sizing, subagent use, append-only history, structured outputs.
- Silent failures: blank progress updates, early turn ends, skipped checks, truncated thinking, mis-parsed JSON.

## Recognize the opportunity
- Same effort value reused across a model swap, or xhigh/max set globally: see Effort table, Effort recipes.
- Replies cut off, stop_reason max_tokens, small max_tokens carried over from Haiku 4.5 or Sonnet 4.6: see max_tokens.
- HTTP 400 after switching models (thinking disabled, budget_tokens, trailing assistant message, thinking-block mismatch): see Hard 400s.
- Falling cache hit rate in agent loops, harness edits system/tools/history or flips effort: see Append-only history.
- Subagent tokens dominate spend, or self-review subagents appear after work is done: see Subagent cost.
- Large diffs with unrequested tests/docs, or an "ownership" prompt in use: see Scope and ownership.
- UI looks silent during long tool loops: see Progress updates.
- Agent stops after one sub-step, asks needless permission, or says "want me to continue?": see Early stopping, Approval build-up.
- "Done" reported with no test output: see Verification.
- Wrong numbers inside valid JSON, or tools skipped when JSON is requested: see JSON output.
- Users typing mid-task get ignored: see Mid-turn user messages.
- Unexpected stop_reason refusal: see Safeguard refusals.
- Agent reads emails, web pages or pasted text, then acts: see Untrusted content.
- Agent holds payment or record-editing tools: see Payments block.
- Answers use stale versions or prices: see Search triggering.
- Long multi-window agents wrap up early: see Multiwindow agents.

## Rules and numbers

### Effort per model
Levels: low, medium, high, xhigh, max. Level names do not map to equal thinking across models. Set effort explicitly and rerun a sweep per model.

| Model | Default effort | Notes |
|---|---|---|
| Fable 5.2 | high | High gets most of the gain. At high and above it thinks before almost every reply, even a greeting. |
| Opus 5.5 | medium (Opus 5 was high) | Medium matches or beats Opus 5 high on coding evals. |
| Sonnet 5.5 | high (Claude API) | |
| Haiku 5.5 | medium | |

xhigh and max cost many more tokens. Start at medium on Opus 5.5.

### Thinking controls per model (400 behavior)
| Model | Rule |
|---|---|
| Fable 5.2, Opus 5.5 | Always think. Opus 5.5 returns 400 for `thinking: {type: "disabled"}`. |
| Sonnet 5.5 | Lowest mode is `thinking: {type: "between_tools"}`, accepted at high or below. At xhigh or max it returns 400. Takes no `display`, `budget_tokens` or `block_binding` (400). |
| Haiku 5.5 | `budget_tokens` returns 400. Thinking disabled works only at low, medium, high. |
| Claude 4.7 and later | `budget_tokens` returns 400. Use adaptive thinking plus effort. |

- Remove "do not think" instructions when using between_tools: they raise the chance of internal XML tags in visible output.
- Haiku 5.5 at xhigh in multi-turn chat can end a turn with an empty visible reply. Check for empty text.
- Less thinking: lower the effort. Lines like "answer directly without deliberating" did not stop thinking on Fable 5.2 at medium and above, or on Haiku 5.5. Remove old "think less" lines when migrating from Fable 5.1.

### max_tokens
- Thinking tokens count toward `max_tokens` even when thinking content is not returned. A value sized for thinking-off requests can cut replies off.
- Agentic coding: Sonnet 5.5 set 128,000 (the max) and stream. Opus 5.5: 128,000 worked well. Haiku 5.5: up to 128,000.

### Per-message effort (beta)
- Changing top-level `output_config.effort` between requests invalidates the prompt cache for the conversation's messages.
- To vary effort mid-conversation and keep the cache, use per-message effort. Beta header: `mid-conversation-output-config-2026-07-01`. Requires adaptive thinking. A change holds until replaced. With thinking off or between_tools, a per-message effort change returns 400.

### Prefill removed
- Prefilled assistant messages on the last turn return 400 on Claude 4.6 and later. Assistant messages elsewhere in the conversation are unaffected.
- Replacements: structured outputs (`output_config.format` with `json_schema`) for JSON/format; a tool with an enum for classification; direct system instructions for no preamble; move continuations into the user message.
- The prefill advice on the guardrail pages (increase-consistency, reduce-prompt-leak) applies to older models only.

### Long-context layout
- For inputs of 20k+ tokens, put long documents at the top, then query, instructions and examples. A query at the end can improve quality by up to 30 percent in tests.
- Wrap documents in `<document index="n">` with `<source>` and `<document_content>`; ask for quotes first.
- For hallucination control over 20k tokens: extract word-for-word quotes first and base analysis only on them (reduce-hallucinations page).

### Safeguard refusals
- Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 run safety classifiers. A decline is a normal response: `stop_reason: "refusal"` with `stop_details.category`. Handle in client code.
- Categories: cyber, bio, frontier_llm, reasoning_extraction, general_harms, null (Fable 5.2 lists null).
- Prompts that ask the model to write its reasoning into the response can trigger `reasoning_extraction`. Read thinking with `display: "summarized"` instead.
- Haiku 5.5 has no server-side fallback; retrying the same request usually refuses again. Sonnet 5.5 server-side fallback (beta) retries cyber and frontier_llm on Sonnet 5, not bio, reasoning_extraction or general_harms. Opus 5.5 fallback skips reasoning_extraction.
- Benign security or life-sciences work: Cyber Verification Program, Life Sciences Verification Program.

## Gotchas that cause silent waste or failure

### Hard 400s
- Thinking disabled on Opus 5.5; `budget_tokens` on 4.7+; trailing assistant prefill on 4.6+; between_tools at xhigh/max; per-message effort with thinking off. See tables above.

### Append-only history
- On Fable 5.2 (and Opus 5.5, Sonnet 5.5, Haiku 5.5), changing system, tools or earlier messages between requests invalidates later thinking blocks. Messages API returns 400 by default; Batches API drops the blocks.
- Keep history append-only; this also keeps the cache hit rate high. Shorten history with context editing or compaction.
- Put changed instructions in the newest turn or a mid-conversation system message. Resume stored conversations without editing system or tools.
- Opt-in drop: `thinking.block_binding.prefix_mismatch_behavior = "drop_block"` (beta header `thinking-binding-controls-2026-08-01`). The model then re-thinks and uses more output tokens.
- Harness code that rewrites the system prompt, injects a date or tool list per request, or summarizes older turns in place triggers this.

### Progress updates
- Progress updates between tool calls come back as thinking blocks with empty text at the default `thinking.display` of `"omitted"`. A text-only client looks silent; code assuming content[0] is text breaks.
- Set display to `"updates"` (beta, header `thinking-display-updates-2026-08-18`) or `"summarized"`, and render non-empty thinking blocks. On Sonnet 5.5 between_tools, notes return with summary text and need no display field.

### Subagent cost
- Subagents can be a large share of session cost; check which model they default to.
- If Fable 5.2 over-delegates, say in the subagent tool description what a subagent costs, when delegation is worth it, and how to brief one. A longer cost-focused description roughly halved subagent count at high effort. Remove standing "delegate" lines from system prompts, skills and agent files.
- At xhigh and max, Fable 5.2 spawns self-review subagents. On Sonnet 5.5 at xhigh/max the model starts its own review rounds, sometimes with reviewer subagents. Routine work should run at high or below.

### Scope and ownership
- Telling Fable 5.2 it owns the codebase raised output tokens about 70-80 percent and led to unrequested tests, docs and occasional behavior changes. Consolidation of duplicated code: under 10 percent of runs without the sentence, about 75 percent with it. A "no drive-by refactors" rule did not cancel it.
- Sonnet 5.5 adds unrequested tests and docs at every effort level.

### Token budget text
- Showing the model a token budget and remaining amount changes how much Fable 5.2 spends. Removing a large shown budget lowered cost with equivalent performance (coding tasks, high and xhigh). This is prompt text, not the API task-budgets beta.
- On Sonnet 5.5, a countdown after every tool result can make the model misread real user messages as injected text. Do not add your own countdown in interactive sessions.

### Early stopping
- A model may end a turn with text (`end_turn`) while work remains. An unattended loop that treats it as completion stops early. Treat a text-only end as a report, not proof of completion.
- More frequent at low and medium effort on Fable 5.2, Sonnet 5.5, Haiku 5.5 (Haiku mainly with long system prompts at low).

### Verification skipped
- Sonnet 5.5 at low effort, and Haiku 5.5 at low and medium, can report a change done without running a check that exercises it.

### JSON output
- Sonnet 5.5, structured-output requests that need a few steps of working out: often skips thinking and is less accurate.
- At low and medium, thinking can run until max_tokens. Treat `stop_reason: "max_tokens"` as failed even if the JSON looks valid, and retry.
- Haiku 5.5 with thinking off can skip a needed tool call when `output_config.format` is also requested.

### Mid-turn user messages
- Sonnet 5.5 and Haiku 5.5 resist indirect prompt injection and can ignore or flag a real user message placed in a `tool_result`, or a system message right after one.

### Approval build-up
- On Fable 5.2 the model treats "never" as absolute. Stale notes in memory files (for example "never retry") and approval rules cause needless approval requests, especially with several agents.
- A rule listing "sending messages to people outside this conversation" as needing approval made the model hold back about half of its routine requests to colleagues in simulated no-approver tasks.

### Tool-name case
- Sonnet 5.5 occasionally calls a tool with the wrong case (bash for Bash) or a slightly different parameter name.

## Recipes

### Effort recipes
- Rerun an effort sweep per model rather than copying settings. Trivial turns on Fable 5.2: use lower effort.
- Keep cache while varying effort: per-message effort beta (header above), adaptive thinking required.

### Stop-and-report (Sonnet 5.5, cut session cost about a third with no quality change, removed reviewer subagents)
```
When the work the user asked for is done and its checks pass, stop and report. Don't start extra rounds of review or hardening on your own, and don't launch reviewer subagents unless the user asked for a review.
```
Self-started review by the main agent becomes less frequent, not gone.

### Minimal-diff scope (Sonnet 5.5)
```
When the work the user asked for is done and checked, stop and report. Don't add features, tests, files, docs, or refactors that weren't asked for.
```
Also drop ownership phrasing on Fable 5.2 when you want minimal diffs.

### Finish-the-task (low/medium effort; keep your own confirmation step for risky actions)
Sonnet 5.5 and Haiku 5.5 text:
```
Keep working until everything the user asked for is done, and only stop to ask when you can't go on without the user or before a risky step.
```
- Haiku 5.5: low to medium roughly halved early stopping but more than doubled output tokens per attempt.
- Fable 5.2 has its own longer "Finishing work" prompt: halved unfinished sessions at medium, output tokens rose about 30 percent.

### Loop guard for early end_turn
- Keep a checklist or to-do file. If items remain with no blocker, send a short user message naming them, or use a smaller model to check a stated completion condition. Cap automatic continuations at two or three.
- If a background command or subagent is still running, wait and return its output as the next user message.

### Silent-turn nudge
- Count consecutive tool-calling steps that show the user nothing (use display updates or summarized so counts work). After several (for example 5), append a turn-scoped system message; stop after 2-3 reminders. Append and leave it in messages so cache and thinking blocks stay valid.
- Beta: `clear_at: "next_user_message"`, header `mid-conversation-system-clear-at-2026-08-21`.
```
The user hasn't heard from you in a while: say in a few words what you're doing, then continue.
```
About halved the longest silent stretch with no measurable cost change.

### Verification paragraph (Sonnet 5.5 low; Haiku 5.5 low/medium)
- Add a paragraph requiring a real test, type-check or build; syntax-only checks do not count; install declared dependencies with the project's package manager, never sudo. Costs slightly more tokens per task; performance improved. Applies where code can be run, built or type-checked. (The claim set does not give the verbatim paragraph; write it to those requirements.)

### JSON on reasoning tasks (Sonnet 5.5)
- Use adaptive thinking (not between_tools) and end the system prompt with `Think the problem through before you answer.`, or use xhigh. At high effort the line brings accuracy close to xhigh for a modest token increase.
- Without structured outputs, parse the last JSON value in text blocks (try parsing from each `{` or `[`, keep the last), not first `{` to last `}`.
- Splitting into two requests was accurate but very high cost and latency.

### JSON plus tools (Haiku 5.5)
- Use adaptive thinking (omit the `thinking` field), remove `output_config.format` from tool-needing requests, or force the call with `tool_choice` (no text before the call). If thinking must stay off:
```
The JSON output format applies to your final answer only. When you need a tool, call it first, with no text before the call, and write the JSON once you have the results.
```

### Mid-turn user text
- Never put user text inside `tool_result`. Append the user's words as a text block after the last tool_result in the same user message. Keep harness notices in a separate mid-conversation system message, never in the same block as the user's words. Send reminders sparingly, not every step.

### Tolerant tool calls
- Accept unambiguous matches, or return a `tool_result` with `is_error: true` that states the exact expected name, so the model self-corrects.

### Search triggering (Haiku 5.5)
- Give a search tool plus today's date (system prompt or tool description), rendered once per conversation. Add the "training data ends well before today's date" nudge for long prompts or low effort. Avoid blanket "always search": it made the model search half of no-search prompts without better answers. The nudge added searches in only 0-3 percent of tries on prompts needing none.
- Do not change the date mid-conversation (it edits system/tools); put the new date in the newest turn.
- Sonnet 5.5 chat needs a similar "search specifics that may have changed" line and no "minimize tool calls" language.

### Time budget for multiagent teams (Opus 5.5)
- Append elapsed against a budget to each message, for example `elapsed 340s / 1200s`. Keep a hard timeout (budget is advisory); set it above the target and test quality. If no budget is known, show elapsed time alone plus: `Time matters here: do not spend time that can be avoided, and the earlier a correct result is obtained, the better.`
- Budgets kept more agents working in parallel rather than reducing work; quality was comparable to a single agent in research-task tests.

### Approval hygiene (Fable 5.2)
- Name routine steps that need no approval, narrow stop-on-first-error conditions, write "ask for approval before deleting files" instead of "never delete files", and reply to approval requests with the specific action, not "continue".

### Multiwindow agents
- Use a different first-window prompt that sets up tests and scripts; keep tests in a structured file (`tests.json`), an `init.sh`, progress notes, and git for state. Consider a fresh window over compaction, and tell the agent exactly how to resume.
- Tell the model its context will be compacted so it does not stop early:
```
Your context window will be automatically compacted as it approaches its limit... do not stop tasks early due to token budget concerns.
```
- Remind: `It is unacceptable to remove or edit tests`.
- Context awareness is listed for Sonnet 5, Sonnet 4.6, Sonnet 4.5 (retired on the Claude API) and Haiku 4.5.

### Untrusted content
- Deliver third-party content (emails, web pages, OCR) only in `tool_result` blocks, never in system or plain user text. Describe its source in the tool description, JSON-encode the payload, state an untrusted-content policy in the system prompt, and put no instructions of your own in tool results.
- Screen with a Haiku 5.5 classifier using `output_config.format` json_schema, a boolean field and `additionalProperties: false`. Screeners can decline: treat `stop_reason: "refusal"` as a harmful or injection verdict. Apply least privilege and red-team the agent.

### Pasted text (Opus 5.5)
- Wrap each user-pasted block in matching tags carrying the same random per-request ID, each tag on its own line, and add a system-prompt note explaining the tags:
```
<pasted_content id="ab12">
...
</pasted_content id="ab12">
```
- App generates the ID; never show it to the user. Can make the model slightly more cautious. Tags can be imitated, so combine with other defenses.

### Visual input
- For dense charts, diagrams or technical drawings, give Opus 5.5 or Sonnet 5.5 a crop/zoom tool or a container with PIL and OpenCV (cookbook: multimodal-crop-tool). Sonnet 5.5 charts: tools at high effort beat no tools at max at a fraction of cost; technical drawings: tools help from high up, most at xhigh and max. Higher-resolution images also help. Re-test scaffolding built for earlier models, since Opus 5.5 reads charts better unaided.

### Payments block
- Anthropic recommends a verbatim system-prompt block (in the best-practices page; not reproduced in the claim set) for agents handling payments, account numbers or records others rely on. It tells Claude never to initiate or release payments itself. It guides but does not enforce: require a person to approve any call to a tool that can move money.
- Agent must never pay: give a request/queue tool, no money-moving tool. Only payment tool waits for approval: add a separate queue tool. Agent meant to pay: omit the sentences starting "Never initiate" and "Prepare the payment request". On Managed Agents see "Approve risky actions". The block can change handling of ordinary work, so test it.

## Disputed or unverified
- No claim was disputed. All 30 are reader-only (single reader, no independent check). Re-check the numbers (70-80 percent token rise, one-third cost cut, 30 percent, 0-3 percent, up to 30 percent) and beta header strings against the source pages before hard-coding.
- The verification paragraph (Sonnet 5.5 page, lines 143-149) and the payments block (best-practices page, lines 637-653) are described but their verbatim text is not in the claim set; read the source pages for it.

## Sources
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-5
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
- https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks
