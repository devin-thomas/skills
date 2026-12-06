# OpenTelemetry tracing, user profiles and organization webhooks

## What this covers

- Tracing Messages API requests and Managed Agents sessions with OpenTelemetry (SDK tracing and API tracing), including how to count tokens from spans without double counting.
- Content modes, size limits, destination delivery rules and limits.
- User profiles: registering each end customer once and sending the profile ID so an enforcement action hits one customer, not the whole organization.
- Organization webhooks (beta) for enforcement opened/resolved events. Event delivery is documented as not live yet.
- Cost relevance is indirect: spans expose per-request token, cache, thinking and compaction usage for finding waste, but have double-counting and best-effort pitfalls. Attribution and webhook handling are correctness/safety topics.
- All claims here come from a single reader pass of the docs (status reader-only); none were disputed. Re-check beta details before relying on them.

## Recognize the opportunity

- Cache-heavy workload, span-derived input tokens exceed the Usage and Cost API: see "Token accounting".
- Each request shows up twice in tracing, or summed tokens are about 2x: see "Token accounting".
- Compaction in long agent loops and span spend is below the invoice: see "Token accounting".
- Suspect prompt caching never hits, thinking budgets too high, or retries inflate spend: see "Waste-finding attributes".
- Need cost/latency per tenant or per user from traces: see "Attributing spans to end users".
- Managed Agents cost, outcome grader loops repeating: see "Managed Agents traces".
- Multi-tenant product or gateway sending all customers under one API key/org: see "User profiles".
- Batch where every request errored after creation succeeded: see "User profiles, gotchas".
- Inference on Bedrock or Google Cloud and you assume profiles are enforced: see "User profiles, gotchas".
- Customer requests refused and you need to find the restricted profile: see "Enforcement status".
- Want push alerts instead of polling for restricted/banned profiles: see "Organization webhooks".
- Delivery column shows Failing/Disabled or trace gaps: see "API tracing destinations".
- Destination has Full content but spans lack prompts: see "Content modes and limits".
- Node app with auto-instrumentations shows broken linked spans; Java sends nothing: see "SDK tracing".

## Rules and numbers

### Which tracing to use

| | SDK tracing | API tracing |
|---|---|---|
| Permission | none | Admin |
| Platforms | Claude API, Bedrock, Claude Platform on AWS, Google Cloud, Foundry | Claude API and Claude Platform on AWS only |
| Client | SDK | any client, no code change |
| Gives | client-side tool runs, self-hosted sandbox tools, non-message API calls | each model run, Managed Agents turns, server tools |
| Misses | per-model-run spans | client tool spans |

- Set up both to get one linked trace.
- OTel tracing is beta on every listed model (claude-fable-5-2, claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5). API tracing is ZDR-eligible (excluding Covered Models) and not HIPAA eligible for content. Managed Agents is not ZDR eligible.
- API span is emitted only for authenticated `POST /v1/messages`, one span even when a fallback model serves it. No API span for `POST /v1/chat/completions` (OpenAI-compatible) or `POST /v1/messages/count_tokens` (SDK emits `anthropic.messages.count_tokens` client-side only).
- Spans are best-effort and at-least-once (duplicates possible, lost spans not resent). They are not a complete usage record: use the Usage and Cost Analytics API for per-key usage or leak detection. Dedupe by trace ID plus span ID.
- A `traceparent` header with the sampled flag off means the API emits no span for that request.

### Token accounting from spans

- `gen_ai.usage.input_tokens` already includes cache read and write tokens. Do not add `gen_ai.usage.cache_write.input_tokens`, `gen_ai.usage.cache_read.input_tokens`, `anthropic.usage.cache_creation.ephemeral_5m_input_tokens` or `anthropic.usage.cache_creation.ephemeral_1h_input_tokens` to it.
- Reasoning output tokens (`gen_ai.usage.reasoning.output_tokens`) are part of output tokens.
- Compaction tokens are NOT in `gen_ai.usage.*`. Add them separately:
  - SDK spans: add `anthropic.usage.compaction.input_tokens` and `anthropic.usage.compaction.output_tokens`.
  - API spans: add `anthropic.compaction` spans instead (not both).
- A fallback-model request's span shows usage of only the serving model.
- One request can have an SDK span and an API span, both named `anthropic.messages.create`. SDK is kind `CLIENT`, its child API span is `SERVER`. Sum one source only.
- API spans: sum either `anthropic.messages.create` or `anthropic.model_request`, not both.
- Managed Agents: sum `anthropic.model_request` plus `anthropic.session.outcome_evaluation`.

### Content modes and limits

| Setting | Value |
|---|---|
| Default content mode | metadata only |
| Capture prompts/responses | Full content |
| Per-span content limit default | 0.75 MB |
| Full 1M-token context needs | about 4 MB |
| Truncation marker | `anthropic.content.truncated=true` |
| SDK content mode | `traces.content_mode=content`, env `ANTHROPIC_OPEN_TELEMETRY_TRACES_CONTENT_MODE=content` |
| SDK size | `traces.max_content_bytes`, env `ANTHROPIC_OPEN_TELEMETRY_TRACES_MAX_CONTENT_BYTES` |
| Console | "Content mode", "Maximum content size in MB" |

- Truncation drops system prompt and earliest messages first. Images/documents appear only as their type.
- If the org has a HIPAA, FERPA or K-12 data-handling restriction, API destinations export only metadata regardless of content mode (SDK spans unaffected). ZDR still allows Full content for Messages API (held in memory until delivery).
- Backends that reject spans over 1 MB need a lower max content size.

### API tracing destinations

- OTLP/HTTP, protobuf, HTTPS port 443. Endpoint must be a hostname, not an IP. Enter the base URL without `/v1/traces` (the API appends it).
- Created in Console settings/telemetry-destinations, or Admin API `/v1/organizations/telemetry_destinations`, or CLI. Test with the Test action; filter `service.name = claude-platform`. Spans from a newly covered workspace can take up to a minute.
- Delivery: gzip with `Content-Encoding: gzip`, User-Agent `Claude-Platform`. Retries on timeout/connection/TLS/DNS/408/429/5xx. TLS handshake and response headers each within 5s (10s total).
- If gzip gets 400/406/415/422, the API resends uncompressed and keeps sending uncompressed for about a day.
- The API disables a destination on any 3xx redirect or after 24h of failed deliveries. Spans dropped while disabled are never replayed. Re-enable via Test then Enable in Console; resumes within about a minute.

| Per-organization limit | Value |
|---|---|
| Destinations (disabled count) | 10 |
| Selected workspaces per destination | 1,000 |
| Request headers | 20 |
| Header name | 128 bytes |
| Header value | 4,096 bytes |
| All headers | 16,384 bytes |
| Endpoint URL | 2,048 characters |

Workspaces option: All, Selected, All except.

### SDK tracing

- Register an OpenTelemetry tracer provider before the first SDK call; tracing is on by default. Turn off with `ANTHROPIC_OPEN_TELEMETRY=false` or `open_telemetry=False` (Python).
- SDK spans: `anthropic.messages.create`, `anthropic.messages.tool_runner`, `anthropic.custom_tool_use`. Streaming spans record `gen_ai.response.time_to_first_chunk`.
- Pin the SDK version: span and option names can change during beta.
- Defaults: `traces.content_mode=metadata_only`, `max_content_bytes` 0.75 MB, propagation on, `conversation_id` none.
- Java needs opentelemetry-api 1.57.0 or later.

### User profiles

- If you serve end customers through your org (platform, gateway, reseller), register each customer once and send their profile ID on every request. Otherwise one customer's safety trigger can apply an enforcement action to your whole organization. Requests with no profile ID count as the org's own usage.
- `POST /v1/user_profiles` returns a `uprof_` ID. Send via header `anthropic-user-profile-id`, SDK arg `user_profile_id`, CLI `--user-profile-id`.
- `access_type`: `application` (default) or `passthrough` (must be sent for companies buying API access). One profile per company, not per person. Identify an individual within a company with `metadata.user_id` on Messages requests.
- Own internal usage belongs in a separate organization with no profile.
- The header also works on token counting, Message Batches (applies to every request in the batch) and OpenAI SDK compatibility.

### Enforcement status

- Profiles expose read-only `enforcement_status` (`unrestricted`, `restricted`, `banned`) and `enforcement_actions` (type `restriction`/`ban`, id `enac_`, reason, action, `opened_at`, `expires_at`).
- Reasons: `unsupported_region`, `fraud_or_abuse`, `high_harm`, `usage_policy_violation`, `account_compromise`, `unspecified`.
- Unknown status: treat as `restricted`. Unknown type: `restriction`. Unknown reason: `unspecified`. Unknown action: null.
- Beta header values `user-profiles-2026-09-04` or earlier hide these fields.
- Poll the list with `enforcement_status[]=restricted` and `=banned`; `updated_at` does not reliably change. On Claude Platform on AWS status is always `unrestricted`.

### Organization webhooks

- Admin API `/v1/organizations/webhooks`, header `anthropic-beta: webhooks-2026-10-07`. Events: `user_profile.enforcement_action_opened`, `user_profile.enforcement_action_resolved`.
- Docs state event delivery is not live: Anthropic does not send the two events, so a registered endpoint receives nothing. Register and build handlers only.
- Without the beta header requests return 404. Also 404 if org not enabled, HIPAA readiness on, or wrong credential. Creating/changing/deleting needs Admin/owner/primary owner role.
- Max 32 endpoints (disabled count); list pages default 20, limit up to 100. Concurrent changes give 409 (retry); two enabled endpoints cannot share a URL.
- Receiver: URL HTTPS port 443 with public domain name, not an IP. Verify signatures (Standard Webhooks: `webhook-id`, `webhook-timestamp`, `webhook-signature`, `whsec_` secret). Return 2xx within 5 seconds and do slow work after. Dedupe on event id (= `webhook-id`). Events carry only IDs: retrieve the profile for current state and ignore arrival order.
- Retries last only a few minutes, then dropped. Catch up by listing profiles with `enforcement_status[]=restricted/banned` until `next_page` is null.
- Anthropic disables an endpoint on 3xx, non-public IP resolution or repeated failures, and does not replay skipped events.

## Gotchas that cause silent waste or failure

- Adding cache attributes to `gen_ai.usage.input_tokens` double counts cache-heavy workloads.
- Summing SDK and API spans both named `anthropic.messages.create` double counts (about 2x).
- Compaction tokens missing from `gen_ai.usage.*`: span spend undercounts versus invoice.
- Do not bill customers or audit spend from traces alone.
- Passing `open_telemetry` to a client overrides all its `ANTHROPIC_OPEN_TELEMETRY*` env vars as a whole; any omitted nested key reverts to its default, not the env value. Setting content mode via env and also passing a `tracer_provider` in code silently drops content. `with_options()` replaces the whole option, so spread `client.open_telemetry` first.
- Stream SDK span ends only when you read the whole stream or close it; close streams you abandon (span status unset on early close). In content mode the span has the response only with the helper `messages.stream()` (Go `Messages.NewStreaming()`), not a raw `stream: true` read.
- Node with `@opentelemetry/auto-instrumentations-node` (includes instrumentation-undici): set `propagation:false` on the TypeScript client (env `ANTHROPIC_OPEN_TELEMETRY_PROPAGATION=false`), or an undici bug adds a second `traceparent` header and invalidates trace context.
- HIPAA/FERPA/K-12 restriction forces metadata-only on destinations despite Full content.
- A destination collector down over 24h, or a redirecting load balancer (3xx), disables it and the gap is never backfilled.
- `POST /v1/user_profiles` is not idempotent: every call creates a new profile, even with the same `reference_id`. Create once at onboarding, store the `uprof_` ID on your customer record, have all service instances read it. Profile creation is rate limited; contact the account team before bulk-registering.
- Omit unknown profile values rather than placeholders. `external_user_details` values can be replaced but never cleared (null returns 400). Update merges `metadata` key by key (empty string deletes a key).
- Bad or foreign profile ID gives 400 `invalid_request_error` on Claude API, Claude Platform on AWS, Google Cloud (Anthropic managed), Foundry hosted on Anthropic. On a batch, creation checks only format; a wrong-org ID makes each request fail with an errored result.
- Claude in Amazon Bedrock: ID goes in a top-level `user_profile_id` body field (not a header); `bedrock-runtime` InvokeModel/Converse is unsupported. Google (Google managed) and Bedrock only format-check the ID, so a 200 does not prove it matches a profile; no ID means unattributed. Profiles must be created on Claude API or Claude Platform on AWS, and AWS accounts / GCP projects linked in the Verification Portal (portal.anthropic.com, Linked accounts).
- Delete is permanent. Stop sending the ID first: for about 10 minutes inference with a deleted ID can still succeed, after which checking platforms return 400. On delete server error retry; a 404 on retry means success. After erasure, create a new profile and switch before deleting the old one.
- Webhook update: `enabled_events` replaces the whole list and an empty list does NOT clear it. To stop deliveries set state `disabled` or delete; re-enable with `state=enabled`.
- Regenerating the signing secret (`POST /v1/organizations/webhooks/{id}/regenerate_signing_secret`) invalidates the old one instantly, including for retries of earlier events. `signing_secret` is returned only on create/regenerate.

## Recipes

### SDK tracing to console

```python
provider = TracerProvider()
provider.add_span_processor(SimpleSpanProcessor(ConsoleSpanExporter()))
trace.set_tracer_provider(provider)

client = Anthropic()
```

### Override one option without losing the rest

```python
message = client.with_options(
    open_telemetry={**client.open_telemetry, "conversation_id": "conv_42"}
).messages.create(...)
```

### Add an API tracing destination (CLI)

```
ant --profile admin beta:organization:telemetry-destinations create \
  --endpoint-url https://gateway.example.com/otlp \
  --headers '{authorization: "Bearer YOUR_OBSERVABILITY_API_KEY"}' \
  --traces.content-mode metadata_only \
  --workspaces.type all
```

### Link API spans under your own trace

- Call the SDK inside one of your own spans; the API reads W3C `traceparent`. For non-SDK clients inject it yourself:

```python
headers = {...}
TraceContextTextMapPropagator().inject(headers)
```

- Register the W3C propagator if you use B3. The MCP connector passes `traceparent` in `params._meta` of `tools/call`.
- Wrap the call and the stream read loop in your own span to group child spans.

### Attributing spans to end users

- Send W3C baggage `user.id=<opaque id>`; the API sets `user.id` on the request span and API spans under it. The API drops any `user.id` containing an email address.
- Header: `baggage: user.id=4f2a`; CLI: `ANTHROPIC_CUSTOM_HEADERS="baggage: user.id=4f2a"`.

```python
token = context.attach(baggage.set_baggage("user.id", "4f2a"))
```

- Register only the W3C trace-context propagator to send trace context without baggage.

### Waste-finding attributes

Query these on Messages spans:

- `gen_ai.request.model` vs `gen_ai.response.model` (fallback or alias).
- `gen_ai.request.reasoning.level` (effort), `anthropic.thinking.type`, `anthropic.thinking.budget_tokens`, `gen_ai.usage.reasoning.output_tokens`.
- `gen_ai.usage.cache_read.input_tokens` vs `gen_ai.usage.cache_write.input_tokens` per request: verifies prompt caching actually hits.
- `anthropic.response.service_tier`, `anthropic.beta`, `anthropic.message.stop_reason`, `http.request.resend_count` (retries inflating spend).

### Managed Agents traces

- A session's spans can span multiple traces. Group by `gen_ai.conversation.id` for one thread (sort by start time for a transcript) or by `anthropic.session.id` for the whole session across threads.
- Outcome evaluations have their own spans and tokens (`anthropic.session.outcome_evaluation`, iteration attr `anthropic.session.outcome_evaluation.iteration`). Results: `satisfied`, `needs_revision`, `max_iterations_reached`, `failed`, `interrupted`. Repeated `needs_revision` means grader loops are consuming tokens.
- Turn span `anthropic.session.turn` has `stop_reason` such as `requires_action`.
- Self-hosted sandboxes: tool spans come from the SDK, not the API. Set up SDK tracing in the worker process (Python, TypeScript, Go) and allow network from the sandbox to your collector. Spans group under `anthropic.environment.work` per work item (`anthropic.environment.id`, `anthropic.environment.work.id`, `anthropic.session.id`).

### Send a customer profile ID

```python
message = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello, Claude"}],
    user_profile_id=profile_id,
)
```

Bedrock body form:

```json
{
  "model": "anthropic.claude-opus-5-5",
  "max_tokens": 1024,
  "user_profile_id": "uprof_011CZkZCu8hGbp5mYRQgUmz9",
  "messages": [...]
}
```

### Register a webhook endpoint

```
ant beta:organization:webhooks create \
  --url https://example.com/anthropic-webhooks \
  --name "Enforcement actions" \
  --enabled-event user_profile.enforcement_action_opened \
  --enabled-event user_profile.enforcement_action_resolved
```

Profile update/delete endpoints: `POST /v1/user_profiles/{id}`, `DELETE /v1/user_profiles/{id}`.

## Disputed or unverified

No claims were disputed or marked unverified. All 30 claims are single-reader (reader-only) extractions from the docs; the facts are tagged confirmed by nobody beyond that reader. Re-check against the live pages in Sources before shipping code, especially the beta items: span and option names, the `webhooks-2026-10-07` header, and whether webhook event delivery has gone live.

## Sources

- https://platform.claude.com/docs/en/manage-claude/opentelemetry
- https://platform.claude.com/docs/en/manage-claude/opentelemetry/sdk
- https://platform.claude.com/docs/en/manage-claude/opentelemetry/api
- https://platform.claude.com/docs/en/api/opentelemetry/spans
- https://platform.claude.com/docs/en/manage-claude/user-profiles
- https://platform.claude.com/docs/en/manage-claude/organization-webhooks
