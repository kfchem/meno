/**
 * Where a SMARTS is found in a structure: Meno's matcher of the patterns ./smartsText reads, in a structure as ./smartsTarget gives it.
 * Each atom of the pattern lies on an atom of the structure, no two on one, every bond of the pattern on a bond between them that does;
 * the structure's further atoms and bonds are no matter. The rules the manual leaves open are said here and in docs/FILE-IO.md, *SMARTS*.
 *
 * - **Every place, or each set of atoms once.** A benzene ring lies on itself in twelve ways and is one place: `unique`, by the atoms
 *   taken, is the answer unless `all` is asked, or `first`, the first found.
 * - **A pattern never holds the machine.** Each try is a step, in patterns inside others too, and a search that has taken `STEPS_MOST`
 *   of them stops and says so (`finished` false): what it has found is found, and what it has not is not known. The search keeps its own
 *   stack, so that a long pattern has no depth to run out of.
 * - **A hand** (`@`, `@@`) is asked of a centre whose configuration is stated; one not stated has neither, and `@?` takes it too. An atom
 *   not written round the centre stands where a SMILES's H does: after the atom before the centre, or first where none is. The centres
 *   of an AND or OR group are found as drawn or all turned over, together, as such a group states.
 * - **`/` and `\`** are asked of a double bond with one at each of its ends, and are single bonds else. A double bond of a ring of seven
 *   atoms or fewer is cis in its ring; one whose sides are not stated is found where one end's marks all have `?`.
 * - **Components**: atoms in one pair of parentheses at the outside, `(C.C)`, lie in one molecule; those of two, `(C).(C)`, in two.
 */
import type { IdentityInput } from "./identity";
import { pairsMarked, shapedBy, standsAlike, turnStating } from "./smilesStereo";
import { smartsTarget, type SmartsTarget, type TargetBond } from "./smartsTarget";
import { isDouble, runEnds, type AtomTest, type BondTest, type Smarts, type SmartsBond, type Tests } from "./smartsText";

export { readSmarts, SmartsError, smartsErrorSaid, type Smarts, type SmartsErrorCode } from "./smartsText";
export { smartsTarget, type SmartsTarget } from "./smartsTarget";

/** How many steps a search takes before it stops, saying so. */
export const STEPS_MOST = 1_000_000;

/** A search's answer: each place found, the structure's atom for each atom of the pattern, by index (-1 a hydrogen counted, not drawn); and whether the search was finished. */
export type SmartsFound = { found: number[][]; finished: boolean };

/** Where `pattern` is found in `target`: each set of atoms once (`unique`), every way it lies (`all`), or the first way found (`first`). */
export function smartsFound(pattern: Smarts, target: SmartsTarget | IdentityInput, want: "unique" | "all" | "first" = "unique", most = STEPS_MOST): SmartsFound {
  const search = smartsSearch(pattern, "around" in target ? target : smartsTarget(target), want, most);
  for (;;) {
    const at = search.next();
    if (at.done) return at.value;
  }
}

/**
 * The same search for who shares its thread: it stops for a breath every `PART` steps (each `next`), and what is found is what it returns. One
 * atom asked of a pattern inside the pattern is a stretch with no breath in it: past `hold` steps of it the search stops, unfinished.
 */
export function* smartsSearch(pattern: Smarts, t: SmartsTarget, want: "unique" | "all" | "first", most: number, hold = Infinity): Generator<null, SmartsFound> {
  const search = new Search(t, most, hold);
  const found: number[][] = [];
  let finished = true;
  try {
    for (const map of search.places(pattern, want, null)) if (map) found.push(map);
      else yield null;
  } catch (e) {
    if (!(e instanceof Stopped)) throw e;
    finished = false;
  }
  return { found: found.map((map) => map.map((k) => t.atoms[k].at)), finished };
}

/** How many steps a search takes between two breaths: some tenths of a millisecond. */
const PART = 1_000;

/** The search has taken its steps. */
class Stopped extends Error {}

/** `tests` answered by `of`, null where one cannot be said yet: true, false, or null. */
function answered<T>(tests: Tests<T>, of: (test: T) => boolean | null): boolean | null {
  let whole: boolean | null = true;
  for (const some of tests) {
    let any: boolean | null = false;
    for (const all of some) {
      let every: boolean | null = true;
      for (const { not, test } of all) {
        const said = of(test);
        if (said === not) {
          every = false;
          break;
        }
        if (said === null) every = null;
      }
      if (every) {
        any = true;
        break;
      }
      if (every === null) any = null;
    }
    if (any === false) return false;
    if (any === null) whole = null;
  }
  return whole;
}

const holdsTest = <T extends { is: string }>(tests: Tests<T>, is: (test: T) => boolean): boolean => tests.some((some) => some.some((all) => all.some((t) => is(t.test))));

/** Whether an atom's tests ask for hydrogen by name, `[H]` or `[#1]`, in themselves or in the first atom of a pattern inside them: only such a one finds a plain hydrogen. */
const asksHydrogen = (tests: Tests<AtomTest>): boolean =>
  tests.some((some) => some.some((all) => all.some(({ not, test }) => !not && ((test.is === "element" && test.number === 1) || (test.is === "inside" && asksHydrogen(test.pattern.atoms[0].tests))))));

/** What of a pattern is worked out once, whatever it is looked for in. */
type Prepared = {
  /** Each atom's bonds: the atom at the other end, and the bond. */
  near: { to: number; bond: SmartsBond }[][];
  hydrogen: boolean[];
  /** Each atom's kind: the first atom asked the same, so that a structure's atom is tested once for all of them. */
  kinds: number[];
  /** The atoms with a stereo mark; the bonds with a direction; the pairs of atoms a double bond, or an odd run of them, may join. */
  marked: number[];
  directed: SmartsBond[];
  doubles: [number, number][];
  /** Whether some of its parts are asked to be of one piece. */
  grouped: boolean;
};
/** The way a pattern is gone through in a structure: its atoms, each after one it is bonded to (`parents`), and each part's first with where it can be (`roots`). */
type Plan = { order: number[]; roots: (readonly number[] | null)[]; parents: { to: number; bond: SmartsBond }[] };
const prepared = new WeakMap<Smarts, Prepared>();
function prepare(p: Smarts): Prepared {
  const had = prepared.get(p);
  if (had) return had;
  const near: Prepared["near"] = p.atoms.map(() => []);
  for (const bond of p.bonds) {
    near[bond.a].push({ to: bond.b, bond });
    near[bond.b].push({ to: bond.a, bond });
  }
  const directed = p.bonds.filter((b) => holdsTest(b.tests, (t) => t.is === "up" || t.is === "down"));
  const doubles: [number, number][] = [];
  if (directed.length) {
    doubles.push(...p.bonds.filter((b) => !directed.includes(b)).map((b): [number, number] => [b.a, b.b]));
    // (an odd run of cumulated double bonds has sides at its two ends: C/C=C=C=C/C)
    for (const b of p.bonds.filter(isDouble)) {
      let [ends, from] = [[b.a, b.b] as [number, number], [b.b, b.a]];
      for (let steps = 0; steps < p.atoms.length; steps++) {
        const next = ends.map((e, k) => (near[e].length === 2 ? near[e].find((n) => n.to !== from[k] && isDouble(n.bond)) : undefined));
        if (!next[0] || !next[1]) break;
        [from, ends] = [ends, [next[0].to, next[1].to]];
        doubles.push(ends);
      }
    }
  }
  const kindOf = new Map<string, number>();
  const kinds = p.atoms.map((a, i) => {
    const asked = JSON.stringify(a.tests);
    if (!kindOf.has(asked)) kindOf.set(asked, i);
    return kindOf.get(asked)!;
  });
  const made: Prepared = { near, kinds, hydrogen: p.atoms.map((a) => asksHydrogen(a.tests)), marked: p.atoms.flatMap((a, i) => (holdsTest(a.tests, (t) => t.is === "mark") ? [i] : [])), directed, doubles, grouped: p.atoms.some((a) => a.group != null) };
  prepared.set(p, made);
  return made;
}

/** One search: its steps, and what it has found of each pattern inside a pattern, by the structure's atom. */
class Search {
  private steps = 0;
  private readonly inside = new Map<Smarts, Int8Array>();
  private readonly fitting = new Map<Smarts, Map<number, Int8Array>>();
  /** Each pattern's way through the structure, the same wherever its first atom is asked to lie; null where some part of it lies nowhere. */
  private readonly plans = new Map<Smarts, Plan | null>();
  private breath = 0;

  constructor(
    private readonly t: SmartsTarget,
    private readonly most: number,
    private readonly hold = Infinity,
  ) {}

  private step(): void {
    if (++this.steps > this.most || this.steps - this.breath > this.hold) throw new Stopped();
  }

  /** Whether a breath is due, `outer` the pattern asked for itself: one inside it has none. */
  private due(outer: boolean): boolean {
    if (!outer || this.steps - this.breath < PART) return false;
    this.breath = this.steps;
    return true;
  }

  /** Every place of `p` as it is found: the structure's atom for each of its own; with its first atom on `start`, where given; null for a breath. */
  *places(p: Smarts, want: "unique" | "all" | "first", start: number | null): Generator<number[] | null, void> {
    const { near, hydrogen, kinds, marked, directed, grouped } = prepare(p);
    const n = p.atoms.length;
    const size = this.t.atoms.length;
    // (what each atom of the structure is to each of the pattern's, kept for the whole search: 0 not asked, 1 no, 2 yes or not known until the rest lies)
    const known = this.fitting.get(p) ?? new Map(kinds.map((kind) => [kind, new Int8Array(size)]));
    this.fitting.set(p, known);
    const fits = (i: number, x: number): boolean => {
      // (a hydrogen the pattern outside has asked for by name is one inside it too)
      if (start === x && i === 0) return answered(p.atoms[0].tests, (test) => this.atomIs(test, x)) !== false;
      const of = known.get(kinds[i])!;
      if (of[x]) return of[x] === 2;
      this.step();
      const said = !(this.t.atoms[x].plain && !hydrogen[i]) && answered(p.atoms[i].tests, (test) => this.atomIs(test, x)) !== false;
      of[x] = said ? 2 : 1;
      return said;
    };
    // the order: each atom after one it is bonded to; each part of the pattern from the atom that fits fewest
    //  - found once for a pattern inside another, whichever atom that is asked of: its first part is from its first atom then
    if (start !== null && !fits(0, start)) return;
    const had = this.plans.get(p);
    if (had === null) return;
    const roots: Plan["roots"] = had?.roots ?? [];
    const parents: Plan["parents"] = had?.parents ?? [];
    const order: number[] = had?.order ?? [];
    const at = new Array<number>(had ? 0 : n).fill(-1);
    const lists0 = new Map<number, number[]>();
    const outer = start === null;
    const parted = new Array<boolean>(had ? 0 : n).fill(false);
    this.plans.set(p, had ?? null);
    for (let s = 0; s < n && !had; s++) {
      if (parted[s]) continue;
      const part = [s];
      parted[s] = true;
      for (const i of part)
        for (const { to } of near[i])
          if (!parted[to]) {
            parted[to] = true;
            part.push(to);
          }
      let root = s;
      let on: number[] | null = null;
      if (s === 0 && !outer) on = [];
      else
        for (const j of part) {
          // (each kind once for the whole pattern, by the first atom of this part that is of it)
          if (on && part.find((i) => kinds[i] === kinds[j]) !== j) continue;
          let other = lists0.get(kinds[j]);
          if (!other) {
            lists0.set(kinds[j], (other = []));
            for (let x = 0; x < size; x++) {
              if (fits(j, x)) other.push(x);
              if (this.due(outer)) yield null;
            }
          }
          if (!other.length) return;
          if (!on || other.length < on.length) [root, on] = [j, other];
        }
      const queue = [root];
      at[root] = order.length;
      roots[order.length] = on;
      order.push(root);
      for (const i of queue)
        for (const e of near[i])
          if (at[e.to] < 0) {
            at[e.to] = order.length;
            roots[order.length] = null;
            parents[order.length] = { to: i, bond: e.bond };
            order.push(e.to);
            queue.push(e.to);
          }
    }
    this.plans.set(p, { order, roots, parents });
    // (a long pattern takes its time to be laid down at all)
    for (let s = 64; s < n; s += 64) this.step();
    const map = new Array<number>(n).fill(-1);
    const used = new Set<number>();
    const seen = new Set<string>();
    const lies = (k: number, x: number): boolean => {
      const i = order[k];
      if (used.has(x) || !fits(i, x)) return false;
      for (const { to, bond } of near[i]) {
        if (map[to] < 0) continue;
        const e = this.t.around[x].find((b) => b.to === map[to]);
        if (!e || answered(bond.tests, (test) => bondIs(test, this.t.bonds[e.bond])) === false) return false;
      }
      if (!grouped || p.atoms[i].group == null) return true;
      const piece = this.t.atoms[x].piece;
      for (let j = 0; j < k; j++) {
        const other = p.atoms[order[j]].group;
        if (other != null && (other === p.atoms[i].group) !== (this.t.atoms[map[order[j]]].piece === piece)) return false;
      }
      return true;
    };
    // (its own stack: the candidates of each atom in the order, and how far each has been gone through)
    const lists: (readonly number[])[] = [start === null ? roots[0]! : [start]];
    const gone = [0];
    while (lists.length) {
      if (this.due(outer)) yield null;
      const k = lists.length - 1;
      const i = order[k];
      if (map[i] >= 0) {
        used.delete(map[i]);
        map[i] = -1;
      }
      if (gone[k] >= lists[k].length) {
        lists.pop();
        gone.pop();
        continue;
      }
      const x = lists[k][gone[k]++];
      this.step();
      if (!lies(k, x)) continue;
      map[i] = x;
      used.add(x);
      if (k + 1 < n) {
        lists.push(roots[k + 1] ?? this.t.around[map[parents[k + 1].to]].map((e) => e.to));
        gone.push(0);
        continue;
      }
      if (want === "unique") {
        const key = [...map].sort((a, b) => a - b).join(",");
        if (seen.has(key)) continue;
        if (!this.stands(p, marked, map) || !this.sided(p, directed, map)) continue;
        seen.add(key);
      } else if (!this.stands(p, marked, map) || !this.sided(p, directed, map)) continue;
      yield [...map];
      if (want === "first") return;
    }
  }

  /** What an atom's test says of `x`; null for its mark, which only the whole place says. */
  private atomIs(test: AtomTest, x: number): boolean | null {
    const a = this.t.atoms[x];
    const is = (n: number | null, has: number) => (n === null ? has > 0 : has === n);
    switch (test.is) {
      case "any":
        return true;
      case "aromatic":
        return a.aromatic;
      case "aliphatic":
        return !a.aromatic && a.number > 0;
      case "element":
        return a.number === test.number && (test.aromatic === undefined || test.aromatic === a.aromatic);
      case "mass":
        return a.isotope === test.n;
      case "charge":
        return a.charge === test.n;
      case "degree":
        return is(test.n, a.degree);
      case "hydrogens":
        return is(test.n, a.hydrogens);
      case "implicit":
        return is(test.n, a.implicit);
      case "connections":
        return is(test.n, a.connections);
      case "valence":
        return is(test.n, a.valence);
      case "ringBonds":
        return is(test.n, a.ringBonds);
      case "ringSize":
        return is(test.n, a.ringSize);
      case "rings":
        return test.n ? this.t.rings(x) === test.n : test.n === null ? a.ringSize > 0 : a.ringSize === 0;
      case "mark":
        return null;
      case "inside": {
        let known = this.inside.get(test.pattern);
        if (!known) this.inside.set(test.pattern, (known = new Int8Array(this.t.atoms.length)));
        if (!known[x]) {
          known[x] = this.places(test.pattern, "first", x).next().done ? 1 : 2;
        }
        return known[x] === 2;
      }
    }
  }

  /** Whether every atom with a mark stands as it says: those of one AND or OR group all as drawn, or all turned over. */
  private stands(p: Smarts, marked: readonly number[], map: readonly number[]): boolean {
    if (!marked.length) return true;
    const sets = new Map<number, number[]>();
    for (const i of marked) {
      const g = this.t.atoms[map[i]].group ?? -1 - i;
      sets.set(g, [...(sets.get(g) ?? []), i]);
    }
    return [...sets].every(([g, atoms]) =>
      (g >= 0 ? [false, true] : [false]).some((over) => atoms.every((i) => answered(p.atoms[i].tests, (test) => (test.is === "mark" ? this.markIs(p, i, test, map, over) : this.atomIs(test, map[i]))) === true)),
    );
  }

  private markIs(p: Smarts, i: number, test: Extract<AtomTest, { is: "mark" }>, map: readonly number[], over: boolean): boolean {
    const { atoms, input } = this.t;
    const centre = atoms[map[i]];
    const placed = (j: number) => atoms[map[j]].at;
    if (test.class === "TH") {
      if (!centre.tetra) return test.unstated;
      const own = centre.tetra.neighbours.length === 3 ? [...centre.tetra.neighbours, -1] : [...centre.tetra.neighbours];
      const turn = handOf(own, roundOf(p, i, null).map((j) => (j < 0 ? null : placed(j))));
      return turn === null ? test.unstated : (turn * centre.tetra.volume > 0) === ((test.number === 1) !== over);
    }
    if (test.class === "AL") {
      const ends = runEnds(p, i)!;
      const [first, last] = ends.map((e) => placed(e.end));
      const axis = (input.axes ?? []).find((x) => x.atoms.includes(first) && x.atoms.includes(last));
      if (!axis) return test.unstated;
      // (each end's two neighbours, one not written being the other there is, or the end's H)
      const own = ends.map((e) => {
        const round = roundOf(p, e.end, e.before).map((j) => (j < 0 ? null : placed(j)));
        const there = this.t.around[map[e.end]].filter((b) => b.to !== map[e.before]).map((b) => atoms[b.to].at);
        const left = there.find((at) => !round.includes(at)) ?? -1;
        return round.map((at) => at ?? left);
      });
      const turn = turnStating({ ...axis, atoms: axis.atoms }, axis.atoms[0] === first ? own : [own[1], own[0]]);
      return (turn === "@") === (test.number === 1);
    }
    const metal = centre.at;
    const round = p.atoms[i].around.map(placed);
    if (centre.connections !== round.length || new Set(round).size !== round.length) return false;
    const shaped = (input.shaped ?? []).find((x) => x.metal === metal);
    const across = (input.arrangements ?? []).find((x) => x.metal === metal);
    if (test.class === "SP") return across ? standsAlike(across, { metal, pairs: pairsMarked(`SP${test.number}`, round)! }) : test.unstated;
    return shaped ? standsAlike(shaped, shapedBy({ atom: metal, class: test.class, number: test.number, neighbours: round })!) : test.unstated;
  }

  /** Whether the bonds with a direction lie so, about every double bond with one at each end; one with none across from it is a single bond, and no more. */
  private sided(p: Smarts, directed: readonly SmartsBond[], map: readonly number[]): boolean {
    if (!directed.length) return true;
    const { atoms, bonds, around } = this.t;
    const bondOf = (b: SmartsBond) => bonds[around[map[b.a]].find((e) => e.to === map[b.b])!.bond];
    /** Of each directed bond, those it is tied to: -1 the one up where the other is down, both from their first atom. */
    const ties = directed.map(() => [] as { to: number; sign: number }[]);
    for (const [q, r] of prepare(p).doubles) {
      const [x, y] = [map[q], map[r]];
      const has = (i: number, not: number) => directed.flatMap((b, k) => ((b.a === i && b.b !== not) || (b.b === i && b.a !== not) ? [k] : []));
      const [here, there] = [has(q, r), has(r, q)];
      if (!here.length || !there.length) continue;
      const between = around[x].find((e) => e.to === y);
      const bond = between && bonds[between.bond];
      if (bond && (bond.order !== 2 || bond.aromatic)) continue;
      const run = bond ? undefined : (this.t.input.cumulated ?? []).find((c) => c.atoms.includes(atoms[x].at) && c.atoms.includes(atoms[y].at));
      const sides = bond ? bond.sides : run;
      if (!sides) {
        const open = (ks: number[]) => ks.every((k) => answered(directed[k].tests, (test) => (test.is === "up" || test.is === "down" ? test.unstated : bondIs(test, bondOf(directed[k])))) === true);
        if (!open(here) && !open(there)) return false;
        continue;
      }
      const first = bond ? bonds[between.bond].a === x : run!.atoms[0] === atoms[x].at;
      const [refX, refY] = first ? sides.refs : [sides.refs[1], sides.refs[0]];
      // (each neighbour above its end or below it, the reference of the first above: +1 where its bond, up, has it above)
      const height = (k: number, i: number, ref: number, refHeight: number) => {
        const b = directed[k];
        const beside = atoms[map[b.a === i ? b.b : b.a]].at;
        return (beside === ref ? refHeight : -refHeight) * (b.a === i ? 1 : -1);
      };
      const all = [...here.map((k) => ({ k, up: height(k, q, refX, 1) })), ...there.map((k) => ({ k, up: height(k, r, refY, sides.cis ? 1 : -1) }))];
      for (const s of all.slice(1)) {
        ties[all[0].k].push({ to: s.k, sign: all[0].up * s.up });
        ties[s.k].push({ to: all[0].k, sign: all[0].up * s.up });
      }
    }
    const up = new Array<number>(directed.length).fill(0);
    for (let s = 0; s < directed.length; s++) {
      if (up[s]) continue;
      up[s] = 1;
      const set = [s];
      for (const k of set)
        for (const { to, sign } of ties[k]) {
          if (!up[to]) {
            up[to] = up[k] * sign;
            set.push(to);
          } else if (up[to] !== up[k] * sign) return false;
        }
      const lie = (turn: number) => set.every((k) => answered(directed[k].tests, (test) => (test.is === "up" || test.is === "down" ? bondIs(test, bondOf(directed[k])) !== false && (up[k] * turn > 0) === (test.is === "up") : bondIs(test, bondOf(directed[k])))) === true);
      if (!lie(1) && !lie(-1)) return false;
    }
    return true;
  }
}

/** What a bond's test says of `b`; null for a direction on a single bond, which only the whole place says. */
function bondIs(test: BondTest, b: TargetBond): boolean | null {
  switch (test.is) {
    case "any":
      return true;
    case "ring":
      return b.ring;
    case "aromatic":
      return b.aromatic;
    case "single":
      return b.order === 1 && !b.aromatic;
    case "double":
      return b.order === 2 && !b.aromatic;
    case "triple":
      return b.order === 3 && !b.quadruple;
    case "quadruple":
      return b.quadruple;
    default:
      return b.order === 1 && !b.aromatic ? null : false;
  }
}

/** The atoms round `i` in the order a stereo mark reads them, but `not`, with -1 where one is not written: after the atom before it, or first where it has none. */
function roundOf(p: Smarts, i: number, not: number | null): number[] {
  const { around, first } = p.atoms[i];
  const whole = around.length >= (not === null ? 4 : 3);
  const listed = whole ? around : first ? [-1, ...around] : [around[0], -1, ...around.slice(1)];
  return listed.filter((j) => j !== not);
}

/** The turn that takes a centre's neighbours `own` to `round`, 1 or -1 (null in `round` the one of them not written there); null where they are not the same. */
function handOf(own: readonly number[], round: readonly (number | null)[]): 1 | -1 | null {
  if (own.length !== 4 || round.length !== 4) return null;
  const left = own.filter((n) => !round.includes(n));
  const lies = round.map((n) => own.indexOf(n ?? left[0]));
  if (left.length > 1 || new Set(lies).size !== 4 || lies.includes(-1)) return null;
  let sign = 1;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (lies[i] > lies[j]) sign = -sign;
  return sign as 1 | -1;
}
