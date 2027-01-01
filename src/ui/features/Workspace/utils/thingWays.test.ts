import { describe, expect, it } from "vitest";
import { easeOut } from "../../../theme/motion";
import { ThingGroups, ThingWays, type WaysPage } from "./thingWays";

/** What lies beside the structures on its way to where it is put (./thingWays), 100 ms on the way. */

const arrow = (id: number, x: number, more: object = {}) => ({ id, x, y: 0, angle: 0, length: 4, ...more });
const page = (over: object = {}): WaysPage => ({ arrows: [], captions: [], pluses: [], shapes: [], inks: [], pictures: [], cycles: [], ...over }) as never;
const left = (t: number) => 1 - easeOut(t / 100);

describe("the way of what an undo or an edit moves", () => {
  it("is the drawing's own curve from where it lay, and from where it is drawn where it is sent elsewhere on the way", () => {
    const ways = new ThingWays(100);
    const [first, second] = [page({ arrows: [arrow(1, 0)] }), page({ arrows: [arrow(1, 10)] })];
    expect(ways.step(first, 0, false).size).toBe(0);
    expect(ways.step(second, 1000, false).get("arrow:1")).toEqual({ x: -10, y: 0 });
    const half = ways.step(second, 1050, false).get("arrow:1")!;
    expect(half.x).toBeCloseTo(-10 * left(50), 9);
    // (back again: from there)
    expect(ways.step(first, 1050, false).get("arrow:1")!.x).toBeCloseTo(half.x + 10, 9);
    expect(ways.step(first, 1149, false).size).toBe(1);
    expect(ways.step(first, 1150, false).size).toBe(0);
  });

  it("is none with a hand on it, nor of what is changed otherwise than moved, nor of what goes with a structure by itself", () => {
    const at = (was: object, now: object, atOnce = false) => {
      const ways = new ThingWays(100);
      ways.step(page(was), 0, false);
      return [...ways.step(page(now), 0, atOnce).keys()];
    };
    expect(at({ arrows: [arrow(1, 0)] }, { arrows: [arrow(1, 10)] }, true)).toEqual([]);
    expect(at({ arrows: [arrow(1, 0)] }, { arrows: [arrow(1, 10, { length: 6 })] })).toEqual([]);
    const words = (x: number, more: object = {}) => ({ captions: [{ id: 1, x, y: 0, text: "NaH", ...more }] });
    expect(at(words(0), words(10))).toEqual(["caption:1"]);
    expect(at(words(0), words(10, { text: "KH" }))).toEqual([]);
    const of = { of: { atom: 1 } };
    expect(at(words(0, of), words(10, of))).toEqual([]);
    const box = (x: number, w: number, kind = "rect") => ({ shapes: [{ id: 1, kind, x0: x, x1: x + w, y0: 0, y1: 1 }] });
    expect([at(box(0, 5), box(10, 5)), at(box(0, 5), box(10, 6)), at(box(0, 5, "brackets"), box(10, 5, "brackets"))]).toEqual([["shape:1"], [], []]);
    const ink = (...points: number[][]) => ({ inks: [{ id: 1, pen: "pen", width: 0, strokes: points.map((p) => ({ points: p })) }] });
    expect(at(ink([0, 0, 0.5, 1, 1, 0.7]), ink([4, 2, 0.5, 5, 3, 0.7]))).toEqual(["ink:1"]);
    expect(at(ink([0, 0, 0.5, 1, 1, 0.7]), ink([4, 2, 0.5, 6, 3, 0.7]))).toEqual([]);
    expect(at(ink([0, 0, 0.5]), ink([4, 2, 0.5], [9, 9, 0.5]))).toEqual([]);
  });

  it("goes on where it is changed otherwise on its way: its size goes over by itself (utils/markPresence); not with a hand on it", () => {
    for (const hand of [false, true]) {
      const ways = new ThingWays(100);
      ways.step(page({ arrows: [arrow(1, 0)] }), 0, false);
      ways.step(page({ arrows: [arrow(1, 10)] }), 0, false);
      const off = ways.step(page({ arrows: [arrow(1, 10, { length: 6 })] }), 50, hand).get("arrow:1");
      expect(off?.x ?? 0).toBeCloseTo(hand ? 0 : -10 * (1 - easeOut(0.5)), 9);
    }
  });

  it("brings an arrow out of the one like it that it stands on from, as far as a structure went; any other at once", () => {
    const from = (made: object, moved: number) => {
      const ways = new ThingWays(100);
      ways.step(page({ arrows: [arrow(1, 0)] }), 0, false);
      return ways.step(page({ arrows: [arrow(1, 0), made] }), 0, false, (by) => Math.abs(by.x - moved) < 1e-6 && Math.abs(by.y) < 1e-6).get("arrow:2");
    };
    expect(from(arrow(2, 12), 12)).toEqual({ x: -12, y: 0 });
    expect(from(arrow(2, 12), 11)).toBeUndefined();
    expect(from(arrow(2, 12, { length: 5 }), 12)).toBeUndefined();
  });

  it("tells the groups whose things are off, and once more as they are there", () => {
    const [groups, told] = [new ThingGroups(), [] as (number | undefined)[]];
    const stop = groups.on("arrow:1", () => told.push(groups.of("arrow:1")?.x));
    groups.on("arrow:2", () => told.push(99));
    groups.put(new Map([["arrow:1", { x: -3, y: 0 }]]));
    groups.put(new Map());
    groups.put(new Map());
    stop();
    groups.put(new Map([["arrow:1", { x: -1, y: 0 }]]));
    expect(told).toEqual([-3, undefined]);
  });
});
