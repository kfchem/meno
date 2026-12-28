/**
 * The order things on a PDF's pages are read in (docs/PDF.md, *A PDF's compounds as a set*): by page, then row by row down it, and along
 * each row from the left. Two are of one row where they share most of the height of the less tall one, whichever begins higher: compounds drawn
 * side by side seldom begin at just one height. The one rule for a set on the page, its table, and a PDF's numbers wherever they are listed.
 * Pure.
 */
import type { Box } from "../../../../lib/pdf/figures";

/** A place on a PDF's page: the page, from 0, and the box there in points, from the page's top left. */
export type OnPage = { page: number; box: Readonly<Box> };

/** Whether two boxes are of one row: over more than half the height of the less tall one, both are there. */
const oneRow = (a: Readonly<Box>, b: Readonly<Box>): boolean => Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > Math.min(a[3] - a[1], b[3] - b[1]) / 2;

/** Whether `a` is read before `b`: further left in their row, or in a row above. */
const before = (a: Readonly<Box>, b: Readonly<Box>): boolean => {
  const [across, down] = [a[0] - b[0], a[1] - b[1]];
  return oneRow(a, b) ? across < 0 || (across === 0 && down < 0) : down < 0 || (down === 0 && across < 0);
};

/** `items` in the order they are read in, by where each is (`at`): those of one place in the order given. */
export function downAndAcross<T>(items: readonly T[], at: (item: T) => OnPage): T[] {
  const pages = new Map<number, { item: T; box: Readonly<Box> }[]>();
  for (const item of items) {
    const { page, box } = at(item);
    pages.set(page, [...(pages.get(page) ?? []), { item, box }]);
  }
  return [...pages.keys()].sort((a, b) => a - b).flatMap((page) => {
    const left = pages.get(page)!.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
    const out: T[] = [];
    while (left.length) {
      // (the highest that none left is read before - or, where each is after another, a tall one between two of its row, the highest)
      const next = left.findIndex((a) => !left.some((b) => b !== a && before(b.box, a.box)));
      out.push(left.splice(Math.max(0, next), 1)[0].item);
    }
    return out;
  });
}
