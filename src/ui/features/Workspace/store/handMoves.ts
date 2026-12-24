/**
 * Moves by hand - a drag's frames, a turn's, one drag after another - read as one for as long as nothing else is done to the drawing: a group
 * a label holds says what it said where the first of them began (../chem/heldGroup `heldMoved`). Read each from the one before, a group would
 * say what it was left saying on the way - at a place where nothing is said, nothing - and not come back with what is brought back.
 */
import type { DocumentStore } from "../../../../lib/doc";
import type { EditMeta } from "../../../../lib/doc/document";
import type { WorkspaceDocument } from "../document";
import type { Model } from "./types";

/** The drawing the moves by hand began from that made a drawing: by that drawing, so that one an undo or a redo comes to has its own. */
const beganFrom = new WeakMap<Model, Model>();

/** An edit of `doc` that moves atoms by hand, `move` given the drawing such moves began from: the present one, where it was made by anything else. */
export function moveByHand(doc: DocumentStore<WorkspaceDocument>, label: string, move: (d: WorkspaceDocument, began: Model) => WorkspaceDocument, meta: EditMeta): void {
  const was = doc.getState().model;
  const began = beganFrom.get(was) ?? was;
  doc.edit(label, (d) => move(d, began), meta);
  const is = doc.getState().model;
  if (is !== was) beganFrom.set(is, began);
}

/** An edit that ends a move - marks and label sides let go, no atom moved: the moves by hand after it are read with those before it still. */
export function moveEnded(doc: DocumentStore<WorkspaceDocument>, label: string, settled: (d: WorkspaceDocument) => WorkspaceDocument, meta: EditMeta): void {
  const began = beganFrom.get(doc.getState().model);
  doc.edit(label, settled, meta);
  if (began) beganFrom.set(doc.getState().model, began);
}
