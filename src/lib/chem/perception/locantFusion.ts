/**
 * Rings fused together as they are laid out to be numbered (P-25.3.2.3, P-25.3.3.1.1): every way the rings of a system stand on the page with
 * as many as can be in a horizontal row, most of them in the upper right quadrant, fewest in the lower left, most above the row; and from each,
 * the numbers round the edge. Pure geometry on rings given as cycles of atoms; which numbering is taken among those left is the caller's.
 *
 * A ring is laid out by the directions its bonds face, in degrees, in the shapes of the rule's figure (P-25.3.2.3.1, `SHAPES`); only one of
 * seven has one more, with one side upright, which the numbers in general use go by: `bothUpright` leaves it out, to see what hangs on it.
 * Where a system can be drawn with them, no ring is drawn out of shape (P-25.3.2.3.2), also where that leaves fewer rings in the row. Where it cannot, how far a ring may be is a matter of the eye: two sets (`free`) are both to be tried, and a
 * system that they number differently is not numbered. Three rings about one of seven or eight cannot be drawn with the first set at all: then
 * the smallest ring is the one out of shape, a ring of six on its side (`TURNED`).
 */
import * as ownMath from "../../ownMath";

/** The steps one system may take: past them it is not numbered. */
const MOST_LAID = 20_000;

type Shapes = Record<number, number[][]>;
const mirrored = (s: readonly number[]) => s.map((d) => (360 - d) % 360).sort((a, b) => a - b);
const turnedRound = (s: readonly number[]) => s.map((d) => (540 - d) % 360).sort((a, b) => a - b);
const every = (...shapes: number[][]): number[][] => {
  const all = shapes.flatMap((s) => [s, mirrored(s), turnedRound(s), mirrored(turnedRound(s))]);
  return [...new Map(all.map((s) => [s.join(), s])).values()];
};
const HEXAGON = [0, 60, 120, 180, 240, 300];
/** The ways the bonds of a ring of each size face, counterclockwise from the right. */
const SHAPES: Shapes = {
  3: every([0, 120, 240]),
  4: every([0, 90, 180, 270]),
  5: every([0, 90, 180, 240, 300]),
  6: [HEXAGON],
  // (the figure's, its steep sides at 45 degrees for 18, where no ring but one more of seven stands on them; then the one with one side upright)
  7: every([0, 60, 120, 180, 225, 270, 315], [0, 60, 100, 140, 220, 260, 300]),
  8: every([0, 60, 90, 120, 180, 240, 270, 300]),
};
const FREE: Shapes = {
  ...SHAPES,
  4: every([0, 90, 180, 270], [60, 120, 240, 300], [0, 60, 180, 240]),
  7: every(...SHAPES[7], [0, 60, 90, 120, 180, 240, 300], [0, 30, 60, 120, 180, 240, 300]),
};
/** The rings of five out of shape, for a system that cannot be drawn without one (P-25.3.2.3.2). */
const LEANING = every(...SHAPES[5], [0, 60, 120, 240, 300]);
const LEANING_FREE = every(...LEANING, [60, 120, 180, 240, 300], [0, 60, 120, 180, 240]);
/** How far the sides of two rings may be from each other where one of them is out of shape, in degrees. */
const OFF = 30;
const TURNED: Shapes = { ...SHAPES, 5: LEANING, 6: [HEXAGON, HEXAGON.map((d) => d + 30)] };

const asItIs = (shapes: Shapes): Shapes => shapes;
/** The shapes without the ring of seven that the figure does not show: of a ring in a row both sides are upright there. */
const asFigured = (shapes: Shapes): Shapes => ({ ...shapes, 7: shapes[7].filter((s) => s.includes(0) && s.includes(180)) });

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

/**
 * Whether two rings that share an atom and no bond lie on each other there; null where they share none. Sides that would fall together do not
 * count: they are drawn apart a little, which puts no ring out of shape (P-25.3.2.3.2, the second example).
 */
function meetIn(one: readonly number[], ones: readonly number[], other: readonly number[], others: readonly number[]): boolean | null {
  const a = one.find((x) => other.includes(x));
  if (a === undefined) return null;
  // (the angle inside a ring at the atom: where it begins, and how wide it is)
  const [[from, wide], [next, far]] = ([[one, ones], [other, others]] as const).map(([ring, faces]) => {
    const k = ring.indexOf(a);
    return [faces[k], 180 - ((faces[k] - faces[(k + ring.length - 1) % ring.length] + 360) % 360)];
  });
  return (next - from + 360) % 360 < wide - 1 || (from - next + 360) % 360 < far - 1;
}

/** On each side of each ring the ring that is there, or -1. */
const besideEach = (way: readonly (readonly number[])[]) => way.map((r, i) => r.map((a, k) => way.findIndex((o, j) => j !== i && o.some((b, m) => b === r[(k + 1) % r.length] && o[(m + 1) % o.length] === a))));

/** Which ring is put down first, and against which one each other is, by its index (the first one's own is -1); left out, the first that is there. */
type Put = { first: number; against?: readonly number[] };
const MOST_AGAINST = 400;

/**
 * Every choice of the ring that each one is put down against, where the drawing hangs on it; null where there is no such choice, and none where
 * there are too many. Three rings about one atom close up, each side as long as the next, only if they have 120 degrees there: a ring of six
 * always, any other in some of its corners. With `others` rings that are not of six, or with four at the atom, the third can be in one place by
 * the first and in another by the second, and which of them comes first must not hang on the order of the atoms. (Two others, where every side
 * lies on its neighbour's; one, where a ring is out of shape.)
 */
function choices(way: readonly (readonly number[])[], others: 1 | 2): (readonly number[])[] | null {
  const at = new Map<number, number[]>();
  way.forEach((r, i) => r.forEach((a) => at.set(a, [...(at.get(a) ?? []), i])));
  if (![...at.values()].some((on) => on.length > 3 || (on.length > 2 && on.filter((i) => way[i].length !== 6).length >= others))) return null;
  const beside = besideEach(way);
  const sides = beside.flatMap((on, i) => [...new Set(on)].filter((j) => j > i).map((j) => [i, j]));
  const out: number[][] = [];
  // (each set of sides that holds the rings together with none to spare)
  const take = (k: number, groups: readonly number[], taken: readonly (readonly number[])[]) => {
    if (out.length > MOST_AGAINST) return;
    if (taken.length === way.length - 1) {
      const against = way.map(() => -1);
      const order = [0];
      for (const i of order) for (const [a, b] of taken) for (const [x, y] of [[a, b], [b, a]]) if (x === i && !order.includes(y)) { against[y] = i; order.push(y); }
      out.push(against);
      return;
    }
    if (k === sides.length || sides.length - k < way.length - 1 - taken.length) return;
    const [i, j] = sides[k];
    if (groups[i] !== groups[j]) take(k + 1, groups.map((g) => (g === groups[j] ? groups[i] : g)), [...taken, sides[k]]);
    take(k + 1, groups, taken);
  };
  take(0, way.map((_, i) => i), []);
  return out.length > MOST_AGAINST ? [] : out;
}

/** What the figure leaves open of how rings lie by each other: `flatFives` and `overLevel` of `orientations`. */
type Allowed = { flatFives: boolean; overLevel: boolean };

/** Every way the rings can be put down, no two on each other. */
function layouts(way: number[][], shapes: Shapes, off: number, { first, against }: Put, { flatFives, overLevel }: Allowed): Laid[] | null {
  const shared = besideEach(way);
  const order = [first];
  for (let i = 0; i < order.length; i++) for (const j of shared[order[i]]) if (j >= 0 && !order.includes(j) && (!against || against[j] === order[i])) order.push(j);
  const out: Laid[] = [];
  const spots: Spot[] = [];
  let steps = 0;
  /** Where ring `j`, which is down, has the side that is side `b` of ring `i`. */
  const facing = (i: number, b: number, j: number) => spots[j].faces[way[j].findIndex((a, m) => a === way[i][(b + 1) % way[i].length] && way[j][(m + 1) % way[j].length] === way[i][b])];
  /** Whether a level side of a ring of eight stands between rings `i`, its sides facing `faces`, and `j`. */
  const levelBetween = (i: number, faces: readonly number[], j: number) => shared[i].some((m, b) => {
    const k = shared[j].indexOf(m);
    return m >= 0 && k >= 0 && !!spots[m] && way[m].length === 8 && apart(faces[b], spots[j].faces[k]) === 60 && (faces[b] + spots[j].faces[k]) % 360 === 180;
  });
  const put = (k: number): boolean => {
    if (k === order.length) {
      out.push({ way, spots: spots.slice() });
      return true;
    }
    const i = order[k];
    // (the side it is put down by, and which way that must face: a step is a way of it that does, or how many there are would hang on the order)
    const by = k ? shared[i].findIndex((j) => j >= 0 && spots[j] && (!against || against[i] === j)) : -1;
    const must = by < 0 ? 0 : (facing(i, by, shared[i][by]) + 180) % 360;
    for (const shape of shapes[way[i].length])
      for (let turn = 0; turn < shape.length; turn++) {
        if (by >= 0 && shape[(by + turn) % shape.length] !== must) continue;
        if (++steps > MOST_LAID) return false;
        const faces = way[i].map((_, b) => shape[(b + turn) % shape.length]);
        let at: { x: number; y: number } | null = k ? null : { x: 0, y: 0 };
        let fits = true;
        for (let b = 0; b < faces.length && fits; b++) {
          const j = shared[i][b];
          if (j < 0 || !spots[j]) continue;
          if (!flatFives && way[i].length === 5 && way[j].length === 5 && faces[b] % 180 === 90) fits = false;
          const theirs = facing(i, b, j);
          // (the first one holds it; one more that it closes round to may be `off` by so much)
          const holds = against ? against[i] === j : !at;
          if (apart(faces[b], (theirs + 180) % 360) > (holds ? 0 : off)) fits = false;
          else if (holds) at = { x: spots[j].x + ownMath.cos((theirs * Math.PI) / 180), y: spots[j].y + ownMath.sin((theirs * Math.PI) / 180) };
        }
        if (!fits || !at) continue;
        const here = at;
        if (spots.some((s) => s && ownMath.hypot(s.x - here.x, s.y - here.y) < 0.7)) continue;
        // (rings side by side that share no bond would lie on each other's edge; those that meet in an atom have their angles there to go by)
        if (spots.some((s, j) => s && !shared[i].includes(j) && (meetIn(way[i], faces, way[j], s.faces) ?? (ownMath.hypot(s.x - here.x, s.y - here.y) < 1.05 && !(overLevel && levelBetween(i, faces, j)))))) continue;
        spots[i] = { ...here, faces };
        const on = put(k + 1);
        delete spots[i];
        if (!on) return false;
      }
    return true;
  };
  return put(0) ? out : null;
}

/** One way of drawing a system: the shapes, how far a side may be off its neighbour's, how the rings are put down, and whether the smallest is the one out of shape. */
type Drawn = { shapes: Shapes; off: number; puts: readonly Put[]; turned: boolean };

/**
 * The ways a system is to be drawn, which must all say the same: with no ring out of shape where that can be (P-25.3.2.3.2), then one for each choice
 * of the rings they are put down against (`choices`); else one for each ring put down first. Null where it cannot be laid out or too much is open.
 */
function drawn(way: number[][], free: boolean, own: (shapes: Shapes) => Shapes, allowed: Allowed): Drawn[] | null {
  // (only a ring of four, which the figure has square, is asked both ways, for the numbers such systems have in general use are those of it
  // leaning; whether there is a way at all is the same for the mirror image)
  const held = choices(way, 2);
  if (held && !held.length) return null;
  const upright = (held ?? [undefined]).map((against): Put => ({ first: 0, against })).filter((put) => layouts(way, own(SHAPES), 0, put, allowed)?.length);
  if (upright.length) {
    const ways = upright.map((put): Drawn => ({ shapes: own(free ? { ...SHAPES, 4: FREE[4] } : SHAPES), off: 0, puts: [put], turned: false }));
    if (ways.length < 2) return ways;
    // (every side faces its neighbour's in all of them: rings that share an upright side are in a row, whichever side was left open in putting them
    // down, and a shorter row is one that was broken there)
    const rows = ways.map((how) => rowOf(way, how, allowed));
    const most = Math.max(...rows.map((n) => n ?? 0));
    return rows.includes(null) ? null : ways.filter((_, i) => rows[i] === most);
  }
  // (which ring takes up what is out of shape goes by the one each is put down against: every way of it is asked, and all must reach a drawing and
  // say the same. Where no three rings but of six meet, it is enough to ask for each one first)
  const leaned = choices(way, 1);
  if (leaned && !leaned.length) return null;
  const puts: Put[] = leaned ? leaned.map((against) => ({ first: 0, against })) : way.map((_, first) => ({ first }));
  const from = puts.map((put) => layouts(way, own({ ...SHAPES, 5: LEANING }), OFF, put, allowed));
  if (from.some((all) => !all)) return null;
  const turned = from.some((all) => !all!.length);
  // (a ring smaller than six would be the one out of shape, and which way is open)
  if (turned && (way.length !== 4 || way.some((r) => r.length < 6))) return null;
  const shapes = own(turned ? TURNED : { ...(free ? FREE : SHAPES), 5: free ? LEANING_FREE : LEANING });
  return (turned ? [puts] : puts.map((put) => [put])).map((some) => ({ shapes, off: OFF, puts: some, turned }));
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

/**
 * How many rings stand in a horizontal row as a system is laid out (P-25.3.2.3.3 (a)): as in `orientations`, no ring out of shape where none needs to
 * be, and every way of drawing it that the rule leaves open must say the same. Null where they do not, or where it cannot be laid out.
 */
export function longestRow(rings: readonly (readonly number[])[]): number | null {
  const way = oriented(rings);
  if (!way || way.some((r) => r.length > 8)) return null;
  const said = new Set<number | null>();
  for (const own of way.some((r) => r.length === 7) ? [asItIs, asFigured] : [asItIs])
    for (const free of [false, true]) {
      const each = drawn(way, free, own, { flatFives: true, overLevel: false });
      for (const how of each ?? [null]) said.add(how && rowOf(way, how));
      if (said.size > 1) return null;
      // (in shape a ring of four is square, as the figure has it)
      if (each?.every((how) => !how.off)) break;
    }
  return [...said][0];
}

/** The longest row of one way of drawing a system; null where that cannot be said. */
function rowOf(way: number[][], { shapes, off, puts, turned }: Drawn, allowed: Allowed = { flatFives: true, overLevel: false }): number | null {
  let most = 0;
  for (const put of puts) {
    const all = layouts(way, shapes, off, put, allowed);
    if (!all) return null;
    for (const laid of all) most = Math.max(most, -counts(laid)[0]);
  }
  return !most || (turned && most !== 3) ? null : most;
}

export type Numbered = { atoms: number[]; locants: { base: string; sup?: string }[] };

/** What is left by P-25.3.2.3.3 (a) and (b), by (c) after them, and by (d) after that; null where one of them cannot be numbered. */
export type Oriented = [Numbered[] | null, Numbered[] | null, Numbered[]];

/**
 * The numberings of a fused system from every orientation the rules leave, its atoms in the order of their locants. `carbon`: whether an atom
 * is one; `flatFives`: whether two rings of five may stand one on the other, the side between them level; `bothUpright`: whether a ring of seven is
 * only laid as the figure has it; `overLevel`: whether two rings that share no bond may lie on a ring of eight either side of its level side. One answer, or one for each choice of the rings they are put down against (`choices`), or where a ring is out of
 * shape one for each ring put down first, which must all say the same. Null where the system cannot be laid out, has a ring of more than eight
 * atoms, or an atom inside it that is not carbon.
 */
export function orientations(rings: readonly (readonly number[])[], carbon: (a: number) => boolean, free: boolean, flatFives = true, bothUpright = false, overLevel = false): Oriented[] | null {
  const way = oriented(rings);
  if (!way || way.some((r) => r.length > 8)) return null;
  const each = drawn(way, free, bothUpright ? asFigured : asItIs, { flatFives, overLevel })?.map((how) => orientedFrom(way, how, carbon, { flatFives, overLevel }));
  return !each || each.some((o) => !o) ? null : (each as Oriented[]);
}

/** What the rules leave of the ways the rings can be put down in one of the ways `puts`. */
function orientedFrom(way: number[][], { shapes, off, puts, turned }: Drawn, carbon: (a: number) => boolean, allowed: Allowed): Oriented | null {
  let best: number[] | null = null;
  let kept: { laid: Laid; counted: number[] }[] = [];
  for (const side of [way, way.map((r) => r.slice().reverse())]) {
    const all = puts.map((put) => layouts(side, shapes, off, put, allowed));
    if (all.some((a) => !a)) return null;
    for (const laid of all.flatMap((a) => a!)) {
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

/**
 * Three rings, or four (`endOfRow`), of which one has more than eight atoms, for which the figure of P-25.3.2.3.1 has no shape: the numbers from every way they may be
 * turned, and of each whether it is one the rules leave whatever shape the large ring is given (`sure`). Null where that hangs on the shape.
 *
 * Three about one atom: any two are the row, and the third, above the side between them, is cut by the upright axis and counts half (P-25.3.2.3.3
 * (b)) in all six. A middle ring with the others on opposite sides: a row of three, and all four are alike. On a ring of six with the others on
 * neighbouring sides the axis cuts the third too, wherever its middle is, and all four are alike; but one of three or four atoms may stand wholly
 * to the right of it, and is then the one on top. With one side between them the third is up and to the right, which is sure of a small one.
 * On a large ring with the others not opposite: whether they are a row of three its shape says, and then all four are alike; if not, the one in the
 * row is on the left, the large ring on the right of the side they share, which is the middle of a row of two, and the third up and to the right,
 * or cut by the upright axis, and all four are alike again. So the two with the third on the right are left in every case, if the two rings on the
 * large one have as many atoms: of two that differ the axis may cut one only, and the other is then on top.
 */
export function aboutLarge(rings: readonly (readonly number[])[], carbon: (a: number) => boolean): { numbers: Numbered; sure: boolean }[] | null {
  const way = oriented(rings);
  if (!way || way.length < 3 || way.length > 4 || !way.some((r) => r.length > 8)) return null;
  const out: { numbers: Numbered | null; sure: boolean }[] = [];
  for (const side of [way, way.map((r) => r.slice().reverse())]) {
    /** On which side of ring `i`, counterclockwise, ring `j` is: null for none, -1 for more than one. */
    const on = (i: number, j: number) => {
      const both = side[i].flatMap((a, k) => (side[j].includes(a) && side[j].includes(side[i][(k + 1) % side[i].length]) ? [k] : []));
      return both.length > 1 || side[i].filter((a) => side[j].includes(a)).length > 2 ? -1 : (both[0] ?? null);
    };
    if (way.length === 4) {
      const row = endOfRow(side, on);
      if (!row) return null;
      out.push({ numbers: numbered({ way: side, spots: side.map((_, i) => ({ x: 0, y: i === row.top ? 1 : 0, faces: [] })) }, carbon), sure: row.right });
      continue;
    }
    const pairs = [[0, 1, 2], [1, 2, 0], [2, 0, 1]].map(([i, j, k]) => ({ i, j, k, at: on(i, j) }));
    if (pairs.some((p) => p.at === -1)) return null;
    // (the ring put highest, or farthest right in a row, is the one that the numbers begin in)
    const first = (top: number, sure: boolean) => out.push({ numbers: numbered({ way: side, spots: side.map((_, i) => ({ x: 0, y: i === top ? 1 : 0, faces: [] })) }, carbon), sure });
    const open = pairs.filter((p) => p.at === null);
    if (!open.length) {
      if (!side[0].some((a) => side[1].includes(a) && side[2].includes(a))) return null;
      for (const top of [0, 1, 2]) first(top, true);
      continue;
    }
    if (open.length > 1) return null;
    const { i, j, k: middle } = open[0];
    const size = side[middle].length;
    for (const [top, row] of [[i, j], [j, i]]) {
      // (from the side with the ring in the row on, counterclockwise: the one before it is above it where that ring is on the left)
      const from = (on(middle, top)! - on(middle, row)! + size) % size;
      if (size % 2 === 0 && from === size / 2) first(top, true);
      else if (size > 8 && from > 1 && from < size - 1) first(top, from > size / 2 && side[top].length === side[row].length);
      else if (size !== 6) return null;
      else if (from === 1 || from === 5) first(top, side[top].length < 5 ? from === 5 : side[row].length > 4);
      else if (from === 4) first(top, side[top].length < 9);
    }
  }
  return out.some((o) => !o.numbers) ? null : (out as { numbers: Numbered; sure: boolean }[]);
}

/**
 * Four rings, a large one at the end of a row of three and the fourth on it, one side between it and the row: on the large ring's upper left where
 * that is at the right end, and right of the middle of the row, which is in the ring before. The fourth is then the one on top, and `right` says
 * that the large ring is at the right end. Null for any others.
 */
function endOfRow(side: readonly (readonly number[])[], on: (i: number, j: number) => number | null): { top: number; right: boolean } | null {
  const beside = side.map((_, i) => side.flatMap((__, j) => (j !== i && on(i, j) !== null ? [j] : [])));
  const large = side.findIndex((r) => r.length > 8);
  const middle = beside[large].find((i) => beside[i].length === 2);
  const top = beside[large].find((i) => beside[i].length === 1);
  if (beside[large].length !== 2 || middle === undefined || top === undefined || side[top].length < 5) return null;
  const end = beside[middle].find((i) => i !== large)!;
  if (beside[end].length !== 1 || [[large, middle], [large, top], [middle, end]].some(([i, j]) => on(i, j) === -1)) return null;
  const size = side[middle].length;
  // (the two sides of the middle ring that are upright are those farthest apart, P-25.3.2.3.3 (a))
  const apart = Math.abs(on(middle, large)! - on(middle, end)!);
  if ((size !== 5 && size !== 6) || Math.min(apart, size - apart) !== Math.floor(size / 2)) return null;
  const from = (on(large, top)! - on(large, middle)! + side[large].length) % side[large].length;
  return from === 2 || from === side[large].length - 2 ? { top, right: from > 2 } : null;
}
