/**
 * An atom's lone pairs, the one count: how many pairs of its own valence electrons no bond takes. What an electron-pushing arrow
 * leaves from (docs/EDITOR-2D.md, *Electron-pushing arrows*), and what the CIP's conventions count at a centre, asked of the atom
 * as they leave it (lib/chem/cip/prepare `lonePairs`). Which atoms of three keep a configuration by their lone pair is another
 * question, with its own rule (./stereo/lonePairs).
 *
 * For a main-group atom: its valence electrons (./hydrogens `VALENCE_ELECTRONS`), less its charge, less the valence its bonds and
 * hydrogens take, less its unpaired electrons, in pairs. The count is formal, as the drawing has the atom: an amide's N has one, a
 * pyrrole's N one, whatever their rings or carbonyls make of them. None is said for an atom whose valence electrons the table does
 * not hold: a transition metal, an alkali or alkaline-earth metal, a label - a metal's d electrons are no lone pairs here. (A label on
 * the page is asked with its group drawn out, of the atom that carries its bonds: Workspace/utils/pushes `lonePairsOn`.)
 */
import { lender, lentBond } from "./lentBond";
import { VALENCE_ELECTRONS, valenceCounts, valenceOrder, type CountedAtom, type CountedBond, type Radical } from "./hydrogens";

/**
 * How many lone pairs an atom of `el` keeps: its valence electrons, less its `charge`, less the valence its bonds and hydrogens take
 * (`valenceTaken`: a lent bond's pair counted at the atom that lends it, `electronsBonded`), less its `unpaired` electrons
 * (`unpairedOf`), halved - none, never fewer. NH4+ none, BH4- none, H3O+ one, water two, chloride four, a carbanion one, a
 * nitro group's N+ none; none for an element the table does not hold, a metal.
 */
export function lonePairsAt(el: string, charge: number, valenceTaken: number, unpaired: number): number {
  const electrons = VALENCE_ELECTRONS[el];
  if (electrons == null) return 0;
  return Math.max(0, Math.floor((electrons - charge - valenceTaken - unpaired) / 2));
}

/** The electrons a radical leaves unpaired: a doublet's one, a triplet's two. A singlet's two are paired - a singlet carbene's lone pair. */
export function unpairedOf(radical: Radical | undefined): number {
  return radical === "doublet" ? 1 : radical === "triplet" ? 2 : 0;
}

/**
 * The valence each atom's bonds and hydrogens take, by index, as its lone pairs are counted (`lonePairsAt`): the one count's
 * (./hydrogens `valenceCounts`: a bond by its order, an aromatic one by its Kekulé order, the hydrogens given or counted) - but a lent
 * bond (./lentBond `lentBond`) by the electrons it takes of each end: its pair, two, of the atom that lends it (`lender`), none of the
 * atom it is lent to. Me3N->O's N has none left and its O three; H3N->BH3's N none; a phosphine's P on a metal none. A hydrogen bond
 * takes none of either.
 */
export function electronsBonded(atoms: readonly CountedAtom[], bonds: readonly (CountedBond & { endpoints?: readonly unknown[] })[]): number[] {
  const { sum, hs } = valenceCounts(atoms, bonds);
  const taken = atoms.map((_, i) => Math.round(sum[i]) + hs[i]);
  for (const b of bonds) {
    if (!lentBond(b) || b.a === b.b || !atoms[b.a] || !atoms[b.b]) continue;
    const donor = lender(b, atoms);
    for (const [end, other] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      // (what the one count took of it for the bond, given back: as ./hydrogens `valenceCounts` takes it)
      const counted = valenceOrder(b, atoms[end].el, end === b.b ? atoms[other].el : undefined);
      taken[end] += (end === donor ? 2 : 0) - counted;
    }
  }
  return taken;
}
