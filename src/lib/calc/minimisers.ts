/**
 * Molecules minimised by Meno itself (./minimiseWork), many at once, in workers of their own, each kept by the one rule for such workers
 * (lib/work/keptWorker). A worker is handed one molecule at a time, the next as it is free; what comes back stands in the order asked, so
 * it is the same however many workers there are. A molecule whose worker failed, or that was not done in `MOST_MS`, is alone in that.
 * Where there is no worker to be had - the tests - they are worked out in place.
 */
import { keptWorker, LetGo, type KeptWorker } from "../work/keptWorker";
import type { MinimiseAsked, MinimiseSaid } from "./minimiseWork";

/** The longest one molecule may take, in ms. */
const MOST_MS = 600_000;

type Hand = KeptWorker<MinimiseAsked, { said: MinimiseSaid }>;
const hands: Hand[] = [];
const hand = (k: number): Hand => (hands[k] ??= keptWorker(() => new Worker(new URL("./minimiseWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS }));

/** Each of `asked` minimised, `atOnce` at a time; one that went wrong, by what did. `done`: told how many are, as each is. Left (`signal`), refused as `LetGo`, what was at work ended. */
export async function minimiseEach(asked: readonly MinimiseAsked[], { atOnce, signal, done }: { atOnce: number; signal: AbortSignal; done: (many: number) => void }): Promise<(MinimiseSaid | Error)[]> {
  const said: (MinimiseSaid | Error)[] = [];
  // (a build has none of this: a browser has workers, and the field's tables would be in its files twice)
  const inPlace = !import.meta.env?.PROD && typeof Worker === "undefined" ? (await import("./minimiseWork")).minimiseAsked : null;
  let next = 0;
  let ended = 0;
  const one = async (k: number) => {
    while (next < asked.length) {
      const at = next++;
      try {
        said[at] = inPlace ? await Promise.resolve(asked[at]).then(inPlace) : (await hand(k).ask(asked[at], { signal })).said;
      } catch (e) {
        said[at] = e instanceof Error ? e : new Error(String(e));
      }
      if (signal.aborted) throw new LetGo();
      done(++ended);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(atOnce, asked.length)) }, (_, k) => one(k)));
  return said;
}
