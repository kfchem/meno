import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import { drawingLayout } from "../../ui/features/Workspace/fileActions";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import { layoutEmf } from "./emf";
import { readKerning } from "./kerning";
import { addFallbackGlyphs, labelFont, letterPlaces, readGlyphs, registerCut, registerGlyphs } from "./labelFonts";
import { labelSetOf, placeLabel, runFont } from "./layout2d";
import { MENO, type DrawingStyle } from "./style";

/*
 * What a metafile's own bytes say of its letters: read here by the fields'
 * places in [MS-EMF] and [MS-EMFPLUS], not by the writer's code.
 */

const read = (file: string, folder = "../../assets/fonts") => {
  const b = readFileSync(new URL(`${folder}/${file}`, import.meta.url));
  const bytes = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  return readGlyphs(parse(bytes), readKerning(bytes));
};
registerGlyphs("Latin Sans", read("IBMPlexSans-Regular.ttf"));
addFallbackGlyphs(read("IBMPlexSansJP-Regular.ttf"));

type Gdi = { text: string; units: number; x: number; y: number; dx: number[]; options: number; height: number; weight: number; italic: number; charset: number; face: string; color: number };
type Plus = { kind: "looked up" | "string"; face: string; em: number; style: number; options?: number; letters: { ch: string; x: number; y: number }[]; rect?: number[]; format?: Record<string, number>; brush: number };
const chars = (v: DataView, at: number, n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(v.getUint16(at + 2 * i, true))).join("");

/** The text records of an EMF, GDI's and EMF+'s, each with the font it is set in; and how many string formats it defines. */
function textRecords(emf: Uint8Array): { gdi: Gdi[]; plus: Plus[]; formats: number } {
  const v = new DataView(emf.buffer, emf.byteOffset, emf.byteLength);
  const fonts = new Map<number, Omit<Gdi, "text" | "units" | "x" | "y" | "dx" | "options" | "color">>();
  const slots = new Map<number, { type: number; at: number }>();
  const gdi: Gdi[] = [];
  const plus: Plus[] = [];
  let font = 0;
  let color = 0;
  let formats = 0;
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
      if (kind === 0x4008 && ((flags >> 8) & 0x7f) === 7) formats++;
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
  return { gdi, plus, formats };
}

type Words = NonNullable<Drawn["captions"]>[number];
const NONE = { aromaticEnabled: false, aromaticRings: {} };
const style: DrawingStyle = { ...MENO, fontFamily: "Latin Sans" };
const drawn = (words: Partial<Words>, as = style, beside: Partial<Drawn> = {}) => {
  const part: Drawn = { atoms: [], bonds: [], captions: [{ id: 1, x: 0, y: 0, text: "", ...words }], ...beside };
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
    expect(faces(r)).toEqual([["Heat ", "Latin Sans", 1], ["🔥\uFE0F", "Segoe UI Emoji", 1], ["!", "Latin Sans", 1]]);
    const fire = r.gdi[1];
    expect(fire.units).toBe(3);
    const s = r.plus.find((p) => p.kind === "string")!;
    expect([s.face, s.letters[0].ch]).toEqual(["Segoe UI Emoji", "🔥"]);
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
    for (const text of ["収率 80% (2 steps)", "산화 H2SO4 25 ℃", "A ⇌ B 𝛼 加熱 x", "产率 α 80%"]) {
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

  /** Each letter GDI's text records set, where it stands, in pixels; and the picture's width, from its header. */
  const standing = (r: { gdi: Gdi[] }) =>
    r.gdi.flatMap((g) => {
      let x = g.x;
      let i = 0;
      return [...g.text].map((ch) => {
        const here = { ch, x: x / 20, em: -g.height / 20 };
        for (const _ of ch.split("")) x += g.dx[i++];
        return { ...here, end: x / 20 };
      });
    });
  const widthOf = (emf: Uint8Array) => (new DataView(emf.buffer, emf.byteOffset).getInt32(32, true) * 96) / 2540;
  const heightOf = (emf: Uint8Array) => (new DataView(emf.buffer, emf.byteOffset).getInt32(36, true) * 96) / 2540;

  it("an emoji has the room it takes in its typeface, 2812 of 2048 to the em; what follows in its line stands after it, as far from it as on the page, and what is before it where it was", () => {
    for (const [text, emoji] of [["|🔥| Heat 🧪 now", 2], ["|⚡|", 1], ["⚗\uFE0F!", 1]] as const) {
      const r = drawn({ text });
      const letters = standing(r);
      const set = labelSetOf(r.opts);
      const [run] = r.layout.texts.flatMap((t) => placeLabel(t, r.opts.fontPx, set));
      const page = letterPlaces(runFont(run, set), text).map((at) => at * run.size * r.layout.zoom);
      const em = letters[0].em;
      let more = 0;
      let seen = 0;
      letters.forEach((l, i) => {
        expect(Math.abs(l.x - letters[0].x - page[i] - more), `${text} ${i}`).toBeLessThan(0.076);
        if (!/[🔥🧪⚡⚗]/u.test(l.ch)) return;
        seen++;
        expect(l.end - l.x).toBeCloseTo((2812 / 2048) * em, 0);
        more += (2812 / 2048) * em - (page[i + 1] - page[i]);
      });
      expect(seen).toBe(emoji);
      // EMF+ has them at the same places, every emoji a string
      const plus = r.plus.flatMap((p) => p.letters.map((l) => ({ ...l, kind: p.kind }))).sort((a, b) => a.x - b.x);
      const inked = letters.filter((l) => l.ch !== "\uFE0F");
      expect(plus.map((l) => l.ch)).toEqual(inked.map((l) => l.ch));
      plus.forEach((l, i) => expect(l.x).toBeCloseTo(inked[i].x, 3));
      expect(plus.filter((l) => l.kind === "string").map((l) => l.ch).join("")).toBe(text.replace(/[^🔥🧪⚡⚗]/gu, ""));
    }
  });

  it("the room holds over runs marked apart, and the picture is as wide as the line it is in", () => {
    const text = "🔥 加熱 now";
    const marked = drawn({ text, marks: [{ from: 3, to: 5, color: "#cd4560" }] });
    expect(marked.gdi.map((g) => g.text)).toEqual(["🔥 ", "加熱", " now"]);
    const set = labelSetOf(marked.opts);
    const zoom = marked.layout.zoom;
    const page = marked.layout.texts.flatMap((t) => placeLabel(t, marked.opts.fontPx, set)).flatMap((run) => {
      const places = letterPlaces(runFont(run, set), run.text);
      return [...run.text].map((_, i) => (run.x + places[i] * run.size) * zoom);
    });
    const letters = standing(marked);
    const more = letters[0].end - letters[0].x - (page[1] - page[0]);
    expect(more).toBeGreaterThan(letters[0].em * 0.37);
    letters.forEach((l, i) => expect(Math.abs(l.x - letters[0].x - (page[i] - page[0]) - (i ? more : 0)), l.ch).toBeLessThan(0.076));
    const seven = drawn({ text: "🔥🔥🔥🔥🔥🔥🔥" });
    const last = standing(seven).pop()!;
    // (the room at its edge, as the page's picture has it)
    expect(widthOf(seven.emf)).toBeCloseTo(last.end + seven.opts.paddingPx, 0);
    // no wider for words that stay within it
    expect(widthOf(drawn({ text: "収率" }).emf)).toBeLessThan(widthOf(drawn({ text: "収率 80%" }).emf));
  });

  it("a spread line's words go on after its emoji as an even line's do: none over another, and the next line from its own start", () => {
    let pairs = 0;
    for (const text of ["heat with 🔥🔥 until dry and then cool the flask down to room temperature", "🧪🧪🧪 mix well 🔥 加熱 and stir for two hours 🔥🔥 then wait for it", "add 🧪 stir 🔥 cool ⚠ wash and dry"])
      for (const width of [5, 7.25, 9.5, 14, 20]) {
        const r = drawn({ text, align: "justify", width });
        const set = labelSetOf(r.opts);
        // (each word's place on the page, by its line, and how far on it is in the metafile)
        const page = r.layout.texts.map((t) => ({ y: t.y, x: placeLabel(t, r.opts.fontPx, set)[0].x * r.layout.zoom, emoji: [...t.text].filter((c) => /[🔥🧪]/u.test(c)).length }));
        const words = r.layout.texts.map((t) => t.text);
        let k = 0;
        const starts = words.map((word) => {
          const g = r.gdi[k];
          for (let n = 0; n < word.length; k++) n += r.gdi[k].text.length;
          expect(word.startsWith(g.text)).toBe(true);
          return g.x / 20;
        });
        const zero = starts[0] - page[0].x;
        let more = 0;
        page.forEach((p, i) => {
          if (i && page[i - 1].y !== p.y) more = 0;
          expect(Math.abs(starts[i] - zero - p.x - more), `${width} ${words[i]}`).toBeLessThan(0.12);
          more += p.emoji * (2812 / 2048 - 1) * (-r.gdi[0].height / 20);
        });
        for (const a of r.gdi) for (const b of r.gdi) if (a !== b && a.y === b.y && b.x > a.x) {
          pairs++;
          expect(b.x, `${width} ${a.text} ${b.text}`).toBeGreaterThanOrEqual(a.x + a.dx.reduce((n, d) => n + d, 0) - 1);
        }
        expect(Math.max(...standing(r).map((l) => l.end))).toBeLessThanOrEqual(widthOf(r.emf));
      }
    expect(pairs).toBeGreaterThan(100);
    // (the same words twice, side by side: the second from its own start)
    const two = { id: 2, x: 12, y: 0, text: "🔥 a b c d e f g h i", align: "justify" as const, width: 3 };
    const both = drawn({ ...two, x: 0 }, style, { captions: [{ ...two, id: 1, x: 0 }, two] });
    const n = both.gdi.length / 2;
    both.gdi.slice(0, n).forEach((g, i) => expect(Math.abs(both.gdi[n + i].x - g.x - (both.gdi[n].x - both.gdi[0].x))).toBeLessThanOrEqual(1));
  });

  it("the picture holds the whole of each letter of another typeface, however large the words", () => {
    // (the reach of each typeface's ink over the baseline and under it, and its width there, in ems: an emoji's by the typeface's own line, 2210 and 514 of 2048)
    for (const [text, up, down, wide] of [["🔥", 2210 / 2048, 514 / 2048, 2812 / 2048], ["試料 ㎍", 0.87, 0.2, 1], ["x ⚖", 0.7, 0.01, 0.89], ["H ⇌", 0.56, 0, 0.79], ["H ⟶", 0.46, 0, 1.33], ["産＿", 0.85, 0.2, 1]] as const) {
      const r = drawn({ text, size: 36 });
      const last = standing(r).pop()!;
      const y = r.gdi[r.gdi.length - 1].y / 20;
      expect(last.em).toBeCloseTo(48, 0);
      expect(y - up * last.em, `${text} over`).toBeGreaterThanOrEqual(0);
      expect(y + down * last.em, `${text} under`).toBeLessThanOrEqual(heightOf(r.emf));
      expect(last.x + wide * last.em, `${text} right`).toBeLessThanOrEqual(widthOf(r.emf));
      if (r.gdi[0].face !== "Latin Sans") expect(standing(r)[0].x, `${text} left`).toBeGreaterThanOrEqual(0);
      // (and no larger than a letter's own room over that)
      expect(widthOf(r.emf)).toBeLessThan(last.x + (wide + 0.5) * last.em);
    }
    // (an arrow over a letter narrower than it, first of all: 0.21 em to each side of where it is set)
    const arrow = drawn({ text: "i\u20D7", size: 36 }).gdi.find((g) => g.text === "\u20D7")!;
    expect(arrow.x / 20 - 0.21 * 48).toBeGreaterThanOrEqual(0);
    // (slanted for want of an italic: its top further right)
    const upright = drawn({ text: "加熱", size: 36 });
    const slanted = drawn({ text: "加熱", size: 36, marks: [{ from: 0, to: 2, italic: true }] });
    expect(widthOf(slanted.emf) - widthOf(upright.emf)).toBeGreaterThan(0.2 * 48);
  });

  it("the picture is the page's where such letters stay within its edge, and as tall and wide as it says for a slide", () => {
    for (const text of ["収率 82%", "加熱", "수율", "产率 α", "CO₂", "yield 82%"]) {
      const { layout, opts, emf } = drawn({ text });
      const page = (k: "x" | "y") => (layout.bounds.max[k] - layout.bounds.min[k]) * layout.zoom + 2 * opts.paddingPx;
      expect(Math.abs(widthOf(emf) - page("x")), text).toBeLessThan(0.02);
      expect(Math.abs(heightOf(emf) - page("y")), text).toBeLessThan(0.02);
    }
    for (const text of ["🔥", "x ⚖"]) {
      const { layout, opts } = drawn({ text, size: 36 });
      const { emf, widthPt, heightPt } = layoutEmf(layout, opts);
      expect((widthPt * 96) / 72).toBeCloseTo(widthOf(emf), 1);
      expect((heightPt * 96) / 72).toBeCloseTo(heightOf(emf), 1);
    }
  });

  it("a larger picture moves the whole drawing alike: its lines and its words stand to one another as on the page", () => {
    const bond = { atoms: [{ id: 1, el: "C", x: 0, y: 2, r: 0.9 }, { id: 2, el: "C", x: 1.5, y: 2, r: 0.9 }], bonds: [{ id: 1, a: 1, b: 2, order: 1, stereo: "none" }] } as unknown as Partial<Drawn>;
    const r = drawn({ text: "🔥", size: 36, y: 2 }, style, bond);
    const [l] = r.layout.lines;
    const [run] = r.layout.texts.flatMap((t) => placeLabel(t, t.fontPx, labelSetOf(r.opts)));
    const v = new DataView(r.emf.buffer, r.emf.byteOffset, r.emf.byteLength);
    let line: number[] = [];
    // (EMR_POLYLINE: Bounds, Count, aPoints)
    for (let at = 0; at < r.emf.length; at += v.getUint32(at + 4, true)) if (v.getUint32(at, true) === 4) line = [28, 32, 36, 40].map((o) => v.getInt32(at + o, true) / 20);
    const zoom = r.layout.zoom;
    expect(line[0] - r.gdi[0].x / 20).toBeCloseTo((l.x1 - run.x) * zoom, 0);
    expect(line[1] - r.gdi[0].y / 20).toBeCloseTo((run.y - l.y1) * zoom, 0);
    expect(line[2] - line[0]).toBeCloseTo((l.x2 - l.x1) * zoom, 0);
    // (higher than the page's picture, over the drawing and under it)
    expect(heightOf(r.emf)).toBeGreaterThan((r.layout.bounds.max.y - r.layout.bounds.min.y) * zoom + 2 * r.opts.paddingPx + 10);
  });

  it("an atom's label that begins with an emoji or a rare character has it whole, at either end of a bond, in GDI's text and EMF+'s", () => {
    // (two labels, the first on the left end of its bond and turned round, the second on the right)
    const label = (left: string, right: string) => {
      const part = { atoms: [{ id: 1, el: left, x: 0, y: 0, r: 0.9 }, { id: 2, el: "C", x: 1.3, y: 0.75, r: 0.9 }, { id: 3, el: right, x: 2.6, y: 0, r: 0.9 }], bonds: [{ id: 1, a: 1, b: 2, order: 1, stereo: "none" }, { id: 2, a: 2, b: 3, order: 1, stereo: "none" }] } as unknown as Partial<Drawn>;
      const { layout, opts } = drawingLayout({ atoms: [], bonds: [], ...part }, NONE, style);
      return textRecords(layoutEmf(layout, opts).emf);
    };
    for (const [ch, face] of [["🔥", "Segoe UI Emoji"], ["𠮷", "SimSun-ExtB"], ["𝛼", "Segoe UI Symbol"]]) {
      const r = label(`${ch}H2`, `${ch}H2O`);
      expect(r.gdi.filter((g) => g.face === face).map((g) => g.text), ch).toEqual([ch, ch]);
      expect(r.plus.filter((p) => p.kind === "string").map((p) => [p.face, p.letters[0].ch]), ch).toEqual([[face, ch], [face, ch]]);
      expect(r.gdi.some((g) => /\p{Cs}/u.test(g.text)), ch).toBe(false);
      expect(r.plus.filter((p) => p.kind === "looked up").flatMap((p) => p.letters.map((l) => l.ch)).join("")).toMatch(/^[H2O]+$/);
    }
  });

  it("a vector's arrow is set about the middle of its letter, over a tall one; a key's cap round its digit, and nothing beside them moves", () => {
    const font = labelFont("Latin Sans");
    // (its ink is as far to the left of where it is set as to the right, and from 0.60 em up, over a small letter's 0.52)
    for (const [text, letter, lift] of [["v\u20D7 = 2", "v", 0], ["F\u20D7 = 2", "F", Math.max(...font.hull("F").map((p) => p.y)) - 0.52], ["1\uFE0F\u20E3 = 2", "1", 0]] as const) {
      const r = drawn({ text });
      const plain = drawn({ text: text.replace(/[\uFE0F\u20D7\u20E3]/g, "") });
      const mark = r.gdi.find((g) => g.face === "Segoe UI Symbol")!;
      const em = -mark.height / 20;
      expect([mark.text, mark.dx]).toEqual([text[text.length - 5], [0]]);
      const middle = r.gdi[0].x / 20 + (font.advance(letter) * em) / 2;
      expect(Math.abs(mark.x / 20 - middle), text).toBeLessThan(0.08);
      expect((r.gdi[0].y - mark.y) / 20, text).toBeCloseTo(lift * em, 1);
      const [drawnMark] = r.plus.find((p) => p.face === "Segoe UI Symbol")!.letters;
      expect([drawnMark.ch, drawnMark.x, drawnMark.y]).toEqual([mark.text, expect.closeTo(mark.x / 20, 3), expect.closeTo(mark.y / 20, 3)]);
      const others = (d: typeof r) => standing(d).filter((l) => !/[\uFE0F\u20D7\u20E3]/.test(l.ch)).map((l) => [l.ch, Math.round(20 * l.x) - d.gdi[0].x]);
      expect(others(r)).toEqual(others(plain));
    }
    // (large: the arrow over a capital within the picture)
    const large = drawn({ text: "F\u20D7", size: 36 });
    const arrow = large.gdi.find((g) => g.face === "Segoe UI Symbol")!;
    expect(arrow.y / 20 - 0.82 * 48).toBeGreaterThanOrEqual(0);
  });

  it("goes on after an emoji within one line of one caption alone: not from another caption beside it, nor from the last line of the same words beside it", () => {
    const { layout, opts } = drawn({ text: "x" });
    const [t] = layout.texts;
    const second = (first: { text: string; at: number }, among: { text: string; at: number }) => {
      const texts = [{ ...t, text: "🔥", runs: [{ text: "🔥" }], among: first }, { ...t, x: t.x + 5, text: "y", runs: [{ text: "y" }], among }];
      const { gdi } = textRecords(layoutEmf({ ...layout, texts }, opts).emf);
      return (gdi[1].x - gdi[0].x) / 20 / layout.zoom;
    };
    const words = { text: "z 🔥 y", at: 2 };
    const apart = second(words, { text: "y\ny z\ny", at: 4 });
    expect(second(words, { text: words.text, at: 0 })).toBeCloseTo(apart, 2);
    expect(second(words, { text: words.text, at: 5 })).toBeGreaterThan(apart + 0.1);
  });

  it("the letter of a label on its atom is whole: a sign with the selector that makes it an emoji", () => {
    for (const [el, on] of [["xyz\u26A0\uFE0F", "\u26A0\uFE0F"], ["xyz🔥", "🔥"], ["xyz", "z"]]) {
      const part = { atoms: [{ id: 1, el, x: 0, y: 0, r: 0.9 }, { id: 2, el: "C", x: 1.5, y: 0, r: 0.9 }], bonds: [{ id: 1, a: 1, b: 2, order: 1, stereo: "none" }] } as unknown as Partial<Drawn>;
      const [t] = drawingLayout({ atoms: [], bonds: [], ...part }, NONE, style).layout.texts;
      expect(t.runs![t.anchorRun!].text, el).toBe(on);
    }
  });

  it("a label's letter stays on its atom, off the bond, whatever room an emoji beside it takes", () => {
    /** The first line of a bond from an atom so labelled, and the label's letters, from the bond's far end, in pixels. */
    const label = (el: string, x: number) => {
      const part = { atoms: [{ id: 1, el, x, y: 0, r: 0.9 }, { id: 2, el: "C", x: 0, y: 0, r: 0.9 }], bonds: [{ id: 1, a: 1, b: 2, order: 1, stereo: "none" }] } as unknown as Partial<Drawn>;
      const { layout, opts } = drawingLayout({ atoms: [], bonds: [], ...part }, NONE, style);
      const { emf } = layoutEmf(layout, opts);
      const v = new DataView(emf.buffer, emf.byteOffset, emf.byteLength);
      let ends: number[] = [];
      // (EMR_POLYLINE: Bounds, Count, aPoints)
      for (let at = 0; at < emf.length; at += v.getUint32(at + 4, true)) if (v.getUint32(at, true) === 4) ends = [v.getInt32(at + 28, true) / 20, v.getInt32(at + 36, true) / 20];
      const letters = standing(textRecords(emf));
      return { bond: { from: Math.min(...ends), to: Math.max(...ends) }, letters, width: widthOf(emf), layout };
    };
    // (at the left end of its bond, the label ends before the bond begins; at the right end it begins after it - an emoji's ink is a tenth of an em within its room at each side, a letter's half of that)
    for (const el of ["🔥H2", "🔥🔥H", "🔥", "H2🔥", "H2🔥🔥🔥"]) {
      const left = label(el, -1.5);
      const em = left.letters[0].em;
      expect(Math.max(...left.letters.map((l) => l.end - (l.ch === "🔥" ? 0.1 : 0.05) * em)), `${el} left`).toBeLessThanOrEqual(left.bond.from);
      expect(Math.min(...left.letters.map((l) => l.x))).toBeGreaterThanOrEqual(0);
      const right = label(el, 1.5);
      expect(Math.min(...right.letters.map((l) => l.x + (l.ch === "🔥" ? 0.1 : 0.05) * em)), `${el} right`).toBeGreaterThanOrEqual(right.bond.to);
      expect(Math.max(...right.letters.map((l) => l.end))).toBeLessThanOrEqual(right.width);
    }
  });

  it("half a letter in words is no box: no record has it, and what follows it stands as if it were not there", () => {
    for (const [cut, whole] of [["a\uD83Db", "ab"], ["a\uDE00b 収\uD83D", "ab 収"], ["🔥\uD83D b", "🔥 b"]]) {
      const [r, w] = [drawn({ text: cut }), drawn({ text: whole })];
      expect(faces(r), cut).toEqual(faces(w));
      expect(r.gdi.map((g) => [g.x, g.dx]), cut).toEqual(w.gdi.map((g) => [g.x, g.dx]));
      expect(r.plus.flatMap((p) => p.letters), cut).toEqual(w.plus.flatMap((p) => p.letters));
      expect(widthOf(r.emf)).toBe(widthOf(w.emf));
    }
    // (first of all, and alone)
    expect(drawn({ text: "\uD83D収率" }).gdi.map((g) => [g.text, g.dx])).toEqual(drawn({ text: "収率" }).gdi.map((g) => [g.text, g.dx]));
    expect(textRecords(drawn({ text: "\uD83D" }).emf)).toEqual({ gdi: [], plus: [], formats: 0 });
  });

  it("bold and italic ones asked for so, in the typeface that has them", () => {
    const r = drawn({ text: "a 収率 b", marks: [{ from: 2, to: 3, bold: true }, { from: 3, to: 4, italic: true }] });
    expect(r.gdi.filter((g) => g.face === "Yu Gothic").map((g) => [g.text, g.weight, g.italic])).toEqual([["収", 700, 0], ["率", 400, 1]]);
    expect(r.plus.filter((p) => p.face === "Yu Gothic").map((p) => p.style)).toEqual([1, 2]);
  });

  it("a bold run's letters stand by their own bold widths, those of another typeface beside them too", () => {
    const upright = read("IBMPlexSans-Regular.ttf");
    const bold = read("IBMPlexSans-Bold.ttf", "../../../src-tauri/resources/fonts");
    registerGlyphs("Bold Sans", upright);
    registerCut("Bold Sans", { bold: true }, bold);
    const r = drawn({ text: "mm収mm", marks: [{ from: 0, to: 3, bold: true }] }, { ...style, fontFamily: "Bold Sans" });
    expect(r.gdi.map((g) => [g.text, g.weight])).toEqual([["mm", 700], ["収", 700], ["mm", 400]]);
    const units = -r.gdi[0].height;
    expect(Math.abs(bold.advance("m") - upright.advance("m")) * units).toBeGreaterThan(3);
    expect(Math.abs(r.gdi[0].dx[0] - bold.advance("m") * units)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.gdi[2].dx[0] - upright.advance("m") * units)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.gdi[1].x - r.gdi[0].x - 2 * bold.advance("m") * units)).toBeLessThanOrEqual(2);
  });

  it("a count after a closing bracket stands as near to it as one does to an h, by the letters it is written in: upright, bold, and after an emoji", () => {
    registerGlyphs("Counted Sans", read("IBMPlexSans-Regular.ttf"));
    registerCut("Counted Sans", { bold: true }, read("IBMPlexSans-Bold.ttf", "../../../src-tauri/resources/fonts"));
    const as = { ...style, fontFamily: "Counted Sans" };
    /** The ink between the last count of `text` and the letter before it, in ems, as EMF+ has their places. */
    const gap = (text: string, bold: boolean) => {
      const { plus } = drawn({ text, marks: bold ? [{ from: 0, to: text.length, bold: true }] : [] }, as);
      const [before, count] = [plus[plus.length - 2], plus[plus.length - 1]];
      expect(before.style).toBe(bold ? 1 : 0);
      const font = labelFont("Counted Sans").cut({ bold });
      const ink = (l: Plus["letters"][number], em: number) => font.hull(l.ch).map((q) => ({ x: l.x + q.x * em, y: l.y - q.y * em }));
      const [a, b] = [ink(before.letters[before.letters.length - 1], before.em), ink(count.letters[0], count.em)];
      const off = (q: { x: number; y: number }, of: typeof a) =>
        Math.min(...of.map((u, i) => {
          const v = of[(i + 1) % of.length];
          const t = Math.max(0, Math.min(1, ((q.x - u.x) * (v.x - u.x) + (q.y - u.y) * (v.y - u.y)) / ((v.x - u.x) ** 2 + (v.y - u.y) ** 2)));
          return Math.hypot(q.x - u.x - t * (v.x - u.x), q.y - u.y - t * (v.y - u.y));
        }));
      return { ink: Math.min(...a.map((q) => off(q, b)), ...b.map((q) => off(q, a))) / before.em, unit: 1 / 20 / before.em };
    };
    for (const bold of [false, true]) {
      const wanted = gap("PPh3", bold);
      for (const text of ["Si(CH3)3", "\u{1F525} Si(CH3)3", "\u53CE\u7387 Si(CH3)3"]) expect(Math.abs(gap(text, bold).ink - wanted.ink), `${text} ${bold}`).toBeLessThan(2 * wanted.unit);
    }
  });

  it("one typeface by two character sets is two fonts: a drawing in Yu Gothic, its file not read", () => {
    const r = drawn({ text: "Yield 収率" }, { ...style, fontFamily: "Yu Gothic" });
    expect(faces(r)).toEqual([["Yield ", "Yu Gothic", 1], ["収率", "Yu Gothic", 128]]);
  });

  it("a label on two lines keeps its second where it is, whatever emoji its first has", () => {
    const { layout, opts } = drawn({ text: "x" });
    const texts = [{ ...layout.texts[0], text: "🔥H2", runs: [{ text: "🔥" }, { text: "H" }, { text: "2", sub: true }], anchorRun: 0, stack: "below" as const, atom: 0 }];
    const { gdi } = textRecords(layoutEmf({ ...layout, texts }, opts).emf);
    const page = placeLabel(texts[0], texts[0].fontPx, labelSetOf(opts));
    expect(gdi.map((g) => g.text)).toEqual(["🔥", "H", "2"]);
    gdi.forEach((g, i) => expect(Math.abs((g.x - gdi[0].x) / 20 - (page[i].x - page[0].x) * layout.zoom), g.text).toBeLessThan(0.11));
  });

  it("a run is of the writing of the words it is among, though it is marked apart", () => {
    const r = drawn({ text: "产率", marks: [{ from: 1, to: 2, bold: true }] });
    expect(faces(r)).toEqual([["产", "Microsoft YaHei", 134], ["率", "Microsoft YaHei", 134]]);
  });

  it("a word has one typeface though a part of it is bold, beside a word of another writing with the same character", () => {
    const r = drawn({ text: "수율 产率 產率", marks: [{ from: 4, to: 5, bold: true }] });
    expect(faces(r)).toEqual([["수율 ", "Malgun Gothic", 129], ["产", "Microsoft YaHei", 134], ["率", "Microsoft YaHei", 134], [" 產率", "Microsoft JhengHei", 136]]);
  });

  it("a text of several lines is in one typeface, though some of its lines alone could be another writing's", () => {
    const long = "加热回流两小时，然后冷却至室温并过滤，用水洗涤后干燥得到白色固体";
    const broken = drawn({ text: long, width: 5 });
    expect(broken.gdi.length).toBeGreaterThan(5);
    expect(broken.gdi.map((g) => g.text).join("")).toBe(long);
    expect(new Set(broken.gdi.map((g) => `${g.face} ${g.charset}`))).toEqual(new Set(["Microsoft YaHei 134"]));
    // (lines as typed; and a spread line's words, each set on its own - 温度 and 回流 are Japanese by themselves)
    expect(faces(drawn({ text: "加热\n回流" }))).toEqual([["加热", "Microsoft YaHei", 134], ["回流", "Microsoft YaHei", 134]]);
    const spread = drawn({ text: "反应 温度 加热 回流 时间 小时", align: "justify", width: 8 });
    expect(spread.gdi.length).toBeGreaterThan(4);
    expect(new Set(spread.gdi.map((g) => g.face))).toEqual(new Set(["Microsoft YaHei"]));
    // (a word broken over two lines, with Korean on the lines round it; part of it marked)
    const two = drawn({ text: "수율\n产率 产率 产率", width: 2.5, marks: [{ from: 4, to: 5, bold: true }] });
    expect(two.gdi.length).toBeGreaterThan(4);
    expect(two.gdi.filter((g) => /[产率]/.test(g.text)).every((g) => g.face === "Microsoft YaHei")).toBe(true);
  });

  it("kana with their voicing marks typed apart stand as close as those with it in one, the marks with their kana", () => {
    const apart = drawn({ text: "か\u3099すを加熱 ハ\u309A" });
    const whole = drawn({ text: "がすを加熱 パ" });
    expect(faces(apart)).toEqual([["か\u3099すを加熱 ハ\u309A", "Yu Gothic", 128]]);
    // (a mark's own advance none; GDI's and EMF+'s letters alike)
    const letters = (r: typeof apart) => standing(r).filter((l) => !/\p{M}/u.test(l.ch)).map((l) => Math.round(20 * l.x) - r.gdi[0].x);
    expect(letters(apart)).toEqual(letters(whole));
    const plus = (r: typeof apart) => r.plus.flatMap((p) => p.letters).filter((l) => !/\p{M}/u.test(l.ch)).map((l) => Math.round(20 * l.x) - r.gdi[0].x);
    expect(plus(apart)).toEqual(plus(whole));
    // (EMF+ draws each mark where its kana ends: it has its ink to the left of that)
    const [ka, mark, su] = apart.plus[0].letters;
    expect([mark.ch, mark.x]).toEqual(["\u3099", su.x]);
    expect(su.x - ka.x).toBeCloseTo(apart.plus[0].em, 1);
    // (no em more; the ink of the last kana with its mark in it is a little wider)
    expect(Math.abs(widthOf(apart.emf) - widthOf(whole.emf))).toBeLessThan(2);
  });

  it("one record a run, in its own typeface, where that has every letter", () => {
    const r = drawn({ text: "25 °C, α-pinene ± 1" });
    expect(faces(r)).toEqual([["25 °C, α-pinene ± 1", "Latin Sans", 1]]);
    expect(r.plus).toHaveLength(1);
    expect(labelFont("Latin Sans").has("α")).toBe(true);
  });

  it("words are read once, however many of their letters are marked", () => {
    // (counted by how often the typeface is asked for a letter: once a letter in all, and not once a letter for each run)
    let asked = 0;
    const plain = read("IBMPlexSans-Regular.ttf");
    registerGlyphs("Counting Sans", { ...plain, has: (ch) => { if (ch > "\u3000") asked++; return plain.has(ch); } });
    const text = "反応温度を25℃に保ち加熱還流".repeat(40);
    const count = (marks: Partial<Words>) => {
      const { layout, opts } = drawingLayout({ atoms: [], bonds: [], captions: [{ id: 1, x: 0, y: 0, text, ...marks }] }, NONE, { ...style, fontFamily: "Counting Sans" });
      asked = 0;
      layoutEmf(layout, opts);
      return asked;
    };
    const once = count({});
    const marked = count({ marks: Array.from({ length: 100 }, (_, i) => ({ from: 4 * i, to: 4 * i + 2, bold: true })) });
    expect(once).toBeGreaterThan(0);
    expect(once).toBeLessThan(8 * text.length);
    expect(marked).toBeLessThan(3 * once);
  });

  it("an emoji's string format is not lost to a font, however many sizes and typefaces a drawing has", () => {
    const { layout, opts } = drawn({ text: "🔥 収 a" });
    const texts = Array.from({ length: 80 }, (_, i) => ({ ...layout.texts[0], fontPx: layout.texts[0].fontPx * (1 + i / 20) }));
    // (textRecords checks each string's format and each font by its kind)
    const { plus, formats } = textRecords(layoutEmf({ ...layout, texts }, opts).emf);
    expect(formats).toBe(1);
    expect(plus.filter((p) => p.kind === "string").map((p) => p.face)).toEqual(Array(80).fill("Segoe UI Emoji"));
  });
});
