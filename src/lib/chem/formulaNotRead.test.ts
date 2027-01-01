import { describe, expect, it } from "vitest";
import { formulaNotRead, formulaNotReadSaid } from "./formulaNotRead";

// What of a complex's formula Meno does not read; none for a SMILES, with a slip in it or not, nor for a name.
describe("formulaNotRead", () => {
  it("finds the part that is no ligand, ion, group or element", () => {
    expect(formulaNotRead("[Cp*RhXq2]2")).toEqual({ what: "Xq", at: 6, length: 2 });
    expect(formulaNotRead(" [Rh(codd)Cl]2")).toEqual({ what: "codd", at: 5, length: 4 });
    expect(formulaNotRead("Rh(foo)Cl2")).toEqual({ what: "foo", at: 3, length: 3 });
    expect(formulaNotReadSaid("[Cp*RhXq2]2")).toEqual({ said: "Meno does not read \u201cXq\u201d in this formula.", place: { at: 6, length: 2 } });
  });

  it("each part read: so said", () => {
    expect(formulaNotRead("[RhCp*Cl9]2")).toEqual({ what: null });
    expect(formulaNotReadSaid("[RhCp*Cl9]2")).toEqual({ said: "Meno reads each part of [RhCp*Cl9]2, but no compound of them together." });
  });

  it("is none for a SMILES or a name", () => {
    for (const t of ["CC(C", "Cq", "c1ccccc1Q", "C[Xx]C", "Cl[Rh](Cl)(Cl", "[Rh+3].[Cl-", "*C(C", "C1CC1*(", "c1ccccc1[Pd]Q", "CH3CH2OH", "NaCl", "bicyclo[2.2.1]heptn", "Rh", "Boc-Ala-OH", "10%", ""]) expect(formulaNotRead(t), t).toBeNull();
  });
});
