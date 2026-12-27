/** A journal's column as a frame on the page (docs/PRESENTING.md, *A column*): its width, the height that follows what is in it, and what counts as in it. */
import { describe, expect, it } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { pointOfStyle } from "../restyle";
import type { ColumnFrame } from "../store/types";
import { pictureDrawn } from "../fileActions";
import { readPaper } from "../utils/copyPaste";
import { selectedBox } from "../utils/extent";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { FOOT_MM, ROOM_MM } from "./columnFrame";
import { columnDrawn, columnMeasured, columnSaid, cutSaid, inPixels } from "./columnPicture";
import { frameContents, paperSvg, slideExport } from "./printPage";
import { boxOfFrame, columnAt, frameOfPaper, framePt, mmPt, withPaper } from "./printFrames";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const state = () => store.getState();
  const mm = mmPt * pointOfStyle(state().docStyle);
  // (a column's top edge and its height, in millimetres, from the page's middle)
  const col = (id?: number) => {
    const f = state().slides.find((s) => (id ? s.id === id : s.paper && "width" in s.paper)) as ColumnFrame;
    return { f, top: boxOfFrame(f).y1 / mm, high: f.h / mm, wide: f.w / mm };
  };
  /** A column `width` wide, its top edge at 0. */
  const put = (width = 178) => state().addSlide(columnAt({ width }, { x: 0, y: (-ROOM_MM / 2) * mm }, ROOM_MM, mm / mmPt))!;
  /** A square `size` wide and high, its top edge `down` under the page's middle line: in millimetres; its id. */
  const square = (down: number, size = 10, x = 0) => {
    state().addShape({ kind: "rect", x0: (x - size / 2) * mm, x1: (x + size / 2) * mm, y0: -(down + size) * mm, y1: -down * mm });
    return state().shapes[state().shapes.length - 1].id;
  };
  const lower = (id: number, by: number) => doc.edit("move", (d) => ({ ...d, shapes: d.shapes!.map((q) => (q.id === id ? { ...q, y0: q.y0 - by * mm, y1: q.y1 - by * mm } : q)) }));
  const drop = (id: number) => doc.edit("delete", (d) => ({ ...d, shapes: d.shapes!.filter((q) => q.id !== id) }));
  // (half of a square's own line lies outside it)
  const line = () => {
    const s = state().shapes[0];
    const b = selectedBox({ ...state(), selShapes: new Set([s.id]) }, styleOf(state().docStyle))!;
    return (Math.min(s.y0, s.y1) - b.y0) / mm;
  };
  return { doc, state, mm, col, put, square, lower, drop, line };
}

describe("a column", () => {
  it("is as wide as asked at its true size - 84 mm is 238.11 pt, 178 mm 504.57 pt - and, empty, 20 mm high", () => {
    const e = editor();
    e.put(84);
    expect(framePt(e.col().f)[0]).toBeCloseTo(238.11, 2);
    expect(framePt(e.col().f)[1]).toBeCloseTo(20 * mmPt, 6);
    expect(framePt({ ...e.col().f, paper: { width: 178 } })[0]).toBeCloseTo(504.57, 2);
    expect(e.col()).toMatchObject({ top: expect.closeTo(0, 6), high: expect.closeTo(20, 6), wide: expect.closeTo(84, 6) });
  });

  it("goes down with what is put in it, one under another, its top edge still, and back as it is taken away", () => {
    const e = editor();
    e.put();
    const depth = e.doc.history().undoDepth;
    e.square(5, 10);
    // (10 mm from 5: it ends at 15, and 3 under it, still within an empty one's 20)
    expect(e.col().high).toBeCloseTo(20, 6);
    const second = e.square(30, 10);
    expect(e.col().high).toBeCloseTo(40 + FOOT_MM + e.line(), 6);
    const third = e.square(55, 10);
    expect(e.col()).toMatchObject({ top: expect.closeTo(0, 6), high: expect.closeTo(65 + FOOT_MM + e.line(), 6) });
    // (each one step, its height with it)
    expect(e.doc.history().undoDepth).toBe(depth + 3);
    e.doc.undo();
    expect(e.col().high).toBeCloseTo(43 + e.line(), 6);
    e.doc.redo();
    // (what lay between taken away: what is under it has not moved, and is in it still)
    e.drop(second);
    expect(e.col().high).toBeCloseTo(68 + e.line(), 6);
    e.drop(third);
    expect(e.col().high).toBeCloseTo(20, 6);
  });

  it("goes by where a thing lies, not by how it got there: dragged down in steps or at once, in it within 20 mm of the rest and out of it past that", () => {
    for (const steps of [1, 40]) {
      const e = editor();
      e.put();
      e.square(5, 15);
      const low = e.square(22, 10);
      for (let i = 0; i < steps; i++) e.lower(low, 16 / steps);
      expect(e.col().high).toBeCloseTo(48 + FOOT_MM + e.line(), 5);
      for (let i = 0; i < steps; i++) e.lower(low, 40 / steps);
      expect(e.col().high).toBeCloseTo(20 + FOOT_MM + e.line(), 5);
    }
  });

  it("keeps rows more than 20 mm apart as they are moved: aside, together, and no farther from the rest than they were; past that, one is out", () => {
    // (three rows, 5 to 15, 30 to 40 and 55 to 65 mm down; the middle one taken away: 40 mm between the two)
    const rows = () => {
      const e = editor();
      e.put();
      const [first, second, third] = [5, 30, 55].map((y) => e.square(y));
      e.drop(second);
      expect(e.col().high).toBeCloseTo(68 + e.line(), 6);
      const move = (ids: number[], dx: number, dy: number) =>
        e.doc.edit("move", (d) => ({ ...d, shapes: d.shapes!.map((q) => (ids.includes(q.id) ? { ...q, x0: q.x0 + dx * e.mm, x1: q.x1 + dx * e.mm, y0: q.y0 - dy * e.mm, y1: q.y1 - dy * e.mm } : q)) }));
      return { ...e, first, third, move };
    };
    for (const steps of [1, 40]) {
      const by = (e: ReturnType<typeof rows>, ids: number[], dx: number, dy: number) => { for (let i = 0; i < steps; i++) e.move(ids, dx / steps, dy / steps); };
      const aside = rows();
      by(aside, [aside.third], 30, 0);
      expect(aside.col()).toMatchObject({ top: expect.closeTo(0, 6), high: expect.closeTo(68 + aside.line(), 5) });
      const both = rows();
      by(both, [both.first, both.third], 0, 12);
      expect(both.col().high).toBeCloseTo(80 + both.line(), 5);
      const up = rows();
      by(up, [up.third], 0, -8);
      expect(up.col().high).toBeCloseTo(60 + up.line(), 5);
      const down = rows();
      by(down, [down.third], 0, 4);
      expect(down.col().high).toBeCloseTo(20, 5);
      // (out of its side, it is out of it)
      const out = rows();
      by(out, [out.third], 120, 0);
      expect(out.col().high).toBeCloseTo(20, 5);
    }
    // (what never was in it is not taken in for the rows' sake: one 25 mm under the last)
    const e = rows();
    const under = e.square(90);
    e.move([e.first, e.third], 1, 0);
    expect(e.col().high).toBeCloseTo(68 + e.line(), 5);
    // (nor over another frame under it)
    e.state().addSlide(columnAt({ width: 84 }, { x: 0, y: (-50 - ROOM_MM / 2) * e.mm }, ROOM_MM, e.mm / mmPt));
    e.drop(under);
    e.move([e.third], 1, 0);
    expect(e.col().high).toBeCloseTo(20, 5);
  });

  it("holds what a print frame holds: a thing across its side edge too, which makes it no wider; one beside it not", () => {
    const e = editor();
    e.put(84);
    e.square(12, 20, 45);
    expect(e.col().high).toBeCloseTo(32 + FOOT_MM + e.line(), 6);
    e.square(12, 40, 80);
    expect(e.col()).toMatchObject({ wide: expect.closeTo(84, 6), high: expect.closeTo(32 + FOOT_MM + e.line(), 6) });
    expect(frameContents(e.state(), e.col().f, styleOf(e.state().docStyle)).part?.shapes).toHaveLength(1);
  });

  it("is as high as a structure in it is drawn, its label with it", () => {
    const e = editor();
    e.put();
    e.state().addBondedPair({ x: 0, y: -15 * e.mm }, { x: 0, y: -30 * e.mm });
    const { atoms } = e.state().model;
    const b = selectedBox({ ...e.state(), sel: { atoms: new Set(atoms.map((a) => a.id)), bonds: new Set() } }, styleOf(e.state().docStyle))!;
    expect(e.col().high).toBeCloseTo(-b.y0 / e.mm + FOOT_MM, 6);
  });

  it("keeps its top edge as it is moved over the page, and what moves with it in it", () => {
    const e = editor();
    const id = e.put();
    const at = { ...e.col().f };
    e.square(5, 30);
    const high = e.col().high;
    e.state().updateSlide(id, { x: 0, y: e.col().f.y + 4 * e.mm });
    expect(e.col().top).toBeCloseTo(4, 6);
    expect(e.col().high).toBeCloseTo(high + 4, 6);
    expect(at.h).toBeLessThan(e.col().f.h);
  });

  it("dragged over what lies on the page, has its top edge where the pointer takes it, though its height changes on the way", () => {
    const e = editor();
    const id = e.put();
    e.square(40, 30);
    const from = { id, x: 0, y: e.col().f.y, h: e.col().f.h };
    for (const down of [10, 25, 30]) {
      e.state().moveAtoms([], "drag", { slides: [{ ...from, y: from.y - down * e.mm }] });
      expect(e.col().top).toBeCloseTo(-down, 6);
    }
    expect(e.col().high).toBeCloseTo(40 + FOOT_MM + e.line(), 6);
  });

  it("ends its room at another print frame under it", () => {
    const e = editor();
    e.put();
    e.square(5, 10);
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, e.mm / mmPt);
    e.state().addSlide({ ...f, y: -22 * e.mm - f.h / 2 });
    e.square(24, 10);
    expect(e.col().high).toBeCloseTo(20, 6);
  });

  it("made of a paper, holds what lay on it, its top edge just over that; and is a paper again about its middle", () => {
    const e = editor();
    const id = e.state().addSlide(frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, e.mm / mmPt))!;
    e.square(0, 10);
    e.square(60, 10);
    const g = withPaper(e.state().slides[0], { width: 178 }, e.mm / mmPt);
    e.state().updateSlide(id, { w: g.w, h: g.h, paper: g.paper });
    expect(e.col()).toMatchObject({ top: expect.closeTo(FOOT_MM + e.line(), 5), high: expect.closeTo(70 + 2 * (FOOT_MM + e.line()), 5), wide: expect.closeTo(178, 6) });
  });

  it("is saved with its width and its height, and comes back so; a width no column has reads as none", () => {
    const e = editor();
    e.put(120);
    e.square(5, 30);
    const text = workspaceText(e.state());
    expect(JSON.parse(text).slides[0].paper).toEqual({ width: 120 });
    const other = editor();
    other.state().openWorkspace(readWorkspace(text)!, true);
    expect(other.state().slides).toEqual(e.state().slides);
    expect([readPaper({ width: 84 }), readPaper({ width: 1 }), readPaper({ width: "84" }), readPaper({ width: 1e9 })]).toEqual([{ width: 84 }, null, null, null]);
  });

  it("says what its edge cuts, at its top as at its sides: a thing across it, not one wholly in it, nor one beside it", () => {
    const said = (put: (e: ReturnType<typeof editor>) => void) => {
      const e = editor();
      const id = e.put(84);
      put(e);
      const st = e.state();
      return cutSaid(st, st.slides.find((s) => s.id === id) as ColumnFrame, styleOf(st.docStyle));
    };
    expect(said((e) => e.square(5, 10))).toEqual([]);
    expect(said((e) => e.square(-5, 10))).toEqual(["Cut at the column's edge: a shape."]);
    expect(said((e) => (e.square(-5, 10), e.square(20, 10, 42)))).toEqual(["Cut at the column's edge: 2 shapes."]);
    expect(said((e) => e.square(5, 10, 60))).toEqual([]);
    // (ethanol standing over the top edge, its O's letter alone across it, and words beside it)
    const ethanol = (e: ReturnType<typeof editor>, y: number) => e.state().putRead({ atoms: [["C", 0, y - 1.5], ["C", 1.3, y - 0.75], ["O", 1.3, y]].map(([el, x, at], i) => ({ id: i + 1, el, x, y: at, r: 0.9 })), bonds: [{ id: 11, a: 1, b: 2, order: 1 }, { id: 12, a: 2, b: 3, order: 1 }] } as never, { arrows: [], pluses: [], captions: [] });
    expect(said((e) => ethanol(e, -6))).toEqual([]);
    expect(said((e) => ethanol(e, 0))).toEqual(["Cut at the column's edge: a structure."]);
    expect(said((e) => (ethanol(e, 0), e.state().addCaption("in water", 6, 0)))).toEqual(["Cut at the column's edge: a structure and words."]);
  });

  it("is measured with the typefaces its words are set in, for what Export's card says of an SVG", async () => {
    const e = editor();
    const id = e.put(84);
    e.square(5, 30);
    e.state().addCaption("in water", 0, -20 * e.mm, undefined, undefined, undefined, undefined, { font: "Didot" });
    const st = e.state();
    const taken = slideExport(st, st.slides.find((s) => s.id === id)!, styleOf(st.docStyle))!;
    expect(await columnMeasured(taken.part.column!, pictureDrawn(taken.part, st, styleOf(st.docStyle)))).toEqual({ ...columnDrawn(taken.part.column!), named: ["Didot"] });
  });

  it("is written at its own width, with none to choose: 84 mm in the card, the SVG 238.11 pt wide, a PNG at 600 dpi 1985 pixels", () => {
    const e = editor();
    e.put(84);
    e.square(5, 30);
    const st = e.state();
    const taken = slideExport(st, e.col().f, styleOf(st.docStyle))!;
    expect(columnSaid(taken.part.column!)).toBe("84 mm");
    const svg = paperSvg(e.col().f, []);
    expect(Number(/ width="([\d.]+)pt"/.exec(svg)![1])).toBeCloseTo(238.11, 2);
    const px = Number(/ width="([\d.]+)"/.exec(inPixels(svg))![1]);
    expect(px).toBeCloseTo(columnDrawn(taken.part.column!).width, 3);
    expect(Math.ceil((px * 600) / 96)).toBe(1985);
  });
});
