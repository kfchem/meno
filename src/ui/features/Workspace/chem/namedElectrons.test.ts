// A complex put down by its name has no unpaired electron its name does not say: the odd carbon of an allyl or a cyclopentadienyl bound to
// a metal face-on gives its electron to the bond, as one drawn by hand does. It is the compound drawn by hand, and is written out as that.
// A real radical keeps its mark.
import { describe, expect, it } from "vitest";
import { drawnAsSaid } from "../../../../lib/chem/abbreviationPlace";
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { emptyWorkspaceDocument, expandAbbreviation } from "../document";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { drawnHash } from "../workflow/entries";
import { undrawnHydrogens } from "./drawing";
import { measured } from "../../../../testing/timeouts";

const marked = (m: Model) => m.atoms.flatMap((a) => (a.radical ? [`${a.el}:${a.radical}`] : []));
const keyOf = (m: Model) => drawnHash(m, m.atoms.map((a) => a.id));
const hydrogens = (m: Model) => [...undrawnHydrogens(m).values()].reduce((n, h) => n + h, 0);
/** A label on a metal, or on another atom, drawn out there. */
const drawnOutOn = (el: string, label: string): Model =>
  expandAbbreviation(
    {
      ...emptyWorkspaceDocument(),
      model: { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el }, { id: 2, x: 1.8, y: 0, r: 0.9, el: label }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] },
      nextId: 4,
    },
    2,
  ).model;

const PPH2 = "P(c6ccccc6)c6ccccc6";
/** Each by its name, its hydrogens (two on an allyl's either end, one on every carbon of a ring but one that holds a group), and by hand as a SMILES. */
const NAMED: readonly [name: string, hydrogens: number, byHand?: string][] = [
  ["dppf", 28, `[CH]12=[CH]3[CH]4=[CH]5[C]1(${PPH2})[Fe]23451789[CH]%10=[CH]7[CH]8=[CH]9[C]1%10${PPH2}`],
  ["[Pd(allyl)Cl]2", 10, "[CH2]1->[Pd]23(<-[CH2]=[CH]1->2)Cl->[Pd]45(Cl->3)<-[CH2]=[CH]->4[CH2]->5"],
  ["Ni(allyl)2", 10],
  ["Pd(allyl)Cp", 10],
  ["Krische's catalyst", 36],
  ["(R)-Krische's catalyst", 36],
  ["(S)-Krische's catalyst", 36],
];

describe("a complex put down by its name", () => {
  it.each(NAMED)("%s has no unpaired electron, and every hydrogen it has", (name, count) => {
    const m = namedDrawn(name);
    expect([marked(m), hydrogens(m)]).toEqual([[], count]);
    expect(writeMolfile(m)).not.toMatch(/M {2}RAD| RAD=/);
  }, measured(3_200));

  it("is the compound drawn by hand", () => {
    for (const [name, , byHand] of NAMED) if (byHand) expect([name, keyOf(namedDrawn(name))]).toEqual([name, keyOf(drawnFromSmiles(byHand, "flat", true))]);
  });

  it("nor has a ring's label drawn out on its metal, or on a carbon, joined to it by one of its own; alone, it is the radical it says", () => {
    expect([marked(drawnOutOn("Fe", "Cp*")), hydrogens(drawnOutOn("Fe", "Cp*"))]).toEqual([[], 15]);
    // (its five methyls' hydrogens, and the three of the carbon it is on)
    expect([marked(drawnOutOn("C", "Cp*")), hydrogens(drawnOutOn("C", "Cp*"))]).toEqual([[], 18]);
    expect(marked(namedDrawn("Cp*"))).toEqual(["C:doublet"]);
  });

  it("a carbon of it two hydrogens short keeps what it says, not the metal's one", () => {
    const { attach: _none, ...allyl } = abbreviationStructure("Ni(allyl)2")!;
    const end = allyl.atoms.findIndex((a, i) => a.el === "C" && a.hs === 2 && !allyl.bonds.some((b) => b.order === 2 && (b.a1 === i || b.a2 === i)));
    const said = drawnAsSaid({ ...allyl, attach: [], atoms: allyl.atoms.map((a, i) => (i === end ? { ...a, hs: 1 } : a)) });
    expect([said.atoms[end].radical, said.atoms[end].valence, said.hs[end]]).toEqual([undefined, 2, 1]);
  });
});

describe("a real radical keeps its mark", () => {
  it.each(["TEMPO", "AZADO", "NO2"])("%s by its name", (name) => expect(marked(namedDrawn(name))).toHaveLength(1));

  it.each([
    ["benzyl", "[CH2]c1ccccc1", ["C:doublet"]],
    ["allyl alone", "[CH2]C=C", ["C:doublet"]],
    ["a nitroxide on a ferrocene's ring", "[CH]12=[CH]3[CH]4=[CH]5[C]1(N([O])C(C)(C)C)[Fe]2345", ["O:doublet"]],
    ["an allyl beside a palladium it is not bound to", "[CH2]C=C.[Pd]Cl", ["C:doublet"]],
  ])("%s, typed as a SMILES", (_what, smiles, want) => expect(marked(drawnFromSmiles(smiles, "flat", true))).toEqual(want));

  it.each([
    ["ferrocene", "[CH]12=[CH]3[CH]4=[CH]5[CH]1[Fe]2345"],
    ["benzene on chromium", "c12c3c4c5c6c1[Cr]23456(C#O)(C#O)C#O"],
    ["an allyl on palladium", "[CH2]1->[Pd]2(Cl)<-[CH2]=[CH]1->2"],
  ])("and none comes to %s, typed as a SMILES", (_what, smiles) => expect(marked(drawnFromSmiles(smiles, "flat", true))).toEqual([]));
});
