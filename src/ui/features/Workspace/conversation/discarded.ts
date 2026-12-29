/**
 * What a *Discard* took back by an edit of its own (docs/CONVERSATIONS.md, *Keep and Discard*). Undone, that edit puts a conversation's
 * changes on the page again, neither kept nor discarded: they wait as they did, lit and counted. Redone, they are gone, and wait no
 * more. The view's, as all that waits is - never saved, and no step of the history.
 */
import { amendedState, type DocumentStore } from "../../../../lib/doc/document";
import type { WorkspaceDocument } from "../document";
import type { Waiting } from "./waiting";

/** A Discard of a conversation's: the page before its edit; the sets that waited then, the oldest first; and those that waited yet after it, refused. */
export type Discarded = { conversation: number; was: WorkspaceDocument; had: readonly Waiting[]; stay: readonly Waiting[] };

/**
 * What waits (`now`) once a Discard is gone back on, or forward to again: what waited at that end of it (`to`), of the sets that waited
 * before it, in their order - none that was let go of meanwhile, a set the Discard left being kept since - then what waits besides.
 */
const turned = (d: Discarded, now: readonly Waiting[], from: readonly Waiting[], to: readonly Waiting[]): Waiting[] => {
  const its = (sets: readonly Waiting[], key: string) => sets.find((w) => w.changed === key);
  const old = d.had.flatMap(({ changed }) => {
    const [here, there] = [its(now, changed), its(to, changed)];
    if (!there) return [];
    return here ? [{ ...here, refused: there.refused }] : its(from, changed) ? [] : [there];
  });
  return [...old, ...now.filter((w) => !its(d.had, w.changed))];
};

/** The Discards of a page's conversations heeded: to be told of each as it is made, `waits` and `put` what waits of a conversation. */
export function discardsHeeded(doc: DocumentStore<WorkspaceDocument>, waits: (conversation: number) => readonly Waiting[], put: (conversation: number, sets: readonly Waiting[]) => void): (d: Discarded) => void {
  let heeded: (Discarded & { undone?: boolean })[] = [];
  let stop: (() => void) | null = null;
  let edits = 0;
  /** Where the page before a Discard is now: behind - the Discard done -, here or ahead - undone -, or in no step any more. */
  const placeOf = ({ was }: Discarded): "behind" | "ahead" | null => {
    const page = amendedState(was);
    const { undoDepth, redoDepth } = doc.history();
    for (let n = 1; n <= undoDepth; n++) if (doc.peek(-n) === page) return "behind";
    if (doc.getState() === page) return "ahead";
    for (let n = 1; n <= redoDepth; n++) if (doc.peek(n) === page) return "ahead";
    return null;
  };
  const look = () => {
    const edited = doc.editsMade() !== edits || doc.lastChange() === "edit";
    edits = doc.editsMade();
    // (an edit leaves nothing to redo: a Discard undone before it is never come to again, and what it took back waits on; the
    //  oldest gone from a full history is let go of too - the first alone looked for, as this may be a step of a drag)
    if (edited) heeded = heeded.filter((d, i) => !d.undone && (i > 0 || placeOf(d)));
    else
      heeded = heeded.flatMap((d) => {
        const place = placeOf(d);
        if (!place) return [];
        if ((place === "ahead") === !!d.undone) return [d];
        const undone = place === "ahead";
        const [now, from, to] = [waits(d.conversation), ...(undone ? ([d.stay, d.had] as const) : ([d.had, d.stay] as const))];
        put(d.conversation, turned(d, now, from, to));
        // (kept while the Discard was undone: kept, however often it is gone back on after)
        return [{ ...d, undone, had: undone ? d.had : d.had.filter((w) => now.some((x) => x.changed === w.changed)) }];
      });
    if (heeded.length) return;
    stop?.();
    stop = null;
  };
  return (d) => {
    heeded.push(d);
    edits = doc.editsMade();
    stop ??= doc.subscribe(look);
  };
}
