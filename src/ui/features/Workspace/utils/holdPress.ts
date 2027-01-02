import type { EditorStore } from "../store";
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { holdsWith, longPressMs } from "../longPress";
import { dragSelection } from "./dragSelection";
import { onChord } from "./press";
import { groupOf, others, type HeldThing } from "./smartSelect";
import { hostOf } from "../../../../lib/page/host";

/**
 * A long press on a thing of the page (docs/EDITOR-2D.md, *A long press*):
 * held still for as long as Settings says, it takes the thing with what
 * belongs to it (utils/smartSelect, store `holdSelect`) - or, all of that
 * selected already, keeps the selection - and a drag from there moves the
 * selection. Its light spreads over what it took from then on
 * (HeldGroup2D), nothing shown before. None with a key held (longPress `holdsWith`), nor once
 * another button joins the press.
 */

type Pt = { x: number; y: number };
/** A press: where on the screen, its pointer, and the keys held. */
export type HeldPress = { clientX: number; clientY: number; pointerId?: number; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };

/**
 * The light of a press on `p` once it is a long press (`longPressDone`,
 * HeldGroup2D): over what it takes, spreading from where it is pressed - all but `p` itself,
 * where that lights itself (`others`). Returns the end of the press, let
 * go before then: no light; none where there is nothing to take.
 */
export function holdLight(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, press: HeldPress, p: HeldThing, but = false): () => void {
  const st = store.getState();
  const g = groupOf(st, p);
  if (!g) return () => {};
  const mine = { start: performance.now(), group: { from: toWorld(press.clientX, press.clientY), of: but ? others(g, p) : g } };
  st.setPressHold(mine);
  return () => {
    if (store.getState().pressHold === mine) store.getState().setPressHold(null);
  };
}

/**
 * A long press watched for on `p`, pressed by `press`. As the time comes,
 * `take` says whether the press is still the hold's - and lets go of the
 * kind's own listening for it where it is; then the thing is taken and the
 * selection dragged from the press (utils/dragSelection), its release no
 * click (`done` told as it ends). `lit`: the light over all the group, over
 * all but the thing pressed (one that lights itself as it is held), or none.
 * `still`: whether the press is still on the thing as the time comes - not
 * where the view has moved under it. `chord`: told should another button
 * join the press. Returns the end of the watching - the press moved or let
 * go first - and then there is no light.
 */
export function watchHold(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  press: HeldPress,
  p: HeldThing,
  take: () => boolean,
  opts: { done?: (up: PointerEvent) => void; lit?: "all" | "others" | "none"; still?: () => boolean; chord?: () => void } = {},
): () => void {
  if (!holdsWith(press) || !groupOf(store.getState(), p)) return () => {};
  const unlight = opts.lit === "none" ? () => {} : holdLight(store, toWorld, press, p, opts.lit === "others");
  let over = false;
  let offChord = () => {};
  const end = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    offChord();
    unlight();
  };
  const timer = setTimeout(() => {
    if (over) return;
    const still = !opts.still || opts.still();
    if (still && opts.lit !== "none") store.getState().longPressDone();
    end();
    if (!still || !take()) return;
    store.getState().holdSelect(p);
    dragSelection(store, toWorld, { x: press.clientX, y: press.clientY }, (up) => {
      const s = store.getState();
      s.endPanHold(up.pointerId);
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      opts.done?.(up);
    });
  }, longPressMs());
  // (another button pressed with it: no long press - utils/press#onChord)
  offChord = onChord(1, () => {
    end();
    opts.chord?.();
  });
  return end;
}

/**
 * A press on `p` watched until it is one of three: moved past a click's
 * wobble first - `moved`, told of that move as the window first hears it
 * (in its capture phase), so that a drag begun there hears the same move
 * too; let go first - `click`; or held still long enough (`watchHold`).
 * Lost - the pointer taken away, the window left, another button - it is
 * nothing. Returns the end of the watching.
 */
export function holdOrMove(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  press: HeldPress,
  p: HeldThing,
  then: { moved: (first: PointerEvent) => void; click: (up: PointerEvent) => void },
  opts: { lit?: "all" | "others" | "none"; still?: () => boolean } = {},
): () => void {
  const host = hostOf(store);
  const onMove = (m: PointerEvent) => {
    if (Math.hypot(m.clientX - press.clientX, m.clientY - press.clientY) < MOV_PX) return;
    end();
    then.moved(m);
  };
  const onUp = (u: PointerEvent) => {
    end();
    then.click(u);
  };
  const lost = () => end();
  const unlisten = () => {
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", lost, true);
    host.removeEventListener("blur", lost);
  };
  const stopHold = watchHold(
    store,
    toWorld,
    press,
    p,
    () => {
      unlisten();
      return true;
    },
    { ...opts, chord: lost },
  );
  const end = () => {
    unlisten();
    stopHold();
  };
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", lost, true);
  host.addEventListener("blur", lost);
  return end;
}
