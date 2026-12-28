import { unpointedPaste } from "./utils/arrivalPlace";
import { putAndShown, putPointed } from "./utils/arrivalView";
import { putPasted, putPictures } from "./utils/putRows";
import { pastedOver } from "./utils/wordsTyped";
import type { Box } from "./utils/extent";
import { stepDropped } from "./utils/stepPutIn";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NOT_STATED_WHY } from "../../../lib/chem/ligandsNotStated";
import { notStatedIn } from "./chem/make3d";
import { structuresIn } from "./chem/cleanUp";
import { repeatsWhy } from "./chem/repeatUnits";
import { clipboardFiles, copyBeingMade, copyMadeFor, copying, onCopyMade, openWorkspacesFrom, readClipboard, writeClipboard, type ClipItem } from "../../../lib/clipboard";
import { readCoordinates, type CoordinateStructure } from "../../../lib/io/coordinates";
import { quotedTables } from "../../../lib/io/kinds";
import { isWorkspaceFile } from "./utils/workspace";
import { styleOf } from "../../../lib/chem/style";
import { labelPtOf } from "./restyle";
import { notInReaction, reactionForSmiles } from "./chem/reactionFile";
import { metalsWhy, smilesToCopy } from "./chem/drawnSmiles";
import { STEREO_NOT_WRITTEN } from "./workflow/structuresTable";
import { quadrupleCopied } from "./chem/quadrupleWritten";
import { sayOfWorkspace } from "../../notices";
import { SEVERAL_SMILES, structureOnClipboard } from "./chem/fromClipboard";
import { smilesSaid, withoutStereoOpen, type OpenTold } from "./chem/fromSmiles";
import type { useLayingOut } from "./layingOut";
import { aboutPutDown, opensSaid } from "./utils/opensSaid";
import { leftOutSaid } from "./utils/readNotes";
import { PICTURE_NOT_COPIED, PICTURE_NOT_MADE, pictureItems } from "./picture";
import { SolidsNotDrawn } from "../../../lib/chem/layout2d";
import { begunIn, type Begun } from "../../../lib/doc/begun";
import { documentOf, type EditorStore } from "./store";
import { onceFree } from "./store/gesture";
import type { MarkOf } from "./document";
import type { Drawn, EditorState } from "./store/types";
import { buttonHeld } from "./components/buttonHeld";
import { cutLands, takesNothing } from "./utils/cutLands";
import { selectionMoving } from "./utils/dragSelection";
import { markOfKey } from "./utils/markPlaces";
import { entryPartTaken, partTaken } from "./utils/partTaken";
import { onPageAlone } from "./utils/pictureShown";
import { leftOutOf, notDrawnSelected } from "./presenting/notDrawn";
import { sayNotIn } from "./presenting/notInSaid";
import { selects } from "./utils/pdfSelection";
import { centredAt, clipItems, drawsPicture, hasFlow, holdsAnything, markedSmiles, pastePlace, type PastesAt } from "./utils/copyPaste";
import { compoundBeforeSmiles } from "./chem/resolve";
import { tableAsText } from "./utils/tableOnClipboard";
import { smilesListIn, type ListedSmiles, type SmilesList } from "./utils/smilesList";
import { smilesListDrawn } from "./utils/smilesListDrawn";
import { pastePut, smilesListPasted, type TextPut } from "./utils/textOnPage";
import { pictureOnClipboard, picturePng, pictureToAdd } from "./utils/pictures";
import { flowLeaves, runningSteps } from "./workflow/leaves";

type Pt = { x: number; y: number };

/** What a copy says where there is nothing to copy: nothing selected, and no structure under the pointer. */
export const NOTHING_TO_COPY = "Nothing to copy: select something, or point at a structure.";
/** What a cut says likewise. */
export const NOTHING_TO_CUT = "Nothing to cut: select something, or point at a structure.";
/** What a cut of a part of a PDB entry says where the entry was changed while the copy was made. */
export const ENTRY_CHANGED = "The entry changed while a part of it was being copied, and was left as it is.";
/** What a cut says of the things it left, changed while its copy was being made: the clipboard does not hold them as they are. */
export const changedNotCut = (things: number) =>
  things === 1 ? "One thing changed while it was being copied, and was left on the page." : `${things} things changed while they were being copied, and were left on the page.`;

/**
 * What a copy, or a cut, that takes nothing says: that nothing is selected - or, where something is that a copy does not carry by itself,
 * what that is (docs/EDITOR-2D.md, *Copy, cut and paste*). `stays`: the sets and steps a copy does carry in part and a cut leaves
 * (workflow/leaves), where nothing else was to be cut.
 */
export function nothingTaken(
  st: Pick<EditorState, "selConversations" | "selFlow" | "selMarks" | "chosen3d" | "pdfSel" | "pdfBox">,
  cut: boolean,
  stays: { sets: number; steps: number } = { sets: 0, steps: 0 },
): string {
  const [done, now] = cut ? ["cut", "cut"] : ["copied", "copy"];
  const why = [
    ...(stays.steps ? ["a step that is running cannot be cut"] : []),
    ...(stays.sets ? ["a set that holds its molecules itself cannot be cut, as a copy does not carry them"] : []),
    ...(st.chosen3d ? [`what is selected in a molecule in 3D is ${done} with the molecule`] : []),
    ...(selects(st.pdfSel) ? [cut ? "words in a PDF cannot be cut" : "words in a PDF are copied from the PDF's own menu"] : []),
    ...(st.pdfBox ? [cut ? "a box on a PDF cannot be cut" : "a box on a PDF is copied as a picture, from the PDF's own menu"] : []),
    ...(st.selConversations.size ? [`a conversation cannot be ${done}`] : []),
    ...(st.selFlow.wires?.size ? [`a wire is ${done} with what it joins`] : []),
    ...(st.selMarks.size ? [`a charge, or an R, S, E or Z, is ${done} with its structure`] : []),
  ];
  return why.length ? `Nothing to ${now}: ${why.join(", and ")}.` : cut ? NOTHING_TO_CUT : NOTHING_TO_COPY;
}

/** What the Delete key says where only a part of a thing is selected - atoms in a molecule in 3D, words in a PDF - and the pointer is on nothing. */
export function nothingDeleted(st: Pick<EditorState, "chosen3d" | "pdfSel">): string {
  if (st.chosen3d) return "Nothing to delete: what is selected in a molecule in 3D is deleted with the molecule.";
  return `Nothing to delete: ${selects(st.pdfSel) ? "words in a PDF" : "a box on a PDF"} cannot be deleted.`;
}

/**
 * Copy, cut and paste, for the keys and the menu alike.
 *
 * - What is copied is the selection, with the reaction arrows and "+"
 *   signs among it - or, with nothing selected, the structure under the
 *   pointer - with pictures of it, drawn in the style the canvas is drawn
 *   in, for Office and other programs (picture.ts). Pictures on the page
 *   selected go with it; one alone goes as itself, for other programs too.
 * - A paste goes where it is asked to go (the pointer, or where the menu
 *   was opened), selected, so that it can be dragged straight on; one undo
 *   step. Files copied in the Finder or Explorer go there as they would
 *   dropped there (`openFiles`). A picture on the clipboard and nothing
 *   else - a screenshot, a photograph a browser copied - goes on the page
 *   as a picture. Text holding coordinates - a paper's supporting
 *   information, copied from a PDF - is shown as the structures it holds,
 *   to be placed in 3D (`onCoordinates`; lib/io/coordinates); a list of
 *   SMILES, as the structures it lists (`onSmilesList`; utils/smilesList),
 *   to be placed as a set (`pasteList`) or pasted as text. Text with
 *   tabs, as cells are copied from a spreadsheet, goes on the page as a
 *   table, and other text as words, selected (utils/textOnPage).
 * - `copySmiles` puts the SMILES alone on the clipboard, as plain text - with it, where it is a reagent's formula too (CO), that it is a SMILES.
 */
/** How long a copy is made before "Copying…" is shown: a small one is done first, with nothing flashed. */
export const COPYING_SHOWN_AFTER_MS = 250;

/**
 * Whether "Copying…" is shown: a copy being made (lib/clipboard
 * `copyBeingMade`) for `COPYING_SHOWN_AFTER_MS` or longer - timed from the
 * earliest still being made - until every one is done.
 */
export function useCopyingShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // (from the start of the earliest copy still being made: a small one beside a large one neither shows it nor puts it off)
    const now = () => {
      clearTimeout(timer);
      const made = copyMadeFor();
      if (made == null) setShown(false);
      else if (made >= COPYING_SHOWN_AFTER_MS) setShown(true);
      else timer = setTimeout(() => setShown(copyBeingMade()), COPYING_SHOWN_AFTER_MS - made);
    };
    const stop = onCopyMade(now);
    now();
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, []);
  return shown;
}

export function useClipboardActions(
  store: EditorStore,
  onError: (message: string, about?: readonly number[], lit?: readonly number[]) => void,
  openFiles?: (files: File[], at: Pt) => Promise<unknown>,
  onCoordinates?: (structures: CoordinateStructure[], at: Pt) => void,
  laying?: ReturnType<typeof useLayingOut>["begun"],
  /** A copy the system refused, said till one works (utils/tiedSaying `useFailedSaying`): none, said as anything else is. */
  sayFailed?: (at: string, message: string) => void,
  works?: (at: string) => void,
  /** The workspace's tab, whose notices what a copy lacks is said in: none given, the one in front. */
  tab?: string,
  /** What is seen of the page, beside the column: a long text goes into lines no wider (utils/pastedLines). */
  seen?: () => Box | null,
  /** A list of SMILES pasted, shown before any of it is placed; `asText` puts it on the page as words, or as a table, instead. */
  onSmilesList?: (list: SmilesList, at: Pt, asText: () => void) => void,
) {
  const busy = useCallback(() => {
    const st = store.getState();
    return st.labelEdit.active || st.moveDrag.active || st.extend.active;
  }, [store]);

  // What a copy takes: the drawing's part, and the molecules in 3D - those
  // selected, or with nothing selected the one under the pointer - as they
  // are shown; and those molecules' ids, for a cut.
  // (`only`: one molecule in 3D, alone - what its own menu was opened on)
  // (and with atoms or bonds selected in a PDB entry, those atoms, as a molecule of their own; `parts3d`, what of the entry a cut takes away)
  const part = useCallback((only?: number): { part: Drawn; ids3d: number[]; cut?: Drawn; parts3d?: { id: number; atoms: number[]; bonds: number[] } } | null => {
    const st = store.getState();
    const entry = only == null ? entryPartTaken(st) : null;
    const taken = entry ?? partTaken(st, only);
    // (and what is selected with it that no picture has a drawing of, by name: said where it is left out)
    const undrawn = taken && !entry && only == null ? notDrawnSelected(st) : [];
    return taken && undrawn.length ? { ...taken, part: { ...taken.part, undrawn } } : taken;
  }, [store]);

  // (which copy was begun last - a copy, a SMILES, a picture: one begun before it, done later, writes nothing over it - and whether that
  //  last one came onto the clipboard)
  const begun = useRef(0);
  const last = useRef<Promise<boolean>>(Promise.resolve(false));
  const copyNow = useCallback(async (only?: number, taken = part(only)) => {
    if (busy()) return false;
    // (nothing selected and no structure under the pointer: said, rather than the clipboard left as it was without a word)
    if (!taken) {
      onError(nothingTaken(store.getState(), false));
      return false;
    }
    const mine = ++begun.current;
    const state0 = store.getState();
    // (its record says the bond's printed length of the style it is copied in: pasted into another, it is converted)
    const p = { ...taken.part, bondPt: styleOf(state0.docStyle).bondLengthPt, labelPt: labelPtOf(state0.docStyle) };
    try {
      const state = store.getState();
      // (the structure is copied, pictures or no: the drawing's and the
      // molecules' in 3D, as they are seen)
      // (a picture on the page alone: itself, for other programs)
      const alone = !p.atoms.length && !p.molecules3d?.length && !hasFlow(p) && !p.pdfs?.length && !p.sheets?.length && p.pictures?.length === 1 ? p.pictures[0] : null;
      const pictures = alone
        ? await picturePng(alone).then((png) => (png ? [{ flavor: "png" as const, bytes: png }] : [])).catch(() => [])
        : !drawsPicture(p)
        ? []
        : await pictureItems(
            p,
            state,
            styleOf(state.docStyle),
            undefined,
            undefined,
            // (a copy begun since: this one's pictures are not made on)
            () => mine !== begun.current,
          ).catch((e: unknown) => {
            // (its molecules in 3D not drawn: no picture, and said; the structure copied all the same)
            if (e instanceof SolidsNotDrawn) onError(PICTURE_NOT_MADE);
            else {
              console.warn("the structure is copied without its pictures", e);
              onError(PICTURE_NOT_COPIED);
            }
            return [];
          });
      // (a text's sheet alone: its words too, for other programs)
      const lone = !p.atoms.length && !p.molecules3d?.length && !hasFlow(p) && !p.pictures?.length && !p.pdfs?.length && !p.captions?.length && p.sheets?.length === 1 ? p.sheets[0] : null;
      const words: ClipItem[] = lone ? [{ flavor: "text", text: lone.text }] : [];
      // (a copy begun since: the clipboard is that one's - where it came to be written)
      if (mine !== begun.current) return last.current;
      try {
        await writeClipboard([...clipItems(p), ...words, ...pictures]);
      } catch (e) {
        // pictures the system took none of are left out, not the structure - and said, as nothing else shows it till a paste
        // (one of them refused is left out by the app, the others kept: clipboard.rs `put_each`)
        if (!pictures.length) throw e;
        // (a copy begun since: the clipboard is that one's, and is not written over)
        if (mine !== begun.current) return last.current;
        console.warn("the structure is copied without its pictures", e);
        await writeClipboard(clipItems(p));
        onError(PICTURE_NOT_COPIED);
      }
      // (a picture for other programs that lacks some of what was copied: said, as of a file exported - the copy itself has it, for Meno)
      const lacks = pictures.length && !alone ? onPageAlone(leftOutOf(p, "copy")) : null;
      sayNotIn("Not in the copied picture", lacks, { of: tab, on: store });
      // (a quadruple bond, which the MOL file copied has none of: said, as it is of a file saved)
      const quadruple = quadrupleCopied(p);
      if (quadruple) sayOfWorkspace({ id: "quadruple-copied", title: "Quadruple bond in the copy", text: quadruple }, tab, store);
      works?.("copy");
      return true;
    } catch (e) {
      const why = `Copy failed: ${e instanceof Error ? e.message : String(e)}`;
      if (sayFailed) sayFailed("copy", why);
      else onError(why);
      return false;
    }
  }, [part, busy, onError, store, sayFailed, works, tab]);
  // (what is selected now, put on the clipboard once its pictures are drawn: a paste meanwhile waits for it)
  const copy = useCallback(
    (only?: number, taken?: ReturnType<typeof part>) =>
      copying(() => {
        const before = begun.current;
        const made = copyNow(only, taken);
        if (begun.current !== before) last.current = made;
        return made;
      }),
    [copyNow],
  );

  // (the cuts not done yet, and the page before and after each that was done meanwhile: what one took is no change of what another takes)
  const cuts = useRef({ waiting: 0, landings: [] as [EditorState, EditorState][] });
  const cut = useCallback(async (only?: number) => {
    if (busy()) return;
    const was = store.getState();
    const taken = part(only);
    if (!taken) return onError(nothingTaken(was, true));
    // (nothing of it would leave the page - a step that is running, alone: the clipboard left as it was)
    const { stays } = flowLeaves(was, { sets: taken.part.flow?.sets.map((b) => b.id) ?? [], steps: taken.part.flow?.steps.map((s) => s.id) ?? [] }, "cut");
    if ((stays.sets.length || stays.steps.length) && takesNothing(taken, was)) return onError(nothingTaken(was, true, { sets: stays.sets.length, steps: stays.steps.length }));
    const { landings } = cuts.current;
    const done = landings.length;
    cuts.current.waiting++;
    // (what is cut is what the clipboard has, one taking of it: a slide cut alone knows its own copy by it - utils/partTaken `apart`)
    const copied = await copy(only, taken);
    if (!--cuts.current.waiting) cuts.current.landings = [];
    if (!copied) return;
    // what was copied is what goes: the selection, or the structure, and
    // the arrows and pluses that went with it, and the molecules in 3D
    // (a bond selected alone goes alone, as Delete takes it: its two atoms, copied with it, stay - utils/partTaken `cut`)
    // (only as the clipboard was given it: what changed meanwhile stays, and is said to; what is gone already is not asked after)
    const before = store.getState();
    const inHand = buttonHeld() || selectionMoving.active;
    // (atoms of a PDB entry by their places in it: one changed meanwhile has others there, by another cut too - and one in hand is let be)
    if (taken.parts3d) {
      const { id } = taken.parts3d;
      const [had, has] = [was, before].map((s) => s.molecules3d.find((m) => m.id === id));
      if (!has) return;
      if (has.atoms !== had?.atoms || has.bonds !== had.bonds || (inHand && (has.at.x !== had.at.x || has.at.y !== had.at.y))) return onError(ENTRY_CHANGED);
      before.removeParts3d(id, taken.parts3d);
      landings.push([before, store.getState()]);
      return;
    }
    const { part: goes, ids3d, stay } = cutLands(taken, was, before, { landings: landings.slice(done), inHand });
    const left = goes ? before.deleteDrawn(goes, ids3d, { ...taken, page: was }) : 0;
    const now = store.getState();
    landings.push([before, now]);
    // (what a cut leaves where it was, said where it is on the page still: a set that holds its molecules itself, on no page, and a
    //  conversation, neither of which a copy carries; a step that was running; and a wire or a mark selected with none of what it is of)
    const running = new Set([...runningSteps(was)].filter((id) => taken.part.flow?.steps.some((x) => x.id === id)));
    const apart = only == null ? selectedApart(was, taken) : { wires: [], marks: [] };
    const said = [
      stay ? changedNotCut(stay) : "",
      left ? leftByCut(left) : "",
      conversationsLeft(only == null ? now.conversations.filter((c) => was.selConversations.has(c.id)).length : 0),
      stepsLeft(now.steps.filter((s) => running.has(s.id)).length),
      wiresLeft(apart.wires.filter((id) => now.wires.some((w) => w.id === id)).length),
      marksLeft(apart.marks.filter((of) => ("bond" in of ? now.model.bonds.some((b) => b.id === of.bond) : now.model.atoms.some((a) => ("atom" in of ? a.id === of.atom : a.sgroups?.some((g) => g.id === of.unit))))).length),
    ].filter(Boolean);
    if (said.length) onError(said.join(" "));
  }, [busy, part, copy, store, onError]);

  // (the pastes asked for at one place: a paste there again lands a step on - utils/copyPaste#pastePlace)
  const pastes = useRef<PastesAt | null>(null);
  // (the pastes begun and not on the page yet, the last one last - a structure still being laid out - each with where in the history it
  //  began: none where the page has no document)
  const under = useRef<{ making: AbortController; begun?: Begun }[]>([]);
  /**
   * What `n` steps back (n below 0) do to the pastes still being made: those begun after where they lead are dropped, nothing of them put
   * down - of one step, the last of them alone. A paste is a step like any other: what was done since it was begun goes first. Whether that
   * is all an undo does: it took back a paste, and takes nothing of the page.
   */
  const dropPaste = useCallback((n: number) => {
    const passed = under.current.filter((p) => n < 0 && (!p.begun || p.begun.passedBy(n)));
    const dropped = n === -1 ? passed.slice(-1) : passed;
    under.current = under.current.filter((p) => !dropped.includes(p));
    for (const p of dropped) p.making.abort();
    return n === -1 && dropped.length > 0;
  }, []);
  // (the page closed: nobody waits for them)
  useEffect(() => () => void under.current.splice(0).forEach((p) => p.making.abort()), []);
  /** A paste begun: known to an undo until it is `made` (`dropPaste`). */
  const beginPaste = useCallback(() => {
    const doc = documentOf(store);
    const mine = { making: new AbortController(), begun: doc && begunIn(doc) };
    const { signal } = mine.making;
    return {
      signal,
      stop: () => mine.making.abort(),
      waits: () => void under.current.push(mine),
      made: () => {
        mine.begun?.end();
        under.current = under.current.filter((p) => p !== mine);
      },
      /** (never into a gesture or words being typed: held until they end, and still dropped by an undo or with the page meanwhile) */
      free: () =>
        new Promise<void>((go) => {
          const off = onceFree(store, go);
          signal.addEventListener("abort", () => (off(), go()), { once: true });
        }),
      /** Those begun after this one with nothing done between: after it still, once it is there. */
      after: () => under.current.slice(under.current.indexOf(mine) + 1).filter((p) => p.begun?.passedBy(-1)),
    };
  }, [store]);
  const paste = useCallback(
    async (asked: Pt, unpointed = false) => {
      if (busy()) return;
      const { place, pastes: now } = pastePlace(pastes.current, asked);
      // (asked for with the pointer off the drawing: never in a conversation's frame, which nobody pointed at)
      let at = unpointed ? unpointedPaste(store.getState(), place) : place;
      // (and the view eases to it, where it is not seen: utils/arrivalView)
      const shown = <R,>(put: () => R): R => (unpointed ? putAndShown(store, put) : put());
      const mine = beginPaste();
      const { signal, made } = mine;
      // (its layout said on the page while it takes longer than a moment, with Stop: ./layingOut - one line a paste, however often a
      //  layout begins: toluene, tried as a SMILES, then laid out by its name)
      let laid: (() => void) | undefined;
      // (several lines given as SMILES: no one structure, but a list)
      let several = false;
      try {
        // (files copied in the Finder or Explorer: as they would come dropped
        // there - but a workspace file opened by its path, to be saved back to it)
        const byPath = openFiles ? await openWorkspacesFrom("clipboard") : 0;
        const files = (openFiles ? await clipboardFiles() : []).filter((f) => !byPath || !isWorkspaceFile(f.name));
        if (byPath && !files.length) {
          pastes.current = now;
          return;
        }
        if (files.length && openFiles) {
          pastes.current = now;
          await openFiles(files, at);
          return;
        }
        // (a SMILES laid out in the drawing's style, as Clean-up lays it out)
        mine.waits();
        const found = await structureOnClipboard(styleOf(store.getState().docStyle), signal, () => (laid ??= laying?.({ what: "arriving", stop: mine.stop })))
          .catch((e: unknown) => {
            several = !!onSmilesList && e instanceof Error && e.message === SEVERAL_SMILES;
            if (!several) throw e;
            return null;
          })
          .finally(() => laid?.());
        if (found && !signal.aborted) await mine.free();
        if (signal.aborted) return;
        const next = mine.after();
        made();
        if (!found || !holdsAnything(found)) {
          // (text holding coordinates: the structures in it, shown before they are placed)
          const text = (await readClipboard([several ? "smiles" : "text"]))?.text;
          const structures = text && onCoordinates && !several ? readCoordinates(text, quotedTables()) : [];
          if (structures.length) {
            pastes.current = now;
            onCoordinates!(structures, at);
            return;
          }
          // (text that holds none: a table where the HTML beside it holds one, or it has tabs - before a picture, as a spreadsheet gives one of
          //  its cells too -, else words, after one: utils/textOnPage)
          const html = several ? undefined : (await readClipboard(["html"]).catch(() => null))?.text;
          const onPage = (words: Exclude<TextPut, { why: string }>) => {
            pastes.current = now;
            const st = store.getState();
            // (with the pointer on a reaction arrow, that arrow's words: utils/wordsTyped)
            const id = (unpointed ? null : pastedOver(st, words, at)) ?? putPasted(store, words, unpointed ? place : at, unpointed, seen?.());
            st.clearSel();
            st.selectCaptions([id]);
          };
          // (a list of SMILES: shown first, to go in as the structures it lists or as the text it is)
          const list = !onSmilesList ? null : several ? smilesListIn(`SMILES\n${text}`) : smilesListPasted(text, html);
          if (list) {
            pastes.current = now;
            onSmilesList!(list, at, () => {
              const words = pastePut(text, html, true);
              if (words) "why" in words ? onError(words.why) : onPage(words);
            });
            return;
          }
          if (several) throw new Error(SEVERAL_SMILES);
          const put = pastePut(text, html);
          if (put && "text" in put && put.grid) return onPage(put);
          // (a picture, and nothing that reads as a structure: a picture on the page)
          const png = await pictureOnClipboard();
          const picture = png ? await pictureToAdd(png[0] === 0xff && png[1] === 0xd8 ? "Pasted picture.jpg" : "Pasted picture.png", png) : null;
          if (picture) {
            pastes.current = now;
            putPictures(store, [picture], unpointed ? place : at, unpointed);
            return;
          }
          if (put && "text" in put) return onPage(put);
          onError(put ? put.why : "There is nothing on the clipboard that reads as a structure or a picture.");
          return;
        }
        pastes.current = now;
        const had = new Set(store.getState().model.atoms.map((a) => a.id));
        // (over a reaction arrow's line: a step put in there - utils/stepPutIn)
        if (unpointed) {
          at = unpointedPaste(store.getState(), place, found, now.count > 1);
          // (put beside what stood there: the next one pasted here goes a step on from it)
          if (now.count === 1) pastes.current = { ...now, off: { x: at.x - place.x, y: at.y - place.y } };
        }
        const placed = centredAt(withoutStereoOpen(found), at);
        // (in a conversation's frame, whole there or outside: utils/freePlace `pointedPlace`)
        if (!stepDropped(store, placed, at)) {
          if (unpointed) shown(() => store.getState().pasteModel(placed));
          else putPointed(store, placed, at);
        }
        for (const p of next) p.begun!.here();
        // (what the copy held that could not be read, left out: said - and, of a SMILES, the stereo it leaves open and what its marks
        //  state that the drawing does not show)
        const said = (open?: OpenTold) => [leftOutSaid(found.leftOut, "copy"), smilesSaid({ ...found, stereoOpen: open })].filter(Boolean).join(" ");
        const came = store.getState().model.atoms.filter((a) => !had.has(a.id));
        // (said about the atoms that came, gone with them; where something of the copy was left out, which holds whatever becomes of them,
        //  about the stereocentres alone)
        const say = (open?: OpenTold) => {
          const { atoms, lit } = aboutPutDown(came, open, found);
          if (said(open)) onError(said(open), leftOutSaid(found.leftOut, "copy") ? lit : atoms, lit);
        };
        say();
        // (the stereo it leaves open, once that is worked out)
        await opensSaid(store, came.map((a) => a.id), found.opens, say);
      } catch (e) {
        if (!signal.aborted) onError(`Paste failed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        made();
      }
    },
    [busy, store, onError, openFiles, onCoordinates, onSmilesList, laying, seen, beginPaste],
  );

  /**
   * The lines chosen of a list of SMILES pasted (`onSmilesList`), laid out in their order and put on the page as one set about `at`, or in
   * the free space nearest: one step, selected, the view eased to it where it is not seen whole. An undo meanwhile, or *Stop*, takes the
   * whole of it back, as it does any paste.
   */
  const pasteList = useCallback(
    async (chosen: readonly ListedSmiles[], at: Pt) => {
      const mine = beginPaste();
      mine.waits();
      const laid = laying?.({ what: "arriving", stop: mine.stop, count: chosen.length });
      try {
        const list = await smilesListDrawn(chosen, styleOf(store.getState().docStyle), mine.signal).finally(() => laid?.());
        if (list && !mine.signal.aborted) await mine.free();
        if (!list || mine.signal.aborted) return;
        const next = mine.after();
        mine.made();
        const had = new Set(store.getState().model.atoms.map((a) => a.id));
        const id = list.drawn.length ? putAndShown(store, () => store.getState().placeDrawnAsSet(list.drawn, at, "Pasted structures")) : undefined;
        if (id == null) {
          if (list.said()) onError(list.said());
          return;
        }
        for (const p of next) p.begun!.here();
        const st = store.getState();
        st.clearSel();
        st.selectFlow({ sets: [id], steps: [] });
        const came = st.model.atoms.filter((a) => !had.has(a.id));
        const say = (open?: OpenTold) => {
          const said = list.said(open);
          // (of the stereocentres alone where nothing else is said: it goes as they do)
          const { atoms, lit } = aboutPutDown(came, open, list.said() ? { unshown: [list.said()] } : {});
          if (said) onError(said, atoms, lit);
        };
        say();
        await opensSaid(store, came.map((a) => a.id), list.opens, say);
      } catch (e) {
        if (!mine.signal.aborted) onError(`Paste failed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        laid?.();
        mine.made();
      }
    },
    [store, onError, laying, beginPaste],
  );

  /** Puts `items`, with no picture to wait for, on the clipboard: a copy begun before and still being made writes nothing over them. */
  const putNow = useCallback(async (items: ClipItem[]) => {
    ++begun.current;
    const written = writeClipboard(items);
    last.current = written.then(
      () => true,
      () => false,
    );
    await written;
  }, []);

  /** The table `id` as tabbed text and an HTML table, for a spreadsheet's cells and a document's table (utils/tableOnClipboard). */
  const copyTable = useCallback(
    (id: number) =>
      copying(async () => {
        const table = store.getState().captions.find((c) => c.id === id && c.grid);
        if (table) await putNow(tableAsText(table)).catch((e: unknown) => onError(`Copy as text failed: ${e instanceof Error ? e.message : String(e)}`));
      }),
    [store, onError, putNow],
  );

  const copySmiles = useCallback(
    () =>
      copying(async () => {
        const p = part()?.part;
        if (!p?.atoms.length) return;
        try {
          // (a reaction as a reaction SMILES - never its molecules as one mixture; one it cannot be, said why)
          // (a metal whose ligands are not stated has no composition a SMILES could write: said, nothing written for it - lib/chem/ligandsNotStated)
          const unstated = notStatedIn(p);
          if (unstated.length) {
            onError(`Copy as SMILES: ${[...new Set(unstated.map((a) => a.el))].join(", ")}: ${NOT_STATED_WHY}.`);
            return;
          }
          // (nor has a structure whose repeat unit has a letter for its count, or cannot be written out: chem/repeatUnits)
          const why = structuresIn(p, p.atoms.map((a) => a.id)).map((s) => repeatsWhy(s)).find((w) => w);
          if (why) {
            onError(`Copy as SMILES: ${why}.`);
            return;
          }
          // (nor has a label whose formula does not say which ligands hold its metals together, Pd2(dba)3: chem/drawnSmiles)
          const untold = metalsWhy(p);
          if (untold) {
            onError(`Copy as SMILES: ${untold}.`);
            return;
          }
          const reaction = reactionForSmiles(p);
          if (reaction && "why" in reaction) {
            onError(`Copy as SMILES: ${reaction.why}.`);
            return;
          }
          // (the text Meno writes of the drawing, the structures table's: chem/drawnSmiles)
          const { smiles, left, why: none } = reaction ? { ...reaction, why: undefined } : smilesToCopy(p);
          // (nor has a bond to some one of several atoms, or to the middle of a ring that no metal is on: chem/etaLines - never a copy of nothing)
          if (none) {
            onError(`Copy as SMILES: ${none}.`);
            return;
          }
          // (begun only now that there is something to write: one refused above takes the clipboard from no copy begun before it)
          // (one that is a reagent's formula too - methanol's CO - said to be a SMILES, for a paste in Meno: chem/fromClipboard)
          await putNow([...(compoundBeforeSmiles(smiles) ? [markedSmiles(smiles)] : []), { flavor: "text", text: smiles }]);
          // (what stands apart from the reaction's arrow, and stereo drawn that the SMILES does not write: copied without it, and said, about the atoms it is at)
          const apart = reaction && notInReaction(p);
          if (apart || left?.length) onError(`Copy as SMILES: ${[apart?.said, left?.length ? `${STEREO_NOT_WRITTEN}.` : ""].filter(Boolean).join(" ")}`, [...(apart?.atoms ?? []), ...(left ?? [])]);
        } catch (e) {
          onError(`Copy as SMILES failed: ${e instanceof Error ? e.message : String(e)}`);
        }
      }),
    [part, onError, putNow],
  );

  // (what a copy would take - the selection, as it is seen - for Export to write)
  return useMemo(() => ({ copy, cut, paste, pasteList, dropPaste, copySmiles, copyTable, part }), [copy, cut, paste, pasteList, dropPaste, copySmiles, copyTable, part]);
}

export { copiedMolecules } from "./utils/partTaken";

/** What a cut says of the sets it left in place - each holding its molecules itself, on no page, which a copy does not carry. */
export function leftByCut(left: number): string {
  return left === 1
    ? "A set that holds its molecules itself was left in place: a copy does not carry them. Delete it on its own."
    : `${left} sets that hold their molecules themselves were left in place: a copy does not carry them. Delete them on their own.`;
}

/** What a cut says of the conversations selected with what it took. */
export function conversationsLeft(n: number): string {
  if (!n) return "";
  return n === 1 ? "A conversation was left in place: a copy does not carry it. Delete it on its own." : `${n} conversations were left in place: a copy does not carry them. Delete them on their own.`;
}

/** What a cut says of the steps among what it took that are running. */
export function stepsLeft(n: number): string {
  if (!n) return "";
  return n === 1 ? "A step was left in place: it is running." : `${n} steps were left in place: they are running.`;
}

/** The wires and the marks selected on a page of which a cut takes nothing: a wire neither of whose ends it takes, a mark whose atom or bond it does not. */
function selectedApart(st: EditorState, taken: NonNullable<ReturnType<typeof partTaken>>): { wires: number[]; marks: MarkOf[] } {
  const cut = taken.cut ?? taken.part;
  const has = (xs: readonly { id: number }[] | undefined, id: number) => !!xs?.some((x) => x.id === id);
  const wires = st.wires.filter((w) => st.selFlow.wires?.has(w.id) && !has(cut.flow?.sets, w.from.set) && !has(cut.flow?.steps, w.to.step));
  const marks = [...st.selMarks].flatMap((key) => markOfKey(key) ?? []).filter((of) => !("bond" in of ? has(cut.bonds, of.bond) : "atom" in of ? has(cut.atoms, of.atom) : cut.atoms.some((a) => a.sgroups?.some((g) => g.id === of.unit))));
  return { wires: wires.map((w) => w.id), marks };
}

/** What a cut says of the wires selected with what it took. */
export function wiresLeft(n: number): string {
  if (!n) return "";
  return n === 1 ? "A wire was left in place: it is cut with what it joins." : `${n} wires were left in place: each is cut with what it joins.`;
}

/** What a cut says of the marks - a charge, an R, S, E or Z - selected with what it took. */
export function marksLeft(n: number): string {
  if (!n) return "";
  return n === 1 ? "A charge, or an R, S, E or Z, was left in place: it is cut with its structure." : `${n} charges or R, S, E or Z were left in place: each is cut with its structure.`;
}
