/**
 * Where an electron-pushing arrow's handle - its middle's or an end's - and
 * an atom share the page (components/PushArrows2D): the handle's grab and
 * the atom's disc overlap where the handle lies near an atom, and the place
 * is split along the line of equal distance from their two centres - nearer
 * the handle's centre, the handle takes the pointer; nearer the atom's, the
 * atom does. On the line itself, the handle (it is drawn over the atom, and
 * is the smaller of the two). An end beside the atom it is on, its arrow
 * neither lit nor selected - its handles not seen - leaves that atom the whole
 * of its disc, and every bond it lies over, its own or another, what is nearer
 * that bond's line than the handle's centre.
 */

type P = { x: number; y: number };

/**
 * Whether the handle at `handle` takes the pointer at `p`: no atom whose
 * centre lies within `reach` of `p` (its disc, as it is picked) is nearer
 * `p` than the handle's centre - and none of `givenWay` (the atom an end is
 * on, while its arrow's handles are not seen) lies within `reach` of `p` at all.
 * Nor is `p` on one of `bonds` (those of the drawing, likewise: from an atom
 * to an atom, taken hold of within `half` of their lines), nearer it than the
 * handle's centre.
 */
export function handleTakes(p: P, handle: P, atoms: readonly P[], reach: number, givenWay: readonly P[] = [], bonds: readonly (readonly [P, P])[] = [], half = 0): boolean {
  for (const a of givenWay) if (Math.hypot(p.x - a.x, p.y - a.y) <= reach) return false;
  const toHandle = Math.hypot(p.x - handle.x, p.y - handle.y);
  for (const [a, b] of bonds) {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(dx * dx + dy * dy, 1e-12)));
    const off = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    if (off <= half && off < toHandle) return false;
  }
  for (const a of atoms) {
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d <= reach && d < toHandle) return false;
  }
  return true;
}
