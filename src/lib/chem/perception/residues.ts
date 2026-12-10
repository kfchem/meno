/**
 * The residues of a peptide, read from the structure, once: for each residue its alpha carbon, its N, its carbonyl carbon and the roots of
 * its side chain, and the residues bonded to it through its N and its carbonyl carbon. Asked through `Facts.residues` and worked out on its
 * first asking. The reading is the same whichever atom it is asked from: an alpha carbon reached from its side chain is as much a
 * residue's as one reached from its N.
 *
 * An **alpha carbon** is a carbon, itself no acyl carbon, with a single bond to an N and a single bond to an acid's carbonyl carbon
 * (`isAcidCarbonyl`, ./acyls: an amide's, an ester's, an acid's, its anion's), and on no aromatic ring (./flatRings): an amino
 * acid's and every residue of a peptide, cyclic or not - proline's, whose N is in its ring, an N-methyl residue's, a dehydro residue's,
 * whose double bond goes out to its side chain or round a ring of its own (a cephalosporin's C-4). Its **N** has single bonds only: an
 * amine's, an ammonium's, an amide's - not an imine's or a nitro group's. Not a residue: a hydroxy acid's carbon (its O is no N - a
 * depsipeptide's ester unit), an aromatic ring's carbon between a ring N and a carbonyl (caffeine's), an imine's carbon.
 *
 * Its **side chain**'s roots are its other atoms but H: none for glycine, one for most, two for an alpha-methyl residue. Where an alpha
 * carbon has two such N or two such carbonyl carbons (aminomalonic acid), the first in the order of its bonds is the residue's, the other
 * a root of its side chain.
 *
 * Two residues are **joined** where one's carbonyl carbon is bonded to the other's N: a peptide bond, the one's `next`, the other's
 * `previous`. A gamma-link is no such bond - glutathione's glutamate is bound through its side chain's carbonyl, so it has no `next`,
 * and the cysteine it is bound to no `previous` - and neither is an ester to a hydroxy acid.
 */
import type { ChemGraph } from "./graph";
import type { Facts } from "./facts";
import { isAcidCarbonyl } from "./acyls";
import { aromaticIn } from "./flatRings";

/** A residue as read: its alpha carbon, its N, its carbonyl carbon, its side chain's roots; the residues joined to it, by their alpha carbons, -1 for none. */
export type Residue = {
  readonly alpha: number;
  readonly n: number;
  readonly carbonyl: number;
  /** The roots of its side chain, in the order of the alpha carbon's bonds: its other atoms but H. */
  readonly side: readonly number[];
  /** The residue whose N its carbonyl carbon is bonded to, by its alpha carbon; -1 for none. */
  readonly next: number;
  /** The residue whose carbonyl carbon is bonded to its N, by its alpha carbon; -1 for none. */
  readonly previous: number;
};

/** The residues of a graph, by their alpha carbons, in the order of the atoms. */
export type Residues = ReadonlyMap<number, Residue>;

/** The residues of a graph, from its facts (the acyl carbons among them). */
export function residuesOf(g: ChemGraph, f: Facts): Residues {
  const el = (a: number) => g.atoms[a]?.el;
  const order = (a: number, b: number) => g.bonds[f.bondBetween(a, b)]?.order ?? 0;
  const singleOnly = (a: number) => f.bondsAt[a].every((bond) => g.bonds[bond]?.order === 1);
  // (on no aromatic ring - read only where a carbon has a ring bond other than a single one: a dehydro residue's in its ring is one)
  let aromatic: Set<number> | undefined;
  const offAromatic = (a: number) =>
    f.bondsAt[a].every((bond) => g.bonds[bond]?.order === 1 || !f.inRing[bond]) || !(aromatic ??= aromaticIn(g.atoms, g.bonds, f.rings)).has(a);
  const read: Omit<Residue, "next" | "previous">[] = [];
  for (let c = 0; c < g.atoms.length; c++) {
    if (el(c) !== "C" || f.acyls.has(c)) continue;
    const n = f.around[c].find((v) => el(v) === "N" && order(c, v) === 1 && singleOnly(v));
    if (n == null) continue;
    const carbonyl = f.around[c].find((v) => order(c, v) === 1 && isAcidCarbonyl(f.acyls.get(v)));
    if (carbonyl == null || !offAromatic(c)) continue;
    const side = f.around[c].filter((v) => v !== n && v !== carbonyl && el(v) !== "H");
    read.push({ alpha: c, n, carbonyl, side });
  }
  // (the residue each N is the N of, to join the residues by their peptide bonds)
  const byN = new Map<number, number>();
  for (const r of read) if (!byN.has(r.n)) byN.set(r.n, r.alpha);
  const next = new Map<number, number>();
  const previous = new Map<number, number>();
  for (const r of read) {
    const to = f.around[r.carbonyl].find((v) => byN.has(v) && byN.get(v) !== r.alpha && !previous.has(byN.get(v)!));
    if (to == null) continue;
    next.set(r.alpha, byN.get(to)!);
    previous.set(byN.get(to)!, r.alpha);
  }
  return new Map(read.map((r) => [r.alpha, { ...r, next: next.get(r.alpha) ?? -1, previous: previous.get(r.alpha) ?? -1 }]));
}

/**
 * Where `a` is an alpha carbon reached from its neighbour `from`, the neighbour that carries the main chain on through it, the rest
 * branching off: from its N, its carbonyl carbon; from its carbonyl carbon, its N; from its side chain, its carbonyl carbon - both N and
 * carbonyl carbon are main chain then, and where the side chain is itself the main chain (glutathione's gamma-linked glutamate) the chain
 * runs on to the acid, its N branching. Null where `a` is no alpha carbon or `from` none of its residue's atoms.
 */
export function backboneOnward(residues: Residues, a: number, from: number): number | null {
  const r = residues.get(a);
  if (!r) return null;
  if (from === r.n || r.side.includes(from)) return r.carbonyl;
  return from === r.carbonyl ? r.n : null;
}

/**
 * The runs of joined residues - a peptide's chains - each by its residues' alpha carbons, in order from its N end to its C end: from the
 * residue with no `previous` to the one with no `next`; a cyclic run (every residue joined both ways round) from its residue first in the
 * order of the atoms. A residue joined to none is a run of its own. In the order of their first residues.
 */
export function residueRuns(residues: Residues): number[][] {
  const runs: number[][] = [];
  const seen = new Set<number>();
  const walk = (first: number) => {
    const run: number[] = [];
    for (let a = first; a >= 0 && !seen.has(a); a = residues.get(a)!.next) {
      seen.add(a);
      run.push(a);
    }
    runs.push(run);
  };
  for (const r of residues.values()) if (r.previous < 0) walk(r.alpha);
  for (const r of residues.values()) if (!seen.has(r.alpha)) walk(r.alpha);
  return runs.sort((p, q) => p[0] - q[0]);
}
