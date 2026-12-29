/** How each step under way is getting on, as its card says it (docs/WORKFLOWS.md, *States*): its jobs counted, those waiting their turn too; a Repeat's pass. */
import { describe, expect, it } from "vitest";
import type { JobSeen, WorkflowStep } from "../store/types";
import { cardState } from "./cardState";
import { stopAllNote } from "./earlierRuns";
import { runViews, type RunsUnderWay } from "./runViews";

const step = (over: Partial<WorkflowStep> = {}): WorkflowStep => ({ id: 1, kind: "optimise", by: "tightbind", x: 0, y: 0, ...over }) as WorkflowStep;
const seen = (states: string): Record<string, JobSeen> =>
  Object.fromEntries([...states].map((c, i) => [`j${i}`, { state: c === "d" ? "done" : c === "r" ? "running" : "waiting", created: i, ...(c !== "w" ? { started: 1000 } : { place: i }) } as JobSeen]));
const ids = (n: number) => Array.from({ length: n }, (_, i) => `j${i}`);
const none: RunsUnderWay = { steps: [], jobsSeen: {}, readying: {}, menoWorking: {}, passes: {}, quietAfter: 30 };

/** What the card of step 1 says. */
function says(under: Partial<RunsUnderWay>): string {
  const run = runViews({ ...none, steps: [step()], ...under }, 2000).get(1)!;
  return cardState(run.waiting ? "waiting" : "running", undefined, run.view, 2000).text;
}

describe("what a step under way says", () => {
  const running = (n: number) => ({ steps: [step({ running: { at: 0, input: "k", options: {}, jobs: ids(n).map((id) => ({ id, entries: [0], reads: [] })) } as never })] });

  it("counts its jobs ended, and those whose turn has not come - none said once all have begun", () => {
    expect(says({ ...running(12), jobsSeen: seen("ddrrrwwwwwww") })).toBe("Running \u00b7 2 of 12 \u00b7 7 waiting");
    expect(says({ ...running(4), jobsSeen: seen("ddrr") })).toBe("Running \u00b7 2 of 4");
    expect(says({ ...running(1), jobsSeen: seen("r") })).toBe("Running 0:01");
    expect(says({ ...running(3), jobsSeen: seen("www") })).toBe("Waiting \u00b7 1st");
  });

  it("says so of its jobs still being asked for, of all there are to be: waiting till one runs, then counted", () => {
    expect(says({ readying: { 1: { since: 0, total: 0, jobs: [] } } })).toBe("Waiting");
    expect(says({ readying: { 1: { since: 0, total: 30, jobs: ids(5) } }, jobsSeen: seen("drrww") })).toBe("Running \u00b7 1 of 30 \u00b7 27 waiting");
  });

  it("says a Repeat's pass, and that it stops", () => {
    const repeat = { steps: [step({ kind: "repeat", by: "meno" })] };
    expect(says({ ...repeat, passes: { 1: { pass: 2, of: 3 } } })).toBe("Running \u00b7 pass 2 of 3");
    expect(says({ ...repeat, passes: { 1: { pass: 2 } } })).toBe("Running \u00b7 pass 2");
    expect(says({ ...repeat, passes: { 1: { pass: 2, of: 3, stopping: true } } })).toBe("Stopping after the jobs running");
  });
});

describe("Stop all, before it is pressed", () => {
  const running = (jobs: string[]) => step({ running: { jobs: jobs.map((id) => ({ id })) } as unknown as WorkflowStep["running"] });

  it("says how many jobs are done that stopping does not bring in, and nothing while none is", () => {
    expect(stopAllNote([running(ids(10))], seen("dddddddddr"))).toBe("9 of 10 done are not brought in, but taken up by the next run");
    expect(stopAllNote([running(ids(2)), step()], seen("dr"))).toBe("1 of 2 done is not brought in, but taken up by the next run");
    expect(stopAllNote([running(ids(2))], seen("rw"))).toBeUndefined();
    expect(stopAllNote([running(ids(2))], {})).toBeUndefined();
    expect(stopAllNote([step()], {})).toBeUndefined();
  });
});
