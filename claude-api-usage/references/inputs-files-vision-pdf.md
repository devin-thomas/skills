# Inputs: Files API, PDF, vision, coordinates, embeddings, multilingual

## What this covers

- Feeding non-text inputs to Claude: Files API (upload once, reference by `file_id`), PDF support, images and vision.
- Image token math (28 px patches), resolution tiers, request limits, and the silent resize that breaks coordinates.
- Embeddings (Anthropic has none; use Voyage AI), multilingual prompting, and the text watermark caveat.
- Evidence status: every claim below is single-reader (read from the docs, not independently re-verified). No claim was disputed. Treat numbers as docs-as-read and re-check before hard-coding.

## Recognize the opportunity

- Code base64-encodes the same PDF or image on every request, or bodies near 128 MB: use the Files API (see Files API).
- Same PDF asked many different questions, `input_tokens` identical every call, cache reads always zero: add `cache_control` to the document block (see PDF recipes).
- Hundreds of PDFs in an offline loop calling `messages.create` with no latency need: Message Batches (see PDF recipes).
- Image token bill jumped after moving to a newer model, or screenshots/4K images in loops: pre-downsample (see Vision costs).
- Bounding boxes or click points consistently offset from the original image: silent server-side resize (see Coordinates).
- Long screenshot or computer-use loop suddenly returns `invalid_request_error` mentioning "many-image requests": the more-than-20-images dimension rule (see Vision limits).
- 400 on large PDFs, or context errors on PDFs well under the page limit: see PDF limits.
- Multitenant app passes a user-supplied `file_id`, or one workspace for all customers: see Files API gotchas.
- Uploads never deleted, storage creeping toward 1 TB, or failures citing old `file_id`s: see File expiry.
- Passing .docx/.xlsx/.csv directly, or 400 file-type errors: see Which block for which file.
- Code still sends `anthropic-beta: files-api-2025-04-14` or uses `client.beta.files`: see Files API migration.
- RAG code calling `embed()` without `input_type`, or using Claude as an embedder: see Embeddings.
- Replies in the wrong language, or picking Haiku for low-resource languages: see Multilingual.
- Provenance / AI-content marking requirement with a framework that injects `temperature`: see Text watermark.
- Regulated or healthcare data going through the Files API: see Compliance.

## Files API

Upload once, reference by `file_id` instead of re-sending base64. Shrinks payloads and avoids encoding overhead.

- `POST /v1/files` returns an id like `file_011...`. SDK: `client.files.upload(...)`.
- Use the id in `document`, `image` or `container_upload` blocks:
  `{"type": "document", "source": {"type": "file", "file_id": file_id}}`
- Not available on Bedrock or Google-managed Vertex (base64 only). Foundry needs a Hosted-on-Anthropic deployment.
- Optional document fields: `title`, `context`, `citations: {"enabled": true}`. A `file_id` document can be cited:
  `{"type":"document","source":{"type":"file","file_id":"file_..."},"title":"Document Title","citations":{"enabled":true}}`

### Limits

| Item | Value |
|---|---|
| Max file size | 500 MB per file (413 above) |
| Org storage | 1 TB (400 `storage_quota_exceeded`) |
| Filename | 1-255 chars, no forbidden characters |
| File vs context | file larger than the context window gives 400 in a Messages call |
| Mutability | immutable; to change, upload new and delete old |
| `expires_in_seconds` | 3,600 to 7,776,000 (1 hour to 90 days) |
| List page size | `limit` 1-1000, default 20, newest first |
| `ids[]` check | up to 100 ids per list call |

### Which block for which file

| File | Block |
|---|---|
| PDF, `text/plain` | `document` |
| jpeg, png, gif, webp | `image` |
| anything else (datasets, etc.) | `container_upload` (code execution) |

- `document` accepts only PDF and text/plain. .docx and .xlsx are not supported there. Convert to text or PDF (PDF for docx with images, to get image parsing and citations).
- Image files in a `document` block give 400 invalid file type.
- .csv/.md can be uploaded with explicit `text/plain` content type.

### File expiry

- Set `expires_in_seconds` at upload so temporary files clean themselves up. It cannot be changed later; `expires_at` is null when unset.
- Expired files make Messages requests fail before inference (`error_code` `file_expired`). Download of an expired file returns 404; metadata stays readable up to 30 days.

### Files API migration

- The Files API is out of beta: no beta header. Drop `files-api-2025-04-14` and use `client.files` (not `client.beta.files`). The old header still works but keeps old response shapes.
- New shape: list returns `{data, next_page}`; pass `next_page` as `page`. `expires_at` is always present. `before_id`/`after_id` return 400 without the header.
- SDKs that stop sending the header from `client.beta.files`: Python 1.2.0, TS 0.122.0, Go 1.68.0, Java 2.59.0, PHP 0.45.0, Ruby 1.67.0, C# 12.44.0 and later.

### Checking many files

- Pass up to 100 `ids[]` query params to list to verify a known set in one call (always one page; mutually exclusive with `page` and `limit`). Missing IDs are silently omitted, so diff the result against what you asked for. Do not loop get-metadata per file.

### Gotchas

- Files are workspace-wide, not per end user: any key in the workspace can use any `file_id`. Never accept `file_id` values from end users or other untrusted sources. Use one workspace per tenant (up to 100 workspaces per organization). The Default Workspace is accessible to all service accounts and API-capable users; scope keys to a workspace.
- Uploaded files cannot be downloaded (400, `file_not_downloadable`). Only files with `"downloadable": true` (created by skills or the code execution tool) can be: `client.files.download(file_id)`. Keep your own copy; do not use the Files API as storage.

### Compliance

- PDF support is ZDR and HIPAA eligible (excluding Covered Models), but HIPAA eligibility covers PDFs sent inline through the Messages API, not via the Files API. The Files API itself is not ZDR eligible (retained until deleted or expired). Do not route regulated data through it for convenience.

## PDF support

### Limits

| Item | Value |
|---|---|
| Request size | 128 MB (first-party API), whole payload including other content |
| Pages | 600 only when the request context window is 1M tokens or more; 100 otherwise |
| Encryption | passworded or encrypted PDFs not supported |

- Dense PDFs (small fonts, complex tables, heavy graphics) can exhaust the context window before the page limit, even via the Files API. Each page is processed as image plus extracted text. Fix: split into sections and downsample embedded images.

### Cost

- Billed as text tokens plus image tokens per page, no extra PDF fee, standard API pricing. About 1,500-3,000 tokens per page depending on density; image cost follows the vision formula.
- Use the token counting endpoint for exact numbers before batch runs.

### Recipes

Cache a repeated PDF (question goes in a following text block):

```python
{"type": "document",
 "source": {"type": "base64", "media_type": "application/pdf", "data": pdf_data},
 "cache_control": {"type": "ephemeral"}}
```

Batch many PDFs or questions (each request embeds the document block in `params`; results arrive asynchronously):

```python
client.messages.batches.create(requests=[
  {"custom_id": "...", "params": {"model": "...", "max_tokens": ..., "messages": [...]}}
])
```

Input order: place PDFs and images before the text question. For multiple images, label each with "Image 1:" text blocks.

## Vision

### Token math and tiers

- Cost = `ceil(width/28) x ceil(height/28)` visual tokens (28x28 px patch per token). 1000x1000 = 1,296 tokens; 200x200 = 64 tokens. Images over the model's long-edge or token limit are downscaled first, which caps cost.

| Tier | Models | Max long edge | Max visual tokens |
|---|---|---|---|
| High-resolution | Claude 4.7 and later | 2,576 px | 4,784 |
| Standard | all other models | 1,568 px | 1,568 |

- High-res is automatic: no beta header, no opt-in. 3840x2160 costs 4,784 tokens on high-res vs 1,560 on standard.

### Vision costs

- High-res models can spend roughly 3x the visual tokens on the same image. If you do not need the fidelity, downsample before sending (also lowers latency and simplifies coordinates).
- Docs example, $4 per million input tokens (Opus 5.5): 1000x1000 about $5.18 per 1,000 images; 4K about $19.14 per 1,000. Haiku 4.5 at $1/M: about $1.30 per 1,000 1000x1000 images.

### Vision limits

| Item | Value |
|---|---|
| Images per request | 100 for 200k-context models; 600 for all others |
| Max dimensions | 8000x8000 px each |
| Size per image | 10 MB base64 (Claude API, Google-managed); 5 MB on Bedrock |
| Total request | 128 MB |
| Formats | `image/jpeg`, `image/png`, `image/gif`, `image/webp` |

- More than 20 images in a request: a stricter per-image dimension limit applies to every image, including images from earlier turns and inside `tool_result`. Error mentions "many-image requests". Safe on all platforms: neither dimension over 3,000 px, or 20 or fewer image and document blocks. Document blocks also count on Bedrock and Google-managed.
- GIFs: only the first frame is used. Claude does not read image metadata. Images under about 200 px may be misread.
- Lossy compression cuts request size, but repeated passes or heavy JPEG hurt text reading. Inspect the actual images sent.

## Coordinates and bounding boxes

- Ask for absolute pixel coordinates (e.g. `[x1,y1,x2,y2]`, origin top-left, x right, y down) and normalize in your own code. Asking for normalized 0-1 or 0-1000 coordinates works poorly.
- The token limit often triggers resizing even when both sides are under the edge limit. 1920x1080 becomes 1456x819 (not 1568x882); a 1075x1520 A4 scan becomes 924x1307 on the standard tier. Returned coordinates are in resized-image space. Overlooking this is the most common cause of misaligned coordinates.
- Claude pads bottom/right to the next multiple of 28; normalize by the resized dimensions, not the padded ones.
- Compute the size with the docs' `resized_size` reference implementation: `resized_size(1075, 1520)  # (924, 1307)` on standard tier; for high-res use `max_edge=2576, max_tokens=4784`.
- Best fix: pre-resize yourself so coordinates need no conversion.
- Small targets: crop the region and offset results by the crop origin, or use a high-res-tier model. Clamp coordinates before rescaling.

Fail loudly instead of resizing silently:

```json
{"type": "image", "source": {"...": "..."}, "transformations": {"oversized_image": "error"}}
```

- Default is `"downsize"`. With `"error"`, a would-be-resized image fails with 400.
- Not accepted on `document` blocks. The token counting endpoint honors it for embedded images; URL and `file_id` images are checked only at Messages time.
- Computer use / browser use: screenshots and zoom images in `tool_result` that exceed the model's limits are rejected with a validation error, not resized. Resize them yourself (high-DPI displays are the usual cause).

## Embeddings (Voyage AI)

- Anthropic has no embedding model; use Voyage AI.
- Always set `input_type` to `"query"` or `"document"` for retrieval. Do not omit it or set `None`:
  `vo.embed(texts, model="voyage-4", input_type="document")`
- Models: `voyage-4-large` (quality), `voyage-4` (balanced), `voyage-4-lite` (cost/latency).
- Embeddings are unit-normalized, so dot product equals cosine. `output_dimension` 256/512/1024 (default)/2048. `output_dtype` `float`|`int8`|`uint8`|`binary`|`ubinary` (int8 about 4x, binary about 32x storage reduction).
- `voyageai` 0.3.7+ for Atlas keys; endpoint `ai.mongodb.com/v1`.

Domain and special models:

| Need | Model / call |
|---|---|
| Code | `voyage-code-4` |
| Finance | `voyage-finance-2` |
| Legal | `voyage-law-2` (16,000 context) |
| Chunks keeping document context | `voyage-context-4` via `contextualized_embed()`; 120,000 tokens with `enable_auto_chunking` true, else 32,000 |
| Images + text | `voyage-multimodal-3.5` via `multimodal_embed()` |
| Reranking | `rerank-3` / `rerank-3-lite` via `rerank()` |

- Context is 32,000 for most models. `voyage-4-nano` is open-weight (Apache 2.0), not on the Atlas API.

## Multilingual

- For production, state the response language explicitly in the system prompt (interpolate the user's language choice), e.g. `system="Always respond in French, regardless of the language the user writes in."`
- Use native scripts, not transliteration. For translation, name both languages.
- Smaller models degrade more on low-resource languages. Global-MMLU as percent of English (adaptive thinking, max effort): Yoruba Haiku 5.5 87.0%, Opus 5.5 96.3%, Fable 5.2 98.5%; Haiku 5.5 Swahili 94.0%, Bengali 95.4%.

## Text watermark

- On older models (Opus 4.6, Sonnet 4.6, Opus 4.5, Sonnet 4.5, Haiku 4.5, Opus 3), setting non-default `temperature`, `top_p` or `top_k` may remove the text watermark. Omit them if you rely on it, and check frameworks that set them for you.
- The watermark adds no tokens or hidden characters; the caveat applies only to the listed models.

## Disputed or unverified

- Disputed claims: none.
- All 30 claims are reader-only (single reader of the docs, no second verification). Low risk, but re-check against the live pages before hard-coding: model-tier boundaries (Claude 4.7 high-res), per-model dollar examples, SDK minimum versions, Voyage model names and context sizes, and Global-MMLU figures (these move with releases).

## Sources

- https://platform.claude.com/docs/en/build-with-claude/files
- https://platform.claude.com/docs/en/build-with-claude/pdf-support
- https://platform.claude.com/docs/en/build-with-claude/vision
- https://platform.claude.com/docs/en/build-with-claude/vision-coordinates
- https://platform.claude.com/docs/en/build-with-claude/embeddings
- https://platform.claude.com/docs/en/build-with-claude/multilingual-support
- https://platform.claude.com/docs/en/build-with-claude/text-watermark
