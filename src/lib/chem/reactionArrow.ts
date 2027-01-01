// (Meno's own sine, cosine, angle and length: an arrow is drawn to the same digits in every engine)
import * as own from "../ownMath";
import { bondFraction, type DrawingStyle, type Length } from "./style";

/**
 * How a reaction arrow is drawn: its line, and its head - a triangle, or
 * one whose back is drawn in towards its point - as one outline, so that
 * the canvas and the settings' preview draw the same arrow.
 */

type P = { x: number; y: number };

/** The settings a reaction arrow is drawn by; an arrow may set any of them for itself. */
export const ARROW_SETTINGS = [
  "reactionArrowThickness",
  "reactionArrowHeadLength",
  "reactionArrowHeadWidth",
  "reactionArrowHeadInset",
] as const satisfies readonly (keyof DrawingStyle)[];

export type ArrowSetting = (typeof ARROW_SETTINGS)[number];

/** What an arrow sets for itself, over the drawing style. */
export type ArrowLook = Partial<Pick<DrawingStyle, ArrowSetting>>;

/** A reaction arrow's measures, in the drawing's units. */
export type ArrowMeasures = {
  thickness: number;
  headLength: number;
  headWidth: number;
  /** How far the head's back is drawn in, as a fraction of its length. */
  inset: number;
  /** Whether its tail and its corners are round, as every end and join is in a style with round ends. */
  round: boolean;
};

/** The deepest the head's back is drawn in: further, and it is no head. */
const MAX_INSET = 0.9;

/** The measures `style` gives a reaction arrow, with a bond `bondLength` long in the drawing's units. */
export function arrowMeasures(style: DrawingStyle, bondLength: number): ArrowMeasures {
  const at = (l: Length) => bondFraction(l, style) * bondLength;
  return {
    thickness: at(style.reactionArrowThickness ?? style.lineThickness),
    headLength: at(style.reactionArrowHeadLength),
    headWidth: at(style.reactionArrowHeadWidth),
    inset: style.reactionArrowHeadInset,
    round: style.ends === "round",
  };
}

/**
 * The outline of a reaction arrow from `from` to its point at `to`,
 * anticlockwise: its line, ending inside the head, and the head. The head
 * is no narrower than the line and no longer than the arrow: on an arrow
 * shorter than its head, it is all head, with the line in its notch.
 */
export function arrowOutline(from: P, to: P, m: ArrowMeasures): P[] {
  const len = own.hypot(to.x - from.x, to.y - from.y);
  if (!(len > 0)) return [];
  const u = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
  const n = { x: -u.y, y: u.x };
  // along the arrow from its tail, and across it to the left
  const at = (s: number, c: number): P => ({
    x: from.x + u.x * s + n.x * c,
    y: from.y + u.y * s + n.y * c,
  });
  const t = Math.max(0, m.thickness / 2);
  const h = Math.min(Math.max(0, m.headLength), len);
  const w = Math.max(m.headWidth / 2, t);
  const d = Math.min(Math.max(0, m.inset), MAX_INSET) * h;
  const back = len - h;
  // where the line meets the back of the head, on either side of it
  const join = back + (w > 0 ? d * (1 - t / w) : 0);
  const head = [at(back, -w), at(len, 0), at(back, w)];
  if (join <= 0 || t === 0) return d > 0 ? [...head, at(back + d, 0)] : head;
  const out: P[] = [at(0, -t), at(join, -t), ...head, at(join, t), at(0, t)];
  if (m.round) {
    // round about the tail, from its left side to its right
    for (let i = 1; i < 16; i++) {
      const a = Math.PI / 2 + (i / 16) * Math.PI;
      out.push(at(t * own.cos(a), t * own.sin(a)));
    }
  }
  return out;
}

/**
 * An arrow's kind, besides a reaction's (none said): an equilibrium's two
 * lines, each with a half head - or a full one - pointing either way; a
 * retrosynthesis's open double one; a reaction that does not go, crossed
 * out; a dipole's, its tail crossed (docs/EDITOR-2D.md, *Arrows*).
 */
export type ArrowKind = "equilibrium" | "retrosynthetic" | "noReaction" | "dipole";
export const ARROW_KINDS: readonly ArrowKind[] = ["equilibrium", "retrosynthetic", "noReaction", "dipole"];

/** Which of an equilibrium's two lines is the longer: the one to its point, or the one back to its tail. */
export type ArrowLonger = "forward" | "backward";
export const ARROW_LONGER: readonly ArrowLonger[] = ["forward", "backward"];
/** How long the shorter of an equilibrium's two lines is, as a share of the longer. */
export const SHORTER_SHARE = 0.6;

/** How long an equilibrium's two lines are drawn, forward and back, each a share of the arrow's length. */
export type ArrowHalves = readonly [forward: number, back: number];

/** An equilibrium's lines' lengths, as its form says. */
export function halvesOf(form: Pick<ArrowForm, "longer">): ArrowHalves {
  return [form.longer === "backward" ? SHORTER_SHARE : 1, form.longer === "forward" ? SHORTER_SHARE : 1];
}

/** How heavy an arrow's line is besides the regular, as a share of it: as a shape's thin and thick lines are of its regular one (lib/chem/shapes `WEIGHT_PT`). */
export type ArrowWeight = "thin" | "thick";
export const WEIGHT_SHARE: Record<ArrowWeight, number> = { thin: 0.6, thick: 2 };

/** A corner of an arrow's line: along it from its tail, as a share of how far its point is, and across it to its left, in the drawing's units - so that it moves, turns and grows with the arrow. */
export type ArrowCorner = { along: number; across: number };

/**
 * A branch of an arrow's line, to a head of its own: where it leaves the
 * line, as a share of the line's length from the tail; the corners it turns
 * at; and its point - each kept as a corner of the line is, so that a branch
 * moves, turns and grows with the arrow.
 */
export type ArrowBranch = { leaves: number; corners?: readonly ArrowCorner[]; to: ArrowCorner };

/**
 * What an arrow is besides where it lies and its measures: its kind, its
 * heads - a head at either end (`heads` 2), an equilibrium's full rather
 * than half (`full`) - which of an equilibrium's lines is the longer (none
 * said: neither), whether its line is dashed, how heavy it is, the
 * corners its line turns at, from its tail, and the branches that leave it,
 * each to one more head (`branchable` says which arrows have them).
 */
export type ArrowForm = {
  kind?: ArrowKind;
  heads?: 0 | 2;
  full?: true;
  longer?: ArrowLonger;
  dash?: true;
  weight?: ArrowWeight;
  corners?: readonly ArrowCorner[];
  branches?: readonly ArrowBranch[];
};

/** Whether an arrow can have more heads by branches: a reaction's, with one head at its point - none of the other kinds, nor one with a head at both ends or none. */
export function branchable(form: { kind?: ArrowKind | null; heads?: 0 | 1 | 2 }): boolean {
  return !form.kind && form.heads !== 0 && form.heads !== 2;
}

/** The points an arrow's line runs through: its tail, its corners, its point. */
export function arrowPath(from: P, to: P, corners: readonly ArrowCorner[] = []): P[] {
  const len = own.hypot(to.x - from.x, to.y - from.y);
  if (!(len > 0) || !corners.length) return [from, to];
  const u = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
  const n = { x: -u.y, y: u.x };
  return [from, ...corners.map((c) => ({ x: from.x + u.x * c.along * len + n.x * c.across, y: from.y + u.y * c.along * len + n.y * c.across })), to];
}

/**
 * The points each of an arrow's branches runs through: where it leaves the
 * arrow's line, its corners, its point. None for an arrow that has none, or
 * can have none (`branchable`).
 */
export function branchPaths(from: P, to: P, form: Pick<ArrowForm, "kind" | "heads" | "corners" | "branches">): P[][] {
  if (!form.branches?.length || !branchable(form)) return [];
  const line = arrowPath(from, to, form.corners);
  const total = pathLength(line);
  if (!(total > 0)) return [];
  return form.branches.map((b) => [pointAlong(line, b.leaves * total).at, ...arrowPath(from, to, [...(b.corners ?? []), b.to]).slice(1, -1)]);
}

/** The corner a point of the page makes, for an arrow from `from` to `to`. */
export function cornerAt(from: P, to: P, p: P): ArrowCorner {
  const len = own.hypot(to.x - from.x, to.y - from.y) || 1;
  const u = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
  const d = { x: p.x - from.x, y: p.y - from.y };
  return { along: (d.x * u.x + d.y * u.y) / len, across: -d.x * u.y + d.y * u.x };
}

/**
 * Where a corner between `p` and `q` goes for `pointer`, snapped to horizontal and vertical on the
 * page: its x to that of `p` or `q`, and its y to that of `p` or `q`, each where the pointer is
 * within `near` of it - so that a stretch lies exactly level or plumb. Where both snap and `p`, `q`
 * lie apart each way, the corner makes the L whose two stretches are one level and one plumb.
 */
export function levelCorner(p: P, q: P, pointer: P, near: number): P {
  const snap = (v: number, to: readonly number[]) => {
    let best = v;
    let gap = near;
    for (const t of to) {
      const d = Math.abs(v - t);
      if (d <= gap) {
        best = t;
        gap = d;
      }
    }
    return best;
  };
  return { x: snap(pointer.x, [p.x, q.x]), y: snap(pointer.y, [p.y, q.y]) };
}

/** How far short of a line's end its left and right edges stop, going into a head (`arrowPieces`). */
type Edges = { left: number; right: number };

const dist = (a: P, b: P) => own.hypot(b.x - a.x, b.y - a.y);
const unitOf = (a: P, b: P): P => {
  const l = dist(a, b) || 1;
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
};

/** How long a line through `points` is. */
export function pathLength(points: readonly P[]): number {
  let s = 0;
  for (let i = 1; i < points.length; i++) s += dist(points[i - 1], points[i]);
  return s;
}

/** The point `s` along a line through `points`, and which way the line goes there. */
export function pointAlong(points: readonly P[], s: number): { at: P; u: P } {
  let left = Math.max(0, s);
  for (let i = 1; i < points.length; i++) {
    const l = dist(points[i - 1], points[i]);
    if (left <= l || i === points.length - 1) {
      const u = unitOf(points[i - 1], points[i]);
      const t = Math.min(left, l);
      return { at: { x: points[i - 1].x + u.x * t, y: points[i - 1].y + u.y * t }, u };
    }
    left -= l;
  }
  return { at: points[0], u: { x: 1, y: 0 } };
}

/** A line through `points` cut short: `head` off its end, `tail` off its start - none of it, where those meet. */
function trimmed(points: readonly P[], tail: number, head: number): P[] {
  const total = pathLength(points);
  if (tail + head >= total) return [];
  const out: P[] = [pointAlong(points, tail).at];
  let s = 0;
  for (let i = 1; i < points.length - 1; i++) {
    s += dist(points[i - 1], points[i]);
    if (s > tail && s < total - head) out.push(points[i]);
  }
  out.push(pointAlong(points, total - head).at);
  return out;
}

/**
 * How far off a corner its mitre's point may lie, in halves of the line's width: as the page's bonds are joined (./layout2d
 * `mitreJoinPolys`). A sharper corner, of less than 29 degrees, is cut off.
 */
const MITRE_LIMIT = 4;

/**
 * The corner at `i` of a line through `points`: the ways into it and out of it, the way from it to where the edges on the line's left
 * meet (`m`) and how far that is, in shares of how far off the line they are (`far`, endless where the line doubles back); how far that
 * is along either stretch, in the same shares (`along`); and which side is the outer one, the left (1) or the right (-1).
 */
function cornerOf(points: readonly P[], i: number) {
  const a = unitOf(points[i - 1], points[i]);
  const b = unitOf(points[i], points[i + 1]);
  const sum = { x: -a.y - b.y, y: a.x + b.x };
  const l = own.hypot(sum.x, sum.y);
  const m = l < 1e-9 ? { x: a.x, y: a.y } : { x: sum.x / l, y: sum.y / l };
  const cos = l / 2;
  const outer: 1 | -1 = a.x * b.y - a.y * b.x > 0 ? -1 : 1;
  return { a, b, m, far: cos > 1e-9 ? 1 / cos : Infinity, along: cos > 1e-9 ? Math.sqrt(Math.max(0, 1 - cos * cos)) / cos : Infinity, outer };
}

/** `p` moved `d` to the left of the way `u`. */
const leftOf = (p: P, u: P, d: number): P => ({ x: p.x - u.y * d, y: p.y + u.x * d });

/** How long the stretch before the corner `i` is, or the one after it, whichever is the shorter - one between two corners, half of it. */
function roomAt(points: readonly P[], i: number): number {
  const before = dist(points[i - 1], points[i]) / (i > 1 ? 2 : 1);
  const after = dist(points[i], points[i + 1]) / (i < points.length - 2 ? 2 : 1);
  return Math.min(before, after);
}

/**
 * A line through `points` moved `d` to its left, as far off every stretch of it: its corners where the moved stretches meet; round the
 * outside of one too sharp for that (`MITRE_LIMIT`), across it as far off; on its inside, no further along than there is room.
 */
function offsetPath(points: readonly P[], d: number): P[] {
  if (points.length < 2 || d === 0) return points.slice();
  const out: P[] = [];
  for (let i = 0; i < points.length; i++) {
    if (i === 0 || i === points.length - 1) {
      out.push(leftOf(points[i], i ? unitOf(points[i - 1], points[i]) : unitOf(points[0], points[1]), d));
      continue;
    }
    const { a, b, m, far, along, outer } = cornerOf(points, i);
    if (Math.sign(d) === outer && far > MITRE_LIMIT) {
      const on = Math.abs(d) * (far === Infinity ? 1 : along / (1 + far));
      const [p, q] = [leftOf(points[i], a, d), leftOf(points[i], b, d)];
      out.push({ x: p.x + a.x * on, y: p.y + a.y * on }, { x: q.x - b.x * on, y: q.y - b.y * on });
      continue;
    }
    const room = far === Infinity ? 0 : (roomAt(points, i) * far) / (Math.abs(d) * along || 1e-9);
    const k = Math.sign(d) === outer ? far : Math.min(far, Math.max(3, room));
    out.push({ x: points[i].x + m.x * d * k, y: points[i].y + m.y * d * k });
  }
  return out;
}

/** What goes round the outside of a corner of a line, `half` its width: an arc where the page's lines meet round, a mitre's point, or - too sharp for one - both edges' ends. */
function outsideOf(c: P, { a, b, m, far, outer }: ReturnType<typeof cornerOf>, half: number, round: boolean): P[] {
  const d = half * outer;
  const ends = [leftOf(c, a, d), leftOf(c, b, d)];
  if (!round) return far <= MITRE_LIMIT ? [{ x: c.x + m.x * d * far, y: c.y + m.y * d * far }] : ends;
  const turn = own.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
  const n = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 8)));
  const from = { x: ends[0].x - c.x, y: ends[0].y - c.y };
  return Array.from({ length: n + 1 }, (_, k) => {
    const [cos, sin] = [own.cos((turn * k) / n), own.sin((turn * k) / n)];
    return { x: c.x + from.x * cos - from.y * sin, y: c.y + from.x * sin + from.y * cos };
  });
}

/** The right and the left edge of a line `width` wide through `points`, the way it goes, its corners joined `round` or mitred. */
function edgesOf(points: readonly P[], width: number, round: boolean): { right: P[]; left: P[] } {
  const half = width / 2;
  const edges = { right: [] as P[], left: [] as P[] };
  points.forEach((p, i) => {
    if (i === 0 || i === points.length - 1) {
      const u = i ? unitOf(points[i - 1], p) : unitOf(p, points[1]);
      edges.right.push(leftOf(p, u, -half));
      edges.left.push(leftOf(p, u, half));
      return;
    }
    const corner = cornerOf(points, i);
    const { m, far, outer } = corner;
    const [outside, inside] = outer === 1 ? [edges.left, edges.right] : [edges.right, edges.left];
    outside.push(...outsideOf(p, corner, half, round));
    // (no further in than the line can be: `partsOf` parts it where its inner edges do not meet on it)
    const k = Math.min(far, 1e6) * half * -outer;
    inside.push({ x: p.x + m.x * k, y: p.y + m.y * k });
  });
  return edges;
}

/** The outline of a line `width` wide through `points`, its corners mitred, or `round`: what a picture fills for it. */
export function strokeOutline(points: readonly P[], width: number, round = false): P[] {
  if (points.length < 2 || !(width > 0)) return [];
  const { right, left } = edgesOf(points, width, round);
  return [...right, ...left.reverse()];
}

/**
 * A line `width` wide through `points`, parted at each corner whose inner edges meet further along than one of its stretches is long -
 * a dash that ends just past a sharp corner -, where one outline of it would cross itself: its parts, and what joins them at each.
 */
function partsOf(points: readonly P[], width: number, round: boolean): { parts: P[][]; joins: P[][] } {
  const parts: P[][] = [];
  const joins: P[][] = [];
  let from = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const corner = cornerOf(points, i);
    if (corner.along * (width / 2) <= roomAt(points, i)) continue;
    parts.push(points.slice(from, i + 1));
    joins.push([points[i], ...outsideOf(points[i], corner, width / 2, round)]);
    from = i;
  }
  parts.push(points.slice(from));
  return { parts, joins };
}

/** A round end, `r` across, about `c`. */
function disc(c: P, r: number): P[] {
  return Array.from({ length: 16 }, (_, i) => ({ x: c.x + r * own.cos((i / 16) * 2 * Math.PI), y: c.y + r * own.sin((i / 16) * 2 * Math.PI) }));
}

/** The gap between the dashes of a line `width` wide. */
const dashGap = (width: number) => 3 * width;

/**
 * The dashes of a line `width` wide that runs into a head at its end
 * (`atEnd`) or its start, `under` of it beneath the head: a dash at the head,
 * reaching a dash's length back from behind it, so that no gap comes beside
 * the head, and one at the line's other end - as far past a head there too,
 * `underOther` of the line beneath it - spread a little for that, as
 * an arrow between atoms' are (lib/chem/pushArrow `dashesAlong`).
 */
function dashesFrom(points: readonly P[], width: number, atEnd: boolean, under: number, underOther = 0): P[][] {
  const way = atEnd ? points.slice().reverse() : points.slice();
  const total = pathLength(way);
  const [dash, gap] = [4.5 * width, dashGap(width)];
  const seen = total - under - underOther;
  const count = Math.round((seen + gap) / (dash + gap));
  if (!(count > 1)) return [points.slice()];
  const k = (seen + gap) / (count * (dash + gap));
  const out = Array.from({ length: count }, (_, i) => {
    const from = under + i * (dash + gap) * k;
    return trimmed(way, i ? from : 0, i < count - 1 ? total - from - dash * k : 0);
  });
  return atEnd ? out.map((p) => p.reverse()).reverse() : out;
}

/** A dashed line's dash and gap for a line `width` wide: as a shape's (lib/chem/shapes `dashOf`), without its fixed part, which is in points. */
function dashesOf(points: readonly P[], width: number): P[][] {
  const dash = 4.5 * width;
  const gap = dashGap(width);
  const out: P[][] = [];
  const total = pathLength(points);
  for (let s = 0; s < total; s += dash + gap) out.push(trimmed(points, s, Math.max(0, total - s - dash)));
  return out.filter((p) => p.length > 1);
}

/**
 * The dashes of a line through `points` that branches leave, each as far
 * along it as `leaves` says: a dash runs up to the first of them and one on
 * from each, so that no branch leaves the line in a gap - and the last up to
 * the head, `under` of the line beneath that (`dashesFrom`).
 */
function dashesByBranches(points: readonly P[], width: number, leaves: readonly number[], under: number): P[][] {
  const total = pathLength(points);
  const at = [...new Set(leaves.filter((s) => s > 0 && s < total))].sort((p, q) => p - q);
  if (!at.length) return dashesFrom(points, width, true, under);
  const upTo = dashesOf(trimmed(points, 0, total - at[0]).reverse(), width).map((d) => d.reverse()).reverse();
  const between = at.slice(0, -1).flatMap((s, i) => dashesOf(trimmed(points, s, total - at[i + 1]), width));
  return [...upTo, ...between, ...dashesFrom(trimmed(points, at[at.length - 1], 0), width, true, under)];
}

/**
 * What an arrow from `from` to its point at `to` fills, as `form` makes it,
 * with the measures `m`: each piece a closed outline - its lines, or their
 * dashes, each apart; its heads; its cross - in the order they are drawn.
 * A reaction arrow straight, single and solid is the one outline
 * `arrowOutline` gives, and each branch's line and head besides. `halves` is
 * how long an equilibrium's lines are drawn, while they go over to what its
 * form says.
 */
export function arrowPieces(from: P, to: P, form: ArrowForm, m: ArrowMeasures, halves: ArrowHalves = halvesOf(form)): P[][] {
  const path = arrowPath(from, to, form.corners);
  const total = pathLength(path);
  if (!(total > 0)) return [];
  const share = form.weight ? WEIGHT_SHARE[form.weight] : 1;
  const grow = share > 1 ? (1 + share) / 2 : 1;
  const t = Math.max(0, (m.thickness * share) / 2);
  const kind = form.kind;
  const two = form.heads === 2 && (!kind || kind === "noReaction");
  // (its heads alike, and none longer than the line it is on: an equilibrium's shorter)
  const h = Math.min(Math.max(0, m.headLength * grow), kind === "equilibrium" ? total * Math.min(...halves) : total / (two ? 2 : 1));
  const w = Math.max((m.headWidth * grow) / 2, t);
  const d = Math.min(Math.max(0, m.inset), MAX_INSET) * h;
  // (no head at all: a line alone - a catalytic cycle's arrow coming in, merging into its arc - lib/chem/cycle)
  const none = form.heads === 0 && !kind;
  const branches = branchPaths(from, to, form);
  const plain = !kind && !two && !none && !form.dash && path.length === 2 && share === 1;
  if (plain && !branches.length) return [arrowOutline(from, to, m)];
  const out: P[][] = plain ? [arrowOutline(from, to, m)] : [];
  /**
   * The line through `points`, or its dashes. An end of it that runs into a
   * head (`start`, `end`) has each edge - left and right of the way the line
   * goes - stopping that much short of its middle, so that no corner of it
   * shows beside the head; its middle stays where the line was cut.
   */
  const line = (points: readonly P[], start?: Edges, end?: Edges, dashes = (p: readonly P[]) => dashesOf(p, 2 * t)) => {
    const first = points[0];
    const last = points[points.length - 1];
    const near = (p: P, q: P) => dist(p, q) <= 1e-9 * (1 + Math.abs(q.x) + Math.abs(q.y));
    const drawn = (form.dash ? dashes(points) : [points.slice()]).filter((p) => t > 0 && p.length > 1).map((p) => partsOf(p, 2 * t, m.round));
    for (const piece of drawn.flatMap((p) => p.parts)) {
      const { right, left } = edgesOf(piece, 2 * t, m.round);
      const o = [...right, ...left.reverse()];
      const n = piece.length;
      const r = right.length;
      // (the outline runs up the right edge, then back down the left)
      if (end && near(piece[n - 1], last) && (end.left > 0 || end.right > 0)) {
        const reach = dist(piece[n - 2], piece[n - 1]);
        const u = unitOf(piece[n - 2], piece[n - 1]);
        const back = (p: P, k: number): P => ({ x: p.x - u.x * Math.min(k, reach), y: p.y - u.y * Math.min(k, reach) });
        o.splice(r - 1, 2, back(o[r - 1], end.right), piece[n - 1], back(o[r], end.left));
      }
      if (start && near(piece[0], first) && (start.left > 0 || start.right > 0)) {
        const reach = dist(piece[0], piece[1]);
        const u = unitOf(piece[0], piece[1]);
        const on = (p: P, k: number): P => ({ x: p.x + u.x * Math.min(k, reach), y: p.y + u.y * Math.min(k, reach) });
        o[0] = on(o[0], start.right);
        o[o.length - 1] = on(o[o.length - 1], start.left);
        o.push(piece[0]);
      }
      out.push(o);
    }
    out.push(...drawn.flatMap((p) => p.joins));
  };
  /** A head with its point at `s` along `points`, pointing along them (or back, `back`), whole or half - `side` 1 its left half, -1 its right - as large as `size` says. */
  const head = (points: readonly P[], s: number, back: boolean, side: 0 | 1 | -1 = 0, size = { h, w, d }) => {
    const { h, w, d } = size;
    const { at: tip, u: along } = pointAlong(points, s);
    const u = back ? { x: -along.x, y: -along.y } : along;
    const n = { x: -u.y, y: u.x };
    const at = (a: number, c: number): P => ({ x: tip.x - u.x * (h - a) + n.x * c, y: tip.y - u.y * (h - a) + n.y * c });
    if (side === 0) {
      // (its back drawn in to the line, where the style draws it in)
      out.push(d > 0 ? [at(0, -w), tip, at(0, w), at(d, 0)] : [at(0, -w), tip, at(0, w)]);
      return;
    }
    // (a half head's back is drawn in the same way, as far as the line's outer edge, and goes on square across the line - or, a
    //  corner of the line that near, drawn in all the way to the inner edge)
    const drawn = covers(t) * (h > 0 ? d / h : 0);
    const behind = lastLeg(points, !back).straight ? [at(drawn, side * t), at(drawn, -side * t)] : [at(d, -side * t)];
    const o = [at(h, -side * t), at(0, side * w), ...behind];
    out.push(side === 1 ? o : [o[0], ...o.slice(1).reverse()]);
  };
  /**
   * A half head and its line have one straight edge between them: the line's
   * inner edge, the one away from the barb, runs on to the point, which
   * stands on it - half the line's width off the line's middle. `covers` is
   * how far from its back the head still covers what lies `c` to the barb's
   * side of the line's middle; `under`, how far from its back the line runs
   * on inside it, halfway at least.
   */
  const covers = (c: number) => (w + t > 0 ? (h * (w - c)) / (w + t) : 0);
  const under = Math.min(Math.max(h / 2, d), covers(0));
  /** How long the last stretch of a line through `points` is - or its first - and whether it lies straight behind a half head the whole length of the head. */
  const lastLeg = (points: readonly P[], atEnd: boolean) => {
    const n = points.length;
    const leg = atEnd ? dist(points[n - 2], points[n - 1]) : dist(points[0], points[1]);
    return { leg, straight: n === 2 || leg >= h + 3 * t };
  };
  /**
   * Where a line through `points` is cut for a head at its end (`atEnd`) or
   * at its start, whole or `half`: how far from that end, and how far short
   * of the cut its edges stop. Its middle runs on into the head as far as
   * the middle of the head's back - a half head's, as far as `under` - so
   * that nothing shows between them. Its end is square across, but where a
   * corner of that would show beside the head (a line nearly as wide as the
   * head, its back drawn in deep), that corner stops short, on the head's
   * edge. A head reaching back past the line's last corner takes the line's
   * end at that corner, inside it.
   */
  const cutFor = (points: readonly P[], atEnd: boolean, half: boolean, size = { h, w, d }): { cut: number; edges?: Edges } => {
    const { h, w, d } = size;
    const { leg, straight } = lastLeg(points, atEnd);
    // (a corner within a half head: its line goes on round it, where the head covers all its width there)
    const middle = !half ? d : straight ? under : Math.max(d, Math.min(Math.max(under, h - leg + 3 * t), covers(t)));
    const cut = h - middle;
    if (half && !straight) {
      // (so little past a corner that the line has no room to turn there: at the corner too, a hair before it, so that no turn is left)
      if (cut > leg - 2 * t) return { cut: leg * (1 + 1e-9) };
    } else if (cut > leg) return { cut: leg };
    // (the head's edge across from the line's edge: where its sides are as far apart as the line is wide)
    const short = Math.max(0, middle - (half ? covers(t) : w > 0 ? h * (1 - t / w) : 0));
    if (!(short > 0)) return { cut };
    // (a whole head over both edges; a half head over the one on its outer side, the left of the way it points - the
    //  line's left at its end, its right at its start)
    return { cut, edges: { left: !half || atEnd ? short : 0, right: !half || !atEnd ? short : 0 } };
  };
  if (kind === "equilibrium") {
    // two lines, a head's half width apart: the upper to the point, the lower back to the tail, each its head on its outer side
    const g = Math.max(1.3 * w, 5 * t);
    // (the shorter, where one is, about the middle of the longer)
    const middle = (points: readonly P[], share: number) => {
      const off = (pathLength(points) * (1 - share)) / 2;
      return off > 0 ? trimmed(points, off, off) : points;
    };
    const upper = middle(offsetPath(path, g / 2), halves[0]);
    const lower = middle(offsetPath(path, -g / 2), halves[1]);
    const top = cutFor(upper, true, !form.full);
    const bottom = cutFor(lower, false, !form.full);
    const [there, home] = [trimmed(upper, 0, top.cut), trimmed(lower, bottom.cut, 0)];
    const dashes = (atEnd: boolean, cut: number) => (p: readonly P[]) => dashesFrom(p, 2 * t, atEnd, h - cut);
    line(there, undefined, top.edges, dashes(true, top.cut));
    line(home, bottom.edges, undefined, dashes(false, bottom.cut));
    head(upper, pathLength(upper), false, form.full ? 0 : 1);
    head(lower, 0, true, form.full ? 0 : 1);
    return out;
  }
  if (kind === "retrosynthetic") {
    // two lines a head's width apart, ending in an open head that spans them
    const g = Math.max(2 * w * 0.9, 5 * t);
    const W = g / 2 + w * 0.7;
    const stop = (h * (g / 2)) / W;
    line(trimmed(offsetPath(path, g / 2), 0, stop));
    line(trimmed(offsetPath(path, -g / 2), 0, stop));
    const { at: tip, u } = pointAlong(path, total);
    const n = { x: -u.y, y: u.x };
    const corner = (c: number): P => ({ x: tip.x - u.x * h + n.x * c, y: tip.y - u.y * h + n.y * c });
    const o = strokeOutline([corner(W), tip, corner(-W)], 2 * t);
    if (o.length > 2) out.push(o);
    return out;
  }
  if (none) {
    line(path);
    if (m.round && !form.dash && t > 0) out.push(disc(path[0], t), disc(path[path.length - 1], t));
    return out;
  }
  // one line, running on into its heads, with its heads
  const tip = cutFor(path, true, false);
  const tail = two ? cutFor(path, false, false) : { cut: 0 };
  /** The dashes of a line that ends in a head as long as `long`, cut `cut` short of its point: a dash at the head, never a gap. */
  const toHead = (cut: number, long = h, other = 0) => (p: readonly P[]) => dashesFrom(p, 2 * t, true, Math.max(0, long - cut), other);
  if (kind === "dipole") {
    // its tail crossed: a bar as wide as its head, as far along as it reaches to either side - a plus sign, there, whole where
    // the line is dashed - and never as far as the head
    const r = Math.max(w, 3 * t);
    const s = Math.min(r, (total - h) / 2);
    const { at, u } = pointAlong(path, s);
    const ends = [1, -1].map((k): P => ({ x: at.x - u.y * r * k, y: at.y + u.x * r * k }));
    const bar = strokeOutline(ends, 2 * t);
    if (form.dash && s > 0 && 2 * s + dashGap(2 * t) < total - tip.cut) {
      line(trimmed(path, 0, total - 2 * s), undefined, undefined, (p) => [p.slice()]);
      line(trimmed(path, 2 * s + dashGap(2 * t), tip.cut), undefined, tip.edges, toHead(tip.cut));
    } else line(trimmed(path, 0, tip.cut), undefined, tip.edges, toHead(tip.cut));
    if (bar.length > 2) out.push(bar);
    if (m.round && t > 0) out.push(...ends.map((p) => disc(p, t)), ...(form.dash ? [] : [disc(path[0], t)]));
    head(path, total, false);
    return out;
  }
  if (!plain) {
    const leaves = (form.branches ?? []).slice(0, branches.length).map((b) => b.leaves * total);
    line(trimmed(path, tail.cut, tip.cut), tail.edges, tip.edges, leaves.length ? (p) => dashesByBranches(p, 2 * t, leaves, Math.max(0, h - tip.cut)) : toHead(tip.cut, h, two ? Math.max(0, h - tail.cut) : 0));
    if (!two && m.round && !form.dash && t > 0) out.push(disc(path[0], t));
    head(path, total, false);
  }
  // each branch's line from the middle of the arrow's, and its head, as large as the arrow's own - smaller, on a branch shorter
  // than that
  for (const b of branches) {
    const long = pathLength(b);
    if (!(long > 0)) continue;
    const k = h > 0 ? Math.min(1, long / h) : 1;
    const size = { h: h * k, w: Math.max(w * k, t), d: d * k };
    const end = cutFor(b, true, false, size);
    line(trimmed(b, 0, end.cut), undefined, end.edges, toHead(end.cut, size.h));
    head(b, long, false, 0, size);
  }
  if (two) head(path, 0, true);
  if (kind === "noReaction") {
    // crossed out at its middle, as a "no reaction" is
    const { at, u } = pointAlong(path, total / 2);
    const r = 1.8 * w;
    const c = Math.SQRT1_2;
    for (const s of [1, -1]) {
      const v = { x: (u.x - s * u.y) * c, y: (u.y + s * u.x) * c };
      const o = strokeOutline([{ x: at.x - v.x * r, y: at.y - v.y * r }, { x: at.x + v.x * r, y: at.y + v.y * r }], 2 * t);
      if (o.length > 2) out.push(o);
    }
  }
  return out;
}
