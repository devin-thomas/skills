# tools client: Claude API features

Built from the Claude docs on 2026-11-17. Each card was checked against its docs page by three Haiku verifiers, and fields they disagreed on were decided by Sonnet. Unstable features (beta, preview, Managed Agents) were read by Sonnet.

## Feature index

| Feature | Status | Enable | Use when |
| --- | --- | --- | --- |
| Browser and computer use SDK toolsets | beta on Claude API, Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Google m... | Subclass BetaAbstractBrowserToolset20260801 (or BetaAbstractComputerToolset20260801), or use a part... | You want Claude to operate a web app or desktop app with no API, using a browser or VM you control |
| Browser use tool | stable (page frontmatter: status stable). | Add {"type": "browser_toolset_20260801"} with no name to the tools array of a Messages API request,... | Claude must click, type, fill forms or navigate multi-step flows on live websites inside a browser your app controls |
| Computer use tool | Toolset computer_toolset_20260801 is listed as stable (no beta header needed) on the Messages API. | Add {"type": "computer_toolset_20260801"} to the tools array of a Messages API request (optionally ... | The agent must drive a native desktop app or a GUI with no API (legacy software, cross-app workflows) |
| Custom (client) tools | stable on all platforms listed (Claude API, Amazon Bedrock, Bedrock bedrock-runtime, Claude Platfor... | Messages API: add `tools=[{"name","description","input_schema"}]` to the request; | You need Claude to call your own function, API or database |
| Forced tool use | part of Custom (client) tools | see Custom (client) tools | tool_choice {"type":"any"} or {"type":"tool","name":...} forces a tool call; not supported on several newest models (400 error) or with manu |
| input_examples | part of Custom (client) tools | see Custom (client) tools | Optional array of schema-valid example inputs per tool, included in the prompt to show Claude correct usage. |
| Parallel tool use | Messages API: stable (frontmatter supportedPlatforms lists stable for the Claude API, Amazon Bedroc... | On by default, nothing to enable. | A response has stop_reason tool_use with more than one tool_use block and your loop only handles the first one or errors on the rest. |
| Tool runner | beta on every model and every listed platform (Claude API, Amazon Bedrock, Bedrock bedrock-runtime,... | Python: client.beta.messages.tool_runner(model=..., max_tokens=..., tools=[...], messages=[...]) wi... | You hand-write a while loop that checks stop_reason == tool_use, runs tools and appends tool_result blocks |
| Bash tool | Stable. | Add {"type": "bash_20250124", "name": "bash"} to the tools array of a Messages API request. | You are building an agent that must run build, test or package commands such as pytest, npm run build or git status in a project on your own |
| Memory tool | stable. | Add {"type": "memory_20250818", "name": "memory"} to the Messages API tools array, and implement a ... | An agent must keep project context or progress across separate sessions or conversations |
| Fine-grained tool streaming | Stable. | Set "eager_input_streaming": true on each user-defined tool, and call the API with streaming enable... | A tool takes a large string parameter (a document, a block of code, a generated file body) and the user waits on time to first fragment. |
| Strict tool use | stable. | Add "strict": true as a top-level property of the tool definition, next to name, description and in... | You parse tool inputs and get "2" where an integer was expected, or a required field is missing, and the code then throws. |
| Text editor tool | stable (no beta header). | Add to the Messages API request: tools=[{"type": "text_editor_20250728", "name": "str_replace_based... | A request needs Claude to read, debug or fix a local source file, such as 'There's a syntax error in my primes.py file. Can you fix it?' |

## Browser and computer use SDK toolsets

Docs page: agents-and-tools/tool-use/browser-use-sdk (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta on Claude API, Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry. No beta header listed; no platform differs in status. Managed Agents: not available.

Claude API: beta. Amazon Bedrock: beta. Claude Platform on AWS: beta. Claude Models on Google Cloud (Google managed): beta. Microsoft Foundry: beta. Managed Agents: not available. ZDR/HIPAA: not stated in docs.

### What it does

Python/TypeScript SDK classes that connect the browser use tool or computer use tool to a browser or desktop you supply via a driver. The SDK runs the checks you configure (URL policy, file policy, confirm) and builds each tool_result from what your driver returns; the tool runner can run the loop.

### Enable

Subclass BetaAbstractBrowserToolset20260801 (or BetaAbstractComputerToolset20260801), or use a partner driver, and pass the instance in tools=[browser] to client.beta.messages.tool_runner(...). Without the runner: pass browser (TS: browser.toJSON()) in tools and answer each call with browser.tool_result(call) (TS: toolResult). Async: BetaAsyncAbstractBrowserToolset20260801 / BetaAsyncAbstractComputerToolset20260801.

### Models

claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8. Not on Claude Platform on AWS / Microsoft Foundry: claude-mythos-preview. Not on Bedrock: claude-fable-5-2, claude-mythos-5-2, claude-mythos-preview.

### Cost impact

Not stated in docs. The page has no pricing or billing text. The only related statement is that one request holding more than 20 images gets a stricter per-image limit.

### Limits

- URLs Claude reads (tab URL, download URL, navigate result URL) cut at 4,096 characters
- Tool error text and returned text Claude reads (computer) cut at 4,096 characters
- Dismissed dialogs: first 3 reported as separate lines, then a count of others
- Computer toolset has 17 tools (example driver implements 5)
- Requests with more than 20 images get a stricter per-image limit
- Calls on one toolset run one at a time (cannot be turned off)
- Example loop uses MAX_TURNS = 10 (example value, not an API limit)

### Cannot combine with

- Enabling a member your class does not implement: configuration error, unless the class overrides execute
- Enabling javascript_exec or file_upload without a confirm callable: constructor raises a configuration error (TypeScript confirm: null does not raise, but the SDK refuses every call to any member)
- Computer driver implementing type, key or hold_key without confirm (and not turned off via configs): constructor configuration error; overriding execute counts as implementing all three
- url_policy=None (TS urlPolicy: null): SDK refuses every navigate to a URL; TS undefined leaves the option unset
- file_upload with no file_policy: SDK refuses every upload by path or document ID
- BetaLocalFilePolicy raises a configuration error if download_dir is, is inside, or contains an upload root
- Calling a disabled member: SDK refuses before your code runs
- Raising any exception (even ToolError) from _browser_state/browserState: ToolsetUsageError, stops the run
- ToolsetUsageError (config error, SDK misuse, call after close) is not caught by the tool runner or tool_result
- API rejects a state report with duplicate tab IDs, too many tabs, or not exactly one active tab
- API rejects an image over the model's limits, which ends the run (SDK never resizes images)
- Browser toolset and file policy checks do not protect a remote browser (BetaLocalFilePolicy checks only the SDK process filesystem)

### Gotchas

- Without a url_policy the SDK checks no URL and the API does not filter URLs. The SDK does not check URL schemes: your driver must refuse javascript:, view-source:, data:, file:. A javascript: URL runs script even with javascript_exec off, and confirm sees it only as navigate.
- url_policy runs only on navigate to a URL, not back/forward/reload, clicked links, redirects, form submits or page requests. Add request interception in the driver and egress rules on the container.
- Claude can omit the scheme (example.com): add https:// before parsing in the policy AND in your navigate, with the same test.
- Request hooks do not see WebSocket handshakes, service-worker requests or redirect hops; block service workers.
- Rules outside the container (Kubernetes NetworkPolicy, cloud firewall) cannot block loopback, e.g. a DevTools port.
- Overriding execute makes the SDK count every member as implemented, so Claude is offered every default-on member; turn unsupported ones off with configs.
- Code in execute before super().execute runs after url_policy/file_policy/confirm; changed input is NOT rechecked.
- Early start (stream=True + run_tools_eagerly=True) can start and confirm a call while the response streams; if the response is cut off (e.g. max_tokens) or the loop stops, the action still happens and Claude never reads the result.
- The runner never closes the toolset; close it yourself (use a with block). One instance can serve several runs.
- Each user needs their own toolset; call make_confirm() once per toolset (approvals are in a closure).
- Approval covers the page as of the last state report; the page can change before the call runs. Purchases/sent messages go through left_click/type, so confirm cannot pick them out by name.
- Computer confirm receives the tool and its input, not the screen. A confirm that returns True for anything not in ASK_FIRST also approves tools you add later; fail closed by approving only screenshot, zoom, cursor_position, wait.
- Local paths are not hidden in member error text, action lines, failed download errors or dialog messages; leave paths out of ToolError text and catch exceptions in members.
- Tab URLs, download URLs and navigate URLs reach Claude as your driver wrote them (data: contents, file: paths, user:password included); only control characters are replaced by spaces and ends trimmed.
- TypeScript: spell the type member type_, and write members as methods, not arrow-function fields (SDK finds them on the prototype).
- After a failed call the runner answers later calls in that turn with 'Not executed: an earlier action in this turn failed.' (browser) or 'Not executed: an earlier computer action in this turn failed.' (computer); hand-written loops must send the exact text with is_error and toolset_name. Failure skipping is per toolset when both are passed.
- Refused navigations and dismissed dialogs are reported to Claude as text outside browser_state (one line for refused navigations, no URL).
- Computer coordinates are pixel positions in the screenshots you return; if screenshots differ from the display size, scale both ways in the driver, keep screenshot size constant for the session, and refuse out-of-range points rather than clamping.
- SDK does not limit duration, repeat or scroll_amount, and does not validate inputs: validate in the driver and raise ToolError.
- Browser profile must not be signed in to accounts you would not hand to Claude: javascript_exec runs with the page's cookies, storage and sessions. Do not enable it unless egress is restricted.
- Run the API-calling code (holds the API key and conversation) outside the browser container; treat the browser as remote.
- With a hosted browser, your egress policy does not apply; the driver request hook is your only check. Keep provider API keys and session connection URLs out of logs and tool results; session recordings are another copy of everything Claude saw.
- ToolError message reaches Claude as written; ToolsetUsageError reaches Claude as nothing and stops the run; other exceptions reach Claude as 'ClassName: message' and the run continues.
- Provider example on the page (example_browser_provider / ExampleBrowser) is made up; replace it with a real package.

### Use when

- You want Claude to operate a web app or desktop app with no API, using a browser or VM you control
- You are hand-writing the tool_use/tool_result loop for browser use or computer use tools and want the SDK to run the checks and build results
- You need a URL allowlist, an approval callback (confirm), or upload/download confinement around browser actions
- You want a partner-hosted browser or sandbox (Browser Use, Browserbase, Daytona, E2B) with a few-line agent
- You need one agent to use both a browser and a desktop in one request (tools=[browser, desktop])
- You need to implement your own Playwright/CDP/VNC-backed driver by subclassing the abstract toolset class

### Not when

- You only need to understand the tool's wire format, member tools and browser_state block: see the browser use tool / computer use tool pages instead
- You need the tool runner's generic custom client tools with no browser or desktop: use the tool runner with ordinary tool definitions
- You need Managed Agents: this feature is not available there

### Example

```python
from anthropic import Anthropic
from example_browser_provider import ExampleBrowser  # made-up provider

client = Anthropic()
with ExampleBrowser() as browser:
    runner = client.beta.messages.tool_runner(
        model="claude-opus-5-5",
        max_tokens=1024,
        tools=[browser],
        messages=[
            {"role": "user", "content": "Open example.com and tell me its heading."}
        ],
    )
    for message in runner:
        print(message)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/browser-use-sdk (lines 1-36 (status, models, platforms); 37-70 (provider driver, snippet); 72-100 (partner integrations, warnings); 102-170 (customize, hooks); 172-270 (implement driver, state, errors, early start); 272-460 (loop, example driver, URL policy); 462-640 (interception, egress, file policy, confirm, isolation, remote browsers); 640-860 (computer toolset); 862-905 (reference, limitations); 906-916 (availability))


## Browser use tool

Docs page: agents-and-tools/tool-use/browser-use-tool (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

stable (page frontmatter: status stable). The Python and TypeScript SDK browser toolset class is in beta, per the page's note. Platform status is stable on every listed platform. Whether a beta header is needed for the Messages API tool is not stated in docs; the Quick start sends none, and the only header the page mentions is the fine-grained-tool-streaming-2025-05-14 beta header, which is rejected.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Not available in Claude Managed Agents. ZDR: eligible, excluding Covered Models; client-side tool. HIPAA: not eligible, and requests with the tool are not blocked.

### What it does

Lets Claude navigate, read, and act on webpages in a browser your application runs. Your executor runs every call against its own browser automation, and nothing runs on Anthropic's side.

### Enable

Add {"type": "browser_toolset_20260801"} with no name to the tools array of a Messages API request, and handle the tool_use/tool_result loop yourself or through the SDK toolset.

### Models

Per page frontmatter and the Claude API row: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-opus-4-8. The Amazon Bedrock row lists a subset (starts Fable 5.1, Mythos 5.1, Fable 5, Mythos 5; rest not confirmed in my read).

### Cost impact

Standard tool-use pricing. Declaring the toolset with default members adds about 6,600 input tokens per request (about 6,670 on Claude Sonnet 5). Enabling all four optional members adds about 880 tokens. Screenshot and zoom images are billed as image input, and text results (accessibility trees, page text, console/network) are billed as input tokens. Disabling members in configs lowers the overhead.

### Limits

- 27 member tools enabled by default; 31 declared; 4 optional (javascript_exec, file_upload, read_console, read_network) disabled by default
- read_page output capped at 50,000 characters; read_page depth minimum 1, default 15
- find returns up to 20 matches
- scroll_amount 1 to 10 notches, default 3
- key repeat 1 to 100, default 1
- hold_key and wait duration 0 to 30 seconds
- zoom region is [x0, y0, x1, y1] in viewport pixels
- browser_state: at most 100 tabs and 200 state_changes per block
- tab_id, title, url, download path/url/error: at most 4,096 characters each, no control characters or Unicode line/paragraph separators
- exactly one browser toolset entry per request
- screenshot images must fit the model's image size limits (API does not downscale) and the stricter per-image limit once a request holds more than 20 images
- coordinates are viewport pixels; keep screenshot size consistent

### Cannot combine with

- invalid_request_error if the entry has name, strict: true, input_examples, or defer_loading on the entry itself
- invalid_request_error for a configs key that is not a member name, a configs field other than enabled or defer_loading, or a configs that leaves no member enabled
- invalid_request_error for allowed_callers with a code execution caller
- invalid_request_error with the fine-grained-tool-streaming-2025-05-14 beta header on the request (whole-input streaming only)
- invalid_request_error for tool_choice of type tool naming browser or a member; disable_parallel_tool_use is the supported way to limit calls
- invalid_request_error for a second browser toolset entry or another tool named browser
- invalid_request_error if a member tool_use has no matching tool_result in the next request, a tool_result lacks toolset_name browser, or an image is over size limits
- Not offered in Claude Managed Agents

### Gotchas

- Every tool_use block needs a tool_result with toolset_name browser in the next user message, or the request is rejected. Iterate all blocks in response.content, not just the first.
- In a batch, the first failed call halts the rest. Later calls must get is_error true with the exact text 'Not executed: an earlier action in this turn failed.'
- The API cannot detect stale element refs. Your executor must return an error for an unknown or stale ref, or Claude acts on the wrong element. Do not renumber refs for a tab until it navigates.
- browser_state never goes on an is_error result. A tab opened during a failed call appears only on the next successful result.
- A tab change on an image-only screenshot result does not reach Claude; include a short text block to get the Tab Context footer.
- Do not pre-escape tab titles; the API escapes double quotes and backslashes itself, so a pre-escaped title is double-escaped.
- Claude may name a disabled or unimplemented member anyway; answer with an error result instead of dropping the block.
- read_console and read_network only capture from the moment your automation attached to the tab, so an empty result does not mean no traffic.
- Screenshots are not resized by the API. An oversized image is rejected, and the per-image limit tightens after 20 images in the request.
- Page text, titles, URLs and download fields are untrusted and reach Claude as text. Enforce a scheme allowlist (http/https only) in navigate, and check schemes with a URL parser, not a string prefix.
- javascript_exec and file_upload widen what a manipulated page can cause; enable only when needed and with the safeguards the page describes.
- Anthropic's classifiers scan returned content for prompt injection. Opting out requires contacting support. Human confirmation of purchases, account changes, messaging and terms acceptance is your job in the executor.

### Use when

- Claude must click, type, fill forms or navigate multi-step flows on live websites inside a browser your app controls
- Pages render content with JavaScript, so a plain fetch of the HTML misses what a user sees
- Your app already runs Playwright or Chrome DevTools Protocol automation and you want Claude to drive it through an accessibility tree with element refs
- A task needs both the page structure (refs, forms, tabs) and screenshots or coordinate clicks when the tree is not useful
- Your loop must return tab state, downloads or console output to the model

### Not when

- The task needs a whole desktop or non-browser apps: use the computer use tool, which works from screenshots and coordinates alone
- You only need to read a page you can point Claude to, or find sources on the web: use the web fetch tool or web search tool, which are server tools with no browser to run
- You run on Claude Managed Agents, where the tool is not available

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=2048,
    tools=[{"type": "browser_toolset_20260801"}],
    messages=[
        {
            "role": "user",
            "content": "Open example.com/docs and tell me how to get started.",
        }
    ],
)
print(response)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/browser-use-tool (lines Frontmatter 1-27; Quick start ~35-100; How browser use works and Batch actions ~160-320; Targets and coordinates ~322-335; Security considerations ~355-375; Member tools ~377-440; Configure the toolset ~441-470; Enable optional members ~495-520; Track tabs with browser_state ~527-560; Report downloads ~655-710; Handle errors and Request errors table ~712-785; Limitations ~787; Pricing ~791-800; Availability ~820-850)


## Computer use tool

Docs page: agents-and-tools/tool-use/computer-use-tool (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

Toolset computer_toolset_20260801 is listed as stable (no beta header needed) on the Messages API. The Python and TypeScript SDK computer toolset class is in beta. Earlier versions are beta and need headers: computer_20251124 needs anthropic-beta computer-use-2025-11-24; computer_20250124 needs computer-use-2025-01-24. Dates not stated in docs. Platform differences: Claude Managed Agents is not available; Bedrock also accepts computer_20251124 with the computer-use-2025-11-24 beta header.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Vertex AI as a separate platform: not stated in docs. Managed Agents: not available. ZDR: eligible, excluding Covered Models; client-side, so screenshots and files are stored in your environment. HIPAA: eligible.

### What it does

Gives Claude screenshot, mouse and keyboard control of a desktop through the computer_toolset_20260801 client toolset (17 member tools such as screenshot, left_click, type, zoom). Your application runs each tool_use call in its own sandboxed environment and returns results; the API never touches the desktop itself.

### Enable

Add {"type": "computer_toolset_20260801"} to the tools array of a Messages API request (optionally configs.zoom.enabled=false). No beta header. Cannot be combined with a computer_20251124 entry or another tool named "computer".

### Models

Page details say Claude Fable 5.2, Claude Mythos 5.2, Claude Opus 5.5, Claude Sonnet 5.5 and Claude Haiku 5.5 use the toolset (other tool versions return 400). Supported-models list also includes claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5, claude-sonnet-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101 and claude-sonnet-4-5-20250929. The availability table marks computer use as Available on Fable 5.1, Mythos 5.1, Fable 5, Mythos 5, Opus 5, Sonnet 5 and Opus 4.8 too, but the earlier-versions table assigns those models to computer_20251124 with beta header computer-use-2025-11-24, and the page names computer_toolset_20260801 only for the five models above. Use computer_20251124 on those older models. Opus 4.7, Opus 4.6, Sonnet 4.6 and Opus 4.5 support only computer_20251124.

### Cost impact

Standard tool-use pricing, with no separate per-use charge stated. Toolset definition adds about 4,500 input tokens per request (about 4,590 on Claude Sonnet 5, about 4,520 on other supported models). Disabling zoom with configs removes about 410 of those tokens. Each screenshot or zoom image is billed as image input, roughly 1,000-1,800 input tokens each per the page. Earlier versions: 466-499 system-prompt tokens plus about 735 per tool definition. Dollar prices not stated on this page.

### Limits

- Member tools: 17 (all enabled by default, including zoom)
- Image long edge: 2,576 px and 4,784 visual tokens (about 3.75 MP) for Opus 4.7+ and toolset models; earlier models 1,568 px and about 1.15 MP
- Requests with more than 20 images: stricter per-side limit (exact value not stated)
- key repeat: 1-100
- hold_key duration: up to 300 s
- wait duration: up to 300 s
- Recommended desktop resolutions: 1024x768 or 1280x720 (general), 1280x800 or 1366x768 (web); avoid above 1920x1080
- Prompt cache breakpoints: 4 total per request (page guidance)
- allowed_callers: ["direct"] only
- Coordinates: pixels of the screenshots you return, origin top-left
- Reference loop max_iterations=10 is an example value, not a platform limit

### Cannot combine with

- Declaring computer_toolset_20260801 in the same request as a computer_20251124 entry or another tool named computer: rejected
- Entry fields name, display_width_px, display_height_px, display_number, enable_zoom: rejected with invalid_request_error
- Oversized screenshot or zoom image in a tool_result: validation error (API does not downscale)
- tool_use block left without a tool_result in the next user message: invalid_request_error
- Calling a tool version the model does not accept (for example computer_20251124 on Claude Haiku 5.5 or Sonnet 5.5): HTTP 400
- Managed Agents: not available
- Earlier versions (computer_20251124, computer_20250124) need their beta header on every request

### Gotchas

- A response can hold several member tool_use blocks (a batch). Run all of them in order and answer each; reading only the first block fails the next call
- Stop at the first failed action in a batch. Return is_error true for the failure and "Not executed: an earlier computer action in this turn failed." for each later block
- Every tool_result for a member must carry "toolset_name": "computer"; missing or mismatched values are rejected
- Member input has no action field; dispatch on block name plus toolset_name, not input.action (that is the old computer_20251124 shape)
- The API does not resize images: resize yourself and scale Claude's coordinates back up by the same factor
- On Retina Macs, screenshots are 2x logical coordinates: halve coordinates or downscale 2x
- Your key handler must honor repeat (1-100); ignoring it presses the key once with no error
- zoom is enabled by default; if you do not implement it, disable it with configs or return is_error, not silence
- Client-side screenshot pruning on Fable/Mythos 5.x, Opus 5.5, Sonnet 5.5 and Haiku 5.5 invalidates later thinking blocks; use resizing or on-demand compaction, or prefix_mismatch_behavior drop_block
- Dropping one screenshot per turn breaks the prompt cache prefix; prune in batches (for example every 25 turns)
- Thinking text is omitted by default on toolset models; set thinking display to summarized to see reasoning
- Prompt-injection classifiers scan returned screenshots; they can be turned off only by contacting support
- Confirm consequential actions with a human before each block in a batch runs, since one batch can finish a multistep action

### Use when

- The agent must drive a native desktop app or a GUI with no API (legacy software, cross-app workflows)
- Automated UI or software testing inside a VM or container where Claude must click, type and read screenshots
- Code that reads only response.content[0] or treats tool_use as one action per turn, and now needs batches
- Migrating a computer_20251124 integration: input.action dispatch and the computer beta header
- Errors such as rejected entry fields (name, display_width_px, enable_zoom) or 400 for an unaccepted computer tool version
- Latency is not critical and the task runs in a trusted, isolated environment (page limitation list)

### Not when

- The task stays inside webpages: use the browser use tool (browser-use-tool), which reads and acts on the page without a full desktop
- You run on Claude Managed Agents, where the toolset is not available
- Real-time human-in-the-loop control where latency matters: the page flags latency as a limitation

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    tools=[
        {"type": "computer_toolset_20260801"},
        {"type": "text_editor_20250728", "name": "str_replace_based_edit_tool"},
        {"type": "bash_20250124", "name": "bash"},
    ],
    messages=[{"role": "user", "content": "Save a picture of a cat to my desktop."}],
)
print(response)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool (lines Frontmatter 1-30 (featureMetadata, betas, models); overview 46-52; quick start 75-150; how it works 152-180; batch actions 181-272; agent loop 306-342; actions table 366-474; tool parameters 475-507; errors 636-658; image sizing 659-713; screenshot history 714-731; migration 798-857; earlier versions 858-870; limitations 871-883; data retention 884-889; pricing 890-909; availability and beta headers 938-970)


## Custom (client) tools

Docs page: agents-and-tools/tool-use/define-tools (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

stable on all platforms listed (Claude API, Amazon Bedrock, Bedrock bedrock-runtime, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed), Microsoft Foundry). No beta header. Managed Agents: available on Claude API and Claude Platform on AWS only.

Messages API: all supported platforms. Managed Agents: Claude API and Claude Platform on AWS. ZDR/HIPAA eligibility: not stated in docs.

### What it does

You declare tools with a name, description and JSON Schema input_schema in the top-level `tools` parameter. Claude returns tool_use blocks, your code runs them and sends tool_result blocks back. This page also covers input_examples and tool_choice (forced tool use).

### Enable

Messages API: add `tools=[{"name","description","input_schema"}]` to the request; optional `input_examples`; `tool_choice` to control calling. Managed Agents: declare on the agent with type "custom" (calls arrive as agent.custom_tool_use events, reply with user.custom_tool_result).

### Models

Custom tools are available on every model. Forced tool use (tool_choice any/tool) is NOT supported on claude-fable-5-2, claude-mythos-5-2, claude-opus-5-5, claude-sonnet-5-5, claude-fable-5-1, claude-mythos-5-1 (400 error).

### Cost impact

Tool definitions and the auto-built tool system prompt add input tokens. input_examples cost about 20-50 tokens each for simple examples and about 100-200 for complex nested objects. Changing tool_choice invalidates cached message blocks (tool definitions and system prompt stay cached). No per-use charge stated.

### Limits

- name must match regex ^[a-zA-Z0-9_-]{1,128}$
- description: at least 3-4 sentences recommended per tool
- input_examples: ~20-50 tokens (simple), ~100-200 tokens (complex) each

### Cannot combine with

- Manual extended thinking (thinking: {type: "enabled"}) with tool_choice any or tool: error; use auto or none
- claude-fable-5-2, claude-mythos-5-2, claude-opus-5-5, claude-sonnet-5-5, claude-fable-5-1, claude-mythos-5-1 with tool_choice any/tool: 400 error (Forced tool use not supported); auto and none still work
- input_examples with an example that is invalid against input_schema: 400 error
- input_examples not supported on server tools (web search, code execution) or the computer use / browser use client toolsets

### Gotchas

- tool_choice any/tool prefills the assistant message: no natural-language text before tool_use, even if asked
- Forced tool use skips thinking on every model that accepts it: no thinking block in the response
- Changing tool_choice invalidates cached message blocks (prompt caching)
- tool_choice defaults: auto when tools are provided, none when no tools
- A parameter asking for the model's thinking or step-by-step reasoning may trigger a reasoning_extraction refusal; ask for a short explanation or evidence instead
- Claude often writes text before tool_use; do not parse it for fixed formatting
- Description quality is the biggest factor in tool performance
- Client toolsets (computer use, browser use) are a single entry with no `name`

### Use when

- You need Claude to call your own function, API or database
- Claude picks the wrong tool or wrong parameters (improve descriptions, add input_examples, consolidate tools)
- Inputs are nested or format-sensitive (use input_examples)
- You must guarantee a tool call on a supported model (tool_choice any or tool)
- Many similar tools like create_pr/review_pr/merge_pr (consolidate with an action parameter, namespace names)
- Tool responses are bloated (return only high-signal fields and stable identifiers)

### Not when

- You need guaranteed call or schema-valid inputs on claude-opus-5-5, claude-sonnet-5-5 and other models that reject forced tool use: use tool_choice auto with strict tool use, or structured outputs for a fixed JSON response shape
- You want Claude to explain before calling a tool: do not force; use auto plus a prompt instruction
- Claude should call Anthropic-run tools (web search, code execution): those are server tools, not custom tools

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5",
    max_tokens=1024,
    tools=[{
        "name": "get_weather",
        "description": "Get the current weather in a given location",
        "input_schema": {
            "type": "object",
            "properties": {"location": {"type": "string", "description": "The city and state, e.g. San Francisco, CA"}},
            "required": ["location"],
        },
    }],
    tool_choice={"type": "tool", "name": "get_weather"},
    messages=[{"role": "user", "content": "What's the weather like in San Francisco?"}],
)
```

### Sub-features

- Forced tool use: tool_choice {"type":"any"} or {"type":"tool","name":...} forces a tool call; not supported on several newest models (400 error) or with manual extended thinking.
- input_examples: Optional array of schema-valid example inputs per tool, included in the prompt to show Claude correct usage.

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools (lines 1-36 (frontmatter models/platforms), 38-60 (tool definition fields), 111-117 (best practices), 190-203 (input_examples limits), 205-235 (forced tool use table), 262-296 (tool_choice options, prefill, thinking, strict), 395-428 (availability))


## Parallel tool use

Docs page: agents-and-tools/tool-use/parallel-tool-use (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

Messages API: stable (frontmatter supportedPlatforms lists stable for the Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed) and Microsoft Foundry). The page also says availability is 'available or in beta, depending on the API': the Managed Agents section lists Beta on the Claude API and Claude Platform on AWS. The page states no beta header and no version date, and no platform difference beyond the availability table.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. ZDR/HIPAA eligibility: not stated in docs.

### What it does

Claude can return several tool_use blocks in one assistant turn, and your code decides whether to run them concurrently or sequentially. You return all tool_result blocks together in the next user message. It is on by default and can be turned off with disable_parallel_tool_use inside tool_choice.

### Enable

On by default, nothing to enable. To turn it off, set tool_choice to {"type": "auto", "disable_parallel_tool_use": true}; the field sits inside tool_choice, not at the top level.

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Exception: with disable_parallel_tool_use and tool_choice type any or tool, Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5 and Sonnet 5.5 do not support those tool_choice types.

### Cost impact

not stated in docs. The page describes no extra charge or discount for parallel calls.

### Limits

- At most 1 tool call per response when disable_parallel_tool_use is set with tool_choice type auto
- Exactly 1 tool call per response when disable_parallel_tool_use is set with tool_choice type any or tool
- One tool_result per tool_use block, all in one user message (no numeric cap stated)

### Cannot combine with

- disable_parallel_tool_use with tool_choice type any or tool on Claude Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Opus 5.5 and Sonnet 5.5: those tool_choice types are not supported (HTTP status and error text not stated in docs)
- Computer use and browser use batch actions: these must run sequentially in order and stop at the first failure, so parallel execution does not apply

### Gotchas

- Putting disable_parallel_tool_use at the top level of the request does not work; the page says it is not a top-level parameter.
- One user message per tool_result reduces parallel calls in later turns; put all tool_result blocks in one user message.
- Text content before tool_result blocks in that user message breaks the formatting rule.
- A call you skip (for example after an earlier failure in a sequential batch) still needs a tool_result with is_error: true, or the history is malformed.
- Claude Fable 5.1 may issue fewer parallel calls in long agent loops (custom coding agents, bash and text editor harnesses, computer use) where the next reads are only implied; add the batching instruction from the linked Fable 5.1 prompting guide.
- Dependent calls run in parallel can fail; return is_error: true with the natural error and Claude reissues on the next turn. Adding 'Only batch tool calls that are independent of each other.' to the system prompt reduces this.

### Use when

- A response has stop_reason tool_use with more than one tool_use block and your loop only handles the first one or errors on the rest.
- Independent read-only lookups (weather in two cities, several file reads) that would benefit from running concurrently.
- Average tool calls per message is not above 1.0 when you expect parallel calls (the page says it should be > 1.0 if parallel calls are working); check tool result formatting first, the page's most common cause.
- Your history has one user message per tool_result, the most common cause of lost parallelism.
- A workflow with side effects or ordering dependencies where you want at most one tool call per response: tools like these might be better run sequentially, and setting disable_parallel_tool_use caps Claude at one call per response.

### Not when

- You use the SDK Tool Runner, which already handles multiple tool calls and result formatting; write the manual pattern only for custom batching, ordering or error handling.
- You are driving computer use or browser use: their batch actions must run sequentially and stop at the first failure, so parallel execution is the wrong choice.
- Your calls need a fixed order with shared state: that is your own sequencing in the application, since the page says execution order is your decision.

### Example

```python
{"tool_choice": {"type": "auto", "disable_parallel_tool_use": true}}
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use (lines 1-27 frontmatter (supportedModels, supportedPlatforms); 37-55 execution semantics; 56-180 test script; 181-223 maximizing (Fable 5.1 note at 221); 224-291 disable, auto case at 228-290; 292-355 exactly-one case (unsupported models at 294); 356-425 troubleshooting; 442-463 availability)


## Tool runner

Docs page: agents-and-tools/tool-use/tool-runner (read by Sonnet (unstable feature), checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

beta on every model and every listed platform (Claude API, Amazon Bedrock, Bedrock bedrock-runtime, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed), Microsoft Foundry). No beta header named for the tool runner itself (it is called through client.beta.messages). Managed Agents: beta on Claude API and Claude Platform on AWS only (session tool runner in Python, TypeScript, Go SDKs).

Claude API: beta; Amazon Bedrock and Bedrock (bedrock-runtime): beta; Claude Platform on AWS: beta; Claude Models on Google Cloud (Anthropic managed and Google managed): beta; Microsoft Foundry: beta. ZDR/HIPAA eligibility: not stated in docs.

### What it does

An SDK helper that runs the tool-use loop for you: it executes your tools when Claude calls them, sends the results back, and manages conversation state until Claude returns a message with no tool use. Wraps tool exceptions as is_error results and gives type-safe tool definitions.

### Enable

Python: client.beta.messages.tool_runner(model=..., max_tokens=..., tools=[...], messages=[...]) with tools defined by @beta_tool (async: @beta_async_tool). TypeScript: betaZodTool() / betaTool(). Other SDKs: C# BetaRunnableTool, Go toolrunner.NewBetaToolFromJSONSchema, Java BetaRunnableTool, PHP BetaRunnableTool, Ruby Anthropic::BaseTool.

### Models

Page lists: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Availability section: "beta on every model".

### Cost impact

No pricing stated in docs for the runner itself. Each loop iteration is a separate Messages API request billed normally (inferred: not stated). cache_control on tool results can reduce repeated cost.

### Limits

- max_iterations optional cap on loop turns (csharp, php: maxIterations; java: .maxIterations(); go: MaxIterations); default: unlimited, not stated in docs (runner loops until a message has no tool use)
- Example max_tokens=1024 and max_iterations=10 are sample values only
- TypeScript Zod tools require Zod 3.25.0 or higher

### Cannot combine with

- Compaction at a token threshold (compact_20260112 entry in context_management.edits) and compact_before_next_turn() on demand cannot both be used on one runner: a runner can't compact on demand while its context_management holds a compact_20260112 entry
- PHP: streaming not available
- C#: no hook to inspect or modify tool results (use BetaToolError to control error content); cannot add cache_control to results
- Go and Java: cannot intercept tool errors before they are sent to Claude; Go and Java cannot set cache_control on the outer tool_result (Go: inner content blocks only; Java: inner text block via ofBlocks())
- Ruby and PHP: no hook returning tool results (Ruby: read runner.params[:messages]; PHP: use pushMessages())
- For human-in-the-loop approval, custom logging or conditional execution, docs say use the manual loop instead

### Gotchas

- Claude's generated tool input is NOT validated at runtime (TypeScript note): validate inside the run function
- Tool exceptions are caught and returned to Claude as tool_result with is_error: true, carrying the exception message only (Python: type and message), not the stack trace
- Only the Python SDK logs a failed tool (full stack trace via logging). Python, TypeScript and Java read ANTHROPIC_LOG=info|debug; Go, Ruby, C#, PHP do not read it and log no failed tool, so catch and log inside the tool function
- Compaction: the runner does not add the beta for you; create the runner with the compact-2026-01-12 beta when using compact_20260112
- Modifying message history inside the loop (Python append_messages(), TS setMessagesParams()/pushMessages(), C# SetParams()/PushMessages(), Java setNextParams(), PHP setMessagesParams()/pushMessages()) makes the runner skip its automatic append for that turn: you must append the assistant message and tool result yourself or the conversation won't progress
- Modify state only conditionally so the loop can still exit when there are no tool calls; bound with max_iterations
- Python set_messages_params() changes request params (e.g. max_tokens) WITHOUT taking over history
- C#: runner still runs matched tools and discards auto-built results when you take over, so a tool you also run yourself in the loop body runs twice
- Go runner always appends assistant message and tool results unconditionally; modifying Params does not suppress it
- Ruby: next_message has already appended assistant message and tool result when it returns; feed_messages between turns does not take over; reassigning runner.params[:messages] or feed_messages inside each_message/each_streaming does
- Python async client needs @beta_async_tool with async def
- A tool returns a string (single text block) or content blocks; encode structured data like JSON or numbers as a string first
- Python modifying tool results: use runner.generate_tool_call_response() then runner.append_messages(message, tool_response) so the original is not appended; TS generateToolResponse() edits in place and runner appends it
- Java SDK marks tools strict: true automatically and has no until_done() shortcut (iterate and keep last message)

### Use when

- You hand-write a while loop that checks stop_reason == tool_use, runs tools and appends tool_result blocks
- You want automatic is_error wrapping of tool exceptions and JSON schema derived from type hints/docstrings (@beta_tool) or Zod
- You need only the final answer after all tool calls: runner.until_done() (TS: await the runner; C#: RunUntilDoneAsync(); Go: RunToCompletion(ctx); PHP: runUntilDone())
- You want to stream each turn's events while the runner handles tool execution (stream=True)
- Long agent loops needing automatic compaction (compact_20260112) or on-demand compaction via compact_before_next_turn()
- You want to add cache_control to large tool results (e.g. document search) between turns

### Not when

- You need human-in-the-loop approval, custom logging or conditional execution of tool calls: use the manual loop (Handle tool calls page)
- PHP and you need streaming: not available
- Managed Agents session: the session itself runs the agent loop; use the session tool runner to run custom tool calls only

### Example

```python
import json
from anthropic import Anthropic, beta_tool

client = Anthropic()

@beta_tool
def get_weather(location: str, unit: str = "fahrenheit") -> str:
    """Get the current weather in a given location.

    Args:
        location: The city and state, e.g. San Francisco, CA
        unit: Temperature unit, either 'celsius' or 'fahrenheit'
    """
    return json.dumps({"temperature": "20°C", "condition": "Sunny"})

@beta_tool
def calculate_sum(a: int, b: int) -> str:
    """Add two numbers together.

    Args:
        a: First number
        b: Second number
    """
    return str(a + b)

runner = client.beta.messages.tool_runner(
    model="claude-opus-5-5",
    max_tokens=1024,
    tools=[get_weather, calculate_sum],
    messages=[
        {
            "role": "user",
            "content": "What's the weather like in Paris? Also, what's 15 + 27?",
        }
    ],
)
final_message = runner.until_done()
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-runner (lines 1-40 (frontmatter: status, models, platforms); 41-130 (basic usage); 131-175 (iterating, until_done, max_iterations); 176-330 (advanced, taking over history); 331-470 (compaction, debugging, error interception); 471-560 (modifying tool results); 561-600 (streaming); 640-680 (availability))


## Bash tool

Docs page: agents-and-tools/tool-use/bash-tool (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

Stable. Tool version bash_20250124 needs no beta header. The older bash_20241022 needs the beta header computer-use-2024-10-22 and works only with the retired Claude Sonnet 3.5 model. Stable on all listed platforms.

Stable on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed), and Microsoft Foundry. Zero data retention: eligible, excluding Covered Models. HIPAA: eligible. Client-side tool, so it runs in your environment.

### What it does

The bash tool lets Claude request shell commands. Your application runs them in a bash session it owns, keeps state between calls, and returns stdout and stderr as a tool_result. Claude never executes anything itself.

### Enable

Add {"type": "bash_20250124", "name": "bash"} to the tools array of a Messages API request. The name must be "bash". No input_schema is needed.

### Models

Every model in the page frontmatter: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. The page says it is available on every model.

### Cost impact

The tool definition adds input tokens to every request that includes it: 325 tokens for Claude 4.7 and later models and Claude Mythos Preview, and 244 tokens for Claude 4.6 and earlier. Command output, error messages and file contents are billed as input tokens on later turns. The per-model tool use system prompt also applies whenever any tool is present.

### Limits

- Tool definition overhead: 325 input tokens (Claude 4.7+ and Mythos Preview) or 244 input tokens (Claude 4.6 and earlier)
- Tool results are not truncated by the API; an oversized request is rejected, so truncate output in your application
- Example timeout in docs: 30 seconds per command (application-defined, not an API limit)
- Example output truncation: 100 lines (application-defined)
- Example audit log preview: first 200 characters of output (application-defined)

### Cannot combine with

- bash_20241022 requires the anthropic-beta: computer-use-2024-10-22 header and works only with retired Claude Sonnet 3.5; use bash_20250124 for new integrations
- Interactive commands (vim, less, password prompts, anything waiting on stdin) hang the session because the sentinel line never arrives
- GUI applications are not supported; the session is command-line only
- Code execution tool runs in a separate Anthropic-hosted container; state is not shared between the two environments

### Gotchas

- The API does not run commands. Your app must run each tool_use command and return a tool_result for every tool_use block, all in the next user message.
- If your app never implements the loop, Claude's requested commands never execute and the conversation stalls at stop_reason tool_use.
- A hung command blocks the session forever unless you add a timeout that kills the process group and restarts the session.
- A restart clears the working directory, environment variables and running processes.
- The allowlist check in the docs is a tripwire, not a security boundary: it does not catch an operator glued to a word such as cat data.txt|grep x. Isolate the session in a container or VM as the least-privileged user.
- Redact credentials and secrets from output before returning it to Claude.
- Failed commands and timeouts should be returned with is_error: true so Claude knows the call failed.
- Use this tool only when your app executes the commands; for Anthropic's sandboxed container use the Code execution tool instead.

### Use when

- You are building an agent that must run build, test or package commands such as pytest, npm run build or git status in a project on your own machine or server.
- You need Claude to automate system tasks such as file processing, disk checks or running scripts it wrote earlier, in a session where state (cd, exported variables, created files) must persist between commands.
- Code contains a tool loop that handles a tool_use block with name bash or stop_reason tool_use by running shell commands.
- An error such as bash: command not found or Permission denied comes back from a command Claude requested.
- You want Claude to install packages and then use them in later steps of one task, for example pip install followed by python script.py.

### Not when

- Claude should run Python or data analysis in Anthropic's managed sandbox with no local infrastructure: use the Code execution tool.
- You need Claude to view or edit files with structured view, create, str_replace and insert operations: use the Text editor tool, which pairs with bash rather than replacing it.
- The task needs a GUI, an interactive terminal program, or a hosted environment you do not control and cannot isolate: those are outside the bash tool's scope.

### Example

```python
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    tools=[{"type": "bash_20250124", "name": "bash"}],
    messages=[
        {"role": "user", "content": "List all Python files in the current directory."}
    ],
)

print(response)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/bash-tool (lines Frontmatter 1-44 (status, zdr, supportedModels, supportedPlatforms); Quick start 52-106; How it works and Parameters 108-150; Tool versions 152-156; Implement the bash tool 180-367; Handle errors 369-427; Best practices 429-512; Security 514-525; Pricing 527-542; Limitations 566-572; Availability 594-615)


## Memory tool

Docs page: agents-and-tools/tool-use/memory-tool (read by Haiku, checked by 3 Haiku verifiers, 1 field(s) adjudicated by Sonnet)

### Status and availability

stable. No beta header is required: the page says the memory tool itself "doesn't require a beta header". The SDK helper surfaces live in the SDK beta namespace (client.beta.messages.tool_runner, BetaLocalFilesystemMemoryTool) but that is not a beta header. Platform status is stable on Claude API, Bedrock, Bedrock runtime, Claude Platform on AWS, Google Cloud (both managed modes) and Microsoft Foundry; no platform differs.

Claude API: stable. Amazon Bedrock: stable (including bedrock-runtime). Claude Platform on AWS: stable. Claude Models on Google Cloud (Anthropic managed and Google managed): stable. Microsoft Foundry: stable. Zero data retention: eligible, excluding Covered Models; client-side storage where you control retention. HIPAA: eligible. Applicable endpoint: /v1/messages with the memory tool.

### What it does

Claude stores and reads notes across conversations in a directory of memory files under /memories. Claude only requests file operations (view, create, str_replace, insert, delete, rename); your application runs them against storage you control and returns results as tool_result blocks.

### Enable

Add {"type": "memory_20250818", "name": "memory"} to the Messages API tools array, and implement a client-side handler for each memory command (Python helper: BetaLocalFilesystemMemoryTool).

### Models

All models. The page says "available on every model" and lists "All models" on the Messages API. The frontmatter supportedModels list includes claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. Text says it is available on Claude 4 and later models.

### Cost impact

Not stated in docs. The page gives no per-use charge or token figures for the memory tool. Each memory operation is a normal tool_use and tool_result round trip in the Messages API, so the usual token cost of those turns applies.

### Limits

- view truncates text file views longer than 16,000 characters (Claude tool description); use view_range to page
- A file with more than 999,999 lines returns an error
- view on a directory lists 2 levels deep
- view_range is [start_line, end_line], with -1 as end_line meaning end of file; lines are 1-indexed
- Directory listings exclude hidden items (names starting with .) and node_modules
- view displays image files: .jpg, .jpeg, .png
- Memory root is /memories; delete and rename cannot target the /memories root itself
- Per-file or total storage size cap: not stated in docs (the page says to cap it yourself)
- Tool version identifier: memory_20250818

### Cannot combine with

- Not stated in docs for direct conflicts with other tools or parameters
- Pairs with context editing (see Context editing integration) and compaction (see Using with compaction); these are described as complementary, not incompatible
- Errors on bad paths: any path outside /memories must be rejected by your handler, returned with is_error true

### Gotchas

- Nothing persists unless your handler implements the commands: Claude only requests operations, and your app runs them against its own store
- Later conversations see the same memory only when they send the same tools entry and your handler serves the same store
- Path traversal: validate every path starts with /memories and resolves inside it; reject ../ and %2e%2e%2f (see Path traversal protection)
- create on an existing path: reference behavior returns 'Error: File {path} already exists'; overwriting is also valid, pick one and document it
- str_replace fails when old_str is missing or appears more than once; make old_str unique
- rename refuses an existing destination; delete removes a directory and all its contents recursively
- Claude usually refuses to write sensitive data to memory, but add your own stripping for a guarantee
- No automatic expiration: add your own cleanup of files not accessed for a long time
- Helpers are in the SDK beta namespace (client.beta.messages.tool_runner) even though no beta header is needed; Go and Ruby have no helper and run the tool-use loop themselves
- Return failures with is_error: true and the message in content, or Claude reads the error text as normal output
- The API auto-adds the memory protocol instruction to the system prompt when the tool is present; do not repeat it

### Use when

- An agent must keep project context or progress across separate sessions or conversations
- A multi-session software project needs a progress log and feature checklist that the next session reads first
- Past user feedback, decisions or lessons should shape new tasks without being re-sent in every prompt
- A long-running task would overflow the context window and should read stored notes just in time
- Symptom: the agent re-explores the same code or re-asks the same preferences in every new session

### Not when

- The information is needed only inside one conversation or fits in the prompt: keep it in context, or use compaction (server-side summary of the current conversation) instead
- Claude needs to run shell commands or touch arbitrary files on the host: use the Bash tool, a different feature (see Next steps)

### Example

```python
import anthropic
from anthropic.tools import BetaLocalFilesystemMemoryTool

client = anthropic.Anthropic()
memory = BetaLocalFilesystemMemoryTool(base_path="./memory")

runner = client.beta.messages.tool_runner(
    model="claude-opus-5-5",
    max_tokens=1024,
    messages=[
        {
            "role": "user",
            "content": "Remember that customer Acme Corp prefers email follow-ups.",
        }
    ],
    tools=[memory],
)

final_message = runner.until_done()
print(final_message.content)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool (lines Frontmatter 1-47 (status, supportedModels, platforms); How it works 56-62; Getting started 134-140; Basic usage 141-176; Implement the memory handler 178-216; Tool commands 217-409 (view 221-282 with 16,000-character truncation and 999,999 line limit; create 283-304; str_replace 305-333; insert 334-361; delete 362-384; rename 385-409); Prompting guidance 410-430; Security considerations 431-460; Error handling 461-473; Compaction and context editing 474-483; Multisession pattern 484-503; Availability 524-549)


## Fine-grained tool streaming

Docs page: agents-and-tools/tool-use/fine-grained-tool-streaming (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

Stable. No beta header is required. The page lists Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed) and Microsoft Foundry all as stable. Legacy beta header fine-grained-tool-streaming-2025-05-14 still works for tools that leave the field unset, but the per-tool field replaces it; the page gives no beta dates.

Claude API: stable. Amazon Bedrock and Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Vertex AI is not named; the Google Cloud entry is the Google managed one. Zero data retention: eligible, excluding Covered Models. HIPAA: eligible. Applies to /v1/messages.

### What it does

Streams a user-defined tool's input to your client as Claude generates it, skipping the server-side buffering and JSON validation, so the first fragment of a large parameter arrives sooner. Fragments come through the standard Streaming messages input_json_delta events, and the accumulated input may not be valid JSON.

### Enable

Set "eager_input_streaming": true on each user-defined tool, and call the API with streaming enabled (messages.stream). Omit the field for buffered streaming.

### Models

All models, per the page: "All models support fine-grained tool streaming". Listed supportedModels: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929.

### Cost impact

Not stated in docs. The page gives no pricing or token-count change for this feature.

### Limits

- max_tokens: the page example uses 65536 (example value only; not a documented limit)
- Stop reason max_tokens can cut a parameter off midway (no numeric threshold stated)
- No documented size, count or timeout limits: not stated in docs

### Cannot combine with

- Beta header fine-grained-tool-streaming-2025-05-14 cannot be combined with a computer use or browser use toolset entry; the API rejects a request that sends both (HTTP status and error text not stated in docs). Remove the header and set eager_input_streaming on the user-defined tools instead.

### Gotchas

- Partial or invalid JSON is possible: the API does not validate the input, so guard every JSON parse.
- A stop_reason of max_tokens can cut a parameter off midway; check the stop reason and retry with a higher max_tokens or repair the partial input.
- content_block_start for a tool_use block carries input: {} as a placeholder (an object), while partial_json deltas are strings; build the real value by concatenating the deltas and parsing on content_block_stop.
- An explicit eager_input_streaming: false keeps buffered streaming for that tool even when the beta header is sent.
- Without the field (and without the header) you get standard buffered streaming: nothing prints for a large parameter until it is fully generated.
- To return unparseable input to Claude, send a tool_result with is_error: true whose content is a JSON object like {"INVALID_JSON": "<input>"} serialized as a string, built with a JSON library rather than string concatenation.

### Use when

- A tool takes a large string parameter (a document, a block of code, a generated file body) and the user waits on time to first fragment.
- A UI shows a tool's arguments being written live (for example a file-write or document tool whose content streams into the screen).
- Latency-sensitive agent step where the client can start acting on partial tool input.
- Client code parses tool_use input only at content_block_stop, or the code already accumulates input_json_delta fragments.
- Symptom: a large tool call shows nothing for a long time before any output, and the tool input is large text rather than small fields.

### Not when

- Tool inputs are small or the client must act only on complete, schema-valid input: use standard buffered streaming (omit eager_input_streaming), which validates each parameter before streaming it.
- The request uses a computer use or browser use toolset entry: do not send the fine-grained beta header there; set the per-tool field on user-defined tools only.
- Non-streaming calls: the feature only changes how tool input arrives through streaming events.

### Example

```python
{
  "name": "make_file",
  "description": "Write text to a file",
  "eager_input_streaming": true,
  "input_schema": {
    "type": "object",
    "properties": {
      "filename": {"type": "string", "description": "The filename to write text to"},
      "lines_of_text": {"type": "array", "description": "An array of lines of text to write to the file"}
    },
    "required": ["filename", "lines_of_text"]
  }
}
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/fine-grained-tool-streaming (lines Frontmatter 1-30 (status, zdr, supportedModels, supportedPlatforms); Warning 41-43; How to use 45-51; example 53-126; accumulation 137-204; invalid JSON handling 210-233; Availability 255-279)


## Strict tool use

Docs page: agents-and-tools/tool-use/strict-tool-use (read by Haiku, checked by 3 Haiku verifiers)

### Status and availability

stable. The page gives no beta header and no dates. Status is the same on Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed) and Microsoft Foundry.

Claude API, Amazon Bedrock, Amazon Bedrock (bedrock-runtime), Claude Platform on AWS, Claude Models on Google Cloud (Google managed), Microsoft Foundry: all stable. Zero data retention: eligible (qualified), excluding Covered Models. HIPAA: eligible, but PHI must not appear in JSON schema definitions. Endpoint: /v1/messages.

### What it does

Setting strict: true on a tool definition makes Claude's tool_use input match your input_schema by constraining token sampling to schema-valid output (grammar-constrained sampling). The tool name is also guaranteed to be one of the provided tools or server tools.

### Enable

Add "strict": true as a top-level property of the tool definition, next to name, description and input_schema.

### Models

Page lists these supportedModels: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. The availability table says "All models".

### Cost impact

not stated in docs (the page gives no billing or token figures for strict mode)

### Limits

- Tool schemas are cached for up to 24 hours since last use (retention, not a size limit)
- No numeric size, count or timeout limits stated. The supported JSON Schema subset is defined on the structured-outputs page, not here.

### Cannot combine with

- computer_toolset_20260801 (computer use) and browser_toolset_20260801 (browser use): a request that sets strict: true on either entry is rejected (the page does not state the HTTP status or error text).

### Gotchas

- Strict mode uses a JSON Schema subset; the page links to structured-outputs for the supported keywords and does not list them here.
- Schemas are compiled into grammars and cached for up to 24 hours. PHI must not appear in input_schema property names, enum values, const values or pattern regexes.
- The page's examples set additionalProperties: false, but the page does not state that it is required for strict mode.
- The page's ZDR note and HIPAA rules cover the cached schema only; prompts and responses are not stored.

### Use when

- You parse tool inputs and get "2" where an integer was expected, or a required field is missing, and the code then throws.
- An agent loop retries tool calls only because the arguments failed validation.
- A tool takes typed or enum arguments (dates, integers in a fixed set, nested objects) that the downstream function depends on.
- A multistep agent calls several tools whose inputs must stay type-safe at scale.
- The workload is HIPAA or ZDR-sensitive and the schema contains no PHI.

### Not when

- You need Claude's final answer as validated JSON rather than a tool call: use structured outputs (build-with-claude/structured-outputs), which uses the same grammar pipeline.
- The tool is the computer use or browser use toolset (computer_toolset_20260801, browser_toolset_20260801): these reject strict: true.
- Your schema must carry PHI in property names or enums: keep PHI out of the schema, or do not use strict mode for it.

### Example

```python
{
  "name": "search_flights",
  "strict": true,
  "input_schema": {
    "type": "object",
    "properties": {
      "destination": {"type": "string"},
      "departure_date": {"type": "string", "format": "date"},
      "passengers": {"type": "integer", "enum": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
    },
    "required": ["destination", "departure_date"],
    "additionalProperties": false
  }
}
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use (lines Frontmatter 1-29 (status, models, platforms, ZDR); summary 33-35; why strict matters 48-58; quick start 60-140; how it works and computer/browser note 142-158; use cases 160-320; data retention 322-326; availability and HIPAA table 348-373)


## Text editor tool

Docs page: agents-and-tools/tool-use/text-editor-tool (read by Haiku, checked by 3 Haiku verifiers, 2 field(s) adjudicated by Sonnet)

### Status and availability

stable (no beta header). Same stable status on every platform listed below.

Claude API: stable. Amazon Bedrock: stable. Amazon Bedrock (bedrock-runtime): stable. Claude Platform on AWS: stable. Claude Models on Google Cloud (Google managed): stable. Microsoft Foundry: stable. Zero data retention: eligible, excluding Covered Models; it is a client-side tool that runs in your environment. HIPAA: eligible. Endpoint: /v1/messages with the text_editor tool.

### What it does

Gives Claude an Anthropic-defined tool to view, create, and edit local text files through the view, str_replace, create and insert commands. The tool is client-side: your application performs each file operation and returns the result as a tool_result.

### Enable

Add to the Messages API request: tools=[{"type": "text_editor_20250728", "name": "str_replace_based_edit_tool"}]. No input schema is sent.

### Models

Page says the tool is "available on every model". The frontmatter supportedModels list: claude-fable-5-2, claude-mythos-5-2, claude-fable-5-1, claude-mythos-5-1, claude-fable-5, claude-mythos-5, claude-mythos-preview, claude-opus-5-5, claude-opus-5, claude-sonnet-5-5, claude-sonnet-5, claude-haiku-5-5, claude-haiku-4-5-20251001, claude-opus-4-8, claude-opus-4-7, claude-opus-4-6, claude-sonnet-4-6, claude-opus-4-5-20251101, claude-sonnet-4-5-20250929. The page says to match the tool version to the model.

### Cost impact

Standard input and output token pricing applies, plus extra input tokens for each request that includes the tool: 974 tokens for text_editor_20250728 on Claude 4.7 and later models and Claude Mythos Preview; 745 tokens on Claude 4.6 and earlier models. Tokens for file contents returned in tool_result are not itemized in the docs.

### Limits

- max_characters: optional truncation length for view output, in characters; the page's example uses 10000 and states no minimum or maximum.
- view_range: two 1-indexed integers, start and end line; -1 as end means read to end of file; applies to files only, not directories.
- insert_line: 0 inserts at the beginning of the file; otherwise the line after which text is inserted.
- str_replace: old_str must match exactly one location (0 or more than 1 match is an error). Matching is exact including whitespace and indentation.
- No file size limit or timeout is stated in the docs.

### Cannot combine with

- max_characters is only compatible with text_editor_20250728 and later; earlier versions (text_editor_20241022, text_editor_20250124, text_editor_20250429) do not support it. The error text or HTTP status is not stated.
- Tool version must match the model: the page says to match the tool version with the model you use. Specific error for a mismatch is not stated.
- undo_edit command: present in text_editor_20241022 and removed in text_editor_20250429 and later; not available on later versions.

### Gotchas

- The tool is client-side. Claude does not touch your disk; your code must execute every command, validate paths against directory traversal, back up files before edits, and check permissions.
- The tool is schema-less: the schema is built into Claude's model and can't be modified, so you don't provide an input schema.
- Return failures as tool_result with is_error: true. Docs examples: 'Error: File not found', 'Error: Found 3 matches for replacement text...', 'Error: No match found for replacement...', 'Error: Permission denied. Cannot write to file.'
- Your code should reject a str_replace whose old_str matches more than once; the page's safe_replace example does this and warns about unintended edits.
- Line-number prefixes in view output (e.g. '1: def is_prime(n):') are not required, but they are essential for successfully using view_range and insert_line.
- view_range applies only to files; viewing a directory ignores it.
- Create backups before edits; the docs warn explicitly about important or production code.
- The docs do not state whether create overwrites an existing file.

### Use when

- A request needs Claude to read, debug or fix a local source file, such as 'There's a syntax error in my primes.py file. Can you fix it?'
- The task is precise edits to existing files (targeted str_replace), not regenerating whole files pasted into the prompt.
- Generating docstrings, comments or a README into an existing codebase, or creating unit tests from an implementation.
- The response contains a tool_use block with name str_replace_based_edit_tool and input.command of view, str_replace, create or insert.
- Refactoring code across a project where Claude must see the file and directory layout (view on a directory lists its contents).

### Not when

- Running shell commands, tests or builds: the page points to the Bash tool for that.
- Your app only needs a text suggestion applied by its own logic, with no file commands issued by the model: the text editor tool is for Claude to issue file commands that your code executes.

### Example

```python
import anthropic
client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=1024,
    tools=[{"type": "text_editor_20250728", "name": "str_replace_based_edit_tool"}],
    messages=[
        {
            "role": "user",
            "content": "There's a syntax error in my primes.py file. Can you help me fix it?",
        }
    ],
)
```

### Source

https://platform.claude.com/docs/en/agents-and-tools/tool-use/text-editor-tool (lines Frontmatter 1-30; when-to-use 43-51; use section and max_characters note 52-62; commands view 138-177, str_replace 178-204, create 205-229, insert 230-256; worked example 257-560; implementation 561-640; error handling 641-718; best practices 719-803; pricing table 804-816; change log 824-832; availability 855-876.)
