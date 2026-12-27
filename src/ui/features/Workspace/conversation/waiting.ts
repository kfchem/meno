/**
 * The change sets of a conversation that wait to be kept or discarded (docs/CONVERSATIONS.md, *Keep and Discard*): what each shows, and
 * which its card shows together - the view's, never saved.
 */
import type { Talking } from "../store/slices/conversationsSlice";
import { proposedOf, type Proposed } from "../workflow/asked";
import type { Lit } from "./change";
import { changesCounted, goneOf, type Gone } from "./changesSaid";
import type { Turn } from "./turn";

/**
 * A change set waiting to be kept or discarded: its key; the page before its first change and after its last, and how it showed molecules
 * in 3D, by which it is taken back; what of it shows; and why its *Discard* was last refused, where it was.
 */
export type Waiting = { changed: string; pages?: Turn["pages"]; shown?: Turn["shown"]; lit?: Lit; gone?: Gone; changes?: string; runsAgain?: string[]; proposed?: Proposed; refused?: "running" | "since" };

/** The sets of a conversation that wait, the oldest first: those refused before, then the one its card shows. */
export const waitingOf = (t: Talking | undefined): Waiting[] =>
  !t ? [] : [...(t.earlier ?? []), ...(t.changed ? [{ changed: t.changed, pages: t.pages, shown: t.shown, lit: t.lit, gone: t.gone, changes: t.changes, runsAgain: t.runsAgain, proposed: t.proposed, refused: t.refused }] : [])];

/** What a card shows where a new set begins on it: none of the one before, taken as kept - but one whose *Discard* was refused waits along with the new. */
export const newSetOver = (t: Talking | undefined): Partial<Talking> => {
  const earlier = waitingOf(t).filter((w) => w.refused);
  return { ...SHOWN_NONE, ...(earlier.length ? { earlier } : {}) };
};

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

/** What waits, in the card's words: the last set's counts, then those of each from before it. */
export const waitingSaid = (t: Talking | undefined): string | undefined => {
  const before = (t?.earlier ?? []).flatMap((w) => w.changes ?? []);
  return !t?.changes || !before.length ? t?.changes : `${t.changes} Waiting from before: ${before.join(" ")}`;
};
