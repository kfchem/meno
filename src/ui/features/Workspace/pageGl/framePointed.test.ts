import { describe, expect, it } from "vitest";
import { framePointed, type PointedFrame } from "./framePointed";
import { NAME_DOWN } from "../workflow/look";

const band = 2 * NAME_DOWN;
const set: PointedFrame = { key: "set:1", box: { x0: 0, y0: 0, x1: 20, y1: 10 } };

describe("which frame is pointed at", () => {
  it("is the frame whose outline holds the point: its tab, its inside, its edge - and none outside", () => {
    expect(framePointed({ x: 5, y: 10 - band / 2 }, [set])).toBe("set:1");
    expect(framePointed({ x: 5, y: 1 }, [set])).toBe("set:1");
    expect(framePointed({ x: 20, y: 5 }, [set])).toBe("set:1");
    expect(framePointed({ x: 0, y: 0 }, [set])).toBe("set:1");
    expect(framePointed({ x: 20.1, y: 5 }, [set])).toBeNull();
    expect(framePointed({ x: 5, y: -0.1 }, [set])).toBeNull();
    expect(framePointed({ x: 5, y: 5 }, [])).toBeNull();
  });

  it("reaches as far past the outline as its ports do", () => {
    expect(framePointed({ x: 21, y: 5 }, [{ ...set, pad: 1.5 }])).toBe("set:1");
    expect(framePointed({ x: 22, y: 5 }, [{ ...set, pad: 1.5 }])).toBeNull();
  });

  it("lights the frame whose tab holds the point where outlines overlap, else the smallest", () => {
    const big: PointedFrame = { key: "set:2", box: { x0: -50, y0: -50, x1: 50, y1: 50 } };
    expect(framePointed({ x: 5, y: 1 }, [big, set])).toBe("set:1");
    expect(framePointed({ x: 5, y: 1 }, [set, big])).toBe("set:1");
    expect(framePointed({ x: 40, y: 40 }, [set, big])).toBe("set:2");
    expect(framePointed({ x: 5, y: 50 - band / 2 }, [set, big])).toBe("set:2");
  });

  it("changes once on the way in and once on the way out of a path over the tab, the inside, an atom, an edge and off", () => {
    const path = [{ x: -5, y: 5 }, { x: 5, y: 10 - band / 2 }, { x: 5, y: 5 }, { x: 8, y: 4 }, { x: 20, y: 4 }, { x: 25, y: 4 }];
    const told: (string | null)[] = [];
    for (const p of path) {
      const k = framePointed(p, [set]);
      if (told.length === 0 || told[told.length - 1] !== k) told.push(k);
    }
    expect(told).toEqual([null, "set:1", null]);
  });
});
