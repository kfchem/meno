/** A structure with two names (docs/EDITOR-2D.md, *What a right-click gives*): both had at once, the first given, the other put where it is picked. */
import { describe, expect, it } from "vitest";
import type { NameKind } from "../../../lib/chem/names/write";
import { namesHere, namesOfDrawn } from "./chem/namesOfDrawn";
import { namesWritten } from "./chem/patternOff";
import { structureInputOf } from "./chem/identityOf";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Caption, Model } from "./store/types";
import { nameRows } from "./nameRows";
import { drawnFromSmiles } from "./utils/smilesDrawn";

const TESTOSTERONE = "C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=CC(=O)CC[C@]34C";
const page = (model: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), nextId: 1000, model });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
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
    }
  });
});
