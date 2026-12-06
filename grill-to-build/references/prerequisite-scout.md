# Prerequisite Scout

## Contents

- Purpose
- 1. Gather the tickets
- 2. Extract prerequisites
- 3. Probe
- 4. Find the human actions
- 5. Write the ledger and mark the tickets
- 6. Hand off the pack
- 7. Keep it current during the build

## Purpose

The prerequisite scout runs once the tickets exist and before any ticket starts. It finds everything the build will need from outside the repository, so a missing account, approval or file surfaces now instead of halfway through a ticket. Its output is a ledger, a `## Human actions` section in every ticket, and a handoff that tells the user where the tickets are, which tickets will need them, and which steps will be done without them.

A **human action** is a step only the user can take: it needs their identity, their money, their judgement, their legal acceptance or their hands. The agent does everything else, including every step that a decision the user has already made and recorded covers (step 4).

Probes are read-only. During the scout the agent installs nothing, downloads nothing, signs in to nothing and reads no secret value. Its only writes are `PREREQUISITES.md` and the ticket sections.

If the host offers a prerequisite-scout agent or skill, it may run steps 1 to 3. Steps 4 to 7 and their outputs stay the same.

## 1. Gather the tickets

Read every ticket in dependency order, then the parts of `SPEC.md`, `ADR.md` and `PROJECT.md` the tickets point at. Prerequisites hide in scope lines, notes, external contracts and the definition of done.

Done when every ticket is on your list in the order the build reaches it, including the ones that end the build: release, deployment, store submission, sign-off.

## 2. Extract prerequisites

For each ticket, name everything it needs that the repository does not already contain. Read each scope line and acceptance criterion as a question: _what has to exist for this to pass?_ Look for:

- **Tools**: runtimes, SDKs, CLIs, compilers, emulators, container images, at the versions the SPEC pins.
- **Files**: licensed assets, fonts, sample media, fixtures, data exports, certificates.
- **Sources**: private repositories, packages and upstream projects the ticket depends on, and whether the agent can read them.
- **Access**: accounts, API keys, registries, package scopes, deploy targets, domains and DNS, app stores, payment providers.
- **Hardware**: a phone, a device, a GPU, a second machine, a physical product.
- **Human gates**: approvals, reviews, verdicts, decisions, someone's hands on a device.
- **Time gates**: review queues, quota resets, release windows, anything that happens "on a later day".

Merge duplicates into one row that names every ticket needing it.

Done when every acceptance criterion of every ticket has been read for prerequisites.

## 3. Probe

Check each prerequisite with the cheapest probe that proves it: a path test, `--version`, a package manager query, a read of the repository's config, a read-only API or CLI status call. Check that access exists without reading or printing a secret's value: an environment variable's name, a CLI's "who am I", a repository you can list.

Mark each row:

- **ready**: a probe proved it, and you have the exact path, command, package or account.
- **missing**: a probe proved it absent.
- **unclear**: no read-only probe could settle it, such as access you cannot test without writing, or a file whose version you cannot read.

A row is ready only on a probe's evidence. Memory, docs that say it was set up and a matching name are leads; they leave the row unclear until probed.

Done when every row has a status backed by a named probe.

## 4. Find the human actions

Sort every missing or unclear row, in this order:

1. **Settle it by lookup.** A fact that a lookup can settle (the repository, its docs, the provider's documentation, a read-only status call) is settled now, before anything is put to the user, and the row becomes ready or missing. State each uncertainty that remains once, in the one row it belongs to; other tickets cite that row.
2. **The agent can supply it** within the user's existing authorization (a dev dependency, a local tool, a generated fixture). Add it to that ticket's Scope; it is not a human action.
3. **A decision the user already made covers it.** A decision covers the steps that carrying it out requires, such as its deploys, merges, releases and credential placement. A decision is recorded when it stands in an accepted `ADR.md` entry, an agreed rule in `PROJECT.md` or the user's answer in the discovery record. Name the decision and the step it requires. The agent does the step at its ticket and reports it afterwards; it never goes back to the user as an approval. List it as a **covered step**, apart from the human actions. The step stays a human action when carrying out the decision needs the user's identity, money, legal acceptance or hands, or goes beyond what the decision names (another target, another spend, another audience), because that judgement is not yet given.
4. **Only the user can supply it.** That is a human action. Typical ones: creating or signing in to an account, granting OAuth or repository access, creating an API key, paying or changing a plan, accepting terms, changing DNS at their registrar, submitting to an app store, providing a licensed file they hold, approving a design or a release that no recorded decision covers, testing on their own device.

A human action that is really an unresolved product choice goes back to discovery instead: resolve it, update `PROJECT.md` and ADR, and adjust SPEC and tickets.

Give each human action:

- **What**: one concrete action, with where the user does it (a link, a settings page, a device).
- **Ticket**: the first ticket it blocks, and any others that need it.
- **When**: _before work starts_ (blocks the first ticket or the whole build), _at its ticket_ (needed when that ticket starts), or _at the end_ (acceptance on a real device, release approval, sign-off).
- **Why**: what fails without it, in one line.

Give each covered step:

- **Step**: the one action the agent will take.
- **Ticket**: the ticket at which it happens.
- **Decision**: where the covering decision is recorded.
- **Report**: what the agent sends afterwards, and where.

Done when every missing and unclear row is settled by lookup, in a ticket's Scope, a covered step with all four fields, or a human action with all four fields, and each remaining uncertainty is stated once.

## 5. Write the ledger and mark the tickets

Write `PREREQUISITES.md` at the project root:

```md
# Prerequisites

Scouted: YYYY-MM-DD. Ready: N. Missing: N. Unclear: N.

| Prerequisite | Needed by | Found at | Status | Human action | When |
| --- | --- | --- | --- | --- | --- |
| Node.js 22 | PRJ-001 | `node --version` 22.11.0 | ready | None | - |
| Stripe test-mode account | PRJ-004, PRJ-006 | No key in `.env.example` | missing | HA-1 | at its ticket |
| Production deploy target | PRJ-007 | No deploy yet | missing | Covered | at its ticket |

## Human actions

### HA-1 - Create a Stripe account in test mode

- **Ticket:** PRJ-004 (also PRJ-006)
- **When:** at its ticket
- **Where:** https://dashboard.stripe.com/register
- **Why:** checkout tests need a test-mode secret key.
- **Status:** open

## Covered by decisions already made

The agent does these steps at their ticket and reports each afterwards. They need nothing from you.

### PRJ-007

- Deploy the service to production. **Decision:** ADR-004. **Report:** the deploy URL and the smoke-check result, sent when the deploy finishes.
```

`Found at` holds the exact path, command or package for ready rows, so the build reuses it instead of rediscovering it. Number human actions `HA-1`, `HA-2` and so on, in the order the build reaches them. The `Human action` column holds an `HA-` ID, `Covered` for a covered step, or `None`. List the covered steps under their ticket, in build order, and write `None.` under the heading when no decision covers a step.

Give every ticket a `## Human actions` section after Dependencies. List each human action it needs with its ID, title and when, or write `None.` A ticket that is blocked until an action is done says so on its first line.

Done when every ticket has the section, every human action in the ledger appears in each ticket that needs it, and every covered step sits under its ticket with its decision and report.

## 6. Hand off the pack

End the stage with one message, also when the request ends at the build pack:

1. **Where the pack is**: the paths to the tickets folder, `SPEC.md` and `PREREQUISITES.md`, and the number of tickets.
2. **Human actions**, grouped:
   - _Before work starts_: each action with its link.
   - _By ticket_, in build order: "PRJ-004 and PRJ-006 need HA-1: create a Stripe account in test mode."
   - _At the end_: device checks, approvals and sign-offs, so they are known now and asked for later.
3. **Covered by decisions already made**: one line naming that section of `PREREQUISITES.md` and the number of steps in it, which the agent does and reports afterwards. Leave the line out when the section says `None.`
4. **What could not be checked**, if anything.
5. **The choice**: the user can do the up-front actions now while the agent starts building, or leave each one until its ticket. Leaving them is the default. Either way, the agent raises each open action again before its ticket starts.

When no ticket needs a human action, say so in one line.

Done when the user has the ticket location, every human action named against its ticket, and the covered steps pointed to.

## 7. Keep it current during the build

- **Before starting a ticket**, read its `## Human actions`. Raise any open ones before work on that ticket begins, together with any open actions for the next few tickets, so the user gets one batch instead of an interruption per ticket. Continue with tickets that do not depend on them.
- **At a covered step's ticket**, do the step, send the report the ledger names and mark the step `done` in the ledger. Never raise it as an approval.
- **When the user says an action is done**, probe again, then mark it `done` in the ledger and the ticket.
- **When tickets change** (new ticket, changed scope, moved deployment target), rerun steps 2 to 5 for those tickets and update the ledger in place.
- **At the end of the build**, repeat every human action still open, starting with the end-of-build gates.
