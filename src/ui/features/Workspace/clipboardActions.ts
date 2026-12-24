import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NOT_STATED_WHY } from "../../../lib/chem/ligandsNotStated";
import { notStatedIn } from "./chem/make3d";
import { clipboardFiles, copyBeingMade, copyMadeFor, copying, onCopyMade, openWorkspacesFrom, readClipboard, writeClipboard, type ClipItem } from "../../../lib/clipboard";
import { readCoordinates, type CoordinateStructure } from "../../../lib/io/coordinates";
import { quotedTables } from "../../../lib/io/kinds";
import { isWorkspaceFile } from "./utils/workspace";
import { styleOf } from "../../../lib/chem/style";
import { labelPtOf } from "./restyle";
import { reactionForSmiles } from "./chem/reactionFile";
import { drawnSmiles } from "./chem/drawnSmiles";
import { structureOnClipboard } from "./chem/fromClipboard";
import { OPEN_NOT_TOLD, openCentresAmong, smilesSaid, withoutStereoOpen, type OpenTold } from "./chem/fromSmiles";
import type { useLayingOut } from "./layingOut";
import { opensSaid } from "./utils/opensSaid";
import { leftOutSaid } from "./utils/readNotes";
import { PICTURE_NOT_COPIED, PICTURE_NOT_MADE, pictureItems } from "./picture";
import { SolidsNotDrawn } from "../../../lib/chem/layout2d";
import { begunIn, type Begun } from "../../../lib/doc/begun";
import { documentOf, type EditorStore } from "./store";
import { onceFree } from "./store/gesture";
import type { Drawn } from "./store/types";
import { partTaken } from "./utils/partTaken";
import { freeOrbitals } from "../../../lib/chem/relation";
import { centredAt, clipItems, drawsPicture, hasFlow, pastePlace, type PastesAt } from "./utils/copyPaste";
import { pictureOnClipboard, picturePng, pictureToAdd } from "./utils/pictures";

type Pt = { x: number; y: number };

/** What a copy says where there is nothing to copy: nothing selected, and no structure under the pointer. */
export const NOTHING_TO_COPY = "Nothing to copy: select something, or point at a structure.";
/** What a cut says likewise. */
export const NOTHING_TO_CUT = "Nothing to cut: select something, or point at a structure.";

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
 *   to be placed in 3D (`onCoordinates`; lib/io/coordinates).
 * - `copySmiles` puts the SMILES alone on the clipboard, as plain text.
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
  onError: (message: string, about?: readonly number[]) => void,
  openFiles?: (files: File[], at: Pt) => Promise<unknown>,
  onCoordinates?: (structures: CoordinateStructure[], at: Pt) => void,
  laying?: ReturnType<typeof useLayingOut>["begun"],
) {
  const busy = useCallback(() => {
    const st = store.getState();
    return st.labelEdit.active || st.moveDrag.active || st.extend.active;
  }, [store]);

  // What a copy takes: the drawing's part, and the molecules in 3D - those
  // selected, or with nothing selected the one under the pointer - as they
  // are shown; and those molecules' ids, for a cut.
  // (`only`: one molecule in 3D, alone - what its own menu was opened on)
  const part = useCallback((only?: number): { part: Drawn; ids3d: number[]; cut?: Drawn } | null => {
    return partTaken(store.getState(), only);
  }, [store]);

  // (which copy was begun last - a copy, a SMILES, a picture: one begun before it, done later, writes nothing over it)
  const begun = useRef(0);
  const copyNow = useCallback(async (only?: number) => {
    if (busy()) return false;
    const taken = part(only);
    // (nothing selected and no structure under the pointer: said, rather than the clipboard left as it was without a word)
    if (!taken) {
      onError(NOTHING_TO_COPY);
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
      // (a copy begun since: the clipboard is that one's)
      if (mine !== begun.current) return true;
      await writeClipboard([...clipItems(p), ...words, ...pictures]).catch(async (e: unknown) => {
        // pictures the system took none of are left out, not the structure - and said, as nothing else shows it till a paste
        // (one of them refused is left out by the app, the others kept: clipboard.rs `put_each`)
        if (!pictures.length) throw e;
        console.warn("the structure is copied without its pictures", e);
        await writeClipboard(clipItems(p));
        onError(PICTURE_NOT_COPIED);
      });
      return true;
    } catch (e) {
      onError(`Copy failed: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }
  }, [part, busy, onError, store]);
  // (what is selected now, put on the clipboard once its pictures are drawn: a paste meanwhile waits for it)
  const copy = useCallback((only?: number) => copying(() => copyNow(only)), [copyNow]);

  const cut = useCallback(async (only?: number) => {
    if (busy()) return;
    const taken = part(only);
    if (!taken) return onError(NOTHING_TO_CUT);
    if (!(await copy(only))) return;
    // what was copied is what goes: the selection, or the structure, and
    // the arrows and pluses that went with it, and the molecules in 3D
    // (a bond selected alone goes alone, as Delete takes it: its two atoms, copied with it, stay - utils/partTaken `cut`)
    const left = store.getState().deleteDrawn(taken.cut ?? taken.part, taken.ids3d);
    // (a set that holds its molecules itself, on no page, which the copy does not carry: left where it was, and said)
    if (left) onError(leftByCut(left));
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
  const paste = useCallback(
    async (asked: Pt) => {
      if (busy()) return;
      const { place: at, pastes: now } = pastePlace(pastes.current, asked);
      const doc = documentOf(store);
      const mine = { making: new AbortController(), begun: doc && begunIn(doc) };
      const { signal } = mine.making;
      // (its layout said on the page while it takes longer than a moment, with Stop: ./layingOut)
      let laid: (() => void) | undefined;
      const made = () => {
        mine.begun?.end();
        under.current = under.current.filter((p) => p !== mine);
      };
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
        under.current.push(mine);
        const found = await structureOnClipboard(styleOf(store.getState().docStyle), signal, () => (laid = laying?.({ what: "arriving", stop: () => mine.making.abort() }))).finally(() => laid?.());
        // (never into a gesture or words being typed: held until they end, and still dropped by an undo or with the page meanwhile)
        if (found && !signal.aborted) {
          await new Promise<void>((go) => {
            const off = onceFree(store, go);
            signal.addEventListener("abort", () => (off(), go()), { once: true });
          });
        }
        if (signal.aborted) return;
        // (the pastes begun after this one with nothing done between: after it still, once it is there)
        const next = under.current.slice(under.current.indexOf(mine) + 1).filter((p) => p.begun?.passedBy(-1));
        made();
        if (!found || (!found.atoms.length && !found.molecules3d?.length && !hasFlow(found) && !found.pictures?.length && !found.captions?.length && !found.pdfs?.length && !found.sheets?.length && !found.slides?.length && !found.shapes?.length && !found.inks?.length && !found.arrows?.length && !found.pluses?.length && !found.cycles?.length && !freeOrbitals(found.relations ?? []).length)) {
          // (text holding coordinates: the structures in it, shown before they are placed)
          const text = onCoordinates ? (await readClipboard(["text"]))?.text : undefined;
          const structures = text ? readCoordinates(text, quotedTables()) : [];
          if (structures.length) {
            pastes.current = now;
            onCoordinates!(structures, at);
            return;
          }
          // (a picture, and nothing that reads as a structure: a picture on the page)
          const png = await pictureOnClipboard();
          const picture = png ? await pictureToAdd(png[0] === 0xff && png[1] === 0xd8 ? "Pasted picture.jpg" : "Pasted picture.png", png) : null;
          if (picture) {
            pastes.current = now;
            store.getState().addPictures([picture], at);
            return;
          }
          onError("There is nothing on the clipboard that reads as a structure or a picture.");
          return;
        }
        pastes.current = now;
        const had = new Set(store.getState().model.atoms.map((a) => a.id));
        store.getState().pasteModel(centredAt(withoutStereoOpen(found), at));
        for (const p of next) p.begun!.here();
        // (what the copy held that could not be read, left out: said - and, of a SMILES, the stereo it leaves open and what its marks
        //  state that the drawing does not show)
        const said = (open?: OpenTold) => [leftOutSaid(found.leftOut, "copy"), smilesSaid({ ...found, stereoOpen: open })].filter(Boolean).join(" ");
        if (said()) onError(said());
        // (the centres it leaves open, once that is worked out, by the atoms that came with the paste: said about them)
        const came = store.getState().model.atoms.filter((a) => !had.has(a.id));
        await opensSaid(store, came.map((a) => a.id), found.opens, (open) => onError(said(open), open === OPEN_NOT_TOLD ? [] : openCentresAmong(open, came)));
      } catch (e) {
        if (!signal.aborted) onError(`Paste failed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        made();
      }
    },
    [busy, store, onError, openFiles, onCoordinates, laying],
  );

  const copySmiles = useCallback(
    () =>
      copying(async () => {
        const p = part()?.part;
        if (!p?.atoms.length) return;
        ++begun.current;
        try {
          // (a reaction as a reaction SMILES - never its molecules as one mixture; one it cannot be, said why)
          // (a metal whose ligands are not stated has no composition a SMILES could write: said, nothing written for it - lib/chem/ligandsNotStated)
          const unstated = notStatedIn(p);
          if (unstated.length) {
            onError(`Copy as SMILES: ${[...new Set(unstated.map((a) => a.el))].join(", ")}: ${NOT_STATED_WHY}.`);
            return;
          }
          // (a bond to a whole ring - a ferrocene's iron to its rings - is no bond between two atoms, which is all a SMILES holds)
          if (p.bonds.some((b) => b.endpoints?.length)) {
            onError("Copy as SMILES: a bond to a whole ring has no SMILES.");
            return;
          }
          const reaction = reactionForSmiles(p);
          if (reaction && "why" in reaction) {
            onError(`Copy as SMILES: ${reaction.why}.`);
            return;
          }
          // (the text Meno writes of the drawing, the structures table's: chem/drawnSmiles)
          await writeClipboard([{ flavor: "text", text: reaction ? reaction.smiles : drawnSmiles(p) }]);
        } catch (e) {
          onError(`Copy as SMILES failed: ${e instanceof Error ? e.message : String(e)}`);
        }
      }),
    [part, onError],
  );

  // (what a copy would take - the selection, as it is seen - for Export to write)
  return useMemo(() => ({ copy, cut, paste, dropPaste, copySmiles, part }), [copy, cut, paste, dropPaste, copySmiles, part]);
}

export { copiedMolecules } from "./utils/partTaken";

/** What a cut says of the sets it left in place - each holding its molecules itself, on no page, which a copy does not carry. */
export function leftByCut(left: number): string {
  return left === 1
    ? "A set that holds its molecules itself was left in place: a copy does not carry them. Delete it on its own."
    : `${left} sets that hold their molecules themselves were left in place: a copy does not carry them. Delete them on their own.`;
}
