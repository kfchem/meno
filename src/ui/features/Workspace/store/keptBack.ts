/** What a group under a label keeps from being drawn (document `heldAsMoved`), and why that is said as the hand lets go. */
import type { DocumentStore } from "../../../../lib/doc";
import { sayOfWorkspace } from "../../../notices";
import { heldFrom } from "../chem/heldGroup";
import * as ops from "../document";
import type { WorkspaceDocument } from "../document";
import type { Model } from "./types";

/** Why part of a structure was not turned over from the menu, or not moved or turned where the hand let it go (`how`), the groups under the labels `heldBy` in the way. */
export const notMade = (heldBy: readonly string[], how: "turned over" | "moved there" | "turned so far") => {
  const labels = [...new Set(heldBy)];
  const [named, them] = labels.length > 1 ? [`${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`, "them"] : [labels[0], "it"];
  return { id: "held-by-a-group", title: `Not ${how}`, text: `With only this part ${how}, a double bond or a centre at ${named} would no longer be what it is. Expand abbreviation on ${named} draws ${them} out; the part can then be ${how}.` };
};

/** The last frame of a gesture that a group under a label kept from being drawn, by the gesture: the drawing stays as the frame before it left it. None once a later frame is drawn. */
const keptBack = new WeakMap<DocumentStore<WorkspaceDocument>, { gesture: string; from: Model; to: Model }>();

/** A frame of `gesture` that left `d` as it was, though `moves` ask atoms of it to go elsewhere: kept back. */
export function keepBack(doc: DocumentStore<WorkspaceDocument>, gesture: string, d: WorkspaceDocument, moves: readonly { id: number; x: number; y: number }[]): boolean {
  const asked = ops.placeAtoms(d, [...moves]);
  if (asked === d) return false;
  keptBack.set(doc, { gesture, from: d.model, to: asked.model });
  return true;
}

/** A frame begun: what the one before it kept back is no longer how the gesture stands. */
export const nextFrame = (doc: DocumentStore<WorkspaceDocument>) => void keptBack.delete(doc);

/** `gesture` let go: where its last frame was kept back, the drawing is not there, and why is said, once - not where it is no hand's (`byHand`): a conversation says it in its answer. */
export function sayKeptBack(doc: DocumentStore<WorkspaceDocument>, gesture: string, byHand = true): void {
  const kept = keptBack.get(doc);
  keptBack.delete(doc);
  if (byHand && kept?.gesture === gesture) sayOfWorkspace(notMade(heldFrom(kept.from, kept.to), gesture.startsWith("turn") ? "turned so far" : "moved there"), undefined, doc);
}
