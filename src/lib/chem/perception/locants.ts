/**
 * A molecule's atoms numbered as IUPAC numbers the parent of its name, as far as rules without a name reach (foundation part 16, level 1:
 * the skeleton's own numbering). The 2013 recommendations, cited by rule number: P-14.3.5 (the lowest locants), P-14.4 (the order in which
 * features take them), P-22.2 (one ring with heteroatoms), P-29.2 (a substituent's free valence), P-31.1.4 (multiple bonds), P-44.1 to
 * P-44.4 (the parent), P-45.2 (still tied).
 *
 * What it gives, for one connected molecule's heavy atoms:
 * - `order`: the atoms in the order 1 to N - the parent's atoms with plain-number locants at their numbers, its lettered and primed atoms
 *   after them, then each substituent whole, in the order of the parent's atoms they hang from (Meno's own convention: docs/ATOM-MAPPING.md,
 *   *IUPAC numbering*);
 * - `locant`: each parent atom's locant within its unit, as a base and an optional superscript - never one string;
 * - `shown`: what the drawing shows: a parent atom its locant, any other atom its place in `order`;
 * - `own`: the atoms a rule did not place, each with why.
 *
 * The core takes no symmetry search of its own (lib/chem/identity is outside it): the molecule's orbits come in with it, as do the CIP
 * descriptors where it has them. Without orbits every tie a rule cannot break is said (`own`), never guessed as a symmetry.
 */
import { leastLeft, mostPairs } from "./matching";
import { ELEMENTS } from "../elements";
import type { ChemAtom, ChemBond } from "./graph";
import { factsOf } from "./facts";
import { oxoBonding } from "./bondingNumber";
import { valencesAt } from "./hydrogens";
import { kekuleOrders, AROMATIC_BOND } from "./kekule";
import { eitherWay, leastDoubles } from "./leastDoubles";
import { LOCANT_PARENTS, type EntryLocant } from "./locantParents";
import { aboutLarge, orientations, type Numbered } from "./locantFusion";
import { vonBaeyer } from "./vonBaeyer";
import { MACROCYCLE, ringsAlike, sharesThreeAtoms } from "./rings";
import { CLASS, groupsOf, type Group } from "./locantGroups";
import { seniorByHands, stereoPlaces, type NuclideAt, type ParentFacts, type PlaceAt } from "./parentSeniority";

/** A locant as written: its base ("1", "4a", "2'") and a superscript where it has one (pyrene's 3a with a superscript 1). */
export type Locant = { base: string; sup?: string };

/** Why an atom's number is Meno's own and no rule's. */
export type OwnWhy = "needs the name" | "not built" | "over the budget";

export type LocantAtom = ChemAtom & { isotope?: number };

type Descriptors = { atoms?: ReadonlyMap<number, string>; bonds?: ReadonlyMap<number, string> };

export type LocantsInput = {
  /** Like rings joined in a row are not one parent: each has a name of its own, as in 2-(piperidin-2-yl)pyridine. */
  apart?: boolean;
  atoms: readonly LocantAtom[];
  bonds: readonly ChemBond[];
  /**
   * Each atom's orbit under the molecule's symmetry - of its aromatic form, its configuration kept (lib/chem/identity `symmetryOrbits`):
   * two atoms in one orbit have the same number. Left out, no tie is taken for a symmetry.
   */
  orbits?: readonly number[];
  /** Each atom's CIP descriptor where it has one (R, S, r, s), and each double bond's by its index (E, Z): P-14.4 (j). */
  descriptors?: Descriptors;
  /** The same, worked out only where like parents are left to choose among (P-44.4.1.12): for the page, whose numbers ask no other rule of them. */
  descriptorsAsked?: () => Descriptors;
  /** The nuclides at each atom, its own and its hydrogens', of a structure whose atoms are given without them: a name says them apart. */
  nuclides?: ReadonlyMap<number, readonly { el: string; mass: number }[]>;
  /** The work tied parents may take (`TIED_PARENTS_BUDGET`, the default): a test sets it lower to reach the guard without the wait. */
  tiedParentsBudget?: number;
};

export type Locants = {
  order: number[];
  locant: (Locant | null)[];
  shown: Locant[];
  own: { atom: number; why: OwnWhy }[];
};

/** Each element's atomic number, by its symbol. */
const ATOMIC_NUMBER = new Map(ELEMENTS.map((e) => [e.symbol, e.number]));

/** The order of the heteroatoms for numbering (P-14.4, P-22.2.3.2): earlier is more senior. */
const NUMBERING_SENIORITY = ["F", "Cl", "Br", "I", "O", "S", "Se", "Te", "N", "P", "As", "Sb", "Bi", "Si", "Ge", "Sn", "Pb", "B", "Al", "Ga", "In", "Tl"];
/** The order of the heteroatoms for a ring system's seniority (P-44.2.1 (c)): N first, then as for numbering. */
const RING_SENIORITY = ["N", "F", "Cl", "Br", "I", "O", "S", "Se", "Te", "P", "As", "Sb", "Bi", "Si", "Ge", "Sn", "Pb", "B", "Al", "Ga", "In", "Tl"];
/** The order of P-44.2.1 (g): N after Te. */
const RING_COUNT_SENIORITY = NUMBERING_SENIORITY;
/** P-44.1.2: the element a parent is chosen by, earliest first (carbon last). */
export const PARENT_ELEMENTS = ["N", "P", "As", "Sb", "Bi", "Si", "Ge", "Sn", "Pb", "B", "Al", "Ga", "In", "Tl", "O", "S", "Se", "Te", "C"];
/** Of those, the ones an acyclic atom counts for (P-44.1.2; N only in an N-N chain: class 21). */
const ACYCLIC_PARENT = new Set(["P", "As", "Sb", "Bi", "Si", "Ge", "Sn", "Pb", "B", "Al", "Ga", "In", "Tl"]);
/** Elements that never hold a ring double bond (K2): their ring bonds use all they have. */
const NEVER_DOUBLE = new Set(["O", "S", "Se", "Te"]);

const rank = (list: readonly string[], el: string) => {
  const k = list.indexOf(el);
  return k < 0 ? list.length : k;
};

/** A locant's place in the order of P-14.3.5: its number, then its letter (4 before 4a before 5), then its primes, then its superscript. */
type Key = readonly number[];

const compareKeys = (p: Key, q: Key): number => {
  for (let k = 0; k < Math.max(p.length, q.length); k++) {
    const d = (p[k] ?? -1) - (q[k] ?? -1);
    if (d) return d;
  }
  return 0;
};

/** Two sets of locants compared term by term, each sorted; the first point of difference decides (P-14.3.5). Negative where `p` is lower. */
function compareSets(p: readonly Key[], q: readonly Key[]): number {
  const a = [...p].sort(compareKeys);
  const b = [...q].sort(compareKeys);
  for (let k = 0; k < Math.min(a.length, b.length); k++) {
    const d = compareKeys(a[k], b[k]);
    if (d) return d;
  }
  return a.length - b.length;
}

/** A plain locant. */
const plain = (n: number): { key: Key; locant: Locant } => ({ key: [n], locant: { base: String(n) } });

/** One way of numbering a unit: its atoms in order, each with its locant and the key it is compared by. */
type Candidate = { atoms: number[]; keys: Key[]; locants: Locant[]; spiro?: readonly SpiroPart[]; bridge?: BridgedPart };

/** A unit of the molecule (A2): a ring system, a carbon chain, or one acyclic atom that is not carbon. */
type Unit = { kind: "ring" | "chain" | "atom" | "assembly"; atoms: number[]; ringSystem?: number; systems?: number[]; parts?: number[][] };

/** A ring or ring system of a spiro name, by `namingOf`'s caller: its word, and whether it is named with all the double bonds it can have. */
/** `replaced`: named as a hydrocarbon, its other atoms said before the whole (P-24.5.2). */
export type PartWord = { word: string; mancude: boolean; sure: boolean; replaced?: true };
/** One of the two parts of a spiro system, its atoms in the order of their places; `on` is the spiro atom's place in it, without primes. */
export type SpiroPart = PartWord & { atoms: readonly number[]; on: string };
/** What names a part by its atoms in the order of their places, or null where it has no name here. */
type WordOf = (atoms: readonly number[], locants: readonly string[]) => PartWord | null;

/** A ring system numbered alone: no ways where it is fused and not numbered here; `sizes`: of its rings; `open`: as in `SystemNumbering`. */
export type SystemAlone = { ways: readonly { atoms: readonly number[]; locants: readonly string[] }[]; sizes: readonly number[]; open: boolean };
/** A fused system with a bridge (P-25.4): its word, and the atoms of the fused system (`of`), which has all the double bonds it can have. */
export type BridgedPart = { word: string; of: readonly number[] };
/** `ways`: each a numbering of the fused system and the atoms of the bridge in the order of their numbers, which go on from its highest (P-25.4.4). */
export type BridgedSystem = BridgedPart & { /** `of`: the system under the bridge, where either of two rows alike can be the bridge not the same atoms in each way. */ ways: readonly { way: SystemAlone["ways"][number]; bridge: readonly number[]; of: readonly number[] }[]; sure: boolean };
/** `locants`: of the atoms, in their order. */
type FusedName = (atoms: readonly number[], locants: readonly string[]) => boolean;
type BridgedOf = (atoms: readonly number[], number: (atoms: readonly number[]) => SystemAlone | null) => BridgedSystem | null;

type Ctx = {
  input: LocantsInput;
  /** Names alone: a fused system with a bridge, where it has a name as one. */
  bridged?: BridgedOf;
  /** Names alone: the word of a part of a spiro system, whose order is that of the words (P-24.5.1). */
  word?: WordOf;
  /** Names alone: whether a fused system so numbered has a name as one; where it has none, von Baeyer's descriptor says its rings. */
  fusedName?: FusedName;
  /** Fused systems without a row are laid out to be numbered: for names, not for the numbers on the page. */
  laid?: boolean;
  heavy: boolean[];
  around: number[][];
  bondIndex: (a: number, b: number) => number;
  orders: number[];
  inRing: boolean[];
  systemOf: number[];
  systems: readonly { atoms: number[]; rings: number[] }[];
  rings: readonly (readonly number[])[];
  /** Level 2: the principal characteristic groups (locantGroups), each held by a parent where it sits (`heldIn`). */
  principal?: readonly Group[];
  /** Level 2: every characteristic group found, principal or not. */
  groups?: readonly Group[];
  /** Level 3: the parents no rule without a name told apart (`tiedParents`, or one multiplied), the first of them the one taken. */
  tied?: readonly Unit[];
  /** Level 3: some of the tied parents are alike, which the rules would multiply (P-15.3.3.2.1). */
  someAlike?: boolean;
  /** Level 3: by another reading of P-44.4.1.11 or P-44.4.1.12 another parent is the senior one. */
  parentOpen?: boolean;
  /** Each heavy atom's hydrogens of a given mass number (2H, 3H), the heaviest: 0 where it has none. */
  labelledH: number[];
  /** The bonds an aromatic ring may have single or double (`eitherWay`), once they are asked for. */
  either?: ReadonlySet<string>;
};

/** The facts of the ring system that an atom is in, by which one is senior to another (P-44.2.1 (a) to (g)), the lower first; null for an atom outside rings. */
export function ringFactsOf(input: LocantsInput): (atom: number) => number[] | null {
  const c = contextOf(input);
  return (a) => (c.systemOf[a] < 0 ? null : ringFacts(c, c.systems[c.systemOf[a]]));
}

function contextOf(input: LocantsInput): Ctx {
  const f = factsOf(input);
  const heavy = input.atoms.map((a) => a.el !== "H");
  const around = f.around.map((ns, i) => (heavy[i] ? ns.filter((j) => heavy[j]) : []));
  // (aromatic bonds given as one Kekule form: saturation is read on single and double bonds)
  const orders = input.bonds.some((b) => b.order === AROMATIC_BOND)
    ? kekuleOrders(
        input.atoms,
        input.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order })),
      )
    : input.bonds.map((b) => b.order);
  const systemOf = input.atoms.map(() => -1);
  f.ringSystems.forEach((s, k) => s.atoms.forEach((i) => (systemOf[i] = k)));
  const inRing = input.atoms.map((_, i) => systemOf[i] >= 0);
  const labelledH = input.atoms.map((_, i) => (heavy[i] ? Math.max(0, ...f.around[i].filter((j) => !heavy[j]).map((j) => input.atoms[j].isotope ?? 0)) : 0));
  return { input, heavy, around, bondIndex: (a, b) => f.bondBetween(a, b), orders, inRing, systemOf, systems: f.ringSystems, rings: f.rings, labelledH };
}

/** A charge drawn inside a neutral group - a nitro's, an azide's, a diazo's, an isocyanide's - which is no charged group (B7). */
function neutralInside(c: Ctx, i: number): boolean {
  const q = c.input.atoms[i].charge ?? 0;
  // (an opposite charge on a neighbour: the pair is one neutral group)
  return c.around[i].some((j) => (c.input.atoms[j].charge ?? 0) === -q);
}

/** An atom's hydrogens: as given, else its element's valence less its bonds (Kekule orders). */
function hydrogensAt(c: Ctx, i: number): number {
  const a = c.input.atoms[i];
  if (a.hs != null) return a.hs;
  const used = c.input.bonds.reduce((t, b, k) => (b.a === i || b.b === i ? t + c.orders[k] : t), 0);
  const v = valencesAt(a.el, a.charge ?? 0)[0] ?? 0;
  return Math.max(0, v - used);
}

const orderOf = (c: Ctx, a: number, b: number) => {
  const k = c.bondIndex(a, b);
  return k < 0 ? 0 : c.orders[k];
};

// ---------------------------------------------------------------- the units' own numberings (A4)

/** A ring's atoms in order round it, from a start, either way: the ring's candidates (A4.1). */
function ringCandidates(ring: readonly number[]): Candidate[] {
  const out: Candidate[] = [];
  const n = ring.length;
  for (let s = 0; s < n; s++) {
    for (const dir of [1, -1]) {
      const atoms = Array.from({ length: n }, (_, k) => ring[(s + dir * k + n * 2) % n]);
      out.push({ atoms, keys: atoms.map((_, k) => plain(k + 1).key), locants: atoms.map((_, k) => plain(k + 1).locant) });
    }
  }
  return out;
}

/** A chain's two candidates, one from each end (A4.8). */
function chainCandidates(chain: readonly number[]): Candidate[] {
  const one = (atoms: number[]): Candidate => ({ atoms, keys: atoms.map((_, k) => plain(k + 1).key), locants: atoms.map((_, k) => plain(k + 1).locant) });
  return chain.length === 1 ? [one([...chain])] : [one([...chain]), one([...chain].reverse())];
}

/** Those of `cands` whose `score` is least (compared by `cmp`), all of them where every one ties. */
function keepLeast<T, C = Candidate>(cands: C[], score: (c: C) => T, cmp: (p: T, q: T) => number): C[] {
  if (cands.length < 2) return cands;
  const scored = cands.map((c) => ({ c, s: score(c) }));
  let best = scored[0].s;
  for (const x of scored) if (cmp(x.s, best) < 0) best = x.s;
  return scored.filter((x) => cmp(x.s, best) === 0).map((x) => x.c);
}

const keyIn = (c: Candidate) => {
  const m = new Map<number, Key>();
  c.atoms.forEach((a, k) => m.set(a, c.keys[k]));
  return m;
};

/** One ring with heteroatoms (P-22.2.2.1.3, P-22.2.3.2): 1 to the senior heteroatom, then all as a set, then by seniority (A4.2). */
function heteroRingRules(c: Ctx, cands: Candidate[]): Candidate[] {
  const el = (a: number) => c.input.atoms[a].el;
  const hetero = cands[0].atoms.filter((a) => el(a) !== "C");
  if (!hetero.length) return cands;
  const senior = Math.min(...hetero.map((a) => rank(NUMBERING_SENIORITY, el(a))));
  let left = cands.filter((cd) => rank(NUMBERING_SENIORITY, el(cd.atoms[0])) === senior && el(cd.atoms[0]) !== "C");
  if (!left.length) left = cands;
  left = keepLeast(left, (cd) => { const k = keyIn(cd); return hetero.map((a) => k.get(a)!); }, compareSets);
  return bySeniorityOrder(c, left, hetero);
}

/** The lower locants to the more senior heteroatoms, element by element (P-22.2.3.2, P-25.3.3.1.2 (b), P-23.3.2.2). */
function bySeniorityOrder(c: Ctx, cands: Candidate[], hetero: readonly number[]): Candidate[] {
  const els = [...new Set(hetero.map((a) => c.input.atoms[a].el))].sort((p, q) => rank(NUMBERING_SENIORITY, p) - rank(NUMBERING_SENIORITY, q));
  let left = cands;
  for (const e of els) {
    const of = hetero.filter((a) => c.input.atoms[a].el === e);
    left = keepLeast(left, (cd) => { const k = keyIn(cd); return of.map((a) => k.get(a)!); }, compareSets);
  }
  return left;
}

// ---------------------------------------------------------------- fused systems (A4.4, A4.5)

/** A lettered or interior locant's key (P-14.3.5): its number, its letter (a 1, b 2, ...), no primes, its superscript. */
function keyOfText(base: string, sup?: string): Key {
  const m = /^(\d+)([a-z]?)$/.exec(base)!;
  return [Number(m[1]), m[2] ? m[2].charCodeAt(0) - 96 : 0, 0, sup ? Number(sup) : 0];
}

/**
 * Two rings sharing one bond, each of five or more atoms (A4.4; P-25.3.3.1.1 with P-25.3.2.3): the four candidates - from a non-fusion atom
 * next to a fusion atom, round the edge away from it; a fusion carbon takes the number before it with a letter (4a), a fusion heteroatom
 * is numbered in its turn (indolizine's N4).
 */
function twoRingFused(c: Ctx, sys: { atoms: number[]; rings: number[] }): Candidate[] {
  if (sys.rings.length !== 2) return [];
  const [r, s] = sys.rings.map((k) => c.rings[k]);
  if (r.length < 5 || s.length < 5) return [];
  const shared = r.filter((a) => s.includes(a));
  if (shared.length !== 2 || c.bondIndex(shared[0], shared[1]) < 0) return [];
  // (the periphery: every atom of the system once, round its edge)
  const next = new Map<number, number[]>();
  for (const ring of [r, s]) {
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % ring.length];
      if (shared.includes(a) && shared.includes(b)) return;
      next.set(a, [...(next.get(a) ?? []), b]);
      next.set(b, [...(next.get(b) ?? []), a]);
    });
  }
  const out: Candidate[] = [];
  for (const f of shared) {
    for (const start of next.get(f)!) {
      const atoms = [start];
      let prev = f;
      while (atoms.length < sys.atoms.length) {
        const here = atoms[atoms.length - 1];
        const on = next.get(here)!.find((x) => x !== prev)!;
        prev = here;
        atoms.push(on);
      }
      let n = 0;
      let letter = 0;
      const locs = atoms.map((a) => {
        if (shared.includes(a) && c.input.atoms[a].el === "C") {
          letter++;
          return { base: `${n}${String.fromCharCode(96 + letter)}` };
        }
        n++;
        letter = 0;
        return { base: String(n) };
      });
      out.push({ atoms, locants: locs, keys: locs.map((l) => keyOfText(l.base)) });
    }
  }
  return out;
}

/**
 * Whether a ring system is named as von Baeyer names one (A4.3): every bridged system - two of its smallest rings sharing three atoms or
 * more - and a system of rings sharing bonds of which fewer than two have five members or more (P-52.2.4.1: bicyclo[4.2.0]octane). A
 * bridged system holding two rings of five or more that share exactly one bond is a bridged FUSED system in the text (P-25.4.1.1,
 * P-44.2.2.2): numbered von Baeyer's way here and said (`bridged fused`). Null for a fused or spiro system.
 */
function vonBaeyerKind(c: Ctx, sys: { atoms: number[]; rings: number[] }): "von Baeyer" | "bridged fused" | null {
  // (every small ring of the smallest sets there can be: which of twistane's six-membered rings are in one of them hangs on the order of its atoms)
  const own = sys.rings.map((k) => c.rings[k]);
  const rings = [...ringsAlike(own.filter((r) => r.length < MACROCYCLE), c.around), ...own.filter((r) => r.length >= MACROCYCLE)];
  let bridged = false;
  let fusedLarge = false;
  let sharesBond = false;
  for (let i = 0; i < rings.length; i++) {
    for (let j = i + 1; j < rings.length; j++) {
      const shared = rings[i].filter((a) => rings[j].includes(a));
      // (two atoms with no bond between them: a ring over the bridgeheads of another)
      if (sharesThreeAtoms(rings[i], rings[j]) || (shared.length === 2 && c.bondIndex(shared[0], shared[1]) < 0)) bridged = true;
      else if (shared.length === 2) {
        sharesBond = true;
        // (a bridge is of atoms, P-25.4.1.2: where a bond more holds the two together, as in twistane, no fused system is left without one)
        const both = new Set([...rings[i], ...rings[j]]);
        const bonds = [...both].reduce((n, a) => n + c.around[a].filter((b) => b > a && both.has(b)).length, 0);
        if (rings[i].length >= 5 && rings[j].length >= 5 && bonds === both.size + 1) fusedLarge = true;
      }
    }
  }
  // (how many, of a smallest set: their sizes are the same in every one, and cuneane has one of its two pentagons there)
  const large = own.filter((r) => r.length >= 5).length;
  if (bridged) return fusedLarge ? "bridged fused" : "von Baeyer";
  if (sharesBond && large < 2) return "von Baeyer";
  return null;
}

/** The rings of a spiro row whose way round can be either: each doubles the numberings to compare. A row with more is over the budget. */
const MOST_SPIRO_WAYS = 8;

/**
 * A spiro system whose every component is a single ring, its rings in a row (A4.6; P-24.2.1 to P-24.2.3): from a terminal ring - the
 * smaller - at an atom next to its spiro atom, round it, through the spiro atom, by the shorter way round each ring to the next spiro atom,
 * round the far terminal ring, and back the other way through the rest. Kept: the spiro atoms' locants as low as they can be
 * (P-24.2.2.1, P-24.2.3.1), then the descriptor's numbers in the order cited (P-24.2.2.2, P-24.2.3.2). Null where the system is no spiro
 * system of single rings in a row; empty where it is one of another shape (branched: not built).
 */
function spiroCandidates(c: Ctx, sys: { atoms: number[]; rings: number[] }): Candidate[] | "over the budget" | null {
  const rings = sys.rings.map((k) => c.rings[k]);
  if (rings.length < 2) return null;
  const meets = (r: readonly number[], q: readonly number[]) => r.filter((a) => q.includes(a));
  for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) if (meets(rings[i], rings[j]).length > 1) return null;
  // (the rings as a row: each meets at most two others, through one atom each)
  const links = rings.map((r, i) => rings.map((q, j) => (i !== j && meets(r, q).length === 1 ? j : -1)).filter((j) => j >= 0));
  if (links.some((l) => l.length > 2)) return [];
  const ends = links.map((l, i) => (l.length === 1 ? i : -1)).filter((i) => i >= 0);
  if (ends.length !== 2) return [];
  const row: number[] = [ends[0]];
  while (row.length < rings.length) row.push(links[row[row.length - 1]].find((j) => !row.includes(j))!);
  const out: Candidate[] = [];
  const sizes = [rings[row[0]].length, rings[row[row.length - 1]].length];
  for (const order of [row, [...row].reverse()]) {
    // (from the smaller terminal ring; from either where they are alike)
    if (rings[order[0]].length > rings[order[order.length - 1]].length && sizes[0] !== sizes[1]) continue;
    const spiroAt = order.slice(0, -1).map((r, k) => meets(rings[r], rings[order[k + 1]])[0]);
    // (each middle ring's way: the shorter arc there, the longer back; both tried where alike - and the first ring's start, either side)
    const even = (k: number) => {
      const r = rings[order[k]];
      return 2 * Math.abs(r.indexOf(spiroAt[k - 1]) - r.indexOf(spiroAt[k])) === r.length;
    };
    const either = order.flatMap((_, k) => (k === 0 || k === order.length - 1 || even(k) ? [k] : []));
    if (either.length > MOST_SPIRO_WAYS) return "over the budget";
    for (let mask = 0; mask < 1 << either.length; mask++) {
      const turned = (k: number) => (mask & (1 << either.indexOf(k))) !== 0;
      const atoms: number[] = [];
      const arc = (ring: readonly number[], from: number, to: number, dir: 1 | -1) => {
        const n = ring.length;
        const out2: number[] = [];
        // (from the atom after `from`, up to `to` and not it: all the way round where the two are one)
        let k = (ring.indexOf(from) + dir + n) % n;
        while (ring[k] !== to) {
          out2.push(ring[k]);
          k = (k + dir + n) % n;
        }
        return out2;
      };
      const firstRing = rings[order[0]];
      const s0 = spiroAt[0];
      const dir0: 1 | -1 = turned(0) ? 1 : -1;
      // (round the first ring from the spiro atom's neighbour, all the way, to the spiro atom)
      atoms.push(...arc(firstRing, s0, s0, dir0), s0);
      const back: number[][] = [];
      for (let k = 1; k < order.length; k++) {
        const ring = rings[order[k]];
        const from = spiroAt[k - 1];
        if (k === order.length - 1) {
          const dir: 1 | -1 = turned(k) ? 1 : -1;
          atoms.push(...arc(ring, from, from, dir));
          break;
        }
        const to = spiroAt[k];
        const a1 = arc(ring, from, to, 1);
        const a2 = arc(ring, from, to, -1);
        const [short, long] = a1.length < a2.length ? [a1, a2] : a2.length < a1.length ? [a2, a1] : turned(k) ? [a1, a2] : [a2, a1];
        atoms.push(...short, to);
        back.push([...long].reverse());
      }
      for (let k = back.length - 1; k >= 0; k--) atoms.push(...back[k]);
      if (new Set(atoms).size !== sys.atoms.length || atoms.length !== sys.atoms.length) continue;
      out.push({ atoms, keys: atoms.map((_, k) => plain(k + 1).key), locants: atoms.map((_, k) => plain(k + 1).locant) });
    }
  }
  if (!out.length) return [];
  const spiroAtoms = sys.atoms.filter((a) => rings.filter((r) => r.includes(a)).length > 1);
  let left = keepLeast(out, (cd) => { const k = keyIn(cd); return spiroAtoms.map((a) => k.get(a)!); }, compareSets);
  // (the descriptor's numbers in the order cited: the runs of atoms between the spiro atoms, in the numbering's order)
  const runs = (cd: Candidate) => {
    const isSpiro = new Set(spiroAtoms);
    const r: number[] = [];
    let n = 0;
    for (const a of cd.atoms) {
      if (isSpiro.has(a)) {
        r.push(n);
        n = 0;
      } else n++;
    }
    r.push(n);
    return r;
  };
  left = keepLeast(left, runs, compareKeys);
  // (each candidate once)
  const seen = new Set<string>();
  return left.filter((cd) => {
    const k = cd.atoms.join(",");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The letters of a part's word and then its numbers, the order of the parts (P-24.5.1): the places of its heteroatoms as a set, [3,1] before [2,3] (P-24.5.3), then as they stand. */
function inWords(p: string, q: string): number {
  const [l, m] = [p, q].map((w) => w.replace(/[^a-z]/g, ""));
  const numbers = (w: string) => (w.match(/\d+/g) ?? []).map(Number);
  const asSets = (w: string) => numbers(w.replace(/\[[\d,]+\]/g, (set) => numbers(set).sort((i, j) => i - j).join()));
  return l < m ? -1 : l > m ? 1 : compareKeys(asSets(p), asSets(q)) || compareKeys(numbers(p), numbers(q));
}

/**
 * Two rings or ring systems that share one atom, at least one of them fused or bridged (P-24.3, P-24.5.1): each numbered as it is alone, the
 * spiro atom as low as that allows; the second in the order of their words has primes, and of two alike the one with the higher number at
 * the spiro atom (P-24.3.3). A part whose other atoms are said before the whole is numbered as the hydrocarbon it is named as, the spiro atom low
 * and then those atoms, of both parts together (P-24.3.4, P-24.5.2, P-24.5.4). Null where the system is none; empty where a part has no numbers or no word.
 */
function spiroParts(c: Ctx, sys: { atoms: number[]; rings: number[] }, word: WordOf): { cands: Candidate[]; hold: number[]; open: boolean } | null {
  const inside = new Set(sys.atoms);
  const near = (a: number) => c.around[a].filter((b) => inside.has(b));
  const sides = (s: number): number[][] => {
    const left = new Set(sys.atoms.filter((a) => a !== s));
    const out: number[][] = [];
    for (const a of left) {
      const side = [a];
      left.delete(a);
      for (const x of side) for (const b of near(x)) if (left.delete(b)) side.push(b);
      out.push(side);
    }
    return out;
  };
  const found = sys.atoms.filter((a) => near(a).length === 4).map((s) => ({ s, parts: sides(s) })).filter((f) => f.parts.length > 1);
  if (!found.length || spiroCandidates(c, sys)) return null;
  const none = { cands: [], hold: [], open: false };
  if (found.length > 1 || found[0].parts.length > 2) return none;
  const { s } = found[0];
  let open = false;
  const numbered = found[0].parts.map((side) => {
    const atoms = [s, ...side];
    const bonds = c.input.bonds.flatMap((b, i) => (atoms.includes(b.a) && atoms.includes(b.b) ? [{ a: atoms.indexOf(b.a), b: atoms.indexOf(b.b), order: c.orders[i] }] : []));
    const number = (carbon: boolean): (Candidate & { said: PartWord })[] => {
      const own: Ctx = { ...contextOf({ atoms: atoms.map((a) => (carbon ? { ...c.input.atoms[a], el: "C" } : c.input.atoms[a])), bonds }), laid: true, fusedName: c.fusedName && ((of, locants) => c.fusedName!(of.map((a) => atoms[a]), locants)) };
      if (own.systems.length !== 1 || own.systems[0].atoms.length !== atoms.length) return [];
      const n = systemNumbering(own, 0);
      if (n.ownAll) return [];
      open = open || !!n.open;
      return keepLeast(n.cands, (cd) => [keyIn(cd).get(0)!], compareSets).flatMap((cd) => {
        const at = cd.atoms.map((a) => atoms[a]);
        const said = word(at, cd.locants.map(written));
        return said ? [{ ...cd, atoms: at, said }] : [];
      });
    };
    const found = number(false);
    return found.some((n) => n.said.replaced) ? number(true) : found;
  });
  if (numbered.some((n) => !n.length)) return none;
  const first = (n: (typeof numbered)[number]) => keyIn(n[0]).get(s)!;
  const [p, q] = numbered;
  const by = inWords(p[0].said.word, q[0].said.word) || compareKeys(first(p), first(q));
  const cands = (by < 0 ? [[p, q]] : by > 0 ? [[q, p]] : [[p, q], [q, p]]).flatMap(([one, two]) =>
    one.flatMap((x) =>
      two.map((y): Candidate => {
        const z = primed([y], 1)[0];
        const all = [...x.atoms.map((a, i) => ({ a, key: x.keys[i], locant: x.locants[i] })), ...z.atoms.flatMap((a, i) => (a === s ? [] : [{ a, key: z.keys[i], locant: z.locants[i] }]))].sort((i, j) => compareKeys(i.key, j.key));
        const part = (cd: typeof x): SpiroPart => ({ ...cd.said, atoms: cd.atoms, on: written(cd.locants[cd.atoms.indexOf(s)]) });
        return { atoms: all.map((i) => i.a), keys: all.map((i) => i.key), locants: all.map((i) => i.locant), spiro: [part(x), part(y)] };
      }),
    ),
  );
  const others = [p[0], q[0]].flatMap((x) => (x.said.replaced ? x.atoms.filter((a) => c.input.atoms[a].el !== "C") : []));
  const low = others.length ? bySeniorityOrder(c, keepLeast(cands, (cd) => { const key = keyIn(cd); return others.map((a) => key.get(a)!); }, compareSets), others) : cands;
  return { cands: low, hold: [p[0], q[0]].flatMap((x) => (x.said.mancude ? x.atoms : [])), open };
}

/** P-25.3.3.1.2 (a) to (d), on a fused system's candidates: heteroatoms as a set; by seniority; fusion carbons low; a fusion heteroatom low. */
function fusedRules(c: Ctx, cands: Candidate[], atoms: readonly number[]): Candidate[] {
  const hetero = atoms.filter((a) => c.input.atoms[a].el !== "C");
  let left = keepLeast(cands, (cd) => { const k = keyIn(cd); return hetero.map((a) => k.get(a)!); }, compareSets);
  left = bySeniorityOrder(c, left, hetero);
  // ((c) is a rule for the atoms at the edge; those inside have their locants after it, P-25.3.3.3.2)
  const fusion = (cd: Candidate) => cd.atoms.filter((_a, k) => !cd.locants[k].sup && /[a-z]/.test(cd.locants[k].base));
  const inside = (cd: Candidate) => cd.atoms.filter((_a, k) => cd.locants[k].sup);
  for (const those of [fusion, inside]) left = keepLeast(left, (cd) => { const k = keyIn(cd); return those(cd).map((a) => k.get(a)!); }, compareSets);
  return left;
}

/**
 * A fused system matched to an entry of the table (A4.5): its skeleton - atoms, elements, the system's bonds; saturation not looked at - the
 * entry's; each way the entry lies on it (each symmetry of the skeleton) a candidate.
 */
function tableCandidates(c: Ctx, atoms: readonly number[]): Candidate[] {
  const set = new Set(atoms);
  const nb = (a: number) => c.around[a].filter((b) => set.has(b));
  for (const e of LOCANT_PARENTS) {
    if (e.atoms.length !== atoms.length) continue;
    const label = (l: EntryLocant) => (l.sup ? `${l.base}^${l.sup}` : l.base);
    const index = new Map(e.atoms.map((l, k) => [label(l), k]));
    const peri = e.atoms.filter((l) => !l.sup).length;
    const adj: number[][] = e.atoms.map(() => []);
    const link = (p: number, q: number) => {
      adj[p].push(q);
      adj[q].push(p);
    };
    for (let k = 0; k < peri; k++) link(k, (k + 1) % peri);
    for (const [p, q] of e.across) link(index.get(p)!, index.get(q)!);
    const el = (k: number) => e.atoms[k].el ?? "C";
    // (the system's atoms by element and degree: a quick refusal before the search)
    const sig = (xs: string[]) => xs.sort().join(",");
    if (sig(e.atoms.map((_, k) => `${el(k)}${adj[k].length}`)) !== sig(atoms.map((a) => `${c.input.atoms[a].el}${nb(a).length}`))) continue;
    const found: number[][] = [];
    const map: number[] = e.atoms.map(() => -1);
    const used = new Set<number>();
    // (entry atoms in an order that walks the skeleton: each after one of its neighbours)
    const orderE: number[] = [0];
    for (let i = 0; i < orderE.length; i++) for (const q of adj[orderE[i]]) if (!orderE.includes(q)) orderE.push(q);
    const search = (i: number) => {
      if (found.length > 24) return;
      if (i === orderE.length) {
        found.push([...map]);
        return;
      }
      const k = orderE[i];
      const placedNb = adj[k].filter((q) => map[q] >= 0);
      const pool = placedNb.length ? nb(map[placedNb[0]]) : atoms;
      for (const a of pool) {
        if (used.has(a) || c.input.atoms[a].el !== el(k) || nb(a).length !== adj[k].length) continue;
        if (!placedNb.every((q) => c.bondIndex(a, map[q]) >= 0)) continue;
        map[k] = a;
        used.add(a);
        search(i + 1);
        used.delete(a);
        map[k] = -1;
      }
    };
    search(0);
    if (!found.length) continue;
    return found.map((m) => {
      const order = e.atoms.map((_, k) => k).sort((p, q) => compareKeys(keyOfText(e.atoms[p].base, e.atoms[p].sup), keyOfText(e.atoms[q].base, e.atoms[q].sup)));
      return {
        atoms: order.map((k) => m[k]),
        locants: order.map((k) => ({ base: e.atoms[k].base, ...(e.atoms[k].sup ? { sup: e.atoms[k].sup } : {}) })),
        keys: order.map((k) => keyOfText(e.atoms[k].base, e.atoms[k].sup)),
      };
    });
  }
  return [];
}

// ---------------------------------------------------------------- A5: the rest of P-14.4, on the candidates left

/** Whether a ring atom of a system could hold a ring double bond (K2): its bonding number less its ring bonds in the system is 1 or more. */
function couldHoldDouble(c: Ctx, a: number, sys: ReadonlySet<number>): boolean {
  const el = c.input.atoms[a].el;
  const raised = oxoBonding(c.input.atoms, a, c.around[a].map((b) => ({ to: b, order: orderOf(c, a, b) })));
  if (!raised && NEVER_DOUBLE.has(el)) return false;
  const v = raised || valencesAt(el, c.input.atoms[a].charge ?? 0)[0];
  if (v == null) return false;
  // (a spiro atom has the bonds of both its rings, whichever is asked)
  const ringBonds = c.around[a].filter((b) => sys.has(b) || (c.inRing[a] && c.systemOf[b] === c.systemOf[a])).length;
  return v - ringBonds >= 1;
}

/** Whether a ring system is named as its fully unsaturated form with hydro prefixes (mancude-named), not with "ene" (A5). */
function mancudeNamed(c: Ctx, atoms: readonly number[], rings: number): boolean {
  if (rings > 1) return false; // (fused systems are mancude-named; their numbering is not built in this slice)
  const n = atoms.length;
  const els = atoms.map((a) => c.input.atoms[a].el);
  const hetero = els.some((e) => e !== "C");
  if (!hetero) return isBenzene(c, atoms);
  if (n < 3 || n > 10) return false;
  // (Hantzsch-Widman: mancude-named unless fully saturated)
  return atoms.some((a) => c.around[a].some((b) => atoms.includes(b) && orderOf(c, a, b) >= 2));
}

function isBenzene(c: Ctx, atoms: readonly number[]): boolean {
  if (atoms.length !== 6 || atoms.some((a) => c.input.atoms[a].el !== "C")) return false;
  const doubles = atoms.filter((a) => c.around[a].some((b) => atoms.includes(b) && orderOf(c, a, b) === 2)).length;
  return doubles === 6;
}

/** A system's saturated positions (K2): atoms that could hold a ring double bond and have none to an atom of the system. */
function saturatedPositions(c: Ctx, atoms: readonly number[]): number[] {
  const sys = new Set(atoms);
  return atoms.filter((a) => couldHoldDouble(c, a, sys) && !c.around[a].some((b) => sys.has(b) && orderOf(c, a, b) === 2));
}

/** The atoms of `atoms` that could hold a ring double bond, and the system's bonds. */
function pairing(c: Ctx, atoms: readonly number[]): { can: Set<number>; bonds: { a: number; b: number }[] } {
  const sys = new Set(atoms);
  return { can: new Set(atoms.filter((a) => couldHoldDouble(c, a, sys))), bonds: atoms.flatMap((a) => c.around[a].flatMap((b) => (a < b && sys.has(b) ? [{ a, b }] : []))) };
}

/** The count k of indicated hydrogens a mancude-named system needs (K2): its atoms that could hold a double bond and cannot be paired. */
function indicatedCount(c: Ctx, atoms: readonly number[]): number {
  const { can, bonds } = pairing(c, atoms);
  return can.size - mostPairs(can, bonds).size;
}

/** The lowest set of k saturated positions that, left out, lets every other atom be paired (A5 step 1), as keys; null where none does. */
function indicatedSet(c: Ctx, atoms: readonly number[], cand: Candidate, k: number): Key[] | null {
  if (!k) return [];
  const key = keyIn(cand);
  const sat = saturatedPositions(c, atoms).sort((p, q) => compareKeys(key.get(p)!, key.get(q)!));
  const { can, bonds } = pairing(c, atoms);
  const out = leastLeft(can, sat, bonds);
  return out && out.length === k ? out.map((a) => key.get(a)!) : null;
}

type Multiple = { key: Key; /** The place of its other atom, said where it is not the next one: a compound locant. */ other?: Key; triple: boolean };

/** The bonds an aromatic ring may have single or double, as "a,b"; none that has a side drawn. */
function eitherOf(c: Ctx): ReadonlySet<string> {
  const sides = c.input.descriptors?.bonds;
  return (c.either ??= eitherWay(c.input.atoms.length, c.input.bonds.map((b, i) => ({ a: b.a, b: b.b, order: c.orders[i] })), (i) => !!sides?.has(i)));
}

/**
 * The multiple bonds' locants in an ane-named unit, each its lower-numbered atom's. Those of an aromatic ring are never the drawn ones
 * (K1; P-14.4's bicyclo[4.1.0]hepta-1,3,5-triene): they are the lowest that its arrangements give (`leastDoubles`), as the name says them.
 */
function multipleBonds(c: Ctx, cand: Candidate, unit: ReadonlySet<number>): Multiple[] {
  const key = keyIn(cand);
  const place = new Map(cand.atoms.map((a, k) => [a, k]));
  const either = eitherOf(c);
  const inside = c.input.bonds.flatMap((b, i) => (unit.has(b.a) && unit.has(b.b) ? [{ a: place.get(b.a)!, b: place.get(b.b)!, order: c.orders[i], either: either.has(`${Math.min(b.a, b.b)},${Math.max(b.a, b.b)}`) }] : []));
  return leastDoubles(inside).map(({ a, b, order }) => {
    const [low, high] = a < b ? [a, b] : [b, a];
    return { key: key.get(cand.atoms[low])!, ...(high === low + 1 ? {} : { other: key.get(cand.atoms[high])! }), triple: order === 3 };
  });
}

/** P-31.1.4.2, P-31.1.4.3 (K1): fewest compound locants; the set without the parentheses; with them; then the double bonds alone. */
function compareMultiple(p: readonly Multiple[], q: readonly Multiple[]): number {
  const compound = (x: typeof p) => x.filter((m) => m.other).length;
  const d1 = compound(p) - compound(q);
  if (d1) return d1;
  const d2 = compareSets(p.map((m) => m.key), q.map((m) => m.key));
  if (d2) return d2;
  const withSecond = (x: typeof p) => x.flatMap((m) => (m.other ? [m.key, m.other] : [m.key]));
  const d3 = compareSets(withSecond(p), withSecond(q));
  if (d3) return d3;
  if (p.some((m) => m.triple) || q.some((m) => m.triple)) return compareSets(p.filter((m) => !m.triple).map((m) => m.key), q.filter((m) => !m.triple).map((m) => m.key));
  return 0;
}

/**
 * A short text of what hangs from `from` away from `parent` (its atoms, their elements, bonds and charges, walked outward and sorted): two
 * groups with the same text are taken as the same group (A5 step 5). A refinement of each atom's neighbourhood, as the canonical ranking's
 * first rounds are; enough to tell apart the groups a molecule carries side by side.
 */
function groupText(c: Ctx, from: number, parent: ReadonlySet<number>): string {
  const atoms: number[] = [];
  const seen = new Set<number>([from]);
  const queue = [from];
  while (queue.length) {
    const u = queue.shift()!;
    atoms.push(u);
    for (const v of c.around[u]) {
      if (seen.has(v) || parent.has(v)) continue;
      seen.add(v);
      queue.push(v);
    }
  }
  const inG = new Set(atoms);
  const atomText = (a: number) => {
    const x = c.input.atoms[a];
    return `${x.el}${x.charge ?? 0}${x.isotope ?? ""}${a === from ? "*" : ""}`;
  };
  const rounds = atoms.length;
  let label = new Map(atoms.map((a) => [a, atomText(a)]));
  let round = 0;
  for (; round < rounds; round++) {
    const next = new Map(atoms.map((a) => [a, `${label.get(a)}(${c.around[a].filter((b) => inG.has(b)).map((b) => `${orderOf(c, a, b)}${label.get(b)}`).sort().join(",")})`]));
    // (compressed to the rank of each text, so that the texts stay short)
    const ranks = new Map([...new Set(next.values())].sort().map((t, i) => [t, i]));
    const classes = new Set(label.values()).size;
    label = new Map(atoms.map((a) => [a, `${atomText(a)}#${ranks.get(next.get(a)!)}`]));
    // (no class parted this round: none will again. Each text from here on starts with its atom's label and "(", so the texts sort as the
    //  labels do - each round after this only renumbers the classes by their labels' order, worked out on one label of each class)
    if (ranks.size === classes) {
      round++;
      break;
    }
  }
  if (round < rounds) {
    // (one label of each class, with its atom's text)
    const textOf = new Map<string, string>();
    for (const a of atoms) textOf.set(label.get(a)!, atomText(a));
    const first = [...textOf.keys()];
    const texts = first.map((t) => textOf.get(t)!);
    const step = (labels: readonly string[]): string[] => {
      const ranks = new Map([...labels].sort().map((t, i) => [t, i]));
      return labels.map((t, i) => `${texts[i]}#${ranks.get(t)}`);
    };
    let now = first;
    const seen = new Map<string, number>();
    for (; round < rounds; round++) {
      const key = now.join(";");
      const was = seen.get(key);
      if (was != null) {
        // (the labels came round again: whole turns of the cycle skipped)
        for (let k = (rounds - round) % (round - was); k > 0; k--) now = step(now);
        break;
      }
      seen.set(key, round);
      now = step(now);
    }
    const final = new Map(first.map((t, i) => [t, now[i]]));
    label = new Map(atoms.map((a) => [a, final.get(label.get(a)!)!]));
  }
  return [...label.values()].sort().join(";");
}

/** The atoms hanging from the parent (A5 step 4): each atom bonded to it and not in it, by the parent atom it hangs from. */
function hangers(c: Ctx, parent: ReadonlySet<number>): { on: number; first: number }[] {
  const out: { on: number; first: number }[] = [];
  for (const a of parent) for (const b of c.around[a]) if (!parent.has(b)) out.push({ on: a, first: b });
  return out;
}

/** What the N of the principal groups of a unit (`unit`) carries besides it and the group itself, by the atom of the unit that holds the group: an amine's and an amide's `N`-substituents. */
function onNitrogen(c: Ctx, unit: ReadonlySet<number>, parent: ReadonlySet<number>): { on: number; first: number }[] {
  return (c.principal ?? []).flatMap((g) => {
    const on = heldIn(c, g, unit);
    if (on == null) return [];
    const nitrogens = g.atoms.filter((x) => c.input.atoms[x].el === "N" && !unit.has(x));
    return nitrogens.flatMap((x) => c.around[x].filter((a) => a !== on && a !== g.at && !g.atoms.includes(a) && !parent.has(a)).map((first) => ({ on, first })));
  });
}

/** How a unit is numbered: whether it is mancude-named, with how many indicated hydrogens, and its parts that are. */
type NumberedAs = { atoms: readonly number[]; mancude: boolean; indicated: number; parts?: readonly number[][]; /** A spiro system: its atoms in no part are in rings whose double bonds are "-ene", low together with hydro (P-31.2.3.3.3). */ spiro?: boolean };

/** The parts of a unit each with its own double bonds and saturated positions, an assembly's rings; of a bridged fused system the one the numbers are for: two rows alike can each be its bridge. */
const partsIn = (unit: NumberedAs, cd: Candidate) => (cd.bridge ? [cd.bridge.of] : (unit.parts ?? [unit.atoms]));

/** The places of a mancude-named unit's indicated hydrogens, by a numbering of it; null where there is no such set. */
function indicatedOf(c: Ctx, unit: NumberedAs): (cd: Candidate) => Key[] | null {
  const counts = unit.parts ? unit.parts.map((p) => indicatedCount(c, p)) : [unit.indicated];
  return (cd) => {
    const all: Key[] = [];
    for (let i = 0; i < counts.length; i++) {
      const one = counts[i] ? indicatedSet(c, partsIn(unit, cd)[i], cd, counts[i]) : [];
      if (!one) return null;
      all.push(...one);
    }
    return all;
  };
}
const compareIndicated = (p: Key[] | null, q: Key[] | null) => (p && q ? compareSets(p, q) : p ? -1 : q ? 1 : 0);

/** The places of a mancude-named unit's hydro prefixes, its indicated hydrogens among them, and of a spiro system's "-ene". */
function hydroOf(c: Ctx, cd: Candidate, unit: NumberedAs, set: ReadonlySet<number>): Key[] {
  const k = keyIn(cd);
  const apart = new Set(unit.spiro ? unit.atoms.filter((a) => !partsIn(unit, cd)[0].includes(a)) : []);
  const enes = c.input.bonds.flatMap((b, i) => (c.orders[i] > 1 && set.has(b.a) && set.has(b.b) && (apart.has(b.a) || apart.has(b.b)) ? [[b.a, b.b]] : []));
  return [...partsIn(unit, cd).flatMap((p) => saturatedPositions(c, p)).map((a) => k.get(a)!), ...enes.map((e) => e.map((a) => k.get(a)!).sort(compareKeys)[0])];
}

/**
 * A5: on the candidates left after a unit's own rules, P-14.4 (b) to (j) - indicated hydrogen, saturation, substituents, (the first-cited
 * prefix: not built), isotopes, configuration. Returns those left and, where they still differ by more than a symmetry, the atoms whose
 * number would differ (`own`).
 */
/**
 * The atom of a unit (`unit`) that holds the group `g` (level 2): an acid's, an amide's, a nitrile's or an aldehyde's carbon where the
 * unit is a chain ending on it, else the atom it hangs on; an amine's carbon bonded to its N; or none where the unit does not hold it.
 */
function heldIn(c: Ctx, g: Group, unit: ReadonlySet<number>): number | null {
  if (g.carbon != null && unit.has(g.carbon)) return g.carbon;
  if (g.rank === CLASS.amine) return c.around[g.at].find((a) => unit.has(a)) ?? null;
  return unit.has(g.at) ? g.at : null;
}

function a5(
  c: Ctx,
  cands: Candidate[],
  unit: NumberedAs,
  parent: ReadonlySet<number>,
  from = 1,
): { left: Candidate[]; own: { atoms: number[]; why: OwnWhy } | null } {
  let left = cands;
  const set = new Set(unit.atoms);
  if (from <= 1 && unit.mancude) left = keepLeast(left, indicatedOf(c, unit), compareIndicated);
  // (level 2, P-14.4 (c): the principal groups' locants as a set, lowest - after indicated hydrogen, before saturation)
  if (from <= 1 && c.principal?.length) {
    const held = c.principal.flatMap((g) => heldIn(c, g, set) ?? []);
    if (held.length) left = keepLeast(left, (cd) => { const k = keyIn(cd); return held.map((a) => k.get(a)!); }, compareSets);
  }
  if (from <= 3) {
    left = unit.mancude ? keepLeast(left, (cd) => hydroOf(c, cd, unit, set), compareSets) : keepLeast(left, (cd) => multipleBonds(c, cd, set), compareMultiple);
  }
  // (what hangs from this unit's atoms: a multiplied parent's twin and what hangs from it are not its own)
  // (and at level 2 what an amine's N carries besides the parent: N1-(2-aminoethyl)ethane-1,2-diamine. The numbers of the parent's own
  //  atoms first, then those raised on N: N4,2-dimethylpentane-2,4-diamine, P-62.2.4.1.2)
  const own = hangers(c, parent).filter((h) => set.has(h.on));
  const onN = onNitrogen(c, set, parent);
  const hang = [...own, ...onN];
  for (const of of [own, onN]) left = keepLeast(left, (cd) => { const k = keyIn(cd); return of.map((h) => k.get(h.on)!); }, compareSets);
  if (left.length > 1) {
    // (g) the first-cited prefix: different groups at the tied locants need the alphabet - not built
    const texts = (cd: Candidate) => {
      const k = keyIn(cd);
      return hang.map((h) => `${k.get(h.on)!.join(".")}:${groupText(c, h.first, parent)}`).sort().join("|");
    };
    const t0 = texts(left[0]);
    if (left.some((cd) => texts(cd) !== t0)) return { left, own: { atoms: differing(c, left), why: "needs the name" } };
  }
  // (i) isotopes: the atoms with a mass number, or with a hydrogen of one (2H, 3H), as a set; then the heavier nuclide
  const labelled = unit.atoms.filter((a) => c.input.atoms[a].isotope || c.labelledH[a]);
  if (labelled.length) {
    left = keepLeast(left, (cd) => { const k = keyIn(cd); return labelled.map((a) => k.get(a)!); }, compareSets);
    // (then the nuclides one by one, the higher atomic number first and, of one element, the higher mass number: each the lowest locant
    //  it can have in turn - 14C before 2H in (2-14C,3-2H1)butane, 3H before 2H in (4-2H1,2-3H1)pentane)
    const nuclides = labelled
      .flatMap((a) => {
        const x = c.input.atoms[a];
        const own = x.isotope ? [{ a, z: ATOMIC_NUMBER.get(x.el) ?? 0, mass: x.isotope }] : [];
        return c.labelledH[a] ? [...own, { a, z: 1, mass: c.labelledH[a] }] : own;
      })
      .sort((p, q) => q.z - p.z || q.mass - p.mass);
    left = keepLeast(left, (cd) => { const k = keyIn(cd); return nuclides.map((n) => k.get(n.a)!); }, (p, q) => compareKeys(p.flat(), q.flat()));
  }
  // (j) configuration: R before S, Z before E, r before s, at the first point of difference - a double bond's at its lower-numbered end
  const desc = c.input.descriptors;
  if (desc && (desc.atoms?.size || desc.bonds?.size) && left.length > 1) {
    const order = (d: string | undefined) => (d === "R" || d === "r" || d === "Z" ? 0 : d ? 1 : 2);
    left = keepLeast(
      left,
      (cd) => {
        const at = new Map(cd.atoms.map((a, k) => [a, k]));
        const key: number[] = cd.atoms.map((a) => order(desc.atoms?.get(a)));
        desc.bonds?.forEach((d, i) => {
          const b = c.input.bonds[i];
          const k = b && at.has(b.a) && at.has(b.b) ? Math.min(at.get(b.a)!, at.get(b.b)!) : -1;
          if (k >= 0) key[k] = Math.min(key[k], order(d));
        });
        return key;
      },
      (p, q) => compareKeys(p, q),
    );
  }
  if (left.length > 1 && !sameUnderSymmetry(c, left)) return { left, own: { atoms: differing(c, left), why: "needs the name" } };
  return { left, own: null };
}

/** Whether every candidate left numbers atoms of one orbit alike at each place: the same numbering, the molecule turned. */
function sameUnderSymmetry(c: Ctx, cands: readonly Candidate[]): boolean {
  const orbits = c.input.orbits;
  if (!orbits) return false;
  return cands.every((cd) => cd.atoms.every((a, k) => orbits[a] === orbits[cands[0].atoms[k]]));
}

/** The atoms whose place differs between the candidates left. */
function differing(_c: Ctx, cands: readonly Candidate[]): number[] {
  const out = new Set<number>();
  for (const cd of cands.slice(1)) {
    cd.atoms.forEach((a, k) => {
      if (a === cands[0].atoms[k]) return;
      out.add(a);
      out.add(cands[0].atoms[k]);
    });
  }
  return [...out];
}

// ---------------------------------------------------------------- the parent (A3)

/** The acyclic carbon atoms of the molecule, taken apart into chains: the longest path through each tree of them (A3 step 4); `through`: only those that hold it. */
function longestChains(c: Ctx, atoms: readonly number[], allowed: (a: number) => boolean, through?: number): number[][] {
  const ok = new Set(atoms.filter(allowed));
  const paths: number[][] = [];
  let best = 0;
  // (every simple path by a walk from each atom: the trees are small, and the longest wins)
  for (const s of ok) {
    const walk = (path: number[]) => {
      const u = path[path.length - 1];
      let grew = false;
      for (const v of c.around[u]) {
        if (!ok.has(v) || path.includes(v)) continue;
        grew = true;
        walk([...path, v]);
      }
      if (!grew && (through == null || path.includes(through))) {
        if (path.length > best) {
          best = path.length;
          paths.length = 0;
        }
        if (path.length === best) paths.push(path);
      }
    };
    walk([s]);
  }
  // (each path once, not once from each end)
  const seen = new Set<string>();
  return paths.filter((p) => {
    const k = [p.join(","), [...p].reverse().join(",")].sort()[0];
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

type ParentPick = { unit: Unit; own: OwnWhy | null; multiplied?: Unit[] };

/** A ring system's skeleton as text - its atoms, their elements and its ring bonds, saturation not looked at: two systems alike have one text. */
function skeletonText(c: Ctx, atoms: readonly number[]): string {
  const set = new Set(atoms);
  let label = new Map(atoms.map((a) => [a, c.input.atoms[a].el]));
  for (let round = 0; round < atoms.length; round++) {
    const next = new Map(atoms.map((a) => [a, `${label.get(a)}(${c.around[a].filter((b) => set.has(b)).map((b) => label.get(b)).sort().join(",")})`]));
    const ranks = [...new Set(next.values())].sort();
    label = new Map(atoms.map((a) => [a, `${c.input.atoms[a].el}#${ranks.indexOf(next.get(a)!)}`]));
  }
  return [...label.values()].sort().join(";");
}

/**
 * The ring assemblies among `systems` (A3 step 3; P-28.2.1, P-28.3.1, P-31.2.3.3.5, P-54.3): two to six ring systems of one skeleton joined in
 * an unbranched row by single bonds, hydrogenated or not - but a benzene ring joined to a fully saturated six-ring (cyclohexylbenzene). Each
 * as its systems in row order; a system in none is left out.
 */
function assembliesOf(c: Ctx, systems: readonly number[]): number[][] {
  if (c.input.apart) return [];
  const text = new Map(systems.map((k) => [k, skeletonText(c, c.systems[k].atoms)]));
  const saturated = (k: number) => c.systems[k].atoms.every((a) => c.around[a].every((b) => c.systemOf[b] !== k || orderOf(c, a, b) === 1));
  const benzene = (k: number) => c.systems[k].rings.length === 1 && isBenzene(c, c.systems[k].atoms);
  const linked = new Map<number, number[]>(systems.map((k) => [k, []]));
  for (const k of systems) {
    for (const a of c.systems[k].atoms) {
      for (const b of c.around[a]) {
        const j = c.systemOf[b];
        if (j < 0 || j === k || !linked.has(j) || orderOf(c, a, b) !== 1 || text.get(j) !== text.get(k)) continue;
        if ((benzene(k) && saturated(j)) || (benzene(j) && saturated(k))) continue;
        if (!linked.get(k)!.includes(j)) linked.get(k)!.push(j);
      }
    }
  }
  const out: number[][] = [];
  const seen = new Set<number>();
  for (const k of systems) {
    if (seen.has(k) || !linked.get(k)!.length) continue;
    // (the connected set; kept only as a row: no system with three partners, no ring of systems, two to six in all)
    const group = [k];
    for (let i = 0; i < group.length; i++) for (const j of linked.get(group[i])!) if (!group.includes(j)) group.push(j);
    group.forEach((x) => seen.add(x));
    const ends = group.filter((x) => linked.get(x)!.length === 1);
    if (group.some((x) => linked.get(x)!.length > 2) || ends.length !== 2 || group.length > 6) continue;
    const row = [ends[0]];
    while (row.length < group.length) row.push(linked.get(row[row.length - 1])!.find((j) => !row.includes(j))!);
    out.push(row);
  }
  return out;
}

/** Whether `input` has rings of one skeleton joined in a row, which its name takes as one (P-28.2.1). */
export function joinedAlike(input: LocantsInput): boolean {
  const c = contextOf(input);
  return assembliesOf(c, c.systems.map((_, k) => k)).length > 0;
}

/** A ring system's facts for P-44.2.1 (a) to (g). */
function ringFacts(c: Ctx, s: { atoms: number[]; rings: number[] }): number[] {
  const els = s.atoms.map((a) => c.input.atoms[a].el);
  const hetero = els.filter((e) => e !== "C");
  const seniorRank = hetero.length ? Math.min(...hetero.map((e) => rank(RING_SENIORITY, e))) : RING_SENIORITY.length;
  const counts = RING_COUNT_SENIORITY.map((e) => -hetero.filter((x) => x === e).length);
  // (each lower first: a heterocycle; with N; the senior heteroatom; more rings; more atoms; more heteroatoms; more of the senior kinds)
  return [hetero.length ? 0 : 1, hetero.includes("N") ? 0 : 1, seniorRank, -s.rings.length, -s.atoms.length, -hetero.length, ...counts];
}

/** A ring unit's kind as P-44.2.2.2 ranks them (lower first): spiro, fused (one ring with them), bridged fused, von Baeyer, assembly. */
function kindOf(c: Ctx, u: Unit): number[] {
  if (u.kind === "assembly") return [4];
  const sys = c.systems[u.ringSystem!];
  if (sys.rings.length === 1) return [1];
  const bridged = vonBaeyerKind(c, sys);
  if (bridged === "bridged fused") return [2];
  if (bridged) return [3];
  const rings = sys.rings.map((k) => c.rings[k]);
  const spiro = rings.every((r, i) => rings.every((q, j) => i === j || r.filter((a) => q.includes(a)).length <= 1));
  return [spiro ? 0 : 1];
}

/** P-44.4.1 (a), (b): more multiple bonds, then more double bonds, in the unit's atoms (lower first). */
function unsaturation(c: Ctx, atoms: readonly number[]): number[] {
  const set = new Set(atoms);
  let multiple = 0;
  let double = 0;
  for (const a of atoms) for (const b of c.around[a]) if (b > a && set.has(b)) {
    const o = orderOf(c, a, b);
    if (o >= 2) multiple++;
    if (o === 2) double++;
  }
  return [-multiple, -double];
}

/** The parent (A3, level 1). */
function parentOf(c: Ctx, atoms: readonly number[]): ParentPick {
  const el = (a: number) => c.input.atoms[a].el;
  const ringSystems = [...new Set(atoms.filter((a) => c.inRing[a]).map((a) => c.systemOf[a]))];
  // step 0: the senior element in a place that counts
  // (the three N of an azide are a group alone, P-61.7; for a name)
  const azide = new Set(!c.laid ? [] : atoms.flatMap((a) => {
    const on = c.around[a].filter((b) => el(b) === "N" && !c.inRing[b]);
    return el(a) === "N" && c.input.atoms[a].charge === 1 && on.length === 2 && on.some((b) => c.input.atoms[b].charge === -1) ? [a, ...on] : [];
  }));
  const counts = (a: number) => c.inRing[a] || ACYCLIC_PARENT.has(el(a)) || (el(a) === "N" && !azide.has(a) && c.around[a].some((b) => el(b) === "N" && !c.inRing[b]));
  const present = atoms.filter(counts).map(el);
  const senior = PARENT_ELEMENTS.find((e) => present.includes(e)) ?? "C";
  const inARing = atoms.some((a) => c.inRing[a] && el(a) === senior);
  if (senior !== "C" && !inARing && !ringSystems.length) {
    // (the senior element only outside rings, and no ring at all: its acyclic unit)
    return acyclicElementParent(c, atoms, senior);
  }
  if (senior !== "C" && !inARing && ringSystems.length) return acyclicElementParent(c, atoms, senior);
  if (ringSystems.length) {
    // steps 1 to 3: a ring system or assembly before any chain; among them, P-44.2.1 then P-44.4.1 (a), (b); an assembly one parent
    const assemblies = assembliesOf(c, ringSystems);
    const inAssembly = new Set(assemblies.flat());
    const units: Unit[] = [
      ...assemblies.map((row): Unit => ({ kind: "assembly", atoms: row.flatMap((k) => c.systems[k].atoms), systems: row, parts: row.map((k) => c.systems[k].atoms) })),
      ...ringSystems.filter((k) => !inAssembly.has(k)).map((k): Unit => ({ kind: "ring", atoms: c.systems[k].atoms, ringSystem: k })),
    ];
    const ringsOf = (u: Unit) => (u.systems ?? [u.ringSystem!]).flatMap((k) => c.systems[k].rings);
    let best = units.map((_, i) => i);
    best = leastBy(best, (i) => ringFacts(c, { atoms: units[i].atoms, rings: ringsOf(units[i]) }));
    // (the kind, P-44.2.2.2: spiro, fused, bridged fused, von Baeyer, assembly; within fused, the larger ring at the first difference)
    best = leastBy(best, (i) => kindOf(c, units[i]));
    best = leastBy(best, (i) => (kindOf(c, units[i])[0] === 1 ? ringsOf(units[i]).map((k) => -c.rings[k].length).sort((p, q) => p - q) : []));
    best = leastBy(best, (i) => unsaturation(c, units[i].atoms));
    if (best.length === 1) return { unit: units[best[0]], own: null };
    return tiedParents(c, best.map((i) => units[i]));
  }
  // step 4: the principal chain - the longest chain of acyclic carbons; then P-44.4.1 (a), (b)
  let chains = longestChains(c, atoms, (a) => el(a) === "C" && !c.inRing[a]);
  if (!chains.length) {
    // (no carbon chain: the first heavy atom alone)
    return { unit: { kind: "atom", atoms: [atoms[0]] }, own: atoms.length > 1 ? "not built" : null };
  }
  chains = leastByList(chains, (p) => unsaturation(c, p));
  if (chains.length === 1) return { unit: { kind: "chain", atoms: chains[0] }, own: null };
  return tiedParents(c, chains.map((p) => ({ kind: "chain", atoms: p }) as Unit));
}

/**
 * The parent at level 2 (B3): of the ring systems, assemblies and carbon chains, those holding the most principal groups (P-44.1.1),
 * before every other criterion; among them, A3 as at level 1 - a ring before a chain, then the ring's own seniority, or the longest
 * chain. A chain may end on an acid's, an amide's, a nitrile's or an aldehyde's carbon (B2.2), but never runs through a carboxy or cyano
 * carbon that is not a principal group (B2.4). Two rings joined through the principal group itself are not multiplied (B3.4): one is
 * the parent, either, as the molecule's symmetry has it. Where no unit holds any - an amine on silicon - level 1's parent.
 */
function parentOf2(c: Ctx, atoms: readonly number[]): ParentPick {
  const el = (a: number) => c.input.atoms[a].el;
  const principal = c.principal ?? [];
  // (a chain ending on a group's carbon holds it there; one whose carbon it does not hold, only where all of them hang on the chain -
  //  the two ways never mixed, B2.3)
  const heldBy = (unit: readonly number[], hanging = false) => {
    const set = new Set(unit);
    // (on a carbon chain only: an acid on a step-0 element's chain - on Si - hangs there, as on a ring)
    return principal.filter((g) => (g.carbon != null && !hanging && !c.inRing[g.at] && c.input.atoms[g.at].el === "C" && !set.has(g.carbon) ? false : heldIn(c, g, set) != null));
  };
  const holds = (unit: readonly number[]) => heldBy(unit).length;
  // (a group on the N of a hydrazine: that is the parent, its two N numbered 1 and 2, P-68.3.1.2.1; for a name alone, and where it holds them all)
  const on = principal[0]?.at;
  if (c.laid && principal.length && principal.every((g) => g.carbon != null && el(g.at) === "N" && !c.inRing[g.at])) {
    const far = c.around[on].find((a) => el(a) === "N" && !c.inRing[a]);
    if (far != null && principal.every((g) => g.at === on || g.at === far)) return { unit: { kind: "chain", atoms: [on, far] }, own: null };
  }
  // (the carboxy and cyano carbons that are not principal: never in a chain)
  const notChain = new Set((c.groups ?? []).filter((g) => g.carbon != null && !principal.includes(g) && (g.rank === CLASS.carboxylicAcid || g.rank === CLASS.nitrile)).map((g) => g.carbon!));
  const ringSystems = [...new Set(atoms.filter((a) => c.inRing[a]).map((a) => c.systemOf[a]))];
  const assemblies = assembliesOf(c, ringSystems);
  const inAssembly = new Set(assemblies.flat());
  const ringUnits = [...assemblies.map((row) => row.flatMap((k) => c.systems[k].atoms)), ...ringSystems.filter((k) => !inAssembly.has(k)).map((k) => c.systems[k].atoms)];
  const ends = chainPaths(c, atoms, (a) => el(a) === "C" && !c.inRing[a] && !notChain.has(a));
  // (B2.3: three or more principal groups linked to one unbranched chain all hang on it, none of their carbons in it - citric acid is
  //  a propane, P-65.1.2.2.1; counted so only where there are three or more, else as the chain ending on them)
  const carbons = new Set(principal.flatMap((g) => (g.carbon != null ? [g.carbon] : [])));
  const hung = carbons.size ? chainPaths(c, atoms, (a) => el(a) === "C" && !c.inRing[a] && !notChain.has(a) && !carbons.has(a)) : [];
  const chains = [...ends, ...hung];
  // (A3 step 0 among those holding the most: an acyclic chain of the senior element - 2-(2-carboxyethyl)disilane-1-carboxylic acid)
  const elements = PARENT_ELEMENTS.filter((e) => ACYCLIC_PARENT.has(e) && atoms.some((a) => el(a) === e && !c.inRing[a]));
  const elementChains = elements.flatMap((e) => chainPaths(c, atoms, (a) => el(a) === e && !c.inRing[a]));
  const elementCounts = elementChains.map(holds);
  const ringCounts = ringUnits.map(holds);
  const chainCounts = [...ends.map(holds), ...hung.map((p) => { const n = heldBy(p, true).length; return n >= 3 ? n : 0; })];
  const most = Math.max(0, ...elementCounts, ...ringCounts, ...chainCounts);
  if (!most) return parentOf(c, atoms);
  // (a ring with an atom as senior comes first, P-44.1.2: a pyridine before a silane)
  const atomRank = (a: number) => PARENT_ELEMENTS.indexOf(el(a));
  const elementBest = elementChains.filter((p, i) => elementCounts[i] === most && !elementChains.some((q, k) => elementCounts[k] === most && atomRank(q[0]) < atomRank(p[0])));
  if (elementBest.length && !ringUnits.some((u, i) => ringCounts[i] === most && u.some((a) => atomRank(a) <= atomRank(elementBest[0][0])))) {
    const longestE = Math.max(...elementBest.map((p) => p.length));
    const kind = longestE > 1 ? "chain" : "atom";
    const equal = elementBest.filter((p) => p.length === longestE).filter((p, i, all) => all.findIndex((q) => q.every((a) => p.includes(a))) === i);
    const e = equal[0];
    // (a chain of alternating atoms, a disiloxane, is a parent of its own and not built; an amine's N between two Si makes none, P-68.2.5)
    const ofGroups = new Set(principal.flatMap((g) => g.atoms));
    const alternating = principal[0].carbon == null && equal.some((p) => p.some((a) => c.around[a].some((b) => el(b) !== el(a) && el(b) !== "C" && !ofGroups.has(b) && c.around[b].some((x) => x !== a && el(x) === el(a)))));
    if (equal.length > 1 && !alternating) {
      const tied = tiedParents(c, equal.map((atoms) => ({ kind, atoms }) as Unit), true);
      c.principal = (tied.multiplied ?? [tied.unit]).flatMap((u) => heldBy(u.atoms));
      return tied;
    }
    c.principal = heldBy(e);
    return { unit: { kind, atoms: e }, own: alternating ? "not built" : null };
  }
  // (the groups the parent chosen holds are its principal groups, numbered as such; any other of their class is a substituent)
  const chosen = (unit: readonly number[]) => {
    const hanging = hung.includes(unit as number[]);
    c.principal = heldBy(unit, hanging);
  };
  const rings = ringUnits.filter((_, i) => ringCounts[i] === most);
  if (rings.length) {
    const pick = parentOf(c, rings.flat());
    // (joined through the principal group itself - an amine's N, a ketone's carbon - one ring is the parent, never both)
    // (two anilines joined elsewhere than at the N are: 4,4'-methylenedianiline, P-15.3, P-62.2.5; numbered as one of them still, which the name has to know)
    if (pick.multiplied && principal.some((g) => !pick.multiplied!.some((u) => u.atoms.includes(g.at)))) {
      if (!principal.some((g) => pick.multiplied!.filter((u) => c.around[g.at].some((a) => u.atoms.includes(a))).length > 1)) c.someAlike = true;
      return { unit: pick.multiplied[0], own: null };
    }
    return pick;
  }
  let best = chains.filter((_, i) => chainCounts[i] === most);
  const longest = Math.max(...best.map((p) => p.length));
  best = best.filter((p) => p.length === longest);
  best = leastByList(best, (p) => unsaturation(c, p));
  if (best.length === 1) {
    chosen(best[0]);
    return { unit: { kind: "chain", atoms: best[0] }, own: null };
  }
  // (identical chains, one orbit apart, each holding its principal groups - ethane-1,2-diyl diacetate, 2,2'-sulfanediyldiacetic acid:
  //  multiplied, as rings are; B3.2, B3.4. Never through the principal group itself: two chains on one amine's N are not multiplied)
  const orbits = c.input.orbits;
  const distinct = best.filter((p, i) => best.findIndex((q) => q.length === p.length && new Set(q).size === new Set([...q, ...p]).size) === i);
  const disjoint = distinct.every((p, i) => distinct.every((q, j) => j <= i || !p.some((a) => q.includes(a))));
  if (orbits && disjoint && distinct.length > 1 && distinct.every((p) => p.length === distinct[0].length) && sameOrbitSets(orbits, distinct) && !markedApart(c, distinct.map((atoms) => ({ kind: "chain", atoms }))) && !principal.some((g) => distinct.some((p) => !p.includes(g.at)) && distinct.every((p) => c.around[g.at].some((a) => p.includes(a)) && !p.includes(g.at)))) {
    const units = [...distinct].sort((p, q) => Math.min(...p) - Math.min(...q)).map((p) => ({ kind: "chain", atoms: p }) as Unit);
    c.principal = units.flatMap((u) => heldBy(u.atoms));
    c.tied = units;
    return { unit: units[0], own: null, multiplied: units };
  }
  const tied = tiedParents(c, best.map((p) => ({ kind: "chain", atoms: p }) as Unit));
  chosen(best.find((p) => p.every((a, k) => tied.unit.atoms[k] === a)) ?? tied.unit.atoms);
  return tied;
}

/** Every chain of `allowed` atoms among `atoms` - each simple path between two of them, in order - once each way round. */
function chainPaths(c: Ctx, atoms: readonly number[], allowed: (a: number) => boolean): number[][] {
  const ok = atoms.filter(allowed);
  const set = new Set(ok);
  const out: number[][] = [];
  for (const start of ok) {
    // (the acyclic atoms form trees: from each, the one path to every other, by a walk)
    const back = new Map<number, number>([[start, -1]]);
    const todo = [start];
    while (todo.length) {
      const u = todo.shift()!;
      for (const v of c.around[u]) {
        if (!set.has(v) || back.has(v)) continue;
        back.set(v, u);
        todo.push(v);
      }
    }
    for (const end of back.keys()) {
      if (end < start) continue;
      const path: number[] = [];
      for (let x = end; x !== -1; x = back.get(x)!) path.push(x);
      out.push(path.reverse());
    }
  }
  return out;
}

/** Step 0's parent where its element sits only outside rings (A3 step 0): one atom, or an unbranched chain of that element. */
function acyclicElementParent(c: Ctx, atoms: readonly number[], senior: string): ParentPick {
  const el = (a: number) => c.input.atoms[a].el;
  // (a unit holding a d- or f-block metal is not built; nor chains of alternating elements: a disiloxane)
  let chains = longestChains(c, atoms, (a) => el(a) === senior && !c.inRing[a]);
  chains = leastByList(chains, (p) => unsaturation(c, p));
  const alternating = atoms.some((a) => el(a) === senior && c.around[a].some((b) => el(b) !== senior && el(b) !== "C" && el(b) !== "H" && c.around[b].some((x) => x !== a && el(x) === senior)));
  if (alternating) return { unit: { kind: chains[0].length > 1 ? "chain" : "atom", atoms: chains[0] }, own: "not built" };
  if (chains.length === 1) return { unit: { kind: chains[0].length > 1 ? "chain" : "atom", atoms: chains[0] }, own: null };
  // (step 0's acyclic heteroatom parents are multiplied as ring parents are - 1,1'-methylenebis(disilane), P-15.3; a carbon chain never)
  return tiedParents(c, chains.map((p) => ({ kind: p.length > 1 ? "chain" : "atom", atoms: p }) as Unit), true);
}

/** Of `xs`, those with the least `score` (compared as keys). */
function leastBy(xs: number[], score: (x: number) => number[]): number[] {
  const s = xs.map((x) => ({ x, k: score(x) }));
  let best = s[0].k;
  for (const y of s) if (compareKeys(y.k, best) < 0) best = y.k;
  return s.filter((y) => compareKeys(y.k, best) === 0).map((y) => y.x);
}
function leastByList(xs: number[][], score: (x: number[]) => number[]): number[][] {
  const s = xs.map((x) => ({ x, k: score(x) }));
  let best = s[0].k;
  for (const y of s) if (compareKeys(y.k, best) < 0) best = y.k;
  return s.filter((y) => compareKeys(y.k, best) === 0).map((y) => y.x);
}

/**
 * How much numbering tied parents may take: each tied parent is numbered with its groups read, at a cost that grows about with the
 * molecule's heavy atoms squared, so the parents times that square. Over it, the first parent is taken and the molecule's numbering is
 * Meno's own (`over the budget`): a long polymer of tied repeat units (poly(ethylene glycol) of fifteen units and more) is left alone at
 * once rather than worked out for seconds while the page waits.
 */
export const TIED_PARENTS_BUDGET = 30_000;

/** Every nuclide, and every place of a configuration, in a unit numbered so; a group that is its suffix is in it for the nuclides. */
function factsOfParent(c: Ctx, cand: Candidate, groups: readonly Group[], places: ReturnType<typeof stereoPlaces>, drawn: Descriptors | undefined): ParentFacts {
  const key = keyIn(cand);
  const nuclides = (a: number, at: Key, ending?: true): NuclideAt[] =>
    (c.input.nuclides?.get(a) ?? [a, ...(c.labelledH[a] ? c.input.bonds.flatMap((b) => (b.a === a && !c.heavy[b.b] ? [b.b] : b.b === a && !c.heavy[b.a] ? [b.a] : [])) : [])]
      .flatMap((x) => (c.input.atoms[x].isotope ? [{ el: c.input.atoms[x].el, mass: c.input.atoms[x].isotope! }] : [])))
      .map((x) => ({ z: ATOMIC_NUMBER.get(x.el) ?? 0, mass: x.mass, at, ...(ending ? { ending } : {}) }));
  const set = new Set(cand.atoms);
  const place = (at: Key, is: string | undefined, undrawn: "sure" | "perhaps" | undefined): PlaceAt[] => (is || undrawn ? [{ at, ...(is ? { is } : {}), ...(undrawn === "perhaps" ? { perhaps: true } : {}) }] : []);
  return {
    nuclides: [...cand.atoms.flatMap((a) => nuclides(a, key.get(a)!)), ...groups.flatMap((g) => g.atoms.filter((a) => !set.has(a)).flatMap((a) => nuclides(a, key.get(heldIn(c, g, set)!)!, true)))],
    centres: cand.atoms.flatMap((a) => place(key.get(a)!, drawn?.atoms?.get(a), places.atoms.get(a))),
    doubles: c.input.bonds.flatMap((b, i) => (set.has(b.a) && set.has(b.b) ? place([key.get(b.a)!, key.get(b.b)!].sort(compareKeys)[0], drawn?.bonds?.get(i), places.bonds.get(i)) : [])),
  };
}

/**
 * Parents still tied (A3 step 5), each with its own numbering. For the parent of the whole: of rings of one skeleton the lower places of
 * the indicated hydrogen (P-44.4.1.4); then the lower places of the principal groups (P-44.4.1.8) and those of the double and triple
 * bonds or of hydro (P-44.4.1.10, of rings and of chains); the isotopes and the stereogenic places in the parent (P-44.4.1.11,
 * P-44.4.1.12). Then more groups (P-45.2.1), the lower set of places for them (P-45.2.2). A group on the N of a principal group is one of
 * them, and N is lower than any number (P-14.3.5). A substituent's chain has its isotopes and its stereogenic places after its groups
 * (P-46.2, P-46.3): not asked. Still tied and the parents one orbit apart, either (the same numbering, the molecule turned); otherwise
 * Meno's own.
 */
function mostSubstituted(c: Ctx, units: readonly Unit[], attach?: number): { u: Unit }[] {
  const scored = units.map((u) => {
    const set = new Set(u.atoms);
    const { cand, as, left, own: why } = numberUnit(c, u, set, attach);
    const key = keyIn(cand);
    const places = (atoms: readonly number[]) => atoms.map((a) => key.get(a)!);
    const own = places(hangers(c, set).map((h) => h.on));
    const onN = places(onNitrogen(c, set, set).map((h) => h.on));
    const held = (c.principal ?? []).filter((g) => heldIn(c, g, set) != null);
    return { u, set, cand, ways: left, byName: !!why, as, held, ending: places(held.map((g) => heldIn(c, g, set)!)), groups: [...onN.map((): Key => [0]), ...own], onN };
  });
  const ring = (u: Unit) => u.kind === "ring" || u.kind === "assembly";
  const oneSkeleton = attach == null && units.every(ring) && new Set(units.map((u) => skeletonText(c, u.atoms))).size === 1 && new Set(scored.map((s) => s.as.mancude)).size === 1;
  let left = scored;
  if (oneSkeleton && scored[0].as.mancude) left = keepLeast(left, (s) => indicatedOf(c, s.as)(s.cand), compareIndicated);
  left = keepLeast(left, (s) => s.ending, compareSets);
  if (oneSkeleton && scored[0].as.mancude) left = keepLeast(left, (s) => hydroOf(c, s.cand, s.as, s.set), compareSets);
  else if (oneSkeleton || left[0].u.kind === "chain") left = keepLeast(left, (s) => multipleBonds(c, s.cand, s.set), compareMultiple);
  const byGroups = (of: typeof scored) => {
    let most = keepLeast(of, (s) => -s.groups.length, (p, q) => p - q);
    most = keepLeast(most, (s) => s.groups, compareSets);
    return keepLeast(most, (s) => s.onN, compareSets);
  };
  if (attach != null || left.length < 2) return byGroups(left);
  const drawn = c.input.descriptors ?? c.input.descriptorsAsked?.();
  if (!drawn?.atoms?.size && !drawn?.bonds?.size && !c.input.nuclides && !c.input.atoms.some((a) => a.isotope)) return byGroups(left);
  const places = stereoPlaces(c.input, c.input.bonds.map((b, i) => (eitherOf(c).has(`${Math.min(b.a, b.b)},${Math.max(b.a, b.b)}`) ? AROMATIC_BOND : c.orders[i])));
  const ways = new Map(left.map((s) => [s, s.ways.map((cd) => factsOfParent(c, cd, s.held, places, drawn))]));
  // (of a parent's numberings left, the one with its isotopes and its hands low: P-14.4 (i), (j))
  const facts = new Map(left.map((s) => [s, seniorByHands(ways.get(s)!, (x) => x, compareSets, (of) => of).left[0]]));
  const senior = seniorByHands(left, (s) => facts.get(s)!, compareSets, byGroups);
  // (where the names of its groups settle the numbering first, that is not seen here: each way is asked)
  const settled = (s: (typeof left)[number], x: ParentFacts) => {
    const other = seniorByHands(left, (t) => (t === s ? x : facts.get(t)!), compareSets, byGroups).left;
    return other.length === senior.left.length && other.every((t) => senior.left.includes(t));
  };
  if (senior.open || left.some((s) => s.byName && ways.get(s)!.some((x) => !settled(s, x)))) c.parentOpen = true;
  return senior.left;
}

function tiedParents(c: Ctx, units: Unit[], heteroatoms = false): ParentPick {
  // (identical ring parents in one orbit of the molecule - or step 0's acyclic heteroatom parents, `heteroatoms` - multiplied: P-45.1.1,
  //  P-51.3.1, P-15.3; each numbered alike. Never a carbon chain: P-15.3.1.1 (b))
  const orbits = c.input.orbits;
  const rings = heteroatoms || units.every((u) => u.kind === "ring" || u.kind === "assembly");
  if (rings && orbits && units.every((u) => u.atoms.length === units[0].atoms.length) && sameOrbitSets(orbits, units.map((u) => u.atoms)) && !markedApart(c, units)) {
    const first = [...units].sort((p, q) => Math.min(...p.atoms) - Math.min(...q.atoms));
    c.tied = first;
    return { unit: first[0], own: null, multiplied: first };
  }
  const heavyCount = c.heavy.filter(Boolean).length;
  if (units.length * heavyCount * heavyCount > (c.input.tiedParentsBudget ?? TIED_PARENTS_BUDGET)) {
    const first = [...units].sort((p, q) => Math.min(...p.atoms) - Math.min(...q.atoms));
    return { unit: first[0], own: "over the budget" };
  }
  // (some of them alike but not all: the text would multiply a set of them (P-15.3.3.2.1) - Meno's own)
  const someAlike = rings && !!orbits && units.some((u, i) => units.some((v, j) => j > i && u.atoms.length === v.atoms.length && sameOrbitSets(orbits, [u.atoms, v.atoms])));
  c.someAlike = someAlike;
  const left = mostSubstituted(c, units);
  c.tied = left.map((s) => s.u);
  if (left.length === 1) return { unit: left[0].u, own: someAlike ? "needs the name" : null };
  const oneOrbit = !!orbits && left.every((s) => s.u.atoms.length === left[0].u.atoms.length) && sameOrbitSets(orbits, left.map((s) => s.u.atoms)) && !markedApart(c, left.map((s) => s.u));
  // (in one orbit: either, nothing said; else the first in the molecule's order, said)
  const first = [...left].sort((p, q) => Math.min(...p.u.atoms) - Math.min(...q.u.atoms))[0];
  return { unit: first.u, own: oneOrbit ? null : "needs the name" };
}

/** Whether parents alike as they are built differ in their isotopes or their hands, where the symmetry given knows neither (the page's): then one is senior (P-44.4.1.11, P-44.4.1.12), and they are not multiplied. */
function markedApart(c: Ctx, units: readonly Unit[]): boolean {
  const drawn = c.input.descriptors ?? c.input.descriptorsAsked?.();
  const marks = units.map((u) => {
    const on = u.atoms.map((a) => [c.input.orbits![a], c.input.atoms[a].isotope ?? 0, c.labelledH[a], drawn?.atoms?.get(a) ?? ""].join(" "));
    const set = new Set(u.atoms);
    drawn?.bonds?.forEach((d, i) => { const b = c.input.bonds[i]; if (set.has(b.a) && set.has(b.b)) on.push(d); });
    return on.sort().join(",");
  });
  return marks.some((m) => m !== marks[0]);
}

function sameOrbitSets(orbits: readonly number[], sets: readonly (readonly number[])[]): boolean {
  const sig = (s: readonly number[]) => s.map((a) => orbits[a]).sort((p, q) => p - q).join(",");
  return sets.every((s) => sig(s) === sig(sets[0]));
}

// ---------------------------------------------------------------- numbering a unit

type SystemNumbering = { cands: Candidate[]; mancude: boolean; indicated: number; ownAll: OwnWhy | null; /** A rule that has more than one reading decided (`OPEN`). */ open?: true; /** The atoms of a spiro system's parts that are named with all their double bonds. */ hold?: number[] };

/** Some atoms of a system as a fused system alone, for a bridge over it (`BridgedOf`); null where they are none of two rings of five atoms or more (P-52.2.4.1). */
function numberedAlone(c: Ctx, atoms: readonly number[]): SystemAlone | null {
  const bonds = c.input.bonds.flatMap((b, i) => (atoms.includes(b.a) && atoms.includes(b.b) ? [{ a: atoms.indexOf(b.a), b: atoms.indexOf(b.b), order: c.orders[i] }] : []));
  const own: Ctx = { ...contextOf({ atoms: atoms.map((a) => c.input.atoms[a]), bonds }), laid: true };
  const [sys] = own.systems;
  if (own.systems.length !== 1 || sys.atoms.length !== atoms.length || sys.rings.length < 2 || vonBaeyerKind(own, sys)) return null;
  const n = systemNumbering(own, 0);
  // (round a carbon that three rings share by four bonds the shapes of the figure do not always give the numbers in general use, as in `inDoubt`)
  const doubt = atoms.some((_, i) => own.around[i].length > 3);
  const ways = doubt || n.ownAll || !n.mancude ? [] : n.cands.map((cd) => ({ atoms: cd.atoms.map((a) => atoms[a]), locants: cd.locants.map(written) }));
  return { ways, sizes: sys.rings.map((r) => own.rings[r].length), open: !!n.open };
}

/** A ring system's candidates, where names are asked for with a fused one that has no name as such numbered by von Baeyer's descriptor: a name, not the preferred one. */
function systemNumbering(c: Ctx, k: number): SystemNumbering {
  const n = numberedByKind(c, k);
  const sys = c.systems[k];
  const none = n.ownAll === "not built" || (!!c.fusedName && n.mancude && !n.hold && sys.rings.length > 1 && !c.fusedName(n.cands[0].atoms, n.cands[0].locants.map(written)));
  if (!c.laid || !none) return n;
  const plainly = vonBaeyer(sys.atoms, (a) => c.around[a]);
  return plainly?.length ? { cands: byDescriptor(c, sys.atoms, plainly), mancude: false, indicated: 0, ownAll: null, open: true } : n;
}

/** The atoms in the order of a descriptor: the heteroatoms after the hydrocarbon's numbering, the set, then by seniority (P-23.3.2.1, .2). */
function byDescriptor(c: Ctx, atoms: readonly number[], found: readonly { order: number[] }[]): Candidate[] {
  return heteroLow(c, atoms, found.map((f) => ({ atoms: f.order, keys: f.order.map((_, i) => plain(i + 1).key), locants: f.order.map((_, i) => plain(i + 1).locant) })));
}

function heteroLow(c: Ctx, atoms: readonly number[], cands: Candidate[]): Candidate[] {
  const hetero = atoms.filter((a) => c.input.atoms[a].el !== "C");
  return bySeniorityOrder(c, keepLeast(cands, (cd) => { const key = keyIn(cd); return hetero.map((a) => key.get(a)!); }, compareSets), hetero);
}

/** By its kind's own rules (A4.1 to A4.6): its candidates, whether it is mancude-named, and its count of indicated hydrogen. */
function numberedByKind(c: Ctx, k: number): SystemNumbering {
  const sys = c.systems[k];
  const inOrder = (): Candidate[] => {
    const atoms = [...sys.atoms].sort((p, q) => p - q);
    return [{ atoms, keys: atoms.map((_, i) => plain(i + 1).key), locants: atoms.map((_, i) => plain(i + 1).locant) }];
  };
  if (sys.rings.length === 1) {
    const ring = c.rings[sys.rings[0]];
    const mancude = mancudeNamed(c, ring, 1);
    return { cands: heteroRingRules(c, ringCandidates(ring)), mancude, indicated: mancude ? indicatedCount(c, ring) : 0, ownAll: null };
  }
  const parts = c.word ? spiroParts(c, sys, c.word) : null;
  if (parts) {
    if (!parts.cands.length) return { cands: inOrder(), mancude: false, indicated: 0, ownAll: "not built" };
    return { cands: parts.cands, mancude: true, indicated: indicatedCount(c, parts.hold), ownAll: null, hold: parts.hold, ...(parts.open ? { open: true } : {}) };
  }
  const table = tableCandidates(c, sys.atoms);
  if (table.length) return { cands: table, mancude: true, indicated: indicatedCount(c, sys.atoms), ownAll: null };
  const two = twoRingFused(c, sys);
  if (two.length) {
    const ruled = fusedRules(c, two, sys.atoms);
    const open = !!c.laid && new Set(ruled.map((cd) => saidOf(c, cd))).size > 1;
    return { cands: open ? meetingFirst(c, ruled, sys) : ruled, mancude: true, indicated: indicatedCount(c, sys.atoms), ownAll: null, ...(open ? { open } : {}) };
  }
  const bridged = vonBaeyerKind(c, sys);
  const over = bridged === "bridged fused" && c.bridged ? c.bridged(sys.atoms, (atoms) => numberedAlone(c, atoms)) : null;
  if (over) {
    const { word, of, sure } = over;
    const cands = over.ways.map(({ way, bridge, of: under }): Candidate => {
      const locants = way.locants.map((l): Locant => ((p) => (p[1] ? { base: p[0], sup: p[1] } : { base: p[0] }))(l.split("^")));
      const next = Math.max(...way.locants.map((l) => parseInt(l, 10))) + 1;
      const own = bridge.map((_, i) => plain(next + i));
      return { atoms: [...way.atoms, ...bridge], keys: [...locants.map((l) => keyOfText(l.base, l.sup)), ...own.map((p) => p.key)], locants: [...locants, ...own.map((p) => p.locant)], bridge: { word, of: under } };
    });
    return { cands, mancude: true, indicated: indicatedCount(c, of), ownAll: null, hold: [...of], ...(sure ? {} : { open: true }) };
  }
  if (bridged) {
    const found = vonBaeyer(sys.atoms, (a) => c.around[a]);
    if (!found || !found.length) return { cands: inOrder(), mancude: false, indicated: 0, ownAll: found ? "not built" : "over the budget" };
    const cands = byDescriptor(c, sys.atoms, found);
    // (the page's numbers of a bridged fused system are those of its preferred name; its von Baeyer name is a name all the same)
    const fusedToo = bridged === "bridged fused";
    return { cands, mancude: false, indicated: 0, ownAll: fusedToo && !c.laid ? "not built" : null, ...(fusedToo ? { open: true } : {}) };
  }
  const spiro = spiroCandidates(c, sys);
  if (spiro === "over the budget") return { cands: inOrder(), mancude: false, indicated: 0, ownAll: spiro };
  if (spiro && spiro.length) return { cands: heteroLow(c, sys.atoms, spiro), mancude: false, indicated: 0, ownAll: null };
  const own = c.laid ? laidOut(c, sys) : null;
  if (own && !inDoubt(c, own.cands[0], sys)) {
    // (the rules at hand show no figure with a carbon that three rings share by four bonds: a name, not said to be the preferred one)
    const four = heldByFour(c, sys.atoms).length > 0;
    return { cands: own.cands, mancude: true, indicated: indicatedCount(c, sys.atoms), ownAll: null, ...(own.by || four ? { open: true } : {}) };
  }
  // (fused, its numbers in doubt: by von Baeyer's descriptor, which says the rings without them)
  const plainly = own && vonBaeyer(sys.atoms, (a) => c.around[a]);
  if (plainly?.length) return { cands: byDescriptor(c, sys.atoms, plainly), mancude: false, indicated: 0, ownAll: null, open: true };
  // (with a ring that the figure of the shapes does not show: a name, not said to be the preferred one)
  const large = c.laid ? threeLarge(c, sys) : null;
  if (large) return { cands: large, mancude: true, indicated: indicatedCount(c, sys.atoms), ownAll: null, open: true };
  // (a system of another kind - fused rings past the table, a spiro system with a fused or bridged part: not built)
  return { cands: inOrder(), mancude: false, indicated: 0, ownAll: "not built" };
}

/**
 * The numberings of a fused ring system given alone, by the table or by the rules for two rings, whatever double bonds it has: each its
 * atoms in the order of their locants. The one place that says them, for the page's numbers and for names (lib/chem/names). Null where
 * Meno does not number such a system. `laid`: one without a row too, by its orientation, for names alone.
 */
export function fusedNumberings(input: LocantsInput, laid = false): { atoms: number[]; locants: string[] }[] | null {
  const c: Ctx = { ...contextOf(input), laid };
  if (c.systems.length !== 1 || c.systems[0].rings.length < 2 || c.systems[0].atoms.length !== input.atoms.length) return null;
  const n = systemNumbering(c, 0);
  return n.ownAll || !n.mancude ? null : n.cands.map((cd) => ({ atoms: cd.atoms, locants: cd.locants.map(written) }));
}

/**
 * The numbering of a fused system that is named from its parts (P-25.3.1.3), its atoms in the order of their locants: by the rule, or the
 * table's where its entry has the very `name`, its final e there or dropped before a vowel ("...phenanthren-3-ol"). "own": it has a name whose numbers go against the rule (carbazole, purine), so that
 * a locant beside the name from its parts could be either's. Null where it is not numbered.
 */
export function fusionNumbering(input: LocantsInput, name: string): { atoms: number[]; locants: string[] } | "own" | null {
  const c = contextOf(input);
  if (c.systems.length !== 1 || c.systems[0].rings.length < 2 || c.systems[0].atoms.length !== input.atoms.length) return null;
  const table = tableCandidates(c, c.systems[0].atoms)[0];
  const by = (cd: Candidate) => ({ atoms: cd.atoms, locants: cd.locants.map(written) });
  if (table && LOCANT_PARENTS.some((e) => (e.name === name || e.name === `${name}e`) && e.atoms.length === input.atoms.length)) return by(table);
  const out = laidOut(c, c.systems[0]);
  const laid = out?.cands;
  const own = laid ?? twoLarge(c, c.systems[0]) ?? threeLarge(c, c.systems[0]);
  if (!own || (out && inDoubt(c, own[0], c.systems[0], out.by === null))) return null;
  if (!table) return by(own[0]);
  const of = ({ atoms, locants }: Candidate) => atoms.map((a, k) => `${input.atoms[a].el}${written(locants[k])}:${c.around[a].map((b) => written(locants[atoms.indexOf(b)])).sort().join()}`).sort().join(" ");
  return of(table) === of(own[0]) ? by(own[0]) : "own";
}

/**
 * Two rings of which one has more than eight atoms, which the figure of P-25.3.2.3.1 does not show: side by side in one row they stand alike
 * every way round, so the rules for the numbers alone decide (P-25.3.3.1.1, P-25.3.3.1.2). Null where these leave two that are said differently.
 */
function twoLarge(c: Ctx, sys: { atoms: number[]; rings: number[] }): Candidate[] | null {
  if (!sys.rings.some((r) => c.rings[r].length > 8)) return null;
  const all = twoRingFused(c, sys);
  const left = all.length ? meetingFirst(c, fusedRules(c, all, sys.atoms), sys) : [];
  return left.length && new Set(left.map((cd) => saidOf(c, cd))).size === 1 ? left : null;
}

/** Three rings of which one has more than eight atoms (`aboutLarge`): null where the numbers that the rules choose are not ones that every shape of it leaves. */
function threeLarge(c: Ctx, sys: { atoms: number[]; rings: number[] }): Candidate[] | null {
  const ways = aboutLarge(sys.rings.map((r) => c.rings[r]), (a) => c.input.atoms[a].el === "C");
  if (!ways) return null;
  const sure = new Set<Candidate>();
  const all = ways.map((w) => {
    const cd = inOrder(w.numbers);
    if (w.sure) sure.add(cd);
    return cd;
  });
  const left = meetingFirst(c, fusedRules(c, all, sys.atoms), sys);
  return left.some((cd) => sure.has(cd)) && new Set(left.map((cd) => saidOf(c, cd))).size === 1 ? left : null;
}

/** A numbering with its atoms in the order of their locants. */
function inOrder(w: Numbered): Candidate {
  const keys = w.locants.map((l) => keyOfText(l.base, l.sup));
  const order = w.atoms.map((_, k) => k).sort((p, q) => compareKeys(keys[p], keys[q]));
  return { atoms: order.map((k) => w.atoms[k]), locants: order.map((k) => w.locants[k]), keys: order.map((k) => keys[k]) };
}

/**
 * Whether the numbers of a system with a carbon that three rings share hang on two rings of five standing flat on each other, which the shapes of
 * the figure allow (P-25.3.2.3.1) and the numbers in general use do not go by: "pentaleno[1,6a-c]pyran" has its oxygen at 2, and by them at 8.
 * So too where a ring of three is at that carbon and there are more than three rings: "cyclopropa[c]pyrrolo[3,2-e]indole" is in use with other
 * numbers than the shapes give, and not with one set of them.
 * And where there are six rings or more: which of them lie in the row hangs on a figure that the rules do not show. Such a system gets no fused name; one that
 * is given to read (`settled`) is numbered where no rule of `OPEN` was needed, whichever way the rings of five lie: then there is no other numbering to mean.
 */
function inDoubt(c: Ctx, own: Candidate, { atoms, rings }: Ctx["systems"][number], settled = false): boolean {
  const shared = heldByFour(c, atoms);
  if (!shared.length) return false;
  const many = rings.length > 5;
  if (many && !settled) return true;
  if (rings.length > 3 && rings.some((r) => c.rings[r].length === 3 && shared.some((a) => c.rings[r].includes(a)))) return true;
  const apart = laidOut(c, { atoms, rings }, false);
  return !apart || (many && apart.by !== null) || saidOf(c, apart.cands[0]) !== saidOf(c, own);
}

/** The atoms of a system that hold four others of it: a carbon that three rings share, not a sulfone's S nor one with two methyls. */
function heldByFour(c: Pick<Ctx, "around">, atoms: readonly number[]): number[] {
  const own = new Set(atoms);
  return atoms.filter((a) => c.around[a].filter((b) => own.has(b)).length > 3);
}

/** The rules of the numbering whose words leave more than one reading: what one of them decides is a name, not the preferred one. */
const OPEN = ["P-25.3.2.3.3 (c)", "P-25.3.2.3.3 (d)", "P-25.3.3.1.2 (d)", "P-25.3.2.3.1"] as const;
/** The place in it of what decides where no other rule does. */
const LEFT = 3;
/** `by`: the last of the rules in `OPEN` that the numbering needs; null where the others decide it by themselves. */
type LaidOut = { cands: Candidate[]; by: (typeof OPEN)[number] | null };

/** A numbering as it is said: two with the same words differ in nothing that a name could show. */
function saidOf(c: Pick<Ctx, "input">, cd: Candidate): string {
  const at = new Map(cd.atoms.map((a, k) => [a, k]));
  const bonds = c.input.bonds.filter((b) => at.has(b.a) && at.has(b.b));
  return `${cd.atoms.map((a, k) => `${c.input.atoms[a].el}${written(cd.locants[k])}`).join()} ${bonds.map((b) => [at.get(b.a)!, at.get(b.b)!].sort((p, q) => p - q).join("-")).sort().join()}`;
}

/** A heteroatom where rings meet before another of its kind, P-25.3.3.1.2 (d). */
function meetingFirst(c: Pick<Ctx, "input" | "rings">, cands: Candidate[], sys: { atoms: readonly number[]; rings: readonly number[] }): Candidate[] {
  const meets = sys.atoms.filter((a) => c.input.atoms[a].el !== "C" && sys.rings.filter((r) => c.rings[r].includes(a)).length > 1);
  return keepLeast(cands, (cd) => { const k = keyIn(cd); return meets.map((a) => k.get(a)!); }, compareSets);
}

/** More fused rings than this are not laid out: each way round compares every place of every ring. */
const MOST_LAID_RINGS = 40;

/**
 * A fused system of any rings of three to eight atoms numbered by its orientation (P-25.3.2.3, P-25.3.3.1): for the names that say what it is
 * fused from, and which rule decided. Null where the rules built leave two numberings of different compounds, or the shapes its rings are
 * given decide. `flatFives`: whether two rings of five may stand one on the other, the side between them level. `bothUpright`: whether a ring
 * of seven is only laid as the figure has it. Numbers that hang on its other way, with one side upright, are those in general use, as
 * "4-hydroxydinaphtho[2,1-d:1',2'-f][1,3,2]dioxaphosphepine" has them: they are taken, as a rule left open. `overLevel`: whether two rings that
 * share no bond may lie on a ring of eight either side of its level side, as its figure lets them. In general use they do not: the same holds.
 */
export function laidOut(c: Pick<Ctx, "input" | "rings">, sys: { atoms: readonly number[]; rings: readonly number[] }, flatFives = true, bothUpright = false, overLevel = false): LaidOut | null {
  if (sys.rings.length > MOST_LAID_RINGS) return null;
  const said: { cands: Candidate[]; key: string; open: number }[] = [];
  const ways = [false, true].map((free) => orientations(sys.rings.map((r) => c.rings[r]), (a) => c.input.atoms[a].el === "C", free, flatFives, bothUpright, overLevel));
  if (ways.some((w) => !w)) return null;
  // (one answer each: no ring is out of shape, and a ring of four alone can make them two. The figure has it square, the numbers in general use,
  // "2a,4a,7a,7b" of cyclobuta[e]indene, are those of it leaning: these are taken, as a rule left open)
  const leaning = ways.every((w) => w!.length === 1) && sys.rings.some((r) => c.rings[r].length === 4);
  for (const all of ways.flatMap((w) => w!)) {
    const ruled = (ways: readonly Numbered[]) => fusedRules(c as Ctx, ways.map(inOrder), sys.atoms);
    const before = all.map((ways) => ways && ruled(ways));
    const cands = meetingFirst(c, before[2]!, sys);
    const key = saidOf(c, cands[0]);
    const same = (left: Candidate[] | null) => !!left && left.every((cd) => saidOf(c, cd) === key);
    if (!same(cands)) return null;
    // (the first of the rules after which no other numbering is left)
    const settled = before.findIndex(same);
    said.push({ cands, key, open: settled < 0 ? LEFT : settled });
  }
  if (said.some((s) => s.key !== said[0].key)) return leaning ? { cands: said[1].cands, by: "P-25.3.2.3.1" } : null;
  const by = OPEN[Math.max(...said.map((s) => s.open)) - 1] ?? null;
  if (by || bothUpright || overLevel) return { cands: said[0].cands, by };
  const has = (size: number) => sys.rings.some((r) => c.rings[r].length === size);
  const figured = [...(has(7) ? [laidOut(c, sys, flatFives, true)] : []), ...(has(8) ? [laidOut(c, sys, flatFives, false, true)] : [])];
  if (figured.some((o) => !o || saidOf(c, o.cands[0]) !== said[0].key)) return { cands: said[0].cands, by: "P-25.3.2.3.1" };
  return { cands: said[0].cands, by: figured.map((o) => o!.by).find((rule) => rule) ?? null };
}
const written = (l: Locant) => l.base + (l.sup ? `^${l.sup}` : "");

/** A locant primed `primes` times (P-28.2.1, P-15.3: an assembly's second ring, a multiplied parent's second). */
function primed(cands: Candidate[], primes: number): Candidate[] {
  if (!primes) return cands;
  return cands.map((cd) => ({
    atoms: cd.atoms,
    locants: cd.locants.map((l) => ({ ...l, base: l.base + "'".repeat(primes) })),
    keys: cd.keys.map((k) => [k[0], k[1] ?? 0, primes, k[3] ?? 0]),
  }));
}

/**
 * A ring assembly numbered (A4.7; P-28.2.1, P-28.3.1): each ring its usual way with its junctions as low as its numbering allows; two rings,
 * the first unprimed and the second primed (which is which left to A5); three to six, composite locants - the ring's number along the row,
 * the atom's own locant as a superscript - both directions along the row tried.
 */
function assemblyCandidates(c: Ctx, parts: readonly number[][], systems: readonly number[]): { cands: Candidate[]; numberings: SystemNumbering[] } {
  const numberings = systems.map((k) => systemNumbering(c, k));
  const own = parts.map((part, i) => {
    const set = new Set(part);
    const junctions = part.filter((a) => c.around[a].some((b) => !set.has(b) && parts.some((q, j) => j !== i && q.includes(b))));
    return keepLeast(numberings[i].cands, (cd) => { const key = keyIn(cd); return junctions.map((a) => key.get(a)!); }, compareSets).slice(0, 8);
  });
  // (where the rings are joined, in the order the name says it: the lowest places, then the lowest in that order, before anything else)
  const joints = (row: readonly number[]) => row.slice(1).flatMap((j, k) => parts[row[k]].flatMap((a) => c.around[a].filter((b) => parts[j].includes(b)).flatMap((b) => [a, b])));
  const lowest = (all: { row: readonly number[]; cand: Candidate }[]) => {
    const keys = (x: { row: readonly number[]; cand: Candidate }) => { const key = keyIn(x.cand); return joints(x.row).map((a) => key.get(a)!); };
    return keepLeast(keepLeast(all, keys, compareSets), keys, (p, q) => p.map((k, i) => compareKeys(k, q[i])).find((d) => d) ?? 0).map((x) => x.cand);
  };
  const out: { row: readonly number[]; cand: Candidate }[] = [];
  if (parts.length === 2) {
    for (const [first, second] of [[0, 1], [1, 0]]) {
      for (const a of own[first]) for (const b of primed(own[second], 1)) out.push({ row: [first, second], cand: { atoms: [...a.atoms, ...b.atoms], keys: [...a.keys, ...b.keys], locants: [...a.locants, ...b.locants] } });
    }
    return { cands: lowest(out), numberings };
  }
  for (const row of [parts.map((_, i) => i), parts.map((_, i) => parts.length - 1 - i)]) {
    let combos: Candidate[] = [{ atoms: [], keys: [], locants: [] }];
    row.forEach((i, ringNo) => {
      const next: Candidate[] = [];
      for (const base of combos) {
        for (const cd of own[i]) {
          next.push({
            atoms: [...base.atoms, ...cd.atoms],
            keys: [...base.keys, ...cd.keys.map((k) => [ringNo + 1, k[0], k[1] ?? 0, k[3] ?? 0])],
            locants: [...base.locants, ...cd.locants.map((l) => ({ base: String(ringNo + 1), sup: l.base }))],
          });
        }
      }
      combos = next.slice(0, 4096);
    });
    out.push(...combos.map((cand) => ({ row, cand })));
  }
  return { cands: lowest(out), numberings };
}

/**
 * A unit numbered by its own rules (A4) and then A5, within the molecule: `parent` is the set whose hanging atoms count as its substituents.
 * `attach`, for a substituent's unit: its atom of attachment, given the lowest locant its numbering and its ring's
 * indicated hydrogen allow (P-29.2, P-14.4) before A5's step 3.
 * `link`, for a multiplied parent: the atom the linking group hangs from, as low as its numbering allows (P-15.3.1.3) before A5; `primes`,
 * its primes.
 */
function numberUnit(c: Ctx, unit: Unit, parent: ReadonlySet<number>, attach?: number, link?: number, primes = 0, charge = false): { cand: Candidate; own: { atoms: number[]; why: OwnWhy } | null; left: readonly Candidate[]; as: NumberedAs; open?: true } {
  let cands: Candidate[];
  let mancude = false;
  let indicated = 0;
  let ownAll: OwnWhy | null = null;
  let parts: number[][] | undefined;
  let open: true | undefined;
  if (unit.kind === "ring") {
    const n = systemNumbering(c, unit.ringSystem!);
    ({ cands, mancude, indicated, ownAll, open } = n);
    if (n.hold) parts = [n.hold];
  } else if (unit.kind === "assembly") {
    parts = unit.parts!;
    const a = assemblyCandidates(c, parts, unit.systems!);
    cands = a.cands;
    // (named as its components are: a biphenyl that keeps a benzene ring is mancude-named)
    mancude = a.numberings.some((n) => n.mancude);
    ownAll = a.numberings.find((n) => n.ownAll)?.ownAll ?? null;
    open = a.numberings.find((n) => n.open)?.open;
    if (parts.length > 6) ownAll = "not built";
  } else {
    cands = chainCandidates(unit.atoms);
  }
  cands = primed(cands, primes);
  // (a ring's indicated hydrogen goes before its free valence, P-14.4: 1H-pyrazol-5-yl, not 2H-pyrazol-3-yl)
  if (attach != null && mancude && indicated && unit.kind === "ring") {
    cands = keepLeast(cands, (cd) => indicatedSet(c, cd.bridge?.of ?? parts?.[0] ?? unit.atoms, cd, indicated), (p, q) => (p && q ? compareSets(p, q) : p ? -1 : q ? 1 : 0));
  }
  if (attach != null && cands.length > 1) cands = keepLeast(cands, (cd) => [keyIn(cd).get(attach)!], compareSets);
  // (the link low, unless the unit holds a principal group: that comes first - 4,4'-azanediyldibenzonitrile, P-14.4 (c) - and the link
  //  then as a substituent; a ring's charge comes before the groups, P-73.5.3.2, P-74.1.2)
  const holdsPrincipal = !!c.principal?.some((g) => heldIn(c, g, new Set(unit.atoms)) != null);
  if (link != null && cands.length > 1 && (!holdsPrincipal || charge)) cands = keepLeast(cands, (cd) => [keyIn(cd).get(link)!], compareSets);
  const as: NumberedAs = { atoms: unit.atoms, mancude, indicated, parts, spiro: unit.kind === "ring" && !!parts };
  if (ownAll) return { cand: cands[0], own: { atoms: [...cands[0].atoms], why: ownAll }, left: cands, as };
  let r = a5(c, cands, as, parent, attach != null ? 3 : 1);
  // (for a name the link is as low as the principal groups allow, before the other groups, P-15.3.1.3; what else it would change is not settled)
  if (c.laid && link != null && holdsPrincipal && cands.length > 1) {
    const at = (cd: Candidate) => keyIn(cd).get(link)!;
    const held = (cd: Candidate) => unit.atoms.filter((a) => c.principal!.some((g) => (g.carbon != null && unit.atoms.includes(g.carbon) ? g.carbon : g.at) === a || (!unit.atoms.includes(g.at) && c.around[a].includes(g.at)))).map((a) => keyIn(cd).get(a)!).sort(compareKeys);
    const first = r.left[0];
    const same = cands.filter((cd) => compareSets(held(cd), held(first)) === 0);
    const low = keepLeast(same, (cd) => [at(cd)], compareSets);
    if (low.length && compareSets([at(low[0])], [at(first)]) < 0) { r = a5(c, low, as, parent, 1); open = true; }
    else r = { ...r, left: keepLeast(r.left, (cd) => [at(cd)], compareSets) };
  }
  return { cand: r.left[0], own: r.own, left: r.left, as, ...(open ? { open } : {}) };
}

// ---------------------------------------------------------------- A6: the order 1 to N

/**
 * The atoms of a substituent, from its atom of attachment `x`, in order (A6.3): its own unit - the ring system holding x, the longest chain of
 * acyclic carbons holding x, or x alone - numbered with x as low as it allows, then its own substituents in turn.
 */
function substituentOrder(c: Ctx, x: number, taken: Set<number>, own: { atom: number; why: OwnWhy }[]): number[] {
  const el = (a: number) => c.input.atoms[a].el;
  let unit: Unit;
  if (c.inRing[x]) unit = { kind: "ring", atoms: c.systems[c.systemOf[x]].atoms, ringSystem: c.systemOf[x] };
  else if (el(x) === "C") {
    // (the longest chain of acyclic carbons that holds x, more multiple bonds on a tie)
    let chains = longestChains(c, [...allFrom(c, x, taken)], (a) => el(a) === "C" && !c.inRing[a] && !taken.has(a)).filter((p) => p.includes(x));
    if (!chains.length) chains = [[x]];
    chains = leastByList(chains, (p) => unsaturation(c, p));
    unit = { kind: "chain", atoms: chains[0] };
  } else unit = { kind: "atom", atoms: [x] };
  const set = new Set(unit.atoms);
  for (const a of unit.atoms) taken.add(a);
  const r = numberUnit(c, unit, set, x);
  if (r.own) for (const a of r.own.atoms) own.push({ atom: a, why: r.own.why });
  return [...r.cand.atoms, ...hangingOrder(c, r.cand, set, taken, own)];
}

/** The atoms reachable from `x` through atoms not yet taken. */
function allFrom(c: Ctx, x: number, taken: ReadonlySet<number>): Set<number> {
  const seen = new Set([x]);
  const queue = [x];
  while (queue.length) {
    const u = queue.shift()!;
    for (const v of c.around[u]) {
      if (seen.has(v) || taken.has(v)) continue;
      seen.add(v);
      queue.push(v);
    }
  }
  return seen;
}

/** A unit's substituents in order (A6.2): by the locant they hang from; two on one atom, a ring before a chain, the larger first. */
function hangingOrder(c: Ctx, cand: Candidate, unit: ReadonlySet<number>, taken: Set<number>, own: { atom: number; why: OwnWhy }[]): number[] {
  const out: number[] = [];
  for (const a of cand.atoms) {
    const firsts = c.around[a].filter((b) => !unit.has(b) && !taken.has(b));
    const away = new Set([...taken, ...unit]);
    // (a group's text only where two on this atom tie on the rest: worked out once each, and never for an atom with one group - a long
    //  chain's walk stays linear)
    const texts = new Map<number, string>();
    const text = (b: number) => texts.get(b) ?? texts.set(b, groupText(c, b, away)).get(b)!;
    const sized = firsts.length < 2 ? firsts.map((b) => ({ b, ring: 0, size: 0 })) : firsts.map((b) => ({ b, ring: c.inRing[b] ? 0 : 1, size: allFrom(c, b, away).size }));
    sized.sort((p, q) => p.ring - q.ring || q.size - p.size || (text(p.b) < text(q.b) ? -1 : text(p.b) > text(q.b) ? 1 : p.b - q.b));
    for (const { b } of sized) {
      if (taken.has(b)) continue;
      out.push(...substituentOrder(c, b, taken, own));
    }
  }
  return out;
}

/**
 * The locants of one connected molecule whose parent's numbers are given (`given`, by atom; null for an atom of the parent that has none):
 * a class's own (./classLocants). The order is made as `locants` makes it: the plain numbers, then the lettered, primed and superscript
 * ones, then the parent's atoms with no number - whose order is Meno's own - then each group hanging from the parent.
 */
export function locantsGiven(input: LocantsInput, given: ReadonlyMap<number, Locant | null>): Locants {
  const c = contextOf(input);
  const own: { atom: number; why: OwnWhy }[] = [];
  const keyOf = (l: Locant): number[] => [l.sup || !/^\d+$/.test(l.base) ? 1 : 0, (l.base.match(/'/g) ?? []).length, parseInt(l.base, 10), l.sup ? parseInt(l.sup, 10) : 0, l.base.replace(/[\d']/g, "").charCodeAt(0) || 0];
  const before = (p: number[], q: number[]) => p.reduce((d, x, i) => d || x - q[i], 0);
  const atoms = [...given.keys()].sort((a, b) => {
    const [p, q] = [given.get(a), given.get(b)];
    return p && q ? before(keyOf(p), keyOf(q)) : p ? -1 : q ? 1 : a - b;
  });
  for (const a of atoms) if (!given.get(a)) own.push({ atom: a, why: "needs the name" });
  const unit = new Set(atoms);
  const order = [...atoms, ...hangingOrder(c, { atoms, keys: [], locants: [] }, unit, new Set(unit), own)];
  const had = new Set(order);
  input.atoms.forEach((_, a) => c.heavy[a] && !had.has(a) && order.push(a));
  const place = new Map(order.map((a, k) => [a, k + 1]));
  const locant = input.atoms.map((_, i) => given.get(i) ?? null);
  const said = new Set<number>();
  return { order, locant, shown: input.atoms.map((_, i) => locant[i] ?? { base: String(place.get(i) ?? 0) }), own: own.filter((o) => !said.has(o.atom) && !!said.add(o.atom)) };
}

// ---------------------------------------------------------------- the whole

/**
 * Level 2: the principal characteristic group leads (B): `groups` and `principal` set. Its class not built - or a not-built group below it
 * whose carbon ends a chain of carbons, or a charge no principal group has - is given back, and nothing set: level 1's numbering, every atom
 * said as Meno's own.
 */
function lead(c: Ctx, naming = false): Group | "charge" | null {
  const groups = groupsOf(c.input.atoms.map((a, i) => ({ el: a.el, charge: a.charge, hs: hydrogensAt(c, i) })), c.input.bonds.map((b, k) => ({ a: b.a, b: b.b, order: c.orders[k] })), c.inRing, naming);
  if (!groups.length) return null;
  const first = Math.min(...groups.map((g) => g.rank));
  const top = groups.filter((g) => g.rank === first);
  const end = (g: Group) => g.carbon ?? g.at;
  const endsChain = (g: Group) => c.input.atoms[end(g)].el === "C" && !c.inRing[end(g)] && c.around[end(g)].filter((b) => c.input.atoms[b].el === "C").length === 1;
  // (a name can be built on urea and its kin, whose atoms have no numbers of their own, P-66.1.6.1.1, and on hydrazides and amidines)
  const named = (g: Group) => g.built || (naming && g.carbon != null);
  // (below another class these are groups with names of their own, "hydrazinecarbonyl", "carbamimidoyl", P-66.3.2.1, P-66.4.1.3.1, or an end of a chain)
  // (and an acyl group on the O of N-O is "acetyloxy")
  // (=S on a carbon with a halogen, a hydrogen or a hydrazine, below the principal class: "carbonochloridothioyl", P-65.2.1.5)
  const asGroup = (g: Group) => naming && ((g.name === "thio" && !g.built) || (g.name === "pseudoester" && g.rank === CLASS.ketone) || g.carbon != null) && [CLASS.ketone, CLASS.hydrazide, CLASS.amidine, CLASS.guanidine, CLASS.peroxyAcid, CLASS.peroxyEster, CLASS.thioAcid, CLASS.thioEster, CLASS.imidicAcid, CLASS.imidicEster].some((k) => k === g.rank);
  const below = top.find((g) => !named(g)) ?? groups.find((g) => !g.built && g.rank > first && endsChain(g) && !asGroup(g));
  // (B7: a cation or an anion that is not of the principal class - the aminium beside an ester - stands above it: not built)
  if (c.input.atoms.some((a, i) => (a.charge ?? 0) !== 0 && !groups.some((g) => g.rank === first && (g.atoms.includes(i) || g.at === i)) && !neutralInside(c, i))) return "charge";
  if (below) return below;
  c.groups = groups;
  c.principal = top;
  return null;
}

/**
 * The locants of one connected molecule (`input`; its hydrogens are left out of `order` and show nothing here: the map numbers them after
 * the heavy atoms, by the atom each is on). `level` 1: the skeleton's own numbering; level 2 is not built in this part.
 */
export function locants(input: LocantsInput, level: 1 | 2 = 1): Locants {
  const c = contextOf(input);
  const heavyAtoms = input.atoms.map((_, i) => i).filter((i) => c.heavy[i]);
  const own: { atom: number; why: OwnWhy }[] = [];
  const locant: (Locant | null)[] = input.atoms.map(() => null);
  if (!heavyAtoms.length) return { order: [], locant, shown: [], own };
  let notBuilt = level === 2 && lead(c) != null;
  const wanted = c.principal?.length ?? 0;
  const pick = c.principal ? parentOf2(c, heavyAtoms) : parentOf(c, heavyAtoms);
  // (esters of one alcohol whose acids are not one parent - esters of different acids, or of identical ones in two orbits: the text has
  //  no single parent for them, B3.2)
  if (c.principal && c.principal.length < wanted && c.principal.every((g) => g.rank === CLASS.carboxylicEster)) notBuilt = true;
  const units = pick.multiplied ?? [pick.unit];
  const parentSet = new Set(units.flatMap((u) => u.atoms));
  // (multiplied parents: each numbered alike, the link's point of attachment as low as it allows, the second primed, the third twice)
  const each = units.map((u, i) => {
    const mine = new Set(u.atoms);
    // (the atom the linking group hangs from: the one whose group outside reaches the other parents)
    const others = new Set(units.filter((v) => v !== u).flatMap((v) => v.atoms));
    const link = units.length > 1 ? u.atoms.find((a) => c.around[a].some((b) => !mine.has(b) && [...allFrom(c, b, mine)].some((x) => others.has(x)))) : undefined;
    return numberUnit(c, u, parentSet, undefined, link, units.length > 1 ? i : 0);
  });
  const numbered = {
    cand: { atoms: each.flatMap((e) => e.cand.atoms), keys: each.flatMap((e) => e.cand.keys), locants: each.flatMap((e) => e.cand.locants) },
    own: each.find((e) => e.own)?.own ?? null,
  };
  if (pick.own) for (const a of heavyAtoms) own.push({ atom: a, why: pick.own });
  if (notBuilt) for (const a of heavyAtoms) own.push({ atom: a, why: "not built" });
  if (numbered.own) for (const a of numbered.own.atoms) own.push({ atom: a, why: numbered.own.why });
  numbered.cand.atoms.forEach((a, k) => (locant[a] = numbered.cand.locants[k]));
  // (A6.1: plain-number locants at their numbers, the rest after them in the order of their keys)
  const parentAtoms = numbered.cand.atoms.map((a, k) => ({ a, key: numbered.cand.keys[k], plain: /^\d+$/.test(numbered.cand.locants[k].base) && !numbered.cand.locants[k].sup }));
  const plainOnes = parentAtoms.filter((p) => p.plain).sort((p, q) => compareKeys(p.key, q.key));
  const others = parentAtoms.filter((p) => !p.plain).sort((p, q) => compareKeys(p.key, q.key));
  const taken = new Set(parentSet);
  const order = [...plainOnes.map((p) => p.a), ...others.map((p) => p.a), ...hangingOrder(c, numbered.cand, parentSet, taken, own)];
  // (anything left - a part the walk did not reach - after, in the molecule's order)
  for (const a of heavyAtoms) if (!order.includes(a)) order.push(a);
  const place = new Map(order.map((a, k) => [a, k + 1]));
  const shown = input.atoms.map((_, i) => locant[i] ?? { base: String(place.get(i) ?? 0) });
  // (each atom once, its first reason)
  const seenOwn = new Set<number>();
  const ownOnce = own.filter((o) => {
    if (seenOwn.has(o.atom)) return false;
    seenOwn.add(o.atom);
    return true;
  });
  return { order, locant, shown, own: ownOnce };
}

/** A unit of a name numbered: its atoms in the order of their locants. */
export type Way = { kind: "ring" | "chain" | "atom" | "assembly"; /** An assembly's rings along the row, each its atoms in the order of their locants. */ rings?: readonly number[][]; atoms: readonly number[]; locants: readonly string[]; principal: readonly Group[]; /** Its numbers were decided by a rule that the text leaves open to more than one reading (`laidOut`). */ open?: true; /** A chain with atoms other than carbon in it, named by replacement (P-15.4.3). */ replaced?: true; /** The two parts of a spiro name, in order. */ spiro?: readonly SpiroPart[]; bridge?: BridgedPart };
/** `parents`, `substituent`: every unit and numbering the rules that need no name leave (P-44, P-14.4 (a) to (f), P-45.2.2, P-46.1 (a) to (l)). */
export type Naming = {
  parents: Way[];
  /** Identical parents the rules would multiply (P-45.1.1), or a set of them: each is in `parents`, and named alone it is not the preferred name. */
  multiplied: boolean;
  /** By another reading of the rules on isotopes and configuration another parent is the senior one: the name is not said to be preferred. */
  parentOpen?: true;
  /** How many groups of the principal class there are, on any parent. */
  top: number;
  /** How many esters there are: where one parent does not hold them all, several acids could be it (P-65.6.3.3.4). */
  acids: number;
  /** The ways of the substituent held by its atom `x`, whose bond is to `from`; a carboxy or cyano carbon is never in its chain. */
  substituent: (x: number, from: number) => Way[];
};

/**
 * Level 3: what a name is written from - the units and numberings of level 2 with every tie left open that the name has to settle (the order
 * of citation, P-14.4 (g), P-45.2.3; the order of names, P-45.5), or why there are none. Where only the parent has no numbers its
 * substituents have theirs all the same: a parent of a class is numbered elsewhere. `within`: the atoms of the ring that is the parent
 * whatever the others are, the one with a cation's charge (P-73.7 (a)); `prefixed`: no group of it has an ending, for a class that stands
 * before them all, and the parent is the row of like rings that `within` is in; `linked`: the atom of the parent that a middle between like
 * parents hangs from, its place the lowest after those of the principal groups (P-15.3.1.3); `charged`: the atom of the parent that holds a charge,
 * its place the lowest before theirs (P-73.5.3.2, P-74.1.2).
 */
export function namingOf(input: LocantsInput & { within?: readonly number[]; prefixed?: boolean; only?: number; linked?: number; charged?: number }, word?: WordOf, bridged?: BridgedOf, fusedName?: FusedName): Naming | { stopped: Group | "charge" | OwnWhy; substituent?: Naming["substituent"] } {
  const c: Ctx = { ...contextOf(input), laid: true, word, bridged, fusedName };
  const heavyAtoms = input.atoms.map((_, i) => i).filter((i) => c.heavy[i]);
  const stop = lead(c, true);
  if (stop) return { stopped: stop };
  if (input.prefixed) c.principal = undefined;
  if (input.only != null) c.principal = (c.groups ?? []).filter((g) => (g.rank === CLASS.amine || g.rank === CLASS.imine) && g.atoms.includes(input.only!));
  const top = c.principal ?? [];
  const row = input.prefixed ? assembliesOf(c, c.systems.map((_, k) => k)).find((r) => r.includes(c.systemOf[input.within![0]])) : undefined;
  const within = row ? row.flatMap((k) => c.systems[k].atoms) : input.within;
  const pick = top.length ? parentOf2(c, heavyAtoms) : parentOf(c, within ? heavyAtoms.filter((i) => within.includes(i)) : heavyAtoms);
  const waysOf = (units: readonly Unit[], parent: boolean, attach?: number): Way[] | OwnWhy => {
    const out: Way[] = [];
    for (const u of units) {
      const set = new Set(u.atoms);
      // (three acids hung on a chain that holds none of their carbons, B2.3, or the groups that the unit holds)
      const inside = top.some((g) => g.carbon != null && set.has(g.carbon));
      c.principal = parent ? top.filter((g) => heldIn(c, g, set) != null && (u.kind === "ring" || !inside || g.carbon == null || set.has(g.carbon))) : undefined;
      const low = input.linked ?? input.charged;
      const n = numberUnit(c, u, set, attach, parent && low != null && set.has(low) ? low : undefined, 0, input.linked == null);
      if (n.own && n.own.why !== "needs the name") return n.own.why;
      for (const cd of n.left) out.push({ kind: u.kind, atoms: cd.atoms, locants: cd.locants.map(written), principal: c.principal ?? [], ...(n.open ? { open: n.open } : {}), ...(cd.spiro ? { spiro: cd.spiro } : {}), ...(cd.bridge ? { bridge: cd.bridge } : {}), ...(u.parts ? { rings: u.parts.map((_, k) => cd.atoms.slice((k * cd.atoms.length) / u.parts!.length, ((k + 1) * cd.atoms.length) / u.parts!.length)) } : {}) });
    }
    return out;
  };
  const never = new Set((c.groups ?? []).filter((g) => g.carbon != null && (g.rank === CLASS.carboxylicAcid || g.rank === CLASS.nitrile)).map((g) => g.carbon!));
  const substituent = (x: number, from: number): Way[] => {
    c.principal = undefined;
    const el = (a: number) => input.atoms[a].el;
    if (c.inRing[x]) {
      // (rings of one kind joined in a row are one group, P-28.2.1: the row on this side of its bond)
      const side = new Set(allFrom(c, x, new Set([from])));
      const row = assembliesOf(c, c.systems.map((_, k) => k).filter((k) => c.systems[k].atoms.every((a) => side.has(a)))).find((r) => r.includes(c.systemOf[x]));
      const unit: Unit = row
        ? { kind: "assembly", atoms: row.flatMap((k) => c.systems[k].atoms), systems: row, parts: row.map((k) => c.systems[k].atoms) }
        : { kind: "ring", atoms: c.systems[c.systemOf[x]].atoms, ringSystem: c.systemOf[x] };
      const ways = waysOf([unit], false, x);
      return typeof ways === "string" ? [] : ways;
    }
    if (el(x) !== "C") return [];
    const reach = [...allFrom(c, x, new Set([from]))];
    let chains = longestChains(c, reach, (a) => a === x || (el(a) === "C" && !c.inRing[a] && !never.has(a)), x);
    chains = leastByList(chains, (p) => unsaturation(c, p));
    const ways = waysOf(mostSubstituted(c, chains.map((atoms): Unit => ({ kind: "chain", atoms })), x).map((s) => s.u), false, x);
    return typeof ways === "string" ? [] : ways;
  };
  if (pick.own && pick.own !== "needs the name") return { stopped: pick.own, substituent };
  const tied = (c.tied ?? []).some((u) => u.atoms === pick.unit.atoms) ? c.tied! : [pick.unit];
  const parents = waysOf(tied, true);
  if (typeof parents === "string") return { stopped: parents, substituent };
  return { parents, multiplied: !!pick.multiplied || !!c.someAlike, ...(c.parentOpen ? { parentOpen: true as const } : {}), top: top.length, acids: top.filter((g) => g.rank === CLASS.carboxylicEster || g.rank === CLASS.peroxyEster).length, substituent };
}
