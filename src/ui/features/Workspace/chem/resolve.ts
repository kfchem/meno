/**
 * A typed string read as a structure: one reader for each place one is
 * typed, so that a group, a label or a SMILES means the same in all of them
 * (docs/EDITOR-2D.md, *Quick Add*). Each place says what it
 * takes (`Where`), and what the text reads as there comes back as
 * readings - the first what the place takes it as, the rest what else it
 * could be, never passed over: "NBS" is N-bromosuccinimide and, as a
 * SMILES, a chain of N, B and S.
 *
 * - `"group"`: an R group or a substituent (workflow/enumerate,
 *   workflow/substituents) - an element's atom, a group by the label
 *   grammar and the dictionary, or a SMILES with its "*".
 * - `"molecule"`: a whole molecule, from Quick Add - a SMILES, or a
 *   molecule the dictionary draws whole (a reagent, a formula read by rule,
 *   a neutral ligand as THF), or a peptide written as a line of symbols
 *   (lib/chem/peptideLine).
 *
 * A label typed on an atom is read by the same reader (utils/labelTyping),
 * and stays a label there: nothing here draws it out.
 *
 * Quick Add's field asks for ring sizes too (`rings`): a whole number alone,
 * 3 to 20, is the cycloalkane of that many carbons, by its name and formula,
 * as a molecule the dictionary has is - or, where the ring is joined to an
 * atom, the cycloalkyl group; and beside that one, the ring the atom itself
 * is in (`spiroReading`). Not the dictionary's (lib/chem/abbreviations):
 * an atom labelled 8 on the canvas is no ring.
 */
import { abbreviationOf, abbreviationStructure, bondedAbbreviationOf, bondedAbbreviationStructure, isOwnLabel, readsAsResidue, smilesGroup, structureProblem } from "../../../../lib/chem/abbreviations";
import { chargeWritten } from "../../../../lib/chem/chargeWritten";
import { compoundNamed, wordNoFormula, writtenForCompound, writtenSmall } from "../../../../lib/chem/compoundNames";
import { ELEMENTS } from "../../../../lib/chem/elements";
import { aromaticRefusal, kekuleOrders } from "../../../../lib/chem/kekulize";
import { formulaAlone, moleculeAlone, readOnBonds } from "../../../../lib/chem/labelOnBonds";
import type { GroupStructure } from "../../../../lib/chem/ligands";
import { structureFormula } from "../../../../lib/chem/ligands";
import { implicitHydrogens } from "../../../../lib/chem/perception/hydrogens";
import { hyphened, peptideOfLetters, peptideRead, type PeptideRead } from "../../../../lib/chem/peptideLine";
import { isCommonCompound } from "../../../../lib/chem/reagents";
import { residueAfterGroup, residueByLetter, residueRead, residueWays } from "../../../../lib/chem/residueTable";
import { readSmiles, type Smiles } from "../../../../lib/chem/smiles";
import { withBlock } from "../../../../lib/chem/smilesBlock";
import { ALSO_MEANT } from "../../../../lib/chem/shortNames";
import { keptLabel } from "../../../../lib/chem/smartLabel";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { labelReading, readLabel } from "../utils/labelTyping";

/** Where a string is typed, and so what it may be: an R group or substituent, or a whole molecule. */
export type Where = "group" | "molecule";

/**
 * What a string reads as: an element's atom; or a structure - a label's,
 * by the dictionary and the label grammar, or a SMILES - with its formula,
 * and, for a group or a molecule the dictionary has, its name. A group's
 * structure is attached where its "*" was; a molecule's by none of its atoms;
 * a ring the atom it is put on is itself in (`spiro`), by the two on either
 * side of that atom.
 */
export type Reading =
  | { typed: string; as: "element"; el: string; charge?: number; isotope?: number; formula: string }
  | { typed: string; as: "label" | "smiles"; label: string; group: GroupStructure; formula: string; name?: string }
  | { typed: string; as: "ring"; label: string; group: GroupStructure; formula: string; name: string; size: number; spiro?: true }
  | PeptideReading;

/** A peptide written as a line of symbols, by the line with both its ends (`label`): put down from its SMILES, as one typed is. `letters`: written in one-letter symbols, which comes after all else the text is. */
export type PeptideReading = { typed: string; as: "peptide"; label: string; smiles: string; group: GroupStructure; formula: string; residues: number; ring?: true; letters?: true };

/** What a string reads as where it is typed, the first what that place takes it as; or, where it reads as nothing there, why. `asks`: where the first is one of two as likely - Cys, bonded by its N or by its C=O -, what to say where nobody chooses among them. */
export type Resolved = { readings: Reading[]; problem?: string; asks?: string };

/**
 * `typed` read where it is typed: its readings, the place's own first, or why there are none. `rings`: a ring's size typed
 * read as a ring too, a whole one (`"molecule"`) or a group joined by one of its atoms (`"group"`) - `ringReading`.
 */
export function resolve(typed: string, where: Where, rings?: Where): Resolved {
  // (a SMILES with the block between bars after it is a molecule and nothing else: no group to join by a "*" of it, no name to look up)
  const { smiles, block, rest } = withBlock(typed.normalize("NFKC"));
  if (block && !rest.trim()) {
    const whole = where === "group" ? null : smilesMolecule(smiles, true);
    return { readings: whole ? [{ typed, as: "smiles", label: `${smiles} ${block}`, group: whole, formula: structureFormula(whole) }] : [] };
  }
  const ring = rings ? ringReading(typed, rings) : null;
  if (ring) return { readings: [ring] };
  return where === "group" ? asGroup(typed) : asMolecule(typed);
}

/**
 * What the dictionary has by a word that is no SMILES - `typed` pasted on the page (./fromClipboard) -, by the reader Quick Add's field
 * asks: its label there, to be drawn as that field draws it, and whether it is `named` so in full - toluene, dioxane, hexanes: its name
 * but for a locant or an n- before it and an s after it. The rest are what a scheme writes of a reagent - THF, dmf, K2CO3 -, words
 * where words are read. Null where the dictionary has none, or a peptide's symbols alone.
 */
export const wholeByName = (typed: string): { label: string; named: boolean } | null => wholeIn(typed, resolve(typed, "molecule"));

function wholeIn(typed: string, { readings }: Resolved): { label: string; named: boolean } | null {
  const r = readings.find((x) => x.as === "label");
  if (r?.as !== "label") return null;
  const bare = (name: string) => name.normalize("NFKC").trim().toLowerCase().replace(/\u2013/g, "-").replace(/^(?:n|\d+(?:,\d+)*)-/, "").replace(/s$/, "");
  return { label: r.label, named: r.name !== undefined && bare(r.name) === bare(typed) };
}

/** Whether a text that is a SMILES is before that a compound chemists write so - CO, NBS -: pasted alone, words, as another reagent's formula is (./fromClipboard, utils/textOnPage). */
export const compoundBeforeSmiles = (typed: string): boolean => {
  const { readings } = resolve(typed, "molecule");
  return readings[0]?.as === "label" && (readings.some((r) => r.as === "smiles") || formulaAlone(typed.normalize("NFKC")));
};

/** Whether a text is a peptide's line of residues' symbols - Boc-Ala-OH -, not of one-letter ones: words where words are read, as a reagent's. */
export const isPeptideLine = (typed: string): boolean => peptideIn(resolve(typed, "molecule"));
const peptideIn = ({ readings }: Resolved): boolean => readings.some((r) => r.as === "peptide" && !r.letters);

/**
 * Whether a text is a peptide in one-letter symbols and nothing else - RGD, GGGG, KLVFF -: words where words are read, so that its menu
 * draws it. Not one with a single letter in it that no SMILES has outside brackets (CCQ), a SMILES with a slip in it.
 */
export const isLetterLine = (typed: string): boolean => lettersMore(typed) && lettersIn(typed, resolve(typed, "molecule"));
const lettersMore = (typed: string): boolean => typed.replace(/[BCNOPSFI]/g, "").trim().length > 1;
const lettersIn = (typed: string, { readings }: Resolved): boolean => readings.every((r) => r.as === "peptide" && r.letters) && peptideOfLetters(typed) != null;

/** Whether a text is any of these: a molecule the dictionary has (`wholeByName`), a peptide's line, or one in one-letter symbols. Read once for all three, as a long text that is none takes several ms to read. */
export function isWrittenMolecule(typed: string): boolean {
  const read = resolve(typed, "molecule");
  return !!wholeIn(typed, read) || peptideIn(read) || (lettersMore(typed) && lettersIn(typed, read));
}

/** The smallest ring a number typed draws, and the largest. */
export const RING_LEAST = 3;
export const RING_MOST = 20;

/**
 * The ring's size a text typed in Quick Add's field says (utils/ringBySize
 * draws it): a whole number alone, from `RING_LEAST` to `RING_MOST` - in
 * digits of either width, as an input method may type them - or null, for
 * any other text (a SMILES that begins with a digit, a name, a number out
 * of range), which the field reads as before.
 */
export function ringSizeTyped(text: string): number | null {
  const t = text.normalize("NFKC").trim();
  if (!/^[0-9]+$/.test(t)) return null;
  const n = Number(t);
  return n >= RING_LEAST && n <= RING_MOST ? n : null;
}

/** Each size's numeral stem in a ring's name, 3 to 20 (IUPAC's: undec- for eleven, icos- for twenty). */
const STEMS: Readonly<Record<number, string>> = {
  3: "prop", 4: "but", 5: "pent", 6: "hex", 7: "hept", 8: "oct", 9: "non", 10: "dec", 11: "undec", 12: "dodec",
  13: "tridec", 14: "tetradec", 15: "pentadec", 16: "hexadec", 17: "heptadec", 18: "octadec", 19: "nonadec", 20: "icos",
};

/**
 * The name of the ring of `n` carbons a size typed draws: the cycloalkane - cyclopropane, cyclooctane, cycloicosane - or,
 * joined to an atom by a bond of its own, the cycloalkyl group - cyclooctyl (`group`).
 */
export function ringName(n: number, group = false): string {
  return `cyclo${STEMS[n]}${group ? "yl" : "ane"}`;
}

/**
 * A ring's size typed (`ringSizeTyped`: a whole number alone, 3 to 20), read as a ring of that many
 * carbons, single bonds: whole, the cycloalkane - cyclooctane, C8H16 - or as a group, attached by its first atom, the
 * cycloalkyl - cyclooctyl, C8H15 (`where`). The number is its label, as a dictionary label is what is typed for it. None
 * for any other text.
 */
export function ringReading(typed: string, where: Where): Extract<Reading, { as: "ring" }> | null {
  const size = ringSizeTyped(typed);
  if (size == null) return null;
  const atoms = Array.from({ length: size }, () => ({ el: "C" }));
  const bonds = atoms.map((_, i) => ({ a1: i, a2: (i + 1) % size, order: 1 }));
  const group: GroupStructure = { atoms, bonds, attach: where === "group" ? [0] : [] };
  const formula = where === "group" ? groupFormula(group) : structureFormula(group);
  return { typed, as: "ring", label: String(size), group, formula, name: ringName(size, where === "group"), size };
}

/** The size of the ring a text asks for through the atom itself, in so many words - "spiro 5" - or null for any other text. */
function spiroSizeTyped(text: string): number | null {
  const said = /^spiro\s*(\d+)$/i.exec(text.normalize("NFKC").trim());
  return said && ringSizeTyped(said[1]);
}

/**
 * A ring's size typed read as the ring of that size with the atom it is put on in it (utils/ringBySize `ringThroughAtom`), its other
 * atoms carbons, attached to that atom at both ends: what a number alone may mean beside the cycloalkyl, and what "spiro 5" says.
 * Named by what it makes: *Spiro ring of 5* where that atom is in a ring already (`spiro`), *Ring of 5 with this atom* where it is in
 * none, as on a chain. None for any other text.
 */
export function spiroReading(typed: string, spiro: boolean): Extract<Reading, { as: "ring" }> | null {
  const size = ringSizeTyped(typed) ?? spiroSizeTyped(typed);
  if (size == null) return null;
  const atoms = Array.from({ length: size - 1 }, () => ({ el: "C" }));
  const bonds = atoms.slice(1).map((_, i) => ({ a1: i, a2: i + 1, order: 1 }));
  const group: GroupStructure = { atoms, bonds, attach: [0, size - 2] };
  return { typed, as: "ring", label: String(size), group, formula: groupFormula(group), name: spiro ? `Spiro ring of ${size}` : `Ring of ${size} with this atom`, size, spiro: true };
}

/** A group's formula, its bonds out counted as bonds (structureFormula counts no star): CH3 for Me. */
export function groupFormula(g: GroupStructure): string {
  const star = g.atoms.length;
  return structureFormula({ ...g, atoms: [...g.atoms, ...g.attach.map(() => ({ el: "*" }))], bonds: [...g.bonds, ...g.attach.map((a, k) => ({ a1: a, a2: star + k, order: 1 }))] });
}

/**
 * An R group or a substituent, read: as a SMILES where it has a "*" -
 * exactly one, bonded by one single bond to the atom the group is attached
 * by, read as a chemist's own abbreviation is (`structureProblem`) - and
 * otherwise as a label typed on the canvas is: given its case by smart
 * labels (`otbs` is OTBS), then an element's symbol as that atom (Cl, H),
 * and else a group by the dictionary, its label grammar and the chemist's
 * own abbreviations (`abbreviationStructure`). A string without a "*" is
 * never read as a SMILES. Or why it cannot be an R group: it reads as
 * nothing, or as a group attached by none of its atoms or by more than one,
 * a ligand that lends a pair, or a pi system.
 */
function asGroup(typed: string): Resolved {
  const said = typed.normalize("NFKC").trim();
  // (a residue's, its hyphens printed ones: the bond and its other end, as "-" says them)
  const text = readsAsResidue(hyphened(said)) ? hyphened(said) : said;
  const no = (problem: string): Resolved => ({ readings: [], problem });
  if (text.includes("*")) {
    // (judged as typed, so that a place it says is counted in the person's own text)
    const problem = structureProblem(typed.normalize("NFKC"));
    if (problem) return no(problem);
    const read = readSmiles(text);
    const star = read.atoms.findIndex((a) => a.el === "*");
    if (read.bonds.find((b) => b.a1 === star || b.a2 === star)!.order !== 1) return no('The "*" is bonded by one single bond to the atom the group is attached by.');
    const group = smilesGroup(text);
    return { readings: [{ typed, as: "smiles", label: text, group, formula: groupFormula(group) }] };
  }
  const label = keptLabel(text, labelReading);
  // (a residue's symbol, which says neither side it is bonded on: both, by its N first, then what its letters put together would be)
  const ways = readsAsResidue(label) || !abbreviationOf(label) ? residueWays(label) : null;
  if (!ways) {
    // (pro, propoxy first, then proline either way)
    const read = labelAsGroup(typed, label);
    const after = residueAfterGroup(text);
    return after && read.readings.length ? { readings: [...read.readings, ...residueWays(after)!.flatMap((l) => labelAsGroup(typed, l).readings)] } : read;
  }
  const asks = `${label} may be ${ways[0]} or ${ways[1]}: write the one meant`;
  if (!readsAsResidue(label)) return no(asks);
  const parts = partsLabel(text);
  return { readings: [...ways, ...(parts === label ? [] : [parts])].flatMap((l) => labelAsGroup(typed, l).readings), asks };
}

/** What a text's letters put together would read as, were none a residue's symbol: SCy for Cys. The text itself, where that is nothing. */
const partsLabel = (text: string): string => keptLabel(text, (l) => (readsAsResidue(l) ? null : labelReading(l)));

/** `asGroup`, of a label as it is kept. */
function labelAsGroup(typed: string, label: string): Resolved {
  const text = typed.normalize("NFKC").trim();
  const no = (problem: string): Resolved => ({ readings: [], problem });
  const read = readLabel(label, isElementSymbol);
  // (an element's symbol that is a group's name too - Ac, Pr, Ts - is the group, as on the canvas)
  const named = read.kind === "element" && isElementSymbol(label) && abbreviationOf(label);
  if (read.kind === "element" && !named) {
    const formula = `${read.isotope ? `${read.isotope}` : ""}${read.el}${read.charge ? (read.charge > 0 ? "+" : "-").repeat(Math.abs(read.charge)) : ""}`;
    return { readings: [{ typed, as: "element", el: read.el, ...(read.charge ? { charge: read.charge } : {}), ...(read.isotope ? { isotope: read.isotope } : {}), formula }] };
  }
  // (an R group is bonded: a label read otherwise bonded - NCS, isothiocyanato - is read so)
  const known = read.kind === "charge" ? null : (bondedAbbreviationStructure(label) ?? abbreviationStructure(label));
  // (one that reads alone as a whole molecule or as nothing, and is a group on a bond - CO2Na, SO3K: lib/chem/labelOnBonds)
  const onBond = read.kind === "charge" || known?.attach.length ? null : readOnBonds(label, [{ order: 1, to: { el: "C" } }]);
  const group = onBond?.takes === 1 ? onBond.s : known;
  if (!group) return no(`"${text}" is not a group, an element or a SMILES with "*"`);
  if (!group.attach.length) return no(`${label} is a whole molecule, not a group: it is attached by none of its atoms`);
  if (group.attach.length > 1) return no(`${label} is attached by ${group.attach.length} atoms: an R group is attached by one`);
  if (group.lends?.[0]) return no(`${label} is a ligand, bound by a pair it lends: an R group is bonded by one single bond`);
  if (group.haptic?.length) return no(`${label} is bound through a pi system: an R group is bonded by one single bond`);
  // (named as the dictionary names it bonded - NCS, isothiocyanato; one put together by rule, SO2Ph, by its label alone)
  const entry = group === known ? (bondedAbbreviationOf(label) ?? abbreviationOf(label)) : undefined;
  const name = entry && !entry.carrying && entry.name !== label ? entry.name : undefined;
  return { readings: [{ typed, as: "label", label, group, formula: groupFormula(group), ...(name ? { name } : {}) }] };
}

/**
 * A whole molecule, read: as a SMILES, where it is one (`smilesMolecule`),
 * and as a molecule the dictionary draws whole - a reagent (DMF, Et3N,
 * NBS), a complex's formula (PdCl2), or a ligand bound only by pairs it
 * lends (THF, py) - typed as written or in small letters (dmf, et3n), as a
 * label is given its case on the canvas (smart labels): a formula in
 * capitals (ET3N) is not, its elements' case being what it says. Named by
 * the dictionary's name where it has one; a complex's formula and a
 * formula read by rule, by their label alone.
 * Where the text is both, the compound first where chemists write it so
 * (NBS, CO, BrCN: lib/chem/compoundNames `writtenForCompound`), else the
 * SMILES. A group (Me, CN) is no molecule - nor an element's symbol alone,
 * but as a SMILES, or with its charge, an ion (Fe3+: `elementIon`) -, though a few groups' formulas are a molecule's too, and
 * at a point of the page are that: CO, SO2, NO (`aloneReading`). None where neither reads: the plugin that reads SMILES
 * may still read it, as it did before anything here. A residue's symbol is
 * its free compound (lib/chem/residueTable), a hyphen typed with it or not,
 * and what its letters put together would be comes after it (His, and H, I
 * and S); a nucleoside's one letter comes after all else (C, methane, then
 * cytidine).
 *
 * A word is no formula (lib/chem/compoundNames): "water" is not W, At and Er,
 * but water, by its name, as any compound the dictionary has is read by its
 * name in any case (`nameTyped`); "nacl" and "meoh", written so, are formulas. A common compound's name (lib/chem/commonCompounds) is that
 * compound's only where the text is no label of the chemist's own: with an abbreviation Menthol of theirs, menthol is that group.
 *
 * A peptide's line of symbols (Boc-Ala-Gly-OMe: lib/chem/peptideLine) is read
 * after those, and where it is one but a symbol of it is not known, why is
 * said (`problem`) with nothing read. One in one-letter symbols comes last:
 * CCCC is butane, then four cysteines; and beside a SMILES only from
 * `LETTERS_BESIDE_SMILES` of them on, CC and CCN being typed on the way to
 * every other SMILES.
 */
function asMolecule(typed: string): Resolved {
  const text = typed.normalize("NFKC").trim();
  const readings: Reading[] = [];
  if (!text) return { readings };
  // (NOCl is nitrosyl chloride alone: read as a SMILES it would be another compound nobody writes so)
  const smiles = formulaAlone(text) ? null : smilesMolecule(text);
  if (smiles) readings.push({ typed, as: "smiles", label: text, group: smiles, formula: structureFormula(smiles) });
  const label = keptLabel(text, labelReading);
  const symbol = readsAsResidue(label) ? label.replace(/^-|-$/g, "") : residueAfterGroup(text);
  const residue = symbol && residueRead(symbol);
  if (residue) readings.push(compoundOf(typed, symbol, residue.name));
  const parts = residue ? partsLabel(text) : label;
  // (what a residue's letters put together would be stays beside it, whatever word they spell: His, and H, I and S)
  const whole = readsAsResidue(parts) || (!residue && wordNoFormula(text, parts)) ? null : (wholeLabel(typed, parts) ?? elementIon(typed, parts));
  // (a small molecule's own formula before what its letters put together are: cs2, no Cs2)
  const compound = (residue ? null : aloneReading(typed, text)) ?? whole;
  if (compound?.as === "label" && !residue && writtenForCompound(compound.label)) readings.unshift(compound);
  else if (compound) readings.push(compound);
  const named = compound || residue ? null : nameTyped(typed, isOwnLabel(label));
  if (named) readings.push(named);
  // (letters two compounds are called by: the other right after the one they are first)
  const first = residue ? null : (compound ?? named);
  const also = first ? alsoMeant(typed, text) : null;
  if (also) readings.splice(readings.indexOf(first!) + 1, 0, also);
  const letter = residueByLetter(text);
  if (letter) readings.push(compoundOf(typed, letter.residue.symbol, letter.name));
  const line = peptideRead(text, (l) => keptLabel(l, labelReading));
  if (line && "smiles" in line) readings.push(peptideOf(typed, line));
  const letters = smiles && text.length < LETTERS_BESIDE_SMILES ? null : peptideOfLetters(text);
  if (letters && "smiles" in letters) readings.push({ ...peptideOf(typed, letters), letters: true });
  return line && "problem" in line && !readings.length ? { readings, problem: line.problem } : { readings };
}

/** How many one-letter symbols a text that is a SMILES too has at least, to be offered as a peptide's line beside it. */
export const LETTERS_BESIDE_SMILES = 4;

/** A peptide's line, as a reading. */
function peptideOf(typed: string, { line, smiles, residues, ring }: Extract<PeptideRead, { smiles: string }>): PeptideReading {
  const group = smilesMolecule(smiles)!;
  return { typed, as: "peptide", label: line, smiles, group, formula: structureFormula(group), residues, ...(ring ? { ring } : {}) };
}

/** The free compound a residue's symbol names, as a reading. */
function compoundOf(typed: string, label: string, name: string): Reading {
  const group = abbreviationStructure(label)!;
  return { typed, as: "label", label, group, formula: structureFormula(group), name };
}

/** A compound by its name, or by a label of it, in any case (lib/chem/compoundNames): Water, tetrahydrofuran, tfa; and NACL, a formula of letters alone written all in capitals. Null for any other text, and for a common compound's name that is a label of the chemist's own (`own`). */
function nameTyped(typed: string, own: boolean): Reading | null {
  const text = typed.normalize("NFKC").trim();
  const named = compoundNamed(text);
  if (named) {
    if (own && isCommonCompound(named.label)) return null;
    const whole = wholeLabel(typed, named.label) ?? aloneReading(typed, named.label);
    return whole?.as === "label" ? { ...whole, name: named.name } : null;
  }
  if (!/^[A-Z]{4,}$/.test(text)) return null;
  const label = keptLabel(text.toLowerCase(), labelReading);
  return writtenSmall(text, label) ? wholeLabel(typed, label) : null;
}

/** The other compound letters in use for two are, in the case they are typed in (lib/chem/shortNames `ALSO_MEANT`): TEA's triethanolamine. Null for any other text, and for letters that are a label of the chemist's own. */
function alsoMeant(typed: string, text: string): Reading | null {
  const letters = text.toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(ALSO_MEANT, letters) || isOwnLabel(text)) return null;
  const other = wholeLabel(typed, ALSO_MEANT[letters]);
  return other?.as === "label" ? { ...other, name: other.name ?? OTHER_BY_RULE[other.label] } : null;
}
/** What those read by rule are called, whose label says the formula alone. */
const OTHER_BY_RULE: Readonly<Record<string, string>> = { PhNMe2: "N,N-dimethylaniline", Me2O: "dimethyl ether" };

/** A small molecule by its formula, which is a group or nothing on a bond (lib/chem/labelOnBonds `moleculeAlone`): CO2, N2, SO2. Null for any other text. */
function aloneReading(typed: string, text: string): Reading | null {
  const alone = moleculeAlone(text);
  return alone && { typed, as: "label", label: alone.label, group: alone.group, formula: structureFormula(alone.group), name: alone.name };
}

/** What an element's anion is called, as an ion by itself, the H's typed with it among its letters. */
const ANION_NAMES: Readonly<Record<string, string>> = {
  H: "hydride", F: "fluoride", Cl: "chloride", Br: "bromide", I: "iodide", "O-2": "oxide", "S-2": "sulfide", "Se-2": "selenide", "Te-2": "telluride",
  "N-3": "nitride", "P-3": "phosphide", "As-3": "arsenide",
};

/**
 * An element with its charge, an ion by itself, as the page reads it typed on an atom (utils/labelTyping `readLabel`): Fe3+, Cl-, O2-, Fe(3+)
 * - named iron(3+), chloride, oxide. Null for any other, where the H's typed are not those it has by itself (N+, OH2-), and for N3-, which is
 * azide's formula as much as nitride's: N(3-) says which.
 */
function elementIon(typed: string, label: string): Reading | null {
  const read = readLabel(label, isElementSymbol);
  if (read.kind !== "element" || !read.charge || read.isotope || !isElementSymbol(read.el) || /^N3[^\d]$/.test(label)) return null;
  const { el, charge } = read;
  const hs = implicitHydrogens(el, 0, charge);
  if (hs || /H\d*[^A-Za-z]*$/.test(label.slice(el.length))) return null;
  const group: GroupStructure = { atoms: [{ el, hs: 0, charge }], bonds: [], attach: [] };
  const name = charge > 0 ? `${ELEMENTS.find((e) => e.symbol === el)!.name}(${charge}+)` : ANION_NAMES[charge === -1 ? el : `${el}${charge}`];
  return { typed, as: "label", label, group, formula: structureFormula(group), ...(name ? { name } : {}) };
}

/** A label the dictionary draws whole (`asMolecule`), or null. */
function wholeLabel(typed: string, label: string): Reading | null {
  const named = abbreviationOf(label);
  const whole = named && (named.kind === "reagent" || named.kind === "complex" || named.kind === "ligand") ? abbreviationStructure(label) : null;
  const lendsAll = whole && whole.attach.length > 0 && !whole.haptic?.length && whole.attach.every((_, k) => whole.lends?.[k]);
  if (named && whole && (!whole.attach.length || lendsAll)) {
    const formula = structureFormula({ ...whole, attach: [] });
    // (a formula read by rule is named by its formula, and a complex's by its parts - "palladium, 2 Cl": its label says more)
    const name = named.kind !== "complex" && named.name !== formula && !(named.name === label && (named.ions || chargeWritten(label))) ? named.name : undefined;
    return { typed, as: "label", label, group: { ...whole, attach: [] }, formula, ...(name ? { name } : {}) };
  }
  return null;
}

/**
 * `text` as a whole molecule's SMILES: read, with no "*", and its aromatic
 * atoms each in a ring of them, given their double bonds back (Kekulé, as a
 * SMILES pasted is) - or null where it is none: "BnBr" has an aromatic
 * nitrogen outside any ring, and is a label.
 */
function smilesMolecule(text: string, open = false): GroupStructure | null {
  let read: Smiles;
  try {
    read = readSmiles(text);
  } catch {
    return null;
  }
  if (!read.atoms.length || (!open && read.atoms.some((a) => a.el === "*"))) return null;
  // (an aromatic atom is in a ring of aromatic bonds: two of them at least)
  const aromaticBonds = read.atoms.map(() => 0);
  for (const b of read.bonds) {
    if (b.order !== 4) continue;
    aromaticBonds[b.a1]++;
    aromaticBonds[b.a2]++;
  }
  if (read.atoms.some((a, i) => a.aromatic && aromaticBonds[i] < 2)) return null;
  // (and its aromatic rings given single and double bonds as written: c1cccc1 has none for one carbon, c1ccnc1 reads only with an
  //  H on its n nobody wrote - none, then: the plugin that reads SMILES says why)
  if (aromaticRefusal(read.atoms, read.bonds)) return null;
  const orders = kekuleOrders(read.atoms, read.bonds);
  return {
    atoms: read.atoms.map(({ aromatic: _aromatic, cls: _cls, ...atom }) => atom),
    bonds: read.bonds.map((b, i) => ({ a1: b.a1, a2: b.a2, order: orders[i], ...(b.cisTrans ? { cisTrans: b.cisTrans } : {}) })),
    attach: [],
  };
}

/**
 * Whether two plain formulas hold the same atoms, in any order: PdCl2 and
 * Cl2Pd. Anything else - a group's label (Et3N), a charge - is not one.
 */
export function sameFormula(a: string, b: string): boolean {
  const counts = (f: string) => {
    if (!/^([A-Z][a-z]?\d*)+$/.test(f)) return null;
    const by = new Map<string, number>();
    for (const [, el, n] of f.matchAll(/([A-Z][a-z]?)(\d*)/g)) by.set(el, (by.get(el) ?? 0) + (n ? Number(n) : 1));
    return by;
  };
  const x = counts(a), y = counts(b);
  return x != null && y != null && x.size === y.size && [...x].every(([el, n]) => y.get(el) === n);
}

/** A reading's formula with the charge of what it reads, as a formula in a line of text has it: the chloride's Cl-, CH2NMe3+'s C4H11N+. (An element's says its own.) */
export function formulaCharged(r: Reading | PeptideReading): string {
  const charge = "group" in r ? r.group.atoms.reduce((sum, a) => sum + (a.charge ?? 0), 0) : 0;
  return `${r.formula}${charge ? `${charge > 0 ? "+" : "-"}${Math.abs(charge) > 1 ? Math.abs(charge) : ""}` : ""}`;
}
