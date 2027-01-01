/**
 * A lent bond, the one definition: a bond by which one atom lends its pair to another - drawn as an arrow from its donor (`dative`), or as a
 * plain coordination line (`coordination`) - and the one form in which Meno writes it (the maintainer's ruling of 2026-12-03, docs/FILE-IO.md,
 * *SMILES*): between two main-group atoms with its charges, the donor's one more and the taker's one less, and a plain single bond (Me3N->O
 * is Me3N(+)-O(-), H3N->BH3 is H3N(+)-BH3(-)); to a metal donors coordinate, still lent (`->`), no charge written for it, since a metal's
 * charges counted so would be wrong. Meno's own SMILES writer and reader, a structure's identity and an abbreviation saved from a selection
 * all ask it, so that a lent bond is one thing wherever it is written or compared.
 */
import { coordinatedByDonors, metal, notMetal, takesLentPair } from "./elements";
import { faceOnSystems, type FaceOnBond } from "./faceOn";

/** An atom as `lentForm` takes it: its element's symbol - anything else (a star, a label) is no element - and its charge. */
export type LentAtom = { el: string; charge?: number };
/** A bond as `lentForm` takes it: its two atoms by index, its order, its kind, and its ends where it goes to a whole ring (a haptic bond). */
export type LentBondIn = { a: number; b: number; order: number; dative?: boolean; coordination?: boolean; endpoints?: readonly unknown[] };

/** How a lent bond is written: its donor and its taker, by atom index, and whether it stays lent (`->`) or is written with its charges. */
export type Lent = { donor: number; taker: number; as: "lent" | "charges" };

/** The form of a structure's lent bonds: each atom's charge in it, and each bond, by index, as it is written - null where it lends nothing. */
export type LentForm = { charges: number[]; bonds: (Lent | null)[] };

const isElement = (el: string): boolean => metal.has(el) || notMetal.has(el);

/**
 * Whether a bond lends a pair: an arrow or a coordination line of order 1 between two atoms. A bond to a whole ring (a haptic bond, with
 * `endpoints`) lends none of one atom's.
 */
export const lentBond = (b: LentBondIn): boolean => (!!b.dative || !!b.coordination) && b.order === 1 && !b.endpoints?.length;

/**
 * The atom a lent bond's pair comes from: an arrow's `a`, where it starts; a coordination line's end that does not take a lent pair where the
 * other does (./elements `takesLentPair`: Me3P on a platinum lends, the platinum takes), else its `a`.
 */
export function lender(b: LentBondIn, atoms: readonly LentAtom[]): number {
  if (b.dative) return b.a;
  const takes = (i: number) => takesLentPair(atoms[i]?.el ?? "");
  return takes(b.a) && !takes(b.b) ? b.b : b.a;
}

/**
 * The lent bonds that are lines from a metal to the atoms of a ligand it binds face-on (./faceOn), by index, each with the ligand's atom, its
 * donor: a stannocene's ten dashed lines are its rings bound to the tin, as a ferrocene's to its iron, not ten pairs given to an atom - so no
 * charge is written for them, whatever the metal, and the pair is the ligand's whichever end a coordination line was drawn from (an arrow's
 * is the atom it starts at).
 */
export function lentFaceOn(atoms: readonly LentAtom[], bonds: readonly LentBondIn[]): Map<number, number> {
  if (!bonds.some(lentBond)) return new Map();
  return new Map(
    faceOnSystems(atoms, bonds as readonly FaceOnBond[]).flatMap((s) =>
      s.lines.flatMap((k, n) => (lentBond(bonds[k]) ? [[k, bonds[k].dative ? bonds[k].a : s.atoms[n]] as const] : [])),
    ),
  );
}

/**
 * Each lent bond (`lentBond`) as it is written, and the charges that come of it. To a metal donors coordinate (./elements
 * `coordinatedByDonors` - the transition metals, and those of groups 1, 2 and 13: R3N->AlCl3, a carbonyl on a nickel) at either end, or with
 * an end that is no element (a star, a label not drawn out), it stays lent, and no charge is added. Between two other atoms it is written
 * with its charges: the donor's charge one more and the taker's one less for each such bond (Me2S with two arrows to O is S 2+ and two O-),
 * the electrons and the whole structure's charge as drawn - unless the donor is drawn with a plus already and its taker with a minus, where
 * the arrow and the charges say one thing twice and none is added again. B, Si, Sn, Pb and Bi take their pairs so, as charges: their bonds
 * to O, N and a halogen are drawn covalent (a ruling of 2026-11-20) - but a ligand bound to the metal among them face-on, every bond of the
 * structure given, lends as to any metal, with no charge (`lentFaceOn`).
 */
export function lentForm(atoms: readonly LentAtom[], bonds: readonly LentBondIn[]): LentForm {
  const drawn = atoms.map((a) => a.charge ?? 0);
  const charges = [...drawn];
  const faceOn = lentFaceOn(atoms, bonds);
  const out = bonds.map((b, k): Lent | null => {
    if (!lentBond(b)) return null;
    const donor = faceOn.get(k) ?? lender(b, atoms);
    const taker = donor === b.a ? b.b : b.a;
    const [d, t] = [atoms[donor]?.el ?? "", atoms[taker]?.el ?? ""];
    if (faceOn.has(k) || !isElement(d) || !isElement(t) || coordinatedByDonors.has(d) || coordinatedByDonors.has(t)) return { donor, taker, as: "lent" };
    if (!(drawn[donor] > 0 && drawn[taker] < 0)) {
      charges[donor] += 1;
      charges[taker] -= 1;
    }
    return { donor, taker, as: "charges" };
  });
  return { charges, bonds: out };
}

/** A bond as `pairKept` takes it: with how it is drawn besides its order, a wedge, hashes or a wave (`stereo`), or bold and dashed (`display`). */
export type LookedBond = LentBondIn & { stereo?: string; display?: string };

/**
 * What a bond that lends a pair is once its look has been changed: from `a`, its donor, to `b`, as an arrow (`dative`) or as a line drawn any
 * way a single bond is (`coordination`) - or, `charged`, a bond of its own between its two atoms, the donor's charge one more and the taker's
 * one less.
 */
export type PairKept = { a: number; b: number; as: "dative" | "coordination" | "charged" };

/**
 * The pair a bond goes on lending once it is drawn another way, or null where it lends none. A wedge, hashes, bold, bold dashes, a wave,
 * dashes and plain width again say how a bond lies or how it is drawn, never whose its electrons are; only two kinds a person chooses say
 * that, *Dative bond* and - of an arrow - *Single bond*. So a line that lends goes on lending drawn any of these ways, and an arrow given one
 * of them, which no arrow is drawn with, is the line that lends the same pair: an ammine keeps its NH3 on a wedge as on a plain line. The
 * arrow a line is made starts at its donor, whichever end the line was drawn from. An arrow to an atom with no empty place for the pair
 * (Me3N->O) has no such line - its O would have hydrogens - and is the bond with its charges, as Meno writes it (`lentForm`), unless they
 * are drawn already. An arrow made a plain single bond, and any made double or triple, lends none.
 */
export function pairKept(was: LookedBond, now: LookedBond, atoms: readonly LentAtom[]): PairKept | null {
  if (was.order !== 1 || now.order !== 1 || (!was.dative && !was.coordination)) return null;
  if (now.dative) {
    if (was.dative || !lentBond(was)) return null;
    const donor = lender(was, atoms);
    return { a: donor, b: donor === was.a ? was.b : was.a, as: "dative" };
  }
  if (!was.dative) return { a: was.a, b: was.b, as: "coordination" };
  if ((now.stereo ?? "none") === "none" && (now.display ?? "plain") === "plain") return null;
  const [donor, taker] = [atoms[was.a]?.el ?? "", atoms[was.b]?.el ?? ""];
  // (a carbon at either end counts a line that lends as it counts an arrow: ./hydrogens `valenceOrder`)
  const line = !notMetal.has(donor) || !notMetal.has(taker) || takesLentPair(taker) || taker === "C";
  return { a: was.a, b: was.b, as: line ? "coordination" : "charged" };
}
