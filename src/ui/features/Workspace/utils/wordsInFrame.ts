import { conversationRooms, holds } from "./conversationRooms";
import type { Box } from "./extent";

type Pt = { x: number; y: number };

/**
 * Where words `half` as wide and as high as they are go that are written at `at`: just there, their middle on it - or, with `at` in a
 * conversation's frame, moved the least that keeps them inside it, `gap` from its sides, so that they grow away from a side they come to
 * (docs/CONVERSATIONS.md, *The frame is its scope*). Words wider or higher than a frame lie about `at` that way, as on the page.
 */
export function wordsInFrame(st: Parameters<typeof conversationRooms>[0], at: Pt, half: { w: number; h: number }, gap: number): Pt {
  return conversationRooms(st)
    .filter((f) => holds(f, at))
    .reduce((p, f) => {
      const to = { x: within(p.x, half.w + gap, f.x0, f.x1), y: within(p.y, half.h + gap, f.y0, f.y1) };
      return to.x === p.x && to.y === p.y ? p : to;
    }, at);
}

const within = (v: number, half: number, from: number, to: number): number => (2 * half > to - from ? v : Math.min(Math.max(v, from + half), to - half));

/** Whether a box lies whole in each conversation's frame that holds its middle. */
export const wholeInFrame = (st: Parameters<typeof conversationRooms>[0], b: Box): boolean =>
  conversationRooms(st).every((f) => !holds(f, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }) || (b.x0 >= f.x0 && b.x1 <= f.x1 && b.y0 >= f.y0 && b.y1 <= f.y1));
