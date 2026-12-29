/**
 * What a layout leaves marked where it could not draw a structure right (docs/LAYOUT-2D.md, *When the layout cannot draw it right*):
 * each atom put down lying on another atom or on a bond, and each centre whose wedges Clean-up took off as saying no configuration -
 * ringed as a part read from a figure is (utils/readMarks), its words on the ring, and said by the structure's one mark at its top right
 * (components/FigureNotes2D). A mark stays while its atom is as it was left: an atom on another while it still lies on one, a centre
 * while its bonds are as they were. And each H drawn though *Hydrogens* *None* asked for none (utils/layoutMarks `H_KEPT`), said by the
 * structure's mark alone - no ring on it - while it is as it was left. And each label an earlier Meno's file does not tell the whole of
 * (utils/labelMarks). Pure. The same mark says the changes of configuration an edit
 * made in the structure (utils/configurationNotes), while it is as the edit left it, and that something covers a part of it
 * (utils/covered), while it does.
 */
import { structuresOf } from "../../../../lib/chem/magnified2d";
import type { Atom, Model } from "../store/types";
import type { StructureChanges } from "./configurationNotes";
import { coveredLine, type CoveredNote } from "./covered";
import { figureNoteSays, figureNotesOf, type FigureNote } from "./figureNotes";
import { doubtsOf, DOUBTS, LABEL, labelsSaid, type LabelDoubt } from "./labelMarks";
import { H_KEPT, hKeptStands, ON_ANOTHER, ON_ANOTHER_SAID, UNWEDGED, UNWEDGED_SAID } from "./layoutMarks";
import { nearlyOfStructures } from "./nearlyRead";
import { readMarks } from "./readMarks";

export { ON_ANOTHER, UNWEDGED } from "./layoutMarks";

/**
 * A structure with a layout's marks still standing: its atoms, and how many of them lie on another or lost their wedges, and how many
 * H's are drawn though none was asked (`hKept`); and the labels marked (`labels`, by atom), each with what it asks to be checked.
 */
export type LayoutNote = { atoms: ReadonlySet<number>; onAnother: number; unwedged: number; hKept: number; labels: ReadonlyMap<number, readonly LabelDoubt[]> };

/** Whether an atom's mark is one of those said here, standing or not, and ringed (`H_KEPT` is not). */
const ringed = (a: Pick<Atom, "unsure">): boolean => !!a.unsure && [ON_ANOTHER, UNWEDGED, LABEL].some((as) => a.unsure!.as.startsWith(as));

/** Whether `model` has any atom so marked, standing or not: none, and there are no notes, whatever else is drawn. */
function anyMarked(model: Pick<Model, "atoms">): boolean {
  return model.atoms.some((a) => ringed(a) || !!a.unsure?.as.startsWith(H_KEPT));
}

/** Each structure of `model` with a layout's mark still standing on an atom of it (`readMarks`), and how many of each. */
export function layoutNotesOf(model: Pick<Model, "atoms" | "bonds">, marks: ReturnType<typeof readMarks> = readMarks(model)): LayoutNote[] {
  if (!anyMarked(model)) return [];
  return structuresOf(model.atoms, model.bonds).flatMap((group): LayoutNote[] => {
    const atoms = group.map((i) => model.atoms[i]);
    const standing = atoms.filter((a) => a.unsure && marks.atoms.has(a.id));
    // (by what the ring says: a label's says these after what it is asked to check)
    const saying = (words: string) => standing.filter((a) => marks.atoms.get(a.id)!.includes(words)).length;
    const [onAnother, unwedged] = [saying(ON_ANOTHER_SAID), saying(UNWEDGED_SAID)];
    const hKept = atoms.filter((a) => hKeptStands(a, model.bonds)).length;
    const labels = new Map(standing.flatMap((a): [number, LabelDoubt[]][] => (doubtsOf(a).length ? [[a.id, doubtsOf(a)]] : [])));
    return onAnother || unwedged || hKept || labels.size ? [{ atoms: new Set(atoms.map((a) => a.id)), onAnother, unwedged, hKept, labels }] : [];
  });
}

/**
 * What `layoutNotesOf` depends on, as a key: "" where no atom has a layout's mark; else every bond's ends (which atoms make a structure)
 * and the atoms whose marks stand. Unchanged, the notes are as they were.
 */
export function layoutNotesKey(model: Pick<Model, "atoms" | "bonds">): string {
  if (!anyMarked(model)) return "";
  const marks = readMarks(model);
  const standing = model.atoms.filter((a) => (ringed(a) && marks.atoms.has(a.id)) || hKeptStands(a, model.bonds));
  // (each with how much its ring says: one of two things said of a label may go before the other)
  return `${standing.map((a) => `${a.id}:${marks.atoms.get(a.id)?.length ?? 0}`).join(",")};${model.bonds.map((b) => `${b.a}:${b.b}`).join(",")}`;
}

/** What a structure's layout note says, a line to each kind, in its mark's tip. */
export function layoutNoteLines(note: LayoutNote): string[] {
  const labels = (doubt: LabelDoubt) => [...note.labels.values()].filter((d) => d.includes(doubt)).length;
  return [
    ...DOUBTS.flatMap((d) => (labels(d) ? [labelsSaid(d, labels(d))] : [])),
    ...(note.onAnother ? [`${note.onAnother} ${note.onAnother === 1 ? "atom lies" : "atoms lie"} on another atom or a bond: ringed`] : []),
    ...(note.unwedged ? [`${note.unwedged} ${note.unwedged === 1 ? "atom's" : "atoms'"} wedges taken off: they said no configuration (ringed)`] : []),
    ...(note.hKept ? [`${note.hKept} ${note.hKept === 1 ? "H" : "H's"} drawn though none was asked: nothing else states ${note.hKept === 1 ? "its centre" : "their centres"}`] : []),
  ];
}

/**
 * A structure's note, as its one mark at its top right says it (components/FigureNotes2D): its atoms, and what it says - that an edit
 * changed a configuration it states (`changes`, each change's words: utils/configurationNotes), that it was read from a figure (`figure`,
 * utils/figureNotes), that the layout could not draw it right (`layout`), that something covers it (`covered`, utils/covered), what
 * of its file it is drawn near to, not as (`nearly`, a line to each: utils/nearlyRead) - any of them together.
 */
export type StructureNote = { atoms: ReadonlySet<number>; figure: FigureNote | null; layout: LayoutNote | null; changes: readonly string[]; covered?: CoveredNote; nearly?: readonly string[] };

/** No changes of configuration said. */
const NO_CHANGES: readonly string[] = [];

/**
 * Each structure of `model` with a note, the figure's, the layout's and the changes of configuration said of one structure (`changes`:
 * utils/configurationNotes `changesByStructure`), and that it is covered (`covered`), as one note.
 */
export function structureNotesOf(model: Model, changes: readonly StructureChanges[] = [], covered: readonly CoveredNote[] = []): StructureNote[] {
  const out = new Map<number, StructureNote>();
  for (const figure of figureNotesOf(model)) out.set(Math.min(...figure.atoms), { atoms: figure.atoms, figure, layout: null, changes: NO_CHANGES });
  for (const layout of layoutNotesOf(model)) {
    const k = Math.min(...layout.atoms);
    const had = out.get(k);
    out.set(k, had ? { ...had, layout } : { atoms: layout.atoms, figure: null, layout, changes: NO_CHANGES });
  }
  for (const c of changes) {
    const k = Math.min(...c.atoms);
    const had = out.get(k);
    out.set(k, had ? { ...had, changes: c.lines } : { atoms: c.atoms, figure: null, layout: null, changes: c.lines });
  }
  for (const c of covered) {
    const k = Math.min(...c.atoms);
    out.set(k, { ...(out.get(k) ?? { atoms: c.atoms, figure: null, layout: null, changes: NO_CHANGES }), covered: c });
  }
  for (const { atoms, lines } of nearlyOfStructures(model)) {
    const k = Math.min(...atoms);
    out.set(k, { ...(out.get(k) ?? { atoms, figure: null, layout: null, changes: NO_CHANGES }), nearly: lines });
  }
  return [...out.values()];
}

/**
 * What a structure's note says in its mark's tip: the changes of configuration an edit made first, then what the layout left marked, then
 * what of its file it is drawn near to, then what its figure says (`from`: the figure's file).
 */
export function structureNoteSays(note: StructureNote, from: string): { warnings: string[]; info: string[] } {
  const figure = note.figure ? figureNoteSays(note.figure, from) : { warnings: [], info: [] };
  return { warnings: [...note.changes, ...(note.layout ? layoutNoteLines(note.layout) : []), ...(note.nearly ?? []), ...figure.warnings], info: [...(note.covered ? [coveredLine(note.covered)] : []), ...figure.info] };
}
