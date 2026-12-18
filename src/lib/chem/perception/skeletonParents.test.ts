import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import type { ChemGraph } from "./graph";
import { SKELETON_PARENTS, skeletonParentsOf, type SkeletonParent } from "./skeletonParents";

// The parent skeletons of a structure (./skeletonParents): known answers numbered by hand from each parent's own numbering, atoms by
// their place in the SMILES.

const skeletonsOf = (g: ChemGraph) => skeletonParentsOf(g, factsOf(g));
const skeletonsIn = (smiles: string) => skeletonsOf(fromSmiles(smiles));

/**
 * Each parent: a structure with its skeleton and a derivative of it, the structure's atom at each locant (the derivative's the same),
 * how the skeleton lies there as atoms of it, and two of its atoms the parent does not bond.
 */
type Known = {
  parent: string;
  smiles: string;
  derivative: string;
  /** What makes the derivative another compound. */
  change: string;
  at: Record<string, number>;
  lies: { left: number[]; right: number[]; rise: number; below: number[] };
  across: [number, number];
};

const KNOWN: Known[] = [
  // ingenol: C0 C-19, C1 C-11, C2 C-12, C3 C-13, C4 C-14, C5 C-15 (C6, C7 its methyls), C8 C-8, C9 C-7, C10 C-6 (C24 C-20), C11 C-5,
  // C12 C-4, C13 C-10, C14 C-9 (O15), C16 C-1, C17 C-2 (C20), C18 C-3 (O19); ingenol 3-angelate the same, its angelate after O19.
  // Across: C-2 to C-11.
  {
    parent: "ingenane",
    smiles: "C[C@@H]1C[C@@H]2[C@@H](C2(C)C)[C@@H]3C=C([C@H]([C@]4([C@@]1(C3=O)C=C([C@@H]4O)C)O)O)CO",
    derivative: "C[C@@H]1C[C@@H]2[C@@H](C2(C)C)[C@@H]3C=C([C@H]([C@]4([C@@]1(C3=O)C=C([C@@H]4OC(=O)/C(C)=C\\C)C)O)O)CO",
    change: "an ester on its 3-OH",
    at: { 1: 16, 2: 17, 3: 18, 4: 12, 5: 11, 6: 10, 7: 9, 8: 8, 9: 14, 10: 13, 11: 1, 12: 2, 13: 3, 14: 4, 15: 5 },
    lies: { left: [16, 17, 18, 12, 13], right: [3, 4, 5], rise: 35, below: [11, 10, 9] },
    across: [17, 1],
  },
  // saxitoxin: C0 C-11, C1 C-10, N2 N-3, C3 C-2 (N20), N4 N-1, C5 C-6 (C15 C-13, the carbamate on it), C6 C-5, C7 C-4, C8 C-12 (O9,
  // O10), N11 N-9, C12 C-8 (N14), N13 N-7; decarbamoylsaxitoxin the same, an OH on C15. Across: C-2 to C-12.
  {
    parent: "saxitoxin",
    smiles: "C1CN2C(=N[C@H]([C@H]3[C@]2(C1(O)O)NC(=N3)N)COC(=O)N)N",
    derivative: "C1CN2C(=N[C@H]([C@H]3[C@]2(C1(O)O)NC(=N3)N)CO)N",
    change: "its carbamate taken off",
    at: { 1: 4, 2: 3, 3: 2, 4: 7, 5: 6, 6: 5, 7: 13, 8: 12, 9: 11, 10: 1, 11: 0, 12: 8 },
    lies: { left: [4, 3, 2, 7, 6, 5], right: [7, 6, 13, 12, 11], rise: 0, below: [1, 0, 8] },
    across: [3, 8],
  },
  // artemisinin: C0 on C-6, C1 C-6, C2 C-7, C3 C-8, C4 C-8a, C5 C-9 (C19), C6 C-10 (O7), O8 O-11, C9 C-12, C10 C-12a, C11 C-5a, C12 C-5,
  // C13 C-4, C14 C-3 (C18), O15 O-13, O16 O-2, O17 O-1; dihydroartemisinin the same, C6 a lactol's carbon. Across: C-4 to C-6.
  {
    parent: "artemisinin",
    smiles: "C[C@@H]1CC[C@H]2[C@H](C(=O)O[C@H]3[C@@]24[C@H]1CC[C@](O3)(OO4)C)C",
    derivative: "C[C@@H]1CC[C@H]2[C@H](C(O)O[C@H]3[C@@]24[C@H]1CC[C@](O3)(OO4)C)C",
    change: "its lactone a lactol",
    at: { 1: 17, 2: 16, 3: 14, 4: 13, 5: 12, "5a": 11, 6: 1, 7: 2, 8: 3, "8a": 4, 9: 5, 10: 6, 11: 8, 12: 9, "12a": 10, 13: 15 },
    lies: { left: [17, 16, 14, 15], right: [11, 1, 2, 3, 4, 10], rise: 0, below: [5, 6, 8] },
    across: [13, 1],
  },
  // gibberellic acid: C0 C-18, C1 C-4, C2 C-3 (O24), C3 C-2, C4 C-1, C5 C-10 (O21), C6 C-5, C7 C-6 (C18 C-7, the carboxyl), C8 C-8,
  // C9 C-9, C10 C-11, C11 C-12, C12 C-13 (O17), C13 C-14, C14 C-16 (C15 C-17), C16 C-15, C22 C-19; gibberellin A1 the same, C-1 and C-2
  // saturated. Across: C-1 to C-11.
  {
    parent: "gibberellane",
    smiles: "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O",
    derivative: "C[C@@]12[C@H](CC[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O",
    change: "its C-1 to C-2 double bond saturated",
    at: { 1: 4, 2: 3, 3: 2, 4: 1, 5: 6, 6: 7, 8: 8, 9: 9, 10: 5, 11: 10, 12: 11, 13: 12, 14: 13, 15: 16, 16: 14 },
    lies: { left: [6, 5], right: [8, 9, 10, 11, 12, 13], rise: 25, below: [7] },
    across: [4, 10],
  },
];

describe("the parent skeletons of a structure", () => {
  it.each(KNOWN.map((k) => [k.parent, k] as const))("%s: its skeleton found once, every atom at its locant, and how it lies there", (_p, k) => {
    const found = skeletonsIn(k.smiles);
    expect(found.map((s) => s.name)).toEqual([k.parent]);
    expect(Object.fromEntries(found[0].at)).toEqual(Object.fromEntries(Object.entries(k.at)));
    expect(found[0]).toMatchObject(k.lies);
  });

  it.each(KNOWN.map((k) => [k.parent, k.change, k] as const))("%s: a derivative, %s, at the same atoms", (_p, _c, k) => {
    const found = skeletonsIn(k.derivative);
    expect(found.map((s) => s.name)).toEqual([k.parent]);
    expect(Object.fromEntries(found[0].at)).toEqual(Object.fromEntries(Object.entries(k.at)));
  });

  it.each(KNOWN.map((k) => [k.parent, k] as const))("%s: whatever the order of the atoms, the same skeleton at the same locants, lying the same", (_p, k) => {
    const g = fromSmiles(k.smiles);
    const n = g.atoms.length;
    const to = (a: number) => n - 1 - a;
    const reversed: ChemGraph = {
      atoms: [...g.atoms].reverse().map(({ el, charge, hs }) => ({ el, charge, hs })),
      bonds: g.bonds.map((b) => ({ a: to(b.a), b: to(b.b), order: b.order })),
    };
    const [r] = skeletonsOf(reversed);
    expect(r.name).toBe(k.parent);
    expect(Object.fromEntries(r.at)).toEqual(Object.fromEntries(Object.entries(k.at).map(([l, a]) => [l, to(a)])));
    expect([r.left, r.right, r.below]).toEqual([k.lies.left.map(to), k.lies.right.map(to), k.lies.below.map(to)]);
  });

  it.each(KNOWN.map((k) => [k.parent, k] as const))("%s: none where a bond joins two of its atoms that the parent does not bond", (_p, k) => {
    const g = fromSmiles(k.smiles);
    const across: ChemGraph = { atoms: g.atoms, bonds: [...g.bonds, { a: k.across[0], b: k.across[1], order: 1 }] };
    expect(skeletonsOf(across)).toEqual([]);
  });

  it("none in a structure that only looks alike: phorbol, cholesterol, tetrodotoxin, morphine, paclitaxel, adamantane, camphor; saxitoxin with a C for its N-9", () => {
    for (const smiles of [
      "C[C@@H]1[C@H]([C@@]2([C@@H](C2(C)C)[C@H]3[C@]1([C@@H]4C=C(C(=O)[C@]4(CC(=C3)CO)O)C)O)O)O",
      "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C",
      "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O",
      "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O",
      "CC1=C2[C@H](C(=O)[C@@]3([C@H](C[C@@H]4[C@]([C@H]3[C@@H]([C@@](C2(C)C)(C[C@@H]1OC(=O)C)O)OC(=O)C)(CO4)OC(=O)C)O)C)OC(=O)C",
      "C1C2CC3CC1CC(C2)C3",
      "CC1(C2CCC1(C(=O)C2)C)C",
      "C1CN2C(=N[C@H]([C@H]3[C@]2(C1(O)O)CC(=N3)N)COC(=O)N)N",
    ]) {
      expect(skeletonsIn(smiles), smiles).toEqual([]);
    }
  });

  it("a skeleton a set of atoms has in more than one way is not given: which way would hang on the order of the atoms", () => {
    // (a parent made of one ring of six: benzene's ring has it twelve ways, so none is given)
    const ring: SkeletonParent = {
      name: "ring",
      atoms: ["1", "2", "3", "4", "5", "6"].map((locant) => ({ locant, el: "C" })),
      bonds: [["1", "2"], ["2", "3"], ["3", "4"], ["4", "5"], ["5", "6"], ["6", "1"]],
      lies: { left: ["1"], right: ["4"], rise: 0, below: ["2"] },
    };
    const g = fromSmiles("c1ccccc1");
    expect(skeletonParentsOf(g, factsOf(g), [ring])).toEqual([]);
    // (and the table's own skeletons each lie on their own atoms one way only)
    for (const p of SKELETON_PARENTS) {
      const index = new Map(p.atoms.map((a, i) => [a.locant, i]));
      const own: ChemGraph = {
        atoms: p.atoms.map((a) => ({ el: a.el, charge: 0, hs: 0 })),
        bonds: p.bonds.map(([u, v]) => ({ a: index.get(u)!, b: index.get(v)!, order: 1 })),
      };
      expect(skeletonParentsOf(own, factsOf(own), [p]).map((s) => s.name), p.name).toEqual([p.name]);
    }
  });

  it("each entry: its locants each once, its bonds between its own atoms, its parts of its own atoms, its rise a direction", () => {
    for (const p of SKELETON_PARENTS) {
      const locants = new Set(p.atoms.map((a) => a.locant));
      expect(locants.size, p.name).toBe(p.atoms.length);
      for (const [u, v] of p.bonds) expect(locants.has(u) && locants.has(v) && u !== v, `${p.name} ${u}-${v}`).toBe(true);
      for (const l of [...p.lies.left, ...p.lies.right, ...p.lies.below]) expect(locants.has(l), `${p.name} ${l}`).toBe(true);
      expect(Math.abs(p.lies.rise) <= 180, p.name).toBe(true);
    }
  });
});
