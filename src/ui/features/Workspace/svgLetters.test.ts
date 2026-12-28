import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { openFont } from "../../../lib/chem/fontSubset";
import { ACS_1996, MENO, type DrawingStyle } from "../../../lib/chem/style";
import { registerEmbeddableFace } from "../../../lib/chem/svgFonts";
import { addFallbackGlyphs, hasLabelFont, labelFont, readGlyphs, registerCut, registerGlyphs, STAND_IN, THICKENED, type GlyphSource } from "../../../lib/chem/labelFonts";
import { readKerning } from "../../../lib/chem/kerning";
import { drawingLayout, drawingSvg } from "./fileActions";
import { createSVG, HALO_EMS } from "../../../lib/chem/layout2d";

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

describe("a picture made a bitmap has its letters drawn, not text", () => {
  const read = async (path: string) => {
    const { parse } = await import("opentype.js/dist/opentype.mjs");
    const b = readFileSync(new URL(path, import.meta.url));
    const bytes = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    return readGlyphs(parse(bytes, { lowMemory: true }), readKerning(bytes));
  };
  beforeAll(async () => {
    registerGlyphs("IBM Plex Sans", await read("../../../../src-tauri/resources/fonts/IBMPlexSans-Regular.ttf"));
    registerCut("IBM Plex Sans", { bold: true }, await read("../../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf"));
    addFallbackGlyphs(await read("../../../assets/fonts/IBMPlexSansJP-Regular.ttf"));
  });
  const meno: DrawingStyle = { ...MENO, fontFamily: "IBM Plex Sans" };
  /** The shapes of letters in an SVG: their path data, and how each is painted. */
  const shapes = (svg: string) => [...svg.matchAll(/<path d="([^"]*[QC][^"]*)" (fill="[^"]*" stroke="[^"]*"(?: stroke-width="([^"]+)")?[^/]*) \/>/g)].map((m) => ({ d: m[1], paint: m[2], width: Number(m[3] ?? 0) }));
  const glyphs = (d: string) => d.split("Z").length - 1;

  it("holds no text and no typeface, so nothing is waited for: labels, words, Japanese ones beside a typeface that has none", () => {
    const page = scheme({ over: "\u53CE\u7387 82%", under: "\u6C34, rt" });
    const svg = drawingSvg(page, aromatic, meno, "drawn");
    expect(svg).not.toMatch(/<text|<tspan|@font-face|font-family/);
    // (the same words, kept as text where the picture is a file)
    for (const as of [true, false]) expect(drawingSvg(page, aromatic, meno, as)).toMatch(/<text [^>]*>\u6C34/);
  });

  it("draws each letter's own shape at the place the text would set it", () => {
    const page: Page = { atoms: [], bonds: [], captions: [{ id: 8, x: 2, y: 3, text: "\u6C34o" }] };
    const [x, y, size] = / x="([^"]+)" y="([^"]+)"[^>]*font-size="([^"]+)"[^>]*>\u6C34/.exec(drawingSvg(page, aromatic, meno))!.slice(1).map(Number);
    const font = labelFont("IBM Plex Sans");
    const [{ d }, ...others] = shapes(drawingSvg(page, aromatic, meno, "drawn"));
    expect(others).toEqual([]);
    expect(glyphs(d)).toBe(["\u6C34", "o"].reduce((k, ch) => k + font.outline(ch)!.filter((c) => c.type === "Z").length, 0));
    const first = font.outline("\u6C34")![0] as { x: number; y: number };
    const [px, py] = /^M(\S+) ([^A-Z]+)/.exec(d)!.slice(1).map(Number);
    expect(px).toBeCloseTo(x + first.x * size, 4);
    expect(py).toBeCloseTo(y + first.y * size, 4);
  });

  it("draws a typeface with no file to be had in the default one's letters, as the page does, the Japanese one's only where it has none", () => {
    // (Arial's widths are Meno's own, written ahead of time; its letters are in its file alone, which nothing has read here)
    expect(hasLabelFont("Arial")).toBe(true);
    const [none, own] = [labelFont("Arial"), labelFont("IBM Plex Sans")];
    expect(none.outline("o")!.length).toBeGreaterThan(5);
    expect(none.outline("o")).toBe(own.outline("o"));
    expect(none.outline("\u6C34")).toBe(own.outline("\u6C34"));
  });

  it("draws a bold word in the typeface's own bold, and a letter that has none thickened as on the page", () => {
    const page = scheme({ over: "", under: "" });
    const words: Page["captions"] = [{ id: 8, x: 0, y: 5 * L, text: "o\u6C34", marks: [{ from: 0, to: 2, bold: true }] }];
    const svg = drawingSvg({ ...page, captions: words }, aromatic, meno, "drawn");
    const thick = shapes(svg).filter((s) => s.width);
    expect(thick).toHaveLength(1);
    const size = Number(/font-size="([^"]+)"[^>]*font-weight="bold"/.exec(drawingSvg({ ...page, captions: words }, aromatic, meno))![1]);
    expect(thick[0].width).toBeCloseTo(2 * THICKENED * size, 10);
    expect(glyphs(thick[0].d)).toBe(labelFont("IBM Plex Sans").outline("\u6C34")!.filter((c) => c.type === "Z").length);
  });

  it("lays the ground round R and S under their letters, as far out as the canvas does", () => {
    const { layout, opts } = drawingLayout({ atoms: [], bonds: [], captions: [{ id: 8, x: 0, y: 0, text: "Rs" }] }, aromatic, meno);
    const [t] = layout.texts;
    const svg = createSVG({ ...layout, texts: [{ ...t, halo: "#ffffff" }] }, opts, "drawn");
    const [ground, letters, ...others] = shapes(svg);
    expect(others).toEqual([]);
    expect(ground.d).toBe(letters.d);
    const size = Number(/font-size="([^"]+)"/.exec(createSVG(layout, opts))![1]);
    expect(ground.paint).toMatch(/^fill="none" stroke="#ffffff" stroke-width="[^"]+" stroke-linejoin="round"$/);
    expect(ground.width).toBeCloseTo(2 * HALO_EMS * size, 10);
    expect(letters.paint).toMatch(/stroke="none"$/);
  });

  it("half a letter - an emoji cut in two - is in no picture of a page: the replacement character stands for it in a file's text, nothing where letters are drawn, and every other letter is there", () => {
    const page = (text: string): Page => ({ atoms: [], bonds: [], captions: [{ id: 8, x: 2, y: 3, text }] });
    for (const cut of ["\uD83D", "\uDE00"]) {
      const words = page(`82${cut} %`);
      for (const as of [false, true, "drawn"] as const) {
        const svg = drawingSvg(words, aromatic, meno, as);
        // (UTF-8 has no half: this throws where one is left, as writing the file would lose it)
        expect(() => encodeURIComponent(svg), String(as)).not.toThrow();
        expect([...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) => m[1]), String(as)).toEqual(as === "drawn" ? [] : ["82\uFFFD %"]);
      }
      const outlines = (text: string) => shapes(drawingSvg(page(text), aromatic, meno, "drawn")).reduce((n, { d }) => n + glyphs(d), 0);
      expect(outlines(`82${cut} %`)).toBe(outlines("82 %"));
    }
  });

  it("leaves words with a letter no typeface has - an emoji - as text, whole, for the computer's own, and carries no typeface for them", () => {
    const page = scheme({ over: "stir \u{1F9EA} \u6C34", under: "rt" });
    const svg = drawingSvg(page, aromatic, meno, "drawn");
    const texts = (of: string) => of.match(/<text [^>]*>.*?<\/text>/g) ?? [];
    expect(texts(svg)).toEqual(texts(drawingSvg(page, aromatic, meno)).filter((t) => t.includes("\u{1F9EA}")));
    expect(texts(svg)).toHaveLength(1);
    expect(svg).not.toContain("@font-face");
    expect(shapes(svg).length).toBeGreaterThan(1);
    expect(labelFont("IBM Plex Sans").shown("\u{1F9EA}")).toBe(STAND_IN);
  });
});
