/** What a drag or a turn of atoms has left behind in the drawing, settled as it ends: one rule for a drawing alone and one turned together with molecules in 3D. */
import type { DocumentStore } from "../../../../lib/doc";
import { crossingsApart } from "../chem/crossings";
import type { WorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { centresMovedShown } from "../projections/shownByPlace";
import { labelSidesKept } from "../utils/labelSide";
import { styleOf } from "../../../../lib/chem/style";
import type { Model } from "./types";

/** The drawing as the move under way found it, by the move's gesture: what a group led off said before it (`settledAfter`). */
const movedFrom = new WeakMap<DocumentStore<WorkspaceDocument>, { gesture: string; model: Model }>();

/** A frame of `gesture` begun: the drawing as the gesture's first frame finds it is kept until it ends. */
export function moveFrame(doc: DocumentStore<WorkspaceDocument>, gesture: string): void {
  if (movedFrom.get(doc)?.gesture !== gesture) movedFrom.set(doc, { gesture, model: doc.getState().model });
}

/** The move under way taken back: nothing is kept of where it began. */
export const moveDropped = (doc: DocumentStore<WorkspaceDocument>) => void movedFrom.delete(doc);

/**
 * `gesture` ended, the atoms `moved` moved by it: the drawing as it is then settled, the same model where nothing of it is. A mark between
 * two bonds left apart, one with an atom moved, is taken away (chem/crossings `crossingsApart`); a label's side set by hand that is on a
 * bond now is let go (utils/labelSide `labelSidesKept`); and a group of a cage led to a place that says something, or away to where nothing
 * is said, is shown so (projections/shownByPlace `centresMovedShown`).
 */
export function settledAfter(doc: DocumentStore<WorkspaceDocument>, gesture: string, moved: ReadonlySet<number>): (m: Model) => Model {
  const began = movedFrom.get(doc);
  const from = began?.gesture === gesture ? began.model : doc.getState().model;
  movedFrom.delete(doc);
  const opts = editorLayoutOptions(styleOf(doc.getState().style));
  return (m) => centresMovedShown(labelSidesKept(crossingsApart(m, moved), opts), moved, from);
}
