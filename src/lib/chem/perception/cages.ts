/**
 * Bridged, a cage, a cage core: the one answer to each, which the layout, the stereo count, the CIP and the UI ask - no reader keeps a
 * test of its own. In a chemist's words:
 *
 * - Two rings are **bridged** where they share three atoms or more (rings.ts `sharesThreeAtoms`): norbornane's two five-membered rings
 *   share both bridgeheads and the one-atom bridge between them. Rings sharing one bond are fused, one atom spiro. Rings are bridged
 *   as a set where two of them are (`bridgedRings`): morphine's, paclitaxel's, a cage's.
 * - A ring system is a **cage** (`isCage`) where every ring is bridged to another (norbornane, camphor, tropane, quinuclidine,
 *   adamantane) or every atom is in two rings or more (a polyhedron: cubane), read from every smallest set of its rings
 *   (`smallestSets`), not only the one it was given; with no more than `CAGE_MOST_ATOMS` atoms, no ring of more than `CAGE_MOST_RING`,
 *   and no metal or star in it. A ring fused on a side as well (morphine's benzene ring, a steroid's rings) makes the system no cage; a
 *   fused system (decalin) or a spiro one is none.
 * - A **cage core** (`cageCore`) is the cage inside a ring system that is not one as a whole: its largest group of rings bridged one to
 *   another, where that group is a cage on its own (ibogaine's isoquinuclidine, tetrodotoxin's cage, morphine's bridged rings).
 * - A **cage's atoms** (`cageAtoms`), the stereo count's and the CIP's question: atoms joined to another by three paths that share no
 *   atom but their ends, each with one to `BRIDGE_MOST` atoms between - their configurations stand only one way to each other.
 *
 * The sizes, each named here once: `CAGE_MOST_ATOMS` and `CAGE_MOST_RING` for a cage, `WHOLE_SOLID_MOST_ATOMS` for a ring system the
 * layout sees as one whole solid where it will not lie flat, `BRIDGE_MOST` for a cage's atoms.
 */
import { drawnRoundMetal } from "./elements";
import { ringsAlike, sharesThreeAtoms, type Ring } from "./rings";

/** The most atoms a cage has (`isCage`): a ring system of more is drawn flat, or as a whole solid (`WHOLE_SOLID_MOST_ATOMS`), not as a cage. */
export const CAGE_MOST_ATOMS = 16;

/** The most atoms a ring of a cage has: a ring of nine or more is a macrocycle's, and no cage has one. */
export const CAGE_MOST_RING = 8;

/**
 * The most atoms a ring system has for the layout to draw it as one whole solid where it will not lie flat without a fault (rings
 * fused round a middle they close off, paeoniflorin's): one of more - a closed surface such as C60 - is seen through one face instead.
 */
export const WHOLE_SOLID_MOST_ATOMS = 20;

/**
 * The most atoms a cage's bridge has between its bridgeheads for their senses to be tied (`cageAtoms`, and the bridges alike of
 * stereo/units `bridgesAlike`): with four, in,out isomers begin
 * (bicyclo[4.4.1]undecane's, found in the chemistry check). That none is known with every bridge of three or fewer is the chemistry
 * check's memory, not a source read: a bound on the safe side - a cage past it is left to the search, never two compounds joined.
 */
export const BRIDGE_MOST = 3;

/** What these questions read of a structure: each atom's element, its rings (a smallest set, as atoms in order round each), and each atom's neighbours. */
export type RingsOf = { readonly el: readonly string[]; readonly rings: readonly number[][]; readonly neighbours: readonly (readonly number[])[] };

/** A ring system: its atoms, and its rings by their index in `RingsOf.rings`. */
export type SystemOf = { readonly atoms: readonly number[]; readonly rings: readonly number[] };

/** Whether two of these rings are bridged, sharing three atoms or more: a ring bridged across another, whatever their sizes. */
export function bridgedRings(rings: readonly Ring[]): boolean {
  return rings.some((r, j) => rings.some((q, k) => k > j && sharesThreeAtoms(q, r)));
}

/**
 * Whether rings of these atoms are of a size seen as one solid: at most `most` atoms, no ring of more than `CAGE_MOST_RING`, and none of
 * them a metal or a star (rings through a metal - a chelate, a diene bound to it - or round a star are drawn flat, or face-on to their
 * metal).
 */
export function solidSized(el: readonly string[], atoms: readonly number[], rings: readonly Ring[], most: number): boolean {
  if (atoms.length > most) return false;
  if (atoms.some((a) => el[a] === "*" || drawnRoundMetal.has(el[a]))) return false;
  return rings.every((r) => r.length <= CAGE_MOST_RING);
}

/**
 * Whether a ring system is a cage, drawn in perspective as the solid it is:
 * one whose rings are all bridged - each sharing three atoms or more with
 * another, so that none is a ring fused flat on a side - as norbornane's,
 * tropane's, quinuclidine's and adamantane's are; or a polyhedron, every
 * atom in two rings or more (cubane). A system with a ring fused on a side
 * as well (morphine's benzene ring, artemisinin's cyclohexane) is drawn
 * flat, its bridge across it.
 *
 * Read from every smallest set of its rings (`smallestSets`), not only the
 * one the system was given, which of several as small going by the order
 * of the atoms: a cage only where each of them reads as one - a set that
 * has a ring fused on a side shows the system is not all bridged.
 */
export function isCage(g: RingsOf, sys: SystemOf): boolean {
  if (sys.rings.length < 2) return false;
  if (!solidSized(g.el, sys.atoms, sys.rings.map((r) => g.rings[r]), CAGE_MOST_ATOMS)) return false;
  return smallestSets(g, sys).every((rings) => allBridged(sys.atoms, rings));
}

/** Rings all bridged, each sharing three atoms or more with another, or a polyhedron, every atom in two rings or more. */
function allBridged(atoms: readonly number[], rings: readonly Ring[]): boolean {
  const bridged = rings.every((r) => rings.some((q) => q !== r && sharesThreeAtoms(q, r)));
  return bridged || atoms.every((a) => rings.filter((r) => r.includes(a)).length >= 2);
}

/** At most this many smallest sets read for one system: one with more is read by its own set. */
const MOST_SETS = 64;

/**
 * Each system's smallest sets, once worked out: by the system, its rings those of the structure first asked - a structure given the
 * system's rings from another of its smallest sets (lib/layout/ringSets `withRingSet`) has the same sets.
 */
const setsOf = new WeakMap<SystemOf, number[][][]>();

/**
 * Every smallest set of a ring system's rings, each as its rings' atoms:
 * the system's own (`RingsOf.rings`) and each other as small - where
 * several sets are as small, which one the system was given goes by the
 * order of its atoms: quinuclidine has three six-membered cycles and any
 * two are a smallest set; paeoniflorin's six-membered ring is one of three.
 * Each other set takes, length by length, as many of the cycles that size
 * no sum of shorter rings gives (`ringsAlike`) as the system's own set has,
 * where they are independent of the shorter rings and of one another. A
 * ring of more than `CAGE_MOST_RING` atoms is kept as the system has it: no
 * cage has one.
 */
export function smallestSets(g: RingsOf, sys: SystemOf): number[][][] {
  const known = setsOf.get(sys);
  if (known) return known;
  const own = sys.rings.map((i) => g.rings[i]);
  const small = own.filter((r) => r.length <= CAGE_MOST_RING);
  const alike = small.length ? ringsAlike(small, g.neighbours) : [];
  let sets: number[][][] = [own];
  if (alike.length > small.length) {
    // (each cycle as the set of its bonds, over GF(2))
    const bondOf = new Map<string, number>();
    const vectorOf = (r: readonly number[]) => {
      let v = 0n;
      r.forEach((a, k) => {
        const b = r[(k + 1) % r.length];
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        if (!bondOf.has(key)) bondOf.set(key, bondOf.size);
        v ^= 1n << BigInt(bondOf.get(key)!);
      });
      return v;
    };
    const rank = (vs: readonly bigint[]) => {
      const basis: bigint[] = [];
      for (let v of vs) {
        for (const b of basis) if ((v ^ b) < v) v ^= b;
        if (!v) continue;
        basis.push(v);
        basis.sort((p, q) => (p > q ? -1 : p < q ? 1 : 0));
      }
      return basis.length;
    };
    const choose = <T,>(items: readonly T[], m: number): T[][] =>
      m === 0 ? [[]] : items.flatMap((x, k) => choose(items.slice(k + 1), m - 1).map((rest) => [x, ...rest]));
    const binomial = (k: number, m: number) => {
      let c = 1;
      for (let j = 0; j < m; j++) c = (c * (k - j)) / (j + 1);
      return c;
    };
    const lengths = [...new Set(small.map((r) => r.length))].sort((p, q) => p - q);
    const options: number[][][][] = [];
    let count = 1;
    for (const length of lengths) {
      const shorter = small.filter((r) => r.length < length).map(vectorOf);
      const wanted = small.filter((r) => r.length === length).length;
      const cycles = alike.filter((r) => r.length === length);
      if (binomial(cycles.length, wanted) > 4 * MOST_SETS) {
        count = Infinity;
        break;
      }
      const ways = choose(cycles, wanted).filter((pick) => rank([...shorter, ...pick.map(vectorOf)]) === shorter.length + wanted);
      options.push(ways);
      count *= ways.length;
    }
    if (count > 1 && count <= MOST_SETS) {
      const large = own.filter((r) => r.length > CAGE_MOST_RING);
      sets = options.reduce<number[][][]>((acc, ways) => acc.flatMap((set) => ways.map((pick) => [...set, ...pick])), [[]]).map((set) => [...set, ...large]);
    }
  }
  setsOf.set(sys, sets);
  return sets;
}

/**
 * The cage within a ring system that is not one as a whole: its rings
 * bridged to one another - each sharing three atoms or more with another,
 * as a cage's do - with rings fused to them on a side (ibogaine's
 * isoquinuclidine, fused to its indole by a seven-membered ring;
 * tetrodotoxin's cage, its guanidine ring fused to it). The largest such
 * set of rings, where it is a cage on its own; else none.
 *
 * Where the system has more than one smallest set of rings (`smallestSets`),
 * its cage is the atoms every set has in its cage - all the system's, in a
 * set that reads the whole as one - and the system's own rings within
 * them: ibogaine's seven-membered ring shares three atoms with one of the
 * isoquinuclidine's three six-membered cycles and is fused on a side of
 * the other two, so it is no part of the cage whichever two the system
 * was given.
 */
export function cageCore(g: RingsOf, sys: SystemOf): { atoms: number[]; rings: number[] } | null {
  const sets = smallestSets(g, sys);
  if (sets.length === 1) {
    const best = largestGroup(sys.rings, (i, j) => sharesThreeAtoms(g.rings[i], g.rings[j]));
    if (best.length < 2 || best.length === sys.rings.length) return null;
    const core = { rings: best, atoms: [...new Set(best.flatMap((i) => g.rings[i]))] };
    return isCage(g, core) ? core : null;
  }
  const cages: number[][] = [];
  for (const rings of sets) {
    const best = largestGroup(rings, sharesThreeAtoms);
    if (best.length < 2) return null;
    const atoms = [...new Set(best.flat())];
    if (!solidSized(g.el, atoms, best, CAGE_MOST_ATOMS) || !allBridged(atoms, best)) return null;
    cages.push(atoms);
  }
  const inside = new Set(cages[0].filter((a) => cages.every((c) => c.includes(a))));
  const rings = sys.rings.filter((i) => g.rings[i].every((a) => inside.has(a)));
  if (rings.length < 2 || rings.length === sys.rings.length) return null;
  const core = { rings, atoms: [...new Set(rings.flatMap((i) => g.rings[i]))] };
  return isCage(g, core) ? core : null;
}

/** The largest group of rings joined each to another by `joined`, the first of the largest in the order given. */
function largestGroup<T>(rings: readonly T[], joined: (p: T, q: T) => boolean): T[] {
  const seen = new Set<T>();
  let best: T[] = [];
  for (const start of rings) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (let k = 0; k < group.length; k++)
      for (const j of rings) {
        if (seen.has(j) || !joined(group[k], j)) continue;
        seen.add(j);
        group.push(j);
      }
    if (group.length > best.length) best = group;
  }
  return best;
}

/**
 * The atoms of `g` a cage holds: an atom joined to another by three paths that share no atom but their ends, each with
 * one to `BRIDGE_MOST` atoms between them - a bridgehead of norbornane, of camphor, of tropane, quinuclidine's N, every atom
 * of cubane and of adamantane's cage. A fused system's junction is none (its two junctions are bonded: a bond is no bridge - bicyclo[3.3.0]octane's, decalin's), nor a
 * bridgehead whose bridges are long enough to stand in or out (bicyclo[4.4.1]undecane's), whose senses are its own. Such an
 * atom's configuration is tied to the cage's other bridgehead's - turned alone it makes no structure - yet it is a real one,
 * which names cite (camphor's 1R,4R): the CIP labels it as its rules give, whatever identity's turning says (the chemistry
 * check's ruling). The stereo count asks it too (lib/chem/isomers): a cage's centre left open with no tie to follow is not counted.
 */
export function cageAtoms(g: { readonly atoms: readonly unknown[]; readonly bonds: readonly { readonly a: number; readonly b: number }[] }): Set<number> {
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const out = new Set<number>();
  // (three paths sharing no atom between)
  const apart = (p: readonly number[], q: readonly number[]) => !p.some((x) => q.includes(x));
  for (let a = 0; a < g.atoms.length; a++) {
    // (three paths need three bonds)
    if (around[a].length < 3) continue;
    // (every path out of `a` of up to BRIDGE_MOST + 1 bonds, by the atom it ends at: its atoms between)
    const paths = new Map<number, number[][]>();
    const walk = (at: number, between: number[]) => {
      for (const n of around[at]) {
        if (n === a || between.includes(n)) continue;
        // (a bond straight to it is no bridge: a fused system's junctions are bonded, a cage's bridgeheads are not - found in review)
        if (between.length) paths.set(n, [...(paths.get(n) ?? []), between]);
        if (between.length < BRIDGE_MOST) walk(n, [...between, n]);
      }
    };
    walk(a, []);
    let found = false;
    for (const ps of paths.values()) {
      for (let i = 0; i < ps.length && !found; i++)
        for (let j = i + 1; j < ps.length && !found; j++) {
          if (!apart(ps[i], ps[j])) continue;
          for (let k = j + 1; k < ps.length && !found; k++) if (apart(ps[i], ps[k]) && apart(ps[j], ps[k])) found = true;
        }
      if (found) break;
    }
    if (found) out.add(a);
  }
  return out;
}
