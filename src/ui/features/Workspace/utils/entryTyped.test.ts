import { describe, expect, it } from "vitest";
import { mixedEntry } from "../../../../test/mixedEntry";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import { enterDoes, fieldReadings, fieldRows, readingSaid, type GroupTyped } from "../quickAddSmiles";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState } from "../store/types";
import { entryAimed, partTyped } from "./entryTyped";

const asked = { at: { x: 0, y: 0 }, x: 300, y: 200, within: { width: 600, height: 400 }, typed: true as const, aim: { at: { x: 0, y: 0 } } };
const toPoint: GroupTyped = { on: "point", draw: () => {} };

/** A page with so many entries. */
function page(entries = 1) {
  const doc = createWorkspaceDocument();
  const { id: _id, ...m } = mixedEntry();
  doc.edit("add", (d) => addMolecules3d(d, Array.from({ length: entries }, (_, k) => ({ ...m, at: { x: 100 * k, y: 0 } }))));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}
/** What is offered under the field for a text, as it opens now. */
function offered(store: { getState(): EditorState }, text: string, entry = entryAimed(store.getState())) {
  const typed = partTyped(store, { ...asked, ...(entry ? { entry } : {}) });
  const { readings, group } = fieldReadings(text, true, toPoint, undefined, typed);
  const rows = fieldRows(readings, false, group);
  return { said: rows.offered.map(readingSaid), enter: enterDoes(rows, 0, false, group), typed, readings };
}

describe("the entry Quick Add's field is aimed at", () => {
  it("is the one with atoms selected, with their chain; else the one selected alone; else the one under the pointer", () => {
    const { st } = page(2);
    expect(entryAimed(st())).toBeUndefined();
    st().setHovered3d({ id: 2 });
    expect(entryAimed(st())).toEqual({ id: 2 });
    st().selectMolecules3d([1]);
    expect(entryAimed(st())).toEqual({ id: 1 });
    // (an atom of chain H)
    st().chooseAtoms3d(2, [15]);
    expect(entryAimed(st())).toEqual({ id: 2, chain: "H" });
    // (an atom of the drawing under the pointer is what the field is aimed at: a group typed goes on it)
    expect(entryAimed(st(), { atom: 4 })).toBeUndefined();
    expect(entryAimed(st(), { at: { x: 0, y: 0 } })).toEqual({ id: 2, chain: "H" });
  });
});

describe("the letters a chain is called by that are a molecule of themselves", () => {
  it("draw that molecule on Enter, whatever chains the entry aimed at has", () => {
    const { atoms, biopolymer } = mixedEntry();
    const { st, store, doc } = page();
    for (const letter of ["B", "C", "N", "O", "P", "S", "F", "I"]) {
      const residues = biopolymer!.residues.map((r) => ({ ...r, chain: r.chain === "A" ? letter : r.chain }));
      doc.edit("rename", (d) => ({ ...d, molecules3d: [{ ...d.molecules3d![0], atoms, biopolymer: { ...biopolymer!, residues } }] }));
      st().chooseAtoms3d(1, [0]);
      expect(offered(store, letter).enter, letter).toBe("smiles");
      expect(offered(store, letter).said.slice(-1)[0], letter).toBe(`Chain ${letter}`);
    }
  });
});

describe("a residue or a chain typed in Quick Add's field", () => {
  it("of the entry aimed at, is offered first, the chain it was aimed at before the others; Enter selects it, the field closed", () => {
    const { st, store } = page(2);
    st().chooseAtoms3d(2, [15]);
    const { said, enter, typed, readings } = offered(store, "57");
    expect(said.slice(0, 2)).toEqual(["LEU 57 (H)", "HIS 57 (A)"]);
    expect(enter).toBe("part");
    st().setQuickAdd({ ...asked });
    typed!.draw(readings[1] as never);
    expect(st().chosen3d).toEqual({ id: 2, atoms: [0, 1, 2], bonds: [] });
    expect(st().quickAdd).toBeNull();
    // (the view asked to show it: a box round where it is seen, the entry's middle to its right)
    const { box } = st().showRequest!;
    const { at } = st().molecules3d[1];
    expect(box.x0).toBeLessThan(box.x1);
    expect((box.x0 + box.x1) / 2).toBeLessThan(at.x);
  });

  it("of the only entry on the page, not aimed at, comes after what else the text is; of one of several, only where it is aimed at", () => {
    const { store } = page();
    // (water last)
    expect(offered(store, "57")).toMatchObject({ said: ["HIS 57 (A)", "LEU 57 (H)", "HOH 57 (A)"], enter: "part" });
    // (what a SMILES draws is drawn as before on Enter: boron's hydride)
    const b = offered(store, "B");
    expect(b.said.slice(-1)[0]).toBe("Chain B");
    expect(b.enter).toBe("smiles");
    expect(offered(page(2).store, "57").typed).toBeUndefined();
    // (a residue's name that is a group's too: the group first, till the entry is what is aimed at)
    const { st, store: named, doc } = page();
    doc.edit("rename", (d) => {
      const [m] = d.molecules3d!;
      return { ...d, molecules3d: [{ ...m, biopolymer: { ...m.biopolymer!, residues: m.biopolymer!.residues.map((r) => (r.name === "ZN" ? { ...r, name: "OME" } : r)) } }] };
    });
    const last = offered(named, "OMe");
    expect(last.said.slice(-1)[0]).toBe("OME 202 (A)");
    expect(last.said.length).toBeGreaterThan(1);
    expect(last.enter).not.toBe("part");
    st().chooseAtoms3d(1, [15]);
    expect(offered(named, "OMe")).toMatchObject({ enter: "part" });
    expect(offered(named, "OMe").said[0]).toBe("OME 202 (A)");
  });

  it("one letter is an element's before it is a chain's, even with the entry aimed at; the word chain says the chain", () => {
    const { st, store } = page();
    st().chooseAtoms3d(1, [15]);
    expect(offered(store, "B")).toMatchObject({ enter: "smiles" });
    expect(offered(store, "B").said.slice(-1)[0]).toBe("Chain B");
    // (no SMILES of itself)
    expect(offered(store, "H")).toMatchObject({ said: ["Chain H"], enter: "part" });
    expect(offered(store, "chain H")).toMatchObject({ said: ["Chain H"], enter: "part" });
    expect(offered(store, "CCO").said).toEqual([]);
    expect(offered(store, "CCO").enter).toBe("smiles");
  });

  it("reads of the entry as it is: one gone since is not selected", () => {
    const { st, store } = page();
    st().chooseAtoms3d(1, [15]);
    const { typed, readings } = offered(store, "ZN");
    st().removeMolecule3d(1);
    typed!.draw(readings[0] as never);
    expect(st().chosen3d).toBeNull();
  });
});
