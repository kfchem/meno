import type { EditorStore } from "../store";
import { DOUBLE_CLICK_MS, FREE_MS, MOV_PX } from "../constants";
import { turnable, type OrbitalForm } from "../../../../lib/chem/orbitals";
import { sameRef, type Ref } from "../../../../lib/chem/reference";
import { isFree } from "../../../../lib/chem/relation";
import { orbitalCatch, orbitalTurnStops, wayToward } from "../utils/orbitalCatch";
import { DRAFT_ORBITAL, newOrbital, orbitalPageOf, orbitalPut, type OrbitalPut } from "../utils/orbitals";
import { traceEndedBy } from "../utils/press";
import { turnSnapped } from "../utils/selection";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/**
 * An orbital put down from Quick Add, begun by a press on its icon
 * (docs/EDITOR-2D.md, *Orbital lobes*): the orbital itself comes along under
 * the pointer, led by a drag from that press, or, the button let go where it
 * was, with the button up until a press puts it down - as a shape is drawn
 * (./shapeFrom). Near an atom or a bond it can be on it catches there, laid
 * as Meno lays it; anywhere else it is free. The press that puts it down,
 * dragged on, sets the way its first lobe points before the button comes up:
 * to the stops of its turn (utils/orbitalCatch `orbitalTurnStops`), and
 * freely after a pause. What is put down is one step, and is selected; Escape
 * lets it go, however far it has come.
 */
export function orbitalFrom(
  store: EditorStore,
  press: { pointerId: number; clientX: number; clientY: number },
  form: OrbitalForm,
  /** Where a point in the window is on the page; null off the canvas. */
  toPage: (clientX: number, clientY: number) => Pt | null,
): void {
  const host = hostOf(store);
  const from = { x: press.clientX, y: press.clientY };
  const gone = (ev: PointerEvent, p: Pt) => Math.hypot(ev.clientX - p.x, ev.clientY - p.y) >= MOV_PX;
  // (led by the drag from the icon; carried with the button up; or put down, the button still held: turned from there)
  let phase: "led" | "carried" | "turned" = "led";
  let started = false;
  // (when it began to be carried, where, and whether the pointer has gone anywhere since: utils/press#traceEndedBy)
  let traced = { at: 0, x: 0, y: 0, moved: false };
  /** Where it is put, were it let go now. */
  let put: OrbitalPut | null = null;
  let pause: ReturnType<typeof setTimeout> | null = null;
  // (the drag is the orbital's, not the view's)
  store.getState().beginPanHold(press.pointerId);

  /** It as it is, put so, shown under the pointer. */
  const show = (to: OrbitalPut, free = false) => {
    const st = store.getState();
    const there = orbitalPut(st, newOrbital(form, DRAFT_ORBITAL), to);
    if (!there) return;
    put = to;
    st.setOrbitalDraft({ ...there, free });
  };
  const carry = (ev: { clientX: number; clientY: number }) => {
    const p = toPage(ev.clientX, ev.clientY);
    if (!p) return;
    const st = store.getState();
    const on = orbitalCatch(st.model, form, p);
    // (caught, it stays as it is laid there while the pointer is near)
    const was: Ref | null = put && "on" in put ? put.on : null;
    if (on && was && sameRef(on, was) && st.orbitalDraft) return;
    show(on ? { on } : { at: p });
  };

  /** Its turn from the press that put it down: as the pointer goes round its middle. Nothing where it points no way of its own. */
  const turning = (down: { clientX: number; clientY: number }) => {
    const st = store.getState();
    const r = st.orbitalDraft?.orbital;
    const to = put;
    if (!r || !to || !turnable(form, isFree(r))) return null;
    const e = r.ends[0];
    const middle = r.at ?? (e && "atom" in e ? st.model.atoms.find((a) => a.id === e.atom) : undefined);
    if (!middle) return null;
    const way = r.shape?.way ?? 0;
    const stops = orbitalTurnStops(r, st.relations, orbitalPageOf(st.model));
    const began = { x: down.clientX, y: down.clientY };
    let last: PointerEvent | null = null;
    let free = false;
    const turn = () => {
      const p = last && toPage(last.clientX, last.clientY);
      if (!p || Math.hypot(p.x - middle.x, p.y - middle.y) < 1e-9) return;
      const toward = (Math.atan2(p.y - middle.y, p.x - middle.x) * 180) / Math.PI;
      const by = turnSnapped(((wayToward(form, toward) - way) * Math.PI) / 180, free, stops.from, stops.upright);
      show({ ...to, way: way + (by * 180) / Math.PI }, free);
    };
    return (ev: PointerEvent) => {
      if (!last && !gone(ev, began)) return;
      last = ev;
      turn();
      // (a pause lets go of the steps, as a bond's does)
      if (pause != null) clearTimeout(pause);
      pause = setTimeout(() => {
        free = true;
        turn();
      }, FREE_MS);
    };
  };
  let turn: ReturnType<typeof turning> = null;

  const swallow = (ev: Event) => {
    ev.stopPropagation();
    ev.preventDefault();
  };
  /** The click, the menu and the button's coming up that end a press which was the orbital's: its too. */
  const swallowRest = (types: readonly string[]) => {
    for (const type of types) window.addEventListener(type, swallow, { capture: true, once: true });
    window.setTimeout(() => {
      for (const type of types) window.removeEventListener(type, swallow, { capture: true });
    }, 400);
  };
  const stop = () => {
    if (pause != null) clearTimeout(pause);
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointerdown", onDown, true);
    host.removeEventListener("keydown", onKey, true);
  };
  const finish = (keep: boolean) => {
    stop();
    const st = store.getState();
    // (let go of already: undo, or the window left)
    const there = keep && st.orbitalDraft ? put : null;
    st.setOrbitalDraft(null);
    st.suppressDoubleClick(DOUBLE_CLICK_MS);
    const id = there && st.putOrbital(form, there);
    if (id != null) st.selectAlone("push", id);
  };
  const onMove = (ev: PointerEvent) => {
    if (phase === "turned") {
      turn?.(ev);
      return;
    }
    if (phase === "carried" && ev.buttons !== 0) return;
    if (phase === "carried" && !traced.moved && gone(ev, traced)) traced.moved = true;
    if (!started) {
      if (!gone(ev, from)) return;
      started = true;
    }
    carry(ev);
  };
  const onUp = (ev: PointerEvent) => {
    if (phase === "carried") return;
    if (phase === "turned") {
      swallow(ev);
      finish(true);
      swallowRest(["click", "contextmenu"]);
      return;
    }
    store.getState().endPanHold(ev.pointerId);
    if (started) {
      carry(ev);
      finish(true);
      return;
    }
    // (let go where it was pressed: carried with the button up, from here)
    phase = "carried";
    started = true;
    traced = { at: performance.now(), x: ev.clientX, y: ev.clientY, moved: false };
    carry(ev);
    window.addEventListener("pointerdown", onDown, true);
  };
  const onDown = (ev: PointerEvent) => {
    swallow(ev);
    const does = traceEndedBy(ev.button, performance.now() - traced.at, traced.moved, DOUBLE_CLICK_MS);
    if (phase === "carried" && does === "end") {
      carry(ev);
      phase = "turned";
      turn = turning(ev);
      return;
    }
    // (the second press of the double-click that began it - the icon double-clicked - puts nothing down; its click, and the canvas's double-click, are the orbital's)
    if (does === "second click") store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
    // (another button lets it go, as it does while the one that puts it down is held)
    else if (does === "let go") finish(false);
    swallowRest(["click", "contextmenu", "pointerup"]);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    swallow(ev);
    if (phase === "led") store.getState().endPanHold(press.pointerId);
    // (the press that would have put it down is over with it, its button still held)
    if (phase === "turned") swallowRest(["pointerup", "click"]);
    finish(false);
  };
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", onUp, true);
  host.addEventListener("keydown", onKey, true);
}
