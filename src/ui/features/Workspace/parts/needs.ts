/**
 * Which parts (./registry) a document needs to be shown: those that draw something it holds. A page that is not Meno's is shown once all of
 * them are there, so that nothing of what it was given comes into view later than the rest.
 */
import type { WorkspaceDocument } from "../document";
import { PARTS, type PartsGiven } from "../pageParts";
import { need, type PartName } from "./registry";

/** Whether a document holds what a part draws. */
const HOLDS: { readonly [N in PartName]: (doc: WorkspaceDocument) => boolean } = {
  conversations: (doc) => !!doc.conversations?.length,
  // (its styles, and all drawn in them, are the page's: the panels that change them are opened by a gesture)
  looks: () => false,
  // (asked for by a gesture alone: what was read is a structure like any other)
  pictureReading: () => false,
  // (what a render made is a picture; one under way is the page's, and in no document)
  renders: () => false,
};

/** The parts a document needs of those `given`, the page's own (../pageParts). What it holds of any other is kept, and not drawn. */
export const needsOf = (doc: WorkspaceDocument, given: PartsGiven): PartName[] =>
  (Object.keys(HOLDS) as PartName[]).filter((name) => HOLDS[name](doc) && (!(name in PARTS) || given.has(name as keyof typeof PARTS)));

/** A part a document needs, that could not be fetched: the document is not shown. */
export class PartLost extends Error {
  readonly code = "part";
}

/** Settled once every part `doc` needs is there; at once where it needs none. */
export async function allThere(doc: WorkspaceDocument, given: PartsGiven): Promise<void> {
  await Promise.all(needsOf(doc, given).map((name) => need(name))).catch((why: unknown) => {
    console.warn(why);
    throw new PartLost("A part of Meno could not be loaded, so the structure is not shown.");
  });
}
