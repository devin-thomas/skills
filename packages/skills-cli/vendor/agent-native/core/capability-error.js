import { cloneJsonValue } from './schema.js';
const CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
/**
 * An error a binding throws for its caller to read. The executor passes its code, message and
 * details on; every other exception becomes `handler-failed` with nothing from the exception.
 */
export class CapabilityError extends Error {
    code;
    details;
    constructor(options) {
        if (typeof options.code !== 'string' || !CODE_PATTERN.test(options.code)) {
            throw new TypeError('code must be 1 to 64 letters, digits, _, . or -, starting with a letter');
        }
        if (typeof options.message !== 'string' || options.message.trim() === '') {
            throw new TypeError('message must be a non-empty string');
        }
        const details = options.details ?? {};
        if (typeof details !== 'object' || details === null || Array.isArray(details)) {
            throw new TypeError('details must be an object');
        }
        if ('code' in details || 'message' in details) {
            throw new TypeError('details cannot replace code or message');
        }
        super(options.message);
        this.name = 'CapabilityError';
        this.code = options.code;
        const defined = Object.entries(details).filter(([, value]) => value !== undefined);
        this.details = cloneJsonValue(Object.fromEntries(defined), 'details');
    }
}
