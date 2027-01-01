/**
 * Two ring systems drawn in perspective and joined by one bond, a cage one of them at least: each turned about that bond until its
 * own atoms lie on its own side (docs/LAYOUT-2D.md, *Two cages joined by one bond*).
 *
 * A cage drawn in perspective is set down as its view draws it - upright, moved and never turned - and one hung from another comes in
 * along the bond out that the first one's view points. Its own bond out, as its own view draws it, may point anywhere: two cages alike
 * seen alike point theirs the same way, and the second lies over the first ([2]staffane's two bicyclo[1.1.1]pentanes, the far
 * bridgehead of one on the near bridgehead of the other). So where no pair of their views, as drawn, keeps each out of the other's
 * outline, each view is tried turned: in the page about its own atom of the bond, until its bond out lies along the bond pointing at
 * the other; and that turned half round about the bond's line as well - its drawing mirrored across the line, its depth with it, so
 * that it is the same molecule seen after a half turn, never its mirror image. The first pair whose two outlines keep each other's
 * atoms out is taken, views of the first rank before the next. No new view is made: each is one the cage already has.
 */
import { add, angleOf, cross, mirror, norm, rotate, sub, type Point } from "./geometry";
import * as ownMath from "../ownMath";

/** A system as one of its views draws it, in its own frame: its atoms, where each bond out points, how near each atom is. */
export type Seen = {
  pos: ReadonlyMap<number, Point>;
  hints: ReadonlyMap<number, ReadonlyMap<number, Point>>;
  depth: ReadonlyMap<number, number>;
};

/** One of the two systems a bond joins, as it may be drawn. */
export type JoinedSide = {
  /** Its atom of the bond. */
  at: number;
  /** Its views to choose among, best first (a cage's ranks 0 to 2, as it keeps them). */
  views: readonly Seen[];
  /** Whether it may be turned in the page about its atom of the bond. */
  turns: boolean;
  /** Whether it may be turned half round about the bond's line too: a whole solid, its depth turned with it. */
  halfTurns: boolean;
  /** How many atoms lie on its side of the bond: the lighter side is turned first. */
  weight: number;
};

/** The pair taken: for each side, the view it is drawn from (its index in `views`) and that view as turned. */
export type Turned = { one: { view: number; seen: Seen }; two: { view: number; seen: Seen } };

/** How far inside an outline an atom must lie to be in it: on its edge is not. */
const INSIDE = 1e-6;

/** The way the bond out of `at` toward `to` points in a view, one long; null where the view says nothing of it. */
function outOf(seen: Seen, at: number, to: number): Point | null {
  const from = seen.pos.get(at);
  const hint = seen.hints.get(at)?.get(to);
  if (!from || !hint) return null;
  const d = sub(hint, from);
  return ownMath.hypot(d.x, d.y) > 1e-9 ? norm(d) : null;
}

/** The outline of points: their convex hull, anticlockwise. */
function outline(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
  if (sorted.length < 3) return sorted;
  const turn = (o: Point, a: Point, b: Point) => cross(sub(a, o), sub(b, o));
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** Whether `p` lies inside an outline (anticlockwise), past its edges. */
function inside(p: Point, hull: readonly Point[]): boolean {
  if (hull.length < 3) return false;
  return hull.every((a, k) => cross(sub(hull[(k + 1) % hull.length], a), sub(p, a)) > INSIDE);
}

/** Whether two systems' drawings, set where they stand, keep each other's atoms out of their outlines. */
export function keptApart(one: readonly Point[], two: readonly Point[]): boolean {
  const [h1, h2] = [outline(one), outline(two)];
  return !two.some((p) => inside(p, h1)) && !one.some((p) => inside(p, h2));
}

/** `seen` moved so that its atom `at` stands at `to`. */
function movedTo(seen: Seen, at: number, to: Point): Point[] {
  const shift = sub(to, seen.pos.get(at)!);
  return [...seen.pos.values()].map((p) => add(p, shift));
}

/**
 * Whether two views, each set down as drawn and the one hung from the other along the bond out the other's view points, keep each
 * other's atoms out of their outlines - whichever of the two is set down first.
 */
function apartAsDrawn(p: Seen, a: number, q: Seen, c: number): boolean {
  const dp = outOf(p, a, c);
  const dq = outOf(q, c, a);
  if (!dp || !dq) return true;
  const P = [...p.pos.values()];
  const Q = [...q.pos.values()];
  return keptApart(P, movedTo(q, c, add(p.pos.get(a)!, dp))) && keptApart(Q, movedTo(p, a, add(q.pos.get(c)!, dq)));
}

/** `seen` with every place in it, its atoms' and its bonds' out, moved by `f` - and its depth by `z`. */
function mapped(seen: Seen, f: (p: Point) => Point, z: (d: number) => number = (d) => d): Seen {
  return {
    pos: new Map([...seen.pos].map(([a, p]) => [a, f(p)])),
    hints: new Map([...seen.hints].map(([a, m]) => [a, new Map([...m].map(([b, p]) => [b, f(p)]))])),
    depth: new Map([...seen.depth].map(([a, d]) => [a, z(d)])),
  };
}

/**
 * `seen` turned in the page about its atom `at` until its bond out toward `to` points `way` - and, `half`, then turned half round
 * about that bond's line: mirrored across it in the page, each atom as far in front of the bond as it was behind.
 */
function turnedTo(seen: Seen, at: number, to: number, way: Point, half: boolean): Seen | null {
  const out = outOf(seen, at, to);
  if (!out) return null;
  const o = seen.pos.get(at)!;
  const t = angleOf(way) - angleOf(out);
  const turned = mapped(seen, (p) => add(o, rotate(sub(p, o), t)));
  if (!half) return turned;
  const z0 = seen.depth.get(at) ?? 0;
  return mapped(turned, (p) => mirror(p, o, add(o, way)), (d) => 2 * z0 - d);
}

/**
 * The two systems a bond joins turned apart: of their views, ranks 0 to 2 as each keeps them, each tried turned about the bond - the
 * lighter side first, in the page till its bond out lies along the other's, then turned half round about the bond too - the first
 * pair that keeps each out of the other's outline, views of the first rank before the next. Null where some pair of their views as
 * drawn keeps them apart already (that choice is the engine's, by what hangs from them, as before), or where none is found.
 */
export function turnedApart(one: JoinedSide, two: JoinedSide): Turned | null {
  const [a, c] = [one.at, two.at];
  for (const p of one.views) for (const q of two.views) if (apartAsDrawn(p, a, q, c)) return null;
  // (the pairs of views by their ranks, the first first)
  const pairs = one.views
    .flatMap((_, i) => two.views.map((__, j) => [i, j] as const))
    .sort(([i, j], [k, l]) => i + j - (k + l) || i - k);
  // (which is turned: the lighter side first, the other after; and each in the page, then half round too where it may be)
  const order = two.weight <= one.weight ? (["two", "one"] as const) : (["one", "two"] as const);
  for (const [i, j] of pairs) {
    const [p, q] = [one.views[i], two.views[j]];
    for (const moved of order) {
      const side = moved === "one" ? one : two;
      if (!side.turns) continue;
      for (const half of side.halfTurns ? [false, true] : [false]) {
        // (the side kept as drawn points the bond; the turned one points its own bond out back along it)
        const [kept, keptAt, turnAt] = moved === "one" ? [q, c, a] : [p, a, c];
        const way = outOf(kept, keptAt, turnAt);
        const turned = way && turnedTo(moved === "one" ? p : q, turnAt, keptAt, { x: -way.x, y: -way.y }, half);
        if (!turned) continue;
        const [P, Q] = moved === "one" ? [turned, q] : [p, turned];
        const at = add(P.pos.get(a)!, outOf(P, a, c)!);
        if (!keptApart([...P.pos.values()], movedTo(Q, c, at))) continue;
        return { one: { view: i, seen: P }, two: { view: j, seen: Q } };
      }
    }
  }
  return null;
}
