// A page that takes the place of a picture of the same drawing has every atom where the picture has it, to half a pixel, and a picture
// laid over a page every atom where the page has it (./seenFrom): the picture's own lines and letters against the view the page is given.
import { expect, it, vi } from "vitest";
import { shownFrom } from "../../../../web/workspace/element";
import { canvasSeen, laidOver, liesAt, partPictured, seeFrom, seenAsIn, seenFrom, type OnScreen, type SeenFrom } from "./seenFrom";

const CANVAS: OnScreen = { left: 100, top: 40, width: 480, height: 320 };
/** Where `at`, a point of the page, is drawn on `canvas` seen `from`: as an orthographic camera straight above draws it. */
const drawnAt = (at: { x: number; y: number }, from: SeenFrom, canvas: OnScreen) => ({
  x: canvas.left + canvas.width / 2 + (at.x - from.x) * from.zoom,
  y: canvas.top + canvas.height / 2 - (at.y - from.y) * from.zoom,
});

it.each([
  ["at its own size, in the middle", "CC(=O)Oc1ccccc1C(=O)O", 1, 0, 0],
  ["in a corner", "OCCN", 1, -120, 60],
  ["twice its size", "C[N+](C)(C)C", 2, 0, 0],
  ["fitted into a box of another shape", "CCCCCCCCCC", 0, 10, 0],
])("a picture %s: every atom of the page lies where the picture has it", async (_, smiles, zoom, dx, dy) => {
  const shown = await shownFrom(smiles, { zoom: zoom || 1 });
  if (shown.svg === null) throw new Error(shown.why);
  const [x0, y0, w, h, width, height] = /viewBox="(\S+) (\S+) (\S+) (\S+)" width="([^"]+)" height="([^"]+)"/.exec(shown.svg)!.slice(1).map(Number);
  const [bw, bh] = zoom ? [width, height] : [300, 200];
  const box = { left: CANVAS.left + (CANVAS.width - bw) / 2 + dx, top: CANVAS.top + (CANVAS.height - bh) / 2 + dy, width: bw, height: bh };
  const part = partPictured(shown.svg)!;
  const from = seenAsIn(part, box, CANVAS);
  // (an SVG's own rule: its viewBox whole in its box, in the middle)
  const scale = Math.min(bw / w, bh / h);
  const inPicture = (a: { x: number; y: number }) => ({ x: box.left + (bw - w * scale) / 2 + (a.x - x0) * scale, y: box.top + (bh - h * scale) / 2 + (-a.y - y0) * scale });
  expect(shown.drawn.atoms.length).toBeGreaterThan(3);
  for (const a of shown.drawn.atoms) {
    const [p, q] = [inPicture(a), drawnAt(a, from, CANVAS)];
    expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(0.01);
  }
  // (and given back where it was, there is no way to go)
  expect(laidOver(part, box, liesAt(part, from, CANVAS))).toBeNull();
});

it("a picture written of a page panned and zoomed is laid over it, atom on atom", async () => {
  const shown = await shownFrom("CC(=O)Oc1ccccc1C(=O)O", {});
  if (shown.svg === null) throw new Error(shown.why);
  const part = partPictured(shown.svg)!;
  const from = { x: part.x + 1.3, y: part.y - 0.7, zoom: 33 };
  const box = { left: 200, top: 90, width: 210, height: 160 };
  const [, tx, ty, k] = /translate\((\S+)px, (\S+)px\) scale\((\S+)\)/.exec(laidOver(part, box, liesAt(part, from, CANVAS))!)!.map(Number);
  const own = seenAsIn(part, box, box);
  for (const a of shown.drawn.atoms) {
    const [p, q] = [drawnAt(a, own, box), drawnAt(a, from, CANVAS)];
    expect(Math.hypot(box.left + tx + (p.x - box.left) * k - q.x, box.top + ty + (p.y - box.top) * k - q.y)).toBeLessThan(0.01);
  }
});

it("nothing on a page has no part pictured", () => {
  expect(partPictured('<svg viewBox="0 0 0 0" width="0" height="0">')).toBeNull();
  expect(partPictured('<svg viewBox="Infinity -Infinity NaN NaN">')).toBeNull();
});

it("a page is seen from where it is told, at once, or as it comes on the screen", () => {
  const store = {};
  let now: SeenFrom = { x: 0, y: 0, zoom: 40 };
  const canvas = { get: () => now, set: vi.fn((from: SeenFrom) => void (now = from)) };
  expect(seenFrom(store)).toBeNull();
  seeFrom(store, { x: 1, y: 2, zoom: 19 });
  const gone = canvasSeen(store, canvas);
  expect(seenFrom(store)).toEqual({ x: 1, y: 2, zoom: 19 });
  seeFrom(store, { x: 3, y: 4, zoom: 20 });
  expect(now).toEqual({ x: 3, y: 4, zoom: 20 });
  gone();
  expect(seenFrom(store)).toBeNull();
  expect(canvas.set).toHaveBeenCalledTimes(2);
});
