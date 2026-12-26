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
  "C3", "C3 and 4", "C-3", "3-bromo", "3-bromopyridine", "2,3-dimethyl", "3a-dihydro", "3'-OH", "CH3", "Fe(3)", "H3PO4", "4-MeOC6H4", "2-MeTHF", "18-crown-5", "[3 + 2] cycloaddition", "3H-indole", "1H NMR", "sp3", "Pd2(dba)3", "3:1", "3 : 1", "dr 3:1", "3/1", "n = 3", "pH 3", "> 3", "~3", "3.5", "0.3", "3,4", "3-5", "CuSO4\u00b75H2O",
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

/** Lines in which what looks like a range, or numbers read together, is none of compounds. */
const NO_RANGE = [
  // measured, or counted
  "3-5 h", "3\u20135 h", "1-4 equiv", "1-4 mol%", "1-4 %", "1-4 \u00b0C", "1-4 mL", "1-4 steps", "over 1-4 days", "1-4 M HCl", "compounds 1-4 times", "amines 1-4 equiv", "1-2 and 3-4 h", "2 or 3-4 h", "3a-c equiv", "3a-c mol%",
  // of something else
  "Table 3-5", "Tables 3a-c", "entries 3-5", "Entry 3a-c", "entries 3a-c and 4", "Figure 3a-c", "Figures 3a, b and 4", "Scheme 3a,b", "steps 1-4", "pages 1-4", "refs 1-4", "notes 3a,b", "Method 3a-c",
  // locants, formulas, what is only typed
  "C3-C5", "C3-5", "C1-4 alkyl", "3,4-dihydro", "3-5", "1-4", "1-4 linkage", "\u03b2-(1-4)-linked", "a 1-5 relationship", "3,5", "3a,4-dihydro", "3a,b-dihydro", "3a-c-dihydro", "3-c", "3-a", "3a-H", "3a-d8", "3a-cis", "n = 1-4", "R1-4", "compounds 1-4-diene", "compounds 4-1", "compounds 1-4:1", "3c-a", "3a-a", "1a-4a", "3a-5b", "3a/c", "3a+c", "[3a-c]",
  // an end that is no compound's
  "compounds 1-7", "compounds 0-4", "7a-c",
  // in Japanese
  "表3a-c", "\u56f33a,b", "3a-c時間", "1〜4 当量", "1～4時間", "3-5員環", "化合物1-4種", "1～4", "1〜4", "エントリー3a〜c",
];

/** Lines and the numbers read together in them. */
const RANGES: [string, string[]][] = [
  ["3a-c", ["3a", "c"]],
  ["3a\u2013c", ["3a", "c"]],
  ["3a - c", ["3a", "c"]],
  ["3a-3c", ["3a", "3c"]],
  ["3a,b", ["3a", "b"]],
  ["3a, b and c", ["3a", "b", "c"]],
  ["3a, b, c", ["3a", "b", "c"]],
  ["3a and b", ["3a", "b"]],
  ["3a to c", ["3a", "c"]],
  ["3a, 3b and 5", ["3a", "3b", "5"]],
  ["3a-c and 5a,b", ["3a", "c", "5a", "b"]],
  ["(3a-c)", ["3a", "c"]],
  ["Synthesis of the amides 3a-c in 3 steps", ["3a", "c"]],
  ["3a-c (3 equiv), 2 h", ["3a", "c"]],
  ["3a-c were stirred for 3-5 h", ["3a", "c"]],
  ["3a, a ketone", ["3a"]],
  ["3b and a ketone", ["3b"]],
  ["3a, b-lactam", ["3a"]],
  ["Table 3: 3a-c", ["3a", "c"]],
  ["compounds 1-4", ["1", "4"]],
  ["compounds 1 - 4", ["1", "4"]],
  ["Compounds 1\u20133 and 5", ["1", "3", "5"]],
  ["the alcohols 1-3 and 4-5", ["1", "3", "4", "5"]],
  ["Synthesis of 1-4 in 3 steps", ["1", "4"]],
  ["化合物3a〜cを", ["3a", "c"]],
  ["化合物1～4の合成", ["1", "4"]],
  ["3a\u2013cは", ["3a", "c"]],
];

/** Columns, their head first, and what is read in them. */
const COLUMNS: [string, string[]][] = [
  // rows numbered, by their head
  ["entry 1 2 3 4", []],
  ["Entry 1 2 3 4", []],
  ["ENTRY 3a 3b 3c", []],
  ["Entries 1-3 4", []],
  ["Entry_no. 1 2 3", []],
  ["Run 1 2 3", []],
  ["no. 1 2 3", []],
  ["No 1 2 3", []],
  ["# 2 3 5", []],
  ["Example 1 2 4", []],
  ["Ex. 3 4 5", []],
  ["exp. 1 2 3", []],
  ["Exp 5 4 3", []],
  ["experiment 1 2 3", []],
  ["Trial 1 2 3", []],
  ["case 1 2", []],
  ["Step 1 2 3", []],
  ["Entry: 1 2 3", []],
  ["entry 1 2_(no_base) 3 control", []],
  ["エントリー 1 2 3", []],
  ["番号 1 2 3", []],
  ["実験番号 1 2 3", []],
  // compounds, by theirs
  ["compound 1 2 3 4", ["1", "2", "3", "4"]],
  ["Cmpd 1 2 3", ["1", "2", "3"]],
  ["Compound_no. 1 2 3", ["1", "2", "3"]],
  ["Product 1 2 3", ["1", "2", "3"]],
  ["product 4a 4b 4c 4d", ["4", "4", "4", "4"]],
  ["product 3a 3b 3c", ["3a", "3b", "3c"]],
  ["Substrate 1 2 3", ["1", "2", "3"]],
  ["Ligand 1 2 3", ["1", "2", "3"]],
  ["catalyst 1 2 3", ["1", "2", "3"]],
  ["化合物 1 2 3", ["1", "2", "3"]],
  // amounts, though a compound's word is in the head
  ["Catalyst_(mol%) 1 2 3", []],
  ["Ligand_(equiv) 1 2 3", []],
];
/** Columns of words alone: a table reads no bare number of these heads, counting up or not. */
const WORD_COLUMNS: [string, string[]][] = [
  ["1 2 3 4", []],
  ["1. 2. 3.", []],
  ["(1) (2) (3)", []],
  ["Vial 1 2 3", []],
  // (not from 1, not one by one, or no column at all: compounds, as ever)
  ["2 3 4", ["2", "3", "4"]],
  ["1 3 5", ["1", "3", "5"]],
  ["1 2 5a", ["1", "2", "5a"]],
  ["4", ["4"]],
  ["entry_3", []],
  // (a heading over a sentence heads no column)
  ["Experiment Compound_3_was_treated_with_NaBH4_and_4_formed", ["3", "4"]],
];
const linesOf = (column: string) => column.split(" ").map((l) => l.replace(/_/g, " "));

describe("columns that number rows, and columns of compounds", () => {
  it.each([...COLUMNS, ...WORD_COLUMNS])("words of several lines: %s", (column, said) => expect(read(linesOf(column).join("\n"))).toEqual(said));

  it.each(COLUMNS)("a table's column, another beside it: %s", (column, said) => {
    const [head, ...cells] = linesOf(column);
    expect(read([`Ar\t${head}\tYield`, ...cells.map((c) => `Ph\t${c}\t90`)].join("\n"), true)).toEqual(said);
  });

  it("a head's note, raised, is no part of its word: entry with an a above it", () => {
    const raised = (at: number, text: string) => stylesOf(text.length, [{ from: at, to: at + 1, script: "sup" as const }]);
    for (const [text, at] of [["entrya\n1\n2\n4", 5], ["Ar\n12\n2\n3", 4]] as const) expect(read(text, false, raised(at, text)), text).toEqual([]);
    const table = "Entrya\tProduct\n3a\t4a\n3b\t4b";
    expect(read(table, true, raised(5, table))).toEqual(["4", "4"]);
  });
});

describe("numbers in words that could name a compound", () => {
  it.each(NEVER)("none in: %s", (line) => expect(read(line)).toEqual([]));

  it.each(READ)("in: %s", (line, said) => expect(read(line)).toEqual(said));

  it.each(NO_RANGE)("no range in: %s", (line) => expect(read(line)).toEqual([]));

  it.each(RANGES)("read together in: %s", (line, said) => expect(read(line)).toEqual(said));

  it("a range's two ends name their compounds, whatever of those between is drawn; its letters as typed where only its digits are a compound's", () => {
    const [ends, four] = [["4a", "4d"], ["4"]].map((has) => (n: string) => (has.includes(n) ? has.indexOf(n) + 1 : null));
    expect(numbersRead("4a-d", [], ends)).toEqual([
      { from: 0, to: 2, of: 1, number: "4a" },
      { from: 3, to: 4, of: 2, number: "4d", suffix: true },
    ]);
    expect(numbersRead("4a-d", [], four)).toEqual([{ from: 0, to: 1, of: 1, number: "4" }]);
    expect(numbersRead("4a-4d", [], four)).toEqual([0, 3].map((from) => ({ from, to: from + 1, of: 1, number: "4" })));
    // (an end that is no compound's, and no 4 on the page)
    for (const line of ["4a-c", "4b-d", "4a,b", "4a, c", "4c-f"]) expect(numbersRead(line, [], ends).filter((m) => m.suffix), line).toEqual([]);
    expect(numbersRead("4a-c", [], ends)).toEqual([]);
  });

  it("a table's ranges: not in the column that counts, bare ones only under a head that says compounds", () => {
    const t = "Entry\tProducts\tYield\n1-3\t1-3\t3-5\n3a-c\t3a-c\t1-4";
    expect(numbersRead(t, [], atomOf, true).map((m) => m.from)).toEqual([25, 27, 38, 41]);
    expect(t.slice(25, 28) + t.slice(38, 42)).toBe("1-33a-c");
  });

  it("not where one of its ends is tied or said to be words", () => {
    expect(read("3a-c", false, stylesOf(4, [{ from: 3, to: 4, maybe: "words" }]))).toEqual([]);
  });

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
