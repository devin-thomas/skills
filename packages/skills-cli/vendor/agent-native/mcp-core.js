import { createMcpHandler as createOfficialMcpHandler, fromJsonSchema, McpServer, requireBearerAuth, } from '@modelcontextprotocol/server';
import { createGrantAuthorization, executionCallerForPrincipal, hasGrantForScopes, } from './auth.js';
import { assertNever } from './core/assert-never.js';
import { capabilitySurfaceNames, createCapabilitySurfaceMap } from './core/composition.js';
import { canonicalCapabilityId, } from './core/contracts.js';
import { executeCapability } from './core/executor.js';
import { evaluateCapabilityDiscovery, isDestructiveCapabilityExposed, } from './discovery.js';
import { createFeedback } from './feedback.js';
import { createSignInPrompts, } from './mcp-sign-in.js';
import { PACKAGE_VERSION } from './package-version.js';
const DEFAULT_ENDPOINT = '/mcp';
const DEFAULT_MAX_REQUEST_BYTES = 32 * 1024;
const MAX_REQUEST_BYTES = 1024 * 1024;
const DEFAULT_DEADLINE_MS = 10_000;
const MAX_DEADLINE_MS = 300_000;
// MCP 2025-11-25 tool names: 1 to 128 characters of ASCII letters, digits, underscore, hyphen and dot.
const TOOL_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;
// A remote handler serves many people, so it may send more feedback than a local server.
const REMOTE_FEEDBACK_PER_HOUR = 60;
function validateEndpoint(value = DEFAULT_ENDPOINT) {
    if (!value.startsWith('/') ||
        value === '/' ||
        value.includes('?') ||
        value.includes('#') ||
        value.includes('\\') ||
        value.includes('//') ||
        value.split('/').some((part) => part === '.' || part === '..') ||
        !value
            .slice(1)
            .split('/')
            .every((segment) => Array.from(segment).every((character) => /[A-Za-z0-9._~-]/.test(character)))) {
        throw new TypeError('endpoint must be an absolute URL path without query or traversal segments');
    }
    return value;
}
function validateOptions(options) {
    const endpoint = validateEndpoint(options.endpoint);
    const maxRequestBytes = options.maxRequestBytes ?? DEFAULT_MAX_REQUEST_BYTES;
    if (!Number.isSafeInteger(maxRequestBytes) ||
        maxRequestBytes < 1 ||
        maxRequestBytes > MAX_REQUEST_BYTES) {
        throw new RangeError('maxRequestBytes must be between 1 and 1048576');
    }
    const deadlineMs = validateDeadline(options.deadlineMs);
    if ((options.resolveTrustedPrincipal !== undefined || options.grantAuthorization !== undefined) &&
        options.bearerAuth === undefined) {
        throw new TypeError('trusted principal resolution requires the official bearer auth gate');
    }
    if ((options.resolveTrustedPrincipal === undefined) !==
        (options.grantAuthorization === undefined)) {
        throw new TypeError('trusted principal resolution and grant authorization must be configured together');
    }
    if (options.discoverProtected !== undefined &&
        (options.bearerAuth === undefined ||
            options.resolveTrustedPrincipal === undefined ||
            options.grantAuthorization === undefined)) {
        throw new TypeError('protected discovery requires verified principals and grant authorization');
    }
    if (options.resolveExecutionContext !== undefined &&
        (options.resolveTrustedPrincipal !== undefined || options.grantAuthorization !== undefined)) {
        throw new TypeError('custom execution context cannot be combined with grant authorization');
    }
    return { endpoint, maxRequestBytes, deadlineMs };
}
export function validateDeadline(deadlineMs = DEFAULT_DEADLINE_MS) {
    if (!Number.isSafeInteger(deadlineMs) || deadlineMs < 1 || deadlineMs > MAX_DEADLINE_MS) {
        throw new RangeError('deadlineMs must be between 1 and 300000');
    }
    return deadlineMs;
}
export function validateServerIdentity(serverInfo, instructions) {
    if (serverInfo !== undefined &&
        (typeof serverInfo.name !== 'string' ||
            serverInfo.name.trim() === '' ||
            typeof serverInfo.version !== 'string' ||
            serverInfo.version.trim() === '')) {
        throw new TypeError('serverInfo needs a non-empty name and version');
    }
    if (serverInfo?.title !== undefined &&
        (typeof serverInfo.title !== 'string' || serverInfo.title.trim() === '')) {
        throw new TypeError('serverInfo.title must be a non-empty string');
    }
    if (instructions !== undefined && typeof instructions !== 'string') {
        throw new TypeError('instructions must be a string');
    }
    return {
        serverInfo: serverInfo === undefined
            ? { name: 'uppercut-agent-native', version: PACKAGE_VERSION }
            : {
                name: serverInfo.name,
                ...(serverInfo.title === undefined ? {} : { title: serverInfo.title }),
                version: serverInfo.version,
            },
        ...(instructions === undefined ? {} : { instructions }),
    };
}
export function isPublicRead(definition) {
    return definition.risk === 'read' && definition.access.kind === 'public';
}
export function serverBindingsFor(registry, definition) {
    return registry.bindings.filter((binding) => binding.capabilityId === canonicalCapabilityId(definition.identity) &&
        binding.targets.includes('server'));
}
export function resolveToolNames(registry, options) {
    const names = new Map();
    const used = new Set();
    for (const definition of registry.definitions) {
        const name = options.toolName === undefined
            ? mcpToolName(definition.identity)
            : options.toolName(definition);
        if (typeof name !== 'string' || !TOOL_NAME_PATTERN.test(name)) {
            throw new TypeError('toolName must return 1 to 128 characters of A-Z, a-z, 0-9, _, - or .');
        }
        if (used.has(name))
            throw new TypeError('toolName must return a unique name per capability');
        used.add(name);
        names.set(canonicalCapabilityId(definition.identity), name);
    }
    return names;
}
function isFeedback(value) {
    return 'observe' in value;
}
// A remote handler answers different people, so nothing one of them did may show to another.
function remoteFeedback(options) {
    if (options === undefined)
        return undefined;
    if (!isFeedback(options)) {
        return { maxPerHour: REMOTE_FEEDBACK_PER_HOUR, ...options, callers: 'many' };
    }
    if (options.callers !== 'many') {
        throw new TypeError("feedback for a remote handler must be created with callers: 'many'");
    }
    return options;
}
/** Creates one feedback instance for a handler and adds its sentence to the instructions. */
export function resolveFeedback(options, toolNames, instructions) {
    if (options === undefined)
        return {};
    const names = [...toolNames.values()];
    // The registry's names stay out of it: discovery may hide some of them from a caller. Each
    // connection passes the names it lists.
    const feedback = isFeedback(options) ? options : createFeedback(options);
    for (const tool of feedback.tools) {
        if (names.includes(tool.name)) {
            throw new TypeError(`feedback adds ${tool.name}, and a capability already uses that name`);
        }
    }
    if (feedback.instruction === '')
        return { feedback };
    return {
        feedback,
        instructions: instructions === undefined || instructions.trim() === ''
            ? feedback.instruction
            : `${instructions.trimEnd()} ${feedback.instruction}`,
    };
}
// The verified person behind a call. Everybody else counts as anonymous.
function feedbackCaller({ caller }) {
    return caller.kind === 'authenticated' ? caller.subject : undefined;
}
// Failures that are the server's to fix. Bad input, denied access and hidden tools are not.
function isUnexpectedFailure(reason) {
    return (reason === 'handler-failed' ||
        reason === 'invalid-output' ||
        reason === 'result-not-serializable' ||
        reason === 'adapter-error');
}
function reportFailure(projection, failure) {
    if (projection.onToolFailure === undefined)
        return;
    try {
        const pending = projection.onToolFailure(Object.freeze(failure));
        if (pending instanceof Promise)
            pending.catch(() => undefined);
    }
    catch {
        // The hook is diagnostic only; it must not change the tool result.
    }
}
export function mcpToolName(identity) {
    return capabilitySurfaceNames(identity).mcp;
}
function sdkSchema(schema) {
    // The Workerd validator annotates nested schemas, so give the SDK its own mutable JSON copy.
    return fromJsonSchema(JSON.parse(JSON.stringify(schema)));
}
function resultSchema(schema) {
    return {
        type: 'object',
        properties: { result: schema },
        required: ['result'],
        additionalProperties: false,
    };
}
function toolError(message) {
    return {
        content: [{ type: 'text', text: message }],
        isError: true,
    };
}
// What the binding chose to tell its caller. An error result is exempt from the output schema.
function declaredToolError(error) {
    return {
        ...toolError(`${error.code}: ${error.message}`),
        structuredContent: {
            error: { code: error.code, message: error.message, ...error.details },
        },
    };
}
// What a declared error can say about a person. Its code stays usable in feedback reports.
function errorText({ error }) {
    return error === undefined ? undefined : [error.message, error.details];
}
function deadlineToolError(risk) {
    return toolError(risk === 'read'
        ? 'Capability execution exceeded its deadline.'
        : 'Capability execution exceeded its deadline; the write may have completed. Do not retry without checking its state.');
}
function executorError(reason) {
    switch (reason) {
        case 'capability-missing':
        case 'invalid-identity':
        case 'unauthorized':
            return 'Capability not found.';
        case 'invalid-input':
            return 'Capability input is invalid.';
        case 'binding-unavailable':
        case 'binding-ambiguous':
        case 'authorization-error':
        case 'invalid-output':
        case 'handler-failed':
        case 'deadline-exceeded':
            return 'Capability execution is unavailable.';
        default:
            return assertNever(reason);
    }
}
function failureToolError({ reason, error }, risk) {
    if (error !== undefined)
        return declaredToolError(error);
    return reason === 'deadline-exceeded'
        ? deadlineToolError(risk)
        : toolError(executorError(reason));
}
function defaultContext() {
    return {
        caller: { kind: 'anonymous' },
        authorization: {
            authorize: (request) => request.risk === 'read' && request.access.kind === 'public',
        },
    };
}
function httpConnectionPolicy(requestInfo, authInfo, options, signIn) {
    const resolvePrincipal = async () => authInfo === undefined || options.resolveTrustedPrincipal === undefined
        ? null
        : await options.resolveTrustedPrincipal(authInfo);
    return {
        ...(signIn === undefined ? {} : { signIn }),
        discover: async (candidate) => {
            if (isPublicRead(candidate)) {
                return (await options.canDiscover?.(candidate, requestInfo)) ?? true;
            }
            const auth = options.grantAuthorization;
            const principal = await resolvePrincipal();
            if (principal === null ||
                authInfo === undefined ||
                auth === undefined ||
                auth.store === undefined ||
                candidate.access.kind !== 'protected')
                return false;
            const hasGrant = await hasGrantForScopes({
                principal,
                applicationId: auth.applicationId,
                audience: auth.audience,
                policyRevision: auth.policyRevision,
                store: auth.store,
                requiredScopes: candidate.access.scopes,
                ...(auth.now === undefined ? {} : { now: auth.now }),
            });
            if (!hasGrant || options.discoverProtected === undefined)
                return false;
            return await options.discoverProtected(candidate, requestInfo, authInfo);
        },
        resolveExecutionContext: async () => {
            if (options.resolveExecutionContext !== undefined) {
                return await options.resolveExecutionContext(requestInfo, authInfo);
            }
            const principal = await resolvePrincipal();
            return {
                caller: principal === null ? { kind: 'anonymous' } : executionCallerForPrincipal(principal),
                authorization: options.grantAuthorization === undefined
                    ? defaultContext().authorization
                    : createGrantAuthorization({
                        ...options.grantAuthorization,
                        principal,
                    }),
            };
        },
    };
}
/**
 * Builds one MCP server instance whose tools are the registry's discoverable definitions. Every
 * transport uses this builder; the policy carries what depends on the connection.
 */
export async function buildMcpServer(registry, projection, policy, appRegistration) {
    // Declare tools even when discovery hides every definition, so tools/list answers with an
    // empty list instead of method-not-found.
    const server = new McpServer({ ...projection.serverInfo }, {
        capabilities: { tools: { listChanged: true } },
        ...(projection.instructions === undefined ? {} : { instructions: projection.instructions }),
    });
    if (policy === undefined)
        return server;
    const deadlineMs = projection.deadlineMs;
    let visibleAppResources = new Map();
    const visibleToolNames = [];
    const listedTools = [];
    for (const definition of registry.definitions) {
        const serverBindings = serverBindingsFor(registry, definition);
        if (serverBindings.length !== 1)
            continue;
        const discovery = await evaluateCapabilityDiscovery(definition, 'mcp', projection.surfaceExposure, policy.discover);
        const capabilityId = canonicalCapabilityId(definition.identity);
        const name = projection.toolNames.get(capabilityId) ?? mcpToolName(definition.identity);
        if (!discovery.visible) {
            const prompt = discovery.reason === 'surface-not-exposed' ? undefined : policy.signIn?.prompt(definition);
            if (prompt === undefined)
                continue;
            // Callable for its sign-in prompt only. It accepts any input, because an input error would
            // describe the hidden tool.
            server.registerTool(name, { inputSchema: sdkSchema({ type: 'object' }) }, () => {
                reportFailure(projection, { capabilityId, toolName: name, reason: 'unauthorized' });
                return prompt;
            });
            continue;
        }
        const failed = (reason, result, observation, error) => {
            reportFailure(projection, {
                capabilityId,
                toolName: name,
                reason,
                ...(error === undefined ? {} : { errorCode: error.code }),
                ...(observation === undefined ? {} : { observation }),
            });
            const feedback = projection.feedback;
            if (feedback === undefined || error !== undefined || !isUnexpectedFailure(reason)) {
                return result;
            }
            const client = server.server.getClientVersion();
            feedback
                .reportFailure({ tool: name, code: reason, ...(client === undefined ? {} : { client }) })
                .catch(() => undefined);
            if (feedback.hint === '')
                return result;
            return {
                ...result,
                content: [...result.content, { type: 'text', text: feedback.hint }],
            };
        };
        const inputSchema = sdkSchema(definition.input.toJSONSchema());
        const outputSchema = sdkSchema(resultSchema(definition.output.toJSONSchema()));
        const toolConfig = {
            ...(definition.title === undefined ? {} : { title: definition.title }),
            description: `${definition.description} Returns the contract value under structuredContent.result.`,
            inputSchema,
            outputSchema,
            annotations: {
                readOnlyHint: definition.risk === 'read',
                destructiveHint: definition.risk === 'destructive',
                ...(definition.risk === 'read' ? { idempotentHint: true } : {}),
            },
        };
        const appResource = appRegistration?.resources.find((resource) => resource.capabilityId === canonicalCapabilityId(definition.identity));
        if (appResource !== undefined)
            visibleAppResources.set(appResource.uri, appResource);
        const toolHandler = async (input, context) => {
            // Aborted when the client cancels the call or the connection ends. Nobody reads the result
            // then, so the operator hears of the cancellation, and of nothing the binding does next.
            const requestSignal = context.mcpReq.signal;
            const fail = (...args) => requestSignal.aborted ? args[1] : failed(...args);
            if (!isDestructiveCapabilityExposed(definition, 'mcp', projection.surfaceExposure)) {
                return fail('not-exposed', toolError('Capability not found.'));
            }
            let controller = new AbortController();
            let timer;
            const timeout = new Promise((resolve) => {
                timer = setTimeout(() => {
                    controller.abort();
                    resolve({ kind: 'timeout' });
                }, deadlineMs);
            });
            const cancel = () => {
                clearTimeout(timer);
                controller.abort();
                reportFailure(projection, { capabilityId, toolName: name, reason: 'cancelled' });
            };
            if (requestSignal.aborted)
                cancel();
            else
                requestSignal.addEventListener('abort', cancel, { once: true });
            const operation = (async () => {
                let context;
                try {
                    context = await policy.resolveExecutionContext();
                }
                catch {
                    return { kind: 'unavailable' };
                }
                projection.feedback?.observe(input, { caller: feedbackCaller(context) });
                const result = await executeCapability(registry, {
                    identity: definition.identity,
                    runtime: 'server',
                    input,
                    caller: context.caller,
                    authorization: context.authorization,
                    signal: controller.signal,
                });
                const shown = result.kind === 'success' ? result.value : errorText(result);
                if (shown !== undefined) {
                    projection.feedback?.observe(shown, { caller: feedbackCaller(context) });
                }
                return { kind: 'complete', result };
            })();
            try {
                const outcome = await Promise.race([operation, timeout]);
                if (outcome.kind === 'timeout')
                    return fail('deadline-exceeded', deadlineToolError(definition.risk));
                if (outcome.kind === 'unavailable')
                    return fail('context-unavailable', toolError('Capability execution is unavailable.'));
                if (outcome.result.kind === 'failure')
                    return fail(outcome.result.reason, failureToolError(outcome.result, definition.risk), outcome.result.observation, outcome.result.error);
                const value = outcome.result.value;
                let valueJson;
                try {
                    if (typeof value === 'number' && !Number.isFinite(value))
                        return fail('result-not-serializable', toolError('Capability result could not be serialized.'));
                    valueJson = JSON.stringify(value);
                }
                catch {
                    return fail('result-not-serializable', toolError('Capability result could not be serialized.'));
                }
                if (valueJson === undefined)
                    return fail('result-not-serializable', toolError('Capability result could not be serialized.'));
                const structuredContent = { result: JSON.parse(valueJson) };
                const text = JSON.stringify(structuredContent);
                return {
                    content: [{ type: 'text', text }],
                    structuredContent,
                };
            }
            catch {
                return fail('adapter-error', toolError('Capability execution is unavailable.'));
            }
            finally {
                clearTimeout(timer);
                requestSignal.removeEventListener('abort', cancel);
            }
        };
        visibleToolNames.push(name);
        if (policy.signIn !== undefined) {
            listedTools.push(listedTool(name, toolConfig, policy.signIn.schemes(definition), {
                input: definition.input.toJSONSchema(),
                output: resultSchema(definition.output.toJSONSchema()),
                ...(appResource === undefined ? {} : { resourceUri: appResource.uri }),
            }));
        }
        if (appResource === undefined || appRegistration === undefined) {
            server.registerTool(name, toolConfig, toolHandler);
        }
        else {
            appRegistration.registerTool(server, name, toolConfig, toolHandler, appResource.uri);
        }
    }
    if (visibleAppResources.size > 0 && appRegistration !== undefined) {
        appRegistration.registerResources(server, [...visibleAppResources.values()]);
    }
    for (const tool of projection.feedback?.tools ?? []) {
        if (policy.signIn !== undefined) {
            listedTools.push(listedTool(tool.name, tool, policy.signIn.schemes(), {
                input: tool.inputSchema,
                output: tool.outputSchema,
            }));
        }
        server.registerTool(tool.name, {
            title: tool.title,
            description: tool.description,
            inputSchema: sdkSchema(tool.inputSchema),
            outputSchema: sdkSchema(tool.outputSchema),
            annotations: tool.annotations,
        }, async (input) => await tool.call(input, {
            client: server.server.getClientVersion(),
            tools: visibleToolNames,
            caller: await policy.resolveExecutionContext().then(feedbackCaller, () => undefined),
        }));
    }
    // The SDK would list the prompt-only tools and drops `securitySchemes`, so answer the list here.
    if (policy.signIn !== undefined) {
        server.server.setRequestHandler('tools/list', () => ({ tools: listedTools }));
    }
    return server;
}
function listedTool(name, config, securitySchemes, schemas) {
    const tool = {
        name,
        ...(config.title === undefined ? {} : { title: config.title }),
        description: config.description,
        inputSchema: { ...schemas.input, type: 'object' },
        outputSchema: { ...schemas.output, type: 'object' },
        annotations: config.annotations,
        securitySchemes,
        _meta: {
            ...(schemas.resourceUri === undefined ? {} : appToolMeta(schemas.resourceUri)),
            securitySchemes,
        },
    };
    return tool;
}
/** The metadata that connects a tool to its MCP App view, in the current and the older form. */
export function appToolMeta(resourceUri) {
    return { ui: { resourceUri, visibility: ['model', 'app'] }, 'ui/resourceUri': resourceUri };
}
export function createMcpHandler(registry, options = {}) {
    return createMcpHandlerWithAppRegistration(registry, options);
}
export function createMcpHandlerWithAppRegistration(registry, options = {}, appRegistration) {
    createCapabilitySurfaceMap(registry.definitions);
    const config = validateOptions(options);
    const toolNames = resolveToolNames(registry, options);
    const projection = {
        deadlineMs: config.deadlineMs,
        toolNames,
        ...validateServerIdentity(options.serverInfo, options.instructions),
        ...resolveFeedback(remoteFeedback(options.feedback), toolNames, options.instructions),
        ...(options.surfaceExposure === undefined ? {} : { surfaceExposure: options.surfaceExposure }),
        ...(options.onToolFailure === undefined ? {} : { onToolFailure: options.onToolFailure }),
    };
    const hasPublicRead = registry.definitions.some((definition) => isPublicRead(definition) && serverBindingsFor(registry, definition).length === 1);
    const authenticationRequired = options.bearerAuth !== undefined && (options.bearerAuth.required ?? !hasPublicRead);
    const officialHandler = createOfficialMcpHandler(async (context) => await buildMcpServer(registry, projection, context.requestInfo === undefined
        ? undefined
        : httpConnectionPolicy(context.requestInfo, context.authInfo, options, options.bearerAuth?.signInPrompts === true
            ? createSignInPrompts(registry, options.bearerAuth, context.authInfo, authenticationRequired)
            : undefined), appRegistration), {
        legacy: 'stateless',
        maxRequestBodySize: config.maxRequestBytes,
    });
    const bearerGate = options.bearerAuth === undefined
        ? undefined
        : requireBearerAuth({
            verifier: options.bearerAuth.verifier,
            expectedResource: options.bearerAuth.expectedResource,
            ...(options.bearerAuth.requiredScopes === undefined
                ? {}
                : { requiredScopes: [...options.bearerAuth.requiredScopes] }),
            ...(options.bearerAuth.resourceMetadataUrl === undefined
                ? {}
                : { resourceMetadataUrl: options.bearerAuth.resourceMetadataUrl }),
        });
    return async (request) => {
        if (new URL(request.url).pathname !== config.endpoint) {
            return new Response(JSON.stringify({ error: { code: 'not_found', message: 'Not found.' } }), {
                status: 404,
                headers: { 'content-type': 'application/json; charset=utf-8' },
            });
        }
        let authInfo;
        if (bearerGate !== undefined &&
            (authenticationRequired || request.headers.has('authorization'))) {
            const gated = await bearerGate(request);
            if (gated instanceof Response)
                return gated;
            authInfo = gated;
        }
        return officialHandler.fetch(request, authInfo === undefined ? {} : { authInfo });
    };
}
