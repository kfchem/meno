import { holdPdfBytes } from "../../../../lib/pdf/reader";
import { onMake3dButton } from "../components/make3dButton";
import { pictureToAdd } from "../utils/pictures";
import * as THREE from "three";
import { pageAt } from "../utils/page";
import { useEffect, useRef, useState } from "react";
import { holdOpening, openingOf, takeOpening, useEditorStore } from "../store";
import { DOUBLE_CLICK_MS } from "../constants";
import { endsDrag, movePress, startPress, type Press } from "../utils/press";
import { processFileContent } from "../utils/io";
import { schemeOf } from "../document";
import { structureInDrop } from "../chem/fromClipboard";
import { putPointed } from "../utils/arrivalView";
import { putPdfs, putPictures, putSheets } from "../utils/putRows";
import { isWorkspaceFile } from "../utils/workspace";
import { openWorkspacesFrom } from "../../../../lib/clipboard";
import { askToOpenFiles } from "../../../layouts/commands";
import type { Drawn } from "../store/types";
import type { DropZone, Dropped } from "../../../../lib/drop";

import { readRecord } from "../utils/copyPaste";
import { kindOf, MARK_REACH, MENO_KINDS, type Kind } from "../../../../lib/io/kinds";
import { startOfFile } from "../../../../lib/io/text";
import { NotRead } from "../../../../lib/calc/found";
import { kindOfFile } from "../../../../lib/calc/probe";
import { sayNoneTold, workspaceIn } from "../../../views/openFile";
import { anyKindById } from "../../../../lib/calc/catalog";
import { addsToSelection } from "../../../../lib/doc/shortcuts";
import { atomLitAt } from "../utils/labelHits";
import { drawingOfFile } from "../utils/drawingFiles";
import { NO_OPENING, openingOn, type Opening } from "../utils/opening";
import { openGiven, openSaved, openStructure, putOpened, putSeveral, putStructure, readOne, type FileRead } from "../utils/readEach";
import { framesAskWords, type FramesAnswer } from "../utils/framesOfFiles";
import { heldEach } from "../utils/heldEach";


/** What failed to come in, as the canvas says it: and, where no plugin added reads it, the plugins a catalogue suggests, and how to read it again once one is added. */
export type ImportError = { text: string; suggest?: readonly string[]; again?: () => void };

export function useStructureEvents(
  initialPayload?: string,
  initialFilename?: string,
  /** The payload is a file opened by its name - not a document's object - which Save As then suggests. */
  openedFile?: boolean,
  /** What the payload is, where whoever opened it said (lib/io/kinds); otherwise told here. */
  initialKind?: string,
  /** Where the file opened is, where Open said: a workspace's is where Save writes it back. */
  initialPath?: string,
  /** Whether a workspace's file put on it takes the place of all there is, as on a page with no tabs; else it is opened as Open opens it. */
  inPlace = false,
  /** Whether the canvas is a structure's of an Office document, which is saved to the document as it changes: nothing is only opened on it. */
  ofDocument = false,
) {
  const store = useEditorStore();

  // Refs
  const camRef = useRef<THREE.OrthographicCamera | THREE.PerspectiveCamera | null>(null);
  const domRef = useRef<HTMLCanvasElement | null>(null);
  // The press the next click ends, and whether it has travelled (utils/press)
  const pressRef = useRef<Press | null>(null);
  // Where the pointer is over the drawing, in the window; null off it
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  // Last import failure, shown in the canvas until dismissed or replaced:
  // where no plugin added reads the file, with the plugins that would - here,
  // or on offer online - each to add, and the file read again once one is.
  const [importError, setImportError] = useState<ImportError | null>(null);
  // (a drop being read: where it was dropped, in the window's pixels - marked there until what it brings is placed, or fails)
  const [dropping, setDropping] = useState<{ x: number; y: number; key: number } | null>(null);
  // (something dragged over the drawing, until it leaves or is dropped: the empty page's line steps aside for it)
  const [draggedOver, setDraggedOver] = useState(false);
  // (whether what the tab was opened with is in, or has failed: until then its page is not empty, only waiting for it)
  const [opened, setOpened] = useState(!initialPayload);
  const reportImportError = (what: string, err: unknown, again?: () => void) => {
    console.warn(`${what} import failed`, err);
    const text = err instanceof Error ? err.message : String(err);
    setImportError(err instanceof NotRead && err.suggest.length && again ? { text, suggest: err.suggest, again } : { text });
  };

  // Helper: Client to World conversion
  const clientToWorld = (clientX: number, clientY: number) => {
    if (!camRef.current || !domRef.current)
      return null as { x: number; y: number } | null;
    const rect = domRef.current.getBoundingClientRect();
    const v = new THREE.Vector3(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
      0,
    );
    const p = pageAt(v.x, v.y, camRef.current);
    return { x: p.x, y: p.y };
  };

  // Effect: Initial Payload
  useEffect(() => {
    const done = () => setOpened(true);
    // One import per store: this effect runs twice under StrictMode, and
    // again when the canvas is made again after it failed (ui/layouts/
    // ErrorBoundary) - importing twice would leave two undo steps for a
    // single file, or put the file back over everything done since. Made
    // again, the canvas waits for the one taking it, if that is still at it.
    if (!takeOpening(store)) {
      const taking = openingOf(store);
      if (taking) void taking.then(done, done);
      else done();
      return;
    }
    const taking = (async () => {
      if (!initialPayload) {
        // (a canvas opened for a text: Save suggests its name, beside it)
        if (openedFile && initialFilename) store.getState().markOpenedOver(initialPath ?? initialFilename);
        return;
      }
      // what it is, as whoever opened it said (lib/io/kinds) - or told now
      const kind = (initialKind ? anyKindById(initialKind) : undefined) ?? kindOf(initialFilename ?? "", initialPayload);
      // A workspace file, as it was saved
      if (kind?.id === MENO_KINDS.workspace.id) {
        const said = await openSaved(store, initialPayload, true);
        if (said) reportImportError("initial payload", new Error(said));
        // (opened from its own file, it is saved back to it; else Save asks where)
        if (openedFile && initialPath && isWorkspaceFile(initialPath)) store.getState().markSavedAs(initialPath);
        else if (openedFile && initialFilename) store.getState().markOpenedOver(initialPath ?? initialFilename);
        return;
      }
      // Meno's own record of a structure - one from a document (lib/ole) - taken as it is
      if (kind?.id === MENO_KINDS.record.id) {
        const record = readRecord(initialPayload);
        if (record) store.getState().openModel(record, schemeOf(record));
        else reportImportError("initial payload", new Error("The structure could not be read."));
        return;
      }
      await openPayload(kind);
    })();
    holdOpening(store, taking);
    // (a throw in the opening is said, as any file that could not be read is - and logged)
    void taking.then(done, (e) => {
      reportImportError("initial payload", e);
      done();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The file the tab was opened with, read as its kind - again, once a plugin that reads it is added.
  const openPayload = async (kind: Kind | null) => {
      if (!initialPayload) return;
      try {
        // (a drawing its reader gives: where the document starts, as a structure's below)
        if (kind?.drawing) {
          openGiven(store, await drawingOfFile(initialFilename || "", initialPayload, kind, store));
          if (openedFile && initialFilename) store.getState().markOpenedOver(initialPath ?? initialFilename);
          setImportError(null);
          return;
        }
        const result = await processFileContent(
          initialFilename || "",
          initialPayload,
          kind,
          initialPath,
          store,
        );
        openStructure(store.getState(), result);
        if (openedFile && initialFilename) store.getState().markOpenedOver(initialPath ?? initialFilename);
        setImportError(null);
      } catch (e) {
        reportImportError("initial payload", e, () => void openPayload(kind && (anyKindById(kind.id) ?? kind)));
      }
  };

  // Event Handlers

  const handleDoubleClick = (e: any) => {
    try {
      (e as any).stopPropagation?.();
    } catch {}
    if (!camRef.current || !domRef.current) return;
    // (twice on a molecule in 3D: nothing drawn on the page under it - nor on a mark, put back by it, nor on a measurement's value)
    if (store.getState().hovered3d || store.getState().hoveredMark || store.getState().hoveredMeasure3d) return;
    // (nor while a step's atoms are chosen: each click takes an atom or lets it go)
    if (store.getState().choosingAtoms) return;
    // (Ctrl or ⌘, or Shift, clicked twice: the selection's, not a bond drawn - and Option or Alt: each click drew its own, Atoms2D)
    if (addsToSelection(e) || e.shiftKey || e.altKey) return;
    const stNow = store.getState();
    const nowMs =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    if (stNow.suppressDblClickUntil && nowMs < stNow.suppressDblClickUntil)
      return;
    if (stNow.extend.active) return;

    const rect = domRef.current.getBoundingClientRect();
    const ndc = new THREE.Vector3(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -(((e.clientY - rect.top) / rect.height) * 2 - 1),
      0,
    );
    ndc.copy(pageAt(ndc.x, ndc.y, camRef.current));

    const st = store.getState();
    // (twice on a text's sheet, nothing drawn over it: read in the column - docs/PDF.md, *A text*)
    if (st.hoveredText != null && st.hovered.atomId == null && st.hovered.bondId == null && st.hoveredPicture == null && st.texts.some((t) => t.id === st.hoveredText && t.at)) {
      st.readText(st.hoveredText);
      return;
    }
    // (twice on a PDF, nothing drawn over it: read in the column - docs/PDF.md)
    const overPdf = st.hoveredPdf != null && st.hovered.atomId == null && st.hovered.bondId == null;
    if (overPdf && st.hoveredArrow == null && st.hoveredPlus == null && st.hoveredCaption == null) {
      st.readPdf(st.hoveredPdf!);
      return;
    }
    const atoms = st.model.atoms;
    const hoveredAtomId = st.hovered.atomId;
    if (hoveredAtomId != null) {
      const base = atoms.find((a) => a.id === hoveredAtomId);
      if (base) {
        // A double-click slower than the drawing's own reckoning of one
        // (the system's double-click time can be set longer) may find its
        // first click already editing this atom's label, nothing typed yet:
        // it was a double-click, so that edit is taken back.
        const edit = st.labelEdit;
        if (
          edit.active &&
          edit.atomId === base.id &&
          edit.opened &&
          nowMs - edit.opened.at < 2 * DOUBLE_CLICK_MS &&
          edit.value === edit.opened.value
        ) {
          st.cancelLabelEdit();
        }
        // (one bond where there is room, toward the pointer where the atom has no bond yet: the store's `bondOut`)
        st.bondOut(base.id, { x: ndc.x, y: ndc.y });
        return;
      }
    }
    // (on empty space, two clicks begin a chain: Selection2D)
  };

  const handleWrapperMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (pressRef.current && (e.buttons & 1) !== 0)
      pressRef.current = movePress(pressRef.current, e.clientX, e.clientY);
    const st = store.getState();
    // Over a button or a card, nothing on the drawing is under the pointer,
    // whatever is drawn beneath it: a key pressed there must not reach it.
    if (e.target !== domRef.current) {
      pointerRef.current = null;
      st.clearAtomHover();
      return;
    }
    pointerRef.current = { x: e.clientX, y: e.clientY };
    // A molecule in 3D stands over the page: what is drawn under it is not
    // under the pointer.
    if (st.hovered3d) {
      st.clearAtomHover();
      return;
    }
    const p = clientToWorld(e.clientX, e.clientY);
    if (!p) return;
    // (nor under the selection's 3D button, which takes the pointer over all of itself: components/make3dButton)
    if (onMake3dButton(store, p)) {
      st.clearAtomHover();
      st.clearBondHover();
      return;
    }
    // (or on a label's other letters: the H of HO is the O - utils/labelHits)
    const id = atomLitAt(store, p);
    if (id != null) st.setHoveredFromId(id);
    else st.clearAtomHover();
  };

  const handleWrapperMouseLeave = () => {
    pointerRef.current = null;
    try {
      store.getState().clearAtomHover();
      store.getState().clearBondHover();
    } catch {}
  };

  const handleWrapperClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // The end of a drag - a bond or a chain drawn, an atom moved, the view
    // panned - edits nothing, wherever it lets go: on the atom it has just
    // drawn, say.
    const press = pressRef.current;
    pressRef.current = null;
    if (endsDrag(press, e.clientX, e.clientY)) return;
    // (a step's atoms being chosen: a click on one takes it, or lets it go - and does nothing else)
    const choosing = store.getState();
    if (choosing.choosingAtoms && choosing.hovered.atomId != null) return void choosing.chooseAtom(choosing.hovered.atomId);
    // A click with Ctrl (⌘) or Shift works the selection, and edits nothing
    if (addsToSelection(e) || e.shiftKey) return;
    // (nor one on a charge, an R or S, an E or Z: the mark's, taken hold of to be moved)
    if (store.getState().hoveredMark) return;
    // A click on nothing lets the selection go (not the end of a turn of it)
    const stClick = store.getState();
    const nowClick =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    // (the click that ends a gesture - a long press let go, a box drawn, a
    // turn - is held off as it comes: it lets nothing go)
    const heldOff =
      !!stClick.suppressDblClickUntil && nowClick < stClick.suppressDblClickUntil;
    if (
      e.target === domRef.current &&
      stClick.hovered.atomId == null &&
      stClick.hovered.bondId == null &&
      // (a click on a text's sheet, or on a PDF, selects it: not a click on nothing)
      stClick.hoveredText == null &&
      stClick.hoveredPdf == null &&
      !heldOff
    )
      stClick.letSelGo();
  };

  // What is being dragged is read as it comes over the drawing: by the time
  // it is dropped, Word or PowerPoint may already have taken it back (on a
  // Mac, the drag pasteboard is emptied as the drag ends).
  const dropReading = useRef<Promise<Drawn | null> | null>(null);
  // The drawing as a drop zone (lib/drop): it takes files and whatever
  // else is dragged to it, and reads the latter as it comes - but nothing
  // while a talk is given, which edits nothing on the page (the talk's
  // layer lies within the drawing's place, and a drop there would)
  const dropZone: DropZone = {
    takes: () => store.getState().presenting == null,
    enter: (drag) => {
      setDraggedOver(true);
      // (a file from the Finder or Explorer is read when dropped, as ever)
      if (dropReading.current || drag.files) return;
      dropReading.current = structureInDrop().catch(() => null);
    },
    // off the drawing: the drag may end anywhere now
    leave: () => {
      setDraggedOver(false);
      dropReading.current = null;
    },
    drop: (d) => {
      setDraggedOver(false);
      void dropAppend(d);
    },
  };

  const dropAppend = async (drop: Dropped) => {
    const { x, y } = drop;
    let { files } = drop;
    // (a workspace file dragged from the Finder: opened by its path, to be saved back to it - where Meno is told it)
    if (files.some((g) => isWorkspaceFile(g.name)) && (await openWorkspacesFrom("drag"))) {
      files = files.filter((g) => !isWorkspaceFile(g.name));
      if (!files.length) return;
    }
    const reading = dropReading.current;
    dropReading.current = null;
    const key = performance.now();
    setDropping({ x, y, key });
    // (the mark painted before what is dropped is read: a large file's reading may hold the page a while)
    await new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done, 0)));
    try {
      await readDrop(drop, files, reading);
    } finally {
      setDropping((d) => (d?.key === key ? null : d));
    }
  };

  const readDrop = async (drop: Dropped, files: File[], reading: Promise<Drawn | null> | null) => {
    const { x, y } = drop;
    const at = clientToWorld(x, y) || { x: 0, y: 0 };
    // What each file dropped is, from its start (lib/io/kinds): nothing need be
    // read of a large picture to know it is none of Meno's kinds
    const kinds = await Promise.all(files.map(async (f) => {
      const start = await startOfFile(f, MARK_REACH);
      return kindOfFile(f.name, start.text, start.bytes);
    }));
    // None of them: a picture or an object dragged out of Word or
    // PowerPoint, perhaps, whose structure goes where it was dropped,
    // selected - as a paste would
    if (!kinds.some(Boolean)) {
      // (read again if nothing was to be had as it came: a program may
      // hand over what it drags only once it is dropped)
      const found =
        (reading && (await reading.catch(() => null))) || (await structureInDrop().catch(() => null));
      if (found?.atoms.length || found?.molecules3d?.length) {
        putPointed(store, found, at, "add structure");
        setImportError(null);
        return;
      }
    }
    if (!files.length) return;
    await openFilesAt(files, at, () => void dropAppend(drop), { asked: { x, y } });
  };

  // The question asked of several files that can be one molecule's frames, while it is asked (utils/framesOfFiles):
  // where - in the window's pixels: the drop's, or the pointer's for a paste - its words, and its answer, or none
  const [framesAsked, setFramesAsked] = useState<{ at: { x: number; y: number } | null; words: ReturnType<typeof framesAskWords>; answer: (a: FramesAnswer | null) => void } | null>(null);
  const framesAnswer = useRef<((a: FramesAnswer | null) => void) | null>(null);
  /** Asked once for a drop or a paste; another asked meanwhile lets the one before go, nothing of it put down. */
  const askFrames = (groups: number[][], otherwise: string[], at: { x: number; y: number } | null) =>
    new Promise<FramesAnswer | null>((done) => {
      framesAnswer.current?.(null);
      const answer = (a: FramesAnswer | null) => {
        if (framesAnswer.current !== answer) return;
        framesAnswer.current = null;
        setFramesAsked(null);
        done(a);
      };
      framesAnswer.current = answer;
      // (the mark of a drop being read gives way to the question: what was dropped is read)
      setDropping(null);
      setFramesAsked({ at, words: framesAskWords(groups, otherwise), answer });
    });

  /**
   * Files put on the page at `at`, dropped or pasted - copied in the Finder
   * or Explorer - or opened: each read as Open reads it (utils/readEach
   * `readOne`). PDFs and pictures held and laid there; a record's drawing, a
   * text's sheet, or a structure read from its file, there, selected; a
   * workspace file opened as Open opens it, in a tab of its own. Opened
   * (`free`), a structure's file goes in free space near `at` rather than
   * over what is drawn there, and its path - where Open said it is - goes
   * with a calculation's output read from it. Several, each is put down,
   * one beside the other in free space from `at`; and where two or more
   * were read as molecules in 3D with the same atoms in the same order,
   * Meno asks - every time - whether they are each a molecule of its own,
   * or the frames of one molecule (utils/framesOfFiles), at `asked`, where
   * they were dropped, or where the pointer is. Pasted with the pointer off
   * the drawing (`unpointed`), `at` is the middle of the view, and none lies
   * over anything there (utils/freePlace `roomByItself`). On an empty page
   * what is opened or dropped is nothing unsaved (utils/opening) - `opening`,
   * that of several opened one after another; what is `pasted` is a change.
   */
  const openFilesAt = async (files: File[], at: { x: number; y: number }, again?: () => void, opened?: { path?: string; free?: boolean; unpointed?: boolean; asked?: { x: number; y: number }; pasted?: boolean; opening?: Opening }): Promise<boolean> => {
    if (!files.length) return false;
    const opening = opened?.pasted ? NO_OPENING : (opened?.opening ?? openingHere());
    if (files.length === 1) return openOneAt(await readOne(files[0], opened?.path, store), at, again, opened?.free, opened?.unpointed, opening);
    return openSeveralAt(await Promise.all(files.map((f) => readOne(f, opened?.path, store))), at, again, opened?.asked ?? pointerRef.current, opened?.unpointed, opening);
  };
  /** An opening begun here (utils/opening) - none on a document's page, which is saved to the document as it changes. */
  const openingHere = (): Opening => (ofDocument ? NO_OPENING : openingOn(store));

  /** Workspaces' files opened as Open opens them; on a page with no tabs (`inPlace`) the first in place of all there is, one step to undo. */
  const openWorkspaces = async (files: File[]): Promise<void> => {
    if (!inPlace) return askToOpenFiles(files);
    const [file, ...others] = files;
    try {
      const said = await openSaved(store, workspaceIn(file.name, new Uint8Array(await file.arrayBuffer())) ?? "", false);
      store.getState().markOpenedOver(file.name);
      store.getState().requestFit();
      const notOpened = others.length ? `One workspace is open here at a time: ${others.map((f) => f.name).join(", ")} was not opened.` : null;
      if (said || notOpened) reportImportError("append", new Error([said, notOpened].filter(Boolean).join(" ")));
    } catch (e) {
      reportImportError("append", e);
    }
  };

  /** One file, as Open puts it: alone, it is said why it could not be read - and where a plugin added would read it, with those that would. */
  const openOneAt = async (read: FileRead, at: { x: number; y: number }, again?: () => void, free?: boolean, unpointed = false, opening = NO_OPENING): Promise<boolean> => {
    // PDFs: held, and put on the page where they were dropped (docs/PDF.md)
    if (read.kind === "pdf") {
      // (held where it can be: refused, named with why)
      const { held, refused } = await heldEach([read.file], async (g) => ({ name: g.name, ...(await holdPdfBytes(new Uint8Array(await g.arrayBuffer()))) }));
      if (held.length) opening.put(() => putPdfs(store, held, at, unpointed));
      if (refused) reportImportError("append", new Error(refused));
      else setImportError(null);
      return held.length > 0;
    }
    // pictures: held, and put on the page where they were dropped (docs/PDF.md, *A picture*)
    if (read.kind === "picture") {
      try {
        const held = await pictureToAdd(read.file.name, new Uint8Array(await read.file.arrayBuffer()));
        if (!held) throw new Error(`${read.file.name} is not a PNG or JPEG picture Meno can show.`);
        opening.put(() => putPictures(store, [held], at, unpointed));
        setImportError(null);
      } catch (e) {
        reportImportError("append", e);
        return false;
      }
      return true;
    }
    // a workspace file: opened as Open opens it - in a tab of its own - not pasted in part (the maintainer, 2026-10-12)
    if (read.kind === "workspace") {
      setImportError(null);
      await openWorkspaces([read.file]);
      return true;
    }
    // a text: held in the workspace, its sheet on the page where it was dropped - or clear of what lies there -, shown in its column
    if (read.kind === "text") {
      opening.put(() => putTexts([read], at, again, free, unpointed));
      return true;
    }
    // a record dropped: what it holds, beside what is drawn, selected
    if (read.kind === "record") {
      // (opened rather than dropped: in free space near the middle of the view, never in a conversation's frame)
      opening.put(() => (free ? putOpened(store, read.drawn, at, read.given) : putPointed(store, read.drawn, at, "add structure", read.given, unpointed)));
      setImportError(null);
      return true;
    }
    if (read.kind === "failed") {
      reportImportError("append", read.error, again);
      return false;
    }
    try {
      // (opened rather than dropped: in free space near the middle of the view)
      opening.put(() => putStructure(store.getState(), read.result, at, free ? "opened" : false, unpointed));
      setImportError(null);
      return true;
    } catch (err) {
      reportImportError("append", err, again);
      return false;
    }
  };

  /** Texts held in the workspace, their sheets on the page about `at`, in clear room there (utils/putRows `putSheets`; `opened`: `at` the middle of the view), the last shown in its column - and said where no plugin added tells what they are. */
  const putTexts = (texts: Extract<FileRead, { kind: "text" }>[], at: { x: number; y: number }, again?: () => void, opened = false, unpointed = false) => {
    if (!texts.length) return;
    const held = texts.map((t) => ({ name: t.file.name, text: t.text, ...(t.markdown ? { markdown: true as const } : {}) }));
    putSheets(store, held, at, opened, unpointed);
    setImportError(null);
    // (nothing told them, and the plugins online not listed: said, with the button that lists them - and read again, where one tells them then)
    const headOf = (name: string) => texts.find((t) => t.file.name === name)?.head ?? "";
    if (again) sayNoneTold(texts.map((t) => t.file.name), again, async (name) => {
      const file = texts.find((t) => t.file.name === name)?.file;
      return kindOfFile(name, headOf(name), file && (await startOfFile(file, MARK_REACH)).bytes);
    }, headOf, store);
  };

  /** Several files, each put down (utils/readEach `putSeveral`): those that cannot be read named on one card; those that can be one molecule's frames asked about. */
  const openSeveralAt = (reads: FileRead[], at: { x: number; y: number }, again: (() => void) | undefined, askedAt: { x: number; y: number } | null, unpointed = false, opening = NO_OPENING): Promise<boolean> =>
    putSeveral(store.getState, reads, at, {
      // (read again, where a plugin added tells what they are: those texts alone, not the whole drop)
      texts: (texts) => putTexts(texts, at, again && (() => void openFilesAt(texts.map((t) => t.file), at, undefined, { unpointed })), false, unpointed),
      failed: (failed) => (failed.length ? reportImportError("append", new Error(failed.join(" "))) : setImportError(null)),
      ask: (groups, otherwise) => askFrames(groups, otherwise, askedAt),
      workspaces: openWorkspaces,
      unpointed,
      opening,
    });

  const dismissImportError = () => setImportError(null);

  const handleMouseDownCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    pressRef.current = startPress(e.clientX, e.clientY);
    // A press takes back the edit a click before it was about to begin: it
    // is the second click of a double-click - a chain dragged out of the
    // atom, perhaps - or the start of something else.
    const st = store.getState();
    if (!st.labelEdit.active) return;
    const tgt = e.target as Element | null;
    const isInput =
      !!tgt && (tgt.tagName === "INPUT" || !!tgt.closest("input"));
    if (!isInput) {
      try {
        st.commitLabelEdit();
      } catch {}
      try {
        st.suppressDoubleClick(320);
      } catch {}
    }
  };

  /** The middle of what can be seen: the column over the canvas's right side left out. */
  const viewMiddle = () => {
    const cam = camRef.current;
    const cover = store.getState().cover;
    return { x: (cam?.position.x ?? 0) - (cam?.zoom ? cover / 2 / cam.zoom : 0), y: cam?.position.y ?? 0 };
  };
  /** Where a paste goes: the pointer, over the drawing; else the middle of the view. */
  const underPointer = () => (pointerRef.current ? clientToWorld(pointerRef.current.x, pointerRef.current.y) : null);
  const pasteTarget = () => underPointer() ?? viewMiddle();
  /** Whether the pointer is over the drawing, so that a paste goes where the person points. */
  const pointed = () => !!underPointer();

  return {
    camRef,
    domRef,
    clientToWorld,
    pasteTarget,
    pointed,
    viewMiddle,
    handleDoubleClick,
    handleWrapperMouseMove,
    handleWrapperMouseLeave,
    handleWrapperClick,
    dropZone,
    dropping,
    draggedOver,
    opened,
    openFilesAt,
    openingHere,
    framesAsked,
    importError,
    dismissImportError,
    handleMouseDownCapture,
  };
}
