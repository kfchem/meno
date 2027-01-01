import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { centredAt, clipItems, readRecord, recordText } from "../utils/copyPaste";
import { menuScope } from "../utils/menuScope";
import { pointOfStyle } from "../restyle";
import { frameOfPaper, printFrameAround } from "../presenting/printFrames";
import { DEFAULT_STYLE_CHOICE } from "../../../../lib/chem/style";
import "../../../../testing/slidesThere";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, state: () => store.getState() };
}

const WIDE = { w: 32, h: 18 };

describe("a print frame", () => {
  it("is made round a selection as one step, and one undo takes it away", () => {
    const { doc, state } = editor();
    state().addBondedPair({ x: -1, y: 0 }, { x: 1, y: 0 });
    const depth = doc.history().undoDepth;
    const point = pointOfStyle(state().docStyle);
    const id = state().addSlide(printFrameAround({ x0: -1, y0: -0.5, x1: 1, y1: 0.5 }, point));
    expect(id).not.toBeNull();
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(state().slides[0]).toMatchObject({ x: 0, y: 0, paper: { size: "a4", landscape: true } });
    doc.undo();
    expect(state().slides).toEqual([]);
    // (the drawing it was made round is still there)
    expect(state().model.atoms).toHaveLength(2);
  });

  it("is saved in the workspace's file with its paper, the way it lies and its place, and comes back so", () => {
    const { state } = editor();
    const point = pointOfStyle(state().docStyle);
    state().addSlide({ x: 0, y: 0, ...WIDE });
    state().addSlide(frameOfPaper({ size: "letter", landscape: true }, { x: 40, y: -12 }, point));
    const text = workspaceText(state());
    const saved = JSON.parse(text).slides;
    expect(saved[1]).toEqual({ id: 2, x: 40, y: -12, w: 792 * point, h: 612 * point, paper: { size: "letter", landscape: true } });
    // (a slide is written as it was: no paper)
    expect("paper" in saved[0]).toBe(false);
    const other = editor();
    other.state().openWorkspace(readWorkspace(text)!, true);
    expect(other.state().slides[1]).toEqual({ id: 2, x: 40, y: -12, w: 792 * point, h: 612 * point, paper: { size: "letter", landscape: true } });
    expect(other.state().slides[0]).toEqual({ id: 1, x: 0, y: 0, ...WIDE });
  });

  it("is copied and pasted with its paper in Meno's own record; a paper that does not read leaves a slide", () => {
    const { state } = editor();
    const part = { atoms: [], bonds: [], slides: [{ id: 4, x: 1, y: 2, w: 10, h: 14, paper: { size: "a4" as const } }] };
    expect(clipItems(part).map((i) => i.flavor)).toEqual(["meno"]);
    const back = readRecord(recordText(part))!;
    expect(back.slides).toEqual(part.slides);
    state().pasteModel(centredAt(back, { x: 50, y: 0 }));
    expect(state().slides[0]).toMatchObject({ x: 50, y: 0, paper: { size: "a4" } });
    const odd = readRecord(JSON.stringify({ format: "meno-structure", version: 1, atoms: [], bonds: [], slides: [{ id: 1, x: 0, y: 0, w: 10, h: 14, paper: { size: "a3" } }] }))!;
    expect(odd.slides).toEqual([{ id: 1, x: 0, y: 0, w: 10, h: 14 }]);
  });

  it("is moved, never made larger or smaller but with its paper, and given another paper as one step", () => {
    const { doc, state } = editor();
    const point = pointOfStyle(state().docStyle);
    const id = state().addSlide(frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, point))!;
    const was = state().slides[0];
    state().updateSlide(id, { x: 5, y: 6 });
    expect(state().slides[0]).toMatchObject({ x: 5, y: 6, w: was.w, h: was.h });
    // (a corner's drag, or anything else asking another size: its size stays its paper's)
    state().updateSlide(id, { w: 1, h: 1 });
    expect(state().slides[0]).toMatchObject({ w: was.w, h: was.h });
    state().updateSlide(id, { around: true });
    expect("around" in state().slides[0]).toBe(false);
    const depth = doc.history().undoDepth;
    const turned = frameOfPaper({ size: "a4", landscape: true }, { x: 5, y: 6 }, point);
    state().updateSlide(id, { w: turned.w, h: turned.h, paper: turned.paper });
    expect(state().slides[0]).toMatchObject({ x: 5, y: 6, w: was.h, h: was.w, paper: { size: "a4", landscape: true } });
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(state().slides[0]).toMatchObject({ w: was.w, h: was.h, paper: { size: "a4" } });
  });

  it("is in no talk: the talk is given from the slides alone, and their order is among themselves", () => {
    const { state } = editor();
    const point = pointOfStyle(state().docStyle);
    const a = state().addSlide({ x: 0, y: 0, ...WIDE })!;
    const f = state().addSlide(frameOfPaper({ size: "a4" }, { x: 30, y: 0 }, point))!;
    const b = state().addSlide({ x: 60, y: 0, ...WIDE })!;
    state().orderSlide(b, 0);
    expect(state().slides.map((s) => s.id)).toEqual([b, f, a]);
    state().present(5);
    expect(state().presenting).toEqual({ at: 1 });
    state().presentAt(2);
    expect(state().presenting).toEqual({ at: 1 });
    state().endPresenting();
    // (with print frames alone, no talk)
    state().removeSlide(a);
    state().removeSlide(b);
    state().present(0);
    expect(state().presenting).toBeNull();
  });

  it("is named as what it is in its menu's first line", () => {
    const { state } = editor();
    const point = pointOfStyle(state().docStyle);
    const f = state().addSlide(frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, point))!;
    const s = state().addSlide({ x: 90, y: 0, ...WIDE })!;
    expect(menuScope(state(), "slide", f).thing).toBe("This print frame");
    expect(menuScope(state(), "slide", s).thing).toBe("This slide");
    state().selectSlides([f, s]);
    expect(menuScope(state(), "slide", f).count).toBe("1 slide, 1 print frame");
  });

  it("keeps its paper as the drawing's style changes: its place moves with the page, and it is as many points as before", () => {
    const { state } = editor();
    const was = pointOfStyle(state().docStyle);
    const id = state().addSlide(frameOfPaper({ size: "a4" }, { x: 10, y: 10 }, was))!;
    state().setDocumentStyle({ ...DEFAULT_STYLE_CHOICE, preset: "rsc", changes: {} } as never);
    const now = pointOfStyle(state().docStyle);
    // (a style whose bond prints at another length: the page's units in a point are others)
    expect(now).not.toBeCloseTo(was, 6);
    const f = state().slides.find((s) => s.id === id)!;
    expect(f.paper).toEqual({ size: "a4" });
    expect(f.w / now).toBeCloseTo(595.28, 2);
    expect(f.h / now).toBeCloseTo(841.89, 2);
  });
});
