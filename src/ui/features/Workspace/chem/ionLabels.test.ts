/**
 * Labels that are an ion with its counterion beside it, or that hold an acid's H on its P, typed as they are on the page and read as
 * *Copy as SMILES* and the formula read them (docs/CTFILE.md, *A label on its bonds*). Known answers: formulas counted by hand - ethyl(triphenyl)phosphonium
 * chloride C2H5 + P + 3 C6H5 + Cl = C20H20ClP -, and where a compound's charge and H are by its name: a phosphonium's on P, a phosphinic
 * acid's H on P beside one =O and one OH.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { readsAsNothing } from "../../../../lib/chem/abbreviations";
import { readOnBonds } from "../../../../lib/chem/labelOnBonds";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { forFlatReaders } from "./drawing";
import { drawnSmiles } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { blockOf } from "./blocks3d";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";

/** `label` typed on the end atom of ethane - its bond on the left of its letters, or on their right -, as the page keeps it. */
function typed(label: string, side: "right" | "left" = "right") {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const x = store.getState().addAtom(0, 0, "C");
  store.getState().addBond(x, store.getState().addAtom(side === "right" ? -L : L, 0, "C"), 1);
  store.getState().writeLabel([x], label);
  const { model } = store.getState();
  const formula = formulaOfDrawn(labelsDrawnOut(model));
  const said = formula && formulaWritten(formula);
  return { model, el: model.atoms.find((a) => a.id === x)!.el, smiles: drawnSmiles(model), formula: said };
}
const PH = "C1=CC=CC=C1";
const keyOf = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;

describe("a phosphonium's halide typed as one label", () => {
  it("is the P+ with its three groups and the halide beside it, by any halogen but fluorine and behind a CH2 too", () => {
    expect(typed("PPh3Br")).toMatchObject({ smiles: `[P+](C)(${PH})(${PH})${PH}.[Br-]`, formula: "C19H18BrP" });
    expect(typed("PPh3Cl")).toMatchObject({ smiles: `[P+](C)(${PH})(${PH})${PH}.[Cl-]`, formula: "C19H18ClP" });
    expect(typed("CH2PPh3Cl")).toMatchObject({ smiles: `C(C)[P+](${PH})(${PH})${PH}.[Cl-]`, formula: "C20H20ClP" });
    expect(typed("PMe3I")).toMatchObject({ smiles: "[P+](C)(C)(C)C.[I-]", formula: "C4H12IP" });
    // (typed as on a bond's left)
    expect(typed("BrPh3P", "left")).toMatchObject({ el: "PPh3Br", formula: "C19H18BrP" });
  });

  it("is words alone, and leaves a P with five bonds where its halogens are fluorine or more than one", () => {
    expect(readsAsNothing("PPh3Br")).toBe(true);
    expect(typed("PCl4").smiles).toBe("P(C)(Cl)(Cl)(Cl)Cl");
    expect(typed("PPh3F").smiles).toBe(`P(C)(${PH})(${PH})(${PH})F`);
  });
});

const PH3 = `(${PH})(${PH})${PH}`;
const TF = "S(=O)(=O)C(F)(F)F";
/** Oniums' salts as chemists write them on a carbon, each the end of an ethane: the SMILES, one ion beside the other, and the formula counted by hand - CH3 + N + 3 CH3 + I = C4H12IN. */
const SALTS: [label: string, smiles: string, formula: string][] = [
  ["PPh3OTf", `[P+](C)${PH3}.[O-]${TF}`, "C20H18F3O3PS"],
  ["PPh3BF4", `[P+](C)${PH3}.[B-](F)(F)(F)F`, "C19H18BF4P"],
  ["PPh3PF6", `[P+](C)${PH3}.[P-](F)(F)(F)(F)(F)F`, "C19H18F6P2"],
  ["PPh3OTs", `[P+](C)${PH3}.[O-]S(=O)(=O)C=1C=CC(C)=CC1`, "C26H25O3PS"],
  ["PPh3ClO4", `[P+](C)${PH3}.[O-]Cl(=O)(=O)=O`, "C19H18ClO4P"],
  ["PPh3BPh4", `[P+](C)${PH3}.[B-](${PH})${PH3}`, "C43H38BP"],
  ["PPh3NTf2", `[P+](C)${PH3}.[N-](${TF})${TF}`, "C21H18F6NO4PS2"],
  ["PPh3OAc", `[P+](C)${PH3}.[O-]C(C)=O`, "C21H21O2P"],
  ["CH2PPh3OTf", `C(C)[P+]${PH3}.[O-]${TF}`, "C21H20F3O3PS"],
  ["AsPh3BF4", `[As+](C)${PH3}.[B-](F)(F)(F)F`, "C19H18AsBF4"],
  ["NMe3I", "[N+](C)(C)(C)C.[I-]", "C4H12IN"],
  ["NMe3OTf", `[N+](C)(C)(C)C.[O-]${TF}`, "C5H12F3NO3S"],
  ["NMe3BF4", "[N+](C)(C)(C)C.[B-](F)(F)(F)F", "C4H12BF4N"],
  ["NMe3OH", "[N+](C)(C)(C)C.[OH-]", "C4H13NO"],
  ["NMe3F", "[N+](C)(C)(C)C.[F-]", "C4H12FN"],
  ["NEt3Br", "[N+](C)(CC)(CC)CC.[Br-]", "C7H18BrN"],
  ["N(CH3)3I", "[N+](C)(C)(C)C.[I-]", "C4H12IN"],
  ["CH2NMe3Cl", "C(C)[N+](C)(C)C.[Cl-]", "C5H14ClN"],
  ["CH2CH2NMe3I", "C(C)C[N+](C)(C)C.[I-]", "C6H16IN"],
  ["NH3Cl", "[NH3+]C.[Cl-]", "CH6ClN"],
  ["NH3OTf", `[NH3+]C.[O-]${TF}`, "C2H6F3NO3S"],
  ["NH2HCl", "[NH3+]C.[Cl-]", "CH6ClN"],
  ["NHMe2Cl", "[NH+](C)(C)C.[Cl-]", "C3H10ClN"],
  ["NMe2HCl", "[NH+](C)(C)C.[Cl-]", "C3H10ClN"],
  ["SMe2OTf", `[S+](C)(C)C.[O-]${TF}`, "C4H9F3O3S2"],
  ["SMe2I", "[S+](C)(C)C.[I-]", "C3H9IS"],
  ["SPh2BF4", `[S+](C)(${PH})${PH}.[B-](F)(F)(F)F`, "C13H13BF4S"],
  ["SePh2BF4", `[Se+](C)(${PH})${PH}.[B-](F)(F)(F)F`, "C13H13BF4Se"],
  ["N2BF4", "[N+](C)#N.[B-](F)(F)(F)F", "CH3BF4N2"],
  ["N2Cl", "[N+](C)#N.[Cl-]", "CH3ClN2"],
];

describe("an onium's salt typed as one label", () => {
  it.each(SALTS)("%s is the cation and the anion beside it, in SMILES and in the formula, and says so from the left of a bond too", (label, smiles, formula) => {
    const here = typed(label);
    expect(here).toMatchObject({ smiles, formula });
    expect(typed(label, "left")).toMatchObject({ smiles: here.smiles, formula });
    expect(readsAsNothing(label)).toBe(true);
  });

  it.each(SALTS)("%s is the same salt out of a file of either form, and is two ions as the 3D plugin is asked for it", async (label, smiles) => {
    const { model } = typed(label);
    const key = keyOf(await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style)));
    expect(keyOf(model)).toBe(key);
    for (const version of ["V2000", "V3000"] as const) {
      const file = writeMolfile(forFlatReaders(model), { title: "", version });
      expect(keyOf(editorModelOf((await processFileContent("a.mol", file)).model) as Model), version).toBe(key);
    }
    const charges = labelsDrawnOut(model).atoms.flatMap((a) => a.charge ?? []);
    const sent = [...blockOf(model).molblock.matchAll(/CHG=(-?\d+)/g)].map((m) => Number(m[1]));
    expect([sent.reduce((n, q) => n + q, 0), sent.length]).toEqual([charges.reduce((n, q) => n + q, 0), charges.filter((q) => q).length]);
    expect(sent.length).toBeGreaterThan(1);
  });

  it("typed as it is drawn on a bond's left is the same label", () => {
    for (const [turned, label] of [["TfOPh3P", "PPh3OTf"], ["F4BPh3P", "PPh3BF4"], ["IMe3N", "NMe3I"], ["ClH3N", "NH3Cl"], ["TfOMe2S", "SMe2OTf"], ["ClMe3NH2C", "CH2NMe3Cl"]]) expect(typed(turned, "left")).toMatchObject({ el: label, smiles: typed(label).smiles });
  });

  it("stays words where the letters do not say one structure: half a calcium, and an O between a group and an S, a sulfoxide's or a sulfenate's", () => {
    for (const [label, side] of [["CO2Ca", "right"], ["CO2HNa", "right"], ["MeOS", "left"], ["PhOS", "left"]] as const) expect(typed(label, side), label).toMatchObject({ el: label, formula: null });
  });

  it("is on one bond to an atom of a compound only: on a palladium, between two carbons and on a double bond the letters stay words", () => {
    for (const label of ["PPh3Br", "PPh3OTf", "NMe3I", "NH3Cl", "SMe2OTf"]) {
      expect(readOnBonds(label, [{ order: 1, to: { el: "C" } }])).toMatchObject({ takes: 1 });
      expect(readOnBonds(label, [{ order: 1, to: { el: "Pd" } }])).toBeNull();
      expect(readOnBonds(label, [{ order: 1, to: { el: "C" } }, { order: 1, to: { el: "C" } }])).toBeNull();
      expect(readOnBonds(label, [{ order: 2, to: { el: "C" } }])).toBeNull();
    }
  });

  it("is never made of a label that is no salt: a phosphine and its oxide, a sulfone, an amide, a P with five bonds, and too few groups for a cation", () => {
    const same: [string, string][] = [
      ["P(O)Ph2", `P(C)(${PH})(${PH})=O`],
      ["PPh2", `P(C)(${PH})${PH}`],
      ["SO2Me", "S(C)(C)(=O)=O"],
      ["SOMe", "S(C)(C)=O"],
      ["SO2NMe2", "S(C)(N(C)C)(=O)=O"],
      ["NMeOMe", "N(C)(C)OC"],
      ["NMeOTf", `N(C)(C)O${TF}`],
      ["NTf2", `N(C)(${TF})${TF}`],
      ["OTf", `O(C)${TF}`],
      ["PPh2Cl2", `P(C)(${PH})(${PH})(Cl)Cl`],
      ["PCl4", "P(C)(Cl)(Cl)(Cl)Cl"],
      ["PPh3F", `P(C)(${PH})(${PH})(${PH})F`],
      ["P(O)Cl2", "P(C)(=O)(Cl)Cl"],
      ["SF5", "S(C)(F)(F)(F)(F)F"],
      ["SiMe2Cl", "[Si](C)(C)(C)Cl"],
    ];
    for (const [label, smiles] of same) expect(typed(label).smiles, label).toBe(smiles);
    for (const words of ["PPh2Cl", "PMe2I", "NMe2Cl", "NMe2OTf", "SMeOTf", "SMe2", "PPh3", "NMe3", "NMe3Cl2", "N2OAc", "SMe2F", "S(OMe)2BF4"]) expect(typed(words).smiles, words).toBe("*C");
  });
});

describe("an acid's silver or thallium salt, and a metal behind an O", () => {
  it("is the acid's anion and its metal's ion, as sodium's is; one calcium to one acid is no salt and stays words", () => {
    expect(typed("CO2Ag")).toMatchObject({ smiles: "C(C)(=O)[O-].[Ag+]", formula: "C2H3AgO2" });
    expect(typed("AgO2C", "left")).toMatchObject({ el: "CO2Ag", formula: "C2H3AgO2" });
    expect(typed("SO3Ag").smiles).toBe("S(C)(=O)(=O)[O-].[Ag+]");
    expect(typed("CO2Tl").smiles).toBe("C(C)(=O)[O-].[Tl+]");
    expect(typed("CO2Na").smiles).toBe("C(C)(=O)[O-].[Na+]");
    expect(typed("CO2Ca").smiles).toBe("*C");
  });

  it("never puts the metal on the carbon with the O doubly bonded to it: OAg is an alkoxide's, OCu words, and ONp 4-nitrophenoxy, no neptunium's", () => {
    expect(typed("OAg").smiles).toBe("[O-]C.[Ag+]");
    for (const label of ["OCu", "OPd"]) expect(typed(label).smiles, label).toBe("*C");
    expect(typed("ONp")).toMatchObject({ smiles: "O(C)C=1C=CC(=CC1)[N+](=O)[O-]", formula: "C7H7NO3" });
  });
});

describe("a phosphorus acid's two O and two H", () => {
  it("are an =O, an OH and an H on the P: a phosphinic acid, an H-phosphonate; P(OH)2 written out is as it says", () => {
    expect(typed("PO2H2")).toMatchObject({ smiles: "P(C)(=O)O", formula: "CH5O2P" });
    expect(typed("OPO2H2")).toMatchObject({ smiles: "O(C)P(=O)(O)[H]", formula: "CH5O3P" });
    expect(typed("P(OH)2")).toMatchObject({ smiles: "P(C)(O)O", formula: "CH5O2P" });
    expect(typed("PO3H2")).toMatchObject({ smiles: "P(C)(=O)(O)O", formula: "CH5O3P" });
  });
});

describe("a label typed as on a bond's left", () => {
  it("is never a name it spells backwards by chance: DOC is no cyclooctadiene, and COD and Ph3P are what they were", () => {
    expect(typed("DOC", "left")).toMatchObject({ el: "DOC", smiles: "*C" });
    expect(typed("COD", "left").el).toBe("COD");
    expect(typed("MeO2C", "left")).toMatchObject({ el: "CO2Me", smiles: "C(C)(=O)OC" });
  });
});
