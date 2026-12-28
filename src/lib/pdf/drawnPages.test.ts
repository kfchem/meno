import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { unzlibSync } from "fflate";
import * as opentype from "opentype.js/dist/opentype.mjs";
import { createSVG, type Layout, type LayoutOptions, type TextItem } from "../chem/layout2d";
import { readGlyphs, registerCut, registerGlyphs, addFallbackGlyphs, type Cut, type ReadFont } from "../chem/labelFonts";
import { openFont } from "../chem/fontSubset";
import { mayCarry, type FontFile } from "./drawnFonts";
import { pdfOfPages, readPage, type PageImage, type PagesDeps } from "./drawnPages";
import { nameOf, num, textString } from "./write";

// (a typeface made here: more of the library than Meno's own code uses, and is typed for)
type Pen = { moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; close(): void };
const { Font, Glyph, Path } = opentype as unknown as { Path: new () => Pen; Glyph: new (o: object) => object; Font: new (o: object) => { toArrayBuffer(): ArrayBuffer } };
const { parse } = opentype;

const fileOf = (name: string, from = "../../assets/fonts"): FontFile => {
  const b = readFileSync(new URL(`${from}/${name}`, import.meta.url));
  const bytes = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  return { bytes, read: async () => parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), { lowMemory: true }) as unknown as ReadFont };
};
const PLEX = fileOf("IBMPlexSans-Regular.ttf");
const JP = fileOf("IBMPlexSansJP-Regular.ttf");
/** Meno's own bold, italic and bold italic, by what is asked for. */
const cutOf = (as: Cut) => fileOf(`IBMPlexSans-${as.bold ? "Bold" : ""}${as.italic ? "Italic" : ""}.ttf`, "../../../src-tauri/resources/fonts");
const lettersOf = async (f: FontFile) => readGlyphs(await f.read());

/** A typeface of two letters whose outlines are not TrueType's: "A" a box 600 wide, "B" one 500 wide, 1000 to the em. */
function boxes(): FontFile {
  const box = (w: number) => {
    const p = new Path();
    p.moveTo(50, 0);
    p.lineTo(w - 50, 0);
    p.lineTo(w - 50, 700);
    p.lineTo(50, 700);
    p.close();
    return p;
  };
  const glyphs = [
    new Glyph({ name: ".notdef", unicode: 0, advanceWidth: 500, path: new Path() }),
    new Glyph({ name: "A", unicode: 65, advanceWidth: 600, path: box(600) }),
    new Glyph({ name: "B", unicode: 66, advanceWidth: 500, path: box(500) }),
  ];
  const font = new Font({ familyName: "Boxes", styleName: "Regular", unitsPerEm: 1000, ascender: 800, descender: -200, glyphs });
  const bytes = new Uint8Array(font.toArrayBuffer());
  return { bytes, read: async () => parse(bytes.buffer.slice(0), {}) as unknown as ReadFont };
}

const deps = (over: Partial<PagesDeps> = {}): PagesDeps => ({
  // (upright letters alone, as of a typeface with no bold or italic of its own)
  font: async (family, as) => (as?.bold || as?.italic ? null : ({ "IBM Plex Sans": PLEX, "IBM Plex Sans JP": JP })[family] ?? null),
  image: async (href) => { throw new Error(`no image ${href}`); },
  bold: 0.035,
  slant: 0.2,
  ...over,
});

/** A PDF's objects by number: each its dictionary, and its stream unpacked. */
function objectsOf(bytes: Uint8Array) {
  const s = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  const table = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(s)![1]);
  const [, count] = /^xref\n0 (\d+)\n/.exec(s.slice(table))!;
  const rows = [...s.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  expect(rows).toHaveLength(Number(count) - 1);
  return rows.map((at, i) => {
    const head = `${i + 1} 0 obj\n`;
    expect(s.slice(at, at + head.length)).toBe(head);
    const m = /^(<<[^\n]* \/Length (\d+) >>)\nstream\n/.exec(s.slice(at + head.length));
    if (!m) return { body: s.slice(at + head.length, s.indexOf("\nendobj", at)), stream: null };
    const from = at + head.length + m[0].length;
    const raw = bytes.slice(from, from + Number(m[2]));
    expect(s.slice(from + raw.length, from + raw.length + 10)).toBe("\nendstream");
    return { body: m[1], stream: m[1].includes("/FlateDecode") ? unzlibSync(raw) : raw };
  });
}
type Objects = ReturnType<typeof objectsOf>;
const words = (b: Uint8Array | null) => new TextDecoder().decode(b!);
const pagesOf = (o: Objects) => o.filter((x) => x.body.startsWith("<< /Type /Page ")).map((p) => ({ size: /MediaBox \[0 0 (\S+) (\S+)\]/.exec(p.body)!.slice(1).map(Number), body: p.body, ops: words(o[Number(/\/Contents (\d+)/.exec(p.body)![1]) - 1].stream) }));

/** What a reader finds on a page: every code shown, by its font's map back to characters - what lies in a span that stands for nothing left out - with each letter's place. */
function foundOn(o: Objects, page: { body: string; ops: string }) {
  const maps = new Map([...page.body.matchAll(/\/(F\d+(?:x\d+)?) (\d+) 0 R/g)].map(([, name, id]) => {
    const font = o[Number(id) - 1].body;
    const back = words(o[Number(/\/ToUnicode (\d+)/.exec(font)![1]) - 1].stream);
    return [name, new Map([...back.slice(back.indexOf("beginbfchar")).matchAll(/^<([0-9A-F]+)> <([0-9A-F]+)>$/gm)].map(([, c, u]) => [c, String.fromCharCode(...u.match(/.{4}/g)!.map((h) => parseInt(h, 16)))] as const))] as const;
  }));
  let out = "";
  let font = "";
  for (const line of page.ops.replace(/\/Span <<[\s\S]*?EMC/g, "").split("\n")) {
    font = /^\/(\S+) \S+ Tf/.exec(line)?.[1] ?? font;
    if (line.endsWith(" TJ")) for (const [, h] of line.matchAll(/<([0-9A-F]+)>/g)) out += maps.get(font)!.get(h)!;
  }
  return out;
}

const paper = (inside: string, w = 100, h = 50) => `<svg xmlns="http://www.w3.org/2000/svg" class="meno-paper" width="${w}pt" height="${h}pt" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" overflow="hidden">${inside}</svg>`;

describe("a PDF's own words", () => {
  it("are plain figures, names and strings as the format has them", () => {
    expect([0, -0, 1, 0.1, -2.5, 1e-7, 1234.567891, 100].map(num)).toEqual(["0", "0", "1", "0.1", "-2.5", "0", "1234.56789", "100"]);
    expect(() => num(NaN)).toThrow();
    expect(nameOf("IBM Plex")).toBe("/IBM#20Plex");
    expect(textString("Aµ")).toBe("<FEFF004100B5>");
  });
});

describe("pages written as a PDF", () => {
  it("are as many as were given, in their order, each its own size - two alike alike", async () => {
    const line = (x: number) => `<path d="M ${x} 0 L ${x} 5" fill="none" stroke="black" stroke-width="1" />`;
    const { bytes } = await pdfOfPages([paper(line(1), 256, 144), paper(line(2), 192, 144), paper(line(3), 256, 144)], deps());
    const pages = pagesOf(objectsOf(bytes));
    expect(pages.map((p) => p.size)).toEqual([[256, 144], [192, 144], [256, 144]]);
    expect(pages.map((p) => / m$/m.exec(p.ops) && /^(\S+) 0 m$/m.exec(p.ops)![1])).toEqual(["1", "2", "3"]);
    // (and nothing of whoever wrote it, where no title is given)
    expect(new TextDecoder("latin1").decode(bytes)).not.toMatch(/Meno|Producer|Creator|\/Info/);
  });

  it("hold lines, circles, curves and boxes as lines and curves, y turned over once for the page", async () => {
    const { bytes } = await pdfOfPages([paper(
      `<path d="M1 2C3 4 5 6 7 8Z" fill="#ff0000" fill-opacity="0.5" stroke="none" />` +
      `<circle cx="10" cy="20" r="5" fill="none" stroke="black" stroke-width="0.5" />` +
      `<line x1="1" y1="2" x2="3" y2="4" stroke="#0000ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="miter" stroke-miterlimit="2" />`)], deps());
    const [p] = pagesOf(objectsOf(bytes));
    expect(p.ops.split("\n").slice(0, 3)).toEqual(["1 0 0 -1 0 50 cm", "q", "1 0 0 1 0 0 cm"]);
    expect(p.ops).toContain("q\n/S500 gs\n1 0 0 rg\n1 2 m\n3 4 5 6 7 8 c\nh\nf\nQ");
    expect(p.body).toContain("/S500 << /ca 0.5 >>");
    // (a circle's quarter: its control points 0.5523 of its radius along - within 0.03% of the circle)
    expect(p.ops).toMatch(/^15 20 l$|15 20 c$/m);
    const quarter = /^(\S+) 15 15 (\S+) 15 20 c$/m.exec(p.ops)!.slice(1).map(Number);
    expect(quarter[0]).toBeCloseTo(12.76142, 4);
    expect(quarter[1]).toBeCloseTo(17.23858, 4);
    expect(p.ops).toContain("0 0 1 RG 2 w 1 J 0 j 2 M\n1 2 m\n3 4 l\nS");
  });

  it("keep words as words: found as they are written - subscripts, Greek, Japanese, a letter no typeface has - each letter where the page has it", async () => {
    registerGlyphs("IBM Plex Sans", await lettersOf(PLEX));
    addFallbackGlyphs(await lettersOf(JP));
    const text = (x: number, y: number, size: number, s: string, more = "") => `<text x="${x}" y="${y}" style="font-kerning:none" font-family="'IBM Plex Sans', Arial, sans-serif" font-size="${size}"${more} fill="#000000" stroke="none" text-anchor="start">${s}</text>`;
    const { bytes } = await pdfOfPages([paper(
      text(10, 20, 10, "CH") + text(24, 22, 7, "3") + text(10, 30, 10, `\u03b1&lt;&amp;\u5b89\u606f <tspan x="60">\u00b5\u03bc</tspan>`) + text(10, 40, 10, "\u{1F600}"))], deps());
    const o = objectsOf(bytes);
    const [p] = pagesOf(o);
    expect(foundOn(o, p)).toBe("CH3\u03b1<&\u5b89\u606f \u00b5\u03bc\u{1F600}");
    expect(p.ops).toContain("1 0 0 -1 10 20 Tm");
    expect(p.ops).toContain("1 0 0 -1 24 22 Tm\n/F1 7 Tf 0 Tr");
    expect(p.ops).toContain("1 0 0 -1 60 30 Tm");
    // (two typefaces: its own, and the one the Japanese letters come from - each its own letters alone, not the whole file)
    const files = o.filter((x) => /\/Length1 /.test(x.body)).map((x) => x.stream!.length);
    expect(files).toHaveLength(2);
    expect(Math.max(...files)).toBeLessThan(20000);
    if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, bytes);
  });

  it("draw a bold run thickened and an italic one leaning where the typeface has neither, as the page does, and a halo as no words", async () => {
    registerGlyphs("IBM Plex Sans", await lettersOf(PLEX));
    const at = (more: string, paint = `fill="#000000" stroke="none"`) => `<text x="1" y="2" font-family="IBM Plex Sans" font-size="10"${more} ${paint} text-anchor="start">R</text>`;
    const { bytes } = await pdfOfPages([paper(at(' font-weight="bold"') + at(' font-style="italic"') + at("", `fill="none" stroke="white" stroke-width="2.4" stroke-linejoin="round"`) + at(""))], deps());
    const o = objectsOf(bytes);
    const [p] = pagesOf(o);
    expect(p.ops).toContain("0 0 0 rg\n0 0 0 RG\n1 j 0.7 w\nBT\n1 0 0 -1 1 2 Tm\n/F1 10 Tf 2 Tr");
    expect(p.ops).toContain("1 0 0.2 -1 1 2 Tm\n/F1 10 Tf 0 Tr");
    expect(p.ops).toContain("/Span << /ActualText <FEFF> >> BDC\n1 1 1 RG\n1 j 2.4 w\nBT\n1 0 0 -1 1 2 Tm\n/F1 10 Tf 1 Tr");
    expect(foundOn(o, p)).toBe("RRR");
  });

  it("set bold, italic and bold italic words in the typeface's own letters of those, as wide as they are; and a letter those lack in the upright one, thickened and leaned", async () => {
    registerGlyphs("IBM Plex Sans", await lettersOf(PLEX));
    addFallbackGlyphs(await lettersOf(JP));
    const all: Cut[] = [{ bold: true }, { italic: true }, { bold: true, italic: true }];
    for (const as of all) registerCut("IBM Plex Sans", as, await lettersOf(cutOf(as)));
    const at = (y: number, words: string, as: Cut) => `<text x="1" y="${y}" font-family="IBM Plex Sans" font-size="10"${as.italic ? ' font-style="italic"' : ""}${as.bold ? ' font-weight="bold"' : ""} fill="#000000" stroke="none" text-anchor="start">${words}</text>`;
    const asked: string[] = [];
    const { bytes, notCarried } = await pdfOfPages([paper(at(10, "Hbm", {}) + at(20, "Hbm", all[0]) + at(30, "Hbm", all[1]) + at(40, "Hbm\u5b89b", all[2]))], deps({
      font: async (family, as = {}) => {
        asked.push(`${family}${as.bold ? " b" : ""}${as.italic ? " i" : ""}`);
        return family === "IBM Plex Sans JP" ? JP : as.bold || as.italic ? cutOf(as) : PLEX;
      },
    }));
    expect(asked).toEqual(["IBM Plex Sans", "IBM Plex Sans b", "IBM Plex Sans i", "IBM Plex Sans b i", "IBM Plex Sans JP"]);
    expect(notCarried).toEqual([]);
    const o = objectsOf(bytes);
    const [p] = pagesOf(o);
    expect(foundOn(o, p)).toBe("HbmHbmHbmHbm\u5b89b");
    // (each line one stretch of letters, none moved from where the one before it ends: they are as wide as the file has them)
    const line = (y: number) => p.ops.split("BT\n").find((x) => x.includes(` ${y} Tm`))!.split("\nET")[0];
    expect([10, 20, 30].map(line)).toEqual([1, 2, 3].map((n) => `1 0 0 -1 1 ${10 * n} Tm\n/F${n} 10 Tf 0 Tr\n[<0001><0002><0003>] TJ`));
    expect(line(40)).toMatch(/^1 0 0 -1 1 40 Tm\n\/F4 10 Tf 0 Tr\n\[<0001><0002><0003>\] TJ\n1 0 0\.2 -1 \S+ 40 Tm\n\/F5 10 Tf 2 Tr\n\[<0001>\] TJ\n1 0 0 -1 \S+ 40 Tm\n\/F4 10 Tf 0 Tr\n\[<0002>\] TJ$/);
    // (each by the file's own widths)
    const named = o.filter((x) => x.body.includes("/Subtype /CIDFontType2")).map((x) => ({ name: /\/BaseFont \/[A-Z]{6}\+(\S+)/.exec(x.body)![1], widths: /\/W \[1 \[([^\]]*)/.exec(x.body)![1] }));
    expect(named.map((f) => f.name)).toEqual(["IBMPlexSans", "IBMPlexSansBold", "IBMPlexSansItalic", "IBMPlexSansBoldItalic", "IBMPlexSansJP"]);
    const own = openFont(cutOf(all[0]).bytes);
    expect(named[1].widths).toBe([..."Hbm"].map((ch) => own.advanceOf(own.glyphOf(ch.codePointAt(0)!))).join(" "));
    expect(named[1].widths).not.toBe(named[0].widths);
    // (which lean, by the files' own word)
    expect(o.filter((x) => x.body.includes("/Type /FontDescriptor")).map((x) => /\/Flags (\d+)/.exec(x.body)![1])).toEqual(["32", "32", "96", "96", "32"]);
    if (process.env.PDF_CUTS) writeFileSync(process.env.PDF_CUTS, bytes);
  });

  it("carry a typeface of other outlines as drawings of its letters, its words found all the same", async () => {
    const f = boxes();
    registerGlyphs("Boxes", await lettersOf(f));
    const { bytes, notCarried } = await pdfOfPages([paper(`<text x="1" y="2" font-family="Boxes" font-size="10" font-weight="bold" fill="#000000" stroke="none" text-anchor="start">AB</text>`)], deps({ font: async (family, as) => (as?.bold ? null : family === "Boxes" ? f : PLEX) }));
    const o = objectsOf(bytes);
    const [p] = pagesOf(o);
    expect(notCarried).toEqual([]);
    expect(foundOn(o, p)).toBe("AB");
    const font = o.find((x) => x.body.includes("/Subtype /Type3"))!;
    expect(font.body).toContain("/Widths [600 500]");
    const a = words(o[Number(/\/g1 (\d+) 0 R/.exec(font.body)![1]) - 1].stream);
    // (its width, how far it reaches with its line, the line, its outline - and both drawn)
    expect(a.split("\n")[0]).toBe("600 0 -35 -35 585 735 d1");
    expect(a).toMatch(/^70 w 1 j 1 J$/m);
    expect(a).toMatch(/B$/);
  });

  it("carry no typeface that may not be put in a document: its words set in Meno's own, and said", async () => {
    const bits = (n: number) => {
      const bytes = PLEX.bytes.slice();
      const v = new DataView(bytes.buffer);
      for (let i = 0; i < v.getUint16(4); i++) if (v.getUint32(12 + 16 * i) === 0x4f532f32) v.setUint16(v.getUint32(12 + 16 * i + 8) + 8, n);
      return bytes;
    };
    expect([0, 2, 4, 8, 6, 0x100, 0x104, 0x200].map((n) => mayCarry(bits(n)))).toEqual(["letters", "no", "letters", "letters", "letters", "whole", "whole", "no"]);
    const text = `<text x="1" y="2" font-family="Kept" font-size="10" fill="#000000" stroke="none" text-anchor="start">AB</text>`;
    const kept = await pdfOfPages([paper(text)], deps({ font: async (family) => ({ ...PLEX, bytes: family === "Kept" ? bits(2) : PLEX.bytes }) }));
    expect(kept.notCarried).toEqual(["Kept"]);
    const o = objectsOf(kept.bytes);
    expect(foundOn(o, pagesOf(o)[0])).toBe("AB");
    expect(o.some((x) => x.body.includes("Kept"))).toBe(false);
    // (its bold alone kept back: Meno's own bold for that, its upright letters carried)
    const bold = await pdfOfPages([paper(text + text.replace(" fill", ' font-weight="bold" fill'))], deps({ font: async (family, as) => (as?.bold ? (family === "Kept" ? { ...PLEX, bytes: bits(2) } : cutOf(as)) : PLEX) }));
    expect(bold.notCarried).toEqual(["Kept Bold"]);
    const b = objectsOf(bold.bytes);
    expect(foundOn(b, pagesOf(b)[0])).toBe("ABAB");
    expect(b.flatMap((x) => /\/Subtype \/Type0 \/BaseFont \/[A-Z]{6}\+(\S+)/.exec(x.body)?.[1] ?? [])).toEqual(["Kept", "IBMPlexSansBold"]);
    expect(pagesOf(b)[0].ops).not.toContain(" 2 Tr");
    // (and all of it kept back, with no bold of its own: Meno's own bold too, not its upright letters thickened)
    const none = await pdfOfPages([paper(text.replace(" fill", ' font-weight="bold" fill'))], deps({ font: async (family, as) => (family === "Kept" ? (as?.bold ? null : { ...PLEX, bytes: bits(2) }) : as?.bold ? cutOf(as) : PLEX) }));
    expect(none.notCarried).toEqual(["Kept"]);
    expect(pagesOf(objectsOf(none.bytes))[0].ops).toMatch(/ 0 Tr\n\[<0001>/);
    const whole = objectsOf((await pdfOfPages([paper(text)], deps({ font: async () => ({ ...PLEX, bytes: bits(0x100) }) }))).bytes);
    expect(whole.find((x) => /\/Length1 /.test(x.body))!.stream!.length).toBe(PLEX.bytes.length);
  });

  it("hold an image once however often it is laid, its pixels as they are and how solid each is, a JPEG as its own bytes", async () => {
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 128]);
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const held: Record<string, PageImage> = { a: { width: 2, height: 1, rgba }, b: { width: 9, height: 9, jpeg, components: 3 } };
    const lay = (href: string, more = "") => `<image href="${href}" x="10" y="20" width="4" height="2" preserveAspectRatio="none"${more}/>`;
    let asked = 0;
    const { bytes } = await pdfOfPages([paper(lay("a")), paper(lay("a", ` transform="rotate(90 12 21)"`) + lay("b"))], deps({ image: async (h) => (asked++, held[h]) }));
    expect(asked).toBe(2);
    const o = objectsOf(bytes);
    const [one, two] = pagesOf(o);
    const rgb = o.findIndex((x) => /\/SMask/.test(x.body));
    expect([...o[rgb].stream!]).toEqual([255, 0, 0, 0, 255, 0]);
    expect([...o[Number(/\/SMask (\d+)/.exec(o[rgb].body)![1]) - 1].stream!]).toEqual([255, 128]);
    expect([...o.find((x) => /DCTDecode/.test(x.body))!.stream!]).toEqual([...jpeg]);
    expect(one.ops).toContain(`q\n4 0 0 -2 10 22 cm\n/I${rgb + 1} Do\nQ`);
    // (turned a quarter clockwise about its middle, (12, 21): its lower left corner - (10, 22) - to its upper left, (11, 19))
    expect(two.ops).toContain(`q\n0 4 2 0 11 19 cm\n/I${rgb + 1} Do\nQ`);
  });

  it("hold everything a drawing can: each kind of mark Export draws is read, and each is on the page once", async () => {
    registerGlyphs("IBM Plex Sans", await lettersOf(PLEX));
    addFallbackGlyphs(await lettersOf(JP));
    const box = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }];
    const curve = [...box, { x: 0, y: 3 }];
    const word = (text: string, more: Partial<TextItem> = {}): TextItem => ({ x: 5, y: 5, text, fontPx: 10, ...more }) as TextItem;
    const layout: Layout = {
      shapes: [{ fill: { points: box, color: "#ffeecc" }, lines: [{ points: box, closed: true, width: 0.1, color: "#112233" }, { points: box, closed: false, width: 0.1, color: "#112233" }] }, { fill: { points: box, color: "#ffeecc", curve }, lines: [], curve: { points: curve, width: 0.1, color: "#445566" } }],
      inks: [{ points: box, color: "#ffff00", opacity: 0.4, over: false }, { points: box, color: "#0000ff", over: true }],
      under: [{ points: box, color: "#ccffcc" }],
      lines: [{ x1: 0, y1: 0, x2: 1, y2: 1, widthPx: 1 }, { x1: 2, y1: 0, x2: 3, y2: 1, widthPx: 1, color: "#ff0000" }],
      fills: [{ c: { x: 0, y: 0 }, r: 0.5 }, { c: { x: 1, y: 1 }, r: 0.5 }, { c: { x: 9, y: 9 }, r: 0.5 }],
      polys: [{ points: box }],
      curves: [{ points: curve, width: 0.2, round: true }],
      circles: [{ c: { x: 5, y: 5 }, r: 2 }, { c: { x: 5, y: 5 }, r: 2, squash: 0.5, angle: 0.3 }],
      texts: [word("NH"), word("two  spaces ", { x: 1 }), word("wide", { runs: [{ text: "i", italic: true }, { text: "Pr", bold: true, color: "#ff0000" }] } as Partial<TextItem>)],
      solids: [{ kind: "ball", c: { x: 0, y: 0 }, r: 1 }] as never,
      solidsImage: { href: "data:image/png;base64,AAAA", bounds: { min: { x: 0, y: 0 }, max: { x: 3, y: 2 } } },
      solidsTexts: [word("R", { halo: "#ffffff" } as Partial<TextItem>)],
      measures: [{ lines: [], width: 0.1, fan: [], fanOpacity: 0, label: { x: 2, y: 2 }, text: "1.40 \u00c5", size: 1, color: "#333333" }],
      bounds: { min: { x: 0, y: 0 }, max: { x: 10, y: 10 } },
      zoom: 1,
      reach: [],
    };
    const opts = { paddingPx: 1, fontPx: 10, lineWidthPx: 0.2, fontFamily: "IBM Plex Sans" } as LayoutOptions;
    const svg = createSVG(layout, opts);
    // (every element the drawing's SVG has: as many marks as it has things)
    const marks = readPage(paper(svg)).marks;
    const things = [...svg.matchAll(/<(path|circle|ellipse|line|rect|image|text)\b/g)].map((m) => m[1]);
    expect(new Set(things).size).toBe(7);
    expect(marks.filter((m) => m.is === "path" || m.is === "text" || m.is === "image")).toHaveLength(things.length);
    const { bytes } = await pdfOfPages([paper(svg)], deps({ image: async () => ({ width: 1, height: 1, rgba: new Uint8Array(4) }) }));
    const o = objectsOf(bytes);
    const [p] = pagesOf(o);
    expect(foundOn(o, p)).toBe("NHtwo  spaces iPrR1.40 \u00c5");
    // (what is opened on the page is closed on it)
    expect(p.ops.match(/^q$/gm)).toHaveLength(p.ops.match(/^Q$/gm)!.length);
    if (process.env.PDF_ALL) writeFileSync(process.env.PDF_ALL, bytes);
  });

  it("are refused where the picture of a page holds anything that is not known, rather than left without it", () => {
    for (const [inside, why] of [
      [`<g></g>`, /\(g\)/],
      [`<path d="M 0 0 Q 1 1 2 2" fill="none" />`, /line that is not known/],
      [`<path d="M 0 0 L 1" fill="none" />`, /do not add up/],
      [`<path d="M 0 0" fill="none" stroke-dasharray="1" />`, /stroke-dasharray/],
      [`<path d="M 0 0" fill="url(#a)" />`, /colour/],
      [`<text x="0" y="0" font-size="1" text-anchor="middle">a</text>`, /text-anchor/],
      [`words`, /words where none belong/],
    ] as const) expect(() => readPage(paper(inside)), inside).toThrow(why);
  });
});
