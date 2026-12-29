/**
 * A structure laid out by the engine, off the thread the drawing runs on
 * (layoutWorker.ts), the worker started the first time it is asked for and
 * kept (lib/work/keptWorker) - with one beside it that lays out at the same
 * time a part of what the engine may take, and one for a structure laid out
 * ahead of being asked for. Where there are no workers - tests, a site's page
 * that lets none start (`layoutWorkersFound`) - it is laid out here. Who asks may leave (`signal`): the drawing changed, the paste
 * undone. What is not laid out within `LAYOUT_MOST_MS` is refused.
 */
import { layout2D, type Layout2D, type LayoutInput, type WithoutForms } from "../../../../lib/layout/engine";
import { laidOutChecked, type LaidOut } from "../../../../lib/layout/many";
import { layoutAround, type Around, type FixedDrawing } from "../../../../lib/layout/around";
import { foldedToward, type ShapeAsked } from "../../../../lib/layout/foldToward";
import { keptWorker, NotInTime, type Asking, type KeptWorker } from "../../../../lib/work/keptWorker";
import { wayFound, type WorkerClass } from "../../../../lib/work/workerWays";

/**
 * The longest one layout may take, in ms. Each is one a person asked for, said on the page while it goes on (layingOut.ts) and let go of
 * as they say, so this ends only what would never end: a chain of a hundred residues takes minutes, and comes.
 */
export const LAYOUT_MOST_MS = 600_000;

type Laid = { layout: Layout2D } | { without: WithoutForms };

/** A layout's worker, made by the browser's own `Worker`, or by what stands in for it. */
const startedBy = (Worker: WorkerClass) => new Worker(new URL("./layoutWorker.ts", import.meta.url), { type: "module" });

/** How a worker is started, where that was looked for (`layoutWorkersFound`): null where the page lets none start. */
let found: (() => Worker) | null | undefined;
let finding: Promise<void> | null = null;

/** Whether a structure is laid out here, there being no worker to lay it out on. */
const here = () => typeof Worker === "undefined" || found === null;

/**
 * Looks once for a way to start a layout's worker that the page lets be, before the first layout: for a page that is not Meno's, which
 * may refuse what the app's own never does (lib/work/workerWays). The app does not ask, and starts its workers as they are written here.
 */
export function layoutWorkersFound(): Promise<void> {
  return (finding ??= here() ? Promise.resolve() : wayFound(startedBy, { batch: [] }).then((way) => void (found = way)));
}

const layoutWorker = (most = LAYOUT_MOST_MS) => keptWorker<object, unknown>(() => (found ? found() : startedBy(Worker)), { most, ahead: 2 });

/**
 * The worker that lays out a drawing; the one beside it that lays it out by today's choices without its ring systems drawn by their
 * forms, while the drawing's lays it out by the rules (`layOut`); and one that lays out a structure ahead of being asked for it
 * (`layOutAhead`).
 */
const drawing = layoutWorker();
const byToday = layoutWorker();
const ahead = layoutWorker();

const asking = <T>(k: KeptWorker<object, unknown>, question: object, how?: Asking): Promise<T> => k.ask(question, how) as Promise<T>;

/**
 * A structure laid out as the engine lays it out (lib/layout/engine `layout2D`). Where its ring systems drawn by their forms make a fault
 * (`layout2DFirst`) and it is laid out again without them, the two ways of that are made at once: by the rules on the drawing's worker,
 * and by today's choices on the one beside it - begun as soon as the fault is found, let go of where the rules took no part, and else the
 * drawing made of the two (`layout2DAfterForms`). The same drawing as one worker would make, without the wait for the second. A structure
 * laid out ahead (`layOutAhead`) is let go of then, so that the two have the cores to themselves.
 */
export async function layOut(input: LayoutInput, signal?: AbortSignal): Promise<Layout2D> {
  if (here()) return Promise.resolve().then(() => layout2D(input));
  const beside = new AbortController();
  let today = null as Promise<WithoutForms | null> | null;
  const onTheWay = (a: { faulted?: true }) => {
    if (!a.faulted) return false;
    ahead.letGo();
    // (where today's is not to be had - its worker failed - the drawing's worker lays it out after)
    today ??= asking<{ without: WithoutForms }>(byToday, { without: { input, rulesOn: false } }, { signal: beside.signal }).then(
      (b) => b.without,
      () => null,
    );
    return true;
  };
  try {
    const laid = await asking<Laid>(drawing, { apart: input }, { signal, onTheWay });
    if ("layout" in laid) return laid.layout;
    const other = await today;
    return (await asking<{ layout: Layout2D }>(drawing, { after: { input, fresh: laid.without, today: other?.laid ?? null } }, { signal })).layout;
  } finally {
    beside.abort();
  }
}

/** Whether a structure laid out ahead of being asked for (`layOutAhead`) is laid out at once: only where there are workers to lay it out on. */
export function aheadPossible(): boolean {
  return !here();
}

/**
 * A structure that may be asked for next, laid out now on a worker beside the drawing's, so that it is ready when it is asked for - a
 * Clean-up's next trial of the groups it writes by name (chem/cleanUp `drawnAfresh`): the same engine, the same drawing. What it gives is
 * asked for, or never (`signal`: no longer to be); let go of where the drawing's own faults with its forms (`layOut`), and then laid out
 * on the drawing's worker when asked for. Where there are no workers - tests - it is laid out here, and only when asked for.
 */
export function layOutAhead(input: LayoutInput, signal?: AbortSignal): () => Promise<Layout2D> {
  if (here()) {
    let laying: Promise<Layout2D> | null = null;
    return () => (laying ??= layOut(input));
  }
  const laying = asking<{ layout: Layout2D }>(ahead, { input }, { signal }).then((a) => a.layout);
  // (one never asked for fails, if it does, unseen; one let go of - or failed - laid out on the drawing's worker when asked for; one not
  //  laid out in its time not tried again)
  laying.catch(() => undefined);
  let taken: Promise<Layout2D> | null = null;
  return () => (taken ??= laying.catch((e: unknown) => (e instanceof NotInTime ? Promise.reject(e) : layOut(input, signal))));
}

/**
 * A part of a structure drawn between the rest's atoms (lib/layout/around `layoutAround`), off the drawing's thread as `layOut` lays out
 * a whole one: drawing never waits for it.
 */
export function layOutAround(input: LayoutInput, part: readonly number[], fixed: FixedDrawing, signal?: AbortSignal): Promise<Around> {
  if (here()) return Promise.resolve().then(() => layoutAround(input, part, fixed));
  return asking<{ around: Around }>(drawing, { around: { input, part: [...part], fixed } }, { signal }).then((a) => a.around);
}

/** A structure's layout folded toward a shape (lib/layout/foldToward `foldedToward`), off the drawing's thread as `layOut` lays it out; null where it does not fold to it. */
export function layOutToward(input: LayoutInput, laid: Layout2D, shape: ShapeAsked, signal?: AbortSignal): Promise<Layout2D | null> {
  if (here()) return Promise.resolve().then(() => foldedToward(input, laid, shape));
  return asking<{ folded: Layout2D | null }>(drawing, { toward: { input, laid, shape } }, { signal }).then((a) => a.folded);
}

/** How many structures go to a worker at a time: enough that a message's cost is nothing beside them, few enough that the workers finish together. */
const BATCH = 16;

/** The workers that lay out many at once: as many as the machine's cores but one, at most eight - apart from the one that lays out a drawing, which is never kept waiting behind them. */
let pool: KeptWorker<object, unknown>[] | null = null;

function poolStarted(): KeptWorker<object, unknown>[] {
  const cores = typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  return (pool ??= Array.from({ length: Math.max(1, Math.min(8, cores - 1)) }, () => layoutWorker(BATCH * LAYOUT_MOST_MS)));
}

/**
 * Many structures laid out at once, each read back against itself
 * (lib/layout/many `laidOutChecked`): in batches across a pool of workers,
 * each worker taking the next batch as it finishes one. `progress` is told
 * how many are done as each batch comes back. In the order given; one the
 * engine cannot lay out says so in its place, and is never left out.
 */
export async function layOutMany(inputs: readonly LayoutInput[], progress?: (done: number) => void, signal?: AbortSignal): Promise<LaidOut[]> {
  if (here()) {
    return Promise.resolve().then(() => {
      const out = inputs.map(laidOutChecked);
      progress?.(out.length);
      return out;
    });
  }
  const out: LaidOut[] = new Array(inputs.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    poolStarted().map(async (k) => {
      while (next < inputs.length) {
        const from = next;
        const batch = inputs.slice(from, (next = Math.min(inputs.length, from + BATCH)));
        const { laid } = await asking<{ laid: LaidOut[] }>(k, { batch }, { signal });
        laid.forEach((l, i) => (out[from + i] = l));
        progress?.((done += batch.length));
      }
    }),
  );
  return out;
}
