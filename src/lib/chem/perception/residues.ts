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
 * and the cysteine it is bound to no `previous` - and neither is an ester to a hydroxy acid. Such a link through a side chain is read
 * as one of its own (`sideNext`): a residue with no `next` whose side chain, a run of carbons on no ring, ends in the carbonyl carbon of
 * an amide bonded to the N of a residue with no `previous` - glutathione's glutamate on its cysteine. The peptide's **main chain**
 * (`backbone`) runs from its N end's N to its C end's carbonyl carbon through every alpha carbon: along each run of joined residues,
 * and back from a run's first residue along such a side chain to the residue it belongs to - from glutathione's glutamate's N, through
 * its alpha carbon and its side chain, to the cysteine's N.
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
  /**
   * The residue its side chain is bound to, by its alpha carbon, where it has no `next`: its side chain, carbons on no ring, ending in an
   * amide's carbonyl carbon bonded to the N of a residue with no `previous` (glutathione's glutamate on its cysteine); -1 for none.
   */
  readonly sideNext: number;
  /** Its side chain's atoms from its root to that carbonyl carbon, in order, where it has a `sideNext`; empty for none. */
  readonly sideToNext: readonly number[];
  /**
   * Whether it is an amino acid alone: joined to no residue, by its backbone or by a side chain, its N bonded to no atom but its alpha
   * carbon, H and the atoms of a ring it shares with its alpha carbon (an NH2, an NH3+, proline's ring NH), its carbonyl carbon an acid's
   * (COOH, or its anion). Not an N-acyl or N-alkyl one, nor an ester or an amide.
   */
  readonly alone: boolean;
};

/** The most carbons a side chain may run through to a carbonyl carbon bound to another residue's N (`sideNext`). */
const SIDE_LINK_MOST = 6;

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
  const read: Omit<Residue, "next" | "previous" | "sideNext" | "sideToNext" | "alone">[] = [];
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
  // (a link through a side chain: from a residue with no next, along its side chain's carbons on no ring, to an amide's carbonyl carbon
  // bonded to the N of a residue with no previous, by a bond on no ring - each such N taken once)
  const sideNext = new Map<number, { to: number; path: number[] }>();
  const taken = new Set<number>();
  const alphas = new Set(read.map((r) => r.alpha));
  for (const r of read) {
    if (next.has(r.alpha)) continue;
    const walk = (path: number[]): { to: number; path: number[] } | null => {
      const v = path[path.length - 1];
      if (el(v) !== "C" || f.ringsAt[v].length || alphas.has(v)) return null;
      const acyl = f.acyls.get(v);
      if (acyl) {
        if (acyl.kind !== "amide" || !isAcidCarbonyl(acyl)) return null;
        const n = f.around[v].find((w) => byN.has(w) && !previous.has(byN.get(w)!) && byN.get(w) !== r.alpha && !taken.has(w) && !f.inRing[f.bondBetween(v, w)]);
        return n == null ? null : { to: n, path };
      }
      if (path.length >= SIDE_LINK_MOST) return null;
      for (const w of f.around[v]) {
        if (w === r.alpha || path.includes(w)) continue;
        const found = walk([...path, w]);
        if (found) return found;
      }
      return null;
    };
    for (const root of r.side) {
      const found = walk([root]);
      if (!found) continue;
      taken.add(found.to);
      sideNext.set(r.alpha, { to: byN.get(found.to)!, path: found.path });
      break;
    }
  }
  // (alone: joined to nothing, by either; its N's other atoms H or on a ring with its alpha carbon; an acid's carbonyl carbon)
  const boundTo = new Set([...sideNext.values()].map((l) => l.to));
  const ownRing = (r: (typeof read)[number], v: number) => f.ringsAt[v].some((q) => f.ringsAt[r.n].includes(q) && f.ringsAt[r.alpha].includes(q));
  const alone = (r: (typeof read)[number]) =>
    !next.has(r.alpha) &&
    !previous.has(r.alpha) &&
    !sideNext.has(r.alpha) &&
    !boundTo.has(r.alpha) &&
    f.around[r.n].every((v) => v === r.alpha || el(v) === "H" || ownRing(r, v)) &&
    f.acyls.get(r.carbonyl)?.kind === "acid";
  return new Map(
    read.map((r) => [
      r.alpha,
      {
        ...r,
        next: next.get(r.alpha) ?? -1,
        previous: previous.get(r.alpha) ?? -1,
        sideNext: sideNext.get(r.alpha)?.to ?? -1,
        sideToNext: sideNext.get(r.alpha)?.path ?? [],
        alone: alone(r),
      },
    ]),
  );
}

/**
 * A peptide's main chain through a run of joined residues (`residueRuns`): from its N end's N to its C end's carbonyl carbon, the N,
 * alpha carbon and carbonyl carbon of each residue in turn - and, where the run's first residue is bound by its N to another's side
 * chain (`sideNext`), on back from it: that residue's N, its alpha carbon and its side chain's atoms to the carbonyl carbon bound to
 * the N, and before it the rest of its own run, and so on. Glutathione's from its glutamate's N to its glycine's carboxyl carbon.
 */
export function backbone(residues: Residues, run: readonly number[]): number[] {
  const atoms = (alpha: number) => {
    const r = residues.get(alpha)!;
    return [r.n, alpha, r.carbonyl];
  };
  const out = run.flatMap(atoms);
  const seen = new Set(run);
  for (let first = run[0]; ; ) {
    const bound = [...residues.values()].find((r) => r.sideNext === first && !seen.has(r.alpha));
    if (!bound) return out;
    // (the run the bound residue ends, back to its first residue)
    const before: number[] = [bound.alpha];
    for (let p = bound.previous; p >= 0 && !seen.has(p) && !before.includes(p); p = residues.get(p)!.previous) before.unshift(p);
    before.forEach((a) => seen.add(a));
    out.unshift(...before.slice(0, -1).flatMap(atoms), bound.n, bound.alpha, ...bound.sideToNext);
    first = before[0];
  }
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
