import { describe, expect, it } from "vitest";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { anySelected } from "../store/slices/selectionSlice";
import type { EditorState } from "../store/types";
import { deletePointed, pointedAt, type Pointed } from "./pointedAt";

// What the Delete key takes with the pointer over several things at once (docs/WORKSPACE.md, *Selecting*): the one in front, a PDF only
// where nothing lies between. The known answer is what is left on the page.

const A4: [number, number] = [595, 842];
/** Two PDFs, on the first of them a carbon, an oxygen and their bond, words, a picture and a molecule in 3D; words selected in the first PDF. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().addPdfs([{ name: "one.pdf", sha256: "a".repeat(64), pages: [A4, A4] }], { x: 0, y: 0 });
  st().addPdfs([{ name: "two.pdf", sha256: "b".repeat(64), pages: [A4] }], { x: 3000, y: 0 });
  const a = st().addAtom(0, 0, "C");
  const oxygen = st().addAtomBonded(a, 40, 0, "O", 1);
  st().addCaption("words", 0, 60);
  st().addPictures([{ name: "gel.png", sha256: "c".repeat(64), media: "image/png", width: 40, height: 40 }], { x: 0, y: 200 });
  doc.edit("3D", (d) => addMolecule3d(d, { atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 0, y: 400 } }));
  st().clearSel();
  const [one, two] = st().pdfs.map((p) => p.id);
  const words = { id: one, anchor: { page: 0, at: 3 }, focus: { page: 0, at: 9 } };
  const left = () => ({ atoms: st().model.atoms.length, bonds: st().model.bonds.length, words: st().captions.length, pictures: st().pictures.length, molecules: st().molecules3d.length, pdfs: st().pdfs.map((p) => p.id) });
  /** The Delete key, as the page answers it: nothing selected whole. */
  const press = () => {
    const at = pointedAt(st());
    if (at) deletePointed(st(), at);
    return at;
  };
  return { doc, store, st, one, two, words, left, press, oxygen, bond: st().model.bonds[0].id };
}
type Page = ReturnType<typeof page>;
const ALL = { atoms: 2, bonds: 1, words: 1, pictures: 1, molecules: 1 };

describe("Delete takes the thing in front under the pointer", () => {
  // (each lying on the first PDF, which is under the pointer as well; a carbon left with no bond goes too: docs/EDITOR-2D.md)
  const lying: [string, (p: Page) => Partial<EditorState>, Partial<typeof ALL>][] = [
    ["a bond", (p) => ({ hovered: { atomId: null, bondId: p.bond } }), { bonds: 0, atoms: 1 }],
    ["an atom", (p) => ({ hovered: { atomId: p.oxygen, bondId: null } }), { bonds: 0, atoms: 0 }],
    ["words", (p) => ({ hoveredCaption: p.st().captions[0].id }), { words: 0 }],
    ["a picture", (p) => ({ hoveredPicture: p.st().pictures[0].id }), { pictures: 0 }],
    ["a molecule in 3D", (p) => ({ hovered3d: { id: p.st().molecules3d[0].id } }), { molecules: 0 }],
  ];
  // (with words selected in that PDF, with a box on it, with an atom selected in the molecule in 3D, and with nothing selected)
  const selected: [string, (p: Page) => Partial<EditorState>][] = [
    ["words selected in the PDF", (p) => ({ pdfSel: p.words })],
    ["a box on the PDF", (p) => ({ pdfBox: { id: p.one, page: 0, box: [0, 0, 10, 10] } })],
    ["an atom selected in a molecule in 3D", (p) => ({ chosen3d: { id: p.st().molecules3d[0].id, atoms: [0], bonds: [] } })],
    ["nothing selected", () => ({})],
  ];
  it.each(selected.flatMap(([what, sel]) => lying.map(([on, over, gone]) => [on, what, sel, over, gone] as const)))("%s lying on a PDF, %s: it goes, the PDF stays", (_on, _what, sel, over, gone) => {
    const p = page();
    p.store.setState({ ...sel(p), ...over(p), hoveredPdf: p.one });
    p.press();
    expect(p.left()).toMatchObject({ ...ALL, ...gone, pdfs: [p.one, p.two] });
  });

  it.each(selected.slice(0, 2))("the PDF itself with nothing between, %s: it goes, and an undo brings it back with nothing selected in it", (_what, sel) => {
    const p = page();
    p.store.setState({ ...sel(p), hoveredPdf: p.one });
    expect(p.press()).toEqual({ kind: "pdf", id: p.one });
    expect(p.left()).toEqual({ ...ALL, pdfs: [p.two] });
    expect([p.st().pdfSel, p.st().pdfBox, anySelected(p.st())]).toEqual([null, null, false]);
    p.doc.undo();
    expect(p.left().pdfs).toEqual([p.one, p.two]);
    expect(anySelected(p.st())).toBe(false);
  });

  it("what is selected in a PDF goes with it, whichever way it goes, and stays as another goes", () => {
    const p = page();
    const picks = { id: p.one, picks: [] };
    p.store.setState({ pdfSel: p.words, pdfStructures: picks });
    p.st().removePdf(p.two);
    expect([p.st().pdfSel, p.st().pdfStructures]).toEqual([p.words, picks]);
    // (a conversation's change, no key)
    p.doc.edit("conversation", (d) => ({ ...d, pdfs: [] }));
    expect([p.st().pdfSel, p.st().pdfStructures]).toEqual([null, null]);
  });

  it("nothing under the pointer: nothing goes", () => {
    const p = page();
    p.store.setState({ pdfSel: p.words });
    expect(p.press()).toBeNull();
    expect(p.left()).toEqual({ ...ALL, pdfs: [p.one, p.two] });
  });

  // (as they are drawn over one another, front to back)
  it("of all kinds under the pointer at once, the one drawn in front", () => {
    const one = [{ id: 7, at: { x: 0, y: 0 } }];
    const front: [Pointed["kind"], Record<string, unknown>][] = [
      ["atom", { hovered: { atomId: 7, bondId: 7 } }],
      ["bond", { hovered: { atomId: null, bondId: 7 } }],
      ["conversation", { hovered: { atomId: null, bondId: null }, hoveredConversation: 7 }],
      ["push", { hoveredConversation: null, hoveredPush: 7 }],
      ["arrow", { hoveredPush: null, hoveredArrow: 7 }],
      ["caption", { hoveredArrow: null, hoveredCaption: 7 }],
      ["wire", { hoveredCaption: null, hoveredWire: 7 }],
      ["step", { hoveredWire: null, hoveredStep: 7 }],
      ["set", { hoveredStep: null, hoveredSet: 7 }],
      ["plus", { hoveredSet: null, hoveredPlus: 7 }],
      ["molecule3d", { hoveredPlus: null, hovered3d: { id: 7 } }],
      ["slide", { hovered3d: null, hoveredSlide: 7 }],
      ["ink", { hoveredSlide: null, hoveredInk: 7 }],
      ["cycle", { hoveredInk: null, hoveredCycle: 7 }],
      ["shape", { hoveredCycle: null, hoveredShape: 7 }],
      ["picture", { hoveredShape: null, hoveredPicture: 7 }],
      ["text", { hoveredPicture: null, hoveredText: 7 }],
      ["pdf", { hoveredText: null, hoveredPdf: 7 }],
    ];
    const all = { relations: one, arrows: one, captions: one, wires: one, steps: one, sets: one, pluses: one, slides: one, inks: one, cycles: one, shapes: one, pictures: one, texts: one, pdfs: one, openStep: null, chosenSet: null };
    // (all of them hovered; then the one in front no more, and so on to the last)
    const under = Object.assign({}, all, ...[...front].reverse().map(([, h]) => h)) as Record<string, unknown>;
    for (const [, h] of front) for (const [k, v] of Object.entries(h)) if (v !== null) under[k] = v;
    under.hovered = { atomId: 7, bondId: 7 };
    for (const [kind, h] of front) {
      Object.assign(under, h);
      expect(pointedAt(under as never)).toEqual({ kind, id: 7 });
    }
    // (an open step's own card is no thing to delete, nor is what lies behind it)
    expect(pointedAt({ ...under, hoveredStep: 7, openStep: 7 } as never)).toBeNull();
    // (a sheet of text that is only in the column is not on the page)
    expect(pointedAt({ ...under, hoveredText: 7, texts: [{ id: 7 }] } as never)).toEqual({ kind: "pdf", id: 7 });
  });

  it("on the line to one head of an arrow with several: that head, and with one head left the arrow", () => {
    const p = page();
    const id = p.st().addArrow(1000, 1000)!;
    p.st().addArrowHead(id);
    expect(p.st().arrows[0].branches).toHaveLength(1);
    p.st().clearSel();
    p.st().setHoveredArrow(id, 1);
    expect(p.press()).toEqual({ kind: "arrow", id });
    expect(p.st().arrows.map((a) => a.branches)).toEqual([undefined]);
    p.st().setHoveredArrow(id, null);
    p.press();
    expect(p.st().arrows).toEqual([]);
  });
});
