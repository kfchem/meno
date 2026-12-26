import { describe, expect, it } from "vitest";
import { stylesOf, type WordsStyle } from "./captions";
import { numbersRead } from "./numbersRead";

/** A page's compounds: 1 to 5, with 3a to 3c and 5a, 5b. */
const IN_USE = ["1", "2", "3", "4", "5", "3a", "3b", "3c", "5a", "5b"];
const atomOf = (n: string) => (IN_USE.includes(n) ? IN_USE.indexOf(n) + 1 : null);
const read = (text: string, table = false, styles: (WordsStyle | undefined)[] = []) => numbersRead(text, styles, atomOf, table).map((m) => text.slice(m.from, m.to));

/** Lines in which no number is a compound's. */
const NEVER = [
  // amounts
  "3 h", "3h", "rt, 3 h", "3 equiv", "3 equiv.", "1.2 equiv", "NaH (3 equiv)", "3 eq.", "3 mol%", "3 mol % Pd", "3 %", "3%", "3 °C", "-3 °C", "0 to 3 °C", "3 mL", "3 M HCl", "3 N NaOH", "3 Å MS", "3 mmol", "3 min", "3 days", "2 or 3 h", "1, 2 and 3 equiv", "2–3 h", "1 - 3 h",
  // counts
  "3 steps", "over 3 steps", "3 examples", "3 compounds", "3 isomers", "a total of 3", "up to 3", "about 3", "ca. 3", "all 3", "3 times", "3x", "3 x 10 mL", "3 \u00d7 10 mL", "washed with water (3 \u00d7)", "3-fold", "3 of 5", "3 different ketones", "3rd", "5 May",
  // what something else is numbered
  "Table 3", "table 3", "Tables 1, 2 and 3", "entry 3", "Entries 1 to 3", "(entry 3)", "ref. 3", "refs 3 and 4", "ref 3", "[3]", "[1, 3, 4]", "Scheme 3", "Fig. 3", "Step 3: hydrolysis", "step 1 and 2", "page 3", "note 3", "method 3", "day 3", "No. 3",
  // locants, formulas, signs
  "C3", "C3 and 4", "C-3", "3-bromo", "3-bromopyridine", "2,3-dimethyl", "3a-c", "3a-dihydro", "3'-OH", "CH3", "Fe(3)", "H3PO4", "4-MeOC6H4", "2-MeTHF", "18-crown-5", "[3 + 2] cycloaddition", "3H-indole", "1H NMR", "sp3", "Pd2(dba)3", "3:1", "3 : 1", "dr 3:1", "3/1", "n = 3", "pH 3", "> 3", "~3", "3.5", "0.3", "3,4", "3-5", "CuSO4\u00b75H2O",
  // a list's own
  "1. Dissolve the amide", "1) NaH 2) MeI", "(1) NaH, (2) MeI", "3) wash",
  // letters after digits that are units
  "rt, 5g", "3h, then water",
  // in Japanese
  "3 時間", "3時間", "3 当量", "3当量", "3 日間", "3日", "3 分", "3 段階", "3段階", "3工程", "3 回洗浄", "3 種の異性体", "3つ", "3 倍", "3 ℃", "3％", "表3", "表 3", "図3", "スキーム 3", "文献3", "実施例3", "工程3", "エントリー3", "約3", "3位", "3級アルコール", "3員環", "3価", "1から3時間", "2〜3 当量", "3-ブロモピリジン", "炭素3", "計 3",
];

/** Lines and what is read in them. */
const READ: [string, string[]][] = [
  ["from 1 to the alcohols 5a and 5b", ["1", "5a", "5b"]],
  ["4", ["4"]],
  ["the aryl of 3", ["3"]],
  ["Synthesis of 3 from 1 in 3 steps (72-90%)", ["3", "1"]],
  ["1 to 2, 3 h", ["1", "2"]],
  ["compound 3 (3 equiv), 2 h", ["3"]],
  ["the amine (3), then 4", ["3", "4"]],
  ["ent-3 and 4", ["3", "4"]],
  ["Compounds 1, 2 and 3a.", ["1", "2", "3a"]],
  ["3 was treated with NaBH4 and 4 formed", ["3", "4"]],
  ["Table 2: 3 gives 4 at 5 °C", ["3", "4"]],
  ["1 + 2 \u2192 3", ["1", "2", "3"]],
  ["3\u00b7HCl", ["3"]],
  ["4a, 4b and 4d", ["4", "4", "4"]],
  ["化合物3を2当量の 4 と混ぜ、3時間", ["3", "4"]],
  ["1から5aへの3段階合成", ["1", "5a"]],
  ["アルコール 3、4 の混合物", ["3", "4"]],
  ["3は表3に示す", ["3"]],
];

describe("numbers in words that could name a compound", () => {
  it.each(NEVER)("none in: %s", (line) => expect(read(line)).toEqual([]));

  it.each(READ)("in: %s", (line, said) => expect(read(line)).toEqual(said));

  it("none that is no compound's number on the page, nor a name", () => {
    expect(read("from 7 and A to B and 12a")).toEqual([]);
  });

  it("a letter no compound has is left as typed: only its digits are the number's; a unit's letter, only among its family", () => {
    expect(numbersRead("4a", [], atomOf)).toEqual([{ from: 0, to: 1, of: 4, number: "4" }]);
    expect(read("4d")).toEqual([]);
  });

  it("in a table: not the column that counts, nor amounts; a bare number only under a head that says compounds", () => {
    const t = "Entry\tProduct\tEquiv\tR\n1\t4a\t1\tH\n2\t4b\t2\tMe\n3\t3\t3\t2 h\n4\t4d\t4\tthe aryl of 5";
    const got = numbersRead(t, [], atomOf, true);
    expect(got.map((m) => t.slice(m.from, m.to + 1).trim())).toEqual(["4a", "4b", "3", "4d", "5"]);
    expect(read("1\t2\n3\t4", true)).toEqual([]);
  });

  it("not raised or lowered, nor tied already, nor said to be words, nor what they read as kept", () => {
    const at = (style: WordsStyle) => read("ester 3", false, stylesOf(7, [{ from: 6, to: 7, ...style }]));
    expect(at({ bold: true })).toEqual(["3"]);
    for (const style of [{ script: "sup" }, { script: "sub" }, { of: 3 }, { maybe: "words" }, { maybe: "lost" }, { maybe: 4 }] as WordsStyle[]) expect(at(style)).toEqual([]);
  });
});
