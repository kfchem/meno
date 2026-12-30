/**
 * The step after each change of the drawing (foundation part 15, phase 2; docs/EDITOR-2D.md, *When an edit changes a configuration*): the
 * drawing as it was after the last change compared with the drawing now (./changes), and each change of configuration said by its
 * structure's mark at its top right (`configurationNotes`, utils/configurationNotes, components/FigureNotes2D) - its descriptors worked out
 * off the drawing's thread (chem/cipRun) - while the structure is as the change left it.
 *
 * - Once a change is done: never while a gesture is still going (a drag says it once, as it ends), and never for undo or redo, which give
 *   back a drawing and its configuration as they were.
 * - What the structures the change touched state is kept at once, in the change's own step - a gesture's once it ends - so that no
 *   reader of what is kept takes it from before the change; the notes are said in a moment the page is idle after the change has been
 *   drawn, their descriptors asked of the CIP off the drawing's thread.
 * - The gap Clean-up laid at a crossing goes in the same step where the change turned or opened a centre there - a gap that was there before the
 *   step, never one the step brought with a structure put down (chem/crossings `gapsLetGo`).
 * - Dropped where the drawing has changed again by the time the descriptors come.
 * - Each note tied to its whole structure as the change left it (utils/tiedSaying): out of sight once an undo takes the change back or
 *   the structure is edited again, back as an undo or a redo brings that drawing back; all let go for a drawing put in anew.
 * - Nothing said of a unit the chemist changed by turning a stereo bond of its own, and nothing else there (./changes `turnedByHand`):
 *   its label shows it; the step keeps the action's own name where nothing else is said.
 * - Nothing said of a change the chemist's own gesture makes on purpose (`OWN_TURNS`: a chair pair's junction changed by a drop, a projection's two groups changed places).
 * - A change made by one of Meno's own moves (Clean-up, Turn over, Rotate...) is no change the move should make: it is said as that
 *   move's, and logged for a bug report. But a ring drawn with no depth is read by the way it lies on the page, so any turn, the chemist's
 *   or Turn over, may have it read as drawn in perspective: said in one line (./ringsTurned), no fault, and the step keeps its name.
 */
import type { DocumentStore } from "../../../../lib/doc";
import type { WorkspaceDocument } from "../document";
import type { EditorStore } from "../store";
import { gestureUnderWay } from "../store/gesture";
import type { Model } from "../store/types";
import { atomNamesAsked, cipMarksAsked } from "../chem/cipRun";
import type { CipMarks } from "../chem/cipMarks";
import { changeWords, changesAgainstKept, partsTouched, unitAtoms, type ConfigurationChange } from "./changes";
import { marksOnly } from "./kept";
import { isKept, keptAfter, tellWatched } from "./keptAhead";
import { readingAhead } from "./readings";
import { notesAfter, tiedToStructures, type NotesSeen } from "../utils/configurationNotes";
import { stepsInTurns, type Steps } from "../utils/inTurns";
import { onceStill } from "../utils/pageMoving";

/**
 * Meno's own moves, by the name of the step each makes (docs/EDITOR-2D.md): each keeps every configuration as it was, and says so where it
 * did not.
 */
export const MENO_MOVES: Readonly<Record<string, string>> = {
  "clean up": "Clean-up",
  "draw flat": "Draw flat",
  "turn over": "Turn over",
  "turn selection": "Rotate",
  "expand abbreviation": "Expand",
  "show as abbreviation": "Contract",
  "gather into a stack": "Stack",
};

/**
 * The chemist's own gestures that turn a configuration on purpose, by the name of the step each makes: nothing is said of what they
 * changed (the drop of a chair pair's junction group onto the other ring's bond, which turns that ring-fusion atom; a projection's two groups changing places: the drawing shows it).
 */
export const OWN_TURNS: ReadonlySet<string> = new Set(["change ring junction", "swap groups"]);

/** The descriptor of each unit, by "centre-<id>" or "bond-<id>", in `marks` (chem/cipMarks): R, S, E, Z, Ra... */
function descriptor(marks: CipMarks, model: Model, change: ConfigurationChange): string | undefined {
  if (change.unit.kind === "centre") return marks.centres.get(change.unit.at);
  const [p, q] = change.unit.at;
  const bond = model.bonds.find((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p));
  return bond ? marks.doubleBonds.get(bond.id) : undefined;
}

/** What to ask the CIP of a drawing for the units given: their atoms, and the bonds between a double bond's or an axis's two ends. */
function unitsAsked(model: Model, changes: readonly ConfigurationChange[]): { atoms: number[]; bonds: number[] } {
  const atoms = new Set(model.atoms.map((a) => a.id));
  const centres = changes.filter((c) => c.unit.kind === "centre").map((c) => c.unit.at as number).filter((id) => atoms.has(id));
  const bonds = changes.flatMap((c) => {
    if (c.unit.kind === "centre") return [];
    const [p, q] = c.unit.at;
    const b = model.bonds.find((x) => (x.a === p && x.b === q) || (x.a === q && x.b === p));
    return b ? [b.id] : [];
  });
  return { atoms: centres, bonds };
}

/**
 * The notes of `changes` from `before` to `after`, in words: each unit's descriptors asked of the CIP for both drawings (`ask`), its atoms'
 * names in their own molecule (`name`: configuration/names), `by` naming Meno's move that made them; with each, its unit's atoms (none
 * for a unit not all of whose atoms are in `after`).
 */
export async function notesOf(
  before: Model,
  after: Model,
  changes: readonly ConfigurationChange[],
  by: string | undefined,
  ask: typeof cipMarksAsked = cipMarksAsked,
  name: typeof atomNamesAsked = atomNamesAsked,
  signal?: AbortSignal,
): Promise<{ text: string; atoms: number[]; rings?: true }[]> {
  // (a mirror image, and a ring read by the way it lies, are said with no atom's name and no descriptor)
  const byName = changes.filter((c) => c.how !== "mirror" && !c.rings);
  const named = byName.length > 0;
  const ids = [...new Set(byName.flatMap((c) => unitAtoms(c.unit)))].filter((id) => after.atoms.some((a) => a.id === id));
  // (each drawing's descriptors as its marks say them, what it keeps set aside: a note says what the marks turned to, against what was
  //  kept, and the CIP, given a drawing that keeps, takes what is kept - chem/identityOf)
  const [was, now, names] = named
    ? await Promise.all([ask(marksOnly(before), unitsAsked(before, changes), signal), ask(marksOnly(after), unitsAsked(after, changes), signal), name(after, ids, signal).catch(() => undefined)])
    : [null, null, undefined];
  const present = new Set(after.atoms.map((a) => a.id));
  return changes.flatMap((c) => {
    const atoms = unitAtoms(c.unit);
    if (!atoms.every((id) => present.has(id))) return [];
    const label = { was: was ? descriptor(was, before, c) : undefined, now: now ? descriptor(now, after, c) : undefined };
    return [{ text: changeWords(after, c, label, by, names), atoms, ...(c.rings ? { rings: true as const } : {}) }];
  });
}

let nextNote = 1;

/**
 * How many notes are kept, the latest: those out of sight among them for an undo or a redo to bring back - an older one's drawing has
 * long been edited away.
 */
export const NOTES_KEPT = 100;

/**
 * From so many atoms on the page the look after a change is made ready in turns, once nothing on the page is on its way: hundreds of
 * structures read in one go stood in the way of the move they made. Fewer are looked at in one go.
 */
export const LOOK_IN_TURNS = 150;

/** The longest the step after a change waits for the page to be idle, in milliseconds. */
const IDLE_WITHIN_MS = 400;

/**
 * Watches `doc` and `store` for the step after each change (see the file's header); `ask` the CIP (tests give their own). Its end: what
 * stops it.
 */
export function watchConfiguration(store: EditorStore, doc: DocumentStore<WorkspaceDocument>, ask: typeof cipMarksAsked = cipMarksAsked): () => void {
  /** A step made since the last look: its drawing before and after, its name, the document it came to, and the state its undo goes back to. */
  type Step = { before: Model; after: Model; label: string | undefined; state: WorkspaceDocument; undoTo: WorkspaceDocument | undefined; kept: boolean };
  let stable: Model = doc.getState().model;
  let steps: Step[] = [];
  let waiting = false;
  // (what is kept being written: no change of the chemist's to look at)
  let keeping = false;
  let timer: (() => void) | null = null;
  // (what a note is being worded for, left as the drawing changes again: what it would say is gone with it)
  let wording = new AbortController();
  // (each note as last looked at: utils/configurationNotes `notesAfter`)
  const seen: NotesSeen = new Map();
  /** The notes brought up to the drawing as it now is (`travelled`: gone back or forward to): each said while its structure is as it was said of. */
  const notesNow = (travelled: boolean) => {
    const notes = store.getState().configurationNotes;
    const next = notesAfter(notes, doc.getState().model, seen, travelled);
    if (next !== notes) store.setState({ configurationNotes: next });
  };
  /**
   * What the structures a step touched state now, kept on their atoms and bonds - at once, in the step itself (`joinTop`), so that undo
   * takes it back with the drawing and no reader of what is kept takes it from before the change; not where there is no step - a file just
   * opened keeps it with the first change made to it. It asks no CIP.
   */
  const keepNow = (step: Step) => {
    if (step.kept || doc.getState() !== step.state || doc.history().undoDepth === 0) return;
    step.kept = true;
    // (made ready with it before it was put on the page: ./keptAhead)
    if (isKept(step.before, step.after)) return;
    const { model } = doc.getState();
    const now = keptAfter(step.before, model);
    if (now === model) return;
    keeping = true;
    try {
      // (joined to the step that made the change, a click's as much as a drag's: one undo takes back the change and what it keeps)
      doc.edit(step.label ?? "keep configuration", (d) => ({ ...d, model: now }), { joinTop: true, onto: step.state, states: true });
    } finally {
      keeping = false;
    }
    step.state = doc.getState();
    step.after = step.state.model;
  };
  /** What `run` will ask of every step made since the last look, read a structure at a time - and of those made meanwhile. */
  function* reading(): Steps<void> {
    for (let taken = steps, k = 0; steps === taken && k < taken.length; k++) {
      const { before, after, label } = taken[k];
      if (before === after || (label != null && OWN_TURNS.has(label))) continue;
      const parts = partsTouched(before, after);
      yield;
      if (!parts) continue;
      yield* readingAhead(parts.now);
      yield* readingAhead(parts.was);
    }
  }
  /** The look, at once - or, on a page of many atoms, once its move is over and what it reads is read in turns. */
  const look = () => {
    timer = null;
    if (gestureUnderWay(store.getState()) || doc.getState().model.atoms.length < LOOK_IN_TURNS) return run();
    let stopped = false;
    const still = onceStill(store, () => {
      // (read, or let go of as the watch ends)
      const read = stepsInTurns(reading(), { stopped: () => stopped });
      void read.then(() => !stopped && run());
    });
    // (already going, where nothing moved: `onceStill` calls at once)
    timer = () => {
      stopped = true;
      still();
    };
  };
  const run = () => {
    timer = null;
    if (gestureUnderWay(store.getState())) {
      waiting = true;
      return;
    }
    waiting = false;
    // (a step made and done within one gesture - a click's turn of a bond, made while the press holds the view - kept now, before it is
    //  compared: else what its structures keep stays as it was before it, and every reader of what is kept - R and S among them - with it)
    const top = steps[steps.length - 1];
    if (top) keepNow(top);
    const taken = steps;
    steps = [];
    if (!taken.length) return;
    // (each step on its own, against what is kept: what it did said as its own - a chemist's turn never taken for the Clean-up after it)
    // (the chemist's own turn of a stereo bond at a unit says nothing of it - its label shows it; a move of Meno's says all it changed)
    const found = taken.map((step) =>
      step.before === step.after || (step.label != null && OWN_TURNS.has(step.label)) ? null : changesAgainstKept(step.before, step.after, { byHand: !(step.label && MENO_MOVES[step.label]) }),
    );
    const last = taken[taken.length - 1];
    stable = last.after;
    const now = stable;
    // (a unit's change said once in a look: two steps against one thing kept wrongly say it once, by the first)
    const said = new Set<string>();
    taken.forEach((step, k) => {
      const changes = (found[k]?.changes ?? []).filter((c) => {
        const key = `${c.unit.kind}:${JSON.stringify(c.unit.at)}:${c.how}`;
        if (said.has(key)) return false;
        said.add(key);
        return true;
      });
      if (!changes.length) return;
      const by = step.label ? MENO_MOVES[step.label] : undefined;
      // (one of Meno's moves changed what the drawing states: never silent - said, and logged: ui/lib log `KNOWN`)
      if (by && changes.some((c) => !c.rings)) console.warn(`Meno: ${by} changed a configuration`);
      void notesOf(step.before, step.after, changes, by, ask, undefined, wording.signal).then(
        (notes) => {
          // (the drawing changed again meanwhile: what they say is gone with it)
          if (!notes.length || doc.getState().model !== now) return;
          // (the chemist's step named with what it did - "move atoms: C3: R, now S" - where it is still the step undo would take back; a
          //  move of Meno's keeps its own name)
          const naming = notes.filter((n) => !n.rings);
          if (!by && step.label && naming.length) doc.named(`${step.label}: ${naming.map((n) => n.text).join("; ")}`, step.state);
          // (each tied to its structure as its step left it: said by that structure's mark while it is so - not where a later step of
          //  the same look edited it again, until an undo of that one gives it back)
          const tied = tiedToStructures(notes, step.after).map((n) => ({ ...n, id: nextNote++ }));
          if (!tied.length) return;
          store.setState((st) => ({ configurationNotes: [...st.configurationNotes, ...tied].slice(-NOTES_KEPT) }));
          notesNow(false);
        },
        () => {},
      );
    });
  };
  // (in a moment the page is idle, where it has such moments - else after the next frame: never in the way of that frame, nor of what
  //  the chemist does next)
  const later = () => {
    if (timer != null) return;
    if (typeof requestIdleCallback === "function") {
      const asked = requestIdleCallback(look, { timeout: IDLE_WITHIN_MS });
      timer = () => cancelIdleCallback(asked);
    } else if (typeof requestAnimationFrame === "function") {
      let inner: ReturnType<typeof setTimeout> | null = null;
      const frame = requestAnimationFrame(() => (inner = setTimeout(look, 0)));
      timer = () => {
        cancelAnimationFrame(frame);
        if (inner != null) clearTimeout(inner);
      };
    } else {
      const asked = setTimeout(look, 0);
      timer = () => clearTimeout(asked);
    }
  };
  tellWatched(doc, true);
  const offDoc = doc.subscribe(() => {
    if (keeping) return;
    const state = doc.getState();
    // (undone or redone, a file opened, the history rewritten: the drawing as it now is, with nothing to say - only an edit is said; the
    //  notes said stay, each shown while its structure is as it was said of - but none of a drawing put in anew)
    const change = doc.lastChange();
    if (state.model !== stable) {
      wording.abort();
      wording = new AbortController();
    }
    if (change === "reset") {
      seen.clear();
      if (store.getState().configurationNotes.length) store.setState({ configurationNotes: [] });
    } else notesNow(change === "travel");
    if (change !== "edit") {
      stable = state.model;
      steps = [];
      return;
    }
    const top = steps[steps.length - 1];
    const was = top ? top.after : stable;
    if (state.model === was) return;
    const undoTo = doc.peek("undo");
    const label = doc.history().undoLabel;
    // (an edit gone on with - a drag's next frame: the same step, its drawing now this)
    if (top && top.undoTo === undoTo) Object.assign(top, { after: state.model, label, state, kept: false });
    else steps.push({ before: was, after: state.model, label, state, undoTo, kept: false });
    // (kept at once, wherever no gesture is going on - a drag keeps once, as it ends; said when the page is idle)
    if (!gestureUnderWay(store.getState())) keepNow(steps[steps.length - 1]);
    later();
  });
  // (a gesture ended: its step kept at once - whether or not the look was put off for it - and looked at when the page is idle)
  let under = gestureUnderWay(store.getState());
  const offStore = store.subscribe((st) => {
    const was = under;
    under = gestureUnderWay(st);
    if (under || (!was && !waiting)) return;
    const top = steps[steps.length - 1];
    if (top) keepNow(top);
    if (waiting) later();
  });
  return () => {
    tellWatched(doc, false);
    offDoc();
    offStore();
    wording.abort();
    timer?.();
  };
}
