/**
 * What a right-click on a molecule in 3D opens, and what it selects first (docs/EDITOR-2D.md, *Selecting*). In 3D the thing
 * under the pointer is the atom or the bond, as in 2D (the maintainer, 2026-12-02): on one, the menu is of the atoms and bonds
 * selected in the molecule - that one selected alone first, unless it is among them - and never selects the molecule by
 * itself. On the molecule selected whole, or off its atoms and bonds, the menu is the molecule's, it selected (alone, where it
 * was not).
 */
import type { EditorState } from "../store/types";
import type { MenuTarget } from "../PartMenu";
import { selectedOf } from "../store/slices/selectionSlice";

type Opened = Pick<MenuTarget, "kind" | "id" | "selection" | "drawing" | "atom" | "bond" | "parts3d">;

export function menuOn3d(store: { getState: () => EditorState }, id: number): Opened {
  const st = store.getState();
  // (what the press was on - an atom, else a bond - or the atom under the pointer, where no press on it was seen)
  const pressed = st.pressed3d?.id === id ? st.pressed3d : null;
  const atom = pressed ? pressed.atom : st.hoveredAtom3d?.id === id ? st.hoveredAtom3d.atom : null;
  const bond = atom == null ? (pressed?.bond ?? null) : null;
  const on = atom != null ? { atom } : {};
  const whole = (): Opened => ({ ...wholeOn3d(store, id), ...on });
  if (st.sel3d.has(id) || (atom == null && bond == null)) return whole();
  store.getState().selectAlone3d(id, atom != null ? { atom } : { bond: bond! });
  // (an atom or a bond it does not have - gone with an undo - is none: the molecule's menu)
  if (store.getState().chosen3d?.id !== id) return whole();
  return { kind: "molecule3d", id, parts3d: true, selection: "none", ...(atom != null ? { atom } : { bond: bond! }) };
}

/** The molecule's own menu, it selected - alone, where it was not: as a right-click off its atoms and bonds opens it, or on its mark (NotesMark3D). */
export function wholeOn3d(store: { getState: () => EditorState }, id: number): Opened {
  if (!store.getState().sel3d.has(id)) store.getState().selectAlone("molecule3d", id);
  return { kind: "molecule3d", id, selection: "here", drawing: selectedOf(store.getState()).drawing };
}
