/**
 * A click again on what is selected alone edits it (docs/EDITOR-2D.md, *How it
 * is worked*): on a bond, it turns, as ever (BondsPick2D); on an atom, its
 * label opens, quiet, once a double-click can no longer be coming (Atoms2D).
 * What decides the atom's wait, apart from the press that arms it.
 */
import type { EditorState } from "../store/types";
import { selectionIsAtom } from "../store/slices/selectionSlice";
import { gestureUnderWay, wordsUnderWay } from "../store/gesture";
import { newmansIn } from "../projections/newman";
import { DOUBLE_CLICK_MS } from "../constants";

/** The keys that do nothing by themselves: held during the wait, they leave it as it is. */
const ALONE_NOTHING = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn", "FnLock", "Hyper", "Super", "OS"]);

/** Whether a key pressed during an atom's wait lets the wait go - every key that acts, which then acts as ever. */
export const keyEndsLabelWait = (e: Pick<KeyboardEvent, "key">): boolean => !ALONE_NOTHING.has(e.key);

/**
 * How long after its release a click again on an atom waits before its label opens, in ms: until `DOUBLE_CLICK_MS` has
 * passed since its press - as long as a second press is still the second of a double-click (utils/clickCount `pressNumber`
 * counts from the press) - and never less than nothing.
 */
export const labelWaitMs = (pressedAt: number, now: number): number => Math.max(0, pressedAt + DOUBLE_CLICK_MS - now);

/**
 * Whether a click again on atom `id`, its wait over, opens its label: the atom still the whole selection; nothing begun
 * meanwhile - a gesture, words typed, an arrow being drawn, ink, a question asked on the page, a step's atoms being chosen;
 * and not an atom of a Newman pair, which has no label of its own (its click again does nothing).
 */
export function labelOpensOnClick(st: EditorState, id: number): boolean {
  if (!st.model.atoms.some((a) => a.id === id) || !selectionIsAtom(st, id)) return false;
  if (gestureUnderWay(st) || wordsUnderWay(st)) return false;
  if (st.pushDraw != null || st.inkMode != null || st.asked != null || st.choosingAtoms != null) return false;
  return !newmansIn(st.model).some((p) => p.front === id || p.back === id);
}
