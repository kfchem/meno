/**
 * Known answers for an adduct written as two labels, its donor's on one end of a bond and its acceptor's on the other - PMe3 and BH3 -,
 * whichever was typed first: the hydrogens are the compound's as it stands, in a file and with either label drawn out before the other,
 * and Clean up lays it out, its labels kept or drawn out. Formulas by hand: the donor's own and the acceptor's own, added.
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { takenByLine } from "../../../../lib/chem/perception/hydrogens";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { sameAtomsHeld } from "./atomsHeld";
import { cleanUp } from "./cleanUp";
import { undrawnHydrogens } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { identityOfStructure, labelsDrawnOut, lentFormDrawn } from "./identityOf";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no worker");
  },
}));

/** Donor, acceptor, formula, and the hydrogens on the acceptor's atom. */
const ADDUCTS: [string, string, string, number][] = [
  ["PMe3", "BH3", "C3H12BP", 3],
  ["NH3", "BH3", "BH6N", 3],
  ["SMe2", "BH3", "C2H9BS", 3],
  ["THF", "BH3", "C4H11BO", 3],
  ["PPh3", "BH3", "C18H18BP", 3],
  ["PCy3", "BH3", "C18H36BP", 3],
  ["py", "BH3", "C5H8BN", 3],
  ["OEt2", "BF3", "C4H10BF3O", 0],
  ["NMe3", "AlMe3", "C6H18AlN", 0],
  ["PMe3", "BH2Cl", "C3H11BClP", 2],
  ["NMe3", "BHEt2", "C7H20BN", 1],
  ["NEt3", "AlH3", "C6H18AlN", 3],
];

/** Two atoms and a bond between them, `first` typed on the left one, then `second` on the other. */
function typed(first: string, second: string) {
  const doc = createWorkspaceDocument();
  const model: Model = { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.9 }, { id: 2, el: "C", x: 1.8, y: 0, r: 0.9 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] };
  doc.reset({ ...doc.getState(), model, nextId: 50 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().writeLabel([1], first);
  store.getState().writeLabel([2], second);
  return store;
}

const formula = (m: Model) => formulaWritten(formulaOfDrawn(labelsDrawnOut(m))!);
const saved = (m: Model) => moleculesToEditorModel(readMoleculesFromText(writeMolfile(m), "mol")).model as Model;
/** The hydrogens of the atom that takes the pair. */
const taken = (m: Model) => {
  const out = labelsDrawnOut(m);
  return undrawnHydrogens(out).get(out.atoms.find((a) => ["B", "Al"].includes(a.el))!.id) ?? 0;
};

describe.each(ADDUCTS)("%s and %s on one bond", (donor, acceptor, is, hs) => {
  it.each([[donor, acceptor], [acceptor, donor]])("%s first, then %s: the compound's hydrogens, on the page and in a file", (first, second) => {
    const m = typed(first, second).getState().model;
    expect(m.atoms.map((a) => a.el)).toEqual([first, second]);
    expect(formula(m)).toBe(is);
    expect(taken(m)).toBe(hs);
    expect(formula(saved(m))).toBe(is);
    expect(identityOfStructure(saved(m)).text).toBe(identityOfStructure(m).text);
    expect(sameAtomsHeld(m, labelsDrawnOut(m))).toBe(true);
  });

  it.each([[donor, acceptor], [acceptor, donor]])("%s first, then %s: drawn out, either label before the other", (first, second) => {
    const was = identityOfStructure(typed(first, second).getState().model).text;
    for (const order of [[1, 2], [2, 1]]) {
      const store = typed(first, second);
      for (const id of order) store.getState().expandAbbreviation(id);
      const m = store.getState().model;
      expect(m.atoms.some((a) => [donor, acceptor].includes(a.el))).toBe(false);
      expect([formula(m), taken(m), identityOfStructure(m).text]).toEqual([is, hs, was]);
    }
  });

  it.each([[donor, acceptor], [acceptor, donor]])("%s first, then %s: Clean up lays it out, its labels kept, as Meno chooses or drawn out", async (first, second) => {
    for (const labels of ["kept", "auto", "drawnOut"] as const) {
      const store = typed(first, second);
      const { model, setSel } = store.getState();
      const was = identityOfStructure(model).text;
      const part = { atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set(model.bonds.map((b) => b.id)) };
      setSel(part);
      await cleanUp(store, [...part.atoms], { ...CLEAN_UP_DEFAULTS, labels }, { part });
      const now = store.getState().model;
      expect([formula(now), taken(now), identityOfStructure(now).text]).toEqual([is, hs, was]);
    }
  });
});

describe("a valence stated and a pair lent", () => {
  it("the atom that takes the pair counts one bond fewer, and any other keeps what it states", () => {
    expect(takenByLine({ el: "B", valence: 4 }, { order: 1 }).valence).toBe(3);
    expect(takenByLine({ el: "B", valence: 3 }, { order: 1, coordination: true }).valence).toBe(3);
    expect(takenByLine({ el: "B" }, { order: 1 })).toEqual({ el: "B" });
  });

  it("H3N-BH3 with both valences set, by an arrow or by a line that lends, is written [NH3+][BH3-]", () => {
    for (const as of [{ dative: true }, { coordination: true }]) {
      const m: Model = {
        atoms: [{ id: 1, el: "N", x: 0, y: 0, r: 0.9, valence: 3 }, { id: 2, el: "B", x: 1.8, y: 0, r: 0.9, valence: 3 }],
        bonds: [{ id: 3, a: 1, b: 2, order: 1, ...as }],
      };
      expect(formulaWritten(formulaOfDrawn(m)!)).toBe("BH6N");
      expect(lentFormDrawn(m).atoms.map((a) => [a.el, a.charge, a.valence])).toEqual([["N", 1, 4], ["B", -1, 4]]);
      expect(smilesToCopy(m).smiles).toBe("[NH3+][BH3-]");
    }
  });
});
