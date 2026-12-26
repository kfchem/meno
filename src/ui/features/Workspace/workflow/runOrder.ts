/**
 * The steps of a run in their order (docs/WORKFLOWS.md, *Starting and
 * stopping*): each after those before it, those that do not wait on one
 * another at once; and, once all have ended, those answered while they ran
 * (docs/WORKFLOWS.md, *A step that asks*) again, with what they lead to.
 * What it is to run a step is its caller's (store/slices/stepRuns).
 */
import type { WorkspaceDocument } from "../document";
import { byOf } from "./doers";
import { allWiresInto, chainTo, findSet, landing, stateOf, stepOf, stepsAfter } from "./flow";
import { withStepRuns } from "./model";
import { answeredSince } from "./run";

/** The steps before a step: each that gives what comes into one of its inputs, once - a step of two inputs may have two; a Repeat's, those before its In (what lands on Again and Done is read by it as a pass ends: workflow/flow `landing`). */
const before = (d: WorkspaceDocument, id: number) => {
  const ids = new Set(allWiresInto(d, id).filter((w) => !landing(d, w)).flatMap((w) => findSet(d, w.from.set)?.made?.step ?? []));
  return [...ids].flatMap((k) => stepOf(d, k) ?? []);
};

/** The page, and how a step is run on it: `begun`, those whose run this window has begun; `ended`, once one under way has. */
export type Runs = {
  page: () => WorkspaceDocument;
  begun: ReadonlyMap<number, Promise<void>>;
  ended: (id: number) => Promise<unknown>;
  runOnce: (id: number) => Promise<void>;
  amend: (f: (doc: WorkspaceDocument) => WorkspaceDocument) => void;
};

/** Runs steps, and first those before them that have not run or have changed. */
export function runsInOrder({ page, begun, ended, runOnce, amend }: Runs): (targets: readonly number[]) => Promise<void> {
  /** How often this window has run each step again for what it was answered while a run went on (`runSteps`). */
  const answeredAgain = new Map<number, number>();

  async function runSteps(targets: readonly number[]): Promise<void> {
    const d = page();
    const wanted = new Set<number>();
    for (const t of targets) for (const id of chainTo(d, t)) wanted.add(id);
    const seen = new Map([...wanted].map((id) => [id, answeredAgain.get(id) ?? 0]));
    const stoppedAt = new Map([...wanted].map((id) => [id, stepOf(d, id)?.ran?.stopped ? stepOf(d, id)!.ran!.at : undefined]));
    await runEach(wanted);
    // (a row answered while they ran: its step goes again once all have ended, and after it only those of them it leads to; and so on until
    //  no more are. Asked with nothing waited for since, so that an answer is taken up here, or is given to a run that has ended)
    for (;;) {
      const now = page();
      const steps = [...wanted].flatMap((id) => stepOf(now, id) ?? []);
      // (one stopped: all of it stays as it is, till the chemist runs it)
      if (steps.some((s) => s.ran?.stopped && s.ran.at !== stoppedAt.get(s.id))) return;
      const answered = steps.filter((s) => answeredSince(now, s, byOf(s)));
      // (or run again for it by another run under way, which had it too)
      const again = [...answered, ...steps.filter((s) => (answeredAgain.get(s.id) ?? 0) > seen.get(s.id)!)].map((s) => s.id);
      if (!again.length) return;
      for (const id of again) seen.set(id, answeredAgain.get(id) ?? 0);
      const after = new Set(again.flatMap((id) => stepsAfter(now, id)));
      await runEach(new Set([...wanted].filter((id) => again.includes(id) || after.has(id))), seen);
    }
  }

  /** A step run again for what it, or one before it, was answered while the run went on: not where that left what comes into it as it was. Its two runs are one of the chemist's: the earlier run kept is the one before both. */
  async function runAgain(id: number, seen: Map<number, number>): Promise<void> {
    const d = page();
    const was = stepOf(d, id)!;
    if (answeredSince(d, was, byOf(was))) {
      answeredAgain.set(id, (answeredAgain.get(id) ?? 0) + 1);
      seen.set(id, answeredAgain.get(id)!);
    } else if (!["changed", "ready"].includes(stateOf(d, was, byOf(was)))) return;
    await runOnce(id);
    const [over] = stepOf(page(), id)?.runs ?? [];
    if (!over || over.at !== was.ran?.at || over.keep || was.runs?.some((r) => r.at === over.at)) return;
    amend((x) => {
      const now = stepOf(x, id)?.runs ?? [];
      const runs = (was.runs ?? []).map((r) => now.find((n) => n.at === r.at) ?? r);
      return withStepRuns(x, id, runs);
    });
  }

  /** The steps `wanted`, each once, after those of them before it. `again`: of a run whose steps have all had their turn (`runAgain`), how often each had been answered. */
  async function runEach(wanted: ReadonlySet<number>, again?: Map<number, number>): Promise<void> {
    const runs = new Map<number, Promise<boolean>>();
    const run = (id: number): Promise<boolean> => {
      let going = runs.get(id);
      if (!going) {
        going = (async () => {
          // (each step before it run first, or its run under way waited for: a step of two inputs, both - never after the first alone)
          const priors = before(page(), id).filter((prior) => wanted.has(prior.id) || prior.running);
          if (priors.length) {
            const went = await Promise.all(priors.map((prior) => (wanted.has(prior.id) ? run(prior.id) : ended(prior.id).then(() => true))));
            if (went.includes(false)) return false;
          }
          // (nor after one of the run's that failed and does not go again)
          if (again && before(page(), id).some((prior) => again.has(prior.id) && !prior.ran?.ok)) return false;
          const step = stepOf(page(), id);
          if (!step) return false;
          if (begun.has(id) || step.running) {
            // (a run already under way, waited for - and, where it ended stopped, run anew: Run pressed after Stop)
            await (begun.get(id) ?? ended(id));
            if (again) again.set(id, answeredAgain.get(id) ?? 0);
            else if (stepOf(page(), id)?.ran?.stopped) await runOnce(id);
          } else await (again ? runAgain(id, again) : runOnce(id));
          return !!stepOf(page(), id)?.ran?.ok;
        })();
        runs.set(id, going);
      }
      return going;
    };
    await Promise.all([...wanted].map(run));
  }

  return runSteps;
}
