/**
 * A table between the page and other programs (docs/EDITOR-2D.md, *A table*): read out of the HTML a spreadsheet or a document copies, and
 * written as tabbed text and HTML, cells in the one and a table in the other.
 */
import { captionRuns, marksOf, stylesOf, type Words, type WordsMark, type WordsStyle } from "../../../../lib/chem/captions";
import { CELL_BREAK, cellsOf, headOf, joined, type WordsGrid } from "../../../../lib/chem/tableWords";
import { htmlTable } from "../../../../lib/htmlTable";
import type { ClipItem } from "../../../../lib/clipboard";

type Style = WordsStyle | undefined;
/** What is seen of a letter that goes out, or comes in. */
type Seen = Pick<WordsStyle, "bold" | "italic" | "script">;

/** How the letters of a cell are seen, set as `styles` say: a formula's counts low and its prefixes in italics, which no style says. */
function seenIn(text: string, styles?: readonly Style[]): Seen[] {
  const seen: Seen[] = [];
  let at = 0;
  for (const line of text.split(CELL_BREAK)) {
    if (at) seen.push(styles?.[at - 1] ?? {});
    for (const r of captionRuns(line, styles?.slice(at, at + line.length))) {
      const look: Seen = { ...(r.bold ? { bold: true } : {}), ...(r.italic ? { italic: true } : {}), ...(r.sup ? { script: "sup" } : r.sub ? { script: "sub" } : {}) };
      for (let k = 0; k < r.text.length; k++) seen.push(look);
    }
    at += line.length + 1;
  }
  return seen;
}

/** A cell's styles without what its words are set with by themselves: a count lowered in the HTML is lowered here as any is, and one put after it too. */
function onlySaid(text: string, styles: readonly Style[]): Style[] {
  if (!styles.some((s) => s?.script || s?.italic)) return [...styles];
  const seen = seenIn(text);
  return styles.map((s, i) => {
    if (!s) return s;
    const script = s.script === seen[i].script ? undefined : s.script;
    const italic = s.italic && !seen[i].italic;
    return s.bold || italic || script ? { ...(s.bold ? { bold: true as const } : {}), ...(italic ? { italic: true as const } : {}), ...(script ? { script } : {}) } : undefined;
  });
}

/** The table in `html`, as words with a grid are, with how many of its first rows it says are its head, where it says; how many rows and columns it has where they are more than `most` places; none, where it holds no table, or one cell alone, which is words. */
export function tableOfHtml(html: string, most: number): { text: string; marks: WordsMark[]; head?: number } | { rows: number; columns: number } | null {
  const read = htmlTable(html, most);
  if (!read || read.rows * read.columns < 2) return null;
  if (read.rows * read.columns > most) return { rows: read.rows, columns: read.columns };
  const rows = Array.from({ length: read.rows }, () => Array.from({ length: read.columns }, (): { text: string; styles: readonly Style[] } => ({ text: "", styles: [] })));
  for (const c of read.cells) rows[c.row][c.column] = { text: c.text, styles: onlySaid(c.text, c.styles) };
  const { text, styles } = joined(rows);
  return { text, marks: marksOf(styles), ...(read.head ? { head: read.head } : {}) };
}

/** A cell as tabbed text has it: in quotes where a line ends in it, or where it begins with one, as a spreadsheet reads them (lib/table `records`). */
function quoted(cell: string): string {
  const said = cell.split(CELL_BREAK).join("\n");
  return /\n|^"/.test(said) ? `"${said.replace(/"/g, '""')}"` : said;
}

const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\u00a0/g, "&nbsp;").replace(/\u2028/g, "<br>");

/** A cell of an HTML table: its letters as they are seen - its spaces kept, where HTML would leave some of them out. */
function htmlCell(text: string, styles: readonly Style[]): string {
  const seen = seenIn(text, styles);
  let said = "";
  for (let from = 0; from < text.length; ) {
    const { bold, italic, script } = seen[from];
    let to = from + 1;
    while (to < text.length && !!seen[to].bold === !!bold && !!seen[to].italic === !!italic && seen[to].script === script) to++;
    const [open, close] = [[bold && "b", italic && "i", script].filter(Boolean), [script, italic && "i", bold && "b"].filter(Boolean)];
    said += `${open.map((t) => `<${t}>`).join("")}${escaped(text.slice(from, to))}${close.map((t) => `</${t}>`).join("")}`;
    from = to;
  }
  return `<td${/^\s|\s$| {2}|\u2028 | \u2028/.test(text) ? ' style="white-space:pre-wrap"' : ""}>${said}</td>`;
}

/** What *Copy as text* puts on the clipboard of a table: an HTML table, its letters raised, lowered, bold and in italics as they are seen, its head said to be one, its cells no other than the rest; and tabbed text, which has no word for a head. */
export function tableAsText(c: Pick<Words, "text" | "marks"> & { grid?: WordsGrid }): ClipItem[] {
  const styles = stylesOf(c.text.length, c.marks);
  const cells = cellsOf(c.text);
  const rows = cells.map((r) => `<tr>${r.map(({ from, to }) => htmlCell(c.text.slice(from, to), styles.slice(from, to))).join("")}</tr>`);
  const head = headOf(c.grid, rows.length);
  const html = `${head ? `<thead>${rows.slice(0, head).join("")}</thead>` : ""}<tbody>${rows.slice(head).join("")}</tbody>`;
  return [
    { flavor: "html", text: `<table>${html}</table>` },
    { flavor: "text", text: cells.map((r) => r.map(({ from, to }) => quoted(c.text.slice(from, to))).join("\t")).join("\n") },
  ];
}
