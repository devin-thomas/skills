import { type AuthInfo, type CallToolResult, McpServer, type OAuthTokenVerifier, type ServerContext, type StandardSchemaWithJSON, type ToolAnnotations } from '@modelcontextprotocol/server';
import { type GrantAuthorizationOptions, type TrustedPrincipal } from './auth.js';
import { type CapabilityDefinition } from './core/contracts.js';
import type { DiagnosticObservation } from './core/diagnostics.js';
import type { AuthorizationPort, ExecutionCaller, ExecutionFailureKind } from './core/executor.js';
import type { CapabilityBinding, CapabilityRegistry } from './core/registry.js';
import { type CapabilitySurfaceExposure } from './discovery.js';
import { type Feedback, type FeedbackOptions } from './feedback.js';
import { type McpSignInPrompts } from './mcp-sign-in.js';
/**
 * Why a tool call returned an error. Executor reasons come from the shared executor;
 * the others are adapter outcomes. No input, output, credential or exception text is included.
 */
export type McpToolFailureReason = ExecutionFailureKind | 'cancelled' | 'context-unavailable' | 'not-exposed' | 'result-not-serializable' | 'adapter-error';
export type McpToolFailure = {
    readonly capabilityId: string;
    readonly toolName: string;
    readonly reason: McpToolFailureReason;
    /** The code of the `CapabilityError` the binding threw. */
    readonly errorCode?: string;
    readonly observation?: DiagnosticObservation;
};
export type McpExecutionContext = {
    readonly caller: ExecutionCaller;
    readonly authorization: AuthorizationPort;
};
/** The name and version a client sees in the server's initialize or discover result. */
export type McpServerInfo = {
    readonly name: string;
    /** The name shown to people. Clients fall back to `name`. */
    readonly title?: string;
    readonly version: string;
};
export type McpAdapterOptions = {
    readonly endpoint?: string;
    readonly serverInfo?: McpServerInfo;
    readonly instructions?: string;
    readonly feedback?: FeedbackOptions | Feedback;
    readonly surfaceExposure?: CapabilitySurfaceExposure;
    readonly maxRequestBytes?: number;
    readonly deadlineMs?: number;
    readonly canDiscover?: (definition: CapabilityDefinition<unknown, unknown>, request: Request) => boolean | Promise<boolean>;
    readonly discoverProtected?: (definition: CapabilityDefinition<unknown, unknown>, request: Request, authInfo: AuthInfo) => boolean | Promise<boolean>;
    readonly bearerAuth?: {
        readonly verifier: OAuthTokenVerifier;
        readonly expectedResource: URL;
        readonly requiredScopes?: readonly string[];
        readonly resourceMetadataUrl?: string;
        readonly required?: boolean;
        /**
         * For hosts that ask for sign-in from a tool result, such as ChatGPT. Listed tools declare
         * their scopes in `securitySchemes`, and calling a protected tool that the token's scopes do
         * not cover returns a `mcp/www_authenticate` challenge. That confirms to a caller who knows
         * the tool's name that it exists; it is still not listed and does not run.
         */
        readonly signInPrompts?: boolean;
    };
    readonly onToolFailure?: (failure: McpToolFailure) => void | Promise<void>;
    readonly toolName?: (definition: CapabilityDefinition<unknown, unknown>) => string;
    readonly resolveTrustedPrincipal?: (authInfo: AuthInfo) => TrustedPrincipal | null | Promise<TrustedPrincipal | null>;
    readonly grantAuthorization?: Omit<GrantAuthorizationOptions, 'principal'>;
    readonly resolveExecutionContext?: (request: Request, authInfo?: AuthInfo) => McpExecutionContext | Promise<McpExecutionContext>;
};
export type McpAppResourceDefinition = {
    readonly capabilityId: string;
    readonly uri: string;
    readonly name: string;
    readonly html: string;
};
export type McpToolHandler = (input: unknown, context: ServerContext) => Promise<CallToolResult>;
export interface McpAppRegistration {
    readonly resources: readonly McpAppResourceDefinition[];
    readonly registerTool: (server: McpServer, name: string, config: {
        readonly title?: string;
        readonly description: string;
        readonly inputSchema: ReturnType<typeof sdkSchema>;
        readonly outputSchema: ReturnType<typeof sdkSchema>;
        readonly annotations: ToolAnnotations;
    }, handler: McpToolHandler, resourceUri: string) => void;
    readonly registerResources: (server: McpServer, resources: readonly McpAppResourceDefinition[]) => void;
}
/**
 * What the shared tool builder needs from a transport. Tool names, schemas, deadlines, the
 * call-time exposure check, failure reporting and execution are the same on every transport;
 * only discovery and the execution context depend on how the client connected.
 */
export type McpProjection = {
    readonly deadlineMs: number;
    readonly toolNames: ReadonlyMap<string, string>;
    readonly serverInfo: McpServerInfo;
    readonly instructions?: string;
    readonly feedback?: Feedback;
    readonly surfaceExposure?: CapabilitySurfaceExposure;
    readonly onToolFailure?: (failure: McpToolFailure) => void | Promise<void>;
};
export type McpConnectionPolicy = {
    readonly discover: (definition: CapabilityDefinition<unknown, unknown>) => Promise<boolean>;
    readonly resolveExecutionContext: () => Promise<McpExecutionContext>;
    readonly signIn?: McpSignInPrompts;
};
export declare function validateDeadline(deadlineMs?: number): number;
export declare function validateServerIdentity(serverInfo: McpServerInfo | undefined, instructions: string | undefined): Pick<McpProjection, 'serverInfo' | 'instructions'>;
export declare function isPublicRead(definition: CapabilityDefinition<unknown, unknown>): boolean;
export declare function serverBindingsFor(registry: CapabilityRegistry, definition: CapabilityDefinition<unknown, unknown>): readonly CapabilityBinding[];
export declare function resolveToolNames(registry: CapabilityRegistry, options: Pick<McpAdapterOptions, 'toolName'>): ReadonlyMap<string, string>;
/** Creates one feedback instance for a handler and adds its sentence to the instructions. */
export declare function resolveFeedback(options: FeedbackOptions | Feedback | undefined, toolNames: ReadonlyMap<string, string>, instructions: string | undefined): Pick<McpProjection, 'feedback' | 'instructions'>;
export declare function mcpToolName(identity: CapabilityDefinition<unknown, unknown>['identity']): string;
declare function sdkSchema(schema: Readonly<Record<string, unknown>>): StandardSchemaWithJSON<unknown, unknown>;
/**
 * Builds one MCP server instance whose tools are the registry's discoverable definitions. Every
 * transport uses this builder; the policy carries what depends on the connection.
 */
export declare function buildMcpServer(registry: CapabilityRegistry, projection: McpProjection, policy: McpConnectionPolicy | undefined, appRegistration?: McpAppRegistration): Promise<McpServer>;
/** The metadata that connects a tool to its MCP App view, in the current and the older form. */
export declare function appToolMeta(resourceUri: string): Record<string, unknown>;
export declare function createMcpHandler(registry: CapabilityRegistry, options?: McpAdapterOptions): (request: Request) => Promise<Response>;
export declare function createMcpHandlerWithAppRegistration(registry: CapabilityRegistry, options?: McpAdapterOptions, appRegistration?: McpAppRegistration): (request: Request) => Promise<Response>;
export {};
