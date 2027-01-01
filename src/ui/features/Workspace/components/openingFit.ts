import { viewToShow, type ShowBox, type View } from "../utils/viewShow";

/** What a fit comes to: the zoom it is seen whole at, as near as was allowed, and the middle and the box of what is seen. */
type Fitted = { zoom: number; cx: number; cy: number; box: ShowBox };
/** The canvas a fit is on: its size and how much of its right side the column covers, in pixels, and how far down the middle of its free part lies below its own - a notice over its top. */
type Canvas = { w: number; h: number; cover: number; lift: number };

/** The view `from`, as it is where all of `seen` shows in it, else moved as little as shows it with `pad` pixels round it. */
export function leastMoved(from: View, seen: Fitted, { w, h, cover, lift }: Canvas, pad: number): View {
  const toShow = (margin: number) => viewToShow(from, { w, h, cover }, { ...seen.box, y1: seen.box.y1 + (2 * lift) / from.zoom }, margin);
  return (toShow(0) && toShow(pad)) ?? from;
}

/** The view with the middle of `seen` in the middle of what can be seen of the canvas: half the column to the left of its own. */
export const middled = (seen: Fitted, { cover, lift }: Canvas): View => ({ zoom: seen.zoom, x: seen.cx + cover / 2 / seen.zoom, y: seen.cy + lift / seen.zoom });

/**
 * The view for a file that came onto a page with nothing on it, whichever way it came (store `fitAsOpened`), in 2D and in 3D: as large as
 * what is pasted there stands - `seen` is fitted no nearer than the view was -, farther out only where it does not fit. In the middle of
 * what can be seen: `at`, its middle on the page, moved as little as shows all of it and what is round it as it is selected.
 */
export function openedView(at: { x: number; y: number }, seen: Fitted, canvas: Canvas, pad: number): View {
  return leastMoved({ zoom: seen.zoom, x: at.x + canvas.cover / 2 / seen.zoom, y: at.y }, seen, canvas, pad);
}

/**
 * Whether a fit is the one a canvas opens with - shown whole, on its middle,
 * at the zoom the canvas opens at or as far out as it needs, never further
 * in: what it holds as its view first comes up, or - read off the page, as
 * a file is now (lib/io/structures, in Meno's worker) - the first thing it
 * is given to show, arriving after the view came up empty. Anything drawn
 * there first asks for no fit; a fit asked for after that fits whole.
 */
export function opensWith(at: { firstView: boolean; firstContent: boolean; asked: boolean; fittedBefore: boolean }): boolean {
  return at.firstView || (at.firstContent && at.asked && !at.fittedBefore);
}
