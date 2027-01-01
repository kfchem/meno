/**
 * A step's line names what it set aside or did not compare by count and
 * why, in parentheses after the count: "3 set aside (2: stereo open;
 * 1: too many)". `whyCounted` writes those parentheses, for every step
 * that says them; `countsOnly` takes them out again, for a card too narrow
 * for the whole line (pageGl/cardFace `cardLines`), the tip saying it whole.
 * Where all that failed failed for one reason, "2 of 3 failed (2: refused:
 * <reason>)", `reasonCut` cuts that reason alone, before the counts are left.
 * One grammar, one owner: a line whose parentheses were not written here
 * is left as it is, and its card cuts it with an ellipsis as before.
 */

/** Each why with its count, "n: why", in parentheses. A why holds no parenthesis or semicolon. */
export function whyCounted(kinds: Iterable<readonly [why: string, count: number]>): string {
  return `(${[...kinds].map(([why, n]) => `${n}: ${why}`).join("; ")})`;
}

const WHYS_IN_PARENTHESES = / \(\d+: [^();]+(?:; \d+: [^();]+)*\)/g;

/** The line without its whys in parentheses: its counts only. */
export const countsOnly = (line: string): string => line.replace(WHYS_IN_PARENTHESES, "");

/** All that failed of one kind and for one reason (workflow/failures `failuresSaid`): what stands before the reason, the reason - its own parentheses with it -, to the end of that part of the line. */
const ONE_REASON = /\b(\d+) of \d+ failed \(\1: [^();:]+(: (.+?))\)(?= \u00b7 |$)/;

/**
 * The line, whole where it `fits` or gives no one reason all that failed failed for; else that reason cut, an ellipsis at its end,
 * to as much of it as fits - the kind alone where none of it does.
 */
export function reasonCut(line: string, fits: (line: string) => boolean): string {
  const m = fits(line) ? null : ONE_REASON.exec(line);
  if (!m) return line;
  const to = m.index + m[0].length - 1;
  const from = to - m[2].length;
  const letters = [...m[3]];
  const cut = (n: number) => `${line.slice(0, from)}${n ? `: ${letters.slice(0, n).join("").trimEnd()}\u2026` : ""}${line.slice(to)}`;
  let lo = 0;
  let hi = letters.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(cut(mid))) lo = mid;
    else hi = mid - 1;
  }
  return cut(lo);
}

/** What stands before the names of what a check found, in a step's line: the card gives such a line the room to be read (pageGl/cardFace `cardLines`). */
export const LEFT_WITH = "left in the set: ";
