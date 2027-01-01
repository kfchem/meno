import { describe, expect, it } from "vitest";
import { DURATION, easeOut } from "../../../theme/motion";
import { MarkPresence, markStrength, markWay, placeBetween, wordOf, type MarkPlace, type MarkStep } from "./markPresence";

type Mark = { id: number; kind?: string; color?: string; x?: number };
const HOW: MarkStep<Mark> = { atOnce: false, hand: false };
const BASE = DURATION.base * 1000;
const QUICK = DURATION.quick * 1000;
const presence = (items: readonly Mark[] = []) => {
  const p = new MarkPresence<Mark>((m) => ({ form: wordOf(m, ["id", "x", "color"]), colour: m.color ?? "" }));
  p.step(items, 0, HOW);
  return p;
};

describe("a mark's coming, going and changing", () => {
  it("those there as the page is first drawn are whole, and nothing is on its way", () => {
    const p = presence([{ id: 1 }]);
    expect(p.strength(1, 0)).toBe(1);
    expect(p.step([{ id: 1 }], 5, HOW)).toBe(false);
  });

  it("one put down comes from nothing to whole over `base`, eased out", () => {
    const p = presence();
    expect(p.step([{ id: 1 }], 100, HOW)).toBe(true);
    expect([0, 0.25, 0.5, 1].map((u) => p.strength(1, 100 + u * BASE))).toEqual([0, easeOut(0.25), easeOut(0.5), 1]);
  });

  it("one taken off goes evenly, the same share in every frame, as it was last drawn, and is let go of", () => {
    const p = presence([{ id: 1 }]);
    p.step([], 100, { ...HOW, last: (m) => ({ ...m, x: 7 }) });
    const at = (u: number) => p.going(100 + u * BASE).map((g) => [g.item.x, g.strength]);
    expect([at(0), at(0.25), at(0.5)]).toEqual([[[7, 1]], [[7, 0.75]], [[7, 0.5]]]);
    expect(p.step([], 100 + BASE, HOW)).toBe(false);
    expect(p.going(100 + BASE)).toEqual([]);
  });

  it("taken off half in, and put back half out, it goes on from as strong as it is drawn", () => {
    const p = presence();
    const mark = { id: 1 };
    p.step([mark], 0, HOW);
    p.step([], 0.5 * BASE, HOW);
    expect(p.going(0.5 * BASE)[0].strength).toBeCloseTo(easeOut(0.5), 12);
    p.step([mark], 0.75 * BASE, HOW);
    expect(p.going(0.75 * BASE)).toEqual([]);
    expect(p.strength(1, 0.75 * BASE)).toBeCloseTo(easeOut(0.5) - 0.25, 12);
    expect(p.strength(1, 1.75 * BASE)).toBe(1);
  });

  it("its form changed, what it was goes as what it is comes, never fainter together than 63/64", () => {
    const p = presence([{ id: 1, kind: "forward" }]);
    p.step([{ id: 1, kind: "equilibrium" }], 0, HOW);
    for (let ms = 0; ms <= BASE; ms += 4) {
      const [was] = p.going(ms);
      expect(was?.item.kind ?? "forward").toBe("forward");
      expect(1 - (1 - p.strength(1, ms)) * (1 - (was?.strength ?? 0))).toBeGreaterThanOrEqual(63 / 64 - 1e-12);
    }
    expect(p.strength(1, QUICK)).toBeLessThan(1);
  });

  it("its colour alone changed goes over in `quick`", () => {
    const p = presence([{ id: 1, color: "red" }]);
    p.step([{ id: 1, color: "blue" }], 0, HOW);
    expect(p.going(QUICK / 2)[0].strength).toBeCloseTo(easeOut(0.5), 12);
    expect(p.strength(1, QUICK)).toBe(1);
  });

  describe("whose colours are told by its parts", () => {
    type Box = { id: number; line?: string; fill?: string; kind?: string };
    const boxes = (first: Box) => {
      const p = new MarkPresence<Box>((m) => ({ form: m.kind ?? "", colour: `${m.line} ${m.fill}`, paints: [m.line ?? "", m.fill ?? null] }));
      p.step([first], 0, OWN);
      return p;
    };
    const OWN: MarkStep<Box> = { atOnce: false, hand: false, own: () => ["#000000"] };

    it("given another colour alone it stays the one mark, whole, its colour going over evenly in `quick`", () => {
      const p = boxes({ id: 1, line: "#ff0000" });
      expect(p.step([{ id: 1, line: "#0000ff" }], 100, OWN)).toBe(true);
      expect(p.going(100 + QUICK / 2)).toEqual([]);
      expect(p.strength(1, 100 + QUICK / 2)).toBe(1);
      expect([0, 0.25, 0.5].map((u) => p.paints(1, 100 + u * QUICK)![0])).toEqual(["#ff0000", "#bf0040", "#800080"].map((color) => ({ color, there: 1 })));
      expect(p.paints(1, 100 + QUICK)).toBeNull();
      expect(p.step([{ id: 1, line: "#0000ff" }], 100 + QUICK, OWN)).toBe(false);
    });

    it("from the colour it has of its own accord, and back to it", () => {
      const p = boxes({ id: 1 });
      p.step([{ id: 1, line: "#ff0000" }], 0, OWN);
      expect(p.paints(1, QUICK / 2)![0].color).toBe("#800000");
      p.step([{ id: 1 }], QUICK, OWN);
      expect(p.paints(1, QUICK)![0].color).toBe("#ff0000");
      expect(p.paints(1, 1.5 * QUICK)![0].color).toBe("#800000");
    });

    it("a fill given it, or taken from it, comes or goes in its own colour, its line staying", () => {
      const p = boxes({ id: 1 });
      p.step([{ id: 1, fill: "#ffd54a" }], 0, OWN);
      expect(p.paints(1, QUICK / 4)).toEqual([{ color: "#000000", there: 1 }, { color: "#ffd54a", there: 0.25 }]);
      p.step([{ id: 1 }], QUICK, OWN);
      expect(p.paints(1, 1.25 * QUICK)).toEqual([{ color: "#000000", there: 1 }, { color: "#ffd54a", there: 0.75 }]);
    });

    it("one that goes over to another form by itself - an arrow with branches - goes over to another colour too, given alone or with it", () => {
      for (const now of [{ id: 1, line: "#ff0000" }, { id: 1, line: "#ff0000", kind: "b" }]) {
        const p = boxes({ id: 1, line: "#000000" });
        p.step([now], 0, { ...OWN, same: () => true });
        expect(p.going(0)).toEqual([]);
        expect(p.strength(1, 0)).toBe(1);
        expect(p.paints(1, QUICK / 2)![0].color).toBe("#800000");
      }
    });

    it("changed again in the middle, it goes on from the colour it is drawn in; by a hand on it, it is that at once", () => {
      const p = boxes({ id: 1, line: "#000000" });
      p.step([{ id: 1, line: "#ff0000" }], 0, OWN);
      p.step([{ id: 1, line: "#0000ff" }], QUICK / 2, OWN);
      expect(p.paints(1, QUICK / 2)![0].color).toBe("#800000");
      p.step([{ id: 1, line: "#00ff00" }], 0.75 * QUICK, { ...OWN, hand: true });
      expect(p.paints(1, 0.75 * QUICK)).toBeNull();
    });

    it("made another thing, or taken off, in the middle, what goes goes in the colour it was drawn in", () => {
      const p = boxes({ id: 1, line: "#000000" });
      p.step([{ id: 1, line: "#ff0000" }], 0, OWN);
      p.step([{ id: 1, line: "#ff0000", kind: "round" }], QUICK / 2, OWN);
      expect(p.going(QUICK / 2)[0].paints![0].color).toBe("#800000");
    });
  });

  it("changed and changed back in the middle, it turns round where it is", () => {
    const [a, b] = [{ id: 1, kind: "a" }, { id: 1, kind: "b" }];
    const p = presence([a]);
    p.step([b], 0, HOW);
    p.step([{ ...a }], 0.25 * BASE, HOW);
    expect(p.strength(1, 0.25 * BASE)).toBeCloseTo(easeOut(0.75), 12);
    expect(p.going(0.25 * BASE).map((g) => [g.item.kind, g.strength])).toEqual([["b", easeOut(0.25)]]);
  });

  it("moved, or changed by a hand on it or in a way it goes over to by itself, leaves nothing behind and stays as strong", () => {
    for (const [now, how] of [[{ id: 1, kind: "a", x: 9 }, HOW], [{ id: 1, kind: "b" }, { ...HOW, hand: true }], [{ id: 1, kind: "b" }, { ...HOW, same: () => true }]] as [Mark, MarkStep<Mark>][]) {
      const p = presence();
      p.step([{ id: 1, kind: "a" }], 0, HOW);
      p.step([now], 0.5 * BASE, how);
      expect(p.going(0.5 * BASE)).toEqual([]);
      expect(p.strength(1, 0.5 * BASE)).toBeCloseTo(easeOut(0.5), 12);
    }
  });

  it("another page, one not seen or a talk: all there at once, nothing left of what was", () => {
    const p = presence([{ id: 1 }]);
    p.step([{ id: 2 }], 0, HOW);
    expect(p.step([{ id: 3 }], 10, { ...HOW, atOnce: true })).toBe(false);
    expect([p.strength(3, 10), p.going(10)]).toEqual([1, []]);
    const q = presence();
    const items = [{ id: 1 }];
    q.step(items, 0, HOW);
    expect(q.step(items, 10, { ...HOW, atOnce: true })).toBe(false);
    expect(q.strength(1, 10)).toBe(1);
  });

  it("one seen already as it comes starts as strong as that; one that goes with something else is not drawn on", () => {
    const p = presence();
    p.step([{ id: 1 }], 0, { ...HOW, from: () => 0.75 });
    expect(p.strength(1, 0)).toBeCloseTo(0.75, 12);
    p.step([], BASE, { ...HOW, elsewhere: () => true });
    expect(p.going(BASE)).toEqual([]);
  });

  it("changed again and again, what was hardly there is soon gone: the first is drawn on under the last", () => {
    const p = presence([{ id: 1, kind: "0" }]);
    for (let n = 1; n <= 8; n++) p.step([{ id: 1, kind: `${n}` }], n * 16, HOW);
    expect(p.going(8 * 16).map((g) => g.item.kind)).toEqual(["0", "7"]);
  });

  it("`markWay` is `markStrength` the other way round", () => {
    for (const s of [0, 0.28, 0.5, 0.9, 1]) expect(markStrength(markWay(s))).toBeCloseTo(s, 12);
  });

  describe("another place or size", () => {
    const MOVE = DURATION.move * 1000;
    type Box = { x: number; w: number };
    type Sized = Mark & Box;
    const PLACE: MarkPlace<Sized, Box> = {
      of: ({ x, w }) => ({ x, w }),
      between: placeBetween,
      put: (m, at) => ({ ...m, ...at }),
      moved: (a, b) => (a.w === b.w ? { x: b.x - a.x, y: 0 } : null),
      shifted: (at, by) => ({ ...at, x: at.x + by.x }),
    };
    const sized = (x: number, w: number, more: object = {}): Sized => ({ id: 1, x, w, ...more });
    const on = (item: Sized) => {
      const p = new MarkPresence<Sized, Box>(() => ({ form: "", colour: "" }), PLACE);
      p.step([item], 0, { atOnce: false, hand: false });
      return p;
    };
    const how = { atOnce: false, hand: false };

    it("is gone over to over `move`, eased out, all of it together, at its full strength", () => {
      const p = on(sized(0, 2));
      const to = sized(10, 6);
      expect(p.step([to], 100, how)).toBe(true);
      for (const u of [0, 0.25, 0.5]) expect(p.placed(to, 100 + u * MOVE)).toEqual({ id: 1, x: 10 * easeOut(u), w: 2 + 4 * easeOut(u) });
      expect([p.strength(1, 100), p.going(100)]).toEqual([1, []]);
      expect(p.step([to], 100 + MOVE, how)).toBe(false);
      expect(p.placed(to, 100 + MOVE)).toBe(to);
    });

    it("goes on from where it is drawn: made another size on the way, moved whole, and taken off", () => {
      const p = on(sized(0, 2));
      const [first, next] = [sized(0, 6), sized(0, 1)];
      p.step([first], 0, how);
      const half = p.placed(first, MOVE / 2).w;
      p.step([next], MOVE / 2, how);
      expect(p.placed(next, MOVE / 2).w).toBeCloseTo(half, 9);
      // (moved whole, its group is taken there: its size alone goes on)
      const aside = sized(20, 1);
      const w = p.placed(next, MOVE).w;
      p.step([aside], MOVE, how);
      expect(p.placed(aside, MOVE)).toEqual({ id: 1, x: 20, w });
      p.step([], MOVE, how);
      expect(p.going(MOVE)[0].item.w).toBeCloseTo(w, 9);
    });

    it("is there at once under a hand, on another page, and where only something else of it changed", () => {
      for (const at of [{ atOnce: false, hand: true }, { atOnce: true, hand: false }]) {
        const p = on(sized(0, 2));
        const [first, to] = [sized(0, 4), sized(0, 6)];
        p.step([first], 0, how);
        p.step([to], 10, at);
        expect(p.placed(to, 10)).toBe(to);
      }
      const p = on(sized(0, 2));
      expect(p.step([sized(0, 2, { kind: "b" })], 10, how)).toBe(false);
    });
  });
});
