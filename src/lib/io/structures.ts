/**
 * Meno's own reading of structures' files - MOL, SD, RXN, XYZ and PDB
 * files - as a reader under the contract (docs/FILE-IO.md): what such a
 * file holds, as Meno's reader gives it, run in Meno's own worker
 * (lib/calc/menoReads); and the checks the page makes of it, as of any
 * reader's answer. Those with places in 3D are read by ./structures3d.
 */
import type { EditorModel } from "../../utils/importers";
import { xyzWays, type XyzWays } from "./kinds";
import type { Unmarked } from "../calc/output";
import type { ParsedAtom, ParsedBond } from "../chem/molecule";
import type { Biopolymer } from "../chem/biopolymer";
import { readCtfile } from "./ctfiles";
import { laidOutWhereUnplaced } from "./unplaced";
import { readPdbStructures, readXyzStructures } from "./structures3d";

export { readCtfile } from "./ctfiles";
export { xyzComments } from "./structures3d";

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
  /** The structures drawn flat that a MOL or an SD file gives no places, laid out as they were read (./unplaced): each one's atoms, by id. */
  laidOut?: number[][];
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

/**
 * What a structure's file of `kind` holds: an RXN file's reaction, laid out
 * with its arrow and "+" signs; an XYZ file's frames, one molecule's, in
 * 3D, each with its energy where the comment lines give one; a PDB file's
 * models, in 3D (./structures3d) - or, where an atom's coordinates do not
 * read, none, and the first such line said; a MOL or SD file's records, each a
 * drawing or - where the file says it is 3D, or its atoms spread in depth -
 * a molecule in 3D. An XYZ file is read by `ways`, how the programs of the
 * plugins added write theirs.
 */
export function readStructures(kind: StructureKind, filename: string, content: string, ways: XyzWays = xyzWays()): StructureRead {
  if (kind === "pdb") return readPdbStructures(filename, content);
  if (kind === "xyz") return readXyzStructures(filename, content, ways);
  return readCtfile(kind, filename, content, laidOutWhereUnplaced);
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
  if (s!.laidOut != null && !(Array.isArray(s!.laidOut) && s!.laidOut.every((at) => Array.isArray(at) && at.every((id) => ids.has(id))))) throw bad("a structure laid out holds atoms it does not have");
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
