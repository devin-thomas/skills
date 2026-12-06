# Retries and error handling

## What this covers

- Which HTTP statuses and error codes to retry, which never to retry, and how to wait (`retry-after`, backoff, jitter).
- What the Python SDK does by default, and how to stop it multiplying attempts when you write your own loop.
- Streaming failures after a `200`, refusals and other stop reasons that are not errors.
- Billing and duplicate-charge hazards on retry. Items the docs do not state are marked "not stated in the docs".

## Status table

| Status / signal | Meaning | Retry? |
| --- | --- | --- |
| 429 `rate_limit_error`, with `retry-after` | RPM, ITPM or OTPM limit hit; capacity refills continuously (token bucket) | Yes. Wait at least `retry-after` seconds; earlier retries might fail |
| 429 with `error.details.error_code: "ramp_limit_exceeded"` | Usage grew too fast on that model, even below your limits | Yes, after `retry-after`; then hold traffic where requests succeed and increase by at most one step per minute. The Batch API is exempt |
| 429 with `error.details.error_code: "enforced_spend_limit_reached"` | Tier monthly spend cap reached; no `retry-after` header | No. Retrying, including SDK auto-retries, fails until access resumes (00:00 UTC on the first of the next month) or you move up a tier. This is a human blocker |
| 429 on fast mode (`speed: "fast"`) | Dedicated fast-mode limit; `retry-after` is typically short | Yes, or fall back to standard speed (costs a cache miss, see below) |
| 400 `invalid_request_error` | Bad request. Also returned when you hit a spend limit you set yourself (message starts "You have reached your specified API usage limits") | No. Fix the request, or raise or remove your limit |
| 401, 403 | Key invalid or no permission (a 401 starting `CORS requests are not allowed` is an origin problem, not the key) | No |
| 402 `billing_error` | Billing or payment problem | No |
| 404, 413 | Wrong path or ID; request over size limit (Messages 128 MB, Batch 256 MB, Files 500 MB) | No |
| 409 `conflict_error` | Concurrent modification or duplicate unique value | After resolving the conflict. The Python SDK retries it automatically |
| 408 | Request timeout | The Python SDK retries it automatically |
| 500 `api_error` | Internal error | Yes, exponential backoff; contact support with the request ID if it persists |
| 504 `timeout_error` (also seen on a 500 when the server limit is hit before the response starts) | Request timed out | Yes, but move long requests to streaming or Batch rather than looping |
| 529 `overloaded_error` | API overloaded across all users | Yes, exponential backoff. Priority Tier prioritizes requests to reduce these |
| Error event after a `200` in a stream | See "Streaming" | Depends on what was received |
| `stop_reason: "refusal"` | Not an HTTP error | Do not blind-retry; use fallback |
| `stop_reason: "max_tokens"`, `"pause_turn"`, `"model_context_window_exceeded"` | Not errors | Handle per stop reason, not with backoff |

Spend-cap, ramp and plain rate-limit 429s all share `error.type: "rate_limit_error"`. Tell them apart by `error.details.error_code`. The body also carries `request_id`, which matches the `request-id` response header: log it. Under API versioning the `type` values can expand, so keep a default branch for unknown types.

## Wait policy

- `retry-after` is a number of seconds. Treat it as a floor, not the whole delay: not every 429 carries it, and the spend-cap 429 never does.
- Use exponential backoff with jitter on top: `delay = max(retry_after, uniform(0, min(cap, base * 2**attempt)))`. The docs say to use exponential backoff for 500 but do not prescribe jitter, a base, a cap or an attempt limit; those values are my choice (not stated in the docs).
- For bulk or scheduled jobs, start at a low rate and spread requests evenly instead of bursting; a burst within a few seconds can trip a ramp limit.
- Cached input (`cache_read_input_tokens`) does not count toward ITPM or ramp limits, so a cached prefix raises effective throughput. Uncached input and cache writes do count.
- Watch the `anthropic-ratelimit-*-remaining` and `-reset` headers to slow down before 429s. Fast mode has its own `anthropic-fast-*` headers.

## SDK built-in behavior (Python)

- Default `max_retries` is 2 (three attempts in total), with a "short exponential backoff". It retries connection errors, 408, 409, 429 and >=500, and honors `retry-after` when present. The exact base, cap and any jitter are not stated in the docs.
- Default timeout is 10 minutes (`timeout=` accepts a float or `httpx2.Timeout`). A timeout raises `APITimeoutError` and is retried twice by default.
- Non-streaming requests expected to run longer than about 10 minutes raise `ValueError` locally; pass `stream=True` or set `timeout` to disable the check. If expected latency exceeds the timeout, the client ends the connection and retries without a response. The SDK sets TCP keep-alive.
- Exceptions: `BadRequestError` 400, `AuthenticationError` 401, `PermissionDeniedError` 403, `NotFoundError` 404, `ConflictError` 409, `UnprocessableEntityError` 422, `RateLimitError` 429, `InternalServerError` >=500 (this includes 529), `APIConnectionError` for no connection. `e.status_code` and `e.response` are shown on the docs page; `_request_id` is on response objects.
- Configure with `Anthropic(max_retries=0)` or `client.with_options(max_retries=5)`.
- If you write your own loop, set `max_retries=0`. Otherwise the attempts multiply: 6 of your attempts x the SDK's 3 = up to 18 requests per call. The same applies to any layer you stack (gateway, middleware).
- Fast mode: the SDK retries fast-mode 429s twice, waiting `retry-after` each time. To fall back to standard speed instead, set `max_retries=0` on the first call and retry without `speed`. That also disables retries of 5xx, so the fallback code must resend after those itself (the docs' example does).

## Recipe

```python
import random
import time

import anthropic

client = anthropic.Anthropic(max_retries=0)  # this loop owns retries; avoids SDK retries multiplying attempts

RETRY_STATUS = {408, 409}  # the Python SDK also retries these


def call_with_retries(max_attempts=6, base=1.0, cap=60.0, **params):
    for attempt in range(max_attempts):
        retry_after = 0.0
        try:
            return client.messages.create(**params)
        except anthropic.RateLimitError as e:
            body = e.response.json()  # [unverified] httpx2 Response member; docs show only e.response
            code = ((body.get("error") or {}).get("details") or {}).get("error_code")
            if code == "enforced_spend_limit_reached":
                raise  # spend cap: no retry-after, retrying cannot succeed until access resumes
            header = e.response.headers.get("retry-after")  # [unverified] same note
            retry_after = float(header) if header else 0.0
            # ramp_limit_exceeded lands here too: wait at least retry-after, then ramp traffic slowly
        except (anthropic.InternalServerError, anthropic.APIConnectionError):
            pass  # >=500 (500, 504, 529), connection errors, timeouts
        except anthropic.APIStatusError as e:
            if e.status_code not in RETRY_STATUS:
                raise  # 400, 401, 402, 403, 404, 413: fix the request or account
        if attempt == max_attempts - 1:
            raise RuntimeError("retries exhausted")
        delay = random.uniform(0, min(cap, base * 2 ** attempt))  # full jitter
        time.sleep(max(delay, retry_after))  # retry-after is a floor
```

Syntax-checked with `ast.parse` and exercised against a stub of the SDK for four paths: ramp 429 with `retry-after`, then 529, then success; spend-cap 429 raised without retry; 400 raised without retry; 409 then a connection error retried. It was not run against the live API. `e.response.json()` and `e.response.headers` are standard `httpx2` Response members, but the Python SDK page shows only `e.response`, so treat those two lines as [unverified] against the docs. The last attempt raises a generic `RuntimeError`; replace it with a re-raise of the last exception if you need the original.

## Streaming

- Errors can arrive after the API already returned `200`, as an SSE `error` event (the docs' example is `overloaded_error`, which maps to a 529 in non-streaming). Normal status-code handling does not see it, so inspect `error` events or catch the SDK's exception. How the Python SDK surfaces a mid-stream `error` event is not stated in the docs.
- `ping` events can appear anywhere, and unknown event types must be tolerated.
- Recovery: save the content received so far and continue. Claude 4.5 and earlier: put the partial text in an assistant message. Claude 4.6 and later (prefill is not supported): add a user message such as "Your previous response was interrupted and ended with [previous_response]. Continue from where you left off." Tool-use and thinking blocks cannot be partially recovered; resume from the last complete text block.
- Streaming is the documented answer to long non-streaming requests that networks drop, along with the Batch API (poll instead of holding a connection).
- If you stop reading a stream early with the SDK's thread helper, end the stream (leave the Python `with` block) so the thread is free.
- A mid-stream refusal is billed for the input and the output already streamed.

## Stop reasons that are not retries

- `refusal`: not an error. Read `stop_details`, then retry on another model through server-side fallback, SDK middleware or a manual retry with fallback credit. Some categories have no recommended fallback; change the prompt.
- `max_tokens` with an incomplete `tool_use` block: retry with a higher `max_tokens`.
- `pause_turn`: send the assistant content back unchanged to continue. In Batch, results can return `pause_turn` after more loop iterations than a synchronous call.
- `model_context_window_exceeded`: the response is valid but was cut by the context window.
- Empty responses: do not resend the empty assistant turn; add a continuation user message.

## What is billed

| Situation | Billed? |
| --- | --- |
| Request that returns an HTTP error (4xx, 5xx, 529, timeout) | Not stated in the docs |
| Stream aborted by you or the network | Not stated in the docs |
| Mid-stream error event | Not stated in the docs (a mid-stream refusal is billed for input and streamed output) |
| Refusal before any output | Not billed, except when `stop_details.category` is `bio`, `frontier_llm` or `reasoning_extraction`, which are billed at the running model's rates. It still counts toward rate limits |
| Fallback after a refusal | The mid-stream or billed-category refusal and the fallback request are both billed; fallback credit covers the cache write the new model would otherwise charge |
| Batch result `errored`, `canceled` or `expired` | Not billed |
| Failed web search tool call | Not billed |
| Tokens the system adds for its own optimizations (token counting) | Not billed |

## Duplicate-billing hazards

1. Stacked retries: SDK retries plus your own multiply requests. Set `max_retries=0` or do not wrap the SDK.
2. Retried timeouts: the SDK retries a timed-out request twice by default. Whether the first attempt was billed after it reached the model is not stated in the docs. Prefer streaming for long generations.
3. Idempotency: no idempotency key or de-duplication header for `POST /v1/messages` appears in the docs read. Not stated in the docs. Keep your own job ledger keyed by a stable ID and record results before marking work done. For fan-outs, a content-addressed journal (hash of the prompt) lets a restart skip finished subagents, as one docs example does.
4. Message Batches: `GET` on a batch is documented as idempotent for polling; creation is not described as idempotent, so a retried create can submit the work twice. Give every request a unique `custom_id` and list earlier batches before resubmitting. After a cancel, resubmit only the unfinished `custom_id`s. Batches expire after 24 hours.
5. Cache effects: falling back from fast mode to standard speed misses the cache because speeds do not share prefixes, so you pay a fresh write. A fallback across models also pays a cache write unless fallback credit applies. A retry from scratch after a mid-stream failure re-sends the whole input; billing of the aborted attempt is not stated.
6. Parallel cold starts: a cache entry exists only after the first response starts, so a burst of retries against a cold prefix pays many cache writes. Warm it with one request first.
7. Hit rates in Batch are best-effort (30 to 98 percent in the docs), so retried batch items do not guarantee a cache read.

## Sources

- https://platform.claude.com/docs/en/api/errors
- https://platform.claude.com/docs/en/api/rate-limits
- https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python
- https://platform.claude.com/docs/en/build-with-claude/streaming
- https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons
- https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback
- https://platform.claude.com/docs/en/build-with-claude/fast-mode
- https://platform.claude.com/docs/en/build-with-claude/batch-processing
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- https://platform.claude.com/docs/en/build-with-claude/message-threads (ending a stream early)
- https://platform.claude.com/docs/en/build-with-claude/mid-conversation-effort-example (content-addressed journal)
- https://platform.claude.com/docs/en/api/service-tiers
- https://platform.claude.com/docs/en/build-with-claude/token-counting
- https://platform.claude.com/docs/en/about-claude/pricing (failed web search not billed)
