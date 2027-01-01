/**
 * A molecule's bond orders estimated from where its atoms stand - for a
 * file of coordinates, with or without its hydrogens (docs/WORKSPACE.md,
 * *Hydrogens and bond orders*). Three kinds of evidence, weighed together:
 *
 * - **Lengths.** A bond's length set against the sums of its atoms'
 *   single-, double- and triple-bond covalent radii (./elements,
 *   Pyykkö's) reads as an order between one and three: 1.39 Å between two
 *   carbons is about one and a half.
 * - **Shapes.** What an atom's neighbours make of it: a carbon with four is
 *   saturated; with three in a plane, it has one double bond, pyramidal,
 *   none; with two in a line, a triple bond or two doubles. Where the
 *   molecule has its hydrogens, each atom's valence says it exactly.
 * - **Rings.** A flat five- or six-membered ring that is aromatic - 4n+2
 *   electrons in its ring, each atom's counted by Meno's aromatic rule
 *   (./perception/aromatic `piElectrons`, as a drawing's are) - is how such
 *   a ring is far more often than not: a phosphole's P and a tellurophene's
 *   Te give it their lone pair as a pyrrole's N and a thiophene's S do.
 *
 * - **Groups.** Without its hydrogens, some groups say their bonds whatever
 *   their lengths: a carbon with two oxygens at an end is an acid's, one C=O
 *   and one C-O (`usualOf`). Which oxygen has the C=O stays the lengths'.
 * - **Porphyrins.** Without its hydrogens, a porphyrin told by its shape
 *   (./porphyrinShape) keeps its eleven double bonds in its own rings: one
 *   at each of its twenty carbons, and at two of its N, across from each
 *   other.
 *
 * A length that no bond of its two atoms has is a place that is wrong: it
 * says nothing of an order, nor do the other lengths and the angles there
 * (`misplaced`). What is chosen without them is told (`guessed`).
 *
 * The orders chosen are those, of all an atom's shape allows, that cost
 * least against the lengths, less what aromatic rings bring - a search
 * over each conjugated part. Where no choice gives an atom what its shape
 * plainly asks (a plane carbon left without a double bond) or its valence
 * sets, the estimate is not decided. Pure: atoms and bonds in, orders and
 * formal charges out. (Comparing a bond's length with bond-type radii, and
 * counting a ring's electrons, are as the maintainer's ACCeL does; the code
 * is Meno's own.)
 */
import { elementOf } from "./elements";
import { aromaticAtoms, piElectrons } from "./perception/aromatic";
import { inValenceSums, metal } from "./perception/elements";
import { pairKey, ringSystems } from "./perception/flatRings";
import { valencesAt } from "./perception/hydrogens";
import { porphyrinsIn } from "./porphyrinShape";

export type GeoAtom = { el: string; x: number; y: number; z: number };
export type GeoBond = { a1: number; a2: number };

/**
 * Each bond's order (one to three) and each atom's formal charge; `decided`, whether every atom was given what its shape asks, `open` the
 * atoms of the conjugated parts where one was not, `tired` those of them the search gave up on; `misread`, the bonds no two such atoms
 * have the length of, and `guessed`, the bonds that could be double and whose lengths, for those, say nothing.
 */
export type GeometryOrders = { orders: number[]; charges: number[]; decided: boolean; open: number[]; tired: number[]; misread: number[]; guessed: number[] };
/** `hydrogens`: whether every hydrogen is there (else, where any is); `bare`: whether nothing is known of them, so that groups are read by their heavy atoms and wrong lengths left out (else, where `hydrogens` is not); `held`: the atoms bonded to one not given - a ligand's to its chain; `ions`: with its hydrogens, an atom may be an ion's that no neutral compound has - an azolate's N, a thiolate's S, an isocyanide's end carbon, a phosphonium's P; `neutral`: with its hydrogens, no atom takes a charge but a nitro group's pair (`unchargedRange`); `most`: how many nodes the search may visit for one conjugated part. */
export type Within = { hydrogens?: boolean; bare?: boolean; held?: ReadonlySet<number>; ions?: boolean; oxonium?: boolean; neutral?: boolean; most?: number };

/*
 * The angles, flatness and costs below are a heuristic's weights: no
 * literature gives them. Their basis is what they were measured to do
 * (2026-10-21): the 197 molecules of RDKit's NCI sample
 * (Data/NCI/first_200.props.sdf that fit here), laid out by ETKDG and
 * MMFF, all given their orders and charges right - 394 of 394, with their
 * hydrogens and without; and a set of harder groups (nitro, azide, diazo,
 * N-oxide, guanidinium, pyridone, sulfonamide, zwitterions and others),
 * right with their hydrogens but where an anionic nitrogen or carbon
 * leaves them undecided, and without them right but for protonation,
 * which heavy atoms do not say. A change to any of them is measured
 * against both again.
 */
/** An atom's three neighbours in a plane: the sum of its bond angles at least this, in degrees (360 flat, about 328 at a tetrahedron's corner); at most `PYRAMID_SUM`, pyramidal. */
const PLANE_SUM = 350;
const PYRAMID_SUM = 340;
/** Two neighbours in a line: a bond angle at least this open, in degrees; spread as a double bond's carbon's, at least `TRIGONAL` (sp2 about 120, sp3 about 109.5) - in a ring of five or fewer, whose angles are its own, not read. */
const LINE = 165;
const TRIGONAL = 116;
/** A ring flat: none of its torsion angles more than this, in degrees. */
const FLAT = 15;

/** What a plain shape left unmet costs; a carbon spread as a double bond's left without one; a charge an atom takes on; what an aromatic ring brings - half, where a double bond of its leaves it (a pyridone's C=O). */
const UNMET = 2;
const SPREAD = 0.5;
const CHARGED = 0.2;
const AROMATIC = 0.6;

/** A length that no bond of its two atoms has: shorter by this, in angstroms, than their double bond's radii - their triple's, where they could have one; a P's or an S's bonds to O are short of theirs by nature - or longer than their single bond's. */
const TOO_SHORT = 0.15;
const TOO_SHORT_HYPER = 0.25;
const TOO_LONG = 0.25;
/** How far out such a length halves what its atoms' places say, in angstroms; and what is left where they say nothing more. */
const OUT = 0.15;
const TRUSTED = 0.5;
/** What a double bond costs where no length speaks for it; and a double bond of an amidine's carbon to another carbon. */
const PLAIN = 0.5;
const ENE = 0.5;
/** An order read of a length with some double bond in it, at least. */
const SOME_DOUBLE = 1.1;
/** A bond read as single: `orderFromLength` below this (./skeleton `SINGLE_MOST`, by the same measure). */
const SINGLE = 1.36;

/** How many nodes the search may visit for one conjugated part before it gives up. */
const MOST_NODES = 200_000;

/**
 * How many bonds beyond single an atom may have (`min` to `max`): `strong`,
 * whether its shape asks its minimum plainly (left unmet, the estimate is
 * not decided); `exact`, whether its valence sets it, never to be left
 * unmet; `terminalOnly`, whether its extra bonds go only to a heteroatom
 * bonded to nothing else (a sulfonyl's oxygens); `cost`, what a number of
 * extra bonds costs it - a charge it takes on, a shape it fits less well.
 */
type Range = { min: number; max: number; strong?: boolean; exact?: boolean; terminalOnly?: boolean; cost?: (extra: number) => number };

const dist = (a: GeoAtom, b: GeoAtom) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function angle(o: GeoAtom, a: GeoAtom, b: GeoAtom): number {
  const u = [a.x - o.x, a.y - o.y, a.z - o.z];
  const v = [b.x - o.x, b.y - o.y, b.z - o.z];
  const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

function torsion(a: GeoAtom, b: GeoAtom, c: GeoAtom, d: GeoAtom): number {
  const b1 = [b.x - a.x, b.y - a.y, b.z - a.z];
  const b2 = [c.x - b.x, c.y - b.y, c.z - b.z];
  const b3 = [d.x - c.x, d.y - c.y, d.z - c.z];
  const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const n1 = cross(b1, b2);
  const n2 = cross(b2, b3);
  const m = cross(n1, b2.map((v) => v / Math.hypot(...b2)));
  return (Math.atan2(dot(m, n2), dot(n1, n2)) * 180) / Math.PI;
}

/** A bond's order as its length reads: one at the single-bond radii's sum or longer, two at the double's, three at the triple's, between in proportion. Null where the elements have no double-bond radii. */
export function orderFromLength(elA: string, elB: string, d: number): number | null {
  const a = elementOf(elA)?.radii;
  const b = elementOf(elB)?.radii;
  if (!a || !b || a[0] == null || b[0] == null || a[1] == null || b[1] == null) return null;
  const l1 = (a[0] + b[0]) / 100;
  const l2 = (a[1] + b[1]) / 100;
  if (d >= l1) return 1;
  if (d >= l2) return 1 + (l1 - d) / (l1 - l2);
  if (a[2] == null || b[2] == null) return 2;
  const l3 = (a[2] + b[2]) / 100;
  return d <= l3 ? 3 : 2 + (l2 - d) / (l2 - l3);
}

const chargedAbove = (n: number) => (extra: number) => (extra > n ? CHARGED : 0);

/**
 * An atom's range (see `Range`) by its element, its neighbours (`around`),
 * how many of them are heteroatoms bonded to nothing else (`terminals`),
 * and whether the molecule has its hydrogens. The valences are the core's
 * (./perception/hydrogens `valencesAt`): a neutral atom's own, and a
 * nitrogen's as a cation; what the shapes allow is this estimate's own.
 */
function rangeOf(el: string, around: GeoAtom[], at: GeoAtom, terminals: number, hydrogens: boolean, smallRing: boolean, ions: boolean, neutral: boolean, lends: boolean, oxonium: boolean): Range {
  const deg = around.length;
  if (HALOGEN.has(el)) {
    const most = oxidesDoubles(deg, terminals);
    return { min: most, max: most, terminalOnly: true };
  }
  if (neutral) return unchargedRange(el, around, deg === 3 && angle(at, around[0], around[1]) + angle(at, around[0], around[2]) + angle(at, around[1], around[2]) <= PYRAMID_SUM);
  // (with its hydrogens, the bonds beyond single its neutral valence leaves it - and a nitrogen's as a cation, at a cost)
  const left = (charge = 0) => Math.max(0, (valencesAt(el, charge)[0] ?? 0) - deg);
  const sum3 = deg === 3 ? angle(at, around[0], around[1]) + angle(at, around[0], around[2]) + angle(at, around[1], around[2]) : 0;
  const plane = deg === 3 && sum3 >= PLANE_SUM;
  const pyramid = deg === 3 && sum3 <= PYRAMID_SUM;
  const line = deg === 2 && angle(at, around[0], around[1]) >= LINE;
  switch (el) {
    case "C": {
      // (at an end with no hydrogen: a triple bond and the charge, carbon monoxide's, a cyanide's, an isocyanide's)
      if (hydrogens && ions && deg === 1) return { min: 2, max: 2, exact: true };
      if (hydrogens) return { min: left(), max: left(), exact: true };
      if (deg >= 4) return { min: 0, max: 0 };
      if (deg === 3) return plane ? { min: 1, max: 1, strong: true } : pyramid ? { min: 0, max: 0 } : { min: 0, max: 1 };
      if (deg === 2) return line ? { min: 2, max: 2, strong: true } : !smallRing && angle(at, around[0], around[1]) >= TRIGONAL ? { min: 0, max: 1, cost: (extra) => (extra ? 0 : SPREAD) } : { min: 0, max: 1 };
      return { min: 0, max: 2 };
    }
    case "N": {
      // (a nitro group's, or an N-oxide's, nitrogen carries its charge with its oxygen's: no cost)
      const cost = terminals ? undefined : chargedAbove(hydrogens ? left() : deg >= 3 ? 0 : 1);
      if (hydrogens && ions) return { min: left(-1), max: left(1), exact: true, cost: terminals ? undefined : (extra) => (extra === left() ? 0 : CHARGED) };
      if (hydrogens) return { min: left(), max: left(1), exact: true, cost };
      if (deg >= 4) return { min: 0, max: 0 };
      if (deg === 3) return pyramid ? { min: 0, max: 0 } : { min: 0, max: 1, cost };
      if (deg === 2) return { min: 0, max: line ? 2 : 1, cost };
      return { min: 0, max: 2 };
    }
    case "O":
    case "S":
    case "Se":
    case "Te": {
      // (nothing but oxygens on it, in one plane: sulfur dioxide's and trioxide's, each doubly bonded; a sulfite's three stand as a pyramid)
      if (el !== "O" && terminals === deg && (deg === 2 || (deg === 3 && plane)) && around.every((a) => a.el === "O")) return { min: deg, max: deg, terminalOnly: true };
      // (a sulfine's C=S=O and a sulfinylamine's N=S=O; a sulfene's C=S(=O)=O, in one plane: with none or all of their double bonds)
      if (el !== "O" && ions && terminals && terminals < deg && (deg === 2 || (deg === 3 && plane))) return { min: 0, max: deg, cost: (extra) => (extra && extra < deg ? Infinity : 0) };
      // (sulfur's expanded valence, as drawn: a sulfoxide's S=O, a sulfonyl's two)
      if (el !== "O" && deg >= 3 && terminals) {
        const most = deg === 3 ? 1 : 2;
        return { min: Math.min(most, terminals), max: most, terminalOnly: true };
      }
      // (an oxygen with its hydrogens counted and none of its own: an anion, at a cost; one that lends a boron of four neighbours a pair
      //  has its own two bonds beside that: a ketone's C=O on boron trifluoride)
      if (hydrogens) return deg === 1 ? { min: 0, max: ions && el === "O" ? 2 : 1, cost: (extra) => (extra === 1 ? 0 : CHARGED) } : { min: 0, max: (lends || oxonium) && el === "O" && deg === 2 ? 1 : 0, cost: oxonium && !lends ? chargedAbove(0) : undefined };
      return deg === 1 ? { min: 0, max: 1 } : { min: 0, max: 0 };
    }
    case "P":
    case "As":
    case "Sb": {
      // (a phosphate's or phosphine oxide's one P=O; an arsine oxide's As=O, a stibine oxide's Sb=O)
      if (deg === 4 && terminals) return { min: 1, max: 1, terminalOnly: true };
      // (a metaphosphate's two, in one plane)
      if (deg === 3 && plane && terminals > 1) return { min: 2, max: 2, terminalOnly: true };
      if (hydrogens) return { min: left(), max: left(), exact: true };
      return deg <= 2 ? { min: 0, max: 1 } : { min: 0, max: 0 };
    }
    case "Si":
    case "Ge":
      return hydrogens ? { min: left(), max: left(), exact: true } : { min: 0, max: deg <= 3 ? 1 : 0 };
    default:
      return { min: 0, max: 0 };
  }
}

/**
 * How many of the `ends` oxygens bonded to nothing but a halogen of `deg` neighbours it holds by double bonds, as its oxides and their
 * acids are drawn: as many as bring it to a valence it has, 3, 5 or 7 - iodosylbenzene's one, an iodyl's two, a periodate's three, whose
 * fourth has the charge.
 */
function oxidesDoubles(deg: number, ends: number): number {
  for (let k = Math.min(ends, 7 - deg); k > 0; k--) if ((deg + k) % 2) return k;
  return 0;
}

/**
 * An atom's range where every hydrogen is there and no atom may take a charge (`Within.neutral`): the bonds beyond single that one of its
 * element's neutral valences leaves it, the lowest that its neighbours' own allow. Sulfur's, phosphorus's and their like's higher ones are
 * for any neighbour - a phosphazene's P=N, an ylide's P=C, a sulfur diimide's N=S=N - but with three neighbours the highest only
 * where they are no pyramid, as with no lone pair left they stand in a plane (sulfur trioxide's; a sulfite's stand as a pyramid). A nitrogen with an oxygen at an
 * end may have the pair of charges a nitro group and an N-oxide are written with.
 */
function unchargedRange(el: string, around: readonly GeoAtom[], pyramid: boolean): Range {
  const deg = around.length;
  if (el === "O" && deg === 1 && around[0].el === "N") return { min: 0, max: 1, cost: (extra) => (extra ? 0 : CHARGED) };
  const valences = ["P", "As", "Sb"].includes(el) ? [3, 5] : ["S", "Se", "Te"].includes(el) ? [2, 4, 6] : null;
  if (!valences) {
    const left = Math.max(0, (valencesAt(el, 0)[0] ?? 0) - deg);
    return { min: left, max: left + (el === "N" && around.some((a) => a.el === "O") ? 1 : 0), exact: true };
  }
  const highest = valences[valences.length - 1];
  const allowed = valences.filter((v) => v >= deg && (v < highest || deg > 3 || (deg === 3 && !pyramid))).map((v) => v - deg);
  if (!allowed.length) return { min: 0, max: 0 };
  return { min: allowed[0], max: allowed[allowed.length - 1], exact: true, cost: (extra) => (allowed.includes(extra) ? UNMET * allowed.indexOf(extra) : Infinity) };
}

/**
 * What a group of heavy atoms says of its middle atom's bonds (`usualOf`): how many of them are double (`doubles`), to which of its
 * neighbours (`to`; any, unset), and which others only at a cost (`dear`).
 */
type Usual = { doubles: number; to?: ReadonlySet<number>; dear?: true };

/**
 * The groups whose heavy atoms leave one reading of their bonds, whatever the lengths (docs/WORKSPACE.md, *Estimated from distances*):
 * two oxygens at an end of a carbon are an acid's, one C=O and one C-O; of a phosphorus with three oxygens or four one is P=O; of a
 * sulfur with two or three two are S=O (one, of a sulfur with three neighbours); a nitrogen's two are a nitro group's. A carbon between
 * a nitrogen and an oxygen at an end is an amide's, with two nitrogens an amidine's, with three a guanidine's - but where its shape and
 * each of its lengths say a saturated carbon (`saturated`: a hemiaminal, an aminal), and, in a ring that may be aromatic (`inRing`),
 * with its double bond where the ring has it: a lactam and its lactim are both compounds. Null, where the group says nothing.
 */
function usualOf(i: number, atoms: readonly GeoAtom[], near: number[][], held: ReadonlySet<number>, inRing: boolean, saturated: () => boolean, plane: () => boolean): Usual | null {
  const el = atoms[i].el;
  const n = near[i];
  if (held.has(i)) return null;
  const alone = n.filter((k) => atoms[k].el === "O" && near[k].length === 1);
  const ends = alone.filter((k) => !held.has(k));
  const os = n.filter((k) => atoms[k].el === "O").length;
  if (!ends.length && !(el === "C" && n.length === 3)) return null;
  const to = new Set(ends);
  if (el === "C") {
    if (n.length > 3) return null;
    // (carbon dioxide's two are in a line: its shape's to say)
    if (alone.length >= 2) return n.length === 3 || !plane() ? { doubles: 1, to } : null;
    const ns = n.filter((k) => atoms[k].el === "N");
    if (!ns.length || (n.length === 2 && plane()) || saturated()) return null;
    if (alone.length && !ends.length) return null;
    if (ends.length) return inRing ? { doubles: 1 } : { doubles: 1, to };
    if (n.length < 3 || ns.length < 2) return null;
    // (a nitrogen with room for it before one that would be charged)
    const free = ns.filter((k) => near[k].length < 3 && !held.has(k));
    return inRing ? { doubles: 1 } : { doubles: 1, to: new Set(free.length ? free : ns), dear: true };
  }
  if (el === "N") return n.length <= 3 && alone.length >= 2 ? { doubles: 1, to } : null;
  if (el === "P" || el === "As") return os >= 3 && (n.length === 4 || (n.length === 3 && !(plane() && alone.length > 1))) ? { doubles: 1, to } : null;
  if (el === "S" || el === "Se") {
    if (os < 2) return null;
    if (n.length === 4) return ends.length >= 2 ? { doubles: 2, to } : null;
    return n.length === 3 && !(plane() && alone.length === 3) ? { doubles: 1, to } : null;
  }
  return null;
}

/** The molecule's rings of three to six atoms, each its atoms in order around it. */
function smallRings(atoms: readonly GeoAtom[], near: number[][]): number[][] {
  const seen = new Set<string>();
  const rings: number[][] = [];
  const walk = (path: number[]) => {
    const last = path[path.length - 1];
    for (const next of near[last]) {
      if (next === path[0] && path.length >= 3) {
        const key = [...path].sort((p, q) => p - q).join(" ");
        if (!seen.has(key)) {
          seen.add(key);
          rings.push([...path]);
        }
      } else if (path.length < 6 && next > path[0] && !path.includes(next)) {
        walk([...path, next]);
      }
    }
  };
  atoms.forEach((a, i) => {
    if (a.el !== "H") walk([i]);
  });
  return rings;
}

/** Whether a ring is flat: none of its torsion angles far from naught. */
const isFlat = (atoms: readonly GeoAtom[], r: number[]) =>
  r.every((_, k) => Math.abs(torsion(...([0, 1, 2, 3].map((j) => atoms[r[(k + j) % r.length]]) as [GeoAtom, GeoAtom, GeoAtom, GeoAtom]))) <= FLAT);

/** Below oxygen: a thiolate's, a sulfonium's; below nitrogen: a phosphonium's. */
const ANION = new Set(["S", "Se", "Te"]);
const ONIUM = new Set(["P", "As", "Sb"]);
/** The halogens that have more bonds than one: in their oxides, and as a halonium's two, bent (a diaryliodonium's 90 to 100 degrees; an iodanide's lie in a line). */
const HALOGEN = new Set(["Cl", "Br", "I"]);
const BENT = 120;

const NONE: ReadonlySet<number> = new Set();

/** The steps the estimate has taken: each ring entry looked through, each node of the search - counted so that a test can tell work in step with size from work that is not, which time on a busy machine cannot. */
export const work = { steps: 0 };

/**
 * The most neighbours an atom that is no metal has in a molecule. An atom shut in a cluster of metals has the most there are: six about a
 * carbide, twelve about a tin or an antimony inside twelve nickel or rhodium atoms. A boron of a closo borane has six. Metals have their
 * neighbours by other rules, a large one sixteen carbons of two rings, and are not asked.
 */
const NEIGHBOURS_MOST = 12;

/**
 * Whether these atoms are a crowd and no molecule: one that is no metal has more neighbours by distance than any is known with
 * (`NEIGHBOURS_MOST`). So comes a crystal's ion disordered over many places, each atom bonded to nearly every other: its places are
 * those of many molecules at once, and say no order.
 */
export function crowded(atoms: readonly { el: string }[], bonds: readonly GeoBond[]): boolean {
  const count = new Int32Array(atoms.length);
  for (const { a1, a2 } of bonds) {
    count[a1]++;
    count[a2]++;
  }
  return atoms.some((a, i) => count[i] > NEIGHBOURS_MOST && !metal.has(a.el));
}

/**
 * A molecule's bond orders and formal charges estimated from its atoms'
 * places (see above). Bonds to metals stay single; so does every bond of a
 * conjugated part where the estimate is not decided, and every one of a
 * crowd (`crowded`), whose orders are not asked for in any other way.
 */
export function ordersFromGeometry(atoms: readonly GeoAtom[], bonds: readonly GeoBond[], { hydrogens = atoms.some((a) => a.el === "H"), bare = !hydrogens, held = NONE, ions = false, oxonium = false, neutral = false, most: nodes = MOST_NODES }: Within = {}): GeometryOrders {
  // (asked before all else: what follows grows with the neighbours, its rings with their sixth power)
  if (crowded(atoms, bonds)) {
    const all = atoms.map((_, i) => i);
    return { orders: bonds.map(() => 1), charges: atoms.map(() => 0), decided: false, open: all, tired: all, misread: [], guessed: [] };
  }
  const counted = (i: number) => inValenceSums.has(atoms[i].el);
  const near: number[][] = atoms.map(() => []);
  bonds.forEach((b) => {
    if (counted(b.a1) && counted(b.a2) && b.a1 !== b.a2) {
      near[b.a1].push(b.a2);
      near[b.a2].push(b.a1);
    }
  });
  const terminalHetero = (i: number) => near[i].length === 1 && !["H", "C"].includes(atoms[i].el);
  const endOxygen = (i: number) => near[i].length === 1 && atoms[i].el === "O";
  const allRings = smallRings(atoms, near);
  const inSmallRing = new Uint8Array(atoms.length);
  for (const r of allRings) if (r.length <= 5) for (const x of r) inSmallRing[x] = 1;
  const range: Range[] = atoms.map((a, i) =>
    counted(i) ? rangeOf(a.el, near[i].map((k) => atoms[k]), a, near[i].filter(HALOGEN.has(a.el) ? endOxygen : terminalHetero).length, hydrogens, !!inSmallRing[i], ions, neutral, a.el === "O" && near[i].some((k) => atoms[k].el === "B" && near[k].length === 4), oxonium) : { min: 0, max: 0 },
  );
  // (a ring of five or six with no atom of four neighbours: what its shape and lengths make of it, the whole ring says)
  const maybeAromatic = new Uint8Array(atoms.length);
  if (bare) for (const r of allRings) if (r.length >= 5 && r.every((x) => near[x].length <= 3)) for (const x of r) maybeAromatic[x] = 1;
  const { misread, trust } = bare ? misreadOf(atoms, bonds, near) : { misread: [], trust: null };
  /** Whether an atom's angles say something: it and its neighbours stand where they may. */
  const shapely = (i: number) => !trust || (trust[i] >= TRUSTED && near[i].every((k) => trust[k] >= TRUSTED));
  if (trust)
    atoms.forEach((a, i) => {
      if (a.el !== "C" || maybeAromatic[i] || !(range[i].strong || range[i].cost)) return;
      // (spread as a double bond's, and each of its bonds as long as a single one: spread by something else)
      const long = !!range[i].cost && near[i].every((k) => (orderFromLength(a.el, atoms[k].el, dist(a, atoms[k])) ?? 1) < SOME_DOUBLE);
      if (long || !shapely(i)) range[i] = { min: 0, max: 1 };
    });
  const usual: (Usual | null)[] = atoms.map(() => null);
  if (bare) {
    atoms.forEach((a, i) => {
      if (!counted(i) || near[i].length < 2) return;
      const around = near[i].map((k) => atoms[k]);
      const sum = near[i].length === 3 ? angle(a, around[0], around[1]) + angle(a, around[0], around[2]) + angle(a, around[1], around[2]) : 0;
      const plane = () => (near[i].length === 2 ? angle(a, around[0], around[1]) >= LINE : sum >= PLANE_SUM);
      const saturated = () => shapely(i) && (near[i].length === 2 ? angle(a, around[0], around[1]) < TRIGONAL : sum <= PYRAMID_SUM) && around.every((b) => (orderFromLength(a.el, b.el, dist(a, b)) ?? 1) < SINGLE);
      const u = usualOf(i, atoms, near, held, !!maybeAromatic[i], saturated, plane);
      if (!u) return;
      usual[i] = u;
      range[i] = { min: u.doubles, max: u.doubles, ...(range[i].strong || u.to ? { strong: true } : {}) };
    });
  }
  // a porphyrin's twenty carbons have each its double bond in the ring's system, whatever its places and lengths say: none goes to a
  // group on it, and what its bond to one is short by is that of the group's own double bond beside it (a vinyl's)
  const inPorphyrin = new Map<number, ReadonlySet<number>>();
  for (const { ring, ns } of bare ? porphyrinsIn(atoms, near, allRings) : []) {
    const doubled = (n: number) => near[n].reduce((sum, c) => sum + (orderFromLength("N", "C", dist(atoms[n], atoms[c])) ?? 1), 0);
    const first = doubled(ns[0]) + doubled(ns[2]) >= doubled(ns[1]) + doubled(ns[3]) ? 0 : 1;
    for (const x of ring) {
      inPorphyrin.set(x, ring);
      const each = atoms[x].el === "C" || ns.indexOf(x) % 2 === first ? 1 : 0;
      range[x] = { min: each, max: each, exact: true };
    }
  }
  const outOf = (x: number, y: number) => inPorphyrin.has(x) && !inPorphyrin.get(x)!.has(y);
  /** How much more than single the bond of `x` to a porphyrin reads, for its other bond, to `end`, an atom bonded to nothing else. */
  const shortBy = (x: number, end: number) => (held.has(x) || near[end].length !== 1 ? 0 : near[x].reduce((sum, y) => sum + (outOf(y, x) ? (orderFromLength(atoms[x].el, atoms[y].el, dist(atoms[x], atoms[y])) ?? 1) - 1 : 0), 0));
  const guessed = new Set<number>();
  // the bonds that may be more than single, each with what each order costs against its length
  const candidates: Candidate[] = [];
  bonds.forEach((bd, k) => {
    work.steps++;
    const { a1, a2 } = bd;
    if (!counted(a1) || !counted(a2) || a1 === a2 || atoms[a1].el === "H" || atoms[a2].el === "H") return;
    if (outOf(a1, a2) || outOf(a2, a1)) return;
    const ra = range[a1];
    const rb = range[a2];
    const [ua, ub] = [usual[a1], usual[a2]];
    const outA = !!ua?.to && !ua.to.has(a2);
    const outB = !!ub?.to && !ub.to.has(a1);
    // (a bond the group has single: to an amidine's other carbon only at a cost)
    if ((outA && !(ua!.dear && atoms[a2].el === "C")) || (outB && !(ub!.dear && atoms[a1].el === "C"))) return;
    const dear = outA || outB ? ENE : 0;
    const hyper = !!(ra.terminalOnly || rb.terminalOnly || (ua?.to && !["C", "N"].includes(atoms[a1].el)) || (ub?.to && !["C", "N"].includes(atoms[a2].el)));
    if ((ra.terminalOnly && !terminalHetero(a2)) || (rb.terminalOnly && !terminalHetero(a1))) return;
    const most = Math.min(ra.max, rb.max, hyper ? 1 : 2);
    if (most < 1) return;
    const d = dist(atoms[a1], atoms[a2]);
    // (a sulfonyl's or phosphate's bonds are shorter than the radii say whatever their order: there, the shortest is the double)
    const lies = hyper ? null : orderFromLength(atoms[a1].el, atoms[a2].el, d);
    const n = lies == null ? null : lies + shortBy(a1, a2) + shortBy(a2, a1);
    if (!hyper && n == null) return;
    // (a length that says nothing: single, where nothing else asks for more - but between two atoms of rings that may be aromatic it is
    //  one bond of many that say each other's, and is read as it is)
    const read = trust && !(maybeAromatic[a1] && maybeAromatic[a2]) ? Math.min(trust[a1], trust[a2]) : 1;
    if (read < TRUSTED && !ua?.to?.has(a2) && !ub?.to?.has(a1)) guessed.add(k);
    // (of a group's ends both as long as a single bond, the nearer)
    const nearer = ua?.to || ub?.to ? d / 1000 : 0;
    const plain = hyper ? 0 : (1 - read) * PLAIN;
    const costs = Array.from({ length: most + 1 }, (_, e) => (hyper ? (e ? (bare ? d / 4 : d) : 0) : read * (1 + e - n!) ** 2) + e * (plain + dear + nearer));
    candidates.push({ bond: k, a: a1, b: a2, costs });
  });

  const rings = allRings.filter((r) => r.length >= 5 && isFlat(atoms, r));
  // (a double bond within a ring's system - its flat rings fused at bonds - gives the ring an electron; one out of it, as a drawing's
  //  is counted: ./perception/aromatic)
  const { system, ringBonds } = ringSystems(atoms.length, rings);
  const pi: PiContext = {
    within: (x, y) => system[x] >= 0 && system[y] === system[x] && ringBonds.has(pairKey(x, y)),
    degree: near.map((n) => n.length),
  };
  // (each atom's flat rings, for each conjugated part to find its own: not
  // every ring of the molecule looked through for each part)
  const ringsOf: number[][] = atoms.map(() => []);
  rings.forEach((r, k) => {
    for (const x of r) ringsOf[x].push(k);
  });
  const extra = new Int8Array(bonds.length);
  const undecided = new Set<number>();
  const tired: number[] = [];
  // each conjugated part on its own: candidates joined through shared atoms
  const byAtom: number[][] = atoms.map(() => []);
  candidates.forEach((c, k) => {
    byAtom[c.a].push(k);
    byAtom[c.b].push(k);
  });
  const done = new Uint8Array(candidates.length);
  for (let s = 0; s < candidates.length; s++) {
    if (done[s]) continue;
    // (in the order a walk from it reaches them, so that each choice soon settles its neighbours')
    const part = [s];
    done[s] = 1;
    for (let q = 0; q < part.length; q++) {
      const k = part[q];
      for (const x of [candidates[k].a, candidates[k].b]) {
        for (const j of byAtom[x]) {
          if (!done[j]) {
            done[j] = 1;
            part.push(j);
          }
        }
      }
    }
    const best = solve(part.map((k) => candidates[k]), range, rings, ringsOf, atoms, byAtom, candidates, pi, nodes);
    if (best === "tired" || !best || best.unmet) {
      for (const k of part) undecided.add(candidates[k].a).add(candidates[k].b);
      if (best === "tired") tired.push(...part.flatMap((k) => [candidates[k].a, candidates[k].b]));
      if (best === "tired" || !best) continue;
    }
    part.forEach((k, i) => (extra[candidates[k].bond] = best.choice[i]));
  }
  // atoms whose shape plainly asks for a double bond, with none to have
  atoms.forEach((_, i) => {
    if ((range[i].strong || range[i].exact) && range[i].min > 0 && !byAtom[i].length) undecided.add(i);
  });

  const orders = bonds.map((_, k) => 1 + extra[k]);
  // charges: what the valence says of the orders chosen
  const valence = new Int8Array(atoms.length);
  bonds.forEach((b, k) => {
    if (!counted(b.a1) || !counted(b.a2)) return;
    valence[b.a1] += orders[k];
    valence[b.a2] += orders[k];
  });
  const charges = atoms.map((a, i) => {
    if (!counted(i)) return 0;
    if (a.el === "N" && valence[i] === 4) return 1;
    if (a.el === "B" && valence[i] === 4) return -1;
    if (a.el === "O" && valence[i] === 3) return 1;
    if (hydrogens && a.el === "O" && valence[i] === 1) return -1;
    if (hydrogens && ions) {
      if (a.el === "N" && valence[i] === 2) return -1;
      if (a.el === "C" && near[i].length === 1 && valence[i] === 3) return -1;
      if (valence[i] === 1 && ANION.has(a.el)) return -1;
      if ((ANION.has(a.el) && valence[i] === 3 && near[i].length === 3) || (ONIUM.has(a.el) && valence[i] === 4)) return 1;
      if (HALOGEN.has(a.el) && valence[i] === 2 && near[i].length === 2 && near[i].every((k) => atoms[k].el === "C") && angle(a, atoms[near[i][0]], atoms[near[i][1]]) <= BENT) return 1;
    }
    return 0;
  });
  // (an oxygen held singly by a charged nitrogen carries the charge back: a nitro group, an N-oxide; and a
  // nitrogen held doubly by one, at the end of its chain: an azide's R-N=N+=N-, a diazo group's C=N+=N-.
  // Left without it, each would read as a cation - R-N=N+=NH - the hydrogens not there to say otherwise)
  // (each atom's first bond, found once: not every bond looked through for each oxygen)
  const firstBond = new Int32Array(atoms.length).fill(-1);
  bonds.forEach((b, k) => {
    if (firstBond[b.a1] < 0) firstBond[b.a1] = k;
    if (firstBond[b.a2] < 0) firstBond[b.a2] = k;
  });
  atoms.forEach((a, i) => {
    if (near[i].length !== 1 || hydrogens) return;
    const k = firstBond[i];
    const other = near[i][0];
    if (charges[other] !== 1 || atoms[other].el !== "N") return;
    if ((a.el === "O" && orders[k] === 1) || (a.el === "N" && orders[k] === 2)) charges[i] = -1;
  });
  return { orders, charges, decided: !undecided.size, open: [...undecided], tired, misread, guessed: [...guessed].sort((p, q) => p - q) };
}

/**
 * The bonds of a length no bond of their two atoms has (`TOO_SHORT`, `TOO_LONG`), and how far each atom's place is to be trusted: one
 * where none of its bonds is such, less the farther one of them is out (`OUT`) - one of its two atoms at least stands where it does not in
 * the molecule, and none of its lengths or angles says much.
 */
function misreadOf(atoms: readonly GeoAtom[], bonds: readonly GeoBond[], near: number[][]): { misread: number[]; trust: Float64Array } {
  const misread: number[] = [];
  const trust = new Float64Array(atoms.length).fill(1);
  bonds.forEach(({ a1, a2 }, k) => {
    if (!near[a1].includes(a2)) return;
    const [ra, rb] = [elementOf(atoms[a1].el)?.radii, elementOf(atoms[a2].el)?.radii];
    if (!ra || !rb || ra[0] == null || rb[0] == null) return;
    const sum = (n: 0 | 1 | 2) => (ra[n] == null || rb[n] == null ? null : (ra[n]! + rb[n]!) / 100);
    const mostTwo = (i: number) => ["O", "S", "Se", "Te"].includes(atoms[i].el) && near[i].length > 1;
    const triple = near[a1].length <= 2 && near[a2].length <= 2 && !mostTwo(a1) && !mostTwo(a2);
    const hyper = [a1, a2].some((i) => ["P", "S", "As", "Se", "Sb", "Te"].includes(atoms[i].el));
    const d = dist(atoms[a1], atoms[a2]);
    const out = Math.max(((triple ? sum(2) : null) ?? sum(1) ?? sum(0)!) - (hyper ? TOO_SHORT_HYPER : TOO_SHORT) - d, d - sum(0)! - TOO_LONG);
    if (out <= 0) return;
    misread.push(k);
    for (const i of [a1, a2]) trust[i] = Math.min(trust[i], 1 / (1 + (out / OUT) ** 2));
  });
  return { misread, trust };
}

type Candidate = { bond: number; a: number; b: number; costs: number[] };
/** How a ring's atoms stand, for their pi electrons: whether two atoms' bond is a ring bond of one ring system; each atom's neighbours. */
type PiContext = { within: (x: number, y: number) => boolean; degree: number[] };

/**
 * The least costly orders for a conjugated part (`part`, its candidate
 * bonds in walking order), by branch and bound: each bond's cost against
 * its length; each atom's extra bonds within its maximum, its minimum
 * unmet at a cost (never where its valence sets it), and its charges -
 * counted as its last bond is chosen; less what each flat ring brings that
 * is aromatic - counted as the last bond about it is chosen. Null where
 * no choice meets every valence; `tired`, where the search ran too long.
 */
function solve(
  part: Candidate[],
  range: Range[],
  rings: number[][],
  ringsOf: number[][],
  atoms: readonly GeoAtom[],
  byAtom: number[][],
  all: Candidate[],
  pi: PiContext,
  most: number,
): { choice: number[]; unmet: boolean } | "tired" | null {
  const local = new Map(part.map((c, i) => [c, i]));
  const atomsIn = [...new Set(part.flatMap((c) => [c.a, c.b]))];
  const sum = new Map<number, number>(atomsIn.map((x) => [x, 0]));
  // how many of an atom's bonds are still to choose, and how much more they could give it
  const left = new Map<number, number>(atomsIn.map((x) => [x, 0]));
  const room = new Map<number, number>(atomsIn.map((x) => [x, 0]));
  for (const c of part) {
    for (const x of [c.a, c.b]) {
      left.set(x, left.get(x)! + 1);
      room.set(x, room.get(x)! + c.costs.length - 1);
    }
  }
  // the part's rings, each settled as the last bond about its atoms is chosen
  const here = new Set<number>();
  for (const x of atomsIn) {
    work.steps += 1 + ringsOf[x].length;
    for (const k of ringsOf[x]) here.add(k);
  }
  const ringsHere = [...here].sort((p, q) => p - q).map((k) => rings[k]);
  const settledAt: number[][] = part.map(() => []);
  ringsHere.forEach((r, k) => {
    work.steps += r.length;
    const last = Math.max(...r.flatMap((x) => byAtom[x].map((j) => local.get(all[j]) ?? -1)));
    if (last >= 0) settledAt[last].push(k);
  });
  const ringsAfter = new Int32Array(part.length + 1);
  for (let i = part.length - 1; i >= 0; i--) ringsAfter[i] = ringsAfter[i + 1] + settledAt[i].length;
  const choice: number[] = new Array(part.length).fill(0);
  /**
   * What a ring brings as chosen: aromatic by Meno's rule (./perception/aromatic: each atom's pi electrons as `piElectrons` counts
   * them, 4n+2 in all) - `AROMATIC`, half where a double bond of its leaves its ring system (a pyridone's C=O); else nothing. No
   * atom has a charge while the orders are chosen (the charges are read from them after), so a ring that is aromatic only as an
   * ion - a cyclopentadienide's, a tropylium's - brings nothing.
   */
  const electrons = new Map<number, number | null>();
  const aromatic = (r: number[]) => {
    let leaves = false;
    electrons.clear();
    for (const x of r) {
      let inSystem = false;
      let outTo: string | null = null;
      let triple = false;
      for (const j of byAtom[x]) {
        const i = local.get(all[j]);
        if (i == null || !choice[i]) continue;
        const other = all[j].a === x ? all[j].b : all[j].a;
        if (choice[i] === 2) triple = true;
        else if (pi.within(x, other)) inSystem = true;
        else outTo = atoms[other].el;
      }
      const e = piElectrons({ el: atoms[x].el, charge: 0, inSystem, outTo, triple, degree: pi.degree[x] });
      if (e == null) return 0;
      if (outTo != null && !inSystem) leaves = true;
      electrons.set(x, e);
    }
    return aromaticAtoms([r], (x) => electrons.get(x) ?? null).size ? (leaves ? AROMATIC / 2 : AROMATIC) : 0;
  };
  const tail = new Float64Array(part.length + 1);
  for (let i = part.length - 1; i >= 0; i--) tail[i] = tail[i + 1] + Math.min(...part[i].costs);
  /** What an atom's choices cost it, all made: Infinity where its valence is not met. */
  const own = (x: number) => {
    const s = sum.get(x)!;
    const r = range[x];
    if (s < r.min && r.exact) return Infinity;
    return (s < r.min ? UNMET * (r.min - s) : 0) + (r.cost?.(s) ?? 0);
  };
  let best: number[] | null = null;
  let bestCost = Infinity;
  let nodes = 0;
  const visit = (i: number, cost: number): boolean => {
    work.steps++;
    if (++nodes > most) return false;
    if (cost + tail[i] - AROMATIC * ringsAfter[i] >= bestCost) return true;
    if (i === part.length) {
      bestCost = cost;
      best = [...choice];
      return true;
    }
    const c = part[i];
    for (const x of [c.a, c.b]) {
      left.set(x, left.get(x)! - 1);
      room.set(x, room.get(x)! - (c.costs.length - 1));
    }
    // (orders tried cheapest first, so that a good bound comes early)
    const tries = c.costs.map((v, e) => [v, e] as const).sort((p, q) => p[0] - q[0]);
    let ok = true;
    for (const [v, e] of tries) {
      if (sum.get(c.a)! + e > range[c.a].max || sum.get(c.b)! + e > range[c.b].max) continue;
      // (a valence the bonds still to choose could no longer meet)
      if ([c.a, c.b].some((x) => range[x].exact && sum.get(x)! + e + room.get(x)! < range[x].min)) continue;
      sum.set(c.a, sum.get(c.a)! + e);
      sum.set(c.b, sum.get(c.b)! + e);
      choice[i] = e;
      let more = v;
      for (const x of [c.a, c.b]) if (left.get(x) === 0) more += own(x);
      for (const k of settledAt[i]) more -= aromatic(ringsHere[k]);
      if (more < Infinity) ok = visit(i + 1, cost + more);
      sum.set(c.a, sum.get(c.a)! - e);
      sum.set(c.b, sum.get(c.b)! - e);
      choice[i] = 0;
      if (!ok) break;
    }
    for (const x of [c.a, c.b]) {
      left.set(x, left.get(x)! + 1);
      room.set(x, room.get(x)! + (c.costs.length - 1));
    }
    return ok;
  };
  if (!visit(0, 0)) return "tired";
  if (!best) return null;
  const chosen: number[] = best;
  const got = new Map<number, number>(atomsIn.map((x) => [x, 0]));
  part.forEach((c, i) => {
    got.set(c.a, got.get(c.a)! + chosen[i]);
    got.set(c.b, got.get(c.b)! + chosen[i]);
  });
  return { choice: chosen, unmet: atomsIn.some((x) => range[x].strong && got.get(x)! < range[x].min) };
}
