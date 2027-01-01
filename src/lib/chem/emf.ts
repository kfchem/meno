/**
 * The drawing as an enhanced metafile (EMF), the vector picture Windows
 * draws natively and Office on either system keeps as it is: the same
 * lines, shapes and labels as the SVG export draws (createSVG), at the
 * style's own size, and a comment carrying whatever the caller puts there -
 * Meno's record of the structure, so that the picture can be read back.
 *
 * Each shape and label is written twice: as EMF+ (GDI+) records, which
 * Office draws smoothly, and as plain EMF (GDI) records, which it draws
 * with jagged edges but which every reader of EMF understands. A reader
 * that knows EMF+ draws those and passes over the rest ("EMF+ Dual").
 *
 * Molecules in 3D are in it only as the bitmap the canvas drew them as:
 * EMF+ the PNG, GDI the same pixels blended in over the page - fewer of
 * them where they would come to too much (`plainSize`). Without that bitmap
 * no EMF is made of a drawing that holds them.
 *
 * Letters are characters and the name of a typeface, never numbers of a
 * typeface's glyphs: they stay text, in the reader's own typefaces. Those
 * the drawing's typeface has not are named one that has them (./readerFaces).
 *
 * Records follow [MS-EMF] and [MS-EMFPLUS]; every record's size is a
 * multiple of four, which PowerPoint's reader is strict about.
 */
import { familyAndBold, isHeavy, letterPlaces } from "./labelFonts";
import { levelParts, type PictureLayout } from "./levelledPicture";
import { greatest, least } from "./lists";
import { ANY_CHARSET, drawnAsNothing, facesAmong, halfALetter, inkReach, lineAscent, markLift, SIGN_MARKS, takesRoom, type ReaderFace } from "./readerFaces";
import {
  circlePoints,
  labelSetOf,
  lineHalfOf,
  measureLabelBox,
  placeLabel,
  runFont,
  SolidsNotDrawn,
  solidsHeld,
  textSize,
  type Layout,
  type LayoutOptions,
  type Poly,
  type TextItem,
  inTypeface,
} from "./layout2d";

/** Logical units to the pixel: coordinates are whole numbers, so they are kept fine. */
const S = 20;
/**
 * The reference device: 96 pixels to the inch, and so in its whole
 * millimetres on both axes - 1440 pixels are 381 mm, where 1080 would be
 * 285.75, written 286, and a reader going by millimetres drew the picture
 * 0.09% short.
 */
const DEVICE = { px: [1920, 1440], mm: [508, 381], um: [508000, 381000] } as const;

const EMR = {
  HEADER: 1,
  POLYBEZIER: 2,
  POLYGON: 3,
  POLYLINE: 4,
  SETWINDOWEXTEX: 9,
  SETVIEWPORTEXTEX: 11,
  EOF: 14,
  SETMAPMODE: 17,
  SETBKMODE: 18,
  SETPOLYFILLMODE: 19,
  SETTEXTALIGN: 22,
  SETTEXTCOLOR: 24,
  SELECTOBJECT: 37,
  CREATEBRUSHINDIRECT: 39,
  DELETEOBJECT: 40,
  ELLIPSE: 42,
  COMMENT: 70,
  ALPHABLEND: 114,
  EXTCREATEFONTINDIRECTW: 82,
  EXTTEXTOUTW: 84,
  EXTCREATEPEN: 95,
} as const;
const NULL_BRUSH = 0x80000005;
const NULL_PEN = 0x80000008;

/** EMF+ record types. */
const PLUS = {
  HEADER: 0x4001,
  END_OF_FILE: 0x4002,
  OBJECT: 0x4008,
  FILL_POLYGON: 0x400c,
  DRAW_LINES: 0x400d,
  FILL_ELLIPSE: 0x400e,
  DRAW_ELLIPSE: 0x400f,
  DRAW_BEZIERS: 0x4019,
  DRAW_IMAGE: 0x401a,
  DRAW_STRING: 0x401c,
  SET_ANTI_ALIAS_MODE: 0x401e,
  SET_TEXT_RENDERING_HINT: 0x401f,
  SET_INTERPOLATION_MODE: 0x4021,
  SET_PAGE_TRANSFORM: 0x4030,
  DRAW_DRIVER_STRING: 0x4036,
} as const;
/** What starts a comment that holds EMF+ records: "EMF+". */
const PLUS_COMMENT = 0x2b464d45;
/** The metafile signature and the GDI+ version the records are written for (1.1). */
const PLUS_VERSION = 0xdbc01002;
const PLUS_OBJECT = { PEN: 2, IMAGE: 5, FONT: 6, STRING_FORMAT: 7, IMAGE_ATTRIBUTES: 8 } as const;
/** An EMF+ object record's flag saying its object goes on in the next; and how much of an object one record takes (a multiple of 4, so that every part's data is whole words: `largeObject`). */
const CONTINUED = 0x8000;
const OBJECT_PART = 0xfff0;
/** The high bit of a drawing record's flags: its brush is a colour given in place. */
const SOLID = 0x8000;
/** EMF+ has only 64 object slots; the drawing needs a pen per width and a font per size. The last is kept for the one string format, which a font must not take the place of. */
const PLUS_SLOTS = 63;
const FORMAT_SLOT = 63;
/** How far a letter in a typeface of the reader's stays from the picture's edge at the least, in pixels: the page's own letters have its padding. */
const INK_EDGE = 1;
/** InterpolationModeHighQualityBicubic ([MS-EMFPLUS] 2.1.1.16). */
const HIGH_QUALITY_BICUBIC = 7;

/** A record: its type, and a body written by `fill` into a view of `size` bytes. */
class Writer {
  records: Uint8Array[] = [];
  handles = 0;
  add(type: number, size: number, fill: (v: DataView, bytes: Uint8Array) => void): void {
    const total = 8 + size + ((4 - (size % 4)) % 4);
    const bytes = new Uint8Array(total);
    const v = new DataView(bytes.buffer);
    v.setUint32(0, type, true);
    v.setUint32(4, total, true);
    fill(new DataView(bytes.buffer, 8), bytes.subarray(8));
    this.records.push(bytes);
  }
  handle(): number {
    return ++this.handles;
  }
  /**
   * An EMF+ record, in a comment of its own. A picture (a molecule in 3D, or any bitmap placed on the page) is drawn
   * smoothed as it is shrunk or grown to its place: straight before each DrawImage, an EmfPlusSetInterpolationMode record
   * ([MS-EMFPLUS] 2.3.6.4: no data, the mode in the Flags' low byte as the record's diagram shows it) asking for
   * InterpolationModeHighQualityBicubic (2.1.1.16). Without it a pasted molecule in 3D looked soft at the size it was
   * pasted. Before each one, so that it holds whatever drawing state lies between; an EMF with no picture has none.
   */
  plus(type: number, flags: number, size: number, fill: (v: DataView) => void): void {
    if (type === PLUS.DRAW_IMAGE) this.plus(PLUS.SET_INTERPOLATION_MODE, HIGH_QUALITY_BICUBIC, 0, () => {});
    const padded = size + ((4 - (size % 4)) % 4);
    this.add(EMR.COMMENT, 4 + 4 + 12 + padded, (v) => {
      v.setUint32(0, 4 + 12 + padded, true);
      v.setUint32(4, PLUS_COMMENT, true);
      v.setUint16(8, type, true);
      v.setUint16(10, flags, true);
      v.setUint32(12, 12 + padded, true);
      v.setUint32(16, padded, true); // (aligned, as GDI+ writes it)
      fill(new DataView(v.buffer, v.byteOffset + 20, padded));
    });
  }
}

/** A COLORREF (0x00BBGGRR) as EMF+'s opaque ARGB (0xAARRGGBB). */
/** `hex` as it shows `share` of the way from white to it. */
function towardWhite(hex: string, share: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (k: number) => Math.round(255 - (255 - ((n >> k) & 0xff)) * share);
  return `#${[16, 8, 0].map((k) => ch(k).toString(16).padStart(2, "0")).join("")}`;
}

const argb = (c: number) => (0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | ((c >> 16) & 0xff)) >>> 0;

/** A CSS colour as a COLORREF (0x00BBGGRR); black if it is not one this reads. */
export function colorRef(css: string | undefined): number {
  const c = (css ?? "black").trim().toLowerCase();
  const named: Record<string, string> = { black: "#000000", white: "#ffffff" };
  const hex = named[c] ?? c;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(hex);
  const six = short ? short[1] + short[1] + short[2] + short[2] + short[3] + short[3] : /^#([0-9a-f]{6})$/.exec(hex)?.[1];
  if (six) {
    const n = parseInt(six, 16);
    return ((n & 0xff) << 16) | (n & 0xff00) | ((n >> 16) & 0xff);
  }
  const rgb = /^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(c);
  return rgb ? (Number(rgb[3]) << 16) | (Number(rgb[2]) << 8) | Number(rgb[1]) : 0;
}

/**
 * Molecules in 3D drawn as a bitmap, as the canvas draws them: a PNG, the
 * same pixels (RGBA, top row first, not premultiplied, as a canvas gives
 * them), its size in pixels - and the pixels' own, `rgbaSize`, where the
 * same picture is given in fewer of them (`plainSize`) - and where on the
 * page it goes (the drawing's own coordinates).
 */
export type SolidsPicture = {
  png: Uint8Array;
  rgba: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  rgbaSize?: { width: number; height: number };
  bounds: { min: { x: number; y: number }; max: { x: number; y: number } };
};

/**
 * The most bytes an EMF comes to, as far as its GDI bitmap decides it.
 * Windows' clipboard takes one of 35.9 million bytes and refuses one several
 * times that (measured), and a large protein's, four bytes a pixel, was
 * past 190 million: the copy then had no picture to paste.
 */
export const MOST_EMF_BYTES = 35_000_000;
/** The pixels its GDI bitmap has all the same, however large the rest of the EMF is. */
const LEAST_PLAIN_PIXELS = 1_000_000;

/**
 * The size, in pixels, of the GDI bitmap of a picture `width` by `height`
 * pixels in an EMF that holds `held` bytes besides it: the picture's own,
 * or - where that would take the EMF past `MOST_EMF_BYTES` - as much
 * smaller, its shape the same. Only what reads no EMF+ shows it: the PNG
 * that EMF+ draws keeps every pixel.
 */
export function plainSize(width: number, height: number, held: number): { width: number; height: number } {
  const most = Math.max(Math.floor((MOST_EMF_BYTES - held) / 4), LEAST_PLAIN_PIXELS);
  if (width * height <= most) return { width, height };
  const k = Math.sqrt(most / (width * height));
  return { width: Math.max(1, Math.floor(width * k)), height: Math.max(1, Math.floor(height * k)) };
}

/**
 * The drawing `layout` as an EMF, `comment` carried in it (the first record
 * after EMF+'s header), and its size in points; its molecules in 3D the
 * bitmap `solids`, for EMF+ and GDI alike. A layout that holds molecules in
 * 3D is refused (`SolidsNotDrawn`) without that bitmap, or with its pixels
 * not the size it says. A picture whose things lie on several levels of the
 * page (./levelledPicture) is drawn a level at a time, from the back, each
 * with the bitmap of its own molecules: `solids`, one for each of its parts.
 */
export function layoutEmf(
  layout: PictureLayout,
  opts: LayoutOptions,
  comment?: Uint8Array,
  solids?: SolidsPicture | readonly (SolidsPicture | undefined)[],
): { emf: Uint8Array; widthPt: number; heightPt: number } {
  const images = solids && "png" in solids ? [solids] : (solids ?? []);
  const parts = levelParts(layout).map((p, i) => ({ layout: p.layout, solids: images[i] }));
  for (const p of parts) {
    const plain = p.solids && plainOf(p.solids);
    if (solidsHeld(p.layout) && !(p.solids && plain && p.solids.rgba.length === plain.width * plain.height * 4)) throw new SolidsNotDrawn();
  }
  const zoom = layout.zoom > 0 ? layout.zoom : 1;
  const pad = opts.paddingPx / zoom;
  const min = { x: layout.bounds.min.x - pad, y: layout.bounds.min.y - pad };
  const max = { x: layout.bounds.max.x + pad, y: layout.bounds.max.y + pad };
  const L = (world: number) => Math.round(world * zoom * S);
  const ink = colorRef(opts.labelColor);

  // the words first, before anything is written: the picture is as large as
  // they come to in the reader's typefaces
  const set = labelSetOf(opts);
  const family = set.fontFamily ?? "Arial";
  const edge = INK_EDGE / zoom;
  /** The words read already, by typeface: their lines and runs ask for them one by one. */
  const read = new Map<string, Map<string, ReturnType<typeof facesAmong>>>();
  const readAmong = (among: string, own: string) => {
    let of = read.get(own);
    if (!of) read.set(own, (of = new Map()));
    let faces = of.get(among);
    if (!faces) of.set(among, (faces = facesAmong(among, own)));
    return faces;
  };
  type Run = { x: number; y: number; size: number; italic?: boolean; bold?: boolean; weight?: number; text: string };
  /**
   * A run's letters, in the typeface `own`, `among` the words it is a part
   * of, from their `at`-th code unit on: those it has not in one that has
   * them. Each letter's way to the next is that between the places the
   * canvas draws them at, the same in another typeface - but for an emoji,
   * wider in the reader's typeface than on the page: what comes after it
   * stands so much `further` on, in ems.
   */
  const lettersOf = (run: Run, own: string, among: string, at: number) => {
    const font = runFont({ ...run, family: own }, set);
    const parts = readAmong(among, own)(run.text, at);
    const page = letterPlaces(font, run.text);
    let more = 0;
    const further = new Array<number>(page.length).fill(0);
    for (const { text, from, as } of parts)
      [...text].forEach((ch, k) => {
        if (as?.room && takesRoom(ch)) more += Math.max(0, as.room - (page[from + k + 1] - page[from + k]));
        further[from + k + 1] = more;
      });
    return { font, parts, page, further };
  };
  /**
   * A run, in the labels' typeface - or words' own, where they have one:
   * `among` the words it is a part of, from their `at`-th code unit on. It
   * starts `on` further on than on the page, for the emoji before it in its
   * line; `next` is how far on what comes after it does.
   */
  const setRun = (run: Run, color: number, own = family, among = run.text, at = 0, on = 0): { run: SetRun; next: number } => {
    const { font, parts, page, further } = lettersOf(run, own, among, at);
    const places = page.map((x, i) => L(x * run.size + on + further[i] * run.size));
    const next = on + further[further.length - 1] * run.size;
    // (what stands further on than on the page, or further back: with the room the page's words have at the edge)
    if (on < 0) min.x = Math.min(min.x, run.x + places[0] / S / zoom - pad);
    if (next > 0) max.x = Math.max(max.x, run.x + places[places.length - 1] / S / zoom + pad);
    const letters = [...run.text];
    const written = parts.map(({ text, from, as }): SetPart => {
      if (as !== SIGN_MARKS) return { text, places: places.slice(from, from + [...text].length + 1), up: 0, as };
      // (a mark: about the middle of the letter before it, past what has no room, and over a tall one)
      let of = from - 1;
      while (of > 0 && places[of] === places[from]) of--;
      const middle = Math.round((places[of] + places[from]) / 2);
      return { text, places: [middle, middle], up: markLift(text, Math.max(0, greatest(font.hull(letters[of]).map((p) => p.y)))), as };
    });
    // (and no ink of another typeface's letters cut off)
    for (const { text, places: at, up, as } of written)
      if (as)
        [...text].forEach((ch, k) => {
          if (!takesRoom(ch) && as !== SIGN_MARKS) return;
          const reach = inkReach(ch, as, !!run.italic);
          const x = run.x + at[k] / S / zoom;
          min.x = Math.min(min.x, x - reach.left * run.size - edge);
          max.x = Math.max(max.x, x + reach.right * run.size + edge);
          min.y = Math.min(min.y, run.y + (up - reach.down) * run.size - edge);
          max.y = Math.max(max.y, run.y + (up + reach.up) * run.size + edge);
        });
    return { run: { ...run, height: L(run.size), color, family: own, parts: written }, next };
  };
  /** Texts' runs, one after another; `ink` the colour of a text with none of its own, its runs' own before either. */
  const setTexts = (texts: readonly TextItem[]): SetRun[] => {
    // (the text before, where it is a part of more words: a spread line's words are a text each, one after another on one baseline, and each goes on from the one before)
    let before: { text: string; at: number; y: number; next: number } | undefined;
    return texts.flatMap((t) => {
      // (words in a typeface of their own: in it)
      const placed = placeLabel(t, textSize(t, opts, zoom), t.family ? inTypeface(set, t.family) : set);
      const runs = placed.filter((r) => !r.mark && r.text); // (a mark is drawn with the lines and shapes)
      const own = runs.map((r) => r.text).join("");
      // (a line of several, or a word of a spread one: among them all)
      const { text: words, at: start } = t.among ?? { text: own, at: 0 };
      let at = start;
      let on = before && t.among && before.text === words && before.y === t.y && before.at < start ? before.next : 0;
      // (a label: the letter on its atom stays there, off its bonds - its middle, where it is wider itself - and those before it stand further back)
      const onAtom = t.atom == null || t.stack ? -1 : runs.indexOf(placed[t.anchorRun ?? 0]);
      for (let i = 0, from = at; i <= onAtom; from += runs[i++].text.length) {
        const { further } = lettersOf(runs[i], runs[i].family ?? t.family ?? family, words, from);
        on -= (i < onAtom ? further[further.length - 1] : further[1] / 2) * runs[i].size;
      }
      const done = runs.map((r) => {
        const { run, next } = setRun(r, r.color ? colorRef(r.color) : t.color ? colorRef(t.color) : ink, r.family ?? t.family, words, at, on);
        on = t.stack ? 0 : next; // (one on two lines: each run where it is)
        at += r.text.length;
        return run;
      });
      before = t.among && { text: words, at: start, y: t.y, next: on };
      return done;
    });
  };
  const words = parts.map(({ layout }): WordsSet => ({
    labels: setTexts(layout.texts),
    // (what is said over the molecules in 3D, each on its white ground: their measurements' values are in the molecules' bitmap)
    measures: (layout.measures ?? [])
      .filter((m) => !m.chip)
      .map((m) => {
        const box = measureLabelBox(m, family);
        return { box, run: setRun({ x: box.baseline.x, y: box.baseline.y, size: m.size, text: m.text }, colorRef(m.color)).run };
      }),
    overSolids: setTexts(layout.solidsTexts ?? []),
  }));

  const widthPx = (max.x - min.x) * zoom;
  const heightPx = (max.y - min.y) * zoom;


  const w = new Writer();
  // EMF+'s header comes first of all, as it must, saying that the records
  // after it draw the picture twice over
  w.plus(PLUS.HEADER, 0x0001, 16, (v) => {
    v.setUint32(0, PLUS_VERSION, true);
    v.setUint32(4, 1, true); // made for a display, not a printer
    v.setUint32(8, 96, true);
    v.setUint32(12, 96, true);
  });
  if (comment) {
    w.add(EMR.COMMENT, 4 + comment.length, (v, b) => {
      v.setUint32(0, comment.length, true);
      b.set(comment, 4);
    });
  }
  // EMF+: in the reference device's pixels, lines and letters drawn smooth
  w.plus(PLUS.SET_PAGE_TRANSFORM, 2, 4, (v) => v.setFloat32(0, 1, true)); // UnitTypePixel
  w.plus(PLUS.SET_ANTI_ALIAS_MODE, (4 << 1) | 1, 0, () => {}); // SmoothingModeAntiAlias, on
  w.plus(PLUS.SET_TEXT_RENDERING_HINT, 4, 0, () => {}); // TextRenderingHintAntiAlias
  w.add(EMR.SETMAPMODE, 4, (v) => v.setUint32(0, 8, true)); // MM_ANISOTROPIC
  w.add(EMR.SETWINDOWEXTEX, 8, (v) => {
    v.setInt32(0, 1000 * S, true);
    v.setInt32(4, 1000 * S, true);
  });
  w.add(EMR.SETVIEWPORTEXTEX, 8, (v) => {
    v.setInt32(0, 1000, true);
    v.setInt32(4, 1000, true);
  });
  w.add(EMR.SETBKMODE, 4, (v) => v.setUint32(0, 1, true)); // TRANSPARENT
  w.add(EMR.SETPOLYFILLMODE, 4, (v) => v.setUint32(0, 2, true)); // WINDING

  // (its pens, fonts and pictures for EMF+, by what each is: ones for all of it)
  const objects = new Map<string, number>();
  parts.forEach((p, i) => draw(w, p.layout, words[i], opts, { min, max, zoom, objects }, p.solids));
  w.plus(PLUS.END_OF_FILE, 0, 0, () => {});
  w.add(EMR.EOF, 12, (v) => {
    v.setUint32(0, 0, true);
    v.setUint32(4, 16, true);
    v.setUint32(8, 20, true);
  });

  // the header, now that the rest is known
  const description = [..."Meno\0structure\0\0"].map((c) => c.charCodeAt(0));
  const descBytes = description.length * 2 + ((4 - ((description.length * 2) % 4)) % 4);
  const headerSize = 108;
  const header = new Uint8Array(headerSize + descBytes);
  const h = new DataView(header.buffer);
  const body = w.records;
  const total = header.length + body.reduce((n, r) => n + r.length, 0);
  h.setUint32(0, EMR.HEADER, true);
  h.setUint32(4, header.length, true);
  h.setInt32(8, 0, true);
  h.setInt32(12, 0, true);
  h.setInt32(16, Math.max(0, Math.ceil(widthPx) - 1), true);
  h.setInt32(20, Math.max(0, Math.ceil(heightPx) - 1), true);
  h.setInt32(24, 0, true);
  h.setInt32(28, 0, true);
  h.setInt32(32, Math.round((widthPx * 2540) / 96), true);
  h.setInt32(36, Math.round((heightPx * 2540) / 96), true);
  h.setUint32(40, 0x464d4520, true); // " EMF"
  h.setUint32(44, 0x10000, true);
  h.setUint32(48, total, true);
  h.setUint32(52, body.length + 1, true);
  h.setUint16(56, w.handles + 1, true);
  h.setUint32(60, description.length, true);
  h.setUint32(64, headerSize, true);
  h.setUint32(68, 0, true);
  h.setInt32(72, DEVICE.px[0], true);
  h.setInt32(76, DEVICE.px[1], true);
  h.setInt32(80, DEVICE.mm[0], true);
  h.setInt32(84, DEVICE.mm[1], true);
  // no pixel format, not OpenGL (88..99)
  h.setInt32(100, DEVICE.um[0], true);
  h.setInt32(104, DEVICE.um[1], true);
  description.forEach((c, i) => h.setUint16(headerSize + 2 * i, c, true));

  const emf = new Uint8Array(total);
  emf.set(header, 0);
  let at = header.length;
  for (const r of body) {
    emf.set(r, at);
    at += r.length;
  }
  return { emf, widthPt: (widthPx * 72) / 96, heightPt: (heightPx * 72) / 96 };
}

/** The pixels of a picture's GDI bitmap: how many it is across and down. */
const plainOf = (solids: SolidsPicture) => solids.rgbaSize ?? { width: solids.width, height: solids.height };

/** Letters of a run in one typeface: where each stands, and where the last ends, in logical units from the run's start, and how far over its baseline they are set. */
type SetPart = { text: string; places: number[]; up: number; as?: ReaderFace };
/** A run as it is written. */
type SetRun = { x: number; y: number; size: number; italic?: boolean; bold?: boolean; weight?: number; text: string; height: number; color: number; family: string; parts: SetPart[] };
/** The words of a layout, set: its labels' and words' runs, and what is said over its molecules in 3D - measurements' values, each on its white ground, and the runs over those. */
type WordsSet = { labels: SetRun[]; measures: { box: ReturnType<typeof measureLabelBox>; run: SetRun }[]; overSolids: SetRun[] };

/** What `layout` holds, its words set (`words`), written into an EMF, from the back, over what is in it: `min` and `max` the picture's corners, `objects` the EMF+ objects it has so far. */
function draw(
  w: Writer,
  layout: Layout,
  { labels, measures, overSolids }: WordsSet,
  opts: LayoutOptions,
  { min, max, zoom, objects }: { min: { x: number; y: number }; max: { x: number; y: number }; zoom: number; objects: Map<string, number> },
  solids: SolidsPicture | undefined,
): void {
  const plain = solids && plainOf(solids);
  // world to logical units: y down, from the top left
  const X = (x: number) => Math.round((x - min.x) * zoom * S);
  const Y = (y: number) => Math.round((max.y - y) * zoom * S);
  const L = (world: number) => Math.round(world * zoom * S);
  const stroke = colorRef(opts.bondColor);
  const family = opts.fontFamily ?? "Arial";

  const select = (h: number) => w.add(EMR.SELECTOBJECT, 4, (v) => v.setUint32(0, h, true));
  const remove = (h: number) => w.add(EMR.DELETEOBJECT, 4, (v) => v.setUint32(0, h, true));
  const brush = (color: number) => {
    const h = w.handle();
    w.add(EMR.CREATEBRUSHINDIRECT, 16, (v) => {
      v.setUint32(0, h, true);
      v.setUint32(4, 0, true); // BS_SOLID
      v.setUint32(8, color, true);
      v.setUint32(12, 0, true);
    });
    return h;
  };
  const pen = (widthLogical: number, color: number, round = false) => {
    const h = w.handle();
    w.add(EMR.EXTCREATEPEN, 20 + 24, (v) => {
      v.setUint32(0, h, true);
      // no pattern bitmap: offBmi, cbBmi, offBits, cbBits all 0
      // PS_GEOMETRIC | PS_SOLID | PS_ENDCAP_FLAT | PS_JOIN_MITER, as the SVG's butt caps and miter joins;
      // round ends and joins (PS_ENDCAP_ROUND | PS_JOIN_ROUND, both 0) for a curve with round ends
      v.setUint32(20, 0x00010000 | (round ? 0 : 0x00000200 | 0x00002000), true);
      v.setUint32(24, Math.max(1, widthLogical), true);
      v.setUint32(28, 0, true); // BS_SOLID
      v.setUint32(32, color, true);
      v.setUint32(36, 0, true);
      v.setUint32(40, 0, true); // no style entries
    });
    return h;
  };
  const points = (pts: { x: number; y: number }[]) => pts.map((p) => [X(p.x), Y(p.y)] as const);
  // (by a loop, not spread into one call: a long outline overran the stack)
  const bounds = (pts: readonly (readonly [number, number])[], v: DataView) => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    v.setInt32(0, least(xs), true);
    v.setInt32(4, least(ys), true);
    v.setInt32(8, greatest(xs), true);
    v.setInt32(12, greatest(ys), true);
  };
  const poly = (type: number, pts: readonly (readonly [number, number])[]) =>
    w.add(type, 20 + 8 * pts.length, (v) => {
      bounds(pts, v);
      v.setUint32(16, pts.length, true);
      pts.forEach(([x, y], i) => {
        v.setInt32(20 + 8 * i, x, true);
        v.setInt32(24 + 8 * i, y, true);
      });
    });
  /** A circle's box: left, top, right, bottom. */
  const box = (c: { x: number; y: number }, r: number) =>
    [X(c.x - r), Y(c.y + r), X(c.x + r), Y(c.y - r)] as const;
  const ellipse = (c: { x: number; y: number }, r: number) =>
    w.add(EMR.ELLIPSE, 16, (v) => box(c, r).forEach((n, i) => v.setInt32(4 * i, n, true)));

  // EMF+ draws from the same whole logical units, in pixels, so that the
  // two drawings agree to the last
  const px = (logical: number) => logical / S;
  const plusPoints = (v: DataView, at: number, pts: readonly (readonly [number, number])[]) =>
    pts.forEach(([x, y], i) => {
      v.setFloat32(at + 8 * i, px(x), true);
      v.setFloat32(at + 8 * i + 4, px(y), true);
    });
  const plusBox = (v: DataView, at: number, c: { x: number; y: number }, r: number) => {
    const [l, t, rt, b] = box(c, r);
    [l, t, rt - l, b - t].forEach((n, i) => v.setFloat32(at + 4 * i, px(n), true));
  };
  // its pens and fonts, each in a slot of its own while there are slots
  // enough; past that, one of the last two is defined afresh, never the one
  // asked for just before: a record that names two objects - a picture and
  // its attributes - finds both
  let used = -1;
  const slot = () => (objects.size < PLUS_SLOTS ? objects.size : used === PLUS_SLOTS - 1 ? PLUS_SLOTS - 2 : PLUS_SLOTS - 1);
  const object = (key: string, type: number, size: number, fill: (v: DataView) => void) => {
    let id = objects.get(key);
    if (id != null) return (used = id);
    id = slot();
    for (const [k, i] of objects) if (i === id) objects.delete(k);
    w.plus(PLUS.OBJECT, (type << 8) | id, size, fill);
    objects.set(key, id);
    return (used = id);
  };
  // an object too large for one record - a picture - goes in parts, each
  // record saying how large the whole is ([MS-EMFPLUS] 2.3.5.1, EmfPlusObject:
  // "Once TotalObjectSize number of bytes has been read, the next EMF+ record
  // will not be treated as part of the continuing object"). Each part's data
  // is 32-bit aligned (DataSize), so the whole is padded to a word before it
  // is split and the total counts the padding: the parts' data then add up to
  // it exactly. A total short of the parts' sum by the padding is what
  // PowerPoint's PDF export refused (2026-10-21, on Windows); a PNG reads to
  // its last chunk and ignores the zeros after it.
  const largeObject = (key: string, type: number, data: Uint8Array) => {
    if (data.length <= OBJECT_PART) return object(key, type, data.length, (v) => new Uint8Array(v.buffer, v.byteOffset, data.length).set(data));
    const id = slot();
    for (const [k, i] of objects) if (i === id) objects.delete(k);
    const whole = new Uint8Array(data.length + ((4 - (data.length % 4)) % 4));
    whole.set(data);
    for (let at = 0; at < whole.length; at += OBJECT_PART) {
      const part = whole.subarray(at, at + OBJECT_PART);
      w.plus(PLUS.OBJECT, CONTINUED | (type << 8) | id, 4 + part.length, (v) => {
        v.setUint32(0, whole.length, true);
        new Uint8Array(v.buffer, v.byteOffset + 4, part.length).set(part);
      });
    }
    objects.set(key, id);
    return (used = id);
  };
  const plusPen = (widthLogical: number, color = stroke, round = false) =>
    object(`pen ${widthLogical} ${color}${round ? " round" : ""}`, PLUS_OBJECT.PEN, round ? 40 : 32, (v) => {
      v.setUint32(0, PLUS_VERSION, true);
      v.setUint32(4, 0, true);
      // nothing optional - flat ends and mitred joins, as the GDI pen has - or its two ends round (PenDataStartCap | PenDataEndCap)
      v.setUint32(8, round ? 0x2 | 0x4 : 0, true);
      v.setUint32(12, 0, true); // its width in the drawing's own units
      v.setFloat32(16, px(Math.max(1, widthLogical)), true);
      let at = 20;
      if (round) {
        v.setInt32(20, 2, true); // LineCapRound, at its start
        v.setInt32(24, 2, true); // and its end
        at = 28;
      }
      // its brush, a solid colour
      v.setUint32(at, PLUS_VERSION, true);
      v.setUint32(at + 4, 0, true);
      v.setUint32(at + 8, argb(color), true);
    });

  // a pen for each width and colour (selected for GDI; EMF+ names its own in each record)
  const pens = new Map<string, number>();
  const penFor = (widthPx: number, color = stroke) => {
    const width = Math.round(widthPx * S);
    let h = pens.get(`${width} ${color}`);
    if (h == null) {
      h = pen(width, color);
      pens.set(`${width} ${color}`, h);
    }
    select(h);
    return plusPen(width, color);
  };
  const drawLines = (id: number, pts: readonly (readonly [number, number])[]) => {
    w.plus(PLUS.DRAW_LINES, id, 4 + 8 * pts.length, (v) => {
      v.setUint32(0, pts.length, true);
      plusPoints(v, 4, pts);
    });
    poly(EMR.POLYLINE, pts);
  };

  // filled: what lies behind the drawing (rings' fills, parts' highlights),
  // then join caps, then wedges and the like - each in its own colour, a
  // brush for each
  const brushes = new Map<number, number>();
  const brushFor = (color: number) => {
    let h = brushes.get(color);
    if (h == null) {
      h = brush(color);
      brushes.set(color, h);
    }
    select(h);
  };
  const fillPolygon = (pts: readonly (readonly [number, number])[], color: number) => {
    brushFor(color);
    w.plus(PLUS.FILL_POLYGON, SOLID, 8 + 8 * pts.length, (v) => {
      v.setUint32(0, argb(color), true);
      v.setUint32(4, pts.length, true);
      plusPoints(v, 8, pts);
    });
    poly(EMR.POLYGON, pts);
  };
  // under it all, the shapes on the page, one after another: each filled,
  // its line over its fill - a corner where it closes
  for (const m of layout.shapes ?? []) {
    if (m.fill && m.fill.points.length >= 3) {
      select(NULL_PEN);
      fillPolygon(points(m.fill.points), colorRef(m.fill.color));
    }
    if (m.lines.length) {
      select(NULL_BRUSH);
      for (const l of m.lines) {
        if (l.points.length < 2) continue;
        const id = penFor(l.width * zoom, colorRef(l.color));
        drawLines(id, points(l.closed ? [...l.points, l.points[0], l.points[1]] : l.points));
      }
    }
    // (a curved line - an ellipse, a rounded corner - as the Bezier curves it is, smooth however far the picture is enlarged)
    if (m.curve && m.curve.points.length >= 4) {
      select(NULL_BRUSH);
      const id = penFor(m.curve.width * zoom, colorRef(m.curve.color));
      const pts = points(m.curve.points);
      w.plus(PLUS.DRAW_BEZIERS, id, 4 + 8 * pts.length, (v) => {
        v.setUint32(0, pts.length, true);
        plusPoints(v, 4, pts);
      });
      poly(EMR.POLYBEZIER, pts);
    }
  }
  // writing by hand, filled: a marker's see-through for EMF+ - GDI, which
  // has no way to fill faintly, as far toward white as it shows - a pen's solid
  const inkFills = (over: boolean) => {
    const list = (layout.inks ?? []).filter((k) => k.over === over && k.points.length >= 3);
    if (!list.length) return;
    select(NULL_PEN);
    const own = new Map<number, number>();
    for (const k of list) {
      const color = colorRef(k.color);
      const a = Math.max(0, Math.min(1, k.opacity ?? 1));
      const pts = points(k.points);
      w.plus(PLUS.FILL_POLYGON, SOLID, 8 + 8 * pts.length, (v) => {
        v.setUint32(0, ((Math.round(a * 255) << 24) | (argb(color) & 0xffffff)) >>> 0, true);
        v.setUint32(4, pts.length, true);
        plusPoints(v, 8, pts);
      });
      const shown = a < 1 ? colorRef(towardWhite(k.color, a)) : color;
      let h = own.get(shown);
      if (h == null) {
        h = brush(shown);
        own.set(shown, h);
      }
      select(h);
      poly(EMR.POLYGON, pts);
    }
    select(NULL_BRUSH);
    for (const h of own.values()) remove(h);
  };
  inkFills(false);
  const fills = (layout.under ?? []).length + (layout.fills ?? []).length + layout.polys.length;
  if (fills) {
    select(NULL_PEN);
    for (const u of layout.under ?? []) if (u.points.length >= 3) fillPolygon(points(u.points), colorRef(u.color));
    for (const c of layout.fills ?? []) {
      const color = c.color ? colorRef(c.color) : stroke;
      brushFor(color);
      w.plus(PLUS.FILL_ELLIPSE, SOLID, 20, (v) => {
        v.setUint32(0, argb(color), true);
        plusBox(v, 4, c.c, c.r);
      });
      ellipse(c.c, c.r);
    }
    for (const p of layout.polys as Poly[]) {
      if (p.points.length < 3) continue;
      fillPolygon(points(p.points), p.color ? colorRef(p.color) : stroke);
    }
  }
  if (brushes.size) {
    select(NULL_BRUSH);
    for (const h of brushes.values()) remove(h);
  }
  // stroked: aromatic circles, then lines
  if ((layout.circles ?? []).length) {
    select(NULL_BRUSH);
    // (as wide as a plain bond's line, of a structure drawn magnified as that is)
    const width = 2 * lineHalfOf(opts, zoom) * zoom;
    for (const c of layout.circles) {
      const id = penFor(width * (c.times ?? 1), c.color ? colorRef(c.color) : stroke);
      // (an ellipse in perspective, or a part of a circle: as the points round it)
      if (c.arc || (c.squash != null && c.squash < 1)) {
        const pts = points(circlePoints(c, 48));
        w.plus(PLUS.DRAW_LINES, id, 4 + 8 * pts.length, (v) => {
          v.setUint32(0, pts.length, true);
          plusPoints(v, 4, pts);
        });
        poly(EMR.POLYLINE, pts);
        continue;
      }
      w.plus(PLUS.DRAW_ELLIPSE, id, 16, (v) => plusBox(v, 0, c.c, c.r));
      ellipse(c.c, c.r);
    }
  }
  for (const l of layout.lines) {
    const id = penFor(l.widthPx > 0 ? l.widthPx : 1, l.color ? colorRef(l.color) : stroke);
    drawLines(id, points([{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }]));
  }
  // the curves - an electron-pushing arrow's line - as the Bezier curves they are, smooth however far the picture is enlarged
  for (const c of layout.curves ?? []) {
    if (c.points.length < 4) continue;
    const color = c.color ? colorRef(c.color) : stroke;
    const width = L(c.width);
    const key = `${width} ${color}${c.round ? " round" : ""}`;
    let h = pens.get(key);
    if (h == null) {
      h = pen(width, color, !!c.round);
      pens.set(key, h);
    }
    select(h);
    const id = plusPen(width, color, !!c.round);
    const pts = points(c.points);
    w.plus(PLUS.DRAW_BEZIERS, id, 4 + 8 * pts.length, (v) => {
      v.setUint32(0, pts.length, true);
      plusPoints(v, 4, pts);
    });
    poly(EMR.POLYBEZIER, pts);
  }
  if (pens.size) {
    select(NULL_PEN);
    for (const h of pens.values()) remove(h);
  }

  // letters: each run at its pen position on its baseline, at the typeface's
  // own advances - the labels', and what is said over the molecules in 3D -
  // in fonts made as they are first wanted, by size and slant
  const fonts = new Map<string, number>();
  let textColor: number | null = null;
  /** EMF+'s string format that sets a letter where it is told - from its rectangle's left edge, unwrapped, uncut, with no margin - defined when first wanted. */
  let formatted = false;
  const defineFormat = () => {
    if (formatted) return;
    formatted = true;
    w.plus(PLUS.OBJECT, (PLUS_OBJECT.STRING_FORMAT << 8) | FORMAT_SLOT, 60, (v) => {
      v.setUint32(0, PLUS_VERSION, true);
      v.setUint32(4, 0x4 | 0x1000 | 0x4000, true); // NoFitBlackBox, NoWrap, NoClip
      // any language; near the left and the top; digits as they are; no tabs, no hotkeys, no margins
      v.setFloat32(44, 1, true); // Tracking: as wide as the typeface has it
      // no trimming, no tab stops, no ranges
    });
  };
  const writeRun = (run: SetRun) => {
    if (textColor == null) w.add(EMR.SETTEXTALIGN, 4, (v) => v.setUint32(0, 24, true)); // TA_BASELINE | TA_LEFT
    if (textColor !== run.color) {
      w.add(EMR.SETTEXTCOLOR, 4, (v) => v.setUint32(0, run.color, true));
      textColor = run.color;
    }
    for (const part of run.parts) writeLetters(part.text, part.places, part.up ? { ...run, y: run.y + part.up * run.size } : run, part.as);
  };
  /** Letters in one typeface, `places` where each stands, and where the last ends, from the run's start. */
  const writeLetters = (text: string, places: readonly number[], run: Omit<SetRun, "text" | "parts">, as?: ReaderFace) => {
    // (its letters, where each stands and how far it is from there to the next)
    const letters = [...text].flatMap((ch, i) => (halfALetter(ch) ? [] : [{ ch, at: places[i] }]));
    if (!letters.length) return;
    const wayOn = (i: number) => (letters[i + 1]?.at ?? places[places.length - 1]) - letters[i].at;
    const { height, color } = run;
    // (a weight between regular and bold by its face's own family: a program told of a family knows its bold and italic alone)
    const set = as?.face ? { family: as.face, bold: isHeavy(run) } : familyAndBold(run.family, run);
    const named = set.family;
    const charset = as?.charset ?? ANY_CHARSET;
    const face = named.slice(0, 31);
    const italic = !!run.italic;
    const bold = set.bold;
    const key = `${height}${italic ? " italic" : ""}${bold ? " bold" : ""}${named === family ? "" : ` ${named}`}${charset === ANY_CHARSET ? "" : ` ${charset}`}`;
    let h = fonts.get(key);
    if (h == null) {
      h = w.handle();
      const handle = h;
      w.add(EMR.EXTCREATEFONTINDIRECTW, 4 + 92, (v) => {
        v.setUint32(0, handle, true);
        v.setInt32(4, -height, true); // the em, not the cell
        v.setInt32(20, bold ? 700 : 400, true); // FW_BOLD or FW_NORMAL
        if (italic) v.setUint8(24, 1); // lfItalic
        v.setUint8(27, charset);
        v.setUint8(28, 4); // OUT_TT_PRECIS
        v.setUint8(30, 4); // ANTIALIASED_QUALITY
        [...face].forEach((ch, i) => v.setUint16(32 + 2 * i, ch.charCodeAt(0), true));
      });
      fonts.set(key, h);
    }
    select(h);
    const left = X(run.x) + letters[0].at;
    const units = letters.flatMap(({ ch }, i) => {
      const advance = wayOn(i);
      return ch.length === 2 ? [{ unit: ch.charCodeAt(0), dx: advance }, { unit: ch.charCodeAt(1), dx: 0 }] : [{ unit: ch.charCodeAt(0), dx: advance }];
    });

    // EMF+: each letter where GDI's advances put it, and none for what is
    // only drawn with another. A letter beyond the BMP cannot be looked up
    // this way: it is set as a string, by its line's top - as every emoji is
    const placed = letters.map(({ ch, at }) => ({ ch, x: X(run.x) + at })).filter((g) => !drawnAsNothing(g.ch));
    const asString = (ch: string) => ch.length === 2 || (!!as?.room && !!ch.trim());
    const glyphs = placed.filter((g) => !asString(g.ch));
    const plusFont = () =>
      object(`font ${key}`, PLUS_OBJECT.FONT, 24 + 2 * face.length, (v) => {
        v.setUint32(0, PLUS_VERSION, true);
        v.setFloat32(4, px(height), true); // the em
        v.setUint32(8, 0, true); // in the drawing's own units
        v.setUint32(12, (italic ? 2 : 0) | (bold ? 1 : 0), true); // FontStyleItalic, FontStyleBold, or regular
        v.setUint32(16, 0, true);
        v.setUint32(20, face.length, true);
        for (let i = 0; i < face.length; i++) v.setUint16(24 + 2 * i, face.charCodeAt(i), true);
      });
    if (glyphs.length) {
      const id = plusFont();
      const n = glyphs.length;
      w.plus(PLUS.DRAW_DRIVER_STRING, SOLID | id, 16 + 2 * n + 8 * n, (v) => {
        v.setUint32(0, argb(color), true);
        v.setUint32(4, 1, true); // DriverStringOptionsCmapLookup: characters, not glyph numbers
        v.setUint32(8, 0, true); // no transform
        v.setUint32(12, n, true);
        glyphs.forEach((g, i) => {
          v.setUint16(16 + 2 * i, g.ch.charCodeAt(0), true);
          v.setFloat32(16 + 2 * n + 8 * i, px(g.x), true);
          v.setFloat32(16 + 2 * n + 8 * i + 4, px(Y(run.y)), true);
        });
      });
    }
    for (const g of placed) {
      if (!asString(g.ch)) continue;
      defineFormat();
      const id = plusFont();
      w.plus(PLUS.DRAW_STRING, SOLID | id, 28 + 4, (v) => {
        v.setUint32(0, argb(color), true);
        v.setUint32(4, FORMAT_SLOT, true);
        v.setUint32(8, g.ch.length, true); // its code units, one or two
        [px(g.x), px(Y(run.y)) - lineAscent(named) * px(height), 2 * px(height), 2 * px(height)].forEach((n, i) => v.setFloat32(12 + 4 * i, n, true));
        for (let i = 0; i < g.ch.length; i++) v.setUint16(28 + 2 * i, g.ch.charCodeAt(i), true);
      });
    }

    const strBytes = units.length * 2 + ((4 - ((units.length * 2) % 4)) % 4);
    const offString = 8 + 68; // from the record's start: the fixed part
    w.add(EMR.EXTTEXTOUTW, 68 + strBytes + 4 * units.length, (v) => {
      // bounds unknown: 0,0,-1,-1
      v.setInt32(8, -1, true);
      v.setInt32(12, -1, true);
      v.setUint32(16, 1, true); // GM_COMPATIBLE
      const scale = 2540 / 96 / S; // .01 mm to the logical unit
      v.setFloat32(20, scale, true);
      v.setFloat32(24, scale, true);
      v.setInt32(28, left, true);
      v.setInt32(32, Y(run.y), true);
      v.setUint32(36, units.length, true);
      v.setUint32(40, offString, true);
      v.setUint32(44, 0, true); // no options: characters, not glyph numbers
      // no clipping rectangle (48..63)
      v.setUint32(64, offString + strBytes, true);
      units.forEach((u, i) => v.setUint16(68 + 2 * i, u.unit, true));
      units.forEach((u, i) => v.setUint32(68 + strBytes + 4 * i, u.dx, true));
    });
  };
  for (const run of labels) writeRun(run);
  // molecules in 3D: the bitmap they were drawn as, for EMF+ the PNG
  const marks = layout.solids ?? [];
  if (marks.length && solids) {
    // (its attributes: drawn as it is, nothing round it)
    const attributes = object("image attributes", PLUS_OBJECT.IMAGE_ATTRIBUTES, 24, (v) => {
      v.setUint32(0, PLUS_VERSION, true);
      v.setUint32(8, 4, true); // WrapModeClamp, the clamp colour transparent
    });
    const image = new Uint8Array(28 + solids.png.length);
    const iv = new DataView(image.buffer);
    iv.setUint32(0, PLUS_VERSION, true);
    iv.setUint32(4, 1, true); // ImageDataTypeBitmap
    iv.setUint32(8, solids.width, true);
    iv.setUint32(12, solids.height, true);
    iv.setUint32(16, solids.width * 4, true);
    iv.setUint32(20, 0x0026200a, true); // PixelFormat32bppARGB
    iv.setUint32(24, 1, true); // BitmapDataTypeCompressed: the PNG as it is
    image.set(solids.png, 28);
    // (named by its own place in the file: with every slot taken, how many there are stays the same from one picture to the next)
    const id = largeObject(`solids ${w.records.length}`, PLUS_OBJECT.IMAGE, image);
    const l = X(solids.bounds.min.x);
    const t = Y(solids.bounds.max.y);
    const r = X(solids.bounds.max.x);
    const b = Y(solids.bounds.min.y);
    w.plus(PLUS.DRAW_IMAGE, id, 40, (v) => {
      v.setUint32(0, attributes, true);
      v.setUint32(4, 2, true); // UnitTypePixel
      [0, 0, solids.width, solids.height].forEach((n, i) => v.setFloat32(8 + 4 * i, n, true));
      [px(l), px(t), px(r - l), px(b - t)].forEach((n, i) => v.setFloat32(24 + 4 * i, n, true));
    });
  }
  // GDI: the same pixels, blended in over the page - its alpha premultiplied,
  // the rows bottom up, as a DIB has them
  if (marks.length && solids && plain) {
    const { rgba } = solids;
    const { width, height } = plain;
    const l = X(solids.bounds.min.x);
    const t = Y(solids.bounds.max.y);
    const r = X(solids.bounds.max.x);
    const b = Y(solids.bounds.min.y);
    const bits = width * height * 4;
    w.add(EMR.ALPHABLEND, 100 + 40 + bits, (v, bytes) => {
      [l, t, r, b].forEach((n, i) => v.setInt32(4 * i, n, true));
      v.setInt32(16, l, true);
      v.setInt32(20, t, true);
      v.setInt32(24, r - l, true);
      v.setInt32(28, b - t, true);
      v.setUint32(32, 0x01ff0000, true); // AC_SRC_OVER, the constant alpha 255, AC_SRC_ALPHA
      // xSrc, ySrc 0; xformSrc the identity
      v.setFloat32(44, 1, true);
      v.setFloat32(56, 1, true);
      v.setUint32(72, 0, true); // DIB_RGB_COLORS
      v.setUint32(76, 108, true); // where the header is, and the bits, from the record's start
      v.setUint32(80, 40, true);
      v.setUint32(84, 148, true);
      v.setUint32(88, bits, true);
      v.setInt32(92, width, true);
      v.setInt32(96, height, true);
      // BITMAPINFOHEADER: 32 bits a pixel, BI_RGB, bottom up
      v.setUint32(100, 40, true);
      v.setInt32(104, width, true);
      v.setInt32(108, height, true);
      v.setUint16(112, 1, true);
      v.setUint16(114, 32, true);
      v.setUint32(116, 0, true);
      v.setUint32(120, bits, true);
      for (let y = 0; y < height; y++) {
        const from = (height - 1 - y) * width * 4;
        const to = 140 + y * width * 4;
        for (let x = 0; x < width; x++) {
          const i = from + 4 * x;
          const o = to + 4 * x;
          const a = rgba[i + 3];
          bytes[o] = Math.round((rgba[i + 2] * a) / 255);
          bytes[o + 1] = Math.round((rgba[i + 1] * a) / 255);
          bytes[o + 2] = Math.round((rgba[i] * a) / 255);
          bytes[o + 3] = a;
        }
      }
    });
  }

  // what is said over the molecules in 3D: their measurements' lines and
  // fans are in the molecules' bitmap, in depth among the atoms, and their
  // values' chips over them; only what is said over a molecule is written
  // over it, each on its white ground
  if (measures.length) {
    select(NULL_PEN);
    const brushes = new Map<number, number>();
    const fill = (pts: readonly (readonly [number, number])[], color: number, alpha = 1) => {
      w.plus(PLUS.FILL_POLYGON, SOLID, 8 + 8 * pts.length, (v) => {
        v.setUint32(0, ((Math.round(alpha * 255) << 24) | (argb(color) & 0xffffff)) >>> 0, true);
        v.setUint32(4, pts.length, true);
        plusPoints(v, 8, pts);
      });
      let h = brushes.get(color);
      if (h == null) {
        h = brush(color);
        brushes.set(color, h);
      }
      select(h);
      poly(EMR.POLYGON, pts);
    };
    const white = colorRef("#ffffff");
    for (const { box, run } of measures) {
      fill(points([box.min, { x: box.max.x, y: box.min.y }, box.max, { x: box.min.x, y: box.max.y }]), white, 0.9);
      writeRun(run);
    }
    select(NULL_BRUSH);
    for (const h of brushes.values()) remove(h);
  }
  // R, S, E and Z on the molecules in 3D, over them (with no halo: GDI has none to give letters)
  for (const run of overSolids) writeRun(run);
  if (fonts.size) {
    w.add(EMR.SELECTOBJECT, 4, (v) => v.setUint32(0, 0x8000000d, true)); // SYSTEM_FONT
    for (const h of fonts.values()) remove(h);
  }

  // a pen's writing, over everything
  inkFills(true);
}

/** The records of an EMF, as type and body; null if it is not one. */
export function emfRecords(emf: Uint8Array): { type: number; body: Uint8Array }[] | null {
  const v = new DataView(emf.buffer, emf.byteOffset, emf.byteLength);
  if (emf.length < 88 || v.getUint32(0, true) !== EMR.HEADER || v.getUint32(40, true) !== 0x464d4520) return null;
  const out: { type: number; body: Uint8Array }[] = [];
  for (let at = 0; at + 8 <= emf.length; ) {
    const type = v.getUint32(at, true);
    const size = v.getUint32(at + 4, true);
    if (size < 8 || size % 4 || at + size > emf.length) return null;
    out.push({ type, body: emf.subarray(at + 8, at + size) });
    at += size;
    if (type === EMR.EOF) break;
  }
  return out;
}

/** Every comment of an EMF, as what it holds. */
function comments(emf: Uint8Array): Uint8Array[] {
  return (emfRecords(emf) ?? [])
    .filter((r) => r.type === EMR.COMMENT && r.body.length >= 4)
    .map((r) => {
      const n = new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength).getUint32(0, true);
      return r.body.subarray(4, 4 + Math.min(n, r.body.length - 4));
    });
}
const isPlus = (c: Uint8Array) =>
  c.length >= 4 && new DataView(c.buffer, c.byteOffset, 4).getUint32(0, true) === PLUS_COMMENT;

/** What the comments of an EMF carry, its EMF+ drawing aside. */
export function emfComments(emf: Uint8Array): Uint8Array[] {
  return comments(emf).filter((c) => !isPlus(c));
}

/** The EMF+ records of an EMF, in order, as type, flags and data. */
export function emfPlusRecords(emf: Uint8Array): { type: number; flags: number; data: DataView }[] {
  const out: { type: number; flags: number; data: DataView }[] = [];
  for (const c of comments(emf).filter(isPlus)) {
    const v = new DataView(c.buffer, c.byteOffset, c.byteLength);
    for (let at = 4; at + 12 <= c.length; ) {
      const size = v.getUint32(at + 4, true);
      if (size < 12 || at + size > c.length) break;
      out.push({
        type: v.getUint16(at, true),
        flags: v.getUint16(at + 2, true),
        data: new DataView(c.buffer, c.byteOffset + at + 12, v.getUint32(at + 8, true)),
      });
      at += size;
    }
  }
  return out;
}
