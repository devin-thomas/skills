import { canonicalCapabilityId } from './core/contracts.js';
export function isDestructiveCapabilityExposed(definition, surface, exposure) {
    return (definition.risk !== 'destructive' ||
        exposure?.[surface]?.destructive?.includes(canonicalCapabilityId(definition.identity)) === true);
}
export async function evaluateCapabilityDiscovery(definition, surface, exposure, authorize) {
    if (!isDestructiveCapabilityExposed(definition, surface, exposure)) {
        return { visible: false, reason: 'surface-not-exposed' };
    }
    const publicRead = definition.risk === 'read' && definition.access.kind === 'public';
    if (authorize === undefined) {
        return publicRead ? { visible: true } : { visible: false, reason: 'authorization-unavailable' };
    }
    try {
        if (await authorize(definition))
            return { visible: true };
    }
    catch {
        return { visible: false, reason: 'authorization-denied' };
    }
    return { visible: false, reason: 'authorization-denied' };
}
