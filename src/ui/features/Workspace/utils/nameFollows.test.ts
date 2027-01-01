/** A structure's name on the page (docs/EDITOR-2D.md, *Text*): put under it, its flag's life, and following the structure. */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Caption } from "../store/types";
import { namesHere } from "../chem/namesOfDrawn";
import { drawnOf } from "../fileActions";
import { atomsToName, nameRows } from "../nameRows";
import { partToCopy } from "./copyPaste";
import { keyOf } from "./nameFollows";
import { tieRenumbered, wordsNotCutFreed } from "./tiedCaptions";
import { readWorkspace, workspaceText } from "./workspace";

const atom = (id: number, x: number, more: Partial<Atom> = {}): Atom => ({ id, x, y: id % 2 ? 0 : 0.5, el: "C", r: 0, ...more });
const bond = (id: number, a: number, b: number): Bond => ({ id, a, b, order: 1, stereo: "none" });
/** Propane (1-3), and ethane (4, 5) well to its right. */
const page = () => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), nextId: 10, model: { atoms: [atom(1, 0), atom(2, 1), atom(3, 2), atom(4, 8), atom(5, 9)], bonds: [bond(1, 1, 2), bond(2, 2, 3), bond(3, 4, 5)] } });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return Object.assign(store, { undo: () => doc.undo(), redo: () => doc.redo() });
};
type Page = ReturnType<typeof page>;
const named = (store: Page, at: number, name: string) => store.getState().addNames([{ atom: at, name, key: keyOf(store.getState().model, at) }]);
const words = (store: Page): Caption[] => store.getState().captions;
const says = (store: Page) => words(store).map((c) => [c.text, !!c.name, !!c.of]);

describe("a name put on the page", () => {
  it("belongs to its structure, under it, and is one step", () => {
    const store = page();
    named(store, 2, "propane");
    const [c] = words(store);
    expect([c.text, c.name, c.of]).toEqual(["propane", { of: keyOf(store.getState().model, 1) }, { atom: 1 }]);
    expect([c.x, c.y < 0]).toEqual([1, true]);
    store.undo();
    expect(words(store)).toEqual([]);
    store.redo();
    expect(says(store)).toEqual([["propane", true, true]]);
  });

  it("of several structures, each under its own, in one step; none where there is one", () => {
    const store = page();
    const { model } = store.getState();
    store.getState().addNames([{ atom: 1, name: "propane", key: keyOf(model, 1) }, { atom: 4, name: "ethane", key: keyOf(model, 4) }]);
    expect(words(store).map((c) => c.text)).toEqual(["propane", "ethane"]);
    named(store, 3, "propane");
    expect(words(store)).toHaveLength(2);
    store.undo();
    expect(words(store)).toEqual([]);
  });

  it("goes by Remove name, in one step", () => {
    const store = page();
    named(store, 1, "propane");
    store.getState().removeNames([3]);
    expect(words(store)).toEqual([]);
    store.undo();
    expect(says(store)).toEqual([["propane", true, true]]);
  });

  it("typed over is the chemist's text, still the structure's; undone, it follows again", () => {
    const store = page();
    named(store, 1, "propane");
    store.getState().updateCaption(words(store)[0].id, { text: "my propane" });
    expect(says(store)).toEqual([["my propane", false, true]]);
    store.undo();
    expect(says(store)).toEqual([["propane", true, true]]);
  });

  it("moved, given a size or a colour goes on following", () => {
    const store = page();
    named(store, 1, "propane");
    const { id } = words(store)[0];
    store.getState().updateCaption(id, { x: 1, y: 3 });
    store.getState().updateCaption(id, { size: 14 });
    store.getState().updateCaption(id, { marks: [{ from: 0, to: 7, color: "#ff0000" }] });
    expect(says(store)).toEqual([["propane", true, true]]);
  });

  it("made free is words", () => {
    const store = page();
    named(store, 1, "propane");
    store.getState().freeCaption(words(store)[0].id);
    expect(says(store)).toEqual([["propane", false, false]]);
  });

  it("goes with its structure deleted, and stays with what is left of it", () => {
    const store = page();
    named(store, 1, "propane");
    store.getState().deleteAtom(1);
    expect(words(store).map((c) => [c.of, !!c.name])).toEqual([[{ atom: 2 }, true]]);
    store.getState().deleteAtom(2);
    store.getState().deleteAtom(3);
    expect(words(store)).toEqual([]);
  });

  it("of two structures joined, the one put down first stays, in the bond's own step", () => {
    const store = page();
    named(store, 4, "ethane");
    named(store, 1, "propane");
    store.getState().addBond(3, 4);
    expect(says(store)).toEqual([["ethane", true, true]]);
    store.undo();
    expect(words(store).map((c) => c.text)).toEqual(["ethane", "propane"]);
  });

  it("of a structure split, stays with the part that holds its atom", () => {
    const store = page();
    named(store, 1, "propane");
    store.getState().deleteBond(2);
    expect(words(store).map((c) => [c.of, !!c.name])).toEqual([[{ atom: 1 }, true]]);
  });
});

describe("the rows of the menu", () => {
  const settled = () => new Promise((r) => setTimeout(r, 0));
  it("add a name to each structure without one, and take them off where each has one", async () => {
    const store = page();
    const rows = nameRows(store, [1, 2, 3, 4, 5])!;
    expect(await rows.of!(new AbortController().signal)).toMatchObject({ text: "propane\nethane" });
    rows.add!();
    await settled();
    expect(says(store)).toEqual([["propane", true, true], ["ethane", true, true]]);
    const now = nameRows(store, [2, 5])!;
    expect([now.add, now.of]).toEqual([undefined, undefined]);
    now.remove!();
    expect(words(store)).toEqual([]);
  });

  it("are of everything selected where the one pressed is of it, else of the one pressed", () => {
    const selected = new Set([1, 2, 3, 4, 5]);
    // (a right click on a bond or an atom of one of two selected structures: the menu says "2 structures")
    expect(atomsToName({ selection: "here" }, 2, selected)).toEqual([1, 2, 3, 4, 5]);
    expect(atomsToName({ selection: "elsewhere" }, 4, new Set([1]))).toEqual([4]);
    // (a bond alone is selected without its atoms)
    expect(atomsToName({ selection: "here" }, 4, new Set())).toEqual([4]);
    expect(atomsToName(null, null, selected)).toEqual([]);
  });

  it("say why there is none, and how many of several have none", async () => {
    const store = page();
    const { model } = store.getState();
    const odd = { ...model, atoms: model.atoms.map((a) => (a.id === 5 ? { ...a, el: "R" } : a)) };
    const one = await namesHere(odd, [4]);
    expect("why" in one && one.why.length > 0).toBe(true);
    const two = await namesHere(odd, [1, 4]);
    expect([two.names.map((n) => n.name), "said" in two && two.said]).toEqual([["propane"], expect.stringMatching(/^No name: 1 of 2 structures: /)]);
  });
});

describe("a name copied and saved", () => {
  it("with its structure follows the copy", () => {
    const store = page();
    named(store, 1, "propane");
    expect(partToCopy(drawnOf(store.getState()), { atoms: new Set([1, 2, 3]), bonds: new Set() }, null)?.captions?.map((c) => [c.text, !!c.name])).toEqual([["propane", true]]);
  });

  it("alone is words, wherever it goes, and where its structure is cut from it", () => {
    const store = page();
    named(store, 1, "propane");
    const [c] = words(store);
    expect(tieRenumbered(c, () => undefined, () => undefined)).not.toHaveProperty("name");
    expect(tieRenumbered(c, (id) => id + 20, () => undefined)).toMatchObject({ of: { atom: 21 }, name: c.name });
    const { model, captions } = store.getState();
    const next = { model: { atoms: model.atoms.slice(3), bonds: model.bonds.slice(2) }, captions };
    expect(wordsNotCutFreed(next, { model, captions }).captions?.map((w) => "name" in w)).toEqual([false]);
  });

  it("is kept by a file - and empty too", () => {
    for (const text of ["propane", ""]) {
      const store = page();
      const key = keyOf(store.getState().model, 1);
      store.getState().addNames([{ atom: 1, name: text, key }]);
      const back = readWorkspace(workspaceText(store.getState()))!;
      expect(back.drawn.captions?.map((c) => [c.text, c.name])).toEqual([[text, { of: key }]]);
    }
  });
});
