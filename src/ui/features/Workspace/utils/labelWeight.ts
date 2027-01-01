import { setBold, showsLabel, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { layoutAtomOf } from "../layoutOptions";
import type { Model } from "../store/types";

/**
 * Whether the labels of the atoms `ids` are bold - by their own weight, or the style's - (docs/EDITOR-2D.md, *Label weight*): `bold` null, where some are and some are not. Of the
 * labels drawn alone - a carbon that is a corner has none; null, where none of the atoms has one.
 */
export function labelWeightOf(model: Pick<Model, "atoms" | "bonds">, ids: ReadonlySet<number>, opts: LayoutOptions): { bold: boolean | null } | null {
  if (!ids.size) return null;
  const bonded = new Set(model.bonds.flatMap((b) => [b.a, b.b]));
  // (an atom alone has its label whatever it is: CH4)
  const labelled = model.atoms.filter((a) => ids.has(a.id) && (!bonded.has(a.id) || showsLabel(layoutAtomOf(a), opts)));
  const bold = new Set(labelled.map((a) => setBold(a, opts)));
  return bold.size ? { bold: bold.size > 1 ? null : bold.has(true) } : null;
}
