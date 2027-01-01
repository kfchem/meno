/**
 * The families of rings of a ring system, which a count of an atom's rings is of (`R<n>` of a SMARTS, ../smartsTarget).
 *
 * The rings are the relevant cycles (Vismara, Electron. J. Combin. 1997, 4(1), doi:10.37236/1294): those no sum of shorter cycles gives, which are the
 * rings of all the smallest sets there can be. They do not hang on the order of the atoms, but there can be very many: a ring through a
 * para-phenylene goes by either side of it, so one through n of them is 2^n rings. Counting such rings as one has been proposed (Kolodzik,
 * Urbaczek, Rarey, J. Chem. Inf. Model. 2012, 52, 2013). Meno's own rule for which are one:
 *
 * - a ring of fewer than nine atoms is a family of its own: cubane's six faces, the three six-membered rings of bicyclo[2.2.2]octane;
 * - macrocycles (`MACROCYCLE`) as long as each other that differ by shorter rings only and share a bond are one family, and so are two that
 *   a third joins so. Its atoms are those of every ring of it: all six of each para ring, whichever way round one ring of it goes.
 *
 * The macrocycles are not written out. Each has an atom highest in an order, r, and across from r a bond p-q, or an atom x between p and q;
 * its two halves are shortest paths from r to p and to q through lower atoms (a shorter way between two atoms of a ring would cut it into
 * two shorter cycles). All rings of the same r, p, q and x differ by cycles made of two such halves, which are shorter: one of them stands
 * for all, and the family holds every atom on a shortest path from r to p or to q. Of a ring that stands for others, what is left when the
 * shorter rings are taken out is nothing where it is a sum of them, and the same for two that differ by them only.
 */
import { cycleSpace, MACROCYCLE, ringsAlike, type CycleBasis, type Ring } from "./rings";

type Alike = { left: string; atoms: Set<number>; bonds: Set<string> };

const keyOf = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);

/** The families of rings among the atoms of `rings`, a ring system's smallest set: the atoms of each, in any order. */
export function ringFamilies(rings: readonly Ring[], neighbours: readonly (readonly number[])[]): number[][] {
  const out = ringsAlike(rings.filter((r) => r.length < MACROCYCLE), neighbours);
  const large = [...new Set(rings.map((r) => r.length))].filter((size) => size >= MACROCYCLE).sort((a, b) => a - b);
  if (!large.length) return out;
  const atoms = new Set(rings.flat());
  const space = cycleSpace(atoms, neighbours);
  const byLength = [...rings].sort((p, q) => p.length - q.length);
  const ways = [...atoms].map((r) => downFrom(r, atoms, neighbours));
  const basis: CycleBasis = [];
  let taken = 0;
  for (const size of large) {
    for (; byLength[taken].length < size; taken++) {
      const v = space.vectorOf(byLength[taken]);
      const pivot = space.reduce(v, basis);
      if (pivot >= 0) basis.push({ pivot, v });
    }
    const families: Alike[] = [];
    for (const way of ways) {
      for (const across of acrossFrom(way, size, neighbours)) {
        const ring = ringOf(way, across);
        if (!ring) continue;
        const v = space.vectorOf(ring);
        if (space.reduce(v, basis) < 0) continue;
        join(families, { left: v.join(","), ...allOf(way, across) });
      }
    }
    for (const f of families) out.push([...f.atoms]);
  }
  return out;
}

/** The atoms reached from `r` through lower ones, each with how far it is, and the atoms before it on a shortest path. */
type Way = { r: number; far: Map<number, number>; before: Map<number, number[]> };

function downFrom(r: number, atoms: ReadonlySet<number>, neighbours: readonly (readonly number[])[]): Way {
  const far = new Map([[r, 0]]);
  const before = new Map<number, number[]>([[r, []]]);
  const queue = [r];
  for (const a of queue) {
    for (const b of neighbours[a]) {
      if (b > r || !atoms.has(b)) continue;
      const d = far.get(b);
      if (d == null) {
        far.set(b, far.get(a)! + 1);
        before.set(b, [a]);
        queue.push(b);
      } else if (d === far.get(a)! + 1) before.get(b)!.push(a);
      // (as far as each other: the bond between them is across from `r`, found in `acrossFrom`)
    }
  }
  return { r, far, before };
}

/** What can be across from `r` in a ring of `size`: two atoms bonded to each other, or two and the one between them. */
type Across = readonly [p: number, q: number, x?: number];

function acrossFrom({ far, before }: Way, size: number, neighbours: readonly (readonly number[])[]): Across[] {
  const half = Math.floor(size / 2);
  const out: Across[] = [];
  for (const [a, d] of far) {
    if (d !== half) continue;
    if (size % 2) {
      for (const b of neighbours[a]) if (b < a && far.get(b) === d) out.push([a, b]);
      continue;
    }
    const near = before.get(a)!;
    near.forEach((p, i) => near.slice(i + 1).forEach((q) => out.push([p, q, a])));
  }
  return out;
}

/** One ring of those with `across` across from `r`, in order round it; null where its halves meet, which is no ring, and a sum of shorter ones. */
function ringOf({ before }: Way, [p, q, x]: Across): number[] | null {
  const down = (from: number): number[] => {
    const half = [from];
    for (let a = before.get(from)![0]; a != null; a = before.get(a)![0]) half.push(a);
    return half;
  };
  const [one, other] = [down(p), down(q)];
  if (one.slice(0, -1).some((a) => other.includes(a))) return null;
  return [...one, ...other.slice(0, -1).reverse(), ...(x == null ? [] : [x])];
}

/** Every atom and bond of the rings with `across` across from `r`. */
function allOf({ before }: Way, [p, q, x]: Across): { atoms: Set<number>; bonds: Set<string> } {
  const atoms = new Set([p, q]);
  const bonds = new Set(x == null ? [keyOf(p, q)] : [keyOf(p, x), keyOf(q, x)]);
  for (const a of atoms) {
    for (const b of before.get(a)!) {
      atoms.add(b);
      bonds.add(keyOf(a, b));
    }
  }
  if (x != null) atoms.add(x);
  return { atoms, bonds };
}

/** `found` put with those of `families` that differ from it by shorter rings only and share a bond with it, all of them one from now on. */
function join(families: Alike[], found: Alike): void {
  const shares = (f: Alike): boolean => f.left === found.left && [...found.bonds].some((b) => f.bonds.has(b));
  const mine = families.filter(shares);
  const [into, ...rest] = mine.length ? mine : [found];
  if (!mine.length) families.push(into);
  for (const f of mine.length ? [found, ...rest] : []) {
    f.atoms.forEach((a) => into.atoms.add(a));
    f.bonds.forEach((b) => into.bonds.add(b));
  }
  for (const f of rest) families.splice(families.indexOf(f), 1);
}
