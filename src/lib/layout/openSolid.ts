/**
 * Whether a ring system of a structure typed with no configuration at all would, drawn as a solid, state one (docs/LAYOUT-2D.md,
 * *Cages*). A solid - a whole system projected, a cage core in perspective with rings fused onto it, chairs, a drawing by forms - shows
 * every centre in it by depth alone: drawn so, the centres the text leaves open would read as one stereoisomer. Such a system is drawn
 * flat, its centres plain.
 *
 * Asked only of a system that is not a lone cage: a lone cage - camphor, a tropane, adamantane - is drawn as its solid whatever is given,
 * its shape being what the drawing is for. A structure with any configuration given - a centre or an axis, anywhere in its piece - keeps
 * its solid: the text has stated its stereo, and a centre it leaves unmarked - one of several, as sources often leave one - is read from
 * the solid as the rest are. Another piece typed beside it - a salt's ion, a second molecule - is a structure of its own.
 */
import type { Molecule, RingSystem } from "./perceive";
import { placesOf } from "./stereo";

/** Whether `sys` of `mol` holds a centre left open in a structure - its piece - that gives no configuration anywhere (the file's comment). */
export function solidStatesOpen(mol: Molecule, sys: RingSystem): boolean {
  const places = placesOf(mol);
  if (!sys.atoms.some((a) => places.centre(a) === "open")) return false;
  const piece = new Set(mol.pieces.find((p) => p.includes(sys.atoms[0])) ?? sys.atoms);
  if ((mol.input.axes ?? []).some((x) => piece.has(x.atoms[0]))) return false;
  for (const a of piece) if (places.centre(a) === "stated") return false;
  return true;
}
