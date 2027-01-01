/**
 * What a label is on the bonds of its atom: the atom and what it carries in a chain or a ring (CHOH, CO2Na, SiMe2), a ligand on a metal,
 * and words where it names a compound (MeOH on a carbon) - never a whole molecule hung on a bond. The known answers are by hand: each
 * compound's formula, and the same compound with every atom drawn; the files are read by their own numbers (testdata/contractedBlock).
 */
import { describe, expect, it, vi } from "vitest";
import { useNotices } from "../../../notices";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { setCustomAbbreviations } from "../../../../lib/chem/abbreviations";
import { keptLabel } from "../../../../lib/chem/smartLabel";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { partToCopy, readRecord, recordText } from "../utils/copyPaste";
import { labelReading } from "../utils/labelTyping";
import { cleanUp } from "./cleanUp";
import { drawnSmiles } from "./drawnSmiles";
import { keptAsWords, shortLabel, wordsSaid, type Words } from "./keptAsWords";
import { blocksOf } from "./blocks3d";
import { marksOf, valenceMessage } from "./marks";
import { bondedByNumbers, blockOf, formulaByNumbers } from "./testdata/contractedBlock";
import { allExpanded, atom, docOf, drawnOut, filesOf, formulaOf, keyOf, read, tie } from "./testdata/labelPlaces";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("the plugin is not here");
  },
}));

/** A chain of labels and atoms, drawn as a zigzag. */
const chain = (...els: string[]): Model => ({
  atoms: els.map((el, k) => atom(k + 1, el, 1.3 * k, k % 2 ? 0.75 : 0)),
  bonds: els.slice(1).map((_, k) => tie(k + 101, k + 1, k + 2)),
});
/** A six-membered ring with `label` as one of its atoms, at its right. */
const ring = (label: string): Model => ({
  atoms: [0, 1, 2, 3, 4, 5].map((k) => atom(k + 1, k ? "C" : label, 1.5 * Math.cos((k * Math.PI) / 3), 1.5 * Math.sin((k * Math.PI) / 3))),
  bonds: [0, 1, 2, 3, 4, 5].map((k) => tie(k + 101, k + 1, ((k + 1) % 6) + 1)),
});
/** `label` on a cyclohexane, at its right. */
const onRing = (label: string): Model => {
  const m = ring("C");
  return { atoms: [...m.atoms, atom(7, label, 3, 0)], bonds: [...m.bonds, tie(107, 1, 7)] };
};
/** Labels and atoms around a centre. */
const around = (centre: string, ...els: string[]): Model => ({
  atoms: [atom(1, centre, 0, 0), ...els.map((el, k) => atom(k + 2, el, 1.5 * Math.cos((2 * Math.PI * k) / els.length), 1.5 * Math.sin((2 * Math.PI * k) / els.length)))],
  bonds: els.map((_, k) => tie(k + 101, 1, k + 2)),
});

const PLACES = 5;
/** A drawing with labels is the compound `smiles`, of the formula said, in every place, and as Expand draws it. */
function is(m: Model, smiles: string, formula: string) {
  const known = drawnOut(smiles);
  expect(formulaOf(known)).toBe(formula);
  const key = keyOf(known);
  // (a file's formula is counted without its charge)
  const files = Array.from({ length: PLACES }, () => formula.replace(/[+-]\d*$/, ""));
  expect(read(m)).toEqual({ key, formula, files });
  expect(keyOf(drawnOut(drawnSmiles(m)))).toBe(key);
  const byHand = bondedByNumbers(blockOf(known));
  for (const [kind, text] of Object.entries(filesOf(m))) expect(bondedByNumbers(text), kind).toBe(byHand);
  const out = allExpanded(m);
  expect(out.atoms.every((a) => /^[A-Z][a-z]?$/.test(a.el))).toBe(true);
  expect(read(out)).toEqual({ key, formula, files });
  expect(marksOf(m).valence.size).toBe(0);
}

/** Labels between two single bonds: ethyl on the left, methyl on the right, as the compound's SMILES and its formula. */
const BETWEEN: [string, string, string][] = [
  ["CHOH", "CCC(C)O", "C4H10O"],
  ["CHOMe", "CCC(C)OC", "C5H12O"],
  ["CHOAc", "CCC(C)OC(C)=O", "C6H12O2"],
  ["CHOTBS", "CCC(C)O[Si](C)(C)C(C)(C)C", "C10H24OSi"],
  ["CHNH2", "CCC(C)N", "C4H11N"],
  ["CHNHBoc", "CCC(C)NC(=O)OC(C)(C)C", "C9H19NO2"],
  ["CHF", "CCC(C)F", "C4H9F"],
  ["CHCl", "CCC(C)Cl", "C4H9Cl"],
  ["CHBr", "CCC(C)Br", "C4H9Br"],
  ["CHPh", "CCC(C)c1ccccc1", "C10H14"],
  ["CHMe", "CCC(C)C", "C5H12"],
  ["CHCO2Me", "CCC(C)C(=O)OC", "C6H12O2"],
  ["CHCN", "CCC(C)C#N", "C5H9N"],
  ["CHN3", "CCC(C)N=[N+]=[N-]", "C4H9N3"],
  ["C(OH)Me", "CCC(C)(C)O", "C5H12O"],
  ["CMe2", "CCC(C)(C)C", "C6H14"],
  ["CF2", "CCC(C)(F)F", "C4H8F2"],
  ["CO", "CCC(C)=O", "C4H8O"],
  ["C(O)", "CCC(C)=O", "C4H8O"],
  ["SO", "CCS(C)=O", "C3H8OS"],
  ["SO2", "CCS(C)(=O)=O", "C3H8O2S"],
  ["NMe", "CCN(C)C", "C4H11N"],
  ["NOH", "CCN(C)O", "C3H9NO"],
  ["PPh", "CCP(C)c1ccccc1", "C9H13P"],
  ["BPh", "CCB(C)c1ccccc1", "C9H13B"],
  ["SiMe2", "CC[Si](C)(C)C", "C5H14Si"],
  ["PO2H", "CCP(C)(=O)O", "C3H9O2P"],
  ["PO(OH)", "CCP(C)(=O)O", "C3H9O2P"],
  ["POOH", "CCP(C)(=O)O", "C3H9O2P"],
  ["PO2Me", "CCP(C)(=O)OC", "C4H11O2P"],
  ["PO2Et", "CCP(C)(=O)OCC", "C5H13O2P"],
  ["PO2i-Pr", "CCP(C)(=O)OC(C)C", "C6H15O2P"],
  ["POCl", "CCP(C)(=O)Cl", "C3H8ClOP"],
  ["POBr", "CCP(C)(=O)Br", "C3H8BrOP"],
  ["POF", "CCP(C)(=O)F", "C3H8FOP"],
  ["PONH2", "CCP(C)(=O)N", "C3H10NOP"],
  ["PS2H", "CCP(C)(=S)S", "C3H9PS2"],
  ["AsO2H", "CC[As](C)(=O)O", "C3H9AsO2"],
  ["CHSSMe", "CCC(C)SSC", "C5H12S2"],
  ["CHSSPh", "CCC(C)SSc1ccccc1", "C10H14S2"],
  ["CHOOH", "CCC(C)OO", "C4H10O2"],
  ["CHOOtBu", "CCC(C)OOC(C)(C)C", "C8H18O2"],
];

/** Labels at the end of one bond, on an ethyl. */
const AT_AN_END: [string, string, string][] = [
  ["CHO", "CCC=O", "C3H6O"],
  ["CH2OH", "CCCO", "C3H8O"],
  ["COOH", "CCC(=O)O", "C3H6O2"],
  ["CO2H", "CCC(=O)O", "C3H6O2"],
  ["COMe", "CCC(C)=O", "C4H8O"],
  ["OCHO", "CCOC=O", "C3H6O2"],
  ["CHCl2", "CCC(Cl)Cl", "C3H6Cl2"],
  ["CHPh2", "CCC(c1ccccc1)c1ccccc1", "C15H16"],
  ["ONa", "CC[O-].[Na+]", "C2H5NaO"],
  ["OK", "CC[O-].[K+]", "C2H5KO"],
  ["OLi", "CC[O-].[Li+]", "C2H5LiO"],
  ["SNa", "CC[S-].[Na+]", "C2H5NaS"],
  ["CO2Na", "CCC(=O)[O-].[Na+]", "C3H5NaO2"],
  ["COONa", "CCC(=O)[O-].[Na+]", "C3H5NaO2"],
  ["CO2K", "CCC(=O)[O-].[K+]", "C3H5KO2"],
  ["CO2Li", "CCC(=O)[O-].[Li+]", "C3H5LiO2"],
  ["CO2Cs", "CCC(=O)[O-].[Cs+]", "C3H5CsO2"],
  ["SO3Na", "CCS(=O)(=O)[O-].[Na+]", "C2H5NaO3S"],
  ["OSO3Na", "CCOS(=O)(=O)[O-].[Na+]", "C2H5NaO4S"],
  ["PO3Na2", "CCP(=O)([O-])[O-].[Na+].[Na+]", "C2H5Na2O3P"],
  ["OPO3Na2", "CCOP(=O)([O-])[O-].[Na+].[Na+]", "C2H5Na2O4P"],
  ["OP(O)(ONa)2", "CCOP(=O)([O-])[O-].[Na+].[Na+]", "C2H5Na2O4P"],
  ["P(O)(ONa)2", "CCP(=O)([O-])[O-].[Na+].[Na+]", "C2H5Na2O3P"],
  ["OPO3HNa", "CCOP(=O)([O-])O.[Na+]", "C2H6NaO4P"],
  ["CS2Na", "CCC(=S)[S-].[Na+]", "C3H5NaS2"],
  ["OCS2K", "CCOC(=S)[S-].[K+]", "C3H5KOS2"],
  ["SO2Na", "CCS(=O)[O-].[Na+]", "C2H5NaO2S"],
  ["9-BBN", "CCB1C2CCCC1CCC2", "C10H19B"],
  ["SSMe", "CCSSC", "C3H8S2"],
  ["POPh2", "CCP(=O)(c1ccccc1)c1ccccc1", "C14H15OP"],
];

describe("a label on its bonds is the atom and the group its letters write", () => {
  it.each(BETWEEN)("%s between two single bonds: %s", (label, smiles, formula) => is(chain("C", "C", label, "C"), smiles, formula));

  it.each(AT_AN_END)("%s at the end of one: %s", (label, smiles, formula) => is(chain("C", "C", label), smiles, formula));

  it.each([
    ["CHOH", "OC1CCCCC1", "C6H12O"],
    ["CHOMe", "COC1CCCCC1", "C7H14O"],
    ["CO", "O=C1CCCCC1", "C6H10O"],
    ["CF2", "FC1(F)CCCCC1", "C6H10F2"],
    ["SO2", "O=S1(=O)CCCCC1", "C5H10O2S"],
    ["SiMe2", "C[Si]1(C)CCCCC1", "C7H16Si"],
  ] as const)("%s as an atom of a ring: %s", (label, smiles, formula) => is(ring(label), smiles, formula));

  it.each([
    ["CO2Na", "[O-]C(=O)C1CCCCC1.[Na+]", "C7H11NaO2"],
    ["SO3Na", "[O-]S(=O)(=O)C1CCCCC1.[Na+]", "C6H11NaO3S"],
    ["PO3Na2", "[O-]P([O-])(=O)C1CCCCC1.[Na+].[Na+]", "C6H11Na2O3P"],
  ] as const)("%s on a ring: %s", (label, smiles, formula) => is(onRing(label), smiles, formula));

  it("labels beside each other: tartaric acid, phenylglycine, sodium mandelate, monosodium glutamate", () => {
    is(chain("CO2H", "CHOH", "CHOH", "CO2H"), "OC(=O)C(O)C(O)C(=O)O", "C4H6O6");
    is(chain("HO2C", "CHOH", "CHOH", "CO2H"), "OC(=O)C(O)C(O)C(=O)O", "C4H6O6");
    is(chain("N", "CHPh", "CO2H"), "NC(c1ccccc1)C(=O)O", "C8H9NO2");
    is(chain("O", "CHPh", "CO2Na"), "OC(c1ccccc1)C(=O)[O-].[Na+]", "C8H7NaO3");
    is(chain("HO2C", "C", "C", "CHNH2", "CO2Na"), "OC(=O)CCC(N)C(=O)[O-].[Na+]", "C5H8NNaO4");
  });

  it("alone on the page a compound's label is the compound; an atom with what it carries, whose bonds are not drawn, is words", () => {
    const alone = (label: string) => chain(label);
    // (CHOH is no formaldehyde, and CHOMe no acetaldehyde)
    for (const label of ["CHOH", "CHOMe"]) {
      expect(drawnSmiles(alone(label)), label).toBe("*");
      expect(formulaOf(alone(label)), label).toBeNull();
      expect(blocksOf(alone(label), [1]), label).toEqual([]);
    }
    for (const [label, smiles, formula] of [["HCHO", "C=O", "CH2O"], ["MeCHO", "CC=O", "C2H4O"]] as const) expect(read(alone(label)), label).toMatchObject({ key: keyOf(drawnOut(smiles)), formula });
    expect(read(alone("MeOH"))).toMatchObject({ key: keyOf(drawnOut("CO")), formula: "CH4O" });
    expect(read(alone("THF"))).toMatchObject({ key: keyOf(drawnOut("C1CCCO1")), formula: "C4H8O" });
  });
});

/** Words: a star in a SMILES and in a file, no formula, nothing for Expand to draw. */
function words(m: Model, label: string) {
  expect(drawnSmiles(m), label).toContain("*");
  expect(formulaOf(m), label).toBeNull();
  expect(allExpanded(m), label).toEqual(m);
  for (const [kind, text] of Object.entries(filesOf(m))) {
    expect(text, `${label}, ${kind}`).toMatch(/ \* /);
    if (kind !== "what 3D is made from") expect(text, `${label}, ${kind}`).toContain(label);
  }
}

describe("a whole molecule is hung on no bond", () => {
  const COMPOUNDS = ["MeOH", "EtOH", "H2O", "NH3", "OH2", "EtOAc", "THF", "NEt3", "MeCN", "DMF", "DMSO", "PPh3", "BF3", "HCl", "NaCl", "K2CO3", "CH2Cl2", "NBS", "IPr"];
  it.each(COMPOUNDS)("%s on a carbon is kept as words, by one bond and by two", (label) => {
    words(chain("C", "C", label), label);
    words(chain("C", label, "C"), label);
    words(onRing(label), label);
  });

  it("no row of O's or S's that the chemist did not write as one: words between two bonds", () => {
    for (const label of ["PO3H", "PO2Cl", "PO2NH2", "POH", "PSH", "POSH", "PONO", "CHO2H", "CHO3H", "CHOONO", "BO2H", "PBMe2"]) words(chain("C", "C", label, "C"), label);
    // (the lead of PbMe2, typed so, is no P with a BMe2)
    const { s } = page(chain("C", "C", "C", "C"));
    s().writeLabel([3], "PbMe2");
    words(s().model, "PbMe2");
  });

  it("an oxime's ether or a sulfinyl imine written with no double bond is words, never a nitroso compound: what follows an O or an S is on it", () => {
    for (const label of ["CHNOMe", "CHNOBn", "CHNOTBS", "CMeNOMe", "CNOMe", "CNOBn", "CNOAc", "CHNSOtBu", "CNSOtBu", "CHNSMe"])
      for (const m of [chain("C", "C", label), chain("C", "C", label, "C")]) words(m, label);
    const double = chain("C", "CNOMe");
    words({ ...double, bonds: [{ ...double.bonds[0], order: 2 }] }, "CNOMe");
    // (a nitroso with nothing behind it is one, and a silyl's S is a letter of its name)
    is(chain("C", "C", "CHNO", "C"), "CCC(C)N=O", "C4H9NO");
    is(chain("C", "C", "C(NO)Me", "C"), "CCC(C)(C)N=O", "C5H11NO");
    is(chain("C", "C", "CTMSMe", "C"), "CCC(C)(C)[Si](C)(C)C", "C8H20Si");
  });

  it("an atom that takes two bonds and has one is words until the other is drawn", () => {
    for (const label of ["CHOH", "CHOMe", "CHF", "CO", "SO2", "SiMe2"]) words(chain("C", "C", label), label);
  });

  it("a group between two bonds keeps its H and has too many bonds: marked, never made to fit", () => {
    // (by hand: the letters' own atoms and an ethyl and a methyl - CHO is C, H and O)
    for (const [label, formula] of [["CHO", "C4H9O"], ["COOH", "C4H9O2"], ["OMe", "C4H11O"], ["Et", "C5H13"], ["NHBoc", "C8H18NO2"], ["CO2Na", "C4H8NaO2"]] as const) {
      const m = chain("C", "C", label, "C");
      expect(formulaOf(m), label).toBe(formula);
      expect(Object.values(filesOf(m)).map(formulaByNumbers), label).toEqual(Array.from({ length: PLACES }, () => formula));
      expect([...marksOf(m).valence.keys()], label).toEqual([3]);
    }
  });

  // (by hand: each label's letters, a methyl for each bond, or a =CH2 - SO2NH2 is S, O2 and NH2)
  it.each([
    ["NHBoc", "C6H13NO2", "C7H16NO2", "C8H19NO2", "C6H12NO2"],
    ["NHAc", "C3H7NO", "C4H10NO", "C5H13NO", "C3H6NO"],
    ["NHTs", "C8H11NO2S", "C9H14NO2S", "C10H17NO2S", "C8H10NO2S"],
    ["NHMe", "C2H7N", "C3H10N", "C4H13N", "C2H6N"],
    ["NHBn", "C8H11N", "C9H14N", "C10H17N", "C8H10N"],
    ["NHCbz", "C9H11NO2", "C10H14NO2", "C11H17NO2", "C9H10NO2"],
    ["NHFmoc", "C16H15NO2", "C17H18NO2", "C18H21NO2", "C16H14NO2"],
    ["NHPh", "C7H9N", "C8H12N", "C9H15N", "C7H8N"],
    ["CHO", "C2H4O", "C3H7O", "C4H10O", "C2H3O"],
    ["CO2H", "C2H4O2", "C3H7O2", "C4H10O2", "C2H3O2"],
    ["CONH2", "C2H5NO", "C3H8NO", "C4H11NO", "C2H4NO"],
    ["SO2NH2", "CH5NO2S", "C2H8NO2S", "C3H11NO2S", "CH4NO2S"],
  ])("%s keeps its H by one bond, two, three and a double one, and is marked from the second on", (label, one, two, three, double) => {
    const drawn = [around(label, "C"), around(label, "C", "C"), around(label, "C", "C", "C"), { ...around(label, "C"), bonds: [tie(101, 1, 2, 2)] }];
    [one, two, three, double].forEach((formula, k) => {
      const m = drawn[k];
      expect([formulaOf(m), ...Object.values(filesOf(m)).map(formulaByNumbers), formulaOf(allExpanded(m))], `${label} ${k}`).toEqual(Array.from({ length: PLACES + 2 }, () => formula));
      expect([...marksOf(m).valence.keys()], `${label} ${k}`).toEqual(k ? [1] : []);
    });
  });

  it("an ylide's P or S keeps the H its label has: PH3, PH2Me and SH2 on a double bond", () => {
    // (by hand: H2C=PH3 is CH5P, H2C=PH2-CH3 C2H7P, H2C=SH2 CH4S)
    for (const [label, formula, hs] of [["PH3", "CH5P", 3], ["PH2Me", "C2H7P", 2], ["PHMe2", "C3H9P", 1], ["SH2", "CH4S", 2]] as const) {
      const m: Model = { atoms: [atom(1, "C", 0, 0), atom(2, label, 1.5, 0)], bonds: [tie(101, 1, 2, 2)] };
      expect(read(m), label).toEqual({ key: keyOf(allExpanded(m)), formula, files: Array.from({ length: PLACES }, () => formula) });
      // (all of them on it, none drawn as an atom)
      expect(allExpanded(m).atoms.filter((a) => a.el === "H"), label).toEqual([]);
      expect(keyOf(m), label).toMatch(new RegExp(`(^|;)[PS]\\|0\\|${hs}\\|`));
      expect(marksOf(m).valence.size, label).toBe(0);
    }
  });

  it("a group's S or P between two bonds is given no H: SPh and PPh2 are marked, and PPh2 with a =O drawn on it is right", () => {
    for (const [label, formula, said] of [
      ["SPh", "C9H13S", "SPh does not fit its bonds: a valence of 3, where sulfur takes 2, 4 or 6."],
      ["PPh2", "C15H18P", "PPh2 does not fit its bonds: a valence of 4, where phosphorus takes 3 or 5."],
    ] as const) {
      const m = chain("C", "C", label, "C");
      expect(formulaOf(m), label).toBe(formula);
      const p = marksOf(m).valence.get(3);
      expect(p && valenceMessage(label, p)).toBe(said);
    }
    const oxide: Model = { atoms: [atom(1, "C", 0, 0), atom(2, "PPh2", 1.3, 0.75), atom(3, "O", 2.6, 0)], bonds: [tie(11, 1, 2), tie(12, 2, 3, 2)] };
    is(oxide, "CP(=O)(c1ccccc1)c1ccccc1", "C13H13OP");
  });
});

describe("on a metal a ligand is the molecule, with all its H", () => {
  const typed = (m: Model, ...labels: [number, string][]) => {
    const { s } = page(m);
    for (const [id, label] of labels) s().writeLabel([id], label);
    return s().model;
  };

  it("cisplatin typed so is PtCl2(NH3)2, neutral, in every place", () => {
    const m = typed(around("Pt", "C", "C", "C", "C"), [2, "Cl"], [3, "NH3"], [4, "NH3"], [5, "Cl"]);
    expect(m.atoms.map((a) => a.el)).toEqual(["Pt", "Cl", "NH3", "NH3", "Cl"]);
    expect(read(m)).toEqual({ key: keyOf(allExpanded(m)), formula: "Cl2H6N2Pt", files: Array.from({ length: PLACES }, () => "Cl2H6N2Pt") });
    expect(allExpanded(m).atoms.every((a) => !a.charge)).toBe(true);
    expect(marksOf(m).valence.size).toBe(0);
    expect(useNotices.getState().notices).toEqual([]);
  });

  it.each([
    ["H2O", "Cl2H4O2Pd"],
    ["MeOH", "C2H8Cl2O2Pd"],
    ["CO", "C2Cl2O2Pd"],
    ["MeCN", "C4H6Cl2N2Pd"],
    ["THF", "C8H16Cl2O2Pd"],
    ["PMe3", "C6H18Cl2P2Pd"],
    ["SMe2", "C4H12Cl2PdS2"],
  ])("two %s and two Cl on palladium: %s", (label, formula) => {
    const m = around("Pd", "Cl", label, "Cl", label);
    expect(read(m)).toEqual({ key: keyOf(allExpanded(m)), formula, files: Array.from({ length: PLACES }, () => formula) });
  });

  it.each([
    ["Me", "CH3Pd"],
    ["OMe", "CH3OPd"],
    ["OAc", "C2H3O2Pd"],
    ["SPh", "C6H5PdS"],
    ["NMe2", "C2H6NPd"],
    ["NHBoc", "C5H10NO2Pd"],
    ["CHO", "CHOPd"],
  ])("%s has the H it writes on palladium, by an arrow as by a line: %s", (label, formula) => {
    for (const drawn of [{}, { dative: true }]) {
      const m = { atoms: [atom(1, "Pd", 0, 0), atom(2, label, 1.5, 0)], bonds: [{ ...tie(9, 2, 1), ...drawn }] } as Model;
      expect(read(m)).toEqual({ key: keyOf(allExpanded(m)), formula, files: Array.from({ length: PLACES }, () => formula) });
    }
  });

  it("a cyclopentadienyl on an arrow has its five H, and an ammine with its + its three", () => {
    const on = (label: string, charge = 0) => ({ atoms: [atom(1, "Pd", 0, 0), { ...atom(2, label, 1.5, 0), ...(charge ? { charge } : {}) }], bonds: [{ ...tie(9, 2, 1), dative: true }] }) as Model;
    // (in a file a neutral ring bound face-on has an unpaired electron at one C, which its numbers alone do not tell from an H)
    expect([formulaOf(on("Cp")), formulaOf(allExpanded(on("Cp")))]).toEqual(["C5H5Pd", "C5H5Pd"]);
    expect(read(on("NH3", 1))).toEqual({ key: keyOf(allExpanded(on("NH3", 1))), formula: "H3NPd+", files: Array.from({ length: PLACES }, () => "H3NPd") });
  });

  it("a carbonyl bridging two metals is one C and one O on both, five on iron are five CO, and NO and N2 are as they were", () => {
    expect(formulaOf(chain("Pd", "CO", "Pd"))).toBe("COPd2");
    expect(formulaOf(around("Fe", "CO", "CO", "CO", "CO", "CO"))).toBe("C5FeO5");
    expect(formulaOf(around("Ru", "Cl", "Cl", "Cl", "NO"))).toBe("Cl3NORu");
    expect(formulaOf(around("Fe", "N2"))).toBeNull();
  });

  it("a borane or a boron trifluoride on a lone pair keeps what it has", () => {
    // (by hand: boron trifluoride diethyl etherate, trimethylamine borane)
    const ether: Model = { atoms: [atom(1, "O", 0, 0), atom(2, "Et", -1.3, 0.75), atom(3, "Et", 1.3, 0.75), atom(4, "BF3", 0, -1.5)], bonds: [tie(11, 1, 2), tie(12, 1, 3), tie(13, 1, 4)] };
    expect(formulaOf(ether)).toBe("C4H10BF3O");
    const amine = typed(around("N", "C", "C", "C", "C"), [5, "BH3"]);
    expect(formulaOf(amine)).toBe("C3H12BN");
    expect(formulaOf(allExpanded(amine))).toBe("C3H12BN");
  });
});

function page(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...docOf(m), nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  useNotices.setState({ notices: [] });
  return { doc, s: () => store.getState(), store };
}
const said = () => useNotices.getState().notices.map((n) => `${n.title}: ${n.text}`);

describe("typed on an atom", () => {
  it("a compound on a carbon is kept as words, and said; the carbon it stands over is no longer one", () => {
    for (const label of ["MeOH", "THF", "DMF"]) {
      const { s } = page(chain("C", "C", "C"));
      s().writeLabel([3], label);
      expect(s().model.atoms[2].el).toBe(label);
      expect(said()).toEqual([`Kept as words: ${label} is a compound, not a group, so it is kept as words, and this atom is no longer a carbon. Undo brings the carbon back.`]);
      words(s().model, label);
    }
  });

  it("what is said of a label goes once it is no longer so: read with what is typed beside it, drawn on, written anew, undone or deleted - and stays through any other edit", () => {
    // (a phosphine on a borane is the compound Me3P-BH3, no + set: known by hand)
    const phosphine = () => {
      const p = page(chain("C", "C"));
      p.s().writeLabel([1], "Me3P");
      expect(said()).toEqual(["Kept as words: Me3P takes this bond only as Me3P+: it is kept as words until its + is set. Undo brings the carbon back."]);
      return p;
    };
    const borane = phosphine();
    borane.s().writeLabel([2], "BH3");
    expect([said(), formulaOf(borane.s().model)]).toEqual([[], "C3H12BP"]);
    const mended: ((p: ReturnType<typeof page>) => unknown)[] = [
      (p) => p.s().writeLabel([1], "+"),
      (p) => p.doc.undo(),
      (p) => p.s().writeLabel([1], "Me"),
      // (made another that is words alike, by what says nothing here of it)
      (p) => p.doc.edit("relabel", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.el === "Me3P" ? { ...a, el: "Et3P" } : a)) } })),
    ];
    for (const mend of mended) {
      const p = phosphine();
      mend(p);
      expect(said()).toEqual([]);
    }
    const alone = phosphine();
    alone.s().connectAtoms(2, alone.s().addAtom(9, 9)!, 1);
    expect(said()).toHaveLength(1);
    // (and a group that lacks a bond, once it is drawn)
    const { s } = page(chain("C", "C", "C"));
    s().writeLabel([3], "NMe");
    s().addAtom(9, 9);
    expect(said()).toEqual([expect.stringMatching(/^One bond too few: NMe /)]);
    s().addAtomBonded(3, 3.9, 0.75);
    expect(said()).toEqual([]);
  });

  it("on an atom with no bond it is the molecule, nothing said; a bond drawn to it makes it words, and that is said", () => {
    const { s, doc } = page({ atoms: [atom(1, "C", 0, 0), atom(2, "C", 1.3, 0.75), atom(3, "C", 4, 0)], bonds: [tie(11, 1, 2)] });
    s().writeLabel([3], "MeOH");
    expect(said()).toEqual([]);
    s().connectAtoms(2, 3, 1);
    expect(said()).toEqual(["Kept as words: MeOH is a compound, not a group, so with a bond on it, it is kept as words. Undo takes the bond away."]);
    doc.undo();
    expect(s().model.bonds).toHaveLength(1);
    expect(formulaOf({ atoms: s().model.atoms.slice(2), bonds: [] })).toBe("CH4O");
  });

  it("an atom that takes two bonds, typed at an end, is said to be words until the other is drawn, and is the group then", () => {
    const { s } = page(chain("C", "C", "C"));
    s().writeLabel([3], "CHOH");
    expect(said()).toEqual(["Kept as words: CHOH takes two bonds, and this atom has one: it is kept as words until the other is drawn."]);
    useNotices.setState({ notices: [] });
    s().addAtomBonded(3, 3.9, 0.75);
    expect(said()).toEqual([]);
    expect(read(s().model)).toMatchObject({ key: keyOf(drawnOut("CCC(C)O")), formula: "C4H10O" });
  });

  it("PNCO2Me on a double bond is said to be words, never taken for P(NCO)2Me without a word", () => {
    const { s } = page(chain("C", "C", "C"));
    s().setBondOrder(102, 2);
    s().writeLabel([3], "PNCO2Me");
    expect(said()).toHaveLength(1);
    expect(said()[0]).toMatch(/^Kept as words: PNCO2Me /);
    words(s().model, "PNCO2Me");
  });

  it("one left with one of its two bonds is said to be words until the other is drawn, however the bond went, and undo makes it the group again", () => {
    const TEXT = "Kept as words: CHOH takes two bonds, and now has one: it is kept as words until the other is drawn. Undo brings back what was deleted.";
    type Store = ReturnType<ReturnType<typeof page>["s"]>;
    const WAYS: ((s: Store) => void)[] = [
      (s) => s.deleteAtom(4),
      (s) => s.deleteBond(103),
      (s) => void s.deleteNamed({ atoms: [4] }),
      (s) => {
        s.setSel({ atoms: new Set([4]), bonds: new Set() });
        s.deleteSelection();
      },
    ];
    for (const go of WAYS) {
      const { s, doc } = page(chain("C", "C", "CHOH", "C"));
      expect(formulaOf(s().model)).toBe("C4H10O");
      go(s());
      expect(said()).toEqual([TEXT]);
      words({ atoms: s().model.atoms.slice(0, 3), bonds: s().model.bonds }, "CHOH");
      doc.undo();
      expect(formulaOf(s().model)).toBe("C4H10O");
    }
    // (an ylide's PPh3 on a bond made single; and nothing said of an NHBoc, a group by its one bond whatever is deleted beside it)
    const ylide = page({ atoms: [atom(1, "C", 0, 0), atom(2, "PPh3", 1.5, 0)], bonds: [tie(101, 1, 2, 2)] });
    ylide.s().setBondOrder(101, 1);
    expect(said()).toEqual(["Kept as words: PPh3 takes this bond only as PPh3+: it is kept as words until its + is set. Undo brings the bond back as it was."]);
    const amine = page(chain("C", "C", "C", "NHBoc"));
    amine.s().deleteAtom(1);
    expect(said()).toEqual([]);
  });

  it("a group that takes two bonds and has one is read, marked and said, how to write it too; with the other drawn it is neither", () => {
    for (const [label, full, smiles, formula] of [["CHPh", "CH2Ph", "CCC(C)c1ccccc1", "C10H14"], ["CHMe", "CH2Me", "CCC(C)C", "C5H12"], ["CHCN", "CH2CN", "CCC(C)C#N", "C5H9N"], ["NMe", "NHMe", "CCN(C)C", "C4H11N"], ["NBoc", "NHBoc", "CCN(C)C(=O)OC(C)(C)C", "C8H17NO2"], ["NPh", "NHPh", "CCN(C)c1ccccc1", "C9H13N"], ["PPh", "PHPh", "CCP(C)c1ccccc1", "C9H13P"]] as const) {
      const { s } = page(chain("C", "C", "C"));
      s().writeLabel([3], label);
      const typedSaid = `One bond too few: ${label} takes two bonds, and this atom has one: draw the other, or write ${full}.`;
      expect(said(), label).toEqual([typedSaid]);
      expect([...marksOf(s().model, { short: true }).valence.keys()], label).toEqual([3]);
      useNotices.setState({ notices: [] });
      s().addAtomBonded(3, 3.9, 0.75);
      expect(said(), label).toEqual([]);
      expect(marksOf(s().model, { short: true }).valence.size, label).toBe(0);
      expect(read(s().model), label).toMatchObject({ key: keyOf(drawnOut(smiles)), formula });
      s().deleteAtom(Math.max(...s().model.atoms.map((a) => a.id)));
      expect(said(), label).toEqual([`One bond too few: ${label} takes two bonds, and now has one: draw the other, or write ${full}. Undo brings back what was deleted.`]);
    }
  });

  it("how to write a group that has one bond of its two is said where that reads as the same group with the H, and only there", () => {
    // (each at the end of an ethyl: the label with its H, that compound, and the label's with a methyl on it)
    for (const [label, full, smiles, formula, bonded] of [
      ["NiPr", "NHiPr", "CCNC(C)C", "C5H13N", "CCN(C)C(C)C"],
      ["Ni-Pr", "NHi-Pr", "CCNC(C)C", "C5H13N", "CCN(C)C(C)C"],
      ["Nt-Bu", "NHt-Bu", "CCNC(C)(C)C", "C6H15N", "CCN(C)C(C)(C)C"],
      ["PtBu", "PHtBu", "CCPC(C)(C)C", "C6H15P", "CCP(C)C(C)(C)C"],
      ["Pt-Bu", "PHt-Bu", "CCPC(C)(C)C", "C6H15P", "CCP(C)C(C)(C)C"],
      ["NHex", "NHHex", "CCNCCCCCC", "C8H19N", "CCN(C)CCCCCC"],
      ["CHiPr", "CH2iPr", "CCCC(C)C", "C6H14", "CCC(C)C(C)C"],
    ] as const) {
      const { s } = page(chain("C", "C", "C"));
      s().writeLabel([3], label);
      expect(said(), label).toEqual([`One bond too few: ${label} takes two bonds, and this atom has one: draw the other, or write ${full}.`]);
      is(chain("C", "C", full), smiles, formula);
      expect(read(chain("C", "C", label, "C")).key, label).toBe(keyOf(drawnOut(bonded)));
    }
    // (PHOMe is HP(=O)Me, and POMe an ester's; PHOPh and PHONMe2, the same compounds with their H, are written as an O between P and
    //  the group, so are not offered)
    for (const label of ["POMe", "PSMe", "POPh", "PONMe2"]) {
      const { s } = page(chain("C", "C", "C"));
      s().writeLabel([3], label);
      expect(said(), label).toEqual([`One bond too few: ${label} takes two bonds, and this atom has one: draw the other.`]);
    }
    // (typed for a bond on its right)
    const left: Model = { atoms: [atom(1, "BocN", 0, 0), atom(2, "C", 1.5, 0), atom(3, "C", 3, 0)], bonds: [tie(101, 1, 2), tie(102, 2, 3)] };
    expect(shortLabel(left, 1)?.full).toBe("BocHN");
  });

  it("a metal or a boron made another element, whose ligands are compounds on it: said", () => {
    for (const [metal, ligand, now] of [["Pd", "PPh3", "C"], ["Pt", "NH3", "N"], ["B", "THF", "C"]] as const) {
      const m = around(metal, "C", "C", ligand);
      const { s, doc } = page(m);
      expect(formulaOf(s().model), metal).not.toBeNull();
      s().writeLabel([1], now);
      expect(said().filter((t) => t.startsWith("Kept as words")), metal).toHaveLength(1);
      expect(said().find((t) => t.startsWith("Kept as words"))).toMatch(new RegExp(`^Kept as words: ${ligand} .*Undo brings the ${metal} back\\.$`));
      doc.undo();
      expect(formulaOf(s().model), metal).toBe(formulaOf(m));
      // (another metal in its place: nothing to say)
      useNotices.setState({ notices: [] });
      s().writeLabel([1], metal === "B" ? "Al" : "Ni");
      expect(said(), metal).toEqual([]);
    }
  });

  it("a piece cut from a chain and put down, its CHOH or its NMe with one of its two bonds: said", () => {
    const cut = (label: string, whole = false) => {
      const { s } = page(chain("C", "C", label, "C"));
      const ids = new Set(whole ? [1, 2, 3, 4] : [2, 3]);
      const part = partToCopy({ ...s(), atoms: s().model.atoms, bonds: s().model.bonds } as unknown as Parameters<typeof partToCopy>[0], { atoms: ids, bonds: new Set<number>() } as unknown as Parameters<typeof partToCopy>[1], null)!;
      s().pasteModel(readRecord(recordText(part))!);
      return said();
    };
    for (const label of ["CHOH", "CMe2", "SO2", "CO"]) expect(cut(label), label).toEqual([`Kept as words: ${label} takes two bonds, and this atom has one: it is kept as words until the other is drawn.`]);
    expect(cut("NMe")).toEqual(["One bond too few: NMe takes two bonds, and this atom has one: draw the other, or write NHMe."]);
    for (const label of ["CHOH", "NMe"]) expect(cut(label, true), label).toEqual([]);
  });

  it("one left with one of its two bonds by a cut is said to be words, as by a delete, and undo makes it the group again", () => {
    for (const [label, words] of [["CHOH", "Kept as words: CHOH takes two bonds, and now has one: it is kept as words until the other is drawn."], ["NMe", "One bond too few: NMe takes two bonds, and now has one: draw the other, or write NHMe."]]) {
      const { s, doc } = page(chain("C", "C", label, "C"));
      const part = partToCopy({ ...s(), atoms: s().model.atoms, bonds: s().model.bonds } as unknown as Parameters<typeof partToCopy>[0], { atoms: new Set([4]), bonds: new Set<number>() } as unknown as Parameters<typeof partToCopy>[1], null)!;
      s().deleteDrawn(part);
      expect(s().model.atoms.map((a) => a.id)).toEqual([1, 2, 3]);
      expect(said()).toEqual([`${words} Undo brings back what was cut.`]);
      useNotices.setState({ notices: [] });
      doc.undo();
      expect(keptAsWords(s().model, 3)).toBeNull();
    }
  });

  it("an N or an Se with two groups on a carbon is said to take the bond only with a +; letters with a bracket left open, to be none Meno reads", () => {
    for (const label of ["NHPh2", "SePh2"]) {
      const { s } = page(chain("C", "C", "C"));
      s().writeLabel([3], label);
      expect(said()).toEqual([`Kept as words: ${label} takes this bond only as ${label}+: it is kept as words until its + is set. Undo brings the carbon back.`]);
      useNotices.setState({ notices: [] });
    }
    const { s } = page(chain("C", "C", "C"));
    s().writeLabel([3], "CO2Me(");
    expect(said()).toEqual(["Kept as words: CO2Me( is not an element or a group Meno reads, so it is kept as words, and this atom is no longer a carbon. Undo brings the carbon back."]);
  });

  it("an NH3, a PH3 or an OH2 typed alone stays the ligand, all its H kept, when it is bonded to a metal; bonded to a carbon it is the group", () => {
    for (const [label, on, onMetal, onCarbon] of [["NH3", "Pt", "H3NPt", "CH5N"], ["PH3", "Pd", "H3PPd", "CH5P"], ["OH2", "Cu", "CuH2O", "CH4O"]] as const) {
      for (const el of [on, "C"]) {
        const { s, doc } = page({ atoms: [atom(1, el, 0, 0), atom(2, "C", 3, 0)], bonds: [] });
        s().writeLabel([2], label);
        const alone = formulaOf({ atoms: [s().model.atoms[1]], bonds: [] });
        s().connectAtoms(1, 2, 1);
        expect(formulaOf(s().model), `${label} on ${el}`).toBe(el === "C" ? onCarbon : onMetal);
        expect(said()).toEqual([]);
        doc.undo();
        expect(formulaOf({ atoms: [s().model.atoms[1]], bonds: [] })).toBe(alone);
      }
    }
    // (an O put there, with nothing typed: the hydroxide or the oxide it is drawn as)
    const { s } = page({ atoms: [atom(1, "V", 0, 0), atom(2, "O", 3, 0)], bonds: [] });
    s().connectAtoms(1, 2, 1);
    s().setBondOrder(s().model.bonds[0].id, 2);
    expect(formulaOf(s().model)).toBe("OV");
  });

  it("typed alone and then bonded to a metal, a label is what its H's say in every spelling: all of them the ligand, one fewer the hydroxide or the amide", () => {
    // (each by hand, with the metal it is on: the formula has the H that were typed)
    const TYPED: [string[], (on: "Pd" | "Na") => string][] = [
      [["NH3", "H3N"], (on) => (on === "Pd" ? "H3NPd" : "H3NNa")],
      [["OH2", "H2O"], (on) => (on === "Pd" ? "H2OPd" : "H2NaO")],
      [["PH3", "H3P"], (on) => (on === "Pd" ? "H3PPd" : "H3NaP")],
      [["SH2", "H2S"], (on) => (on === "Pd" ? "H2PdS" : "H2NaS")],
      [["NH2", "H2N"], (on) => (on === "Pd" ? "H2NPd" : "H2NNa")],
      [["OH", "HO"], (on) => (on === "Pd" ? "HOPd" : "HNaO")],
      [["PH2", "H2P"], (on) => (on === "Pd" ? "H2PPd" : "H2NaP")],
      [["SH", "HS"], (on) => (on === "Pd" ? "HPdS" : "HNaS")],
    ];
    for (const [labels, formula] of TYPED)
      for (const label of labels)
        for (const on of ["Pd", "Na"] as const)
          for (const x of [3, -3])
            for (const ends of [[1, 2], [2, 1]] as const) {
              const { s } = page({ atoms: [atom(1, on, 0, 0), atom(2, "C", x, 0)], bonds: [] });
              s().beginLabelEdit(2, "");
              s().setLabelEditValue(keptLabel(label, labelReading));
              s().commitLabelEdit(label);
              // (an NH2 alone is drawn NH3, which is said: what the bond says is asked here)
              useNotices.setState({ notices: [] });
              s().connectAtoms(ends[0], ends[1], 1);
              expect(formulaOf(s().model), `${label} ${x > 0 ? "right" : "left"} of ${on}, drawn from ${ends[0]}`).toBe(formula(on));
              expect(said(), label).toEqual([]);
            }
  });

  it("a salt or a deuterated group typed on a bond's left reads on its right too, turned and turned over", () => {
    for (const [label, smiles] of [["NaO2C", "[O-]C(=O)CC.[Na+]"], ["KO2C", "[O-]C(=O)CC.[K+]"], ["NaO3S", "[O-]S(=O)(=O)CC.[Na+]"], ["Na2O3P", "[O-]P([O-])(=O)CC.[Na+].[Na+]"], ["D3C", "[2H]C([2H])([2H])CC"], ["D3CO", "[2H]C([2H])([2H])OCC"]] as const) {
      const key = keyOf(drawnOut(smiles));
      for (const turn of ["turned", "turned over"] as const) {
        const { s } = page(chain("C", "C", "C"));
        s().writeLabel([1], label);
        expect(keyOf(s().model), label).toBe(key);
        const all = new Set([1, 2, 3]);
        if (turn === "turned") s().turnDrawn(all, Math.PI);
        else s().turnOver(all, "vertical");
        expect(keyOf(s().model), `${label} ${turn}`).toBe(key);
      }
    }
  });

  it("a group or an element is that, and nothing is said: CHOH in a chain, CO2Na, NH2 typed NH2, CH2", () => {
    for (const [label, at, formula] of [["CHOH", 2, "C3H8O"], ["CO2Na", 3, "C3H5NaO2"], ["NH2", 3, "C2H7N"], ["OH", 3, "C2H6O"], ["CH2", 2, "C3H8"], ["NH3+", 3, "C2H8N+"]] as const) {
      const { s } = page(chain("C", "C", "C"));
      s().writeLabel([at], label);
      expect(said(), label).toEqual([]);
      expect(formulaOf(s().model), label).toBe(formula);
    }
  });

  it("a metal hydride keeps its H: alone as the reagent, and an H on a metal in a complex", () => {
    for (const [label, formula] of [["NaH", "HNa"], ["LiH", "HLi"], ["KH", "HK"], ["CaH2", "CaH2"]] as const) {
      const { s } = page(chain("C"));
      s().writeLabel([1], label);
      expect(formulaOf(s().model), label).toBe(formula);
      expect(Object.values(filesOf(s().model)).map(formulaByNumbers), label).toEqual(Array.from({ length: PLACES }, () => formula));
    }
    const { s } = page(around("C", "Cl", "PMe3", "PMe3"));
    s().writeLabel([1], "PdH");
    expect(formulaOf(s().model)).toBe("C6H19ClP2Pd");
    for (const [label, el] of [["Pd", "Pd"], ["Na+", "Na"]] as const) {
      const { s } = page(chain("C"));
      s().writeLabel([1], label);
      expect(s().model.atoms[0].el).toBe(el);
    }
  });
});

describe("Clean-up of a drawing with such labels", () => {
  it.each([
    ["butan-2-ol", chain("C", "C", "CHOH", "C"), "CCC(C)O"],
    ["tartaric acid", chain("HO2C", "CHOH", "CHOH", "CO2H"), "OC(=O)C(O)C(O)C(=O)O"],
    ["sodium propanoate", chain("C", "C", "CO2Na"), "CCC(=O)[O-].[Na+]"],
    ["ethyl methyl sulfone", chain("C", "C", "SO2", "C"), "CCS(C)(=O)=O"],
    ["cyclohexanone", ring("CO"), "O=C1CCCCC1"],
  ] as const)("%s, with every choice of labels, stays the compound", async (_, m, smiles) => {
    const [key, formula] = [keyOf(drawnOut(smiles)), formulaOf(drawnOut(smiles))];
    for (const labels of ["auto", "kept", "byName", "drawnOut"] as const) {
      const { store } = page(m);
      await cleanUp(store, 1, { ...CLEAN_UP_DEFAULTS, labels });
      const now = store.getState().model;
      expect(keyOf(now), labels).toBe(key);
      expect(Object.values(filesOf(now)).map(formulaByNumbers), labels).toEqual(Array.from({ length: PLACES }, () => formula));
      if (labels === "drawnOut") expect(now.atoms.every((a) => /^[A-Z][a-z]?$/.test(a.el))).toBe(true);
    }
  });

  it.each(["CO2Na", "COONa", "CO2K", "SO3Na", "PO3Na2", "ONa"])("%s stays as it is written, its metal in the one structure its 3D is made from", async (label) => {
    const { store } = page(chain("C", "C", label));
    await cleanUp(store, 1);
    const now = store.getState().model;
    expect(now.atoms.map((a) => a.el)).toContain(label);
    const made = blocksOf(now, now.atoms.map((a) => a.id));
    expect(made).toHaveLength(1);
    expect(formulaByNumbers(made[0].molblock)).toBe(formulaOf(now));
  });
});

/** Labels with a charge set at them, on `at` methyl groups - "=", on one =CH2 - and the compound, by hand. */
const CHARGED: [string, "+" | "-", 1 | 2 | "=", string][] = [
  ["PO3H", "-", 1, "CP(=O)(O)[O-]"],
  ["CO2", "-", 1, "CC(=O)[O-]"],
  ["COO", "-", 1, "CC(=O)[O-]"],
  ["SO3", "-", 1, "CS(=O)(=O)[O-]"],
  ["OSO3", "-", 1, "COS(=O)(=O)[O-]"],
  ["NMe3", "+", 1, "C[N+](C)(C)C"],
  ["NEt3", "+", 1, "C[N+](CC)(CC)CC"],
  ["NMe2Bn", "+", 1, "C[N+](C)(C)Cc1ccccc1"],
  ["N(CH3)3", "+", 1, "C[N+](C)(C)C"],
  ["NHMe2", "+", 1, "C[NH+](C)C"],
  ["NH2Me", "+", 1, "C[NH2+]C"],
  ["NH3", "+", 1, "C[NH3+]"],
  ["OH2", "+", 1, "C[OH2+]"],
  ["PPh3", "+", 1, "C[P+](c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["P(OMe)3", "+", 1, "C[P+](OC)(OC)OC"],
  ["AsPh3", "+", 1, "C[As+](c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["SMe2", "+", 1, "C[S+](C)C"],
  ["py", "+", 1, "C[n+]1ccccc1"],
  ["THF", "+", 1, "C[O+]1CCCC1"],
  ["MeOH", "+", 1, "C[OH+]C"],
  ["MeCN", "+", 1, "C[N+]#CC"],
  ["CMe2", "+", 1, "C[C+](C)C"],
  ["CHPh", "+", 1, "C[CH+]c1ccccc1"],
  ["CHOMe", "+", 1, "C[CH+]OC"],
  ["CHCN", "-", 1, "C[CH-]C#N"],
  ["NTs", "-", 1, "C[N-]S(=O)(=O)c1ccc(C)cc1"],
  ["BF3", "-", 1, "C[B-](F)(F)F"],
  ["BPh3", "-", 1, "C[B-](c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["B(OH)3", "-", 1, "C[B-](O)(O)O"],
  ["NMe2", "+", 2, "C[N+](C)(C)C"],
  ["NHMe", "+", 2, "C[NH+](C)C"],
  ["PPh2", "+", 2, "C[P+](C)(c1ccccc1)c1ccccc1"],
  ["SPh", "+", 2, "C[S+](C)c1ccccc1"],
  ["BPh2", "-", 2, "C[B-](C)(c1ccccc1)c1ccccc1"],
  ["NMe2", "+", "=", "C=[N+](C)C"],
  ["NHMe", "+", "=", "C=[NH+]C"],
  ["OMe", "+", "=", "C=[O+]C"],
];

describe("a charge set at a label", () => {
  /** A carbon with those bonds, on the page. */
  const place = (at: 1 | 2 | "=", side = 1): Model => ({
    atoms: [atom(1, "C", 0, 0), atom(2, "C", -1.3 * side, 0.75), ...(at === 2 ? [atom(3, "C", 1.3 * side, 0.75)] : [])],
    bonds: [tie(11, 1, 2, at === "=" ? 2 : 1), ...(at === 2 ? [tie(12, 1, 3)] : [])],
  });

  it.each(CHARGED)("%s with a %s is that ion in every place, left and right of its bond", (label, sign, at, smiles) => {
    for (const side of [1, -1]) {
      const { s } = page(place(at, side));
      s().writeLabel([1], label);
      s().writeLabel([1], sign);
      const known = drawnOut(smiles);
      is(s().model, smiles, formulaOf(known)!);
      const charge = sign === "+" ? 1 : -1;
      expect(allExpanded(s().model).atoms.map((a) => a.charge ?? 0).filter(Boolean)).toEqual([charge]);
      expect(filesOf(s().model).V2000).toMatch(charge > 0 ? /M {2}CHG {2}1 {3}\d {3}1/ : /M {2}CHG {2}1 {3}\d {2}-1/);
    }
  });

  it.each(CHARGED.filter(([, , at]) => at === 1))("%s typed with its %s last in its letters is that ion in every place, left and right of its bond, nothing said", (label, sign, at, smiles) => {
    for (const side of [1, -1]) {
      const { s } = page(place(at, side));
      s().writeLabel([1], `${label}${sign}`);
      expect(said()).toEqual([]);
      is(s().model, smiles, formulaOf(drawnOut(smiles))!);
    }
  });

  it.each([
    ["Me3N+", "C[N+](C)(C)C", "C4H12N+"],
    ["Ph3P+", "C[P+](c1ccccc1)(c1ccccc1)c1ccccc1", "C19H18P+"],
    ["O3S-", "CS(=O)(=O)[O-]", "CH3O3S-"],
    ["-O2C", "CC(=O)[O-]", "C2H3O2-"],
    ["-O3S", "CS(=O)(=O)[O-]", "CH3O3S-"],
    ["(2-)O3P", "CP(=O)([O-])[O-]", "CH3O3P-2"],
    ["PO3(2-)", "CP(=O)([O-])[O-]", "CH3O3P-2"],
    ["CH2SO3-", "CCS(=O)(=O)[O-]", "C2H5O3S-"],
    ["-O2CCH2", "CCC(=O)[O-]", "C3H5O2-"],
    ["-O2C(HO)CH", "CC(O)C(=O)[O-]", "C3H5O3-"],
    ["Me3N+CH2", "CC[N+](C)(C)C", "C5H14N+"],
    ["CH(OH)PO3(2-)", "CC(O)P(=O)([O-])[O-]", "C2H5O4P-2"],
    ["CH(NH3+)CO2-", "CC([NH3+])C(=O)[O-]", "C3H7NO2"],
  ])("%s typed at a left end is the ion it says", (label, smiles, formula) => {
    const { s } = page(place(1, -1));
    s().writeLabel([1], label);
    expect(said()).toEqual([]);
    is(s().model, smiles, formula);
  });

  it.each([
    ["CH(OH)CO2-", "O=C([O-])C(O)c1ccccc1", "C8H7O3-"],
    ["CH(OH)SO2-", "O=S([O-])C(O)c1ccccc1", "C7H7O3S-"],
    ["CH(OH)OPO3H-", "O=P(O)([O-])OC(O)c1ccccc1", "C7H8O5P-"],
    ["CH2CH(NH3+)CO2-", "O=C([O-])C([NH3+])Cc1ccccc1", "C9H11NO2"],
    ["CH2CH(OH)NHMe2+", "C[NH+](C)C(O)Cc1ccccc1", "C10H16NO+"],
  ])("%s on a phenyl, right of its bond, is the ion it says", (label, smiles, formula) => {
    const { s } = page(chain("Ph", "C"));
    s().writeLabel([2], label);
    expect(said()).toEqual([]);
    is(s().model, smiles, formula);
  });

  it("choline and betaine typed with the charges in their labels' letters are written out whole as SMILES", () => {
    const { s } = page(chain("C", "C", "C", "O"));
    s().writeLabel([1], "NMe3+");
    is(s().model, "OCC[N+](C)(C)C", "C5H14NO+");
    const betaine = page(chain("C", "C", "C"));
    betaine.s().writeLabel([1], "NMe3+");
    betaine.s().writeLabel([3], "CO2-");
    is(betaine.s().model, "C[N+](C)(C)CC(=O)[O-]", "C5H11NO2");
  });

  it("a sign that does not leave the label just its bonds is no charge: words, said as before", () => {
    for (const label of ["NMe2+", "Ph-", "Me-", "NHAc-", "CHO-", "NMe3++"]) {
      const { s } = page(place(1));
      s().writeLabel([1], label);
      expect(said()[0], label).toContain(`Kept as words: ${label} is not an element or a group Meno reads, so it is kept as words`);
      words(s().model, label);
    }
    // (an acid's anion with two bonds, and an ammonium with two)
    for (const label of ["CO2-", "OSO2-", "NMe3+"]) words(page({ ...place(2), atoms: place(2).atoms.map((a) => (a.id === 1 ? { ...a, el: label } : a)) }).s().model, label);
    // (a name the dictionary has with its sign is that compound, and an ion of its own is that ion)
    const { s } = page(place(1));
    for (const label of ["OMe-", "NO2+"]) {
      s().writeLabel([1], label);
      expect(said()[0]).toContain(`${label} is a compound, not a group`);
      words(s().model, label);
    }
    // (and a user's own name that ends in one is what they made it)
    setCustomAbbreviations([{ label: "SO3-", smiles: "*S(=O)(=O)OC", name: "a methyl ester" }]);
    try {
      s().writeLabel([1], "SO3-");
      expect(formulaOf(s().model)).toBe("C2H6O3S");
    } finally {
      setCustomAbbreviations([]);
    }
  });

  it("choline and betaine, typed so, are the compounds, and stay them through Clean-up with every choice of labels", async () => {
    for (const [m, at, smiles, formula] of [
      [chain("HO", "C", "C", "NMe3"), 4, "OCC[N+](C)(C)C", "C5H14NO+"],
      [chain("CO2-", "C", "NMe3"), 3, "[O-]C(=O)C[N+](C)(C)C", "C5H11NO2"],
    ] as const) {
      const { store, s } = page(at === 3 ? { atoms: [atom(1, "O", -1.3, -0.75), atom(2, "C", 0, 0), atom(5, "O", 0, 1.5), atom(4, "C", 1.3, -0.75), atom(3, "NMe3", 2.6, 0)].map((a) => (a.id === 1 ? { ...a, charge: -1 } : a)), bonds: [tie(11, 1, 2), tie(12, 2, 5, 2), tie(13, 2, 4), tie(14, 4, 3)] } : m);
      s().writeLabel([at], "+");
      expect(formulaOf(s().model)).toBe(formula);
      const key = keyOf(drawnOut(smiles));
      expect(keyOf(s().model)).toBe(key);
      for (const labels of ["auto", "kept", "byName", "drawnOut"] as const) {
        await cleanUp(store, 2, { ...CLEAN_UP_DEFAULTS, labels });
        expect(keyOf(s().model), labels).toBe(key);
      }
    }
  });

  it("without it NMe3 and BF3 are words on a carbon, said with the charge they take; set, they are the group, and taken off, words again, said", () => {
    const { s } = page(chain("C", "C", "C"));
    s().writeLabel([3], "NMe3");
    expect(said()).toEqual(["Kept as words: NMe3 takes this bond only as NMe3+: it is kept as words until its + is set. Undo brings the carbon back."]);
    words(s().model, "NMe3");
    useNotices.setState({ notices: [] });
    s().writeLabel([3], "+");
    expect(said()).toEqual([]);
    expect(keyOf(s().model)).toBe(keyOf(drawnOut("CC[N+](C)(C)C")));
    s().writeLabel([1], "BF3");
    expect(said()).toEqual(["Kept as words: BF3 takes this bond only as BF3-: it is kept as words until its - is set. Undo brings the carbon back."]);
  });

  it("on two bonds NMe3 is not advised its charge, with which it is words there too: a charge is advised only where the label is then read", () => {
    const on = (bonds: 1 | 2, label: string) => {
      const { s } = page(place(bonds));
      s().writeLabel([1], label);
      return s().model;
    };
    for (const [label, sign] of [["NMe3", "+"], ["NEt3", "+"], ["NHMe2", "+"], ["NPh3", "+"], ["SMe2", "+"], ["SPh2", "+"], ["N2", "+"], ["BF3", "-"], ["BPh3", "-"], ["SO3", "-"], ["OSO3", "-"], ["PO3H", "-"]] as const) {
      expect(keptAsWords(on(1, label), 1), label).toBe(sign);
      expect(keptAsWords(on(1, label + sign), 1), label + sign).toBeNull();
      const two = on(2, label);
      words(two, label);
      expect(["compound", "nothing"], label).toContain(keptAsWords(two, 1));
      // (N2+ is the diazonium wherever it is, marked there: too many bonds)
      if (label !== "N2") words(on(2, label + sign), label + sign);
    }
    useNotices.setState({ notices: [] });
    on(2, "NMe3");
    expect(said()).toEqual(["Kept as words: NMe3 is a compound, not a group, so it is kept as words, and this atom is no longer a carbon. Undo brings the carbon back."]);
  });

  it("with more bonds than the charge leaves it is marked or words, never written as another compound", () => {
    const two = (label: string, sign: string) => {
      const { s } = page(place(2));
      s().writeLabel([1], label);
      s().writeLabel([1], sign);
      return s().model;
    };
    const mark = (m: Model) => valenceMessage(m.atoms[0].el, marksOf(m).valence.get(1)!);
    expect(mark(two("SMe2", "+"))).toBe("SMe2 does not fit its bonds: a valence of 4, where sulfur takes 3 or 5.");
    expect(mark(two("NHMe2", "+"))).toBe("Too many bonds: a valence of 5, where nitrogen takes at most 4.");
    words(two("PPh3", "+"), "PPh3");
    words(two("BF3", "+"), "BF3");
  });

  it("a group with fewer bonds than its charge leaves it is words, said, and the group once they are drawn; with more, it is marked and keeps its H", () => {
    const { s } = page(chain("C", "C", "NMe2"));
    s().stepCharge(3, 1);
    expect(said()).toEqual(["Kept as words: NMe2+ takes two bonds, and this atom has one: it is kept as words until the other is drawn. Undo brings its charge back as it was."]);
    words(s().model, "NMe2");
    useNotices.setState({ notices: [] });
    s().addAtomBonded(3, 3.9, 0.75);
    expect(said()).toEqual([]);
    expect(keyOf(s().model)).toBe(keyOf(drawnOut("CC[N+](C)(C)C")));
    const more = page(chain("C", "NBoc", "C"));
    more.s().stepCharge(2, 1);
    expect(said()).toEqual(["Kept as words: NBoc+ takes three bonds, and this atom has two: it is kept as words until the other is drawn. Undo brings its charge back as it was."]);
    const over = chain("C", "C", "NHBoc");
    over.atoms[2] = { ...over.atoms[2], charge: -1 };
    expect(formulaOf(over)).toBe("C7H15NO2-");
    expect(valenceMessage("NHBoc", marksOf(over).valence.get(3)!)).toBe("Too many bonds: a valence of 3, where nitrogen takes at most 2.");
  });

  it("the keys on a complete label give the ion it means: CO2H the carboxylate, its charge on the acid's O, and back", () => {
    for (const [el, step, ion, smiles] of [
      ["CO2H", -1, "CO2-", "CC(=O)[O-]"],
      ["SO3H", -1, "SO3-", "CS(=O)(=O)[O-]"],
      ["CH2NH2", 1, "CH2NH3+", "CC[NH3+]"],
      ["N", 1, "N", "C[NH3+]"],
      ["O", -1, "O", "C[O-]"],
    ] as const) {
      const { s } = page(chain("C", el));
      const was = keyOf(s().model);
      s().stepCharge(2, step);
      expect(s().model.atoms.find((a) => a.id === 2)!.el).toBe(ion);
      expect(keyOf(s().model)).toBe(keyOf(drawnOut(smiles)));
      expect(said()).toEqual([]);
      s().stepCharges([2], -step as 1 | -1);
      expect(s().model.atoms.find((a) => a.id === 2)!.el).toBe(el);
      expect(keyOf(s().model)).toBe(was);
    }
  });

  it("a group with a charge of its own takes no other: words, said", () => {
    const { s } = page(chain("C", "C", "NO2"));
    s().stepCharges([3], 1);
    expect(said()).toEqual(["Kept as words: NO2+ does not fit its bonds: it is kept as words. Undo brings its charge back as it was."]);
  });

  it("on a metal a ligand keeps all its H, and the charge is on its bonded atom: Pt(2-) with two NH3+, the Cp(-) of an Fe(2+)", () => {
    const set = (m: Model, el: string, charge: number, metal: number): Model => ({ ...m, atoms: m.atoms.map((a) => (a.el === el ? { ...a, charge } : a.id === 1 ? { ...a, charge: metal } : a)) });
    const FILES = (formula: string) => Array.from({ length: PLACES }, () => formula);
    for (const [m, formula, atoms] of [
      [set(around("Pt", "Cl", "Cl", "NH3", "NH3"), "NH3", 1, -2), "Cl2H6N2Pt", { N: [1, 1], Pt: [-2] }],
      [set(around("Pd", "Cl", "Cl", "PPh3", "PPh3"), "PPh3", 1, -2), "C36H30Cl2P2Pd", { P: [1, 1], Pd: [-2] }],
      [set(around("Pd", "OAc", "OAc"), "OAc", -1, 2), "C4H6O4Pd", { O: [-1, -1], Pd: [2] }],
      [set(around("Fe", "Cp", "Cp"), "Cp", -1, 2), "C10H10Fe", { C: [-1, -1], Fe: [2] }],
    ] as const) {
      expect(formulaOf(m)).toBe(formula);
      expect(formulaOf(allExpanded(m))).toBe(formula);
      const files = filesOf(m);
      if (!formula.includes("Fe")) expect(Object.values(files).map(formulaByNumbers)).toEqual(FILES(formula));
      const said: Record<string, number[]> = {};
      for (const [, el, q] of files.V3000.matchAll(/V30 \d+ (\S+) [^\n]*?CHG=(-?\d+)/g)) (said[el] ??= []).push(Number(q));
      expect(said).toEqual(atoms);
      if (!formula.includes("Fe")) expect(files.V3000).not.toContain("COORD");
    }
  });
});

describe("what is said of a label that is words on a carbon", () => {
  const onCarbon = (el: string): Words | null =>
    keptAsWords({ atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }, { id: 2, x: 1.8, y: 0, r: 0.9, el }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] }, 2);
  const said = (el: string) => wordsSaid(el, onCarbon(el) as Exclude<Words, "nothing">);

  it("a charge is asked for only where the label with it is one Meno reads there", () => {
    for (const [el, sign] of [["NMe3", "+"], ["PPh3", "+"], ["SMe2", "+"], ["N2", "+"], ["BF3", "-"], ["SO3", "-"], ["CO2", "-"], ["PO3H", "-"]]) {
      expect(said(el)).toBe(`${el} takes this bond only as ${el}${sign}: it is kept as words until its ${sign} is set.`);
      expect(onCarbon(el + sign), el).toBeNull();
    }
  });

  it("no second charge is asked for of one that says its own: PO2- and PO3H2- are said to be compounds", () => {
    for (const el of ["PO2-", "PO2\u2212", "PO3H2-"]) expect(said(el)).toBe(`${el} is a compound, not a group, so with this bond on it, it is kept as words.`);
  });
});
