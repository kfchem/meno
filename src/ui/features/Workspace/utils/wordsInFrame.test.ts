import { describe, expect, it } from "vitest";
import { wholeInFrame, wordsInFrame } from "./wordsInFrame";

const frame = { x0: 0, y0: 0, x1: 20, y1: 10 };
const st = { conversations: [frame] };

describe("words written in a conversation's frame", () => {
  it("stand where they are written while they fit there, and else inside, the gap from the side they come to", () => {
    const at = { x: 17, y: 5 };
    expect(wordsInFrame(st, at, { w: 2, h: 1 }, 0.5)).toBe(at);
    expect(wordsInFrame(st, at, { w: 4, h: 1 }, 0.5)).toEqual({ x: 15.5, y: 5 });
    expect(wordsInFrame(st, { x: 1, y: 9.5 }, { w: 4, h: 1 }, 0.5)).toEqual({ x: 4.5, y: 8.5 });
    // (grown a little, moved a little: no jump)
    expect(wordsInFrame(st, at, { w: 4.01, h: 1 }, 0.5).x).toBeCloseTo(15.49, 9);
  });
  it("written wider than the frame lie across it about where they were written, their height inside it still", () => {
    expect(wordsInFrame(st, { x: 17, y: 9.5 }, { w: 12, h: 1 }, 0.5)).toEqual({ x: 17, y: 8.5 });
  });
  it("beside a frame, or in a conversation of the whole page, stay where they are written", () => {
    const beside = { x: 21, y: 5 };
    expect(wordsInFrame(st, beside, { w: 4, h: 1 }, 0.5)).toBe(beside);
    expect(wordsInFrame({ conversations: [{ ...frame, wholePage: true }] }, { x: 17, y: 5 }, { w: 4, h: 1 }, 0.5)).toEqual({ x: 17, y: 5 });
  });
  it("are whole in it, over its side, or in none", () => {
    expect([{ x0: 1, y0: 1, x1: 5, y1: 2 }, { x0: 15, y0: 1, x1: 21, y1: 2 }, { x0: 30, y0: 1, x1: 40, y1: 2 }].map((b) => wholeInFrame(st, b))).toEqual([true, false, true]);
  });
});
