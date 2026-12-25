/**
 * Which open places of a structure decide (lib/chem/isomers `decidingWaited`) worked out off the thread the drawing runs on
 * (decidingWorker.ts), within a time, by the one rule such workers go by (lib/work/keptWorker). A large structure's identities
 * take a fifth of a second each - Valinomycin's - which the page is never held for. Where there are no workers - tests - it is
 * worked out here, the page given back every `SLICE_MS` at most but one identity's writing.
 */
import { decidingWaited, type Deciding } from "../../../../lib/chem/isomers";
import type { IdentityInput } from "../../../../lib/chem/identity";
import { keptWorker, LetGo, NOT_IN_TIME, NotInTime } from "../../../../lib/work/keptWorker";

export { NOT_IN_TIME };

/** How long, in ms, the places worked out here - no worker - hold the page at most between its pauses: but one identity's writing more. */
export const SLICE_MS = 50;

/** A wait for the page's next frame - or a moment, where frames are not drawn (no page, or a hidden one, whose frames wait). */
export const nextFrame = () =>
  new Promise<void>((go) => {
    const timer = setTimeout(go, 50);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => (clearTimeout(timer), go()));
  });

const worker = keptWorker<{ input: IdentityInput; until: number }, { deciding: Deciding | null }>(() => new Worker(new URL("./decidingWorker.ts", import.meta.url), { type: "module" }), {
  most: 10_000,
});

/**
 * The open places of `input` that decide (lib/chem/isomers `Deciding`), or null where every candidate stays open: worked out in the
 * worker, given up there once `within` ms have gone by since this ask - at the first identity written after, or with the worker where
 * one identity takes past it - and refused then, `NOT_IN_TIME`. Asked one after another, each is counted from its own ask: one asked
 * while another is worked out is not waited past its own time. Dropped where who asks leaves (`signal`).
 */
export async function decidingOff(input: IdentityInput, within: number, signal?: AbortSignal): Promise<Deciding | null> {
  const until = Date.now() + within;
  if (typeof Worker === "undefined") {
    return decidingWaited(
      input,
      async () => {
        if (signal?.aborted) throw new LetGo();
        if (Date.now() > until) throw new NotInTime();
        await nextFrame();
      },
      undefined,
      SLICE_MS,
    );
  }
  return (await worker.ask({ input, until }, { signal, most: within })).deciding;
}
