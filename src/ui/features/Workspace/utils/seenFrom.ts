/**
 * Where a page is seen from, for what shows the same drawing beside it - a picture whose place the page takes, or gives back - by the
 * page's store: read, or set at once, with no way there. A page not on the screen yet is given it as it comes there. The view itself is
 * the canvas's camera, which PanZoom2D owns; components/FitToContent2D holds the two together (`canvasSeen`).
 */

/** The page's point at the middle of the canvas, in world units, and the CSS pixels to one of them. */
export type SeenFrom = { x: number; y: number; zoom: number };

type Canvas = { get: () => SeenFrom; set: (from: SeenFrom) => void };

const canvases = new WeakMap<object, Canvas>();
const asked = new WeakMap<object, SeenFrom>();

/** The canvas that shows the page of `store`, for as long as it does: set as was asked before it was there. What it gives back lets it go. */
export function canvasSeen(store: object, canvas: Canvas): () => void {
  canvases.set(store, canvas);
  const from = asked.get(store);
  asked.delete(store);
  if (from) canvas.set(from);
  return () => {
    if (canvases.get(store) === canvas) canvases.delete(store);
  };
}

export const seenFrom = (store: object): SeenFrom | null => canvases.get(store)?.get() ?? null;

export function seeFrom(store: object, from: SeenFrom): void {
  const canvas = canvases.get(store);
  if (canvas) canvas.set(from);
  else asked.set(store, from);
}

/** A box on the screen, in CSS pixels, as `getBoundingClientRect` gives one. */
export type OnScreen = { left: number; top: number; width: number; height: number };

/** The part of the page a picture shows: its middle and its size, in world units. */
export type Pictured = { x: number; y: number; w: number; h: number };

/** The part of the page `svg`, a drawing's picture (lib/chem/layout2d `createSVG`), shows; null where there is nothing on it. */
export function partPictured(svg: string): Pictured | null {
  const [x, y, w, h] = (/ viewBox="([^"]+)"/.exec(svg)?.[1] ?? "").split(" ").map(Number);
  // (a picture's y goes down, the page's up)
  return w > 0 && h > 0 && [x, y, w, h].every(Number.isFinite) ? { x: x + w / 2, y: -(y + h / 2), w, h } : null;
}

const middle = (b: OnScreen) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });

/** Where `canvas` is to be seen from for the page to lie as a picture of `part` in `box` has it: whole, in the box's middle, as large as fits. */
export function seenAsIn(part: Pictured, box: OnScreen, canvas: OnScreen): SeenFrom {
  const zoom = Math.min(box.width / part.w, box.height / part.h);
  const [at, of] = [middle(box), middle(canvas)];
  return { zoom, x: part.x + (of.x - at.x) / zoom, y: part.y - (of.y - at.y) / zoom };
}

/** Where on the screen `part` of the page lies, on `canvas` seen `from`. */
export function liesAt(part: Pictured, from: SeenFrom, canvas: OnScreen): OnScreen {
  const of = middle(canvas);
  const [width, height] = [part.w * from.zoom, part.h * from.zoom];
  return { left: of.x + (part.x - from.x) * from.zoom - width / 2, top: of.y - (part.y - from.y) * from.zoom - height / 2, width, height };
}

/** The transform, about its top left corner, that lays a picture of `part` in `box` over that part of the page where it lies at `there`; null where it lies there to half a pixel. */
export function laidOver(part: Pictured, box: OnScreen, there: OnScreen): string | null {
  const here = liesAt(part, seenAsIn(part, box, box), box);
  const by = there.width / here.width;
  const [x, y] = [there.left - box.left - (here.left - box.left) * by, there.top - box.top - (here.top - box.top) * by];
  const off = [here.left - there.left, here.top - there.top, here.width - there.width, here.height - there.height];
  return off.every((d) => Math.abs(d) < 0.5) ? null : `translate(${x}px, ${y}px) scale(${by})`;
}
