/**
 * The configurations asked of a structure, as volumes that hold its places to them while they are made (./errorFunction `Volume`), and as
 * they are read back from the places made: by the core's own readers (../perception/stereo/from3d), the ones a molecule in 3D is
 * labelled and drawn by - so that a molecule given back is what was asked by Meno's own reading of it, or is not given at all. The
 * signed volume as what holds a centre's sense: G. M. Crippen, T. F. Havel, Distance Geometry and Molecular Conformation, Research
 * Studies Press, 1988.
 *
 * **The sizes, worked out here.** Three bonds of lengths r, s, t at angles A, B, C span r s t times the root of
 * 1 + 2 cosA cosB cosC - cos^2 A - cos^2 B - cos^2 C (Gram's determinant of the three directions). Seen from a fourth neighbour, three others span the sum of what
 * every three of the four span seen from the centre between them, each taken the way round that a tetrahedron's four have one sign. Of p-a-b-q, the vectors
 * from a to p, b and q span minus the triple product of the three bonds in a row, r L s sinA sinD sin w: the torsion's sense, turned.
 */
import { MOST_ANGLE_SUM } from "../lonePairsIn3d";
import { metal } from "../perception/elements";
import { clearTurnAt, plainSenseAt, type Place } from "../perception/stereo/from3d";
import { parity } from "../perception/stereo/geometry";
import type { Reference } from "./bounds";
import type { Volume } from "./errorFunction";
import { sameSide, type Shape, type Structure3d } from "./shape";
import * as ownMath from "../../ownMath";

/** The share of its reference volume a centre's must be, and the least sine of an axis's turn: well clear of where the readers see neither sense. */
const [CENTRE_LEAST, AXIS_LEAST] = [0.6, 0.75];
/** The cosine of an angle not known: a tetrahedron's. */
const TETRAHEDRAL = -1 / 3;

/** What of the stereo asked the places read otherwise. */
export type Misread = "centre" | "double bond" | "axis" | "cumulated run";

/** A centre as asked: its neighbours - three, and its lone pair, or four - and the sign of the volume the first three span from it. */
type Centre = { at: number; of: readonly number[]; sense: 1 | -1 };

/** The centres asked of `structure`, their lone pairs left out: turned with the order, so that the pair stands last. */
function centresOf({ atoms }: Structure3d): Centre[] {
  return atoms.flatMap(({ tetra }, at) => {
    if (!tetra) return [];
    const of = tetra.neighbours.filter((x) => x >= 0);
    const order = tetra.neighbours.map((x, k) => (x < 0 ? tetra.neighbours.length : k));
    return [{ at, of, sense: (tetra.volume * parity(order)) as 1 | -1 }];
  });
}

/** The volumes that hold `structure` to what is asked of it, and its flat atoms and flat bonds flat. */
export function volumesOf(structure: Structure3d, shape: Shape, ref: Reference): Volume[] {
  const cosine = (a: number, b: number, c: number) => {
    const angle = ref.angle(a, b, c);
    return angle == null ? TETRAHEDRAL : ownMath.cos(angle);
  };
  const spanned = (c: number, x: number, y: number, z: number) => {
    const [p, q, r] = [cosine(x, c, y), cosine(y, c, z), cosine(x, c, z)];
    return ref.length(c, x) * ref.length(c, y) * ref.length(c, z) * Math.sqrt(Math.max(0, 1 + 2 * p * q * r - p * p - q * q - r * r));
  };
  const held = (from: number, three: readonly [number, number, number], sense: 1 | -1, least: number): Volume => ({
    from, three, per: ownMath.pow(least, 2 / 3), ...(sense > 0 ? { least, most: Infinity } : { least: -Infinity, most: -least }),
  });
  const out: Volume[] = [];
  for (const { at, of: [p, q, r, s], sense } of centresOf(structure)) {
    const whole = spanned(at, p, q, r) + (s == null ? 0 : spanned(at, p, q, s) + spanned(at, p, r, s) + spanned(at, q, r, s));
    out.push(held(s ?? at, [p, q, r], sense, CENTRE_LEAST * whole));
  }
  for (const c of shape.flat) {
    const [p, q, r] = shape.around[c];
    const side = (x: number, y: number) => {
      const [l, m] = [ref.length(c, x), ref.length(c, y)];
      return l * l + m * m - 2 * l * m * cosine(x, c, y);
    };
    // (twice the area of the triangle its three neighbours make: the volume over it is how far the atom stands off their plane)
    out.push({ from: c, three: [p, q, r], least: 0, most: 0, per: (Math.sqrt(3) / 6) * (side(p, q) + side(q, r) + side(p, r)) });
  }
  const long = (along: readonly number[]) => along.slice(1).reduce((sum, a, k) => sum + ref.length(along[k], a), 0);
  const off = (x: number, end: number, next: number) => {
    const c = cosine(x, end, next);
    return ref.length(x, end) * Math.sqrt(Math.max(0, 1 - c * c));
  };
  for (const { along, groups: [[p], [q]], flat } of shape.turns)
    if (flat) out.push({ from: along[0], three: [p, along[along.length - 1], q], least: 0, most: 0, per: Math.max(0.5, off(p, along[0], along[1]) * long(along)) });
  for (const { atoms: [a, b], refs: [p, q], sense } of structure.axes ?? []) {
    const run = shape.turns.find((t) => t.along.includes(a) && t.along.includes(b) && (t.along[0] === a || t.along[0] === b) && (t.along[t.along.length - 1] === a || t.along[t.along.length - 1] === b));
    const along = run ? (run.along[0] === a ? run.along : [...run.along].reverse()) : [a, b];
    const least = AXIS_LEAST * off(p, a, along[1]) * long(along) * off(q, b, along[along.length - 2]);
    out.push(held(a, [p, b, q], sense > 0 ? -1 : 1, least));
  }
  return out;
}

/** The angle at `o` between two places, in degrees. */
function degrees(o: Place, p: Place, q: Place): number {
  const [u, v] = [p, q].map((x) => [x[0] - o[0], x[1] - o[1], x[2] - o[2]]);
  const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (ownMath.hypotOf(u) * ownMath.hypotOf(v) || 1);
  return (ownMath.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/**
 * Reads back what is asked of `structure` from places: what they read otherwise, or do not show clearly, the first met; null where every
 * centre, double bond, axis and run is as asked. A pyramid with a lone pair is read up to the angles the page reads one by
 * (../lonePairsIn3d `MOST_ANGLE_SUM`).
 */
export function readerOf(structure: Structure3d, { turns }: Shape): (xyz: Float64Array) => Misread | null {
  const { atoms, axes = [], cumulated = [] } = structure;
  const centres = centresOf(structure).map((c) => ({ ...c, over: c.of.flatMap((x, k) => (atoms[x].el === "H" || metal.has(atoms[x].el) ? [k] : [])) }));
  // (a double bond asked: a bond of the structure with a side given it)
  const doubles = structure.bonds.flatMap(({ a, b, stereo }) => {
    const t = stereo && turns.find(({ along: [i, j, more] }) => more == null && ((i === a && j === b) || (i === b && j === a)));
    return t ? [{ a, b, of: t.along[0] === a ? [t.groups[0][0], t.groups[1][0]] : [t.groups[1][0], t.groups[0][0]], cis: askedSide(t.along[0], t, stereo) }] : [];
  });
  return (xyz) => {
    const place = (i: number): Place => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
    for (const { at, of, sense, over } of centres) {
      const [o, to] = [place(at), of.map(place)];
      if (plainSenseAt(o, to, over) !== sense) return "centre";
      if (to.length === 3 && degrees(o, to[0], to[1]) + degrees(o, to[1], to[2]) + degrees(o, to[0], to[2]) > MOST_ANGLE_SUM) return "centre";
    }
    for (const { a, b, of: [p, q], cis } of doubles) if (clearTurnAt(place(a), place(b), place(p), place(q)).cis !== cis) return "double bond";
    for (const { atoms: [a, b], refs: [p, q], sense } of axes) if (clearTurnAt(place(a), place(b), place(p), place(q)).sense !== sense) return "axis";
    for (const { atoms: [a, b], refs: [p, q], cis } of cumulated) if (clearTurnAt(place(a), place(b), place(p), place(q)).cis !== cis) return "cumulated run";
    return null;
  };
}

/** Whether the first groups of a turn's two ends are asked on one side: by the bond's own configuration, never by what the ring made of it. */
function askedSide(first: number, turn: Shape["turns"][number], { refs, cis }: { refs: readonly [number, number]; cis: boolean }): boolean {
  const [i, j] = turn.groups;
  const of: readonly [number, number] = i.includes(refs[0]) && first !== refs[1] ? refs : [refs[1], refs[0]];
  return sameSide({ ...turn, side: { of, cis } }, i[0], j[0])!;
}
