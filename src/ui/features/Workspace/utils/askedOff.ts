/**
 * A figure or a picture asked for as a structure, made one off the thread the
 * drawing runs on (structuresWorker.ts): never on it - a large figure takes up
 * to seconds to read, and a cage drawn in space, each of its centres asked
 * after by itself (lib/chem/perception/projection/cageModels), up to one or
 * two - by the one rule such workers go by (lib/work/keptWorker). Where there
 * are no workers - tests - it is made here.
 */
import { keptWorker } from "../../../../lib/work/keptWorker";
import type { FigureResult, Unread } from "./figurePlaces";
import { askedRead, type AskedJob } from "./structuresRead";

/** The longest one may take, in ms: reading one takes up to seconds. */
const MOST_MS = 60_000;
const worker = keptWorker<{ asked: AskedJob }, { read: FigureResult | Unread }>(() => new Worker(new URL("./structuresWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS });

/** A figure as drawn, or a picture as traced, made a structure in a worker: each atom tied to its place, or why it gave none. */
export function askedReadOff(asked: AskedJob): Promise<FigureResult | Unread> {
  if (typeof Worker === "undefined") return Promise.resolve(asked).then(askedRead);
  return worker.ask({ asked }).then(
    (a) => a.read,
    (e: Error) => {
      throw new Error(`The figure could not be read: ${e.message}`);
    },
  );
}
