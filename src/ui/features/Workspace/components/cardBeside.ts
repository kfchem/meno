/** From a button to the card it opens, and from the card to the edges it is kept in, in screen pixels. */
const GAP_PX = 6;
const EDGE_PX = 8;
/** How wide Export's card is. */
export const EXPORT_CARD_W = 380;

/** A card beside the button that opens it: its left and top in what holds both, and the most of its height that is in view. */
export type CardBeside = { left: number; top: number; maxHeight: number };

/**
 * Where a card `width` wide stands that a button at `button` opens, in what
 * is `within`, both as the screen has them: under it, their right edges in
 * line, kept inside the edges.
 */
export function cardBeside(
  button: { right: number; bottom: number },
  within: { left: number; top: number; width: number; height: number },
  width: number,
): CardBeside {
  const left = Math.max(EDGE_PX, Math.min(button.right - within.left, within.width - EDGE_PX) - width);
  const top = Math.max(EDGE_PX, button.bottom - within.top + GAP_PX);
  return { left, top, maxHeight: within.height - top - EDGE_PX };
}
