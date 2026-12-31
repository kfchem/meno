/**
 * Which stereoisomer a molecule in 3D is (lib/chem/stereoIn3d), read off the thread the drawing runs on (./stereoWorker), by the one rule
 * such workers go by (lib/work/keptWorker). Where there are no workers - tests - here. One that could not be read, or not in its time, is
 * an answer too, saying why: the others' are kept.
 */
import { stereoIn3d, type StereoIn3d } from "../../../../lib/chem/stereoIn3d";
import { keptWorker } from "../../../../lib/work/keptWorker";

export type StereoAsked = Parameters<typeof stereoIn3d>;

/** The longest one molecule may take, in ms, from its own turn. */
const MOST_MS = 20_000;
/** How many are handed to the worker at once: most take a few ms. */
const AHEAD = 16;
const worker = keptWorker<{ asked: StereoAsked }, { stereo: StereoIn3d }>(() => new Worker(new URL("./stereoWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS, ahead: AHEAD });

export function stereoRead(asked: readonly StereoAsked[]): Promise<StereoIn3d[]> {
  return Promise.all(
    asked.map(async (one) => {
      try {
        return typeof Worker === "undefined" ? stereoIn3d(...one) : (await worker.ask({ asked: one })).stereo;
      } catch (err) {
        return { error: `It could not be read: ${err instanceof Error ? err.message : String(err)}` };
      }
    }),
  );
}
