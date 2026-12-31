import { chargeWritten } from "./chargeWritten";

/**
 * How much a formula writes out by its counts. A label is read by writing out what it counts, each as often as it says, so a count of a
 * hundred thousand waters held the page, or was no array the engine could make. No compound a chemist writes by a formula has so many: a
 * text that counts more than `WRITTEN_OUT_MOST` atoms and groups in all is not read (docs/EDITOR-2D.md, *A label's counts*).
 */

/**
 * The most atoms and groups a formula may count in all: past the largest written by one - a polyoxotungstate's [P8W48O184]40-, 240 atoms -,
 * and written out in a moment.
 */
export const WRITTEN_OUT_MOST = 500;

/** A bracket opened; one closed, with its count; a figure that counts what is written straight behind it (7H2O, 2Cl-); a word with its count; what stands between two parts. */
const TOKEN = /[[(]|[\])](\d*)|(?<![\d\p{L}\])-])(\d+)(?=[\p{Lu}[(])|\p{Lu}\p{Ll}*(\d*)|([\s\u00b7\u2022\u2219.])/gu;

/**
 * The first count by which `text` counts more than `WRITTEN_OUT_MOST` atoms and groups in all, a count behind a bracket as often as what
 * the bracket holds: its figures, and where they are. A charge's figure counts nothing. Null of any other text. Read by the figures alone, and once through: nothing is
 * written out.
 */
export function countPastMost(text: string): { figures: string; at: number } | null {
  // (no two figures count so many)
  if ((text.match(/\d/g) ?? []).length < 3) return null;
  // (in each bracket open, the outermost first: what is counted so far, and how often the part being read is there, by the figure before it)
  const open: { held: number; times: number; by?: { figures: string; at: number } }[] = [{ held: 0, times: 1 }];
  for (const m of (chargeWritten(text)?.body ?? text).matchAll(TOKEN)) {
    let here = open[open.length - 1];
    const [behindBracket, before, behindWord, apart] = m.slice(1) as (string | undefined)[];
    if (before !== undefined) open[open.length - 1] = { ...here, times: Number(before), by: { figures: before, at: m.index } };
    else if (apart !== undefined) open[open.length - 1] = { held: here.held, times: 1 };
    else if (m[0] === "[" || m[0] === "(") open.push({ held: 0, times: 1 });
    else {
      const closes = behindBracket !== undefined;
      // (a bracket closed that was never opened is a slip's)
      if (closes && open.length === 1) continue;
      const one = closes ? open.pop()!.held : 1;
      here = open[open.length - 1];
      const figures = (closes ? behindBracket : behindWord) ?? "";
      here.held += one * Number(figures || 1) * here.times;
      if (here.held <= WRITTEN_OUT_MOST) continue;
      if (here.by) return here.by;
      if (figures) return { figures, at: m.index + m[0].length - figures.length };
    }
  }
  return null;
}
