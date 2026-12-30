// What an opening puts on an empty page is nothing unsaved (./opening), whatever kind of file it is: a text, a PDF, a picture; and its PDF's pages,
// once known. A step begun, or anything the person does between two of its puts, is.
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { openingOn } from "./opening";

function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState(), unsaved: () => doc.history().dirty };
}
const sha256 = "a".repeat(64);
const pages: [number, number][] = [[595, 842]];

describe("an opening on an empty page", () => {
  it("of a text and a PDF leaves nothing unsaved, one after the other, nor do the PDF's pages as they are learnt", () => {
    const { store, st, doc, unsaved } = page();
    const opening = openingOn(store);
    opening.put(() => st().addTexts([{ name: "notes.txt", text: "made up" }], [{ x: 0, y: 0 }] as never));
    expect([st().texts.length, unsaved()]).toEqual([1, false]);
    opening.put(() => st().addPdfs([{ name: "made-up.pdf", sha256, pages }], { x: 40, y: 0 }));
    expect([st().pdfs.length, doc.history().undoDepth, unsaved()]).toEqual([1, 2, false]);
    st().setPdfPages(sha256, [[612, 792]]);
    expect([st().pdfs[0].pages, unsaved()]).toEqual([[[612, 792]], false]);
  });

  it("is over with the first thing done between two of its puts, and none is begun where something is", () => {
    const { store, st, unsaved } = page();
    const opening = openingOn(store);
    opening.put(() => st().addPdfs([{ name: "made-up.pdf", sha256, pages }], { x: 0, y: 0 }));
    st().addPlus(50, 50);
    opening.put(() => st().addPdfs([{ name: "another.pdf", sha256: "b".repeat(64), pages }], { x: 80, y: 0 }));
    expect(unsaved()).toBe(true);
  });

  it("is over once the page is saved between two of its puts: the second is not in the page's file", () => {
    const { store, st, unsaved } = page();
    const opening = openingOn(store);
    opening.put(() => st().addPdfs([{ name: "made-up.pdf", sha256, pages }], { x: 0, y: 0 }));
    st().markSavedAs("/made/up/one.meno");
    expect(unsaved()).toBe(false);
    opening.put(() => st().addPdfs([{ name: "another.pdf", sha256: "b".repeat(64), pages }], { x: 80, y: 0 }));
    expect(unsaved()).toBe(true);
    st().markSavedAs("/made/up/one.meno");
    openingOn(store).put(() => st().addPlus(60, 60));
    expect(unsaved()).toBe(true);
  });
});
