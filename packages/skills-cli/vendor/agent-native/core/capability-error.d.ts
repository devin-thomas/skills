import { type JsonValue } from './schema.js';
export type CapabilityErrorDetails = Readonly<Record<string, JsonValue>>;
export type CapabilityErrorOptions = {
    readonly code: string;
    readonly message: string;
    /** Extra JSON fields for the caller, such as a status or a request ID. Undefined ones are dropped. */
    readonly details?: Readonly<Record<string, JsonValue | undefined>>;
};
/**
 * An error a binding throws for its caller to read. The executor passes its code, message and
 * details on; every other exception becomes `handler-failed` with nothing from the exception.
 */
export declare class CapabilityError extends Error {
    readonly code: string;
    readonly details: CapabilityErrorDetails;
    constructor(options: CapabilityErrorOptions);
}
