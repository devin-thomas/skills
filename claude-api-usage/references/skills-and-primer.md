# Claude API primer, Agent Skills, and the claude-api skill

## What this covers
- Per-model parameter rules from the API primer: forced tool_choice, thinking defaults, manual thinking budgets, prefill, streaming usage.
- Model choice and relative price tiers (Opus 5.5 default, Fable 5.2 at 2x, Haiku 5.5 for volume).
- Agent Skills on the API: limits, versioning, containers, sandbox, governance, authoring rules, token cost of progressive disclosure.
- The open-source claude-api skill (caching audit, batch at 50 percent cost, migration, preserved thinking, Managed Agents).
- Evidence status: every claim below came from a single reader of the docs (status reader-only, none independently re-verified, none disputed). Treat values as documented, and re-check against the source page before hard-coding.

## Recognize the opportunity
- Code uses `tool_choice` `{"type":"tool",...}` or `{"type":"any"}` for JSON output, or got a 400 after moving to a 5.x model -> Rules: tool_choice.
- Output tokens or latency jumped after a model upgrade with no `thinking` param set; classification/extraction on a 5.x model is slow -> Gotchas: thinking default.
- Code has `budget_tokens`, `type: "enabled"`, or a last message with role assistant, pointed at a newer model -> Rules: thinking, prefill.
- Subagents, batch jobs or tests that do simple labelling all run on Opus or Fable -> Model selection.
- Growing history resent on every call in a long loop -> Message threads.
- Repeated large static prefix with no `cache_control`, or bulk offline jobs run synchronously -> claude-api skill (caching, batch).
- Skills attached with `version: latest`, varying `container.skills` lists, or low cache reads -> Skills: versioning and cache.
- Huge system prompt of pasted reference docs or inline helper code -> Skills: progressive disclosure.
- Files from a Skill vanish between turns, or loop restarts on `pause_turn` -> Skills: containers.
- Skill never triggers, or a SKILL.md is a long wall of text -> Skills authoring.
- Multitenant product on the Skills API, or Skills under ZDR/HIPAA -> Skills: scope and compliance.
- Streamed-call cost accounting looks inflated -> Gotchas: streaming usage.
- Code creates a new Managed Agent on every run -> Managed Agents.

## Model selection and price tier
| Model | ID | Use |
|---|---|---|
| Fable 5.2 | `claude-fable-5-2` | Hardest long-running agentic and research tasks; 2x Opus 5.5 pricing |
| Opus 5.5 | `claude-opus-5-5` | Recommended default, including agentic coding |
| Sonnet 5.5 | `claude-sonnet-5-5` | Smart mid tier |
| Haiku 5.5 | `claude-haiku-5-5` | Fastest, lowest cost, high-volume latency-sensitive work: classification, extraction, routing |

Previous IDs listed: `claude-opus-5`, `claude-sonnet-5`, `claude-haiku-4-5-20251001`.
- Move to Fable only if evals on Opus 5.5 at higher effort still fall short.
- Route simple subagent, eval and test workloads to Haiku 5.5; keep Opus/Fable for hard reasoning.
- Test Skills on Haiku, Sonnet and Opus: what works on Opus may need more detail for Haiku.

## Per-model parameter rules
| Rule | Applies to | Result / fix |
|---|---|---|
| Forced `tool_choice` (`any` or `tool`) | `claude-fable-5-2`, `claude-mythos-5-2`, `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-fable-5-1`, `claude-mythos-5-1` | 400. Keep `tool_choice` `auto` and set `"strict": true` on the tool definition |
| `thinking: {"type":"disabled"}` | `claude-sonnet-5-5` | 400. Use `thinking: {"type":"between_tools"}` to turn off up-front thinking |
| Thinking default | Claude 5 and later | On by default when `thinking` is omitted. Always on for Fable 5.2, Opus 5.5, Mythos 5.2. Haiku 5.5 is adaptive only, on by default |
| Manual thinking (`type: "enabled"` + `budget_tokens`) | Claude 4.7 and later | 400. Use `thinking: {"type":"adaptive"}` and the `effort` parameter. Manual budgets work only on Claude 4 through 4.6 |
| Assistant-message prefill | Claude 4.6 and later, incl. Mythos Preview | Unsupported; requests must end with a user message. Replace with structured outputs |
| `temperature`, `top_p`, `top_k` | Opus 4.8 and 4.7 | Migration skill removes them |

Thinking mode support: Opus 4.5, Sonnet 4.5, Haiku 4.5 are legacy manual only; Opus 4.6 and Sonnet 4.6 support both manual and adaptive.
Adaptive example: `thinking={"type":"adaptive","display":"summarized"}`; steer depth with `effort`.

## Gotchas that cause silent waste or failure
- **Thinking tokens are spend.** Omitting `thinking` on a 5.x model still produces thinking output tokens. On cheap high-volume calls (classification, extraction) control depth with `effort`.
- **Pass thinking blocks back during tool use.** Include the thinking block and the tool_use block in the last assistant message, or the turn breaks. A forced tool call skips thinking. Manual thinking supports only `tool_choice` `auto` or `none`. Adaptive interleaves automatically with no beta header; manual on older models needs `interleaved-thinking-2025-05-14`. With interleaved thinking, `budget_tokens` can exceed `max_tokens`.
- **Streaming usage is cumulative.** The `usage` counts in `message_delta` are cumulative, not per-event; do not sum them. Tool-use input arrives as `input_json_delta` partial JSON strings; concatenate before parsing. Event order: `message_start`, `content_block_start`/`delta`/`stop`, `message_delta`, `message_stop`. Delta types: `text_delta`, `input_json_delta`, `thinking_delta`.
- **Stop reasons** (`tool_use`, `max_tokens`, `pause_turn`, `end_turn`): on `max_tokens` during tool use, retry with higher `max_tokens`; on `pause_turn` from server tools (web search) pass the paused response back as-is to continue; return tool failures as `{"type":"tool_result","tool_use_id":...,"is_error":true}`.
- **Tool definitions.** Detailed descriptions are the most important factor in tool performance: what it does, when to use or not use it, each parameter, caveats. Use `input_examples` (beta) for nested or format-sensitive inputs. Name regex `^[a-zA-Z0-9_-]{1,128}$`. Claude may call tools in parallel by default; set `disable_parallel_tool_use=true` to prevent it.
- **Message threads (beta).** Later requests send only new messages instead of full history. A thread expires 5 minutes after its last request and is deleted no more than 1 hour after last use, so it does not suit slow or resumable flows. Without threads the Messages API is stateless.

## Skills API: limits and numbers
| Limit | Value |
|---|---|
| Skills per request | 20 |
| Total upload | 30 MB, uncompressed |
| Skill name | max 64 chars; lowercase letters, numbers, hyphens; no `anthropic` or `claude`; no XML tags |
| Skill description | max 1,024 chars, non-empty, no XML tags |
| `display_name` | up to 255 chars |
| Skill requires | code execution tool `{"type":"code_execution_20250825","name":"code_execution"}` |
| Workspaces per organization | 100 default |
| Versions list | newest first, limit 1-1000, default 20 |

Progressive-disclosure token costs: level 1 (name + description at startup) ~100 tokens per Skill; level 2 (SKILL.md body on trigger) under 5k tokens; level 3 (bundled files, scripts) none until accessed, and for scripts only the output enters context. Move bulky reference material and deterministic logic into files and scripts.

Sandbox on the API: no network access, no runtime package install (pre-installed packages only). Claude Code has full network access; claude.ai varies by admin and user settings.

## Skills: versioning, cache, containers, scope
- **Pin versions in production.** With `version` omitted or `latest`, every request uses the newest version, so any workspace member uploading a version changes production at once. Pin `skver_...` (quote the ID) for custom Skills; Anthropic Skills use date versions such as `20251013` or `latest`. Use `latest` only in development.
- **Skills affect the prompt cache.** Skills render into the system prompt in a fixed order. Changing the `container.skills` list or its order changes the prefix and misses the cache (`[xlsx]` vs `[xlsx, pptx]` = miss); an identical list hits. With `latest`, publishing a new version can invalidate the cached prefix if the description changes. Keep the list and order identical across requests.
- **New version is a full snapshot, not a delta.** Omitted files are dropped; the SKILL.md name must match. Without the beta header, deleting a Skill deletes all its versions, and deleting the only version returns 400.
- **Reuse the container.** Pass the response's container id back with the Skills: `container={"id": response.container.id, "skills": [...]}`. On `pause_turn`, append assistant content and resend with the container id, or a new container is created and earlier files are lost. Loop while `stop_reason == "pause_turn"` with a retry cap (example `max_retries = 10`).
- **Download generated files.** xlsx/pptx/docx/pdf Skills return `file_id` values in `bash_code_execution_tool_result` blocks. Use the Files API (`files.retrieve_metadata`, `files.download`; CLI `ant files retrieve-metadata --file-id`). Upload inputs via the Files API and a container upload block.
- **Workspace scope.** Custom Skills are visible to the whole workspace, not an end user or session; any API key in it can read, use and delete them. For multitenant platforms use one workspace per tenant. The Default Workspace is usable by every service account and API-enabled user.
- **No sync across surfaces.** Skills uploaded to claude.ai, the API and Claude Code are separate; keep source in Git. Skills are not ZDR or HIPAA eligible. No usage analytics via the Skills API; log which Skills each request includes.
- **Scanning gap.** Content scanning covers only claude.ai and Cowork for Enterprise orgs, not `/v1/skills` or Console uploads, pre-existing Skills, or orgs with CMEK, ZDR or HIPAA readiness. Review every Skill for `*.py`/`*.sh`/`*.js` scripts, `curl`/`requests`/`fetch` calls, hardcoded credentials, and `ServerName:tool_name` MCP references.
- **Do not attach unused Skills.** Each Skill's metadata competes for attention; measure recall with evals as you add Skills, consolidate or route by task type near the 20 cap, use role-based bundles.

## Skills authoring rules
- Description is the only thing used to pick a Skill from potentially 100+. State what it does and when to use it ("Use when ..."), third person ("Processes Excel files..." not "I can help"), specific. Vague descriptions never fire.
- Keep the SKILL.md body under 500 lines; split the rest into files.
- Link reference files directly from SKILL.md, one level deep. Nested chains (SKILL.md -> advanced.md -> details.md) get partially read with `head -100`.
- Add a table of contents to reference files over 100 lines.
- Build evals before extensive docs: run Claude without the Skill, record gaps, write at least 3 scenarios (enterprise guidance: 3-5 queries including should-not-trigger), baseline, then write minimal instructions. No built-in eval runner exists.

## claude-api skill (bundled with Claude Code)
- Install: `npx skills add https://github.com/anthropics/skills --skill claude-api`. Auto-activates when code imports `anthropic` or `@anthropic-ai/sdk`.
- Covers prompt caching (prefix-stability design, breakpoint placement, silent-invalidator audit) and offline batch processing at 50 percent cost. Run `/claude-api` to audit a codebase for missed caching and batch opportunities.
- Migration: `/claude-api migrate <scope> to the latest Claude Opus model`. Does model ID swaps, removes `temperature`/`top_p`/`top_k` for Opus 4.8 and 4.7, converts `budget_tokens` to adaptive, replaces prefill with structured outputs, removes obsolete beta headers (`effort-2025-11-24`, `fine-grained-tool-streaming-2025-05-14`, `interleaved-thinking-2025-05-14`), sets effort. Scope it explicitly. Fallback setup covers Fable 5.2, 5.1, 5, Opus 5.5, Opus 5, Sonnet 5.5.
- Preserved thinking: a `thinking` block stays valid only while `system`, `tools` and earlier messages are unchanged. `/claude-api preserved-thinking-migration` finds edits that break it (steps: Scope, Find, Measure, Fix, Report; replay uses `"drop_block"`). It sends real billed requests (a few output tokens each, `tool_choice` none) and asks approval first.
- Managed Agents: needs beta header `managed-agents-2026-04-01` (SDK sets it on `client.beta.agents`, environments, sessions, vaults). `model`, `system` and `tools` live on the agent, never the session. Create each agent once, reference by ID per session (Agent once, Session every run). `managed-agents-onboard` scaffolds it.

## Recipes
Forced structured output on 5.x models:
```json
{"tool_choice": {"type": "auto"}, "tools": [{"name": "extract", "description": "...", "input_schema": {}, "strict": true}]}
```
Turn off up-front thinking on Sonnet 5.5:
```json
{"model": "claude-sonnet-5-5", "thinking": {"type": "between_tools"}}
```
Adaptive thinking replacing a manual budget:
```python
thinking={"type": "adaptive", "display": "summarized"}  # plus effort parameter
```
Skills with container reuse and pause_turn loop:
```python
container = {"id": response.container.id, "skills": [{"type": "custom", "skill_id": "...", "version": "skver_..."}]}
# while response.stop_reason == "pause_turn" (cap retries, e.g. 10):
#   append assistant content, resend with the same container id
```
Download Skill output: `client.files.download(file_id=...)` using the `file_id` from `bash_code_execution_tool_result`.
Version upload: `skills.versions.create(skill_id, files=files_from_dir(...))` (full file set); `GET /v1/skills/{skill_id}/versions/latest`.

## Disputed or unverified
None disputed or unverified. All claims are single-reader (reader-only). Re-check before relying on exact values: the 6-model forced-tool list and Sonnet 5.5 `between_tools` (claude_api_primer), and the 20-Skill / 30 MB / 100-workspace limits (skills-guide), since model-specific rules change by release.

## Sources
- https://platform.claude.com/docs/en/claude_api_primer
- https://platform.claude.com/docs/en/intro
- https://platform.claude.com/docs/en/build-with-claude/skills-guide
- https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview
- https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- https://platform.claude.com/docs/en/agents-and-tools/agent-skills/enterprise
- https://platform.claude.com/docs/en/agents-and-tools/agent-skills/claude-api-skill
