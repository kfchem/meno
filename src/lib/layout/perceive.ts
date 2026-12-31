/**
 * What the layout engine needs to know about a molecule before it places
 * anything: who is bonded to whom, the rings, and the ring systems - rings
 * sharing an atom or more, laid out together as one piece.
 */
import type { Cumulated, Tetrahedral } from "./stereo";
import type { LabelSide } from "./names";
import type { FaceHand } from "../chem/perception/faceHands";
import { bridgesToMetal, drawnRoundMetal } from "../chem/perception/elements";
import type { AbbreviationStructure } from "../chem/molecule";
import type { ChemAtom, ChemBond, ChemGraph } from "../chem/perception/graph";
import { factsOf } from "../chem/perception/facts";
import { dinucleotidesOf, nucleosidesOf, ringsDrawnAsSugars, type Dinucleotide, type Nucleoside, type RingDrawnAsSugar, type Sugars } from "../chem/perception/sugars";
import type { Acyls } from "../chem/perception/acyls";
import type { Residues } from "../chem/perception/residues";
import { residuesDrawn } from "./labelledResidues";
import type { Steroid } from "../chem/perception/steroids";
import { ringPairsOf, type RingPair } from "../chem/perception/ringPairs";
import { macrolactonesOf, type Macrolactone } from "../chem/perception/macrolactones";
import { smallestRings } from "../chem/perception/rings";
import { linearMiddle } from "../chem/perception/stereo/runs";
import { ringAxesOf, type RingAxis } from "../chem/perception/ringAxis";

export type { CisTrans } from "../chem/perception/stereo/types";

/** An atom as the layout reads it: the core's atom, and what is an instruction to the layout. */
export type LayoutAtom = ChemAtom & {
  /**
   * Drawn straight through, its two bonds in one line: an end of a double
   * bond whose configuration is not given, its one group kept straight on
   * from it - IUPAC 2006 (Brecher, Pure Appl. Chem. 78, 1897), ST-4.4, the
   * linear depiction of a double bond of unspecified configuration. Taken
   * only by an atom with two bonds.
   */
  linear?: boolean;
  /**
   * A metal with four bonds as the chemist drew it - an upright cross or an X - where Clean-up keeps it so (docs/LAYOUT-2D.md,
   * *At an atom in no ring*): taken over the form Meno would choose.
   */
  fourForm?: "x" | "cross";
  /**
   * An atom standing for the structure a group goes on into - a group laid out alone, the carbon for its bond out: not an end,
   * though bonded to nothing else (a CF3 on it is a group on a skeleton, its trident fanned).
   */
  onward?: true;
  /** How many atoms that structure holds past it (an `onward` atom's): a branch weighs what the whole structure's does (assemble `sidesOf`). */
  beyond?: number;
  /**
   * Whether a long chain runs through this atom with two ends on it (mainChain.ts `endsOnChain`), as the whole structure has it: said
   * of the atoms of a part laid out alone, whose chain goes on past it, and taken over what the part shows of itself.
   */
  longChain?: boolean;
  /**
   * The side its label runs to, where the chemist set it (lib/layout/names `LabelSide`): its H, or its name, put there, and room
   * left for them there.
   */
  labelSide?: LabelSide;
  /** What its label stands for, where that says how the label is written: the R atoms whose numbers it names (lib/chem/rNumbers). */
  behind?: AbbreviationStructure;
  /**
   * A stereocentre whose own H - one of its `hs` - is drawn as an atom whatever shows its configuration: an H something on the page
   * refers to, which the drawing keeps (docs/LAYOUT-2D.md, *An H the page refers to*). Drawn where an H drawn there goes, wedged only
   * where its wedge is the one that shows the centre.
   */
  hydrogenDrawn?: true;
};
export type LayoutBond = ChemBond;
export type LayoutInput = Omit<ChemGraph, "atoms"> & {
  atoms: readonly LayoutAtom[];
  /** Its odd runs of cumulated double bonds set cis or trans (a butatriene's: stereo.ts). */
  cumulated?: readonly Cumulated[];
  /** Which of a metal's donors are across from each other, where that is given (`Arranged`): identity's, not the layout's. */
  arrangements?: readonly Arranged[];
  /** Which face its metal is on of each ring bound face-on whose groups make the two faces unlike, where that is known (chem/perception/faceHands). */
  faces?: readonly FaceHand[];
  /** Its sugars drawn flat, never as chairs (the workspace's style says so, or *Draw flat* asks it): an instruction to the layout. */
  sugarsFlat?: true;
  /** Every ring system drawn flat, its centres marked, never as a solid seen in space (*Perspective* *Flat* asks it, engine `ringsLaidFlat`): an instruction to the layout. */
  ringsFlat?: true;
  /**
   * A large ring gives to the smaller rings on it: closed again with those regular, wherever that takes its atoms off the lattice. Set by
   * the layout itself, for a drawing that has a fault without (engine `layoutInOrder`): an instruction to the layout.
   */
  largeRingGives?: true;
  /**
   * A cage a large ring runs through is drawn, with the small rings joined to it, as it is alone, and the large ring closed round from it
   * (engine `cageAsAlone`). Set by the layout itself, for a drawing with a fault without (engine `givenWay`): an instruction to the layout.
   */
  cageAsAlone?: true;
  /** Whether no cage is laid flat, each drawn as its solid (engine `cageLaidFlat`): set by the layout itself, where a drawing with its cage flat has a fault. */
  cagesAsSolids?: true;
  /**
   * How few of its stereocentres' own H's are drawn as atoms (*Clean up with options*, *Hydrogens*; docs/LAYOUT-2D.md, *Fewer H's, or
   * none*): "fewer", an H only at a ring atom whose every bond is in a ring, every other centre stated by a wedge on a bond out of its
   * rings or on its chain where one reads; "none", no H, a centre whose every bond is in a ring stated by a wedge on a ring bond - an
   * H drawn only where nothing else states its centre. Absent, the H's the layout draws by its own rules. An instruction to the layout.
   */
  stereoHydrogens?: "fewer" | "none";
};

/**
 * Which of a metal's four or six donors are across from each other - a
 * square-planar centre's two pairs, an octahedral centre's three - as read
 * from a drawing or from places in 3D (lib/chem/arrangement): cisplatin and
 * transplatin, fac and mer, are told apart by it (Brecher 2006, ST-2.6,
 * ST-2.11). Each pair by its two donors' atoms; every donor in one pair.
 */
export type Arranged = { metal: number; pairs: readonly (readonly [number, number])[] };

export type RingSystem = {
  /** Its atoms, in no particular order. */
  atoms: number[];
  /** Indices into `Molecule.rings`. */
  rings: number[];
};

export type Molecule = {
  /** The input it was perceived from: what its ranks are the core's of (lib/layout/ranks). */
  input: LayoutInput;
  n: number;
  el: string[];
  hs: number[];
  charge: number[];
  bonds: readonly LayoutBond[];
  neighbours: number[][];
  /** The bond between two atoms, by `key(a, b)`. */
  bondIndex: Map<string, number>;
  rings: number[][];
  /** For each atom, the rings it is in. */
  ringsOf: number[][];
  systems: RingSystem[];
  /** For each atom, its ring system, or -1. */
  systemOf: number[];
  /** Bonds in a ring, by `key`. */
  ringBonds: Set<string>;
  /** Connected pieces (a salt's ions), as atom lists. */
  pieces: number[][];
  /** Each stereocentre's configuration, as given. */
  tetra: Map<number, Tetrahedral>;
  /** Each odd cumulene's cis or trans, as given (`LayoutInput.cumulated`). */
  cumulated?: readonly Cumulated[];
  /** The atoms asked to be drawn straight through (`LayoutAtom.linear`), each with two bonds. */
  straight: Set<number>;
  /** The four-bond metals asked to be drawn as an upright cross or an X (`LayoutAtom.fourForm`). */
  fourForm: Map<number, "x" | "cross">;
  /** The atoms that stand for the structure a group goes on into (`LayoutAtom.onward`). */
  onward: Set<number>;
  /** How many atoms lie past each of those that hold any (`LayoutAtom.beyond`). */
  beyond: Map<number, number>;
  /** Whether a long chain runs through each atom it is said of (`LayoutAtom.longChain`). */
  longChain: Map<number, boolean>;
  /**
   * The rings bound face-on to a metal through all their atoms (η⁵-Cp,
   * η⁶-arene): each one's star - at its centre, a member of its ring
   * system - its ring in order round, and its metal (-1 for none).
   */
  eta: EtaRing[];
  /**
   * The metals in no ring with rings bound face-on, each with them as one
   * system (a sandwich, a half-sandwich): drawn as one, the metal at its
   * middle.
   */
  units: MetalUnit[];
  /**
   * The rings bound to a metal through two C=C of their own (cod's), each
   * drawn as the tub it is (section 7): its ring in order round, its two
   * stars, its metal.
   */
  dienes: DieneRing[];
  /**
   * The pi systems bound to a metal that make no ring - an alkene's C=C,
   * an allyl's three atoms - by their stars: the atom the star is bonded
   * to first (an allyl's middle one), then the rest.
   */
  open?: Map<number, number[]>;
  /**
   * Each atom's neighbours and, for a ring bound face-on and its star, each
   * other: what is moved with an atom - a side of a bond, a branch - goes
   * through a metal to its rings and on.
   */
  linked: number[][];
  /** The sugar units and chains, as the core has them (`Facts.sugars`): asked once, here, and carried. */
  sugars: Sugars;
  /** The rings drawn as a sugar's ring, as the core has them (`ringsDrawnAsSugars`): asked once, here, and carried. */
  sugarRings: readonly RingDrawnAsSugar[];
  /** The nucleosides' furanoses, each with C1', C4', C5' and its base's N, as the core has them (`nucleosidesOf`): asked once, here, and carried. */
  nucleosides: readonly Nucleoside[];
  /** The pairs of those joined 5' to 5' through a diphosphate, as the core has them (`dinucleotidesOf`). */
  dinucleotides: readonly Dinucleotide[];
  /** The acyl carbons and their kinds, as the core has them (`Facts.acyls`): asked once, here, and carried. */
  acyls: Acyls;
  /** The residues of a peptide, as the core has them (`Facts.residues`), a label of an N (NHAc) read as its N (./labelledResidues): asked once, here, and carried. */
  residues: Residues;
  /** The lone six-rings standing on an axis - its ends, the one on top, the ring atom whose group is to its right - as the core has them (`ringAxesOf`). */
  ringAxes: readonly RingAxis[];
  /** The steroid skeletons, each atom at its locant, as the core has them (`Facts.steroids`): asked once, here, and carried. */
  steroids: readonly Steroid[];
  /** The pairs of ring systems on one bond, each the only two of its piece, the principal one first, as the core has them (`ringPairsOf`). */
  ringPairs: readonly RingPair[];
  /** The rings of twelve or more with an ester in them, each numbered from its ester's carbonyl carbon, as the core has them (`macrolactonesOf`). */
  macrolactones: readonly Macrolactone[];
};

/** A ring bound face-on to a metal through all its atoms, as `Molecule.eta` has it. */
export type EtaRing = {
  star: number;
  ring: number[];
  metal: number;
  /** The atoms of its own ring system, and its star. */
  atoms: number[];
  /** The system it is drawn in: its own, or its metal's unit's. */
  system: number;
};

/**
 * A ring of its own (no other ring sharing its atoms) bound to one metal
 * through two of its C=C, each by a star at it: 1,5-cyclooctadiene's, as
 * `Molecule.dienes` has it.
 */
export type DieneRing = {
  metal: number;
  /** The ring, in order round it. */
  ring: number[];
  /** The stars, each with its C=C. */
  stars: { star: number; pi: [number, number] }[];
  /** The ring's atoms and its stars. */
  atoms: number[];
  /** The system it is drawn in: its metal's unit's. */
  system: number;
};

/**
 * A metal and the rings bound face-on to it - or by two C=C each - drawn as
 * one system. Or two metals bridged by two atoms ([Rh(cod)Cl]2's chlorides),
 * their four-membered ring and each one's rings: `metal` the first, `pair`
 * the second and the bridging atoms. Or six metals in contact as an
 * octahedron (Stryker's reagent's Cu6), `cluster` its corners - `metal`
 * the first - and the atoms bridging its edges. Or two metals held by four
 * carboxylates, each O of one on another of the two (Rh2(OAc)4), `lantern`:
 * the second metal, and each carboxylate by its O on `metal`, its C and its
 * O on the second. Or two metals held by two carboxylates so, `twice`: the
 * same of each, and the ring system each metal is in besides (a
 * palladacycle), by its metal.
 */
export type MetalUnit = {
  metal: number;
  eta: EtaRing[];
  dienes: DieneRing[];
  system: number;
  pair?: { metal: number; bridges: [number, number] };
  /** (`up`: which way is up as the cluster is seen, from the metals below its middle to those above - set when it is laid out) */
  cluster?: { metals: number[]; bridges: number[]; up?: { from: number[]; to: number[] } };
  lantern?: { metal: number; held: [number, number, number][] };
  twice?: { metal: number; held: [number, number, number][]; own: Map<number, RingSystem> };
  /**
   * The ring system a metal with a tub is in itself - a chelate's (acac,
   * dppe, bpy) or a diene's bound by two pi systems of its own (nbd) -
   * taken into the unit: laid out flat, as it would be on its own, and set
   * on the metal where its other ligands go.
   */
  chelate?: RingSystem;
};

export const key = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);

export function perceive(input: LayoutInput): Molecule {
  const n = input.atoms.length;
  const neighbours: number[][] = Array.from({ length: n }, () => []);
  const bondIndex = new Map<string, number>();
  const bonds: LayoutBond[] = [...input.bonds];
  const join = (a: number, b: number, i: number) => {
    if (a === b || bondIndex.has(key(a, b))) return;
    neighbours[a].push(b);
    neighbours[b].push(a);
    bondIndex.set(key(a, b), i);
  };
  input.bonds.forEach(({ a, b }, i) => join(a, b, i));
  // A ring of its own bound to a metal by stars at two of its C=C, and by
  // nothing else of its pi systems (cod on Ni, Rh, Ir): drawn as a tub, the
  // stars at those C=C - no bond of theirs into the ring, which would make a
  // ring through the metal of it
  const dienesFound = dieneRings(input, neighbours);
  const ofDiene = new Map(dienesFound.flatMap((d) => d.stars.map((s) => [s.star, s.pi] as const)));
  // A star's pi system: a ring of it (Cp, an arene) is drawn round it, the
  // star a member of the ring's system; any other (an alkene's C=C, an
  // allyl) hangs from it by a bond to one of its atoms - an allyl's middle
  // one, bonded to both the others - as a chain would (`open`)
  const ringOfPi = new Map<number, number[]>();
  const open = new Map<number, number[]>();
  input.atoms.forEach((a, star) => {
    if (!a.pi || a.pi.length < 2 || ofDiene.has(star)) return;
    const cycle = cycleOf(a.pi, neighbours);
    if (cycle) ringOfPi.set(star, cycle);
    else {
      const pi = a.pi;
      const middle = pi.length === 3 ? pi.find((p) => pi.every((q) => q === p || neighbours[p].includes(q))) : undefined;
      const first = middle ?? pi[0];
      open.set(star, [first, ...pi.filter((p) => p !== first)]);
      bonds.push({ a: star, b: first, order: 1 });
      join(star, first, bonds.length - 1);
    }
  });
  // (the rings, and the systems they make, are the core's: lib/chem/perception - this graph being the drawing's own bonds and the star bonds just added)
  const graph = { atoms: input.atoms, bonds };
  const facts = factsOf(graph);
  const rings = facts.rings.map((r) => [...r]);
  const ringsOf = facts.ringsAt.map((r) => [...r]);
  const ringBonds = new Set<string>();
  for (const r of rings) r.forEach((a, i) => ringBonds.add(key(a, r[(i + 1) % r.length])));

  // ring systems: rings sharing an atom, merged
  const systemOf = new Array<number>(n).fill(-1);
  const systems: RingSystem[] = facts.ringSystems.map((sys) => ({ atoms: [...sys.atoms], rings: [...sys.rings] }));
  systems.forEach((s, i) => s.atoms.forEach((a) => (systemOf[a] = i)));
  // each ring bound face-on joined by its star, at its centre
  const eta: EtaRing[] = [];
  for (const [star, ring] of ringOfPi) {
    const system = systemOf[ring[0]];
    if (system < 0 || systemOf[star] >= 0) continue;
    systems[system].atoms.push(star);
    systemOf[star] = system;
    const metal = neighbours[star].find((m) => drawnRoundMetal.has(input.atoms[m].el)) ?? -1;
    eta.push({ star, ring, metal, atoms: systems[system].atoms, system });
  }
  // each ring bound by two C=C, its stars joined to its system
  const dienes: DieneRing[] = [];
  for (const d of dienesFound) {
    const system = systemOf[d.ring[0]];
    if (system < 0 || d.stars.some((s) => systemOf[s.star] >= 0)) continue;
    for (const s of d.stars) {
      systems[system].atoms.push(s.star);
      systemOf[s.star] = system;
    }
    dienes.push({ ...d, atoms: systems[system].atoms, system });
  }
  // and a metal in no ring with its rings bound face-on, or by two C=C:
  // one system; two metals bridged by two atoms, a ring of the four and
  // nothing else, the same with each one's rings
  const units: MetalUnit[] = [];
  systems.forEach((sys, i) => {
    if (sys.rings.length !== 1 || sys.atoms.length !== 4) return;
    const r = rings[sys.rings[0]];
    // (a main-group metal bridged to one - the Tebbe reagent's aluminium -
    // as much as a second of them)
    const metal = (a: number) => drawnRoundMetal.has(input.atoms[a].el) || bridgesToMetal.has(input.atoms[a].el);
    const k = metal(r[0]) && metal(r[2]) ? 0 : 1;
    if (!metal(r[k]) || !metal(r[k + 2]) || metal(r[k + 1]) || metal(r[(k + 3) % 4])) return;
    if (!drawnRoundMetal.has(input.atoms[r[k]].el) && !drawnRoundMetal.has(input.atoms[r[k + 2]].el)) return;
    // (the transition metal first)
    const [m1, m2] = drawnRoundMetal.has(input.atoms[r[k]].el) ? [r[k], r[k + 2]] : [r[k + 2], r[k]];
    const own = eta.filter((e) => e.metal === m1 || e.metal === m2);
    const tubs = dienes.filter((d) => d.metal === m1 || d.metal === m2);
    const parts = [...own, ...tubs];
    const merged = { atoms: [...r, ...parts.flatMap((e) => e.atoms)], rings: [...sys.rings, ...parts.flatMap((e) => systems[e.system].rings)] };
    const index = systems.length;
    systems.push(merged);
    systems[i] = { atoms: [], rings: [] };
    for (const e of parts) {
      systems[e.system] = { atoms: [], rings: [] };
      e.system = index;
    }
    for (const a of merged.atoms) systemOf[a] = index;
    units.push({ metal: m1, eta: own, dienes: tubs, system: index, pair: { metal: m2, bridges: [r[k + 1], r[(k + 3) % 4]] } });
  });
  // two metals and four carboxylates, each on both of them, nothing else in their system
  systems.forEach((sys, i) => {
    if (sys.atoms.length !== 14) return;
    const metals = sys.atoms.filter((a) => drawnRoundMetal.has(input.atoms[a].el));
    if (metals.length !== 2) return;
    const [m1, m2] = metals;
    const held = sys.atoms.flatMap((c): [number, number, number][] => {
      if (input.atoms[c].el !== "C") return [];
      const os = neighbours[c].filter((o) => input.atoms[o].el === "O" && neighbours[o].length === 2);
      const on = (m: number) => os.filter((o) => neighbours[o].includes(m));
      return os.length === 2 && on(m1).length === 1 && on(m2).length === 1 ? [[on(m1)[0], c, on(m2)[0]]] : [];
    });
    if (held.length === 4) units.push({ metal: m1, eta: [], dienes: [], system: i, lantern: { metal: m2, held } });
  });
  // two metals and two carboxylates, each on both of them: a ring of the eight, and outside it one ring system on a metal at most, on
  // that metal alone; or its rings bound face-on, or by two C=C
  systems.forEach((sys, i) => {
    const eight = sys.rings.map((x) => rings[x]).filter((r) => r.length === 8 && r.filter((a) => drawnRoundMetal.has(input.atoms[a].el)).length === 2);
    if (eight.length !== 1) return;
    const r = eight[0];
    const k = r.findIndex((a) => drawnRoundMetal.has(input.atoms[a].el));
    const round = (j: number) => r[(k + j) % 8];
    const is = (j: number, el: string) => input.atoms[round(j)].el === el;
    if (!drawnRoundMetal.has(input.atoms[round(4)].el) || ![1, 3, 5, 7].every((j) => is(j, "O") && neighbours[round(j)].length === 2) || !is(2, "C") || !is(6, "C")) return;
    const rest = new Set(sys.atoms.filter((a) => !r.includes(a)));
    const metals = [round(0), round(4)].sort((p, q) => p - q);
    const own = new Map<number, RingSystem>();
    for (const m of metals) {
      const atoms = [m];
      for (let h = 0; h < atoms.length; h++) for (const b of neighbours[atoms[h]]) if (rest.delete(b)) atoms.push(b);
      if (atoms.length > 1) own.set(m, { atoms, rings: sys.rings.filter((x) => rings[x] !== r && rings[x].every((a) => atoms.includes(a))) });
    }
    // (every other ring on one metal, and none on what a carboxylate carries)
    if (rest.size || [...own.values()].reduce((n, s) => n + s.rings.length, 0) !== sys.rings.length - 1) return;
    // (one ring system on a metal, not two that meet there)
    const inside = new Set(r);
    for (const [m, s] of own) {
      const near = neighbours[m].filter((b) => !inside.has(b) && s.atoms.includes(b));
      if (s.rings.some((x) => rings[x].includes(m) && !near.every((b) => rings[x].includes(b))) || eta.some((e) => e.metal === m) || dienes.some((d) => d.metal === m)) return;
    }
    const held = [[1, 2, 3], [7, 6, 5]].map((at): [number, number, number] => {
      const [p, c, q] = at.map(round);
      return round(0) === metals[0] ? [p, c, q] : [q, c, p];
    });
    const parts = [...eta, ...dienes].filter((e) => metals.includes(e.metal));
    for (const e of parts) {
      sys.atoms.push(...e.atoms);
      sys.rings.push(...systems[e.system].rings);
      systems[e.system] = { atoms: [], rings: [] };
      e.system = i;
      for (const a of e.atoms) systemOf[a] = i;
    }
    units.push({ metal: metals[0], eta: eta.filter((e) => metals.includes(e.metal)), dienes: dienes.filter((d) => metals.includes(d.metal)), system: i, twice: { metal: metals[1], held: held.sort((p, q) => p[1] - q[1]), own } });
  });
  // six metals each in contact with four of the others - an octahedron -
  // and atoms each bridging two of them, nothing else in their system
  systems.forEach((sys, i) => {
    const metals = sys.atoms.filter((a) => drawnRoundMetal.has(input.atoms[a].el));
    if (metals.length !== 6) return;
    const inSys = new Set(sys.atoms);
    const corners = metals.every((m) => neighbours[m].filter((b) => metals.includes(b)).length === 4);
    const bridges = sys.atoms.filter((a) => !metals.includes(a));
    const bridging = bridges.every((b) => neighbours[b].filter((x) => inSys.has(x)).every((x) => metals.includes(x)));
    if (!corners || !bridging) return;
    units.push({ metal: metals[0], eta: [], dienes: [], system: i, cluster: { metals, bridges } });
  });
  // (a metal in a ring of its own with a tub - Rh(cod)(acac) - that ring's
  // system too: the tub's stars are in the tub's system, which only its
  // metal's unit lays out. A ring face-on to a metal in a ring of its own
  // is drawn round its star, the metal outside it, as a group is)
  for (let m = 0; m < n; m++) {
    const own = eta.filter((e) => e.metal === m);
    const tubs = dienes.filter((d) => d.metal === m);
    if ((!own.length && !tubs.length) || !drawnRoundMetal.has(input.atoms[m].el)) continue;
    const at = systemOf[m];
    if (at >= 0 && (!tubs.length || units.some((u) => u.system === at))) continue;
    const chelate = at >= 0 ? systems[at] : undefined;
    const parts = [...own, ...tubs];
    const merged = {
      atoms: [...(chelate?.atoms ?? [m]), ...parts.flatMap((e) => e.atoms)],
      rings: [...(chelate?.rings ?? []), ...parts.flatMap((e) => systems[e.system].rings)],
    };
    const index = systems.length;
    systems.push(merged);
    if (chelate) systems[at] = { atoms: [], rings: [] };
    for (const e of parts) {
      systems[e.system] = { atoms: [], rings: [] };
      e.system = index;
    }
    for (const a of merged.atoms) systemOf[a] = index;
    units.push({ metal: m, eta: own, dienes: tubs, system: index, ...(chelate ? { chelate } : {}) });
  }
  // (the systems a unit took in, emptied, are left out)
  const kept = systems.map((sys, i) => (sys.atoms.length ? i : -1)).filter((i) => i >= 0);
  const renumber = new Map(kept.map((old, i) => [old, i]));
  systems.splice(0, systems.length, ...kept.map((i) => systems[i]));
  for (let a = 0; a < n; a++) if (systemOf[a] >= 0) systemOf[a] = renumber.get(systemOf[a])!;
  for (const e of eta) e.system = renumber.get(e.system)!;
  for (const d of dienes) d.system = renumber.get(d.system)!;
  for (const u of units) u.system = renumber.get(u.system)!;

  const pieces: number[][] = [];
  const seen = new Array<boolean>(n).fill(false);
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const piece = [s];
    seen[s] = true;
    for (let h = 0; h < piece.length; h++) {
      // (a ring bound face-on is the same piece as its star)
      const u = piece[h];
      const near = [
        ...neighbours[u],
        ...(ringOfPi.get(u) ?? []),
        ...eta.filter((e) => e.ring.includes(u)).map((e) => e.star),
        ...(ofDiene.get(u) ?? []),
        ...[...ofDiene].filter(([, pi]) => pi.includes(u)).map(([star]) => star),
      ];
      for (const b of near) {
        if (!seen[b]) {
          seen[b] = true;
          piece.push(b);
        }
      }
    }
    pieces.push(piece);
  }

  const sugarRings = ringsDrawnAsSugars(graph, facts);
  const nucleosides = nucleosidesOf(graph, facts, sugarRings);
  return {
    input,
    n,
    el: input.atoms.map((a) => a.el),
    hs: input.atoms.map((a) => a.hs ?? 0),
    charge: input.atoms.map((a) => a.charge ?? 0),
    bonds,
    neighbours,
    bondIndex,
    rings,
    ringsOf,
    systems,
    systemOf,
    ringBonds,
    pieces,
    sugars: facts.sugars,
    sugarRings,
    nucleosides,
    dinucleotides: dinucleotidesOf(facts, nucleosides),
    acyls: facts.acyls,
    residues: residuesDrawn(graph, facts),
    ringAxes: ringAxesOf(graph, facts),
    steroids: facts.steroids,
    ringPairs: ringPairsOf(graph, facts),
    macrolactones: macrolactonesOf(graph, facts),
    tetra: new Map(
      input.atoms.flatMap((a, i): [number, Tetrahedral][] => (a.tetra ? [[i, a.tetra]] : [])),
    ),
    straight: new Set(input.atoms.flatMap((a, i) => (a.linear && neighbours[i].length === 2 ? [i] : []))),
    fourForm: new Map(input.atoms.flatMap((a, i): [number, "x" | "cross"][] => (a.fourForm && neighbours[i].length === 4 ? [[i, a.fourForm]] : []))),
    onward: new Set(input.atoms.flatMap((a, i) => (a.onward ? [i] : []))),
    beyond: new Map(input.atoms.flatMap((a, i): [number, number][] => (a.onward && a.beyond ? [[i, a.beyond]] : []))),
    longChain: new Map(input.atoms.flatMap((a, i): [number, boolean][] => (a.longChain == null ? [] : [[i, a.longChain]]))),
    ...(input.cumulated?.length ? { cumulated: input.cumulated } : {}),
    eta,
    units,
    dienes,
    open,
    linked: neighbours.map((nb, a) => [
      ...nb,
      ...(ringOfPi.get(a) ?? []),
      ...eta.filter((e) => e.ring.includes(a)).map((e) => e.star),
      ...(ofDiene.get(a) ?? []),
      ...[...ofDiene].filter(([, pi]) => pi.includes(a)).map(([star]) => star),
    ]),
  };
}

/**
 * How long a bond between a metal and a ligand's atom is drawn, in bond
 * lengths: longer, as it is (Pd-P 2.3 Å against C-C 1.5 Å), so that the
 * ligands round a metal have room (docs/LAYOUT-2D.md, section 7).
 */
export const METAL_BOND = 1.4;

/**
 * The rings a drawing binds to a metal atom by atom - a bond from the
 * metal to each of the ring's atoms, as ferrocene or bis(benzene)chromium
 * is drawn by hand, with no haptic bond to draw - each with its metal, its
 * atoms and those bonds (by index). Such a ring is bound face-on and is
 * laid out so, as a haptic bond's ring is (the maintainer, 2026-10-13):
 * laid out as drawn, every bond to the metal a ring of three, it was a
 * tangle.
 */
export function ringsBondedAtomByAtom(input: LayoutInput): { metal: number; ring: number[]; bonds: number[] }[] {
  const toMetal = new Map<number, Map<number, number>>();
  input.bonds.forEach((b, i) => {
    for (const [m, x] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      if (!drawnRoundMetal.has(input.atoms[m]?.el ?? "") || drawnRoundMetal.has(input.atoms[x]?.el ?? "")) continue;
      if (!toMetal.has(m)) toMetal.set(m, new Map());
      toMetal.get(m)!.set(x, i);
    }
  });
  const out: { metal: number; ring: number[]; bonds: number[] }[] = [];
  for (const [metal, around] of toMetal) {
    if (around.size < 3) continue;
    // (the rings among the atoms bonded to it, the metal left out)
    const local = [...around.keys()];
    const at = new Map(local.map((a, k) => [a, k]));
    const edges = input.bonds.flatMap((b): [number, number][] => (at.has(b.a) && at.has(b.b) ? [[at.get(b.a)!, at.get(b.b)!]] : []));
    for (const r of smallestRings(local.length, edges)) {
      if (r.length < 3 || r.length > 8) continue;
      const ring = r.map((k) => local[k]);
      out.push({ metal, ring, bonds: ring.map((a) => around.get(a)!) });
    }
  }
  return out;
}

/**
 * The pi systems a drawing binds to a metal atom by atom, each with its
 * metal, its atoms and the bonds from the metal to them (by index): the
 * rings `ringsBondedAtomByAtom` finds, and a run of three atoms or more
 * bonded to each other in a chain, each bonded to the same metal - an allyl
 * (three), a diene in a ring (four, cyclohexadiene's), the part of a ring
 * the metal is bound to. Each is what one bond to its centre says
 * (eta, the CTfile's multi-centre bond). Two atoms so bonded are left as
 * drawn: a three-membered ring with the metal is also how a
 * metallacyclopropane is drawn.
 */
export function etaBondedAtomByAtom(input: LayoutInput): { metal: number; ring: number[]; bonds: number[] }[] {
  const rings = ringsBondedAtomByAtom(input);
  const out = [...rings];
  const toMetal = new Map<number, Map<number, number>>();
  input.bonds.forEach((b, i) => {
    for (const [m, x] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      // (not an H - a hydride - nor a star already at a pi system's centre)
      const el = input.atoms[x]?.el ?? "";
      if (!drawnRoundMetal.has(input.atoms[m]?.el ?? "") || drawnRoundMetal.has(el) || el === "H" || el === "*") continue;
      if (!toMetal.has(m)) toMetal.set(m, new Map());
      toMetal.get(m)!.set(x, i);
    }
  });
  for (const [metal, around] of toMetal) {
    if (around.size < 3) continue;
    // (the atoms bonded to it that no ring found takes, each run of them bonded together, if it has no ring of its own)
    const taken = new Set(rings.filter((r) => r.metal === metal).flatMap((r) => r.ring));
    const free = [...around.keys()].filter((a) => !taken.has(a)).sort((p, q) => p - q);
    const inFree = new Set(free);
    const next = new Map<number, number[]>(free.map((a) => [a, []]));
    let edges = 0;
    for (const b of input.bonds) {
      if (b.a === b.b || !inFree.has(b.a) || !inFree.has(b.b)) continue;
      next.get(b.a)!.push(b.b);
      next.get(b.b)!.push(b.a);
      edges++;
    }
    if (!edges) continue;
    const seen = new Set<number>();
    for (const start of free) {
      if (seen.has(start)) continue;
      // (in order along it, from an end where it has one)
      const run: number[] = [];
      const todo = [start];
      seen.add(start);
      while (todo.length) {
        const a = todo.shift()!;
        run.push(a);
        for (const n of next.get(a)!) {
          if (seen.has(n)) continue;
          seen.add(n);
          todo.push(n);
        }
      }
      const own = run.reduce((s, a) => s + next.get(a)!.length, 0) / 2;
      if (run.length < 3 || own !== run.length - 1) continue;
      const end = run.find((a) => next.get(a)!.length === 1) ?? run[0];
      const ordered: number[] = [];
      const walked = new Set<number>();
      const walk = (a: number) => {
        walked.add(a);
        ordered.push(a);
        for (const n of next.get(a)!) if (!walked.has(n)) walk(n);
      };
      walk(end);
      out.push({ metal, ring: ordered, bonds: ordered.map((a) => around.get(a)!) });
    }
  }
  return out;
}

/**
 * The C=C a drawing binds to a metal by a bond to each of their two atoms, where one ligand is so bound by two of them or more -
 * norbornadiene's, cod's: each with its metal, its atoms and the two bonds to them (by index), as `etaBondedAtomByAtom` gives a ring's.
 * Only a double bond whose atoms have their four bonds without the metal: so written each is an alkene bound by its face, and no
 * metallacycle, whose carbons have a bond of their own to the metal. One C=C alone so bound is left as drawn, and so are those whose bonds
 * are `taken` already: butadiene's four atoms are one system.
 */
export function dienesBondedAtomByAtom(input: LayoutInput, taken: ReadonlySet<number> = new Set()): { metal: number; ring: number[]; bonds: number[] }[] {
  const { atoms, bonds } = input;
  const at = atoms.map(() => [] as { to: number; bond: number }[]);
  bonds.forEach(({ a, b }, bond) => {
    at[a].push({ to: b, bond });
    at[b].push({ to: a, bond });
  });
  const toMetal = (a: number) => at[a].filter(({ to }) => isMetal(atoms[to].el));
  const full = (a: number) => atoms[a].el === "C" && atoms[a].hs + at[a].reduce((s, { to, bond }) => s + (isMetal(atoms[to].el) ? 0 : (bonds[bond]?.order ?? 1)), 0) === 4;
  const held = bonds.flatMap(({ a, b, order }) => {
    if (order !== 2 || !full(a) || !full(b)) return [];
    const [p, q] = [toMetal(a), toMetal(b)];
    return p.length === 1 && q.length === 1 && p[0].to === q[0].to && !taken.has(p[0].bond) ? [{ metal: p[0].to, ring: [a, b], bonds: [p[0].bond, q[0].bond] }] : [];
  });
  if (held.length < 2) return [];
  // (what each is one ligand with, not through a metal)
  const ligand = (from: number) => {
    const seen = new Set([from]);
    for (const todo = [from]; todo.length; ) {
      for (const { to } of at[todo.pop()!]) {
        if (seen.has(to) || isMetal(atoms[to].el)) continue;
        seen.add(to);
        todo.push(to);
      }
    }
    return seen;
  };
  return held.filter((h) => {
    const own = ligand(h.ring[0]);
    return held.some((o) => o !== h && o.metal === h.metal && own.has(o.ring[0]));
  });
}

/**
 * Whether an atom is a metal's: one ligands are drawn round (docs/LAYOUT-2D.md, section 7) - the core's `drawnRoundMetal`, under the name its
 * importers use. This file asks the core's set itself; the name is handed on for those importers until each asks the core.
 */
export function isMetal(el: string): boolean {
  return drawnRoundMetal.has(el);
}

/**
 * The atoms of a pi system in order round, where they make a ring by
 * their own bonds (Cp, an arene), or null (an alkene's two, an allyl's
 * three).
 */
/**
 * The rings bound to a metal through two C=C of their own, as stars at them
 * (`LayoutAtom.pi`, two atoms each, bonded): rings of their own, sharing no
 * atom with another ring, whose metal has no ring bound face-on.
 */
function dieneRings(input: LayoutInput, neighbours: number[][]): Omit<DieneRing, "atoms" | "system">[] {
  const n = input.atoms.length;
  const edges: [number, number][] = [];
  for (let a = 0; a < n; a++) for (const b of neighbours[a]) if (a < b) edges.push([a, b]);
  const rings = smallestRings(n, edges);
  const count = new Array<number>(n).fill(0);
  for (const r of rings) for (const a of r) count[a]++;
  const own = rings.filter((r) => r.every((a) => count[a] === 1));
  const byKey = new Map<string, Omit<DieneRing, "atoms" | "system">>();
  const faceOn = new Set<number>();
  input.atoms.forEach((a, star) => {
    if (!a.pi || a.pi.length < 2) return;
    const metal = neighbours[star].find((m) => drawnRoundMetal.has(input.atoms[m].el)) ?? -1;
    if (metal < 0) return;
    if (cycleOf(a.pi, neighbours)) return void faceOn.add(metal);
    if (a.pi.length !== 2 || !neighbours[a.pi[0]].includes(a.pi[1])) return;
    const ring = own.find((r) => a.pi!.every((p) => r.includes(p)));
    if (!ring) return;
    const k = `${metal}:${Math.min(...ring)}`;
    const found = byKey.get(k) ?? { metal, ring: cycleOf(ring, neighbours) ?? ring, stars: [] };
    found.stars.push({ star, pi: [a.pi[0], a.pi[1]] });
    byKey.set(k, found);
  });
  return [...byKey.values()].filter((d) => d.stars.length === 2 && !faceOn.has(d.metal));
}

function cycleOf(atoms: readonly number[], neighbours: number[][]): number[] | null {
  if (atoms.length < 3) return null;
  const inside = new Set(atoms);
  const near = (a: number) => neighbours[a].filter((b) => inside.has(b));
  if (atoms.some((a) => near(a).length !== 2)) return null;
  const order = [atoms[0]];
  let prev = -1;
  while (order.length < atoms.length) {
    const at = order[order.length - 1];
    const next = near(at).find((b) => b !== prev && !order.includes(b));
    if (next == null) return null;
    prev = at;
    order.push(next);
  }
  return near(order[order.length - 1]).includes(order[0]) ? order : null;
}

/**
 * Whether an atom is drawn straight through, its two bonds in one line: by a
 * triple bond; as the middle of a run of double bonds - an atom between two
 * that they leave with no lone pair (an allene's middle, a ketene's, CO2's,
 * an azide's N+, O=Si=O's Si), the core's rule (`linearMiddle`), so that
 * SO2's S, SeO2's Se or a sulfur diimide's S, which keep a lone pair, are
 * bent as a chain is; beryllium's two single bonds, which leave it no lone
 * pair either (BeCl2), in no ring; or as asked (`LayoutAtom.linear`).
 */
export function straightThrough(mol: Molecule, a: number): boolean {
  if (mol.neighbours[a].length !== 2) return false;
  if (mol.straight.has(a) || (mol.el[a] === "Be" && !mol.ringsOf[a].length)) return true;
  const orders = mol.neighbours[a].map((v) => orderOf(mol, a, v));
  return orders.includes(3) || linearMiddle({ el: mol.el[a], charge: mol.charge[a] }, orders);
}

/**
 * Whether an atom is the tip of a three-membered ring fused on another ring: in that ring alone, the bond between its two other
 * atoms in another ring too - phorbol's and ingenol's gem-dimethyl carbon. A pair of groups there is drawn 90 degrees apart about
 * the ring's outward bisector, not as the triangle's sides carried on (`TIP_PAIR_HALF`; docs/LAYOUT-2D.md).
 */
export function threeRingTip(mol: Molecule, a: number): boolean {
  if (mol.ringsOf[a].length !== 1) return false;
  const ring = mol.rings[mol.ringsOf[a][0]];
  if (ring.length !== 3) return false;
  const [u, v] = ring.filter((w) => w !== a);
  return mol.ringsOf[u].some((r) => {
    const other = mol.rings[r];
    if (other === ring || !other.includes(v)) return false;
    const i = other.indexOf(u);
    return other[(i + 1) % other.length] === v || other[(i + other.length - 1) % other.length] === v;
  });
}

/** The order of the bond between two atoms, or 0. */
export function orderOf(mol: Molecule, a: number, b: number): number {
  const i = mol.bondIndex.get(key(a, b));
  return i == null ? 0 : mol.bonds[i].order;
}

/** A main-group element's valence electrons, by its group: a square-planar centre's two lone pairs are counted from them. */
const MAIN_GROUP_ELECTRONS: Record<string, number> = {
  B: 3, Al: 3, C: 4, Si: 4, Ge: 4, Sn: 4, N: 5, P: 5, As: 5, Sb: 5, O: 6, S: 6, Se: 6, Te: 6,
  F: 7, Cl: 7, Br: 7, I: 7, At: 7, Kr: 8, Xe: 8, Rn: 8,
};

/**
 * Whether a main-group atom of `el` at `charge` with four single bonds keeps two lone pairs - its valence electrons by its group,
 * less its charge, less the four bonds, leave four: XeF4, ICl4-, BrF4-, square planar (GR-4.1.3 draws XeF4 as the X). SF4's
 * one lone pair, or CCl4's none, is not.
 */
export function twoLonePairsOnFour(el: string, charge: number): boolean {
  const electrons = MAIN_GROUP_ELECTRONS[el];
  return electrons != null && electrons - charge - 4 === 4;
}

/** What a square-planar test reads of a structure, atom by atom (`squarePlanarMetal`): by index. */
export type FourView = {
  el: (i: number) => string;
  charge: (i: number) => number;
  hs: (i: number) => number;
  neighbours: (i: number) => readonly number[];
  order: (a: number, b: number) => number;
};

/**
 * What each of metal `a`'s donors is, as a ligand - not only the atom bonded to the metal but all it carries, reached not through
 * the metal: MeNH2 and EtNH2 told apart, two ends of one chelate alike where the chelate is. Each atom's element, charge, H's and
 * bonds refined round its neighbours until the kinds no longer split (as a canonical ranking does), the bond to the metal said.
 */
export function donorKinds(v: FourView, a: number): string[] {
  const nb = v.neighbours(a);
  const atoms = new Set<number>();
  for (const todo = [...nb]; todo.length; ) {
    const u = todo.pop()!;
    if (atoms.has(u)) continue;
    atoms.add(u);
    for (const w of v.neighbours(u)) if (w !== a && !atoms.has(w)) todo.push(w);
  }
  const list = [...atoms];
  const round = (u: number) => v.neighbours(u).filter((w) => w !== a);
  let label = new Map(list.map((u) => [u, `${v.el(u)}|${v.charge(u)}|${v.hs(u)}|${v.neighbours(u).length}|${nb.includes(u) ? v.order(a, u) : 0}`]));
  let kinds = new Set(label.values()).size;
  for (let k = 0; k < list.length; k++) {
    const next = new Map(list.map((u) => [u, `${label.get(u)}(${round(u).map((w) => `${v.order(u, w)}${label.get(w)}`).sort().join(",")})`]));
    // (each kind a short name again, by the order of the long ones: the same name for the same kind in every donor)
    const names = new Map([...new Set(next.values())].sort().map((t, i) => [t, `k${i}`]));
    label = new Map(list.map((u) => [u, names.get(next.get(u)!)!]));
    const now = new Set(label.values()).size;
    if (now === kinds) break;
    kinds = now;
  }
  return nb.map((d) => label.get(d)!);
}

/** The metals, and the oxidation state in which, a four-coordinate centre is surely square planar (GR-4.1.3). */
const SQUARE_PLANAR: Record<string, number> = { Pt: 2, Pd: 2, Au: 3, Rh: 1, Ir: 1 };

/**
 * A metal with four bonds - bound to no pi system's centre and to no other metal, and no chelate's (two of its donors joined other
 * than through it) - as the drawing makes it: whether it is surely square planar (Pt(II), Pd(II), Au(III), Rh(I), Ir(I), the state
 * counted plainly: a donor whose valence is full without its bond to the metal, and a carbene's carbon, counts nought, one the bond completes one, the
 * metal's own charge added; a state not counted plainly is not sure); whether its four donors are ends; and whether they can be
 * arranged round it in more than one way (two and two, two and one and one, four different - told apart as ligands, `donorKinds`).
 * Null for any other atom.
 */
export function squarePlanarMetal(v: FourView, a: number, valence: (el: string, charge: number) => number | undefined, chelated = false): { sure: boolean; ends: boolean; open: boolean } | null {
  const el = v.el(a);
  const nb = v.neighbours(a);
  if (!drawnRoundMetal.has(el) || nb.length !== 4) return null;
  if (nb.some((d) => v.el(d) === "*" || drawnRoundMetal.has(v.el(d)))) return null;
  const reached = new Set([nb[0]]);
  for (const todo = [nb[0]]; todo.length; ) {
    const u = todo.pop()!;
    for (const w of v.neighbours(u)) {
      if (w === a || reached.has(w)) continue;
      reached.add(w);
      todo.push(w);
    }
  }
  // (a chelate's: none, but where it is asked whether one is surely square planar - its mark, `chelated`)
  if (!chelated && nb.slice(1).some((d) => reached.has(d))) return null;
  const ends = nb.every((d) => v.neighbours(d).length === 1);
  // (the donors told apart as ligands: [Pt(NH2Me)2(NH2Et)2]2+ is two and two, not four alike)
  const kinds = new Map<string, number>();
  for (const k of donorKinds(v, a)) kinds.set(k, (kinds.get(k) ?? 0) + 1);
  const counts = [...kinds.values()].sort((p, q) => q - p);
  const open = !(counts[0] === 4 || (counts[0] === 3 && counts[1] === 1));
  let state = v.charge(a);
  for (const d of nb) {
    // (a carbonyl's C, or an isocyanide's - triple-bonded to an O, or to an N that goes on: a neutral donor, its pair lent, counts
    // nought, though drawn its bonds would have the metal's complete it; a cyanide's, its N bare, counts as drawn)
    const lends = v.el(d) === "C" && v.neighbours(d).some((e) => e !== a && v.order(d, e) === 3 && (v.el(e) === "O" || (v.el(e) === "N" && v.neighbours(e).length > 1)));
    if (lends) continue;
    const full = valence(v.el(d), v.charge(d));
    if (full == null) return { sure: false, ends, open };
    // (a donor that bridges metals - a halide between two - its bonds but the metals' its own: what it lacks shared among them,
    //  each [Pt2Cl4(NH3)2]'s Pt given a half of each of its two Cl bridges, Pt(II))
    const metals = v.neighbours(d).filter((e) => e !== a && drawnRoundMetal.has(v.el(e)));
    const others = v.neighbours(d).filter((e) => e !== a && !metals.includes(e)).reduce((s, e) => s + v.order(d, e), 0) + v.hs(d);
    if (metals.length) {
      if (others < full) state += (full - others) / (metals.length + 1);
      continue;
    }
    // (a carbene's C, drawn on a plain line with two bonds of its own and no H - an N-heterocyclic one's between its N's: its pair lent, nought)
    if (others >= full || (v.el(d) === "C" && v.order(a, d) === 1 && !v.charge(d) && !v.hs(d) && v.neighbours(d).length === 3 && others === 2)) continue;
    if (others + 1 === full) state++;
    else return { sure: false, ends, open };
  }
  return { sure: SQUARE_PLANAR[el] === state, ends, open };
}

/**
 * A metal with six bonds - bound to no pi system's centre and to no other metal - whose donors can be set round an octahedron with
 * other pairs across from each other: [CoCl2(NH3)4]+ cis or trans, CoCl3(NH3)3 fac or mer, [Co(en)2Cl2]+, Co(gly)3. Donors told
 * apart as ligands (`donorKinds`); two of one chelate (joined other than through the metal) never across. Of each way, the
 * pairs across by kind: more than one set of them, and which donors are across is a choice the drawing would state. False where
 * every way gives one set (MA6, MA5B, M(en)3 - its hands are no pairs across), and for any other atom.
 */
export function octahedralOpen(v: FourView, a: number): boolean {
  const nb = v.neighbours(a);
  if (!drawnRoundMetal.has(v.el(a)) || nb.length !== 6) return false;
  if (nb.some((d) => v.el(d) === "*" || drawnRoundMetal.has(v.el(d)))) return false;
  const kind = donorKinds(v, a);
  // (two donors of one chelate: joined other than through the metal, and only those two of its donors in that unit)
  const unit = nb.map(() => -1);
  nb.forEach((d, i) => {
    if (unit[i] >= 0) return;
    unit[i] = i;
    const seen = new Set([d]);
    for (const todo = [d]; todo.length; ) {
      for (const w of v.neighbours(todo.pop()!)) {
        if (w === a || seen.has(w)) continue;
        seen.add(w);
        todo.push(w);
      }
    }
    nb.forEach((e, j) => {
      if (j !== i && seen.has(e)) unit[j] = i;
    });
  });
  const size = (u: number) => unit.filter((x) => x === u).length;
  const twoOf = (i: number, j: number) => unit[i] === unit[j] && size(unit[i]) === 2;
  // (the octahedron's places 0..5, across: 0-1, 2-3, 4-5)
  const across = [1, 0, 3, 2, 5, 4];
  const seen = new Set<string>();
  const place = new Array<number>(6).fill(-1);
  const used = new Array<boolean>(6).fill(false);
  const go = (p: number): void => {
    if (seen.size > 1) return;
    if (p === 6) {
      const pairs = [0, 2, 4].map((q) => [kind[place[q]], kind[place[across[q]]]].sort().join("~")).sort().join(",");
      seen.add(pairs);
      return;
    }
    for (let i = 0; i < 6; i++) {
      if (used[i]) continue;
      // (a chelate's two never across)
      if (p % 2 === 1 && twoOf(i, place[p - 1])) continue;
      used[i] = true;
      place[p] = i;
      go(p + 1);
      used[i] = false;
    }
  };
  go(0);
  return seen.size > 1;
}
