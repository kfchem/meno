/**
 * A label bonded to a metal that names a ligand only in a complex - Cp,
 * allyl, CO, =CHPh - written out as that ligand, the way it is bound: a pi
 * system through all its atoms, to a star at its centre (a multi-centre
 * bond), a neutral donor by a coordination bond - not as the group the
 * label names elsewhere (Cp as a group is cyclopentadienyl bound by one
 * carbon). One structure for every place a drawing is written out: a file
 * (molWriter), and the plugin asked about it (etaBound), so that a file
 * Meno wrote reads back as it was drawn.
 */
import { NOMINAL_BOND_LENGTH } from "./acs";
import { placedStructure } from "./abbreviationPlace";
import type { Labelled } from "./labelOnBonds";
import { boundLigandRead, type WayOut } from "./labelRead";
import type { AbbreviationStructure } from "./molecule";

/**
 * The ligand `label` names, as bound in a complex, laid off toward its
 * metal (`toMetal`, from the label, and the bond there as it is drawn: a
 * pair lent by an arrow is counted so); null where it names none bound so. A
 * ligand that binds as an anion (Cp, through its ring) is written neutral,
 * as a label on a metal is drawn: the plugin counts the ring's charge. One
 * set at the label (an atom given, with it) is on the atom it is bound by.
 */
export function boundLigandStructure(label: Labelled, toMetal: WayOut): AbbreviationStructure | null {
  const bound = boundLigandRead(label, toMetal);
  return bound && placedStructure(bound, toMetal, NOMINAL_BOND_LENGTH);
}
