/**
 * The marks on the page - arrows, "+" signs, shapes, electron-pushing arrows, orbitals, words, writing by hand, cycles - coming, going and
 * changing by themselves (docs/LOOK.md, *Motion*): one put down comes from nothing to its strength over `DURATION.base`, one taken off
 * goes evenly in as long, still drawn as it last was, and one that is changed where it lies - its kind, its line, its colour - goes
 * over in its place, what it was going as what it is comes. One rule for all of them; those that come or go with a structure are as strong
 * as that is instead (utils/appear). The document is changed at once: only what is drawn is on its way, from as strong as it was drawn
 * then, so that a change in the middle of another goes on from there. One given another place or size, no other look, goes over there
 * whole, over `DURATION.move` on the drawing's curve (`MarkPlace`); one given another colour alone stays the one mark, its colours going over
 * as a bond's does, evenly in `DURATION.quick` (`Paint`). Pure: the time is given.
 */
import { DURATION, easeOut, evenly } from "../../../theme/motion";
import { colourBetween } from "./becoming";

/**
 * How a mark looks where it lies, in two words: its form, and its colours, which alone go over in less time. Not where it lies: a mark moved is
 * the same one (utils/thingWays). `paints`, those colours by its parts - its line, its fill -: "" the one it has of its own accord, null none
 * at all. Told, one whose colours alone change is drawn once, in colours between; not told, what it was goes as what it is comes.
 */
export type MarkLook = { form: string; colour: string; paints?: readonly (string | null)[] };

/** A colour as it is drawn, and how much of it there is, 0 to 1: a fill that comes or goes has its own colour, less of it. */
export type Paint = { color: string; there: number };

/** A colour `u` of the way from `a` to `b`. */
export const paintBetween = (a: Paint, b: Paint, u: number): Paint => ({
  color: !a.there ? b.color : !b.there ? a.color : colourBetween(a.color, b.color, u),
  there: a.there + (b.there - a.there) * u,
});

/** A mark no more on the page, or as it was before it was changed: as it was last drawn, by a key of its own. `paints`, its colours then, where they were on their way. */
export type MarkGone<T> = { key: string; item: T; strength: number; paints?: readonly Paint[] | null };

/** Where a mark of a kind lies and how large it is, `P`, for one that goes over to another by itself. */
export type MarkPlace<T, P> = {
  of: (item: T) => P;
  /** The place `k` of the way from `a` to `b`, 0 to 1. */
  between: (a: P, b: P, k: number) => P;
  /** `item` drawn at `place`. */
  put: (item: T, place: P) => T;
  /** How far it was moved whole from `was` to `now`, where its group is taken there by itself (utils/thingWays); else null. */
  moved?: (was: P, now: P) => { x: number; y: number } | null;
  /** `place` moved by as much. */
  shifted?: (place: P, by: { x: number; y: number }) => P;
};

/** Whether two places are one. */
function samePlace(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const [p, q] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = Object.keys(p);
  return keys.length === Object.keys(q).length && keys.every((k) => k in q && samePlace(p[k], q[k]));
}

/** Each number of a place `k` of the way from `a` to `b`: its corners, its middle and its size together. */
export function placeBetween<P extends Record<string, number>>(a: P, b: P, k: number): P {
  return Object.fromEntries(Object.keys(b).map((n) => [n, a[n] + (b[n] - a[n]) * k])) as P;
}

/** How the page is as its marks change. */
export type MarkStep<T> = {
  /** Everything as it is at once: another page, one not seen yet, a talk. */
  atOnce: boolean;
  /** A hand is on the page: what it changes is as the hand has it, with nothing left of how it was. */
  hand: boolean;
  /** How strong this one is seen already as it comes - drawn by something else till now -, or null: from nothing. */
  from?: (item: T) => number | null;
  /** Whether this one goes with something else, or is drawn on by it. */
  elsewhere?: (item: T) => boolean;
  /** Whether this change of one is no other look of it: it goes over to that by itself. */
  same?: (was: T, now: T) => boolean;
  /** This one as it was last drawn, where that is not as the page has it. */
  last?: (item: T) => T;
  /** The colours the parts of this one have of their own accord (`MarkLook` `paints`). */
  own?: (item: T) => readonly string[];
};

const BASE_MS = DURATION.base * 1000;
const QUICK_MS = DURATION.quick * 1000;
const MOVE_MS = DURATION.move * 1000;

/** How strong a mark is `u` of the way in, 0 to 1: eased out - and what a changed one was, going as what it is comes, the same way back: crossing, the two are together never fainter than 63/64 of either. One taken off goes evenly (`MarkPresence`). */
export const markStrength = easeOut;

/** How far in one is that is as strong as that: `markStrength` the other way round. */
export function markWay(strength: number): number {
  return 1 - Math.cbrt(1 - Math.min(1, Math.max(0, strength)));
}

type Kept<T, P> = { item: T; look: MarkLook; /** How far in it was, 0 to 1, at `at`. */ u: number; at: number; ms: number; /** Where it was drawn as it was given another place, and when. */ way?: { from: P; at: number }; /** The colours it was drawn in as it was given others, those it goes to, and when. */ paint?: { from: readonly Paint[]; to: readonly Paint[]; at: number }; /** Taken off, nothing coming in its place: how strong it was drawn then. */ alone?: number };

/** Colours as they are drawn at rest: `own`, those the parts have of their own accord. */
const paintsIn = (paints: readonly (string | null)[], own: readonly string[] = []): Paint[] => paints.map((c, i) => ({ color: c || (own[i] ?? "black"), there: c == null ? 0 : 1 }));

export class MarkPresence<T extends { id: number }, P = unknown> {
  private here = new Map<number, Kept<T, P>>();
  private gone: (Kept<T, P> & { key: string; last?: readonly Paint[] | null })[] = [];
  private items: readonly T[] | null = null;
  private count = 0;
  /** The marks on their way as this was last brought up to date: by their ids, those gone by their keys. */
  onWay: ReadonlySet<number | string> = new Set();

  constructor(
    private readonly look: (item: T) => MarkLook,
    private readonly place?: MarkPlace<T, P>,
  ) {}

  private inAt(k: Kept<T, P>, now: number): number {
    return Math.min(1, k.u + Math.max(0, now - k.at) / k.ms);
  }
  private outAt(k: Kept<T, P>, now: number): number {
    return Math.max(0, k.u - Math.max(0, now - k.at) / k.ms);
  }
  /**
   * How strong one gone is drawn at `now`: one taken off, the same share less in every frame - the way it came backwards, it lost
   * a quarter of its ink in its last frame, and near half where a frame was lost -, what a changed one was, as `markStrength` has it.
   */
  private outStrength(g: Kept<T, P>, now: number): number {
    return g.alone == null ? markStrength(this.outAt(g, now)) : Math.max(0, g.alone - Math.max(0, now - g.at) / g.ms);
  }

  /** The page's marks `items` at `now`: brought up to date with them as they change. Whether any is on its way. */
  step(items: readonly T[], now: number, how: MarkStep<T>): boolean {
    const changed = this.items !== items;
    if (how.atOnce || !this.items) {
      this.gone = [];
      if (this.items !== items || [...this.here.values()].some((k) => k.u < 1 || k.way || k.paint)) this.here = new Map(items.map((item) => [item.id, this.whole(item, now)]));
    } else if (this.items !== items) this.took(items, now, how);
    this.items = items;
    this.gone = this.gone.filter((g) => this.outStrength(g, now) > 0);
    // (none on its way before, and none changed: nothing to look through)
    if (!changed && !this.onWay.size) return false;
    const on = new Set<number | string>(this.gone.map((g) => g.key));
    for (const [id, k] of this.here) if ((k.u < 1 && this.inAt(k, now) < 1) || (k.way && now - k.way.at < MOVE_MS) || (k.paint && now - k.paint.at < QUICK_MS)) on.add(id);
    this.onWay = on;
    return on.size > 0;
  }

  private whole(item: T, now: number): Kept<T, P> {
    const was = this.here.get(item.id);
    return { item, look: was?.item === item ? was.look : this.look(item), u: 1, at: now, ms: BASE_MS };
  }

  private took(items: readonly T[], now: number, how: MarkStep<T>): void {
    const was = this.here;
    this.here = new Map();
    for (const item of items) {
      const k = was.get(item.id);
      was.delete(item.id);
      if (k?.item === item) {
        this.here.set(item.id, k);
        continue;
      }
      const look = this.look(item);
      const formed = k?.look.form === look.form;
      const same = !!k && !!how.same?.(k.item, item);
      const recoloured = k?.look.colour !== look.colour;
      // (its colours, where they are told, go over by themselves, whatever else of it does: an arrow with branches given another)
      const painted = recoloured && (formed || same) && !!k?.look.paints && !!look.paints;
      if (k && (how.hand || (!painted && (same || (formed && !recoloured))))) {
        this.here.set(item.id, { ...k, item, look, way: how.hand ? undefined : this.wayTo(k, item, now, how), ...(how.hand ? { paint: undefined } : {}) });
        continue;
      }
      if (k && painted) {
        const from = this.paintsOf(k, now) ?? paintsIn(k.look.paints!, how.own?.(k.item));
        this.here.set(item.id, { ...k, item, look, way: this.wayTo(k, item, now, how), paint: { from, to: paintsIn(look.paints!, how.own?.(item)), at: now } });
        continue;
      }
      const ms = k && formed ? QUICK_MS : BASE_MS;
      if (k) this.leave(k, now, ms, how);
      // (as it was a moment ago - an undo of what took or changed it: on from as strong as that is still drawn)
      const back = this.gone.findIndex((g) => g.item.id === item.id && g.look.form === look.form && g.look.colour === look.colour);
      const u = back >= 0 ? markWay(this.outStrength(this.gone.splice(back, 1)[0], now)) : k ? 0 : markWay(how.from?.(item) ?? 0);
      this.here.set(item.id, { item, look, u, at: now, ms });
    }
    for (const k of was.values()) if (!how.elsewhere?.(k.item)) this.leave(k, now, BASE_MS, how, true);
  }

  /** The colours `k` is drawn in at `now`, on their way to being its own; there, none. */
  private paintsOf(k: Kept<T, P> | undefined, now: number): readonly Paint[] | null {
    if (!k?.paint || now - k.paint.at >= QUICK_MS) return null;
    const { from, to, at } = k.paint;
    return to.map((p, i) => paintBetween(from[i] ?? p, p, evenly(Math.max(0, now - at) / QUICK_MS)));
  }

  /** The way of one drawn as `k` till now to where it lies as `item`: on from where it is seen. */
  private wayTo(k: Kept<T, P>, item: T, now: number, how: MarkStep<T>): Kept<T, P>["way"] {
    const { place } = this;
    if (!place) return undefined;
    const [was, is] = [place.of(k.item), place.of(item)];
    if (samePlace(was, is)) return k.way;
    const by = place.moved?.(was, is);
    if (by) return k.way && place.shifted ? { ...k.way, from: place.shifted(k.way.from, by) } : k.way;
    return { from: place.of(this.drawnAs(k, how.last?.(k.item) ?? k.item, now)), at: now };
  }

  /** `item` as `k` has it drawn at `now`: where it lies, or on its way there. */
  private drawnAs(k: Kept<T, P> | undefined, item: T, now: number): T {
    const { place } = this;
    if (!place || !k?.way || now - k.way.at >= MOVE_MS) return item;
    return place.put(item, place.between(k.way.from, place.of(item), easeOut(Math.max(0, now - k.way.at) / MOVE_MS)));
  }

  /** `item`, of the page's marks, as it is drawn at `now`: itself, where it is there. */
  placed(item: T, now: number): T {
    return this.drawnAs(this.here.get(item.id), item, now);
  }

  private leave(k: Kept<T, P>, now: number, ms: number, how: MarkStep<T>, alone = false): void {
    const u = this.inAt(k, now);
    if (u <= 0) return;
    this.gone.push({ key: `${k.item.id}-was-${++this.count}`, item: this.drawnAs(k, how.last?.(k.item) ?? k.item, now), look: k.look, u, at: now, ms, last: this.paintsOf(k, now), ...(alone ? { alone: markStrength(u) } : {}) });
  }

  /** How strong the mark `id` is drawn at `now`, 0 to 1. */
  strength(id: number, now: number): number {
    const k = this.here.get(id);
    if (!k || k.u >= 1) return 1;
    return markStrength(this.inAt(k, now));
  }

  /** How strong the one gone by the key `key` is drawn at `now`. */
  strengthGone(key: string, now: number): number {
    const g = this.gone.find((x) => x.key === key);
    return g ? this.outStrength(g, now) : 0;
  }

  /** What is drawn on at `now` of the marks no more there and of how others were. */
  going(now: number): MarkGone<T>[] {
    return this.gone.map((g) => ({ key: g.key, item: g.item, strength: this.outStrength(g, now), ...(g.last ? { paints: g.last } : {}) }));
  }

  /** The colours the mark `id` is drawn in at `now`, part by part, while they are on their way to its own (`MarkLook` `paints`); else none. */
  paints(id: number, now: number): readonly Paint[] | null {
    return this.paintsOf(this.here.get(id), now);
  }
}

/** `item` in one word, less what `but` names. */
export function wordOf(item: object, but: readonly string[]): string {
  return JSON.stringify(item, (k, v) => (but.includes(k) ? undefined : v));
}
