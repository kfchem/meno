import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import { readKerning, type Kerning } from "./kerning";
import { readGlyphs, tableGlyphs } from "./labelFonts";
import { IBM_PLEX_SANS } from "./fonts/ibmPlexSans";

const buffer = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const PLEX = buffer(readFileSync(new URL("../../assets/fonts/IBMPlexSans-Regular.ttf", import.meta.url)));

type PageFont = { forEachGlyph(text: string, size: number, spacing: number, each: (glyph: unknown, x: number) => void): number };
/** The font reader of the text renderer the page is drawn with: the part of its file that runs in its worker, run here. */
function pageReader(): (file: ArrayBuffer) => PageFont {
  const source = readFileSync(new URL("../../../node_modules/troika-three-text/dist/troika-three-text.esm.js", import.meta.url), "utf8");
  const tables = source.split("\n").find((l) => l.startsWith("function typrFactory()"));
  const reader = /\nfunction parserFactory\(Typr, woff2otf\) \{[\s\S]*?\n\}\n/.exec(source)?.[0];
  if (!tables || !reader) throw new Error("the text renderer's font reader is not where it was: see how it kerns now, and lib/chem/kerning.ts");
  return new Function("self", "window", `${tables}\n${reader}\nreturn parserFactory(typrFactory(), () => null);`)(globalThis, globalThis);
}

// ---- a font file with nothing but the tables told of, big-endian ----
const u16 = (...n: number[]) => n.flatMap((x) => [(x >> 8) & 255, x & 255]);
const u32 = (x: number) => [...u16(Math.floor(x / 0x10000)), ...u16(x & 0xffff)];
const tag = (s: string) => [...s].map((c) => c.charCodeAt(0));
function file(tables: Record<string, number[]>): ArrayBuffer {
  const names = Object.keys(tables);
  let at = 12 + 16 * names.length;
  const head = [...u32(0x00010000), ...u16(names.length, 0, 0, 0)];
  const body: number[] = [];
  for (const name of names) {
    head.push(...tag(name), ...u32(0), ...u32(at), ...u32(tables[name].length));
    body.push(...tables[name]);
    at += tables[name].length;
  }
  return new Uint8Array([...head, ...body]).buffer;
}
/** An older kern table: glyph 5 then 7, -80 units; 5 then 9, 12. */
const pairs = [...u16(2, 0, 0, 0), ...u16(5, 7, -80), ...u16(5, 9, 12)];
const KERN = [...u16(0, 1), ...u16(0, 6 + pairs.length, 1), ...pairs];
const APPLE_KERN = [...u32(0x00010000), ...u32(1), ...u32(8 + pairs.length), ...u16(0, 0), ...pairs];
/** A pair table: glyph 5 then 7, -33 units, the advance's change after a placement's. */
const PAIR = [...u16(1, 12, 5, 0, 1, 18), ...u16(1, 1, 5), ...u16(1, 7, 4, -33)];
/** A GPOS table of one feature and one lookup, with one table. */
const gpos = (feature: string, type: number, table: number[]) => {
  const scripts = u16(0);
  const features = [...u16(1), ...tag(feature), ...u16(8), ...u16(0, 1, 0)];
  const lookups = [...u16(1, 4), ...u16(type, 0, 1, 8), ...table];
  return [...u32(0x00010000), ...u16(10, 10 + scripts.length, 10 + scripts.length + features.length), ...scripts, ...features, ...lookups];
};

describe("how a typeface's letters stand together", () => {
  it("is read as the page's text renderer reads it: every pair of the letters, figures and signs of Meno's own typeface", () => {
    const page = pageReader()(PLEX);
    const font = parse(PLEX);
    const kerning = readKerning(PLEX);
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789()[]-,.'/+ "];
    const wide = new Map(letters.map((c) => [c, page.forEachGlyph(c, 1000, 0, () => {})]));
    let kerned = 0;
    const off: string[] = [];
    for (const a of letters) {
      for (const b of letters) {
        let glyphs = 0;
        const both = page.forEachGlyph(a + b, 1000, 0, () => glyphs++);
        if (glyphs < 2) continue; // (a ligature: one glyph)
        const by = Math.round(both - wide.get(a)! - wide.get(b)!);
        if (by) kerned++;
        if (kerning(font.charToGlyphIndex(a), font.charToGlyphIndex(b)) !== by) off.push(a + b);
      }
    }
    expect(off).toEqual([]);
    expect(kerned).toBeGreaterThan(500);
  });

  it("known pairs: V and A stand 0.041 of their size nearer, A and W 0.004, W and a 0.010; H and O as they are", () => {
    const font = readGlyphs(parse(PLEX), readKerning(PLEX));
    expect(font.kern!("V", "A")).toBeCloseTo(-0.041, 9);
    expect(font.kern!("A", "W")).toBeCloseTo(-0.004, 9);
    expect(font.kern!("W", "a")).toBeCloseTo(-0.01, 9);
    expect(font.kern!("H", "O")).toBe(0);
  });

  const read = (k: Kerning) => [k(5, 7), k(5, 9), k(7, 5)];
  it("comes from the older table, of either header, only in a file with no GPOS table", () => {
    expect(read(readKerning(file({ kern: KERN })))).toEqual([-80, 12, 0]);
    expect(read(readKerning(file({ kern: APPLE_KERN })))).toEqual([-80, 12, 0]);
    // (a GPOS table with no kerning in it, as Times New Roman's: a browser would go to the older table, the page does not)
    expect(read(readKerning(file({ GPOS: gpos("mark", 4, u16(1, 0, 0)), kern: KERN })))).toEqual([0, 0, 0]);
    expect(read(readKerning(file({ "CFF ": [0, 0], kern: KERN })))).toEqual([0, 0, 0]);
    expect(read(readKerning(file({ GPOS: gpos("kern", 2, PAIR), kern: KERN })))).toEqual([-33, 0, 0]);
  });

  it("comes from a pair table kept further off in the file too, and from no feature but the ones the page applies", () => {
    expect(read(readKerning(file({ GPOS: gpos("kern", 9, [...u16(1, 2), ...u32(8), ...PAIR]) })))).toEqual([-33, 0, 0]);
    expect(read(readKerning(file({ GPOS: gpos("cpsp", 2, PAIR) })))).toEqual([0, 0, 0]);
  });

  it("is none in a file cut short, or no font at all", () => {
    expect(read(readKerning(new ArrayBuffer(3)))).toEqual([0, 0, 0]);
    const whole = file({ GPOS: gpos("kern", 2, PAIR) });
    for (let n = 0; n < whole.byteLength; n++) for (const by of read(readKerning(whole.slice(0, n)))) expect(Number.isFinite(by)).toBe(true);
    expect(read(readKerning(whole.slice(0, whole.byteLength - 4)))).toEqual([0, 0, 0]);
  });

  it("is not told of by a table written ahead of time, nor by a file read without it", () => {
    expect(tableGlyphs(IBM_PLEX_SANS).kern).toBeUndefined();
    expect(readGlyphs(parse(PLEX)).kern).toBeUndefined();
  });
});
