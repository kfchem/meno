/**
 * The letters a PDF written by Meno carries (./drawnPages): of each typeface
 * its pages are set in, and of its own bold, italic and bold italic, the
 * letters they use and no others, each numbered by its character, so that
 * the words are found, copied and read aloud as the characters they are.
 *
 * A TrueType file's letters are cut out of it (lib/chem/fontSubset) and
 * carried as a font of the same kind (ISO 32000-1, 9.7.4.3); one that may be
 * carried only whole is carried whole. A file whose outlines are of the
 * other kind (CFF) is carried as drawings of its letters (9.6.5, Type 3).
 * One whose own licence bits forbid putting it in a document is not carried
 * at all (`mayCarry`).
 */
import type { ReadFont } from "../chem/labelFonts";
import { openFont, type OpenFont } from "../chem/fontSubset";
import { nameOf, num, ref, type PdfWriter } from "./write";

/** Where a font file's table lies in it; none, where it has no such table. */
function tableOf(v: DataView, tag: string): { offset: number; length: number } | null {
  if (v.byteLength < 12) return null;
  for (let i = 0; i < v.getUint16(4); i++) {
    const at = 12 + 16 * i;
    if (at + 16 > v.byteLength) return null;
    if ([0, 1, 2, 3].every((k) => v.getUint8(at + k) === tag.charCodeAt(k))) return { offset: v.getUint32(at + 8), length: v.getUint32(at + 12) };
  }
  return null;
}

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/**
 * What a font file's licence bits (OpenType, OS/2 `fsType`) allow of putting
 * it in a document: the letters used, the file whole, or nothing - where it
 * may not be put in one without its maker's leave, or only as pixels. A file
 * that says nothing forbids nothing.
 */
export function mayCarry(bytes: Uint8Array): "letters" | "whole" | "no" {
  const v = viewOf(bytes);
  const os2 = tableOf(v, "OS/2");
  if (!os2 || os2.length < 10) return "letters";
  const bits = v.getUint16(os2.offset + 8);
  // (of the usage bits the most lenient holds, where an old file sets several)
  if ((bits & 0x2 && !(bits & 0xc)) || bits & 0x200) return "no";
  return bits & 0x100 ? "whole" : "letters";
}

/** How a run's letters are drawn: filled; filled and thickened by a line `line` ems wide; or that line alone. */
export type Inked = { how: "fill" | "both" | "line"; line: number };

/** Letters one after another as a page names them: the font's name in the file, and the codes, in hexadecimal. */
export type Codes = { font: string; hex: string; width: number };

/** One typeface in a file being written. */
export interface FontInFile {
  /** Whether it has a letter for the character. */
  has(cp: number): boolean;
  /** The letter for `drawn`, which a reader finds as `read`: its width, as the file has it, in ems. */
  code(drawn: number, read: number, ink: Inked): Codes;
  /** Whether the page draws a run's line itself (its text rendering mode, 9.3.6), or the letters here carry it. */
  readonly lined: boolean;
  /** The fonts written: each by its name on the pages. */
  write(w: PdfWriter): Promise<[string, number][]>;
}

/** A character as a ToUnicode map writes it: UTF-16, in hexadecimal. */
const unicode = (cp: number) => {
  const s = String.fromCodePoint(cp);
  let out = "";
  for (let i = 0; i < s.length; i++) out += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
  return out;
};

const hex = (code: number, digits: number) => code.toString(16).toUpperCase().padStart(digits, "0");

/** The map from a font's codes back to the characters (9.10.3). */
function toUnicode(codes: readonly [code: number, cp: number][], digits: 2 | 4): string {
  const blocks: string[] = [];
  for (let i = 0; i < codes.length; i += 100) {
    const some = codes.slice(i, i + 100);
    blocks.push(`${some.length} beginbfchar\n${some.map(([c, cp]) => `<${hex(c, digits)}> <${unicode(cp)}>`).join("\n")}\nendbfchar\n`);
  }
  return (
    "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n" +
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n" +
    `1 begincodespacerange\n<${"0".repeat(digits)}> <${"F".repeat(digits)}>\nendcodespacerange\n` +
    `${blocks.join("")}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n`
  );
}

const ascii = (s: string) => new TextEncoder().encode(s);

/** Six capital letters before a font's name, which say that not all its letters are there (9.6.4). */
const tagOf = (n: number) => {
  let out = "";
  for (let i = 0, k = n; i < 6; i++, k = Math.floor(k / 26)) out = String.fromCharCode(65 + (k % 26)) + out;
  return out;
};

/** A TrueType typeface: its letters numbered in the order they are met, each number led to its glyph. */
class TrueTypeInFile implements FontInFile {
  readonly lined = false;
  private readonly font: OpenFont;
  private readonly codes = new Map<string, number>();
  private readonly held: { drawn: number; read: number }[] = [];

  constructor(
    private readonly family: string,
    private readonly bytes: Uint8Array,
    private readonly whole: boolean,
    private readonly n: number,
  ) {
    this.font = openFont(bytes);
  }

  has(cp: number): boolean {
    return this.font.glyphOf(cp) > 0;
  }

  private widthOf(cp: number): number {
    return this.font.advanceOf(this.font.glyphOf(cp)) / this.font.unitsPerEm;
  }

  code(drawn: number, read: number): Codes {
    const k = `${drawn}|${read}`;
    let c = this.codes.get(k);
    if (c == null) {
      this.held.push({ drawn, read });
      this.codes.set(k, (c = this.held.length));
    }
    return { font: `F${this.n}`, hex: hex(c, 4), width: this.widthOf(drawn) };
  }

  async write(w: PdfWriter): Promise<[string, number][]> {
    if (!this.held.length) return [];
    const file = this.whole ? this.bytes : this.font.subset(new Set(this.held.map((h) => h.drawn)), "Meno subset").bytes;
    const cut = this.whole ? this.font : openFont(file);
    const v = viewOf(this.bytes);
    const em = (units: number) => num((units * 1000) / this.font.unitsPerEm);
    const head = tableOf(v, "head")!.offset;
    const hhea = tableOf(v, "hhea")!.offset;
    const os2 = tableOf(v, "OS/2");
    const post = tableOf(v, "post");
    const ascent = v.getInt16(hhea + 4);
    const cap = os2 && os2.length >= 90 && v.getUint16(os2.offset) >= 2 ? v.getInt16(os2.offset + 88) : ascent;
    const slant = post && post.length >= 8 ? v.getInt32(post.offset + 4) / 65536 : 0;
    // (what its style is, by the file's own word: Table 123's "italic" flag, and about how wide its stems are)
    const style = v.getUint16(head + 44);
    const name = nameOf(`${this.whole ? "" : `${tagOf(this.n)}+`}${this.family.replace(/\s+/g, "")}`);
    const fontFile = await w.stream(`/Length1 ${file.length}`, file);
    // (a font of Unicode letters: "nonsymbolic", as the format calls it)
    const descriptor = w.add(
      `<< /Type /FontDescriptor /FontName ${name} /Flags ${style & 2 ? 96 : 32} /FontBBox [${[36, 38, 40, 42].map((at) => em(v.getInt16(head + at))).join(" ")}]` +
        ` /ItalicAngle ${num(slant)} /Ascent ${em(ascent)} /Descent ${em(v.getInt16(hhea + 6))} /CapHeight ${em(cap)} /StemV ${style & 1 ? 140 : 80} /FontFile2 ${ref(fontFile)} >>`,
    );
    const glyphs = new Uint8Array(2 * (this.held.length + 1));
    this.held.forEach((h, i) => new DataView(glyphs.buffer).setUint16(2 * (i + 1), cut.glyphOf(h.drawn)));
    const map = await w.stream("", glyphs);
    const own = w.add(
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont ${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >>` +
        ` /FontDescriptor ${ref(descriptor)} /CIDToGIDMap ${ref(map)} /DW 1000 /W [1 [${this.held.map((h) => num(1000 * this.widthOf(h.drawn))).join(" ")}]] >>`,
    );
    const back = await w.stream("", ascii(toUnicode(this.held.map((h, i) => [i + 1, h.read]), 4)));
    return [[`F${this.n}`, w.add(`<< /Type /Font /Subtype /Type0 /BaseFont ${name} /Encoding /Identity-H /DescendantFonts [${ref(own)}] /ToUnicode ${ref(back)} >>`)]];
  }
}

/** How many letters one font of drawings holds: its codes are one byte (9.6.5). */
const DRAWN_MOST = 255;

/** A typeface whose outlines a TrueType font cannot hold: each letter a drawing, its line - where it is drawn with one - its own. */
class DrawnInFile implements FontInFile {
  readonly lined = true;
  private readonly held: { cp: number; read: number; ink: Inked }[] = [];
  private readonly codes = new Map<string, number>();

  constructor(
    private readonly font: ReadFont,
    private readonly n: number,
  ) {}

  has(cp: number): boolean {
    return this.font.charToGlyphIndex(String.fromCodePoint(cp)) > 0;
  }

  private widthOf(cp: number): number {
    return (this.font.charToGlyph(String.fromCodePoint(cp)).advanceWidth ?? 0) / this.font.unitsPerEm;
  }

  code(drawn: number, read: number, ink: Inked): Codes {
    const k = `${drawn}|${read}|${ink.how}|${ink.how === "fill" ? 0 : ink.line}`;
    let c = this.codes.get(k);
    if (c == null) {
      this.codes.set(k, (c = this.held.length));
      this.held.push({ cp: drawn, read, ink });
    }
    return { font: `F${this.n}x${Math.floor(c / DRAWN_MOST)}`, hex: hex((c % DRAWN_MOST) + 1, 2), width: this.widthOf(drawn) };
  }

  /** A letter's drawing, in thousandths of an em, y up. */
  private drawing({ cp, ink }: { cp: number; ink: Inked }): string {
    let at = { x: 0, y: 0 };
    const box = { x0: 0, y0: 0, x1: 0, y1: 0 };
    const p = (x: number, y: number) => {
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, -y);
      box.y1 = Math.max(box.y1, -y);
      return `${num(x)} ${num(-y)}`;
    };
    const to = (x: number, y: number) => {
      at = { x, y };
      return p(x, y);
    };
    let d = "";
    for (const c of this.font.charToGlyph(String.fromCodePoint(cp)).getPath(0, 0, 1000).commands) {
      if (c.type === "M") d += `${to(c.x, c.y)} m\n`;
      else if (c.type === "L") d += `${to(c.x, c.y)} l\n`;
      else if (c.type === "C") d += `${p(c.x1, c.y1)} ${p(c.x2, c.y2)} ${to(c.x, c.y)} c\n`;
      // (a curve with one control point, as the one with two that is the same)
      else if (c.type === "Q") d += `${p((at.x + 2 * c.x1) / 3, (at.y + 2 * c.y1) / 3)} ${p((c.x + 2 * c.x1) / 3, (c.y + 2 * c.y1) / 3)} ${to(c.x, c.y)} c\n`;
      else d += "h\n";
    }
    const line = ink.how === "fill" ? 0 : 1000 * ink.line;
    const box4 = [box.x0 - line / 2, box.y0 - line / 2, box.x1 + line / 2, box.y1 + line / 2].map(num).join(" ");
    const paint = ink.how === "fill" ? "f" : ink.how === "both" ? "B" : "S";
    return `${num(1000 * this.widthOf(cp))} 0 ${box4} d1\n${d ? `${line ? `${num(line)} w 1 j 1 J\n` : ""}${d}${paint}` : ""}`;
  }

  async write(w: PdfWriter): Promise<[string, number][]> {
    const out: [string, number][] = [];
    for (let from = 0; from < this.held.length; from += DRAWN_MOST) {
      const some = this.held.slice(from, from + DRAWN_MOST);
      const drawings: string[] = [];
      for (let i = 0; i < some.length; i++) drawings.push(`/g${i + 1} ${ref(await w.stream("", ascii(this.drawing(some[i]))))}`);
      const back = await w.stream("", ascii(toUnicode(some.map((h, i) => [i + 1, h.read]), 2)));
      const id = w.add(
        // (a box of nothing: each letter's own says how far it reaches)
        `<< /Type /Font /Subtype /Type3 /FontBBox [0 0 0 0] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << ${drawings.join(" ")} >>` +
          ` /Encoding << /Type /Encoding /Differences [1 ${some.map((_, i) => `/g${i + 1}`).join(" ")}] >> /FirstChar 1 /LastChar ${some.length}` +
          ` /Widths [${some.map((h) => num(1000 * this.widthOf(h.cp))).join(" ")}] /Resources << >> /ToUnicode ${ref(back)} >>`,
      );
      out.push([`F${this.n}x${from / DRAWN_MOST}`, id]);
    }
    return out;
  }
}

/** A font file to set words in, and - asked for only where its outlines are not TrueType's - the same file read letter by letter. */
export type FontFile = { bytes: Uint8Array; read: () => Promise<ReadFont> };

/** The typeface - or its bold, italic or bold italic - called `family` in the file being written, the `n`th; null where it may not be put in a document. */
export async function fontInFile(family: string, file: FontFile, n: number): Promise<FontInFile | null> {
  const may = mayCarry(file.bytes);
  if (may === "no") return null;
  return tableOf(viewOf(file.bytes), "glyf") ? new TrueTypeInFile(family, file.bytes, may === "whole", n) : new DrawnInFile(await file.read(), n);
}
