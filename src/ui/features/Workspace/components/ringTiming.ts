/**
 * How the highlight's ring comes in and goes out, shared by the ring behind
 * the atom under the pointer (AtomsHoverRings2D) and the rings on the ends of
 * a drag's thin lines (MovePreview2D), so the two move as one.
 */

/** How long a ring takes to come in, and to go, in seconds. */
export const RING_IN = 0.12;
export const RING_OUT = 0.12;
/** How far the ring overshoots as it comes in, bouncing to its size. */
const BACK = 1.25;
/** A ring's size as it comes in: past its size and back (0 out, 1 in). */
export const easeOutBack = (u: number) => {
  const c3 = BACK + 1;
  const x = u - 1;
  return 1 + c3 * x * x * x + BACK * x * x;
};
/** A ring's strength as it comes in (0 out, 1 in). */
export const easeOutCubic = (u: number) => 1 - Math.pow(1 - u, 3);

/** How far in a ring is after `dt` seconds more, going in or out: 0 to 1. */
export function ringStep(u: number, inward: boolean, dt: number): number {
  return Math.min(1, Math.max(0, u + (inward ? dt / RING_IN : -dt / RING_OUT)));
}
