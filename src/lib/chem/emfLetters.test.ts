import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import { drawingLayout } from "../../ui/features/Workspace/fileActions";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import { layoutEmf } from "./emf";
import { readKerning } from "./kerning";
import { addFallbackGlyphs, labelFont, letterPlaces, readGlyphs, registerGlyphs } from "./labelFonts";
import { labelSetOf, placeLabel, runFont } from "./layout2d";
import { MENO, type DrawingStyle } from "./style";

/*
 * What a metafile's own bytes say of its letters: read here by the fields'
 * places in [MS-EMF] and [MS-EMFPLUS], not by the writer's code.
 */

const read = (file: string) => {
  const b = readFileSync(new URL(`../../assets/fonts/${file}`, import.meta.url));
  const bytes = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  return readGlyphs(parse(bytes), readKerning(bytes));
};
registerGlyphs("Latin Sans", read("IBMPlexSans-Regular.ttf"));
addFallbackGlyphs(read("IBMPlexSansJP-Regular.ttf"));

type Gdi = { text: string; units: number; x: number; y: number; dx: number[]; options: number; height: number; weight: number; italic: number; charset: number; face: string; color: number };
type Plus = { kind: "looked up" | "string"; face: string; em: number; style: number; options?: number; letters: { ch: string; x: number; y: number }[]; rect?: number[]; format?: Record<string, number>; brush: number };
const chars = (v: DataView, at: number, n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(v.getUint16(at + 2 * i, true))).join("");

/** The text records of an EMF, GDI's and EMF+'s, each with the font it is set in. */
function textRecords(emf: Uint8Array): { gdi: Gdi[]; plus: Plus[] } {
  const v = new DataView(emf.buffer, emf.byteOffset, emf.byteLength);
  const fonts = new Map<number, Omit<Gdi, "text" | "units" | "x" | "y" | "dx" | "options" | "color">>();
  const slots = new Map<number, { type: number; at: number }>();
  const gdi: Gdi[] = [];
  const plus: Plus[] = [];
  let font = 0;
  let color = 0;
  for (let at = 0; at < emf.length; at += v.getUint32(at + 4, true)) {
    const type = v.getUint32(at, true);
    const i32 = (o: number) => v.getInt32(at + o, true);
    // EMR_EXTCREATEFONTINDIRECTW: ihFont, then the LogFont - Height, Width, Escapement, Orientation, Weight, Italic, Underline, StrikeOut, CharSet, ..., Facename
    if (type === 82) fonts.set(i32(8), { height: i32(12), weight: i32(28), italic: v.getUint8(at + 32), charset: v.getUint8(at + 35), face: chars(v, at + 40, 32).split("\0")[0] });
    if (type === 37 && fonts.has(i32(8))) font = i32(8);
    if (type === 24) color = i32(8);
    // EMR_EXTTEXTOUTW: Bounds, iGraphicsMode, exScale, eyScale, then the EmrText - Reference, Chars, offString, Options, Rectangle, offDx
    if (type === 84) {
      const n = i32(44);
      const text = chars(v, at + i32(48), n);
      gdi.push({ text, units: n, x: i32(36), y: i32(40), dx: Array.from({ length: n }, (_, i) => v.getInt32(at + i32(72) + 4 * i, true)), options: i32(52), color, ...fonts.get(font)! });
    }
    // EMR_COMMENT_EMFPLUS: DataSize, "EMF+", then records of Type, Flags, Size, DataSize, data
    if (type === 70 && v.getUint32(at + 12, true) === 0x2b464d45) {
      const d = at + 28;
      const kind = v.getUint16(at + 16, true);
      const flags = v.getUint16(at + 18, true);
      const f32 = (o: number) => v.getFloat32(d + o, true);
      const u32 = (o: number) => v.getUint32(d + o, true);
      if (kind === 0x4008) slots.set(flags & 0xff, { type: (flags >> 8) & 0x7f, at: d });
      const named = () => {
        const o = slots.get(flags & 0xff)!;
        expect(o.type).toBe(6); // ObjectTypeFont
        return { em: v.getFloat32(o.at + 4, true), style: v.getUint32(o.at + 12, true), face: chars(v, o.at + 24, v.getUint32(o.at + 20, true)) };
      };
      if (kind === 0x4036) {
        const n = u32(12);
        plus.push({ kind: "looked up", ...named(), brush: u32(0), options: u32(4), letters: Array.from({ length: n }, (_, i) => ({ ch: chars(v, d + 16 + 2 * i, 1), x: f32(16 + 2 * n + 8 * i), y: f32(20 + 2 * n + 8 * i) })) });
      }
      if (kind === 0x401c) {
        const o = slots.get(u32(4))!;
        expect(o.type).toBe(7); // ObjectTypeStringFormat
        const at32 = (k: number) => v.getUint32(o.at + k, true);
        const format = { flags: at32(4), align: at32(12), line: at32(16), hotkeys: at32(32), leading: v.getFloat32(o.at + 36, true), trailing: v.getFloat32(o.at + 40, true), tracking: v.getFloat32(o.at + 44, true), trimming: at32(48), tabs: at32(52), ranges: at32(56) };
        const rect = [12, 16, 20, 24].map(f32);
        plus.push({ kind: "string", ...named(), brush: u32(0), rect, format, letters: [{ ch: chars(v, d + 28, u32(8)), x: rect[0], y: rect[1] }] });
      }
    }
  }
  return { gdi, plus };
}

type Words = NonNullable<Drawn["captions"]>[number];
const NONE = { aromaticEnabled: false, aromaticRings: {} };
const style: DrawingStyle = { ...MENO, fontFamily: "Latin Sans" };
const drawn = (words: Partial<Words>, as = style) => {
  const part: Drawn = { atoms: [], bonds: [], captions: [{ id: 1, x: 0, y: 0, text: "", ...words }] };
  const { layout, opts } = drawingLayout(part, NONE, as);
  const { emf } = layoutEmf(layout, opts);
  return { layout, opts, emf, ...textRecords(emf) };
};
const faces = (r: { gdi: Gdi[] }) => r.gdi.map((g) => [g.text, g.face, g.charset]);

describe("the letters a metafile's typeface has not, as its records say them", () => {
  it("Japanese in a Latin typeface: characters in a Japanese one, SHIFTJIS_CHARSET, for GDI and EMF+ alike", () => {
    const r = drawn({ text: "Yield 収率" });
    expect(faces(r)).toEqual([["Yield ", "Latin Sans", 1], ["収率", "Yu Gothic", 128]]);
    expect(r.plus.map((p) => [p.kind, p.face, p.letters.map((l) => l.ch).join("")])).toEqual([["looked up", "Latin Sans", "Yield "], ["looked up", "Yu Gothic", "収率"]]);
    // characters, not glyph numbers: no ETO_GLYPH_INDEX (0x10) in GDI's options, DriverStringOptionsCmapLookup (1) in EMF+'s
    for (const g of r.gdi) expect(g.options).toBe(0);
    for (const p of r.plus) expect(p.options).toBe(1);
    // the same size and colour in both typefaces
    expect(new Set(r.gdi.map((g) => `${g.height} ${g.weight} ${g.italic} ${g.y} ${g.color}`)).size).toBe(1);
    expect(new Set(r.plus.map((p) => `${p.em} ${p.style} ${p.brush} ${p.letters[0].y}`)).size).toBe(1);
  });

  it("Korean, simplified and traditional Chinese: each in a typeface of its writing, by its character set", () => {
    expect(faces(drawn({ text: "수율" }))).toEqual([["수율", "Malgun Gothic", 129]]);
    expect(faces(drawn({ text: "产率" }))).toEqual([["产率", "Microsoft YaHei", 134]]);
    expect(faces(drawn({ text: "產率" }))).toEqual([["產率", "Microsoft JhengHei", 136]]);
  });

  it("an emoji: GDI's two code units, the second with no width; EMF+'s a string, which can hold both, its line's top as far over the baseline as the typeface has it", () => {
    const r = drawn({ text: "Heat 🔥\uFE0F!" });
    expect(faces(r)).toEqual([["Heat ", "Latin Sans", 1], ["🔥\uFE0F", "Segoe UI Symbol", 1], ["!", "Latin Sans", 1]]);
    const fire = r.gdi[1];
    expect(fire.units).toBe(3);
    expect(fire.dx).toEqual([-fire.height, 0, 0]); // (an em wide, as the page takes it)
    const s = r.plus.find((p) => p.kind === "string")!;
    expect([s.face, s.letters[0].ch]).toEqual(["Segoe UI Symbol", "🔥"]);
    // (twenty units to the pixel)
    expect(s.em).toBeCloseTo(-fire.height / 20, 4);
    expect(s.rect![0]).toBeCloseTo(fire.x / 20, 3);
    expect(s.rect![1] + s.em * (2210 / 2048)).toBeCloseTo(fire.y / 20, 3);
    expect(s.rect![2]).toBeGreaterThan(s.em);
    expect(s.rect![3]).toBeGreaterThan(s.em * 1.34);
    // unwrapped, uncut, from the left and the top, no margins, no hotkeys, as wide as the typeface has it
    expect(s.format).toEqual({ flags: 0x5004, align: 0, line: 0, hotkeys: 0, leading: 0, trailing: 0, tracking: 1, trimming: 0, tabs: 0, ranges: 0 });
    // the selector is in the text, and nothing is drawn for it
    expect(r.plus.flatMap((p) => p.letters.map((l) => l.ch)).join("")).toBe("Heat 🔥!");
  });

  it("each letter where the page has it, whatever is mixed: nothing beside a letter of another typeface moves", () => {
    for (const text of ["収率 80% (2 steps)", "산화 H2SO4 25 ℃", "A ⇌ B 🔥 加熱 x", "产率 α 80%"]) {
      const r = drawn({ text });
      const set = labelSetOf(r.opts);
      const zoom = r.layout.zoom;
      const page = r.layout.texts.flatMap((t) => placeLabel(t, r.opts.fontPx, set)).flatMap((run) => {
        const places = letterPlaces(runFont(run, set), run.text);
        return [...run.text].map((ch, i) => ({ ch, x: (run.x + places[i] * run.size) * zoom }));
      });
      const gdi = r.gdi.flatMap((g) => {
        let x = g.x;
        let i = 0;
        return [...g.text].map((ch) => {
          const here = { ch, x: x / 20 };
          for (const _ of ch.split("")) x += g.dx[i++];
          return here;
        });
      });
      const plus = r.plus.flatMap((p) => p.letters);
      for (const [form, letters] of Object.entries({ gdi, plus })) {
        const placed = [...letters].sort((a, b) => a.x - b.x);
        expect(placed.map((l) => l.ch).join(""), form).toBe(page.map((l) => l.ch).join(""));
        // (from the first, to the nearest unit at each end)
        placed.forEach((l, i) => expect(Math.abs(l.x - placed[0].x - (page[i].x - page[0].x)), `${form} ${text} ${l.ch}`).toBeLessThan(0.076));
      }
    }
  });

  it("bold and italic ones asked for so, in the typeface that has them", () => {
    const r = drawn({ text: "a 収率 b", marks: [{ from: 2, to: 3, bold: true }, { from: 3, to: 4, italic: true }] });
    expect(r.gdi.filter((g) => g.face === "Yu Gothic").map((g) => [g.text, g.weight, g.italic])).toEqual([["収", 700, 0], ["率", 400, 1]]);
    expect(r.plus.filter((p) => p.face === "Yu Gothic").map((p) => p.style)).toEqual([1, 2]);
  });

  it("a run is of the writing of the words it is among, though it is marked apart", () => {
    const r = drawn({ text: "产率", marks: [{ from: 1, to: 2, bold: true }] });
    expect(faces(r)).toEqual([["产", "Microsoft YaHei", 134], ["率", "Microsoft YaHei", 134]]);
  });

  it("one record a run, in its own typeface, where that has every letter", () => {
    const r = drawn({ text: "25 °C, α-pinene ± 1" });
    expect(faces(r)).toEqual([["25 °C, α-pinene ± 1", "Latin Sans", 1]]);
    expect(r.plus).toHaveLength(1);
    expect(labelFont("Latin Sans").has("α")).toBe(true);
  });

  it("an emoji's string format is not lost to a font, however many sizes and typefaces a drawing has", () => {
    const { layout, opts } = drawn({ text: "🔥 収 a" });
    const texts = Array.from({ length: 80 }, (_, i) => ({ ...layout.texts[0], fontPx: layout.texts[0].fontPx * (1 + i / 20) }));
    // (textRecords checks each string's format and each font by its kind)
    const { plus } = textRecords(layoutEmf({ ...layout, texts }, opts).emf);
    expect(plus.filter((p) => p.kind === "string").map((p) => p.face)).toEqual(Array(80).fill("Segoe UI Symbol"));
  });
});
