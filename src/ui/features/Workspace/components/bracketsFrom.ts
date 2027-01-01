import type { EditorStore } from "../store";
import type { Sel } from "../store/types";
import { DOUBLE_CLICK_MS, FREE_MS, MOV_PX } from "../constants";
import { drawnShape } from "../../../../lib/chem/shapes";
import { bracketsPlaces, freeBox, linesOf, type BracketsPlace } from "../utils/bracketsSnap";
import { markKey } from "../utils/markPlaces";
import { traceEndedBy } from "../utils/press";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/**
 * A pair of brackets taken from its icon in Quick Add (docs/PRESENTING.md,
 * *Brackets*): it comes along under the pointer - by a drag from the icon,
 * or, the button let go there, with the button up until a click puts it
 * down - and goes round what is selected - or was, until the double-click
 * that opened Quick Add let it go - or round a structure, as the
 * pointer comes on it, off it again where the pointer holds still a moment.
 * With the button up, a drag on the page draws it out from where it was
 * pressed. Put down, it is selected; Escape, or the right button, lets it go.
 */
export function bracketsFrom(
  store: EditorStore,
  press: { pointerId: number; clientX: number; clientY: number },
  /** Where a point in the window is on the page; null off the canvas. */
  toPage: (clientX: number, clientY: number) => Pt | null,
  /** What was selected until Quick Add was opened (store `quickAdd.had`). */
  had?: Pick<Sel, "atoms" | "bonds">,
): void {
  const host = hostOf(store);
  const now = store.getState();
  const placeAt = bracketsPlaces(had && !now.sel.atoms.size && !now.sel.bonds.size ? { ...now, sel: had } : now);
  let last = { x: press.clientX, y: press.clientY };
  let started = false;
  let traced: { at: number; x: number; y: number; moved: boolean } | null = null;
  // (a press on the page with the button up before: where, and whether it draws the pair out)
  let pressed: { x: number; y: number; from: Pt; draws: boolean } | null = null;
  let place: BracketsPlace | null = null;
  /** The place the pointer held still on, let go of until it is off it. */
  let freed: string | null = null;
  let resting = 0;
  store.getState().beginPanHold(press.pointerId);

  const show = () => {
    const p = toPage(last.x, last.y);
    if (!p) return;
    const drawn = pressed?.draws ? drawnShape("brackets", pressed.from, p) : null;
    const under = drawn ? null : placeAt(p);
    if (under?.key !== freed) freed = null;
    place = under && under.key !== freed ? under : null;
    const box = place?.box ?? drawn ?? freeBox(p);
    store.getState().setShapeDraft({ kind: "brackets", from: { x: box.x0, y: box.y0 }, to: { x: box.x1, y: box.y1 }, even: false, pair: { lines: place?.lines ?? linesOf(box), key: place?.key ?? "free" } });
  };
  const rest = () => {
    window.clearTimeout(resting);
    resting = window.setTimeout(() => {
      if (!place) return;
      freed = place.key;
      show();
    }, FREE_MS);
  };
  const swallow = (ev: Event) => {
    ev.stopPropagation();
    ev.preventDefault();
  };
  const stop = () => {
    window.clearTimeout(resting);
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onCancel, true);
    window.removeEventListener("pointerdown", onDown, true);
    host.removeEventListener("keydown", onKey, true);
  };
  const finish = (keep: boolean) => {
    stop();
    const st = store.getState();
    const d = st.shapeDraft;
    st.setShapeDraft(null);
    st.endPanHold(press.pointerId);
    st.suppressDoubleClick(DOUBLE_CLICK_MS);
    if (!keep || !d) return;
    if (place?.kind === "unit") {
      const id = st.bracketUnit(place.ids);
      if (id == null) return;
      st.clearSel();
      store.getState().selectMarkAlone(markKey({ unit: id }));
      return;
    }
    const id = st.addShape({ kind: "brackets", x0: d.from.x, y0: d.from.y, x1: d.to.x, y1: d.to.y, ...(place ? { around: [...place.ids] } : {}) });
    if (id == null) return;
    st.clearSel();
    st.selectShapes([id]);
  };
  const onMove = (ev: PointerEvent) => {
    const from = pressed ?? traced ?? { x: press.clientX, y: press.clientY };
    const far = Math.hypot(ev.clientX - from.x, ev.clientY - from.y) >= MOV_PX;
    if (traced && far) traced.moved = true;
    if (pressed && far && !place) pressed.draws = true;
    if (!started && !far) return;
    started = true;
    last = { x: ev.clientX, y: ev.clientY };
    show();
    rest();
  };
  /** The click that ends a press swallowed with it. */
  const swallowClick = () => {
    for (const type of ["click", "contextmenu"]) window.addEventListener(type, swallow, { capture: true, once: true });
    window.setTimeout(() => {
      for (const type of ["click", "contextmenu"]) window.removeEventListener(type, swallow, { capture: true });
    }, 400);
  };
  const onUp = (ev: PointerEvent) => {
    last = { x: ev.clientX, y: ev.clientY };
    if (pressed) {
      swallow(ev);
      show();
      finish(true);
      return;
    }
    if (traced) return;
    store.getState().endPanHold(ev.pointerId);
    if (started) {
      show();
      finish(true);
      return;
    }
    // (let go where it was pressed: it comes along with the button up, from here)
    started = true;
    traced = { at: performance.now(), x: ev.clientX, y: ev.clientY, moved: false };
    window.addEventListener("pointerdown", onDown, true);
    show();
  };
  const onDown = (ev: PointerEvent) => {
    swallow(ev);
    swallowClick();
    const does = traceEndedBy(ev.button, performance.now() - traced!.at, traced!.moved, DOUBLE_CLICK_MS);
    if (does === "second click") {
      store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
      return;
    }
    last = { x: ev.clientX, y: ev.clientY };
    const p = toPage(ev.clientX, ev.clientY);
    if (does !== "end" || !p) return finish(false);
    show();
    pressed = { x: ev.clientX, y: ev.clientY, from: p, draws: false };
  };
  const onCancel = () => finish(false);
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    swallow(ev);
    finish(false);
  };
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onCancel, true);
  host.addEventListener("keydown", onKey, true);
}
