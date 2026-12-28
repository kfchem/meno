/**
 * A cage drawn in perspective, as the solid it is drawn from: for each ring system of a drawing that is bridged or a cage, its atoms those
 * that have a depth, the core's own solid of it (./embed) and the linear map that takes that solid to where its atoms are drawn
 * (perception/stereo/from2d `CageFit`), fitted - a cage may be drawn the way textbooks do rather than exactly as it is seen.
 *
 * It asks nothing of the layout: which solid a ring system is, is what the structure is. lib/layout/drawn fits the same solid the same way for
 * its own reading; that the two give one fit is kept by a test (src/ui/features/Workspace/projections/cageTip.test.ts).
 */
import { bridgedRings, isCage } from "../cages";
import { factsOf } from "../facts";
import { fitLinear, type CageFit, type CageFitter } from "../stereo/from2d";
import { canonicalRanks, symmetryClasses } from "../symmetry";
import { solidOf, type Order, type SolidMolecule } from "./embed";

type Vec3 = [number, number, number];

/**
 * A drawing's structure as its cages' solids are found from it: every atom a carbon, its H count and the configurations `held`, its bonds with
 * their orders - without each atom that has no depth in a ring system that has some. Such an atom was drawn later, a ring closed by hand over
 * a cage - an epoxide's O: the cage is fitted as it was before it, and its own atoms are read as they were.
 */
export function cagesDrawn(atoms: Parameters<CageFitter>[0], bonds: Parameters<CageFitter>[1], held: NonNullable<Parameters<CageFitter>[2]>) {
  const { ringSystems } = factsOf({ atoms: atoms.map((a) => ({ el: "C", hs: a.hs })), bonds: bonds.map(({ a, b, order }) => ({ a, b, order })) });
  const later = new Set(ringSystems.flatMap((sys) => (sys.atoms.some((a) => atoms[a].z != null) ? sys.atoms.filter((a) => atoms[a].z == null) : [])));
  // (a configuration held names its neighbours: one with such an atom among them is not held)
  const kept = (i: number) => held.has(i) && !held.get(i)!.neighbours.some((n) => later.has(n));
  return {
    atoms: atoms.map((a, i) => ({ el: "C", hs: a.hs, ...(kept(i) ? { tetra: held.get(i)! } : {}) })),
    bonds: bonds.filter(({ a, b }) => !later.has(a) && !later.has(b)).map(({ a, b, order }) => ({ a, b, order })),
  };
}

/** That structure (`cagesDrawn`) with what its solid is found from: its rings, its bonds by their atoms, how two of its atoms compare. */
function structureOf(atoms: Parameters<CageFitter>[0], bonds: Parameters<CageFitter>[1], held: NonNullable<Parameters<CageFitter>[2]>) {
  const graph = cagesDrawn(atoms, bonds, held);
  const facts = factsOf(graph);
  const bondIndex = new Map<string, number>();
  graph.bonds.forEach(({ a, b }, i) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (a !== b && !bondIndex.has(key)) bondIndex.set(key, i);
  });
  const mol: SolidMolecule = {
    el: graph.atoms.map((a) => a.el),
    bonds: graph.bonds,
    neighbours: facts.around.map((n) => [...n]),
    bondIndex,
    rings: facts.rings.map((r) => [...r]),
    ringsOf: facts.ringsAt.map((r) => [...r]),
    tetra: new Map(graph.atoms.flatMap((a, i) => (a.tetra ? [[i, a.tetra] as const] : []))),
    straight: new Set(),
  };
  // (two atoms compared by what the structure makes of them, never by their order in the list: their classes, then their canonical ranks)
  const classes = symmetryClasses(graph);
  let ranks: number[] | null = null;
  const same: Order = (p, q) => classes[p] - classes[q] || (p === q ? 0 : (ranks ??= canonicalRanks(graph))[p] - ranks[q]);
  return { mol, same, systems: facts.ringSystems };
}

/** The solid of each cage and bridged system of a drawing in perspective, fitted to it, by atom (this file's header). */
export const cageFits: CageFitter = (atoms, bonds, held = new Map()) => {
  const out = new Map<number, CageFit>();
  if (!atoms.some((a) => a.z != null)) return out;
  const { mol, same, systems } = structureOf(atoms, bonds, held);
  for (const sys of systems) {
    if (sys.atoms.length < 4 || sys.atoms.some((a) => atoms[a].z == null)) continue;
    // (rings only fused have no one solid - a decalin's may be two chairs or a chair and a twist-boat - and a lone ring needs none: each is
    //  read from its own bonds as drawn)
    if (!isCage(mol, sys) && !bridgedRings(sys.rings.map((r) => mol.rings[r]))) continue;
    const solid = solidOf(mol, sys.atoms, false, same);
    const from = sys.atoms.map((a) => solid.get(a)!);
    const to = sys.atoms.map((a): Vec3 => [atoms[a].x, atoms[a].y, atoms[a].z!]);
    const map = fitLinear(from, to);
    if (!map) continue;
    const mid = (ps: readonly Vec3[]) => [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k], 0) / ps.length) as Vec3;
    const [pf, pt] = [mid(from), mid(to)];
    const miss =
      from.reduce((sum, p, i) => {
        const m = map([p[0] - pf[0], p[1] - pf[1], p[2] - pf[2]]);
        const [dx, dy, dz] = [to[i][0] - pt[0] - m[0], to[i][1] - pt[1] - m[1], to[i][2] - pt[2] - m[2]];
        return sum + (dx * dx + dy * dy + dz * dz);
      }, 0) / from.length;
    const fit: CageFit = { solid, map, miss };
    for (const a of sys.atoms) out.set(a, fit);
  }
  return out;
};
