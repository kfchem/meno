/**
 * How each step under way is getting on, as its card says it (workflow/cardState):
 * its jobs as last looked at - those being asked for still among them -, how
 * many of its entries Meno's own work has been through, and, of a Repeat, the
 * pass it is in. One saved while it ran, where nothing runs a job and none
 * can be looked at (a page in a browser): that it was running, as it was left.
 */
import { finished, quietFor } from "../../../../lib/jobs";
import { platform } from "../../../../lib/platform";
import type { JobSeen, WorkflowStep } from "../store/types";
import type { PassUnderWay } from "./cardState";
import { lineOf, shareOf, type RunView } from "./StepCard";

export type RunsUnderWay = {
  steps: readonly WorkflowStep[];
  jobsSeen: Readonly<Record<string, JobSeen>>;
  readying: Readonly<Record<number, { since: number; total: number; jobs: readonly string[] }>>;
  menoWorking: Readonly<Record<number, { since: number; done: number; total: number }>>;
  passes: Readonly<Record<number, PassUnderWay>>;
  /** After how many minutes of writing nothing a job is said to be quiet. */
  quietAfter: number;
};

/** What each step under way says, by its id; `waiting`, where none of its jobs has begun. */
export function runViews({ steps, jobsSeen, readying, menoWorking, passes, quietAfter }: RunsUnderWay, now = Date.now()): Map<number, { waiting: boolean; view: RunView }> {
  const out = new Map<number, { waiting: boolean; view: RunView }>();
  for (const s of steps) {
    const asked = s.running ? s.running.jobs.map((j) => j.id) : readying[s.id]?.jobs;
    if (!asked) continue;
    if (s.running && platform().jobs === null && !asked.some((id) => jobsSeen[id])) {
      out.set(s.id, { waiting: false, view: { left: true, ended: 0, total: 0 } });
      continue;
    }
    const total = s.running ? asked.length : readying[s.id].total;
    const seen = asked.map((id) => jobsSeen[id]);
    const places = seen.flatMap((x) => (x?.place ? [x.place] : []));
    const starts = seen.flatMap((x) => (x?.started != null ? [x.started] : []));
    const line = lineOf(s.kind, seen);
    const quiet = Math.max(-1, ...seen.map((x) => quietFor(x, now, quietAfter) ?? -1));
    const ended = seen.filter((x) => x && finished(x.state)).length;
    const share = shareOf(seen);
    out.set(s.id, {
      waiting: seen.every((x) => !x || x.state === "waiting"),
      view: {
        ...(places.length ? { place: Math.min(...places) } : {}),
        ...(starts.length ? { since: Math.min(...starts) } : {}),
        ended,
        total,
        // (those whose turn has not come - of a step of many, most: the computer runs as many at once as it has room for)
        waiting: total - ended - seen.filter((x) => x?.state === "running").length,
        ...(line ? { line } : {}),
        ...(share != null ? { share } : {}),
        ...(quiet >= 0 ? { quiet } : {}),
      },
    });
  }
  // (and Meno's working in turns: how many of its entries it has been through)
  for (const [id, m] of Object.entries(menoWorking)) out.set(Number(id), { waiting: false, view: { since: m.since, ended: m.done, total: m.total } });
  for (const [id, pass] of Object.entries(passes)) out.set(Number(id), { waiting: false, view: { ended: 0, total: 0, pass } });
  return out;
}

/**
 * What *Stop all* says before it is pressed: how many of the running steps' jobs are done, which a step stopped does not bring in - its next
 * run takes them up again (docs/WORKFLOWS.md, *Stop*). None where none is done yet.
 */
export function stopAllNote(steps: readonly Pick<WorkflowStep, "running">[], jobsSeen: Readonly<Record<string, Pick<JobSeen, "state"> | undefined>>): string | undefined {
  const jobs = steps.flatMap((s) => s.running?.jobs ?? []);
  const done = jobs.filter((j) => finished(jobsSeen[j.id]?.state ?? "waiting")).length;
  return done ? `${done} of ${jobs.length} done ${done === 1 ? "is" : "are"} not brought in, but taken up by the next run` : undefined;
}
