/**
 * The change sets of a conversation that wait to be kept or discarded (docs/CONVERSATIONS.md, *Keep and Discard*): what each shows, and
 * which its card shows together - the view's, never saved.
 */
import { amendedState, type DocumentStore } from "../../../../lib/doc/document";
import type { WorkspaceDocument } from "../document";
import type { Talking } from "../store/slices/conversationsSlice";
import { proposedOf, type Proposed } from "../workflow/asked";
import type { Lit } from "./change";
import { changesCounted, changesTogether, goneOf, type Gone } from "./changesSaid";
import { asLeft } from "./takenBack";
import type { SoFar, Turn } from "./turn";

/**
 * A change set waiting to be kept or discarded: its key; the page before its first change and after its last, and how it showed molecules
 * in 3D, by which it is taken back; what of it shows; and why its *Discard* was last refused, where it was.
 */
export type Waiting = { changed: string; pages?: Turn["pages"]; shown?: Turn["shown"]; lit?: Lit; gone?: Gone; changes?: string; runsAgain?: string[]; proposed?: Proposed; refused?: "running" | "since" };

/** The sets of a conversation that wait, the oldest first: those refused before, then the one its card shows. */
export const waitingOf = (t: Talking | undefined): Waiting[] =>
  !t ? [] : [...(t.earlier ?? []), ...(t.changed ? [{ changed: t.changed, pages: t.pages, shown: t.shown, lit: t.lit, gone: t.gone, changes: t.changes, runsAgain: t.runsAgain, proposed: t.proposed, refused: t.refused }] : [])];

/** What a card shows as the person sends its conversation a new message: none of what waited, taken as kept by that - but a set whose *Discard* was refused waits on. */
export const askedAnew = (t: Talking | undefined): Partial<Talking> => {
  const earlier = waitingOf(t).filter((w) => w.refused);
  return { ...SHOWN_NONE, ...(earlier.length ? { earlier } : {}) };
};

/**
 * Whether a set is on the page yet, not undone by the person since: its step is among those undo would take back - or, where a full
 * history has let it go, something is as the set left it.
 */
export function onPageYet(doc: DocumentStore<WorkspaceDocument>, w: Waiting): boolean {
  if (!w.pages) return true;
  const end = amendedState(w.pages.now);
  if (doc.getState() === end) return true;
  for (let n = doc.history().undoDepth; n > 0; n--) if (doc.peek(-n) === end) return true;
  return asLeft(amendedState(w.pages.was), end, doc.getState());
}

/**
 * What a card shows once its conversation has changed the page: the set the change is of - and, where it began that set (`closed`, the
 * key of the one it went on from, if any), all that waited till then, waiting along with it: the page changed otherwise between the two,
 * by another conversation or the person, and nobody has kept or discarded it. Only what was undone since waits no more.
 */
export function changedOver(doc: DocumentStore<WorkspaceDocument>, t: Talking | undefined, soFar: SoFar, began?: { closed?: string }): Partial<Talking> {
  if (!began) return { ...shownOf(soFar), refused: undefined };
  const earlier = waitingOf(t && began.closed ? { ...t, changed: began.closed } : t).filter((w) => onPageYet(doc, w));
  return { ...SHOWN_NONE, ...shownOf(soFar), ...(earlier.length ? { earlier } : {}) };
}

/** What a turn's changes so far show: lit, deleted and drawn faint, and counted in words. */
export const shownOf = (soFar: Pick<Turn, "lit" | "pages" | "shown">): Pick<Talking, "pages" | "shown" | "lit" | "gone" | "changes" | "proposed"> => ({
  pages: soFar.pages,
  shown: soFar.shown,
  proposed: soFar.pages && proposedOf(soFar.pages.was, soFar.pages.now),
  lit: soFar.lit,
  gone: soFar.pages && goneOf(soFar.pages.was, soFar.pages.now),
  changes: soFar.pages && changesCounted(soFar.pages.was, soFar.pages.now, soFar.shown),
});

/** None of a turn's changes shown: kept, discarded, or a new turn begun. */
export const SHOWN_NONE = { changed: undefined, pages: undefined, shown: undefined, refused: undefined, earlier: undefined, lit: undefined, gone: undefined, changes: undefined, runsAgain: undefined, proposed: undefined } as const;

// (counted once for each list of sets: a card is laid out far more often than its sets change)
const together = new WeakMap<readonly Waiting[], string>();
const togetherSaid = (sets: readonly Waiting[]): string => {
  const had = together.get(sets) ?? changesTogether(sets.flatMap((w) => (w.pages ? [{ ...w.pages, shown: w.shown }] : [])));
  together.set(sets, had);
  return had;
};

/** What waits, in the card's words: what the last set did, then what those from before it did - several counted together, never a sentence for each. */
export const waitingSaid = (t: Talking | undefined): string | undefined => {
  if (!t?.changes || !t.earlier?.length) return t?.changes;
  return `${t.changes} Waiting from before: ${t.earlier.length === 1 ? t.earlier[0].changes : togetherSaid(t.earlier)}`;
};

/** The steps that what waits makes run again, each once. */
export const runsAgainOf = (t: Talking | undefined): string[] => [...new Set(waitingOf(t).flatMap((w) => w.runsAgain ?? []))];
