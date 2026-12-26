import { describe, expect, it } from "vitest";
import { figuresOf, wordsIn, type Box, type PageObject } from "../../../../lib/pdf/figures";
import { pageTextFrom } from "../../../../lib/pdf/text";
import { captionSays } from "./pageStructures";

// (a page made up here: compounds drawn with lines, and lines of words, each word's letters 4 points wide and 7 high)
type Thing = { object: PageObject; text?: string };
const WIDE = 4;
const HIGH = 7;
/** A line of words from `x`, its top at `y`. */
const line = (text: string, x: number, y: number): Thing => ({ object: { kind: "text", box: [x, y, x + WIDE * text.length, y + HIGH] }, text });
/** A line of words about the middle `mid`. */
const about = (text: string, mid: number, y: number) => line(text, mid - (WIDE * text.length) / 2, y);
/** A compound 72 points wide from `x`, its foot 14 under `y`. */
const compound = (x: number, y: number): Thing[] =>
  Array.from({ length: 6 }, (_, i) => ({ object: { kind: "path", box: [x + i * 12, y + (i % 2) * 7, x + i * 12 + 12, y + (i % 2) * 7 + 7] } }));
/** The page's foot and its far edge, so that it is as large as a page is. */
const PAGE: Thing[] = [line("1", 60, 20), line("Meno", 540, 780)];

function figures(...things: Thing[]): Box[] {
  const all = [...PAGE, ...things];
  // (the page's letters: a blank between two words has no box, as the reader gives one the PDF does not set)
  const written = all.flatMap(({ object, text }) => [...(text ?? "")].map((c, i): [string, Box | null] => [c, c === " " ? null : [object.box[0] + WIDE * i, object.box[1], object.box[0] + WIDE * (i + 1), object.box[3]]]).concat(text ? [["\n", null]] : []));
  const text = pageTextFrom(
    written.map(([c]) => c).join(""),
    written.map(([, b]) => b),
  );
  return figuresOf(
    all.map((t) => t.object),
    (b) => wordsIn(text, b),
  );
}

// (one compound, from 200 to 272 across, its middle 236, its foot at 314)
const ONE = compound(200, 300);
const MID = 236;
const BARE: Box = [200, 300, 272, 314];
const foot = (...things: Thing[]) => {
  const f = figures(...ONE, ...things);
  expect(f).toHaveLength(1);
  return f[0][3];
};

describe("a line of words, as a compound's caption", () => {
  it("names a compound, with more than its number; is its number; runs on; ends what is above it; or is anything else", () => {
    for (const s of ["13 (R = Me)", "13, 82%", "Lactone (13)", "13a R = CH2OMe, 82% over two steps", "13 Lactone"]) expect([s, captionSays(s)]).toEqual([s, "names"]);
    for (const s of ["13", "(13)", "13a", "ent-13"]) expect([s, captionSays(s)]).toEqual([s, "number"]);
    // (five words of small letters)
    for (const s of ["13 (see above) was stirred with the base", "9, which was kept cold for a day"]) expect([s, captionSays(s)]).toEqual([s, "runs"]);
    for (const s of ["Scheme 4. Making of 13", "Table 2", "Synthesis of lactone (13)", "a Weighed when dry.", "[b] By weight.", "* Major isomer", "entry", "Compd."]) expect([s, captionSays(s)]).toEqual([s, "ends"]);
    for (const s of ["82%", "Methyl ester", "R = Me", "a R = Me"]) expect([s, captionSays(s)]).toEqual([s, "more"]);
  });
});

describe("a caption that names a compound is its figure's", () => {
  it("however much wider than the compound it is, 10 points under it", () => {
    const wide = about("13 (R = CH2OMe), 82% over two steps", MID, 324);
    expect(wide.object.box[2] - wide.object.box[0]).toBe(140);
    expect(figures(...ONE, wide)).toEqual([[166, 300, 306, 331]]);
    // (its first line within three of its own height, 21 points; no farther)
    expect(foot(about("13 (R = CH2OMe), 82%", MID, 335))).toBe(342);
    expect(foot(about("13 (R = CH2OMe), 82%", MID, 335.5))).toBe(314);
  });

  it("but never a line of running text, a title or a footnote, as near and as wide", () => {
    for (const s of ["13 (see above) was kept with the base", "Scheme 4. The lactone (13)", "a Weighed when dry."]) expect(figures(...ONE, about(s, MID, 324))).toEqual([BARE]);
    // (nor the head of a paragraph, though it reads as a caption: the next line runs, from the same edge)
    expect(figures(...ONE, line("13 (82%). 14, pale oil, bp 80-82", 180, 324), line("was then left to stand in the cold", 180, 334))).toEqual([BARE]);
    // (nor a line of a paragraph as wide as a column's: one next to it from the same edge to the same edge)
    const [first, next] = ["13 (R = Me), 82%; 14 (R = Et), 71%; 15 (R = Pr)", "16 (R = Bu), 60%; 17 (R = Ph), 55%; 18 (R = Bn)"];
    expect(figures(...ONE, about(first, MID, 324), about(next, MID, 334))).toEqual([BARE]);
  });

  it("with its name on the lines over its number, but not farther down than the fourth", () => {
    const names = (n: number) => [...Array.from({ length: n }, (_, k) => about("Methyl halobenzoate dimer", MID, 324 + 10 * k)), about("(13)", MID, 324 + 10 * n)];
    expect(foot(...names(1))).toBe(341);
    expect(foot(...names(3))).toBe(361);
    expect(foot(...names(4))).toBe(314);
    // (a number alone, farther off than a number is taken, says nothing of whose it is: it may be a table's, or the page's)
    expect(foot(about("13", MID, 330))).toBe(314);
  });

  it("each its own compound's: not one across two compounds, nor nearer the next one under it, nor past a rule", () => {
    const two = [...ONE, ...compound(330, 300)];
    expect(figures(...two, about("13 (R = CH2OMe), 82%", MID, 324), about("14 (R = CH2OEt), 71%", 366, 324))).toEqual([
      [196, 300, 276, 331],
      [326, 300, 406, 331],
    ]);
    // (from 187 to 385: under the middles of both, 236 and 366)
    expect(figures(...two, line("13 (R = Me), 82% in two steps, or 14 (R = Et), 71%", 187, 324))).toEqual([BARE, [330, 300, 402, 314]]);
    // (13 under the first and 6 over the next: the next one's)
    expect(figures(...ONE, ...compound(200, 340), about("14 (R = CH2OMe), 82%", MID, 327))).toEqual([BARE, [196, 327, 276, 354]]);
    expect(figures(...ONE, about("13 (R = CH2OMe), 82%", MID, 324), { object: { kind: "path", box: [100, 319, 500, 319.5] } })).toEqual([BARE]);
  });

  it("not a table's cells under it: what lies level with them, close by, names no compound", () => {
    const row = (y: number, n: number) => [line(String(n), 176, y), line(`${n}a (Me)`, 214, y), line("82", 262, y)];
    expect(figures(...ONE, ...[1, 2, 3, 4].flatMap((n) => row(320 + 10 * n, n)))).toEqual([BARE]);
    // (two captions side by side under one compound are both its)
    expect(foot(line("13a (Me)", 200, 330), line("13b (Et)", 242, 330))).toBe(337);
  });

  it("over it, where it stands by itself, 14 points off at most", () => {
    const over = (y: number, ...more: Thing[]) => figures(...ONE, about("13 (R = CH2OMe), 82%", MID, y), ...more)[0][1];
    expect(over(283)).toBe(283);
    expect(over(278)).toBe(300);
    // (the last line of what stands over it)
    expect(over(283, about("Methyl halobenzoate dimer", MID, 273))).toBe(300);
    expect(over(283, { object: { kind: "path", box: [100, 295, 500, 295.5] } })).toBe(300);
    // (9 under a compound over it, 10 over this one)
    expect(figures(...ONE, ...compound(200, 260), about("12 (R = CH2OMe), 82% in two steps", MID, 283))).toEqual([BARE, [170, 260, 302, 290]]);
  });

  it("not where it is another figure's already: a scheme's conditions over its arrow, under a compound drawn over them", () => {
    const path = (box: Box): Thing => ({ object: { kind: "path", box } });
    const scheme = [...compound(100, 360), path([180, 367, 236, 367.6]), path([232, 364, 240, 370]), ...compound(250, 360)];
    expect(figures(...compound(174, 310), about("5 (R = CH2OMe), 2 equiv", 210, 336), ...scheme)).toEqual([
      [174, 310, 246, 324],
      [100, 336, 322, 374],
    ]);
  });

  it("not where the box that takes it would lie over running text beside the compound", () => {
    // (the caption from 200 to 340; the text from 290 on, level with the compound)
    const caption = line("13 (R = CH2OMe), 82% over two steps", 200, 324);
    expect(foot(caption)).toBe(331);
    expect(figures(...ONE, caption, line("the oil was kept in the cold for a day and a night", 290, 303))).toEqual([BARE]);
  });
});

describe("a column of captions under a compound", () => {
  const RS = ["H", "Me", "Et", "Pr", "Bu", "Ph", "Bn"];
  /** `n` captions, 10 points a line, the first at `y`: "7a R = H", "7b R = Me"... */
  const column = (n: number, y = 324) => RS.slice(0, n).map((r, k) => line(`7${"abcdefg"[k]} R = ${r}, 80%`, 206, y + 10 * k));

  it("is taken whole, however deep", () => {
    for (const n of [2, 4, 7]) expect([n, foot(...column(n))]).toEqual([n, 331 + 10 * (n - 1)]);
    // (each with its yield on a line of its own; and set in two columns)
    expect(foot(...[0, 1, 2, 3].flatMap((k) => [line(`7${"abcd"[k]} (R = Me)`, 206, 324 + 20 * k), line("80%, pale oil", 206, 334 + 20 * k)]))).toBe(401);
    expect(foot(...[0, 1, 2, 3, 4].flatMap((k) => [line(`7${"abcde"[k]}, 80%`, 201, 324 + 10 * k), line(`7${"fghij"[k]}, 70%`, 241, 324 + 10 * k)]))).toBe(371);
  });

  it("with a little room between two that each name one - 10 points for lines 7 high, no more, and before a line that names none only 7", () => {
    expect(foot(...column(5), line("7f (R = Me)", 206, 381))).toBe(388);
    expect(foot(...column(5), line("7f (R = Me)", 206, 382))).toBe(371);
    expect(foot(...column(5), line("80%, pale oil", 206, 378))).toBe(385);
    expect(foot(...column(5), line("80%, pale oil", 206, 379))).toBe(371);
  });

  it("without the footnote under it, the running text, or more than two lines that name none", () => {
    expect(foot(...column(5), line("a Weighed when dry.", 206, 374))).toBe(371);
    expect(foot(...column(5), line("the oils were kept in the cold and the dark for a week", 206, 374))).toBe(371);
    expect(foot(...column(5), ...[0, 1, 2].map((k) => line("pale oil", 206, 374 + 10 * k)))).toBe(391);
  });

  it("without the next compound's caption, over that compound or under it", () => {
    // (the column's foot at 371; the next compound from 392 down: a caption 7 under the column, 7 over that compound - and one 4 over it)
    const next = compound(200, 392);
    const both = figures(...ONE, ...column(5), ...next, line("8 (R = Cl)", 206, 381), line("9, 55%", 206, 412));
    expect(both).toEqual([
      [200, 300, 272, 371],
      [200, 381, 272, 419],
    ]);
    expect(figures(...ONE, ...column(5), ...next, line("8 (R = Cl), 70%", 206, 412))).toEqual([
      [200, 300, 272, 371],
      [200, 392, 272, 419],
    ]);
  });

  it("is no table's column of numbers", () => {
    expect(foot(...[4, 5, 6, 7, 8].map((n, k) => line(String(n), 234, 330 + 10 * k)))).toBe(314);
    expect(foot(line("Compd.", 224, 330), ...[4, 5, 6, 7, 8].map((n, k) => line(String(n), 234, 340 + 10 * k)))).toBe(314);
  });
});
