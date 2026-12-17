/**
 * Words on the page made an atom label (docs/EDITOR-2D.md, *Text*, *Made an atom label*; chem/wordsAsLabel): known answers - PF6 with a
 * minus, BF4-, OMe - the words read as a label typed on an atom is, one atom made where they were, one step that one undo takes back;
 * and words that read as no label - "cat." - not made one, why said.
 */
import { describe, expect, it, vi } from "vitest";
import type { WordsMark } from "../../../../lib/chem/captions";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, storeOf } from "../store";
import type { Model } from "../store/types";
import { labelBoxes } from "../utils/freePlace";
import { structuresOf } from "../workflow/entries";
import { cleanUp } from "./cleanUp";
import { drawnSmiles } from "./drawnSmiles";
import { labelsDrawnOut } from "./identityOf";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";
import { atomLabelOffered, labelOfWords, wordsMadeLabel } from "./wordsAsLabel";

// (a Clean-up after, of a lone label: the plugin stood in for, as chem/cleanUpWith.test.ts stands in for it - testdata/flatSeed)
vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string, args: { smiles?: string }) => {
      if (op !== "from_smiles") throw new Error(`not asked here: ${op}`);
      const { flatMolfile } = await import("./testdata/flatSeed");
      return { molblock: flatMolfile(args.smiles!) };
    },
  }),
}));

/** A page holding words `text` at (4, -2) - their letters marked as given - and the drawing `model`; its document and store. */
function page(text: string, marks?: WordsMark[], model: Model = { atoms: [], bonds: [] }) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 20, captions: [{ id: 7, x: 4, y: -2, text, ...(marks ? { marks } : {}) }], nextCaptionId: 8 });
  // (the store a canvas is drawn from, made for its document as the app makes it: store `storeOf`)
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/** *Make atom label* pressed on words `text`: the page after, and what its menu offered. */
function made(text: string, marks?: Parameters<typeof page>[1]) {
  const p = page(text, marks);
  const offered = atomLabelOffered(p.store, 7);
  if (!offered || !("run" in offered)) throw new Error(`not offered: ${JSON.stringify(offered)}`);
  offered.run();
  return { ...p, model: p.store.getState().model, atom: p.store.getState().model.atoms[0] };
}

/** What Meno reads a drawing as: its formula (Hill order, the charge after it) and its SMILES, each label drawn out as the drawing's identity reads it. */
const read = (m: Model) => ({ formula: formulaWritten(formulaOfDrawn(labelsDrawnOut(m))!), smiles: drawnSmiles(m) });

/** An atom's chemistry, its id and place aside. */
const chem = ({ id: _id, x: _x, y: _y, ...rest }: Model["atoms"][number]) => rest;

describe("words made an atom label", () => {
  it('"PF6" with a minus, the 6 lowered and the minus raised: one atom labelled PF6, charge -1 - formula F6P, the SMILES of hexafluorophosphate - a structure of its own, and no words left', () => {
    const { store, model, atom } = made("PF6\u2212", [{ from: 2, to: 3, script: "sub" }, { from: 3, to: 4, script: "sup" }]);
    expect(store.getState().captions).toEqual([]);
    expect(model.atoms.length).toBe(1);
    expect(model.bonds).toEqual([]);
    // (the label as Meno writes a whole ion itself, its charge last: PF6-)
    expect(atom.el).toBe("PF6-");
    const f = formulaOfDrawn(labelsDrawnOut(model))!;
    expect([[...f.counts].sort(), f.charge]).toEqual([[["F", 6], ["P", 1]], -1]);
    expect(read(model)).toEqual({ formula: "F6P-", smiles: "[P-](F)(F)(F)(F)(F)F" });
    // (a structure of its own, selected as any is)
    expect(structuresOf(model)).toEqual([[atom.id]]);
    store.getState().selectAll();
    expect([...store.getState().sel.atoms]).toEqual([atom.id]);
  });

  it("one step, named so: one undo brings the words back - the same words, marks and place - and no atom; redo the atom again", () => {
    const marks: WordsMark[] = [{ from: 2, to: 3, script: "sub" }];
    const { doc, store, atom } = made("PF6-", marks);
    expect([doc.history().undoDepth, doc.history().undoLabel]).toEqual([1, "make atom label"]);
    doc.undo();
    expect(store.getState().captions).toEqual([{ id: 7, x: 4, y: -2, text: "PF6-", marks }]);
    expect(store.getState().model.atoms).toEqual([]);
    doc.redo();
    expect(store.getState().model.atoms).toEqual([atom]);
    expect(store.getState().captions).toEqual([]);
  });

  it("BF4- and OMe: the label as written, read as a label typed alone on the page is - tetrafluoroborate; OMe's O given its H, methanol", () => {
    const bf4 = made("BF4-");
    expect([bf4.atom.el, read(bf4.model)]).toEqual(["BF4-", { formula: "BF4-", smiles: "[B-](F)(F)(F)F" }]);
    const ome = made("OMe");
    expect([ome.atom.el, read(ome.model)]).toEqual(["OMe", { formula: "CH4O", smiles: "OC" }]);
  });

  it("its letters where the words were: the middle of the label's ink at the words' middle", () => {
    for (const text of ["PF6-", "OMe", "Na+"]) {
      const { doc, model } = made(text);
      const [ink] = labelBoxes(model, styleOf(doc.getState().style));
      expect([(ink.x0 + ink.x1) / 2, (ink.y0 + ink.y1) / 2].map((v) => v.toFixed(9)), text).toEqual(["4.000000000", "-2.000000000"]);
    }
  });

  it("the atom a label typed on a lone atom makes, word for word: an element with its charge and mass number, a carbon written out, a group named as an element is held, an Rgroup, a reagent", () => {
    // (AcH as typed: actinium with its H, as the label reader reads it - not the group it names)
    for (const text of ["PF6-", "OMe", "Na+", "Cl-", "13C", "C", "Ac", "Ts", "AcH", "R1", "THF", "Et3N", "X"]) {
      const { atom } = made(text);
      const typed = page("", undefined, { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }], bonds: [] });
      typed.store.getState().writeLabel([1], text);
      expect(chem(atom), text).toEqual(chem(typed.store.getState().model.atoms[0]));
    }
  });

  it("a minus sign written as the keyboard's hyphen, and full-width letters as the ordinary ones: the label Meno writes, which a Clean-up then leaves as it is", async () => {
    expect(labelOfWords("PF6\u2212")).toEqual({ label: "PF6-" });
    expect(labelOfWords("\uff30\uff26\uff16\uff0d")).toEqual({ label: "PF6-" });
    expect(labelOfWords("  BF4-\n")).toEqual({ label: "BF4-" });
    const { doc, store } = made("PF6\u2212");
    await cleanUp(store, null);
    expect([doc.history().undoDepth, store.getState().model.atoms.map((a) => a.el)]).toEqual([1, ["PF6-"]]);
  });
});

describe("words that make no atom label", () => {
  it('"cat.", "rt", a sentence, words on two lines, a charge alone and a formula not read as written: the row grey, why in its tip; nothing changed', () => {
    const why = (text: string) => {
      const p = page(text);
      const offered = atomLabelOffered(p.store, 7);
      expect(wordsMadeLabel(p.doc.getState(), 7)).toBe(p.doc.getState());
      return offered && "why" in offered ? offered.why : offered;
    };
    expect(why("cat.")).toBe('"cat." is not an element, a group or a formula Meno reads.');
    expect(why("rt")).toBe('"rt" is not an element, a group or a formula Meno reads.');
    expect(why("K2CO3, DMF, 60 \u00b0C, then H2O")).toBe("These words are not an element, a group or a formula Meno reads.");
    // (quoted up to 24 letters, a line's worth in the tip)
    expect(why("abcdefghijklmnopqrstuvwx")).toBe('"abcdefghijklmnopqrstuvwx" is not an element, a group or a formula Meno reads.');
    expect(why("abcdefghijklmnopqrstuvwxy")).toBe("These words are not an element, a group or a formula Meno reads.");
    expect(why("PF6-\nBF4-")).toBe("These words are not an element, a group or a formula Meno reads.");
    expect(why("+")).toBe('"+" is a charge alone, with no atom to carry it.');
    expect(why("2\u2212")).toBe('"2-" is a charge alone, with no atom to carry it.');
    expect(why("CrO5")).toBe('"CrO5" is not read as written: draw it to give it its structure.');
  });

  it("words that are not there: nothing offered, nothing changed", () => {
    const p = page("PF6-");
    expect(atomLabelOffered(p.store, 8)).toBeUndefined();
    expect(wordsMadeLabel(p.doc.getState(), 8)).toBe(p.doc.getState());
  });
});
