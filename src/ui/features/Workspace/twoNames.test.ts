/** A structure with two names (docs/EDITOR-2D.md, *What a right-click gives*): both had at once, the first given, the other put where it is picked. */
import { describe, expect, it } from "vitest";
import type { NameKind } from "../../../lib/chem/names/write";
import { namesHere, namesOfDrawn } from "./chem/namesOfDrawn";
import { namesRead, namesWritten } from "./chem/patternOff";
import { structureInputOf } from "./chem/identityOf";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Caption, Model } from "./store/types";
import { nameRows } from "./nameRows";
import { keyOf } from "./utils/nameFollows";
import { drawnFromSmiles } from "./utils/smilesDrawn";
import { partToCopy } from "./utils/copyPaste";
import { tieRenumbered } from "./utils/tiedCaptions";
import { drawnOf } from "./fileActions";
import { readWorkspace, workspaceText } from "./utils/workspace";

const TESTOSTERONE = "C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=CC(=O)CC[C@]34C";
const page = (model: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), nextId: 1000, model });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return Object.assign(store, { undo: () => doc.undo(), redo: () => doc.redo() });
};
const names = async (model: Model) => {
  const [w] = await namesWritten([structureInputOf(model).input]);
  return "names" in w ? w.names : [];
};
const captions = (store: ReturnType<typeof page>): Caption[] => store.getState().captions;

describe("a structure with two names", () => {
  it("is offered both, the one given first at the head, for copying and for the page", async () => {
    const model = drawnFromSmiles(TESTOSTERONE);
    const both = await names(model);
    expect(both.map((n) => n.kind).sort()).toEqual(["class", "systematic"]);
    expect(both.find((n) => n.kind === "class")!.name).toBe("17\u03b2-hydroxyandrost-4-en-3-one");
    for (const of of [await namesOfDrawn(model), await namesHere(model, [model.atoms[0].id])]) {
      expect(of).toMatchObject({ text: both[0].name });
      expect("each" in of && of.each?.map((n) => [n.name, n.kind])).toEqual(both.map((n) => [n.name, n.kind]));
    }
  });

  it("is offered one where it has one, and of several structures each gives its first", async () => {
    expect(await namesOfDrawn(drawnFromSmiles("CCO"))).toEqual({ text: "ethanol" });
    const two = drawnFromSmiles(`CCO.${TESTOSTERONE}`);
    const [first] = await names(drawnFromSmiles(TESTOSTERONE));
    const of = await namesOfDrawn(two);
    expect("text" in of && of.text.split("\n").sort()).toEqual([first.name, "ethanol"].sort());
    expect(of).not.toHaveProperty("each");
  });

  it("is shown by the one given first where a name typed or pasted is read", async () => {
    const [read] = await namesRead(["testosterone"], undefined, 1);
    const [first] = await names(drawnFromSmiles(TESTOSTERONE));
    expect("readings" in read && read.readings.map((r) => r.name)).toEqual([first.name]);
  });

  it("has it said of its systematic name alone that it may not be the preferred one", async () => {
    const of = await namesOfDrawn(drawnFromSmiles(TESTOSTERONE));
    const said = Object.fromEntries("each" in of ? of.each!.map((n) => [n.kind, n.said]) : []);
    expect(said).toEqual({ class: undefined, systematic: "A right name, though it may not be the preferred one." });
    expect(of).not.toHaveProperty("said");
    // (of two structures: testosterone's first name, and ethanol's, the preferred one)
    const [first] = await names(drawnFromSmiles(TESTOSTERONE));
    expect("said" in (await namesOfDrawn(drawnFromSmiles(`CCO.${TESTOSTERONE}`)))).toBe(first.kind === "systematic");
  });

  it("is given the name picked, or the first", async () => {
    const model = drawnFromSmiles(TESTOSTERONE);
    const both = await names(model);
    for (const kind of [undefined, "class", "systematic"] as (NameKind | undefined)[]) {
      const store = page(model);
      const rows = nameRows(store, [model.atoms[0].id])!;
      await rows.of!(new AbortController().signal);
      rows.add!(kind);
      await new Promise((r) => setTimeout(r, 0));
      expect(captions(store).map((c) => c.text)).toEqual([(both.find((n) => n.kind === kind) ?? both[0]).name]);
      // (kept of which kind it is only where it is not the first)
      expect(captions(store)[0].name).toEqual({ of: keyOf(model, model.atoms[0].id), ...(kind && kind !== both[0].kind ? { kind } : {}) });
    }
  });
});

describe("which of its names a structure's name on the page is", () => {
  /** Propane (1-3) with a name said to be the systematic one, and ethane (4, 5) to its right. */
  const named = () => {
    const at = (id: number, x: number) => ({ id, x, y: id % 2 ? 0 : 0.5, el: "C", r: 0 });
    const bonds: Model["bonds"] = [[1, 1, 2], [2, 2, 3], [3, 4, 5]].map(([id, a, b]) => ({ id, a, b, order: 1, stereo: "none" }));
    const model: Model = { atoms: [at(1, 0), at(2, 1), at(3, 2), at(4, 8), at(5, 9)], bonds };
    const store = page(model);
    store.getState().addNames([{ atom: 1, name: "propane", key: keyOf(model, 1), kind: "systematic" }]);
    return store;
  };
  const kinds = (of: readonly Caption[] | undefined) => of?.map((c) => c.name?.kind);

  it("is kept by a file, and a word that is no kind is left out", () => {
    const text = workspaceText(named().getState());
    expect(kinds(readWorkspace(text)!.drawn.captions)).toEqual(["systematic"]);
    const odd = text.replace(/"kind":\s*"systematic"/, '"kind":"another"');
    expect(odd).not.toBe(text);
    expect(readWorkspace(odd)!.drawn.captions!.map((c) => Object.keys(c.name!))).toEqual([["of"]]);
  });

  it("is kept by an undo and a redo", () => {
    const store = named();
    store.getState().deleteBond(2);
    store.undo();
    expect(kinds(captions(store))).toEqual(["systematic"]);
    store.undo();
    store.redo();
    expect(kinds(captions(store))).toEqual(["systematic"]);
  });

  it("is kept by a copy and where it is pasted", () => {
    const store = named();
    const part = partToCopy(drawnOf(store.getState()), { atoms: new Set([1, 2, 3]), bonds: new Set() }, null);
    expect(kinds(part?.captions)).toEqual(["systematic"]);
    expect(tieRenumbered(captions(store)[0], (id) => id + 20, () => undefined).name?.kind).toBe("systematic");
  });

  it("is kept where the structure is split, and where it is joined to another", () => {
    const store = named();
    store.getState().deleteBond(2);
    expect(kinds(captions(store))).toEqual(["systematic"]);
    store.undo();
    store.getState().addNames([{ atom: 4, name: "ethane", key: keyOf(store.getState().model, 4) }]);
    store.getState().addBond(3, 4);
    expect(captions(store).map((c) => [c.text, c.name?.kind])).toEqual([["propane", "systematic"]]);
  });

  it("is kept where a hand gives the name a width, and lets it go", () => {
    const store = named();
    store.getState().updateCaption(1, { width: 3 });
    expect(captions(store)[0].name).toMatchObject({ wide: true, kind: "systematic" });
    store.getState().updateCaption(1, { width: null });
    expect(captions(store)[0].name).toEqual({ of: keyOf(store.getState().model, 1), kind: "systematic" });
  });
});
