/**
 * What is drawn of two things of a kind while the one is on its way to being the other (docs/PRESENTING.md, *One thing becoming
 * another*): an arrow's ends, bends, heads and weight, a curve's, a shape's sides and corners - each at its own share of the way, `u`
 * (0 to 1). Pure: no React, no canvas.
 */
import { cornerRadius, isBox, lineWidthOf, outlinesOf, type ShapeGeometry } from "../../../../lib/chem/shapes";
import { branchable, cornerAt, halvesOf, pathLength, pointAlong, WEIGHT_SHARE, type ArrowBranch, type ArrowCorner, type ArrowForm, type ArrowHalves, type ArrowMeasures } from "../../../../lib/chem/reactionArrow";
import { arrowEnds, arrowPoints } from "../../../../lib/chem/reactionScheme";
import type { PushShape } from "../../../../lib/chem/pushArrow";
import { linkHeads, type Relation } from "../../../../lib/chem/relation";
import type { Vec2 } from "../../../../lib/chem/layout2d";
import type { Arrow } from "../store/types";
import { colourBetween } from "../utils/becoming";
import { turnBetween } from "./placing";

const lerp = (p: number, q: number, u: number) => (u <= 0 ? p : u >= 1 ? q : p + (q - p) * u);
const between = (p: Vec2, q: Vec2, u: number): Vec2 => ({ x: lerp(p.x, q.x, u), y: lerp(p.y, q.y, u) });

/** An arrow as it lies, and its line's and its head's measures by its look. */
export type ArrowSeen = { arrow: Arrow; measures: ArrowMeasures };
/** An arrow as it is drawn on its way. */
export type ArrowDrawn = { from: Vec2; to: Vec2; form: ArrowForm; measures: ArrowMeasures; halves: ArrowHalves };

/** The branches an arrow's line has, each to a head of its own. */
const branchesOf = (a: ArrowForm): readonly ArrowBranch[] => (branchable(a) ? (a.branches ?? []) : []);

/** Whether two arrows are of one form, whatever their length, their bends and their weight: drawn as one all the way. Of several heads, each has as many, in order, on branches of as many corners. */
export const oneForm = (a: ArrowForm, b: ArrowForm): boolean =>
  a.kind === b.kind && (a.heads ?? 1) === (b.heads ?? 1) && !!a.full === !!b.full && !!a.dash === !!b.dash && turnsOf(a) === turnsOf(b);
/** How many corners each of its branches has, as one word. */
const turnsOf = (a: ArrowForm): string => branchesOf(a).map((x) => x.corners?.length ?? 0).join();

/** The branches of an arrow on its way, of `side`'s form: between the two's, where they are of one form; else its own. */
function branchesBetween(a: Arrow, b: Arrow, u: number, side: 0 | 1): readonly ArrowBranch[] {
  const [own, other] = side ? [branchesOf(b), branchesOf(a)] : [branchesOf(a), branchesOf(b)];
  const far = side ? 1 - u : u;
  if (far <= 0 || !oneForm(a, b)) return own;
  if (far >= 1) return other;
  const corner = (p: ArrowCorner, q: ArrowCorner): ArrowCorner => ({ along: lerp(p.along, q.along, far), across: lerp(p.across, q.across, far) });
  return own.map((x, i) => ({ leaves: lerp(x.leaves, other[i].leaves, far), ...(x.corners?.length ? { corners: x.corners.map((c, k) => corner(c, other[i].corners![k])) } : {}), to: corner(x.to, other[i].to) }));
}

/** An arrow's measures with its weight in them, as `arrowPieces` has it. */
function weighed({ arrow, measures: m }: ArrowSeen): ArrowMeasures {
  const share = arrow.weight ? WEIGHT_SHARE[arrow.weight] : 1;
  const head = share > 1 ? (1 + share) / 2 : 1;
  return { ...m, thickness: m.thickness * share, headLength: m.headLength * head, headWidth: m.headWidth * head };
}

/** How far along a line each of its corners is, as shares of it. */
function cornersAlong(points: readonly Vec2[]): number[] {
  const whole = pathLength(points) || 1;
  return points.slice(1, -1).map((_, i) => pathLength(points.slice(0, i + 2)) / whole);
}

/** Two arrows' lines with as many corners: each one's own, in order; or, not as many, where either has one. */
function cornersOfBoth(a: Arrow, b: Arrow): [Vec2[], Vec2[]] {
  const [p, q] = [arrowPoints(a), arrowPoints(b)];
  if (p.length === q.length) return [p.slice(1, -1), q.slice(1, -1)];
  const all = [...cornersAlong(p), ...cornersAlong(q)].sort((x, y) => x - y);
  const at = (points: readonly Vec2[]) => {
    const whole = pathLength(points);
    return all.map((s) => pointAlong(points, s * whole).at);
  };
  return [at(p), at(q)];
}

/** An arrow on its way from the one to the other, of the form of `side`'s: its middle, its direction - turned the shorter way -, its length, its corners along and across it, its branches, and its line and head. */
export function arrowBetween(a: ArrowSeen, b: ArrowSeen, u: number, side: 0 | 1): ArrowDrawn {
  const [p, q] = [a.arrow, b.arrow];
  const drawn = { ...between(p, q, u), angle: p.angle + turnBetween(p.angle, q.angle) * u, length: lerp(p.length, q.length, u) };
  const [atA, atB] = cornersOfBoth(p, q);
  const [endsA, endsB] = [arrowEnds(p), arrowEnds(q)];
  const both = atA.map((c, i) => {
    const [s, t] = [cornerAt(endsA.from, endsA.to, c), cornerAt(endsB.from, endsB.to, atB[i])];
    return { along: lerp(s.along, t.along, u), across: lerp(s.across, t.across, u) };
  });
  // (at either end the corners it has there, and none on its line that is only the other's)
  const corners = u <= 0 ? (p.corners ?? []) : u >= 1 ? (q.corners ?? []) : both;
  const [m, n] = [weighed(a), weighed(b)];
  const of = side ? q : p;
  const [h, k] = [halvesOf(p), halvesOf(q)];
  const branches = branchesBetween(p, q, u, side);
  return {
    ...arrowEnds(drawn),
    form: { ...(of.kind ? { kind: of.kind } : {}), ...(of.heads != null ? { heads: of.heads } : {}), ...(of.full ? { full: true } : {}), ...(of.dash ? { dash: true } : {}), ...(corners.length ? { corners } : {}), ...(branches.length ? { branches } : {}) },
    measures: { thickness: lerp(m.thickness, n.thickness, u), headLength: lerp(m.headLength, n.headLength, u), headWidth: lerp(m.headWidth, n.headWidth, u), inset: lerp(m.inset, n.inset, u), round: side ? n.round : m.round },
    halves: [lerp(h[0], k[0], u), lerp(h[1], k[1], u)],
  };
}

/** `p` turned by `a` (radians) about the origin. */
const turned = (p: Vec2, a: number): Vec2 => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });

/**
 * A curve on its way from the one to the other: carried and turned the shorter way as the line between its ends is, and in that each
 * end, each of the points that bend it and its dots, where both have as many, go to the other's - so that one the other way round
 * turns, and does not shrink to nothing half way.
 */
export function curveBetween(a: PushShape, b: PushShape, u: number, side: 0 | 1): PushShape {
  const lies = ({ start: p, end: q }: PushShape) => ({ c: between(p, q, 0.5), turn: Math.atan2(q.y - p.y, q.x - p.x) });
  const [i, j] = [lies(a), lies(b)];
  const [c, turn] = [between(i.c, j.c, u), i.turn + turnBetween(i.turn, j.turn) * u];
  const at = (p: Vec2, q: Vec2): Vec2 => {
    if (u <= 0 || u >= 1) return u <= 0 ? p : q;
    const [s, t] = [turned({ x: p.x - i.c.x, y: p.y - i.c.y }, -i.turn), turned({ x: q.x - j.c.x, y: q.y - j.c.y }, -j.turn)];
    const v = turned(between(s, t, u), turn);
    return { x: c.x + v.x, y: c.y + v.y };
  };
  const [of, own] = side ? [b, j] : [a, i];
  const start = at(a.start, b.start);
  // (as many dots in the one as in the other, each to its own; else its own, by its tail)
  const each = a.dots.length === b.dots.length;
  const byTail = (p: Vec2): Vec2 => {
    const v = turned({ x: p.x - of.start.x, y: p.y - of.start.y }, turn - own.turn);
    return { x: start.x + v.x, y: start.y + v.y };
  };
  const dots = of.dots.map((d, k) => ({ ...d, c: each ? at(a.dots[k].c, b.dots[k].c) : byTail(d.c) }));
  return { start, c1: at(a.c1, b.c1), c2: at(a.c2, b.c2), end: at(a.end, b.end), dots };
}

/** A curve carried by `d`. */
export function curveMoved(s: PushShape, d: Vec2): PushShape {
  const by = (p: Vec2): Vec2 => ({ x: p.x + d.x, y: p.y + d.y });
  return { start: by(s.start), c1: by(s.c1), c2: by(s.c2), end: by(s.end), dots: s.dots.map((x) => ({ ...x, c: by(x.c) })) };
}

/** Whether two arrows on the atoms are drawn as one all the way: of one kind, with the same heads, dashed or neither. */
export function oneCurve(a: Relation, b: Relation): boolean {
  const drawn = (r: Relation) => (r.kind === "link" ? [linkHeads(r), r.shape?.head === "filled", !!r.shape?.dash] : [!!r.shape?.half, !!r.shape?.noPair]);
  return a.kind === b.kind && JSON.stringify(drawn(a)) === JSON.stringify(drawn(b));
}

export type ShapeSeen = ShapeGeometry & { stroke?: string; fill?: string };
/** A shape as it is drawn on its way: the line it follows, how wide and in what colour and how strong it is, dashed or not; and its fill. */
export type ShapeDrawn = { outline: Vec2[]; closed: boolean; width: number; stroke: string; stroked: number; fill: string; filled: number };

/** The shape's edge as seen from its middle, `a` round it (radians): how far off it is. */
function edgeAt(points: readonly Vec2[], c: Vec2, a: number): number {
  const d = { x: Math.cos(a), y: Math.sin(a) };
  let far = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const [e, w] = [{ x: q.x - p.x, y: q.y - p.y }, { x: p.x - c.x, y: p.y - c.y }];
    const det = e.x * d.y - e.y * d.x;
    if (Math.abs(det) < 1e-12) return;
    const [r, s] = [(e.x * w.y - e.y * w.x) / det, (d.x * w.y - d.y * w.x) / det];
    if (r > 0 && s >= -1e-9 && s <= 1 + 1e-9) far = Math.max(far, r);
  });
  return far;
}

/** Two boxes' edges as the same number of points, each on its way to its own: a rectangle's sides and corners, rounded as far as they are; of two kinds, both seen from the middle, all round. */
function edgeBetween(a: ShapeGeometry, b: ShapeGeometry, u: number, pointPx: number): Vec2[] {
  const box = { x0: lerp(a.x0, b.x0, u), y0: lerp(a.y0, b.y0, u), x1: lerp(a.x1, b.x1, u), y1: lerp(a.y1, b.y1, u) };
  if (a.kind === b.kind) return outlinesOf({ kind: a.kind, ...box, radius: lerp(cornerRadius(a, pointPx), cornerRadius(b, pointPx), u) / pointPx }, pointPx)[0].points;
  // (each in a box of the same size: 2 by 2, about its middle)
  const own = (s: ShapeGeometry) => {
    const [w, h] = [Math.max(s.x1 - s.x0, 1e-9) / 2, Math.max(s.y1 - s.y0, 1e-9) / 2];
    return outlinesOf(s, pointPx)[0].points.map((p) => ({ x: (p.x - s.x0) / w - 1, y: (p.y - s.y0) / h - 1 }));
  };
  const [p, q] = [own(a), own(b)];
  const round = [...p, ...q].map((x) => Math.atan2(x.y, x.x)).sort((x, y) => x - y);
  const angles = round.filter((x, i) => i === 0 || x - round[i - 1] > 1e-6);
  const [mid, w, h] = [{ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }, (box.x1 - box.x0) / 2, (box.y1 - box.y0) / 2];
  return angles.map((x) => {
    const r = lerp(edgeAt(p, { x: 0, y: 0 }, x), edgeAt(q, { x: 0, y: 0 }, x), u);
    return { x: mid.x + r * Math.cos(x) * w, y: mid.y + r * Math.sin(x) * h };
  });
}

/** Whether two shapes are drawn as one on the way: two boxes, or two lines, both dashed or neither. (Brackets, two lines with a word at their corner, are not: the one fades as the other comes.) */
export const oneShape = (a: ShapeGeometry, b: ShapeGeometry): boolean => a.kind !== "brackets" && b.kind !== "brackets" && isBox(a.kind) === isBox(b.kind) && !!a.dash === !!b.dash;

/** A shape on its way from the one to the other; `ink`, the colour of a line that has none of its own. */
export function shapeBetween(a: ShapeSeen, b: ShapeSeen, u: number, pointPx: number, ink: string): ShapeDrawn {
  const closed = isBox(a.kind);
  // (a line is the same drawn from either end: each end goes to the one that turns it the less)
  const round = (a.x1 - a.x0) * (b.x1 - b.x0) + (a.y1 - a.y0) * (b.y1 - b.y0) < 0;
  const [p, q] = round ? [{ x: b.x1, y: b.y1 }, { x: b.x0, y: b.y0 }] : [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }];
  const outline = closed ? edgeBetween(a, b, u, pointPx) : [between({ x: a.x0, y: a.y0 }, p, u), between({ x: a.x1, y: a.y1 }, q, u)];
  const [s, t] = [a.stroke ?? ink, b.stroke ?? ink];
  const [lineA, lineB] = [s !== "none", t !== "none"].map(Number);
  const [f, g] = [a.fill, b.fill];
  return {
    outline,
    closed,
    width: lerp(lineWidthOf(a, pointPx), lineWidthOf(b, pointPx), u),
    // (a line or a fill only one of them has comes, or goes, in its own colour)
    stroke: !lineA ? t : !lineB ? s : colourBetween(s, t, u),
    stroked: lerp(lineA, lineB, u),
    fill: f && g ? colourBetween(f, g, u) : (f ?? g ?? "none"),
    filled: lerp(Number(!!f), Number(!!g), u),
  };
}
