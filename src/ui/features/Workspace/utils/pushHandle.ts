/**
 * Where an electron-pushing arrow's middle handle and an atom share the
 * page (components/PushArrows2D): the handle's grab and the atom's disc
 * overlap where an arrow's middle lies near an atom, and the place is split
 * along the line of equal distance from their two centres - nearer the
 * handle's centre, the handle takes the pointer; nearer the atom's, the atom
 * does. On the line itself, the handle (it is drawn over the atom, and is
 * the smaller of the two).
 */

type P = { x: number; y: number };

/**
 * Whether the handle at `handle` takes the pointer at `p`: no atom whose
 * centre lies within `reach` of `p` (its disc, as it is picked) is nearer
 * `p` than the handle's centre.
 */
export function handleTakes(p: P, handle: P, atoms: readonly P[], reach: number): boolean {
  const toHandle = Math.hypot(p.x - handle.x, p.y - handle.y);
  for (const a of atoms) {
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d <= reach && d < toHandle) return false;
  }
  return true;
}
