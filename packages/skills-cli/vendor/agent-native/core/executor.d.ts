import type { CapabilityAccessRule, CapabilityIdentity, CapabilityRisk } from './contracts.js';
import { CapabilityError } from './capability-error.js';
import type { CapabilityRegistry, ExecutionSignal, RuntimeTarget } from './registry.js';
import { type DiagnosticObservation } from './diagnostics.js';
/** Verified identity fields an adapter attaches to an authenticated caller, for bindings that scope data. */
export type ExecutionCallerIdentity = {
    readonly issuer: string;
    readonly subject: string;
    readonly tenantId: string;
    readonly clientId: string;
};
export type ExecutionCaller = {
    readonly kind: 'anonymous';
} | {
    readonly kind: 'authenticated';
    readonly subject: string;
    readonly scopes: readonly string[];
    readonly identity?: ExecutionCallerIdentity;
};
export type AuthorizationRequest = {
    readonly identity: CapabilityIdentity;
    readonly risk: CapabilityRisk;
    readonly access: CapabilityAccessRule;
    readonly caller: ExecutionCaller;
    readonly input: unknown;
};
export interface AuthorizationPort {
    authorize(request: AuthorizationRequest): boolean | Promise<boolean>;
}
export type ExecuteCapabilityRequest = {
    readonly identity: CapabilityIdentity;
    readonly runtime: RuntimeTarget;
    readonly input: unknown;
    readonly caller: ExecutionCaller;
    readonly authorization: AuthorizationPort;
    readonly bindingId?: string;
    readonly signal?: ExecutionSignal;
};
export type ExecutionFailureKind = 'invalid-identity' | 'capability-missing' | 'binding-unavailable' | 'binding-ambiguous' | 'invalid-input' | 'unauthorized' | 'authorization-error' | 'invalid-output' | 'handler-failed' | 'deadline-exceeded';
export type ExecutionFailure = {
    readonly kind: 'failure';
    readonly reason: ExecutionFailureKind;
    readonly observation: DiagnosticObservation;
    /** Set with `handler-failed` when the binding threw a `CapabilityError`. */
    readonly error?: CapabilityError;
};
export type ExecutionSuccess = {
    readonly kind: 'success';
    readonly capabilityId: string;
    readonly bindingId: string;
    readonly value: unknown;
};
export type ExecutionResult = ExecutionSuccess | ExecutionFailure;
export declare function executeCapability(registry: CapabilityRegistry, request: ExecuteCapabilityRequest): Promise<ExecutionResult>;
