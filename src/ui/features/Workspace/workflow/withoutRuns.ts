import type { FlowParts } from "./parts";

/** Parts without the runs their steps carry: what a picture's record holds of a workflow. */
export const withoutRuns = (parts: FlowParts): FlowParts => (parts.steps.some((s) => s.runs) ? { ...parts, steps: parts.steps.map(({ runs: _r, ...s }) => s) } : parts);
