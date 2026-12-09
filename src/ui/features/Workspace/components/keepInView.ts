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

/**
 * `keepInView`, but only while the selection the thing stands beside is
 * seen: how far it is drawn back to the view is faded by how much of the
 * selection's `box` is inside the view - wholly, from `band` of it seen
 * across both ways, to none at all, where the thing stands at its own place,
 * with the selection that has left. The fade is a straight line in how much
 * is seen, so the place is continuous as the last of the selection leaves
 * (and as the view moves, as the clamp is). With no `box`, always kept.
 */
export function keptBeside(at: { x: number; y: number }, box: SeenBox | null, view: SeenBox | null, margin: number, band: number): { x: number; y: number } {
  const kept = keepInView(at, view, margin);
  if (kept === at || !box || !view) return kept;
  const seenX = Math.min(box.x1, view.x1) - Math.max(box.x0, view.x0);
  const seenY = Math.min(box.y1, view.y1) - Math.max(box.y0, view.y0);
  const f = Math.min(1, Math.max(0, Math.min(seenX, seenY) / Math.max(band, 1e-9)));
  return { x: at.x + (kept.x - at.x) * f, y: at.y + (kept.y - at.y) * f };
}

/**
 * Where a button stands that must keep `gap` clear of a handle's middle:
 * where it is already, or - nearer than that - moved straight down (towards
 * the selection, never out of the view over the top or past a side) to just
 * `gap` from it. Eased in as the two come nearer, no jump. `share`, 0 to 1,
 * how much of the gap is asked (0: none, the place as it is).
 */
export function apartFrom(button: { x: number; y: number }, handle: { x: number; y: number }, gap: number, share = 1): { x: number; y: number } {
  const g = gap * share;
  const dx = button.x - handle.x;
  const dy = button.y - handle.y;
  if (Math.hypot(dx, dy) >= g) return button;
  return { x: button.x, y: handle.y - Math.sqrt(g * g - dx * dx) };
}

/**
 * Where a button that has been brought down into the view stands, no lower
 * than clear of the port's ring: `gap` from the port's middle (a button
 * across from it, nearer than that, may come down only so far that the two
 * are `gap` apart). `at` is the place it has been brought to, `natural` the
 * place it would take with no view to keep it in. Where the clear place lies
 * above the view's edge, the button stands there all the same - out of the
 * view, as it goes when the selection leaves it - and moves with the view
 * continuously. A button already clear of the port, or lower in its own
 * natural place than that, is as it is. Pure.
 */
export function clearOfPort(at: { x: number; y: number }, natural: { x: number; y: number }, port: { x: number; y: number } | null | undefined, gap: number): { x: number; y: number } {
  if (!port) return at;
  const dx = at.x - port.x;
  if (Math.abs(dx) >= gap) return at;
  const floor = port.y + Math.sqrt(gap * gap - dx * dx);
  const y = Math.max(at.y, Math.min(natural.y, floor));
  return y === at.y ? at : { x: at.x, y };
}
