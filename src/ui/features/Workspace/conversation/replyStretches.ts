/**
 * A model's reply in stretches, as the card and the column both write it
 * (docs/CONVERSATIONS.md, *The Conversation object*): its prose, and the
 * lines whose columns matter - a file's text, a table of numbers - which
 * are set in a face whose letters are all as wide, their spaces kept.
 */

/** One stretch: its lines as they came, each with its line end; whether its columns matter; and whether two lines of backticks held it. */
export type Stretch = { text: string; columns: boolean; fenced: boolean };

/** A line that opens or closes what is written as it is: three backticks, and what may follow them. */
const FENCE = /^\s*```/;

/** What a list item begins with: its spaces are none of a column's. */
const MARKER = /^\s*(?:[-*•+]|\d+[.)])\s+/;

/** Two spaces or more, or a tab, between words - never after a sentence's end, where some write two - or a row drawn with bars. */
const LINED_UP = /(?<=\S)(?<![.!?:]["'\u2019\u201d)\]]?)(?:\t| {2})\s*\S|^\s*\|.*\|\s*$/;
const linedUp = (line: string) => LINED_UP.test(line.replace(MARKER, ""));

/**
 * `text` in stretches, in turn. Columns matter between two lines of three backticks - neither of them is shown, and one not closed
 * yet holds what has come - and in two lines or more, one under the other, whose words are set apart by two spaces or more.
 */
export function replyStretches(text: string): Stretch[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: Stretch[] = [];
  const put = (line: string, columns: boolean, fenced: boolean, anew = false) => {
    const last = out[out.length - 1];
    if (last && !anew && last.columns === columns && last.fenced === fenced) last.text += line;
    else out.push({ text: line, columns, fenced });
  };
  let fenced = false;
  let opened = false;
  lines.forEach((line, k) => {
    const whole = k < lines.length - 1 ? `${line}\n` : line;
    if (FENCE.test(line)) {
      fenced = !fenced;
      opened = fenced;
      return;
    }
    if (fenced) {
      put(whole, true, true, opened);
      opened = false;
      return;
    }
    const beside = (at: number) => at >= 0 && at < lines.length && linedUp(lines[at]);
    // (what follows the last line end is no line, where there is nothing)
    if (whole) put(whole, linedUp(line) && (beside(k - 1) || beside(k + 1)), false);
  });
  return out;
}

/** A line whose columns matter with its tabs written out as spaces, to the next eighth place: for what draws a line letter by letter. */
export function tabsOut(line: string): string {
  let out = "";
  for (const ch of line) out += ch === "\t" ? " ".repeat(8 - (out.length % 8)) : ch;
  return out;
}
