/**
 * The porphyrins of a molecule known by its atoms' places alone, without its hydrogens (./ordersFromGeometry): four pyrroles joined in
 * a ring of sixteen by four carbons, with no saturated carbon in it. Each of its twenty carbons then has its one double bond inside the
 * ring's system, and none to a group on it, however badly the atoms are placed.
 *
 * What is saturated is told by shape before length, which a badly placed ring has of every kind: a group on a saturated carbon of a
 * pyrrole - a chlorin's - stands well out of the pyrrole's plane, one on a porphyrin's in it. Pure.
 */
import type { GeoAtom } from "./ordersFromGeometry";

/** A group on a pyrrole's carbon stands in the pyrrole's plane up to this, in degrees (about 55 on a saturated carbon). */
const IN_PLANE = 30;
/** Bonds as long as this on average, in angstroms, are single ones: 1.39 round a porphyrin, 1.51 at a saturated carbon. */
const LONG = 1.47;
/** A linking carbon with an angle under this, in degrees, and such bonds is saturated: a phlorin's (about 126 in a porphyrin). */
const NARROW = 115;
/** Two double bonds out of one pyrrole, in angstroms: each this long, its two outer carbons a single bond apart, all three within `ABOUT`. */
const DOUBLE_OUT = 1.34;
const SINGLE_BETWEEN = 1.48;
const ABOUT = 0.05;

type V = readonly [number, number, number];
const from = (a: GeoAtom, b: GeoAtom): V => [b.x - a.x, b.y - a.y, b.z - a.z];
const dot = (u: V, v: V) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const cross = (u: V, v: V): V => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const long = (u: V) => Math.hypot(...u);
const deg = (t: number) => (t * 180) / Math.PI;

/** A porphyrin: its 24 ring atoms, and its four N in order round it. */
export type Porphyrin = { ring: ReadonlySet<number>; ns: readonly number[] };

/** Each porphyrin among `atoms`, `near` each one's neighbours (no metal), `rings` the small rings, each in order round it. */
export function porphyrinsIn(atoms: readonly GeoAtom[], near: readonly (readonly number[])[], rings: readonly (readonly number[])[]): Porphyrin[] {
  const apart = (a: number, b: number) => long(from(atoms[a], atoms[b]));
  const carbon = (a: number) => atoms[a].el === "C" && near[a].length <= 3 && !near[a].some((b) => atoms[b].el !== "C" && near[b].length === 1);
  // each pyrrole from its N: N, a carbon beside it, the two outer ones, the other beside it
  const pyrroles = rings.flatMap((ring) => {
    const at = ring.findIndex((a) => atoms[a].el === "N");
    const p = [...ring.slice(at), ...ring.slice(0, at)];
    return ring.length === 5 && at >= 0 && near[p[0]].length === 2 && p.slice(1).every(carbon) ? [p] : [];
  });
  const of = new Map(pyrroles.flatMap((p) => [[p[1], p], [p[4], p]] as const));
  /** The carbon that joins a pyrrole's carbon beside its N to the next pyrrole's, and that one. */
  const next = (a: number): [number, number] | null => {
    for (const link of near[a]) {
      if (of.get(a)!.includes(link) || !carbon(link)) continue;
      const to = near[link].find((b) => b !== a && of.has(b) && of.get(b) !== of.get(a));
      if (to != null) return [link, to];
    }
    return null;
  };
  const found: Porphyrin[] = [];
  for (const first of pyrroles) {
    if (found.some((r) => r.ring.has(first[0]))) continue;
    const round: number[][] = [];
    const links: [number, number, number][] = [];
    let p = first;
    let out = first[4];
    while (round.length < 4) {
      round.push(p);
      const step = next(out);
      if (!step) break;
      links.push([out, ...step]);
      p = of.get(step[1])!;
      out = step[1] === p[1] ? p[4] : p[1];
    }
    if (links.length !== 4 || p !== first) continue;
    const ring = new Set([...round.flat(), ...links.map((l) => l[1])]);
    const plain = round.every(([n, a, b, c, d]) => {
      const five = [n, a, b, c, d];
      const normal = five.reduce<V>((s, x, i) => { const v = cross(from(atoms[n], atoms[x]), from(atoms[n], atoms[five[(i + 1) % 5]])); return [s[0] + v[0], s[1] + v[1], s[2] + v[2]]; }, [0, 0, 0]);
      const groups = [b, c].flatMap((x) => near[x].filter((y) => !ring.has(y)).map((y) => [x, y] as const));
      if (!groups.length) return (apart(a, b) + apart(b, c) + apart(c, d)) / 3 < LONG;
      if (groups.length === 2 && Math.abs(apart(b, c) - SINGLE_BETWEEN) < ABOUT && groups.every(([x, y]) => Math.abs(apart(x, y) - DOUBLE_OUT) < ABOUT)) return false;
      return groups.every(([x, y]) => { const v = from(atoms[x], atoms[y]); return Math.abs(deg(Math.asin(dot(v, normal) / (long(v) * long(normal))))) < IN_PLANE; });
    });
    const linked = links.every(([a, link, b]) => {
      const [u, v] = [from(atoms[link], atoms[a]), from(atoms[link], atoms[b])];
      return (long(u) + long(v)) / 2 < LONG || deg(Math.acos(dot(u, v) / (long(u) * long(v)))) >= NARROW;
    });
    if (plain && linked) found.push({ ring, ns: round.map((p) => p[0]) });
  }
  return found;
}
