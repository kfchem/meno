/**
 * The card a conversation's question to the person is shown on, by the
 * structure it is about (docs/CONVERSATIONS.md, *A question answered by a
 * pick*): white, the page's hairline round it, a soft shadow under it; its
 * question in a conversation card's words, and under it, quiet, what
 * answers it. Above the structure, its left at the structure's left. Drawn
 * with the page, it grows and shrinks with the page as the rest of it does.
 * Pure: components/AskCard2D draws what comes out.
 */
import { COLORS } from "../../../theme/colors";
import { CARD } from "./conversationFrame";
import type { Box } from "./shapes";
import { baselineIn, textWidth, wrapText, type PageText } from "./texts";
import { pagePx } from "./units";

/** What the card says answers it. */
export const PICK_AN_ATOM = "Pick an atom";

/**
 * Its lengths, in page px: the widest its question runs before it wraps; its room inside, either side, above and below; the gap
 * between the question and the quiet line; its corners; how far above the structure's atoms it stands - clear of their light (0.26 of
 * a bond, 12.5 px) by 6 px; and its shadow (Tailwind's shadow-sm).
 */
export const ASK_CARD = {
  most: 264,
  side: 12,
  top: 9,
  bottom: 9,
  gap: 2,
  radius: 10,
  apart: 18.5,
  shadow: { blurPx: 3, offsetYPx: 1, alpha: 0.1 },
} as const;

/** The card as the page draws it: its box, its words, and where it lies (the page's units, y up). */
export type AskCardDrawn = { shapes: Box[]; texts: PageText[]; rect: { x0: number; y0: number; x1: number; y1: number } };

/** The card asking `question` about the structure lying in `box` (the page's units, y up), as opaque as `opacity`. */
export function askCardDrawn(key: string, box: { x0: number; y1: number }, question: string, opacity = 1): AskCardDrawn {
  const P = pagePx;
  const lines = wrapText(question, CARD.size, ASK_CARD.most);
  const wide = Math.max(textWidth(PICK_AN_ATOM, CARD.quietSize), ...lines.map((l) => l.width));
  const w = wide + 2 * ASK_CARD.side;
  const h = ASK_CARD.top + lines.length * CARD.line + ASK_CARD.gap + CARD.quietLine + ASK_CARD.bottom;
  const rect = { x0: box.x0, y0: box.y1 + P(ASK_CARD.apart), x1: box.x0 + P(w), y1: box.y1 + P(ASK_CARD.apart + h) };
  const shapes: Box[] = [{ kind: "box", key: `${key}:card`, ...rect, radiusPx: ASK_CARD.radius, fill: COLORS.background, line: { widthPx: 1, color: COLORS.hairline }, shadow: ASK_CARD.shadow, opacity }];
  const x = rect.x0 + P(ASK_CARD.side);
  const texts: PageText[] = lines.map((l, k) => ({
    key: `${key}:q:${k}`,
    x,
    y: rect.y1 - P(ASK_CARD.top + k * CARD.line + baselineIn(CARD.line, CARD.size)),
    anchor: "start",
    text: l.text,
    sizePx: CARD.size,
    color: COLORS.ink,
    opacity,
  }));
  const quietTop = ASK_CARD.top + lines.length * CARD.line + ASK_CARD.gap;
  texts.push({ key: `${key}:pick`, x, y: rect.y1 - P(quietTop + baselineIn(CARD.quietLine, CARD.quietSize)), anchor: "start", text: PICK_AN_ATOM, sizePx: CARD.quietSize, color: COLORS.quiet, opacity });
  return { shapes, texts, rect };
}
