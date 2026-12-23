/**
 * A bond drawn by hand on a drawing with depth - a cage, a chair laid out from its flat structure (docs/EDITOR-2D.md, *Drawn in
 * perspective*) - can make stereocentres: a methyl on a CH2 of bicyclo[3.2.1]octane makes its carbon one, and has its bridgeheads matter,
 * whose configuration changed nothing before. Where each group is, the drawing shows; and it is read from there only at an atom said to
 * show its configuration by its place (`stereoCentre`), as every atom of a ring the tool puts down is from the start, and as Clean-up says
 * of the centres it is given. So the ones the bond makes are said to: a group put at an axial place is axial, and one put between two
 * places has the page's mark. A centre that was open before, two compounds by its two ways, stays open: neither the drawing said it nor
 * does the bond.
 */
import { decidingOf } from "../../../../lib/chem/isomers";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import { stereocentresIn } from "../../../../lib/chem/perception/stereo/from2d";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import { identityInputOf } from "../chem/identityOf";
import type { Atom, Model } from "../store/types";
import { structureWith } from "./rings";

/** The most ways of giving a drawing's open centres that are gone through for which of them matter; past them every one is taken to. */
const WAYS_TRIED = 64;

/**
 * The ring atoms of `part` at a depth that are stereocentres and say nothing of it: neither shown by their places nor wedged. An atom between
 * two cages has a depth too, only so that both can be drawn: which of its groups is in front is no one's word.
 */
function unsaidIn(part: Model): Atom[] {
  const drawing = drawingOf(part);
  const is = stereocentresIn(drawing.atoms, drawing.bonds);
  const { sizeAt } = factsOf({ atoms: part.atoms.map((x) => ({ el: x.el })), bonds: drawing.bonds });
  const wedged = new Set(part.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => b.narrow));
  return part.atoms.filter((a, i) => a.z != null && !a.stereoCentre && !wedged.has(a.id) && sizeAt(i) > 0 && is(i));
}

/** The centres of `part` left open whose two ways are two compounds, by id: not the bridgeheads of bicyclo[3.2.1]octane itself, whose cage closes one way only. */
function openIn(part: Model): number[] {
  const unsaid = unsaidIn(part);
  if (!unsaid.length) return [];
  const { input } = identityInputOf(part);
  const deciding = decidingOf(input, WAYS_TRIED);
  if (!deciding) return unsaid.map((a) => a.id);
  const plain = plainHydrogenAtoms(input);
  const kept = part.atoms.filter((_, i) => !plain[i]);
  return deciding.atoms.map((i) => kept[i].id);
}

/** `model`, a bond of it drawn from atom `a` to atom `b` just now, with each stereocentre that the bond made at an atom with a depth said to be shown by its place; `before`, the drawing without it. */
export function centresMadeShown(model: Model, before: Model, a: number, b: number): Model {
  if (!before.atoms.some((x) => (x.id === a || x.id === b) && x.z != null)) return model;
  const unsaid = unsaidIn(structureWith(model, a));
  if (!unsaid.length) return model;
  const open = new Set([a, b].filter((end) => before.atoms.some((x) => x.id === end)).flatMap((end) => openIn(structureWith(before, end))));
  const made = new Set(unsaid.filter((x) => !open.has(x.id)).map((x) => x.id));
  return made.size ? { ...model, atoms: model.atoms.map((x) => (made.has(x.id) ? { ...x, stereoCentre: true as const } : x)) } : model;
}
