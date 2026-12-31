import { describe, expect, it } from "vitest";
import { DURATION, easeOut } from "../../../theme/motion";
import { MarkPresence, markStrength, markWay, wordOf, type MarkStep } from "./markPresence";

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

  it("one taken off goes back the way it came, as it was last drawn, and is let go of", () => {
    const p = presence([{ id: 1 }]);
    p.step([], 100, { ...HOW, last: (m) => ({ ...m, x: 7 }) });
    const at = (u: number) => p.going(100 + u * BASE).map((g) => [g.item.x, g.strength]);
    expect([at(0), at(0.25), at(0.5)]).toEqual([[[7, 1]], [[7, easeOut(0.75)]], [[7, easeOut(0.5)]]]);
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
    expect(p.strength(1, 0.75 * BASE)).toBeCloseTo(easeOut(0.25), 12);
    expect(p.strength(1, 1.5 * BASE)).toBe(1);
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
});
