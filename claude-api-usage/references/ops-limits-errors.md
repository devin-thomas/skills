# Claude API operations: limits, errors, versions, auth, workspaces, retention

## What this covers

- Rate limits (RPM, ITPM, OTPM) by tier and model, cache-aware ITPM, ramp limits, spend caps, Batch, Managed Agents, headers.
- The error taxonomy, including the new 400 validation errors on 5.x models.
- Request size limits, API version `2026-10-21` breaking changes, beta headers.
- Authentication and key types, workspaces, data retention (ZDR, HIPAA, covered models), IP allowlisting.
- Use it to explain why a 429 or 400 happened, how caching raises throughput, how to isolate workloads, and which silent failures to guard against.

## Recognize the opportunity

- 429 on input tokens while many requests share one long prefix: see "ITPM and caching".
- Fleet fails every request late in the month with 429 and no `retry-after`: see "Spend caps".
- Burst of parallel workers gets 429 while overall usage is low: see "Ramp limits".
- Unexpected 400 `'specified API usage limits'`: self-set spend limit, see "Spend caps".
- 400 after upgrading SDK or API version, or after switching to a 5.x model: see "400 validation errors on newer models" and "API version 2026-10-21".
- Offline evals, bulk classification, test suites as many sync calls: see "Batch and other separate pools".
- Tests, dev agents and prod share a key: see "Workspaces".
- Proxy or gateway stops working after SDK upgrade: see "Auth header change".
- 400 `must have data retention enabled` on Fable/Mythos from a ZDR org: see "Data retention".
- Daily jobs fail 403 after enabling allowlist: see "IP allowlisting".
- Choosing a model to fan out workers on: see "Rate limit table".

## Rate limits

### ITPM and caching (confirmed)

Only `input_tokens` (after the last cache breakpoint) plus `cache_creation_input_tokens` count toward ITPM. `cache_read_input_tokens` do NOT count.

- `total_input_tokens = cache_read + cache_creation + input_tokens`.
- Example: 2,000,000 ITPM with an 80% cache hit rate processes 10,000,000 total input tokens per minute.
- Enabling prompt caching on repeated prefixes (system prompt, tools, docs, history) multiplies effective throughput without a tier raise.
- Check the cache rate on the Console Usage page, "Rate Limit - Input Tokens" chart.
- OTPM is evaluated in real time on the actual tokens generated; `max_tokens` does not factor into OTPM, so a higher `max_tokens` has no rate-limit downside. ITPM is estimated at the start of each request and adjusted during the request to the actual input tokens (api/rate-limits.md). Do not lower `max_tokens` to stay under OTPM.

### Rate limit table (confirmed)

Limits are per model class, differ by tier and generation. Format: RPM / ITPM / OTPM.

| Tier | Fable 5.2 | Opus 5.5, Sonnet 5.5, Haiku 5.5 (each) | Opus 5, Sonnet 5, Opus 4.x, Sonnet 4.x, Haiku 4.5 |
|---|---|---|---|
| Start | 4,000 / 500k / 100k | 4,000 / 2M / 400k | 1,000 / 2M / 400k |
| Build | 10,000 / 1.5M / 300k | 10,000 / 5M / 1M | 5,000 / 5M / 1M |
| Scale | 13,000 / 4M / 800k | 13,000 / 10M / 2M | 10,000 / 10M / 2M |

- Fable 5.2 has much lower token limits than the others.
- Rate limits are shared across `inference_geo` values: `"us"` and `"global"` draw from the same pool. Routing by geo gives no extra capacity.

### Shared buckets

- Per the docs footnotes: Fable 5.1 and Fable 5 share one combined limit; Fable 5.2 is separate. Mythos 5.2/5.1/5 share a separate combined limit. Opus 4.8/4.7/4.6/4.5 share one bucket; Opus 5.5 and Opus 5 are each separate. Sonnet 4.6 and 4.5 share; Sonnet 5.5 and Sonnet 5 are each separate.
- The tables have no Mythos row, so Mythos numbers are not stated in the docs. The Fable 5.2 row and the combined Fable 5.1 and 5 row show identical numbers in each tier.
- [inference: splitting traffic across separate buckets raises total capacity; the docs do not say this, and org-level tier and spend caps still apply.]

### Ramp limits (confirmed)

- A ramp limit caps how fast token usage on a model can grow. A sudden burst can return 429 even under ITPM/OTPM.
- `error.details.error_code` is `ramp_limit_exceeded`. Ramp limit = recent peak per-minute usage plus a step. Input and output are counted separately. Cache reads do not count. Step and start amount vary by model. Fast mode has separate ramp limits.
- Mitigation: ramp traffic up gradually, one step per minute; honor `retry-after`.
- The Message Batches API is exempt.

### Spend caps (confirmed)

Tier monthly spend cap hit:

- Returns HTTP 429 `rate_limit_error` with NO `retry-after` header. Retries, including SDK auto-retry, fail until 00:00 UTC on the 1st of next month.
- Distinguish via `error.details.error_code` = `enforced_spend_limit_reached`. Message mentions "monthly API usage threshold".
- Caps: Start $500, Build $1,000, Scale $200,000 per month; Custom tier no cap.
- Do not retry-loop; alert and raise tier.

Self-set spend limit (org or workspace, below the tier cap):

- Returns HTTP 400 `invalid_request_error`, not 429. Message starts `You have reached your specified API usage limits` (or `...workspace API usage limits`). Handlers that retry only 429 see a hard failure.
- Cannot exceed the tier cap. No spend limit can be set on the Default Workspace.
- Claude Code workspace limits may instead return 429 with `retry-after`.
- Console: platform.claude.com/settings/spend-limits.

### Batch and other separate pools

Batch (confirmed): own limits shared across all models, exempt from ramp limits.

| Tier | API RPM | Requests in queue | Per batch |
|---|---|---|---|
| Start | 1,000 | 200,000 | 100,000 |
| Build | 2,000 | 300,000 | 100,000 |
| Scale | 4,000 | 500,000 | 100,000 |

- Batch request body max 256 MB. Batch is NOT ZDR-eligible (29-day retention) nor HIPAA eligible.

Managed Agents (confirmed): org-level limits separate from Messages. Create endpoints (agents, sessions, environments): 300 requests/min. Read endpoints (retrieve, list, stream): 1,200 requests/min. Files API has its own shared per-org limit. Do not poll session status in tight loops.

Fast mode, `speed: "fast"`: has dedicated limits and ramp limits separate from standard traffic. Default fast limits exist for Fable 5.2, Mythos 5.2 and Opus 5.5 with no access request. Also listed: Opus 5 (research preview), Opus 4.8 (deprecated). Exceeding returns 429 with `retry-after` and `anthropic-fast-*` headers. Eval-tier orgs must move to Start/Build/Scale.
- Fast mode platforms listed: Claude API, Claude Models on Google Cloud (Anthropic managed and Google managed) and Microsoft Foundry; Claude Platform on AWS is not listed. On Google Cloud (Google managed), Google manages rate limits and quotas. Exceeding fast mode's rate limits or capacity returns a 429 or 529 (fast-mode.md).

### Headers and retry (confirmed)

- `retry-after`: seconds to wait; earlier retries might fail. Not every 429 has it (spend cap does not).
- `anthropic-ratelimit-{requests,tokens,input-tokens,output-tokens}-{limit,remaining,reset}`. Reset is RFC 3339. Tokens-remaining is rounded to the nearest thousand. `anthropic-ratelimit-tokens-*` shows the most restrictive limit in effect.
- `anthropic-priority-*` for Priority Tier only. `anthropic-workspace-id` shows which workspace counted.
- Token bucket algorithm: continuously replenished; bursts can exceed a nominal rate (60 RPM is enforced as 1 req/sec).
- Avoid fixed-interval sleep loops and uncoordinated parallel workers; read headers to back off and to chart headroom.

## Errors

### Status map

| Status | Type |
|---|---|
| 400 | `invalid_request_error` (also self-set spend limit) |
| 401 | `authentication_error` |
| 402 | `billing_error` |
| 403 | `permission_error` |
| 404 | `not_found_error` |
| 409 | `conflict_error` |
| 413 | `request_too_large` |
| 429 | `rate_limit_error` |
| 500 | `api_error` |
| 504 | `timeout_error` (can also appear as 500) |
| 529 | `overloaded_error` |

- SDKs auto-retry connection errors, rate limits and 5xx with exponential backoff, 2 retries by default, honoring `retry-after`. Configure with `max_retries` (TS: `maxRetries`). Do not stack custom retry wrappers on top (attempts multiply).
- Streaming errors can arrive after a 200 as mid-stream error events.
- Do not treat "always retry 429" and "all 400s are fixable request errors" as true. A tier spend-cap 429 has no `retry-after` and keeps failing until access resumes; a spend limit you set returns a 400 that editing the request does not fix (a Claude Code workspace limit can return 429 instead); 409 means resolve the conflict, then retry; 402 is billing. 500: retry with exponential backoff. [not stated in docs: retry guidance for 529.]

### Request size and long requests (reader-only)

- 413 before reaching API servers. Messages 128 MB, Token Counting 128 MB, Batch 256 MB, Files 500 MB.
- SDK rejects non-streaming requests expected to exceed 10 minutes. Use streaming or Batches for long outputs rather than a huge non-streaming `max_tokens`. `client.messages.stream(...).get_final_message()` returns the full Message without handling events.
- Set TCP keep-alive for direct integrations.

### Request IDs (reader-only)

Log `request-id` (e.g. `req_018...`; same as `request_id` in error bodies) on every call. Python/TS SDK expose `message._request_id`; `with_raw_response` gives other headers such as `anthropic-organization-id` and `anthropic-workspace-id`.

## 400 validation errors on newer models (reader-only unless noted)

| Trap | Rule |
|---|---|
| Thinking | Cannot be disabled on Fable 5.x, Mythos 5.x, Opus 5.5. Sonnet 5.5 needs `{"type": "between_tools"}` (lowest setting). Haiku 5.5 accepts `disabled`. 4.7+ reject `thinking.type: "enabled"`; 4.5 and earlier reject `adaptive`. `between_tools` on any other model is 400. |
| Effort | Use `thinking {type: adaptive}` + `output_config.effort` on 4.7+. On Sonnet 5.5 `between_tools` (and Haiku 5.5 `disabled`): `xhigh`/`max` effort returns 400, and per-message effort cannot differ from the level in effect. |
| Forced tool choice | Fable 5.2, Mythos 5.2, Opus 5.5, Sonnet 5.5, Fable 5.1, Mythos 5.1 accept only `tool_choice` `auto` (default) and `none`. `any`/`tool` returns 400, including on token counting. Use strict tool use or structured outputs. |
| Prefill | Claude 4.6 and later (and Mythos Preview) reject a final assistant message: "The conversation must end with a user message." Use structured outputs, system prompt, or `output_config.format`. |
| Computer use | Fable 5.2, Mythos 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 reject `computer_20251124` (Claude API) and `computer_20250124`. Declare `{"type": "computer_toolset_20260801"}`, no beta header. Bedrock still accepts `computer_20251124` with `computer-use-2025-11-24` beta. Unsupported tool types give "does not support tool types". |

- To hide thinking without disabling, use `display: "omitted"`. Thinking blocks must be passed back unmodified (including empty and `redacted_thinking`); do not filter content blocks by type before resending.
- Beta `thinking-binding-controls-2026-08-01` provides `thinking.block_binding.prefix_mismatch_behavior` `drop_block`.

## API version 2026-10-21 (reader-only)

Header: `anthropic-version: 2026-10-21` (mandatory for raw HTTP).

### Sampling params removed

Under `anthropic-version: 2026-10-21`, `temperature`, `top_p`, `top_k` return 400 on every model, even at default values; applies to Messages, token counting and each Batch request. On older API versions only non-default values 400, and only on Claude 4.7 and later models. Sampling uses defaults (temperature 1.0). Lowering temperature for consistency loses its effect with no replacement; keep a request needing a non-default value on `2023-06-01`.

### SDK versions

| SDK | Version |
|---|---|
| Python `anthropic` | 2.0.0 |
| TypeScript `@anthropic-ai/sdk` | 1.0.0 |
| C# `Anthropic` | 13.0.0 |
| Go | `anthropic-sdk-go/v2` (Go 1.25+) |
| Java `anthropic-java` | 3.0.0 |
| PHP `anthropic-ai/sdk` | 1.0.0 (`composer require`, not update) |
| Ruby `anthropic` | 2.0.0 |
| CLI `ant` | 2.0.0 (go install path now `.../anthropic-cli/v2/cmd/ant`; old path silently installs v1) |

- Platform SDKs (bedrock/vertex/foundry/aws/google-cloud) must move together; mixed versions install two copies. On Bedrock, `2026-10-21` applies only to Claude 4.7+ models.

### Auth header change

- New SDKs and CLI send `Authorization: Bearer <key>` instead of `X-Api-Key`. Proxies, gateways, middleware, log filters and test stubs that read `X-Api-Key` break. The API accepts either header.
- A client holds one credential: passing two (`api_key` + `auth_token`) raises ValueError/TypeError.
- With none passed, precedence: `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_PROFILE`, WIF env vars, active profile on disk; warning if both first two are set.
- `extra_headers` `X-Api-Key` no longer replaces the key (both go out); use `Authorization`.
- `ant` removes `--api-key` and `--auth-token`; use env var, `--api-key-stdin`, `ant auth login`.

### Other breaking changes

- 400 on document blocks directly in assistant messages and on non-empty `citations` on user-message text blocks. Citations on assistant text blocks and `citations.enabled` on documents/search results still work.
- Tool runner client-side compaction removed (TS `compactionControl`, Ruby `compaction_control`); use server-side compaction; trigger threshold must be at least 50,000 tokens; use `runner.compactBeforeNextTurn()`.
- Text Completions removed from TS/Go/Java/Ruby SDKs and CLI. Non-beta Models methods no longer take `betas`; use `client.beta.models`.

## Beta headers (reader-only)

- Send via `anthropic-beta` (comma-separated or repeated) or SDK `betas` / `client.beta`. Invalid or unauthorized names give 400. On Bedrock InvokeModel, use body `anthropic_beta` array. Betas may have different limits or pricing and may not be in all regions.
- Required on every raw request: `/v1/agents`, `/v1/sessions`, `/v1/environments`: `managed-agents-2026-04-01`. `/v1/tunnels`: `mcp-tunnels-2026-06-22`. `/v1/memory_stores`: `agent-memory-2026-07-22`.
- On memory endpoints `agent-memory-2026-07-22` replaces `managed-agents-2026-04-01`; sending both returns 400. SDK `client.beta` adds them automatically.

## Authentication and keys (reader-only)

- Keys start `sk-ant-`, shown once. Prefer service account keys (shared/CI/agents) or personal keys over legacy workspace keys. Workload Identity Federation removes static keys.
- Expiration presets: 3 hours, 1 day, 7 days, 30 days, custom, or Never. Expiration cannot be changed later; expired keys return 401 and cannot be reactivated. 3-hour keys suit ephemeral test/agent runs.
- Warning email 7 days before for lifetimes >=14 days, 1 day before for lifetimes >=7 days; none for shorter.
- Personal keys are archived when the user is removed from the org (sudden 401s). Disable is reversible; Delete is permanent.
- Browser calls: direct CORS needs `anthropic-dangerous-direct-browser-access: true` and is rejected for ZDR or Compliance-API orgs with 401 `CORS requests are not allowed for this Organization`. Forwarded browser requests still carry `Origin` and fail; create a fresh server-side request. App Attest tokens expire after 1 hour and authorize only Messages API.

## Workspaces

Isolation recipe:

- Give dev/test/prod their own workspaces and keys. Set per-workspace spend and rate limits (per limiter type: RPM, ITPM, OTPM). Default = org limit; org limits always apply. Max 100 workspaces per org by default (archived do not count). Rate Limits API can read/set workspace limits programmatically. No spend limits on Default Workspace.
- Workspace limits cannot raise org limits: the Rate Limits API stores a value above the organization's limit but enforces the lower of the two. Setting workspace rate limits is not available on Claude Platform on AWS. The 100-workspace cap is a default; contact your account team for more.

Scoping (reader-only):

- IDs prefixed `wrkspc_`. A key not scoped to one workspace must send `anthropic-workspace-id` on every request or gets 400 (`This API key is not scoped to a workspace...`). Scope keys to skip the header. Unknown/forbidden workspace returns 404 `not_found_error`.
- Read the `anthropic-workspace-id` response header to confirm which workspace's limits and cost a request hit.
- Files, Message Batches and Skills are workspace-scoped. Admin API needs an Admin key or an unscoped personal/service-account key.

## Data retention (reader-only)

- Covered Models: Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Fable 5, Mythos 5 require 30-day retention and are unavailable under ZDR. Error: 400 `In order to access this model, your organization or workspace must have data retention enabled.` In a ZDR org, enable standard retention on a non-Default workspace (platform.claude.com/settings/privacy); Default Workspace always follows the org setting.
- ZDR does not block non-eligible features (using one steps outside ZDR); HIPAA readiness returns 400 for them (`requested features are not available for HIPAA-regulated organizations`).
- Eligible: prompt caching, structured outputs (qualified), thinking, effort, token counting, citations. Not eligible: Batch, Files, code execution, MCP connector, Agent Skills, Managed Agents.
- Batch 29-day retention; code execution containers up to 30 days; structured output schema cached up to 24 hours; flagged content may be kept up to 2 years regardless.
- HIPAA is org-level and permanent once enabled; use separate orgs for HIPAA and general work; beta features generally not covered. Do not put PHI in JSON schemas (property names, enum, const, pattern).

## IP allowlisting (reader-only)

- Org allowlist (beta). Entries: IPv4/IPv6 single or CIDR no broader than `/8` (IPv4) or `/32` (IPv6), max 1,000 entries, public addresses only; changes take up to 15 minutes.
- Blocked calls: 403 `permission_error` "Your IP address isn't in this organization's allowed range." Applies to Messages, Batches, Token Counting, Models, Files, Skills, Managed Agents; not to Bedrock/AWS platform/Google Cloud/Foundry.
- Anthropic inbound: `160.79.104.0/23`, `153.61.224.0/22`, `2607:6bc0::/48`. Outbound: `160.79.104.0/21`, `153.61.208.0/20`. Remove phased-out `34.162.x.x/32` addresses.
- Enabling it can lock out servers, CI and agents, and scheduled jobs.

## Gotchas that cause silent waste or failure

- Spend-cap 429 has no `retry-after`; SDK retries burn time until the 1st at 00:00 UTC. Check `error.details.error_code`.
- Self-set spend limit is 400, not 429; retry-on-429 handlers miss it.
- Ramp limits give 429 under ITPM/OTPM; swarm launches and bulk jobs trip them. Batch is exempt.
- With `anthropic-version: 2026-10-21` (the default on the new SDK majors), `temperature`/`top_p`/`top_k` 400 even at defaults; test harnesses using `temperature=0` fail after upgrade.
- Gateways reading `X-Api-Key` break on new SDKs; two credentials on one client raise errors.
- Low cache hit rate wastes ITPM; cache reads are free against ITPM.
- Fable 5.2 ITPM/OTPM are far below other models; `us`/`global` share one pool.
- Fable/Mythos 400 under ZDR; Batch is not ZDR-eligible.
- Forced `tool_choice`, prefill, wrong thinking type and old computer tool versions all 400 on newer models.
- Unscoped keys without `anthropic-workspace-id` 400.
- Stacked custom retries on top of SDK retries multiply attempts.

## Items the docs do not settle

- Mythos 5.2/5.1/5 rate limit numbers: the rate-limit tables have no Mythos row (only the shared-bucket footnote). Check the Console Rate limits page.
- Explicit retry guidance for 529: api/errors.md says only that the API is temporarily overloaded (the SDK retries 5xx). Retry guidance is stated for 409 (resolve the conflict, then retry) and 500 (exponential backoff).
- The "(reader-only)" sections above were not cross-checked against a second source.

## Sources

- https://platform.claude.com/docs/en/api/rate-limits
- https://platform.claude.com/docs/en/api/errors
- https://platform.claude.com/docs/en/api/migration-2026-10-21
- https://platform.claude.com/docs/en/api/beta-headers
- https://platform.claude.com/docs/en/manage-claude/authentication
- https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
- https://platform.claude.com/docs/en/manage-claude/ip-allowlist
