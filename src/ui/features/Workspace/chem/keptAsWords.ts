/**
 * Whether an atom's label is words, none of it chemistry Meno reads: letters that read as nothing, or a compound's name or formula - MeOH,
 * THF, NH3 - on an atom that has bonds it is no part of (lib/chem/labelOnBonds): what is said where one is written, and where a bond is
 * drawn to one, so that no atom is lost in silence.
 */
import { labelRead, waysOut } from "../../../../lib/chem/abbreviationPlace";
import { abbreviationOf, readsAsNothing } from "../../../../lib/chem/abbreviations";
import { bondsWanted } from "../../../../lib/chem/labelOnBonds";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";

/**
 * What the label of atom `id` is where it is words: letters that read as `"nothing"`, a `"compound"` on a bond, or an atom with what it
 * carries that has fewer bonds than it takes - CHOH, CO at an end -, `"short"`, a group once the other bond is drawn. Null where it is an
 * element, a group or a sign for one.
 */
export function keptAsWords(model: Pick<Model, "atoms" | "bonds">, id: number): "nothing" | "compound" | "short" | null {
  const a = model.atoms.find((x) => x.id === id);
  if (!a || a.abbrev || isElementSymbol(a.el) || a.el === "R#" || a.el === "*") return null;
  const ways = waysOut(a, model.bonds, (n) => model.atoms.find((x) => x.id === n));
  if (ways.length && labelRead(a.el, ways)) return null;
  if (ways.length && bondsWanted(a.el, ways)) return "short";
  if (readsAsNothing(a.el)) return "nothing";
  return ways.length && abbreviationOf(a.el) ? "compound" : null;
}

/** The first compound's label of `after` that a bond drawn has made words: none of `before`'s, and there with no bond of its own, or none. */
export function madeWords(before: Pick<Model, "atoms" | "bonds">, after: Pick<Model, "atoms" | "bonds">): string | null {
  const a = after.atoms.find((x) => keptAsWords(after, x.id) === "compound" && before.atoms.some((y) => y.id === x.id && y.el === x.el) && !keptAsWords(before, x.id));
  return a?.el ?? null;
}
