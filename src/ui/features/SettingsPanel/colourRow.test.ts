import { describe, expect, it } from "vitest";
import { SWATCH, SWATCH_GAP, carried, swatchMotion } from "./colourRow";

const keys = (list: { key: number }[]) => list.map((k) => k.key);

describe("a set's colours as one comes or goes", () => {
  it("only the colour added comes, and only the one taken out goes", () => {
    const first = carried([], ["#a", "#b", "#c"]);
    expect(keys(first)).toEqual([0, 1, 2]);
    expect(keys(carried(first, ["#a", "#c"]))).toEqual([0, 2]);
    expect(keys(carried(first, ["#a", "#b", "#c", "#d"]))).toEqual([0, 1, 2, 3]);
    // (changed where it was, and moved along: none comes or goes)
    expect(keys(carried(first, ["#a", "#x", "#c"]))).toEqual([0, 1, 2]);
    expect(keys(carried(first, ["#c", "#a", "#b"]))).toEqual([2, 0, 1]);
  });

  it("takes no room as it sets out and as it ends, so that the plus slides; at once where less motion is asked for", () => {
    const m = swatchMotion(false);
    for (const end of [m.initial, m.exit]) expect(end.width + end.marginRight + SWATCH_GAP).toBe(0);
    expect(m.animate.width).toBe(SWATCH);
    expect(swatchMotion(true).transition).toEqual({ duration: 0 });
    expect(swatchMotion(true).exit.transition).toEqual({ duration: 0 });
  });
});
