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
const MARKER = /^\s*(?:[-*•+]|\(?(?:\d+|[A-Za-z])[.)])\s+/;

/**
 * Two spaces or more, or a tab, between words - never after a sentence's end, where some write two: its stop, as Latin or Japanese
 * writes it, and what may close behind it, quotes, brackets and the marks of bold words - or a row drawn with bars.
 */
const LINED_UP = /(?<=\S)(?<![.!?:\u3002\uff0e\uff01\uff1f\uff1a]["'\u2019\u201d)\]\u300d\u300f\uff09*_]{0,3})(?:\t| {2})\s*\S|^\s*\|.*\|\s*$/;
const linedUp = (line: string) => LINED_UP.test(line.replace(MARKER, ""));

/** What a row drawn with bars begins with, while it comes. */
const ROW_BEGUN = /^\s*\|/;

/**
 * `text` in stretches, in turn. Columns matter between two lines of three backticks - neither of them is shown, and one not closed
 * yet holds what has come - and in two lines or more, one under the other, whose words are set apart by two spaces or more.
 *
 * `coming`, more of it is to come, and its last line may be begun only: it keeps the form of the line above it till it is whole, one
 * begun with a bar taken for a row, so that no line goes from one form to the other and back as its letters come.
 */
export function replyStretches(text: string, coming = false): Stretch[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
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
  // (whether the line above is one of a table's, or of lines set out alike)
  let above = false;
  lines.forEach((line, k) => {
    const whole = k < lines.length - 1 ? `${line}\n` : line;
    if (FENCE.test(line)) {
      fenced = !fenced;
      opened = fenced;
      above = false;
      return;
    }
    if (k === begun && FENCE_BEGUN.test(line)) return;
    if (fenced) {
      put(whole, true, true, opened);
      opened = false;
      return;
    }
    above = (k === begun && above) || (row(k) && (row(k - 1) || row(k + 1)));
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
