import { describe, expect, it } from "vitest";
import { bowOf, bracketLine, groupBrackets, lastBracket, sideBrackets, UNIT_HALF, type Pt } from "./brackets";

const deg = (d: number) => (d * Math.PI) / 180;
/** The bond out of a unit from `inside`, `L` long, going `d` degrees round. */
const out = (inside: Pt, d: number, L = 1) => ({ inside, outside: { x: inside.x + L * Math.cos(deg(d)), y: inside.y + L * Math.sin(deg(d)) } });
/** The angle of a bracket's line from upright, in degrees. */
const tilt = (n: Pt) => Math.abs((Math.atan2(n.x, n.y) * 180) / Math.PI) % 180;

describe("the brackets of a repeat unit", () => {
  it("stand at the middle of the two bonds out, upright on a level zigzag chain though each bond slants 30 degrees", () => {
    // -CH2-CH2-: the bond in falls 30 degrees, the bond between rises, the bond out falls
    const a = { x: 0, y: 0 };
    const b = { x: Math.cos(deg(30)), y: 0.5 };
    const [l, r] = groupBrackets([out(a, 150), out(b, -30)], [a, b], 1, 0.5, false);
    expect(l.c.x).toBeCloseTo(-Math.cos(deg(30)) / 2);
    expect(l.c.y).toBeCloseTo(0.25);
    expect(r.c.y).toBeCloseTo(0.25);
    for (const k of [l, r]) {
      expect([0, 180].some((t) => Math.abs(tilt(k.n) - t) < 1e-6)).toBe(true);
      expect(k.half).toBe(UNIT_HALF);
    }
    // each turned in to the other
    expect(l.inward.x).toBeCloseTo(1);
    expect(r.inward.x).toBeCloseTo(-1);
  });

  it("stand each square to its own bond where the chain leaves the unit at more than 45 degrees", () => {
    const at = [{ x: 0, y: 0 }, { x: 4, y: 0 }];
    const ways = (d: number) => groupBrackets([out(at[0], 180), out(at[1], d)], at, 1, 0.5, false)[1].inward;
    // 40 degrees: square to the chain, which is not the bond's way
    const near = ways(40);
    expect(near.x).not.toBeCloseTo(-Math.cos(deg(40)), 3);
    // 60 and 90 degrees: the bond's own way
    for (const d of [60, 90]) {
      const far = ways(d);
      expect(far.x).toBeCloseTo(-Math.cos(deg(d)));
      expect(far.y).toBeCloseTo(-Math.sin(deg(d)));
    }
  });

  it("are one across each bond of any other number, and one either side of atoms with none", () => {
    const at = [{ x: 0, y: 0 }];
    const three = groupBrackets([out(at[0], 90), out(at[0], 210), out(at[0], 330)], at, 1, 0.5, false);
    expect(three.map((k) => [k.inward.x, k.inward.y].map((v) => Math.round(v * 1000) / 1000 + 0))).toEqual([[0, -1], [0.866, 0.5], [-0.866, 0.5]]);
    const none = groupBrackets([], [{ x: 0, y: 0 }, { x: 2, y: 1 }], 1, 0.5, false);
    expect(none.map((k) => [k.c, k.half])).toEqual([[{ x: -0.5, y: 0.5 }, 1], [{ x: 2.5, y: 0.5 }, 1]]);
  });

  it("have their count at the lower right, and at the right of one lying flat over a bond going up", () => {
    const [l, r] = sideBrackets({ x0: 0, y0: 0, x1: 4, y1: 2 }, 1, false);
    expect(lastBracket([l, r])).toMatchObject({ lower: { x: 4, y: 0 }, upper: { x: 4, y: 2 } });
    const flat = groupBrackets([out({ x: 0, y: 0 }, 90)], [{ x: 0, y: 0 }], 1, 0.5, false);
    expect(lastBracket(flat)!.lower.x).toBeCloseTo(0.5);
    expect(lastBracket([])).toBeNull();
  });
});

describe("a bracket's line", () => {
  it("is square with its ends turned in, or bowed with its middle at the furthest out", () => {
    const [l] = sideBrackets({ x0: 0, y0: 0, x1: 4, y1: 2 }, 1, false);
    expect(bracketLine(l, false)).toEqual([{ x: 0.3, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 2 }, { x: 0.3, y: 2 }]);
    const [round] = sideBrackets({ x0: 0, y0: 0, x1: 4, y1: 2 }, 1, true);
    const line = bracketLine(round, true);
    const [a, , , d] = bowOf(round);
    expect(line[0]).toEqual(a);
    expect(line[line.length - 1].x).toBeCloseTo(d.x);
    expect(Math.min(...line.map((p) => p.x))).toBeCloseTo(0);
    expect(line[line.length >> 1]).toMatchObject({ x: expect.closeTo(0, 6), y: expect.closeTo(1, 6) });
  });

  it("never reaches so far in that the two meet", () => {
    const [l, r] = sideBrackets({ x0: 0, y0: 0, x1: 0.3, y1: 5 }, 1, false);
    expect(l.depth + r.depth).toBeLessThan(0.3);
  });
});
