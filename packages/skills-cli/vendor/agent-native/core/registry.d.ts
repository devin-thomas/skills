import type { CapabilityDefinition } from './contracts.js';
import { type DiagnosticObservation } from './diagnostics.js';
import type { ExecutionCaller } from './executor.js';
export type RuntimeTarget = 'browser' | 'server' | 'local';
export type ExecutionSignal = {
    readonly aborted: boolean;
};
export type BindingExecutionContext = {
    readonly capabilityId: string;
    readonly runtime: RuntimeTarget;
    /** The caller the executor authorized. Bindings use it to scope records to the caller. */
    readonly caller: ExecutionCaller;
    readonly signal?: ExecutionSignal;
};
export type CapabilityBindingOptions<Input, Output> = {
    readonly id: string;
    readonly targets: readonly RuntimeTarget[];
    readonly execute: (input: Input, context: BindingExecutionContext) => Output | Promise<Output>;
};
export type CapabilityBinding = {
    readonly id: string;
    readonly capabilityId: string;
    readonly targets: readonly RuntimeTarget[];
};
export type RegistryErrorKind = 'invalid-definition' | 'duplicate-definition' | 'invalid-binding';
export declare class CapabilityRegistryError extends Error {
    readonly kind: RegistryErrorKind;
    readonly observation: DiagnosticObservation;
    constructor(kind: RegistryErrorKind, message: string, checkId: string);
}
export type CapabilityRegistry = {
    readonly definitions: readonly CapabilityDefinition<unknown, unknown>[];
    readonly bindings: readonly CapabilityBinding[];
};
export declare function bindCapability<Input, Output>(definition: CapabilityDefinition<Input, Output>, options: CapabilityBindingOptions<Input, Output>): CapabilityBinding;
export declare function createCapabilityRegistry(definitions: readonly CapabilityDefinition<unknown, unknown>[], bindings: readonly CapabilityBinding[]): CapabilityRegistry;
