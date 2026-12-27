import type { AuthorizationPort, AuthorizationRequest, ExecutionCaller } from './core/executor.js';
export type TrustedPrincipal = {
    readonly issuer: string;
    readonly subject: string;
    readonly clientId: string;
    readonly tenantId: string;
    readonly audience: string;
    readonly scopes: readonly string[];
    readonly expiresAt: number;
};
export type GrantQuery = {
    readonly issuer: string;
    readonly subject: string;
    readonly clientId: string;
    readonly tenantId: string;
    readonly applicationId: string;
    readonly audience: string;
    readonly policyRevision: string;
};
export type PersistedGrant = GrantQuery & {
    readonly grantId: string;
    readonly scopes: readonly string[];
    readonly issuedAt: number;
    readonly expiresAt: number;
    readonly revokedAt: number | null;
};
export interface GrantStorePort {
    find(query: GrantQuery): Promise<readonly PersistedGrant[]>;
    save(grant: PersistedGrant): Promise<void>;
    revoke(grantId: string, revokedAt: number): Promise<boolean>;
}
export type GrantAuthorizationOptions = {
    readonly principal: TrustedPrincipal | null;
    readonly applicationId: string;
    readonly audience: string;
    readonly policyRevision: string;
    readonly store?: GrantStorePort;
    readonly now?: () => number;
    readonly authorizeResource?: (request: AuthorizationRequest, principal: TrustedPrincipal) => boolean | Promise<boolean>;
};
export declare function executionCallerForPrincipal(principal: TrustedPrincipal): ExecutionCaller;
export declare function hasGrantForScopes(options: {
    readonly principal: TrustedPrincipal;
    readonly applicationId: string;
    readonly audience: string;
    readonly policyRevision: string;
    readonly store: GrantStorePort;
    readonly requiredScopes: readonly string[];
    readonly now?: () => number;
}): Promise<boolean>;
export declare function createGrantAuthorization(options: GrantAuthorizationOptions): AuthorizationPort;
