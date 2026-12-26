/**
 * Labels that are an ion with its counterion beside it, or that hold an acid's H on its P, typed as they are on the page and read as
 * *Copy as SMILES* and the formula read them (docs/CTFILE.md, *A label on its bonds*). Known answers: formulas counted by hand - ethyl(triphenyl)phosphonium
 * chloride C2H5 + P + 3 C6H5 + Cl = C20H20ClP -, and where a compound's charge and H are by its name: a phosphonium's on P, a phosphinic
 * acid's H on P beside one =O and one OH.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { readsAsNothing } from "../../../../lib/chem/abbreviations";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { drawnSmiles } from "./drawnSmiles";
import { labelsDrawnOut } from "./identityOf";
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
  return { el: model.atoms.find((a) => a.id === x)!.el, smiles: drawnSmiles(model), formula: said };
}
const PH = "C1=CC=CC=C1";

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
