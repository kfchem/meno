import { describe, expect, it } from "vitest";
import { bendThrough, controlOf, curveAt, endBase, pointAt, pushMeasures, pushOutlines, pushShape, pushStroke, type PushEndAt, type PushScene, type PushShape } from "./pushArrow";
import { ACS_1996 } from "./style";

const L = 1;
const m = pushMeasures(ACS_1996, L);
type P = { x: number; y: number };
const bare = (x: number, y: number, pair = false, bonds: P[] = []): PushEndAt => ({ atom: { x, y }, clear: () => 0.2, pair, bonds });
const empty: PushScene = { segments: [], boxes: [], atoms: [] };
const pts = (s: PushShape, n = 64) => Array.from({ length: n + 1 }, (_, i) => pointAt(s, i / n));
const cross = (a: P, b: P, c: P, d: P) => {
  const o = (p: P, q: P, r: P) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
/** How far the curve stands off the line between its ends, at most. */
const rise = (s: PushShape) => {
  const dx = s.end.x - s.start.x;
  const dy = s.end.y - s.start.y;
  const l = Math.hypot(dx, dy);
  return Math.max(...pts(s).map((p) => Math.abs((p.x - s.start.x) * dy - (p.y - s.start.y) * dx) / l));
};
/** The turns between its steps, signed. */
const turns = (s: PushShape) => {
  const q = pts(s);
  return q.slice(2).map((p, i) => {
    const a = { x: q[i + 1].x - q[i].x, y: q[i + 1].y - q[i].y };
    const b = { x: p.x - q[i + 1].x, y: p.y - q[i + 1].y };
    return Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
  });
};

const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: P, k: number): P => ({ x: a.x * k, y: a.y * k });
const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const left = (a: P): P => ({ x: -a.y, y: a.x });
const dotOf = (a: P, b: P) => a.x * b.x + a.y * b.y;
const crossOf = (a: P, b: P) => a.x * b.y - a.y * b.x;
const unitOf = (a: P): P => mul(a, 1 / Math.hypot(a.x, a.y));
/** A point of a cubic given as its four points. */
const cubicAt = (c: readonly P[], t: number): P => pointAt({ start: c[0], c1: c[1], c2: c[2], end: c[3] }, t);
/** How sharply a cubic given as its four points bends at `t`: one over the radius, to the left of its way when more than nothing. */
const bendOf = (c: readonly P[], t: number) => {
  const u = 1 - t;
  const d1 = add(add(mul(sub(c[1], c[0]), 3 * u * u), mul(sub(c[2], c[1]), 6 * u * t)), mul(sub(c[3], c[2]), 3 * t * t));
  const d2 = add(mul(add(sub(c[2], mul(c[1], 2)), c[0]), 6 * u), mul(add(sub(c[3], mul(c[2], 2)), c[1]), 6 * t));
  return crossOf(d1, d2) / Math.hypot(d1.x, d1.y) ** 3;
};
/** Whether a point is inside a polygon (by the crossings of a ray from it). */
const inside = (poly: readonly P[], p: P) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  }
  return odd;
};

describe("an electron-pushing arrow Meno lays", () => {
  it("comes onto an atom straight from behind a bond it loses, as in an SN2", () => {
    // HO- to the left of a carbon whose bond to Br, on its right, another arrow breaks
    const c: PushEndAt = { atom: { x: 0, y: 0 }, clear: () => 0.12, bonds: [{ x: 1, y: 0 }], losing: [{ x: 1, y: 0 }] };
    const scene: PushScene = { segments: [[{ x: 0, y: 0 }, { x: 1, y: 0 }]], boxes: [], atoms: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -2, y: 0 }] };
    const s = pushShape(bare(-2, 0, true), c, undefined, scene, m)!;
    expect(s.end.x).toBeLessThan(0);
    const heading = Math.atan2(s.end.y - s.c2.y, s.end.x - s.c2.x);
    expect(Math.abs(heading)).toBeLessThan((25 * Math.PI) / 180);
  });

  it("turns in toward behind without a corner, where the attack comes from beyond the bond lost", () => {
    // HO- beyond the Br: the arrow comes round, its tightest bend no tighter than a curl's
    const c: PushEndAt = { atom: { x: 0, y: 0 }, clear: () => 0.12, bonds: [{ x: 1, y: 0 }], losing: [{ x: 1, y: 0 }] };
    const scene: PushScene = { segments: [[{ x: 0, y: 0 }, { x: 1, y: 0 }]], boxes: [], atoms: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 3.2, y: 0 }] };
    const s = pushShape(bare(3.2, 0, true), c, undefined, scene, m)!;
    const q = pts(s);
    const tightest = Math.min(
      ...turns(s).map((t, i) => (Math.abs(t) > 1e-6 ? Math.hypot(q[i + 1].x - q[i].x, q[i + 1].y - q[i].y) / Math.abs(t) : Infinity)),
    );
    expect(tightest).toBeGreaterThan(0.15);
    expect(s.end.x).toBeLessThan(0);
  });

  it("lays the same curve however much else the drawing holds far from it: only what is near it is weighed", () => {
    // (an SN2 as above, then the same with a thousand bonds, labels and atoms laid out far away)
    const c: PushEndAt = { atom: { x: 0, y: 0 }, clear: () => 0.12, bonds: [{ x: 1, y: 0 }], losing: [{ x: 1, y: 0 }] };
    const scene: PushScene = { segments: [[{ x: 0, y: 0 }, { x: 1, y: 0 }]], boxes: [{ min: { x: -0.3, y: 0.4 }, max: { x: 0.3, y: 0.7 } }], atoms: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -2, y: 0 }] };
    const far = Array.from({ length: 1000 }, (_, k) => ({ x: 40 + (k % 40), y: -30 + Math.floor(k / 40) }));
    const crowded: PushScene = {
      segments: [...scene.segments, ...far.map((p) => [p, { x: p.x + 1, y: p.y }] as const)],
      boxes: [...scene.boxes, ...far.map((p) => ({ min: p, max: { x: p.x + 0.4, y: p.y + 0.3 } }))],
      atoms: [...scene.atoms, ...far],
    };
    for (const from of [bare(-2, 0, true), bare(3.2, 0, true), bare(-1.5, 1.4)]) expect(pushShape(from, c, undefined, crowded, m)).toEqual(pushShape(from, c, undefined, scene, m));
  });

  it("is a curve, never a line, and bends one way only", () => {
    const s = pushShape(bare(0, 0, true), bare(2.5, 0), undefined, empty, m)!;
    expect(rise(s)).toBeGreaterThan(0.15);
    const t = turns(s);
    const left = t.filter((a) => a > 0).reduce((x, a) => x + a, 0);
    const right = -t.filter((a) => a < 0).reduce((x, a) => x + a, 0);
    expect(Math.min(left, right)).toBeLessThan((8 * Math.PI) / 180);
  });

  it("goes round a bond in its way rather than across it", () => {
    const wall: [P, P] = [{ x: 1.25, y: -0.6 }, { x: 1.25, y: 0.6 }];
    const scene: PushScene = { segments: [wall], boxes: [], atoms: [wall[0], wall[1]] };
    const s = pushShape(bare(0, 0, true), bare(2.5, 0), undefined, scene, m)!;
    const q = pts(s);
    expect(q.slice(1).some((p, i) => cross(q[i], p, wall[0], wall[1]))).toBe(false);
  });

  it("where it must cross a bond, crosses a plain one rather than a wedge or a hash", () => {
    // (a wall across its way, too long to go round: a bond up from the line between its ends and one down, one of them a wedge - each way round)
    const top: [P, P] = [{ x: 1.3, y: 0 }, { x: 1.3, y: 2.6 }];
    const bottom: [P, P] = [{ x: 1.3, y: 0 }, { x: 1.3, y: -2.6 }];
    for (const [wedge, plain] of [
      [top, bottom],
      [bottom, top],
    ]) {
      const scene: PushScene = { segments: [top, bottom], wedges: [wedge], boxes: [], atoms: [top[0], top[1], bottom[1]] };
      const q = pts(pushShape(bare(0, 0, true), bare(2.5, 0), undefined, scene, m)!);
      const crosses = ([u, v]: [P, P]) => q.slice(1).some((p, i) => cross(q[i], p, u, v));
      expect([crosses(wedge), crosses(plain)]).toEqual([false, true]);
    }
  });

  it("a long one takes the short arc that reaches round, never a wide loop: an E2's base to the H it takes, round a ring's wedged methyl", () => {
    // (as Clean-up draws the E2 scene of a bromocyclohexane: C1 at the origin, its Br wedged up and to the right, C2 below with its
    //  methyl wedged down and to the right and its H straight down - lost, so the arrow comes onto it from below; the hydroxide up
    //  and to the right, leaving from its charge's mark)
    const p = (x: number, y: number): P => ({ x, y });
    const [c1, c2, c3, c4, c5, c6, me, br, h, o] = [p(0, 0), p(0, -1), p(-0.866, -1.5), p(-1.732, -1), p(-1.732, 0), p(-0.866, 0.5), p(0.866, -1.5), p(0.866, 0.5), p(0, -2), p(1.9, 1.74)];
    const box = (c: P, l: number, r: number, h: number) => ({ min: p(c.x - l, c.y - h), max: p(c.x + r, c.y + h), at: c });
    const segments: [P, P][] = [[c1, c2], [c2, c3], [c3, c4], [c4, c5], [c5, c6], [c6, c1], [c2, me], [c1, br], [c2, h]];
    const scene: PushScene = { segments, wedges: [[c2, me], [c1, br]], boxes: [box(br, 0.16, 0.47, 0.24), box(h, 0.18, 0.18, 0.24), box(o, 0.67, 0.64, 0.33)], atoms: [c1, c2, c3, c4, c5, c6, me, br, h, o] };
    const from: PushEndAt = { atom: o, clear: () => 0.35, mark: { c: p(2.36, 1.95), r: 0.177 }, bonds: [] };
    const to: PushEndAt = { atom: h, clear: () => 0.3, bonds: [p(0, 1)], losing: [p(0, 1)] };
    const s = pushShape(from, to, undefined, scene, m)!;
    const q = pts(s, 160);
    expect(segments.filter(([u, v]) => q.slice(1).some((p, i) => cross(q[i], p, u, v)))).toEqual([]);
    // (measured: it stands 0.81 of a bond off the line between its ends - 1.21 as a wide loop round the methyl)
    expect(rise(s)).toBeLessThan(0.9);
  });

  it("from a bond to its own atom, curls on the side of the bond it leaves from - never back across the bond onto its head's label - however the structure is turned", () => {
    // (a ring carbon at the origin, its plain bond to a Br up and to the right, its ring bonds down and up to the left; the Br's label,
    //  written on from the Br, and how far it keeps clear of it each way: to its box's edge and a little more)
    for (const k of [0, 1, 2, 3]) {
      const t = (k * Math.PI) / 2;
      const T = (x: number, y: number): P => ({ x: x * Math.cos(t) - y * Math.sin(t), y: x * Math.sin(t) + y * Math.cos(t) });
      const [c, br, c2, c6] = [T(0, 0), T(0.866, 0.5), T(0, -1), T(-0.866, 0.5)];
      // (the label's box, written left to right however the structure is turned)
      const [lo, hi] = [{ x: -0.16, y: -0.24 }, { x: 0.47, y: 0.24 }];
      const label = { min: add(br, lo), max: add(br, hi), at: br };
      const clear = (u: P) => Math.min(u.x > 0 ? hi.x / u.x : u.x < 0 ? lo.x / u.x : Infinity, u.y > 0 ? hi.y / u.y : u.y < 0 ? lo.y / u.y : Infinity) + 0.05;
      const scene: PushScene = { segments: [[c, br], [c, c2], [c, c6]], boxes: [label], atoms: [c, br, c2, c6] };
      const bond: PushEndAt = { bond: [c, br], reach: { left: 0.02, right: 0.02 } };
      const toBr: PushEndAt = { atom: br, clear, bonds: [unitOf(sub(c, br))] };
      const s = pushShape(bond, toBr, undefined, scene, m)!;
      const side = (p: P) => Math.sign(crossOf(sub(br, c), sub(p, c)));
      expect(pts(s).every((p) => side(p) === side(s.start)), `turned ${k}`).toBe(true);
      expect(pts(s).filter((p) => p.x > label.min.x && p.x < label.max.x && p.y > label.min.y && p.y < label.max.y), `turned ${k}`).toEqual([]);
    }
  });

  it("from a bond to its own atom, is a round curl from beside the middle of the bond as drawn, clear of its lines", () => {
    // a C=O, O on the right, its line drawn short of the O's label; the lines reach 0.11 either side
    const bond: PushEndAt = { bond: [{ x: 0, y: 0 }, { x: 1, y: 0 }], middle: { x: 0.4, y: 0 }, reach: { left: 0.11, right: 0.11 } };
    const o: PushEndAt = { atom: { x: 1, y: 0 }, clear: () => 0.25, bonds: [{ x: -1, y: 0 }] };
    const s = pushShape(bond, o, undefined, empty, m)!;
    expect(s.start.x).toBeCloseTo(0.4, 6);
    expect(Math.abs(s.start.y)).toBeGreaterThan(0.11 + 0.05);
    expect(rise(s)).toBeGreaterThan(0.15);
    // (round: no corner in it)
    expect(Math.max(...turns(s).map(Math.abs))).toBeLessThan((14 * Math.PI) / 180);
    expect(endBase(bond)).toEqual({ x: 0.4, y: 0 });
  });

  it("starts beyond a lone pair's two dots, and ends short of an atom", () => {
    const shape = pushShape(bare(0, 0, true), bare(2, 0), undefined, empty, m)!;
    expect(shape.dots).toHaveLength(2);
    const d0 = Math.hypot(shape.dots[0].c.x, shape.dots[0].c.y);
    expect(d0).toBeGreaterThan(0.2);
    expect(Math.hypot(shape.start.x, shape.start.y)).toBeGreaterThan(d0);
    expect(Math.hypot(shape.end.x - 2, shape.end.y)).toBeGreaterThan(0.2);
    expect(pushShape(bare(0, 0), bare(2, 0), undefined, empty, m)!.dots).toHaveLength(0);
  });

  it("puts a lone pair beside its atom, not where its bonds go", () => {
    const shape = pushShape(bare(0, 0, true, [{ x: -1, y: 0 }]), bare(2, -1), undefined, empty, m)!;
    for (const d of shape.dots) expect(Math.atan2(d.c.y, d.c.x)).not.toBeCloseTo(Math.PI, 1);
    const u = Math.atan2(shape.start.y, shape.start.x);
    expect(Math.abs(Math.abs(u) - Math.PI)).toBeGreaterThan((55 * Math.PI) / 180);
  });

  it("ends at a gap's middle, where a bond forms", () => {
    const gap: PushEndAt = { gap: [{ x: 2, y: 0 }, { x: 3, y: 0 }] };
    const end = pushShape(bare(0, 0), gap, undefined, empty, m)!.end;
    expect(end.x).toBeCloseTo(2.5, 9);
    expect(end.y).toBeCloseTo(0, 9);
  });

  it("is none from a place to itself", () => {
    expect(pushShape(bare(1, 1), bare(1, 1), undefined, empty, m)).toBeNull();
  });
});

describe("an electron-pushing arrow bent by hand", () => {
  it("goes through the point its middle is dragged to, wherever its ends are", () => {
    const s = { x: 1, y: 2 };
    const e = { x: 4, y: -1 };
    const p = { x: 3, y: 2 };
    const c = controlOf(s, e, bendThrough(s, e, p));
    const at = curveAt(s, c, e, 0.5);
    expect(at.x).toBeCloseTo(p.x, 9);
    expect(at.y).toBeCloseTo(p.y, 9);
  });

  it("keeps its bend as the structure is turned", () => {
    const b = { along: 0.4, out: 0.5 };
    const turn = (p: P) => ({ x: -p.y, y: p.x });
    const s = { x: 0, y: 0 };
    const e = { x: 2, y: 1 };
    const c = controlOf(s, e, b);
    const c2 = controlOf(turn(s), turn(e), b);
    expect(c2.x).toBeCloseTo(turn(c).x, 9);
    expect(c2.y).toBeCloseTo(turn(c).y, 9);
  });

  it("leaves a bond from beside it on the side it is bent to", () => {
    const bond: PushEndAt = { bond: [{ x: 0, y: 0 }, { x: 1, y: 0 }], reach: { left: 0.1, right: 0.1 } };
    const up = pushShape(bond, bare(3, 0), { along: 0.5, out: 0.5 }, empty, m)!;
    expect(up.start.y).toBeGreaterThan(0.1);
    const down = pushShape(bond, bare(3, 0), { along: 0.5, out: -0.5 }, empty, m)!;
    expect(down.start.y).toBeLessThan(-0.1);
  });
});

describe("an electron-pushing arrow's outlines", () => {
  const shape = pushShape(bare(0, 0), bare(3, 0), { along: 0.5, out: 0.5 }, empty, m)!;

  it("are its line and its barbed head, the head's point at the end", () => {
    const [line, head] = pushOutlines(shape, false, m);
    expect(line.length).toBeGreaterThan(20);
    expect(head).toHaveLength(4);
    expect(head[0]).toEqual(shape.end);
  });

  it("put a fishhook's one barb on the outside of the curve", () => {
    const [, half] = pushOutlines(shape, true, m);
    // (bent up, the curve bulges up: its one barb is above the line it ends on)
    expect(half[1].y).toBeGreaterThan(shape.end.y);
  });
});

describe("an electron-pushing arrow as a picture writes it", () => {
  const shape = pushShape(bare(0, 0), bare(3, 0), { along: 0.5, out: 0.5 }, empty, m)!;

  it("is its line as one cubic, from the arrow's start the way the curve leaves it, and its head filled, the head's point at the end", () => {
    const { curve, head } = pushStroke(shape, false, m);
    expect(curve).toHaveLength(4);
    expect(curve[0]).toEqual(shape.start);
    const out = sub(curve[1], curve[0]);
    const own = sub(shape.c1, shape.start);
    expect(Math.abs(crossOf(out, own)) / (Math.hypot(out.x, out.y) * Math.hypot(own.x, own.y))).toBeLessThan(1e-9);
    expect(dotOf(out, own)).toBeGreaterThan(0);
    expect(head[0]).toEqual(shape.end);
  });

  it("is the curve itself where the arrow has no head", () => {
    const { curve } = pushStroke(shape, false, { ...m, headLength: 0, headWidth: 0, headInset: 0 });
    [shape.start, shape.c1, shape.c2, shape.end].forEach((p, i) => {
      expect(curve[i].x).toBeCloseTo(p.x, 9);
      expect(curve[i].y).toBeCloseTo(p.y, 9);
    });
  });

  it("is drawn on the canvas the same way: its outline's line the picture's curve, no turn in it sharper than the curve's own", () => {
    const [line] = pushOutlines(shape, false, m);
    const { curve } = pushStroke(shape, false, m);
    // (its left side, point to point: each turn small; its two sides either side of the picture's curve, half a line apart)
    const left = line.slice(0, 65);
    const right = line.slice(65, 130).reverse();
    let worst = 0;
    for (let i = 1; i + 1 < left.length; i++) {
      const a = sub(left[i], left[i - 1]);
      const b = sub(left[i + 1], left[i]);
      worst = Math.max(worst, Math.abs(Math.atan2(crossOf(a, b), dotOf(a, b))));
    }
    expect(worst).toBeLessThan(0.05);
    for (let i = 0; i <= 64; i += 8) {
      const p = cubicAt(curve, i / 64);
      expect(Math.hypot(left[i].x - p.x, left[i].y - p.y)).toBeCloseTo(m.thickness / 2, 9);
      expect(Math.hypot(right[i].x - p.x, right[i].y - p.y)).toBeCloseTo(m.thickness / 2, 9);
    }
  });
});

describe("where an electron-pushing arrow's line meets its head", () => {
  // the canvas at 100%: a bond of the style as many pixels as its length in points, at 96 to the inch
  const px = (ACS_1996.bondLengthPt * 96) / 72;
  const bentUp = pushShape(bare(0, 0), bare(3, 0), { along: 0.5, out: 0.5 }, empty, m)!;
  const bentDown = pushShape(bare(0, 0), bare(3, 0), { along: 0.5, out: -0.5 }, empty, m)!;
  // (a C=O's two electrons onto its O: a tight curl, the head as long as a good part of it)
  const co = pushShape(
    { bond: [{ x: 0, y: 0 }, { x: 1, y: 0 }], middle: { x: 0.4, y: 0 }, reach: { left: 0.11, right: 0.11 } },
    { atom: { x: 1, y: 0 }, clear: () => 0.25, bonds: [{ x: -1, y: 0 }] },
    undefined,
    empty,
    m,
  )!;
  const cases = [
    ["bent one way", bentUp],
    ["bent the other", bentDown],
    ["curled from a C=O onto its O", co],
  ] as const;
  /** The way the head points: from the middle of its back (a full head) or from its inner corner by the point (a fishhook's) to its point. */
  const axisOf = (head: P[], half: boolean) => unitOf(sub(head[0], half ? head[3] : mid(head[1], head[3])));
  const degrees = (a: P, b: P) => (Math.abs(Math.atan2(crossOf(a, b), dotOf(a, b))) * 180) / Math.PI;

  for (const [name, shape] of cases)
    for (const half of [false, true]) {
      const kind = half ? "a fishhook" : "a full head";
      it(`${name}, with ${kind}: the line ends on the head's back, going the way the head points (within 0.01 px at 400%, and 0.5 degrees)`, () => {
        const { curve, head } = pushStroke(shape, half, m);
        const [line] = pushOutlines(shape, half, m);
        const end = curve[3];
        const way = unitOf(sub(end, curve[2]));
        expect(degrees(way, axisOf(head, half))).toBeLessThan(0.5);
        // (on the middle of a full head's back; a fishhook's inner corner on the line's inner side)
        const tolerance = 0.01 / (px * 4);
        const t = m.thickness / 2;
        const inner = half ? mul(left(way), dotOf(sub(head[1], end), left(way)) > 0 ? -t : t) : { x: 0, y: 0 };
        const at = add(end, inner);
        const back = head[half ? 3 : 2];
        expect(Math.hypot(at.x - back.x, at.y - back.y)).toBeLessThan(tolerance);
        // (the canvas's line ends there too, square to the head's way)
        const ends = [line[64], line[65]];
        const middle = mid(ends[0], ends[1]);
        expect(Math.hypot(middle.x - end.x, middle.y - end.y)).toBeLessThan(tolerance);
        expect(Math.abs(dotOf(sub(ends[0], ends[1]), way))).toBeLessThan(tolerance);
        // (and the head's point is the arrow's end, where it was laid - a fishhook's on the line's inner edge there)
        if (!half) expect(head[0]).toEqual(shape.end);
        else expect(Math.hypot(head[0].x - shape.end.x - inner.x, head[0].y - shape.end.y - inner.y)).toBeLessThan(tolerance);
      });

      it(`${name}, with ${kind}: leaves no gap between line and head, a line 1 to 4 px wide at 50% to 400%`, () => {
        let gaps = 0;
        let tried = 0;
        for (const zoom of [0.5, 1, 2, 4])
          for (const width of [1, 2, 3, 4]) {
            const step = 0.05 / (px * zoom);
            const mm = { ...m, thickness: width / (px * zoom) };
            const t = mm.thickness / 2;
            const [line, head] = pushOutlines(shape, half, mm);
            const { curve } = pushStroke(shape, half, mm);
            const end = curve[3];
            const way = unitOf(sub(end, curve[2]));
            const across = left(way);
            const covered = (p: P) => inside(line, p) || inside(head, p);
            // along the line's middle, from a line's width back into it to near the head's point
            const reach = Math.hypot(shape.end.x - end.x, shape.end.y - end.y) - 3 * t;
            for (let a = -t; a <= reach; a += step) {
              tried++;
              if (!covered(add(end, mul(way, a)))) gaps++;
            }
            // and across it just behind and just ahead of where it ends, as far either side as the line and the head both
            // reach there (a fishhook's inner side closing in toward its point)
            const w = Math.min(t, (m.headWidth / 2) * (1 - m.headInset)) * 0.98;
            const ahead = Math.min(step, 0.01 * reach);
            for (const a of ahead > 0 ? [-step, ahead] : [-step])
              for (let b = -w; b <= w; b += step) {
                tried++;
                if (!covered(add(add(end, mul(way, a)), mul(across, b)))) gaps++;
              }
          }
        expect(tried).toBeGreaterThan(1000);
        expect(gaps).toBe(0);
      });
    }

  it("runs a fishhook's inner edge on to its point as one smooth edge, no corner on that side, a line 1 to 4 px wide at 50% to 400%", () => {
    for (const [, shape] of cases)
      for (const headInset of [0, m.headInset, 0.6])
        for (const zoom of [0.5, 1, 2, 4])
          for (const width of [1, 2, 3, 4]) {
            const mm = { ...m, headInset, round: false, thickness: width / (px * zoom) };
            const t = mm.thickness / 2;
            const [line, head] = pushOutlines(shape, true, mm);
            const { curve } = pushStroke(shape, true, mm);
            const heading = axisOf(head, true);
            const barb = Math.sign(crossOf(heading, sub(head[1], head[0])));
            const inner = mul(left(heading), -barb);
            // (the point half the line's width in from the curve's end)
            expect(Math.hypot(...Object.values(sub(head[0], add(shape.end, mul(inner, t)))))).toBeLessThan(1e-9);
            // (the head's own inner edge starts where the line's ends, on the line's edge: the corner of the line there)
            const corner = [line[64], line[65]].reduce((a, b) => (dotOf(sub(a, curve[3]), inner) > dotOf(sub(b, curve[3]), inner) ? a : b));
            expect(Math.hypot(...Object.values(sub(corner, head[3])))).toBeLessThan(1e-9 + 0.01 / (px * 4));
            // (and goes on the way the line's edge comes in, within half a degree)
            const before = barb > 0 ? line[line.indexOf(corner) + 1] : line[line.indexOf(corner) - 1];
            expect(degrees(sub(corner, before), heading)).toBeLessThan(2);
            // (nothing of the head further in than that edge)
            for (const p of head) expect(dotOf(sub(p, head[0]), inner)).toBeLessThan(1e-9);
            // (the line's end wholly beneath the barb: its outer corner on the head's side of the edge from the point to the barb)
            const outer = corner === line[64] ? line[65] : line[64];
            expect(barb * crossOf(sub(head[1], head[0]), sub(outer, head[0]))).toBeGreaterThan(-1e-9);
          }
  });

  it("bends the line the one way the curve bends right up to the head, never much sharper than the curve and never far off it", () => {
    for (const [, shape] of cases)
      for (const half of [false, true]) {
        const { curve } = pushStroke(shape, half, m);
        const own = [shape.start, shape.c1, shape.c2, shape.end];
        const bends = Array.from({ length: 201 }, (_, i) => bendOf(curve, i / 200));
        const ownBends = Array.from({ length: 201 }, (_, i) => bendOf(own, i / 200));
        // (one way only)
        expect(new Set(bends.filter((k) => Math.abs(k) > 1e-6).map(Math.sign)).size).toBe(1);
        expect(Math.sign(bends[200])).toBe(Math.sign(ownBends[200]));
        // (a little sharper where it must come round onto the head's way before the head - not the corner of a turn)
        expect(Math.max(...bends.map(Math.abs))).toBeLessThan(1.6 * Math.max(...ownBends.map(Math.abs)));
        // (on the curve as laid, within a twentieth of a bond)
        const laid = Array.from({ length: 801 }, (_, i) => pointAt(shape, i / 800));
        for (let i = 0; i <= 100; i++) {
          const p = cubicAt(curve, i / 100);
          expect(Math.min(...laid.map((q) => Math.hypot(q.x - p.x, q.y - p.y)))).toBeLessThan(0.05);
        }
      }
  });

  it("puts a fishhook's one barb on the outside of a tight curl, away from the way it turns", () => {
    const { head } = pushStroke(co, true, m);
    const own = [co.start, co.c1, co.c2, co.end];
    const axis = axisOf(head, true);
    // (the barb to the right of the head's way where the curve turns left, and to the left where it turns right)
    expect(Math.sign(crossOf(axis, sub(head[1], head[0])))).toBe(-Math.sign(bendOf(own, 1)));
  });
});
