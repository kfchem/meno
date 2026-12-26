/**
 * A drawing's parts - the molecules and ions it holds, none bonded to another - each as a structure of its own: what asks one
 * question of each asks it once of each, rather than of all of them at once.
 */
import type { SymmetryInput } from "./symmetry";

/** One part: its atoms by their places in the whole, in the whole's order, and the part alone, its atoms by their places in it. */
export type Part<I extends SymmetryInput> = { atoms: number[]; own: I };

/**
 * The parts of `input`, each with what it holds of the whole - each atom and bond with all that is said of it, its axes, odd
 * cumulenes and arrangements - in the order of their first atoms. What joins two atoms into one part is a bond, a star and its pi
 * system, an axis, an odd cumulene, a metal and its donors. A structure in one part is given as it is.
 */
export function partsOf<I extends SymmetryInput>(input: I): Part<I>[] {
  const n = input.atoms.length;
  const root = Array.from({ length: n }, (_, i) => i);
  const find = (a: number): number => {
    while (root[a] !== a) a = root[a] = root[root[a]];
    return a;
  };
  const join = (atoms: readonly number[]) => atoms.forEach((a) => (root[find(a)] = find(atoms[0])));
  for (const b of input.bonds) join([b.a, b.b]);
  input.atoms.forEach((a, i) => a.pi && join([i, ...a.pi]));
  for (const x of [...(input.axes ?? []), ...(input.cumulated ?? [])]) join([...x.atoms, ...x.refs]);
  for (const x of input.arrangements ?? []) join([x.metal, ...x.pairs.flat()]);
  for (const x of input.shaped ?? []) join([x.metal, ...x.sites]);
  const parts = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const part = parts.get(find(i));
    if (part) part.push(i);
    else parts.set(find(i), [i]);
  }
  if (parts.size < 2) return n ? [{ atoms: Array.from({ length: n }, (_, i) => i), own: input }] : [];
  const place = new Array<number>(n);
  for (const atoms of parts.values()) atoms.forEach((a, k) => (place[a] = k));
  const at = (a: number) => (a < 0 ? a : place[a]);
  const two = ([p, q]: readonly [number, number]) => [at(p), at(q)] as const;
  // (each thing said of the whole, with the part it is of)
  const shared = <X>(all: readonly X[], of: (x: X) => number): Map<number, X[]> => {
    const by = new Map<number, X[]>();
    for (const x of all) {
      const k = find(of(x));
      const had = by.get(k);
      if (had) had.push(x);
      else by.set(k, [x]);
    }
    return by;
  };
  const bonds = shared(input.bonds, (b) => b.a);
  const axes = shared(input.axes ?? [], (x) => x.atoms[0]);
  const cumulated = shared(input.cumulated ?? [], (x) => x.atoms[0]);
  const arrangements = shared(input.arrangements ?? [], (x) => x.metal);
  const shaped = shared(input.shaped ?? [], (x) => x.metal);
  return [...parts].map(([k, atoms]) => ({
    atoms,
    own: {
      ...input,
      atoms: atoms.map((a) => {
        const { tetra, pi, ...rest } = input.atoms[a];
        return { ...rest, ...(tetra ? { tetra: { ...tetra, neighbours: tetra.neighbours.map(at) } } : {}), ...(pi ? { pi: pi.map(at) } : {}) };
      }),
      bonds: (bonds.get(k) ?? []).map(({ stereo, ...b }) => ({ ...b, a: at(b.a), b: at(b.b), ...(stereo ? { stereo: { ...stereo, refs: two(stereo.refs) } } : {}) })),
      axes: (axes.get(k) ?? []).map((x) => ({ ...x, atoms: two(x.atoms), refs: two(x.refs) })),
      cumulated: (cumulated.get(k) ?? []).map((x) => ({ ...x, atoms: two(x.atoms), refs: two(x.refs) })),
      arrangements: (arrangements.get(k) ?? []).map((x) => ({ ...x, metal: at(x.metal), pairs: x.pairs.map(two) })),
      ...(input.shaped ? { shaped: (shaped.get(k) ?? []).map((x) => ({ ...x, metal: at(x.metal), sites: x.sites.map(at) })) } : {}),
    },
  }));
}
