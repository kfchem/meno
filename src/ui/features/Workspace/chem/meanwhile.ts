/**
 * A Clean-up under way beside what the chemist goes on doing (docs/EDITOR-2D.md, *A Clean-up goes on beside an edit*): each structure
 * asked about is watched on its own. One edited is let go of there and then, and stays as the chemist made it; the others are laid out as
 * ever, and put on the page as it is by then - between two of the chemist's steps, never into one.
 */
import type { LaidAnew } from "../document";
import { onceFree } from "../store/gesture";
import type { Bond, EditorState, Model } from "../store/types";
import { same } from "../utils/samePage";

/**
 * What a Clean-up reads of the page, and the one call it ends in: the editor's store, which changes meanwhile (`subscribe`) - or the page
 * a conversation plans on (conversation/cleanUp), which does not, the call kept to be made in its change set.
 */
export type CleanUpPage = {
  getState(): Pick<EditorState, "model" | "nextId" | "justExpanded" | "docStyle" | "relayout" | "arrows" | "pluses" | "captions" | "relations" | "structureMaps" | "ringFills" | "aromaticRings"> & Partial<Pick<EditorState, "cycles" | "relayoutAhead">>;
  subscribe?: undefined;
} | { getState(): EditorState; subscribe(told: (now: EditorState) => void): () => void };

/** Every structure a Clean-up was asked about was edited while it was worked on: nothing of it is applied. */
export class CleanUpSuperseded extends Error {
  constructor() {
    super("The structure changed while it was being cleaned up, so nothing was moved.");
    this.name = "CleanUpSuperseded";
  }
}

/** A Clean-up the chemist stopped (`CleanUpAsked.stop`): nothing of it applied. */
export class CleanUpStopped extends Error {
  constructor() {
    super("The clean-up was stopped, so nothing was moved.");
    this.name = "CleanUpStopped";
  }
}

/** The structures asked about (`watchStructures`), followed until `end`. */
export type Watched = {
  /** Whether the `k`th stands as it was asked about: no atom or bond of it changed, none more on it, none gone. */
  stands(k: number): boolean;
  /** What is asked of the engine for the `k`th goes by this: it ends once that one is edited, and as `signal` ends. */
  signalOf(k: number): AbortSignal;
  /** Ends once nobody waits for any of it: stopped, or every structure edited. */
  signal: AbortSignal;
  /** Which of the two it was. */
  over(): CleanUpStopped | CleanUpSuperseded;
  /** Waits till the page is between two of the chemist's steps (store/gesture `onceFree`), or `signal` ends. */
  free(): Promise<void>;
  /** Nothing is asked with it any more. */
  end(): void;
};

/** Each of `structures` - the ids of its atoms on the page `store` - watched from now on; `stop` ends all of it. */
export function watchStructures(store: CleanUpPage, structures: readonly Iterable<number>[], stop?: AbortSignal): Watched {
  const held = store.getState().model;
  const of = structures.map((ids) => structureIn(held, new Set(ids)));
  const each = structures.map(() => new AbortController());
  const all = new AbortController();
  const letGo = () => {
    all.abort();
    for (const c of each) c.abort();
  };
  if (stop?.aborted) letGo();
  stop?.addEventListener("abort", letGo);
  let seen = held;
  const look = () => {
    const { model } = store.getState();
    if (model === seen) return;
    seen = model;
    of.forEach((s, k) => !each[k].signal.aborted && !standsIn(model, s) && each[k].abort());
    if (each.length && each.every((c) => c.signal.aborted)) letGo();
  };
  const off = store.subscribe?.(look);
  return {
    stands: (k) => (look(), !each[k].signal.aborted),
    signalOf: (k) => each[k].signal,
    signal: all.signal,
    over: () => (stop?.aborted ? new CleanUpStopped() : new CleanUpSuperseded()),
    free: () =>
      new Promise((go) => {
        if (!store.subscribe || all.signal.aborted) return go();
        const none = onceFree(store, go);
        all.signal.addEventListener("abort", () => (none(), go()), { once: true });
      }),
    end: () => {
      off?.();
      stop?.removeEventListener("abort", letGo);
    },
  };
}

/** A structure as a page has it: its atoms, and every bond that one of them is an end of. */
type Structure = { ids: ReadonlySet<number>; atoms: Model["atoms"]; bonds: Model["bonds"] };

const structureIn = (m: Model, ids: ReadonlySet<number>): Structure => ({ ids, atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => onOneOf(b, ids)) });
const onOneOf = (b: Bond, ids: ReadonlySet<number>) => ids.has(b.a) || ids.has(b.b) || !!b.endpoints?.some((e) => ids.has(e));

/** Whether `s` is on `m` just as it is. (What is not touched by an edit is the same object after it: looked into only where it is not.) */
function standsIn(m: Model, s: Structure): boolean {
  const now = structureIn(m, s.ids);
  return alikeById(s.atoms, now.atoms) && alikeById(s.bonds, now.bonds);
}
function alikeById<T extends { id: number }>(was: readonly T[], now: readonly T[]): boolean {
  if (was.length !== now.length) return false;
  if (was.every((x, i) => x === now[i])) return true;
  const there = new Map(now.map((x) => [x.id, x]));
  return was.every((x) => same(x, there.get(x.id)));
}

/**
 * `laid`, worked out with the page's free ids from `from` on, with each id it took moved on by `by`: for a page on which the chemist's own
 * new atoms and bonds have taken the first of them meanwhile. As it is where they have taken none.
 */
export function laidOnFreeIds(laid: LaidAnew, from: number, by: number): LaidAnew {
  if (by <= 0) return laid;
  const on = (id: number) => (id >= from ? id + by : id);
  const narrow = <T extends { narrow?: number }>(b: T): T => (b.narrow != null ? { ...b, narrow: on(b.narrow) } : b);
  const { atoms, bonds, added, removed, eta, gaps, ...rest } = laid.change;
  return {
    change: {
      ...rest,
      atoms: atoms.map((a) => ({ ...a, id: on(a.id) })),
      bonds: bonds.map((b) => narrow({ ...b, id: on(b.id) })),
      ...(added ? { added: added.map((h) => narrow({ ...h, on: on(h.on) })) } : {}),
      ...(removed ? { removed: removed.map(on) } : {}),
      ...(eta ? { eta: eta.map((e) => ({ ...e, metal: on(e.metal), atoms: e.atoms.map(on), bonds: e.bonds.map(on) })) } : {}),
      ...(gaps ? { gaps: { among: gaps.among.map(on), behind: gaps.behind.map((g) => ({ back: on(g.back), front: on(g.front) })) } } : {}),
    },
    labels: laid.labels.map((l) => ({ ...l, at: on(l.at), atoms: l.atoms.map(on) })),
    drawnOut: laid.drawnOut.map((l) => ({ at: on(l.at), from: on(l.from) })),
  };
}
