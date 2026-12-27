/**
 * Whether the first row of a table pasted is its head (docs/EDITOR-2D.md, *A table*): only where it reads otherwise than the rows beneath
 * it. A table says how many of its rows are its head (lib/chem/tableWords `WordsGrid`), and is drawn with a line under them.
 */
import { stylesOf, type WordsMark } from "../../../../lib/chem/captions";
import { CELL_BREAK, cellsOf, type WordsGrid } from "../../../../lib/chem/tableWords";
import { headsSmiles, known } from "./smilesList";

/** A number, with what may stand before and after it: 45, 92%, <5, 3-5, 1a, 12 h, 25 \u00b0C. */
const VALUE = /^[<>\u2264\u2265~\u2248\u00b1+\u2212\u2013-]?\s*\d[\d.,:/\u2212\u2013\u00b1\u00d7\s-]*(?:%|[a-z]|\s\S{1,6}|\u00b0C)?$/;
/** What stands where a value is wanting: a column's kind is told without it. */
const WANTING = /^(?:|[-\u2212\u2013\u2014]|n\.? ?[adr]\.?|n\/a|trace|quant\.?)$/i;
/** What columns are headed, alone or before a bracket: Entry, Solvent, Yield (%). */
const HEADS =
  /^(?:#|no\.?|(?:entry|entries|run|example|name|title|formula|structure|compound|product|substrate|reagent|reactant|starting material|solvent|base|acid|additive|catalyst|ligand|oxidant|reductant|yield|time|temperature|temp\.?|conditions?|result|note|comment)s?)\s*(?:[([].*)?$/i;
/** Words in small letters, their first a capital or not: no formula, and no abbreviation. */
const WORDS = /^[A-Za-z][a-z]+(?: [a-z]+)*$/;

/** Whether a column's first cell reads otherwise than those beneath it: what columns are headed over what they are not, words over numbers, or words over formulas and abbreviations. */
function otherwise(first: string, beneath: readonly string[]): boolean {
  const said = beneath.filter((c) => !WANTING.test(c));
  if (WANTING.test(first) || !said.length || VALUE.test(first)) return false;
  if (HEADS.test(first)) return !said.some((c) => HEADS.test(c));
  return said.every((c) => VALUE.test(c)) || (WORDS.test(first) && !known(first) && said.every((c) => !VALUE.test(c) && !WORDS.test(c) && known(c)));
}

/** What a table pasted says of its head: nothing where its first row is one - as a table is without a word of it -, or stands alone; else that it has none. */
export function headPasted(text: string, marks: readonly WordsMark[] = []): Pick<WordsGrid, "head"> {
  const spans = cellsOf(text);
  const rows = spans.map((r) => r.map(({ from, to }) => text.slice(from, to).split(CELL_BREAK).join(" ").trim()));
  const [first, ...beneath] = rows;
  if (!beneath.some((r) => r.some(Boolean))) return {};
  const smiles = headsSmiles(rows.filter((r, i) => !i || r.some(Boolean)), first.length);
  if (smiles != null) return smiles ? {} : { head: 0 };
  const styles = marks.length ? stylesOf(text.length, marks) : [];
  // (as a spreadsheet's or a document's head is set: every word of it bold, and of no row beneath)
  const bold = (row: number) => rows[row].some(Boolean) && spans[row].every(({ from, to }) => styles.slice(from, to).every((s, i) => s?.bold || !text[from + i].trim()));
  const isHead = first.some((c, at) => otherwise(c, beneath.map((r) => r[at] ?? ""))) || (styles.length > 0 && bold(0) && !beneath.some((_, i) => bold(i + 1)));
  return isHead ? {} : { head: 0 };
}
