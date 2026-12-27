/**
 * Cp* typed on an atom that is no metal is the pentamethylcyclopentadienyl bound by one carbon, the sp3 one, which bears its methyl: one
 * structure in every place, the one drawn out by hand. On a metal it is bound by its ring. Each formula and each SMILES is by hand.
 */
import { describe, expect, it, vi } from "vitest";
import { smilesToCopy } from "./drawnSmiles";
import { labelsDrawnOut } from "./identityOf";
import type { Model } from "../store/types";
import { formulaByNumbers } from "./testdata/contractedBlock";
import { allExpanded, atom, drawnOut, filesOf, formulaOf, keyOf, tie } from "./testdata/labelPlaces";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

/** `label` bonded to an atom, or a label, `el`. */
const on = (el: string, label = "Cp*"): Model => ({ atoms: [atom(1, el, 0, 0), atom(2, label, 1.5, 0)], bonds: [tie(3, 1, 2)] });
const RING = "C1(C)C(C)=C(C)C(C)=C1C";

const CASES: [el: string, smiles: string, formula: string][] = [
  ["Si", `[SiH3]${RING}`, "C10H18Si"],
  // (hexamethylcyclopentadiene)
  ["C", `C${RING}`, "C11H18"],
  ["B", `B${RING}`, "C10H17B"],
  // (pentamethylcyclopentadiene itself)
  ["H", "CC1C(C)=C(C)C(C)=C1C", "C10H16"],
  ["Cl", `Cl${RING}`, "C10H15Cl"],
  ["P", `P${RING}`, "C10H17P"],
  ["SiMe3", `C[Si](C)(C)${RING}`, "C13H24Si"],
  ["Ph", `c1ccccc1C2(C)C(C)=C(C)C(C)=C2C`, "C16H20"],
  ["Bpin", `CC1(C)OB(OC1(C)C)C2(C)C(C)=C(C)C(C)=C2C`, "C16H27BO2"],
];

describe("Cp* on an atom that is no metal", () => {
  it.each(CASES)("%s: one structure, bound by the ring's sp3 carbon", (el, smiles, formula) => {
    for (const label of ["Cp*", "C5Me5"]) {
      const m = on(el, label);
      expect(formulaOf(m)).toBe(formula);
      const { smiles: copied, why } = smilesToCopy(m);
      expect([copied.includes("."), why]).toEqual([false, undefined]);
      const byHand = keyOf(drawnOut(smiles));
      // (an H drawn is a hydrogen of its carbon, as one not drawn)
      if (el !== "H") expect([keyOf(m), keyOf(drawnOut(copied)), keyOf(allExpanded(m))]).toEqual([byHand, byHand, byHand]);
      for (const [kind, file] of Object.entries(filesOf(m))) expect(formulaByNumbers(file), kind).toBe(formula);
      // (its bonded carbon has four carbons and the atom round it less one: the ring's two, the methyl and the atom)
      const out = labelsDrawnOut(m);
      const els = new Map(out.atoms.map((a) => [a.id, a.el]));
      const head = out.bonds.flatMap((b) => (b.a === 1 ? [b.b] : b.b === 1 ? [b.a] : [])).find((id) => out.bonds.filter((b) => b.a === id || b.b === id).length === 4 && els.get(id) === "C" && out.bonds.every((b) => (b.a !== id && b.b !== id) || b.order === 1));
      expect(head).toBeDefined();
    }
  });

  it("stays bound by its ring on a metal, and Cp by its CH on a silicon", () => {
    for (const metal of ["Fe", "Li", "Sn"]) expect(smilesToCopy(on(metal)).smiles).toBe(`[${metal}]1234C5(C)C1(C)=C2(C)C3(C)=C45C`);
    expect(formulaOf(on("SiMe3", "Cp"))).toBe("C8H14Si");
    expect(keyOf(on("SiMe3", "Cp"))).toBe(keyOf(drawnOut("C[Si](C)(C)C1C=CC=C1")));
  });

  it("is not taken for the group where the atom is not said: a metal's sign", () => {
    expect(labelsDrawnOut(on("M")).atoms.some((a) => a.el === "*")).toBe(true);
  });
});
