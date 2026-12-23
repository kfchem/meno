/**
 * A structure laid out by the engine, off the thread the drawing runs on
 * (layoutWorker.ts), the worker started the first time it is asked for and
 * kept - with one beside it that lays out at the same time a part of what
 * the engine may take, and one for a structure laid out ahead of being
 * asked for. Where there are no workers - tests - it is laid out here.
 */
import { layout2D, type Layout2D, type LayoutInput, type WithoutForms } from "../../../../lib/layout/engine";
import { laidOutChecked, type LaidOut } from "../../../../lib/layout/many";
import { layoutAround, type Around, type FixedDrawing } from "../../../../lib/layout/around";
import { foldedToward, type ShapeAsked } from "../../../../lib/layout/foldToward";

type Answer =
  | { id: number; faulted: true }
  | { id: number; ok: true; layout: Layout2D }
  | { id: number; ok: true; without: WithoutForms | null }
  | { id: number; ok: true; around: Around }
  | { id: number; ok: true; folded: Layout2D | null }
  | { id: number; ok: false; error: string };

/** A worker of the engine's, started the first time it is asked for and kept, and what it was asked and has not answered. */
type Kept = { worker: Worker | null; waiting: Map<number, { done: (l: never) => void; fail: (e: Error) => void; faulted?: () => void }> };

/**
 * The worker that lays out a drawing; the one beside it that lays it out by today's choices without its ring systems drawn by their
 * forms, while the drawing's lays it out by the rules (`layOut`); and one that lays out a structure ahead of being asked for it
 * (`layOutAhead`).
 */
const drawing: Kept = { worker: null, waiting: new Map() };
const byToday: Kept = { worker: null, waiting: new Map() };
const ahead: Kept = { worker: null, waiting: new Map() };
let asked = 0;

function started(k: Kept): Worker {
  if (k.worker) return k.worker;
  const w = new Worker(new URL("./layoutWorker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<Answer>) => {
    const a = e.data;
    const w8 = k.waiting.get(a.id);
    if (!w8) return;
    if ("faulted" in a) return w8.faulted?.();
    k.waiting.delete(a.id);
    if (a.ok) w8.done(("folded" in a ? a.folded : "around" in a ? a.around : "without" in a ? a.without : a.layout) as never);
    else w8.fail(new Error(a.error));
  };
  w.onerror = (e) => {
    // a worker that fails to run fails everything it was asked
    for (const w8 of k.waiting.values()) w8.fail(new Error(e.message || "the layout worker stopped"));
    k.waiting.clear();
    k.worker = null;
  };
  k.worker = w;
  return w;
}

function asking<T>(k: Kept, message: (id: number) => unknown, faulted?: () => void): Promise<T> {
  return new Promise((done, fail) => {
    const id = ++asked;
    k.waiting.set(id, { done: done as (l: never) => void, fail, faulted });
    started(k).postMessage(message(id));
  });
}

/**
 * A structure laid out as the engine lays it out (lib/layout/engine `layout2D`). Where its ring systems drawn by their forms make a fault
 * (`layout2DFirst`) and it is laid out again without them, the two ways of that are made at once: by the rules on the drawing's worker,
 * and by today's choices on the one beside it - begun as soon as the fault is found, let go of where the rules took no part, and else the
 * drawing made of the two (`layout2DAfterForms`). The same drawing as one worker would make, without the wait for the second. A structure
 * laid out ahead (`layOutAhead`) is let go of then, so that the two have the cores to themselves.
 */
export async function layOut(input: LayoutInput): Promise<Layout2D> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => layout2D(input));
  const beside: { today?: ReturnType<typeof besideAsked> } = {};
  try {
    const laid = await asking<Layout2D | WithoutForms>(drawing, (id) => ({ id, apart: input }), () => {
      stopped(ahead);
      beside.today ??= besideAsked(byToday, input);
    });
    if (!("engaged" in laid)) return laid;
    // (where today's is not to be had - its worker failed - the drawing's worker lays it out after)
    const today = (await beside.today?.laying) ?? null;
    return await asking<Layout2D>(drawing, (id) => ({ id, after: { input, fresh: laid, today: today?.laid ?? null } }));
  } finally {
    beside.today?.letGo();
  }
}

/**
 * A structure laid out by today's choices without its ring systems drawn by their forms (`layOut`), on the worker beside the drawing's;
 * let go of unasked - its answer, when it comes, left unread, and the worker kept, so that the next is not kept waiting for one to start.
 */
function besideAsked(k: Kept, input: LayoutInput): { laying: Promise<WithoutForms | null>; letGo: () => void } {
  const id = ++asked;
  const laying = new Promise<WithoutForms | null>((done, fail) => {
    k.waiting.set(id, { done: done as (l: never) => void, fail });
    started(k).postMessage({ id, without: { input, rulesOn: false } });
  }).catch(() => null);
  return {
    laying,
    letGo: () => {
      const w8 = k.waiting.get(id);
      if (!w8) return;
      k.waiting.delete(id);
      w8.done(null as never);
    },
  };
}

/** A kept worker stopped, should it still have anything to do - what it was asked failed - and started again when next asked. */
function stopped(k: Kept): void {
  if (!k.worker || !k.waiting.size) return;
  k.worker.terminate();
  k.worker = null;
  for (const w8 of k.waiting.values()) w8.fail(new Error("let go of"));
  k.waiting.clear();
}

/** Whether a structure laid out ahead of being asked for (`layOutAhead`) is laid out at once: only where there are workers to lay it out on. */
export function aheadPossible(): boolean {
  return typeof Worker !== "undefined";
}

/**
 * A structure that may be asked for next, laid out now on a worker beside the drawing's, so that it is ready when it is asked for - a
 * Clean-up's next trial of the groups it writes by name (chem/cleanUp `drawnAfresh`): the same engine, the same drawing. What it gives is
 * asked for, or never; let go of where the drawing's own faults with its forms (`layOut`), and then laid out on the drawing's worker when
 * asked for. Where there are no workers - tests - it is laid out here, and only when asked for.
 */
export function layOutAhead(input: LayoutInput): () => Promise<Layout2D> {
  if (typeof Worker === "undefined") {
    let laying: Promise<Layout2D> | null = null;
    return () => (laying ??= layOut(input));
  }
  const laying = asking<Layout2D>(ahead, (id) => ({ id, input }));
  // (one never asked for fails, if it does, unseen; one let go of - or failed - laid out on the drawing's worker when asked for)
  laying.catch(() => undefined);
  let taken: Promise<Layout2D> | null = null;
  return () => (taken ??= laying.catch(() => layOut(input)));
}

/**
 * A part of a structure drawn between the rest's atoms (lib/layout/around `layoutAround`), off the drawing's thread as `layOut` lays out
 * a whole one: drawing never waits for it.
 */
export function layOutAround(input: LayoutInput, part: readonly number[], fixed: FixedDrawing): Promise<Around> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => layoutAround(input, part, fixed));
  return asking(drawing, (id) => ({ id, around: { input, part: [...part], fixed } }));
}

/** A structure's layout folded toward a shape (lib/layout/foldToward `foldedToward`), off the drawing's thread as `layOut` lays it out; null where it does not fold to it. */
export function layOutToward(input: LayoutInput, laid: Layout2D, shape: ShapeAsked): Promise<Layout2D | null> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => foldedToward(input, laid, shape));
  return asking(drawing, (id) => ({ id, toward: { input, laid, shape } }));
}

/** How many structures go to a worker at a time: enough that a message's cost is nothing beside them, few enough that the workers finish together. */
const BATCH = 16;

/** The workers that lay out many at once: as many as the machine's cores but one, at most eight - apart from the one that lays out a drawing, which is never kept waiting behind them. */
let pool: Worker[] | null = null;

function poolStarted(): Worker[] {
  if (pool) return pool;
  const cores = typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  pool = Array.from({ length: Math.max(1, Math.min(8, cores - 1)) }, () => new Worker(new URL("./layoutWorker.ts", import.meta.url), { type: "module" }));
  return pool;
}

/**
 * Many structures laid out at once, each read back against itself
 * (lib/layout/many `laidOutChecked`): in batches across a pool of workers,
 * each worker taking the next batch as it finishes one. `progress` is told
 * how many are done as each batch comes back. In the order given; one the
 * engine cannot lay out says so in its place, and is never left out.
 */
export function layOutMany(inputs: readonly LayoutInput[], progress?: (done: number) => void): Promise<LaidOut[]> {
  if (typeof Worker === "undefined") {
    return Promise.resolve().then(() => {
      const out = inputs.map(laidOutChecked);
      progress?.(out.length);
      return out;
    });
  }
  const out: LaidOut[] = new Array(inputs.length);
  const batches: [number, number][] = [];
  for (let i = 0; i < inputs.length; i += BATCH) batches.push([i, Math.min(inputs.length, i + BATCH)]);
  let next = 0;
  let done = 0;
  return new Promise((resolve, reject) => {
    if (!batches.length) return resolve(out);
    const workers = poolStarted();
    let running = 0;
    let failed = false;
    const give = (w: Worker) => {
      if (failed) return;
      if (next >= batches.length) {
        if (--running === 0) resolve(out);
        return;
      }
      const [from, to] = batches[next++];
      const id = ++asked;
      const onMessage = (e: MessageEvent<{ id: number; ok: true; laid: LaidOut[] }>) => {
        if (e.data.id !== id) return;
        w.removeEventListener("message", onMessage);
        w.removeEventListener("error", onError);
        e.data.laid.forEach((l, k) => (out[from + k] = l));
        done += to - from;
        progress?.(done);
        give(w);
      };
      const onError = (e: ErrorEvent) => {
        failed = true;
        // (a worker that fails to run fails the whole of what was asked; the pool is made again next time)
        for (const p of workers) p.terminate();
        pool = null;
        reject(new Error(e.message || "a layout worker stopped"));
      };
      w.addEventListener("message", onMessage);
      w.addEventListener("error", onError);
      w.postMessage({ id, batch: inputs.slice(from, to) });
    };
    for (const w of workers) {
      running++;
      give(w);
    }
  });
}
