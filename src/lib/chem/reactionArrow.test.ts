import { describe, expect, it } from "vitest";
import { arrowMeasures, arrowOutline, arrowPath, arrowPieces, cornerAt, pathLength, pointAlong, levelCorner, strokeOutline, type ArrowForm, type ArrowMeasures } from "./reactionArrow";
import { ACS_1996, MENO, ofBond, pt, resolveStyle } from "./style";

type P = { x: number; y: number };

/** Twice the outline's area, positive when it runs anticlockwise. */
function area2(outline: P[]): number {
  let a = 0;
  for (let i = 0; i < outline.length; i++) {
    const u = outline[i];
    const v = outline[(i + 1) % outline.length];
    a += u.x * v.y - v.x * u.y;
  }
  return a;
}

/** How far the outline reaches across, below and above, where it crosses `x`. */
function acrossAt(outline: P[], x: number): [number, number] {
  const ys: number[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    if ((a.x - x) * (b.x - x) > 0 || a.x === b.x) continue;
    ys.push(a.y + ((x - a.x) * (b.y - a.y)) / (b.x - a.x));
  }
  return [Math.min(...ys), Math.max(...ys)];
}

/** Whether `p` is inside the outline (even-odd). */
function inside(outline: P[], p: P): boolean {
  let hit = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i];
    const b = outline[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

// an arrow along +x, from (0, 0) to its point at (10, 0)
const from = { x: 0, y: 0 };
const to = { x: 10, y: 0 };
const plain: ArrowMeasures = { thickness: 0.2, headLength: 2, headWidth: 1.2, inset: 0, round: false };

describe("a reaction arrow's measures", () => {
  it("come from the style, at the drawing's bond length", () => {
    const m = arrowMeasures(ACS_1996, 1.8);
    // 0.6 pt of a 14.4 pt bond, 5 pt and 3.6 pt
    expect(m.thickness).toBeCloseTo((0.6 / 14.4) * 1.8, 9);
    expect(m.headLength).toBeCloseTo((5 / 14.4) * 1.8, 9);
    expect(m.headWidth).toBeCloseTo((3.6 / 14.4) * 1.8, 9);
    expect(m.inset).toBe(0);
    expect(m.round).toBe(false);
    expect(arrowMeasures(MENO, 1.8).round).toBe(true);
  });

  it("take the arrow's own line thickness over the bonds'", () => {
    const style = resolveStyle(ACS_1996, {
      reactionArrowThickness: pt(1.2),
      reactionArrowHeadWidth: ofBond(0.5),
      reactionArrowHeadInset: 0.3,
    });
    const m = arrowMeasures(style, 1.8);
    expect(m.thickness).toBeCloseTo((1.2 / 14.4) * 1.8, 9);
    expect(m.headWidth).toBeCloseTo(0.9, 9);
    expect(m.inset).toBe(0.3);
  });
});

describe("a reaction arrow's outline", () => {
  it("is a line into a triangle, running anticlockwise", () => {
    const o = arrowOutline(from, to, plain);
    expect(area2(o)).toBeGreaterThan(0);
    // the line, as thick as it is
    expect(acrossAt(o, 4)).toEqual([-0.1, 0.1]);
    // the head: as wide as it is at its back, to its point
    const [lo, hi] = acrossAt(o, 8.0001);
    expect(hi).toBeCloseTo(0.6, 3);
    expect(lo).toBeCloseTo(-0.6, 3);
    expect(Math.max(...o.map((p) => p.x))).toBe(10);
    expect(Math.min(...o.map((p) => p.x))).toBe(0);
  });

  it("draws the back of the head in towards its point, by its notch", () => {
    const o = arrowOutline(from, to, { ...plain, inset: 0.5 });
    expect(area2(o)).toBeGreaterThan(0);
    // its back corners are where a triangle's are
    expect(o).toContainEqual({ x: 8, y: 0.6 });
    expect(o).toContainEqual({ x: 8, y: -0.6 });
    // the line runs into the head as far as the drawn-in back, beside it
    const join = 8 + 1 * (1 - 0.1 / 0.6);
    expect(o).toContainEqual({ x: join, y: 0.1 });
    // and just in front of its back, beside the line, there is nothing
    const behind = { x: 8.3, y: 0.3 };
    expect(inside(o, behind)).toBe(false);
    expect(inside(arrowOutline(from, to, plain), behind)).toBe(true);
  });

  it("rounds its tail in a style with round ends", () => {
    const o = arrowOutline(from, to, { ...plain, round: true });
    expect(area2(o)).toBeGreaterThan(0);
    expect(Math.min(...o.map((p) => p.x))).toBeCloseTo(-0.1, 3);
  });

  it("is all head when the arrow is shorter than its head", () => {
    const o = arrowOutline(from, { x: 1, y: 0 }, plain);
    expect(o).toHaveLength(3);
    expect(area2(o)).toBeGreaterThan(0);
    expect(o).toContainEqual({ x: 0, y: 0.6 });
    expect(o).toContainEqual({ x: 1, y: 0 });
    // with a notch, what of the line there is fills it beside the line
    const notched = arrowOutline(from, { x: 1, y: 0 }, { ...plain, inset: 0.25 });
    expect(area2(notched)).toBeGreaterThan(0);
    expect(Math.min(...notched.map((p) => p.x))).toBe(0);
    expect(inside(notched, { x: 0.1, y: 0 })).toBe(true);
    expect(inside(notched, { x: 0.1, y: 0.3 })).toBe(false);
  });

  it("keeps the head no narrower than the line", () => {
    const o = arrowOutline(from, to, { ...plain, thickness: 2, headWidth: 1 });
    const [lo, hi] = acrossAt(o, 8.0001);
    expect(hi).toBeCloseTo(1, 3);
    expect(lo).toBeCloseTo(-1, 3);
  });

  it("points the way it is drawn", () => {
    const o = arrowOutline({ x: 0, y: 0 }, { x: 0, y: -10 }, plain);
    expect(area2(o)).toBeGreaterThan(0);
    expect(Math.min(...o.map((p) => p.y))).toBeCloseTo(-10, 9);
  });

  it("is nothing for an arrow of no length", () => {
    expect(arrowOutline(from, from, plain)).toEqual([]);
  });
});

describe("an arrow's kinds, heads, dashes, weight and corners", () => {
  const xs = (o: P[]) => o.map((p) => p.x);
  const ys = (o: P[]) => o.map((p) => p.y);

  it("draws a reaction arrow, straight, single and solid, as the one outline it was", () => {
    expect(arrowPieces(from, to, {}, plain)).toEqual([arrowOutline(from, to, plain)]);
  });

  it("puts a head at either end where it has two, its line between them", () => {
    const pieces = arrowPieces(from, to, { heads: 2 }, plain);
    const heads = pieces.filter((o) => o.length === 3);
    expect(heads).toHaveLength(2);
    expect(heads.map((o) => Math.min(...xs(o)))).toContain(0);
    expect(heads.map((o) => Math.max(...xs(o)))).toContain(10);
    // (the line stops inside both heads)
    const line = pieces.find((o) => o.length !== 3)!;
    expect(Math.min(...xs(line))).toBeGreaterThan(0);
    expect(Math.max(...xs(line))).toBeLessThan(10);
  });

  it("draws an equilibrium as two lines either side, each with a half head on its outer side, pointing either way", () => {
    const pieces = arrowPieces(from, to, { kind: "equilibrium" }, plain);
    const lines = pieces.filter((o) => o.length === 4);
    const halves = pieces.filter((o) => o.length === 3);
    expect(lines).toHaveLength(2);
    expect(halves).toHaveLength(2);
    // the upper (to the left of the way it points) reaches its point; the lower its tail
    const upper = halves.find((o) => Math.min(...ys(o)) > 0)!;
    const lower = halves.find((o) => Math.max(...ys(o)) < 0)!;
    expect(Math.max(...xs(upper))).toBeCloseTo(10, 9);
    expect(Math.min(...xs(lower))).toBeCloseTo(0, 9);
    // (a half head: outward of its line only)
    expect(Math.max(...ys(upper))).toBeGreaterThan(Math.max(...lines.flatMap(ys)));
    // full heads, as a choice
    expect(arrowPieces(from, to, { kind: "equilibrium", full: true }, plain).filter((o) => o.length === 3)).toHaveLength(2);
  });

  it("draws a retrosynthetic arrow as two lines and an open head spanning them", () => {
    const pieces = arrowPieces(from, to, { kind: "retrosynthetic" }, plain);
    expect(pieces).toHaveLength(3);
    const head = pieces[2];
    expect(Math.max(...xs(head))).toBeGreaterThan(9.9);
    const span = Math.max(...ys(head)) - Math.min(...ys(head));
    const lines = Math.max(...pieces.slice(0, 2).flatMap(ys)) - Math.min(...pieces.slice(0, 2).flatMap(ys));
    expect(span).toBeGreaterThan(lines);
  });

  it("crosses out a reaction that does not go at its middle", () => {
    const pieces = arrowPieces(from, to, { kind: "noReaction" }, plain);
    const cross = pieces.slice(-2);
    for (const o of cross) {
      const mx = (Math.min(...xs(o)) + Math.max(...xs(o))) / 2;
      expect(mx).toBeCloseTo(5, 6);
    }
  });

  it("breaks a dashed line into dashes, its head whole", () => {
    const pieces = arrowPieces(from, to, { dash: true }, plain);
    expect(pieces.length).toBeGreaterThan(4);
    expect(pieces.filter((o) => o.length === 3)).toHaveLength(1);
  });

  it("weighs its line: thin and thick as shares of the regular", () => {
    const wide = (o: P[]) => Math.max(...ys(o)) - Math.min(...ys(o));
    const line = (w: "thin" | "thick") => arrowPieces(from, to, { weight: w }, plain)[0];
    expect(wide(line("thick"))).toBeCloseTo(2 * plain.thickness, 6);
    expect(wide(line("thin"))).toBeCloseTo(0.6 * plain.thickness, 6);
  });

  it("turns at its corners, each a share along it and a distance across it, kept as it moves and grows", () => {
    const corners = [{ along: 0.5, across: 2 }];
    const path = arrowPath(from, to, corners);
    expect(path).toEqual([from, { x: 5, y: 2 }, to]);
    expect(cornerAt(from, to, { x: 5, y: 2 })).toEqual({ along: 0.5, across: 2 });
    // (twice as long, turned a quarter: the corner with it)
    const turned = arrowPath({ x: 0, y: 0 }, { x: 0, y: 20 }, corners);
    expect(turned[1].x).toBeCloseTo(-2, 9);
    expect(turned[1].y).toBeCloseTo(10, 9);
    expect(pathLength(path)).toBeCloseTo(2 * Math.hypot(5, 2), 9);
    // its head along its last stretch
    const pieces = arrowPieces(from, to, { corners }, plain);
    const head = pieces.find((o) => o.length === 3)!;
    expect(head).toContainEqual(to);
    expect(Math.max(...ys(head))).toBeGreaterThan(0);
  });

  it("strokes a line through points as one outline round it, mitred at its corners", () => {
    const o = strokeOutline([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }], 0.2);
    expect(o).toHaveLength(6);
    expect(Math.abs(area2(o)) / 2).toBeCloseTo(0.2 * 8, 6);
  });
});

describe("where a reaction arrow's line meets its head", () => {
  // Meno's arrow, a bond 1.8 long (19.2 px at 100%): its line 1 to 4 px wide at 50% to 400%, the back of its head
  // drawn in from not at all to as deep as it goes
  const B = 1.8;
  const meno = arrowMeasures(MENO, B);
  const measures: ArrowMeasures[] = [];
  for (const inset of [0, meno.inset, 0.5, 0.9])
    for (const zoom of [0.5, 1, 2, 4]) for (const px of [1, 2, 3, 4]) measures.push({ ...meno, inset, thickness: px / ((19.2 / B) * zoom) });
  const tail = { x: 0, y: 0 };
  const point = { x: 3 * B, y: 0 };
  const L = point.x;
  const unit = (a: P, b: P) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  /** Its line's half thickness, and its heads' length, half width and how deep their backs are drawn in, as the arrow's form has them. */
  const sizes = (form: ArrowForm, m: ArrowMeasures, total: number) => {
    const share = form.weight === "thick" ? 2 : form.weight === "thin" ? 0.6 : 1;
    const grow = share > 1 ? (1 + share) / 2 : 1;
    const t = (m.thickness * share) / 2;
    const h = Math.min(m.headLength * grow, total / (form.heads === 2 && !form.kind ? 2 : 1));
    return { t, h, w: Math.max((m.headWidth * grow) / 2, t), d: Math.min(m.inset, 0.9) * h };
  };
  type Sizes = ReturnType<typeof sizes>;
  /** A head: its point, the way it points, whether it is a half head - on its left, as an equilibrium's are. */
  type Head = { tip: P; u: P; half: boolean };
  /** The heads of an arrow along `path`, as its form puts them. */
  const headsOf = (form: ArrowForm, path: P[], s: Sizes): Head[] => {
    const n = path.length;
    if (form.kind === "equilibrium") {
      // (two lines a little apart, each its head at its own end: the upper's at the point, the lower's back at the tail)
      const g = Math.max(1.3 * s.w, 5 * s.t);
      const way = unit(path[0], path[1]);
      const left = { x: -way.y, y: way.x };
      return [
        { tip: { x: path[n - 1].x + (left.x * g) / 2, y: path[n - 1].y + (left.y * g) / 2 }, u: way, half: !form.full },
        { tip: { x: path[0].x - (left.x * g) / 2, y: path[0].y - (left.y * g) / 2 }, u: { x: -way.x, y: -way.y }, half: !form.full },
      ];
    }
    const heads = [{ tip: path[n - 1], u: unit(path[n - 2], path[n - 1]), half: false }];
    if (form.heads === 2) heads.push({ tip: path[0], u: unit(path[1], path[0]), half: false });
    return heads;
  };
  const near = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-9;
  const inked = (pieces: P[][], p: P) => pieces.some((o) => inside(o, p));

  /**
   * Of the line's width behind a head, from twice the head's length back
   * up to the head's sides - or on a half head's other side up to where
   * the line ends, halfway along the head - the points not inked: the
   * seam between line and head, where there is one.
   */
  const bare = (pieces: P[][], head: Head, s: Sizes): P[] => {
    const n = { x: -head.u.y, y: head.u.x };
    const missed: P[] = [];
    for (let i = -10; i <= 10; i++) {
      const c = ((0.98 * i) / 10) * s.t;
      const under = !head.half || c > 0;
      const stop = (under ? (s.h * Math.abs(c)) / s.w : s.h - Math.max(s.h / 2, s.d)) + 1e-6 * s.h;
      for (let k = 0; k <= 400; k++) {
        const back = stop + ((2 * s.h - stop) * k) / 400;
        const p = { x: head.tip.x - head.u.x * back + n.x * c, y: head.tip.y - head.u.y * back + n.y * c };
        if (!inked(pieces, p)) missed.push(p);
      }
    }
    return missed;
  };

  /** The corners of the line running into a head that lie beside the head, outside it: where the line's end would show. */
  const showing = (pieces: P[][], head: Head, s: Sizes): P[] => {
    const n = { x: -head.u.y, y: head.u.x };
    const lines = pieces.filter((o) => !o.some((p) => near(p, head.tip)));
    return lines.flatMap((o) =>
      o.filter((p) => {
        const back = (head.tip.x - p.x) * head.u.x + (head.tip.y - p.y) * head.u.y;
        const c = (p.x - head.tip.x) * n.x + (p.y - head.tip.y) * n.y;
        // (this line's own, along the head's span, on a side the head covers)
        if (Math.abs(c) > s.t + 1e-9 || back >= s.h - 1e-9 || (head.half && c <= 0)) return false;
        return Math.abs(c) > (s.w * back) / s.h + 1e-9;
      }),
    );
  };

  const forms: [string, ArrowForm][] = [
    ["one head, thick", { weight: "thick" }],
    ["one head, thin", { weight: "thin" }],
    ["a head at either end", { heads: 2 }],
    ["a reaction that does not go", { kind: "noReaction" }],
    ["an equilibrium's half heads", { kind: "equilibrium" }],
    ["an equilibrium's whole heads", { kind: "equilibrium", full: true }],
    ["a cornered arrow's last stretch", { corners: [{ along: 0.5, across: B }] }],
    ["a cornered arrow with a head at either end", { heads: 2, corners: [{ along: 0.5, across: B }] }],
  ];

  it.each(forms)("runs on into its head with nothing showing between them, at every width and zoom: %s", (_name, form) => {
    for (const m of measures) {
      const path = arrowPath(tail, point, form.corners);
      const s = sizes(form, m, pathLength(path));
      const pieces = arrowPieces(tail, point, form, m);
      for (const head of headsOf(form, path, s)) {
        expect(bare(pieces, head, s)).toEqual([]);
        expect(showing(pieces, head, s)).toEqual([]);
      }
    }
  });

  it("ends its line on the middle of the head's back, square across the head's axis", () => {
    // (Meno's own: its line 1 px wide at 100%)
    for (const form of [{ heads: 2 }, { kind: "equilibrium", full: true }, { corners: [{ along: 0.5, across: B }] }] as ArrowForm[]) {
      const path = arrowPath(tail, point, form.corners);
      const s = sizes(form, meno, pathLength(path));
      const pieces = arrowPieces(tail, point, form, meno);
      for (const head of headsOf(form, path, s)) {
        const notch = { x: head.tip.x - head.u.x * (s.h - s.d), y: head.tip.y - head.u.y * (s.h - s.d) };
        const n = { x: -head.u.y, y: head.u.x };
        // (the line's two corners there, either side of the notch, a half thickness off)
        const ends = pieces.filter((o) => !o.some((p) => near(p, head.tip))).flatMap((o) => o).filter((p) => Math.abs((p.x - notch.x) * head.u.x + (p.y - notch.y) * head.u.y) < 1e-9);
        expect(ends.map((p) => (p.x - notch.x) * n.x + (p.y - notch.y) * n.y).sort((a, b) => a - b)).toEqual([expect.closeTo(-s.t, 9), expect.closeTo(s.t, 9)]);
      }
    }
  });

  it("keeps its line on to its last corner where its head reaches back past it", () => {
    // (a corner just over the point: the last stretch straight down, shorter than the head, the line coming in level)
    const s0 = sizes({}, meno, L);
    const form: ArrowForm = { corners: [{ along: 1, across: 0.15 * s0.h }] };
    const path = arrowPath(tail, point, form.corners);
    const pieces = arrowPieces(tail, point, form, meno);
    const total = pathLength(path);
    const missed = Array.from({ length: 2001 }, (_, i) => pointAlong(path, 1e-6 + ((total - 2e-6) * i) / 2000).at).filter((p) => !inked(pieces, p));
    expect(missed).toEqual([]);
  });
});

describe("a corner dragged level or plumb", () => {
  // (a stretch lies on the page's horizontal or vertical, whatever way the arrow itself lies)
  const near = 0.5;
  it("makes the L whose stretches are one level and one plumb between ends lying on a slant", () => {
    const p = { x: 0, y: 0 };
    const q = { x: 4, y: 3 };
    // (near the corner under the head: x as the head's, y as the tail's)
    expect(levelCorner(p, q, { x: 3.8, y: 0.3 }, near)).toEqual({ x: 4, y: 0 });
    // (near the corner over the tail: x as the tail's, y as the head's)
    expect(levelCorner(p, q, { x: -0.2, y: 3.4 }, near)).toEqual({ x: 0, y: 3 });
  });
  it("snaps each coordinate alone: one stretch level, the other free", () => {
    const p = { x: 0, y: 0 };
    const q = { x: 4, y: 3 };
    expect(levelCorner(p, q, { x: 2, y: 0.2 }, near)).toEqual({ x: 2, y: 0 });
    expect(levelCorner(p, q, { x: 0.3, y: 1.5 }, near)).toEqual({ x: 0, y: 1.5 });
  });
  it("leaves a pointer that is not near level or plumb with a neighbour where it is", () => {
    const p = { x: 0, y: 0 };
    const q = { x: 4, y: 3 };
    expect(levelCorner(p, q, { x: 2, y: 1.5 }, near)).toEqual({ x: 2, y: 1.5 });
  });
  it("takes the nearer of the two when both are within reach", () => {
    expect(levelCorner({ x: 0, y: 0 }, { x: 0.6, y: 3 }, { x: 0.4, y: 1 }, near)).toEqual({ x: 0.6, y: 1 });
  });
  it("lets a stretch be plumb from the tail of an arrow that lies level", () => {
    expect(levelCorner({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0.2, y: 3 }, near)).toEqual({ x: 0, y: 3 });
  });
});
