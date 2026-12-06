---
name: leftovers
description: "Leftovers: keep everything a turn leaves hanging in a LEFTOVERS.md ledger, one disposition per row, and out of replies. Use when a turn, report or notification is about to end with something unproven, caveated or still to do; when a subagent's report carries 'not verified', 'judgment calls' or 'things to know'; when briefing workers; and when someone asks what is still open."
---

# Leftovers

## Definition

A leftover is anything a turn leaves hanging that is not the answer: an unproven check, a caveat, a "for your information", a thing noticed in passing, a follow-up, a risk accepted, or something waiting on someone else. Every row has exactly one disposition: Fixed, Fix now, Ticket, Scheduled, Dropped or Needs <owner>. Fixed and Dropped rows are closed. A Ticket row is closed here once the ticket file in tickets/ carries the item, and the ticket owns it from then on. Fix now and Scheduled rows are open until the fix lands or the trigger passes.

Where the project keeps its tickets elsewhere, such as an issue tracker, a Ticket row closes once the issue carries the item.

`<owner>` is the name of the person the work is for. A Needs <owner> row is open until the owner answers and the answer is carried out.

## The ledger

One `LEFTOVERS.md` per project, at the root of the project's private planning repository or folder. A run with no planning repository keeps it in its scratch folder and moves it to a durable home before the scratch is cleaned up.

Each row records:

| # | Leftover | Came from | Disposition | Owner or trigger | Status |
| --- | --- | --- | --- | --- | --- |

- **#**: the next number. Rows are appended and never deleted or renumbered; closing a row changes its disposition and status in place.
- **Leftover**: the fact, written plainly ("The Windows run was not observed").
- **Came from**: the turn, ticket or subagent that produced it.
- **Owner or trigger**: the evidence that closed it, or who is doing it and what ends it.
- **Status**: open or closed, by the definition.

The file opens with a status line counting open and closed rows. For the file template, and for a planning repository that changes only through pull requests, read [`references/ledger-file.md`](references/ledger-file.md).

## Steps

### 1. Write the row when the leftover appears

The moment a leftover shows up (in your own work, in a check you could not run, in a subagent's report), append its row. A subagent's "not verified", "judgment calls" and "things to know" are leftovers: the parent ledgers them under that subagent's name.

Done when every leftover met so far has a row.

### 2. Give the row its disposition in the same turn

Take the first that fits, and meet its test:

1. **Fixed**: done now, by a few commands or a subagent that has finished. The row holds the evidence (commit, output, path).
2. **Fix now**: a fix already under way, in this turn or by a running worker. The row names who and what lands it, and becomes Fixed when it does.
3. **Ticket**: an existing ticket takes it. Add the item to that ticket's scope, checks or notes in the same change; the row holds the ticket id.
4. **Scheduled**: it waits on a named trigger (a date, an event, a release), and a watcher or check that fires on it exists now. The row names both.
5. **Dropped**: a one-line reason the owner would accept on reading it: out of scope (name the scope), covered elsewhere (point to it), or superseded (name what replaced it).
6. **Needs <owner>**: only the owner can decide or do it. Send it this turn wherever the owner has said to raise things only they can do, or as its own short ask in plain chat when they have said nothing. Put the notice's link, or the turn that asked, in the row, and keep working on everything else.

Done when every row has exactly one disposition that passes its test.

### 3. Send outcomes

Every reply, status update, notification and pull request description reports outcomes: what is done, with its evidence, and anything the request asked for that is not done. Read the draft once before sending; each leftover in it moves to the ledger (steps 1 and 2) and its sentence leaves the draft. The draft may end with one line, `Leftovers: <n> open, <ledger link>`, and says nothing more about any row.

Done when the draft holds outcomes only and the closing count matches the ledger's status line.

### 4. Brief workers

Give every subagent or worker this line:

> Leftovers: anything your work leaves hanging that is not the result goes in one plain list headed "Leftovers" at the very end of your report, each item with what it is, why it is open and the disposition you recommend (Fixed, Fix now, Ticket, Scheduled, Dropped or Needs <owner>); keep the rest of the report to outcomes.

When the report arrives, step 1 applies to every item in that list and to any caveat elsewhere in the report.

### 5. Answer "what is still open"

Read the open rows from the ledger and walk each against its test: the fix is still under way, the trigger has not passed and its watcher exists, the owner's notice went out. A row that fails gets a new disposition now. Answer with the open rows and the link.

Done when every open row has a live owner or trigger and the status line matches the table.
