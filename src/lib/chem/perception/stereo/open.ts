/**
 * Which places of a structure are open: where a configuration can stand, none is read, and one would say something (docs/CIP.md, *Open
 * places*). The one answer to "is a configuration missing here?", for every reader that asks it.
 *
 * A place is one of the core's candidates (./candidates) and nothing else: a centre, a double bond, an allene's axis, an odd cumulene. A
 * biaryl's axis, which is a candidate only where a drawing states one, is never open. A candidate with a configuration read is never
 * open; one with none read is open unless it is shown idle - its configuration, whichever it were, would say nothing:
 * 1. Two of its groups are alike (./alike `alikeIn`, the one test; for a double bond or a run, at either end), the configurations read
 *    kept, and every other open place held: each stays where it is and keeps its sense, whatever sense it has. A centre is held by a
 *    mark of its own and a sense, which a search keeps by parity; a double bond or a run by a mark on each end and on a group at each end.
 *    So the middle carbon of a pentane-2,3,4-triol is open while either of its neighbours is: each held, its arms are not one group.
 * 2. Until nothing changes: every unread candidate open at first, those found idle taken out, the rest asked again - an idle place holds
 *    nothing. So 1,1,4-trimethylcyclohexane's C4 is idle once its CMe2 is found to be.
 * 3. The centres a ring system ties to each other (./ties: a cage's bridgeheads, a small fused bicycle's junctions, the donors of a
 *    small ring on a metal) are one place: any
 *    of them read, all are stated by it; none read, it is asked once, its own centres not held (norbornane's, adamantane's and cubane's
 *    are idle, camphor's open). It is idle too where its two ways - every one of its centres turned over with the others - are one
 *    compound, though none of its centres has two groups alike (`turnedAlike`): tropane's bridgeheads, and those of
 *    9-azabicyclo[3.3.1]nonan-3-one, whose two carbons are mirror images of each other and can only stand out,out. So are the donors
 *    of a small ring on one side of its metal: a 1,4,7-triazacyclononane's three N, DOTA's four, are no places, turned over together
 *    the same complex seen the ring's other way round; three N of three unlike groups are one place. Such a ring with a few centres
 *    open on its arms (`RING_ARMS_TRIED` at most) is idle where its two ways are one compound whichever way those are set.
 * 4. A centre with three or four arms of one constitution, each hanging from it alone and each holding at most one open place, that
 *    place a centre, is idle where, whichever way those places are set, two of the arms come out alike: three arms of two ways each
 *    (tris(sec-butyl)methane's middle carbon). Arms whose open places stand at different atoms can all come out different, and leave
 *    it open; so the ways are tried - sixteen at most - each asked of `alikeIn`, not reasoned from the count.
 * 5. An atom whose hand follows from how a metal's donors stand (./ties `heldOnMetals`), or a set such atoms are tied in, is asked
 *    without what is read of that: a drawing of [Co(tacn)2]3+ says which N are across from each other, and the N are no more places
 *    by it than in the same complex told by its bonds alone.
 * End chalcogens of one element on a P, As, Sb, S, Se or Te are alike by `alikeIn` itself (a phosphate diester's P is no place).
 *
 * No stereoisomer is made and no identity is written, but for the two ways of a tied set. The places the structure's own symmetry takes onto each other are asked once for
 * all of them in each round (a ring of a hundred CHOH is one question, not a hundred), and a place none of whose groups share a class of
 * the bare constitution is never asked at all. Nothing is searched until a place is asked.
 */
import { endsCentre } from "../chalcogenEnds";
import { factsOf, type Facts } from "../facts";
import { canonicalWritten, symmetryClasses, symmetryOrbits, type SymmetryInput } from "../symmetry";
import { alikeIn, type AlikeTest } from "./alike";
import { candidates } from "./candidates";
import { runsThrough } from "./runs";
import { heldOnMetals, tiesOf, volumeOfThree, withoutStanding, type Tie } from "./ties";
import type { Tetrahedral } from "./types";

/** An open place: a centre by its atom; a double bond, an allene's axis or an odd cumulene by its two ends. */
export type Place = { kind: "centre"; at: number } | { kind: "bond" | "axis" | "cumulated"; ends: readonly [number, number] };

/** What a centre's bonds are, for where a wedge or a hydrogen is drawn (`Places.marks`). */
export type Marks = {
  /** Each bond: the atom at its far end, whether it is in a ring, and whether that atom is itself a centre that is a place (open or stated). */
  bonds: readonly { to: number; ring: boolean; between: boolean }[];
  /** "none": the atom has no hydrogen. "must": it has one, and every bond is in a ring or goes to another place. "may": it has one, and a bond does not. */
  hydrogen: "none" | "may" | "must";
};

/** The places of a structure (`openIn`). */
export type Places = {
  /** Every open place. */
  readonly open: readonly Place[];
  /** "open": a configuration can stand here, none is read, and one would say something. "stated": one is read and says something, or it is tied to one read that does. null: no place. */
  centre(at: number): "open" | "stated" | null;
  /** The same, of the double bond, the allene's axis or the odd cumulene whose ends are `a` and `b`. */
  bond(a: number, b: number): "open" | "stated" | null;
  /** For a centre, open or stated: its bonds and its hydrogen (`Marks`). */
  marks(at: number): Marks;
  /** false where a search ran out of steps: the places it did not settle are said open. */
  readonly complete: boolean;
  /** How many places were asked: one for each class of places the structure's symmetry joins, each round - what the answer costs. */
  readonly asks: number;
};

/** A place, as the rounds keep it: a centre, a set of tied centres, or a double bond, an axis or an odd cumulene by its ends. */
type Unit = {
  kind: "centre" | "tied" | "bond" | "axis" | "cumulated";
  /** A centre's atom, a tied set's centres, or the two ends. */
  atoms: readonly number[];
  read: boolean;
  /** Whether it can be idle at all: two of its groups share a class of the bare constitution, or they may be a centre's shared ends. */
  doubtful: boolean;
  key: string;
  /** What ties a tied set's centres. */
  ties?: readonly Tie[];
  /** The metals whose donors' places it is asked without (rule 5): those that hold it. */
  held?: ReadonlySet<number>;
};

/** The most places asked of a structure of `n` atoms, all rounds together; past it, those not settled are said open. */
const asksMost = (n: number) => 200 + 2 * n;

/** The most open centres beside a ring tied on its metal that are tried every way (rule 3): sixteen ways. */
const RING_ARMS_TRIED = 4;

/** The structure with no configuration at all: its constitution. */
const unconfigured = (g: SymmetryInput): SymmetryInput => ({
  atoms: g.atoms.map(({ tetra: _tetra, ...a }) => a),
  bonds: g.bonds.map(({ stereo: _stereo, ...b }) => b),
});

const pairKey = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);

/**
 * The places of `g` (see the file's header): its candidates, and which configurations are read, are `g`'s. Groups are asked alike of
 * `form`, the same structure atom for atom - the form its groups are compared in (identity's: aromatic rings as one form, end
 * chalcogens shared), its atoms numbered as `g`'s, any it adds last - `g` itself where none is given.
 */
export function openIn(g: SymmetryInput, form: SymmetryInput = g): Places {
  // (an atom alike told by its first order: a chain of many small alike pairs - a peptide's Val, Leu, Phe - is else searched every way
  //  round, and out of steps from some thirty residues on. No order or text is read from here, only which atoms are alike)
  const asked: SymmetryInput = { ...form, alikeByFirst: true };
  const n = g.atoms.length;
  const near: number[][] = asked.atoms.map(() => []);
  const orders = new Map<string, number>();
  for (const b of asked.bonds) {
    if (b.a === b.b) continue;
    near[b.a].push(b.b);
    near[b.b].push(b.a);
    orders.set(pairKey(b.a, b.b), b.order);
  }
  const edges = (at: number) => near[at].map((to) => ({ to, order: orders.get(pairKey(at, to)) ?? 1 }));
  // (the atom a run's end runs on through toward its other end: no group of it)
  const through = (e: number, f: number) => runsThrough(edges(e), f);
  // (an end's groups: its neighbours but its partner and the run between)
  const groupsAt = (e: number, f: number) => {
    const t = through(e, f);
    return near[e].filter((x) => x !== f && x !== t);
  };

  let units: Unit[] | null = null;
  const byKey = new Map<string, Unit>();
  const inSet = new Map<number, Unit>();
  let classes: number[] | null = null;
  const constitution = () => (classes ??= symmetryClasses(unconfigured(asked)));
  const shareClass = (xs: readonly number[]) => {
    const c = constitution();
    return xs.some((x, i) => xs.slice(i + 1).some((y) => c[x] === c[y]));
  };

  const unitsOf = (): Unit[] => {
    if (units) return units;
    const out: Unit[] = [];
    const add = (u: Unit) => {
      out.push(u);
      byKey.set(u.key, u);
    };
    const cs = candidates(g);
    const centres = new Set(cs.flatMap((c) => (c.kind === "centre" ? [c.at] : [])));
    // (the tied sets: ties whose two ends are both centres, those sharing a centre joined)
    const allTies = tiesOf(g);
    const ties = allTies.filter((t) => centres.has(t.a) && centres.has(t.b));
    const setOf = new Map<number, Set<number>>();
    for (const t of ties) {
      const p = setOf.get(t.a) ?? new Set([t.a]);
      const q = setOf.get(t.b) ?? new Set([t.b]);
      const all = p === q ? p : new Set([...p, ...q]);
      for (const x of all) setOf.set(x, all);
    }
    const sets = [...new Set(setOf.values())];
    // (only where a drawing says how a metal's donors stand: rule 5)
    const onMetal = asked.arrangements?.length || asked.shaped?.length ? heldOnMetals(g, allTies) : new Map<number, number>();
    const heldBy = (atoms: readonly number[]) => {
      const by = new Set(atoms.flatMap((x) => (onMetal.has(x) ? [onMetal.get(x)!] : [])));
      return by.size ? { held: by } : {};
    };
    for (const all of sets) {
      const atoms = [...all].sort((p, q) => p - q);
      const u: Unit = { kind: "tied", atoms, read: atoms.some((x) => !!g.atoms[x].tetra), doubtful: true, key: `t:${atoms.join(",")}`, ties: ties.filter((t) => all.has(t.a)), ...heldBy(atoms) };
      add(u);
      for (const x of atoms) inSet.set(x, u);
    }
    const given = new Set([...(g.axes ?? []), ...(g.cumulated ?? [])].map((x) => pairKey(x.atoms[0], x.atoms[1])));
    for (const c of cs) {
      if (c.kind === "centre") {
        if (inSet.has(c.at)) continue;
        const doubtful = endsCentre(asked.atoms[c.at].el) || (asked.atoms[c.at].hs ?? 0) >= 2 || shareClass(near[c.at]);
        add({ kind: "centre", atoms: [c.at], read: !!g.atoms[c.at].tetra, doubtful, key: `c:${c.at}`, ...heldBy([c.at]) });
      } else if (c.kind === "bond") {
        const b = g.bonds[c.at];
        const doubtful = [b.a, b.b].some((e) => endsCentre(asked.atoms[e].el)) || shareClass(groupsAt(b.a, b.b)) || shareClass(groupsAt(b.b, b.a));
        add({ kind: "bond", atoms: [b.a, b.b], read: !!b.stereo, doubtful, key: `b:${pairKey(b.a, b.b)}` });
      } else if (c.kind === "axis" || c.kind === "cumulated") {
        const [e, f] = c.ends;
        const doubtful = shareClass(groupsAt(e, f)) || shareClass(groupsAt(f, e));
        add({ kind: c.kind, atoms: [e, f], read: given.has(pairKey(e, f)), doubtful, key: `b:${pairKey(e, f)}` });
      }
      // (a biaryl's axis: a candidate only where the drawing states one, and never open)
    }
    return (units = out);
  };

  // (the tests made, so that `complete` can ask each whether its searches ran out)
  const tests: AlikeTest[] = [];
  const test = (s: SymmetryInput) => {
    const t = alikeIn(s);
    tests.push(t);
    return t;
  };
  let asks = 0;
  let cut = false;

  // (the structure with every open place held but `without`'s - and, `bare`, the configurations of `bare`'s centres taken off)
  const heldWith = (open: readonly Unit[], without?: Unit, bare?: Unit): SymmetryInput => {
    const marked = new Set<number>();
    const senses = new Map<number, Tetrahedral>();
    for (const u of open) {
      if (u === without) continue;
      if (u.kind === "centre" || u.kind === "tied") {
        for (const at of u.atoms) {
          marked.add(at);
          senses.set(at, { neighbours: [...near[at], ...((asked.atoms[at].hs ?? 0) ? [-1] : [])], volume: 1 });
        }
      } else {
        const [e, f] = u.atoms;
        marked.add(e).add(f);
        // (a group at each end held too: a cis or trans given for the search alone is one it may take off again)
        for (const [p, q] of [[e, f], [f, e]]) {
          const first = groupsAt(p, q)[0];
          if (first != null) marked.add(first);
        }
      }
    }
    const stripped = new Set(bare?.atoms ?? []);
    if (!marked.size && !stripped.size) return asked;
    return {
      ...asked,
      atoms: asked.atoms.map((a, i) => {
        if (!marked.has(i) && !stripped.has(i)) return a;
        const { tetra, ...rest } = a;
        const sense = senses.get(i) ?? (stripped.has(i) ? undefined : tetra);
        return { ...rest, ...(marked.has(i) ? { el: `${a.el}^\u0001h${i}` } : {}), ...(sense ? { tetra: sense } : {}) };
      }),
    };
  };

  // (rule 5: `s` as `u` is asked of it, without how the donors of the metals that hold it stand)
  const seenBy = (u: Unit, s: SymmetryInput): SymmetryInput => (u.held ? withoutStanding(s, u.held) : s);

  // (rule 3: whether the two ways of the tied set `u` are one compound, the rest as it is held)
  let told = true;
  const turnedAlike = (u: Unit, open: readonly Unit[]): boolean => {
    const about = (at: number, three: readonly number[]) => [...three, ...near[at].filter((x) => !three.includes(x)), ...((asked.atoms[at].hs ?? 0) ? [-1] : [])];
    const way = new Map<number, Tetrahedral>();
    const first = u.ties![0];
    way.set(first.a, { neighbours: about(first.a, first.ta), volume: 1 });
    for (let grown = true; grown; ) {
      grown = false;
      for (const { a, b, ta, tb } of u.ties!)
        for (const [p, q, tp, tq] of [[a, b, ta, tb], [b, a, tb, ta]] as const) {
          const from = way.get(p);
          if (!from || way.has(q)) continue;
          way.set(q, { neighbours: about(q, tq), volume: -volumeOfThree(from.neighbours, from.volume, tp) as 1 | -1 });
          grown = true;
        }
    }
    const alike = (held: SymmetryInput): boolean => {
      const [one, other] = ([1, -1] as const).map((turn) => canonicalWritten({ ...held, atoms: held.atoms.map((a, i) => (way.has(i) ? { ...a, tetra: { ...way.get(i)!, volume: (turn * way.get(i)!.volume) as 1 | -1 } } : a)) }));
      if (one.text === other.text) return true;
      told &&= one.complete && other.complete;
      return false;
    };
    if (alike(seenBy(u, heldWith(open, u)))) return true;
    // (a ring on its metal with a centre open on each of its arms, or on some of them: idle where it is so whichever way they are set)
    const free = open.filter((x) => x !== u);
    if (!free.length || free.length > RING_ARMS_TRIED || !u.ties!.some((t) => t.metal != null) || free.some((x) => x.kind !== "centre")) return false;
    return waysOf(free.map((x) => x.atoms[0])).every((s) => alike(seenBy(u, s)));
  };
  // (the structure with the centres `free` set each way they can be together, the configurations read kept)
  const waysOf = (free: readonly number[]): SymmetryInput[] =>
    Array.from({ length: 1 << free.length }, (_, way) => {
      const sense = new Map(free.map((x, k) => [x, (way & (1 << k) ? 1 : -1) as 1 | -1]));
      return { ...asked, atoms: asked.atoms.map((a, i) => (sense.has(i) ? { ...a, tetra: { neighbours: [...near[i], ...((a.hs ?? 0) ? [-1] : [])], volume: sense.get(i)! } } : a)) };
    });

  // (rule 4: three or four arms of `at` of one constitution, each hanging from it alone and holding at most one open place, a centre:
  //  each arm can come out but two ways, so whichever ways they come out - each tried, the configurations read kept - two are alike.
  //  An arm whose open place is a double bond, a run or a tied set is not taken: the rule is asked of centres alone)
  const threeArms = (at: number, open: readonly Unit[]): boolean => {
    if (near[at].length < 3 || !shareClass(near[at])) return false;
    const c = constitution();
    const openAt = new Map<number, Unit>();
    for (const u of open) for (const x of u.atoms) openAt.set(x, u);
    const byClass = new Map<number, number[]>();
    for (const x of near[at]) byClass.set(c[x], [...(byClass.get(c[x]) ?? []), x]);
    for (const roots of byClass.values()) {
      if (roots.length < 3) continue;
      // (each arm alone - no other bond of `at` reached from it - with the one open centre in it, if any)
      const arms: { root: number; free: Unit | null }[] = [];
      for (const r of roots) {
        const seen = new Set([r]);
        const todo = [r];
        while (todo.length)
          for (const y of near[todo.pop()!])
            if (y !== at && !seen.has(y)) {
              seen.add(y);
              todo.push(y);
            }
        if (near[at].some((y) => y !== r && seen.has(y))) continue;
        const held = new Set<Unit>();
        for (const x of seen) if (openAt.has(x)) held.add(openAt.get(x)!);
        const [free] = held;
        if (held.size > 1 || (free && free.kind !== "centre")) continue;
        arms.push({ root: r, free: free ?? null });
      }
      if (arms.length < 3) continue;
      const rooted = new Set(arms.map((a) => a.root));
      const free = arms.flatMap((a) => (a.free ? [a.free.atoms[0]] : []));
      const always = waysOf(free).every((given) =>
        test(given)
          .pairs(at)
          .some(([x, y]) => rooted.has(x) && rooted.has(y)),
      );
      if (always) return true;
    }
    return false;
  };

  // (the classes of places the structure as read takes onto each other: by its automorphisms that keep the places, read and open)
  const orbitsOf = (all: readonly Unit[]): Map<Unit, Unit> => {
    const rootOf = new Map<Unit, Unit>(all.map((u) => [u, u]));
    const find = (u: Unit): Unit => (rootOf.get(u) === u ? u : find(rootOf.get(u)!));
    const single = all.filter((u) => u.kind !== "tied" && u.doubtful && !u.read);
    if (single.length < 2) return rootOf;
    const image = (u: Unit, p: readonly number[]): Unit | undefined => {
      if (u.kind === "tied") return byKey.get(`t:${u.atoms.map((x) => p[x]).sort((x, y) => x - y).join(",")}`);
      if (u.kind === "centre") return byKey.get(`c:${p[u.atoms[0]]}`);
      return byKey.get(`b:${pairKey(p[u.atoms[0]], p[u.atoms[1]])}`);
    };
    for (const p of symmetryOrbits(asked).automorphisms) {
      // (one that takes a place onto no place, or a place read onto one not, is not used: the classes it would join need not ask alike)
      if (!all.every((u) => image(u, p)?.read === u.read && image(u, p)?.kind === u.kind)) continue;
      for (const u of single) rootOf.set(find(u), find(image(u, p)!));
    }
    for (const u of all) rootOf.set(u, find(u));
    return rootOf;
  };

  // (the places left once each centre two of whose groups are alike by themselves - an isopropyl's CH, a dendrimer's branch, a
  //  cyclohexyl's CH, the outermost first - is taken out: idle, and before the symmetry of the whole is asked for)
  const glanced = (all: readonly Unit[]): Unit[] => {
    for (let now = [...all]; ; ) {
      const t = test(heldWith(now.filter((u) => !u.read)));
      const left = now.filter((u) => u.read || !u.doubtful || u.kind !== "centre" || !t.atAGlance(u.atoms[0]));
      if (left.length === now.length) return now;
      now = left;
    }
  };

  let open: Unit[] | null = null;
  let openSet: Set<Unit> | null = null;
  const settle = (): Unit[] => {
    if (open) return open;
    const all = glanced(unitsOf());
    const orbit = orbitsOf(all);
    let now = all.filter((u) => !u.read);
    const most = asksMost(n);
    for (;;) {
      const asking = now.filter((u) => u.doubtful);
      const reps = new Map<Unit, Unit>();
      for (const u of asking) if (u.kind === "tied" || !reps.has(orbit.get(u)!)) reps.set(u.kind === "tied" ? u : orbit.get(u)!, u);
      let centres: AlikeTest | null = null;
      const idle = new Set<Unit>();
      for (const u of reps.values()) {
        if (asks >= most) {
          cut = true;
          break;
        }
        asks++;
        let gone: boolean;
        if (u.kind === "centre") {
          centres ??= test(heldWith(now));
          gone = centres(u.atoms[0]) || (!!u.held && test(seenBy(u, heldWith(now)))(u.atoms[0])) || threeArms(u.atoms[0], now);
        } else if (u.kind === "tied") {
          const t = test(seenBy(u, heldWith(now, u)));
          gone = u.atoms.some((x) => t(x)) || turnedAlike(u, now);
        } else {
          const [e, f] = u.atoms;
          const t = test(heldWith(now, u));
          gone = t(e, f) || t(f, e);
        }
        if (gone) idle.add(u.kind === "tied" ? u : orbit.get(u)!);
      }
      if (!idle.size || cut) break;
      now = now.filter((u) => !idle.has(u.kind === "tied" ? u : orbit.get(u)!));
    }
    openSet = new Set(now);
    return (open = now);
  };

  // (a place read: stated where it says something with every open place held)
  const stated = new Map<Unit, boolean>();
  let readHeld: AlikeTest | null = null;
  const says = (u: Unit): boolean => {
    const had = stated.get(u);
    if (had != null) return had;
    let out = true;
    if (u.doubtful) {
      const now = settle();
      if (u.kind === "tied") {
        const t = test(seenBy(u, heldWith(now, undefined, u)));
        out = !u.atoms.some((x) => t(x));
      } else {
        readHeld ??= test(heldWith(now));
        out = u.kind === "centre" ? !readHeld(u.atoms[0]) && !(u.held && test(seenBy(u, heldWith(now)))(u.atoms[0])) && !threeArms(u.atoms[0], now) : !readHeld(u.atoms[0], u.atoms[1]) && !readHeld(u.atoms[1], u.atoms[0]);
      }
    }
    stated.set(u, out);
    return out;
  };

  const statusOf = (u: Unit | undefined): "open" | "stated" | null => {
    if (!u) return null;
    if (u.read) return says(u) ? "stated" : null;
    if (!u.doubtful) return "open";
    settle();
    return openSet!.has(u) ? "open" : null;
  };
  const centre = (at: number): "open" | "stated" | null => {
    if (!Number.isInteger(at) || at < 0 || at >= n) return null;
    unitsOf();
    return statusOf(inSet.get(at) ?? byKey.get(`c:${at}`));
  };
  const bond = (a: number, b: number): "open" | "stated" | null => {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a === b) return null;
    unitsOf();
    return statusOf(byKey.get(`b:${pairKey(a, b)}`));
  };

  let facts: Facts | null = null;
  const marks = (at: number): Marks => {
    if (!Number.isInteger(at) || at < 0 || at >= n) return { bonds: [], hydrogen: "none" };
    const f = (facts ??= factsOf(g));
    const bonds = f.around[at].map((to) => ({ to, ring: f.inRing[f.bondBetween(at, to)] ?? false, between: centre(to) !== null }));
    const hydrogen = !(g.atoms[at].hs ?? 0) ? "none" : bonds.every((b) => b.ring || b.between) ? "must" : "may";
    return { bonds, hydrogen };
  };

  return {
    get open(): readonly Place[] {
      const now = settle();
      const centres = now.flatMap((u) => (u.kind === "centre" || u.kind === "tied" ? u.atoms : [])).sort((p, q) => p - q);
      return [
        ...centres.map((at) => ({ kind: "centre" as const, at })),
        ...now.flatMap((u) => (u.kind === "centre" || u.kind === "tied" ? [] : [{ kind: u.kind, ends: [u.atoms[0], u.atoms[1]] as const }])),
      ];
    },
    centre,
    bond,
    marks,
    get complete() {
      settle();
      return !cut && told && tests.every((t) => t.complete());
    },
    get asks() {
      settle();
      return asks;
    },
  };
}
