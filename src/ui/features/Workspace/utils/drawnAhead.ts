/**
 * A drawing got ready to be drawn before it is put on the page: the page's drawing (components/DrawnLayout) lays `model` out as it will,
 * and finds the way there from how it is drawn now, in steps, for one who puts it on (store `relayoutAhead`). By the page's document; none
 * where the page is not drawn.
 */
import type { Model } from "../store/types";
import type { Steps } from "./inTurns";

export type DrawnAhead = (model: Model) => Steps<void>;

const drawing = new WeakMap<object, DrawnAhead>();

/** `ahead` the way a drawing of `doc`'s page is got ready, till what it gives is called. */
export function drawsAhead(doc: object, ahead: DrawnAhead): () => void {
  drawing.set(doc, ahead);
  return () => {
    if (drawing.get(doc) === ahead) drawing.delete(doc);
  };
}

export const drawnAheadOf = (doc: object): DrawnAhead | undefined => drawing.get(doc);
