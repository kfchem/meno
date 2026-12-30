/**
 * Which parts (./registry) a document needs to be shown: those that draw something it holds. A page that is not Meno's is shown once all of
 * them are there, so that nothing of what it was given comes into view later than the rest.
 */
import type { WorkspaceDocument } from "../document";
import { PARTS, type PartsGiven } from "../pageParts";
import { notFetched } from "./asked";
import { need, toCome, type PartName } from "./registry";

/** Whether a document holds what a part draws. */
const HOLDS: { readonly [N in PartName]: (doc: WorkspaceDocument) => boolean } = {
  // (a run under way, looked at till it ends; what a run gave is the document's, and drawn without it)
  calculations: (doc) => !!doc.steps?.some((s) => s.running),
  // (asked for by a gesture alone: what is laid out, and what is made in 3D, is drawn by the page)
  cleaning: () => false,
  // (a text's sheet, and the column where it opens on one, or on a PDF: a set's table, or the slides' steps, by a gesture alone)
  column: (doc) => !!doc.texts?.length || !!doc.textsLost?.length || !!doc.pdfs?.some((p) => p.reading),
  conversations: (doc) => !!doc.conversations?.length,
  // (asked for by a gesture alone: a file, or what is on the clipboard)
  exporting: () => false,
  // (its styles, and all drawn in them, are the page's: the panels that change them are opened by a gesture)
  looks: () => false,
  // (asked for by a gesture alone: what was read is a structure like any other)
  pictureReading: () => false,
  // (asked for by a gesture alone: what a plugin not here does is offered where it is asked for)
  plugins: () => false,
  // (a slide's frame or a print frame's, wherever it lies: a talk is given from slides alone)
  presenting: (doc) => !!doc.slides?.length,
  // (what a render made is a picture; one under way is the page's, and in no document)
  renders: () => false,
  // (a set's frame, a step's card and the wires, wherever they lie)
  workflow: (doc) => !!doc.sets?.length || !!doc.steps?.length,
};

/** The parts a document needs of those `given`, the page's own (../pageParts). What it holds of any other is kept, and not drawn. */
export const needsOf = (doc: WorkspaceDocument, given: PartsGiven): PartName[] =>
  (Object.keys(HOLDS) as PartName[]).filter((name) => HOLDS[name](doc) && (!(name in PARTS) || given.has(name as keyof typeof PARTS)));

/** A part a document needs, that could not be fetched: the document is not shown. */
export class PartLost extends Error {
  readonly code = "part";
}

/** What is said of a page not shown for a part that could not be fetched. */
export const NOT_SHOWN = "A part of Meno could not be loaded, so the structure is not shown.";

/** What is read in for a page to hold it, waiting for the part that draws it: not at all where that is there. Thrown, `said`, where it could not be fetched. */
export async function whereToCome(name: PartName, said = notFetched(name)): Promise<void> {
  if (!toCome(name)) return;
  await need(name).catch((why: unknown) => {
    console.warn(why);
    throw new PartLost(said);
  });
}

/** Settled once every part `doc` needs is there; at once where it needs none. */
export async function allThere(doc: WorkspaceDocument, given: PartsGiven): Promise<void> {
  await Promise.all(needsOf(doc, given).map((name) => need(name))).catch((why: unknown) => {
    console.warn(why);
    throw new PartLost(NOT_SHOWN);
  });
}
