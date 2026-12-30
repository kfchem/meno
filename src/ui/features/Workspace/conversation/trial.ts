import type { DocumentStore } from "../../../../lib/doc/document";
import type { WorkspaceDocument } from "../document";
import type { Trial } from "./turn";

/** The trial of each document, handed in where its store's conversations are made (store/slices/conversationsSlice): the one a turn uses. */
const trials = new WeakMap<DocumentStore<WorkspaceDocument>, () => Trial>();

/** The trial a document's turns use, handed over where the slice is made: a session's changes are tried on the very same (./outside). */
export function setTrial(doc: DocumentStore<WorkspaceDocument>, tryOn: () => Trial): void {
  trials.set(doc, tryOn);
}

export const trialOf = (doc: DocumentStore<WorkspaceDocument>): (() => Trial) | undefined => trials.get(doc);
