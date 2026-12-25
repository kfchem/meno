/**
 * Meno's CIP (lib/chem/cip) in a worker of its own: a cage of centres can
 * take it a second, which the drawing is not to wait on. One structure
 * that holds units asked for a message, answered by its id
 * (cipRun.ts); each structure's answers kept a while, so that asking for
 * one more label on a large drawing works out only the structure it is on.
 */
import { cipAnswersOf, type CipAnswer, type CipJob } from "./cipMarks";
import { ownNames } from "../configuration/names";
import type { Model } from "../store/types";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; job?: CipJob; names?: { model: Model; ids: number[] } }>) => void;
  postMessage: (message: unknown) => void;
};

/** The most structures whose answers are kept: the last asked. */
const KEPT = 64;
const kept = new Map<string, CipAnswer[]>();

function answersOf(job: CipJob): CipAnswer[] {
  const key = JSON.stringify(job);
  const known = kept.get(key);
  const answers = known ?? cipAnswersOf(job);
  kept.delete(key);
  kept.set(key, answers);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
  return answers;
}

scope.onmessage = (e) => {
  const { id, job, names } = e.data;
  try {
    // (atoms' names in a note: configuration/names)
    scope.postMessage(names ? { id, ok: true, names: [...ownNames(names.model, names.ids)] } : { id, ok: true, answers: answersOf(job!) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
