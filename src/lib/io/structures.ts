/**
 * Meno's own reading of structures' files - MOL, SD, RXN, XYZ and PDB
 * files - as a reader under the contract (docs/FILE-IO.md): what such a
 * file holds, as Meno's reader gives it, run in Meno's own worker
 * (lib/calc/menoReads); and the checks the page makes of it, as of any
 * reader's answer.
 */
import { buildEditorModelFromRXN, moleculesToEditorModel, readMoleculesFromText, type EditorModel } from "../../utils/importers";
import { energiesOf, waysOf } from "../../utils/xyzEnergies";
import { MENO_XYZ_ENERGY, xyzFrameName } from "../chem/xyzWriter";
import { SD_CAPTION, SD_CHARGE, SD_ENERGY, SD_MULTIPLICITY, speciesProblem } from "./writers";
import { xyzEnergies, xyzSteps } from "./kinds";
import { xyzStepsFile } from "../plugins/manifest";
import type { Unmarked } from "../calc/output";
import { atomsTogether, bondsByDistance, wholeXyzFrames } from "../../utils/structureParsers";
import type { Molecule, ParsedAtom, ParsedBond } from "../chem/molecule";
import { readPdb, type PdbAtom, type PdbEntry, type PdbModel, type PdbUnreadableAtom } from "../chem/pdb";
import { readRxnfile } from "../chem/ctfile";
import { biopolymerOf, entryResidues, hydrogensAlone, isWater, namedWater, sameResidue, type Biopolymer } from "../chem/biopolymer";
import { withUnseen } from "../chem/chainEnds";
import { metal } from "../chem/perception/elements";
import { laidOutAsRead, laidOutWhereUnplaced } from "./unplaced";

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

/**
 * Whether each molfile of a MOL or SD file says it is 3D: its header's
 * second line, columns 21 and 22 (CTfile Formats).
 */
function saysThreeD(text: string): boolean[] {
  return text
    .split(/^\$\$\$\$[ \t]*\r?$/m)
    .filter((rec) => rec.trim())
    // (each record after the first begins with the line break that ended "$$$$";
    // a molfile's name line may itself be blank)
    .map((rec) => rec.replace(/^\r?\n/, "").split(/\r?\n/)[1]?.substring(20, 22).toUpperCase() === "3D");
}

/**
 * Each record's data items of an SD file, by name, each time it is given:
 * the lines after its molfile's "M  END", each item a header line naming it
 * in angle brackets ("> <Charge>") and its data on the lines after, to a
 * blank line (CTfile Formats, the SDfile's data items). Records split as
 * `saysThreeD` splits them.
 */
function sdDataItems(text: string): Map<string, string[][]>[] {
  return text
    .split(/^\$\$\$\$[ \t]*\r?$/m)
    .filter((rec) => rec.trim())
    .map((rec) => {
      const items = new Map<string, string[][]>();
      const lines = rec.split(/\r?\n/);
      const end = lines.findIndex((l) => /^M {2}END/.test(l));
      let data: string[] | null = null;
      for (const l of end < 0 ? [] : lines.slice(end + 1)) {
        const name = /^>.*<([^>]*)>/.exec(l);
        if (name) {
          data = [];
          items.set(name[1], [...(items.get(name[1]) ?? []), data]);
        } else if (!l.trim()) data = null;
        else data?.push(l);
      }
      return items;
    });
}

/**
 * A record's `Caption` item (`SD_CAPTION`) as the text it holds: its
 * lines as Meno writes them back - a line of one space a blank one, one
 * held off ">" or "$$$$" by a space without it - none where it holds none.
 */
function captionItem(items: Map<string, string[][]> | undefined): string | null {
  const given = items?.get(SD_CAPTION)?.[0];
  if (!given) return null;
  const text = given.map((l) => (l === " " ? "" : /^ (>|\${4})/.test(l) ? l.slice(1) : l)).join("\n").trim();
  return text || null;
}

/** A charge as it is said: its sign always. */
const signed = (q: number) => (q > 0 ? `+${q}` : `${q}`);

/**
 * The charge and spin multiplicity a record's data items give a molecule in
 * 3D (`SD_CHARGE`, `SD_MULTIPLICITY`), taken only where nothing speaks
 * against them - never guessed at, each not taken named with why
 * (`notTaken`): an item given twice, or not one whole number (a
 * multiplicity one or more), is not taken; nor a charge other than the one
 * its atoms carry, where they carry one (a charge where they carry none -
 * a radical cation from a calculation - is taken); nor either, where the
 * electrons they leave cannot have the multiplicity (`speciesProblem`).
 */
function speciesItems(items: Map<string, string[][]> | undefined, atoms: readonly ParsedAtom[], notTaken: (item: string, why: string) => void): Pick<FileMolecule3D, "calc"> {
  const whole = (item: string, least: number): number | undefined => {
    const given = items?.get(item);
    if (!given) return undefined;
    if (given.length > 1) {
      notTaken(item, `it is given ${given.length} times`);
      return undefined;
    }
    const text = given[0].map((l) => l.trim()).filter(Boolean);
    if (text.length === 1 && /^[+-]?\d+$/.test(text[0]) && Number(text[0]) >= least && Number.isSafeInteger(Number(text[0]))) return Number(text[0]);
    notTaken(item, text.length ? `"${text.join(" ").slice(0, 40)}" is not ${least > 0 ? "a whole number of one or more" : "a whole number"}` : "it is empty");
    return undefined;
  };
  const carried = atoms.reduce((q, a) => q + (a.charge ?? 0), 0);
  let charge = whole(SD_CHARGE, -Infinity);
  let multiplicity = whole(SD_MULTIPLICITY, 1);
  // (a charge its atoms speak against: theirs stands, as the atom block is kept)
  if (charge != null && carried !== 0 && charge !== carried) {
    notTaken(SD_CHARGE, `${signed(charge)} differs from the ${signed(carried)} its atoms carry`);
    charge = undefined;
  }
  // (a multiplicity the electrons cannot have, with the charge they would be told: neither taken)
  const problem = multiplicity != null ? speciesProblem({ atoms: atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z })) }, charge ?? carried, multiplicity) : null;
  if (problem) {
    if (charge != null) notTaken(SD_CHARGE, problem.replace(/\.$/, ""));
    notTaken(SD_MULTIPLICITY, problem.replace(/\.$/, ""));
    charge = multiplicity = undefined;
  }
  return charge != null || multiplicity != null ? { calc: { readers: [], ...(charge != null ? { charge } : {}), ...(multiplicity != null ? { multiplicity } : {}) } } : {};
}

/**
 * The energy a record's data item `SD_ENERGY` gives a molecule in 3D, in
 * hartrees - the item Meno writes it under - taken only where it is one
 * number, given once; else named with why (`notTaken`), never guessed at.
 * No other item is read for an energy, nor any other unit.
 */
function energyItem(items: Map<string, string[][]> | undefined, notTaken: (item: string, why: string) => void): Pick<FileMolecule3D, "energies"> {
  const given = items?.get(SD_ENERGY);
  if (!given) return {};
  if (given.length > 1) {
    notTaken(SD_ENERGY, `it is given ${given.length} times`);
    return {};
  }
  const text = given[0].map((l) => l.trim()).filter(Boolean);
  if (text.length === 1 && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text[0]) && Number.isFinite(Number(text[0]))) return { energies: [Number(text[0])] };
  notTaken(SD_ENERGY, text.length ? `"${text.join(" ").slice(0, 40)}" is not a number` : "it is empty");
  return {};
}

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

/** How far a molecule's atoms spread in depth, in its file's units. */
function depthOf(m: Molecule): number {
  if (!m.atoms.length) return 0;
  // (by a loop: spread over tens of thousands of atoms, Math.max overruns a web worker's stack)
  let lo = Infinity;
  let hi = -Infinity;
  for (const a of m.atoms) {
    lo = Math.min(lo, a.z);
    hi = Math.max(hi, a.z);
  }
  return hi - lo;
}

/** Why a file holds nothing to read, as the chemist is told. */
const noMolecules = (name: string) => new Error(`No molecules found in ${name}. Supported formats: MOL, SDF, RXN, XYZ, PDB.`);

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
 * Why a file that ends before what it says it holds - its atoms and bonds,
 * its reaction's molecules - is not read: what it holds is not what it says
 * (CTfile's counts lines, an XYZ frame's count), and read anyway its missing
 * atoms stood at the origin, or were left out, saying nothing.
 */
const cutShort = (name: string, what = "it") =>
  new Error(`${name} could not be read: ${what} ends before the atoms and bonds it says it has. It may be cut short or damaged.`);

/**
 * Why a file whose atoms or bonds do not read as what they are is not read
 * (`CtMolecule.damaged`, `why`): read anyway, an atom with no symbol was a
 * carbon, "1.19D+01" was 1.19, and a bond to an atom its record has not
 * joined the next record's.
 */
const damaged = (name: string, why: string, what = "it") => new Error(`${name} could not be read: ${what} has ${why}. It may be damaged.`);

/** Why a file that says what Meno cannot read is not read without it (`CtMolecule.unread`, `why`). */
const unread = (name: string, why: string, what = "it") => new Error(`${name} could not be read: ${what} ${why}.`);

/** Why a record does not read - cut short, damaged, saying what Meno cannot read - as its file's refusal says it; none, where it reads. */
const recordProblem = (m: Molecule): string | null =>
  m.ct?.cut ? "ends before the atoms and bonds it says it has" : m.ct?.damaged ? `has ${m.ct.damaged}` : (m.ct?.unread ?? null);

/**
 * What a structure's file of `kind` holds: an RXN file's reaction, laid out
 * with its arrow and "+" signs; an XYZ file's frames, one molecule's, in
 * 3D, each with its energy where the comment lines give one; a PDB file's
 * models, in 3D (`pdbMolecules`) - or, where an atom's coordinates do not
 * read, none, and the first such line said; a MOL or SD file's records, each a
 * drawing or - where the file says it is 3D, or its atoms spread in depth -
 * a molecule in 3D.
 */
export function readStructures(kind: StructureKind, filename: string, content: string): StructureRead {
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
  if (kind === "rxn") {
    const reaction = readRxnfile(content);
    if (reaction.cut) throw cutShort(name);
    if (reaction.damaged) throw damaged(name, reaction.damaged);
    if (reaction.unread) throw unread(name, reaction.unread);
    // RXN format: uses pre-computed layout with arrow
    // (a molecule given no coordinates laid out before the scheme is: ./unplaced)
    const rxnLayout = buildEditorModelFromRXN(content, laidOutWhereUnplaced);
    if (!rxnLayout.model.atoms.length) throw noMolecules(name);
    return {
      model: rxnLayout.model,
      centroid: rxnLayout.centroid,
      ...(rxnLayout.arrow ? { arrow: rxnLayout.arrow } : {}),
      ...(rxnLayout.pluses ? { pluses: rxnLayout.pluses } : {}),
    };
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
    const energies = energiesOf(comments, waysOf([MENO_XYZ_ENERGY, ...xyzEnergies()]))?.filter((_, i) => kept.has(i));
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
          ...(rest.length && xyzSteps().some((d) => xyzStepsFile(filename, xyzComments(content), d)) ? { entryFrames: [], noEntryWhy: "unstated" as const } : {}),
          ...togetherIn(first),
        },
      ],
    };
  }
  // MOL and SD files: their records, each a drawing or a molecule in 3D
  const read = readMoleculesFromText(content, kind);
  // (a MOL or SD record given no coordinates: laid out, and flat whatever its header says - ./unplaced)
  const noPlaces = read.map((m) => laidOutAsRead(m));
  const molecules = laidOutWhereUnplaced(read);
  // (a record cut short, damaged or saying what Meno cannot read: of
  // several, left out, the others opened and those left out named - their
  // number and why - as a trajectory's frames left out are said (the
  // maintainer, 2026-10-14); refused where it is the file's only record,
  // or none reads - cut short said first, what it most likely is where it
  // is both)
  const problems = molecules.map(recordProblem);
  const good = molecules.flatMap((_, i) => (problems[i] ? [] : [i]));
  if (!good.length && problems[0]) {
    const what = molecules.length > 1 ? "its record 1" : "it";
    const ct = molecules[0].ct!;
    throw ct.cut ? cutShort(name, what) : ct.damaged ? damaged(name, ct.damaged, what) : unread(name, ct.unread!, what);
  }
  const recordsLeftOut = problems.flatMap((why, i) => (why ? [{ record: i + 1, why }] : []));
  const leftOut: Pick<StructureRead, "recordsLeftOut" | "itemsNotTaken"> = recordsLeftOut.length ? { recordsLeftOut } : {};
  const said = kind === "sdf" || kind === "mol" ? saysThreeD(content) : [];
  const inDepth = (i: number) => molecules[i].atoms.length > 0 && !noPlaces[i] && (said[i] || depthOf(molecules[i]) > 0.1);
  // (an SD record's data items: the energy, charge and multiplicity Meno wrote it with - its atom block as it is - those that do not read named)
  const items = kind === "sdf" ? sdDataItems(content) : [];
  const itemsNotTaken: { record: number; item: string; why: string }[] = [];
  const molecules3d = good.filter(inDepth).map((i) => {
    const m = molecules[i];
    // (and its record's title, its first line, where it gives one: its name)
    const title = m.ct?.name.trim();
    const notTaken = (item: string, why: string) => itemsNotTaken.push({ record: i + 1, item, why });
    const energy = energyItem(items[i], notTaken);
    const species = speciesItems(items[i], m.atoms, notTaken);
    const caption = captionItem(items[i]);
    return { atoms: m.atoms, bonds: m.bonds, ...(filename ? { name: filename } : {}), ...(title ? { title } : {}), ...energy, ...species, ...(caption ? { caption } : {}) };
  });
  if (itemsNotTaken.length) Object.assign(leftOut, { itemsNotTaken });
  const flat = good.filter((i) => !inDepth(i)).map((i) => molecules[i]);
  if (molecules3d.length && !flat.some((m) => m.atoms.length)) {
    return { model: { atoms: [], bonds: [] }, centroid: { x: 0, y: 0 }, molecules3d, ...leftOut };
  }
  const { model, centroid, records } = moleculesToEditorModel(flat);
  // The MOL parser returns an empty molecule rather than nothing for
  // unrecognised text, so check atoms, not molecules.
  if (!model.atoms.length) throw noMolecules(name);
  // (several records with atoms: each one's atoms and title, for a stack of them)
  const held = records.filter((r) => r.atoms.length);
  // (a record's text with its structure - each record a structure of its own on the page, not a stack's)
  const flatAt = good.filter((i) => !inDepth(i));
  const captions = held.length > 1 ? [] : records.flatMap((r, j) => {
    const text = r.atoms.length ? captionItem(items[flatAt[j]]) : null;
    return text ? [{ atoms: r.atoms, text }] : [];
  });
  return { model, centroid, ...(held.length > 1 ? { records: held } : {}), ...(captions.length ? { captions } : {}), ...(molecules3d.length ? { molecules3d } : {}), ...leftOut };
}

/**
 * The atoms of a model Meno shows: each in one place - where an atom is
 * given in more than one, the first alternate location its residue gives
 * (ATOM, *Details*: a residue's atoms in one conformation share their
 * indicator). A residue is a run of atoms listed one after another
 * (`sameResidue`), not every atom in the file that shares its number.
 */
function inOnePlace(atoms: readonly PdbAtom[]): PdbAtom[] {
  let chosen = "";
  return atoms.filter((a, i) => {
    if (!sameResidue(a, atoms[i - 1])) chosen = "";
    if (!a.altLoc) return true;
    chosen ||= a.altLoc;
    return chosen === a.altLoc;
  });
}

/** The atoms that link one residue of a chain to the next: a peptide's, a phosphodiester's. */
const CHAIN_LINKS: ReadonlySet<string> = new Set(["C N", "N C", "O3' P", "P O3'"]);

/**
 * A model's bonds: those its CONECT records give, and - where they do not
 * speak for both atoms of a pair - those its atoms' distances give, as an
 * XYZ file's. CONECT records give a hetero group's bonds and the links
 * between groups (Connectivity Section); a standard residue's own bonds
 * are in the Chemical Component Dictionary, not in the file, and Meno does
 * not carry the dictionary. Some pairs near enough to be bonded are not
 * (`couldBond`).
 *
 * A serial number two atoms carry names neither. The format numbers a
 * model's atoms in five columns (ATOM, serial: 7-11), and so a model holds
 * at most 99,999 (MODEL, *Details*); a file of more - a molecular dynamics
 * frame in its water - numbers them over again from 0 or 1, or past
 * 99,999 in hexadecimal or hybrid-36, which can read as an earlier atom's
 * number, or fills the columns with stars. A CONECT record that names such
 * a number is not taken, and its atoms are not spoken for by it: their
 * bonds are those their distances give.
 */
function pdbBonds(atoms: readonly PdbAtom[], conect: readonly [number, number][]): ParsedBond[] {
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
  const { residues, residueOf } = entryResidues(atoms);
  const water = residues.map(isWater);
  const found = bondsByDistance(atoms.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z })));
  // (hydrogens listed apart from their residues' other atoms: each of the atom nearest it)
  const alone = hydrogensAlone(
    { residues, residueOf },
    atoms.map((a) => ({ el: a.element })),
  );
  const nearest = new Map<number, number>();
  const apart = (p: number, q: number) => Math.hypot(atoms[p].x - atoms[q].x, atoms[p].y - atoms[q].y, atoms[p].z - atoms[q].z);
  for (const { a1, a2 } of found)
    for (const [h, o] of [
      [a1, a2],
      [a2, a1],
    ]) {
      if (!alone[residueOf[h]] || alone[residueOf[o]]) continue;
      const was = nearest.get(h);
      if (was === undefined || apart(h, o) < apart(h, was)) nearest.set(h, o);
    }
  /**
   * Whether two atoms near enough to be bonded can be: not water with
   * anything but a metal, or its own hydrogens, wherever they are listed -
   * it is a molecule by itself, and one so near is another's place, or badly
   * placed; and not two atoms that are never there at once, of different
   * alternate locations - but a chain's own link, where the entry begins two
   * residues' lists with different ones.
   */
  const couldBond = (p: number, q: number) => {
    const [a, b, r, s] = [atoms[p], atoms[q], residueOf[p], residueOf[q]];
    if (r === s) return true;
    if (water[r] || water[s]) return metal.has(a.element) || metal.has(b.element) || nearest.get(p) === q || nearest.get(q) === p;
    return !a.altLoc || !b.altLoc || a.altLoc === b.altLoc || CHAIN_LINKS.has(`${a.name} ${b.name}`);
  };
  const near = found.filter((b) => !(spoken.has(b.a1) && spoken.has(b.a2)) && couldBond(b.a1, b.a2));
  const seen = new Set(given.map((b) => `${b.a1} ${b.a2}`));
  return [...given, ...near.filter((b) => !seen.has(`${b.a1} ${b.a2}`))].sort((x, y) => x.a1 - y.a1 || x.a2 - y.a2);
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

/**
 * A PDB file's molecules in 3D: its models one molecule's frames, where
 * each holds the same atoms (MODEL, *Details*: an ensemble's models are
 * alike); else each model a molecule of its own. All a model holds - its
 * chains, hetero groups, waters - is one molecule in 3D, as an XYZ file's
 * atoms are; each saying how many atoms it leaves out (`leftOutOf`).
 */
function pdbMolecules(entry: PdbEntry, filename: string): FileMolecule3D[] {
  const read = entry.models.map((m) => ({ atoms: inOnePlace(m.atoms), leftOut: leftOutOf(m) })).filter((m) => m.atoms.length);
  if (!read.length) return [];
  const models = read.map((m) => m.atoms);
  const said = (leftOut: number) => (leftOut ? { atomsLeftOut: leftOut } : {});
  const [first, ...rest] = models;
  const alike = rest.every((atoms) => atoms.length === first.length && atoms.every((a, i) => a.element === first[i].element));
  const named = filename ? { name: filename } : {};
  // (its chains, residues and secondary structure: what it is drawn as a biopolymer by)
  const biopolymer = (atoms: readonly PdbAtom[]) => {
    const bp = biopolymerOf(atoms, entry.helices, entry.strands, entry.tags);
    return bp ? { biopolymer: withUnseen(bp, atoms.map(parsedAtom), entry) } : {};
  };
  if (alike) {
    return [
      {
        atoms: first.map(parsedAtom),
        bonds: pdbBonds(first, entry.conect),
        ...(rest.length ? { frames: rest.map((atoms) => atoms.flatMap((a) => [a.x, a.y, a.z])) } : {}),
        ...named,
        ...biopolymer(first),
        // (a PDB file gives no bond orders: CONECT records say which atoms are bonded, not how)
        bondOrders: "unknown" as const,
        // (the most any of its models leaves out)
        ...said(read.reduce((most, m) => Math.max(most, m.leftOut), 0)),
        ...togetherIn(first),
      },
    ];
  }
  return read.map(({ atoms, leftOut }) => ({ atoms: atoms.map(parsedAtom), bonds: pdbBonds(atoms, entry.conect), ...named, ...biopolymer(atoms), bondOrders: "unknown" as const, ...said(leftOut), ...togetherIn(atoms) }));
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
