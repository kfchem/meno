/**
 * A set as a table in the column (docs/WORKFLOWS-FOUNDATION.md, *What a set
 * shows*: more than 50 entries open as a table in the column, and any of
 * them can be put on the page from there): one row per entry, in the
 * step's order - its compound and conformer, its name, its energy with
 * what worked it out, its energy above its compound's lowest, and each
 * property found of it (`foundColumns`) - sorted by any of them; and an
 * entry as a molecule of its own, to put on the page.
 */
import type { CalcInfo } from "../../../../lib/calc/output";
import type { Result } from "../../../../lib/calc/results";
import { howOf } from "../../../../lib/chart";
import { geometryKey, type Property, type PropertyValue } from "../../../../lib/entry";
import { oneNumbering } from "../../../../lib/steps/numbering";
import { propertyHead } from "../../../../lib/propertyHeads";
import { propertyColumns, type Cell, type Table, type TableColumn } from "../../../../lib/table";
import type { Molecule3D } from "../store/types";
import { barsAbove } from "../utils/barsAbove";
import { elsewhereSaid, energiesFrom, lowestElsewhere, lowestKept, lowestKnown } from "../utils/lowest";
import { sharesOnceKnown } from "../utils/molecule3d";
import { heldList, rowAtSaid } from "./convergedSaid";
import { formsShown, symmetryToAsk } from "./forms";
import { copiesOf } from "./copies";
import { calcFrame, compoundLetter, frameXyz, framesOf, nameOf, numberingOf } from "./entries";
import { foundOf, frameMarks, marksOf, nameGiven, vibrationsAt } from "./entriesMade";
import { FAILURE_WORDS, UNREAD_STATE } from "./failures";
import { headOf } from "./tableText";

export { energiesFrom };

/** One entry of a set, as its table shows it. */
export type TableRow = {
  /** Its place in the set, in the step's order, from 0. */
  at: number;
  /** In a conformer set: its compound's letter, and its number among that compound's conformers. */
  compound?: string;
  number?: number;
  name?: string;
  /** Its energy, in hartrees, where it has one - and what worked it out, in the words of what did. */
  energy?: number;
  from: string;
  /** In a conformer set: its energy above its compound's lowest, in kcal/mol - only among energies worked out the same way, and as its chip tells it (utils/lowest): none of a part of the compound's conformers (`partOf`) that does not say the lowest of them all. */
  above?: number;
  /** Its share of its compound's conformers, from 0 to 1, where its molecule's chip shows one, and the same (utils/molecule3d `sharesOf`): the one it was given, or else at room temperature. */
  share?: number;
  /** It would have a share, which is not shown: copies of one conformer are among its compound's - or whether they are is still asked (`Molecule3D.mayHoldCopies`). */
  copies?: true | "ask";
  /** In a conformer set: how many forms it has beside its compound's others, in the smallest whole numbers - or how many a conformer search found alike, where it said (./forms `formsShown`). */
  degeneracy?: number;
  /** Where it did not finish - it failed, or its marks did not read - in words, shown in its row: its energy no result, and no "above" of it. */
  failed?: string;
  /** The molecule it is a frame of, and which. */
  molecule: Molecule3D;
  frame: number;
};

/** What a row says whose file's marks of which frames failed did not read. */
export const MARKS_NOT_READ = UNREAD_STATE;

/**
 * What the table's *above* column says of what it is over: the lowest of
 * those that finished, and how many it did not count - "above the lowest of
 * 8 that finished; 2 not counted" - and which lowest, where it is none of
 * the rows': "above the lowest, #10, not among these". None where every row
 * finished and its compound's lowest is one of them.
 */
export function aboveSaid(rows: readonly TableRow[]): string | null {
  const left = rows.filter((r) => r.failed && r.energy != null).length;
  const counted = rows.filter((r) => r.above != null).length;
  const compounds = new Set(rows.flatMap((r) => (r.above != null ? [r.molecule] : [])));
  const elsewhere = [...compounds].flatMap((m) => lowestElsewhere(m) ?? []);
  if (elsewhere.length) {
    const which = compounds.size === 1 ? `above the lowest, ${elsewhereSaid(elsewhere[0])}` : `above each compound's lowest, not among these for ${elsewhere.length} of them`;
    return left ? `${which}; ${left} that did not finish not counted` : which;
  }
  if (!left) return null;
  return `above the lowest of ${counted} that finished; ${left} not counted`;
}

/** A set's molecules as its table's rows: a frame each - one, its last, for a path to it - in the step's order. */
export function tableRows(molecules: readonly Molecule3D[], holds: "molecules" | "conformers"): TableRow[] {
  const rows: TableRow[] = [];
  molecules.forEach((m, i) => {
    const n = framesOf(m);
    const energies = m.energies?.length === n ? m.energies : undefined;
    const forms = formsShown(m);
    const from = energiesFrom(m);
    // (above its compound's lowest: a conformer set's molecule is one compound, its energies all worked out alike)
    // (none of a part of a compound's conformers that does not say its lowest, which may not be among them: utils/lowest)
    // (and of those that finished alone: one that failed, or whose marks did not read, is no compound's lowest, and has none above it)
    const unfinished = (f: number) => (m.marksUnread ? MARKS_NOT_READ : m.failed?.length === n && m.failed[f] ? FAILURE_WORDS[m.failed[f]!.kind] : undefined);
    const above = holds === "conformers" && energies && lowestKnown(m) ? barsAbove(energies, m.failed, m.marksUnread, lowestElsewhere(m)?.energy).above : undefined;
    // (withheld for the copies among them, or while they, or its conformers' symmetry, are asked for: its column stays, empty - workflow/copies)
    // (those a step or a program gave ask for nothing)
    const given = sharesOnceKnown(m);
    const withheld = m.mayHoldCopies ?? (m.shares?.length !== n && symmetryToAsk(m) ? "ask" : undefined);
    const shares = withheld ? undefined : given;
    for (let f = m.path ? n - 1 : 0; f < n; f++) {
      const failed = unfinished(f);
      const name = m.frameNames?.[f] || nameOf(m) || nameGiven(m, f);
      rows.push({
        at: rows.length,
        ...(holds === "conformers" ? { compound: compoundLetter(i), number: m.numbers?.[f] ?? f + 1 } : {}),
        // (its frame's own name, where it has one; a frame its file gave no energy, none - else the one given with its compound)
        ...(name ? { name } : {}),
        ...(energies && Number.isFinite(energies[f]) ? { energy: energies[f] } : {}),
        from,
        ...(above?.[f] != null ? { above: above[f]! } : {}),
        ...(shares ? { share: shares[f] } : {}),
        ...(given && withheld ? { copies: withheld } : {}),
        ...(failed ? { failed } : {}),
        ...(forms ? { degeneracy: forms[f] } : {}),
        molecule: m,
        frame: f,
      });
    }
  });
  return rows;
}

/** A column of what was found of a set's entries (`foundColumns`): its own among them, its head's column - its words, its unit - what it says where the pointer rests on it, and each row's value, by its place in the set. */
export type FoundColumn = { key: string; column: TableColumn; title: string; values: Cell[] };

/** What a run held as it converged at an entry's geometry, and the restraints an entry carries, each in words: columns of the table's own, no property's names. */
const HELD = "meno.held";
const CARRIED = "meno.restraints";
/** What the restraints an entry carries say where Atom map has numbered it anew since: their atoms are no longer its own. */
const NUMBERED_SINCE = "made before Atom map numbered it anew";
/** What an entry says whose restrained minimisation left no rows with it (workflow/programs `firstHeld`): only that there was one. */
const MINIMISED_HELD = "minimised with restraints";

/** Meno's names of what is found of an entry, as its table's heads say them, in their order there, before any other property's. */
const SAID: Readonly<Record<string, { head: string; title: string }>> = {
  converged: { head: "Converged", title: "The run that ended converged at its geometry" },
  [HELD]: { head: "Held", title: "What that run held, its atoms counted from 1" },
  [CARRIED]: { head: "Restraints", title: "The restraints it carries, their atoms counted from 1" },
  "thermo.free-energy": { head: "G", title: "Its Gibbs free energy" },
  "thermo.enthalpy": { head: "H", title: "Its enthalpy" },
  "thermo.zpve": { head: "ZPE", title: "Its zero-point energy alone" },
  "thermo.g-correction": { head: "G \u2212 E", title: "What is added to its electronic energy to make its Gibbs free energy" },
  imaginary: { head: "Imaginary", title: "How many imaginary frequencies it has" },
  "imaginary.first": { head: "Largest imaginary", title: "Its largest imaginary frequency" },
  "imaginary.second": { head: "Next imaginary", title: "Its next largest imaginary frequency" },
};
const SAID_ORDER = Object.keys(SAID);

const inWords = (value: string): Property => ({ value, unit: "none", status: "computed" });

/** The restraints an entry's property holds (lib/entry `PropertyValue`), in words: its rows, each with its value - or that a minimisation held some, where it left none with it; none where it says neither. */
function carriedSaid(value: PropertyValue, m: Molecule3D, own: Record<string, Property>): string | null {
  if (typeof value !== "object" || value === null || !("restraints" in value)) return null;
  if (!value.restraints.length) return value.start ? MINIMISED_HELD : null;
  if (value.numbering != null && !oneNumbering(value.numbering, numberingOf({ atoms: m.atoms, bonds: m.bonds, properties: own }))) return NUMBERED_SINCE;
  return value.restraints.map(rowAtSaid).join("; ");
}

/**
 * What was found of a set's entries, as columns of its table: one for each
 * property any of them has (entries `foundOf`; lib/table `propertyColumns`,
 * by its rule for values worked out differently), with how a run converged
 * at its geometry, what it held, and the restraints it carries, in words.
 * Meno's own first, under the names chemists give them; any other under its
 * own. And what is no column - a list, a table - named, with why.
 */
export function foundColumns(rows: readonly TableRow[]): { columns: FoundColumn[]; left: Table["left"] } {
  const found = propertyColumns(
    rows.map(({ molecule: m, frame: f }) => {
      let known: string | undefined;
      const key = () => (known ??= geometryKey(frameXyz(m, f)));
      const { restraints, ...own } = foundOf(m, f, key);
      const n = framesOf(m);
      const ended = m.converged?.length === n ? m.converged[f] : undefined;
      // (of its own geometry alone, and of no run that failed - as its entry reads it, `convergedOf`)
      const converged = ended && !(m.failed?.length === n && m.failed[f]) && ended.geometry === key() ? ended : undefined;
      const held = heldList(converged);
      const carried = restraints?.status === "computed" ? carriedSaid(restraints.value, m, own) : null;
      return { own: key, properties: { ...(converged ? { converged: inWords(converged.how) } : {}), ...(held ? { [HELD]: inWords(held) } : {}), ...(carried ? { [CARRIED]: inWords(carried) } : {}), ...own } };
    }),
  );
  const columns = found.columns.map((c, j): FoundColumn => {
    const said = Object.prototype.hasOwnProperty.call(SAID, found.of[j]) ? SAID[found.of[j]] : undefined;
    // (worked out in more ways than one: its name with what tells this way from the others, as `variantNames` says it)
    // (and a property a program keys - mw, logp - under the name a chemist writes, its key kept as the column's own, which a file
    //  and a step read: lib/propertyHeads)
    const head = said ? said.head : propertyHead(found.of[j]);
    const column = head === found.of[j] ? c : { ...c, label: `${head}${c.name.slice(found.of[j].length)}` };
    const how = c.kind === "number" ? howOf(c) : "";
    return { key: c.name, column, title: [said?.title ?? headOf(column), how].filter(Boolean).join(" \u00b7 "), values: found.rows.map((r) => r[j]) };
  });
  const place = (j: number) => {
    const k = SAID_ORDER.indexOf(found.of[j]);
    return k < 0 ? SAID_ORDER.length : k;
  };
  return { columns: columns.map((c, j) => ({ c, j })).sort((a, b) => place(a.j) - place(b.j) || a.j - b.j).map(({ c }) => c), left: found.left };
}

/** What a table is sorted by. */
export type SortKey = "at" | "compound" | "number" | "name" | "energy" | "above" | "share" | "degeneracy";

/** Rows sorted by a value of each, up or `down`: numbers as numbers, text as a reader sorts it; ties, and rows with none, in the order of their places - those with none always last. */
export function sortedBy<R extends { at: number }>(rows: readonly R[], value: (row: R) => Cell | undefined, down = false): R[] {
  const sign = down ? -1 : 1;
  return rows
    .map((r) => ({ r, v: value(r) }))
    .sort((a, b) => {
      if (a.v == null || b.v == null) return a.v == null && b.v == null ? a.r.at - b.r.at : a.v == null ? 1 : -1;
      const c = typeof a.v === "number" && typeof b.v === "number" ? a.v - b.v : String(a.v).localeCompare(String(b.v), "en", { numeric: true });
      return sign * c || a.r.at - b.r.at;
    })
    .map((x) => x.r);
}

/** Rows sorted by `key`, up or down (`sortedBy`). */
export const sortRows = (rows: readonly TableRow[], key: SortKey, down = false): TableRow[] => sortedBy(rows, (r) => r[key], down);

/**
 * The rows chosen once `row` is clicked, as in a list - each by its place
 * in the set (`at`): it alone; with ⌘ or Ctrl (`add`), it added or taken
 * away; with Shift (`range`), those between it and the one clicked before
 * (`anchor`) as they are sorted (`sorted`), added to those chosen with ⌘ or
 * Ctrl too - and the row the next Shift-click goes from.
 */
export function chooseRows(
  sorted: readonly Pick<TableRow, "at">[],
  chosen: ReadonlySet<number>,
  anchor: number | null,
  row: number,
  how: { add?: boolean; range?: boolean } = {},
): { chosen: Set<number>; anchor: number } {
  if (how.range && anchor != null) {
    const a = sorted.findIndex((r) => r.at === anchor);
    const b = sorted.findIndex((r) => r.at === row);
    const [lo, hi] = a < 0 ? [b, b] : [Math.min(a, b), Math.max(a, b)];
    return { chosen: new Set([...(how.add ? chosen : []), ...sorted.slice(lo, hi + 1).map((r) => r.at)]), anchor };
  }
  if (!how.add) return { chosen: new Set([row]), anchor: row };
  const next = new Set(chosen);
  if (next.has(row)) next.delete(row);
  else next.add(row);
  return { chosen: next, anchor: row };
}

/**
 * The rows chosen, put on the page, in the set's order - whichever way the
 * table is sorted: those of one molecule of the set together, as one
 * molecule of those frames (`framesMolecule`) - a compound's conformers
 * one compound still, counted as it is.
 */
export function chosenMolecules(rows: readonly TableRow[], chosen: ReadonlySet<number>): Omit<Molecule3D, "id" | "at">[] {
  const of = new Map<Molecule3D, number[]>();
  for (const r of [...rows].sort((a, b) => a.at - b.at)) if (chosen.has(r.at)) of.set(r.molecule, [...(of.get(r.molecule) ?? []), r.frame]);
  return [...of].map(([m, frames]) => framesMolecule(m, frames));
}

/** An entry as a molecule of its own, to put on the page (`framesMolecule`, of its one frame). */
export function rowMolecule(row: TableRow): Omit<Molecule3D, "id" | "at"> {
  return framesMolecule(row.molecule, [row.frame]);
}

/**
 * Some of a molecule's frames as a molecule of their own: their geometries,
 * the first its atoms'; each one's energy, number among its compound's
 * conformers, and degeneracy, where it had them; and what worked them out,
 * its name, its stereo. Of a conformer set, a conformer set still - one
 * compound - its shares kept where all its frames are, and where some are
 * left out, only a part of it (`partOf`): its shares, which were of all of
 * them, not kept, nor worked out anew of these alone. Not a path: what it
 * led to is not with it.
 */
export function framesMolecule(m: Molecule3D, frames: readonly number[]): Omit<Molecule3D, "id" | "at"> {
  const n = framesOf(m);
  const each = <T>(values: readonly T[] | undefined) => (values?.length === n ? frames.map((f) => values[f]) : undefined);
  const xyz = frameXyz(m, frames[0]);
  const energies = each(m.energies);
  const frameNames = each(m.frameNames);
  const given = frames.map((f) => nameGiven(m, f));
  // (a molecule of one frame keeps its calculation whole: `calcOfFrames`)
  const moving = n === 1 && m.calc?.results ? undefined : frames.map((f) => vibrationsAt(m, f));
  const numbers = each(m.numbers) ?? (m.conformerSet ? frames.map((f) => f + 1) : undefined);
  const degeneracies = each(m.degeneracies);
  const part = m.partOf || frames.length < n;
  // (told from the lowest of those they are chosen from: utils/lowest)
  const known = m.conformerSet && energies ? lowestKnown(m) : undefined;
  const zero = known && lowestKept(frames.map((f, k) => ({ energy: energies![k], failed: m.failed?.length === n ? m.failed[f] : undefined, zero: known, ...(part ? { partOf: true as const } : {}) })), known.by);
  return {
    atoms: m.atoms.map((a, k) => ({ ...a, x: xyz[3 * k], y: xyz[3 * k + 1], z: xyz[3 * k + 2] })),
    bonds: m.bonds,
    ...(frames.length > 1 ? { frames: frames.slice(1).map((f) => [...frameXyz(m, f)]) } : {}),
    ...(m.bondsFrom ? { bondsFrom: m.bondsFrom } : {}),
    ...(energies?.some(Number.isFinite) ? { energies } : {}),
    ...(zero ? { zero } : {}),
    ...(frameNames?.some(Boolean) ? { frameNames } : {}),
    ...(numbers ? { numbers } : {}),
    ...(degeneracies ? { degeneracies } : {}),
    ...(m.countsFrom ? { countsFrom: m.countsFrom } : {}),
    ...(m.symmetryNumbers ? { symmetryNumbers: each(m.symmetryNumbers) } : {}),
    ...(m.conformerSet ? { conformerSet: true } : {}),
    ...((m.conformerSet && part) || m.partOf ? { partOf: true as const } : {}),
    // (its parts searched alone: no shares of it, wherever its frames go - chem/partsAlone)
    ...(m.partsAlone ? { partsAlone: true as const } : {}),
    // (copies of one conformer may be among those chosen, as among all of it: workflow/copies)
    ...copiesOf([m], frames.length),
    ...(m.conformerSet && !part && each(m.shares) ? { shares: each(m.shares) } : {}),
    ...(m.calc ? { calc: calcOfFrames(m.calc, frames, n, calcFrame(m, n)) } : {}),
    ...(m.made ? { made: m.made } : {}),
    ...(nameOf(m) ? { name: nameOf(m) } : {}),
    // (and the name given with its compound, as it carried it: among its properties, of which it keeps no other)
    //  - and each frame's own vibrations, which its calculation left behind does not list for it (utils/motions)
    ...(given.some(Boolean) || moving?.some((p) => p.vibrations)
      ? { properties: given.map((name, k): Record<string, Property> => ({ ...(name ? { name: { value: name, unit: "none", status: "computed" } } : {}), ...moving?.[k] })) }
      : {}),
    ...(m.madeOf?.length ? { madeOf: [...m.madeOf] } : {}),
    ...(m.drawnFrom ? { drawnFrom: m.drawnFrom } : {}),
    ...(m.drawnAs ? { drawnAs: m.drawnAs } : {}),
    ...(m.stereo ? { stereo: m.stereo } : {}),
    ...(m.centres?.length ? { centres: m.centres } : {}),
    // (each frame's marks: why it failed, its imaginary frequencies, and whether its marks did not read)
    ...marksOf(frames.map((f) => frameMarks(m, f, n))),
    // (where a run ended converged at each frame taken: its own, of its geometry still)
    ...(each(m.converged)?.some(Boolean) ? { converged: each(m.converged) } : {}),
  };
}

/**
 * What a molecule's calculation says, of some of its frames taken alone:
 * what each frame has, those frames'; what is of the one geometry it is of
 * (`at`: its last, a path search's point refined, a reaction path's start;
 * entries `calcFrame`) - its atoms', its pairs', the whole's, its imaginary
 * frequencies - only with that frame; and no lists, whose rows name frames
 * of the molecule it came from.
 */
function calcOfFrames(calc: CalcInfo, frames: readonly number[], n: number, at: number): CalcInfo {
  if (n === 1 && frames.length === 1) return calc;
  const held = frames.includes(at);
  const results = calc.results?.flatMap((r): Result[] => (r.on === "frames" ? [{ ...r, values: frames.map((f) => r.values[f]) }] : r.on === "list" || !held ? [] : [r]));
  const { imaginary: _imaginary, ...without } = calc;
  return { ...(held ? calc : without), ...(results ? { results } : {}) };
}
