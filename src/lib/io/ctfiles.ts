/** Meno's reading of MOL, SD and RXN files (./structures, which gives it on, reads the others too), apart from what tells XYZ files' programs, which the plugins added say. */
import { buildEditorModelFromRXN, moleculesToEditorModel, readMoleculesFromText } from "../../utils/importers";
import { SD_CAPTION, SD_CHARGE, SD_ENERGY, SD_MULTIPLICITY, speciesProblem } from "./writers";
import type { Molecule, ParsedAtom } from "../chem/molecule";
import { readRxnfile } from "../chem/ctfile";
import { laidOutAsRead } from "./places";
import type { FileMolecule3D, StructureRead } from "./structures";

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
export const noMolecules = (name: string) => new Error(`No molecules found in ${name}. Supported formats: MOL, SDF, RXN, XYZ, PDB.`);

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
 * What a MOL, SD or RXN file holds, as `readStructures` says of each. `laidOutWhereUnplaced`: its molecules, each it gives no coordinates
 * laid out (./unplaced) - handed in, so that what reads files with places alone runs without the layout engine.
 */
export function readCtfile(kind: "mol" | "sdf" | "rxn", filename: string, content: string, laidOutWhereUnplaced: (mols: readonly Molecule[]) => Molecule[]): StructureRead {
  const name = filename || "the file";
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
  const { model, centroid, records } = moleculesToEditorModel(flat, { laidOut: good.every((i) => inDepth(i) || !molecules[i].atoms.length || noPlaces[i]) });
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
