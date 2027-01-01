import { useEffect, useRef } from "react";
import type { EditorState } from "../store/types";
import { gestureUnderWay, wordsUnderWay } from "../store/gesture";
import { viewPanning } from "../components/viewGoal";
import { heardTwice, pageHasKeys, type Twice } from "../utils/spaceTwice";
import { entryAimed } from "../utils/entryTyped";
import { fieldAimOf } from "../utils/fieldAim";
import { placeOver } from "../utils/stepPutIn";
import { arrowAimed, headAimed } from "../utils/wordsTyped";
import { useHost } from "../../../../lib/page/host";

/** What the page is asked of to open the field: the canvas, where a point on the screen is on the page, and whether a menu or a card of its own is open. */
export type SpaceTwicePage = {
  store: { getState(): EditorState };
  canvas: () => HTMLElement | null;
  toWorld: (clientX: number, clientY: number) => { x: number; y: number } | null;
  shut: () => boolean;
};

/**
 * Whether the page is free to open the field: nothing is open over it -
 * Quick Add, a menu, the pen's card, a talk - nothing is typed on it, and
 * no gesture is under way.
 */
export function pageFree(s: EditorState): boolean {
  return !s.quickAdd && !s.presenting && !s.inkMode && !wordsUnderWay(s) && !gestureUnderWay(s) && !viewPanning();
}

/**
 * Quick Add as Space pressed twice opens it: its field in the middle of what of the canvas (`r`, its rectangle on the screen) the column
 * leaves seen, what it is aimed at read with the `pointer` where that is on the page seen there. Over a reaction arrow's line, a whole
 * compound typed is a step put in there (`over`: utils/stepPutIn), the field in the middle all the same; and on an arrow, or with one
 * selected alone, words typed are its words (`arrow`, and of which of its heads, `head`: utils/wordsTyped). Null, with no page seen.
 */
export function openedBySpace(st: EditorState, r: Pick<DOMRect, "left" | "right" | "top" | "bottom" | "width" | "height"> | undefined, toWorld: SpaceTwicePage["toWorld"], pointer: { x: number; y: number } | null): NonNullable<EditorState["quickAdd"]> | null {
  if (!r || !(r.width > 0) || !(r.height > 0)) return null;
  const x = (r.width - st.cover) / 2;
  const y = r.height / 2;
  const at = toWorld(r.left + x, r.top + y);
  if (!at) return null;
  const on = pointer && pointer.x >= r.left && pointer.x <= r.right - st.cover && pointer.y >= r.top && pointer.y <= r.bottom ? toWorld(pointer.x, pointer.y) : null;
  const arrow = arrowAimed(st, on);
  // (an arrow selected alone is what is meant, not the atom or bond the pointer happens to be on)
  const aim = arrow != null ? (on ? { at: on } : undefined) : fieldAimOf(st, on);
  const entry = entryAimed(st, aim);
  const over = on && placeOver(st, on) ? on : null;
  return { at, x, y, within: { width: r.width, height: r.height }, typed: true, ...(aim ? { aim } : {}), ...(entry ? { entry } : {}), ...(over ? { over } : {}), ...(arrow != null ? { arrow, head: headAimed(st, arrow, on) } : {}) };
}

/**
 * Space pressed twice on the page (utils/spaceTwice), the page having the
 * keys and free (`pageFree`): Quick Add's field for a SMILES or a name, in
 * the middle of the view - of what of the canvas the column leaves seen -
 * what is typed put down there, or as a step of a scheme where the pointer
 * is over one of its arrows (`openedBySpace`). A group or a ring typed there goes on the
 * atom or bond selected, else on the one under the pointer, else at the
 * pointer's point (utils/fieldAim `fieldAimOf`); a residue or a chain named
 * there is of the PDB entry selected, else of the one under the pointer
 * (utils/entryTyped `entryAimed`): both read as the field opens. An
 * ordinary key does no more than forget a first press.
 */
export function useSpaceTwice(active: boolean, page: SpaceTwicePage): void {
  const host = useHost();
  const latest = useRef(page);
  latest.current = page;
  useEffect(() => {
    if (!active) return;
    let was: Twice = null;
    // (where the pointer is in the window, last it moved: a group or a ring typed goes there - where it is on the page the column leaves seen)
    let pointer: { x: number; y: number } | null = null;
    const down = (e: KeyboardEvent) => {
      // (a key typed into anything is no press of the page's: a Space in a field begins no pair)
      if ((e.key === " " || e.key === "Spacebar") && !pageHasKeys(e.target)) return void (was = null);
      const { twice, next } = heardTwice(was, { kind: "down", key: e.key, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, at: e.timeStamp });
      was = next;
      if (!twice) return;
      const { store, canvas, toWorld, shut } = latest.current;
      const st = store.getState();
      if (e.defaultPrevented || !pageFree(st) || shut()) return;
      const opened = openedBySpace(st, canvas()?.getBoundingClientRect(), toWorld, pointer);
      if (!opened) return;
      e.preventDefault();
      st.setQuickAdd(opened);
    };
    const moved = (e: PointerEvent) => void (pointer = { x: e.clientX, y: e.clientY });
    const up = (e: KeyboardEvent) => void (was = heardTwice(was, { kind: "up", key: e.key }).next);
    const press = () => void (was = null);
    host.addEventListener("keydown", down);
    host.addEventListener("keyup", up);
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointermove", moved, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointermove", moved, true);
      host.removeEventListener("keydown", down);
      host.removeEventListener("keyup", up);
      window.removeEventListener("pointerdown", press, true);
    };
  }, [active, host]);
}
