import { describe, expect, it } from "vitest";
import { rowsFilled, type SchemeRow } from "./schemeRows";

/** Steps 10 wide - an arrow and its compound - that stand one after another from `x`, 1 over and 2 under the line `y`; `n` of them. */
const steps = (x: number, y: number, n: number, [high, low] = [1, 2]) => Array.from({ length: n }, (_, i) => ({ before: 1, box: { x0: x + 11 * i, x1: x + 11 * i + 10, y0: y - low, y1: y + high } }));
/** A row whose steps begin at `x`, 11 apart, with a compound before them that begins at `start`. */
const row = (y: number, x: number, n: number, start?: number): SchemeRow => ({ y, x: start ?? x, steps: steps(x, y, n), top: y + 1, bottom: y - 2, start: start == null ? Infinity : y - 2 });
const at = (x: number, y: number) => ({ x: expect.closeTo(x, 9), y: expect.closeTo(y, 9) });

describe("a scheme's rows filled anew", () => {
  it("is nothing where the row still fits", () => {
    expect(rowsFilled([row(0, 5, 3, 0)], 37, 3, 1)).toBeNull();
  });
  it("puts what does not fit on a row opened under it, the arrow first, where the row starts", () => {
    // (three steps from 5: to 15, 26 and 37; the edge at 36, so the third goes: from 27 to 0, and its line 2 + 3 + 1 lower)
    expect(rowsFilled([row(0, 5, 3, 0)], 36, 3, 1)).toEqual({ steps: [[at(0, 0), at(0, 0), at(-27, -6)]], down: [expect.closeTo(6, 9)] });
  });
  it("opens as many rows as it takes, and keeps a step wider than the frame on a row of its own", () => {
    // (the edge at 8: each step past the first alone, though 10 wide)
    expect(rowsFilled([row(0, 5, 3, 0)], 8, 3, 1)).toEqual({ steps: [[at(0, 0), at(-16, -6), at(-27, -12)]], down: [expect.closeTo(12, 9)] });
  });
  it("leaves a row one arrow at the least, which the next is read from", () => {
    expect(rowsFilled([row(0, 5, 2, 0)], 14, 3, 1)!.steps[0]).toEqual([at(0, 0), at(-16, -6)]);
    // (where one stands before the step already, the step itself may go)
    expect(rowsFilled([row(0, 5, 2, 0)], 14, 3, 0)!.steps[0]).toEqual([at(-5, -6), at(-16, -12)]);
  });
  it("fills the row that goes on from it, that one the next, and leaves the rows under them as far apart", () => {
    // (the third of the first row goes before the second's one, which then begins at 10 + its gap of 1; both fit in 36; nothing under them moves)
    const three = [row(0, 5, 3, 0), row(-10, 0, 1), row(-20, 0, 2)];
    expect(rowsFilled(three, 36, 3, 1)).toEqual({ steps: [[at(0, 0), at(0, 0), at(-27, -10)], [at(11, 0)], [at(0, 0), at(0, 0)]], down: [0, 0, 0].map((v) => expect.closeTo(v, 9)) });
    // (the second full: its last goes on to the third's start, and the third's own past it, 11 on, the last of them to a row opened)
    const full = [row(0, 5, 3, 0), row(-10, 0, 3), row(-20, 0, 3)];
    expect(rowsFilled(full, 36, 3, 1)!.steps).toEqual([[at(0, 0), at(0, 0), at(-27, -10)], [at(11, 0), at(11, 0), at(-22, -10)], [at(11, 0), at(11, 0), at(-22, -6)]]);
    expect(rowsFilled(full, 36, 3, 1)!.down).toEqual([0, 0, 6].map((v) => expect.closeTo(v, 9)));
  });
  it("takes a row down by what it grows, and what lies under it too", () => {
    // (a step 4 high and 5 deep goes on to a row 1 high and 2 deep: that row 3 lower, what is under it 3 more)
    const tall = [{ ...row(0, 5, 3, 0), steps: [...steps(5, 0, 2), ...steps(27, 0, 1, [4, 5])], bottom: -5 }, row(-20, 0, 1), row(-40, 0, 1)];
    expect(rowsFilled(tall, 36, 3, 1)).toEqual({ steps: [[at(0, 0), at(0, 0), at(-27, -23)], [at(11, -3)], [at(0, -6)]], down: [0, 6, 6].map((v) => expect.closeTo(v, 9)) });
  });
});
