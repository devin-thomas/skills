# Evals and workload-shaped use cases

## What this covers
- How to design evals (success criteria, grader choice, LLM-as-judge) and how to read them for cost as well as accuracy.
- Model tier choice per workload: Haiku 5.5 at low effort for classification and moderation, Opus 5.5 for hard support chat and legal accuracy.
- Worked monthly cost arithmetic, Haiku 5.5 long-prompt price tiers, batching, and the 30 percent tokenizer inflation.
- Use-case guides: ticket routing, support chat, content moderation, legal summarization, commerce agents.
- Prompt caching is only mentioned in passing in these guides; see the prompt-caching reference for the real mechanics.
- Status note: every claim here comes from a single reader of the docs (none cross-verified, none disputed). Prices are as printed in the guides on 2026-11-17; re-check before budgeting.

## Recognize the opportunity
- Every ticket, comment or short item goes to an Opus or Sonnet model for a label or short structured answer: use Haiku 5.5 with effort low (see Model tiering).
- Cost dashboards show a large share of spend on a classification or moderation endpoint: see Cost arithmetic and Trim output.
- A loop makes one API call per short item with a large shared instruction prefix and no latency need: batch items per request (Recipes, batching).
- Long-document jobs on Haiku with prompts near 100K tokens: price tier jumps 5x (Price tiers).
- Bulk document summarization defaulting to Opus: compare against Haiku on your own eval (Legal summarization numbers).
- Classification prompt with 20+ labels and growing few-shot lists: hierarchical classifiers or retrieved examples (Recipes).
- Chatbot embeds an entire knowledge base in every prompt, or resends a large static first turn: RAG, tool use, prompt caching (Support chat).
- Eval set of 10-20 hand-labeled cases gating model changes, or judge and generator are the same model: see Eval design.
- Model or prompt swaps judged on accuracy only: add per-request token accounting (Recipes, cost in evals).
- Estimates built from character counts, or cost jump after upgrading models: tokenizer inflation (Gotchas).
- Plans that say "fine-tune Claude" on the first-party API: not offered (Gotchas).
- Code contains `claude-haiku-4-5-20251001` copied from docs: stale ID (Gotchas).
- Building a shopping or merchant agent with write actions needing approval: Commerce agents.

## Model tiering by workload

| Workload | Model | Setting | Why |
|---|---|---|---|
| High-volume classification, ticket routing, moderation | `claude-haiku-5-5` | `output_config={"effort": "low"}` | Fastest, most cost-effective current model; low effort handles simple high-volume requests |
| Classification with deep expertise, many categories, complex reasoning | Sonnet-class | | Escalate only when Haiku misses |
| Hard multistep support conversations | `claude-opus-5-5` | | Suggested by the support guide |
| Support flows chaining RAG, tool calls or long context | `claude-haiku-5-5` | effort low | Optimizes latency |
| Legal summarization where accuracy matters | Opus 5.5 | | Guide default is `claude-opus-5-5`; Haiku is the cheap alternative |
| Hierarchical classifier stages | Haiku | | Keeps multi-call latency low |

- Effort `low` is the fastest level, suited to chat and short tool tasks.
- Docs: "Anthropic recommends implementing this approach with the fastest model, Haiku" (hierarchical classifiers).

## Prices and cost arithmetic

Per MTok, as stated in the guides:

| Model | Input | Output | Where stated |
|---|---|---|---|
| Haiku 5.5, prompt up to 100,000 tokens | $0.10 | $0.50 | moderation, legal |
| Haiku 5.5, prompt over 100,000 tokens | $0.50 | $2.50 | legal |
| Opus 5.5 | $4.00 | $20.00 | legal |
| Opus 5 and Opus 4.8 | $5.00 | $25.00 | moderation |

- Output on Haiku 5.5 is about 5x the input rate. Thinking tokens are billed as output.
- Moderation template, 1B posts per month, 100 chars each, 3 percent flagged, 50 output tokens per flag, 1 token per 3.5 chars:
  - Haiku 5.5: 28,600 MTok in x $0.10 = $2,860; 1,500 MTok out x $0.50 = $750; total about $3,610.
  - Opus 5 at $5/$25: about $180,500, roughly 50x.
  - Use this shape to estimate your own workload; swap in your volume and token counts.

### Price tiers (Haiku 5.5)
- Threshold: 100,000 prompt tokens. At or under: $0.10/$0.50. Over: $0.50/$2.50.
- Count tokens per document with the exact model (`claude-haiku-5-5`) to see which tier applies; keep prompts at or under 100K where possible.
- A 108K-token prompt costs 5x more on input than one under 100K.
- A calculator assuming one flat Haiku rate will understate long-document cost.

### Legal summarization numbers (1,000 agreements, about 108K input tokens each)

| | Opus 5.5 | Haiku 5.5 (over-100K tier) |
|---|---|---|
| Input | 108 MTok x $4.00 = $432 | 108 MTok x $0.50 = $54 |
| Output tokens per summary (incl. thinking) | about 6,200 | about 3,100 |
| Output cost | 6.2 MTok x $20.00 = $124 | 3.1 MTok x $2.50 = $7.75 |
| Total | about $556 | about $61.75 |

## Eval design
- Success criteria must be specific and measurable with thresholds, defined before building evals. Examples from the guide: F1 at least 0.85 on a 10,000-sample held-out set; 99.5 percent non-toxic outputs (under 0.1 percent of 10,000 trials flagged); 95 percent response time under 200ms.
- Cover several dimensions: task fidelity, consistency, relevance and coherence, tone and style, privacy preservation, context utilization, latency, price.
- Volume over polish: "More questions with slightly lower signal automated grading is better than fewer questions with high-quality human hand-graded evals." Have Claude generate more cases from a baseline set. Guide example sizes: 1,000 tweets, 50 FAQ groups, 200 articles, 100 inquiries, 500 queries, 100 conversations.
- Grader order: code-based first (fast, reliable, scalable, lacks nuance), LLM-based second (fast, flexible; test reliability first, then scale), human last (slow, expensive). Design questions so they can be graded automatically.

| Criterion | Method |
|---|---|
| Categorical task | Exact match (`output == golden_answer`, normalize with `strip().lower()`) |
| Consistency | Cosine similarity on SBERT embeddings (`SentenceTransformer 'all-MiniLM-L6-v2'`) |
| Summary quality | ROUGE-L F1 (rouge library) |
| Tone | LLM Likert 1-5 |
| Privacy (PHI) | LLM binary yes/no |
| Context utilization | LLM ordinal 1-5 |

- LLM-as-judge: use a different model from the one that generated the output; give a detailed rubric (several may be needed per use case); constrain output to a fixed form ('correct'/'incorrect' or 1-5); enable thinking on the grader so it reasons before scoring.

## Recipes

### Single-item classification on Haiku
```python
message = client.messages.create(
    model="claude-haiku-5-5",
    max_tokens=2048,
    output_config={"effort": "low"},
    messages=[{"role": "user", "content": classification_prompt}],
)
```
- Do not stream when the whole output must be generated before parsing (reasoning then label). The ticket example passes `stream=False`.

### Trim output tokens
- Drop the optional `explanation` field from classification or moderation JSON; include it only on violations if kept.
- Keep `max_tokens` small: 200 for a single-message verdict.

### Batch many items per request
For non-real-time work, wrap each item with an id and return a JSON list of violations. Larger batches cut cost but may slightly reduce quality: tune batch size, and raise `max_tokens` (2048 in the example vs 200 for one message).
```python
messages_str = "\n".join(
    [f"<message id={idx}>{msg}</message>" for idx, msg in enumerate(messages)]
)
```

### Cost per classification in the eval run
```python
usage = message.usage  # input and output tokens used
...
return reasoning, intent, correct, usage
```
Set explicit thresholds, e.g. 95 percent accuracy over 100 tests and a 50 percent cost reduction versus the current routing method.

### Many categories
- At 20 or more intent categories, use a taxonomic tree of cascading classifiers (top level, then sub-classifiers) on Haiku. More accuracy per path; multiple calls add latency.
- For highly variable inputs, retrieve the most similar few-shot examples from a vector database per request. The classification recipe reports accuracy rising from 71 percent to 93 percent.

### Moderation prompt design
- Give each category a definition, not a bare name. Naming financial advice under 'Specialized Advice' turned an allowed "great time to invest in gold" comment into a flagged one.
- Use risk levels 0 (none), 1 (low), 2 (medium), 3 (high): auto-block high, route medium to human review, tune aggressiveness without re-prompting.
- Ask for ONLY a JSON object, no markdown or code fences.

### Support chat layout
- Put the bulk of prompt content in the first user turn, not the system prompt. System prompt holds the role (IDENTITY only). The example sends `TASK_SPECIFIC_INSTRUCTIONS` as the first user message followed by an assistant "Understood", with the first two messages hidden from the UI.
- Stream chat output and save the full response so users can return to it. Streaming can make slower, more advanced models viable by hiding base latency.
- Stuffing large static and dynamic context into every prompt raises cost, latency and context-limit risk: use RAG (embeddings, e.g. Voyage AI by MongoDB). RAG is not enough for real-time data (account balances, policy details): use tool use.
- The guide's service layer lists caching, but its example never uses `cache_control` and resends the large static first turn plus full history each call. That is the shape prompt caching fits; see the prompt-caching docs.

### Client tool-use loop
A `tool_use` block only signals the app to run the tool. Execute it, append the assistant content blocks, then a user message with a `tool_result` block, then call the API again for final text.
```python
{"role": "user", "content": [{"type": "tool_result", "tool_use_id": tool_use_id, "content": f"{result}"}]}
```
- The example checks `response_message.content[-1].type == 'tool_use'`. Tool schema fields: `name`, `description`, `input_schema` with a `required` list. Dropping the assistant `tool_use` message or mismatching `tool_use_id` breaks the loop.

### Long documents
- A long document can take up to about a minute per summary: send bulk calls in parallel, bounded by rate limits. The Batch API is not mentioned on these pages.
- Meta-summarization when input exceeds the context window: chunk, summarize each chunk, then combine in a final call.
```python
def chunk_text(text, chunk_size=20000):
    return [text[i : i + chunk_size] for i in range(0, len(text), chunk_size)]
```
Example uses `max_tokens=16000` and default model `claude-opus-5-5`.
- Summary-indexed documents: summarize each document once, then have Claude rank summaries against the query. Uses less context than traditional RAG; helps with large documents and precise retrieval.

### Commerce agents
- Build paths: Messages API (most control; you write the loop and run tools), Agent SDK (loop in a process you operate), Managed Agents (hosts loop and tools).
- Blueprint repo `anthropics/commerce-agents`; plugin commands `/scaffold-commerce-agent`, `/add-commerce-flow`, `/author-commerce-evals`, `/review-commerce-agent`; five skills load on demand per agent.
- Stage writes with server-generated IDs; cart writes accept only product IDs a tool returned in that session. Require approval outside the chat (always-ask permission policy on Managed Agents): "An approval typed in chat approves nothing."

## Gotchas
- Stale model ID: the moderation guide's samples hardcode `claude-haiku-4-5-20251001` ("Using the Haiku model for lower costs") while its cost math uses Haiku 5.5 prices. model-deprecations lists the 4.5 ID as Active, retirement "Not sooner than October 15, 2026" (already past as of 2026-11-17). Change to `claude-haiku-5-5` and re-verify output and prices.
- Visible reasoning prompt: the ticket-routing prompt with `<reasoning>` tags is written for Haiku 5.5 at low effort. On Fable 5.2 (`claude-fable-5-2`), 5.1, 5, Opus 5.5, Opus 5 and Sonnet 5.5, ask for the intent plus a one-sentence summary and keep reasoning in thinking blocks (refusals-and-fallback, "Keep reasoning in thinking blocks"). Moving a chain-of-thought prompt to a larger model can cause refusals or odd output.
- Tokenizer inflation: Claude 4.7 and later models (and Claude Mythos Preview) produce about 30 percent more tokens for the same text than earlier models. Earlier models about 3.5 English chars/token; guides use 3.5 (moderation) and about 2.8 (legal sample). Char-based estimates are rough: use the token counting endpoint with the exact model.
- Temperature 0 is not fully deterministic, on first-party and third-party clouds. Do not build exact-match tests, dedupe or snapshot tests on raw model text.
- Built-in safety: Claude may flag explicit content as needing moderation even when the prompt says not to moderate it. Cannot be overridden by instructions; review the Usage Policy first.
- Fine-tuning is not offered on the Claude API (glossary: ask your Anthropic contact). The legal guide says currently only through Amazon Bedrock. Use prompting, retrieved few-shot examples and evals first.
- Thinking tokens count as output when estimating cost.
- Haiku price tier flips at 100K prompt tokens; see Price tiers.

## Disputed or unverified
None flagged disputed. All 30 claims are single-reader (not independently double-checked). Re-check before relying on them:
- Prices, tier threshold and the Opus 5.5 vs Opus 5/4.8 rate difference: platform.claude.com pricing page and the legal and moderation guides (the two guides state different Opus rates for different models, not a contradiction).
- Deprecation date for `claude-haiku-4-5-20251001`: model-deprecations page.
- Tokenizer inflation and chars-per-token figures: glossary and the token counting endpoint.

## Sources
- https://platform.claude.com/docs/en/about-claude/use-case-guides/ticket-routing
- https://platform.claude.com/docs/en/about-claude/use-case-guides/customer-support-chat
- https://platform.claude.com/docs/en/about-claude/use-case-guides/content-moderation
- https://platform.claude.com/docs/en/about-claude/use-case-guides/legal-summarization
- https://platform.claude.com/docs/en/about-claude/use-case-guides/commerce-agents
- https://platform.claude.com/docs/en/test-and-evaluate/develop-tests
- https://platform.claude.com/docs/en/about-claude/glossary
