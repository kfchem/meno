/**
 * Document store: the undoable, saveable state of one tab.
 *
 * Meno's views currently keep their content in their own way (the 2D editor in
 * a Zustand store, the workflow editor in component state), which makes undo a
 * per-view affair and keeps a tab's content out of reach of other views. A
 * document is the other half of that split:
 *
 * - **document state** — atoms and bonds, text, a node graph: undoable, saved,
 *   readable by anything that has the tab;
 * - **ephemeral state** — hover, drag previews, camera, edit buffers: owned by
 *   the view, never undone, never saved.
 *
 * History is kept as snapshots. Updates are immutable, so unchanged parts are
 * shared between snapshots rather than copied, which keeps this cheap for the
 * sizes Meno deals with and avoids the bug surface of inverse operations.
 *
 * Framework-agnostic on purpose: `subscribe` matches React's
 * `useSyncExternalStore`, but nothing here imports React.
 */

/** Successive edits are merged into one undo step for this long by default. */
export const DEFAULT_COALESCE_MS = 500;
/**
 * Undo steps kept per document, the oldest dropped first (the maintainer,
 * 2026-10-13: a thousand; it was a hundred, which a long session of
 * drawing ran past).
 */
export const DEFAULT_HISTORY_LIMIT = 1000;
/**
 * What the history of a document that says what its steps cost
 * (`DocumentOptions.cost`) holds at most, in what they cost - for a
 * workspace, the atoms and bonds its steps copy: about 100 MB (the
 * maintainer, 2026-10-13). A drawing of a few thousand atoms keeps its
 * thousand steps; a stack of 28,000 about 430. The oldest go first.
 */
export const DEFAULT_HISTORY_BUDGET = 25_000_000;

export type EditMeta = {
  /** The state it makes has settled already (`DocumentOptions.settle`): made on a document forked from this one as it is (`fork`). */
  settled?: true;
  /**
   * Edits sharing a key, close enough in time, collapse into a single undo
   * step — a drag or a run of typing should not need one undo per frame.
   */
  coalesceKey?: string;
  /** Overrides {@link DEFAULT_COALESCE_MS} for this edit. */
  coalesceWithinMs?: number;
  /**
   * With a key: a step though it leaves the document as it was (`DocumentOptions.alike`) - what goes with it is kept outside the
   * document (how molecules in 3D are turned: Workspace/store/turnJournal), and an undo of it takes that back.
   */
  evenIfAlike?: true;
  /**
   * Who made the edit, in words, where it was not the person at the
   * keyboard - "a conversation, by <its connection>". Kept with its step in
   * the history (`HistoryInfo.undoBy`), and never merged into a step made
   * by another, whatever its key: the person's edits and another's are
   * always steps of their own.
   */
  by?: string;
  /**
   * What this edit follows from, once a gesture is over (a frame fitted to
   * what was let go on it, as the pointer is released): it joins the step on
   * top - whatever that step's key, however long ago it was made - where
   * that step is a gesture's (made with a `coalesceKey`) by the same maker:
   * one step to undo for the whole, its label and key those of the gesture.
   * With no gesture on top, a step of its own: so, too, where the gesture
   * ended in a plain edit - one made with no key - which is the step on top
   * then (a drop made by a plain step is two steps to undo: the drop, then
   * what followed it). Never a change set's first edit.
   */
  joinTop?: true;
  /**
   * With `joinTop`: the state the step on top is to end at for this edit to join it, a gesture's step or not - an edit that settles at
   * once what the step on top did (what a chemist's change states, kept in that change's own step: Workspace/configuration/watch), so
   * that one undo takes back the two. Where the step on top ends anywhere else, as `joinTop` alone.
   */
  onto?: unknown;
  /** With `onto`: it only keeps what the step on top states of itself, nothing the person did - a file only opened is so still (`DocumentStore.markOpened`). */
  states?: true;
  /**
   * It puts back what was there before - a change set taken back though others came after it: read as going back is (`lastChange`,
   * `travelled`), by who reads what edits do, though it is a step of its own.
   */
  putsBack?: true;
};

/**
 * An edit that is part of a gesture - a drag, a turn - its key naming the
 * gesture, so that no other edit shares it: one undo step for the whole
 * gesture however long it takes. A drag held still a while, to line
 * something up, is still one step (with the window, each pause of more
 * than DEFAULT_COALESCE_MS began a step of its own).
 */
export function gestureStep(coalesceKey: string): EditMeta {
  return { coalesceKey, coalesceWithinMs: Infinity };
}

/**
 * A change set: what one who is not the person changes at once - a turn of
 * a conversation - one step to undo, however many edits make it, said as
 * theirs (`by`). Its key names it alone, as a gesture's does
 * (`DocumentStore.actAs`).
 */
export function changeSet(coalesceKey: string, by: string): ChangeSetMeta {
  return { coalesceKey, coalesceWithinMs: Infinity, by };
}

/**
 * The same change set, gone on with: its edits join the step on top where
 * that is the change set's own - its key and its maker - as a turn of a
 * conversation does its work in several goes, a reply at a time. After any
 * other step, they are a step of their own.
 */
export function goneOn(meta: ChangeSetMeta): ChangeSetMeta {
  return { ...meta, goneOn: true };
}

/** What a change set is made with: its own key, by which its caller may drop it, and who made it - and whether it is gone on with (`goneOn`). */
export type ChangeSetMeta = EditMeta & { coalesceKey: string; by: string; goneOn?: true };

export type HistoryInfo = {
  undoDepth: number;
  redoDepth: number;
  /** What undo would take back, for menus and tooltips. */
  undoLabel?: string;
  /** What redo would put back. */
  redoLabel?: string;
  /** Who made the step undo would take back, where it was not the person (`EditMeta.by`). */
  undoBy?: string;
  /** Who made the step redo would put back, where it was not the person. */
  redoBy?: string;
  dirty: boolean;
  /** Where another place that is to have it lacks something of it, whatever its file holds (`DocumentStore.markBehind`). */
  behind?: true;
};

/** A step of the history: what its edit is called (`edit(label, ...)`), and who made it where it was not the person (`EditMeta.by`). */
export type HistoryStep = { label: string; by?: string };

export interface DocumentStore<T> {
  getState(): T;
  /** Notifies on every state change, including undo and redo. */
  subscribe(listener: () => void): () => void;
  /**
   * Applies `updater` and records one history step. Returns false when the
   * updater returns the state unchanged (no step, no notification).
   */
  edit(label: string, updater: (state: T) => T, meta?: EditMeta): boolean;
  /**
   * Runs `act`, every edit it makes - whatever label and meta each is made
   * with - taken as one step, `label`, made with `meta` (a `changeSet`, its
   * key its own): a turn of a conversation that places structures, wires
   * steps and sets their options through the store's own calls is one step
   * to undo, said as its. True where it made any. One within another is
   * part of the outer one. Where `act` throws, what it made before stays one
   * step, for the caller to take back (`drop`, with `meta`'s key).
   *
   * `act` does its work at once. One that waits - that returns a promise -
   * is refused, thrown, as soon as it returns: what it would edit after
   * its wait could be told from no edit of the person's, and so would be
   * taken for theirs. What it made before it waited stays one step, to be
   * dropped. While it runs, nothing of the history may be gone back on -
   * undo, redo, a drop, a take-back or a reset throw - so that no change
   * set takes back a step it did not make.
   */
  actAs(label: string, meta: ChangeSetMeta, act: () => undefined): boolean;
  undo(): boolean;
  /**
   * What the document was given is to stay: from now on an edit, an amend or a step gone back or forward to that `same` says changes it is
   * refused - `null`, none is. An edit refused is a door nobody thought of: in development and in tests it throws, its label told; else
   * the document stays as it was. An amend says of itself where it is what a reader learns (`learnt`), and goes through; a reset is
   * something else given, and does. (Asked once per change made, never per frame.)
   */
  keepGiven(same: ((next: T, before: T) => boolean) | null): void;
  redo(): boolean;
  /**
   * The steps around the present: `back`, those undo would take back, the
   * next first; `forward`, those redo would put back, the next first.
   */
  steps(): { back: HistoryStep[]; forward: HistoryStep[] };
  /**
   * Goes `n` steps back (n < 0) or forward (n > 0) as one change: told once,
   * none of the states between reached - as `-n` undos, or `n` redos, would
   * end. False, and nothing done, where there are not that many, or n is 0.
   */
  travel(n: number): boolean;
  /**
   * Takes back the step a gesture made (its `coalesceKey`), as if it had
   * never been: a drag let go of by Escape, a conversation's changes
   * discarded. Nothing is left to redo: what was done after it and undone
   * was done to the page with it. False where the step on top is not that
   * gesture's - it made none.
   */
  drop(coalesceKey: string): boolean;
  /**
   * Takes back every step since the history was `depth` deep and held
   * `state`, as if none had been - a press let go of when it turned out to
   * be the start of a pinch. Nothing is left to redo of them. False where
   * the history is shallower than it was then (an undo since), and nothing
   * is taken back.
   */
  takeBackTo(depth: number, state: T): boolean;
  /** The key of the gesture the step on top is (`EditMeta.coalesceKey`): undefined where it is none's. */
  gestureOnTop(): string | undefined;
  /**
   * An edit that may turn out never to have been - a choice taken for a save that may yet not be written: one step, as `edit` makes it.
   * What it gives takes that step out of the history, wherever it is by then, as if it had never been. What was done since stays, each
   * state since given without the step's change (`without`, run over them in turn, the one after the step first); where nothing was
   * done since, what was there to redo before the step is there again, and the steps it put out of a full history. It does nothing a
   * second time, nor where the step was undone and left by another edit - nor where `updater` changed nothing, and no step was made. A
   * document saved with the step in it is then not as it was saved.
   */
  trial(label: string, updater: (state: T) => T, without: (state: T) => T): () => void;
  /**
   * The state an undo (or a redo) would come to, without coming to it - or,
   * given a number, the state `travel` of it would: none where there are not
   * so many steps to take.
   */
  peek(to: "undo" | "redo" | number): T | undefined;
  /** Replaces the content and forgets the history, e.g. after opening a file. */
  reset(state: T, label?: string): void;
  /**
   * Applies `updater` to every state the history holds - past, present,
   * future and the saved one - with no step of its own: for what is learnt
   * of the document rather than done to it, such as a reader's findings in
   * a file it was opened from, arriving after it opened. Undo does not take
   * it back, and it leaves the document as saved as it was - unless
   * `unsaved`: what is to be kept when the document is next saved, a run
   * under way, say, which undo still does not take back.
   */
  amend(updater: (state: T) => T, meta?: { unsaved?: boolean; learnt?: boolean }): void;
  /**
   * Marks the current state as the saved one - or `state`, the one that
   * was written, where the document may have changed while it was: what
   * changed meanwhile is then still unsaved - but for what is no change to
   * be saved (`amend`).
   */
  markSaved(state?: T): void;
  /**
   * Marks the current state, too, as nothing unsaved, the saved one staying what it is: a file only opened onto an empty page. It is so
   * wherever undo and redo come back to it, and by what is learnt of it (`amend`, `EditMeta.states`), till the document is saved or put in
   * anew. Any edit from it on is unsaved.
   */
  markOpened(): void;
  /**
   * Says whether another place that is to have the document as its file has - the Office document it was opened from - lacks something
   * of it: unsaved then, whatever the file holds. What that is, the one who says it knows (Workspace/hooks/useOfficeLink).
   */
  markBehind(yes: boolean): void;
  /** The state marked as the saved one: what the file holds, whatever was changed since. */
  saved(): T;
  history(): HistoryInfo;
  /**
   * The step that came to `state` named `label` anew - what it is said to have done, known only once it is done (a change of
   * configuration it made: Workspace/configuration). Only the step undo would take back, and only while it is still the one that came to
   * `state`: false, and nothing named, otherwise.
   */
  named(label: string, state: T): boolean;
  /**
   * Whether the present state was gone back or forward to - an undo, a
   * redo, a gesture dropped - rather than made by an edit: what was on the
   * page may have moved without the pointer moving.
   */
  travelled(): boolean;
  /**
   * What the last change was: an edit (a step made, or one gone on with); a travel (undo, redo, a step dropped or taken back, an edit that puts back what was: `EditMeta.putsBack`); the
   * document put in anew (`reset`: a file opened); or its states rewritten in place (`amend`). A reader of what edits do takes only edits.
   */
  lastChange(): "edit" | "travel" | "reset" | "amend";
  /**
   * How many edits have been made to it so far, those that only joined the step on top (`EditMeta.joinTop`) not among them: whether
   * anybody has changed it since, apart from what settled by itself.
   */
  editsMade(): number;
  /**
   * A document of its own, made as this one was - what follows from an
   * edit, what a step costs, the count undo does not take back - holding its
   * present state, its count the most this one's has reached, and none of its
   * history: what a change is tried on before it is made here. Nothing done to
   * it reaches this one.
   */
  fork(): DocumentStore<T>;
}

type Entry<T> = {
  state: T;
  /** Describes the edit that produced this state. */
  label: string;
  coalesceKey?: string;
  /** Who made it, where not the person (`EditMeta.by`). */
  by?: string;
  at: number;
  /** What keeping it costs beyond the step before it (`DocumentOptions.cost`). */
  cost?: number;
  /** Where it is what a file opened onto an empty page left there: nothing unsaved (`DocumentStore.markOpened`). */
  opened?: boolean;
  /**
   * Where it may yet be taken out as if it had never been (`DocumentStore.trial`): what its edit put out of the history, until another
   * is made; and whether it has itself gone from a full history since - every state there is then made with it.
   */
  trial?: { dropped: Entry<T>[]; redo: Entry<T>[]; gone?: boolean };
};

export type DocumentOptions<T = unknown> = {
  limit?: number;
  /** Injectable clock, so coalescing can be tested without waiting. */
  now?: () => number;
  /**
   * What follows from an edit, made part of it - one step to undo: given
   * the state it made and the one before it (a workspace's sets growing to
   * keep a structure drawn on inside them).
   */
  settle?: (next: T, before: T) => T;
  /**
   * Whether two states are the same to one who reads the document. Given, an edit of a gesture's - one of the person's made with a key -
   * that leaves the document as it was is none: no step, nothing to save, and what there was to redo still there. (Said of a drop where
   * the thing lay already, which is worked out anew and so differs in the last digit.)
   */
  alike?: (next: T, before: T) => boolean;
  /**
   * What keeping a state in the history costs beyond the state before it
   * (none before the first): what it holds that that one does not share.
   * Given, the history holds no more than `budget` of it, the oldest steps
   * dropped first - never one to redo, nor the last one to undo.
   */
  cost?: (state: T, before: T | undefined) => number;
  /** How much the history may hold, in what `cost` counts; DEFAULT_HISTORY_BUDGET. */
  budget?: number;
  /**
   * A count that undo and redo do not take back - a page's counter of ids: read from a state (`of`) and put into one (`to`). A state
   * an edit makes, or one gone back or forward to - undo, redo, a step dropped or taken back - is given the most any state has had
   * since the last reset, where it has less, so that what an undone step was given is never given again. A state gone back or forward
   * to is said to have become the one given it (`amendedState`) and, where it was the saved one, the saved one is that: only the count
   * is changed. A reset starts it again from the state put in.
   */
  onward?: { of: (state: T) => number; to: (state: T, count: number) => T };
};

/** What a state became through an amend (`DocumentStore.amend`); `quiet`, where that left the document as saved as it was. */
type Amended = { to: unknown; quiet: boolean };

/** Each state an amend replaced, and what it became. */
const amendedTo = new WeakMap<object, Amended>();
const amendOf = (state: unknown): Amended | undefined => (typeof state === "object" && state !== null ? amendedTo.get(state) : undefined);

/**
 * What a state has become through amends - the state itself if none has
 * replaced it: something that knows the document by its states (a journal
 * of turns in 3D) finds them again after an amend, which replaces every
 * state it changes.
 */
export function amendedState<T>(state: T): T {
  let s: unknown = state;
  for (let a = amendOf(s); a; a = amendOf(s)) s = a.to;
  return s as T;
}

/**
 * What a state has become through amends that are no change to be saved - a conversation scrolled -, up to the first that is one: a
 * state written to a file is, as that, in the file still.
 */
export function quietlyAmended<T>(state: T): T {
  let s: unknown = state;
  for (let a = amendOf(s); a?.quiet; a = amendOf(s)) s = a.to;
  return s as T;
}

/** The changes to be saved that amends made of a state, each from what it was to what it became. */
export function amendsOf<T>(state: T): [from: T, to: T][] {
  const made: [T, T][] = [];
  let s = state;
  for (let a = amendOf(s); a; a = amendOf(s)) {
    if (!a.quiet) made.push([s, a.to as T]);
    s = a.to as T;
  }
  return made;
}

export function createDocument<T>(
  initial: T,
  options: DocumentOptions<T> = {},
): DocumentStore<T> {
  const limit = Math.max(1, options.limit ?? DEFAULT_HISTORY_LIMIT);
  const now = options.now ?? (() => Date.now());

  let past: Entry<T>[] = [];
  let present: Entry<T> = { state: initial, label: "open", at: now() };
  let future: Entry<T>[] = [];
  let savedState: T = initial;
  let behind = false;
  let travelled = false;
  let last: "edit" | "travel" | "reset" | "amend" = "reset";
  // (a change set under way: every edit made in it is its, the first a step of its own - `actAs`. An edit a
  //  listener makes as it is told of one is made within it too: none does today)
  let acting: { label: string; meta: EditMeta; made: boolean } | null = null;
  // (the edit under way one that may yet be taken out: marked so as it is made, before any is told of it - `trial`)
  let trying: Entry<T>["trial"] | null = null;
  let edits = 0;
  let madeEdits = 0;
  let resets = 0;
  // (nothing of the history gone back on while a change set runs)
  const unmoved = () => {
    if (acting) throw new Error("Nothing of the history is gone back on while a change set runs");
  };
  // (the count undo does not take back: the most any state has had since the last reset - `DocumentOptions.onward`)
  const onward = options.onward;
  let most = onward ? onward.of(initial) : 0;
  const reached = (state: T) => {
    if (onward) most = Math.max(most, onward.of(state));
  };
  /** A state given the count where it has less. */
  const lifted = (state: T): T => (onward && onward.of(state) < most ? onward.to(state, most) : state);
  /** A step gone back or forward to, given the count where it has less. */
  const carried = (e: Entry<T>): Entry<T> => {
    const state = lifted(e.state);
    if (Object.is(state, e.state)) return e;
    if (typeof e.state === "object" && e.state !== null) amendedTo.set(e.state, { to: state, quiet: true });
    if (Object.is(savedState, e.state)) savedState = state;
    return { ...e, state };
  };

  // (the history kept within what it may hold, where its steps say what
  // they cost: the oldest dropped first, down to one step to undo; the
  // steps to redo kept whole)
  const budget = options.budget ?? DEFAULT_HISTORY_BUDGET;
  const costOf = (e: Entry<T>, before: Entry<T> | undefined) => (e.cost ??= options.cost!(e.state, before?.state));
  const forget = (oldest: number) => {
    for (const e of past.slice(0, oldest)) if (e.trial) e.trial.gone = true;
    past = past.slice(oldest);
  };
  const bound = () => {
    if (!options.cost) return;
    let held = costOf(past[0] ?? present, undefined);
    for (let i = 1; i < past.length; i++) held += costOf(past[i], past[i - 1]);
    present.cost = undefined;
    if (past.length) held += costOf(present, past[past.length - 1]);
    let drop = 0;
    while (held > budget && past.length - drop > 1) {
      held -= past[drop].cost ?? 0;
      drop++;
    }
    if (drop) forget(drop);
  };

  // (what was given to stay - `keepGiven`)
  let same: ((next: T, before: T) => boolean) | null = null;
  const stays = (next: T | undefined) => next === undefined || !same || same(next, present.state);
  const refused = (next: T, door: string): boolean => {
    if (stays(next)) return false;
    if (import.meta.env?.DEV) throw new Error(`"${door}" changes what this page was given to show`);
    return true;
  };

  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };

  /**
   * States made anew by `to`, each once - one held twice, the saved one is one of the history's, is still the same state after: a state
   * (`next`), a step (`map`) - with what a trial's edit put out of the history to redo after it, and (`older`) before it. `quiet`, where
   * that is no change to be saved.
   */
  const rewriting = (to: (state: T) => T, older: boolean, quiet: boolean) => {
    const done = new Map<T, T>();
    const next = (state: T) => {
      if (!done.has(state)) {
        const became = to(state);
        done.set(state, became);
        if (typeof state === "object" && state !== null && !Object.is(became, state)) amendedTo.set(state, { to: became, quiet });
      }
      return done.get(state)!;
    };
    const map = (e: Entry<T>): Entry<T> => {
      const state = next(e.state);
      if (e.trial) Object.assign(e.trial, { dropped: older ? e.trial.dropped.map(map) : e.trial.dropped, redo: e.trial.redo.map(map) });
      return Object.is(state, e.state) ? e : { ...e, state };
    };
    return { next, map };
  };

  const store: DocumentStore<T> = {
    getState: () => present.state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    edit(label, updater, meta = {}) {
      // (a change set's first edit never joins the step on top - unless it goes on with its own)
      const first = acting != null && !acting.made && !(acting.meta as ChangeSetMeta).goneOn;
      if (acting) ({ label, meta } = acting);
      let next = updater(present.state);
      if (Object.is(next, present.state)) return false;
      if (options.settle && !meta.settled) next = options.settle(next, present.state);
      if (meta.coalesceKey != null && meta.by == null && !acting && !meta.evenIfAlike && options.alike?.(next, present.state)) return false;
      if (refused(next, label)) return false;
      next = lifted(next);
      reached(next);

      const at = now();
      const window = meta.coalesceWithinMs ?? DEFAULT_COALESCE_MS;
      // (joining the gesture on top: only one that is one - a step made with a key - and the same maker's; never a change set's first edit)
      const joins = !first && meta.joinTop === true && !present.trial && (present.coalesceKey != null || (meta.onto !== undefined && present.state === meta.onto)) && present.by === meta.by;
      const coalesce =
        !first &&
        meta.coalesceKey != null &&
        present.coalesceKey === meta.coalesceKey &&
        present.by === meta.by &&
        at - present.at <= window;
      const by = meta.by != null ? { by: meta.by } : {};

      travelled = !!meta.putsBack;
      last = meta.putsBack ? "travel" : "edit";
      // (what a trial put out of the history comes back with it only till an edit that is none: another trial leaves it be, as it may turn out never to have been too)
      if (!trying) for (const e of [...past, present]) if (e.trial) Object.assign(e.trial, { dropped: [], redo: [] });
      if (joins) {
        // The step on top stays what it is - its label, key and time - and takes the new end point.
        present = { ...present, state: next, cost: undefined, opened: present.opened && meta.states };
        bound();
      } else if (coalesce) {
        // Keep the step that is already on the stack and move its end point,
        // so undo jumps back to before the whole gesture.
        present = { state: next, label, coalesceKey: meta.coalesceKey, ...by, at };
        bound();
      } else {
        const had = [...past, present];
        past.push(present);
        if (past.length > limit) forget(past.length - limit);
        present = { state: next, label, coalesceKey: meta.coalesceKey, ...by, at, ...(trying ? { trial: trying } : {}) };
        bound();
        if (trying) Object.assign(trying, { dropped: had.slice(0, had.length - past.length), redo: future });
      }
      future = [];
      if (acting) acting.made = true;
      edits++;
      if (!joins) madeEdits++;
      notify();
      return true;
    },

    actAs(label, meta, act) {
      const before = edits;
      const outer = acting == null;
      // (its edits one step, however long apart: its key's, never a window's - or, within another, the other's)
      if (outer) acting = { label, meta: { ...meta, coalesceWithinMs: Infinity }, made: false };
      let gave: unknown;
      try {
        gave = act();
      } finally {
        if (outer) acting = null;
      }
      // A thenable refused, as soon as it is given: the developer's alarm at the first call, not a
      // stop on what comes after. The act runs on past its wait, and what it makes then is
      // the person's, not this change set's, and is not undone with it; what it made before
      // it waited is the one step to drop.
      if (typeof (gave as { then?: unknown } | null)?.then === "function") {
        // (its own failure no more than this one: never left unhandled)
        (gave as PromiseLike<unknown>).then(undefined, () => {});
        throw new Error("A change set does its work at once: one that waits is refused, and what it made before it waited is one step to drop");
      }
      return edits > before;
    },

    keepGiven(by) {
      same = by;
    },

    undo() {
      unmoved();
      if (!stays(past[past.length - 1]?.state)) return false;
      const previous = past.pop();
      if (!previous) return false;
      future.unshift(present);
      present = carried(previous);
      travelled = true;
      last = "travel";
      notify();
      return true;
    },

    drop(coalesceKey) {
      unmoved();
      if (present.coalesceKey !== coalesceKey || !past.length) return false;
      present = carried(past.pop()!);
      // (what there was to redo was made with the step on the page: put back, it would bring the step with it)
      future = [];
      travelled = true;
      last = "travel";
      notify();
      return true;
    },

    takeBackTo(depth, state) {
      unmoved();
      if (past.length < depth) return false;
      // (the step that was on top then: still on top - an edit since coalesced into it - or now under what came after)
      const at = past.length === depth ? present : past[depth];
      if (past.length === depth && Object.is(at.state, state)) return true;
      past = past.slice(0, depth);
      present = carried({ ...at, state });
      last = "travel";
      notify();
      return true;
    },

    gestureOnTop: () => (past.length ? present.coalesceKey : undefined),

    trial(label, updater, without) {
      unmoved();
      const trial: NonNullable<Entry<T>["trial"]> = { dropped: [], redo: [] };
      const begun = resets;
      trying = trial;
      try {
        if (!store.edit(label, updater)) return () => undefined;
      } finally {
        trying = null;
      }
      return () => {
        unmoved();
        const all = [...past, present, ...future];
        const at = all.findIndex((e) => e.trial === trial);
        if (at < 0 && !(trial.gone && begun === resets)) return;
        trial.gone = false;
        const { map } = rewriting(without, false, false);
        // (the step before it, or it too, gone from a full history since: every state there is stays, without what it did)
        const oldest = at <= 0;
        const since = all.slice(oldest ? 0 : at + 1).map(map);
        const rows = [...trial.dropped, ...all.slice(0, oldest ? 0 : at), ...since, ...trial.redo].map((e) => (e.trial === trial ? { ...e, trial: undefined } : e));
        const [now, was] = [past.length, present.state];
        const here = trial.dropped.length + (!oldest && now >= at ? now - 1 : now);
        past = rows.slice(0, here);
        present = rows[here];
        future = rows.slice(here + 1);
        if (!oldest && now === at) {
          // (its own state left for the one before it)
          present = carried(present);
          travelled = true;
          last = "travel";
        } else if (!Object.is(present.state, was)) {
          travelled = false;
          last = "amend";
        }
        notify();
      };
    },

    peek(to) {
      const n = to === "undo" ? -1 : to === "redo" ? 1 : Math.trunc(to);
      if (n < 0) return past[past.length + n]?.state;
      return n > 0 ? future[n - 1]?.state : undefined;
    },

    steps() {
      const step = (e: Entry<T>): HistoryStep => (e.by != null ? { label: e.label, by: e.by } : { label: e.label });
      // (the state undo would leave is the step's before it: the first state, opened, is no step to take back)
      const back = past.length ? [present, ...past.slice(1).reverse()].map(step) : [];
      return { back, forward: future.map(step) };
    },

    travel(n) {
      unmoved();
      const k = Math.abs(Math.trunc(n));
      if (!k || (n < 0 ? past.length : future.length) < k) return false;
      if (!stays(n < 0 ? past[past.length - k].state : future[k - 1].state)) return false;
      if (n < 0) {
        const moved = past.splice(past.length - k);
        future = [...moved.slice(1), present, ...future];
        present = carried(moved[0]);
      } else {
        const moved = future.splice(0, k);
        past.push(present, ...moved.slice(0, -1));
        present = carried(moved[k - 1]);
      }
      travelled = true;
      last = "travel";
      notify();
      return true;
    },

    redo() {
      unmoved();
      if (!stays(future[0]?.state)) return false;
      const next = future.shift();
      if (!next) return false;
      past.push(present);
      present = carried(next);
      travelled = true;
      last = "travel";
      notify();
      return true;
    },

    reset(state, label = "open") {
      unmoved();
      past = [];
      future = [];
      resets++;
      present = { state, label, at: now() };
      savedState = state;
      // (a history begun anew: its count from the state put in)
      most = onward ? onward.of(state) : 0;
      travelled = false;
      last = "reset";
      notify();
    },

    amend(updater, meta = {}) {
      const was = present.state;
      if (same && !meta.learnt && refused(updater(was), "amend")) return;
      const { next, map: mapped } = rewriting(updater, true, !meta.unsaved);
      // (what is to be kept at the next save, and is no mere finding, leaves nothing only opened)
      const map = !meta.unsaved || meta.learnt ? mapped : (e: Entry<T>) => (Object.is(next(e.state), e.state) ? mapped(e) : { ...mapped(e), opened: undefined });
      past = past.map(map);
      future = future.map(map);
      present = map(present);
      reached(present.state);
      // (the saved state amended too - but not with what is not saved yet, nor once it has become another by that: nothing comes back to it)
      if (!meta.unsaved && amendOf(savedState)?.quiet !== false) savedState = next(savedState);
      if (!Object.is(present.state, was)) {
        travelled = false;
        last = "amend";
        notify();
      }
    },

    markSaved(state) {
      savedState = quietlyAmended(state ?? present.state);
      // (what a file opened left is no longer what is kept of it: the document has a file of its own)
      for (const e of [...past, present, ...future]) e.opened = undefined;
      notify();
    },

    markOpened() {
      present = { ...present, opened: true };
      notify();
    },

    markBehind(yes) {
      if (behind === yes) return;
      behind = yes;
      notify();
    },

    saved: () => savedState,

    travelled: () => travelled,
    lastChange: () => last,
    editsMade: () => madeEdits,

    fork: () => createDocument(lifted(present.state), options),

    named(label, state) {
      if (!past.length || !Object.is(present.state, state)) return false;
      present = { ...present, label };
      return true;
    },

    history() {
      return {
        undoDepth: past.length,
        redoDepth: future.length,
        // The label of a step describes the edit that produced it: undo takes
        // back the present one, redo puts back the first future one.
        undoLabel: past.length > 0 ? present.label : undefined,
        redoLabel: future.length > 0 ? future[0].label : undefined,
        ...(past.length > 0 && present.by != null ? { undoBy: present.by } : {}),
        ...(future.length > 0 && future[0].by != null ? { redoBy: future[0].by } : {}),
        dirty: behind || (!present.opened && !Object.is(present.state, savedState)),
        ...(behind ? { behind } : {}),
      };
    },
  };
  return store;
}
