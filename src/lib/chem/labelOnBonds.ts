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
 *   (`saltWritten`): CO2Na.
 * - A whole molecule on a bond that is a pair lent - to a metal, by a dative
 *   arrow, between a B and an N, an O, a P or an S -, by the one atom of it
 *   that can: the molecule, with all its H (MeOH on a palladium, BF3 on an
 *   ether's O); and a carbon monoxide on a metal (CO).
 * - A metal's own label: the metal with its groups (MgBr, ZnCl, PdCl).
 * - Any other whole molecule - MeOH, THF or K2CO3 on a carbon: none.
 * - An atom written so (`atomWritten`) with fewer bonds than it takes - CHOH
 *   or CO at an end: none yet, words until the other is drawn (`bondsWanted`).
 *
 * An atom keeps the H its label writes. Bonds past those it takes - OMe or
 * CHO between two - are not made to fit by dropping an H or opening a double
 * bond: the atom has too many, and is marked so (`misfit`).
 */
import { abbreviationOf, abbreviationStructure, bondedAbbreviationOf, bondedAbbreviationStructure, smilesGroup } from "./abbreviations";
import { ligandStructure, namedLigand, type GroupStructure } from "./ligands";
import type { AbbreviationStructure } from "./molecule";
import { metal, notMetal, takesPairGroup13 } from "./perception/elements";
import { FORMULA_VALENCE, implicitHydrogens, LABEL_VALENCES, valenceOrder, type ValenceBond } from "./perception/hydrogens";
import { reagentOf } from "./reagents";

/** A bond of a label's atom, and what is at its other end, where that is known. */
export type BondOut = Partial<ValenceBond> & { to?: { el: string; abbrev?: Pick<AbbreviationStructure, "atoms" | "attach"> } };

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
export const writesGroup = (label: string): boolean => (saltWritten(label.trim()) ?? atomWritten(label.trim())) != null;

/** How many bonds an atom written with what it carries takes - two, CHOH or CO -, where it has fewer than that; null for any other label. */
export function bondsWanted(label: string, bonds: readonly BondOut[]): number | null {
  const written = readOnBonds(label, bonds) ? null : atomWritten(label.trim());
  return written && ordersOf(bonds) < written.takes && !bonds.some(toMetal) ? written.takes : null;
}

/** The atoms that lend a pair: the non-metals of groups 15 and 16. */
const LENDS = new Set(["N", "P", "As", "Sb", "O", "S", "Se", "Te"]);

/** The label read on these bonds, as it is written - not turned round -, or null where it says nothing there. */
export function readOnBonds(label: string, bonds: readonly BondOut[]): OnBonds | null {
  const text = label.trim();
  const known = bondedAbbreviationOf(text) ?? abbreviationOf(text);
  const s = known ? (bondedAbbreviationStructure(text) ?? abbreviationStructure(text)) : null;
  if (known && s?.atoms.length) {
    if (!known.kind && s.attach.length) return kept(s, known.carrying ? bondsLeft(s) : 1, bonds);
    if (standsOnBonds(text, s, bonds)) return { s: s.attach.length ? s : wholeOn(s, bonds), takes: null };
    // (a name - NBS, DMF, a ligand's - spells no atom: only a formula does)
    if (known.kind === "ligand" || (known.kind === "reagent" && known.smiles && !reagentOf(text)?.reagent.formula)) return null;
  }
  // (a ligand of a complex bound by one atom - CO -, and one through a pi system where the file is written: ./boundLigand)
  const bound = bonds.length === 1 && toMetal(bonds[0]) ? namedLigand(text, true) : undefined;
  if (bound?.ligand.inComplex) {
    const { anionic, double, ...ligand } = ligandStructure(bound.ligand, bound.descriptor);
    if (!ligand.haptic?.length && !anionic[0] && !double[0]) return { s: { ...ligand, lends: [true] }, takes: null };
  }
  const written = saltWritten(text) ?? atomWritten(text);
  if (!written || ordersOf(bonds) < written.takes) return null;
  return kept(smilesGroup(written.smiles), written.takes, bonds);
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
  const takes = LABEL_VALENCES[el];
  if (!takes || takes.length < 2 || charge) return null;
  const out = ordersOf(bonds.filter((b) => !toMetal(b) && !takesPairGroup13.has(elementAt(b) ?? "")));
  const valence = ownBonds(read.s, at) + (hs ?? 0) + out;
  return out > read.takes && !takes.includes(valence) ? { el, valence, takes } : null;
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
const ordersOf = (bonds: readonly BondOut[]) => bonds.reduce((sum, b) => sum + (b.dative || b.coordination || b.hydrogen ? 0 : (b.order ?? 1)), 0);

const toMetal = (b: BondOut) => metal.has(elementAt(b) ?? "");

/**
 * A group as its bonds have it: with more than it takes, its first atom keeps the H it is written with, and is given none - too many
 * (OMe or CHO between two), or one of them a metal's (the NHMe of an amine on a palladium keeps its H, a PPh2 there gains none).
 */
function kept(s: GroupStructure, takes: number | null, bonds: readonly BondOut[]): OnBonds {
  const head = s.attach[0];
  if (takes == null || ordersOf(bonds) <= takes || s.atoms[head].hs != null) return { s, takes };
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
function elementAt(b: BondOut): string | null {
  if (!b.to) return null;
  if (!b.to.abbrev && (metal.has(b.to.el) || notMetal.has(b.to.el))) return b.to.el;
  const s = b.to.abbrev ?? abbreviationStructure(b.to.el) ?? structureWritten(b.to.el);
  return s?.atoms[s.attach[0] ?? 0]?.el ?? null;
}

/** The group a label no name or rule reads writes atom by atom (`saltWritten`, `atomWritten`), or null. */
function structureWritten(text: string): GroupStructure | null {
  const written = saltWritten(text) ?? atomWritten(text);
  return written && smilesGroup(written.smiles);
}

/** Whether a bond of an atom `el` is a pair lent, one way or the other: drawn so, or a plain line to an atom that takes one or lends one. `gives`, a ligand's atom, which lends one whatever it is: a carbene's C. */
function lent(b: BondOut, el: string, gives = LENDS.has(el)): boolean {
  if (b.dative || b.coordination || b.hydrogen) return true;
  const other = elementAt(b);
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
  // (a salt - K2CO3, KOtBu, NaCl - is bonded by none of its atoms)
  if (!s.attach.length && inParts(s)) return false;
  if (metal.has(el)) {
    // (sodium's of CO2Na is no atom that carries two CO)
    if (ALKALI.has(el) && !text.startsWith(el)) return false;
    const most = FORMULA_VALENCE[el];
    // (full - AlCl3, MgBr2 - it takes a pair, from an O or an N, and is bonded to nothing else)
    return most == null || ownBonds(s, at) + (s.atoms[at].hs ?? 0) < most ? !charge || bonds.every((b) => lent(b, el)) : bonds.every((b) => b.dative || b.coordination || LENDS.has(elementAt(b) ?? ""));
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

const ALKALI: ReadonlySet<string> = new Set(["Li", "Na", "K", "Rb", "Cs"]);

/**
 * A salt of a group's acid, its metal written last - CO2Na, COONa, SO3K, PO3Na2 -: the group the acid's label is, each OH a metal takes
 * the place of an O-, and the metals beside it as their ions, as ONa has them. Null where the acid is no group Meno reads.
 */
function saltWritten(text: string): { smiles: string; takes: number } | null {
  const m = /^(.*O\d?)(Li|Na|K|Rb|Cs)(\d?)$/.exec(text);
  if (!m) return null;
  const n = m[3] ? Number(m[3]) : 1;
  const acid = abbreviationOf(`${m[1]}H${n > 1 ? n : ""}`);
  if (!acid || acid.kind || acid.carrying) return null;
  // (an O with nothing after it in the group's SMILES, and no double bond before it, is an OH)
  let left = n;
  const smiles = acid.smiles.replace(/\[OH\]|(^|[^=\]])O(?=\)|$)/g, (all, before = "") => (left > 0 ? (left--, `${before}[O-]`) : all));
  return left ? null : { smiles: smiles + `.[${m[2]}+]`.repeat(n), takes: 1 };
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
function atomWritten(text: string): { smiles: string; takes: number } | null {
  const m = /^([A-Z][a-z]?)(?:H(\d?))?([A-Z(].*)$/.exec(text);
  if (!m || !["B", "C", "Si", "Ge", "Sn", "N", "P", "As", "S", "Se"].includes(m[1])) return null;
  const hs = m[2] == null ? 0 : m[2] === "" ? 1 : Number(m[2]);
  for (const carried of carriedOn(m[3], m[1])) {
    const oxo = carried.filter((g) => g === "=O").length;
    if (oxo > (TAKES_OXO[m[1]] ?? 0)) continue;
    // (its lowest valence, and two more for each =O of an S or a P: SO2 is read, SMe2 is a molecule)
    const valence = Math.min(LABEL_VALENCES[m[1]][0] + (m[1] === "C" ? 0 : 2 * oxo), Math.max(...LABEL_VALENCES[m[1]]));
    const takes = valence - hs - carried.length - oxo;
    if (takes !== 1 && takes !== 2) continue;
    // (an N or a P with no H written has those its bonds leave, as NMe and PPh have)
    const atom = !hs && (m[1] === "N" || (m[1] === "P" && !oxo)) ? m[1] : `[${m[1]}${hs ? `H${hs > 1 ? hs : ""}` : ""}]`;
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
    // (counted without brackets only where nothing else could be meant: Me2, Ph2, Cl2 - OMe2 is no two OMe)
    if (g) yield* after(g, text.slice(k), /^(?:[a-z]+-?)?[A-Z][a-z]*$/.test(name));
  }
}

/** What a name says hangs on an atom by one bond, as SMILES from it: an atom with its H (`HANGS`), or a group Meno reads. */
function hanging(name: string): string | null {
  if (HANGS[name]) return HANGS[name];
  if (name.length < 2) return null;
  const g = abbreviationOf(name);
  return g && !g.kind && !g.carrying && g.smiles.startsWith("*") && g.label !== "Cp" ? g.smiles.slice(1) : null;
}
