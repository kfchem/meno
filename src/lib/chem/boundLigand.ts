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
import { placedStructure, type WayOut } from "./abbreviationPlace";
import { drawnLent, ligandWith, type Labelled } from "./labelOnBonds";
import { ligandStructure, namedLigand } from "./ligands";
import { bindsRingNamed, drawnRoundMetal } from "./perception/elements";
import type { AbbreviationStructure } from "./molecule";

/**
 * Whether a label on a `metal` that names a ligand only in a complex names it there: on a transition metal any; on a metal of groups 1 and 2
 * cyclopentadienyl alone (perception/elements `bindsRingNamed`), as Cp* is bound on any metal - an allyl on magnesium is the group.
 */
export const boundByName = (label: Labelled, metal: string): boolean =>
  drawnRoundMetal.has(metal) || (bindsRingNamed.has(metal) && namedLigand((typeof label === "string" ? label : label.el).trim(), true)?.ligand.label === "Cp");

/**
 * The ligand `label` names, as bound in a complex, laid off toward its
 * metal (`toMetal`, from the label, and the bond there as it is drawn: a
 * pair lent by an arrow is counted so); null where it names none bound so. A
 * ligand that binds as an anion (Cp, through its ring) is written neutral,
 * as a label on a metal is drawn: the plugin counts the ring's charge. One
 * set at the label (an atom given, with it) is on the atom it is bound by.
 */
export function boundLigandStructure(label: Labelled, toMetal: WayOut): AbbreviationStructure | null {
  const { el, charge = 0 } = typeof label === "string" ? { el: label } : label;
  const named = namedLigand(el.trim(), true);
  if (!named?.ligand.inComplex) return null;
  const { anionic, double, ...s } = ligandStructure(named.ligand, named.descriptor);
  const net = s.atoms.reduce((q, x) => q + (x.charge ?? 0), 0);
  const atoms = net ? s.atoms.map(({ charge: _charge, ...atom }) => atom) : s.atoms;
  const pi = new Set((s.haptic ?? []).map((h) => h.star));
  const lends = s.attach.map((at, k) => !anionic[k] && !double[k] && !pi.has(at));
  const bound = ligandWith({ ...s, atoms, ...(lends.some(Boolean) ? { lends } : {}) }, charge, drawnLent(toMetal));
  return bound && placedStructure(bound, toMetal, NOMINAL_BOND_LENGTH);
}
