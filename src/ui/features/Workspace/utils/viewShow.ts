/**
 * Where the view goes to show what was just put down on the page (docs/
 * WORKSPACE.md, *Putting things down*): nowhere, where it can be seen
 * whole already - in the part of the canvas the column beside it leaves
 * (`cover`, its width on the screen) - else moved along, as little as
 * takes it in with a margin, and only if that is not enough, out as little
 * as needed, it in the middle of what can be seen. Never further in.
 * A column opening (or shutting, or going wider) as it is asked counts as
 * it will be once it is there: the view follows the column by half as much
 * as it covers more (components/coverLayer `FollowCover`), so the view goes
 * now to where that following brings it to rest showing it - one move.
 */

/** What is kept clear round what is shown, in screen pixels. */
export const SHOWN_MARGIN = 48;

/** A box on the page. */
export type ShowBox = { x0: number; x1: number; y0: number; y1: number };
/** A view: its middle on the page, and its zoom (screen pixels to a page unit). */
export type View = { x: number; y: number; zoom: number };

/** Whether `box` is wider or taller than what is seen of the page at `zoom` beside the column. */
export function largerThanView(zoom: number, screen: { w: number; h: number; cover: number }, box: ShowBox): boolean {
  const seenW = screen.w - Math.max(0, Math.min(screen.cover, screen.w * 0.8));
  return (box.x1 - box.x0) * zoom > seenW || (box.y1 - box.y0) * zoom > screen.h;
}

/**
 * The view that shows `box` whole on a canvas `w` by `h` pixels, `cover`
 * of its right side under the column once it is there (`coverNow` of it
 * now, where it is still opening or shutting: the view following it the
 * rest of the way), `marginPx` round it - or null, where `view`, followed,
 * shows it already.
 */
export function viewToShow(view: View, screen: { w: number; h: number; cover: number; coverNow?: number }, box: ShowBox, marginPx = SHOWN_MARGIN): View | null {
  // (what the column's following has still to move the view, in screen pixels)
  const ahead = (screen.cover - (screen.coverNow ?? screen.cover)) / 2;
  const to = shownBeside({ ...view, x: view.x + ahead / view.zoom }, screen, box, marginPx);
  if (!to) return null;
  return { ...to, x: to.x - ahead / to.zoom };
}

function shownBeside(view: View, screen: { w: number; h: number; cover: number }, box: ShowBox, marginPx: number): View | null {
  const cover = Math.max(0, Math.min(screen.cover, screen.w * 0.8));
  const seenW = screen.w - cover;
  const z = view.zoom;
  const m = marginPx / z;
  // (what can be seen now: the canvas's left of the column)
  const x0 = view.x - screen.w / 2 / z;
  const x1 = view.x + screen.w / 2 / z - cover / z;
  const y0 = view.y - screen.h / 2 / z;
  const y1 = view.y + screen.h / 2 / z;
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  if (bw + 2 * m > x1 - x0 || bh + 2 * m > y1 - y0) {
    // (too big for the view at this zoom: out as little as takes it in, it in the middle of what can be seen)
    const zoom = Math.min(z, (seenW - 2 * marginPx) / Math.max(bw, 1e-6), (screen.h - 2 * marginPx) / Math.max(bh, 1e-6));
    if (!(zoom > 0)) return null;
    return { x: (box.x0 + box.x1) / 2 + cover / 2 / zoom, y: (box.y0 + box.y1) / 2, zoom };
  }
  // (moved along, as little as takes it in)
  const dx = box.x0 - m < x0 ? box.x0 - m - x0 : box.x1 + m > x1 ? box.x1 + m - x1 : 0;
  const dy = box.y0 - m < y0 ? box.y0 - m - y0 : box.y1 + m > y1 ? box.y1 + m - y1 : 0;
  if (dx === 0 && dy === 0) return null;
  return { x: view.x + dx, y: view.y + dy, zoom: z };
}

/**
 * What molecules made in 3D from a drawing are shown with, where they came out of view (docs/WORKSPACE.md, *Putting things
 * down*): the drawing they were made from - its parts' boxes - and what was made, `made`, as one box, so that the view never
 * takes in the one by leaving the other.
 */
export function shownWith(drawn: readonly ShowBox[], made: ShowBox | null): ShowBox {
  return [...drawn, ...(made ? [made] : [])].reduce((u, b) => ({ x0: Math.min(u.x0, b.x0), x1: Math.max(u.x1, b.x1), y0: Math.min(u.y0, b.y0), y1: Math.max(u.y1, b.y1) }));
}
