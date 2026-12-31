/**
 * The marks on the page - arrows, "+" signs, shapes, electron-pushing arrows, orbitals, words, writing by hand, cycles - coming, going and
 * changing by themselves (docs/LOOK.md, *Motion*): one put down comes from nothing to its strength over `DURATION.base`, one taken off
 * goes back the way it came, still drawn as it last was, and one that is changed where it lies - its kind, its line, its colour - goes
 * over in its place, what it was going as what it is comes. One rule for all of them; those that come or go with a structure are as strong
 * as that is instead (utils/appear). The document is changed at once: only what is drawn is on its way, from as strong as it was drawn
 * then, so that a change in the middle of another goes on from there. Pure: the time is given.
 */
import { DURATION, easeOut } from "../../../theme/motion";

/** How a mark looks where it lies, in two words: its form, and its colours, which alone go over in less time. Not where it lies: a mark moved is the same one (utils/thingWays). */
export type MarkLook = { form: string; colour: string };

/** A mark no more on the page, or as it was before it was changed: as it was last drawn, by a key of its own. */
export type MarkGone<T> = { key: string; item: T; strength: number };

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
};

const BASE_MS = DURATION.base * 1000;
const QUICK_MS = DURATION.quick * 1000;

/** How strong a mark is `u` of the way in, 0 to 1: eased out, and going, the same way back. What it was and what it is, crossing, are together never fainter than 63/64 of either. */
export const markStrength = easeOut;

/** How far in one is that is as strong as that: `markStrength` the other way round. */
export function markWay(strength: number): number {
  return 1 - Math.cbrt(1 - Math.min(1, Math.max(0, strength)));
}

type Kept<T> = { item: T; look: MarkLook; /** How far in it was, 0 to 1, at `at`. */ u: number; at: number; ms: number };

export class MarkPresence<T extends { id: number }> {
  private here = new Map<number, Kept<T>>();
  private gone: (Kept<T> & { key: string })[] = [];
  private items: readonly T[] | null = null;
  private count = 0;

  constructor(private readonly look: (item: T) => MarkLook) {}

  private inAt(k: Kept<T>, now: number): number {
    return Math.min(1, k.u + Math.max(0, now - k.at) / k.ms);
  }
  private outAt(k: Kept<T>, now: number): number {
    return Math.max(0, k.u - Math.max(0, now - k.at) / k.ms);
  }

  /** The page's marks `items` at `now`: brought up to date with them as they change. Whether any is on its way. */
  step(items: readonly T[], now: number, how: MarkStep<T>): boolean {
    if (how.atOnce || !this.items) {
      this.gone = [];
      if (this.items !== items || [...this.here.values()].some((k) => k.u < 1)) this.here = new Map(items.map((item) => [item.id, this.whole(item, now)]));
    } else if (this.items !== items) this.took(items, now, how);
    this.items = items;
    this.gone = this.gone.filter((g) => this.outAt(g, now) > 0);
    return this.gone.length > 0 || [...this.here.values()].some((k) => k.u < 1 && this.inAt(k, now) < 1);
  }

  private whole(item: T, now: number): Kept<T> {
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
      if (k && (how.hand || (formed && k.look.colour === look.colour) || how.same?.(k.item, item))) {
        this.here.set(item.id, { ...k, item, look });
        continue;
      }
      const ms = k && formed ? QUICK_MS : BASE_MS;
      if (k) this.leave(k, now, ms, how);
      // (as it was a moment ago - an undo of what took or changed it: on from as strong as that is still drawn)
      const back = this.gone.findIndex((g) => g.item.id === item.id && g.look.form === look.form && g.look.colour === look.colour);
      const u = back >= 0 ? this.outAt(this.gone.splice(back, 1)[0], now) : k ? 0 : markWay(how.from?.(item) ?? 0);
      this.here.set(item.id, { item, look, u, at: now, ms });
    }
    for (const k of was.values()) if (!how.elsewhere?.(k.item)) this.leave(k, now, BASE_MS, how);
  }

  private leave(k: Kept<T>, now: number, ms: number, how: MarkStep<T>): void {
    const u = this.inAt(k, now);
    if (u <= 0) return;
    this.gone.push({ key: `${k.item.id}-was-${++this.count}`, item: how.last?.(k.item) ?? k.item, look: k.look, u, at: now, ms });
  }

  /** How strong the mark `id` is drawn at `now`, 0 to 1. */
  strength(id: number, now: number): number {
    const k = this.here.get(id);
    if (!k || k.u >= 1) return 1;
    return markStrength(this.inAt(k, now));
  }

  /** What is drawn on at `now` of the marks no more there and of how others were. */
  going(now: number): MarkGone<T>[] {
    return this.gone.map((g) => ({ key: g.key, item: g.item, strength: markStrength(this.outAt(g, now)) }));
  }
}

/** `item` in one word, less what `but` names. */
export function wordOf(item: object, but: readonly string[]): string {
  return JSON.stringify(item, (k, v) => (but.includes(k) ? undefined : v));
}
