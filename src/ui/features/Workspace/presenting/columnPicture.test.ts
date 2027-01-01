/** A column of the page written as a picture of itself (docs/PRESENTING.md, *A column*): SVG and PNG at its own width. */
import { describe, expect, it } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { pointOfStyle } from "../restyle";
import type { ColumnFrame } from "../store/types";
import { ROOM_MM } from "./columnFrame";
import { columnFile } from "./columnPicture";
import { columnAt } from "./printFrames";

/** A column 178 mm wide with two atoms in it, written as `kind`; what was drawn in pixels, and at what resolution. */
async function written(kind: "svg" | "png", dpi = 600, most = Infinity) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().addSlide(columnAt({ width: 178 }, { x: 0, y: 0 }, ROOM_MM, pointOfStyle(store.getState().docStyle)));
  store.getState().addBondedPair({ x: -1, y: 0 }, { x: 1, y: 0 });
  const st = store.getState();
  const letters: unknown[] = [];
  const asked: { width: number; dpi: number }[] = [];
  const drawing = async () => [{ level: 0, svg: '<svg width="10" height="10" viewBox="-1 -1 2 2"><path d="M0 0"/></svg>' }];
  const deps = { drawing, allowed: async () => "full", pdfPage: async () => new Uint8Array(), picture: async () => null, hold: () => "" } as unknown as Parameters<typeof columnFile>[5];
  const raster = async (svg: string, at: number) => {
    asked.push({ width: Number(/ width="([\d.]+)"/.exec(svg)![1]), dpi: at });
    return { png: new Uint8Array(), dpi: Math.min(at, most) };
  };
  const file = columnFile(kind, st, st.slides[0] as ColumnFrame, styleOf(st.docStyle), dpi, deps, (l) => (letters.push(l), drawing), raster, "too large", "a.png");
  return { file, asked, letters };
}

describe("a column's picture", () => {
  it("is, as an SVG, 504.57 pt wide - 178 mm - its drawing in its place, its words carrying their letters", async () => {
    const w = await written("svg");
    const { made, said } = await w.file;
    expect(Number(/ width="([\d.]+)pt"/.exec(made as string)![1])).toBeCloseTo(504.57, 2);
    expect(made).toContain('<path d="M0 0"/>');
    expect([said, w.letters]).toEqual([null, [true]]);
  });

  it("is refused as a PNG where it cannot be drawn so fine, never made coarser", async () => {
    const w = await written("png", 1200, 900);
    await expect(w.file).rejects.toThrow("too large");
    expect(w.asked[0].dpi).toBe(1200);
    expect(w.asked[0].width).toBeCloseTo((178 / 25.4) * 96, 2);
    expect(w.letters).toEqual(["drawn"]);
  });
});
