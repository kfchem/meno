/**
 * How a typeface draws two letters together, read from its file as the
 * canvas's text renderer reads it - so that a written picture can set the
 * letters where the page does. Written from the OpenType specification (the
 * GPOS and kern tables, and the layout tables they share).
 *
 * The renderer's rule: with a GPOS table, the pairs of its `kern` feature
 * (and of `mark` and `mkmk`, which place marks) in every script and language
 * it lists, each lookup in the order of the file's list; and only without
 * one, the older `kern` table. Many typefaces have both, and some - Times
 * New Roman's file - a GPOS table with no kerning in it: the page does not
 * kern those, though a browser, which then goes to the older table, does.
 */

/** How much nearer (below 0) or farther the second glyph stands for coming after the first, in font units. */
export type Kerning = (left: number, right: number) => number;

const NONE: Kerning = () => 0;

/** The features the text renderer applies GPOS by. */
const FEATURES = new Set(["kern", "mark", "mkmk"]);

/** GPOS lookup types: a pair's adjustment, and one kept further off in the file, of any type. */
const PAIR = 2;
const EXTENSION = 9;

const tagAt = (v: DataView, at: number) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));

/** The kerning of a font file (one face, TrueType or OpenType): none where it has none, or it cannot be read. */
export function readKerning(file: ArrayBuffer): Kerning {
  try {
    const v = new DataView(file);
    const tables = new Map<string, number>();
    for (let i = 0, count = v.getUint16(4); i < count; i++) tables.set(tagAt(v, 12 + 16 * i), v.getUint32(12 + 16 * i + 8));
    const gpos = tables.get("GPOS");
    if (gpos !== undefined) return guarded(gposKerning(v, gpos));
    const kern = tables.get("kern");
    // (the renderer passes the older table by in a font of PostScript outlines)
    return kern !== undefined && !tables.has("CFF ") ? tableKerning(v, kern) : NONE;
  } catch {
    return NONE;
  }
}

/** A pair whose table reaches past the file's end is not kerned. */
function guarded(kerning: Kerning): Kerning {
  return (left, right) => {
    try {
      return kerning(left, right);
    } catch {
      return 0;
    }
  };
}

/** Where a glyph is in a coverage table; -1 where it is not. */
function coverageIndex(v: DataView, at: number, glyph: number): number {
  const format = v.getUint16(at);
  const count = v.getUint16(at + 2);
  const size = format === 1 ? 2 : 6;
  if (format !== 1 && format !== 2) return -1;
  let lo = 0;
  let hi = count - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const rec = at + 4 + size * mid;
    const first = v.getUint16(rec);
    const last = format === 1 ? first : v.getUint16(rec + 2);
    if (glyph < first) hi = mid - 1;
    else if (glyph > last) lo = mid + 1;
    else return format === 1 ? mid : v.getUint16(rec + 4) + glyph - first;
  }
  return -1;
}

/** A glyph's class by a class definition table; 0 where it is given none. */
function classOf(v: DataView, at: number, glyph: number): number {
  const format = v.getUint16(at);
  if (format === 1) {
    const k = glyph - v.getUint16(at + 2);
    return k >= 0 && k < v.getUint16(at + 4) ? v.getUint16(at + 6 + 2 * k) : 0;
  }
  if (format !== 2) return 0;
  let lo = 0;
  let hi = v.getUint16(at + 2) - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const rec = at + 4 + 6 * mid;
    if (glyph < v.getUint16(rec)) hi = mid - 1;
    else if (glyph > v.getUint16(rec + 2)) lo = mid + 1;
    else return v.getUint16(rec + 4);
  }
  return 0;
}

/** How many of the low `bits` of a value record's format are set: how many values come before the next, or in all. */
const valuesIn = (format: number, bits = 16) => {
  let n = 0;
  for (let k = 0; k < bits; k++) if (format & (1 << k)) n++;
  return n;
};
/** The bit of a value record's format that says it holds an advance's change. */
const X_ADVANCE = 4;

/** The change of a glyph's advance in a value record; 0 where it holds none. */
const advanceIn = (v: DataView, at: number, format: number) => (format & X_ADVANCE ? v.getInt16(at + 2 * valuesIn(format, 2)) : 0);

function gposKerning(v: DataView, gpos: number): Kerning {
  const features = gpos + v.getUint16(gpos + 6);
  const lookups = gpos + v.getUint16(gpos + 8);
  const used = new Set<number>();
  for (let i = 0, count = v.getUint16(features); i < count; i++) {
    const rec = features + 2 + 6 * i;
    if (!FEATURES.has(tagAt(v, rec))) continue;
    const feature = features + v.getUint16(rec + 4);
    for (let k = 0, n = v.getUint16(feature + 2); k < n; k++) used.add(v.getUint16(feature + 4 + 2 * k));
  }
  // (the pair tables of each lookup used, in the file's order)
  const pairs: number[][] = [];
  for (const i of [...used].sort((a, b) => a - b)) {
    if (i >= v.getUint16(lookups)) continue;
    const lookup = lookups + v.getUint16(lookups + 2 + 2 * i);
    const type = v.getUint16(lookup);
    const tables: number[] = [];
    for (let k = 0, n = v.getUint16(lookup + 4); k < n; k++) {
      const table = lookup + v.getUint16(lookup + 6 + 2 * k);
      if (type === PAIR) tables.push(table);
      else if (type === EXTENSION && v.getUint16(table + 2) === PAIR) tables.push(table + v.getUint32(table + 4));
    }
    if (tables.length) pairs.push(tables);
  }
  if (!pairs.length) return NONE;
  return (left, right) => {
    let sum = 0;
    for (const tables of pairs) {
      for (const table of tables) {
        const change = pairIn(v, table, left, right);
        if (change === null) continue;
        sum += change;
        break;
      }
    }
    return sum;
  };
}

/** What a pair adjustment table says of two glyphs; null where it says nothing, and the lookup's next is asked. */
function pairIn(v: DataView, table: number, left: number, right: number): number | null {
  const covered = coverageIndex(v, table + v.getUint16(table + 2), left);
  if (covered < 0) return null;
  const format = v.getUint16(table);
  const first = v.getUint16(table + 4);
  const second = v.getUint16(table + 6);
  const size = 2 * (valuesIn(first) + valuesIn(second));
  if (format === 1) {
    // (the pairs of this first glyph, by the second, ascending)
    const set = table + v.getUint16(table + 10 + 2 * covered);
    let lo = 0;
    let hi = v.getUint16(set) - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const rec = set + 2 + (2 + size) * mid;
      const glyph = v.getUint16(rec);
      if (right < glyph) hi = mid - 1;
      else if (right > glyph) lo = mid + 1;
      else return advanceIn(v, rec + 2, first);
    }
    return null;
  }
  if (format !== 2) return null;
  const c1 = classOf(v, table + v.getUint16(table + 8), left);
  const c2 = classOf(v, table + v.getUint16(table + 10), right);
  const classes2 = v.getUint16(table + 14);
  if (c1 >= v.getUint16(table + 12) || c2 >= classes2) return null;
  return advanceIn(v, table + 16 + size * (c1 * classes2 + c2), first);
}

/** The older `kern` table, of either header it comes with, its pairs kept as a sorted list (format 0, the only one the renderer reads). */
function tableKerning(v: DataView, kern: number): Kerning {
  const pairs = new Map<number, number>();
  const apple = v.getUint16(kern) === 1;
  const count = apple ? v.getUint32(kern + 4) : v.getUint16(kern + 2);
  let at = kern + (apple ? 8 : 4);
  for (let i = 0; i < count; i++) {
    const coverage = v.getUint16(at + 4);
    const format = apple ? coverage & 0xff : coverage >> 8;
    if (format !== 0) break;
    at += apple ? 8 : 6;
    const n = v.getUint16(at);
    at += 8;
    for (let k = 0; k < n; k++, at += 6) {
      const key = v.getUint16(at) * 0x10000 + v.getUint16(at + 2);
      if (!pairs.has(key)) pairs.set(key, v.getInt16(at + 4));
    }
  }
  return pairs.size ? (left, right) => pairs.get(left * 0x10000 + right) ?? 0 : NONE;
}
