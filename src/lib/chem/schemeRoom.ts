import { greatest, least } from "./lists";
import { NOMINAL_BOND_LENGTH } from "./acs";
import { arrowEnds, type SchemeArrow } from "./reactionScheme";

/** The least gap things of a row are given: a bond's length. *Line up* leaves it, and an arrow drawn out for its words keeps it at either end. */
export const LEAST_GAP = NOMINAL_BOND_LENGTH;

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
  const elsewhere = elsewhereThan(row, frames);
  return things
    .filter(({ box }) => {
      const { along, across } = onRow(row, middleOf(box));
      return along > row.length && across >= row.low && across <= row.high && !holds(box, midArrow(row)) && !elsewhere(box);
    })
    .map((t) => t.key);
}

const holds = (b: RoomBox, p: P) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
const midArrow = (row: Row): P => ({ x: row.from.x + (row.u.x * row.length) / 2, y: row.from.y + (row.u.y * row.length) / 2 });

/** Whether a thing stands on another of the `frames` (slides) than the row's arrow does. */
export function elsewhereThan(row: Row, frames: readonly RoomBox[]): (box: RoomBox) => boolean {
  const others = frames.filter((f) => !holds(f, midArrow(row)));
  return (box) => others.some((f) => holds(f, middleOf(box)));
}

/** An arrow as its sides are read (./arrowSides `headSides`): the arrow's id, and by their keys the compounds at its tail and past its heads. */
export type StepRead = { arrow: number; tail: readonly number[]; heads: readonly number[] };

/**
 * What goes on with what lies further along the row (`on`), so that every
 * arrow has on its sides what it had: the compounds on the sides of each
 * arrow that goes, and each arrow a compound that goes is on a side of, one
 * after another, whatever row they lie in; and all of a group (`held`: what
 * is on one catalytic cycle) with any one of it. `steps`: the page's arrows
 * but for the one the new step is put in at; `stays`: the compounds that hold
 * their places, those the step is put in after among them.
 *
 * Where that comes round to one of `stays` - two arrows part before the new
 * step, and what they give meets again past it - not all can go: of the
 * compounds none but those further along than the step does (`past`), and an
 * arrow goes with what it starts from. `parted`: the arrows that then have a
 * compound that goes and one that does not, to be said.
 */
export function goneWith(
  steps: readonly StepRead[],
  on: { arrows: ReadonlySet<number>; compounds: ReadonlySet<number> },
  stays: ReadonlySet<number>,
  past: (compound: number) => boolean,
  held: readonly (readonly number[])[] = [],
): { arrows: Set<number>; compounds: Set<number>; parted: StepRead[] } {
  const gone = (all: boolean) => {
    const arrows = new Set(on.arrows);
    const compounds = new Set([...on.compounds].filter((c) => !stays.has(c)));
    let whole = true;
    let grown = true;
    const take = (c: number) => {
      if (compounds.has(c)) return;
      if (stays.has(c)) whole = false;
      else if (all || past(c)) {
        compounds.add(c);
        grown = true;
      }
    };
    while (grown) {
      grown = false;
      for (const { arrow, tail, heads } of steps) {
        if (!arrows.has(arrow)) {
          if (![...tail, ...heads].some((c) => compounds.has(c))) continue;
          tail.forEach(take);
          if (!all && !(tail.length ? tail : heads).every((c) => compounds.has(c))) continue;
          arrows.add(arrow);
          grown = true;
        }
        [...tail, ...heads].forEach(take);
      }
      for (const group of held) if (group.some((c) => compounds.has(c))) group.forEach(take);
    }
    return { arrows, compounds, whole };
  };
  const all = gone(true);
  const { arrows, compounds } = all.whole ? all : gone(false);
  const parted = steps.filter(({ tail, heads }) => {
    const sides = [...tail, ...heads];
    return sides.some((c) => compounds.has(c)) && !sides.every((c) => compounds.has(c));
  });
  return { arrows, compounds, parted };
}

/**
 * The room one more step takes: `by`, how far what is further along goes -
 * the new compound's width along the row, the arrow's length, and the two
 * gaps the arrow has to its sides - and `compound`, how far a compound drawn
 * in the box `foot` goes to stand past the arrow's point, on the row's line
 * or, with `level`, as far to a side of it as it is. Two arrows then stand
 * where the one stood and `by` on from there; which of the two is the one
 * there was, is the caller's to say. `wider`: more room before the compound,
 * and past it, than those gaps, for the words of the arrow there.
 */
export function roomTaken(row: Row, foot: RoomBox, level = false, wider: { before?: number; past?: number } = {}): { by: P; compound: P } {
  const { along } = reachOf(row, [foot]);
  const before = row.headGap + (wider.before ?? 0);
  const by = along[1] - along[0] + row.length + row.tailGap + before + (wider.past ?? 0);
  const on = row.length + before - along[0];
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
