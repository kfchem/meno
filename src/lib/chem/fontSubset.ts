/**
 * A TrueType font cut down to the letters a picture uses, written from the
 * TrueType and OpenType specifications (the font tables, their layouts and
 * their checksums) and nothing else.
 *
 * What is kept: the glyphs of the characters asked for, glyph 0 (`.notdef`),
 * and the glyphs a composite glyph is made of - renumbered, in their old
 * order. What is written: cmap (the Unicode table), glyf and loca, hmtx and
 * hhea, maxp, head, post (format 3, no glyph names), name and OS/2. Hinting
 * programs are left out: the glyphs' own instructions are dropped, and
 * fpgm, prep, cvt and gasp are not written, so the letters are drawn by the
 * reader's own rasteriser from the outlines. The advance widths, and the
 * outlines, are the font's.
 *
 * Pure: the font's bytes are handed in, a font's bytes are handed back. A
 * font with PostScript outlines (an OpenType font with a CFF table) is not
 * read.
 */

const SFNT_TRUETYPE = 0x00010000;
const SFNT_TRUE = 0x74727565; // 'true'

/** Why a font could not be read or cut. */
export class FontSubsetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FontSubsetError";
  }
}

type Table = { offset: number; length: number };

/** A font file, opened: which glyph a character has, and the cutting of it. */
export interface OpenFont {
  readonly unitsPerEm: number;
  readonly glyphCount: number;
  /** The glyph index of a character; 0 where the font has none. */
  glyphOf(codePoint: number): number;
  /** The advance width of a glyph, in font units. */
  advanceOf(glyph: number): number;
  /** The font cut to `codePoints` (those it has), by the name given it. */
  subset(codePoints: Iterable<number>, name: string): Subset;
}

export type Subset = {
  /** The TrueType file. */
  bytes: Uint8Array;
  /** The characters it holds, ascending. */
  codePoints: number[];
  /** How many glyphs it holds, `.notdef` and the parts of composites too. */
  glyphCount: number;
};

const tagOf = (v: DataView, at: number) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));

/** Opens a TrueType font file; throws a FontSubsetError for what it cannot read. */
export function openFont(file: Uint8Array): OpenFont {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file.byteLength < 12) throw new FontSubsetError("not a font file");
  const version = v.getUint32(0);
  if (version !== SFNT_TRUETYPE && version !== SFNT_TRUE) throw new FontSubsetError("not a TrueType font");
  const tables = new Map<string, Table>();
  const count = v.getUint16(4);
  for (let i = 0; i < count; i++) {
    const at = 12 + 16 * i;
    if (at + 16 > file.byteLength) throw new FontSubsetError("the table directory is cut short");
    const offset = v.getUint32(at + 8);
    const length = v.getUint32(at + 12);
    if (offset + length > file.byteLength) throw new FontSubsetError("a table reaches past the file");
    tables.set(tagOf(v, at), { offset, length });
  }
  const need = (tag: string): Table => {
    const t = tables.get(tag);
    if (!t) throw new FontSubsetError(`no ${tag.trim()} table`);
    return t;
  };
  const head = need("head");
  const maxp = need("maxp");
  const hhea = need("hhea");
  const hmtx = need("hmtx");
  const loca = need("loca");
  const glyf = need("glyf");
  const cmap = need("cmap");
  const unitsPerEm = v.getUint16(head.offset + 18);
  const locaFormat = v.getInt16(head.offset + 50);
  const glyphCount = v.getUint16(maxp.offset + 4);
  const metricCount = v.getUint16(hhea.offset + 34);
  if (metricCount < 1 || metricCount > glyphCount) throw new FontSubsetError("the metrics table does not fit the glyphs");

  // ---- the character map: the best Unicode table, format 4 or 12 ----
  const rank = (p: number, e: number) => {
    const order: [number, number][] = [[3, 10], [0, 4], [0, 6], [3, 1], [0, 3], [0, 2], [0, 1], [0, 0]];
    const i = order.findIndex(([a, b]) => a === p && b === e);
    return i < 0 ? 99 : i;
  };
  let best = -1;
  let bestRank = 99;
  const subtables = v.getUint16(cmap.offset + 2);
  for (let i = 0; i < subtables; i++) {
    const at = cmap.offset + 4 + 8 * i;
    const r = rank(v.getUint16(at), v.getUint16(at + 2));
    const offset = cmap.offset + v.getUint32(at + 4);
    const format = v.getUint16(offset);
    if (r < bestRank && (format === 4 || format === 12)) {
      best = offset;
      bestRank = r;
    }
  }
  if (best < 0) throw new FontSubsetError("no Unicode character map it can read");
  const format = v.getUint16(best);
  const glyphOf = (cp: number): number => {
    if (format === 12) {
      let lo = 0;
      let hi = v.getUint32(best + 12) - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const g = best + 16 + 12 * mid;
        if (cp < v.getUint32(g)) hi = mid - 1;
        else if (cp > v.getUint32(g + 4)) lo = mid + 1;
        else return v.getUint32(g + 8) + (cp - v.getUint32(g));
      }
      return 0;
    }
    if (cp > 0xffff) return 0;
    const segs = v.getUint16(best + 6) >> 1;
    const ends = best + 14;
    const starts = ends + 2 * segs + 2;
    const deltas = starts + 2 * segs;
    const ranges = deltas + 2 * segs;
    let lo = 0;
    let hi = segs - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (v.getUint16(ends + 2 * mid) < cp) lo = mid + 1;
      else hi = mid;
    }
    if (v.getUint16(starts + 2 * lo) > cp || v.getUint16(ends + 2 * lo) < cp) return 0;
    const delta = v.getUint16(deltas + 2 * lo);
    const offset = v.getUint16(ranges + 2 * lo);
    if (offset === 0) return (cp + delta) & 0xffff;
    const at = ranges + 2 * lo + offset + 2 * (cp - v.getUint16(starts + 2 * lo));
    if (at + 2 > file.byteLength) return 0;
    const g = v.getUint16(at);
    return g === 0 ? 0 : (g + delta) & 0xffff;
  };

  const advanceOf = (g: number) => v.getUint16(hmtx.offset + 4 * Math.min(g, metricCount - 1));
  const bearingOf = (g: number) =>
    g < metricCount ? v.getInt16(hmtx.offset + 4 * g + 2) : v.getInt16(hmtx.offset + 4 * metricCount + 2 * (g - metricCount));
  const glyphStart = (g: number) => (locaFormat === 0 ? 2 * v.getUint16(loca.offset + 2 * g) : v.getUint32(loca.offset + 4 * g));
  const glyphData = (g: number): Uint8Array => {
    const a = glyphStart(g);
    const b = glyphStart(g + 1);
    if (b < a || glyf.offset + b > file.byteLength) throw new FontSubsetError("a glyph reaches past the file");
    return file.subarray(glyf.offset + a, glyf.offset + b);
  };

  /** The glyphs a composite glyph is made of. */
  const partsOf = (data: Uint8Array): number[] => {
    const parts: number[] = [];
    if (data.length < 10) return parts;
    const g = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (g.getInt16(0) >= 0) return parts;
    let at = 10;
    for (;;) {
      const flags = g.getUint16(at);
      parts.push(g.getUint16(at + 2));
      if (!(flags & 0x20)) break;
      at += 4 + componentArgs(flags);
    }
    return parts;
  };

  const nameOf = (id: number): string | undefined => {
    const name = tables.get("name");
    if (!name) return undefined;
    const n = v.getUint16(name.offset + 2);
    const strings = name.offset + v.getUint16(name.offset + 4);
    for (const wanted of [3, 0, 1]) {
      for (let i = 0; i < n; i++) {
        const at = name.offset + 6 + 12 * i;
        if (v.getUint16(at) !== wanted || v.getUint16(at + 6) !== id) continue;
        const length = v.getUint16(at + 8);
        const from = strings + v.getUint16(at + 10);
        if (from + length > file.byteLength) continue;
        let text = "";
        if (wanted === 1) for (let k = 0; k < length; k++) text += String.fromCharCode(v.getUint8(from + k));
        else for (let k = 0; k + 1 < length; k += 2) text += String.fromCharCode(v.getUint16(from + k));
        return text;
      }
    }
    return undefined;
  };

  const subset = (codePoints: Iterable<number>, name: string): Subset => {
    // the characters the font has, and the glyphs they go by
    const wanted = [...new Set(codePoints)].sort((a, b) => a - b);
    const kept: { cp: number; glyph: number }[] = [];
    for (const cp of wanted) {
      const glyph = glyphOf(cp);
      if (glyph > 0 && glyph < glyphCount) kept.push({ cp, glyph });
    }
    // those, .notdef, and the parts of composites, parts of parts too
    const keep = new Set<number>([0, ...kept.map((k) => k.glyph)]);
    const todo = [...keep];
    while (todo.length) {
      for (const part of partsOf(glyphData(todo.pop()!))) {
        if (part >= glyphCount) throw new FontSubsetError("a composite glyph names a glyph the font has not");
        if (!keep.has(part)) {
          keep.add(part);
          todo.push(part);
        }
      }
    }
    const old = [...keep].sort((a, b) => a - b);
    const renumbered = new Map(old.map((g, i) => [g, i]));
    const n = old.length;

    // glyf and loca (long form), hmtx
    const outlines = old.map((g) => rewriteGlyph(glyphData(g), renumbered));
    const glyfBytes = concat(outlines.map(pad4));
    const locaBytes = new Uint8Array(4 * (n + 1));
    const lv = new DataView(locaBytes.buffer);
    let run = 0;
    outlines.forEach((o, i) => {
      lv.setUint32(4 * i, run);
      run += pad4(o).length;
    });
    lv.setUint32(4 * n, run);
    const hmtxBytes = new Uint8Array(4 * n);
    const hv = new DataView(hmtxBytes.buffer);
    old.forEach((g, i) => {
      hv.setUint16(4 * i, advanceOf(g));
      hv.setInt16(4 * i + 2, bearingOf(g));
    });

    // the fixed-size tables, copied, with what changes
    const headBytes = file.slice(head.offset, head.offset + 54);
    const headView = new DataView(headBytes.buffer);
    headView.setUint32(8, 0);
    headView.setInt16(50, 1);
    const hheaBytes = file.slice(hhea.offset, hhea.offset + 36);
    new DataView(hheaBytes.buffer).setUint16(34, n);
    const maxpBytes = file.slice(maxp.offset, maxp.offset + Math.min(maxp.length, 32));
    new DataView(maxpBytes.buffer).setUint16(4, n);
    const postBytes = new Uint8Array(32);
    const post = tables.get("post");
    if (post && post.length >= 32) postBytes.set(file.subarray(post.offset, post.offset + 16));
    new DataView(postBytes.buffer).setUint32(0, 0x00030000);

    const out: [string, Uint8Array][] = [
      ["cmap", cmapOf(kept.map((k) => [k.cp, renumbered.get(k.glyph)!]))],
      ["glyf", glyfBytes],
      ["head", headBytes],
      ["hhea", hheaBytes],
      ["hmtx", hmtxBytes],
      ["loca", locaBytes],
      ["maxp", maxpBytes],
      ["name", nameTable(name, [0, 13, 14].flatMap((id) => (nameOf(id) !== undefined ? [[id, nameOf(id)!] as [number, string]] : [])))],
      ["post", postBytes],
    ];
    const os2 = tables.get("OS/2");
    if (os2) out.push(["OS/2", file.slice(os2.offset, os2.offset + os2.length)]);
    return { bytes: sfnt(out), codePoints: kept.map((k) => k.cp), glyphCount: n };
  };

  return { unitsPerEm, glyphCount, glyphOf, advanceOf, subset };
}

/** The bytes after a composite component's two header words, by its flags. */
function componentArgs(flags: number): number {
  let n = flags & 0x1 ? 4 : 2; // the two arguments, words or bytes
  if (flags & 0x8) n += 2; // one scale
  else if (flags & 0x40) n += 4; // an x scale and a y scale
  else if (flags & 0x80) n += 8; // a two by two
  return n;
}

/** A glyph with its hinting instructions left out and its parts renumbered. */
function rewriteGlyph(data: Uint8Array, renumbered: ReadonlyMap<number, number>): Uint8Array {
  if (data.length < 10) return new Uint8Array(0);
  const g = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const contours = g.getInt16(0);
  if (contours >= 0) {
    const instructionsAt = 10 + 2 * contours;
    const skip = g.getUint16(instructionsAt);
    const head = data.subarray(0, instructionsAt);
    const rest = data.subarray(instructionsAt + 2 + skip);
    const out = new Uint8Array(head.length + 2 + rest.length);
    out.set(head);
    out.set(rest, head.length + 2);
    return out;
  }
  const chunks: Uint8Array[] = [data.slice(0, 10)];
  let at = 10;
  for (;;) {
    const flags = g.getUint16(at);
    const size = 4 + componentArgs(flags);
    const part = data.slice(at, at + size);
    const pv = new DataView(part.buffer);
    pv.setUint16(0, flags & ~0x100);
    pv.setUint16(2, renumbered.get(g.getUint16(at + 2))!);
    chunks.push(part);
    at += size;
    if (!(flags & 0x20)) break;
  }
  return concat(chunks);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Padded with zeros to a multiple of four bytes. */
function pad4(bytes: Uint8Array): Uint8Array {
  if (bytes.length % 4 === 0) return bytes;
  const out = new Uint8Array(bytes.length + 4 - (bytes.length % 4));
  out.set(bytes);
  return out;
}

/** The sum of a table's 32-bit words, as the font directory keeps it. */
function checksum(bytes: Uint8Array): number {
  const padded = pad4(bytes);
  const v = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  let sum = 0;
  for (let i = 0; i < padded.length; i += 4) sum = (sum + v.getUint32(i)) >>> 0;
  return sum;
}

const floorLog2 = (n: number) => 31 - Math.clz32(n);

/** The font file: its directory, then its tables by tag, with the checksums. */
function sfnt(tables: [string, Uint8Array][]): Uint8Array {
  const sorted = [...tables].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const n = sorted.length;
  const headerSize = 12 + 16 * n;
  const total = headerSize + sorted.reduce((s, [, t]) => s + pad4(t).length, 0);
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  v.setUint32(0, SFNT_TRUETYPE);
  v.setUint16(4, n);
  const searchRange = 16 * (1 << floorLog2(n));
  v.setUint16(6, searchRange);
  v.setUint16(8, floorLog2(n));
  v.setUint16(10, 16 * n - searchRange);
  let at = headerSize;
  let headAt = -1;
  sorted.forEach(([tag, bytes], i) => {
    const rec = 12 + 16 * i;
    for (let k = 0; k < 4; k++) out[rec + k] = tag.charCodeAt(k);
    v.setUint32(rec + 4, checksum(bytes));
    v.setUint32(rec + 8, at);
    v.setUint32(rec + 12, bytes.length);
    out.set(bytes, at);
    if (tag === "head") headAt = at;
    at += pad4(bytes).length;
  });
  // the whole file's sum, with the head's own word at nought, is held against a constant
  v.setUint32(headAt + 8, (0xb1b0afba - checksum(out)) >>> 0);
  return out;
}

/** The character map: format 4 for the first plane, and format 12 where there is a character beyond it. */
function cmapOf(pairs: [number, number][]): Uint8Array {
  const bmp = pairs.filter(([cp]) => cp <= 0xffff);
  const wide = pairs.some(([cp]) => cp > 0xffff);
  // segments: runs of consecutive characters on consecutive glyphs
  const segments: [number, number, number][] = [];
  for (const [cp, g] of bmp) {
    const last = segments[segments.length - 1];
    if (last && cp === last[1] + 1 && g - cp === last[2]) last[1] = cp;
    else segments.push([cp, cp, g - cp]);
  }
  segments.push([0xffff, 0xffff, 1 - 0xffff]);
  const segs = segments.length;
  const f4 = new Uint8Array(16 + 8 * segs);
  const f4v = new DataView(f4.buffer);
  f4v.setUint16(0, 4);
  f4v.setUint16(2, f4.length);
  f4v.setUint16(6, 2 * segs);
  const searchRange = 2 * (1 << floorLog2(segs));
  f4v.setUint16(8, searchRange);
  f4v.setUint16(10, floorLog2(segs));
  f4v.setUint16(12, 2 * segs - searchRange);
  segments.forEach(([start, end, delta], i) => {
    f4v.setUint16(14 + 2 * i, end);
    f4v.setUint16(16 + 2 * segs + 2 * i, start);
    f4v.setUint16(16 + 4 * segs + 2 * i, delta & 0xffff);
  });
  const f12 = new Uint8Array(wide ? 16 + 12 * pairs.length : 0);
  if (wide) {
    const v = new DataView(f12.buffer);
    v.setUint16(0, 12);
    v.setUint32(4, f12.length);
    v.setUint32(12, pairs.length);
    pairs.forEach(([cp, g], i) => {
      v.setUint32(16 + 12 * i, cp);
      v.setUint32(20 + 12 * i, cp);
      v.setUint32(24 + 12 * i, g);
    });
  }
  const records: [number, number, number][] = [[0, 3, 0], [3, 1, 0]];
  if (wide) records.push([0, 4, 1], [3, 10, 1]);
  records.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const tableSize = 4 + 8 * records.length;
  const out = new Uint8Array(tableSize + f4.length + f12.length);
  const v = new DataView(out.buffer);
  v.setUint16(2, records.length);
  records.forEach(([platform, encoding, which], i) => {
    v.setUint16(4 + 8 * i, platform);
    v.setUint16(6 + 8 * i, encoding);
    v.setUint32(8 + 8 * i, which === 0 ? tableSize : tableSize + f4.length);
  });
  out.set(f4, tableSize);
  out.set(f12, tableSize + f4.length);
  return out;
}

/** The name table: the typeface's name as given, and the notices the font carried (copyright, licence). */
function nameTable(name: string, carried: [number, string][]): Uint8Array {
  const compact = name.replace(/[^A-Za-z0-9]/g, "");
  const entries: [number, string][] = [...carried, [1, name], [2, "Regular"], [4, name], [6, compact || "Subset"]];
  entries.sort((a, b) => a[0] - b[0]);
  const strings = entries.map(([, text]) => {
    const b = new Uint8Array(2 * text.length);
    const bv = new DataView(b.buffer);
    for (let i = 0; i < text.length; i++) bv.setUint16(2 * i, text.charCodeAt(i));
    return b;
  });
  const head = 6 + 12 * entries.length;
  const out = new Uint8Array(head + strings.reduce((n, s) => n + s.length, 0));
  const v = new DataView(out.buffer);
  v.setUint16(2, entries.length);
  v.setUint16(4, head);
  let at = 0;
  entries.forEach(([id], i) => {
    const r = 6 + 12 * i;
    v.setUint16(r, 3);
    v.setUint16(r + 2, 1);
    v.setUint16(r + 4, 0x409);
    v.setUint16(r + 6, id);
    v.setUint16(r + 8, strings[i].length);
    v.setUint16(r + 10, at);
    out.set(strings[i], head + at);
    at += strings[i].length;
  });
  return out;
}
