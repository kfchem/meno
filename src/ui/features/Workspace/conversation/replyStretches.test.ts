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

  it("sets apart lines one under the other whose words stand two spaces or more apart, or a tab, or that are a table's rows", () => {
    expect(replyStretches(`Its places:\n${WATER}That is water.`)).toEqual([prose("Its places:\n"), lined(WATER), prose("That is water.")]);
    expect(replyStretches("C\t1.0\nH\t2.0")).toEqual([lined("C\t1.0\nH\t2.0")]);
    expect(replyStretches("| atom | x   |\n|------|-----|\n| C    | 1.0 |")).toEqual([lined("| atom | x   |\n|------|-----|\n| C    | 1.0 |")]);
  });

  it("loses nothing but the lines of backticks, and reads each system's line ends", () => {
    const t = `One.\n\n${WATER}\n- two   three\nfour  five\nsix`;
    expect(replyStretches(t).map((s) => s.text).join("")).toBe(t);
    expect(replyStretches(WATER.replace(/\n/g, "\r\n"))).toEqual([lined(WATER)]);
  });

  it("writes a tab out to the next eighth place", () => {
    expect(tabsOut("C\t1.0\t2")).toBe("C       1.0     2");
    expect(tabsOut("12345678\tx")).toBe("12345678        x");
    expect(tabsOut("  a  b")).toBe("  a  b");
  });
});
