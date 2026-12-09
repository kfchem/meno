import { describe, expect, it } from "vitest";
import { PAGE_PX } from "../utils/pageScale";
import { partedValues, valueAt, valueChipDrawn, valueChipSize, valuesPlaced } from "./valueChip";

describe("a measurement's value on a molecule in 3D, as its chip", () => {
  it("is as wide as its words in Plex at 11 page pixels, 6 either side and its 1 px line, and 20 high: its line 18 and that line round it", () => {
    // ("1.000": four digits of 600 and a full stop of 272, in thousandths of the size - Plex's own advances)
    const { w, h } = valueChipSize("1.000");
    expect(w).toBeCloseTo(((4 * 600 + 272) * 11) / 1000 + 14, 9);
    expect(h).toBe(20);
  });

  it("is a white box, 90 % opaque, round at its ends, its hairline round it, and its words in the middle of its line", () => {
    const { boxes, text } = valueChipDrawn({ key: "v", x: 1, y: 2, text: "1.000" });
    const w = valueChipSize("1.000").w;
    const chip = boxes[boxes.length - 1];
    expect(chip).toMatchObject({ key: "v", radiusPx: 10, fill: "#ffffff", fillAlpha: 0.9, line: { widthPx: 1, color: "#d1d9e0" } });
    expect(chip.x0).toBeCloseTo(1 - (w / 2) * PAGE_PX, 9);
    expect(chip.x1).toBeCloseTo(1 + (w / 2) * PAGE_PX, 9);
    expect(chip.y0).toBeCloseTo(2 - 10 * PAGE_PX, 9);
    expect(chip.y1).toBeCloseTo(2 + 10 * PAGE_PX, 9);
    // (its two soft shadows, as shadow-sm: 3 px blurred 1 px down, and under it one a pixel smaller, 2 px blurred)
    expect(chip.shadow).toMatchObject({ blurPx: 3, offsetYPx: 1, alpha: 0.1 });
    expect(boxes[0]).toMatchObject({ radiusPx: 9, shadow: { blurPx: 2, offsetYPx: 1, alpha: 0.1 } });
    expect(boxes[0].fill).toBeUndefined();
    expect(boxes[0].x1 - boxes[0].x0).toBeCloseTo((w - 2) * PAGE_PX, 9);
    // (its words: in the middle across, their baseline where an 18 px line of 11 px Plex has it - 1.85 of half its
    // leading and the font's ascent, 1.025 of its size, down from the line's top, a pixel under the chip's - 4.125 px
    // below its middle)
    expect(text).toMatchObject({ x: 1, anchor: "middle", text: "1.000", sizePx: 11, color: "#1f2328" });
    expect(text.y).toBeCloseTo(2 - 4.125 * PAGE_PX, 9);
  });

  it("has its line lit in the highlight's blue as it is pointed at, going over to it in sRGB, as CSS does", () => {
    const line = (lit: number) => valueChipDrawn({ key: "v", x: 0, y: 0, text: "1", lit }).boxes[1].line!.color;
    expect(line(0)).toBe("#d1d9e0");
    expect(line(1)).toBe("#1e90ff");
    // (half way: each of red, green and blue half way from #d1d9e0 to #1e90ff, rounded)
    expect(line(0.5)).toBe("#78b5f0");
  });

  it("stands on its point where nothing is in its way, at every zoom alike", () => {
    const at = valueAt({ x: 50, y: 40 }, [{ x: 0, y: 40 }, { x: 100, y: 40 }], "1.000", 1);
    expect(valuesPlaced([at], 1)[0].at).toEqual({ x: 50, y: 40 });
  });

  it("goes off a distance square to its line - a quarter turn clockwise on the screen from its first atom to its second - and off an angle out from its atoms", () => {
    // (y down: from the left atom to the right, down)
    expect(valueAt({ x: 50, y: 40 }, [{ x: 0, y: 40 }, { x: 100, y: 40 }], "1", 1).way).toEqual({ x: 0, y: 100 });
    // (an angle at the middle atom: out from the three atoms' middle)
    expect(valueAt({ x: 15, y: 15 }, [{ x: 30, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 30 }], "90.0°", 1).way).toEqual({ x: 5, y: 5 });
    // (on that middle: up the screen)
    expect(valueAt({ x: 10, y: 10 }, [{ x: 30, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 30 }], "90.0°", 1).way).toEqual({ x: 0, y: -1 });
    // (half its chip, `page` screen pixels to a page pixel)
    expect(valueAt({ x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }], "1.000", 2).half).toEqual({ x: valueChipSize("1.000").w, y: 20 });
  });

  it("is put where the canvas puts it at any zoom: zoomed in twice as far, every place twice as far from the first", () => {
    const own = (y: number) => [{ x: 0, y }, { x: 100, y }];
    const placed = (k: number) =>
      valuesPlaced(
        [valueAt({ x: 50 * k, y: 40 * k }, own(40).map((p) => ({ x: p.x * k, y: p.y * k })), "1.000", k), valueAt({ x: 55 * k, y: 42 * k }, own(42).map((p) => ({ x: p.x * k, y: p.y * k })), "2.000", k)],
        k,
      );
    const one = placed(1);
    const two = placed(2);
    // (the second ran into the first: moved off it)
    expect(one[1].at).not.toEqual({ x: 55, y: 42 });
    two.forEach((p, i) => {
      expect(p.at.x).toBeCloseTo(2 * one[i].at.x, 9);
      expect(p.at.y).toBeCloseTo(2 * one[i].at.y, 9);
    });
  });
});

describe("values that fall on one another", () => {
  it("are moved apart up and down, half the overlap each way and as far again as they are kept apart", () => {
    // (two boxes 10 high, the second 4 lower: running 6 into each other, and 2 kept between them - each moved 4)
    expect(partedValues([{ x: 0, y: 0, hx: 10, hy: 5 }, { x: 0, y: 4, hx: 10, hy: 5 }], 2)).toEqual([-4, 4]);
    // (given the other way round, each moved as it was)
    expect(partedValues([{ x: 0, y: 4, hx: 10, hy: 5 }, { x: 0, y: 0, hx: 10, hy: 5 }], 2)).toEqual([4, -4]);
  });

  it("are left where they are where they do not meet: side by side, or already far enough apart", () => {
    expect(partedValues([{ x: 0, y: 0, hx: 10, hy: 5 }, { x: 20, y: 0, hx: 10, hy: 5 }], 2)).toEqual([0, 0]);
    expect(partedValues([{ x: 0, y: 0, hx: 10, hy: 5 }, { x: 0, y: 12, hx: 10, hy: 5 }], 2)).toEqual([0, 0]);
  });
});
