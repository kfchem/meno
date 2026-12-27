import { describe, expect, it } from "vitest";
import { stylesOf } from "./chem/captions";
import { htmlTable, MOST_HTML, type HtmlCell } from "./htmlTable";

// The table in a piece of HTML from another program, read as data (docs/EDITOR-2D.md, *A table*). Every piece here is written by hand.

/** The rows of cells `html` is read as, those with no letter "". */
function rowsOf(html: string, most = 2000): string[][] | null {
  const t = htmlTable(html, most);
  if (!t) return null;
  const rows = Array.from({ length: t.rows }, () => new Array<string>(t.columns).fill(""));
  for (const c of t.cells) rows[c.row][c.column] = c.text;
  return rows;
}
/** The letters of a cell that are bold, in italics, raised and lowered, each kind's by themselves. */
function lookOf(html: string): { text: string; bold: string; italic: string; sup: string; sub: string } {
  const c: HtmlCell = htmlTable(`<table><tr>${html}</tr></table>`, 2000)!.cells[0];
  const of = (is: (s: NonNullable<HtmlCell["styles"][number]>) => boolean) => [...c.text].filter((_, i) => c.styles[i] && is(c.styles[i]!)).join("");
  return { text: c.text, bold: of((s) => !!s.bold), italic: of((s) => !!s.italic), sup: of((s) => s.script === "sup"), sub: of((s) => s.script === "sub") };
}

describe("a table in HTML", () => {
  it("is its cells, row by row, whatever parts of it are said and ended", () => {
    const want = [["a", "b"], ["c", "d"]];
    expect(rowsOf("<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>")).toEqual(want);
    expect(rowsOf("<TABLE border=1><THEAD><TR><TH>a<TH>b<TBODY><TR><TD>c<TD>d</TABLE>")).toEqual(want);
    expect(rowsOf("<html><head><title>x</title></head><body>\n <table>\n  <colgroup><col width=50></colgroup>\n  <tbody>\n<tr>\n<td>a</td>\n<td>b</td></tr>\n<tr><td>c</td><td>d</td></tr></tbody></table>\n&nbsp;</body></html>")).toEqual(want);
    expect(rowsOf("<table><td>a<td>b<tr><td>c<td>d")).toEqual(want);
  });

  it("has a line end in the source as a space, one for many, and none at a cell's ends; a place held open is empty", () => {
    expect(rowsOf("<table><tr><td>\n  acetic\n   acid </td><td>&nbsp;</td><td><p>&nbsp;</p></td><td>0&nbsp;C</td></tr></table>")).toEqual([["acetic acid", "", "", "0\u00a0C"]]);
    expect(rowsOf('<table><tr><td style="white-space:pre-wrap"> a  b </td><td>c</td></tr></table>')).toEqual([[" a  b ", "c"]]);
  });

  it("breaks a line in a cell at a break and between two paragraphs, not round one", () => {
    expect(rowsOf("<table><tr><td>a<br>b</td><td><p>c</p><p>d</p></td><td><p>e</p></td><td>f<br></td><td><div>g<br></div>h</td><td><p>i</p><p><br></p><p>j</p></td></tr></table>")).toEqual([["a\u2028b", "c\u2028d", "e", "f", "g\u2028h", "i\u2028\u2028j"]]);
  });

  it("has a merged cell in the first of its places, the others empty and the cells after them where they stand", () => {
    expect(rowsOf('<table><tr><td colspan="2">a</td><td>b</td></tr><tr><td rowspan=2>c</td><td>d</td><td>e</td></tr><tr><td>f</td><td>g</td></tr></table>')).toEqual([["a", "", "b"], ["c", "d", "e"], ["", "f", "g"]]);
    // (a head over all columns said to be over a hundred makes no hundred; a row that cells from above alone reach into is one; a row with nothing is none)
    expect(rowsOf('<table><tr><td colspan="100">a</td></tr><tr></tr><tr><td>b</td><td>c</td></tr></table>')).toEqual([["a", ""], ["b", "c"]]);
    expect(rowsOf('<table><tr><td rowspan=2>a</td><td rowspan="0">b</td></tr><tr></tr><tr><td>c</td><td>d</td></tr></table>')).toEqual([["a", "b", ""], ["", "", ""], ["c", "", "d"]]);
  });

  it("has its letters' names read, and one not known left as it stands", () => {
    expect(rowsOf("<table><tr><td>25 &deg;C &#177; 1 &#xB5;L &lt;5&gt; &amp;lt; &alpha;-D &rarr; &nosuch; R&D &#0;&#xD800;</td><td>&copy;&ndash;&minus;&ge;&Omega;&yuml;&omega;&quot;&apos;</td></tr></table>")).toEqual([
      ["25 \u00b0C \u00b1 1 \u00b5L <5> &lt; \u03b1-D \u2192 &nosuch; R&D \ufffd\ufffd", "\u00a9\u2013\u2212\u2265\u03a9\u00ff\u03c9\"'"],
    ]);
  });

  it("is none where there is none, or two, or words beside it, or none closed before the end of a tag", () => {
    for (const html of ["", "CCO", "<p>a\tb</p>", "<tr><td>a</td><td>b</td></tr>", "<table></table>", "<!-- <table><tr><td>a</td></tr></table> -->"]) expect(rowsOf(html), html).toBeNull();
    expect(rowsOf("<table><tr><td>a</td></tr></table><table><tr><td>b</td></tr></table>")).toBeNull();
    expect(rowsOf("<p>Table 1</p><table><tr><td>a</td><td>b</td></tr></table>")).toBeNull();
    expect(rowsOf("<table><caption>Table 1</caption><tr><td>a</td><td>b</td></tr></table>")).toBeNull();
    expect(rowsOf("<table><tr><td>a</td><td>b</td></tr></table>after")).toBeNull();
    // (cut off in a cell: what there is)
    expect(rowsOf("<table><tr><td>a</td><td>b<i")).toEqual([["a", "b"]]);
  });

  it("has a table in a cell as that cell's words", () => {
    expect(rowsOf("<table><tr><td>a<table><tr><td>b</td><td>c</td></tr><tr><td>d</td></tr></table>e</td><td>f</td></tr></table>")).toEqual([["a\u2028b c\u2028d\u2028e", "f"]]);
  });

  it("is only the piece that was copied, where the HTML says which that is", () => {
    const rows = "<tr><td>a</td><td>b</td></tr>";
    expect(rowsOf(`<body><p>before</p><table><tr><td>x</td></tr><!--StartFragment-->${rows}<!--EndFragment--><tr><td>y</td></tr></table><p>after</p></body>`)).toEqual([["a", "b"]]);
    expect(rowsOf(`<body><table><tr><td>x</td></tr></table><!--StartFragment--><table>${rows}</table><!--EndFragment--> after</body>`)).toEqual([["a", "b"]]);
  });
});

describe("the letters of a cell in HTML", () => {
  it("are bold, in italics, raised and lowered where an element, a style or a stylesheet's rule says so", () => {
    expect(lookOf("<td><b>a</b><strong>b</strong><i>c</i><em>d</em><sup>e</sup><sub>f</sub>g</td>")).toEqual({ text: "abcdefg", bold: "ab", italic: "cd", sup: "e", sub: "f" });
    expect(lookOf('<td><span style="font-weight:700">a</span><span style="FONT-STYLE: Italic">b</span><span style="vertical-align:super">c</span><span style=\'vertical-align:sub;color:red\'>d</span><b style="font-weight:normal">e</b></td>')).toEqual({ text: "abcde", bold: "a", italic: "b", sup: "c", sub: "d" });
    const sheet = "<style><!-- td {font-weight:400; vertical-align:bottom} /* a { } */ .x1 {font-weight:700;} .f2, td.f3 {font-style:italic} @page {margin:1in} #n {font-weight:700} --></style>";
    expect(lookOf(`${sheet}<td class=x1>a</td>`)).toMatchObject({ bold: "a", italic: "" });
    expect(lookOf(`${sheet}<td class="f3 x1">a<font class="f3">b</font><span class=f2 id=n style="font-weight:400">c</span></td>`)).toMatchObject({ bold: "ab", italic: "abc" });
    expect(lookOf(`${sheet}<td>a</td>`)).toMatchObject({ bold: "", italic: "", sup: "", sub: "" });
  });

  it("are bold in a head's cell, unless it says not; a cell's own level is none of its letters', nor what stands round the table", () => {
    expect(lookOf("<th>a</th>").bold).toBe("a");
    expect(lookOf('<th style="font-weight:normal">a</th>').bold).toBe("");
    expect(lookOf('<td style="vertical-align:super">a</td>').sup).toBe("");
    const t = htmlTable('<sup><b><table><tr><td>a</td><td>b</td></tr></table></b></sup>', 9)!;
    expect(t.cells.map((c) => c.styles)).toEqual([[undefined], [undefined]]);
  });

  it("have none of a cell's look after it, though its elements were not ended", () => {
    const t = htmlTable("<table><tr><td><b>a</td><td>b</td></tr><tr><td>c</p></b></td><td>d</td></tr></table>", 9)!;
    expect(t.cells.map((c) => [c.text, !!c.styles[0]?.bold])).toEqual([["a", true], ["b", false], ["c", false], ["d", false]]);
    // (an end of what was begun round the cell does not end the cell)
    expect(rowsOf("<table><tr><form><td>a</form> x</td><td>b</td></tr></table>")).toEqual([["a x", "b"]]);
  });

  it("count a letter outside the first plane as two places, as a text does", () => {
    const c = htmlTable("<table><tr><td>&#x1D6FC;<b>x</b></td><td>y</td></tr></table>", 9)!.cells[0];
    expect([c.text.length, c.styles.length, c.styles[2]]).toEqual([3, 3, { bold: true }]);
    expect(stylesOf(c.text.length, undefined)).toHaveLength(3);
  });
});

describe("HTML from outside", () => {
  it("gives nothing of its scripts, styles, forms and pictures, and of a link its words alone", () => {
    const html =
      '<table onclick="x()"><tr><td><script>document.title="<td>s</td>"</script><style>.a{color:red}</style><a href="https://example.org/x" onmouseover="y()">words</a><img src="https://example.org/p.png" alt="picture" onerror="z()"></td>' +
      "<td><svg><text>drawn</text></svg><textarea><td>t</td></textarea><select><option>one</option></select><iframe src='https://example.org'>frame</iframe>&lt;script&gt;x&lt;/script&gt;</td></tr></table>";
    expect(rowsOf(html)).toEqual([["words", "<script>x</script>"]]);
    expect(JSON.stringify(htmlTable(html, 9))).not.toMatch(/example|onclick|picture|color/);
  });

  it("has what is not seen in it left out: a row, a cell and words that are hidden", () => {
    expect(rowsOf('<table><tr><td>a<span style="display:none">x</span><span style="mso-hide:all">y</span></td><td style="display: none !important">z</td><td>b</td></tr><tr style="display:none"><td></td><td></td><td></td></tr></table>')).toEqual([["a", "b"]]);
  });

  it("says how many of its first rows it says are its head: none where it says so of none, of all, or of one further down", () => {
    const head = (rows: string) => htmlTable(`<table>${rows}</table>`, 2000)!.head;
    const [a, b, c] = ["a", "b", "c"].map((w) => `<tr><td>${w}</td><td>1</td></tr>`);
    expect([head(`<thead>${a}</thead><tbody>${b}${c}</tbody>`), head(`<thead>${a}${b}<tbody>${c}`), head(`<tbody>${a}${b}</tbody>`)]).toEqual([1, 2, undefined]);
    expect([head(`<thead>${a}${b}</thead>`), head(`<tbody>${a}</tbody><thead>${b}</thead><tbody>${c}</tbody>`)]).toEqual([undefined, undefined]);
    // (a table in a cell has a head of its own, not this one's; and a piece begun in the middle of one)
    expect(head(`<tr><td><table><thead>${a}</thead><tbody>${b}</tbody></table></td></tr>${c}`)).toBeUndefined();
    expect(htmlTable(`<table><thead>${a}<!--StartFragment-->${b}</thead><tbody>${c}</tbody></table><!--EndFragment-->`, 2000)).toMatchObject({ rows: 2, head: 1 });
    // (the piece copied begins inside a cell of the head)
    expect(htmlTable(`<table><thead><tr><td><!--StartFragment-->x</td><td>y</td></tr></thead><tbody>${c}</tbody></table><!--EndFragment-->`, 2000)).toMatchObject({ rows: 2, head: 1 });
  });

  it("is counted, and not given, with more places than were asked for; and longer than is read, or nested too deep, holds none", () => {
    const many = `<table>${"<tr><td>a</td><td>b</td></tr>".repeat(5)}</table>`;
    expect(htmlTable(many, 10)).toMatchObject({ rows: 5, columns: 2, cells: { length: 10 } });
    expect(htmlTable(many, 9)).toEqual({ rows: 5, columns: 2, cells: [] });
    const small = "<table><tr><td>a</td><td>b</td></tr></table>";
    expect(htmlTable(small.padEnd(MOST_HTML), 9)).not.toBeNull();
    expect(htmlTable(small.padEnd(MOST_HTML + 1), 9)).toBeNull();
    const deep = (n: number) => rowsOf(`<table><tr><td>${"<i>".repeat(n)}a</td><td>b</td></tr></table>`);
    expect(deep(500)).toEqual([["a", "b"]]);
    expect(deep(600)).toBeNull();
  });

  // (each of these would take minutes if it were gone through again from every one of its beginnings; the limit is far above what one takes, for a busy machine)
  it.each([
    ["comments that do not end", "<!--"],
    ["tags that do not end", "<a "],
    ["quotes that do not end", '<a b="'],
    ["comments in a stylesheet", "<style>/*"],
    ["rules that do not end", "<style>{"],
    ["cells merged over the most there may be", '<td colspan=1000 rowspan=65534>'],
    ["ends of what was not begun", "</p>"],
    ["letters' marks", "&"],
    ["letters less than", "<"],
    ["rows", "<tr>"],
  ])("made to be slow is read through once: %s", (_what, piece) => {
    const html = `<table><tr><td>${piece.repeat(Math.floor(3_900_000 / piece.length))}`;
    const from = performance.now();
    htmlTable(html, 2000);
    expect(performance.now() - from).toBeLessThan(10_000);
  });
});
