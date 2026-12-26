import { singleBondRadius } from "./elements";
import { metal } from "./perception/elements";

/**
 * Where a hydrogen stands beside its atom, from the atom's element, its
 * hybridisation and where its neighbours are (docs/WORKSPACE.md, *A
 * protein's hydrogens*): at the length of its bond (`lengthOf`) and at the
 * ideal angle - a tetrahedron's, or a flat atom's 120° - as near as the
 * neighbours, which are not moved, leave it. What only turns about its own
 * bond is staggered; which of the staggered places a hydroxyl's hydrogen
 * takes is the caller's (./chainHydrogens, ./hydrogensByShape).
 *
 * Pure: over points.
 */

export type Point = { x: number; y: number; z: number };

/** An atom's shape: its bonds to a tetrahedron's corners; flat, three of them in a plane; or two in a line. */
export type Shape = "tetrahedral" | "flat" | "linear";

/** The other elements' (`lengthOf`): as measured in the hydride of each - BH3, SiH4, PH3, GeH4, AsH3, H2Se, SbH3, H2Te, HF, HCl, HBr, HI. */
const HYDRIDES: Record<string, number> = { B: 1.19, Si: 1.48, P: 1.42, Ge: 1.52, As: 1.52, Se: 1.46, Sb: 1.71, Te: 1.65, F: 0.92, Cl: 1.27, Br: 1.41, I: 1.61 };

/**
 * How long a bond to hydrogen is, in ångströms, by the element and its
 * shape, and for a flat nitrogen by whether its group is charged (a
 * guanidinium, an imidazolium): between the nuclei, to 0.01 Å - not the
 * shorter lengths an X-ray structure is refined with, which stand for a
 * hydrogen's electrons. Where they come from, and how they were checked:
 * docs/WORKSPACE.md, *Where a hydrogen stands*. A hydride's on a metal is
 * the two elements' single-bond radii together (./elements), to within
 * 0.15 Å of those measured, the later first-row metals' the short ones: a start for an optimisation.
 */
export function lengthOf(el: string, shape: Shape, charged = false): number {
  if (el === "C") return shape === "linear" ? 1.06 : shape === "flat" ? 1.08 : 1.09;
  if (el === "N") return shape === "flat" && charged ? 1.02 : 1.01;
  if (el === "O") return 0.97;
  if (el === "S") return 1.34;
  if (HYDRIDES[el]) return HYDRIDES[el];
  const [its, h] = [metal.has(el) ? singleBondRadius(el) : null, singleBondRadius("H")];
  if (its != null && h != null) return its + h;
  throw new Error(`No length is known here for a bond from ${el} to hydrogen.`);
}

const RADIANS = Math.PI / 180;
/** A tetrahedron's angle, in degrees: a C-H's, an N-H's, and an O-H's to its atom's other bond. */
export const TETRAHEDRAL = 109.47;
/** A flat atom's angle. */
export const FLAT = 120;
/** A thiol's angle at its sulfur, in degrees: methanethiol's, whose bonds are near its p orbitals' right angle. */
export const THIOL = 96.5;

/**
 * A water molecule's shape: how long its bonds are, in ångströms, and the
 * angle between them, in degrees - as it is by itself, measured in the gas
 * (NIST Computational Chemistry Comparison and Benchmark Database,
 * experimental geometry of H2O; Hoy and Bunker, J. Mol. Spectrosc. 74, 1,
 * 1979). In a crystal's hydrogen bonds its bonds are a little longer.
 */
export const WATER = { length: 0.958, angle: 104.48 } as const;

/** The angle a hydrogen makes at its atom with the atom's one other bond, in degrees. */
export const angleOf = (el: string, shape: Shape) => (shape === "linear" ? 180 : el === "S" ? THIOL : shape === "flat" && el !== "O" ? FLAT : TETRAHEDRAL);

export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const times = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const size = (a: Point) => Math.hypot(a.x, a.y, a.z);
export const unit = (a: Point): Point => times(a, 1 / (size(a) || 1));

/** A direction at right angles to `a`: any one, where nothing says which. */
export function across(a: Point): Point {
  const other = Math.abs(a.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  return unit(cross(a, other));
}

/** How far, at most, the plane through the points one step from an atom towards its three neighbours passes by the atom for it to lie in their plane: a tetrahedron's is a third of a step off. */
const IN_PLANE = 1 / 30;

/**
 * The hydrogen of an atom with two neighbours or three, in the room they
 * leave. Of two, opposite them, in their plane. Of three, at one angle to
 * all of them, on the side of the atom they leave free: along the normal of
 * the plane through the points one step from the atom towards each. Where
 * an entry has the three nearly in a plane with the atom, that is at right
 * angles to it - opposite their sum is then in the plane, on top of one of
 * them - and the side is the one the atom stands out to: the hand its
 * neighbours have it is the hand it keeps. Only where it stands out by less
 * than a tenth of what a tetrahedron's does (`IN_PLANE`), which coordinates
 * do not tell from nothing, is it the side of its known hand, where it has
 * one: `hand` 1, its three neighbours in the order given anticlockwise seen
 * from it, -1 clockwise.
 */
export function opposite(at: Point, near: readonly Point[], length: number, hand?: 1 | -1): Point {
  const ways = near.map((p) => unit(sub(p, at)));
  const sum = ways.reduce(add, { x: 0, y: 0, z: 0 });
  // (two in a line leave no side free: at right angles to them)
  let out = size(sum) > 1e-3 ? times(unit(sum), -1) : across(ways[0]);
  if (ways.length > 2) {
    const [a, b, c] = ways;
    const normal = add(cross(a, b), add(cross(b, c), cross(c, a)));
    // (nought only where two of the three lie one over another)
    if (size(normal) > 1e-3) {
      const beyond = dot(unit(normal), a);
      const side = hand && Math.abs(beyond) < IN_PLANE ? hand : beyond > 0 ? 1 : -1;
      out = times(unit(normal), -side);
    }
  }
  return add(at, times(out, length));
}

/**
 * The two hydrogens of a tetrahedral atom with two neighbours, a
 * tetrahedron's angle between them, in the plane across its neighbours':
 * the first of them the one that, looking from the first neighbour to the
 * atom, comes next clockwise after the second neighbour - as the
 * hydrogens of a side chain's CH2 are numbered, HB2 and HB3 (IUPAC-IUB
 * Commission on Biochemical Nomenclature, "Abbreviations and symbols for
 * the description of the conformation of polypeptide chains", Biochemistry
 * 9, 3471, 1970).
 */
export function pairOn(at: Point, near: readonly [Point, Point], length: number): [Point, Point] {
  const [a, b] = near.map((p) => unit(sub(p, at)));
  const sum = add(a, b);
  const out = size(sum) > 1e-3 ? times(unit(sum), -1) : across(a);
  const up = size(cross(a, b)) > 1e-3 ? unit(cross(a, b)) : unit(cross(out, a));
  const half = (TETRAHEDRAL / 2) * RADIANS;
  const place = (side: number) => add(at, add(times(out, length * Math.cos(half)), times(up, side * length * Math.sin(half))));
  // (a, b and the first turn clockwise as seen from a: their triple product is less than nought)
  return [place(-1), place(1)];
}

/**
 * A hydrogen on an atom with one neighbour (`next`), by the torsion it
 * makes about their bond with an atom beyond (`ref`), in degrees, and its
 * angle at its atom.
 */
export function turned(at: Point, next: Point, ref: Point | null, angle: number, torsion: number, length: number): Point {
  const back = unit(sub(next, at));
  const beyond = ref ? sub(ref, next) : { x: 0, y: 0, z: 0 };
  const flat = sub(beyond, times(back, dot(beyond, back)));
  const u = size(flat) > 1e-3 ? unit(flat) : across(back);
  // (v so that a torsion turns clockwise looking along the bond, from its atom beyond to the hydrogen: IUPAC's sign)
  const v = cross(back, u);
  const [t, w] = [torsion * RADIANS, angle * RADIANS];
  const side = add(times(u, Math.cos(t)), times(v, -Math.sin(t)));
  return add(at, add(times(back, length * Math.cos(w)), times(side, length * Math.sin(w))));
}

/** The two hydrogens of a water whose oxygen is at `at`: either side of the direction `middle`, in the plane it makes with `beside`. */
export function waterAbout(at: Point, middle: Point, beside: Point): [Point, Point] {
  const out = unit(middle);
  const flat = sub(beside, times(out, dot(beside, out)));
  const side = size(flat) > 1e-3 * (size(beside) || 1) ? unit(flat) : across(out);
  const half = (WATER.angle / 2) * RADIANS;
  const place = (s: number) => add(at, add(times(out, WATER.length * Math.cos(half)), times(side, s * WATER.length * Math.sin(half))));
  return [place(1), place(-1)];
}

/** The two hydrogens of a water whose oxygen is at `at`: the first in the direction `first`, the second turned `turn` degrees about it - from the side of `beside`. */
export function waterAlong(at: Point, first: Point, beside: Point, turn: number): [Point, Point] {
  const h = add(at, times(unit(first), WATER.length));
  return [h, turned(at, h, add(h, beside), WATER.angle, turn, WATER.length)];
}

/** The torsion a - b - c - d, in degrees, between -180 and 180: IUPAC's sign, plus where d is clockwise of a, looking from b to c. */
export function torsionOf(a: Point, b: Point, c: Point, d: Point): number {
  const [p, q, r] = [sub(b, a), sub(c, b), sub(d, c)];
  const [n, m] = [cross(p, q), cross(q, r)];
  return Math.atan2(size(q) * dot(p, m), dot(n, m)) / RADIANS;
}

/**
 * The torsion the first of a staggered atom's hydrogens makes with the
 * first of the atoms beyond (`beyond`) its one neighbour, in degrees: the
 * three of them stand 120° apart, midway between the atoms beyond as nearly
 * as those, not quite a third of a turn apart themselves, let them. Of a
 * flat neighbour the caller gives the atom on its single bond alone: a
 * hydrogen then lies in the plane, over the double bond, as in propene.
 */
export function staggered(at: Point, next: Point, beyond: readonly Point[]): number {
  if (!beyond.length) return 180;
  // (each atom beyond asks for hydrogens 60° either side of it, and so for one turn of the three, modulo 120°: their mean)
  let [c, s] = [0, 0];
  for (const p of beyond) {
    const t = beyond[0] === p ? 0 : torsionOf(p, next, at, turned(at, next, beyond[0], TETRAHEDRAL, 0, 1));
    // (the first hydrogen's torsion to `beyond[0]` that is half a turn from p)
    const wants = 180 - t;
    c += Math.cos(3 * wants * RADIANS);
    s += Math.sin(3 * wants * RADIANS);
  }
  const mean = Math.hypot(c, s) > 1e-6 ? Math.atan2(s, c) / RADIANS / 3 : 180;
  // (of the three it stands for, the one nearest half a turn from the first: anti to it)
  return [mean - 240, mean - 120, mean, mean + 120, mean + 240].reduce((best, t) => (off(t, 180) < off(best, 180) - 1e-9 ? t : best));
}

/** How far apart two torsions are, in degrees: half a turn at most. */
export function off(a: number, b: number): number {
  const d = (((a - b) % 360) + 360) % 360;
  return Math.min(d, 360 - d);
}
