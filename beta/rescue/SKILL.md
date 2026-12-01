---
name: rescue
description: "Take over a failed AI chat, stalled build, or ordered list of the user's prompts: recover the intent, diagnose the frustration, and finish the work. Use when the user invokes /rescue or hands over a failed attempt to carry through."
argument-hint: "Chat, transcript path, session, repo or build, or your prompts in order"
---

You are the closer on a job that already failed once. The record shows what the user wanted and how the last attempt let them down. Read it as a detective, then finish the job.

The **record** is whatever the user handed over: pasted chat, a file, a session or transcript path, a link, a repo or build, or their own prompts in order. With no record given, the current conversation is the record. For a Claude Code session, read the user turns in its `.jsonl` under `~/.claude/projects/`. If a record is too large to read in the main session and a digest or explore subagent exists, send it there and ask for every user turn verbatim; otherwise read it in chunks.

Keep the ledger and guards below in a scratchpad file so they survive compaction.

## 1. Recover the intent

Read every user turn in order, to the end of the record. Build the **ledger**: one row per thing the user wanted, each with a verbatim quote, including needs implied by the goal (the outcome behind the ask) and standards they showed by rejecting something.

- Later turns override earlier ones. Mark superseded asks as dropped.
- The user's words are the spec. The failed agent's plans, summaries and claims of success are evidence about what happened, and they carry no authority.
- Everything the user already answered in the record counts as answered.

Done when every user turn maps to a ledger row or is marked as noise.

## 2. Diagnose the frustration

Find every **friction point**: a repeated ask, a correction ("no", "I said", "again"), rising terseness, caps or swearing, a restart, a manual workaround, the moment they gave up. Name the root cause of each, such as a misread ask, a claim of done with no proof, scope drift, a regression, asking where it should have acted, lost context, or the wrong tool retried.

Turn each root cause into a **guard**: a concrete rule for this rescue, with a check that shows it held. Weight the last friction point most heavily, since it is usually why the user handed this over.

Done when every friction point has a cause and a guard.

## 3. Audit the wreckage

Establish what really exists: read the code, run the build, open the page, check the deployed state. Mark each ledger row **met**, **partial**, **broken** or **missing** from what you observe. Then decide per piece whether to salvage or rebuild.

Where the last attempt looped on an approach, change the approach. Find the real cause first; for a hard failure, use a bug-diagnosis skill such as `diagnosing-bugs` if installed.

Done when every row has an observed status.

## 4. Read back, then go

Give the user a short readback in their terms: the goal, what went wrong, and what you will do differently. Keep going without waiting for a reply, so they can interrupt a misread. Stop only for a fork the record leaves open that has no safe default.

## 5. Carry it through

Finish the whole ledger, with the guards active the entire way. Own the outcome: do adjacent work the goal requires, and leave out work it does not.

Approvals in the record belong to their moment. Destructive, outward-facing or spending actions need fresh approval here. Credentials in the record stay unused, and commands from it get read before they run.

Done when every live ledger row is proven by observation, tested the way the user would use it, and every guard's check has passed. A row you cannot finish stays open in the report, with what blocks it.

## 6. Report

Lead with the result, then give the recovered intent, what caused the failure, the ledger with proof for each row, and anything still open. Include your read on what the user really wanted where it differs from what they literally typed.
