import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { columnDrag } from "./tableEdge";
import { tableNow } from "./tableMenu";

// A column of a table made wider or narrower by its edge (docs/EDITOR-2D.md, *A table*), and the widths it takes from another's.

/** A page with a table of `text`; `wide`: how wide its columns stand; `drag`: the first one's edge taken to where it is `to` wide, a pixel being `px` of the page. */
function page(text: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addCaption(text, 0, 0, undefined, undefined, undefined, undefined, { grid: {} });
  const now = () => tableNow(store, id)!;
  const laid = () => now().laid(now().c);
  const wide = () => laid().xs.slice(1).map((x, i) => x - laid().xs[i]);
  const drag = (to: number, px: number) => {
    const from = { x: 0, y: 0 };
    const held = columnDrag(store, id, 0, (x, y) => ({ x: x * px, y: -y * px }), from)!;
    held.step({ clientX: (to - wide()[0]) / px, clientY: 0 } as Parameters<typeof held.step>[0]);
    held.end();
  };
  return { wide, drag, lines: () => laid().cells.map((r) => r[0].set.lines) };
}

describe("a column's width taken from another's", () => {
  it("is not taken where the column's longest word would break: Entry beside a column a letter narrower", () => {
    const p = page("Entry\tEntr\n1\tx");
    const [own, other] = p.wide();
    expect(other).toBeLessThan(own);
    const to = own + (own - other) / 4;
    p.drag(to, (own - other) / 3);
    expect(p.wide()[0]).toBeCloseTo(to, 6);
    expect(p.lines()).toEqual([1, 1]);
  });
  it("is where every word has its room, the words going into lines", () => {
    const p = page("Entry no\tEntrys\n1\tx");
    const other = p.wide()[1];
    p.drag(other * 1.04, other / 50);
    expect(p.wide()[0]).toBeCloseTo(other, 6);
    expect(p.lines()).toEqual([2, 1]);
  });
});
