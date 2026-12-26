/**
 * The picture a compound's card holds (docs/PDF.md, *A compound's number*):
 * the region of the PDF's page where the compound is drawn, with the caption
 * that gave it its number, drawn again from
 * the PDF by PDFium at the size the card shows it - crisp there, not a
 * page's bitmap made larger - never the structure Meno read from it, which
 * comes only once the compound is placed on the canvas, where it can be
 * checked and edited. Asked for once and kept; PDFium draws it in its own
 * process, so the window is never held up, and the card comes at once with
 * its place held until the picture has.
 */
import { boxPicture } from "../../../../lib/pdf/reader";
import type { Box } from "../../../../lib/pdf/figures";

/** The picture's most, in pixels, and how far a small region is enlarged at most (a structure's box is a hundred points or so). */
export const LENS_MOST = { width: 220, height: 150, enlarge: 1.5 } as const;

/** How many pixels a point of `box` is shown at: its own size - a point a pixel - enlarged a little where small, reduced to fit `LENS_MOST`. */
function lensScale(box: Box): number {
  const w = Math.max(box[2] - box[0], 1);
  const h = Math.max(box[3] - box[1], 1);
  return Math.min(LENS_MOST.enlarge, LENS_MOST.width / w, LENS_MOST.height / h);
}

/** How large a region of `box` (points) is shown in the card, in pixels: its own size - a point a pixel - enlarged a little where small, reduced to fit `LENS_MOST`. */
export function lensSize(box: Box): { width: number; height: number } {
  const k = lensScale(box);
  return { width: Math.max(1, Math.round(Math.max(box[2] - box[0], 1) * k)), height: Math.max(1, Math.round(Math.max(box[3] - box[1], 1) * k)) };
}

/** How large a number's picture is shown at most in the table of a PDF's compounds, in px. */
const CAPTION_MOST = { width: 88, height: 40 };
/** How tall a caption's letters are shown, in px: their boxes, as tall as their typeface, so that a digit stands as tall as one of the table's own (`text-xs`). */
const CAPTION_LETTER_PX = 13;

/** The size a caption's region is shown at in that table: its letters - `tall` points in the PDF - as tall as the table's own; where that is not known, its own size, a point a pixel, or up to one and a half times; made smaller to fit `CAPTION_MOST`. */
export function captionSize(box: Box, tall: number | null): { width: number; height: number } {
  const w = Math.max(box[2] - box[0], 1);
  const h = Math.max(box[3] - box[1], 1);
  const k = Math.min(tall ? CAPTION_LETTER_PX / tall : 1.5, CAPTION_MOST.width / w, CAPTION_MOST.height / h);
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** The most a card's picture of a structure with its caption is shown at, in pixels: past it, all of it is reduced to fit. */
export const LENS_WHOLE = { width: 320, height: 240 } as const;
/** The paper kept round a caption, in points, on each side where it reaches past the structure. */
const CAPTION_MARGIN = 2;

/**
 * The region a compound's card shows (docs/PDF.md, *A compound's number*) and its size, in pixels: the structure's box joined with
 * the region of the caption that gave it its number, with `CAPTION_MARGIN` points more on each side the caption reaches past the
 * structure. Its scale is the structure's own (`lensSize`), so the structure is drawn as large with its caption as without; only
 * where the whole passes `LENS_WHOLE` is all of it reduced to fit.
 */
export function lensRegion(structure: Box, caption: Box): { box: Box; width: number; height: number } {
  const box: Box = [
    caption[0] < structure[0] ? caption[0] - CAPTION_MARGIN : structure[0],
    caption[1] < structure[1] ? caption[1] - CAPTION_MARGIN : structure[1],
    caption[2] > structure[2] ? caption[2] + CAPTION_MARGIN : structure[2],
    caption[3] > structure[3] ? caption[3] + CAPTION_MARGIN : structure[3],
  ];
  const w = Math.max(box[2] - box[0], 1);
  const h = Math.max(box[3] - box[1], 1);
  const k = Math.min(lensScale(structure), LENS_WHOLE.width / w, LENS_WHOLE.height / h);
  return { box, width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** Where a point of a page (in points) lies on a card's picture of `region` shown at `shown` in the window (pixels): a structure lifted from where it is drawn within the picture. */
export function onPicture(region: Box, shown: { left: number; top: number; width: number; height: number }): (x: number, y: number) => { x: number; y: number } {
  const [x0, y0, x1, y1] = region;
  return (x, y) => ({ x: shown.left + ((x - x0) / Math.max(x1 - x0, 1e-6)) * shown.width, y: shown.top + ((y - y0) / Math.max(y1 - y0, 1e-6)) * shown.height });
}

/** The resolution a region is drawn at, in dots an inch, for the size it is shown at on a screen of `ratio` device pixels a pixel: in steps, so a card at a slightly different size reuses the picture drawn. */
export function lensDpi(box: Box, shown: { width: number }, ratio: number): number {
  const perPoint = shown.width / Math.max(box[2] - box[0], 1);
  const dpi = 72 * perPoint * Math.max(1, ratio);
  return Math.min(1200, Math.max(72, Math.ceil(dpi / 48) * 48));
}

/** How many pictures are kept: the oldest is let go past it. */
export const KEPT = 48;

const pictures = new Map<string, string | "asked">();
/** Which lot of pictures is kept: one let go of (`forgetPictures`) while it was being drawn is not kept when it comes. */
let lot = 0;

const keyOf = (sha256: string, page: number, box: Box, dpi: number) => `${sha256}:${page}:${box.map((v) => Math.round(v * 10) / 10).join(",")}:${dpi}`;

/** Lets go of the oldest pictures past `KEPT`. */
function trim(): void {
  for (const [key, url] of pictures) {
    if (pictures.size <= KEPT) return;
    if (url !== "asked") {
      URL.revokeObjectURL(url);
      pictures.delete(key);
    }
  }
}

/**
 * The picture of `box` of a page of a PDF, as a URL an image can show, if it
 * has been drawn - asked for, the first time, and `came` called once it has.
 * None meanwhile, or where it could not be drawn (asked again next time).
 */
export function lensPictureOf(sha256: string, page: number, box: Box, dpi: number, came: () => void = () => {}): string | null {
  const key = keyOf(sha256, page, box, dpi);
  const had = pictures.get(key);
  if (had && had !== "asked") {
    // (used again: the latest to be let go)
    pictures.delete(key);
    pictures.set(key, had);
    return had;
  }
  if (!had) {
    pictures.set(key, "asked");
    const mine = lot;
    boxPicture(sha256, page, box, dpi).then(
      (p) => {
        if (mine !== lot) return;
        pictures.set(key, URL.createObjectURL(new Blob([p.png as BlobPart], { type: "image/png" })));
        trim();
        came();
      },
      () => {
        if (mine === lot) pictures.delete(key);
      },
    );
  }
  return null;
}

/** Lets go of every picture - of a PDF closed, or in a test. */
export function forgetPictures(): void {
  lot++;
  for (const url of pictures.values()) if (url !== "asked") URL.revokeObjectURL(url);
  pictures.clear();
}
