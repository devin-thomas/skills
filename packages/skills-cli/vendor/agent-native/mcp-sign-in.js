// Per-tool OAuth for hosts such as ChatGPT that ask the person to sign in from a tool result
// instead of an HTTP 401 or 403. A tool declares its scopes in `securitySchemes`, and a call without
// them returns an error whose `mcp/www_authenticate` holds the challenge.
import { bearerAuthChallengeResponse, getOAuthProtectedResourceMetadataUrl, OAuthError, OAuthErrorCode, } from '@modelcontextprotocol/server';
export function createSignInPrompts(registry, options, authInfo, tokenRequired) {
    const baseScopes = options.requiredScopes ?? [];
    const withoutScopes = tokenRequired
        ? [{ type: 'oauth2', scopes: baseScopes }]
        : [{ type: 'noauth' }];
    return {
        schemes: (definition) => definition?.access.kind === 'protected'
            ? [{ type: 'oauth2', scopes: merge(baseScopes, definition.access.scopes) }]
            : withoutScopes,
        prompt: (definition) => {
            if (definition.access.kind !== 'protected')
                return undefined;
            const held = authInfo?.scopes ?? [];
            const needed = definition.access.scopes;
            // With the scopes in the token, signing in again changes nothing: the grant is missing.
            if (needed.every((scope) => held.includes(scope)))
                return undefined;
            // A new sign-in replaces the token, so ask again for what this one can already do here.
            const kept = held.filter((scope) => registry.definitions.some(({ access }) => access.kind === 'protected' && access.scopes.includes(scope)));
            const message = authInfo === undefined
                ? 'Sign in to use this tool.'
                : 'This tool needs more access than the current sign-in has.';
            const challenge = bearerAuthChallengeResponse(new OAuthError(authInfo === undefined ? OAuthErrorCode.InvalidToken : OAuthErrorCode.InsufficientScope, message), {
                requiredScopes: [...merge(baseScopes, kept, needed)],
                resourceMetadataUrl: options.resourceMetadataUrl ??
                    getOAuthProtectedResourceMetadataUrl(options.expectedResource),
            }).headers.get('www-authenticate');
            if (challenge === null)
                return undefined;
            return {
                content: [{ type: 'text', text: message }],
                isError: true,
                _meta: { 'mcp/www_authenticate': [challenge] },
            };
        },
    };
}
function merge(...lists) {
    return [...new Set(lists.flat())];
}
