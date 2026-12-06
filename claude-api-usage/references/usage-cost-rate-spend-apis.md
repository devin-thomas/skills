# Usage, cost, rate-limit and spend APIs

## What this covers

Admin-level APIs for monitoring and controlling Claude usage, cost and limits: the Usage and Cost Analytics API (beta, recommended), the legacy Usage and Cost API, the Rate Limits API, the Spend Limits API (Enterprise only), the Claude Code Analytics API and the Claude Enterprise Analytics API. Use it to find cache efficiency, per-key and per-actor cost, headroom against rate limits, and to cap runaway spend. Several gotchas around freshness, nulls and credentials cause silent errors. Items the docs do not settle are tagged [not stated in docs] or [inference]; see "Items the docs do not settle".

## Recognize the opportunity

- Bill is high, big repeated prompts, and cache reads look like zero: see "Measure cache efficiency".
- Need to know which part of the invoice is output vs input vs cache writes: see "Cost by token type".
- "Which agent, key, workspace or developer is burning tokens": see "Find top consumers".
- All agent, subagent, batch and test traffic share one key: see "Workspace isolation".
- A batch or test workload causes 429s for other workloads: see "Set workspace rate limits".
- Gateway has hardcoded RPM/TPM numbers, or unsure whether two model versions share a limit: see "Read rate limits".
- Frequent 429s and a decision between higher limits, spreading across workspaces, or caching: see "Rate-limit headroom".
- Enterprise members blowing through usage credits, or need per-developer caps/alerts: see "Spend Limits API (Enterprise)" and "Near-limit alert recipe".
- "Who is spending on Claude Code": see "Claude Code cost per user".
- Cost report total below the invoice, or Priority Tier looks free: see "Gotchas".
- 401/403 from a usage script that reuses the app's workspace key: see "Credentials".
- Building a custom billing dashboard: partner integrations exist (see "Integration hygiene").
- Budget alert built on analytics endpoints reacts hours late: see "Data freshness".

## Which API

| API | Use for | Key | Freshness |
|---|---|---|---|
| Usage and Cost Analytics (beta) `/v1/organizations/analytics/usage`, `/cost` | New integrations; attribution by model, workspace, key, actor, tier, speed, geo | Admin key or Enterprise analytics key (works with both) | within 4 h, up to 24 h |
| Legacy Usage and Cost `/v1/organizations/usage_report/messages`, `/cost_report` | Near-real-time polling; still supported | Admin credentials | ~5 min, poll once per minute |
| Rate Limits `/v1/organizations/rate_limits`, workspace `.../rate_limits` | Read org/workspace limits; set or clear workspace overrides | Admin credentials | changes apply within about an hour |
| Spend Limits `/v1/organizations/spend_limits` | Per-member monthly caps (Claude Enterprise only) | Admin key with `read:spend_limits` / `write:spend_limits` | n/a |
| Claude Code Analytics `/v1/organizations/usage_report/claude_code` | Per-user Claude Code productivity and estimated cost (Console orgs) | Admin key | up to 1 hour delayed |
| Claude Enterprise Analytics | Adoption/engagement metrics for Enterprise | Analytics API key (`read:analytics`), created in claude.ai | engagement about 1 day lag |

The Claude Enterprise Analytics API does not accept an Admin API key, and an Analytics API key cannot call the Admin API. The new Usage and Cost Analytics API is the one exception and works with both. Enterprise Analytics data exists for dates on or after Jan 1, 2026; engagement data is typically available about 13:00-13:30 UTC the next day. Enterprise cost endpoints apply to usage-based plans; seat-based plans reflect usage credits only. Legacy Enterprise endpoints (`usage_report`, `cost_report`, `user_usage_report`, `user_cost_report`) remain supported, but the new endpoint ranks all groups instead of the top 100 per bucket.

## Usage and Cost Analytics API: rules and numbers

- Beta. Every request needs `anthropic-beta: analytics-usage-cost-2026-08-24` and an `anthropic-version` header. The SDK and `ant` CLI send both.
- Endpoints: `GET /v1/organizations/analytics/usage` and `/v1/organizations/analytics/cost`.
- Python: `client.beta.organization.analytics.usage.list(...)`. CLI: `ant beta:organization:analytics:usage list`.
- Query bounds:

| Parameter | Rule |
|---|---|
| `starting_at` | on/after Jan 1, 2026 and within the last 365 days |
| span | at most 31 days per request (split longer ranges) |
| `ending_at` | required when `time_bucket_width` is set; otherwise defaults to 31 days after `starting_at` or now, whichever is earlier |
| `time_bucket_width` | `1m`, `1h`, `1d`; no default; omit for one whole-range total row; `1m` spans at most 24 hours |
| timestamps | RFC 3339 with UTC offset; `starting_at` inclusive, `ending_at` exclusive; both rounded down to the bucket boundary (or the hour with no bucket width) |
| `limit` | 1 to 1,000 rows, default 20 |
| `group_by[]` | max 5 dimensions |
| filters | each filter list max 100 values |

- Filters use plural brackets: `models[]`, `context_windows[]`, `inference_geos[]`, `workspace_ids[]`, `api_key_ids[]`, `actor_ids[]`, `actor_types[]`, `products[]`.
- Group dimensions named in the claims: `model`, `workspace_id`, `api_key_id`, `actor`, `context_window`, `service_tier`, `inference_geo`, `speed`, plus `cost_type` and `token_type` (cost only).
- Ordering: usage `order_by` accepts `total_tokens` (default), `output_tokens`, `uncached_input_tokens`, `requests`, `time`. Cost `order_by` accepts `amount` (default), `list_amount`, `time`. `order=asc` reverses. With a time series, `order_by=time` returns newest bucket first by default.
- Empty buckets produce no rows; fill zeros client-side.
- Every page of a paginated query reads the same snapshot. SDK and `ant` CLI auto-paginate, so `limit` sets page size, not total.
- Usage row fields: `uncached_input_tokens`, `cache_creation.{ephemeral_1h_input_tokens, ephemeral_5m_input_tokens}`, `cache_read_input_tokens`, `output_tokens`, `total_tokens`, `server_tool_use.web_search_requests`, `requests`.
- Cost fields: `amount` (after discounts, before credits) and `list_amount` (list price), both decimal strings in cents with six decimal places. `"41280.000000"` = $412.80 USD. `currency` is always `"USD"`. Compare `list_amount` vs `amount` for realized discount.
- `cost_type` and `token_type` are available only on `/cost`, and do not count toward the five-dimension limit or `limit` paging (a page can hold more than `limit` rows). `requests` is null on every row when `cost_type` or `token_type` is grouped.
- New-API `cost_type` values per model: `tokens`, `web_search`, `code_execution`, `session_usage` (Managed Agents). Grouping `token_type` gives five token rows per model.

## Data freshness

- Analytics data typically refreshes within 4 hours of usage and can take up to 24 hours. Values can be revised until about 7 days after the end of the calendar month.
- `data_refreshed_at` is null and `data` empty when there is no data yet. Set `ending_at` at or before a seen `data_refreshed_at` for stable, repeatable results.
- For final totals query only months that ended at least 7 days ago.
- Legacy API: typically within 5 minutes; polling once per minute is supported. Cache results for dashboards.
- Claude Code Analytics API: up to 1 hour delayed, one UTC day per request. Not real-time; use OpenTelemetry for that.

## Credentials

- Usage, cost and rate-limit endpoints (and the Claude Code Analytics API) need Admin API credentials: an Admin API key (`sk-ant-admin...`, sent in `x-api-key`), an OAuth token with `org:admin` scope (sent as `authorization: Bearer`), or a personal/service-account key that is not scoped to a workspace. Normal workspace API keys do NOT work.
- That list applies to Claude Console orgs (the Claude Code Analytics page states the same credentials). Claude Enterprise orgs use a key with `read:analytics` scope created in claude.ai by the primary owner. On Claude Platform on AWS and Claude Models on Google Cloud, cloud credentials (AWS IAM, Google Cloud IAM) are used instead of an Admin key.
- The Admin API is unavailable to claude.ai Team plan and to individual Console accounts without an organization. It cannot create API keys; it can only read, rename and set status active/inactive. Invites expire after 21 days.
- Hygiene: separate key for the collector, store in a secrets manager, set key expiration, or use Workload Identity Federation with `org:admin` scope.

## Recipes

### Use the beta API (CLI)

```bash
ant beta:organization:analytics:usage list \
  --starting-at 2026-09-01T00:00:00Z \
  --ending-at 2026-09-08T00:00:00Z \
  --time-bucket-width 1d \
  --group-by model \
  --limit 10
```

### Measure cache efficiency

Read per-row token fields and compare `cache_read_input_tokens` with `uncached_input_tokens` and `cache_creation`. A row with large `uncached_input_tokens` and about 0 `cache_read_input_tokens` means caching was never enabled for that workload. Group by `model` and `workspace_id` or `api_key_id` to find which workloads never read from cache. The docs list "Cache efficiency" as a use case.

```json
"usage": {
  "uncached_input_tokens": 1284500,
  "cache_creation": {
    "ephemeral_1h_input_tokens": 0,
    "ephemeral_5m_input_tokens": 215300
  },
  "cache_read_input_tokens": 3200000,
  "output_tokens": 891000
}
```

### Cost by token type

Shows how much money goes to cache reads, cache writes, uncached input and output per model, which tells you whether cache-write premium is wasted on entries never re-read.

```bash
ant beta:organization:analytics:cost list \
  --starting-at 2026-09-01T00:00:00Z \
  --ending-at 2026-10-01T00:00:00Z \
  --group-by model \
  --group-by cost_type \
  --group-by token_type
```

### Find top consumers

Group over the whole range by identity (`actor`, `api_key_id`, `workspace_id`, `model`). Rows come largest first by `order_by`, so the first rows are the top consumers. `actor` can be a user, service account, federated cloud identity or API key.

```bash
ant beta:organization:analytics:usage list \
  --starting-at 2026-09-01T00:00:00Z \
  --ending-at 2026-10-01T00:00:00Z \
  --group-by actor \
  --order-by requests \
  --limit 25
```

For a time series set `time_bucket_width` and `order_by=time`.

### Claude Code cost per user

Call the cost endpoint with `products[]=claude_code&group_by[]=actor` (or group by `api_key_id` for per-key). The Claude Code Analytics API (`/v1/organizations/usage_report/claude_code`, `starting_at` as `YYYY-MM-DD` for a single UTC day, `limit` default 20 max 1000, `page` cursor) also gives `estimated_cost.amount` in cents USD per model.

### Set workspace rate limits

`POST /v1/organizations/workspaces/{workspace_id}/rate_limits/{rate_limit_id}` with a `limits` array of `{type, value}`. Integer >= 0 sets; `null` clears the override so the workspace inherits the org value again. Give each agent/test workspace its own cap so a runaway workload cannot starve production.

```bash
ant organization:workspaces:rate-limits update \
  --workspace-id wrkspc_01JwQvzr7rXLA5AGx3HKfFUJ \
  --rate-limit-id rlt_01NwFawrTvAijwqn8AjKVBPS <<'YAML'
limits:
  - type: requests_per_minute
    value: 2000
  - type: input_tokens_per_minute
    value: null
YAML
```

- Settable types: `requests_per_minute`, `input_tokens_per_minute`, `output_tokens_per_minute`, `input_tokens_per_minute_cache_aware`, `tokens_per_minute`, `tokens_per_day`, `tool_uses_per_second`, `fast_itpmca`, `fast_otpm`.
- Per group: `model_group` accepts all except `tool_uses_per_second`; `web_search` accepts only `tool_uses_per_second`; `batch` accepts only `requests_per_minute`. `enqueued_batch_requests` cannot be set (400).
- `rate_limit_id` is the top-level `id` of the org entry (`rlt_...`), NOT the `rlg_` id inside `group`.
- Changes take effect within about an hour. Not available on Claude Platform on AWS.
- Errors: 400 for invalid request or archived workspace; 404 when the workspace is not found or `rate_limit_id` names a group the workspace cannot use.
- Validation is all-or-nothing, application is entry by entry. Entries are absolute so retries are safe, but a resend overwrites others' changes to the named limiter types.
- Org limits cannot be changed via API; request higher limits through the rate-limits process.

### Read rate limits

Read org limits at startup and on a schedule instead of hardcoding: `GET /v1/organizations/rate_limits` (optional `model=<id or alias>`, `group_type=...`).

```bash
ant organization:rate-limits list --model claude-opus-5-5
```

- `model` returns the single group containing that model string and 404s if no group matches. It is an org-endpoint-only parameter.
- Model versions share limits within a group. Example: the `Claude Opus 4.x` group lists `claude-opus-4-5` through `claude-opus-4-8`; `claude-opus-5-5` has its own group (`Claude Opus 5.5`).
- Entries carry a `limits` list of `{type, value}` (`requests_per_minute`, `input_tokens_per_minute`, `output_tokens_per_minute`); the batch group has `enqueued_batch_requests`.
- `group_type` values: `model_group`, `batch`, `token_count`, `files`, `skills`, `web_search`. `token_count`, `files` and `skills` return empty.
- `limit` 1-1,000; omit `limit` to get everything.
- Workspace endpoint: returns overrides only by default. Pass `include_inherited=true` to see every applicable limit, each with `value`, `org_limit` and `source {type: workspace|organization}`. Use it to find the `rate_limit_id` of a group the workspace does not override yet. Non-boolean returns 400.

### Rate-limit headroom

Compare past peak usage from the analytics API (minute/hour buckets) against configured limits from the Rate Limits API to decide between requesting higher limits, spreading workloads across workspaces, or enabling caching. `input_tokens_per_minute_cache_aware` exists as a limiter type [inference: this hints that cache reads may count differently; the Rate Limits API page does not say how it is measured, so check api/rate-limits.md]. The Rate Limits API excludes limits for other products such as Claude Managed Agents, and for Token Counting, Files and Skills APIs.

### Spend Limits API (Enterprise)

Claude Enterprise only, not Console orgs.

- `POST /v1/organizations/spend_limits` upserts a per-user override on (scope, period); `DELETE` removes it. Scopes on an Admin key: `read:spend_limits` (GET), `write:spend_limits` (POST/DELETE).
- Amounts are strings in minor units (cents): `"50000"` = $500.00. In an effective row `null` amount means unlimited, `"0"` means no usage beyond plan-included.
- Only `scope.type` user can be written; seat-tier, group and org defaults are set in claude.ai settings. Only period `monthly`, resetting 00:00 UTC on the 1st. Requires usage credits turned on.
- `source` values: `user`, `seat_tier`, `rbac_group`, `organization`. A group limit is per-member, not a pooled budget.

```bash
ant beta:organization:spend-limits set \
  --scope '{type: user, user_id: user_01AbCdEfGh}' \
  --amount 75000
```

- Increase requests: statuses `pending`, `approved`, `denied` (terminal). A member has at most one pending request; denial lets them re-request immediately. Created only when a member clicks "Request more usage" in claude.ai. Pending requests include live `spend_summary`.
- `POST /v1/organizations/spend_limit_increase_requests/{id}/approve` (supply the new amount; requests carry no requested amount) or `/deny`. `suppress_notification: true` skips Anthropic's email. Deny is idempotent but cannot deny an approved request. Approve writes the same per-user row as `POST /spend_limits`.
- All eight Spend Limits endpoints share one per-organization limit of 60 requests per minute (429 above).
- Pagination cursors are bound to the issuing filters. Changing `user_ids[]`, `period[]`, `status[]` or `actor_ids[]` with an old cursor returns 400 "cursor does not match current query parameters". Set an explicit `limit` and loop `next_page` until null. The Enterprise Analytics API has the same pattern with a default 60 requests per minute org-level, and `products[]`, `group_by[]`, `order_by` or range changes mid-sequence also return 400.

### Near-limit alert recipe

1. Pull month-to-date cost per member from analytics cost (`actor_types=user_actor`, `group_by=actor`, `limit=1000`).
2. Fetch effective caps for top spenders via `spend_limits/effective` with `user_ids[]`.
3. Compute `period_to_date_spend / amount` client-side (there is no server-side ratio filter) and flag at or above a threshold such as 80 percent. Treat a `"0"` cap as already at-limit.

Spike detection: pull 2 weeks of daily per-actor cost (`time_bucket_width=1d`), sum the recent 7 vs prior 7 days, flag by a multiple such as 3x. Set `ending_at` at or before a seen `data_refreshed_at` for repeatable results.

### Workspace isolation

Use separate workspaces and API keys per agent, test or batch workload so cost, usage and rate limits can be attributed and capped independently; filter by `workspace_ids[]` and `api_key_ids[]`. Docs list "Cost attribution: Allocate expenses by workspace for chargebacks". The default workspace has a real `wrkspc_` ID in the new API (null in legacy). List Workspaces omits default unless `include_default=true`; Get Workspace of the default returns name `Default`.

### Integration hygiene

Set `User-Agent: YourApp/1.0.0 (https://yourapp.com)` on calls. Partner integrations exist (CloudZero, Datadog, Grafana Cloud, Harness, Honeycomb, Tempo, Vantage), so custom code may be unnecessary. Legacy pagination: loop while `has_more` is true using `next_page`.

## Gotchas

- Amounts are cents, not dollars. Parse as `Decimal` and divide by 100; binary floats drift on large totals. A dashboard 100x too large is this bug.
- Priority Tier: usage rows show `service_tier: "priority"` but contribute ZERO token cost to `amount` and `list_amount`, because the commitment covers them. The commitment fee is billed separately and is not in this data. Web search on those requests is billed at standard rate. Requests beyond committed capacity are served and priced at standard tier. In the legacy API, Priority Tier costs are not in `cost_report` at all. Track Priority Tier through the usage endpoint grouped/filtered by `service_tier`.
- Analytics freshness is 4-24 hours, not minutes. Do not build a near-real-time spend guard on it; the legacy API (~5 min) or OpenTelemetry is closer.
- A dimension in `group` is null unless listed in `group_by[]`; a grouped dimension is also null where no value exists (e.g. `model` on code execution). A dimension not applicable to your org is null on every row and its filter matches nothing. A misspelled `models[]` name silently matches nothing (legacy API errored). Exception: `rbac_group_id` errors when teams are unavailable.
- With no `group_by[]` and no `time_bucket_width` the response is one row totaling the range.
- In the new API `inference_geo` and `service_tier` are null when absent (not `not_available` / `standard`); `inference_geos[]=not_available` still matches rows with no geo. See also "Items the docs do not settle".
- `api_key_ids[]` matches every request a key authenticated; `actor_ids[]=apikey_...` matches only requests attributed to the key itself. Personal and service-account keys appear as their linked user/service account in `actor` with the key in `api_key_id`; legacy workspace keys appear as both. Use `api_key_ids[]=` (empty entry) to include usage with no key. Console, Workload Identity Federation tokens, Claude Code sign-in without a key, and Playground usage have `api_key_id: null`. Some Managed Agents sessions are attributed to an Anthropic-managed service account (`svac_...`) with `api_key_id` null, not listed among your service accounts. Per-key totals will not add up to the total for these reasons.
- Workspace limit above the org limit is stored but the lower is enforced; you cannot raise capacity above the org via a workspace. Response `org_limit` shows the org value.
- A workspace or group absent from rate-limit results with no override is NOT unlimited; it inherits org limits. Audit scripts must use `include_inherited=true`.
- Setting a spend limit directly does NOT resolve a member's pending increase request; call `approve` (or `deny`).
- `period_to_date_spend` may read `"0"` when the reading is temporarily unavailable instead of erroring.
- Claude Code Analytics covers only Claude Code on the Claude API authenticated against your Console org. Usage on Pro/Max/Team/Enterprise subscription plans is attributed to the claude.ai org and NOT returned; use the Enterprise Analytics API, the claude.ai analytics dashboard, or OpenTelemetry. One actor can have several records per day (per `terminal_type`, `customer_type`, `subscription_type`, `is_remote`); sum them. Actor is `user_actor` (`email_address`) or `api_actor` (`api_key_name`). Metrics include `num_sessions`, `lines_of_code`, `commits_by_claude_code`, `pull_requests_by_claude_code`, tool accept/reject (acceptance rate = accepted/(accepted+rejected)), and `model_breakdown` with tokens and `estimated_cost.amount` (cents).
- Code execution: no model (`model` null); appears as its own usage rows in the new API. In the legacy API it is only in the cost endpoint (description "Code Execution Usage"), not the usage endpoint. Web search counts are in `usage.server_tool_use.web_search_requests`.
- Cloud platforms: on Claude Platform on AWS the legacy Usage and Cost API is unavailable, setting workspace rate limits is unsupported [not stated in docs: whether the Rate Limits read endpoints work there], and each request covers only workspaces in that region's endpoint (call each region; IAM actions `ListAccountUsage`, `ListAccountCost`; dimensions like `agent_id`/`session_id` are null). On Claude Models on Google Cloud (Anthropic managed) only the legacy usage endpoint works, with IAM role `roles/claude.admin`; analytics needs IAM permissions `usageAnalytics.list` and `costAnalytics.list`.

## Legacy API and migration

- Legacy granularities: `1m` (default 60, max 1,440 buckets), `1h` (default 24, max 168), `1d` (default 7, max 31). Cost API is daily only (`1d`). Paginate with `has_more` / `next_page`. Default workspace has `workspace_id` null.
- Legacy filter/group names are plain (`speed`, `inference_geo`, `context_window`, `service_tier`); the new API filters are plural-bracket.
- Migration differences: `limit` now counts rows (not time buckets); `time_bucket_width` has no default (pass `1d` to keep daily rows); `group_by[]=description` is gone (group by `model`, `cost_type`, `token_type`, `context_window`, `service_tier`, `inference_geo`, `speed`); `account_id`/`service_account_id` become `actor`; `context_window[]` becomes `context_windows[]`; empty buckets are no longer returned; cost `service_tier` is now the actual tier; code execution appears as usage rows with `model` null and `requests` counts are added.
- To reproduce the legacy daily report: `time_bucket_width=1d`, same `group_by[]`, `limit=1000`, `order_by=time&order=asc`, group rows by `starting_at`, fill missing days with zeros.

## Items the docs do not settle

- Group by `speed` and `inference_geo`: in the legacy API, `speed` takes `standard` or `fast` and `inference_geo` takes `global`, `us` or `not_available` (models released before February 2026, before Claude Opus 4.6 and Sonnet 4.6, report `not_available`). The new API reports null for no geo and filters with `inference_geos[]=not_available`; it lists `speed` as a group dimension. [not stated in docs: the new-API speed filter name or its values.]
- [not stated in docs: how `input_tokens_per_minute_cache_aware` is measured.]

## Sources

- https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api
- https://platform.claude.com/docs/en/manage-claude/usage-cost-api
- https://platform.claude.com/docs/en/manage-claude/rate-limits-api
- https://platform.claude.com/docs/en/manage-claude/spend-limits-api
- https://platform.claude.com/docs/en/manage-claude/claude-code-analytics-api
- https://platform.claude.com/docs/en/manage-claude/analytics-api
