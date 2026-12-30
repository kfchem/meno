/**
 * Where the molecules in 3D made from drawings come to rest: each beside its own drawing, in the order the drawings stand in
 * (docs/WORKSPACE.md, *Beside its drawing*).
 *
 * The drawings made in 3D at once are read as the lines they stand in - a row of a scheme, left to right, or a column, top to
 * bottom (`linesOf`). A row's molecules stand in a row under it, each under its own drawing; a column's, in a column beside it,
 * each level with its own; the molecules of one drawing - its stereoisomers - side by side. A drawing alone in its line has
 * the four sides of a drawing alone: to its right, its left, below and above.
 *
 * A side is free where what is made there covers nothing on the page. The first free side seen whole is taken; else the
 * first free side, the view going to it; only where every side is taken up does what is made go on out past what is in its
 * way - on the side it goes out least on - so that it never goes past another drawing, an arrow or a "+" while a side next to
 * its own drawing is free.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Turned } from "./make3d";
import type { Box } from "./blocks3d";

/** The room between a drawing and the molecule in 3D that rises out of it, and between molecules. */
export const GAP = 1.5 * NOMINAL_BOND_LENGTH;

/** What is made from one drawing: where the drawing is, and the molecules in 3D made from it, in the order they were made. */
export type FromDrawing = { drawing: Box; items: readonly Turned[] };

/** Where a drawing's molecules go: to its right, its left, below it or above it. */
export type Side = "right" | "left" | "below" | "above";

/** The drawings of one line: a row (`across`), its drawings left to right, or a column, top to bottom - by their places among those given. */
export type Line = { across: boolean; drawings: number[] };

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const inside = (b: Box, view: Box) => b.x0 >= view.x0 && b.x1 <= view.x1 && b.y0 >= view.y0 && b.y1 <= view.y1;
const middleX = (b: Box) => (b.x0 + b.x1) / 2;
const middleY = (b: Box) => (b.y0 + b.y1) / 2;
const union = (boxes: readonly Box[]): Box => ({
  x0: Math.min(...boxes.map((b) => b.x0)),
  x1: Math.max(...boxes.map((b) => b.x1)),
  y0: Math.min(...boxes.map((b) => b.y0)),
  y1: Math.max(...boxes.map((b) => b.y1)),
});

/**
 * How a box on the page is seen when what is in it stands `height` above the
 * page - as high again at its top: as it is, by an orthographic camera (the
 * canvas's); by one in perspective `eyeHeight` over the view's middle,
 * larger, and further out from the middle.
 */
function seenAs(b: Box, view: Box, height: number, eyeHeight?: number): Box {
  if (eyeHeight == null) return b;
  const cx = (view.x0 + view.x1) / 2;
  const cy = (view.y0 + view.y1) / 2;
  const k = eyeHeight / Math.max(eyeHeight - 2 * height, 1);
  return { x0: cx + (b.x0 - cx) * k, x1: cx + (b.x1 - cx) * k, y0: cy + (b.y0 - cy) * k, y1: cy + (b.y1 - cy) * k };
}

/** The groups of boxes that `near` joins, each pair it holds for in one group, directly or through others: by their places, in the order given. */
function groupsOf(boxes: readonly Box[], near: (a: Box, b: Box) => boolean): number[][] {
  const root = boxes.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (near(boxes[i], boxes[j])) root[find(i)] = find(j);
  const groups = new Map<number, number[]>();
  boxes.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]));
  return [...groups.values()];
}

/**
 * The lines drawings stand in. Drawings level with one another - their heights overlapping, directly or through another - are
 * one row; drawings one over another - their widths overlapping - one column. They are read as rows where that gives no more
 * lines than columns would (a scheme reads across), else as columns. Rows go top to bottom, each left to right; columns left
 * to right, each top to bottom.
 */
export function linesOf(drawings: readonly Box[]): Line[] {
  const rows = groupsOf(drawings, (a, b) => a.y0 < b.y1 && b.y0 < a.y1);
  const columns = groupsOf(drawings, (a, b) => a.x0 < b.x1 && b.x0 < a.x1);
  const across = rows.length <= columns.length;
  const lines = (across ? rows : columns).map((g) =>
    across ? [...g].sort((i, j) => middleX(drawings[i]) - middleX(drawings[j])) : [...g].sort((i, j) => middleY(drawings[j]) - middleY(drawings[i])),
  );
  const top = (g: number[]) => Math.max(...g.map((i) => drawings[i].y1));
  const left = (g: number[]) => Math.min(...g.map((i) => drawings[i].x0));
  lines.sort((g, h) => (across ? top(h) - top(g) : left(g) - left(h)));
  return lines.map((g) => ({ across, drawings: g }));
}

/**
 * Starts for things of these sizes along a line, each wanted at `wanted`, kept in their order with `gap` between them, each as
 * near where it is wanted as can be (least squares: those that would overlap are moved apart together, about where they are
 * wanted on the whole - pool-adjacent-violators on the starts less the room those before them take).
 */
export function packed(wanted: readonly number[], sizes: readonly number[], gap: number): number[] {
  const before: number[] = [];
  let room = 0;
  for (const s of sizes) {
    before.push(room);
    room += s + gap;
  }
  const pools: { sum: number; n: number }[] = [];
  wanted.forEach((w, i) => {
    pools.push({ sum: w - before[i], n: 1 });
    while (pools.length > 1 && pools[pools.length - 2].sum / pools[pools.length - 2].n > pools[pools.length - 1].sum / pools[pools.length - 1].n) {
      const last = pools.pop()!;
      pools[pools.length - 1].sum += last.sum;
      pools[pools.length - 1].n += last.n;
    }
  });
  const starts: number[] = [];
  for (const p of pools) for (let k = 0; k < p.n; k++) starts.push(p.sum / p.n + before[starts.length]);
  return starts;
}

/** The sides tried for a line, in order: a drawing alone, its right, left, below, above; a row's, below and above; a column's, right and left. */
export function sidesOf(line: Line): Side[] {
  if (line.drawings.length === 1) return ["right", "left", "below", "above"];
  return line.across ? ["below", "above"] : ["right", "left"];
}

/** A line's molecules on one side, `out` beyond where they start: where each stands (by its drawing, in its order), the box of each. */
type Placed = { at: { x: number; y: number }[][]; boxes: Box[] };

/**
 * A line's molecules on one side of it, `out` beyond where they start - a gap from the line's edge on that side - and how much
 * further out they would have to go to clear a box in their way.
 */
function sideOf(line: Line, made: readonly FromDrawing[], side: Side): { at: (out: number) => Placed; past: (b: Box, out: number) => number } {
  const drawings = line.drawings.map((i) => made[i].drawing);
  const sets = line.drawings.map((i) => made[i].items);
  const placedFrom = (at: { x: number; y: number }[][]): Placed => ({
    at,
    boxes: at.flatMap((ps, s) => ps.map((p, k) => ({ x0: p.x + sets[s][k].reach.x0, x1: p.x + sets[s][k].reach.x1, y0: p.y + sets[s][k].reach.y0, y1: p.y + sets[s][k].reach.y1 }))),
  });
  if (side === "below" || side === "above") {
    // (each drawing's molecules side by side, centred under or over it - moved apart, in their order, where they would overlap -
    //  their tops on one line under the line's lowest drawing, or their feet on one line over its highest)
    const wide = sets.map((items) => items.reduce((a, t) => a + t.reach.x1 - t.reach.x0, 0) + GAP * Math.max(0, items.length - 1));
    const starts = packed(drawings.map((d, s) => middleX(d) - wide[s] / 2), wide, GAP);
    const edge0 = side === "below" ? Math.min(...drawings.map((d) => d.y0)) - GAP : Math.max(...drawings.map((d) => d.y1)) + GAP;
    const edgeOf = (out: number) => (side === "below" ? edge0 - out : edge0 + out);
    return {
      at: (out) => {
        const edge = edgeOf(out);
        return placedFrom(
          sets.map((items, s) => {
            let x = starts[s];
            return items.map((t) => {
              const p = { x: x - t.reach.x0, y: side === "below" ? edge - t.reach.y1 : edge - t.reach.y0 };
              x = p.x + t.reach.x1 + GAP;
              return p;
            });
          }),
        );
      },
      past: (b, out) => (side === "below" ? edgeOf(out) - (b.y0 - GAP) : b.y1 + GAP - edgeOf(out)),
    };
  }
  // (each drawing's molecules in a row going out from the line's edge on that side - the first nearest - each at its drawing's
  //  middle height, moved apart, top to bottom, where they would overlap)
  const low = sets.map((items) => Math.min(...items.map((t) => t.reach.y0)));
  const high = sets.map((items) => Math.max(...items.map((t) => t.reach.y1)));
  // (along the column downwards: a start is how far below 0 its top is)
  const tops = packed(drawings.map((d, s) => -(middleY(d) + high[s])), sets.map((_, s) => high[s] - low[s]), GAP);
  const ys = tops.map((t, s) => -t - high[s]);
  const edge0 = side === "right" ? Math.max(...drawings.map((d) => d.x1)) + GAP : Math.min(...drawings.map((d) => d.x0)) - GAP;
  const edgeOf = (out: number) => (side === "right" ? edge0 + out : edge0 - out);
  return {
    at: (out) => {
      const edge = edgeOf(out);
      return placedFrom(
        sets.map((items, s) => {
          let x = edge;
          return items.map((t) => {
            const p = { x: side === "right" ? x - t.reach.x0 : x - t.reach.x1, y: ys[s] };
            x = side === "right" ? p.x + t.reach.x1 + GAP : p.x + t.reach.x0 - GAP;
            return p;
          });
        }),
      );
    },
    past: (b, out) => (side === "right" ? b.x1 + GAP - edgeOf(out) : edgeOf(out) - (b.x0 - GAP)),
  };
}

/** A side as tried: its molecules where they would stand, how far out past what is in the way they went (0: free), whether seen whole. */
export type Tried = Placed & { side: Side; out: number; inView: boolean; box: Box };

/**
 * A line's molecules on each of its sides (`sidesOf`), each gone on out past whatever is in its way (`taken`), and whether
 * seen whole in `view` as the camera sees it (`eyeHeight`, for one in perspective).
 */
export function triedSides(line: Line, made: readonly FromDrawing[], view: Box | null, taken: readonly Box[], eyeHeight?: number): Tried[] {
  const height = Math.max(...line.drawings.flatMap((i) => made[i].items.map((t) => t.height)));
  return sidesOf(line).map((side) => {
    const s = sideOf(line, made, side);
    let out = 0;
    let placed = s.at(out);
    for (let tries = 0; tries <= taken.length; tries++) {
      const hit = taken.filter((b) => placed.boxes.some((p) => overlaps(b, p)));
      if (!hit.length) break;
      out += Math.max(...hit.map((b) => s.past(b, out)));
      placed = s.at(out);
    }
    const box = union(placed.boxes);
    return { ...placed, side, out, box, inView: !view || inside(seenAs(box, view, height, eyeHeight), view) };
  });
}

/**
 * The side taken of those tried, in order of preference: free and seen whole; free (the view going to it); seen whole, gone
 * out least; gone out least - the first of each, in the line's order of sides. Where the view cannot move to take it in
 * (`fixedView`: a conversation's frame), seen whole comes first: free, then gone out least.
 */
export function sideTaken(tried: readonly Tried[], fixedView = false): Tried {
  // (how far out, to a millionth of the page - a ten-thousandth of a bond: sides as far out as each other are tied, whatever
  //  the sums' last digits, and the first of them taken)
  const rank = (t: Tried) => {
    const out = Math.round(t.out * 1e6);
    return fixedView ? [t.inView ? 0 : 1, out > 0 ? 1 : 0, out] : [out > 0 ? 1 : 0, t.inView ? 0 : 1, out];
  };
  let best = tried[0];
  for (const t of tried.slice(1)) {
    const [a, b] = [rank(t), rank(best)];
    const k = a.findIndex((v, i) => v !== b[i]);
    if (k >= 0 && a[k] < b[k]) best = t;
  }
  return best;
}

/**
 * Where the molecules in 3D made from drawings come to rest: each drawing's, by its place among those given, in the order
 * they were made; whether all are seen whole in `view`; the box that holds them. Lines are placed in their order, each clear
 * of what is on the page (`taken`) and of the lines placed before it. Each molecule's reach takes in what stands on the page
 * with it (`room`: its chip under it, the mark of its notes to its right - utils/fitExtent `madeRoom`).
 */
export function placeBeside(
  made: readonly FromDrawing[],
  view: Box | null,
  options: { eyeHeight?: number; taken?: readonly Box[]; room?: { below: number; right: number }; fixedView?: boolean } = {},
): { at: { x: number; y: number }[][]; inView: boolean; box: Box } {
  const room = options.room ?? { below: 0, right: 0 };
  const withRoom = made.map((d) => ({ ...d, items: d.items.map((t) => ({ ...t, reach: { ...t.reach, x1: t.reach.x1 + room.right, y0: t.reach.y0 - room.below } })) }));
  const taken = [...(options.taken ?? [])];
  const at: { x: number; y: number }[][] = made.map(() => []);
  const boxes: Box[] = [];
  let inView = true;
  // (a drawing nothing was made from stands in no line)
  const some = made.flatMap((d, i) => (d.items.length ? [i] : []));
  for (const found of linesOf(some.map((i) => made[i].drawing))) {
    const line = { ...found, drawings: found.drawings.map((k) => some[k]) };
    const chosen = sideTaken(triedSides(line, withRoom, view, taken, options.eyeHeight), options.fixedView);
    line.drawings.forEach((i, s) => (at[i] = chosen.at[s]));
    taken.push(...chosen.boxes);
    boxes.push(chosen.box);
    inView &&= chosen.inView;
  }
  return { at, inView, box: boxes.length ? union(boxes) : { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity } };
}
