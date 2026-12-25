/**
 * PDB files read and written as the wwPDB's "Atomic Coordinate Entry Format
 * Version 3.3" describes them (wwpdb.org, format33/): every line a record,
 * its name in columns 1 to 6, its fields in fixed columns.
 *
 * Reading keeps all that the records it reads say - an atom's name,
 * residue, chain and the rest, not only its element and where it is - so
 * that more can be made of a file later than Meno makes of it now. Each
 * record it reads has a handler of its own (`RECORDS`); a record it does
 * not read yet is counted, by name, and a handler is all it takes to read
 * it; an atom's record that does not read, by its line, and what of it does
 * not. What the rest of Meno makes of an entry - molecules in 3D - is its
 * own business (lib/io/structures).
 *
 * Writing is ./pdbWriter's.
 *
 * Columns are numbered from 1 here, as the format numbers them.
 */
import { ELEMENTS } from "./elements";
import { column21, nameAndChain, type Column21, type InColumns, type Whose } from "./pdbColumn21";
import { hexadecimal, numberAlone, numbersInOrder, type NumbersInOrder } from "./pdbNumbers";

/** An atom, as an ATOM or HETATM record gives it (Coordinate Section). */
export type PdbAtom = {
  /** ATOM for a standard residue's atom, HETATM for any other. */
  record: "ATOM" | "HETATM";
  /** Its serial number (7-11), by which CONECT records name it; past 99,999 as ./pdbNumbers reads it. */
  serial: number;
  /** Its name (13-16), as written, blanks trimmed. */
  name: string;
  /** Its alternate location indicator (17); blank for an atom in one place. */
  altLoc: string;
  /** Its residue's name (18-20) and chain (22), either of them with the letter in column 21 where that is its (./pdbColumn21); its residue's sequence number (23-26: `residueNumber`) and insertion code (27). */
  resName: string;
  chainID: string;
  resSeq: number;
  iCode: string;
  /** Where it is, in ångströms (31-54). */
  x: number;
  y: number;
  z: number;
  /** Its occupancy (55-60) and temperature factor (61-66), where given. */
  occupancy?: number;
  tempFactor?: number;
  /** Its element's symbol (77-78) - or, where those columns are blank, as its name's alignment says it (see `elementOf`). */
  element: string;
  /** Its mass number, where its symbol is one of hydrogen's isotopes' own: 2 for D, 3 for T. */
  isotope?: number;
  /** Its charge (79-80): 2+, 1-... */
  charge?: number;
};

/**
 * An ATOM or HETATM record that does not read: its line, numbered from 1,
 * and what of it does not - where it is (31-54), its element (77-78), or,
 * where those columns are blank, its element as its name gives it (13-16) -
 * and its residue's name.
 */
export type PdbUnreadableAtom = { line: number; what: "coordinates" | "element" | "name"; resName: string };

/** A model: the coordinates between a MODEL record and its ENDMDL - or, in an entry of one, all of them. */
export type PdbModel = {
  /** Its serial number (MODEL, 11-14); 1 where there is no MODEL record. */
  serial: number;
  atoms: PdbAtom[];
  /** Where its chains end, by TER records: how many of its atoms come before each. */
  chainEnds: number[];
  /** Its ATOM and HETATM records that do not read (`PdbEntry.unreadableAtoms`), in order. */
  unreadableAtoms: PdbUnreadableAtom[];
};

/** A residue, as a secondary structure record names one: its name, its chain, its sequence number and insertion code. */
export type PdbResidue = { resName: string; chainID: string; seqNum: number; iCode: string };
/** An atom, as a LINK record names one: its residue, its name, and its alternate location, blank for an atom in one place. */
export type PdbLinkEnd = PdbResidue & { atom: string; altLoc: string };

/**
 * A bond between two residues beside a chain's own, as a LINK or an SSBOND
 * record gives it (Connectivity Annotation Section): its two ends; the
 * symmetry operator each is under (60-65 and 67-72), "" where blank - unlike,
 * the bond is to a symmetry copy; and its length (74-78), where given.
 */
type Joined<End> = { ends: [End, End]; symmetry: [string, string]; length?: number };
export type PdbLink = Joined<PdbLinkEnd>;
/** A disulfide, as an SSBOND record gives it: between the SG atoms of two residues. */
export type PdbDisulfide = Joined<PdbResidue>;
/** Whether both ends of a link are in one copy of the entry's atoms: under one symmetry operator. */
export const inOneCopy = (l: Pick<PdbLink, "symmetry">) => l.symmetry[0] === l.symmetry[1];

/**
 * The crystal's cell, as the CRYST1 record gives it (Crystallographic and
 * Coordinate Transformation Section): its edges in ångströms, its angles in
 * degrees, its space group, and how many chains it holds (Z), where given.
 * An entry of no crystal gives a cell of 1 by 1 by 1.
 */
export type PdbCell = { edges: [number, number, number]; angles: [number, number, number]; group: string; z?: number };
// (HELIX and SHEET as the format's Secondary Structure Section lays them out:
// what lib/chem/biopolymer makes a molecule's chains' ribbons from)

/**
 * A helix, as a HELIX record gives it (Secondary Structure Section): its
 * serial number and identifier, its first (N-terminal) and last residue,
 * its class - 1 right-handed alpha (the default), 5 right-handed 3-10, 3
 * right-handed pi, and the others the format lists - its comment, and its
 * length in residues.
 */
export type PdbHelix = {
  serNum: number;
  helixID: string;
  init: PdbResidue;
  end: PdbResidue;
  helixClass: number;
  comment?: string;
  length?: number;
};

/**
 * A strand of a sheet, as a SHEET record gives it (Secondary Structure
 * Section): its number in its sheet, the sheet's identifier and its number
 * of strands, its first (N-terminal) and last residue, and its sense to the
 * strand before it - 0 the first, 1 parallel, -1 antiparallel - with the
 * hydrogen bond registering it to that strand, where given.
 */
export type PdbStrand = {
  strand: number;
  sheetID: string;
  numStrands: number;
  init: PdbResidue;
  end: PdbResidue;
  sense: number;
  registration?: { cur: PdbResidue & { atom: string }; prev: PdbResidue & { atom: string } };
};

/** What a PDB file says, as far as Meno reads it. */
export type PdbEntry = {
  /** HEADER: the entry's ID code (63-66) and classification (11-50), where given. */
  idCode?: string;
  classification?: string;
  /** TITLE, its continued lines put together. */
  title?: string;
  models: PdbModel[];
  /** CONECT: the bonds it gives, each once, between atoms by serial number, the lower first. */
  conect: [number, number][];
  /** LINK: the bonds between residues it lists, beside a chain's own, those to a symmetry copy too. */
  links: PdbLink[];
  /** SSBOND: its disulfides, those to a symmetry copy too. */
  disulfides: PdbDisulfide[];
  /** CRYST1: its crystal's cell. */
  cell?: PdbCell;
  /** HELIX and SHEET: its helices, and its sheets' strands, as listed. */
  helices: PdbHelix[];
  strands: PdbStrand[];
  /** SEQADV: the residues it says are an expression tag's, put on the molecule to be made and purified by. */
  tags: PdbResidue[];
  /** REMARK 465: the residues its chains have that were not located, and so have no atoms here, as listed. */
  missing: PdbResidue[];
  /** SEQRES: each chain's residues in order, by name, those with no atoms here among them. */
  sequences: Record<string, string[]>;
  /** The records not read, by name, and how many lines of each. */
  unread: Record<string, number>;
  /** Lines that are no record the format names, or a record's that does not read. */
  unreadable: number;
  /** The ATOM and HETATM records among them, in order - each its model's too: atoms the entry has, which are not among its models' atoms. */
  unreadableAtoms: PdbUnreadableAtom[];
};

/**
 * Every record name the format has (Introduction, *Order of Records*), each
 * as columns 1 to 6 hold it, blanks trimmed: what a line of a PDB file
 * begins with.
 */
export const RECORD_NAMES: ReadonlySet<string> = new Set([
  "HEADER", "OBSLTE", "TITLE", "SPLIT", "CAVEAT", "COMPND", "SOURCE", "KEYWDS", "EXPDTA", "NUMMDL", "MDLTYP",
  "AUTHOR", "REVDAT", "SPRSDE", "JRNL", "REMARK", "DBREF", "DBREF1", "DBREF2", "SEQADV", "SEQRES", "MODRES",
  "HET", "HETNAM", "HETSYN", "FORMUL", "HELIX", "SHEET", "SSBOND", "LINK", "CISPEP", "SITE", "CRYST1",
  "ORIGX1", "ORIGX2", "ORIGX3", "SCALE1", "SCALE2", "SCALE3", "MTRIX1", "MTRIX2", "MTRIX3",
  "MODEL", "ATOM", "ANISOU", "TER", "HETATM", "ENDMDL", "CONECT", "MASTER", "END",
]);

/** Columns `from` to `to` of a line, as the format numbers them; blanks where the line is shorter. */
const cols = (line: string, from: number, to: number) => line.substring(from - 1, to);
/** A field's text, its blanks trimmed. */
const text = (line: string, from: number, to: number) => cols(line, from, to).trim();
/** An Integer field: right-justified, blank-filled; undefined where blank or not a number. */
function integer(line: string, from: number, to: number): number | undefined {
  const t = text(line, from, to);
  return /^[-+]?\d+$/.test(t) ? Number.parseInt(t, 10) : undefined;
}
/** A Real(n.m) field; undefined where blank or not a number. */
function real(line: string, from: number, to: number): number | undefined {
  const t = text(line, from, to);
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return undefined;
  return Number.parseFloat(t);
}
/** The record name a line begins with: columns 1 to 6, blanks trimmed. */
export const recordName = (line: string) => cols(line, 1, 6).trimEnd();

const SYMBOLS: ReadonlySet<string> = new Set(ELEMENTS.map((e) => e.symbol));
/** An element's symbol as Meno writes it - "Fe", not "FE" - or undefined where it is none. */
export function symbol(s: string): string | undefined {
  const t = s.trim();
  if (!t) return undefined;
  const sym = t[0].toUpperCase() + t.slice(1).toLowerCase();
  return SYMBOLS.has(sym) ? sym : undefined;
}

/**
 * Hydrogen's isotopes by symbols of their own - D, deuterium, and T,
 * tritium, as the IUPAC allows them - and their mass numbers. Meno's table
 * holds elements, not isotopes: such an atom is a hydrogen, of that mass.
 */
export const HYDROGENS: ReadonlyMap<string, number> = new Map([
  ["D", 2],
  ["T", 3],
]);

/** An atom's element, and its mass number where its symbol is an isotope's own (D, T). */
export type ElementRead = { element: string; isotope?: number };
/** An element's symbol read: the element, and the mass number of an isotope with a symbol of its own; undefined where it is none. */
function elementRead(s: string): ElementRead | undefined {
  const isotope = HYDROGENS.get(s.trim().toUpperCase());
  if (isotope) return { element: "H", isotope };
  const element = symbol(s);
  return element ? { element } : undefined;
}

/**
 * An atom's element: its element symbol (77-78) - "always present", the
 * format says - or, where those columns are blank, as its name is aligned
 * (ATOM, *Details*): a one-letter element's name starts at column 14, a
 * two-letter one's at column 13. D and T are hydrogen, of mass 2 and 3,
 * either way. Undefined where neither says one.
 */
export function elementOf(line: string): ElementRead | undefined {
  const given = text(line, 77, 78);
  if (given) return elementRead(given);
  const c13 = cols(line, 13, 13);
  return /[A-Za-z]/.test(c13) ? elementRead(cols(line, 13, 14)) : elementRead(cols(line, 14, 14));
}

/** A charge as the format writes it (79-80): a digit and a sign, "2+", "1-"; undefined where blank. */
function chargeOf(line: string): number | undefined {
  const m = /^(\d)([+-])$/.exec(text(line, 79, 80));
  if (!m) return undefined;
  const n = Number.parseInt(m[1], 10);
  return n === 0 ? undefined : m[2] === "-" ? -n : n;
}

/** An entry as it is read, line by line: `at`, the line being read, numbered from 1. */
type Reading = PdbEntry & {
  model: PdbModel | null;
  titleParts: string[];
  bonds: Set<string>;
  at: number;
  /** The numbers of the model's atoms and of its residues as they come, and the last residue that had one, or was counted. */
  serials: NumbersInOrder;
  residues: NumbersInOrder;
  last?: { seq: number; chainID: string; resName: string; counted?: { as: string; names: Set<string> } };
  /** Whether any atom of the file is numbered in base 16; and then those numbers, once a CONECT record asks. */
  inHex: boolean;
  numbered?: Set<number>;
  /** Where the file has letters in column 21, whose they are (`lettersIn`). */
  letters: Letters | null;
};

/** What a record's handler does with a line: "end" where the entry ends. */
type Handler = (line: string, r: Reading) => void | "end";

/** A model's numbers are its own: the next one's are read from the first. */
function newNumbers(r: Reading) {
  r.inHex ||= r.serials.inHex();
  r.serials = numbersInOrder(5);
  r.residues = numbersInOrder(4);
  r.last = undefined;
}

/** What a file says of the letters in its atoms' column 21 (./pdbColumn21), an atom's by its line, numbered from 1. */
type Letters = Omit<Column21, "whose"> & { at: Map<number, Whose> };

/** An atom's line's columns that say its residue (18-27). */
const residueColumns = (line: string) => cols(line, 18, 27).padEnd(10);

/** Whose the letters in a file's atoms' column 21 are, from all of its atoms; null where it has none. */
function lettersIn(lines: readonly string[]): Letters | null {
  if (!lines.some((line) => /^(ATOM {2}|HETATM).{14}[A-Za-z\d]/.test(line))) return null;
  const residues: InColumns[] = [];
  const residueAt = new Map<number, number>();
  let begins = true;
  // (records that have both letters of a chain name none by one)
  let both = false;
  for (let k = 0; k < lines.length; k++) {
    const name = recordName(lines[k]);
    if (name === "END") break;
    if (name === "SEQRES") both ||= /[A-Za-z\d]/.test(cols(lines[k], 11, 11));
    if (name === "TER" || name === "MODEL") begins = true;
    if (name !== "ATOM" && name !== "HETATM") continue;
    const columns = residueColumns(lines[k]);
    if (begins || columns !== residues[residues.length - 1].columns) residues.push({ columns, begins });
    begins = false;
    residueAt.set(k + 1, residues.length - 1);
  }
  const { whose, elsewhere, inFull } = column21(residues);
  return { at: new Map([...residueAt].map(([line, k]) => [line, whose[k]])), elsewhere, inFull: both ? (chain) => chain : inFull };
}

/** The name and the chain of a residue that a record other than its atoms' has in ten columns such as theirs. A file with no letter in its atoms' column 21 may have one here: a name's. */
function namedIn(columns: string, { letters }: Reading): Pick<PdbAtom, "resName" | "chainID"> {
  const { resName, chainID } = nameAndChain(columns, letters ? letters.elsewhere(columns) : "name");
  return { resName, chainID: letters ? letters.inFull(chainID) : chainID };
}

/**
 * The number of the residue an atom is in (23-26). Where a file has none
 * there - asterisks, of a program whose numbers were past the columns, or
 * nothing - it is counted on from the residue before: another residue where
 * the name or the chain is another's, or, of asterisks, where an atom has a
 * name that one before it in the residue has.
 */
function residueNumber(line: string, r: Reading, { resName, chainID, ...atom }: Pick<PdbAtom, "name" | "altLoc" | "resName" | "chainID">): number {
  const as = text(line, 23, 26);
  const name = `${atom.name}|${atom.altLoc}`;
  const read = r.residues.next(as, chainID);
  if (read !== undefined) {
    r.last = { seq: read, chainID, resName };
    return read;
  }
  const { last } = r;
  const counted = last?.counted;
  if (last && counted?.as === as && last.chainID === chainID && last.resName === resName && !(as && counted.names.has(name))) counted.names.add(name);
  else r.last = { seq: (last?.seq ?? 0) + 1, chainID, resName, counted: { as, names: new Set([name]) } };
  return r.last!.seq;
}

/**
 * The atom a CONECT record's column says, by its number. In a file whose
 * atoms go on in base 16, one of figures alone may be either of two: the one
 * that is there - "either" where both are.
 */
function serialAt(line: string, from: number, r: Reading): number | "either" | undefined {
  const t = text(line, from, from + 4);
  const plain = numberAlone(t, 5);
  if (!r.inHex && !r.serials.inHex()) return plain;
  const hex = hexadecimal(t, 5);
  if (hex === undefined || hex === plain) return plain;
  r.numbered ??= new Set(r.models.flatMap((m) => m.atoms.map((a) => a.serial)));
  if (!r.numbered.has(hex)) return plain;
  return plain !== undefined && r.numbered.has(plain) ? "either" : hex;
}

/** The model atoms go into: the one a MODEL record began, or - an entry of one model - the one there is. */
function modelOf(r: Reading): PdbModel {
  if (r.model) return r.model;
  const m: PdbModel = { serial: r.models.length + 1, atoms: [], chainEnds: [], unreadableAtoms: [] };
  r.models.push(m);
  r.model = m;
  return m;
}

/** An ATOM or HETATM record (Coordinate Section): the two are laid out alike. */
const atomRecord =
  (record: PdbAtom["record"]): Handler =>
  (line, r) => {
    const x = real(line, 31, 38);
    const y = real(line, 39, 46);
    const z = real(line, 47, 54);
    const read = elementOf(line);
    const residue = nameAndChain(residueColumns(line), r.letters ? r.letters.at.get(r.at)! : null);
    if (x === undefined || y === undefined || z === undefined || !read) {
      // (counted, and its line kept - with the entry and its model: an atom of theirs that is in none of the model's atoms)
      r.unreadable++;
      const what = x === undefined || y === undefined || z === undefined ? "coordinates" : text(line, 77, 78) ? "element" : "name";
      const unreadable: PdbUnreadableAtom = { line: r.at, what, resName: residue.resName };
      r.unreadableAtoms.push(unreadable);
      modelOf(r).unreadableAtoms.push(unreadable);
      return;
    }
    const { element, isotope } = read;
    const occupancy = real(line, 55, 60);
    const tempFactor = real(line, 61, 66);
    const charge = chargeOf(line);
    const its = { name: text(line, 13, 16), altLoc: text(line, 17, 17), ...residue };
    modelOf(r).atoms.push({
      record,
      serial: r.serials.next(text(line, 7, 11)) ?? Number.NaN,
      ...its,
      resSeq: residueNumber(line, r, its),
      iCode: text(line, 27, 27),
      x,
      y,
      z,
      ...(occupancy !== undefined ? { occupancy } : {}),
      ...(tempFactor !== undefined ? { tempFactor } : {}),
      element,
      ...(isotope !== undefined ? { isotope } : {}),
      ...(charge !== undefined ? { charge } : {}),
    });
  };

/** Each record Meno reads, and what it makes of it. */
const RECORDS: Record<string, Handler> = {
  HEADER: (line, r) => {
    const classification = text(line, 11, 50);
    const idCode = text(line, 63, 66);
    if (classification) r.classification = classification;
    if (idCode) r.idCode = idCode;
  },
  // (a String continued over lines: its parts put together, runs of blanks one - Introduction, *Field Formats*)
  TITLE: (line, r) => void r.titleParts.push(cols(line, 11, 80)),
  MODEL: (line, r) => {
    // (atoms before the first MODEL record, should there be any, are a model of their own)
    const m: PdbModel = { serial: integer(line, 11, 14) ?? r.models.length + 1, atoms: [], chainEnds: [], unreadableAtoms: [] };
    r.models.push(m);
    r.model = m;
    newNumbers(r);
  },
  ENDMDL: (_line, r) => {
    r.model = null;
  },
  ATOM: atomRecord("ATOM"),
  HETATM: atomRecord("HETATM"),
  TER: (_line, r) => {
    const m = modelOf(r);
    m.chainEnds.push(m.atoms.length);
  },
  CONECT: (line, r) => {
    const [from, ...to] = [7, 12, 17, 22, 27].map((k) => serialAt(line, k, r));
    // (an atom that may be either of two is bonded to none by it: such a line is not read, or not all of it)
    if (typeof from !== "number" || to.includes("either")) r.unreadable++;
    if (typeof from !== "number") return;
    for (const other of to) if (typeof other === "number" && other !== from) r.bonds.add(from < other ? `${from} ${other}` : `${other} ${from}`);
  },
  // (its two atoms' names at 13 and 43, their symmetry operators at 60 and 67 - Connectivity Annotation Section)
  LINK: (line, r) => {
    const [a, b] = [13, 43].map((k): PdbLinkEnd | null => {
      const its = residueAt(line, k + 5, k + 10, r);
      const atom = text(line, k, k + 3);
      return its && atom ? { ...its, atom, altLoc: text(line, k + 4, k + 4) } : null;
    });
    if (!a || !b) return void r.unreadable++;
    r.links.push({ ends: [a, b], ...joinedBy(line) });
  },
  // (its cysteines at 12 and 26; the rest as a LINK record has it)
  SSBOND: (line, r) => {
    const a = residueAt(line, 12, 18, r);
    const b = residueAt(line, 26, 32, r);
    if (!a || !b) return void r.unreadable++;
    r.disulfides.push({ ends: [a, b], ...joinedBy(line) });
  },
  CRYST1: (line, r) => {
    const [a, b, c, alpha, beta, gamma] = [[7, 15], [16, 24], [25, 33], [34, 40], [41, 47], [48, 54]].map(([from, to]) => real(line, from, to));
    if (a === undefined || b === undefined || c === undefined || alpha === undefined || beta === undefined || gamma === undefined) return void r.unreadable++;
    const z = integer(line, 67, 70);
    r.cell = { edges: [a, b, c], angles: [alpha, beta, gamma], group: text(line, 56, 66), ...(z !== undefined ? { z } : {}) };
  },
  END: () => "end",
  // how an entry's sequence differs from its database's: of what it gives for that, the tags alone
  SEQADV: (line, r) => {
    const tag = /^EXPRESSION TAG\b/i.test(text(line, 50, 70)) ? residueAt(line, 13, 19, r) : undefined;
    if (tag) r.tags.push(tag);
    else r.unread.SEQADV = (r.unread.SEQADV ?? 0) + 1;
  },
  // (its chain at 12, one of two letters from 11; thirteen residues to a line: 20-22, 24-26..., one of four letters over the blank after it - Primary Structure Section)
  SEQRES: (line, r) => {
    const names = Array.from({ length: 13 }, (_, k) => nameAndChain(cols(line, 20 + 4 * k, 23 + 4 * k), "name").resName).filter(Boolean);
    (r.sequences[namedIn(`   ${cols(line, 11, 12)}`, r).chainID] ??= []).push(...names);
  },
  // (of the remarks, 465 alone: its table's columns as its own heading has them, "M RES C SSSEQI", under words that explain it)
  REMARK: (line, r) => {
    if (integer(line, 8, 10) !== 465) return void (r.unread.REMARK = (r.unread.REMARK ?? 0) + 1);
    const { resName, chainID } = namedIn(cols(line, 16, 20) + cols(line, 23, 27), r);
    const seqNum = integer(line, 22, 26) ?? numberAlone(text(line, 23, 26), 4);
    if (resName && seqNum !== undefined && /^\s*\d*\s*$/.test(cols(line, 11, 15))) r.missing.push({ resName, chainID, seqNum, iCode: text(line, 27, 27) });
  },
  // the Secondary Structure Section: a helix's or a strand's first and last residues
  HELIX: (line, r) => {
    const init = residueAt(line, 16, 22, r);
    const end = residueAt(line, 28, 34, r);
    if (!init || !end) return void r.unreadable++;
    const comment = text(line, 41, 70);
    const length = integer(line, 72, 76);
    r.helices.push({
      serNum: integer(line, 8, 10) ?? r.helices.length + 1,
      helixID: text(line, 12, 14),
      init,
      end,
      // (blank: the default class, right-handed alpha)
      helixClass: integer(line, 39, 40) ?? 1,
      ...(comment ? { comment } : {}),
      ...(length !== undefined ? { length } : {}),
    });
  },
  SHEET: (line, r) => {
    const init = residueAt(line, 18, 23, r);
    const end = residueAt(line, 29, 34, r);
    if (!init || !end) return void r.unreadable++;
    const cur = residueAt(line, 46, 51, r);
    const prev = residueAt(line, 61, 66, r);
    const curAtom = text(line, 42, 45);
    const prevAtom = text(line, 57, 60);
    r.strands.push({
      strand: integer(line, 8, 10) ?? 1,
      sheetID: text(line, 12, 14),
      numStrands: integer(line, 15, 16) ?? 0,
      init,
      end,
      sense: integer(line, 39, 40) ?? 0,
      ...(cur && prev && curAtom && prevAtom ? { registration: { cur: { ...cur, atom: curAtom }, prev: { ...prev, atom: prevAtom } } } : {}),
    });
  },
};

/**
 * A residue named in a record: its name from column `name`, and its chain
 * after it, as an atom's line has them (`namedIn`); its sequence number from
 * `seq` to `seq + 3`, and its insertion code after that. Undefined where its
 * sequence number does not read.
 */
function residueAt(line: string, name: number, seq: number, r: Reading): PdbResidue | undefined {
  const seqNum = numberAlone(text(line, seq, seq + 3), 4);
  if (seqNum === undefined) return undefined;
  return { ...namedIn(cols(line, name, name + 4) + cols(line, seq, seq + 4), r), seqNum, iCode: text(line, seq + 4, seq + 4) };
}

/** What a LINK and an SSBOND record say alike of their bond: its ends' symmetry operators, and its length. */
function joinedBy(line: string): Pick<PdbLink, "symmetry" | "length"> {
  const length = real(line, 74, 78);
  return { symmetry: [text(line, 60, 65), text(line, 67, 72)], ...(length !== undefined ? { length } : {}) };
}

/** A PDB file's records, as far as Meno reads them; the rest counted. */
export function readPdb(content: string): PdbEntry {
  const lines = content.split("\n").map((line) => line.replace(/\r$/, ""));
  const r: Reading = { models: [], conect: [], links: [], disulfides: [], helices: [], strands: [], tags: [], missing: [], sequences: {}, unread: {}, unreadable: 0, unreadableAtoms: [], model: null, titleParts: [], bonds: new Set(), at: 0, serials: numbersInOrder(5), residues: numbersInOrder(4), inHex: false, letters: lettersIn(lines) };
  for (const line of lines) {
    r.at++;
    if (!line.trim()) continue;
    const name = recordName(line);
    const handle = RECORDS[name];
    if (handle) {
      if (handle(line, r) === "end") break;
    } else if (RECORD_NAMES.has(name)) r.unread[name] = (r.unread[name] ?? 0) + 1;
    else r.unreadable++;
  }
  const title = r.titleParts.join(" ").replace(/\s+/g, " ").trim();
  return {
    ...(r.idCode ? { idCode: r.idCode } : {}),
    ...(r.classification ? { classification: r.classification } : {}),
    ...(title ? { title } : {}),
    // (a MODEL record with no atoms after it is no model)
    models: r.models.filter((m) => m.atoms.length),
    conect: [...r.bonds].map((k) => k.split(" ").map(Number) as [number, number]).sort((p, q) => p[0] - q[0] || p[1] - q[1]),
    links: r.links,
    disulfides: r.disulfides,
    ...(r.cell ? { cell: r.cell } : {}),
    helices: r.helices,
    strands: r.strands,
    tags: r.tags,
    missing: r.missing,
    sequences: r.sequences,
    unread: r.unread,
    unreadable: r.unreadable,
    unreadableAtoms: r.unreadableAtoms,
  };
}
