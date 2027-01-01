/**
 * A list of SMILES in a text pasted (docs/EDITOR-2D.md, *A list of SMILES pasted*): one to a line, alone, or with a name before or after it,
 * or in a column of cells copied from a spreadsheet or a CSV file. What is a list is decided here alone:
 *
 * - every line but a heading before them has, at one place on it - its first word, its last, or one column -, a word that reads as a SMILES;
 *   at least two do;
 * - at least one of those is plainly a SMILES, not what a word, a formula or an abbreviation looks like as well (`plain`): CO, NO, I, NBS
 *   and BOSS on lines of their own are words;
 * - a SMILES with a slip in it may stand among them, where more lines read than do not. Such a line is in the list, with why it does not
 *   read;
 * - under a heading that says SMILES, two that read are enough, whatever they and the other lines look like.
 */
import { abbreviationOf } from "../../../../lib/chem/abbreviations";
import { isConditionWord } from "../../../../lib/chem/conditionWords";
import { formulaNotReadSaid } from "../../../../lib/chem/formulaNotRead";
import { isReactionSmiles, readReactionSmiles, REACTION_SIDES, type ReactionCompound } from "../../../../lib/chem/reactionSmiles";
import { readSmiles, SmilesError, type SmilesRead } from "../../../../lib/chem/smiles";
import { withBlock } from "../../../../lib/chem/smilesBlock";
import { endedOnce } from "../../../../lib/chem/smilesWhy";
import { records } from "../../../../lib/table";
import { formulaWritten } from "../chem/nameLookup";
import { compoundBeforeSmiles, isWrittenMolecule } from "../chem/resolve";
import { looksLikeSmiles, namesByArrows, plainlyNoSmiles } from "./looksLikeSmiles";
import { readsAsName } from "./readsAsName";

/** One line of a list: its SMILES, the name beside it (none: ""), and its formula - or why it does not read. */
export type ListedSmiles = { smiles: string; name: string; formula?: string; why?: string };

/** A list of SMILES: its lines in order; the heading line read off it, where that says nothing of a SMILES; and the columns left out, by their headings or - of a list with none - how many. `of`: what the SMILES were read from, where that is names and no SMILES pasted (chem/namesTyped). */
export type SmilesList = { rows: ListedSmiles[]; of?: "names"; heading?: string; left: { named: string[]; more: number } };

/** How many lines are read to tell that a text is no list, and to choose among its columns. */
const LINES_TRIED = 40;
/** How many of a column's cells are asked, at most, to be plainly SMILES: each is looked up as a compound's formula and abbreviation, which takes a while. */
const PLAINS_COUNTED = 5;

/** A heading over a column of SMILES: "SMILES", "canonical_smiles". */
export const SAYS_SMILES = /(^|[^a-z])smiles?($|[^a-z])/i;
/** A heading over a column of names; and over one that stands for a name where there is none. */
const SAYS_NAME = /(^|[^a-z])(names?|titles?)($|[^a-z])/i;
const SAYS_WHICH = /(^|[^a-z])(compounds?|molecules?|structures?|labels?|codes?|ids?)($|[^a-z])/i;
/** A cell of numbers alone, a share or a range of them: 45, 92%, 3-5. */
const NUMBERS = /^[\d.,\s%–-]+$/;

/** What a cell is read as: a SMILES (with its formula), or none, with why - and whether it is one with a slip in it, which is told once it is asked, as it takes a while. */
type Cell = { is: "smiles"; plain: () => boolean; formula: string } | { is: "none"; why: string; slip: () => boolean };

type Reader = (cell: string) => Cell;
/** `readCell`, each cell read once however often it is asked for. */
function reader(): Reader {
  const had = new Map<string, Cell>();
  return (cell) => {
    const known = had.get(cell) ?? readCell(cell);
    had.set(cell, known);
    return known;
  };
}

function readCell(cell: string): Cell {
  const alone = readAlone(cell);
  if ("formula" in alone) return { is: "smiles", ...alone };
  let slip: boolean | undefined;
  return { is: "none", why: alone.why, slip: () => (slip ??= !!alone.slip && slipped(cell)) };
}

/** A line of the list with its SMILES put right by hand, read again: its formula, or why it does not read still. */
export function listedAgain(line: ListedSmiles, smiles: string): ListedSmiles {
  const { formula: _formula, why: _why, ...rest } = line;
  const alone = readAlone(smiles.trim());
  return { ...rest, smiles, ...("formula" in alone ? { formula: alone.formula } : { why: alone.why }) };
}

/** A cell read as a SMILES: its formula, and whether it is plainly one - or why it does not read, and whether it may be one with a slip in it. */
function readAlone(cell: string): { plain: () => boolean; formula: string } | { why: string; slip?: true } {
  if (!cell) return { why: "There is no SMILES on this line." };
  // (the block between bars after a SMILES is part of it)
  const { smiles, rest } = withBlock(cell);
  if (/\s/.test(rest) || namesByArrows(cell)) return { why: "This is not a SMILES." };
  try {
    if (isReactionSmiles(cell)) return reactionAlone(cell);
    return structureAlone(smiles, readSmiles(cell, { block: true }));
  } catch (e) {
    if (!(e instanceof SmilesError)) throw e;
    return { slip: true, why: endedOnce(e.message.charAt(0).toUpperCase() + e.message.slice(1)) };
  }
}

/** A reaction read as a line's SMILES: its sides' formulas, an arrow between them, what stands over it left to its SMILES; plainly one where it has two atoms or more. */
function reactionAlone(cell: string): { plain: () => boolean; formula: string } {
  const r = readReactionSmiles(cell, { block: true });
  const side = (compounds: readonly ReactionCompound[]) => compounds.map((c) => structureAlone(c.smiles, c.read).formula).join(" + ");
  const atoms = REACTION_SIDES.flatMap((s) => r[s]).reduce((n, c) => n + c.read.atoms.length, 0);
  return { plain: () => atoms > 1, formula: `${side(r.reactants)} \u2192 ${side(r.products)}`.trim() };
}

/** A structure read as a line's SMILES, `smiles` without the block after it: its formula, and whether it is plainly one. */
function structureAlone(smiles: string, s: SmilesRead): { plain: () => boolean; formula: string } {
  const counts = new Map<string, number>();
  const add = (el: string, n: number) => void (n && counts.set(el, (counts.get(el) ?? 0) + n));
  let charge = 0;
  s.atoms.forEach((a, i) => {
    if (a.el !== "*") add(a.el, 1);
    add("H", s.hydrogens[i]);
    charge += a.charge ?? 0;
  });
  let plainly: boolean | undefined;
  return { plain: () => (plainly ??= plain(smiles, s.atoms.length)), formula: formulaWritten({ counts, charge }) };
}

/** Whether a word that does not read is a SMILES with a slip in it, and no name, formula, abbreviation or word of a scheme's. */
const slipped = (word: string): boolean => looksLikeSmiles(word) && !plainlyNoSmiles(word) && !readsAsName(word) && !known(word);

/** Whether a word is one chemists write that is no SMILES: a compound's name, formula or abbreviation, a condition, a peptide's letters - on one line, and no longer than a name is. */
const known = (word: string): boolean => /^.{1,80}$/.test(word) && (!!abbreviationOf(word) || isConditionWord(word) || !!formulaNotReadSaid(word) || isWrittenMolecule(word));

/**
 * Whether a word that reads as a SMILES of `atoms` atoms is plainly one, and nothing a person writes for something else: of two atoms or
 * more, no compound or group chemists write so (CO, NBS, OCN), and written with a double bond, a ring's digit, a branch or a bracket - or,
 * of letters alone, at least half of them carbon (CCO, not ICON or IF). A hyphen between letters is a bond's name as well: C-C.
 */
function plain(word: string, atoms: number): boolean {
  if (atoms < 2) return false;
  if (!/[^A-Za-z.-]/.test(word) && (word.includes("-") || 2 * (word.match(/C(?!l)/g)?.length ?? 0) < atoms)) return false;
  return !abbreviationOf(word) && !compoundBeforeSmiles(word);
}

/** One way a text's lines are cut into cells: at each `by` - or, where that is null, into a word and the rest. */
type Grid = { rows: string[][]; by: string | null };

/** A line's first word, with the block between bars after it where it has one, and the rest of the line. */
function firstAndRest(line: string): string[] {
  const { smiles, block, rest } = withBlock(line);
  return [block ? `${smiles} ${block}` : smiles, rest.trim()];
}

/** Each way in turn: by tabs, by semicolons, by commas; then each line's first word and the rest of it, and the rest and its last word. */
function* grids(text: string, lines: readonly string[]): Generator<Grid> {
  for (const by of ["\t", ";", ","]) if (text.includes(by)) yield { rows: records(text, by).map((r) => r.map((f) => f.trim())), by };
  yield { rows: lines.map(firstAndRest), by: null };
  yield { rows: lines.map((l) => /^(?:(.+)\s+)?(\S+)$/.exec(l)!.slice(1).map((w) => w ?? "")), by: null };
}

/** A column that lists SMILES: which, whether a heading is over it, how many of its cells are plainly SMILES, counted no further than is asked. */
type Column = { at: number; headed: boolean; saysSmiles: boolean; plains: number };

/** Whether column `at` of `rows` - all of them, or the first few - lists SMILES. */
function columnAt(rows: readonly string[][], at: number, read: Reader, whole: boolean): Column | null {
  const cells = rows.map((r) => r[at] ?? "");
  const saysSmiles = SAYS_SMILES.test(cells[0]);
  const first = saysSmiles ? null : read(cells[0]);
  // (a heading: a line that is no SMILES, not one with a slip in it, and no compound - THF over two SMILES is a line of the list that is none)
  const headed = saysSmiles || (first!.is === "none" && !first!.slip() && !known(cells[0]));
  let [reads, slips, plains] = [0, 0, 0];
  const under = cells.slice(headed ? 1 : 0);
  for (const cell of under) {
    const c = read(cell);
    if (c.is === "smiles") {
      reads++;
      if (plains < PLAINS_COUNTED && c.plain()) plains++;
    } else if (saysSmiles) continue;
    else if (c.slip()) slips++;
    else return null;
  }
  // (of its first lines alone: enough that it may be one)
  const slipIn = (cell: string) => {
    const c = read(cell);
    return c.is === "none" && c.slip();
  };
  if (!whole) return reads + slips || (saysSmiles && under.some(slipIn)) ? { at, headed, saysSmiles, plains } : null;
  return reads >= 2 && (saysSmiles || (plains >= (slips ? 2 : 1) && slips < reads)) ? { at, headed, saysSmiles, plains } : null;
}

/** Whether the first of a table's rows is a heading over those of its columns that list SMILES: one that says SMILES, or none that is one itself. None where no column lists any. */
export function headsSmiles(rows: readonly string[][], width: number): boolean | null {
  const read = reader();
  const found = Array.from({ length: width }, (_, at) => (columnAt(rows.slice(0, LINES_TRIED), at, read, false) ? columnAt(rows, at, read, true) : null)).filter((c) => c !== null);
  return found.length ? found.some((c) => c.saysSmiles) || found.every((c) => c.headed) : null;
}

/** The list a text is, or null where it is none: one line, words, names, formulas, a table of something else, one SMILES broken over two lines. */
export function smilesListIn(text: string): SmilesList | null {
  const said = text.replace(/^\uFEFF/, "");
  const lines = said.split(/\r\n?|\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const read = reader();
  for (const { rows: all, by } of grids(said, lines)) {
    const rows = all.filter((r) => r.some(Boolean));
    // (a line that ends on a colon says what is under it, whatever its first word reads as: "I made these:")
    const titled = by == null && rows.length > 1 && /:$/.test(rows[0].join(" ")) && !SAYS_SMILES.test(rows[0].join(" "));
    const body = titled ? rows.slice(1) : rows;
    if (body.length < 2) continue;
    const width = body.reduce((most, r) => Math.max(most, r.length), 0);
    const maybe = Array.from({ length: width }, (_, at) => columnAt(body.slice(0, LINES_TRIED), at, read, false)).filter((c) => c !== null);
    // (a column headed so first, then the one more of whose cells are plainly SMILES, then the first)
    maybe.sort((a, b) => Number(b.saysSmiles) - Number(a.saysSmiles) || b.plains - a.plains || a.at - b.at);
    const found = maybe.flatMap((c) => columnAt(body, c.at, read, true) ?? []);
    if (found.length) return listOf(body, found, width, by, read, titled ? rows[0].join(" ") : undefined);
  }
  return null;
}

/** The list `rows` are, its SMILES the first of the columns that list any (`found`); `title`: a line taken off before them. */
function listOf(rows: string[][], [{ at, headed, saysSmiles }, ...also]: Column[], width: number, by: string | null, read: Reader, title: string | undefined): SmilesList {
  const heads = headed ? rows[0] : [];
  const under = headed ? rows.slice(1) : rows;
  // (a name with a comma in it and no quotes round it, after the SMILES: the rest of its line, whole)
  const ragged = by === "," && !headed && at === 0 && width > 2 && new Set(under.map((r) => r.length)).size > 1;
  const cells = ragged ? under.map((r) => [r[0], r.slice(1).join(",")]) : under;
  const columns = Array.from({ length: ragged ? 2 : width }, (_, k) => k).filter((k) => k !== at);
  const filled = columns.filter((k) => cells.some((r) => r[k]));
  const naming = nameColumn(cells, heads, at, filled.filter((k) => !also.some((c) => c.at === k)), by == null);
  const others = filled.filter((k) => k !== naming);
  const named = others.flatMap((k) => (heads[k] ? [heads[k]] : []));
  const heading = title ?? (headed && !saysSmiles ? heads.filter(Boolean).join(" ") : undefined);
  return {
    rows: cells.map((r) => {
      const c = read(r[at] ?? "");
      return { smiles: r[at] ?? "", name: naming == null ? "" : nameSaid(r[naming] ?? ""), ...(c.is === "smiles" ? { formula: c.formula } : { why: c.why }) };
    }),
    ...(heading ? { heading } : {}),
    left: { named, more: others.length - named.length },
  };
}

/** The column that names the compounds, of those with something in them that list no SMILES: one headed so; else the one after the SMILES, or before it, that is not of numbers alone - on a line of words, where a number after a SMILES is its name, whatever it is. */
function nameColumn(rows: readonly string[][], heads: readonly string[], at: number, filled: readonly number[], inWords: boolean): number | undefined {
  for (const says of [SAYS_NAME, SAYS_WHICH]) {
    const headed = filled.find((k) => says.test(heads[k] ?? "") && !SAYS_SMILES.test(heads[k] ?? ""));
    if (headed != null) return headed;
  }
  return [at + 1, at - 1].find((k) => filled.includes(k) && !SAYS_SMILES.test(heads[k] ?? "") && (inWords || !rows.every((r) => NUMBERS.test(r[k] || "0"))));
}

/** A name as it stands beside a SMILES, without what joins the two ("ethanol: CCO"); none where it is a bullet or a dash alone. */
const nameSaid = (beside: string): string => (/[\p{L}\p{N}]/u.test(beside) ? beside.replace(/\s*[:;,=]+$/, "") : "");
