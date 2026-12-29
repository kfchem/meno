/**
 * The reading of files that give their atoms places in 3D - PDB and XYZ
 * files, and a MOL or SD file's records in 3D (./ctRecords) - apart from
 * the drawing's readers, the SMILES reader and the layout engine, none of
 * which it reaches (./structures3d.test.ts): ./structures, which reads
 * every kind, reads these by it.
 */
import { energiesOf, waysOf } from "../../utils/xyzEnergies";
import { MENO_XYZ_ENERGY, xyzFrameName } from "../chem/xyzWriter";
import type { XyzWays } from "./kinds";
import { xyzStepsFile } from "../plugins/manifest";
import { atomsTogether, bondsByDistance, wholeXyzFrames } from "../../utils/structureParsers";
import type { ParsedAtom, ParsedBond } from "../chem/molecule";
import { inOneCopy, readPdb, type PdbAtom, type PdbEntry, type PdbLinkEnd, type PdbModel, type PdbUnreadableAtom } from "../chem/pdb";
import { withRecords } from "../chem/entryRecords";
import { inOnePlace } from "../chem/onePlace";
import { biopolymerOf, entryResidues, namedWater, withLinkedWaters, type Biopolymer } from "../chem/biopolymer";
import { withUnseen } from "../chem/chainEnds";
import { bondsOfEntry } from "../chem/residueBonds";
import { noMolecules } from "./ctRecords";
import type { FileMolecule3D, StructureRead } from "./structures";

export { readCtRecords } from "./ctRecords";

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

/**
 * What a PDB file holds: its models, in 3D (`pdbMolecules`) - or, where an
 * atom's coordinates do not read, none, and the first such line said.
 */
export function readPdbStructures(filename: string, content: string): StructureRead {
  const name = filename || "the file";
  const entry = readPdb(content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"));
  // (an atom whose element does not read is left out, and said: `pdbMolecules`)
  const unplaced = entry.unreadableAtoms.filter((a) => a.what === "coordinates");
  if (unplaced.length) throw atomsUnplaced(name, unplaced);
  const molecules3d = pdbMolecules(entry, filename);
  if (!molecules3d.length) throw noMolecules(name);
  return { model: { atoms: [], bonds: [] }, centroid: { x: 0, y: 0 }, molecules3d };
}

/**
 * What an XYZ file holds: its frames, one molecule's, in 3D, each with its
 * energy where the comment lines give one, read by `ways`, how programs
 * write theirs.
 */
export function readXyzStructures(filename: string, content: string, ways: XyzWays): StructureRead {
  const name = filename || "the file";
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
