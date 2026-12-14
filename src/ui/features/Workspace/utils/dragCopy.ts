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
 * selection as it was. The clipboard is not touched.
 */
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { dragsSelection, type SelectableKind } from "../store/slices/selectionSlice";
import { DOUBLE_CLICK_MS } from "../constants";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { dragSelection } from "./dragSelection";
import { selectionScheme } from "./selectionScheme";
import { partTaken } from "./partTaken";
import { keyedPress, onMoveOrClick, type PressKeys } from "./pressKeys";

type Pt = { x: number; y: number };

/** The thing a press was on. */
export type Pressed = { kind: SelectableKind; id: number };

/** What the selection is, every kind of it: to be put back as it was, should a copy dragged be let go of. */
const SELECTION = ["sel", "selAnchor", "sel3d", "chosen3d", "selFlow", "pdfSel", "pdfBox", "selPictures", "selTexts", "selCaptions", "selPdfs", "selSlides", "selShapes", "selArrows", "selPluses", "selInks", "selCycles"] as const;
type Selection = Pick<EditorState, (typeof SELECTION)[number]>;
const selectionOf = (st: EditorState): Selection => Object.fromEntries(SELECTION.map((k) => [k, st[k]])) as Selection;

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
  const back = () => store.setState(was);
  if (!pressedSelected(store.getState(), p)) selectPressed(store, p);
  // (what is selected alone - not a structure the pointer happens to be over besides)
  const taken = partTaken({ ...store.getState(), hovered: { atomId: null, bondId: null } });
  if (!taken) {
    back();
    return false;
  }
  const gesture = `copy-${performance.now()}`;
  // (what was there before the copy - the first scheme's arrows, "+" signs and words under the copy - stays, the copy's own go)
  const st0 = store.getState();
  const leave = { arrows: new Set(st0.arrows.map((a) => a.id)), pluses: new Set(st0.pluses.map((x) => x.id)), captions: new Set(st0.captions.map((c) => c.id)) };
  store.getState().pasteModel(taken.part, undefined, gesture);
  dragSelection(
    store,
    toWorld,
    from,
    (ev, moved) => {
      if (!moved) {
        store.getState().dropMoveAtoms(gesture);
        back();
      }
      done(ev, moved);
    },
    { gesture, letGo: back, leave, first },
  );
  return true;
}

/** The thing pressed moved from `from`, as the selection is - selected alone first where it is not selected - kept on one axis while Shift is held. */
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
 */
export function pressWithKeys(
  store: EditorStore,
  toWorld: (cx: number, cy: number) => Pt,
  ev: PressKeys & { clientX: number; clientY: number; pointerId?: number },
  p: Pressed,
  then: { click: (kind: KeyedClick, up: PointerEvent) => void; move?: (m: PointerEvent) => void; path?: boolean },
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
