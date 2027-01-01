/**
 * A table on the page as it is typed in (docs/EDITOR-2D.md, *A table*; lib/chem/tableWords): words written in place (./wordsEditor) whose
 * tabs and line ends part its cells and rows, and are neither typed nor taken away with letters. Tab goes to the next cell - from the last
 * one, to a row put in under it -, Enter to the one below, Select all takes what is in the cell, Shift+Enter breaks the line in the cell; up and down go from row to row; what is
 * deleted across cells empties them. An empty row goes with Backspace or Delete in it. Let go (Escape), it is as it was when the caret came
 * into the cell it is in.
 */
import { captionPlaceAt, stylesOf, type WordsMark, type WordsStyle } from "../../../../lib/chem/captions";
import { CELL_BREAK, cellsOf, cellText, type CellSpan } from "../../../../lib/chem/tableWords";
import { caretAt, isCaret, type Edit, type Sel } from "../../../../lib/text/editing";
import type { Command } from "../../../../lib/text/keys";
import { WordsEditor } from "./wordsEditor";

/** The table's words, and how each letter is set. */
type Words = { text: string; styles: (WordsStyle | undefined)[] };

export class TableEditor extends WordsEditor {
  /** The table as it was when the caret came into the cell it is in, `cell`: its row and column, and how many steps there were to undo. */
  private came: Words & { cell: string; steps: number } = this.comes();
  /** A key that deletes from the caret is being done: it takes nothing past its cell. */
  private deleting = false;

  protected fresh(): WordsEditor {
    return new TableEditor(this.text);
  }

  private cellAt(at: number): CellSpan {
    return cellsOf(this.text).flat().find((c) => at <= c.to)!;
  }

  private comes(was: Words = this): Words & { cell: string; steps: number } {
    const { row, column } = this.cellAt(this.sel.head);
    return { text: was.text, styles: was.styles, cell: `${row} ${column}`, steps: this.undone.length };
  }

  protected moved(...as: Parameters<WordsEditor["moved"]>): void {
    super.moved(...as);
    // (in another cell, or before what was written in this one: come into it now)
    const now = this.comes();
    if (now.cell !== this.came.cell || now.steps < this.came.steps) this.came = now;
  }

  /** The table as a workspace saved with the keys in it has it: gone back to from here on. */
  keptAs(text: string, marks?: readonly WordsMark[]): void {
    this.came = this.comes({ text, styles: stylesOf(text.length, marks) });
  }

  /** What was done since the caret came into its cell let go: that cell as it was, and any emptied along with it; the cells written before it stay. */
  letGo(): Words {
    return this.came;
  }

  protected lineAround(at: number): [number, number] {
    const c = this.cellAt(at);
    return [c.from, c.to];
  }

  edit(e: Edit, sel?: Sel, typed = true): void {
    if (this.deleting) {
      const cell = this.cellAt(this.sel.head);
      const [from, to] = [Math.max(e.from, cell.from), Math.min(e.to, cell.to)];
      if (from < to) super.edit({ ...e, from, to }, sel, typed);
      else this.emptyRowGone(cell.row);
      return;
    }
    // (what parts the cells of what goes stays)
    const bars = this.text.slice(e.from, e.to).replace(/[^\t\n]/g, "");
    const insert = cellText(e.insert);
    if (!insert && bars.length === e.to - e.from) return;
    const was: Words = { text: this.text, styles: this.styles };
    const { came } = this;
    super.edit({ ...e, insert: insert + bars }, sel ?? (bars ? caretAt(e.from + insert.length) : undefined), typed && !!insert);
    // (typed over from another cell: that too was typed in this one)
    if (this.came !== came) this.came = this.comes(was);
  }

  /** The row `row` taken away, where it is empty and not the only one: the caret at the end of the row over it, or in the first. */
  private emptyRowGone(row: number): void {
    const rows = cellsOf(this.text);
    const [first, last] = [rows[row][0].from, rows[row][rows[row].length - 1].to];
    if (rows.length < 2 || this.text.slice(first, last).trim()) return;
    super.edit(row ? { from: first - 1, to: last, insert: "" } : { from: 0, to: last + 1, insert: "" }, caretAt(row ? first - 1 : 0));
    this.came = this.comes();
  }

  command(c: Command, mac: boolean): void {
    // (all there is to select while a cell is written: what is in it - typed over, the other cells stay)
    if (c.kind === "selectAll") return this.goTo(this.cellAt(this.sel.head));
    this.deleting = c.kind !== "move" && c.kind !== "scroll" && isCaret(this.sel);
    try {
      super.command(c, mac);
    } finally {
      this.deleting = false;
    }
  }

  /** The words of a cell selected: typed, they are written over. */
  private goTo(c: CellSpan): void {
    this.moved({ anchor: c.from, head: c.to });
  }

  /** Tab, and Shift+Tab: the next cell, or the one before; from the last, the first of a row put in under it. */
  indent(dir: 1 | -1): boolean {
    const rows = cellsOf(this.text);
    const cells = rows.flat();
    const next = cells[cells.findIndex((c) => this.sel.head <= c.to) + dir];
    if (next) this.goTo(next);
    else if (dir > 0) {
      const end = this.text.length;
      super.edit({ from: end, to: end, insert: `\n${"\t".repeat(rows[0].length - 1)}` }, caretAt(end + 1), false);
    }
    return true;
  }

  /** Enter: the cell below; false in the last row, where there is none. */
  down(): boolean {
    const { row, column } = this.cellAt(this.sel.head);
    const below = cellsOf(this.text)[row + 1]?.[column];
    if (below) this.goTo(below);
    return !!below;
  }

  newLine(): void {
    this.replaceSelection(CELL_BREAK);
  }

  /** (a cell's lines are no list's) */
  toggleList(): void {}

  selectedText(): string {
    return super.selectedText().split(CELL_BREAK).join("\n");
  }

  protected vertical(at: number, lines: number): number {
    const p = this.layout?.places;
    const cell = p?.cells?.find((c) => at <= c.to);
    if (!p || !cell) return super.vertical(at, lines);
    const x = (this.goalX ??= p.at[at].x);
    const line = p.at[at].line + lines;
    const within = line >= p.at[cell.from].line && line <= p.at[cell.to].line;
    const next = within ? cell : p.cells!.find((c) => c.row === cell.row + lines && c.column === cell.column);
    if (!next) return lines < 0 ? cell.from : cell.to;
    return captionPlaceAt(p, { x, y: p.lines[within ? line : p.at[lines < 0 ? next.to : next.from].line].y });
  }

  layField(ta: HTMLTextAreaElement, start: number, end: number): void {
    super.layField(ta, start, end);
    // (a tab as wide as nothing there: the caret lies as far from its line's start as the letters before it are wide)
    const { head } = this.sel;
    const before = this.text.slice(Math.max(start, this.text.lastIndexOf("\n", head - 1) + 1), head).replace(/\t/g, "");
    ta.style.tabSize = "0";
    if (this.layout) ta.style.left = `${this.boxAt(head).x - this.layout.measure(before)}px`;
  }
}
