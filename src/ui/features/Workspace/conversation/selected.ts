import { cardRect } from "../pageGl/conversationFrame";
import { part } from "../parts/registry";
import { molecules3dIn } from "../utils/selection";
import type { Conversation } from "./types";

type Pt = { x: number; y: number };
type Framed = Pick<Conversation, "id" | "x0" | "y0" | "x1" | "y1" | "wholePage">;

/**
 * A conversation is selected by its card (docs/CONVERSATIONS.md, *Selected
 * and moved with the rest*), as a step is by its card: a click on the card,
 * a box or a lasso round the card's middle, Select All. Selected, it moves
 * with the rest of the selection - its frame with its card, as its tab drags
 * them, what lies inside left where it is - and Delete takes it away with
 * the rest. One of the whole page has no card, and is never selected.
 */

/** The middle of a conversation's card, where a box or a lasso takes it: none for one of the whole page, or a frame that holds no card. */
export function cardMiddle(c: Framed): Pt | null {
  const r = c.wholePage ? null : cardRect(c);
  return r ? { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 } : null;
}

/** Whether a conversation can be selected: it has a card on the page. */
export const selectable = (c: Framed): boolean => cardMiddle(c) != null;

/** Of `conversations`, those a gesture that takes all it comes over may take: the ones there to be seen. With what draws them not there (../parts/registry) that is none: they are kept, and never selected, moved or deleted unseen. */
export const inSight = <C extends Framed>(conversations: readonly C[]): C[] => (part("conversations") ? conversations.filter(selectable) : []);

/** The conversations whose card's middle a box (two corners) or a lasso (its points) takes, as a step is taken by its card's. */
export function conversationsIn(conversations: readonly Framed[], kind: "box" | "lasso", points: readonly Pt[]): number[] {
  return molecules3dIn(
    inSight(conversations).flatMap((c) => {
      const at = cardMiddle(c);
      return at ? [{ id: c.id, at }] : [];
    }),
    kind,
    points,
  );
}
