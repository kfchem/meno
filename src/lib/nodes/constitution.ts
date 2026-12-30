/** What makes two structures one constitution, and the key they are grouped by. */
import type { Entry } from "../entry";
import { constitutionKey } from "../chem/identity";
import type { LayoutInput } from "../layout/perceive";

/** An entry's structure as Meno's identity reads it: each atom by its element - with its isotope, where it has one - and charge, and its bonds; no stereochemistry, which the entry's record does not hold. */
export function constitutionOf(e: Pick<Entry, "structure">): LayoutInput {
  return {
    atoms: e.structure.atoms.map((a) => ({ el: a.isotope ? `${a.isotope}${a.el}` : a.el, ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: e.structure.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, ...(b.quadruple ? { quadruple: true as const } : {}) })),
  };
}

/**
 * The key of an entry's group by constitution: its constitution's key (lib/chem/identity `constitutionKey` of `constitutionOf`) -
 * `known`, where the caller has it already, worked out off the drawing thread - and its charge and spin, a skeleton's none.
 * *As conformers* and *Join as conformers* take one compound by it too, with its stereoisomer.
 */
export const constitutionGroupKey = (e: Pick<Entry, "structure" | "species">, known?: string): string =>
  `${known ?? constitutionKey(constitutionOf(e))}|${e.species ? `${e.species.charge}|${e.species.multiplicity}` : "skeleton"}`;
