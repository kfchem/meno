/**
 * Notices that speak of what is on a page, and go once it is no longer so: one that stays till then (presenting/notInSaid), and one shown
 * for its while that would tell what is mended already (`sayWords`).
 */
import type { DocumentStore } from "../../../../lib/doc/document";
import { sayOfWorkspace, useNotices } from "../../../notices";
import { pageOf, type Page } from "../../../page";
import { keptAsWords, shortLabel, wordsHead, type Short, type Words } from "../chem/keptAsWords";
import type { WorkspaceDocument } from "../document";

/** Those looked after, a page's by their id: how each is no longer. */
const looked = new WeakMap<Page, Map<string, () => void>>();
const lookedAfterOn = (page: Page): Map<string, () => void> => {
  let of = looked.get(page);
  if (!of) looked.set(page, (of = new Map()));
  return of;
};

/** Lets the notice `id` of the page `on` stands on be as it is, not looked after any more: another takes its place. */
export const letBe = (id: string, on: object | undefined): void => lookedAfterOn(pageOf(on)).get(id)?.();

/** Looks after the notice `id` of the page `on` stands on, taken away once what it says is no longer so (`there`): asked as what `changes` tells of changes. */
export function goneWhenMended(id: string, on: object | undefined, changes: (heard: () => void) => () => void, there: () => boolean): void {
  const page = pageOf(on);
  const lookedAfter = lookedAfterOn(page);
  letBe(id, page);
  const done = changes(() => {
    // (put away, or the page closed: nothing to look after)
    const { notices, dismiss } = useNotices.on(page).getState();
    const shown = notices.some((n) => n.id === id);
    if (shown && there()) return;
    letBe(id, page);
    if (shown) dismiss(id);
  });
  lookedAfter.set(id, () => {
    done();
    lookedAfter.delete(id);
  });
}

const WORDS = "label-read-as-nothing";

/** Says of the label of atom `atom` that it is words there, or lacks a bond (`as`: chem/keptAsWords): `text`, until its atom is gone, or the label is another, or is read otherwise there. */
export function sayWords(doc: Pick<DocumentStore<WorkspaceDocument>, "getState" | "subscribe">, atom: number, as: Words | Short, text: string): void {
  const { front } = useNotices.on(doc).getState();
  sayOfWorkspace({ id: WORDS, title: wordsHead(as), text }, front, doc);
  const label = () => doc.getState().model.atoms.find((a) => a.id === atom)?.el;
  const [typed, said] = [label(), JSON.stringify(as)];
  let model = doc.getState().model;
  let same = true;
  goneWhenMended(front ? `${WORDS} ${front}` : WORDS, doc, (heard) => doc.subscribe(heard), () => {
    const now = doc.getState().model;
    if (now !== model) same = label() === typed && JSON.stringify(keptAsWords(now, atom) ?? shortLabel(now, atom)) === said;
    model = now;
    return same;
  });
}
