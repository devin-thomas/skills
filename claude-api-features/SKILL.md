---
name: claude-api-features
description: Catalog of Claude API and Managed Agents features with status, exact enable syntax, supported models, limits, incompatibilities and recognition triggers, so the right feature gets used instead of hand-rolled code. Use when designing or reviewing anything that calls the Claude API or Agent SDK and a feature might replace custom code (structured outputs, strict tools, tool search, programmatic tool calling, advisor tool, compaction, context editing, memory, Files API, citations, PDFs, vision, batch, effort, fast mode, task budgets, MCP connector, web search/fetch, code execution, Managed Agents, skills, OpenTelemetry), when a feature's beta header, model support or platform availability is in question, or when asked "can the API do X". Pairs with claude-api-usage (cost audits); this skill answers what exists and how to turn it on. Docs as of 2026-12-06.
---

# Claude API features

The API gained many features that replace code people still write by hand: JSON parsing and retry loops, tool loops, summarizers, retry-on-refusal middleware, tool catalogs pasted into every request. Each feature has a card with its status (stable, beta, research preview), the exact way to enable it, which models and platforms support it, limits, what it cannot be combined with, and the signs in a workload or codebase that say it applies.

The cards describe a platform newer than most model training data (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5, API version 2026-10-21). Read the card; do not answer from memory. Each card's `Docs page:` path sits under `https://platform.claude.com/docs/en/` (add `.md` for the page's markdown). The cards state facts as of 2026-12-06, the day they were last checked against those pages.

## Procedure

1. Name the problem in the workload: what the code does by hand, what fails, what costs too much. Find it in the table below, or run `python -I scripts/feature_lookup.py "<words>"` (searches card titles and the start of each card).
2. Print the card: `python -I scripts/feature_lookup.py "<feature>"`. Read Status first. A beta feature needs its beta header, can change, and may be missing on Bedrock, Google Cloud or Foundry; say so when recommending it.
3. Check Models, Cannot combine with and Gotchas against the request you are building. Those are where 400s and silent waste come from.
4. Copy the exact enable string and example from the card. Parameter, header and tool-type names are exact.
5. Before hard-coding a header, model list or limit, re-check it on the live page: `python -I scripts/check_doc.py <page-path> "<regex>"` (the page path is on the card's "Docs page:" line).
6. If the change is about cost or cache hit rate, also use the claude-api-usage skill.

## Which feature fits

| What you see | Feature | Card |
|---|---|---|
| Code parses the reply with `json.loads` and retries on bad JSON | Structured outputs (`output_config.format`) | `inputs-and-outputs.md` |
| Tool inputs arrive with wrong types or missing fields | Strict tool use (`strict: true`) | `tools-client.md` |
| Hand-written `while stop_reason == "tool_use"` loop | Tool runner (beta) | `tools-client.md` |
| One response asks for several tools, loop handles only one | Parallel tool use | `tools-client.md` |
| 10+ tools or large tool definitions sent every request | Tool search tool | `tools-server-and-mcp.md` |
| Loops over many items, one model round trip per tool call | Programmatic tool calling | `tools-server-and-mcp.md` |
| Cheap executor model needs occasional strategic guidance | Advisor tool (beta) | `tools-server-and-mcp.md` |
| Need current web information or a URL's contents | Web search / web fetch tools | `tools-server-and-mcp.md` |
| Need computation or file processing in a sandbox | Code execution tool | `tools-server-and-mcp.md` |
| Remote MCP server, no MCP client wanted | MCP connector (beta); MCP tunnels for private networks (research preview) | `tools-server-and-mcp.md` |
| Agent must read, edit files or run shell commands in your environment | Text editor tool, Bash tool, Computer use, Browser use | `tools-client.md` |
| Agent forgets across sessions | Memory tool (Messages API), Memory stores (Managed Agents) | `tools-client.md`, `managed-agents-core.md` |
| Large tool inputs stall streaming | Fine-grained tool streaming | `tools-client.md` |
| Repeated long prefix, cache reads at 0 | Prompt caching, Cache diagnostics | `caching-and-context.md` |
| Instructions or tools must change mid-conversation without a cache miss | Mid-conversation system messages and tool changes | `caching-and-context.md` |
| Context window filling in long loops | Threshold compaction, On-demand compaction (background, keep-tail), Context editing (all beta) | `caching-and-context.md` |
| Every turn re-sends and re-tokenizes the whole conversation | Message threads (beta) | `caching-and-context.md` |
| Need the token count before sending | Token counting | `caching-and-context.md` |
| Earlier reasoning should carry across turns | Preserved thinking | `caching-and-context.md` |
| Reasoning cost or quality needs tuning | Thinking (adaptive vs manual), Effort, Per-message effort (beta) | `thinking-effort-cost.md` |
| Runaway agent loops spend unbounded tokens | Task budgets (beta); Session budgets for Managed Agents | `thinking-effort-cost.md`, `managed-agents-core.md` |
| Nobody waits on the answer | Batch processing | `thinking-effort-cost.md` |
| Output speed matters on supported models | Fast mode | `thinking-effort-cost.md` |
| Guaranteed capacity under load | Service tiers (Priority Tier) | `thinking-effort-cost.md` |
| Hand-rolled retry after a refusal | Classifier refusals, client and server-side fallback, Fallback credit (beta) | `reliability-skills-sdk.md`, `thinking-effort-cost.md` |
| Same document or image sent in many requests | Files API | `inputs-and-outputs.md` |
| Answers must cite passages in your documents | Citations, Search results | `inputs-and-outputs.md` |
| PDFs, charts, screenshots, scans | PDF support, Vision | `inputs-and-outputs.md` |
| Show text as it is generated | Message streaming | `inputs-and-outputs.md` |
| Reusable instructions or scripts across conversations | Agent Skills, Skills API | `reliability-skills-sdk.md` |
| Log or time every request | SDK middleware; OpenTelemetry (beta) | `reliability-skills-sdk.md` |
| Inference must stay in a region | Data residency | `reliability-skills-sdk.md` |
| Compare models with existing OpenAI SDK code | OpenAI SDK compatibility (testing only) | `reliability-skills-sdk.md` |
| Hosted agent loop, sandbox, sessions | Managed Agents: agent setup, toolset, sandboxes, vaults, GitHub, permission policies, session viewer | `managed-agents-core.md` |
| Subagents, workflows, outcomes, schedules, webhooks | Managed Agents orchestration, outcomes, scheduled deployments, webhooks, event deltas | `managed-agents-orchestration.md` |

`references/INDEX.md` lists all 82 feature pages with status, enable string and best trigger. Each category file starts with its own feature index.

## Using beta and preview features

- Stable means the Claude API page lists it as stable. It can still need a model or platform check.
- Beta features need their beta header (named on the card) or an SDK helper that sets it. Expect changes: pin to the header version, keep a fallback, and re-check the live page before shipping.
- Research preview features (MCP tunnels, Dreams) can require access approval.
- Managed Agents features share the beta header `managed-agents-2026-04-01`; the SDKs set it for you.
- Platform availability differs: a feature stable on the Claude API can be beta or missing on Bedrock, Google Cloud or Foundry. The card's Status and availability section says which.

## How the cards were built

82 docs pages, one card each, plus catalog data from the docs frontmatter. Unstable features (beta, preview, Managed Agents; 42 pages) were read by Sonnet. Stable and obvious features (40 pages) were read by Haiku. Every card was then checked field by field by three independent Haiku verifiers against its page. Fields with any "wrong" verdict or two "unsupported" verdicts went to Sonnet to decide (48 cards, 78 fields changed). A Sonnet critic then spot-checked facts across the files and against the claude-api-usage references. Remaining doubt is written on the card as "not stated in docs".

Not covered: the organization admin, compliance, CMEK and workload-identity pages, cloud-provider setup pages, other languages, and the API reference pages. Use `scripts/check_doc.py --list` to find them.

## Scripts

Stdlib Python, run with `python -I`.

| Script | Use |
|---|---|
| `scripts/feature_lookup.py "<name>" [--list]` | Print one feature card, or list matching titles. `--all` lists every title |
| `scripts/check_doc.py <page> "<regex>"` | Re-check a fact on the live docs page; `--list` shows all page paths |

## Files

| File | Contents |
|---|---|
| `references/INDEX.md` | Every feature with status, enable string and trigger |
| `references/tools-client.md`, `tools-server-and-mcp.md` | Tool use, computer and browser use, advisor, tool search, programmatic calling, web tools, MCP |
| `references/caching-and-context.md` | Prompt caching, diagnostics, compaction, context editing, threads, token counting |
| `references/thinking-effort-cost.md` | Thinking, effort, task budgets, batch, fast mode, service tiers, fallback credit |
| `references/inputs-and-outputs.md` | Structured outputs, streaming, citations, Files API, PDF, vision |
| `references/reliability-skills-sdk.md` | Refusals and fallback, skills, middleware, OpenTelemetry, data residency, SDK compatibility |
| `references/managed-agents-core.md`, `managed-agents-orchestration.md` | Managed Agents |
