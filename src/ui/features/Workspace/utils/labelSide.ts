import { ELEMENTS } from "../../../../lib/chem/elements";
import { layoutMolecule, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { LABEL_SIDES, type LabelSide } from "../../../../lib/layout/names";
import { fragmentOf } from "../chem/cleanUp";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";

const SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));

/** Each side's name as the atom's menu says it. */
export const LABEL_SIDE_NAMES: Record<LabelSide, string> = { left: "Left", right: "Right", above: "Above", below: "Below" };

/**
 * The sides the label of atom `id` can be set to run to (store/types `Atom.labelSide`), as the drawing lays it out with `opts`:
 * left and right, and above and below too, for an element's label with H to place (OH, NH, NH2); left and right for a group's
 * label of more than one letter (OMe, CO2Et, PPh3, TMS). None - null - for an atom drawn with no label, or a label with nothing
 * to place: Cl, a lone letter, an Rgroup, an atom list.
 */
export function labelSidesOf(model: Model, id: number, opts: LayoutOptions): readonly LabelSide[] | null {
  const a = model.atoms.find((x) => x.id === id);
  if (!a || a.el === "R#" || a.rgroups?.length || a.list) return null;
  // (its structure laid out as the page lays it out, the side it may be set to left out: what it is drawn with whatever the side)
  const part = fragmentOf(model, id);
  const atoms = model.atoms.filter((x) => part.has(x.id));
  const index = new Map(atoms.map((x, i) => [x.id, i]));
  const { labelSide: _s, ...free } = a;
  const laid = layoutMolecule(
    atoms.map((x) => layoutAtomOf(x.id === id ? free : x)),
    layoutBonds(model.bonds.filter((b) => index.has(b.a) && index.has(b.b)), index),
    opts,
    1,
  );
  const label = laid.texts.find((t) => t.atom === index.get(id) && !t.beside);
  if (!label?.runs) return null;
  const element = SYMBOLS.has(a.el) && !a.abbrev;
  if (element) {
    // (its H: a run of its own beside the symbol - the symbol's own H, a hydrogen atom drawn, is none)
    return label.runs.some((r, k) => k !== label.anchorRun && r.text === "H" && !r.sub && !r.sup) ? LABEL_SIDES : null;
  }
  const letters = label.runs.filter((r) => !r.mark).reduce((n, r) => n + [...r.text].length, 0);
  return letters > 1 ? LABEL_SIDES.slice(0, 2) : null;
}
