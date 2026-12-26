import { describe, expect, it } from "vitest";
import { replyStretches, tabsOut } from "./replyStretches";

const prose = (text: string) => ({ text, columns: false, fenced: false });
const lined = (text: string) => ({ text, columns: true, fenced: false });
const held = (text: string) => ({ text, columns: true, fenced: true });

/** Water as an xyz file writes it: the columns set apart by spaces. */
const WATER = "O     0.000000    0.000000    0.117300\nH     0.000000    0.757200   -0.469200\nH     0.000000   -0.757200   -0.469200\n";

describe("a reply in stretches", () => {
  it("is one stretch of prose, as it came, where nothing in it has columns", () => {
    for (const t of [
      "Ethanol is a primary alcohol. It boils at 78 degrees.\n\nIts isomer is an ether.",
      // (two spaces after a sentence, as some write them, in one line after another)
      "It is an alcohol.  It is polar.\nIt is a base.  It is weak!  Is it?  \"It is.\"  Yes.",
      // (list items, their marks followed by several spaces)
      "Two of them:\n*   ethanol\n*   methanol\n1.  first\n2.  second",
      // (one line alone lines up with nothing)
      "The energy is   -76.4 there.\nThat is all.",
      "  a line set in\n  another",
      "| or a bar | in words",
      // (lists by letter, and in brackets; a sentence in bold ended; each stop as Japanese writes it, and what closes behind one)
      "a)  first\nb)  second",
      "(1)  first\n(2)  second",
      "**Step 1.**  Add the acid.\n**Step 2:**  Stir for one hour.",
      ...["\u3002", "\uff0e", "\uff01", "\uff1f", "\uff1a", "\u3002\u300d", "\u3002\u300f", "\u3002\uff09"].map((stop) => `\u3042${stop}  \u3044\n\u3046${stop}  \u3048`),
    ])
      expect(replyStretches(t)).toEqual([prose(t)]);
    expect(replyStretches("")).toEqual([]);
  });

  it("sets apart what stands between two lines of backticks, neither of them kept: its spaces and its empty lines as they came", () => {
    expect(replyStretches(`Here it is:\n\n\`\`\`xyz\n3\n\n${WATER}\`\`\`\nThat is water.`)).toEqual([prose("Here it is:\n\n"), held(`3\n\n${WATER}`), prose("That is water.")]);
    // (one after another, each its own)
    expect(replyStretches("```\na\n```\n```\nb\n```")).toEqual([held("a\n"), held("b\n")]);
    // (not closed yet, as it comes)
    expect(replyStretches("So:\n```\nC   1.0")).toEqual([prose("So:\n"), held("C   1.0")]);
  });

  it("keeps a line that holds more backticks after its three: words in code, which open nothing", () => {
    for (const t of ["```CCO```", "The SMILES is:\n```CCO```\nIt boils at 78 degrees.\nIt is polar.", "```CCO``` is ethanol.\nIts isomer is an ether."]) expect(replyStretches(t)).toEqual([prose(t)]);
    // (inside a file's lines, one of them; and three or more alone hold what is between, as three do)
    expect(replyStretches("```\n```CCO```\n```\nDone.")).toEqual([held("```CCO```\n"), prose("Done.")]);
    expect(replyStretches("````\na\n````\nDone.")).toEqual([held("a\n"), prose("Done.")]);
  });

  it("sets apart lines one under the other whose words stand two spaces or more apart, or a tab, or that are a table's rows", () => {
    expect(replyStretches(`Its places:\n${WATER}That is water.`)).toEqual([prose("Its places:\n"), lined(WATER), prose("That is water.")]);
    expect(replyStretches("C\t1.0\nH\t2.0")).toEqual([lined("C\t1.0\nH\t2.0")]);
    expect(replyStretches("| atom | x   |\n|------|-----|\n| C    | 1.0 |")).toEqual([lined("| atom | x   |\n|------|-----|\n| C    | 1.0 |")]);
  });

  it("sets apart a table with no bar at its lines' ends: its head, the line of hyphens under it, and each line with a bar from there on", () => {
    const table = "Name | mp\n---- | --\nA | 10\nB | 20\n";
    expect(replyStretches(`Two of them:\n${table}That is all.`)).toEqual([prose("Two of them:\n"), lined(table), prose("That is all.")]);
    expect(replyStretches(":-- | :-: | --:\n")).toEqual([prose(":-- | :-: | --:\n")]);
    expect(replyStretches("a | b | c\n:-- | :-: | --:\nx | y | z")).toEqual([lined("a | b | c\n:-- | :-: | --:\nx | y | z")]);
    // (a bar in words, one under the other; a rule under a line; a head of another number of columns than the hyphens': no table)
    for (const text of ["P(A | B) is 0.2.\nP(B | A) is 0.4.", "Either a | b.\n---\nOr c | d.", "a | b | c\n--- | ---\nd | e"]) expect(replyStretches(text), text).toEqual([prose(text)]);
  });

  it("sets apart lines one under the other whose words a full-width blank sets apart - not one after a sentence's end, nor after a list's number", () => {
    const table = "\u540d\u79f0\u3000\u878d\u70b9\n\u6c34\u3000\u3000\u30000\n";
    expect(replyStretches(`${table}\u4ee5\u4e0a\u3002`)).toEqual([lined(table), prose("\u4ee5\u4e0a\u3002")]);
    for (const text of ["\u672c\u5f53\uff1f\u3000\u306f\u3044\u3002\n\u305d\u3046\uff01\u3000\u305d\u3046\u3002", "\u3000\u6c34\n\u3000\u9152", "\uff11\uff0e\u3000\u6c34\n\uff12\uff0e\u3000\u9152", "\uff08\uff11\uff09\u3000\u6c34\n\uff08\uff12\uff09\u3000\u9152", "\u30fb\u3000\u6c34\n\u30fb\u3000\u9152"])
      expect(replyStretches(text), text).toEqual([prose(text)]);
  });

  it("goes on from what came before and is not shown: a file's lines, a table's rows, or prose, as they would be in the whole", () => {
    const after = (before: string, text: string) => replyStretches(`\u2026\n${text}`, true, before);
    expect(after("Its file:\n```\nC 1\n", "H 2\n```\nThat is all.")).toEqual([prose("\u2026\n"), held("H 2\n"), prose("That is all.")]);
    expect(after("```\nC 1\n```\nThat ", "is all.\n```\nC 2")).toEqual([prose("\u2026\nis all.\n"), held("C 2")]);
    expect(after("Name | mp\n---- | --\nA | 10\n", "B | 20\n\nThat is all.")).toEqual([prose("\u2026\n"), lined("B | 20\n"), prose("\nThat is all.")]);
  });

  it("loses nothing but the lines of backticks, and reads each system's line ends", () => {
    const t = `One.\n\n${WATER}\n- two   three\nfour  five\nsix`;
    expect(replyStretches(t).map((s) => s.text).join("")).toBe(t);
    expect(replyStretches(WATER.replace(/\n/g, "\r\n"))).toEqual([lined(WATER)]);
  });

  describe("as it comes", () => {
    /** Every form each line of `text` is given in turn, as it comes `by` characters at a time and once it is whole: "prose", "columns", or none while it is not shown. */
    const forms = (text: string, by: number) => {
      const given = text.split("\n").map((): string[] => []);
      const take = (soFar: string, coming: boolean) => {
        // (the lines of backticks are not shown: each shown line found after the one before it)
        const lines = soFar.split("\n");
        let at = 0;
        for (const s of replyStretches(soFar, coming))
          for (const line of s.text.replace(/\n$/, "").split("\n")) {
            while (lines[at] !== line) at++;
            const form = s.columns ? "columns" : "prose";
            if (given[at][given[at].length - 1] !== form) given[at].push(form);
            at++;
          }
      };
      for (let n = by; n < text.length; n += by) take(text.slice(0, n), true);
      take(text, true);
      take(text, false);
      return given;
    };

    const BARS = "| Name | mp |\n|------|----|\n| A    | 10 |\n| B    | 20 |";

    it("turns a table's first line alone, once, as its second begins: every other row is a row from its first letter", () => {
      for (const by of [1, 4]) expect(forms(`${BARS}\n\nThat is all.`, by), `${by}`).toEqual([["prose", "columns"], ["columns"], ["columns"], ["columns"], ["prose"], ["prose"]]);
    });

    it("turns no line more than once: a table with bars and without, a file's lines, prose, a poem", () => {
      const texts = {
        "a table with bars": BARS,
        "with words right under it": `Two of them:\n${BARS}\nThat is all.`,
        "without its outer bars": "Name | mp\n---- | --\nA | 10\nB | 20\n\nThat is all.",
        "without its outer bars, set out by spaces": "Name  | mp\n----  | --\nA     | 10\nB     | 20\nThat is all.",
        "a line of hyphens and a bar that goes on in words": "Either a | b.\n- | - is a mark.\nThat is all.",
        "a file's lines": `Its places:\n${WATER}That is water.`,
        "prose": "Ethanol is an alcohol. It boils at 78 degrees.\nIt is polar.  It is a base.\n\n1.  first\n2.  second",
        "a poem": "Rain on glass,\n   light on brass,\n      the slow hours pass.\nO rain,  O rain,\nfall soft,  fall plain.",
      };
      for (const [what, text] of Object.entries(texts)) for (const by of [1, 4]) for (const [k, f] of forms(text, by).entries()) expect(f.length, `${what}, line ${k + 1}, by ${by}: ${f.join(" ")}`).toBeLessThanOrEqual(2);
      // (plain prose never turns at all; of a table of single spaces its head and the line of hyphens alone, once that line is whole)
      for (const by of [1, 4]) expect(new Set(forms(texts.prose, by).flat())).toEqual(new Set(["prose"]));
      for (const by of [1, 4]) expect(forms(texts["without its outer bars"], by).slice(0, 4), `${by}`).toEqual([["prose", "columns"], ["prose", "columns"], ["columns"], ["columns"]]);
    });

    it("keeps the last line in the form of the line above it till it has come, and judges it by itself then", () => {
      expect(replyStretches(`${BARS}\nTh`, true)).toEqual([lined(`${BARS}\nTh`)]);
      expect(replyStretches(`${BARS}\nThat is all.`)).toEqual([lined(`${BARS}\n`), prose("That is all.")]);
      // (a file's lines between backticks, and a table above them, say nothing of the line after them)
      expect(replyStretches(`${BARS}\n\`\`\`\na\n\`\`\`\nTh`, true)).toEqual([lined(`${BARS}\n`), held("a\n"), prose("Th")]);
      // (one or two backticks alone may begin a line of three: not shown till it is known)
      for (const t of ["So:\n`", "So:\n``", "So:\n```"]) expect(replyStretches(t, true)).toEqual([prose("So:\n")]);
      expect(replyStretches("So:\n`C", true)).toEqual([prose("So:\n`C")]);
      expect(replyStretches("So:\n``")).toEqual([prose("So:\n``")]);
    });
  });

  it("writes a tab out to the next eighth place", () => {
    expect(tabsOut("C\t1.0\t2")).toBe("C       1.0     2");
    expect(tabsOut("12345678\tx")).toBe("12345678        x");
    expect(tabsOut("  a  b")).toBe("  a  b");
  });
});
