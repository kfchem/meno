import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import { readKerning } from "./kerning";
import { readGlyphs, registerGlyphs } from "./labelFonts";
import { drawnAsNothing, faceParts, lineAscent } from "./readerFaces";

const read = (file: string) => {
  const b = readFileSync(new URL(`../../assets/fonts/${file}`, import.meta.url));
  const bytes = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  return readGlyphs(parse(bytes), readKerning(bytes));
};
// a typeface of Latin letters and Greek, its file read; one that has Japanese of its own; and Meno's Japanese one, which has the same
registerGlyphs("Latin Sans", read("IBMPlexSans-Regular.ttf"));
const japanese = read("IBMPlexSansJP-Regular.ttf");
registerGlyphs("Own Japanese", japanese);
registerGlyphs("IBM Plex Sans JP", japanese);

const J = "Yu Gothic 128";
const K = "Malgun Gothic 129";
const S = "Microsoft YaHei 134";
const T = "Microsoft JhengHei 136";
const SIGNS = "Segoe UI Symbol 1";
const EMOJI = "Segoe UI Emoji 1";
const named = (text: string, family = "Latin Sans", whole = text) => faceParts(text, family, whole).map((p) => [p.text, p.as ? `${p.as.face} ${p.as.charset}` : "own"]);

describe("the typefaces a metafile names for letters its own has not", () => {
  // (the character sets: SHIFTJIS 128, HANGUL 129, GB2312 134, CHINESEBIG5 136, DEFAULT 1)
  const cases: [string, string, string[][]][] = [
    ["Japanese, in kana and characters", "Yield 収率は", [["Yield ", "own"], ["収率は", J]]],
    ["Japanese characters alone, all of them Japanese", "収率", [["収率", J]]],
    ["a word that Japanese and Chinese write alike: Japanese, as on the page", "温度", [["温度", J]]],
    ["simplified Chinese", "产率 80%", [["产率 ", S], ["80%", "own"]]],
    ["simplified Chinese, but for one character Japanese too", "反应温度", [["反应温度", S]]],
    ["traditional Chinese", "產率", [["產率", T]]],
    ["Korean", "수율 80%", [["수율 ", K], ["80%", "own"]]],
    ["Korean with Chinese characters", "수율(收率)", [["수율", K], ["(", "own"], ["收率", K], [")", "own"]]],
    ["punctuation, with the words it is in", "产率。收率", [["产率。收率", S]]],
    ["punctuation and full-width forms alone", "（％）", [["（％）", J]]],
    ["a simplified character in a Japanese text", "产の", [["产", S], ["の", J]]],
    ["a Japanese character of no Shift_JIS, in kana", "剝がす", [["剝がす", J]]],
    ["a Japanese character of no Shift_JIS, among characters alone", "剝離", [["剝離", J]]],
    ["a squared unit and a Roman numeral", "㎎ Ⅲ", [["㎎ Ⅲ", J]]],
    ["an equilibrium arrow", "A ⇌ B", [["A ", "own"], ["⇌ ", SIGNS], ["B", "own"]]],
    ["a sign a Japanese text's typeface has", "反応 ℃", [["反応 ℃", J]]],
    ["an emoji, and one of later years", "🔥🧪", [["🔥", SIGNS], ["🧪", EMOJI]]],
    ["an emoji within the first plane", "⚡", [["⚡", SIGNS]]],
    ["a mathematical letter", "𝛼", [["𝛼", SIGNS]]],
    ["a character beyond the first plane", "𠮷", [["𠮷", "SimSun-ExtB 1"]]],
    ["a script none of these is for: as before", "น้ำ", [["น้ำ", "own"]]],
  ];
  it.each(cases)("%s: %s", (_, text, parts) => {
    // (the sign is in the page's Japanese typeface but not in this one's)
    expect(named(text)).toEqual(parts);
  });

  it("is its own, one part, where it has every letter: Latin, Greek, a sign, an accent", () => {
    for (const text of ["", "H2SO4 (cat.)", "25 °C ± 1", "α-pinene", "e\u0301"]) expect(faceParts(text, "Latin Sans"), text).toEqual([{ text, from: 0 }]);
  });

  it("is its own for Japanese where it has that, but for Meno's own Japanese typeface, which a reader has not", () => {
    expect(named("収率 80%", "Own Japanese")).toEqual([["収率 80%", "own"]]);
    expect(named("収率 80%", "IBM Plex Sans JP")).toEqual([["収率 ", J], ["80%", "own"]]);
    // (Korean it has none of)
    expect(named("収率 수율", "Own Japanese", "수율")).toEqual([["収率 ", "own"], ["수율", K]]);
  });

  it("does not take a letter for its own where its file has not been read, if few typefaces have it; any other it does", () => {
    expect(named("収率 α 🔥 ⇌", "Never Read")).toEqual([["収率 ", J], ["α ", "own"], ["🔥 ", SIGNS], ["⇌", "own"]]);
  });

  it("tells the writing by the words a run stands among", () => {
    expect(named("率", "Latin Sans", "率")).toEqual([["率", J]]);
    expect(named("率", "Latin Sans", "产率")).toEqual([["率", S]]);
    expect(named("率", "Latin Sans", "產率")).toEqual([["率", T]]);
    expect(named("率", "Latin Sans", "수율 率")).toEqual([["率", K]]);
  });

  it("keeps white space, accents and selectors with the letter before them - or the one after, at the start - and counts letters, not code units", () => {
    expect(faceParts("🔥\uFE0F 収 率x", "Latin Sans", "収率")).toEqual([
      { text: "🔥\uFE0F ", from: 0, as: expect.objectContaining({ face: "Segoe UI Symbol" }) },
      { text: "収 率", from: 3, as: expect.objectContaining({ face: "Yu Gothic" }) },
      { text: "x", from: 6 },
    ]);
    expect(named("か\u3099x")).toEqual([["か\u3099", J], ["x", "own"]]);
    expect(named("  収率")).toEqual([["  収率", J]]);
    expect(named("  x収")).toEqual([["  x", "own"], ["収", J]]);
  });

  it("loses no letter and moves none, whatever is mixed", () => {
    const text = "H₂O を 25 ℃ で 🔥 加熱, 产率 80% → 수율 ⇌ 𠮷 e\u0301";
    const parts = faceParts(text, "Latin Sans");
    expect(parts.map((p) => p.text).join("")).toBe(text);
    let at = 0;
    for (const p of parts) {
      expect(p.from).toBe(at);
      at += [...p.text].length;
    }
  });

  it("is had at once for the words of a full page: forty structures, ten texts each", () => {
    faceParts("収率 产率 產率 수율", "Latin Sans");
    const t = performance.now();
    for (let i = 0; i < 400; i++) faceParts(`反応温度 ${i} ℃`, "Latin Sans");
    expect(performance.now() - t).toBeLessThan(500);
  });

  it("knows what is drawn as nothing, and where the lines of the typefaces for letters beyond the first plane begin", () => {
    expect(["\uFE0F", "\u200D", "\u200B"].every(drawnAsNothing)).toBe(true);
    expect(["a", " ", "\u0301", "収"].some(drawnAsNothing)).toBe(false);
    expect(lineAscent("Segoe UI Symbol")).toBeCloseTo(1.0791, 4);
    expect(lineAscent("SimSun-ExtB")).toBeCloseTo(0.8594, 4);
  });
});
