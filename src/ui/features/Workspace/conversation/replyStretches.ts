/**
 * A model's reply in stretches, as the card and the column both write it
 * (docs/CONVERSATIONS.md, *The Conversation object*): its prose, and the
 * lines whose columns matter - a file's text, a table of numbers - which
 * are set in a face whose letters are all as wide, their spaces kept.
 */

/** One stretch: its lines as they came, each with its line end; whether its columns matter; and whether two lines of backticks held it. */
export type Stretch = { text: string; columns: boolean; fenced: boolean };

/**
 * A line that opens or closes what is written as it is: three backticks or more, and what may follow them - none of it a backtick, or
 * the line is words in code ("```CCO``` is ethanol"), shown as any other.
 */
const FENCE = /^\s*`{3,}[^`]*$/;

/** What may be such a line's beginning, while it comes. */
const FENCE_BEGUN = /^\s*`{1,2}$/;

/** What a list item begins with: its spaces are none of a column's. */
const MARKER = /^\s*(?:[-*•+\u30fb]|[(\uff08]?(?:[\d\uff10-\uff19]+|[A-Za-z])[.)\uff0e\uff09])\s+/;

/**
 * Two spaces or more, a tab or a full-width blank, between words - never after a sentence's end, where some write two: its stop, as Latin or Japanese
 * writes it, and what may close behind it, quotes, brackets and the marks of bold words - or a row drawn with bars.
 */
const LINED_UP = /(?<=\S)(?<![.!?:\u3002\uff0e\uff01\uff1f\uff1a]["'\u2019\u201d)\]\u300d\u300f\uff09*_]{0,3})(?:\t|\u3000| {2})\s*\S|^\s*\|.*\|\s*$/;
const linedUp = (line: string) => LINED_UP.test(line.replace(MARKER, ""));

/** What a row drawn with bars begins with, while it comes. */
const ROW_BEGUN = /^\s*\|/;

/** The line of hyphens under a table's head, a bar between its columns at least: what makes a table of lines with no bar at their ends (GFM 4.10). */
const RULE = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?$/;

/** How many columns a table's line has: its bars between them, one written as a letter ("\\|") not among them. */
const columnsOf = (line: string) => line.trim().replace(/\\\|/g, "").replace(/^\||\|$/g, "").split("|").length;

/**
 * `text` in stretches, in turn. Columns matter between two lines of three backticks - neither of them is shown, and one not closed
 * yet holds what has come -, in two lines or more, one under the other, whose words are set apart by two spaces or more, and in a
 * table's: its head, the line of hyphens under it, and each line with a bar from there on.
 *
 * `coming`, more of it is to come, and its last line may be begun only: it keeps the form of the line above it till it is whole, one
 * begun with a bar taken for a row, so that no line goes from one form to the other and back as its letters come.
 *
 * `before`, what came before `text` and is not shown, of which `text`'s first line says so: read for what it leaves open - lines
 * between backticks, a table -, and none of it given.
 */
export function replyStretches(text: string, coming = false, before = ""): Stretch[] {
  const linesOf = (t: string) => t.replace(/\r\n?/g, "\n").split("\n");
  const unseen = before ? linesOf(before.replace(/\r?\n$/, "")) : [];
  const lines = [...unseen, ...linesOf(text)];
  const begun = coming ? lines.length - 1 : -1;
  const row = (at: number) => at >= 0 && at < lines.length && (linedUp(lines[at]) || (at === begun && ROW_BEGUN.test(lines[at])));
  const out: Stretch[] = [];
  const put = (line: string, columns: boolean, fenced: boolean, anew = false) => {
    const last = out[out.length - 1];
    if (last && !anew && last.columns === columns && last.fenced === fenced) last.text += line;
    else out.push({ text: line, columns, fenced });
  };
  let fenced = false;
  let opened = false;
  // (whether the line above is one of a table's, or of lines set out alike; and whether it is one of a table's under its line of hyphens)
  let above = false;
  let table = false;
  const heads = (k: number) => k + 1 < lines.length && k + 1 !== begun && RULE.test(lines[k + 1].trim()) && columnsOf(lines[k]) === columnsOf(lines[k + 1]);
  lines.forEach((line, k) => {
    const whole = k < lines.length - 1 ? `${line}\n` : line;
    if (unseen.length && k === unseen.length) return put(whole, false, false);
    if (FENCE.test(line)) {
      fenced = !fenced;
      opened = fenced;
      above = table = false;
      return;
    }
    if (k === begun && FENCE_BEGUN.test(line)) return;
    if (fenced) {
      if (k >= unseen.length) put(whole, true, true, opened);
      opened = false;
      return;
    }
    table = table ? line.includes("|") : heads(k);
    above = (k === begun && above) || table || (row(k) && (row(k - 1) || row(k + 1)));
    if (k < unseen.length) return;
    // (what follows the last line end is no line, where there is nothing)
    if (whole) put(whole, above, false);
  });
  return out;
}

/** A line whose columns matter with its tabs written out as spaces, to the next eighth place: for what draws a line letter by letter. */
export function tabsOut(line: string): string {
  let out = "";
  for (const ch of line) out += ch === "\t" ? " ".repeat(8 - (out.length % 8)) : ch;
  return out;
}
