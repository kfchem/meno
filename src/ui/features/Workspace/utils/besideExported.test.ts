import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { styleOf } from "../../../../lib/chem/style";
import { EXPORT_CARD } from "../components/cardBeside";
import { cutBox, cutSaid } from "../presenting/columnPicture";
import { ROOM_MM } from "../presenting/columnFrame";
import { columnAt, mmPt } from "../presenting/printFrames";
import { pointOfStyle } from "../restyle";
import type { ColumnFrame } from "../store/types";
import "../../../../testing/slidesThere";
import { besideExported } from "./besideExported";
import { noneSelected } from "./guiding";

/** A canvas 1000 by 700 px, 50 px to an angstrom, the page's origin at its middle, `cover` px of its right side under the column. */
const canvas = (cover = 0, room = true) => ({ project: ({ x, y }: { x: number; y: number }) => ({ x: 500 + 50 * x, y: 350 - 50 * y }), room: () => (room ? { width: 1000, height: 700, cover } : null) });

/** An empty page. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

/** The card over a page with a rectangle on it, given in px of that canvas, selected; and whether it covers any of it. */
function over(x0: number, y0: number, x1: number, y1: number, cover = 0) {
  const store = page();
  store.getState().addShape({ kind: "rect", x0: (x0 - 500) / 50, x1: (x1 - 500) / 50, y0: (350 - y1) / 50, y1: (350 - y0) / 50 });
  const [s] = store.getState().shapes;
  const st = { ...store.getState(), selShapes: new Set([s.id]) };
  const at = besideExported(st, styleOf(st.docStyle), canvas(cover));
  const covers = at && at.left < x1 && at.left + EXPORT_CARD.width > x0 && at.top < y1 && at.top + Math.min(EXPORT_CARD.height, at.maxHeight) > y0;
  return { at, covers };
}

describe("Export's card over the page", () => {
  it("stands beside what is written, over none of it: at its right, at its left, under it, over it", () => {
    for (const thing of [[100, 100, 400, 600], [500, 100, 950, 600], [250, 20, 750, 200], [250, 500, 750, 690]] as [number, number, number, number][]) {
      const { at, covers } = over(...thing);
      expect(at).toBeDefined();
      expect(covers).toBe(false);
      expect(at!.top).toBeGreaterThanOrEqual(8);
      expect(at!.top + Math.min(EXPORT_CARD.height, at!.maxHeight)).toBeLessThanOrEqual(692);
    }
    expect(over(100, 100, 400, 600).at!.left).toBeGreaterThan(400);
    expect(over(500, 100, 950, 600).at!.left + EXPORT_CARD.width).toBeLessThan(500);
    // (the right side under the reading column: at the left)
    expect(over(450, 100, 550, 600, 300).at!.left + EXPORT_CARD.width).toBeLessThan(450);
  });

  it("is whole in view where what is written lies partly or wholly over the window's edge, as a long menu may leave it", () => {
    for (const thing of [[250, -300, 750, -40], [250, -120, 750, 90], [250, 760, 750, 990], [250, 600, 750, 900]] as [number, number, number, number][]) {
      const { at, covers } = over(...thing);
      expect(covers, String(thing)).toBe(false);
      expect(at!.top, String(thing)).toBeGreaterThanOrEqual(8);
      expect(at!.top + Math.min(EXPORT_CARD.height, at!.maxHeight), String(thing)).toBeLessThanOrEqual(692);
    }
  });

  it("has no place of its own where there is none beside it, with nothing selected, or before the canvas is drawn", () => {
    expect(over(200, 100, 800, 600).at).toBeUndefined();
    const st = page().getState();
    expect(besideExported(st, styleOf(st.docStyle), canvas())).toBeUndefined();
    const picked = { ...st, shapes: [{ id: 1, kind: "rect" as const, x0: -8, x1: -2, y0: -5, y1: 5 }], selShapes: new Set([1]) };
    expect(besideExported(picked, styleOf(st.docStyle), canvas())).toBeDefined();
    expect(besideExported(picked, styleOf(st.docStyle), canvas(0, false))).toBeUndefined();
  });

  // (a column 480 px wide in the middle of the canvas and 600 high, benzene across its top edge at the left)
  it("stands clear of what a column's edge cuts, which it tells of, where the column leaves it no room", () => {
    const store = page();
    const style = styleOf(store.getState().docStyle);
    const mm = mmPt * pointOfStyle(store.getState().docStyle);
    const px = 480 / (84 * mm);
    const id = store.getState().addSlide(columnAt({ width: 84 }, { x: 0, y: (-ROOM_MM / 2) * mm }, ROOM_MM, mm / mmPt))!;
    store.getState().addShape({ kind: "rect", x0: 100 / px, x1: 200 / px, y0: -500 / px, y1: -100 / px });
    const ring = Array.from({ length: 6 }, (_, i) => ({ id: 101 + i, el: "C", x: -180 / px + 1.4 * Math.sin((i * Math.PI) / 3), y: 1.4 * Math.cos((i * Math.PI) / 3), r: 0.9 }));
    store.getState().putRead({ atoms: ring, bonds: ring.map((a, i) => ({ id: 201 + i, a: a.id, b: ring[(i + 1) % 6].id, order: i % 2 ? 1 : 2 })) } as never, { arrows: [], pluses: [], captions: [] });
    const st = { ...noneSelected(store.getState()), selSlides: new Set([id]) };
    const f = st.slides.find((s) => s.id === id) as ColumnFrame;
    const seen = { project: ({ x, y }: { x: number; y: number }) => ({ x: 500 + px * x, y: 50 - px * y }), room: () => ({ width: 1000, height: 700, cover: 0 }) };
    expect(cutSaid(st, f, style)).toEqual(["Cut at the column's edge: a structure."]);
    expect(besideExported(st, style, seen)).toBeUndefined();
    const at = besideExported(st, style, seen, f)!;
    const cut = cutBox(st, f, style)!;
    const [left, right, top, bottom] = [500 + px * cut.x0, 500 + px * cut.x1, 50 - px * cut.y1, 50 - px * cut.y0];
    expect(at.left < right && at.left + EXPORT_CARD.width > left && at.top < bottom && at.top + Math.min(EXPORT_CARD.height, at.maxHeight) > top).toBe(false);
    expect(at.top + Math.min(EXPORT_CARD.height, at.maxHeight)).toBeLessThanOrEqual(692);
  });
});
