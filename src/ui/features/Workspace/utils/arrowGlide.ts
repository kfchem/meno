/**
 * An arrow drawn going over to where its end or corner is put, as a bond
 * moved is (components/Arrows2D): from step to step of its snapping, never
 * jumping there.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowLines, arrowOfLines, matched } from "../../../../lib/chem/arrowBranches";
import type { ArrowBranch, ArrowCorner } from "../../../../lib/chem/reactionArrow";
import { arrowPoints } from "../../../../lib/chem/reactionScheme";
import { TAU, follow } from "../../../theme/motion";

type Pt = { x: number; y: number };

/** How an arrow lies: its middle, direction, length, corners and branches. */
export type Pose = { x: number; y: number; angle: number; length: number; corners?: readonly ArrowCorner[]; branches?: readonly ArrowBranch[] };

/** An arrow's pose, and nothing else of it. */
export const poseOf = (a: Pose): Pose => ({ x: a.x, y: a.y, angle: a.angle, length: a.length, ...(a.corners ? { corners: a.corners } : {}), ...(a.branches ? { branches: a.branches } : {}) });

/**
 * `was` a step of `dt` seconds on towards `to`, as a bond moved goes (`follow`, TAU.quick) - the
 * direction the shorter way round, each corner from where it was (one made or taken away, at
 * once) - or none, where it is there. One with several heads, or that
 * turns as often as it did, point by point of its lines, so that what stays
 * is still: with several, from having a corner where the line ran straight,
 * or to running straight where it had one.
 */
export function glidden(was: Pose, to: Pose, dt: number): Pose | null {
  if (was.branches?.length || to.branches?.length || (was.corners?.length && was.corners.length === to.corners?.length)) return gliddenLines(was, to, dt);
  const step = (a: number, b: number) => follow(a, b, dt, TAU.quick);
  const turn = Math.atan2(Math.sin(to.angle - was.angle), Math.cos(to.angle - was.angle));
  const same = (was.corners?.length ?? 0) === (to.corners?.length ?? 0);
  const corners = same ? to.corners?.map((c, i) => ({ along: step(was.corners![i].along, c.along), across: step(was.corners![i].across, c.across) })) : to.corners;
  const next: Pose = { x: step(was.x, to.x), y: step(was.y, to.y), angle: to.angle - step(turn, 0), length: step(was.length, to.length), ...(corners ? { corners } : {}) };
  const a = arrowPoints(next);
  const b = arrowPoints(to);
  const there = a.length === b.length && a.every((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y) < 1e-4 * NOMINAL_BOND_LENGTH);
  return there ? null : next;
}

/** An arrow's pose `k` of the way from `a` to `b`, 0 to 1 (utils/markPresence): the direction the shorter way round, or, with several heads or a corner before or after, point by point of its lines: a straight one bends to its corner, one with none more goes straight. */
export function poseBetween(a: Pose, b: Pose, k: number): Pose {
  const on = (p: number, q: number) => p + (q - p) * k;
  const both = a.branches?.length || b.branches?.length || a.corners?.length || b.corners?.length ? matched(arrowLines(a), arrowLines(b)) : null;
  if (both) {
    const step = (points: readonly Pt[], ends: readonly Pt[]) => points.map((p, i) => ({ x: on(p.x, ends[i].x), y: on(p.y, ends[i].y) }));
    return arrowOfLines({ line: step(both[0].line, both[1].line), branches: both[0].branches.map((l, i) => step(l, both[1].branches[i])) }, true);
  }
  const turn = Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle));
  return { ...b, x: on(a.x, b.x), y: on(a.y, b.y), angle: a.angle + turn * k, length: on(a.length, b.length) };
}

/** `glidden`, for an arrow with several heads: none, too, where it has more of them, or fewer, than it is to have (components/Arrows2D has those come and go). */
function gliddenLines(was: Pose, to: Pose, dt: number): Pose | null {
  const both = matched(arrowLines(was), arrowLines(to));
  if (!both) return null;
  let there = true;
  const step = (points: readonly Pt[], ends: readonly Pt[]) =>
    points.map((p, i) => {
      const q = ends[i];
      const next = { x: follow(p.x, q.x, dt, TAU.quick), y: follow(p.y, q.y, dt, TAU.quick) };
      if (Math.hypot(next.x - q.x, next.y - q.y) >= 1e-4 * NOMINAL_BOND_LENGTH) there = false;
      return next;
    });
  const lines = { line: step(both[0].line, both[1].line), branches: both[0].branches.map((b, i) => step(b, both[1].branches[i])) };
  return there ? null : arrowOfLines(lines, true);
}
