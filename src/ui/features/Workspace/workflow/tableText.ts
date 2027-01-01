/**
 * How a table's heads and cells are written (docs/WORKFLOWS.md, *Tables*):
 * by one rule on the page, where a set shows its first rows (ValueBody), in
 * the column, where a table is read in full (ColumnTable), and on the
 * clipboard, where one is copied.
 */
import { ABOVE_DECIMALS, DIGITS, numberText } from "../../../../lib/calc/results";
import type { Cell, TableColumn } from "../../../../lib/table";
import { UNITS } from "../../../../lib/units";

/** A column's head: its label - else its name - and a number's unit. */
export const headOf = (c: TableColumn) => {
  const shown = c.label ?? c.name;
  return c.kind === "number" && c.unit !== "none" ? `${shown} (${UNITS[c.unit].label})` : shown;
};

/** What a column's head says on hover: its head, and the name it is matched on where a label stands for it ("Product · map.entry"). */
export const headTitle = (c: TableColumn) => (c.label && c.label !== c.name ? `${headOf(c)} \u00b7 ${c.name}` : headOf(c));

/**
 * How many decimals a number column's numbers are written with, one count
 * for the column, so that their points line up - "0.00" over "0.37": an
 * energy in kcal/mol as a molecule's chip writes one under ten (calc/results
 * `aboveText`, two), so that the same value reads the same in both; any
 * other as many as the one of those shown that needs most (`numberText`).
 */
export const decimalsOf = (c: TableColumn, values: readonly Cell[]) =>
  c.kind === "number" && c.unit === "kcal/mol" ? ABOVE_DECIMALS : values.reduce((most: number, v) => (typeof v === "number" ? Math.max(most, numberText(v).split(".")[1]?.length ?? 0) : most), 0);

/** The same where a table is read in full, with room for it: an energy in hartrees with the six decimals it has everywhere else. */
export const decimalsInFull = (c: TableColumn, values: readonly Cell[]) => (c.kind === "number" && c.unit === "Eh" ? DIGITS.energy : decimalsOf(c, values));

/** A cell as it is shown: a number as Meno writes numbers, true or false, text as it is, `none` where it has no value. */
export const cellText = (v: Cell, decimals?: number, none = "") => (v == null ? none : typeof v === "number" ? numberText(v, decimals) : typeof v === "boolean" ? (v ? "true" : "false") : v);

/** A cell as it is copied: a number in full - not cut to the decimals it is shown with - its minus a hyphen, so that a spreadsheet reads it as one. */
export const cellCopied = (v: Cell) => (typeof v === "number" ? String(Number(v.toPrecision(12))) : cellText(v));

/** A table as copied text: its heads, then its rows, a tab between cells - none within one. */
export const tableCopied = (heads: readonly string[], rows: readonly (readonly string[])[]) => [heads, ...rows].map((r) => r.map((c) => c.replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");

/** The widest a column of text is made for what it says, in CSS pixels: a longer text is cut there, and read in full where the pointer rests. */
const TEXT_WIDEST = 352;

/** How wide a column of numbers is: as its head needs, with room for the sort's mark - an energy's at the least. */
export const numbersWidth = (head: string) => `max(112px, calc(${head.length}ch + 28px))`;

/** How wide a column of text is: as its head and its longest text need - no part of the room left, which would make each as wide as the widest. */
export function textWidth(head: string, texts: readonly string[]): string {
  const longest = texts.reduce((most, t) => Math.max(most, t.length), 0);
  return `max(96px, calc(${head.length}ch + 28px), min(${TEXT_WIDEST}px, calc(${longest}ch + 16px)))`;
}
