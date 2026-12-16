import { describe, expect, it } from "vitest";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from ".";
import { selectedOf } from "./slices/selectionSlice";
import { oneSelectionOf } from "./oneSelection";
import type { EditorState } from "./types";

// The page has one selection: the atoms and bonds selected in a molecule in 3D, or everything else selected - never both
// (docs/WORKSPACE.md, *Selecting*).

const chain = {
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "C", x: 1.53, y: 0, z: 0 },
    { el: "C", x: 2.04, y: 1.44, z: 0 },
    { el: "C", x: 3.57, y: 1.44, z: 0.5 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 2, a2: 3, order: 1 },
  ],
};

/** A page holding a structure drawn (two atoms, a bond), molecules A and B in 3D, and one of every other kind that is selected. */
function page() {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(addMolecule3d(d, { ...chain, at: { x: 20, y: 0 } }), { ...chain, at: { x: 40, y: 0 } }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtom(1.5, 0, "C");
  st().addBond(a, b, 1);
  const bond = st().model.bonds[0].id;
  const [A, B] = st().molecules3d.map((m) => m.id);
  // (one of each other kind, as the view holds it: what their actions select among)
  const one = [{ id: 1, x: 0, y: 0 }];
  store.setState({ arrows: one, pluses: one, captions: one, texts: [{ id: 1, at: { x: 0, y: 0 } }], pictures: one, pdfs: one, slides: one, shapes: one, inks: one, cycles: one, sets: one, steps: one } as never);
  st().clearSel();
  return { store, st, a, bond, A, B };
}
type Page = ReturnType<typeof page>;

/** Whether anything besides the atoms and bonds selected in 3D is selected. */
const elseSelected = (s: EditorState) => selectedOf(s).any || s.pdfSel != null || s.pdfBox != null;

/** Every way of selecting besides the atoms and bonds of a molecule in 3D, as the store has them. */
const ways: [string, (p: Page) => void][] = [
  ["setSel", ({ st, a }) => st().setSel({ atoms: new Set([a]), bonds: new Set() })],
  ["a click on an atom drawn", ({ st, a }) => st().clickSelectAtom(a)],
  ["Ctrl-click on an atom drawn", ({ st, a }) => st().toggleAtomSel(a)],
  ["Ctrl-click on a bond drawn", ({ st, bond }) => st().toggleBondSel(bond)],
  ["Shift-click on an atom drawn", ({ st, a }) => st().selectPathTo(a)],
  ["a long press on a structure drawn", ({ st, a }) => st().selectStructure(a)],
  ["Select all", ({ st }) => st().selectAll()],
  ...(["atom", "bond", "molecule3d", "arrow", "plus", "caption", "text", "ink", "cycle", "shape", "picture", "pdf", "slide", "set", "step"] as const).map(
    (kind): [string, (p: Page) => void] => [`a right-click on a ${kind}`, ({ st, a, bond, B }) => st().selectAlone(kind, kind === "atom" ? a : kind === "bond" ? bond : kind === "molecule3d" ? B : 1)],
  ),
  ["a long press on molecule B", ({ st, B }) => st().selectMolecules3d([B])],
  ["a long press on molecule B, Ctrl held", ({ st, B }) => st().selectMolecules3d([B], true)],
  ["a long press on molecule A, Ctrl held", ({ st, A }) => st().selectMolecules3d([A], true)],
  ["Ctrl-click on molecule B", ({ st, B }) => st().toggleMolecule3dSel(B)],
  ["Ctrl-click on molecule A", ({ st, A }) => st().toggleMolecule3dSel(A)],
  ["a box round molecule B", ({ st, B }) => st().selectMolecules3d([B])],
  ["a box round molecule B, Ctrl held", ({ st, B }) => st().selectMolecules3d([B], true)],
  ["arrows", ({ st }) => st().selectArrows([1])],
  ["Ctrl-click on an arrow", ({ st }) => st().toggleArrowSel(1)],
  ["plus signs", ({ st }) => st().selectPluses([1])],
  ["Ctrl-click on a plus sign", ({ st }) => st().togglePlusSel(1)],
  ["a set", ({ st }) => st().toggleFlowSel({ set: 1 })],
  ["sets and steps", ({ st }) => st().selectFlow({ sets: [1], steps: [1] })],
  ["texts", ({ st }) => st().selectCaptions([1])],
  ["writing", ({ st }) => st().selectInks([1])],
  ["Ctrl-click on writing", ({ st }) => st().toggleInkSel(1)],
  ["catalytic cycles", ({ st }) => st().selectCycles([1])],
  ["pictures", ({ st }) => st().selectPictures([1])],
  ["Ctrl-click on a picture", ({ st }) => st().togglePictureSel(1)],
  ["PDFs", ({ st }) => st().selectPdfs([1])],
  ["Ctrl-click on a PDF", ({ st }) => st().togglePdfSel(1)],
  ["words of a PDF", ({ st }) => st().setPdfSel({ id: 1 } as never)],
  ["a box on a PDF", ({ st }) => st().setPdfBox({ id: 1 } as never)],
  ["slides", ({ st }) => st().selectSlides([1])],
  ["Ctrl-click on a slide", ({ st }) => st().toggleSlideSel(1)],
  ["shapes", ({ st }) => st().selectShapes([1])],
  ["Ctrl-click on a shape", ({ st }) => st().toggleShapeSel(1)],
  ["texts' sheets", ({ st }) => st().selectTexts([1])],
  ["Ctrl-click on a text's sheet", ({ st }) => st().toggleTextSel(1)],
  ["a paste", ({ st }) => st().pasteModel({ atoms: [{ id: 1, el: "C", x: 5, y: 5 }], bonds: [] } as never)],
];

/** Every way of selecting atoms and bonds of a molecule in 3D. */
const in3d: [string, (p: Page) => void][] = [
  ["a click on an atom", ({ st, A }) => st().chooseAtom3d(A, 0)],
  ["a click on a bond", ({ st, A }) => st().chooseBond3d(A, 1)],
  ["a right-click on an atom", ({ st, A }) => st().selectAlone3d(A, { atom: 2 })],
  ["a right-click on a bond", ({ st, A }) => st().selectAlone3d(A, { bond: 2 })],
];

describe("one selection on the page", () => {
  it("every way of selecting lets go of the atoms and bonds selected in 3D, and selecting those lets go of everything else", () => {
    for (const [way, select] of ways) {
      // (atoms selected in molecule A, then the other way)
      const p = page();
      p.st().chooseAtom3d(p.A, 0);
      p.st().chooseAtom3d(p.A, 1);
      select(p);
      expect(elseSelected(p.st()), way).toBe(true);
      expect(p.st().chosen3d, way).toBeNull();
      // (and the other way round: that selection, then an atom or a bond in 3D)
      for (const [how, choose] of in3d) {
        const q = page();
        select(q);
        expect(elseSelected(q.st()), `${way}, then ${how}`).toBe(true);
        choose(q);
        expect(q.st().chosen3d, `${way}, then ${how}`).not.toBeNull();
        expect(elseSelected(q.st()), `${way}, then ${how}`).toBe(false);
      }
    }
  });

  it("an atom selected in 3D grown by another click keeps one selection; one let go leaves nothing else selected", () => {
    const { st, A, a } = page();
    st().chooseAtom3d(A, 0);
    st().chooseAtom3d(A, 1);
    expect(st().chosen3d).toEqual({ id: A, atoms: [0, 1], bonds: [] });
    st().chooseAtom3d(A, 1);
    expect(st().chosen3d).toEqual({ id: A, atoms: [0], bonds: [] });
    expect(elseSelected(st())).toBe(false);
    // (a 2D atom selected, a click on a 3D atom: the 2D atom let go; and back)
    st().clickSelectAtom(a);
    expect(st().chosen3d).toBeNull();
    st().chooseAtom3d(A, 3);
    expect([...st().sel.atoms]).toEqual([]);
    expect(st().selAnchor).toBeNull();
  });

  it("molecule B selected whole, a click on an atom of A: B let go", () => {
    const { st, A, B } = page();
    st().selectMolecules3d([B]);
    st().chooseAtom3d(A, 0);
    expect(st().sel3d.size).toBe(0);
    expect(st().chosen3d).toEqual({ id: A, atoms: [0], bonds: [] });
  });

  it("keeps a change that touches no selection as it is", () => {
    const held = { sel: { atoms: new Set<number>(), bonds: new Set<number>() }, chosen3d: { id: 1, atoms: [0], bonds: [] } } as unknown as EditorState;
    expect(oneSelectionOf(held, { hovered3d: { id: 1 } } as Partial<EditorState>)).toBeNull();
    expect(oneSelectionOf(held, { chosen3d: null })).toBeNull();
  });
});

describe("a page of a PDF spread, selected alone", () => {
  /** The page's PDF spread, at full size, two A4 pages. */
  const spread = (p: Page) => p.store.setState({ pdfs: [{ id: 1, x: 0, y: 0, spread: true, pages: [[595, 842], [595, 842]] }] } as never);

  it("lets go of everything else selected - in 3D too - and every other way of selecting lets go of it", () => {
    for (const [way, select] of [...ways, ...in3d]) {
      // (the PDF spread again after it: a paste mirrors the page's PDFs from its document, which has none)
      const p = page();
      spread(p);
      select(p);
      spread(p);
      p.st().selectPdfPage(1, 1);
      expect(p.st().selPdfPage, way).toEqual({ id: 1, page: 1 });
      expect(elseSelected({ ...p.st(), selPdfPage: null }), way).toBe(false);
      expect(p.st().chosen3d, way).toBeNull();
      // (and the other way round: the page, then that)
      const q = page();
      spread(q);
      q.st().selectPdfPage(1, 0);
      select(q);
      expect(q.st().selPdfPage, way).toBeNull();
    }
  });

  it("is kept by a change that selects nothing anew", () => {
    const held = { sel: { atoms: new Set<number>(), bonds: new Set<number>() }, selPdfPage: { id: 1, page: 0 }, chosen3d: null } as unknown as EditorState;
    expect(oneSelectionOf(held, { hoveredPdf: 1 } as Partial<EditorState>)).toBeNull();
    expect(oneSelectionOf(held, { selPdfs: new Set<number>() })).toBeNull();
  });
});

describe("the keys, with atoms or bonds of a molecule in 3D selected alone", () => {
  it("go as with nothing selected: Delete takes no atom out of it and deletes nothing selected", () => {
    const { st, A } = page();
    for (const i of [0, 1]) st().chooseAtom3d(A, i);
    // (what the keys go by: nothing selected - Delete, Cut and Copy then take what is under the pointer)
    expect(selectedOf(st()).any).toBe(false);
    st().deleteSelection();
    expect(st().molecules3d.map((m) => m.atoms.length)).toEqual([4, 4]);
    expect(st().chosen3d).toEqual({ id: A, atoms: [0, 1], bonds: [] });
  });
});
