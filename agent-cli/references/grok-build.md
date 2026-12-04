# Grok Build

Read for the Grok Build CLI (formerly Cursor Agent). The installer links `grok`,
`agent` and `cursor-agent` to the same binary; prefer `grok`. Confirm identity with
`grok --version`, which reports `grok <version> (...) [unified]`. The desktop app
(Agents Window) is a separate surface and is not driven from this reference.

## Check the sign-in route

```text
grok status --format json
```

Require `"status": "authenticated"` and `"isAuthenticated": true`. A signed-out
install reports `"status": "unauthenticated"`. Sign-in belongs to the account
owner (`grok login`, or `grok login --device-auth` on a remote host); the worker
does not start it. A model listing does not prove quota: a usage-limit or
action-required error is `blocked`, and enabling extra spending needs its own
authorization. Do not weaken permissions to repair authentication or quota
failures, and do not switch to another account or API key without approval.

## Headless task

Set the workspace with `--cwd` and pass the prompt as the `-p` value:

```text
grok -p "Read TASK.md and answer its questions."
  --cwd WORKSPACE --model MODEL --output-format json
  --permission-mode plan
```

Choose the permission mode by what the task may do:

| Mode | Headless behavior |
| --- | --- |
| `plan` | Reads and answers; makes no changes. Use for parent-written answers. |
| `default`, `dontAsk`, `acceptEdits` | Any tool needing approval, including a file write, is not run and ends the run as an error. |
| `--always-approve` (alias `--yolo`) | Runs every tool, file writes included. |

A headless run cannot answer an approval prompt. For child edits, `--always-approve`
is a broad permission change, not a write-only switch: use it only in an isolated
workspace under an existing authorization, narrow it with `--allow` and `--deny`
rules, or return a patch for the parent to apply. `--sandbox PROFILE` (or
`GROK_SANDBOX`) is a further control; qualify the profile on the host before
relying on it. The hidden legacy flags `--force`, `--trust` and `--workspace` are
still accepted; do not add them to new commands.

Models come from `grok models`. An unknown `--model` exits 1 and stderr lists the
valid IDs, including effort variants such as `MODEL-high`. `--reasoning-effort
EFFORT` (alias `--effort`) is accepted, but the result's `modelUsage` names only
the base model, so record the requested effort as unconfirmed by the envelope.
`--max-turns N` stops a runaway run: it exits 1 with `stopReason`
`max_turn_requests`.

## Decode the result

The exit code alone is not success. A write blocked for approval still exits 0
with stderr `permission required: ... was not run, as a headless run cannot ask
for approval`.

For `--output-format json`, require `type: "result"`, `subtype: "success"`,
`is_error: false` and `stopReason: "end_turn"`, then validate `result` (the same
text as `text`) against the task. A blocked tool gives `subtype: "error"`,
`is_error: true` and `stopReason: "cancelled"`. A rejected model or flag exits
non-zero with `{"type":"error"}` or no JSON. Retain `session_id`, `num_turns`,
`usage` and `modelUsage` as evidence.

For `--output-format streaming-json`, read newline-delimited events through the
final `{"type":"end"}` event, which carries `stopReason`, `sessionId` and `usage`.
Do not append partial deltas and the final text twice.

## Resume, interactive chat or handoff

`grok -p "..." -r SESSION_ID --output-format json` continues an earlier headless
session; check that its `cwd` matches the task. For a persistent chat, run `grok`
without `-p` in the workspace and a persistent terminal, with at most one initial
prompt, and verify the accepted turn before handoff.

Checked live on 2026-12-04 with `grok` 2.0.9 on Linux x64, plus the official
[headless guide](https://docs.grok.com/build/cli/headless-scripting) and
[CLI reference](https://docs.grok.com/build/cli/reference).
Installed behavior governs each run; re-check help after an update.
