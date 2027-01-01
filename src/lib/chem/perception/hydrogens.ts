/**
 * Hydrogens and valence in the core (foundation part 12): how many hydrogens an atom carries that are not drawn as atoms, the valence
 * they are counted against, and the other valence tables of Meno, each under its own name and answering its own question.
 *
 * Moved here unchanged (part 12a): `implicitHydrogens`, `valencesAt`, `mostBonds`, `canTakeBond`, `valenceOrder` and their table from
 * lib/chem/molecule (which re-exports them, so their importers do not change); a formula's valences (lib/chem/formula), a label's
 * (lib/chem/chain) and a carrier's (lib/chem/abbreviations), each imported back by the file whose table it is. New: `hydrogenCounts`, the
 * one count on a graph, an aromatic bond always by its Kekulé order (./kekule).
 *
 * The tables side by side, by element, as each file holds them ("-": the table has no entry; parentheses: a higher valence it also takes).
 * Each answers another question: the count (`VALENCE`, `HIGHEST`) says how many hydrogens an under-bonded DRAWN atom silently carries; a
 * formula's (`FORMULA_VALENCE`, `FORMULA_HIGHER`) how many bonds an element takes in a formula read as a salt or a complex's ion; a
 * label's (`LABEL_VALENCES`) how many bonds an element of a typed group takes, so that "SnBu3" leaves one bond out; a carrier's
 * (`CARRIERS`) how many of one group an atom takes but its bond out (PPh2); OpenSMILES's organic subset (`NORMAL_VALENCES`: that
 * specification's table) the hydrogens a SMILES's plain atom is filled to. Moved here unchanged (part 12d), each imported back by the
 * file whose table it is: OpenSMILES's (lib/chem/smiles), the lone pair's valence electrons (`PYRAMID_VALENCE`, perception/stereo/lonePairs)
 * and the CIP's (`VALENCE_ELECTRONS`, `D_ORBITAL_VALENCE`, `octetValence`, lib/chem/cip/prepare) - electrons, not valences, so not in the
 * table below. One more stays where it is, named, read by part 12c: a figure's bonds left (lib/figure/read `BONDS_LEFT`).
 *
 * | element | the count | a formula's | a label's | a carrier's | OpenSMILES | a figure's |
 * |---|---|---|---|---|---|---|
 * | H | - | 1 | 1 (D 1) | - | - | - |
 * | Li Na K Rb Cs | - | 1 | - | - | - | - |
 * | Be Mg Ca Sr Ba | - | 2 | - | - | - | - |
 * | B | 3 | 3 | 3 | 3 | 3 | 3 |
 * | Al Ga In | - | 3 | - | - | - | - |
 * | C | 4 | 4 | 4 | - | 4 | - |
 * | Si | 4 (to 6 in an anion) | 4 | 4 | 4 | - | 4 |
 * | Ge | - | 4 | 4 | 4 | - | - |
 * | Sn | - | 4 | 4 | 4 | - | - |
 * | Pb | - | 4 | - | - | - | - |
 * | N | 3 | 3 | 3 | 3 | 3 (5) | 3 |
 * | P | 3 (5) | 3 (5) | 3 (5) | 3 | 3 (5) | 3 |
 * | As | - | 3 (5) | 3 (5) | 3 | - | - |
 * | Sb Bi | - | 3 (5) | - | - | - | - |
 * | O | 2 | 2 | 2 | - | 2 | 2 |
 * | S | 2 (6) | 2 (4, 6) | 2 (4, 6) | - | 2 (4, 6) | 2 |
 * | Se | 2 (6) | 2 (4, 6) | 2 (4, 6) | - | - | 2 |
 * | Te | - | 2 (4, 6) | - | - | - | - |
 * | F | 1 | 1 | 1 | - | 1 | - |
 * | Cl Br I | 1 (7) | 1 (3, 5, 7) | 1 | - | 1 | - |
 *
 * A formula's outer electrons (`FORMULA_OUTER`) are by group, 1 to 7, for the elements of a formula's table.
 */
import { bondingPairs, isQuadruple } from "./graph";
import { metal, notMetal, takesLentPair } from "./elements";
import { faceOnValence } from "./faceOn";
import { valenceOrders } from "./kekule";
import { plainPairs, type PlainPair } from "./plainPair";

/**
 * An atom with electrons of its own unpaired: one (a doublet, the usual
 * radical: CH3•) or two, paired (a singlet carbene) or not (a triplet).
 */
export type Radical = "doublet" | "singlet" | "triplet";

/**
 * The unpaired electrons a SMILES writes on an atom: `stated`, the hydrogens its bracket says it has, against those its bonds leave room
 * for (`counted`). One fewer is a radical's electron; two, a carbene's or a nitrene's, taken as a triplet's: the text does not say
 * whether they are paired. None on an atom out of brackets, nor on a metal, which is counted no hydrogens.
 */
export function radicalWritten(stated: number | undefined, counted: number): Radical | undefined {
  const short = stated == null ? 0 : counted - stated;
  return short === 1 ? "doublet" : short === 2 ? "triplet" : undefined;
}

/** A bond as a valence counts it: its order, and whether it lends a pair (dative), coordinates, is a hydrogen bond or a quadruple one. */
export type ValenceBond = { order: number; dative?: boolean; coordination?: boolean; hydrogen?: boolean; quadruple?: boolean };

/**
 * How much of an atom's valence a bond takes: its order, a quadruple
 * bond's four (./graph `bondingPairs`) - none for a
 * coordination or a hydrogen bond. A dative bond lends its donor's pair: it
 * takes none of the donor's valence, but two of the valence of the atom it
 * is lent to (`lentFrom`: the element of the donor, given at the bond's
 * second atom, where the arrow points), as an N-oxide's O drawn Me3N->O
 * has none left for an H - unless that atom has an empty place for the
 * pair (./elements `takesLentPair`: B, Al, Ga, In, a metal donors
 * coordinate), as H3N->BH3's B keeps its three H, or the pair is a
 * metal's. A carbon at either end of a dative or a coordination bond is
 * the one that lends it - a carbene's, an NHC's, CO's - or takes it, an
 * ylide's Ph3P->CH2: two of its valence, so that it carries no H for it.
 */
export function valenceOrder(b: ValenceBond, el?: string, lentFrom?: string): number {
  if (b.dative || b.coordination) {
    if (el === "C") return 2;
    return b.dative && lentFrom != null && notMetal.has(lentFrom) && el != null && !takesLentPair(el) ? 2 : 0;
  }
  return b.hydrogen ? 0 : bondingPairs(b);
}

/**
 * How much of a valence set on an atom of `el` a bond takes - a file's (CTfile VAL), or the one a drawing keeps of a SMILES's brackets: as
 * `valenceOrder` - but a dative or a coordination bond at a metal counts its order, as the file's own valence counts it: cisplatin's Pt is
 * written VAL=4, two bonds to Cl and two to its NH3, and has no H. (Counted as nothing there, the valence it set was left two short, and
 * Pt was given two H nobody wrote.) At any other atom it counts nothing, a carbon among them, as Meno itself writes it and as the file's
 * valence leaves it out there: a carbene's CH(OMe) on a metal is VAL=2, its bond to the O and its H; a ferrocene's CH, its line to the
 * iron dashed, VAL=4, three to its ring and its H.
 */
export function setValenceOrder(b: ValenceBond, el?: string): number {
  if (b.dative || b.coordination) return el != null && metal.has(el) ? b.order || 1 : 0;
  return valenceOrder(b, el);
}

/**
 * An atom that takes a pair, one of its bonds counted as `was` till now and a line that lends to it from now on: the valence set on it
 * counting that bond as `setValenceOrder` does, so that it has the hydrogens it had. The B of a BH3 read on the plain bond to its donor is
 * said to be of four bonds, and is of three once the donor beside it - PMe3, py - is read as lending its pair: of four, it would be BH4.
 */
export function takenByLine<A extends { el: string; valence?: number }>(a: A, was: ValenceBond): A {
  if (a.valence == null) return a;
  const less = setValenceOrder(was, a.el) - setValenceOrder({ order: 1, coordination: true }, a.el);
  return less ? { ...a, valence: a.valence - less } : a;
}

/**
 * Valences used to work out how many hydrogens an atom carries, for the
 * elements that take them; any other carries none it is not drawn with.
 * The standard bonding numbers (IUPAC 2013, P-14.1.2) for the elements a
 * chemist draws with fewer bonds and means hydrogens: Ge as Si, As and Sb
 * as P, Te as Se. Not Sn, Pb, Al, Ga, In, Tl, Bi, Po or At: drawn as
 * cations and in salts with fewer bonds and no hydrogen (SnCl2, Bi3+), they
 * carry none unless one is written - the chemistry check's ruling, part 12.
 */
const VALENCE: Record<string, { valence: number; group: number }> = {
  B: { valence: 3, group: 13 },
  C: { valence: 4, group: 14 },
  Si: { valence: 4, group: 14 },
  Ge: { valence: 4, group: 14 },
  N: { valence: 3, group: 15 },
  P: { valence: 3, group: 15 },
  As: { valence: 3, group: 15 },
  Sb: { valence: 3, group: 15 },
  O: { valence: 2, group: 16 },
  S: { valence: 2, group: 16 },
  Se: { valence: 2, group: 16 },
  Te: { valence: 2, group: 16 },
  F: { valence: 1, group: 17 },
  Cl: { valence: 1, group: 17 },
  Br: { valence: 1, group: 17 },
  I: { valence: 1, group: 17 },
};

/**
 * The hydrogens an atom carries that are not drawn as atoms, for bonds
 * whose orders sum to `bondOrderSum`. A charge moves the valence the way
 * the electrons do: to the right of carbon a positive charge adds a bond
 * (NH4+, H3O+) and a negative one takes one away (O-, NH2-); carbon loses
 * one either way (CH3+, CH3-); boron, to its left, gains one with a
 * negative charge (BH4-). An unpaired electron takes a bond's place, and a
 * carbene's pair two. A P, an S or an Se takes its higher valences where its
 * bonds to non-metals pass the lower (`LADDER`), where the caller says the
 * share of `bondOrderSum` that is bonds to metals (`toMetals`, 0 for none);
 * not said, its element's own valence alone.
 */
export function implicitHydrogens(
  el: string,
  bondOrderSum: number,
  charge = 0,
  radical?: Radical,
  toMetals?: number,
): number {
  const v = VALENCE[el];
  if (!v) return 0;
  // (the lowest valence it takes at or above its bonds - a P(V) of four bonds carries one, an H-phosphonate's; an S(IV) of three,
  //  a sulfinyl H - the rule connection tables and SMILES count by, the chemistry check's ruling. The step is chosen by its bonds
  //  to non-metals alone (`toMetals`, of `bondOrderSum`): a phosphine on a metal stays P(III), no H; past the highest, none. A
  //  caller that does not say which of its bonds go to metals gets its element's own valence alone, as before: none is lifted
  //  by a bond to a metal it did not set apart - found in review)
  if (toMetals == null) return Math.max(0, valenceAs(v, v.valence, charge, radical) - bondOrderSum);
  for (const valence of LADDER[el] ?? [v.valence]) {
    const at = valenceAs(v, valence, charge, radical);
    if (at >= bondOrderSum - toMetals) return Math.max(0, at - bondOrderSum);
  }
  return 0;
}

/**
 * The valences a P, an S or an Se takes, lowest first, for `implicitHydrogens`: P 3 and 5, S and Se 2, 4 and 6 (as a charge or an
 * unpaired electron leaves each). Any other element its own alone.
 */
const LADDER: Record<string, readonly number[]> = { P: [3, 5], As: [3, 5], Sb: [3, 5], S: [2, 4, 6], Se: [2, 4, 6], Te: [2, 4, 6] };

/**
 * The valences an atom of `el` takes at its charge, as `implicitHydrogens`
 * counts them - its element's own and, below the second row, its highest
 * (`HIGHEST`) - or none where Meno has no valence for the element.
 */
export function valencesAt(el: string, charge = 0, radical?: Radical): number[] {
  const v = VALENCE[el];
  if (!v) return [];
  const own = valenceAs(v, v.valence, charge, radical);
  const most = HIGHEST[el] != null ? valenceAs(v, HIGHEST[el], charge, radical) : null;
  return most != null && most !== own ? [own, most] : [own];
}

/** A valence as a charge and an unpaired electron leave it, as `implicitHydrogens` counts them. */
function valenceAs(v: { group: number }, valence: number, charge: number, radical?: Radical): number {
  if (v.group >= 15) valence += charge;
  else if (v.group === 14) valence -= Math.abs(charge);
  else valence -= charge;
  if (radical === "doublet") valence -= 1;
  else if (radical) valence -= 2;
  return valence;
}

/** The highest valence an element below the second row takes, past its own: P(V), S(VI), I(VII). */
const HIGHEST: Record<string, number> = { P: 5, As: 5, Sb: 5, S: 6, Se: 6, Te: 6, Cl: 7, Br: 7, I: 7 };

/**
 * The most an atom's bonds' orders can sum to: its element's valence as its
 * charge and an unpaired electron leave it, counted as `implicitHydrogens`
 * counts them - or a heavier one's highest (P(V), S(VI), I(VII)), one more
 * for each negative charge (PF6-'s six) and one fewer for each positive one
 * (a phosphonium's four, a sulfoxonium's five), and a silicon's one more for each
 * negative charge, to six (SiF6 2-); null for an element with no valence
 * here, a metal.
 */
export function mostBonds(el: string, charge = 0, radical?: Radical): number | null {
  const v = VALENCE[el];
  if (!v) return null;
  // (a silicon's or a germanium's four, and one more for each negative charge, to six: a siliconate's five, SiF6 2-'s and GeF6 2-'s
  //  six - a neutral one none past four)
  if (el === "Si" || el === "Ge") return Math.min(6, 4 + Math.max(0, -charge)) - (radical === "doublet" ? 1 : radical ? 2 : 0);
  // (a heavier one's highest is its every valence electron in a bond: an electron more, one bond more - PF6-'s six; one fewer, one
  //  fewer - a phosphonium's four, trimethylsulfoxonium's five)
  const highest = HIGHEST[el];
  return highest != null ? highest - charge - (radical === "doublet" ? 1 : radical ? 2 : 0) : valenceAs(v, v.valence, charge, radical);
}

/**
 * The most an atom is read with: `mostBonds`, but of a heavier one a positive charge's bonds more, not fewer. An oxide written with its =O
 * and its charges both, C[P+](=O)(C)(C)[O-], is a drawing people make: it is read as it is written, and its atom marked (./overBonded).
 */
export function mostRead(el: string, charge = 0, radical?: Radical): number | null {
  return mostBonds(el, HIGHEST[el] != null ? -Math.abs(charge) : charge, radical);
}

/**
 * Whether an atom can take another bond: its element's valence, as its
 * charge and unpaired electron leave it, is not yet met by bonds whose
 * orders sum to `bondOrderSum`. An element with no valence here - a metal -
 * always can; hydrogen takes one.
 */
export function canTakeBond(el: string, bondOrderSum: number, charge = 0, radical?: Radical): boolean {
  if (el === "H") return bondOrderSum < 1;
  return VALENCE[el] ? implicitHydrogens(el, bondOrderSum, charge, radical) > 0 : true;
}

/** An atom as the one count reads it: its element, charge and unpaired electrons, its hydrogens where they are given, and where it is drawn (./faceOn: an alkene's two groups). */
export type CountedAtom = { el: string; charge?: number; hs?: number; radical?: Radical; x?: number; y?: number };
/**
 * A bond as the one count reads it: its atoms by index, its order (4 aromatic; past 4, a file's bond types that take nothing) and its
 * kind; and, of a multi-centre bond, the atoms it binds, by index too (`attach` "any": one of them, not said which - none counted).
 */
export type CountedBond = { a: number; b: number; endpoints?: readonly number[]; attach?: "all" | "any"; wedgeAt?: number } & ValenceBond;

/**
 * Each atom's hydrogens that are no atoms of their own, the one count: those given (`hs`), else those its valence leaves
 * (`implicitHydrogens`) over its bonds - a single, double or triple bond by its order, an aromatic one (order 4) always by the order a
 * Kekulé structure gives it (./kekule `valenceOrders`; a pyrrole's N keeps its H, a pyridine's has none), a dative, coordination or hydrogen
 * bond as `valenceOrder` counts it, and any other bond type nothing. A metal that binds a ring, a chain or a C=C face-on takes no bond of
 * each of its atoms (./faceOn): ferrocene drawn with a line from the iron to each carbon has its ten hydrogens. A plain line that holds a
 * donor's pair (./plainPair) counts as the arrow it stands for: Me3P-BH3's phosphorus and the carbene carbon of (IMe)AgCl have none.
 */
export function hydrogenCounts(atoms: readonly CountedAtom[], bonds: readonly CountedBond[]): number[] {
  return valenceCounts(atoms, bonds).hs;
}

/**
 * The one count, with what it is counted from: each atom's valence its bonds take (`sum`: their orders, but of a line to a metal that binds
 * its ligand face-on what the metal takes, ./faceOn, and of one that holds a donor's pair what an arrow takes, ./plainPair, those `pairs`
 * with it), the share of it that goes to metals (`toMetals`), and its hydrogens (`hs`, `hydrogenCounts`) - so that a writer can say the
 * valence the core gives an atom (lib/chem/molWriter); and its bonds' orders as they are drawn, such a line one as any other, a pair lent
 * one at the metal it is lent to and none at its donor (`drawn`, `setValenceOrder`): what a valence a file or a SMILES states is counted
 * against, so that [PdH](Cl)(<-PMe3)<-PMe3 keeps its hydride.
 */
export function valenceCounts(atoms: readonly CountedAtom[], bonds: readonly CountedBond[]): { sum: number[]; drawn: number[]; toMetals: number[]; hs: number[]; pairs: PlainPair[] } {
  const sum = atoms.map(() => 0);
  // (and of it, each atom's bonds to metals: a P, S or Se's valence step is chosen by its other bonds - `implicitHydrogens`)
  const toMetals = atoms.map(() => 0);
  const orders = valenceOrders(atoms, bonds);
  const faceOn = faceOnValence(atoms, bonds, orders);
  const drawn = atoms.map(() => 0);
  bonds.forEach((b, k) => {
    const kind = b.dative || b.coordination || b.hydrogen || isQuadruple(b);
    for (const [end, other] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      const asDrawn = kind ? valenceOrder(b, atoms[end]?.el, end === b.b && end !== b.a ? atoms[other]?.el : undefined) : orders[k] <= 3 ? orders[k] : 0;
      const o = faceOn?.lines.get(k) ?? asDrawn;
      sum[end] += o;
      const onMetal = metal.has(atoms[other]?.el ?? "");
      drawn[end] += kind ? setValenceOrder(b, atoms[end]?.el) : asDrawn;
      if (onMetal) toMetals[end] += o;
    }
  });
  faceOn?.held.forEach((o, i) => {
    sum[i] += o;
    toMetals[i] += o;
  });
  const pairs = plainPairs(atoms, bonds, orders, sum, faceOn?.lines);
  for (const { donor, taker, told } of pairs) {
    if (!told) continue;
    const more = lentMore(atoms[donor].el);
    sum[donor] += more;
    if (metal.has(atoms[taker].el)) toMetals[donor] += more;
    sum[taker] -= 1;
  }
  return { sum, drawn, toMetals, pairs, hs: atoms.map((a, i) => a.hs ?? implicitHydrogens(a.el, Math.round(sum[i]), a.charge ?? 0, a.radical, Math.round(toMetals[i]))) };
}

/**
 * How much more of its donor's valence, an atom of `el`, a plain line that holds the donor's pair (./plainPair) takes as the arrow it stands
 * for (`valenceOrder`) than as the one bond it is drawn as: one more of a carbene carbon's, one less of any other's. Of its taker's, one less.
 */
export const lentMore = (el: string): number => valenceOrder({ order: 1, dative: true }, el) - 1;

/** Whether an atom of `el` takes a higher valence by its bonds to non-metals alone (`LADDER`): a P, S or Se. */
export const ladderElement = (el: string): boolean => el in LADDER;

/** One atom's hydrogens by the one count (`hydrogenCounts`). */
export function hydrogensOn(atoms: readonly CountedAtom[], bonds: readonly CountedBond[], atom: number): number {
  return hydrogenCounts(atoms, bonds)[atom];
}

/** The valence each element of a formula has first (lib/chem/formula: a salt's ions, a complex's counter-anion). */
export const FORMULA_VALENCE: Record<string, number> = {
  H: 1, Li: 1, Na: 1, K: 1, Rb: 1, Cs: 1, F: 1, Cl: 1, Br: 1, I: 1,
  Be: 2, Mg: 2, Ca: 2, Sr: 2, Ba: 2, O: 2, S: 2, Se: 2, Te: 2,
  B: 3, Al: 3, Ga: 3, In: 3, N: 3, P: 3, As: 3, Sb: 3, Bi: 3,
  C: 4, Si: 4, Ge: 4, Sn: 4, Pb: 4,
};

/** The valences beyond it an element below the second row takes in an anion of a formula: P(V) in PF6, Cl(VII) in ClO4. */
export const FORMULA_HIGHER: Record<string, number[]> = {
  P: [5], As: [5], Sb: [5], Bi: [5], S: [4, 6], Se: [4, 6], Te: [4, 6], Cl: [3, 5, 7], Br: [3, 5, 7], I: [3, 5, 7],
};

/** An element of a formula's outer electrons, by its group: a centre with as many bonds has no lone pair left. */
export const FORMULA_OUTER: Record<string, number> = Object.fromEntries(
  ["H Li Na K Rb Cs", "Be Mg Ca Sr Ba", "B Al Ga In", "C Si Ge Sn Pb", "N P As Sb Bi", "O S Se Te", "F Cl Br I"].flatMap((g, i) =>
    g.split(" ").map((el) => [el, i + 1]),
  ),
);

/** The valences each element may have in a group a label names (lib/chem/chain): carbon four, sulfur two, four or six. */
export const LABEL_VALENCES: Record<string, number[]> = {
  H: [1], D: [1], F: [1], Cl: [1], Br: [1], I: [1],
  O: [2], S: [2, 4, 6], Se: [2, 4, 6],
  N: [3], P: [3, 5], As: [3, 5], B: [3],
  C: [4], Si: [4], Ge: [4], Sn: [4],
};

/**
 * Atoms that take as many of one group as fill their valence but the bond
 * out (PPh2, PCy2, NBn2): each one's valence, and the word its group's name
 * ends in (lib/chem/abbreviations).
 */
export const CARRIERS: Record<string, { valence: number; word: string }> = {
  B: { valence: 3, word: "boranyl" },
  N: { valence: 3, word: "amino" },
  P: { valence: 3, word: "phosphanyl" },
  As: { valence: 3, word: "arsanyl" },
  Si: { valence: 4, word: "silyl" },
  Ge: { valence: 4, word: "germyl" },
  Sn: { valence: 4, word: "stannyl" },
};

/** The valences an organic-subset atom may have, as OpenSMILES fills its hydrogens to (lib/chem/smiles): that specification's table. */
export const NORMAL_VALENCES: Record<string, number[]> = {
  B: [3], C: [4], N: [3, 5], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1],
};

/** The valence electrons of the elements whose atom of three neighbours can have a lone pair: groups 15 and 16 (perception/stereo/lonePairs). */
export const PYRAMID_VALENCE: ReadonlyMap<string, number> = new Map([
  ["N", 5],
  ["P", 5],
  ["As", 5],
  ["Sb", 5],
  ["Bi", 5],
  ["O", 6],
  ["S", 6],
  ["Se", 6],
  ["Te", 6],
]);

/**
 * Each element's valence electrons, for those of the main groups the CIP's conventions and the lone pairs ask about (lib/chem/cip/prepare;
 * the one count of lone pairs, ./lonePairs `lonePairsAt`, which an electron-pushing arrow asks too), and what a run of cumulated double
 * bonds goes on through (stereo/runs `linearMiddle`).
 */
export const VALENCE_ELECTRONS: Record<string, number> = {
  H: 1,
  B: 3,
  C: 4,
  N: 5,
  O: 6,
  F: 7,
  Al: 3,
  Si: 4,
  P: 5,
  S: 6,
  Cl: 7,
  Ga: 3,
  Ge: 4,
  As: 5,
  Se: 6,
  Br: 7,
  In: 3,
  Sn: 4,
  Sb: 5,
  Te: 6,
  I: 7,
  Tl: 3,
  Pb: 4,
  Bi: 5,
  // (a noble gas's, for the lone pairs of a xenon or krypton fluoride: no centre - lib/chem/cip/index `refusedCentre`)
  Kr: 8,
  Xe: 8,
};

/** The elements the CIP's convention (b) reads, each with its valence uncharged: the third period on, groups 15 to 17 (lib/chem/cip/prepare). */
export const D_ORBITAL_VALENCE: Record<string, number> = { P: 3, As: 3, Sb: 3, Bi: 3, S: 2, Se: 2, Te: 2, Cl: 1, Br: 1, I: 1 };

/** The second period's, whose bonds an octet bounds (`octetValence`). */
export const SECOND_PERIOD = new Set(["B", "C", "N", "O", "F"]);

/** The most bonds an atom of the second period takes by its octet: B 3, C 4, N 3, O 2, with its charge (N+ 4, C+ 3, O- 1) - the CIP's (lib/chem/cip/prepare). */
export function octetValence(el: string, charge: number): number | null {
  const ve = VALENCE_ELECTRONS[el];
  if (ve == null || !SECOND_PERIOD.has(el)) return null;
  const e = ve - charge;
  return Math.min(e, 8 - e);
}
