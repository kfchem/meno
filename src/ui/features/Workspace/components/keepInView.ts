/**
 * Keeping a thing that stands beside the selection - the turn handle, the 3D
 * button - inside what is seen of the page. Where the place it would take
 * lies outside the view (over the top edge, under the window's tab bar, or
 * past the column on the right), it stands at the nearest place inside,
 * `margin` in from the edge: still by the selection, and as the view moves
 * it moves with it, continuously - a clamp has no jump. Where it lies inside
 * already, the place is returned as it is. The view is never moved to make
 * room. Pure.
 */
export type SeenBox = { x0: number; x1: number; y0: number; y1: number };

function within(v: number, lo: number, hi: number): number {
  // (a view too small for the margins on both sides: the middle of it)
  if (lo > hi) return (lo + hi) / 2;
  return Math.min(Math.max(v, lo), hi);
}

export function keepInView(at: { x: number; y: number }, view: SeenBox | null, margin: number): { x: number; y: number } {
  if (!view) return at;
  const x = within(at.x, view.x0 + margin, view.x1 - margin);
  const y = within(at.y, view.y0 + margin, view.y1 - margin);
  return x === at.x && y === at.y ? at : { x, y };
}

/**
 * What the camera sees of the page, in page units: its canvas's size over
 * its zoom about where it looks, less the column over the canvas's right
 * side (`cover`, in screen pixels). Null where there is no size yet.
 */
export function seenBox(camera: { zoom: number; position: { x: number; y: number } }, width: number, height: number, cover: number): SeenBox | null {
  if (!camera.zoom || !width || !height) return null;
  const w = width / 2 / camera.zoom;
  const h = height / 2 / camera.zoom;
  return { x0: camera.position.x - w, x1: camera.position.x + w - cover / camera.zoom, y0: camera.position.y - h, y1: camera.position.y + h };
}
