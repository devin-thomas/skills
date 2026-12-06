# thinking effort cost: Claude API features

Last checked against the live Claude docs pages on 2026-12-06: page paths, model lists, beta header names, platform statuses and the deprecation and fast-mode facts. Each card was first checked against its docs page by three Haiku verifiers, and fields they disagreed on were decided by Sonnet. Unstable features (beta, preview, Managed Agents) were read by Sonnet.

## Feature index

| Feature | Status | Enable | Use when |
| --- | --- | --- | --- |
| Batch processing (Message Batches API) | Stable per the page frontmatter on Claude API, Claude Platform on ... | No flag. | A job needs thousands of Messages calls and no answer right away: evals, bulk labeling, content moderation backfill, dataset summaries. |
| Fallback credit | beta. | Send anthropic-beta: fallback-credit-2026-07-01 on the original request and on the retry; | You hand-roll a retry on another model after stop_reason == 'refusal' (raw HTTP or custom retry logic) |
| Effort | Stable on every listed platform (Claude API, Amazon Bedrock, Bedrock runtime, Claude Platform on AW... | Messages API: set output_config.effort (e.g. | Simple, high-volume calls (classification, extraction, routing, chat) where latency and cost matter: start at low or medium. |
| Per-message effort | beta. | Append {"role": "system", "content": [], "output_config": {"effort": "low"}} to `messages` (Python ... | Multi-turn conversation where later turns are routine (e.g. summarize) after a hard first turn run at high effort |
| Fast mode | Stable on Claude Fable 5.2, Claude Mythos 5.2 and Claude Opus 5.5 (Messages API). | Set "speed": "fast" on the Messages API request (Python: client.messages.create(..., speed="fast")). | Streaming or interactive responses from Opus 5.5, Fable 5.2 or Mythos 5.2 where output speed is the bottleneck |
| Service tiers | Frontmatter and API status: stable (Claude API). | Set request field service_tier: "auto" (default) or "standard_only". | Your organization has a Priority Tier commitment and you need guaranteed capacity during peak load |
| Task budgets | beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microso... | output_config={"task_budget": {"type": "tokens", "total": 64000}} plus beta header task-budgets-202... | Long-horizon multi-tool-call agent loops where token spend per task is unpredictable |
| Thinking | Stable on all listed platforms. | Claude 5.x models: on by default, no config (set thinking={"type": "adaptive", "display": "summariz... | A request on Claude 5.x or Opus 4.6+ needs multi-step reasoning: math, proofs, tricky debugging, planning, or long agentic tool loops where  |
| Adaptive thinking, steered by effort | Not stated in docs for adaptive thinking itself. | Send thinking={"type": "adaptive"} and, optionally, output_config={"effort": "<level>"} at the top ... | A workload mixes trivial and hard requests and you pay for deep thinking on simple ones, or latency is too high at the current effort |
| Extended thinking (manual mode) | Legacy and deprecated for budget_tokens on some models. | Request field thinking: {"type": "enabled", "budget_tokens": N} with N at least 1024 and less than ... | A workload needs predictable latency or precise control over thinking costs per request (budget_tokens is a target, not a strict cap; max_to |
| Interleaved thinking in manual mode | part of Extended thinking (manual mode) | see Extended thinking (manual mode) | Lets Claude think between tool calls in one assistant turn by adding the beta header interleaved-thinking-2025-05-14; not effective on Opus  |
| Migrating to adaptive thinking | part of Extended thinking (manual mode) | see Extended thinking (manual mode) | Replace thinking {type: enabled, budget_tokens} with thinking {type: adaptive} plus output_config {effort}; required for 4.7+ models and adv |

## Batch processing (Message Batches API)

Docs page: build-with-claude/batch-processing (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

Stable per the page frontmatter on Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed). No beta header is needed for core batching. Only extended output (300k max_tokens) needs the beta header output-300k-2026-03-24, and only on the batch endpoint. The page gives no dates for it.

Claude API: stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Managed Agents: not available. Amazon Bedrock and Vertex AI direct: not stated in docs. ZDR: not eligible (29-day retention, async storage required). HIPAA: not eligible.

### What it does

Submits many Messages API requests in one asynchronous batch that is processed within about 1 hour in most cases and at most 24 hours, at 50 percent of standard prices. Results are downloaded as a JSONL file and matched to requests by custom_id, because order is not guaranteed.

### Enable

No flag. POST /v1/messages/batches with a requests array of {custom_id, params}. Python: client.messages.batches.create(requests=[...]). Extended output: client.beta.messages.batches.create(betas=["output-300k-2026-03-24"], ...).

### Models

All active models. The page's supportedModels list includes claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Mythos models are limited availability.

### Cost impact

Every token is billed at 50 percent of standard price (input, output and special tokens). Batch input/output per MTok: Fable 5.2 $4/$20; Mythos 5.2 $4/$20; Fable 5.1 and Fable 5 $5/$25; Opus 5.5 $2/$10; Opus 5 and Opus 4.5-4.8 $2.50/$12.50; Sonnet 5.5 and Sonnet 5 $1/$5; Sonnet 4.6 and 4.5 $1.50/$7.50; Haiku 5.5 $0.05/$0.25 for prompts up to 100,000 tokens and $0.25/$1.25 above that; Haiku 4.5 $0.50/$2.50. Requests with errored, canceled or expired results are not billed. Prompt-cache discounts stack with the batch discount. Batches can slightly exceed the workspace spend limit.

### Limits

- 100,000 Message requests per batch (maximum)
- 256 MB per batch (maximum); larger returns 413 request_too_large
- custom_id: 1 to 64 characters, matching ^[a-zA-Z0-9_-]{1,64}$
- max_tokens: at least 1 per request (0 not allowed)
- Batch expires if not finished within 24 hours
- Results downloadable when all requests end or after 24 hours, whichever is first
- Results retained 29 days after created_at (not ended_at)
- Extended output beta: max_tokens up to 300,000 (standard synchronous cap noted on page as 128k)
- Prompt cache default lifetime 5 minutes; 1-hour cache duration recommended for batches
- Rate limits: see Message Batches API rate limits page (numbers not stated on this page)

### Cannot combine with

- stream: true (batch results are a single file, not a stream)
- speed: fast mode (speed parameter); returns a validation error
- fallbacks: server-side fallback; returns a validation error (retry refusals manually per Refusals in Message Batches)
- max_tokens: 0 (cache pre-warming); returns a validation error
- Batch size over 256 MB: you might get a 413 request_too_large error. The page gives no error code for more than 100,000 requests (not stated in docs).
- Modifying a submitted batch is not possible; cancel and resubmit instead

### Gotchas

- Parameter and params validation runs asynchronously; invalid requests appear only when the batch ends. Dry-run one request shape with the Messages API first.
- Results can come back in any order. Match on custom_id only.
- errored results with invalid_request_error need the request body fixed before resending; other errored results (server errors) can be retried as-is.
- Cache hits are best effort: typical 30 to 98 percent. Use identical cache_control blocks in every request and keep requests flowing so entries do not expire after 5 minutes. Use the 1-hour cache duration for batches with shared context.
- Canceling is not immediate: status goes to canceling, then ended. Canceled batches may contain partial results. Canceled and expired requests are not billed.
- Web search throttling is handled automatically, so very large web-search batches can take longer.
- A server-tool turn can end with stop_reason pause_turn in a batch result. That turn did not complete; continue it with the paused assistant content in a follow-up request.
- Batches are scoped to one Claude Console workspace. Only API keys in that workspace, or users with permission, can read them.
- Deleting a batch (DELETE /v1/messages/batches/{batch_id}) requires canceling it first if it is in progress.

### Use when

- A job needs thousands of Messages calls and no answer right away: evals, bulk labeling, content moderation backfill, dataset summaries.
- Code loops over messages.create with sleeps and backoff to process an offline dataset. Switching to batch halves cost and replaces the per-request messages.create loop (you still poll batch status until it ends).
- A nightly or one-off job can wait up to 24 hours and wants 50 percent off.
- A batch would exceed 100,000 requests or 256 MB: split it into several batches (the page ties a 413 request_too_large error only to size over 256 MB).
- Single turns need more than 128k output tokens: use batch with the output-300k-2026-03-24 beta header (not available on the synchronous API).

### Not when

- A user is waiting on the reply: use the synchronous Messages API, with stream: true if you need incremental output.
- You need fast mode, server-side fallback or max_tokens: 0 cache pre-warming: these are rejected inside a batch.
- Data must be zero-retention or HIPAA-eligible: batch is not eligible and keeps data for 29 days. Use the synchronous Messages API under your eligibility terms instead.

### Example

```python
import anthropic
from anthropic.types.message_create_params import MessageCreateParamsNonStreaming
from anthropic.types.messages.batch_create_params import Request

client = anthropic.Anthropic()

message_batch = client.messages.batches.create(
    requests=[
        Request(
            custom_id="my-first-request",
            params=MessageCreateParamsNonStreaming(
                model="claude-opus-5-5",
                max_tokens=1024,
                messages=[{"role": "user", "content": "Hello, world"}],
            ),
        ),
    ]
)
print(message_batch)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/batch-processing (lines Frontmatter 1-44 (status, zdr, supportedModels, platforms); Message Batches overview and limitations 45-75; supported parameters table 91-104; pricing 106-137; create and tracking 141-250; results and result types 302-370; cancel 371-415; prompt caching 416-533; server tools and pause_turn 534-541; extended output beta 542-601; troubleshooting 611-621; storage and privacy 623-628; FAQ 629-673; availability and data handling 674-706)


## Fallback credit

Docs page: build-with-claude/fallback-credit (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta. Header fallback-credit-2026-07-01 (also accepted: fallback-credit-2026-06-01; server-side-fallback-2026-07-01 grants the same fields on Claude API, Claude Platform on AWS and Foundry, but returns 400 on Bedrock and Google Cloud). Managed Agents: not available.

Beta on Claude API, Claude Platform on AWS, Microsoft Foundry, Amazon Bedrock (no Fable 5.2 / Mythos 5.2 listed), Claude Models on Google Cloud (Google managed). On Bedrock and Google Cloud the token is bound to caller identity (no workspaces), allowed_fallback_models is not exposed, and fallback_has_prefill_claim may be absent. Message Batches: no tokens minted. ZDR/HIPAA: not stated in docs.

### What it does

When a model refuses and you retry on another model yourself, you echo the refusal's fallback_credit_token and the retry is billed as if the conversation had been on the new model from the start, so the prompt-cache write is not paid twice. Needed only for hand-built retries (raw HTTP or custom logic); server-side fallback and the SDK middleware apply it automatically.

### Enable

Send anthropic-beta: fallback-credit-2026-07-01 on the original request and on the retry; on the retry set top-level fallback_credit_token to stop_details.fallback_credit_token and model to a permitted fallback target.

### Models

Refusing models: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5. Permitted retry targets: for Fable 5.2/5.1/5 and Opus 5.5 -> claude-opus-4-8 or claude-opus-5; Opus 5 -> claude-opus-4-8; Sonnet 5.5 -> claude-sonnet-5. Haiku 5.5 refusals carry no credit.

### Cost impact

Removes the extra cache-write cost on the retry: cache_creation_input_tokens drops and cache_read_input_tokens rises by the same amount versus a tokenless retry. No per-use charge stated. Without the token you pay the full write of the fallback model's cache.

### Limits

- Token expires 5 minutes after the refusal
- Token redeems only from the same organization and workspace that received the refusal (Bedrock/Google Cloud: same caller identity)
- Continuation shape appends exactly one assistant message
- Token is stateless: no endpoint to inspect or revoke it

### Cannot combine with

- Message Batches: refusals mint no tokens; a token on a batch request is accepted but ignored
- server-side-fallback-2026-07-01 header returns 400 on Amazon Bedrock and Claude Models on Google Cloud
- output_config.format or a tool_choice that forces tool use rules out the appended-assistant-message shape
- Retry body or beta headers differing from the refused request -> 400 'request body ... does not match'
- Token on a model not in the refused model's permitted fallback list: not stated in docs (error not given)
- Managed Agents: not available

### Gotchas

- system, messages, tools, tool_choice, thinking, cache_control (plus output_config, mcp_servers, context_management, container if used) must match the refused request exactly; only model, max_tokens, stop_sequences, stream, metadata, service_tier may change
- Keep the same anthropic-beta headers on both requests; a header difference gives the same 'does not match' 400 as a body difference. Do not add/drop betas by target model. Omit context-1m-2025-08-07 on both (no effect on 1M-default models)
- Keep fallback-credit-* header on the retry or the token is not redeemed; server-side-fallback-* may be dropped with the fallbacks param
- Do not strip thinking/redacted_thinking blocks from earlier turns on the retry
- Both fallback_credit_token and fallback_has_prefill_claim are null when no credit exists
- fallback_has_prefill_claim true: append one assistant message echoing refused content (strip trailing whitespace of a final text block; omit client tool_use blocks without tool_result); false: resend body unchanged; absent: treat as unknown, try continuation first
- Keep any fallback block from an earlier server-side fallback in its original position or the request is rejected
- Rejection ladder: continuation rejected (400) -> unchanged body with token -> if 400 names fallback_credit_token, retry tokenless (credit forfeited)
- 'redemption temporarily unavailable' is transient: retry same request with same token within 5 minutes; do not descend the ladder
- If refused request ran server tools, a tokenless retry re-runs and re-bills them; surface the 400 instead. After server tools ran, token redeems only by continuation; if both shapes are blocked (forced tool_choice/output_config.format), discard token and accept re-billing or surface the error
- A shift of zero in usage means token honored but nothing to reprice (e.g. fallback model's cache already warm)
- Haiku 5.5 refusals give no credit, so retry pays full cache write
- Allowed targets list (allowed_fallback_models in Models API) visible only with the server-side-fallback-2026-07-01 header, on Claude API and Claude Platform on AWS

### Use when

- You hand-roll a retry on another model after stop_reason == 'refusal' (raw HTTP or custom retry logic)
- Refusal responses include stop_details.fallback_credit_token and you see a large cache_creation_input_tokens bill on the fallback model
- Retrying a long cached conversation prefix (large system prompt, tools or history) from Fable 5.2/5.1/5 or Opus 5.5 to Opus 4.8 or Opus 5, from Opus 5 to Opus 4.8, or from Sonnet 5.5 to Sonnet 5 (retry targets for Mythos 5.2/5.1 are not stated in docs)
- Long agent loop with server tools where a refusal arrives mid-run and you want to continue the partial output instead of re-running tools

### Not when

- You use server-side fallback or the SDK client-side fallback middleware: they apply fallback credit automatically, skip this page
- Message Batches workloads: no tokens are minted and a passed token is ignored
- Refusing model is Claude Haiku 5.5: no credit is available

### Example

```python
client = Anthropic()
request = {"max_tokens": 1024, "messages": [{"role": "user", "content": "Hello, Claude"}]}

def send(model, body):
    return client.beta.messages.create(model=model, betas=["fallback-credit-2026-07-01"], **body)

response = send("claude-fable-5", request)
if (response.stop_reason == "refusal"
        and (details := response.stop_details)
        and (token := details.fallback_credit_token)):
    exact_body = request | {"fallback_credit_token": token}
    if details.fallback_has_prefill_claim is not False:
        echoed = [b.model_dump() for b in response.content]
        # strip trailing whitespace of final text block
        attempt = exact_body | {"messages": [*request["messages"], {"role": "assistant", "content": echoed}]}
    else:
        attempt = exact_body
    response = send("claude-opus-4-8", attempt)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/fallback-credit (lines 1-27 (frontmatter), 29-60 (flow), 62-115 (example), 117-130 (availability, targets), 132-168 (verify, rejection ladder), 170-245 (reference), 247-285 (availability/headers))


## Effort

Docs page: build-with-claude/effort (read by Haiku, checked by 3 Haiku verifiers, 3 field(s) adjudicated by Sonnet)

### Status and availability

Stable on every listed platform (Claude API, Amazon Bedrock, Bedrock runtime, Claude Platform on AWS, Claude Models on Google Cloud Anthropic-managed and Google-managed, Microsoft Foundry). No beta header. Managed Agents availability is listed only for Claude API and Claude Platform on AWS. Platform availability dates: not stated in docs.

Claude API: stable. Amazon Bedrock and bedrock-runtime: stable. Claude Platform on AWS: stable (Messages API and Managed Agents). Claude Models on Google Cloud (Anthropic managed and Google managed): stable. Microsoft Foundry: stable. Zero data retention: eligible, excludes Covered Models. HIPAA: eligible. Applicable ZDR endpoint: /v1/messages with effort.

### What it does

The effort parameter sets how many tokens Claude spends on a response, covering text, tool calls and thinking, trading thoroughness against token use on one model. It is a behavioral signal, not a strict token budget.

### Enable

Messages API: set output_config.effort (e.g. "medium") on the request. Managed Agents: set effort on the agent's model object or in a session model override. No value means the model default.

### Models

Messages API and Managed Agents: Claude Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Fable 5, Mythos 5, Mythos Preview, Opus 5.5, Opus 5, Sonnet 5.5, Sonnet 5, Haiku 5.5, Opus 4.8, Opus 4.7, Opus 4.6, Sonnet 4.6, Opus 4.5. Level support varies: max is listed for Opus 4.7 (and for every listed model except Opus 4.5); xhigh is not listed for Mythos Preview, Sonnet 4.6, Opus 4.6 or Opus 4.5. The page's own per-model lists are the authority.

### Cost impact

Effort changes output token use: it applies to all output tokens (text, tool call arguments, thinking). No per-use surcharge or discount is stated. Exact multipliers per level: not stated in docs.

### Limits

- Effort levels: max, xhigh, high, medium, low (5 levels; no 'adaptive' value).
- Default: high on most models; medium on Opus 5.5 and Haiku 5.5.
- max_tokens is a hard cap on thinking plus reply; set it large at high and above (page suggests starting at 64k for xhigh or max on Opus 4.7, 4.8 and 5).
- Sonnet 5.5 max_tokens for agentic coding: 128,000 (model maximum).
- Per-message effort changes (output_config on a message, keeps prompt cache) are stated for Fable 5.2, Mythos 5.2, Fable 5.1, Opus 5.5, Opus 5, Sonnet 5.5 with restrictions, and Haiku 5.5 with restrictions, on supported platforms. Not stated for Fable 5, Opus 4.8 or older models.

### Cannot combine with

- thinking {type: disabled} at xhigh or max returns HTTP 400 on Haiku 5.5 and Opus 5. On Opus 5.5 it returns 400 at every effort level.
- Sonnet 5.5 with thinking {type: between_tools} and effort xhigh or max returns HTTP 400.
- Sonnet 5.5 with thinking between_tools: a per-message effort at a different level returns HTTP 400.
- Haiku 5.5 with thinking {type: disabled}: a per-message effort at a different level returns HTTP 400.
- Passing 'adaptive' as an effort value is wrong: adaptive is a thinking mode, not an effort level. Error text for this case: not stated in docs.

### Gotchas

- Omitting effort is not the same across models: Opus 5.5 and Haiku 5.5 default to medium, so a request that omits effort runs one level lower there than on Opus 5 (high).
- Effort is a behavioral signal, not a strict budget. Lower levels still think on hard problems, just less.
- Changing top-level output_config.effort between requests can invalidate cached prompt prefixes. Use per-message effort (on supported models) to keep the cache; otherwise hold effort constant within a cached conversation.
- Thinking counts toward max_tokens even when thinking content is not returned. At high and above, a small max_tokens truncates the reply.
- Effort does not reliably shorten visible replies on Opus 5 (stated), and barely changes reply length on Fable 5.2 (stated); not stated for Fable 5 or Fable 5.1. Control length with the prompt.
- At low effort on Haiku 5.5, long agent prompts make the model more likely to skip a search, stop early or skip a check.
- Opus 4.7 follows effort more strictly at low and medium: it scopes work to what was asked. Shallow results on hard tasks: raise effort rather than prompting around it.
- Lower effort means fewer and terser tool calls and less preamble, which can change agent behavior, not only cost.
- Effort levels are calibrated per model: Sonnet 5.5 levels do not match Sonnet 5 levels, so re-run an effort sweep when switching models rather than reusing settings.
- Setting effort to the model default produces the same behavior as omitting it.

### Use when

- Simple, high-volume calls (classification, extraction, routing, chat) where latency and cost matter: start at low or medium.
- Agentic coding or long multistep tool use where quality drops or the model stops early: move to high, or xhigh on Opus 4.7 and later.
- Responses are slow or output tokens are too high on a model whose default is high: set effort explicitly to medium or low and measure with evals.
- Subagents or short scoped tool tasks: use low, which gives fewer tool calls.
- A multi-turn conversation needs per-turn depth changes while keeping prompt cache hits: use per-message effort on a supported model.

### Not when

- You need a hard output cap: use max_tokens. Effort is not a strict budget. For a whole agentic loop, use Task budgets (advisory budget, separate page).
- You want thinking switched off: use thinking {type: disabled} where the model allows it, or between_tools on Sonnet 5.5. Effort does not turn thinking off, and disabled is rejected at xhigh or max on some models.
- You want shorter visible replies: change the prompt for length. Effort does not reliably shorten replies on Opus 5.

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    messages=[
        {
            "role": "user",
            "content": "Analyze the trade-offs between microservices and monolithic architectures",
        }
    ],
    output_config={"effort": "medium"},
)

for block in response.content:
    if block.type == "text":
        print(block.text)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/effort (lines Frontmatter and API support 1-41; set effort level 49-83; how effort works and levels table 85-117; recommended levels per model 119-251; effort with tool use 254-268; effort with thinking 270-278; change effort mid-conversation 280-290; best practices 292-298; availability and data handling 316-350)


## Per-message effort

Docs page: build-with-claude/effort-per-message (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. Requires beta header `mid-conversation-output-config-2026-07-01`. Beta on Claude API, Amazon Bedrock, Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed), Microsoft Foundry. On bedrock-runtime (InvokeModel) send the value in the `anthropic_beta` array of the request body instead of a header. Managed Agents: not available (set effort via the agent's model settings override). Dates: not stated in docs beyond the header name's 2026-07-01.

Claude API beta; Amazon Bedrock beta; Bedrock (bedrock-runtime) beta (body `anthropic_beta`); Claude Platform on AWS beta; Google Cloud Anthropic-managed beta; Google-managed beta; Microsoft Foundry beta. Managed Agents not available. ZDR/HIPAA eligibility: not stated in docs.

### What it does

Adds an effort-only `role: "system"` message with `output_config.effort` inside `messages` to change effort for later turns without touching the top-level `output_config`, so the cached prefix still matches. The new level stays in effect until a later message changes it.

### Enable

Append {"role": "system", "content": [], "output_config": {"effort": "low"}} to `messages` (Python SDK: client.beta.messages.create(..., betas=["mid-conversation-output-config-2026-07-01"])); leave top-level output_config unchanged.

### Models

Frontmatter: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-haiku-5-5. Per-platform support differs. Bedrock (bedrock-runtime): Fable 5.2, Mythos 5.2, Fable 5.1, Opus 5.5. Claude API, Claude Platform on AWS, Google Cloud (both), Foundry: Fable 5.2, Opus 5, Sonnet 5.5, Haiku 5.5. Fable 5.1 and Opus 5.5: Claude API, Bedrock, AWS, Google Cloud, Foundry. Mythos 5.1: Claude API, Bedrock, Google managed, Foundry (hosted on Anthropic). Mythos 5.2: Claude API, Google Cloud (both), Foundry (hosted on Anthropic). Claude Fable 5 (without .1/.2) is not supported.

### Cost impact

No per-use charge stated. Benefit is cache preservation: a per-message change leaves the prefix unchanged, whereas a top-level change can invalidate all or part of the cache. Billing numbers: not stated in docs.

### Limits

- Effort-only system message uses `content: []` (empty)
- Level takes effect at the next user turn with new input unless the message directly follows a user turn with new input
- A user turn with only tool_result blocks does not count as new input

### Cannot combine with

- Without the beta header: 400 `messages.N.output_config: Extra inputs are not permitted` (N = index of the system message)
- With the header on models without support (e.g. Claude Fable 5): 400 `output_config.effort requires a model that supports per-turn effort; this model does not`
- On Bedrock, unsupported models and Claude Opus 5 return `Extra inputs are not permitted` instead
- Claude Sonnet 5.5 with thinking: {"type": "between_tools"}: a new level mid-conversation returns 400
- Claude Haiku 5.5 with thinking: {"type": "disabled"}: a new level mid-conversation returns 400; use adaptive thinking to vary effort per turn
- If adjacent to a system message with content, both must follow the mid-conversation system message placement rules
- Not available in Managed Agents

### Gotchas

- Place the message after everything already sent and keep it in place on later requests; do not insert it before earlier turns or move/remove it later
- On models with preserved thinking, inserting, moving or removing it invalidates thinking blocks in assistant turns after the message (see prefix_mismatch_behavior)
- Position matters: between an assistant turn and the next user turn, the new level applies from the next user turn with new input, not immediately
- Keep the top-level effort unchanged, or you lose the cache benefit
- The level persists until a later message changes it
- On Fable 5.1, a top-level change steers the model less reliably (it stays consistent with earlier replies); per-message is preferred
- Bedrock InvokeModel needs the beta in the `anthropic_beta` body array, not a header
- Per-platform model lists differ; check before relying on a model on a given platform

### Use when

- Multi-turn conversation where later turns are routine (e.g. summarize) after a hard first turn run at high effort
- You currently change top-level output_config.effort between requests and the cache read ratio drops
- Agent loops that should escalate or de-escalate effort mid-session
- Long cached prefixes where changing effort would force a re-write of the cache
- Fable 5.1 not following a top-level effort change because earlier replies were written at the old level

### Not when

- Single-turn requests: just set the top-level output_config.effort (see the effort docs)
- Claude Fable 5 (no per-message effort), or Sonnet 5.5 with thinking `between_tools` / Haiku 5.5 with thinking `disabled`: use adaptive thinking or set top-level effort
- Managed Agents: override the agent's model settings for the session instead
- Changing system prompt text mid-conversation: see mid-conversation system messages

### Example

```python
client = anthropic.Anthropic()

response = client.beta.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    output_config={"effort": "high"},
    messages=[
        {"role": "user", "content": "Plan a migration from SQLite to PostgreSQL in three short steps."},
        {"role": "assistant", "content": "1. Export the SQLite data. 2. Create the PostgreSQL schema. 3. Import the data and verify row counts."},
        # Effort-only system message: the new level takes effect from the next user turn.
        {"role": "system", "content": [], "output_config": {"effort": "low"}},
        {"role": "user", "content": "Summarize the plan in one sentence."},
    ],
    betas=["mid-conversation-output-config-2026-07-01"],
)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/effort-per-message (lines 1-27 (frontmatter), 29-108 (usage, placement), 110-114 (errors), 116-118 (vs top-level), 120-151 (availability))


## Fast mode

Docs page: build-with-claude/fast-mode (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

Stable on Claude Fable 5.2, Claude Mythos 5.2 and Claude Opus 5.5 (Messages API). Claude Opus 5 is a research preview and needs beta header fast-mode-2026-02-01 (access via waitlist at claude.com/fast-mode). Fast mode for Claude Opus 4.8 was removed on November 30, 2026: requests to claude-opus-4-8 with speed fast now return an error, while the model itself stays available (remove speed, or move to Opus 5.5). Platform differences: on Microsoft Foundry, fast mode uses its own -fast model IDs and speed is left out.

Claude API: stable (Messages API; Managed Agents for Opus 5.5). Claude Models on Google Cloud (Anthropic managed and Google managed): stable. Microsoft Foundry (hosted on Anthropic and hosted on Azure): stable, with -fast model IDs (claude-fable-5-2-fast, claude-mythos-5-2-fast, claude-opus-5-5-fast). Amazon Bedrock: not stated in docs. Claude Platform on AWS: not stated in docs. Zero data retention: eligible, excluding Covered Models; ZDR applies regardless of speed setting. HIPAA: eligible.

### What it does

Fast mode runs the same model with a faster inference configuration, giving up to 2.5x higher output tokens per second at premium pricing. You opt in per request with speed: "fast" on supported models; it does not improve time to first token.

### Enable

Set "speed": "fast" on the Messages API request (Python: client.messages.create(..., speed="fast")). Managed Agents: set speed on the model object, e.g. {"id": "claude-opus-5-5", "speed": "fast"}. Opus 5 also needs header fast-mode-2026-02-01.

### Models

claude-fable-5-2, claude-mythos-5-2, claude-opus-5-5 (available); claude-opus-5 (research preview, beta header); claude-opus-4-8 (fast mode removed on November 30, 2026; speed fast returns an error). Other models: not stated in docs. Claude Opus 4.6 with speed fast silently runs at standard speed on the Claude API when the beta header is sent (usage.speed shows "standard"); on Google Cloud (Anthropic managed) it returns 400.

### Cost impact

Premium per-token pricing on the full context window, including requests over 200k input tokens. Fast prices per MTok (input / output): Fable 5.2 and Mythos 5.2 $16 / $80 USD; Opus 5.5 $8 / $40 USD; Opus 5 $10 / $50 USD. Prompt caching multipliers and data residency multipliers stack on top. On Google managed, Google Cloud sets the fast prices.

### Limits

- Output speed: up to 2.5x higher output tokens per second than standard speed (no tokens-per-second number stated)
- Fast mode rate limit: separate from standard limits; exact per-minute values not stated in docs (read from the anthropic-fast-input-tokens-* and anthropic-fast-output-tokens-* response headers or the Console Rate limits page)
- Default fast-mode rate limit applies in Start, Build and Scale usage tiers; Evaluation tier must move up a tier
- Automatic SDK retries on fast-mode 429: 2 by default (max_retries)
- Opus 5 requires header fast-mode-2026-02-01
- Opus 4.8 fast requests have errored since November 30, 2026

### Cannot combine with

- Batch API: not available (fast mode is not supported with batch processing)
- Priority Tier commitment: not available
- speed: "fast" on an unsupported model: returns an error (HTTP status not stated)
- speed: "fast" on a Foundry deployment of the standard model such as claude-opus-5-5: returns an error
- Fast-mode rate limit or capacity exhaustion: 429 or 529 error (429 includes retry-after header)
- Claude Opus 4.6 on Google Cloud (Anthropic managed) with speed fast: 400 error

### Gotchas

- Falling back from fast to standard speed causes a prompt cache miss: requests at different speeds do not share cached prefixes
- Setting max_retries to 0 on the fast request also disables retries for overloaded and 5xx errors; the page's fallback example resends those itself
- Check usage.speed in the response: it is "fast" only when the fast path ran; Claude Opus 4.6 with the beta header silently returns "standard"
- On Microsoft Foundry, passing speed on a standard deployment errors; leave speed out and send to the -fast deployment instead
- A request with speed fast to claude-opus-4-8 returns an error: remove speed, or move to Opus 5.5 (a Managed Agents agent that sets speed fast on Opus 4.8 needs an update that leaves speed out)
- Fast mode improves output tokens per second, not time to first token, so short replies gain little
- Prompt caching multipliers and data residency multipliers stack on the fast price

### Use when

- Streaming or interactive responses from Opus 5.5, Fable 5.2 or Mythos 5.2 where output speed is the bottleneck
- Long generations such as large refactors or reports where tokens per second dominates wall-clock time
- Fast requests returning 429 with a retry-after header that you want to ride out or fall back from
- Code that sends speed: "fast" to claude-opus-4-8 (fast mode was removed on 2026-11-30) or to Opus 5 and gets errors (check the model and, for Opus 5, the beta header)
- Foundry deployment that needs the -fast model IDs

### Not when

- Latency is dominated by time to first token or the reply is short: standard speed costs less and gains nothing
- Batch jobs or anything under a Priority Tier commitment, because fast mode is not available there (use standard speed)
- Cost-sensitive bulk work: fast pricing is a premium on every token, so use standard speed unless output speed matters

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    speed="fast",
    messages=[{"role": "user", "content": "Hello"}],
)

print(response.usage.speed)  # "fast" or "standard"
```

### Source

https://platform.claude.com/docs/en/build-with-claude/fast-mode (lines Frontmatter and intro 1-34; How it works 36-43; Basic usage 44-89; Rate limits 90-108; Usage speed and errors 109-156; Retries and fallbacks 157-207; Considerations and Pricing 208-230; Availability, beta headers, ZDR 231-293)


## Service tiers

Docs page: api/service-tiers (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

Frontmatter and API status: stable (Claude API). The page carries a "Service tiers are legacy" warning. Priority Tier commitments are no longer sold; existing commitments run to their contract end date. No beta header is stated in docs. Platform differences: only Claude API is listed as supported; other platforms not stated in docs.

Claude API: stable (Messages API available). Managed Agents: not available. Amazon Bedrock, Google Vertex AI, Foundry, Claude Platform on AWS: not stated in docs. ZDR/HIPAA eligibility: not stated in docs.

### What it does

Service tiers control whether a request uses your organization's Priority Tier capacity (only for organizations with an existing commitment) or standard capacity. The service_tier request parameter selects "auto" (default, use Priority Tier if available, otherwise fall back) or "standard_only"; the response usage object reports the tier assigned.

### Enable

Set request field service_tier: "auto" (default) or "standard_only". Priority Tier applies only if the organization already holds a commitment. No beta header or SDK helper stated in docs.

### Models

Messages API table lists: claude-fable-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. Priority Tier is supported on all available models except Claude Fable 5.2, Fable 5.1, Haiku 5.5, Mythos 5.2, Mythos 5.1, Mythos 5, Mythos Preview, Opus 5.5, Opus 5, Sonnet 5.5 and Sonnet 5 (as listed on the page). Managed Agents: not available.

### Cost impact

No per-token surcharge is stated. Priority Tier usage is counted against capacity in burndown units: input cache reads 0.1 per token, cache writes 1.25 per token (5-minute TTL) or 2.00 per token (1-hour TTL), other input 1.0; output 1.0. With inference_geo "us" on Claude 4.6 and later, input and output tokens count 1.1 each. Priority requests also draw on regular rate limits. Standard and Batch pricing are not given on this page (Batch is named but not described). Priority Tier commitments are no longer sold.

### Limits

- Priority Tier uptime target: 99.5 percent
- Commitment duration options: 1, 3, 6 or 12 months
- Capacity is set per minute: input tokens per minute and output tokens per minute (numeric values per contract not stated in docs)
- Burndown: cache read 0.1 tokens; cache write 1.25 tokens (5-minute TTL) or 2.00 tokens (1-hour TTL); US-only inference 1.1 tokens for input and output on Claude 4.6 and later
- Example response headers (sample values only): anthropic-priority-input-tokens-limit 10000, anthropic-priority-output-tokens-limit 10000

### Cannot combine with

- Priority Tier requests also count against regular rate limits; if servicing the request would exceed them, the request is declined (error status not stated in docs)
- Models excluded from Priority Tier (listed on page) do not get Priority Tier assignment; the error or fallback behavior for those is not stated in docs
- Managed Agents: service tiers not available

### Gotchas

- Default service_tier is "auto": a request on an organization with a Priority Tier commitment uses Priority capacity without being asked. Set "standard_only" to avoid drawing on it.
- Requests beyond committed Priority capacity silently fall back to standard tier; check response usage.service_tier ("priority" or standard) to see which tier was assigned.
- Cache writes consume 1.25x (5-minute TTL) or 2.00x (1-hour TTL) of Priority capacity, and US-only inference costs 1.1x, so capacity burns faster than raw token counts.
- Priority requests draw on regular rate limits too, so a request can be declined even with capacity remaining.
- Priority Tier commitments are no longer sold; new organizations without a commitment have only standard and Batch.

### Use when

- Your organization has a Priority Tier commitment and you need guaranteed capacity during peak load
- Responses show "server overloaded" errors and you have an existing Priority Tier contract
- You need to check which tier served a request: read usage.service_tier in the response
- Response includes anthropic-priority-input-tokens-remaining or anthropic-priority-output-tokens-remaining headers and you want to see Priority headroom
- You are maintaining code that sets service_tier and need to know its values and burndown math

### Not when

- You want guaranteed capacity and have no existing commitment: this page says new commitments are no longer sold; contact sales (https://claude.com/contact-sales) or use rate limits and standard tier.
- You want to lower cost for asynchronous, non-urgent work: the Batch tier is the better fit (named on the page; details not stated here).
- You need the request to stay within a set budget of regular rate limits: standard_only avoids Priority burndown, but Priority tier is not a cost-saving feature.

### Example

```python
client = anthropic.Anthropic()

message = client.messages.create(
    model="claude-opus-4-8",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello, Claude!"}],
    service_tier="auto",  # Automatically use Priority Tier when available, fall back to standard
)
print(message.usage.service_tier)
```

### Source

https://platform.claude.com/docs/en/api/service-tiers (lines Warnings 20-26; tiers overview 28-32; Priority Tier 38-42; token burndown 44-70; service_tier parameter and usage 76-125; priority headers 128-139; commitments and supported models 141-156; availability and API support 158-175)


## Task budgets

Docs page: build-with-claude/task-budgets (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry. Requires beta header task-budgets-2026-03-13. Not stated in docs: any dates beyond the header name. No platform differences listed.

Claude API: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Google managed): beta. Microsoft Foundry: beta. Bedrock: not stated in docs. ZDR/HIPAA: not stated in docs. Not available in Managed Agents (use Session budgets). Not supported on Claude Code or Cowork surfaces.

### What it does

Gives Claude an advisory token budget for a whole agentic loop (thinking, tool calls, tool results, output). The model sees a server-injected running countdown and prioritizes and finishes gracefully as it depletes.

### Enable

output_config={"task_budget": {"type": "tokens", "total": 64000}} plus beta header task-budgets-2026-03-13 (Python SDK: client.beta.messages.stream(..., betas=["task-budgets-2026-03-13"]); CLI: ant beta:messages create --beta task-budgets-2026-03-13)

### Models

claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-haiku-5-5, claude-opus-4-8, claude-opus-4-7. Not supported: Sonnet 5, Opus 4.6, Sonnet 4.6, Haiku 4.5.

### Cost impact

No separate charge or discount stated; not stated in docs beyond that. Budget counts what Claude sees and generates (thinking, tool calls and results, text), not resent history. Changing the budget value or decrementing remaining each request breaks prompt cache prefixes containing it.

### Limits

- Minimum task_budget.total: 20,000 tokens on every supporting model; smaller returns a 400 error
- Example total values on page: 64000 and 100000 and 128000 (examples only; no maximum stated in docs)
- At xhigh or max effort, set max_tokens to at least 64k
- Worked example: 100,000 budget, 19,000 counted over 3 requests, remaining ~81,000

### Cannot combine with

- Claude Code and Cowork: not supported
- Managed Agents: not available; use Session budgets
- Unsupported models (Sonnet 5, Opus 4.6, Sonnet 4.6, Haiku 4.5): error text not stated in docs
- Total below 20,000: 400 error
- Client-side decrementing of remaining each request invalidates prompt cache prefix

### Gotchas

- Advisory only, not a hard cap: Claude may exceed it mid-action. Enforced limit is max_tokens (stop_reason max_tokens); set both. task_budget spans the loop, max_tokens is per request, independent.
- Too-small budget (e.g. 20,000 for a multihour coding task) can cause refusal-like behavior: declining, aggressive scope-down, or early partial stop. Raise the budget before debugging other params; size against measured p99 of per-task spend.
- Countdown is visible only to the model; no remaining field in response usage and no SDK accessor. Track spend client-side by summing usage.output_tokens plus appended tool result tokens.
- Resent history is not counted again, only new content. Do not decrement remaining while resending full history: model gets under-reported budget and finishes early. For full-history loops omit remaining.
- Pass remaining only when your own code compacts or rewrites history: remaining = total - tokens spent on removed messages (exclude anything still in messages, including your summary); update only when history is replaced, but send it on every request.
- A user message without tool_result blocks starts a new turn with fresh budget (earlier history still counts while in context). A message with tool_result blocks continues the turn even if it adds text.
- Server-side compaction mid-turn does not reset the budget.
- Budget value participates in the rendered prompt: changing it mid-conversation misses cache entries made under the old value. Set once on the first request to preserve caching.
- Thinking tokens count, so adaptive thinking scales down as budget depletes.

### Use when

- Long-horizon multi-tool-call agent loops where token spend per task is unpredictable
- You need a per-task cost or latency ceiling to enforce
- Agent cuts off mid-action at max_tokens and you want a graceful summary or progress report instead
- Runaway agent loops burning tokens on thinking and tool results
- Planning to cap breadth of work across an agentic loop while using effort to tune per-step depth

### Not when

- Hard cost or output cap needed: use max_tokens (task budget is advisory)
- Controlling per-step reasoning depth: use the effort parameter
- Managed Agents: use Session budgets; Claude Code/Cowork: unsupported

### Example

```python
client = anthropic.Anthropic()

with client.beta.messages.stream(
    model="claude-opus-5-5",
    max_tokens=128000,
    output_config={
        "effort": "high",
        "task_budget": {"type": "tokens", "total": 64000},
    },
    messages=[
        {"role": "user", "content": "Review the codebase and propose a refactor plan."}
    ],
    betas=["task-budgets-2026-03-13"],
) as stream:
    response = stream.get_final_message()

print(response.usage)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/task-budgets (lines 1-27 (frontmatter), 28-80 (enable, fields), 81-100 (countdown), 101-172 (turns, worked example), 173-200 (remaining), 201-240 (mid-conversation, advisory), 241-290 (choosing, min 20,000, params), 291-325 (support), 350-383 (availability))


## Thinking

Docs page: build-with-claude/thinking (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Stable on all listed platforms. The display value "updates" is beta and requires the beta header thinking-display-updates-2026-08-18 on the Claude API; on Bedrock, Vertex (Google managed) and Foundry it needs the header per the page's beta-features link. Thinking itself needs no beta header.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Zero data retention: eligible, excluding Covered Models. HIPAA: eligible.

### What it does

Claude works through a problem in thinking blocks before writing its answer, which improves results on math, coding, analysis and long agentic tasks. Thinking tokens are billed as output tokens and count toward max_tokens even when the text is omitted.

### Enable

Claude 5.x models: on by default, no config (set thinking={"type": "adaptive", "display": "summarized"} to see text). Opus 4.6/4.7/4.8 and Sonnet 4.6: send thinking={"type": "adaptive"}. Older models (Opus 4.5, Sonnet 4.5, Haiku 4.5): thinking={"type": "enabled", "budget_tokens": N}.

### Models

Per the page's table: Claude Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Fable 5, Mythos 5, Mythos Preview, Opus 5.5, Opus 5, Sonnet 5.5, Sonnet 5, Haiku 5.5 (adaptive thinking on by default); Opus 4.8, Opus 4.7, Opus 4.6, Sonnet 4.6 (off until adaptive is set); Opus 4.5, Sonnet 4.5, Haiku 4.5 (extended thinking with budget_tokens only, no adaptive).

### Cost impact

Thinking tokens are billed as output tokens. Summarized or omitted display does not change billing: you pay for the full thinking tokens, not the summary. Omitting reduces latency only. Prior-turn thinking on keep-all models is billed as input tokens on later turns. Per-token prices: not stated in docs. Changing thinking config invalidates prompt cache (see gotchas).

### Limits

- max_tokens ceiling: 128K output tokens on Fable 5.2/5.1/5, Mythos 5.2/5.1/5, Opus 5.5/5/4.8/4.7/4.6, Sonnet 5.5/5/4.6, Haiku 5.5; 64K on Opus 4.5, Sonnet 4.5, Haiku 4.5.
- Message Batches beta ceiling with header output-300k-2026-03-24: 300K output tokens on Opus 5.5, 5, 4.8, 4.7, 4.6, Sonnet 5.5, 5, 4.6, Haiku 5.5; not available on Mythos Preview, Opus 4.5, Sonnet 4.5, Haiku 4.5.
- SDK requires streaming when max_tokens is greater than 21,333 (client-side check, not an API limit).
- max_tokens includes all thinking generated in the current turn and is a strict limit.
- Default prompt cache lifetime 5 minutes; 1-hour cache duration available for long thinking sessions.
- Thinking-block preservation: keep-all models (Opus 4.5+, Sonnet 4.6+, Haiku 5.5, Fable/Mythos 5.x and Mythos Preview) keep all prior turns' thinking in context; older Opus, Sonnet and Haiku 4.5 and earlier keep only the current turn.
- Sampling: on Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Fable 5, Mythos 5, Mythos Preview, Opus 5.5, Opus 5, Opus 4.8, Opus 4.7, Sonnet 5.5, Sonnet 5, Haiku 5.5, non-default temperature, top_p or top_k returns 400; top_p default is 0.99, so top_p 1 returns 400.

### Cannot combine with

- Non-default temperature, top_p or top_k on Claude 5.x, Mythos Preview, Opus 4.7/4.8: HTTP 400 on every request, thinking or not. Sending both temperature and top_p: HTTP 400. Starting with API version 2026-10-21, a request that includes temperature, top_p or top_k at any value (even the default) returns 400 (the page links the migration note for this).
- Prefilled final assistant turn on Claude 4.6 and later and Mythos Preview: HTTP 400 (Prefill not supported). Earlier models: prefill not allowed while thinking is on.
- Manual extended thinking (type enabled) with tool_choice any or tool: error. Adaptive thinking allows forced tool use, except Opus 5.5, Sonnet 5.5, Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1 which reject forced tool use with HTTP 400.
- thinking type disabled on Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Fable 5, Mythos 5, Mythos Preview, Opus 5.5: HTTP 400. Sonnet 5.5 rejects disabled; use between_tools.
- thinking type disabled with effort xhigh or max on Opus 5 and Haiku 5.5: HTTP 400. Thinking cannot be turned off at xhigh or max on Opus 5.
- between_tools with effort xhigh or max: HTTP 400. between_tools with display, budget_tokens or block_binding: HTTP 400.
- display together with thinking type disabled or between_tools: invalid.
- budget_tokens on models that accept only adaptive (Opus 5.5, Sonnet 5.5, Fable/Mythos 5.x, Opus 5, Sonnet 5, Haiku 5.5, Opus 4.7/4.8): HTTP 400.
- display updates without the beta header thinking-display-updates-2026-08-18: HTTP 400 invalid_request_error.

### Gotchas

- Claude 5 models default display to omitted: thinking text is empty unless you set display summarized. Opus 4.8, 4.7, 4.6 and Sonnet 4.6 are off by default: no thinking block appears until you send type adaptive.
- Omitted or summarized display is still billed at the full thinking token count. Omitting saves latency only.
- Changing thinking type (adaptive, enabled, disabled), changing budget_tokens, or changing the top-level effort value invalidates prompt cache breakpoints (message-level always miss; tool and system-prompt breakpoints can miss depending on the model). The page says to treat any thinking or top-level effort change as invalidating the whole cache. A per-message effort change carried in a role system message inside messages leaves the cached prefix intact.
- Toggling thinking mid-turn (e.g. between a tool call and its result) does not error: thinking is silently disabled for that request. Check the response for thinking blocks to confirm.
- Filtering content blocks on block.type == thinking alone drops redacted_thinking blocks and breaks multi-turn tool use. Include both.
- Thinking blocks must be passed back unchanged. Modified blocks return HTTP 400. Consecutive thinking blocks in the latest assistant message must keep their original sequence. Text placed in an omitted block's thinking field is ignored.
- Do not strip thinking blocks when switching models: unreadable blocks are dropped without billing, and stripping loses fallback credit, which requires the body unchanged.
- max_tokens includes thinking. If generation reaches the context window it stops with stop_reason model_context_window_exceeded (Claude 4.5 and newer), not an error.
- Requests that try to extract reasoning as response text can be refused with stop_details.category reasoning_extraction on Fable 5.2, Fable 5.1, Opus 5.5, Opus 5, Sonnet 5.5 and Fable 5. Read thinking blocks instead.
- Haiku 5.5 with thinking off can skip a tool call when JSON output is also requested. A per-message output_config.effort that differs from the active level returns 400 while thinking is off.

### Use when

- A request on Claude 5.x or Opus 4.6+ needs multi-step reasoning: math, proofs, tricky debugging, planning, or long agentic tool loops where answer quality depends on intermediate checks.
- Responses are cut off with stop_reason max_tokens or model_context_window_exceeded because thinking used the budget.
- Code sends temperature or top_p and gets HTTP 400 on Claude 5.x: these models reject sampling overrides.
- An agent UI wants a status line between tool calls: display updates (beta) returns progress-update text.
- Code uses thinking with tools and must round-trip assistant turns across tool results: thinking blocks must be passed back complete.

### Not when

- Simple classification, extraction or rewrites where one pass is enough: set thinking to disabled where the model accepts it, or lower effort, to avoid paying for thinking tokens.
- You need full raw chain of thought: no display setting returns it; the page says summarized text is the most you get, and full output is available only by contacting Anthropic sales.
- You need forced tool_choice on Opus 5.5, Sonnet 5.5, Fable 5.2, Mythos 5.2, Fable 5.1 or Mythos 5.1: those reject forced tool use, so use auto tool choice instead.

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=16000,
    thinking={"type": "adaptive", "display": "summarized"},
    messages=[
        {
            "role": "user",
            "content": "What is the greatest common divisor of 1071 and 462?",
        }
    ],
)

for block in response.content:
    match block.type:
        case "thinking":
            print(f"\nThinking: {block.thinking}")
        case "text":
            print(f"\nResponse: {block.text}")
```

### Source

https://platform.claude.com/docs/en/build-with-claude/thinking (lines Frontmatter 1-30; configuring table 80-100; turning off 150-200; display 205-260; streaming 300-400; preserving and progress updates 425-520; caching 600-640; context window 645-670; encryption and redacted 670-700; limits 700-745; availability 745-803)


## Adaptive thinking, steered by effort

Docs page: build-with-claude/thinking-steering-and-cost (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Not stated in docs for adaptive thinking itself. No beta header is listed on this page. The per-message effort change is called a beta feature on this page, but its beta header is not stated here.

Not stated in docs. The page links to API and data retention docs for ZDR but does not state eligibility here.

### What it does

Claude decides on each request whether to think and how much. You steer it with the top-level output_config.effort level and optional prompt wording, and you pay for thinking as output tokens. You set no thinking token budget; max_tokens caps total output including thinking.

### Enable

Send thinking={"type": "adaptive"} and, optionally, output_config={"effort": "<level>"} at the top level of the request (effort is not inside thinking).

### Models

Effort levels are max, xhigh, high, medium and low. high is the default on most models; medium is the default on claude-opus-5-5 and claude-haiku-5-5. Per-model level availability is defined on the effort page, not here. Models named on this page: claude-opus-5-5, claude-haiku-5-5, claude-sonnet-5-5, claude-fable-5-2.

### Cost impact

Thinking tokens are billed as output tokens. Thinking blocks from earlier assistant turns that remain in context are billed as input tokens (all turns by default on keep-all models, only the last turn elsewhere). The display setting ("summarized" or "omitted") does not change billing, and summary generation is not charged. Page example: output_tokens 348 with usage.output_tokens_details.thinking_tokens 312. Per-token rates are not on this page; see the Pricing page.

### Limits

- max_tokens: hard cap on total output per request, thinking plus response text combined; Claude never generates past it
- No thinking token budget parameter exists; effort is soft guidance with no guaranteed token count
- Cache example on page: cache_creation_input_tokens 3546 when effort changes from medium to low

### Cannot combine with

- Legacy manual thinking budget (budget_tokens) models: the final assistant turn of a thinking-enabled request must start with a thinking block (see Turn structure in manual mode on the extended-thinking page)
- Changing top-level effort between requests invalidates prompt cache breakpoints; changing budget_tokens does the same on models that use it
- Per-message effort change is beta and only on models that support it (see effort-per-message page); error text not stated here

### Gotchas

- Thinking is optional per request, and no effort level guarantees a thinking block. Do not assume every assistant turn starts with one.
- Changing effort between requests (for example medium to low) misses the prompt cache: the page example shows a full cache write (3546 tokens) and zero cache read where the previous request had a full read.
- Setting effort explicitly to the model's default is equivalent to omitting it and does not break the cache.
- Thinking counts toward max_tokens. A cap sized for a response without thinking is often too small; a truncated reply shows stop_reason max_tokens.
- Prompt wording does not reliably stop thinking. In the system prompt, asking Claude Sonnet 5.5 to think less is unreliable, telling Haiku 5.5 to answer directly did not stop it thinking, and for Fable 5.2 an instruction to answer directly did not stop thinking at medium effort and above. Per message, the discouraging phrase is documented as unreliable on Haiku 5.5 and Fable 5.2 only (the page does not state per-message behavior for Sonnet 5.5). Lower the effort level instead.
- Billed output tokens are not the visible tokens: with display summarized you pay for the full internal thinking; with display omitted the thinking field is empty but billing is unchanged.
- Pass thinking blocks back unmodified, especially around tool use, because they carry the reasoning behind tool calls.
- Prompt-based steering changes behavior and should be measured on your own traffic before production; the page recommends lowering effort first.

### Use when

- A workload mixes trivial and hard requests and you pay for deep thinking on simple ones, or latency is too high at the current effort
- An agent loop where the reasoning needed changes from step to step (planning steps versus routine confirmations)
- Responses come back with stop_reason "max_tokens" after thinking is enabled
- Cache hit rate falls after a request changes output_config.effort or budget_tokens between turns
- You want to see how many billed tokens went to internal reasoning: read usage.output_tokens_details.thinking_tokens

### Not when

- You need a hard cap on thinking tokens alone: there is no thinking budget parameter; use max_tokens (which caps thinking plus text) and effort
- Routine turns on Haiku 5.5 or Fable 5.2 need less thinking while keeping the cache: use per-message effort (beta) instead of prompt phrases, which are unreliable on these models
- You need thinking to be guaranteed on every turn: no effort level guarantees it, so enforce that in your own application logic rather than relying on effort

### Example

```python
{
  "model": "claude-opus-5-5",
  "max_tokens": 4096,
  "output_config": { "effort": "medium" },
  "messages": [{ "role": "user", "content": "..." }]
}
```

### Source

https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost (lines 17-29 (adaptive decision); 46-73 (effort levels and example); 75-107 (system prompt, per-message steering, verification); 113-131 (turn validation, prompt caching); 233-247 (cost control); 249-288 (pricing and thinking_tokens))


## Extended thinking (manual mode)

Docs page: build-with-claude/extended-thinking (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

Legacy and deprecated for budget_tokens on some models. No beta header is required for the feature itself. The interleaved-thinking-2025-05-14 beta header applies to interleaved thinking on Opus 4.5, Sonnet 4.5 and earlier Claude 4 models, and with manual thinking on Sonnet 4.6 it is still functional but deprecated; Opus 4.6 manual mode has no interleaved thinking at all. Platform status is stable on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed) and Microsoft Foundry.

Claude API: stable. Amazon Bedrock and Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed) and (Google managed): stable. Microsoft Foundry: stable. ZDR/HIPAA eligibility: not stated in docs. Managed Agents: not available.

### What it does

Manual extended thinking sets a fixed thinking token budget per request with thinking type "enabled" and budget_tokens, and Claude reasons up to that target before answering. The page marks it legacy: Claude 4.7 and later reject it with a 400, and Opus 4.6 and Sonnet 4.6 have it deprecated, so new work should use adaptive thinking.

### Enable

Request field thinking: {"type": "enabled", "budget_tokens": N} with N at least 1024 and less than max_tokens; no SDK helper or extra header.

### Models

Page frontmatter lists claude-mythos-preview, claude-haiku-4-5-20251001, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101. The page says Opus 4.5 is deprecated and Sonnet 4.5 is retired (2026-11-30) on Anthropic-operated platforms. Availability table: Available for Claude Mythos Preview, Haiku 4.5, Opus 4.5; Deprecated for Opus 4.6 and Sonnet 4.6. Models numbered 4.7 and higher (named examples: Opus 5.5, Sonnet 5, Sonnet 5.5, Fable 5.2, Fable 5.1, Haiku 5.5) reject type enabled with a 400 error. Managed Agents: not available; on Claude 4.5 models it turns on manual thinking with a fixed budget you cannot change.

### Cost impact

Thinking tokens are billed as output tokens; the page gives no separate thinking rate (pricing is on the steering-and-cost page, not stated here). Track usage.output_tokens_details.thinking_tokens in the response; when streaming it appears only on the final message_delta event. No extra per-use charge or discount is stated.

### Limits

- budget_tokens minimum: 1,024 tokens (API rejects smaller)
- budget_tokens must be less than max_tokens (exception: interleaved thinking in manual mode, where budget spans all thinking blocks in one assistant turn)
- Thinking budgets above 32k tokens: use batch processing to avoid timeouts and open-connection limits (recommendation, not a hard limit)
- Starting budget guidance: near 1,024 for simple tasks; 16,000 or more for complex tasks
- budget_tokens is a target, not a strict cap; max_tokens is the hard ceiling on total output
- Example in docs: max_tokens 16000 with budget_tokens 10000

### Cannot combine with

- max_tokens: 0 cache pre-warming: cannot combine, because budget_tokens must be less than max_tokens
- Claude 4.7+ models with thinking type enabled: HTTP 400
- thinking type adaptive on Sonnet 4.5, Opus 4.5, Haiku 4.5 and earlier Claude 4 models: HTTP 400 (error-thinking-type-adaptive)
- Interleaved thinking tools only through the Messages API (not other surfaces)
- Opus 4.6 manual mode: no interleaved thinking at all, use adaptive mode instead

### Gotchas

- budget_tokens is a target, not a cap: Claude may stop well before it, and max_tokens is the only hard limit, so output can be cut off if the budget leaves too little room.
- Changing budget_tokens between requests invalidates prompt-cache breakpoints even when messages are identical (message-level breakpoints always miss after a budget change); hold the budget stable for a cached conversation. Switching thinking mode also invalidates the cache.
- The final assistant turn of a thinking-enabled request must start with a thinking block (adaptive thinking drops this requirement).
- Beta header accepted is not the same as effect: interleaved-thinking-2025-05-14 is accepted and ignored on Haiku 4.5 and on 4.7+ and Opus 4.6 manual mode; partner platforms (Google managed, Bedrock bedrock-mantle) accept it on any model without error.
- Opus 4.5 is the only extended-thinking-only model that supports effort: set both budget_tokens and effort.
- Sonnet 4.6 manual mode with interleaved header is still functional but deprecated.
- Claude Opus 4.5 and 4.6+ keep prior thinking blocks in context and bill them as input; Sonnet 4.5, Haiku 4.5 and earlier strip them. Switching to adaptive changes this.
- Budgets above 32k tokens produce long requests that can hit system timeouts: move them to batch processing.

### Use when

- A workload needs predictable latency or precise control over thinking costs per request (budget_tokens is a target, not a strict cap; max_tokens is the hard ceiling).
- Existing code sends thinking {type: "enabled", budget_tokens} to Claude Sonnet 4.5, Opus 4.5 or Haiku 4.5 and needs to keep working.
- A request returns HTTP 400 mentioning thinking type adaptive on an older model, or HTTP 400 for type enabled on a 4.7+ model (decide which migration applies).
- You need reasoning between tool calls on a supported model and must choose between the interleaved-thinking-2025-05-14 header and adaptive thinking.
- Usage shows large output_tokens from thinking and you need to cap or measure it (read usage.output_tokens_details.thinking_tokens).

### Not when

- You target Opus 4.6 or Sonnet 4.6 or any 4.7+ model: use adaptive thinking (thinking type adaptive with output_config effort), since budget_tokens is deprecated there and 4.7+ rejects it.
- You want Claude to decide per request whether and how much to think, or you need caching to survive effort changes: use adaptive thinking and Effort.
- You need thinking block structure, display, streaming or encryption details: those are on the Thinking page, not this one.

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-sonnet-4-6",
    max_tokens=16000,
    thinking={"type": "enabled", "budget_tokens": 10000},
    messages=[
        {
            "role": "user",
            "content": "Are there an infinite number of prime numbers such that n mod 4 == 3?",
        }
    ],
)
```

### Sub-features

- Interleaved thinking in manual mode: Lets Claude think between tool calls in one assistant turn by adding the beta header interleaved-thinking-2025-05-14; not effective on Opus 4.6 manual mode or 4.7+ models, and ignored on Haiku 4.5.
- Migrating to adaptive thinking: Replace thinking {type: enabled, budget_tokens} with thinking {type: adaptive} plus output_config {effort}; required for 4.7+ models and advised for Opus 4.6 and Sonnet 4.6.

### Source

https://platform.claude.com/docs/en/build-with-claude/extended-thinking (lines Frontmatter and legacy warning 1-30; Supported models 36-38; snippet 40-75; budget rules 89-108; interleaved thinking 110-130; prompt caching in manual mode 138-155; migrating to adaptive thinking 169-212; availability 230-248)
