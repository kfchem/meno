/**
 * A copied drawing's PNG, Meno's record in it: made of any picture that has flat things in it (./picture `pictureItems`), and of a drawing
 * that holds nothing in 3D by itself (`flatPicture`), as a page that only shows one copies it (src/web/structure/copying). No molecule in
 * 3D is drawn from here, and no store of a workspace's nor any file is reached (src/web/structure/tiers.test.ts).
 */
import type { ClipItem } from "../../../lib/clipboard";
import { withDpi, withText } from "../../../lib/binary/png";
import type { LayoutOptions } from "../../../lib/chem/layout2d";
import { pictureSvg, type PictureLayout } from "../../../lib/chem/levelledPicture";
import { inPoints, type DrawingStyle } from "../../../lib/chem/style";
import { flatLayout, type PictureState } from "./flatLayout";
import type { Drawn } from "./store/types";
import { breath } from "./utils/breath";
import { recordText } from "./utils/copyRecord";
import { withLetters } from "./utils/withLetters";
import { withoutRuns } from "./workflow/withoutRuns";

/** What names Meno's record in a PNG. */
export const PNG_KEY = "meno-structure";
/** The most pixels a copied picture is made of: past it, its resolution is lowered to fit (a canvas has its limits). */
const MOST_PIXELS = 48_000_000;

/** The longest side of a canvas a picture is drawn on, in pixels. */
const MOST_SIDE = 32_767;

/**
 * The resolution a picture `width` by `height` CSS pixels is made at:
 * `dpi`, or lower where that would come to more than `MOST_PIXELS`, or a
 * side longer than `MOST_SIDE` - a line of words thousands of letters long,
 * kept at full resolution, was a canvas too wide to draw, and its PNG was
 * left off the clipboard.
 */
export function pictureDpiFor(width: number, height: number, dpi: number): number {
  const area = Math.max(width, 1) * Math.max(height, 1) * (dpi / 96) ** 2;
  const byArea = area <= MOST_PIXELS ? dpi : Math.floor(dpi * Math.sqrt(MOST_PIXELS / area));
  const bySide = Math.floor((MOST_SIDE * 96) / Math.max(width, height, 1));
  return Math.max(1, Math.min(byArea, bySide));
}

/** Meno's record of `part`, as its pictures carry it. */
export const recordOf = (part: Drawn, style: DrawingStyle): string =>
  // (the bond's printed length always said: a copy pasted into a workspace of another style is converted; the runs a step carries left to
  //  the clipboard's own record: a picture in a document is kept with it, read back and drawn again each time it is opened there)
  recordText({ ...part, ...(part.flow ? { flow: withoutRuns(part.flow) } : {}), bondPt: part.bondPt ?? style.bondLengthPt, labelPt: part.labelPt ?? inPoints(style.fontSize, style) });

/** `made`, a PNG at its resolution, saying that and carrying `record`. */
export const recorded = (made: { png: Uint8Array; dpi: number }, record: string): Uint8Array => withText(withDpi(made.png, made.dpi), PNG_KEY, record);

/** `layout` as a PNG that carries `record`, at `dpi` or lower where it is large, and the resolution it has; null where it cannot be drawn. */
export async function copiedPng(layout: PictureLayout, opts: LayoutOptions, record: string, dpi: number): Promise<{ png: Uint8Array; dpi: number } | null> {
  // (its letters drawn, not text: an image is drawn by itself, and the web view reads a typeface it carries too late for the
  // first drawing, and may be given none the chemist or Meno installed - lib/chem/svgOutlines)
  const svg = pictureSvg(layout, opts, "drawn");
  await breath();
  const raster = await rasterized(svg, dpi).catch(() => null);
  return raster && { png: recorded(raster, record), dpi: raster.dpi };
}

/** The picture of `part`, a drawing that holds nothing in 3D, as `pictureItems` makes it for a clipboard that takes a PNG and no other picture. */
export async function flatPicture(part: Drawn, aromatic: PictureState, style: DrawingStyle, dpi: number): Promise<ClipItem[]> {
  const { layout, opts } = await withLetters(() => flatLayout(part, aromatic, style));
  const made = await copiedPng(layout, opts, recordOf(part, style), dpi);
  return made ? [{ flavor: "png", bytes: made.png }] : [];
}

/**
 * An SVG of layout2d's `createSVG` made ready to be drawn at `wantedDpi` -
 * or lower where it is large (`pictureDpiFor`): its size whole pixels at
 * that resolution, and its view widened to match, so that the drawing is
 * drawn at its own scale exactly, the part of a pixel left over blank on
 * the right and below. Drawn from the size it said, a browser takes an
 * image's size in whole pixels (WebKit: 278.9 as 278) and the drawing was
 * squeezed to them - its bonds a little short, and not alike across and down.
 * With it, the view (x, y, width, height, in the layout's unit, y down) and
 * the pixels to that unit, where the SVG says them.
 */
export function rasterFrame(
  svg: string,
  wantedDpi: number,
): { svg: string; width: number; height: number; dpi: number; view?: number[]; perUnit?: number } {
  const head = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  const attr = (name: string) => Number(new RegExp(` ${name}="([^"]+)"`).exec(head)?.[1]);
  const width = attr("width");
  const height = attr("height");
  const view = / viewBox="([^"]+)"/.exec(head)?.[1].trim().split(/\s+/).map(Number) ?? [];
  const dpi = pictureDpiFor(width > 0 ? width : 1, height > 0 ? height : 1, wantedDpi);
  const scale = dpi / 96;
  const W = Math.max(1, Math.ceil((width > 0 ? width : 1) * scale));
  const H = Math.max(1, Math.ceil((height > 0 ? height : 1) * scale));
  if (!(width > 0 && height > 0) || view.length !== 4 || !view.every(Number.isFinite) || !(view[2] > 0)) return { svg, width: W, height: H, dpi };
  // (pixels to the view's unit, at that resolution: kept, the view made as much larger as the whole pixels are)
  const perUnit = (width / view[2]) * scale;
  const fitted = head
    .replace(/ width="[^"]+"/, ` width="${W}"`)
    .replace(/ height="[^"]+"/, ` height="${H}"`)
    .replace(/ viewBox="[^"]+"/, ` viewBox="${view[0]} ${view[1]} ${W / perUnit} ${H / perUnit}"`);
  return { svg: svg.replace(head, fitted), width: W, height: H, dpi, view, perUnit };
}

/**
 * An SVG drawn at `dpi` - its pixels CSS pixels, 96 to the inch - or lower
 * where it is large (`pictureDpiFor`), at its own scale (`rasterFrame`): as
 * a PNG, and the resolution it was drawn at; null where there is no page to
 * draw it in. Its letters are to be drawn ones (`createSVG`'s "drawn"): text
 * in a typeface an SVG carries is drawn only once the web view has read it,
 * which `decode` does not wait for.
 */
export async function rasterized(
  svg: string,
  wantedDpi: number,
): Promise<{ png: Uint8Array; dpi: number } | null> {
  if (typeof document === "undefined") return null;
  const frame = rasterFrame(svg, wantedDpi);
  const dpi = frame.dpi;
  const url = URL.createObjectURL(new Blob([frame.svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = frame.width;
    canvas.height = frame.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (!blob) return null;
    return {
      png: new Uint8Array(await blob.arrayBuffer()),
      dpi,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
