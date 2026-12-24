import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import { readKerning } from "./kerning";
import { readGlyphs, registerGlyphs } from "./labelFonts";
import { drawnAsNothing, facesAmong, lineAscent } from "./readerFaces";

const read = (file: string) => {
  const b = readFileSync(new URL(`../../assets/fonts/${file}`, import.meta.url));
  const bytes = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  return readGlyphs(parse(bytes), readKerning(bytes));
};
// a typeface of Latin letters and Greek, its file read; one that has Japanese of its own; and Meno's Japanese one, which has the same
const latin = read("IBMPlexSans-Regular.ttf");
registerGlyphs("Latin Sans", latin);
const japanese = read("IBMPlexSansJP-Regular.ttf");
registerGlyphs("Own Japanese", japanese);
registerGlyphs("IBM Plex Sans JP", japanese);

const J = "Yu Gothic 128";
const K = "Malgun Gothic 129";
const S = "Microsoft YaHei 134";
const T = "Microsoft JhengHei 136";
const SIGNS = "Segoe UI Symbol 1";
const EMOJI = "Segoe UI Emoji 1";
/** The parts of `text` alone, or of `whole` from its `at`-th code unit on. */
const faceParts = (text: string, family: string, whole = text, at = 0) => facesAmong(whole, family)(text, at);
/** The parts of `text`, where it first stands in `whole`. */
const named = (text: string, family = "Latin Sans", whole = text) => faceParts(text, family, whole, whole.indexOf(text)).map((p) => [p.text, p.as ? `${p.as.face} ${p.as.charset}` : "own"]);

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
    ["Chinese characters beside Korean, in brackets: no Korean typeface for a word without Hangul", "수율(收率)", [["수율", K], ["(", "own"], ["收率", J], [")", "own"]]],
    ["a word of Hangul and Chinese characters the Korean typeface has", "收率은", [["收率은", K]]],
    ["a word of Hangul and characters it has not: divided at the Hangul, the characters in one typeface", "산화反应", [["산화", K], ["反应", S]]],
    ["a character Korean has too, in a Chinese word beside Korean", "수율 产率 產率", [["수율 ", K], ["产率 ", S], ["產率", T]]],
    ["punctuation, with the words it is in", "产率。收率", [["产率。收率", S]]],
    ["punctuation and full-width forms alone", "（％）", [["（％）", J]]],
    ["a simplified character in a word with kana: in the one typeface that has both", "产の", [["产の", S]]],
    ["characters of two writings in a word: in the typeface that has them all", "产產の", [["产產の", S]]],
    ["letters no one typeface has together: letter by letter", "产ｶ", [["产", S], ["ｶ", J]]],
    ["the same, a letter in the typeface of the writing it tells of before one that only has it too", "產ｶ", [["產", T], ["ｶ", J]]],
    ["the same, a letter that tells of none in the typeface that has it", "㐀ｶ", [["㐀", S], ["ｶ", J]]],
    ["a letter none of these has, in simplified Chinese: with its text", "ㄮ产", [["ㄮ产", S]]],
    ["a letter with its accent, in the middle of a word: one word", "产\u0301の", [["产\u0301の", S]]],
    ["a Japanese character of the vendors' rows of Shift_JIS", "髙橋", [["髙橋", J]]],
    ["a Japanese character of JIS X 0212, in kana", "丂の", [["丂の", J]]],
    ["a letter left to whoever uses a code page: no typeface's", "产率 \uE766", [["产率 ", S], ["\uE766", "own"]]],
    ["a sign beside Korean, which tells of no other writing", "수율 ℃", [["수율 ", K], ["℃", SIGNS]]],
    ["a Japanese character of no Shift_JIS, in kana", "剝がす", [["剝がす", J]]],
    ["a Japanese character of no Shift_JIS, among characters alone", "剝離", [["剝離", J]]],
    ["a squared unit and a Roman numeral", "㎎ Ⅲ", [["㎎ Ⅲ", J]]],
    ["an equilibrium arrow", "A ⇌ B", [["A ", "own"], ["⇌ ", SIGNS], ["B", "own"]]],
    ["a sign a Japanese text's typeface has", "反応 ℃", [["反応 ℃", J]]],
    ["emoji, of whichever year, within the first plane or not", "🔥🧪⚡", [["🔥🧪⚡", EMOJI]]],
    ["a pictograph shown as text by default, beyond the first plane", "🌡", [["🌡", EMOJI]]],
    ["a sign, and the emoji asked for of it", "⚗ ⚗\uFE0F", [["⚗ ", SIGNS], ["⚗\uFE0F", EMOJI]]],
    ["a mathematical letter", "𝛼", [["𝛼", SIGNS]]],
    ["a character beyond the first plane", "𠮷", [["𠮷", "SimSun-ExtB 1"]]],
    ["a script none of these is for: as before", "น้ำ", [["น้ำ", "own"]]],
    ["the newer elements' names, in a word and alone: in the Chinese typeface that has them", "鿭离子 合成鿏 鿔 鿬 鿫", [["鿭离子 合成鿏 鿔 鿬 鿫", S]]],
    ["a newer element's name alone, which tells of no writing", "鿫", [["鿫", S]]],
    ["Chinese characters of Extension A", "㐀 㑇 䴙 䶿", [["㐀 㑇 䴙 䶿", S]]],
    ["one of them that Japanese has too, in kana", "㐂の", [["㐂の", S]]],
    ["small plus and minus raised as charges, in simplified Chinese", "溶液中Na\uFE62和Cl\uFE63离子", [["溶液中", S], ["Na", "own"], ["\uFE62和", S], ["Cl", "own"], ["\uFE63离子", S]]],
    ["the same in traditional Chinese", "溶液產生\uFE62和", [["溶液產生\uFE62和", T]]],
    ["the same beside Latin letters alone: they tell of no writing", "Na\uFE62 Cl\uFE63", [["Na", "own"], ["\uFE62 ", S], ["Cl", "own"], ["\uFE63", S]]],
    ["the angstrom sign, and letters lowered and raised", "1.54 \u212B, K\u2098 k\u209C x\u2071", [["1.54 ", "own"], ["\u212B", SIGNS], [", K", "own"], ["\u2098 ", SIGNS], ["k", "own"], ["\u209C ", SIGNS], ["x", "own"], ["\u2071", SIGNS]]],
    ["the angstrom sign in a Japanese text, whose typeface has it", "距離 1.54 \u212B", [["距離 ", J], ["1.54 ", "own"], ["\u212B", J]]],
    ["a vector's arrow and a key's cap: a part of their own, the letter before them in its own typeface", "F\u20D7 = 1\uFE0F\u20E3 x", [["F", "own"], ["\u20D7", SIGNS], [" = 1\uFE0F", "own"], ["\u20E3", SIGNS], [" x", "own"]]],
    ["such a mark after a letter of another typeface: with that", "🔥\u20D7", [["🔥\u20D7", EMOJI]]],
  ];
  it.each(cases)("%s: %s", (_, text, parts) => {
    // (the sign is in the page's Japanese typeface but not in this one's)
    expect(named(text)).toEqual(parts);
  });

  it("names no other typeface for a mark or a sign the drawing's own has", () => {
    registerGlyphs("Has Marks", { ...latin, has: (ch) => "\u20D7\u212B".includes(ch) || latin.has(ch) });
    expect(named("v\u20D7 1 \u212B", "Has Marks")).toEqual([["v\u20D7 1 \u212B", "own"]]);
  });

  it("names a typeface for a letter of two code units though the drawing's own has it: EMF+ cannot look it up there", () => {
    registerGlyphs("Has Beyond", { ...latin, has: (ch) => ch === "𝛼" || latin.has(ch) });
    expect(named("a𝛼", "Has Beyond")).toEqual([["a", "own"], ["𝛼", SIGNS]]);
  });

  it("is its own, one part, where it has every letter: Latin, Greek, a sign, an accent", () => {
    for (const text of ["", "H2SO4 (cat.)", "25 °C ± 1", "α-pinene", "e\u0301"]) expect(faceParts(text, "Latin Sans"), text).toEqual([{ text, from: 0 }]);
  });

  it("is its own for Japanese where it has that, but for Meno's own Japanese typeface, which a reader has not", () => {
    expect(named("収率 80%", "Own Japanese")).toEqual([["収率 80%", "own"]]);
    expect(named("収率 80%", "IBM Plex Sans JP")).toEqual([["収率 ", J], ["80%", "own"]]);
    // (a word no typeface has whole: its own letters its own)
    expect(named("収产ｶ", "Own Japanese")).toEqual([["収", "own"], ["产", S], ["ｶ", "own"]]);
    // (Korean it has none of)
    expect(named("収率 수율", "Own Japanese")).toEqual([["収率 ", "own"], ["수율", K]]);
  });

  it("does not take a letter for its own where its file has not been read, if few typefaces have it; any other it does", () => {
    expect(named("収率 α 🔥 ⇌", "Never Read")).toEqual([["収率 ", J], ["α ", "own"], ["🔥 ", EMOJI], ["⇌", "own"]]);
  });

  it("tells the writing by the words a run stands among", () => {
    expect(named("率", "Latin Sans", "率")).toEqual([["率", J]]);
    expect(named("率", "Latin Sans", "产率")).toEqual([["率", S]]);
    expect(named("率", "Latin Sans", "產率")).toEqual([["率", T]]);
    // (a word written alike in both, beside one that is not)
    expect(named("温度", "Latin Sans", "反应 温度")).toEqual([["温度", S]]);
    // (never Korean, which is told by Hangul in the word itself)
    expect(named("率", "Latin Sans", "수율 率")).toEqual([["率", J]]);
  });

  it("gives a word one typeface, however it is marked: a run is told where in the words it is", () => {
    const as = (text: string, whole: string, at: number) => faceParts(text, "Latin Sans", whole, at).map((p) => p.as?.face);
    // (the same character, in the second word and in the third)
    expect(as("率", "수율 产率 產率", 4)).toEqual(["Microsoft YaHei"]);
    expect(as("率", "수율 产率 產率", 7)).toEqual(["Microsoft JhengHei"]);
    expect(as("率 產", "수율 产率 產率", 4)).toEqual(["Microsoft YaHei", "Microsoft JhengHei"]);
    expect(as("は", "🔥収率は", 4)).toEqual(["Yu Gothic"]);
  });

  it("is its own for a word it has every letter of, and another's for the whole of one it has not", () => {
    expect(named("収率 产率", "Own Japanese")).toEqual([["収率 ", "own"], ["产率", S]]);
  });

  it("tells how wide an emoji is there, and no more of the letters flags are written with", () => {
    const [fire] = faceParts("🔥", "Latin Sans");
    expect(fire.as!.room).toBeCloseTo(1.373, 3);
    const [flag] = faceParts("🇯🇵", "Latin Sans");
    expect([flag.text, flag.as!.face, flag.as!.room]).toEqual(["🇯🇵", "Segoe UI Emoji", undefined]);
    expect(faceParts("⇌", "Latin Sans")[0].as!.room).toBeUndefined();
  });

  it("keeps white space, accents and selectors with the letter before them - or the one after, at the start - and counts letters, not code units", () => {
    expect(faceParts("🔥\uFE0F 収 率x", "Latin Sans")).toEqual([
      { text: "🔥\uFE0F ", from: 0, as: expect.objectContaining({ face: "Segoe UI Emoji" }) },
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
    expect(lineAscent("Segoe UI Emoji")).toBeCloseTo(1.0791, 4);
    expect(lineAscent("SimSun-ExtB")).toBeCloseTo(0.8594, 4);
  });
});
