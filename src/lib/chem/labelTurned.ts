/**
 * A label typed as it is drawn on a bond's left, turned round to read from the bond (./smartLabel, rule 3): AcO is OAc, MeO2C CO2Me.
 *
 * The letters turned unit by unit are often another compound's: PhSO2 is OOSPh so, MeOCO an acetate. So what is turned must be what was
 * typed. The label is read the way it was typed, its last atom at the bond (./abbreviations `readsInward`), and of the texts it may be
 * turned into - unit by unit, and atom by atom with what is on each (`turnedByAtom`) - one stands only where it is that same group.
 * With none, the label is turned into nothing and stays words. One that reads as no chain that way - MeO2C, whose O2 is on the C, H2N,
 * TBSO - is turned unit by unit, as a chemist writes it.
 *
 * A label that is two compounds, one as likely as the other, is turned into neither (`twoWays`).
 */
import { abbreviationOf, abbreviationStructure, alkylsNamed, LEFT_OF_BOND, labelUnits, readsAsResidue, readsInward, reversedLabel, smilesGroup, writtenFromBond } from "./abbreviations";
import { signWritten } from "./labelOnBonds";
import { sameStructure } from "./ligands";
import { isElementSymbol } from "./elements";
import { residueWays } from "./residueTable";
import { transitionMetal } from "./perception/elements";

/** The texts a label typed as on a bond's left may be kept as, the first the likeliest. */
export function turnedRound(label: string): string[] {
  return turnedTexts(label).filter((text) => !nameByChance(label, text));
}

/** The texts a label on a bond at its right may be kept as (`turnedRound`), a charge written last staying last: O3S- is SO3-, Me3N+ NMe3+. */
export function turnedOnBond(label: string): string[] {
  const letters = signWritten(label)?.el ?? label;
  return turnedRound(letters).map((text) => text + label.slice(letters.length));
}

/**
 * The texts a label on a bond at its right may be kept as, its charge written where a label is drawn turned round has it: first, or at the
 * onium with the rest of the chain after it - -O2C is CO2-, (2-)O3P PO3(2-), -O2CCH2 CH2CO2-, Me3N+CH2 CH2NMe3+. None for one with no charge there.
 */
export function turnedWithSign(label: string): string[] {
  const m = /^()([+\u2212-]|\(\d[+\u2212-]\))([A-Z(].*)$/.exec(label) ?? /^([^()]*)(\+)([A-Z(].*)$/.exec(label);
  if (!m || /[+\u2212-]$/.test(label)) return [];
  const letters = m[1] + m[3];
  return [...new Set([...turnedRound(letters), turnedByAtom(letters)])].map((text) => text + m[2]);
}

/**
 * Whether a label turned round spells, by chance, a ligand's or a reagent's name that is one word - DOC cyclooctadiene's COD, FMD
 * dimethylformamide's DMF: a formula is written the other way round on a bond's left, a name never.
 */
function nameByChance(label: string, turned: string): boolean {
  // (a cyanate or its like the other way round is meant so: SCN on a bond's left is NCS, though that alone is a reagent)
  const known = turned === label || LEFT_OF_BOND[label] === turned ? undefined : abbreviationOf(turned);
  return (known?.kind === "ligand" || known?.kind === "reagent") && labelUnits(turned).length === 1 && labelUnits(label).length > 1;
}

/** `turnedRound`, a name spelt by chance among them. */
function turnedTexts(label: string): string[] {
  const back = writtenFromBond(reversedLabel(label));
  // (an H on an S with its O's is written so by nobody: HSO2 is no SO2H)
  if (twoWays(label) || /^H(?:S|Se)O\d/.test(label)) return [];
  const [meant] = readsInward(label);
  // (it reads as no chain that way: written turned round already, its O's before what they are on - but nothing of three units or more
  //  begins so with an S, and the O2 between an S and a C is the sulfone's, no ester's: MeSO2C)
  if (!meant) {
    const units = labelUnits(label);
    const sulfone = units.some((u, i) => u === "O2" && /^Se?$/.test(units[i - 1] ?? "") && /^C(?![a-z])/.test(units[i + 1] ?? ""));
    return sulfone || (/^Se?$/.test(units[0]) && units.length > 2) ? [] : [back];
  }
  return [...new Set([back, writtenFromBond(turnedByAtom(label))])].filter((text) => {
    const g = abbreviationOf(text);
    // (an element with its H - OH, NH2 - is no group of the dictionary's: read as it is)
    return !g || !!g.kind || sameGroup(g.smiles, meant);
  });
}

/**
 * A label turned round atom by atom, each with what is written on it after it: its H's and halogens (CF3SO2 is SO2CF3, TsNH NHTs), an
 * =O in brackets (MeS(O)2 S(O)2Me), a cyanate or its like the other way round (NCSCH2 CH2SCN), and an S or an Se with its O's - PhSO
 * SOPh, PhSO2S SSO2Ph, MeSO3 OSO2Me. A carbon's O is not one of them: MeCO2 is an ester's or an acetate's.
 */
function turnedByAtom(label: string): string {
  const blocks: string[] = [];
  let atom = "";
  for (const unit of labelUnits(label)) {
    const k = blocks.length - 1;
    const held = !!atom && (/^(?:H|D|F|Cl|Br|I)\d*$/.test(unit) || /^\((?:O|S)\)\d?$/.test(unit));
    if (held) blocks[k] += unit;
    else if ((atom === "S" || atom === "Se") && blocks[k] === atom && /^O[23]?$/.test(unit)) blocks[k] = unit === "O3" ? `O${atom}O2` : atom + unit;
    else {
      blocks.push(LEFT_OF_BOND[unit] ?? reversedLabel(unit));
      atom = "";
    }
    if (isElementSymbol(unit)) atom = unit;
  }
  return blocks.reverse().join("");
}

/**
 * The two ways of writing a label that says two compounds, both usual, so that it is read as neither: typed as on a bond's left, a P or an
 * As with its groups before it and an O or an S after - Ph2PO, OPPh2 or P(O)Ph2. An alkyl written out is given by its name: (CH3O)2PO is
 * OP(OMe)2 or P(O)(OMe)2. And a residue's symbol, which says neither side it is bonded on: Cys is -Cys, by its N, or Cys-, by its C=O;
 * Asx, Asp or Asn (./residueTable). And a metal's oxo groups with an S, an Se or a P in no brackets after them - MoO2SPh -, its
 * thiolate or the sulfinate, MoO2(SPh) or Mo(O2SPh). Null for any other label.
 */
export function twoWays(label: string): [string, string] | null {
  const known = abbreviationOf(label);
  const residue = !known || readsAsResidue(label) ? residueWays(label) : null;
  if (residue) return residue;
  const oxo = known ? null : /^([A-Z][a-z]?)O([23])((?:Se?|P)(?![a-z]).*)$/.exec(label);
  if (oxo && transitionMetal.has(oxo[1])) {
    const [, metal, n, rest] = oxo;
    const ways: [string, string] = [`${metal}O${n}(${rest})`, `${metal}${n === "3" ? "O" : ""}(O2${rest})`];
    if (ways.every((one) => abbreviationOf(one))) return ways;
  }
  const ended = /(P|As)([OS])$/.exec(label);
  if (!ended || known) return null;
  const ways = [label, alkylsNamed(label)].map((l): [string, string] => {
    const heads = reversedLabel(l).slice(ended[0].length);
    return [`${ended[2]}${ended[1]}${heads}`, `${ended[1]}(${ended[2]})${heads}`];
  });
  return ways.find((w) => w.every((one) => abbreviationOf(one))) ?? null;
}

/** The bonds a main-group metal has with its last one a carbon's: ClZn-, Et2Al-. */
const METAL_BONDS: Record<string, number> = { Be: 2, Mg: 2, Zn: 2, Cd: 2, Hg: 2, Al: 3, Ga: 3, In: 3 };

/**
 * A metal typed last, with what is on it before it and one bond to come, as it reads from that bond, the metal first: ClZn is ZnCl, BrMg
 * MgBr, AcOHg HgOAc - drawn on a bond's left as it was typed, the metal at the bond. Null for any other label, a whole molecule
 * (Me2Zn) among them.
 */
export function metalFirst(label: string): string | null {
  const metal = /(?:Be|Mg|Zn|Cd|Hg|Al|Ga|In)$/.exec(label)?.[0];
  if (!metal || metal === label) return null;
  const read = abbreviationOf(label)?.kind === "complex" ? abbreviationStructure(label) : null;
  if (!read) return null;
  const at = read.atoms.flatMap((a, i) => (a.el === metal ? [i] : []));
  if (at.length !== 1 || read.bonds.reduce((sum, b) => sum + (b.a1 === at[0] || b.a2 === at[0] ? b.order : 0), 0) !== METAL_BONDS[metal] - 1) return null;
  const on = label.slice(0, -metal.length);
  for (const text of [on, ...turnedRound(on), reversedLabel(on)].map((t) => metal + t)) {
    const g = abbreviationOf(text)?.kind === "complex" ? abbreviationStructure(text) : null;
    if (g && sameStructure({ ...g, attach: [] }, { ...read, attach: [] })) return text;
  }
  return null;
}

/** Whether two groups, their SMILES "*" first, are one: every atom the same, its H and its charge too, and what is round it, out to all of the group. */
export const sameGroup = (a: string, b: string): boolean => a === b || sameStructure(smilesGroup(a), smilesGroup(b));
