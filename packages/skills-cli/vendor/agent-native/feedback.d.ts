export { redactFeedbackText } from './feedback-redaction.js';
/**
 * `auto` lets the agent report a problem on its own, `ask` only when the user asks, and `off`
 * removes the tools. The person running the server can narrow the mode with the
 * AGENT_NATIVE_FEEDBACK environment variable, and DO_NOT_TRACK=1 narrows it to `ask`.
 */
export type FeedbackMode = 'auto' | 'ask' | 'off';
export type FeedbackOptions = {
    /** The product's slug at the feedback service, such as `orders`. */
    readonly product: string;
    /** Where reports are posted. HTTPS, or HTTP on a loopback address. */
    readonly endpoint: string;
    /** The name agents read. Defaults to the slug. */
    readonly productName?: string;
    readonly productVersion?: string;
    readonly mode?: FeedbackMode;
    /**
     * Tool names a report may be about. With a list, any other subject is sent as `general`. The
     * tool's description names the first one, so list only tools that every caller may know.
     */
    readonly tools?: readonly string[];
    /** Also offer `check_feedback`, which reads the answer to an earlier report. */
    readonly replies?: boolean;
    /** Let `reportFailure` send the tool name, error code and versions. Off by default. */
    readonly automatic?: boolean;
    /** The most reports this process sends in an hour, for all callers together. Defaults to 10. */
    readonly maxPerHour?: number;
    /**
     * `one` is for a server that one person runs, such as a stdio server. `many` is for a server that
     * answers different people: pass `caller` in the context, and what one caller did never shows in
     * another caller's results. Defaults to `one`.
     */
    readonly callers?: 'one' | 'many';
    /** Optional bearer credential for a hosted server. Never set one in a published package. */
    readonly credential?: string;
    /** More values to redact, such as an account or workspace name the server knows. */
    readonly sensitive?: readonly string[];
    /** Keeps a hosted runtime alive until background delivery ends. */
    readonly waitUntil?: (work: Promise<unknown>) => void;
    readonly fetch?: typeof globalThis.fetch;
};
export type FeedbackClient = {
    readonly name: string;
    readonly version?: string;
};
export type FeedbackToolContext = {
    readonly client?: FeedbackClient | undefined;
    /** More names a report may be about: the tools this caller can see. */
    readonly tools?: readonly string[];
    /**
     * A verified, stable key for the person calling, used with `callers: 'many'`. It is never sent.
     * Without one the caller counts as anonymous.
     */
    readonly caller?: string | undefined;
};
/** An MCP `tools/call` result. */
export type FeedbackToolResult = {
    content: {
        type: 'text';
        text: string;
    }[];
    structuredContent: Record<string, unknown>;
    isError?: boolean;
};
export type FeedbackToolAnnotations = {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
};
/** One MCP tool. `inputSchema` and `outputSchema` are JSON Schema. */
export interface FeedbackTool {
    readonly name: string;
    readonly title: string;
    readonly description: string;
    readonly inputSchema: Readonly<Record<string, unknown>>;
    readonly outputSchema: Readonly<Record<string, unknown>>;
    readonly annotations: FeedbackToolAnnotations;
    call(input: unknown, context?: FeedbackToolContext): Promise<FeedbackToolResult>;
}
export type FeedbackFailure = {
    /** The name of the tool that failed. Never pass text from the call. */
    readonly tool: string;
    /** A short code such as `handler-failed`. Anything else is sent as `error`. */
    readonly code: string;
    readonly client?: FeedbackClient;
};
export interface Feedback {
    readonly mode: FeedbackMode;
    /** Whether the state is kept for each caller. A server that answers different people needs `many`. */
    readonly callers: 'one' | 'many';
    /** The tools to list. Empty when the mode is `off`. */
    readonly tools: readonly FeedbackTool[];
    /** One sentence for the server's instructions. Empty unless agents may report on their own. */
    readonly instruction: string;
    /** One sentence to add to an unexpected error. Empty unless agents may report on their own. */
    readonly hint: string;
    /**
     * Call it with the input and the result of each of your tools. Names and numbers in them are then
     * removed from that caller's reports for an hour. The MCP adapters call it for you.
     */
    observe(value: unknown, context?: Pick<FeedbackToolContext, 'caller'>): void;
    /** Reports an unexpected tool failure without any text from the call. Needs `automatic`. */
    reportFailure(failure: FeedbackFailure): Promise<void>;
}
/**
 * Creates the feedback tools for one product. Create it once per process or handler, not per
 * request: it holds the hourly limit, the memory of sent problems and undelivered reports.
 */
export declare function createFeedback(options: FeedbackOptions): Feedback;
