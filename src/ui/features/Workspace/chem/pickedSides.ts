/**
 * The side a chemist picked for a double bond's second line (docs/LAYOUT-2D.md,
 * *A double bond's second line*), kept beside the same groups as the bond's
 * atoms are laid anew: "left" and "right" are the bond's own sides, from its
 * first atom to its second, so where its neighbours come to lie on its other
 * side, the side beside them is the other of the two. Pure: no store.
 */
import type { Atom, Bond, Model } from "../store/types";

type Pt = { x: number; y: number };
type Line = Pick<Bond, "id" | "a" | "b" | "order" | "doubleMode">;

/** Which side of the line from `p` to `q` an atom at `r` is on: + to the left, - to the right, 0 on it. */
function sideOf(p: Pt, q: Pt, r: Pt): number {
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const s = dx * (r.y - p.y) - dy * (r.x - p.x);
  return Math.abs(s) <= 1e-6 * (dx * dx + dy * dy) ? 0 : Math.sign(s);
}

/**
 * The double bonds with a side picked, both ends among the atoms moved (`to`), and how many of each one's neighbours lie on the side of
 * it they were on (`kept`), and how many on its other side now (`other`) - those on its line, before or after, not counted.
 */
function pickedSides(was: ReadonlyMap<number, Pt>, now: ReadonlyMap<number, Pt>, bonds: readonly Line[], to: ReadonlyMap<number, unknown>): { bond: Line; kept: number; other: number }[] {
  return bonds.flatMap((b) => {
    if (b.order !== 2 || (b.doubleMode !== "left" && b.doubleMode !== "right") || !to.has(b.a) || !to.has(b.b)) return [];
    let kept = 0;
    let other = 0;
    for (const o of bonds) {
      if (o === b || o.a === o.b) continue;
      const far = o.a === b.a || o.a === b.b ? o.b : o.b === b.a || o.b === b.b ? o.a : null;
      if (far == null || far === b.a || far === b.b) continue;
      const [p0, q0, r0, p1, q1, r1] = [was.get(b.a), was.get(b.b), was.get(far), now.get(b.a), now.get(b.b), now.get(far)];
      if (!p0 || !q0 || !r0 || !p1 || !q1 || !r1) continue;
      const [s0, s1] = [sideOf(p0, q0, r0), sideOf(p1, q1, r1)];
      if (!s0 || !s1) continue;
      if (s0 === s1) kept++;
      else other++;
    }
    return [{ bond: b, kept, other }];
  });
}

/**
 * The double bonds whose second line is on a side the chemist picked and whose neighbours, laid out anew (`to`: the atoms moved), lie
 * the other way round about the bond - more of them now on the other side of it than on the side they were - by id: that side, kept as
 * it was beside its neighbours, is the bond's other side now.
 */
export function pickedSidesTurned(before: Pick<Model, "atoms">, atoms: readonly Atom[], bonds: readonly Bond[], to: ReadonlyMap<number, unknown>): Set<number> {
  if (!bonds.some((b) => b.doubleMode === "left" || b.doubleMode === "right")) return new Set();
  const [was, now] = [before.atoms, atoms].map((xs) => new Map(xs.map((a) => [a.id, a])));
  return new Set(pickedSides(was, now, bonds, to).filter((x) => x.other > x.kept).map((x) => x.bond.id));
}

/**
 * The sides picked as they are once the atoms `to` are turned over to the places it gives - mirrored, so that a bond's left is its right:
 * each double bond turned with both its atoms has its other side, beside the same groups, and one with no group beside it (ethylene) its
 * line where the mirror puts it. Only where more of its groups come to lie on the side of it they were on - they stayed on the page,
 * turned about - is its side as it was.
 */
export function pickedSidesTurnedOver(model: Model, to: ReadonlyMap<number, Pt>): { id: number; doubleMode: "left" | "right" }[] {
  if (!model.bonds.some((b) => b.doubleMode === "left" || b.doubleMode === "right")) return [];
  const was = new Map(model.atoms.map((a) => [a.id, a]));
  const now = new Map(model.atoms.map((a) => [a.id, to.get(a.id) ?? a]));
  return pickedSides(was, now, model.bonds, to)
    .filter((x) => x.other >= x.kept)
    .map((x) => ({ id: x.bond.id, doubleMode: x.bond.doubleMode === "left" ? "right" : "left" }));
}
