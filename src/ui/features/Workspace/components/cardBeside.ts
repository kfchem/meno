/** From a button to the card it opens, and from the card to the edges it is kept in, in screen pixels. */
const GAP_PX = 6;
const EDGE_PX = 8;
/** How wide Export's card is, and how much height it is given: as high as it gets with a row of its choices open. */
export const EXPORT_CARD_W = 380;
export const EXPORT_CARD = { width: EXPORT_CARD_W, height: 420 };

/** A card beside the button that opens it, or what it asks about: its left and top in what holds both, and the most of its height that is in view. */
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

/**
 * Where a card `card` large stands that asks about something on the page, in the canvas's own pixels (`thing`, as far as it is drawn;
 * `within`, what of the canvas is in view): beside it, so that it covers none of it - at its right, its left, under it or over it, the first with
 * room. Where none has, at the side of the canvas with more room beside it. At a side its top is level with the thing's, as far as the
 * card is whole in view. Placed as it opens, and it stays there.
 */
export function cardBesideThing(thing: Thing, within: Size, card: Size): CardBeside {
  const beside = cardClearOf(thing, within, card);
  if (beside) return beside;
  const { at, level, right, left } = roomRound(thing, within, card);
  return at(right >= left ? within.width : EDGE_PX, level);
}

/** `cardBesideThing`'s place clear of the thing, or none where there is no room for the card beside it. Whole in view, however far out of it the thing lies. */
export function cardClearOf(thing: Thing, within: Size, card: Size): CardBeside | undefined {
  const { at, level, right, left, height } = roomRound(thing, within, card);
  if (right >= card.width) return at(thing.right + GAP_PX, level);
  if (left >= card.width) return at(thing.left - GAP_PX - card.width, level);
  const middle = (thing.left + thing.right - card.width) / 2;
  if (within.height - EDGE_PX - (thing.bottom + GAP_PX) >= height) return at(middle, Math.max(EDGE_PX, thing.bottom + GAP_PX));
  const over = Math.min(thing.top - GAP_PX, within.height - EDGE_PX) - height;
  return over >= EDGE_PX ? { ...at(middle, over), maxHeight: height } : undefined;
}

/** How far down Export's card stands with no place of its own. */
const MIDDLE_TOP_PX = 12;

/**
 * Export's card as it is styled: `beside`, or with no place of its own over the middle of what the column at the right, `cover` px wide,
 * leaves in view - and kept whole in the canvas, clear of the column where there is room for both, as the window is made smaller or the
 * column opens while it is open. In a canvas smaller than itself it fills that, and scrolls. Said in the canvas's own size (100%), so that
 * it holds at any.
 */
export function exportCardStyle(beside: CardBeside | undefined, cover: number): { width: string; left: string; top: string; maxHeight: string } {
  const { width, height } = EXPORT_CARD;
  const left = beside ? `${beside.left}px` : `(100% - ${cover + width}px) / 2`;
  const top = `max(${EDGE_PX}px, min(${beside?.top ?? MIDDLE_TOP_PX}px, 100% - ${height + EDGE_PX}px))`;
  const down = `100% - ${EDGE_PX}px - ${top}`;
  return {
    width: `min(${width}px, 100% - ${2 * EDGE_PX}px)`,
    left: `max(${EDGE_PX}px, min(${left}, 100% - ${cover + width + EDGE_PX}px))`,
    top,
    maxHeight: beside ? `min(${Math.max(height, beside.maxHeight)}px, ${down})` : `calc(${down})`,
  };
}

type Size = { width: number; height: number };
type Thing = { left: number; top: number; right: number; bottom: number };

/** The room a thing leaves at its two sides, the top level with it at which a card `card` large is whole in view, and a card put at a left and a top, kept in. */
function roomRound(thing: Thing, within: Size, card: Size) {
  const height = Math.min(card.height, within.height - 2 * EDGE_PX);
  const kept = (at: number, size: number, all: number) => Math.max(EDGE_PX, Math.min(at, all - EDGE_PX - size));
  const right = within.width - EDGE_PX - (thing.right + GAP_PX);
  const left = thing.left - GAP_PX - EDGE_PX;
  const level = kept(thing.top, height, within.height);
  const at = (x: number, y: number): CardBeside => ({ left: kept(x, card.width, within.width), top: y, maxHeight: within.height - y - EDGE_PX });
  return { at, level, right, left, height };
}
