/** What a SMILES hands the layout engine beside its atoms and bonds (./smilesInput). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "./smilesInput";

const sides = (smiles: string) => smilesInput(smiles).bonds.flatMap((b) => (b.stereo ? [b.stereo.cis] : []));

describe("the marks beside a double bond", () => {
  it("say cis or trans of a chain's double bond and of one in a ring of eight", () => {
    expect(sides("C/C=C/C")).toEqual([false]);
    expect(sides("C/C=C\\C")).toEqual([true]);
    expect(sides("C1CC/C=C\\CCC1")).toEqual([true]);
    expect(sides("C1CC/C=C/CCC1")).toEqual([false]);
  });

  it("say nothing of one in a ring of seven or fewer, which its ring holds: written cis, trans, or by a mark that is the next double bond's", () => {
    for (const smiles of ["C1C/C=C\\CC1", "C1C/C=C/CC1", "C1CC/C=C\\CC1", "C1/C=C/CC1"]) expect(sides(smiles), smiles).toEqual([]);
    // (a pyrroline's C=N, the mark on its N the double bond's outside the ring and the other a methyl's: that one kept, the ring's not, whichever way
    //  round the methyl's makes it)
    for (const smiles of ["C/C=C1/N=C(/C)CC1", "C/C=C1/N=C(\\C)CC1"]) expect(sides(smiles), smiles).toEqual([false]);
  });

  it("say it of an allyl's or an alkene's on a metal, which closes the only ring there is", () => {
    expect(sides("C/[CH]1=[CH]2/[CH2][Pd]12Cl")).toEqual([false]);
    expect(sides("C/[CH]1=[CH]2\\[CH2][Pd]12Cl")).toEqual([true]);
    // (not of one in a chelate's ring, which the drawing reads none in, nor of a cyclohexene's on it)
    expect(sides("C/C1=C/C(C)=O->[Pd](Cl)O1")).toEqual([]);
    expect(sides("C1C/[CH]2=[CH]3\\CC1.[Pd]23Cl")).toEqual([]);
  });
});
