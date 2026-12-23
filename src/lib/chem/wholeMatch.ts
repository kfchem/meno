/**
 * One structure's atoms laid on another's, the whole of the one on the whole of the other: each atom on one of its kind, bonded atoms on
 * bonded atoms and no others - and of all the ways that can be done, the one of least cost (docs/WORKSPACE.md, *Hydrogens and bond
 * orders*, *Given from a SMILES*). What an atom's kind is and what a pair of atoms or of bonds costs is the caller's: nothing here knows
 * of chemistry. Beside it, `holdsSubstructure` (./substructure) finds one structure within another, each bond by its order, and gives
 * the first place it finds.
 *
 * How it is found. The atoms are told apart by their kind and, over and over, by their neighbours' (`classesOf`, over both structures
 * at once); an atom alone in its class has one place it can go. What is left falls into parts joined to each other only through atoms
 * already laid, so that each part's best is its own, whatever the others': it is found by laying one of its atoms and dividing again
 * (`laid`), and which part goes on which, where several are alike, is the assignment of least cost. A molecule of twenty tert-butyl
 * groups so takes a sum of their ways, never the product.
 */
import { hungarian } from "./accelMapper";

/** A structure to lay on another: each atom's kind, and the bonds, by atom index. */
export type MatchGraph = { kinds: readonly string[]; bonds: readonly { a1: number; a2: number }[] };

/** What it costs, zero or more, to lay atom `a` of the one on atom `b` of the other, and bond `a` on bond `b`: by index. */
export type MatchCosts = { atoms?: (a: number, b: number) => number; bonds?: (a: number, b: number) => number };

/** The one structure's atoms on the other's, each by its place (`atoms`), and its bonds (`bonds`). */
export type Match = { atoms: number[]; bonds: number[] };

/** How many atoms the search lays, every try counted, before it stops with none found. */
export const MOST_LAID = 400_000;

/** Two costs nearer than this are alike: the first found is kept. */
const ALIKE = 1e-9;
/** What stands in an assignment for a pair that cannot be. */
const NEVER = 1e12;
/** Of more parts alike than this, each is laid on the next free one it can be, not on the one of least cost: a box of a solvent. */
const MOST_ASSIGNED = 60;

type Near = { to: number; bond: number }[][];

function nearOf(g: MatchGraph): Near {
  const near: Near = g.kinds.map(() => []);
  g.bonds.forEach((b, k) => {
    near[b.a1].push({ to: b.a2, bond: k });
    near[b.a2].push({ to: b.a1, bond: k });
  });
  return near;
}

/** Each atom's class, both structures' numbered as one: atoms of one class have one kind, and neighbours of the same classes, however far that is followed. */
function classesOf(graphs: readonly [MatchGraph, MatchGraph], nears: readonly [Near, Near]): [number[], number[]] {
  let known = new Map<string, number>();
  const named = (text: string) => {
    const at = known.get(text) ?? known.size;
    known.set(text, at);
    return at;
  };
  let classes = graphs.map((g) => g.kinds.map((k) => named(k))) as [number[], number[]];
  for (let count = known.size; ; count = known.size) {
    known = new Map();
    classes = classes.map((of, g) =>
      of.map((c, i) =>
        named(
          `${c}:${nears[g][i]
            .map((e) => of[e.to])
            .sort((p, q) => p - q)
            .join(",")}`,
        ),
      ),
    ) as [number[], number[]];
    if (known.size === count) return classes;
  }
}

/** A part's atoms by class, as one text: two parts can be laid on one another only where theirs are the same. */
const classText = (atoms: readonly number[], classes: readonly number[]) =>
  atoms
    .map((i) => classes[i])
    .sort((p, q) => p - q)
    .join(",");

/** The atoms of `among` in the parts they make, joined by bonds between them alone: each part's in their order. */
function partsOf(among: readonly number[], near: Near): number[][] {
  const left = new Set(among);
  const parts: number[][] = [];
  for (const start of among) {
    if (!left.delete(start)) continue;
    const part = [start];
    for (const i of part) for (const { to } of near[i]) if (left.delete(to)) part.push(to);
    parts.push(part.sort((p, q) => p - q));
  }
  return parts;
}

type Laid = { cost: number; pairs: [number, number][] };

/**
 * `a`'s atoms on `b`'s, whole on whole, at least cost: null where the two are not one graph. `finished` false, the search stopped at
 * `most` atoms laid: what it has by then - a match that may not be the one of least cost, or none - is not its answer.
 */
export function wholeMatch(a: MatchGraph, b: MatchGraph, costs: MatchCosts = {}, most = MOST_LAID): { match: Match | null; finished: boolean } {
  const none = { match: null, finished: true };
  const n = a.kinds.length;
  if (n !== b.kinds.length || a.bonds.length !== b.bonds.length) return none;
  const [nearA, nearB] = [nearOf(a), nearOf(b)];
  const [classA, classB] = classesOf([a, b], [nearA, nearB]);
  const all = a.kinds.map((_, i) => i);
  if (classText(all, classA) !== classText(all, classB)) return none;

  const bondB = new Map(b.bonds.map((x, k) => [x.a1 < x.a2 ? x.a1 * n + x.a2 : x.a2 * n + x.a1, k]));
  const between = (p: number, q: number) => bondB.get(p < q ? p * n + q : q * n + p);
  // (where each atom of `a` is laid, and which of `b`'s are taken: of the branch being tried alone)
  const on = new Array<number>(n).fill(-1);
  const taken = new Array<boolean>(n).fill(false);
  const lay = (i: number, t: number) => {
    on[i] = t;
    taken[t] = true;
  };
  const lift = (i: number) => {
    taken[on[i]] = false;
    on[i] = -1;
  };
  let count = 0;
  let stopped = false;

  /** What laying `i` on `t` costs beside those laid already; null where a bond of the one is none of the other's. */
  const costOf = (i: number, t: number): number | null => {
    if (++count > most) stopped = true;
    if (stopped || classA[i] !== classB[t]) return null;
    let cost = costs.atoms?.(i, t) ?? 0;
    let held = 0;
    for (const { to, bond } of nearA[i]) {
      if (on[to] < 0) continue;
      const k = between(t, on[to]);
      if (k == null) return null;
      held++;
      cost += costs.bonds?.(bond, k) ?? 0;
    }
    // (nor may the other have one that this has not: known now, before the rest is laid)
    return nearB[t].filter((e) => taken[e.to]).length === held ? cost : null;
  };

  /** Several parts on as many, each on one it can be, at least cost in all. */
  const assigned = (ps: readonly number[][], ts: readonly number[][]): Laid | null => {
    if (ps.length !== ts.length) return null;
    if (!ps.length) return { cost: 0, pairs: [] };
    const [textP, textT] = [ps.map((p) => classText(p, classA)), ts.map((t) => classText(t, classB))];
    let cost = 0;
    const pairs: [number, number][] = [];
    for (const text of new Set(textP)) {
      const p = ps.filter((_, k) => textP[k] === text);
      const t = ts.filter((_, k) => textT[k] === text);
      if (p.length !== t.length) return null;
      const chosen: Laid[] = [];
      if (p.length > MOST_ASSIGNED) {
        const free = [...t];
        for (const x of p) {
          let found: Laid | null = null;
          const k = free.findIndex((y) => (found = laid(x, y)) != null);
          if (k < 0) return null;
          free.splice(k, 1);
          chosen.push(found!);
        }
      } else {
        const ways = p.map((x) => t.map((y) => laid(x, y)));
        const to = p.length === 1 ? [0] : hungarian(ways.map((row) => row.map((w) => w?.cost ?? NEVER)));
        for (const [k, row] of ways.entries()) {
          const way = row[to[k]];
          if (!way) return null;
          chosen.push(way);
        }
      }
      for (const c of chosen) {
        cost += c.cost;
        pairs.push(...c.pairs);
      }
    }
    return { cost, pairs };
  };

  /** One part on one, joined to what is laid already as it is: its atom with the most of its bonds to those tried on each of the other's it can be, and what that leaves divided again. */
  const known = new Map<string, Laid | null>();
  const laid = (p: readonly number[], t: readonly number[]): Laid | null => {
    if (stopped || p.length !== t.length) return null;
    const held = (i: number) => nearA[i].filter((e) => on[e.to] >= 0).length;
    // (the same part on the same, the atoms round it laid alike: asked once. A part is all that hangs together between those round it, so
    //  its first atom and they say which it is)
    const round = new Set(p.flatMap((i) => nearA[i].flatMap((e) => (on[e.to] >= 0 ? [e.to] : []))));
    const key = `${p[0]}|${[...round].sort((x, y) => x - y).map((i) => `${i}>${on[i]}`).join(",")}|${t.join(",")}`;
    const was = known.get(key);
    if (was !== undefined) return was;
    const first = p.reduce((best, i) => (held(i) > held(best) ? i : best), p[0]);
    let best: Laid | null = null;
    for (const at of t) {
      const own = costOf(first, at);
      if (own == null || (best && own >= best.cost - ALIKE)) continue;
      lay(first, at);
      const rest = assigned(
        partsOf(p.filter((i) => i !== first), nearA),
        partsOf(t.filter((i) => i !== at), nearB),
      );
      lift(first);
      if (rest && (!best || own + rest.cost < best.cost - ALIKE)) best = { cost: own + rest.cost, pairs: [[first, at], ...rest.pairs] };
      if (stopped) break;
    }
    if (!stopped) known.set(key, best);
    return best;
  };

  // (an atom alone in its class: one place it can go. The bonds between two such are looked at with the later of them)
  const members = new Map<number, number[]>();
  classA.forEach((c, i) => members.set(c, [...(members.get(c) ?? []), i]));
  const placeOf = new Map(classB.map((c, t) => [c, t]));
  const left: number[] = [];
  for (const [c, own] of members) {
    if (own.length > 1) left.push(...own);
    else if (costOf(own[0], placeOf.get(c)!) == null) return { match: null, finished: !stopped };
    else lay(own[0], placeOf.get(c)!);
  }
  const free = classB.flatMap((_, t) => (taken[t] ? [] : [t]));
  const found = assigned(
    partsOf(left.sort((p, q) => p - q), nearA),
    partsOf(free, nearB),
  );
  if (!found) return { match: null, finished: !stopped };
  for (const [i, t] of found.pairs) lay(i, t);
  return { match: { atoms: on, bonds: a.bonds.map((x) => between(on[x.a1], on[x.a2])!) }, finished: !stopped };
}
