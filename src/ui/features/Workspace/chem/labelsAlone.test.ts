/**
 * Labels that stand for a molecule by themselves, and a diazonium's, typed as they are on the page and read as *Copy as SMILES*, the formula
 * and the electron count read them (docs/CTFILE.md, *A label on its bonds*). Known answers: formulas counted by hand - IMes an imidazole ring
 * C3H2N2 with two mesityls C9H11, C21H24N2, its carbene carbon with no H -, nitric oxide's 7 + 8 electrons and nitrogen dioxide's
 * 7 + 2 x 8, an odd number each, so one unpaired.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { electronsOf } from "../../../../lib/chem/electrons";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { smilesToCopy } from "./drawnSmiles";
import { labelsDrawnOut } from "./identityOf";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";

/** `label` typed on an atom of its own, or at the end of these bonds, each to a carbon but the last, `to`. */
function typed(label: string, orders: readonly (1 | 2)[] = [], to = "C") {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const x = store.getState().addAtom(0, 0, "C");
  orders.forEach((order, k) => store.getState().addBond(x, store.getState().addAtom(k ? L : -L, 0, to), order));
  store.getState().writeLabel([x], label);
  const { model } = store.getState();
  const out = labelsDrawnOut(model);
  const formula = formulaOfDrawn(out);
  const at = new Map(out.atoms.map((a, i) => [a.id, i]));
  const pieces = electronsOf(out.atoms, out.bonds.map((b) => ({ ...b, a: at.get(b.a)!, b: at.get(b.b)! })));
  const atom = model.atoms.find((a) => a.id === x)!;
  return { el: atom.el, charge: atom.charge ?? 0, smiles: smilesToCopy(model).smiles, formula: formula && formulaWritten(formula), electrons: pieces.map((p) => p.electrons), multiplicity: pieces.map((p) => p.multiplicity) };
}

describe("a label that is a molecule by itself", () => {
  it("NO is nitric oxide and NO2 nitrogen dioxide, a radical each, with no H; on a carbon they are the nitroso and the nitro group", () => {
    expect(typed("NO")).toMatchObject({ smiles: "[N]=O", formula: "NO", electrons: [15], multiplicity: [2] });
    expect(typed("NO2")).toMatchObject({ smiles: "[N+](=O)[O-]", formula: "NO2", electrons: [23], multiplicity: [2] });
    expect(typed("NO", [1])).toMatchObject({ smiles: "N(C)=O", formula: "CH3NO" });
    expect(typed("NO2", [1])).toMatchObject({ smiles: "[N+](C)(=O)[O-]", formula: "CH3NO2" });
  });

  it("an N-heterocyclic carbene's name is the carbene, paired, with no H on its carbon; on a metal it lends that pair", () => {
    expect(typed("IMes")).toMatchObject({ formula: "C21H24N2", multiplicity: [1] });
    expect(typed("SIMes").formula).toBe("C21H26N2");
    expect(typed("IPr").formula).toBe("C27H36N2");
    expect(typed("SIPr").formula).toBe("C27H38N2");
    expect(typed("IMes").smiles).toContain("[C]2)");
    expect(typed("IMes", [1], "Pd").smiles).toContain("[C]2->[Pd]");
    // (a phosphine alone, which lends a pair too, has the H it has)
    expect(typed("PPh3").formula).toBe("C18H15P");
  });
});

describe("N2+", () => {
  it("on a carbon is the diazonium, one charge, on the N bonded; bonded to nothing, words with their charge; with no charge, words", () => {
    expect(typed("N2+", [1])).toMatchObject({ el: "N2", charge: 1, smiles: "[N+](C)#N", formula: "CH3N2+" });
    expect(typed("N2+").smiles).toBe("[*+]");
    expect(typed("N2", [1]).smiles).toBe("*C");
    // (an ion of one atom is what it was)
    expect(typed("Ca2+")).toMatchObject({ el: "Ca", charge: 2 });
    expect(typed("O2-")).toMatchObject({ el: "O", charge: -2 });
  });
});
