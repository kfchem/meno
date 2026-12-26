import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Box } from "./extent";

type Pt = { x: number; y: number };

/** Whether the point `p` lies in the box `b`, off its edges. */
export const holds = (b: Box, p: Pt): boolean => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;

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
    .filter((c) => !c.wholePage && !(by && holds(c, by)))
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

/**
 * The point nearest `at` where a thing whose box is `foot` about it lies
 * whole in `area`, off each of `kept` and `gap` clear of each of `there`:
 * moved no further than that takes. Of points as near, the one to the
 * right, then the one below (the y axis up). Null, where there is none.
 */
export function nearestWithin(area: Box, kept: readonly Box[], there: readonly Box[], gap: number, foot: Box, at: Pt): Pt | null {
  const [x0, x1, y0, y1] = [area.x0 - foot.x0, area.x1 - foot.x1, area.y0 - foot.y0, area.y1 - foot.y1];
  if (x0 > x1 || y0 > y1) return null;
  // (where the point itself may not be: a box for each thing in the way)
  const round = (by: number) => (b: Box): Box => ({ x0: b.x0 - by - foot.x1, x1: b.x1 + by - foot.x0, y0: b.y0 - by - foot.y1, y1: b.y1 + by - foot.y0 });
  const barred = [...kept.map(round(0)), ...there.map(round(gap))].filter((b) => b.x0 < x1 && b.x1 > x0 && b.y0 < y1 && b.y1 > y0);
  const [rising, falling] = [[...barred].sort((a, b) => a.y0 - b.y0), [...barred].sort((a, b) => b.y1 - a.y1)];
  const inX = (x: number) => Math.min(Math.max(x, x0), x1);
  const fromY = Math.min(Math.max(at.y, y0), y1);
  let best: { p: Pt; far: number } | null = null;
  const take = (p: Pt) => {
    const far = Math.hypot(p.x - at.x, p.y - at.y);
    const off = best ? far - best.far : -1;
    if (!best || off < -1e-9 || (off < 1e-9 && (p.x > best.p.x + 1e-9 || (p.x > best.p.x - 1e-9 && p.y < best.p.y)))) best = { p, far };
  };
  // (the nearest lies level with `at`, or by a side of one of them: at each such x, the first clear point up and the first down)
  for (const x of new Set([at.x, ...barred.flatMap((b) => [b.x0, b.x1])].map(inX))) {
    const over = (b: Box, y: number) => holds(b, { x, y });
    const up = rising.reduce((y, b) => (over(b, y) ? b.y1 : y), fromY);
    const down = falling.reduce((y, b) => (over(b, y) ? b.y0 : y), fromY);
    if (up <= y1) take({ x, y: up });
    if (down >= y0) take({ x, y: down });
  }
  return (best as { p: Pt } | null)?.p ?? null;
}
