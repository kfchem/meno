import { describe, expect, it } from "vitest";
import { captionRuns, type WordsMark } from "../../../../lib/chem/captions";
import { tableLaid, type WordsGrid } from "../../../../lib/chem/tableWords";
import { pastePut, textPut } from "./textOnPage";
import { tableAsText, tableOfHtml } from "./tableOnClipboard";

// A table as it goes to a spreadsheet or a document and comes back (docs/EDITOR-2D.md, *A table*).

const ENTRIES = "entry\tAr\tproduct\tyield (%)\n1\tPh\t4a\t92\n2\t4-MeOC6H4\t4b\t88\n3\t4-CF3C6H4\t4c\t71\n4\t2-naphthyl\t4d\t85";
const out = (text: string, marks: WordsMark[] = []) => {
  const [html, tabbed] = tableAsText({ text, marks });
  expect([html.flavor, tabbed.flavor]).toEqual(["html", "text"]);
  return { html: html.text!, text: tabbed.text! };
};
/** What is put on the page of a table copied as text, pasted back. */
const back = (text: string, marks: WordsMark[] = []) => {
  const o = out(text, marks);
  return pastePut(o.text, o.html);
};

describe("a table copied as text", () => {
  it("gives the text it was made of byte for byte, and is an equal table again", () => {
    const put = textPut(ENTRIES)!;
    expect(put).toEqual({ text: ENTRIES, grid: {} });
    expect(out(ENTRIES).text).toBe(ENTRIES);
    expect(back(ENTRIES)).toEqual(put);
    // (from the text alone as well, and from the HTML alone)
    expect(textPut(out(ENTRIES).text)).toEqual(put);
    expect(pastePut(undefined, out(ENTRIES).html)).toEqual(put);
    // (five rows of four columns, three lines, the counts low)
    const laid = tableLaid({ text: ENTRIES, grid: {} }, 10);
    expect([laid.cells.map((r) => r.length), laid.rules.length]).toEqual([[4, 4, 4, 4, 4], 3]);
    for (const [name, low] of [["4-MeOC6H4", "64"], ["4-CF3C6H4", "364"]]) expect(captionRuns(name).filter((r) => r.sub).map((r) => r.text).join("")).toBe(low);
  });

  it("has a formula's counts lowered in the HTML, a charge raised, and letters bold and in italics", () => {
    const o = out("4-CF3C6H4\ta <b> & c\tNH4+", [{ from: 10, to: 11, bold: true, italic: true }, { from: 16, to: 17, script: "sup" }]);
    expect(o.html).toBe(
      "<table><tbody><tr><td>4-CF<sub>3</sub>C<sub>6</sub>H<sub>4</sub></td><td><b><i>a</i></b> &lt;b&gt; <sup>&amp;</sup> c</td><td>NH<sub>4</sub><sup>+</sup></td></tr></tbody></table>",
    );
  });

  it("comes back with its letters as they were marked, across spaces and a line broken in a cell", () => {
    const text = "a b\tc\u2028d\u2028\u2028e\tk 298 / 10-3 s-1\n1 \u00d7 2\t\tNH4+";
    const at = (piece: string, more: Partial<WordsMark>): WordsMark => ({ from: text.indexOf(piece), to: text.indexOf(piece) + piece.length, ...more });
    const marks = [at("a b", { bold: true }), at("c\u2028d", { italic: true }), at("k", { italic: true }), at("298", { script: "sub" }), at("-3", { script: "sup" }), at("-1", { script: "sup" })];
    expect(back(text, marks)).toEqual({ text, grid: {}, marks });
  });

  it("has a cell's quotes and line ends as a spreadsheet reads them, and its spaces kept", () => {
    const text = 'a "b"\u2028c\t"d"\t5" e\t f  g \n\t\u00a0\t<br>\t&amp;';
    expect(out(text).text).toBe('"a ""b""\nc"\t"""d"""\t5" e\t f  g \n\t\u00a0\t<br>\t&amp;');
    expect(textPut(out(text).text)).toEqual({ text, grid: {} });
    expect(back(text)).toEqual({ text, grid: {} });
  });

  it("has rows and columns with nothing in them, one row alone and one column alone", () => {
    for (const text of ["a\t\t\n\t\t\n\t\tb\n\t\t", "a\tb", "a\n\nb"]) expect(back(text)).toEqual({ text, grid: {} });
  });

  it("has its head said in the HTML, its cells as the rest, and read back: a heading of numbers over numbers", () => {
    const text = "10\t20\t30\n1\t2\t3\n4\t5\t6";
    const copied = (grid: WordsGrid) => {
      const [html, tabbed] = tableAsText({ text, marks: [], grid });
      return { html: html.text!, back: pastePut(tabbed.text!, html.text!)! };
    };
    const row = (cells: string[]) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
    const [first, second, third] = [row(["10", "20", "30"]), row(["1", "2", "3"]), row(["4", "5", "6"])];
    expect(copied({})).toEqual({ html: `<table><thead>${first}</thead><tbody>${second}${third}</tbody></table>`, back: { text, grid: {} } });
    expect(copied({ head: 2 })).toEqual({ html: `<table><thead>${first}${second}</thead><tbody>${third}</tbody></table>`, back: { text, grid: { head: 2 } } });
    expect(copied({ head: 0 })).toEqual({ html: `<table><tbody>${first}${second}${third}</tbody></table>`, back: { text, grid: { head: 0 } } });
    // (the text alone has no word for it)
    expect(textPut(text)).toEqual({ text, grid: { head: 0 } });
  });

  it("says nothing of colours, typefaces and what a number is tied to", () => {
    const o = out("4a\tb", [{ from: 0, to: 2, of: 7, color: "#ff0000", font: "Meno Serif" }]);
    expect(o.html).toBe("<table><tbody><tr><td>4a</td><td>b</td></tr></tbody></table>");
  });
});

describe("a table out of HTML", () => {
  it("has a raised or lowered letter marked only where Meno would set it otherwise", () => {
    const got = tableOfHtml("<table><tr><td>H<sub>2</sub>O</td><td>x<sub>2</sub>y<sup>2</sup></td><td><i>tert</i>-Bu <i>p</i></td></tr></table>", 9) as { text: string; marks: WordsMark[] };
    expect(got.text).toBe("H2O\tx2y2\ttert-Bu p");
    expect(got.marks.map((m) => [got.text.slice(m.from, m.to), m.from, m.script ?? "i"])).toEqual([["2", 5, "sub"], ["2", 7, "sup"], ["p", 17, "i"]]);
  });
});
