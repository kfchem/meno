/**
 * A press on a thing with a key held - the copy key (`copiesOnDrag`:
 * Option, Ctrl elsewhere), Ctrl (⌘ on a Mac), or Shift: what it is, a
 * click or a drag, is known only once the pointer has gone past a click's
 * wobble (`MOV_PX`) or the button has come up before. Let go first, it is
 * the click it always was - added to the selection or taken out (Ctrl,
 * ⌘), the path along the bonds (Shift, on a structure), or the click the
 * thing has with no key; moved, a drag - of a copy, with the copy key held
 * at the press, else the move kept on one axis with Shift, or kept off the
 * guides with ⌘ (docs/EDITOR-2D.md, *Selecting*).
 */
import { MOV_PX } from "../constants";
import { addsToSelection, copiesOnDrag, IS_MAC } from "../../../../lib/doc/shortcuts";

export type PressKeys = { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };

/** What a press with keys held comes to: a copy dragged or a move, once moved; else a click that adds or takes out, a path, or a click as with no key. */
export type KeyedPress = "copy" | "move" | "toggle" | "path" | "click";

/**
 * Whether a press with these keys held waits for the pointer to say what
 * it is: the copy key or Ctrl (⌘) - and Shift, where `shift` says the
 * thing's own press does not already keep a drag on one axis.
 */
export function waitsToSee(k: PressKeys, mac = IS_MAC, shift = true): boolean {
  return copiesOnDrag(k, mac) || addsToSelection(k, mac) || (shift && k.shiftKey === true);
}

/**
 * What a press with keys `k` held at its start is, once it has `moved` past a click's wobble or been let go before. `path`: whether
 * Shift and a click is a path along the bonds - on a structure, before Ctrl's adding; elsewhere Shift adds nothing to a click.
 */
export function keyedPress(k: PressKeys, moved: boolean, mac = IS_MAC, path = false): KeyedPress {
  if (moved) return copiesOnDrag(k, mac) ? "copy" : "move";
  if (path && k.shiftKey) return "path";
  if (addsToSelection(k, mac)) return "toggle";
  return "click";
}

/**
 * From a press at `from` (client px): `moved` as the pointer first goes
 * `MOV_PX` from it, or `click` should the button come up before. Returns
 * the end of the listening, should the press be taken by something else.
 */
export function onMoveOrClick(from: { x: number; y: number }, then: { moved: (ev: PointerEvent) => void; click: (ev: PointerEvent) => void }): () => void {
  const onMove = (ev: PointerEvent) => {
    if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < MOV_PX) return;
    stop();
    then.moved(ev);
  };
  const onUp = (ev: PointerEvent) => {
    stop();
    then.click(ev);
  };
  const stop = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp, true);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, true);
  return stop;
}
