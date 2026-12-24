/**
 * Whether a molecule's bonds are as long as the orders it is given have them (docs/WORKSPACE.md, *Given from a SMILES*): a SMILES of another
 * compound of the same skeleton - benzene's for cyclohexane, an amine's for a nitrile - can be laid on a molecule whose file has no
 * hydrogens, and the lengths alone say that it is not its own.
 *
 * A bond's length depends on what stands beside it as well as on its order: an amide's C-N is nearly as short as a C=N, a carboxylate's two
 * C-O are alike. So each bond is held to the lengths its order has where it stands (`rangeOf`): a single bond by whether its atoms are
 * unsaturated or have a pair to lend, a double bond by whether a pair is lent to it. How far it lies outside them, towards another order, is
 * what is measured (`off`); a bond longer than a single bond, or shorter than a triple one, is no other order's. A double bond and a triple
 * one differ by less than others do: one nearer the triple's length, between atoms that could have a triple bond, says so by that alone
 * (`plain`): carbon monoxide's, given as formaldehyde's. Told are the lengths
 * between carbon, nitrogen, oxygen and sulfur (`USUAL`'s pairs); not a bond to a metal, to a halogen, nor phosphorus's and a sulfur's to
 * oxygen or nitrogen, whose lengths hardly say an order. An atom with an unpaired electron is one others lend a pair to: a nitroxide's N-O is
 * shorter than a single bond. Pure.
 */
import { AROMATIC } from "./perception/aromatic";
import { smallestRings } from "./perception/rings";

/** An atom: its element, where it stands, its formal charge, and whether it has an unpaired electron. */
type At = { el: string; x: number; y: number; z: number; charge?: number; radical?: unknown };
/** A bond by its atoms' places; `order` 1, 2, 3, or AROMATIC where it is single in some Kekulé structures and double in others. Any other is not told. */
type Bond = { a: number; b: number; order: number };

/** An order as lengths tell it: 1.5, a bond between single and double. */
export type Told = 1 | 1.5 | 2 | 3;
/** A bond whose length (`length`, in angstroms) is not one its order has there: how far outside (`off`), and whether it is another order's however little that is (`plain`); the order it is given and the one whose usual length is nearest. */
export type LengthOff = { bond: number; off: number; plain?: boolean; length: number; given: Told; fits: Told };

/**
 * The usual lengths of a single, a double and a triple bond between two elements, in angstroms; no triple one between C and S, or N and O.
 * An aromatic bond is `AROMATIC_AT` of the way from the double to the single.
 */
const USUAL: Record<string, readonly [number, number, number?]> = { "C C": [1.52, 1.34, 1.2], "C N": [1.47, 1.28, 1.15], "C O": [1.42, 1.21, 1.13], "C S": [1.8, 1.64], "N N": [1.42, 1.24, 1.11], "N O": [1.41, 1.21] };
const AROMATIC_AT = 0.35;
/** What a single bond's two atoms are to each other: both saturated; one unsaturated; both; one lends the other, which is unsaturated, a pair; an anion's atom does; one of them in a line (a nitrile's carbon). */
type Beside = "plain" | "one" | "both" | "lent" | "anion" | "line";
/** The shortest a single bond is, by what its atoms are to each other: how much of the way from a double bond's length to a single one's. */
const SINGLE: Record<Beside, number> = { plain: 0.8, one: 0.6, both: 0.45, lent: 0.25, anion: 0, line: 0.2 };
/** The longest a double bond is, as much of the way: by itself, and where a pair is lent to one of its atoms or a plus charge draws on it. */
const DOUBLE = { itself: 0.25, lentTo: 0.4 };
/** The shortest a double bond is, as much of the way to a triple one's; not in a run of them, whose bonds are shorter. */
const DOUBLE_SHORTEST = 0.35;

/** The lengths a bond may have, from the shortest to the longest; Infinity, where a longer one is no other order's. */
function rangeOf([single, double, triple]: readonly [number, number, number?], order: number, beside: { single: Beside; lentTo: boolean; run: boolean }): [number, number] {
  const way = (part: number) => double + part * (single - double);
  if (order === 1) return [way(SINGLE[beside.single]), Infinity];
  if (order === AROMATIC) return [double - 0.02, way(0.7)];
  if (order === 3) return [0, (triple ?? double) + 0.05];
  return [triple == null ? double - 0.08 : beside.run ? triple - 0.05 : double - DOUBLE_SHORTEST * (double - triple), way(beside.lentTo ? DOUBLE.lentTo : DOUBLE.itself)];
}

const ORDERS: readonly Told[] = [1, 1.5, 2, 3];
/** Elements with a pair to lend, where they have no double bond and no plus charge. */
const LENDS = new Set(["N", "O", "S"]);

/** What a molecule's lengths say of its orders: its bonds, by its atoms' places; which lie outside their orders' lengths, however little, the farthest first (`bond`, by its place among `bonds`); and how many were told at all. */
export type Lengths = { bonds: Bond[]; off: LengthOff[]; told: number };

/** How the lengths of `bonds` stand to their orders. */
export function lengthsOff(atoms: readonly At[], bonds: readonly Bond[]): Lengths {
  const near = atoms.map(() => [] as { to: number; order: number }[]);
  for (const b of bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  const charge = (i: number) => atoms[i].charge ?? 0;
  const many = (order: number) => order === 2 || order === 3 || order === AROMATIC;
  const unsaturated = atoms.map((a, i) => (a.el !== "S" && near[i].some((e) => many(e.order))) || (a.el === "C" && charge(i) > 0) || !!a.radical);
  const inLine = near.map((all) => all.some((e) => e.order === 3) || all.filter((e) => e.order === 2).length > 1);
  const lends = atoms.map((a, i) => charge(i) < 0 || (LENDS.has(a.el) && charge(i) === 0 && !near[i].some((e) => many(e.order))));
  const beside = (a: number, b: number): Beside => {
    if ((inLine[a] && atoms[a].el !== "S") || (inLine[b] && atoms[b].el !== "S")) return "line";
    const to = [[a, b], [b, a]].filter(([from, on]) => lends[from] && unsaturated[on]);
    if (to.length) return to.some(([from]) => charge(from) < 0) ? "anion" : "lent";
    return unsaturated[a] && unsaturated[b] ? "both" : unsaturated[a] || unsaturated[b] ? "one" : "plain";
  };
  /** Whether an atom of a double bond has a pair lent to it by another than the bond's other atom, or draws one by its plus charge. */
  const lentTo = (a: number, b: number) => charge(a) > 0 || charge(b) > 0 || near[a].some((e) => e.to !== b && e.order === 1 && lends[e.to]) || near[b].some((e) => e.to !== a && e.order === 1 && lends[e.to]);

  /** Whether two atoms could have a triple bond: each with one neighbour more at most; a carbon with an oxygen, by itself. */
  const couldBeTriple = (a: number, b: number) => [[a, b], [b, a]].every(([i, to]) => near[i].length <= (atoms[i].el === "O" || atoms[to].el === "O" ? 1 : 2));

  let told = 0;
  const off = bonds
    .flatMap(({ a, b, order }, bond): LengthOff[] => {
      const usual = USUAL[[atoms[a].el, atoms[b].el].sort().join(" ")];
      if (!usual || !(order === 1 || many(order))) return [];
      told++;
      const length = Math.hypot(atoms[a].x - atoms[b].x, atoms[a].y - atoms[b].y, atoms[a].z - atoms[b].z);
      const [least, most] = rangeOf(usual, order, { single: beside(a, b), lentTo: lentTo(a, b), run: inLine[a] || inLine[b] });
      const off = Math.max(least - length, length - most);
      if (off <= 0) return [];
      const given: Told = order === AROMATIC ? 1.5 : (order as Told);
      const [single, double, triple = 0] = usual;
      const far = (o: Told) => Math.abs({ 1: single, 1.5: double + AROMATIC_AT * (single - double), 2: double, 3: triple }[o] - length);
      const fits = ORDERS.filter((o) => o !== given).reduce((p, q) => (far(q) < far(p) ? q : p));
      const plain = given === 2 && far(3) < far(2) && couldBeTriple(a, b);
      return [{ bond, off, ...(plain ? { plain } : {}), length, given, fits }];
    })
    .sort((p, q) => q.off - p.off || p.bond - q.bond);
  return { bonds: [...bonds], off, told };
}

/** How far off lengths must be to say that the molecule may be another compound, in angstroms: one bond by `one`, or two by `two`; a `plain` one, by any. */
export type Bound = { one: number; two: number };
export const LENGTHS_DISAGREE: Bound = { one: 0.1, two: 0.06 };

/** A ring whose lengths are another's: its atoms, in order round it; how many of its bonds disagree (`off`); the order all its bonds are given, and the one that all which disagree fit - null, where they are several. */
export type RingOff = { atoms: number[]; off: number; given: Told | null; fits: Told | null };
/** Lengths that disagree with their orders: the bonds, the farthest off first; the rings that do as a whole; and whether most of the molecule's bonds do. */
export type Disagreement = { bonds: LengthOff[]; rings: RingOff[]; most: boolean };

/** What of a molecule's lengths disagrees plainly with its orders; null, where nothing does. */
export function disagreement({ bonds, off, told }: Lengths, bound: Bound = LENGTHS_DISAGREE): Disagreement | null {
  const plain = off.filter((x) => x.plain || x.off >= bound.two);
  if (!plain.length || (plain.length === 1 && !plain[0].plain && plain[0].off < bound.one)) return null;
  return { bonds: plain, rings: ringsOff(bonds, plain), most: plain.length > 2 && plain.length * 2 > told };
}

/** The rings of five to seven atoms of whose bonds half or more disagree, three at least. */
function ringsOff(bonds: readonly Bond[], off: readonly LengthOff[]): RingOff[] {
  const atoms = bonds.reduce((n, b) => Math.max(n, b.a + 1, b.b + 1), 0);
  const at = new Map(bonds.map((b, k) => [b.a * atoms + b.b, k]));
  const by = new Map(off.map((x) => [x.bond, x]));
  const one = (all: readonly Told[]) => (new Set(all).size === 1 ? all[0] : null);
  return smallestRings(atoms, bonds.map((b) => [b.a, b.b] as const)).flatMap((ring): RingOff[] => {
    if (ring.length < 5 || ring.length > 7) return [];
    const round = ring.map((a, k) => {
      const b = ring[(k + 1) % ring.length];
      return (at.get(a * atoms + b) ?? at.get(b * atoms + a))!;
    });
    const disagreeing = round.flatMap((k) => by.get(k) ?? []);
    if (disagreeing.length < 3 || disagreeing.length * 2 < ring.length) return [];
    const order = (k: number): Told => (bonds[k].order === AROMATIC ? 1.5 : (bonds[k].order as Told));
    return [{ atoms: ring, off: disagreeing.length, given: one(round.map(order)), fits: one(disagreeing.map((x) => x.fits)) }];
  });
}
