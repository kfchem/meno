/**
 * *Brackets around these* in a right-click menu, beside *Box around*
 * (docs/PRESENTING.md, *Brackets*): round a part of a chain, where two of
 * its single bonds go out of it, a repeat unit's brackets, one across each
 * (docs/EDITOR-2D.md, *Brackets round a repeat unit*); round atoms and
 * bonds otherwise, and whole structures, brackets that follow them; round
 * whatever else is selected, brackets where it stands. Unset where nothing
 * is selected, and for one atom or bond, or a unit in brackets already,
 * where there would be nothing to put.
 */
import type { MenuTarget } from "./PartMenu";
import type { EditorState } from "./store/types";
import { SHAPE_PAD } from "./document";
import { bracketedOf, bracketsFor, unitRound } from "./utils/bracketsRound";
import { roundBox } from "./utils/bracketsSnap";
import { freeSelected } from "./utils/orbitals";
import { structuresSelected, wholeStructures } from "./utils/menuScope";

type Box = { x0: number; y0: number; x1: number; y1: number };

/** Whether anything but atoms, bonds and the words that belong to a structure is selected - an orbital free on the page with it: one on an atom is drawn on it. */
const moreThanDrawn = (st: EditorState) =>
  !!(st.sel3d.size || st.selArrows.size || st.selPluses.size || st.selTexts.size || st.selInks.size || st.selCycles.size || st.selShapes.size || st.selPictures.size || st.selPdfs.size || st.selSlides.size || st.selFlow.sets.size || st.selFlow.steps.size) ||
  freeSelected(st).length > 0 ||
  (st.selCaptions.size > 0 && !structuresSelected(st));

export function bracketsAround(store: { getState(): EditorState }, menu: Pick<MenuTarget, "kind" | "id" | "selection">, selectedBox: () => Box | null | undefined): (() => void) | undefined {
  const st = store.getState();
  const own = menu.kind === "atom" || menu.kind === "bond";
  if (menu.selection !== "here" && !own) return undefined;
  const drawn = st.sel.atoms.size + st.sel.bonds.size > 0;
  if (!drawn || moreThanDrawn(st)) {
    if (menu.selection !== "here") return undefined;
    return () => {
      const b = selectedBox();
      if (b) store.getState().addShape({ kind: "brackets", x0: b.x0 - SHAPE_PAD, y0: b.y0 - SHAPE_PAD, x1: b.x1 + SHAPE_PAD, y1: b.y1 + SHAPE_PAD });
    };
  }
  const ids = bracketedOf(st.sel, st.model);
  if (bracketsFor(st.model, ids) === "unit") return unitRound(st.model, ids) != null ? undefined : () => void store.getState().bracketUnit(ids);
  // (one atom that is a structure by itself - an ammonium ion - is round it whole)
  if (st.sel.atoms.size + st.sel.bonds.size === 1 && !wholeStructures(st)) return undefined;
  // (following them, whatever becomes of them)
  return () => {
    const now = store.getState();
    const b = roundBox(now, ids);
    if (b) now.addShape({ kind: "brackets", ...b, around: [...ids] });
  };
}
