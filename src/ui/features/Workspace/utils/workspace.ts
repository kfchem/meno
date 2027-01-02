/**
 * The workspace: everything on the canvas, as it is - the drawing, its
 * arrows and pluses, the molecules in 3D with their frames, energies, looks
 * and measurements, how each is turned and which frame it shows, a
 * workflow's sets, steps and wires, and the workspace's drawing style -
 * so that it opens again just as it was saved - and the texts it holds,
 * and which its column showed, and the PDFs and pictures on its page. JSON,
 * versioned; a reader keeps what it reads and leaves out what it does not.
 * Its file, `.meno`, is a zip (lib/doc/menoFile) holding it, the
 * calculations' outputs its molecules were read from, its texts, its PDFs
 * and its pictures.
 */
import { keptAsSaid, type Unsaved } from "./savedSaid";
import type { Conversation } from "../conversation/types";
import { tieRenumbered } from "./tiedCaptions";
import { numberTextOff } from "./numberTextOff";
import { readConversations, savedSaid } from "../conversation/saved";
import { carriedDrawing, hiddenInStacks } from "./stacks";
import { takenAlong } from "./superposition3d";
import { CUT_SHORT } from "./molecule3d";
import { acceptStyleChoice } from "../../../../lib/chem/styleFields";
import { fillsAmong } from "./rings";
import { styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { POINT, pointFor } from "../../../../lib/pdf/layout";
import { acceptWorkspace3d, type Workspace3D } from "../../../../lib/chem/workspaceStyle3d";
import type { Carried3D, Drawn, EditorState, Member, Molecule3D, PdfItem, PictureItem, PictureKept, TextOf, WorkflowSet, WorkflowStep } from "../store/types";
import { collectionHash, setMembers, structuresOf } from "../workflow/entries";
import { conversationsNumbered } from "../workflow/asked";
import { shownIn } from "../workflow/heldView";
import { pdfBytes } from "../../../../lib/pdf/reader";
import { readPdfsAt } from "./pdfItems";
import { hasSteps, placedAgain, slideCarried, slideReplaced, thingAt } from "../presenting/slideSteps";
import { picturesSaved } from "./entryMarks";
import { anyLeftOut, leftOut, noting, type LeftOut } from "./readNotes";
import { readStructureMaps, type StructureMap } from "../chem/structureMaps";
import { mapsOfOwnArrows } from "../chem/mapsOpened";
import { arrowsAsDrawn } from "./arrowsOpened";
import { signedAnew } from "./drawnLink";
import { pictureBytes, pictureBytesNow } from "../../../../lib/picture/held";
import { FILM_FOR_SLIDES } from "../../../../lib/picture/image";
import { placesRead, readDrawn } from "./copyPaste";
import { arrangementsSettled } from "./arrangementsSettled";
import { valuesReadAnew, type HeldAnew } from "./valuesReadAnew";
import { handsSettled } from "./handsSettled";
import { tiesSettled } from "./tiesSettled";
import { calcShowing, heldOutput, outputBytes, sha256Of } from "../../../../lib/calc/asks";
import { writeMenoFile } from "../../../../lib/doc/menoFileWriter";
import { ENTRY_BYTES, MOST_FILES, MOST_WORKSPACE_FILE, type KeptFile, type KeptName } from "../../../../lib/doc/menoFile";
import { keptFilesWhere, type AskedKeptFile } from "../../../../lib/jobs";
import { platform } from "../../../../lib/platform";
import type { Appended } from "../../../../lib/io/writeDocument";
import { markNotHad } from "../../../../lib/doc/notHad";
import { sha256Hex } from "../../../../lib/binary/sha256";
import type { CalcSource } from "../../../../lib/calc/output";
import { keptAs, picturesKept, runMolecules } from "../workflow/runGave";
import { JOB, readWorkflow, type SavedWorkflow } from "../workflow/saved";
import { inRoom, jobFilesNamed, jobFilesNotHadUnsaved, goneOf, withKeptJobs, type JobsKept, type Piece } from "../workflow/keptJobs";
import { withEnding } from "../../../../lib/io/beside";
import { currentForm, electronsSaid, inCurrentForm, pairsSaid, TIES_FOLLOWED, WORKSPACE, type PairsTaken } from "../../../../lib/fileForms";
import { levelRead, type Levelled } from "../../../../lib/doc/level";

export { WORKSPACE };
/**
 * The form a workspace's JSON is written in (docs/FILE-IO.md, *The workspace file*): 3 since its electron-pushing arrows are relations
 * and it keeps the page's counter of ids. One saved in an earlier form is brought to it as it is read (lib/fileForms).
 */
export const WORKSPACE_VERSION = currentForm(WORKSPACE);

/** What a workspace file holds, read. */
export type Workspace = {
  /** It was saved in an earlier form (lib/fileForms): what its steps ran on is told anew as it opens (workflow/flow `keysOfEarlierForm`). */
  ofEarlierForm?: true;
  /** The atoms of its page an unpaired electron was taken off as it was read (lib/fileForms/electronsOfMetals): what its steps ran on had them marked. */
  electronsTaken?: number[];
  /** The bonds of its page made pairs lent to a metal as it was read, and what their donors had (lib/fileForms/pairsLentToMetals): what its steps ran on had them plain. */
  pairsTaken?: PairsTaken;
  /** Version 0.1.37 or one before it wrote it, and a structure its steps ran on may be read otherwise now: which of those its sets hold off the page are (utils/valuesReadAnew). */
  readBefore?: HeldAnew;
  drawn: Drawn;
  /** The workspace's drawing style; a file saved without one (a procedure's) opens in Settings'. */
  style?: StyleChoice;
  /** Its styles in 3D (lib/chem/workspaceStyle3d); a file saved without them opens in Settings'. */
  style3d?: Workspace3D;
  aromaticEnabled: boolean;
  aromaticRings: Record<string, boolean>;
  /** A workflow on the page: its sets, steps and wires (docs/WORKFLOWS.md). */
  workflow?: SavedWorkflow;
  /** The texts it holds, as its file keeps them: each by its SHA-256 - and its words, once read (`readKept`). */
  texts: SavedText[];
  /** Which of them its column showed, by its place among them; none, it was closed. */
  textShown?: number;
  /** The PDFs on its page, each by its file's SHA-256 (docs/PDF.md), and where each read in its column was. */
  pdfs: Omit<PdfItem, "id">[];
  /** Which of them its column showed, by its place among them - a text, or none, if it showed none of them. */
  pdfShown?: number;
  /** Its atom maps between structures (chem/structureMaps), numbered from 1. */
  structureMaps?: StructureMap[];
  /** Its conversations, each as saved, numbered again as it opens (conversation/saved). */
  conversations?: Omit<Conversation, "id">[];
  /** The page's counter of ids as its file kept it, where it kept one: the next id the page gives is no lower (docs/REFERENCES.md, *Ids*). */
  nextId?: number;
  /** What its file held that could not be read, and was left out (utils/readNotes); none where it read whole. */
  leftOut?: LeftOut;
};

/** A text as a workspace's file keeps it: its name, and the file kept with its words, by SHA-256 - and where its sheet lies on the page, whether it is made an icon, and whether it is read in the column; and what it is the text of - a step, by its id, or a molecule, by its place among `molecules3d`. */
export type SavedText = Levelled & { name: string; sha256: string; text?: string; markdown?: true; crlf?: true; at?: { x: number; y: number }; point?: number; reading?: false; icon?: true; of?: TextOf };

type Saved = Pick<
  EditorState,
  "model" | "arrows" | "pluses" | "captions" | "molecules3d" | "turns3d" | "frames3d" | "lists3d" | "aromaticEnabled" | "aromaticRings"
> &
  // (a procedure's file holds no style: opened, it is in Settings')
  Partial<Pick<EditorState, "docStyle" | "docStyle3d">> &
  Partial<Pick<EditorState, "relations" | "nextId">> &
  Partial<Pick<EditorState, "ringFills">> &
  Partial<Pick<EditorState, "sets" | "steps" | "wires" | "texts" | "textsLost" | "textShown" | "textsOpen" | "pdfs" | "pdfShown" | "pictures" | "slides" | "shapes" | "inks" | "cycles" | "structureMaps" | "conversations" | "stacksShown" | "heldShown" | "fullModel" | "recordsShown" | "growing3d">>;

/**
 * The canvas's molecules in 3D as a file carries them: each turned, and
 * showing the frame, as it is - and a calculation's promise it is showing
 * (a surface, a motion), given, as what it came to (lib/calc/asks). `only`:
 * those of them alone, by their ids, superposed ones still as they lie
 * (./superposition3d `takenAlong`).
 */
const NO_STACKS: Record<number, number> = {};

/** A search's row of how far it has got, as a file carries it where its search was still going on: cut short where it was. */
export const cutShort = (made: Carried3D["made"]): Carried3D["made"] =>
  made && { ...made, how: made.how.map((r) => (r.label === "Rounds" && r.text.endsWith(": searching on") ? { ...r, text: `${r.text.slice(0, -": searching on".length).replace(/ so far$/, "")}${CUT_SHORT}` } : r)) };

export function carriedOf(state: Pick<Saved, "molecules3d" | "turns3d" | "frames3d"> & Partial<Pick<Saved, "lists3d" | "stacksShown" | "growing3d">>, only?: readonly number[]): Carried3D[] {
  // (and, of a stack, the one it shows: utils/stacks)
  const hidden = hiddenInStacks(state.molecules3d, state.stacksShown ?? NO_STACKS);
  const molecules = only ? takenAlong(state.molecules3d, only, state.frames3d).filter((m) => only.includes(m.id)) : state.molecules3d;
  return molecules.map(({ id, ...m }) => {
    const open = state.lists3d?.[id];
    return {
      ...m,
      ...(m.stack && !m.stack.spread && !hidden.has(id) ? { shown: true as const } : {}),
      ...(m.calc && open ? { calc: calcShowing(m.calc, open.list, open.row) } : {}),
      ...(state.turns3d[id] ? { turn: state.turns3d[id] } : {}),
      // (a conformer set's first said too: one that says none shows its lowest - utils/firstTurn `frameUntold`)
      ...(state.frames3d[id] || (m.conformerSet && m.frames?.length) ? { frame: state.frames3d[id] ?? 0 } : {}),
      ...(open ? { list: { id: open.list, row: open.row, ...(open.iso != null ? { iso: open.iso } : {}) } } : {}),
      // (its search still going on: what it has brought so far, said cut short where it was - never resumed)
      ...(state.growing3d?.[id] && m.made ? { made: cutShort(m.made) } : {}),
    };
  });
}

/**
 * The structures of a drawing that lie nowhere on the page, each its atoms' ids: a coordinate of one of its atoms is no number. The page
 * shows nothing of it, and JSON has no word for it: written as nothing, it kept the whole file from opening again.
 */
export function lyingNowhere(model: Pick<Drawn, "atoms" | "bonds">): number[][] {
  const lost = new Set(model.atoms.flatMap((a) => (Number.isFinite(a.x) && Number.isFinite(a.y) ? [] : [a.id])));
  return lost.size ? structuresOf(model, false).filter((ids) => ids.some((id) => lost.has(id))) : [];
}

/** What Save says of structures left out of the file because they lie nowhere (`lyingNowhere`); null where there are none. */
export function nowhereUnsaved(n: number): Unsaved | null {
  if (!n) return null;
  return {
    not:
      n === 1
        ? "1 structure is not in the file: it has no place on the page, where nothing of it is seen"
        : `${n.toLocaleString("en-US")} structures are not in the file: they have no place on the page, where nothing of them is seen`,
  };
}

/**
 * The canvas as a workspace's JSON. A structure that lies nowhere on the
 * page is left out (`lyingNowhere`). An output its file keeps (`kept`, by
 * SHA-256) is not said to be anywhere else: where it was is left out - nor
 * is a text's, which it always keeps (`texts`, each text's SHA-256, in
 * order). Each step's run says what the file keeps of its jobs (`jobs`,
 * workflow/keptJobs) - nothing, where the file keeps none of them.
 */
export function workspaceText(given: Saved, kept: ReadonlySet<string> = new Set(), texts: readonly string[] = [], jobs: JobsKept["records"] = new Map()): string {
  // (a result set kept out of the file: its molecules and its structures drawn not written, only how many it held and their hash - *Don't keep in the file*)
  const page = { model: given.model, molecules3d: given.molecules3d, pictures: given.pictures };
  const unkept = (given.sets ?? []).filter((b) => b.keep === false && b.made).map((b) => setMembers(page, b));
  const notKept = new Set(unkept.flatMap((m) => m.molecules));
  // (each structure whole, its bonds with it: a structure is its atoms bonded together, so none of its bonds goes to an atom kept)
  // (and those that lie nowhere: the file could not be opened again with one)
  const nowhere = new Set(lyingNowhere(given.fullModel ?? given.model).flat());
  const atomsNotKept = new Set([...unkept.flatMap((m) => m.structures.flat()), ...nowhere]);
  const written3d = given.molecules3d.filter((m) => !notKept.has(m.id)).map((m) => m.id);
  const kept3d = notKept.size ? { ...given, molecules3d: takenAlong(given.molecules3d, written3d, given.frames3d).filter((m) => !notKept.has(m.id)) } : given;
  const without = <M extends Pick<Drawn, "atoms" | "bonds">>(m: M): M => ({ ...m, atoms: m.atoms.filter((a) => !atomsNotKept.has(a.id)), bonds: m.bonds.filter((b) => !atomsNotKept.has(b.a) && !atomsNotKept.has(b.b)) });
  const state = atomsNotKept.size ? { ...kept3d, model: without(given.model), ...(given.fullModel ? { fullModel: without(given.fullModel) } : {}) } : kept3d;
  const moleculeAt = new Map(state.molecules3d.map((m, i) => [m.id, i]));
  // (its conversations by their places, from 1: a file's are numbered again as it opens, and a step's questions stay handed to the one they were)
  const placeSaved = (id: number) => { const at = (state.conversations ?? []).findIndex((c) => c.id === id); return at < 0 ? undefined : at + 1; };
  const pictureAt = new Map((state.pictures ?? []).map((p, i) => [p.id, i]));
  // (each set's members by what a file can say them by: a structure by its atoms' ids, kept; a molecule or a picture by its place in its list)
  // (the atoms a step put on the page, of those written: one not written - a set kept out of the file - could be another's once the file is opened and numbering goes on)
  const written = new Set((state.fullModel ?? state.model).atoms.map((a) => a.id));
  // (a held set's molecules' ids on the page this session are its own: not written - workflow/held)
  const savedSets = (state.sets ?? []).map(({ members, collection, drawnCollection, put, turned, turnSaid, heldIds: _held, shown: _shown, ...set }) => {
    const putWritten = put?.filter((id) => written.has(id));
    const b = putWritten?.length ? { ...set, put: putWritten } : set;
    if (b.keep === false && b.made) return { ...b, notKept: { count: collection?.length ?? (members?.length ?? 0) + (drawnCollection?.length ?? 0), hash: collectionHash(page, { ...b, members, collection, drawnCollection }) } };
    // (a large result set's collection: written as its molecules are, in the step's order - or its structures drawn, each as it holds it)
    // (and, of a large one shown one at a time, the molecule its view showed, if not its first: workflow/heldView)
    if (collection) return { ...b, members: [], collection: collection.map((m) => outputKept(m, kept)), ...(shownIn({ id: b.id, collection }, state.heldShown ?? {}) > 0 ? { shown: shownIn({ id: b.id, collection }, state.heldShown ?? {}) } : {}) };
    const saved = (members ?? []).flatMap((m): Member[] => {
      if ("structure" in m) return m.structure.some((id) => nowhere.has(id)) ? [] : [m];
      if ("molecule" in m) return moleculeAt.has(m.molecule) ? [{ molecule: moleculeAt.get(m.molecule)! }] : [];
      return pictureAt.has(m.picture) ? [{ picture: pictureAt.get(m.picture)! }] : [];
    });
    // (how its molecules in 3D were turned as it was laid out for them: each by its place, as its members are)
    const byPlace = (of: WorkflowSet["turned"]) => Object.entries(of ?? {}).flatMap(([id, turn]) => (moleculeAt.has(Number(id)) ? [[moleculeAt.get(Number(id))!, turn] as const] : []));
    const [turns, said] = [byPlace(turned), byPlace(turnSaid)];
    // (structures drawn it holds off the page - those it does not show - each as it holds it, beside those on the page among its members)
    return { ...(members ? { ...b, members: saved } : b), ...(turns.length ? { turned: Object.fromEntries(turns) } : {}), ...(said.length ? { turnSaid: Object.fromEntries(said) } : {}), ...(drawnCollection ? { drawnCollection } : {}) };
  });
  const molecules3d = carriedOf(state).map((m) => outputKept(m, kept));
  const pdfShown = state.textsOpen && state.pdfShown != null ? (state.pdfs?.findIndex((p) => p.id === state.pdfShown) ?? -1) : -1;
  // (a text that could not be read among them, after them: shown as it was, by its place in the column)
  const column = [...(state.texts ?? []), ...(state.textsLost ?? [])];
  const shown = state.textsOpen && pdfShown < 0 ? column.findIndex((t) => t.id === state.textShown) : -1;
  // (a molecule a text is of, by its place: molecules are numbered again from the first as a workspace opens)
  const ofSaved = (of: TextOf | undefined): { of?: TextOf } => {
    if (!of) return {};
    if ("step" in of) return { of };
    const at = state.molecules3d.findIndex((m) => m.id === of.molecule);
    return at < 0 ? {} : { of: { molecule: at } };
  };
  // (the whole drawing - every record of each stack of drawings, the one it shows marked: utils/stacks)
  const drawing = carriedDrawing(state.fullModel ?? state.model, state.recordsShown ?? NO_STACKS);
  const drawn = new Set(drawing.atoms.map((a) => a.id));
  const fills = fillsAmong(state.ringFills, drawn);
  // (whether a ring's circle is drawn, of rings still drawn only: an atom's id is given again once the workspace opens, and a ring of new atoms would take a gone ring's)
  const aromatic = fillsAmong(state.aromaticRings, drawn);
  // (what each slide's steps name, by its place in the lists written here - a structure by its atom, where it is written)
  const stepOn = thingAt((id) => (drawn.has(id) ? id : undefined), {
    molecule: state.molecules3d,
    picture: state.pictures,
    pdf: state.pdfs,
    text: column,
    arrow: state.arrows,
    plus: state.pluses,
    caption: state.captions,
    shape: state.shapes,
    ink: state.inks,
    cycle: state.cycles,
    relation: state.relations,
  });
  return (
    JSON.stringify({
      format: WORKSPACE,
      version: WORKSPACE_VERSION,
      ...TIES_FOLLOWED,
      // (the page's counter of ids: an id it has given - to what was taken away since, too - is not given again once it is opened)
      ...(state.nextId ? { nextId: state.nextId } : {}),
      // (each atom's number as shown, not: it is written again from the kind it shows - utils/drawnNumbers)
      atoms: drawing.atoms.map(numberTextOff),
      bonds: drawing.bonds,
      ...(state.relations?.length ? { relations: state.relations } : {}),
      // (the fills of rings still drawn)
      ...(Object.keys(fills).length ? { ringFills: fills } : {}),
      arrows: state.arrows,
      pluses: state.pluses,
      // (words that belong to a molecule in 3D, by its place among them - as a text is of one)
      ...(state.captions.length ? { captions: state.captions.map((c) => tieRenumbered(c, (id) => id, (id) => { const at = state.molecules3d.findIndex((m) => m.id === id); return at < 0 ? undefined : at; })) } : {}),
      molecules3d,
      ...(state.sets?.length || state.steps?.length ? { sets: conversationsNumbered(savedSets, placeSaved), steps: conversationsNumbered(withKeptJobs(runsOutputsKept(state.steps ?? [], kept), jobs), placeSaved), wires: state.wires ?? [] } : {}),
      ...(state.docStyle ? { style: state.docStyle } : {}),
      // (its styles in 3D, each whole: it opens the same on any computer)
      ...(state.docStyle3d ? { style3d: state.docStyle3d } : {}),
      ...(state.aromaticEnabled ? { aromaticEnabled: true } : {}),
      ...(Object.keys(aromatic).length ? { aromaticRings: aromatic } : {}),
      // (and those that could not be read, after them, as the file named them: by what they are known by, which it does not hold - so that, opened again, they are named again)
      ...(column.length
        ? { texts: column.map((t, i) => ({ name: t.name, sha256: "sha256" in t ? t.sha256 : texts[i], ...(t.markdown ? { markdown: true } : {}), ...(t.crlf ? { crlf: true } : {}), ...(t.at ? { at: t.at } : {}), ...(t.point != null ? { point: t.point } : {}), ...(t.reading === false ? { reading: false } : {}), ...(t.icon ? { icon: true } : {}), ...levelRead(t), ...ofSaved(t.of) })) }
        : {}),
      ...(shown >= 0 ? { textShown: shown } : {}),
      ...(state.pdfs?.length ? { pdfs: state.pdfs.map(({ id: _id, ...p }) => p) } : {}),
      ...(pdfShown >= 0 ? { pdfShown } : {}),
      // (which entry each rendered one is of, only where the slides have steps, which may be on it: utils/entryMarks)
      ...(state.pictures?.length ? { pictures: picturesSaved(state.pictures, !!state.slides?.some(hasSteps)) } : {}),
      // (the slides, in the talk's order: docs/PRESENTING.md)
      ...(state.slides?.length ? { slides: state.slides.map((s) => slideCarried(s, stepOn)) } : {}),
      // (the shapes, from the back: docs/PRESENTING.md, *Shapes*)
      ...(state.shapes?.length ? { shapes: state.shapes } : {}),
      // (writing by hand, each piece in the order written: docs/PRESENTING.md, *Handwriting*)
      ...(state.inks?.length ? { inks: state.inks } : {}),
      // (catalytic cycles: lib/chem/cycle)
      ...(state.cycles?.length ? { cycles: state.cycles } : {}),
      // (atom maps between structures, each as it was made: chem/structureMaps)
      ...(state.structureMaps?.length ? { structureMaps: state.structureMaps.map(({ map, cycle }) => ({ map, ...(cycle != null ? { cycle } : {}) })) } : {}),
      // (conversations, what was said and sent with them: saved by default - conversation/saved)
      // (what a model's plugin keeps of a reply, not: it is its own, for while the conversation is open; nor a picture a look made -
      //  it is made again by looking again)
      ...(state.conversations?.length ? { conversations: state.conversations.map(({ id: _id, ...c }) => ({ ...c, said: c.said.map(savedSaid) })) } : {}),
    }) + "\n"
  );
}

/** A molecule as a file says it: the output it was read from, where the file keeps it, not said to be anywhere else. */
function outputKept<M extends Pick<Molecule3D, "calc">>(m: M, kept: ReadonlySet<string>): M {
  if (!m.calc?.source?.path || !kept.has(m.calc.source.sha256)) return m;
  const { path: _, ...source } = m.calc.source;
  return { ...m, calc: { ...m.calc, source } };
}

/** Steps as a file says them: the output each molecule of a run they keep was read from as of one on the page (`outputKept`). */
const runsOutputsKept = (steps: readonly WorkflowStep[], kept: ReadonlySet<string>): WorkflowStep[] =>
  steps.map((s) => (s.runs?.some((r) => r.results) ? { ...s, runs: s.runs.map((r) => (r.results ? { ...r, results: keptAs(r.results, { molecule: (m) => outputKept(m, kept), drawn: (m) => m, picture: (p) => p }) } : r)) } : s));

/** What molecules were read from: their outputs, and the wavefunctions kept with them. */
const sourcesOf = (molecules: readonly Pick<Molecule3D, "calc">[]): CalcSource[] => molecules.flatMap((m) => [m.calc?.source, m.calc?.wavefunction].filter((s): s is CalcSource => !!s));

/**
 * A workspace's file as Save writes it: its bytes - its JSON and the list of
 * the files it keeps, and nothing else - and the files Meno adds to it from
 * the disk as it is written (`appended`, src-tauri keptjobs.rs), with where
 * those found nowhere else were set down as the page sent them (`staged`:
 * the save's own; none where none was) and about what they all add
 * (`adds`); the files it has that could not be had to keep - each by its
 * name; how many structures it left out as they lie nowhere on the page
 * (`nowhere`); and whether the file it was last saved to may hold something the
 * save could not carry into the new one - a file of its own, or of a
 * step's job (`JobsKept`'s `lost`) - still (`lastHolds`): it has one of
 * them in it, damaged, or it cannot be looked in, held by another program,
 * or it does not read as a whole workspace - cut short, or none at all -
 * so that, saved over, it is kept beside the new one (fileActions); and
 * whether the file it is saved over, whichever that is - another
 * workspace's too - has something of one of them in it, or a file of these
 * steps' jobs that will be nowhere once it is replaced (workflow/keptJobs
 * `goneOf`), or may have, what it holds not to be known (`overHolds`):
 * kept beside it then too; and whether either is said only for a file that
 * could not be looked in (`shut`).
 */
export type SavedFile = { bytes: Uint8Array; notKept: string[]; nowhere: number; lastHolds: boolean; overHolds: boolean; shut: boolean; appended: Appended[]; staged: string | null; pending: Piece[]; adds: number } & {
  /** What it keeps of its steps' jobs: all it was given, or - where the file has no room for all - what finds it (workflow/keptJobs `inRoom`). None where it was given none. */
  jobs?: JobsKept;
  /** How many files it would hold, and about how many bytes, with every file of its steps' jobs. */
  whole: { files: number; bytes: number };
};

/** How a save finds and sends the files a workspace keeps, each part given apart where tests give their own. */
export type KeptWays = {
  /** Where it is saved to: where Meno looks first, as the file is now. None, the file it was last saved to. */
  target?: string | null;
  /** Whether each place is read whole for each file, and checked (`keptFilesWhere`) - a save made again once one changed as it was written. */
  whole?: boolean;
  where?: typeof keptFilesWhere;
  /** Where the file, written, came to more than was counted: about what its job files were counted at then (`JobsKept`'s `adds`) - fewer of them kept now, each from elsewhere taken to come to more than is known of it. */
  over?: number;
  /** How much the file may hold (`MOST_COUNTED`, unsaid). */
  most?: { files: number; bytes: number };
};

/** How many files, and about how many bytes, a save lets a workspace's file come to: a little less than one may (`MOST_WORKSPACE_FILE`), what its job files come to being only about known before it is written. */
export const MOST_COUNTED = { files: MOST_FILES, bytes: MOST_WORKSPACE_FILE - 2 ** 20 };

/** A file a workspace keeps, as a save asks for it: what the file lists of it, where it may be, and how the page has its bytes - read only where Meno finds it nowhere. */
type Wanted = KeptName & { asked: AskedKeptFile; bytes: () => Promise<Uint8Array | null> };

/** The pictures a workspace has: those on its page, and those an earlier run a step keeps gave (workflow/runGave), which *Show* puts back there. */
const picturesIn = (onPage: readonly PictureItem[] | undefined, steps: readonly WorkflowStep[] | undefined): PictureKept[] => [...(onPage ?? []), ...picturesKept(steps)];

/** Where nothing finds the files: outside Meno's app, as in a test given none. */
const NOWHERE: typeof keptFilesWhere = async (_t, _s, _p, asked) => ({ found: asked.map(() => null), holds: false });

/**
 * The canvas as its workspace file: its JSON, and, by their SHA-256, every
 * output its molecules were read from, its texts, its PDFs and its
 * pictures - each added by Meno from wherever it finds it whole (src-tauri
 * keptjobs.rs `kept_files_where`): the file saved to as it is now, the file
 * the canvas was last saved to or opened from (`savedPath`), a copy kept
 * beside either, an output's own file where it was, the PDFs Meno holds -
 * never read into the page. Only one found nowhere is sent from what the
 * page holds of it - one at a time, once the save is to be written, set
 * down by Meno before the file is (`pending`, workflow/keptJobs
 * `sendPieces`), never held after - so that the page never holds more
 * than one of them beyond what it held already. One to be had from nowhere -
 * damaged, or held nowhere - is not kept, and named (`notKept`): the
 * workspace is saved without it, so that nothing new is lost for it, and its
 * JSON still has it where it lay - by what it is known by, which its file
 * does not hold - so that, opened again, it is named again, never taken for
 * one that is there. Given what a save keeps of its steps' jobs (`jobs`,
 * workflow/keptJobs): a list of their files, whose bytes Meno adds from the
 * disk as it is written too - as many as there is room for besides its own
 * (`inRoom`), given back as `jobs`.
 */
export async function workspaceFile(state: Saved & { savedPath?: string | null }, jobs?: JobsKept, ways: KeptWays = {}): Promise<SavedFile> {
  const { whole = false, over, where = platform().jobs ? keptFilesWhere : NOWHERE, most = MOST_COUNTED } = ways;
  const savedPath = state.savedPath ?? null;
  const target = ways.target ?? savedPath;
  // (a large result set's molecules too: they are on no page - WorkflowSet.collection - and those an earlier run a step keeps gave, which *Show* puts back there)
  const sources = sourcesOf([...state.molecules3d, ...(state.sets ?? []).flatMap((b) => (b.keep === false ? [] : (b.collection ?? []))), ...runMolecules(state.steps)]);
  const wanted = new Map<string, Wanted>();
  const want = (w: Wanted) => void (SHA.test(w.sha256) && !wanted.has(w.sha256) && wanted.set(w.sha256, w));
  for (const s of sources)
    want({ sha256: s.sha256, name: s.name, ...(s.kind ? { kind: s.kind } : {}), media: "text/plain", asked: { sha256: s.sha256, ...(s.path ? { at: s.path } : {}) }, bytes: () => outputBytes(s) });
  // (the texts, each by the SHA-256 of its words: each made UTF-8 only while it is hashed - and sent, where it is found nowhere)
  const texts: string[] = [];
  for (const t of state.texts ?? []) {
    const size = new TextEncoder().encode(t.text).length;
    const sha256 = await sha256Of(t.text);
    texts.push(sha256);
    want({ sha256, name: t.name, media: "text/plain", asked: { sha256, size }, bytes: async () => new TextEncoder().encode(t.text) });
  }
  for (const t of state.textsLost ?? []) want({ sha256: t.sha256, name: t.name, media: "text/plain", asked: { sha256: t.sha256 }, bytes: () => outputBytes(t) });
  for (const p of state.pdfs ?? []) want({ sha256: p.sha256, name: p.name, media: "application/pdf", asked: { sha256: p.sha256, pdf: true }, bytes: () => pdfHeld(p.sha256) });
  for (const p of picturesIn(state.pictures, state.steps)) {
    want({ sha256: p.sha256, name: p.name, media: p.media, asked: { sha256: p.sha256 }, bytes: async () => pictureBytesNow(p.sha256) });
    // (a film on a transparent background: its film with transparency beside it, once)
    if (p.forSlides) want({ sha256: p.forSlides, name: withEnding(p.name, "mov"), media: FILM_FOR_SLIDES, asked: { sha256: p.forSlides }, bytes: async () => pictureBytesNow(p.forSlides!) });
  }
  const all = [...wanted.values()];
  const places = savedPath && isWorkspaceFile(savedPath) ? [savedPath] : [];
  // (the steps' job files it has from nowhere: asked of too, so that the file last saved to is looked at where they alone are not carried)
  const lost = jobs?.lost ?? [];
  const { found, holds, shut } = (all.length || lost.length) && target ? await where(target, savedPath && isWorkspaceFile(savedPath) ? savedPath : null, places, all.map((w) => w.asked), whole, lost) : await NOWHERE("", null, [], all.map((w) => w.asked), whole);
  const listed: KeptFile[] = [];
  const appended: Appended[] = [];
  const notKept: string[] = [];
  const notHad: string[] = [];
  const pending: Piece[] = [];
  let staged: string | null = null;
  let adds = 0;
  for (const [k, w] of all.entries()) {
    const { asked: _, bytes: read, ...named } = w;
    const at = found[k];
    if (at) {
      listed.push({ ...named, size: at.size });
      appended.push({ sha256: w.sha256, job: "", name: w.name, media: w.media, ...(at.from ? { from: at.from } : {}), ...(at.via ? { via: at.via } : {}), ...(at.at && w.asked.at ? { at: w.asked.at } : {}), ...(at.pdf ? { pdf: true as const } : {}) });
      adds += at.packed;
      continue;
    }
    // (found nowhere: to be sent from what the page holds of it - this one alone, read as it is sent once the save is to be
    //  written (workflow/keptJobs `sendPieces`): whether it holds it, and its size, known now, its bytes let go)
    const size = (await read())?.length;
    if (size == null) {
      notKept.push(w.name);
      notHad.push(w.sha256);
      continue;
    }
    staged ??= crypto.randomUUID();
    pending.push({ sha256: w.sha256, name: w.name, read });
    listed.push({ ...named, size });
    appended.push({ sha256: w.sha256, job: "", name: w.name, media: w.media, staged });
    adds += size;
  }
  // (an output kept is said to be nowhere else)
  const keptShas = new Set(appended.map((a) => a.sha256));
  const keptOutputs = new Set(sources.map((s) => s.sha256).filter((h) => keptShas.has(h)));
  const written = (of: JobsKept | undefined) => writeMenoFile(workspaceText(state, keptOutputs, texts, of?.records), [], [...listed, ...(of?.listed ?? [])]);
  // (its own files first, then its steps' jobs', as many as find room: a workspace is never not saved for a job's file)
  const own = new Set(listed.map((f) => f.sha256));
  const files = most.files - own.size;
  let kept = jobs && inRoom(jobs, own, { files, bytes: Infinity });
  let bytes = await written(kept);
  // (one that is a file of its own too is in it once)
  const theirs = (of: JobsKept | undefined) => (of?.listed ?? []).filter((f) => !own.has(f.sha256));
  const comesTo = (of: JobsKept | undefined) => theirs(of).reduce((n, f) => n + (of!.packed.get(f.sha256) ?? f.size) + ENTRY_BYTES, bytes.length + adds + own.size * ENTRY_BYTES);
  const asWhole = { files: own.size + theirs(jobs).length, bytes: comesTo(jobs) };
  const room = most.bytes - comesTo(undefined);
  // (past it with none of theirs either: none left out, which would not help - the save says why it cannot be)
  if (jobs && room >= 0 && (over !== undefined || comesTo(kept) > most.bytes)) {
    // (come to more than was counted: its own files taken from elsewhere may have too)
    kept = inRoom(jobs, own, { files, bytes: over === undefined ? room : Math.max(0, Math.min(room - adds / 2, over * 0.9)), over: over !== undefined });
    bytes = await written(kept);
  }
  // (what is found nowhere, or finds no room and no job's folder has it, looked for in the file this one takes the place of,
  //  whichever that is, by its SHA-256: damaged there, it is something of it still. And that file asked what it has of these
  //  steps' jobs, by its own records - this workspace's may say nothing of one that a save before left out. Where it cannot
  //  be looked in - held by another program, no workspace at all - what is found nowhere is taken to be there)
  const inNew = new Set([...own, ...(kept?.listed ?? []).map((f) => f.sha256)]);
  const lacks = [...new Set([...notHad, ...(kept?.onlyOut ?? []).map((f) => f.sha256)])];
  const asks = [...lacks.map((sha256) => ({ sha256 })), ...[...(kept?.given.keys() ?? [])].map((of) => ({ sha256: "", of }))];
  const replaced = target && asks.length ? await where(target, target, [], asks, false) : null;
  const inIt = new Set(lacks.filter((_, k) => (replaced?.found[k] ? replaced.found[k].from && !replaced.found[k].via : replaced?.holds)));
  const goes = kept && replaced?.named ? await goneOf(replaced.named, kept.given, inNew, target === savedPath) : [];
  if (kept?.noRoom) {
    const going = kept.onlyOut.reduce((n, f) => n + (inIt.has(f.sha256) ? f.files : 0), 0);
    // (asked the first time any goes from the file it has been saved to: of another file, not asked before)
    kept = { ...kept, noRoom: { ...kept.noRoom, going }, wasGone: kept.wasGone && target === savedPath };
  }
  // (whatever it could not carry - a file of its own, or of a step's job - the file it replaces kept where it may hold it still)
  const lastHolds = (notKept.length > 0 || lost.length > 0) && holds;
  return { bytes, notKept, nowhere: lyingNowhere(state.fullModel ?? state.model).length, lastHolds, shut: (lastHolds && !!shut) || !!replaced?.shut, overHolds: inIt.size > 0 || !!replaced?.holds || goes.length > 0, appended, staged, pending, adds, whole: asWhole, ...(kept ? { jobs: kept } : {}) };
}

/** A PDF as Meno holds it (lib/pdf/reader), where it is what its SHA-256 says; one held damaged marked not had. */
async function pdfHeld(sha256: string): Promise<Uint8Array | null> {
  const data = await pdfBytes(sha256).catch(() => null);
  if (data && sha256Hex(data) === sha256) return data;
  if (data) markNotHad(sha256);
  return null;
}

/**
 * What Save says of the files a workspace has that it could not keep, each
 * named (`workspaceFile`'s `notKept`), and of its steps' job files it could
 * have from nowhere, counted (`jobFiles`), in one sentence - none where it
 * kept them all; and, where the file saved over was kept beside the new
 * one, as what (`kept`, its name) - the same words whichever it could not
 * keep.
 */
export function notKeptUnsaved(names: readonly string[], kept?: string | null, jobFiles = 0): Unsaved | null {
  const jobs = jobFilesNamed(jobFiles);
  const beside = kept ? { kept: keptAsSaid(kept) } : {};
  if (!names.length) {
    const said = jobFilesNotHadUnsaved(jobFiles);
    return said && { ...said, ...beside };
  }
  const all = jobs ? [...names, jobs] : names;
  const listed = all.length === 1 ? all[0] : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`;
  return { not: all.length === 1 ? `${listed} is not in the file: it could not be read` : `${listed} are not in the file: they could not be read`, ...beside };
}

/**
 * A workspace's texts read from its file, held as it was opened (lib/calc/
 * asks) - each with its words - and its pictures looked at: what could not
 * be read named (`missing`). A text that cannot be stays, without words,
 * and opens as one that could not be read (store/types `LostText`); a
 * picture stays where it lay, marked as not had (lib/doc/notHad) until it
 * is had again.
 */
export async function readKept(ws: Workspace): Promise<{ ws: Workspace; missing: string[] }> {
  const read = await Promise.all(ws.texts.map(async (t) => ({ ...t, text: t.text ?? (await heldOutput(t.sha256))?.text })));
  return {
    ws: { ...ws, texts: read },
    missing: [...read.filter((t) => t.text == null).map((t) => t.name), ...picturesNotHad(picturesIn(ws.drawn.pictures, ws.workflow?.steps))],
  };
}

/** Of a workspace's pictures, each image not to be had - each marked so, and named once. */
function picturesNotHad(pictures: readonly Pick<PictureItem, "sha256" | "name">[]): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const p of pictures) {
    if (seen.has(p.sha256)) continue;
    seen.add(p.sha256);
    // (read now, as it would be to be drawn: one its file holds damaged, or does not hold, is not had)
    if (pictureBytes(p.sha256)) continue;
    markNotHad(p.sha256);
    names.push(p.name);
  }
  return names;
}

/**
 * The files a workspace's JSON says it keeps, as it names them - each
 * output its molecules were read from, its texts, its PDFs and its
 * pictures: what its file's own list says of them where that list is
 * damaged or gone (lib/doc/menoFile `readMenoFile`); none where it does
 * not read.
 */
export function keptNamedIn(text: string): KeptName[] {
  const ws = readWorkspace(text);
  if (!ws) return [];
  const sources = sourcesOf([...(ws.drawn.molecules3d ?? []), ...(ws.workflow?.sets ?? []).flatMap((b) => b.collection ?? []), ...runMolecules(ws.workflow?.steps)]);
  const pictures = picturesIn(ws.drawn.pictures, ws.workflow?.steps);
  return [
    ...sources.map((s) => ({ sha256: s.sha256, name: s.name, ...(s.kind ? { kind: s.kind } : {}), media: "text/plain" })),
    ...ws.texts.map((t) => ({ sha256: t.sha256, name: t.name, media: "text/plain" })),
    ...ws.pdfs.map((p) => ({ sha256: p.sha256, name: p.name, media: "application/pdf" })),
    ...pictures.map((p) => ({ sha256: p.sha256, name: p.name, media: p.media })),
    ...pictures.flatMap((p) => (p.forSlides ? [{ sha256: p.forSlides, name: withEnding(p.name, "mov"), media: FILM_FOR_SLIDES }] : [])),
  ];
}

/** A workspace's JSON read, or null where `text` is not one this version reads. */
/** What a saved text is the text of, as a file says: a step's id, or a molecule's place - anything else, nothing. */
function textOfRead(v: unknown): { of?: TextOf } {
  const o = v as { step?: unknown; molecule?: unknown; jobs?: unknown; job?: unknown } | null | undefined;
  if (Number.isInteger(o?.step)) {
    // (a step's log of several jobs: their ids - as jobs are named - and the one shown, where they read)
    const jobs = Array.isArray(o!.jobs) && o!.jobs.length > 1 && o!.jobs.every((j) => typeof j === "string" && JOB.test(j)) ? (o!.jobs as string[]) : null;
    const job = jobs && Number.isInteger(o!.job) && (o!.job as number) >= 0 && (o!.job as number) < jobs.length ? (o!.job as number) : 0;
    return { of: { step: o!.step as number, ...(jobs ? { jobs, job } : {}) } };
  }
  if (Number.isInteger(o?.molecule) && (o!.molecule as number) >= 0) return { of: { molecule: o!.molecule as number } };
  return {};
}

export function readWorkspace(text: string): Workspace | null {
  const { value, left } = noting(() => readWorkspaceNoting(text));
  return value && anyLeftOut(left) ? { ...value, leftOut: left } : value;
}

function readWorkspaceNoting(text: string): Workspace | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  // (one saved in an earlier form brought to the form this Meno writes, before anything of it is read: lib/fileForms)
  const current = inCurrentForm(parsed, WORKSPACE);
  if ("problem" in current) return null;
  leftOut("earlier", current.unread ?? 0);
  // (and what an earlier form left unsaid of its centres' arrangements settled, by the chemistry it was drawn with: utils/arrangementsSettled)
  // (and first, the values it keeps of structures that version read otherwise said to be so: utils/valuesReadAnew)
  const { data: valued, held: readBefore } = valuesReadAnew(current.data, readDrawn);
  const { data: unmarked, taken: electronsTaken } = electronsSaid(arrangementsSettled(valued, readDrawn));
  const { data: said, lent: pairsTaken } = pairsSaid(unmarked);
  // (and last, its keys of small cages made those this Meno gives them: utils/tiesSettled)
  const data = tiesSettled(handsSettled(said, readDrawn), readDrawn);
  const r = data as {
    nextId?: unknown;
    style?: unknown;
    style3d?: unknown;
    aromaticEnabled?: unknown;
    aromaticRings?: unknown;
    texts?: unknown;
    textShown?: unknown;
    pdfs?: unknown;
    pdfShown?: unknown;
    structureMaps?: unknown;
    conversations?: unknown;
  };
  // (what is drawn read at the point of the style it was drawn in)
  const style = r.style != null ? acceptStyleChoice(r.style) : undefined;
  const given = readDrawn(data, style ? pointFor(styleOf(style).bondLengthPt) : POINT);
  if (!given) return null;
  // (one of an earlier form: an arrow's atom map of another arrow's structures, as a paste left it, set right - chem/mapsOpened)
  // (and of one: its arrows as long as their words drew them - utils/arrowsOpened)
  const long = data.arrowsDrawnOut === true ? arrowsAsDrawn(given, { style }) : given;
  const mapped = data.mapsOfEarlierForm === true ? mapsOfOwnArrows(long) : long;
  // (what its molecules in 3D and its maps say of their drawings said whole, where it was saved before they did: utils/drawnLink)
  const signed = signedAnew({ atoms: mapped.atoms, bonds: mapped.bonds }, mapped.molecules3d ?? [], mapped.arrows ?? []);
  const drawn = { ...mapped, ...(mapped.molecules3d ? { molecules3d: signed.molecules } : {}), ...(mapped.arrows ? { arrows: signed.arrows } : {}) };
  const rings: Record<string, boolean> = {};
  if (typeof r.aromaticRings === "object" && r.aromaticRings) {
    for (const [k, v] of Object.entries(r.aromaticRings)) if (typeof v === "boolean") rings[k] = v;
  }
  const read = readWorkflow(data);
  // (each set's members as the ids its molecules and pictures are given as the workspace opens: numbered from the first, in the order read)
  const places = placesRead(data);
  const asOpened = (m: Member): Member[] => {
    if ("structure" in m) return [m];
    // (one of a molecule or a picture not read is left out with it, and said)
    if ("molecule" in m) {
      const k = places.molecules3d.indexOf(m.molecule);
      return k < 0 ? (leftOut("member"), []) : [{ molecule: k + 1 }];
    }
    const k = places.pictures.indexOf(m.picture);
    return k < 0 ? (leftOut("member"), []) : [{ picture: k + 1 }];
  };
  // (a set saved with none - in a file of the first form - has them found from its frame as it opens: store/slices/modelSlice `openWorkspace`)
  // (and how its molecules were turned as it was laid out, by the same ids: none of one not read)
  const turnedAsOpened = (turned: NonNullable<WorkflowSet["turned"]>) => Object.fromEntries(Object.entries(turned).flatMap(([at, turn]) => (places.molecules3d.includes(Number(at)) ? [[places.molecules3d.indexOf(Number(at)) + 1, turn]] : [])));
  const workflow = read ? { ...read, sets: read.sets.map((b) => (b.members ? { ...b, members: b.members.flatMap(asOpened), ...(b.turned ? { turned: turnedAsOpened(b.turned) } : {}), ...(b.turnSaid ? { turnSaid: turnedAsOpened(b.turnSaid) } : {}) } : b)) } : read;
  const texts: SavedText[] = [];
  // (each text by its place in the file's list: the one shown is said by it - never another's, where one before it does not read)
  const textAt = new Map<number, number>();
  for (const [i, t] of (Array.isArray(r.texts) ? (r.texts as Partial<SavedText>[]) : []).entries()) {
    if (typeof t?.name !== "string" || typeof t.sha256 !== "string" || !SHA.test(t.sha256)) {
      leftOut("text");
      continue;
    }
    const at = t.at && Number.isFinite(t.at.x) && Number.isFinite(t.at.y) ? { at: { x: t.at.x, y: t.at.y } } : {};
    // (a molecule it is of, by its place in the file's list - as the molecules that read are placed; one that did not, of none, and said)
    const of = textOfRead(t.of).of;
    const ofMolecule = of && "molecule" in of ? places.molecules3d.indexOf(of.molecule) : null;
    if (t.of != null && (!of || ofMolecule === -1)) leftOut("textOf");
    const ofRead = of && ofMolecule == null ? { of } : ofMolecule != null && ofMolecule >= 0 ? { of: { molecule: ofMolecule } } : {};
    textAt.set(i, texts.length);
    texts.push({ name: t.name.slice(0, 260), sha256: t.sha256, ...(t.markdown === true ? { markdown: true as const } : {}), ...(t.crlf === true ? { crlf: true as const } : {}), ...at, ...(typeof t.point === "number" && t.point > 0 && Number.isFinite(t.point) ? { point: t.point } : {}), ...(t.reading === false ? { reading: false as const } : {}), ...(t.icon === true && at.at ? { icon: true as const } : {}), ...levelRead(t), ...ofRead });
  }
  const textShown = Number.isInteger(r.textShown) ? textAt.get(r.textShown as number) : undefined;
  const pdfsAt = readPdfsAt(r.pdfs);
  const pdfs = pdfsAt.map(({ pdf }) => pdf);
  const pdfShownAt = Number.isInteger(r.pdfShown) ? pdfsAt.findIndex(({ at }) => at === r.pdfShown) : -1;
  const pdfShown = pdfShownAt >= 0 && !!pdfs[pdfShownAt].reading;
  // (its atom maps between structures: one that does not read is left out, and said)
  const structureMaps = readStructureMaps(r.structureMaps);
  for (let k = 0; k < structureMaps.left; k++) leftOut("structureMap");
  // (and a step's questions handed to one: to it by its number as it opens - store/slices/modelSlice `openWorkspace` -, those that do not read counted out)
  const conversationsAt: number[] = [];
  const conversations = readConversations(r.conversations, () => leftOut("conversation"), (at) => conversationsAt.push(at));
  const placeRead = (place: number) => (conversationsAt.includes(place - 1) ? conversationsAt.indexOf(place - 1) + 1 : undefined);
  // (what a slide's steps name of its PDFs and texts, by the places of those that read)
  const slides = drawn.slides?.map((s) => slideReplaced(s, placedAgain({ pdf: pdfsAt.map((p) => p.at), text: [...textAt.keys()] })));
  const nextId = Number.isSafeInteger(r.nextId) && (r.nextId as number) >= 1 ? (r.nextId as number) : undefined;
  return {
    ...(current.data === parsed ? {} : { ofEarlierForm: true as const }),
    ...(electronsTaken.length ? { electronsTaken } : {}),
    ...(pairsTaken ? { pairsTaken } : {}),
    ...(readBefore ? { readBefore } : {}),
    drawn: slides ? { ...drawn, slides } : drawn,
    ...(nextId ? { nextId } : {}),
    ...(workflow ? { workflow: { ...workflow, sets: conversationsNumbered(workflow.sets, placeRead), steps: conversationsNumbered(workflow.steps, placeRead) } } : {}),
    ...(style !== undefined ? { style } : {}),
    ...(acceptWorkspace3d(r.style3d) ? { style3d: acceptWorkspace3d(r.style3d)! } : {}),
    aromaticEnabled: r.aromaticEnabled === true,
    aromaticRings: rings,
    texts,
    ...(textShown != null ? { textShown } : {}),
    pdfs,
    ...(pdfShown ? { pdfShown: pdfShownAt } : {}),
    ...(structureMaps.maps.length ? { structureMaps: structureMaps.maps } : {}),
    ...(conversations.length ? { conversations } : {}),
  };
}

const SHA = /^[0-9a-f]{64}$/;

/**
 * Why a workspace's JSON does not open, in words to follow "could not be
 * read:" - saved by a newer Meno, or none Meno reads - or null, where it
 * opens: asked before a tab is made for it, so that none is left empty.
 */
export function workspaceProblem(text: string): string | null {
  if (readWorkspace(text)) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return "it is not a workspace Meno reads";
  }
  const current = inCurrentForm(data, WORKSPACE);
  return "problem" in current ? current.problem : "it is not a workspace Meno reads";
}

/** Whether a file's name says it is a workspace. */
export const isWorkspaceFile = (name: string) => /\.meno$/i.test(name);

/** The workspace file a canvas stands for - saved to it, or opened from it - which Save writes; none, where it has none yet. */
export const ownFileOf = ({ savedPath }: { savedPath: string | null }): string | null => (savedPath && isWorkspaceFile(savedPath) ? savedPath : null);
