import { bondKind, showsLabel, type LayoutOptions } from "../../../../lib/chem/layout2d";
import type { LineWeight } from "../../../../lib/chem/weight";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";

/** How heavy a part of a drawing is: its bonds thin or thick, or regular - its labels bold where they are thick. */
export type Weight = LineWeight | "regular";

/** What a menu's *Weight* says of the atoms and bonds it is on (docs/EDITOR-2D.md, *Weight*). */
export type WeightNow = {
  /** How heavy they are, all of them; null, where not all alike. */
  now: Weight | null;
  /** The weights they can be given: with bonds among them, thin, regular or thick; labels alone, regular or bold (`thick`). */
  weights: readonly Weight[];
  /** Whether it is of labels alone, whose thick is said as Bold. */
  labels: boolean;
};

/**
 * How heavy the atoms and bonds of `parts` are drawn, by what of them is drawn: the labels - a carbon that is a corner has none - and
 * the bonds but the bold ones, whose width says which side is nearer. Null where nothing of them can be heavier or lighter.
 */
export function weightOf(model: Pick<Model, "atoms" | "bonds">, parts: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> }, opts: LayoutOptions): WeightNow | null {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const lines = model.bonds.filter((b) => parts.bonds.has(b.id) && layoutBonds([b], index).some((l) => bondKind(l) !== "bold"));
  const bonded = parts.atoms.size ? new Set(model.bonds.flatMap((b) => [b.a, b.b])) : new Set<number>();
  // (an atom alone has its label whatever it is: CH4)
  const labels = model.atoms.filter((a) => parts.atoms.has(a.id) && (!bonded.has(a.id) || showsLabel(layoutAtomOf(a), opts)));
  if (!lines.length && !labels.length) return null;
  const said = new Set<Weight>(lines.map((b) => b.weight ?? "regular"));
  const bold = new Set(labels.map((a) => a.weight === "bold"));
  if (!lines.length) return { now: bold.size > 1 ? null : bold.has(true) ? "thick" : "regular", weights: ["regular", "thick"], labels: true };
  const [now] = said;
  // (labels are bold with thick bonds, and with no others)
  const alike = said.size === 1 && !bold.has(now !== "thick");
  return { now: alike ? now : null, weights: ["thin", "regular", "thick"], labels: false };
}
