import { isBlankDocument } from "../document";
import { documentOf, type EditorStore } from "../store";

/**
 * One opening of a file, or of several, onto a page: what puts them down is put down through it, each put as it comes. On a page with
 * nothing on it and nothing done to it, that has no file of its own, what it holds then is only what was opened: nothing unsaved (lib/doc/document
 * `markOpened`; docs/FILE-IO.md, *Closing a tab with unsaved changes*). Not once anything else was done between two of its puts, nor on
 * any other page: there each put is a change, as anything put down is.
 */
export type Opening = { put: <R>(put: () => R) => R };

/** What is put down as anything is: a paste's files, a document's page. */
export const NO_OPENING: Opening = { put: (put) => put() };

/** An opening begun on the page of `store` as it now is. */
export function openingOn(store: Pick<EditorStore, "getState">): Opening {
  const doc = documentOf(store as EditorStore);
  if (!doc || doc.history().dirty || store.getState().savedPath || !isBlankDocument(doc.getState())) return NO_OPENING;
  return {
    put: (put) => {
      // (what has only been learnt of it meanwhile leaves it so: `history().dirty`, not the state it was at)
      // (and saved between two puts, the page has a file, which the next is not in)
      const only = !doc.history().dirty && !store.getState().savedPath;
      const made = put();
      if (only && doc.history().dirty) doc.markOpened();
      return made;
    },
  };
}
