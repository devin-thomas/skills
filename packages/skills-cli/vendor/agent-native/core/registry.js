import { canonicalCapabilityId, isCapabilityDefinition } from './contracts.js';
import { createDiagnosticObservation } from './diagnostics.js';
import { getBindingRecord, setBindingRecord } from './binding-internal.js';
export class CapabilityRegistryError extends Error {
    kind;
    observation;
    constructor(kind, message, checkId) {
        super(message);
        this.name = 'CapabilityRegistryError';
        this.kind = kind;
        this.observation = createDiagnosticObservation({ checkId, status: 'failed' });
    }
}
export function bindCapability(definition, options) {
    const capabilityId = canonicalCapabilityId(definition.identity);
    if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(options.id)) {
        throw new TypeError('binding id must be a lowercase slug');
    }
    if (options.targets.length === 0 ||
        options.targets.some((target) => !['browser', 'server', 'local'].includes(target))) {
        throw new TypeError('binding targets must name one or more supported runtimes');
    }
    const targets = Object.freeze([...new Set(options.targets)]);
    const binding = Object.freeze({
        id: options.id,
        capabilityId,
        targets,
    });
    setBindingRecord(binding, {
        definition,
        async handler(input, context) {
            const parsed = input;
            return await options.execute(parsed, context);
        },
    });
    return binding;
}
export function createCapabilityRegistry(definitions, bindings) {
    let definitionIds = new Set();
    let definitionsById = new Map();
    for (const candidate of definitions) {
        if (!isCapabilityDefinition(candidate)) {
            throw new CapabilityRegistryError('invalid-definition', 'registry definition must include valid identity, schemas, risk, and access metadata', 'UAN-002.invalid-definition');
        }
        const definition = candidate;
        let id;
        try {
            id = canonicalCapabilityId(definition.identity);
        }
        catch {
            throw new CapabilityRegistryError('invalid-definition', 'registry contains an invalid capability identity', 'UAN-002.invalid-definition');
        }
        if (definitionIds.has(id)) {
            throw new CapabilityRegistryError('duplicate-definition', `registry contains duplicate identity ${id}`, 'UAN-002.duplicate-definition');
        }
        definitionIds.add(id);
        definitionsById.set(id, definition);
    }
    let bindingIds = new Set();
    for (const binding of bindings) {
        const registeredDefinition = definitionsById.get(binding.capabilityId);
        const boundDefinition = getBindingRecord(binding)?.definition;
        if (registeredDefinition === undefined ||
            boundDefinition !== registeredDefinition ||
            bindingIds.has(binding.id)) {
            throw new CapabilityRegistryError('invalid-binding', 'binding must target a registered definition and have a unique id', 'UAN-002.invalid-binding');
        }
        bindingIds.add(binding.id);
    }
    return Object.freeze({
        definitions: Object.freeze([...definitions]),
        bindings: Object.freeze([...bindings]),
    });
}
