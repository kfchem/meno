/**
 * Looking for words in a text shown in the column (docs/WORKSPACE.md,
 * *Texts*): without regard to case, what is asked read as a PDF's search
 * reads it (lib/pdf/text `searchOf`) - its runs of space one, and a space in
 * it matching any run of white space, a line's end with it.
 */
import { searchOf } from "../pdf/text";

let kept: { text: string; q: string; found: [number, number][] } | null = null;

/** Where `text` holds what is asked: each place's start and end, in order. The last asked kept: the column draws and counts by it. */
export function findInText(text: string, q: string): [number, number][] {
  if (kept && kept.text === text && kept.q === q) return kept.found;
  const want = searchOf(q);
  const found: [number, number][] = [];
  if (want) {
    const words = want.split(" ").map((w) => w.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"));
    const re = new RegExp(words.join("\\s+"), "giu");
    for (let m = re.exec(text); m; m = re.exec(text)) {
      found.push([m.index, m.index + m[0].length]);
      // (places that overlap found too, as in a PDF)
      re.lastIndex = m.index + (text.codePointAt(m.index)! > 0xffff ? 2 : 1);
    }
  }
  kept = { text, q, found };
  return found;
}

/** The first of the places that reaches past `from`, by its number - their count, where none does. */
export function firstFrom(found: readonly [number, number][], from: number): number {
  let lo = 0;
  let hi = found.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (found[mid][1] <= from) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** What is said of the places found: which of how many, *None* where something is asked and there is none. */
export const foundSaid = (count: number, now: number, asked: string) => (count ? `${now + 1} of ${count}` : asked.trim() ? "None" : "");
