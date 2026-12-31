import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useReducedMotion } from "motion/react";
import { DURATION, EASE_SLIDE, eased } from "../../../theme/motion";

/** How the rows of a table sorted anew go to their places: `move`, as gentle out of the start as into the end, as a panel slides - the browser's own, begun with the frame that first shows the new order. */
const GO: KeyframeAnimationOptions = { duration: DURATION.move * 1000, easing: `cubic-bezier(${EASE_SLIDE.join(",")})` };

/** The part of a table's rows that is seen, in px down from the first of them. */
type Seen = { top: number; height: number };
/** A row's way: where it is seen as it sets off, and where in the end. */
export type Way = { from: number; to: number };

/**
 * The ways of the rows drawn as a table is sorted anew: each from where it
 * was seen (`was`) to its new place (`now`), by its own number - but from
 * just past the edge of what is seen, or to it, where that is further off,
 * so that no row goes further than the height of the view and a row, however
 * long the table; and none for one that is seen neither before nor after.
 */
export function waysOf(was: ReadonlyMap<number, number>, now: ReadonlyMap<number, number>, seen: Seen, high: number): Map<number, Way> {
  const [above, below] = [seen.top - high, seen.top + seen.height];
  const inSight = (y: number) => y > above && y < below;
  const near = (y: number) => Math.min(Math.max(y, above), below);
  const ways = new Map<number, Way>();
  for (const [at, to] of now) {
    const from = was.get(at);
    if (from === undefined || from === to || !(inSight(from) || inSight(to))) continue;
    ways.set(at, { from: near(from), to: near(to) });
  }
  return ways;
}

/** Where a row on its way is, `ms` after it set off. */
export const onWay = (w: Way, ms: number) => w.from + (w.to - w.from) * eased(EASE_SLIDE, ms / (DURATION.move * 1000));

/** The places in `order` of the rows `of` it, by their numbers: one pass, however long the table. */
function placesOf<R extends { at: number }>(order: readonly R[], of: ReadonlySet<number>): Map<number, number> {
  const places = new Map<number, number>();
  for (let i = 0; i < order.length && places.size < of.size; i++) if (of.has(order[i].at)) places.set(order[i].at, i);
  return places;
}

/** A row drawn, and its place in the table's order. */
type Drawn<R> = { row: R; index: number };
/** The rows as they set off: of what table, in what order, where those drawn were seen, and those in sight - drawn till all are there. */
type Off<R> = { rows: readonly R[]; order: readonly R[]; was: ReadonlyMap<number, number>; seen: Seen; held: readonly R[] };

/**
 * The rows of a table that are drawn, and their going to their places as it
 * is sorted anew (docs/LOOK.md, *Motion*): `setOff` is called with the press
 * that sorts it. The table has its new order at once - what is copied, what
 * is read out, the row under the pointer - and only its rows in sight, or
 * coming into it, are drawn on their way there, by a transform of each: those
 * going out of sight with them, till they are. Sorted again on the way, they
 * go on from where they stand. `list` holds the rows drawn, one for each of
 * `drawn`, in its order.
 */
export function useRowsGo<R extends { at: number }>(p: { list: RefObject<HTMLElement | null>; rows: readonly R[]; sorted: readonly R[]; first: number; last: number; seen: Seen; high: number }) {
  const { list, rows, sorted, first, last, high } = p;
  const still = !!useReducedMotion();
  const [set, setOffAs] = useState<Off<R> | null>(null);
  // (of the table as it is: one read anew, or another in its place, is simply there)
  const off = set?.rows === rows ? set : null;
  const going = useRef<{ runs: Animation[]; ways: ReadonlyMap<number, Way> } | null>(null);
  const heldAt = useMemo(() => (off ? placesOf(sorted, new Set(off.held.map((r) => r.at))) : null), [off, sorted]);
  // (on their way, none beyond those in view: those going out of it are drawn in their stead, so that a press makes no more rows than ever)
  const from = off ? Math.max(first, Math.floor(p.seen.top / high)) : first;
  const to = off ? Math.min(last, Math.ceil((p.seen.top + p.seen.height) / high)) : last;
  const drawn: Drawn<R>[] = sorted.slice(from, to).map((row, k) => ({ row, index: from + k }));
  if (off && heldAt) {
    for (const row of off.held) {
      const index = heldAt.get(row.at);
      if (index !== undefined && (index < from || index >= to)) drawn.push({ row, index });
    }
  }

  const stop = () => {
    for (const r of going.current?.runs ?? []) r.cancel();
    going.current = null;
  };

  const setOff = () => {
    if (still) return;
    const ms = Number(going.current?.runs[0]?.currentTime ?? 0);
    const was = new Map(drawn.map(({ row, index }) => {
      const way = going.current?.ways.get(row.at);
      return [row.at, way ? onWay(way, ms) : index * high];
    }));
    const inSight = (y: number) => y > p.seen.top - high && y < p.seen.top + p.seen.height;
    setOffAs({ rows, order: sorted, was, seen: p.seen, held: drawn.filter(({ row }) => inSight(was.get(row.at)!)).map((d) => d.row) });
  };

  useLayoutEffect(() => {
    stop();
    const els = list.current?.children;
    if (!off || !els) return;
    const before = placesOf(off.order, new Set(drawn.map((d) => d.row.at)));
    const was = new Map([...before].map(([at, i]) => [at, off.was.get(at) ?? i * high]));
    const ways = waysOf(was, new Map(drawn.map((d) => [d.row.at, d.index * high])), off.seen, high);
    const runs = drawn.flatMap(({ row, index }, k) => {
      const w = ways.get(row.at);
      const el = els[k] as HTMLElement | undefined;
      return w && el?.animate ? [el.animate([w.from, w.to].map((y) => ({ transform: `translateY(${y - index * high}px)` })), GO)] : [];
    });
    if (!runs.length) return setOffAs(null);
    going.current = { runs, ways };
    runs[0].onfinish = () => {
      going.current = null;
      setOffAs(null);
    };
  }, [off]); // eslint-disable-line react-hooks/exhaustive-deps -- (as the rows set off, once each time)
  useEffect(() => stop, []);

  return { drawn, setOff };
}
