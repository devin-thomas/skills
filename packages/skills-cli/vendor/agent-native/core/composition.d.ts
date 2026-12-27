import { type CapabilityDefinition, type CapabilityIdentity } from './contracts.js';
export type CapabilityPackIdentity = {
    readonly authority: string;
    readonly namespace: string;
};
export type CapabilityPack = {
    readonly identity: CapabilityPackIdentity;
    readonly source: string;
    readonly definitions: readonly CapabilityDefinition<unknown, unknown>[];
    readonly migrations?: readonly CapabilityMigration[];
    readonly lifecycle?: CapabilityLifecyclePolicy;
};
export type CapabilityPackOptions = CapabilityPack;
export type CapabilityAlias = {
    readonly name: string;
    readonly capabilityId: string;
    readonly source?: string;
};
export type CapabilityAliasPolicy = {
    readonly kind: 'none';
} | {
    readonly kind: 'explicit';
    readonly aliases: readonly CapabilityAlias[];
};
export type CapabilityPackImport = {
    readonly pack: CapabilityPack;
    readonly source: string;
    readonly aliasPolicy: CapabilityAliasPolicy;
};
export type CapabilitySurfaceNames = {
    readonly cli: string;
    readonly http: string;
    readonly mcp: string;
    readonly openApiOperation: string;
};
export type CapabilityComposition = {
    readonly definitions: readonly CapabilityDefinition<unknown, unknown>[];
    readonly aliases: ReadonlyMap<string, string>;
    readonly surfaceNames: ReadonlyMap<string, CapabilitySurfaceNames>;
    resolve(name: string): CapabilityDefinition<unknown, unknown> | undefined;
    select(identity: CapabilityIdentity): CapabilityDefinition<unknown, unknown> | undefined;
};
export type CapabilityContractChange = {
    readonly area: 'input' | 'output' | 'risk' | 'access' | 'surface';
    readonly kind: 'property-added' | 'property-removed' | 'property-renamed' | 'required-added' | 'required-removed' | 'value-changed';
    readonly path: string;
    readonly before?: unknown;
    readonly after?: unknown;
    readonly breaking: boolean;
};
export type CapabilityContractChangeReport = {
    readonly fromId: string;
    readonly toId: string;
    readonly schemaEquivalent: boolean;
    readonly changes: readonly CapabilityContractChange[];
    readonly breaking: boolean;
};
export type CapabilitySemanticReview = {
    readonly note: string;
    readonly reviewedBy: string;
};
export type CapabilityMigration = {
    readonly fromId: string;
    readonly toId: string;
    readonly semanticReview: CapabilitySemanticReview;
    readonly contract: CapabilityContractChangeReport;
};
export type CapabilityMigrationOptions = {
    readonly previous: CapabilityDefinition<unknown, unknown>;
    readonly next: CapabilityDefinition<unknown, unknown>;
    readonly semanticReview: CapabilitySemanticReview;
};
export type CapabilityLifecycleEntry = {
    readonly capabilityId: string;
    readonly state: 'supported';
} | {
    readonly capabilityId: string;
    readonly state: 'deprecated';
    readonly note: string;
} | {
    readonly capabilityId: string;
    readonly state: 'removed';
    readonly note: string;
    readonly reviewedBy: string;
};
export type CapabilityLifecyclePolicy = {
    readonly entries: readonly CapabilityLifecycleEntry[];
    get(capabilityId: string): CapabilityLifecycleEntry | undefined;
};
export type CapabilityPackMigrationOptions = {
    readonly previous: CapabilityPack;
    readonly next: CapabilityPack;
    readonly migrations: readonly CapabilityMigration[];
    readonly previousLifecycle: CapabilityLifecyclePolicy;
    readonly nextLifecycle: CapabilityLifecyclePolicy;
};
export type CapabilityPackMigrationReport = {
    readonly contractChanges: readonly CapabilityContractChangeReport[];
    readonly added: readonly string[];
    readonly removed: readonly string[];
};
export declare class CapabilityCompositionError extends Error {
    readonly kind: 'invalid-pack' | 'duplicate-identity' | 'alias-collision' | 'surface-collision';
    constructor(kind: CapabilityCompositionError['kind'], message: string);
}
export declare class CapabilityMigrationError extends Error {
    readonly kind: 'breaking-replacement' | 'invalid-migration' | 'missing-semantic-review' | 'implicit-removal' | 'invalid-lifecycle';
    constructor(kind: CapabilityMigrationError['kind'], message: string);
}
export declare function defineCapabilityPack(options: CapabilityPackOptions): CapabilityPack;
export declare function compareCapabilityDefinitions(previous: CapabilityDefinition<unknown, unknown>, next: CapabilityDefinition<unknown, unknown>): CapabilityContractChangeReport;
export declare function defineCapabilityMigration(options: CapabilityMigrationOptions): CapabilityMigration;
export declare function assertCompatibleCapabilityReplacement(previous: CapabilityDefinition<unknown, unknown>, next: CapabilityDefinition<unknown, unknown>): CapabilityContractChangeReport;
export declare function defineCapabilityLifecyclePolicy(entries: readonly CapabilityLifecycleEntry[]): CapabilityLifecyclePolicy;
export declare function validateCapabilityPackMigration(options: CapabilityPackMigrationOptions): CapabilityPackMigrationReport;
export declare function capabilitySurfaceNames(identity: CapabilityIdentity): CapabilitySurfaceNames;
export declare function createCapabilitySurfaceMap(definitions: readonly CapabilityDefinition<unknown, unknown>[]): ReadonlyMap<string, CapabilitySurfaceNames>;
export declare function composeCapabilityPacks(imports: readonly CapabilityPackImport[]): CapabilityComposition;
