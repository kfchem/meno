/**
 * What a label says on the bonds of its atom. Alone on the page CHOH is the
 * formula of a molecule, formaldehyde; in a chain it is the CH(OH) a chemist
 * writes there. So a label on an atom that has bonds is never read as a
 * whole molecule: it is the group it writes, or it is words, and is said to
 * be.
 *
 * - A group, or an atom with what it carries, the dictionary or its rules
 *   read: that (OMe, CHPh, NBoc, CHO - a formyl, the H and the O of it).
 * - A label that reads there as a whole molecule or as nothing, and writes
 *   an atom, its H and what it carries: that atom (`atomWritten`) - CHOH,
 *   CHOMe, CHF, SiMe2, CO, SO2 - or a salt's anion and its metal
 *   (`saltWritten`), CO2Na, or an onium and its anion
 *   (`oniumWritten`), PPh3Br, NMe3I, SMe2OTf.
 * - A whole molecule on a bond that is a pair lent - to a metal, by a dative
 *   arrow, between a B and an N, an O, a P or an S -, by the one atom of it
 *   that can: the molecule, with all its H (MeOH on a palladium, BF3 on an
 *   ether's O); and a carbon monoxide on a metal (CO).
 * - A metal's own label: the metal with its groups (MgBr, ZnCl, PdCl).
 * - Any other whole molecule - MeOH, THF or K2CO3 on a carbon: none.
 * - An atom written so (`atomWritten`) with fewer bonds than it takes - CHOH
 *   or CO at an end: none yet, words until the other is drawn (`bondsWanted`).
 * - A piece of a chain - OCH2O, C(O)O -: between two atoms, one bond to each
 *   of its ends (`readBetween`); on one bond, words as those are.
 *
 * An atom keeps the H its label writes. Bonds past those it takes - OMe or
 * CHO between two - are not made to fit by dropping an H or opening a double
 * bond: the atom has too many, and is marked so (`misfit`).
 *
 * A charge set at a label is its bonded atom's, and counts for its bonds:
 * NMe3 with a + on a chain is the ammonium, NMe2 with one takes two bonds,
 * or a double one (`groupWith`, `ionOnBonds`, `atomWritten`). On a metal the
 * label is what it is there without it, and the atom has it (`onMetalWith`).
 * One written last in the letters - NMe3+, SO3-, PO3(2-) - is that same
 * charge, where it leaves the label just the bonds drawn (`chargeSet`).
 * Where more of a chain stands before the group it is written after, it is
 * that group's: CH(OH)CO2-, CH2NMe3+, CH(NH3+)CO2- (`chargedEnd`).
 */
import { abbreviationOf, abbreviationStructure, bondedAbbreviationOf, bondedAbbreviationStructure, chainWith, labelUnits, reversedLabel, RING_TOO, smilesGroup, wholeIon, writtenFromBond } from "./abbreviations";
import { chargeWritten, ionsBeside } from "./chargeWritten";
import { countPastMost } from "./countsWritten";
import { ligandByFace, ligandStructure, namedLigand, sameStructure, type GroupStructure } from "./ligands";
import { linkerOf, type Linker } from "./labelBetween";
import { movedAtom, movedBond } from "./structureBonds";
import type { AbbreviationStructure } from "./molecule";
import { BAND } from "../layout/names";
import * as ownMath from "../ownMath";
import { metal, notMetal, takesPairGroup13 } from "./perception/elements";
import { FORMULA_VALENCE, implicitHydrogens, LABEL_VALENCES, valenceOrder, type ValenceBond } from "./perception/hydrogens";
import { reagentOf } from "./reagents";

/** A bond of a label's atom, and what is at its other end, where that is known. */
export type BondOut = Partial<ValenceBond> & { to?: { el: string; abbrev?: Pick<AbbreviationStructure, "atoms" | "attach"> } };

/** A label: its letters, or its atom with the charge set at it - the + of NMe3 on a chain, which is its first atom's. */
export type Labelled = string | { el: string; charge?: number; labelSide?: string };
const lettersOf = (label: Labelled) => (typeof label === "string" ? label : label.el).trim();
const chargeOf = (label: Labelled) => (typeof label === "string" ? 0 : (label.charge ?? 0));

/** A label read on its bonds: the group, and how many bonds it takes there - none said for one that lends its pair, or for a metal. */
export type OnBonds = { s: GroupStructure; takes: number | null };

/**
 * Whether an element typed with its H - `NH3`, `PdH` - keeps its letters, where the H would else be dropped and worked out anew:
 * - a metal's, always: the drawing gives a metal no H of its own, and NaH typed would be sodium;
 * - with every bond of its atom an H and no charge said - NH3, OH2, PH3, BH3 -, on an atom that has bonds (`bonded`): it is that
 *   molecule, on a metal or a boron, or words (`readOnBonds`), never the NH2 its bonds would leave. A carbon is not asked: CH4 typed
 *   on one is drawn as its bonds have it, and said.
 */
export function hydrogensKept(typed: string, bonded: boolean): boolean {
  const m = /^([A-Z][a-z]?)H(\d*)(.*)$/.exec(typed.trim());
  if (!m) return false;
  const alone = implicitHydrogens(m[1], 0);
  if (metal.has(m[1])) return !alone;
  return bonded && !m[3] && m[1] !== "C" && notMetal.has(m[1]) && alone > 1 && alone === Number(m[2] || 1);
}

/** Whether a label no name or rule of the dictionary's reads writes a group atom by atom - CHF, SiMe2, SO3Na -, as it is on its bonds. */
export const writesGroup = (label: string): boolean => (ionsWritten(label.trim()) ?? atomWritten(label.trim())) != null;

/**
 * How many bonds an atom written with what it carries takes - two, CHOH or CO, and NMe2 with a + -, and how many it has, where that is
 * fewer; null for any other label.
 */
export function bondsWanted(label: Labelled, bonds: readonly BondOut[]): { takes: number; has: number } | null {
  if (bonds.some(toMetal) || readOnBonds(label, bonds)) return null;
  const [text, charge, has] = [lettersOf(label), chargeOf(label), ordersOf(bonds)];
  // (an acid's group is the more likely its anion, at an end - CO2, OSO2O -: `chargeWanted`)
  const linker = charge ? null : linkerOf(text);
  const takes = (charge ? groupWith(text, charge) : null)?.takes ?? atomWritten(text, charge)?.takes ?? (linker && !linker.acid ? 2 : null);
  return takes != null && has < takes ? { takes, has } : null;
}

/**
 * The charge a whole molecule would be a group with on these bonds - the + of NMe3, PPh3 or SMe2 on a chain, the - of BF3 -, where the
 * label has none, or an acid's, the - of its O: PO3H, CO2. Null for any other, for an alcohol's or an ether's O, which few mean, and
 * where the charge does not leave it just the bonds drawn: NMe3 on two, which is words with its + as well.
 */
export function chargeWanted(label: Labelled, bonds: readonly BondOut[]): 1 | -1 | null {
  if (!bonds.length || chargeOf(label) || readOnBonds(label, bonds)) return null;
  const el = lettersOf(label);
  // (one that says its charge wants no other: PO2- with a + would be written PO2-+)
  if (signWritten(el)) return null;
  // (a piece of a chain wants its other bond, not a charge: OCH2O)
  const linker = linkerOf(el);
  if (linker && (!linker.acid || bonds.length > 1)) return null;
  for (const charge of [1, -1] as const) {
    const read = readOnBonds({ el, charge }, bonds);
    if (!read || (read.takes != null && read.takes !== ordersOf(bonds))) continue;
    const at = read.s.atoms[read.s.attach[0]];
    if (at && (!at.charge || (at.el !== "O" && at.el !== "C"))) return charge;
  }
  return null;
}

/** The atoms that lend a pair: the non-metals of groups 15 and 16. */
const LENDS = new Set(["N", "P", "As", "Sb", "O", "S", "Se", "Te"]);

/**
 * A label with its charge written last in its letters - NMe3+, SO3-, PO3(2-) - as the label with that charge set at it; null for any other,
 * for one that has a charge set too, and for one the dictionary has whole, its sign with it (OTf-, BF4-).
 */
function chargeSet(label: Labelled): Exclude<Labelled, string> | null {
  const ion = chargeOf(label) ? null : signWritten(lettersOf(label));
  const { known } = ion ? knownOnBonds(lettersOf(label)) : {};
  // (nor is an ion the dictionary has none of, read as one alone on the page: PO3- on a carbon is asked as PO3 with its charge)
  return ion && (!known || known.ions) ? { ...(typeof label === "string" ? {} : label), ...ion } : null;
}

/** Ions written side by side on these bonds, the first of them the group there - NMe3+ Cl-, CO2- Na+ -, the rest beside it as they are; null where the first is none, or there is more than one of it. */
function groupAndIons([first, ...rest]: { ion: string; before: string }[], bonds: readonly BondOut[]): OnBonds | null {
  const read = first.before ? null : readOnBonds(first.ion, bonds);
  const ions = rest.flatMap(({ ion, before }) => Array.from({ length: Number(before || 1) }, () => wholeIon(ion)));
  if (!read?.s.attach.length || ions.some((s) => !s || s.haptic?.length)) return null;
  const s = ions.reduce<GroupStructure>((all, ion) => {
    const at = all.atoms.length;
    return { ...all, atoms: [...all.atoms, ...ion!.atoms.map((a) => movedAtom(a, (i) => i + at))], bonds: [...all.bonds, ...ion!.bonds.map((b) => movedBond(b, (i) => i + at))] };
  }, read.s);
  return { s, takes: read.takes };
}

/** Ions side by side with the last of them first: Cl- Me3N+, its group at a bond on its right. */
const lastFirst = <T>(ions: readonly T[]): T[] => [ions[ions.length - 1], ...ions.slice(0, -1)];

/**
 * Ions written side by side on bonds of `orders` in all, as they read from the bond: the group there first, from the atom it is bonded by,
 * and the rest after it in the order typed - NMe3+ Cl- for that, for Me3N+ Cl-, Cl- Me3N+ and Cl- NMe3+ alike, CO2- Na+ for Na+ CO2-.
 * So one salt is one label, drawn and read alike, however it was typed. Null for a text that is no such ions, or that reads as nothing there.
 */
export function ionsFromBond(text: string, orders: number): string | null {
  const beside = ionsBeside(text);
  const bonds = [{ order: orders }];
  const ions = beside && [beside, lastFirst(beside)].find((all) => groupAndIons(all, bonds));
  if (!ions) return null;
  const [{ ion }, ...rest] = ions;
  return [fromItsAtom(ion, orders), ...rest.map((r) => r.before + r.ion)].join(" ");
}

/** An ion's group as it is written from the atom it is bonded by - Me3N+ as NMe3+ -, where that is the same group; else as it is. */
function fromItsAtom(ion: string, orders: number): string {
  if (readsFromFirst(ion, orders)) return ion;
  const letters = signWritten(ion)?.el ?? ion;
  const turned = writtenFromBond(reversedLabel(letters)) + ion.slice(letters.length);
  const [was, now] = [ion, turned].map((t) => readOnBonds(t, [{ order: orders }])?.s);
  return was && now && readsFromFirst(turned, orders) && sameStructure(was, now) ? turned : ion;
}

/** The label read on these bonds, as it is written - not turned round -, or null where it says nothing there. */
export function readOnBonds(label: Labelled, bonds: readonly BondOut[]): OnBonds | null {
  // (one that counts more than a formula has is written out by nothing; a name the dictionary has, or the chemist, counts nothing)
  if (countPastMost(lettersOf(label)) && !abbreviationOf(lettersOf(label))) return null;
  const beside = bonds.length && !chargeOf(label) ? ionsBeside(lettersOf(label)) : null;
  const salt = beside && (groupAndIons(beside, bonds) ?? groupAndIons(lastFirst(beside), bonds));
  // (ions with no space between them that are none here may be a group with charges of its own: NH2+CH2CO2-)
  if (salt || (beside && /\s/.test(lettersOf(label)))) return salt;
  const ion = chargeSet(label);
  if (ion) {
    const read = readOnBonds(ion, bonds);
    // (letters that end in a sign are its charge only where that leaves just the bonds drawn: OSO2- between two is a chain's piece with a dash)
    return read && (read.takes == null || read.takes === ordersOf(bonds)) ? read : null;
  }
  const [text, charge] = [lettersOf(label), chargeOf(label)];
  if (charge && bonds.some((b) => toMetal(b) || drawnLent(b))) return onMetalWith(text, charge, bonds);
  // (a ligand named on its metal, bound by its ring, its chain or its C=C: Cp, allyl - never the group the letters name elsewhere)
  const metalThere = !charge && bonds.length === 1 && toMetal(bonds[0]) ? elementBeside(bonds[0]) : null;
  const byFace = metalThere && ligandByFace(text, metalThere);
  if (byFace) return { s: byFace, takes: null };
  const own = !charge && !bonds.some((b) => toMetal(b) || drawnLent(b)) ? (GROUP_TOO[text] ?? ringToo(text, bonds)) : charge === 1 ? GROUP_WITH_PLUS[text] : anionWritten(text, charge);
  const end = own || !charge ? null : chargedEnd(text, charge);
  if (end) return ordersOf(bonds) === 1 ? kept(smilesGroup(end.smiles), 1, bonds) : null;
  if (own) return ordersOf(bonds) ? kept(smilesGroup(own), 1, bonds) : null;
  const { known, s } = knownOnBonds(text);
  if (known && s?.atoms.length) {
    if (!known.kind && s.attach.length) {
      if (!charge) return kept(s, known.carrying ? bondsLeft(s) : 1, bonds);
      const g = groupWith(text, charge);
      return g && g.takes <= ordersOf(bonds) ? g : null;
    }
    const ion = charge ? ionOnBonds(text, s, charge, bonds) : null;
    if (ion) return ion;
    if (!charge && standsOnBonds(text, s, bonds)) return { s: s.attach.length ? s : wholeOn(s, bonds), takes: null };
    // (a name - NBS, DMF, a ligand's - spells no atom: only a formula does)
    if (known.kind === "ligand" || (known.kind === "reagent" && known.smiles && !reagentOf(text)?.reagent.formula)) return null;
  }
  // (a ligand of a complex bound by one atom - CO -, and one through a pi system where the file is written: ./boundLigand)
  const bound = bonds.length === 1 && toMetal(bonds[0]) ? namedLigand(text, true) : undefined;
  if (bound?.ligand.inComplex) {
    const { anionic, double, ...ligand } = ligandStructure(bound.ligand, bound.descriptor);
    if (!ligand.haptic?.length && !anionic[0] && !double[0]) return { s: { ...ligand, lends: [true] }, takes: null };
  }
  // (an onium's salt on one bond to an atom of a compound: PPh3Br on a palladium is a phosphine and a bromide, both the metal's - words)
  const written = (charge ? null : ionsWritten(text, bonds.some((b) => toMetal(b) || drawnLent(b)) ? 0 : ordersOf(bonds))) ?? atomWritten(text, charge);
  if (!written || ordersOf(bonds) < written.takes) return null;
  return kept(smilesGroup(written.smiles), written.takes, bonds);
}

/** The piece of a chain a label writes, where it is between two atoms, by a single bond to each - none to a metal, and no pair lent. */
function between(label: Labelled, bonds: readonly BondOut[]): Linker | null {
  if (bonds.length !== 2 || chargeOf(label) || bonds.some((b) => (b.order ?? 1) !== 1 || drawnLent(b) || toMetal(b) || toMetalSign(b))) return null;
  return readOnBonds(label, bonds) ? null : linkerOf(lettersOf(label));
}

/**
 * A piece of a chain between the two atoms its label is bonded to (./labelBetween), a bond to each of its ends: the end written first is on
 * the bond at the label's left, the last on the one at its right. One that is the same from both ends is on them either way round; any
 * other only with one bond on each side, the label not set to run the other way: else null, words (`endsUntold`).
 */
export function readBetween(label: Labelled, ways: readonly (BondOut & { x: number; y: number })[]): OnBonds | null {
  const linker = between(label, ways);
  if (!linker) return null;
  const [p, q] = ways.map((w) => w.x / (ownMath.hypot(w.x, w.y) || 1));
  const told = typeof label === "string" || label.labelSide !== "left" ? (p < -BAND && q > BAND ? 1 : q < -BAND && p > BAND ? -1 : 0) : 0;
  if (!told && !linker.same) return null;
  const back = told ? told < 0 : p > q;
  return { s: back ? { ...linker.s, attach: [...linker.s.attach].reverse(), chain: [...linker.s.chain].reverse() } : linker.s, takes: 2 };
}

/** Whether a label on these bonds is a piece of a chain between two atoms, OCH2O, whichever of its ends is on which bond. */
export const pieceBetween = (label: Labelled, bonds: readonly BondOut[]): boolean => !!between(label, bonds);

/** Whether a label is a piece of a chain between two atoms that does not say which of its ends is on which bond: C(O)O with both on one side. */
export const endsUntold = (label: Labelled, ways: readonly (BondOut & { x: number; y: number })[]): boolean => !readBetween(label, ways) && !!between(label, ways);

/** Names of a molecule that are its group's too, where it is bonded: 9-BBN, its B on a carbon in the place of its H. */
const GROUP_TOO: Record<string, string> = { "9-BBN": "*B1C2CCCC1CCC2" };

/** The group a ligand held by its ring is on these bonds (`RING_TOO`): where what each goes to is given, and is no metal's sign - M, PdL2 - (`readOnBonds` asks it of no metal's). */
const ringToo = (text: string, bonds: readonly BondOut[]): string | undefined => (RING_TOO[text] && bonds.every((b) => b.to && !metalSign(b.to.el)) ? RING_TOO[text] : undefined);

/** What is a group only with a + set at it: the diazonium, N2 with a +, its charge on the N at the bond. */
const GROUP_WITH_PLUS: Record<string, string> = { N2: "*[N+]#N" };

/** What the dictionary and its rules have a label's letters for on a bond, or alone; null where they have nothing. */
function knownOnBonds(text: string) {
  const known = bondedAbbreviationOf(text) ?? abbreviationOf(text);
  return { known, s: known ? (bondedAbbreviationStructure(text) ?? abbreviationStructure(text)) : null };
}

/** `s` with a charge set on its atom `at`, that atom with the H it has where it takes `takes` bonds; null where it has a charge of its own (NO2's N). */
function charged(s: GroupStructure, at: number, charge: number, takes: number): GroupStructure | null {
  const { el, charge: own, hs = implicitHydrogens(el, ownBonds(s, at) + takes) } = s.atoms[at];
  return own ? null : { ...s, atoms: s.atoms.map((a, i) => (i === at ? { ...a, hs, charge } : a)) };
}

/** A group with a charge set at its label, on its bonded atom, its H those it writes: the bonds that leaves it - NMe2 with a + two, OMe with a - none. */
function groupWith(text: string, charge: number): { s: GroupStructure; takes: number } | null {
  const { known, s } = knownOnBonds(text);
  if (!known || known.kind || !s?.attach.length) return null;
  const g = charged(s, s.attach[0], charge, (known.carrying && bondsLeft(s)) || 1);
  return g && { s: g, takes: bondsAt(g, g.attach[0]) };
}

/**
 * A label with a charge on a metal, or on a pair drawn as lent: what it is there without it, all its H kept, and the charge on the atom it
 * is bound by - one of a pi system's (Cp with a -). A pair lent by a plain line is a bond where the charge is a +: H3N+-Pt2-; an atom with
 * a - lends none (PPh3-): words.
 */
function onMetalWith(text: string, charge: number, bonds: readonly BondOut[]): OnBonds | null {
  const read = readOnBonds(text, bonds);
  const s = read && ligandWith(read.s, charge, bonds.some(drawnLent));
  return s && { s, takes: null };
}

/** A ligand as it is bound, with a charge set at its label (`onMetalWith`). `arrow`, its pair drawn as lent. */
export function ligandWith(s: GroupStructure, charge: number, arrow = false): GroupStructure | null {
  if (!charge) return s;
  const at = s.attach[0] ?? 0;
  const pi = s.haptic?.find((h) => h.star === at)?.atoms;
  const lent = s.lends?.[0];
  const g = charged(s, pi ? pi[0] : at, charge, pi || lent ? 0 : 1);
  if (g && lent && charge < 0) return null;
  if (!g || !lent || arrow) return g;
  const lends = s.lends!.map((l, k) => k > 0 && l);
  return { ...g, lends: lends.some(Boolean) ? lends : undefined };
}

/** How many bonds an atom of a structure leaves the drawing at its charge, its H written or its own: the one of an N+ with three groups. */
function bondsAt(s: GroupStructure, at: number): number {
  const a = s.atoms[at];
  return implicitHydrogens(a.el, ownBonds(s, at) + (a.hs ?? 0), a.charge ?? 0);
}

/**
 * A whole molecule whose atom has a charge that leaves it just the bonds drawn - NMe3 or PPh3 with a + on a chain, SMe2, BF3 with
 * a - -: a group, all its H kept, lending nothing. Only where which atom that is is certain: the one a ligand is bound by, the symbol the
 * label begins with, or its only one with a pair to give (the O of MeOH).
 */
function ionOnBonds(text: string, s: GroupStructure, charge: number, bonds: readonly BondOut[]): OnBonds | null {
  const at = s.attach[0] ?? 0;
  const { el, hs } = s.atoms[at];
  const certain = s.attach.length === 1 || (!s.attach.length && ((LENDS.has(el) && s.atoms.filter((a) => LENDS.has(a.el)).length === 1) || (text.startsWith(el) && !/^[a-z]/.test(text.slice(el.length)))));
  if (!certain || s.haptic?.length || s.atoms[at].charge || inParts(s)) return null;
  const { lends: _none, ...whole } = s;
  const own = { ...whole, attach: [at], atoms: s.atoms.map((a, i) => (i === at ? { ...a, hs: hs ?? implicitHydrogens(el, ownBonds(s, at)), charge } : a)) };
  const takes = bondsAt(own, at);
  return takes > 0 && takes === ordersOf(bonds) ? { s: own, takes } : null;
}

/**
 * The valence a label's S, P, Se or As has with its bonds where that is none of those its element takes - PPh2 or SPh between two
 * bonds, four of a phosphorus, three of a sulfur - with those it takes. Null for any other: PPh2 with a C and a drawn =O has five.
 * An element with one valence is judged as an atom drawn is (./perception/overBonded), and a bond to a metal, a pair lent and a
 * hydrogen bond are no part of it, as they are none there.
 */
export function misfit(read: OnBonds | null, bonds: readonly BondOut[]): { el: string; valence: number; takes: readonly number[] } | null {
  if (read?.takes == null) return null;
  const at = read.s.attach[0];
  const { el, charge = 0, hs } = read.s.atoms[at];
  if (!LABEL_VALENCES[el] || LABEL_VALENCES[el].length < 2) return null;
  // (an S+ three or five, a P+ four)
  const by = charge ? implicitHydrogens(el, 0, charge) - implicitHydrogens(el, 0) : 0;
  const takes = LABEL_VALENCES[el].map((v) => v + by).filter((v) => !by || v < Math.max(...LABEL_VALENCES[el]));
  const out = ordersOf(bonds.filter((b) => !toMetal(b) && !takesPairGroup13.has(elementBeside(b) ?? "")));
  const valence = ownBonds(read.s, at) + (hs ?? 0) + out;
  return out > read.takes && !takes.includes(valence) ? { el, valence, takes } : null;
}

/**
 * How many bonds a label's first atom takes beside what it writes, and how many it has, where it has fewer: NMe or CHPh at the end of a
 * chain, which no reader takes for the NHMe or the CH2Ph it does not write. Null for any other, one on a metal, on a sign for one or on a
 * pair lent among them, and one with a charge, which counts for a bond; a hydrogen bond counts for none.
 */
export function shortOfBonds(label: Labelled, read: OnBonds | null, bonds: readonly BondOut[]): { takes: number; has: number } | null {
  if (read?.takes == null || read.takes < 2 || chargeOf(label) || bonds.some((b) => toMetal(b) || toMetalSign(b) || b.dative || b.coordination)) return null;
  const has = ordersOf(bonds);
  return has < read.takes ? { takes: read.takes, has } : null;
}

/** The group of a label read on its bonds, its bonded atom with the H it writes, or its own, and `by` more. */
export function withHydrogens({ s, takes }: OnBonds, by: number): GroupStructure {
  const at = s.attach[0] ?? 0;
  const { el, charge = 0, hs = implicitHydrogens(el, ownBonds(s, at) + (takes ?? 0), charge) } = s.atoms[at];
  return { ...s, atoms: s.atoms.map((a, i) => (i === at ? { ...a, hs: hs + by } : a)) };
}

/**
 * How many bonds a label takes that is drawn alone and writes a CH with what it carries - CHOH, CHOMe, which are no formaldehyde and no
 * acetaldehyde there, though their letters would be -, or null.
 */
export function bondsWantedAlone(label: string): number | null {
  const text = label.trim();
  return /^CH[A-Z(]/.test(text) && abbreviationOf(text)?.kind === "reagent" && !reagentOf(text) ? (atomWritten(text)?.takes ?? null) : null;
}

/**
 * Labels that stand alone for a small molecule, by its SMILES and its name, and are a group or nothing on a bond: nitric oxide and nitrogen
 * dioxide, each with an electron unpaired, no HNO and no HNO2; sulfur dioxide, no sulfonyl; and the gases whose formula no group has.
 * A nitrosyl halide is O=N-X, its halogen on the N, though its letters in a row are a SMILES of another compound (`formulaAlone`).
 */
const MOLECULE_ALONE: ReadonlyMap<string, { smiles: string; name: string }> = new Map([
  ["NO", { smiles: "[N]=O", name: "nitric oxide" }],
  ["NO2", { smiles: "[N+](=O)[O-]", name: "nitrogen dioxide" }],
  ["N2O", { smiles: "[N-]=[N+]=O", name: "nitrous oxide" }],
  ["CO", { smiles: "[C-]#[O+]", name: "carbon monoxide" }],
  ["CO2", { smiles: "O=C=O", name: "carbon dioxide" }],
  ["SO2", { smiles: "O=S=O", name: "sulfur dioxide" }],
  ["SO3", { smiles: "O=S(=O)=O", name: "sulfur trioxide" }],
  ["N2", { smiles: "N#N", name: "nitrogen" }],
  ["O2", { smiles: "O=O", name: "oxygen" }],
  ["CS2", { smiles: "S=C=S", name: "carbon disulfide" }],
  ["NOCl", { smiles: "O=NCl", name: "nitrosyl chloride" }],
  ["NOBr", { smiles: "O=NBr", name: "nitrosyl bromide" }],
  ["NOF", { smiles: "O=NF", name: "nitrosyl fluoride" }],
  ["N2H4", { smiles: "NN", name: "hydrazine" }],
  ["NH2NH2", { smiles: "NN", name: "hydrazine" }],
  ["H2NNH2", { smiles: "NN", name: "hydrazine" }],
  ["NH2OH", { smiles: "NO", name: "hydroxylamine" }],
  ["H2NOH", { smiles: "NO", name: "hydroxylamine" }],
  ["HONH2", { smiles: "NO", name: "hydroxylamine" }],
]);

/**
 * The small molecule a text stands for alone (`MOLECULE_ALONE`), its label, name and structure: as its formula is written, or in small
 * letters where a digit says that it is one - co2, n2; no "no" and no "co". Null for any other text.
 */
export function moleculeAlone(text: string): { label: string; name: string; group: GroupStructure } | null {
  const t = text.trim();
  const label = /\d/.test(t) && t === t.toLowerCase() ? t.toUpperCase() : t;
  const known = MOLECULE_ALONE.get(label);
  return known ? { label, name: known.name, group: { ...smilesGroup(known.smiles), attach: [] } } : null;
}

/**
 * What a group's short name means alone where that is another compound than the group with an H: TMS, the reference of an NMR spectrum, is
 * tetramethylsilane. (TES, TBS and TIPS alone are the silanes: triethylsilane, tert-butyldimethylsilane, triisopropylsilane.) Its
 * silicon first: the atom the label is on, once drawn out.
 */
const NAME_ALONE: ReadonlyMap<string, { smiles: string; name: string }> = new Map([["TMS", { smiles: "[Si](C)(C)(C)C", name: "tetramethylsilane" }]]);

/** The compound a group's label means alone (`NAME_ALONE`), its name and structure: typed at a point in Quick Add, and as a label on the page with no bond. Null for any other. */
export function nameAlone(label: string): { name: string; group: GroupStructure } | null {
  const known = NAME_ALONE.get(label.trim());
  return known ? { name: known.name, group: { ...smilesGroup(known.smiles), attach: [] } } : null;
}

/** Whether a text is a formula alone, never the SMILES its letters would be: NOCl is nitrosyl chloride, and no N-O-Cl, which is written ClON or [NH2]OCl. */
export const formulaAlone = (text: string): boolean => /^NO(?:Cl|Br|F)$/.test(text.trim());

/**
 * What a label stands for on no bond, or null for one that says nothing there (`bondsWantedAlone`): a group with an H where it would be
 * attached (./abbreviationPlace `drawnAsSaid`), the compound its short name means alone (`nameAlone`: TMS), a molecule, or one of `MOLECULE_ALONE`. One of those with a charge set at it is read only
 * where the charge leaves it no bond (NO with a -). So too a group's ion with the one beside it, a salt written whole: NMe3+ Cl- alone is
 * trimethylammonium chloride, as NH3+ alone is ammonium.
 */
export function readAlone(label: Labelled): GroupStructure | null {
  const text = (typeof label === "string" ? label : label.el).trim();
  if (bondsWantedAlone(text) != null) return null;
  const molecule = MOLECULE_ALONE.has(text) ? moleculeAlone(text) : null;
  const charge = chargeOf(label);
  if (!molecule) return (charge ? null : nameAlone(text)?.group) ?? abbreviationStructure(text) ?? saltAlone(label);
  if (!charge) return molecule.group;
  const ion = groupWith(text, charge);
  return ion && !ion.takes ? ion.s : null;
}

/** Ions side by side one of which is a group's, on no bond: that group with an H where its bond would be. Null for any other label. */
function saltAlone(label: Labelled): GroupStructure | null {
  const read = !chargeOf(label) && ionsBeside(lettersOf(label).trim()) ? readOnBonds(label, [{ order: 1 }]) : null;
  return read && { ...withHydrogens(read, read.takes ?? 1), attach: [] };
}

/**
 * An N, P, As, O, S or Se typed with all its H, alone - NH3, H3N, OH2 - as a bond to a metal has it: the ligand, not an amide or a
 * hydroxide. Null for any other, one typed with fewer of them - HO, H2N - among them: the hydroxide or the amide it is.
 */
export function ligandTyped(atom: { el: string; typed?: string; charge?: number; radical?: unknown }, to: NonNullable<BondOut["to"]>): string | null {
  const hs = implicitHydrogens(atom.el, 0);
  const typed = /H(\d*)/.exec(atom.typed ?? "");
  if (!typed || Number(typed[1] || 1) !== hs || atom.charge || atom.radical || !LENDS.has(atom.el) || !toMetal({ to })) return null;
  return `${atom.el}H${hs}`;
}

/**
 * A whole molecule on a bond, all its H kept: a pair lent, its first atom's to give or its boron's place to take one, or the double bond
 * of an ylide (PH3, SMe2).
 */
function wholeOn(s: GroupStructure, bonds: readonly BondOut[]): GroupStructure {
  const { el, charge = 0, hs } = s.atoms[0];
  const pair = bonds.every((b) => lent(b, el));
  if (pair && LENDS.has(el)) return { ...s, attach: [0], lends: [true] };
  if (pair && !takesPairGroup13.has(el)) return s;
  return { ...s, attach: [0], atoms: s.atoms.map((a, i) => (i ? a : { ...a, hs: hs ?? implicitHydrogens(el, ownBonds(s, 0), charge) })) };
}

/** The orders of a label's bonds together, a pair lent and a hydrogen bond aside. */
const ordersOf = (bonds: readonly BondOut[]) => bonds.reduce((sum, b) => sum + (drawnLent(b) ? 0 : (b.order ?? 1)), 0);

/** Whether a bond is drawn as a pair lent, or a hydrogen bond: of no order. */
export const drawnLent = (b: BondOut) => !!(b.dative || b.coordination || b.hydrogen);

const toMetal = (b: BondOut) => metal.has(elementBeside(b) ?? "");

/** Whether a bond goes to a sign for a metal, its ligands not said: M, [M], LnPd, PdL2. */
const toMetalSign = (b: BondOut) => {
  const bare = b.to?.el.replace(/L(?![a-z])\d*|Ln|[[\]]/g, "");
  return bare != null && (bare === "M" || metal.has(bare));
};
/** Whether a label stands for a metal: a sign for one, or Ln, a lanthanide. */
export const metalSign = (el: string): boolean => el === "Ln" || toMetalSign({ to: { el } });

/**
 * A group as its bonds have it: with more than it takes, its first atom keeps the H it is written with, and is given none - too many
 * (OMe or CHO between two), or one of them a metal's (the NHMe of an amine on a palladium keeps its H, a PPh2 there gains none). So
 * has a group whose one bond is an arrow to a metal, which counts for none: the Me of it is a CH3, its OMe no methanol.
 */
function kept(s: GroupStructure, takes: number | null, bonds: readonly BondOut[]): OnBonds {
  const head = s.attach[0];
  const arrow = takes === 1 && bonds.some((b) => toMetal(b) && (b.dative || b.coordination));
  if (takes == null || (ordersOf(bonds) <= takes && !arrow) || s.atoms[head].hs != null) return { s, takes };
  const a = s.atoms[head];
  const hs = implicitHydrogens(a.el, ownBonds(s, head) + takes, a.charge ?? 0);
  return { s: { ...s, atoms: s.atoms.map((x, i) => (i === head ? { ...x, hs } : x)) }, takes };
}

/** The bonds an atom of a structure has in it. */
const ownBonds = (s: GroupStructure, i: number) => s.bonds.reduce((sum, b) => sum + (b.a1 === i || b.a2 === i ? valenceOrder(b, s.atoms[i].el) : 0), 0);

/** How many bonds an atom written with what it carries leaves the drawing: an N's two of NBoc, a C's two of CHPh, the one of ONa. */
function bondsLeft(s: GroupStructure): number | null {
  const a = s.atoms[s.attach[0]];
  const taken = ownBonds(s, s.attach[0]) + (a.hs ?? 0) - (a.charge ?? 0);
  const valence = LABEL_VALENCES[a.el]?.find((v) => v > taken);
  return valence == null ? null : valence - taken;
}

/** The element at a bond's other end: an atom's own, a label's first atom's. Null where none is said (M, a star, words). */
export function elementBeside(b: BondOut): string | null {
  if (!b.to) return null;
  if (!b.to.abbrev && (metal.has(b.to.el) || notMetal.has(b.to.el))) return b.to.el;
  const s = b.to.abbrev ?? abbreviationStructure(b.to.el) ?? structureWritten(b.to.el);
  return s?.atoms[s.attach[0] ?? 0]?.el ?? null;
}

/** The group a label no name or rule reads writes atom by atom (`saltWritten`, `atomWritten`), or null. */
function structureWritten(text: string): GroupStructure | null {
  const written = ionsWritten(text) ?? atomWritten(text);
  return written && smilesGroup(written.smiles);
}

/** Whether a bond of an atom `el` is a pair lent, one way or the other: drawn so, or a plain line to an atom that takes one or lends one. `gives`, a ligand's atom, which lends one whatever it is: a carbene's C. */
function lent(b: BondOut, el: string, gives = LENDS.has(el)): boolean {
  if (drawnLent(b)) return true;
  const other = elementBeside(b);
  // (nothing said at the other end - M, a star - is a metal's place: lib/chem/molWriter `takesLabelPair`)
  if (b.to && other == null) return true;
  if (other == null) return false;
  if (metal.has(other)) return true;
  if ((b.order ?? 1) !== 1) return false;
  return (takesPairGroup13.has(other) && gives) || ((takesPairGroup13.has(el) || metal.has(el)) && LENDS.has(other));
}

/** Whether a whole molecule, a ligand or a metal's label, read as `s`, is what `text` says on these bonds. */
function standsOnBonds(text: string, s: GroupStructure, bonds: readonly BondOut[]): boolean {
  const at = s.attach[0] ?? 0;
  const { el, charge = 0 } = s.atoms[at];
  // (a ligand bound through a pi system, or by a bond of its own - a cyclopentadienyl, an acetylacetonate's O)
  if (s.attach.length && (s.haptic?.length || !s.lends?.[0])) return true;
  // (a ligand pictured on a bond, nothing said of what is there)
  if (s.attach.length && bonds.every((b) => !b.to)) return true;
  // (a salt - K2CO3, KOtBu, NaCl - is bonded by none of its atoms)
  if (!s.attach.length && inParts(s)) return false;
  if (metal.has(el)) {
    // (sodium's of CO2Na is no atom that carries two CO)
    if (ALKALI.has(el) && !text.startsWith(el)) return false;
    // (an O or an S written before the metal is what is bonded here, the metal on it: OAg, ONp are no metal with an =O)
    if (/^[OS][A-Z]/.test(text) && s.bonds.some((b) => b.order === 2 && (b.a1 === at || b.a2 === at) && OXO_FIRST.has(s.atoms[b.a1 === at ? b.a2 : b.a1].el))) return false;
    // (tin's two halides alone are its chloride of two bonds, SnCl2, as lead's are: on a bond of its own it is the tin of Bu2SnCl2, two bonds left - `atomWritten`)
    if ((el === "Sn" || el === "Pb") && s.bonds.length === 2 && s.atoms.length === 3 && !bonds.every(drawnLent)) return false;
    const most = FORMULA_VALENCE[el];
    // (full - AlCl3, MgBr2 - it takes a pair, from an O or an N, and is bonded to nothing else)
    return most == null || ownBonds(s, at) + (s.atoms[at].hs ?? 0) < most ? !charge || bonds.every((b) => lent(b, el)) : bonds.every((b) => b.dative || b.coordination || LENDS.has(elementBeside(b) ?? ""));
  }
  if (bonds.every((b) => lent(b, el, s.attach.length > 0 || LENDS.has(el)))) return s.attach.length > 0 || (bonds.length === 1 && (takesPairGroup13.has(el) ? !toMetal(bonds[0]) : LENDS.has(el) && s.atoms.filter((a) => LENDS.has(a.el)).length === 1));
  // (an ylide's: PPh3 or SMe2 on a double bond, its P or S with two bonds more than the molecule's)
  const taken = ownBonds(s, at) + implicitHydrogens(el, ownBonds(s, at), charge);
  return bonds.length === 1 && bonds[0].order === 2 && (el === "P" || el === "As" || el === "S" || el === "Se") && !charge && !!LABEL_VALENCES[el]?.includes(taken + 2);
}

/** Whether a structure is more than one molecule or ion: atoms no bond joins to its first. */
function inParts(s: GroupStructure): boolean {
  const seen = new Set([0]);
  for (let size = 0; size !== seen.size; ) {
    size = seen.size;
    for (const b of s.bonds) if (seen.has(b.a1) || seen.has(b.a2)) seen.add(b.a1).add(b.a2);
  }
  return seen.size < s.atoms.length;
}

/** What a label may begin with before the metal on it: O, S. */
const OXO_FIRST: ReadonlySet<string> = new Set(["O", "S"]);

const ALKALI: ReadonlySet<string> = new Set(["Li", "Na", "K", "Rb", "Cs"]);

/**
 * A salt of a group's acid, its metal written last - CO2Na, COONa, SO3K, PO3Na2, CO2Ag, CS2Na -: the group the acid's label is, each OH a metal
 * takes the place of an O-, and the metals beside it as their ions, as ONa has them; an H written before the metal stays the acid's (OPO3HNa),
 * and a phosphorus with its two O- written out is the same salt (OP(O)(ONa)2, OPO3Na2). Null where the acid is no group Meno reads. A metal of
 * two charges is none of these: the calcium of CO2Ca would be half an ion on one carboxylate, which no structure can hold.
 */
function saltWritten(text: string): { smiles: string; takes: number } | null {
  const out = /^(.*P)\(=?O\)\(O(Li|Na|K|Rb|Cs|Ag|Tl)\)2$/.exec(text);
  if (out) return saltWritten(`${out[1]}O3${out[2]}2`);
  const m = /^(.*(?:O\d?|CS2)|.*PO3H)(Li|Na|K|Rb|Cs|Ag|Tl)(\d?)$/.exec(text);
  if (!m) return null;
  const n = m[3] ? Number(m[3]) : 1;
  // (an alkoxide's silver, as ./abbreviations has an alkali metal's: OAg)
  if (m[1] === "O") return n === 1 ? { smiles: `*[O-].[${m[2]}+]`, takes: 1 } : null;
  const smiles = anionWritten(m[1], -n);
  return smiles ? { smiles: smiles + `.[${m[2]}+]`.repeat(n), takes: 1 } : null;
}

/** The anions written last in an onium's salt that are no sulfonate (`saltEnds`), each as the ion it is. */
const COUNTER_IONS: ReadonlyMap<string, string> = new Map(Object.entries({
  F: "[F-]", Cl: "[Cl-]", Br: "[Br-]", I: "[I-]", OH: "[OH-]",
  OAc: "[O-]C(C)=O", OCOCF3: "[O-]C(=O)C(F)(F)F", O2CCF3: "[O-]C(=O)C(F)(F)F",
  CF3SO3: "[O-]S(=O)(=O)C(F)(F)F", HSO4: "[O-]S(=O)(=O)O", NO3: "[O-][N+](=O)[O-]", ClO4: "[O-]Cl(=O)(=O)=O",
  NTf2: "[N-](S(=O)(=O)C(F)(F)F)S(=O)(=O)C(F)(F)F", "N(Tf)2": "[N-](S(=O)(=O)C(F)(F)F)S(=O)(=O)C(F)(F)F",
  BF4: "[B-](F)(F)(F)F", PF6: "[P-](F)(F)(F)(F)(F)F", AsF6: "[As-](F)(F)(F)(F)(F)F", SbF6: "[Sb-](F)(F)(F)(F)(F)F",
  BPh4: "[B-](c1ccccc1)(c1ccccc1)(c1ccccc1)c1ccccc1", "B(C6F5)4": `[B-]${"(c1c(F)c(F)c(F)c(F)c1F)".repeat(4)}`,
}));

/** Each way a label ends in an anion: what stands before it, and the anion as SMILES - of `COUNTER_IONS`, or a sulfonate's group (OTf, OTs, OMs, OSO2Ph), its O the ion. */
function* saltEnds(text: string): Generator<{ before: string; anion: string; name: string }> {
  for (let k = 1; k < text.length; k++) {
    const name = text.slice(k);
    const sulfonate = /^O[A-Z]/.test(name) ? /^(?:O|\[O\])(S\(=O\)\(=O\).+|\[S\].*\(=\[O\]\)=\[O\])$/.exec(hanging(name) ?? "") : null;
    const anion = COUNTER_IONS.get(name) ?? (sulfonate && `[O-]${sulfonate[1]}`);
    if (anion) yield { before: text.slice(0, k), anion, name };
  }
}

/**
 * An onium of one bond written as it is without its charge, by itself, "*" first: an N, a P or an As with three groups - an N's may be H too,
 * NH3 -, an S or a Se with two bound by carbon, or a diazonium's N2. Null with a halogen or an =O on it, or an H on a P: PCl3, SO2, PHPh2.
 */
function oniumOfOneBond(text: string): string | null {
  if (text === "N2") return GROUP_WITH_PLUS.N2;
  const m = /^(N|P|As|S|Se)(?:H(\d?))?([A-Z(].*)?$/.exec(text);
  if (!m) return null;
  const [hs, wants] = [m[2] == null ? 0 : Number(m[2] || 1), m[1] === "S" || m[1] === "Se" ? 2 : 3];
  if (hs && m[1] !== "N") return null;
  for (const carried of m[3] ? carriedOn(m[3], m[1]) : [[]])
    if (carried.length + hs === wants && !carried.some((g) => /^(?:=|F$|Cl$|Br$|I$)/.test(g) || (wants === 2 && !BY_CARBON.test(g))))
      return `*[${m[1]}${hs ? `H${hs > 1 ? hs : ""}` : ""}+]${carried.map((g) => `(${g})`).join("")}`;
  return null;
}

/**
 * An onium's salt, its anion written last - PPh3Br, PPh3OTf, NMe3I, NH3Cl, SMe2BF4, N2BF4, CH2PPh3Br -: the N+, P+, As+, S+ or Se+ with its
 * groups, behind the chain written before it, and the anion beside it as its ion. An amine's hydrochloride (NH2HCl, NMe2HCl) is its
 * ammonium's. Null where the letters say another thing: a halogen or an =O on the atom (PCl4, PPh2Cl2, SO2Cl), too few groups on it
 * (NMe2Cl, PPh2Cl, NMeOTf), a fluoride or a hydroxide on any but an N (PPh3F, PPh3OH: bonded, as they say), and on a diazonium one of
 * these, a carboxylate or a nitrate (N2OAc).
 */
function oniumWritten(text: string): { smiles: string; takes: number } | null {
  for (const { before, anion, name } of saltEnds(text)) {
    // (an amine's hydrochloride: the H of its HCl on the last N written)
    const amine = /^(?:Cl|Br|I)$/.test(name) ? /^(.*N)(?:H(\d?))?((?!\d)[^N]*)H$/.exec(before) : null;
    const cation = amine ? `${amine[1]}${withH(1 + (amine[2] == null ? 0 : Number(amine[2] || 1)))}${amine[3]}` : before;
    for (let k = cation.length - 1; k >= 0; k--) {
      const last = cation.slice(k);
      const ion = oniumOfOneBond(last);
      if (!ion || ((name === "F" || name === "OH") && !/^N(?![2H])/.test(last)) || (last === "N2" && /^(?:O(?:Ac|2C|CO)|NO3)/.test(name))) continue;
      const smiles = k ? chainWith(`${cation.slice(0, k)}\u0001`, [ion]) : ion;
      if (smiles) return { smiles: `${smiles}.${anion}`, takes: 1 };
    }
  }
  return null;
}

/** A label on bonds of `orders` in all that is an ion with its counterion beside it (`saltWritten`, and on one bond `oniumWritten`), or null. */
const ionsWritten = (text: string, orders = 1) => saltWritten(text) ?? (orders === 1 ? oniumWritten(text) : null);

/**
 * Whether a label that is no name of the dictionary's reads, as it is written, from its first atom, on bonds of `orders` in all: a salt's
 * anion with its metal and an onium with its halide on one (CO2Ag, PPh3Br), an atom with what it carries on as many as it takes (SiMe2
 * on two), an ion by its charge, set at it or written last (NMe3+, SO3-, PO3 with two -). So too, on one bond, two ions Meno draws as they
 * are written and reads as no structure: a trifluoroborate with its metal (BF3K), a phosphorus with five F and a - (PF5-). Such a label is
 * drawn with that atom at its bonds, whichever side they come in from.
 */
export function readsFromFirst(text: string, orders: number, charge = 0): boolean {
  const beside = charge ? null : ionsBeside(text);
  if (beside) return ionsFromBond(text, orders) === text && readsFromFirst(beside[0].ion, orders);
  const written = ionsWritten(text, orders) ?? atomWritten(text);
  // (one that is short of bonds without the charge set at it reads by that: SO2 with a - on one)
  if (written && (!charge || written.takes <= orders)) return written.takes <= orders;
  const ion = charge ? { el: text, charge } : signWritten(text);
  if (orders === 1 && (/^BF3(?:Li|Na|K|Rb|Cs)$/.test(text) || (ion?.el === "PF5" && ion.charge === -1))) return true;
  const s = ion && readOnBonds(ion, [{ order: orders }])?.s;
  // (Ph3P+ is written to its atom, not from it)
  return !!s && s.attach.length === 1 && labelUnits(ion.el)[0] === s.atoms[s.attach[0]].el;
}

/**
 * Whether the minus of a label on bonds of `orders` in all - written last in it, or `charge` set at it - is on an atom beyond the one it is
 * bonded by: CH2SO3-, OSO3-, OCH2CO2-, CH2O-. Not where that one has it itself (BF3-), nor where it is the acid's own atom, the minus shared
 * by its O (CO2-, SO3-, PO3H-).
 */
export function minusBeyond(text: string, orders: number, charge = 0): boolean {
  if ((charge || (signWritten(text)?.charge ?? 0)) >= 0) return false;
  const s = readOnBonds({ el: text, ...(charge ? { charge } : {}) }, [{ order: orders }])?.s;
  if (!s || s.attach.length !== 1) return false;
  const on = s.attach[0];
  const minus = s.atoms.flatMap((a, i) => ((a.charge ?? 0) < 0 ? [i] : []));
  const beside = s.bonds.flatMap((b) => (b.a1 === on ? [{ to: b.a2, order: b.order }] : b.a2 === on ? [{ to: b.a1, order: b.order }] : []));
  const acid = beside.some((b) => b.order === 2 && s.atoms[b.to].el === "O") && beside.some((b) => minus.includes(b.to));
  return minus.length > 0 && !minus.includes(on) && !acid;
}

/** A label that ends in its charge - NMe3+, SO3-, PO3(2-), PO32- (./chargeWritten) -, as its letters and that charge; null for any other, and for one in brackets. */
export function signWritten(text: string): { el: string; charge: number } | null {
  const said = chargeWritten(text);
  return said && !said.body.endsWith("]") ? { el: said.body, charge: said.charge } : null;
}

/**
 * An acid's group written without the H its minus stands for - PO3H with a -, CO2 and SO3 with one, PO3 with two, S with one -: as SMILES,
 * the charge on the O, or the S, the label ends in. That is the end of it that is an acid by itself, whatever stands before it, in brackets
 * or not: the CO2 of CH(OH)CO2, the PO3H of CH(OH)PO3H, never the OH of the alcohol. Null where it is none.
 */
function anionWritten(text: string, charge: number): string | null {
  const m = charge < 0 ? /^(.*[OS]\d?)(?:H(\d?))?$/.exec(text) : null;
  if (!m) return null;
  const hs = m[2] == null ? 0 : Number(m[2] || 1);
  return chargedEnd(text, charge)?.smiles ?? acidWithout(m[1], hs - charge, -charge)?.anion ?? null;
}

/**
 * The group of the acid that `oxygens` with `hs` H are - CO2 and one -, and its `anion`, `n` of its OH an O- each; null where that is no
 * group Meno reads.
 */
function acidWithout(oxygens: string, hs: number, n: number): { acid: string; anion: string } | null {
  if (hs === 1 && n === 1 && (oxygens === "O" || oxygens === "S")) return { acid: `*${oxygens}`, anion: `*[${oxygens}-]` };
  const acid = abbreviationOf(`${oxygens}${withH(hs)}`);
  if (!acid || acid.kind || acid.carrying) return null;
  // (an O with nothing after it in the group's SMILES, and no double bond before it, is an OH; one of a dithioacid's S an SH)
  let left = n;
  const anion = acid.smiles.replace(/\[([OS])H\]|(^|[^=\]])([OS])(?=\)|$)/g, (all, h?: string, before = "", bare?: string) => (left > 0 ? (left--, `${before}[${h ?? bare}-]`) : all));
  return left ? null : { acid: acid.smiles, anion };
}

/** What stands in brackets with a charge of its own: the (NH3+) of CH(NH3+)CO2-. */
const HELD_ION = /\(([A-Z][^()]*)([+\u2212-])\)/g;

/**
 * A label's charge on the group it is written after, where more stands before that: the group the label ends in, read by itself with the
 * charge - an acid's anion, an O- or an S-, an onium, a borate - on the atom beside it, as the condensed formula of the rest has it
 * (./chain). CH(OH)CO2- is a carboxylate and CH2NMe3+ an ammonium. As SMILES, and where in the text that group begins; null for a label
 * that is no such chain, and for one that is one group.
 */
export function chargedEnd(text: string, charge: number): { smiles: string; at: number } | null {
  const held: string[] = [];
  const rest = text.replace(HELD_ION, (all, inner: string, sign: string) => {
    const ion = ionOfOneBond(inner, sign === "+" ? 1 : -1);
    return ion ? `(${String.fromCharCode(held.push(ion.ion) + 1)})` : all;
  });
  // (from the shortest: the end of CH(OH)OSO3 is its SO3)
  for (let k = text.length - 1; k > 0; k--) {
    const last = text.slice(k);
    const end = /^[A-Z]/.test(last) ? ionOfOneBond(last, charge) : null;
    const before = end && rest.slice(0, rest.length - last.length);
    const smiles = end && chainWith(`${before}\u0001`, [end.ion, ...held]);
    if (!smiles) continue;
    // (the chain is what the whole acid is, read by itself: none for OOO, three O in a row)
    if (end.acid) {
      const plain = text.slice(0, k).replace(HELD_ION, "(Me)");
      const whole = abbreviationOf(`${plain}${last}${withH(-charge)}`.replace(/H(\d?)H(\d?)$/, (_, a: string, b: string) => withH(Number(a || 1) + Number(b || 1))));
      const parted = chainWith(`${plain}\u0001`, [end.acid]);
      if (!whole || whole.kind || !parted || !sameStructure(smilesGroup(parted), smilesGroup(whole.smiles))) continue;
    }
    return { smiles, at: k };
  }
  return null;
}

const withH = (n: number) => `H${n > 1 ? n : ""}`;

/** The atoms of an ion by itself on one bond that is no acid's: an onium's N, P, As, O, S or Se, an amide's N, a borate's B. */
const ION_ATOM = /^(?:N|P|As|O|S|Se|B)(?![a-z])/;

/** One group with a charge that leaves it one bond, by itself: its SMILES, "*" first - and the acid's whose anion it is. */
function ionOfOneBond(text: string, charge: number): { ion: string; acid?: string } | null {
  const oxygens = charge < 0 ? /^(.*[OS]\d?)(?:H(\d?))?$/.exec(text) : null;
  const acid = oxygens && acidWithout(oxygens[1], (oxygens[2] == null ? 0 : Number(oxygens[2] || 1)) - charge, -charge);
  if (acid) return { ion: acid.anion, acid: acid.acid };
  if (Math.abs(charge) !== 1 || !ION_ATOM.test(text)) return null;
  if (charge > 0 && GROUP_WITH_PLUS[text]) return { ion: GROUP_WITH_PLUS[text] };
  const bare = /^([A-Z][a-z]?)H(\d?)$/.exec(text);
  if (bare) return implicitHydrogens(bare[1], 1, charge) === Number(bare[2] || 1) ? { ion: `*[${text}${charge > 0 ? "+" : "-"}]` } : null;
  const written = atomWritten(text, charge);
  return written?.takes === 1 ? { ion: written.smiles } : null;
}

/** The atoms a label's first atom may carry, written so: each as it hangs on that atom. */
const HANGS: Record<string, string> = { OH: "O", SH: "S", NH2: "N", CH3: "C", F: "F", Cl: "Cl", Br: "Br", I: "I", D: "[2H]" };

/** The first atoms of a label an =O is read on: those that have one in a group (C(O), S(O)2, P(O)Ph). */
const TAKES_OXO: Record<string, number> = { C: 1, S: 2, Se: 2, P: 1, As: 1 };

/**
 * An atom written with its H and what it carries, its other bonds the
 * drawing's - CHOH, CHNH2, CHF, C(OH)Me, SiMe2, CMe2, NOH, C(O), SO2 -: its
 * SMILES, and the one or two bonds its valence leaves. What it carries is a
 * group Meno reads, an OH, an SH, an NH2, a CH3, a halogen or a D, each with
 * its count or in brackets; an O last or in brackets is an =O. Null for a
 * label that writes no such atom, fills its atom's valence (CH2Cl2, NHMe2:
 * a molecule), or leaves it three bonds.
 */
function atomWritten(text: string, charge = 0): { smiles: string; takes: number } | null {
  const m = /^([A-Z][a-z]?)(?:H(\d?))?([A-Z(].*)$/.exec(text);
  if (!m || !["B", "C", "Si", "Ge", "Sn", "N", "P", "As", "S", "Se"].includes(m[1])) return null;
  const hs = m[2] == null ? 0 : m[2] === "" ? 1 : Number(m[2]);
  for (const carried of (m[1] === "P" || m[1] === "As") && !hs && /^[OS]./.test(m[3]) ? oxoFirst(m[3], m[1]) : carriedOn(m[3], m[1])) {
    const oxo = carried.filter((g) => g.startsWith("=")).length;
    if (oxo > (TAKES_OXO[m[1]] ?? 0)) continue;
    // (its lowest valence, and two more for each =O of an S or a P: SO2 is read, SMe2 is a molecule)
    const valence = Math.min(LABEL_VALENCES[m[1]][0] + (m[1] === "C" ? 0 : 2 * oxo), Math.max(...LABEL_VALENCES[m[1]]));
    // (and as its charge has it: an N+ one more, a C+ one fewer)
    const takes = valence + (charge ? implicitHydrogens(m[1], 0, charge) - implicitHydrogens(m[1], 0) : 0) - hs - carried.length - oxo;
    if (takes !== 1 && takes !== 2) continue;
    // (an N or a P with no H written has those its bonds leave, as NMe and PPh have)
    const sign = charge ? `${charge > 0 ? "+" : "-"}${Math.abs(charge) > 1 ? Math.abs(charge) : ""}` : "";
    const atom = !hs && !sign && (m[1] === "N" || (m[1] === "P" && !oxo)) ? m[1] : `[${m[1]}${hs ? `H${hs > 1 ? hs : ""}` : ""}${sign}]`;
    return { smiles: `*${atom}${carried.map((g) => `(${g})`).join("")}`, takes };
  }
  return null;
}

/** Each way the text after a label's first atom reads as what that atom carries, each as SMILES from it: the longest names first. */
function* carriedOn(text: string, el: string): Generator<string[]> {
  if (!text) {
    yield [];
    return;
  }
  const after = function* (g: string, rest: string, counted: boolean): Generator<string[]> {
    const n = counted ? /^[23]/.exec(rest) : null;
    if (n) for (const more of carriedOn(rest.slice(1), el)) yield [...Array.from({ length: Number(n[0]) }, () => g), ...more];
    for (const more of carriedOn(rest, el)) yield [g, ...more];
  };
  // (PBMe2 is the lead of PbMe2, its b typed as a capital, before it is a boron on a phosphorus)
  if (el === "P" && /^B(?![a-z])/.test(text)) return;
  const held = /^\(([^()]+)\)/.exec(text);
  if (held) {
    const g = held[1] === "O" ? "=O" : hanging(held[1]);
    if (g) yield* after(g, text.slice(held[0].length), true);
    return;
  }
  if (/^O2?$/.test(text)) yield text === "O" ? ["=O"] : ["=O", "=O"];
  for (let k = text.length; k >= 1; k--) {
    const name = text.slice(0, k);
    const g = hanging(name);
    // (what is written right after an O or an S is on it, which is no =O or =S then: CHNOMe is an oxime's ether, no NO and Me on one carbon)
    if (g && /[OS]$/.test(name) && /=\[?[OS]\]?$/.test(g) && /^[A-Z(]/.test(text.slice(k))) continue;
    // (counted without brackets only where nothing else could be meant: Me2, Ph2, Cl2 - OMe2 is no two OMe)
    if (g) yield* after(g, text.slice(k), /^(?:[a-z]+-?)?[A-Z][a-z]*$/.test(name));
  }
}

/** A group's SMILES that begins at a carbon or a silicon. */
const BY_CARBON = /^\[?(?:C(?!l)|c|Si)/;

/**
 * What an O or an S written right after a P or an As says: its =O or =S and what else is on it, as the dictionary reads POPh and PONMe2 -
 * POCl is P(=O)Cl, PONH2 P(=O)NH2, PO(OH) and, with a second one written out or counted, PO2H and POOH P(=O)OH, PO2Me P(=O)OMe,
 * PS2H P(=S)SH. No row of them is read as one atom bonded to the next: PO3H, PO2Cl and POSH are nothing here, nor are POH and PSH, which
 * have two readings. An O or an S before a carbon, a silicon or an acid's S or P that the dictionary has not read so is an ester's: POCH2Ph.
 */
function* oxoFirst(text: string, el: string): Generator<string[]> {
  const [o, rest] = [text[0], text.slice(1)];
  if (rest === "2" || rest === o) yield [`=${o}`, `=${o}`];
  else if (rest.startsWith("(")) for (const more of carriedOn(rest, el)) yield [`=${o}`, ...more];
  else if (/^(?:F|Cl|Br|I|NH2)$/.test(rest)) yield [`=${o}`, HANGS[rest]];
  else {
    const second = rest[0] === o || /^2[A-Za-z(]/.test(rest) ? rest.slice(1) : null;
    const g = second && second !== "H" ? hanging(second) : null;
    if (second === "H") yield [`=${o}`, o];
    else if (g && BY_CARBON.test(g)) yield [`=${o}`, o + g];
    const ester = hanging(text);
    const beyond = ester?.replace(/^\[?[OS]\]?/, "") ?? "";
    if (ester && (BY_CARBON.test(beyond) || (o === "O" && /^\[?[SP]\]?\(/.test(beyond)))) yield [ester];
  }
}

/**
 * What a name says hangs on an atom by one bond, as SMILES from it: an atom with its H (`HANGS`), or a group Meno reads - with two O or two S
 * at its head only a peroxide or a disulfide written as one (OOH, OOtBu, SSMe), not the row of OONO.
 */
function hanging(name: string): string | null {
  if (HANGS[name]) return HANGS[name];
  if (name.length < 2 || /^(?:OO|SS)[NOS]/.test(name)) return null;
  const g = abbreviationOf(name);
  return g && !g.kind && !g.carrying && g.smiles.startsWith("*") && g.label !== "Cp" ? g.smiles.slice(1) : null;
}
