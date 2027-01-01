/**
 * Which stereoisomer a molecule in 3D is (lib/chem/stereoIn3d), read off the thread the drawing runs on (./stereoWorker), by the one rule
 * such workers go by (lib/work/keptWorker). Where there are no workers - tests - here. One that could not be read, or not in its time, is
 * an answer too, saying why: the others' are kept.
 */
import { oftenUntold, stereoIn3d, type ElementIn3d, type StereoIn3d } from "../../../../lib/chem/stereoIn3d";
import { keptWorker } from "../../../../lib/work/keptWorker";

export type StereoAsked = Parameters<typeof stereoIn3d>;

/** The longest one molecule may take, in ms, from its own turn. */
const MOST_MS = 20_000;
/** How many are handed to the worker at once: most take a few ms. */
const AHEAD = 16;
const worker = keptWorker<{ asked: StereoAsked; untold?: true }, { stereo: StereoIn3d; untold: ElementIn3d[] }>(() => new Worker(new URL("./stereoWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS, ahead: AHEAD });

/** `one` of each of `asked`, in order; of one it fails for, why. */
const each = <T>(asked: readonly StereoAsked[], one: (a: StereoAsked) => T | Promise<T>): Promise<(T | { error: string })[]> =>
  Promise.all(
    asked.map(async (a) => {
      try {
        return await one(a);
      } catch (err) {
        return { error: `It could not be read: ${err instanceof Error ? err.message : String(err)}` };
      }
    }),
  );
const here = () => typeof Worker === "undefined";

export const stereoRead = (asked: readonly StereoAsked[]): Promise<StereoIn3d[]> => each(asked, async (a) => (here() ? stereoIn3d(...a) : (await worker.ask({ asked: a })).stereo));

/** Of each, what a plugin's answer to which stereoisomer it is may leave out unsaid (lib/chem/stereoIn3d `oftenUntold`). */
export const untoldRead = (asked: readonly StereoAsked[]): Promise<(ElementIn3d[] | { error: string })[]> => each(asked, async (a) => (here() ? oftenUntold(...a) : (await worker.ask({ asked: a, untold: true })).untold));
