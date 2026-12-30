import { describe, expect, it } from "vitest";
import { bowOf, bracketLine, END_CLEAR, groupBrackets, lastBracket, sideBrackets, UNIT_HALF, type Pt } from "./brackets";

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

  it("left by one bond, stand across it and past the far end, level with each other, the count at the right one whichever way the chain runs", () => {
    // -CH2-CH2-CH3 at the end of a level zigzag chain, running to the right, then the same to the left
    const zigzag = (s: 1 | -1) => [0, 1, 2].map((k) => ({ x: s * k * Math.cos(deg(30)), y: k % 2 ? 0.5 : 0 }));
    for (const s of [1, -1] as const) {
      const at = zigzag(s);
      const made = groupBrackets([out(at[0], s > 0 ? 150 : 30)], at, 1, 0.75, false);
      expect(made).toHaveLength(2);
      const [bond, end] = made;
      expect(bond.c.x).toBeCloseTo((-s * Math.cos(deg(30))) / 2);
      expect(end.c.x).toBeCloseTo(at[2].x + s * 0.75);
      for (const k of made) {
        expect(k.c.y).toBeCloseTo(0.25);
        expect(Math.abs(k.n.y)).toBeCloseTo(1);
        expect(k.half).toBe(UNIT_HALF);
      }
      expect(bond.inward.x).toBeCloseTo(s);
      expect(end.inward.x).toBeCloseTo(-s);
      expect(lastBracket(made)!.lower.x).toBeCloseTo(Math.max(bond.c.x, end.c.x));
    }
    // (written over or under: at the lower of the two, whichever is the bond's)
    for (const d of [90, -90]) expect(lastBracket(groupBrackets([out({ x: 0, y: 0 }, d)], [{ x: 0, y: 0 }], 1, 0.75, false))!.lower.y).toBeCloseTo(d > 0 ? -0.75 : -0.5);
  });

  it("left by one bond, have the far one past what its labels take and square to a fork's own line", () => {
    const [n, a, b] = [{ x: 0, y: 0 }, { x: 0.5, y: Math.sin(deg(60)) }, { x: 0.5, y: -Math.sin(deg(60)) }];
    const fork = groupBrackets([out(n, 180)], [n, a, b], 1, 0.75, false);
    expect(fork[1].c.x).toBeCloseTo(1.25);
    expect(fork[1].c.y).toBeCloseTo(0);
    expect(fork[1].inward.x).toBeCloseTo(-1);
    const labelled = groupBrackets([out(n, 180)], [n], 1, 0.75, false, UNIT_HALF, [{ x: 2, y: 0.3 }, { x: 2, y: -0.3 }]);
    expect(labelled[1].c.x).toBeCloseTo(2 + END_CLEAR);
  });

  it("left by one bond at more than 45 degrees to the way its chain goes, stand each square to the bond there", () => {
    // in from the left, then down three bonds
    const at = [0, 1, 2, 3].map((k) => ({ x: 0, y: -k }));
    const [bond, end] = groupBrackets([out(at[0], 180)], at, 1, 0.75, false);
    expect(bond.inward.x).toBeCloseTo(1);
    expect(end.inward.y).toBeCloseTo(1);
    expect(end.c.x).toBeCloseTo(0);
    expect(end.c.y).toBeCloseTo(-3.75);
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
