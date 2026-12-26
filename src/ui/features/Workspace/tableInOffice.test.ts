/**
 * A table in the picture Office takes (docs/EDITOR-2D.md, *A table*): through the copy's own path, both forms Office is given and both
 * drawings an EMF holds - each cell's words text, none run into another cell's, its lines lines.
 */
import { describe, expect, it } from "vitest";
import { emfPlusRecords, emfRecords } from "../../../lib/chem/emf";
import { ACS_1996 } from "../../../lib/chem/style";
import { tableText, type WordsGrid } from "../../../lib/chem/tableWords";
import { gvmlImages } from "../../../lib/office/gvml";
import { pictureItems } from "./picture";
import type { Drawn } from "./store/types";

const NONE = { aromaticEnabled: false, aromaticRings: {} };
const [POLYLINE, POLYGON, TEXT] = [4, 3, 84];
const [DRAW_LINES, DRAW_TEXT] = [0x400d, 0x4036];

/** The EMF a table of `rows` is copied as, by itself and as it is in Office's own form. */
async function copied(rows: string[][], grid: WordsGrid = {}): Promise<Uint8Array[]> {
  const model: Drawn = { atoms: [], bonds: [], captions: [{ id: 1, x: 3, y: -2, text: tableText(rows), grid }] };
  const items = await pictureItems(model, NONE, ACS_1996, new Set(["gvml", "emf"] as const));
  const of = (flavor: string) => items.find((i) => i.flavor === flavor)!.bytes!;
  const [inside] = gvmlImages(of("gvml"));
  expect(inside.name).toMatch(/\.emf$/);
  return [inside.data, of("emf")];
}
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const units = (v: DataView, at: number, n: number) => String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint16(at + 2 * i, true)));
/** Every text an EMF writes, in order: as Windows draws it, and as its smooth half does. */
const texts = (emf: Uint8Array) => {
  // (the record's string: how many letters at 36 of its body, and where they are, from the record's own start, at 40)
  const gdi = emfRecords(emf)!.flatMap((r) => (r.type === TEXT ? [units(view(r.body), view(r.body).getUint32(40, true) - 8, view(r.body).getUint32(36, true))] : []));
  // (how many letters at 12, and they themselves from 16)
  const smooth = emfPlusRecords(emf).flatMap((r) => (r.type === DRAW_TEXT ? [units(r.data, 16, r.data.getUint32(12, true))] : []));
  return { gdi, smooth };
};
/** Every line an EMF draws, from end to end. */
const lines = (emf: Uint8Array) =>
  emfRecords(emf)!.flatMap((r) => {
    if (r.type !== POLYLINE) return [];
    const v = view(r.body);
    return [Array.from({ length: v.getUint32(16, true) }, (_, i) => ({ x: v.getInt32(20 + 8 * i, true), y: v.getInt32(24 + 8 * i, true) }))];
  });

describe("a table copied for Office", () => {
  it("has each cell's words as text of its own, a formula's count low beside its letters, a broken cell's lines each one", async () => {
    for (const emf of await copied([["entry", "in H2O"], ["1", "pale yellow oil"]], { widths: [null, 4] })) {
      const { gdi, smooth } = texts(emf);
      expect(smooth).toEqual(gdi);
      expect(gdi.join("|")).toBe("entry|in H|2|O|1|pale|yellow|oil");
    }
  });

  it("has its lines as lines, as many as it is drawn with, straight, and nothing filled", async () => {
    const rows = [["entry", "Ar"], ["1", "Ph"], ["2", "Me"]];
    for (const [grid, across, down] of [[{}, 3, 0], [{ lines: "all" }, 4, 3], [{ lines: "none" }, 0, 0]] as const)
      for (const emf of await copied(rows, grid)) {
        const all = lines(emf);
        expect(all.every((l) => l.length === 2)).toBe(true);
        expect(all.filter(([a, b]) => a.y === b.y && a.x !== b.x)).toHaveLength(across);
        expect(all.filter(([a, b]) => a.x === b.x && a.y !== b.y)).toHaveLength(down);
        expect(emfPlusRecords(emf).filter((r) => r.type === DRAW_LINES)).toHaveLength(across + down);
        expect(emfRecords(emf)!.filter((r) => r.type === POLYGON)).toHaveLength(0);
        expect(texts(emf).gdi).toEqual(rows.flat());
      }
  });

  it("is a picture as large as its lines reach, none cut off, and its words between them", async () => {
    for (const emf of await copied([["entry", "Ar"], ["1", "Ph"]], { lines: "all" })) {
      // (the picture's edges, in device pixels; what is drawn, in twentieths of one)
      const [x0, y0, x1, y1] = [8, 12, 16, 20].map((at) => 20 * view(emf).getInt32(at, true));
      const ends = lines(emf).flat();
      expect(ends).toHaveLength(2 * (3 + 3));
      const [xs, ys] = [ends.map((p) => p.x), ends.map((p) => p.y)];
      const clear = [Math.min(...xs) - x0, x1 - Math.max(...xs), Math.min(...ys) - y0, y1 - Math.max(...ys)];
      // (clear of every edge, and by no more than a letter's height)
      for (const c of clear) expect(c).toBeGreaterThan(0);
      for (const c of clear) expect(c).toBeLessThan(200);
      // (each text begins between its column's lines and its row's)
      const at = emfRecords(emf)!.flatMap((r) => (r.type === TEXT ? [{ x: view(r.body).getInt32(28, true), y: view(r.body).getInt32(32, true) }] : []));
      const across = [...new Set(lines(emf).flatMap(([a, b]) => (a.x === b.x ? [a.x] : [])))];
      const down = [...new Set(lines(emf).flatMap(([a, b]) => (a.y === b.y ? [a.y] : [])))];
      expect(at.map((p) => [across.filter((x) => x < p.x).length, down.filter((y) => y < p.y).length])).toEqual([[1, 1], [2, 1], [1, 2], [2, 2]]);
    }
  });
});
