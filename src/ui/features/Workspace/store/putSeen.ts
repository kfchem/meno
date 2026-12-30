import { amendedState } from "../../../../lib/doc/document";
import type { EditorState } from "./types";

/**
 * The last thing put on the page that the view was asked to show, by the
 * step it was put down with: the document before that step and after it, and
 * the request - to show it (`showRequest`) or, on an empty page, to fit it
 * (`fitNonce`). With it the canvas takes the view back as the step is undone
 * (components/viewBack). Keyed by the document store.
 */
type Put = { before: object; after: object; show: EditorState["showRequest"]; fit: number };

const puts = new WeakMap<object, Put>();

/** Something put down, the document having gone from `before` to what it is now with it, and the view asked for since (`now`). */
export function notePut(doc: { getState: () => object }, before: object, now: EditorState): void {
  puts.set(doc, { before, after: doc.getState(), show: now.showRequest, fit: now.fitNonce });
}

export const lastPut = (doc: object): Put | undefined => puts.get(doc);

/** Which way across the step of `put` the document went from `was` to `now`: undone, made again, or neither. */
export function acrossPut(put: Pick<Put, "before" | "after">, was: object, now: object): "undone" | "again" | null {
  const [before, after] = [amendedState(put.before), amendedState(put.after)];
  return was === after && now === before ? "undone" : was === before && now === after ? "again" : null;
}
