/**
 * A conversation's frame as the page has it, whether or not its card is drawn (../parts/conversations): the card's lengths, where it lies in
 * the frame, and the least a frame is. What the card says is laid out in ./conversationCard.
 */
import { pagePx } from "./units";

/**
 * Its lengths, in page px: its width - 9 bonds of 48, a little over a third of a frame put down 24 bonds wide - and the room it keeps from
 * the frame's edge; its room inside; its reply words' size and line, and its quiet words'; the gap between blocks and after a list item; the
 * ground a question stands on, and the chips (Keep, Discard); the least the ask field at its foot takes (pageGl/field).
 */
export const CARD = {
  w: 432,
  pad: 12,
  side: 14,
  top: 12,
  bottom: 12,
  size: 13,
  line: 19,
  quietSize: 11,
  quietLine: 16,
  gap: 10,
  itemGap: 4,
  indent: 16,
  question: { share: 0.85, padX: 10, padY: 8, radius: 10 },
  chip: { h: 22, padX: 10, gap: 6, size: 11, radius: 11 },
  ask: 44,
  chipShadow: { blurPx: 2, offsetYPx: 1, alpha: 0.05 },
  radius: 12,
} as const;

/**
 * Where its card lies in a frame (world units, y up, as a frame has them): against its right edge, `CARD.pad` in from it, from the top
 * padding to the bottom - the frame's height less its padding - `CARD.w` wide, or the frame's width less its padding where that is less.
 * None where no room is left.
 */
export function cardRect(frame: { x0: number; y0: number; x1: number; y1: number }): { x0: number; y0: number; x1: number; y1: number } | null {
  const pad = pagePx(CARD.pad);
  const w = Math.min(pagePx(CARD.w), frame.x1 - frame.x0 - 2 * pad);
  const h = frame.y1 - frame.y0 - 2 * pad;
  if (!(w > 0) || !(h > 0)) return null;
  return { x0: frame.x1 - pad - w, y0: frame.y0 + pad, x1: frame.x1 - pad, y1: frame.y1 - pad };
}

/** The least a frame is, in page px, to hold its card at its full width, its history a line high, and its ask field. */
export const FRAME_LEAST = { w: CARD.w + 2 * CARD.pad, h: CARD.ask + CARD.line + CARD.top + CARD.bottom + 2 * CARD.pad } as const;

/**
 * A frame grown to hold its card (docs/CONVERSATIONS.md, *The frame is its
 * scope*): at least `FRAME_LEAST` each way, in world units - where it is less,
 * its top and right edges kept (the tab is along its top, the card lies against
 * its right edge) and the frame grown to the left and downward. The same frame
 * where it holds its card already.
 */
export function framedForCard<F extends { x0: number; y0: number; x1: number; y1: number }>(frame: F): F {
  const w = pagePx(FRAME_LEAST.w);
  const h = pagePx(FRAME_LEAST.h);
  const x0 = frame.x1 - frame.x0 < w ? frame.x1 - w : frame.x0;
  const y0 = frame.y1 - frame.y0 < h ? frame.y1 - h : frame.y0;
  return x0 === frame.x0 && y0 === frame.y0 ? frame : { ...frame, x0, y0 };
}
