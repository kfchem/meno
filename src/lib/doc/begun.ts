import { amendedState, type DocumentStore } from "./document";

/** What is still being made for a document - a paste not laid out yet - by where in its history it began (`begunIn`). */
export type Begun = {
  /**
   * Whether `n` steps back from here (n below 0) go back to before it began: they take back more than has been done since. Only
   * then are they about it; else they are about what was done meanwhile, which goes first.
   */
  passedBy(n: number): boolean;
  /** Taken as begun here and now: something of the same maker's, begun before it, has just arrived. */
  here(): void;
  /** Nothing more is asked of it. */
  end(): void;
};

/** Where in the history of `doc` something begins now, followed through every edit, undo and redo until its `end`. */
export function begunIn<T>(doc: Pick<DocumentStore<T>, "getState" | "subscribe" | "peek" | "lastChange" | "editsMade">): Begun {
  // (the state it began at; `more`: the step that came to it was gone on with since - a drag's next frame - and so is not wholly from before)
  let at = doc.getState();
  let more = false;
  let seen = at;
  let made = doc.editsMade();
  const isAt = (state: T | undefined) => state !== undefined && amendedState(state) === amendedState(at);
  /** How many steps back it began, looked for no further than `most`; none where it is not there. */
  const back = (most: number): number | undefined => {
    if (isAt(doc.getState())) return 0;
    for (let k = 1; k <= most; k++) {
      const state = doc.peek(-k);
      if (state === undefined) return undefined;
      if (isAt(state)) return k;
    }
    return undefined;
  };
  const here = () => {
    at = seen = doc.getState();
    more = false;
    made = doc.editsMade();
  };
  const end = doc.subscribe(() => {
    const now = doc.getState();
    if (now === seen) return;
    const was = seen;
    const edited = doc.editsMade() !== made;
    seen = now;
    made = doc.editsMade();
    const change = doc.lastChange();
    if (change === "reset") return here();
    if (change === "edit") {
      // (the step it began after ends somewhere else now: gone on with by its maker, or by what only settles it - `EditMeta.joinTop`)
      if (!isAt(was) || isAt(doc.peek(-1))) return;
      at = now;
      more ||= edited;
    } else if (change === "travel" && back(Infinity) === undefined) here();
  });
  return {
    passedBy: (n) => {
      if (n >= 0) return false;
      const k = back(-n - 1);
      return k !== undefined && -n > k + (more ? 1 : 0);
    },
    here,
    end,
  };
}
