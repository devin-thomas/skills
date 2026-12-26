export interface SchemaPort<Value> {
    parse(input: unknown): Value;
    toJSONSchema(): Readonly<Record<string, unknown>>;
}
/** Registers the port that describes what a caller may send, when `port` describes the result. */
export declare function setInputPort<Value>(port: SchemaPort<Value>, inputPort: SchemaPort<Value>): void;
export declare function inputPortFor<Value>(port: SchemaPort<Value>): SchemaPort<Value>;
export type JsonValue = null | string | number | boolean | readonly JsonValue[] | {
    readonly [key: string]: JsonValue;
};
export declare function cloneJsonValue(value: unknown, label?: string, seen?: Set<object>): JsonValue;
