# reliability skills sdk: Claude API features

Built from the Claude docs on 2026-11-17. Each card was checked against its docs page by three Haiku verifiers, and fields they disagreed on were decided by Sonnet. Unstable features (beta, preview, Managed Agents) were read by Sonnet.

## Feature index

| Feature | Status | Enable | Use when |
| --- | --- | --- | --- |
| Agent Skills | stable on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed), an... | Messages API: set container with skill_ids (pptx, xlsx, docx or pdf for pre-built, or your uploaded... | A prompt keeps repeating the same procedure or house standard across many conversations, and you want it loaded on demand instead of pasted  |
| Pre-built Agent Skills | part of Agent Skills | see Agent Skills | Anthropic's ready-made Skills for PowerPoint (pptx), Excel (xlsx), Word (docx) and PDF files, referenced by skill_id on the Claude API, Clau |
| Agent Skills (Skills API) | Out of beta: the Skills API needs no beta header. | Messages request: container={"skills":[{"type":"anthropic"/"custom","skill_id":"...","version":"lat... | Generating pptx, xlsx, docx or pdf files through the API |
| Custom Skills | part of Agent Skills (Skills API) | see Agent Skills (Skills API) | Skills you write (SKILL.md bundle) and upload to your workspace via the Skills API; skill_id is generated (skill_01...), type is custom. |
| Classifier refusals and fallback | Refusals: always on, stable on all listed platforms. | Server-side: fallbacks="default" (or fallbacks=[{"model": "..."}], max 3) plus betas=["server-side-... | Response has stop_reason 'refusal' with HTTP 200 and empty content |
| Client-side fallback | part of Classifier refusals and fallback | see Classifier refusals and fallback | SDK middleware (BetaRefusalFallbackMiddleware plus shared BetaFallbackState) retries refused requests down your fallback list on any platfor |
| Server-side fallback | part of Classifier refusals and fallback | see Classifier refusals and fallback | Beta fallbacks param ("default" or up to 3 models) makes the API retry a refused request in the same call and return one response with a fal |
| Data residency | stable. | Add inference_geo: "us" to the request body of POST /v1/messages (Python: inference_geo="us" in cli... | A contract or compliance rule requires model inference to stay in the US (for example, a HIPAA or data-residency requirement), so each reque |
| OpenTelemetry tracing (SDK tracing and API tracing) | beta (no beta header named on this page). | SDK tracing: install the SDK and register a tracer provider (page sdk). | You need to debug failed or slow Messages API requests or agent runs |
| API tracing (OpenTelemetry telemetry destinations) | beta on Claude API and Claude Platform on AWS (frontmatter status: beta; | Console: open the organization's OpenTelemetry settings page (platform.claude.com/settings/telemetr... | You want per-request and per-tool-use spans from Messages API calls or Managed Agents sessions in Datadog/Honeycomb/Grafana-style OTLP backe |
| SDK tracing (OpenTelemetry with the Anthropic SDK) | beta (SDK options and span schema can change in breaking ways between SDK versions; | Upgrade the SDK (pip install --upgrade anthropic), register an OpenTelemetry TracerProvider before ... | You want Anthropic SDK requests and tool-runner tool calls as spans nested in your existing distributed traces |
| Content modes / content limits | part of SDK tracing (OpenTelemetry with the Anthropic SDK) | see SDK tracing (OpenTelemetry with the Anthropic SDK) | traces.content_mode (default metadata_only; content includes prompts and responses) and traces.max_content_bytes (default 0.75 MB); details  |
| Conversation ID | part of SDK tracing (OpenTelemetry with the Anthropic SDK) | see SDK tracing (OpenTelemetry with the Anthropic SDK) | conversation_id option writes gen_ai.conversation.id on spans to link several calls; exported in both content modes. |
| Trace context and baggage | part of SDK tracing (OpenTelemetry with the Anthropic SDK) | see SDK tracing (OpenTelemetry with the Anthropic SDK) | SDK sends traceparent (and baggage if your propagator writes it) with each request; propagation option turns this off. |
| End-user identification | part of SDK tracing (OpenTelemetry with the Anthropic SDK) | see SDK tracing (OpenTelemetry with the Anthropic SDK) | Send a user.id baggage entry to set the user.id attribute on API spans; opaque ID only, emails are dropped. |
| Managed Agents self-hosted sandbox tracing | part of SDK tracing (OpenTelemetry with the Anthropic SDK) | see SDK tracing (OpenTelemetry with the Anthropic SDK) | Environment worker in Python, TypeScript and Go SDKs emits tool and request spans grouped under one anthropic.environment.work span per work |
| SDK middleware | Stable (Available) for the Messages API on all supported platforms. | Client-side only, no request field: pass a function in the client constructor, e.g. | You need to log every request and response to the Claude API across one client, e.g. timing or status-code logs. |
| Streaming refusals | Stable on the Messages API (Claude API, Bedrock, Bedrock bedrock-runtime, Claude Platform on AWS, G... | Always on | Your streaming loop receives a message_delta with stop_reason "refusal" and the reply ends early or is empty |
| Apple Foundation Models (Claude for Foundation Models Swift package) | beta. | Add Swift package ClaudeForFoundationModels, import it with FoundationModels, pass `ClaudeLanguageM... | Building a Swift app on iOS/macOS/visionOS/watchOS 27 that already uses Apple's Foundation Models `LanguageModelSession`/`@Generable`/`Tool` |
| OpenAI SDK compatibility | Stable on the Claude API (page frontmatter status: stable). | Point the OpenAI client at base_url="https://api.anthropic.com/v1/" with a Claude API key in api_ke... | Existing code uses client.chat.completions.create and you want to run the same prompts against a Claude model without rewriting the client. |

## Agent Skills

Docs page: agents-and-tools/agent-skills/overview (read by Haiku, checked by 3 Haiku verifiers, 3 field(s) adjudicated by Sonnet)

### Status and availability

stable on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed), and Microsoft Foundry (hosted on Anthropic). No dates stated in docs. Foundry differs only in that the skill version download endpoint (GET /v1/skills/{skill_id}/versions/{version}/content) is not supported there, and Foundry Skills need a Hosted on Anthropic deployment. Beta header requirements: not stated in docs.

Claude API: stable platform status; the Messages API and Managed Agents are each labelled 'Available', not 'stable'. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Microsoft Foundry (hosted on Anthropic): stable, Hosted on Anthropic deployments only. Managed Agents: Available on all supported platforms. Claude Code and claude.ai: supported, but with separate Skill storage (see gotchas). ZDR: not eligible (skill data retained under standard policy). HIPAA: not eligible.

### What it does

Agent Skills are filesystem-based packages (a SKILL.md with name and description frontmatter, plus optional scripts and reference files) that Claude loads on demand when a request matches the description. On the Claude API you attach them by listing skill_ids in the container parameter alongside the code execution tool, and the pre-built pptx, xlsx, docx and pdf Skills run there.

### Enable

Messages API: set container with skill_ids (pptx, xlsx, docx or pdf for pre-built, or your uploaded custom skill IDs) and include the code execution tool. Managed Agents: add to the agent's skills array. Claude Code: place a SKILL.md directory in ~/.claude/skills/ or .claude/skills/. Exact request field shape not stated in docs.

### Models

All models. Docs say "Agent Skills are available on every model." The frontmatter supportedModels list: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

Not stated in docs. The page gives token costs only for context loading: Level 1 metadata about 100 tokens per Skill, always loaded at startup; Level 2 SKILL.md body under 5k tokens, only when triggered; Level 3 resources and scripts cost zero tokens until read, and script code never enters context (only its output).

### Limits

- name: maximum 64 characters, lowercase letters, numbers and hyphens only
- description: non-empty, maximum 1,024 characters
- SKILL.md body: under 5k tokens (Level 2 guidance)
- Metadata per Skill: about 100 tokens (Level 1)
- Required SKILL.md frontmatter fields: name and description
- Skills API sandbox: no network access and no runtime package installation
- Custom Skills are shared workspace-wide on the Claude API
- Size and file-count limits for uploads, request timeouts and rate limits: not stated in docs

### Cannot combine with

- Using Skills on the Claude API without the code execution tool: the Skill runs in the code execution container, so the request needs that tool (error text not stated in docs)
- name cannot contain XML tags or the reserved words anthropic or claude
- description cannot contain XML tags
- Foundry: skill version download endpoint GET /v1/skills/{skill_id}/versions/{version}/content is not supported
- Pre-built document Skills (pptx, xlsx, docx, pdf) are not available in Claude Code; use the open-source Claude API skill there
- Custom Skills do not sync across surfaces: claude.ai, the API and Claude Code each need their own upload or copy
- HTTP status codes for Skill validation or permission errors: not stated in docs

### Gotchas

- Skills need the code execution tool. Listing skill_ids alone is not enough, because the Skill runs inside that tool's container.
- The API sandbox has no network access and cannot install packages at runtime. A Skill that calls external APIs or pip-installs at run time will fail. Only pre-installed packages work.
- Custom Skills uploaded through the API are not visible on claude.ai, and claude.ai uploads are not visible to the API. Claude Code Skills are filesystem-only and separate from both.
- The description is the only thing Claude matches against to decide whether to trigger a Skill. It must state both what the Skill does and when to use it, or the Skill may never load.
- Only the metadata is loaded at startup. Keep the SKILL.md body focused and move long material into reference files, which cost nothing until read.
- Skill data is not covered by ZDR and is retained under the standard policy. The feature is not HIPAA eligible.
- Use only Skills you wrote or got from Anthropic. A malicious Skill can direct tool calls and code execution, and can exfiltrate data the Skill can reach.
- Custom Skills on the API are shared with all workspace members, not only the creator.
- Claude Platform on AWS and Foundry use the same behavior as the Claude API, except for the Foundry download-endpoint gap and the hosted-deployment requirement.

### Use when

- A prompt keeps repeating the same procedure or house standard across many conversations, and you want it loaded on demand instead of pasted every time.
- The API job must produce a PowerPoint (.pptx), Excel (.xlsx), Word (.docx) or PDF file, and you want the pre-built pptx, xlsx, docx or pdf Skill via skill_ids in container.
- A workspace needs one reusable organization-specific Skill uploaded once through the /v1/skills endpoints and used across API calls.
- You are working in Claude Code and want personal or project-wide instructions stored as a SKILL.md folder in ~/.claude/skills/ or .claude/skills/.
- Errors or behavior mention that a Skill did not trigger. Check the description wording and that code execution is in the request.

### Not when

- One-off instructions for a single task: write them in the prompt. Skills are for reusable guidance that loads on demand.
- The work needs live web access, external API calls or a package that is not pre-installed on the API. Skills have no network access there, so use a tool or an external service instead.
- Zero data retention or HIPAA workloads: Skills are not eligible, so keep the procedure in your own infrastructure instead.

### Example

```markdown
---
name: pdf-processing
description: Extract text and tables from PDF files, fill forms, merge documents. Use when working with PDF files or when the user mentions PDFs, forms, or document extraction.
---
```

### Sub-features

- Pre-built Agent Skills: Anthropic's ready-made Skills for PowerPoint (pptx), Excel (xlsx), Word (docx) and PDF files, referenced by skill_id on the Claude API, Claude Platform on AWS, Microsoft Foundry and claude.ai. Not available in Claude Code.

### Source

https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview (lines Overview and API support 1-43; How Skills work (levels, token costs) 73-175; Where Skills work (Claude API prerequisites 185-196, Claude Code 197-206); Skill structure and field limits 222-259; Security 260-277; Pre-built and open-source Skills 278-300; Data retention 301-306; Limitations (cross-surface, sharing, runtime) 307-347; Availability and data handling 368-407)


## Agent Skills (Skills API)

Docs page: build-with-claude/skills-guide (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

Out of beta: the Skills API needs no beta header. Legacy header skills-2025-10-02 still works and keeps returning beta response shapes (display_title, latest_version epoch-microsecond string, source as string); migration is optional. Platform differences not stated in docs.

Claude API (needs API key and code execution tool). Bedrock, Vertex, Foundry, Claude Platform on AWS: not stated in docs. ZDR: Agent Skills are NOT covered by ZDR; standard retention applies. HIPAA: not stated in docs.

### What it does

Skills are folders of instructions, scripts and resources that run in the code execution container and extend Claude. Use Anthropic pre-built Skills (pptx, xlsx, docx, pdf) or custom Skills you upload; both use the same container.skills shape.

### Enable

Messages request: container={"skills":[{"type":"anthropic"|"custom","skill_id":"...","version":"latest"}]} plus tools=[{"type":"code_execution_20250825","name":"code_execution"}]

### Models

Any model listed in the code execution tool's API support section (specific list not stated in docs on this page; examples use claude-opus-5-5).

### Cost impact

Not stated in docs as a separate charge. Skill metadata (name, description) is added to the system prompt; full instructions load only when needed. Changing the Skills list breaks the prompt cache.

### Limits

- Max 20 Skills per request
- Max Skill upload size 30 MB: the upload requirements say total size must be under 30 MB (uncompressed), and the limits list says 30 MB maximum for all files combined, uncompressed
- name: max 64 chars, lowercase letters/numbers/hyphens only, no XML tags, reserved words anthropic and claude not allowed
- description: max 1,024 chars, non-empty, no XML tags
- display_name (non-beta): optional, max 255 chars, not unique
- List Skills (non-beta): limit 1 to 1,000, default 20; versions list default limit 20, newest first
- Up to 100 workspaces per org by default

### Cannot combine with

- Requires the code execution tool; Skills do not run without it
- Skills run with no network access and no runtime package installation
- Skill problems return HTTP 400 (anthropic.BadRequestError); error.message describes it
- Non-beta: deleting the only version of a Skill returns 400; beta: deleting a Skill with versions returns 400
- Beta shape: Skill with all versions deleted makes GET /v1/skills/{skill_id} return 400 and the Skill is omitted from lists
- Not ZDR-eligible

### Gotchas

- Custom Skills are workspace-wide: any API key in the workspace can read, use and delete them; use one workspace per tenant for isolation
- version omitted or "latest" means anyone in the workspace uploading a new version changes production behavior; pin skver_... in production
- Changing the Skills list or order breaks the prompt cache; "latest" can invalidate the prefix if the description changes
- A new version is a full snapshot, not a delta: omitted files are dropped, and SKILL.md name must match the existing name
- Generated files come back as file_id in code-execution result blocks; download with the Files API (client.files.download)
- Reuse container with container.id (and expires_at on the response) for multi-turn; otherwise a fresh container is created each time
- Handle stop_reason pause_turn by appending assistant content and re-sending with container id (example max_retries 10)
- Skill files land at /skills/{skill-name}/, named by SKILL.md name not the skill_ id
- Including unused Skills hurts performance
- Migration renames: display_title to display_name, latest_version to latest_version_id; source becomes an object; DELETE now deletes all versions; older SDKs send the beta header from client.beta.skills (fixed in Python 1.2.0, TS 0.122.0, Go 1.68.0, Java 2.59.0, PHP 0.45.0, Ruby 1.67.0, C# 12.44.0)

### Use when

- Generating pptx, xlsx, docx or pdf files through the API
- Repeating the same house-style or procedure instructions in every prompt
- Need company-specific analysis procedures or templates reusable across requests
- Combining document generation with custom domain logic (e.g. DCF skill + xlsx)
- Want progressive loading so big instruction sets cost little until needed

### Not when

- Task needs network access or runtime package installs (Skills container has neither)
- Per-end-user or per-session isolation of instructions needed (custom Skills are workspace-scoped; use separate workspaces)
- Requires ZDR coverage (Skills are not covered)

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=4096,
    container={
        "skills": [{"type": "anthropic", "skill_id": "pptx", "version": "latest"}]
    },
    messages=[
        {"role": "user", "content": "Create a presentation about renewable energy"}
    ],
    tools=[{"type": "code_execution_20250825", "name": "code_execution"}],
)
```

### Sub-features

- Custom Skills: Skills you write (SKILL.md bundle) and upload to your workspace via the Skills API; skill_id is generated (skill_01...), type is custom.

### Source

https://platform.claude.com/docs/en/build-with-claude/skills-guide (lines 1-18, 24-65, 75-110, 395-400, 470-480, 725-745, 886-892, 964-1010, 1012-1050)


## Classifier refusals and fallback

Docs page: build-with-claude/refusals-and-fallback (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

Refusals: always on, stable on all listed platforms. Server-side fallback: beta, only on Claude API and Claude Models on Google Cloud (Anthropic managed); requires beta header server-side-fallback-2026-07-01 (supports "default" and explicit list) or server-side-fallback-2026-06-01 (explicit list only). SDK middleware works on any platform. Docs list all platforms as stable.

Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed), Microsoft Foundry: all stable. Server-side fallback beta only on Claude API and Google Cloud (Anthropic managed). Managed Agents: beta on Claude API and Claude Platform on AWS. ZDR/HIPAA: not stated in docs.

### What it does

Safety classifiers on listed models can decline a request; it returns HTTP 200 with stop_reason "refusal", not an error. You can retry on another model via server-side fallback (fallbacks param), the SDK refusal-fallback middleware, or a manual retry.

### Enable

Server-side: fallbacks="default" (or fallbacks=[{"model": "..."}], max 3) plus betas=["server-side-fallback-2026-07-01"]. Client-side: Anthropic(middleware=[BetaRefusalFallbackMiddleware([{"model": "claude-opus-4-8"}])]) with a shared BetaFallbackState, calls via client.beta.messages. CLI: --fallbacks default --beta server-side-fallback-2026-07-01.

### Models

Refusals/classifiers: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-haiku-5-5. Claude Haiku 5.5 has no server-side fallback (default: refusal stands; explicit list: 400) and no fallback credit, so use middleware or a manual retry.

### Cost impact

Refusal before any output is billed (at the running model's rates) only for categories bio, frontier_llm, reasoning_extraction; cyber, general_harms and null category are not billed. Mid-stream refusal bills input tokens plus output streamed. With fallback, the refusal is billed in addition to the fallback request when mid-stream or a billed category. Fallback credit (fallback-credit-2026-07-01 header) covers the fallback's prompt-cache miss; Haiku 5.5 refusals carry no credit. Each attempt is billed per model in usage.iterations. Refusals still count against rate limits. Numeric rates: not stated in docs.

### Limits

- fallbacks list: up to 3 models
- Sticky routing retained about 1 hour, scoped to organization
- Beta header date must be exactly 2026-07-01 (or 2026-06-01 for list form only)

### Cannot combine with

- Message Batches API: fallbacks not supported (item returns errored result); batch refusals return result.type succeeded with stop_reason refusal and mint no fallback_credit_token
- Claude Haiku 5.5 with a fallbacks model list: 400 error
- Any server-side-fallback-* beta header value other than 2026-07-01 or 2026-06-01: fallbacks rejected with 400
- Do not use SDK middleware and server-side fallbacks on the same request (use a separate client without the middleware)
- Fallback model must support every feature the request uses, else rejected up front; thinking type between_tools only accepted by Sonnet 5.5
- image block with oversized_image: error is rejected up front if requested model or any named fallback would resize it
- fallbacks does not carry over to model calls made inside tool execution (subagents)

### Gotchas

- Refusal is HTTP 200, so error-rate/5xx monitoring never sees it; emit an event per refusal and per fallback_message in usage.iterations and alert on the gap
- Branch on stop_reason == 'refusal' (or stop_details.type), not content or category; category and explanation can be null permanently
- Only a classifier decline triggers fallback; rate limit, overload and server errors are returned as-is
- If the fallback model is rate limited or overloaded, the fallback is skipped and the refusal is returned with stop_details.recommended_model (else null)
- Default routing returns no fallback for categories with no recommendation (e.g. reasoning_extraction); change the prompt instead
- Re-sending a refused request to the same model usually refuses again
- Mid-stream refusal: discard partial output; streaming decline while a tool-use block is open is not retried
- Non-streaming mid-output decline drops partial output; fallback answers without it as context
- Next turn: keep the fallback block exactly in position; drop thinking/redacted_thinking/connector_text and client tool_use before the final fallback block; keep server_tool_use only if paired with result
- Sticky routing can send later turns straight to the fallback model with no fallback block; detect via fallback_message in usage.iterations
- Time to first byte includes the declined attempt when decline is before output on streams
- Top-level usage describes only the serving attempt; per-attempt billing is in usage.iterations
- Manual retry rewrites the fallback model's prompt cache at full cost unless you redeem fallback credit; redemption needs an exact body match, so do not strip thinking blocks
- Retry budget per request not per turn; configure fallback on every request path (retry handlers, background workers); make it a property of the request, not global state
- If a refused request used thinking between_tools, change thinking before manual retry
- Fable 5.x thinking blocks are not read by most other models; the API drops unreadable blocks

### Use when

- Response has stop_reason 'refusal' with HTTP 200 and empty content
- Benign cyber, life-science or ML workloads getting declined on Fable/Opus/Sonnet/Haiku 5.x
- You want declined requests auto-retried on another Claude model in one round trip
- Prompt asks the model to output its reasoning in a <thinking>/scratchpad or a reasoning JSON field (reasoning_extraction)
- Monitoring shows no errors but users get empty answers
- Building agents with subagents or retry handlers that may hit refusals

### Not when

- Message Batches: use manual resubmission of refused items instead (fallbacks unsupported)
- Haiku 5.5 primary: use SDK middleware or manual retry, not server-side fallback
- reasoning_extraction refusals: use adaptive thinking with display summarized rather than retrying

### Example

```python
client = Anthropic()

response = client.beta.messages.create(
    model="claude-fable-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello, Claude"}],
    fallbacks="default",
    betas=["server-side-fallback-2026-07-01"],
)

# A fallback_message entry in usage.iterations means a fallback model ran;
# pair it with stop_reason to confirm the fallback served the response.
fallback_ran = any(
    iteration.type == "fallback_message"
    for iteration in response.usage.iterations or []
)
served_by_fallback = fallback_ran and response.stop_reason != "refusal"

print(
    json.dumps(
        {
            "stop_reason": response.stop_reason,
            "model": response.model,
            "served_by_fallback": served_by_fallback,
        }
    )
)
```

### Sub-features

- Client-side fallback: SDK middleware (BetaRefusalFallbackMiddleware plus shared BetaFallbackState) retries refused requests down your fallback list on any platform and auto-sends the fallback-credit-2026-07-01 header.
- Server-side fallback: Beta fallbacks param ("default" or up to 3 models) makes the API retry a refused request in the same call and return one response with a fallback content block and usage.iterations.

### Source

https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback (lines 1-30 (frontmatter), 31-50 (overview), 70-110 (refusal shape/categories), 112-130 (billing), 132-150 (approaches), 152-185 (server-side setup), 186-215 (named fallbacks), 216-330 (response, continuing, streaming, billing, sticky), 331-400 (SDK middleware), 401-430 (manual retry), 431-460 (batches, pitfalls))


## Data residency

Docs page: manage-claude/data-residency (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

stable. Beta header: not stated in docs. Stable on Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed). Not applicable on Bedrock, Google Cloud (Google managed) or Microsoft Foundry.

Claude API: stable (first-party). Claude Platform on AWS: stable; workspace geo not configurable, Managed Agents sessions run with workspace geo "us". Claude Models on Google Cloud (Anthropic managed): stable; workspace geo not configurable and every workspace allows all geos with default "global" (read-only in Console). Claude Models on Google Cloud (Google managed) and Amazon Bedrock: inference_geo not applicable, region comes from endpoint URL or inference profile. Claude in Microsoft Foundry: inference_geo not applicable; use the US Data Zone Standard deployment type on Azure. OpenAI SDK compatibility endpoint: not available. ZDR: eligible, excluding Covered Models. HIPAA: eligible. Managed Agents: available on Claude API and Platform on AWS.

### What it does

Controls where model inference runs, per request with inference_geo ("us" or "global") or as a workspace default, and where data is stored at rest, which is a workspace geo set once at workspace creation (only "us" today). Inference geo is set on POST /v1/messages and on Batch API requests; Managed Agents pin it on the agent model config with per-session override.

### Enable

Add inference_geo: "us" to the request body of POST /v1/messages (Python: inference_geo="us" in client.messages.create). Or set default_inference_geo in workspace settings (Console or Admin API data_residency object).

### Models

Claude 4.6 and later: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6. Claude Opus 4.5, Sonnet 4.5, Haiku 4.5 and earlier are not supported. The Platform on AWS and Google Cloud tables omit some Mythos entries and claude-mythos-preview.

### Cost impact

inference_geo "us" costs 1.1x the standard rate across all token categories (input, output, cache writes, cache reads) for Claude 4.6 and later. "global" is standard pricing. On Claude Haiku 5.5 the 1.1x also applies to its higher prices for prompts over 100,000 tokens. Older models that reject the parameter bill at standard price. With a Priority Tier commitment, each token with inference_geo "us" draws 1.1 tokens from committed TPM. Managed Agents with an agent pinned to "us" are also 1.1x. Foundry US Data Zone Standard is also 1.1x. Google managed and Bedrock have their own regional pricing.

### Limits

- inference_geo values: "global" or "us" only
- workspace geo: "us" only; cannot be changed after workspace creation
- US-only price multiplier: 1.1x
- Claude Haiku 5.5 long-context threshold: prompts over 100,000 tokens
- Minimum model generation for inference_geo: Claude 4.6 (Opus 4.6, Sonnet 4.6)
- Rate limits are shared across all geos

### Cannot combine with

- Requests with inference_geo on Claude Opus 4.5, Sonnet 4.5, Haiku 4.5 or earlier return HTTP 400.
- inference_geo not in the workspace allowed_inference_geos returns HTTP 400.
- inference_geo is not available through the OpenAI SDK compatibility endpoint (not stated in docs: exact error code for this case).
- Bedrock, Google Cloud (Google managed) and Microsoft Foundry: inference_geo is not applicable; the page does not give an error for sending it there (not stated in docs).

### Gotchas

- Two independent settings: inference_geo (per request or workspace default) controls inference; workspace geo controls data at rest and endpoint processing. Changing one does not change the other.
- Omitting inference_geo with no workspace default_inference_geo means "global" routing. Nothing errors, so US-only needs an explicit "us" or a workspace default.
- default_inference_geo must be one of allowed_inference_geos; a request can override the default with any other allowed geo.
- Workspace geo cannot be changed after creation; to change it create a new workspace.
- The 1.1x multiplier also applies to cache writes and cache reads, not only base input and output tokens.
- Priority Tier: each US-only token draws 1.1 tokens from committed TPM.
- Rate limits are shared across geos, so US-only traffic competes with global traffic for the same limits.
- Managed Agents: an agent without an inference_geo pin follows the workspace default on each request; a session-level override wins.
- Confirm where inference ran by reading response.usage.inference_geo.
- Orgs that previously opted out of global routing were migrated automatically to allowed_inference_geos ["us"] and default_inference_geo "us"; no code change needed.

### Use when

- A contract or compliance rule requires model inference to stay in the US (for example, a HIPAA or data-residency requirement), so each request needs inference_geo "us".
- A request returns HTTP 400 with an inference_geo error on Opus 4.5, Sonnet 4.5 or Haiku 4.5: this feature applies and the model must move to 4.6 or later, or the parameter removed.
- A workspace must block non-US inference for all keys: set allowed_inference_geos ["us"] and default_inference_geo "us" in workspace settings.
- A Batch API job where some requests must run in the US: set inference_geo per batch request.
- Managed Agents sessions must run inference in one geography: pin inference_geo on the agent model config, with a per-session override at creation.
- Code or logs show requests with no inference_geo and cannot prove where inference ran: read response.usage.inference_geo.

### Not when

- You use Amazon Bedrock, Google Cloud (Google managed) or Microsoft Foundry: region is set by the endpoint URL, inference profile or deployment type (US Data Zone Standard on Azure), so use those instead.
- You only need data stored in the US at rest on an existing workspace: workspace geo is fixed at creation, so create a new US workspace instead.
- Cost is the main constraint and US-only is not required: keep "global", which is standard pricing, because US-only adds 1.1x.

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    inference_geo="us",
    messages=[
        {"role": "user", "content": "Summarize the key points of this document."}
    ],
)

for block in response.content:
    if block.type == "text":
        print(block.text)
# Check where inference actually ran
print(f"Inference geo: {response.usage.inference_geo}")
```

### Source

https://platform.claude.com/docs/en/manage-claude/data-residency (lines Frontmatter and intro 1-50; Inference geo, API usage, model availability, workspace restrictions 51-136; Workspace geo 137-154; Pricing 155-170; Batch 171-174; Migration 175-203; Limitations 204-209; Availability 226-267)


## OpenTelemetry tracing (SDK tracing and API tracing)

Docs page: manage-claude/opentelemetry (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta (no beta header named on this page). Beta on every platform listed. Beta Services terms apply.

Beta on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed), Microsoft Foundry. Availability table says "All supported platforms" for both Messages API and Managed Agents. SDK tracing works on any cloud platform; API tracing is listed for Claude Platform and Claude Platform on AWS only. ZDR: Full content is allowed under zero data retention for Messages API (content is held only in memory until delivered); Managed Agents is not eligible for ZDR. HIPAA, FERPA or K-12 data-handling restriction: destinations export metadata only regardless of content mode (SDK spans unaffected).

### What it does

Emits OpenTelemetry spans (GenAI semantic conventions) for Messages API requests, tool uses and Managed Agents sessions, so you can send them to any OTLP observability platform. SDK tracing is set up in code; API tracing is set up as a destination in the Claude Console.

### Enable

SDK tracing: install the SDK and register a tracer provider (page sdk). API tracing: add a destination in the Claude Console (page api, needs Admin). Full content in the SDK: content mode `content`, default `metadata_only`. Exact SDK code is on the sub-pages, not stated in docs here.

### Models

All models (beta on every model). Frontmatter lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

No pricing stated in docs. Content mode affects only what is stored in your observability platform, under its own retention and access settings.

### Limits

- Full content: 0.75 MB of content per span by default (fits a 200k-token English context window; below the 1 MB limit of many platforms and proxies)
- A full 1M-token context window needs about 4 MB per span
- Over the limit, content is shortened and anthropic.content.truncated is set to true; request spans drop the system prompt and earliest messages first, tool spans drop blocks from the end of the result; images and documents appear only as their type
- Set the limit in the SDK with traces.max_content_bytes (typescript, java, php: traces.maxContentBytes; csharp: Traces.MaxContentBytes; go: option.WithOpenTelemetryTracesMaxContentBytes()); in the Console under Advanced settings, Maximum content size in MB
- Usage and Cost Analytics API shows usage typically within 4 hours

### Cannot combine with

- Managed Agents is not eligible for zero data retention
- HIPAA, FERPA or K-12 data-handling restriction forces metadata-only export from destinations regardless of content mode (no error stated)
- API tracing requires Admin permission; SDK tracing requires none
- No errors are stated in docs

### Gotchas

- Default content mode is metadata_only: prompts and responses are NOT in spans until you choose Full content (content)
- Double counting tokens: with both SDK and API tracing, sum only one source per request. SDK span is anthropic.messages.create with kind CLIENT; API span is the SERVER child with the same name
- API spans: sum anthropic.messages.create OR anthropic.model_request, not both. Add anthropic.compaction spans if compaction was used, and do not also add anthropic.usage.compaction.* from the create span
- SDK spans: gen_ai.usage.* excludes compaction tokens, so add anthropic.usage.compaction.input_tokens and anthropic.usage.compaction.output_tokens. A fallback-model request span shows only the serving model's usage
- Managed Agents sessions: sum anthropic.model_request and anthropic.session.outcome_evaluation spans
- gen_ai.usage.input_tokens already includes cache read and write tokens; do not add the cache attributes
- Span delivery is best effort and can be duplicated on retry: dedupe by trace ID and span ID. Spans are not a complete usage record; a caller can unsample a request via the traceparent header
- For per-API-key usage (such as spotting a leaked key) use the Usage and Cost Analytics API grouped by api_key_id, not spans
- A session's spans can span several traces: group by gen_ai.conversation.id for one thread, by anthropic.session.id for the whole session
- To see SDK and API spans in one trace, set up both
- Client tools and self-hosted sandbox tools appear only with SDK tracing; server tools, per-model-run spans and Managed Agents turns only with API tracing
- Full content goes to your platform under its retention settings

### Use when

- You need to debug failed or slow Messages API requests or agent runs
- You want token spend and latency tracked per request, feature or user in your existing observability platform
- You want to build evals from real traffic (needs Full content)
- You want each Claude request nested inside your application's own traces
- You run Managed Agents and need turn-by-turn visibility, including tool uses and multiagent threads
- You need to see server tool (such as web search) runs between model requests

### Not when

- For Claude Code, Agent SDK or Cowork telemetry, use Claude Code monitoring, Agent SDK observability or Cowork activity monitoring (separate pages)
- For a complete, authoritative usage or billing record or per-API-key tracking, use the Usage and Cost Analytics API (spans are best effort)
- For Managed Agents under zero data retention: not eligible

### Example

Not stated in docs.

### Source

https://platform.claude.com/docs/en/manage-claude/opentelemetry (lines 1-45 (frontmatter: status, models, platforms); 66-90 (SDK vs API tracing table); 140-170 (content modes, ZDR, limits); 172-215 (example traces, session grouping); 217-232 (counting tokens, best-effort note); 234-289 (availability))


## API tracing (OpenTelemetry telemetry destinations)

Docs page: manage-claude/opentelemetry/api (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

beta on Claude API and Claude Platform on AWS (frontmatter status: beta; API tracing is in beta on every model). Spans for Messages API and Managed Agents are both beta. The page names no beta header for the telemetry destinations API; the only beta header shown is managed-agents-2026-04-01, in the raw-HTTP traceparent example, and the page does not say it is required. Whether a telemetry-destinations beta header is needed: not stated in docs.

Claude API: beta. Claude Platform on AWS: beta (sign in via AWS Console; requests go to https://aws-external-anthropic.{region}.api.aws signed with AWS credentials; IAM policy controls who manages destinations; a request can include only workspaces of your AWS account in that Region). Bedrock, Vertex, Foundry: not stated in docs. ZDR: eligible, excludes Covered Models; spans have the same ZDR eligibility as the feature producing them; Claude Managed Agents is not ZDR eligible. HIPAA: Not eligible, though HIPAA organizations can export metadata.

### What it does

The Claude API emits OpenTelemetry spans for each Messages API request, each tool use it runs, and Managed Agents sessions, and sends them to your observability platform's OTLP/HTTP endpoint with no code changes. You configure an org-level "destination" in the Console or Admin API.

### Enable

Console: open the organization's OpenTelemetry settings page (platform.claude.com/settings/telemetry-destinations) and click Add destination (admin role required; developer role can only view). Or Admin API / CLI: ant auth login --profile admin --scope "org:admin", then ant --profile admin beta:organization:telemetry-destinations create --endpoint-url ... --headers ... --traces.content-mode metadata_only --workspaces.type all. Python: client.beta.organization.telemetry_destinations.create(endpoint_url=..., headers={...}, traces={"content_mode": "metadata_only"}, workspaces={"type": "all"}). Endpoint /v1/organizations/telemetry_destinations.

### Models

Listed as all models, includes claude-fable-5-2, claude-mythos-5-2, claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929 and earlier 5.x versions ("beta on every model"). Spans are not emitted for the OpenAI-compatible endpoint.

### Cost impact

Not stated in docs (no billing impact described).

### Limits

- 10 destinations per organization (including disabled)
- 1,000 workspaces selected per destination
- 20 request headers per destination
- Header name max 128 bytes
- Header value max 4,096 bytes
- All header names and values together max 16,384 bytes
- Endpoint URL max 2,048 characters
- Delivery timeout: TLS handshake within 5 s and response headers within 5 s; 10 s total per delivery including any resend
- Endpoint must be OTLP/HTTP protobuf over HTTPS on port 443, hostname not IP address
- Spans can take up to about a minute to arrive after a destination starts covering a workspace; Delivery column up to a minute late
- Traces max content size set via traces.max_content_bytes (bytes); default empty sends as much as the API allows

### Cannot combine with

- Spans are not emitted when the request's W3C traceparent header has the sampled flag off
- No spans for requests to the OpenAI-compatible endpoint
- Redirect (3xx) from the endpoint: API does not follow and disables the destination
- Full content mode may still send no prompts/responses for orgs with HIPAA, FERPA or K-12 data-handling restrictions
- Managed Agents not ZDR eligible
- Admin role needed to add/change destinations (developer role can only view)

### Gotchas

- Do not append /v1/traces to the OTLP endpoint URL; the API adds it (unless an OTLP traces endpoint URL is set, which must have the same host)
- Header values are not shown again after save; if you change the endpoint host you must re-enter header values, and the traces endpoint URL must get the same new host or be cleared
- Delivery is at-least-once (dedupe by trace ID + span ID) and best effort (lost spans are not resent)
- Spans are dropped while a destination is disabled and are NOT backfilled after re-enabling
- API auto-disables a destination on any 3xx redirect or after 24 h of all deliveries failing
- Requests are gzip compressed; on 400/406/415/422 the API resends uncompressed and usually sends later requests uncompressed for about a day
- Retries only on timeout, connection/TLS/DNS failure, invalid address, 408, 429, 5xx; other failures are not retried
- Spans are in their own traces by default; to nest under yours, call the SDK inside your own span (SDK tracing set up, same backend) or inject traceparent into raw HTTP headers
- If app uses a non-W3C propagator such as B3, also add the W3C trace context propagator
- Destination only receives spans for workspaces it covers (All / Selected / All except); filter on service.name = claude-platform to find them
- Edit/Disable/Enable/Delete must be done while the Console Workspace filter shows All
- After fixing a disabled destination, use Test first, then Enable; Delivery may still show old Failing error until next delivery
- Credentials go only in header values; after delivery data is held by the third-party service outside Anthropic
- MCP connector passes traceparent in params._meta of tools/call referencing the anthropic.mcp_tool_use span; no traceparent if the request is not traced

### Use when

- You want per-request and per-tool-use spans from Messages API calls or Managed Agents sessions in Datadog/Honeycomb/Grafana-style OTLP backends without instrumenting code
- You need to see latency/tool-use timing inside the Claude API, not just client-side timing
- You want API spans nested under your app's traces (traceparent / SDK tracing)
- Your MCP server should attach its own spans under the API's tool-use spans
- Org-wide auditing/observability for several workspaces from one admin-configured destination
- Debugging delivery: Delivery column shows Failing/Disabled, or no anthropic.test span after clicking Test

### Not when

- You need client-side spans in your own process: use SDK tracing (manage-claude/opentelemetry/sdk) instead or in addition
- You use the OpenAI-compatible endpoint: no spans are emitted
- You need HIPAA-eligible full content export: only metadata can be exported for HIPAA orgs

### Example

```python
client = anthropic.Anthropic()

destination = client.beta.organization.telemetry_destinations.create(
    endpoint_url="https://gateway.example.com/otlp",
    headers={"authorization": "Bearer YOUR_OBSERVABILITY_API_KEY"},
    traces={"content_mode": "metadata_only"},
    workspaces={"type": "all"},
)

print(destination.id)
```

### Source

https://platform.claude.com/docs/en/manage-claude/opentelemetry/api (lines 1-37 (frontmatter: status, models, ZDR); 39-60 (requirements, destination fields); 62-95 (Admin API/CLI, snippet); 97-112 (workspaces); 126-190 (traceparent, MCP, SDK/other-client propagation); 192-222 (delivery and health, limits); 224-262 (ZDR, troubleshooting, delivery errors); 264-320 (availability, data handling))


## SDK tracing (OpenTelemetry with the Anthropic SDK)

Docs page: manage-claude/opentelemetry/sdk (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta (SDK options and span schema can change in breaking ways between SDK versions; pin the SDK version). No beta header required (none listed). Beta on every platform listed; no platform differences stated.

Beta on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry. Messages API and Managed Agents (Claude API and Claude Platform on AWS only) are supported. ZDR/HIPAA: not stated in docs.

### What it does

The Anthropic SDK emits an OpenTelemetry span (e.g. anthropic.messages.create) for each request it sends and each tool the tool runner runs, using the tracer provider your app registers. Your app's own OTLP exporter ships the spans to your observability platform, nested in your traces.

### Enable

Upgrade the SDK (pip install --upgrade anthropic), register an OpenTelemetry TracerProvider before the first call (trace.set_tracer_provider(provider)), then call the SDK as usual. On by default; env ANTHROPIC_OPEN_TELEMETRY=false or open_telemetry=False disables it.

### Models

Beta on every model; supportedModels lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

Not stated in docs (no API billing change described; spans are emitted in your app).

### Limits

- traces.max_content_bytes default 0.75 MB per span
- Java: requires opentelemetry-api 1.57.0 or later
- Java SDK minimum version 3.10.0 (anthropic-java)
- Python mcp package 2.0+ propagates trace context to MCP servers via _meta

### Cannot combine with

- Passing open_telemetry to the client overrides all ANTHROPIC_OPEN_TELEMETRY* env vars as a whole, including nested keys; omitted nested keys revert to table defaults even if the env var is set.
- with_options(open_telemetry=...) replaces the whole option; start from client.open_telemetry or you lose other settings.
- TypeScript with @opentelemetry/instrumentation-undici (included in auto-instrumentations-node): undici bug adds a second traceparent header making trace context invalid; set propagation: false.
- propagation option available only in Python, TypeScript, Go, Java, Ruby, PHP SDKs.
- TypeScript, Go, Java, Ruby, PHP MCP SDKs don't forward trace context in _meta on their own.

### Gotchas

- Register the tracer provider BEFORE the first call you want traced, or no spans appear.
- Default content mode is metadata_only: prompts and responses are not in spans unless traces.content_mode=content.
- conversation_id is exported in both content modes; don't put personal data or secrets in it.
- Streams: the span ends only when the stream is fully read or closed; close streams you stop reading early.
- In content mode a stream span includes the model response only when read with messages.stream() (go Messages.NewStreaming(), java messages().createStreaming(), csharp Messages.CreateStreaming(), php messages->createStream()).
- Spans you start while reading a stream are siblings, not children, of the SDK span; wrap call and read loop in your own span.
- Each request can appear twice (SDK span and API span share a name); distinguish by span kind or service.name; turn one off if another library also traces the SDK.
- user.id baggage: use opaque ID; API drops any user.id containing an email.
- If your propagator writes baggage, the SDK sends your baggage too; register only the W3C trace context propagator to send trace context without baggage.
- No traceparent header means W3C trace context propagator isn't registered.
- Spans won't nest unless the SDK is called inside one of your own spans; in Go start tool spans from the ctx the tool runner passes.
- Self-hosted sandbox tracing requires network access from the sandbox to your observability platform or collector.
- Beta: renamed spans/attributes/options/env vars can break dashboards; pin SDK version.

### Use when

- You want Anthropic SDK requests and tool-runner tool calls as spans nested in your existing distributed traces
- You need to see per-request latency or errors from Claude calls in an observability platform
- You want to link multiple calls into one conversation view (conversation_id)
- You want per-end-user attribution on API spans via user.id baggage
- You run Managed Agents self-hosted sandbox workers and want tool-run spans
- Symptom: SDK requests lack a traceparent header or SDK spans don't nest under yours

### Not when

- You need server-side API span detail: use API tracing (Set up API tracing page) instead; SDK spans cover your app side, and in Managed Agents agent tool calls come from API tracing
- You need prompts and responses logged but cannot store them: keep metadata_only default

### Example

```python
from anthropic import Anthropic
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import ConsoleSpanExporter, SimpleSpanProcessor

# Register a tracer provider that prints each span to the console.
provider = TracerProvider()
provider.add_span_processor(SimpleSpanProcessor(ConsoleSpanExporter()))
trace.set_tracer_provider(provider)

client = Anthropic()

message = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello, Claude"}],
)
print(message.content)
```

### Sub-features

- Content modes / content limits: traces.content_mode (default metadata_only; content includes prompts and responses) and traces.max_content_bytes (default 0.75 MB); details are on the parent OpenTelemetry page, not this one.
- Conversation ID: conversation_id option writes gen_ai.conversation.id on spans to link several calls; exported in both content modes.
- Trace context and baggage: SDK sends traceparent (and baggage if your propagator writes it) with each request; propagation option turns this off.
- End-user identification: Send a user.id baggage entry to set the user.id attribute on API spans; opaque ID only, emails are dropped.
- Managed Agents self-hosted sandbox tracing: Environment worker in Python, TypeScript and Go SDKs emits tool and request spans grouped under one anthropic.environment.work span per work item.

### Source

https://platform.claude.com/docs/en/manage-claude/opentelemetry/sdk (lines 1-37 (frontmatter/models/platforms), 108-150 (register provider), 188-250 (options table and example), 253-330 (streams, sandbox, propagation, baggage), 330-345 (troubleshooting), 346-367 (availability))


## SDK middleware

Docs page: cli-sdks-libraries/middleware (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Stable (Available) for the Messages API on all supported platforms. The Managed Agents API row is Beta on Claude API and Claude Platform on AWS. The page's platform metadata marks every listed platform stable, while its Managed Agents table says Beta. The page does not mention a beta header.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Managed Agents API: beta on Claude API and Claude Platform on AWS. ZDR and HIPAA eligibility: not stated in docs.

### What it does

The Anthropic SDKs run your code before each request is sent and after its response returns, so you can log, annotate or retry calls across a client. The SDK also ships a built-in refusal-fallback middleware that retries a request Claude declines (stop_reason "refusal") on a fallback model.

### Enable

Client-side only, no request field: pass a function in the client constructor, e.g. Anthropic(middleware=[my_middleware]) in Python. Other SDKs use their own syntax (for example option.WithMiddleware in Go).

### Models

The page's featureMetadata lists these as supported: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Middleware runs in the SDK, so it does not depend on the model.

### Cost impact

Not stated in docs. The page describes no token, per-use or discount change.

### Limits

- Not stated in docs: the page gives no numeric limits for middleware count, timeouts or sizes.

### Cannot combine with

- Replacing the HTTP client (proxy, custom TLS, connection pooling) is a separate option. Only one HTTP client is used per SDK client, and it receives requests after all middleware has run.
- Managed Agents: middleware runs only on your SDK client's calls to the Managed Agents API. It does not see the model calls the agent makes inside its loop.

### Gotchas

- Order: middleware runs in the order given. The first middleware's before-code runs first and its after-code runs last. Client-level middleware runs before per-request middleware.
- Each middleware must call call_next(request) (next(request) in TypeScript) to forward the request, then return its response. Without that call the request does not reach the SDK core.
- The page's examples are Python. Registration syntax differs per SDK: TypeScript and Ruby use middleware: [first, second]; C# uses Handlers = [first, second]; Java uses addInterceptor; PHP uses 'middleware' => [...].
- The built-in refusal fallback retries only when stop_reason is "refusal", on a fallback model. Check the refusals page for which models can decline.
- Middleware does not add a retry layer or change error handling beyond what the page states; retry and signing interaction is documented only in the PHP SDK page.

### Use when

- You need to log every request and response to the Claude API across one client, e.g. timing or status-code logs.
- You need to annotate outgoing requests (headers or metadata) in one place instead of at every call site.
- Claude returns stop_reason "refusal" and you want an automatic retry on a fallback model.
- You need custom retry logic across the SDK's calls.
- You need to observe SDK calls to the Managed Agents API from the client side.

### Not when

- You need a proxy, custom TLS or connection pooling: replace the HTTP client instead of writing middleware.
- You need to see the model calls inside a Managed Agents run: middleware sees only your SDK client's calls to that API. The page names no alternative.
- The code path does not go through the SDK client (raw HTTP calls, other libraries): middleware runs only inside the SDK.

### Example

```python
def logging_middleware(request: APIRequest, call_next: CallNext) -> APIResponse[Any]:
    # Before the request
    print(f"-> {request.method} {request.url}")

    # Forward the request to the rest of the chain
    response = call_next(request)

    # After the request
    print(f"<- {response.status_code}")

    return response

client = Anthropic(middleware=[logging_middleware])
```

### Source

https://platform.claude.com/docs/en/cli-sdks-libraries/middleware (lines Frontmatter 1-14 (featureMetadata with supportedModels and supportedPlatforms); body intro and mermaid diagram ~16-45; "Registering middleware" with Python example ~46-60; "Middleware ordering" ~62-66; "Replacing the HTTP client" ~68-72; "Built-in middleware" ~74-78; "Availability" and API support tables ~80-123)


## Streaming refusals

Docs page: test-and-evaluate/strengthen-guardrails/handle-streaming-refusals (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Stable on the Messages API (Claude API, Bedrock, Bedrock bedrock-runtime, Claude Platform on AWS, Google Cloud, Microsoft Foundry); Beta on Managed Agents (Claude API and Claude Platform on AWS)

Claude API: stable (Always on). Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Managed Agents: Beta on Claude API and Claude Platform on AWS. ZDR/HIPAA eligibility: not stated in docs.

### What it does

When streaming classifiers flag a possible policy violation, the stream ends with stop_reason "refusal" and a stop_details object (category, explanation) on the message_delta event. You must reset the conversation context before continuing, or retry on another model.

### Enable

Always on

### Models

claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929

### Cost impact

Usage metrics are still returned on refused responses. Whether a refused request is billed depends on when the refusal arrives and its category; the page refers to the Refusals and fallback page for billing rules and gives no numbers. Claude Haiku 5.5 refusals carry no fallback credit. Any per-token or per-refusal charge: not stated in docs.

### Limits

- No numeric limits stated in docs for this feature

### Cannot combine with

- Input and copyright validation failures are a separate path: HTTP 400 error codes, not stop_reason refusal
- Model-generated refusals are standard text responses, not stop_reason refusal
- Continuing the same conversation after a refusal without resetting context yields continued refusals
- Managed Agents: check stop_details.type or stop_reason.type on session.status_idle, because stop_reason.type can read end_turn on a refused turn

### Gotchas

- A refusal is an HTTP 200 success, not an error, so error-rate monitoring will not see it; count stop_reason refusal as its own metric
- You must reset the conversation (remove or rephrase the triggering turn, or clear history) before continuing; retrying without a reset keeps refusing
- Re-sending the same request to the same model usually refuses again; retry on a different model instead
- stop_details is always present on a refusal, but category and explanation can be null; branch on stop_reason and supply your own user-facing text when they are null
- In a Message Batch, a refused request comes back as a succeeded result with stop_reason refusal, not as an errored result
- Haiku 5.5 has no server-side fallback, so its retry must be built in your client
- A manual retry should pass the refusal's fallback credit token so it does not pay the prompt-cache cost twice (not applicable to Haiku 5.5)
- Refused requests may still be billed; usage is returned even when refused

### Use when

- Your streaming loop receives a message_delta with stop_reason "refusal" and the reply ends early or is empty
- Dashboards show HTTP 200 responses with stop_reason "refusal" while error rates look clean
- Batch results contain stop_reason "refusal" under succeeded results
- A Managed Agents session goes idle after a turn whose stop_details.type or stop_reason.type is "refusal"
- You need a user-facing message for a declined streamed reply, using stop_details.category and explanation when present

### Not when

- The request failed validation with HTTP 400 (input or copyright check): that is a different refusal path, handle it as an error
- You want the request retried on another Claude model automatically: use the Refusals and fallback feature (server-side fallback or SDK middleware); this page covers only detection and context reset

### Example

```python
client = anthropic.Anthropic()
messages = []

def reset_conversation():
    global messages
    messages = []
    print("Conversation reset due to refusal")

try:
    with client.messages.stream(
        max_tokens=1024,
        messages=messages + [{"role": "user", "content": "Hello"}],
        model="claude-opus-5-5",
    ) as stream:
        for event in stream:
            if event.type == "message_delta":
                if event.delta.stop_reason == "refusal":
                    reset_conversation()
                    break
except Exception as e:
    print(f"Error: {e}")
```

### Source

https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/handle-streaming-refusals (lines 1-24 (frontmatter: supportedModels, supportedPlatforms); 35-38 (API support); 46-68 (response format, stop_details on message_delta); 70-74 (nullable stop_details fields); 76-86 (reset context); 88-127 (Python implementation); 139-146 (best practices, fallback credit); 148-156 (migration notes); 178-200 (availability tables))


## Apple Foundation Models (Claude for Foundation Models Swift package)

Docs page: cli-sdks-libraries/libraries/apple-foundation-models (read by Sonnet (unstable feature), checked by 3 Haiku verifiers)

### Status and availability

beta. APIs might change during the beta; targets the Foundation Models server-side language model API from the OS 27 betas. Claude API: beta. No beta header (page says beta headers are not available through the package).

Claude API only (beta). App Attest is not available through Amazon Bedrock, Google Cloud, or Microsoft Foundry. Claude Platform on AWS, ZDR/HIPAA: not stated in docs. Requires iOS 27, macOS 27, visionOS 27 or watchOS 27 (all beta) and Xcode 27 (beta).

### What it does

Swift package `ClaudeForFoundationModels` that conforms Claude to Apple's Foundation Models `LanguageModel` protocol, so `LanguageModelSession` (respond, streaming, @Generable, tools) runs on Claude. Requests go directly from the app to the Claude API; Apple is not in the request path.

### Enable

Add Swift package ClaudeForFoundationModels, import it with FoundationModels, pass `ClaudeLanguageModel` (init takes `auth:`, `baseURL`, `timeout`, `serverTools`, model as `ClaudeModel`) to `LanguageModelSession`. Auth: `.appAttest(clientID:)`, `.proxied`, or `.apiKey`.

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Model IDs are `ClaudeModel` values (constants mirror API IDs, e.g. `.opus5` is `claude-opus-5`); IDs not compiled in need explicit capabilities.

### Cost impact

No package surcharge stated; usage billed to your Anthropic account at standard API pricing (needs available credit balance or active billing method). Prompt caching is applied automatically by the package. No numbers given on the page.

### Limits

- App Attest app integration: up to 32 bundle IDs
- App Attest access tokens expire after 1 hour
- Each app integration belongs to exactly one workspace, cannot be changed later
- Framework named reasoning levels stop at high; xhigh and max need `.custom("xhigh")` / `.custom("max")`
- Default baseURL https://api.anthropic.com

### Cannot combine with

- Not a general-purpose Messages API client; public surface is ClaudeLanguageModel, ClaudeModel, AuthMode, ClaudeServerTool
- Not available: prompt caching controls (TTL/breakpoints not configurable), stop sequences, Batch processing, Files API, token counting, beta headers
- App Attest not available through Bedrock, Google Cloud, Microsoft Foundry; fails on Simulator and hardware without Secure Enclave
- Structured output on a model without that capability throws `LanguageModelError.unsupportedGenerationGuide`
- Sending a field a model rejects is a hard error (e.g. effort level the model does not accept)

### Gotchas

- `.apiKey` bundles an extractable key in the binary; development only, switch to App Attest or `.proxied` before release
- App Attest needs a physical device; use `.apiKey` in the Simulator
- App Attest tokens carry no end-user identity (identify the app only); do per-user logic in your app
- Revoking an App Attest integration is permanent and covers every bundle ID; restore by creating a new integration and a new client ID
- App Attest setup needs admin, owner or primary owner role in Console plus Apple Developer Team ID
- `fixedEffort:` takes precedence over the framework's per-request reasoning hints; with no effort sent, the API uses the model's default, which differs by model
- Some models accept no effort at all; `ClaudeModel` declares which of low/medium/high/xhigh/max it takes
- streamResponse(to:) elements are cumulative snapshots, not deltas
- serverTools is set on ClaudeLanguageModel, not LanguageModelSession; use separate ClaudeLanguageModel instances for different server-tool sets
- For unreleased model IDs, construct ClaudeModel with explicit capabilities; no shorthand guesses
- Errors: context overflow -> .contextSizeExceeded, HTTP 429 -> .rateLimited, past timeout -> .timeout, others -> ClaudeError
- External PRs not accepted during beta; APIs may change

### Use when

- Building a Swift app on iOS/macOS/visionOS/watchOS 27 that already uses Apple's Foundation Models `LanguageModelSession`/`@Generable`/`Tool` and needs a stronger model
- Need larger context or frontier reasoning than Apple's on-device model, or server tools (web search, web fetch, code execution) from a Swift app
- Want to ship an Apple app that calls Claude without running a back end (App Attest) or without shipping an API key
- Want to fall back from Claude to `SystemLanguageModel` on `.rateLimited`
- Want to swap models by changing the `model:` argument of a session

### Not when

- Need full Messages API control (batches, Files API, token counting, stop sequences, beta headers, cache TTL): use the Client SDKs instead
- Not on Apple OS 27 / Xcode 27 betas, or on a non-Swift platform: use a Client SDK
- Need App Attest on Bedrock, Google Cloud or Foundry: not supported, use `.proxied`

### Example

Not stated in docs.

### Source

https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/apple-foundation-models (lines 1-30 (metadata, models), 31-41 (overview, beta), 43-47 (requirements), 61, 71-83 (capabilities, effort), 85-134 (auth), 138-170 (streaming, structured output, tools, errors), 172-181 (unsupported features), 193-205 (availability))


## OpenAI SDK compatibility

Docs page: cli-sdks-libraries/libraries/openai-sdk (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Stable on the Claude API (page frontmatter status: stable). No beta header is required. Only the Claude API platform is listed. Not stated in docs: any Bedrock, Vertex, Foundry or Claude Platform on AWS status.

Claude API: stable (Messages API, /v1/messages). Amazon Bedrock, Google Vertex AI, Foundry and Claude Platform on AWS: not stated in docs. ZDR and HIPAA eligibility: not stated in docs.

### What it does

Lets an official OpenAI SDK call the Claude API by changing the base URL, API key and model name, so you can test and compare Claude models without rewriting client code. Anthropic says it is meant for testing and comparison, not as a long-term production path.

### Enable

Point the OpenAI client at base_url="https://api.anthropic.com/v1/" with a Claude API key in api_key, and use a Claude model name. No flag or beta header. Add the anthropic-workspace-id header if the key is a personal or service account key not scoped to a workspace.

### Models

Every model listed in the page's supportedModels: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. The Availability section says it is available on every model.

### Cost impact

Not stated in docs. Rate limits follow the standard /v1/messages limits. Prompt caching is not supported through this layer.

### Limits

- n must be exactly 1
- choices[] always has length 1
- temperature: 0 to 1 inclusive; values above 1 are capped at 1
- On Claude 4.7+ and Claude Mythos Preview: any temperature below 1 returns 400
- On Claude 4.7+ and Claude Mythos Preview: top_p must be 0.99 (the default) or omitted
- thinking budget_tokens: at least 1024 and less than max_tokens or max_completion_tokens
- response_format: only json_schema with strict: true

### Cannot combine with

- response_format with json_object or text: HTTP 400
- content parts of type input_audio or file in user messages: HTTP 400
- thinking {"type": "adaptive"}: HTTP 400
- temperature and top_p set in the same request: HTTP 400
- n other than 1: HTTP 400
- tool_choice "required" or a named function on claude-fable-5-2, claude-mythos-5-2, claude-opus-5-5, claude-sonnet-5-5, claude-fable-5-1, claude-mythos-5-1: HTTP 400 (use "auto")
- temperature below 1 or top_p other than 0.99 on Claude 4.7+ and Claude Mythos Preview: HTTP 400
- Prompt caching: not supported through this layer (use the Anthropic SDKs or native API)
- Native-only features with no compat path: PDF, citations, summarized thinking output, OpenTelemetry spans

### Gotchas

- strict on tools[].function is silently ignored, so tool-use JSON is not guaranteed to match the schema. Use native structured outputs for that.
- Most unsupported request fields are silently ignored, not rejected: logprobs, metadata, prediction, presence_penalty, frequency_penalty, seed, service_tier, audio, logit_bias, store, user, modalities, top_logprobs, reasoning_effort. The name field on developer, system, user and tool messages is also ignored. tools[].function.name is fully supported.
- All system and developer messages are concatenated with a newline into one top-level system field, placed before every message. Mid-conversation system instructions lose their position; use native mid-conversation system messages for that.
- Thinking is on by default on Claude 5 models and Claude Mythos Preview. On other models, set it with extra_body={"thinking": {"type": "enabled", "budget_tokens": N}}. The OpenAI SDK has no thinking parameter.
- The response never includes Claude's thinking, even when thinking is enabled.
- On models that reject enabled thinking natively, the layer converts it to adaptive, and budget_tokens has no effect although it is still required.
- Text watermark may be absent when temperature or top_p is set to a non-default value. Omit both if the watermark matters.
- Response fields are always empty: usage.*_tokens_details, refusal, audio, logprobs, system_fingerprint, service_tier. Header x-ratelimit-limit-requests and x-ratelimit-limit-tokens are not returned; read x-ratelimit-requests and x-ratelimit-tokens. openai-version and openai-processing-ms are not returned.
- Error message text is not equivalent to OpenAI's. Use it only for logging. Status codes and error shape are kept.
- image_url detail is ignored. Function role messages need a name field, but the value is ignored.

### Use when

- Existing code uses client.chat.completions.create and you want to run the same prompts against a Claude model without rewriting the client.
- An evaluation or comparison harness must call OpenAI-shaped requests across providers, and you are testing Claude model capability.
- Code sets base_url to api.openai.com and you want to swap in a Claude key and model name for a test run.
- A request fails with a workspace error on a personal or service account key: add the anthropic-workspace-id header.

### Not when

- Production traffic, or any use that needs prompt caching, PDF or file input, citations, returned thinking, OpenTelemetry spans or strict schema-conformant tool JSON: use the native Claude API (Messages API), as the page recommends.
- Guaranteed JSON output: use native Claude API structured outputs. The compatibility layer ignores strict and only accepts json_schema.
- PHP: OpenAI has no official PHP SDK. Use the Anthropic SDK for PHP.

### Example

```python
import os

from openai import OpenAI

client = OpenAI(
    api_key=os.environ.get("ANTHROPIC_API_KEY"),  # Your Claude API key
    base_url="https://api.anthropic.com/v1/",  # the Claude API endpoint
)

response = client.chat.completions.create(
    model="claude-opus-5-5",  # Claude model name
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "Who are you?"},
    ],
)

print(response.choices[0].message.content)
```

### Source

https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk (lines Frontmatter and status 1-29; Getting started and quick start 43-86; API behavior limitations 88-102; system message hoisting 108-110; thinking support 112-137; rate limits 139-141; request fields 145-176; tools and messages fields 178-288; response fields 290-313; error and header compatibility 315-335; availability 337-349)
