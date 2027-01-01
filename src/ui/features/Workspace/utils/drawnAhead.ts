/**
 * A drawing got ready to be drawn before it is put on the page: the page's drawing (components/DrawnLayout) lays `model` out as it will,
 * and finds the way there from how it is drawn now; its marks are read (components/DrawingMarks2D), and where each structure will lie, for
 * the view (components/cleanedInView) - each in steps, one after the other, for one who puts it on (store `relayoutAhead`). By the page's
 * document; none where the page is not drawn.
 */
import type { Model } from "../store/types";
import type { Steps } from "./inTurns";

export type DrawnAhead = (model: Model) => Steps<void>;

const drawing = new WeakMap<object, Set<DrawnAhead>>();

/** `ahead` one of what is got ready of a drawing of `doc`'s page, in the order they were told of, till what it gives is called. */
export function drawsAhead(doc: object, ahead: DrawnAhead): () => void {
  const all = drawing.get(doc) ?? drawing.set(doc, new Set()).get(doc)!;
  all.add(ahead);
  return () => void all.delete(ahead);
}

export function drawnAheadOf(doc: object): DrawnAhead | undefined {
  const all = drawing.get(doc);
  if (!all?.size) return undefined;
  return function* (model) {
    for (const ahead of [...all]) {
      yield* ahead(model);
      yield;
    }
  };
}
