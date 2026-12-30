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

/** Every tie of `g` (`Tie`): a cage's bridgeheads, pair by pair, a small fused bicycle's two junctions, and the donors of a small ring on a metal. */
export function tiesOf(g: TiedGraph): Tie[] {
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const apart = (p: readonly number[], q: readonly number[]) => !p.some((x) => q.includes(x));
  const out: Tie[] = [];
  for (let a = 0; a < g.atoms.length; a++) {
    if (around[a].length < 3) continue;
    // (every path out of `a` of up to TIE_BRIDGE_MOST + 1 bonds, by the atom it ends at: its atoms between)
    const paths = new Map<number, number[][]>();
    const walk = (at: number, between: number[]) => {
      for (const n of around[at]) {
        if (n === a || between.includes(n)) continue;
        if (between.length) paths.set(n, [...(paths.get(n) ?? []), between]);
        if (between.length < TIE_BRIDGE_MOST) walk(n, [...between, n]);
      }
    };
    walk(a, []);
    for (const [b, ps] of paths) {
      if (b < a) continue;
      // (a cage: three bridges sharing no atom)
      let three: number[][] | null = null;
      for (let i = 0; i < ps.length && !three; i++)
        for (let j = i + 1; j < ps.length && !three; j++)
          for (let k = j + 1; k < ps.length && !three; k++) if (apart(ps[i], ps[j]) && apart(ps[i], ps[k]) && apart(ps[j], ps[k])) three = [ps[i], ps[j], ps[k]];
      if (three) {
        out.push({ a, b, ta: three.map((p) => p[0]), tb: three.map((p) => p[p.length - 1]) });
        continue;
      }
      // (a small fused bicycle: a and b bonded, two rings through their bond of TIE_FUSED_MOST atoms between, or fewer, in all)
      if (!around[a].includes(b)) continue;
      const two = ps.flatMap((p, i) => ps.slice(i + 1).flatMap((q) => (apart(p, q) && p.length + q.length <= TIE_FUSED_MOST ? [[p, q]] : [])))[0];
      if (two) out.push({ a, b, ta: [b, two[0][0], two[1][0]], tb: [a, two[0][two[0].length - 1], two[1][two[1].length - 1]] });
    }
  }
  // (two donors tied as a cage's bridgeheads already, by the same three ways between them - a triazacyclohexane's - are not tied twice)
  const tied = new Set(out.map((t) => pairOf(t.a, t.b)));
  for (const t of ringsOnMetals(g, around)) {
    if (tied.has(pairOf(t.a, t.b))) continue;
    tied.add(pairOf(t.a, t.b));
    out.push(t);
  }
  return out;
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
 */
function ringsOnMetals(g: TiedGraph, around: readonly (readonly number[])[]): Tie[] {
  const out: Tie[] = [];
  for (let m = 0; m < g.atoms.length; m++) {
    const on = donorsOn(g, around, m);
    if (!on) continue;
    const { donors, waysFrom, bridged, links } = on;
    // (each ring once: from its lowest donor, the donor after it lower than the one before it)
    const rings: { at: number[]; links: number[][] }[] = [];
    const close = (at: number[], between: number[][]) => {
      const taken = new Set(between.flat());
      for (const { to, between: link } of links.get(at[at.length - 1])!) {
        if (link.some((x) => taken.has(x))) continue;
        if (to === at[0] && at.length >= 3 && at[1] < at[at.length - 1]) rings.push({ at, links: [...between, link] });
        else if (to > at[0] && !at.includes(to) && at.length < 4) close([...at, to], [...between, link]);
      }
    };
    for (const d of donors) close([d], []);
    for (const { at, links: round } of rings) {
      const n = at.length;
      const inRing = new Set([...at, ...round.flat()]);
      const next = (k: number) => round[k][0];
      const before = (k: number) => round[(k + n - 1) % n][round[(k + n - 1) % n].length - 1];
      const fourth = (k: number) => around[at[k]].filter((x) => x !== m && !inRing.has(x));
      // (a donor's arm back to the metal: its one neighbour that is neither the metal nor of the ring)
      const armed = (k: number) => fourth(k).some((x) => waysFrom(at[k], ARM_RING_MOST - 3, x).some((w) => !w.between.some((y) => inRing.has(y))));
      const held = at.map((_, k) => k).filter((k) => (n === 3 || armed(k)) && !fourth(k).some((x) => bridged(x, at[k], inRing)));
      if (held.length < (n === 3 ? 2 : 3)) continue;
      held.forEach((k, i) => {
        for (const l of held.slice(i + 1)) {
          const [p, q] = at[k] < at[l] ? [k, l] : [l, k];
          out.push({ a: at[p], b: at[q], ta: [next(p), m, before(p)], tb: [before(q), m, next(q)], metal: m });
        }
      });
    }
  }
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
const TIE_BRIDGE_MOST = 3;

/** The most atoms a small fused bicycle's two rings have between its junctions: six atoms in all, with the junctions - joined only cis. */
const TIE_FUSED_MOST = 4;

/** The most atoms between a donor and the next round a ring that sits on one side of its metal: a chelate ring of five atoms. */
const LINK_MOST = 2;

/** The most atoms of the chelate ring a donor's arm closes with the metal for the arm to lie on the metal's side of the donors' ring. */
const ARM_RING_MOST = 6;
