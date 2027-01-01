/**
 * What is worked out of a graph once and asked for by many (foundation part 1, design 3.2): each atom's neighbours and bonds, the bond
 * between two atoms, and the connected pieces. Kept per graph object in a WeakMap and made on first use, as `canonical.ts` keeps its classes
 * per input: two equal graphs that are different objects each have their own; the same object asked twice is given the same arrays.
 * The rings: a smallest set of them, each atom's, each bond's, the size of the smallest ring through a bond or an atom, and the ring systems (rings
 * sharing an atom) and fused sets (rings sharing a bond) - worked out on first use, from the graph's distinct bonds (`distinctEdges`). Every ring
 * of one ring system (`everyRing`): worked out for that system on its first asking, not with the rest - in a large ring the walk is long. Its
 * families of rings (`ringFamilies`), where a macrocycle through para rings is one: on their first asking too, with no such walk. The
 * sugar units and chains (`sugars`): worked out from the rings on their first asking, not with them. The acyl carbons (`acyls`): worked out
 * on their first asking, each one's ring asked only when it is. The residues of a peptide (`residues`): worked out from the acyl carbons on
 * their first asking. The steroid skeletons (`steroids`): worked out from the ring systems on their first asking.
 */
import type { ChemGraph } from "./graph";
import { distinctEdges, ringSystemsOf, fusedSetsOf, ringsAlike, SMALL_RING, smallestRings, type Ring } from "./rings";
import { ringFamilies } from "./ringFamilies";
import { sugarsOf, type Sugars } from "./sugars";
import { acylsOf, type Acyls } from "./acyls";
import { residuesOf, type Residues } from "./residues";
import { steroidsOf, type Steroid } from "./steroids";

export type Facts = {
  /** Each atom's neighbours, in the order of its bonds - a bond to itself, to an atom the graph does not have, or to an atom already bonded to it, counted once, by its first bond. */
  readonly around: readonly (readonly number[])[];
  /** Each atom's bonds, by their index in the graph's bonds, in the same order. */
  readonly bondsAt: readonly (readonly number[])[];
  /** The index of the bond between two atoms, the first the graph has between them; -1 for none. */
  bondBetween(a: number, b: number): number;
  /**
   * The connected pieces as atom lists, found from atom 0 up and each walked out from its first atom: an ion's, a molecule's. A star
   * with a `pi` is in one piece with the atoms of its pi system.
   */
  readonly pieces: readonly (readonly number[])[];
  /** A smallest set of rings (`smallestRings`): atoms in order round each, the smallest first. */
  readonly rings: readonly Ring[];
  /** Each atom's rings, by their index in `rings`. */
  readonly ringsAt: readonly (readonly number[])[];
  /** Whether each bond, by its index in the graph's bonds, is a bond of a ring (a bond to itself, or to no atom, is not). */
  readonly inRing: readonly boolean[];
  /** The size of the smallest ring through a bond, by its index in the graph's bonds: 0 where it is in none. A smallest set holds one of that size for every bond (rings.ts). */
  sizeThrough(bond: number): number;
  /**
   * Whether a bond, by its index in the graph's bonds, is in a ring of fewer than `n` atoms - its smallest ring under `n`: false where it is
   * in none (`sizeThrough` is 0 there, which is no ring of any size). The question a double bond's cis or trans and a drawn axis ask.
   */
  inRingSmallerThan(bond: number, n: number): boolean;
  /** The size of the smallest ring through an atom: 0 where it is in none. */
  sizeAt(atom: number): number;
  /** The ring systems: rings sharing an atom, each with its atoms and its rings by index, in the order of their first rings. */
  readonly ringSystems: readonly { atoms: number[]; rings: number[] }[];
  /** The fused sets: rings sharing a bond, each as the indices of its rings. */
  readonly fusedSets: readonly (readonly number[])[];
  /** The sugar units, the chains they make, each chain's reducing end and whether it is free (./sugars). */
  readonly sugars: Sugars;
  /** The acyl carbons, each with its kind - an ester, an amide, a ketone... - by the carbon (./acyls). */
  readonly acyls: Acyls;
  /** The residues of a peptide - each alpha carbon's N, carbonyl carbon and side chain, and the residues joined to it - by the alpha carbon (./residues). */
  readonly residues: Residues;
  /** The steroid skeletons, each numbered as the steroid rules number it, with its C-18 and C-19 (./steroids). */
  readonly steroids: readonly Steroid[];
  /**
   * Every ring of a ring system, by its index in `ringSystems`: its rings of the smallest set and every other ring as small that no sum of
   * shorter rings gives (`ringsAlike`) - the same rings whatever the order of the atoms, each from its lowest atom. All four chairs of
   * adamantane, where a smallest set holds three. Empty for no such system.
   */
  everyRing(system: number): readonly Ring[];
  /** The families of rings of a ring system, by its index in `ringSystems` (./ringFamilies): each one's atoms. Empty for no such system. */
  ringFamilies(system: number): readonly (readonly number[])[];
};

/** A pair of atoms as one key, the lower first. */
const keyOf = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);

/**
 * The smallest ring a double bond can be in and have a cis or trans to state: eight atoms - one in a ring of seven or fewer is held cis. What
 * the reader of a drawing, the layout's open double bonds and the CIP each ask of `inRingSmallerThan`.
 */
export const OPEN_RING = SMALL_RING + 1;

const made = new WeakMap<ChemGraph, Facts>();

/** The facts of a graph: made on first asking, kept with the graph. */
export function factsOf(g: ChemGraph): Facts {
  const had = made.get(g);
  if (had) return had;
  const n = g.atoms.length;
  const around: number[][] = Array.from({ length: n }, () => []);
  const bondsAt: number[][] = Array.from({ length: n }, () => []);
  const between = new Map<string, number>();
  g.bonds.forEach(({ a, b }, i) => {
    if (a === b || a < 0 || b < 0 || a >= n || b >= n || between.has(keyOf(a, b))) return;
    around[a].push(b);
    around[b].push(a);
    bondsAt[a].push(i);
    bondsAt[b].push(i);
    between.set(keyOf(a, b), i);
  });
  // (made on first use: the pieces and the rings wait until they are asked for)
  let pieces: number[][] | undefined;
  type Rings = { rings: Ring[]; at: number[][]; bondSize: Map<string, number>; atomSize: number[]; inRing: boolean[]; systems: { atoms: number[]; rings: number[] }[]; fused: number[][] };
  let ringsMade: Rings | undefined;
  const ringed = (): Rings =>
    (ringsMade ??= ringsOfGraph(g, n));
  let sugarsMade: Sugars | undefined;
  let acylsMade: Acyls | undefined;
  let residuesMade: Residues | undefined;
  let steroidsMade: Steroid[] | undefined;
  const everyMade = new Map<number, Ring[]>();
  const familiesMade = new Map<number, number[][]>();
  const facts: Facts = {
    around,
    bondsAt,
    bondBetween: (a, b) => between.get(keyOf(a, b)) ?? -1,
    get pieces() {
      return (pieces ??= piecesOf(g, around));
    },
    get rings() {
      return ringed().rings;
    },
    get ringsAt() {
      return ringed().at;
    },
    get inRing() {
      return ringed().inRing;
    },
    sizeThrough: (bond) => {
      const b = g.bonds[bond];
      return b ? (ringed().bondSize.get(keyOf(b.a, b.b)) ?? 0) : 0;
    },
    inRingSmallerThan: (bond, n) => {
      const size = facts.sizeThrough(bond);
      return size > 0 && size < n;
    },
    sizeAt: (atom) => ringed().atomSize[atom] ?? 0,
    get ringSystems() {
      return ringed().systems;
    },
    get fusedSets() {
      return ringed().fused;
    },
    get sugars() {
      return (sugarsMade ??= sugarsOf(g, facts));
    },
    get acyls() {
      return (acylsMade ??= acylsOf(g, facts));
    },
    get residues() {
      return (residuesMade ??= residuesOf(g, facts));
    },
    get steroids() {
      return (steroidsMade ??= steroidsOf(g, facts));
    },
    everyRing: (system) => {
      const had = everyMade.get(system);
      if (had) return had;
      const { rings, systems } = ringed();
      const every = systems[system] ? ringsAlike(systems[system].rings.map((i) => rings[i]), around) : [];
      everyMade.set(system, every);
      return every;
    },
    ringFamilies: (system) => {
      const had = familiesMade.get(system);
      if (had) return had;
      const { rings, systems } = ringed();
      const families = systems[system] ? ringFamilies(systems[system].rings.map((i) => rings[i]), around) : [];
      familiesMade.set(system, families);
      return families;
    },
  };
  made.set(g, facts);
  return facts;
}

function piecesOf(g: ChemGraph, around: readonly (readonly number[])[]): number[][] {
  const n = g.atoms.length;
  // (a pi system's atoms and its star are one piece: the star reaches them, and each reaches its star)
  const pi: number[][] = Array.from({ length: n }, () => []);
  g.atoms.forEach((a, star) => {
    for (const p of a.pi ?? []) {
      if (p < 0 || p >= n || p === star) continue;
      pi[star].push(p);
      pi[p].push(star);
    }
  });
  const out: number[][] = [];
  const seen = new Array<boolean>(n).fill(false);
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const piece = [s];
    seen[s] = true;
    for (let h = 0; h < piece.length; h++) {
      for (const b of [...around[piece[h]], ...pi[piece[h]]]) {
        if (!seen[b]) {
          seen[b] = true;
          piece.push(b);
        }
      }
    }
    out.push(piece);
  }
  return out;
}

function ringsOfGraph(g: ChemGraph, n: number) {
  const { edges } = distinctEdges(g);
  const rings = smallestRings(n, edges);
  const at: number[][] = Array.from({ length: n }, () => []);
  rings.forEach((r, i) => r.forEach((a) => at[a].push(i)));
  const bondSize = new Map<string, number>();
  const atomSize = new Array<number>(n).fill(0);
  for (const r of rings) {
    r.forEach((a, k) => {
      const key = keyOf(a, r[(k + 1) % r.length]);
      const was = bondSize.get(key);
      if (was == null || r.length < was) bondSize.set(key, r.length);
      if (!atomSize[a] || r.length < atomSize[a]) atomSize[a] = r.length;
    });
  }
  const inRing = g.bonds.map((b) => bondSize.has(keyOf(b.a, b.b)) && b.a !== b.b);
  return { rings, at, bondSize, atomSize, inRing, systems: ringSystemsOf(n, rings), fused: fusedSetsOf(rings) };
}

const without = new WeakMap<ChemGraph, Map<(el: string) => boolean, Facts>>();

/**
 * The facts of the graph with its metals taken out, atoms and bond indices kept: the bonds to a metal are gone, so no ring runs through one, and
 * what is bonded to nothing else stands alone. Memoised beside the first. `isMetal` is the caller's until the metals are one list.
 */
export function factsWithoutMetals(g: ChemGraph, isMetal: (el: string) => boolean): Facts {
  const per = without.get(g) ?? without.set(g, new Map()).get(g)!;
  const had = per.get(isMetal);
  if (had) return had;
  const metal = g.atoms.map((a) => isMetal(a.el));
  const kept: ChemGraph = { atoms: g.atoms, bonds: g.bonds.map((b) => (metal[b.a] || metal[b.b] ? { ...b, a: b.a, b: b.a } : b)) };
  const facts = factsOf(kept);
  per.set(isMetal, facts);
  return facts;
}
