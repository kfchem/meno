/**
 * A pair lent by a plain line: the bonds drawn as one single line, with no arrow, no dash and no charge, that hold a donor's pair and no
 * electron of its partner's. The one rule, asked by the count of hydrogens (./hydrogens `valenceCounts`), by a label's own sums
 * (lib/chem/layout2d `bondValenceSums`) and by the rule of too many bonds (./overBonded), so that an atom is never short of a hydrogen in one
 * place and one bond over in another. Such a line is counted as the arrow it stands for (./hydrogens `valenceOrder`). Two kinds:
 *
 * - A ring carbene on a metal. A carbon in a ring between two nitrogens, or between a nitrogen and an oxygen or a sulfur, with one line to a
 *   transition metal (./elements `transitionMetal`) and no other bond, is the ligand's carbene carbon and has no hydrogen: (IMe)AgCl, the
 *   silver drawn on the C2 of 1,3-dimethylimidazole by a line, is C5H8AgClN2. Not on a main-group metal, whose bond to such a carbon is a
 *   carbanion's (2-lithio-1,3-dithiane has its C-H), not between two sulfurs, not between a nitrogen and a carbon (an alpha-amino alkyl on
 *   copper has its C-H), nor where the ring's own bonds fill the carbon: a 2-metallated thiazole, pyridine or imidazole drawn with its C=N.
 * - An adduct of a group-13 atom. An uncharged B, Al, Ga or In with one bond more than its three has one of them from a donor: Me3P-BH3,
 *   Me2S-BH3, H3N-BF3, an etherate. Its donor (`donorOf`) keeps the hydrogens it has by itself: the P of Me3P-BH3 none, the N of H3N-BF3
 *   three.
 */
import { metal, takesPairGroup13, transitionMetal } from "./elements";

/** An atom as this reads it: its element, its charge, its unpaired electrons, and its hydrogens where they are given. */
export type PlainPairAtom = { el: string; charge?: number; radical?: string; hs?: number };
/** A bond as this reads it: its atoms by index, its order (4 aromatic) and its kind. */
export type PlainPairBond = { a: number; b: number; order: number; dative?: boolean; coordination?: boolean; hydrogen?: boolean; endpoints?: readonly number[] };
/**
 * A plain line that holds a donor's pair, by its bond's index, its `donor` and its `taker`. `told`: whether the drawing says which of the
 * taker's bonds it is. Where it does not - an uncharged B(OMe)4, whose four oxygens are alike - the first that could be is named, no atom's
 * hydrogens are counted by it, and the taker is still no atom of one bond too many.
 */
export type PlainPair = { line: number; donor: number; taker: number; told: boolean };

/** The atoms that lend a pair so, each with the bonds it has besides: groups 15 and 16. Not a halogen: BF4 drawn with no charge is a tetrafluoroborate whose minus is not drawn. */
export const LENDS: ReadonlyMap<string, number> = new Map([
  ...["N", "P", "As", "Sb"].map((el) => [el, 3] as const),
  ...["O", "S", "Se", "Te"].map((el) => [el, 2] as const),
]);

/** The electrons an atom keeps unpaired or to itself: a doublet's one, a singlet's or a triplet's two. */
const kept = (a: PlainPairAtom): number => (a.radical === "doublet" ? 1 : a.radical ? 2 : 0);

/**
 * Each plain line of a structure that holds a donor's pair. `orders`: each bond's order, an aromatic one's as a Kekule structure has it
 * (./kekule); `sum`: each atom's bonds as they are counted with every such line one bond; `faceOn`: the lines that bind a ligand face-on
 * (./faceOn), none of them one of these.
 */
export function plainPairs(atoms: readonly PlainPairAtom[], bonds: readonly PlainPairBond[], orders: readonly number[], sum: readonly number[], faceOn?: { has(line: number): boolean }): PlainPair[] {
  const takers = atoms.flatMap((a, i) => (takesPairGroup13.has(a.el) && !a.charge ? [i] : []));
  if (!takers.length && !atoms.some((a) => transitionMetal.has(a.el))) return [];
  const around: number[][] = atoms.map(() => []);
  bonds.forEach((b, k) => {
    if (b.hydrogen || b.a === b.b || !atoms[b.a] || !atoms[b.b]) return;
    around[b.a].push(k);
    around[b.b].push(k);
  });
  const other = (k: number, i: number) => (bonds[k].a === i ? bonds[k].b : bonds[k].a);
  const shared = (k: number) => !bonds[k].dative && !bonds[k].coordination && !bonds[k].endpoints?.length;
  const line = (k: number) => shared(k) && bonds[k].order === 1 && !faceOn?.has(k);

  /** Whether `p` and `q` are joined through the ligand's own bonds without passing `c`: the three in one ring, no metal in it. */
  const ringThrough = (c: number, p: number, q: number): boolean => {
    const seen = new Set([p]);
    for (const i of seen) for (const k of around[i]) if (shared(k) && other(k, i) !== c && !metal.has(atoms[other(k, i)].el)) seen.add(other(k, i));
    return seen.has(q);
  };
  /** Whether atom `c`, bonded by the line `k`, is a ring's carbene carbon: a carbon of three single bonds, its other two to N and N, O or S. */
  const carbene = (c: number, k: number): boolean => {
    const a = atoms[c];
    if (a.el !== "C" || a.charge || a.radical || a.hs || around[c].length !== 3) return false;
    const own = around[c].filter((o) => o !== k);
    if (own.some((o) => orders[o] !== 1 || !shared(o))) return false;
    const [p, q] = own.map((o) => other(o, c));
    const els = [atoms[p].el, atoms[q].el];
    return els.includes("N") && els.every((el) => el === "N" || el === "O" || el === "S") && ringThrough(c, p, q);
  };

  const out: PlainPair[] = [];
  bonds.forEach((_, k) => {
    if (!line(k) || !atoms[bonds[k].a] || !atoms[bonds[k].b]) return;
    const { a, b } = bonds[k];
    const [donor, taker] = transitionMetal.has(atoms[a].el) ? [b, a] : [a, b];
    if (transitionMetal.has(atoms[taker].el) && carbene(donor, k)) out.push({ line: k, donor, taker, told: true });
  });

  // (each taker in turn, a donor lending once: two R2Al-OR lend to one another, and a hydroxide between two boranes keeps its hydrogen)
  const used = atoms.map((a, i) => Math.round(sum[i]) + (a.hs ?? 0));
  const lending = new Set<number>();
  /**
   * The line of `taker` that holds its donor's pair, of the `lines` to atoms that could lend one: the donor's whose other bonds are already
   * all it has - Me3N's among three amides, an ether's O, a sulfoxide's S(IV); else a ring's carbene carbon; else the nitrogen, before the
   * oxygen, that has the fewest other bonds - ammonia on B(OMe)3 or on B(NMe2)3, its hydrogens not drawn. None where two are alike in that,
   * as an uncharged B(OH)4's oxygens are, nor an oxygen that a transition metal holds as well: the metal's oxide on a borane as likely as
   * its hydroxide.
   */
  const donorOf = (taker: number, lines: readonly number[]): number | undefined => {
    const free = lines.filter((k) => !lending.has(other(k, taker)));
    const rest = (k: number) => used[other(k, taker)] - 1;
    const of = (k: number) => LENDS.get(atoms[other(k, taker)].el)!;
    const full = free.find((k) => rest(k) === of(k) || (rest(k) === 4 && of(k) === 2));
    if (full != null) return full;
    const carbenes = around[taker].filter((k) => line(k) && carbene(other(k, taker), k));
    if (carbenes.length) return carbenes.length === 1 ? carbenes[0] : undefined;
    for (const valence of [3, 2]) {
      const open = free
        .filter((k) => of(k) === valence && rest(k) < valence && atoms[other(k, taker)].hs == null)
        .filter((k) => valence === 3 || !around[other(k, taker)].some((o) => transitionMetal.has(atoms[other(o, other(k, taker))].el)))
        .sort((p, q) => rest(p) - rest(q));
      if (open.length && (open.length === 1 || rest(open[0]) < rest(open[1]))) return open[0];
    }
    return undefined;
  };
  for (const taker of takers) {
    if (used[taker] !== 4 - kept(atoms[taker])) continue;
    const lines = around[taker].filter((k) => {
      const d = atoms[other(k, taker)];
      return line(k) && LENDS.has(d.el) && !d.charge;
    });
    const found = donorOf(taker, lines);
    const at = found ?? lines[0];
    if (at == null) continue;
    const donor = other(at, taker);
    out.push({ line: at, donor, taker, told: found != null });
    if (found != null) lending.add(donor);
  }
  return out;
}
