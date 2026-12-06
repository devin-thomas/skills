# inputs and outputs: Claude API features

Built from the Claude docs on 2026-11-17. Each card was checked against its docs page by three Haiku verifiers, and fields they disagreed on were decided by Sonnet. Unstable features (beta, preview, Managed Agents) were read by Sonnet.

## Feature index

| Feature | Status | Enable | Use when |
| --- | --- | --- | --- |
| Citations | Stable on all listed platforms. | Set "citations": {"enabled": true} on each document content block. | Answers about uploaded PDFs or long documents must show which passage supports each claim. |
| Files API | Stable and out of beta. | Upload with client.files.upload(file=("doc.pdf", open(path,"rb"), "application/pdf")), then pass th... | Same large PDF, dataset or image is sent in many Messages calls and the request re-uploads it each time |
| Multilingual support | stable on all listed platforms (Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claud... | Always on. | An app serves users who write in several languages, such as a customer support chatbot that must answer in each customer's language. |
| PDF support | Stable on the Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic manag... | Add a content block {"type":"document","source":{...}} to a user message in the Messages API, with ... | A financial report, filing or slide deck needs answers that depend on charts, tables or diagrams, not only the text. |
| Search results | stable. | No flag. | A custom tool (for example search_knowledge_base) returns your own documents and Claude must answer with citations to them (RAG over your ow |
| Structured outputs (JSON outputs) | stable on every listed platform (Claude API, Bedrock, Bedrock bedrock-runtime, Claude Platform on A... | output_config={"format": {"type": "json_schema", "schema": {...}}}; | Parsing errors (json.loads failures) or retry loops on model JSON output |
| Typed structured output helpers | part of Structured outputs (JSON outputs) | see Structured outputs (JSON outputs) | SDK helpers (Pydantic/messages.parse() with parsed_output, Zod/zodOutputFormat(), C# Create<T>(), Go struct, Java outputConfig(Class), PHP S |
| Vision (images) | Stable. | Always on. | A request sends screenshots, charts, scanned forms, receipts, photos or diagrams and asks for a description, data extraction or a comparison |
| Message streaming | stable. | Set "stream": true in the Messages API request body. | Chat or UI code that must show text as it is generated (a typing effect, or first-token latency matters). |

## Citations

Docs page: build-with-claude/citations (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Stable on all listed platforms. No beta header is required (the page names none). All platforms listed on the page are stable: Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed), and Microsoft Foundry.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Messages API only; Managed Agents: not available. Zero data retention: eligible, excluding Covered Models (see the page's model-specific retention note). HIPAA: eligible.

### What it does

Citations make Claude's answers about your documents point to the exact passages that support each claim. Each text block can carry a citations list with the cited text and its location (character range, PDF page range, or content block range) in the source document.

### Enable

Set "citations": {"enabled": true} on each document content block. In the Python example it is a dict key inside the block, "citations": {"enabled": True}, not a citations= keyword argument. The page's wording is to set citations.enabled=true on each document, and citations must be enabled on all or none of the documents in a request. No header or beta flag is mentioned.

### Models

All active models support citations (page: "All active models support citations"; "Citations are available on every model"). The frontmatter supportedModels list includes claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, and claude-sonnet-4-5-20250929.

### Cost impact

No separate per-use charge and no discount stated. Enabling citations adds a slight increase in input tokens from system prompt additions and document chunking; no number is given in the docs. cited_text does not count toward output tokens, and it does not count toward input tokens when passed back in later turns. Prompt caching applies to the source document (cache_control on the document block); citation blocks cannot be cached directly.

### Limits

- Citations must be enabled on all or none of the documents in one request.
- Only text citations are supported. Image citations are not supported.
- Character indices are 0-indexed with an exclusive end (plain text documents).
- Page numbers are 1-indexed with an exclusive end page number (PDF documents).
- Content block indices are 0-indexed with an exclusive end (custom content documents).
- Document indices are 0-indexed across all document blocks in the request, including those in earlier messages.
- Plain text and PDF documents are chunked into sentences; custom content blocks are not re-chunked.
- PDFs that are scans with no extractable text are not citable.
- Document file types outside the document block (for example .docx and .xlsx) must be converted to plain text first; .csv and .md can be uploaded with an explicit text/plain type.
- No size, count or timeout limits for documents or citations are stated in docs (not stated in docs).

### Cannot combine with

- Structured outputs: if citations are enabled on any document or search_result block and the request also includes output_config.format (or the deprecated output_format), the API returns HTTP 400.
- Managed Agents: not available.
- Image citations and citations from image content inside PDFs: not supported.

### Gotchas

- Prompts that ask for only JSON (for example 'Return only a JSON object, no other text') succeed but may return few or no citations. Ask for one line per field in the form 'field: value' and parse the lines in code.
- The API does not guarantee that each extracted field has a value or a citation. Check both in code.
- Citations are enabled per document block. Enabling them on some documents in a request and not others is not allowed.
- title and context are passed to the model but are never cited from. Use context for metadata; title has a length limit.
- Plain text documents are split into sentences automatically. To cite RAG chunks exactly, put each chunk in its own plain text document; to avoid any chunking, use custom content documents.
- Citation indices are relative to the full list of document blocks in the request (across all messages), so adding a document earlier shifts later document_index values.
- Citations and structured outputs cannot be combined; the 400 error only appears at request time when both are present.
- Prompting for citations in plain text costs output tokens for quotes; the citations feature does not count cited_text toward output tokens, so it is often cheaper than quoting in the prompt (page: 'you might see cost savings').

### Use when

- Answers about uploaded PDFs or long documents must show which passage supports each claim.
- The app shows source quotes or page references next to model answers for end users.
- Code extracts fields from a document and needs a source passage for each value.
- A prompt asks Claude to 'quote the source' or 'cite your sources' and the output token count is high.
- RAG chunks need exact, verifiable pointers back to their source text (put each chunk in a plain text document).
- Error message: 'citations' with structured outputs (output_config.format) returns HTTP 400.

### Not when

- You need a strict JSON schema response: use structured outputs instead, since citations cannot be combined with output_config.format.
- Your RAG pipeline already returns search results as content blocks and you want built-in search citations: use the Search results feature (page link: build-with-claude/search-results).
- The source is a scanned PDF or image-only file with no extractable text: citations do not apply, so extract text first (not stated in docs how to OCR).

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[
        {
            "role": "user",
            "content": [
                {
                    "type": "document",
                    "source": {
                        "type": "text",
                        "media_type": "text/plain",
                        "data": "The grass is green. The sky is blue.",
                    },
                    "title": "My Document",
                    "context": "This is a trustworthy document.",
                    "citations": {"enabled": True},
                },
                {"type": "text", "text": "What color is the grass and sky?"},
            ],
        }
    ],
)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/citations (lines Frontmatter 1-33 (status, supportedModels, supportedPlatforms); Python plain text example 72-101 (snippet omits the client= line); How citations work 115-154; Citable vs non-citable and indices 155-167; Token costs 168-177; Structured outputs incompatibility warning 179-184; Structured data parsing 186-270; Document types and PDF/custom content 321-684; Response structure 685-761; Streaming 762-800; Availability and data handling 818-end.)


## Files API

Docs page: build-with-claude/files (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Stable and out of beta. The page says no beta header is needed. Requests that still send files-api-2025-04-14 keep working but return the old beta response shapes. The page mentions the managed-agents-2026-04-01 header only in the SDK-namespace and compatibility sections. Marked stable on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed) and Microsoft Foundry (hosted on Anthropic).

Claude API: stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Microsoft Foundry (hosted on Anthropic): stable. Managed Agents mounts files at /mnt/session/uploads. ZDR: not eligible (files are kept until deleted or they expire). HIPAA: not eligible.

### What it does

Upload a file once and get a file_id, then reference that file_id in later Messages requests instead of re-sending the content. You can also list, retrieve metadata for, delete, and download files; downloads work only for files that skills or the code execution tool created.

### Enable

Upload with client.files.upload(file=("doc.pdf", open(path,"rb"), "application/pdf")), then pass the id as file_id in a document, image or container_upload block. No beta header is needed. On SDK releases that still send the header, use client.files rather than client.beta.files.

### Models

Per the page's supportedModels list: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. The Availability section says the Files API is available on every model. A file_id works on any model that supports that file type; images work on all current Claude models.

### Cost impact

Files API operations are free: upload, download, list, metadata and delete. File content used in Messages requests is billed as input tokens. Rate limit is approximately 500 file API requests per minute.

### Limits

- Max file size: 500 MB per file
- Total storage: 1 TB per organization
- expires_in_seconds: integer 3600 to 7776000 (1 hour to 90 days), set once at upload
- List page size: default 20, max 1000 (limit)
- ids[] lookup: up to 100 file IDs per request, single page
- File name: 1-255 characters; forbidden < > : \" | ? * \\ / and Unicode 0-31
- Expired file metadata stays readable for up to 30 days
- Rate limit: approximately 500 requests per minute
- Workspaces per organization: up to 100

### Cannot combine with

- Downloading a file you uploaded returns 400 (files have downloadable false)
- Document block with an image file, or image block with a PDF, returns 400 (invalid file type)
- Files over 500 MB return 413; a plain text file too big for the context window returns 400
- Storage over 1 TB returns 400
- before_id/after_id with ids[] or page returns 400 (in the no-beta-header shape)
- A file_id that has expired: download returns 404, and a Messages request referencing it fails before inference
- Not stated in docs: combining files with a specific beta feature other than the listed headers

### Gotchas

- Files are scoped to the whole workspace, not to a user or session. Any key in the workspace can read them. Never accept file_id values from end users. Use a separate workspace per tenant.
- Uploaded files cannot be modified or renamed. To change content, upload a new file and delete the old one.
- Deleting a file makes it inaccessible through the API shortly after, but it can still be used in in-flight Messages calls.
- Only expires_in_seconds sets auto-expiry, and only at upload; it cannot be changed later. Expiry is not guaranteed deletion.
- Files you upload are not downloadable; only skill or code-execution outputs are. Code-execution outputs show their file_id in the bash_code_execution_tool_result block.
- Other formats such as .docx and .xlsx are not document blocks. Convert them to text, or to PDF for .docx with images.
- Files persist until deleted or expired and count toward the 1 TB per-organization storage cap (expired files are released from the quota). The page states no storage charge: the billing section lists only free file operations and input-token pricing for content used in Messages requests.
- A list request without a page cursor returns only the first page, newest first.

### Use when

- Same large PDF, dataset or image is sent in many Messages calls and the request re-uploads it each time
- Code needs an input file for code execution (CSV, dataset) that should be analysed in a sandbox: use a container_upload block with the file_id
- Code needs to return a generated chart or file: download it from the file_id in the bash_code_execution_tool_result block
- An error says file not found (404) for a file_id, or a document or image block was rejected with an invalid file type (400)
- A request is tempted to send base64 of a large file on every call and cost grows with repeated input tokens

### Not when

- A single one-off PDF with no reuse: send it inline as a document block with base64 or a URL instead; the Files API adds an upload step
- Plain text or Markdown that is small: put the text directly in the message
- A user-supplied file ID that must stay private to one end user: the Files API does not scope files to end users; use a workspace per tenant and keep the user-to-file mapping in your own app

### Example

```python
import anthropic
client = anthropic.Anthropic()

uploaded = client.files.upload(
    file=("document.pdf", open("/path/to/document.pdf", "rb"), "application/pdf"),
)
file_id = uploaded.id

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[
        {
            "role": "user",
            "content": [
                {"type": "text", "text": "Please summarize this document for me."},
                {"type": "document", "source": {"type": "file", "file_id": file_id}},
            ],
        }
    ],
)
print(response)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/files (lines "Frontmatter 1-29; warning 57-61; upload 65-104; message example 106-151; document/image/container blocks 164-204; list 265-285; expiry 359-374; migration 380-401; errors 403-424; billing 426-440; availability 458-492")


## Multilingual support

Docs page: build-with-claude/multilingual-support (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

stable on all listed platforms (Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry). No beta header. Page does not state any platform differences.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. ZDR/HIPAA eligibility: not stated in docs.

### What it does

Claude reads and writes many languages, with zero-shot quality close to its English scores. It is always on, with no request field, header or beta flag. For production, state the input and output languages explicitly in the system prompt.

### Enable

Always on. No request field, tool type or header. Put the target language in the system parameter, e.g. system="Always respond in French, regardless of the language the user writes in."

### Models

Multilingual support is available on every model. supportedModels on the page: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

Not stated in docs. The page describes no separate charge or token overhead for multilingual support.

### Limits

- No numeric limits stated in docs. Table scores are percentages of the same model's English score on Global-MMLU (42 languages), not token or size limits.

### Cannot combine with

- Not stated in docs.

### Gotchas

- Claude infers the response language from the conversation. Production apps should set it explicitly in the system prompt, because the system prompt keeps the instruction stable across turns.
- If users pick a language at runtime, interpolate that choice into the system prompt instead of relying on Claude to infer it from the user message.
- Table values are each a percentage of the same model's English score. Compare languages within a model, not models against each other. Differences under about 1 percentage point are measurement noise.
- Lowest measured language is Yoruba: Haiku 5.5 87.0%, Sonnet 5.5 93.6%, Opus 5.5 96.3%, Fable 5.2 98.5%. Test any language you serve; the page says the table is not exhaustive.
- Table scores use adaptive thinking at the max effort level. Lower effort or thinking settings are not covered by these numbers.
- Submit text in native script, not transliteration, for best results.
- Claude can detect the target language, but naming input and output languages explicitly improves reliability. For fluent output, ask for idiomatic speech as a native speaker would use it.
- To translate between two languages, name both in the prompt, e.g. Translate the user's message from German to Korean. Respond with only the translation.

### Use when

- An app serves users who write in several languages, such as a customer support chatbot that must answer in each customer's language.
- Responses must always be in one fixed target language regardless of the input language (set it in the system prompt).
- The user picks a response language at runtime, so the choice must be interpolated into the system prompt.
- Translation between two named languages, with output-only instructions.
- Input contains non-Latin scripts such as Arabic, Hindi, Bengali, Chinese, Japanese or Korean, and output quality must hold in that language.

### Not when

- Choosing a model tier for cost or latency across languages: use the Models overview (build-with-claude page links to models/overview), not this page's per-language table.
- Measuring quality for your own languages and use case: build your own evaluations (test-and-evaluate/develop-tests). The published table is Global-MMLU, a general knowledge benchmark, and does not cover your tasks.
- Single-language English-only apps: no feature choice is needed; this page adds nothing beyond the default behaviour.

### Example

```python
client = anthropic.Anthropic()

message = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    system="Always respond in French, regardless of the language the user writes in.",
    messages=[{"role": "user", "content": "How do I reset my password?"}],
)

print(message.content)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/multilingual-support (lines Frontmatter 1-30 (status, supportedModels, supportedPlatforms); performance table and note ~lines 33-50; "Set the response language" with Python example ~lines 52-80; best practices ~lines 82-95; language support considerations and next steps ~lines 97-125; availability and platform table ~lines 127-163. Ranges are approximate: all 163 lines were read.)


## PDF support

Docs page: build-with-claude/pdf-support (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

Stable on the Claude API, Claude Platform on AWS and Claude Models on Google Cloud (Anthropic managed). Amazon Bedrock and Claude Models on Google Cloud (Google managed) accept base64 sources only. Microsoft Foundry is stable, but file_id sources need a Hosted on Anthropic deployment. Beta headers: not stated in docs. No dates are stated.

Claude API: stable (Files API and URL sources). Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Claude Models on Google Cloud (Google managed): stable, base64 only. Amazon Bedrock and Amazon Bedrock (bedrock-runtime): stable, base64 only. Microsoft Foundry: stable, file_id needs a Hosted on Anthropic deployment, and the Files API is not supported for deployments hosted on Azure. Zero data retention: eligible, excluding Covered Models. HIPAA: eligible only for PDFs sent inline through the Messages API, not through the Files API.

### What it does

Claude reads PDFs you send in a Messages API document block, including text, pictures, charts and tables. Each page is converted to an image and its extracted text is sent alongside it.

### Enable

Add a content block {"type":"document","source":{...}} to a user message in the Messages API, with source type url, base64 (media_type application/pdf) or file (file_id from the Files API). The page does not state whether any flag or header is needed (not stated in docs); its examples show none.

### Models

All active models support PDF processing. Listed in the page frontmatter: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

No PDF-specific fee; standard API pricing applies. Each page typically costs 1,500-3,000 text tokens depending on density, plus image tokens for each page-image using the standard image-size calculation. Use token counting to estimate a specific file. Prompt caching and the Batches API change cost only as their own features do; the page gives no numbers for them.

### Limits

- Maximum request size: 128 MB on the first-party Claude API (varies by platform), counted over the whole payload including other content.
- Maximum pages per request: 600, or 100 when the request's context window is under 1M tokens.
- Format: standard PDF, no passwords or encryption.
- Plain text (.txt, .csv, .md) goes in document blocks only via the Files API with MIME type text/plain; .xlsx and .docx are not supported in document blocks.
- Batch and cache limits: not stated in docs (see the Message Batches API and prompt caching pages).

### Cannot combine with

- Incompatible features or parameters: not stated in docs.
- Error codes or HTTP statuses for oversize or unsupported PDFs: not stated in docs.
- file_id source on Microsoft Foundry deployments hosted on Azure: the Files API is not supported there (error not stated).

### Gotchas

- Dense PDFs (small fonts, complex tables, heavy graphics) can fill the context window before the page limit is reached.
- Requests with large PDFs can fail before the page limit, even with the Files API. Split the document into sections, and downsample embedded images for large files.
- The 128 MB and 600/100 page limits apply to the whole request payload, not only the PDF.
- Place PDFs before text in the request for best results.
- Bedrock and Google managed endpoints accept base64 only, not URL or file_id sources.
- HIPAA eligibility does not cover PDFs sent through the Files API; send them inline through the Messages API.
- Office files (.xlsx, .docx) are not accepted in document blocks; convert them to PDF or text first.
- Each page is processed as an image, so vision limits apply to PDF tasks as well.
- Use logical page numbers (as shown in the PDF viewer) in prompts.
- Use cache_control {type: ephemeral} on the document block to reuse a PDF across repeated queries.

### Use when

- A financial report, filing or slide deck needs answers that depend on charts, tables or diagrams, not only the text.
- Scanned or image-heavy contracts or forms must be read, and the question needs layout or visual content.
- The same PDF is asked about many times, so the request should use cache_control on the document block.
- Thousands of PDFs need the same extraction, so the Message Batches API applies.
- A PDF is too large for one request (over 128 MB or more than 100 or 600 pages), so it must be split or sent by file_id.

### Not when

- The file is plain text, CSV or Markdown: upload it with the Files API as text/plain and reference it by file_id, which is not PDF support.
- The file is a .xlsx or .docx: convert it to PDF or text first, because document blocks do not accept it.
- Only the extracted text is needed and no visuals matter: send the text directly, since each PDF page costs image tokens as well as text tokens.

### Example

```python
client = anthropic.Anthropic()
message = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[
        {
            "role": "user",
            "content": [
                {
                    "type": "document",
                    "source": {
                        "type": "url",
                        "url": "https://assets.anthropic.com/m/1cd9d098ac3e6467/original/Claude-3-Model-Card-October-Addendum.pdf",
                    },
                },
                {"type": "text", "text": "What are the key findings in this document?"},
            ],
        }
    ],
)
print(message.content)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/pdf-support (lines Frontmatter 1-53 (status, models, platforms); requirements 55-81; Option 1 URL 97-166; Option 2 base64 168-229; Option 3 Files API 231-285; how it works and costs 287-318; optimize and caching 320-404; batches 405-521; availability and data handling 539-578)


## Search results

Docs page: build-with-claude/search-results (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

stable. No beta header. Same status on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed) and Microsoft Foundry, all listed as stable.

Claude API: stable. Amazon Bedrock and Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Managed Agents: accepted only in tool results (for example a user.custom_tool_result event), not in user.message events. Zero data retention: eligible, excluding Covered Models. HIPAA: eligible.

### What it does

Search result content blocks hold your own search results (source, title, text blocks), so Claude cites them the same way it cites web search results. You can send them from a custom tool's tool_result or directly in a user message.

### Enable

No flag. Add a block {"type":"search_result","source":"...","title":"...","content":[{"type":"text","text":"..."}],"citations":{"enabled":true}} to a user message or a tool_result content array. Citations are off by default.

### Models

The page lists supported models: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. The Availability section says "every model".

### Cost impact

not stated in docs for the per-search-result charge (the page does not give a fee). The page says cited_text is not counted toward output tokens. Caching: add cache_control {"type":"ephemeral"} to a search_result block to reuse it across requests; the page refers to the Prompt caching page for minimum cacheable lengths and other requirements, and gives no numbers.

### Limits

- Content: text blocks only; no images or other media inside content
- Max number of search results per request: not stated in docs
- Max size of a search result or text block: not stated in docs
- Citation indices: search_result_index counts all search_result blocks in the request, 0-based, across all messages and tool results

### Cannot combine with

- Web search tool: when enabled in the same request, citations must be enabled on all search_result blocks
- Mixed citation settings: all search results in a request must all have citations enabled or all disabled; mixing returns an error (HTTP status not stated)
- Tool results: if any block in a tool_result content array is search_result, all blocks must be search_result; mixing other block types returns a validation error
- Assistant messages: search_result blocks are rejected there; they are only allowed in user messages (including tool results)
- Managed Agents: not accepted in user.message events, only in tool results

### Gotchas

- Citations are off by default. Without citations.enabled true, no citations come back.
- Citations are all-or-nothing per request.
- Citations attach to whole content blocks, not substrings. Split long content into several text blocks for finer citations; cited_text is the full text of the cited block range.
- If the prompt asks only for JSON, the response may have few or no citations. Use the Citations page's structured-data section for per-value citations.
- Empty or failed searches: return a plain text block (for example No results found.) instead of raising an error, so Claude can explain the empty result.
- Tool results with a search_result must contain only search_result blocks; put supporting text inside a search result's content array so it is also citable.
- Search results are sent as input on every request unless cached; use cache_control to reuse them. Ask for only the most relevant results to limit context size.

### Use when

- A custom tool (for example search_knowledge_base) returns your own documents and Claude must answer with citations to them (RAG over your own content)
- You already have pre-fetched or cached search results from your own search infrastructure and want to pass them in a user message
- You need source attribution (source URL or ID plus title) on each claim, the same as web search citations
- Your code builds a tool_result with search results and you see a validation error about mixed block types, or an error about citation settings
- You are testing citation behavior with known content

### Not when

- You need current public web content: use the web search tool, which returns cited web sources and needs no search code of your own
- Your source is a document you send directly (PDF or text): the page points to the Citations feature (build-with-claude/citations) for grounding in source documents
- You need structured JSON with a citation on each value: use the structured-data section of the Citations page, since this page notes that JSON-only prompts return few citations

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[
        {
            "role": "user",
            "content": [
                SearchResultBlockParam(
                    type="search_result",
                    source="https://docs.company.com/api-reference",
                    title="API Reference - Authentication",
                    content=[
                        TextBlockParam(
                            type="text",
                            text="All API requests must include an API key in the Authorization header.",
                        )
                    ],
                    citations={"enabled": True},
                ),
                TextBlockParam(type="text", text="How do I authenticate API requests?"),
            ],
        }
    ],
)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/search-results (lines Frontmatter 1-44 (status, zdr, supportedModels, platforms); How it works and schema 46-100; Method 1 tool calls 101-217; Method 2 top-level content 218-317; citation fields 364-379; multiple blocks 380-422; mixing 630-635; cache control 636-652; citation control 653-674; best practices 675-704; limitations 705-710; availability and data handling 735-769. Snippet is a shortened copy of the Method 2 Python example at lines 227-317 (imports and text trimmed).)


## Structured outputs (JSON outputs)

Docs page: build-with-claude/structured-outputs (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

stable on every listed platform (Claude API, Bedrock, Bedrock bedrock-runtime, Claude Platform on AWS, Google Cloud Anthropic-managed and Google-managed, Microsoft Foundry). No beta header required. Old output_format param is deprecated; it only works with beta header structured-outputs-2025-11-13, else 400. Managed Agents: not available.

Claude API, Bedrock, Claude Platform on AWS, Google Cloud (both) and Foundry: stable. ZDR: qualified (excludes Covered Models); prompts and outputs are not stored, only the JSON schema is cached up to 24h after last use. HIPAA: eligible, but no PHI in schema property names, enum, const or pattern values. Endpoint: /v1/messages.

### What it does

Constrains Claude's response to a JSON schema via constrained decoding, so the text block is valid, parseable JSON with the required fields and types. A companion feature, strict tool use (strict: true), guarantees schema-valid tool names and inputs.

### Enable

output_config={"format": {"type": "json_schema", "schema": {...}}}; SDK helper: client.messages.parse(..., output_format=PydanticModel) then response.parsed_output (TS: zodOutputFormat()/jsonSchemaOutputFormat() passed to parse())

### Models

Page frontmatter lists claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. The Availability section says all models.

### Cost impact

No separate fee stated. Claude gets an injected system prompt explaining the format, so input tokens are slightly higher (billed like any system prompt). Changing output_config.format invalidates the prompt cache for that conversation. Refusals still bill generated tokens. Batch API gives 50 percent discount with it. First use of a schema adds grammar compile latency.

### Limits

- Strict tools per request: 20 (non-strict don't count)
- Optional parameters: 24 total across all strict tool schemas and JSON output schemas
- Parameters with union types (anyOf or type arrays): 16 total across strict schemas
- Grammar compilation timeout: 180 seconds
- Compiled grammar cache: 24 hours from last use
- Array minItems: only 0 or 1 supported
- Also internal grammar-size limits: 400 'Schema is too complex for compilation'

### Cannot combine with

- Citations: 400 error if citations enabled with output_config.format (use citations doc's 'structured data with citations' pattern)
- Message prefilling: incompatible with JSON outputs
- Unsupported schema features give 400 with details: recursive schemas, external $ref, minimum/maximum/multipleOf, minLength/maxLength, minItems other than 0/1, additionalProperties other than false, complex enum types, allOf with $ref
- Regex pattern: no backreferences, lookahead/lookbehind, \b \B, large {n,m}; complex patterns may 400
- Deprecated output_format without beta header: 400
- Managed Agents: not available

### Gotchas

- additionalProperties must be false on every object; objects with empty/missing properties only return {}
- dict/Map/z.record() fields are sent by Python/TS SDKs as empty-properties object so Claude can only return {}; Java/Ruby SDKs raise an error. Use an array of {key, value} items for arbitrary keys
- Required properties are output first, then optional ones, regardless of schema order; mark all required if order matters
- stop_reason 'refusal' returns HTTP 200, billed, output may not match schema
- stop_reason 'max_tokens' can leave truncated, schema-invalid JSON; raise max_tokens
- Enum/const capitalization not guaranteed (e.g. 'Topic 3' vs 'topic 3'), no error; compare case-insensitively and avoid enum values differing only by case
- Asking for 'thinking'/step-by-step reasoning in a property can trigger a reasoning_extraction refusal; ask for a short explanation
- Raw-schema helpers differ: Python messages.create does not transform or validate; use transform_schema() to move unsupported constraints into descriptions. TS jsonSchemaOutputFormat() transforms by default but does not validate the response (misses minimum etc.); zodOutputFormat validates
- Java SDK always marks all properties required (required=false ignored); PHP array of scalars emits unconstrained array
- Changing schema structure (or the tool set, when combined with tools) invalidates the grammar cache; changing only name/description does not
- Grammar applies only to Claude's direct output, not tool calls, tool results or thinking
- Each optional parameter roughly doubles part of the grammar state space; union types are exponentially costly

### Use when

- Parsing errors (json.loads failures) or retry loops on model JSON output
- Extracting entities, invoice or contact data from text, images or emails into a fixed shape
- Downstream code needs guaranteed required fields and types, or API responses/reports in an exact format
- Code strips json code fences or uses regex to pull JSON out of replies
- Tool calls with malformed or missing inputs (use strict: true alongside)
- Wanting typed Pydantic/Zod/struct results from messages.parse()

### Not when

- Need citations interleaved with text: use Citations (400 if combined); see the page's citations-based structured data pattern
- Only need valid tool inputs, no JSON final answer: use strict tool use (strict: true)
- Schema needs recursion, numeric/string-length bounds or arbitrary-key maps enforced by API: unsupported; validate in code (SDK helper) or use key/value arrays

### Example

```python
from pydantic import BaseModel

class ContactInfo(BaseModel):
    name: str
    email: str
    plan_interest: str
    demo_requested: bool

client = Anthropic()

response = client.messages.parse(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Extract the key information from this email: John Smith (john@example.com) is interested in our Enterprise plan and wants to schedule a demo for next Tuesday at 2pm."}],
    output_format=ContactInfo,
)

print(response.parsed_output)
```

### Sub-features

- Typed structured output helpers: SDK helpers (Pydantic/messages.parse() with parsed_output, Zod/zodOutputFormat(), C# Create<T>(), Go struct, Java outputConfig(Class), PHP StructuredOutputModel, Ruby BaseModel) build the JSON schema from a language type, transform unsupported constraints into descriptions, and parse the response into that type.

### Source

https://platform.claude.com/docs/en/build-with-claude/structured-outputs (lines 1-45 (frontmatter), 78-215 (usage/SDK), 424-436 (SDK transform), 438-560 (raw schema), 997-1013 (caching/tokens), 1015-1126 (schema limits, ordering), 1128-1200 (invalid outputs, complexity limits), 1202-1224 (migration, compatibility), 1226-1260 (availability, data handling))


## Vision (images)

Docs page: build-with-claude/vision (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

Stable. No beta header is required. Stable on Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed) and Microsoft Foundry. Amazon Bedrock, Amazon Bedrock (bedrock-runtime) and Claude Models on Google Cloud (Google managed) accept only base64 image sources, with a 5 MB per-image limit on Bedrock.

Claude API: stable, all source types. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Microsoft Foundry: stable. Amazon Bedrock and bedrock-runtime: base64 only, 5 MB per image (base64). Claude Models on Google Cloud (Google managed): base64 only. ZDR and HIPAA eligibility: not stated in docs.

### What it does

Claude reads and analyzes images you send in messages, as image content blocks with a base64, URL, or Files API file_id source. Multiple images can go in one request and Claude analyzes them together. Claude is understanding-only and does not generate or edit images.

### Enable

Always on. Send a content block {"type": "image", "source": {...}} in a user message, with source type base64 (media_type plus data), url (url), or file (file_id from the Files API).

### Models

Vision is available on every model. The page's supportedModels list includes claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101 and claude-sonnet-4-5-20250929.

### Cost impact

Images are charged by visual token count at the model's per-token input price; the page does not mention any separate per-use charge. Each image costs ceil(width/28) x ceil(height/28) visual tokens (28x28 px patch). Examples on the standard tier: 1000x1000 px = 1,296 tokens; 1920x1080 px downsized to 1456x819 = 1,560 tokens. On the high-resolution tier: 1920x1080 px = 2,691 tokens; 3840x2160 px = 4,784 tokens (max). High-resolution images can use up to roughly 3x more visual tokens than standard. To estimate cost, multiply token count by the model's per-token price. Page cost examples: Haiku 4.5 at $1 per million input tokens is about $1.30 per thousand 1000x1000 images; Opus 5.5 at $4 per million on high-resolution is about $5.18 per thousand 1000x1000 images and about $19.14 per thousand 4K images. The Files API keeps request payloads small; the page does not say how it affects token count.

### Limits

- Max image dimensions: 8000x8000 px
- Images per request on the API: 100 for models with a 200k-token context window; 600 for all other models
- Images per message on claude.ai: 20
- If one API request has more than 20 images (image and document blocks, including resent earlier-turn images and tool_result images), every image must be at most 3,000 px per side or the request is rejected
- Max size per image (base64-encoded): 10 MB on the Claude API, Claude Models on Google Cloud (Google managed) and claude.ai; 5 MB on Amazon Bedrock
- Max request size: 128 MB on the first-party Claude API; other platforms have their own limits
- Formats: JPEG, PNG, GIF, WebP (image/jpeg, image/png, image/gif, image/webp); animations are unsupported and only the first frame is used
- Visual token patch: 28x28 px
- Standard tier (all other models): max long edge 1,568 px; max 1,568 visual tokens
- High-resolution tier (Claude 4.7 and later): max long edge 2,576 px; max 4,784 visual tokens
- Accuracy warning: images under 200 px may produce hallucinations or mistakes

### Cannot combine with

- Bedrock and Google managed: URL and Files API (file_id) sources are unavailable; only base64 works
- More than 20 images or document blocks in one request with any image over 3,000 px per side: rejected with invalid_request_error whose message refers to "many-image requests" and states the pixel limit
- Computer use and browser use tool_result images over the model's limits: rejected with a validation error instead of downscaled
- Oversized images with the oversized_image set to error (or transformations): rejected with an error instead of downscaled

### Gotchas

- Images over the tier's long-edge or visual-token limit are downscaled silently before processing (standard tier 1,568 px), which can make small text unreadable; the page does not say the downscale is reported in the response
- Every multi-turn or agent request resends base64 image bytes on each turn, which grows payload size and latency; upload once to the Files API and reference the file_id instead
- The 3,000 px per-side rule for requests over 20 images counts images from earlier turns and images nested in tool_result, so a long conversation can start failing after the 20th image
- Claude has access to every image from earlier turns, so later turns do not need to resend them (only a resend counts toward the 20-image threshold)
- Put images before text for best results; text-first still works but the page recommends image-then-text
- Heavy lossy compression (JPEG or WebP) can add artifacts that hurt accuracy and make text unreadable; check the bytes actually sent
- Claude returns coordinates in pixels relative to the resized image, not the original file; pre-resize or rescale to line them up
- Claude does not read image metadata (EXIF) and cannot tell whether an image is AI-generated
- Uploaded images are kept per API and data retention; Files API uploads can be deleted there, and the page says images cannot be deleted otherwise

### Use when

- A request sends screenshots, charts, scanned forms, receipts, photos or diagrams and asks for a description, data extraction or a comparison
- An agent loop or chat reuses the same image on many turns: upload it to the Files API and reference it by file_id
- Comparing images or reading a multi-page document: send each page as an image block with an "Image 1:" style text label
- Error invalid_request_error mentioning "many-image requests" or a pixel limit: resize images so neither side exceeds 3,000 px, or cap the request at 20 image and document blocks
- Input token cost is higher than expected on image-heavy calls: compute ceil(w/28) x ceil(h/28) per image and downsize to the tier limit

### Not when

- Generating, editing or creating images: Claude is understanding-only and the page names no image-generation alternative
- Identifying people by name, detecting AI-generated or fake images, or interpreting complex diagnostic scans such as CT or MRI: the page says Claude cannot or should not be used for these
- Tasks needing pixel-precise bounding boxes or localization without verification: the page says coordinate outputs are approximate and should be checked (see the coordinates guide)

### Example

```python
client = anthropic.Anthropic()
message = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[{"role": "user", "content": [
        {"type": "image", "source": {"type": "url", "url": "https://platform.claude.com/docs/images/vision-example.jpg"}},
        {"type": "text", "text": "Describe this image."},
    ]}],
)
print(message)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/vision (lines Frontmatter 1-45; base64 example 69-122; URL example 123-168; Files API 169-233; multiple images 234-309; request limits 312-335; formats 336-339; resolution and token cost 340-369; quality guidance 370-380; limitations 387-402; availability 463-486)


## Message streaming

Docs page: build-with-claude/streaming (read by Haiku, checked by 3 Haiku verifiers, 3 field(s) adjudicated by Sonnet)

### Status and availability

stable. Frontmatter featureMetadata status is stable. Thinking-related streaming mentions beta items (the thinking-binding-controls-2026-08-01 header and display: "updates" marked beta), which apply only to those features. Amazon Bedrock bedrock-runtime is listed with availability stable, with the note that it does not stream plain server-sent events. Whether a beta header is required for plain streaming is not stated in docs.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock bedrock-runtime endpoint: stable per frontmatter (Available with footnote 1 in the table), with the note that it does not stream plain SSE. Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed): stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. ZDR and HIPAA eligibility: not stated in docs.

### What it does

Set "stream": true on a Messages API request and the response arrives incrementally as server-sent events (message_start, content_block deltas, message_delta, message_stop). The SDK helpers accumulate the stream into the complete Message, and the page says streaming works with text, tool use and thinking deltas.

### Enable

Set "stream": true in the Messages API request body. In the Python SDK, use client.messages.stream(...) and iterate stream.text_stream, or call stream.get_final_message().

### Models

Every model. The page's supportedModels list: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

Not stated in docs. The page has no pricing or billing text and no per-stream charge. The only usage-related point is that the usage counts in message_delta are cumulative, not per-chunk, so do not add those counts together. Pricing figures: not stated in docs.

### Limits

- No numeric limits (timeouts, sizes, counts) are stated for streaming on this page.
- ping events may appear at any point in the stream, with no count given.
- Usage counts in message_delta are cumulative for the whole response.

### Cannot combine with

- Not stated in docs. The page lists no features that cannot be combined with streaming. Bedrock bedrock-runtime does not stream plain server-sent events.

### Gotchas

- Errors can arrive inside the event stream after the HTTP response has started. An event of type error (for example overloaded_error, which is HTTP 529 when not streaming) is sent in the stream, so check for it in the event loop as well as in the HTTP status.
- tool_use input arrives as partial JSON strings (input_json_delta). Parse only after content_block_stop. The final tool_use.input is always an object.
- The usage in message_delta is cumulative. Summing it per event overcounts tokens.
- For large max_tokens, use the SDK's stream plus get_final_message() (or finalMessage() in TypeScript). The page says the SDK requires streaming to avoid HTTP timeouts for those requests. The CLI --stream flag does not accumulate into one Message.
- With thinking, display: "omitted" streams no thinking text, but the thinking block still opens and closes with an empty thinking_delta and a signature_delta. Don't expect visible text there.
- Event types may be added over time. Handle unknown event types without failing.
- Error recovery: tool_use and thinking blocks cannot be partially recovered. For Claude 4.5 and earlier, resume by sending the partial assistant message as the start of a new assistant message. For Claude 4.6 and later, send a user message containing the partial response and an instruction to continue instead.

### Use when

- Chat or UI code that must show text as it is generated (a typing effect, or first-token latency matters).
- A request with a very large max_tokens (the page's example uses 128000) that hits HTTP timeouts when sent non-streamed. Use stream plus get_final_message().
- Long tool-use calls where the app wants to show partial input (the SDK streaming helpers expose the parsed input incrementally).
- Logs or traces that show a 200 response with an error event inside the body, or a 529 overloaded_error during a long generation.
- Thinking output that must be shown as it is produced (thinking_delta events), or a summarized display (display: "summarized").

### Not when

- You do not need output before the response finishes: use the Batch API (the page links it as the choice for large asynchronous volumes) or a plain messages.create call.
- The goal is to resume a dropped stream: the page's recovery guidance is per model generation, and tool_use and thinking blocks cannot be partially recovered. Check Stop reasons and fallback (handling-stop-reasons) for how to handle each stop_reason once the stream completes.
- You need fine-grained tool input streaming with less server-side buffering: use Fine-grained tool streaming (eager_input_streaming on the tool), which is a separate feature.

### Example

```python
client = anthropic.Anthropic()

with client.messages.stream(
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello"}],
    model="claude-opus-5-5",
) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
```

### Source

https://platform.claude.com/docs/en/build-with-claude/streaming (lines Frontmatter 1-37; streaming overview and SDK usage 39-100; event types, error events and deltas 104-184; full HTTP stream 186-256; thinking and web search examples 258-330 (samples skipped); error recovery 606-625; availability 655-670)
