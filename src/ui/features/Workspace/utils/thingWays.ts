/**
 * What lies on the page beside its structures - reaction arrows, words, "+" signs, shapes, writing by hand, pictures, catalytic cycles -
 * on its way to where it is put, with the structures (docs/EDITOR-2D.md, *A step put in*): an undo, a redo or an edit that moves it with
 * no hand on it takes it there on the drawing's own curve, in its time and by its clock (components/DrawnLayout), never at once ahead of
 * the compounds it stands among. Pure but for `ThingGroups`, which tells the groups the things are drawn in: the time is given.
 */
import { easeOut } from "../../../theme/motion";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { InkStroke } from "../../../../lib/chem/ink";
import type { Arrow, EditorState } from "../store/types";

type Pt = { x: number; y: number };
/** A thing and where it lies: its key as its group has it (presenting/talkAway `useThingRef`); and by how far it was moved whole from `was`, or null where it is otherwise changed. */
type Thing = { key: string; of: object; movedFrom: (was: object) => Pt | null };
/** What of the page is asked for. */
export type WaysPage = Pick<EditorState, "arrows" | "captions" | "pluses" | "shapes" | "inks" | "pictures" | "cycles">;

/** Nearer than this in the page's units is the same place. */
const SAME = 1e-6 * NOMINAL_BOND_LENGTH;
const near = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y) <= SAME;

/** Whether two are the same but for what `but` names. */
function alikeBut(a: object, b: object, but: readonly string[]): boolean {
  const [p, q] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(p), ...Object.keys(q)])].every((k) => but.includes(k) || p[k] === q[k]);
}
const byMiddle = (key: string, now: Pt & object): Thing => ({ key, of: now, movedFrom: (was) => (alikeBut(was, now, ["x", "y"]) ? { x: now.x - (was as Pt).x, y: now.y - (was as Pt).y } : null) });

/** How far strokes written (`was`) were moved to be `now`, every point of them alike; null where they are others. */
function strokesMoved(was: readonly InkStroke[], now: readonly InkStroke[]): Pt | null {
  const [p, q] = [was[0]?.points, now[0]?.points];
  if (!p?.length || !q?.length || was.length !== now.length) return null;
  const by = { x: q[0] - p[0], y: q[1] - p[1] };
  const all = now.every((s, k) => {
    const w = was[k].points;
    return w.length === s.points.length && s.points.every((v, i) => i % 3 === 2 || Math.abs(v - w[i] - (i % 3 ? by.y : by.x)) <= SAME);
  });
  return all ? by : null;
}

/**
 * The page's things that go so, each kind's worked out again only as it changes. Not words that belong to a structure, nor brackets:
 * those go with what they are of by themselves.
 */
export function thingsOf(page: WaysPage, last?: { page: WaysPage; kinds: Record<keyof WaysPage, Thing[]> }): Record<keyof WaysPage, Thing[]> {
  const kind = <K extends keyof WaysPage>(k: K, make: (xs: WaysPage[K]) => Thing[]) => (last && last.page[k] === page[k] ? last.kinds[k] : make(page[k]));
  return {
    arrows: kind("arrows", (xs) => xs.map((a) => byMiddle(`arrow:${a.id}`, a))),
    captions: kind("captions", (xs) => xs.filter((c) => !c.of).map((c) => byMiddle(`caption:${c.id}`, c))),
    pluses: kind("pluses", (xs) => xs.map((p) => byMiddle(`plus:${p.id}`, p))),
    pictures: kind("pictures", (xs) => xs.map((p) => byMiddle(`picture:${p.id}`, p))),
    cycles: kind("cycles", (xs) => xs.map((c) => byMiddle(`cycle:${c.id}`, c))),
    shapes: kind("shapes", (xs) =>
      xs.filter((s) => s.kind !== "brackets").map((s) => ({
        key: `shape:${s.id}`,
        of: s,
        movedFrom: (was) => {
          const w = was as typeof s;
          const by = { x: s.x0 - w.x0, y: s.y0 - w.y0 };
          return near(by, { x: s.x1 - w.x1, y: s.y1 - w.y1 }) && alikeBut(w, s, ["x0", "y0", "x1", "y1"]) ? by : null;
        },
      })),
    ),
    inks: kind("inks", (xs) => xs.map((k) => ({ key: `ink:${k.id}`, of: k, movedFrom: (was) => (alikeBut(was, k, ["strokes"]) ? strokesMoved((was as typeof k).strokes, k.strokes) : null) }))),
  };
}

type Way = { from: Pt; start: number };

/**
 * Where the page's things are drawn, off from where they lie (`step`), as they go there: brought up to date with the page at each
 * change of it, and with the time at each frame.
 */
export class ThingWays {
  private last: { page: WaysPage; kinds: Record<keyof WaysPage, Thing[]> } | undefined;
  private readonly going = new Map<string, Way>();

  constructor(private readonly ms: number) {}

  private offOf(w: Way, now: number): Pt {
    const left = 1 - easeOut(Math.min(1, Math.max(0, (now - w.start) / this.ms)));
    return { x: w.from.x * left, y: w.from.y * left };
  }

  /**
   * How far off each thing on its way is drawn at `now`. `atOnce`: the page is as a hand has it, everything where it lies. `moved`:
   * whether a structure was moved by this much as the page changed - an arrow that comes with such a change, as far on from one like it as
   * that, comes out of that one: a step put in, done again.
   */
  step(page: WaysPage, now: number, atOnce: boolean, moved: (by: Pt) => boolean = () => false): ReadonlyMap<string, Pt> {
    const { last } = this;
    if (!last || (Object.keys(last.page) as (keyof WaysPage)[]).some((k) => last.page[k] !== page[k])) {
      const { arrows, captions, pluses, shapes, inks, pictures, cycles } = page;
      const of = { arrows, captions, pluses, shapes, inks, pictures, cycles };
      const kinds = thingsOf(of, last);
      this.last = { page: of, kinds };
      if (last)
        for (const k of Object.keys(kinds) as (keyof WaysPage)[]) {
          if (kinds[k] === last.kinds[k]) continue;
          const were = new Map(last.kinds[k].map((t) => [t.key, t.of]));
          for (const t of kinds[k]) {
            const was = were.get(t.key);
            were.delete(t.key);
            if (was === t.of) continue;
            // (a hand on it: where it is put, at once)
            const by = atOnce ? null : was ? t.movedFrom(was) : k === "arrows" ? outOf(t.of as Arrow, last.page.arrows, page.arrows, moved) : null;
            // (changed otherwise with no hand on it: what is left of its way goes on, under what goes over by itself - utils/markPresence)
            if (!by) { if (atOnce || !was) this.going.delete(t.key); }
            else if (Math.hypot(by.x, by.y) > SAME) {
              const w = this.going.get(t.key);
              const off = w ? this.offOf(w, now) : { x: 0, y: 0 };
              this.going.set(t.key, { from: { x: off.x - by.x, y: off.y - by.y }, start: now });
            }
          }
          for (const gone of were.keys()) this.going.delete(gone);
        }
    }
    const out = new Map<string, Pt>();
    for (const [key, w] of this.going) {
      if (now - w.start >= this.ms) this.going.delete(key);
      else out.set(key, this.offOf(w, now));
    }
    return out;
  }
}

/** How far an arrow that came (`a`) is from one like it that was there (`had`) and is (`now`), along their one line, where structures were `moved` as far; none, where it came otherwise. */
function outOf(a: Arrow, had: readonly Arrow[], now: readonly Arrow[], moved: (by: Pt) => boolean): Pt | null {
  for (const b of now) {
    const was = had.find((x) => x.id === b.id);
    if (!was || Math.abs(was.angle - a.angle) > 1e-9 || Math.abs(was.length - a.length) > SAME) continue;
    const by = { x: a.x - was.x, y: a.y - was.y };
    if (Math.hypot(by.x, by.y) > SAME && moved(by)) return by;
  }
  return null;
}

/** The groups the page's things are drawn in, by their keys, told how far off each is drawn. */
export class ThingGroups {
  private readonly groups = new Map<string, Set<() => void>>();
  private off: ReadonlyMap<string, Pt> = new Map();
  /** How far off the thing is drawn; none, where it lies. */
  of(key: string): Pt | undefined {
    return this.off.get(key);
  }
  /** `told` as that changes for the thing `key`; what stops it. */
  on(key: string, told: () => void): () => void {
    const all = this.groups.get(key) ?? new Set();
    this.groups.set(key, all.add(told));
    return () => {
      all.delete(told);
      if (!all.size && this.groups.get(key) === all) this.groups.delete(key);
    };
  }
  put(off: ReadonlyMap<string, Pt>): void {
    if (!off.size && !this.off.size) return;
    const keys = new Set([...this.off.keys(), ...off.keys()]);
    this.off = off;
    for (const k of keys) this.groups.get(k)?.forEach((told) => told());
  }
}

const groups = new WeakMap<object, ThingGroups>();
/** A workspace's, by its store. */
export function thingGroupsOf(store: object): ThingGroups {
  let of = groups.get(store);
  if (!of) groups.set(store, (of = new ThingGroups()));
  return of;
}
