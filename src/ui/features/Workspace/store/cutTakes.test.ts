import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { holdPicture } from "../../../../lib/picture/held";
import type { EditorState } from "./types";

const SHA = "a".repeat(64);
const A4: [number, number] = [595, 842];
/** A PNG's signature, its header for 96 by 96, and its end: what Meno takes to be a picture. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 96, 0, 0, 0, 96, 8, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);

/** A page holding one of each thing Cut takes, far enough apart that none lies on another; nothing selected. */
async function page() {
  const gel = (await holdPicture(PNG))!;
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().addBondedPair({ x: 0, y: 0 }, { x: L, y: 0 });
  st().addArrow(0, 40);
  st().addPlus(0, 60);
  st().addCaption("reflux, 2 h", 0, 80);
  st().addPictures([{ name: "gel.png", sha256: gel.sha256, media: gel.media, width: gel.width, height: gel.height }], { x: 0, y: 200 });
  st().addPdfs([{ name: "paper.pdf", sha256: SHA, pages: [A4, A4] }], { x: 400, y: 0 });
  st().addTexts([{ name: "notes.txt", text: "Dry the solvent first." }], { x: -400, y: 0 });
  st().addShape({ kind: "rect", x0: 0, y0: -60, x1: 10, y1: -50 });
  st().writeStroke({ pen: "pen", width: 1 }, { points: [0, -90, 0.5, 1, -89, 0.5, 2, -90, 0.5] });
  st().addCycle({ x: 0, y: -160, r: 4 * L });
  st().addSlide({ x: 0, y: -400, w: 32, h: 18 });
  st().clearSel();
  /** What is selected cut, as the Cut key cuts it once the copy is on the clipboard. */
  const cut = () => {
    const taken = partTaken(st())!;
    st().deleteDrawn(taken.cut ?? taken.part, taken.ids3d);
    return readRecord(recordText(taken.part))!;
  };
  return { doc, st, cut };
}

/** How many of each thing the page holds. */
const held = (s: EditorState) => ({
  atoms: s.model.atoms.length,
  arrows: s.arrows.length,
  pluses: s.pluses.length,
  words: s.captions.length,
  pictures: s.pictures.length,
  pdfs: s.pdfs.length,
  texts: s.texts.length,
  shapes: s.shapes.length,
  inks: s.inks.length,
  cycles: s.cycles.length,
  slides: s.slides.length,
});
const ONE_OF_EACH = { atoms: 2, arrows: 1, pluses: 1, words: 1, pictures: 1, pdfs: 1, texts: 1, shapes: 1, inks: 1, cycles: 1, slides: 1 };

describe("Cut", () => {
  const kinds: [string, keyof typeof ONE_OF_EACH, (s: EditorState) => void][] = [
    ["a structure", "atoms", (s) => s.setSel({ atoms: new Set(s.model.atoms.map((a) => a.id)), bonds: new Set(s.model.bonds.map((b) => b.id)) })],
    ["an arrow", "arrows", (s) => s.selectArrows([s.arrows[0].id])],
    ['a "+"', "pluses", (s) => s.selectPluses([s.pluses[0].id])],
    ["words", "words", (s) => s.selectCaptions([s.captions[0].id])],
    ["a picture", "pictures", (s) => s.selectPictures([s.pictures[0].id])],
    ["a PDF", "pdfs", (s) => s.selectPdfs([s.pdfs[0].id])],
    ["a text's sheet", "texts", (s) => s.selectTexts([s.texts[0].id])],
    ["a shape", "shapes", (s) => s.selectShapes([s.shapes[0].id])],
    ["writing by hand", "inks", (s) => s.selectInks([s.inks[0].id])],
    ["a catalytic cycle", "cycles", (s) => s.selectCycles([s.cycles[0].id])],
    ["a slide", "slides", (s) => s.selectSlides([s.slides[0].id])],
  ];

  it.each(kinds)("takes %s off the page alone, on the clipboard, and one undo brings it back as it was", async (_said, kind, select) => {
    const { doc, st, cut } = await page();
    expect(held(st())).toEqual(ONE_OF_EACH);
    select(st());
    const before = doc.getState();
    const depth = doc.history().undoDepth;
    const clipped = cut();
    expect(held(st())).toEqual({ ...ONE_OF_EACH, [kind]: 0 });
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(doc.getState()).toEqual(before);
    // (and pasted, it is on the page twice)
    st().pasteModel(clipped);
    expect(held(st())).toEqual({ ...ONE_OF_EACH, [kind]: 2 * ONE_OF_EACH[kind] });
  });

  it("takes all of them together in one step", async () => {
    const { doc, st, cut } = await page();
    const before = doc.getState();
    expect(held(st())).toEqual(ONE_OF_EACH);
    st().selectAll();
    const depth = doc.history().undoDepth;
    cut();
    expect(Object.values(held(st())).every((n) => n === 0)).toBe(true);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(doc.getState()).toEqual(before);
  });

  it("takes the whole PDF where a page of it, spread, is selected - as Copy copies it whole: one undo brings it back, and a paste gives it whole", async () => {
    const { doc, st, cut } = await page();
    const id = st().pdfs[0].id;
    st().spreadPdf(id, true);
    st().placePdfPage(id, 1, 700, 100);
    const spread = st().pdfs[0];
    st().selectPdfPage(id, 1);
    const depth = doc.history().undoDepth;
    const clipped = cut();
    expect(st().pdfs).toEqual([]);
    expect(st().selPdfPage).toBeNull();
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(st().pdfs).toEqual([spread]);
    // (cut again and pasted: every page of it, the one put elsewhere where it was put)
    doc.redo();
    st().pasteModel(clipped);
    const { id: _id, ...whole } = spread;
    expect(st().pdfs).toMatchObject([whole]);
  });

  it("takes a catalytic cycle with what lies on it, and leaves a conversation, which no copy carries, where it stands", async () => {
    const { doc, st, cut } = await page();
    const c = st().cycles[0];
    const on = st().addCaption("Pd(0)", c.x, c.y + c.r)!;
    const talk = st().addConversation({ x0: 600, y0: 600, x1: 640, y1: 640 })!;
    st().clearSel();
    st().selectCycles([c.id]);
    st().selectConversations([talk], true);
    const clipped = cut();
    expect(clipped.cycles).toHaveLength(1);
    expect(clipped.captions?.map((w) => w.text)).toEqual(["Pd(0)"]);
    expect(st().cycles).toEqual([]);
    expect(st().captions.map((w) => w.text)).toEqual(["reflux, 2 h"]);
    expect(st().conversations.map((x) => x.id)).toEqual([talk]);
    doc.undo();
    expect(st().cycles).toEqual([c]);
    expect(st().captions.some((w) => w.id === on)).toBe(true);
  });
});
