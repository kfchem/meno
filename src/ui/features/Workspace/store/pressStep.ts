import { amendedState, type DocumentStore } from "../../../../lib/doc/document";
import { swallowRelease } from "../utils/press";
import { beganOnPage } from "../components/pageTouches";
import { viewPanning } from "../components/viewGoal";
import type { WorkspaceDocument } from "../document";
import { framesAcross } from "./frameJournal";
import { releaseHeldPresses } from "./gesture";
import { turnsAcross } from "./turnJournal";

/**
 * The step a press on the page makes, whatever it is on: a drag goes back
 * by Escape and by undo, and a press that changed nothing leaves no step -
 * one rule for every kind of thing, by what the history holds, so that a
 * drag need not have an Escape of its own. One that has (a selection
 * dragged, a bond drawn, a shape sized) hears it first, on the window, and
 * this one then finds nothing to do.
 */
export type PressStep = {
  /**
   * The drag under way let go of: its press ended, each drag by its own
   * `pointerup`, and the step it made taken back, nothing left to redo;
   * the button still down does nothing more. False, and nothing done,
   * where no press on the page has made a step.
   */
  letGo: () => boolean;
  off: () => void;
};

/** A press on the page held: its pointer, and the document as it came down. */
type Pressed = { id: number; state: WorkspaceDocument };

/**
 * The presses on the page watched, for `doc`. `win`: the window; `page`,
 * its document, where a press is noted and Escape heard after all that hear
 * them on the window, and before anything on the page. `quiet`: while it
 * says so - in a talk, where Escape ends the talk - Escape is let be.
 */
export function watchPressSteps(
  doc: DocumentStore<WorkspaceDocument>,
  { win = window, page = document, quiet = () => false, onPage = beganOnPage, release = releaseHeldPresses }: {
    win?: EventTarget;
    page?: EventTarget;
    quiet?: () => boolean;
    onPage?: (target: EventTarget | null) => boolean;
    release?: () => void;
  } = {},
): PressStep {
  let pressed: Pressed | null = null;
  // the key of the gesture's step on top, made straight from `state`: a run's result come in meanwhile is no press's, nor is a step
  // of before put back by redo with the button down - it is the chemist's, and taken back as the press's own it would be gone for good
  const stepFrom = (state: WorkspaceDocument) => {
    const key = doc.gestureOnTop();
    return key != null && !doc.travelled() && doc.peek("undo") === amendedState(state) ? key : null;
  };
  const letGo = () => {
    // (the view dragged makes no step: one on top then came in by itself)
    const key = pressed && !viewPanning() ? stepFrom(pressed.state) : null;
    if (!pressed || key == null) return false;
    const { state } = pressed;
    const depth = doc.history().undoDepth - 1;
    pressed = null;
    release();
    // (its end may have gone on with the step, or made one more)
    if (doc.gestureOnTop() === key) doc.drop(key);
    else doc.takeBackTo(depth, amendedState(state));
    swallowRelease(win);
    return true;
  };
  const onDown = (ev: Event) => {
    const e = ev as PointerEvent;
    // (another finger beside the one held is no press of its own; a first one is, whatever was heard of the last)
    if (pressed && pressed.id !== e.pointerId && !e.isPrimary) return;
    pressed = onPage(e.target) ? { id: e.pointerId, state: doc.getState() } : null;
  };
  const onEnd = (ev: Event) => {
    if (!pressed || (ev as PointerEvent).pointerId !== pressed.id) return;
    const { state } = pressed;
    pressed = null;
    // (once all have heard the release, and the click that comes of it)
    setTimeout(() => {
      const key = stepFrom(state);
      if (key != null && changedNothing(doc, amendedState(state), doc.getState())) doc.drop(key);
    }, 0);
  };
  const onKey = (ev: Event) => {
    const e = ev as KeyboardEvent;
    if (e.key !== "Escape" || e.isComposing || quiet() || !letGo()) return;
    // (taken: the selection, and the column, are left)
    e.preventDefault();
    e.stopPropagation();
  };
  page.addEventListener("pointerdown", onDown, { capture: true });
  page.addEventListener("keydown", onKey, { capture: true });
  win.addEventListener("pointerup", onEnd, { capture: true });
  win.addEventListener("pointercancel", onEnd, { capture: true });
  return {
    letGo,
    off: () => {
      page.removeEventListener("pointerdown", onDown, { capture: true });
      page.removeEventListener("keydown", onKey, { capture: true });
      win.removeEventListener("pointerup", onEnd, { capture: true });
      win.removeEventListener("pointercancel", onEnd, { capture: true });
    },
  };
}

/** Whether a step from `was` to `now` changed nothing a chemist sees: the page as it was, and no turn or frame of a molecule in 3D that goes with the step. */
function changedNothing(doc: object, was: WorkspaceDocument, now: WorkspaceDocument): boolean {
  return samePage(was, now) && !turnsAcross(doc, was, now) && !framesAcross(doc, was, now);
}

/** Two states of a page, the same but for the ids given out (`nextId`, `nextArrowId`): a part made and taken away again leaves only those. */
export function samePage(a: WorkspaceDocument, b: WorkspaceDocument): boolean {
  const count = (key: string) => /^next[A-Z]\w*$|^nextId$/.test(key);
  return sameParts(a, b, count);
}

/** The same value, or the same all the way down - what is not there and what is undefined alike, a number to within its rounding. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && a.length !== (b as unknown[]).length) return false;
  return sameParts(a, b);
}

function sameParts(a: object, b: object, but: (key: string) => boolean = () => false): boolean {
  const [x, y] = [a, b] as Record<string, unknown>[];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => but(key) || same(x[key], y[key]));
}
