import type { EditorStore } from "../store";
import { DOUBLE_CLICK_MS, FREE_MS, MOV_PX } from "../constants";
import { putIcon } from "../utils/quickAddPut";
import { drawnArrowPoint } from "../../../../lib/chem/reactionScheme";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/**
 * An arrow drawn from Quick Add (docs/EDITOR-2D.md, *Arrows*), begun by a
 * press on its icon, from where Quick Add was opened: led by a drag from
 * that press to where its point goes - its direction in steps of 15
 * degrees, level and upright among them, as a bond's is, until a pause
 * lets it follow the pointer freely (lib/chem/reactionScheme
 * `drawnArrowPoint`) - and put on the page as one step. A press let go where it was puts one as long as an
 * arrow is made, pointing right; Escape lets it go.
 */
export function arrowFrom(
  store: EditorStore,
  press: { pointerId: number; clientX: number; clientY: number },
  start: Pt,
  /** Where a point in the window is on the page; null off the canvas. */
  toPage: (clientX: number, clientY: number) => Pt | null,
): void {
  const host = hostOf(store);
  const sx = press.clientX;
  const sy = press.clientY;
  let started = false;
  let last: { x: number; y: number } | null = null;
  let free = false;
  let pause: number | null = null;
  // (the drag is the arrow's, not the view's)
  store.getState().beginPanHold(press.pointerId);
  const pointTo = (): Pt | null => {
    if (!last) return null;
    const p = toPage(last.x, last.y);
    if (!p) return null;
    return drawnArrowPoint(start, p, free);
  };
  const draft = () => {
    const to = pointTo();
    if (to) store.getState().setArrowDraft({ from: start, to });
  };
  const stop = () => {
    if (pause != null) window.clearTimeout(pause);
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    host.removeEventListener("keydown", onKey, true);
    };
  const onMove = (ev: PointerEvent) => {
    last = { x: ev.clientX, y: ev.clientY };
    if (!started) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOV_PX) return;
      started = true;
    }
    draft();
    // (a pause lets go of the steps, as a bond's does)
    if (pause != null) window.clearTimeout(pause);
    pause = window.setTimeout(() => {
      free = true;
      draft();
    }, FREE_MS);
  };
  const onUp = (ev: PointerEvent) => {
    stop();
    const st = store.getState();
    st.endPanHold(ev.pointerId);
    st.setArrowDraft(null);
    st.suppressDoubleClick(DOUBLE_CLICK_MS);
    if (!started) {
      // (a click: one as an arrow is made, where Quick Add was - put as each of its icons is: utils/quickAddPut)
      putIcon(store, "arrow", start);
      return;
    }
    last = { x: ev.clientX, y: ev.clientY };
    const to = pointTo();
    if (to && Math.hypot(to.x - start.x, to.y - start.y) > 0) st.addArrowBetween(start, to);
  };
  // (Escape lets it go)
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") {
      ev.stopPropagation();
      ev.preventDefault();
      stop();
      const st = store.getState();
      st.endPanHold(press.pointerId);
      st.setArrowDraft(null);
      return;
    }
  };
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", onUp, true);
  host.addEventListener("keydown", onKey, true);
}
