import type { MarkPlaces } from "../document";
import type { EditorState } from "../store/types";
import { marksAtOf, turned, turnedArrows, turnedBy } from "./selection";
import { arrowsAlone, selectionScheme, wordsLeft } from "./selectionScheme";
import { withDoubleHydrogens } from "../configuration/doubleHydrogens";

type Pt = { x: number; y: number };
type Of = Pick<EditorState, "model" | "sel" | "arrows" | "pluses" | "captions" | "selArrows" | "selPluses" | "selCaptions" | "docStyle">;

/** What a turn of part of the drawing puts, at one angle: where each atom goes, and what is carried round with them. */
export type TurnedAt = { moves: { id: number; x: number; y: number }[]; marks?: Pick<MarkPlaces, "arrows" | "pluses" | "captions" | "wordsLeft" | "markAts"> };

/**
 * A turn of the atoms `turning` about `about` (docs/EDITOR-2D.md, *Turning*), worked out from the page as it begins (`st`), for any
 * angle after (radians, anticlockwise): the atoms carried round; the marks put by hand on them turned with them; the arrows, "+" signs
 * and words among them, and those selected for themselves, carried round too - the words' places, their letters upright - as a drag
 * takes them; and the words over an arrow carried that are not in it themselves left where they stand, an arrow and its words being
 * two things. The turn handle's frames and a conversation's `turn` both end in it, then in `moveAtoms`.
 */
export function turnOf(st: Of, turning: ReadonlySet<number>, about: Pt): (angle: number) => TurnedAt {
  const model0 = st.model;
  const atoms = new Set(turning);
  const from = model0.atoms.filter((a) => atoms.has(a.id)).map((a) => ({ id: a.id, x: a.x, y: a.y }));
  const among = selectionScheme(st, atoms);
  const words = among.captions;
  const left = wordsLeft(st.captions, among.arrows, words);
  const arrows = left.length ? arrowsAlone(st, among.arrows, words) : among.arrows;
  const scheme = among.arrows.length || among.pluses.length || words.length;
  return (angle) => {
    const markAts = marksAtOf(model0, atoms, turnedBy(angle));
    const marks = {
      ...(scheme ? { arrows: turnedArrows(arrows, about, angle), pluses: turned(among.pluses, about, angle), captions: turned(words, about, angle), wordsLeft: left } : {}),
      ...(markAts ? { markAts } : {}),
    };
    return { moves: withDoubleHydrogens(model0, turned(from, about, angle)), ...(Object.keys(marks).length ? { marks } : {}) };
  };
}

/** The middle of the atoms `ids` of `model`, as the turn handle turns them about: the middle of the box round their places. */
export function atomsMiddle(model: Pick<EditorState["model"], "atoms">, ids: ReadonlySet<number>): Pt | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const a of model.atoms) {
    if (!ids.has(a.id)) continue;
    x0 = Math.min(x0, a.x);
    y0 = Math.min(y0, a.y);
    x1 = Math.max(x1, a.x);
    y1 = Math.max(y1, a.y);
  }
  return x0 <= x1 ? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 } : null;
}
