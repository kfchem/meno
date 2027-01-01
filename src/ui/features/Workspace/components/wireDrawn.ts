/**
 * A press on the page followed, and a wire drawn out of a set by one (docs/WORKFLOWS.md, *Wires*): the same from the port of a selection
 * (./SelectionPort2D), on every page, and from a set's or an exit's (./Workflow2D). The wire is the store's (`wireDrag`) till it is let
 * go; what draws it is Workflow2D.
 */
import type { PointerEvent as ReactPointerEvent } from "react";
import { useThree } from "@react-three/fiber";
import { topmostAt, useHost, type Host } from "../../../../lib/page/host";
import { holdCursor, type CursorName } from "../../../theme/cursors";
import { MOV_PX } from "../constants";
import { useHitAt, type PagePointer } from "../pageGl/PageHits";
import { dropOn } from "../pageGl/ports";
import { useEditorStore } from "../store";
import { madeByMeno } from "../store/gesture";
import type { WireEnd, WireTo } from "../store/types";
import { pageAt } from "../utils/page";
import { givesOf, wireRefusal } from "../workflow/flow";

type Pt = { x: number; y: number };

/** A press on what WebGL draws on the page, as handlers take one from HTML: its button, where it is, its keys held, and its event's own stopping. */
export function asPress(e: PagePointer): ReactPointerEvent {
  const ev = e.event as PointerEvent;
  return {
    button: ev.button,
    buttons: ev.buttons,
    clientX: ev.clientX,
    clientY: ev.clientY,
    ctrlKey: ev.ctrlKey,
    metaKey: ev.metaKey,
    shiftKey: ev.shiftKey,
    altKey: ev.altKey,
    pointerId: ev.pointerId,
    nativeEvent: ev,
    stopPropagation: () => ev.stopPropagation(),
    preventDefault: () => ev.preventDefault(),
  } as unknown as ReactPointerEvent;
}

/**
 * What comes of a press from now on, for what it does to be done once a part of the page has come: its last move and its end, given back
 * in that order as they are asked for, and heard no longer from then, or from the end on. Null where it was let go of meanwhile, by Escape
 * or as the window was left (`host`), as a wire being drawn is (`follow`).
 */
export function pressKept(host: Host): () => PointerEvent[] | null {
  const kept: PointerEvent[] = [];
  let left = false;
  const stop = () => {
    HEARD.forEach((kind) => window.removeEventListener(kind, hear, true));
    host.removeEventListener("blur", leave);
    host.removeEventListener("keydown", onKey, true);
  };
  const leave = () => {
    left = true;
    stop();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    leave();
  };
  const hear = (e: PointerEvent) => {
    // (of the moves the last alone)
    if (e.type === "pointermove") return void kept.splice(0, 1, e);
    kept.push(e);
    stop();
  };
  HEARD.forEach((kind) => window.addEventListener(kind, hear, true));
  host.addEventListener("blur", leave);
  host.addEventListener("keydown", onKey, true);
  return () => (stop(), left ? null : kept);
}
const HEARD = ["pointermove", "pointerup", "pointercancel"] as const;

/**
 * What lies under the pointer as a press is let go (`ev`), found again by what finds it as the pointer moves - a move of no distance, no
 * button held, as the view finds it again under a pointer at rest (PanZoom2D): while a button is held nothing new is hovered, so what
 * the store says is under the pointer is what was there before the press - the molecule in 3D whose port was pressed, say.
 */
function foundUnder(canvas: HTMLElement, ev: PointerEvent): void {
  const at = { clientX: ev.clientX, clientY: ev.clientY, button: -1, buttons: 0, bubbles: true, cancelable: true };
  canvas.dispatchEvent(madeByMeno(new PointerEvent("pointermove", { ...at, pointerId: ev.pointerId, pointerType: ev.pointerType })));
  // (a label's other letters are found by the mouse's move: hooks/useStructureEvents)
  canvas.dispatchEvent(madeByMeno(new MouseEvent("mousemove", { ...at, button: 0 })));
}

/** What follows a press, and draws a wire by one. `onLost`: a press lost without being let go. */
export function useWireDrawn(onLost?: () => void) {
  const host = useHost();
  const store = useEditorStore();
  const { camera, gl, invalidate } = useThree();
  // (what is under a point on the screen among what the page's WebGL takes the pointer for - a port a wire is let go on)
  const hitAt = useHitAt();

  const worldOf = (cx: number, cy: number): Pt => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };

  /**
   * A press followed: each move past MOV_PX, at its place on the page, and the button coming up - whether it moved; or lost, without a
   * click (`onCancel`), `lost` told. `held`: Meno's pointer kept over the whole page till it ends (theme/cursors). `meanwhile`: what
   * came of the press before it could be followed (`pressKept`), first.
   */
  const follow = (e: ReactPointerEvent, move: (p: Pt, ev: PointerEvent) => void, up: (moved: boolean, ev: PointerEvent) => void, held?: CursorName, lost?: () => void, meanwhile: readonly PointerEvent[] = []) => {
    e.stopPropagation();
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const letCursorGo = held ? holdCursor(held) : null;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOV_PX) return;
      moved = true;
      move(worldOf(ev.clientX, ev.clientY), ev);
      invalidate();
    };
    const stop = () => {
      letCursorGo?.();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
      host.removeEventListener("blur", onCancel);
      host.removeEventListener("keydown", onKey, true);
    };
    const onUp = (ev: PointerEvent) => {
      stop();
      up(moved, ev);
      invalidate();
    };
    // (the press lost without being let go - a gesture of the trackpad's or a pen's, or the window left: an end, but no click, and no drop -
    //  what was dragged stays where it was last moved; a wire being drawn let go, as Escape does)
    const onCancel = () => {
      stop();
      lost?.();
      onLost?.();
      if (store.getState().wireDrag) store.getState().setWorkflowView({ wireDrag: null });
      invalidate();
    };
    // (Escape lets a wire being drawn go)
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !store.getState().wireDrag) return;
      ev.preventDefault();
      ev.stopPropagation();
      stop();
      store.getState().setWorkflowView({ wireDrag: null });
      invalidate();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
    host.addEventListener("blur", onCancel);
    host.addEventListener("keydown", onKey, true);
    for (const ev of meanwhile) {
      if (ev.type === "pointermove") onMove(ev);
      else if (ev.type === "pointerup") onUp(ev);
      else onCancel();
    }
  };

  /** What lies under the pointer where a wire is let go: a port that takes or gives, empty space, or something else. */
  const dropTarget = (ev: PointerEvent): { take: WireTo } | { give: WireEnd } | "empty" | null => {
    // (a port: a step's input, or a set's giving - found by its shape on the page, as the page's WebGL takes the pointer - or one
    //  on a card opened over the rest, in its HTML)
    const port = hitAt({ x: ev.clientX, y: ev.clientY }, (key) => key.startsWith("port:"));
    const el = topmostAt(gl.domElement, ev.clientX, ev.clientY);
    const on = dropOn(port?.key ?? null, { take: el?.closest("[data-take]")?.getAttribute("data-take"), give: el?.closest("[data-give-set]")?.getAttribute("data-give-set") }, (x) => store.getState().sets.find((b) => b.made?.step === x.step && b.made.exit === x.exit)?.id);
    if (on) return on;
    if (el !== gl.domElement) return null;
    // (a step's card, a set's tab or edge, a chip: the page's WebGL takes the pointer there, and hovers nothing of the drawing)
    if (hitAt({ x: ev.clientX, y: ev.clientY })) return null;
    foundUnder(gl.domElement, ev);
    const s = store.getState();
    const onSomething =
      s.hovered.atomId != null || s.hovered.bondId != null || s.hovered3d || s.hoveredArrow != null || s.hoveredPlus != null || s.hoveredCaption != null || s.hoveredWire != null;
    return onSomething ? null : "empty";
  };

  /** A wire let go on a step's input: made, where it takes what the wire gives - else not, and the card says why. */
  const wireTo = (from: WireEnd, step: number, port: string) => {
    const st = store.getState();
    const why = wireRefusal(st, from, step, port);
    if (why) st.setWorkflowView({ wireRefused: { step, said: why } });
    else st.connect(from, step, port);
  };

  /** A wire drawn out of a set - a step's result set's from its exit's port on the card (place `wireStart`): into a step's input, or - let go on empty space - Quick Add there, at the steps that take it. */
  const drawFrom = (e: ReactPointerEvent, from: WireEnd, meanwhile?: readonly PointerEvent[]) => {
    if (e.button !== 0) return;
    // (pictures - a Render step's - no step takes: no wire is drawn out of them)
    if (givesOf(store.getState(), from) === "pictures") return;
    store.getState().setWorkflowView({ wireDrag: { from, at: worldOf(e.clientX, e.clientY) }, wireRefused: null });
    follow(
      e,
      (at) => store.getState().setWorkflowView({ wireDrag: { from, at } }),
      (moved, ev) => {
        const st = store.getState();
        st.setWorkflowView({ wireDrag: null });
        // (a click, no wire drawn: a step's result set whose exit is wired on shown on the page, or held off it again - workflow/held)
        if (!moved) {
          st.exitPortClicked(from.set);
          return;
        }
        const there = dropTarget(ev);
        if (there && there !== "empty" && "take" in there) wireTo(from, there.take.step, there.take.port);
        else if (there === "empty") {
          const r = (gl.domElement.parentElement ?? gl.domElement).getBoundingClientRect();
          st.setQuickAdd({ at: worldOf(ev.clientX, ev.clientY), x: ev.clientX - r.left, y: ev.clientY - r.top, within: { width: r.width, height: r.height }, wire: from });
        }
      },
      "crosshair",
      undefined,
      meanwhile,
    );
  };

  return { worldOf, follow, dropTarget, wireTo, drawFrom };
}
