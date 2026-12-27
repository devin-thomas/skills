/**
 * Replaces credentials, email addresses, URL queries, absolute file paths, long random strings
 * and the given private values with `[redacted]`. It is best effort: it recognizes shapes and
 * labels, not meaning. It is made for short text. The time grows with the square of the length, so
 * cut longer text to a few thousand characters first.
 */
export declare function redactFeedbackText(text: string, sensitive?: readonly string[]): string;
/**
 * Remembers names and numbers that one caller passed through the server's tools, so that a report
 * cannot repeat them. An agent told to leave them out still copies some. The words are only ever
 * used to remove text.
 */
export declare class SeenValues {
    #private;
    /** Reads the text values of a tool's input or result, but not its property names. */
    observe(value: unknown): void;
    /** Replaces the remembered words, except those in `keep`, such as the names of tools. */
    redact(text: string, keep: readonly string[]): string;
}
