/** The sums of a row dragged in a list (presenting/StepList): where among the others it goes, and how fast the list moves on under it. Pure. */

/** How near the list's top or foot a drag moves the list on, and how fast at most (px, and px a frame). */
const EDGE_PX = 32;
const EDGE_STEP = 14;

/** The place a row held at `y` goes among the others, from 0: after each whose middle is above it. */
export const placeAmong = (others: readonly { top: number; bottom: number }[], y: number): number => others.filter((b) => (b.top + b.bottom) / 2 < y).length;

/** How far the list moves on in a frame, a row held at `y`: nothing away from its ends, the faster the nearer one - and past it, no faster. */
export function movesOn(list: { top: number; bottom: number }, y: number): number {
  const past = y < list.top + EDGE_PX ? (y - list.top - EDGE_PX) / EDGE_PX : y > list.bottom - EDGE_PX ? (y - list.bottom + EDGE_PX) / EDGE_PX : 0;
  return Math.max(-1, Math.min(1, past)) * EDGE_STEP;
}
