---
name: credential-handoff
description: Drive authenticated setup that needs values from a third-party dashboard into local or deployment configuration. Use when the user can log in through a connected browser but the agent can safely handle discovery, capture, routing, and verification afterward.
---

# Credential Handoff

Use this skill for API keys, webhook URLs, shared tokens, OAuth handoffs, dashboard settings, and deployment secrets when the user's authentication is the only human-controlled gate. The goal is a completed setup with one concise human action, not a tutorial about secret plumbing.

## Core rule

Treat a logged-in browser as an authenticated handoff, not as a blocker. Separate these states:

- `Human gate`: the user must log in, complete MFA, approve an OAuth screen, or make an explicitly irreversible choice.
- `Agent work`: inspect the repository, navigate the visible authenticated dashboard, locate the exact value, write local configuration, upload authorized deployment secrets, and verify names/status.
- `True blocker`: the service is unavailable, the value does not exist, the destination is unknown, or the requested external mutation needs a decision the user has not given.

Never turn `the user needs to log in` into `the user must learn five dashboards, WSL, and a command sequence`. Open the right page and ask for the smallest possible human action.

## First pass

1. Inspect the repository for the expected variable names, ignored local files, deployment config, existing setup scripts, and verification commands. Use `rg`; never print values from `.env`, `.dev.vars`, or secret stores.
2. Inspect available connected browser sessions and tabs before declaring a credential blocker.
3. If a suitable signed-in tab exists, continue through it. If not, open the exact login or authorization URL and say only: `Log in here (and complete MFA if prompted); tell me when you are in.`
4. In the same turn, create or reuse a local handoff surface when the user needs to provide more than one value. Prefer a loopback browser form over terminal copy/paste.

## Browser and secret boundaries

- Do not ask the user to reveal passwords, MFA codes, cookies, browser storage, private keys, or session tokens in chat.
- Do not inspect cookies, password-manager contents, hidden browser storage, or network traffic to obtain credentials.
- After the user has authenticated, the agent may read values visibly exposed by the authorized dashboard when that is the requested setup. Keep them in memory or send them only to the intended local/deployment destination; never put them in chat, logs, URLs, screenshots, generated docs, or source control.
- Do not enter credentials or secrets into an external service on the user's behalf. The user owns login, MFA, OAuth consent, and any external final-approval step.
- Close or obscure token-bearing tabs when the handoff is complete, while leaving the local status page available if it helps the user.

## Live handoff pattern

For dashboard copy/paste work, start a small loopback form in the repository's existing runtime. The form should:

- show the exact source link, the exact field/module/branch to inspect, and one save action;
- keep secret inputs masked and disable caching;
- write idempotently to the ignored local file (`.env`, `.dev.vars`, or the repository equivalent);
- offer explicit staging/production choices only when those writes are in scope;
- run only on `127.0.0.1`, never put secret values in query strings, and never log request bodies; and
- display status such as `Saved locally`, `Uploaded staging`, or `Needs attention` without echoing values.

Open the source dashboard and the local form for the user. If the dashboard exposes a copy button, use the visible UI. If the agent cannot safely capture a value, ask the user for one paste into the local form, not into chat.

## Route values to destinations

Resolve destinations from the repository rather than guessing:

- local development -> the ignored local env file;
- Cloudflare/Wrangler -> `wrangler secret put` or the project's existing deployment helper;
- GitHub/CI -> the repository's secret store only when the workflow actually consumes that name; and
- public client code -> reject the destination if the value is secret.

Use the project's pinned package manager and authenticated CLI session when available. A CLI that is already authenticated is evidence that the agent can perform the write; do not send the user through a second manual setup path.

Verify secret names, target environments, and command exit status. Never verify by printing the secret value. If a first upload fails, distinguish auth, missing worker/project, subprocess, and validation errors, then retry the narrow fix instead of returning a wall of commands.

## Response contract

Keep the handoff glanceable. Lead with:

```text
State: <ready / waiting for login / needs one value / blocked>
Open: <live local form or exact external login link>
Human: <one action, if any>
Done: <local file and destination names, never values>
```

Only include detailed variable movement when it explains a real remaining decision or safety boundary. Once the user completes the human gate, continue automatically through capture, writes, and verification. Do not stop at a plan, ask for confirmation to create the local handoff, or make the user reconstruct commands from prose.

## Completion checklist

- The expected names and destinations match repository code and deployment config.
- Local values were written to an ignored file, or the exact failure is surfaced.
- Authorized deployment uploads completed or each failed destination is named without its value.
- Verification checks status/names and does not leak secrets.
- The final response states the one human gate that occurred and any remaining owner acceptance test.
