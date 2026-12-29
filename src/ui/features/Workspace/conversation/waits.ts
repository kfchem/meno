/** What waits of a conversation, as its store keeps it: read by the store whether or not the conversations' part is there (../parts/conversations). What each set shows is ./waiting. */
import type { Talking } from "../store/slices/conversationsSlice";
import type { Waiting } from "./waiting";

/** The sets of a conversation that wait, the oldest first: those refused before, then the one its card shows. */
export const waitingOf = (t: Talking | undefined): Waiting[] =>
  !t ? [] : [...(t.earlier ?? []), ...(t.changed ? [{ changed: t.changed, pages: t.pages, shown: t.shown, lit: t.lit, gone: t.gone, changes: t.changes, runsAgain: t.runsAgain, proposed: t.proposed, refused: t.refused }] : [])];

/** None of a turn's changes shown: kept, discarded, or a new turn begun. */
export const SHOWN_NONE = { changed: undefined, pages: undefined, shown: undefined, refused: undefined, earlier: undefined, lit: undefined, gone: undefined, changes: undefined, runsAgain: undefined, proposed: undefined } as const;
