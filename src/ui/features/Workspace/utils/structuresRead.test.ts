/**
 * A figure of a PDF's page that is a picture, read in the column (structuresRead `figureRead`): a ring drawn by the test as a 300 dpi
 * picture. Drawn too small to read, it is one structure refused - lit along its lines on the pointer's path, a press saying why - never
 * nothing; drawn large enough, it is read.
 */
import { describe, expect, it } from "vitest";
import type { Box } from "../../../../lib/figure/drawn";
import { figureRead } from "./structuresRead";
import { PRESS_WIDENED, structureAt } from "./pageStructures";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { dragStructure, setStructureSay } from "../components/structureDrag";

type Pt = [number, number];

/** A picture `size` pixels square of a hexagon a bond of `bond` pixels long, lines `w` wide, each pixel as much ink as of it is covered (sixteen samples). */
function ring(bond: number, w = 2): { width: number; height: number; data: ArrayBuffer; corners: Pt[] } {
  const size = Math.round(bond * 3.2);
  const c = size / 2;
  const corners = Array.from({ length: 6 }, (_, k): Pt => [c + bond * Math.sin((k * Math.PI) / 3), c - bond * Math.cos((k * Math.PI) / 3)]);
  const near = (x: number, y: number) =>
    corners.some((p, k) => {
      const q = corners[(k + 1) % 6];
      const d = [q[0] - p[0], q[1] - p[1]];
      const t = Math.min(Math.max(((x - p[0]) * d[0] + (y - p[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]), 0), 1);
      return Math.hypot(x - (p[0] + t * d[0]), y - (p[1] + t * d[1])) <= w / 2;
    });
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let n = 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (near(x + (i + 0.5) / 4, y + (j + 0.5) / 4)) n++;
      const v = Math.round(255 * (1 - n / 16));
      data.set([v, v, v, 255], 4 * (y * size + x));
    }
  return { width: size, height: size, data: data.buffer, corners };
}

/** The ring's figure read in the column: the picture lying at (100, 200) on the page, a pixel 0.24 of its points (300 dpi). */
function readRing(bond: number) {
  const pic = ring(bond);
  const at = { scale: 0.24, x: 100, y: 200 };
  const box: Box = [100, 200, 100 + pic.width * at.scale, 200 + pic.height * at.scale];
  const got = figureRead({
    objects: [],
    text: null,
    figures: [box],
    k: 0,
    drawn: { paths: [], letters: [], pictures: [box] },
    sha256: "a".repeat(64),
    page: 1,
    picture: { width: pic.width, height: pic.height, data: pic.data, at, known: [] },
  });
  return { got, box, onPage: (p: Pt) => ({ x: at.x + p[0] * at.scale, y: at.y + p[1] * at.scale }), corners: pic.corners };
}

describe("a figure that is a picture, read in the column", () => {
  it("drawn too small to read, is one structure refused: lit along its lines where the pointer comes, a press saying why", () => {
    const { got, box, onPage, corners } = readRing(17);
    expect(got.structures).toHaveLength(1);
    const [st] = got.structures;
    expect(st.read).toEqual({ none: "The picture is drawn too small to read." });
    // (its lines: the ring's six sides - a corner traced at so few pixels may cut one in two - where the picture lies on the page)
    expect(st.bonds.length).toBeGreaterThanOrEqual(6);
    for (const p of st.bonds.flat()) {
      expect(p.x).toBeGreaterThanOrEqual(box[0]);
      expect(p.x).toBeLessThanOrEqual(box[2]);
      expect(p.y).toBeGreaterThanOrEqual(box[1]);
      expect(p.y).toBeLessThanOrEqual(box[3]);
    }
    // (the pointer on a line's middle finds it, and in the ring's empty middle too: its lines are too small to aim at - taken anywhere
    //  over them, and reached as a structure drawn with the least bond read, 20 pixels; well outside them, not)
    const mid = onPage([(corners[0][0] + corners[1][0]) / 2, (corners[0][1] + corners[1][1]) / 2]);
    expect(structureAt(got.structures, mid.x, mid.y)).toBe(st);
    const centre = onPage([(corners[0][0] + corners[3][0]) / 2, (corners[0][1] + corners[3][1]) / 2]);
    expect(structureAt(got.structures, centre.x, centre.y)).toBe(st);
    expect(st.reach).toBeCloseTo((20 * 0.24) / 3, 6);
    expect(structureAt(got.structures, box[0] - 3, centre.y)).toBeNull();
  });

  it("drawn far too small - its bond a few pixels - is still found anywhere over it, lit, and a press says why, nothing carried", () => {
    const { got, onPage, corners } = readRing(9);
    expect(got.structures).toHaveLength(1);
    const [st] = got.structures;
    expect(st.read).toEqual({ none: "The picture is drawn too small to read." });
    // (every point over its lines, a tenth of a bond apart, is found by the pointer - and by a press)
    const [x0, y0, x1, y1] = st.labels[0];
    for (let y = y0; y <= y1; y += (y1 - y0) / 10)
      for (let x = x0; x <= x1; x += (x1 - x0) / 10) {
        expect(structureAt(got.structures, x, y)).toBe(st);
        expect(structureAt(got.structures, x, y, undefined, PRESS_WIDENED)).toBe(st);
      }
    // (lit along its lines as a structure of the least bond read is: wide enough to be seen)
    expect(st.reach * 3).toBeCloseTo(20 * 0.24, 6);
    // (pressed and dragged: not carried, why said where the chemistry's notices are)
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const said: string[] = [];
    setStructureSay(store, (w) => void (w && said.push(w)));
    const at = onPage(corners[0]);
    dragStructure(store, { id: 1, sha256: "a".repeat(64) }, 1, st, at, { pxPerPoint: 1, at: (_: number, x: number, y: number) => ({ x, y }) });
    expect(said).toEqual(["The picture is drawn too small to read."]);
    expect(store.getState().pdfStructureFlight).toBeNull();
  });

  it("drawn large enough, is read: a ring of six, its atoms at the ring's corners on the page - drawn small, read from it twice as fine", () => {
    for (const bond of [22, 40]) {
      const { got, onPage, corners } = readRing(bond);
      expect(got.structures).toHaveLength(1);
      const st = got.structures[0];
      if ("none" in st.read) throw new Error(st.read.none);
      expect(st.read.model.atoms).toHaveLength(6);
      expect(st.read.model.bonds).toHaveLength(6);
      for (const c of corners) expect(Math.min(...st.atoms.map((a) => Math.hypot(a.x - onPage(c).x, a.y - onPage(c).y)))).toBeLessThan(0.1 * bond * 0.24);
    }
  });
});
