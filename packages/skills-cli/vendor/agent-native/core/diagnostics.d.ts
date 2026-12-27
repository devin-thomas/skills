export type DiagnosticStatus = 'passed' | 'failed' | 'unknown';
export type DiagnosticObservation = {
    readonly checkId: string;
    readonly status: DiagnosticStatus;
    readonly evidenceRefs: readonly string[];
};
export type DiagnosticObservationOptions = {
    readonly checkId: string;
    readonly status: DiagnosticStatus;
    readonly evidenceRefs?: readonly string[];
};
export declare const DIAGNOSTIC_OBSERVATION_JSON_SCHEMA: Readonly<Record<string, unknown>>;
export declare function createDiagnosticObservation(options: DiagnosticObservationOptions): DiagnosticObservation;
