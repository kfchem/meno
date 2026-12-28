import type { EditorStore } from "../store";
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { styleOf } from "../../../../lib/chem/style";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { NEW_TABLE, tableLaid, tableSet } from "../../../../lib/chem/tableWords";
import { wordsFontPx } from "../../../../lib/chem/captions";
import { editorLayoutOptions } from "../layoutOptions";
import { guideMove } from "../utils/guiding";
import { traceEndedBy } from "../utils/press";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };
type Keys = { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean };

/**
 * A table taken from its icon in Quick Add (docs/EDITOR-2D.md, *A table*):
 * three rows of three cells, coming along under the pointer by its middle -
 * by a drag from the icon, or, the button let go there, with the button up
 * until a click puts it down - and lined up with what is near it, as
 * anything moved is (utils/guiding; docs/PRESENTING.md, *Guides*). Put down,
 * it is one step, and is written in at once, the caret in its first cell;
 * Escape, or another button, lets it go - Escape once it is down too, as
 * long as there is no letter in it (`put`: ./CaptionTyping2D).
 */
export function tableFrom(
  store: EditorStore,
  press: { pointerId: number; clientX: number; clientY: number },
  /** Where a point in the window is on the page; null off the canvas. */
  toPage: (clientX: number, clientY: number) => Pt | null,
): void {
  const host = hostOf(store);
  const from = { x: press.clientX, y: press.clientY };
  const gone = (ev: { clientX: number; clientY: number }, p: Pt) => Math.hypot(ev.clientX - p.x, ev.clientY - p.y) >= MOV_PX;
  let phase: "led" | "carried" | "put" = "led";
  let started = false;
  // (when it began to be carried, where, and whether the pointer has gone anywhere since: utils/press#traceEndedBy)
  let traced = { at: 0, x: 0, y: 0, moved: false };
  let last: { clientX: number; clientY: number } | null = null;
  /** Its middle as it came onto the page, and what lines it up from there. */
  let came: { at: Pt; guide: ReturnType<typeof guideMove> } | null = null;
  store.getState().beginPanHold(press.pointerId);

  const opts = editorLayoutOptions(styleOf(store.getState().docStyle));
  const set = labelSetOf(opts);
  const table = () => ({ text: NEW_TABLE, x: 0, y: 0, grid: {} });

  const carry = (p: { clientX: number; clientY: number }, keys: Keys) => {
    const at = toPage(p.clientX, p.clientY);
    if (!at) return;
    last = { clientX: p.clientX, clientY: p.clientY };
    if (!came) {
      const { halfW, halfH } = tableSet(table(), opts, set);
      const box = { x0: at.x - halfW, y0: at.y - halfH, x1: at.x + halfW, y1: at.y + halfH };
      came = { at, guide: guideMove(store, (x, y) => toPage(x, y) ?? at, { x: p.clientX, y: p.clientY }, { box }) };
    }
    // (Shift keeps nothing on one axis: it comes from nowhere on the page)
    const by = came.guide.step(at.x - came.at.x, at.y - came.at.y, { shiftKey: false, metaKey: keys.metaKey, ctrlKey: keys.ctrlKey, altKey: keys.altKey });
    store.getState().setTableDraft({ x: came.at.x + by.x, y: came.at.y + by.y });
  };

  const swallow = (ev: Event) => {
    ev.stopPropagation();
    ev.preventDefault();
  };
  /** The click, the menu and the button's coming up that end a press which was the table's: its too. */
  const swallowRest = (types: readonly string[]) => {
    for (const type of types) window.addEventListener(type, swallow, { capture: true, once: true });
    window.setTimeout(() => {
      for (const type of types) window.removeEventListener(type, swallow, { capture: true });
    }, 400);
  };
  const stop = () => {
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointerdown", onDown, true);
    host.removeEventListener("keydown", onKey, true);
    host.removeEventListener("keyup", onKey, true);
  };
  const finish = (keep: boolean) => {
    stop();
    came?.guide.end();
    const st = store.getState();
    st.endPanHold(press.pointerId);
    // (let go of already: undo, or the window left)
    const at = keep ? st.tableDraft : null;
    st.setTableDraft(null);
    st.suppressDoubleClick(DOUBLE_CLICK_MS);
    if (!at) return;
    const id = st.addCaption(NEW_TABLE, at.x, at.y, undefined, undefined, undefined, undefined, { grid: {}, put: true });
    st.clearSel();
    st.selectCaptions([id]);
    // (written in from its first cell, as if pressed there)
    const laid = tableLaid(table(), wordsFontPx({}, opts), set);
    const first = { x: at.x - laid.w / 2 + laid.xs[1] / 2, y: at.y + laid.h / 2 + laid.ys[1] / 2 };
    st.setCaptionEdit({ id, at, put: true, press: { at: first, client: { x: last?.clientX ?? from.x, y: last?.clientY ?? from.y }, t: performance.now(), drag: false } });
  };
  const onMove = (ev: PointerEvent) => {
    if (phase === "put" || (phase === "carried" && ev.buttons !== 0)) return;
    if (phase === "carried" && !traced.moved && gone(ev, traced)) traced.moved = true;
    if (!started) {
      if (!gone(ev, from)) return;
      started = true;
    }
    carry(ev, ev);
  };
  const onUp = (ev: PointerEvent) => {
    if (phase === "carried") return;
    if (phase === "put") {
      swallow(ev);
      finish(true);
      swallowRest(["click", "contextmenu"]);
      return;
    }
    store.getState().endPanHold(ev.pointerId);
    if (started) {
      carry(ev, ev);
      finish(true);
      return;
    }
    // (let go where it was pressed: carried with the button up, from here)
    phase = "carried";
    started = true;
    traced = { at: performance.now(), x: ev.clientX, y: ev.clientY, moved: false };
    carry(ev, ev);
    window.addEventListener("pointerdown", onDown, true);
  };
  const onDown = (ev: PointerEvent) => {
    swallow(ev);
    const does = traceEndedBy(ev.button, performance.now() - traced.at, traced.moved, DOUBLE_CLICK_MS);
    if (phase === "carried" && does === "end") {
      carry(ev, ev);
      phase = "put";
      return;
    }
    // (the second press of a double-click on the icon puts nothing down)
    if (does === "second click") store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
    else if (does === "let go") finish(false);
    swallowRest(["click", "contextmenu", "pointerup"]);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") {
      if (ev.type !== "keydown") return;
      swallow(ev);
      // (the press that would have put it down is over with it, its button still held)
      if (phase === "put") swallowRest(["pointerup", "click"]);
      finish(false);
      return;
    }
    // (the guides held off from the moment their key is pressed or let go, the pointer still or not)
    if (last && phase !== "put" && store.getState().tableDraft) carry(last, ev);
  };
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", onUp, true);
  host.addEventListener("keydown", onKey, true);
  host.addEventListener("keyup", onKey, true);
}
