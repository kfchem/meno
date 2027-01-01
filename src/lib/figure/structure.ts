/**
 * A figure read (lib/figure/read) as a structure in Meno's own units: its
 * atoms' labels read as a label typed is read, its bonds drawn as long as
 * Meno draws a bond, the page's y turned up as the drawing's is.
 */
import { NOMINAL_BOND_LENGTH } from "../chem/acs";
import { abbreviationOf, abbreviationStructure, bondedAbbreviationStructure, reversedLabel } from "../chem/abbreviations";
import { readOnBonds } from "../chem/labelOnBonds";
import { turnedRound, turnedWithSign } from "../chem/labelTurned";
import { ELEMENTS } from "../chem/elements";
import { AROMATIC_BOND, kekuleOrders } from "../chem/kekulize";
import { isotopeMass } from "../chem/isotopes";
import { nearEdgeSides, turnedLevel } from "./nearEdge";
import { chargeText, implicitHydrogens, mostBonds, valenceOrder, type Radical } from "../chem/molecule";
import { notMetal, takesLentPair } from "../chem/perception/elements";
import { hydrogenCounts, type CountedAtom, type CountedBond } from "../chem/perception/hydrogens";
import { overBonded } from "../chem/perception/overBonded";
import { bondsFromRight } from "../layout/names";
import { IN_LINE, lineOpenSaid, sameConfiguration } from "../chem/perception/stereo/from2d";
import { drawingOf, type DrawingModel } from "../layout/drawingOf";
import { linesOpen, readStereo, type DrawnAtom, type DrawnBond, type DrawnStereo } from "../layout/drawn";
import { placesOpen, type IdentityInput } from "../chem/identity";
import type { Places } from "../chem/perception/stereo/open";
import type { Tetrahedral } from "../chem/perception/stereo/types";
import { bondLength, INK_UNREAD, SUPERSCRIPTS, type FigureRead } from "./read";
import { otherReadings } from "./labelSplits";
import { bareInCage, CAGE_READ, CAGE_SAID, drawnBehind } from "./cages";
import { withRecognisedDepth } from "../chem/perception/projection/depth";
import { modelledCages } from "../chem/perception/projection/cageModels";
import { cageViews } from "../layout/recognised";

/** What a stereocentre drawn as a cross of plain bonds on the page's axes says: a Fischer projection's, read so only when the chemist asks. */
export const FISCHER_CROSS = "Drawn as a cross of plain bonds: no configuration is read. Read as Fischer projection, if it is one.";
/** What a stereocentre whose configuration nothing drawn at it states says: no wedge, no line, no depth read. */
export const NOT_DRAWN = "A stereocentre whose configuration is not drawn: none is read.";
/** What is said of a stereocentre whose wedge or hash states nothing, two of its bonds in one line or on one another (from2d `IN_LINE`). */
export const WEDGE_OPEN = "A wedge or hash is drawn at this stereocentre, but its bonds do not say which way it points: no configuration is read.";

/** What a label reads as - an element, with its charge, or a label Meno keeps as a group's name - or null, where it reads as nothing. */
export type LabelReader = (label: string) => { el: string; charge?: number; isotope?: number; /** How many D it writes on its atom, each an atom of its own. */ deuterium?: number } | null;

/** The elements whose hydrogens a label writes one by one, some of them D. */
const HOLDS_HYDROGEN = new Set(["B", "C", "N", "O", "Al", "Si", "P", "S", "Ge", "As", "Se", "Sn"]);

/**
 * A label of one atom with its hydrogens, some of them deuterium, or with its mass number between them and its symbol - CD2, CHD, D2C, 13CD3,
 * ND+ - or a D alone: which element, how many H and how many D, its mass number and its charge. Null for a label with no D and
 * no mass number inside it: any other reader's.
 */
export function heavyLabel(label: string): { el: string; charge?: number; isotope?: number; hydrogens: number; deuterium: number } | null {
  if (label === "D") return { el: "H", isotope: 2, hydrogens: 0, deuterium: 0 };
  const m = new RegExp(`^((?:[HD]\\d*)*)((?:\\d{1,3})|[${SUPERSCRIPTS}]{1,3})?([A-Z][a-z]?)((?:[HD]\\d*)*)([+-]?)$`).exec(label);
  if (!m || !HOLDS_HYDROGEN.has(m[3])) return null;
  const count = (c: string) => [...(m[1] + m[4]).matchAll(new RegExp(`${c}(\\d*)`, "g"))].reduce((t, x) => t + (x[1] ? Number(x[1]) : 1), 0);
  const [hydrogens, deuterium] = [count("H"), count("D")];
  const isotope = m[2] ? Number([...m[2]].map((c) => (SUPERSCRIPTS.includes(c) ? SUPERSCRIPTS.indexOf(c) : c)).join("")) : 0;
  if (!deuterium && !(m[1] && isotope)) return null;
  // (no more than an atom holds: a count of ten is another thing's)
  if (hydrogens + deuterium > 4) return null;
  return { el: m[3], hydrogens, deuterium, ...(isotope ? { isotope } : {}), ...(m[5] ? { charge: m[5] === "+" ? 1 : -1 } : {}) };
}

/**
 * What no label says, so that a letter drawn as a shape was read as another: a count that begins with a naught (0H, Ph02S; not an R0, a group's
 * number), two or more deuteriums on a sulfur beside its bond, written either way (SD2Ph, PhD2S; not the CD2 of a CD2SMe), a thallium in a TIPS.
 */
const MISREAD = /(?:^|[^\dR])0|SD[2-9]|(?:^|[^\dBCNi])D[2-9]S|TlPS/;

/** A label of what a compound varies by, as it is printed: an R, numbered or not, by itself or by the atoms it is set on (OR, CO2R, NHR, NR2). */
const VARIED = /^(?:(?:O|S|N|NH|CO|CO2|OCO|SO2)?R\d*|R\d*(?:O|S|N|HN|OC|O2C|OCO|O2S))$/;

/**
 * A label as drawn, read: as it is, or - drawn on its bond's left, read
 * from the bond outward - turned round (HO as OH, TBSO as OTBS, MeO2C as
 * CO2Me, H2N as NH2), or an HN before a group as NH (BocHN as NHBoc).
 * Where its bonds are known to come in from the right (`fromRight`), turned
 * round first. `shaped`: its letters read from shapes, not written as text -
 * then none that no label says (`MISREAD`), as it is drawn or turned.
 */
export function readDrawnLabel(drawn: string, reads: LabelReader, fromRight = false, shaped = false): { el: string; charge?: number; isotope?: number; deuterium?: number; read: boolean } {
  if (shaped && MISREAD.test(drawn)) return { el: drawn, read: false };
  // (a mass number is its element's whichever way the label is read: 3N is never N3, an azide)
  if (/^\d{1,3}[A-Z][a-z]?(?:H\d*)?[+-]*$/.test(drawn)) {
    const r = reads(drawn);
    return r ? { ...r, read: true } : { el: drawn, read: false };
  }
  // (text read off a picture is the label as shown: where its bond comes in from the right, read outward from it first - NCO
  //  there is a cyanate, O bonded (IUPAC GR-2.1.6); elsewhere as it is first - NCO an isocyanate)
  // (a label of elements alone is turned element by element too, left of its bond: NCS, one unit of the table - the reagent's
  //  name - shown there is SCN, S bonded. Never a group's name - BrZ, DMPM - which names a group whichever way it is shown)
  // (and a group's label whose units split it mid-symbol, NCSe as NCS and e: turned symbol by symbol too, after its units - SeCN)
  const named = abbreviationStructure(drawn);
  const split = reversedLabel(drawn) !== drawn && !reads(reversedLabel(drawn));
  const symbols =
    fromRight && (!(named && named.attach.length) || split) && /^(?:[A-Z][a-z]?\d*)+$/.test(drawn) ? drawn.match(/[A-Z][a-z]?\d*/g)!.reverse().join("") : null;
  const turned = [...new Set([...turnedRound(drawn), ...(symbols ? [symbols] : [])])].filter((t) => t !== drawn);
  const tries = fromRight ? [...turned, drawn] : [drawn, ...turned];
  // (a charge written last stays last, turned round or not: H3N+ as NH3+)
  const charged = /^(.+?)(\d*[+-]+\d*)$/.exec(drawn);
  if (charged) tries.push(`${reversedLabel(charged[1])}${charged[2]}`);
  // (an onium's + within a label drawn turned round, after its N, P or S: Me3N+H2C is CH2NMe3+, kept as that where no label reads it)
  const onium = /^([^+-]*\d(?:N|P|S|As))\+([A-Z][^+-]*)$/.exec(drawn);
  // (an acid's charge of more than one, in brackets before a label drawn turned round: (2-)O3P is PO3(2-), kept as that too)
  const acid = /^\(\d[+-]\)/.test(drawn) ? turnedWithSign(drawn).find((t) => readOnBonds(t, [{ order: 1 }])) : null;
  const outward = onium ? `${reversedLabel(onium[1] + onium[2])}+` : acid;
  if (outward) tries.push(outward);
  const hn = /^H(\d*)([A-Z][a-z]?)(?=[A-Z(]|$)/.exec(drawn);
  if (hn && hn[2] !== "H") tries.push(`${hn[2]}H${hn[1]}${drawn.slice(hn[0].length)}`);
  // (a group's label before one atom's with its D written out: CD3 is the group, whichever way it is read first)
  let atom: ReturnType<LabelReader> = null;
  // (nor, of letters read from shapes, as what no label says when it is turned round: a PhD2NHSH2C, a CH2NHSD2Ph)
  // (nor an amino acid's three letters by turning round what begins with a small one: an oPr is a propyl, or a propoxy, whose first letter is told
  //  badly, and no Pro - proline)
  const byChance = (t: string) => /^[a-z][A-Z][a-z]$/.test(drawn) && t !== drawn && abbreviationOf(t)?.kind === "reagent";
  for (const t of tries.filter((t) => !shaped || (!MISREAD.test(t) && !byChance(t)))) {
    const r = reads(t);
    if (r && !r.deuterium) return { ...r, read: true };
    atom ??= r;
  }
  return atom ? { ...atom, read: true } : { el: outward ?? drawn, read: false };
}

/**
 * An atom of the structure a figure reads as. A copy of a repeat unit's
 * atom read so many times stands for the figure's atom it copies (`of`, by
 * index; none where it is the figure's own atom at its index), and each of
 * the unit's atoms, copies and all, carries the unit's count, the first
 * unit's the paradigm (`multiple`: a CTfile multiple group).
 */
export type StructureAtom = {
  x: number;
  y: number;
  el: string;
  charge?: number;
  isotope?: number;
  radical?: Radical;
  /** Its depth, nearer larger, in a cage drawn in perspective and read as one: its near and far said by a bond drawn broken where another passes in front (`cageDepth`). */
  z?: number;
  /** Whether such an atom is a stereocentre the drawing itself shows. */
  centre?: true;
  unsure?: string[];
  of?: number;
  multiple?: { group: number; n: number; paradigm?: true };
};
export type StructureBond = {
  a: number;
  b: number;
  order: 1 | 2 | 3;
  stereo?: "up" | "down" | "wavy";
  bold?: boolean;
  /** A ring's near edge in perspective, wedge-shaped, narrow at `a`: no configuration (lib/figure/nearEdge). */
  side?: true;
  /** Hashes drawn even, a line: no narrow end. */
  hashed?: true;
  unsure?: string[];
  /** A dative bond, from `a`, the donor, to `b`. */
  dative?: true;
};

/**
 * How many hydrogens a label as drawn writes on its atom: OH 1, NH2 2, HN 1, N none, 13CH3 3; and CHD 1, its D an atom of its own
 * (`deuterium`: the label was read so). None for a carbon with its mass number alone (13C): it marks a corner, its hydrogens not written.
 */
function drawnHydrogens(label: string, deuterium = false): number | null {
  if (/^\d+C$/.test(label)) return null;
  const heavy = label === "D" ? null : heavyLabel(label);
  if (heavy && (deuterium || !heavy.deuterium)) return heavy.hydrogens;
  const m = /^(?:H(\d*))?([A-Z][a-z]?)(?:H(\d*))?[+-]*$/.exec(label.replace(/^\d{1,3}(?=[A-Z])/, ""));
  if (!m) return null;
  const n = (s: string | undefined) => (s == null ? 0 : s === "" ? 1 : Number.parseInt(s));
  return n(m[1]) + n(m[3]);
}

const NAMES = new Map(ELEMENTS.map((e) => [e.symbol, e.name]));
/** The masses compounds are labelled with, of the elements most often numbered in a drawing: the stable ones, and the radioactive ones used as tracers. */
const LABELLED: Record<string, readonly number[]> = { H: [1, 2, 3], B: [10, 11], C: [11, 12, 13, 14], N: [13, 14, 15], O: [15, 16, 17, 18], F: [18, 19] };
/**
 * An atom read as `el`, with its charge and unpaired electrons, as the core's rule for too many bonds counts it (perception/overBonded):
 * an element's; or a group's - one bonded by one atom, OMe - its atom, the group's own bonds to it and its hydrogens counted as hydrogens
 * stated, so that what it has left past them is what it takes; any other (a metal's label, a label that names no group) as no element,
 * never past what it takes.
 */
function countedAs(el: string, charge: number, radical?: Radical): CountedAtom {
  const own = { el, ...(charge ? { charge } : {}), ...(radical ? { radical } : {}) };
  if (NAMES.has(el)) return own;
  // (bonded, as a label taking bonds is: NCS, isothiocyanato)
  const g = bondedAbbreviationStructure(el) ?? abbreviationStructure(el);
  if (!g || g.attach.length !== 1 || g.haptic?.length || g.lends?.some(Boolean)) return own;
  const a = g.atoms[g.attach[0]];
  const bonds = g.bonds.filter((b) => b.a1 === g.attach[0] || b.a2 === g.attach[0]).reduce((t, b) => t + b.order, 0);
  // (its hydrogens where its SMILES says them, in brackets; else as many as its valence leaves, however it is bonded - =NOAc)
  return { ...own, el: a.el, charge: (a.charge ?? 0) + charge, hs: bonds + (a.hs ?? 0) };
}

/** What is said of a whole molecule's name with a bond to it, after the name. */
export const WHOLE_MOLECULE = "is a whole molecule's name, or a group and its number: what is bonded here is not read.";

/** The elements that have no bond in any compound a figure draws. */
const BONDLESS: ReadonlySet<string> = new Set(["He", "Ne"]);
const calledAs = (el: string) => (el === "C" ? "a carbon" : (NAMES.get(el) ?? `"${el}"`));

/** How short a bond's open end may be drawn, for the figure's bond, before it is taken to have been drawn to something not read. */
const SHORT_END = 0.72;
/** The same of a hash, which is measured from its corner, not from its first line, a tenth of a bond on. */
const SHORT_HASH = 0.8;
/** What is said of an open end drawn longer than `LONG_END`. */
export const LONG_OPEN = "Its bond is drawn far longer than the figure's others, with no label at its end: it may be a line beside the structure.";
/** The longest a bond's open end with no label is drawn, in the figure's bonds: a longer line may be a pointer, an axis or a bar that touches the structure. */
const LONG_END = 2.2;
/** What is said of a bond drawn as a bar or a frame's side is: bold and longer than `LONG_BOLD`, or thicker still (`ReadBond.bar`) with nothing at one end. */
export const BOLD_BAR = "It is drawn far thicker than the figure's other bonds: it may be a bar or a frame's side beside the structure.";
/** The longest a bold bond is drawn, in the figure's bonds: a Haworth ring's front edge. */
const LONG_BOLD = 1.6;
/**
 * How short its line may be drawn from the edge of a label read from shapes, for the figure's bond, before it is taken for a dash or a sign by the
 * label: a half; or a quarter where its end lies a bond off the label's atom, as a carbon's does (from nine tenths of one to 1.15).
 */
const STUB = { line: 0.5, atBond: 0.25, from: 0.9, to: 1.15 };

/** How what an atom says of a charge no atom carries begins: "A charge of 18− is more than sulfur carries." - one place for the words and for those that tell the sentence (`saysChargeTooMuch`). */
const CHARGE_TOO_MUCH = "A charge of";
/** Whether a thing said of an atom is that its charge is more than its element carries - no valence, whatever its bonds. */
export const saysChargeTooMuch = (said: string): boolean => said.startsWith(CHARGE_TOO_MUCH);

/**
 * How long a bond of a structure read is drawn, in the page's points: the length most of its own bonds are drawn at - those
 * between two corners, where it has two or more, its labels' bonds drawn to a label's middle - and not the figure's, whose
 * other structures may be drawn larger or smaller; with too few bonds to say, the figure's.
 */
export function drawnBond(read: Pick<FigureRead, "atoms" | "bonds" | "bond">): number {
  const bare = (i: number) => !read.atoms[i].label && !read.atoms[i].el;
  const length = (b: FigureRead["bonds"][number]) => Math.hypot(read.atoms[b.a].x - read.atoms[b.b].x, read.atoms[b.a].y - read.atoms[b.b].y);
  const between = read.bonds.filter((b) => bare(b.a) && bare(b.b));
  const lengths = (between.length >= 2 ? between : read.bonds).map(length);
  return (lengths.length >= 2 ? bondLength(lengths) : 0) || read.bond;
}

/**
 * An atom labelled N2 or N2+ read by its bonds, never by its letters (IUPAC, glossary of class names, 1995: a diazo group is =N+=N- on a carbon, a
 * diazonium's N is triply bonded to the other): N2 at the end of ONE DOUBLE bond to a carbon is the diazo group - N+ double-bonded to the carbon and to an
 * N- - and N2+ at the end of ONE SINGLE bond to a carbon the diazonium group - N+ single-bonded to the carbon, triply to an N - each written out as its
 * atoms, the second a bond further along. Any other N2 - on two bonds or more, on one single bond uncharged, on a triple bond - is a label not read, marked as
 * it is: a word N2 may land on the atom beneath it, and that atom is a carbon, which an unread label leaves as drawn. O2 at a bond's end has no one meaning and
 * stays unread too.
 */
export function diazoRead(given: FigureRead): { read: FigureRead; parent: Map<number, number> } {
  const parent = new Map<number, number>();
  const here = (i: number) => given.bonds.filter((b) => b.a === i || b.b === i);
  const carbon = (j: number) => {
    const a = given.atoms[j];
    return !a.el && (!a.label || /^C(H\d?)?$/.test(a.label)) ? true : a.el === "C";
  };
  const atoms = given.atoms.map((a) => ({ ...a }));
  const bonds = [...given.bonds];
  const length = given.bond || drawnBond(given);
  given.atoms.forEach((a, i) => {
    if (a.el || (a.label !== "N2" && a.label !== "N2+")) return;
    const mine = here(i);
    const diazo = a.label === "N2";
    if (mine.length === 1 && mine[0].order === (diazo ? 2 : 1)) {
      const j = mine[0].a === i ? mine[0].b : mine[0].a;
      if (carbon(j)) {
        const away = Math.hypot(a.x - given.atoms[j].x, a.y - given.atoms[j].y) || 1;
        const next = atoms.length;
        parent.set(next, i);
        atoms[i] = { ...a, label: undefined, alts: undefined, el: "N", charge: 1 };
        atoms.push({ x: a.x + ((a.x - given.atoms[j].x) / away) * length, y: a.y + ((a.y - given.atoms[j].y) / away) * length, el: "N", ...(diazo ? { charge: -1 } : {}) });
        bonds.push({ a: i, b: next, order: diazo ? 2 : 3 });
        return;
      }
    }
    // (any other N2: a label not read, marked by the reader as any is)
  });
  return { read: { ...given, atoms, bonds }, parent };
}

/**
 * The figure with each D a label writes on its atom an atom of its own, hydrogen of mass 2, bonded to it (docs/CTFILE.md): the CD2 of a chain,
 * its two set in the widest room its bonds leave. A group's label that holds them (CD3, OCD3) stays the group. `parent`: the atom each was
 * written from.
 */
export function deuteriumRead(given: FigureRead, reads: LabelReader): { read: FigureRead; parent: Map<number, number> } {
  const parent = new Map<number, number>();
  const atoms = [...given.atoms];
  const bonds = [...given.bonds];
  const length = given.bond || drawnBond(given);
  given.atoms.forEach((a, i) => {
    if (a.el || !a.label) return;
    const others = given.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])).map((j) => ({ x: given.atoms[j].x - a.x, y: given.atoms[j].y - a.y }));
    const fromRight = bondsFromRight(others);
    // (as `structureOf` reads them: its letters written as text, or read from shapes, as every other reading of them is)
    const n = [a.label, ...(a.alts ?? [])].map((t, k) => readDrawnLabel(t, reads, fromRight, k > 0 || a.shaped)).find((r) => r.read)?.deuterium ?? 0;
    if (!n) return;
    const ways = others.map((d) => Math.atan2(d.y, d.x)).sort((p, q) => p - q);
    let [from, room] = [0, 2 * Math.PI];
    ways.forEach((w, k) => {
      const gap = (ways[k + 1] ?? ways[0] + 2 * Math.PI) - w;
      if (!k || gap > room) [from, room] = [w, gap];
    });
    for (let k = 1; k <= n; k++) {
      const way = from + (room * k) / (ways.length ? n + 1 : n);
      parent.set(atoms.length, i);
      bonds.push({ a: i, b: atoms.length, order: 1 });
      atoms.push({ x: a.x + Math.cos(way) * length, y: a.y + Math.sin(way) * length, el: "H", isotope: 2, ...(a.repeat ? { repeat: a.repeat } : {}) });
    }
  });
  return { read: { ...given, atoms, bonds }, parent };
}

/**
 * A structure read as the drawing a reader of its stereochemistry takes (lib/layout/drawingOf `DrawingModel`), each atom by its index
 * plus one, as it is put on the page (the page's figures `modelOf`): a wedge narrow at its first atom, a bold bond drawn bold, a ring's near
 * edge its shapes, hashes drawn even a hashed line, a dative bond's arrow from its donor.
 */
export function drawingModelOf(s: { atoms: readonly StructureAtom[]; bonds: readonly StructureBond[] }): DrawingModel & { bonds: StructureBondDrawn[] } {
  return {
    atoms: s.atoms.map((a, i) => ({
      id: i + 1,
      x: a.x,
      y: a.y,
      el: a.el,
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.isotope ? { isotope: a.isotope } : {}),
      ...(a.radical ? { radical: a.radical } : {}),
      ...(a.z != null ? { z: a.z } : {}),
      ...(a.centre ? { stereoCentre: true } : {}),
    })),
    bonds: s.bonds.map((b, i) => ({
      id: s.atoms.length + i + 1,
      a: b.a + 1,
      b: b.b + 1,
      order: b.order,
      ...(b.stereo ? { stereo: b.stereo } : {}),
      // (a wedge narrow where the figure has it, at its first atom)
      ...(b.stereo === "up" || b.stereo === "down" || b.side ? { narrow: b.a + 1 } : {}),
      ...(b.bold ? { display: "bold" as const } : {}),
      ...(b.side ? { display: "wedge" as const } : {}),
      // (hashes drawn even: a hashed line, read by the reader's one rule for lines)
      ...(b.hashed ? { display: "hashed" as const } : {}),
      // (a dative bond's arrow: a dative bond, from its donor)
      ...(b.dative ? { dative: true } : {}),
    })),
  };
}

/** A bond of a structure read as it is put on the page (`drawingModelOf`). */
export type StructureBondDrawn = {
  id: number;
  a: number;
  b: number;
  order: 1 | 2 | 3;
  stereo?: "up" | "down" | "wavy";
  narrow?: number;
  display?: "bold" | "hashed" | "wedge";
  dative?: true;
};

/**
 * The structure a figure reads as: the page's points made Meno's units,
 * a bond as long as Meno draws one (`drawnBond`), its middle at naught (or `about`); a ring drawn
 * with its circle given its double bonds. An atom whose label writes more
 * or fewer hydrogens than its bonds leave it is unsure, as is a label
 * nothing reads.
 */
export function structureOf(given: FigureRead, reads: LabelReader, about?: { x: number; y: number }): { atoms: StructureAtom[]; bonds: StructureBond[] } {
  // (each repeat unit drawn in brackets with a whole count read that many times, before anything is worked out of its atoms; an N2 by its bonds)
  const diazo = diazoRead(given);
  // (and each D a label writes on its atom an atom of its own)
  const heavy = deuteriumRead(diazo.read, reads);
  const { read, of, multiple } = repeatsExpanded(heavy.read);
  // (an atom written out of an N2, or a D out of its label, stands for the figure's atom it was written from, as a repeat unit's copy does)
  const written = new Map([...diazo.parent, ...heavy.parent]);
  of.forEach((o, i) => {
    if (written.has(o)) of[i] = written.get(o)!;
  });
  const drawn = drawnBond(given);
  const k = drawn ? NOMINAL_BOND_LENGTH / drawn : 1;
  const xs = read.atoms.map((a) => a.x);
  const ys = read.atoms.map((a) => a.y);
  // (its middle at naught - or `about`, the middle of the scheme it is in)
  const cx = about?.x ?? (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = about?.y ?? (Math.min(...ys) + Math.max(...ys)) / 2;
  // (a label drawn as shapes that reads as nothing: the next likeliest of its readings that reads)
  // (whether a label's bonds come in from its right: it is then read outward from them first)
  const fromRightAt = read.atoms.map((a, i) =>
    bondsFromRight(read.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])).map((j) => ({ x: read.atoms[j].x - a.x, y: read.atoms[j].y - a.y }))),
  );
  const labels = read.atoms.map((a, i) => {
    if (a.el) return { el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), read: true };
    if (!a.label) return null;
    // (a D with two bonds or more is no deuterium: a letter that stands for something else, not read)
    if (a.label === "D" && read.bonds.filter((b) => b.a === i || b.b === i).length !== 1) return { el: a.label, read: false };
    const fromRight = fromRightAt[i];
    const plain = readDrawnLabel(a.label, reads, fromRight, a.shaped);
    // (an ion's formula is a label only with its sign, whose ring is by it: BF4 with a minus is BF4-)
    const whole = !plain.read && Math.abs(a.marked ?? 0) === 1 ? readDrawnLabel(`${a.label}${a.marked === 1 ? "+" : "-"}`, reads, fromRight, a.shaped) : null;
    const first = whole?.read ? { ...whole, signed: true as const } : plain;
    // (He or Ne with a bond to it is no reading: an M is as near to an N drawn as a shape)
    const stands = (l: { el?: string; read: boolean }) => l.read && !(l.el && BONDLESS.has(l.el) && read.bonds.some((b) => b.a === i || b.b === i));
    if (stands(first)) {
      const or = a.near?.find((n) => {
        const r = readDrawnLabel(n, reads, fromRight, true);
        // (or the R of a varied group, which is read as no element)
        return (a.shaped && VARIED.test(n)) || (stands(r) && (r.el !== first.el || (r.charge ?? 0) !== (first.charge ?? 0)));
      });
      return or ? { ...first, or } : first;
    }
    // (an R is what is printed, and stays one as it does where it is text: never the B, the P or the K of its shape - said, where it is as near to one)
    if (a.shaped && VARIED.test(a.label)) {
      const or = a.near?.find((n) => stands(readDrawnLabel(n, reads, fromRight, true)));
      return or ? { ...first, or } : first;
    }
    for (const alt of a.alts ?? []) {
      const r = readDrawnLabel(alt, reads, fromRight, true);
      if (stands(r)) return { ...r, as: alt };
    }
    return first;
  });
  const els = labels.map((l) => l?.el ?? "C");
  // (what its label says, and a charge drawn by it in a ring)
  const charges = labels.map((l, i) => (l?.charge ?? 0) + (l && "signed" in l ? 0 : (read.atoms[i].marked ?? 0)));
  // (a radical's dots: one, its unpaired electron; two, a pair - a singlet, as a triplet is drawn the same)
  const radicals = read.atoms.map((a): Radical | undefined => (a.dots === 1 ? "doublet" : a.dots === 2 ? "singlet" : undefined));
  // (a ring drawn with its circle: its double bonds as the ring's atoms need them)
  const orders = read.bonds.some((b) => b.aromatic)
    ? kekuleOrders(
        read.atoms.map((a, i) => {
          const l = labels[i];
          const h = a.label && !a.el ? drawnHydrogens(l && "as" in l && l.as ? l.as : a.label) : null;
          return { el: els[i], charge: charges[i], ...(h != null ? { hs: h } : {}) };
        }),
        read.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.aromatic ? AROMATIC_BOND : b.order })),
      )
    : read.bonds.map((b) => b.order);
  const valence = new Array(read.atoms.length).fill(0);
  const degree = new Array(read.atoms.length).fill(0);
  const double = new Array(read.atoms.length).fill(false);
  read.bonds.forEach((b, i) => {
    for (const end of [b.a, b.b]) {
      // (a dative bond, as the core counts one (perception/hydrogens `valenceOrder`): none of its donor's valence - an NH3 by a platinum
      //  keeps its three hydrogens - nor of a B's it is lent to, a BH3 by an amine its three; but two of an O's or an S's it is lent to,
      //  an N-oxide's, and two of a carbon's, CO's or a carbene's)
      valence[end] += b.dative ? valenceOrder({ order: orders[i], dative: true }, els[end], end === b.b ? els[b.a] : undefined) : orders[i];
      degree[end]++;
      if (orders[i] > 1) double[end] = true;
    }
  });
  // (more bonds than an atom takes - its charge counted, a group's atom past the group's own bonds - said, whatever it is drawn as, by
  // the core's one rule (perception/overBonded), its bonds to metals left out as it leaves them: a pyridine's N bound to a nickel has
  // its three; and a radical's dots by an atom its bonds leave no unpaired electron, none - a speck, or a letter's round shape - said)
  const countedBonds = read.bonds.map((b, k): CountedBond => ({ a: b.a, b: b.b, order: orders[k], ...(b.dative ? { dative: true } : {}) }));
  const over = overBonded(read.atoms.map((_, i) => countedAs(els[i], charges[i])), countedBonds);
  const overDotted = radicals.some(Boolean) ? overBonded(read.atoms.map((_, i) => countedAs(els[i], charges[i], radicals[i])), countedBonds) : over;
  const tooMany = read.atoms.map((_, i): string | null => {
    if (BONDLESS.has(els[i]) && degree[i]) return `More bonds meet here than ${calledAs(els[i])} has.`;
    const o = over.get(i);
    if (o) {
      if (o.most == null || o.most < 0) return `${CHARGE_TOO_MUCH} ${chargeText(charges[i])} is more than ${calledAs(els[i])} carries.`;
      const c = countedAs(els[i], 0);
      const uncharged = !charges[i] || o.valence > (mostBonds(c.el, c.charge ?? 0) ?? o.most);
      return uncharged ? `More bonds meet here than ${calledAs(els[i])} has.` : `Its charge, ${chargeText(charges[i])}, and its bonds are more than ${calledAs(els[i])} takes.`;
    }
    if (!radicals[i] || !overDotted.has(i)) return null;
    radicals[i] = undefined;
    return `${read.atoms[i].dots === 1 ? "A dot" : "Two dots"} by it, but its bonds leave it no unpaired electron: no radical is read.`;
  });
  // (each atom's H by the core's one count - lib/chem/perception/hydrogens `hydrogenCounts`, over the orders read, a P's or an S's
  //  valence chosen by its bonds to non-metals; a label's own H are what it is checked against, never given to it)
  const counted = hydrogenCounts(
    read.atoms.map((_, i) => ({ el: els[i], ...(charges[i] ? { charge: charges[i] } : {}), ...(radicals[i] ? { radical: radicals[i] } : {}) })),
    read.bonds.map((b, k) => ({ a: b.a, b: b.b, order: orders[k], ...(b.dative ? { dative: true } : {}) })),
  );
  const atoms = read.atoms.map((a, i): StructureAtom => {
    const unsure = [...(a.unsure ?? [])];
    const label = labels[i];
    if (a.label && !a.el && label) {
      const as = "as" in label && label.as ? label.as : a.label;
      if (!label.read) unsure.push(`"${a.label}" was not read as an element or a group.`, ...("or" in label ? [`Its letters are drawn as shapes: read as "${a.label}", as near to "${label.or}".`] : []));
      else if (as !== a.label) unsure.splice(0, unsure.length, `Its letters are drawn as shapes: read as "${as}".`);
      else if ("or" in label) unsure.push(`Its letters are drawn as shapes: read as "${as}", as near to "${label.or}".`);
      const drawn = drawnHydrogens(as, !!label.deuterium);
      if (label.read && drawn != null && els[i] !== "H") {
        const left = counted[i];
        // (where a P's or an S's higher valence decides it - a P of four bonds, an S of three - it may as well be a phosphonium's or a
        //  sulfonium's charge set apart and not read: said both ways, never added; the chemistry check's ruling)
        const higher = left > implicitHydrogens(els[i], valence[i], charges[i], radicals[i]);
        const words = left === 0 ? "no hydrogen" : left === 1 ? "one hydrogen" : `${left} hydrogens`;
        if (left !== drawn) unsure.push(`Drawn as ${as}, but its bonds leave it ${words}${higher ? ", or a charge not read" : ""}.`);
      }
    }
    // (a Y with one bond and no charge is a variable, as X and Z are - Meno's rule, as the writer has it (docs/CTFILE.md): a label cannot tell it from
    // yttrium's symbol, so the atom says it was taken so. An Ar with a bond is an aryl group's by the same rule, its reading not in doubt)
    if (!a.el && a.label === "Y" && degree[i] === 1 && !charges[i]) unsure.push("Taken as a variable, as X and Z are, not as yttrium: a Y with one bond stands for a group.");
    // (NC with its bond at the N - right of the bond, or upright - shows an isocyanide, R-N#C, by GR-2.1.6; it is read as a nitrile,
    //  as NC is typed (the maintainer, 2026-10-11), so the reading is kept and the doubt said)
    const text = label && "as" in label && label.as ? label.as : a.label;
    // (a text turned round that splits into the units of two compounds, CltBuP: read as one of them, the other said - and what one not read,
    //  MeO2SiPrN, is by another split: not what the same units say turned round, MeOCO's OCOMe, which is no other split and another compound)
    const others = !a.el && text && label && (!label.read || fromRightAt[i] || label.el !== text) ? otherReadings(text, label.read ? label.el : reversedLabel(text)) : [];
    if (others.length) unsure.push(`${label!.read ? `Read as ${label!.el}, but ` : ""}${text} written here may be ${others.join(" or ")}: its letters can be split either way.`);
    if (!a.el && label?.read && text === "NC" && !fromRightAt[i]) unsure.push("Read as a nitrile (CN), but NC written here may be an isocyanide, bonded at its N.");
    // (a whole molecule's name with a bond to it, to no metal - an Me and its number 2, read as Me2 - names no group: DMF on a palladium is its ligand)
    const bondedTo = read.bonds.flatMap((b) => (b.dative ? [] : b.a === i ? [b.b] : b.b === i ? [b.a] : []));
    if (!a.el && label?.read && !NAMES.has(els[i]) && abbreviationOf(els[i])?.kind === "reagent" && bondedTo.some((j) => notMetal.has(els[j]) && !takesLentPair(els[j])))
      unsure.push(`"${text}" ${WHOLE_MOLECULE}`);
    const over = tooMany[i];
    if (over) unsure.push(over);
    const written = label && "isotope" in label ? label.isotope : undefined;
    // (a mass number no isotope of it has is none: a small number set high before a label, the atom's own as like as not)
    const isotope = written && isotopeMass(els[i], written) == null ? undefined : written;
    if (written && !a.el) {
      const name = NAMES.get(els[i]) ?? els[i];
      if (!isotope) unsure.push(`${name[0].toUpperCase()}${name.slice(1)} has no isotope of mass ${written}: the number by it is left out.`);
      else if (LABELLED[els[i]] && !LABELLED[els[i]].includes(isotope)) unsure.push(`Read as ${name}-${isotope}, a mass few compounds are labelled with: the number may be the atom's own.`);
    }
    if (radicals[i] === "singlet") unsure.push("Two dots: read as a pair of electrons (a singlet); a triplet is drawn the same.");
    return {
      x: (a.x - cx) * k,
      y: -(a.y - cy) * k,
      el: els[i],
      ...(charges[i] ? { charge: charges[i] } : {}),
      ...(isotope ? { isotope } : {}),
      ...(radicals[i] ? { radical: radicals[i] } : {}),
      ...(unsure.length ? { unsure } : {}),
      ...(of[i] !== i ? { of: of[i] } : {}),
      ...(multiple[i] ? { multiple: multiple[i] } : {}),
    };
  });
  // (a hashed bond whose narrow end is not drawn - its hashes even - is a hashed line, read by the reader's one rule for lines
  //  (perception/stereo/from2d `linesRead`): "below" at a stereocentre where the line runs to an end group or to no place for a stereocentre, else nothing, the centre
  //  open and said. A wedge of which only the nearer end is known is narrow at the end that is a place for a configuration with nothing
  //  read: the core's one answer (lib/chem/identity `placesOpen`, perception/stereo/open), asked of the structure as identity reads it,
  //  a D drawn an atom of its own - worked out only where such a wedge is drawn)
  let bare: Places | null = null;
  const centre = (i: number) =>
    (bare ??= placesOpen(identityRead(atoms, drawingOf(drawingModelOf({ atoms, bonds: read.bonds.map((b, k) => ({ a: b.a, b: b.b, order: orders[k] })) }))))).centre(i) !== null;
  const bonds = read.bonds.map((b, i): StructureBond => {
    const out: StructureBond = {
      a: b.a,
      b: b.b,
      order: orders[i],
      ...(b.stereo ? { stereo: b.stereo } : {}),
      ...(b.bold ? { bold: true } : {}),
      ...(b.unsure ? { unsure: [...b.unsure] } : {}),
      ...(b.dative ? { dative: true } : {}),
    };
    if (b.either) {
      delete out.stereo;
      out.hashed = true;
    }
    // a wedge or hash of which only the nearer end is known: narrow at the
    // end that can be a stereocentre - a wedge up from it, or a hash down
    // from the other - as it is given where both can or neither
    if (b.facing && (b.stereo === "up" || b.stereo === "down") && centre(b.b) && !centre(b.a)) {
      [out.a, out.b] = [b.b, b.a];
      out.stereo = b.stereo === "up" ? "down" : "up";
    }
    return out;
  });
  // (the wedge-shaped bonds beside the bold front of a ring in perspective: how near it is, and no configuration)
  const sides = nearEdgeSides(bonds);
  // (a structure with such a ring, drawn askew, is stood level, where the page reads the ring's groups as up or down of it)
  if (sides.size) turnedLevel(atoms, bonds).forEach((p, i) => Object.assign(atoms[i], p));
  for (const i of sides) {
    delete bonds[i].stereo;
    bonds[i].side = true;
  }
  // a stereocentre whose configuration the figure does not show is unsure: none is read, none guessed. The drawing is read as the page
  // reads the same structure (lib/layout/drawingOf, lib/layout/drawn `readStereo`: its wedges, its hashed and bold lines, a ring's depth
  // recognised, a cage's fit), and the core's one answer asked of it with what that reads (lib/chem/identity `placesOpen`): each centre
  // left open - none read, and one would say something, every other place left open held as it stands - with no wavy bond, which says
  // "either", is said; why, where its lines say why (lib/layout/drawn `linesOpen`), and where it has a wedge or a hash, that it says nothing
  const shown = new Set(bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => b.a));
  const wavy = new Set(bonds.filter((b) => b.stereo === "wavy").flatMap((b) => [b.a, b.b]));
  const around: number[][] = atoms.map(() => []);
  bonds.forEach((b) => {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  });
  // (four plain bonds lying as a plus on the page's axes, each within the reader's IN_LINE of level or upright: a Fischer projection's
  // cross, which states no configuration until the chemist says it is one)
  const crossed = (i: number) => {
    const plainHere = bonds.filter((b) => (b.a === i || b.b === i) && b.order === 1 && !b.stereo && !b.bold);
    if (around[i].length !== 4 || plainHere.length !== 4) return false;
    // (in no ring: a ring atom is never read as a Fischer projection's cross - another way round from each neighbour back to it)
    const ringed = around[i].some((n) => {
      const seen = new Set([i, n]);
      const todo = [n];
      while (todo.length) {
        const m = todo.pop()!;
        for (const o of around[m]) {
          if (o === i && m !== n) return true;
          if (o !== i && !seen.has(o)) {
            seen.add(o);
            todo.push(o);
          }
        }
      }
      return false;
    });
    if (ringed) return false;
    const ways = around[i].map((n) => Math.atan2(atoms[n].y - atoms[i].y, atoms[n].x - atoms[i].x));
    const near = (t: number, to: number) => Math.abs(Math.atan2(Math.sin(t - to), Math.cos(t - to))) <= IN_LINE;
    return [0, Math.PI / 2, Math.PI, -Math.PI / 2].every((to) => ways.filter((t) => near(t, to)).length === 1);
  };
  cageDepth(read, atoms, bonds, (i) => centre(i));
  const drawing = drawingOf(drawingModelOf({ atoms, bonds }));
  const stated = readStereo(drawing.atoms, drawing.bonds);
  const places = placesOpen(identityRead(atoms, drawing, stated));
  // (one read by how its cage lies, no mark at it: so said, for a cage may be drawn so with no configuration meant - a camphor)
  atoms.forEach((a, i) => a.centre && stated.tetra.has(i) && (a.unsure ??= []).push(CAGE_READ));
  const open = atoms.flatMap((_, i) => (wavy.has(i) || places.centre(i) !== "open" ? [] : [i]));
  if (open.length) {
    const why = linesOpen(drawing.atoms, drawing.bonds);
    for (const i of open) {
      const words = why.get(i);
      (atoms[i].unsure ??= []).push(shown.has(i) ? WEDGE_OPEN : crossed(i) ? FISCHER_CROSS : words ? lineOpenSaid(words) : NOT_DRAWN);
    }
  }
  // (a corner of a cage with no wedge, where others have theirs, and not read by how the cage lies: said, though the others leave it one way only)
  for (const i of bareInCage(read)) if (!stated.tetra.has(i) && !atoms[i].unsure?.includes(NOT_DRAWN)) (atoms[i].unsure ??= []).push(CAGE_SAID);
  // a bond's open end - an atom of one bond, with no label - drawn short, as a bond to a label is: a letter there not read (an
  // I, set alone), or a wavy line across it, the point a group is attached at - never a methyl, sure; nor one drawn far longer than the others
  read.atoms.forEach((a, i) => {
    if (a.label || a.el || degree[i] !== 1) return;
    const b = read.bonds.find((x) => x.a === i || x.b === i)!;
    const other = read.atoms[b.a === i ? b.b : b.a];
    const long = read.bond ? Math.hypot(a.x - other.x, a.y - other.y) / read.bond : 1;
    // (from a label: as far as its line is drawn, from the label's edge)
    const drawn = read.bond && other.box ? Math.hypot(Math.max(other.box[0] - a.x, 0, a.x - other.box[2]), Math.max(other.box[1] - a.y, 0, a.y - other.box[3])) / read.bond : Infinity;
    // (one read from shapes: a dash or a sign by the label may have been read as a bond)
    const line = other.shaped ? drawn : Infinity;
    if (long < (b.stereo === "down" && b.b === i ? SHORT_HASH : SHORT_END) || line < (long > STUB.from && long < STUB.to ? STUB.atBond : STUB.line)) (atoms[i].unsure ??= []).push("Its bond is drawn short, as one to a label is, but no label is read at its end.");
    // (far off a wide label's atom, its line from the label's edge no longer than a bond: it is not long)
    if (long > LONG_END && drawn > STUB.to) (atoms[i].unsure ??= []).push(LONG_OPEN);
  });
  // (the bold front of a ring in perspective, between the broad ends of the two bonds beside it, is no bar, however thick or long it is drawn)
  const broad = new Set([...sides].map((i) => bonds[i].b));
  read.bonds.forEach((b, k) => {
    const [p, q] = [read.atoms[b.a], read.atoms[b.b]];
    if (bonds[k].bold && broad.has(b.a) && broad.has(b.b)) return;
    if ([b.a, b.b].some((i) => atoms[i].unsure?.includes(LONG_OPEN))) return;
    const bare = [b.a, b.b].some((i) => degree[i] === 1 && !read.atoms[i].label && !read.atoms[i].el);
    const long = read.bond && Math.hypot(p.x - q.x, p.y - q.y) > LONG_BOLD * read.bond;
    if (b.thicker === "far" || (b.thicker === "coloured" && bare) || (b.thicker && long)) (bonds[k].unsure ??= []).push(BOLD_BAR);
  });
  return { atoms, bonds };
}

/**
 * The figure with each repeat unit marked to be read so many times
 * (`ReadAtom.repeat`, `ReadBond.repeat`: lib/figure/read `repeatsRead`)
 * read so. Its copies follow it head to tail: each is joined to the one
 * before it by the bond the second bracket crossed, and the last to what
 * that bond joined. Each is set on from the one before by the unit's
 * length and a bond, alternately the second bracket's bond and the
 * first's, so that they turn back and forth as a chain does. What lies
 * past the unit is moved on with them, unless it reaches round to the unit
 * again (a ring), which stays where it is. An odd number of atoms put in
 * leaves one bend straight where the copies meet what lies past them:
 * turning that the other way would draw its mirror image, its wedges' too. Each atom's index in the figure
 * as given (`of`), and each unit's atoms, copies and all, with its count,
 * the first unit's the paradigm (`multiple`).
 */
function repeatsExpanded(given: FigureRead): { read: FigureRead; of: number[]; multiple: (StructureAtom["multiple"] | undefined)[] } {
  const atoms = given.atoms.map((a) => ({ ...a }));
  const bonds = given.bonds.map((b) => ({ ...b }));
  const of = atoms.map((_, i) => i);
  const multiple: (StructureAtom["multiple"] | undefined)[] = atoms.map(() => undefined);
  for (const group of [...new Set(given.atoms.flatMap((a) => (a.repeat ? [a.repeat.group] : [])))]) {
    const unit = atoms.flatMap((a, i) => (a.repeat?.group === group ? [i] : []));
    const crossing = bonds.flatMap((b, k) => (b.repeat?.group === group ? [k] : []));
    // (both its bonds out of the brackets, as a part of the figure keeps them with its unit)
    if (crossing.length !== 2) continue;
    const n = atoms[unit[0]].repeat!.n;
    const inUnit = new Set(unit);
    const ends = (k: number) => (inUnit.has(bonds[k].a) ? { inner: bonds[k].a, outer: bonds[k].b } : { inner: bonds[k].b, outer: bonds[k].a });
    const [{ inner: h, outer: before }, { inner: t, outer: past }] = crossing.map(ends);
    const step = (p: number, q: number) => ({ x: atoms[q].x - atoms[p].x, y: atoms[q].y - atoms[p].y });
    const [along, out, into] = [step(h, t), step(t, past), step(before, h)];
    // (what lies past the unit: reached from its far side without going through it)
    const beyond = new Set([past]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const b of bonds)
        for (const [x, y] of [
          [b.a, b.b],
          [b.b, b.a],
        ])
          if (beyond.has(x) && !beyond.has(y) && !inUnit.has(y)) {
            beyond.add(y);
            grew = true;
          }
    }
    const within = bonds.filter((b) => inUnit.has(b.a) && inUnit.has(b.b));
    const { repeat: _r, ...link } = bonds[crossing[1]];
    let at = { x: 0, y: 0 };
    let last = t;
    for (let k = 1; k < n; k++) {
      const turn = k % 2 ? out : into;
      at = { x: at.x + along.x + turn.x, y: at.y + along.y + turn.y };
      const copy = new Map<number, number>();
      for (const i of unit) {
        copy.set(i, atoms.length);
        const { repeat: _a, ...atom } = atoms[i];
        atoms.push({ ...atom, x: atoms[i].x + at.x, y: atoms[i].y + at.y });
        of.push(of[i]);
        multiple.push({ group, n });
      }
      for (const b of within) bonds.push({ ...b, a: copy.get(b.a)!, b: copy.get(b.b)! });
      bonds.push({ ...link, a: last, b: copy.get(h)! });
      last = copy.get(t)!;
    }
    bonds[crossing[1]] = { ...link, a: last, b: past };
    if (!beyond.has(before)) for (const i of beyond) atoms[i] = { ...atoms[i], x: atoms[i].x + at.x, y: atoms[i].y + at.y };
    for (const i of unit) multiple[i] = { group, n, paradigm: true };
  }
  return { read: { ...given, atoms, bonds }, of, multiple };
}

/**
 * Gives the atoms of each cage of a figure drawn in perspective their depth, where the drawing says which of its bonds are in front by a bond
 * drawn broken where another crosses it (`drawnBehind`), and the page's own reading of such a drawing takes it for one of the ways Meno draws
 * the cage (lib/chem/perception/projection/depth), or models of the cage that look like the drawing say it
 * (lib/chem/perception/projection/cageModels): kept with the atoms, as a cage Meno draws has it, for the gap is the page's to draw, no part
 * of the structure. `centre`: whether an atom is a place for a configuration.
 */
function cageDepth(read: FigureRead, atoms: StructureAtom[], bonds: readonly StructureBond[], centre: (i: number) => boolean): void {
  const behind = drawnBehind(read);
  if (!behind.size) return;
  const { atoms: drawn, bonds: lines } = drawingOf(drawingModelOf({ atoms, bonds }));
  const marked = lines.map((b, k): DrawnBond => (behind.has(k) ? { ...b, behind: behind.get(k)!.map((f) => [lines[f].a, lines[f].b]) } : b));
  const deep = withRecognisedDepth(drawn, marked, cageViews);
  // (from each broken bond on, through the atoms given a depth: a ring read in perspective by the page itself is left to the page)
  const seen = new Set<number>();
  const todo = [...behind.keys()].flatMap((k) => [lines[k].a, lines[k].b]);
  while (todo.length) {
    const i = todo.pop()!;
    if (seen.has(i) || deep[i].z == null) continue;
    seen.add(i);
    atoms[i].z = deep[i].z;
    // (no bridgehead N of a cage: the other end of its bridges says its way round, and it is written with none - quinine's)
    if (deep[i].centre && centre(i) && !(atoms[i].el === "N" && !atoms[i].charge)) atoms[i].centre = true;
    for (const b of lines) if (b.a === i || b.b === i) todo.push(b.a === i ? b.b : b.a);
  }
  // (a cage drawn otherwise than Meno draws one from its rings alone: read by what models of it look like the drawing)
  const marks = readStereo(drawn, lines).tetra;
  const had = atoms.map(({ z, centre: c }) => ({ z, c }));
  const now = drawn.map((a, i) => (atoms[i].z == null ? a : { ...a, z: atoms[i].z }));
  const cages = modelledCages(now, marked, marks, (i) => centre(i) && !marks.has(i), (i) => !!atoms[i].unsure?.includes(INK_UNREAD));
  if (!cages.length) return;
  for (const { z, centres } of cages) {
    z.forEach((d, i) => (atoms[i].z = d));
    centres.forEach((_, i) => (atoms[i].centre = true));
  }
  // (kept only as far as the page reads the same of it: a centre it reads otherwise than the models is not said to be one, and where a
  //  centre with a mark would change, nothing of the cage is)
  const again = drawingOf(drawingModelOf({ atoms, bonds }));
  const readAgain = readStereo(again.atoms, again.bonds).tetra;
  const same = (t: Tetrahedral, i: number) => readAgain.has(i) && sameConfiguration(t, readAgain.get(i)!);
  for (const { z, centres } of cages) {
    centres.forEach((t, i) => {
      if (!same(t, i)) delete atoms[i].centre;
    });
    if ([...z.keys()].every((i) => !marks.has(i) || same(marks.get(i)!, i))) continue;
    for (const i of z.keys()) {
      delete atoms[i].z;
      delete atoms[i].centre;
      if (had[i].z != null) atoms[i].z = had[i].z;
      if (had[i].c) atoms[i].centre = had[i].c;
    }
  }
}

/**
 * A structure read from a figure as identity reads it (lib/chem/identity `IdentityInput`), atoms in its order: each atom's element,
 * charge, mass number and unpaired electrons, its hydrogens not drawn as the drawing of it counts them (lib/layout/drawingOf
 * `drawingOf`), an H drawn an atom - identity folds a plain one in, and keeps a D an atom - and the configurations `read` gives
 * (lib/layout/drawn `readStereo`), none where it is not given.
 */
function identityRead(atoms: readonly StructureAtom[], drawing: { atoms: readonly DrawnAtom[]; bonds: readonly DrawnBond[] }, read?: DrawnStereo): IdentityInput {
  return {
    atoms: atoms.map((a, i) => {
      const t = read?.tetra.get(i);
      return {
        el: a.el,
        ...(a.charge ? { charge: a.charge } : {}),
        ...(a.isotope ? { isotope: a.isotope } : {}),
        ...(a.radical ? { radical: a.radical } : {}),
        hs: drawing.atoms[i].hs,
        ...(t ? { tetra: t } : {}),
      };
    }),
    bonds: drawing.bonds.map((b, k) => {
      const ct = read?.cisTrans.get(k);
      return { a: b.a, b: b.b, order: b.order, ...(ct ? { stereo: { refs: ct.refs, cis: ct.cis } } : {}) };
    }),
    ...(read?.axes.length ? { axes: read.axes.map((x) => ({ atoms: x.atoms, refs: x.refs, sense: x.sense })) } : {}),
    ...(read?.cumulated.length ? { cumulated: read.cumulated.map((x) => ({ atoms: x.atoms, refs: x.refs, cis: x.cis })) } : {}),
  };
}
