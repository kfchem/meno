/**
 * Which open places of a structure decide (lib/chem/isomers `decidingWaited`) worked out off the thread the drawing runs on
 * (decidingWorker.ts), within a time, by the one rule such workers go by (lib/work/keptWorker): the symmetry of a large structure
 * can take a good part of a second, which the page is never held for. Its stereoisomers are counted there too (`countedOff`). Where
 * there are no workers - tests - it is worked out here, the page given back before a large one and after,
 * and what works it out fetched only then: it tries ring systems in space, which the page neither loads nor does.
 */
import { decidingWaitedBy, type OpenDeciding } from "../../../../lib/chem/isomerPlaces";
import type { IdentityInput } from "../../../../lib/chem/identity";
import { keptWorker, LetGo, NOT_IN_TIME, NotInTime } from "../../../../lib/work/keptWorker";
import type { CountedIsomers } from "./countedOf";

export { NOT_IN_TIME };

/** A wait for the page's next frame - or a moment, where frames are not drawn (no page, or a hidden one, whose frames wait). */
export const nextFrame = () =>
  new Promise<void>((go) => {
    const timer = setTimeout(go, 50);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => (clearTimeout(timer), go()));
  });

const worker = keptWorker<{ input: IdentityInput; until: number; groups?: number[][] }, { deciding: OpenDeciding | null; counted: CountedIsomers }>(() => new Worker(new URL("./decidingWorker.ts", import.meta.url), { type: "module" }), {
  most: 10_000,
});

/**
 * The open places of `input` that decide (lib/chem/isomers `Deciding`), or null where every candidate stays open: worked out in the
 * worker, given up once `within` ms have gone by since this ask - with the worker, where it is still at it - and refused then, `NOT_IN_TIME`. Asked one after another, each is counted from its own ask: one asked
 * while another is worked out is not waited past its own time. Dropped where who asks leaves (`signal`).
 */
export async function decidingOff(input: IdentityInput, within: number, signal?: AbortSignal): Promise<OpenDeciding | null> {
  const until = Date.now() + within;
  if (typeof Worker === "undefined") {
    const wanted = () => {
      if (signal?.aborted) throw new LetGo();
      if (Date.now() >= until) throw new NotInTime();
    };
    wanted();
    const { decidingWaited } = await import("../../../../lib/chem/isomers");
    const found = await decidingWaited(input, nextFrame);
    wanted();
    return found;
  }
  return (await worker.ask({ input, until }, { signal, most: within })).deciding;
}

/** What `decidingHere` is stopped with, where two sets of tied centres would have to be tried in space. */
const TRIED_ELSEWHERE = new Error("tried in a worker");

/**
 * The same, told on the page's own thread, given back before a large structure and after (`pause`) - as almost every one is, in less than a
 * frame - but in the worker where a ring system would have to be tried in space.
 */
export function decidingHere(input: IdentityInput, pause: () => Promise<void>): Promise<OpenDeciding | null> {
  const elsewhere = () => {
    throw TRIED_ELSEWHERE;
  };
  return decidingWaitedBy(input, elsewhere, pause).catch((e: unknown) => (e === TRIED_ELSEWHERE ? decidingOff(input, COUNT_MS) : Promise.reject(e)));
}

/** How long a structure's stereoisomers are counted for at most, where who asks says no other: many times what the most ways the count writes take. */
const COUNT_MS = 60_000;

/** The stereoisomers of `input`, its `groups` each turned as a whole (./countedOf), counted in the worker, given up once `within` ms have gone by: refused then, `NOT_IN_TIME`. Dropped where who asks leaves (`signal`). */
export async function countedOff(input: IdentityInput, groups: number[][], within = COUNT_MS, signal?: AbortSignal): Promise<CountedIsomers> {
  if (typeof Worker === "undefined") return (await import("./countedOf")).countedOf(input, groups);
  return (await worker.ask({ input, until: Date.now() + within, groups }, { signal, most: within })).counted;
}
