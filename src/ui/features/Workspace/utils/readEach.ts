/**
 * Files put on the page - dropped, pasted from the Finder or Explorer, or
 * opened - each read as what it is, one at a time (`readOne`), and what
 * structures' files bring put down (`putStructure`, `putAnswered`): the
 * reading behind hooks/useStructureEvents `openFilesAt`, off the page.
 */
import { isPictureName } from "../../../../lib/picture/image";
import { isMenoFile } from "../../../../lib/doc/menoFile";
import { kindOfFile } from "../../../../lib/calc/probe";
import { MARK_REACH, MENO_KINDS } from "../../../../lib/io/kinds";
import { startOfFile, textOfFile } from "../../../../lib/io/text";
import { isMarkdown } from "../../../../lib/text/isMarkdown";
import { styleOf } from "../../../../lib/chem/style";
import { editorModelOf, openedPlace, opensAsText, processFileContent, type ProcessedFileResult } from "./io";
import { NOT_SHOWN, whereToCome } from "../parts/needs";
import { toCome } from "../parts/registry";
import { readRecord } from "./copyPaste";
import { drawingOfFile } from "./drawingFiles";
import { putAndShown, putFileShown } from "./arrivalView";
import { putPdfs, putPictures } from "./putRows";
import { footOf, freeRoomFor, importedScheme, placeOpened, pointedFoot, pointedPlace, roomByItself } from "./freePlace";
import { style3dOf } from "../style3dOf";
import { asFrames } from "./asConformers";
import { bondedOtherwise, framesGroups, moleculeOf, type FramesAnswer, type ReadFile } from "./framesOfFiles";
import { holdPdfBytes } from "../../../../lib/pdf/reader";
import { pictureToAdd } from "./pictures";
import { heldEach } from "./heldEach";
import { askToOpenFiles, opensAsWorkspace } from "../../../layouts/commands";
import { leftOutSaid } from "./readNotes";
import { readKept, readWorkspace } from "./workspace";
import { centredAt, drawnInStyle } from "./copyPaste";
import { NO_OPENING, type Opening } from "./opening";
import { isBlankDocument, nothingOnPage, schemeOf } from "../document";
import type { Drawn, EditorState, Molecule3D } from "../store/types";

/** One file, read as what it is - as Open reads it - not yet on the page. */
export type FileRead =
  | { kind: "pdf"; file: File }
  | { kind: "picture"; file: File }
  | { kind: "workspace"; file: File }
  | { kind: "text"; file: File; head: string; text: string; markdown?: true }
  | { kind: "record"; name: string; drawn: Drawn; given?: true }
  | { kind: "structure"; name: string; result: ProcessedFileResult }
  | { kind: "failed"; name: string; error: unknown };

/**
 * One file read: a PDF or a picture, by its name or type, to be held; a
 * workspace's, by its bytes or what Meno reads it as, to open in a tab of
 * its own; a text Meno has no reader for, held as a text; Meno's own record
 * of a structure, or a drawing a plugin's reader gives of its file, taken as
 * that record is (./drawingFiles); else a structure's file or a
 * calculation's output, read by its reader (`path`, where Open said it is) -
 * or why it could not be.
 * `on`: the store of the workspace it is read for (./io `processFileContent`).
 */
export async function readOne(f: File, path?: string, on?: object): Promise<FileRead> {
  const { bytes, text: head } = await startOfFile(f, MARK_REACH);
  const kind = await kindOfFile(f.name, head, bytes);
  if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") return { kind: "pdf", file: f };
  if (isPictureName(f.name) || f.type === "image/png" || f.type === "image/jpeg") return { kind: "picture", file: f };
  // (the maintainer, 2026-10-12: a workspace file opened as Open opens it, in a tab of its own - not pasted in part)
  if (opensAsWorkspace(isMenoFile(new Uint8Array(await f.slice(0, 128).arrayBuffer())), kind?.id, MENO_KINDS.workspace.id)) return { kind: "workspace", file: f };
  if (!kind && opensAsText(f.name, head)) {
    const text = await textOfFile(f);
    const lost = await sheetsToCome();
    return lost ? { kind: "failed", name: f.name, error: lost } : { kind: "text", file: f, head, text, ...(isMarkdown(f.name) ? { markdown: true as const } : {}) };
  }
  // (a kind that is bytes: the file's bytes, never made a text)
  const text = kind?.bytes ? "" : await textOfFile(f);
  if (kind?.id === MENO_KINDS.record.id) {
    const drawn = readRecord(text);
    const lost = drawn?.sheets?.length ? await sheetsToCome() : null;
    if (lost) return { kind: "failed", name: f.name, error: lost };
    return drawn ? { kind: "record", name: f.name, drawn } : { kind: "failed", name: f.name, error: new Error(`${f.name} could not be read.`) };
  }
  try {
    if (kind?.drawing) return { kind: "record", name: f.name, drawn: await drawingOfFile(f.name, kind.bytes ? new Uint8Array(await f.arrayBuffer()) : text, kind, on), given: true };
    return { kind: "structure", name: f.name, result: await processFileContent(f.name, text, kind, path, on) };
  } catch (error) {
    return { kind: "failed", name: f.name, error };
  }
}

/** What draws and measures a text's sheet, waited for only where it is still to come (../parts/column): why it could not be had, or null. */
const sheetsToCome = async (): Promise<unknown> => (toCome("column") ? whereToCome("column").then(() => null, (why: unknown) => why) : null);

/** Why a file could not be read, naming it where its reader's words do not. */
export function failedSaid(name: string, error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  return said.includes(name) ? said : `${name}: ${said}`;
}

type Pt = { x: number; y: number };

/**
 * What a structure's file brings, added to the page as one step: at `at`
 * (dropped: ./freePlace `pointedPlace`), or in free space near it (`free`: opened - never into a
 * conversation's frame - or one of several files dropped or pasted there) - its arrow, "+" signs and molecules in 3D placed with its atoms.
 * `unpointed`: pasted with the pointer off the drawing, `at` the middle of the view: over nothing there (./freePlace `roomByItself`).
 */
export function putStructure(st: EditorState, result: ProcessedFileResult, at: Pt, free: false | "opened" | "dropped", unpointed = false): void {
  const drawingStyle = styleOf(st.docStyle);
  const style = style3dOf(st);
  const about = importedScheme(result, -result.centroid.x, -result.centroid.y, style);
  const place = free ? placeOpened(st, result, about, at, drawingStyle, free === "dropped") : (unpointed ? roomByItself : pointedPlace)(st, footOf(result, about, drawingStyle, style), at, drawingStyle);
  const dx = place.x - result.centroid.x;
  const dy = place.y - result.centroid.y;
  const shifted = { atoms: result.model.atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy })), bonds: result.model.bonds };
  // (put past the edge of a page wider than the view: the view goes to show it, eased - modelSlice `appendModel`)
  st.appendModel(editorModelOf(shifted), importedScheme(result, dx, dy, style, place), place);
}

/** A drawing opened, a record's or one read from a file: in free space near `at`, never on a shape or in one, nor in a conversation's frame (./freePlace `roomByItself`), selected, one step to undo - and seen, the view eased to it as little as shows it (./arrivalView): one a reader gave of its file (`given`), on a page with nothing on it, in the middle of the view, as a structure's file opened there is (store `fitAsOpened`). */
export function putOpened(store: { getState: () => EditorState }, drawn: Drawn, at: Pt, given = false): void {
  const st = store.getState();
  const whole = given && nothingOnPage(st.writing());
  const style = styleOf(st.docStyle);
  const put = () => st.pasteModel(centredAt(drawn, roomByItself(st, pointedFoot(st, drawnInStyle(centredAt(drawn, at), st.docStyle), at, style, true), at, style, [], drawn)), "add structure");
  if (!whole) return putAndShown(store, put);
  put();
  store.getState().fitAsOpened();
  store.getState().viewWithStep();
}

/**
 * What the structure's file a canvas is opened with holds: where its document starts, about the page's middle - nothing to undo, nothing
 * unsaved - or, on a canvas drawn on as it was read, added beside that, one step to undo.
 */
export function openStructure(st: EditorState, result: ProcessedFileResult): void {
  const { add, dx, dy } = openedPlace(isBlankDocument(st.writing()), st.model.atoms, result);
  const shifted = { atoms: result.model.atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy })), bonds: result.model.bonds };
  const scheme = importedScheme(result, dx, dy, style3dOf(st));
  const at = { x: result.centroid.x + dx, y: result.centroid.y + dy };
  if (add) return st.appendModel(editorModelOf(shifted), scheme, at);
  st.openModel(editorModelOf(shifted), scheme);
  st.fitAsOpened(at);
}

/**
 * A workspace's file opened, `saved` its JSON, as all there is on the page: where its document starts (`start`) - nothing to undo,
 * nothing unsaved -, else one step. Its texts and pictures are read from its file, held as it was opened. What is to be said of what
 * of it could not be read, if anything; thrown, where it reads as no workspace.
 */
export async function openSaved(store: { getState: () => EditorState }, saved: string, start: boolean): Promise<string | null> {
  const read = readWorkspace(saved);
  if (!read) throw new Error("The workspace could not be read.");
  const { ws, missing } = await readKept(read);
  // (the parts that draw a text or a PDF of it, its workflow and its slides, waited for only where they are still to come: nothing of it is seen later than the rest)
  if (toCome("column") && (ws.texts.length || ws.pdfs.some((p) => p.reading))) await whereToCome("column", start ? NOT_SHOWN : undefined);
  if (toCome("workflow") && (ws.workflow?.sets.length || ws.workflow?.steps.length)) await whereToCome("workflow", start ? NOT_SHOWN : undefined);
  if (toCome("presenting") && ws.drawn.slides?.length) await whereToCome("presenting", start ? NOT_SHOWN : undefined);
  store.getState().openWorkspace(ws, start);
  // (and what its file held that could not be read, left out: said now, and on every save)
  return [missing.length ? `${missing.join(", ")} could not be read from the workspace.` : null, leftOutSaid(ws.leftOut)].filter(Boolean).join(" ") || null;
}

/** Meno's own record of a structure a canvas is opened with - one from an Office document - as it is: where its document starts, seen whole in the middle of the view, wherever on its page it was drawn. */
export function openRecorded(store: { getState: () => EditorState }, record: Drawn): void {
  store.getState().openModel(record, schemeOf(record));
  store.getState().keepFit();
}

/** The drawing a reader gave of the file a canvas is opened with: where its document starts, as a structure's file is (store `openModel`) - nothing to undo, nothing unsaved -, in the workspace's style, its middle at the page's, seen as that is (store `fitAsOpened`); on a canvas drawn on as it was read, put beside that (`putOpened`). */
export function openGiven(store: { getState: () => EditorState }, drawn: Drawn): void {
  const st = store.getState();
  const middle = { x: 0, y: 0 };
  if (!isBlankDocument(st.writing())) return putOpened(store, drawn, middle, true);
  const placed = drawnInStyle(centredAt(drawn, middle), st.docStyle);
  st.openModel(placed, { ...schemeOf(placed), pictures: (placed.pictures ?? []).map(({ id: _id, ...p }) => p) });
  store.getState().fitAsOpened();
}

/**
 * The files of a drop or a paste that can be one molecule's frames, put
 * down as the chemist answered (utils/framesOfFiles): each group's files a
 * molecule each (`each`), or each group one molecule of their frames in the
 * files' name order (`frames`, utils/asConformers `asFrames`) - all side by
 * side, in free space from `at`, as ONE step to undo.
 */
export function putAnswered(st: EditorState, groups: readonly (readonly ReadFile[])[], answer: FramesAnswer, at: Pt): void {
  const placed = (f: ReadFile) => ({ ...(moleculeOf(f) as Omit<Molecule3D, "id" | "at">), id: 0, at: { x: 0, y: 0 } }) as Molecule3D;
  const molecules =
    answer === "each"
      ? groups.flatMap((g) => g.flatMap((f) => (moleculeOf(f) ? [moleculeOf(f)!] : [])))
      : groups.map((g) => {
          // (one molecule now: its first frame shown, no file's own caption or frame told)
          const { id: _id, at: _at, frame: _frame, caption: _caption, ...m } = asFrames(g.map((f) => ({ name: f.name, molecule: placed(f) }))) as Molecule3D & { frame?: number; caption?: string };
          return m;
        });
  if (!molecules.length) return;
  const result: ProcessedFileResult = { model: { atoms: [], bonds: [] } as unknown as ProcessedFileResult["model"], centroid: { x: 0, y: 0 }, molecules3d: molecules };
  const style = style3dOf(st);
  const place = placeOpened(st, result, importedScheme(result, 0, 0, style, { x: 0, y: 0 }, true), at, styleOf(st.docStyle), true);
  st.appendModel(editorModelOf(result.model), importedScheme(result, place.x, place.y, style, place, true), place);
}

type Text = Extract<FileRead, { kind: "text" }>;

/**
 * Several files, each put down (`readOne` read them) - all that lands without
 * a question as ONE step to undo (store `asOneStep`): PDFs, pictures and
 * texts each in a row where they were dropped, clear of what lies there
 * (`texts`, as the canvas holds them); workspaces each in a tab of its own (or as `workspaces` opens them);
 * a record's drawing and a structure's file each in free space from `at`,
 * one beside the other. Those that cannot be read named together
 * (`failed`, none where all were), keeping none of the rest off the page.
 * The files that can be one molecule's frames (utils/framesOfFiles) wait
 * for the question's answer (`ask`, given those of them bonded otherwise): none - the question let go - and none
 * of them is put down. `unpointed`: pasted with the pointer off the drawing,
 * `at` the middle of the view: each over nothing there. `opening`: that they are opened, not pasted (./opening). Whether anything was.
 */
export async function putSeveral(
  get: () => EditorState,
  reads: readonly FileRead[],
  at: Pt,
  to: { texts: (texts: Text[]) => void; failed: (failed: string[]) => void; ask: (groups: number[][], otherwise: string[]) => Promise<FramesAnswer | null>; unpointed?: boolean; workspaces?: (files: File[]) => void | Promise<void>; opening?: Opening },
): Promise<boolean> {
  const failed: string[] = [];
  const of = <K extends FileRead["kind"]>(kind: K) => reads.filter((r): r is Extract<FileRead, { kind: K }> => r.kind === kind);
  // PDFs held, and pictures - one refused, named with why - before anything is put down: what lands, lands as one step
  const pdfs = of("pdf");
  const heldPdfs = pdfs.length ? await heldEach(pdfs.map((r) => r.file), async (g) => ({ name: g.name, ...(await holdPdfBytes(new Uint8Array(await g.arrayBuffer()))) })) : null;
  if (heldPdfs?.refused) failed.push(heldPdfs.refused);
  const images = await Promise.all(of("picture").map(async (r) => ({ name: r.file.name, picture: await pictureToAdd(r.file.name, new Uint8Array(await r.file.arrayBuffer())).catch(() => null) })));
  for (const h of images) if (!h.picture) failed.push(`${h.name} is not a PNG or JPEG picture Meno can show.`);
  const pictures = images.flatMap((h) => (h.picture ? [h.picture] : []));
  // workspace files: opened as Open opens them - each in a tab of its own (the maintainer, 2026-10-12)
  const workspaces = of("workspace");
  if (workspaces.length) await (to.workspaces ?? askToOpenFiles)(workspaces.map((r) => r.file));
  for (const r of of("failed")) failed.push(failedSaid(r.name, r.error));
  const texts = of("text");
  const records = of("record");
  const structures = of("structure");
  const { groups, alone } = framesGroups(structures);
  // what lands on the page without a question: one act of the chemist, one step to undo
  const { put: opened } = to.opening ?? NO_OPENING;
  opened(() => get().asOneStep("add files", () => {
    // PDFs and pictures put on the page where they were dropped (docs/PDF.md)
    if (heldPdfs?.held.length) putPdfs({ getState: get }, heldPdfs.held, at, to.unpointed);
    if (pictures.length) putPictures({ getState: get }, pictures, at, to.unpointed);
    // texts: held in the workspace, their sheets in a row where they were dropped
    if (texts.length) to.texts(texts);
    // records: what each holds, in free space from the drop, selected
    for (const r of records) {
      const st = get();
      const style = styleOf(st.docStyle);
      const foot = pointedFoot(st, drawnInStyle(centredAt(r.drawn, at), st.docStyle), at, style, to.unpointed);
      const place = to.unpointed ? roomByItself(st, foot, at, style, [], r.drawn) : freeRoomFor(st, foot, at, style, [at]);
      const put = () => st.pasteModel(centredAt(r.drawn, place), "add structure");
      // (one a reader gave of its file: shown where it was dropped too, as a structure's file is; pasted where nobody pointed, any)
      if (place === at && !r.given && !to.unpointed) put();
      else (r.given ? putFileShown : putAndShown)({ getState: get }, put);
    }
    // structures' files that are no group: each in free space, one beside the other
    for (const k of alone) putStructure(get(), structures[k].result, at, to.unpointed ? false : "dropped", to.unpointed);
  }));
  const put = !!heldPdfs?.held.length || pictures.length > 0 || workspaces.length > 0 || texts.length > 0 || records.length > 0 || alone.length > 0;
  to.failed(failed);
  // those that can be one molecule's frames: asked about, and put down as answered - its own step
  if (!groups.length) return put;
  const answer = await to.ask(groups, bondedOtherwise(structures, groups));
  if (!answer) return put;
  opened(() => putAnswered(get(), groups.map((g) => g.map((k) => structures[k])), answer, at));
  return true;
}
