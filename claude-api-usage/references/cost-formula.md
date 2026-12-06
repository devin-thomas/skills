# Cost formula: per request and per job

## What this covers

- One formula that turns a response `usage` object into USD, with each term mapped to a usage field.
- Modifiers: cache writes (5m, 1h), cache reads (per-model), Haiku 5.5 length tier, Batch, fast mode, `inference_geo` residency, tokenizer change on migration, thinking tokens, `usage.iterations`.
- Worked examples, with arithmetic recomputed in Python (`python -I`) on 2026-11-17.
- Rates live in `prices.json` (same folder), as of 2026-11-17. Anything not stated in the docs is marked.

## Usage fields to cost terms

| Term | Usage field | Rate in `prices.json` |
| --- | --- | --- |
| Uncached input (tokens after the last cache breakpoint) | `input_tokens` | `input` |
| 5-minute cache write | `cache_creation.ephemeral_5m_input_tokens` | `cache_write_5m` (1.25x input) |
| 1-hour cache write | `cache_creation.ephemeral_1h_input_tokens` | `cache_write_1h` (2x input) |
| Cache read | `cache_read_input_tokens` | `cache_read` (per-model multiplier) |
| Output, including thinking | `output_tokens` | `output` |
| Of which thinking | `output_tokens_details.thinking_tokens` | not a separate charge |
| Speed | `speed` (`"fast"` or `"standard"`) | selects fast-mode multiplier |
| Residency | `inference_geo` | selects 1.1x |
| Per-attempt record | `iterations[]` | see "Iterations" |

`cache_creation_input_tokens` equals the sum of the two `cache_creation` buckets. Total prompt tokens = `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`. `input_tokens` alone is only the part after the last breakpoint.

## The formula

For one request (or one `iterations[]` entry), with rates in USD per million tokens:

```
base = (input_tokens * in
      + cache_5m_tokens * in * 1.25
      + cache_1h_tokens * in * 2
      + cache_read_tokens * in * r
      + output_tokens * out) / 1e6

cost = base * batch_mult * fast_mult * geo_mult
```

- `in` and `out` come from the model row. For Claude Haiku 5.5 they come from the tier chosen by the request's prompt length (below).
- `r` is the model's cache-read multiplier: 0.025 for Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1; 0.05 for Opus 5.5 and Sonnet 5.5; 0.1 for everything else (including Fable 5, Mythos 5 and Sonnet 5). `prices.json` stores the resulting USD rate in `cache_read` and the ratio in `cache_read_multiplier`.
- `batch_mult` = 0.5 when the request ran through the Message Batches API, else 1.
- `fast_mult` = 2 when `speed` is `"fast"`, else 1. The pricing page lists fast-mode input and output prices rather than a multiplier; every listed row is exactly 2x standard (derived). Cache multipliers apply on top of fast pricing.
- `geo_mult` = 1.1 when `inference_geo` is `"us"`, else 1. It applies to every category: input, output, cache writes, cache reads.
- Batch, cache and residency multipliers stack. The Batch table lists only base input and output, so a cache write or read inside Batch is the product (for example, Sonnet 5.5 Batch 5m write = 2 x 1.25 x 0.5 = $1.25). This is the pricing page's stacking statement applied by arithmetic; the page gives no Batch cache-write table.
- Applicability: fast mode is not available with Batch or with a Priority Tier commitment. `inference_geo` is for Claude 4.6 and later; earlier models (Opus 4.5, Sonnet 4.5, Haiku 4.5) return 400 if the parameter is sent. Fast mode exists only on Fable 5.2, Mythos 5.2, Opus 5.5, Opus 5 (research preview) and Opus 4.8 (deprecated).

### Haiku 5.5 length tier

A request's prompt length counts all input tokens, including cache reads and cache writes. Over 100,000 prompt tokens, the whole request is billed at the higher rates (input $0.50, output $2.50, 5m write $0.625, 1h write $1.00, read $0.05; Batch $0.25/$1.25). At or under 100,000, the lower rates apply (input $0.10, output $0.50, 5m write $0.125, 1h write $0.20, read $0.01; Batch $0.05/$0.25). Each request is priced alone; a cache hit does not keep a long request in the lower tier. The residency multiplier also applies to the higher rates. Other models have no length tier; the full 1M context is billed at the standard rate.

### Thinking and output

Thinking tokens are billed as output tokens and are already inside `output_tokens`. Do not add `thinking_tokens` again. With `display: "summarized"` or `"omitted"` you are billed for the full thinking the model produced, not the summary you see, so visible text length understates cost. Thinking tokens count toward `max_tokens`. Prior-turn thinking blocks that stay in context are billed as input (cache reads when cached).

### Iterations

Three docs describe `usage.iterations[]`, and each says the top-level fields cover something different:

| Feature | What top-level `usage` covers |
| --- | --- |
| Advisor tool | Executor tokens only. Entries with `type: "advisor_message"` carry their own `model` and are billed at that model's rates. |
| Compaction | Excludes the `compaction` iteration. Sum across `iterations` to get tokens consumed. |
| Server-side fallback | Only the attempt that produced the returned message. Each attempt that ran is billed at its own model's rates, and `iterations` is the per-attempt billing record. |

Rule: when `iterations` is present, price every entry at the rates of the model that ran it, and never add top-level fields on top. When it is absent, price the top-level fields at the request's model. The pre-warm example in the caching docs shows `iterations` with a single `type: "message"` entry, so it is not limited to these features. How the Haiku 5.5 length tier applies to each iteration is not stated in the docs; evaluating it per iteration, as for any request, is an assumption.

### Tokenizer change on migration

Claude Opus 4.7 and later models, including all Fable, Mythos, Sonnet 5 and later, and Haiku 5.5, use a newer tokenizer that produces about 30 percent more tokens for the same text. The Opus 5.5 migration guide gives roughly 1x to 1.35x. Sonnet 4.6 and earlier, Opus 4.6 and earlier, and Haiku 4.5 use the old one. Recount prompts against the target model with the token counting endpoint instead of scaling old counts. The docs state the inflation for input text; scaling output by the same factor in the examples below is an assumption.

### Other charges outside tokens

Web search is $10 per 1,000 searches plus token costs. Web fetch has no extra charge. Code execution is free alongside web search or fetch, otherwise billed per container-hour after 1,550 free hours a month. Managed Agents add $0.08 per session-hour of `running` time. Tool definitions and the tool-use system prompt (286 tokens on the 5.5 models with `tool_choice` auto or none) arrive inside `input_tokens`.

## Reference implementation

Reads `prices.json`. Checked against the hand arithmetic below.

```python
import json

PRICES = json.load(open("prices.json", encoding="utf-8"))
BY_ID = {m["id"]: m for m in PRICES["models"]}

def rates(model_id, prompt_tokens):
    """Per-MTok rates for one request; applies the Haiku 5.5 length tier."""
    m = BY_ID[model_id]
    r = {k: m[k] for k in ("input", "output", "cache_write_5m", "cache_write_1h", "cache_read")}
    for t in PRICES["tiers"].values():
        if t["model"] == model_id and prompt_tokens > t["threshold_prompt_tokens"]:
            r = {k: t["over_threshold"][k] for k in r}
    return r

def request_cost(model_id, usage, *, batch=False, fast=False, us=False):
    m = BY_ID[model_id]
    if fast and batch:
        raise ValueError("fast mode is not available with Batch")
    if fast and not m["fast_mode"]:
        raise ValueError(f"{model_id} has no fast mode")
    if us and not m["supports_inference_geo"]:
        raise ValueError(f"{model_id} rejects inference_geo")
    cc = usage.get("cache_creation") or {}
    w5 = cc.get("ephemeral_5m_input_tokens", usage.get("cache_creation_input_tokens", 0))
    w1 = cc.get("ephemeral_1h_input_tokens", 0)
    inp = usage.get("input_tokens", 0)
    rd = usage.get("cache_read_input_tokens", 0)
    out = usage.get("output_tokens", 0)
    r = rates(model_id, inp + w5 + w1 + rd)
    mult = 1.0
    if batch: mult *= PRICES["multipliers"]["batch"]
    if fast:  mult *= PRICES["multipliers"]["fast_mode"]
    if us:    mult *= PRICES["multipliers"]["data_residency_us"]
    usd = (inp * r["input"] + out * r["output"] + w5 * r["cache_write_5m"]
           + w1 * r["cache_write_1h"] + rd * r["cache_read"]) / 1e6
    return usd * mult

def response_cost(default_model, usage, **kw):
    """Use iterations when present: each entry at its own model's rates."""
    its = usage.get("iterations")
    if not its:
        return request_cost(default_model, usage, **kw)
    return sum(request_cost(i.get("model", default_model), i, **kw) for i in its)
```

`response_cost` assumes a `message` iteration with no `model` field ran on `default_model`; the docs' advisor example shows `model` only on the `advisor_message` entry. For a fallback response, `default_model` is not enough: the entries' own models are needed, and whether each carries `model` is not stated in the pages read [unverified].

## Worked examples

Assumptions for A to C: Claude Sonnet 5.5 ($2 in, $10 out, 5m write $2.50, 1h write $4, read $0.10, Batch $1/$5). 1,000 agent calls share a 20,000-token prefix. Each call adds 1,000 new input tokens and produces 500 output tokens (thinking included). The prefix clears the 512-token minimum.

### A. Per-job cost, no caching vs 5m caching

| Case | Arithmetic | Total |
| --- | --- | --- |
| No caching | 1,000 x 21,000 = 21,000,000 in x $2 = $42.00; 500,000 out x $10 = $5.00 | $47.00 |
| 5m cache, sequential, gaps under 5 minutes | write 20,000 x $2.50 = $0.05; 999 reads x 20,000 = 19,980,000 x $0.10 = $1.998; new input 1,000,000 x $2 = $2.00; output $5.00 | $9.048 |
| Same, 1h cache | write 20,000 x $4 = $0.08, rest as above | $9.078 |

Per call after the first: $0.009 cached (0.002 read + 0.002 new input + 0.005 output) vs $0.047 uncached. The 5m figure holds only if every call after the first starts after the first response has begun and within 5 minutes of the previous one, because each hit refreshes the entry at no charge. A cache entry becomes available only after the first response starts, so parallel workers each pay a write until it exists. Sensitivity: a cold call costs $0.057 (write $0.05 + new input $0.002 + output $0.005) and a hit costs $0.009. With 50 workers cold-starting in parallel (up to 50 writes): 50 x $0.057 + 950 x $0.009 = $11.40. If all 1,000 calls start cold: 1,000 x $0.057 = $57.00, which is above the uncached $47.00 because every call pays the 1.25x write. Send one request, wait for the first response to start, then fan out.

### B. Same job through Batch

| Case | Arithmetic | Total |
| --- | --- | --- |
| Batch, no caching | 50 percent of $47.00 | $23.50 |
| Batch + 5m cache, one write, 999 hits (upper bound) | 50 percent of $9.048 | $4.524 |
| Batch + 5m cache, hit rate 30 percent (low end of the docs' range) | per call 20,000 x (0.30 x $0.05 + 0.70 x $1.25)/1e6 + $0.0035 = $0.0213 | $21.30 |
| Batch + 5m cache, hit rate 98 percent (high end) | same formula, h = 0.98 | $4.98 |
| Batch + 1h cache, hit rate 30 percent | per call 20,000 x (0.30 x $0.05 + 0.70 x $2.00)/1e6 + $0.0035 = $0.0318 | $31.80 |
| Batch + 1h cache, hit rate 98 percent | same formula, h = 0.98 | $5.28 |

Caching in Batch is best-effort: the docs say hits typically run 30 to 98 percent depending on traffic, and tell you to use identical `cache_control` blocks, steady request flow, and the 1-hour TTL because batches can take longer than 5 minutes. "A miss costs a full write" is my assumption; the docs do not say what a miss in a batch is billed. At 30 percent hits the 1h cache costs more than not caching at all ($31.80 vs $23.50).

Break-even hit fraction for the prefix: h = (w - 1) / (w - r), where w is the write multiplier and r the read multiplier. Sonnet 5.5 (r = 0.05): 5m = 0.25 / 1.20 = 0.208; 1h = 1 / 1.95 = 0.513. At r = 0.1: 5m = 0.217; 1h = 0.526.

### C. Break-even number of cache reads

With k reads after one write, caching wins when w + k x r < 1 + k, so k > (w - 1) / (1 - r).

| TTL | w | r = 0.1 | r = 0.05 | r = 0.025 | Docs state |
| --- | --- | --- | --- | --- | --- |
| 5m | 1.25 | k > 0.278 | k > 0.263 | k > 0.256 | wins after 1 read |
| 1h | 2.0 | k > 1.111 | k > 1.053 | k > 1.026 | wins after 2 reads |

Integer reads needed: 1 for 5m, 2 for 1h, for every cache-read multiplier. At k = 1 the 1h cache is still behind ($4 + $0.10 per 1M vs $4 for two uncached), which is why the docs say two. Counting the first request, the totals are 2 requests (5m) and 3 requests (1h). Use 1h only when gaps between calls exceed 5 minutes; if calls arrive more often than every 5 minutes, the 5m entry keeps refreshing for free.

### D. Haiku 5.5 crossing the 100,000-token line

Request with 95,000 cache-read, 6,000 uncached input (total 101,000 prompt tokens), 1,000 output: over the tier, so (6,000 x $0.50 + 95,000 x $0.05 + 1,000 x $2.50) / 1,000,000 = (3,000 + 4,750 + 2,500) / 1,000,000 = $0.01025. The same request with 5,000 uncached input (total exactly 100,000, not over) costs (5,000 x $0.10 + 95,000 x $0.01 + 1,000 x $0.50) / 1,000,000 = (500 + 950 + 500) / 1,000,000 = $0.00195. One thousand more input tokens raised the cost 5.3x. Split or trim prompts to stay at 100,000 or below.

### E. Fast mode, cache read and US residency on Opus 5.5

Request: 2,000 input, 50,000 cache read, 3,000 output. Standard: 2,000 x $4 + 50,000 x $0.20 + 3,000 x $20 = $0.078. Fast (2x): $0.156. Fast plus `inference_geo: "us"` (2 x 1.1): $0.1716. Cache read is 0.05x of the fast input price here per the page's "multipliers apply on top of fast mode pricing" (derived).

### F. Advisor example from the docs, priced

The advisor docs show three iterations (message, advisor_message on `claude-opus-5-5`, message). If the executor is Sonnet 5.5 (my assumption; the docs example does not name it): iteration 1 = 412 x $2 + 89 x $10 = $0.001714; advisor = 823 x $4 + 1,612 x $20 = $0.035532; iteration 3 = 1,348 x $2 + 412 x $0.10 + 442 x $10 = $0.0071572. Total $0.0444032. Pricing only the top-level fields at Sonnet 5.5 gives $0.0088712, which drops the advisor charge entirely.

### G. Migration, tokenizer effect only

Moving 10M input and 1M output tokens (old-tokenizer count) from Sonnet 4.6 ($3/$15) to Sonnet 5.5 ($2/$10): old $45.00. New counts 13M and 1.3M (30 percent more, applied to output by assumption): 13 x $2 + 1.3 x $10 = $39.00. If output does not inflate: $36.00. Opus 4.5 to Opus 5.5 ($5/$25 to $4/$20) on the same job: $75.00 to $78.00, so the cheaper rate card costs more per text. Excluded: changed default thinking and effort between models, which changes output tokens and is not captured here.

## Sources

- https://platform.claude.com/docs/en/about-claude/pricing (rates, multipliers, Haiku 5.5 tier, fast mode, residency, stacking, tool and web search charges)
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching (usage fields, minimums, concurrent-request note, pre-warm usage shape)
- https://platform.claude.com/docs/en/build-with-claude/batch-processing (50 percent discount, caching in batches, hit-rate range)
- https://platform.claude.com/docs/en/build-with-claude/fast-mode (fast-mode price table, Batch and Priority Tier exclusions)
- https://platform.claude.com/docs/en/build-with-claude/thinking and https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost (thinking billed as output, `thinking_tokens`)
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool (iterations and advisor billing)
- https://platform.claude.com/docs/en/build-with-claude/compaction-threshold and https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand (compaction iterations)
- https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback (per-attempt billing, iterations)
- https://platform.claude.com/docs/en/build-with-claude/token-counting and https://platform.claude.com/docs/en/models/opus-5-5/migration-guide (tokenizer inflation)
- https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions and https://platform.claude.com/docs/en/models/overview (model IDs)
