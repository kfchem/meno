/** A ring's middle, its circle's radius, and the key it is turned on by. */
export type RingCentre = { x: number; y: number; r: number; key?: string };

/**
 * The ring whose circle the pointer at `at` (in the canvas's pixels) shows,
 * and a press there turns on or off: the nearest whose middle lies within
 * `reach` pixels of it on the screen (`onScreen`) - and none while an atom
 * or a bond is under the pointer (`onPart`). A press on one is that atom's
 * or bond's: zoomed out, a ring's atoms, and those next to it, lie within
 * `reach` of its middle.
 */
export function ringUnder(
  centres: readonly RingCentre[],
  at: { x: number; y: number },
  onScreen: (c: RingCentre) => { x: number; y: number },
  onPart: boolean,
  reach = 40,
): RingCentre | null {
  if (onPart) return null;
  let found: RingCentre | null = null;
  let least = Infinity;
  for (const c of centres) {
    const p = onScreen(c);
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (d < reach && d < least) {
      found = c;
      least = d;
    }
  }
  return found;
}

/**
 * The ring the pointer rests on once the drawing may have changed under it:
 * the ring found now at `at` (`ringUnder`), and whether it is another from
 * the one `was` rested on - one that is new to the pointer starts its wait
 * again, one it still rests on does not, and where none is under it any
 * more (taken away, moved off, or an atom now there) the mark has nothing
 * to stand on and goes.
 */
export function ringRested(
  was: RingCentre | null,
  centres: readonly RingCentre[],
  at: { x: number; y: number },
  onScreen: (c: RingCentre) => { x: number; y: number },
  onPart: boolean,
  reach = 40,
): { found: RingCentre | null; changed: boolean } {
  const found = ringUnder(centres, at, onScreen, onPart, reach);
  if (!found) return { found: null, changed: false };
  const changed = !was || Math.hypot(was.x - found.x, was.y - found.y) > 1e-6;
  return { found, changed };
}
