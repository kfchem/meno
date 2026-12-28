/**
 * How structures lie on each other (lib/chem/superpose), worked out off the thread the drawing runs on (./superposeWorker): two proteins'
 * chains, or a molecule of many like parts, take up to seconds. Where there are no workers - tests - it is worked out here.
 */
import { superposedEach, type NoSuperposition, type Superposed, type Superposition } from "../../../../lib/chem/superpose";

/** Structures to lay on one that stays. */
export type SuperposeAsked = { moves: Superposed[]; stays: Superposed };
export type SuperposeAnswer = (Superposition | NoSuperposition)[];

let worker: Worker | null = null;
let asked = 0;
const waiting = new Map<number, { done: (a: SuperposeAnswer) => void; fail: (e: Error) => void }>();

function started(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./superposeWorker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<{ id: number; answer?: SuperposeAnswer; error?: string }>) => {
    const { id, answer, error } = e.data;
    const one = waiting.get(id);
    waiting.delete(id);
    if (answer) one?.done(answer);
    else one?.fail(new Error(error));
  };
  w.onerror = (e) => {
    // (one that fails to run fails everything it was asked, and is started afresh by the next)
    for (const one of waiting.values()) one.fail(new Error(e.message));
    waiting.clear();
    worker = null;
  };
  worker = w;
  return w;
}

export function superposedOff(job: SuperposeAsked): Promise<SuperposeAnswer> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => superposedEach(job.moves, job.stays));
  return new Promise((done, fail) => {
    const id = ++asked;
    waiting.set(id, { done, fail });
    started().postMessage({ id, job });
  });
}
