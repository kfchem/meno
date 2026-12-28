/**
 * A drag from a thing with a key held at the press (utils/pressKeys): a
 * copy dragged, with the copy key - Option, Ctrl elsewhere - or the thing
 * moved, kept on one axis with Shift (docs/EDITOR-2D.md, *Selecting*).
 *
 * The copy is what Copy takes (utils/partTaken): pressed on what is
 * selected, the whole selection; on an atom or a bond not selected, its
 * whole structure; on anything else, it alone. It is put down where it
 * stands, selected, and dragged as the selection is, in the drag's own
 * step - one undo takes back the copy and its move; Escape, both, and the
 * selection as it was. The clipboard is not touched. The copy key let go
 * during the drag, it is a move again, of what was copied (utils/dragSelection).
 */
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { dragsSelection, type SelectableKind } from "../store/slices/selectionSlice";
import { DOUBLE_CLICK_MS } from "../constants";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { dragSelection, selectionOf } from "./dragSelection";
import { selectionScheme } from "./selectionScheme";
import { partTaken } from "./partTaken";
import { keyedPress, onMoveOrClick, type PressKeys } from "./pressKeys";
import type { Held } from "./guiding";

type Pt = { x: number; y: number };

/** The thing a press was on. */
export type Pressed = { kind: SelectableKind; id: number };

/** Whether a press on `p` is on what is selected, so that a drag from it takes the selection: an atom, where it is selected with more (as a plain drag of it takes the selection). */
export function pressedSelected(st: EditorState, p: Pressed): boolean {
  switch (p.kind) {
    case "atom":
      return dragsSelection(st, p.id);
    case "bond": {
      // (its two atoms selected with more, as Ctrl/⌘-clicks on atoms leave a selection: the bond is in it)
      const b = st.model.bonds.find((x) => x.id === p.id);
      return st.sel.bonds.has(p.id) || (!!b && st.sel.atoms.has(b.a) && st.sel.atoms.has(b.b) && dragsSelection(st, b.a));
    }
    case "molecule3d":
      return st.sel3d.has(p.id);
    // (an arrow, a "+" or words among the atoms selected - as a box leaves a scheme - are the selection's: utils/selectionScheme)
    case "arrow":
      return st.selArrows.has(p.id) || selectionScheme(st).arrows.some((a) => a.id === p.id);
    case "plus":
      return st.selPluses.has(p.id) || selectionScheme(st).pluses.some((x) => x.id === p.id);
    case "caption":
      return st.selCaptions.has(p.id) || selectionScheme(st).captions.some((c) => c.id === p.id);
    case "text":
      return st.selTexts.has(p.id);
    case "ink":
      return st.selInks.has(p.id);
    case "cycle":
      return st.selCycles.has(p.id);
    case "shape":
      return st.selShapes.has(p.id);
    case "picture":
      return st.selPictures.has(p.id);
    case "pdf":
      return st.selPdfs.has(p.id);
    case "slide":
      return st.selSlides.has(p.id);
    case "set":
      return st.selFlow.sets.has(p.id);
    case "step":
      return st.selFlow.steps.has(p.id);
    case "conversation":
      return st.selConversations.has(p.id);
    case "push":
      return st.selPushes.has(p.id);
    case "wire":
      return !!st.selFlow.wires?.has(p.id);
  }
}

/** The thing pressed selected alone - an atom or a bond, its whole structure - what else was selected let go. */
function selectPressed(store: EditorStore, p: Pressed): void {
  const st = store.getState();
  if (p.kind !== "atom" && p.kind !== "bond") return st.selectAlone(p.kind, p.id);
  const atom = p.kind === "atom" ? p.id : st.model.bonds.find((b) => b.id === p.id)?.a;
  st.clearSel();
  if (atom != null) store.getState().selectStructure(atom);
}

/**
 * A copy of what a press on `p` takes, put down where it stands and dragged
 * from `from` (the press, on the screen) - see above. `done` is told as
 * the button comes up, and whether it moved; a copy brought back to where
 * it began is taken back, as one let go of by Escape. Returns false where
 * there was nothing to copy, nothing changed.
 */
export function dragCopy(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, from: Pt, p: Pressed, done: (ev: PointerEvent, moved: boolean) => void, first?: PointerEvent): boolean {
  const was = selectionOf(store.getState());
  if (!pressedSelected(store.getState(), p)) selectPressed(store, p);
  // (what is selected alone - not a structure the pointer happens to be over besides)
  if (!partTaken({ ...store.getState(), hovered: { atomId: null, bondId: null } })) {
    store.setState(was);
    return false;
  }
  dragSelection(store, toWorld, from, done, { copy: was, first });
  return true;
}

/** The thing pressed moved from `from`, as the selection is - selected alone first where it is not selected - kept on one axis while Shift is held. */
/**
 * A thing dragged by a way of its own - an arrow or words alone - turned
 * into a copy by the copy key during the
 * drag (docs/EDITOR-2D.md, *Selecting*): what was pressed selected as a copy
 * from the press would have it, its own move taken back (`takeBack`), and a
 * selection drag going on from as far as it had gone (`at`), turned at once -
 * the copy under the pointer, the original gliding back. `now`: where the
 * pointer is and the keys held. False, nothing changed, where there is
 * nothing to copy.
 */
export function copyTakesOver(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  from: Pt,
  p: Pressed,
  at: Pt,
  now: { clientX: number; clientY: number } & Held,
  takeBack: () => void,
  done: (ev: PointerEvent, moved: boolean) => void,
): boolean {
  const was = selectionOf(store.getState());
  if (!pressedSelected(store.getState(), p)) selectPressed(store, p);
  if (!partTaken({ ...store.getState(), hovered: { atomId: null, bondId: null } })) {
    store.setState(was);
    return false;
  }
  takeBack();
  const first = { clientX: now.clientX, clientY: now.clientY, shiftKey: now.shiftKey, ctrlKey: now.ctrlKey, altKey: now.altKey, metaKey: now.metaKey } as PointerEvent;
  dragSelection(store, toWorld, from, done, { at, first, was });
  return true;
}

/** The keys `k` held, the pointer where `ev` was: a move as it would be made now (a key pressed or let go, the pointer still). */
export function withKeys<E extends { clientX: number; clientY: number }>(ev: E, k: Held): E {
  return { ...ev, clientX: ev.clientX, clientY: ev.clientY, shiftKey: k.shiftKey, ctrlKey: k.ctrlKey, altKey: k.altKey, metaKey: k.metaKey };
}

export function dragPressed(store: EditorStore, toWorld: (cx: number, cy: number) => Pt, from: Pt, p: Pressed, done: (ev: PointerEvent, moved: boolean) => void, first?: PointerEvent): void {
  if (!pressedSelected(store.getState(), p)) selectPressed(store, p);
  dragSelection(store, toWorld, from, done, first ? { gesture: `drag-${performance.now()}`, first } : undefined);
}

/** What a press on a thing with keys held turns out to be, let go before it moved: added or taken out, a path, or a click as with no key. */
export type KeyedClick = "toggle" | "path" | "click";

/**
 * A press on `p` with a key held (`waitsToSee`), from its pointerdown `ev`:
 * the view held still until the button comes up; moved, a copy dragged
 * (the copy key) or the thing moved (`move`, the thing's own, where it has
 * one; else as the selection is); let go first, `click` says which click
 * it was - a path only where `path` says Shift's click is one (a structure's).
 * `grip`: the drag of the handle of it pressed, whatever key is held - never of a copy.
 */
export function pressWithKeys(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  ev: PressKeys & { clientX: number; clientY: number; pointerId?: number },
  p: Pressed,
  then: { click: (kind: KeyedClick, up: PointerEvent) => void; move?: (m: PointerEvent) => void; grip?: (m: PointerEvent) => void; path?: boolean },
  mac = IS_MAC,
): void {
  const keys: PressKeys = { shiftKey: ev.shiftKey, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey };
  const from = { x: ev.clientX, y: ev.clientY };
  store.getState().beginPanHold(ev.pointerId ?? null);
  const end = (u: PointerEvent) => {
    const s = store.getState();
    s.endPanHold(u.pointerId);
    s.suppressDoubleClick(DOUBLE_CLICK_MS);
  };
  onMoveOrClick(from, {
    moved: (m) => {
      if (then.grip) return then.grip(m);
      if (keyedPress(keys, true, mac) === "copy") {
        if (!dragCopy(store, toWorld, from, p, end, m)) store.getState().endPanHold(m.pointerId);
        return;
      }
      if (then.move) return then.move(m);
      dragPressed(store, toWorld, from, p, end, m);
    },
    click: (u) => {
      store.getState().endPanHold(u.pointerId);
      then.click(keyedPress(keys, false, mac, then.path) as KeyedClick, u);
    },
  });
}
