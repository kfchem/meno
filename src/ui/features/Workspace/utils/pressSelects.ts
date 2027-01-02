/**
 * A press on a thing a click selects whose drag, unselected, is its own (docs/EDITOR-2D.md, *Selecting*): an electron-pushing arrow
 * or an arrow between atoms (its drag bends it), a mark - a charge, an R or S, an E or Z - (its drag moves it), a repeat unit's brackets
 * and a workflow's wire (its drag moves the view, as on the page beside it).
 */
import type { EditorStore } from "../store";
import { selectionMoves } from "../store/slices/selectionSlice";
import { addsToSelection, IS_MAC } from "../../../../lib/doc/shortcuts";
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { longPressMs } from "../longPress";
import { dragSelection } from "./dragSelection";
import type { HeldThing } from "./smartSelect";

type Pt = { x: number; y: number };

/** The thing pressed, as a press on it reads and changes the selection. */
export type PressedThing = {
  /** Whether it is in the selection now. */
  selected: () => boolean;
  /** It selected alone, whatever else was selected let go. */
  alone: () => void;
  /** It added to the selection, or taken out of it. */
  toggle: () => void;
  /** Its own drag, from the move that made the press one (`first`): it hears the rest of the drag; the view held still is let go here as the button comes up. */
  drag: (first: PointerEvent) => void;
  /** Whether its own drag holds the view still from the press (`beginPanHold`) - else the view moves under a drag of it, until it is taken hold of. */
  holdsView: boolean;
  /** Whether it is taken hold of by a handle of its own: its drag is its own then, selected or not. */
  handle?: boolean;
  /** Whether, selected with nothing else that moves, its own drag is how it is moved, taken hold of as before: an orbital free on the page catches on what it is carried to. */
  ownAlone?: () => boolean;
  /**
   * It, as a long press on any thing of the page reads it (utils/smartSelect): held still, the selection is what that one rule leaves -
   * the selection kept where it holds it already, else it alone, what belongs to it being itself. A mark, which is no such thing, has none.
   */
  held?: HeldThing;
};

/**
 * A press on `thing`, from its pointerdown `ev`, at `at` on the page:
 * - let go before it went past a click's wobble (`MOV_PX`): with Ctrl (⌘) held, added to the selection or taken out; else selected
 *   alone - a click on one thing of a larger selection selects it alone, on the whole selection it changes nothing;
 * - moved first, it in a selection that holds anything with a place of its own (`selectionMoves`): the selection dragged, whichever of it
 *   is pressed - what is selected goes together, whatever its kinds. An arrow on the atoms or a wire has no such place: selected with
 *   nothing that has one, its drag is its own. So is a handle's (`handle`), and that of what is its own alone (`ownAlone`);
 * - else moved first: its own drag;
 * - held still (`longPressMs`), with no key held, a ring opening at the press as it is held (`pressHold`): selected - the selection
 *   kept where it holds it already, else it alone - and taken hold of: a drag from there moves the selection, where the selection holds
 *   anything with a place of its own (`selectionMoves`; `ownAlone`), else is its own drag.
 * No step of the document: a selection is not undone.
 */
export function pressSelects(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, ev: PointerEvent, at: Pt, thing: PressedThing, mac = IS_MAC): void {
  const from = { x: ev.clientX, y: ev.clientY };
  const keyed = addsToSelection(ev, mac);
  const plain = !keyed && !ev.shiftKey && !ev.altKey;
  /** Whether a drag of the selection moves anything, this thing's own drag not being how it is moved. */
  const goes = () => selectionMoves(store.getState()) && !thing.ownAlone?.();
  /** Whether its drag is the selection's: it is in it, and not taken hold of by its handle. */
  const withSelection = () => !thing.handle && thing.selected() && goes();
  let viewHeld = thing.holdsView || withSelection();
  if (viewHeld) store.getState().beginPanHold(ev.pointerId);
  const letGo = (u: PointerEvent) => {
    const s = store.getState();
    if (viewHeld) s.endPanHold(u.pointerId);
    // (the button coming up here is no click on the atom under it, nor on empty space)
    s.suppressDoubleClick(DOUBLE_CLICK_MS);
  };
  /** The selection dragged from the press - `first`, the move that made it a drag; none, it taken hold of. */
  const moveSelection = (first?: PointerEvent) => {
    if (!viewHeld) store.getState().beginPanHold(ev.pointerId);
    viewHeld = true;
    dragSelection(store, toWorld, from, letGo, first && { first });
  };
  let held = false;
  let dragged = false;
  const hold = plain
    ? setTimeout(() => {
        store.getState().setPressHold(null);
        held = true;
        // (taken hold of: the selection kept where it holds it already, else it alone - by the rule of every long press: utils/smartSelect)
        if (thing.held) store.getState().holdSelect(thing.held);
        else if (!thing.selected()) thing.alone();
        if (goes()) {
          stop();
          moveSelection();
          return;
        }
        if (!viewHeld) store.getState().beginPanHold(ev.pointerId);
        viewHeld = true;
      }, longPressMs())
    : null;
  if (plain) store.getState().setPressHold({ at, start: performance.now() });
  const onMove = (m: PointerEvent) => {
    if (Math.hypot(m.clientX - from.x, m.clientY - from.y) < MOV_PX) return;
    if (!held && withSelection()) {
      stop();
      return moveSelection(m);
    }
    // (its own drag from here: the button's coming up still heard here, to let the view go)
    dragged = true;
    if (hold != null) clearTimeout(hold);
    if (plain && !held) store.getState().setPressHold(null);
    window.removeEventListener("pointermove", onMove);
    thing.drag(m);
  };
  const onUp = (u: PointerEvent) => {
    stop();
    letGo(u);
    if (held || dragged) return;
    if (keyed) thing.toggle();
    else thing.alone();
  };
  const stop = () => {
    if (hold != null) clearTimeout(hold);
    if (plain && !held && !dragged) store.getState().setPressHold(null);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp, true);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp, true);
}
