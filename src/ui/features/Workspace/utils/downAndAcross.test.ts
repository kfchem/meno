/** The order things on a PDF's pages are read in (./downAndAcross): by page, row by row, each row from the left, however evenly it is drawn. */
import { describe, expect, it } from "vitest";
import type { Box } from "../../../../lib/pdf/figures";
import { downAndAcross } from "./downAndAcross";

/** The order of things named by a letter, each a page and a box: in every order they may be given in. */
const orders = (of: Record<string, [number, ...Box]>): string[] => {
  const all = (left: string[]): string[][] => (left.length ? left.flatMap((x) => all(left.filter((y) => y !== x)).map((r) => [x, ...r])) : [[]]);
  return [...new Set(all(Object.keys(of)).map((names) => downAndAcross(names, (n) => ({ page: of[n][0], box: of[n].slice(1) as unknown as Box })).join("")))];
};

describe("the order of drawings on a PDF's pages", () => {
  it("takes two side by side from the left, whichever begins higher, and one under another after it", () => {
    expect(orders({ a: [0, 10, 104, 60, 150], b: [0, 80, 100, 130, 149] })).toEqual(["ab"]);
    expect(orders({ a: [0, 80, 100, 130, 149], b: [0, 10, 151, 60, 190] })).toEqual(["ab"]);
    // (half their height shared is not most of it)
    expect(orders({ a: [0, 80, 100, 130, 140], b: [0, 10, 120, 60, 160] })).toEqual(["ab"]);
  });

  it("goes by page first, and row by row", () => {
    expect(orders({ e: [2, 0, 0, 9, 9], c: [1, 10, 203, 60, 240], d: [1, 80, 200, 130, 240], a: [1, 10, 105, 60, 150], b: [1, 80, 100, 130, 150] })).toEqual(["abcde"]);
  });

  it("takes a small one level with a tall one as of its row, and small ones over each other beside it downwards", () => {
    expect(orders({ a: [0, 10, 140, 30, 160], b: [0, 50, 100, 130, 200] })).toEqual(["ab"]);
    expect(orders({ a: [0, 10, 100, 60, 200], b: [0, 82, 100, 130, 140], c: [0, 80, 160, 130, 200] })).toEqual(["abc"]);
    expect(orders({ a: [0, 12, 100, 60, 140], b: [0, 10, 160, 60, 200], c: [0, 80, 100, 130, 200] })).toEqual(["abc"]);
  });

  it("gives each once where a tall one stands between two of its row, the right one higher than the left", () => {
    const [order, ...others] = orders({ a: [0, 10, 170, 40, 200], b: [0, 50, 100, 90, 200], c: [0, 100, 100, 130, 130] });
    expect(others).toEqual([]);
    expect([...order].sort()).toEqual(["a", "b", "c"]);
  });

  it("keeps those of one place in the order given", () => {
    const at: Box = [0, 0, 9, 9];
    expect(downAndAcross(["y", "x"], () => ({ page: 0, box: at }))).toEqual(["y", "x"]);
    expect(downAndAcross([], () => ({ page: 0, box: at }))).toEqual([]);
  });
});
