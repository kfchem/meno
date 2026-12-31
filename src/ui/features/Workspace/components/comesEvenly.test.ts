import { describe, expect, it } from "vitest";
import { DURATION } from "../../../theme/motion";
import { presenceAt } from "../pageGl/presence";
import { comingOpacity } from "./labelFade";
import { gripStep, lit, unlit } from "./ringTiming";

/** The share of its whole change something takes in each frame of 60 a second, `at` telling how strong it is by the time gone by. */
const shares = (at: (s: number) => number, seconds: number) => Array.from({ length: Math.ceil(seconds * 60) }, (_, k) => at((k + 1) / 60) - at(k / 60));

describe("what comes into view by a fade of its own", () => {
  it.each([
    ["a number, R or S, a word by a bond", (s: number) => comingOpacity(s / DURATION.base)],
    ["a card or a frame drawn on the page", (s: number) => presenceAt({ item: 0, born: 0 }, s * 1000)],
  ])("%s: the same share in each frame, seen in the first", (_, at) => {
    const by = shares(at, DURATION.base);
    expect(by[0]).toBeCloseTo(1 / 60 / DURATION.base, 6);
    expect(Math.max(...by)).toBeLessThan(0.11);
    expect(at(DURATION.base)).toBe(1);
  });

  it("an arrow's handles go out by the same share in each frame, and are whole in reach as they stand", () => {
    const l = lit();
    const by: number[] = [];
    for (let k = 0; k < 8; k++) {
      const was = l.s;
      gripStep(l, false, 1 / 60);
      by.push(was - l.s);
    }
    expect(Math.max(...by)).toBeLessThan(0.15);
    expect(l).toEqual(unlit());
    for (let k = 0; k < 20; k++) gripStep(l, true, 1 / 60);
    expect(l).toEqual(lit());
  });
});
