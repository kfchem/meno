/**
 * Whether the first row of a table pasted is its head (docs/EDITOR-2D.md, *A table*): it is, unless it is plainly one of the rows beneath
 * it. A table says how many of its rows are its head (lib/chem/tableWords `WordsGrid`), and is drawn with a line under them.
 */
import { isFormula, stylesOf, type WordsMark } from "../../../../lib/chem/captions";
import { CELL_BREAK, cellsOf, type WordsGrid } from "../../../../lib/chem/tableWords";
import { headsSmiles } from "./smilesList";

/** A number, with its sign and its unit: 45, 92%, <5, 3-5, 99:1, 12 h, 30min, 25 \u00b0C, 82 (75) - and no substituent's (4-Cl). */
const NUMBER = /^[<>\u2264\u2265~\u2248\u00b1+\u2212\u2013-]?\s*\d(?:[\d.,:/\u2212\u2013\u00b1\u00d7\s-]*\d)?(?:\s?(?:%|[\p{L}\u00b0%]{2,6}|\p{Lu})|\s\S{1,6})?$/u;
/** A compound's number: 1, 1a. */
const LABEL = /^\d+[a-z]?$/;
/** What stands where a value is wanting: a column's kind is told without it. */
const WANTING = /^(?:|[-\u2212\u2013\u2014]|n\.? ?[adr]\.?|n\/a|trace|quant\.?)$/i;

/** Whether a column's first cell is data of the kind of all those beneath it: a number over numbers, a compound's over compounds' (1a over 1b and 2), a formula over formulas. */
function alike(first: string, beneath: readonly string[]): boolean {
  const said = beneath.filter((c) => !WANTING.test(c));
  if (!said.length) return false;
  const all = (is: (cell: string) => boolean) => is(first) && said.every(is);
  return all((c) => NUMBER.test(c)) || (all((c) => LABEL.test(c)) && said.some((c) => /[a-z]$/.test(c))) || all((c) => isFormula(c));
}

/** What a table pasted says of its head: that it has none where a cell of its first row is data as those beneath it are and the row is not alone set bold; else nothing, its first row being one, as a table's is without a word of it. */
export function headPasted(text: string, marks: readonly WordsMark[] = []): Pick<WordsGrid, "head"> {
  const spans = cellsOf(text);
  const rows = spans.map((r) => r.map(({ from, to }) => text.slice(from, to).split(CELL_BREAK).join(" ").trim()));
  const [first, ...beneath] = rows;
  const styles = marks.length ? stylesOf(text.length, marks) : [];
  // (as a spreadsheet's or a document's head is set: every word of it bold, and of no row beneath)
  const bold = (row: number) => rows[row].some(Boolean) && spans[row].every(({ from, to }) => styles.slice(from, to).every((s, i) => s?.bold || !text[from + i].trim()));
  if (styles.length && bold(0) && !beneath.some((_, i) => bold(i + 1))) return {};
  const smiles = headsSmiles(rows.filter((r, i) => !i || r.some(Boolean)), first.length);
  return smiles === false || first.some((c, at) => alike(c, beneath.map((r) => r[at] ?? ""))) ? { head: 0 } : {};
}
