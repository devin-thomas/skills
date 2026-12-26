import { type SchemaPort } from './schema.js';
import { type DiagnosticObservation } from './diagnostics.js';
export type CapabilityIdentity = {
    readonly namespace: string;
    readonly name: string;
    readonly majorVersion: number;
};
export type CapabilityRisk = 'read' | 'write' | 'destructive';
export type CapabilityAccessRule = {
    readonly kind: 'public';
} | {
    readonly kind: 'protected';
    readonly scopes: readonly string[];
};
export type CapabilityHttpSurface = {
    readonly path: string;
    readonly method: 'GET' | 'POST';
    /** Maps input property names to HTTP query parameter names for GET routes. */
    readonly query?: Readonly<Record<string, string>>;
};
export type CapabilityCliSurface = {
    readonly command: string;
    readonly aliases?: readonly string[];
};
export type CapabilitySurfaceOverrides = {
    readonly http?: CapabilityHttpSurface;
    readonly cli?: CapabilityCliSurface;
};
export type CapabilityDefinition<Input, Output> = {
    readonly identity: CapabilityIdentity;
    /** A short name for people, such as `Find an album`. */
    readonly title?: string;
    readonly description: string;
    readonly input: SchemaPort<Input>;
    readonly output: SchemaPort<Output>;
    readonly risk: CapabilityRisk;
    readonly access: CapabilityAccessRule;
    readonly surfaces?: CapabilitySurfaceOverrides;
};
export type CapabilityDefinitionOptions<Input, Output> = {
    readonly identity: CapabilityIdentity;
    /** A short name for people, such as `Find an album`. */
    readonly title?: string;
    readonly description: string;
    readonly input: SchemaPort<Input>;
    readonly output: SchemaPort<Output>;
    readonly risk: CapabilityRisk;
    readonly access: CapabilityAccessRule;
    readonly surfaces?: CapabilitySurfaceOverrides;
};
export declare class CapabilityDefinitionError extends TypeError {
    readonly observation: DiagnosticObservation;
    constructor(message: string);
}
export declare function isCapabilityDefinition(value: unknown): value is CapabilityDefinition<unknown, unknown>;
export declare function isValidCapabilityIdentity(identity: CapabilityIdentity): boolean;
export declare function canonicalCapabilityId(identity: CapabilityIdentity): string;
export declare function defineCapability<Input, Output>(options: CapabilityDefinitionOptions<Input, Output>): CapabilityDefinition<Input, Output>;
