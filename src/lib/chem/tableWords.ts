/**
 * A table on the page: words with a grid (docs/EDITOR-2D.md, *A table*). Its text has a tab between two cells and a line end between two
 * rows, a line break inside a cell being `CELL_BREAK`; each cell is set as any words on the page are (./captions `captionSet`), its columns
 * as wide as the widest of their cells or as they are given, its rows as tall as the tallest of theirs, and lines drawn between them as its
 * grid says. Pure: no React, no canvas.
 */
import { CAPTION_LINE, captionPlaces, captionSet, marksOf, stylesOf, wordsFontPx, wordsLabelSet, wordsLineEms, type CaptionPlaces, type CaptionSet, type Words, type WordsMark, type WordsStyle } from "./captions";
import { labelFont } from "./labelFonts";
import { ACS_LABEL_SET, type LabelSet, type TextItem } from "./layout2d";

/** The lines a table is drawn with: over it, under its head and at its foot; round every cell; or none. */
export type TableLines = "three" | "all" | "none";
export const TABLE_LINES: readonly TableLines[] = ["three", "all", "none"];
/** The lines of a table that says none of its own: here, and nowhere else. */
export const DEFAULT_TABLE_LINES: TableLines = "three";

/**
 * What makes words a table: how wide its columns are, where they are given a width of their own (none, as wide as their cells), and how
 * their cells lie in them (none, as the words lie, centred unless they say); how many of its rows are its head (none given, one); and the
 * lines it is drawn with (none given, `DEFAULT_TABLE_LINES`).
 */
export type WordsGrid = { widths?: (number | null)[]; aligns?: ("left" | "center" | "right")[]; head?: number; lines?: TableLines };

/** A line break inside a cell. */
export const CELL_BREAK = "\u2028";

/** The room between two columns, and over and under a row, in ems: half of it on either side of a line there. */
const COLUMN_GAP = 1.6;
const ROW_GAP = 0.5;
/** The narrowest a column is, in ems: an empty one is still seen, and still pressed. */
const LEAST_COLUMN = 1;

/** A cell of a table's text: from where to where, before the tab or the line end after it. */
export type CellSpan = { row: number; column: number; from: number; to: number };

/** The cells of a table's text, row by row. */
export function cellsOf(text: string): CellSpan[][] {
  let at = 0;
  return text.split("\n").map((line, row) => {
    const cells = line.split("\t").map((cell, column) => {
      const from = at;
      at += cell.length + 1;
      return { row, column, from, to: from + cell.length };
    });
    return cells;
  });
}

/** The text of a table of `rows`: as many cells in every row as in the longest, what would part cells inside one made a space, its line ends breaks in it. */
export function tableText(rows: readonly (readonly string[])[]): string {
  const wide = rows.reduce((most, r) => Math.max(most, r.length), 0);
  return rows.map((r) => Array.from({ length: wide }, (_, k) => cellText(r[k] ?? "")).join("\t")).join("\n");
}

/** A table as it is first put down: three rows of three cells, none with a letter yet. */
export const NEW_TABLE = "\t\t\n\t\t\n\t\t";

/** Text as it is kept in one cell: its line ends breaks in it, its tabs spaces. */
export const cellText = (text: string): string => text.replace(/\r\n?|\n/g, CELL_BREAK).replace(/\t/g, " ");

/**
 * A table's words as they are kept once typed: each cell without the spaces and breaks at its ends, no row without a letter after its last
 * that has any - but as many as it had when it was opened (`had`) -, and as many cells in every row as in the longest; each letter kept with
 * its own style.
 */
export function keptTable(text: string, styles: readonly (WordsStyle | undefined)[], had = 0): { text: string; styles: (WordsStyle | undefined)[] } {
  const rows = cellsOf(text).map((r) =>
    r.map(({ from, to }) => {
      const said = text.slice(from, to);
      const start = from + (said.length - said.trimStart().length);
      const end = Math.max(start, from + said.trimEnd().length);
      return { text: text.slice(start, end), styles: styles.slice(start, end) };
    }),
  );
  while (rows.length > had && rows[rows.length - 1].every((c) => !c.text)) rows.pop();
  return joined(rows);
}

/** A cell by itself: its words, and how each letter of them is set. */
type Cell = { text: string; styles: readonly (WordsStyle | undefined)[] };

/** The words of a table of `rows`, as many cells in every row as in the longest. */
function joined(rows: readonly (readonly Cell[])[]): { text: string; styles: (WordsStyle | undefined)[] } {
  const wide = rows.reduce((most, r) => Math.max(most, r.length), 0);
  const cells = rows.map((r) => Array.from({ length: wide }, (_, k): Cell => r[k] ?? { text: "", styles: [] }));
  return {
    text: cells.map((r) => r.map((c) => c.text).join("\t")).join("\n"),
    styles: cells.flatMap((r, i) => r.flatMap((c, k) => (i || k ? [undefined, ...c.styles] : [...c.styles]))),
  };
}

/** A row or a column put in beside a cell, or taken away with it. */
export type TableChange = "rowAbove" | "rowBelow" | "columnLeft" | "columnRight" | "deleteRow" | "deleteColumn";

/**
 * A table with a row or a column put in beside its cell at `at`, or the cell's taken away - none where it is the only one -, and where that
 * cell is then: the one that took its place, where it went. Each cell's letters keep their styles, a number tied to its compound among
 * them; a column its width and how its cells lie. What was under the head's line stays under it.
 */
export function tableChanged(c: Pick<Words, "text" | "marks"> & { grid: WordsGrid }, what: TableChange, at: { row: number; column: number }): { text: string; marks: WordsMark[]; grid: WordsGrid; at: { row: number; column: number } } | null {
  const styles = stylesOf(c.text.length, c.marks);
  const spans = cellsOf(c.text);
  const wide = spans.reduce((most, r) => Math.max(most, r.length), 0);
  const cells: Cell[][] = spans.map((r) => Array.from({ length: wide }, (_, k) => (r[k] ? { text: c.text.slice(r[k].from, r[k].to), styles: styles.slice(r[k].from, r[k].to) } : { text: "", styles: [] })));
  const none = (): Cell => ({ text: "", styles: [] });
  const { grid } = c;
  if (what === "deleteRow" || what === "rowAbove" || what === "rowBelow") {
    const goes = what === "deleteRow";
    if (goes && cells.length < 2) return null;
    const to = at.row + (what === "rowBelow" ? 1 : 0);
    if (goes) cells.splice(at.row, 1);
    else cells.splice(to, 0, Array.from({ length: wide }, none));
    const had = grid.head ?? 1;
    const head = goes ? (at.row < had ? Math.max(1, had - 1) : had) : to < had ? had + 1 : had;
    const { head: _was, ...rest } = grid;
    const { text, styles: set } = joined(cells);
    return { text, marks: marksOf(set), grid: head === 1 ? rest : { ...rest, head }, at: { row: goes ? Math.min(at.row, cells.length - 1) : at.row + (what === "rowAbove" ? 1 : 0), column: at.column } };
  }
  const goes = what === "deleteColumn";
  if (goes && wide < 2) return null;
  const to = at.column + (what === "columnRight" ? 1 : 0);
  /** A column's own of `had`, as the columns are now: a new one's `fresh`. */
  const moved = <V>(had: readonly V[], unsaid: V, fresh: V): V[] => {
    const all = Array.from({ length: wide }, (_, k) => had[k] ?? unsaid);
    if (goes) all.splice(at.column, 1);
    else all.splice(to, 0, fresh);
    return all;
  };
  for (const r of cells) {
    if (goes) r.splice(at.column, 1);
    else r.splice(to, 0, none());
  }
  const widths = grid.widths ? moved(grid.widths, null, null) : [];
  const { widths: _w, aligns: _a, ...rest } = grid;
  const { text, styles: set } = joined(cells);
  return {
    text,
    marks: marksOf(set),
    grid: { ...rest, ...(widths.some((w) => w != null) ? { widths } : {}), ...(grid.aligns ? { aligns: moved(grid.aligns, "center" as const, grid.aligns[at.column] ?? "center") } : {}) },
    at: { row: at.row, column: goes ? Math.min(at.column, wide - 2) : at.column + (what === "columnLeft" ? 1 : 0) },
  };
}

/** A grid as a file or a copy has it, where it reads; none where it is none. */
export function gridRead(v: unknown): WordsGrid | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const g = v as Record<string, unknown>;
  const widths = Array.isArray(g.widths) ? g.widths.map((w) => (typeof w === "number" && Number.isFinite(w) && w > 0 ? w : null)) : [];
  const aligns = Array.isArray(g.aligns) && g.aligns.every((a) => a === "left" || a === "center" || a === "right") ? (g.aligns as WordsGrid["aligns"])! : [];
  return {
    ...(widths.some((w) => w != null) ? { widths } : {}),
    ...(aligns.length ? { aligns } : {}),
    ...(Number.isInteger(g.head) && (g.head as number) >= 0 && g.head !== 1 ? { head: g.head as number } : {}),
    ...(TABLE_LINES.includes(g.lines as TableLines) ? { lines: g.lines as TableLines } : {}),
  };
}

type Pt = { x: number; y: number };
/** A line of a table, from end to end, and which it is - so that one that stays is known again as the table changes. */
export type Rule = { x1: number; y1: number; x2: number; y2: number; key: string };

/** A cell set: about its own first line's start edge - its words, where each place in them lies, how wide it is and how many lines it has. */
type CellSet = { items: readonly TextItem[]; places: CaptionPlaces; wide: number; lines: number; over: number };
/** A table laid out from its top left corner, the page's y going up: its columns' and rows' edges, its cells' words and its lines. */
export type TableLaid = { xs: number[]; ys: number[]; cells: { set: CellSet; x: number; y: number; items: readonly TextItem[] }[][]; items: TextItem[]; rules: Rule[]; w: number; h: number };

// (each cell's words set once for as long as they stay as they are - a letter typed in one of sixteen hundred sets that one: by the typeface as
//  it is read now, which another comes in place of as its letters come in)
const setCells = new WeakMap<object, Map<string, CellSet>>();
const MOST_KEPT = 20000;

function cellSet(text: string, marks: readonly WordsMark[] | undefined, fs: number, set: LabelSet, how: string, width: number | null, align: "left" | "center" | "right", lineEms: number): CellSet {
  const font = labelFont(set.fontFamily);
  let kept = setCells.get(font);
  if (!kept) setCells.set(font, (kept = new Map()));
  const key = `${how}|${width ?? ""}|${align}|${marks?.length ? JSON.stringify(marks) : ""}|${text}`;
  const was = kept.get(key);
  if (was) return was;
  const said = text.split(CELL_BREAK).join("\n");
  const { items, halfH } = captionSet(said, 0, 0, fs, set, width ?? undefined, align, marks, lineEms);
  const places = captionPlaces(said, 0, 0, fs, set, width ?? undefined, align, marks, lineEms);
  const wide = width ?? places.lines.reduce((most, l) => Math.max(most, l.x1 - l.x0), 0);
  const made = { items, places, wide, lines: places.lines.length, over: Math.max(0, halfH - ((places.lines.length - 1) / 2) * fs * lineEms - fs / 2) };
  if (kept.size >= MOST_KEPT) kept.clear();
  kept.set(key, made);
  return made;
}

type Kept = { text: string; marks: readonly WordsMark[] | undefined; how: string; font: object; laid: TableLaid };
// (a table's layout asked for again and again as it stands - where it reaches, where a press falls -, and the one before a letter was typed: its cells that did not move are the same texts, not set again by what draws them)
const laidOf = new WeakMap<WordsGrid, Kept[]>();

/** `c`, a table, laid out from its top left corner: `fs` its letters' size, `set` how they are set, in its own typeface where it has one. */
export function tableLaid(c: Pick<Words, "text" | "marks" | "align" | "lines"> & { grid: WordsGrid }, fs: number, set: LabelSet = ACS_LABEL_SET): TableLaid {
  const lineEms = wordsLineEms(c);
  const lie = c.align === "left" || c.align === "right" ? c.align : c.align === "justify" ? "left" : "center";
  const how = `${fs}|${lineEms}|${lie}|${JSON.stringify(set)}`;
  const font = labelFont(set.fontFamily);
  const before = laidOf.get(c.grid) ?? [];
  const same = before.find((k) => k.text === c.text && k.how === how && k.font === font && (k.marks === c.marks || JSON.stringify(k.marks ?? []) === JSON.stringify(c.marks ?? [])));
  if (same) return same.laid;
  const { grid } = c;
  const spans = cellsOf(c.text);
  const wide = spans.reduce((most, r) => Math.max(most, r.length), 0);
  const styles = c.marks?.length ? stylesOf(c.text.length, c.marks) : null;
  const sets = spans.map((r) =>
    Array.from({ length: wide }, (_, k) => {
      const s = r[k];
      const marks = s && styles ? marksOf(styles.slice(s.from, s.to)) : undefined;
      return cellSet(s ? c.text.slice(s.from, s.to) : "", marks, fs, set, how, grid.widths?.[k] ?? null, grid.aligns?.[k] ?? lie, lineEms);
    }),
  );
  const [gap, pad, line] = [COLUMN_GAP * fs, ROW_GAP * fs, fs * lineEms];
  const columns = Array.from({ length: wide }, (_, k) => sets.reduce((most, r) => Math.max(most, r[k].wide), grid.widths?.[k] ?? LEAST_COLUMN * fs));
  const xs = [0];
  for (const w of columns) xs.push(xs[xs.length - 1] + w + gap);
  const ys = [0];
  // (a row: its lines, half the room between rows over and under them, and what a formula's figures reach past a line's own height)
  const overs = sets.map((r) => r.reduce((most, s) => Math.max(most, s.over), 0));
  sets.forEach((r, i) => ys.push(ys[ys.length - 1] - (r.reduce((most, s) => Math.max(most, s.lines), 1) - 1) * line - fs * CAPTION_LINE - pad - 2 * overs[i]));
  // (the cells of the layout before: one with the same words in the same place is the same texts)
  const last = before[0]?.laid.cells;
  const cells = sets.map((r, i) =>
    r.map((s, k) => {
      const middle = xs[k] + gap / 2 + columns[k] / 2;
      const align = grid.aligns?.[k] ?? lie;
      const x = align === "left" ? middle - columns[k] / 2 + s.wide / 2 : align === "right" ? middle + columns[k] / 2 - s.wide / 2 : middle;
      const y = ys[i] - pad / 2 - overs[i] - (fs * CAPTION_LINE) / 2 - ((s.lines - 1) / 2) * line;
      const was = last?.[i]?.[k];
      if (was && was.set === s && was.x === x && was.y === y) return was;
      return { set: s, x, y, items: s.items.map((t) => ({ ...t, x: t.x + x, y: t.y + y })) };
    }),
  );
  const laid: TableLaid = { xs, ys, cells, items: cells.flatMap((r) => r.flatMap((s) => s.items)), rules: rulesOf(xs, ys, grid), w: xs[xs.length - 1], h: -ys[ys.length - 1] };
  laidOf.set(grid, [{ text: c.text, marks: c.marks, how, font, laid }, ...before].slice(0, 4));
  return laid;
}

/** The lines of a table whose columns' and rows' edges are `xs` and `ys`. */
function rulesOf(xs: readonly number[], ys: readonly number[], grid: WordsGrid): Rule[] {
  const lines = grid.lines ?? DEFAULT_TABLE_LINES;
  if (lines === "none") return [];
  const [rows, right, foot] = [ys.length - 1, xs[xs.length - 1], ys[ys.length - 1]];
  const across = (y: number, key: string): Rule => ({ x1: 0, y1: y, x2: right, y2: y, key });
  if (lines === "all") return [...ys.map((y, i) => across(y, i === rows ? "foot" : `row-${i}`)), ...xs.map((x, k) => ({ x1: x, y1: 0, x2: x, y2: foot, key: `column-${k}` }))];
  const head = Math.min(grid.head ?? 1, rows);
  return [across(0, "row-0"), ...(head > 0 && head < rows ? [across(ys[head], `row-${head}`)] : []), across(foot, "foot")];
}

/** Moved by (`x`, `y`). */
const movedItems = (items: readonly TextItem[], x: number, y: number): TextItem[] => items.map((t) => ({ ...t, x: t.x + x, y: t.y + y }));
const movedRules = (rules: readonly Rule[], x: number, y: number): Rule[] => rules.map((r) => ({ ...r, x1: r.x1 + x, x2: r.x2 + x, y1: r.y1 + y, y2: r.y2 + y }));

// (about its middle, as what draws a table that is not being written has it: the same texts as long as it is the same layout)
const aboutMiddle = new WeakMap<TableLaid, CaptionSet>();

/** A table set about its middle at `at`, as `captionSet` sets words: its cells' texts, its lines, and how far it reaches. */
export function tableSet(c: Words & { grid: WordsGrid }, sizes: { fontPx: number; pointPx?: number }, set: LabelSet = ACS_LABEL_SET, at: Pt = c): CaptionSet {
  const laid = tableLaid(c, wordsFontPx(c, sizes), wordsLabelSet(c, set));
  const [halfW, halfH] = [laid.w / 2, laid.h / 2];
  const about = (p: Pt): CaptionSet => ({ items: movedItems(laid.items, p.x - halfW, p.y + halfH), rules: movedRules(laid.rules, p.x - halfW, p.y + halfH), halfW, halfH });
  if (at.x || at.y) return about(at);
  let middle = aboutMiddle.get(laid);
  if (!middle) aboutMiddle.set(laid, (middle = about({ x: 0, y: 0 })));
  return middle;
}

/** Where each place in a table's text lies (./captions `captionPlaces`), its top left corner at `corner`: each cell's lines, and the room of each cell, for a press in it. */
export function tablePlaces(c: Pick<Words, "text" | "marks" | "align" | "lines"> & { grid: WordsGrid }, fs: number, set: LabelSet = ACS_LABEL_SET, corner: Pt = { x: 0, y: 0 }): CaptionPlaces {
  const laid = tableLaid(c, fs, set);
  const at: CaptionPlaces["at"] = [];
  const lines: CaptionPlaces["lines"] = [];
  const cells: NonNullable<CaptionPlaces["cells"]> = [];
  for (const row of cellsOf(c.text))
    for (const s of row) {
      const cell = laid.cells[s.row][s.column];
      const first = lines.length;
      const [x, y] = [corner.x + cell.x, corner.y + cell.y];
      for (const l of cell.set.places.lines) lines.push({ y: l.y + y, x0: l.x0 + x, x1: l.x1 + x });
      for (const p of cell.set.places.at) at.push({ ...p, line: p.line + first, x: p.x + x });
      cells.push({ ...s, x0: corner.x + laid.xs[s.column], x1: corner.x + laid.xs[s.column + 1], y1: corner.y + laid.ys[s.row], y0: corner.y + laid.ys[s.row + 1] });
    }
  return { at, lines, cells };
}

/** A line's two ends as it is drawn, `width` wide: half of it on past either, so that two that meet at a corner fill it. */
export function ruleEnds(r: Rule, width: number): [Pt, Pt] {
  const along = r.x1 !== r.x2 ? { x: width / 2, y: 0 } : { x: 0, y: -width / 2 };
  return [
    { x: r.x1 - along.x, y: r.y1 - along.y },
    { x: r.x2 + along.x, y: r.y2 + along.y },
  ];
}

/** A line on its way to where it is to be, and how strong it is there. */
export type RuleSeen = Rule & { strength: number };

/** The lines `a` on their way to being `b`, `u` of it gone: one both have goes over, one only the one has goes where it is, one only the other has comes where it is to be. */
export function rulesBetween(a: readonly RuleSeen[], b: readonly Rule[], u: number): RuleSeen[] {
  const [was, now] = [new Map(a.map((r) => [r.key, r])), new Map(b.map((r) => [r.key, r]))];
  const mix = (p: number, q: number) => p + (q - p) * u;
  return [
    ...b.map((r) => {
      const p = was.get(r.key);
      return p ? { key: r.key, x1: mix(p.x1, r.x1), y1: mix(p.y1, r.y1), x2: mix(p.x2, r.x2), y2: mix(p.y2, r.y2), strength: mix(p.strength, 1) } : { ...r, strength: u };
    }),
    ...a.filter((r) => !now.has(r.key) && r.strength * (1 - u) > 0).map((r) => ({ ...r, strength: r.strength * (1 - u) })),
  ];
}

/** How many of a table's texts go over to a new place at once, eased: more, each is where it is to be. (A default: every one of them is placed again in every frame.) */
export const MOST_EASED = 400;

/** Which of `was` rows, or columns, each of the `now` there are is: itself, where they are as many; else those before the first that is not the same as it was, and those after what was put in there or taken away - none, one put in. */
function stoodAt(was: number, now: number, same: (was: number, now: number) => boolean): (now: number) => number | null {
  const more = now - was;
  if (!more) return (i) => i;
  let first = 0;
  while (first < Math.min(was, now) && same(first, first)) first++;
  return (i) => (i < first ? i : i < first + more ? null : i - more);
}

/** The cells of `now` on their way from where those of `was` with the same words stand, `u` of it gone - both from their corners, `from` and `to` on the page; null where none has another place, or more than `MOST_EASED` texts have. */
export function cellsOnWay(was: TableLaid, now: TableLaid, from: Pt, to: Pt): ((u: number) => TextItem[]) | null {
  // (a row or a column put in or taken away: those after it are the ones that were there, each going over from its own place)
  const [a, b] = [was.cells, now.cells];
  const [wasWide, nowWide] = [a[0]?.length ?? 0, b[0]?.length ?? 0];
  const rowOf = stoodAt(a.length, b.length, (p, q) => a[p].every((c, k) => c.set === b[q][k]?.set));
  const columnOf = stoodAt(wasWide, nowWide, (p, q) => a.every((r, i) => r[p]?.set === b[i]?.[q]?.set));
  const ways = now.cells.map((r, i) =>
    r.map((c, k) => {
      const [row, column] = [rowOf(i), columnOf(k)];
      const p = row == null || column == null ? undefined : a[row]?.[column];
      const d = p && p.set === c.set ? { x: p.x + from.x - (c.x + to.x), y: p.y + from.y - (c.y + to.y) } : { x: 0, y: 0 };
      return Math.abs(d.x) + Math.abs(d.y) > 1e-9 ? d : null;
    }),
  );
  const moved = now.cells.reduce((n, r, i) => n + r.reduce((m, c, k) => m + (ways[i][k] ? c.items.length : 0), 0), 0);
  if (!moved || moved > MOST_EASED) return null;
  return (u) => now.cells.flatMap((r, i) => r.flatMap((c, k) => movedItems(c.items, to.x + (ways[i][k]?.x ?? 0) * (1 - u), to.y + (ways[i][k]?.y ?? 0) * (1 - u))));
}
