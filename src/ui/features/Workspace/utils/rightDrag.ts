/**
 * A right press on the page, from its button going down to its coming up
 * (docs/EDITOR-2D.md, *Pointer and keys* and *Electron-pushing arrows*).
 *
 * Let go where it came down, it opens the menu of what is under it. Moved
 * past `RIGHT_DRAG_PX` first, it is a drag: from an atom or a bond of a
 * drawing it draws an electron-pushing arrow from there (`rightDragPush`) -
 * a fishhook from an atom with an unpaired electron, a full head otherwise -
 * which follows the pointer and is put down where the button comes up;
 * from anywhere else, and in 3D, it moves the view (PanZoom2D). Either way
 * no menu opens after it. Meno holds no mode for it: each drag is one arrow
 * (the maintainer, 2026-12-17: drawing several in a row from the menu each
 * time was tiresome).
 *
 * A right press is the other button's - a trackpad's two-finger press - or,
 * on a Mac, the main button's with Ctrl held, the system's own right-click,
 * which comes here told as the other button's (./ctrlPress).
 */
import { asksForMenu, IS_MAC } from "../../../../lib/doc/shortcuts";
import { unpairedOf } from "../../../../lib/chem/perception/lonePairs";
import type { Ref } from "../../../../lib/chem/reference";
import { gestureUnderWay } from "../store/gesture";
import type { EditorState } from "../store/types";

/** How far a right press goes, in client px, before it is a drag and no click: the view moved, or an arrow drawn. */
export const RIGHT_DRAG_PX = 4;

/** Where an electron-pushing arrow drawn by a right drag leaves, and whether its head is half - a fishhook. */
export type PushFrom = { from: Ref; half: boolean };

/** A press, as much of one as says whether it is a right press, and alone. */
export type PressSeen = { button: number; buttons?: number; ctrlKey?: boolean; pointerType?: string };

/** The bit a button has in `buttons`: the main button 1, the other 2, the middle 4. */
const bitOf = (button: number) => (button === 1 ? 4 : button === 2 ? 2 : button >= 0 ? 1 << button : 0);

/**
 * The electron-pushing arrow a right drag begun by `press` draws: from the
 * atom of a drawing under the pointer - or under its charge's mark, the
 * radical's dots with it, or the tail of an electron-pushing arrow leaving
 * it, a lone pair's dots there, which are the atom's (2026-12-17: a mark
 * belongs to its atom) - a fishhook where it has an
 * unpaired electron (a radical's, `Atom.radical` a doublet or a triplet),
 * a full head otherwise; or from the bond under it, a full head. Null
 * where it draws none and moves the view as before: begun on empty space,
 * on anything that is not an atom, its charge or a bond (an arrow, but at
 * a tail leaving an atom, a "+", words, an R or S, an E or Z, a PDF, a
 * picture, a card...), on a molecule
 * in 3D or a measurement's value there, with another button held, by a pen
 * (its button rubs out: InkWriting), during a talk (presenting/Presenter),
 * or with a gesture under way. What is under the pointer is what the menu
 * would be of (Workspace `openMenu`): an atom before a bond - but that an
 * arrow between them, electron-pushing or not, or a bracket, that took the
 * pointer there gives the drag to the atom or the bond that lies under the
 * press (`under`: utils/labelHits `partUnder`). Where bonds are short on the
 * screen, the handles of one arrow, as large there at every zoom, lie over
 * the bonds beside it, and the arrow after it could not be begun.
 */
export function rightDragPush(
  st: EditorState,
  press: PressSeen,
  mac = IS_MAC,
  under?: () => Ref | null,
): PushFrom | null {
  if (!asksForMenu(press, mac) || press.pointerType === "pen") return null;
  // (the press alone: a chord is no press at all - utils/press `onChord`)
  if (((press.buttons ?? 0) & ~bitOf(press.button)) !== 0) return null;
  if (st.hovered3d != null || st.hoveredMeasure3d != null || st.presenting != null || gestureUnderWay(st)) return null;
  const unlit = st.hovered.atomId == null && st.hovered.bondId == null;
  const covered =
    st.hoveredMark != null
      ? "unit" in st.hoveredMark
      : unlit && (st.hoveredPush != null || (st.hoveredShape != null && st.shapes.some((x) => x.id === st.hoveredShape && x.kind === "brackets")));
  const part = covered ? under?.() : null;
  if (part) return leaving(st, part);
  const mark = st.hoveredMark;
  // (a charge's mark, its radical's dots with it, is its atom's; an R or S, an E or Z, is no electrons' and moves the view)
  if (mark != null && !("atom" in mark && mark.kind === "charge")) return null;
  // (on the tail of an electron-pushing arrow that leaves an atom - the lone pair's dots, the charge or the radical's dot there -
  //  where its handle takes the pointer: the atom's too)
  const tail = st.hoveredPush != null && st.hoveredPushGrip === "from" ? st.relations.find((p) => p.id === st.hoveredPush) : undefined;
  const left = tail?.kind === "electrons" ? tail.ends[0] : undefined;
  const atomId = mark != null && "atom" in mark ? mark.atom : left != null && "atom" in left ? left.atom : st.hovered.atomId;
  if (atomId != null) return leaving(st, { atom: atomId });
  const { bondId } = st.hovered;
  return bondId != null ? leaving(st, { bond: bondId }) : null;
}

/** The arrow leaving `from`, an atom or a bond still there: a fishhook from an atom with an unpaired electron, a full head otherwise. */
function leaving(st: EditorState, from: Ref): PushFrom | null {
  if ("atom" in from) {
    const atom = st.model.atoms.find((a) => a.id === from.atom);
    return atom ? { from, half: unpairedOf(atom.radical) > 0 } : null;
  }
  return "bond" in from && st.model.bonds.some((b) => b.id === from.bond) ? { from, half: false } : null;
}

/**
 * A right press held (Workspace): where it came down, its button, whether
 * it is still down and has moved, the menu to open as it comes up - made
 * then, so that what it selects is selected only as it opens - and the
 * arrow a drag from it draws.
 */
export type RightPress<T> = {
  x: number;
  y: number;
  button: number;
  down: boolean;
  moved: boolean;
  pending: (() => T) | null;
  push: PushFrom | null;
};

/**
 * A press as it comes down (`e`), on the canvas or not (`onCanvas`): a
 * right press held, with the arrow a drag from it draws - or null, where
 * it is no right press of the page's: a Ctrl-click on a Mac that draws no
 * arrow is no press held, its menu opened as the system asks for it.
 */
export function rightPressDown<T>(
  e: PressSeen & { clientX: number; clientY: number },
  st: EditorState,
  onCanvas: boolean,
  mac = IS_MAC,
  under?: () => Ref | null,
): RightPress<T> | null {
  const push = onCanvas ? rightDragPush(st, e, mac, under) : null;
  if (e.button !== 2 && !push) return null;
  return { x: e.clientX, y: e.clientY, button: e.button, down: true, moved: false, pending: null, push };
}

/** As much of the editor's store as a right drag's arrow needs: its drawing begun, put down or let go. */
type PushStore = { getState: () => Pick<EditorState, "pushDraw" | "setPushDraw" | "addPush"> };

/**
 * The press `r` moved to `e`: past `RIGHT_DRAG_PX`, a drag - and, begun on
 * an atom or a bond, its arrow begun there, once: following the pointer
 * (`toWorld`: where `e` is on the page) with the button held (PushDraw2D).
 */
export function rightPressMoved<T>(
  r: RightPress<T> | null,
  e: { clientX: number; clientY: number },
  store: PushStore,
  toWorld: (x: number, y: number) => { x: number; y: number } | null,
): void {
  if (!r?.down || r.moved) return;
  if (Math.hypot(e.clientX - r.x, e.clientY - r.y) <= RIGHT_DRAG_PX) return;
  r.moved = true;
  if (!r.push) return;
  const { from, half } = r.push;
  store.getState().setPushDraw({ from, half, pointer: toWorld(e.clientX, e.clientY), to: null, held: r.button });
}

/**
 * The press `r` let go (`e`, its own button): no longer down; the menu to
 * open now, where it asked for one and never moved - none after a drag. An
 * arrow it drew is put down as the button comes up by the drawing
 * (PushDraw2D); should the drawing not have heard it, it is put down here
 * where it last found an end, or let go.
 */
export function rightPressUp<T>(r: RightPress<T> | null, e: { button: number }, store: PushStore): (() => T) | null {
  if (!r || e.button !== r.button) return null;
  const drew = r.down && r.moved && !!r.push;
  r.down = false;
  const open = r.pending && !r.moved ? r.pending : null;
  r.pending = null;
  const d = store.getState().pushDraw;
  if (drew && d?.held === e.button) {
    if (d.from && d.to) store.getState().addPush(d.from, d.to, d.half);
    store.getState().setPushDraw(null);
  }
  return open;
}
