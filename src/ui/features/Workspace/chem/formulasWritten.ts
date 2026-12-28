/**
 * Structures said by their formulas, wherever a person reads one: what Clean-up and a reaction's atom map name a structure by, and what a
 * page that shows a drawing says of it. It counts, and lays nothing out, so that it is had without the layout (src/web/structure/picture).
 */
import { isElementSymbol } from "../../../../lib/chem/elements";
import { formulaOf } from "../../../../lib/io/coordinates";
import { undrawnHydrogens } from "../../../../lib/layout/drawingOf";
import type { Model } from "../store/types";
import { structuresApart } from "./pieces";

/** A structure's formula as Hill writes one, its H carried counted as the page counts them (`undrawnHydrogens`); a label not an element written as it is. */
export function partFormula(part: Model): string {
  // (each atom's undrawn H as the page counts them - chem/drawing `undrawnHydrogens`: a dative, coordination or hydrogen bond as a
  //  drawing counts it, a valence a file sets first - so the formula said is the compound's: H3N->BH3 is BH6N; the chemistry check's
  //  ruling)
  const hs = undrawnHydrogens(part);
  const atoms: { el: string }[] = [];
  for (const a of part.atoms) {
    if (a.el === "*") continue;
    // (a held group's label written as it reads - the reader's mark stays out of a text a person sees; counted as the name it is)
    atoms.push({ el: a.el });
    // (a label not an element - an abbreviation - carries none counted here)
    for (let k = 0; k < (hs.get(a.id) ?? 0); k++) atoms.push({ el: "H" });
  }
  // (and its charge, as a formula writes one: NH4+, SO4 2-)
  const charge = part.atoms.reduce((t, a) => t + (a.charge ?? 0), 0);
  return formulaOf(atoms) + (charge ? `${Math.abs(charge) > 1 ? ` ${Math.abs(charge)}` : ""}${charge > 0 ? "+" : "-"}` : "");
}

/** Atoms whose hydrogens are written before them where they stand alone: H2O, HCl. */
const HYDROGENS_FIRST = new Set(["O", "S", "Se", "Te", "F", "Cl", "Br", "I"]);

/** Structures named in a sentence, each by its formula: "HCl", "H2O and CH4O", "2 HCl". */
export function structuresNamed(model: Model, structures: readonly (readonly number[])[]): string {
  const named = structures.map((ids) => {
    const part = { atoms: model.atoms.filter((a) => ids.includes(a.id)), bonds: model.bonds.filter((b) => ids.includes(b.a) && ids.includes(b.b)) } as Model;
    const formula = partFormula(part);
    const [only, ...more] = part.atoms;
    // (an atom alone as its label is written: the hydrogens a formula in Hill's order writes by the alphabet)
    const written = !more.length && isElementSymbol(only.el) ? new RegExp(`^(?:(${only.el})(H\\d*)|(H\\d*)(${only.el}))(?![a-z])(.*)$`).exec(formula) : null;
    if (!written) return formula;
    const [hydrogens, charge] = [written[2] ?? written[3], written[5]];
    return `${HYDROGENS_FIRST.has(only.el) ? hydrogens + only.el : only.el + hydrogens}${charge}`;
  });
  const each = [...new Set(named)].map((name) => ({ name, n: named.filter((of) => of === name).length })).map(({ name, n }) => (n > 1 ? `${n} ${name}` : name));
  return each.length > 1 ? `${each.slice(0, -1).join(", ")} and ${each[each.length - 1]}` : (each[0] ?? "");
}

/** A whole drawing named so: its one structure's formula, or each of its structures', what a hydrogen bond alone joins being two. */
export function drawingNamed(model: Model): string {
  const structures = structuresApart({ atoms: model.atoms, bonds: model.bonds.filter((b) => !b.hydrogen) });
  return structuresNamed(model, structures.map((s) => s.atoms.map((a) => a.id)));
}
