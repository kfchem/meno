import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { openFont } from "../../../lib/chem/fontSubset";
import { ACS_1996, MENO, type DrawingStyle } from "../../../lib/chem/style";
import { registerEmbeddableFace } from "../../../lib/chem/svgFonts";
import { registerGlyphs, type GlyphSource } from "../../../lib/chem/labelFonts";
import { drawingSvg } from "./fileActions";

type Page = Parameters<typeof drawingSvg>[0];
const L = NOMINAL_BOND_LENGTH;
const fonts = (name: string) => new Uint8Array(readFileSync(new URL(`../../../../src-tauri/resources/fonts/${name}`, import.meta.url)));
const aromatic = { aromaticEnabled: false, aromaticRings: {} };

/** A reaction: a structure, an arrow with words over it and under it. */
const scheme = (words: { over: string; under: string }): Page => ({
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: L, y: 0, r: 0.9, el: "O" },
  ],
  bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }],
  arrows: [{ id: 1, x: 4 * L, y: 0, angle: 0, length: 4 * L }],
  captions: [
    { id: 8, x: 4 * L, y: 0, text: words.over, arrow: 1 },
    { id: 9, x: 4 * L, y: 0, text: words.under, arrow: 1 },
  ],
});

/** The characters each @font-face rule of a picture holds, by its weight and slant. */
function carried(svg: string): { family: string; weight: string; style: string; chars: string; bytes: Uint8Array }[] {
  return [...svg.matchAll(/@font-face\{font-family:'([^']+)';font-weight:(\d+);font-style:(\w+);src:url\(data:font\/ttf;base64,([A-Za-z0-9+/=]+)\)/g)].map((m) => {
    const bytes = new Uint8Array(Buffer.from(m[4], "base64"));
    return { family: m[1], weight: m[2], style: m[3], bytes, chars: "" };
  });
}

describe("a picture carries the letters it uses", () => {
  beforeAll(() => {
    registerEmbeddableFace("IBM Plex Sans", {}, fonts("IBMPlexSans-Regular.ttf"));
    registerEmbeddableFace("IBM Plex Sans", { italic: true }, fonts("IBMPlexSans-Italic.ttf"));
    registerEmbeddableFace("IBM Plex Sans", { bold: true }, fonts("IBMPlexSans-Bold.ttf"));
    registerEmbeddableFace("IBM Plex Sans", { bold: true, italic: true }, fonts("IBMPlexSans-BoldItalic.ttf"));
  });
  // (the typeface a style sets its labels in is IBM Plex Sans in Meno's own)
  const meno: DrawingStyle = { ...MENO, fontFamily: "IBM Plex Sans" };

  it("holds one face of IBM Plex Sans, with the letters of the arrow's words and the atoms' labels, and the words are still text", () => {
    const svg = drawingSvg(scheme({ over: "Et3N", under: "CH2Cl2" }), aromatic, meno, true);
    const faces = carried(svg);
    expect(faces.map((f) => [f.family, f.weight, f.style])).toEqual([["IBM Plex Sans", "400", "normal"]]);
    const font = openFont(faces[0].bytes);
    for (const ch of "Et3NCH2lO") expect(font.glyphOf(ch.codePointAt(0)!), ch).toBeGreaterThan(0);
    // (not a letter of a word that is not there)
    expect(font.glyphOf("z".codePointAt(0)!)).toBe(0);
    expect(svg).toMatch(/<text [^>]*font-family="'IBM Plex Sans', [^>]*>Et<\/text>/);
    expect(svg).toMatch(/>Cl<\/text>/);
    // (the face is declared before the text that is set in it)
    expect(svg.indexOf("@font-face")).toBeLessThan(svg.indexOf("<text"));
    expect(svg.startsWith("<svg ")).toBe(true);
  });

  it("holds a face for each weight and slant the text is set in, and only those", () => {
    const model = scheme({ over: "t-BuOK", under: "NH4Cl" });
    const model2: Page = { ...model, captions: [
      { id: 8, x: 4 * L, y: 0, text: "t-BuOK", arrow: 1, marks: [{ from: 0, to: 1, italic: true }, { from: 2, to: 4, bold: true }] },
      { id: 9, x: 4 * L, y: 0, text: "NH4Cl", arrow: 1 },
    ] };
    const faces = carried(drawingSvg(model2, aromatic, meno, true));
    expect(faces.map((f) => `${f.weight} ${f.style}`).sort()).toEqual(["400 normal", "700 normal", "400 italic"].sort());
  });

  it("writes one @font-face per face used, and none without the asking", () => {
    const model = scheme({ over: "Et3N", under: "CH2Cl2" });
    expect(drawingSvg(model, aromatic, meno)).not.toContain("@font-face");
    expect(drawingSvg(model, aromatic, meno, true).match(/@font-face/g)).toHaveLength(1);
  });

  it("does not carry a typeface picked from the computer's own, which is only named", () => {
    const own: DrawingStyle = { ...MENO, fontFamily: "Garamond" };
    const svg = drawingSvg(scheme({ over: "Et3N", under: "CH2Cl2" }), aromatic, own, true);
    expect(svg).not.toContain("@font-face");
    expect(svg).toContain("font-family=\"Garamond,");
  });

  it("does not carry Arial, which a reader has", () => {
    const svg = drawingSvg(scheme({ over: "Et3N", under: "CH2Cl2" }), aromatic, ACS_1996, true);
    expect(svg).not.toContain("@font-face");
  });

  it("carries Japanese letters beside a typeface that is only named and has none, in the one they are drawn in", () => {
    registerEmbeddableFace("IBM Plex Sans JP", {}, new Uint8Array(readFileSync(new URL("../../../assets/fonts/IBMPlexSansJP-Regular.ttf", import.meta.url))));
    const own: DrawingStyle = { ...MENO, fontFamily: "Garamond" };
    const page = scheme({ over: "Et3N, 水", under: "収率 82%" });
    // (its file not read: what it lacks is not known)
    expect(drawingSvg(page, aromatic, own, true)).not.toContain("@font-face");
    const latin: GlyphSource = { capHeight: 0.7, has: (ch) => ch < "\u0100", advance: () => 0.5, hull: () => [], kern: () => 0 };
    registerGlyphs("Garamond", latin);
    const svg = drawingSvg(page, aromatic, own, true);
    const faces = carried(svg);
    expect(faces.map((f) => [f.family, f.weight, f.style])).toEqual([["IBM Plex Sans JP", "400", "normal"]]);
    const font = openFont(faces[0].bytes);
    for (const ch of "水収率") expect(font.glyphOf(ch.codePointAt(0)!), ch).toBeGreaterThan(0);
    // (none of the typeface's own)
    expect(font.glyphOf("8".codePointAt(0)!)).toBe(0);
    expect(svg).toMatch(/<text [^>]*font-family="Garamond, 'IBM Plex Sans JP'/);
  });

  it("limits each face to the letters it holds, so that two pictures in one page add up", () => {
    const svg = drawingSvg(scheme({ over: "Et3N", under: "CH2Cl2" }), aromatic, meno, true);
    expect(svg).toMatch(/unicode-range:U\+32-33,U\+43,U\+45,U\+48,U\+4E-4F,U\+6C,U\+74\}/);
  });
});
