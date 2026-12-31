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
import { clearTurnAt, fanned, plainSenseAt, type Place } from "../perception/stereo/from3d";
import { parity } from "../perception/stereo/geometry";
import type { Reference } from "./bounds";
import type { Volume } from "./errorFunction";
import { byEnd, type Shape, type Structure3d } from "./shape";
import * as ownMath from "../../ownMath";

/** The share of its reference volume a centre's must be, and the least sine of an axis's turn: well clear of where the readers see neither sense. */
const [CENTRE_LEAST, AXIS_LEAST] = [0.6, 0.75];
/** The share of its reference volume that every three of a centre's four neighbours keep seen from the centre, and the area (A^2) their volume is weighed by. */
const [AMONG_LEAST, PER_AMONG] = [0.3, 2];
/** The least volume held, in cubic angstroms, where the caller's lengths and angles give a unit none: a centre's three bonds in one plane, an axis's end straight. */
const LEAST_HELD = 0.5;
/** The cosine of an angle not known: a tetrahedron's. */
const TETRAHEDRAL = -1 / 3;

/** What of the stereo asked the places read otherwise. */
export type Misread = "centre" | "double bond" | "axis" | "cumulated run";

/**
 * Whether the two ends of every run of cumulated double bonds stand as they must: of an even number of double bonds in two planes square to
 * each other, for the pi bonds at a middle atom are; of an odd number in one plane - within 30 degrees, `clearTurnAt`'s bound for telling the two
 * apart. No force field in use turns one end by the other, so this is asked again of what one makes.
 */
export function runsStand({ turns }: Shape, xyz: Float64Array): boolean {
  const place = (i: number): Place => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
  return turns.every(({ along, groups: [[p], [q]], flat }) => {
    if (along.length === 2) return true;
    const { cis, sense } = clearTurnAt(place(along[0]), place(along[along.length - 1]), place(p), place(q));
    return flat ? cis !== null && sense === 0 : cis === null && sense !== 0;
  });
}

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

/** Whether the rings at `c` hold its four bonds to one side of it (../perception/stereo/from3d `fanned`). */
const fan = ({ atoms }: Structure3d, around: Shape["around"], c: number) => fanned(c, (x) => (metal.has(atoms[x].el) ? [] : around[x]));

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
  const held = (from: number, three: readonly [number, number, number], sense: 1 | -1, share: number): Volume => {
    const least = Math.max(LEAST_HELD, share);
    return { from, three, per: ownMath.pow(least, 2 / 3), ...(sense > 0 ? { least, most: Infinity } : { least: -Infinity, most: -least }) };
  };
  /** A volume of one sense, or as near 0 as the reference has it: never the other. */
  const among = (from: number, three: readonly [number, number, number], sense: 1 | -1, least: number): Volume => ({ from, three, per: PER_AMONG, ...(sense > 0 ? { least, most: Infinity } : { least: -Infinity, most: -least }) });
  const out: Volume[] = [];
  for (const { at, of: [p, q, r, s], sense } of centresOf(structure)) {
    // (of a centre its rings hold with all four to one side, the three without the bond both rings share run the other way round it)
    const of = [p, q, r, s];
    const hub = fan(structure, shape.around, at) ? of.findIndex((x) => of.filter((y) => y !== x && shape.around[x].includes(y)).length >= 2) : -1;
    const whole = s == null ? spanned(at, p, q, r) : of.reduce((sum, _, k) => { const [x, y, z] = of.filter((__, l) => l !== k); return sum + (k === hub ? -1 : 1) * spanned(at, x, y, z); }, 0);
    out.push(held(s ?? at, [p, q, r], sense, CENTRE_LEAST * whole));
    // (the four neighbours' own volume does not say that the centre is among them: in a cage it can come to rest outside, its H turned in)
    if (s != null && hub < 0) for (const three of [[p, q, r], [p, s, q], [p, r, s], [q, s, r]] as const) out.push(among(at, three, sense, AMONG_LEAST * spanned(at, ...three)));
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
 * centre, double bond, axis and run is as asked, and every run's ends, asked or not, as they must be (`runsStand`). A pyramid with a lone pair is read up to the angles the page reads one by
 * (../lonePairsIn3d `MOST_ANGLE_SUM`).
 */
export function readerOf(structure: Structure3d, shape: Shape): (xyz: Float64Array) => Misread | null {
  const { around } = shape;
  const { atoms, axes = [], cumulated = [] } = structure;
  const centres = centresOf(structure).map((c) => ({ ...c, fan: fan(structure, around, c.at), over: c.of.flatMap((x, k) => (atoms[x].el === "H" || metal.has(atoms[x].el) ? [k] : [])) }));
  const doubles = structure.bonds.flatMap(({ a, b, stereo }) => (stereo ? [{ a, b, of: byEnd(around, a, b, stereo.refs), cis: stereo.cis }] : []));
  return (xyz) => {
    const place = (i: number): Place => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
    for (const { at, of, sense, over, fan: fans } of centres) {
      const [o, to] = [place(at), of.map(place)];
      if (plainSenseAt(o, to, over, fans) !== sense) return "centre";
      if (to.length === 3 && degrees(o, to[0], to[1]) + degrees(o, to[1], to[2]) + degrees(o, to[0], to[2]) > MOST_ANGLE_SUM) return "centre";
    }
    for (const { a, b, of: [p, q], cis } of doubles) if (clearTurnAt(place(a), place(b), place(p), place(q)).cis !== cis) return "double bond";
    for (const { atoms: [a, b], refs: [p, q], sense } of axes) if (clearTurnAt(place(a), place(b), place(p), place(q)).sense !== sense) return "axis";
    for (const { atoms: [a, b], refs: [p, q], cis } of cumulated) if (clearTurnAt(place(a), place(b), place(p), place(q)).cis !== cis) return "cumulated run";
    return runsStand(shape, xyz) ? null : "cumulated run";
  };
}
