/**
 * *Check structures* and the page read one drawing alike: of a known compound, however it is drawn - by lines, by labels on their bonds, with
 * a group held under a label, as a formula - the step's electrons are those of the formula the page gives it, which is the compound's.
 */
import { describe, expect, it } from "vitest";
import { elementOf } from "../../../../lib/chem/elements";
import { partFormula } from "../chem/formulasWritten";
import { labelsDrawnOut } from "../chem/identityOf";
import { formulaRead } from "../chem/nameLookup";
import { CASES } from "../chem/testdata/planarChiral";
import { contractToAbbreviation, createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { checked, overOf, readOf, type Checked } from "./checkStructures";

type Atom = Model["atoms"][number];

/** A drawing by hand, atom by atom: ids from 1, bonds from 1001. */
class Hand {
  atoms: Atom[] = [];
  bonds: Bond[] = [];
  at(el: string, x: number, y: number, more: Partial<Atom> = {}): number {
    this.atoms.push({ id: this.atoms.length + 1, x, y, r: 0.9, el, ...more });
    return this.atoms.length;
  }
  bond(a: number, b: number, order: Bond["order"] = 1, more: Partial<Bond> = {}): this {
    this.bonds.push({ id: 1001 + this.bonds.length, a, b, order, ...more });
    return this;
  }
  /** A ring of carbons round a point, its bonds of these orders. */
  ring(orders: readonly Bond["order"][], x: number, y: number): number[] {
    const n = orders.length;
    const ids = orders.map((_, i) => this.at("C", x + 1.3 * Math.cos((2 * Math.PI * i) / n), y + 0.5 * Math.sin((2 * Math.PI * i) / n)));
    orders.forEach((o, i) => this.bond(ids[i], ids[(i + 1) % n], o));
    return ids;
  }
  /** A line from a metal to each of these atoms. */
  lines(metal: number, ids: readonly number[], more: Partial<Bond> = {}): this {
    for (const i of ids) this.bond(metal, i, 1, more);
    return this;
  }
  /** Each of these atoms' label typed as the page takes it. */
  labelled(labels: Readonly<Record<number, string>>): Model {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.edit("draw", (d) => ({ ...d, model: this.model, nextId: 5000 }));
    for (const [id, label] of Object.entries(labels)) store.getState().writeLabel([Number(id)], label);
    return doc.getState().model;
  }
  get model(): Model {
    return { atoms: this.atoms, bonds: this.bonds };
  }
}

const CP: Bond["order"][] = [2, 1, 2, 1, 1];
/** Ferrocene, a line from the iron to each carbon, `on` its rings' first carbons a carbon each. */
const ferrocene = (on = 0): Hand => {
  const h = new Hand();
  const fe = h.at("Fe", 0, 0);
  const rings = [h.ring(CP, 0, 2), h.ring(CP, 0, -2)];
  for (const r of rings) h.lines(fe, r);
  for (let k = 0; k < on; k++) h.bond(rings[k][0], h.at("C", 2.8, k ? -2 : 2));
  return h;
};
/** A metal, atom 1, with each of these labels on it by a single bond. */
const metalWith = (el: string, labels: readonly string[]): Model => {
  const h = new Hand();
  h.at(el, 0, 0);
  labels.forEach((_, i) => h.bond(1, h.at("C", 1.5 * Math.cos((2 * Math.PI * i) / labels.length), 1.5 * Math.sin((2 * Math.PI * i) / labels.length))));
  return h.labelled(Object.fromEntries(labels.map((l, i) => [i + 2, l])));
};
/** A label typed alone. */
const alone = (label: string): Model => {
  const h = new Hand();
  h.at("C", 0, 0);
  return h.labelled({ 1: label });
};
/** Platinum with a line to each carbon of a C=C, a phenyl's label on each: on one side of it, or across. */
const stilbene = (across: boolean): Model => {
  const h = new Hand();
  const pt = h.at("Pt", 0, 0);
  const [p, q] = [h.at("C", -0.75, 1.8), h.at("C", 0.75, 1.8)];
  h.bond(p, q, 2).lines(pt, [p, q]);
  h.bond(p, h.at("C", -1.5, 3.1)).bond(q, h.at("C", 1.5, across ? 0.5 : 3.1));
  return h.labelled({ 4: "Ph", 5: "Ph" });
};
/** `model`'s atoms `ids` held under the label `label`. */
const held = (model: Model, ids: readonly number[], label: string): Model => {
  const { model: contracted } = contractToAbbreviation({ ...emptyWorkspaceDocument(), model, nextId: 5000 }, new Set(ids), label);
  expect(contracted.atoms.find((a) => a.el === label)?.abbrev?.atoms).toHaveLength(ids.length);
  return contracted;
};

/** The electrons of a formula, by its elements' numbers and its charge, written as the page writes it ("Cl8Re2 2-"). */
const electronsOf = (formula: string): number => {
  const { counts, charge } = formulaRead(formula.replace(/ (\d+)([+-])$/, "$2$1"))!;
  return [...counts].reduce((n, [el, k]) => n + elementOf(el)!.number * k, 0) - charge;
};

const kept: Checked = { as: "drawn" };
const untold = (el: string): Checked => ({ as: "drawn", untold: [el] });
const odd = (el: string): Checked => ({ as: "drawn", odd: [el] });
const parts = (n: number): Checked => ({ aside: `${n} parts (a salt, an adduct, or a mixture)`, kind: "parts" });

/** Each compound, how it is drawn, its formula, and what the step says of it: Ti(IV) and Zr(IV) are d0 and platinum with an alkene alone d10, no electron unpaired. */
const KNOWN: [string, () => Model, string, Checked][] = [
  ["ferrocene, by lines", () => ferrocene().model, "C10H10Fe", untold("Fe")],
  ["ferrocene, its rings typed Cp", () => metalWith("Fe", ["Cp", "Cp"]), "C10H10Fe", untold("Fe")],
  ["ferrocene, as a formula", () => alone("Cp2Fe"), "C10H10Fe", untold("Fe")],
  ["1,1'-bis(diphenylphosphino)ferrocene", () => ferrocene(2).labelled({ 12: "PPh2", 13: "PPh2" }), "C34H28FeP2", untold("Fe")],
  ["ferrocenecarbaldehyde", () => ferrocene(1).labelled({ 12: "CHO" }), "C11H10FeO", untold("Fe")],
  ["titanocene dichloride", () => metalWith("Ti", ["Cp", "Cp", "Cl", "Cl"]), "C10H10Cl2Ti", kept],
  ["dimethylzirconocene", () => metalWith("Zr", ["Cp", "Cp", "Me", "Me"]), "C12H16Zr", kept],
  ["cobaltocene", () => metalWith("Co", ["Cp", "Cp"]), "C10H10Co", odd("Co")],
  ["chloro(pentamethylcyclopentadienyl)(1,5-cyclooctadiene)ruthenium", () => metalWith("Ru", ["Cp*", "cod", "Cl"]), "C18H27ClRu", untold("Ru")],
  ["tricarbonyl(cyclopentadienyl)manganese", () => metalWith("Mn", ["Cp", "CO", "CO", "CO"]), "C8H5MnO3", untold("Mn")],
  ["chloro(allyl)(triphenylphosphine)palladium", () => metalWith("Pd", ["allyl", "Cl", "PPh3"]), "C21H20ClPPd", untold("Pd")],
  ["tetrakis(triphenylphosphine)palladium, as a formula", () => alone("Pd(PPh3)4"), "C72H60P4Pd", kept],
  ["dichloro(1,5-cyclooctadiene)platinum", () => metalWith("Pt", ["cod", "Cl", "Cl"]), "C8H12Cl2Pt", untold("Pt")],
  ["octachlorodirhenate, its quadruple bond", () => drawnFromSmiles("Cl[Re-](Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl"), "Cl8Re2 2-", untold("Re")],
  ["dimolybdenum tetraacetate, as a formula", () => alone("Mo2(OAc)4"), "C8H12Mo2O8", untold("Mo")],
  ["trans-stilbene on platinum, by lines", () => stilbene(true), "C14H12Pt", kept],
  ["diphenylacetylene on platinum, by lines", () => stilbene(false), "C14H10Pt", { ...untold("Pt"), alkyne: true }],
  ["trans-dichlorobis(triphenylphosphine)palladium", () => metalWith("Pd", ["PPh3", "Cl", "PPh3", "Cl"]), "C36H30Cl2P2Pd", kept],
  ["butyllithium, typed on lithium", () => metalWith("Li", ["n-Bu"]), "C4H9Li", kept],
  ["phenylmagnesium bromide", () => metalWith("Mg", ["Ph", "Br"]), "C6H5BrMg", kept],
  ["trimethylaluminium's dimer, as a formula", () => alone("Al2Me6"), "C6H18Al2", kept],
  ["sodium hydride, as a formula", () => alone("NaH"), "HNa", parts(2)],
  ["tetrakis(acetonitrile)copper hexafluorophosphate, as a formula", () => alone("[Cu(MeCN)4]PF6"), "C8H12CuF6N4P", parts(2)],
];

describe("Check structures reads a drawing as the page does", () => {
  it.each(KNOWN)("%s: the electrons of the page's formula, which is the compound's", (_, drawn, known, said) => {
    const model = drawn();
    expect(partFormula(labelsDrawnOut(model))).toBe(known);
    const read = readOf(model);
    expect(read.pieces.reduce((n, p) => n + p.electrons!, 0)).toBe(electronsOf(known));
    expect(overOf(model)).toEqual([]);
    expect(checked(read, new Set())).toEqual(said);
  }, 60_000);

  it("a ring whose two faces are unlike, on a metal, has the hydrogens of the page's formula, whatever wedge says its hand", () => {
    for (const [name, smiles] of CASES) {
      const model = drawnFromSmiles(smiles);
      const read = readOf(model);
      expect(read.pieces.reduce((n, p) => n + p.electrons!, 0), name).toBe(electronsOf(partFormula(labelsDrawnOut(model))));
      expect([overOf(model), read.pieces.flatMap((p) => p.unpaired)], name).toEqual([[], []]);
    }
  }, 60_000);

  it("a group held under a label is what it holds, a ring on a metal and a C=C on one too", () => {
    const acyl = ferrocene(1).bond(12, 13, 2);
    acyl.at("O", 3.5, 3.2);
    acyl.bond(12, acyl.at("C", 3.5, 0.8));
    const said = (m: Model) => {
      const read = readOf(m);
      return [read.pieces.map((p) => p.electrons), overOf(m), checked(read, new Set())];
    };
    // (acetylferrocene, its acetyl held, and its ferrocenyl)
    const drawn = acyl.model;
    expect(said(drawn)).toEqual([[electronsOf("C12H12FeO")], [], untold("Fe")]);
    expect(said(held(drawn, [12, 13, 14], "acetyl here"))).toEqual(said(drawn));
    expect(said(held(drawn, Array.from({ length: 11 }, (_, i) => i + 1), "Fc here"))).toEqual(said(drawn));
    // (an alkene and an alkyne on platinum on a chain, their C=C held as they were drawn)
    for (const across of [true, false]) {
      const h = new Hand();
      const pt = h.at("Pt", 0, 0);
      const [p, q] = [h.at("C", -0.75, 1.8), h.at("C", 0.75, 1.8)];
      h.bond(p, q, 2).lines(pt, [p, q]);
      h.bond(p, h.at("C", -1.5, 3.1)).bond(q, h.at("C", 1.5, across ? 0.5 : 3.1));
      h.bond(5, h.at("O", 3, across ? 0.5 : 3.1));
      expect(said(h.model)).toEqual([[electronsOf(across ? "C4H8OPt" : "C4H6OPt")], [], across ? kept : { ...untold("Pt"), alkyne: true }]);
      expect(said(held(h.model, [1, 2, 3, 4, 5], "Pt here"))).toEqual(said(h.model));
    }
  });
});
