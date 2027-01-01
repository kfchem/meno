import { boldMadeUp, weightName, weightSet } from "../../../../lib/chem/labelFonts";
import { labelSetOf, labelWeightAt, showsLabel, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { layoutAtomOf } from "../layoutOptions";
import type { Model } from "../store/types";

/**
 * Whether the labels of the atoms `ids` are set to stand out (docs/EDITOR-2D.md, *Label weight*): `bold` null, where some are and some are not. `names`: what the two weights are called, the made-up bold said to be so. Of the
 * labels drawn alone - a carbon that is a corner has none; null, where none of the atoms has one.
 */
export function labelWeightOf(model: Pick<Model, "atoms" | "bonds">, ids: ReadonlySet<number>, opts: LayoutOptions): { bold: boolean | null; names: [string, string] } | null {
  if (!ids.size) return null;
  const bonded = new Set(model.bonds.flatMap((b) => [b.a, b.b]));
  // (an atom alone has its label whatever it is: CH4)
  const labelled = model.atoms.filter((a) => ids.has(a.id) && (!bonded.has(a.id) || showsLabel(layoutAtomOf(a), opts)));
  const family = labelSetOf(opts).fontFamily;
  const heaviest = weightSet(family, opts.labelWeight, "bold");
  const plain = weightSet(family, opts.labelWeight, "regular");
  // (a typeface of one weight, a bold one: nothing to choose)
  if (heaviest === plain) return null;
  const bold = new Set(labelled.map((a) => labelWeightAt(a, opts) === heaviest));
  return bold.size ? { bold: bold.size > 1 ? null : bold.has(true), names: [weightName(plain), weightName(heaviest, boldMadeUp(family))] } : null;
}
