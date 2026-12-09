import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import { backboneOnward } from "./residues";

// The backbone carried on at an alpha carbon (./residues): known answers worked out by hand, atoms by their place in the SMILES.

function onward(smiles: string, a: number, from: number, among: number[]): number | null {
  const g = fromSmiles(smiles);
  return backboneOnward(g, factsOf(g).acyls, a, from, among);
}

describe("the backbone at an alpha carbon", () => {
  // Ala-Gly: C0 C1(alpha) N2 C3(=O4) N5 C6(alpha) C7(=O8) O9
  const alaGly = "CC(N)C(=O)NCC(=O)O";

  it("carries on from the N to the carbonyl carbon, past the side chain", () => {
    expect(onward(alaGly, 1, 2, [0, 3])).toBe(3);
    expect(onward(alaGly, 6, 5, [7])).toBe(7);
  });

  it("carries on from the carbonyl carbon to the N", () => {
    expect(onward(alaGly, 1, 3, [0, 2])).toBe(2);
  });

  it("knows no residue reached from its side chain, and none at an atom that is no carbon", () => {
    expect(onward(alaGly, 1, 0, [2, 3])).toBe(null);
    expect(onward(alaGly, 5, 3, [6])).toBe(null);
  });

  it("takes an ester's or an acid's carbonyl carbon as an amide's, and a ketone's as none", () => {
    // alanine methyl ester: C0 C1 N2 C3(=O4) O5 C6
    expect(onward("CC(N)C(=O)OC", 1, 2, [0, 3])).toBe(3);
    // 3-aminobutan-2-one: C0 C1 N2 C3(=O4) C5
    expect(onward("CC(N)C(=O)C", 1, 2, [0, 3])).toBe(null);
    expect(onward("CC(N)C(=O)C", 1, 3, [0, 2])).toBe(null);
  });

  it("takes the first of those asked where two would do", () => {
    // aminomalonic acid: N0 C1(C2(=O3)O4)C5(=O6)O7 - from the N, two acid carbonyls; the first asked
    expect(onward("NC(C(=O)O)C(=O)O", 1, 0, [5, 2])).toBe(5);
    expect(onward("NC(C(=O)O)C(=O)O", 1, 0, [2, 5])).toBe(2);
  });
});
