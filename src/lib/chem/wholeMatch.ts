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
 *
 * What is asked of several atoms at once (`MatchHold`: a centre and all round it) ties them: they are of one part until all of them are
 * laid, in both structures alike, so that a part's best is still its own.
 */
import { hungarian } from "./accelMapper";

/** A structure to lay on another: each atom's kind, and the bonds, by atom index. */
export type MatchGraph = { kinds: readonly string[]; bonds: readonly { a1: number; a2: number }[] };

/** What it costs, zero or more, to lay atom `a` of the one on atom `b` of the other, and bond `a` on bond `b`: by index. */
export type MatchCosts = { atoms?: (a: number, b: number) => number; bonds?: (a: number, b: number) => number };

/**
 * What is asked of several of the one structure's atoms together: of a run of atoms each bonded to the next (`run`; most often one atom,
 * or two) and of every atom bonded to its two ends, whether where they are laid (`on`, each atom's place, by index) will do.
 */
export type MatchHold = { run: readonly number[]; holds: (on: readonly number[]) => boolean };

/** The one structure's atoms on the other's, each by its place (`atoms`), and its bonds (`bonds`). */
export type Match = { atoms: number[]; bonds: number[] };

/** How many atoms the search lays, every try counted, before it stops with none found. */
export const MOST_LAID = 400_000;

/** Two costs nearer than this are alike: the first found is kept. */
const ALIKE = 1e-9;
/** What each hold that is not kept costs: more than all the caller's costs together, so that the way that keeps the most of them is found, and of those the one of least cost. */
const UNKEPT = 1e6;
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

/** Every run of atoms, each bonded to the next and none twice, whose classes are `of` in turn. */
function runsLike(of: readonly number[], classes: readonly number[], near: Near): number[][] {
  let runs = classes.flatMap((c, i) => (c === of[0] ? [[i]] : []));
  for (const c of of.slice(1)) runs = runs.flatMap((run) => near[run[run.length - 1]].flatMap(({ to }) => (classes[to] === c && !run.includes(to) ? [[...run, to]] : [])));
  return runs;
}

/** A run's atoms, and all that is bonded to its two ends. */
const roundRun = (run: readonly number[], near: Near) => [...new Set([...run, ...[run[0], run[run.length - 1]].flatMap((i) => near[i].map((e) => e.to))])];

/** A part's atoms by class, as one text: two parts can be laid on one another only where theirs are the same. */
const classText = (atoms: readonly number[], classes: readonly number[]) =>
  atoms
    .map((i) => classes[i])
    .sort((p, q) => p - q)
    .join(",");

/** The atoms of `among` in the parts they make, joined by what ties two of them (`tied`: a bond, or one hold): each part's in their order. */
function partsOf(among: readonly number[], tied: readonly (readonly number[])[]): number[][] {
  const left = new Set(among);
  const parts: number[][] = [];
  for (const start of among) {
    if (!left.delete(start)) continue;
    const part = [start];
    for (const i of part) for (const to of tied[i]) if (left.delete(to)) part.push(to);
    parts.push(part.sort((p, q) => p - q));
  }
  return parts;
}

type Laid = { cost: number; pairs: [number, number][] };

/**
 * `a`'s atoms on `b`'s, whole on whole: of the ways that keep the most of `holds`, the one of least cost; null where the two are not one
 * graph. Which holds it keeps is the caller's to ask of the match. `finished` false, the search stopped at
 * `most` atoms laid: what it has by then - a match that may not be the one of least cost, or none - is not its answer.
 */
export function wholeMatch(a: MatchGraph, b: MatchGraph, costs: MatchCosts = {}, holds: readonly MatchHold[] = [], most = MOST_LAID): { match: Match | null; finished: boolean } {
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
  // (and in what order, those not laid after all that are)
  const turn = new Array<number>(n).fill(Infinity);
  let laidNow = 0;
  const lay = (i: number, t: number) => {
    on[i] = t;
    taken[t] = true;
    turn[i] = laidNow++;
  };
  const lift = (i: number) => {
    taken[on[i]] = false;
    on[i] = -1;
    turn[i] = Infinity;
    laidNow--;
  };
  let count = 0;
  let stopped = false;

  // (what ties an atom to others: its bonds, and each hold it is of - and, since two structures' parts must be alike, each run of atoms
  //  that a hold's could be laid on, held or not)
  const asked = [...new Set(holds.map((h) => h.run.map((i) => classA[i]).join(",")))].map((of) => of.split(",").map(Number));
  const tiesOf = (classes: readonly number[], near: Near) => {
    const of = near.map(() => [] as { run: readonly number[]; all: readonly number[] }[]);
    for (const run of asked.flatMap((c) => runsLike(c, classes, near))) {
      const all = roundRun(run, near);
      for (const i of all) of[i].push({ run, all });
    }
    return { of, tied: near.map((es, i) => [...new Set([...es.map((e) => e.to), ...of[i].flatMap((k) => k.all)])].filter((j) => j !== i)) };
  };
  const { of: runsAt, tied: tiedA } = tiesOf(classA, nearA);
  const { tied: tiedB } = tiesOf(classB, nearB);
  // (each hold is asked with the last of its atoms)
  const heldAt = a.kinds.map(() => [] as { all: readonly number[]; holds: MatchHold["holds"] }[]);
  for (const h of holds) {
    const all = roundRun(h.run, nearA);
    for (const i of all) heldAt[i].push({ all, holds: h.holds });
  }
  const unkept = (i: number, t: number) => {
    if (!heldAt[i].length) return 0;
    on[i] = t;
    const lost = heldAt[i].filter((h) => h.all.every((j) => on[j] >= 0) && !h.holds(on)).length;
    on[i] = -1;
    return lost * UNKEPT;
  };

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
    return nearB[t].filter((e) => taken[e.to]).length === held ? cost + unkept(i, t) : null;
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
          let k = free.findIndex((y) => ((found = laid(x, y))?.cost ?? NEVER) < UNKEPT);
          if (k < 0) k = free.findIndex((y) => (found = laid(x, y)) != null);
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

  /**
   * The atom of a part to lay next: the one with the most of its bonds to those laid - but before it one that is bonded to them and of a
   * hold begun, the hold begun first before others: laid whole before what lies beyond it, a hold ties no more together than it must.
   */
  const firstOf = (p: readonly number[]): number => {
    let [first, most, soonest] = [p[0], -1, Infinity];
    for (const i of p) {
      const held = nearA[i].filter((e) => on[e.to] >= 0).length;
      const begun = held ? Math.min(Infinity, ...runsAt[i].flatMap((k) => k.run.map((j) => turn[j]))) : Infinity;
      if (begun < soonest || (begun === soonest && held > most)) [first, most, soonest] = [i, held, begun];
    }
    return first;
  };

  /** One part on one, joined to what is laid already as it is: one of its atoms (`firstOf`) tried on each of the other's it can be, and what that leaves divided again. */
  const known = new Map<string, Laid | null>();
  const laid = (p: readonly number[], t: readonly number[]): Laid | null => {
    if (stopped || p.length !== t.length) return null;
    // (the same part on the same, the atoms round it laid alike: asked once. A part is all that hangs together between those round it, so
    //  its first atom and they say which it is)
    const round = new Set(p.flatMap((i) => tiedA[i].filter((j) => on[j] >= 0)));
    const key = `${p[0]}|${[...round].sort((x, y) => x - y).map((i) => `${i}>${on[i]}`).join(",")}|${t.join(",")}`;
    const was = known.get(key);
    if (was !== undefined) return was;
    const first = firstOf(p);
    let best: Laid | null = null;
    for (const at of t) {
      const own = costOf(first, at);
      if (own == null || (best && own >= best.cost - ALIKE)) continue;
      lay(first, at);
      const rest = assigned(
        partsOf(p.filter((i) => i !== first), tiedA),
        partsOf(t.filter((i) => i !== at), tiedB),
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
    partsOf(left.sort((p, q) => p - q), tiedA),
    partsOf(free, tiedB),
  );
  if (!found) return { match: null, finished: !stopped };
  for (const [i, t] of found.pairs) lay(i, t);
  return { match: { atoms: on, bonds: a.bonds.map((x) => between(on[x.a1], on[x.a2])!) }, finished: !stopped };
}
