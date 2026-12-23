import type { StepRunKept, WorkflowStep } from "../store/types";
import { byOf, optionsFor } from "./doers";
import { namesOf } from "./earlierRuns";
import { howOf, kindInfo } from "./kinds";
import type { RunRow } from "./StepCard";

/** How many of an earlier run's molecules did not read from its file, of both its exits. */
const notRead = (r: StepRunKept) => (r.results?.unread ?? 0) + (r.results?.restUnread ?? 0);

/**
 * A step's runs as its card lists them: the one shown, then those it keeps, each with how it was set - its kind, where it was another. A
 * step pasted has not run: none is shown, and its first row is an earlier run.
 */
export function runRows(s: WorkflowStep): RunRow[] {
  const by = byOf(s);
  const how = (kind: WorkflowStep["kind"], options: WorkflowStep["options"]) =>
    [kind !== s.kind ? kindInfo(kind).name : "", howOf(optionsFor(kind, by), options, by === "meno" ? kindInfo(kind).how : undefined)].filter(Boolean).join(" \u00b7 ");
  // (each named by when it was, to the second where two were in one minute)
  const names = namesOf([...(s.ran ? [s.ran.at] : []), ...(s.runs ?? []).map((r) => r.at)]);
  const first = s.ran ? 1 : 0;
  return [
    ...(s.ran ? [{ at: s.ran.at, name: names[0], said: s.ran.said, how: how(s.ran.kind ?? s.kind, s.ran.options ?? s.options), index: -1, keep: !!s.ran.keep }] : []),
    // (an earlier run's molecules that did not read from its file: said with what it said)
    ...(s.runs ?? []).map((r, i) => ({ at: r.at, name: names[first + i], said: notRead(r) ? `${r.said} · ${notRead(r).toLocaleString("en-US")} not read` : r.said, how: how(r.kind, r.options), index: i, keep: !!r.keep })),
  ];
}
