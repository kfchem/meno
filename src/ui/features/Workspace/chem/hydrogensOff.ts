/**
 * Where a molecule's hydrogens stand (lib/chem/hydrogensByShape), worked out
 * where the page does not wait on it: a small molecule's here, at once; a
 * large one's in a worker (hydrogensWorker.ts), started for it and ended as
 * it answers - a molecule is given its hydrogens once. Where there are no
 * workers - tests - or one does not run, here too.
 */
import { hydrogensByShape, type HydrogenAt } from "../../../../lib/chem/hydrogensByShape";

/** What is asked: a molecule's atoms and bonds, how many hydrogens each atom is given, and the atoms about it that are not its own. */
export type HydrogensAsked = Parameters<typeof hydrogensByShape>;
/** What the worker answers: the hydrogens, or why there are none. */
export type HydrogensAnswer = { hydrogens: HydrogenAt[] } | { why: string };

/** The atoms, those given hydrogens and those about them, up to which it is worked out here: a frame of the page's drawing or so at the most (docs/WORKSPACE.md, *Where its hydrogens stand*). */
const HERE = 500;

/** A molecule's hydrogens, where they stand. */
export async function hydrogensPlaced(...asked: HydrogensAsked): Promise<HydrogenAt[]> {
  const [atoms, , , others = []] = asked;
  if (typeof Worker === "undefined" || atoms.length + others.length <= HERE) return hydrogensByShape(...asked);
  const worker = new Worker(new URL("./hydrogensWorker.ts", import.meta.url), { type: "module" });
  try {
    const answer = await new Promise<HydrogensAnswer | null>((done) => {
      worker.onmessage = (e: MessageEvent<HydrogensAnswer>) => done(e.data);
      worker.onerror = () => done(null);
      worker.postMessage(asked);
    });
    if (!answer) return hydrogensByShape(...asked);
    if ("why" in answer) throw new Error(answer.why);
    return answer.hydrogens;
  } finally {
    worker.terminate();
  }
}
