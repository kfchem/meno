import { panFor } from "../menuAt";
import type { ViewAt } from "../menuRoom";

/**
 * Where the view goes for a caret to be seen (docs/EDITOR-2D.md, *Labels
 * typed in place*): `caret`, where it is on the page and half as tall as it
 * is, in a view at `view` - where it stands, or is going - of a canvas `size`
 * px across, `cover` px of its right side being under the column. By what the
 * caret lies past the edge and a margin, as for a menu (menuAt `panFor`), the
 * zoom as it is; null where it is seen.
 */
export function viewToWriteIn(caret: { x: number; y: number; half: number }, view: ViewAt, size: { width: number; height: number }, cover: number): ViewAt | null {
  const x = size.width / 2 + (caret.x - view.x) * view.zoom;
  const y = size.height / 2 - (caret.y - view.y) * view.zoom;
  const half = caret.half * view.zoom;
  const { dx, dy } = panFor({ left: x, right: x, top: y - half, bottom: y + half }, { left: 0, top: 0, right: size.width, bottom: size.height }, cover);
  return dx || dy ? { zoom: view.zoom, x: view.x - dx / view.zoom, y: view.y + dy / view.zoom } : null;
}

/** Where the view goes, likewise, for a box of the page to be seen whole - too large for the canvas, from its top left corner -, the zoom as it is; null where it is. */
export function viewToSee(box: { x0: number; y0: number; x1: number; y1: number }, view: ViewAt, size: { width: number; height: number }, cover: number): ViewAt | null {
  const x = (at: number) => size.width / 2 + (at - view.x) * view.zoom;
  const y = (at: number) => size.height / 2 - (at - view.y) * view.zoom;
  const { dx, dy } = panFor({ left: x(box.x0), right: x(box.x1), top: y(box.y1), bottom: y(box.y0) }, { left: 0, top: 0, right: size.width, bottom: size.height }, cover);
  return dx || dy ? { zoom: view.zoom, x: view.x - dx / view.zoom, y: view.y + dy / view.zoom } : null;
}
