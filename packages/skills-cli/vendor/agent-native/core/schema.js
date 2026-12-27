// Kept beside the port, not on it: a port that wraps another one with `{ ...port, parse }` must
// keep its own `parse`.
const inputPorts = new WeakMap();
/** Registers the port that describes what a caller may send, when `port` describes the result. */
export function setInputPort(port, inputPort) {
    inputPorts.set(port, inputPort);
}
export function inputPortFor(port) {
    return inputPorts.get(port) ?? port;
}
export function cloneJsonValue(value, label = 'value', seen = new Set()) {
    if (value === null || typeof value === 'string' || typeof value === 'boolean')
        return value;
    if (typeof value === 'number') {
        if (!Number.isFinite(value))
            throw new TypeError(`${label} contains a non-finite number`);
        return value;
    }
    if (typeof value !== 'object') {
        throw new TypeError(`${label} contains a value that cannot be represented as JSON`);
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null && !Array.isArray(value)) {
        throw new TypeError(`${label} contains a non-JSON object`);
    }
    if (Reflect.ownKeys(value).some((key) => typeof key === 'symbol')) {
        throw new TypeError(`${label} contains a symbol property`);
    }
    if (seen.has(value))
        throw new TypeError(`${label} contains a circular reference`);
    seen.add(value);
    let result;
    if (Array.isArray(value)) {
        result = Object.freeze(value.map((item) => cloneJsonValue(item, label, seen)));
    }
    else {
        let copy = Object.create(null);
        for (const [key, item] of Object.entries(value)) {
            copy[key] = cloneJsonValue(item, label, seen);
        }
        result = Object.freeze(copy);
    }
    seen.delete(value);
    return result;
}
