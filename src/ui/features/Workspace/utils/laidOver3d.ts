/**
 * One molecule in 3D laid over another that is the same compound (docs/PRESENTING.md, *One thing becoming another*): which atom of the
 * one each atom of the other is, whatever order the two hold them in, and the turn that lays them over each other best. Two that
 * differ - another atom or bond, a centre of the other hand, a double bond the other way about - are not laid over at all: a molecule
 * and its mirror image are two, and nothing takes the one through itself into the other. Pure.
 */
import * as THREE from "three";
import { huckelBonds } from "../../../../lib/chem/huckel";
import { canonicalOrder } from "../../../../lib/layout/canonical";
import type { LayoutInput } from "../../../../lib/layout/perceive";
import type { Molecule3D } from "../store/types";
import { bestTurn } from "../../../../lib/chem/rigidFit";
import { SAME_CONFORMER, Sameness } from "../workflow/sameConformer";

/** A molecule's atoms and bonds, and where its atoms stand, about its centre. */
export type Stood = Pick<Molecule3D, "atoms" | "bonds"> & Partial<Pick<Molecule3D, "stereo">> & { places: ArrayLike<number> };
/** Which atom of the other each atom is; and the turn that takes the other's places over its own. */
export type LaidOver = { to: number[]; turn: THREE.Quaternion };

/** The order a bond of a Hückel ring is taken as, whichever of its two forms the ring is drawn in. */
const IN_TURN = 4;
/** Under this, in ångströms cubed of the three bonds' box over their lengths, a centre is flat: of no hand. */
const FLAT = 0.1;
/** The elements that keep their hand with three bonds: an amine's nitrogen turns through itself, a sulfoxide's sulfur does not. */
const HOLDS_THREE = new Set(["Si", "P", "S", "Ge", "As", "Se", "Sn", "Sb", "Te"]);

type Bond = LayoutInput["bonds"][number];
const pairKey = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);

/** A molecule's bonds, those of a Hückel ring all alike. */
function bondsOf(m: Stood): Bond[] {
  const bonds = m.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order }));
  const ring = huckelBonds(m.atoms.length, bonds);
  return bonds.map((b) => (ring.has(pairKey(b.a, b.b)) ? { ...b, order: IN_TURN } : b));
}

const kindOf = (a: Molecule3D["atoms"][number]) => `${a.el}|${a.charge ?? 0}|${a.isotope ?? 0}`;

/** Whether `to` takes every atom to one of its kind, and every bond to one of its order. */
function takes(a: Stood, b: Stood, p: readonly Bond[], theirs: ReadonlyMap<string, number>, to: readonly number[]): boolean {
  return a.atoms.every((x, i) => kindOf(x) === kindOf(b.atoms[to[i]])) && p.every((x) => theirs.get(pairKey(to[x.a], to[x.b])) === x.order);
}

/** Which atom of `b` each of `a` is, whatever way about: as they are numbered, where that will do; else each by its place in the molecule's own order. None, for two compounds. */
function sameNumbered(a: Stood, b: Stood): number[] | null {
  const n = a.atoms.length;
  if (n !== b.atoms.length || a.bonds.length !== b.bonds.length) return null;
  const [p, q] = [bondsOf(a), bondsOf(b)];
  const theirs = new Map(q.map((x) => [pairKey(x.a, x.b), x.order]));
  const own = a.atoms.map((_, i) => i);
  if (takes(a, b, p, theirs, own)) return own;
  // (each atom's element, charge and isotope as one word: the order parts atoms by what it is given as their element)
  const orderOf = (m: Stood, bonds: readonly Bond[]) => canonicalOrder({ atoms: m.atoms.map((x) => ({ el: kindOf(x) })), bonds });
  const [s, t] = [orderOf(a, p), orderOf(b, q)];
  const at = new Array<number>(n);
  t.forEach((place, j) => (at[place] = j));
  const to = s.map((place) => at[place]);
  return takes(a, b, p, theirs, to) ? to : null;
}

const vec = (places: ArrayLike<number>, i: number, o: number) => new THREE.Vector3(places[3 * i] - places[3 * o], places[3 * i + 1] - places[3 * o + 1], places[3 * i + 2] - places[3 * o + 2]);

/** The hand of three atoms about one, as they stand: 1 or -1; 0, all but in one plane. */
function handOf(places: ArrayLike<number>, o: number, [i, j, k]: readonly number[]): number {
  const [u, v, w] = [i, j, k].map((x) => vec(places, x, o));
  const box = u.dot(v.clone().cross(w)) / (u.length() * v.length() * w.length() || 1);
  return Math.abs(box) < FLAT ? 0 : Math.sign(box);
}

/** A double bond, or several on end (`count`): its two ends, and an atom at each (`ends`: atom, end, end, atom). */
type Doubles = { ends: [number, number, number, number]; count: number };

/** What has a hand, or a side, of a molecule: each centre by three of its atoms, about it or - a centre of four, whichever way it bends - about its fourth; each double bond, or run of them, by an atom at either end. */
function handsOf(m: Stood, bonds: readonly Bond[]): { centres: { at: number; about: number; three: number[] }[]; doubles: Doubles[] } {
  const near: number[][] = m.atoms.map(() => []);
  for (const b of bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
  }
  const centres = near.flatMap((of, i) => {
    if (of.length === 3) return HOLDS_THREE.has(m.atoms[i].el) ? [{ at: i, about: i, three: of }] : [];
    if (of.length < 4 || of.length > 6) return [];
    const out: { at: number; about: number; three: number[] }[] = [];
    for (let a = 0; a < of.length; a++) for (let b = a + 1; b < of.length; b++) for (let c = b + 1; c < of.length; c++) for (let d = c + 1; d < of.length; d++) out.push({ at: i, about: of[a], three: [of[b], of[c], of[d]] });
    return out;
  });
  const double = new Set(bonds.filter((b) => b.order === 2).map((b) => pairKey(b.a, b.b)));
  const doublesAt = near.map((of, i) => of.filter((j) => double.has(pairKey(i, j))));
  const doubles: Doubles[] = [];
  near.forEach((of, a) => {
    if (doublesAt[a].length !== 1 || of.length > 3) return;
    let [before, end, count] = [a, doublesAt[a][0], 1];
    while (doublesAt[end].length === 2) [before, end, count] = [end, doublesAt[end].find((x) => x !== before)!, count + 1];
    const [p, q] = [near[a].find((x) => !double.has(pairKey(a, x))), near[end].find((x) => !double.has(pairKey(end, x)))];
    if (a < end && near[end].length <= 3 && p !== undefined && q !== undefined) doubles.push({ ends: [p, a, end, q], count });
  });
  return { centres, doubles };
}

/** Which side of a double bond, or of three on end, two atoms at its ends lie on: 1, one side; -1, either. Of two on end, or four, whose ends stand across each other, their hand. 0, neither to tell. */
function sideOf(places: ArrayLike<number>, { ends: [p, a, b, q], count }: Doubles): number {
  const along = vec(places, b, a).normalize();
  const [u, v] = [vec(places, p, a), vec(places, q, b)].map((x) => x.addScaledVector(along, -x.dot(along)));
  const is = (count % 2 ? u.dot(v) : u.cross(v).dot(along)) / (u.length() * v.length() || 1);
  return Math.abs(is) < 0.5 ? 0 : Math.sign(is);
}

/** What a molecule says of its bonds, by their two atoms: what no three atoms about a centre tell - the hand of two rings that cannot pass each other. */
const saidOfBonds = (m: Stood): Map<string, string> => new Map(Object.entries(m.stereo?.bonds ?? {}).flatMap(([k, said]) => (m.bonds[+k] ? [[pairKey(m.bonds[+k].a1, m.bonds[+k].a2), said] as const] : [])));

/** `b` laid over `a`; null, where the two are not one compound, or no way of laying it over keeps every centre's hand. */
export function laidOver(a: Stood, b: Stood): LaidOver | null {
  const numbered = sameNumbered(a, b);
  if (!numbered) return null;
  const n = a.atoms.length;
  // (each about the middle of its atoms)
  const about = (of: number[]) => {
    const c = [0, 1, 2].map((d) => of.reduce((s, x, k) => (k % 3 === d ? s + x : s), 0) / (n || 1));
    return of.map((x, k) => x - c[k % 3]);
  };
  const p = about(Array.from(a.places));
  // (the other in this one's order: from here on, atom for atom)
  const q = about(numbered.flatMap((j) => [b.places[3 * j], b.places[3 * j + 1], b.places[3 * j + 2]]));
  const bonds = bondsOf(a);
  const { centres, doubles } = handsOf(a, bonds);
  const near = new Map<number, number[]>();
  for (const x of bonds) for (const [i, j] of [[x.a, x.b], [x.b, x.a]]) near.set(i, [...(near.get(i) ?? []), j]);
  const ends = (i: number) => (near.get(i) ?? []).filter((j) => near.get(j)!.length === 1);
  const wrongAt = (to: readonly number[]): Set<number> => {
    const out = new Set<number>();
    for (const c of centres) {
      const [s, t] = [handOf(p, c.about, c.three), handOf(q, to[c.about], c.three.map((x) => to[x]))];
      if (s && t && s !== t) out.add(c.at);
    }
    return out;
  };
  // (where both say it, of a bond)
  const [mine, theirs] = [saidOfBonds(a), saidOfBonds(b)];
  const saidAlike = (to: readonly number[]) =>
    [...mine].every(([key, said]) => {
      const [i, j] = key.split(",").map((x) => numbered[to[+x]]);
      const other = theirs.get(pairKey(i, j));
      return other === undefined || other === said;
    });
  // (two hydrogens on one atom are each other's: taken the other way about where that keeps the atom's hand)
  const stands = (to: number[]): boolean => {
    for (const i of wrongAt(to)) {
      const alike = ends(i);
      const pair = alike.flatMap((x, k) => alike.slice(k + 1).filter((y) => kindOf(a.atoms[x]) === kindOf(a.atoms[y])).map((y) => [x, y] as const))[0];
      if (!pair) return false;
      const [x, y] = pair;
      [to[x], to[y]] = [to[y], to[x]];
    }
    return !wrongAt(to).size && saidAlike(to) && doubles.every((d) => {
      const [s, t] = [sideOf(p, d), sideOf(q, { ...d, ends: d.ends.map((x) => to[x]) as Doubles["ends"] })];
      return !s || !t || s === t;
    });
  };
  const turnOf = (to: readonly number[]): { turn: THREE.Quaternion; apart: number } => {
    const over = Float64Array.from(to.flatMap((j) => [q[3 * j], q[3 * j + 1], q[3 * j + 2]]));
    const { turn: r } = bestTurn(over, Float64Array.from(p));
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(r[0][0], r[0][1], r[0][2], 0, r[1][0], r[1][1], r[1][2], 0, r[2][0], r[2][1], r[2][2], 0, 0, 0, 0, 1));
    let sum = 0;
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) sum += v.fromArray(over, 3 * i).applyQuaternion(turn).distanceToSquared(new THREE.Vector3(p[3 * i], p[3 * i + 1], p[3 * i + 2]));
    return { turn, apart: Math.sqrt(sum / n) };
  };
  const made = (to: readonly number[], turn: THREE.Quaternion): LaidOver => ({ to: to.map((j) => numbered[j]), turn });
  // (the same shape atom for atom - a copy of it, turned or not -: none of the ways a molecule maps onto itself lays it better, and the copy's own turn is the one seen)
  const own = a.atoms.map((_, i) => i);
  const asIs = turnOf(own);
  if (asIs.apart <= SAME_CONFORMER && stands(own)) return made(own, asIs.turn);
  const to = new Sameness(a.atoms, a.bonds, p).over(p, q, stands);
  return to && made(to, turnOf(to).turn);
}
