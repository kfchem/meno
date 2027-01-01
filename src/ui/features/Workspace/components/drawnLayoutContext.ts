import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { useThree } from "@react-three/fiber";
import type {
  Atom as LAtom,
  Bond as LBond,
  Layout,
  LayoutOptions,
} from "../../../../lib/chem/layout2d";
import { frameClock } from "../../../theme/motion";

/**
 * The drawing as it stands, laid out, what it was laid out from, and the
 * zoom it was laid out at (`laidAt`): that changes as the layout does, not
 * as the view zooms. What the view's zoom changes is read apart from it
 * (`useDrawnZoom`), so that a zoom draws again only what it changes.
 */
export type DrawnLayout = {
  atoms: LAtom[];
  bonds: LBond[];
  opts: LayoutOptions;
  layout: Layout;
  laidAt: number;
  /** The size, as a share of its own, of each atom of a structure still coming into view (utils/appear): none where none is. */
  growing?: ReadonlyMap<number, number>;
  /** The atoms of the structures leaving the page (utils/appear `shrunkOut`), whose sizes `growing` gives. */
  leaving?: ReadonlySet<number>;
  /** Of the atoms `growing` gives a size, those of a structure too large to be laid out at each size: drawn at its own, and as strong as one of that size (utils/appear `Faded`). */
  faded?: ReadonlySet<number>;
  /** The atoms of the structures put down and held till their letters are drawn (utils/appear `appearedOnClock`): drawn at no strength, not started. */
  held?: ReadonlySet<number>;
  /** The atoms whose letters are asked for and not drawn yet (`LettersWaiting`): a structure coming into view is held for them. */
  letters?: Letters;
  /** What of the drawing is on each level of the page (docs/EDITOR-2D.md, *Front and back*), from the back: all of it on 0, till something is brought to the front. */
  levels?: readonly DrawnLevel[];
  /** While a drawing of many structures is on its way from one shape to another, both laid out already (utils/layoutOnWay): that way, a new one as one begins. */
  way?: object;
  /** While a drawing goes over from one laid out to another (utils/layoutOnWay): the one it goes to, the document's, as what the pointer does is asked of it (`endOf`). */
  end?: { atoms: LAtom[]; layout: Layout };
  /** While it goes over where it stands, drawn otherwise: that way, a new one as one begins. A label that is another goes over letter by letter meanwhile (Labels2D), and one a bond is to run through goes the sooner (`yields`). */
  over?: { yields: ReadonlySet<number> };
  /** Whether it goes over so: how strong what comes and goes of it is, a ring's circle, is said by its layout (`Layout.faint`), frame by frame. */
  goingOver?: boolean;
  /** While atoms deleted draw back into what is left, how far on they are, 0 to 1, and where each is drawn: what marks them goes with them (SelectionShade2D). */
  goes?: Goes;
};
export type Goes = { e: number; at: ReadonlyMap<number, { x: number; y: number }> };

/** The drawing as the document has it, for what the pointer hits: not the picture of it on its way there. */
export const endOf = (drawn: DrawnLayout): { atoms: LAtom[]; layout: Layout } => drawn.end ?? drawn;

/** What of the drawing is on one level of the page: its atoms and bonds the whole drawing's, its layout that of the structures there. */
export type DrawnLevel = { level: number; drawn: DrawnLayout };

const NO_IDS: ReadonlySet<number> = new Set();

/** The letters waited for (`LettersWaiting`), as what draws them tells and hears of them. */
export type Letters = {
  get(): ReadonlySet<number>;
  set(ids: ReadonlySet<number>): void;
  hear(f: () => void): () => void;
};

/**
 * The atoms whose letters are asked for and not drawn yet: a label's letters
 * are set off the page's thread, and drawn a frame or more after they are
 * asked for (Labels2D tells, as it sets them and as they are drawn). The
 * rest of a structure - its bonds, the marks of its labels - is drawn at
 * once: one coming into view is held, the whole of it, till its letters are
 * drawn (components/DrawnLayout, utils/appear `appearedOnClock`), so that no
 * frame shows its bonds or a + with no letters beside them. Those told hear
 * of each change at once, in the same commit or as the letters are drawn.
 */
export class LettersWaiting implements Letters {
  private ids: ReadonlySet<number> = new Set();
  /** What each that draws a share of the letters waits for: the letters of each level of the page are drawn by one of its own. */
  private readonly shares = new Map<unknown, ReadonlySet<number>>();
  private readonly heard = new Set<() => void>();
  /** The atoms waiting now. */
  get(): ReadonlySet<number> {
    return this.ids;
  }
  /** The atoms waiting now `ids` - of those `from` draws the letters of, where others draw the rest: those told where that changed. */
  set(ids: ReadonlySet<number>, from: unknown = this): void {
    this.shares.set(from, ids);
    if (this.shares.size > 1) ids = new Set([...this.shares.values()].flatMap((s) => [...s]));
    if (ids.size === this.ids.size && [...ids].every((id) => this.ids.has(id))) return;
    this.ids = ids;
    for (const f of [...this.heard]) f();
  }
  /** `from` draws no more letters: none of its waited for. */
  leave(from: unknown): void {
    if (!this.shares.delete(from)) return;
    this.set(this.shares.get(this) ?? NO_IDS);
  }
  /** What `from`, which draws a share of the letters, tells of them, and hears of them all. */
  shareOf(from: unknown): Letters {
    return { get: () => this.get(), set: (ids) => this.set(ids, from), hear: (f) => this.hear(f) };
  }
  /** `f` told of each change; what stops it. */
  hear(f: () => void): () => void {
    this.heard.add(f);
    return () => void this.heard.delete(f);
  }
}

/** The longest step a move takes in one frame, in seconds: a drawing slow to lay out gets where it goes in a few frames, not in as many as a light one. */
const MOVE_STEP = 1 / 15;

/**
 * The clock what moves on the page is drawn by - the atoms going to where a Clean-up or an undo put them, and what goes with them: the
 * words tied to a structure, R and S, the arrows, the gap where two bonds cross. It goes on by the frames drawn, only while something
 * moves (`hear`), so that a move sets off as its first frame is drawn, however long the new drawing took to work out, and every part of
 * it is as far along in each frame: each that hears is told of the frame's step at once, before the frame is drawn (components/DrawnLayout).
 */
export class DrawnClock {
  private readonly clock = frameClock(MOVE_STEP);
  private readonly heard = new Set<() => void>();
  private going = false;
  /** Its time, in ms. */
  now(): number {
    return this.clock.now();
  }
  /** `step` told of each frame's step from now on; what stops it. */
  hear(step: () => void): () => void {
    this.heard.add(step);
    return () => void this.heard.delete(step);
  }
  /** On by a frame `dt` seconds after the last, where anything moves (`own`: the drawing itself): whether it went on. The first frame of a move is one step, whatever time went by before it. */
  tick(dt: number, own: boolean): boolean {
    const go = own || this.heard.size > 0;
    if (go) this.clock.tick(this.going ? dt : Math.min(dt, 1 / 60));
    this.going = go;
    return go;
  }
  /** Whether any that hears is still on its way. */
  busy(): boolean {
    return this.heard.size > 0;
  }
  /** Each that hears told of the step. */
  tell(): void {
    for (const f of [...this.heard]) f();
  }
}

export const DrawnClockContext = createContext(new DrawnClock());

/** The clock the page's moves are drawn by; `step` called at each frame, before it is drawn, while `moving`. */
export function useDrawnClock(moving: boolean, step: () => void): DrawnClock {
  const clock = useContext(DrawnClockContext);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!moving) return;
    const stop = clock.hear(step);
    invalidate();
    return stop;
  }, [clock, moving, step, invalidate]);
  return clock;
}

export const DrawnLayoutContext = createContext<DrawnLayout | null>(null);

/** The drawing as it stands, laid out; see `DrawnLayoutProvider`. */
export function useDrawnLayout(): DrawnLayout {
  const value = useContext(DrawnLayoutContext);
  if (!value) {
    throw new Error("useDrawnLayout needs a DrawnLayoutProvider above it");
  }
  return value;
}

/** The view's zoom as the drawing takes it up (components/DrawnLayout), for those who read it to hear of each change. */
export type DrawnZoom = {
  get: () => number;
  set: (zoom: number) => void;
  subscribe: (heard: () => void) => () => void;
};

/** A zoom to be taken up, starting at `start`. */
export function drawnZoomOf(start: number): DrawnZoom {
  let zoom = start;
  const heard = new Set<() => void>();
  return {
    get: () => zoom,
    set: (z) => {
      if (z === zoom) return;
      zoom = z;
      for (const f of heard) f();
    },
    subscribe: (f) => {
      heard.add(f);
      return () => void heard.delete(f);
    },
  };
}

export const DrawnZoomContext = createContext<DrawnZoom | null>(null);

const asIs = (zoom: number) => zoom;

/**
 * The zoom the drawing is taken up at - or what `select` makes of it,
 * drawn again only as that changes: a line kept as wide as the screen's
 * least, say, changes with the zoom only once the view is out far enough
 * for it to be kept so, and the rest of the time a zoom leaves it as it is.
 * `select` gives a number, a string, a boolean or null (compared as it is).
 */
export function useDrawnZoom(): number;
export function useDrawnZoom<T extends number | string | boolean | null>(select: (zoom: number) => T): T;
export function useDrawnZoom(select: (zoom: number) => unknown = asIs): unknown {
  const zoom = useContext(DrawnZoomContext);
  if (!zoom) {
    throw new Error("useDrawnZoom needs a DrawnLayoutProvider above it");
  }
  const read = () => select(zoom.get());
  return useSyncExternalStore(zoom.subscribe, read, read);
}
