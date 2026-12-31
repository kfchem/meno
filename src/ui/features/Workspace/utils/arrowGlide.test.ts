import { describe, expect, it } from "vitest";
import { glidden, poseBetween, type Pose } from "./arrowGlide";
import { arrowPoints } from "../../../../lib/chem/reactionScheme";
import { arrowLines, arrowOfLines } from "../../../../lib/chem/arrowBranches";

const settle = (from: Pose, to: Pose) => {
  const seen: Pose[] = [];
  let p: Pose | null = from;
  for (let i = 0; i < 400 && p; i++) {
    seen.push(p);
    p = glidden(p, to, 1 / 60);
  }
  return { seen, done: p === null };
};

describe("an arrow drawn going over to where its end is put", () => {
  it("goes there in steps, never jumping, and stops there", () => {
    const was: Pose = { x: 0, y: 0, angle: 0, length: 4 };
    const to: Pose = { x: 0.5, y: 0.5, angle: Math.PI / 12, length: 5 };
    const { seen, done } = settle(was, to);
    expect(done).toBe(true);
    expect(seen.length).toBeGreaterThan(5);
    // (each frame a small step of the way)
    for (let i = 1; i < seen.length; i++) {
      const [a, b] = [arrowPoints(seen[i - 1]), arrowPoints(seen[i])];
      for (let k = 0; k < a.length; k++) expect(Math.hypot(a[k].x - b[k].x, a[k].y - b[k].y)).toBeLessThan(0.5);
    }
  });

  it("turns the shorter way round", () => {
    const { seen } = settle({ x: 0, y: 0, angle: Math.PI - 0.1, length: 4 }, { x: 0, y: 0, angle: -Math.PI + 0.1, length: 4 });
    // (through pi, not back through naught)
    for (const p of seen) expect(Math.cos(p.angle)).toBeLessThan(-0.9);
  });

  it("keeps a corner that stays still all the way, while the arm past it is drawn in", () => {
    // (down from (0, 3) to the corner (0, 0), and level: its point from (10, 0) to (4, 0))
    const elbow = (far: number): Pose => arrowOfLines({ line: [{ x: 0, y: 3 }, { x: 0, y: 0 }, { x: far, y: 0 }], branches: [] });
    const { seen, done } = settle(elbow(10), elbow(4));
    expect(done).toBe(true);
    expect(seen.length).toBeGreaterThan(5);
    for (const p of seen) {
      const [tail, corner, point] = arrowPoints(p);
      expect([Math.hypot(tail.x, tail.y - 3), Math.hypot(corner.x, corner.y), point.y].map((v) => Math.round(v * 1e9) + 0)).toEqual([0, 0, 0]);
    }
  });

  it("takes a corner made at once, and moves one that was there", () => {
    // (a corner made: taken at once - there already, nothing to go over)
    expect(glidden({ x: 0, y: 0, angle: 0, length: 4 }, { x: 0, y: 0, angle: 0, length: 4, corners: [{ along: 0.5, across: 1 }] }, 1 / 60)).toBeNull();
    const moved = glidden({ x: 0, y: 0, angle: 0, length: 4, corners: [{ along: 0.5, across: 0 }] }, { x: 0, y: 0, angle: 0, length: 4, corners: [{ along: 0.5, across: 2 }] }, 1 / 60);
    expect(moved!.corners![0].across).toBeGreaterThan(0);
    expect(moved!.corners![0].across).toBeLessThan(2);
  });

  it("with several heads: the one put elsewhere goes there, the other head, the tail and the fork still the whole way", () => {
    // (a tail at (-6, 0), a head at (6, 0), and one at (6, -7) taken down to (6, -10))
    const branch = (down: number) => [{ leaves: 1 / 3, corners: [{ along: 1 / 3, across: down }], to: { along: 1, across: down } }];
    const was: Pose = { x: 0, y: 0, angle: 0, length: 12, branches: branch(-7) };
    const to: Pose = { ...was, branches: branch(-10) };
    const { seen, done } = settle(was, to);
    expect(done).toBe(true);
    expect(seen.length).toBeGreaterThan(5);
    let last = -7;
    for (const p of seen) {
      const { line, branches } = arrowLines(p);
      expect(line.map((q) => [q.x, q.y].map((v) => Math.round(v * 1e6) / 1e6 + 0))).toEqual([[-6, 0], [6, 0]]);
      expect(branches[0][0].x).toBeCloseTo(-2, 6);
      expect(branches[0][2].x).toBeCloseTo(6, 6);
      expect(branches[0][2].y).toBeLessThanOrEqual(last + 1e-9);
      last = branches[0][2].y;
    }
  });

  it("with a head more, or fewer, than it is to have, goes over to nothing by itself", () => {
    const one: Pose = { x: 0, y: 0, angle: 0, length: 12 };
    const two: Pose = { ...one, branches: [{ leaves: 0.5, to: { along: 1, across: -5 } }] };
    expect(glidden(one, two, 1 / 60)).toBeNull();
    expect(glidden(two, one, 1 / 60)).toBeNull();
  });
});

describe("an arrow bent by no hand - by an undo, a redo", () => {
  it("goes from straight to its corner, and back, point by point", () => {
    const straight: Pose = { x: 0, y: 0, angle: 0, length: 4 };
    const bent: Pose = { ...straight, corners: [{ along: 0.5, across: 1.2 }] };
    const height = (p: Pose) => Math.max(...arrowPoints(p).map((q) => q.y));
    for (const k of [0.25, 0.5, 0.75]) {
      expect(height(poseBetween(straight, bent, k))).toBeCloseTo(1.2 * k, 6);
      expect(height(poseBetween(bent, straight, k))).toBeCloseTo(1.2 * (1 - k), 6);
    }
  });
});
