import type { NearlyAt } from "../../utils/nearlyRead";
import { gestureStep } from "../../../../../lib/doc/document";
import { pointOfStyle } from "../../restyle";
import { pdfRoom } from "../../../../../lib/pdf/layout";
import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import * as ops from "../../document";
import type { WorkspaceDocument } from "../../document";
import type { EditorState } from "../types";
import { pageSelectable } from "../../utils/pdfPage";

/** Whether two lists of pages' sizes are the same. */
const samePages = (a: readonly (readonly [number, number])[], b: readonly (readonly [number, number])[]) => a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]);

type SetState = StoreApi<EditorState>["setState"];

/**
 * PDFs on the page (docs/PDF.md): edits to the document, so that undo takes
 * them back and Save keeps them; which is under the pointer, the view's.
 * Where each is read in the column is kept with it too, but is no step to
 * undo, as where a text is scrolled to is none: it is amended into every
 * state the document has been in.
 */
export function createPdfsSlice(doc: DocumentStore<WorkspaceDocument>, set: SetState, get: () => EditorState) {
  return {
    setHoveredPdf: (id: number | null) => set({ hoveredPdf: id }),
    // (selected with the rest, as a whole: its words or a box drawn on one let go - one selection)
    // (only those on the page, as pictures)
    selectPdfs: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selPdfs: new Set([...(add ? prev.selPdfs : []), ...[...ids].filter((id) => prev.pdfs.some((p) => p.id === id))]), pdfSel: null, pdfBox: null })),
    togglePdfSel: (id: number) =>
      set((prev: EditorState) => {
        const selPdfs = new Set(prev.selPdfs);
        if (!selPdfs.delete(id)) selPdfs.add(id);
        return { ...prev, selPdfs, pdfSel: null, pdfBox: null };
      }),
    // (a page of one spread, by a click on it: alone - the rest let go, store/oneSelection; again, the same, nothing)
    selectPdfPage: (id: number, page: number) =>
      set((prev: EditorState) =>
        !pageSelectable(prev.pdfs.find((p) => p.id === id), page) || (prev.selPdfPage?.id === id && prev.selPdfPage.page === page) ? prev : { ...prev, selPdfPage: { id, page } },
      ),
    setLitPdf: (id: number | null) => set({ litPdf: id }),
    setColumnWidth: (px: number) => set({ columnWidth: px }),
    setColumnFilled: (on: boolean) => set({ columnFilled: on }),
    setPdfColumnWidth: (px: number) => set({ pdfColumnWidth: px }),
    readPdf: (id: number) => {
      const pdf = get().pdfs.find((p) => p.id === id);
      if (!pdf) return;
      // (from its page on top; read before, from where it was left)
      if (!pdf.reading) doc.amend((d) => ops.updatePdf(d, id, { reading: { at: pdf.page, zoom: 1 } }));
      const open = get().textsOpen && get().pdfShown === id;
      // (and no PDF hovered on the canvas: the column now lies over where it was double-clicked open, and the pointer never
      //  leaves it there as the canvas knows - so that Delete, the page keys or a drop out of it do not act on it unasked)
      set({ pdfShown: id, textsOpen: true, setTableShown: null, conversationShown: null, stepListShown: false, hoveredPdf: null, ...(open ? {} : { pdfFlight: { id, page: pdf.page, to: "column", start: performance.now() } }) });
    },
    showPdf: (id: number) => set({ pdfShown: id, textsOpen: true, setTableShown: null, conversationShown: null, stepListShown: false, hoveredPdf: null }),
    stopReadingPdf: (id: number) => {
      const st = get();
      const pdf = st.pdfs.find((p) => p.id === id);
      if (!pdf?.reading) return;
      const seen = st.textsOpen && st.pdfShown === id;
      // (the column shows what else it holds - store/index - or shuts)
      doc.amend((d) => ops.updatePdf(d, id, { reading: null }));
      if (seen) set({ pdfFlight: { id, page: pdf.page, to: "page", start: performance.now() } });
    },
    setPdfReading: (id: number, reading: { at: number; zoom: number }) => doc.amend((d) => ops.updatePdf(d, id, { reading })),
    readToPage: (id: number, from: number, to: number) =>
      doc.amend((d) => (d.pdfs?.find((p) => p.id === id)?.page === from ? ops.updatePdf(d, id, { page: to }) : d)),
    endPdfFlight: () => set({ pdfFlight: null }),
    setPdfFind: (find: EditorState["pdfFind"]) => set({ pdfFind: find }),
    setTextFind: (find: EditorState["textFind"]) => set({ textFind: find }),
    askPdfMenu: (ask: EditorState["menuAsk"]) => set({ menuAsk: ask }),
    askExport: (ask: EditorState["exportAsk"]) => set({ exportAsk: ask }),
    setFigureChecked: (atoms: readonly number[], checked: boolean) =>
      doc.edit(checked ? "mark as checked" : "mark as not checked", (d) => ops.setFigureChecked(d, atoms, checked)),
    setLabelsChecked: (atoms: readonly number[]) => doc.edit("mark as checked", (d) => ops.setLabelsChecked(d, atoms)),
    setNearlyChecked: (at: NearlyAt) => doc.edit("mark as checked", (d) => ops.setNearlyChecked(d, at)),
    setPdfFlash: (flash: EditorState["pdfFlash"]) => set({ pdfFlash: flash }),
    setPdfWords: (words: EditorState["pdfWords"]) => set({ pdfWords: words }),
    // (words selected let the drawing's selection go: one selection, what is copied)
    setPdfSel: (sel: EditorState["pdfSel"]) =>
      set((prev: EditorState) =>
        sel
          ? { ...prev, pdfSel: sel, pdfBox: null, pdfStructures: null, sel: { atoms: new Set<number>(), bonds: new Set<number>() }, selAnchor: null, sel3d: new Set<number>(), chosen3d: null, selPdfs: new Set<number>() }
          : prev.pdfSel
            ? { ...prev, pdfSel: null }
            : prev,
      ),
    setPdfPicture: (flight: EditorState["pdfPicture"]) => set({ pdfPicture: flight }),
    setPdfLens: (lens: EditorState["pdfLens"]) =>
      set((prev: EditorState) => (prev.pdfLens?.id === lens?.id && prev.pdfLens?.label === lens?.label && prev.pdfLens?.word.left === lens?.word.left && prev.pdfLens?.word.top === lens?.word.top ? prev : { ...prev, pdfLens: lens })),
    setPdfStructureLit: (pick: EditorState["pdfStructureLit"]) =>
      set((prev: EditorState) => (prev.pdfStructureLit?.key === pick?.key && prev.pdfStructureLit?.id === pick?.id && prev.pdfStructureLit?.page === pick?.page ? prev : { ...prev, pdfStructureLit: pick })),
    // (structures picked let the words selected and a box drawn go, and the drawing's selection: one selection, what is copied)
    setPdfStructures: (picked: EditorState["pdfStructures"]) =>
      set((prev: EditorState) =>
        picked
          ? { ...prev, pdfStructures: picked, pdfSel: null, pdfBox: null, sel: { atoms: new Set<number>(), bonds: new Set<number>() }, selAnchor: null, sel3d: new Set<number>(), chosen3d: null, selPdfs: new Set<number>() }
          : prev.pdfStructures
            ? { ...prev, pdfStructures: null }
            : prev,
      ),
    setPdfStructureFlight: (flight: EditorState["pdfStructureFlight"]) => set({ pdfStructureFlight: flight }),
    // (a box drawn lets the words selected go, and the drawing's selection: one selection, what is copied)
    setPdfBox: (box: EditorState["pdfBox"]) =>
      set((prev: EditorState) =>
        box
          ? { ...prev, pdfBox: box, pdfSel: null, pdfStructures: null, sel: { atoms: new Set<number>(), bonds: new Set<number>() }, selAnchor: null, sel3d: new Set<number>(), chosen3d: null, selPictures: new Set<number>(), selTexts: new Set<number>(), selCaptions: new Set<number>(), selPdfs: new Set<number>(), selSlides: new Set<number>(), selShapes: new Set<number>(), selArrows: new Set<number>(), selPluses: new Set<number>(), selInks: new Set<number>(), selCycles: new Set<number>(), selConversations: new Set<number>(), selPushes: new Set<number>(), selMarks: new Set<string>() }
          : prev.pdfBox
            ? { ...prev, pdfBox: null }
            : prev,
      ),
    addPdfs: (pdfs: Parameters<EditorState["addPdfs"]>[0], at: { x: number; y: number }) => {
      // (clear of the PDFs already there, not over them)
      const row = ops.clearOfPdfs(ops.pdfsInRow(pdfs, at, pointOfStyle(doc.getState().style)), doc.getState().pdfs ?? []);
      if (row.length) doc.edit(row.length > 1 ? "add PDFs" : "add PDF", (d) => row.reduce(ops.addPdf, d));
    },
    setPdfPages: (sha256: string, pages: [number, number][]) => {
      const unsaved = (doc.getState().pdfs ?? []).some((p) => p.sha256 === sha256 && !samePages(p.pages, pages));
      if (unsaved) doc.amend((d) => ops.setPdfPages(d, sha256, pages), { unsaved: true, learnt: true });
    },
    movePdf: (id: number, x: number, y: number, gesture?: string) =>
      doc.edit("move PDF", (d) => ops.updatePdf(d, id, { x, y }), gesture ? gestureStep(`pdf:${id}:${gesture}`) : {}),
    turnPdf: (id: number, page: number) => doc.edit("turn page", (d) => ops.updatePdf(d, id, { page })),
    spreadPdf: (id: number, spread: boolean) => doc.edit(spread ? "spread pages" : "gather pages", (d) => ops.updatePdf(d, id, { spread, ...(spread ? { icon: false } : {}) })),
    // (PDFs spread or gathered, made icons or full size, together: one step)
    spreadPdfs: (ids: readonly number[], spread: boolean) =>
      doc.edit(spread ? "spread pages" : "gather pages", (d) => ids.reduce((acc, id) => ops.updatePdf(acc, id, { spread, ...(spread ? { icon: false } : {}) }), d)),
    iconPdfs: (ids: readonly number[], icon: boolean) =>
      doc.edit(icon ? "minimize PDF" : "expand PDF", (d) => ids.reduce((acc, id) => ops.updatePdf(acc, id, { icon, ...(icon ? { spread: false } : {}) }), d)),
    placePdfPage: (id: number, page: number, x: number, y: number, gesture?: string) =>
      doc.edit("move page", (d) => ops.placePdfPage(d, id, page, x, y), gesture ? gestureStep(`pdf-page:${id}:${page}:${gesture}`) : {}),
    pdfPagesInRows: (id: number) => doc.edit("put pages in rows", (d) => ops.updatePdf(d, id, { placed: null })),
    // (made an icon, its pages gathered first; shown full size again, and taken into view - docs/PDF.md, *A PDF*, *On the page*)
    iconPdf: (id: number, icon: boolean) => {
      const was = !!doc.getState().pdfs?.find((x) => x.id === id)?.icon;
      const done = doc.edit(icon ? "minimize PDF" : "expand PDF", (d) => ops.updatePdf(d, id, { icon, ...(icon ? { spread: false } : {}) }));
      const p = !icon && was && done ? doc.getState().pdfs?.find((x) => x.id === id) : undefined;
      if (p) get().requestShow(pdfRoom(p));
      return done;
    },
    removePdf: (id: number) => {
      if (doc.edit("delete PDF", (d) => ops.removePdf(d, id))) set((prev: EditorState) => ({ ...prev, hoveredPdf: prev.hoveredPdf === id ? null : prev.hoveredPdf }));
    },
  };
}
