/**
 * A page of a PDF spread, selected by a click on it (docs/PDF.md, *Pages
 * placed one by one*): only of a PDF at full size, spread, and only a page it
 * has. Moved by a drag or the arrow keys, with the guides; Delete puts it
 * back in its row; Copy and Cut take its PDF.
 */
import type { PdfItem, PdfPageSel } from "../store/types";

/** Whether `page` of `p` can be selected alone: `p` spread, at full size, and the page one of its. */
export function pageSelectable(p: Pick<PdfItem, "spread" | "icon" | "pages"> | undefined, page: number): boolean {
  return !!p && !!p.spread && !p.icon && Number.isInteger(page) && page >= 0 && page < p.pages.length;
}

/** The page selected, kept where its PDF still lies spread with that page (an undo, a gather, an icon made, it taken away: none). */
export function pdfPageHeld(sel: PdfPageSel | null, pdfs: readonly Pick<PdfItem, "id" | "spread" | "icon" | "pages">[]): PdfPageSel | null {
  if (!sel) return sel;
  return pageSelectable(pdfs.find((p) => p.id === sel.id), sel.page) ? sel : null;
}
