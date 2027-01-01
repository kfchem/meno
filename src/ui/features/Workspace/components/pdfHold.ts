/**
 * What a press held still on a PDF does (docs/PDF.md, *Moving a stack*), as
 * a press held on any other thing on the page does: it takes hold of it -
 * whole, anywhere on it, a page of its pages spread too - and selects it
 * alone. Its words are selected, and a box drawn, by a drag with the select
 * key held as it is pressed (./pdfPress), never by a hold. An icon is taken
 * hold of anywhere - a drag before then moves it at once. One selected
 * already stays with the rest: a drag on an icon so moves the whole
 * selection.
 */
export type PdfHold = "take" | null;

export function pdfHold(p: { icon?: boolean }, at: { selected: boolean }): PdfHold {
  return p.icon && at.selected ? null : "take";
}
