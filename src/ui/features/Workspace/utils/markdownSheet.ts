/** A Markdown text's sheet on the page, laid out formatted (./textSheets, whose rooms and sizes it takes). */
import { POINT } from "../../../../lib/pdf/layout";
import { readMarkdown } from "../../../../lib/text/markdown";
import { layOut, PAD_FOOT, PAD_X } from "../../TextEditor/markdownLayout";
import { measureText } from "../../TextEditor/markdownType";
import { linesOf, SHEET_LEAST_LINES, SHEET_LETTER, SHEET_LINE_PT, SHEET_MOST_COLS, SHEET_MOST_LINES, SHEET_PAD_PT, SHEET_PT_PER_PX, SHEET_TYPE_PT, type TextSheet } from "./textSheets";

/** How wide a Markdown text is laid out for its sheet, in the column's pixels: a sheet's 80 letters, and its margins. */
export const SHEET_MD_PX = Math.round((SHEET_MOST_COLS * SHEET_LETTER * SHEET_TYPE_PT) / SHEET_PT_PER_PX) + 2 * PAD_X;

/** A Markdown text's sheet: its first rows formatted, as many as a sheet's 40 lines' height holds - never fewer than a few lines' room. */
export function markdownSheet(text: string): TextSheet {
  const most = (SHEET_MOST_LINES * SHEET_LINE_PT + 2 * SHEET_PAD_PT) / SHEET_PT_PER_PX;
  // (its first blocks alone, as many as fill it: a long text's sheet laid out as quickly as a short one's)
  const blocks = readMarkdown(text).blocks;
  let laid = layOut(blocks.slice(0, 8), SHEET_MD_PX, measureText);
  for (let n = 16; laid.height < most && n / 2 < blocks.length; n *= 2) laid = layOut(blocks.slice(0, n), SHEET_MD_PX, measureText);
  const least = (SHEET_LEAST_LINES * SHEET_LINE_PT + 2 * SHEET_PAD_PT) / SHEET_PT_PER_PX;
  // (the rows that fit - and where some do not, those that fit over a line left for saying so)
  const line = SHEET_LINE_PT / SHEET_PT_PER_PX;
  const fit = (room: number) => {
    let n = 0;
    let at = 0;
    for (const r of laid.rows) {
      if (r.y + r.h > room) break;
      n++;
      at = r.y + r.h;
    }
    return { n, at };
  };
  let { n: rows, at: foot } = fit(most - PAD_FOOT);
  const goesOn = rows < laid.rows.length;
  if (goesOn) ({ n: rows, at: foot } = fit(most - PAD_FOOT - line));
  const scale = SHEET_PT_PER_PX * POINT;
  // (where the first row it does not show begins in the text written: its first words', a table's row's too)
  const next = laid.rows[rows];
  const words = next?.pieces.map((p) => p.src).filter((at) => at >= 0) ?? [];
  const more = next ? (words.length ? Math.min(...words) : next.src) : undefined;
  const h = goesOn ? foot + line + PAD_FOOT : Math.max(least, Math.min(laid.height, foot + PAD_FOOT));
  const rest = more != null ? { lines: linesOf(text) - text.slice(0, more).split("\n").length + 1, x: PAD_X * scale, y: (foot + line / 2) * scale } : undefined;
  return { w: SHEET_MD_PX * scale, h: h * scale, lines: [], cols: SHEET_MOST_COLS, md: { laid, rows, scale }, ...(more != null ? { more, rest } : {}) };
}
