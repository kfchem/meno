import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "opentype.js/dist/opentype.mjs";
import { IBM_PLEX_SANS } from "./fonts/ibmPlexSans";
import { FontSubsetError, openFont } from "./fontSubset";
import { rangesOf, toBase64 } from "./svgFonts";

const file = (path: string) => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
const regular = file("../../../src-tauri/resources/fonts/IBMPlexSans-Regular.ttf");
const codes = (text: string) => [...text].map((c) => c.codePointAt(0)!);
/** The font as a reader that is not Meno's reads it. */
const read = (bytes: Uint8Array) => parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
const glyphsIn = (bytes: Uint8Array) => (read(bytes) as unknown as { numGlyphs: number }).numGlyphs;

describe("a font cut to the letters of a text", () => {
  const cut = openFont(regular).subset(codes("Et3N CH2Cl2"), "Meno subset");

  it("holds the characters asked for and .notdef, and no other", () => {
    // E t 3 N, space, C H 2 l: nine characters, and the glyph that stands for a missing one
    expect(cut.codePoints).toEqual(codes(" 23CEHNlt"));
    expect(cut.glyphCount).toBe(10);
    expect(glyphsIn(cut.bytes)).toBe(10);
    const font = read(cut.bytes);
    for (const ch of " 23CEHNlt") expect(font.charToGlyphIndex(ch), ch).toBeGreaterThan(0);
    for (const ch of "abcdxyzO1,") expect(font.charToGlyphIndex(ch), ch).toBe(0);
  });

  it("gives each letter the advance width the full font gives it, which the labels were set by", () => {
    const font = read(cut.bytes);
    for (const ch of " 23CEHNlt") {
      const advance = font.charToGlyph(ch).advanceWidth;
      // (the table of IBM Plex Sans's advances, one to the character from the space)
      expect(advance, ch).toBe(IBM_PLEX_SANS.advances[ch.charCodeAt(0) - 0x20]);
    }
    expect(font.unitsPerEm).toBe(1000);
    // (E is 583 units wide: the figure the arrow words were laid out by)
    expect(font.charToGlyph("E").advanceWidth).toBe(583);
  });

  it("is a small font: a few kilobytes for the letters of two lines of words", () => {
    expect(cut.bytes.length).toBeLessThan(3000);
  });

  it("keeps the outlines: a letter's ink is where the full font's is", () => {
    const whole = read(regular);
    const part = read(cut.bytes);
    for (const ch of "EtN3") {
      const a = whole.charToGlyph(ch) as unknown as { xMin: number; xMax: number; yMin: number; yMax: number };
      const b = part.charToGlyph(ch) as unknown as { xMin: number; xMax: number; yMin: number; yMax: number };
      expect([b.xMin, b.xMax, b.yMin, b.yMax], ch).toEqual([a.xMin, a.xMax, a.yMin, a.yMax]);
    }
  });

  it("is the same bytes for the same letters, in whatever order they come", () => {
    const again = openFont(regular).subset(codes("2lCl2HC tN3E"), "Meno subset");
    expect(Buffer.from(again.bytes).equals(Buffer.from(cut.bytes))).toBe(true);
  });

  it("carries the parts of a composite glyph with it: an e with an acute is made of an e and an accent", () => {
    const withAccent = openFont(regular).subset(codes("é"), "x");
    expect(withAccent.codePoints).toEqual([0xe9]);
    // .notdef, the é, and the two it is made of
    expect(withAccent.glyphCount).toBe(4);
    const font = read(withAccent.bytes);
    expect(font.charToGlyph("é").advanceWidth).toBe(openFont(regular).advanceOf(openFont(regular).glyphOf(0xe9)));
    // (and the outline can be drawn: its path has points)
    expect(font.charToGlyph("é").getPath(0, 0, 1).commands.length).toBeGreaterThan(8);
  });

  it("leaves out a character the font has not, and says so", () => {
    const some = openFont(regular).subset(codes("Aあ"), "x");
    expect(some.codePoints).toEqual([0x41]);
  });

  it("refuses what is not a TrueType font", () => {
    expect(() => openFont(new Uint8Array(100))).toThrow(FontSubsetError);
    const otto = new Uint8Array(100);
    otto.set([0x4f, 0x54, 0x54, 0x4f]);
    expect(() => openFont(otto)).toThrow(/TrueType/);
  });

  it("holds Japanese letters from a Japanese face, in the characters' own order", () => {
    const jp = openFont(file("../../assets/fonts/IBMPlexSansJP-Regular.ttf"));
    const s = jp.subset(codes("反応"), "x");
    expect(s.codePoints).toEqual([0x53cd, 0x5fdc]);
    expect(read(s.bytes).charToGlyphIndex("反")).toBeGreaterThan(0);
  });
});

describe("base64 and unicode ranges", () => {
  it("writes base64 as RFC 4648 does, with its padding", () => {
    const text = (s: string) => toBase64(new TextEncoder().encode(s));
    expect([text(""), text("f"), text("fo"), text("foo"), text("foob"), text("fooba"), text("foobar")]).toEqual(["", "Zg==", "Zm8=", "Zm9v", "Zm9vYg==", "Zm9vYmE=", "Zm9vYmFy"]);
  });

  it("writes runs of characters as ranges", () => {
    expect(rangesOf([0x20, 0x32, 0x33, 0x43, 0x45, 0x46, 0x47])).toBe("U+20,U+32-33,U+43,U+45-47");
  });
});
