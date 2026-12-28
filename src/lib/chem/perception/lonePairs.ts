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
import { lender, lentBond, lentFaceOn } from "./lentBond";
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
 * atom it is lent to. Me3N->O's N has none left and its O three; H3N->BH3's N none; a phosphine's P on a metal none. So does a plain line
 * that holds such a pair (./plainPair): Me3N-BH3's N has none. A hydrogen bond takes none of either.
 */
export function electronsBonded(atoms: readonly CountedAtom[], bonds: readonly CountedBond[]): number[] {
  const { sum, hs, pairs } = valenceCounts(atoms, bonds);
  const taken = atoms.map((_, i) => Math.round(sum[i]) + hs[i]);
  // (a plain line that holds its donor's pair: its two electrons, which the one count takes at a carbene carbon alone)
  for (const { donor, told } of pairs) if (told && atoms[donor].el !== "C") taken[donor] += 2;
  const faceOn = lentFaceOn(atoms, bonds);
  for (const [k, b] of bonds.entries()) {
    if (!lentBond(b) || b.a === b.b || !atoms[b.a] || !atoms[b.b]) continue;
    const donor = faceOn.get(k) ?? lender(b, atoms);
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

/** The halogens whose lone pairs settle a carbene beside them: difluoro-, dichloro- and dibromocarbene are singlets. */
const pairsACarbene: ReadonlySet<string> = new Set(["F", "Cl", "Br"]);

/**
 * Whether the two electrons a two-bonded carbon, silicon or germanium keeps to itself (a carbene's, a silylene's, a germylene's) are
 * paired, a singlet, by what the drawing says; false where it does not say. A carbene is a singlet where an atom beside it has a lone pair
 * for its empty orbital: an N, an O, a sulfide's S or a halogen - an N-heterocyclic carbene, methoxycarbene, carbon monoxide and an
 * isocyanide written C=O and C=N, dichlorocarbene. An ammonium's N and a sulfone's S have none to give, and a sulfoxide's is no
 * sulfide's. Any other - methylene, a dialkyl- or a diarylcarbene - may be either, and which it is has to be given. A silylene and a
 * germylene are singlets whatever they carry.
 */
export function pairedAsDrawn(i: number, atoms: readonly CountedAtom[], bonds: readonly CountedBond[]): boolean {
  if (atoms[i].el === "Si" || atoms[i].el === "Ge") return true;
  if (atoms[i].el !== "C") return false;
  const taken = electronsBonded(atoms, bonds);
  return bonds.some((b) => {
    if (b.a !== i && b.b !== i) return false;
    const j = b.a === i ? b.b : b.a;
    const { el, charge = 0, radical } = atoms[j];
    const pairs = lonePairsAt(el, charge, taken[j], unpairedOf(radical));
    return el === "S" ? pairs >= 2 : (el === "N" || el === "O" || pairsACarbene.has(el)) && pairs >= 1;
  });
}
