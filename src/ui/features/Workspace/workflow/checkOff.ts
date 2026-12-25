/**
 * *Check structures* on many drawings off the thread the drawing runs on: the checks of ./checkStructures done by the workflow's worker
 * (./enumerateWorker), some of the structures at a time, so that the step's card says how far it is and a Stop is heard between two.
 * A few structures are checked here, in turns that let the page go on (../utils/inTurns), sooner done than sent; and so is what the
 * worker cannot take up at once - none can be made, Enumerate has it - or fails at.
 */
import type { Model } from "../store/types";
import { inTurns, TELL_MS, type Turns } from "../utils/inTurns";
import { checkedInTurns, type Check, type Checked } from "./checkStructures";
import { askedOff, workerFree } from "./enumerateOff";

/** How many atoms are sent at a time, and up to how many in all are checked here. */
export const ATOMS_AT_A_TIME = 2_000;

/** `drawn` in runs of about `ATOMS_AT_A_TIME` atoms, one structure at least. */
function* runsOf(drawn: readonly Model[]): Generator<Model[]> {
  let run: Model[] = [];
  let atoms = 0;
  for (const m of drawn) {
    if (run.length && atoms + m.atoms.length > ATOMS_AT_A_TIME) {
      yield run;
      run = [];
      atoms = 0;
    }
    run.push(m);
    atoms += m.atoms.length;
  }
  if (run.length) yield run;
}

/** Each of `drawn` checked, in order, for the step `run`; null where it was stopped (`how.stopped`). `how.onDone` is told how many are done. */
export async function checkedOff(drawn: readonly Model[], keep: ReadonlySet<Check>, how: Turns, run: number): Promise<Checked[] | null> {
  const here = (some: readonly Model[], before: number) => inTurns((due) => checkedInTurns(some, keep, due), { ...how, onDone: (n) => how.onDone?.(before + n) });
  if (drawn.reduce((n, m) => n + m.atoms.length, 0) <= ATOMS_AT_A_TIME) return here(drawn, 0);
  const now = how.now ?? (() => performance.now());
  const answers: Checked[] = [];
  let told = now();
  let failed = false;
  for (const some of runsOf(drawn)) {
    const off =
      failed || !workerFree()
        ? null
        : await askedOff({ way: "check", drawn: some, keep: [...keep] }, run).catch(() => {
            failed = true;
            return null;
          });
    const made = off ?? (how.stopped?.() ? null : await here(some, answers.length));
    if (!made || how.stopped?.()) return null;
    answers.push(...made);
    // (said at most so often: each saying draws the card again)
    if (now() - told >= (how.tell ?? TELL_MS)) {
      how.onDone?.(answers.length);
      told = now();
    }
  }
  return answers;
}
