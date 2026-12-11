/**
 * A ring drawn by its size, typed as a number in Quick Add's field
 * (docs/EDITOR-2D.md, *A ring by its size*): a regular polygon of carbons,
 * every side a bond long - on its own where nothing is aimed at, fused on a
 * bond, or joined to an atom by a bond of its own. A ring's size has no
 * abbreviation, so the number is what is typed; it is no template, nor a key.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bondLengthFrom } from "./magnified";
import { ringGraph, roomOutsideRings } from "./ringsByHand";
import { canTakeBond, valenceOrder, type Radical } from "../../../../lib/chem/perception/hydrogens";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { readAs } from "../chem/drawing";

type Pt = { x: number; y: number };
type Drawing = {
  atoms: readonly { id: number; x: number; y: number; magnified?: number; el?: string; abbrev?: unknown; charge?: number; radical?: Radical }[];
  bonds: readonly { id: number; a: number; b: number; order?: number; dative?: boolean; coordination?: boolean; hydrogen?: boolean }[];
};

/** The smallest ring a number typed draws, and the largest. */
export const RING_LEAST = 3;
export const RING_MOST = 20;

/**
 * The ring's size a text typed in Quick Add's field says: a whole number
 * alone, from `RING_LEAST` to `RING_MOST` - in digits of either width, as
 * an input method may type them - or null, for any other text (a SMILES
 * that begins with a digit, a name, a number out of range), which the field
 * reads as before.
 */
export function ringSizeTyped(text: string): number | null {
  const t = text.normalize("NFKC").trim();
  if (!/^[0-9]+$/.test(t)) return null;
  const n = Number(t);
  return n >= RING_LEAST && n <= RING_MOST ? n : null;
}

/**
 * Where a ring on its own has its first corner, as Clean-up sets a ring
 * square on the lattice (lib/layout/ringSystem `squareStart`): straight up
 * - an odd ring with a side flat at the bottom, a six with two sides
 * upright - and, for a four and an eight, a half step on, a side flat at
 * the top and at the bottom.
 */
export function firstCorner(n: number): number {
  return n === 4 || n === 8 ? Math.PI / 2 + Math.PI / n : Math.PI / 2;
}

/** How far a regular ring of `n`, its sides `side` long, has its corners from its middle. */
export function ringRadius(n: number, side: number): number {
  return side / (2 * Math.sin(Math.PI / n));
}

/** A regular ring of `n` on its own, its middle at `at`, its sides `side` long and turned as Clean-up turns it (`firstCorner`): its corners in order round it. */
export function ringAtPoint(n: number, at: Pt, side: number = NOMINAL_BOND_LENGTH): Pt[] {
  const r = ringRadius(n, side);
  const t0 = firstCorner(n);
  return Array.from({ length: n }, (_, i) => {
    const t = t0 - (i * 2 * Math.PI) / n;
    return { x: at.x + r * Math.cos(t), y: at.y + r * Math.sin(t) };
  });
}

/** An end of a bond a ring adds: an atom drawn already, by its id, or one of the ring's new atoms, by its place among them. */
export type RingEnd = { id: number } | { new: number };

/** What a ring adds to the drawing it is joined to: its new atoms, where each goes; its new bonds; and the lines the preview draws - each side of the ring and the bond joining it. */
export type RingJoined = {
  atoms: Pt[];
  bonds: { a: RingEnd; b: RingEnd }[];
  lines: [Pt, Pt][];
};

/**
 * Why a ring is not joined to `drawing` as `made` would join it, or null where it may be: an atom drawn
 * already that a new bond of the ring goes to has no room for it - a carbon of four bonds, an O of two: an
 * element whose usual valence its bonds fill, with no H left for each new bond to take the place of
 * (lib/chem/perception/hydrogens `canTakeBond`), or a label that is no element's symbol (an
 * abbreviation, an R) with a bond already. An element whose bonds are not counted so - a metal - takes
 * any. Said in the field, as a SMILES it cannot read is.
 */
export function ringRefused(drawing: Drawing, made: RingJoined): string | null {
  const added = new Map<number, number>();
  for (const b of made.bonds) for (const end of [b.a, b.b]) if ("id" in end) added.set(end.id, (added.get(end.id) ?? 0) + 1);
  for (const [id, more] of added) {
    const x = drawing.atoms.find((a) => a.id === id);
    if (!x?.el) continue;
    // (the atom as a reader of elements takes it: a group held under an element's symbol - a typed Pr, propyl - is that group)
    const atom = x as { el: string; abbrev?: unknown };
    const mine = drawing.bonds.filter((b) => b.a === id || b.b === id);
    if (!isElementSymbol(readAs(atom))) {
      if (mine.length) return `${x.el} has no room for another bond`;
      continue;
    }
    const sum = mine.reduce((t, b) => t + valenceOrder({ order: b.order ?? 1, dative: b.dative, coordination: b.coordination, hydrogen: b.hydrogen }, x.el), 0);
    // (each new bond but the last taken as had: the last must still find room)
    if (!canTakeBond(readAs(atom), sum + more - 1, x.charge ?? 0, x.radical)) return `${x.el} has no room for another bond`;
  }
  return null;
}

/** How near a drawn atom a corner of the ring is taken as that atom - a ring closing on what is drawn - in bond lengths, as a bond led near an atom closes on it. */
const SAME_ATOM = 0.3;

/**
 * A ring whose corners are `corners`, in order round it, joined to
 * `drawing`: the corners at `fixed` are those atoms; any other corner that
 * comes within `SAME_ATOM` of a drawn atom is that atom, so no atom is ever
 * put on another; the rest are new carbons. A bond the drawing has already
 * is not drawn again. `extra`: one bond more (an atom's to the ring).
 */
function joined(drawing: Drawing, corners: Pt[], fixed: ReadonlyMap<number, number>, side: number, extra?: { atom: number; corner: number }): RingJoined {
  const used = new Set(fixed.values());
  const atoms: Pt[] = [];
  const ends: RingEnd[] = corners.map((p, i) => {
    const own = fixed.get(i);
    if (own != null) return { id: own };
    let near: { id: number; d: number } | null = null;
    for (const a of drawing.atoms) {
      if (used.has(a.id)) continue;
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d <= SAME_ATOM * side && (!near || d < near.d)) near = { id: a.id, d };
    }
    if (near) {
      used.add(near.id);
      return { id: near.id };
    }
    atoms.push(p);
    return { new: atoms.length - 1 };
  });
  const bonded = (a: RingEnd, b: RingEnd) => "id" in a && "id" in b && (a.id === b.id || drawing.bonds.some((x) => (x.a === a.id && x.b === b.id) || (x.a === b.id && x.b === a.id)));
  const bonds: RingJoined["bonds"] = [];
  const lines: RingJoined["lines"] = [];
  if (extra) {
    const from = drawing.atoms.find((a) => a.id === extra.atom)!;
    const to = ends[extra.corner];
    if (!bonded({ id: extra.atom }, to)) bonds.push({ a: { id: extra.atom }, b: to });
    lines.push([{ x: from.x, y: from.y }, corners[extra.corner]]);
  }
  corners.forEach((p, i) => {
    const j = (i + 1) % corners.length;
    if (!bonded(ends[i], ends[j])) bonds.push({ a: ends[i], b: ends[j] });
    lines.push([p, corners[j]]);
  });
  return { atoms, bonds, lines };
}

/**
 * How much room a ring with these corners (and middle) has: how near it
 * comes to anything drawn, but the atoms it is joined at (`own`) - the
 * least distance from a corner or its middle to a drawn atom.
 */
function roomOf(drawing: Drawing, corners: readonly Pt[], middle: Pt, own: ReadonlySet<number>): number {
  let least = Infinity;
  for (const a of drawing.atoms) {
    if (own.has(a.id)) continue;
    for (const p of [...corners, middle]) least = Math.min(least, Math.hypot(a.x - p.x, a.y - p.y));
  }
  return least;
}

/**
 * How much the bonds at a bond's ends crowd one side of it (`normal`, that
 * side's): the sum, over every other bond out of either end, of how far it
 * leans that way (its unit vector along `normal`, where positive).
 */
function crowding(drawing: Drawing, ends: readonly { id: number; x: number; y: number }[], normal: Pt): number {
  const at = new Map(drawing.atoms.map((a) => [a.id, a]));
  const ids = new Set(ends.map((e) => e.id));
  let sum = 0;
  for (const e of ends)
    for (const b of drawing.bonds) {
      const other = b.a === e.id ? b.b : b.b === e.id ? b.a : null;
      const w = other != null && !ids.has(other) ? at.get(other) : undefined;
      if (!w) continue;
      const d = Math.hypot(w.x - e.x, w.y - e.y);
      if (d > 1e-9) sum += Math.max(0, ((w.x - e.x) * normal.x + (w.y - e.y) * normal.y) / d);
    }
  return sum;
}

/** How little two sides' crowding may differ by and still be taken as alike (`crowding`, in unit vectors' lengths). */
const ALIKE = 0.1;

/**
 * A regular ring of `n` fused on bond `bondId`: the bond kept, as it is, as
 * one of its sides, every side as long as it, on the side of it with more
 * room - the side the other bonds at its ends crowd less (`crowding`): on a
 * ring's bond, outside the ring, and in a bay, on round the rings there.
 * Where they crowd both sides alike (a bond of a zigzag chain, a bond alone),
 * the side whose corners and middle come least near what is drawn (`roomOf`);
 * where that is alike too, the side the pointer is on (`pointer`), else the
 * upper one. A corner that comes onto a drawn atom is that atom (`joined`).
 * Null where there is no such bond.
 */
export function ringOnBond(drawing: Drawing, bondId: number, n: number, pointer?: Pt | null): RingJoined | null {
  const bond = drawing.bonds.find((b) => b.id === bondId);
  const a = bond && drawing.atoms.find((x) => x.id === bond.a);
  const b = bond && drawing.atoms.find((x) => x.id === bond.b);
  if (!bond || !a || !b) return null;
  const side = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(side > 1e-9)) return null;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const normal = { x: -(b.y - a.y) / side, y: (b.x - a.x) / side };
  const apothem = side / (2 * Math.tan(Math.PI / n));
  const r = ringRadius(n, side);
  const own = new Set([a.id, b.id]);
  const each = [1, -1].map((s) => {
    const c = { x: mid.x + s * apothem * normal.x, y: mid.y + s * apothem * normal.y };
    const ta = Math.atan2(a.y - c.y, a.x - c.x);
    const tb = Math.atan2(b.y - c.y, b.x - c.x);
    // (on round from b, away from a: a full step each, the way from a to b)
    let step = tb - ta;
    step = Math.atan2(Math.sin(step), Math.cos(step));
    const corners: Pt[] = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
    for (let k = 1; k <= n - 2; k++) corners.push({ x: c.x + r * Math.cos(tb + k * step), y: c.y + r * Math.sin(tb + k * step) });
    return { s, c, corners, crowded: crowding(drawing, [a, b], { x: s * normal.x, y: s * normal.y }), room: roomOf(drawing, corners, c, own) };
  });
  const [up, down] = each;
  const pointerSide = pointer ? (pointer.x - mid.x) * normal.x + (pointer.y - mid.y) * normal.y : 0;
  const chosen =
    Math.abs(up.crowded - down.crowded) > ALIKE
      ? up.crowded < down.crowded
        ? up
        : down
      : up.room !== down.room && Math.abs(up.room - down.room) > 1e-6 * side
        ? up.room > down.room
          ? up
          : down
        : Math.abs(pointerSide) > 1e-9
          ? pointerSide > 0
            ? up
            : down
          : normal.y > 1e-9 || (Math.abs(normal.y) <= 1e-9 && normal.x > 0)
            ? up
            : down;
  return joined(drawing, chosen.corners, new Map([[0, a.id], [1, b.id]]), side);
}

/**
 * A regular ring of `n` joined to atom `atomId` by a new bond, a bond long,
 * where a bond out of the atom goes where there is room: out of an atom of
 * a ring, into the widest room its rings leave, on its bisector, as Clean-up
 * places a ring atom's group (./ringsByHand `roomOutsideRings`); else along
 * the middle of the widest room its bonds leave round it - straight on from
 * a lone bond; from an atom with none, up and to the right at 30 degrees, as
 * a bond from empty space is drawn. Where two rooms are as wide, the one
 * whose middle points higher. The ring hangs from the new bond's end, its
 * middle straight on along the bond. Null where there is no such atom.
 */
export function ringOnAtom(drawing: Drawing, atomId: number, n: number): RingJoined | null {
  const x = drawing.atoms.find((a) => a.id === atomId);
  if (!x) return null;
  const at = new Map(drawing.atoms.map((a) => [a.id, a]));
  const around = drawing.bonds
    .flatMap((b) => (b.a === atomId ? [at.get(b.b)] : b.b === atomId ? [at.get(b.a)] : []))
    .filter((p): p is NonNullable<typeof p> => !!p && Math.hypot(p.x - x.x, p.y - x.y) > 1e-9)
    .map((p) => Math.atan2(p.y - x.y, p.x - x.x))
    .sort((p, q) => p - q);
  let way = Math.PI / 6;
  const outside = roomOutsideRings(ringGraph(drawing.atoms, drawing.bonds), atomId);
  if (outside != null) way = outside;
  else if (around.length) {
    let best = { gap: -1, mid: way };
    for (let i = 0; i < around.length; i++) {
      const t = around[i];
      const gap = i + 1 < around.length ? around[i + 1] - t : around[0] + 2 * Math.PI - t;
      const mid = t + gap / 2;
      if (gap > best.gap + 1e-9 || (Math.abs(gap - best.gap) <= 1e-9 && Math.sin(mid) > Math.sin(best.mid) + 1e-9)) best = { gap, mid };
    }
    way = best.mid;
  }
  const side = bondLengthFrom(drawing.atoms, atomId);
  const r = ringRadius(n, side);
  const u = { x: Math.cos(way), y: Math.sin(way) };
  const first = { x: x.x + side * u.x, y: x.y + side * u.y };
  const c = { x: first.x + r * u.x, y: first.y + r * u.y };
  const corners = Array.from({ length: n }, (_, k) => {
    const t = way + Math.PI + (k * 2 * Math.PI) / n;
    return { x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) };
  });
  corners[0] = first;
  return joined(drawing, corners, new Map(), side, { atom: atomId, corner: 0 });
}

/**
 * What a ring typed in Quick Add's field is put on, read as the field opens:
 * the one bond selected alone - the maintainer's rule: a bond selected, Space
 * twice, the number, Enter, and the ring is fused on that bond - or the one
 * atom selected alone; else the bond or atom under the pointer; else the
 * point on the page the pointer is at (`pointer`) - none, where it is not
 * over the page, and the ring goes where Quick Add puts what it draws.
 */
export type RingAim = { atom: number } | { bond: number; pointer?: Pt } | { at: Pt };

export function ringAimOf(
  st: { hovered: { atomId: number | null; bondId: number | null }; sel: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> }; model: Drawing },
  pointer: Pt | null,
): RingAim | undefined {
  const { atoms, bonds } = st.sel;
  if (bonds.size === 1) {
    const b = st.model.bonds.find((x) => bonds.has(x.id));
    if (b && [...atoms].every((id) => id === b.a || id === b.b)) return { bond: b.id };
  }
  if (atoms.size === 1 && bonds.size === 0) {
    const [id] = atoms;
    if (st.model.atoms.some((a) => a.id === id)) return { atom: id };
  }
  const { atomId, bondId } = st.hovered;
  if (atomId != null && st.model.atoms.some((a) => a.id === atomId)) return { atom: atomId };
  if (bondId != null && st.model.bonds.some((b) => b.id === bondId)) return pointer ? { bond: bondId, pointer } : { bond: bondId };
  return pointer ? { at: pointer } : undefined;
}
