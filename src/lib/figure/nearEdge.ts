/**
 * The near edge of a ring drawn in perspective, a Haworth ring's above all: its front bond bold, and the two ring bonds that run to it
 * wedge-shaped, broad where they meet it, as Meno draws its own. They show which side of the ring is the
 * nearer and state no configuration at their narrow ends, as a wedge does: taken for wedges, they hid what the ring's own depth says of its
 * groups, up or down. Pure.
 */
import { LEVEL_EDGE, VERTICAL } from "../chem/perception/projection/recognise";
import { cross, dot, type Point } from "../layout/geometry";

type Bond = { a: number; b: number; order: number; stereo?: string; bold?: boolean };
/** A ring's near edge: its bold front, its two wedge-shaped sides (by index), and its ring's atoms, the front's first. */
type NearEdge = { front: Bond; sides: [number, number]; ring: number[] };

const unit = (p: Point, q: Point): Point => {
  const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  return { x: (q.x - p.x) / l, y: (q.y - p.y) / l };
};

function nearEdges(bonds: readonly Bond[]): NearEdge[] {
  const out: NearEdge[] = [];
  const beside = new Map<number, Set<number>>();
  for (const b of bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) beside.set(p, (beside.get(p) ?? new Set()).add(q));
  const joined = (p: number, q: number) => beside.get(p)!.has(q);
  for (const front of bonds) {
    if (!front.bold || front.order !== 1 || front.stereo) continue;
    const onto = (end: number) => bonds.flatMap((b, i) => (b.stereo === "up" && b.order === 1 && b.b === end ? [i] : []));
    for (const i of onto(front.a))
      for (const j of onto(front.b)) {
        const [p, q] = [bonds[i].a, bonds[j].a];
        const edge = [p, q, front.a, front.b];
        if (new Set(edge).size < 4) continue;
        // (round the back from one narrow end to the other: by one atom, a ring of five, or by two, a ring of six)
        const back = (n: number) => [...beside.get(n)!].filter((r) => !edge.includes(r));
        const round = back(p).flatMap((r) => (joined(r, q) ? [[r]] : back(q).flatMap((s) => (s !== r && joined(r, s) ? [[r, s]] : []))))[0];
        if (round) out.push({ front, sides: [i, j], ring: [front.a, front.b, p, q, ...round] });
      }
  }
  return out;
}

/**
 * The bonds, by index, that are the wedge-shaped sides of a ring's near edge: two solid wedges, each narrow at its `a`, whose broad ends are the
 * two ends of one bold single bond, all three bonds of one ring of five or six. Any other wedge - one alone at a bold bond, or one out of the
 * ring - is the wedge it is drawn as.
 */
export const nearEdgeSides = (bonds: readonly Bond[]): Set<number> => new Set(nearEdges(bonds).flatMap((e) => e.sides));

/**
 * The atoms' places, each structure whose rings in perspective stand askew on the page turned level: a page's reader takes a ring for one seen
 * from above only where its front edge is level (lib/chem/perception/projection/recognise `LEVEL_EDGE`), and a drawing turned whole, 12
 * degrees say, draws the same compound. Turned only where the figure itself says which way is up of the ring: its near edge marked
 * (`nearEdgeSides`, asked of `bonds` before they are changed), every bond out of the ring square to that edge, and every such ring of the
 * structure turned alike. `places` y up. Any other is left as it is drawn.
 */
export function turnedLevel(places: readonly Point[], bonds: readonly Bond[]): Point[] {
  const out = places.map(({ x, y }) => ({ x, y }));
  const edges = nearEdges(bonds);
  const part = partsOf(places.length, bonds);
  for (const k of new Set(edges.map((e) => part[e.front.a]))) {
    const ups = edges.filter((e) => part[e.front.a] === k).map((e) => upOf(e, places, bonds));
    if (ups.some((u) => !u)) continue;
    const up = unit({ x: 0, y: 0 }, { x: ups.reduce((t, u) => t + u!.x, 0), y: ups.reduce((t, u) => t + u!.y, 0) });
    const within = (u: Point, v: Point) => Math.abs(cross(u, v)) <= Math.sin(LEVEL_EDGE);
    // (level already, whichever way up)
    if (ups.some((u) => within(u!, { x: 0, y: 1 })) || !ups.every((u) => within(u!, up) && dot(u!, up) > 0)) continue;
    const own = places.flatMap((_, i) => (part[i] === k ? [i] : []));
    const m = { x: own.reduce((t, i) => t + places[i].x, 0) / own.length, y: own.reduce((t, i) => t + places[i].y, 0) / own.length };
    // (the turn that sets `up` straight up)
    for (const i of own) {
      const d = { x: places[i].x - m.x, y: places[i].y - m.y };
      out[i] = { x: m.x + d.x * up.y - d.y * up.x, y: m.y + d.x * up.x + d.y * up.y };
    }
  }
  return out;
}

/** Which way is up of a ring in perspective: from its near edge to its back, at right angles to the edge; none where a bond out of the ring goes any way but up or down. */
function upOf({ front, ring }: NearEdge, at: readonly Point[], bonds: readonly Bond[]): Point | null {
  const along = unit(at[front.a], at[front.b]);
  const square = { x: -along.y, y: along.x };
  const up = ring.reduce((t, i) => t + dot(square, { x: at[i].x - at[front.a].x, y: at[i].y - at[front.a].y }), 0) > 0 ? square : { x: -square.x, y: -square.y };
  const groups = bonds.flatMap((b) => (ring.includes(b.a) === ring.includes(b.b) ? [] : [unit(at[b.a], at[b.b])]));
  return groups.length && groups.every((g) => Math.abs(dot(g, along)) <= VERTICAL) ? up : null;
}

/** Which structure each atom is of, by the first of its atoms. */
function partsOf(n: number, bonds: readonly Bond[]): number[] {
  const part = Array.from({ length: n }, (_, i) => i);
  const top = (i: number): number => (part[i] === i ? i : (part[i] = top(part[i])));
  for (const b of bonds) part[Math.max(top(b.a), top(b.b))] = Math.min(top(b.a), top(b.b));
  return part.map((_, i) => top(i));
}
