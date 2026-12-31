// The charge of a label in what is copied of it (docs/EDITOR-2D.md, *An ion is typed as it is written*): on the atom that has it where the
// label is read, a salt typed with no space between its ions as one typed with it, and on the star that stands for a label that is not read.
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { chargeInAll } from "../../../../lib/chem/chargeWritten";
import { keptLabel } from "../../../../lib/chem/smartLabel";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { labelReading } from "../utils/labelTyping";
import { drawnSmiles } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { identityOfStructure } from "./identityOf";

/** `label` typed on the end atom of ethane, or on an atom alone, its charge then stepped by `step`. */
function typed(label: string, bonded = true, step: 1 | -1 | 0 = 0) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const x = store.getState().addAtom(0, 0, "C");
  if (bonded) store.getState().addBond(x, store.getState().addAtom(-L, 0, "C"), 1);
  store.getState().writeLabel([x], label);
  if (step) store.getState().stepCharge(x, step);
  return store.getState().model;
}

/** Salts typed with nothing between their ions, on a carbon: as they are typed with a space, and the SMILES by hand. */
const SALTS: [string, string, string][] = [
  ["CO2-Na+", "CO2- Na+", "C(C)(=O)[O-].[Na+]"],
  ["CO2\u2212K+", "CO2\u2212 K+", "C(C)(=O)[O-].[K+]"],
  ["CO2-NH4+", "CO2- NH4+", "C(C)(=O)[O-].[NH4+]"],
  ["SO3-Na+", "SO3- Na+", "S(C)(=O)(=O)[O-].[Na+]"],
  ["PO32-2Na+", "PO32- 2Na+", "P(C)(=O)([O-])[O-].[Na+].[Na+]"],
  ["O-Na+", "O- Na+", "[O-]C.[Na+]"],
  ["NH3+Cl-", "NH3+ Cl-", "[NH3+]C.[Cl-]"],
  ["NMe3+I-", "NMe3+ I-", "[N+](C)(C)(C)C.[I-]"],
  ["N2+BF4-", "N2+ BF4-", "[N+](C)#N.[B-](F)(F)(F)F"],
];

describe("a salt typed with nothing between its ions", () => {
  it.each(SALTS)("%s is %s", (label, spaced, smiles) => {
    expect(keptLabel(label, labelReading)).toBe(spaced);
    expect(drawnSmiles(typed(label))).toBe(smiles);
    expect(identityOfStructure(typed(label)).text).toBe(identityOfStructure(typed(spaced)).text);
  });

  it("is read alone on the page too, each ion counted", () => {
    expect(drawnSmiles(typed("Na+Cl-", false))).toBe("[Na+].[Cl-]");
    expect(drawnSmiles(typed("Ca2+2Cl-", false))).toBe("[Ca+2].[Cl-].[Cl-]");
  });

  it("is none where the hyphen may be a bond, nor where both have one sign", () => {
    // (a methylene's bond to an ammonium, never a carbanion's salt)
    for (const l of ["CH2-NMe3+", "CH2-NH3+", "CH2-CO2-", "NH2+CH2CO2-"]) expect(keptLabel(l, labelReading), l).toBe(l);
  });
});

describe("an alkoxide, a thiolate or an acid's anion alone on the page", () => {
  /** Each written from its charged atom and to it, with its SMILES by hand. */
  const IONS: [string, string, string][] = [
    ["OMe-", "MeO-", "[O-]C"],
    ["OtBu-", "tBuO-", "[O-]C(C)(C)C"],
    ["OPh-", "PhO-", "[O-]C1=CC=CC=C1"],
    ["SPh-", "PhS-", "[S-]C1=CC=CC=C1"],
    ["OAc-", "AcO-", "[O-]C(C)=O"],
    ["OTf-", "TfO-", "[O-]S(=O)(=O)C(F)(F)F"],
  ];
  it.each(IONS)("%s and %s are one", (from, to, smiles) => {
    expect(drawnSmiles(typed(from, false))).toBe(smiles);
    expect(drawnSmiles(typed(to, false))).toBe(smiles);
    expect(typed(to, false).atoms[0].el).toBe(to);
  });

  it("stands beside its cation, and is no group on a bond, nor read of a plus or a carbonyl", () => {
    expect(drawnSmiles(typed("MeO- Na+", false))).toBe("[O-]C.[Na+]");
    expect(drawnSmiles(typed("Na+ MeO-", false))).toBe("[Na+].[O-]C");
    expect(drawnSmiles(typed("MeO-"))).toBe("[*-]C");
    expect(drawnSmiles(typed("MeO+", false))).toBe("[*+]");
    expect(drawnSmiles(typed("PhCO-", false))).toBe("[*-]");
  });
});

describe("a label Meno does not read", () => {
  it("is a star with the charge its letters say, or the one set at it", async () => {
    expect(drawnSmiles(typed("Nu-"))).toBe("[*-]C");
    expect(drawnSmiles(typed("E+", false))).toBe("[*+]");
    expect(drawnSmiles(typed("M2+", false))).toBe("[*+2]");
    expect(drawnSmiles(typed("Nu", true, -1))).toBe("[*-]C");
    expect(drawnSmiles(typed("Nu"))).toBe("*C");
    // (as it is read back)
    expect(drawnSmiles(await structureFromSmiles("[*-]C"))).toBe("[*-]C");
  });

  it("has the charges of ions side by side together, and none said where what they come to is not told", () => {
    expect(drawnSmiles(typed("Foo+ Cl-"))).toBe("*C");
    expect(chargeInAll("M2+ Cl-")).toBe(1);
    expect(chargeInAll("CH(NH3+)Foo-")).toBeNull();
    expect(chargeInAll("Cl-H3N+")).toBeNull();
    expect(drawnSmiles(typed("CH(NH3+)Foo-"))).toBe("*C");
    expect(chargeInAll("t-Foo+")).toBeNull();
    expect(chargeInAll("Foo")).toBe(0);
  });
});
