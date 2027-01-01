import type { EditorStore } from "../store";
import type { MarkPlaces, WorkspaceDocument } from "../document";
import { styleOf } from "../../../../lib/chem/style";
import { DURATION, easeOut } from "../../../theme/motion";
import { setMovedByKeys } from "../components/buttonHeld";
import { selectionCarried, selectionMoving } from "./dragSelection";
import { lineUpOf, type LineUpWay } from "./lineUp";
import { hostOf } from "../../../../lib/page/host";

/** How long things take to where they are lined up, in ms: as long as the drawing takes to go anywhere. */
export const LINE_UP_MS = DURATION.move * 1000;

/** What ends the move under way at once, everything in its place: none, with none under way. */
let finish: (() => void) | null = null;

/** Whether things are on their way to where they are lined up. */
export const liningUp = (): boolean => finish != null;

/**
 * The selection lined up `way` (./lineUp): all of it goes to its place together, a frame at a time and each frame an edit of one undo
 * step - as a drag's are, and as what a copy is dragged of goes back (./dragSelection) - so that a picture, words and a molecule in 3D
 * go as the drawing does, on one clock. Then the frames are settled, as after a drag. A key or a press before that puts everything in
 * its place first: what it does, it does to the page as it will be. Nothing to move, nothing is done, and there is no step. `then`:
 * done, as all of it is in its place and at rest.
 */
export function lineUp(store: EditorStore, way: LineUpWay, then?: () => void): void {
  finish?.();
  const st = store.getState();
  const plan = lineUpOf(st, styleOf(st.docStyle));
  if (!plan || plan.ways.find((w) => w.way === way)?.on !== false) return;
  goTogether(store, `line-up-${performance.now()}`, plan.by(way).map(({ only, by }) => ({ by, of: selectionCarried(only) })), st.writing(), then);
}

/**
 * Each of `going` - what a move carries (`selectionCarried`) - taken `by` as far, all of them together on one clock, as `lineUp` says:
 * edits of the one step `gesture` names. `framed`: the page as it was before the step, for the frames settled after it.
 */
export function goTogether(store: EditorStore, gesture: string, going: readonly { by: { x: number; y: number }; of: ReturnType<typeof selectionCarried> }[], framed: WorkspaceDocument, then?: () => void): void {
  const host = hostOf(store);
  finish?.();
  const put = (e: number) => {
    const at = going.map(({ by, of }) => of.at(by.x * e, by.y * e));
    store.getState().moveAtoms(at.flatMap((p) => p.atoms), gesture, together(at.map((p) => p.marks)));
  };
  const settle = () => {
    put(1);
    store.getState().settleMove(gesture, going.flatMap(({ of }) => [...of.atoms]));
  };
  if (typeof window === "undefined" || !window.requestAnimationFrame) {
    settle();
    store.getState().settleFrames(framed);
    return then?.();
  }
  // (what moves is drawn where it is put, at once: each kind's own way of going over to a new place would lag behind)
  const following = (on: boolean) => {
    selectionMoving.active = on;
    setMovedByKeys(on);
  };
  const start = performance.now();
  let frame = 0;
  let there = false;
  const end = () => {
    window.cancelAnimationFrame(frame);
    host.removeEventListener("keydown", end, true);
    window.removeEventListener("pointerdown", end, true);
    finish = null;
    if (!there) settle();
    following(false);
    store.getState().settleFrames(framed);
    then?.();
  };
  const step = () => {
    const e = easeOut(Math.min(1, (performance.now() - start) / LINE_UP_MS));
    if (e < 1) {
      put(e);
      frame = window.requestAnimationFrame(step);
      return;
    }
    settle();
    there = true;
    // (its last place drawn before anything goes over to a place of its own again: ./arrowMove)
    frame = window.requestAnimationFrame(() => (frame = window.requestAnimationFrame(end)));
  };
  finish = end;
  following(true);
  host.addEventListener("keydown", end, true);
  window.addEventListener("pointerdown", end, true);
  frame = window.requestAnimationFrame(step);
}

/** The places of several things put as one. */
export function together(all: readonly MarkPlaces[]): MarkPlaces {
  const out: Record<string, unknown[]> = {};
  for (const p of all) for (const [k, v] of Object.entries(p)) if (Array.isArray(v) && v.length) (out[k] ??= []).push(...v);
  return out as MarkPlaces;
}
