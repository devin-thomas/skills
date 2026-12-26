import { type CapabilityDefinition } from './core/contracts.js';
export type CapabilitySurface = 'browser' | 'cli' | 'http' | 'mcp';
export type CapabilitySurfaceExposure = Partial<Readonly<Record<CapabilitySurface, {
    readonly destructive?: readonly string[];
}>>>;
export type DiscoveryDenialReason = 'authorization-unavailable' | 'authorization-denied' | 'surface-not-exposed';
export type DiscoveryDecision = {
    readonly visible: true;
} | {
    readonly visible: false;
    readonly reason: DiscoveryDenialReason;
};
export type CapabilityDiscoveryAuthorizer = (definition: CapabilityDefinition<unknown, unknown>) => boolean | Promise<boolean>;
export declare function isDestructiveCapabilityExposed(definition: CapabilityDefinition<unknown, unknown>, surface: CapabilitySurface, exposure?: CapabilitySurfaceExposure): boolean;
export declare function evaluateCapabilityDiscovery(definition: CapabilityDefinition<unknown, unknown>, surface: CapabilitySurface, exposure?: CapabilitySurfaceExposure, authorize?: CapabilityDiscoveryAuthorizer): Promise<DiscoveryDecision>;
