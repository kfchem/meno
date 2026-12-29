/**
 * Pictures of a structure for the clipboard, each carrying Meno's record of
 * it so that the structure comes back when the picture is pasted into Meno:
 *
 * - an EMF - vectors, at the style's own size; molecules in 3D a bitmap in
 *   it, drawn as the canvas draws them (./render3d) - in Office's own clip
 *   format,
 *   which Word and PowerPoint keep as it is on either system and hand back
 *   when the picture is copied again (lib/office/gvml); the record in a
 *   comment of the EMF;
 * - the same EMF on its own, for Windows' other programs;
 * - on Windows, an object for Office to embed, showing that EMF, which a
 *   double-click opens in Meno (made from the record and the EMF by the
 *   app: src-tauri/src/ole.rs);
 * - a PNG for everything else, at the resolution Settings says (Files,
 *   *Copied pictures*: 600 dpi unless changed), the record in a text chunk;
 * - the same picture as a DIB, for Windows' programs that take only a bitmap,
 *   made from the PNG by the app (src-tauri/src/dib.rs).
 *
 * Where Meno serves its objects (Windows, installed), the app hands over the
 * object in place of the clip format and the PNG: Word and PowerPoint take
 * either of those before an object, and an object is what opens in Meno.
 */
import { seenDrawing, seenOnly } from "./utils/stacks";
import { clipboardTakes, type ClipItem, type Flavor } from "../../../lib/clipboard";
import { cfbStreams } from "../../../lib/binary/cfb";
import { textOf, withDpi } from "../../../lib/binary/png";
import { emfComments, layoutEmf, MOST_EMF_BYTES } from "../../../lib/chem/emf";
import { createSVG, SolidsNotDrawn, solidsHeld, type Layout, type LayoutOptions } from "../../../lib/chem/layout2d";
import { levelParts, pictureSvg, type PictureLayout } from "../../../lib/chem/levelledPicture";
import { style3dOf } from "./style3dOf";
import type { DrawingStyle } from "../../../lib/chem/style";
import { gvmlImages, gvmlPicture } from "../../../lib/office/gvml";
import { drawingLayout, seenAsDrawn, type PictureState } from "./fileActions";
import type { PictureLaid } from "./utils/pictureShown";
import type { Drawn } from "./store/types";
import { readRecord } from "./utils/copyPaste";
import { copiedPng, PNG_KEY, rasterFrame, rasterized, recorded, recordOf } from "./copiedPng";
import { solidsImageOn, solidsPicture, type SolidsDrawn } from "./render3d";
import { solidsOnLevels } from "./solidsOnLevels";
import { plexReady } from "./pageGl/valueChips";
import { breath } from "./utils/breath";
import { withLetters } from "./utils/withLetters";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { pictureInHtml } from "../../../lib/pictureHtml";
import { pictureCopiedAt } from "../../../lib/settings/copiedPicture";

export { pictureDpiFor, rasterFrame, rasterized } from "./copiedPng";

/** What a copy says where its molecules in 3D cannot be drawn: no picture of it made, its record and text forms copied. */
export const PICTURE_NOT_MADE = "No picture was made, as the molecules in 3D could not be drawn: what was copied can still be pasted into Meno.";

/** What marks Meno's record in an EMF's comment. */
const EMF_MARK = "MENO";
/** The resolution copied pictures are made at, as Settings says. */
const pictureDpi = () => useAppSettings.getState().pictures.dpi;

const utf8 = new TextEncoder();

/**
 * Meno's record of `part`, and the drawing of it laid out as a picture
 * draws it: its molecules in 3D as seen, and the layout of the rest.
 */
export function laidOut(part: Drawn, aromatic: PictureState, style: DrawingStyle) {
  const record = recordOf(part, style);
  // (the picture, of a stack, the one it shows - of a stack of drawings, the record; the record, all of it: utils/stacks)
  const drawing = seenDrawing(part);
  const seen = drawing.molecules3d ? { ...drawing, molecules3d: seenOnly(drawing.molecules3d) } : drawing;
  return { record, molecules3d: seen.molecules3d ?? [], ...drawingLayout(seen, aromatic, style) };
}

/**
 * Meno's record of `part` and the EMF of it that carries the record - what a
 * copy puts in Office's clip format, and what a document holding the
 * structure as an object keeps and shows. A reaction's arrows and "+" signs
 * are in both; molecules in 3D are a bitmap in the EMF, as the canvas draws
 * them. Where they cannot be drawn, refused (`SolidsNotDrawn`): no picture
 * is made in place of them, and the document keeps the one it has.
 */
export async function structurePicture(part: Drawn, aromatic: PictureState, style: DrawingStyle, dpi = pictureDpi()) {
  // (a measurement's value is as wide as its words in the app's typeface: ready to measure them)
  await plexReady();
  const { record, molecules3d, layout, opts, reach } = laidOut(part, aromatic, style);
  // (the layout then draws them so too, for the PNG)
  const drawn = await solidsOnLevels(molecules3d, layout, style3dOf(aromatic), dpi, reach);
  return { record, layout, opts, ...(await withEmf(record, layout, opts, drawn)) };
}

/** The EMF of `layout`, carrying `record`, its molecules in 3D the bitmaps `drawn`: one for each level they lie on (./solidsOnLevels). */
async function withEmf(record: string, layout: PictureLayout, opts: LayoutOptions, drawn: readonly (SolidsDrawn | null)[]) {
  const comment = utf8.encode(EMF_MARK + record);
  const images: { drawn: SolidsDrawn; png: Uint8Array; part: number }[] = [];
  for (const [part, { layout: on }] of levelParts(layout).entries()) {
    const d = drawn[part];
    const png = d && (await solidsImageOn(d, on).catch(() => null));
    if (d && png) images.push({ drawn: d, png, part });
  }
  await breath();
  // (what room the EMF has for their pixels, shared out among them)
  const room = (MOST_EMF_BYTES - images.reduce((n, i) => n + i.png.length, comment.length)) / Math.max(images.length, 1);
  const solids = images.map((i) => ({ part: i.part, picture: solidsPicture(i.drawn, i.png, MOST_EMF_BYTES - room - i.png.length) }));
  return layoutEmf(layout, opts, comment, levelParts(layout).map((_, part) => solids.find((s) => s.part === part)?.picture));
}

/**
 * The pictures of `part` that go on the clipboard with it: those this
 * platform's clipboard takes (lib/clipboard's clipboardTakes), none made for
 * nothing.
 *
 * A picture of molecules in 3D alone is the canvas they are drawn on - their
 * measurements' values among them, as the canvas draws them - as a PNG,
 * what is written over them (R and S, what each says of itself) laid on it
 * at the same resolution; and Office's clip format carries that PNG. Its EMF
 * is made only where the platform takes one. A picture with anything drawn
 * flat in it carries its EMF in the clip format, its letters and lines drawn
 * as they are, sharp at any size.
 *
 * Where its molecules in 3D cannot be drawn, refused (`SolidsNotDrawn`): no
 * picture at all - not one of the rest alone, which would not be what was
 * copied.
 */
export async function pictureItems(
  part: Drawn,
  aromatic: PictureState,
  style: DrawingStyle,
  platformTakes?: Set<Flavor> | null,
  dpi = pictureDpi(),
  // (whether the pictures are no longer wanted - a copy begun since: none made, then, and what was made let go)
  stale: () => boolean = () => false,
): Promise<ClipItem[]> {
  const takes = platformTakes === undefined ? await clipboardTakes() : platformTakes;
  const wanted = (f: ClipItem["flavor"]) => !takes || takes.has(f);
  // (each step its own task, the page drawn between them: a large picture is made without holding the drawing up)
  // (a measurement's value is as wide as its words in the app's typeface: ready to measure them)
  await plexReady();
  await breath();
  if (stale()) return [];
  const { record, molecules3d, layout, opts, reach } = await withLetters(() => laidOut(part, aromatic, style));
  await breath();
  if (stale()) return [];
  // (drawn a step at a time, the page drawn between them)
  const drawn = await solidsOnLevels(molecules3d, layout, style3dOf(aromatic), dpi, reach, stale);
  await breath();
  if (stale()) return [];
  if (levelParts(layout).some((p, i) => !drawn[i] && solidsHeld(p.layout))) throw new SolidsNotDrawn();
  // (a bitmap, where the platform takes one, is made from the PNG by the app: clipboard.rs `bitmap`)
  // (the resolution its molecules in 3D were drawn at, lower where they are large: said in Settings, where it is chosen - of the last copy, not of one begun before it and done after)
  const zoom = layout.zoom > 0 ? layout.zoom : 1;
  const drawnAt = Math.min(...drawn.map((d) => (d ? (96 * d.pxPerWorld) / zoom : Infinity)));
  const pictured = wanted("gvml") || wanted("png") || wanted("dib");
  const own = onlySolids(layout) && pictured ? await solidsPng(layout, opts, drawn, dpi).catch(() => null) : null;
  if (own) {
    const png = recorded(own, record);
    if (wanted("emf")) await breath();
    const emf = wanted("emf") ? (await withEmf(record, layout, opts, drawn)).emf : null;
    const items: ClipItem[] = [];
    if (wanted("gvml")) items.push({ flavor: "gvml", bytes: gvmlPicture(png, "png", own.widthPt, own.heightPt, "Structure") });
    if (emf) items.push({ flavor: "emf", bytes: emf });
    // (made into an object for Office from this and the EMF, on Windows)
    if (wanted("embed")) items.push({ flavor: "embed", text: record });
    if (wanted("png") || wanted("dib")) items.push({ flavor: "png", bytes: png });
    if (!stale()) pictureCopiedAt(dpi, Math.min(drawnAt, own.dpi));
    return items;
  }
  const { emf, widthPt, heightPt } = await withEmf(record, layout, opts, drawn);
  await breath();
  const items: ClipItem[] = [
    { flavor: "gvml", bytes: gvmlPicture(emf, "emf", widthPt, heightPt, "Structure") },
    { flavor: "emf", bytes: emf },
    // (made into an object for Office from this and the EMF, on Windows)
    { flavor: "embed", text: record },
  ].filter((i) => wanted(i.flavor as ClipItem["flavor"])) as ClipItem[];
  let rasterAt = Infinity;
  if (wanted("png") || wanted("dib")) {
    const raster = await copiedPng(layout, opts, record, dpi);
    if (raster) items.push({ flavor: "png", bytes: raster.png });
    if (raster) rasterAt = raster.dpi;
  }
  if (!stale()) pictureCopiedAt(dpi, Math.min(drawnAt, rasterAt, dpi));
  return items;
}

/** Whether `layout` draws molecules in 3D and nothing flat: no bond, label, shape, arrow or stroke of a pen. */
export function onlySolids(layout: Layout): boolean {
  const none = (xs: readonly unknown[] | undefined) => !xs?.length;
  return (
    !none(layout.solids) &&
    [layout.lines, layout.polys, layout.texts, layout.circles, layout.fills, layout.curves, layout.under, layout.shapes, layout.inks].every(none)
  );
}

/**
 * A picture of molecules in 3D alone, as a PNG: the canvas they were drawn
 * on (`drawn`) - their measurements' values among them - on one the size
 * the picture's SVG gives at `wantedDpi` (`rasterFrame`), and what is
 * written over them - R and S, what each says of itself - drawn from the
 * SVG over it, at the same resolution. No second
 * drawing of the molecules: where the two resolutions agree, as they do
 * unless the picture is too large for one, the canvas is copied pixel for
 * pixel. Molecules on several levels of the page were each drawn on a
 * canvas of its level's (`drawn`, from the back): one after another. Its size in points, for Office, is its pixels at its resolution.
 */
export async function solidsPng(
  layout: PictureLayout,
  opts: LayoutOptions,
  drawn: readonly (SolidsDrawn | null)[],
  wantedDpi: number,
): Promise<{ png: Uint8Array; dpi: number; widthPt: number; heightPt: number } | null> {
  if (typeof document === "undefined") return null;
  // (what is over the molecules, theirs drawn under it here)
  const over = (l: Layout) => rasterFrame(createSVG({ ...l, solidsImage: { href: "", bounds: l.bounds } }, opts, "drawn"), wantedDpi);
  const frame = over(layout);
  if (!frame.view || !frame.perUnit) return null;
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  for (const [i, part] of levelParts(layout).entries()) {
    const d = drawn[i];
    if (!d) continue;
    // (the molecules where the SVG would put them: its view's unit is the layout's, y down)
    const x = (d.bounds.min.x - frame.view[0]) * frame.perUnit;
    const y = (-d.bounds.max.y - frame.view[1]) * frame.perUnit;
    const k = frame.perUnit / d.pxPerWorld;
    if (Math.abs(k - 1) < 1e-6) ctx.drawImage(d.canvas, Math.round(x), Math.round(y));
    else ctx.drawImage(d.canvas, x, y, d.canvas.width * k, d.canvas.height * k);
    if (!part.layout.solidsTexts?.length && !part.layout.measures?.some((m) => !m.chip)) continue;
    const url = URL.createObjectURL(new Blob([over(part.layout).svg], { type: "image/svg+xml" }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) return null;
  return {
    png: new Uint8Array(await blob.arrayBuffer()),
    dpi: frame.dpi,
    widthPt: (frame.width * 72) / frame.dpi,
    heightPt: (frame.height * 72) / frame.dpi,
  };
}

/** What an Export to PNG says where a picture so large cannot be drawn; the card it is asked in says what can be (ExportSize). */
export const PNG_TOO_LARGE = "The picture is too large to draw at this width and resolution, so nothing was saved.";

/**
 * `part` as a PNG file (Export), `dpi` dots to the inch of the size it is
 * written at - its own, or as much smaller as `wide` asks, in millimetres
 * (lib/picture/askedWidth) - which the file says, so that it opens at that
 * size. Drawn as a copy's PNG is: molecules in 3D alone the canvas they are
 * drawn on (`solidsPng`), all else its SVG, its letters shapes
 * (`rasterized`) - with the `pictures` on the page under it, as Export's SVG
 * has them - and with no record of Meno's in it. Refused where its molecules
 * in 3D cannot be drawn (`SolidsNotDrawn`), or where it is too large: never
 * at a lower resolution than asked.
 */
export async function drawnPng(part: Drawn, aromatic: PictureState, style: DrawingStyle, dpi: number, pictures: readonly PictureLaid[], wide: number | null): Promise<Uint8Array> {
  const { layout, opts, drawn, factor } = await seenAsDrawn(part, aromatic, style, "drawn", dpi, pictures, wide);
  if (levelParts(layout).some((p, i) => !drawn[i] && solidsHeld(p.layout))) throw new SolidsNotDrawn();
  // (the drawing at its own size with so many dots fewer to the inch is the smaller one at `dpi`; a hair under, so that one a whole
  //  number of pixels wide is not a pixel wider)
  const at = factor === 1 ? dpi : dpi * factor * (1 - 1e-12);
  const made = onlySolids(layout) && !layout.pictures?.length ? await solidsPng(layout, opts, drawn, at) : await rasterized(pictureSvg(layout, opts, "drawn"), at);
  if (!made) throw new Error("the picture could not be drawn");
  if (made.dpi < at) throw new Error(PNG_TOO_LARGE);
  return withDpi(made.png, dpi);
}

/** The structure a picture on the clipboard carries, if it carries one. */
export async function structureInPicture(item: ClipItem): Promise<Drawn | null> {
  if (item.flavor === "html") {
    const png = pictureInHtml(item.text ?? "");
    return png && fromPng(png);
  }
  if (!item.bytes) return null;
  if (item.flavor === "png") return fromPng(item.bytes);
  if (item.flavor === "object") return fromObject(item.bytes);
  if (item.flavor !== "gvml") return null;
  for (const { name, data } of gvmlImages(item.bytes)) {
    const found = /\.emf$/i.test(name) ? fromEmf(data) : /\.png$/i.test(name) ? fromPng(data) : null;
    if (found) return found;
  }
  return null;
}

function fromEmf(emf: Uint8Array): Drawn | null {
  const decoder = new TextDecoder();
  for (const c of emfComments(emf)) {
    const text = decoder.decode(c);
    if (text.startsWith(EMF_MARK)) return readRecord(text.slice(EMF_MARK.length));
  }
  return null;
}

/**
 * An object Meno served for Office (src-tauri/src/ole.rs), as Word or
 * PowerPoint for Mac hand it over: its storage keeps the record in a stream
 * of its own ("Meno"), and the picture it shows, which carries the record
 * too ("MenoPicture").
 */
function fromObject(storage: Uint8Array): Drawn | null {
  const streams = cfbStreams(storage);
  const own = streams?.get("/Meno");
  const record = own ? readRecord(new TextDecoder().decode(own)) : null;
  if (record) return record;
  const picture = streams?.get("/MenoPicture");
  return picture ? fromEmf(picture) : null;
}

function fromPng(png: Uint8Array): Drawn | null {
  const text = textOf(png, PNG_KEY);
  return text ? readRecord(text) : null;
}
