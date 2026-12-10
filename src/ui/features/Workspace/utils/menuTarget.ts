import type { ColourTarget } from "../ColourCard";
import type { MenuTarget } from "../PartMenu";
import type { EditorState } from "../store/types";
import type { Ref } from "../../../../lib/chem/reference";
import { ringThere } from "./rings";

/** What a right-click menu's part is looked for in. */
type Parts = Pick<
  EditorState,
  "model" | "captions" | "pdfs" | "pictures" | "texts" | "arrows" | "pluses" | "relations" | "slides" | "shapes" | "inks" | "cycles" | "molecules3d" | "sets" | "steps" | "wires"
>;

const has = (items: readonly { id: number }[], id: number | null) => id != null && items.some((x) => x.id === id);

/**
 * Whether a right-click menu is about the drawing - an atom, a bond, a ring,
 * or a selection with the drawing in it - so that a change to the drawing
 * may have taken what it is about. A step's, a set's, a molecule in 3D's or
 * a page object's menu is not: it goes only when its own part does
 * (`menuTargetGone`), not with every change to the drawing.
 */
export function aboutDrawing(target: MenuTarget): boolean {
  return target.kind === "atom" || target.kind === "bond" || target.kind === "ring" || (target.selection !== "none" && target.drawing !== false);
}

/**
 * Where an electron-pushing arrow begun from a right-click menu leaves
 * (docs/EDITOR-2D.md, *Electron-pushing arrows*): the atom or the bond the
 * menu is of - the right-click selected it, alone where it was not selected,
 * and the arrow leaves it whatever else is selected with it; null on any
 * other menu. (With whole structures selected the menu leaves the entries
 * out itself: PartMenu, `scope.whole`.)
 */
export function pushFromMenu(target: Pick<MenuTarget, "kind" | "id">): Ref | null {
  if (target.id == null) return null;
  if (target.kind === "atom") return { atom: target.id };
  if (target.kind === "bond") return { bond: target.id };
  return null;
}

/**
 * Whether the part a right-click menu was opened on is no longer there -
 * undone away, deleted by a key, taken by a job's end - so that the menu
 * is not left open over nothing, its commands for what is gone. A menu on
 * empty space is about nothing that can go.
 */
export function menuTargetGone(target: MenuTarget, s: Parts): boolean {
  const { kind, id } = target;
  switch (kind) {
    case null:
      return false;
    case "atom":
    case "ring":
      return !has(s.model.atoms, id);
    case "bond":
      return !has(s.model.bonds, id);
    case "caption":
      return !has(s.captions, id);
    case "pdf":
      return !has(s.pdfs, id);
    case "picture":
      return !has(s.pictures, id);
    case "text":
      return !has(s.texts, id);
    case "arrow":
      return !has(s.arrows, id);
    case "plus":
      return !has(s.pluses, id);
    case "push":
      return !has(s.relations, id);
    case "slide":
      return !has(s.slides, id);
    case "shape":
      return !has(s.shapes, id);
    case "ink":
      return !has(s.inks, id);
    case "cycle":
      return !has(s.cycles, id);
    case "molecule3d":
      return !has(s.molecules3d, id);
    case "chip":
      // (a molecule's, gone with it; a stack of drawings' is no molecule's)
      return id != null && !has(s.molecules3d, id);
    case "measure3d": {
      const m = s.molecules3d.find((x) => x.id === id);
      return !m || (target.measure != null && !(m.measures ?? []).some((x) => x.id === target.measure));
    }
    case "set":
      return !has(s.sets, id);
    case "step":
      return !has(s.steps, id);
    case "wire":
      return !has(s.wires, id);
  }
}

/**
 * Whether anything a colour card is for has gone - an atom, a bond, a ring
 * (its atoms, or its closing bond), an arrow, words, a shape, writing - so
 * that the card closes, as a menu over a part gone does: an undo with the
 * card open left its swatches acting on what was no longer drawn.
 */
export function colourTargetGone(target: ColourTarget, s: Parts): boolean {
  const all = (ids: readonly number[] | undefined, items: readonly { id: number }[]) => (ids ?? []).every((id) => has(items, id));
  return !(
    all(target.atoms, s.model.atoms) &&
    all(target.bonds, s.model.bonds) &&
    target.rings.every((k) => ringThere(s.model, k)) &&
    all(target.pushes, s.relations) &&
    all(target.arrows, s.arrows) &&
    all(target.captions, s.captions) &&
    all(target.shapes, s.shapes) &&
    all(target.inks, s.inks)
  );
}
