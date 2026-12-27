/**
 * Which atoms two structures share (./atomsShared), worked out off the thread the drawing runs on (./atomsSharedWorker), by the one rule
 * such workers go by (lib/work/keptWorker): two of some hundreds of atoms take up to half a second. The last answers are kept, for a talk
 * and the list of its steps ask the same of the same two, each time they are come to. Where there are no workers - tests - it is worked
 * out here.
 */
import { CORE_MOST_ATOMS_OFF } from "../../../../lib/layout/morph";
import { keptWorker } from "../../../../lib/work/keptWorker";
import { sharedIn, type SharedAsked } from "./atomsShared";

/** The longest one pair may take, in ms. */
const MOST_MS = 10_000;
/** How many answers are kept, the newest. */
const KEPT = 100;

const worker = keptWorker<SharedAsked, { of: number[] | null }>(() => new Worker(new URL("./atomsSharedWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS });
const kept = new Map<string, number[] | null>();

/** `sharedIn`, worked out beside the page; refused as lib/work/keptWorker refuses, where it does not come. */
export async function sharedOff(asked: SharedAsked, signal?: AbortSignal): Promise<number[] | null> {
  const key = JSON.stringify(asked);
  const had = kept.get(key);
  if (had !== undefined) return had;
  const of = typeof Worker === "undefined" ? sharedIn(asked, CORE_MOST_ATOMS_OFF) : (await worker.ask(asked, { key, signal })).of;
  kept.set(key, of);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
  return of;
}
