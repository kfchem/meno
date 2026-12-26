import { greatest, least } from "./lists";
import { arrowEnds, type SchemeArrow } from "./reactionScheme";

/**
 * Room for one more step in a scheme (docs/EDITOR-2D.md, *A step put in*):
 * the row a reaction arrow is in, what lies further along it, and how far
 * that goes for one more compound and one more arrow to stand between.
 * Read from where things lie, as a scheme's sides are (./reactionScheme);
 * nothing of a row is kept.
 */

type P = { x: number; y: number };

/** A box on the page. */
export type RoomBox = { x0: number; y0: number; x1: number; y1: number };

/**
 * The row of an arrow: its line, from the tail (`from`) along `u`, `length`
 * long; how far to its left (`high`) and its right (`low`) the row goes; and
 * how far before its tail and past its point the compounds there begin.
 */
export type Row = { from: P; u: P; length: number; low: number; high: number; tailGap: number; headGap: number };

/** A thing on the page, by its key: what goes together is one, in the box round it. */
export type RowThing<K> = { key: K; box: RoomBox };

const cornersOf = (b: RoomBox): P[] => [
  { x: b.x0, y: b.y0 },
  { x: b.x1, y: b.y0 },
  { x: b.x1, y: b.y1 },
  { x: b.x0, y: b.y1 },
];
const middleOf = (b: RoomBox): P => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });

/** How far `p` is along the row from its arrow's tail, and across it, to the left positive. */
export function onRow(row: Pick<Row, "from" | "u">, p: P): { along: number; across: number } {
  const [x, y] = [p.x - row.from.x, p.y - row.from.y];
  return { along: x * row.u.x + y * row.u.y, across: y * row.u.x - x * row.u.y };
}

/** From where to where `boxes` reach along the row and across it. */
function reachOf(row: Pick<Row, "from" | "u">, boxes: readonly RoomBox[]): { along: [number, number]; across: [number, number] } {
  const at = boxes.flatMap(cornersOf).map((p) => onRow(row, p));
  const [along, across] = [at.map((p) => p.along), at.map((p) => p.across)];
  return { along: [least(along), greatest(along)], across: [least(across), greatest(across)] };
}

/**
 * The row of the arrow `arrow`, by the drawn boxes of the compounds at its
 * tail and past its point: a band along it as tall as the taller of the two
 * sides, its line always in it. Where one side is empty, that end is as far
 * from a compound as the other is; with nothing at either, it is in no row.
 * `turned`: which way the arrow leaves its tail, where that is another than
 * the way it comes to its point.
 */
export function rowOfArrow(arrow: SchemeArrow, tail: readonly RoomBox[], head: readonly RoomBox[], turned?: { from: P; u: P }): Row | null {
  if (!(arrow.length > 0) || !(tail.length + head.length)) return null;
  const line = { from: arrowEnds(arrow).from, u: { x: Math.cos(arrow.angle), y: Math.sin(arrow.angle) } };
  const past = head.length ? reachOf(line, head) : null;
  const before = tail.length ? reachOf(turned ?? line, tail) : null;
  const headGap = past ? past.along[0] - arrow.length : null;
  const tailGap = before ? -before.along[1] : null;
  const sides = [past, tail.length ? reachOf(line, tail) : null].flatMap((s) => (s ? [s.across] : []));
  const [low, high] = sides.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
  return { ...line, length: arrow.length, low: Math.min(low, 0), high: Math.max(high, 0), tailGap: (tailGap ?? headGap)!, headGap: (headGap ?? tailGap)! };
}

/**
 * What lies further along the row: each of `things` whose middle is in the
 * band, past the arrow's point. Not what the arrow itself lies in or on - a
 * frame round the scheme, a picture behind it - nor what stands on another of
 * the `frames` (slides) than the arrow does: that is not of its row.
 */
export function furtherAlong<K>(row: Row, things: readonly RowThing<K>[], frames: readonly RoomBox[] = []): K[] {
  const holds = (b: RoomBox, p: P) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
  const arrow = { x: row.from.x + (row.u.x * row.length) / 2, y: row.from.y + (row.u.y * row.length) / 2 };
  const others = frames.filter((f) => !holds(f, arrow));
  return things
    .filter(({ box }) => {
      const m = middleOf(box);
      const { along, across } = onRow(row, m);
      return along > row.length && across >= row.low && across <= row.high && !holds(box, arrow) && !others.some((f) => holds(f, m));
    })
    .map((t) => t.key);
}

/**
 * The room one more step takes: `by`, how far what is further along goes -
 * the new compound's width along the row, the arrow's length, and the two
 * gaps the arrow has to its sides - and `compound`, how far a compound drawn
 * in the box `foot` goes to stand past the arrow's point, on the row's line
 * or, with `level`, as far to a side of it as it is. Two arrows then stand
 * where the one stood and `by` on from there; which of the two is the one
 * there was, is the caller's to say.
 */
export function roomTaken(row: Row, foot: RoomBox, level = false): { by: P; compound: P } {
  const { along } = reachOf(row, [foot]);
  const by = along[1] - along[0] + row.length + row.tailGap + row.headGap;
  const on = row.length + row.headGap - along[0];
  const across = level ? 0 : -onRow(row, middleOf(foot)).across;
  return {
    by: { x: row.u.x * by, y: row.u.y * by },
    compound: { x: row.u.x * on - row.u.y * across, y: row.u.y * on + row.u.x * across },
  };
}

/** Which half of the row's arrow `p` is over: a new compound there comes before the arrow's words (`tail`) or after them (`head`). */
export function halfAt(row: Row, p: P): "tail" | "head" {
  return onRow(row, p).along < row.length / 2 ? "tail" : "head";
}
