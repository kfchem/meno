/**
 * Text pasted on empty paper that holds no structure Meno reads (docs/EDITOR-2D.md, *Copy, cut and paste*): a table where it has tabs, as a
 * spreadsheet's cells are copied; words where it has none; and neither where it is one SMILES with a name or a table round it, which is no
 * words to be set on the page. A list of SMILES is asked about first (./smilesList, `smilesListPasted`).
 */
import { listItem, type WordsMark } from "../../../../lib/chem/captions";
import { readSmiles } from "../../../../lib/chem/smiles";
import { tableText, type WordsGrid } from "../../../../lib/chem/tableWords";
import { delimiterOf, records } from "../../../../lib/table";
import { compoundBeforeSmiles } from "../chem/resolve";
import { headPasted } from "./headRow";
import { namesByArrows } from "./looksLikeSmiles";
import { SAYS_SMILES, smilesListIn, type SmilesList } from "./smilesList";
import { tableOfHtml } from "./tableOnClipboard";

/** The most cells a table pasted has, and the most letters words pasted have: with more, nothing is put down and it is said why. Defaults, by how long as many take to be set (docs/EDITOR-2D.md, *A table*). */
export const MOST_CELLS = 2000;
export const MOST_LETTERS = 20000;

export const tooManyCells = (rows: number, columns: number) => `A table of ${rows} rows and ${columns} columns is more than the page takes at once: ${MOST_CELLS} cells. Copy a part of it.`;
export const tooManyLetters = (letters: number) => `A text of ${letters} letters is more than the page takes at once: ${MOST_LETTERS}. Copy a part of it, or open it as a file.`;

/** What a text goes on the page as; or why it does not. */
export type TextPut = { text: string; grid?: WordsGrid; marks?: WordsMark[] } | { why: string };

/** Whether `said` is a SMILES of two atoms or more, as Meno reads one - and no names with an arrow between them (I->II). */
function isSmiles(said: string): boolean {
  if (!said || /\s/.test(said) || namesByArrows(said)) return false;
  try {
    return readSmiles(said).atoms.length > 1;
  } catch {
    return false;
  }
}

/**
 * Whether a text gives a structure as a SMILES that is not read by itself: a column headed so ("SMILES", "canonical_smiles") whose first
 * value reads as one; or one line, a SMILES before a name - a number after it, and it is a table's row (NBS and its yield) -, not a compound
 * chemists write so (CO: chem/resolve `compoundBeforeSmiles`), which is words. More lines with no such head are a list, or they are words
 * (./smilesList).
 */
export function givesStructures(text: string): boolean {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n?|\n/).filter((l) => l.trim());
  if (!lines.length) return false;
  const rows = records(lines.slice(0, 2).join("\n"), delimiterOf(lines[0], lines[1])).map((r) => r.map((f) => f.trim()));
  const headed = rows[0].findIndex((f) => SAYS_SMILES.test(f));
  if (headed >= 0 && rows.length > 1) return isSmiles(rows[1][headed] ?? "");
  const [r] = rows;
  return lines.length === 1 && isSmiles(r[0]) && r.length <= 2 && !/^[\d.,\s%–-]+$/.test(r[1] || "a") && !compoundBeforeSmiles(r[0]);
}

/** The list of SMILES a paste is, in its `text` or, where that has nothing, in the table of the `html` beside it (./smilesList). */
export function smilesListPasted(text: string | undefined, html: string | undefined): SmilesList | null {
  if (text?.trim()) return smilesListIn(text);
  const table = html ? tableOfHtml(html, MOST_CELLS) : null;
  return table && "text" in table ? smilesListIn(table.text) : null;
}

/** What `text`, pasted where nothing in it reads as a structure, is put on the page as: none where it holds nothing, or gives structures - asked for as words (`asWords`), words all the same. */
export function textPut(text: string, asWords = false): TextPut | null {
  const said = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!said.trim() || (!asWords && givesStructures(said))) return null;
  const tabbed = said.split("\n").filter((l) => l.includes("\t"));
  // (a list's items, their level said by tabs before their bullets: words still)
  if (!tabbed.length || tabbed.every((l) => listItem(l) && !l.replace(/^\t+/, "").includes("\t"))) {
    const words = said.replace(/^(\s*\n)+/, "").trimEnd();
    return words.length > MOST_LETTERS ? { why: tooManyLetters(words.length) } : { text: words };
  }
  const rows = records(said, "\t");
  const columns = rows.reduce((most, r) => Math.max(most, r.length), 0);
  if (rows.length * columns > MOST_CELLS) return { why: tooManyCells(rows.length, columns) };
  const cells = tableText(rows);
  return cells.trim() ? { text: cells, grid: headPasted(cells) } : null;
}

/**
 * What a paste of `text`, and of the `html` beside it that says the same, is put on the page as: the HTML's table, its letters bold, in
 * italics, raised and lowered as they are there; or, where it holds none, what the text alone is. One that gives structures is neither, whichever
 * of the two says it - but asked for as words (`asWords`), as a list of SMILES may be.
 */
export function pastePut(text: string | undefined, html: string | undefined, asWords = false): TextPut | null {
  const said = text?.trim() ? text : undefined;
  if (said && !asWords && givesStructures(said)) return null;
  const table = html ? tableOfHtml(html, MOST_CELLS) : null;
  if (!table) return said ? textPut(said, asWords) : null;
  if ("rows" in table) return { why: tooManyCells(table.rows, table.columns) };
  if (!table.text.trim() || (!said && !asWords && givesStructures(table.text))) return null;
  return { text: table.text, grid: table.head ? (table.head === 1 ? {} : { head: table.head }) : headPasted(table.text, table.marks), ...(table.marks.length ? { marks: table.marks } : {}) };
}
