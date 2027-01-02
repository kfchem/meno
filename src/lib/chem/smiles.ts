/**
 * Meno's SMILES reader and writer. The reader reads OpenSMILES whole, from its specification alone - every atom, bond, branch, ring,
 * dot and stereo mark - in three steps: the text into its marks (./smilesText), the marks put together as atoms and bonds
 * (./smilesGraph), and what they mean (./smilesMeaning: H, lent bonds, the aromatic bonds' single and double bonds, the stereo marks,
 * ./smilesStereo). A SMILES it cannot read is refused with one fault, the first in the text: its code, its place and why, in a
 * sentence (./smilesError `SmilesError`); it never reads past one, so a wrong SMILES is never drawn as another molecule. Meno's own
 * rules beyond the specification, each named where it is kept: a lent bond, `->` from its donor or `<-` to it, read in the one form
 * Meno writes one in (./perception/lentBond `lentForm`); the five-bond nitrogens read charge-separated (`fiveBondNitrogen`); an atom
 * with more bonds than it takes refused (`tooManyBonds`); `te`
 * read aromatic in brackets besides the specification's symbols, and `si` and `ge` refused, with the form to write - each place listed
 * in docs/FILE-IO.md, *Where Meno's reading goes beyond the specification*. An atom class is kept: a ligand's (./ligands) marks the atoms that bind a metal.
 */
import type { Axial, Cumulated } from "../layout/stereo";
import { lonePairCentres } from "./lonePairCentres";
import { metal } from "./perception/elements";
import { bondingPairs, isQuadruple } from "./perception/graph";
import { SMALL_RING, smallestRings } from "./perception/rings";
import { MOST_CHARACTERS, SmilesError, type Place } from "./smilesError";
import { readBlock, type SmilesBlock } from "./smilesBlock";
import { smilesGraph } from "./smilesGraph";
import type { Polyhedral } from "./perception/polyhedral";
import { plainHydrogens, smilesMeaning, type AromaticRead, type NotShown, type OverBondedRead } from "./smilesMeaning";
import { runsOf } from "./perception/stereo/runs";
import { markStating, sameAxis, standsAlike, turnStating, type Standing, type StereoMark } from "./smilesStereo";
import { smilesText, type AfterSpace } from "./smilesText";
import { asFormula, formulaSentence, formulaSmiles } from "./smilesWhy";

export { octahedralOf, pairsMarked, trigonalOf, type StereoMark } from "./smilesStereo";
export { SmilesError, smilesErrorSaid, type SmilesErrorCode } from "./smilesError";
export type { NotShown } from "./smilesMeaning";

export type SmilesAtom = {
  el: string;
  charge?: number;
  /** Hydrogens a bracket atom says it has; an organic-subset atom's are by valence (`SmilesRead.hydrogens` has every atom's). */
  hs?: number;
  isotope?: number;
  aromatic?: boolean;
  /** Its atom class ([P:1]): which of a ligand's donors it is. */
  cls?: number;
  /** Its configuration, where it is a tetrahedral centre ([C@H], [C@@]). */
  tetra?: Configuration;
};
/**
 * A tetrahedral centre's configuration, as Meno's layout engine takes it
 * (lib/layout/stereo): its neighbours by index, -1 for its H, last, and the
 * sign of the volume the first three span, seen from the centre.
 */
export type Configuration = { neighbours: number[]; volume: 1 | -1 };
/**
 * A bond by atom index; order 4 is aromatic, and a quadruple bond (`$`) is
 * of order 3 and said so (./perception/graph `isQuadruple`). A double bond with a
 * directional bond (/ or \) on each end has its cis or trans: an atom
 * bonded to each end (`refs`, the first to `a1`), and whether the two are
 * on the same side. A lent bond (`coordination`, written `->` or `<-`) is
 * of order 1, its pair lent by `a1` to `a2`.
 */
export type SmilesBond = { a1: number; a2: number; order: number; coordination?: true; quadruple?: true; cisTrans?: { refs: [number, number]; cis: boolean } };
/**
 * The atoms and bonds, and the configurations that are not an atom's or a
 * bond's: an allene's axis, from an @ or @@ on its middle atom (`axes`),
 * and an odd cumulene's cis or trans, from the directional bonds at its
 * ends (`cumulated`) - each by atom index, as lib/layout/stereo has them -
 * which of a metal's neighbours are across (`arrangements`), and an octahedron's or a trigonal bipyramid's neighbours by their corners
 * (`shaped`, ./perception/polyhedral).
 */
export type Smiles = { atoms: SmilesAtom[]; bonds: SmilesBond[]; axes?: Axial[]; cumulated?: Cumulated[]; arrangements?: MarkedArrangement[]; shaped?: Polyhedral[] };
/** A metal whose square-planar or octahedral mark (@SP1-3, @OH1-30) says which of its neighbours are across from each other: by atom index. */
export type MarkedArrangement = { metal: number; pairs: [number, number][] };
/**
 * A SMILES as read (`readSmiles`): its atoms and bonds, and beside them, in their order, where each is written (`places`: a bond
 * written with no symbol has the place of the atom after it, no characters long); every atom's H, a plain atom's counted by its
 * valence after the aromatic bonds are given single and double bonds (`hydrogens`), and each bond's order so given (`orders`); every stereo mark as written, its class, number and
 * neighbours in the specification's order (`marks`: -1 the atom's own H); and what of them the drawing does not show, in a sentence
 * each (`notShown`).
 */
export type SmilesRead = Smiles & {
  places: { atoms: Place[]; bonds: Place[] };
  hydrogens: number[];
  /** Each bond's order with its aromatic bonds given the single and double bonds the reader found for them, by bond. */
  orders: number[];
  marks: StereoMark[];
  notShown: NotShown[];
  /** What the block between bars after it says (./smilesBlock), where it has one and the caller keeps it (`ReadOptions` `block`). */
  block?: SmilesBlock;
};

/**
 * How `readSmiles` reads: what follows a space - refused, as in a field a person types in (SO-Q4, A), or ignored, as a SMILES pasted or
 * listed with a name after it is (`after`); whether an atom with more bonds than it takes is refused, or read as written, a drawing's
 * own text read back (`overBonded`); and whether aromatic bonds with no single and double bonds as written are refused, or given them
 * as a file's are (`aromatic`: "lenient" only for a test of that step).
 */
/**
 * How a SMILES is read. `attachmentClasses`: an atom class marks a ligand's atom that binds a metal later, so that atom a bond short is
 * not a radical - for Meno's ligand dictionary's own text alone (./ligands); a person's atom class only numbers its atom, and a person's
 * [c:1] a bond short is refused as [c] is. `block`: the block between bars after the SMILES is read with it (./smilesBlock) - for a
 * caller that keeps what it says; to any other it is text after a space, so that none that typed text reaches takes a racemate for one hand.
 */
export type ReadOptions = { block?: boolean; after?: AfterSpace; overBonded?: OverBondedRead; aromatic?: AromaticRead; attachmentClasses?: boolean };

/**
 * A SMILES's atoms and bonds, read whole (OpenSMILES); throws a `SmilesError` - the first fault in the text, its code, place and why -
 * where it is not one. A text that reads like a formula, SnCl4, is told so, with a SMILES for it where one is known.
 */
export function readSmiles(text: string, { after = "refuse", overBonded = "refuse", aromatic = "refuse", attachmentClasses = false, block: blocks = false }: ReadOptions = {}): SmilesRead {
  try {
    const { marks, fault, block } = smilesText(text, after, blocks);
    const g = smilesGraph(text, marks, fault);
    const m = smilesMeaning(text, g, overBonded, aromatic, attachmentClasses);
    return {
      atoms: m.atoms,
      bonds: m.bonds,
      ...(m.axes.length ? { axes: m.axes } : {}),
      ...(m.cumulated.length ? { cumulated: m.cumulated } : {}),
      ...(m.arrangements.length ? { arrangements: m.arrangements } : {}),
      ...(m.shaped.length ? { shaped: m.shaped } : {}),
      places: { atoms: g.atomPlaces, bonds: g.bondPlaces },
      hydrogens: m.hydrogens,
      orders: m.orders,
      marks: m.marks,
      notShown: m.notShown,
      ...(block ? { block: readBlock(text, block, m.atoms.length, (i) => m.atoms[i].el === "*", () => ringDoublesCis(m.atoms.length, m.bonds, m.orders)) } : {}),
    };
  } catch (e) {
    // (a text written as a formula - SnCl4, CO2, N2 - is told so, whatever fault it shows as a SMILES; but an atom with one ring
    //  number twice, C11, which is no formula anyone writes, is the ring's fault)
    const formula = e instanceof SmilesError && e.code !== "ring-self" && e.code !== "block" && text.length <= MOST_CHARACTERS ? asFormula(text.trim()) : null;
    if (!formula) throw e;
    const offered = formulaSmiles(formula);
    const reads = (smiles: string) => {
      try {
        readSmiles(smiles);
        return true;
      } catch {
        return false;
      }
    };
    const start = text.length - text.trimStart().length;
    throw new SmilesError("formula", formulaSentence(offered && reads(offered) ? offered : null), { at: start, length: text.trim().length });
  }
}

/** Whether every double bond in a ring is in one of seven atoms or fewer, where it is cis whatever is said. */
export function ringDoublesCis(atoms: number, bonds: readonly SmilesBond[], orders: readonly number[]): boolean {
  const rings = smallestRings(atoms, bonds.map((b) => [b.a1, b.a2] as const));
  return bonds.every((b, k) => {
    const own = orders[k] === 2 ? rings.filter((r) => r.includes(b.a1) && r.includes(b.a2)) : [];
    return !own.length || own.some((r) => r.length <= 7);
  });
}

// --- writing -----------------------------------------------------------------

/**
 * An atom to write: its element ("*" for an attachment), what a bracket says of it, and its configuration where it is a
 * tetrahedral centre to write with its @ or @@ (`tetra`, as the reader gives it: its neighbours by index, -1 for its H, last); and its
 * atom class (`cls`), a reaction's atom map number, written in its bracket ([CH3:1]); and how its donors stand, by atom, where it is a
 * centre to write with its @SP, @TB or @OH (`stands`).
 */
export type SmilesAtomOut = { el: string; charge?: number; isotope?: number; hs: number; tetra?: Configuration; cls?: number; stands?: Standing };

/**
 * How `smilesWritten` writes: allenes' axes and odd cumulenes' cis or trans to write, as the reader gives them (`axes`, `cumulated`); the
 * centres drawn in AND or OR groups, by atom; and the reader its text is read back by (Meno's own, an
 * atom's bonds taken as drawn - one with more than it takes is the drawing's, marked on the page; another only in a test).
 */
export type WrittenOptions = { axes?: readonly Axial[]; cumulated?: readonly Cumulated[]; groups?: readonly { atoms: readonly number[] }[]; readBack?: (text: string) => Smiles };

/**
 * A SMILES as written (`smilesWritten`); the configurations given that it does not state - centres by atom, one whose donors stand as
 * no mark says among them, double bonds by bond index, `axes` and `cumulated` by their places in the options, where any was given; and the atoms, by index, in the order the text writes them (`order`: its first atom first) - every atom, an attachment's
 * "*" too, once.
 */
export type SmilesWritten = { text: string; unwritten: { centres: number[]; bonds: number[]; axes?: number[]; cumulated?: number[] }; order: number[] };

/** The sign of the permutation that takes `from` to `to` (the same entries in another order): 1 even, -1 odd. */
function permutationSign(from: readonly number[], to: readonly number[]): 1 | -1 {
  const at = to.map((x) => from.indexOf(x));
  let sign: 1 | -1 = 1;
  for (let p = 0; p < at.length; p++) for (let q = p + 1; q < at.length; q++) if (at[p] > at[q]) sign = sign === 1 ? -1 : 1;
  return sign;
}

/** A centre's neighbours as a configuration counts them: its lone pair (-3) last where it has three. */
const fourOf = (t: Configuration): number[] => (t.neighbours.length === 3 ? [...t.neighbours, -3] : [...t.neighbours]);

/** Whether two configurations of one centre, its neighbours in either order, are the same. */
function sameConfiguration(p: Configuration, q: Configuration): boolean {
  const [a, b] = [fourOf(p), fourOf(q)];
  if (a.length !== b.length || a.some((x) => !b.includes(x))) return false;
  return p.volume * permutationSign(a, b) === q.volume;
}

/**
 * The bonds of `centres`, all of an atom's or none of them, with no ring among them: taken centre by centre in their order while
 * they make none, then with each centre in turn taken first, where that holds more of them.
 */
function bondsHeld(centres: readonly number[], near: readonly (readonly { to: number; bond: number }[])[]): Set<number> {
  const taken = (order: readonly number[]) => {
    const held = new Set<number>();
    // (each atom by the first of those its held bonds join it to)
    let joined = near.map((_, i) => i);
    let count = 0;
    for (const i of order) {
      const own = near[i].filter((e) => !held.has(e.bond));
      const parts = [i, ...own.map((e) => e.to)].map((k) => joined[k]);
      if (new Set(parts).size < parts.length) continue;
      joined = joined.map((k) => (parts.includes(k) ? parts[0] : k));
      own.forEach((e) => held.add(e.bond));
      count++;
    }
    return { order, held, count };
  };
  let most = taken(centres);
  for (const i of centres) {
    if (most.count === centres.length) break;
    const other = taken([i, ...most.order.filter((k) => k !== i)]);
    if (other.count > most.count) most = other;
  }
  return most.held;
}

/**
 * What the ring says of a double bond in one of `SMALL_RING` atoms or fewer, by its index: its two neighbours in that ring cis, as no such
 * ring can be closed otherwise. Such a bond has no cis or trans to give (P-93.5.1.4.1), and marks at both its ends, there for the double
 * bonds beside the ring, may say only this. Null for any other double bond, for one a ring through a metal alone holds, and for one with
 * more than two neighbours at an end.
 */
function ringSides(atoms: readonly SmilesAtomOut[], bonds: readonly SmilesBond[], near: readonly (readonly { to: number; bond: number }[])[]) {
  const known = new Map<number, { ends: readonly [number, number]; refs: [number, number]; cis: true } | null>();
  const found = (k: number) => {
    const { a1, a2, order } = bonds[k];
    if (order !== 2 || [a1, a2].some((i) => near[i].length > 3 || metal.has(atoms[i].el))) return null;
    // (out from one end, each atom with the neighbour of that end it was come to by)
    const by = new Map<number, number>([[a1, -1]]);
    let edge = [a1];
    for (let size = 2; size <= SMALL_RING && edge.length; size++) {
      const next: number[] = [];
      for (const i of edge)
        for (const e of near[i]) {
          if (e.bond === k) continue;
          if (e.to === a2) return { ends: [a1, a2] as const, refs: [by.get(i)!, i] as [number, number], cis: true as const };
          if (by.has(e.to) || metal.has(atoms[e.to].el)) continue;
          by.set(e.to, i === a1 ? e.to : by.get(i)!);
          next.push(e.to);
        }
      edge = next;
    }
    return null;
  };
  return (k: number) => {
    if (!known.has(k)) known.set(k, found(k));
    return known.get(k)!;
  };
}

/**
 * Atoms and bonds as SMILES (OpenSMILES), from atom `start` - an
 * abbreviation's "*" first, as Meno writes them. Bonds are written as
 * their orders (Kekulé), an atom plainly where the organic subset's
 * hydrogens are its own and in brackets otherwise: with its isotope, its
 * hydrogens and its charge. Rings are closed with digits, then %nn; parts
 * not joined to the rest follow after a dot. A configuration given is
 * written (`smilesWritten`); none given, none is. A lent bond
 * (`coordination`, lent by `a1`) is written `->` where its donor comes
 * first, `<-` where its taker does - the arrow always at the taker - and
 * both its atoms in brackets with their hydrogens, so that no reader need
 * know how a lent bond counts in a valence; the walk takes an atom's lent
 * bonds before its others, so that a chelate's ring closes on one of its
 * own bonds, not on the metal's.
 */
export function writeSmiles(atoms: readonly SmilesAtomOut[], bonds: readonly SmilesBond[], start = 0): string {
  return smilesWritten(atoms, bonds, start).text;
}

/**
 * `writeSmiles`, with each configuration given written as `readSmiles` reads it (OpenSMILES): a centre's @ or @@ by its
 * neighbours in the order the text gives them - the atom before it, its H, its ring closures as their digits come, the atoms
 * after it - a centre of four, five or six donors by the number of its class that puts those neighbours so (./smilesStereo
 * `markStating`: @SP1-3, @TB1-20, @OH1-30) - and a double bond's cis or trans by a / or \ on a single bond at each end, one bond's mark serving both double
 * bonds of a conjugated chain where it lies between them; an allene's axis (`axes`) by an @ or @@ on the middle atom of its run (./smilesStereo
 * `turnStating`), and an odd cumulene's cis or trans (`cumulated`) by a / or \ at each of its ends, as a double bond's. What it cannot state so is left unwritten, and said
 * (`unwritten`), never written otherwise: a centre whose neighbours are not the atom's own; a square pyramid, which SMILES has no mark
 * for, a biaryl's axis, which it has none for either, and a mark the reader refuses; one with a lone pair the reader
 * would not take where the walk puts it (written first, or closing a ring at itself), where no other start and no other way
 * round its rings avoids that - a ring whose every bond is on such a centre, a diaziridine's, closes at one; a
 * double bond with no single bond at an end, or whose marks would state another double bond's that is not given, or that
 * the text read back does not state as given. A double bond in a ring of seven atoms or fewer is cis whatever is given, so it is none of
 * those: marks at both its ends say it cis (`ringSides`). Its text is read back, and a mark that does not read as given is taken out and
 * the text written again, until all it states reads back as given - at most once for each configuration given and twice
 * more, after which it is written with no mark at all. A centre in an AND or OR group (`groups`: a racemate, a mixture of
 * the group's two hands, or one hand not known which) has no mark a plain SMILES could give it: it is never written with
 * one hand, and is said; a centre beside it drawn absolute is the same in every member the group stands for, and keeps its.
 */
export function smilesWritten(
  atoms: readonly SmilesAtomOut[],
  bonds: readonly SmilesBond[],
  start = 0,
  { axes = [], cumulated = [], groups = [], readBack = (text) => readSmiles(text, { overBonded: "read" }) }: WrittenOptions = {},
): SmilesWritten {
  const near = atoms.map(() => [] as { to: number; order: number; bond: number }[]);
  bonds.forEach((b, i) => {
    near[b.a1].push({ to: b.a2, order: b.order, bond: i });
    near[b.a2].push({ to: b.a1, order: b.order, bond: i });
  });
  const sums = atoms.map((_, i) => near[i].reduce((s, e) => s + bondingPairs(bonds[e.bond]), 0));
  const lentAt = atoms.map((_, i) => near[i].some((e) => bonds[e.bond].coordination));
  const doubled = atoms.map((_, i) => near[i].some((e) => e.order === 2));
  const ringCis = ringSides(atoms, bonds, near);
  // (what is given of each double bond; one a small ring holds cis has nothing to give)
  const sides = bonds.map((b, k) => (b.cisTrans && !ringCis(k) ? b.cisTrans : undefined));
  // (the centres that can be written at all: their neighbours the atom's own, and four of them with its H, or three and a lone
  //  pair that holds it - as the reader takes them)
  const given = atoms.flatMap((a, i) => (a.tetra || a.stands ? [i] : []));
  const pyramid = given.some((i) => atoms[i].tetra?.neighbours.length === 3)
    ? lonePairCentres(
        atoms.map((a) => ({ el: a.el, charge: a.charge, hs: a.hs })),
        bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })),
      )
    : () => false;
  const lonePair = (i: number) => atoms[i].tetra!.neighbours.length === 3;
  const grouped = new Set(groups.flatMap((g) => g.atoms));
  const centres = new Set(
    given.filter((i) => {
      if (grouped.has(i) || !atoms[i].tetra) return false;
      const ns = atoms[i].tetra!.neighbours;
      const own = near[i].map((e) => e.to);
      const atomsOf = ns.filter((n) => n !== -1);
      if (new Set(own).size !== own.length || atomsOf.length !== own.length || atomsOf.some((n) => !own.includes(n))) return false;
      if (ns.includes(-1)) return ns.length === 4 && ns.indexOf(-1) === 3 && atoms[i].hs === 1;
      return atoms[i].hs === 0 && (ns.length === 4 || (ns.length === 3 && pyramid(i)));
    }),
  );
  // (each axis by the middle atom of its run, where it is an even run's: a biaryl's has none - and none with an end in a group)
  const runs = axes.length ? runsOf({ atoms, bonds: bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) }).all : [];
  const turning = new Map(
    axes.flatMap((x, k) => {
      const run = runs.find((r) => !r.odd && x.atoms.includes(r.atoms[0]) && x.atoms.includes(r.atoms[r.doubles]));
      return run && !x.atoms.some((i) => grouped.has(i)) ? [[run.atoms[run.doubles / 2], { k, run: run.atoms }] as const] : [];
    }),
  );
  // (and those written by how their donors stand, whose neighbours are those donors and no H of their own: `markStating`, below)
  const standing = new Set(given.filter((i) => atoms[i].stands && !atoms[i].tetra && !grouped.has(i)));
  // (the walk: which bonds it goes along, the rest closing rings, and each atom's place in the text - and where bonds are to be `held`,
  //  no ring among them, along every one: an atom taken in brings in with it the atoms they join to it, so that no ring closes on one of them)
  const plan = (first: number, held?: ReadonlySet<number>) => {
    const seen = atoms.map(() => false);
    const tree = new Set<number>();
    const parent = atoms.map(() => -1);
    const place = atoms.map(() => -1);
    const roots: number[] = [];
    let count = 0;
    const take = (u: number) => {
      seen[u] = true;
      for (const e of near[u]) if (held?.has(e.bond) && !seen[e.to]) after(u, e);
    };
    const after = (u: number, e: { to: number; bond: number }) => {
      tree.add(e.bond);
      parent[e.to] = u;
      take(e.to);
    };
    const walk = (u: number) => {
      place[u] = count++;
      // (its lent bonds first, each atom at their other end its child before any is walked on from: a chelate's ring then closes on
      //  one of the chelate's own bonds)
      const lent = near[u].filter((e) => bonds[e.bond].coordination && !seen[e.to]);
      for (const e of lent) if (!seen[e.to]) after(u, e);
      for (const e of [...lent, ...near[u]]) {
        if (!seen[e.to]) after(u, e);
        if (parent[e.to] === u && place[e.to] < 0) walk(e.to);
      }
    };
    // (where bonds are held, each part from an atom the reader takes written first)
    const starts = [first, start, ...atoms.map((_, i) => i)];
    for (const r of held ? [...starts.filter((i) => !centres.has(i) || !lonePair(i)), ...starts] : starts) {
      if (r >= 0 && r < atoms.length && !seen[r]) {
        roots.push(r);
        take(r);
        walk(r);
      }
    }
    // (a lone pair's centre the reader would not take: written first, or closing a ring at itself with no double bond on it)
    const refused = [...centres].filter((i) => lonePair(i) && (parent[i] < 0 || (!doubled[i] && near[i].some((e) => !tree.has(e.bond)))));
    return { tree, parent, place, roots, refused };
  };
  let walked = plan(-1);
  for (let r = 0; walked.refused.length && r < atoms.length; r++) {
    const other = plan(r);
    if (other.refused.length < walked.refused.length) walked = other;
  }
  // (one refused from every start: a walk that holds the three bonds of each such centre. Where the bonds of several go round a ring - a
  //  diaziridine's two N - one of them closes it, whatever the walk: as many held as can be)
  if (walked.refused.length) {
    const other = plan(-1, bondsHeld([...centres].filter((i) => lonePair(i) && !doubled[i]), near));
    if (other.refused.length < walked.refused.length) walked = other;
  }
  const { tree, parent, place, roots } = walked;
  for (const i of walked.refused) centres.delete(i);
  // (each atom by its place in the walk: the order the text writes them, each atom before the branches after it)
  const byPlace = atoms.map(() => 0);
  place.forEach((p, i) => (byPlace[p] = i));
  // (an atom's bonds to the atoms after it, in the order they are written)
  const childrenOf = (u: number) => near[u].filter((e) => tree.has(e.bond) && parent[e.to] === u).sort((p, q) => place[p.to] - place[q.to]);
  // (each atom's neighbours in the order the reader takes a centre's: the atom before it, its H, its ring closures, the atoms after it)
  const order = (u: number): number[] => [
    ...(parent[u] >= 0 ? [parent[u]] : []),
    ...(atoms[u].hs === 1 ? [-1] : []),
    ...near[u].filter((e) => !tree.has(e.bond)).map((e) => e.to),
    ...childrenOf(u).map((e) => e.to),
  ];
  const markOf = (u: number): string => {
    const t = atoms[u].tetra!;
    let written = order(u);
    if (lonePair(u)) written = [written[0], -3, ...written.slice(1)];
    return t.volume * permutationSign(fourOf(t), written) === 1 ? "@" : "@@";
  };
  for (const i of [...standing]) if (!markStating(atoms[i].stands!, order(i))) standing.delete(i);
  // (an allene's mark, on its middle atom, by its ends' neighbours but the run)
  const turnAt = (mid: number) => {
    const { k, run } = turning.get(mid)!;
    return turnStating(axes[k], axes[k].atoms.map((end) => order(end).filter((n) => !run.includes(n))));
  };
  // (a marked bond as the reader takes its direction: from the atom written first to the other)
  const from = (k: number) => (place[bonds[k].a1] < place[bonds[k].a2] ? bonds[k].a1 : bonds[k].a2);
  const excluded = new Set<number>();
  // (what a / or \ at each end states: a double bond's cis or trans, by its index, and after the bonds an odd cumulene's, in turn)
  const sided = (k: number) => (k < bonds.length ? sides[k] && { ends: [bonds[k].a1, bonds[k].a2] as const, ...sides[k]! } : { ends: cumulated[k - bonds.length].atoms, ...cumulated[k - bonds.length] });
  cumulated.forEach((x, j) => x.atoms.some((i) => grouped.has(i)) && excluded.add(bonds.length + j));
  const marks = (): Map<number, boolean> => {
    // (each double bond given, in turn: a single bond at each end - one marked already, else one that is at no open double bond's end,
    //  the one to its reference first - and the sides they say, kept as parities among the marked bonds; one that cannot agree with
    //  those placed, or whose marks would state a double bond not given, is left unwritten. Marks at both ends of a small ring's double
    //  bond say it cis, as its ring holds it)
    const ends = (k: number) => [bonds[k].a1, bonds[k].a2];
    // (a lent bond carries its arrow, never a / or \)
    const singles = (e: number, k: number) => near[e].filter((x) => x.bond !== k && x.order === 1 && !bonds[x.bond].coordination);
    const bothMarked = (on: ReadonlySet<number>) => bonds.flatMap((b, k) => (b.order === 2 && ends(k).every((e) => singles(e, k).some((x) => on.has(x.bond))) ? [k] : []));
    const open = (k: number) => bonds[k].order === 2 && (!sides[k] || excluded.has(k)) && !ringCis(k) && ends(k).every((e) => singles(e, k).length);
    const solve = (doubles: readonly number[], on: ReadonlySet<number>) => {
      const up = new Map<number, { root: number; flip: boolean }>();
      const find = (s: number): { root: number; flip: boolean } => {
        const p = up.get(s);
        if (!p) return { root: s, flip: false };
        const r = find(p.root);
        const out = { root: r.root, flip: p.flip !== r.flip };
        up.set(s, out);
        return out;
      };
      // (s and t differ by `odd`: false where both are written alike)
      const join = (s: number, t: number, odd: boolean): boolean => {
        const [x, y] = [find(s), find(t)];
        if (x.root === y.root) return (x.flip !== y.flip) === odd;
        up.set(x.root, { root: y.root, flip: x.flip !== y.flip !== odd });
        return true;
      };
      const away = (s: number, e: number) => from(s) !== e;
      const said = [...doubles.map((k) => sided(k)!), ...bothMarked(on).flatMap((k) => ringCis(k) ?? [])];
      for (const { refs, cis, ends: [e1, e2] } of said) {
        const k = near[e1].find((x) => x.to === e2)?.bond ?? -1;
        const at = (e: number) => singles(e, k).filter((x) => on.has(x.bond));
        // (two marked at one end: its two neighbours, on opposite sides)
        for (const e of [e1, e2]) {
          const here = at(e);
          for (let p = 1; p < here.length; p++) if (!join(here[0].bond, here[p].bond, !(away(here[0].bond, e) !== away(here[p].bond, e)))) return false;
        }
        for (const x of at(e1))
          for (const y of at(e2)) {
            const same = (x.to === refs[0]) === (y.to === refs[1]) ? cis : !cis;
            if (!join(x.bond, y.bond, !same !== (away(x.bond, e1) !== away(y.bond, e2)))) return false;
          }
      }
      return up;
    };
    const statesOther = (on: ReadonlySet<number>) => bothMarked(on).some(open);
    const marked = new Set<number>();
    const placed: number[] = [];
    const placeOne = (k: number): boolean => {
      const b = sided(k)!;
      const pick = (e: number, ref: number): number[] => {
        const c = singles(e, k);
        const own = c.find((x) => marked.has(x.bond));
        if (own || c.length < 2) return (own ? [own] : c).map((x) => x.bond);
        const last = (x: { to: number; bond: number }) => (near[x.to].some((y) => y.bond !== x.bond && open(y.bond)) ? 2 : 0) + (x.to === ref ? 0 : 1);
        return [...c].sort((x, y) => last(x) - last(y)).map((x) => x.bond);
      };
      const [e1, e2] = b.ends;
      if (!near[e1].some((x) => x.to === b.refs[0]) || !near[e2].some((x) => x.to === b.refs[1])) return false;
      for (const s1 of pick(e1, b.refs[0]))
        for (const s2 of pick(e2, b.refs[1])) {
          const on = new Set([...marked, s1, s2]);
          if (!solve([...placed, k], on) || statesOther(on)) continue;
          placed.push(k);
          marked.add(s1).add(s2);
          return true;
        }
      return false;
    };
    // (one left out may stand between marks placed before it, which would state it: placed again without it; and, all placed, each left out
    //  tried once more, as what it could not agree with may be gone - so that none costs the others more than it must)
    const before = new Set(excluded);
    do {
      marked.clear();
      placed.length = 0;
      for (let k = 0; k < bonds.length + cumulated.length; k++) if (sided(k) && !(k < bonds.length && bonds[k].order !== 2) && !excluded.has(k) && !placeOne(k)) excluded.add(k);
    } while (statesOther(marked));
    for (const k of [...excluded].filter((j) => !before.has(j))) {
      excluded.delete(k);
      if (!placeOne(k)) excluded.add(k);
    }
    const up = solve(placed, marked) || new Map();
    // (each set of marks bound together: the first written a "/")
    const out = new Map<number, boolean>();
    const firstOf = new Map<number, boolean>();
    const written = [...marked].sort((s, t) => Math.max(place[bonds[s].a1], place[bonds[s].a2]) - Math.max(place[bonds[t].a1], place[bonds[t].a2]));
    for (const s of written) {
      let r = { root: s, flip: false };
      for (let p = up.get(s); p; p = up.get(r.root)) r = { root: p.root, flip: r.flip !== p.flip };
      if (!firstOf.has(r.root)) firstOf.set(r.root, !r.flip);
      out.set(s, firstOf.get(r.root)! === !r.flip);
    }
    return out;
  };
  const symbol = (b: SmilesBond) => (isQuadruple(b) ? "$" : b.order === 2 ? "=" : b.order === 3 ? "#" : b.order === 4 ? ":" : "");
  const text = (slashes: ReadonlyMap<number, boolean>, marked: ReadonlySet<number>, allenes = true) => {
    const atomText = (i: number) => {
      const a = atoms[i];
      const mark = marked.has(i) ? markOf(i) : allenes && turning.has(i) ? turnAt(i) : standing.has(i) ? markStating(atoms[i].stands!, order(i))! : "";
      if (a.el === "*" && !a.charge && !a.isotope && !a.hs && !mark) return "*";
      const plain = plainHydrogens(a.el, sums[i]);
      if (!a.charge && !a.isotope && plain === a.hs && !mark && !lentAt[i]) return a.el;
      const charge = !a.charge ? "" : `${a.charge > 0 ? "+" : "-"}${Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ""}`;
      return `[${a.isotope ?? ""}${a.el}${mark}${a.hs ? `H${a.hs > 1 ? a.hs : ""}` : ""}${charge}]`;
    };
    // (a lent bond's arrow pointing at its taker, read from the atom written first - at a ring's opening digit, from the atom that opens it)
    const bondText = (k: number) =>
      bonds[k].coordination ? (place[bonds[k].a1] < place[bonds[k].a2] ? "->" : "<-") : slashes.has(k) ? (slashes.get(k) ? "/" : "\\") : symbol(bonds[k]);
    const digits = new Map<number, number>();
    const free: number[] = [];
    let next = 1;
    // (an atom with a class: in brackets, with its hydrogens, the class after them - [CH3:1], [O-:2])
    const classed = (u: number, t: string) => {
      const cls = atoms[u].cls;
      if (!cls) return t;
      if (t.startsWith("[")) return `${t.slice(0, -1)}:${cls}]`;
      const hs = atoms[u].hs;
      return `[${t}${hs ? `H${hs > 1 ? hs : ""}` : ""}:${cls}]`;
    };
    const write = (u: number): string => {
      let out = classed(u, atomText(u));
      for (const e of near[u]) {
        if (tree.has(e.bond)) continue;
        const open = digits.get(e.bond);
        if (open != null) {
          out += open < 10 ? `${open}` : `%${open}`;
          digits.delete(e.bond);
          free.push(open);
        } else {
          free.sort((x, y) => x - y);
          const n = free.length ? free.shift()! : next++;
          digits.set(e.bond, n);
          out += bondText(e.bond) + (n < 10 ? `${n}` : `%${n}`);
        }
      }
      const children = childrenOf(u);
      children.forEach((e, k) => {
        const branch = bondText(e.bond) + write(e.to);
        out += k < children.length - 1 ? `(${branch})` : branch;
      });
      return out;
    };
    return roots.map(write).join(".");
  };
  // (read back: each configuration as given, and none stated that was not; a double bond that reads otherwise, and those whose
  //  marks touch it, taken out, until it reads so - or, the text not read at all, the centre whose donors' mark is refused, its
  //  centres with a lone pair, then every mark)
  const unwritten = (left: { centres: number[]; sided: (k: number) => boolean }) => ({
    centres: left.centres,
    bonds: bonds.flatMap((_, k) => (sides[k] && left.sided(k) ? [k] : [])),
    ...(axes.length ? { axes: axes.flatMap((_, k) => ([...turning.values()].some((x) => x.k === k) ? [] : [k])) } : {}),
    ...(cumulated.length ? { cumulated: cumulated.flatMap((_, j) => (left.sided(bonds.length + j) ? [j] : [])) } : {}),
  });
  if (!centres.size && !standing.size && !turning.size && !cumulated.length && !sides.some((x) => x)) return { text: text(new Map(), centres), unwritten: unwritten({ centres: given, sided: () => true }), order: byPlace };
  const fromPlaces = (t: Configuration): Configuration => ({ neighbours: t.neighbours.map((n) => (n < 0 ? n : byPlace[n])), volume: t.volume });
  const marksMost = bonds.length + cumulated.length + turning.size;
  const rounds = given.length + marksMost + 2;
  for (let round = 0; ; round++) {
    if (round >= rounds) {
      standing.clear();
      turning.clear();
      return { text: text(new Map(), new Set()), unwritten: unwritten({ centres: given, sided: () => true }), order: byPlace };
    }
    const slashes = round > marksMost ? new Map<number, boolean>() : marks();
    const written = text(slashes, centres);
    let back: Smiles;
    try {
      back = readBack(written);
    } catch (e) {
      const pairs = [...centres].filter(lonePair);
      const refused = e instanceof SmilesError && e.atom != null ? byPlace[e.atom] : -1;
      if (standing.has(refused)) standing.delete(refused);
      else if (turning.has(refused)) turning.delete(refused);
      else if (standing.size) standing.clear();
      else if (pairs.length) pairs.forEach((i) => centres.delete(i));
      else if (centres.size || turning.size || slashes.size) {
        centres.clear();
        turning.clear();
        for (let k = 0; k < bonds.length + cumulated.length; k++) excluded.add(k);
      } else return { text: written, unwritten: unwritten({ centres: given, sided: () => true }), order: byPlace };
      continue;
    }
    const wrong = new Set<number>();
    // (a centre that reads back otherwise: taken out, and the text written again without its mark)
    const before = centres.size + standing.size + turning.size;
    for (const c of [...centres]) {
      const t = back.atoms[place[c]]?.tetra;
      if (!t || !sameConfiguration(atoms[c].tetra!, fromPlaces(t))) centres.delete(c);
    }
    for (const m of [...standing]) {
      const read = back.shaped?.find((x) => x.metal === place[m]) ?? back.arrangements?.find((x) => x.metal === place[m]);
      if (!read || !standsAlike(atoms[m].stands!, "pairs" in read ? { ...read, pairs: read.pairs.map(([p, q]) => [byPlace[p], byPlace[q]] as const) } : { ...read, sites: read.sites.map((d) => byPlace[d]) })) standing.delete(m);
    }
    const read = <T extends { atoms: readonly [number, number]; refs: readonly [number, number] }>(list: readonly T[] | undefined): T[] =>
      (list ?? []).map((x) => ({ ...x, atoms: [byPlace[x.atoms[0]], byPlace[x.atoms[1]]] as const, refs: [byPlace[x.refs[0]], byPlace[x.refs[1]]] as const }));
    const between = (x: { atoms: readonly [number, number] }, y: { atoms: readonly [number, number] }) => x.atoms.every((i) => y.atoms.includes(i));
    const axesBack = read(back.axes);
    for (const [mid, { k }] of [...turning]) if (!axesBack.some((x) => between(x, axes[k]) && sameAxis(axes[k], x))) turning.delete(mid);
    if (centres.size + standing.size + turning.size < before) continue;
    const readOf = new Map(back.bonds.map((b) => [[byPlace[b.a1], byPlace[b.a2]].sort((p, q) => p - q).join(","), b.cisTrans]));
    bonds.forEach((b, k) => {
      if (b.order !== 2) return;
      const read = readOf.get([b.a1, b.a2].sort((p, q) => p - q).join(","));
      const meant = sides[k] && !excluded.has(k) ? sides[k] : read && ringCis(k);
      if (!read && !meant) return;
      const ok =
        read &&
        meant &&
        (() => {
          const [r1, r2] = read.refs.map((n) => byPlace[n]);
          const atA1 = near[b.a1].some((x) => x.to === r1) && r1 !== b.a2 ? r1 : r2;
          const atA2 = atA1 === r1 ? r2 : r1;
          return (read.cis !== (atA1 !== meant.refs[0]) !== (atA2 !== meant.refs[1])) === meant.cis;
        })();
      if (!ok) wrong.add(k);
    });
    // (an odd cumulene's that was not given, or reads otherwise; and one given that does not read)
    const asGiven = (x: Cumulated, y: Cumulated) => between(x, y) && (x.cis === y.cis) === ((x.refs[0] === y.refs[x.atoms[0] === y.atoms[0] ? 0 : 1]) === (x.refs[1] === y.refs[x.atoms[0] === y.atoms[0] ? 1 : 0]));
    const runsBack = read(back.cumulated);
    const runEnds = runsBack.filter((x) => !cumulated.some((y, j) => !excluded.has(bonds.length + j) && asGiven(x, y))).flatMap((x) => x.atoms);
    cumulated.forEach((x, j) => !excluded.has(bonds.length + j) && !runsBack.some((y) => asGiven(y, x)) && wrong.add(bonds.length + j));
    if (!wrong.size && !runEnds.length && axesBack.length === turning.size)
      return { text: written, unwritten: unwritten({ centres: given.filter((i) => !centres.has(i) && !standing.has(i)), sided: (k) => excluded.has(k) || !slashes.size }), order: byPlace };
    // (the double bonds read wrong, and every one whose marks touch an atom of theirs or a run's end)
    const touched = new Set([...[...wrong].flatMap((k) => (k < bonds.length ? [bonds[k].a1, bonds[k].a2] : cumulated[k - bonds.length].atoms)), ...runEnds]);
    [...bonds, ...cumulated].forEach((b, k) => {
      if ("order" in b && (b.order !== 2 || !sides[k])) return;
      if (wrong.has(k) || sided(k)!.ends.some((e) => near[e].some((x) => slashes.has(x.bond) && (touched.has(x.to) || touched.has(e))))) excluded.add(k);
    });
  }
}
