/**
 * Too many bonds, the one rule: which atoms of a structure have more bonds than their element takes at their charge. The page's ring,
 * *Check structures* and *Enumerate*, a file written and a figure read all ask it, so that one structure is never fine in one place
 * and wrong in another.
 *
 * What a bond takes of an atom's valence is what the hydrogens are counted by (./hydrogens `valenceCounts`, `valenceOrder`): an aromatic
 * bond by its Kekulé order, a dative bond none of its donor's and two of the atom it is lent to, unless that atom has an empty place for
 * the pair. So an atom the count leaves with no hydrogen and one bond too many is the atom this rule marks, and no other.
 */
import { coordinatedByDonors, halogens, takesPairGroup13 } from "./elements";
import { mostBonds, valenceCounts, type CountedAtom, type CountedBond } from "./hydrogens";

/** An atom's bonds past what it takes: their orders summed with its hydrogens stated (`valence`), and the most it takes, where one is said. */
export type OverBond = { valence: number; most?: number; /** It has too many only with its dashed bonds counted: a transition state's bonds half made or half broken (molWriter `overBondedDrawn`). */ partial?: true };

/** The most charge an atom carries, either way: a C4- or an Sn4+, no more. */
export const MOST_CHARGE = 4;

/**
 * The atoms that lend a pair from a plain single bond to a group-13 atom drawn with one bond more than it takes - an amine-borane, Me3N-BH3,
 * an etherate, drawn without their charges: the non-metals of groups 15 and 16, uncharged. Not a halogen: BF4 drawn with no charge is a
 * tetrafluoroborate whose minus is not drawn, not a fluoronium lending to BF3.
 */
const LENDS_PAIR = new Set(["N", "P", "As", "Sb", "O", "S", "Se", "Te"]);

/** The rule's count (`valenceTaken`), and each halogen's bonds to what its higher valences are not to. */
function counted(atoms: readonly CountedAtom[], bonds: readonly CountedBond[]): { taken: (number | null)[]; plain: number[] } {
  const { sum } = valenceCounts(atoms, bonds);
  const taken = atoms.map((a, i) => Math.round(sum[i]) + (a.hs ?? 0));
  // (each atom bonded to a metal donors coordinate; and each halogen's bonds to what its higher valences are not to)
  const byMetal = new Set<number>();
  const plain = atoms.map(() => 0);
  for (const b of bonds) {
    if (b.hydrogen) continue;
    for (const [end, other] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      const el = atoms[end]?.el ?? "";
      const to = atoms[other]?.el ?? "";
      if (coordinatedByDonors.has(to)) byMetal.add(end);
      if (halogens.has(el) && !(el === "I" ? ["O", "F", "C", ...halogens] : ["O", "F"]).includes(to)) plain[end] += b.dative || b.coordination ? 0 : b.order;
    }
  }
  // (an adduct drawn with a plain line: its bond the donor's pair, one to each acceptor - from a donor past its own most where there is
  //  one: Me3N-B(NMe2)3's NMe3, not one of the amides)
  atoms.forEach((x, acceptor) => {
    if (!takesPairGroup13.has(x.el) || x.charge || taken[acceptor] !== (mostBonds(x.el, 0, x.radical) ?? -1) + 1) return;
    const donors = bonds.flatMap((b) => {
      if (b.order !== 1 || b.dative || b.coordination || b.hydrogen || (b.a !== acceptor && b.b !== acceptor)) return [];
      const donor = b.a === acceptor ? b.b : b.a;
      const d = atoms[donor];
      return d && LENDS_PAIR.has(d.el) && !d.charge ? [donor] : [];
    });
    const donor = donors.find((d) => taken[d] > (mostBonds(atoms[d].el, 0, atoms[d].radical) ?? Infinity)) ?? donors[0];
    if (donor == null) return;
    taken[acceptor] -= 1;
    taken[donor] -= 1;
  });
  return { taken: taken.map((t, i) => (coordinatedByDonors.has(atoms[i].el) || byMetal.has(i) ? null : t)), plain };
}

/**
 * Each atom's valence as the rule counts it (`overBonded`): its bonds' orders summed with its hydrogens stated, an adduct's plain line taking
 * none of either atom's - or null for an atom it never judges, a metal donors coordinate and an atom bonded to one. So a reader that asks
 * more of an atom than whether it has too many bonds - whether its bonds are one of its valences, uncharged - asks it of this count.
 */
export function valenceTaken(atoms: readonly CountedAtom[], bonds: readonly CountedBond[]): (number | null)[] {
  return counted(atoms, bonds).taken;
}

/**
 * The atoms of a structure with too many bonds, each with its valence and the most it takes (`OverBond`), by index. An atom has too many
 * where the valence its bonds and its stated hydrogens (`hs`) take is more than the most its element takes at its charge and with its
 * unpaired electrons (./hydrogens `mostBonds`: N 3, N+ 4, S 6, PF6-'s P 6). Besides:
 * - a hydrogen takes one bond, none charged or with its electron unpaired;
 * - a halogen takes one bond - and one more for each positive charge, a diaryliodonium's - its higher valences only to an O or an F
 *   (ClO4-, IF5), an iodine's to a halogen, an O or a C too (PhICl2, PhI(OAc)2, an alkynyl benziodoxolone's two);
 * - a charge of more than four either way (`MOST_CHARGE`) is more than any atom carries.
 * Never marked: a metal donors coordinate (./elements `coordinatedByDonors`), whose bonds are counted against no valence, nor an atom
 * bonded to one - a pyridine's N on a Pd, an ether's O on a Grignard reagent's Mg, a chloride bridging two Al in Al2Cl6 or two Pd in
 * [Pd(allyl)Cl]2; nor an adduct drawn with a plain line: an uncharged N, P, O or S bonded by a single bond to an uncharged B of
 * one bond more than it takes - Me3N-BH3, an etherate - the bond read as the pair the donor lends, taking none of either atom's valence
 * (one such pair to each B). An Al, a Ga, an In: coordinated, as a metal is. A tin, a lead, a bismuth are not (the maintainer's ruling
 * of 2026-11-20): an N of four bonds, one of them to Sn, uncharged, is marked.
 */
export function overBonded(atoms: readonly CountedAtom[], bonds: readonly CountedBond[]): Map<number, OverBond> {
  const unpaired = (a: CountedAtom) => (a.radical === "doublet" ? 1 : a.radical ? 2 : 0);
  const { taken, plain } = counted(atoms, bonds);
  const over = new Map<number, OverBond>();
  atoms.forEach((a, i) => {
    const valence = taken[i];
    if (valence == null) return;
    const charge = a.charge ?? 0;
    if (Math.abs(charge) > MOST_CHARGE) return void over.set(i, { valence });
    if (a.el === "H") {
      const most = Math.max(0, 1 - Math.abs(charge) - unpaired(a));
      if (valence > most) over.set(i, { valence, most });
      return;
    }
    if (halogens.has(a.el)) {
      const most = (a.el === "I" ? 2 : 1) + Math.max(0, charge) - unpaired(a);
      if (plain[i] > most) return void over.set(i, { valence, most: most + valence - plain[i] });
    }
    const most = mostBonds(a.el, charge, a.radical);
    if (most != null && valence > most) over.set(i, { valence, most });
  });
  return over;
}
