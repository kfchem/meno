import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Box } from "./extent";

type Pt = { x: number; y: number };

/**
 * The conversations' frames on the page, as boxes. What lies inside one is
 * what it may send, so nothing goes into one by itself: whatever comes onto
 * the page keeps clear of each, whole (docs/CONVERSATIONS.md, *The frame is
 * its scope*). `by`: a point the person themselves put the thing at - a
 * drop, a paste with the pointer there - or where the thing it is made of
 * lies: a frame round that is not in its way.
 */
export function conversationRooms(st: { conversations?: readonly { x0: number; y0: number; x1: number; y1: number; wholePage?: boolean }[] }, by?: Pt): Box[] {
  return (st.conversations ?? [])
    .filter((c) => !c.wholePage && !(by && by.x > c.x0 && by.x < c.x1 && by.y > c.y0 && by.y < c.y1))
    .map(({ x0, y0, x1, y1 }) => ({ x0, y0, x1, y1 }));
}

type Circle = { x: number; y: number; r: number };

/**
 * The catalytic cycles on the page, a box round each one's circle: what
 * comes onto the page by itself lies neither on a circle nor in it. `by`: a
 * point the person themselves put the thing at, or where the thing it is
 * made of lies: a cycle round that is not in its way.
 */
export function cycleRooms(st: { cycles?: readonly Circle[] }, by?: Pt): Box[] {
  return (st.cycles ?? []).filter((c) => !(by && Math.hypot(by.x - c.x, by.y - c.y) <= c.r)).map((c) => ({ x0: c.x - c.r, y0: c.y - c.r, x1: c.x + c.r, y1: c.y + c.r }));
}

/** Whether a thing whose box is `foot` about `at` would touch any of `rooms`. */
export const touching = (rooms: readonly Box[], foot: Box, at: Pt): boolean => rooms.some((b) => b.x0 < at.x + foot.x1 && at.x + foot.x0 < b.x1 && b.y0 < at.y + foot.y1 && at.y + foot.y0 < b.y1);

/**
 * `at` itself where a thing whose box is `foot` about it touches none of the
 * conversations' frames `rooms`; else the nearest point a bond's length
 * clear of them all, however large they are.
 */
export function outOfRooms(rooms: readonly Box[], foot: Box, at: Pt): Pt {
  if (!touching(rooms, foot, at)) return at;
  const gap = NOMINAL_BOND_LENGTH;
  const xs = [at.x, ...rooms.flatMap((r) => [r.x1 + gap - foot.x0, r.x0 - gap - foot.x1])];
  const ys = [at.y, ...rooms.flatMap((r) => [r.y0 - gap - foot.y1, r.y1 + gap - foot.y0])];
  const far = (p: Pt) => Math.hypot(p.x - at.x, p.y - at.y);
  // (past the side of them all is always clear)
  return xs.flatMap((x) => ys.map((y) => ({ x, y }))).filter((p) => !touching(rooms, foot, p)).reduce((best, p) => (far(p) < far(best) - 1e-9 ? p : best), { x: Math.max(...xs), y: at.y });
}
