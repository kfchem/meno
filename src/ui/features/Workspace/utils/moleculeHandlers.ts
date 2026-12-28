/**
 * What a molecule in 3D is told to do back - its frame chosen, its atoms
 * hovered, a measurement set - made once for each molecule and kept, so
 * that the molecules drawn are given the same functions every time the
 * set of them is drawn again (components/Molecules3D): a molecule whose
 * own props have not changed is then not drawn again (Molecule3DView,
 * memoised, `sameMoleculeProps`). On a large page, new functions every
 * time made all of its molecules render again whenever any of them
 * changed.
 */
import type { EditorState } from "../store/types";
import { takeOffered } from "../chem/ordersOffered";

/** The store the handlers act on: read when each is called, never kept. */
type Store = { getState: () => Pick<EditorState, "setFrame3d" | "followLowest3d" | "sel3d" | "setMagnified3d" | "risen3d" | "setHoveredAtom3d" | "editMeasure3d" | "setMeasure3d" | "askPdfMenu" | "molecules3d" | "changeMolecule3d"> };

export type MoleculeHandlers = {
  onFrame: (frame: number) => void;
  /** The lowest conformer shown, and followed again: its chip's dot pressed. */
  onLowest: () => void;
  onMagnify: (k: number, gesture?: string) => void;
  onRisen: () => void;
  onHoverAtom: (atom: number | null) => void;
  onSetMeasure: (measure: number, value: number) => void;
  onEditDone: () => void;
  /** Its menu, asked of the canvas (Workspace) where its mark is right-clicked: the menu a right-click on it gives, it selected. */
  onMenu: (e: MouseEvent) => void;
  /** Its bond orders read with a charge its file does not give, taken: its mark, which says them, pressed. */
  onOrders: () => void;
};

/** The handlers of molecule `id`, made the first time they are asked for and kept in `kept`. */
export function moleculeHandlers(kept: Map<number, MoleculeHandlers>, id: number, store: Store): MoleculeHandlers {
  const known = kept.get(id);
  if (known) return known;
  const made: MoleculeHandlers = {
    onFrame: (f) => store.getState().setFrame3d(id, f),
    onLowest: () => store.getState().followLowest3d(id),
    // (from its mark: it, and those selected with it - each about its own place)
    onMagnify: (k, gesture) => {
      const { sel3d } = store.getState();
      store.getState().setMagnified3d(sel3d.has(id) ? [...sel3d] : [id], k, gesture);
    },
    onRisen: () => store.getState().risen3d(id),
    onHoverAtom: (atom) => store.getState().setHoveredAtom3d(id, atom),
    onSetMeasure: (measure, value) => {
      const st = store.getState();
      st.editMeasure3d(null);
      st.setMeasure3d(id, measure, value);
    },
    onEditDone: () => store.getState().editMeasure3d(null),
    onMenu: (e) => store.getState().askPdfMenu({ id, clientX: e.clientX, clientY: e.clientY, kind: "molecule3d" }),
    onOrders: () => takeOffered(store, id),
  };
  kept.set(id, made);
  return made;
}

/** Whether a molecule's props are the same as before, each by identity: React.memo's own test, said where it is used. */
export function sameMoleculeProps<P extends object>(a: P, b: P): boolean {
  const ka = Object.keys(a) as (keyof P)[];
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => Object.is(a[k], b[k]));
}
