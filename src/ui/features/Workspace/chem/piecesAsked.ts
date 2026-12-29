/** The structures a Clean-up is asked about (chem/cleanUp). */
import { labelRead, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { chemistry } from "../../../../lib/chem/molecule";
import type { Model } from "../store/types";
import { eachOn, fragmentsHolding, fragmentsOf } from "./pieces";
import { heldTogether } from "./structuresIn";

/**
 * The pieces a Clean-up of `around` takes - those holding it, or every one on the page - each as it is (`partOf`): each with a bond,
 * and, `lone`, each label alone that Clean-up judges (`loneLabel`). A structure of several parts is laid out piece by piece.
 */
export function piecesAsked(model: Model, around: number | Iterable<number> | null, lone: boolean): Model[] {
  const bonded = new Set(model.bonds.flatMap((b) => [b.a, b.b, ...(b.endpoints ?? [])]));
  const ids =
    around == null
      ? [...fragmentsOf(model, false), ...(lone ? model.atoms.filter((a) => !bonded.has(a.id)).map((a) => new Set([a.id])) : [])]
      : fragmentsHolding(model, typeof around === "number" ? [around] : around, false);
  const each = eachOn(model, ids);
  return ids.map((p, i) => heldTogether(model, p, each[i])).filter((part) => part.bonds.length > 0 || (lone && loneLabel(part)));
}

/**
 * Whether an atom is a label a Clean-up judges (docs/EDITOR-2D.md, *Clean up with options*): a group or formula's label - an
 * abbreviation, or a group held under an element's symbol - with nothing on the atom its group would not say again: no charge, isotope,
 * map, R group, or configuration of its own. Judged where Meno draws it out (`labelsOut`); a label it cannot - R, X, words it has no
 * group for - stays as it is.
 */
export function labelJudged(a: Model["atoms"][number]): boolean {
  if (a.el === "*" || (!a.abbrev && isElementSymbol(a.el)) || a.stereoCentre) return false;
  return Object.keys(chemistry(a)).every((k) => k === "abbrev");
}

/** Whether a piece is a label alone that Clean-up judges: one atom, a label (`labelJudged`) that stands for atoms bonded together. */
export function loneLabel(part: Model): boolean {
  if (part.atoms.length !== 1 || part.bonds.length) return false;
  const a = part.atoms[0];
  if (!labelJudged(a)) return false;
  return !!(a.abbrev ?? labelRead(a, standingBeside(part)(a.id)))?.bonds.length;
}
