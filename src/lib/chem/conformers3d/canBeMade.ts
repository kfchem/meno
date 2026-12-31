/**
 * Whether a stereoisomer can stand in 3D: yes, with places for it; no, and which of its configurations its rings refuse; or not settled,
 * and why, within the tries and the time it was given.
 *
 * **How it is decided.**
 * - A double bond asked trans about a ring of seven atoms or fewer: no, without a try. trans-Cyclooctene is the smallest that is kept as a
 *   substance (K. Ziegler, H. Wilms, Justus Liebigs Ann. Chem. 1950, 567, 1-43; A. C. Cope, R. A. Pike, C. F. Spencer, J. Am. Chem. Soc.
 *   1953, 75, 3212-3215); trans-cycloheptene is known in the cold alone, or caught as it is made (E. J. Corey, F. A. Carey, R. A. E. Winter,
 *   J. Am. Chem. Soc. 1965, 87, 934-935). It is the bound Meno's reader and its count of stereoisomers go by (../perception/rings `SMALL_RING`).
 * - Else tries are made (./tries). One that comes out with every angle of its skeleton near the caller's: yes.
 * - One that comes out, but never without an angle forced far from the caller's (`FORCED`): not settled. Distances refuse what is impossible,
 *   not what is strained; the energy has to say the rest.
 * - None comes out, though the same structure does with nothing asked of it: no. Not a proof, but far from chance: a cage that can be made
 *   comes out of six starts in ten or more, and a try is six starts. What is let go one at a time then tells which configurations are to blame.
 */
import type { Tetrahedral } from "../perception/stereo/types";
import { smallestRings, SMALL_RING } from "../perception/rings";
import type { Reference } from "./bounds";
import { byEnd, shapeOf, type Structure3d } from "./shape";
import { readyFor, tryAt } from "./tries";
import * as ownMath from "../../ownMath";

type Double = NonNullable<Structure3d["bonds"][number]["stereo"]>;

/** The configurations asked of a structure, each in place of the one it has: a centre's by its atom, a double bond's by the bond's number, its axes and its odd cumulenes. */
export type Asked = { centres?: ReadonlyMap<number, Tetrahedral>; doubles?: ReadonlyMap<number, Double> } & Pick<Structure3d, "axes" | "cumulated">;

/** What was found, by how many tries; `why` in words, `at` the atoms it speaks of. */
export type Made =
  | { can: "yes"; places: Float64Array; tried: number }
  | { can: "no"; why: string; at: number[]; tried: number }
  | { can: "not settled"; why: string; at: number[]; tried: number; places?: Float64Array };

export type Limit = {
  seed?: number;
  /** The most tries made of the structure as asked. */
  most?: number;
  /** The time it may take, by the caller's clock: looked at between two tries. */
  time?: { ms: number; now: () => number };
  /** How an atom is called in `why`. */
  name?: (atom: number) => string;
};

/** The tries made of what is asked, and of what is left when something is let go, where the caller gives no number. */
const [MOST, LET_GO] = [30, 6];
/**
 * An angle of the skeleton this far from the caller's is forced, in degrees: Meno's own bound, by which molecules are known and which are not.
 * With a tetrahedron's and a square's angles for the usual ones, trans-bicyclo[3.3.0]octane's is some 10 off, trans-cyclooctene's 15,
 * both known; trans-bicyclo[2.2.0]hexane's 18, which is not. What is over it is not refused, but left for its energy to settle.
 */
export const FORCED = 16.5;

/** `structure` with `asked` of it. */
export function withAsked(structure: Structure3d, { centres, doubles, axes, cumulated }: Asked): Structure3d {
  return {
    ...structure,
    atoms: structure.atoms.map((a, i) => (centres?.has(i) ? { ...a, tetra: centres.get(i)! } : a)),
    bonds: structure.bonds.map((b, i) => (doubles?.has(i) ? { ...b, stereo: doubles.get(i)! } : b)),
    ...(axes ? { axes } : {}),
    ...(cumulated ? { cumulated } : {}),
  };
}

/** The angle of the skeleton, hydrogens left out, that places have the farthest from the caller's: its atoms, itself and how far, in degrees. */
export function mostForced({ atoms }: Structure3d, around: readonly (readonly number[])[], ref: Reference, xyz: Float64Array): { of: number[]; degrees: number; off: number } {
  const most = { of: [] as number[], degrees: 0, off: 0 };
  around.forEach((all, c) => {
    const heavy = all.filter((x) => atoms[x].el !== "H");
    heavy.forEach((p, k) => heavy.slice(k + 1).forEach((q) => {
      const usual = ref.angle(p, c, q);
      if (usual == null) return;
      const [u, v] = [p, q].map((x) => [0, 1, 2].map((d) => xyz[3 * x + d] - xyz[3 * c + d]));
      const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (ownMath.hypotOf(u) * ownMath.hypotOf(v) || 1);
      const angle = ownMath.acos(Math.max(-1, Math.min(1, cos)));
      const off = (Math.abs(angle - usual) * 180) / Math.PI;
      if (off > most.off) Object.assign(most, { of: [p, c, q], degrees: (angle * 180) / Math.PI, off });
    }));
  });
  return most;
}

/** The double bonds asked trans about a ring of `SMALL_RING` or fewer, each with its ring's size. */
function transInSmallRing({ atoms, bonds }: Structure3d, around: readonly (readonly number[])[]): { a: number; b: number; size: number }[] {
  const rings = smallestRings(atoms.length, bonds.map((b) => [b.a, b.b] as const));
  return bonds.flatMap(({ a, b, stereo }) => {
    if (!stereo) return [];
    const [p, q] = byEnd(around, a, b, stereo.refs);
    const trans = rings.filter((r) => {
      if (r.length > SMALL_RING || !r.includes(a) || !r.includes(b)) return false;
      // (a ref out of the ring is across from the ring's own bond at its end)
      return (stereo.cis === r.includes(p)) !== r.includes(q);
    });
    return trans.length ? [{ a, b, size: Math.min(...trans.map((r) => r.length)) }] : [];
  });
}

/** Whether `structure`, with `asked` of it, can stand in 3D (see the header). */
export function canBeMade(structure: Structure3d, asked: Asked, ref: Reference, { seed = 1, most = MOST, time, name }: Limit = {}): Made {
  const whole = withAsked(structure, asked);
  const { around } = shapeOf(whole);
  const called = name ?? ((x: number) => `${whole.atoms[x].el}${x + 1}`);
  const listed = (xs: readonly number[]) => (xs.length < 2 ? xs.map(called).join() : `${xs.slice(0, -1).map(called).join(", ")} and ${called(xs[xs.length - 1])}`);
  const end = time ? time.now() + time.ms : Infinity;
  const late = () => time != null && time.now() >= end;

  const [trans] = transInSmallRing(whole, around);
  if (trans) return { can: "no", why: `The double bond between ${listed([trans.a, trans.b])} is trans in a ring of ${trans.size}: no ring under ${SMALL_RING + 1} keeps one`, at: [trans.a, trans.b], tried: 0 };

  /** The tries of `s` until one comes out unforced, or the least forced of all; how many were made. */
  const best = (s: Structure3d, tries: number) => {
    const ready = readyFor(s, ref);
    let [tried, least]: [number, { places: Float64Array; forced: ReturnType<typeof mostForced> } | null] = [0, null];
    while (!("refused" in ready) && tried < tries && !(least && least.forced.off <= FORCED) && !late()) {
      const { places } = tryAt(ready, seed, 0, tried++);
      if (!places) continue;
      const forced = mostForced(s, around, ref, places);
      if (!least || forced.off < least.forced.off) least = { places, forced };
    }
    return { tried, least, whole: "refused" in ready || tried === tries };
  };

  const made = best(whole, most);
  const { tried } = made;
  if (made.least && made.least.forced.off <= FORCED) return { can: "yes", places: made.least.places, tried };
  const plain: Structure3d = { atoms: whole.atoms.map(({ tetra: _, ...a }) => a), bonds: whole.bonds.map(({ stereo: _, ...b }) => b) };
  if (made.least) {
    const { places, forced: { of, degrees, off } } = made.least;
    const why = `The distances allow it, but in ${tried} tries the angle ${of.map(called).join("-")} was forced to ${Math.round(degrees)} degrees, ${Math.round(off)} from the usual: its energy has to say whether it holds`;
    return { can: "not settled", why, at: of, tried, places };
  }
  if (!made.whole) return { can: "not settled", why: `None of ${tried} tries came out in the time given`, at: [], tried };
  if (!best(plain, LET_GO).least) return { can: "not settled", why: `None of ${tried} tries came out, nor any with no configuration asked: the lengths and angles are not met whatever the isomer`, at: [], tried };

  // (what is let go one at a time: those without which the rest comes out)
  const centres = whole.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
  const doubles = whole.bonds.flatMap((b, i) => (b.stereo ? [i] : []));
  const comesOut = (s: Structure3d) => best(s, LET_GO).least != null;
  const blamed = centres.filter((i) => comesOut({ ...whole, atoms: whole.atoms.map((a, k) => (k === i ? { ...a, tetra: undefined } : a)) }));
  const bonds = doubles.filter((i) => comesOut({ ...whole, bonds: whole.bonds.map((b, k) => (k === i ? { ...b, stereo: undefined } : b)) }));
  if (late()) return { can: "not settled", why: `None of ${tried} tries came out; the time given was up before it was known which configuration refuses`, at: [], tried };
  if (bonds.length) {
    const { a, b } = whole.bonds[bonds[0]];
    return { can: "no", why: `The double bond between ${listed([a, b])} cannot stand as asked in its ring`, at: [a, b], tried };
  }
  const at = blamed.length ? blamed : centres;
  if (!at.length) return { can: "not settled", why: `None of ${tried} tries came out as asked, and no centre or double bond is to blame`, at: [], tried };
  return { can: "no", why: `The rings do not let ${listed(at)} stand as asked${at.length > 1 ? " together" : ""}`, at, tried };
}
