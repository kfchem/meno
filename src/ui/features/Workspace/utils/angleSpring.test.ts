import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FREE_BLEND_S, MOVE_SPRING, SNAP_SPRING, easeOutCubic, freedAngle, springAngle, springSettled, wrapPi } from "./angleSpring";
import { turnReference, turnSnapped, turnStops } from "./selection";

const deg = (d: number) => (d * Math.PI) / 180;

/** The spring run for `seconds` of frames at 60 a second, the angles shown. */
function run(from: number, target: number, seconds: number, spring = SNAP_SPRING) {
  const shown: number[] = [];
  let angle = from;
  let velocity = 0;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    ({ angle, velocity } = springAngle(angle, velocity, target, 1 / 60, spring));
    shown.push(angle);
  }
  return { shown, angle, velocity };
}

describe("the angle spring, shared by a bond, a moved atom and a turned selection", () => {
  it("settles on the step it heads to, with a little bounce on the way", () => {
    const r = run(0, deg(45), 2);
    expect(springSettled(r.angle, r.velocity, deg(45))).toBe(true);
    expect(Math.max(...r.shown)).toBeGreaterThan(deg(45));
    expect(Math.max(...r.shown)).toBeLessThan(deg(45 + 20));
    // (and is not at the step in the first frames: it is on its way)
    expect(r.shown[0]).toBeGreaterThan(0);
    expect(r.shown[0]).toBeLessThan(deg(45));
    const m = run(0, deg(45), 2, MOVE_SPRING);
    expect(springSettled(m.angle, m.velocity, deg(45))).toBe(true);
  });

  it("goes the shorter way round a turn", () => {
    // from 170 degrees to -170: through 180, not back through 0
    const r = run(deg(170), deg(-170), 0.2);
    expect(Math.max(...r.shown)).toBeGreaterThan(deg(170));
    expect(Math.min(...r.shown)).toBeGreaterThan(deg(100));
    expect(wrapPi(deg(350))).toBeCloseTo(deg(-10));
  });

  it("is settled only with no angle to go and no speed", () => {
    expect(springSettled(deg(45), 0, deg(45))).toBe(true);
    expect(springSettled(deg(45) + 2 * Math.PI, 0, deg(45))).toBe(true);
    expect(springSettled(deg(46), 0, deg(45))).toBe(false);
    expect(springSettled(deg(45), 1, deg(45))).toBe(false);
  });

  it("is the one function in all three: none keeps a spring of its own", () => {
    for (const file of ["ExtendPreview2D.tsx", "MovePreview2D.tsx", "Selection2D.tsx"]) {
      const source = readFileSync(join(process.cwd(), "src/ui/features/Workspace/components", file), "utf8");
      // (the turn through the gesture's own pure frame, which is the one that holds it)
      expect(source, file).toContain(file === "Selection2D.tsx" ? 'utils/turnGesture"' : 'utils/angleSpring"');
      // (an angle's own constants: a radius spring, as an atom's moving has, is another)
      expect(source, file).not.toMatch(/const (kA|zA|cA)\b|const k = 800/);
    }
  });
});

describe("the numbers of the spring and its ease", () => {
  it("are the ones a bond's angle has always had", () => {
    // (a change of feel is a ruling, not a side effect: these pin the values)
    expect(SNAP_SPRING).toEqual({ k: 800, zeta: 0.5 });
    expect(MOVE_SPRING).toEqual({ k: 1000, zeta: 0.4 });
    expect(FREE_BLEND_S).toBe(0.18);
  });
});

describe("letting go of the steps", () => {
  it("is kept between the angle it begins at and the pointer's: a time before 0 or past 1 gives neither side of it", () => {
    expect(freedAngle(deg(45), deg(52), -3)).toBe(deg(45));
    expect(freedAngle(deg(45), deg(52), 7)).toBeCloseTo(deg(52));
  });

  it("eases from the snapped angle to the pointer's, and reaches it", () => {
    const from = deg(45);
    const to = deg(52);
    expect(freedAngle(from, to, 0)).toBeCloseTo(from);
    expect(freedAngle(from, to, 1)).toBeCloseTo(to);
    // (out: past half of the way by half of the time, and never going back)
    expect(freedAngle(from, to, 0.5)).toBeGreaterThan((from + to) / 2);
    let last = from;
    for (let t = 0; t <= 1; t += 0.1) {
      const a = freedAngle(from, to, t);
      expect(a).toBeGreaterThanOrEqual(last - 1e-12);
      last = a;
    }
    // (frames of 1/60 s take FREE_BLEND_S to get there)
    let t = 0;
    let frames = 0;
    while (t < 1) {
      t = Math.min(1, t + 1 / 60 / FREE_BLEND_S);
      frames++;
    }
    expect(frames).toBeLessThanOrEqual(Math.ceil(FREE_BLEND_S * 60) + 1);
    expect(easeOutCubic(1)).toBe(1);
  });

  it("goes the shorter way round to the pointer's angle", () => {
    expect(freedAngle(deg(170), deg(-170), 1)).toBeCloseTo(deg(190));
    expect(freedAngle(deg(170), deg(-170), 0.3)).toBeGreaterThan(deg(170));
  });
});

describe("the drop of a turn", () => {
  it("is the step the spring is heading to, never an angle it is passing through", () => {
    const pointer = deg(38);
    const step = turnSnapped(pointer, false);
    expect(step).toBeCloseTo(deg(45));
    // (a few frames into the spring the shown angle is somewhere else)
    const r = run(0, step, 0.1);
    expect(Math.abs(r.angle - step)).toBeGreaterThan(deg(1));
    // (the drop is the step, whatever frame the button comes up in)
    expect(turnSnapped(pointer, false)).toBe(step);
  });

  it("keeps to the steps of the drawing's own bond: one on the 30 degree grid lands back on it, one off it lands on it", () => {
    const grid = deg(30);
    for (const d of [0, 7, 14, 22, 38, -38, 61]) {
      const turn = turnSnapped(deg(d), false, grid);
      const now = grid + turn;
      expect(Math.round(now / deg(15)) * deg(15)).toBeCloseTo(now);
    }
    // (on the grid, the steps are the turn's own)
    expect(turnSnapped(deg(38), false, grid)).toBeCloseTo(turnSnapped(deg(38), false));
    // (a little off it: the bond ends on a step, the drawing turned a little more or less than the pointer's step)
    const off = deg(37);
    const turn = turnSnapped(deg(8), false, off);
    expect(off + turn).toBeCloseTo(deg(45));
    // (let go of the steps: the pointer's angle as it is)
    expect(turnSnapped(deg(8), true, off)).toBe(deg(8));
  });

  it("measures the steps from the first bond lying wholly in the selection, none where there is none", () => {
    const model = {
      atoms: [
        { id: 1, x: 0, y: 0 },
        { id: 2, x: 1, y: 0 },
        { id: 3, x: 1 + Math.cos(deg(37)), y: Math.sin(deg(37)) },
      ],
      bonds: [
        { a: 1, b: 2 },
        { a: 2, b: 3 },
      ],
    };
    expect(turnReference(model, new Set([1, 2, 3]))).toBeCloseTo(0);
    expect(turnReference(model, new Set([2, 3]))).toBeCloseTo(deg(37));
    expect(turnReference(model, new Set([1, 3]))).toBe(0);
    expect(turnReference(model, new Set())).toBe(0);
  });

  it("takes only a bond with both ends in the selection, one with a single end in it - not along 0 - is not one", () => {
    const model = {
      atoms: [
        { id: 1, x: 0, y: 0 },
        { id: 2, x: Math.cos(deg(50)), y: Math.sin(deg(50)) },
        { id: 3, x: Math.cos(deg(50)) + Math.cos(deg(20)), y: Math.sin(deg(50)) + Math.sin(deg(20)) },
      ],
      bonds: [
        { a: 1, b: 2 },
        { a: 2, b: 3 },
      ],
    };
    // (the first bond has only atom 2 of the selection: the second is the one)
    expect(turnReference(model, new Set([2, 3]))).toBeCloseTo(deg(20));
    expect(turnReference(model, new Set([1, 2]))).toBeCloseTo(deg(50));
  });
});

/** A ring walked bond by bond along `directions` (degrees), atoms 1..n, each bond to the next and the last back to the first. */
function ring(directions: number[]) {
  const atoms: { id: number; x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  directions.forEach((d, i) => {
    atoms.push({ id: i + 1, x, y });
    x += Math.cos(deg(d));
    y += Math.sin(deg(d));
  });
  const bonds = directions.map((_, i) => ({ a: i + 1, b: ((i + 1) % directions.length) + 1 }));
  return { atoms, bonds, all: new Set(atoms.map((a) => a.id)) };
}

describe("a turn's stops where a bond stands upright or level", () => {
  const pentagon = ring([0, 72, 144, 216, 288]);
  const stops = turnStops(pentagon, pentagon.all);
  const turn = (d: number) => turnSnapped(deg(d), false, stops.from, stops.upright);
  /** The direction (radians) bond `i` of the pentagon has after a turn of `t` radians. */
  const after = (i: number, t: number) => (i * 72 * Math.PI) / 180 + t;

  it("takes each of a five-membered ring's sides once, modulo 90 degrees", () => {
    expect(stops.from).toBeCloseTo(0);
    expect([...stops.upright].sort((a, b) => a - b).map((u) => (u * 180) / Math.PI)).toEqual([0, 18, 36, 54, 72].map((d) => expect.closeTo(d, 9)));
  });

  it("stands a side of a flat-bottomed five-membered ring upright, off the steps, near the pointer", () => {
    const t = turn(17);
    expect(t).toBeCloseTo(deg(18), 12);
    expect(Math.abs(after(1, t) - Math.PI / 2)).toBeLessThan(1e-9);
    const back = turn(-16);
    expect(back).toBeCloseTo(deg(-18), 12);
    expect(Math.abs(after(4, back) - deg(270))).toBeLessThan(1e-9);
  });

  it("keeps to the step where no side comes upright or level near the pointer", () => {
    expect(turn(30)).toBeCloseTo(deg(30), 12);
    expect(turn(45)).toBeCloseTo(deg(45), 12);
    // (let go of the steps: the pointer's angle as it is)
    expect(turnSnapped(deg(17), true, stops.from, stops.upright)).toBe(deg(17));
  });

  it("turns a drawing on the 30-degree grid as it did, at every pointer angle", () => {
    for (const benzene of [ring([30, 90, 150, 210, 270, 330]), ring([0, 60, 120, 180, 240, 300])]) {
      const its = turnStops(benzene, benzene.all);
      expect(its.upright).toHaveLength(3);
      for (let d = 0; d < 360; d++) expect(turnSnapped(deg(d), false, its.from, its.upright)).toBe(turnSnapped(deg(d), false, its.from));
    }
  });

  it("turns a selection with no bond in it as it did", () => {
    const words = { atoms: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 3, y: 1 }], bonds: [] };
    const none = turnStops(words, new Set([1, 2]));
    expect(none).toEqual({ from: 0, upright: [] });
    for (let d = -180; d < 180; d++) expect(turnSnapped(deg(d), false, none.from, none.upright)).toBe(turnSnapped(deg(d), false));
  });
});
