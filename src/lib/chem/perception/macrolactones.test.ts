import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import { lactoneNamedFrom } from "./lactoneNamed";
import { macrolactonesOf } from "./macrolactones";

// The macrolactones and their numbering (./macrolactones): known answers worked out by hand from the SMILES - a ring of twelve or more
// with an ester in it, numbered from the ester's carbonyl carbon as C-1 away from its ring O - atoms by their place in the SMILES.

const read = (smiles: string) => {
  const g = fromSmiles(smiles);
  return macrolactonesOf(g, factsOf(g));
};

/** Each macrolactone as its ring's size and its lactones' [C-1, the ring O, C-2, the last atom numbered]. */
const summed = (smiles: string) => read(smiles).map((m) => [m.ring.length, m.lactones.map((l) => [l.carbonyl, l.oxygen, l.numbered[1], l.numbered[l.numbered.length - 1]])]);

describe("the macrolactones of a structure, each numbered from its ester's carbonyl carbon", () => {
  it("oxacyclododecan-2-one, the smallest ring taken: 1 C-1, 12 the ring O, 2 C-2", () => {
    // O=C1CCCCCCCCCCO1: 1 the carbonyl carbon, 2 to 11 the ring's carbons, 12 the ring O
    expect(summed("O=C1CCCCCCCCCCO1")).toEqual([[12, [[1, 12, 2, 12]]]]);
    const [m] = read("O=C1CCCCCCCCCCO1");
    expect(m.lactones[0].numbered).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("a ring of eleven or fewer is no macrolactone", () => {
    expect(read("O=C1CCCCCCCCCO1")).toEqual([]);
    expect(read("O=C1CCCCO1")).toEqual([]);
  });

  it("the numbering runs away from the ring O whichever way the SMILES writes the ring", () => {
    // O1CCCCCCCCCCC1=O: 0 the ring O, 1 to 10 the ring's carbons, 11 the carbonyl carbon - C-2 is 10, the O last
    const [m] = read("O1CCCCCCCCCCC1=O");
    expect(m.lactones[0].numbered).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it("erythromycin: 15 C-1, 17 the ring O, 14 C-2", () => {
    const erythromycin =
      "CC[C@@H]1[C@@]([C@@H]([C@H](C(=O)[C@@H](C[C@@]([C@@H]([C@H]([C@@H]([C@H](C(=O)O1)C)O[C@H]2C[C@@]([C@H]([C@@H](O2)C)O)(C)OC)C)O[C@H]3[C@@H]([C@H](C[C@H](O3)C)N(C)C)O)(C)O)C)C)O)(C)O";
    expect(summed(erythromycin)).toEqual([[14, [[15, 17, 14, 17]]]]);
  });

  it("an amide in the ring as well leaves the ester the lactone: sirolimus, 28 C-1, 27 the ring O, 30 C-2 (the pipecolate's alpha carbon)", () => {
    const sirolimus =
      "C[C@@H]1CC[C@H]2C[C@@H](/C(=C/C=C/C=C/[C@H](C[C@H](C(=O)[C@@H]([C@@H](/C(=C/[C@H](C(=O)C[C@H](OC(=O)[C@@H]3CCCCN3C(=O)C(=O)[C@@]1(O2)O)[C@H](C)C[C@@H]4CC[C@H]([C@@H](C4)OC)O)C)/C)O)OC)C)C)/C)OC";
    expect(summed(sirolimus)).toEqual([[29, [[28, 27, 30, 27]]]]);
  });

  it("a macrodiolide: its ring numbered from each of its two esters", () => {
    // O=C1CCCCCOC(=O)CCCCCCCO1: 1 and 8 the carbonyl carbons, 17 and 7 their ring O
    expect(summed("O=C1CCCCCOC(=O)CCCCCCCO1")).toEqual([
      [
        16,
        [
          [1, 17, 2, 17],
          [8, 7, 10, 7],
        ],
      ],
    ]);
  });

  it("the lactone a ring is numbered from: the only one; of a macrodiolide's two, the one its name numbers from, whichever way it is written", () => {
    // 1,8-dioxacyclohexadecane-2,9-dione - its ring O 1 and 8, its carbonyl carbons 2 and 9, not 1 and 10 nor 7 and 16 - written from
    // each end: O=C1CCCCCOC(=O)CCCCCCCO1 (the lactone named from: its carbonyl carbon 1, its ring O 17, five CH2 on to the other ring O)
    // and O=C1CCCCCCCOC(=O)CCCCCO1 (10 and 9)
    const named = (smiles: string) => {
      const g = fromSmiles(smiles);
      const l = lactoneNamedFrom(g, macrolactonesOf(g, factsOf(g))[0]);
      return l && [l.carbonyl, l.oxygen];
    };
    expect(named("O=C1CCCCCOC(=O)CCCCCCCO1")).toEqual([1, 17]);
    expect(named("O=C1CCCCCCCOC(=O)CCCCCO1")).toEqual([10, 9]);
    expect(named("O=C1CCCCCCCCCCO1")).toEqual([1, 12]);
    // (1,9-dioxacyclohexadecane-2,10-dione: its two lactones alike, numbered from neither by a rule - the caller chooses)
    expect(named("O=C1CCCCCCOC(=O)CCCCCCO1")).toBeUndefined();
  });

  it("no ester in the ring: an ester on it, a lactam, a ring ketone beside a ring O's neighbour", () => {
    // (cyclododecyl acetate; methyl cyclododecanecarboxylate; azacyclotridecan-2-one; oxacyclotridecan-3-one)
    expect(read("CC(=O)OC1CCCCCCCCCCC1")).toEqual([]);
    expect(read("COC(=O)C1CCCCCCCCCCC1")).toEqual([]);
    expect(read("O=C1CCCCCCCCCCCN1")).toEqual([]);
    expect(read("O=C1COCCCCCCCCCC1")).toEqual([]);
  });
});
