/**
 * A structure's stereoisomers' conformers made the page's off the thread the
 * page runs on (pageConformersWorker.ts), by the one rule such workers go by
 * (lib/work/keptWorker): one structure after another, and ended with the
 * last. Where there are no workers - tests - it is done here.
 */
import type { Conformers } from "../../../../lib/roles/client";
import { keptWorker } from "../../../../lib/work/keptWorker";
import { asThePageShows } from "./pageConformers";

/** The longest one structure's may take, in ms: thousands of conformers take most of a second. */
const MOST_MS = 60_000;
const worker = keptWorker<{ isomers: Conformers[] }, { isomers: Conformers[] }>(() => new Worker(new URL("./pageConformersWorker.ts", import.meta.url), { type: "module" }), {
  most: MOST_MS,
  // (what it held of thousands of conformers given back at once: it is seldom asked)
  rest: 0,
});

/** Each stereoisomer's conformers as the page shows them (`asThePageShows`). */
export async function shownConformers(isomers: Conformers[]): Promise<Conformers[]> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => isomers.map((c) => asThePageShows(c)));
  return worker.ask({ isomers }).then(
    (a) => a.isomers,
    (e: Error) => {
      throw new Error(`The conformers could not be made the page's: ${e.message}`);
    },
  );
}
