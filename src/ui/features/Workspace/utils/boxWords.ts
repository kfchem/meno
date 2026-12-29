/** What the letters in a box of a PDF's page say, and how they are set. */
import type { Box } from "../../../../lib/figure/drawn";
import type { PageText } from "../../../../lib/pdf/text";
import type { Blanks } from "./pageStructures";

/** Whether a box of a page holds one of its letters: one with a box, its middle within. */
function letterIn(t: Pick<PageText, "boxes">, i: number, box: Box): boolean {
  const [a, b, c, d] = [t.boxes[i * 4], t.boxes[i * 4 + 1], t.boxes[i * 4 + 2], t.boxes[i * 4 + 3]];
  return c > a && (a + c) / 2 >= box[0] && (a + c) / 2 <= box[2] && (b + d) / 2 >= box[1] && (b + d) / 2 <= box[3];
}

/** The words a box of a page holds, as its letters say. */
export function wordsInBox(t: Pick<PageText, "codes" | "boxes"> | null, box: Box): string {
  if (!t) return "";
  let out = "";
  for (let i = 0; i < t.codes.length; i++) if (letterIn(t, i, box)) out += String.fromCodePoint(t.codes[i]);
  return out.replace(/\s+/g, " ").trim();
}

/** Whether the first, and the last, of the letters a box of a page holds is a blank - as `wordsInBox` holds them, before it leaves those out. */
export function blanksInBox(t: Pick<PageText, "codes" | "boxes"> | null, box: Box): Blanks {
  const held: number[] = [];
  if (t) for (let i = 0; i < t.codes.length; i++) if (letterIn(t, i, box)) held.push(t.codes[i]);
  const blank = (code: number | undefined) => code != null && /\s/.test(String.fromCodePoint(code));
  return { before: blank(held[0]), after: blank(held[held.length - 1]) };
}

/** Whether the letters a box of a page holds are set bold - every one with a box, and one at least - as their font says. */
export function boldInBox(t: Pick<PageText, "codes" | "boxes" | "bold"> | null, box: Box): boolean {
  if (!t?.bold) return false;
  let any = false;
  for (let i = 0; i < t.codes.length; i++) {
    if (!letterIn(t, i, box)) continue;
    if (!t.bold[i]) return false;
    any = true;
  }
  return any;
}
