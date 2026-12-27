export { createGrantAuthorization, executionCallerForPrincipal, hasGrantForScopes, } from './auth.js';
export { CapabilityCompositionError, CapabilityMigrationError, assertCompatibleCapabilityReplacement, capabilitySurfaceNames, compareCapabilityDefinitions, composeCapabilityPacks, createCapabilitySurfaceMap, defineCapabilityLifecyclePolicy, defineCapabilityMigration, defineCapabilityPack, validateCapabilityPackMigration, } from './core/composition.js';
export { CapabilityDefinitionError, canonicalCapabilityId, defineCapability, isValidCapabilityIdentity, } from './core/contracts.js';
export { CapabilityError } from './core/capability-error.js';
export { createDiagnosticObservation, DIAGNOSTIC_OBSERVATION_JSON_SCHEMA, } from './core/diagnostics.js';
export { executeCapability } from './core/executor.js';
export { bindCapability, CapabilityRegistryError, createCapabilityRegistry, } from './core/registry.js';
export { evaluateCapabilityDiscovery, isDestructiveCapabilityExposed } from './discovery.js';
