import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { guideMove } from "./guiding";
import { pdfRoom } from "../../../../lib/pdf/layout";
import type { EditorState } from "../store/types";

// One thing moved by itself - a "+" or a PDF, selected or not - lines up as the selection would with it alone selected: its own box is
// what moves, and all else on the page, what is selected too, is there to line up with (docs/PRESENTING.md, *Guides*).

const none = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };
const world = (cx: number, cy: number) => ({ x: cx, y: cy });

/** Two boxes 60 high, their middles at y 30, 160 apart; a "+" between them, its middle at (120, 30.1) - or none. */
function page(withPlus = true) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const s = store.getState();
  s.addShape({ kind: "rect", x0: 0, y0: 0, x1: 40, y1: 60 });
  s.addShape({ kind: "rect", x0: 200, y0: 0, x1: 240, y1: 60 });
  const plus = withPlus ? s.addPlus(120, 30.1) : -1;
  return { store, plus };
}

describe("a \"+\" moved by itself", () => {
  it("lines up with the middle of the boxes beside it, and shows it", () => {
    const { store, plus } = page();
    const g = guideMove(store, world, { x: 120, y: 30.1 }, { plus });
    // (its middle 0.1 off theirs - put on it)
    const d = g.step(0, 0, none);
    expect(d.x).toBe(0);
    expect(30.1 + d.y).toBeCloseTo(30, 9);
    expect(store.getState().guides).not.toBeNull();
    g.end();
    expect(store.getState().guides).toBeNull();
  });

  it("is what moves, not the selection, which stays there to line up with", () => {
    const { store, plus } = page();
    store.getState().selectShapes([store.getState().shapes[0].id]);
    const g = guideMove(store, world, { x: 120, y: 30.1 }, { plus });
    expect(30.1 + g.step(0, 0, none).y).toBeCloseTo(30, 9);
  });

  it("goes as the pointer does with the guides held off", () => {
    const { store, plus } = page();
    const g = guideMove(store, world, { x: 120, y: 30.1 }, { plus });
    expect(g.step(0, 0, { ...none, metaKey: true, altKey: true })).toEqual({ x: 0, y: 0 });
  });
});

describe("a \"+\" to line up with", () => {
  it("a box moved next to it is put on its middle", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const s = store.getState();
    s.addPlus(0, 50);
    s.addShape({ kind: "rect", x0: 40, y0: 40.1, x1: 80, y1: 60.1 });
    store.getState().selectShapes([store.getState().shapes[0].id]);
    // (its middle at 50.1, 0.1 off the "+"'s at 50)
    const d = guideMove(store, world, { x: 60, y: 50.1 }).step(0, 0, none);
    expect(d.x).toBe(0);
    expect(50.1 + d.y).toBeCloseTo(50, 9);
  });
});

describe("a PDF moved by itself", () => {
  it("lines up with the middle of the boxes beside it", () => {
    const { store } = page(false);
    // (put so that its room's middle is 0.2 off theirs)
    const at = { id: 7, name: "a.pdf", sha256: "0".repeat(64), pages: [[20, 20]] as const, x: 120, y: 30, page: 0 };
    const off = (pdfRoom(at).y0 + pdfRoom(at).y1) / 2 - 30;
    const pdf = { ...at, y: 30.2 - off };
    store.setState({ pdfs: [pdf] } as unknown as Partial<EditorState>);
    const r = pdfRoom(pdf);
    const g = guideMove(store, world, { x: 120, y: pdf.y }, { pdf: 7 });
    const d = g.step(0, 0, none);
    // (its room's middle put on theirs, at 30)
    expect((r.y0 + r.y1) / 2 + d.y).toBeCloseTo(30, 9);
    expect(d.x).toBe(0);
  });
});
