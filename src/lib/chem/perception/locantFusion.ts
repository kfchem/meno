/**
 * Rings fused together as they are laid out to be numbered (P-25.3.2.3, P-25.3.3.1.1): every way the rings of a system stand on the page with
 * as many as can be in a horizontal row, most of them in the upper right quadrant, fewest in the lower left, most above the row; and from each,
 * the numbers round the edge. Pure geometry on rings given as cycles of atoms; which numbering is taken among those left is the caller's.
 *
 * A ring is laid out by the directions its bonds face, in degrees. A ring of six has one shape. Those of other sizes have several, and how far
 * a ring may be drawn out of shape is a matter of the eye (P-25.3.2.3.2): the two sets here (`free`) are both to be tried, and a system
 * that they number differently is not numbered. Three rings about one of seven or eight cannot be drawn with
 * the first set at all: then the smallest ring is the one out of shape (P-25.3.2.3.2), a ring of six on its side (`TURNED`).
 */
import * as ownMath from "../../ownMath";

/** The steps one system may take: past them it is not numbered. */
const MOST_LAID = 20_000;

const mirrored = (s: readonly number[]) => s.map((d) => (360 - d) % 360).sort((a, b) => a - b);
const turnedRound = (s: readonly number[]) => s.map((d) => (540 - d) % 360).sort((a, b) => a - b);
const every = (...shapes: number[][]): number[][] => {
  const all = shapes.flatMap((s) => [s, mirrored(s), turnedRound(s), mirrored(turnedRound(s))]);
  return [...new Map(all.map((s) => [s.join(), s])).values()];
};
const HEXAGON = [0, 60, 120, 180, 240, 300];
/** The ways the bonds of a ring of each size face, counterclockwise from the right. */
const SHAPES: Record<number, number[][]> = {
  3: every([0, 120, 240]),
  4: every([0, 90, 180, 270]),
  5: every([0, 60, 120, 240, 300], [0, 90, 180, 240, 300]),
  6: [HEXAGON],
  7: every([0, 60, 120, 180, 225, 270, 315], [0, 60, 100, 140, 220, 260, 300]),
  8: every([0, 45, 90, 135, 180, 225, 270, 315]),
};
const FREE: Record<number, number[][]> = {
  ...SHAPES,
  4: every([0, 90, 180, 270], [60, 120, 240, 300], [0, 60, 180, 240]),
  5: every(...SHAPES[5], [60, 120, 180, 240, 300], [0, 60, 120, 180, 240]),
  7: every(...SHAPES[7], [0, 60, 90, 120, 180, 240, 300], [0, 30, 60, 120, 180, 240, 300]),
};

const TURNED: Record<number, number[][]> = { ...SHAPES, 6: [HEXAGON, HEXAGON.map((d) => d + 30)] };

/** The rings with every bond two of them share run the other way round in each, as on a page; null where they cannot be. */
function oriented(rings: readonly (readonly number[])[]): number[][] | null {
  const out: (number[] | null)[] = rings.map(() => null);
  const ways = (r: readonly number[]) => r.map((a, i) => `${a}-${r[(i + 1) % r.length]}`);
  out[0] = [...rings[0]];
  for (let grew = true; grew; ) {
    grew = false;
    for (let i = 0; i < rings.length; i++) {
      if (out[i]) continue;
      for (const o of out) {
        if (!o) continue;
        const has = new Set(ways(o));
        const back = [...rings[i]].reverse();
        const clash = ways(rings[i]).some((w) => has.has(w));
        if (!clash && !ways(back).some((w) => has.has(w))) continue;
        out[i] = clash ? back : [...rings[i]];
        grew = true;
        break;
      }
    }
  }
  const all = out.flatMap((o) => (o ? ways(o) : []));
  return out.some((o) => !o) || new Set(all).size !== all.length ? null : (out as number[][]);
}

/** The atoms round the edge of a fused system, in order; null where its edge is not one ring. */
export function outlineOf(rings: readonly (readonly number[])[]): number[] | null {
  const way = oriented(rings);
  return way && edgeOf(way);
}

function edgeOf(way: readonly number[][]): number[] | null {
  const on = new Map<number, number>();
  const pairs = new Set(way.flatMap((r) => r.map((a, i) => `${a}-${r[(i + 1) % r.length]}`)));
  for (const r of way)
    for (let i = 0; i < r.length; i++) {
      const b = r[(i + 1) % r.length];
      if (pairs.has(`${b}-${r[i]}`)) continue;
      if (on.has(r[i])) return null;
      on.set(r[i], b);
    }
  const first = on.keys().next().value as number;
  const edge = [first];
  for (let a = on.get(first); a !== first; a = on.get(a!)) {
    if (a === undefined || edge.length > on.size) return null;
    edge.push(a);
  }
  return edge.length === on.size ? edge : null;
}

type Spot = { x: number; y: number; faces: number[] };
type Laid = { way: number[][]; spots: Spot[] };
const NEAR = 1e-6;
const apart = (a: number, b: number) => Math.min((a - b + 360) % 360, (b - a + 360) % 360);

/** Every way the rings can be put down, no two on each other. */
function layouts(way: number[][], shapes: Record<number, number[][]>): Laid[] | null {
  const shared = way.map((r, i) => r.map((a, k) => way.findIndex((o, j) => j !== i && o.some((b, m) => b === r[(k + 1) % r.length] && o[(m + 1) % o.length] === a))));
  const order = [0];
  for (let i = 0; i < order.length; i++) for (const j of shared[order[i]]) if (j >= 0 && !order.includes(j)) order.push(j);
  const out: Laid[] = [];
  const spots: Spot[] = [];
  let steps = 0;
  const put = (k: number): boolean => {
    if (k === order.length) {
      out.push({ way, spots: spots.slice() });
      return true;
    }
    const i = order[k];
    for (const shape of shapes[way[i].length])
      for (let turn = 0; turn < shape.length; turn++) {
        if (++steps > MOST_LAID) return false;
        const faces = way[i].map((_, b) => shape[(b + turn) % shape.length]);
        let at: { x: number; y: number } | null = k ? null : { x: 0, y: 0 };
        let fits = true;
        for (let b = 0; b < faces.length && fits; b++) {
          const j = shared[i][b];
          if (j < 0 || !spots[j]) continue;
          const [p, q] = [way[i][b], way[i][(b + 1) % way[i].length]];
          const theirs = spots[j].faces[way[j].findIndex((a, m) => a === q && way[j][(m + 1) % way[j].length] === p)];
          // (the first one holds it; one more that it closes round to may be a little off)
          if (apart(faces[b], (theirs + 180) % 360) > (at ? 30 : 0)) fits = false;
          else if (!at) at = { x: spots[j].x + ownMath.cos((theirs * Math.PI) / 180), y: spots[j].y + ownMath.sin((theirs * Math.PI) / 180) };
        }
        if (!fits || !at) continue;
        const here = at;
        if (spots.some((s) => s && ownMath.hypot(s.x - here.x, s.y - here.y) < 0.7)) continue;
        // (rings side by side that share no bond would lie on each other's edge)
        if (spots.some((s, j) => s && !shared[i].includes(j) && ownMath.hypot(s.x - here.x, s.y - here.y) < 1.05)) continue;
        spots[i] = { ...here, faces };
        const on = put(k + 1);
        delete spots[i];
        if (!on) return false;
      }
    return true;
  };
  return put(0) ? out : null;
}

/** What P-25.3.2.3.3 (a) to (d) count, each to be as low as it can be. */
function counts({ way, spots }: Laid): number[] {
  const half = (d: number) => (d > NEAR ? 1 : d < -NEAR ? 0 : 0.5);
  const beside = (i: number) => {
    const k = spots[i].faces.indexOf(0);
    return k < 0 ? -1 : way.findIndex((o, j) => j !== i && o.includes(way[i][k]) && o.includes(way[i][(k + 1) % way[i].length]) && Math.abs(spots[j].y - spots[i].y) < NEAR);
  };
  const next = spots.map((_, i) => beside(i));
  let best: number[] | null = null;
  for (let i = 0; i < spots.length; i++) {
    if (next.includes(i)) continue;
    const row = [i];
    while (next[row[row.length - 1]] >= 0) row.push(next[row[row.length - 1]]);
    const [x, y] = [(spots[i].x + spots[row[row.length - 1]].x) / 2, spots[i].y];
    const sum = (f: (s: Spot) => number) => spots.reduce((n, s) => n + f(s), 0);
    const now = [-row.length, -sum((s) => half(s.x - x) * half(s.y - y)), sum((s) => half(x - s.x) * half(y - s.y)), -sum((s) => half(s.y - y))];
    if (!best || less(now, best)) best = now;
  }
  return best!;
}
const less = (a: readonly number[], b: readonly number[]) => {
  const k = a.findIndex((x, i) => Math.abs(x - b[i]) > NEAR);
  return k >= 0 && a[k] < b[k];
};

/** How many rings stand in a horizontal row as a system is laid out (P-25.3.2.3.3 (a)); 0 where it cannot be. */
export function longestRow(rings: readonly (readonly number[])[]): number {
  const way = oriented(rings);
  const all = way && way.every((r) => r.length < 9) ? layouts(way, SHAPES) : null;
  return Math.max(0, ...(all ?? []).map((laid) => -counts(laid)[0]));
}

export type Numbered = { atoms: number[]; locants: { base: string; sup?: string }[] };

/** What is left by P-25.3.2.3.3 (a) and (b), by (c) after them, and by (d) after that; null where one of them cannot be numbered. */
export type Oriented = [Numbered[] | null, Numbered[] | null, Numbered[]];

/**
 * The numberings of a fused system from every orientation the rules leave, its atoms in the order of their locants. `carbon`: whether an atom
 * is one. Null where the system cannot be laid out, has a ring of more than eight atoms, or an atom inside it that is not carbon.
 */
export function orientations(rings: readonly (readonly number[])[], carbon: (a: number) => boolean, free: boolean): Oriented | null {
  const way = oriented(rings);
  if (!way || way.some((r) => r.length > 8)) return null;
  // (whether there is a way at all is the same for its mirror image)
  const usual = layouts(way, SHAPES);
  const turned = !!usual && !usual.length;
  const shapes = turned ? TURNED : free ? FREE : SHAPES;
  // (a ring smaller than six would be the one out of shape, and which way is open)
  if (turned && (way.length !== 4 || way.some((r) => r.length < 6))) return null;
  let best: number[] | null = null;
  let kept: { laid: Laid; counted: number[] }[] = [];
  for (const side of [way, way.map((r) => r.slice().reverse())]) {
    const all = layouts(side, shapes);
    if (!all) return null;
    for (const laid of all) {
      const counted = counts(laid);
      const now = counted.slice(0, 2);
      if (best && less(best, now)) continue;
      if (!best || less(now, best)) kept = [];
      best = now;
      kept.push({ laid, counted });
    }
  }
  // (with fewer in a row another ring out of shape might give more)
  if (turned && best?.[0] !== -3) return null;
  const ways = kept.map(({ laid, counted }) => ({ way: numbered(laid, carbon), counted }));
  const [two, three, four] = [2, 3, 4].map((n) => {
    const left = ways.filter((w) => !ways.some((o) => less(o.counted.slice(0, n), w.counted.slice(0, n)))).map((w) => w.way);
    return !left.length || left.some((w) => !w) ? null : (left as Numbered[]);
  });
  return four && [two, three, four];
}

/** Clockwise from the highest ring, of these the one farthest right (P-25.3.3.1.1), then the atoms inside (P-25.3.3.3.1). */
function numbered({ way, spots }: Laid, carbon: (a: number) => boolean): Numbered | null {
  const edge = edgeOf(way)?.reverse();
  if (!edge) return null;
  const fusion = (a: number) => way.filter((r) => r.includes(a)).length > 1;
  const top = spots.map((_, i) => i).sort((i, j) => (Math.abs(spots[i].y - spots[j].y) > NEAR ? spots[j].y - spots[i].y : spots[j].x - spots[i].x))[0];
  const n = edge.length;
  const starts = edge.flatMap((a, i) => (way[top].includes(a) && !fusion(a) && fusion(edge[(i + n - 1) % n]) ? [i] : []));
  if (starts.length > 1) return null;
  // (a ring with no atom of its own at the edge: the next one clockwise)
  const last = edge.findIndex((a, i) => way[top].includes(a) && !way[top].includes(edge[(i + 1) % n]));
  const from = starts.length ? starts[0] : Array.from({ length: n }, (_, k) => (last + k) % n).find((i) => !fusion(edge[i]))!;
  const atoms = Array.from({ length: n }, (_, k) => edge[(from + k) % n]);
  let count = 0;
  let letter = 0;
  const locants: Numbered["locants"] = atoms.map((a) => {
    if (fusion(a) && carbon(a)) return { base: `${count}${String.fromCharCode(97 + letter++)}` };
    letter = 0;
    return { base: String(++count) };
  });
  const near = new Map<number, number[]>();
  for (const r of way) r.forEach((a, i) => near.set(a, [...(near.get(a) ?? []), r[(i + 1) % r.length], r[(i + r.length - 1) % r.length]]));
  for (const inner of [...near.keys()].filter((a) => !edge.includes(a))) {
    if (!carbon(inner)) return null;
    let reached = [inner];
    for (let far = 1; ; far++) {
      reached = reached.flatMap((a) => near.get(a)!);
      // (the nearest at the edge: an atom inside that has its locant already is none)
      const at = atoms.findIndex((a, i) => i < n && reached.includes(a));
      if (at < 0) continue;
      atoms.push(inner);
      locants.push({ base: locants[at].base, sup: String(far) });
      break;
    }
  }
  return { atoms, locants };
}
