/**
 * What a PDB entry's file says beyond its atoms' names and residues, kept
 * with a molecule in 3D (./biopolymer) for nothing but to be written again
 * (./pdbWriter): each atom's alternate location, occupancy and temperature
 * factor, where its chains end, and the records of the entry as a whole
 * that stay true of its atoms - its title, its crystal's cell, its chains'
 * sequences, helices, sheets, disulfides and links.
 *
 * Pure: over a file read (./pdb).
 */
import type { Biopolymer } from "./biopolymer";
import type { PdbAtom, PdbCell, PdbDisulfide, PdbEntry, PdbHelix, PdbLink, PdbLinkEnd, PdbResidue, PdbStrand } from "./pdb";

/** An entry's records, those it has: each names residues and atoms as the entry does, whether they are still there or not. */
export type EntryRecords = {
  title?: string;
  cell?: PdbCell;
  sequences?: Record<string, string[]>;
  helices?: PdbHelix[];
  strands?: PdbStrand[];
  disulfides?: PdbDisulfide[];
  links?: PdbLink[];
  /** Its file leaves an atom's occupancy or temperature factor out: what is not known of it is written as the format needs it, and said (./pdbSaid). */
  blank?: true;
  /** How many of its file's atoms are not here at all, given only in a place that is not the one shown (./onePlace): the most any model has. */
  elsewhere?: number;
};

/** What is said of each atom, where the entry says it of any: its alternate location, "" where it has one place; its occupancy; its temperature factor. */
export type AtomRecords = { altLocs?: string[]; occupancies?: number[]; tempFactors?: number[] };
/** What is said of each atom in each of a molecule's frames: in the first, and - where an ensemble's file says otherwise of them in any other of its models - in every frame after it, in order. */
export type FrameRecords = AtomRecords & { models?: AtomRecords[] };

/** What the format has of an atom no more is said of: there wholly, and no temperature factor (ATOM, *Details*). */
export const WHOLE = 1;
export const NO_FACTOR = 0;

/** What a model's atoms are said to be, as its file gives them. */
const recordsOf = (atoms: readonly PdbAtom[]): AtomRecords => ({
  ...(atoms.some((a) => a.altLoc) ? { altLocs: atoms.map((a) => a.altLoc) } : {}),
  ...(atoms.some((a) => (a.occupancy ?? WHOLE) !== WHOLE) ? { occupancies: atoms.map((a) => a.occupancy ?? WHOLE) } : {}),
  ...(atoms.some((a) => (a.tempFactor ?? NO_FACTOR) !== NO_FACTOR) ? { tempFactors: atoms.map((a) => a.tempFactor ?? NO_FACTOR) } : {}),
});

const RECORDS = ["altLocs", "occupancies", "tempFactors"] as const;
/** The first frame's records alone, of what holds more. */
const firstOf = (of: AtomRecords): AtomRecords => Object.fromEntries(RECORDS.flatMap((k) => (of[k] ? [[k, of[k]]] : [])));
const sameRecords = (a: AtomRecords, b: AtomRecords): boolean =>
  RECORDS.every((k) => {
    const [p, q]: (readonly (string | number)[] | undefined)[] = [a[k], b[k]];
    return p === q || (!!p && !!q && p.length === q.length && p.every((v, i) => v === q[i]));
  });

/** What is said of each atom in one of a molecule's frames, 0 its first. */
export const recordsIn = (of: FrameRecords, frame: number): AtomRecords => (frame > 0 && of.models?.[frame - 1]) || firstOf(of);

/** What holds records with those of `each` of its frames, the first's first, in place of its own. */
export function withEach<Of extends FrameRecords>(of: Of, each: readonly AtomRecords[]): Of {
  const { altLocs: _altLocs, occupancies: _occupancies, tempFactors: _tempFactors, models: _models, ...rest } = of;
  const [first = {}, ...later] = each;
  return { ...rest, ...first, ...(later.some((r) => !sameRecords(first, r)) ? { models: later } : {}) } as Of;
}

/**
 * A biopolymer with all its file says of it: `models`, the atoms it is made
 * of in each of its frames, as the file gives them; `chainEnds`, how many
 * of them come before each TER record; and `elsewhere`, how many are not
 * among them (`EntryRecords.elsewhere`).
 */
export function withRecords(bp: Biopolymer, models: readonly (readonly PdbAtom[])[], chainEnds: readonly number[], entry: PdbEntry, elsewhere = 0): Biopolymer {
  const [atoms] = models;
  const ends = new Set(chainEnds.flatMap((k) => (k > 0 && k <= atoms.length ? [bp.residueOf[k - 1]] : [])));
  // (a residue taken for no standard one that ATOM records give: a dynamics program's water)
  const asAtoms = new Set(atoms.flatMap((a, i) => (a.record === "ATOM" ? [bp.residueOf[i]] : [])));
  const { title, cell, sequences, helices, strands, disulfides, links } = entry;
  const records: EntryRecords = {
    ...(title ? { title } : {}),
    ...(cell ? { cell } : {}),
    ...(Object.keys(sequences).length ? { sequences } : {}),
    ...(helices.length ? { helices } : {}),
    ...(strands.length ? { strands } : {}),
    ...(disulfides.length ? { disulfides } : {}),
    ...(links.length ? { links } : {}),
    ...(models.some((its) => its.some((a) => a.occupancy === undefined || a.tempFactor === undefined)) ? { blank: true as const } : {}),
    ...(elsewhere ? { elsewhere } : {}),
  };
  return {
    ...withEach(bp, models.map(recordsOf)),
    residues: bp.residues.map((r, i) => ({ ...r, ...(asAtoms.has(i) && !r.standard ? { asAtoms: true as const } : {}), ...(ends.has(i) ? { ends: true as const } : {}) })),
    // (none of them, and kept all the same: an entry without this was saved before Meno kept what its file says - ./pdbSaid)
    entry: records,
  };
}

/** What holds records with those of the frames `keep` says are left, the first always among them; undefined where it does not hold them for as many frames as that. */
export function withFramesLeft<Of extends FrameRecords>(of: Of, keep: readonly boolean[]): Of | undefined {
  if (!of.models) return of;
  if (of.models.length !== keep.length - 1) return undefined;
  return withEach(of, [firstOf(of), ...of.models].filter((_, f) => f === 0 || keep[f]));
}

/** Records of atoms changed in each frame alike. */
const eachFrame = (of: FrameRecords, change: (of: AtomRecords) => AtomRecords): FrameRecords => ({ ...change(firstOf(of)), ...(of.models ? { models: of.models.map(change) } : {}) });

/** What a hydrogen is said of that is put on an atom: it is where that atom is, as often - and no factor is known of it. */
export const recordsOfAdded = (of: FrameRecords, on: readonly number[]): FrameRecords =>
  eachFrame(of, ({ altLocs, occupancies, tempFactors }) => ({
    ...(altLocs ? { altLocs: [...altLocs, ...on.map((i) => altLocs[i])] } : {}),
    ...(occupancies ? { occupancies: [...occupancies, ...on.map((i) => occupancies[i])] } : {}),
    ...(tempFactors ? { tempFactors: [...tempFactors, ...on.map(() => NO_FACTOR)] } : {}),
  }));

/** What is said of the atoms that are left, `kept` taking them out of a list of each atom's. */
export const recordsLeft = (of: FrameRecords, kept: <T>(list: readonly T[]) => T[]): FrameRecords =>
  eachFrame(of, ({ altLocs, occupancies, tempFactors }) => ({
    ...(altLocs ? { altLocs: kept(altLocs) } : {}),
    ...(occupancies ? { occupancies: kept(occupancies) } : {}),
    ...(tempFactors ? { tempFactors: kept(tempFactors) } : {}),
  }));

const isText = (v: unknown): v is string => typeof v === "string";
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isWhole = (v: unknown): v is number => Number.isInteger(v);
const isCount = (v: unknown): v is number => isWhole(v) && v > 0;
const isTrue = (v: unknown): v is true => v === true;

/** What does not read of a copy or a saved workspace: thrown here, caught by `readRecords`. */
class Unread extends Error {}
/** `v`'s fields as they are, none of them known to be anything. */
const fieldsOf = (v: unknown): Record<string, unknown> => {
  if (typeof v !== "object" || v === null) throw new Unread();
  return v as Record<string, unknown>;
};
const need = <T>(v: unknown, is: (v: unknown) => v is T): T => {
  if (!is(v)) throw new Unread();
  return v;
};
const listOf = <T>(v: unknown, one: (v: unknown) => T): T[] => {
  if (!Array.isArray(v)) throw new Unread();
  return v.map(one);
};
const three = (v: unknown): [number, number, number] => {
  const [a, b, c, ...more] = listOf(v, (x) => need(x, isNumber));
  if (c === undefined || more.length) throw new Unread();
  return [a, b, c];
};

const readResidue = (v: unknown): PdbResidue => {
  const r = fieldsOf(v);
  return { resName: need(r.resName, isText), chainID: need(r.chainID, isText), seqNum: need(r.seqNum, isWhole), iCode: need(r.iCode, isText) };
};
const readAtom = (v: unknown): PdbResidue & { atom: string } => ({ ...readResidue(v), atom: need(fieldsOf(v).atom, isText) });
const linkEnd = (v: unknown): PdbLinkEnd => ({ ...readAtom(v), altLoc: need(fieldsOf(v).altLoc, isText) });

const helix = (v: unknown): PdbHelix => {
  const h = fieldsOf(v);
  return {
    serNum: need(h.serNum, isWhole),
    helixID: need(h.helixID, isText),
    init: readResidue(h.init),
    end: readResidue(h.end),
    helixClass: need(h.helixClass, isWhole),
    ...(h.comment === undefined ? {} : { comment: need(h.comment, isText) }),
    ...(h.length === undefined ? {} : { length: need(h.length, isWhole) }),
  };
};
const strand = (v: unknown): PdbStrand => {
  const s = fieldsOf(v);
  const by = s.registration === undefined ? null : fieldsOf(s.registration);
  return {
    strand: need(s.strand, isWhole),
    sheetID: need(s.sheetID, isText),
    numStrands: need(s.numStrands, isWhole),
    init: readResidue(s.init),
    end: readResidue(s.end),
    sense: need(s.sense, isWhole),
    ...(by ? { registration: { cur: readAtom(by.cur), prev: readAtom(by.prev) } } : {}),
  };
};
const joined =
  <End>(end: (v: unknown) => End) =>
  (v: unknown): { ends: [End, End]; symmetry: [string, string]; length?: number } => {
    const l = fieldsOf(v);
    const ends = listOf(l.ends, end);
    const symmetry = listOf(l.symmetry, (s) => need(s, isText));
    if (ends.length !== 2 || symmetry.length !== 2) throw new Unread();
    return { ends: [ends[0], ends[1]], symmetry: [symmetry[0], symmetry[1]], ...(l.length === undefined ? {} : { length: need(l.length, isNumber) }) };
  };
const cellOf = (v: unknown): PdbCell => {
  const c = fieldsOf(v);
  return { edges: three(c.edges), angles: three(c.angles), group: need(c.group, isText), ...(c.z === undefined ? {} : { z: need(c.z, isWhole) }) };
};

function entryOf(v: unknown): EntryRecords {
  const e = fieldsOf(v);
  return {
    ...(e.title === undefined ? {} : { title: need(e.title, isText) }),
    ...(e.cell === undefined ? {} : { cell: cellOf(e.cell) }),
    ...(e.sequences === undefined ? {} : { sequences: Object.fromEntries(Object.entries(fieldsOf(e.sequences)).map(([chain, names]) => [chain, listOf(names, (n) => need(n, isText))])) }),
    ...(e.helices === undefined ? {} : { helices: listOf(e.helices, helix) }),
    ...(e.strands === undefined ? {} : { strands: listOf(e.strands, strand) }),
    ...(e.disulfides === undefined ? {} : { disulfides: listOf(e.disulfides, joined(readResidue)) }),
    ...(e.links === undefined ? {} : { links: listOf(e.links, joined(linkEnd)) }),
    ...(e.blank === undefined ? {} : { blank: need(e.blank, isTrue) }),
    ...(e.elsewhere === undefined ? {} : { elsewhere: need(e.elsewhere, isCount) }),
  };
}

/** What an entry's file says, as it reads back from a copy or a saved workspace, for a molecule of `n` atoms; undefined where some of it does not read. */
export function readRecords(raw: Partial<Record<(typeof RECORDS)[number] | "models" | "entry", unknown>>, n: number): (FrameRecords & { entry?: EntryRecords }) | undefined {
  const each = <T>(v: unknown, is: (v: unknown) => v is T): T[] => {
    const list = listOf(v, (x) => need(x, is));
    if (list.length !== n) throw new Unread();
    return list;
  };
  const records = (r: Partial<Record<(typeof RECORDS)[number], unknown>>): AtomRecords => ({
    ...(r.altLocs === undefined ? {} : { altLocs: each(r.altLocs, isText) }),
    ...(r.occupancies === undefined ? {} : { occupancies: each(r.occupancies, isNumber) }),
    ...(r.tempFactors === undefined ? {} : { tempFactors: each(r.tempFactors, isNumber) }),
  });
  try {
    return {
      ...records(raw),
      ...(raw.models === undefined ? {} : { models: listOf(raw.models, (m) => records(fieldsOf(m))) }),
      ...(raw.entry === undefined ? {} : { entry: entryOf(raw.entry) }),
    };
  } catch (e) {
    if (e instanceof Unread) return undefined;
    throw e;
  }
}
