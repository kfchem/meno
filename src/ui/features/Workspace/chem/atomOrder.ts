/**
 * *Atom order* of a structure drawn: each atom's place in it as *3D structure* makes it, counted from 1 - and what is no atom of the
 * molecule counted in none: a haptic bond's star (*), and a label bonded to a metal through its ring or its pi system (Cp, cod), whose
 * place in the block the plugin is asked with is that system's star (chem/etaBound, lib/chem/molWriter); on an atom that is no metal such a
 * label is a group by one of its atoms (Cp* on a carbon), read there as the block reads it. One count for the drawing's numbers
 * (utils/drawnNumbers `ownOrder`) and for the rows kept with a molecule in 3D (chem/placesSaid), which name its atoms by it.
 */
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import { labelRead, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";
import { etaBound } from "./etaBound";

/** Each atom's number in `part`, a structure drawn, by its place there; null for what is none of its atoms. */
export function atomOrder(part: Model): (number | null)[] {
  const label = (a: Model["atoms"][number]) => a.el !== "*" && (!!a.abbrev || !isElementSymbol(a.el));
  const written = part.atoms.some(label) ? etaBound(part).atoms : part.atoms;
  const beside = standingBeside(part);
  let k = 0;
  return part.atoms.map((a, i) => {
    const group = label(a) ? (written[i].abbrev ?? labelRead(a, beside(a.id)) ?? abbreviationStructure(a.el)) : null;
    return a.el === "*" || group?.atoms[group.attach[0] ?? 0]?.el === "*" ? null : ++k;
  });
}
