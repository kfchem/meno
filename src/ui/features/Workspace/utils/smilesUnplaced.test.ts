import { describe, expect, it } from "vitest";
import { centresStatingNothingDropped, smilesUnplaced } from "./smilesDrawn";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { identity } from "../../../../lib/chem/identity";

// A SMILES as it goes onto the page before the one door lays it out (`smilesUnplaced`, chem/fromSmiles `ownLaidOut`): what the reader
// reads, atom for atom - a configuration that states nothing left out, a plain H on a marked centre folded into it, its * an R.

/** The atoms whose configuration the SMILES keeps, by their places in it. */
const configured = (smiles: string) => centresStatingNothingDropped(smilesInput(smiles)).atoms.flatMap((a, i) => (a.tetra ? [i] : []));

describe("a configuration that states nothing", () => {
  it("is left out where two of its centre's groups are alike and the structure is written the same without it", () => {
    // (an isopropyl's CH: its two methyls)
    expect(configured("C[C@H](C)O")).toEqual([]);
    // ((2R,4R)-2,3,4-trihydroxypentanedioic acid: C3 between two R's; its C2 and C4 stay)
    expect(configured("OC(=O)[C@H](O)[C@H](O)[C@@H](O)C(=O)O")).toEqual([3, 7]);
    // (an atom that is no centre - a metal, whose groups are not surely tetrahedral; a CH2)
    expect(configured("Cl[Pd@-2](F)(Br)I")).toEqual([]);
    expect(configured("F[C@H]([H])Cl")).toEqual([]);
  });

  it("stays where it sets which isomer it is: a pseudoasymmetric C3, a spiro's hand, a ring's cis and trans, a centre of four unlike groups", () => {
    // ((2R,3s,4S): C3 between an R and an S, its arms mirror images)
    expect(configured("OC(=O)[C@H](O)[C@@H](O)[C@H](O)C(=O)O")).toEqual([3, 5, 7]);
    // (2,6-dimethylspiro[3.3]heptane: each carbon's two arms alike, both together its hand)
    expect(configured("C[C@H]1CC2(C1)C[C@@H](C)C2")).toEqual([1, 6]);
    // (cis,trans-1,3,5-trimethylcyclohexane: either like carbon alone states nothing, both together the isomer - all three stay)
    expect(configured("C[C@H]1C[C@H](C)C[C@H](C)C1")).toEqual([1, 3, 6]);
    expect(configured("F[C@H](Cl)Br")).toEqual([1]);
    // (a centre only an isotope makes one: its mass number tells two of its groups apart - as the drawing holds it)
    const kept = (smiles: string) => smilesUnplaced(smiles).input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
    expect(kept("C[C@H]([2H])CC")).toEqual([1]);
    expect(kept("[13CH3][C@H](C)CC")).toEqual([1]);
    // (two `*`, groups left open, told apart: a template numbers them, and the centre between states its hand)
    expect(kept("F[C@](*)(*)Cl")).toEqual([1]);
  });

  it("leaves the structure as the SMILES writes it", () => {
    for (const smiles of ["C[C@H](C)O", "OC(=O)[C@H](O)[C@H](O)[C@@H](O)C(=O)O", "C[C@H]1C[C@H](C)C[C@H](C)C1", "C[C@H]1CC2(C1)C[C@@H](C)C2"])
      expect(identity(centresStatingNothingDropped(smilesInput(smiles))).text, smiles).toBe(identity(smilesInput(smiles)).text);
  });
});

describe("a SMILES before it is laid out", () => {
  it("has every atom on one point, its ids from 1 in the SMILES's order, and its * an R", () => {
    const { model, input } = smilesUnplaced("*CC(=O)O*");
    expect(model.atoms.map((a) => [a.id, a.el, a.x, a.y])).toEqual([
      [1, "R", 0, 0],
      [2, "C", 0, 0],
      [3, "C", 0, 0],
      [4, "O", 0, 0],
      [5, "O", 0, 0],
      [6, "R", 0, 0],
    ]);
    expect(input.atoms.map((a) => a.el)).toEqual(["R", "C", "C", "O", "O", "R"]);
  });

  it("folds a plain H written on a marked centre into it, wherever it is written, its configuration kept", () => {
    for (const smiles of ["[H][C@](F)(Cl)Br", "F[C@]([H])(Cl)Br", "F[C@](Cl)([H])Br", "F[C@](Cl)(Br)[H]", "C[C@@]1([H])CCCC1O"]) {
      const { model, input, atoms } = smilesUnplaced(smiles);
      const h = smilesInput(smiles).atoms.findIndex((a) => a.el === "H");
      expect(atoms.includes(h), smiles).toBe(false);
      expect(model.atoms.some((a) => a.el === "H"), smiles).toBe(false);
      expect(input.atoms.filter((a) => a.tetra).map((a) => [a.hs, a.tetra!.neighbours[a.tetra!.neighbours.length - 1]]), smiles).toEqual([[1, -1]]);
      expect(identity(input).text, smiles).toBe(identity(smilesInput(smiles)).text);
    }
  });

  it("keeps an H as an atom where it is more than a centre's own: a 2H, an H on no marked centre, one a double bond is set by", () => {
    expect(smilesUnplaced("[2H][C@](F)(Cl)Br").model.atoms.map((a) => a.el)).toEqual(["H", "C", "F", "Cl", "Br"]);
    expect(smilesUnplaced("[H]C(F)(Cl)Br").model.atoms.map((a) => a.el)).toEqual(["H", "C", "F", "Cl", "Br"]);
    expect(smilesUnplaced("[H]/C(F)=C/F").model.atoms.map((a) => a.el)).toEqual(["H", "C", "F", "C", "F"]);
    // (a CH2 marked: no centre, its mark left out before any H is folded - both H's stay atoms)
    const twoH = smilesUnplaced("[H][C@]([H])(F)Cl");
    expect(twoH.model.atoms.map((a) => a.el)).toEqual(["H", "C", "H", "F", "Cl"]);
    expect(twoH.input.atoms.some((a) => a.tetra)).toBe(false);
  });
});
