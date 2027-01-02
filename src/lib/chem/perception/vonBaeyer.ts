/**
 * A bridged ring system numbered as von Baeyer's names number it (the 2013 recommendations, P-23.2): built as a search, not looked up
 * (foundation part 16, A4.3). Every main ring with the most atoms (P-23.2.1); every main bridge as large as it can be (P-23.2.4); every
 * start and direction the rules permit; the secondary bridges after them. Each numbering writes its descriptor, and the best are kept by
 * the criteria in their order: the main ring divided as evenly as it can be (P-23.2.6.2.1), the independent secondary bridges as long as
 * they can be, the first cited first (P-23.2.6.2.2), as few dependent bridges as can be (P-23.2.6.2.3), the secondary bridgeheads' locants
 * as low as they can be as a set (P-23.2.6.2.4) and then in the order cited (P-23.2.6.2.5), the independent before the dependent
 * (P-23.2.6.1.3). The numbering itself (P-23.2.3, P-23.2.6.3, P-23.2.6.4): from a main bridgehead round the longer segment to the other,
 * back by the shorter, then the main bridge from the atom next to bridgehead 1; the secondary bridges after, the independent before the
 * dependent, each from the atom next to its higher-numbered bridgehead, the one on the highest-numbered bridgehead first, then the one
 * whose other bridgehead is higher, then the longer. Every choice of bridges that is as good is numbered, for other atoms and double bonds
 * may tell them apart.
 */

export type VonBaeyerNumbering = {
  /** The system's atoms in the order 1 to N. */
  order: number[];
  /** Its descriptor, as a name writes it: "bicyclo[3.2.1]", "tricyclo[2.2.1.0(2,6)]" (the superscripts in parentheses). */
  descriptor: string;
  /** The text does not settle it: it says nothing of how long a dependent bridge is to be, and here the descriptor hangs on that. */
  open?: true;
};

type Bridge = { atoms: number[]; ends: [number, number] };

/** Every simple cycle of the graph with the most atoms; null where the search ran past `budget` steps. */
function longestCycles(atoms: readonly number[], nb: (a: number) => readonly number[], budget: { left: number }): number[][] | null {
  let best = 0;
  const out: number[][] = [];
  const seen = new Set<string>();
  const sorted = [...atoms].sort((p, q) => p - q);
  for (const s of sorted) {
    const path = [s];
    const on = new Set([s]);
    const walk = (): boolean => {
      if (--budget.left < 0) return false;
      const u = path[path.length - 1];
      for (const v of nb(u)) {
        if (v === s && path.length >= 3) {
          if (path.length > best) {
            best = path.length;
            out.length = 0;
            seen.clear();
          }
          if (path.length === best) {
            const key = [...path].sort((p, q) => p - q).join(",") + "|" + canonicalCycle(path);
            if (!seen.has(key)) {
              seen.add(key);
              out.push([...path]);
            }
          }
          continue;
        }
        // (each cycle found from its least atom only)
        if (on.has(v) || v < s) continue;
        path.push(v);
        on.add(v);
        if (!walk()) return false;
        path.pop();
        on.delete(v);
      }
      return true;
    };
    if (!walk()) return null;
  }
  return out;
}

/** A cycle's text, the same from any start either way round. */
function canonicalCycle(path: readonly number[]): string {
  const n = path.length;
  const k = path.indexOf(Math.min(...path));
  const fwd = Array.from({ length: n }, (_, i) => path[(k + i) % n]);
  const back = Array.from({ length: n }, (_, i) => path[(k - i + n) % n]);
  return [fwd.join(","), back.join(",")].sort()[0];
}

const bondKey = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);

/** Every path between two atoms of `ends` through atoms of `free`, each once; a bond between two of `ends` not yet used is a path of none. Null past the budget. */
function pathsBetween(ends: ReadonlySet<number>, free: ReadonlySet<number>, nb: (a: number) => readonly number[], used: ReadonlySet<string>, budget: { left: number }): Bridge[] | null {
  const out: Bridge[] = [];
  for (const u of ends) {
    for (const v of nb(u)) {
      if (ends.has(v)) {
        if (u < v && !used.has(bondKey(u, v))) out.push({ atoms: [], ends: [u, v] });
        continue;
      }
      if (!free.has(v)) continue;
      const path = [v];
      const walk = (): boolean => {
        if (--budget.left < 0) return false;
        for (const w of nb(path[path.length - 1])) {
          // (from its lower end only)
          if (ends.has(w)) {
            if (w > u) out.push({ atoms: [...path], ends: [u, w] });
          } else if (free.has(w) && !path.includes(w)) {
            path.push(w);
            if (!walk()) return false;
            path.pop();
          }
        }
        return true;
      };
      if (!walk()) return null;
    }
  }
  return out;
}

/** A main ring, its main bridge, and the secondary bridges chosen so far. */
type Choice = { main: number[]; bridge: Bridge; bicycle: ReadonlySet<number>; independent: Bridge[]; dependent: Bridge[]; free: ReadonlySet<number>; used: ReadonlySet<string> };

const bondsAlong = (path: readonly number[]) => path.slice(1).map((a, k) => bondKey(path[k], a));
const textOf = (b: Bridge) => `${b.ends[0]}:${b.atoms.join(",")}:${b.ends[1]}`;
const longest = (bridges: readonly Bridge[]) => bridges.reduce((n, b) => Math.max(n, b.atoms.length), -1);

/** `c` with these bridges more; `dependent` says of which kind. */
function withBridges(c: Choice, more: readonly Bridge[], dependent: boolean): Choice {
  const gone = new Set(more.flatMap((b) => b.atoms));
  const kind = dependent ? "dependent" : "independent";
  return { ...c, [kind]: [...c[kind], ...more], free: new Set([...c.free].filter((a) => !gone.has(a))), used: new Set([...c.used, ...more.flatMap((b) => bondsAlong([b.ends[0], ...b.atoms, b.ends[1]]))]) };
}

/** Each choice of bridges once, whatever the order they were taken in. */
function eachOnce(choices: Choice[]): Choice[] {
  const seen = new Set<string>();
  return choices.filter((c) => {
    const k = `${c.main.join()}|${textOf(c.bridge)}|${[...c.independent, ...c.dependent].map(textOf).sort().join(" ")}`;
    return !seen.has(k) && !!seen.add(k);
  });
}

/** The main rings and main bridges the criteria keep (P-23.2.1, P-23.2.4, P-23.2.6.2.1), with every choice of secondary bridges as good (P-23.2.6.2.2, P-23.2.6.2.3). */
function choicesOf(atoms: readonly number[], nb: (a: number) => readonly number[], budget: { left: number }): Choice[] | null {
  const cycles = longestCycles(atoms, nb, budget);
  if (!cycles) return null;
  let choices: Choice[] = [];
  let best = [-1, -1];
  for (const main of cycles) {
    const ring = new Set(main);
    const free = new Set(atoms.filter((a) => !ring.has(a)));
    const used = new Set(bondsAlong([...main, main[0]]));
    const bridges = pathsBetween(ring, free, nb, used, budget);
    if (!bridges) return null;
    for (const bridge of bridges) {
      const apart = Math.abs(main.indexOf(bridge.ends[0]) - main.indexOf(bridge.ends[1]));
      const size = [bridge.atoms.length, Math.min(apart, main.length - apart) - 1];
      const d = size[0] - best[0] || size[1] - best[1];
      if (d < 0) continue;
      if (d > 0) {
        best = size;
        choices = [];
      }
      choices.push(withBridges({ main, bridge, bicycle: new Set([...main, ...bridge.atoms]), independent: [], dependent: [], free, used }, [bridge], false));
    }
  }
  choices = choices.map((c) => ({ ...c, independent: [] }));
  // (the independent ones: the longest there is each time, in any of the choices; where one has none left and another has, that one needs fewer dependent ones)
  for (;;) {
    const ways: { c: Choice; bridges: Bridge[] }[] = [];
    for (const c of choices) {
      const bridges = pathsBetween(c.bicycle, c.free, nb, c.used, budget);
      if (!bridges) return null;
      ways.push({ c, bridges });
    }
    const most = Math.max(-1, ...ways.map((w) => longest(w.bridges)));
    if (most < 0) break;
    const able = ways.filter((w) => longest(w.bridges) === most);
    // (bonds are all taken, in whatever order)
    const count = Math.max(...able.map((w) => w.bridges.length));
    choices = most ? eachOnce(able.flatMap(({ c, bridges }) => bridges.filter((b) => b.atoms.length === most).map((b) => withBridges(c, [b], false)))) : able.filter((w) => w.bridges.length === count).map(({ c, bridges }) => withBridges(c, bridges, false));
    if ((budget.left -= choices.length) < 0) return null;
  }
  // (the dependent ones: every way the atoms left part into bridges, for no criterion says how long they are to be)
  const done: Choice[] = [];
  while (choices.length) {
    const next: Choice[] = [];
    for (const c of choices) {
      const held = new Set(atoms.filter((a) => !c.free.has(a)));
      const bridges = pathsBetween(held, c.free, nb, c.used, budget);
      if (!bridges) return null;
      const bonds = bridges.filter((b) => !b.atoms.length);
      if (bonds.length) next.push(withBridges(c, bonds, true));
      else if (bridges.length) next.push(...bridges.map((b) => withBridges(c, [b], true)));
      else if (!c.free.size) done.push(c);
    }
    choices = eachOnce(next);
    if ((budget.left -= choices.length) < 0) return null;
  }
  return eachOnce(done);
}

type Placed = { size: number; heads: [number, number]; dependent: boolean };

/** Every numbering of the secondary bridges after the main ring and bridge stand in `order`: more than one where two bridges of a size join the same two atoms. */
function numbered(order: readonly number[], c: Choice): { order: number[]; placed: Placed[] }[] {
  const out: { order: number[]; placed: Placed[] }[] = [];
  const go = (at: readonly number[], left: readonly Bridge[], placed: readonly Placed[]) => {
    if (!left.length) {
      out.push({ order: [...at], placed: [...placed] });
      return;
    }
    const place = new Map(at.map((a, k) => [a, k + 1]));
    const own = left.filter((b) => c.independent.includes(b));
    const ready = (own.length ? own : left).flatMap((b) => {
      const ends = b.ends.map((e) => place.get(e));
      return ends[0] && ends[1] ? [{ b, low: Math.min(ends[0], ends[1]), high: Math.max(ends[0], ends[1]), atoms: ends[0] > ends[1] ? b.atoms : [...b.atoms].reverse() }] : [];
    });
    ready.sort((p, q) => q.high - p.high || q.low - p.low || q.b.atoms.length - p.b.atoms.length);
    const first = ready[0];
    for (const r of ready.filter((x) => x.high === first.high && x.low === first.low && x.atoms.length === first.atoms.length))
      go([...at, ...r.atoms], left.filter((b) => b !== r.b), [...placed, { size: r.atoms.length, heads: [r.low, r.high], dependent: !own.length }]);
  };
  go(order, [...c.independent, ...c.dependent], []);
  return out;
}

const compare = (p: readonly number[], q: readonly number[]) => {
  const k = p.findIndex((x, i) => x !== q[i]);
  return k < 0 ? 0 : p[k] - q[k];
};

/**
 * The von Baeyer numberings of a bridged system's atoms (`atoms`, bonded as `nb` says): those the criteria keep, each with its descriptor.
 * `null` where the search ran past its budget: the system is then Meno's own.
 */
export function vonBaeyer(atoms: readonly number[], nb: (a: number) => readonly number[], budget = 200_000): VonBaeyerNumbering[] | null {
  const set = new Set(atoms);
  const near = new Map(atoms.map((a) => [a, nb(a).filter((b) => set.has(b))]));
  const key = `${budget}|${[...near].map(([a, to]) => `${a}:${to.join(",")}`).join(";")}`;
  let made = numberedLast.get(key);
  if (made === undefined) {
    made = numberingsOf(atoms, (a) => near.get(a)!, budget);
    numberedLast.set(key, made);
    for (const old of numberedLast.keys()) if (numberedLast.size > MOST_KEPT) numberedLast.delete(old);
  }
  return made && made.map((f) => ({ ...f, order: [...f.order] }));
}

/** The numberings of the systems asked last, by their atoms and bonds: one name asks for the same large ring for each group on it. */
const numberedLast = new Map<string, VonBaeyerNumbering[] | null>();
const MOST_KEPT = 4;

function numberingsOf(atoms: readonly number[], nbIn: (a: number) => readonly number[], budget: number): VonBaeyerNumbering[] | null {
  const steps = { left: budget };
  const choices = choicesOf(atoms, nbIn, steps);
  if (!choices) return null;
  const rings = atoms.reduce((n, a) => n + nbIn(a).length, 0) / 2 - atoms.length + 1;
  const prefix = ["", "", "bi", "tri", "tetra", "penta", "hexa", "hepta", "octa", "nona", "deca"][rings] ?? `${rings}-`;
  const found: { order: number[]; descriptor: string; heads: number[]; long: number[] }[] = [];
  for (const c of choices) {
    const n = c.main.length;
    for (const [from, to] of [c.bridge.ends, [...c.bridge.ends].reverse()])
      for (const step of [1, n - 1]) {
        // (round from one bridgehead past the other, the longer segment first)
        const start = c.main.indexOf(from);
        const round = c.main.map((_, k) => c.main[(start + k * step) % n]);
        const long = round.indexOf(to) - 1;
        if (long < n - 2 - long) continue;
        for (const { order, placed } of numbered([...round, ...(from === c.bridge.ends[0] ? c.bridge.atoms : [...c.bridge.atoms].reverse())], c)) {
          if (--steps.left < 0) return null;
          const cited = [...placed].sort((p, q) => Number(p.dependent) - Number(q.dependent) || q.size - p.size || p.heads[0] - q.heads[0] || p.heads[1] - q.heads[1]);
          const heads = cited.flatMap((s) => s.heads);
          found.push({
            order,
            descriptor: `${prefix}cyclo[${long}.${n - 2 - long}.${c.bridge.atoms.length}${cited.map((s) => `.${s.size}(${s.heads[0]},${s.heads[1]})`).join("")}]`,
            heads: [...[...heads].sort((p, q) => p - q), ...heads],
            long: cited.filter((s) => s.dependent).map((s) => -s.size),
          });
        }
      }
  }
  if (!found.length) return [];
  const bestBy = (score: (f: (typeof found)[number]) => number[]) => {
    const least = found.reduce((b, f) => (compare(score(f), score(b)) < 0 ? f : b));
    return found.filter((f) => compare(score(f), score(least)) === 0);
  };
  const best = bestBy((f) => f.heads);
  const said = (fs: typeof found) => [...new Set(fs.map((f) => f.descriptor))].sort().join(" ");
  const open = new Set(best.map((f) => f.descriptor)).size > 1 || said(best) !== said(bestBy((f) => [...f.long, ...f.heads]));
  return best.map(({ order, descriptor }) => ({ order, descriptor, ...(open ? { open } : {}) }));
}
