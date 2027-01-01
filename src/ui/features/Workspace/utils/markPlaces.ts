/**
 * The marks a hand moves - an atom's charge, its R or S, a bond's E or Z
 * (docs/EDITOR-2D.md, *Charges, R and S put by hand*) - each by a key, as
 * the selection holds them (`selMarks`); where each is shown now, as the
 * view lays them out (`marksShown`), which the box, Select All, a move of
 * the selection and a mark's own drag read; and where a mark dragged by
 * itself snaps (`markSnapped`).
 */
import type { MarkOf, MarksAt } from "../document";
import type { MarkAt } from "../store/types";
import type { Seg } from "../presenting/guides";
import { inPlace } from "./selection";

type Pt = { x: number; y: number };

/** A mark's key in the selection: "charge:3", "stereo:3" (an atom's), "bond:7" (a bond's E or Z), "unit:9" (a repeat unit's brackets). */
export function markKey(of: MarkOf): string {
  if ("unit" in of) return `unit:${of.unit}`;
  return "bond" in of ? `bond:${of.bond}` : `${of.kind}:${of.atom}`;
}

/** The mark a key names (`markKey`), or null where it names none. */
export function markOfKey(key: string): MarkOf | null {
  const m = /^(charge|stereo|bond|unit):(-?\d+)$/.exec(key);
  if (!m) return null;
  const id = Number(m[2]);
  if (m[1] === "unit") return { unit: id };
  return m[1] === "bond" ? { bond: id } : { atom: id, kind: m[1] as "charge" | "stereo" };
}

/**
 * A mark as it is shown: its middle (`at`), how far its letters reach from it either way, the point it is measured from (`from`: its
 * atom, or its bond's middle), how large an em of the labels is - all on the page - and where the drawing itself would put it (`own`,
 * worked out only when asked: a hand's place laid out again without it).
 */
export type MarkShown = { of: MarkOf; at: Pt; halfW: number; halfH: number; from: Pt; em: number; own: () => Pt | null };

const shownBy = new WeakMap<object, Map<string, MarkShown>>();

/** The marks shown on the page of `owner` (the editor's store), by key. */
export function marksShown(owner: object): ReadonlyMap<string, MarkShown> {
  return shownBy.get(owner) ?? new Map();
}

/** A mark shown, or shown somewhere else (components/MarkHold2D, as it is drawn). */
export function showMark(owner: object, mark: MarkShown): void {
  let shown = shownBy.get(owner);
  if (!shown) shownBy.set(owner, (shown = new Map()));
  shown.set(markKey(mark.of), mark);
}

/** A mark no longer shown - unless another has been shown under its key since (`mark` is not the one there). */
export function hideMark(owner: object, mark: MarkShown): void {
  const shown = shownBy.get(owner);
  const key = markKey(mark.of);
  if (shown?.get(key) === mark) shown.delete(key);
}

/** The keys of the marks whose middles a box or a lasso holds. */
export function marksIn(marks: Iterable<MarkShown>, kind: "box" | "lasso", points: readonly Pt[]): string[] {
  return [...marks].filter((m) => inPlace(m.at, kind, points)).map((m) => markKey(m.of));
}

/** A mark's atoms: its atom's, or its bond's two; a unit's brackets, which stand on its bonds wherever they go, are measured from none. */
export function markAtoms(of: MarkOf, bonds: readonly { id: number; a: number; b: number }[]): number[] {
  if ("unit" in of) return [];
  if (!("bond" in of)) return [of.atom];
  const b = bonds.find((x) => x.id === of.bond);
  return b ? [b.a, b.b] : [];
}

/**
 * The marks selected that a move of the selection by (`dx`, `dy`) takes, where they stand after it, from what each is of - in ems of
 * the labels, as a hand puts them (`withMarksAt`): each whose atom does not move with it (a bond's E or Z: not both its atoms), put
 * where its middle was, moved by as much. `moving`: the atoms the move takes; `model`, the drawing as the move began, whose other
 * marks put by hand on the same atom are kept.
 */
export function marksMoved(
  selected: ReadonlySet<string>,
  shown: ReadonlyMap<string, MarkShown>,
  moving: ReadonlySet<number>,
  model: { atoms: readonly { id: number; chargeAt?: MarkAt; stereoAt?: MarkAt }[]; bonds: readonly { id: number; a: number; b: number }[] },
): ((dx: number, dy: number) => MarksAt) | null {
  const marks = [...selected].flatMap((key) => {
    const m = shown.get(key);
    if (!m) return [];
    const on = markAtoms(m.of, model.bonds);
    const going = on.filter((id) => moving.has(id)).length;
    // (its atom moving - a bond's two - it goes along with them as it is)
    if (!on.length || going === on.length) return [];
    return [{ m, share: going / on.length }];
  });
  if (!marks.length) return null;
  return (dx, dy) => {
    const atoms = new Map<number, { id: number; chargeAt?: MarkAt; stereoAt?: MarkAt }>();
    const bonds: MarksAt["bonds"] = [];
    for (const { m, share } of marks) {
      // (where it is measured from as the move leaves it: a bond's middle moves by half the move with one of its atoms)
      const at = { x: (m.at.x + dx - (m.from.x + share * dx)) / m.em, y: (m.at.y + dy - (m.from.y + share * dy)) / m.em };
      if ("unit" in m.of) continue;
      if ("bond" in m.of) {
        bonds.push({ id: m.of.bond, stereoAt: at });
        continue;
      }
      const id = m.of.atom;
      const a = atoms.get(id) ?? (() => {
        const was = model.atoms.find((x) => x.id === id);
        return { id, ...(was?.chargeAt ? { chargeAt: was.chargeAt } : {}), ...(was?.stereoAt ? { stereoAt: was.stereoAt } : {}) };
      })();
      atoms.set(id, { ...a, [m.of.kind === "charge" ? "chargeAt" : "stereoAt"]: at });
    }
    return { atoms: [...atoms.values()], bonds };
  };
}

/** Where a mark dragged by itself may snap (`markSnapped`): the drawing's own place for it, and the points it lines up with. */
export type MarkSnaps = {
  /** Where the drawing itself puts it, if anywhere. */
  own: Pt | null;
  /** Its atom (its bond's middle) and its neighbours' marks: it goes level with one, or plumb under or over one. */
  lines: readonly Pt[];
};

/** Where a mark dragged by itself goes (`markSnapped`): `at`, its middle; `own`, put back where the drawing puts it; the guides showing it. */
export type MarkSnap = { at: Pt; own: boolean; guides: Seg[]; x: boolean; y: boolean };

/**
 * A mark dragged by itself, its middle at `mid`, snapped (docs/EDITOR-2D.md, *Charges, R and S put by hand*): onto the drawing's own
 * place for it where it comes within `near` of it - put back there; else, each way apart, level with its atom or a neighbour's mark
 * (the same height) or plumb with one (the same across), the nearest within `near` - or, as it was held on that way at the step
 * before (`held`), within `hold`, so that it does not flicker at the edge. The guides: a line from what it lines up with to it.
 */
export function markSnapped(mid: Pt, snaps: MarkSnaps, near: number, hold = near, held: { x?: boolean; y?: boolean } = {}): MarkSnap {
  if (snaps.own && Math.hypot(mid.x - snaps.own.x, mid.y - snaps.own.y) <= near) return { at: { ...snaps.own }, own: true, guides: [], x: false, y: false };
  const best = (axis: "x" | "y") => {
    const reach = held[axis] ? hold : near;
    let to: Pt | null = null;
    for (const p of snaps.lines) {
      const d = Math.abs(p[axis] - mid[axis]);
      if (d <= reach && (!to || d < Math.abs(to[axis] - mid[axis]))) to = p;
    }
    return to;
  };
  const px = best("x");
  const py = best("y");
  const at = { x: px ? px.x : mid.x, y: py ? py.y : mid.y };
  const guides: Seg[] = [];
  if (px) guides.push({ x1: px.x, y1: px.y, x2: at.x, y2: at.y });
  if (py) guides.push({ x1: py.x, y1: py.y, x2: at.x, y2: at.y });
  return { at, own: false, guides, x: !!px, y: !!py };
}

/**
 * What a mark dragged by itself lines up with (`MarkSnaps.lines`): the point it is measured from - its atom, its bond's middle - and
 * the middles of the other marks shown of its atom and of the atoms bonded to it (a bond's: of its two atoms and theirs).
 */
export function markLines(of: MarkOf, from: Pt, shown: Iterable<MarkShown>, bonds: readonly { id: number; a: number; b: number }[]): Pt[] {
  const own = new Set(markAtoms(of, bonds));
  const near = new Set(own);
  for (const b of bonds) {
    if (own.has(b.a)) near.add(b.b);
    if (own.has(b.b)) near.add(b.a);
  }
  const key = markKey(of);
  const others = [...shown].filter((m) => markKey(m.of) !== key && markAtoms(m.of, bonds).some((id) => near.has(id))).map((m) => m.at);
  return [from, ...others];
}
