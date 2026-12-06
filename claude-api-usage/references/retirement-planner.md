# Retirement planner

## What this covers

- Deprecated, retiring and already-retired Claude models on the Claude API (Anthropic-operated platforms), with dates and replacements.
- Fast-mode removals, which end before the model does.
- Items within 30 days of 2026-11-17 (on or before 2026-12-17) and floor dates that have already passed.
- How to check the live state yourself.

Dates are the Claude API dates. Amazon Bedrock and Claude Models on Google Cloud (Google managed) set their own schedules, so a model retired here can still run there. Day counts are from 2026-11-17 and were recomputed with Python.

## Terms

- Retirement date: the date requests fail. Only deprecated models have one.
- "Not sooner than" date: a floor on Anthropic's tentative retirement date for an Active model. It is not a scheduled retirement. Reaching a floor changes nothing by itself.
- Notice: Anthropic gives at least 60 days' notice before retiring a publicly released model, by email and in the docs. Sonnet 4.5's notice (2026-09-30) came 61 days before its retirement date.

## Act now

| Item | Date | Days from 2026-11-17 | State | Move to |
| --- | --- | --- | --- | --- |
| `claude-sonnet-4-5-20250929` retires on the Claude API | 2026-11-30 | 13 | Deprecated 2026-09-30 | `claude-sonnet-5-5` (deprecations page) |
| Fast mode on `claude-opus-4-8` removed (`speed: "fast"` then returns an error) | 2026-11-30 | 13 | Fast mode deprecated; the model itself stays Active | Opus 5.5 fast mode (`claude-opus-5-5` with `speed: "fast"`) |
| `claude-opus-4-5-20251101` floor | 2026-11-24 | 7 | Active, no deprecation notice listed | none assigned |
| `claude-haiku-4-5-20251001` floor | 2026-10-15 | passed 33 days ago | Active, no deprecation notice listed | none assigned; a Haiku 4.5 to Haiku 5.5 migration guide exists |
| `claude-mythos-preview` | retirement "to be announced" | n/a | Deprecated 2026-06-09 (161 days ago) | none assigned |

Flags:

- Two hard deadlines fall 13 days out, both on 2026-11-30: the Sonnet 4.5 retirement and the Opus 4.8 fast-mode removal. A fast-mode request after removal errors rather than downgrading.
- The Opus 4.5 floor in 7 days is within the 30-day window, but it is a floor, not a retirement. If Anthropic announced a retirement today, the 60-day notice commitment would put the earliest date at 2027-01-16 (derived from the notice statement; nothing is announced). Nothing in the docs read says a notice is coming.
- The Haiku 4.5 floor is already past and the model is still listed Active, so a past floor is not a signal that retirement is near either. Treat both as watch items: re-check the deprecations page.
- Sonnet 4.5 is still callable and priced until 2026-11-30; Haiku 4.5 has no scheduled retirement.
- Cost note for the Sonnet 4.5 move: Sonnet 5.5 uses the newer tokenizer (about 30 percent more tokens for the same text) and a cheaper rate card ($2/$10 vs $3/$15). See `cost-formula.md` example G.

## Model status table (Claude API)

| Model ID | State | Deprecated | Retirement or floor | Days from 2026-11-17 |
| --- | --- | --- | --- | --- |
| `claude-fable-5-2` | Active | N/A | not sooner than 2027-11-09 | 357 |
| `claude-mythos-5-2` (limited availability) | Active | N/A | not sooner than 2027-11-09 | 357 |
| `claude-fable-5-1` | Active | N/A | not sooner than 2027-09-01 | 288 |
| `claude-mythos-5-1` (limited availability) | Active | N/A | not sooner than 2027-09-01 | 288 |
| `claude-fable-5` | Active | N/A | not sooner than 2027-06-09 | 204 |
| `claude-mythos-5` (limited availability) | Active | N/A | not sooner than 2027-06-09 | 204 |
| `claude-mythos-preview` | Deprecated | 2026-06-09 | to be announced | n/a |
| `claude-opus-5-5` | Active | N/A | not sooner than 2027-09-22 | 309 |
| `claude-opus-5` | Active | N/A | not sooner than 2027-07-24 | 249 |
| `claude-opus-4-8` | Active | N/A | not sooner than 2027-05-28 | 192 |
| `claude-opus-4-7` | Active | N/A | not sooner than 2027-04-16 | 150 |
| `claude-opus-4-6` | Active | N/A | not sooner than 2027-02-05 | 80 |
| `claude-opus-4-5-20251101` | Active | N/A | not sooner than 2026-11-24 | 7 |
| `claude-sonnet-5-5` | Active | N/A | not sooner than 2027-09-28 | 315 |
| `claude-sonnet-5` | Active | N/A | not sooner than 2027-06-30 | 225 |
| `claude-sonnet-4-6` | Active | N/A | not sooner than 2027-02-17 | 92 |
| `claude-sonnet-4-5-20250929` | Deprecated | 2026-09-30 | retires 2026-11-30 | 13 |
| `claude-haiku-5-5` | Active | N/A | not sooner than 2027-10-07 | 324 |
| `claude-haiku-4-5-20251001` | Active | N/A | not sooner than 2026-10-15 (passed) | -33 |

Nothing else retires or reaches a floor within 30 days. The next floor after Opus 4.5 is Opus 4.6 on 2027-02-05, 80 days out.

## Already retired on the Claude API

| Model ID | Deprecated | Retired | Replacement (deprecations page) |
| --- | --- | --- | --- |
| `claude-opus-4-1-20250805` | 2026-06-05 | 2026-08-05 | `claude-opus-4-8` |
| `claude-opus-4-20250514` | 2026-04-14 | 2026-06-15 | `claude-opus-4-8` |
| `claude-sonnet-4-20250514` | 2026-04-14 | 2026-06-15 | `claude-sonnet-5-5` |
| `claude-3-haiku-20240307` | 2026-02-19 | 2026-04-20 | `claude-haiku-4-5-20251001` |
| `claude-3-5-haiku-20241022` | 2025-12-19 | 2026-02-19 | `claude-haiku-4-5-20251001` |
| `claude-3-7-sonnet-20250219` | 2025-10-28 | 2026-02-19 | `claude-sonnet-5-5` |
| `claude-3-opus-20240229` | 2025-06-30 | 2026-01-05 | `claude-opus-4-8` |
| `claude-3-5-sonnet-20240620`, `claude-3-5-sonnet-20241022` | 2025-08-13 | 2025-10-28 | `claude-sonnet-5-5` |
| `claude-2.0`, `claude-2.1` | 2025-01-21 | 2025-07-21 | `claude-opus-4-8` |
| `claude-3-sonnet-20240229` | 2025-01-21 | 2025-07-21 | `claude-sonnet-5-5` |
| `claude-1.0` to `claude-1.3`, `claude-instant-1.0` to `claude-instant-1.2` | 2024-09-04 | 2024-11-06 | `claude-haiku-4-5-20251001` |

Requests to a retired model fail. Per the pricing page, Opus 4.1, Opus 4 and Sonnet 4 can still run on Claude Models on Google Cloud (Google managed), and Opus 4.1 and Sonnet 4 on Bedrock.

The release notes and the deprecations page differ on some replacements. The Opus 4.1 retirement note recommends Opus 5, while the deprecations table lists `claude-opus-4-8`. The 2026-06 release note for Sonnet 4 and Opus 4 recommends Sonnet 4.6 and Opus 4.8, while the table lists `claude-sonnet-5-5` and `claude-opus-4-8`. This file follows the deprecations page; for a new migration, pick the current lineup model (Opus 5.5 is the models overview's default suggestion) and read that model's migration guide.

## Fast-mode lifecycle

| Model | Fast mode | Date |
| --- | --- | --- |
| Fable 5.2, Mythos 5.2, Opus 5.5 | Available | none stated |
| Opus 5 | Research preview; needs `fast-mode-2026-02-01` beta header and a waitlist | none stated |
| Opus 4.8 | Deprecated | removal 2026-11-30 |
| Opus 4.7 | Removed | 2026-07-24 (release notes) |
| Opus 4.6 | Deprecated and dropped: on the Claude API, `speed: "fast"` with the beta header succeeds but runs at standard speed (`usage.speed` is `"standard"`); on Google Cloud (Anthropic managed) it returns 400 | removal date not stated (release notes: approximately 30 days after launch) |

## API parameter and version changes

| Change | Detail |
| --- | --- |
| API version `2026-10-21` | `temperature`, `top_p` and `top_k` return 400 on every model, even at the default value. Also: `document` blocks in assistant messages and `citations` on user-message text blocks return 400. SDK versions that send `2026-10-21` are listed in the migration guide; older SDKs send `2023-06-01` |
| Earlier API versions | Return a 400 on non-default sampling values on Claude 4.7 and later models and Mythos Preview |
| Bedrock | `2026-10-21` is available only for Claude 4.7 and later; keep 4.6 and lower on the version they use now |

## How to check yourself

1. Call `GET /v1/models` (the Models API listed in the API overview). The pages read do not document its response fields, so whether it exposes deprecation state or retirement dates is not stated in the docs read here; confirm on the Models API reference page. Treat its list as the check for which IDs your key can call.
2. Read the "Model status" table on https://platform.claude.com/docs/en/about-claude/model-deprecations for state, deprecation and retirement dates.
3. Audit your own usage: Claude Console, Usage page, Export. The CSV breaks usage down by API key and model, so you can find callers of deprecated IDs.
4. Search code and configs for pinned IDs, aliases (`claude-sonnet-4-5`, `claude-haiku-4-5`, `claude-opus-4-5` resolve to the dated snapshot), and `speed: "fast"` on Opus 4.8.
5. Watch the release notes for deprecation announcements; email notice goes to customers with active deployments of the affected model.
6. Dateless IDs from the 4.6 generation on are pinned snapshots, not evergreen pointers, and each ID has its own schedule.

Re-check the deprecations page on or after 2026-11-30 and again near the Opus 4.5 and Haiku 4.5 floors.

## Sources

- https://platform.claude.com/docs/en/about-claude/model-deprecations
- https://platform.claude.com/docs/en/build-with-claude/fast-mode
- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/models/overview
- https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions
- https://platform.claude.com/docs/en/release-notes/overview
- https://platform.claude.com/docs/en/api/versioning
- https://platform.claude.com/docs/en/api/migration-2026-10-21
- https://platform.claude.com/docs/en/api/overview (Models API listing)
