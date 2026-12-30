/**
 * A step's runs as the store has them (docs/WORKFLOWS.md, *Running*): made with the store where what runs a step is there, as it always is
 * in the app (../../parts/calculations); else, where that is fetched, each act kept till it has come, and nothing asked of it before.
 */
import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import { platform } from "../../../../../lib/platform";
import type { WorkspaceDocument } from "../../document";
import { doorFor, doWith } from "../../parts/asked";
import { part, type Doors } from "../../parts/registry";
import type { RunWith } from "../../workflow/run";
import type { RunGoing } from "../../workflow/runOrder";
import type { EditorState, JobSeen } from "../types";
import type { StepRuns } from "./stepRuns";

/** What the store holds of the runs under way: none, as it is made. */
export const noRuns = () => ({
  jobsSeen: {} as Record<string, JobSeen>,
  menoWorking: {} as Record<number, { since: number; done: number; total: number }>,
  stepsReadying: {} as Record<number, { since: number; total: number; jobs: readonly string[] }>,
  runsGoing: [] as readonly RunGoing[],
  repeatPasses: {} as Record<number, { pass: number; of?: number; stopping?: true; left?: readonly number[] }>,
});

export function stepRunsOf(doc: DocumentStore<WorkspaceDocument>, set: StoreApi<EditorState>["setState"], get: StoreApi<EditorState>["getState"], on: () => object, w: Pick<RunWith, "extentOf">): StepRuns {
  const there = part("calculations");
  if (there) return there.createStepRuns(doc, set, get, w);
  let made: StepRuns | null = null;
  let left = false;
  const runs = (door: Doors["calculations"]) => (made ??= door.createStepRuns(doc, set, get, w));
  /** An act kept till what does it is there, and let go of where its page has gone before. */
  const kept = <A extends unknown[]>(act: (r: StepRuns) => (...a: A) => void) => (...a: A): void => doWith("calculations", on(), (door) => void (left || act(runs(door))(...a)));
  /** The same of one waited for: ended with nothing where it was not done. */
  const waited = <A extends unknown[], T>(act: (r: StepRuns) => (...a: A) => Promise<T>) => async (...a: A): Promise<T | undefined> => {
    const door = await doorFor("calculations", on());
    return door && !left ? act(runs(door))(...a) : undefined;
  };
  /** Whether anything can run here: with nothing that runs a job, one a file names is neither looked at nor stopped. */
  const runsJobs = () => platform().jobs !== null;
  return {
    ...noRuns(),
    runStep: waited((r) => r.runStep),
    runFrom: waited((r) => r.runFrom),
    runAll: waited((r) => r.runAll),
    stopStep: kept((r) => r.stopStep),
    stopJobAlone: kept((r) => r.stopJobAlone),
    leaveSteps: () => {
      left = true;
      made?.leaveSteps();
    },
    stopAll: kept((r) => r.stopAll),
    keepRunOf: kept((r) => r.keepRunOf),
    showRun: kept((r) => r.showRun),
    showStepLog: waited((r) => r.showStepLog),
    showStepLogJob: waited((r) => r.showStepLogJob),
    showStepFiles: waited((r) => r.showStepFiles),
    lookAtJobs: async () => {
      if (made || (runsJobs() && doc.getState().steps?.some((s) => s.running))) await waited((r) => r.lookAtJobs)();
    },
    adoptJob: waited((r) => r.adoptJob),
    // (none was taken away by a page that has started none)
    jobsKept: (step) => (made ? made.jobsKept(step) : !!step.ran?.jobs?.length),
    forgetJobs: (step) => {
      if (made || (runsJobs() && step.running?.jobs.length)) kept((r) => r.forgetJobs)(step);
    },
  };
}
