// A ligand bound to a metal face-on, typed as its label - Cp, Cp*, allyl, cod - is written, as SMILES and in a file, as the complex drawn by
// hand with a bond to each ligand's middle is: the same compound read back.
import { describe, expect, it } from "vitest";
import { identity } from "../../../../lib/chem/identity";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { forFlatReaders } from "./drawing";
import { drawnWritten, smilesToCopy } from "./drawnSmiles";
import { structureInputOf } from "./identityOf";
import { CP, FaceOnHand as Hand, metallocene, typed } from "./testdata/faceOnHand";

const compound = (m: Model) => identity(structureInputOf(m).input).text;
const bySmiles = (m: Model) => compound(drawnFromSmiles(smilesToCopy(m).smiles) as Model);
const opened = (m: Model) => {
  const read = moleculesToEditorModel(readMoleculesFromText(writeMolfile(forFlatReaders(m), { title: "x" }), "mol"));
  return read.model as Model;
};

/** A metal with these beside its ligands, each group by its label. */
const beside = (h: Hand, m: number, labels: readonly string[]): Model => {
  const ids = labels.map((_, i) => h.at("C", -3, i - 1));
  ids.forEach((id) => h.bond(m, id));
  return h.labelled(Object.fromEntries(ids.map((id, i) => [id, labels[i]])));
};
const oneRing = (el: string, labels: readonly string[], methyls: readonly number[] = []): Model => {
  const h = new Hand();
  const m = h.at(el, 0, 0);
  const ring = h.ring(m, CP, 2);
  h.bound(m, ring, "middle");
  methyls.forEach((k) => h.bond(ring[k], h.at("C", 5, k)));
  return beside(h, m, labels);
};
const allyl = (): Model => {
  const h = new Hand();
  const m = h.at("Pd", 0, 0);
  h.bound(m, h.chain(m, [2, 1], 2), "middle");
  return beside(h, m, ["Cl"]);
};
const cod = (): Model => {
  const h = new Hand();
  const m = h.at("Pt", 0, 0);
  const r = h.ring(m, [2, 1, 1, 1, 2, 1, 1, 1], 2);
  h.bound(m, [r[0], r[1]], "middle").bound(m, [r[4], r[5]], "middle");
  return beside(h, m, ["Cl", "Cl"]);
};
const ALL = [0, 1, 2, 3, 4];

/** What is typed, the same drawn with bonds to middles, and how many bonds its metal has in the SMILES. */
const COMPLEXES: [string, Model, Model, number][] = [
  ["ferrocene", typed("Fe", ["Cp", "Cp"]), metallocene("Fe", "middle"), 10],
  ["decamethylferrocene", typed("Fe", ["Cp*", "Cp*"]), metallocene("Fe", "middle", { methyls: [ALL, ALL] }), 10],
  ["CpMo(CO)3", typed("Mo", ["Cp", "CO", "CO", "CO"]), oneRing("Mo", ["CO", "CO", "CO"]), 8],
  ["(allyl)PdCl", typed("Pd", ["allyl", "Cl"]), allyl(), 4],
  ["(cod)PtCl2", typed("Pt", ["cod", "Cl", "Cl"]), cod(), 6],
  // (metals of groups 1, 2 and 14: magnesocene, cyclopentadienyllithium, and Cp* on Li, Mg and Sn)
  ["Cp2Mg", typed("Mg", ["Cp", "Cp"]), metallocene("Mg", "middle"), 10],
  ["CpLi", typed("Li", ["Cp"]), oneRing("Li", []), 5],
  ["Cp*Li", typed("Li", ["Cp*"]), oneRing("Li", [], ALL), 5],
  ["Cp*2Mg", typed("Mg", ["Cp*", "Cp*"]), metallocene("Mg", "middle", { methyls: [ALL, ALL] }), 10],
  ["Cp*2Sn", typed("Sn", ["Cp*", "Cp*"]), metallocene("Sn", "middle", { methyls: [ALL, ALL] }), 10],
];

describe("a ligand's label on a metal, written", () => {
  it.each(COMPLEXES)("%s: as SMILES, bound by all the atoms the ligand is bound by, in one piece, nothing left out", (_, label, drawn, bonds) => {
    const { smiles, left, why } = smilesToCopy(label);
    expect([left, smiles.includes("."), smiles.includes("*"), why]).toEqual([[], false, false, undefined]);
    const read = drawnFromSmiles(smiles) as Model;
    const metal = read.atoms.find((a) => ["Fe", "Mo", "Pd", "Pt", "Mg", "Li", "Sn"].includes(a.el))!.id;
    expect(read.bonds.filter((b) => b.a === metal || b.b === metal).reduce((n, b) => n + (b.endpoints?.length ?? 1), 0)).toBe(bonds);
    expect(bySmiles(label)).toBe(bySmiles(drawn));
    expect(compound(read)).toBe(compound(drawn));
  });

  it.each(COMPLEXES)("%s: in a file, bonded to the ligand's middle, and opened again the same compound", (_, label, drawn) => {
    expect(compound(opened(label))).toBe(compound(drawn));
    expect(bySmiles(opened(label))).toBe(bySmiles(drawn));
  });

  it.each(COMPLEXES)("%s: the same compound on the page", (_, label, drawn) => {
    expect(compound(label)).toBe(compound(drawn));
  });

  it("tells each atom of the text by the atom it is drawn in: the metal its own, a ligand's all their label's", () => {
    const m = typed("Fe", ["Cp", "Cp"]);
    const count = (id: number) => drawnWritten(m).order.filter((x) => x === id).length;
    expect(m.atoms.map((a) => [a.el, count(a.id)])).toEqual([["Fe", 1], ["Cp", 5], ["Cp", 5]]);
  });

  it("binds Cp by its ring on every metal of groups 1 and 2 but beryllium, as Cp* on any metal: one text but for the metal", () => {
    const on = (metal: string, label: string) => smilesToCopy(typed(metal, [label])).smiles.replace(`[${metal}]`, "[M]");
    for (const metal of ["Li", "Na", "K", "Rb", "Cs", "Mg", "Ca", "Sr", "Ba"]) expect([metal, on(metal, "Cp"), on(metal, "C5H5")]).toEqual([metal, "[M]1234C5[CH]1=[CH]2[CH]3=[CH]45", "[M]1234C5[CH]1=[CH]2[CH]3=[CH]45"]);
    for (const metal of ["Fe", "Li", "Mg", "Be", "Al", "Sn"]) expect([metal, on(metal, "Cp*")]).toEqual([metal, "[M]1234C5(C)C1(C)=C2(C)C3(C)=C45C"]);
    // (its odd electron the one it shares with the metal, in a file as in the text)
    for (const metal of ["Fe", "Li"]) for (const label of ["Cp", "Cp*"]) expect(writeMolfile(forFlatReaders(typed(metal, [label])), { title: "x" })).not.toMatch(/RAD/);
  });

  it("but by one carbon where the name does not say more: Cp on a metal of groups 13 to 15 and on beryllium, an allyl on magnesium or lithium", () => {
    for (const metal of ["Be", "Al", "Sn", "Pb", "Bi"]) expect(smilesToCopy(typed(metal, ["Cp"])).smiles).toBe(`[${metal}]C1C=CC=C1`);
    for (const metal of ["Mg", "Li"]) expect(smilesToCopy(typed(metal, ["allyl"])).smiles).toBe(`[${metal}]CC=C`);
  });

  it("off a metal the label is the group it names, by one bond", () => {
    expect(smilesToCopy(typed("C", ["Cp"])).smiles).toBe("CC1C=CC=C1");
    expect(smilesToCopy(typed("C", ["allyl"])).smiles).toBe("CCC=C");
  });
});
