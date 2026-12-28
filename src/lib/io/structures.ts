/**
 * Meno's own reading of structures' files - MOL, SD, RXN, XYZ and PDB
 * files - as a reader under the contract (docs/FILE-IO.md): what such a
 * file holds, as Meno's reader gives it, run in Meno's own worker
 * (lib/calc/menoReads); and the checks the page makes of it, as of any
 * reader's answer.
 */
import type { EditorModel } from "../../utils/importers";
import { energiesOf, waysOf } from "../../utils/xyzEnergies";
import { MENO_XYZ_ENERGY, xyzFrameName } from "../chem/xyzWriter";
import { xyzWays, type XyzWays } from "./kinds";
import { xyzStepsFile } from "../plugins/manifest";
import type { Unmarked } from "../calc/output";
import { atomsTogether, bondsByDistance, wholeXyzFrames } from "../../utils/structureParsers";
import type { ParsedAtom, ParsedBond } from "../chem/molecule";
import { inOneCopy, readPdb, type PdbAtom, type PdbEntry, type PdbLinkEnd, type PdbModel, type PdbUnreadableAtom } from "../chem/pdb";
import { withRecords } from "../chem/entryRecords";
import { inOnePlace } from "../chem/onePlace";
import { biopolymerOf, entryResidues, namedWater, withLinkedWaters, type Biopolymer } from "../chem/biopolymer";
import { withUnseen } from "../chem/chainEnds";
import { bondsOfEntry } from "../chem/residueBonds";
import { readCtfile, noMolecules } from "./ctfiles";
import { laidOutWhereUnplaced } from "./unplaced";

export { readCtfile } from "./ctfiles";

/** The kinds of structures' files Meno reads itself. */
export type StructureKind = "mol" | "sdf" | "rxn" | "xyz" | "pdb";

/** A molecule in 3D as a file holds it: not yet placed on the page; showing its first frame, or the one `frame` says. */
export type FileMolecule3D = {
  atoms: ParsedAtom[];
  bonds: ParsedBond[];
  /** The rest of its frames: x, y, z of every atom, frame by frame. */
  frames?: number[][];
  /** Each frame's energy, in hartrees, the first frame's first: NaN, a frame its file gives none. */
  energies?: number[];
  /** Each frame's name, the first frame's first - "", a frame with none: an XYZ file's comment lines (lib/chem/xyzWriter `xyzFrameName`). */
  frameNames?: string[];
  /** Its frames do not all have the same elements in the same order: an XYZ file's (each frame keeps the first's elements). */
  atomsDiffer?: true;
  /** The file it came from. */
  name?: string;
  /** Its record's title, where its file gives one: an SD file's record's first line. */
  title?: string;
  frame?: number;
  /** Its bonds are where its atoms stand close enough, frame by frame: its file gives none (an XYZ file). */
  bondsFrom?: "distance";
  /** Its atoms' names and residues, and its secondary structure: a PDB entry's chains (lib/chem/biopolymer). */
  biopolymer?: Biopolymer;
  /** The same of a PDB file that holds no chain: a ligand's by itself, say. Nothing is drawn by it; a PDB file written of the molecule is (lib/chem/pdbWriter). */
  fileResidues?: Biopolymer;
  /** Its bonds' orders "unknown": its file gives coordinates alone (an XYZ or PDB file). */
  bondOrders?: "unknown";
  /** How many of its file's frames were left out - cut short, or with an atom whose place does not read - as the molecule says over it. */
  framesLeftOut?: number;
  /** How many of its atoms stand in one place with another, as it is read (utils/structureParsers `atomsTogether`): said over it. */
  together?: number;
  /** How many of its file's atoms it leaves out, their element not read - a PDB entry's unknown atom (X, UNX), say; in a frame, the most. */
  atomsLeftOut?: number;
  /** Which of its geometries are entries - none, of an optimisation's steps (`xyzSteps`) - and why none is (Molecule3D `entryFrames`, `noEntryWhy`). */
  entryFrames?: number[];
  noEntryWhy?: Unmarked;
  /** The charge and spin multiplicity its record's data items give it (`SD_CHARGE`, `SD_MULTIPLICITY`), as what it was given: each step told them, not what its atoms alone say. */
  calc?: { readers: []; charge?: number; multiplicity?: number };
  /** The text that belongs to it, its record's `Caption` item (`SD_CAPTION`): words put under it, belonging to it. */
  caption?: string;
};

/**
 * What a structure's file holds: the drawing - its atoms and bonds where
 * the file lays them out, about `centroid`, and a reaction's arrow and "+"
 * signs - and its molecules in 3D, as the file has them. The caller places
 * them: centred for a file opened, at the drop for one dropped.
 */
export type StructureRead = {
  model: EditorModel;
  centroid: { x: number; y: number };
  arrow?: { x1: number; y1: number; x2: number; y2: number };
  /** A reaction's "+" signs: their middles. */
  pluses?: { x: number; y: number }[];
  molecules3d?: FileMolecule3D[];
  /** A file's several records drawn flat - an SD file's: each one's atoms in the drawing, by id, and its title where it gives one. */
  records?: { atoms: number[]; title?: string }[];
  /** The text that belongs to a structure drawn flat - an SD record's `Caption` item (`SD_CAPTION`) - with its atoms, by id; of a file of one structure a record, not of a stack's. */
  captions?: { atoms: number[]; text: string }[];
  /**
   * The records of an SD file left out as it was read - cut short, damaged,
   * or saying what Meno cannot read - each by its number among them, from
   * 1, and why: said, never left out silently (the maintainer, 2026-10-14).
   */
  recordsLeftOut?: { record: number; why: string }[];
  /** The data items of an SD file's records not taken as they were read - a charge that is no whole number, say - each by its record's number, from 1, its name and why: named, never guessed at. */
  itemsNotTaken?: { record: number; item: string; why: string }[];
};

/** An XYZ file's comment lines, one for each frame: what is left of it once its geometry is read. */
export function xyzComments(text: string): string[] {
  const lines = text.replace(/^\s+/, "").split(/\r?\n/);
  const comments: string[] = [];
  let i = 0;
  while (i < lines.length) {
    // (blank lines and ">" lines between frames passed over, as xyzFrames passes them)
    while (i < lines.length && (!lines[i].trim() || lines[i].trim() === ">")) i++;
    if (i >= lines.length) break;
    const n = parseInt(lines[i].trim(), 10);
    if (!Number.isFinite(n) || n <= 0) break;
    comments.push(lines[i + 1] ?? "");
    i += 2 + n;
  }
  return comments;
}

/**
 * Why a PDB file in which an atom's coordinates do not read is not opened,
 * as the chemist is told: how many such atoms, and the first, by its line.
 * The file is damaged: where the atom stands is not known.
 */
function atomsUnplaced(name: string, atoms: readonly PdbUnreadableAtom[]): Error {
  const [first] = atoms;
  const which = atoms.length === 1 ? `the atom on line ${first.line} does not read` : `${atoms.length.toLocaleString("en")} of its atoms do not read, the first on line ${first.line}`;
  return new Error(`${name} could not be read: ${which} (its coordinates, columns 31-54).`);
}

/**
 * How many of a model's atoms are left out, their element not read
 * (columns 77-78, or the name where those are blank): every such atom but
 * those in a water - a residue named as the dictionary or a dynamics
 * program names water (lib/chem/biopolymer `namedWater`) - which are a
 * TIP4P or TIP5P model's massless sites (MW, LP, EP, OM), no atoms.
 */
const leftOutOf = (m: PdbModel) => m.unreadableAtoms.filter((a) => a.what !== "coordinates" && !namedWater(a.resName)).length;

/**
 * What a structure's file of `kind` holds: an RXN file's reaction, laid out
 * with its arrow and "+" signs; an XYZ file's frames, one molecule's, in
 * 3D, each with its energy where the comment lines give one; a PDB file's
 * models, in 3D (`pdbMolecules`) - or, where an atom's coordinates do not
 * read, none, and the first such line said; a MOL or SD file's records, each a
 * drawing or - where the file says it is 3D, or its atoms spread in depth -
 * a molecule in 3D. An XYZ file is read by `ways`, how the programs of the
 * plugins added write theirs.
 */
export function readStructures(kind: StructureKind, filename: string, content: string, ways: XyzWays = xyzWays()): StructureRead {
  const name = filename || "the file";
  if (kind === "pdb") {
    const entry = readPdb(content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"));
    // (an atom whose element does not read is left out, and said: `pdbMolecules`)
    const unplaced = entry.unreadableAtoms.filter((a) => a.what === "coordinates");
    if (unplaced.length) throw atomsUnplaced(name, unplaced);
    const molecules3d = pdbMolecules(entry, filename);
    if (!molecules3d.length) throw noMolecules(name);
    return { model: { atoms: [], bonds: [] }, centroid: { x: 0, y: 0 }, molecules3d };
  }

  // 3D structures stand on the page as they are: an XYZ file's frames are
  // one molecule's, a MOL or SD file's records each a molecule of its own -
  // where the file says it is 3D, or its atoms spread in depth.
  if (kind === "xyz") {
    const text = content.replace(/\r\n?/g, "\n");
    // (a frame cut short, or with an atom whose place does not read, is left
    // out - and its energy with it - so that each frame kept is the one
    // shown, measured and written: every atom of the first whole one, each
    // somewhere; and never without a word: the molecule says how many. None
    // whole, the file is refused, saying why of its first frame)
    const whole = wholeXyzFrames(text, name);
    const kept = new Set(whole.kept);
    if (!kept.size) throw noMolecules(name);
    const [first, ...rest] = whole.frames;
    // (and each frame's energy, as programs write it on the comment lines)
    const comments = xyzComments(content);
    const energies = energiesOf(comments, waysOf([MENO_XYZ_ENERGY, ...ways.energies]))?.filter((_, i) => kept.has(i));
    // (each frame's name, its comment line less the energy read from it - a one-frame file's too, by the same rule: kept with
    // the molecule, as a longer file's frames' are, for a join and an export to keep; a molecule of one frame shows no chip for them)
    // (Meno's own `<name> frame i/n` of an unnamed frame, numbered as the frame is in its file, gives none)
    const names = whole.kept.map((i) => xyzFrameName(comments[i] ?? "", { i, of: whole.total }));
    const elements = (atoms: readonly { el: string }[]) => atoms.map((a) => a.el).join(" ");
    const differ = rest.some((atoms) => elements(atoms) !== elements(first));
    return {
      model: { atoms: [], bonds: [] },
      centroid: { x: 0, y: 0 },
      molecules3d: [
        {
          atoms: first,
          // (its bonds as its first frame has them; frame by frame, they are found where they are drawn)
          bonds: bondsByDistance(first),
          bondsFrom: "distance",
          bondOrders: "unknown",
          ...(rest.length ? { frames: rest.map((atoms) => atoms.flatMap((a) => [a.x, a.y, a.z])) } : {}),
          // (none where no frame kept has one: those that had one may be among the frames left out)
          ...(energies?.length === kept.size && energies.some(Number.isFinite) ? { energies } : {}),
          ...(names.some(Boolean) ? { frameNames: names } : {}),
          ...(differ ? { atomsDiffer: true as const } : {}),
          ...(filename ? { name: filename } : {}),
          ...(kept.size < whole.total ? { framesLeftOut: whole.total - kept.size } : {}),
          // (a file a program writes of an optimisation's steps, as its plugin knows it - by its name, or what its
          // frames' comment lines say, renamed too: which converged it does
          // not say - its output does - so none is an entry, and that is said)
          ...(rest.length && ways.steps.some((d) => xyzStepsFile(filename, xyzComments(content), d)) ? { entryFrames: [], noEntryWhy: "unstated" as const } : {}),
          ...togetherIn(first),
        },
      ],
    };
  }
  return readCtfile(kind, filename, content, laidOutWhereUnplaced);
}

/**
 * A model's bonds: those its CONECT records give, and - where they do not
 * speak for both atoms of a pair - those of its chains' residues, by their
 * kinds, and of those its atoms' distances give, as an XYZ file's, the ones
 * that can be (lib/chem/residueBonds). CONECT records give a hetero group's
 * bonds and the links between groups (Connectivity Section); a standard
 * residue's own bonds are not in the file, but known by its name.
 *
 * A serial number two atoms carry names neither. The format numbers a
 * model's atoms in five columns (ATOM, serial: 7-11); a file of more than
 * 99,999 - a molecular dynamics frame in its water - goes on past them with
 * letters (lib/chem/pdbNumbers), or numbers its atoms over again from 0 or
 * 1, or fills the columns with stars. A CONECT record that names a number
 * two have is not taken, and its atoms are not spoken for by it: their
 * bonds are those their distances give.
 */
function pdbBonds(atoms: readonly PdbAtom[], { conect, links }: Pick<PdbEntry, "conect" | "links">): ParsedBond[] {
  const index = new Map<number, number>();
  const shared = new Set<number>();
  atoms.forEach((a, i) => {
    if (!Number.isFinite(a.serial)) return;
    if (index.has(a.serial)) shared.add(a.serial);
    else index.set(a.serial, i);
  });
  const given: ParsedBond[] = [];
  const spoken = new Set<number>();
  for (const [p, q] of conect) {
    if (shared.has(p) || shared.has(q)) continue;
    const a1 = index.get(p);
    const a2 = index.get(q);
    if (a1 === undefined || a2 === undefined) continue;
    given.push({ a1: Math.min(a1, a2), a2: Math.max(a1, a2), order: 1 });
    spoken.add(a1).add(a2);
  }
  const byConect = (p: number, q: number) => spoken.has(p) && spoken.has(q);
  const placed = atoms.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z }));
  const near = bondsByDistance(placed).flatMap((b): [number, number][] => (byConect(b.a1, b.a2) ? [] : [[b.a1, b.a2]]));
  const rest = bondsOfEntry({ atoms: placed, biopolymer: entryResidues(atoms), altLocs: atoms.map((a) => a.altLoc) }, near, linksOf(atoms, links));
  return [...given, ...rest.flatMap(([a1, a2]): ParsedBond[] => (byConect(a1, a2) ? [] : [{ a1, a2, order: 1 }]))].sort((x, y) => x.a1 - y.a1 || x.a2 - y.a2);
}

/** The atoms LINK records name, by place, two by two: those with both among the atoms shown. */
function linksOf(atoms: readonly PdbAtom[], links: PdbEntry["links"]): [number, number][] {
  if (!links.length) return [];
  const at = new Map(atoms.map((a, i) => [[a.chainID, a.resSeq, a.iCode, a.resName, a.name, a.altLoc].join("|"), i]));
  const of = (l: PdbLinkEnd) => at.get([l.chainID, l.seqNum, l.iCode, l.resName, l.atom, l.altLoc].join("|"));
  // (a bond to a symmetry copy's atom is none between these)
  return links.filter(inOneCopy).flatMap(({ ends: [a, b] }): [number, number][] => {
    const [p, q] = [of(a), of(b)];
    return p != null && q != null ? [[p, q]] : [];
  });
}

/** How many atoms stand in one place with another, where any do: what the molecule says over it. */
function togetherIn(atoms: readonly { x: number; y: number; z: number }[]): { together?: number } {
  const n = atomsTogether(atoms.flatMap((a) => [a.x, a.y, a.z]));
  return n ? { together: n } : {};
}

const parsedAtom = (a: PdbAtom): ParsedAtom => ({
  el: a.element,
  x: a.x,
  y: a.y,
  z: a.z,
  ...(a.charge ? { charge: a.charge } : {}),
  // (a deuterium's or a tritium's mass number, with it)
  ...(a.isotope ? { isotope: a.isotope } : {}),
});

/** Whether two atoms, one of each of two models, are one atom of their molecule: of one element, and by one name in one residue. */
const sameAtom = (a: PdbAtom, b: PdbAtom) =>
  a.element === b.element && a.name === b.name && a.resName === b.resName && a.chainID === b.chainID && a.resSeq === b.resSeq && a.iCode === b.iCode;

/**
 * A PDB file's molecules in 3D: its models one molecule's frames, where
 * each holds the same atoms (MODEL, *Details*: an ensemble's models are
 * alike), by their names and residues (`sameAtom`), what the file says of
 * them in each model kept of each frame (lib/chem/entryRecords); else each
 * model a molecule of its own. All a model holds - its
 * chains, hetero groups, waters - is one molecule in 3D, as an XYZ file's
 * atoms are; each saying how many atoms it leaves out (`leftOutOf`).
 */
function pdbMolecules(entry: PdbEntry, filename: string): FileMolecule3D[] {
  const read = entry.models.map((m) => ({ ...inOnePlace(m), leftOut: leftOutOf(m) })).filter((m) => m.atoms.length);
  if (!read.length) return [];
  const models = read.map((m) => m.atoms);
  const said = (leftOut: number) => (leftOut ? { atomsLeftOut: leftOut } : {});
  const [first, ...rest] = models;
  const alike = rest.every((atoms) => atoms.length === first.length && atoms.every((a, i) => sameAtom(a, first[i])));
  const named = filename ? { name: filename } : {};
  const linked = entry.links.flatMap((l) => l.ends);
  // (its chains, residues and secondary structure: what it is drawn as a biopolymer by, and what it is written by)
  const residues = (its: typeof read): Pick<FileMolecule3D, "biopolymer" | "fileResidues"> => {
    const [{ atoms, chainEnds }] = its;
    const bp = biopolymerOf(atoms, entry.helices, entry.strands, entry.tags);
    const said = withRecords(bp ?? entryResidues(atoms), its.map((m) => m.atoms), chainEnds, entry, its.reduce((most, m) => Math.max(most, m.elsewhere), 0));
    return bp ? { biopolymer: withLinkedWaters(withUnseen(said, atoms.map(parsedAtom), entry), linked) } : { fileResidues: said };
  };
  if (alike) {
    return [
      {
        atoms: first.map(parsedAtom),
        bonds: pdbBonds(first, entry),
        ...(rest.length ? { frames: rest.map((atoms) => atoms.flatMap((a) => [a.x, a.y, a.z])) } : {}),
        ...named,
        ...residues(read),
        // (a PDB file gives no bond orders: CONECT records say which atoms are bonded, not how)
        bondOrders: "unknown" as const,
        // (the most any of its models leaves out)
        ...said(read.reduce((most, m) => Math.max(most, m.leftOut), 0)),
        ...togetherIn(first),
      },
    ];
  }
  return read.map((m) => ({ atoms: m.atoms.map(parsedAtom), bonds: pdbBonds(m.atoms, entry), ...named, ...residues([m]), bondOrders: "unknown" as const, ...said(m.leftOut), ...togetherIn(m.atoms) }));
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isPoint = (p: unknown): p is { x: number; y: number } => finite((p as { x?: unknown })?.x) && finite((p as { y?: unknown })?.y);

/**
 * A reader's answer of structures, as the page takes it - checked as any
 * reader's is, whoever gave it: the drawing's atoms each placed and of an
 * element, its bonds between them; each molecule in 3D's atoms placed in
 * 3D, its bonds between them, its frames each as long as its atoms are.
 * Throws, saying what does not read.
 */
export function checkedStructures(raw: unknown, name: string): StructureRead {
  const s = raw as Partial<StructureRead> | null;
  const bad = (what: string) => new Error(`${name} could not be read: ${what}.`);
  const atoms = s?.model?.atoms;
  const bonds = s?.model?.bonds;
  if (!Array.isArray(atoms) || !Array.isArray(bonds) || !isPoint(s?.centroid)) throw bad("no drawing came back");
  if (!atoms.every((a) => isPoint(a) && finite(a.id) && typeof a.el === "string")) throw bad("an atom of its drawing is not placed");
  const ids = new Set(atoms.map((a) => a.id));
  if (!bonds.every((b) => finite(b.id) && ids.has(b.a) && ids.has(b.b))) throw bad("a bond of its drawing joins no atoms");
  // (drawn, neither shows - and no structure with them could be read to
  // clean up or make in 3D)
  if (bonds.some((b) => b.a === b.b)) throw bad("a bond of its drawing joins an atom to itself");
  const pairs = new Set(bonds.map((b) => (b.a < b.b ? `${b.a} ${b.b}` : `${b.b} ${b.a}`)));
  if (pairs.size < bonds.length) throw bad("two bonds of its drawing join the same atoms");
  if (s!.arrow != null && ![s!.arrow.x1, s!.arrow.y1, s!.arrow.x2, s!.arrow.y2].every(finite)) throw bad("its arrow is not placed");
  if (s!.pluses != null && !(Array.isArray(s!.pluses) && s!.pluses.every(isPoint))) throw bad("a \"+\" sign is not placed");
  if (s!.records != null && !(Array.isArray(s!.records) && s!.records.every((r) => Array.isArray(r?.atoms) && r.atoms.every((id) => ids.has(id)) && (r.title == null || typeof r.title === "string")))) {
    throw bad("a record of its drawing holds atoms it does not have");
  }
  for (const m of s!.molecules3d ?? []) {
    const n = m?.atoms?.length ?? 0;
    if (!n || !m.atoms.every((a) => isPoint(a) && finite(a.z) && typeof a.el === "string")) throw bad("a molecule in 3D is not placed");
    if (!(m.bonds ?? []).every((b) => finite(b.a1) && finite(b.a2) && b.a1 >= 0 && b.a2 >= 0 && b.a1 < n && b.a2 < n)) {
      throw bad("a bond of a molecule in 3D joins no atoms");
    }
    if (!(m.frames ?? []).every((f) => Array.isArray(f) && f.length === 3 * n && f.every(finite))) throw bad("a frame of a molecule in 3D is not whole");
    if (m.framesLeftOut != null && !(Number.isInteger(m.framesLeftOut) && m.framesLeftOut > 0)) throw bad("a molecule in 3D's frames left out are no count");
    if (m.together != null && !(Number.isInteger(m.together) && m.together > 0)) throw bad("a molecule in 3D's atoms in one place are no count");
    // (which of its geometries are entries: each one it has, in order, once - never read as every one where not)
    const entries: unknown = m.entryFrames;
    if (entries != null && !(Array.isArray(entries) && entries.every((f, k, all) => Number.isInteger(f) && f >= 0 && f <= (m.frames?.length ?? 0) && (k === 0 || f > all[k - 1])))) {
      throw bad("which of a molecule in 3D's frames are entries does not read");
    }
    // (an energy for each frame, the first among them, or none: each frame's is the one at its place - a
    // frame given none is NaN, or null where the answer came as JSON, which cannot carry NaN; some frame
    // has one, or the list is not given at all)
    const energies: unknown = m.energies;
    if (
      energies != null &&
      !(Array.isArray(energies) && energies.length === 1 + (m.frames?.length ?? 0) && energies.every((e) => e === null || Number.isNaN(e) || finite(e)) && energies.some(finite))
    ) {
      throw bad("the energies of a molecule in 3D are not one for each of its frames");
    }
    // (a frame with none is NaN on the page, as Meno's own reader gives it)
    if (Array.isArray(energies) && energies.includes(null)) m.energies = energies.map((e) => (e === null ? NaN : (e as number)));
    // (the charge and multiplicity it was given: whole numbers, a multiplicity one or more - or none)
    const c = m.calc as { readers?: unknown; charge?: unknown; multiplicity?: unknown } | undefined;
    if (c != null && !(Array.isArray(c.readers) && !c.readers.length && (c.charge == null || Number.isInteger(c.charge)) && (c.multiplicity == null || (Number.isInteger(c.multiplicity) && (c.multiplicity as number) >= 1)))) {
      throw bad("the charge and multiplicity of a molecule in 3D are not whole numbers");
    }
    // (how many atoms it leaves out: some, or it says none)
    if (m.atomsLeftOut != null && !(Number.isInteger(m.atomsLeftOut) && m.atomsLeftOut > 0)) throw bad("a molecule in 3D says it leaves out atoms, but not how many");
  }
  const left = (s as { recordsLeftOut?: unknown }).recordsLeftOut;
  if (left != null && !(Array.isArray(left) && left.every((r) => Number.isInteger(r?.record) && r.record > 0 && typeof r.why === "string"))) {
    throw bad("what it says of the records left out is not a list of them");
  }
  const notTaken = (s as { itemsNotTaken?: unknown }).itemsNotTaken;
  if (notTaken != null && !(Array.isArray(notTaken) && notTaken.every((r) => Number.isInteger(r?.record) && r.record > 0 && typeof r.item === "string" && typeof r.why === "string"))) {
    throw bad("what it says of the data items not taken is not a list of them");
  }
  return s as StructureRead;
}
