# The ledger file

## Template

Create the file on the first leftover. The definition goes in verbatim from `SKILL.md`, with `<owner>` replaced by the owner's name, so anyone opening the file reads the rules beside the rows.

```markdown
# Leftovers

Open: 1. Closed: 2. Rows: 3.
Updated <date and time in the owner's time zone>.

<the definition from SKILL.md>

| # | Leftover | Came from | Disposition | Owner or trigger | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | The Windows run of the fix was not observed | deploy turn | Fixed | Ran the suite on Windows: 41 passed | closed |
| 2 | The config doc still names the old flag | noticed while editing | Ticket 212 | Ticket 212 lists the file in its scope | closed |
| 3 | The flaky sync test may be a real race | review subagent | Scheduled | Next nightly run; the `nightly-sync-check` watcher reads the result | open |
```

Write the ticket or issue id into the Disposition cell (`Ticket 212`).

## A planning repository that changes only through pull requests

Rows still get written the moment a leftover appears, so keep a working addenda file in the run's scratch folder or the planning repository's working notes: each new row with its disposition, and each change to an existing row (closed, re-disposed) as one line naming the row number. At each milestone, and before the run ends, sync: apply the addenda to `LEFTOVERS.md` in one pull request, update the status line, note in it which rows the sync covered, and start a fresh addenda file. The open count in a reply comes from the ledger plus the unsynced addenda.

## Moving a scratch ledger

Before cleaning up a run's scratch folder, copy its ledger (and any addenda) to a durable home: the project's planning repository when one exists, otherwise a private repository or notes location the owner already uses. Link the new location in the run's final report, then delete the scratch copy.
