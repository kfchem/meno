/**
 * What a label is on the bonds of its atom: the atom and what it carries in a chain or a ring (CHOH, CO2Na, SiMe2), a ligand on a metal,
 * and words where it names a compound (MeOH on a carbon) - never a whole molecule hung on a bond. The known answers are by hand: each
 * compound's formula, and the same compound with every atom drawn; the files are read by their own numbers (testdata/contractedBlock).
 */
import { describe, expect, it, vi } from "vitest";
import { useNotices } from "../../../notices";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { drawnSmiles } from "./drawnSmiles";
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
  expect(read(m)).toEqual({ key, formula, files: Array.from({ length: PLACES }, () => formula) });
  expect(keyOf(drawnOut(drawnSmiles(m)))).toBe(key);
  const byHand = bondedByNumbers(blockOf(known));
  for (const [kind, text] of Object.entries(filesOf(m))) expect(bondedByNumbers(text), kind).toBe(byHand);
  const out = allExpanded(m);
  expect(out.atoms.every((a) => /^[A-Z][a-z]?$/.test(a.el))).toBe(true);
  expect(read(out)).toEqual({ key, formula, files: Array.from({ length: PLACES }, () => formula) });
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

  it("alone on the page a label is what it was: CHOH and MeOH are molecules, CO2H the group", () => {
    const alone = (label: string) => chain(label);
    expect(read(alone("CHOH"))).toMatchObject({ key: keyOf(drawnOut("C=O")), formula: "CH2O" });
    expect(read(alone("CHOMe"))).toMatchObject({ key: keyOf(drawnOut("CC=O")), formula: "C2H4O" });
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
    for (const label of ["MeOH", "THF", "NH3"]) {
      const { s } = page(chain("C", "C", "C"));
      s().writeLabel([3], label);
      expect(s().model.atoms[2].el).toBe(label);
      expect(said()).toEqual([`Kept as words: ${label} is a compound, not a group, so it is kept as words, and this atom is no longer a carbon. Undo brings the carbon back.`]);
      words(s().model, label);
    }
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
    expect(said()).toEqual(["Kept as words: PPh3 is a compound, not a group, so with this bond on it, it is kept as words. Undo brings the bond back as it was."]);
    const amine = page(chain("C", "C", "C", "NHBoc"));
    amine.s().deleteAtom(1);
    expect(said()).toEqual([]);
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
});
