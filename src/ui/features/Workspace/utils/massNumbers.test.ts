// A number before an element's symbol typed on an atom: its mass number where the element has that isotope, else the words typed - a
// temperature, a time (docs/EDITOR-2D.md, *Labels read as they are meant*).
import { describe, expect, it } from "vitest";
import { keptLabel } from "../../../../lib/chem/smartLabel";
import { resolve } from "../chem/resolve";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { labelReading } from "./labelTyping";

/** `text` typed on the end of a bond: the atom's symbol or words, and its mass number. */
function onAtom(text: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const x = store.getState().addAtom(0, 0, "C");
  store.getState().addBond(x, store.getState().addAtom(1.5, 0, "C"), 1);
  store.getState().writeLabel([x], keptLabel(text, labelReading));
  const a = store.getState().model.atoms.find((q) => q.id === x)!;
  return a.isotope == null ? a.el : [a.isotope, a.el];
}

describe("a number before a symbol, typed on an atom", () => {
  it("is the mass number of an isotope the element has", () => {
    const typed = { "13C": [13, "C"], "13c": [13, "C"], "14C": [14, "C"], "2h": [2, "H"], "3H": [3, "H"], "15n": [15, "N"], "18O": [18, "O"], "19f": [19, "F"], "35cl": [35, "Cl"], "13CH3": [13, "C"], "77Se": [77, "Se"], "211At": [211, "At"] };
    expect(Object.fromEntries(Object.keys(typed).map((t) => [t, onAtom(t)]))).toEqual(typed);
  });

  it("is words with it where the element has none such: a temperature, a time, an orbital", () => {
    for (const text of ["80C", "80c", "100C", "25C", "0C", "298K", "77K", "12h", "16h", "24H", "4d", "3d", "2s", "3p", "4f"]) expect(onAtom(text), text).toBe(text);
    // (nor is it an R group)
    expect(resolve("80C", "group").readings).toEqual([]);
    expect(resolve("13C", "group").readings).toMatchObject([{ as: "element", el: "C", isotope: 13 }]);
  });
});
