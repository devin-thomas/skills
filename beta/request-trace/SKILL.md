---
name: request-trace
description: "Request trace: every statement of the user's request quoted verbatim as a numbered row, with a reading, an owner, a status and evidence, kept in a file and checked against the work. Use before the first plan of any request with several parts or more than a few sentences (dictated prompts especially), before briefing a subagent or session, at each milestone and before reporting anything finished, and when the user says something was missed or asks you to re-read their prompt."
---

# Request trace

The user's words are the specification. A plan made from your summary of them drops statements; a **trace** keeps every one. Work from the trace, brief from the trace, report from the trace.

## Steps

### 1. Save the request verbatim

Create `REQUEST-TRACE.md` in the project's docs or build pack (in the scratchpad when there is no project), and paste the whole request at the top under "Original request, verbatim", exactly as written, slash commands and asides included. Context can be compacted in a long session; this copy cannot.

Done when the file holds the full text and a character count that matches the message.

### 2. Split it into rows

Go through the request sentence by sentence. Each statement that carries a want, a constraint, a fact about the user's world, a preference, an example, a "maybe", a complaint about past work, a named tool or skill, or a number becomes one row, quoted in the user's words. A sentence with two statements becomes two rows. Asides and hedged ideas are rows: "maybe we need X" obliges you to evaluate X and say what you found.

Done when every sentence of the request maps to at least one row, and the count of sentences without a row is zero (pure greetings excepted, listed as such).

### 3. Mark the anchors

An **anchor** is a row that sets scope or order: a named primary target ("the base machine"), a priority or sequence ("first", "only"), a quality bar ("better than X"), a deadline or budget, an audience, a place the result must end up ("goes back into the game"). Mark each anchor. Anchors outrank whatever pipeline already exists in the repo: when an existing path covers less than an anchor says, the anchor wins and the gap becomes work.

Done when each anchor row is marked and you can state, in one line each, what it rules in and what it rules out.

### 4. Write a reading beside each row

For each row write what it obliges you to do or to find out. Where a row has two plausible readings that change scope, write both. Resolve them from the repo, the user's standing instructions and their track record. Readings of anchors that stay unresolved are the grill: ask them once, together, at the start, the way the user's own rules for questions say to. Every other row gets its most generous reading and a note that you chose it.

Done when no row has an empty reading and every unresolved anchor reading has been asked.

### 5. Give every row an owner

Plan from the rows. Each row gets an owner (you, a named lane, a named worker) or the words "not doing now" with the reason. Tell the user the "not doing now" rows before the work starts, in their words, so they can overrule you while it is cheap.

Done when no row is without an owner or a stated deferral, and the deferrals have been said to the user.

### 6. Brief with the rows

A subagent or session sees only what you write. Every brief carries, quoted verbatim, the rows that worker owns and all anchor rows, under a heading such as "The owner's words". Your framing goes around the quotes, never in place of them.

Done when each brief sent contains its rows as quotes.

### 7. Keep the trace live

When the user sends a new message during the work, add its statements as rows under "Later direction" before acting on it. At each milestone re-read the original request text itself, then update every row's status and evidence.

Statuses: `Not started`, `In progress`, `Partly`, `Done`, `Not done`. `Done` needs evidence someone else could check: a path, a command and its output, a commit, a URL, a measurement. "Done" on your own say-so is `Partly`.

### 8. Report from the trace

Before saying anything is finished, read the request once more and walk every row. The report leads with the rows that are `Partly` or `Not done`, in the user's words, with what is missing and what happens next; then the counts (done, partly, not done); then the rest. A row that is neither `Done` with evidence nor named in the report blocks the word "finished".

Done when the final report's counts equal the table's and every non-`Done` row appears in the report.

## The file

```markdown
# Request trace

## Original request, verbatim

> (the whole message, unedited)

## Rows

| # | Their words | Anchor | Reading | Owner | Status | Evidence or gap |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | "…" | yes: primary target | Build for X first; other targets follow | lane: x-player | Not started | |

## Later direction

| # | When | Their words | Anchor | Reading | Owner | Status | Evidence or gap |
| --- | --- | --- | --- | --- | --- | --- | --- |
```

## Why this exists

A long request, dictated ones especially, loses statements when an agent reads it once and plans from memory or a summary. Anchors get overridden by whatever pipeline already exists, and asides like "maybe research X" are never started until the user asks for a re-read. The trace keeps every statement in view from the first plan to the final report.
