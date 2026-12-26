/**
 * Where an electron-pushing arrow's handle - its middle's or an end's - and
 * an atom share the page (components/PushArrows2D): the handle's grab and
 * the atom's disc overlap where the handle lies near an atom, and the place
 * is split along the line of equal distance from their two centres - nearer
 * the handle's centre, the handle takes the pointer; nearer the atom's, the
 * atom does. On the line itself, the handle (it is drawn over the atom, and
 * is the smaller of the two). An end beside the atom it is on, its arrow not
 * lit, leaves that atom the whole of its disc; one on a bond, likewise, leaves
 * that bond what is nearer its line than the handle's centre.
 */

type P = { x: number; y: number };

/**
 * Whether the handle at `handle` takes the pointer at `p`: no atom whose
 * centre lies within `reach` of `p` (its disc, as it is picked) is nearer
 * `p` than the handle's centre - and none of `givenWay` (the atom an end is
 * on, while its arrow is not lit) lies within `reach` of `p` at all. Nor is
 * `p` on the bond `onBond` (the one an end is on, likewise: from an atom to
 * an atom, taken hold of within `half` of its line), nearer it than the
 * handle's centre.
 */
export function handleTakes(p: P, handle: P, atoms: readonly P[], reach: number, givenWay: readonly P[] = [], onBond?: { ends: readonly [P, P]; half: number }): boolean {
  for (const a of givenWay) if (Math.hypot(p.x - a.x, p.y - a.y) <= reach) return false;
  const toHandle = Math.hypot(p.x - handle.x, p.y - handle.y);
  if (onBond) {
    const [a, b] = onBond.ends;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(dx * dx + dy * dy, 1e-12)));
    const off = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    if (off <= onBond.half && off < toHandle) return false;
  }
  for (const a of atoms) {
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d <= reach && d < toHandle) return false;
  }
  return true;
}
