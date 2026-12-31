/**
 * What a structure's bonds alone say of its shape, for the bounds on its distances and the terms that hold it (./bounds, ./stereoHeld):
 * which atoms have their three bonds in one plane, and where the groups at the two ends of a bond, or of a run of cumulated double
 * bonds, lie in one plane or square to each other. All of it Meno's own perception: the rings, the rings held flat, the runs, the ends
 * a double bond holds flat.
 */
import { flatRingAtoms, pairKey } from "../perception/flatRings";
import { smallestRings, SMALL_RING } from "../perception/rings";
import { HELD_FLAT_BY_AN_ACYL, trigonalEnd } from "../perception/stereo/lonePairs";
import { runsOf } from "../perception/stereo/runs";
import type { SymmetryInput } from "../perception/symmetry";

/**
 * A structure to be given places: every hydrogen an atom of it (none counted in `hs`), and the configurations asked, riding on it as the core
 * holds them - a centre's (a neighbour of -1 is its lone pair), a double bond's, an axis's, an odd cumulene's. What has none is left to
 * come out either way.
 */
export type Structure3d = Pick<SymmetryInput, "atoms" | "bonds" | "axes" | "cumulated">;

/**
 * How the groups at the ends of a bond or a run stand to each other: in one plane (`flat`), a group of one end on the side of one of
 * the other or across from it, or in two planes square to each other (an allene's).
 */
export type Turn = {
  /** The atoms from one end to the other, the ends among them: two for a bond. */
  along: readonly number[];
  /** Each end's other neighbours: one or two. */
  groups: readonly [readonly number[], readonly number[]];
  flat: boolean;
  /** Of a flat one, a group of each end and whether they are on one side: as asked, or as a small ring has it. Null where it may be either. */
  side: { of: readonly [number, number]; cis: boolean } | null;
};

export type Shape = {
  around: readonly (readonly number[])[];
  /** The atoms whose three bonds lie in one plane. */
  flat: readonly number[];
  turns: readonly Turn[];
};

/** Whether the groups `x` of a turn's first end and `y` of its last are on one side; null where it may be either. */
export function sameSide({ side }: Turn, x: number, y: number): boolean | null {
  return side && (side.cis === (x === side.of[0])) === (y === side.of[1]);
}

/** A double bond's two refs, the one on `i` first, whichever way its bond is listed. */
export const byEnd = (around: Shape["around"], i: number, j: number, [p, q]: readonly [number, number]): readonly [number, number] => (p !== j && around[i].includes(p) ? [p, q] : [q, p]);

/** The least ring an acyl group's N is held flat in: in one of four, a penicillin's, it is a pyramid. */
const ACYL_RING = 5;

export function shapeOf({ atoms, bonds, cumulated = [] }: Structure3d): Shape {
  const n = atoms.length;
  const near: { to: number; order: number }[][] = atoms.map(() => []);
  for (const b of bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  const around = near.map((es) => es.map((e) => e.to));
  const orders = near.map((es) => es.reduce((s, e) => s + e.order, 0));
  const rings = smallestRings(n, bonds.map((b) => [b.a, b.b] as const));
  const inFlatRing = flatRingAtoms(atoms, bonds, rings);
  const smallAt = (x: number) => Math.min(Infinity, ...rings.filter((r) => r.includes(x)).map((r) => r.length));
  const trigonal = (x: number) => trigonalEnd(atoms[x].el, atoms[x].charge ?? 0, around[x].length, orders[x], 0);
  const acyl = (x: number) => atoms[x].el === "C" && around[x].length === 3 && near[x].some((e) => e.order === 2 && HELD_FLAT_BY_AN_ACYL.has(atoms[e.to].el));
  /** Whether `x`, bonded to the acyl carbon `c`, is held in its plane. */
  const heldBy = (x: number, c: number) => acyl(c) && (atoms[x].el === "N" || atoms[x].el === "O") && !(atoms[x].charge ?? 0) && orders[x] === around[x].length && smallAt(x) >= ACYL_RING;

  const flat = atoms.flatMap((a, x) => {
    if (around[x].length !== 3 || a.tetra) return [];
    const emptied = (a.el === "B" && !a.charge) || (a.el === "C" && a.charge === 1);
    return inFlatRing.has(x) || emptied || (near[x].some((e) => e.order === 2) && trigonal(x)) || around[x].some((c) => heldBy(x, c)) ? [x] : [];
  });

  const runs = runsOf({ atoms, bonds }, "linear");
  const turns: Turn[] = [];
  const add = (along: readonly number[], isFlat: boolean, side: Turn["side"]) => {
    const [i, j] = [along[0], along[along.length - 1]];
    const groups = [around[i].filter((x) => x !== along[1]), around[j].filter((x) => x !== along[along.length - 2])] as const;
    if (groups.every((g) => g.length === 1 || g.length === 2)) turns.push({ along, groups, flat: isFlat, side });
  };
  for (const run of runs.all) {
    const [i, j] = [run.atoms[0], run.atoms[run.atoms.length - 1]];
    if (!trigonal(i) || !trigonal(j)) continue;
    const given = cumulated.find((c) => c.atoms.includes(i) && c.atoms.includes(j));
    add(run.atoms, run.odd, given ? { of: given.atoms[0] === i ? given.refs : [given.refs[1], given.refs[0]], cis: given.cis } : null);
  }
  for (const b of bonds) {
    const { a: i, b: j } = b;
    const double = b.order === 2 && !runs.middle(i) && !runs.middle(j) && trigonal(i) && trigonal(j);
    const ring = rings.find((r) => r.length <= SMALL_RING && r.includes(i) && r.includes(j) && (double || r.every((x) => inFlatRing.has(x))));
    if (!double && !ring && !(b.order === 1 && ((flat.includes(i) || around[i].length === 2) && heldBy(i, j) || (flat.includes(j) || around[j].length === 2) && heldBy(j, i)))) continue;
    if (ring) {
      const beside = (x: number, other: number) => around[x].find((y) => y !== other && ring.includes(y) && ring.some((_, k) => pairKey(ring[k], ring[(k + 1) % ring.length]) === pairKey(x, y)))!;
      add([i, j], true, { of: [beside(i, j), beside(j, i)], cis: true });
      continue;
    }
    add([i, j], true, b.stereo ? { of: byEnd(around, i, j, b.stereo.refs), cis: b.stereo.cis } : null);
  }
  return { around, flat, turns };
}
