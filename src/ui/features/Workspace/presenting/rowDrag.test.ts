import { describe, expect, it } from "vitest";
import { movesOn, placeAmong } from "./rowDrag";

describe("a row dragged in a list", () => {
  // (four others, 40 px each, from 100)
  const others = [0, 1, 2, 3].map((i) => ({ top: 100 + 40 * i, bottom: 140 + 40 * i }));

  it("goes after each row whose middle it is past, and to either end beyond them all", () => {
    expect([90, 119, 121, 170, 239, 241, 900].map((y) => placeAmong(others, y))).toEqual([0, 0, 1, 2, 3, 4, 4]);
    expect(placeAmong([], 50)).toBe(0);
  });

  it("moves the list on near its ends, the faster the nearer, up at the top and down at the foot, and nowhere between", () => {
    const list = { top: 100, bottom: 500 };
    expect([132, 300, 468].map((y) => movesOn(list, y) || 0)).toEqual([0, 0, 0]);
    expect([116, 100, -400].map((y) => movesOn(list, y))).toEqual([-7, -14, -14]);
    expect([484, 500, 900].map((y) => movesOn(list, y))).toEqual([7, 14, 14]);
  });
});
