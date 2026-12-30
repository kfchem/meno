/**
 * How good a 2D layout of a molecule is, in numbers: what a chemist sees at
 * a glance as untidy, measured so that one layout can be compared with
 * another, and a change to the layout engine with the last.
 *
 * All lengths are taken against the layout's own typical bond (the median),
 * so the scale it was drawn at does not matter.
 */
import { drawnVolume, insidePolygon } from "./geometry";
import { cellsOf, type Cells } from "./cells";
import { atomDepth, boxesDepth, hydrogenSpot, isName, namesLaid, rowSideFree, segmentMeetsBox, twoLineBoxes, type LabelSide } from "./names";

// (where a label's H goes is the names' business too: there for all that ask here)
export { hydrogenSpot } from "./names";
import { isMetal, METAL_BOND, squarePlanarMetal, twoLonePairsOnFour } from "./perceive";
import { valencesAt } from "../chem/molecule";
import { arrangementOpen } from "../chem/identity";
import type { Tetrahedral } from "./stereo";
import { levelStretchOf } from "./assemble";
import { chainAtBranches, chainCarries, endsOnChain, hungFrom, mainChains } from "./mainChain";
import { ringsAlike, smallestRings, type Edge } from "./rings";
import { sharesThreeAtoms } from "../chem/perception/rings";
import { drawnRegular, type RingDouble } from "./macrocycle";
import { factsOf } from "../chem/perception/facts";
import { linearMiddle } from "../chem/perception/stereo/runs";
import { ringsDrawnAsSugars, type RingDrawnAsSugar } from "../chem/perception/sugars";
import { residueRuns, type Residues } from "../chem/perception/residues";
import { residuesDrawn } from "./labelledResidues";
import type { Acyl, Acyls } from "../chem/perception/acyls";
import { ringPairsOf } from "../chem/perception/ringPairs";
import { pairsOutOfOrder, ringRowsOf, rowsFalling, type RingRows } from "./ringRows";
import { MACROCYCLE } from "./ringSystem";
import { HOLDS_RINGS } from "./ringClasses";
import * as ownMath from "../ownMath";

/** The rings drawn as a sugar's ring of a geometry measured with none given, by its bonds - kept with them, as the bonds of one structure are measured many times. */
const sugarRingsAsked = new WeakMap<readonly Edge[], readonly RingDrawnAsSugar[]>();

/** A geometry's rings drawn as a sugar's ring: those it gives, else the core's, asked of its elements and bonds. */
function sugarRingsOf(g: Geometry): readonly RingDrawnAsSugar[] {
  if (g.sugars) return g.sugars;
  if (!g.elements) return [];
  const had = sugarRingsAsked.get(g.edges);
  if (had) return had;
  const graph = {
    atoms: g.elements.map((el, i) => ({ el, ...(g.hydrogens ? { hs: g.hydrogens[i] } : {}) })),
    bonds: g.edges.map(([a, b], i) => ({ a, b, order: g.orders?.[i] ?? 1 })),
  };
  const rings = ringsDrawnAsSugars(graph, factsOf(graph));
  sugarRingsAsked.set(g.edges, rings);
  return rings;
}

/** The residues of a geometry measured, by its bonds - kept with them, as its sugar rings are. */
const residuesAsked = new WeakMap<readonly Edge[], Residues>();

/** A geometry's residues, as the core reads them (`Facts.residues`) of its elements and bonds: none without its elements. */
function residuesOfGeometry(g: Geometry): Residues {
  if (!g.elements) return new Map();
  const had = residuesAsked.get(g.edges);
  if (had) return had;
  const graph = {
    atoms: g.elements.map((el, i) => ({ el, ...(g.hydrogens ? { hs: g.hydrogens[i] } : {}) })),
    bonds: g.edges.map(([a, b], i) => ({ a, b, order: g.orders?.[i] ?? 1 })),
  };
  const residues = residuesDrawn(graph, factsOf(graph));
  residuesAsked.set(g.edges, residues);
  return residues;
}

/** The acyl carbons of a geometry measured, by its bonds - kept with them, as its residues are. */
const acylsAsked = new WeakMap<readonly Edge[], Acyls>();

/** A geometry's acyl carbons, as the core reads them (`Facts.acyls`) of its elements and bonds: none without its elements. */
function acylsOfGeometry(g: Geometry): Acyls {
  if (!g.elements) return new Map();
  const had = acylsAsked.get(g.edges);
  if (had) return had;
  const graph = {
    atoms: g.elements.map((el, i) => ({ el, ...(g.hydrogens ? { hs: g.hydrogens[i] } : {}) })),
    bonds: g.edges.map(([a, b], i) => ({ a, b, order: g.orders?.[i] ?? 1 })),
  };
  const acyls = factsOf(graph).acyls;
  acylsAsked.set(g.edges, acyls);
  return acyls;
}

/** The fatty acyls among a geometry's acyl carbons - a straight chain of four carbons or more on one, a lipid's or a fatty acid's -
 * each with its kind and its chain, kept with the acyls. */
const fattyAsked = new WeakMap<Acyls, Map<number, { kind: Acyl["kind"]; chain: readonly number[] }>>();

function fattyAcylsOf(g: Geometry): ReadonlyMap<number, { kind: Acyl["kind"]; chain: readonly number[] }> {
  const acyls = acylsOfGeometry(g);
  const had = fattyAsked.get(acyls);
  if (had) return had;
  const fatty = new Map<number, { kind: Acyl["kind"]; chain: readonly number[] }>();
  for (const [a, acyl] of acyls) {
    const chain = acyl.chain;
    if (chain && chain.length >= 4) fatty.set(a, { kind: acyl.kind, chain });
  }
  fattyAsked.set(acyls, fatty);
  return fatty;
}

/** The rows and pairs of a geometry measured (`ringRowsOf`), by its bonds - kept with them, as its residues are. */
const rowsAsked = new WeakMap<readonly Edge[], RingRows>();

/**
 * A geometry's rows of fused rings and its pairs of ring systems on one bond (./ringRows), its rings and pairs as the core reads them
 * of its elements and bonds: no pair without its elements.
 */
function ringRowsOfGeometry(g: Geometry): RingRows {
  const had = rowsAsked.get(g.edges);
  if (had) return had;
  const graph = {
    atoms: g.x.map((_, i) => ({ el: g.elements?.[i] ?? "C", ...(g.hydrogens ? { hs: g.hydrogens[i] } : {}) })),
    bonds: g.edges.map(([a, b], i) => ({ a, b, order: g.orders?.[i] ?? 1 })),
  };
  const facts = factsOf(graph);
  const sugars = sugarRingsOf(g);
  // (the atoms of a piece with a macrocycle: it lies as the macrocycle's drawing sets it)
  const onLarge = new Set(facts.pieces.filter((piece) => piece.some((a) => facts.ringsAt[a].some((r) => facts.rings[r].length >= MACROCYCLE))).flat());
  const rows = ringRowsOf(
    facts.ringSystems.map((s) => s.rings.map((r) => facts.rings[r])),
    g.elements ? ringPairsOf(graph, facts) : [],
    (ring) => sugars.some((s) => s.atoms.length === ring.length && s.atoms.every((a) => ring.includes(a))),
    (a) => isMetal(g.elements?.[a] ?? ""),
    (a) => onLarge.has(a),
  );
  rowsAsked.set(g.edges, rows);
  return rows;
}

export type Geometry = {
  x: readonly number[];
  y: readonly number[];
  edges: readonly Edge[];
  /** Bond orders, where known: a triple bond, or two double bonds that leave their atom no lone pair (`linearMiddle`), sit in a line. */
  orders?: readonly number[];
  /** Atoms asked to sit in a line too, by index (`LayoutAtom.linear`: a double bond's end, its configuration not given). */
  straight?: readonly boolean[];
  /** Which bonds carry a wedge or hashes, by index. */
  wedged?: readonly number[];
  /** Which atoms are drawn with a label (O, N, a charged C...): labels need room. */
  labelled?: readonly boolean[];
  /** Element symbols and hydrogen counts, where known: an acid is told by them. */
  elements?: readonly string[];
  hydrogens?: readonly number[];
  /** The side each atom's label runs to where the chemist set it (`LayoutAtom.labelSide`): its H, or its name, there. */
  sides?: readonly (LabelSide | undefined)[];
  /**
   * Which way each label reads where its one bond is upright, where it is put to (lib/chem/layout2d `Atom.reads`): HO or OH, H2N
   * or NH2. Measured as the page draws it; under a side the chemist set.
   */
  reads?: readonly (LabelSide | undefined)[];
  /** Each atom's formal charge, where given: a four-coordinate metal's oxidation state is counted with it. */
  charges?: readonly number[];
  /** A four-bond metal's form as the chemist drew it, where it is kept (`LayoutAtom.fourForm`): over the form chosen. */
  fourForm?: readonly ("x" | "cross" | undefined)[];
  /** The atoms that stand for the structure a group goes on into, no ends though bonded to nothing else (`LayoutAtom.onward`). */
  onward?: readonly boolean[];
  /** Whether a long chain runs through each atom, where the whole structure says it of a part (`LayoutAtom.longChain`). */
  longChain?: readonly (boolean | undefined)[];
  /** The rings, where the caller has them already (they depend only on the bonds). */
  rings?: readonly (readonly number[])[];
  /**
   * Double bonds whose configuration is known, by bond index: an atom on
   * each end and whether they are cis.
   */
  cisTrans?: readonly { bond: number; refs: readonly [number, number]; cis: boolean }[];
  /**
   * The atoms of a cage drawn in perspective, where known. Among themselves
   * they are measured as the drawing of a solid, not of a flat structure:
   * rings foreshortened, bonds of a bridge longer, and a bond behind
   * another crossing it (drawn broken there) are how a solid looks.
   */
  perspective?: readonly boolean[];
  /**
   * How near each atom is to the viewer, where the drawing says (a cage, or
   * a bridge drawn across a ring): a bond passing in front of another is
   * drawn with the one behind broken, and their crossing is no fault.
   */
  depth?: readonly (number | null)[];
  /**
   * Each stereocentre's configuration, where known, by atom: its neighbours
   * in order (-1 for an implicit H) and the sign of the volume the first
   * three span, seen from the centre - the face the drawing shows is told
   * by it.
   */
  tetra?: readonly ({ neighbours: readonly number[]; volume: number } | null | undefined)[];
  /**
   * What a label's H running into something counts for, in crowdings: a
   * quarter unless given. A layout sets its parts first, not counting it,
   * and makes room for its H's last, by moving bonds a little, counting it
   * as much as labels on each other.
   */
  hydrogenRoom?: number;
  /**
   * Whether a bond is kept clear of a label's H by the H's ink - 0.46 of a
   * bond across, half a bond high, with a little paper round it - rather
   * than by its middle: a bond 0.4 off its middle, at a slant, can touch a
   * corner of it (a tert-butyl's methyl under an OH).
   */
  hydrogenInk?: boolean;
  /**
   * What a label on a bare vertex it is not bonded to counts for, in
   * crowdings (`labelsOnVertices`): half of one unless given. A layout sets
   * its parts first, not counting it, and makes room for such a label
   * last, with its H's, by moving bonds a little.
   */
  labelRoom?: number;
  /**
   * What two labels whose ink comes near each other count for, in
   * crowdings (`labelsCrowding`): half of one unless given - over and above
   * a pair under 0.8 of a bond apart, which counts one. A layout counts it
   * as `labelRoom`.
   */
  inkRoom?: number;
  /**
   * What a name's letters running into something count for (OTBS over an
   * atom), in crowdings: one unless given. A layout sets its parts first,
   * counting them lightly, and makes room for them last, with its H's.
   */
  nameRoom?: number;
  /**
   * Whether a sugar hung on a macrolide counts as seen from the wrong face
   * (it does unless this is false): a layout sets the aglycone first, not
   * counting it, and turns each sugar over last where it must.
   */
  sugarFaces?: boolean;
  /**
   * The rings drawn as a sugar's ring, by this geometry's atoms, where the caller has them already (the core's `ringsDrawnAsSugars`,
   * asked once per structure): asked of the core here where not given.
   */
  sugars?: readonly RingDrawnAsSugar[];
  /**
   * Whether the two angle instruments are read (`trigonalBends`, `bisectorMisses`): unless this is false. They weigh nothing in
   * the score, so a layout's search does not read them among its candidates (0 there); they are read of the drawing it makes.
   */
  bends?: boolean;
};

export type LayoutMetrics = {
  /** How much bond lengths vary: their standard deviation over their mean. */
  bondSpread: number;
  /** How far, on average, the angles between bonds are from ideal, in degrees. */
  angleError: number;
  /** How far, on average, rings of up to eight are from regular polygons, in bond lengths. */
  ringError: number;
  /** Atoms not bonded to each other but closer than half a bond. */
  overlaps: number;
  /** Bonds crossing bonds they do not share an atom with. */
  crossings: number;
  /** Double bonds drawn cis that are trans, or the other way: not this molecule at all. */
  wrongDoubles: number;
  /** Atoms lying on a bond they are not part of (within 0.3 of a bond). */
  clashes: number;
  /**
   * Rings of five or six drawn flat that have lost their shape (`ringMisshapen`): bent in at an atom, an angle inside more than
   * `RING_ANGLE_LOST` degrees from the regular polygon's, or a bond shorter than `RING_BOND_LOST` of the drawing's or as much longer.
   * Not a ring drawn in depth (a chair), nor one of a bridged system of rings under twelve, which arcs round its bridge, nor a
   * chelate's, its angle at the metal the metal's own.
   */
  misshapenRings: number;
  /**
   * How far, on average, the angles round a large ring (nine or more) are
   * from a zigzag's 120 degrees, either way - a macrocycle drawn as a round
   * polygon is far off - in degrees. Not a ring that runs mostly through
   * other rings (a porphyrin's, a cyclodextrin's): that is a ring of rings.
   */
  macroAngleError: number;
  /** Wedges and hashes on ring bonds, where they are hard to read. */
  ringWedges: number;
  /**
   * Labelled atoms, not bonded, so close their labels crowd (under 0.8 of a
   * bond); a quarter for a label's H - beside its symbol, or under or over
   * it between bonds on both sides, as the drawing sets it - that runs into
   * another label, an atom or a bond; and a bond between two labels that
   * their letters all but cover.
   */
  crowdedLabels: number;
  /**
   * How far the drawing is turned off the 30-degree lattice, in degrees (0
   * to 15): the turn that brings the bonds that can lie on it - those of
   * four- and six-membered rings, and those in no ring - nearest to it.
   */
  tilt: number;
  /**
   * How far, on average, those bonds are still off the lattice once the
   * drawing is turned onto it: parts drawn askew to the rest, in degrees.
   */
  gridError: number;
  /**
   * How far, on average, a ring atom's other bonds are from where they go:
   * one straight out, two 60 degrees apart about straight out (a
   * gem-dimethyl), more splitting the room outside the ring evenly; an H at
   * a ring fusion upright. In degrees.
   */
  substituentError: number;
  /**
   * How far long chains are folded rather than drawn out straight, 0 to 1 -
   * and half as much again for each place a chain turns back on itself at
   * a cis double bond. A chain runs on through a branch point with less on
   * it than the chain has either way (./mainChain).
   */
  chainFold: number;
  /** How far long chains are from running parallel, as lipids' do, in degrees: two of one chain either side of a branch point are not two. */
  chainSplay: number;
  /**
   * How far, on average, the open parts of a structure run from level, in
   * degrees: each strand of atoms in no ring - ring to ring, ring to end,
   * branch to branch - along the axis of its zigzag, weighed by its length.
   */
  chainTilt: number;
  /**
   * How far the drawing's long axis is from level, in degrees, scaled by
   * how much longer than broad it is: a round drawing has no axis to tilt.
   */
  axisTilt: number;
  /** Height over width: a drawing reads best wider than it is tall. */
  aspect: number;
  /** Height over width of the tallest ring of sixteen or more: a macrocycle lies wide. */
  macroAspect: number;
  /**
   * Breaches of the order a drawing is read in, left to right and top to
   * bottom: an acid at the end of a chain on the right, an amino acid's
   * NH2 below its alpha carbon (half a breach), a ring system to the left
   * of the chains out of it, the rings hung on a macrocycle to its right
   * and below it (half a breach each way it is not).
   */
  readingOrder: number;
  /**
   * How far the largest fused ring system is from the way IUPAC orients a
   * fused system for numbering: as many rings as can be in a horizontal row,
   * then as many of the rest as can be above and to the right of it, and as
   * few below and to the left. Rings short of each, counted; a ring
   * system with its benzene rings to the right of its other rings, two;
   * and one and a half for each heteroatom of a ring fused to the benzene
   * ring that is above the middle of the two - which way up it is
   * outweighs how the rest of its rings lie.
   */
  ringOrder: number;
  /**
   * Which face of a ring system the drawing shows: its angular groups - the
   * one bond out of the rings at an atom with three ring bonds, a steroid's
   * methyls, taxol's - in front of the page, on wedges, as a steroid's
   * beta face is. How many more are behind it than in front.
   */
  face: number;
  /**
   * The largest bend at a trigonal atom in no small ring, in degrees (`trigonalBends`): how far one of its three angles is from
   * 120. Read, not scored: 0 where not read (`Geometry.bends`).
   */
  trigonalBend: number;
  /**
   * The largest miss of a ring atom's bond out off the bisector of the larger angle between its ring bonds, in degrees
   * (`bisectorMisses`). Read, not scored: 0 where not read (`Geometry.bends`).
   */
  bisectorMiss: number;
  /**
   * How many labels' H's run into another label, an atom or a bond, where the drawing sets them (the crowding `hydrogenRoom` weighs):
   * a fault, one each, as an atom on a bond is - an H the layout found no room for, its angles kept. Read, not scored: 0 where not
   * read (`Geometry.bends`).
   */
  hydrogensInTheWay: number;
  /**
   * How many rows of fused rings - three or more, of up to eight atoms, not bridged - fall to the right: the long axis of their ring
   * centres more than 15 degrees below level (./ringRows `rowFalls`). Read, not scored: 0 where not read (`Geometry.bends`).
   */
  rowRise: number;
  /**
   * How many pairs of ring systems on one bond, the only two of their piece, a lone ring the principal one, have it anywhere but at the
   * lower left of the other: to its left and not above it (./ringRows `lowerLeft`). Read, not scored: 0 where not read (`Geometry.bends`).
   */
  systemsOrder: number;
  /** All of it in one number, lower better, for putting layouts in order. */
  score: number;
};

/**
 * What each measure costs in the score, per unit. A fault a chemist cannot
 * miss (atoms on top of each other, bonds crossing) outweighs any amount of
 * untidiness; a turned drawing costs more than parts askew within it, which
 * some skeletons cannot avoid.
 */
export const SCORE_WEIGHTS = {
  overlaps: 10,
  crossings: 5,
  wrongDoubles: 50,
  clashes: 3,
  misshapenRings: 10,
  crowdedLabels: 5,
  ringWedges: 2,
  bondSpread: 50,
  angleError: 0.3,
  macroAngleError: 0.5,
  ringError: 30,
  tilt: 0.4,
  gridError: 0.1,
  substituentError: 0.2,
  chainFold: 10,
  chainSplay: 0.05,
  chainTilt: 0.08,
  axisTilt: 0.1,
  aspect: 5,
  macroAspect: 5,
  readingOrder: 3,
  ringOrder: 2,
  face: 3,
  // (read and reported, weighing nothing: a weight here would change every drawing)
  trigonalBend: 0,
  bisectorMiss: 0,
  hydrogensInTheWay: 0,
  rowRise: 0,
  systemsOrder: 0,
} as const;

/**
 * The score, measure by measure: what each adds. Aspect ratios cost only
 * past square.
 */
export function scoreParts(m: Omit<LayoutMetrics, "score">): Record<keyof typeof SCORE_WEIGHTS, number> {
  const w = SCORE_WEIGHTS;
  const parts = {} as Record<keyof typeof SCORE_WEIGHTS, number>;
  for (const k of Object.keys(w) as (keyof typeof SCORE_WEIGHTS)[]) parts[k] = w[k] * m[k];
  parts.aspect = w.aspect * Math.max(0, m.aspect - 1);
  parts.macroAspect = w.macroAspect * Math.max(0, m.macroAspect - 1);
  return parts;
}

/** `scoreParts` in all, summed in their order. */
function scoreOf(m: Omit<LayoutMetrics, "score">): number {
  let sum = 0;
  for (const [k, weight] of WEIGHED) sum += weight * (k === "aspect" || k === "macroAspect" ? Math.max(0, m[k] - 1) : m[k]);
  return sum;
}

const WEIGHED = Object.entries(SCORE_WEIGHTS) as [keyof typeof SCORE_WEIGHTS, number][];

/**
 * How near, in bond lengths, a labelled atom may lie to a bare vertex it is
 * not bonded to before its letter crowds the bonds meeting there; half a
 * bond is an overlap.
 */
export const LABEL_VERTEX = 0.6;

/** What a label on a bare vertex, or two labels' ink near each other, counts for on the measure, in crowdings, unless given. */
export const LABEL_ROOM = 0.5;

/**
 * Each label lying on a bare vertex: nearer than `LABEL_VERTEX`, its letter
 * running into the bonds that meet there - vancomycin's acid C=O with its
 * O on the corner of the benzene ring beside it, forskolin's 9-OH on its
 * ketone's carbon. By label, the vertex nearest it and how far in, 0 to 1
 * (1 at half a bond, an overlap). `apart` passes over a pair (bonded, or
 * drawn over each other as a solid is seen). Given the bonds at each atom,
 * a vertex is passed over where the label already lies on one of its
 * bonds: that ink is a clash (`LABEL_ON_BOND`), counted once, there.
 */
export function labelsOnVertices(
  x: readonly number[],
  y: readonly number[],
  L: number,
  labelled: readonly boolean[],
  apart: (a: number, b: number) => boolean,
  neighbours?: readonly (readonly number[])[],
  cells: Cells = cellsOf(x, y, [], L),
): Map<number, { vertex: number; by: number }> {
  const room = LABEL_VERTEX * L;
  const into = (LABEL_VERTEX - 0.5) * L;
  const out = new Map<number, { vertex: number; by: number }>();
  for (let a = 0; a < x.length; a++) {
    if (!labelled[a]) continue;
    for (let k = 0, count = cells.atomsNear(x[a], y[a], room, room); k < count; k++) {
      const b = cells.found[k];
      if (labelled[b] || a === b) continue;
      const dx = x[a] - x[b];
      const dy = y[a] - y[b];
      if (Math.abs(dx) >= room || Math.abs(dy) >= room) continue;
      const d = ownMath.hypot(dx, dy);
      if (d >= room || apart(a, b)) continue;
      if (neighbours?.[b].some((c) => c !== a && pointToSegment(x[a], y[a], x[b], y[b], x[c], y[c]) < LABEL_ON_BOND * L)) continue;
      const by = Math.min(1, (room - d) / into);
      if (by > (out.get(a)?.by ?? 0)) out.set(a, { vertex: b, by });
    }
  }
  return out;
}

const TAU = Math.PI * 2;
const deg = (r: number) => (r * 180) / Math.PI;

function median(v: number[]): number {
  if (!v.length) return 1;
  // (numbers sorted as numbers: the same order, without a call for each comparison)
  const s = v.every(Number.isFinite) ? Float64Array.from(v).sort() : [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Of a bridged system's cycles as small as its smallest set's rings, a
 * smallest set: as many as its rings, shortest first, then the nearest
 * regular, each kept where no sum of those kept gives it.
 */
function bestFitting(t: { own: readonly number[][]; alike: readonly number[][] }, x: readonly number[], y: readonly number[], bond: number): number[][] {
  const bondOf = new Map<number, number>();
  const n = x.length;
  const vectorOf = (r: readonly number[]) => {
    let v = 0n;
    r.forEach((a, k) => {
      const b = r[(k + 1) % r.length];
      const key = a < b ? a * n + b : b * n + a;
      if (!bondOf.has(key)) bondOf.set(key, bondOf.size);
      v ^= 1n << BigInt(bondOf.get(key)!);
    });
    return v;
  };
  const ranked = t.alike.map((r) => ({ r, off: ringIrregularity(x, y, r, bond) })).sort((p, q) => p.r.length - q.r.length || p.off - q.off);
  const basis: bigint[] = [];
  const kept: number[][] = [];
  for (const { r } of ranked) {
    let v = vectorOf(r);
    for (const b of basis) if ((v ^ b) < v) v ^= b;
    if (!v) continue;
    basis.push(v);
    basis.sort((p, q) => (p > q ? -1 : p < q ? 1 : 0));
    kept.push(r);
    if (kept.length === t.own.length) break;
  }
  return kept;
}

/** How near a bond, in bond lengths, a label may lie before it is on it (a clash): a bare vertex, 0.3. */
export const LABEL_ON_BOND = 0.4;

/**
 * How far, in degrees, an angle inside a ring of five or six may lie from its regular polygon's (108, 120) before the ring has lost
 * its shape: half the lattice's step of 60. A pentagon set on a lattice corner is 12 off, rings eased among rings fused round them
 * about 20; a ring bent in at an atom, 60 or more.
 */
export const RING_ANGLE_LOST = 30;
/** How short a ring bond may be against the drawing's bond, or as much longer (its inverse), before its ring has lost its shape. */
export const RING_BOND_LOST = 0.75;

/** Whether a ring of five or six as drawn has lost its shape: an angle inside it `RING_ANGLE_LOST` off, or a bond `RING_BOND_LOST` off. */
export function ringMisshapen(xs: readonly number[], ys: readonly number[], ring: readonly number[], bond: number): boolean {
  const k = ring.length;
  const ideal = 180 - 360 / k;
  let area = 0;
  for (let i = 0; i < k; i++) area += xs[ring[i]] * ys[ring[(i + 1) % k]] - xs[ring[(i + 1) % k]] * ys[ring[i]];
  for (let i = 0; i < k; i++) {
    const [p, a, q] = [ring[(i - 1 + k) % k], ring[i], ring[(i + 1) % k]];
    const [ux, uy, vx, vy] = [xs[p] - xs[a], ys[p] - ys[a], xs[q] - xs[a], ys[q] - ys[a]];
    const angle = (Math.abs(ownMath.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * 180) / Math.PI;
    // (the angle inside the ring: past 180 where the ring turns the other way at this atom)
    const turn = (xs[a] - xs[p]) * (ys[q] - ys[a]) - (ys[a] - ys[p]) * (xs[q] - xs[a]);
    const inside = Math.sign(turn) === Math.sign(area) ? angle : 360 - angle;
    // (more than that by a little: an angle just 30 off, half a lattice step, read alike whatever its last bit)
    if (Math.abs(inside - ideal) > RING_ANGLE_LOST + 1e-6) return true;
    const length = ownMath.hypot(xs[q] - xs[a], ys[q] - ys[a]) / bond;
    if (length < RING_BOND_LOST || length > 1 / RING_BOND_LOST) return true;
  }
  return false;
}

/** How far a ring is from a regular polygon of its size, in bond lengths. */
export function ringIrregularity(
  xs: readonly number[],
  ys: readonly number[],
  ring: readonly number[],
  bond: number,
): number {
  const k = ring.length;
  const cx = ring.reduce((s, i) => s + xs[i], 0) / k;
  const cy = ring.reduce((s, i) => s + ys[i], 0) / k;
  const ideal = bond / (2 * ownMath.sin(Math.PI / k)); // circumradius
  let best = Infinity;
  for (const dir of [1, -1]) {
    // the regular polygon's turn that best fits these vertices
    let sx = 0;
    let sy = 0;
    ring.forEach((a, i) => {
      const t = ownMath.atan2(ys[a] - cy, xs[a] - cx) - (dir * i * TAU) / k;
      sx += ownMath.cos(t);
      sy += ownMath.sin(t);
    });
    const t0 = ownMath.atan2(sy, sx);
    let sum = 0;
    ring.forEach((a, i) => {
      const t = t0 + (dir * i * TAU) / k;
      const dx = xs[a] - (cx + ideal * ownMath.cos(t));
      const dy = ys[a] - (cy + ideal * ownMath.sin(t));
      sum += dx * dx + dy * dy;
    });
    best = Math.min(best, Math.sqrt(sum / k) / bond);
  }
  return best;
}


/**
 * A label's ink, from its atom in bond lengths (y up), as the drawing sets
 * it: its symbol's first letter centred on the atom, half a bond high, the
 * rest after it, and its H where the drawing puts it (hydrogenSpot), with
 * its count. A charged carbon, a bare vertex, has none here.
 */
export function inkBoxes(el: string, hs: number, ways: readonly { x: number; y: number }[], side?: LabelSide): { x0: number; x1: number; y0: number; y1: number }[] {
  // (a name set by hand on two lines, NMOM: its atom's symbol, and the group over or under it)
  if ((side === "above" || side === "below") && isName(el)) return Object.values(twoLineBoxes(el, side, ways));
  return inkBoxesWith(el, hs, () => (ways.length || side ? hydrogenSpot(ways, side) : { x: 0.5, y: 0 }));
}

/** The same (`inkBoxes`), its H where `spot` says it goes, asked only where it has one. */
function inkBoxesWith(el: string, hs: number, spot: () => { x: number; y: number }): { x0: number; x1: number; y0: number; y1: number }[] {
  const symbol = el === "C" ? 0 : el.length;
  if (!symbol) return [];
  const boxes = [{ x0: -0.25, x1: 0.25 + 0.4 * (symbol - 1), y0: -0.25, y1: 0.25 }];
  if (hs > 0) {
    const h = spot();
    const count = hs > 1 ? 0.3 : 0;
    boxes.push(
      h.x < 0
        ? { x0: h.x - 0.2 - count, x1: h.x + 0.2, y0: -0.25, y1: 0.25 }
        : { x0: h.x - 0.2, x1: h.x + 0.2 + count, y0: h.y - 0.25, y1: h.y + 0.25 },
    );
  }
  return boxes;
}

/**
 * How much paper, in bond lengths, two labels' ink wants between it before
 * they read as crowded - one over the other (cortisol's two HO's a bond
 * apart, one straight over the other), or side by side; and how little
 * before they count as fully crowded.
 */
export const INK_GAP = 0.5;
export const INK_TIGHT = 0.2;

/**
 * Each pair of labels, not bonded, whose ink - symbol on symbol, or H on
 * H, where the drawing puts them (`inkBoxes`) - comes nearer than
 * `INK_GAP`: by pair,
 * how far in, 0 to 1 (1 at `INK_TIGHT`). Names (OTBS) are passed over:
 * their letters are given room by themselves. `apart` passes over a pair
 * (bonded, or drawn over each other as a solid is seen).
 */
export function labelsCrowding(
  x: readonly number[],
  y: readonly number[],
  L: number,
  elements: readonly string[],
  hydrogens: readonly number[],
  labelled: readonly boolean[],
  neighbours: readonly (readonly number[])[],
  apart: (a: number, b: number) => boolean,
  /** The side each label runs to where the chemist set it (`LayoutAtom.labelSide`): its H there. */
  sides?: readonly (LabelSide | undefined)[],
  cells: Cells = cellsOf(x, y, [], L),
  /** Where each label's H goes from its atom (`hydrogenSpot`), its side as `sides` has it. */
  spotAt: (a: number, side: LabelSide | undefined) => { x: number; y: number } = (a, side) => hydrogenSpot(waysFrom(x, y, a, neighbours[a]), side),
): { a: number; b: number; by: number }[] {
  const reach = (1 + INK_GAP) * L;
  // (each label's boxes, drawn up when another label is first found near it)
  const inks = new Map<number, { x0: number; x1: number; y0: number; y1: number }[]>();
  const drawnUp = (a: number) => {
    const side = sides?.[a];
    const boxes = inkBoxesWith(elements[a], hydrogens[a] ?? 0, () => (neighbours[a].length || side ? spotAt(a, side) : { x: 0.5, y: 0 }));
    return boxes.map((b) => ({ x0: x[a] + b.x0 * L, x1: x[a] + b.x1 * L, y0: y[a] + b.y0 * L, y1: y[a] + b.y1 * L }));
  };
  const inkOf = (a: number) => {
    let ink = inks.get(a);
    if (!ink) inks.set(a, (ink = drawnUp(a)));
    return ink;
  };
  const inked = (a: number) => labelled[a] && !isName(elements[a]);
  const out: { a: number; b: number; by: number }[] = [];
  for (let a = 0; a < x.length; a++) {
    if (!inked(a)) continue;
    for (let k = 0, count = cells.atomsNear(x[a], y[a], reach + L, reach); k < count; k++) {
      const b = cells.found[k];
      if (b <= a) continue;
      if (!inked(b) || Math.abs(x[a] - x[b]) > reach + L || Math.abs(y[a] - y[b]) > reach || apart(a, b)) continue;
      const [ia, ib] = [inkOf(a), inkOf(b)];
      if (!ia.length || !ib.length) continue;
      // (symbol on symbol, H on H: an H on another's symbol is the H's own
      // rule's, which leaves a sliver of paper enough one over the other)
      let gap = Infinity;
      for (let i = 0; i < ia.length; i++) {
        for (let j = 0; j < ib.length; j++) {
          if ((i === 0) !== (j === 0)) continue;
          const [p, q] = [ia[i], ib[j]];
          gap = Math.min(gap, Math.max(p.x0 - q.x1, q.x0 - p.x1, p.y0 - q.y1, q.y0 - p.y1));
        }
      }
      if (gap >= INK_GAP * L) continue;
      out.push({ a, b, by: Math.min(1, (INK_GAP * L - gap) / ((INK_GAP - INK_TIGHT) * L)) });
    }
  }
  return out;
}

/**
 * How far a label's ink reaches along `d` from its atom, in bond lengths, of
 * what lies in the path of a bond leaving that way: its symbol's first letter
 * centred on the atom, half a bond high, the rest after it, and its H where
 * the drawing sets it (hydrogenSpot), as inkReach reckons them. A charged
 * carbon, a bare vertex, reaches nowhere.
 */
function labelInk(el: string, hs: number, ways: readonly { x: number; y: number }[], d: { x: number; y: number }, side?: LabelSide): number {
  const boxes = inkBoxes(el, hs, ways, side);
  if (!boxes.length) return 0;
  // (the band a line and a little paper either side of it take)
  const band = 0.1;
  const n = { x: -d.y, y: d.x };
  let reach = 0;
  for (const b of boxes) {
    const corners = [
      { x: b.x0, y: b.y0 },
      { x: b.x1, y: b.y0 },
      { x: b.x1, y: b.y1 },
      { x: b.x0, y: b.y1 },
    ];
    corners.forEach((c, i) => {
      const e = corners[(i + 1) % 4];
      const sc = c.x * n.x + c.y * n.y;
      const se = e.x * n.x + e.y * n.y;
      const along = (t: number) => (c.x + t * (e.x - c.x)) * d.x + (c.y + t * (e.y - c.y)) * d.y;
      if (Math.abs(sc) <= band) reach = Math.max(reach, along(0));
      for (const edge of [-band, band]) {
        if ((sc - edge) * (se - edge) < 0) reach = Math.max(reach, along((edge - sc) / (se - sc)));
      }
    });
  }
  return reach;
}

/**
 * Where a label's H is written, from its atom in bond lengths (`h`, from
 * hydrogenSpot), and whether its count follows it (`count`): written after
 * the symbol or under it, its count after it; written before the symbol
 * with a count (H2N), the count between the two, so the H a count's width
 * further out - it was taken as beside the symbol, and H2N's H ran into an
 * O a bond to the left of the N unseen (cephalosporin C's).
 */
export function hydrogenWritten(h: { x: number; y: number }, hs: number): { x: number; y: number; count: boolean } {
  if (hs > 1 && h.x < 0) return { x: h.x - HYDROGEN_COUNT, y: h.y, count: true };
  return { x: h.x, y: h.y, count: hs > 1 && h.x >= 0 };
}

/** How wide an H's count (the 2 of NH2) is, in bond lengths. */
export const HYDROGEN_COUNT = 0.3;

/** How far from upright a label's one bond may lean and the label still read either way (lib/chem/layout2d, names `UPRIGHT`). */
const UPRIGHT_SIN = ownMath.sin((10 * Math.PI) / 180);

/**
 * The atoms whose label could read either way: an element's label with H (OH, NH2, SH), its one bond upright, no side set by
 * the chemist, it not drawn in depth and neither it nor its neighbour in perspective (a cage drawn as a solid: its own rule). A label
 * on a ring atom of a bridge drawn across flat rings - in depth, not in perspective - reads either way, as on a flat ring:
 * an OH on a ring drawn across another, written HO where OH would run into a carboxyl's O beside it (docs/LAYOUT-2D.md).
 */
function readsEitherWay(g: Geometry, a: number, neighbours: readonly (readonly number[])[]): boolean {
  if (!g.labelled?.[a] || !((g.hydrogens?.[a] ?? 0) > 0) || g.sides?.[a]) return false;
  const el = g.elements?.[a];
  if (!el || el === "C" || isName(el) || neighbours[a].length !== 1) return false;
  const b = neighbours[a][0];
  if (g.depth?.[a] != null || g.perspective?.[a] || g.perspective?.[b]) return false;
  const dx = g.x[b] - g.x[a];
  const dy = g.y[b] - g.y[a];
  return Math.abs(dx) <= ownMath.hypot(dx, dy) * UPRIGHT_SIN;
}

/**
 * Whether an atom's label may be put to read on its row (`Geometry.reads`) though its bond is not upright: an element's label with
 * H (OH, NH, NH2), no side set by the chemist, it not drawn in depth and neither it nor any neighbour in perspective (a cage drawn
 * as a solid: its own rule) - its H then on a side of its row its bonds leave free (`rowSideFree`), as one set by hand is.
 */
function readsAside(g: Geometry, a: number, neighbours: readonly (readonly number[])[]): boolean {
  if (!g.labelled?.[a] || !((g.hydrogens?.[a] ?? 0) > 0) || g.sides?.[a] || !neighbours[a].length) return false;
  const el = g.elements?.[a];
  if (!el || el === "C" || isName(el) || g.depth?.[a] != null || g.perspective?.[a]) return false;
  return !neighbours[a].some((b) => g.perspective?.[b]);
}

/** The ways an atom's bonds leave it, as unit vectors. */
const waysAt = (g: Geometry, a: number, neighbours: readonly (readonly number[])[]) => waysFrom(g.x, g.y, a, neighbours[a]);

/** The ways from an atom to others, as unit vectors. */
function waysFrom(x: readonly number[], y: readonly number[], a: number, to: readonly number[]): { x: number; y: number }[] {
  return to.map((b) => {
    const d = ownMath.hypot(x[b] - x[a], y[b] - y[a]) || 1;
    return { x: (x[b] - x[a]) / d, y: (y[b] - y[a]) / d };
  });
}

/**
 * What is worked out of a few atoms' places alone, by place in `atoms`, kept while every one of them lies just where it did (and
 * `key`, whatever else it goes by, is the same): a layout measures one piece over and over with a few of its atoms moved, and the
 * rest need not be worked out again. The value kept is the one worked out, to its last bit.
 */
function keptWhere<T>(atoms: readonly (readonly number[])[]): (k: number, x: readonly number[], y: readonly number[], key: unknown, work: () => T) => T {
  const kept: ({ at: Float64Array; key: unknown; value: T } | undefined)[] = [];
  return (k, x, y, key, work) => {
    const own = atoms[k];
    const last = kept[k];
    if (last && last.key === key) {
      let same = true;
      for (let i = 0; i < own.length && same; i++) same = last.at[2 * i] === x[own[i]] && last.at[2 * i + 1] === y[own[i]];
      if (same) return last.value;
    }
    const at = last?.at ?? new Float64Array(2 * own.length);
    for (let i = 0; i < own.length; i++) {
      at[2 * i] = x[own[i]];
      at[2 * i + 1] = y[own[i]];
    }
    const value = work();
    kept[k] = { at, key, value };
    return value;
  };
}

/**
 * A number worked out of the way from one atom to another, for each of `pairs`, kept while that way is the same (as `keptWhere`): the
 * bonds of the atoms a move leaves alone, and of those it carries along without a turn.
 */
function keptAlong(pairs: readonly (readonly [number, number])[], of: (dx: number, dy: number, k: number) => number): (x: readonly number[], y: readonly number[]) => number[] {
  const way = new Float64Array(2 * pairs.length).fill(NaN);
  const value = new Float64Array(pairs.length);
  return (x, y) => {
    const out = new Array<number>(pairs.length);
    for (let k = 0; k < pairs.length; k++) {
      const [a, b] = pairs[k];
      const dx = x[b] - x[a];
      const dy = y[b] - y[a];
      if (way[2 * k] !== dx || way[2 * k + 1] !== dy) {
        way[2 * k] = dx;
        way[2 * k + 1] = dy;
        value[k] = of(dx, dy, k);
      }
      out[k] = value[k];
    }
    return out;
  };
}

/** A drawing's atoms by their bonds: each atom's neighbours, and where its label's H goes (`hydrogenSpot`, by its side) as it is placed. */
type AtBonds = { neighbours: number[][]; spotAt: (x: readonly number[], y: readonly number[], a: number, side: LabelSide | undefined) => { x: number; y: number } };

/** Each drawing's (`AtBonds`), kept with its bonds, as its residues are. */
const bondsAsked = new WeakMap<readonly Edge[], AtBonds & { atoms: number }>();

function atBondsOf(edges: readonly Edge[], atoms: number): AtBonds {
  const had = bondsAsked.get(edges);
  if (had && had.atoms === atoms) return had;
  const neighbours: number[][] = Array.from({ length: atoms }, () => []);
  for (const [p, q] of edges) {
    neighbours[p].push(q);
    neighbours[q].push(p);
  }
  const spots = keptWhere<{ x: number; y: number }>(neighbours.map((nb, a) => [a, ...nb]));
  const made = {
    atoms,
    neighbours,
    spotAt: (x: readonly number[], y: readonly number[], a: number, side: LabelSide | undefined) => spots(a, x, y, side, () => hydrogenSpot(waysFrom(x, y, a, neighbours[a]), side)),
  };
  bondsAsked.set(edges, made);
  return made;
}

/**
 * The way an atom's label is drawn to read (`Geometry.reads`): on a side its bonds leave free -
 * and so one on a group of a sugar's chair, beside a ring drawn in perspective, that the chairs put to read so (chairTurns), as the page
 * draws it.
 */
function readDrawn(g: Geometry, a: number, neighbours: readonly (readonly number[])[]): LabelSide | undefined {
  const r = g.reads?.[a];
  if (!r) return undefined;
  const onChair = (g.hydrogens?.[a] ?? 0) > 0 && !g.perspective?.[a] && !g.sides?.[a] && neighbours[a].some((b) => g.perspective?.[b]);
  return (readsAside(g, a, neighbours) || onChair) && rowSideFree(waysAt(g, a, neighbours), r) ? r : undefined;
}

/**
 * The ways each label may be put to read as the page draws it (`Geometry.reads`): either way on an upright bond
 * (`readsEitherWay`); otherwise, for an element's label with H whose side nobody set (`readsAside`), on its row on each side its
 * bonds leave free; and last its H over or under it, on the side away from its bonds, where that is free. None for any other label.
 */
export function readingsOpen(g: Geometry): LabelSide[][] {
  const neighbours = neighboursOf(g);
  return g.x.map((_, a) => {
    if (!readsAside(g, a, neighbours)) return [];
    const ways = waysAt(g, a, neighbours);
    const row: LabelSide[] = readsEitherWay(g, a, neighbours) ? ["left", "right"] : ["right", "left"];
    const away = ways.reduce((sum, w) => sum + w.y, 0) >= 0 ? "below" : "above";
    return [...row, away as LabelSide].filter((side) => rowSideFree(ways, side));
  });
}

/** Each atom's neighbours by the drawing's bonds. */
const neighboursOf = (g: Geometry): readonly (readonly number[])[] => atBondsOf(g.edges, g.x.length).neighbours;

/** The sides the labels are measured with: the chemist's, and where none, the way a label is put to read and drawn so (`readDrawn`). */
function sidesRead(g: Geometry): (LabelSide | undefined)[] {
  const neighbours = neighboursOf(g);
  return g.x.map((_, a) => g.sides?.[a] ?? readDrawn(g, a, neighbours));
}

/**
 * Which way each label that could read either way (`readsEitherWay`) reads best in a drawing: leftward (HO, H2N) where its H
 * there runs into fewer atoms, bonds, names and other labels' H than rightward (OH, NH2), as the drawing measures them
 * (`hydrogensInTheWay`); rightward, as the page draws it unset, otherwise - and as given (`Geometry.reads`) where it is. A
 * crowding cleared so moves no atom: the layout's scorer reads every drawing so, and its last step reads the finished one so
 * before it straightens a bent angle (engine `straightened`).
 */
export function readingsChosen(g: Geometry, given?: Cells): (LabelSide | undefined)[] {
  const L = 1;
  const { neighbours, spotAt } = atBondsOf(g.edges, g.x.length);
  const either = g.x.map((_, a) => !g.reads?.[a] && readsEitherWay(g, a, neighbours));
  const out: (LabelSide | undefined)[] = g.x.map((_, a) => g.reads?.[a]);
  if (!either.some(Boolean)) return out;
  const way = (a: number, b: number) => {
    const d = ownMath.hypot(g.x[b] - g.x[a], g.y[b] - g.y[a]) || 1;
    return { x: (g.x[b] - g.x[a]) / d, y: (g.y[b] - g.y[a]) / d };
  };
  // (the other labels' H where they stand, and the names' letters)
  const spots = g.x.flatMap((_, a) => {
    if (either[a] || !g.labelled?.[a] || !((g.hydrogens?.[a] ?? 0) > 0) || g.elements?.[a] === "C" || !neighbours[a].length) return [];
    const side = g.sides?.[a] ?? readDrawn(g, a, neighbours);
    const w = hydrogenWritten(spotAt(g.x, g.y, a, side), g.hydrogens![a]);
    return [{ x: g.x[a] + w.x * L, y: g.y[a] + w.y * L, count: w.count }];
  });
  const names = g.elements?.some((e) => isName(e)) ? [...namesLaid({ x: g.x, y: g.y, edges: g.edges, elements: g.elements, hydrogens: g.hydrogens, ...(g.sides ? { sides: g.sides } : {}), ...(g.reads ? { reads: g.reads } : {}) }, L).values()].map((v) => v.box) : [];
  const cells = given ?? cellsOf(g.x, g.y, g.edges, L);
  const runsInto = (a: number, side: "left" | "right") => {
    const w = hydrogenWritten(hydrogenSpot([way(a, neighbours[a][0])], side), g.hydrogens![a]);
    const h = { x: g.x[a] + w.x * L, y: g.y[a] + w.y * L };
    let count = 0;
    for (let k = 0, near = cells.atomsNear(h.x, h.y, INTO_ACROSS * L, INTO_UP * L); k < near; k++) {
      const b = cells.found[k];
      if (b !== a && hydrogenRunsInto({ x: (g.x[b] - h.x) / L, y: (g.y[b] - h.y) / L }, !!g.labelled?.[b], w.count)) count++;
    }
    for (const o of spots) if (hydrogensMeet({ x: h.x / L, y: h.y / L, count: w.count }, { x: o.x / L, y: o.y / L, count: o.count })) count++;
    for (let k = 0, near = cells.bondsNear(h.x, h.y, 0.3 * L); k < near; k++) {
      const [p, q] = g.edges[cells.found[k]];
      if (p !== a && q !== a && pointToSegment(h.x, h.y, g.x[p], g.y[p], g.x[q], g.y[q]) < 0.3 * L) count++;
    }
    for (const box of names) if (atomDepth(box, h, true, L) > 0) count++;
    return count;
  };
  for (let a = 0; a < g.x.length; a++) if (either[a] && runsInto(a, "left") < runsInto(a, "right")) out[a] = "left";
  return out;
}

/**
 * Whether an atom `d` off a label's H (in bond lengths, y up) is where the
 * H's ink runs into it - its own ink, a label's (`labelled`) or a bare
 * vertex's: an H's ink is 0.4 of a bond across and half a bond high, an O's
 * a little more; side by side they want a word's space between them, or
 * OH O reads as one word - 0.8 of a bond between the H and the other
 * symbol's middle (at 0.65, tacrolimus's OH ended 0.69 short of its
 * piperidine's N and read OHN) - one over the other a sliver of paper.
 * Its count (`count`),
 * written after it and set lower, reaches as far again to the right and a
 * little further down (NH2's 2 above an O under it).
 */
export function hydrogenRunsInto(d: { x: number; y: number }, labelled: boolean, count: boolean): boolean {
  const w = labelled ? 0.8 : 0.33;
  const t = labelled ? 0.58 : 0.33;
  const right = count ? w + 0.3 : w;
  const down = count ? t + 0.1 : t;
  return d.x > -w && d.x < right && d.y > -down && d.y < t;
}

/** The furthest an atom an H's ink runs into may lie from it (`hydrogenRunsInto`), across and up, in bond lengths. */
export const INTO_ACROSS = 1.1;
export const INTO_UP = 0.68;

/**
 * Whether two labels' H's, where the drawing writes them (`hydrogenWritten`: each from its atom, in bond lengths, and whether its
 * count follows it), run into each other: as an H runs into another label's symbol (`hydrogenRunsInto`) - side by side a word's
 * space, 0.8 of a bond, or NH HN reads as one word (bacitracin's peptide NH beside its histidine's imidazole HN), one over the
 * other a sliver of paper - each with its own count after it.
 */
export function hydrogensMeet(h: { x: number; y: number; count: boolean }, o: { x: number; y: number; count: boolean }): boolean {
  return hydrogenRunsInto({ x: o.x - h.x, y: o.y - h.y }, true, h.count) || hydrogenRunsInto({ x: h.x - o.x, y: h.y - o.y }, true, o.count);
}

/** How near, at most, an atom lies to a bond's line to count as on it: far above a last bit, far below anything seen (geometry `TIE`). */
const TOUCH = 1e-9;

function segmentsCross(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  // (a point within TOUCH of the other's line, for the lengths, is on it, and does not cross it: a pi system's star laid on its own
  // C=C, by design, whichever side the last bits put it)
  const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => {
    const v = (qx - px) * (ry - py) - (qy - py) * (rx - px);
    return Math.abs(v) <= TOUCH * (Math.abs(qx - px) + Math.abs(qy - py)) * (Math.abs(rx - px) + Math.abs(ry - py)) ? 0 : Math.sign(v);
  };
  return (
    o(ax, ay, bx, by, cx, cy) * o(ax, ay, bx, by, dx, dy) < 0 &&
    o(cx, cy, dx, dy, ax, ay) * o(cx, cy, dx, dy, bx, by) < 0
  );
}

/** How far a point is from a segment. */
export function pointToSegment(
  px: number, py: number, ax: number, ay: number, bx: number, by: number,
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2)) : 0;
  return ownMath.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

/**
 * The rings alike in size to a bridged system's smallest set (`ringsAlike`),
 * by the bonds they were found among: the same molecule is measured over
 * and over while it is laid out.
 */
const alikeRings = new WeakMap<readonly Edge[], number[][]>();

/** What a measure reads of a drawing's structure alone, whatever its atoms' places (`structureOf`). */
type Structure = {
  rings: number[][];
  /** The bonds whose lengths are measured: their ends, and what the length is taken over (a metal's bond is drawn long). */
  measured: [number, number, number][];
  /** Each one's length over that, and which way each of `latticeBonds` runs, in degrees, as they are placed (`keptAlong`). */
  lengthsAt: (x: readonly number[], y: readonly number[]) => number[];
  latticeWays: (x: readonly number[], y: readonly number[]) => number[];
  inRing: Set<number>;
  /** Each ring atom's ring system, by its place in `systems` as they were merged. */
  systemOf: Map<number, number>;
  /** The ring systems. */
  live: Set<number>[];
  bonded: Set<number>;
  neighbours: number[][];
  orderOf: Map<number, number>;
  /** The rings of eight or fewer drawn flat. */
  small: number[][];
  /**
   * Those of five and six whose shape is read (`misshapenRings`): not one of a bridged system of rings under twelve - two of them
   * sharing three atoms or more, among rings fused to each other - which arcs round its bridge by what it is, nor a chelate's, its
   * angle at the metal the metal's own.
   */
  shapedRings: number[][];
  /**
   * Each bridged system drawn flat with more than one smallest set of
   * rings: its rings among `small`, and every cycle as small as one of
   * them (`ringsAlike`) - its shapes read from the set that fits best.
   */
  tiedSets: { own: number[][]; alike: number[][] }[];
  inSmall: Set<number>;
  /** The rings of nine or more not run mostly through other rings. */
  macrocycles: number[][];
  ringBonds: Set<number>;
  /** The bonds that can lie on the lattice, each in the frame or not, and the step of its lattice. */
  latticeBonds: { a: number; b: number; frame: boolean; step: number; offset?: number }[];
  /** The tips of three-membered rings fused on another ring (lib/layout/perceive `threeRingTip`). */
  tips: Set<number>;
  frames: Set<number>[];
  inFrame: number[];
  ringNeighbours: number[][];
  /** Each atom's neighbours in none of its rings. */
  outsideOf: number[][];
  /** The rings through each atom. */
  ringsAt: number[][][];
  /** The rings through each atom whose middle a bond out of it is kept from. */
  centresAt: number[][][];
  /** Each stereocentre at a fusion of rings with its H not drawn yet. */
  hiddenAt: boolean[];
  /** In a complex, the rings of six or fewer drawn flat that an atom of something else may be hidden inside, each with its system. */
  insideRings: { ring: number[]; system: number | undefined }[];
  /** The atoms passed over there: an H, or one in perspective or bonded to one. */
  passedInside: boolean[];
  /** The largest system's rings of up to eight, fused and not bridged; none without a ring. */
  fusedMain: number[][];
  /** Each system's rings of up to eight, where it has two or more and no larger ring; else null. */
  ownOf: (number[][] | null)[];
  /**
   * The atoms from left to right and the bonds by their boxes' left sides,
   * as the last measure of the same structure had them: a layout measures
   * one piece placed a little otherwise each time, nearly in order already.
   */
  sorted: { atoms: Int32Array | null; bonds: Int32Array | null };
  /** Whether any of its labels is a name (OTBS, PPh3); and whether they alone say which way each reads - no label at the end of one bond has an H that may be put on either side of it. */
  named: boolean;
  namesAlone: boolean;
  /** Where the drawings of it measured so far were at fault, by number (`faultsOf`), as many as are kept (`FAULTS_KEPT`). */
  faults: Set<number>;
  /** What each atom's angles add to the angle error, and how far each ring of `small` is off its polygon and each of `shapedRings` from its shape, as they were last placed. */
  angleAt: ReturnType<typeof keptWhere<number[]>>;
  ringOff: ReturnType<typeof keptWhere<number>>;
  ringLost: ReturnType<typeof keptWhere<boolean>>;
} & OpenParts;

/** What a measure reads of a drawing's open parts and of the way it reads, by its bonds alone (`openPartsOf`). */
type OpenParts = {
  /** The P and S drawn as a cross, square to the page. */
  isCross: boolean[];
  /** The atoms of four single bonds a long chain runs through, two ends on each (./mainChain `endsOnChain`). */
  onChain: boolean[];
  /** A trident's three like ends, at its middle atom; null at any other. */
  ends: (number[] | null)[];
  /** The ends in no ring: atoms with one bond. */
  leaf: boolean[];
  /** Chains: runs of atoms in no ring, each with two bonds or a branch point of a main chain (`chainAtBranches`), five or more with what they end on. */
  runs: number[][];
  /** Those branch points, each with its two atoms along the chain. */
  passed: ReadonlyMap<number, readonly [number, number]>;
  /** The chain the drawing is, where there is one (`loneChainOf`). */
  loneChain: LoneChain | null;
  /**
   * The strands: the open parts of the structure, split where they branch and where they meet a ring, and the ends one is carried
   * on into before its first atom and after its last, as good as each other (`before`, `after`; none where it is not carried on).
   */
  paths: { bare: number[]; before: number[]; after: number[] }[];
  /** What the reading order is read from (`Reading`). */
  reading: Reading;
  /** The stereocentres that show the drawing's face: each with its one bond out of its rings. */
  faced: { c: number; out: number; t: { neighbours: readonly number[]; volume: number } }[];
};

/** The atoms the reading order is read from, by what they are; none without the elements. */
type Reading = {
  /** Each carboxyl's carbon with the chain it heads: the end of that chain as far as it runs unbranched; on a ring, -1, and whether it is an acid's. */
  headed: { a: number; end: number; acid: boolean }[];
  /** Each residue's N and carbonyl carbon, and each run of residues' first N and last carbonyl carbon. */
  ways: [number, number][];
  /** The last carbonyl carbon of each run whose main chain may run on into it, with its alpha carbon and its C=O's O (-1 where it has not one). */
  lastCarbonyls: { c: number; alpha: number; oxo: number }[];
  /** Each amino acid's NH2 at the start of its backbone, with its alpha carbon: not a peptide's laid level. */
  amines: [number, number][];
  /** Each acid's carbon with its C=O's O, and whether another C=O competes for the place above. */
  acids: { a: number; oxo: number; strict: boolean }[];
  /** Each cross with one double-bonded O, and that O. */
  crossed: [number, number][];
  /** Each chain's own C=O, its carbon and its O. */
  chainCarbonyls: [number, number][];
  /** Each acid's or ester's carbon with the methyl at the end of its chain, eight bonds off or more. */
  tails: [number, number][];
};

/**
 * Each drawing's structure, by its bonds, with the arrays it was read
 * from: a layout measures one piece over and over, placed otherwise each
 * time, with the same arrays (`scorer`).
 */
const structures = new WeakMap<readonly Edge[], { from: readonly unknown[]; structure: Structure }>();

/** Whether a ring is drawn in depth - a cage's, or one a bridge makes across a ring - and so seen in perspective, not as a polygon. */
function seenInDepth(g: Geometry, r: readonly number[]): boolean {
  return (!!g.perspective && r.every((a) => g.perspective![a])) || r.some((a) => (g.depth?.[a] ?? 0) !== 0);
}

/**
 * A ring's double bonds whose cis or trans is given (`Geometry.cisTrans`), by place round it - from its atom `i` to the next - and
 * whether its atoms either side, round the ring, are cis (as lib/layout/ringSystem reads the molecule's).
 */
function ringDoubles(g: Geometry, ring: readonly number[]): RingDouble[] {
  const n = ring.length;
  const bonded = (p: number, q: number) => g.edges.some(([a, b]) => (a === p && b === q) || (a === q && b === p));
  return (g.cisTrans ?? []).flatMap(({ bond, refs, cis }) => {
    const [a, b] = g.edges[bond];
    const [i, j] = [ring.indexOf(a), ring.indexOf(b)];
    if (i < 0 || j < 0) return [];
    const k = (i + 1) % n === j ? i : (j + 1) % n === i ? j : -1;
    if (k < 0) return [];
    const [u, v] = [ring[k], ring[(k + 1) % n]];
    // (each end's given neighbour, and whether it is the ring's own: one out of the ring is across from it)
    const onU = refs[0] !== v && bonded(u, refs[0]) ? refs[0] : refs[1];
    const onV = onU === refs[0] ? refs[1] : refs[0];
    return [{ i: k, cis: cis !== (onU !== ring[(k - 1 + n) % n]) !== (onV !== ring[(k + 2) % n]) }];
  });
}

/** What a measure reads of a drawing's structure alone, worked out once for the same arrays. */
function structureOf(g: Geometry): Structure {
  const from = [g.x.length, g.orders, g.wedged, g.labelled, g.elements, g.hydrogens, g.charges, g.fourForm, g.onward, g.longChain, g.rings, g.cisTrans, g.perspective, g.depth, g.tetra];
  const known = structures.get(g.edges);
  if (known && known.from.every((v, i) => v === from[i])) return known.structure;
  const structure = readStructure(g);
  structures.set(g.edges, { from, structure });
  return structure;
}

function readStructure(g: Geometry): Structure {
  const { edges } = g;
  const n = g.x.length;
  const pair = (p: number, q: number) => (p < q ? p * n + q : q * n + p);
  const persp = g.perspective;
  const solid = (...atoms: number[]) => !!persp && atoms.every((a) => persp[a]);
  // (a bond to a drawn H is drawn short, by choice: it is left out; a
  // metal's to a ligand is drawn long, and measured against that - but in a
  // chelate's ring, which is drawn regular; not in a ring through two
  // metals, their bridges', drawn with a metal's bonds - section 7)
  const isH = (a: number) => g.elements?.[a] === "H";
  const rings = (g.rings as number[][] | undefined) ?? smallestRings(n, edges);
  const metalsIn = (r: readonly number[]) => r.filter((a) => isMetal(g.elements?.[a] ?? "")).length;
  const ringBond = new Set(rings.filter((r) => metalsIn(r) < 2).flatMap((r) => r.map((a, i) => pair(a, r[(i + 1) % r.length]))));
  // (nor a metal's bond to a pi system's star, which is the ring's own distance)
  const toMetal = (a: number, b: number) =>
    isMetal(g.elements?.[a] ?? "") !== isMetal(g.elements?.[b] ?? "") &&
    g.elements?.[a] !== "*" &&
    g.elements?.[b] !== "*" &&
    !ringBond.has(pair(a, b));
  const measured = edges
    .filter(([a, b]) => !isH(a) && !isH(b) && !solid(a, b))
    .map(([a, b]): [number, number, number] => [a, b, toMetal(a, b) ? METAL_BOND : 1]);

  const inRing = new Set(rings.flat());
  // ring systems: rings sharing atoms
  const systemOf = new Map<number, number>();
  const systems: Set<number>[] = [];
  for (const r of rings) {
    const touching = [...new Set(r.map((a) => systemOf.get(a)).filter((s): s is number => s != null))];
    const merged = new Set<number>(r);
    for (const t of touching) for (const a of systems[t]) merged.add(a);
    const id = systems.length;
    systems.push(merged);
    for (const a of merged) systemOf.set(a, id);
    for (const t of touching) systems[t] = new Set();
  }
  const live = systems.filter((s) => s.size > 0);
  const bonded = new Set(edges.map(([a, b]) => pair(a, b)));
  const neighbours: number[][] = Array.from({ length: n }, () => []);
  const orderOf = new Map<number, number>();
  edges.forEach(([a, b], e) => {
    neighbours[a].push(b);
    neighbours[b].push(a);
    orderOf.set(pair(a, b), g.orders?.[e] ?? 1);
  });
  const cross = (a: number) =>
    (g.elements?.[a] === "P" || g.elements?.[a] === "S") && neighbours[a].length === 4 && !inRing.has(a);
  // (and an atom in no ring, no stereocentre and no metal whose four neighbours are all ends - bonded to nothing else - or all
  // go on alike - each the same element with as many bonds, in a ring or not: an upright cross, as IUPAC draws one (GR-4.1.3) -
  // tetramethylammonium, tetramethylsilane, CCl4, CF2Cl2, BF4-, tetraphenylborate; a square-planar metal keeps its own form, and
  // a trident - three like ends and a fourth bond that goes on, a group on a skeleton: a tert-butyl's, a CF3's - its fan, as the
  // maintainer has it; four ends, a tert-butanol's, a CFCl3's, are the upright cross)
  // (a main-group centre with four single bonds and two lone pairs - XeF4, ICl4-, BrF4-, counted plainly: its valence electrons
  // by its group, less its charge, less its four bonds, leaving four - is square planar: the X, as GR-4.1.3's own figure draws
  // XeF4; with one lone pair (SF4) or none, not)
  const squareMain = (a: number) => {
    const el = g.elements?.[a];
    if (!el || neighbours[a].length !== 4 || inRing.has(a)) return false;
    if (neighbours[a].some((b) => (orderOf.get(pair(a, b)) ?? 1) !== 1)) return false;
    return twoLonePairsOnFour(el, g.charges?.[a] ?? 0);
  };
  const fourAlike = (a: number) => {
    const el = g.elements?.[a];
    if (!el || isMetal(el) || neighbours[a].length !== 4 || inRing.has(a) || g.tetra?.[a] || squareMain(a)) return false;
    const nb = neighbours[a];
    const end = (b: number) => neighbours[b].length === 1 && !g.onward?.[b];
    const elOf = (b: number) => g.elements?.[b] ?? "";
    const trident = ["C", "Si", "N"].includes(el) && !nb.every(end) && ["C", "F", "Cl", "Br", "I"].some((k) => nb.filter((b) => end(b) && elOf(b) === k).length === 3);
    if (trident) return false;
    if (nb.every(end)) return true;
    const kind = (b: number) => `${elOf(b)}:${neighbours[b].length}:${inRing.has(b) ? "r" : ""}`;
    return nb.every((b) => kind(b) === kind(nb[0]));
  };
  // (a metal with four bonds, in no ring - no chelate's - bound to no pi system's centre and to no other metal: the X only where it
  // is surely square planar - four donors on Pt(II), Pd(II), Au(III), Rh(I) or Ir(I), the oxidation state counted plainly from the
  // drawing, a donor whose valence is full without the bond to the metal nought and one the bond completes one, the metal's own
  // charge added - and every other such metal, an ambiguous one too (Ni(II), a state not counted plainly), the upright cross: the
  // text's form for four groups, stating no geometry, where the X states square planar)
  const metalFour = (a: number): "x" | "cross" | null => {
    if (inRing.has(a)) return null;
    const sq = squarePlanarMetal(
      {
        el: (i) => g.elements?.[i] ?? "",
        charge: (i) => g.charges?.[i] ?? 0,
        hs: (i) => g.hydrogens?.[i] ?? 0,
        neighbours: (i) => neighbours[i],
        order: (p, q) => orderOf.get(pair(p, q)) ?? 1,
      },
      a,
      (el, charge) => valencesAt(el, charge)[0],
    );
    if (!sq) return null;
    // (surely square planar: the X held where its four donors are ends and can lie round it one way only - PtCl4 2-, AuCl4-;
    // where they can lie more ways and the input gave none, the upright cross - an arrangement nobody gave is not drawn, and
    // Meno marks the centre (chem/engineLayout); where they go on, a phosphine's phenyls set on the lattice their own way, left
    // as it grows: held to the X there, its angles bent between the two)
    // (whether it can be arranged more than one way: identity's own test of the whole structure, lib/chem/identity
    //  `arrangementOpen` - two donors alike next to the metal can be different ligands further out)
    // (with its drawn centres, as the assembly asks it: one structure, one answer)
    const centre = (i: number) => g.tetra?.[i];
    const open =
      sq.sure &&
      arrangementOpen(
        {
          atoms: Array.from({ length: n }, (_, i) => ({ el: g.elements?.[i] ?? "", charge: g.charges?.[i] ?? 0, hs: g.hydrogens?.[i] ?? 0, ...(centre(i) ? { tetra: centre(i) as Tetrahedral } : {}) })),
          bonds: edges.map(([p, q]) => ({ a: p, b: q, order: orderOf.get(pair(p, q)) ?? 1 })),
        },
        a,
      );
    const chosen = !sq.sure || open ? "cross" : sq.ends ? "x" : null;
    // (as the chemist drew it, where Clean-up keeps that, for any metal: drawn upright, held upright; drawn as an X, never turned
    // upright - held to the X only where it would be anyway, left as it was drawn otherwise)
    const drawn = g.fourForm?.[a];
    if (drawn === "cross") return "cross";
    if (drawn === "x") return chosen === "x" ? "x" : null;
    return chosen;
  };

  const inDepth = (r: readonly number[]) => seenInDepth(g, r);
  // (and a ring of nine or more the layout draws regular - its double bonds all cis, where no zigzag of its size keeps them,
  // macrocycle `drawnRegular` - is measured as one of eight or fewer is, by its shape, not round its corners)
  const regular = new Set(rings.filter((r) => r.length >= 9 && drawnRegular(r, rings, ringDoubles(g, r))));
  const polygon = (r: number[]) => r.length <= 8 || regular.has(r);
  const small = rings.filter((r) => polygon(r) && !inDepth(r));
  const inSmall = new Set(rings.filter(polygon).flat());
  // (a ring of five or six whose shape is read: not one of a bridged system of rings under twelve - a macrocycle of twelve or more
  // holds the rings it runs through to their shape, ringClasses `cornersHeld` - nor a chelate's, whose angle at the metal is the
  // metal's own, section 7)
  const under = rings.filter((r) => r.length < HOLDS_RINGS);
  const joined = under.map((_, i) => i);
  const joinedTo = (i: number): number => (joined[i] === i ? i : (joined[i] = joinedTo(joined[i])));
  const bridging: number[] = [];
  under.forEach((r, i) =>
    under.forEach((q, j) => {
      if (j <= i || q.filter((v) => r.includes(v)).length < 2) return;
      joined[joinedTo(j)] = joinedTo(i);
      if (sharesThreeAtoms(q, r)) bridging.push(i);
    }),
  );
  const arcs = new Set(bridging.map(joinedTo));
  const shapedRings = small.filter((r) => (r.length === 5 || r.length === 6) && !arcs.has(joinedTo(under.indexOf(r))) && !r.some((a) => isMetal(g.elements?.[a] ?? "")));
  // (not one that runs through other rings - a porphyrin's, a
  // cyclodextrin's: that is a ring of rings, set round a circle)
  const threaded = (r: number[]) =>
    new Set(
      rings
        .filter((q) => q.length < r.length && sharesThreeAtoms(q, r))
        .flatMap((q) => q.filter((a) => r.includes(a))),
    ).size >=
    0.4 * r.length;
  const macrocycles = rings.filter((r) => r.length >= 9 && !threaded(r) && !regular.has(r));

  const ringBonds = new Set<number>();
  for (const r of rings) {
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length];
      ringBonds.add(pair(a, b));
    });
  }

  // the 30-degree lattice (layoutMetrics' tilt): the bonds that can lie on it
  const fitsLattice = new Set<number>();
  const offLattice = new Set<number>();
  // (each ring's once: a ring of rings has many)
  const squareRing = new Map(
    rings.map((r) => [r, (r.length === 4 || r.length === 6) && rings.every((q) => q === r || q.filter((a) => r.includes(a)).length <= 2)]),
  );
  const square = (r: readonly number[]) => squareRing.get(r as number[])!;
  for (const r of rings) {
    const fits = square(r);
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length];
      (fits ? fitsLattice : offLattice).add(pair(a, b));
    });
  }
  // The eye takes the largest ring system as the frame the drawing is
  // square to - of those with rings that can lie on the lattice, and all of
  // the largest where several are as large. A ring hung off it askew is then
  // askew, rather than the frame tilted. Without a ring, every bond counts.
  const latticeBonds: { a: number; b: number; frame: boolean; step: number; offset?: number }[] = [];
  // (a four-membered ring is a square with its sides level and upright - a
  // beta-lactam's, an oxetane's - not merely on the lattice)
  // (and so is a cross)
  const squareBonds = new Set(
    [
      ...rings
        .filter((r) => r.length === 4)
        .flatMap((r) => edges.filter(([a, b]) => r.includes(a) && r.includes(b))),
      ...edges.filter(([a, b]) => cross(a) || cross(b) || fourAlike(a) || fourAlike(b) || metalFour(a) === "cross" || metalFour(b) === "cross"),
    ].map(([a, b]) => pair(a, b)),
  );
  // (and a square-planar metal's four bonds square to the page turned 45 degrees: the X)
  const xBonds = new Set(edges.filter(([a, b]) => metalFour(a) === "x" || metalFour(b) === "x" || squareMain(a) || squareMain(b)).map(([a, b]) => pair(a, b)));
  // (the tips of three-membered rings fused on another ring - in that ring alone, the bond between its other two in another ring
  // too - and a pair of groups on one: drawn 90 degrees apart about straight out (lib/layout/geometry `TIP_PAIR_HALF`), each 15
  // degrees off the lattice where straight out lies on it, and measured so)
  const tips = new Set<number>();
  const tipPairs = new Set<number>();
  for (const r of rings) {
    if (r.length !== 3) continue;
    for (const a of r) {
      const [u, v] = r.filter((w) => w !== a);
      if (rings.some((q) => q !== r && q.includes(a))) continue;
      const fused = rings.some((q) => {
        if (q === r || !q.includes(u)) return false;
        const i = q.indexOf(u);
        return q[(i + 1) % q.length] === v || q[(i + q.length - 1) % q.length] === v;
      });
      if (!fused) continue;
      tips.add(a);
      const out = neighbours[a].filter((b) => !r.includes(b));
      if (out.length === 2) for (const b of out) tipPairs.add(pair(a, b));
    }
  }
  const fitting = live.filter((sys) => rings.some((r) => square(r) && r.every((a) => sys.has(a))));
  const frameSize = Math.max(0, ...fitting.map((sys) => sys.size));
  const frames = fitting.filter((sys) => sys.size === frameSize);
  for (const [a, b] of edges) {
    const k = pair(a, b);
    if (offLattice.has(k) && !fitsLattice.has(k)) continue;
    // a solid's bonds, and those out of it, lie as it is seen
    if (g.perspective?.[a] || g.perspective?.[b]) continue;
    const frame = frames.length
      ? fitsLattice.has(k) && frames.some((sys) => sys.has(a) && sys.has(b))
      : true;
    latticeBonds.push(
      xBonds.has(k) ? { a, b, frame, step: 90, offset: 45 } : tipPairs.has(k) ? { a, b, frame, step: 30, offset: 15 } : { a, b, frame, step: squareBonds.has(k) ? 90 : 30 },
    );
  }
  const inFrame = [...new Set(frames.flatMap((sys) => [...sys]))];

  // a ring atom's other bonds, against splitting the widest room between
  // its ring bonds evenly
  const ringNeighbours: number[][] = Array.from({ length: n }, () => []);
  for (const r of rings) {
    r.forEach((a, i) => {
      for (const b of [r[(i + 1) % r.length], r[(i + r.length - 1) % r.length]]) {
        if (!ringNeighbours[a].includes(b)) ringNeighbours[a].push(b);
      }
    });
  }
  // (the ring systems with a bridge in them: two rings sharing three atoms
  // or more anywhere among rings fused to each other)
  const bridgedAt = new Set<number>();
  let alike: number[][] = [];
  const tiedSets: Structure["tiedSets"] = [];
  {
    const system = rings.map((_, i) => i);
    const root = (i: number): number => (system[i] === i ? i : (system[i] = root(system[i])));
    const bridged = new Set<number>();
    rings.forEach((r, i) =>
      rings.forEach((q, j) => {
        if (j <= i) return;
        if (q.filter((v) => r.includes(v)).length < 2) return;
        system[root(j)] = root(i);
        if (sharesThreeAtoms(q, r)) bridged.add(i);
      }),
    );
    const bridgedSystems = new Set([...bridged].map(root));
    rings.forEach((r, i) => {
      if (bridgedSystems.has(root(i))) r.forEach((v) => bridgedAt.add(v));
    });
    // (and in such a system every ring as small as one of its smallest set,
    // where the room left for a bond out is read: which of quinuclidine's
    // three six-membered cycles the smallest set holds goes by the order its
    // atoms come in, and quinine's vinyl, read against the one ring through
    // its atom, counted 225 degrees off one way and 88 the other)
    if (bridgedSystems.size) {
      const known = alikeRings.get(edges);
      alike = known ?? [...bridgedSystems].flatMap((s) => ringsAlike(rings.filter((r, i) => root(i) === s && r.length < 9), neighbours));
      if (!known) alikeRings.set(edges, alike);
      for (const sys of bridgedSystems) {
        const own = rings.filter((r, i) => root(i) === sys && r.length < 9);
        const atoms = new Set(own.flat());
        const cycles = alike.filter((c) => atoms.has(c[0]));
        if (cycles.length > own.length && !cycles.some(inDepth)) tiedSets.push({ own, alike: cycles });
      }
    }
  }
  const outsideOf = ringNeighbours.map((inside, a) => neighbours[a].filter((b) => !inside.includes(b)));
  const ringsAt = Array.from({ length: n }, (_, a) => rings.filter((r) => r.includes(a)));
  const centresAt = Array.from({ length: n }, (_, a) => (bridgedAt.has(a) ? alike : rings).filter((r) => r.includes(a) && r.length < 9));
  // (a stereocentre at a fusion of rings, its H not drawn yet - while the
  // engine sets the parts - is measured by where placeStereo will put
  // that H: a frame that leaves it no room upright is the worse for it,
  // lovastatin's turned with its rings aslant. Only where rings of five
  // to eight are fused, as a steroid's are - not bridged, not on a
  // macrocycle, an epoxide or a beta-lactam - and not in a solid, whose
  // drawing shows its configuration without one)
  const hiddenAt = Array.from(
    { length: n },
    (_, a) =>
      outsideOf[a].length === 0 &&
      ringNeighbours[a].length >= 3 &&
      !persp?.[a] &&
      !!g.tetra?.[a]?.neighbours.includes(-1) &&
      !bridgedAt.has(a) &&
      ringsAt[a].every((r) => r.length >= 5 && r.length <= 8),
  );
  const complex = (g.elements ?? []).some((e) => isMetal(e));
  // (and a chelate's ring, closed at a metal, of any size drawn flat: a
  // ligand of its metal drawn inside it is hidden there - Krische's
  // catalyst's allyl inside its bisphosphine's seven)
  const chelate = (q: readonly number[]) => q.some((a) => isMetal(g.elements?.[a] ?? ""));
  const insideRings = complex ? small.filter((q) => q.length <= 6 || chelate(q)).map((ring) => ({ ring, system: systemOf.get(ring[0]) })) : [];
  const passedInside = Array.from({ length: n }, (_, p) => isH(p) || (!!persp && (!!persp[p] || neighbours[p].some((q) => persp[q]))));
  const main = live.length ? live.reduce((b, s) => (s.size > b.size ? s : b)) : null;
  const fusedMain = main
    ? rings.filter(
        (r) =>
          r.length <= 8 &&
          r.every((a) => main.has(a)) &&
          rings.every((q) => q === r || q.filter((a) => r.includes(a)).length <= 2),
      )
    : [];
  const ownOf = live.map((sys) => {
    const own = rings.filter((r) => r.length <= 8 && r.every((a) => sys.has(a)));
    return own.length < 2 || rings.some((r) => r.length > 8 && r.every((a) => sys.has(a))) ? null : own;
  });
  const open = openPartsOf(g, { rings, neighbours, inRing, orderOf, ringBonds, outsideOf, ringsAt });
  return {
    ...open,
    angleAt: keptWhere<number[]>(neighbours.map((nb, a) => [a, ...nb])),
    ringOff: keptWhere<number>(small),
    ringLost: keptWhere<boolean>(shapedRings),
    rings,
    measured,
    lengthsAt: keptAlong(measured.map(([a, b]) => [b, a] as const), (dx, dy, k) => ownMath.hypot(dx, dy) / measured[k][2]),
    latticeWays: keptAlong(latticeBonds.map(({ a, b }) => [a, b] as const), (dx, dy, k) => deg(ownMath.atan2(dy, dx)) - (latticeBonds[k].offset ?? 0)),
    inRing,
    systemOf,
    live,
    bonded,
    neighbours,
    orderOf,
    small,
    shapedRings,
    tiedSets,
    inSmall,
    macrocycles,
    ringBonds,
    latticeBonds,
    tips,
    frames,
    inFrame,
    ringNeighbours,
    outsideOf,
    ringsAt,
    centresAt,
    hiddenAt,
    insideRings,
    passedInside,
    fusedMain,
    ownOf,
    sorted: { atoms: null, bonds: null },
    named: !!g.elements?.some((e) => isName(e)),
    namesAlone: !g.elements?.some((e, a) => e !== "C" && !isName(e) && (g.hydrogens?.[a] ?? 0) > 0 && neighbours[a].length === 1),
    faults: new Set(),
  };
}

/** How many carbons a long chain has at least, for an acid on it to be drawn as an unbranched chain's, whatever hangs from it. */
const LONG_CHAIN = 8;

/** A structure's open parts and what its reading order is read from (`OpenParts`), by its bonds alone. */
function openPartsOf(g: Geometry, s: Pick<Structure, "rings" | "neighbours" | "inRing" | "orderOf" | "ringBonds" | "outsideOf" | "ringsAt">): OpenParts {
  const { rings, neighbours, inRing, orderOf, ringBonds } = s;
  const n = neighbours.length;
  const pair = (p: number, q: number) => (p < q ? p * n + q : q * n + p);
  const orderAt = (a: number, b: number) => orderOf.get(pair(a, b)) ?? 1;
  const at = <T,>(of: (a: number) => T): T[] => Array.from({ length: n }, (_, a) => of(a));

  // A phosphorus or sulfur with four bonds - a phosphate, a sulfonyl - is
  // drawn as a cross, square to the page, the chain straight through it
  // (not one that is a stereocentre: drawn as its configuration is best shown, below)
  const isCross = at((a) => (g.elements?.[a] === "P" || g.elements?.[a] === "S") && neighbours[a].length === 4 && !inRing.has(a) && !g.tetra?.[a]);

  // An atom of four single bonds that a long chain runs through with two ends on it (./mainChain `endsOnChain`)
  const chain = {
    neighbours,
    carbon: (b: number) => chainCarries((c) => g.elements?.[c], neighbours, b),
    inRing,
    heavy: (b: number) => g.elements?.[b] !== "H",
    straight: (b: number) => neighbours[b].some((c) => orderAt(b, c) === 3),
    onward: (b: number) => !!g.onward?.[b],
    said: (b: number) => g.longChain?.[b],
  };
  const onChain = at((a) => neighbours[a].every((b) => orderAt(a, b) === 1) && endsOnChain(chain, a) != null);

  // A trident's middle atom - a tert-butyl's, a trimethylsilyl's, a
  // trimethylammonium's, a CF3's or a CCl3's (assemble.ts `tridentEnds`):
  // three of its four bonds to like ends, drawn fanned 60° apart about the
  // line of the fourth - the bond into it 120° from the outer two
  const endKind = (b: number) => {
    const el = g.elements?.[b];
    return el != null && neighbours[b].length === 1 && !g.onward?.[b] && ["C", "F", "Cl", "Br", "I"].includes(el) ? el : null;
  };
  const tridentEnds = (a: number): number[] | null => {
    const el = g.elements?.[a];
    if ((el !== "C" && el !== "Si" && el !== "N") || neighbours[a].length !== 4 || inRing.has(a)) return null;
    for (const k of ["C", "F", "Cl", "Br", "I"]) {
      const ends = neighbours[a].filter((b) => endKind(b) === k);
      const on = neighbours[a].find((b) => !ends.includes(b))!;
      if (ends.length === 3) return neighbours[on].length > 1 || g.onward?.[on] ? ends : null;
    }
    return null;
  };

  // chains: runs of atoms in no ring, each with two bonds - and on through the branch points of a main chain (./mainChain)
  const mains = g.elements ? mainChains({ neighbours, carbon: (a) => chainCarries((b) => g.elements![b], neighbours, a), inRing, rings, ringsAt: (a) => s.ringsAt[a].length, double: (a, b) => orderAt(a, b) === 2 }) : [];
  // (a chain hung on a ring by its end lies as the ring sends it - a prostaglandin's two, beside each other)
  const free = mains.filter((chain) => ![chain[0], chain[chain.length - 1]].some((a) => neighbours[a].some((b) => inRing.has(b) && !chain.includes(b))));
  const passed = chainAtBranches(neighbours, free);
  const waysAt = (a: number) => passed.get(a) ?? (!inRing.has(a) && neighbours[a].length === 2 ? neighbours[a] : null);
  /** The atoms from `a` on, away from `from`, to the first the chain does not run on through, that one with them. */
  const walkedOn = (from: number, a: number): number[] => {
    const out = [a];
    let prev = from;
    for (;;) {
      const cur = out[out.length - 1];
      const ways = waysAt(cur);
      if (!ways?.includes(prev)) return out;
      out.push(ways[0] === prev ? ways[1] : ways[0]);
      prev = cur;
    }
  };
  const runs: number[][] = [];
  const done = new Set<number>();
  for (let a = 0; a < n; a++) {
    const ways = waysAt(a);
    if (!ways || done.has(a)) continue;
    const first = ways.find((b) => waysAt(b)?.includes(a)) ?? ways[0];
    const run = [...walkedOn(a, first).reverse(), a, ...walkedOn(a, ways[0] === first ? ways[1] : ways[0])];
    run.slice(1, -1).forEach((b) => done.add(b));
    if (run.length >= 5) runs.push(run);
  }

  // strands: the open parts of the structure, split where they branch and
  // where they meet a ring, and carried on at a free end into the atom that
  // continues them there - an OH rather than an =O, a carbon first
  const leaf = at((a) => !inRing.has(a) && neighbours[a].length === 1);
  const spineDegree = at((a) => neighbours[a].filter((b) => !leaf[b]).length);
  const through = at((a) => !inRing.has(a) && !leaf[a] && spineDegree[a] === 2);
  const carriedOn = (t: number): number[] => {
    if (inRing.has(t) || spineDegree[t] > 1) return [];
    const rank = (c: number) => (orderAt(t, c) === 1 ? 0 : 2) + (g.elements && g.elements[c] !== "C" ? 1 : 0);
    const free = neighbours[t].filter((b) => leaf[b]);
    const first = Math.min(...free.map(rank));
    return free.filter((c) => rank(c) === first);
  };
  const walked = new Set<number>();
  const paths: OpenParts["paths"] = [];
  for (let e = 0; e < n; e++) {
    if (leaf[e] || through[e]) continue;
    for (const first of neighbours[e]) {
      if (leaf[first]) continue;
      const key = pair(e, first);
      if (walked.has(key) || ringBonds.has(key)) continue;
      const path = [e, first];
      walked.add(key);
      while (through[path[path.length - 1]]) {
        const cur = path[path.length - 1];
        const next = neighbours[cur].find((b) => b !== path[path.length - 2] && !leaf[b]);
        if (next == null || path.includes(next)) break;
        walked.add(pair(cur, next));
        path.push(next);
      }
      paths.push({ bare: path, before: carriedOn(path[0]), after: carriedOn(path[path.length - 1]) });
    }
  }

  // the face (layoutMetrics): the stereocentres at a fusion of rings with one bond out of them, none on a macrocycle or in
  // perspective, nor with an H not drawn
  const inMacrocycle = new Set(rings.filter((r) => r.length > 8).flat());
  const faced: OpenParts["faced"] = [];
  for (let c = 0; c < n && g.tetra; c++) {
    const t = g.tetra[c];
    if (!t || g.perspective?.[c] || inMacrocycle.has(c) || neighbours[c].length !== 4) continue;
    const out = neighbours[c].filter((b) => !ringBonds.has(pair(c, b)));
    if (out.length !== 1 || g.elements?.[out[0]] === "H" || t.neighbours.includes(-1)) continue;
    faced.push({ c, out: out[0], t });
  }

  const reading: Reading = { headed: [], ways: [], lastCarbonyls: [], amines: [], acids: [], crossed: [], chainCarbonyls: [], tails: [] };
  const parts = { isCross, onChain, ends: at(tridentEnds), leaf, runs, passed, loneChain: loneChainOf(g, neighbours, mains, onChain), paths, reading, faced };
  const el = g.elements;
  if (!el) return parts;
  const oxosOn = at((a) => neighbours[a].filter((b) => el[b] === "O" && orderAt(a, b) === 2));
  const oxysOn = at((a) => neighbours[a].filter((b) => el[b] === "O" && orderAt(a, b) === 1));
  const hydroxy = (b: number) => (g.hydrogens?.[b] ?? 0) > 0 || neighbours[b].length === 1;
  for (let a = 0; a < n; a++) {
    if (el[a] !== "C" || inRing.has(a)) continue;
    const onto = neighbours[a].filter((b) => el[b] !== "O");
    if (oxosOn[a].length !== 1 || oxysOn[a].length !== 1 || onto.length !== 1) continue;
    if (leaf[onto[0]]) continue;
    if (inRing.has(onto[0])) {
      reading.headed.push({ a, end: -1, acid: oxysOn[a].some(hydroxy) });
      continue;
    }
    let prev = a;
    let cur = onto[0];
    for (let i = 0; i < n && through[cur]; i++) {
      const next = neighbours[cur].find((v) => v !== prev && !leaf[v]);
      if (next == null || inRing.has(next)) break;
      prev = cur;
      cur = next;
    }
    reading.headed.push({ a, end: cur, acid: false });
  }
  const residues = residuesOfGeometry(g);
  for (const r of residues.values()) reading.ways.push([r.n, r.carbonyl]);
  const alongChain = alongChainAtoms(g, residues, s);
  for (const run of residueRuns(residues)) {
    const [first, last] = [residues.get(run[0])!, residues.get(run[run.length - 1])!];
    if (run.length < 2 || last.next === first.alpha || run.some((alpha) => inMacrocycle.has(alpha))) continue;
    reading.ways.push([first.n, last.carbonyl]);
    const [c, alpha] = [last.carbonyl, last.alpha];
    if (inRing.has(c) || (inRing.has(alpha) && !alongChain.has(alpha)) || neighbours[c].length !== 3) continue;
    reading.lastCarbonyls.push({ c, alpha, oxo: oxosOn[c].length === 1 ? oxosOn[c][0] : -1 });
  }
  // (an amino acid's NH2 - but not a peptide's N end's, where its main chain is laid level (assemble `levelStretchOf`, on no
  // macrocycle): its NH2 is the chain's left end, its side chain hanging)
  const chainEnds = residues.size ? levelChainEnds(g, residues, rings) : new Set<number>();
  for (const r of residues.values()) {
    if (inRing.has(r.n) || inRing.has(r.alpha) || neighbours[r.n].length !== 1 || chainEnds.has(r.n)) continue;
    if ((g.hydrogens?.[r.n] ?? 0) === 0) continue;
    reading.amines.push([r.n, r.alpha]);
  }
  // (a chain's own C=O - a ketone's, an ester's, an amide's, the chain running on through its carbon either side)
  const chainCarbonyl = (a: number): number | null => {
    if (el[a] !== "C" || inRing.has(a) || neighbours[a].length !== 3) return null;
    if (oxosOn[a].length !== 1) return null;
    const on = neighbours[a].filter((b) => b !== oxosOn[a][0]);
    if (on.some((b) => inRing.has(b) || (el[b] === "O" && hydroxy(b)))) return null;
    return oxosOn[a][0];
  };
  for (let a = 0; a < n; a++) {
    const oxo = chainCarbonyl(a);
    if (oxo != null) reading.chainCarbonyls.push([a, oxo]);
  }
  const saturated = (b: number) => inRing.has(b) && neighbours[b].every((c) => orderAt(b, c) === 1);
  // (the long chains with something on them and no ring beside them: an acid's C=O stands straight up on one as on the same chain without)
  const beside = (chain: readonly number[], b: number) => !inRing.has(b) && neighbours[b].some((c) => inRing.has(c) && !chain.includes(c));
  const branchedLong = free.filter(
    (chain) => chain.length >= LONG_CHAIN && !chain.some((b) => beside(chain, b)) && chain.some((b) => neighbours[b].length > 2 && !oxosOn[b].length),
  );
  for (let a = 0; a < n; a++) {
    if (isCross[a] && oxosOn[a].length === 1) reading.crossed.push([a, oxosOn[a][0]]);
    if (el[a] !== "C") continue;
    if (neighbours[a].some((b) => el[b] !== "O" && saturated(b))) continue;
    if (oxosOn[a].length !== 1 || oxysOn[a].filter(hydroxy).length !== 1) continue;
    const branched = branchedLong.some((chain) => chain.includes(a) || neighbours[a].some((b) => chain.includes(b)));
    reading.acids.push({ a, oxo: oxosOn[a][0], strict: branched || (reading.chainCarbonyls.length > 0 && !neighbours[a].some((b) => inRing.has(b))) });
  }
  for (let a = 0; a < n; a++) {
    if (el[a] !== "C" || inRing.has(a)) continue;
    const on = neighbours[a].filter((b) => el[b] === "C");
    if (oxosOn[a].length !== 1 || oxysOn[a].length !== 1 || on.length !== 1) continue;
    // its tail: the methyl farthest from it along the bonds
    const far = new Array<number>(n).fill(-1);
    far[a] = 0;
    const todo = [a];
    let tail = -1;
    for (let h = 0; h < todo.length; h++) {
      const u = todo[h];
      for (const v of neighbours[u]) {
        if (far[v] >= 0) continue;
        far[v] = far[u] + 1;
        todo.push(v);
        if (el[v] === "C" && neighbours[v].length === 1 && (tail < 0 || far[v] > far[tail])) tail = v;
      }
    }
    if (tail < 0 || far[tail] < 8) continue;
    // (the end of a chain of four or more, not a methyl on a ring)
    let run = 0;
    for (let u = tail, prev = -1; !inRing.has(u) && neighbours[u].length <= 2 && run < 4; run++) {
      const next = neighbours[u].find((v) => v !== prev);
      if (next == null) break;
      prev = u;
      u = next;
    }
    if (run < 4) continue;
    reading.tails.push([a, tail]);
  }
  return parts;
}

/** The N ends of a geometry's peptide main chains laid level, kept with its bonds, as its residues are (`levelChainEnds`). */
const levelChainEndsAsked = new WeakMap<readonly Edge[], ReadonlySet<number>>();

/**
 * The atoms that begin a peptide's main chain laid level (assemble `levelStretchOf`), of each run of residues on no macrocycle: the N
 * end's N where the chain runs from it.
 */
function levelChainEnds(g: Geometry, residues: Residues, rings: readonly (readonly number[])[]): ReadonlySet<number> {
  const had = levelChainEndsAsked.get(g.edges);
  if (had) return had;
  const ringsOfAtom = new Map<number, (readonly number[])[]>();
  for (const ring of rings) for (const a of ring) ringsOfAtom.set(a, [...(ringsOfAtom.get(a) ?? []), ring]);
  const macrocycled = new Set(rings.filter((r) => r.length > 8).flat());
  const ends = new Set<number>();
  for (const run of residueRuns(residues)) {
    if (run.some((alpha) => macrocycled.has(alpha))) continue;
    const stretch = levelStretchOf(residues, run, (v) => ringsOfAtom.get(v) ?? []);
    if (stretch) ends.add(stretch[0]);
  }
  levelChainEndsAsked.set(g.edges, ends);
  return ends;
}

/**
 * The indices 0 to count - 1 by `key`, least first: sorted again from
 * `from`, the order the last measure left them in - a drawing placed a
 * little otherwise is nearly in order already - or, where that is far from
 * the order now, afresh. (Between keys alike the order may differ from a
 * sort afresh: the sweeps that use it take every pair within reach either
 * way.)
 */
function sortedBy(from: Int32Array | null, count: number, key: ArrayLike<number>): Int32Array {
  const out = from && from.length === count ? from : Int32Array.from({ length: count }, (_, i) => i);
  let shifts = 0;
  for (let i = 1; i < count; i++) {
    const v = out[i];
    const kv = key[v];
    let j = i - 1;
    while (j >= 0 && key[out[j]] > kv) {
      out[j + 1] = out[j];
      j--;
      shifts++;
    }
    out[j + 1] = v;
    if (shifts > 8 * count) return out.sort((p, q) => key[p] - key[q]);
  }
  return out;
}

export function layoutMetrics(g: Geometry): LayoutMetrics {
  return measured(g, Infinity, () => g.reads);
}

/**
 * A drawing's score (`layoutMetrics`), or, where it is `under` or more, a number that is too: what is quick to measure is measured
 * first, and the rest only where the score may still come out under - each measure adds to the score, none takes from it. Most of the
 * moves a layout tries better nothing, and are passed over so. Which way its labels read (`Geometry.reads`) is asked for last.
 */
export function scoreUnder(g: Omit<Geometry, "reads">, under: number, reads: (cells: Cells) => Geometry["reads"]): number {
  return measured(g, under, reads).score;
}

/**
 * What a drawing's score is no less than, read only of the places its structure's drawings measured so far were at fault at
 * (`Structure.faults`), its bonds' and rings' shape and its names' letters: a small part of the work of measuring it.
 */
export function scoreAtLeast(g: Omit<Geometry, "reads">): number {
  const s = structureOf(g);
  const lengths = s.lengthsAt(g.x, g.y);
  const at = { g, s, L: median(lengths) };
  const { bondSpread, ringError } = evenlyDrawn(at, lengths);
  return SCORE_WEIGHTS.bondSpread * bondSpread + SCORE_WEIGHTS.ringError * ringError + namesAtLeast(at) + faultsStillThere(at, Infinity);
}

/** How far past `under` the measures so far must come before the rest is left (`scoreUnder`): above what the order of a sum can make. */
const SURELY = 1e-9;

/** What `layoutMetrics` reads, or as much of it as shows the score to be `under` or more: the rest left at nothing. */
function measured(g: Geometry, under: number, reads: (cells: Cells) => Geometry["reads"]): LayoutMetrics {
  const { x, y, edges } = g;
  const n = x.length;
  // (a bond, or any pair of atoms, by a number: a string would be built
  // for every pair every time the drawing is measured)
  const pair = (p: number, q: number) => (p < q ? p * n + q : q * n + p);
  // (a bond to a drawn H is drawn short, by choice: it is left out; a
  // metal's to a ligand is drawn long, and measured against that - but in a
  // chelate's ring, which is drawn regular; not in a ring through two
  // metals, their bridges', drawn with a metal's bonds - section 7)
  const s = structureOf(g);
  const { inRing, neighbours, orderOf, shapedRings, inSmall, macrocycles, ringBonds, isCross, onChain, ends, angleAt, ringLost } = s;
  const lengths = s.lengthsAt(x, y);
  const L = median(lengths);
  const at: Placed = {
    g,
    s,
    L,
    cx: x.reduce((sum, v) => sum + v, 0) / Math.max(n, 1),
    cy: y.reduce((sum, v) => sum + v, 0) / Math.max(n, 1),
  };
  const { bondSpread, ringError } = evenlyDrawn(at, lengths);
  // (a drawing of which only one under `under` is of use left as soon as what is read shows it to be none, the parts that show it
  // soonest first: the places its structure's drawings measured before were at fault at - most moves tried leave most of those as
  // they are - with its bonds' and its rings' shape; then, where any was at fault, all it draws over something else; then the rest)
  const shape = SCORE_WEIGHTS.bondSpread * bondSpread + SCORE_WEIGHTS.ringError * ringError;
  let over: ReturnType<typeof drawnOver> | null = null;
  if (under < Infinity) {
    const least = shape + faultsStillThere(at, under + SURELY - shape);
    if (least >= under + SURELY) return { ...UNMEASURED, score: least };
    if (s.faults.size) {
      over = drawnOver(at, under + 2 * SURELY - shape);
      const faults = shape + faultsCost(over);
      if (faults >= under + SURELY) return { ...UNMEASURED, score: faults };
    }
  }

  // angles: at an atom in no ring, its bonds evenly spread (a pair at 120°,
  // or 180° across a triple bond or at an atom two double bonds leave with
  // no lone pair - the core's `linearMiddle`; SO2's S at 120° - or between two
  // crosses - the O of a P-O-P - so that a run of them is one line; the
  // bond joining a cross to a zigzag gives way, to 150°); a trident's fanned
  let angleSum = 0;
  let angleCount = 0;
  // (what an atom adds, a gap at a time: worked out again only where one of its bonds has moved)
  const angleTerms = (a: number, straight: boolean): number[] => {
    const nb = neighbours[a];
    const terms: number[] = [];
    const dirs = nb
      .map((b) => ownMath.atan2(y[b] - y[a], x[b] - x[a]))
      .sort((p, q) => p - q);
    const gaps = dirs.map((d, i) =>
      i + 1 < dirs.length ? dirs[i + 1] - d : dirs[0] + TAU - d,
    );
    let ideal = TAU / nb.length;
    if (nb.length === 2) {
      const o = nb.map((b) => orderOf.get(pair(a, b)) ?? 1);
      const linear = o.includes(3) || linearMiddle({ el: g.elements?.[a], charge: g.charges?.[a] }, o) || nb.every((b) => isCross[b]) || straight;
      ideal = linear ? Math.PI : (2 * Math.PI) / 3;
      // either way round: the smaller gap against the ideal
      const off = Math.abs(deg(Math.min(...gaps) - (linear ? Math.PI : ideal)));
      terms.push(nb.some((b) => isCross[b]) && !linear ? Math.min(off, Math.abs(deg(Math.min(...gaps)) - 150)) : off);
    } else if (ends[a]) {
      const end = nb.find((b) => !ends[a]!.includes(b))!;
      const e = dirs.indexOf(ownMath.atan2(y[end] - y[a], x[end] - x[a]));
      gaps.forEach((gap, i) => {
        const beside = i === e || (i + 1) % gaps.length === e;
        terms.push(Math.abs(deg(gap - (beside ? (2 * Math.PI) / 3 : Math.PI / 3))) / gaps.length);
      });
    } else if (nb.length === 4 && (g.tetra?.[a] || onChain[a]) && !isCross[a]) {
      // a stereocentre's four bonds as its configuration is best shown, and those of an atom a long chain runs through
      // (Brecher 2006, ST-1.1.1; assemble.ts `isFourCentre`): two in the
      // page a third of a turn apart, the two wedged a sixth apart opposite
      // them, a quarter between - read round from whichever gap fits best;
      // and none on the page's axes, where it reads as a Fischer projection
      // (a branch turned over on its bond, the same gaps mirrored, may put
      // them there)
      const want = [120, 90, 60, 90].map((d) => (d * Math.PI) / 180);
      const onAxis = dirs.filter((t) => {
        const r = Math.abs(t / (Math.PI / 2) - Math.round(t / (Math.PI / 2))) * 90;
        return r < FOUR_CENTRE_AXIS_DEG;
      }).length;
      terms.push(
        Math.min(...[0, 1, 2, 3].map((k) => gaps.reduce((sum, gap, i) => sum + Math.abs(deg(gap - want[(i + k) % 4])), 0) / 4)) +
          (onAxis * FOUR_CENTRE_AXIS_COST) / 4,
      );
    } else {
      for (const gap of gaps) terms.push(Math.abs(deg(gap - ideal)) / gaps.length);
    }
    return terms;
  };
  for (let a = 0; a < n; a++) {
    if (neighbours[a].length < 2 || inRing.has(a)) continue;
    const straight = !!g.straight?.[a];
    for (const t of angleAt(a, x, y, straight, () => angleTerms(a, straight))) angleSum += t;
    angleCount++;
  }
  const angleError = angleCount ? angleSum / angleCount : 0;

  const misshapenRings = shapedRings.filter((r, i) => ringLost(i, x, y, L, () => ringMisshapen(x, y, r, L))).length;

  // round a macrocycle: each atom that is in no smaller ring, its angle
  // inside the ring against 120° or 240°, whichever is nearer
  let macroSum = 0;
  let macroCount = 0;
  for (const r of macrocycles) {
    r.forEach((a, i) => {
      if (inSmall.has(a)) return;
      const p = r[(i + r.length - 1) % r.length];
      const q = r[(i + 1) % r.length];
      const t =
        ownMath.atan2(y[p] - y[a], x[p] - x[a]) - ownMath.atan2(y[q] - y[a], x[q] - x[a]);
      const inner = deg(Math.abs(ownMath.atan2(ownMath.sin(t), ownMath.cos(t)))); // 0..180
      macroSum += Math.abs(inner - 120);
      macroCount++;
    });
  }
  const macroAngleError = macroCount ? macroSum / macroCount : 0;

  // (a centre's wedge: an axis of chirality's - BINAP's, on a ring bond as
  // it must be, neither end with four groups - is not counted)
  const groupsAt = (a: number) => neighbours[a].length + (g.hydrogens?.[a] ?? 0);
  const ringWedges = (g.wedged ?? []).filter((e) => {
    const [a, b] = edges[e] ?? [];
    return a != null && ringBonds.has(pair(a, b)) && (groupsAt(a) >= 4 || groupsAt(b) >= 4);
  }).length;

  const { tilt, gridError } = latticeMissed(at);
  const substituentError = substituentsOff(at);
  const { chainFold, chainSplay, chainTilt, strands } = chainsLaid(at);
  const { axisTilt, aspect, macroAspect } = spreadOver(at);
  const readingOrder = readAgainst(at, strands);
  const ringOrder = ringsOutOfOrder(at);
  const { face, wrongDoubles } = facesMissed(at);

  const measures = {
    bondSpread,
    angleError,
    ringError,
    overlaps: over?.overlaps ?? 0,
    crossings: over?.crossings ?? 0,
    wrongDoubles,
    clashes: over?.clashes ?? 0,
    misshapenRings,
    macroAngleError,
    ringWedges,
    crowdedLabels: 0,
    tilt,
    gridError,
    substituentError,
    chainFold,
    chainSplay,
    chainTilt,
    axisTilt,
    aspect,
    macroAspect,
    readingOrder,
    ringOrder,
    face,
    // (read once of a whole drawing, not among a search's candidates: they weigh nothing)
    trigonalBend: g.bends === false ? 0 : trigonalBends(g).largest,
    bisectorMiss: g.bends === false ? 0 : bisectorMisses(g).largest,
    hydrogensInTheWay: 0,
    rowRise: g.bends === false ? 0 : rowsFalling(ringRowsOfGeometry(g).rows, (a) => ({ x: x[a], y: y[a] })),
    systemsOrder: g.bends === false ? 0 : pairsOutOfOrder(ringRowsOfGeometry(g).pairs, (a) => ({ x: x[a], y: y[a] }), L),
  };
  const score = () => scoreOf(measures);
  const scored = () => ({ ...measures, score: score() });
  const enough = () => under < Infinity && score() >= under + SURELY;
  if (enough()) return scored();
  if (!over) {
    Object.assign(measures, drawnOver(at, under + 2 * SURELY - score()));
    if (enough()) return scored();
  }
  if (under < Infinity && s.named) {
    const names = score() + namesAtLeast(at);
    if (names >= under + SURELY) return { ...measures, score: names };
  }
  // (a label put to read one way on its upright bond is measured as the page draws it: as if its side were set so)
  const cells = cellsOf(x, y, edges, L);
  const read = reads(cells);
  const { crowdedLabels, hydrogensInTheWay } = labelsInTheWay(read ? { ...at, g: { ...g, sides: sidesRead({ ...g, reads: read }) } } : at, cells);
  Object.assign(measures, { crowdedLabels, hydrogensInTheWay: g.bends === false ? 0 : hydrogensInTheWay });
  return scored();
}

/** How alike a drawing's bonds are in length, and how regular its rings are (`bondSpread`, `ringError`). */
function evenlyDrawn({ g, s, L }: Pick<Placed, "g" | "s" | "L">, lengths: readonly number[]): { bondSpread: number; ringError: number } {
  const { x, y } = g;
  const { small, tiedSets, ringOff } = s;
  const mean = lengths.reduce((s, v) => s + v, 0) / Math.max(lengths.length, 1);
  const bondSpread = lengths.length
    ? Math.sqrt(lengths.reduce((s, v) => s + ownMath.sq(v - mean), 0) / lengths.length) / mean
    : 0;
  // (a bridged system's rings as the smallest set that fits the drawing
  // best, where it has more than one - which of them the rings were
  // found as goes by the order of the atoms, and the same drawing reads
  // the same either way: shortest first, then the most regular, each kept
  // where it is no sum of those kept - quinuclidine drawn flat, its two
  // regular hexagons, not the arc round its bridge)
  const shaped = tiedSets.length ? [...small.filter((r) => !tiedSets.some((t) => t.own.includes(r))), ...tiedSets.flatMap((t) => bestFitting(t, x, y, L))] : small;
  const ringError = shaped.length
    ? shaped.reduce((s, r, i) => s + (shaped === small ? ringOff(i, x, y, L, () => ringIrregularity(x, y, r, L)) : ringIrregularity(x, y, r, L)), 0) / shaped.length
    : 0;
  return { bondSpread, ringError };
}

/** What nothing of a drawing measured yet comes to (`measured`). */
const UNMEASURED: Omit<LayoutMetrics, "score"> = {
  bondSpread: 0,
  angleError: 0,
  ringError: 0,
  overlaps: 0,
  crossings: 0,
  wrongDoubles: 0,
  clashes: 0,
  misshapenRings: 0,
  macroAngleError: 0,
  ringWedges: 0,
  crowdedLabels: 0,
  tilt: 0,
  gridError: 0,
  substituentError: 0,
  chainFold: 0,
  chainSplay: 0,
  chainTilt: 0,
  axisTilt: 0,
  aspect: 0,
  macroAspect: 0,
  readingOrder: 0,
  ringOrder: 0,
  face: 0,
  trigonalBend: 0,
  bisectorMiss: 0,
  hydrogensInTheWay: 0,
  rowRise: 0,
  systemsOrder: 0,
};

/**
 * A drawing as its parts are measured (`layoutMetrics`, each part of it a function below): its atoms' places and what they are, what
 * is read of its bonds once (`Structure`), its bond length, and the middle of its atoms.
 */
type Placed = { g: Geometry; s: Structure; L: number; cx: number; cy: number };

/** Whether atoms all lie in a part drawn in perspective. */
const inPerspective = (g: Geometry, ...atoms: number[]) => !!g.perspective && atoms.every((a) => g.perspective![a]);

/** A drawing's labels too near each other, a vertex, a bond or a name (`crowdedLabels`), and how many H's of theirs are in the way. */
function labelsInTheWay({ g, s, L }: Placed, cells: Cells): { crowdedLabels: number; hydrogensInTheWay: number } {
  const { x, y, edges } = g;
  const n = x.length;
  const pair = (p: number, q: number) => (p < q ? p * n + q : q * n + p);
  const { bonded, neighbours } = s;
  const solid = (a: number, b: number) => inPerspective(g, a, b);
  const z = g.depth;
  // (what is near a place, found by the cells of the page it lies in: `cellsOf`)
  const { found } = cells;
  // (where each label's H goes, worked out again only where one of its atom's bonds has moved)
  const { spotAt } = atBondsOf(edges, n);
  let crowdedLabels = 0;
  if (g.labelled) {
    for (let a = 0; a < n; a++) {
      if (!g.labelled[a]) continue;
      for (let k = 0, near = cells.atomsNear(x[a], y[a], 0.8 * L, 0.8 * L); k < near; k++) {
        const b = found[k];
        if (b <= a || !g.labelled[b] || bonded.has(pair(a, b))) continue;
        if (ownMath.hypot(x[a] - x[b], y[a] - y[b]) < 0.8 * L) crowdedLabels++;
      }
    }
  }
  // and a label on a bare vertex (`labelsOnVertices`), not on one of its
  // bonds already - a clash, below
  const labelRoom = g.labelRoom ?? LABEL_ROOM;
  if (labelRoom > 0 && g.labelled) {
    const near = labelsOnVertices(x, y, L, g.labelled, (a, b) => bonded.has(pair(a, b)) || solid(a, b) || (z?.[a] != null && z?.[b] != null), neighbours, cells);
    for (const { by } of near.values()) crowdedLabels += labelRoom * by;
  }
  // and two labels whose ink, H's and all, comes near (`labelsCrowding`),
  // not already a crowding by their atoms
  const inkRoom = g.inkRoom ?? LABEL_ROOM;
  if (inkRoom > 0 && g.labelled && g.elements) {
    const near = labelsCrowding(x, y, L, g.elements, g.hydrogens ?? [], g.labelled, neighbours, (a, b) =>
      bonded.has(pair(a, b)) || solid(a, b) || ownMath.hypot(x[a] - x[b], y[a] - y[b]) < 0.8 * L,
      g.sides,
      cells,
      (a, side) => spotAt(x, y, a, side),
    );
    for (const { by } of near) crowdedLabels += inkRoom * by;
  }
  // and a label's H, where the drawing sets it, clear of every other
  // label, atom and bond: an OH's H is ink as much as its O. A quarter of
  // a crowding each - the layout moves a bond to clear it where it can
  // (untangle), but never buys that with a bond crossing another.
  const hydrogenRoom = g.hydrogenRoom ?? 0.25;
  // (and each such H counted, where the drawing is read: `hydrogensInTheWay`)
  let hydrogensInTheWay = 0;
  if (g.labelled && g.hydrogens && (hydrogenRoom > 0 || g.bends !== false)) {
    // (its count after it where it follows its symbol, or is under or over it)
    const spots: { a: number; x: number; y: number; count: boolean }[] = [];
    for (let a = 0; a < n; a++) {
      if (!g.labelled[a] || !(g.hydrogens[a] > 0) || g.elements?.[a] === "C" || !neighbours[a].length) continue;
      const h = spotAt(x, y, a, g.sides?.[a]);
      const w = hydrogenWritten(h, g.hydrogens[a]);
      spots.push({ a, x: x[a] + w.x * L, y: y[a] + w.y * L, count: w.count });
    }
    for (const [i, h] of spots.entries()) {
      let crowded = false;
      for (let k = 0, near = cells.atomsNear(h.x, h.y, INTO_ACROSS * L, INTO_UP * L); k < near && !crowded; k++) {
        const b = found[k];
        if (b === h.a) continue;
        if (hydrogenRunsInto({ x: (x[b] - h.x) / L, y: (y[b] - h.y) / L }, g.labelled[b], h.count)) crowded = true;
      }
      for (let j = i + 1; j < spots.length && !crowded; j++) {
        const o = spots[j];
        // (far apart: most are)
        if (Math.abs(o.x - h.x) > 2 * INTO_ACROSS * L || Math.abs(o.y - h.y) > 2 * INTO_UP * L) continue;
        if (hydrogensMeet({ x: h.x / L, y: h.y / L, count: h.count }, { x: o.x / L, y: o.y / L, count: o.count })) crowded = true;
      }
      for (let k = 0, near = crowded ? 0 : cells.bondsNear(h.x, h.y, 0.35 * L); k < near && !crowded; k++) {
        const [p, q] = edges[found[k]];
        if (p === h.a || q === h.a) continue;
        const meets = g.hydrogenInk
          ? segmentMeetsBox({ x: x[p], y: y[p] }, { x: x[q], y: y[q] }, { x0: h.x - 0.35 * L, x1: h.x + 0.35 * L, y0: h.y - 0.35 * L, y1: h.y + 0.35 * L })
          : pointToSegment(h.x, h.y, x[p], y[p], x[q], y[q]) < 0.3 * L;
        if (meets) crowded = true;
      }
      if (crowded) {
        crowdedLabels += hydrogenRoom;
        hydrogensInTheWay++;
      }
    }
  }
  // and a bond between two labels that their letters all but cover - Pd and
  // NH2 a bond apart at a slant, the d reaching along it to the N: each
  // label's ink as the engine reckons it (inkReach), what of it lies in the
  // bond's path; one crowding where under a twentieth of the bond shows
  if (g.labelled && g.elements) {
    const ways = (a: number) =>
      neighbours[a].map((b) => {
        const d = ownMath.hypot(x[b] - x[a], y[b] - y[a]) || 1;
        return { x: (x[b] - x[a]) / d, y: (y[b] - y[a]) / d };
      });
    for (const [p, q] of edges) {
      if (!g.labelled[p] || !g.labelled[q]) continue;
      const len = ownMath.hypot(x[q] - x[p], y[q] - y[p]);
      if (len < 1e-9) continue;
      const d = { x: (x[q] - x[p]) / len, y: (y[q] - y[p]) / len };
      const covered =
        labelInk(g.elements[p], g.hydrogens?.[p] ?? 0, ways(p), d, g.sides?.[p]) +
        labelInk(g.elements[q], g.hydrogens?.[q] ?? 0, ways(q), { x: -d.x, y: -d.y }, g.sides?.[q]);
      if (len - covered * L < 0.05 * L) crowdedLabels++;
    }
  }
  // and a label that is a name (OTBS, NHBz, PPh3), its letters clear of every other atom, bond and name (`namesCrowded`)
  // (and a label's H, where the drawing sets it: OH's H in BzO's way as much as its O)
  const spots: { a: number; x: number; y: number }[] = [];
  for (let a = 0; a < n && s.named; a++) {
    if (!g.labelled?.[a] || g.elements![a] === "C" || isName(g.elements![a]) || !((g.hydrogens?.[a] ?? 0) > 0) || !neighbours[a].length) continue;
    const h = spotAt(x, y, a, g.sides?.[a]);
    spots.push({ a, x: x[a] + h.x * L, y: y[a] + h.y * L });
  }
  for (const by of namesCrowded({ g, s, L }, spots)) crowdedLabels += by;

  return { crowdedLabels, hydrogensInTheWay };
}

/**
 * What each name's letters (OTBS, NHBz, PPh3) run into weighs, one after another: they are to lie clear of every other atom, bond and name,
 * with a space's paper beside another label (NHBz O reads as one word), and of the H's of the labels at `spots`. For each it runs into,
 * one crowding - for an atom or a name, as much of one as it is in, up to a third of a bond deep, so that a little clear of it is a little
 * better.
 */
function namesCrowded({ g, s, L }: Pick<Placed, "g" | "s" | "L">, spots: readonly { a: number; x: number; y: number }[]): number[] {
  const nameRoom = g.nameRoom ?? 1;
  if (!s.named || !g.labelled || !g.elements || !(nameRoom > 0)) return [];
  const { x, y, edges } = g;
  const n = x.length;
  const pair = (p: number, q: number) => (p < q ? p * n + q : q * n + p);
  const { bonded } = s;
  const out: number[] = [];
  const depth = (deep: number) => deep > 0 && out.push(nameRoom * Math.min(1, deep / (0.3 * L)));
  const named = [...namesLaid({ x, y, edges, elements: g.elements, hydrogens: g.hydrogens, ...(g.sides ? { sides: g.sides } : {}) }, L)];
  const written = new Set(named.map(([a]) => a));
  for (const [i, [a, { box }]] of named.entries()) {
    for (let b = 0; b < n; b++) {
      if (b === a || written.has(b) || bonded.has(pair(a, b))) continue;
      depth(atomDepth(box, { x: x[b], y: y[b] }, g.labelled[b] && g.elements[b] !== "*", L));
    }
    for (const h of spots) if (!bonded.has(pair(a, h.a))) depth(atomDepth(box, h, true, L));
    for (const [p, q] of edges) {
      if (p === a || q === a) continue;
      if (segmentMeetsBox({ x: x[p], y: y[p] }, { x: x[q], y: y[q] }, box)) out.push(nameRoom);
    }
    for (const [, o] of named.slice(i + 1)) depth(boxesDepth(box, o.box, L));
  }
  return out;
}

/** What the names' letters cost at least, with no label's H read: nothing where one may turn which way a name reads. */
const namesAtLeast = (at: Pick<Placed, "g" | "s" | "L">): number =>
  at.s.namesAlone ? SCORE_WEIGHTS.crowdedLabels * namesCrowded(at, []).reduce((sum, v) => sum + v, 0) : 0;

/** How far a drawing is tilted off the 30 degree lattice, and how far its bonds lie off it after that turn (`tilt`, `gridError`). */
function latticeMissed({ g, s }: Placed): { tilt: number; gridError: number } {
  const { x, y } = g;
  const { latticeBonds, frames, inFrame } = s;
  // the 30° lattice: the bonds of four- and six-membered rings and those in
  // no ring can all lie on it; five-membered rings and macrocycles cannot,
  // nor a ring bridged across another (sharing three atoms or more with
  // it), which is drawn in perspective. The turn that brings those bonds
  // nearest to it is how far the drawing is tilted, and what is left after
  // that turn how far its parts are askew.
  const ways = s.latticeWays(x, y);
  const latticeDirs = latticeBonds.map(({ frame, step }, k) => ({ t: ways[k], frame, step }));
  // (the frame's own bonds picked out once: the tilt is sought among 300 turns)
  const frameDirs = latticeDirs.filter((d) => d.frame);
  const offBy = (turn: number, frameOnly: boolean) => {
    const dirs = frameOnly ? frameDirs : latticeDirs;
    let sum = 0;
    for (const { t, step } of dirs) {
      const u = t - turn;
      sum += Math.abs(u - step * Math.round(u / step));
    }
    return dirs.length ? sum / dirs.length : 0;
  };
  let turn = 0;
  let best = offBy(0, true);
  // (a bond is off the lattice by at most a degree more for a degree's
  // turn, and so is the mean: the turns within what one is off by of the
  // best so far, past it, are no better, and are passed over)
  for (let i = -150, next = -150; i < 150; i++) {
    if (i < next) continue;
    const e = offBy(i / 10, true);
    if (e < best - 1e-9) {
      best = e;
      turn = i / 10;
    }
    next = i + 1 + Math.max(0, Math.floor((e - best) * 10 - 1e-6));
  }
  let tilt = Math.abs(turn);
  // A frame whose rings cannot all lie on the lattice together - two
  // benzene rings either side of a five-membered one, as in fluorene - is
  // square when it is set straight by its own shape: its long axis level
  // or upright.
  if (frames.length && best > 2) {
    const fx = inFrame.reduce((sum, a) => sum + x[a], 0) / inFrame.length;
    const fy = inFrame.reduce((sum, a) => sum + y[a], 0) / inFrame.length;
    let fxx = 0;
    let fyy = 0;
    let fxy = 0;
    for (const a of inFrame) {
      fxx += ownMath.sq(x[a] - fx);
      fyy += ownMath.sq(y[a] - fy);
      fxy += (x[a] - fx) * (y[a] - fy);
    }
    const along = Math.abs(deg(0.5 * ownMath.atan2(2 * fxy, fxx - fyy))); // 0..90
    tilt = Math.min(tilt, along, 90 - along);
  }
  return { tilt, gridError: offBy(turn, false) };
}

/** How far the bonds out of a drawing's rings lie off their places (`substituentError`). */
function substituentsOff({ g, s, L }: Placed): number {
  const { x, y, edges } = g;
  const n = x.length;
  const pair = (p: number, q: number) => (p < q ? p * n + q : q * n + p);
  const { rings, neighbours, orderOf, tips, ringNeighbours, outsideOf, ringsAt, centresAt, hiddenAt } = s;
  const isH = (a: number) => g.elements?.[a] === "H";
  let subSum = 0;
  let subCount = 0;
  for (let a = 0; a < n; a++) {
    const inside = ringNeighbours[a];
    const outside = outsideOf[a];
    const atRings = ringsAt[a];
    const hidden = hiddenAt[a];
    if (inside.length < 2 || (outside.length === 0 && !hidden)) continue;
    const dir = (b: number) => ownMath.atan2(y[b] - y[a], x[b] - x[a]);
    const ringDirs = inside.map(dir).sort((p, q) => p - q);
    // the widest gap no ring lies in: at a fusion of three rings every gap
    // is 120 degrees, and only one is outside
    const centres = centresAt[a].map((r) => {
      const rx = r.reduce((sum, v) => sum + x[v], 0) / r.length;
      const ry = r.reduce((sum, v) => sum + y[v], 0) / r.length;
      return ownMath.atan2(ry - y[a], rx - x[a]);
    });
    let start = 0;
    let gap = -1;
    ringDirs.forEach((d, i) => {
      const next = i + 1 < ringDirs.length ? ringDirs[i + 1] : ringDirs[0] + TAU;
      const holdsRing = centres.some((c) => {
        const u = (((c - d) % TAU) + TAU) % TAU;
        return u > 1e-6 && u < next - d - 1e-6;
      });
      if (!holdsRing && next - d > gap) {
        gap = next - d;
        start = d;
      }
    });
    if (gap < 0) continue;
    // an H drawn at a fusion of rings stands straight up or down, as a
    // steroid's do: measured against upright
    if (hidden || (inside.length >= 3 && outside.length === 1 && isH(outside[0]))) {
      let along = hidden ? start + gap / 2 : dir(outside[0]);
      if (hidden) {
        // (where placeStereo will put it, by its measure of room: clear of
        // atoms and bonds, 35 degrees from its own, into one of its rings
        // only as a steroid's goes, upright first among equals)
        const own = atRings.map((r) => ({
          polygon: r.map((v) => ({ x: x[v], y: y[v] })),
          unsaturated: r.some((v, k) => {
            const w = r[(k + 1) % r.length];
            return (orderOf.get(pair(v, w)) ?? 1) >= 2 && !rings.some((q) => q !== r && q.includes(v) && q.includes(w));
          }),
        }));
        // (what is near enough to matter: room is counted only up to 0.85)
        const near = new Uint8Array(n);
        const atoms: number[] = [];
        for (let b = 0; b < n; b++) {
          const dx = x[b] - x[a];
          const dy = y[b] - y[a];
          if (b !== a && !isH(b) && dx * dx + dy * dy < 9 * L * L) {
            near[b] = 1;
            atoms.push(b);
          }
        }
        const bonds = edges.filter(([u, v]) => u !== a && v !== a && (near[u] || near[v]) && !isH(u) && !isH(v));
        // (upright, or somewhere outside its rings: aslant into one of them
        // it goes only where nothing else will do)
        const ways = [Math.PI / 2, (3 * Math.PI) / 2];
        for (let k = 0; k < 24; k++) {
          const t = (k * Math.PI) / 12;
          const u = (((t - start) % TAU) + TAU) % TAU;
          if (u > 0 && u < gap && !ways.includes(t)) ways.push(t);
        }
        let best = -Infinity;
        for (const t of ways) {
          const p = { x: x[a] + L * ownMath.cos(t), y: y[a] + L * ownMath.sin(t) };
          let r = Infinity;
          for (const b of atoms) r = Math.min(r, (ownMath.hypot(x[b] - p.x, y[b] - p.y) - (g.labelled?.[b] ? 0.2 * L : 0)) / L);
          for (const [u, v] of bonds) {
            r = Math.min(r, pointToSegment(p.x, p.y, x[u], y[u], x[v], y[v]) / L + 0.15);
            if (segmentsCross(x[a], y[a], p.x, p.y, x[u], y[u], x[v], y[v])) r = Math.min(r, 0);
          }
          for (const b of neighbours[a]) {
            const d = Math.abs(ownMath.atan2(ownMath.sin(dir(b) - t), ownMath.cos(dir(b) - t)));
            if (d < (35 * Math.PI) / 180) r = Math.min(r, d);
          }
          const upright = Math.abs(ownMath.sin(t)) > 0.97;
          const into = own.length <= 2 && own.some((q) => (q.unsaturated || !upright) && insidePolygon(p, q.polygon));
          const lean = Math.min(Math.abs(t - Math.PI / 2), Math.abs(t - (3 * Math.PI) / 2));
          const score = Math.min(r, 0.85) - (into ? 0.3 : 0) - 0.02 * lean;
          if (score > best + 1e-9) {
            best = score;
            along = t;
          }
        }
      }
      const t = deg(ownMath.atan2(ownMath.sin(along), ownMath.cos(along)));
      subSum += Math.min(Math.abs(t - 90), Math.abs(t + 90));
      subCount++;
      continue;
    }
    const m = outside.length;
    const rel = outside
      .map((b) => (((dir(b) - start) % TAU) + TAU) % TAU)
      .sort((p, q) => p - q);
    // two on one ring atom close together, 60 degrees apart about straight
    // out - 90 on a three-membered ring's tip; otherwise splitting the room
    // evenly
    const ideal = (k: number) =>
      m === 2 && gap > Math.PI / 2
        ? gap / 2 + (k === 0 ? -1 : 1) * Math.min(tips.has(a) ? Math.PI / 4 : Math.PI / 6, gap / 4)
        : (gap * (k + 1)) / (m + 1);
    rel.forEach((r, k) => {
      subSum += Math.abs(deg(r - ideal(k)));
      subCount++;
    });
  }
  return subCount ? subSum / subCount : 0;
}

/** How a drawing's chains lie: folded, splayed and off the level (`chainFold`, `chainSplay`, `chainTilt`), and its strands. */
function chainsLaid({ g, s, L, cx, cy }: Placed): { chainFold: number; chainSplay: number; chainTilt: number; strands: number[][] } {
  const { x, y } = g;
  const n = x.length;
  const { rings, neighbours, inRing, orderOf, runs, passed, leaf, paths } = s;
  const orderAt = (a: number, b: number) => orderOf.get(a < b ? a * n + b : b * n + a) ?? 1;
  const zig = ownMath.cos(Math.PI / 6);
  // folding, over stretches of single bonds (a cis double bond bends a
  // chain rightly)
  let foldSum = 0;
  let foldCount = 0;
  for (const run of runs) {
    let from = 0;
    for (let i = 1; i <= run.length; i++) {
      const brk = i === run.length || orderAt(run[i - 1], run[i]) !== 1;
      if (!brk) continue;
      const bonds = i - 1 - from;
      if (bonds >= 5) {
        const p = run[from];
        const q = run[i - 1];
        const reach = ownMath.hypot(x[q] - x[p], y[q] - y[p]) / (bonds * L * zig);
        foldSum += Math.max(0, 1 - reach);
        foldCount++;
      }
      from = i;
    }
  }
  let chainFold = foldCount ? foldSum / foldCount : 0;
  // long chains, pointed away from the middle, against running parallel - a fatty acyl's chain (a lipid's, a fatty acid's: the core's
  // straight chain of four carbons or more on an acyl carbon) read as the straight chain it would be without its cis double bonds, as
  // a strand is below: where one steps it (the bond drawn with its neighbours on one side), its axis the sum of its pieces' axes, each
  // from the middle of its first bond to the middle of its last, a piece of under three bonds left out
  const fatty = fattyAcylsOf(g);
  const fattyAcylAt = (a: number) => fatty.get(a)?.chain ?? null;
  const stepsIn = (r: readonly number[]) => {
    const [head, tail] = [fattyAcylAt(r[0]), fattyAcylAt(r[r.length - 1])];
    if (!(head && r[1] === head[1]) && !(tail && r[r.length - 2] === tail[1])) return [];
    return r.flatMap((a, i) => {
      if (i < 1 || i + 2 >= r.length || orderAt(a, r[i + 1]) !== 2) return [];
      const [p, b, q] = [r[i - 1], r[i + 1], r[i + 2]];
      const side = (v: number) => Math.sign((x[b] - x[a]) * (y[v] - y[a]) - (y[b] - y[a]) * (x[v] - x[a]));
      return side(p) * side(q) > 0 ? [i] : [];
    });
  };
  // (a main chain's parts either side of a branch point it runs on through are one chain, not two to lie side by side)
  const parts = runs.flatMap((run) => {
    const cuts = [0, ...run.flatMap((a, i) => (i > 0 && i + 1 < run.length && passed.has(a) ? [i] : [])), run.length - 1];
    // (one with nothing on either end, what else there is hung on its middle, points neither way)
    const whole = cuts.length > 2 && [run[0], run[run.length - 1]].every((e) => neighbours[e].filter((b) => !leaf[b]).length < 2);
    return cuts.slice(1).map((to, k) => ({ run, r: run.slice(cuts[k], to + 1), whole }));
  });
  const axes = parts
    .filter(({ r }) => r.length >= 7)
    .map(({ run, r, whole }) => {
      const p = r[0];
      const q = r[r.length - 1];
      const flip = ownMath.hypot(x[p] - cx, y[p] - cy) > ownMath.hypot(x[q] - cx, y[q] - cy);
      const steps = stepsIn(r);
      let [vx, vy] = [x[q] - x[p], y[q] - y[p]];
      if (steps.length) {
        [vx, vy] = [0, 0];
        let from = 0;
        for (const i of [...steps, r.length - 1]) {
          const piece = r.slice(from, i + 1);
          from = i + 1;
          const k = piece.length - 1;
          if (k < 3) continue;
          vx += (x[piece[k - 1]] + x[piece[k]] - x[piece[0]] - x[piece[1]]) / 2;
          vy += (y[piece[k - 1]] + y[piece[k]] - y[piece[0]] - y[piece[1]]) / 2;
        }
        if (!vx && !vy) [vx, vy] = [x[q] - x[p], y[q] - y[p]];
      }
      return { run, way: flip ? ownMath.atan2(-vy, -vx) : ownMath.atan2(vy, vx), whole };
    });
  let splaySum = 0;
  let splayCount = 0;
  for (let i = 0; i < axes.length; i++) {
    for (let j = i + 1; j < axes.length; j++) {
      if (axes[i].run === axes[j].run) continue;
      const t = axes[i].way - axes[j].way;
      const apart = deg(Math.abs(ownMath.atan2(ownMath.sin(t), ownMath.cos(t))));
      splaySum += axes[i].whole || axes[j].whole ? Math.min(apart, 180 - apart) : apart;
      splayCount++;
    }
  }
  const chainSplay = splayCount ? splaySum / splayCount : 0;

  // (the strands, `paths`: each carried on at a free end into the atom that continues it there, of those as good the one that turns
  // least)
  const bendAt = (p: number, t: number, c: number) => {
    const u = ownMath.atan2(y[p] - y[t], x[p] - x[t]) - ownMath.atan2(y[c] - y[t], x[c] - x[t]);
    return Math.abs(deg(Math.abs(ownMath.atan2(ownMath.sin(u), ownMath.cos(u)))) - 120);
  };
  const carryOn = (free: readonly number[], t: number, p: number): number =>
    free.length === 1 ? free[0] : [...free].sort((a, b) => bendAt(p, t, a) - bendAt(p, t, b) || a - b)[0];
  const strands: number[][] = [];
  let reversals = 0;
  for (const { bare, before, after } of paths) {
    const path = [...bare];
    const k = bare.length - 1;
    if (before.length) path.unshift(carryOn(before, bare[0], bare[1]));
    if (after.length) path.push(carryOn(after, bare[k], bare[k - 1]));
    // A cis double bond turns a chain rightly: measure either side of it.
    // But a chain is read as the straight chain it would be without it -
    // a fatty acid's cis bond is a step in a straight chain - so the part
    // after it carries on the way the part before it went, never back.
    let from = 0;
    const pieces: number[][] = [];
    for (let i = 1; i + 2 < path.length; i++) {
      const [p, a, b, q] = [path[i - 1], path[i], path[i + 1], path[i + 2]];
      if (orderAt(a, b) !== 2) continue;
      const side = (r: number) =>
        Math.sign((x[b] - x[a]) * (y[r] - y[a]) - (y[b] - y[a]) * (x[r] - x[a]));
      if (side(p) * side(q) > 0) {
        pieces.push(path.slice(from, i + 1));
        from = i + 1;
      }
    }
    pieces.push(path.slice(from));
    strands.push(...pieces);
    const heading = (s: number[]) => ({ x: x[s[s.length - 1]] - x[s[0]], y: y[s[s.length - 1]] - y[s[0]] });
    for (let k = 1; k < pieces.length; k++) {
      const u = heading(pieces[k - 1]);
      const v = heading(pieces[k]);
      if (pieces[k - 1].length >= 3 && pieces[k].length >= 3 && u.x * v.x + u.y * v.y < 0) {
        reversals++;
      }
    }
  }
  // A zigzag's axis runs through the midpoints of its bonds, and it should
  // run level - except a short chain hung on a ring, which may as well run
  // straight out from the ring: its axis within 30 degrees of the way out,
  // as a zigzag's is of its first bond.
  const outward = (r: number): number | null => {
    const ring = rings.filter((q) => q.includes(r)).sort((p, q) => p.length - q.length)[0];
    if (!ring) return null;
    const rx = ring.reduce((sum, a) => sum + x[a], 0) / ring.length;
    const ry = ring.reduce((sum, a) => sum + y[a], 0) / ring.length;
    return ownMath.atan2(y[r] - ry, x[r] - rx);
  };
  let tiltSum = 0;
  let tiltBonds = 0;
  // (a fatty acyl's chain on an ester's or an amide's carbonyl carbon - a lipid's on its glycerol - measured from that carbon on its
  // own: the O or N it hangs from and what lies beyond are not of its line, and a strand through them is left out for it)
  const ownChains = strands.flatMap((s) => {
    const parts: number[][] = [];
    for (let i = 1; i + 1 < s.length; i++) {
      const { kind, chain } = fatty.get(s[i]) ?? {};
      if (!chain || (kind !== "ester" && kind !== "amide")) continue;
      if (s[i + 1] === chain[1]) parts.push(s.slice(i));
      else if (s[i - 1] === chain[1]) parts.push(s.slice(0, i + 1));
    }
    return parts.length ? parts : [s];
  });
  // (a part of a drawing's one chain beside a double bond that steps it is read without the bond next to that, which may be the one that
  // makes the step; but one that runs on through an acid's carbon into its O is read whole. A straight run parts the chain too)
  const alone = chainAlone(g, s);
  const stepping = new Set(alone?.steps.flatMap(([i, to]) => alone.chain.slice(i, to + 1)));
  const straight = new Set(alone?.steps.flatMap(([i, to]) => (orderAt(alone.chain[i], alone.chain[i + 1]) === 3 ? alone.chain.slice(i, to + 1) : [])));
  const apart = (chain: readonly number[]) => {
    const parts: number[][] = [[]];
    for (const a of chain) {
      if (!straight.has(a)) parts[parts.length - 1].push(a);
      else if (parts[parts.length - 1].length) parts.push([]);
    }
    return parts;
  };
  for (const whole of straight.size ? ownChains.flatMap(apart) : ownChains) {
    if (whole.length < (straight.size ? 3 : 4)) continue;
    const s = stepping.size && !whole.slice(1, -1).includes(alone!.chain[0]) ? whole.filter((a) => !stepping.has(a)) : whole;
    const k = s.length - 1;
    if (k < 2) continue;
    const dx = (x[s[k - 1]] + x[s[k]] - x[s[0]] - x[s[1]]) / 2;
    const dy = (y[s[k - 1]] + y[s[k]] - y[s[0]] - y[s[1]]) / 2;
    const t = Math.abs(deg(ownMath.atan2(dy, dx)));
    let off = t > 90 ? 180 - t : t;
    const [head, tail] = [s[0], s[k]];
    const hungFrom = inRing.has(head) && leaf[tail] ? head : inRing.has(tail) && leaf[head] ? tail : null;
    const out = k <= 4 && hungFrom != null ? outward(hungFrom) : null;
    if (out != null) {
      const along = hungFrom === head ? ownMath.atan2(dy, dx) : ownMath.atan2(-dy, -dx);
      const u = along - out;
      off = Math.min(off, Math.max(0, deg(Math.abs(ownMath.atan2(ownMath.sin(u), ownMath.cos(u)))) - 30));
    }
    tiltSum += k * off;
    tiltBonds += k;
  }
  const chainTilt = tiltBonds ? tiltSum / tiltBonds : 0;
  chainFold += 0.5 * reversals;
  return { chainFold, chainSplay, chainTilt, strands };
}

/** A fatty acid's chain from its acyl carbon, or another long chain that is the whole drawing, and what hangs from each atom of it past its first. */
type LoneChain = { chain: readonly number[]; hung: readonly (readonly number[])[] };

/** How many carbons a chain with no acid's end is long from, and how many heavy atoms a group on one has at most (an acetate's four). */
const LONE_CHAIN = 8;
const LONE_GROUP = 4;

/**
 * The chain a drawing is, the whole of it but for what hangs from it: a fatty acid's from its acyl carbon, with the O's or the N there, a
 * methyl ester's methyl (ricinoleic acid, its OH on it); or a long one (`LONE_CHAIN`) with no acid's end and small groups alone on it
 * (`LONE_GROUP`), from either end - an alkene's, an alkyne's, a long alcohol's, its acetate's - and no cross in it. Null for any other
 * drawing, a lipid's with more to it too: its long axis is not the chain's.
 */
function loneChainOf(g: Geometry, neighbours: readonly (readonly number[])[], mains: readonly (readonly number[])[], onChain: readonly boolean[]): LoneChain | null {
  const acyls = acylsOfGeometry(g);
  const headed = mains.flatMap((main) => [main, [...main].reverse()]).filter((chain) => chain.length >= 4 && acyls.has(chain[0]));
  const heavy = (atoms: readonly number[]) => atoms.reduce((k, a) => (g.elements![a] === "H" ? k : k + 1), 0);
  const hungOf = (chain: readonly number[], a: number) => {
    const on = new Set(chain);
    return neighbours[a].filter((b) => !on.has(b)).map((b) => hungFrom(neighbours, on, b));
  };
  const long = mains.filter((main) => main.length >= LONE_CHAIN);
  if (!headed.length && long.length === 1) {
    const [chain] = long;
    const groups = chain.map((a) => hungOf(chain, a));
    const whole = heavy(g.x.map((_, a) => a)) === chain.length + heavy(groups.flat(2)) && chain.every((a) => neighbours[a].length < 4 || onChain[a]);
    return whole && groups.flat().every((group) => heavy(group) <= LONE_GROUP) ? { chain, hung: groups.map((of) => of.flat()) } : null;
  }
  if (headed.length !== 1) return null;
  const [chain] = headed;
  const hung = chain.map((a, i) => (i ? hungOf(chain, a).flat() : []));
  return heavy(g.x.map((_, a) => a)) > chain.length + heavy([...new Set(hung.flat())]) + 3 ? null : { chain, hung };
}

/**
 * The chain a drawing is (`LoneChain`) and its steps, each by the places in it of its first and its last atom: a double bond with its
 * neighbours in the chain on one side of it, and a straight run - a triple bond, two of them on end - which carries a
 * zigzag's line over by its own length. Null for any other drawing, and for a chain of three such double bonds or more, which is folded
 * back on itself.
 */
function chainAlone(g: Geometry, s: Structure): (LoneChain & { steps: [number, number][] }) | null {
  if (!s.loneChain) return null;
  const { chain } = s.loneChain;
  const n = g.x.length;
  const orderAt = (a: number, b: number) => s.orderOf.get(a < b ? a * n + b : b * n + a);
  const triple = (i: number) => orderAt(chain[i], chain[i + 1]) === 3;
  const steps: [number, number][] = [];
  let bent = 0;
  for (let i = 1; i + 2 < chain.length; i++) {
    if (triple(i)) {
      let to = i + 1;
      while (to + 3 < chain.length && triple(to + 1)) to += 2;
      steps.push([i, to]);
      i = to;
      continue;
    }
    if (orderAt(chain[i], chain[i + 1]) !== 2) continue;
    const [p, a, b, q] = [chain[i - 1], chain[i], chain[i + 1], chain[i + 2]];
    const side = (v: number) => (g.x[b] - g.x[a]) * (g.y[v] - g.y[a]) - (g.y[b] - g.y[a]) * (g.x[v] - g.x[a]);
    if (side(p) * side(q) <= 0) continue;
    steps.push([i, i + 1]);
    bent++;
  }
  return bent > 2 ? null : { ...s.loneChain, steps };
}

/**
 * The atoms' places with a drawing's one chain (`chainAlone`) set straight at its steps: what lies past one, seen from the acyl carbon,
 * moved square to the part before it onto that part's line. A part's line runs through the middles of its bonds, but for the one next to
 * the double bond, which may be the one that steps. A step with a part of under three bonds beside it is left as drawn (as `chainsLaid`
 * leaves such a part out of a chain's axis): two double bonds with one carbon between them step out and back. Null where nothing steps.
 */
function withoutSteps(g: Geometry, s: Structure): { x: number[]; y: number[] } | null {
  const alone = chainAlone(g, s);
  if (!alone) return null;
  const { chain, hung, steps } = alone;
  let out: { x: number[]; y: number[] } | null = null;
  let from = 0;
  for (const [k, [i, to]] of steps.entries()) {
    const start = from;
    from = to;
    if (i - start < 3 || (steps[k + 1]?.[0] ?? chain.length - 1) - from < 3) continue;
    const { x, y } = out ?? g;
    const mid = (j: number) => ({ x: (x[chain[j]] + x[chain[j + 1]]) / 2, y: (y[chain[j]] + y[chain[j + 1]]) / 2 });
    const [m0, m1, m2] = [mid(start), mid(i - 2), mid(to + 1)];
    const [ux, uy] = [m1.x - m0.x, m1.y - m0.y];
    const long = ux * ux + uy * uy;
    if (!long) continue;
    const off = (ux * (m2.y - m1.y) - uy * (m2.x - m1.x)) / long;
    out ??= { x: [...g.x], y: [...g.y] };
    for (const v of new Set([...chain.slice(from), ...hung.slice(from).flat()])) {
      out.x[v] += uy * off;
      out.y[v] -= ux * off;
    }
  }
  return out;
}

/** How a drawing's atoms spread: its long axis off the level, how tall it is for its width, and how tall its macrocycles are (`axisTilt`, `aspect`, `macroAspect`). */
function spreadOver({ g, s, L, cx, cy }: Placed): { axisTilt: number; aspect: number; macroAspect: number } {
  const { x, y } = g;
  const n = x.length;
  const width = Math.max(...x) - Math.min(...x);
  const height = Math.max(...y) - Math.min(...y);
  const aspect = n > 2 ? height / Math.max(width, L) : 0;
  // the long axis: the way the atoms spread furthest - a fatty acyl's chain as the straight chain it would be without its cis double
  // bond's step, which by itself lays a chain no more askew than a chain with none
  const straight = withoutSteps(g, s);
  const [ax, ay] = straight ? [straight.x, straight.y] : [x, y];
  const [mx, my] = straight ? [straight.x.reduce((t, v) => t + v, 0) / n, straight.y.reduce((t, v) => t + v, 0) / n] : [cx, cy];
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let a = 0; a < n; a++) {
    sxx += ownMath.sq(ax[a] - mx);
    syy += ownMath.sq(ay[a] - my);
    sxy += (ax[a] - mx) * (ay[a] - my);
  }
  const half = (sxx + syy) / 2;
  const spread = Math.sqrt(Math.max(0, half * half - (sxx * syy - sxy * sxy)));
  const long = half + spread;
  const broad = Math.max(0, half - spread);
  const axisTilt =
    long > 0 ? Math.abs(deg(0.5 * ownMath.atan2(2 * sxy, sxx - syy))) * (1 - Math.sqrt(broad / long)) : 0;
  // (a ring of up to fifteen, seven bonds a side at most, is as tall as it
  // is wide whatever its shape, and lies as its conventions put it: a
  // macrolide's lactone on its left)
  let macroAspect = 0;
  for (const r of s.rings) {
    if (r.length < 16) continue;
    const rx = r.map((a) => x[a]);
    const ry = r.map((a) => y[a]);
    const w = Math.max(...rx) - Math.min(...rx);
    const h = Math.max(...ry) - Math.min(...ry);
    macroAspect = Math.max(macroAspect, h / Math.max(w, L));
  }
  return { axisTilt, aspect, macroAspect };
}

/** How far a drawing reads against the way drawings are read (`readingOrder`). */
function readAgainst({ g, s, L, cx }: Placed, strands: readonly (readonly number[])[]): number {
  const { x, y, perspective: persp } = g;
  const n = x.length;
  const { rings, neighbours, inRing, orderOf, live, leaf, reading } = s;
  const orderAt = (a: number, b: number) => orderOf.get(a < b ? a * n + b : b * n + a) ?? 1;
  // reading order
  let readingOrder = 0;
  const el = g.elements;
  if (el) {
    // The first carbon of a chain on the right: a carboxyl - an acid's or
    // an ester's - with the chain it heads running off to its left, as far
    // as that runs unbranched. One on a ring goes wherever the ring puts it;
    // an acetyl heads no chain. Where chains are headed both ways (the two
    // acids of glutathione), one has to run the other way, and only the
    // excess counts.
    let rightWay = 0;
    let wrongWay = 0;
    for (const { a, end, acid } of reading.headed) {
      // an acid on a ring: to the right of the middle, but lightly - a
      // ring's substituents go where the ring puts them
      if (end < 0) {
        if (acid && x[a] < cx - 0.25 * L) readingOrder += 0.5;
        continue;
      }
      if (x[end] < x[a] - 0.25 * L) rightWay++;
      else if (x[end] > x[a] + 0.25 * L) wrongWay++;
    }
    readingOrder += Math.max(0, wrongWay - rightWay);
    // the backbone of an amino acid or a peptide from N to C, left to
    // right, as sequences are written: at each residue (the core's: its
    // alpha carbon, its N, its carbonyl carbon), the N to the left of the
    // carbonyl carbon; and a peptide's run of residues so too, end to end -
    // its first residue's N to the left of its last's carbonyl carbon, the
    // N end left and the C end right, however its ends hang - unless the run
    // is part of a macrocycle's ring, closed through a side chain or an
    // ester as a cyclic peptide's round. Round a cyclic peptide half must
    // run back, so again only the excess counts.
    let forward = 0;
    let backward = 0;
    const way = (n: number, carbonyl: number) => {
      if (x[n] < x[carbonyl] - 0.25 * L) forward++;
      else if (x[n] > x[carbonyl] + 0.25 * L) backward++;
    };
    for (const [n, carbonyl] of reading.ways) way(n, carbonyl);
    readingOrder += Math.max(0, backward - forward);
    // and at a peptide's C end, where its main chain runs on into the last C(=O) as a zigzag - level, not hung off its alpha carbon
    // (`levelChainOf`'s, on no ring but a proline's, `alongChainAtoms`) - what is bonded on to that carbon (an acid's OH, an ester's OMe, an amide's NH2) carries the
    // zigzag on, and its C=O stands on the carbon's bisector: up where the carbon is a peak of the zigzag, down where it is a trough.
    // Not held up as an acid's or a chain's C=O is (below); a lone amino acid's and any other acid's are, as ever
    // (a last proline is one too, the chain running through its ring)
    const cEnds = new Set<number>();
    for (const { c, alpha, oxo } of reading.lastCarbonyls) {
      const rise = Math.abs(y[c] - y[alpha]);
      if (rise < 0.2 * L || rise > 0.7 * L) continue;
      cEnds.add(c);
      if (oxo < 0) continue;
      // (how far the C=O stands out on the side away from the alpha carbon)
      const out = (y[oxo] - y[c]) * Math.sign(y[c] - y[alpha]);
      if (out < -0.2 * L) readingOrder++;
      else if (out < 0.2 * L) readingOrder += 0.5;
    }
    // and an amino acid's NH2, at the start of its backbone, below the
    // alpha carbon: the backbone comes up from it to the carboxyl, the side
    // chain branching off to the left - but not a peptide's N end's, where
    // its main chain is laid level (assemble `levelStretchOf`, on no
    // macrocycle): its NH2 is the chain's left end, its side chain hanging
    for (const [n, alpha] of reading.amines) if (y[n] > y[alpha] - 0.25 * L) readingOrder += 0.5;
    // a ring drawn as a sugar's - a sugar unit, or a saturated ring of five
    // or six with one oxygen and oxygens on its carbons (the core says
    // which: lib/chem/perception/sugars) - drawn as its Haworth projection
    // seen from above: the ring oxygen at the back, which is the top
    for (const ring of sugarRingsOf(g)) {
      const r = ring.atoms;
      const ringO = ring.o;
      // A sugar hung on a macrolide's ring faces it, whichever side that is:
      // its anomeric carbon toward the aglycone, as erythromycin's are, and
      // so its ring oxygen wherever that then falls - but it is still seen
      // from the face its carbons number clockwise from.
      const onMacrocycle = neighbours[ringO].some(
        (c) =>
          r.includes(c) &&
          neighbours[c].some(
            (b) =>
              !r.includes(b) &&
              el[b] === "O" &&
              neighbours[b].some((d) => d !== c && rings.some((q) => q.length >= 12 && q.includes(d))),
          ),
      );
      // (one hung from the macrocycle by an O of its own is turned over to
      // its face last, where the drawing is set without it; one the ring
      // runs through, a cyclodextrin's, is set with it)
      const hung = neighbours[ringO].some(
        (c) =>
          r.includes(c) &&
          neighbours[c].some(
            (b) =>
              !r.includes(b) &&
              el[b] === "O" &&
              !rings.some((q) => q.length >= 12 && q.includes(b)) &&
              neighbours[b].some((d) => d !== c && rings.some((q) => q.length >= 12 && q.includes(d))),
          ),
      );
      if (hung && g.sugarFaces === false) continue;
      // (nor one a macrocycle runs through by its O - the O and the atoms either side on its path, the ring standing out of it: its O
      // faces into the macrocycle, which holds it so (ringClasses `cornersHeld`), whichever side the ring stands on - part of the
      // macrocycle's outline, not a sugar seen from above)
      if (rings.some((q) => q.length >= 12 && q.includes(ringO) && r.filter((a) => q.includes(a)).length === 3)) continue;
      // (a unit drawn as a chair is a solid seen in perspective, measured as one: not as a ring seen from above)
      if (ring.unit && persp && r.every((a) => persp[a])) continue;
      const ry = r.reduce((sum, a) => sum + y[a], 0) / r.length;
      if (!onMacrocycle && y[ringO] < ry + 0.25 * L) readingOrder++;
      // and its acetal carbon - a glycoside's link, a nucleoside's base, a
      // spiroketal's spiro carbon - on the right-hand side of the ring.
      // Where two sugars are linked by their anomeric carbons (sucrose) one
      // of them cannot be; an aldose's (the anomeric carbon on one carbon)
      // keeps its place first.
      const rx = r.reduce((sum, a) => sum + x[a], 0) / r.length;
      for (const c of ring.acetal) {
        const carbons = neighbours[c].filter((b) => el[b] === "C").length;
        if (!onMacrocycle && x[c] < rx + 0.25 * L) readingOrder += carbons <= 1 ? 1 : 0.5;
        // and the carbons numbered on from it clockwise round the ring, as
        // the Haworth projection has them: the face it is seen from
        const k = r.indexOf(c);
        const next = [r[(k + 1) % r.length], r[(k + r.length - 1) % r.length]].find((b) => b !== ringO)!;
        const turn = (x[c] - rx) * (y[next] - ry) - (y[c] - ry) * (x[next] - rx);
        if (turn > 0) readingOrder += carbons <= 1 ? 1 : 0.5;
      }
    }
    // an acid's C=O up: the way it is always drawn - at the end of a chain,
    // or on an aromatic ring, in its plane (one on a saturated ring's
    // stereocentre goes where its stereo bond puts it: penicillin's down)
    for (const { a, oxo, strict } of reading.acids) {
      if (cEnds.has(a)) continue;
      // (where a chain's own C=O competes for the up place - a keto acid's - up at the end of a chain is within 45 degrees
      // of straight up, as that C=O's is below: the acid's not laid level for it; else, as ever, anything not level)
      if (y[oxo] < y[a] - 0.2 * L) readingOrder++;
      else if (y[oxo] < y[a] + (strict ? 0.7 : 0.2) * L) readingOrder += 0.5;
    }
    // and a double-bonded O on a cross above the chain through it, as
    // IUPAC puts a double-bonded branch on a chain (GR-3.2.2, where below
    // is acceptable): never below it, by the maintainer's ruling (an acid's
    // C=O up)
    for (const [a, oxo] of reading.crossed) if (y[oxo] < y[a] - 0.2 * L) readingOrder += 0.5;
    // and so a chain's own C=O - a ketone's, an ester's, an amide's, the
    // chain running on through its carbon either side - above the chain
    // (GR-3.2.2), wherever the zigzag lets it: two that cannot both be up
    // (hexane-2,5-dione) cost the same either way - one turned level by
    // bending the chain is no more up than one below - and the drawing
    // taken is the one the canonical order reaches first. An acid's is counted
    // above, and weighs more: where an acid's and a ketone's cannot both be up
    // (levulinic acid), the acid's is, as the maintainer has it. One on a
    // ring's atom or beside a ring goes where the ring puts it.
    // (up: within 45 degrees of straight up - one laid level, the chain bent to put it there, is not)
    for (const [a, oxo] of reading.chainCarbonyls) if (!cEnds.has(a) && y[oxo] < y[a] + 0.7 * L) readingOrder += 0.25;
    // A chain folded back on itself - a fatty acid drawn as a hairpin, a
    // prostaglandin's two chains from its ring, both running off to the
    // right - has its carboxyl end above its tail: read from the carboxyl,
    // as arachidonic acid is drawn, and as IUPAC sets prostane. An ester's
    // carboxyl so too (methyl arachidonate), as its acid is.
    for (const [a, tail] of reading.tails) if (x[a] > cx + 0.5 * L && x[tail] > cx + 0.5 * L && y[a] < y[tail] + 0.5 * L) readingOrder++;
    // A macrolide's lactone on the left of its ring - at its upper or its
    // lower left, as the rest of the drawing has it (./lactoneFrame). A
    // cyclic peptide's ring with an ester in it - a depsipeptide's, laid by
    // its residues and not as a macrolide - is read as it was before: its
    // ester at the lower left as well, the ring running counterclockwise
    // from its carbonyl carbon.
    for (const r of rings) {
      if (r.length < 12) continue;
      const lactones = r.filter(
        (c, i) =>
          el[c] === "C" &&
          neighbours[c].some((o) => !r.includes(o) && el[o] === "O" && orderAt(c, o) === 2) &&
          [r[(i + 1) % r.length], r[(i + r.length - 1) % r.length]].some((o) => el[o] === "O"),
      );
      if (lactones.length !== 1) continue;
      const c1 = lactones[0];
      const i = r.indexOf(c1);
      const [before, after] = [r[(i + r.length - 1) % r.length], r[(i + 1) % r.length]];
      const c2 = el[after] === "O" ? before : after;
      // (a plain lactone: not one whose carbonyl carbon or C2 is on another ring)
      if (rings.some((q) => q !== r && (q.includes(c1) || q.includes(c2)))) continue;
      const rx = r.reduce((sum, v) => sum + x[v], 0) / r.length;
      if (x[c1] > rx - 0.5 * L) readingOrder += 0.5;
      // (a cyclic peptide's: three residues or more on it, as `ringClass` reads one)
      const own = new Set(r);
      if ([...residuesOfGeometry(g).values()].filter((q) => own.has(q.alpha) && own.has(q.carbonyl)).length < 3) continue;
      const ry = r.reduce((sum, v) => sum + y[v], 0) / r.length;
      if (y[c1] > ry - 0.5 * L) readingOrder += 0.5;
      if ((x[c1] - rx) * (y[c2] - ry) - (y[c1] - ry) * (x[c2] - rx) < 0) readingOrder++;
    }
  }
  const centre = (s: Set<number>) => {
    let sx = 0;
    let sy = 0;
    for (const a of s) {
      sx += x[a];
      sy += y[a];
    }
    return { x: sx / s.size, y: sy / s.size };
  };
  if (live.length) {
    const main = live.reduce((b, s) => (s.size > b.size ? s : b));
    const mc = centre(main);
    // a ring system with a chain out of it: the rings to the left, the
    // chain read after them
    for (const s of strands) {
      if (s.length - 1 < 4) continue;
      const [head, tail] = [s[0], s[s.length - 1]];
      const free = main.has(head) && leaf[tail] ? tail : main.has(tail) && leaf[head] ? head : null;
      if (free != null && x[free] < mc.x - 0.5 * L) readingOrder++;
    }
    // rings hung on a macrocycle - on it, or one atom off it, as a sugar on
    // its oxygen: to its right, and below it - a glycoside's aglycone at the
    // upper left, its sugars after it, lower right
    const macro = rings.find((r) => r.length >= 12 && r.every((a) => main.has(a)));
    if (macro) {
      const hung = (s: Set<number>) =>
        macro.some((m) =>
          neighbours[m].some(
            (b) => s.has(b) || (!inRing.has(b) && neighbours[b].some((c) => s.has(c))),
          ),
        );
      for (const s of live) {
        if (s === main || !hung(s)) continue;
        const c = centre(s);
        if (c.x < mc.x + 0.5 * L) readingOrder += 0.5;
        if (c.y > mc.y - 0.5 * L) readingOrder += 0.5;
      }
    }
  }

  return readingOrder;
}

/** How far a drawing's ring systems lie against the way fused rings are oriented (`ringOrder`). */
function ringsOutOfOrder({ g, s, L }: Placed): number {
  const { x, y } = g;
  const n = x.length;
  const pair = (p: number, q: number) => (p < q ? p * n + q : q * n + p);
  const { rings, neighbours, orderOf, live, ringBonds, fusedMain, ownOf } = s;
  // fused rings as IUPAC orients them: the largest system's rings of up to
  // eight, fused and not bridged, by their centres
  let ringOrder = 0;
  if (live.length) {
    const fused = fusedMain;
    if (fused.length >= 2) {
      const centres = fused.map((r) => ({
        x: r.reduce((sum, a) => sum + x[a], 0) / r.length,
        y: r.reduce((sum, a) => sum + y[a], 0) / r.length,
      }));
      // rows of ring centres level with each other, turned `t`: the longest
      const rowsIn = (t: number) => {
        const c = ownMath.cos(t);
        const sn = ownMath.sin(t);
        const ys = centres.map((p) => p.x * sn + p.y * c);
        const rows: number[][] = [];
        ys.forEach((y0) => {
          const row = ys.map((v, i) => (Math.abs(v - y0) < 0.15 * L ? i : -1)).filter((i) => i >= 0);
          if (!rows.some((r) => r.length === row.length && r.every((v, k) => v === row[k]))) rows.push(row);
        });
        const longest = Math.max(...rows.map((r) => r.length));
        return rows.filter((r) => r.length === longest);
      };
      const rows = rowsIn(0);
      const most = Math.max(
        rows[0].length,
        rowsIn(Math.PI / 3)[0].length,
        rowsIn((2 * Math.PI) / 3)[0].length,
      );
      // of the longest rows here, the one the rest sit best against: above
      // and to the right of it, none below and to the left - and a row of
      // six-membered rings, which lie square, before one with others in it
      let best = Infinity;
      for (const row of rows) {
        let breach = most - row.length;
        const rx = row.reduce((sum, i) => sum + centres[i].x, 0) / row.length;
        const ry = row.reduce((sum, i) => sum + centres[i].y, 0) / row.length;
        centres.forEach((p, i) => {
          if (row.includes(i)) {
            if (fused[i].length !== 6) breach += 0.25;
            return;
          }
          const right = p.x > rx + 0.1 * L;
          const up = p.y > ry + 0.1 * L;
          const left = p.x < rx - 0.1 * L;
          const down = p.y < ry - 0.1 * L;
          if (!(right && up)) breach += 0.5;
          if (left && down) breach += 0.5;
          else if (left) breach += 0.25;
        });
        best = Math.min(best, breach);
      }
      ringOrder += best;
    }
  }
  // and within a ring system, a benzene ring at the left, where reading
  // begins: indole's, quinoline's and coumarin's benzene rings, estradiol's
  // aromatic A ring, griseofulvin's and reserpine's
  for (const own of ownOf) {
    if (!own) continue;
    // (six carbons each with a double bond in the rings - to its own ring
    // or a fused one, whichever way the Kekule structure was written:
    // berberine's A ring as PubChem writes it has two of its own)
    const benzene = (r: readonly number[]) =>
      r.length === 6 &&
      r.every((a) => (g.elements?.[a] ?? "C") === "C") &&
      r.every((a) => neighbours[a].some((b) => (orderOf.get(pair(a, b)) ?? 1) >= 2 && ringBonds.has(pair(a, b))));
    const midX = (list: readonly (readonly number[])[]) =>
      list.reduce((sum, r) => sum + r.reduce((t, a) => t + x[a], 0) / r.length, 0) / list.length;
    const aromatic = own.filter(benzene);
    const rest = own.filter((r) => !benzene(r));
    if (aromatic.length && rest.length && midX(aromatic) > midX(rest) + 0.25 * L) ringOrder += 2;
    // the heteroatoms of a ring fused to the benzene ring below the middle
    // of the two: quinoline's N, indole's NH, coumarin's O at the bottom,
    // morphine's ether O and strychnine's indoline N - which way up comes
    // before how the rest of its rings lie
    // - but a flavonoid's: the ring O of a chromane or chromene carrying an
    // aryl ring on the atom next to it or the one after (flavones,
    // flavanones, catechins, isoflavones) stands at the top, as every
    // drawing of one has it (the maintainer, 2026-10-11)
    // (counted by the ring, not by its atoms: a methylenedioxy's two O are
    // one ring the wrong way up, as berberine's ring N is - and the
    // maintainer has berberine's N at the bottom, 2026-10-11)
    const hetero: { atoms: number[]; cy: number }[] = [];
    const above = new Map<number, number>();
    const elOf = (a: number) => g.elements?.[a] ?? "C";
    for (const r of rest) {
      const b = aromatic.find((q) => q.filter((a) => r.includes(a)).length === 2);
      if (!b) continue;
      const both = [...new Set([...r, ...b])];
      const cy = both.reduce((sum, a) => sum + y[a], 0) / both.length;
      const ringO = r.filter((a) => elOf(a) !== "C");
      const o = ringO.length === 1 && elOf(ringO[0]) === "O" && r.length === 6 ? ringO[0] : -1;
      const k = r.indexOf(o);
      const fusedAtO = o >= 0 && [r[(k + 1) % 6], r[(k + 5) % 6]].some((a) => b.includes(a));
      // (the atoms next to the O but one away from the benzene ring, and the one after: C2, C3)
      const c2 = o >= 0 ? [r[(k + 1) % 6], r[(k + 5) % 6]].find((a) => !b.includes(a)) : undefined;
      const c3 = c2 != null ? r[(r.indexOf(c2) + (r[(r.indexOf(c2) + 1) % 6] === o ? 5 : 1)) % 6] : undefined;
      const aryl = (a: number | undefined) =>
        a != null && neighbours[a].some((nb) => !r.includes(nb) && rings.some((q) => q.includes(nb) && !q.includes(a) && benzene(q)));
      if (fusedAtO && (aryl(c2) || aryl(c3))) {
        above.set(o, Math.min(above.get(o) ?? Infinity, cy));
        continue;
      }
      // (a metal in a metallacycle is not one of them)
      const atoms = r.filter((a) => elOf(a) !== "C" && !isMetal(elOf(a)));
      if (atoms.length) hetero.push({ atoms, cy });
    }
    for (const { atoms, cy } of hetero) if (atoms.reduce((sum, a) => sum + y[a], 0) / atoms.length > cy + 0.1 * L) ringOrder += 1.5;
    for (const [a, cy] of above) if (y[a] < cy - 0.1 * L) ringOrder += 1.5;
  }

  return ringOrder;
}

/** How many more of a drawing's angular groups lie behind the page than in front, and how many double bonds it draws the other way round (`face`, `wrongDoubles`). */
function facesMissed({ g, s }: Placed): { face: number; wrongDoubles: number } {
  const { x, y, edges } = g;
  const { neighbours, faced } = s;
  // the face: an angular group - the one bond out of the rings at an atom
  // with three ring bonds - in front of the page where it can be, as a
  // steroid's methyls are (its beta face). Seen from the other face, the
  // same skeleton is its mirror image on the page, every wedge hashes.
  // (A cage drawn in perspective shows its own face, and a macrocycle
  // lies as its own conventions have it; a bond is in front of the page as
  // a wedge draws it, ring bonds lying in it.)
  let toward = 0;
  let away = 0;
  for (const { c, out, t } of faced) {
    // (read as a wedge on it would be: see drawnVolume)
    const d = drawnVolume(
      { x: x[c], y: y[c] },
      t.neighbours.map((b) => ({ x: x[b], y: y[b] })),
      t.neighbours.map((b) => (b === out ? 1 : 0)),
    );
    if (!d) continue;
    if (d === Math.sign(t.volume)) toward++;
    else away++;
  }
  const face = Math.max(0, away - toward);

  let wrongDoubles = 0;
  for (const { bond, refs, cis } of g.cisTrans ?? []) {
    const [a, b] = edges[bond];
    const onA = neighbours[a].includes(refs[0]) && refs[0] !== b ? refs[0] : refs[1];
    const onB = onA === refs[0] ? refs[1] : refs[0];
    const side = (r: number) =>
      Math.sign((x[b] - x[a]) * (y[r] - y[a]) - (y[b] - y[a]) * (x[r] - x[a]));
    if ((side(onA) === side(onB)) !== cis) wrongDoubles++;
  }

  return { face, wrongDoubles };
}

/** What a fault is, by its place in `FAULT_WEIGHTS`: two atoms on each other, two bonds that cross, an atom on a bond. */
const [OVERLAP, CROSSING, CLASH] = [0, 1, 2];
const FAULT_WEIGHTS = [SCORE_WEIGHTS.overlaps, SCORE_WEIGHTS.crossings, SCORE_WEIGHTS.clashes];

/** What so many of each cost. */
const faultsCost = (m: { overlaps: number; crossings: number; clashes: number }) => FAULT_WEIGHTS[OVERLAP] * m.overlaps + FAULT_WEIGHTS[CROSSING] * m.crossings + FAULT_WEIGHTS[CLASH] * m.clashes;

/** The most places at fault kept of one structure (`Structure.faults`): more than a drawing of eighty atoms grown over itself has. */
const FAULTS_KEPT = 256;

/**
 * Whether a drawing is at fault at one place, each kind asked by itself (`drawnOver` asks them of all that may be): two atoms `p` < `q`
 * on each other, two bonds `p` < `q`, by their places, that cross, an atom `p` on the bond `q`; and the number a fault is kept by.
 */
function faultsOf({ g, s, L }: Pick<Placed, "g" | "s" | "L">) {
  const { x, y, edges, perspective: solid, depth: z, elements, labelled } = g;
  const n = x.length;
  const { neighbours, bonded, systemOf } = s;
  // (atoms of one solid drawn in perspective - a cage, a ring turned on
  // its bond - may lie over each other's ink as the solid is seen; atoms
  // of two such, two phenyls of PPh3 turned as a propeller's blades, are
  // two things drawn one on the other, as anywhere else)
  const oneSolid = (a: number, b: number) => !!solid && !!solid[a] && !!solid[b] && systemOf.get(a) === systemOf.get(b);
  // one bond in front of the other, where the drawing gives depth
  const passes = (a: number, b: number, c: number, d: number) => {
    if (!z) return false;
    const za = z[a];
    const zb = z[b];
    const zc = z[c];
    const zd = z[d];
    if (za == null || zb == null || zc == null || zd == null) return false;
    return Math.abs((za + zb) / 2 - (zc + zd) / 2) > 0.25;
  };
  // (a crossing too: an atom laid on a bond of the atom it is bonded to, the two bonds along one line - a ligand's bond drawn on
  // through its neighbour's donor - whichever side of that line the last bits of its place put it, so the count and every choice
  // made by it come out as exact arithmetic has them; not a pi system's star, drawn on the middle of its own bond by design)
  const onBond = (p: number, u: number, v: number) =>
    elements?.[p] !== "*" && (neighbours[p].includes(u) || neighbours[p].includes(v)) && pointToSegment(x[p], y[p], x[u], y[u], x[v], y[v]) <= TOUCH;
  // (each a test of its own, its boxes first: most of what is asked lies far apart)
  const overlap = (a: number, b: number) => {
    const dx = x[a] - x[b];
    const dy = y[a] - y[b];
    return !(dx * dx + dy * dy >= 0.25 * L * L) && !bonded.has(a * n + b) && !oneSolid(a, b);
  };
  const crossing = (i: number, j: number) => {
    const [a, b] = edges[i];
    const [c, d] = edges[j];
    if (a === c || a === d || b === c || b === d) return false;
    // (each box taken TOUCH wider: an atom on a level or upright bond, a last bit outside that bond's box, is on it all the same)
    if (Math.min(x[c], x[d]) > Math.max(x[a], x[b]) + TOUCH || Math.max(x[c], x[d]) < Math.min(x[a], x[b]) - TOUCH) return false;
    if (Math.min(y[c], y[d]) > Math.max(y[a], y[b]) + TOUCH || Math.max(y[c], y[d]) < Math.min(y[a], y[b]) - TOUCH) return false;
    if (!segmentsCross(x[a], y[a], x[b], y[b], x[c], y[c], x[d], y[d]) && !onBond(c, a, b) && !onBond(d, a, b) && !onBond(a, c, d) && !onBond(b, c, d)) return false;
    return !(oneSolid(a, b) && oneSolid(a, c) && oneSolid(a, d)) && !passes(a, b, c, d);
  };
  // (a label - an atom's letters, a wedge's H - on a bond a little further
  // off than a bare vertex: its letter is ink half a bond high)
  const clash = (p: number, e: number) => {
    const [a, b] = edges[e];
    if (p === a || p === b) return false;
    const near = (labelled?.[p] ? LABEL_ON_BOND : 0.3) * L;
    if (x[p] > Math.max(x[a], x[b]) + near || x[p] < Math.min(x[a], x[b]) - near || y[p] < Math.min(y[a], y[b]) - near || y[p] > Math.max(y[a], y[b]) + near) return false;
    return !(pointToSegment(x[p], y[p], x[a], y[a], x[b], y[b]) >= near) && !(oneSolid(p, a) && oneSolid(p, b));
  };
  const most = Math.max(n, edges.length);
  return { overlap, crossing, clash, number: (kind: number, p: number, q: number) => (kind * most + p) * most + q, most };
}

/**
 * What the places the last drawings of the structure were at fault at (`Structure.faults`) cost where this one is at fault there too, as
 * far as `most`: no more than all its faults cost, whatever else it is at fault at.
 */
function faultsStillThere(at: Pick<Placed, "g" | "s" | "L">, most: number): number {
  const { faults } = at.s;
  if (!faults.size) return 0;
  const of = faultsOf(at);
  let cost = 0;
  for (const k of faults) {
    const q = k % of.most;
    const rest = (k - q) / of.most;
    const p = rest % of.most;
    const kind = (rest - p) / of.most;
    if (kind === OVERLAP ? of.overlap(p, q) : kind === CROSSING ? of.crossing(p, q) : of.clash(p, q)) {
      cost += FAULT_WEIGHTS[kind];
      if (cost >= most) break;
    }
  }
  return cost;
}

/**
 * What a drawing draws over something else: atoms on atoms, bonds across bonds, atoms on bonds (`overlaps`, `crossings`, `clashes`); as
 * soon as those found cost `most`, those found, and no more is looked for. Where they are is kept (`Structure.faults`).
 */
function drawnOver(at: Placed, most: number): { overlaps: number; crossings: number; clashes: number } {
  const { g, s, L } = at;
  const { x, y, edges } = g;
  const n = x.length;
  const { systemOf, insideRings, passedInside, sorted } = s;
  const { overlap, crossing, clash, number } = faultsOf(at);
  const found: number[] = [];
  // (the atoms from left to right, to pass over pairs far apart across -
  // every pair, where a place is not a number)
  const sweep = L > 0 && x.every(Number.isFinite) && y.every(Number.isFinite);
  const byX = (sorted.atoms = sortedBy(sorted.atoms, n, x));
  let overlaps = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n && !(sweep && x[byX[j]] - x[byX[i]] >= L); j++) {
      const a = Math.min(byX[i], byX[j]);
      const b = Math.max(byX[i], byX[j]);
      if (!overlap(a, b)) continue;
      found.push(number(OVERLAP, a, b));
      overlaps++;
    }
  }
  let crossings = 0;
  let clashes = 0;
  const cost = () => faultsCost({ overlaps, crossings, clashes });
  /** Those found, where they are kept for the next drawing. */
  const kept = () => {
    if (s.faults.size + found.length > FAULTS_KEPT) s.faults.clear();
    for (const k of found) s.faults.add(k);
    return { overlaps, crossings, clashes };
  };
  if (cost() >= most) return kept();
  // and in a complex, where crowded ligands meet round their metal, an atom
  // of something else inside a ring of six or fewer drawn flat: hidden in it
  // as much as on an atom (a Cl inside a cyclohexyl). (Not inside a larger
  // ring, where a substituent may be drawn - taxol's
  // eight-membered one; nor a bridge of the ring's own system, which may
  // run across it - artemisinin's; nor what hangs from a ring in
  // perspective, set by it - Cp*'s methyls; nor a stereocentre's drawn H,
  // set by its own rule.)
  for (const { ring: r, system: own } of insideRings) {
    let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const a of r) {
      minX = Math.min(minX, x[a]);
      maxX = Math.max(maxX, x[a]);
      minY = Math.min(minY, y[a]);
      maxY = Math.max(maxY, y[a]);
    }
    // (only the atoms between the ring's left and right, from left to right, where every place is a number)
    let first = 0;
    for (let hi = sweep ? n : 0; first < hi; ) {
      const mid = (first + hi) >> 1;
      if (x[byX[mid]] <= minX) first = mid + 1;
      else hi = mid;
    }
    for (let k = first; k < n; k++) {
      const p = sweep ? byX[k] : k;
      if (sweep && x[p] >= maxX) break;
      if (x[p] <= minX || x[p] >= maxX || y[p] <= minY || y[p] >= maxY || passedInside[p] || systemOf.get(p) === own) continue;
      let inside = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const xi = x[r[i]];
        const yi = y[r[i]];
        const xj = x[r[j]];
        const yj = y[r[j]];
        if (yi > y[p] !== yj > y[p] && x[p] < ((xj - xi) * (y[p] - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) overlaps++;
    }
  }

  if (cost() >= most) return kept();
  // (each bond's box, to pass over pairs far apart without more ado)
  const E = edges.length;
  const lox = new Float64Array(E);
  const hix = new Float64Array(E);
  const loy = new Float64Array(E);
  const hiy = new Float64Array(E);
  edges.forEach(([a, b], e) => {
    lox[e] = Math.min(x[a], x[b]);
    hix[e] = Math.max(x[a], x[b]);
    loy[e] = Math.min(y[a], y[b]);
    hiy[e] = Math.max(y[a], y[b]);
  });
  // (and the bonds by their boxes' left sides: a bond's box reaches no
  // further right than the widest box from its left side)
  const bondsByX = (sorted.bonds = sortedBy(sorted.bonds, E, lox));
  let widest = 0;
  for (let e = 0; e < E; e++) widest = Math.max(widest, hix[e] - lox[e]);
  for (let u = 0; u < E; u++) {
    if (cost() >= most) return kept();
    for (let t = u + 1; t < E && !(sweep && lox[bondsByX[t]] > hix[bondsByX[u]] + TOUCH); t++) {
      const i = Math.min(bondsByX[u], bondsByX[t]);
      const j = Math.max(bondsByX[u], bondsByX[t]);
      if (lox[j] > hix[i] + TOUCH || hix[j] < lox[i] - TOUCH || loy[j] > hiy[i] + TOUCH || hiy[j] < loy[i] - TOUCH) continue;
      if (!crossing(i, j)) continue;
      found.push(number(CROSSING, i, j));
      crossings++;
    }
  }

  const reach = (g.labelled ? LABEL_ON_BOND : 0.3) * L;
  for (let p = 0; p < n; p++) {
    if (cost() >= most) return kept();
    const px = x[p];
    const py = y[p];
    const near = (g.labelled?.[p] ? LABEL_ON_BOND : 0.3) * L;
    // (the first bond whose box can reach the atom, with a bond's length to spare)
    let lo = 0;
    for (let hi = sweep ? E : 0; lo < hi; ) {
      const mid = (lo + hi) >> 1;
      if (lox[bondsByX[mid]] < px - reach - widest - L) lo = mid + 1;
      else hi = mid;
    }
    for (let t = lo; t < E; t++) {
      const e = bondsByX[t];
      if (sweep && px < lox[e] - near) break;
      if (px > hix[e] + near || py < loy[e] - near || py > hiy[e] + near) continue;
      if (!clash(p, e)) continue;
      found.push(number(CLASH, p, e));
      clashes++;
    }
  }
  return kept();
}

/** How near the page's axes, in degrees, a bond of a four-bond stereocentre counts as on one. */
const FOUR_CENTRE_AXIS_DEG = 7.5;

/** What each such bond on an axis costs, in degrees of angle error shared over its four bonds: as much as a bond turned a third of a turn off its place - a branch is not turned onto the axes to make room for a label. */
const FOUR_CENTRE_AXIS_COST = 120;

/** An atom an angle instrument reads, and how far its angle is off, in degrees. */
export type AngleOff = { atom: number; by: number };

/** What an angle instrument reads of a drawing: each atom it reads, how far off, and the largest of those (0 where it reads none). */
export type AnglesOff = { largest: number; atoms: AngleOff[] };

const largestOf = (atoms: readonly AngleOff[]) => atoms.reduce((m, t) => Math.max(m, t.by), 0);

/**
 * How far a drawing bends its trigonal atoms (Brecher 2008, GR-4.1.2): at each atom with three drawn bonds, a double bond among
 * them - an acyl carbon, an alkene's or an imine's carbon - the largest of its three angles' departures from 120 degrees. Not an
 * atom in a ring of eight or fewer, whose angles are its ring's, nor one in a ring drawn in perspective. It reads, and judges
 * nothing: a bend the rules allow shows here too.
 */
export function trigonalBends(g: Geometry): AnglesOff {
  const { x, y } = g;
  const n = x.length;
  const pair = (p: number, q: number) => (p < q ? p * n + q : q * n + p);
  const { neighbours, orderOf, inSmall, ringsAt } = structureOf(g);
  const atoms: AngleOff[] = [];
  for (let a = 0; a < n; a++) {
    const nb = neighbours[a];
    if (nb.length !== 3 || inSmall.has(a) || !nb.some((b) => orderOf.get(pair(a, b)) === 2)) continue;
    if (ringsAt[a].some((r) => seenInDepth(g, r))) continue;
    const dirs = nb.map((b) => ownMath.atan2(y[b] - y[a], x[b] - x[a])).sort((p, q) => p - q);
    const gaps = [dirs[1] - dirs[0], dirs[2] - dirs[1], dirs[0] + TAU - dirs[2]];
    atoms.push({ atom: a, by: Math.max(...gaps.map((t) => Math.abs(deg(t) - 120))) });
  }
  return { largest: largestOf(atoms), atoms };
}

/**
 * A proline's N and alpha carbon with the main chain running through them - a residue's whose N and alpha carbon share a pentagon
 * and no other ring, its N bonded by a peptide bond to the residue before - where the chain's bonds are the only ones out.
 */
function alongChainAtoms(g: Geometry, residues: Residues, { outsideOf, ringsAt }: Pick<Structure, "outsideOf" | "ringsAt">): Set<number> {
  const alongChain = new Set<number>();
  for (const res of residues.values()) {
    const before = residues.get(res.previous);
    if (!before) continue;
    if (ringsAt[res.n].length !== 1 || ringsAt[res.alpha].length !== 1 || ringsAt[res.n][0] !== ringsAt[res.alpha][0]) continue;
    if (ringsAt[res.n][0].length !== 5) continue;
    const out = (v: number) => outsideOf[v].filter((b) => g.elements?.[b] !== "H");
    const [fromN, fromAlpha] = [out(res.n), out(res.alpha)];
    if (fromN.length !== 1 || fromN[0] !== before.carbonyl || fromAlpha.length !== 1 || fromAlpha[0] !== res.carbonyl) continue;
    alongChain.add(res.n).add(res.alpha);
  }
  return alongChain;
}

/**
 * How far a drawing turns a ring atom's bonds out off their line (Brecher 2008, GR-4.2.1; Brecher 2006, ST-1.3.1): at each atom
 * with exactly two ring bonds and one or two drawn bonds out of its rings - a ring C=O's double bond, a bond to another ring among
 * them - the angle between that bond (of two, their mean direction) and the bisector of the larger angle between its two ring
 * bonds. A bond to an H is left out: an H drawn on a ring atom is drawn for its stereocentre, and where it goes is the marks'
 * business, not the bond it stands beside. Not an atom in a ring drawn in perspective, whose bonds out are axial and equatorial. A
 * macrocycle's corner is read so too, its larger angle inside the ring or out; it reads, and judges nothing. Not a proline's N and
 * alpha carbon with a peptide's main chain running through them, each with the chain's bond its one bond out: the chain is laid
 * through them along their ring bond, so those two bonds lie off their bisectors by rule.
 */
export function bisectorMisses(g: Geometry): AnglesOff {
  const { x, y } = g;
  const n = x.length;
  const { ringNeighbours, outsideOf, ringsAt } = structureOf(g);
  const alongChain = alongChainAtoms(g, residuesOfGeometry(g), { outsideOf, ringsAt });
  const atoms: AngleOff[] = [];
  for (let a = 0; a < n; a++) {
    const inside = ringNeighbours[a];
    const outside = outsideOf[a].filter((b) => g.elements?.[b] !== "H");
    if (inside.length !== 2 || outside.length < 1 || outside.length > 2 || alongChain.has(a)) continue;
    if (ringsAt[a].some((r) => seenInDepth(g, r))) continue;
    const unit = (b: number) => {
      const d = ownMath.hypot(x[b] - x[a], y[b] - y[a]) || 1;
      return { x: (x[b] - x[a]) / d, y: (y[b] - y[a]) / d };
    };
    const [p, q] = inside.map(unit);
    const out = outside.map(unit);
    const mx = out.reduce((s, u) => s + u.x, 0);
    const my = out.reduce((s, u) => s + u.y, 0);
    // (two bonds out straight across from each other have no mean direction: not read)
    if (ownMath.hypot(mx, my) < 1e-6) continue;
    // the bisector of the larger angle points away from both ring bonds; where they lie in one line, either side is as large,
    // and the bisector on the side of the bonds out is read
    let bx = -(p.x + q.x);
    let by = -(p.y + q.y);
    if (ownMath.hypot(bx, by) < 1e-6) [bx, by] = mx * -p.y + my * p.x >= 0 ? [-p.y, p.x] : [p.y, -p.x];
    const t = ownMath.atan2(my, mx) - ownMath.atan2(by, bx);
    atoms.push({ atom: a, by: Math.abs(deg(ownMath.atan2(ownMath.sin(t), ownMath.cos(t)))) });
  }
  return { largest: largestOf(atoms), atoms };
}
