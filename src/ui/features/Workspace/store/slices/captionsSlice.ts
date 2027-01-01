import { namesAdded, namesRemoved, type NamedHere } from "../../utils/nameFollows";
import { gestureStep } from "../../../../../lib/doc/document";
import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import * as ops from "../../document";
import type { WorkspaceDocument } from "../../document";
import type { Caption, CaptionPatch, EditorState, WordsFrom } from "../types";
import { marksAll, stylesOf, toggled, type WordsMark } from "../../../../../lib/chem/captions";
import { writtenAsNumber, type Numbered } from "../../utils/compoundNumbers";
import { foundTied, numberedAnew, saidWords } from "../../utils/numbersFound";
import type { NumberInWords } from "../../utils/numbersLit";

type SetState = StoreApi<EditorState>["setState"];

/** How many writings of words have been opened: each its own number. */
let writings = 0;

/** A change to words' text with whether they are then their compound's number (utils/compoundNumbers `writtenAsNumber`): as it was for any other change. */
function asWritten(d: WorkspaceDocument, id: number, patch: CaptionPatch): CaptionPatch {
  const c = patch.text != null && patch.of === undefined && patch.arrow == null ? d.captions?.find((x) => x.id === id) : undefined;
  if (!c?.of || !("atom" in c.of) || c.text === patch.text) return patch;
  return { ...patch, number: writtenAsNumber(d, c.of.atom, patch.text!, id, !!c.number) };
}

/** The step that put the table `id` down, by the key it is taken back by (`letGoTable`). */
const tablePut = (id: number) => `table-put:${id}`;

/**
 * Words on the page (lib/chem/captions): edits to the document, so that
 * undo takes them back and Save keeps them; which are under the pointer,
 * being written, and the icons a double-click opens, the view's.
 */
export function createCaptionsSlice(doc: DocumentStore<WorkspaceDocument>, set: SetState) {
  return {
    setHoveredCaption: (id: number | null) => set((prev: EditorState) => ({ hoveredCaption: id, hoveredNumber: prev.hoveredNumber?.caption === id ? prev.hoveredNumber : null })),
    // (the state as it is where nothing changes: asked at each move of the pointer, each key)
    setHoveredNumber: (n: EditorState["hoveredNumber"]) =>
      set((prev: EditorState) => {
        const was = prev.hoveredNumber;
        return was === n || (was && n && was.caption === n.caption && was.from === n.from && was.to === n.to && was.of === n.of) ? prev : { ...prev, hoveredNumber: n };
      }),
    setOfferedNumbers: (offered: readonly NumberInWords[]) => set((prev: EditorState) => (prev.offeredNumbers === offered || (!prev.offeredNumbers.length && !offered.length) ? prev : { ...prev, offeredNumbers: offered })),
    setWrittenNumbers: (of: readonly number[]) => set((prev: EditorState) => (prev.writtenNumbers.join() === of.join() ? prev : { ...prev, writtenNumbers: of })),
    // (only those on the page, as pictures)
    selectCaptions: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selCaptions: new Set([...(add ? prev.selCaptions : []), ...[...ids].filter((id) => prev.captions.some((c) => c.id === id))]), pdfSel: null, pdfBox: null })),
    setCaptionEdit: (edit: EditorState["captionEdit"]) => set({ captionEdit: edit && { ...edit, n: edit.n ?? ++writings } }),
    markCaptionDrawn: (n: number) =>
      set((prev: EditorState) => (prev.captionEdit?.n === n && !prev.captionEdit.drawn ? { ...prev, captionEdit: { ...prev.captionEdit, drawn: true } } : prev)),
    leaveCaptionEdit: (n: number, id: number | null) =>
      set((prev: EditorState) => {
        const edit = prev.captionEdit;
        if (edit?.n !== n) return prev;
        return { ...prev, captionEdit: null, captionLeft: id != null ? { id, n, at: edit.at } : prev.captionLeft };
      }),
    setWordsWriting: (wordsWriting: EditorState["wordsWriting"]) => set({ wordsWriting }),
    captionShown: (id: number) => set((prev: EditorState) => (prev.captionLeft?.id === id ? { ...prev, captionLeft: null } : prev)),
    setTableDraft: (tableDraft: EditorState["tableDraft"]) => set({ tableDraft }),
    setQuickAdd: (q: EditorState["quickAdd"]) => set({ quickAdd: q }),
    addCaption: (text: string, x: number, y: number, arrow?: number, from?: WordsFrom, width?: number, align?: Caption["align"], more?: { size?: number; font?: string; marks?: WordsMark[]; shape?: number; of?: Caption["of"]; branch?: Caption["branch"]; grid?: Caption["grid"]; put?: true }) => {
      const id = doc.getState().nextCaptionId ?? 1;
      doc.edit(more?.grid ? "add table" : "add text", (d) =>
        ops.addCaption(d, {
          text,
          x,
          y,
          ...(arrow != null ? { arrow } : {}),
          ...(from ? { from } : {}),
          ...(width != null && width > 0 ? { width } : {}),
          ...(align ? { align } : {}),
          ...(more?.size ? { size: more.size } : {}),
          ...(more?.font ? { font: more.font } : {}),
          ...(more?.marks?.length ? { marks: more.marks } : {}),
          ...(more?.grid && arrow == null ? { grid: more.grid } : {}),
          ...(more?.shape != null ? { shape: more.shape } : {}),
          // (belonging to a structure - never over an arrow as well)
          ...(more?.of && arrow == null ? { of: more.of } : {}),
          // (a number written so is its compound's at once: utils/compoundNumbers)
          ...(more?.of && "atom" in more.of && arrow == null && writtenAsNumber(d, more.of.atom, text) ? { number: true as const } : {}),
          // (the words of a cycle's arrow - never over an arrow, nor a structure's, as well)
          ...(more?.branch && arrow == null && !more.of ? { branch: more.branch } : {}),
        }),
        more?.put ? gestureStep(tablePut(id)) : undefined,
      );
      return id;
    },
    letGoTable: (id: number) => doc.drop(tablePut(id)),
    // (words each given their own patch, one step: a menu's item reaching the words selected - docs/EDITOR-2D.md, *Selecting*)
    updateCaptions: (patches: readonly (readonly [number, Parameters<EditorState["updateCaption"]>[1]])[], label: string) => {
      if (patches.length) doc.edit(label, (d) => patches.reduce((acc, [id, patch]) => ops.updateCaption(acc, id, asWritten(acc, id, patch)), d));
    },
    updateCaption: (id: number, patch: Parameters<EditorState["updateCaption"]>[1], gesture?: string) =>
      doc.edit(
        patch.grid !== undefined
          ? "change table"
          : patch.text != null
            ? "edit text"
            : patch.width !== undefined
              ? "resize text"
              : patch.align !== undefined
                ? "align text"
                : patch.size !== undefined
                  ? "size text"
                  : patch.font !== undefined
                    ? "change typeface"
                    : patch.lines !== undefined
                      ? "change line spacing"
                      : patch.marks !== undefined
                        ? "mark text"
                        : "move text",
        (d) => ops.updateCaption(d, id, asWritten(d, id, patch)),
        {
          ...(gesture ? gestureStep(`caption:${id}:${gesture}`) : {}),
        },
      ),
    // (all the letters of the words `ids` set otherwise, as one step: in a colour, or none of their own; bold, italic, raised or lowered - or, all of them so, not)
    colourWords: (ids: number[], color: string | null, gesture?: string) =>
      doc.edit("colour text", (d) => ops.markCaptions(d, ids, (c) => marksAll(c.text, c.marks, { color })), gesture ? gestureStep(`colour-words:${gesture}`) : undefined),
    styleWords: (ids: number[], side: "bold" | "italic" | "sup" | "sub") => {
      const take = new Set(ids);
      const all = doc.getState().captions?.filter((c) => take.has(c.id)).flatMap((c) => stylesOf(c.text.length, c.marks)) ?? [];
      const r = toggled(all, side);
      doc.edit("mark text", (d) => ops.markCaptions(d, ids, (c) => marksAll(c.text, c.marks, r)));
    },
    freeCaption: (id: number) => {
      doc.edit("detach text", (d) => ops.updateCaption(d, id, { of: null }));
    },
    // (a scheme's compounds, or a cycle's, numbered in reading order from the number asked, as words under each that belong to it - one step: utils/compoundNumbers)
    numberCompounds: (of: Numbered, from = 1) => {
      doc.edit("number compounds", (d) => numberedAnew(d, of, from));
    },
    // (structures' names put under them, and taken off: utils/nameFollows)
    addNames: (names: readonly NamedHere[]) => {
      doc.edit("add name", (d) => namesAdded(d, names));
    },
    removeNames: (atoms: readonly number[]) => {
      doc.edit("remove name", (d) => namesRemoved(d, atoms));
    },
    // (numbers in words that read as compounds' numbers: tied to them, or said to be words - each one step: utils/numbersFound)
    tieFound: (found: readonly NumberInWords[]) => {
      doc.edit("tie numbers", (d) => foundTied(d, found));
    },
    foundAreWords: (at: readonly { caption: number; from: number; to: number }[]) => {
      doc.edit("mark text", (d) => saidWords(d, at));
    },
    removeCaption: (id: number) => {
      if (doc.edit("delete text", (d) => ops.removeCaption(d, id)))
        set((prev: EditorState) => ({
          ...prev,
          hoveredCaption: prev.hoveredCaption === id ? null : prev.hoveredCaption,
          hoveredNumber: prev.hoveredNumber?.caption === id ? null : prev.hoveredNumber,
          selCaptions: prev.selCaptions.has(id) ? new Set([...prev.selCaptions].filter((c) => c !== id)) : prev.selCaptions,
        }));
    },
  };
}
