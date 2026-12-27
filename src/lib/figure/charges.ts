/**
 * Charges drawn in a ring beside an atom, as Meno draws them and many
 * papers do: a small circle - Meno's, a few dozen short pieces round it -
 * with a "+" (two strokes crossing) or a "-" (one) in it. Or the ring drawn
 * as filled outlines, as some papers have it: ONE filled ring, its outer and
 * its inner circle in one path, the sign another filled shape in its hole.
 * Read as the charge of the atom it is by, and nothing else: never a bond, a
 * hash's stroke, a scheme's "+" sign, nor a letter O. Or the ring one circle
 * stroked, the sign lines in it - or a letter, which the figure's words have
 * (`circledSigns`).
 */
import { narrowestBox, type Blob, type Curve, type FigureLetter, type Point, type Shapes, type Stroke, type Wedge } from "./drawn";

/** A charge drawn in a ring: its middle, its ring's radius, its sign, and what it is drawn with. */
export type ChargeMark = { at: Point; r: number; charge: 1 | -1; of: object[] };

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const mid = (p: Point, q: Point): Point => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });

/** How large a piece of a ring is at most, in bonds; how near the next; how many make one; how large a ring is, at least and at most. */
const PIECE = 0.12;
const NEXT = 0.12;
const LEAST_PIECES = 8;
const RING = [0.05, 0.5] as const;
/** How many of the nearest pieces each is joined to: its ring's, on either side, before another ring's set close by. */
const NEAREST = 3;
/** How much of a ring may be missing, at most, in radians (a box drawn across one may cut some off). */
const OPEN = (2 * Math.PI) / 3;
/** How long a minus drawn as one stroke is at least, for its width. */
const SLIM = 3;

/**
 * A ring drawn as one filled outline is a charge's only where all of these hold - what no letter has (an O, a Q, a zero, a D, an o: nothing
 * in its hole, or not round):
 * - its two outlines are circles: each point of each off its circle by `ROUND` of its radius at most (an O's, a zero's oval, a D's flat side
 *   are not), the two about one middle, `SAME_MIDDLE` of the outer radius apart at most (a C, a crescent are not);
 * - it has a hole: the inner circle `HOLE` of the outer across (less is a disc with a speck in it, more a hairline);
 * - its outer radius is a charge ring's, as Meno's own ring of pieces is (`RING`, in bonds);
 * - its sign lies wholly in the hole, within `IN_HOLE` of the hole's radius of its middle (a sign by the ring, or over its edge, is not in it),
 *   its own middle within `SIGN_OFF` of the hole's radius of the ring's, and it reaches across `SIGN_SIZE` of the hole's radius at least (a
 *   speck is no sign);
 * - the sign is one filled shape - a cross for a "+" (as long as it is wide, within `SQUARE`, its box filled `CROSS_FILL`: a dot fills more),
 *   a bar for a "-" (`BAR` times as long as it is wide or more, its box filled `BAR_FILL` or more) - or one line for a "-", two square to
 *   each other for a "+", as in a ring of pieces; and nothing else lies in the hole.
 * In a small picture the outlines go in steps of a pixel, off their circles by up to `STEPS_OFF` of one, `ROUND_TRACED` of the radius at most; a
 * "+" may be a pixel thick, filling less of its box, or touch its ring, the two traced as one shape: both read by where the ink is (`signByInk`).
 */
const ROUND = 0.1;
const ROUND_TRACED = 0.2;
const STEPS_OFF = 1.25;
const SAME_MIDDLE = 0.1;
const HOLE = [0.5, 0.95] as const;
const IN_HOLE = 0.95;
const SIGN_OFF = 0.25;
const SIGN_SIZE = 0.6;
const SQUARE = 1.3;
const CROSS_FILL = [0.3, 0.7] as const;
const BAR = 2.5;
const BAR_FILL = 0.7;
/** Where a sign that touches its ring has ink, where it has none beside it, and where the ring itself is, in the ring's radius from its middle. */
const ARM = [0.05, 0.15, 0.25, 0.35, 0.45] as const;
const CLEAR = [0.4, 0.5, 0.6] as const;
const EDGE = [0.8, 0.86, 0.92, 0.98] as const;

/** The circle nearest `points`, by least squares (x² + y² + Dx + Ey + F = 0); none for points all in a line. */
export function circleThrough(points: readonly Point[]): { at: Point; r: number } | null {
  // (about their mean: there x and y sum to nothing, F is minus the mean x² + y², and D, E come of the 2 x 2 rest)
  const m = { x: points.reduce((t, p) => t + p.x, 0) / points.length, y: points.reduce((t, p) => t + p.y, 0) / points.length };
  let xx = 0, xy = 0, yy = 0, xz = 0, yz = 0, z = 0;
  for (const p of points) {
    const x = p.x - m.x, y = p.y - m.y, zz = x * x + y * y;
    xx += x * x; xy += x * y; yy += y * y; xz += x * zz; yz += y * zz; z += zz;
  }
  const det = xx * yy - xy * xy;
  if (Math.abs(det) < 1e-12) return null;
  const d = -(xz * yy - yz * xy) / det, e = -(yz * xx - xz * xy) / det;
  const r = Math.sqrt((d * d + e * e) / 4 + z / points.length);
  return Number.isFinite(r) ? { at: { x: m.x - d / 2, y: m.y - e / 2 }, r } : null;
}

/** A polygon's area, unsigned. */
function areaOf(pts: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
    s += p.x * q.y - q.x * p.y;
  }
  return Math.abs(s) / 2;
}

/** A closed outline as a circle: its middle and radius, where each of its points lies on it within `ROUND` of the radius, or, of a picture's, its pixels `step` wide, near a pixel. */
function roundOutline(pts: readonly Point[], step = 0): { at: Point; r: number } | null {
  const c = pts.length >= 6 ? circleThrough(pts) : null;
  return c && pts.every((p) => Math.abs(dist(p, c.at) - c.r) <= Math.max(ROUND * c.r, Math.min(STEPS_OFF * step, ROUND_TRACED * c.r))) ? c : null;
}

/** Whether a shape has ink at `p`: within an odd number of its outlines. */
function inkAt(parts: readonly (readonly Point[])[], p: Point): boolean {
  let n = 0;
  for (const o of parts) for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (o[i].y > p.y !== o[j].y > p.y && p.x < ((o[j].x - o[i].x) * (p.y - o[i].y)) / (o[j].y - o[i].y) + o[i].x) n++;
  return n % 2 === 1;
}

/** How many of the places `shares` of `r` out from `at`, `deg` round, a shape has ink at. */
const inked = (parts: readonly (readonly Point[])[], { at, r }: { at: Point; r: number }, deg: number, shares: readonly number[]) =>
  shares.filter((k) => inkAt(parts, { x: at.x + k * r * Math.cos((deg * Math.PI) / 180), y: at.y + k * r * Math.sin((deg * Math.PI) / 180) })).length;

/**
 * The sign a shape of a small picture is in a ring round `ring.at`, by its ink: from the middle out to either side, and up and down too for a "+" or
 * none there for a "-", and none on the four slants between - a letter in a ring has ink on those, or none at its middle.
 */
function signByInk(parts: readonly (readonly Point[])[], ring: { at: Point; r: number }): 1 | -1 | null {
  const arm = (deg: number) => inked(parts, ring, deg, ARM) === ARM.length;
  const clear = (deg: number) => inked(parts, ring, deg, CLEAR) === 0;
  if (!arm(0) || !arm(180) || ![45, 135, 225, 315].every(clear)) return null;
  return arm(90) && arm(270) ? 1 : clear(90) && clear(270) ? -1 : null;
}

/** The sign of a charge whose ring it touches in a small picture, the two traced as one shape, round outside. */
function joinedSign(ring: Blob, bond: number): { at: Point; r: number; charge: 1 | -1 } | null {
  if (!ring.step || ring.parts.length < 2) return null;
  const outer = roundOutline(ring.parts.reduce((a, b) => (areaOf(b) > areaOf(a) ? b : a)), ring.step);
  if (!outer || outer.r < RING[0] * bond || outer.r > RING[1] * bond || ![45, 135, 225, 315].every((deg) => inked(ring.parts, outer, deg, EDGE) > 0)) return null;
  const charge = signByInk(ring.parts, outer);
  return charge && { ...outer, charge };
}

/** The charges `shapes` draw as one filled ring each - its outer and its inner circle - with a sign in its hole (the rule above). */
function outlineMarks(shapes: Shapes, bond: number): ChargeMark[] {
  const marks: ChargeMark[] = [];
  const pointsOf = (o: Blob | Stroke | Wedge): readonly Point[] => ("pts" in o ? o.pts : "tip" in o ? (o.outline ?? [o.tip, o.base]) : (o.outline ?? [o.a, o.b]));
  for (const ring of shapes.blobs) {
    const joined = joinedSign(ring, bond);
    if (joined) marks.push({ ...joined, of: [ring] });
    if (joined || ring.parts.length !== 2) continue;
    const [outer, inner] = ring.parts.map((p) => roundOutline(p, ring.step)).sort((a, b) => (b?.r ?? 0) - (a?.r ?? 0));
    if (!outer || !inner) continue;
    const { at, r } = outer;
    if (r < RING[0] * bond || r > RING[1] * bond || dist(outer.at, inner.at) > SAME_MIDDLE * r || inner.r < HOLE[0] * r || inner.r > HOLE[1] * r) continue;
    const hole = inner.r;
    // (what lies in its hole: wholly in it, nothing reaching in from outside counted; in a picture, whose sign may end a pixel's part short of its ring, up to it)
    const reach = ring.step ? hole : IN_HOLE * hole;
    const within = (o: Blob | Stroke | Wedge) => o !== ring && pointsOf(o).every((p) => dist(p, at) < reach);
    const blobs = shapes.blobs.filter(within);
    const strokes = shapes.strokes.filter(within);
    if (shapes.wedges.some(within)) continue;
    // (a plus drawn as one filled cross may have been read as its bars too, as a chain's outline is: those are the cross's)
    const own = (s: Stroke) => blobs.length === 1 && s.chain != null && s.chain === blobs[0].chain;
    const lines = strokes.filter((s) => !own(s));
    let charge: 1 | -1 | null = null;
    let sign: Point[] = [];
    if (blobs.length === 1 && !lines.length && blobs[0].parts.length === 1) {
      const n = narrowestBox(blobs[0].pts);
      const fill = n.long * n.short ? areaOf(blobs[0].pts) / (n.long * n.short) : 0;
      if (n.long <= SQUARE * n.short && fill >= CROSS_FILL[0] && fill <= CROSS_FILL[1]) charge = 1;
      else if (ring.step && fill < CROSS_FILL[0] && signByInk(blobs[0].parts, { at: n.mid, r }) === 1) charge = 1;
      else if (n.long >= BAR * n.short && fill >= BAR_FILL) charge = -1;
      sign = blobs[0].pts;
    } else if (!blobs.length && (lines.length === 1 || lines.length === 2)) {
      const [s, t] = lines;
      const square = !t || Math.abs(((s.b.x - s.a.x) * (t.b.x - t.a.x) + (s.b.y - s.a.y) * (t.b.y - t.a.y)) / (dist(s.a, s.b) * dist(t.a, t.b))) <= 0.3;
      if (square) charge = t ? 1 : -1;
      sign = lines.flatMap((l) => [...pointsOf(l)]);
    }
    if (!charge) continue;
    // (the sign's middle at the ring's, and across most of the hole)
    const xs = sign.map((p) => p.x), ys = sign.map((p) => p.y);
    const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    if (dist(middle, at) > SIGN_OFF * hole || Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < SIGN_SIZE * hole) continue;
    marks.push({ at, r, charge, of: [ring, ...blobs, ...strokes] });
  }
  return marks;
}

/** The charges `shapes` draw in rings, a figure's bonds `bond` long. */
export function chargeMarks(shapes: Shapes, bond: number): ChargeMark[] {
  if (!bond) return [];
  // (a ring drawn as one filled outline, its sign in its hole, first: taken before the outline letters are matched, never an O)
  const outlined = outlineMarks(shapes, bond);
  const taken = new Set(outlined.flatMap((m) => m.of));
  // the rings' pieces: small filled shapes, however they were read
  const pieces: { p: Point; of: object }[] = [];
  for (const b of shapes.blobs) {
    if (taken.has(b)) continue;
    if (Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]) < PIECE * bond) pieces.push({ p: { x: (b.box[0] + b.box[2]) / 2, y: (b.box[1] + b.box[3]) / 2 }, of: b });
  }
  for (const w of shapes.wedges) if (dist(w.tip, w.base) < PIECE * bond) pieces.push({ p: mid(w.tip, w.base), of: w });
  for (const s of shapes.strokes) if (s.outline && !taken.has(s) && dist(s.a, s.b) < PIECE * bond) pieces.push({ p: mid(s.a, s.b), of: s });
  // (each with its nearest: a ring of them one group, apart from another ring set close by)
  const group = pieces.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  for (let i = 0; i < pieces.length; i++) {
    const near = pieces
      .map((q, j) => ({ j, d: dist(pieces[i].p, q.p) }))
      .filter((n) => n.j !== i && n.d < NEXT * bond)
      .sort((a, b) => a.d - b.d)
      .slice(0, NEAREST);
    for (const n of near) group[root(i)] = root(n.j);
  }
  const groups = new Map<number, typeof pieces>();
  pieces.forEach((p, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), p]));
  const marks: ChargeMark[] = [...outlined];
  const rings: { at: Point; r: number; of: object[] }[] = [];
  for (const ring of groups.values()) {
    if (ring.length < LEAST_PIECES) continue;
    // a ring: its pieces as far from its middle, round most of it
    const circle = circleThrough(ring.map((q) => q.p));
    if (!circle) continue;
    const { at, r } = circle;
    if (r < RING[0] * bond || r > RING[1] * bond || ring.some((q) => Math.abs(dist(q.p, at) - r) > 0.25 * r)) continue;
    const angles = ring.map((q) => Math.atan2(q.p.y - at.y, q.p.x - at.x)).sort((a, b) => a - b);
    const gaps = angles.map((a, i) => (i ? a - angles[i - 1] : a + 2 * Math.PI - angles[angles.length - 1]));
    if (Math.max(...gaps) > OPEN) continue;
    rings.push({ at, r, of: ring.map((q) => q.of) });
  }
  // (or one circle, stroked)
  for (const c of shapes.curves) {
    const ring = signRing(c, bond);
    if (ring) rings.push({ ...ring, of: [c] });
  }
  for (const { at, r, of } of rings) {
    // its sign: one stroke across its middle, and another square to it for a "+" (however the page is turned). A line a bond goes on from is
    // a bond itself, with a circle drawn round it
    const goesOn = (s: Stroke) =>
      [s.a, s.b].some((e) => {
        const by = (p: Point, q: Point) => (dist(p, e) < 0.1 * r && dist(q, at) > r) || (dist(q, e) < 0.1 * r && dist(p, at) > r);
        return shapes.strokes.some((t) => t !== s && by(t.a, t.b)) || shapes.wedges.some((w) => by(w.tip, w.base));
      });
    const inside = shapes.strokes.filter((s) => !s.outline && !taken.has(s) && dist(s.a, at) < 0.95 * r && dist(s.b, at) < 0.95 * r && dist(s.a, s.b) > 0.5 * r && !goesOn(s));
    if (inside.length < 1 || inside.length > 2 || inside.some((s) => dist(mid(s.a, s.b), at) > 0.3 * r)) continue;
    // (a minus is a slim bar: one as thick as this is a sign not read, a "+" run together in a small picture)
    if (inside.length === 1 && dist(inside[0].a, inside[0].b) < SLIM * inside[0].w) continue;
    if (inside.length === 2) {
      const [s, t] = inside;
      const cos = ((s.b.x - s.a.x) * (t.b.x - t.a.x) + (s.b.y - s.a.y) * (t.b.y - t.a.y)) / (dist(s.a, s.b) * dist(t.a, t.b));
      if (Math.abs(cos) > 0.3) continue;
    }
    marks.push({ at, r, charge: inside.length === 2 ? 1 : -1, of: [...of, ...inside] });
  }
  return marks;
}

/** A closed curve that is a circle a charge's ring is as large as, its middle and radius; else null. */
export function signRing(c: Curve, bond: number): { at: Point; r: number } | null {
  if (!c.closed || c.pts.length < LEAST_PIECES) return null;
  const ring = circleThrough(c.pts);
  return ring && ring.r >= RING[0] * bond && ring.r <= RING[1] * bond && c.pts.every((p) => Math.abs(dist(p, ring.at) - ring.r) < ROUND * ring.r) ? ring : null;
}

/** The charges whose ring is a circle stroked and whose sign is a letter in it, a "+" or a minus, and those letters. */
export function circledSigns(shapes: Shapes, letters: readonly FigureLetter[], bond: number): { marks: ChargeMark[]; letters: Set<FigureLetter> } {
  const marks: ChargeMark[] = [];
  const taken = new Set<FigureLetter>();
  if (bond)
    for (const c of shapes.curves) {
      const ring = signRing(c, bond);
      if (!ring) continue;
      const inside = letters.filter((l) => dist({ x: (l.box[0] + l.box[2]) / 2, y: (l.box[1] + l.box[3]) / 2 }, ring.at) < ring.r);
      if (inside.length !== 1 || !/^[+\-\u2212\u2013]$/.test(inside[0].c)) continue;
      taken.add(inside[0]);
      marks.push({ ...ring, charge: inside[0].c === "+" ? 1 : -1, of: [c] });
    }
  return { marks, letters: taken };
}

/** How far a sign in its ring stands from the letters before and after it in one label, at most, in their size: closer than two labels do. */
const IN_LABEL = 0.3;

/**
 * The charges written within a label, a letter of it on either side - Me3N+H2C, CH(NH3+)CO2- - each as the letter it stands for, so that the
 * label is one word: a ring between two letters of one line, near both. One at a label's end is its atom's, and stays a mark.
 */
export function signsWithin(marks: readonly ChargeMark[], letters: readonly FigureLetter[]): Map<ChargeMark, FigureLetter> {
  const out = new Map<ChargeMark, FigureLetter>();
  for (const m of marks) {
    const by = (gap: (l: FigureLetter) => number) =>
      letters
        // (a count set low, before it, begins under it)
        .filter((l) => l.box[1] < m.at.y + 2 * m.r && l.box[3] > m.at.y - m.r && gap(l) > -0.5 * m.r && gap(l) < IN_LABEL * l.size)
        .sort((a, b) => gap(a) - gap(b))[0];
    const [before, after] = [by((l) => m.at.x - m.r - l.box[2]), by((l) => l.box[0] - m.at.x - m.r)];
    // (on one line: a count's foot is a little under it, another line's a whole letter)
    if (!before || !after || Math.abs(before.box[3] - after.box[3]) > 0.5 * Math.max(before.size, after.size)) continue;
    const high = m.charge === 1 ? m.r : 0.3 * m.r;
    out.set(m, { c: m.charge === 1 ? "+" : "\u2212", box: [m.at.x - m.r, m.at.y - high, m.at.x + m.r, m.at.y + high], at: [m.at.x - m.r, m.at.y + m.r], size: 2 * m.r });
  }
  return out;
}

/** `shapes` without what the charges `marks` are drawn with. */
export function withoutMarks(shapes: Shapes, marks: readonly ChargeMark[]): Shapes {
  if (!marks.length) return shapes;
  const used = new Set(marks.flatMap((m) => m.of));
  return {
    ...shapes,
    strokes: shapes.strokes.filter((s) => !used.has(s)),
    wedges: shapes.wedges.filter((w) => !used.has(w)),
    curves: shapes.curves.filter((c) => !used.has(c)),
    blobs: shapes.blobs.filter((b) => !used.has(b)),
  };
}
