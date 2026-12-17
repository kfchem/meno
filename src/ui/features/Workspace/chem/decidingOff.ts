/**
 * Which open places of a structure decide (lib/chem/isomers `decidingWaited`) worked out off the thread the drawing runs on
 * (decidingWorker.ts), within a time: the worker started the first time it is asked for and kept. A large structure's identities
 * take a fifth of a second each - Valinomycin's - which the page is never held for. Where there are no workers - tests - it is
 * worked out here, the page given back every `SLICE_MS` at most but one identity's writing.
 */
import { decidingWaited, type Deciding } from "../../../../lib/chem/isomers";
import type { IdentityInput } from "../../../../lib/chem/identity";

/** What is said where the places were not worked out within the time given. */
export const NOT_IN_TIME = "not worked out in time";

/** How long, in ms, the places worked out here - no worker - hold the page at most between its pauses: but one identity's writing more. */
export const SLICE_MS = 50;

/** A wait for the page's next frame - or a moment, where frames are not drawn (no page, or a hidden one, whose frames wait). */
export const nextFrame = () =>
  new Promise<void>((go) => {
    const timer = setTimeout(go, 50);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => (clearTimeout(timer), go()));
  });

type Answer = { id: number; ok: true; deciding: Deciding | null } | { id: number; ok: false; late: true } | { id: number; ok: false; error: string };
let worker: Worker | null = null;
let asked = 0;
const waiting = new Map<number, { done: (d: Deciding | null) => void; fail: (e: Error) => void }>();

function started(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./decidingWorker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<Answer>) => {
    const a = e.data;
    const one = waiting.get(a.id);
    if (!one) return;
    waiting.delete(a.id);
    if (a.ok) one.done(a.deciding);
    else one.fail(new Error("late" in a ? NOT_IN_TIME : a.error));
  };
  w.onerror = (e) => {
    // (a worker that fails to run fails everything it was asked, and is started afresh by the next)
    for (const one of waiting.values()) one.fail(new Error(e.message || "the worker that decides places stopped"));
    waiting.clear();
    worker = null;
  };
  worker = w;
  return w;
}

/**
 * The open places of `input` that decide (lib/chem/isomers `Deciding`), or null where every candidate stays open: worked out in the
 * worker, given up there once `within` ms have gone by since this ask - at the first identity written after - and refused then,
 * `NOT_IN_TIME`. Asked one after another, each is counted from its own ask: one asked while another is worked out is not waited
 * past its own time.
 */
export function decidingOff(input: IdentityInput, within: number): Promise<Deciding | null> {
  const until = Date.now() + within;
  if (typeof Worker === "undefined") {
    return decidingWaited(
      input,
      async () => {
        if (Date.now() > until) throw new Error(NOT_IN_TIME);
        await nextFrame();
      },
      undefined,
      SLICE_MS,
    );
  }
  return new Promise((done, fail) => {
    const id = ++asked;
    waiting.set(id, { done, fail });
    started().postMessage({ id, input, until });
  });
}
