import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import type { ChemGraph } from "./graph";
import { ringAxesOf } from "./ringAxis";

// A lone six-ring standing on its axis (./ringAxis): known answers worked out by hand - the ring the parent, the one pair of opposite ring
// atoms that both carry a group, the end on top (an acyl carbon's end, else the end with less hanging from it), the ring atom whose group
// is the principal one off the axis - atoms by their place in the SMILES.

const axesIn = (g: ChemGraph) => ringAxesOf(g, factsOf(g)).map(({ ends, top, right }) => ({ ends, top, right }));
const axes = (smiles: string) => axesIn(fromSmiles(smiles));

describe("a lone six-ring's axis, its top end and the side of its principal group", () => {
  it("menthol: the methyl's carbon on top, the isopropyl's below, the OH's carbon to the right", () => {
    // C[C@@H]1CC[C@H]([C@@H](C1)O)C(C)C: 1 to 6 the ring, 0 the methyl on 1, 8 the isopropyl on 4, 7 the OH on 5
    expect(axes("C[C@@H]1CC[C@H]([C@@H](C1)O)C(C)C")).toEqual([{ ends: [1, 4], top: 1, right: 5 }]);
  });

  it("shikimic acid: the carboxyl's carbon on top, the OH across from it below; its principal group on the axis, no side", () => {
    // C1[C@H]([C@@H]([C@@H](C=C1C(=O)O)O)O)O: 0 to 5 the ring, 6 the carboxyl's carbon on 5, 10 the OH on 2
    expect(axes("C1[C@H]([C@@H]([C@@H](C=C1C(=O)O)O)O)O")).toEqual([{ ends: [5, 2], top: 5, right: null }]);
  });

  it("limonene and carvone: the methyl on top, the isopropenyl below; carvone's ring C=O to the right", () => {
    // CC1=CC[C@@H](CC1)C(C)=C: 1 to 6 the ring, the methyl on 1, the isopropenyl on 4
    expect(axes("CC1=CC[C@@H](CC1)C(C)=C")).toEqual([{ ends: [1, 4], top: 1, right: null }]);
    // CC1=CC[C@H](CC1=O)C(C)=C: 1 to 6 the ring, 6 the ring's C=O carbon
    expect(axes("CC1=CC[C@H](CC1=O)C(C)=C")).toEqual([{ ends: [1, 4], top: 1, right: 6 }]);
  });

  it("an acyl carbon's end on top before the lighter end: p-toluic acid's carboxyl over its methyl; a ring C=O's end too", () => {
    // Cc1ccc(cc1)C(=O)O: 1 to 6 the ring, the methyl on 1, the carboxyl on 4
    expect(axes("Cc1ccc(cc1)C(=O)O")).toEqual([{ ends: [4, 1], top: 4, right: null }]);
    // 4-ethylcyclohexanone, CCC1CCC(=O)CC1: 2 to 7 the ring, 5 the C=O carbon
    expect(axes("CCC1CCC(=O)CC1")).toEqual([{ ends: [5, 2], top: 5, right: null }]);
  });

  it("else the end with less hanging from it on top: 4-tert-butylcyclohexanol's OH over its tert-butyl; an aniline's NH2, on the ring by its N, over an ethyl", () => {
    // CC(C)(C)C1CCC(O)CC1: 4 to 10 the ring (4, 5, 6, 7, 9, 10), 8 the OH on 7
    expect(axes("CC(C)(C)C1CCC(O)CC1")).toEqual([{ ends: [7, 4], top: 7, right: null }]);
    // CCc1ccc(N)cc1: 2 to 8 the ring, 6 the NH2 on 5
    expect(axes("CCc1ccc(N)cc1")).toEqual([{ ends: [5, 2], top: 5, right: null }]);
  });

  it("either end where the two are alike: p-xylene, hydroquinone, 1,4-benzoquinone, a 1,4-dimethylpiperazine", () => {
    for (const smiles of ["Cc1ccc(C)cc1", "Oc1ccc(O)cc1", "O=C1C=CC(=O)C=C1", "CN1CCN(C)CC1"]) {
      expect(axes(smiles).map((x) => x.top), smiles).toEqual([null]);
    }
  });

  it("none where a chain is the parent: ibuprofen's acid, paracetamol's amide, capsaicin's amide, an ester of the ring's O", () => {
    for (const smiles of [
      "CC(C)CC1=CC=C(C=C1)C(C)C(=O)O",
      "CC(=O)NC1=CC=C(C=C1)O",
      "CC(C)/C=C/CCCCC(=O)NCC1=CC(=C(C=C1)O)OC",
      "CC(=O)OC1CCC(C)CC1",
    ]) {
      expect(axes(smiles), smiles).toEqual([]);
    }
  });

  it("none without one pair of opposite atoms both carrying a group, or without a lone six-ring", () => {
    for (const smiles of [
      // salicylic acid (its groups side by side), cyclohexanecarboxylic acid (one group), 1,2,4,5-tetramethylbenzene (two pairs)
      "OC(=O)c1ccccc1O",
      "OC(=O)C1CCCCC1",
      "Cc1cc(C)c(C)cc1C",
      // a five-ring, a fused system, two ring systems on one bond
      "CC1CCC(C)C1",
      "Cc1ccc(C)c2CCCCc12",
      "Cc1ccc(cc1)-c1ccccc1",
    ]) {
      expect(axes(smiles), smiles).toEqual([]);
    }
  });

  it("one axis for each piece that has one", () => {
    // (atoms 0 to 9 the toluic acid, its carboxyl on 4; 10 to 18 the cyclohexanecarboxylic acid, none; 19 to 29 the butylcyclohexanol, its OH on 26)
    expect(axes("Cc1ccc(cc1)C(=O)O.OC(=O)C1CCCCC1.CC(C)(C)C1CCC(O)CC1").map((x) => x.top)).toEqual([4, 26]);
  });

  it("whatever the order of the atoms: the same axis", () => {
    const g = fromSmiles("C[C@@H]1CC[C@H]([C@@H](C1)O)C(C)C");
    const n = g.atoms.length;
    const to = (a: number) => n - 1 - a;
    const reversed: ChemGraph = {
      atoms: [...g.atoms].reverse().map(({ el, charge, hs }) => ({ el, charge, hs })),
      bonds: g.bonds.map((b) => ({ a: to(b.a), b: to(b.b), order: b.order })),
    };
    const [x] = axesIn(g);
    expect(axesIn(reversed)).toEqual([{ ends: [to(x.ends[0]), to(x.ends[1])], top: to(x.top!), right: to(x.right!) }]);
  });
});
