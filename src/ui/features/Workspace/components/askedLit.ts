/**
 * What a question is about, lit in its card's drawing (components/
 * QuestionCard2D): the shade a selected atom has, so light that the letters
 * over it are read (docs/LOOK.md, *Highlights*).
 */
import { COLORS, contrastOf } from "../../../theme/colors";
import type { Model } from "../store/types";
import { SELECTION_SHADE } from "./selectionShade";

/** From where on letters are read on a ground: WCAG 2's contrast of text (1.4.3). */
export const READ_FROM = 4.5;

/** A structure as a card draws it, its atoms `about` (their places) lit; one whose own colour would not be read there, in the drawing's ink. */
export function askedLit(m: Model, about: ReadonlySet<number>): Model {
  return {
    ...m,
    atoms: m.atoms.map((a, i) => {
      if (!about.has(i)) return a;
      const lit = { ...a, highlight: SELECTION_SHADE };
      return a.color && contrastOf(a.color, SELECTION_SHADE) < READ_FROM ? { ...lit, color: COLORS.label } : lit;
    }),
  };
}
