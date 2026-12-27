import { type AuthInfo, type CallToolResult } from '@modelcontextprotocol/server';
import type { CapabilityDefinition } from './core/contracts.js';
import type { CapabilityRegistry } from './core/registry.js';
export type McpSecurityScheme = {
    readonly type: 'noauth';
} | {
    readonly type: 'oauth2';
    readonly scopes: readonly string[];
};
export type McpSignInPrompts = {
    /** What a listed tool declares. Without a definition, the tool is not a capability. */
    readonly schemes: (definition?: CapabilityDefinition<unknown, unknown>) => readonly McpSecurityScheme[];
    /** The answer to a call the caller's token does not cover, or undefined when it does. */
    readonly prompt: (definition: CapabilityDefinition<unknown, unknown>) => CallToolResult | undefined;
};
export type McpSignInOptions = {
    readonly expectedResource: URL;
    readonly requiredScopes?: readonly string[];
    readonly resourceMetadataUrl?: string;
};
export declare function createSignInPrompts(registry: CapabilityRegistry, options: McpSignInOptions, authInfo: AuthInfo | undefined, tokenRequired: boolean): McpSignInPrompts;
