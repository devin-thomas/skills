import { canonicalCapabilityId, isValidCapabilityIdentity } from './contracts.js';
import { invokeBindingHandler } from './binding-internal.js';
import { CapabilityError } from './capability-error.js';
import { createDiagnosticObservation } from './diagnostics.js';
function failure(reason, suffix, error) {
    return Object.freeze({
        kind: 'failure',
        reason,
        observation: createDiagnosticObservation({
            checkId: `UAN-002.${suffix}`,
            status: 'failed',
        }),
        ...(error === undefined ? {} : { error }),
    });
}
function isAborted(signal) {
    return signal?.aborted === true;
}
function findDefinition(registry, capabilityId) {
    return registry.definitions.find((definition) => canonicalCapabilityId(definition.identity) === capabilityId);
}
export async function executeCapability(registry, request) {
    if (!isValidCapabilityIdentity(request.identity)) {
        return failure('invalid-identity', 'invalid-identity');
    }
    const capabilityId = canonicalCapabilityId(request.identity);
    const definition = findDefinition(registry, capabilityId);
    if (definition === undefined) {
        return failure('capability-missing', 'capability-missing');
    }
    const availableBindings = registry.bindings.filter((binding) => binding.capabilityId === capabilityId && binding.targets.includes(request.runtime));
    const selectedBindings = request.bindingId === undefined
        ? availableBindings
        : availableBindings.filter((binding) => binding.id === request.bindingId);
    if (selectedBindings.length === 0) {
        return failure('binding-unavailable', 'binding-unavailable');
    }
    if (selectedBindings.length > 1) {
        return failure('binding-ambiguous', 'binding-ambiguous');
    }
    const binding = selectedBindings[0];
    if (binding === undefined) {
        return failure('binding-unavailable', 'binding-unavailable');
    }
    let parsedInput;
    try {
        parsedInput = definition.input.parse(request.input);
    }
    catch {
        return failure('invalid-input', 'invalid-input');
    }
    let authorized;
    try {
        authorized = await request.authorization.authorize({
            identity: definition.identity,
            risk: definition.risk,
            access: definition.access,
            caller: request.caller,
            input: parsedInput,
        });
    }
    catch {
        return failure('authorization-error', 'authorization-error');
    }
    if (!authorized) {
        return failure('unauthorized', 'unauthorized');
    }
    if (isAborted(request.signal)) {
        return failure('deadline-exceeded', 'deadline-exceeded');
    }
    let rawOutput;
    try {
        rawOutput = await invokeBindingHandler(binding, parsedInput, {
            capabilityId,
            runtime: request.runtime,
            caller: request.caller,
            ...(request.signal === undefined ? {} : { signal: request.signal }),
        });
    }
    catch (error) {
        return failure('handler-failed', 'handler-failed', error instanceof CapabilityError ? error : undefined);
    }
    if (isAborted(request.signal)) {
        return failure('deadline-exceeded', 'deadline-exceeded');
    }
    let output;
    try {
        output = definition.output.parse(rawOutput);
    }
    catch {
        return failure('invalid-output', 'invalid-output');
    }
    return Object.freeze({
        kind: 'success',
        capabilityId,
        bindingId: binding.id,
        value: output,
    });
}
