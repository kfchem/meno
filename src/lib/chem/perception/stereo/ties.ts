/**
 * The centres a ring system ties to each other (foundation part 13, 225): a cage's bridgeheads, which stand only out,out, a small fused
 * bicycle's junctions, which join only cis, and the donors of a small ring that sits on one side of its metal (`ringsOnMetals`) - each
 * pair's volumes about its three neighbours toward the other opposite (`Tie`). Counted by the stereoisomers (lib/chem/isomers) and asked
 * by the CIP, which says a pair drawn the impossible way round (lib/chem/cip).
 */
import { metal } from "../elements";
import { parity } from "./geometry";

/**
 * Two centres whose senses their ring system ties (`tiesOf`): `ta`, three of `a`'s neighbours toward `b` - along each of a cage's
 * three bridges, or a fused bicycle's `b` itself and each ring's next atom - and `tb`, `b`'s matching three. Their volumes about each,
 * the three in that order, are opposite: a cage's out,out form, a small fused bicycle's cis (the chemistry check's ruling). The other way is the in,out form,
 * or a trans fusion, which a bridge of three atoms or fewer, or rings of six atoms in all, cannot take. For two donors of a ring on a
 * metal the three are the ring's next atom one way round, the metal, and the ring's next atom the other way: the other way round is a
 * donor whose fourth group is on the other side of the ring than its fellows'. `metal`: that metal.
 */
export type Tie = { a: number; b: number; ta: readonly number[]; tb: readonly number[]; metal?: number };

/** What `tiesOf` reads of a structure: its atoms' elements, and its bonds. */
type TiedGraph = { readonly atoms: readonly { readonly el: string }[]; readonly bonds: readonly { readonly a: number; readonly b: number }[] };

/** Every tie of `g` (`Tie`): a cage's bridgeheads, pair by pair, a small fused bicycle's two junctions, and the donors of a small ring on a metal; each by its shortest bridges (`byShortest`). */
export function tiesOf(g: TiedGraph): Tie[] {
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const waysFrom = waysIn(around);
  const out: Tie[] = [];
  for (let a = 0; a < g.atoms.length; a++) {
    if (around[a].length < 3) continue;
    for (const { b, three, two } of waysFrom(a)) {
      // (a cage: three bridges sharing no atom)
      const bridges = three();
      if (bridges) {
        out.push({ a, b, ta: bridges.map((p) => p[0]), tb: bridges.map((p) => p[p.length - 1]) });
        continue;
      }
      // (a small fused bicycle: a and b bonded, two rings through their bond of TIE_FUSED_MOST atoms between, or fewer, in all)
      if (!around[a].includes(b)) continue;
      const rings = two();
      if (rings) out.push({ a, b, ta: [b, rings[0][0], rings[1][0]], tb: [a, rings[0][rings[0].length - 1], rings[1][rings[1].length - 1]] });
    }
  }
  // (a pair that its other bridges would make stand the other way: which were found first hangs on the order of the bonds)
  const sure = out.flatMap((t) => byShortest(around, t) ?? []);
  out.splice(0, out.length, ...sure);
  // (two donors tied as a cage's bridgeheads already, by the same three ways between them - a triazacyclohexane's - are not tied twice)
  const tied = new Set(out.map((t) => pairOf(t.a, t.b)));
  out.push(...ringsOnMetals(g, around, tied));
  return out;
}

/** Whether two ways share no atom. */
const apart = (p: readonly number[], q: readonly number[]) => !p.some((x) => q.includes(x));

/** The most neighbours of an atom whose ways are all listed: of four there are 36 ways at most. */
const LISTED_MOST = 4;
/** How an atom's neighbours `three` stand by their order among its bonds, its fourth group first. */
const standing = (around: readonly number[], three: readonly number[]) => parity([...around.filter((x) => !three.includes(x)), ...three].map((x) => around.indexOf(x)));

/**
 * The tie of two centres by the shortest of their ways. Where a bridgehead's fourth group leads to the other one as well, by as short a way as
 * a bridge (bicyclo[2.2.2]octane with -CH2-O- from 2 to 4), the bridges can be chosen in more than one way, and two of them say the opposite.
 * Then the pair stands out,out by the three of the fewest atoms in all: so the lowest MMFF94 energies say of 24 such skeletons, made with both
 * arms of each centre of one to three atoms, by 60 kcal/mol or more in each. Null where two choices of that size say the opposite (arms of one
 * length: both ways can be). Two rings on one bond are less sure, bicyclo[2.1.1]hexane with a CH2 from 1 to 5 stands both ways in like energy:
 * there the shorter says it only for a ring of three, and the pair is not tied otherwise. A way past an atom of more than four neighbours (a
 * metal, an ion disordered over many places) is not listed.
 */
function byShortest(around: readonly (readonly number[])[], tie: Tie): Tie | null {
  const { a, b, ta, tb } = tie;
  if (around[a].length > LISTED_MOST || around[b].length > LISTED_MOST) return tie;
  const ways: number[][] = [];
  const from = (way: readonly number[]) => {
    for (const y of around[way.length ? way[way.length - 1] : a]) {
      if (y === b && way.length) ways.push([...way]);
      else if (y !== a && y !== b && !way.includes(y) && way.length < TIE_BRIDGE_MOST && around[y].length <= LISTED_MOST) from([...way, y]);
    }
  };
  from([]);
  const fused = ta.includes(b);
  const size = (c: readonly (readonly number[])[]) => c.reduce((n, p) => n + p.length, 0);
  const chosen: number[][][] = [];
  ways.forEach((p, i) => ways.slice(i + 1).forEach((q, j) => {
    if (!apart(p, q)) return;
    if (!fused) for (const r of ways.slice(i + j + 2)) if (apart(p, r) && apart(q, r)) chosen.push([p, q, r]);
    if (fused && p.length + q.length <= TIE_FUSED_MOST) chosen.push([p, q]);
  }));
  const end = (p: readonly number[]) => p[p.length - 1];
  const threes = (c: readonly (readonly number[])[]) => ({ ta: [...(fused ? [b] : []), ...c.map((p) => p[0])], tb: [...(fused ? [a] : []), ...c.map(end)] });
  const says = (t: Pick<Tie, "ta" | "tb">) => standing(around[a], t.ta) * standing(around[b], t.tb);
  const all = chosen.map((c) => ({ c, t: threes(c), n: size(c) }));
  if (all.every(({ t }) => says(t) === says(tie))) return tie;
  const least = Math.min(...all.map(({ n }) => n));
  const [first, ...rest] = all.filter(({ n }) => n === least);
  const other = all.filter(({ t }) => says(t) !== says(first.t));
  if (rest.some(({ t }) => says(t) !== says(first.t))) return null;
  if (fused && other.some(({ c }) => first.c.some((p) => p.length > 1 && !c.includes(p)))) return null;
  return { ...tie, ...first.t };
}

/**
 * The ways from an atom to each higher one within reach, by one to TIE_BRIDGE_MOST atoms between, asked for only as far as a tie needs
 * them: the first three that share no atom (`three`), the first two of TIE_FUSED_MOST atoms in all (`two`), in the order of the bonds.
 *
 * A crystal's ion disordered over many places can come as one graph of some fifty atoms, each bonded to nearly every other, with millions
 * of ways from each atom. They are never listed. Where three ways share no atom, and are the first such three, each of them is the first
 * way of all that keeps clear of the other two: were there an earlier one, it would take its place and the three would come earlier. So
 * only the ways are needed that are first past some six atoms or fewer (`needed`), and a way that is first past a set of atoms is found
 * by asking for the first of all, then, past each of its own atoms in turn, for the first that is left, and so on, six deep at the most.
 */
function waysIn(around: readonly (readonly number[])[]) {
  /** The first way from `a` to `b` by one to `most` atoms, none of them in `not`; null where there is none. */
  const first = (a: number, b: number, most: number, not: readonly number[]): number[] | null => {
    const free = (x: number) => x !== a && x !== b && !not.includes(x);
    const last = new Set(around[b].filter(free));
    if (!last.size) return null;
    const no = new Set<number>();
    for (const x of around[a]) {
      if (!free(x)) continue;
      for (const y of around[x]) {
        if (y === b) return [x];
        if (most < 2 || y === x || no.has(y) || !free(y)) continue;
        // (an atom that leads on to none of them, whatever came before it, is asked once)
        if (!last.has(y) && !(most > 2 && around[y].some((z) => z !== y && last.has(z)))) {
          no.add(y);
          continue;
        }
        for (const z of around[y]) {
          if (z === b) return [x, y];
          if (most > 2 && z !== x && z !== y && last.has(z)) return [x, y, z];
        }
      }
    }
    return null;
  };
  /** Where each step of a way stands among its atom's bonds: an earlier way has the lower number at the first step they differ in. */
  const steps = (a: number, way: readonly number[], b: number) => [...way, b].map((x, k) => around[k ? way[k - 1] : a].indexOf(x));
  const inOrder = (p: readonly number[], q: readonly number[]) => {
    const k = p.findIndex((x, i) => x !== q[i]);
    return k < 0 ? p.length - q.length : k >= q.length ? 1 : p[k] - q[k];
  };
  /** Every way from `a` to `b` by `most` atoms or fewer that is the first past some `past` atoms or fewer. */
  const needed = (a: number, b: number, most: number, past: number): number[][] => {
    const found = new Map<string, number[]>();
    const asked = new Set<string>();
    const ask = (not: readonly number[]) => {
      const key = [...not].sort((p, q) => p - q).join();
      if (asked.has(key)) return;
      asked.add(key);
      const way = first(a, b, most, not);
      if (!way) return;
      found.set(way.join(), way);
      if (not.length < past) for (const x of way) ask([...not, x]);
    };
    ask([]);
    return [...found.values()];
  };
  const sorted = (a: number, ways: readonly number[][], b: number) =>
    ways.map((way) => ({ way, at: steps(a, way, b) })).sort((p, q) => inOrder(p.at, q.at)).map(({ way }) => way);

  const three = (a: number, b: number): number[][] | null => {
    // (the first way, the first clear of it and the first clear of both, where there are such, are the first three)
    const p = first(a, b, TIE_BRIDGE_MOST, []);
    const q = p && first(a, b, TIE_BRIDGE_MOST, p);
    const r = q && first(a, b, TIE_BRIDGE_MOST, [...p, ...q]);
    if (r) return [p, q, r];
    const ways = sorted(a, needed(a, b, TIE_BRIDGE_MOST, 2 * TIE_BRIDGE_MOST), b);
    for (let i = 0; i < ways.length; i++) {
      const clear = ways.slice(i + 1).filter((w) => apart(w, ways[i]));
      for (let j = 0; j < clear.length; j++) for (let k = j + 1; k < clear.length; k++) if (apart(clear[j], clear[k])) return [ways[i], clear[j], clear[k]];
    }
    return null;
  };
  const two = (a: number, b: number): [number[], number[]] | null => {
    const all = new Map([1, 2, 3].flatMap((most) => needed(a, b, most, TIE_BRIDGE_MOST).map((w) => [w.join(), w] as const)));
    const ways = sorted(a, [...all.values()], b);
    for (let i = 0; i < ways.length; i++) for (let j = i + 1; j < ways.length; j++) if (ways[i].length + ways[j].length <= TIE_FUSED_MOST && apart(ways[i], ways[j])) return [ways[i], ways[j]];
    return null;
  };

  return (a: number) => {
    const reach = new Map([[a, 0]]);
    for (const [x, n] of reach) if (n <= TIE_BRIDGE_MOST) for (const y of around[x]) if (!reach.has(y)) reach.set(y, n + 1);
    const ends: { b: number; at: number[] }[] = [];
    for (const b of reach.keys()) {
      if (b <= a || around[b].length < 3) continue;
      const way = first(a, b, TIE_BRIDGE_MOST, []);
      if (way) ends.push({ b, at: steps(a, way, b) });
    }
    return ends.sort((p, q) => inOrder(p.at, q.at)).map(({ b }) => ({ b, three: () => three(a, b), two: () => two(a, b) }));
  };
}

const pairOf = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);

/**
 * The ties of the donors of a small ring that holds one metal by three or four of its atoms, each donor joined to the next round the
 * ring by one or two atoms (`LINK_MOST`): chelate rings of five atoms or fewer all the way round. The metal is too large for the middle
 * of such a ring, of nine atoms or twelve at the most, and sits on one side of it.
 *
 * - Three donors (1,4,7-triazacyclononane, 1,4,7-trithiacyclononane): about a donor's bond to the metal the two others lie some 90
 *   degrees apart, and a chelate ring of five cannot turn a donor's ring atom far from the donor it leads to, so the donor's fourth
 *   group - an H, an alkyl, a lone pair, an arm - can only stand on the far side of its two ring atoms. Every donor stands so: all are
 *   tied. A longer link is not taken: in a 1,5,9-triazacyclododecane complex one N-H can stand the other way.
 * - Four donors (cyclen's): the two beside a donor lie further apart about its bond to the metal, and its H can stand either way (syn or
 *   anti in cis-[Co(cyclen)Cl2]+): not tied. But where three of them or all four have an arm that binds the same metal, each closing a
 *   ring of `ARM_RING_MOST` atoms or fewer with it, the metal is held well off the ring, and every arm is on its side of it: those
 *   donors are tied to each other (DOTA's four N). Two arms alone may stand one on each side, the metal between them.
 *   Cyclam's ring, of fourteen, has room for its metal in its middle: a link of three, not taken.
 * - A donor with a second bridge to another of the ring's, of any length, is not tied by the ring. Which of its two bridges is on the
 *   far side is a choice of its own: with two alike no centre comes of it, with two unlike one does, and either way it says nothing of
 *   how the ring's other donors stand.
 *
 * `tied`: the pairs tied already, to which these are added. A ring is looked at only where two of its donors are not tied yet: two with
 * two ways between them besides the metal are a cage's bridgeheads, so in a crowd of atoms all joined to each other none is left.
 */
function ringsOnMetals(g: TiedGraph, around: readonly (readonly number[])[], tied: Set<string>): Tie[] {
  const out: Tie[] = [];
  for (let m = 0; m < g.atoms.length; m++) {
    const on = donorsOn(g, around, m);
    if (!on) continue;
    const { donors, waysFrom, bridged, links } = on;
    const loose = (at: readonly number[]) => at.some((d, k) => at.slice(k + 1).some((e) => !tied.has(pairOf(d, e))));
    if (!loose(donors)) continue;
    const worth = ringsWorth(donors, links, loose);
    const tie = (at: readonly number[], round: readonly number[][]) => {
      const n = at.length;
      const inRing = new Set([...at, ...round.flat()]);
      const next = (k: number) => round[k][0];
      const before = (k: number) => round[(k + n - 1) % n][round[(k + n - 1) % n].length - 1];
      const fourth = (k: number) => around[at[k]].filter((x) => x !== m && !inRing.has(x));
      // (a donor's arm back to the metal: its one neighbour that is neither the metal nor of the ring)
      const armed = (k: number) => fourth(k).some((x) => waysFrom(at[k], ARM_RING_MOST - 3, x).some((w) => !w.between.some((y) => inRing.has(y))));
      const held = at.map((_, k) => k).filter((k) => !fourth(k).some((x) => bridged(x, at[k], inRing)) && (n === 3 || armed(k)));
      if (held.length < (n === 3 ? 2 : 3)) return;
      held.forEach((k, i) => {
        for (const l of held.slice(i + 1)) {
          const [p, q] = at[k] < at[l] ? [k, l] : [l, k];
          if (tied.has(pairOf(at[p], at[q]))) continue;
          tied.add(pairOf(at[p], at[q]));
          out.push({ a: at[p], b: at[q], ta: [next(p), m, before(p)], tb: [before(q), m, next(q)], metal: m });
        }
      });
    };
    // (each ring once: from its lowest donor, the donor after it lower than the one before it)
    const close = (at: number[], between: number[][]) => {
      const taken = new Set(between.flat());
      for (const { to, between: link } of links.get(at[at.length - 1])!) {
        if (link.some((x) => taken.has(x))) continue;
        if (to === at[0]) {
          if (at.length >= 3 && at[1] < at[at.length - 1] && loose(at)) tie(at, [...between, link]);
        } else if (to > at[0] && worth.has([...at, to].join())) close([...at, to], [...between, link]);
      }
    };
    for (const d of donors) close([d], []);
  }
  return out;
}

/**
 * The beginnings, donor by donor, of the rings of three or four of a metal's donors that can tie any: told from the donors alone, before
 * any way between them is chosen. Two of the ring's donors are not tied yet (`loose`), and no two have more ways between them, none
 * sharing an atom with another, than the ring's own atoms can stand in: with one more, a way is left clear of the ring, a second bridge
 * by which neither donor is tied, and a ring with two such donors ties none. Of `n` links of LINK_MOST atoms at the most, one between
 * two donors next to each other is one of those ways itself, and every other atom stands in one way at the most.
 */
function ringsWorth(donors: readonly number[], links: ReadonlyMap<number, readonly { to: number; between: number[] }[]>, loose: (at: readonly number[]) => boolean): Set<string> {
  const clear = new Map<string, number>();
  for (const [d, ways] of links) {
    const taken = new Map<number, Set<number>>();
    const count = new Map<number, number>();
    for (const { to, between } of ways) {
      const of = taken.get(to) ?? new Set<number>();
      taken.set(to, of);
      if (between.some((x) => of.has(x))) continue;
      for (const x of between) of.add(x);
      count.set(to, (count.get(to) ?? 0) + 1);
    }
    for (const [to, n] of count) clear.set(pairOf(d, to), Math.max(n, clear.get(pairOf(d, to)) ?? 0));
  }
  const joined = (p: number, q: number, n: number) => clear.has(pairOf(p, q)) && clear.get(pairOf(p, q))! <= 1 + LINK_MOST * (n - 1);
  const out = new Set<string>();
  const close = (at: number[]) => {
    const n = at.length;
    const across = n < 4 || Math.max(clear.get(pairOf(at[0], at[2])) ?? 0, clear.get(pairOf(at[1], at[3])) ?? 0) <= LINK_MOST * n;
    if (n >= 3 && at[1] < at[n - 1] && across && at.every((d, k) => joined(d, at[(k + 1) % n], n)) && loose(at)) for (let k = 2; k <= n; k++) out.add(at.slice(0, k).join());
    if (n < 4) for (const to of donors) if (to > at[0] && !at.includes(to) && joined(at[n - 1], to, 4)) close([...at, to]);
  };
  for (const d of donors) close([d]);
  return out;
}

/** Whether atom `i` is a metal, its element told as identity's form writes it (a mark after its symbol). */
const metalAt = (g: TiedGraph, i: number): boolean => metal.has(g.atoms[i].el.replace(/[\^.].*$/, ""));

/** The donors of the metal `m`, three or more, and the ways from one to another through its ligand; null where `m` is no metal or holds fewer. */
function donorsOn(g: TiedGraph, around: readonly (readonly number[])[], m: number) {
  if (!metalAt(g, m)) return null;
  const donors = [...new Set(around[m])].filter((d) => !metalAt(g, d)).sort((p, q) => p - q);
  if (donors.length < 3) return null;
  const donor = new Set(donors);
  // (every way from donor `d`, by `first` where it is given, on to another of the metal's donors past no third: its atoms between, `most` or fewer)
  const waysFrom = (d: number, most: number, first?: number): { to: number; between: number[] }[] => {
    const found: { to: number; between: number[] }[] = [];
    const walk = (at: number, between: number[]) => {
      for (const x of around[at]) {
        if (x === d || x === m || between.includes(x) || metalAt(g, x)) continue;
        if (donor.has(x)) {
          if (between.length) found.push({ to: x, between });
        } else if (between.length < most) walk(x, [...between, x]);
      }
    };
    if (first == null) walk(d, []);
    else if (!donor.has(first) && !metalAt(g, first)) walk(first, [first]);
    return found;
  };
  /** Whether the atom `first`, off donor `d`, leads to another donor of the ring `inRing` with none of the ring's atoms, the metal or a donor between: a second bridge, however long. */
  const bridged = (first: number, d: number, inRing: ReadonlySet<number>): boolean => {
    const seen = new Set([first]);
    for (const at of seen) {
      if (donor.has(at) || metalAt(g, at)) continue;
      for (const x of around[at]) {
        if (x === d || x === m) continue;
        if (!inRing.has(x)) seen.add(x);
        else if (donor.has(x)) return true;
      }
    }
    return false;
  };
  return { donors, waysFrom, bridged, links: new Map(donors.map((d) => [d, waysFrom(d, LINK_MOST)])) };
}

/**
 * The atoms whose hand is no choice of their own once it is known how a metal's donors stand, each with that metal: a donor joined by
 * one or two atoms (`LINK_MOST`) to each of two others - a donor of 1,4,7-triazacyclononane's, the middle N of a diethylenetriamine -
 * and an atom that three short bridges join to the metal (`ties`: a cage's bridgehead, the metal the other: a tris(pyrazolyl)borate's
 * B). Its arms go where those donors are, so which way round it stands is the metal's own hand. A drawing says which donors are across
 * from each other, and may say by its wedges which way round they turn, and so can tell alike arms apart by where their ends are: that
 * is a difference of the metal's, and makes no stereocentre of the atom (./open, rule 5).
 */
export function heldOnMetals(g: TiedGraph, ties: readonly Tie[]): Map<number, number> {
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const out = new Map<number, number>();
  for (let m = 0; m < g.atoms.length; m++) {
    const on = donorsOn(g, around, m);
    if (!on) continue;
    for (const d of on.donors) {
      const ways = on.links.get(d)!;
      if (ways.some((p) => ways.some((q) => q.to !== p.to && !p.between.some((x) => q.between.includes(x))))) out.set(d, m);
    }
    for (const { a, b } of ties) if (a === m || b === m) out.set(a === m ? b : a, m);
  }
  return out;
}

/** `s` without what it says of how the donors of `metals` stand: which are across from each other, and which way round they turn. */
export function withoutStanding<S extends { arrangements?: readonly { metal: number }[]; shaped?: readonly { metal: number }[] }>(s: S, metals: ReadonlySet<number>): S {
  const other = (x: { metal: number }) => !metals.has(x.metal);
  return { ...s, ...(s.arrangements ? { arrangements: s.arrangements.filter(other) } : {}), ...(s.shaped ? { shaped: s.shaped.filter(other) } : {}) };
}

/** A centre's lone pair, as a fourth place among its neighbours (a three-bond centre's: quinuclidine's N). */
export const LONE_PAIR = -2;

/** The sign of the volume `three` of a centre's neighbours span about it, from its configuration (`neighbours`, `volume`): Meno's one convention. */
export function volumeOfThree(neighbours: readonly number[], volume: 1 | -1, three: readonly number[]): 1 | -1 {
  const four = neighbours.length === 3 ? [...neighbours, LONE_PAIR] : [...neighbours];
  const order = [...three, four.find((n) => !three.includes(n))!].map((n) => four.indexOf(n));
  return (volume * parity(order)) as 1 | -1;
}


/** The most atoms a cage's bridge has between its bridgeheads for their senses to be tied: with four, in,out isomers begin. */
export const TIE_BRIDGE_MOST = 3;

/** The most atoms a small fused bicycle's two rings have between its junctions: six atoms in all, with the junctions - joined only cis. */
export const TIE_FUSED_MOST = 4;

/** The most atoms between a donor and the next round a ring that sits on one side of its metal: a chelate ring of five atoms. */
const LINK_MOST = 2;

/** The most atoms of the chelate ring a donor's arm closes with the metal for the arm to lie on the metal's side of the donors' ring. */
const ARM_RING_MOST = 6;
