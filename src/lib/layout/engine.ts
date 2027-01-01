/**
 * Meno's own 2D layout: coordinates for a molecule from its graph alone,
 * by the rules in docs/LAYOUT-2D.md.
 *
 * Each ring system is laid out on its own first. Then, for each way of
 * setting the frame square on the lattice, the structure is grown out from
 * it, the free choices tried the other way where that reads better, and the
 * whole measured by the same rules the benchmark uses (metrics.ts); the
 * best is kept. Bonds come out of length 1.
 */
import {
  acrossKept,
  antiKept,
  flip,
  framesFor,
  flippable,
  grow,
  isFourCentre,
  levelChainOf,
  loneBackboneOf,
  ringAminoAcidOf,
  tridentEnds,
  sideAtoms,
  sidesOf,
  stretchSide,
  turnSide,
  heldExits,
  exitLengths,
  type Frame,
  type Grown,
  squareXAt,
} from "./assemble";
import { cellsOf, type Cells } from "./cells";
import { add, angleOf, cross, dist, mirror, mirrorLines, MIRROR_TOL, rad, rotate, segmentsCross, sub, TIE, wrap } from "./geometry";
import { bisectorMisses, hydrogenRunsInto, hydrogensMeet, hydrogenSpot, hydrogenWritten, inkBoxes, INTO_ACROSS, INTO_UP, LABEL_ROOM, labelsCrowding, labelsOnVertices, layoutMetrics, readingsChosen, readingsOpen, SCORE_WEIGHTS, scoreAtLeast, scoreUnder, trigonalBends, type Geometry, type LayoutMetrics } from "./metrics";
import { atomDepth, boxesDepth, isName, namesLaid, segmentMeetsBox, type LabelSide } from "./names";
import { inkAcross, LABEL_CLEARANCE, landingOf, LANDS_WITHIN } from "./labelsRead";
import { isMetal, key, METAL_BOND, orderOf, perceive, threeRingTip, type LayoutInput, type Molecule, type RingSystem } from "./perceive";
import { carbonylWaysOf, drawnAcross, extendRingSystem, isMacrocycle, largeRingHolds, MACROCYCLE, metalHub, misshapen, narrowGap, placeRingSystem, regularize, ringSystemVariants, roundFromSmall } from "./ringSystem";
import { bridgeAcross } from "./bridge";
import { cageFlat, cageRoundRing, onOneSide, offLatticeBy } from "./cageFlat";
import { bridgesInside, insideBridges, insideDepth, insideExits, insideUnits, mainRingIndex, onMainRings, setInside, type BridgeInside, type HeldExit } from "./bridgeInside";
import { askedWay, betterForCarbonyls, carbonylsAsked, mayBeBetter, ringRead, WAYS_TRIED } from "./carbonylsOut";
import { drawnByClass, ringStood } from "./ringClasses";
import { longSideChains, longSideChainsLaid } from "./longSideChain";
import { metalInSquare } from "./metalInSquare";
import { metalOfTetrapyrrole, nsMiddle, tetrapyrroleIn, tetrapyrroleMirrored, tetrapyrroleUpright } from "./tetrapyrrole";
import { inOneForm } from "./oneForm";
import { tetrapyrroleGroups } from "./tetrapyrroleGroups";
import { metal as metalElement } from "../chem/perception/elements";
import { BETWEEN_IONS, setInRow } from "../chem/saltRow";
import { drawnRingSets, keptFlat, keptFlatsFor } from "./ringSets";
import { schlegel, schlegelFaces } from "./schlegel";
import type { RingDrawnAsSugar } from "../chem/perception/sugars";
import { onAglycone, sugarChairs } from "./sugarChairs";
import { chairFaults, chairsPlaced } from "./chairTurns";
import { affineFit, axialOut, cageSides, flatCost, idealPolyhedron, keepsConfigurations, projectCage, solidOf, templateOnBond, tiedViews, type CageView } from "./cage";
import { bridgedRings, cageCore, isCage, solidSized, WHOLE_SOLID_MOST_ATOMS } from "../chem/perception/cages";
import { sharesThreeAtoms } from "../chem/perception/rings";
import { markedInCages } from "../chem/perception/projection/cageMarks";
import { crossedBehind, crossingsDrawn } from "../chem/perception/projection/crossed";
import { formFaults, formsView, LABEL_MARGIN, LABELS_NEAR, planarRingIn, seenFormsView, widerReading, type FormFault, type FormsInfo } from "./cageForms";
import { cageLeavesOpen, distinctFlats, openFlatFaults, solidStatesOpen } from "./openSolid";
import { turnedApart, type JoinedSide, type Seen } from "./joinedCages";
import { ringShape } from "../chem/perception/projection/ringShape";
import { groupDepths as drawnGroupDepths, readStereo, sameConfiguration, type DrawnAtom, type DrawnBond } from "./drawn";
import { hydrogensWhereUnread, wedgesForFlat } from "./wedgesForFlat";
import { axisWedge, placeStereo, type Stereo, type Tetrahedral, type Wedge } from "./stereo";
import { facesKept, facesOf } from "./facesKept";
import { etaSpins, lanternOrder, PAIR_DEPTH, placeEta, placeUnit, twiceOrder, unitVariants } from "./hapto";
import type { Point } from "./geometry";
import { drawingText } from "./sameDrawing";
import { drawnOf, misreadCentres, notAsGiven, turnedDoubleBonds } from "./readBack";
import { atomClasses, byStructure, canonicalRanks } from "./ranks";
import { restored, symmetryOrbits } from "./canonical";
import { greatest, least } from "../chem/lists";
import { angularCarbons, roomAtAngular, steroidsIn, steroidsLaid } from "./steroidFrame";
import { skeletonsIn, skeletonsLaid } from "./skeletonFrame";
import { lactonesCounterclockwise, lactonesIn, lactonesLaid, lactonesLow, type LaidLactone } from "./lactoneFrame";
import { crowdingProlines } from "./prolineRoom";
import { endsAside } from "./endsAside";
import { ringsClearOfChain } from "./ringsClearOfChain";
import { threeChainsLaid } from "./threeChains";
import { firstAndLaid, ringRowsIn, rowsLaid } from "./ringRows";
import { apexFrames, nucleosidesIn, nucleosidesLaid, stackedDinucleotides } from "./nucleosideFrame";
import { openedAt, roomWithin } from "./roomWithin";
import { canonicalSearched, settingCisTrans } from "../chem/perception/symmetry";
import { ringsFusedOn, systemCrossings } from "./cageSeen";
import { cageBlock, cagesOf } from "./cageInRing";
import * as ownMath from "../ownMath";

export type { LayoutInput } from "./perceive";

export type Layout2D = {
  x: number[];
  y: number[];
  /**
   * How near each atom of a cage drawn in perspective is to the viewer
   * (null elsewhere): a bond passing behind another is drawn broken there.
   */
  depth: (number | null)[];
  /**
   * The atoms of a cage drawn as the solid it is: its rings foreshortened,
   * its stereochemistry shown by the drawing itself rather than by wedges.
   */
  solid: boolean[];
  /**
   * Those of its atoms whose configuration a wedge or hashes show instead - on
   * a ring that looks flat (chem/perception/projection/cageMarks), or marked
   * by its forms - where there are any: drawn in perspective with the rest,
   * `solid` false (`inPerspective`).
   */
  marked?: boolean[];
  /**
   * The bonds drawn bold, by their atoms: the near edges of a ring seen in
   * perspective - one bound face-on to a metal, or turned on its bond
   * (section 7).
   */
  bold: [number, number][];
  /**
   * The bonds of a ring in perspective that run from its far half toward
   * the viewer, drawn as wedges: [its narrow, far end; its broad, near one].
   */
  toward: [number, number][];
  /** The bonds between a cluster's metals - contacts, as they are written - drawn dashed. */
  dashed: [number, number][];
  /** The bonds drawn wavy: a sugar's chair's centre left open, and its group on it - [the centre, its group]. */
  wavy?: [number, number][];
  /**
   * Which way each label on an upright bond reads best (`readingsChosen`): "left" where its H written leftward, HO or H2N, runs
   * into fewer atoms, bonds and names than rightward; and each label a bond runs through as the page draws it read the way that
   * leaves fewer (`readClear`), on its row on a side its bonds leave free, "left" or "right" - the page to draw it so
   * (`Atom.reads`). Absent where none does.
   */
  reads?: (LabelSide | undefined)[];
  /** Every ring system asked flat (`LayoutInput.ringsFlat`), and one of them has no flat drawing that reads: why. Not a drawing to be taken. */
  notFlat?: NotFlat;
} & Stereo;

export function layout2D(input: LayoutInput): Layout2D {
  // (a ring system drawn ring by ring in its forms (cageForms) is kept only where the finished drawing has no fault (`ruleFaults`):
  // otherwise the molecule is laid out again without that rule - the drawing it has always had - by the rules, and where they took
  // part by today's choices as well (`laidOutKeepingToday`))
  return layout2DFirst(input) ?? layout2DAfterForms(input, laidOutWithoutForms(input, true), null);
}

/**
 * `input` laid out as `layout2D` lays it out - kept from before, or with its ring systems drawn by their forms where they may be and no
 * fault made so - or null where the forms made a fault and it is laid out again without them (`layout2DAfterForms`), nothing kept.
 * The two layouts without them can then be made at once, each apart from the other (chem/layOut.ts): by the rules, and by today's
 * choices (`laidOutWithoutForms`).
 */
export function layout2DFirst(input: LayoutInput): Layout2D | null {
  // (laid out with its atoms in the molecule's own order, worked out from
  // its structure alone - every tie, every sum taken in that order - and
  // handed back in the order given: the same molecule drawn with its atoms
  // in any order comes out the same. Atoms the order leaves alike are
  // alike in everything the layout reads, so the drawing either way is the
  // same, by symmetry)
  // (and kept: the same input again, a label's group drawn out at each
  // relayout, a drawing read back - however its atoms come - laid out once)
  const given = JSON.stringify(input);
  const asGiven = laidOutAsGiven.get(given);
  if (asGiven) {
    laidOutAsGiven.delete(given);
    laidOutAsGiven.set(given, asGiven);
    return structuredClone(asGiven);
  }
  const { to, own, key } = ownOrder(input);
  let laid = laidOutBefore.get(key);
  if (laid) {
    laidOutBefore.delete(key);
    laidOutBefore.set(key, laid);
    return finished(input, given, laid, to);
  }
  const round = metalInSquare(own, layout2D, (of, out) => labelsNear(of, perceive(of), out, LABEL_CLEARANCE, readingsOf(of, perceive(of), out)));
  if (round) {
    kept(key, round);
    return finished(input, given, round, to);
  }
  const drawn = () => {
    widerReading.could = false;
    const laid = laidOutKeepingToday(own);
    if (formsFault(own, laid)) return null;
    const could = widerReading.could || drawnByForms.has(laid);
    const marked = cagesMarked(own, givenWay(own, laid, { asBefore: laidOutKeepingToday, byRules: laidOutByRules }));
    return could ? byWiderReading(own, marked) : marked;
  };
  const first = drawn();
  if (!first) return null;
  laid = groupsTurnedOff(own, carbonylsLaidOut(own, first, drawn));
  kept(key, laid);
  return finished(input, given, laid, to);
}

/** Whether a drawing with ring systems drawn by their forms has a fault for it (`ruleFaults`). */
function formsFault(own: LayoutInput, laid: Layout2D): boolean {
  const ruled = drawnByForms.get(laid);
  return !!ruled && ruleFaults(own, laid, ruled).length > 0;
}

/** The two ways a molecule is laid out again (`givenWay`): as its drawing was, and by the rules alone. */
type Again = { asBefore: (input: LayoutInput) => Layout2D; byRules: (input: LayoutInput) => Layout2D };

/**
 * A molecule's finished drawing - and where it has a fault, the molecule laid out again another way, that kept only where it takes a
 * fault away and is no worse on anything a reader cannot miss, each count apart (`clearlyBetter`): a cage its large ring runs through
 * drawn as it is alone (`LayoutInput.cageAsAlone`), else the macrocycle giving to its small rings (`givenRing`). A drawing with no fault
 * is kept as it is.
 */
function givenWay(own: LayoutInput, drawn: Layout2D, again: Again): Layout2D {
  if (own.largeRingGives) return drawn;
  const mol = perceive(own);
  if (!mol.systems.some((_, i) => cageBlock(mol, i))) return givenRing(own, mol, drawn, again);
  const seen = faultsSeen(own, mol, drawn);
  if (seen.every((c) => c === 0)) return drawn;
  let caged = again.byRules({ ...own, largeRingGives: true, cageAsAlone: true });
  let left = faultsSeen(own, mol, caged);
  // (its cage laid flat, and the whole drawing with a fault: as its solid, where that has fewer)
  if (left.some((c) => c > 0) && !caged.solid.some(Boolean)) {
    const solid = again.byRules({ ...own, largeRingGives: true, cageAsAlone: true, cagesAsSolids: true });
    const then = faultsSeen(own, mol, solid);
    if (clearlyBetter(then, left)) [caged, left] = [solid, then];
  }
  const kept = !formsFault(own, caged) && clearlyBetter(left, seen);
  // (with no fault left, nothing a macrocycle that gives could better)
  if (kept && left.every((c) => c === 0)) return caged;
  const given = givenRing(own, mol, drawn, again);
  return kept && (given === drawn || clearlyBetter(left, faultsSeen(own, mol, given))) ? caged : given;
}

/** Everything a drawing is judged by where a molecule is laid out another way, each counted apart: `ringFaults` and `readerCounts`. */
function faultsSeen(own: LayoutInput, mol: Molecule, out: Layout2D): number[] {
  return [...ringFaults(own, mol, out), ...readerCounts(own, out)];
}

/** Whether a drawing's counts (`faultsSeen`) are no worse than another's on any, and better on one. */
function clearlyBetter(counts: readonly number[], than: readonly number[]): boolean {
  return counts.every((c, k) => c <= than[k]) && counts.some((c, k) => c < than[k]);
}

/**
 * A molecule's drawing - and where it has a fault a macrocycle may have made round its small rings (`ringFaults`), the molecule laid out
 * again with the macrocycle giving to them (`LayoutInput.largeRingGives`): that kept only where it takes such a fault away and is no
 * worse on anything a reader cannot miss, each count apart. A drawing with no such fault is kept as it is, its macrocycle on the lattice
 * and the small rings fitted to it - a tetrahydrofuran run through at a corner of it 12 degrees out of shape.
 */
function givenRing(own: LayoutInput, mol: Molecule, drawn: Layout2D, again: Again): Layout2D {
  if (!largeRingHolds(mol)) return drawn;
  const faults = ringFaults(own, mol, drawn);
  if (!faults.some((c) => c > 0)) return drawn;
  const giving = again.asBefore({ ...own, largeRingGives: true });
  const then = ringFaults(own, mol, giving);
  const taken = then.every((c, k) => c <= faults[k]) && then.some((c, k) => c < faults[k]);
  if (!taken || formsFault(own, giving)) return drawn;
  const [g, d] = [readerCounts(own, giving), readerCounts(own, drawn)];
  return g.every((c, k) => c <= d[k]) ? giving : drawn;
}

/** A molecule laid out with no ring system drawn by its forms (`laidOutWithoutForms`), in its own order: whether the rules took part. */
export type WithoutForms = { laid: Layout2D; engaged: boolean };

/**
 * `input` laid out, in the molecule's own order, with no ring system drawn by its forms: by the rules (`rulesOn`), or by today's choices
 * alone - as `layout2D` lays it out again where its forms made a fault.
 */
export function laidOutWithoutForms(input: LayoutInput, rulesOn: boolean): WithoutForms {
  return withoutForms(ownOrder(input).own, rulesOn);
}

/** A molecule in its own order laid out with no ring system drawn by its forms (`laidOutWithoutForms`). */
function withoutForms(own: LayoutInput, rulesOn: boolean): WithoutForms {
  const was = { ...rules };
  byForms.on = false;
  rules.on = rulesOn;
  rules.engaged = false;
  try {
    const laid = layoutInOrder(own);
    return { laid, engaged: rules.engaged };
  } finally {
    byForms.on = true;
    rules.on = was.on;
    rules.engaged = was.engaged;
  }
}

/**
 * `input` laid out as `layout2D` lays it out where its ring systems drawn by their forms made a fault (`layout2DFirst`): `fresh` its
 * layout without them by the rules; where the rules took part, by today's choices too - `today`, or laid out here where not given
 * (`laidOutWithoutForms`) - the one that is no worse kept (`laidOutKeepingToday`); and kept for later.
 */
export function layout2DAfterForms(input: LayoutInput, fresh: WithoutForms, today: Layout2D | null): Layout2D {
  const { to, own, key } = ownOrder(input);
  const chosen = (of: LayoutInput, { laid, engaged }: WithoutForms, before: Layout2D | null) => (engaged ? keptOrToday(of, laid, before ?? withoutForms(of, false).laid) : laid);
  const again: Again = {
    asBefore: (giving) => chosen(giving, withoutForms(giving, true), null),
    byRules: (caged) => withoutForms(caged, true).laid,
  };
  const drawn = (first: Layout2D) => byWiderReading(own, cagesMarked(own, givenWay(own, first, again)));
  const laid = groupsTurnedOff(own, carbonylsLaidOut(own, drawn(chosen(own, fresh, today)), () => drawn(chosen(own, withoutForms(own, true), null))));
  kept(key, laid);
  return finished(input, JSON.stringify(input), laid, to);
}

/**
 * A molecule's finished drawing `was` - and where a centre or a double bond of it is not shown as given, or a cage of it is itself at
 * fault (`faultsWritten`; a label in the way alone does not ask for it), the molecule laid out again with its cages' forms read more
 * widely (cageForms `widerReading`; a group turned about its atom to stand clear, a cage in its forms drawn wider: `restOfGroups`,
 * `restWithRoom`): that kept only where no centre and no double bond is less well shown and its faults are fewer. Else `was`, as it is.
 */
function byWiderReading(own: LayoutInput, was: Layout2D): Layout2D {
  if (!readingWider.on) return was;
  const faults = faultsWritten(own, was);
  if (!faults.unread && !faults.skeleton) return was;
  widerReading.on = true;
  try {
    const laid = laidOutKeepingToday(own);
    if (!drawnByForms.has(laid) || formsFault(own, laid)) return was;
    const wide = cagesMarked(own, givenWay(own, laid, { asBefore: laidOutKeepingToday, byRules: laidOutByRules }));
    const then = faultsWritten(own, wide);
    return then.unread <= faults.unread && allOf(then) < allOf(faults) ? wide : was;
  } finally {
    widerReading.on = false;
  }
}

/** How far a group off a cage drawn in space may be turned about its atom to take its label off a bond (`groupsTurnedOff`), in degrees. */
const TURNED_OFF_MOST = 30;

/** How long the bond of a group so turned may be drawn, of its own length: as it is, or where that turns it less a little shorter. */
const TURNED_OFF_LENGTHS = [1, 0.95];

/**
 * A drawing with each group off a cage drawn in space, whose label lies on a bond or on another label as the page writes it, turned about
 * the cage's atom to stand beside it: by the least angle that leaves the room the page keeps round a label (`LABEL_CLEARANCE`) on every
 * side of it; where there is no such place within `TURNED_OFF_MOST`, to where it has the most. The groups behind first. The cage itself
 * stays as it is, to the last digit, and no mark is added: a turn is taken only where every centre reads as before and nothing else that
 * hangs from the cage comes to lie worse (`formFaults`). Not a cage drawn by its forms: its groups were set as it was laid out.
 */
function groupsTurnedOff(own: LayoutInput, laid: Layout2D): Layout2D {
  if (!turningOff.on || !laid.solid.some(Boolean) || drawnByForms.has(laid)) return laid;
  const mol = perceive(own);
  const atoms = own.atoms.map((a, i) => ({ el: a.el, hs: mol.hs[i], charge: mol.charge[i], labelSide: a.labelSide, behind: a.behind }));
  const bonds = own.bonds.map(({ a, b, order }) => ({ a, b, order }));
  const lengths = own.bonds.map(({ a, b }) => ownMath.hypot(laid.x[a] - laid.x[b], laid.y[a] - laid.y[b])).sort((p, q) => p - q);
  const L = lengths[lengths.length >> 1] || 1;
  const reads = asItStands(own, structuredClone(laid)).reads;
  // (each place where a label comes nearer than `within` to a bond or a label, by the labels' atoms and the bond's)
  const landings = (d: Layout2D, within: number): number[][] =>
    [...landingOf(atoms, bonds, (i) => ({ x: d.x[i] / L, y: d.y[i] / L }), { wedges: d.wedges, hydrogens: d.hydrogens.map((h) => ({ on: h.on, at: { x: h.at.x / L, y: h.at.y / L } })) }, reads, within, undefined, within)].map((k) => k.split(/[/~-]/).map((a) => Number(a.replace("H", ""))));
  let on = landings(laid, LANDS_WITHIN);
  if (!on.length) return laid;
  const groups = mol.systems.flatMap((sys) => {
    if (!sys.atoms.every((a) => laid.depth[a] != null) || !sys.atoms.some((a) => laid.solid[a])) return [];
    const inside = new Set(sys.atoms);
    return sys.atoms.flatMap((about) =>
      mol.neighbours[about]
        .filter((x) => !inside.has(x))
        .map((x) => ({ sys, about, beyond: [x, ...sideAtoms(mol, about, x).filter((y) => y !== x)] }))
        .filter((g) => !g.beyond.some((y) => inside.has(y))),
    );
  });
  const faultsOf = (d: Layout2D, sys: RingSystem) => {
    const piece = mol.pieces.find((p) => p.includes(sys.atoms[0]))!;
    return formFaults(mol, piece, atBondLength(mol, piece, new Map(piece.map((a) => [a, { x: d.x[a], y: d.y[a] }]))), sys.atoms, { wedges: d.wedges, depth: d.depth }).faults.length;
  };
  let out = laid;
  for (const g of groups.sort((p, q) => (laid.depth[p.beyond[0]] ?? 0) - (laid.depth[q.beyond[0]] ?? 0) || p.beyond[0] - q.beyond[0])) {
    const mine = new Set(g.beyond);
    const ofIt = (l: number[][]) => l.filter((k) => k.some((a) => mine.has(a)));
    const lands = ofIt(on).length;
    if (!lands) continue;
    const from = out;
    const turned = (deg: number, by: number): Layout2D => {
      const [ox, oy] = [from.x[g.about], from.y[g.about]];
      const [c, s] = [ownMath.cos((deg * Math.PI) / 180), ownMath.sin((deg * Math.PI) / 180)];
      // (the first atom on its bond, the rest carried with it whole)
      const f = { x: from.x[g.beyond[0]] - ox, y: from.y[g.beyond[0]] - oy };
      const at = (px: number, py: number) => ({ x: ox + (px - ox) * c - (py - oy) * s + (by - 1) * (f.x * c - f.y * s), y: oy + (px - ox) * s + (py - oy) * c + (by - 1) * (f.x * s + f.y * c) });
      const place = from.x.map((x, a) => (mine.has(a) ? at(x, from.y[a]) : { x, y: from.y[a] }));
      return { ...from, x: place.map((p) => p.x), y: place.map((p) => p.y), hydrogens: from.hydrogens.map((h) => (mine.has(h.on) ? { ...h, at: { ...h.at, ...at(h.at.x, h.at.y) } } : h)) };
    };
    const [faults, unread] = [faultsOf(from, g.sys), misreadCentres(own, from).length];
    const fits = (d: Layout2D) => faultsOf(d, g.sys) <= faults && misreadCentres(own, d).length <= unread;
    let best: Layout2D | null = null;
    let most = 0;
    search: for (let deg = 1; deg <= TURNED_OFF_MOST; deg++) {
      for (const by of TURNED_OFF_LENGTHS) for (const way of [1, -1]) {
        const d = turned(way * deg, by);
        if (ofIt(landings(d, Math.max(most + 0.01, LANDS_WITHIN))).length || !fits(d)) continue;
        best = d;
        if (!ofIt(landings(d, LABEL_CLEARANCE)).length) break search;
        for (most = Math.max(most + 0.01, LANDS_WITHIN); most + 0.01 < LABEL_CLEARANCE && !ofIt(landings(d, most + 0.01)).length; ) most += 0.01;
      }
    }
    if (!best) continue;
    out = best;
    on = landings(out, LANDS_WITHIN);
  }
  return out;
}

/** All that `faultsWritten` counts. */
const allOf = (f: { unread: number; skeleton: number; labels: number }): number => f.unread + f.skeleton + f.labels;

/** How near two labels' letters may stand, in bond lengths, and still each read alone (`faultsWritten`): as near as a bond may come to one. */
const LABELS_TIGHT = LABEL_CLEARANCE;

/**
 * What a reader cannot miss in a drawing with a cage in space, as the page writes it: the centres and double bonds not shown as given;
 * and the faults - those of a cage's shape with what hangs from it (cageForms `formFaults`, its labels' apart), for a ring system drawn
 * flat that does not lie so without one (`flatAtFault`) with each two of its bonds that cross, neither behind; and the labels', measured
 * as they are written, each read the way it finally is, letter by letter: a bond, or a bond's end, nearer to a label than the room the
 * page keeps round one (`LABEL_CLEARANCE`), or another label as near (`LABELS_TIGHT`). Exported for its test.
 */
export function faultsWritten(own: LayoutInput, laid: Layout2D): { unread: number; skeleton: number; labels: number } {
  const mol = perceive(own);
  const out = asItStands(own, laid);
  const seen = new Set<string>();
  const tight = new Set<string>();
  mol.systems.forEach((sys, i) => {
    const piece = mol.pieces.find((p) => p.includes(sys.atoms[0]))!;
    const pos = new Map(atBondLength(mol, piece, new Map(piece.map((a) => [a, { x: out.x[a], y: out.y[a] }]))));
    const flat = !sys.atoms.some((a) => out.solid[a] || out.marked?.[a]);
    if (flat) {
      const deep = sys.atoms.every((a) => out.depth[a] != null) ? new Map(sys.atoms.map((a) => [a, out.depth[a]!])) : undefined;
      if (!flatAtFault(mol, sys, pos, deep)) return;
      const crossed = crossedInFlat(mol, sys, pos, deep);
      for (const c of crossed.length ? crossed : [`system ${i}`]) seen.add(`flat: ${c}`);
    }
    // (a flat system's hashes are drawn as on any flat ring: how many marks of one show is a cage's question)
    const others = flat ? /^(label|hashes)/ : /^label/;
    for (const f of formFaults(mol, piece, pos, sys.atoms, { wedges: out.wedges, depth: out.depth }).faults) if (!others.test(f.kind)) seen.add(`${f.kind}: ${f.atoms.join(" ")}`);
  });
  const atoms = own.atoms.map((a, i) => ({ el: a.el, hs: mol.hs[i], charge: mol.charge[i], labelSide: a.labelSide, behind: a.behind }));
  const bonds = own.bonds.map(({ a, b, order }) => ({ a, b, order }));
  const lengths = own.bonds.map(({ a, b }) => ownMath.hypot(out.x[a] - out.x[b], out.y[a] - out.y[b])).sort((p, q) => p - q);
  const L = lengths[lengths.length >> 1] || 1;
  const at = (i: number) => ({ x: out.x[i] / L, y: out.y[i] / L });
  const stereo = { wedges: out.wedges, hydrogens: out.hydrogens.map((h) => ({ on: h.on, at: { x: h.at.x / L, y: h.at.y / L } })) };
  // (a label once, however many bonds it is on: two that meet by it are one place too tight)
  for (const k of landingOf(atoms, bonds, at, stereo, out.reads, LABEL_CLEARANCE, undefined, LABELS_TIGHT)) tight.add(k.split("/")[0]);
  return { unread: misreadCentres(own, laid).length + turnedDoubleBonds(own, laid).length, skeleton: seen.size, labels: tight.size };
}

/** A piece's places with its bonds, by their median, one long - as its finished drawing is judged (`ruleFaults`) and shown, its labels that bond's measure. */
function atBondLength(mol: Molecule, piece: readonly number[], pos: ReadonlyMap<number, Point>): ReadonlyMap<number, Point> {
  const lengths: number[] = [];
  for (const a of piece) for (const b of mol.neighbours[a]) {
    const [p, q] = [pos.get(a), pos.get(b)];
    if (a < b && p && q) lengths.push(ownMath.hypot(p.x - q.x, p.y - q.y));
  }
  const L = lengths.sort((p, q) => p - q)[lengths.length >> 1] || 1;
  return new Map([...pos].map(([a, p]) => [a, { x: p.x / L, y: p.y / L }]));
}

/** Places with a ring system's atoms drawn `by` times as far apart sideways, each group moved with the atom of it that it hangs from. */
function widerSideways(mol: Molecule, sysAtoms: readonly number[], pos: ReadonlyMap<number, Point>, by: number): Map<number, Point> {
  const from = new Map<number, number>(sysAtoms.map((a) => [a, a]));
  const todo = [...sysAtoms];
  while (todo.length) {
    const a = todo.pop()!;
    for (const b of mol.neighbours[a]) if (!from.has(b)) {
      from.set(b, from.get(a)!);
      todo.push(b);
    }
  }
  const mid = sysAtoms.reduce((t, a) => t + pos.get(a)!.x, 0) / sysAtoms.length;
  return new Map([...pos].map(([a, p]) => [a, from.has(a) ? { x: p.x + (pos.get(from.get(a)!)!.x - mid) * (by - 1), y: p.y } : p]));
}

/** How near another atom, in bonds, a group turned about its atom to stand clear may come (`restOfGroups`): nearer, it reads as bonded to it. */
const TURNED_CLEAR = 0.75;

/** How much wider sideways a cage in its forms may be drawn where it has a fault left (`restWithRoom`), in steps. */
const WIDER = [1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4];

/**
 * A molecule's finished drawing (`drawn`) - and where most C=O of a large ring that is not a cyclic peptide's point into it, or a
 * double bond of it is turned, the molecule laid out again (`again`) in the outlines found for the ring (ringSystem.ts
 * `carbonylWaysOf`) that can be better, the best first: the first kept whose drawing is (carbonylsOut.ts, the order of what is
 * asked), and that a reader finds no worse (`readerCounts`).
 */
function carbonylsLaidOut(own: LayoutInput, drawn: Layout2D, again: () => Layout2D | null): Layout2D {
  let laid = drawn;
  const mol = perceive(own);
  for (const sys of mol.systems) {
    const asked = carbonylWaysOf(mol, sys);
    if (!asked) continue;
    const { ring } = asked;
    const read = (of: Layout2D) => ringRead(mol, ring, (a) => ({ x: of.x[a], y: of.y[a] }), turnedDoubleBonds(own, of).length);
    const before = read(laid);
    if (!carbonylsAsked(mol, ring, before)) continue;
    const counts = readerCounts(own, laid);
    const ways = asked.ways(before.turned > 0).filter((way) => mayBeBetter(mol, ring, way, before));
    for (const { shape } of ways.slice(0, WAYS_TRIED)) {
      const next = askedWay(ring, shape, again);
      if (!next || !betterForCarbonyls(read(next), before) || readerCounts(own, next).some((c, k) => c > counts[k])) continue;
      laid = next;
      break;
    }
  }
  return laid;
}

/** `input` with its atoms in the molecule's own order (`layout2D`), the double bonds of its aromatic rings in one form (./oneForm): the order, the molecule so, and it written as a key. */
function ownOrder(input: LayoutInput): { to: number[]; own: LayoutInput; key: string } {
  const { to, own } = inOneForm(input);
  return { to, own, key: JSON.stringify(own) };
}

/**
 * A drawing with the centres of its cages that lie on a ring that looks flat given a wedge or hashes on the bond out of the cage, as on
 * any flat ring: the picture shows no side of the ring there (chem/perception/projection/cageMarks). The last step, on the drawing chosen:
 * every place in it, and which drawing it is, as with those centres shown by the solid like the rest. A mark never points against the side
 * the solid has its group on (`marksAgainstSolid`): the H is marked there instead, the group's bond plain - the group's other place is
 * between its two ring bonds, inside the ring - and where the H does not read, the centre stays shown by the solid. Not in a system drawn
 * by its forms, which marks its centres itself (cageForms).
 */
function cagesMarked(input: LayoutInput, laid: Layout2D): Layout2D {
  if (!laid.solid.some(Boolean)) return laid;
  const ruled = drawnByForms.get(laid) ?? [];
  const inForms = new Set(ruled.flatMap((r) => r.atoms));
  const byForms = new Set(ruled.flatMap((r) => r.rule.wedges.map((w) => w.from)));
  const pos = new Map(laid.x.map((x, a) => [a, { x, y: laid.y[a] }]));
  const named = new Set([...markedInCages(input, (a) => pos.get(a)!, (a) => laid.solid[a] && !inForms.has(a))].filter((a) => input.atoms[a].tetra));
  if (!named.size && !byForms.size) return laid;
  const mol = perceive(input);
  const atoms: DrawnAtom[] = input.atoms.map((a, i) => ({ ...pos.get(i)!, el: a.el, hs: mol.hs[i], ...(a.charge ? { charge: a.charge } : {}) }));
  const bonds: DrawnBond[] = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
  let stereo: Stereo = laid;
  while (named.size) {
    const tetra = new Map([...named].map((a) => [a, input.atoms[a].tetra!]));
    const others: Stereo = { wedges: laid.wedges, hydrogens: laid.hydrogens.filter((h) => !named.has(h.on)) };
    const placed = placeStereo(mol, pos, tetra, undefined, { stereo: others });
    stereo = hydrogensWhereUnread(atoms, bonds, tetra, { wedges: [...others.wedges, ...placed.wedges], hydrogens: [...others.hydrogens, ...placed.hydrogens] }, 1);
    const against = marksAgainstSolid(input, mol, laid, named, stereo);
    if (against.size) stereo = hydrogensWhereUnread(atoms, bonds, tetra, stereo, 1, against);
    const still = against.size ? [...marksAgainstSolid(input, mol, laid, named, stereo).keys()] : [];
    if (!still.length) break;
    for (const c of still) named.delete(c);
    stereo = laid;
  }
  // (and those of a chain of sugars set onto its aglycone, laid out - and marked - on its own: sugarChairs `onAglycone`)
  const marked = laid.solid.map((_, a) => named.has(a) || byForms.has(a) || !!laid.marked?.[a]);
  return { ...laid, wedges: stereo.wedges, hydrogens: stereo.hydrogens, solid: laid.solid.map((s, a) => s && !marked[a]), marked };
}

/**
 * Of a drawing's centres `named`, marked as `stereo` has them, those whose mark points against the side of the page the drawing in space
 * puts its end on, as Meno reads a group's place out of a cage (drawn.ts `groupDepths`): each with the atom its mark goes to (-1 its H).
 */
function marksAgainstSolid(input: LayoutInput, mol: Molecule, laid: Layout2D, named: ReadonlySet<number>, stereo: Stereo): Map<number, number> {
  const cages = new Set([...named].map((c) => mol.systemOf[c]));
  const { x, y, depth } = laid;
  const inCage = (i: number) => cages.has(mol.systemOf[i]) && depth[i] != null;
  const atoms: DrawnAtom[] = input.atoms.map((a, i) => ({ x: x[i], y: y[i], el: a.el, hs: mol.hs[i], ...(inCage(i) ? { z: depth[i]!, ...(a.tetra ? { centre: true } : {}) } : {}) }));
  const bonds: DrawnBond[] = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
  const hydrogen = new Map<number, number>();
  for (const { on, at } of stereo.hydrogens) {
    atoms[on] = { ...atoms[on], hs: Math.max(0, atoms[on].hs - 1) };
    hydrogen.set(on, atoms.push({ x: at.x, y: at.y, el: "H", hs: 0 }) - 1);
    bonds.push({ a: on, b: atoms.length - 1, order: 1 });
  }
  const depths = drawnGroupDepths(atoms, bonds);
  const out = new Map<number, number>();
  for (const w of stereo.wedges) {
    if (!named.has(w.from)) continue;
    const z = depths.get(w.to === -1 ? hydrogen.get(w.from)! : w.to);
    if (z != null && (z - depth[w.from]!) * (w.stereo === "up" ? 1 : -1) < -1e-6) out.set(w.from, w.to);
  }
  return out;
}

/** A molecule's drawing in its own order kept for later (`laidOutBefore`). */
function kept(key: string, laid: Layout2D): void {
  laidOutBefore.set(key, laid);
  oldestLetGo(laidOutBefore);
}

/** A molecule's drawing in its own order handed back in the order `input` gives, as it finally stands, and kept for later. */
function finished(input: LayoutInput, given: string, laid: Layout2D, to: number[]): Layout2D {
  const out = asItStands(input, restored(structuredClone(laid), to));
  laidOutAsGiven.set(given, structuredClone(out));
  oldestLetGo(laidOutAsGiven);
  return out;
}

/**
 * A drawing as it finally stands: its axes marked on single bonds of `input`, its chelates opened, its groups on their spokes, and its
 * labels read as `withLabelsRead` reads them.
 */
function asItStands(input: LayoutInput, laid: Layout2D): Layout2D {
  return withLabelsRead(input, chelatesOpened(input, onSpokes(input, axesOnSingle(input, laid))));
}

/**
 * `laid` with the wedge of each axis on a single bond of `input`: laid out with its double bonds in one form (./oneForm), a biaryl's wedge
 * can lie on a ring bond that is a double one as `input` has them, where no wedge can be drawn; it goes on the end's other ring bond.
 */
function axesOnSingle(input: LayoutInput, laid: Layout2D): Layout2D {
  if (!input.axes?.length) return laid;
  const mol = perceive(input);
  const doubled = new Set(laid.wedges.filter((w) => w.to >= 0 && orderOf(mol, w.from, w.to) !== 1));
  if (!doubled.size) return laid;
  const pos = new Map(laid.x.map((x, a) => [a, { x, y: laid.y[a] }]));
  const wedges = laid.wedges.flatMap((w) => {
    const axis = doubled.has(w) ? input.axes!.find((x) => x.atoms.includes(w.from) && !x.atoms.includes(w.to)) : undefined;
    return axis ? (axisWedge(mol, pos, axis) ?? []) : w;
  });
  return { ...laid, wedges };
}

/**
 * `placed`, a whole drawing as it finally stands - `layout2D`'s, or that one folded (foldToward.ts) - with each label on an upright bond
 * read the way it runs into less, and then each label a bond still runs through read the way it runs through fewer; and last a C(=O)NH2
 * or a C(=O)OH that still touches something with its two ends exchanged, a chain's bare end that stops at a label turned aside, and an OH
 * or a methyl turned a little off the label or the bond it still meets (./endsAside), where that clears it.
 */
export function withLabelsRead(input: LayoutInput, placed: Layout2D): Layout2D {
  const mol = perceive(input);
  const read = (at: Layout2D) => {
    const reads = readingsOf(input, mol, at);
    return readClear(input, mol, reads ? { ...at, reads } : at);
  };
  const laid = endsTurned(input, mol, endsExchanged(input, mol, placed, read));
  const faults = (at: Layout2D) => {
    const m = measureDrawing(input, mol, at);
    return [misreadCentres(input, at).length, m.overlaps, m.crossings, m.wrongDoubles, m.clashes, m.crowdedLabels];
  };
  const noWorse = (at: Layout2D, than: Layout2D) => {
    const was = faults(than);
    return faults(at).every((f, i) => f <= was[i] + 1e-9);
  };
  return endsAside(input, laid, (at, by) => labelsNear(input, mol, at, by * LABEL_CLEARANCE, at.reads), noWorse);
}

/** Whether a bridged ring system may be drawn ring by ring in its forms (cageForms): off while a molecule is laid out again without. */
const byForms = { on: true };

/** Whether a cage's forms may be read more widely where its drawing has a fault (`byWiderReading`): off only for tests that compare. */
const readingWider = { on: true };

/** Whether a group off a cage drawn in space is turned to take its label off a bond (`groupsTurnedOff`): off only for tests that compare. */
const turningOff = { on: true };

/** Whether two systems drawn in perspective and joined by a bond are turned apart where they lie over each other (joinedCages): off only for tests that compare. */
const turningApart = { on: true };

/**
 * Whether a one-atom bridge across a ring of five or six, in a system drawn flat with a ring more, is drawn inside the ring it spans
 * (bridgeInside.ts) - off while a molecule is laid out again without, to compare (`layoutInOrder`) - and whether one was.
 */
const inside = { on: true, engaged: false };

/** The drawings with a ring system drawn by its forms in them: each such system's atoms, and what its drawing says. */
const drawnByForms = new WeakMap<Layout2D, readonly { atoms: readonly number[]; rule: FormsInfo }[]>();

/** How each drawing `layoutInOrder` made was laid out: its molecule, its systems' kinds, whether with its bridges inside, and whether its sugars were set on it as chairs after (`glycosideOnChairs`). */
const laidAs = new WeakMap<Layout2D, { mol: Molecule; way: Redo; inside: boolean; onChairs: boolean }>();

/** The molecules laid out last, by the input as given: each drawing, handed out as a copy. */
const laidOutAsGiven = new Map<string, Layout2D>();

/** The molecules laid out last, by the molecule written in its own order: the drawing in that order. */
const laidOutBefore = new Map<string, Layout2D>();

/** How many molecules `layout2D` keeps laid out, the least recently asked for going first. */
const LAID_OUT_KEPT = 64;
/** And how many atoms those may have in all: a drawing is kept with what it was measured by, over 2 kB an atom. The last two are kept whatever they have. */
export const LAID_OUT_ATOMS = 6400;

/** Lets go of the molecules laid out longest ago, past how many are kept and how many atoms they may have (`LAID_OUT_KEPT`, `LAID_OUT_ATOMS`). */
export function oldestLetGo(kept: Map<string, Pick<Layout2D, "x">>): void {
  let atoms = 0;
  for (const laid of kept.values()) atoms += laid.x.length;
  for (const [key, laid] of kept) {
    if (kept.size <= 2 || (kept.size <= LAID_OUT_KEPT && atoms <= LAID_OUT_ATOMS)) break;
    kept.delete(key);
    atoms -= laid.x.length;
  }
}

/**
 * Each six-bond atom laid out as three lines through it (`octahedronUpright`) with its donors back on their spokes: a single donor a
 * little off its spoke - a step after the lines were set gave it room - turned back onto it, with all it carries (Brecher 2006,
 * ST-2.11: a spoke is never off its line). A tetrapyrrole's metal is none of them: a corrole's stands with two of its N six degrees off
 * such lines, and a long bond by a link would be turned onto that. `out` itself, changed.
 */
function onSpokes(input: LayoutInput, out: Layout2D): Layout2D {
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  near.forEach((round, m) => {
    if (round.length !== 6 || out.depth[m] != null || metalOfTetrapyrrole(input)?.metal === m) return;
    const angle = (v: number) => ownMath.atan2(out.y[v] - out.y[m], out.x[v] - out.x[m]);
    // (the spokes as the upright line sets them: one of them straight up - the six, by their index round from straight up)
    const spokeOf = (t: number) => (((Math.round((t - Math.PI / 2) / (Math.PI / 3)) % 6) + 6) % 6);
    const offOf = (t: number) => {
      const spoke = Math.PI / 2 + (Math.PI / 3) * Math.round((t - Math.PI / 2) / (Math.PI / 3));
      return ownMath.atan2(ownMath.sin(spoke - t), ownMath.cos(spoke - t));
    };
    // (laid out as three lines: four donors or more on their spokes already, each on its own; the others turned onto the spokes left -
    // however far a step after the lines were set moved them, an NH2's H given room, say)
    // (laid out as three lines at all: four donors on or by their spokes - a macrocycle's square, its N 15 degrees off them, is none)
    if (round.filter((v) => Math.abs(offOf(angle(v))) <= SPOKES_ON).length < 4) return;
    const onIt = round.filter((v) => Math.abs(offOf(angle(v))) <= SPOKES_SNAP);
    const usedSpokes = new Set(onIt.map((v) => spokeOf(angle(v))));
    if (onIt.length < 4 || usedSpokes.size !== onIt.length) return;
    const freeSpokes = [0, 1, 2, 3, 4, 5].filter((k) => !usedSpokes.has(k));
    const target = new Map<number, number>();
    for (const v of round.filter((w) => !onIt.includes(w)).sort((p, q) => Math.abs(offOf(angle(p))) - Math.abs(offOf(angle(q))))) {
      const a = angle(v);
      const k = freeSpokes.sort((p, q) => Math.abs(ownMath.atan2(ownMath.sin(Math.PI / 2 + (p * Math.PI) / 3 - a), ownMath.cos(Math.PI / 2 + (p * Math.PI) / 3 - a))) - Math.abs(ownMath.atan2(ownMath.sin(Math.PI / 2 + (q * Math.PI) / 3 - a), ownMath.cos(Math.PI / 2 + (q * Math.PI) / 3 - a))))[0];
      if (k == null) return;
      freeSpokes.splice(freeSpokes.indexOf(k), 1);
      target.set(v, Math.PI / 2 + (k * Math.PI) / 3);
    }
    for (const v of round) {
      const a = angle(v);
      const to = target.get(v);
      const off = to == null ? offOf(a) : ownMath.atan2(ownMath.sin(to - a), ownMath.cos(to - a));
      if (Math.abs(off) < 1e-9) continue;
      // (what it carries, reached not through the atom; none where that reaches another of its donors - a chelate's, held by its ring)
      const side = new Set([v]);
      for (const todo = [v]; todo.length; ) {
        for (const w of near[todo.pop()!]) {
          if (w === m || side.has(w)) continue;
          side.add(w);
          todo.push(w);
        }
      }
      if (round.some((w) => w !== v && side.has(w))) continue;
      const [c, sn] = [ownMath.cos(off), ownMath.sin(off)];
      for (const w of side) {
        const [dx, dy] = [out.x[w] - out.x[m], out.y[w] - out.y[m]];
        [out.x[w], out.y[w]] = [out.x[m] + dx * c - dy * sn, out.y[m] + dx * sn + dy * c];
      }
      out.hydrogens = out.hydrogens.map((h) => {
        if (!side.has(h.on)) return h;
        const [dx, dy] = [h.at.x - out.x[m], h.at.y - out.y[m]];
        return { ...h, at: { x: out.x[m] + dx * c - dy * sn, y: out.y[m] + dx * sn + dy * c } };
      });
    }
  });
  return out;
}

/**
 * Each six-bond metal laid out as three lines whose chelates of five atoms - the metal, two donors and two atoms between them in a
 * chain of their own (ethane-1,2-diamine's) - have labelled donors carrying H: those donors moved out along their own spokes to
 * `CHELATE_OPENED` and the two atoms between them set again, each bond of the ring still one long and its angles opened (Brecher
 * 2008, GR-4.3.5: of rings sharing an atom, only the bonds to it lengthened; GR-4.3.7: no further than needed), what each carries
 * moved with it. Next to each other on spokes 60 degrees apart, two such donors stood a bond and a little apart and their H met each
 * other and the metal's label. A ring of other atoms - an aromatic ring's, a carbonyl's - is left as it is. `out` itself, changed.
 */
function chelatesOpened(input: LayoutInput, out: Layout2D): Layout2D {
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const labelled = (v: number) => input.atoms[v].el !== "C" && (input.atoms[v].hs ?? 0) > 0;
  const moveWith = (v: number, ring: Set<number>, dx: number, dy: number) => {
    // (what an atom carries out of the ring, moved as it is)
    const side = new Set([v]);
    for (const todo = [v]; todo.length; ) {
      for (const w of near[todo.pop()!]) {
        if (ring.has(w) || side.has(w)) continue;
        side.add(w);
        todo.push(w);
      }
    }
    for (const w of side) {
      out.x[w] += dx;
      out.y[w] += dy;
    }
    out.hydrogens = out.hydrogens.map((h) => (side.has(h.on) ? { ...h, at: { x: h.at.x + dx, y: h.at.y + dy } } : h));
  };
  near.forEach((round, m) => {
    if (round.length !== 6 || out.depth[m] != null || !isMetal(input.atoms[m].el)) return;
    // (laid out as three lines: its six spokes 60 degrees apart - a macrocycle's metal, its donors square, is left as it is)
    const ways = round.map((v) => ownMath.atan2(out.y[v] - out.y[m], out.x[v] - out.x[m])).sort((p, q) => p - q);
    if (!ways.every((t, i) => Math.abs((i + 1 < 6 ? ways[i + 1] : ways[0] + 2 * Math.PI) - t - Math.PI / 3) <= SPOKES_EVEN)) return;
    for (const d1 of round) {
      for (const d2 of round) {
        if (d2 <= d1 || !labelled(d1) || !labelled(d2)) continue;
        // (a chain d1 - x1 - x2 - d2, x1 and x2 in no other ring and bound to nothing else of the ring)
        const x1 = near[d1].find((v) => v !== m && near[v].some((w) => w !== d1 && near[w].includes(d2) && w !== m));
        if (x1 == null) continue;
        const x2 = near[x1].find((w) => w !== d1 && near[w].includes(d2));
        if (x2 == null || [x1, x2].some((v) => input.atoms[v].el !== "C" || input.bonds.some((b) => (b.a === v || b.b === v) && b.order !== 1))) continue;
        // (what a donor carries stops at the metal's other donors: a tridentate's middle donor carries its other ring's atoms, not the
        //  donor at its far end - that ring is set again in its own turn)
        const ring = new Set([m, d1, x1, x2, d2, ...round]);
        const way = (v: number) => ownMath.atan2(out.y[v] - out.y[m], out.x[v] - out.x[m]);
        const [t1, t2] = [way(d1), way(d2)];
        const reach = (d: number) => ownMath.hypot(out.x[d] - out.x[m], out.y[d] - out.y[m]);
        if (Math.min(reach(d1), reach(d2)) >= CHELATE_OPENED - 1e-9) continue;
        // (the donors out along their own spokes)
        for (const [d, t] of [[d1, t1], [d2, t2]] as const) {
          moveWith(d, ring, out.x[m] + CHELATE_OPENED * ownMath.cos(t) - out.x[d], out.y[m] + CHELATE_OPENED * ownMath.sin(t) - out.y[d]);
        }
        // (the two between them set again: a bond from each donor and one between, away from the metal, the ring as an even trapezoid)
        const [p, q] = [{ x: out.x[d1], y: out.y[d1] }, { x: out.x[d2], y: out.y[d2] }];
        const half = ownMath.hypot(q.x - p.x, q.y - p.y) / 2;
        if (half > 1.5) continue;
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const along = { x: (q.x - p.x) / (2 * half), y: (q.y - p.y) / (2 * half) };
        let outward = { x: -along.y, y: along.x };
        if (outward.x * (mid.x - out.x[m]) + outward.y * (mid.y - out.y[m]) < 0) outward = { x: -outward.x, y: -outward.y };
        // (the two between stand 0.5 either side of the middle across, at the height a bond from each donor reaches)
        const rise = Math.sqrt(Math.max(0, 1 - ownMath.sq(half - 0.5)));
        const at1 = { x: mid.x - 0.5 * along.x + rise * outward.x, y: mid.y - 0.5 * along.y + rise * outward.y };
        const at2 = { x: mid.x + 0.5 * along.x + rise * outward.x, y: mid.y + 0.5 * along.y + rise * outward.y };
        moveWith(x1, ring, at1.x - out.x[x1], at1.y - out.y[x1]);
        moveWith(x2, ring, at2.x - out.x[x2], at2.y - out.y[x2]);
      }
    }
  });
  return out;
}

/**
 * `input` laid out as `layout2D` lays it out with no ring system drawn by its forms (cageForms) - the drawing it has without that rule -
 * nothing kept from earlier layouts and nothing kept for later: for tests that compare the two.
 */
export function layout2DWithoutForms(input: LayoutInput): Layout2D {
  return laidOutWith(byForms, input);
}

/** The same with its cages' forms never read more widely (`byWiderReading`): the drawing that reading is weighed against, for tests that compare. */
export function layout2DWithoutWiderReading(input: LayoutInput): Layout2D {
  return laidOutWith(readingWider, input);
}

/** The same with no group off a cage turned to take its label off a bond (`groupsTurnedOff`), for tests that compare. */
export function layout2DWithoutTurningOff(input: LayoutInput): Layout2D {
  return laidOutWith(turningOff, input);
}

/** `input` laid out as `layout2D` lays it out with a rule off, nothing kept from earlier layouts and nothing kept for later. */
function laidOutWith(off: { on: boolean }, input: LayoutInput): Layout2D {
  const kept = [new Map(laidOutAsGiven), new Map(laidOutBefore)] as const;
  off.on = false;
  forgetLaidOut();
  try {
    return layout2D(input);
  } finally {
    off.on = true;
    forgetLaidOut();
    kept[0].forEach((v, k) => laidOutAsGiven.set(k, v));
    kept[1].forEach((v, k) => laidOutBefore.set(k, v));
  }
}

/**
 * `input` laid out as `layout2D` lays it out with two systems drawn in perspective and joined by a bond never turned apart
 * (joinedCages) - the drawing it had before - nothing kept from earlier layouts and nothing kept for later: for tests that compare the two.
 */
export function layout2DWithoutTurningApart(input: LayoutInput): Layout2D {
  return laidOutWith(turningApart, input);
}

/**
 * `input` laid out as `layout2D` lays it out with no one-atom bridge drawn inside its ring (bridgeInside.ts) - the drawing it had
 * before - nothing kept from earlier layouts and nothing kept for later: for tests that compare the two.
 */
export function layout2DWithoutBridgesInside(input: LayoutInput): Layout2D {
  const kept = [new Map(laidOutAsGiven), new Map(laidOutBefore)] as const;
  inside.on = false;
  forgetLaidOut();
  try {
    return layout2D(input);
  } finally {
    inside.on = true;
    forgetLaidOut();
    kept[0].forEach((v, k) => laidOutAsGiven.set(k, v));
    kept[1].forEach((v, k) => laidOutBefore.set(k, v));
  }
}

/** How many molecules `layout2D` keeps laid out (for tests). */
export const laidOutHeld = (): number => laidOutBefore.size;

/** Forget the molecules `layout2D` keeps laid out (for tests that lay the same molecule out in several orders). */
export function forgetLaidOut(): void {
  laidOutAsGiven.clear();
  laidOutBefore.clear();
}

/**
 * Drawings of a piece best first by `score` - and of two that score the
 * same, the one with more of its macrolides' rings running counterclockwise
 * from their ester (`lactones`: ./lactoneFrame `lactonesCounterclockwise`),
 * then the one that reads left to right as a formula is written: what is
 * not carbon (a label, an acid's O, a metal's halide) further right. Frames
 * the measure cannot part, a chain drawn one way round or the other, went by
 * the order the atoms came in.
 */
function bestFirst(
  mol: Molecule,
  piece: readonly number[],
  lactones: readonly LaidLactone[] = lactonesIn(mol, piece),
): (p: { pos: Grown; score: number }, q: { pos: Grown; score: number }) => number {
  const labels = piece.filter((a) => mol.el[a] !== "C" && mol.el[a] !== "H");
  const rightward = (pos: Grown) => {
    const mean = piece.reduce((s, a) => s + pos.get(a)!.x, 0) / piece.length;
    return labels.reduce((s, a) => s + pos.get(a)!.x - mean, 0);
  };
  // (a drawing and the same turned over top to bottom score alike: of the two, a macrolide's ring running counterclockwise from its
  // ester first - never weighed against the score)
  const counterclockwise = (pos: Grown) => lactonesCounterclockwise(lactones, pos);
  return (p, q) =>
    Math.abs(p.score - q.score) > 1e-9
      ? p.score - q.score
      : (lactones.length ? counterclockwise(q.pos) - counterclockwise(p.pos) : 0) || rightward(q.pos) - rightward(p.pos);
}

/**
 * Whether the choices made where finished drawings are compared go by what
 * a drawing misstates and its faults first (`flawsIn`), a macrocycle
 * bridged across small rings is offered drawn from them (`fromSmallRings`),
 * and two systems drawn in perspective and joined by a bond are turned
 * apart where they lie over each other (`turnedApart`) - and whether any
 * took part in the drawing being made.
 */
const rules = { on: true, engaged: false };

/**
 * What has been worked out in the layout being made (`laidOutKeepingToday`), by input and by a text that says all it goes by: a drawing
 * made by the rules and today's go the same way but for their choices, and what is the same in both is worked out once.
 */
let workedOut: Map<LayoutInput, Map<string, unknown>> | null = null;

/** What `work` gives, or what it gave where the same was worked out before (`workedOut`); null `text`, what is not to be told. */
function workedOutOnce<T>(input: LayoutInput, text: string | null, work: () => T): T {
  if (!workedOut || text === null) return work();
  let of = workedOut.get(input);
  if (!of) workedOut.set(input, (of = new Map()));
  if (!of.has(text)) of.set(text, work());
  return of.get(text) as T;
}

/**
 * `input` laid out by those rules - and, where they took part, by today's
 * choices as well, the drawing they make kept only where it is no worse
 * than today's on anything a reader cannot miss - a centre no longer shown
 * as given, a double bond turned, its faults, a ring's double bond drawn
 * trans in a small ring, each counted apart - and better on one of them. Never a drawing that gains a fault or reads as
 * another molecule for what the rules change (the maintainer, 2026-10-29).
 */
function laidOutKeepingToday(input: LayoutInput): Layout2D {
  const was = { ...rules };
  const before = workedOut;
  rules.on = true;
  rules.engaged = false;
  workedOut = new Map();
  try {
    const fresh = layoutInOrder(input);
    if (!rules.engaged) return fresh;
    rules.on = false;
    return keptOrToday(input, fresh, layoutInOrder(input));
  } finally {
    workedOut = before;
    rules.on = was.on;
    rules.engaged = was.engaged;
  }
}

/** `input` laid out by the rules, today's choices not weighed against them (`laidOutKeepingToday`). */
function laidOutByRules(input: LayoutInput): Layout2D {
  const was = { ...rules };
  rules.on = true;
  try {
    return layoutInOrder(input);
  } finally {
    rules.on = was.on;
    rules.engaged = was.engaged;
  }
}

/** Of `input` laid out by the rules (`fresh`) and by today's choices (`today`), the one kept (`laidOutKeepingToday`). */
function keptOrToday(input: LayoutInput, fresh: Layout2D, today: Layout2D): Layout2D {
  const [f, t] = [readerCounts(input, fresh), readerCounts(input, today)];
  const noWorse = f.every((c, k) => c <= t[k]);
  const better = f.some((c, k) => c < t[k]);
  return noWorse && better ? fresh : today;
}

/**
 * What a reader cannot miss in a drawing, each counted apart, none to be traded for another: a centre not shown as given, a double
 * bond turned, the faults, and last a ring's double bond drawn trans inside a ring of six or fewer, which reads as a ring.
 */
function readerCounts(input: LayoutInput, out: Layout2D): number[] {
  const turned = turnedDoubleBonds(input, out);
  const inRing = turned.filter((t) => / in a \d+-membered ring/.test(t)).length;
  return [misreadCentres(input, out).length, turned.length - inRing, faultsIn(measureLaidOut(input, out)), inRing];
}

/**
 * The faults of a drawing that a macrocycle fitted to the lattice can make round the small rings on it, each counted apart: a centre not
 * shown as given, a double bond turned, atoms on each other, a ring of five or six that has lost its shape (metrics `RING_ANGLE_LOST`),
 * and bonds crossing - not two of one cage (`cagesOf`), which cross each other whatever the macrocycle does.
 */
function ringFaults(input: LayoutInput, mol: Molecule, out: Layout2D): number[] {
  const m = measureDrawing(input, mol, out);
  const cages = m.crossings ? cagesOf(mol) : [];
  const at = (a: number) => ({ x: out.x[a], y: out.y[a] });
  let crossings = 0;
  if (m.crossings) {
    input.bonds.forEach(({ a, b }, i) => {
      for (const { a: c, b: d } of input.bonds.slice(i + 1)) {
        if (a === c || a === d || b === c || b === d || cages.some((cage) => cage.has(key(a, b)) && cage.has(key(c, d)))) continue;
        if (segmentsCross(at(a), at(b), at(c), at(d))) crossings++;
      }
    });
  }
  return [misreadCentres(input, out).length, turnedDoubleBonds(input, out).length, m.overlaps, m.misshapenRings, crossings];
}

/**
 * `input` laid out (`laidInOrder`), and where a one-atom bridge was drawn inside its ring (bridgeInside.ts) laid out again with each
 * such bridge where it was before: the drawing with the bridges inside kept only where it is no worse on anything a reader cannot
 * miss (`readerCounts`), each count apart - never a drawing that gains a fault for the bridge's sake.
 */
function layoutInOrder(input: LayoutInput): Layout2D {
  return input.ringsFlat ? ringsLaidFlat(input) : openCagesFlat(input, laidBridged(input));
}

/** `input` laid out in its own order, its one-atom bridges inside their rings where that is no worse (`layoutInOrder`). */
function laidBridged(input: LayoutInput): Layout2D {
  if (!inside.on) return laidInOrder(input);
  const was = { ...inside };
  inside.engaged = false;
  try {
    const drawn = laidInOrder(input);
    if (!inside.engaged) return drawn;
    inside.on = false;
    const before = laidInOrder(input);
    const [d, b] = [readerCounts(input, drawn), readerCounts(input, before)];
    return d.every((c, k) => c <= b[k]) ? drawn : before;
  } finally {
    inside.on = was.on;
    inside.engaged = was.engaged;
  }
}

/** `input` laid out in its own order, each kind of drawing tried (`layoutInOrder`). */
function laidInOrder(input: LayoutInput): Layout2D {
  // The sugars as chairs where they are drawn so (sugarChairs), and else, or where a chair keeps a label on a label or on a bond
  // (chairTurns), or that drawing has a fault the flat drawing of the same structure has not, or does not read back as the compound:
  // flat, every unit (one kind per structure)
  const asChairs = layoutKinds(input, false);
  if (!asChairs.chairs) {
    if (input.sugarsFlat) return asChairs.out;
    const onChairs = glycosideOnChairs(input, asChairs);
    // (the aglycone kept as drawn: a system on it drawn by its forms is still that drawing's)
    const ruled = drawnByForms.get(asChairs.out);
    if (onChairs && ruled) drawnByForms.set(onChairs, ruled);
    if (onChairs) laidAs.set(onChairs, { ...laidAs.get(asChairs.out)!, onChairs: true });
    return onChairs ?? asChairs.out;
  }
  const flat = layoutKinds(input, true);
  const faults = (k: { out: Layout2D; mol: Molecule }) => faultsIn(measureDrawing(input, k.mol, k.out));
  return faults(asChairs) > faults(flat) ? flat.out : asChairs.out;
}

/**
 * A glycoside drawn with its sugars as chairs on its aglycone (sugarChairs `onAglycone`), `flat` its drawing with them flat: the first of
 * those drawings in which no label lies on a label or on a bond of a chair (chairTurns), nothing lies on anything more than in `flat`,
 * and the compound reads back as given; none where there is no such drawing, and the structure stays as `flat` draws it.
 */
function glycosideOnChairs(input: LayoutInput, flat: { out: Layout2D; mol: Molecule }): Layout2D | null {
  const { mol } = flat;
  const tried = onAglycone(mol, flat.out, layout2D);
  if (!tried.length) return null;
  const was = faultsIn(measureDrawing(input, mol, flat.out));
  const units = mol.sugars.units.map((u) => u.atoms);
  return (
    tried.find(
      (out) =>
        !chairFaults({ x: out.x, y: out.y, el: mol.el, hs: mol.hs, neighbours: mol.neighbours, L: 1, units }).length &&
        faultsIn(measureDrawing(input, mol, out)) <= was &&
        !notAsGiven(input, out).length,
    ) ?? null
  );
}

/** `layoutInOrder`'s drawing with the sugars as chairs where they are drawn so, or flat (`sugarsFlat`): whether any unit is a chair. */
function layoutKinds(input: LayoutInput, sugarsFlat: boolean): { out: Layout2D; mol: Molecule; chairs: boolean } {
  // Drawn, then read back as Meno reads a drawing (drawn.ts): a ring system
  // drawn as a solid whose stereocentres do not read as given - a bond out
  // of it drawn nearer the other of the two ways the solid leaves free than
  // the one it is - is drawn again, first without its view from the other
  // side, then flat. Clean-up never hands back a solid of another molecule.
  //
  // And a ring system drawn as a solid because it lies flat only with a
  // fault - not a cage, which is always drawn so - is kept a solid only
  // where the whole drawing, its substituents and their labels counted,
  // reads at least as well as with it flat: a solid seen from its best side
  // can still crowd what hangs from it (ginkgolide B's OHs).
  // And the other way: one drawn flat with a fault, where a solid would do,
  // is drawn as the solid too, and that kept where it reads better.
  const redo: Redo = { alone: new Set(), flat: new Set(), solid: new Set(), whole: new Set(), sugarsFlat };
  for (;;) {
    const { out, mol, solidToo, wholeToo, chairs, chairFaults, ruled, laidFlat } = laidOut(input, redo);
    // (a unit's chair with a label on a label or on a bond (chairTurns) that its turns cannot clear: every unit flat)
    if (chairFaults > 0) {
      redo.sugarsFlat = true;
      continue;
    }
    // (a system drawn by its forms is never drawn again another way here: its drawing is kept or not as a whole, layout2D)
    // (nor one with its cage drawn as alone in a large ring: kept or not as a whole too, `givenWay`)
    const alone = (i: number) => !!input.cageAsAlone && !!cageBlock(mol, i);
    const wrong = [...misread(input, mol, out)].filter((i) => !redo.flat.has(i) && !ruled.has(i) && !alone(i));
    // (a unit's chair that does not read as given: every unit flat)
    if (wrong.some((i) => chairs.includes(i))) {
      redo.sugarsFlat = true;
      continue;
    }
    if (wrong.length) {
      // (a cage laid flat, as its solid first)
      for (const i of wrong) (laidFlat.has(i) ? redo.solid : redo.alone.has(i) ? redo.flat : redo.alone).add(i);
      continue;
    }
    let best = out;
    let bestScore = drawingScore(input, mol, out);
    // (and how `best` was laid out)
    let way = redo;
    const chosen = mol.systems.flatMap((sys, i) => (!redo.flat.has(i) && !chairs.includes(i) && !ruled.has(i) && !alone(i) && !drawnAsCage(mol, sys) && out.solid.some((s, a) => s && mol.systemOf[a] === i) ? [i] : []));
    if (chosen.length) {
      const again: Redo = { ...redo, flat: new Set([...redo.flat, ...chosen]) };
      const flat = laidOut(input, again);
      const score = drawingScore(input, mol, flat.out);
      if (score < bestScore - 1e-9) [best, bestScore, way] = [flat.out, score, again];
    }
    // (only where the flat drawing has a fault a reader cannot miss - an
    // atom on another, bonds crossing: a solid reads better than that, but
    // not than a clean flat drawing, however the measure has them)
    const solids = solidToo.filter((i) => !redo.flat.has(i));
    if (solids.length && drawingFaults(input, mol, best) > 0) {
      const again: Redo = { ...redo, solid: new Set(solids) };
      const solid = laidOut(input, again);
      const score = drawingScore(input, mol, solid.out);
      if (!misread(input, solid.mol, solid.out).size && score < bestScore - 1e-9) [best, bestScore, way] = [solid.out, score, again];
      wholeToo.push(...solid.wholeToo.filter((i) => !wholeToo.includes(i)));
    }
    // And a cage with rings fused to it drawn as one whole solid, where its
    // core was drawn in perspective with those rings flat onto it, or the
    // system flat: which reads better goes by the whole drawing, not by the
    // system's own measure - scopolamine's epoxide flat onto its tropane
    // crowded the ester hung from it.
    // (and so too a system drawn flat because its cage in perspective, the
    // rest flat onto it, did not read as given: its whole solid is another
    // drawing, read back on its own - aconitine's second cage laid flat
    // onto its first turned a junction, its whole solid did not)
    const wholes = [...wholeToo.filter((i) => !redo.flat.has(i)), ...[...redo.flat].filter((i) => redo.alone.has(i))];
    if (wholes.length) {
      const flat = new Set([...redo.flat].filter((i) => !wholes.includes(i)));
      const again: Redo = { ...redo, flat, solid: new Set([...redo.solid, ...wholes]), whole: new Set(wholes) };
      const whole = laidOut(input, again);
      const score = drawingScore(input, mol, whole.out);
      if (!misread(input, whole.mol, whole.out).size && score < bestScore - 1e-9) [best, bestScore, way] = [whole.out, score, again];
    }
    [best, way] = solidsOpened(input, mol, best, way, (i) => chairs.includes(i) || alone(i));
    laidAs.set(best, { mol, way, inside: inside.on, onChairs: false });
    return { out: best, mol, chairs: chairs.length > 0 };
  }
}

/**
 * `input` with every ring system laid flat (`LayoutInput.ringsFlat`): drawn as it is without that, and each system seen in space there - a
 * solid, or its forms - laid flat instead, of its flat drawings (`flatOffers`) the one whose finished drawing reads best (`flatRead`),
 * one system after another. What is flat already stays as it is, and so do a sugar's chairs (`sugarsFlat`). Where the best of them does
 * not read as a flat drawing has to, the drawing says why (`Layout2D.notFlat`): it is not to be taken.
 */
function ringsLaidFlat(input: LayoutInput): Layout2D {
  const { ringsFlat: _asked, ...usual } = input;
  const drawn = laidBridged(usual);
  return systemsLaidFlat(input, drawn, inSpaceIn(drawn));
}

/**
 * `drawn` with each lone cage in it, or one with an epoxide on it, that leaves a stereocentre open laid flat, its open centres plain and its given ones marked: in space it
 * would show one configuration of them (openSolid.ts `cageLeavesOpen`). And with each such cage drawn flat already for its open centres
 * (`solidStatesOpen`) that has something lying on something else there - scopolamine's N-methyl on the carbon across its ring - laid flat
 * another way, where one has less. `drawn` itself where there is none, or no flat drawing that reads.
 */
function openCagesFlat(input: LayoutInput, drawn: Layout2D): Layout2D {
  const mol = laidAs.get(drawn)?.mol;
  if (!mol) return drawn;
  const seen = (own: Molecule, sys: RingSystem) => (drawnAsCage(own, sys) || loneCageWithThrees(own, sys)) && sys.atoms.some((a) => drawn.solid[a]) && cageLeavesOpen(own, sys);
  const covered = (own: Molecule, sys: RingSystem, out: Layout2D) => flatRead(input, own, sys, out)[2];
  let out = drawn;
  if (mol.systems.some((sys) => seen(mol, sys))) {
    const flat = systemsLaidFlat({ ...input, ringsFlat: true }, drawn, seen);
    if (!flat.notFlat) out = flat;
  }
  if (out === drawn) {
    const on = mol.systems.filter((sys) => loneCageWithThrees(mol, sys) && !sys.atoms.some((a) => drawn.solid[a]) && solidStatesOpen(mol, sys) && covered(mol, sys, drawn));
    if (on.length) {
      const flat = systemsLaidFlat({ ...input, ringsFlat: true }, drawn, (_, sys) => on.some((s) => s.atoms[0] === sys.atoms[0]));
      if (!flat.notFlat && on.every((sys) => covered(mol, sys, flat) < covered(mol, sys, drawn))) out = flat;
    }
  }
  return out;
}

/** Whether a ring system was drawn in space in `drawn`: as a solid, or by its forms. */
const inSpaceIn = (drawn: Layout2D) => {
  const formed = new Set((drawnByForms.get(drawn) ?? []).flatMap((r) => r.atoms));
  return (_: Molecule, sys: RingSystem) => sys.atoms.some((a) => drawn.solid[a] || formed.has(a));
};

/** `drawn`, the drawing of `input` without its `ringsFlat`, with each ring system that `which` takes laid flat, those seen in space or others (`ringsLaidFlat`). */
function systemsLaidFlat(input: LayoutInput, drawn: Layout2D, which: (mol: Molecule, sys: RingSystem) => boolean): Layout2D {
  const { ringsFlat: _asked, ...usual } = input;
  const { mol, way, inside: within, onChairs } = laidAs.get(drawn)!;
  const asked = mol.systems.flatMap((sys, i) => (sys.rings.length > 1 && which(mol, sys) ? [i] : []));
  if (!asked.length) return drawn;
  const unshown = unread(usual, drawn);
  const was = inside.on;
  inside.on = within;
  try {
    const flat = perceive(input);
    const opened = new Map(way.opened);
    let best: LaidOut | null = null;
    let notFlat: NotFlat | undefined;
    for (const i of asked) {
      let least: number[] | null = null;
      let taken: SystemLayout | null = null;
      for (const laid of flatOffers(flat, i)) {
        const next = laidOut(usual, { ...way, opened: new Map([...opened, [i, laid]]), asked: true });
        const read = flatRead(usual, next.mol, next.mol.systems[i], next.out);
        if (!least || lessRead(read, least)) [best, least, taken] = [next, read, laid];
      }
      opened.set(i, taken!);
      notFlat ??= whyNotFlat(least!, unshown);
    }
    const out = (onChairs && glycosideOnChairs(usual, best!)) || best!.out;
    return notFlat ? { ...out, notFlat } : out;
  } finally {
    inside.on = was;
  }
}

/**
 * Every flat drawing of a molecule's ring system: with a one-atom bridge inside its ring where it has one (bridgeInside.ts), and without
 * (`openFlat`); and its one cage laid flat, its bridges inside its outline (cageFlat.ts).
 */
function flatOffers(mol: Molecule, i: number): SystemLayout[] {
  const all = () => {
    const { flats, ...laid } = openFlat(mol, mol.systems[i]);
    return (flats ?? [laid.pos]).map((pos) => ({ ...laid, pos }));
  };
  const was = inside.on;
  try {
    inside.on = true;
    // (not of a carbon: the wide ends of two wedges meet there at no letter, and run into one shape)
    const heads = bridgesInside(mol, mol.systems[i]).flatMap((u) => (mol.el[u.bridge] === "C" ? [] : [u.heads]));
    const within = all().map((laid) => ({ ...laid, heads }));
    inside.on = false;
    const cage = cageFlat(mol, mol.systems[i]);
    return [...within, ...all(), ...(cage ? [{ pos: cage.pos, depth: cage.depth, marks: cage.marks, ...(cage.facing ? { facing: cage.facing } : {}) }] : [])];
  } finally {
    inside.on = was;
  }
}

/** Why a ring system cannot be drawn flat (`Layout2D.notFlat`): a centre no mark shows as given; bonds of its rings that cross with nothing to say which is in front; a group, an atom or a label on something not its own. */
export type NotFlat = "unshown" | "crossed" | "covered";

/**
 * How a finished drawing with a ring system laid flat reads, worst first: centres and double bonds that do not read as given; bonds of the
 * system that cross with nothing to say which is in front (`crossedUnbroken`); an atom, a label or a group's bond of the system on
 * something not its own, or any other two bonds of the drawing that cross so (`acrossUnbroken`); labels too near each other; bonds that cross, the one behind broken there; and the drawing's score.
 */
function flatRead(input: LayoutInput, mol: Molecule, sys: RingSystem, out: Layout2D): number[] {
  const { faults, crossings } = faultsWith(mol, sys, out);
  const own = new Set(sys.atoms);
  // (a label on a bond by its letters where the page sets them: `lettersOnBonds`)
  const here = faults.filter((f) => f.atoms.some((a) => own.has(a)) && !(f.atoms.length === 3 && f.kind.startsWith("label on a")));
  const near = here.filter((f) => f.kind === LABELS_NEAR).length;
  return [unread(input, out), crossedUnbroken(mol, sys, out), here.length - near + lettersOnBonds(input, mol, out, own) + acrossUnbroken(input, mol, out), near, crossings, drawingScore(input, mol, out)];
}

/**
 * How many times a label's letters lie on a bond not its own in a finished drawing, a ring system's atom (`own`) at one or the other, a
 * margin round the letters: the symbol, and the H where the page sets it - beside the symbol, or over or under it between bonds on
 * both sides (names `hydrogenSpot`). (`formFaults` has every H beside its symbol.)
 */
function lettersOnBonds(input: LayoutInput, mol: Molecule, out: Layout2D, own: ReadonlySet<number>): number {
  const from = (a: number, b: number) => ({ x: out.x[b] - out.x[a], y: out.y[b] - out.y[a] });
  let on = 0;
  mol.el.forEach((el, a) => {
    if (el === "C" || isName(el)) return;
    const drawn = out.hydrogens.filter((h) => h.on === a).map((h) => ({ x: h.at.x - out.x[a], y: h.at.y - out.y[a] }));
    const ways = [...mol.neighbours[a].map((b) => from(a, b)), ...drawn].map((v) => {
      const l = ownMath.hypot(v.x, v.y) || 1;
      return { x: v.x / l, y: v.y / l };
    });
    const boxes = inkBoxes(el, mol.hs[a], ways, input.atoms[a].labelSide);
    for (const { a: p, b: q } of input.bonds) {
      if (p === a || q === a || ![a, p, q].some((b) => own.has(b))) continue;
      const m = LABEL_MARGIN;
      if (boxes.some((b) => segmentMeetsBox(from(a, p), from(a, q), { x0: b.x0 - m, x1: b.x1 + m, y0: b.y0 - m, y1: b.y1 + m }))) on++;
    }
  });
  return on;
}

/** How many centres and double bonds of a finished drawing do not read as given. */
const unread = (input: LayoutInput, out: Layout2D) => misreadCentres(input, out).length + turnedDoubleBonds(input, out).length;

/** Why a flat drawing with these counts (`flatRead`) is not to be taken, none where it is: by the first of them that a flat drawing has none of - `before`, what the drawing as it was did not show either. */
export function whyNotFlat([unshown, crossed, covered]: readonly number[], before: number): NotFlat | undefined {
  return unshown > before ? "unshown" : crossed ? "crossed" : covered ? "covered" : undefined;
}

/** How many bonds of a ring system cross each other in a finished drawing with nothing to say which is in front: no depth that parts them, so no break. */
function crossedUnbroken(mol: Molecule, sys: RingSystem, out: Layout2D): number {
  const at = (a: number) => ({ x: out.x[a], y: out.y[a] });
  const height = ([a, b]: readonly number[]) => (out.depth[a] ?? 0) + (out.depth[b] ?? 0);
  const own = new Set(sys.atoms);
  const bonds = sys.atoms.flatMap((a) => mol.neighbours[a].filter((b) => a < b && own.has(b) && mol.ringBonds.has(key(a, b))).map((b) => [a, b]));
  const cross = (p: readonly number[], q: readonly number[]) => !p.some((a) => q.includes(a)) && height(p) === height(q) && segmentsCross(at(p[0]), at(p[1]), at(q[0]), at(q[1]));
  return bonds.reduce((n, p, i) => n + bonds.slice(i + 1).filter((q) => cross(p, q)).length, 0);
}

/**
 * How many times two bonds of a finished drawing cross with no break in either, other than two of one ring system (`crossedUnbroken`): a
 * group's bond or a drawn H's over a ring bond, or over another's. Which is in front is said as the page says it, in turn: by the depth of
 * the four atoms, a group's worked out from the ring's (chem/layout2d `passesBehind`), and by the configuration, where one of them has none
 * (engineLayout `gapsOf`) - camphor's methyls and albiflorin's sugar have a break, tiotropium's methyls none.
 */
function acrossUnbroken(input: LayoutInput, mol: Molecule, out: Layout2D): number {
  const { atoms, bonds } = drawnOf(input, out);
  const own = input.bonds.length; // (after them the drawn H's: `drawnOf`)
  const ofOneSystem = (k: number) => (k < own && mol.systemOf[bonds[k].a] === mol.systemOf[bonds[k].b] ? mol.systemOf[bonds[k].a] : -1);
  // (a bond to a pi system's centre goes into its ring, over no edge of it)
  const intoRing = (k: number) => k < own && [bonds[k].a, bonds[k].b].some((a) => input.atoms[a].pi?.length);
  const crossed = crossingsDrawn(bonds, atoms).filter(({ p, q }) => !(ofOneSystem(p) >= 0 && ofOneSystem(p) === ofOneSystem(q)) && !intoRing(p) && !intoRing(q));
  if (!crossed.length) return 0;
  const worked = drawnGroupDepths(atoms, bonds);
  /** How near a bond is where it is crossed, `t` along it; none where an end has no depth. */
  const depthAt = (k: number, t: number) => {
    const [from, to] = [bonds[k].a, bonds[k].b].map((a) => atoms[a].z ?? worked.get(a));
    return from == null || to == null ? null : from + (to - from) * t;
  };
  const apart = crossed.map(({ p, q, t, u }) => {
    const [z, w] = [depthAt(p, t), depthAt(q, u)];
    return z == null || w == null ? null : Math.abs(z - w);
  });
  const level = apart.filter((d) => d != null && d <= 1e-6);
  const unsaid = crossed.filter((_, i) => apart[i] == null);
  const said = crossedBehind(mol, atoms, out.wedges.filter((w) => w.to >= 0), byStructure(mol), unsaid.filter(({ p, q }) => p < own && q < own));
  return level.length + unsaid.length - said.length;
}

/** Whether a drawing reads better than another by the first of their counts (`flatRead`) that differs. */
function lessRead(read: readonly number[], than: readonly number[]): boolean {
  const k = read.findIndex((c, i) => Math.abs(c - than[i]) > 1e-9);
  return k >= 0 && read[k] < than[k];
}

/**
 * A finished drawing (`drawn`, laid out as `way` says), and each ring system in it drawn as a solid that a reader takes in flat (`readFlat`)
 * laid flat instead, its centres marked - kept only where, finished, no bond of the system or of what hangs from it crosses another, nothing
 * there lies on anything else (`faultsWith`: at most labels near each other, and no more of those than the solid has faults), the whole
 * reads as given, and nothing is gained at fault anywhere. Else the drawing stays as it was: glaucarubinone laid flat has an OH on another.
 * `held`: the systems never drawn another way here. Asked of the finished drawing, not of the system alone: bielschowskysin's rings lie flat
 * with nothing at fault, and only the methyl on its dihydrofuran, inside the eight-membered ring, seems to have no room until what hangs
 * from the rings is laid out. And asked beside the solid, not for a drawing with nothing at fault: with its acetate written AcO, that label
 * stands near the lactone's O, where the solid has an O on a bond.
 */
function solidsOpened(input: LayoutInput, mol: Molecule, drawn: Layout2D, way: Redo, held: (i: number) => boolean): [Layout2D, Redo] {
  let best = drawn;
  const opened = new Map<number, SystemLayout>();
  mol.systems.forEach((sys, i) => {
    if (held(i) || !askedFlat(mol, sys) || !sys.atoms.some((a) => inPerspective(best, a))) return;
    const flat = clearFlat(mol, sys);
    if (!flat) return;
    const next = laidOut(input, { ...way, opened: new Map([...opened, [i, flat]]) }).out;
    if (!clearBeside(mol, sys, next, best)) return;
    if (drawingFaults(input, mol, next) > drawingFaults(input, mol, best)) return;
    if (misreadCentres(input, next).length || turnedDoubleBonds(input, next).length) return;
    opened.set(i, flat);
    best = next;
  });
  return [best, opened.size ? { ...way, opened } : way];
}

/**
 * Whether a finished flat drawing of a system is one to keep in place of the drawing `best`: no bond of it crossing another, nothing at
 * fault in it but labels near each other, and no more of those than `best` has faults (`faultsWith`).
 */
export function clearBeside(mol: Molecule, sys: RingSystem, flat: Pick<Layout2D, "x" | "y">, best: Pick<Layout2D, "x" | "y">): boolean {
  const { faults, crossings } = faultsWith(mol, sys, flat);
  return !crossings && faults.every((f) => f.kind === LABELS_NEAR) && faults.length <= faultsWith(mol, sys, best).faults.length;
}

/** What is at fault in a finished drawing of a ring system with what hangs from it, and how many of its bonds cross (cageForms `formFaults`). */
function faultsWith(mol: Molecule, sys: RingSystem, out: Pick<Layout2D, "x" | "y">): ReturnType<typeof formFaults> {
  const piece = mol.pieces.find((p) => p.includes(sys.atoms[0]))!;
  return formFaults(mol, piece, new Map(out.x.map((x, a) => [a, { x, y: out.y[a] }])), sys.atoms);
}

/** Whether an atom of a drawing is of a cage drawn as the solid it is: by the solid alone, or with a mark (`Layout2D.marked`). */
function inPerspective(out: Pick<Layout2D, "solid" | "marked">, a: number): boolean {
  return out.solid[a] || !!out.marked?.[a];
}

/** A whole drawing as it is measured (`measureDrawing`): the H's its wedges stand on drawn as atoms. */
function drawingGeometry(input: LayoutInput, mol: Molecule, out: Layout2D): Geometry {
  const x = [...out.x];
  const y = [...out.y];
  const edges: [number, number][] = input.bonds.map(({ a, b }) => [a, b]);
  const orders = input.bonds.map((b) => b.order);
  const elements = input.atoms.map((a) => a.el);
  const hydrogens = mol.hs.slice(0, input.atoms.length);
  const labelled = input.atoms.map((a, i) => (a.el !== "C" && a.el !== "*") || mol.charge[i] !== 0);
  const drawnH = new Map<number, number>();
  for (const h of out.hydrogens) {
    x.push(h.at.x);
    y.push(h.at.y);
    elements.push("H");
    hydrogens.push(0);
    labelled.push(true);
    edges.push([h.on, x.length - 1]);
    orders.push(1);
    hydrogens[h.on] = Math.max(0, hydrogens[h.on] - 1);
    drawnH.set(h.on, x.length - 1);
  }
  const wedged = out.wedges.flatMap((w) => {
    const to = w.to === -1 ? drawnH.get(w.from) : w.to;
    const e = edges.findIndex(([a, b]) => (a === w.from && b === to) || (b === w.from && a === to));
    return e >= 0 ? [e] : [];
  });
  return {
    x,
    y,
    edges,
    orders,
    straight: input.atoms.map((a) => !!a.linear),
    wedged,
    labelled,
    elements,
    hydrogens,
    charges: mol.charge.slice(0, input.atoms.length),
    fourForm: input.atoms.map((_, i) => mol.fourForm.get(i)),
    onward: input.atoms.map((_, i) => mol.onward.has(i)),
    longChain: input.atoms.map((_, i) => mol.longChain.get(i)),
    sides: input.atoms.map((a) => a.labelSide),
    // (each label on an upright bond read as the drawing puts it to: `Layout2D.reads`)
    ...(out.reads ? { reads: out.reads } : {}),
    cisTrans: input.bonds.flatMap((b, i) => (b.stereo ? [{ bond: i, refs: b.stereo.refs, cis: b.stereo.cis }] : [])),
    perspective: [...out.x.map((_, a) => inPerspective(out, a)), ...out.hydrogens.map(() => false)],
    depth: [...out.depth, ...out.hydrogens.map(() => null)],
    tetra: input.atoms.map((a) => a.tetra),
    sugars: mol.sugarRings,
    labelRoom: 0,
    inkRoom: 0,
  };
}

/**
 * How a whole drawing measures (`layoutMetrics`), as it will be drawn: the
 * H's its wedges stand on drawn as atoms, its wedges, its labels and their
 * H's counted.
 */
function measureDrawing(input: LayoutInput, mol: Molecule, out: Layout2D): LayoutMetrics {
  return layoutMetrics(drawingGeometry(input, mol, out));
}

/**
 * Which way each label on an upright bond reads best in a whole drawing (`readingsChosen`): leftward, HO or H2N, where that
 * runs into less, by the input's atoms - none where every label reads as the page draws it unset. A label on a sugar's chair put to
 * read one way where only that clears it of another (chairTurns, the drawing's `reads` as laid out) reads so still.
 */
function readingsOf(input: LayoutInput, mol: Molecule, out: Layout2D): (LabelSide | undefined)[] | undefined {
  const { reads: onChairs, ...unread } = out;
  const reads = readingsChosen(drawingGeometry(input, mol, unread))
    .slice(0, input.atoms.length)
    .map((r, i) => onChairs?.[i] ?? r);
  return reads.some((r) => r) ? reads : undefined;
}

/** Where a whole drawing's labels, read as `reads` puts them, come within `near` of a bond or of each other (./labelsRead `landingOf`). */
function labelsNear(input: LayoutInput, mol: Molecule, out: Layout2D, near: number, reads: readonly (LabelSide | undefined)[] | undefined): Set<string> {
  const atoms = input.atoms.map((a, i) => ({ el: a.el, hs: mol.hs[i], charge: mol.charge[i], labelSide: a.labelSide, behind: a.behind }));
  return landingOf(atoms, input.bonds, (i) => ({ x: out.x[i], y: out.y[i] }), { wedges: out.wedges, hydrogens: out.hydrogens }, reads, near, undefined, near);
}

/** The atoms whose labels `labelsNear` found, on a bond (`a/b-c`) or on another label (`a~b`): none a drawn H's. */
const labelsOf = (near: ReadonlySet<string>): number[] => [...new Set([...near].flatMap((k) => k.split("/")[0].split("~")).filter((k) => /^\d+$/.test(k)).map(Number))];

/** Atoms as they lie in a drawing, from the bottom up and then from the left: the same whatever order the input gives them in. */
const byPlace = (out: Layout2D, atoms: readonly number[]): number[] => [...atoms].sort((p, q) => (Math.abs(out.y[p] - out.y[q]) > TIE ? out.y[p] - out.y[q] : out.x[p] - out.x[q]));

/**
 * A drawing with the two ends of a C(=O)NH2 or a C(=O)OH exchanged where its label still touches something however it is read (`read`,
 * `readClear`) and that leaves fewer touches: an asparagine's before a proline, its NH2 up in the open and its O, one letter, between
 * the main chain's C=O and its own wedge. Each of the two atoms takes the other's place; no other atom moves, and no line.
 */
function endsExchanged(input: LayoutInput, mol: Molecule, placed: Layout2D, read: (at: Layout2D) => Layout2D): Layout2D {
  let laid = read(placed);
  let touching = labelsNear(input, mol, laid, LANDS_WITHIN, laid.reads);
  if (!touching.size) return laid;
  const near = input.atoms.map(() => [] as { to: number; order: number; stereo: boolean }[]);
  for (const b of input.bonds) {
    near[b.a].push({ to: b.b, order: b.order, stereo: !!b.stereo });
    near[b.b].push({ to: b.a, order: b.order, stereo: !!b.stereo });
  }
  const end = (a: number) => near[a].length === 1 && !near[a][0].stereo && placed.depth[a] == null && !input.atoms[a].labelSide && !isName(input.atoms[a].el) && input.atoms[a].el !== "C";
  for (const a of byPlace(laid, labelsOf(touching))) {
    if (!end(a)) continue;
    const c = near[a][0].to;
    const other = near[c].find((b) => b.to !== a && end(b.to))?.to;
    if (input.atoms[c].el !== "C" || near[c].length !== 3 || other == null || near[a][0].order + near[other][0].order !== 3) continue;
    const swapped = (v: readonly number[]) => v.map((p, i) => (i === a ? v[other] : i === other ? v[a] : p));
    const tried = { ...placed, x: swapped(placed.x), y: swapped(placed.y) };
    const then = read(tried);
    const left = labelsNear(input, mol, then, LANDS_WITHIN, then.reads);
    if (left.size >= touching.size) continue;
    [placed, laid, touching] = [tried, then, left];
  }
  return laid;
}

/** How near a label a chain's bare end may stop, in bond lengths, and not read as bonded to it (`endsTurned`): a third of a letter's height. */
const END_CLEAR = 0.25;

/**
 * A drawing with each chain's last bare atom that stops just at a label not its own turned to the other side of its chain, where that
 * leaves it clear: a methionine's CH3, which stopped under the H2N of the main chain's end and read as bonded to its H. Only an end on
 * an atom of two single bonds, mirrored in the bond before it; no centre and no other atom moves.
 */
function endsTurned(input: LayoutInput, mol: Molecule, placed: Layout2D): Layout2D {
  const near = input.atoms.map(() => [] as { to: number; order: number }[]);
  for (const b of input.bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  const ends = near.flatMap((bs, e) => {
    const m = bs[0]?.to;
    if (bs.length !== 1 || input.atoms[e].el !== "C" || near[m].length !== 2 || near[m].some((b) => b.order !== 1) || placed.depth[e] != null || placed.depth[m] != null) return [];
    return [{ e, m, before: near[m].find((b) => b.to !== e)!.to }];
  });
  let laid = placed;
  for (const { e, m, before } of ends) {
    const at = (out: Layout2D, i: number) => ({ x: out.x[i], y: out.y[i] });
    const stops = (out: Layout2D) => [...labelsNear(input, mol, out, END_CLEAR, out.reads)].filter((k) => k.endsWith(`/${[String(e), String(m)].sort().join("-")}`)).length;
    if (!stops(laid)) continue;
    const to = mirror(at(laid, e), at(laid, before), at(laid, m));
    const clear =
      input.atoms.every((_, i) => i === e || i === m || i === before || dist(to, at(laid, i)) > 1 - TIE) &&
      input.bonds.every((b) => [b.a, b.b].includes(m) || !segmentsCross(to, at(laid, m), at(laid, b.a), at(laid, b.b)));
    const tried = { ...laid, x: laid.x.map((v, i) => (i === e ? to.x : v)), y: laid.y.map((v, i) => (i === e ? to.y : v)) };
    if (clear && !stops(tried)) laid = tried;
  }
  return laid;
}

/**
 * A drawing whose labels no bond runs through and no other label runs into, as far as reading them can make it (`readingsOpen`):
 * each label a bond or another label comes at as the page draws it - nearer a glyph than the room the page keeps round a label
 * (`LABEL_CLEARANCE`) - read the way that leaves fewer such places in the whole drawing, one where the two touch counted twice, if
 * one does: an OH on an upright bond the other way, HO; any other element's label with H on its row on a side its bonds leave free,
 * its H stacked onto a bond put beside it, NH; and where no row is clear, its H over or under it, on a group at the end of one bond
 * only where they touch. Moves no atom: the last step, for what no move cleared - a group on a stereocentre, which no move may turn
 * (`roomForHydrogens`), or an H that no turn of its group takes off the bond.
 */
function readClear(input: LayoutInput, mol: Molecule, out: Layout2D): Layout2D {
  const { bonds } = input;
  const landing = (reads: readonly (LabelSide | undefined)[]) => {
    const at = labelsNear(input, mol, out, LABEL_CLEARANCE, reads);
    const touching = at.size ? labelsNear(input, mol, out, LANDS_WITHIN, reads).size : 0;
    return { at, touching, size: at.size + touching };
  };
  const reads: (LabelSide | undefined)[] = out.reads ? [...out.reads] : input.atoms.map(() => undefined);
  let now = landing(reads);
  const through = labelsOf(now.at);
  if (!through.length) return out;
  const open = readingsOpen(drawingGeometry(input, mol, out));
  let changed = false;
  for (const a of byPlace(out, through)) {
    for (const r of open[a] ?? []) {
      if (r === reads[a]) continue;
      const tried = [...reads];
      tried[a] = r;
      const then = landing(tried);
      if (then.size >= now.size) continue;
      // (a group at the end of one bond, OH or NH2, is written on its row: over or under it only out of a touch)
      if ((r === "above" || r === "below") && then.touching >= now.touching && bonds.filter((b) => b.a === a || b.b === a).length === 1) continue;
      reads[a] = r;
      now = then;
      changed = true;
    }
  }
  return changed ? { ...out, reads } : out;
}

/** The same for a drawing whose atoms another step has moved since `layout2D`: a metal's donors set on the bonds of its shape. */
export const labelsClear = (input: LayoutInput, out: Layout2D): Layout2D => readClear(input, perceive(input), out);

/** How a whole drawing measures, as it will be drawn (`measureDrawing`): for a drawing made by other means than `layout2D` (around.ts). */
export function measureLaidOut(input: LayoutInput, out: Layout2D): LayoutMetrics {
  return measureDrawing(input, perceive(input), out);
}

/** How well a whole drawing reads (`measureDrawing`). */
function drawingScore(input: LayoutInput, mol: Molecule, out: Layout2D): number {
  return measureDrawing(input, mol, out).score;
}

/** How many faults a reader cannot miss a whole drawing has: atoms on atoms, bonds crossing. */
function drawingFaults(input: LayoutInput, mol: Molecule, out: Layout2D): number {
  const m = measureDrawing(input, mol, out);
  return m.overlaps + m.crossings;
}

/** How much better another view of a cage must read than its best textbook view to be taken instead. */
const CAGE_VIEW_MARGIN = 3;

/** What a cage laid flat and seen from the side its crossing reads worse from (cageFlat.ts) adds to its drawing's score where its ways round are chosen between: more than any two of them differ by otherwise. */
const TURNED_AWAY = 40;

/** How much more a large ring laid out in an outline found for its C=O may cost with its ester at the lower left than otherwise and be drawn so. */
const LOW_MARGIN = 1.5;

/** What each heavy atom pointing into a large ring closed round from two small ones adds to its drawing's score where its ways round are chosen between: more than any two of them differ by otherwise. */
const INSIDE_MARGIN = 20;

/**
 * The ring systems drawn again: without their view from the other side,
 * flat, as a solid where they would be flat, or as one whole solid where
 * a cage's core would be drawn in perspective with the rest flat onto it.
 */
/** What is laid out again another way: systems drawn alone, flat, as a solid, as one whole solid; and the sugars flat (`sugarChairs`). */
type Redo = {
  alone: Set<number>;
  flat: Set<number>;
  solid: Set<number>;
  whole: Set<number>;
  sugarsFlat?: boolean;
  /** The systems laid flat in place of a solid (`readFlat`), each with its flat drawing (`clearFlat`). */
  opened?: ReadonlyMap<number, SystemLayout>;
  /** Those systems laid flat because every ring system is asked flat (`ringsLaidFlat`). */
  asked?: true;
};

type LaidOut = {
  out: Layout2D;
  mol: Molecule;
  solidToo: number[];
  wholeToo: number[];
  chairs: number[];
  chairFaults: number;
  ruled: Set<number>;
  /** The systems whose cage is laid flat (cageFlat.ts). */
  laidFlat: Set<number>;
  /** Ring atoms with one group out that rejoining or untangling opened past 150 degrees (`ringOpener`), where they were not held. */
  ringsOpened: number[];
  /** Each piece's drawing chosen, by its first atom: its place among the piece's finalists. */
  picked: Map<number, number>;
};

/**
 * The drawing laid out, and where a ring atom with one group out that rejoining or untangling opened past 150 degrees is still
 * opened at the end, laid out again with those steps holding such atoms (`ringOpener`) - each piece from the same finalist as
 * before, so that the drawing faces the way it did - and that kept where it reads as given with no more faults. The steps may
 * open one on the way where a later step sets it back (kainic acid's C7, its CH2COOH turned 30 degrees to clear a crowding and
 * set back on its bisector last), and a held step may draw another finalist best that faces the other way (okadaic acid's,
 * turned over, its chain not turned about C29): which way a drawing faces is not theirs to choose.
 */
function laidOut(input: LayoutInput, redo: Redo): LaidOut {
  const once = (held?: ReadonlyMap<number, number>) => {
    try {
      return laidOutOnce(input, redo, held);
    } finally {
      heldExits.clear();
      exitLengths.clear();
    }
  };
  const first = once();
  if (!first.ringsOpened.some((a) => drawnOpened(first.mol, first.out, a))) return first;
  const held = once(first.picked);
  return !misread(input, held.mol, held.out).size && drawingFaults(input, held.mol, held.out) <= drawingFaults(input, first.mol, first.out) ? held : first;
}

/** `pickedBefore`: each piece's finalist to draw (`picked`), rejoined and untangled with its ring atoms with one group out held (`laidOut`). */
function laidOutOnce(input: LayoutInput, redo: Redo, pickedBefore?: ReadonlyMap<number, number>): LaidOut {
  // (each bridged system with its rings the smallest set it lies flat from best, and with a one-atom bridge drawn inside its ring
  // the ring round it: bridgeInside.ts)
  const whole = perceive(input);
  // (a system drawn as its cage is alone is never laid flat)
  const notFlat = input.cageAsAlone ? whole.systems.flatMap((_, i) => (cageBlock(whole, i) ? [i] : [])) : [];
  const mol = withBridgesInside(drawnRingSets(whole, layoutFlat, notFlat));
  // (the ring atoms with one group out rejoining or untangling opened, where they are not held, and each piece's finalist drawn:
  // `laidOut`)
  const ringsOpened = new Set<number>();
  const picked = new Map<number, number>();
  // (the sugars as chairs, where they are drawn so: each unit's system laid out as its chair, held level)
  const chairs = redo.sugarsFlat || input.sugarsFlat ? null : sugarChairs(mol);
  const local = new Map<number, Map<number, Point>>();
  const depth = new Array<number | null>(mol.n).fill(null);
  const hints = new Map<number, Map<number, Point>>();
  // the cages drawn in perspective: kept upright, as drawn
  const upright = new Set<number>();
  // (and the systems with a cage drawn as it is alone in a large ring: in perspective in part, turned and mirrored whole)
  const asAlone = new Set<number>();
  const solid = new Array<boolean>(mol.n).fill(false);
  // and each seen from its other side, for a frame set down mirrored
  const others = new Map<number, Omit<CageView, "other">>();
  // a ring bound face-on to a metal: laid out by its own rule, spun about
  // its axis as a macrocycle's shapes are tried; how far across its plane
  // each of its atoms is, for its near edges
  // (and a metal with its rings, as one)
  const unitOf = new Map(mol.units.map((u) => [u.system, u]));
  const etaOf = new Map(mol.eta.filter((e) => !unitOf.has(e.system)).map((e) => [e.system, e]));
  const lifts = new Map<number, number>();
  const hintsM = new Map<number, Map<number, Point>>();
  // a cage seen from each of its best few sides, chosen among as a
  // macrocycle's shapes are, by what hangs from it (quinine's quinuclidine)
  const cageViews = new Map<number, CageView[]>();
  // (a system of a structure typed with no configuration: its flat drawings, chosen among by the whole drawing - openSolid.ts)
  const openFlats = new Map<number, Map<number, Point>[]>();
  // (each system drawn in perspective, as it was laid out: its views, for two joined by a bond to be turned apart)
  const inPerspective = new Map<number, SystemLayout>();
  // (the systems drawn flat that a solid would do for too, and those that
  // could be drawn as one whole solid instead)
  const solidToo: number[] = [];
  const wholeToo: number[] = [];
  // (the systems drawn flat with a bridge across them, in front or behind: bridge.ts)
  const bridgedFlat = new Set<number>();
  // (and of a cage laid flat, the bonds its centres' marks go on: cageFlat.ts)
  const marksInto = new Map<number, readonly number[]>();
  // (and of a system laid flat because asked, the bridgeheads of each N, O or S inside its ring)
  const headPairs: (readonly number[])[] = [];
  const laidFlat = new Set<number>();
  // (and the ring that shows which side of it is to be seen, where one side reads better)
  const facing: (readonly number[])[] = [];
  // (the systems drawn ring by ring in their forms (cageForms), each with what its drawing as it stands says; their groups' first bonds
  // held as that drawing set them while what hangs from them grows - assemble `heldExits`)
  const ruled = new Set<number>();
  const formsOf = new Map<number, FormsInfo>();
  const holdExits = (i: number, rule: FormsInfo) => {
    formsOf.set(i, rule);
    for (const x of rule.exits) {
      heldExits.set(x.to, x.from);
      if (x.len != null && Math.abs(x.len - 1) > 1e-6) exitLengths.set(x.to, x.len);
      else exitLengths.delete(x.to);
    }
  };
  // (a macrocycle bridged across small rings offered drawn from them as
  // well, as one shape more - chosen among the others by the drawing it
  // makes, not by its rings alone: fromSmallRings)
  const alsoFromSmallRings = (i: number) => {
    if (!rules.on || etaOf.has(i) || unitOf.has(i) || cageViews.has(i) || asAlone.has(i)) return null;
    const sys = mol.systems[i];
    const rings = sys.rings.map((r) => mol.rings[r]);
    if (!rings.some((r) => r.length >= 9) || !bridgedRings(rings) || metalHub(mol, rings)) return null;
    // (only where its shape, placed as it is, crowds or stretches it)
    if (flatCost(mol, sys, placeRingSystem(mol, sys, 0)) < 1) return null;
    return fromSmallRings(mol, sys);
  };
  const shapesOf = (i: number) => {
    const e = etaOf.get(i);
    const u = unitOf.get(i);
    const views = cageViews.get(i);
    const flats = openFlats.get(i);
    return views ? views.length : asAlone.has(i) ? 1 : flats ? flats.length : e ? etaSpins(mol, e) : u ? unitVariants(mol, u) : ringSystemVariants(mol, mol.systems[i]);
  };
  const variantsOf = (i: number) => shapesOf(i) + (alsoFromSmallRings(i) ? 1 : 0);
  const setVariant = (i: number, v: number) => {
    const views = cageViews.get(i);
    if (views) {
      const view = views[v];
      if (view.rule) holdExits(i, view.rule);
      local.set(i, view.pos);
      view.depth.forEach((d, a) => (depth[a] = d));
      view.hints.forEach((m, a) => (hints.set(a, m), hintsM.set(a, m)));
      if (view.other && !redo.alone.has(i)) {
        others.set(i, view.other);
        view.other.hints.forEach((m, a) => hintsM.set(a, m));
      } else others.delete(i);
      return;
    }
    const flats = openFlats.get(i);
    if (flats) return void local.set(i, flats[v]);
    const e = etaOf.get(i);
    const u = unitOf.get(i);
    // (a metal's chelates set round it one way or another: eased as laid flat)
    if (!e && !u) {
      const sys = mol.systems[i];
      const hub = metalHub(mol, sys.rings.map((r) => mol.rings[r]));
      // (the shape more of a macrocycle bridged across small rings: drawn
      // from them - placed as its shapes are, a 2,5-bridged
      // tetrahydropyran's chain lay on its ring O)
      if (v === shapesOf(i)) return void local.set(i, alsoFromSmallRings(i)!);
      roundFromSmall(mol, sys)?.[v].ways.forEach((m, a) => (hints.set(a, m), hintsM.set(a, m)));
      return void local.set(i, hub ? layoutFlat(mol, sys, v).pos : placeRingSystem(mol, sys, v));
    }
    const laid = u ? placeUnit(mol, u, v, (own) => layoutFlat(mol, own).pos) : placeEta(mol, e!, v);
    local.set(i, laid.pos);
    laid.hints.forEach((m, a) => (hints.set(a, m), hintsM.set(a, m)));
    laid.lift.forEach((l, a) => lifts.set(a, l));
    // (what hangs from two metals held by four carboxylates, held where that drawing has it: in line with the metals at their ends)
    if (u?.lantern) laid.hints.forEach((m, a) => m.forEach((_, to) => heldExits.set(to, a)));
  };
  mol.systems.forEach((sys, i) => {
    if (etaOf.has(i) || unitOf.has(i)) return setVariant(i, 0);
    const asChair = chairs?.get(i);
    if (asChair) {
      local.set(i, asChair.pos);
      asChair.depth.forEach((d, a) => (depth[a] = d));
      asChair.hints.forEach((m, a) => hints.set(a, m));
      upright.add(i);
      for (const a of sys.atoms) solid[a] = true;
      return;
    }
    const laid = redo.opened?.get(i) ?? (redo.flat.has(i) ? layoutFlat(mol, sys) : layoutSystem(mol, i, redo.solid.has(i), redo.whole.has(i)));
    if (laid.solidToo) solidToo.push(i);
    if (laid.wholeToo) wholeToo.push(i);
    if (laid.rule) {
      ruled.add(i);
      holdExits(i, laid.rule);
    }
    local.set(i, laid.pos);
    if (laid.flats) openFlats.set(i, laid.flats);
    laid.depth?.forEach((d, a) => (depth[a] = d));
    laid.hints?.forEach((m, a) => hints.set(a, m));
    for (const x of laid.exits ?? []) {
      heldExits.set(x.to, x.from);
      exitLengths.set(x.to, x.len);
    }
    if (laid.depth?.size && !laid.solid && !laid.solidAtoms) bridgedFlat.add(i);
    if (laid.marks) laidFlat.add(i);
    laid.marks?.forEach((to, a) => marksInto.set(a, to));
    if (laid.heads) headPairs.push(...laid.heads);
    if (laid.facing) facing.push(laid.facing);
    if (laid.asAlone) {
      asAlone.add(i);
      for (const a of laid.solidAtoms ?? []) solid[a] = true;
      if (laid.views && laid.views.length > 1) cageViews.set(i, laid.views);
    } else if (laid.solid || laid.solidAtoms) {
      upright.add(i);
      inPerspective.set(i, laid);
      for (const a of laid.solidAtoms ?? sys.atoms) solid[a] = true;
      if (laid.other && !redo.alone.has(i)) others.set(i, laid.other);
      if (laid.views && laid.views.length > 1) cageViews.set(i, laid.views);
    }
  });
  // Two systems drawn in perspective joined by one bond, a cage one of them at least, where no pair of their views as drawn keeps
  // each out of the other's outline - [2]staffane's two bicyclo[1.1.1]pentanes, alike and seen alike, the second hung over the
  // first: each turned about the bond till its own atoms lie on its own side, the first pair of views that keeps them apart taken
  // (`turnedApart`, joinedCages.ts), and those two drawn so in every frame, not chosen among again. Bond by bond in the order of the
  // atoms, which is the molecule's own (`layout2D`); a system turned for one bond is held as it is for the next ([3]staffane's middle
  // cage, its two neighbours turned to it).
  let turnedApartHere = false;
  if (rules.on && turningApart.on) {
    const held = new Set<number>();
    for (const { a, b } of mol.bonds) {
      const [s, t] = [mol.systemOf[a], mol.systemOf[b]];
      const [ls, lt] = [inPerspective.get(s), inPerspective.get(t)];
      if (s === t || !ls || !lt || !(drawnAsCage(mol, mol.systems[s]) || drawnAsCage(mol, mol.systems[t]))) continue;
      const seenNow = (i: number): Seen => {
        const atoms = mol.systems[i].atoms;
        return {
          pos: local.get(i)!,
          hints: new Map(atoms.flatMap((v) => (hints.has(v) ? [[v, hints.get(v)!] as const] : []))),
          depth: new Map(atoms.flatMap((v) => (depth[v] != null ? [[v, depth[v]!] as const] : []))),
        };
      };
      const sideOf = (i: number, at: number, to: number, laid: SystemLayout): JoinedSide => {
        const views = laid.views ?? [{ pos: laid.pos, hints: laid.hints ?? new Map(), depth: laid.depth ?? new Map(), cost: 0, rule: laid.rule }];
        return {
          at,
          views: held.has(i) ? [seenNow(i)] : views,
          turns: !held.has(i),
          // (turned half round only a whole solid: a ring laid flat onto a cage, or one drawn by its forms, carries wedges)
          halfTurns: !held.has(i) && !!laid.solid && !laid.solidAtoms && !laid.rule && !views.some((v) => v.rule),
          weight: sideAtoms(mol, to, at).length,
        };
      };
      const turned = turnedApart(sideOf(s, a, b, ls), sideOf(t, b, a, lt));
      if (!turned) continue;
      for (const [i, pick] of [
        [s, turned.one],
        [t, turned.two],
      ] as const) {
        const { rule } = cageViews.get(i)?.[pick.view] ?? inPerspective.get(i)!;
        // (its view's own exits and the rest, where it has several, then its places as turned)
        if (!held.has(i) && cageViews.has(i)) setVariant(i, pick.view);
        const view: CageView = { pos: new Map(pick.seen.pos), hints: new Map(), depth: new Map(pick.seen.depth), cost: 0, ...(rule ? { rule } : {}) };
        pick.seen.hints.forEach((m, v) => view.hints.set(v, new Map(m)));
        local.set(i, view.pos);
        view.depth.forEach((d, v) => (depth[v] = d));
        view.hints.forEach((m, v) => (hints.set(v, m), hintsM.set(v, m)));
        // (the same in a mirrored frame - no other side of its own - and no other view to choose)
        others.delete(i);
        cageViews.set(i, [view]);
        held.add(i);
      }
      rules.engaged = true;
      turnedApartHere = true;
    }
  }
  // what is measured as drawn in perspective: a cage, and a ring bound
  // face-on (foreshortened, not misshapen)
  const faceOn = new Set([
    ...mol.eta.flatMap((e) => e.atoms),
    ...mol.dienes.flatMap((d) => d.atoms),
    // (and a cluster, a solid; and two metals held by carboxylates)
    ...mol.units.flatMap((u) => (u.cluster ? [...u.cluster.metals, ...u.cluster.bridges] : u.lantern ? mol.systems[u.system].atoms : u.twice ? [u.metal, u.twice.metal, ...u.twice.held.flat()] : [])),
  ]);
  const measured = solid.map((s, a) => s || faceOn.has(a));
  // what a frame grows from: in a mirrored one, each cage seen from its
  // other side
  hints.forEach((m, a) => hintsM.has(a) || hintsM.set(a, m));
  for (const view of others.values()) view.hints.forEach((m, a) => hintsM.set(a, m));
  const setUp = (frame: Frame) => {
    if (!frame.mirrored || !others.size) return { L: local, H: hints };
    const L = new Map(local);
    for (const [i, view] of others) L.set(i, view.pos);
    return { L, H: hintsM };
  };
  // (nor is a ring bound face-on turned or mirrored on its own: it stays
  // square to its metal)
  // (nor a group on a sugar's chair moved off the chair's place for it: its first atom is held where the chair puts it)
  const onChair = new Set(chairs ? [...chairs.values()].flatMap((c) => [...c.hints.values()].flatMap((m) => [...m.keys()])) : []);
  const faces = facesOf(mol, input.faces ?? []);
  const fixed = (atoms: readonly number[]) =>
    atoms.some((a) => upright.has(mol.systemOf[a]) || etaOf.has(mol.systemOf[a]) || unitOf.has(mol.systemOf[a]) || onChair.has(a));
  const sides = sidesOf(mol);
  // (a biaryl's groups beside its bond kept anti, as they were grown: no
  // drawing that turns them syn is taken on the way)
  const [anti, across] = [antiKept(mol, sides), acrossKept(mol)];
  const keepsAnti = (pos: Grown) => anti(pos) && across(pos);
  const kept = (score: Score): Score => Object.assign((pos: Grown, under?: number) => (keepsAnti(pos) ? score(pos, under) : Infinity), { atLeast: score.atLeast });
  // (a flip mirrors a side across a bond's line, which would tip a cage over)
  const flips = flippable(mol, sides).filter(([a, b]) => {
    const beyondB = sides.get(`${a}>${b}`) ?? 0;
    const beyondA = sides.get(`${b}>${a}`) ?? 0;
    const [from, to] = beyondB <= beyondA ? [a, b] : [b, a];
    return !fixed(sideAtoms(mol, from, to));
  });
  // and the two groups on a ring atom (a gem pair) each the other's way
  const swaps: [number, number, number][] = [];
  for (let a = 0; a < mol.n; a++) {
    const s = mol.systemOf[a];
    if (s < 0 || upright.has(s) || (asAlone.has(s) && solid[a])) continue;
    const out = mol.neighbours[a].filter((b) => mol.systemOf[b] !== s);
    if (out.length === 2) swaps.push([a, out[0], out[1]]);
  }
  // The rest of each group off a system drawn by its forms - past its first atom - set clear: of the mirrorings of a group's side across
  // one of its single bonds, and of the slides of a group on a wedge, on hashes, or plain on an envelope seen from the side along its own
  // first bond (0.85 to 1.5 long, its direction and so its reading the same), the one that lowers what the drawing misreads, then its
  // faults (cageForms `formFaults`), then its crossings - again until none does; of slides alike on those, the length nearest one. A mirroring moves neither the system nor a group's first atom, so the
  // centres read alike in every one: read once.
  const judgedAt = (piece: readonly number[], pos: Grown) => (widerReading.on ? atBondLength(mol, piece, pos) : pos);
  const restOfGroups = (i: number, piece: number[], start: Grown, flipsHere: [number, number][], rule: FormsInfo, turning = true): Grown => {
    const sysAtoms = mol.systems[i].atoms;
    const sysSet = new Set(sysAtoms);
    const wrong = formsMisread(input, mol, start, depth, sysAtoms, rule.wedges).length;
    let cur = start;
    const moves = flipsHere.filter(([a, b]) => {
      const beyondB = sides.get(`${a}>${b}`) ?? 0;
      const beyondA = sides.get(`${b}>${a}`) ?? 0;
      const [from, to] = beyondB <= beyondA ? [a, b] : [b, a];
      return !sideAtoms(mol, from, to).some((x) => sysSet.has(x));
    });
    const slides = [...rule.wedges, ...rule.exits.filter((x) => x.how === "plain")]
      .filter((w) => w.to >= 0 && !sysSet.has(w.to))
      .map((w) => ({ from: w.from, to: w.to, beyond: [w.to, ...sideAtoms(mol, w.from, w.to).filter((x) => x !== w.to)] }));
    // (and a group's atom beyond its first, turned with what lies beyond it about the atom before it - 30, 60 or 90 degrees either way:
    //  the first bond of every group keeps its direction)
    const turns = piece.flatMap((p) =>
      sysSet.has(p)
        ? []
        : mol.neighbours[p]
            .filter((x) => !sysSet.has(x) && cur.has(x))
            .map((x) => ({ about: p, beyond: sideAtoms(mol, p, x) }))
            .filter((t) => t.beyond.length && !t.beyond.some((y) => sysSet.has(y) || y === t.about)),
    );
    // (and a group at an atom where a chair is fused on, which has one place free: set there, or - in the way there - turned about the
    //  atom, 15 degrees at a time, to where it has the most room and the centre still reads: on the atom's open side, its four bonds leaving
    //  no half of the page round it empty, so that a mark on one of them would read too. Kept only where, all groups set, it stands clear)
    const onFused = new Set(rule.read.filter((r) => r.how === "C").map((r) => r.atom));
    const swings = rule.exits
      .filter((x) => widerReading.on && turning && onFused.has(x.from) && !sysSet.has(x.to))
      .map((x) => ({ about: x.from, beyond: [x.to, ...sideAtoms(mol, x.from, x.to).filter((y) => y !== x.to)] }));
    const lengthOf = (pos: Grown, f: number, t: number) => ownMath.hypot(pos.get(t)!.x - pos.get(f)!.x, pos.get(t)!.y - pos.get(f)!.y);
    const ringBonds = sysAtoms.flatMap((a) => mol.neighbours[a].filter((b) => a < b && sysSet.has(b) && cur.has(a) && cur.has(b)).map((b) => lengthOf(cur, a, b))).sort((p, q) => p - q);
    const bond = ringBonds.length ? ringBonds[ringBonds.length >> 1] : 1;
    // (how near, in bonds, a turned group comes to an atom that is neither of it nor the one it hangs from)
    const roomOf = (pos: Grown, t: (typeof swings)[number]) =>
      Math.min(...t.beyond.flatMap((x) => (pos.has(x) ? [...pos.keys()].filter((y) => y !== t.about && !t.beyond.includes(y)).map((y) => lengthOf(pos, x, y)) : []))) / bond;
    const turned = new Set<(typeof swings)[number]>();
    const measureOf = (pos: Grown, turning?: (typeof swings)[number]) => {
      const k = formFaults(mol, piece, judgedAt(piece, pos), sysAtoms, { wedges: rule.wedges, depth });
      const near = swings.filter((t) => (t === turning || turned.has(t)) && roomOf(pos, t) < TURNED_CLEAR).map((t) => ({ kind: "turned group too near an atom", atoms: t.beyond }));
      return { key: wrong * 1e6 + (k.faults.length + near.length) * 1000 + k.crossings, faults: [...k.faults, ...near] };
    };
    let now = measureOf(cur);
    // (a turned group slides as the others do)
    const slidesNow = () => [...slides, ...[...turned].map((t) => ({ from: t.about, to: t.beyond[0], beyond: t.beyond }))];
    const slack = (pos: Grown) => slidesNow().reduce((t, sl) => t + Math.abs(lengthOf(pos, sl.from, sl.to) / bond - 1), 0);
    for (let pass = 0; pass < 12; pass++) {
      let bestPos: Grown | null = null;
      let bestKey = now.key;
      let bestSlack = slack(cur);
      for (const [a, b] of moves) {
        const trial = new Map(cur);
        flip(mol, trial, a, b, sides);
        const k = measureOf(trial).key;
        if (k < bestKey) [bestPos, bestKey, bestSlack] = [trial, k, slack(trial)];
      }
      // (a group slides only where the drawing as it stands has a fault one of its atoms is in)
      const named = new Set(now.faults.flatMap((f) => f.atoms));
      for (const sl of slidesNow()) {
        if (!sl.beyond.some((x) => named.has(x))) continue;
        const F = cur.get(sl.from)!;
        const T = cur.get(sl.to)!;
        const l0 = ownMath.hypot(T.x - F.x, T.y - F.y);
        if (l0 < 1e-9) continue;
        for (let l = 0.85; l <= 1.5 + 1e-9; l += 0.05) {
          const k = (l * bond) / l0 - 1;
          if (Math.abs(k) < 1e-6) continue;
          const trial = new Map(cur);
          for (const x of sl.beyond) {
            const P = cur.get(x);
            if (P) trial.set(x, { x: P.x + (T.x - F.x) * k, y: P.y + (T.y - F.y) * k });
          }
          const key = measureOf(trial).key;
          const sk = slack(trial);
          if (key < bestKey || (key === bestKey && sk < bestSlack - 1e-9)) [bestPos, bestKey, bestSlack] = [trial, key, sk];
        }
      }
      for (const t of turns) {
        if (!t.beyond.some((x) => named.has(x))) continue;
        const O = cur.get(t.about)!;
        for (const deg of [30, -30, 60, -60, 90, -90]) {
          const r = (deg * Math.PI) / 180;
          const trial = new Map(cur);
          for (const x of t.beyond) {
            const P = cur.get(x);
            if (P) trial.set(x, { x: O.x + (P.x - O.x) * ownMath.cos(r) - (P.y - O.y) * ownMath.sin(r), y: O.y + (P.x - O.x) * ownMath.sin(r) + (P.y - O.y) * ownMath.cos(r) });
          }
          const key = measureOf(trial).key;
          if (key < bestKey) [bestPos, bestKey, bestSlack] = [trial, key, slack(trial)];
        }
      }
      let bestRoom = 0;
      let bestTurn: (typeof swings)[number] | null = null;
      for (const t of swings) {
        if (!t.beyond.some((x) => named.has(x))) continue;
        const O = cur.get(t.about)!;
        for (let deg = -90; deg <= 90; deg += 15) {
          if (!deg) continue;
          const r = (deg * Math.PI) / 180;
          const trial = new Map(cur);
          for (const x of t.beyond) {
            const P = cur.get(x);
            if (P) trial.set(x, { x: O.x + (P.x - O.x) * ownMath.cos(r) - (P.y - O.y) * ownMath.sin(r), y: O.y + (P.x - O.x) * ownMath.sin(r) + (P.y - O.y) * ownMath.cos(r) });
          }
          const round = mol.neighbours[t.about].filter((x) => trial.has(x)).map((x) => ownMath.atan2(trial.get(x)!.y - O.y, trial.get(x)!.x - O.x)).sort((p, q) => p - q);
          if (Math.max(...round.map((v, k) => (k ? v - round[k - 1] : v + 2 * Math.PI - round[round.length - 1]))) > Math.PI - 0.1) continue;
          const key = measureOf(trial, t).key;
          const room = roomOf(trial, t);
          // (bestRoom: that of the turned place kept so far, 0 where what is kept is no turned one)
          if (!(key < bestKey || (key === bestKey && bestRoom > 0 && room > bestRoom + 1e-9)) || formsMisread(input, mol, trial, depth, sysAtoms, rule.wedges).length > wrong) continue;
          [bestPos, bestKey, bestSlack, bestRoom, bestTurn] = [trial, key, slack(trial), room, t];
        }
      }
      if (!bestPos) break;
      if (bestTurn) turned.add(bestTurn);
      cur = bestPos;
      now = measureOf(cur);
    }
    return [...turned].some((t) => roomOf(cur, t) < TURNED_CLEAR) ? restOfGroups(i, piece, start, flipsHere, rule, false) : cur;
  };
  // The same with the system itself drawn wider sideways where that leaves a fault (`widerSideways`): only as wide as leaves the fewest,
  // the groups set clear again at each width.
  const restWithRoom = (i: number, piece: number[], start: Grown, flipsHere: [number, number][], rule: FormsInfo): Grown => {
    const sysAtoms = mol.systems[i].atoms;
    const faultsOf = (pos: Grown) => formFaults(mol, piece, atBondLength(mol, piece, pos), sysAtoms, { wedges: rule.wedges, depth }).faults.length;
    let best = restOfGroups(i, piece, start, flipsHere, rule);
    let fewest = faultsOf(best);
    if (!widerReading.on || planarRingIn(mol, mol.systems[i])) return best;
    for (const by of WIDER) {
      if (!fewest) break;
      const pos = restOfGroups(i, piece, widerSideways(mol, sysAtoms, start, by), flipsHere, rule);
      const n = faultsOf(pos);
      if (n < fewest) [best, fewest] = [pos, n];
    }
    return best;
  };
  // (how the drawing stands so far, as a text: how it was asked for, and the shape chosen for each system - all that the steps below go
  // by, so that a step on the same places is the same step, `workedOutOnce`; null for one with systems opened, or drawn once more)
  const shaped: string[] = [];
  const asked = redo.opened || pickedBefore ? null : JSON.stringify([inside.on, turnedApartHere, redo.sugarsFlat, redo.asked, [redo.alone, redo.flat, redo.solid, redo.whole].map((set) => [...set].sort((p, q) => p - q))]);
  const standing = (step: string) => asked && `${step} ${asked} ${shaped.join(",")}`;
  // a macrocycle's shape chosen for what hangs from it: each shape offered
  // tried, grown in every frame, and the best kept
  mol.systems.forEach((sys, i) => {
    const count = variantsOf(i);
    if (count < 2) return;
    const piece = mol.pieces.find((p) => p.includes(sys.atoms[0]))!;
    let best = 0;
    let bestScore = Infinity;
    let bestFlaws = Infinity;
    // (and the one today's choice takes - by the measure alone, among the
    // shapes it offered: where the rules choose another, they took part)
    let today = 0;
    let todayScore = Infinity;
    const shapes = shapesOf(i);
    const rounds = roundFromSmall(mol, sys);
    // (a system of one shape, offered drawn from its small rings as well,
    // keeps the drawing it was laid out as where that is not taken: today
    // it is not chosen among at all)
    const initial = local.get(i);
    const here = new Set(piece);
    const flipsHere = flips.filter(([a]) => here.has(a));
    const swapsHere = swaps.filter(([a]) => here.has(a));
    // (each shape judged as it will be drawn: with a ring drawn with a bridge across it, no bond drawn longer - `drawnAcross`)
    const lengthsHeld = mol.systems.some((s) => here.has(s.atoms[0]) && drawnAcross(mol, s));
    // (two ways round a metal may be one drawing, but for which of two like ligands is where: drawn and set right once, the first)
    const roundMetal = !cageViews.has(i) && !openFlats.has(i) && !!metalHub(mol, sys.rings.map((r) => mol.rings[r]));
    // (a system drawn by its forms: its drawings ranked by the whole drawing with what hangs from it - what it misreads, its faults
    // (cageForms `formFaults`), its crossings - then by how near it lies to the solid)
    const ranked: { v: number; misread: number; faults: number; crossings: number; cost: number; restUp: boolean }[] = [];
    const waysSeen = new Set<string>();
    for (let v = 0; v < count; v++) {
      setVariant(i, v);
      const wayRound = roundMetal ? drawingText({ mol, piece: sys.atoms, pos: local.get(i)!, depths: () => [], held: () => "" }, true) : null;
      if (wayRound !== null && waysSeen.has(wayRound)) continue;
      if (wayRound !== null) waysSeen.add(wayRound);
      // (measured as this one is drawn: a cage's depth is its view's)
      const draft = scorer(mol, piece, depth, measured, 0, false);
      const score = kept(draft);
      // the frame it grows best in - the best few, for a piece of up to
      // sixty atoms - each tried the other way and untangled where it helps:
      // substituents inside a macrocycle are crowded until then, and the
      // frame that reads best may not be the one that grew best
      // (and where aryl rings crowd round an atom, a metal's chelates set
      // round it one way or another: with its blades turned as a
      // propeller's too, as the drawing will try them below - flat, the
      // way round that crowds them least won over one that reads better
      // turned, Krische's catalyst's)
      const hubs = mol.systems[i].atoms.some((a) => isMetal(mol.el[a])) ? bladeHubs(mol, piece) : [];
      const best3 = () => framesFor(mol, piece)
        .flatMap((frame) => {
          const { L, H } = setUp(frame);
          const pos = grow(mol, piece, L, frame, sides, H, upright, onChair);
          const out = [{ pos, score: score(pos), scoreOf: score, lift: new Map<number, number>() }];
          const crowded = hubs.length ? clashing(mol, piece, pos) : new Set<number>();
          if (hubs.some((hub) => hub.rings.some((c) => sideAtoms(mol, hub.x, c).some((v) => crowded.has(v))))) {
            for (const phi of PROPELLER) {
              const trial = new Map(pos);
              const lift = new Map<number, number>();
              for (const hub of hubs) turnBlades(mol, hub, phi, trial, lift);
              const d = [...depth];
              const q = [...measured];
              for (const [v, l] of lift) [d[v], q[v]] = [l, true];
              const turned = kept(scorer(mol, piece, d, q, 0, false));
              out.push({ pos: trial, score: turned(trial), scoreOf: turned, lift });
            }
          }
          return out;
        })
        .sort(bestFirst(mol, piece))
        .slice(0, piece.length <= 60 ? 3 : 1)
        .map((top) => ({ better: improve(mol, top.pos, top.score, flipsHere, sides, top.scoreOf, false, swapsHere), score: top.scoreOf, lift: top.lift }));
      for (const { better, score, lift } of workedOutOnce(input, standing(`grown ${i} ${v}`), best3)) {
        // (a cage's textbook view kept unless another reads clearly better:
        // camphor as it is always drawn, not the other way round)
        // (views as good by the system's own measure go to what hangs from them)
        const views = cageViews.get(i);
        // (all it is set right and measured by: each atom's depth, with its blade's, and what is held)
        const held = (a: number) => [measured[a], fixed([a]), onChair.has(a)].map(Number).join("");
        const text = drawingText({ mol, piece, pos: better.pos, depths: (a) => [depth[a], lift.get(a)], held }, roundMetal);
        const done = workedOutOnce(input, text && standing(`set right ${i} ${roundMetal ? Math.round(better.score * 1e6) : v} ${text}`), () => {
          const right = untangle(mol, piece, better.pos, better.score, score, fixed, onChair, lengthsHeld, undefined, lengthsHeld);
          return { ...right, m: draft.metrics(right.pos) };
        });
        const rule = views?.[v].rule;
        if (rule) {
          const pos = restOfGroups(i, piece, done.pos, flipsHere, rule);
          const k = formFaults(mol, piece, judgedAt(piece, pos), mol.systems[i].atoms, { wedges: rule.wedges, depth });
          const entry = { v, misread: formsMisread(input, mol, pos, depth, mol.systems[i].atoms, rule.wedges).length, faults: k.faults.length, crossings: k.crossings, cost: rule.cost, restUp: rule.restUp };
          const was = ranked.find((r) => r.v === v);
          const keyOf = (r: typeof entry) => r.misread * 1e6 + r.faults * 1000 + r.crossings;
          if (!was) ranked.push(entry);
          else if (keyOf(entry) < keyOf(was)) Object.assign(was, entry);
          continue;
        }
        // (a flat drawing of a structure typed with no configuration: the fewest faults, then the fewest crossings, then the first
        //  offered - openSolid.ts)
        if (openFlats.has(i)) {
          const k = openFlatFaults(mol, piece, done.pos, mol.systems[i].atoms);
          const entry = { v, misread: 0, faults: k.faults, crossings: k.crossings, cost: v, restUp: false };
          const was = ranked.find((r) => r.v === v);
          if (!was) ranked.push(entry);
          else if (entry.faults * 1000 + entry.crossings < was.faults * 1000 + was.crossings) Object.assign(was, entry);
          continue;
        }
        // (a large ring closed round from two small ones - `roundFromSmall` - with a group pointing in only where every other way has a fault)
        const s = done.score + (views && v && !views[v].tied ? CAGE_VIEW_MARGIN : 0) + INSIDE_MARGIN * (rounds?.[v].inside ?? 0);
        // (what it misstates first - a double bond turned, never chosen for
        // fewer faults - then the fewest faults, whatever else they cost: a
        // macrocycle's shape that lays an atom on a bond loses to any that
        // does not; a metal's faults not counted, its chelates and rings
        // bound face-on set right after this, turned as a propeller's
        // blades, so that a fault here says nothing of the drawing it
        // becomes - PdCl2(dppf)'s)
        const m = done.m;
        const f = !rules.on ? 0 : etaOf.has(i) || unitOf.has(i) ? MISSTATES * m.wrongDoubles : flawsIn(m);
        // (only where clearly better: whatever is tried here - a
        // macrocycle's shapes, a cage's views, the spins of a ring bound
        // face-on to a metal - those alike on the measure keep the order
        // they are offered in, not the one the rounding of a sum favoured:
        // a ring with nothing on it reads as well in each shape, and takes
        // the one that lies best, offered first)
        if (f < bestFlaws || (f === bestFlaws && s < bestScore - 1e-9)) {
          bestFlaws = f;
          bestScore = s;
          best = v;
        }
        if (v < shapes && s < todayScore - 1e-9) {
          todayScore = s;
          today = v;
        }
      }
    }
    if (ranked.length) {
      // (of drawings alike on all that - one drawing turned half round - the one with the rest of the system above its chair)
      ranked.sort((p, q) => p.misread - q.misread || p.faults - q.faults || p.crossings - q.crossings || (Math.abs(p.cost - q.cost) > 1e-6 ? p.cost - q.cost : Number(q.restUp) - Number(p.restUp)));
      best = ranked[0].v;
    } else if (best !== today) rules.engaged = true;
    if (shapes < 2 && best !== shapes && initial) local.set(i, initial);
    else setVariant(i, best);
    shaped.push(`${i}:${best}`);
  });

  // the drawing each system ended up as
  const used = new Map(local);
  // the rings turned as a propeller's blades, by their atoms
  const turned: number[][] = [];
  const x = new Array<number>(mol.n).fill(0);
  const y = new Array<number>(mol.n).fill(0);
  // where the ink of the pieces set down so far ends, on the right
  let right: number | null = null;
  // (the faults left on the sugars' chairs, if any: such a drawing is never the one taken; and the way each label on them was put to
  // read where only that clears it - HO for OH - chairTurns)
  let chairFaults = 0;
  const chairReads = new Array<LabelSide | undefined>(mol.n).fill(undefined);
  // the largest piece first, the rest after it to the right, a salt's ions in order and closer together (../chem/saltRow) - a complex and
  // its counter-ions in order, and as far apart as two structures; a metal ion that goes to the middle of a tetrapyrrole (`seats`, below) is of no salt
  const bySize = [...mol.pieces].sort((p, q) => q.length - p.length);
  const squares = bySize.map((piece) => tetrapyrroleIn(mol, new Set(piece))).filter((t) => t != null);
  const seats = bySize.filter((piece) => squares.length && piece.length === 1 && metalElement.has(mol.el[piece[0]])).slice(0, squares.length);
  const row = setInRow(
    mol.pieces.map((piece) => ({
      charge: piece.reduce((sum, a) => sum + mol.charge[a], 0),
      size: piece.length,
      apart: seats.includes(piece),
      complex: piece.length > 1 && piece.some((a) => isMetal(mol.el[a])),
    })),
  );
  const pieces = row.map(({ piece }) => mol.pieces[piece]);
  const gaps = new Map(row.map(({ piece, gap }) => [mol.pieces[piece], gap]));
  // (and where the glyphs of the one set down last end, as they are drawn: the gaps in a salt are measured from there, so that they come out alike whatever letters stand at them)
  const salted = row.some(({ gap }) => gap === BETWEEN_IONS);
  let drawnTo = 0;
  for (const piece of pieces) {
    // (a macrolide's sugars turned to their face, and room made for the
    // H's of labels and the letters of names, last: by turning a sugar
    // over on its link, and by moving bonds a little - an H on a label
    // counting then as much as a label on a label)
    const here = new Set(piece);
    // A peptide's main chain (`levelChainOf`) laid as a regular zigzag, level, its N end on the left, and kept so: grown so, in the
    // frames that lay it level (below); no side turned over that carries one of its atoms off it, nor any group turned or stretched
    // that carries one of its atoms or an atom bonded to one - each C=O stays on its carbon's bisector, each side chain's first bond on
    // its alpha carbon's; nor the piece squared up after - the chain is what sets it square. Its ends are held as the rest: the N end's
    // N is the chain's left end and the C end's carbonyl carbon its right, each side chain a branch. Not on a piece with a macrocycle (a
    // cyclic peptide's): that is laid as ever, its ring where its own drawing sets it, and only a tail leaving the ring laid as a
    // zigzag after, on from the bond it leaves by (`tailLaid`, below).
    const chainHere = levelChainOf(mol, piece);
    // (its steroids, by the core's numbering: their frame and their C-18 and C-19 - ./steroidFrame)
    const steroidsHere = steroidsIn(mol, piece);
    // (its macrolides, by the core's ring esters and their numbering: which way round each ring lies - ./lactoneFrame)
    const lactonesHere = lactonesIn(mol, piece);
    // (its rows of fused rings and its pair of ring systems on one bond, by the core's pairs: which way round they lie - ./ringRows)
    const rowsHere = ringRowsIn(mol, piece);
    // (its nucleosides, by the core's: their furanoses' frame - ./nucleosideFrame)
    const nucleosidesHere = nucleosidesIn(mol, piece);
    const onMacrocycle = piece.some((v) => mol.ringsOf[v].some((r) => mol.rings[r].length >= MACROCYCLE));
    // So too an amino acid alone grown from a ring on its side chain, its backbone - the side chain's first atom, the alpha carbon, the
    // carboxyl carbon - laid level as that chain is, the ring turned to fit (`loneBackboneOf`: tryptophan's indole); and one on a ring
    // of its own (`ringAminoAcidOf`: proline) set in the frames that lay its carboxyl 30 degrees up to the right, its ring N low.
    const lone = chainHere ? null : loneBackboneOf(mol, piece);
    const ringAcid = chainHere || lone ? null : ringAminoAcidOf(mol, piece);
    const level = onMacrocycle ? null : (chainHere ?? (lone && { chain: lone }));
    // (a cyclic peptide's piece is squared by its tail's bonds, where it has one and its ring is drawn by its class: such a ring, odd,
    // is closed off the lattice along two of its runs, and the tail leaves it from the one on - `squareUp`)
    const squareBy = chainHere && onMacrocycle && peptideRingOf(mol, piece) ? tailBonds(mol, chainHere.chain) : !!chainHere;
    // (with a ring drawn with a bridge across it, no bond drawn longer or shorter after: only the ring's bonds chosen for room are
    // long - `drawnAcross`; a group in the way turned, its bond kept, as a C=O or a side chain's)
    const lengthsHeld = mol.systems.some((s) => here.has(s.atoms[0]) && drawnAcross(mol, s));
    // (on a cyclic peptide, or with such a ring, no branch point opened flat or folded where it was not: `untangle`)
    const branchesHeld = peptideRings(mol, piece).length > 0 || lengthsHeld;
    // (its long side chains, a lipidated lysine's, laid level beside it: ./longSideChain)
    const still = (atoms: readonly number[]) => fixed(atoms) || atoms.some((a) => solid[a] || depth[a] != null);
    const long = chainHere && level ? longSideChains(mol, level.chain, still) : [];
    const inner = new Set(level ? level.chain : []);
    const beside = new Set(level ? level.chain.flatMap((a) => [a, ...mol.neighbours[a]]) : []);
    // (and a steroid's C-18 and C-19 stand straight up where the skeleton sets them: nothing that moves one of them is tried - what
    // crowds it is moved instead)
    const angular = new Set(angularCarbons(steroidsHere));
    const holds = (atoms: readonly number[]) => fixed(atoms) || atoms.some((v) => beside.has(v) || angular.has(v));
    // (and what may not be drawn longer: a peptide's main chain and what is bonded to it, and nothing with a ring drawn with a bridge
    // across it - a steroid's C-18 and C-19 may be, upright still)
    const holdsLength = (atoms: readonly number[]) => lengthsHeld || fixed(atoms) || atoms.some((v) => beside.has(v));
    const turnsOver = (a: number, b: number) => {
      const [from, to] = (sides.get(`${a}>${b}`) ?? 0) <= (sides.get(`${b}>${a}`) ?? 0) ? [a, b] : [b, a];
      return sideAtoms(mol, from, to).some((v) => v !== to && inner.has(v));
    };
    // (on a peptide's main chain laid level, a ring or a label of a side chain crowding a proline's ring is weighed as an atom on a bond
    // is, in every measure: `crowdingProlines`)
    const crowding = level && crowdingProlines(mol, piece, level.chain);
    const sided = facing.filter((ring) => piece.includes(ring[0])).map((ring) => ({ ring, laid: local.get(mol.systemOf[ring[0]])! }));
    const away = (pos: Grown) => sided.filter(({ ring, laid }) => turnedOver(ring, laid, (a) => pos.get(a)!)).length;
    const faced: (score: Score) => Score = sided.length ? (score) => withMore(score, (pos) => TURNED_AWAY * away(pos)) : (score) => score;
    const weighed = (score: Score) => kept(faced(crowding ? withMore(score, (pos) => SCORE_WEIGHTS.clashes * crowding(pos)) : score));
    // the measures, as the drawing has its depth - with blades turned as
    // a propeller's (below), as it has them too
    const measuresFor = (lift: Map<number, number> | null): Measures => {
      const d = lift ? [...depth] : depth;
      const q = lift ? [...measured] : measured;
      for (const [v, l] of lift ?? []) {
        d[v] = l;
        q[v] = true;
      }
      const draft = scorer(mol, piece, d, q, 0, false);
      return {
        score: weighed(draft),
        flaws: (pos: Grown) => flawsIn(draft.metrics(pos)),
        scoreH: weighed(scorer(mol, piece, d, q, 1)),
        scoreFan: weighed(scorer(mol, piece, d, q, 1, undefined, true)),
        scoreRoom: weighed(scorer(mol, piece, d, q, 1, undefined, undefined, 1, LABEL_ROOM)),
        readings: draft.readings,
        lift,
      };
    };
    const flat = measuresFor(null);
    // (aryl rings crowded round an atom - PPh3's round a metal - drawn
    // from the start turned as a propeller's blades, at each angle, as
    // well as flat: grown flat, four PPh3 round a metal lie phenyl on
    // phenyl, and what sets them right then goes by hairs)
    const hubs = bladeHubs(mol, piece);
    // (and from each nucleoside's furanose, its ring O at the apex - ./nucleosideFrame)
    const grownAll = [...framesFor(mol, piece), ...apexFrames(mol, piece)]
      .flatMap((frame) => {
        const { L, H } = setUp(frame);
        const pos = grow(mol, piece, L, frame, sides, H, upright, onChair);
        if (level) {
          prolineLaid(mol, level.chain, pos, fixed);
          setLevel(mol, level.chain, pos);
        }
        const beyond = long.length ? longSideChainsLaid(mol, level!.chain, long, pos, still) : long;
        const out = [{ pos, m: flat, start: 0, mirrored: frame.mirrored, long: beyond }];
        // (where the blades grown flat are crowded: on a bond, crossing
        // one, on an atom - as at the end, below)
        const crowded = hubs.length ? clashing(mol, piece, pos) : new Set<number>();
        if (hubs.some((hub) => hub.rings.some((c) => sideAtoms(mol, hub.x, c).some((v) => crowded.has(v))))) {
          PROPELLER.forEach((phi, k) => {
            const trial = new Map(pos);
            const lift = new Map<number, number>();
            for (const hub of hubs) turnBlades(mol, hub, phi, trial, lift);
            out.push({ pos: trial, m: measuresFor(lift), start: k + 1, mirrored: frame.mirrored, long: beyond });
          });
        }
        return out;
      })
      // (a dinucleotide's two nucleosides stacked, its diphosphate upright on the left - ./nucleosideFrame)
      .concat(stackedDinucleotides(mol, piece, (frame) => grow(mol, piece, setUp(frame).L, frame, sides, setUp(frame).H, upright, onChair)).map((pos) => ({ pos, m: flat, start: 0, mirrored: false, long: [] })))
      .map((c) => ({ ...c, score: c.m.score(c.pos) }))
      .sort(bestFirst(mol, piece, lactonesHere));
    // (a peptide's main chain grown level, its N end left: each of its bonds off a ring at 30 degrees above or below level, rightwards;
    // only those frames go on - or, where none lays every such bond so, those that lay the most so)
    const levelBonds = (pos: Grown) => {
      if (!level) return 0;
      let k = 0;
      for (let i = 0; i + 1 < level.chain.length; i++) {
        const [u, v] = [level.chain[i], level.chain[i + 1]];
        if (mol.systemOf[u] >= 0 || mol.systemOf[v] >= 0) continue;
        if (Math.abs(Math.abs(angleOf(sub(pos.get(v)!, pos.get(u)!))) - Math.PI / 6) < LEVEL_WITHIN) k++;
      }
      return k;
    };
    const most = Math.max(0, ...grownAll.map((c) => levelBonds(c.pos)));
    const mainLevel = most ? grownAll.filter((c) => levelBonds(c.pos) === most) : grownAll;
    // (and of those, the ones that lay the most of its long side chains level beside it)
    const mostLong = Math.max(0, ...mainLevel.map((c) => c.long.length));
    const levelled = mostLong ? mainLevel.filter((c) => c.long.length === mostLong) : mainLevel;
    // (and of those, the ones that hang the most free amines straight down from their C-alpha off a ring, as a lone amino acid's NH2 -
    // the N end's of a peptide besides the one laid level, whose own N end is the chain's left end, level)
    const acyl = (v: number) => mol.neighbours[v].some((w) => mol.el[w] === "O" && orderOf(mol, v, w) === 2);
    const amines = level ? [...mol.residues.values()].filter((r) => here.has(r.alpha) && mol.systemOf[r.alpha] < 0 && r.previous < 0 && !mol.neighbours[r.n].some((v) => v !== r.alpha && acyl(v))) : [];
    const hanging = (pos: Grown) => amines.filter((r) => Math.abs(angleOf(sub(pos.get(r.n)!, pos.get(r.alpha)!)) + Math.PI / 2) < Math.PI / 6 + LEVEL_WITHIN).length;
    const mostHanging = Math.max(0, ...levelled.map((c) => hanging(c.pos)));
    const amined = levelled.filter((c) => hanging(c.pos) === mostHanging);
    const first = level ? level.chain.findIndex((a, k) => mol.systemOf[a] < 0 && mol.residues.has(a) && level.chain[k + 1] === mol.residues.get(a)!.carbonyl) : -1;
    const low = (pos: Grown) => first < 0 || pos.get(level!.chain[first + 1])!.y > pos.get(level!.chain[first])!.y;
    // (and of those, the ones that hold up the most acids' C=O that hang off the chain - above its carbon, as an acid's C=O is wherever
    // it can be: glutathione's glutamate's COOH; the chain's own last C(=O) is laid by its zigzag's phase; and of those, the ones that
    // set the chain's first C-alpha off a ring low, its C=O carbon above it, the phase a lone amino acid is drawn in: what leaves that
    // C-alpha off the chain then points down, that C=O up)
    const acidsOff = level ? piece.filter((v) => mol.acyls.get(v)?.kind === "acid" && !level.chain.includes(v)) : [];
    const heldUp = (pos: Grown) => acidsOff.filter((c) => pos.get(mol.acyls.get(c)!.double)!.y > pos.get(c)!.y + 0.25).length;
    const mostUp = Math.max(0, ...amined.map((c) => heldUp(c.pos)));
    const acidsUp = amined.filter((c) => heldUp(c.pos) === mostUp);
    const lowered = acidsUp.some((c) => low(c.pos)) ? acidsUp.filter((c) => low(c.pos)) : acidsUp;
    // (a steroid's frame set by its skeleton before anything that hangs from it is weighed: only the frames that lay each steroid of
    // the piece as the steroid rules orient it go on - rings A and B a level row, C and D above and to the right - and of what is set
    // right after, only what still lays it so: `steroidsLaid`)
    // (an amino acid alone on a ring of its own: the frames that lay its carboxyl carbon 30 degrees up to the right of its alpha carbon,
    // its ring N below that carbon)
    const rising = (pos: Grown) => {
      if (!ringAcid) return true;
      const [n, alpha, c] = [pos.get(ringAcid.n)!, pos.get(ringAcid.alpha)!, pos.get(ringAcid.carbonyl)!];
      return Math.abs(angleOf(sub(c, alpha)) - Math.PI / 6) < LEVEL_WITHIN && n.y < alpha.y;
    };
    const laid = lowered.some((c) => rising(c.pos)) ? lowered.filter((c) => rising(c.pos)) : lowered;
    // (and a macrolide's frame set by its ester, as a steroid's by its skeleton: only the frames that lay each such ring's ester on its
    // left go on - or those that breach that least - the measure then choosing which way up, and where it leaves a drawing and the same
    // turned over alike, the ring running counterclockwise from its ester: `lactonesLaid`, `bestFirst`)
    // (so too a nucleoside's furanose: its ring O at the apex, C-1' and its base to the right, C-5' up and left - `nucleosidesLaid`; and a
    // bridged or compact polycycle as its parent skeleton lies, by the core's table - `skeletonsLaid`)
    const tried = nucleosidesLaid(mol, nucleosidesHere, steroidsLaid(steroidsHere, lactonesLaid(lactonesHere, skeletonsLaid(skeletonsIn(mol, piece), laid))));
    // (and each long side chain laid level beside it in every frame that goes on is held as the main chain is: nothing after turns or
    // moves a group that carries an atom along it or one bonded to one)
    for (const c of long) {
      if (!tried.every((t) => t.long.includes(c))) continue;
      for (const a of c.path) for (const v of [a, ...mol.neighbours[a]]) beside.add(v);
      for (const a of c.path) inner.add(a);
    }
    const flipsHere = flips.filter(([a, b]) => here.has(a) && !turnsOver(a, b));
    const swapsHere = swaps.filter(([a, b, c]) => here.has(a) && !holds([...sideAtoms(mol, a, b), ...sideAtoms(mol, a, c)]));
    const heldHere = beside.size || angular.size ? new Set([...onChair, ...beside, ...angular]) : onChair;
    let best: { pos: Grown; score: number; m: Measures; mirrored: boolean; drafted?: Grown; k?: number };
    // (each start - flat, turned at each angle - carried through the steps
    // below on its own, its best few at each: a start that grows a little
    // worse can be set right to a better drawing)
    const starts = [...new Set(tried.map((c) => c.start))];
    const ofEach = <T extends { start: number }>(list: T[], n: number) => starts.flatMap((start) => list.filter((c) => c.start === start).slice(0, n));
    // every frame tried the other way where it helps, for a small piece;
    // the most promising few for a large one - shared among the starts
    // (as many in all as there are frames, the best few of each)
    const worth = piece.length <= 80 ? Math.max(FINALISTS, Math.ceil(framesFor(mol, piece).length / starts.length)) : 4;
    const improved = ofEach(tried, worth)
      .map((cand) => ({
        ...improve(mol, cand.pos, cand.score, flipsHere, sides, cand.m.score, false, swapsHere),
        m: cand.m,
        start: cand.start,
        mirrored: cand.mirrored,
      }))
      .sort(bestFirst(mol, piece, lactonesHere));
    // and the best few set right within their small sides - every one, for
    // a small piece
    const deeper = ofEach(improved, piece.length <= 40 ? improved.length : 3).map((cand) => ({
      ...improve(mol, cand.pos, cand.score, flipsHere, sides, cand.m.score, true, swapsHere),
      m: cand.m,
      start: cand.start,
      mirrored: cand.mirrored,
    }));
    // and the best few of those - with the best drawing grown - each
    // rejoined and untangled, and the one that reads best then kept: a
    // drawing a little worse before its parts are set can read better
    // after (Wilkinson's catalyst), and drawings as good may be set right
    // to drawings that are not. (The best alone, for a piece of more than
    // eighty atoms, as above: setting right is most of the time a large
    // piece takes - Stryker's reagent's 126 atoms, its three best drawings
    // one drawing turned; and of each start its best alone, where the
    // blades are tried turned too)
    const finalists = starts.flatMap((start) => {
      const grown = tried.find((c) => c.start === start)!;
      const own = steroidsLaid(steroidsHere, deeper.filter((c) => c.start === start));
      const pool = own.some((d) => d.score <= grown.score + 1e-9) ? own : [grown, ...own];
      // (and the first of the rest that lies the right way round where none of the best few does: so that a drawing that lies so is
      // still there to be chosen among those alike in the higher rules, below - `firstAndLaid`)
      return firstAndLaid(rowsHere, steroidsLaid(steroidsHere, pool.sort(bestFirst(mol, piece, lactonesHere))), piece.length <= 80 ? Math.max(1, Math.floor(FINALISTS / starts.length)) : 1);
    });
    const opening = pickedBefore ? undefined : ringsOpened;
    // (a drawing of the piece as it stands before a step, for `workedOutOnce`: its places, its blades' depths, which way round its frame)
    const textOf = (step: string, cand: { pos: Grown; m: Measures; mirrored: boolean }) => {
      const text = drawingText({ mol, piece, pos: cand.pos, depths: (a) => [depth[a], cand.m.lift?.get(a)], held: () => "" }, false);
      return text && standing(`${step} ${cand.mirrored} ${text}`);
    };
    const set = steroidsLaid(
      steroidsHere,
      finalists
        .map((cand, k) => {
          const done = workedOutOnce(input, textOf("rejoined", cand), () => {
            const opened = opening && new Set<number>();
            const joined = rejoin(mol, piece, cand.pos, cand.score, cand.m.score, holds, opened);
            const right = untangle(mol, piece, joined.pos, joined.score, cand.m.score, holds, heldHere, branchesHeld, opened, lengthsHeld);
            return { ...right, flaws: cand.m.flaws(right.pos), opened: [...(opened ?? [])] };
          });
          for (const a of done.opened) opening?.add(a);
          return { pos: done.pos, score: done.score, flaws: done.flaws, m: cand.m, start: cand.start, mirrored: cand.mirrored, k };
        })
        .sort(bestFirst(mol, piece, lactonesHere)),
    );
    // (each set right to the end - its sugars faced, room made for its
    // H's and names, its fans settled)
    const finish = (cand: (typeof set)[number]) => {
      const { pos, score, drafted } = workedOutOnce(input, textOf("finished", cand), () => finishedOf(cand));
      // (its own places: what is done to them after is not done to what is kept)
      const own = new Map(pos);
      return { pos: own, score, m: cand.m, mirrored: cand.mirrored, drafted: drafted === pos ? own : new Map(drafted), k: cand.k };
    };
    const finishedOf = (cand: (typeof set)[number]) => {
      const { scoreH, scoreFan, scoreRoom } = cand.m;
      const sugared = faceSugars(mol, piece, cand.pos, scoreH(cand.pos), scoreH, sides, holds);
      // (a cyclic peptide's aromatic side chains laid square, and its side chains that meet turned apart)
      const squaredRings = sideRingsSquare(mol, piece, sugared.pos, sugared.score, scoreH);
      const apart = sideChainsApart(mol, piece, squaredRings.pos, squaredRings.score, scoreH);
      // (its wedges and drawn H's placed once for each drawing both its faults and its labels' landing are read of)
      const marksAt = readOnce(marksOn(mol, piece, solid, marksInto));
      const finished = drawnFlaws(mol, piece, depth, solid, keepsAnti, marksAt);
      // (and a steroid's C-18 and C-19 kept straight up: a fault by one cleared by moving what crowds it - `roomAtAngular`)
      const roomed = steroidsHere.length ? roomAtAngular(mol, steroidsHere, apart.pos, scoreRoom, finished, holds, ringOpener(mol, piece)) : apart.pos;
      const faced = { pos: roomed, score: roomed === apart.pos ? apart.score : scoreH(roomed) };
      // (the drawing as it stands before room is made for labels: what sets
      // it square, below - a label's bond turned to clear another's ink does
      // not turn the whole)
      // (a cyclic peptide's piece set square first, as it will be on the page, so that its H's are given room where they will be
      // written: set square only after, by its bonds - no ring off it holds it - it turns a little, and an H cleared before can run
      // into what it was clear of. Set square again at the end, from this, it does not turn; one with no tail, its ring set level -
      // `ringLevelled` - as it will be set too)
      const squared = chainHere && onMacrocycle && !fixed(piece) && !cand.m.lift;
      const levelled = !squared && !fixed(piece) && !cand.m.lift ? ringLevelled(mol, piece, faced.pos) : null;
      const drafted = squared ? new Map(faced.pos) : (levelled ?? faced.pos);
      if (squared) squareUp(mol, piece, drafted, faced.pos, squareBy);
      // (a stereocentre of a solid that the drawing shows for sure, read
      // with its depth, keeps showing it: tetrodotoxin's, none wedged - each
      // cage's depth, in a mirrored frame, as seen from its other side)
      const seen = [...depth];
      if (cand.mirrored) {
        for (const [i, view] of others) if (piece.includes(mol.systems[i].atoms[0])) view.depth.forEach((z, a) => (seen[a] = z));
      }
      const shows = (p: Grown, c: number) => {
        const x = new Array<number>(mol.n).fill(0);
        const y = new Array<number>(mol.n).fill(0);
        for (const [a, q] of p) [x[a], y[a]] = [q.x, q.y];
        // (a cage drawn as it is alone in a large ring, the whole turned over: nearer where it was further)
        const over = mol.systemOf[c];
        const sign = asAlone.has(over) && turnedOver(mol.systems[over].atoms.filter((a) => depth[a] != null), local.get(over)!, (a) => p.get(a)!) ? -1 : 1;
        const groups = groupDepths(mol, seen, solid);
        const d = seen.map((z, a) => z ?? groups.get(a) ?? null).map((z) => (z == null ? null : sign * z));
        // (read as the drawing is read at the end: with every centre of the solid)
        const own = mol.systems[mol.systemOf[c]].atoms.filter((a) => solid[a] && input.atoms[a].tetra);
        return !byAHair(input, mol, x, y, d, own, groups, [c]).has(c);
      };
      // (a piece with a sugar drawn as a chair: a label left in the way on it draws the sugar flat)
      const chaired = !!chairs && mol.sugars.units.some((u) => chairs.has(mol.systemOf[u.c1]) && here.has(u.c1));
      const landing = landingIn(mol, piece, solid, cand.m.readings, marksAt);
      const through = carriedThrough(mol, piece, cand.m.readings);
      // (and a label on a bare vertex given room with the H's - an acid's O
      // on the corner of a ring - but not counted in turning a sugar to its face)
      const roomy = roomForHydrogens(mol, piece, drafted, scoreRoom(drafted), scoreRoom, holds, (c) => solid[c] && mol.tetra.has(c), shows, cand.m.readings, cand.m.flaws, finished, landing, true, chaired, lengthsHeld, through).pos;
      // (a tert-butyl or a CF3 settled last, its bonds kept clear of an H's ink)
      let settled = settleFans(mol, piece, roomy, scoreFan(roomy), scoreFan, holds).pos;
      // (and the rest of each group off a system drawn by its forms set clear last)
      for (const [si, rule] of formsOf) if (mol.systems[si].atoms.some((a) => here.has(a))) settled = restWithRoom(si, piece, settled, flipsHere, rule);
      return { pos: settled, score: scoreH(settled), drafted };
    };
    // (where they differ in what they misstate or in faults, each finished
    // and those with the fewest flaws kept, whatever else they cost - a
    // double bond turned first, then faults - counted on the finished
    // drawing, not the draft: a clash the finishing clears is no fault -
    // and chosen among as before. Laid out again with its ring atoms held, `laidOut`: the finalist drawn before, whatever the held
    // steps make of the others)
    const before = pickedBefore?.get(piece[0]);
    const again = before == null ? undefined : set.find((c) => c.k === before);
    let pool = again ? [again] : set;
    const done = new Map<(typeof set)[number], ReturnType<typeof finish>>();
    if (!again && rules.on && set.some((c) => c.flaws !== set[0].flaws)) {
      const flaws = set.map((c) => {
        const f = finish(c);
        done.set(c, f);
        return c.m.flaws(f.pos);
      });
      const least = Math.min(...flaws);
      pool = set.filter((_, i) => flaws[i] === least);
    }
    // (and of those, the ones that lie the right way round - a row of fused rings rising to the right or level, the principal of two
    // ring systems on one bond at the lower left of the other - before the score orders the rest: `rowsLaid`; so too today's choice)
    if (!again) pool = rowsLaid(rowsHere, pool);
    const finished = (c: (typeof set)[number]) => done.get(c) ?? finish(c);
    // Drawings that read as well as each other here - phorbol's skeleton
    // turned end for end - can still read otherwise once their wedges are
    // put on: an H drawn on a centre may have a clear place in one and
    // none in the other, and the wedge go on a ring bond instead. Of
    // those, the one that reads best with its stereochemistry drawn as it
    // will be; still alike, the first.
    // (a ring laid out in an outline found for its C=O: with its ester at the lower left, where that costs little)
    const anew = lactonesHere.filter((l) => askedWay.of(l.numbered));
    const lowOf = (c: (typeof set)[number]) => lactonesLow(anew, (a) => c.pos.get(a)!);
    const tiedOf = (of: typeof set) => {
      const near = anew.length ? of.filter((c) => c.score <= of[0].score + LOW_MARGIN) : of;
      const most = anew.length ? Math.max(...near.map(lowOf)) : 0;
      const lowest = anew.length ? near.filter((c) => lowOf(c) === most) : near;
      return lowest.filter((c) => c.score <= lowest[0].score + 1e-9);
    };
    const tied = tiedOf(pool);
    // (where the rules leave other drawings to choose among than today's choice does, they took part)
    const todayTied = tiedOf(rowsLaid(rowsHere, set));
    if (!again && (tied.length !== todayTied.length || tied.some((c, k) => c !== todayTied[k]))) rules.engaged = true;
    const centres = piece.filter((a) => mol.tetra.has(a) && !solid[a]);
    if (tied.length > 1 && centres.length) {
      const each = tied.map(finished);
      const drawn = each.map((c) => {
        // (as it will be set on the page: squared up)
        const pos = new Map(c.pos);
        if (!fixed(piece) && !c.m.lift && !level) squareUp(mol, piece, pos, c.drafted, squareBy);
        return stereoScore(mol, piece, pos, c.m.lift, depth, measured, centres);
      });
      const k = drawn.reduce((b, v, i) => (v < drawn[b] - 1e-9 ? i : b), 0);
      best = each[k];
    } else best = finished(tied[0]);
    if (best.k != null) picked.set(piece[0], best.k);
    const { lift } = best.m;
    const drafted = best.drafted ?? best.pos;
    // (the blades it was drawn with turned: their depth, and so drawn)
    if (lift) {
      for (const [v, l] of lift) {
        depth[v] = l;
        measured[v] = true;
      }
      for (const hub of hubs) turned.push(...hub.rings.map((c) => sideAtoms(mol, hub.x, c)));
    }
    // a cage in a mirrored frame is the one seen from its other side
    if (best.mirrored) {
      for (const [i, view] of others) {
        if (!piece.includes(mol.systems[i].atoms[0])) continue;
        used.set(i, view.pos);
        view.depth.forEach((d, a) => (depth[a] = d));
      }
    }
    // rings crowded round an atom (PPh3 on a metal), turned as a propeller
    propellers(mol, piece, best.pos, depth, measured, turned);
    // and last, before it is set square: each trigonal atom's angles and each ring atom's bonds out set right where the passes
    // left them bent and setting them right brings nothing into the way (`straightened`) - not at an atom of a ring system drawn
    // in perspective, in depth or by its forms, nor of a chair, a pi system bound face-on to a metal (its metal too) or a
    // propeller's blades: their own rule
    if (!lift) {
      const blades = new Set(turned.flat());
      // (and a pi system bound to a metal that makes no ring - an alkene's C=C, an allyl - with its star, and the metal any pi
      // system is bound to: they stand where that system's rule puts them)
      const held = new Set([...mol.eta.map((e) => e.metal), ...[...(mol.open ?? [])].flatMap(([star, pi]) => [star, ...pi, ...mol.linked[star]])]);
      const own = (a: number) => {
        const s = mol.systemOf[a];
        return solid[a] || faceOn.has(a) || held.has(a) || depth[a] != null || blades.has(a) || fixed([a]) || (s >= 0 && (formsOf.has(s) || cageViews.has(s)));
      };
      const flaws = drawnFlaws(mol, piece, depth, solid, keepsAnti);
      const bend = bendMeter(mol, piece, depth, solid, (a) => !own(a));
      const movable = (side: readonly number[]) => !side.some(own) && !holds(side);
      const straight = straightened(mol, piece, best.pos, flaws, bend, movable);
      for (const [a, p] of straight) best.pos.set(a, p);
      // (and a ring atom's one group out still opened past 150 degrees, where a group beside it fills every place within: room made
      // within for it, the group in the way moved - `roomWithin`; not where one that rejoining or untangling opened is still
      // opened, the piece then drawn again with them held, and room made in that drawing - `laidOut`)
      const outs = groupsOut(mol, piece);
      const redone = [...ringsOpened].some((a) => outs.has(a) && openedAt(best.pos, a, outs.get(a)!.ring, outs.get(a)!.o));
      if (!redone) {
        const roomed = roomWithin(mol, piece, best.pos, outs, flaws, bend, movable, (side) => !side.some(own) && !holdsLength(side), ringOpener(mol, piece));
        if (roomed !== best.pos) for (const [a, p] of roomed) best.pos.set(a, p);
      }
    }
    // (not a peptide's main chain, nor an amino acid's backbone: laid level, it sets the piece square)
    if (!level) {
      if (!fixed(piece) && !turned.some((side) => side.some((v) => here.has(v)))) squareUp(mol, piece, best.pos, drafted, squareBy);
      else standUp(mol, piece, best.pos, !piece.some((a) => solid[a]));
    }
    // (each ring bound face-on with its metal on the face it is on, where its groups make the two unlike: `facesKept`)
    if (faces.length) for (const [a, p] of facesKept(mol, piece, best.pos, faces, drawnFlaws(mol, piece, depth, solid, keepsAnti))) best.pos.set(a, p);
    // (a cyclic peptide's tail, its ring laid as ever: laid as a regular zigzag on from its ring, where that brings nothing into the
    // way and bends nothing more - `tailLaid`)
    if (chainHere && onMacrocycle && !lift) {
      const held = (atoms: readonly number[]) => fixed(atoms) || atoms.some((a) => solid[a] || depth[a] != null || turned.some((side) => side.includes(a)));
      tailLaid(mol, chainHere.chain, best.pos, drawnFlaws(mol, piece, depth, solid, keepsAnti), bendMeter(mol, piece, depth, solid, () => true), held);
    }
    // (a peptide's long side chains laid level beside its main chain again, clear of all as it now stands: no further off than that
    // needs - where that adds no fault)
    if (long.some((c) => inner.has(c.path[0])) && !lift) {
      const again = new Map(best.pos);
      longSideChainsLaid(mol, level!.chain, long.filter((c) => inner.has(c.path[0])), again, still, true);
      if ([...again].some(([a, p]) => dist(p, best.pos.get(a)!) > 1e-6)) {
        const flaws = drawnFlaws(mol, piece, depth, solid, keepsAnti);
        const [now, was] = [flaws(again), flaws(best.pos)];
        if (now.every((f, i) => f <= was[i] + 1e-9)) for (const [a, p] of again) best.pos.set(a, p);
      }
    }
    // (a side chain's ring standing over the next residue's N turned to its other side, where that has room: `ringsClearOfChain`)
    const cleared = level && chainHere && !lift ? ringsClearOfChain(mol, piece, level.chain, best.pos, (atoms) => still(atoms) || turned.some((side) => side.some((a) => atoms.includes(a)))) : null;
    if (cleared) {
      const flaws = drawnFlaws(mol, piece, depth, solid, keepsAnti);
      const [now, was] = [flaws(cleared), flaws(best.pos)];
      if (now.every((f, i) => f <= was[i] + 1e-9)) for (const [a, p] of cleared) best.pos.set(a, p);
    }
    // (a molecule's symmetry made plain: two parts alike - actinomycin D's two lactones - drawn as each other's mirror image, the line
    // between them upright, `symmetryShown`; a large ring the same all round with its parts drawn alike, `symmetryCopied`)
    if (!lift && !fixed(piece)) {
      const own = (a: number) => solid[a] || depth[a] != null || faceOn.has(a) || fixed([a]);
      const flaws = drawnFlaws(mol, piece, depth, solid, keepsAnti);
      const shown = symmetryShown(mol, piece, best.pos, best.m.scoreH, flaws, own);
      if (shown !== best.pos) for (const [a, p] of shown) best.pos.set(a, p);
      const copied = symmetryCopied(mol, piece, best.pos, best.m.scoreH, flaws, own);
      if (copied !== best.pos) for (const [a, p] of copied) best.pos.set(a, p);
    }
    // (three long chains and one group more on a carbon, the piece nothing else: `threeChainsLaid`)
    const three = lift || fixed(piece) ? null : threeChainsLaid(mol, piece);
    if (three) for (const [a, p] of three) best.pos.set(a, p);
    // (a sugar's chairs: each link between two bent, each group turned clear of the labels it meets - chairTurns - and what is left said)
    const onPiece = chairs ? mol.sugars.units.filter((u) => chairs.has(mol.systemOf[u.c1]) && here.has(u.c1)).map((u) => u.atoms) : [];
    if (onPiece.length) {
      const px = new Array<number>(mol.n).fill(0);
      const py = new Array<number>(mol.n).fill(0);
      for (const a of piece) [px[a], py[a]] = [best.pos.get(a)!.x, best.pos.get(a)!.y];
      const placed = chairsPlaced({ x: px, y: py, el: mol.el, hs: mol.hs, neighbours: mol.neighbours, L: 1, units: onPiece });
      for (const a of piece) best.pos.set(a, { x: placed.x[a], y: placed.y[a] });
      for (const a of piece) chairReads[a] = placed.reads[a];
      chairFaults += placed.faults.length;
    }
    // a tetrapyrrole stood upright, its N on the square's diagonals (`tetrapyrroleUpright`), and each long chain off its rings laid
    // as a regular zigzag (`tetrapyrroleChains`)
    const tetrapyrrole = lift || fixed(piece) ? null : tetrapyrroleIn(mol, here);
    if (tetrapyrrole) {
      const at = (a: number) => best.pos.get(a)!;
      const middle = nsMiddle(tetrapyrrole.ns, at);
      turnSide(best.pos, piece, middle, tetrapyrroleUpright(mol, piece, tetrapyrrole, at));
      // (its ring E by the lower right corner, or a corrin's side chains below, whichever way round the frame was set down - frames near
      // alike in score are chosen between by a hair: else the piece mirrored left to right and stood upright again; not a piece with a solid, seen in depth)
      if (tetrapyrroleMirrored(mol, piece, tetrapyrrole, at) && !piece.some((a) => solid[a])) {
        for (const a of piece) best.pos.set(a, { x: 2 * middle.x - best.pos.get(a)!.x, y: best.pos.get(a)!.y });
        turnSide(best.pos, piece, middle, tetrapyrroleUpright(mol, piece, tetrapyrrole, at));
      }
      tetrapyrroleChains(mol, piece, best.pos, middle);
      // (and each shorter group the way it reads, `tetrapyrroleGroups`)
      if (!piece.some((a) => solid[a])) tetrapyrroleGroups(mol, piece, tetrapyrrole, best.pos, middle, TETRAPYRROLE_CHAIN);
    }
    // a crown stood on a mirror line, and a bare ring of twelve or fourteen as its preferred outline stands (`ringStood`)
    const stood = lift || fixed(piece) ? null : ringStood(mol, piece, (a) => best.pos.get(a)!);
    if (stood && Math.abs(stood.turn) > 1e-9) turnSide(best.pos, piece, stood.centre, stood.turn);
    // (a cage laid flat stands as its fused rings do: a large ring closed round it may leave them a little off the lattice, another
    // ring of it on - the intricate part of the drawing is the one set straight)
    if (sided.length && !lift && !fixed(piece)) {
      const { ring } = sided[0];
      const turn = ring.length === 6 ? offLatticeBy(ring, (a) => best.pos.get(a)!) : 0;
      if (Math.abs(turn) > 1e-9) turnSide(best.pos, piece, best.pos.get(ring[0])!, turn);
    }
    const xs = piece.map((a) => best.pos.get(a)!.x);
    const ys = piece.map((a) => best.pos.get(a)!.y);
    // a bond and a half of paper between one piece's ink and the next's, half that between two ions of one salt (`gaps`):
    // a label reaches out past its atom, an OH at an end the further
    // (ibuprofen's acid, and HO of an ethanol set beside it)
    const reach = piece.map((a) => inkReach(mol, a, best.pos));
    const own = new Map(piece.map((a, i) => [a, i]));
    const ink = salted && inkAcross(
      piece.map((a, i) => ({ x: xs[i], y: ys[i], el: mol.el[a], hs: mol.hs[a], charge: mol.charge[a], side: mol.input.atoms[a]?.labelSide, behind: mol.input.atoms[a]?.behind })),
      mol.input.bonds.flatMap((b) => (own.has(b.a) && own.has(b.b) ? [{ a: own.get(b.a)!, b: own.get(b.b)!, order: b.order }] : [])),
    );
    const shift =
      right == null
        ? -least(xs)
        : ink && gaps.get(piece) === BETWEEN_IONS
          ? drawnTo + BETWEEN_IONS - ink.left
          : right + gaps.get(piece)! - least(xs.map((v, i) => v - reach[i].left));
    if (ink) drawnTo = ink.right + shift;
    const midY = (least(ys) + greatest(ys)) / 2;
    for (const a of piece) {
      x[a] = best.pos.get(a)!.x + shift;
      y[a] = best.pos.get(a)!.y - midY;
    }
    right = greatest(piece.map((a, i) => x[a] + reach[i].right));
  }
  // a metal given as an ion of its own, with a tetrapyrrole whose four N it would sit between (chlorophyll's Mg2+, heme's
  // Fe2+): at the middle of the four N, each such ion to the next tetrapyrrole, and no bond added. (Their mean, by a corrin's short side
  // too, 0.1 of a bond nearer that than the point as far from each: where Clean up sets what stands in a ring, chem/guestsKept)
  seats.forEach((piece, k) => {
    const { ns } = squares[k];
    [x[piece[0]], y[piece[0]]] = [ns.reduce((s, a) => s + x[a], 0) / ns.length, ns.reduce((s, a) => s + y[a], 0) / ns.length];
  });
  // a flat system drawn with depth (a bridge across a ring), seen from its
  // other side (the frame mirrored), is nearer where it was further: the
  // drawing is the molecule turned round, not its mirror image. (A cage is
  // never mirrored: a mirrored frame has it seen from its other side.)
  mol.systems.forEach((sys, i) => {
    // (its cage alone, where only that is drawn with depth: `cageAsAlone`)
    const atoms = asAlone.has(i) ? sys.atoms.filter((a) => depth[a] != null) : sys.atoms;
    if (!atoms.length || depth[atoms[0]] == null) return;
    if (turnedOver(atoms, used.get(i)!, (v) => ({ x: x[v], y: y[v] }))) {
      for (const a of atoms) depth[a] = -depth[a]!;
      // (and a group held on its bridge, at the bridge's depth: bridgeInside `insideDepth`)
      for (const [to, from] of heldExits) if (mol.systemOf[from] === i && depth[to] != null) depth[to] = -depth[to]!;
    }
  });
  // a ring bound face-on, seen from a little above: the half of it lower on
  // the page nearer - each atom as near as it is across the ring's axis
  // (its lift), that way round on the page; its star and metal in its
  // plane. A ring with nothing hanging from it, seen with a corner
  // nearest, is spun half a step to have an edge there instead, as
  // Haworth drew rings.
  for (const e of mol.eta) {
    const own = new Set(e.atoms.filter((a) => a !== e.star));
    const s = { x: x[e.star], y: y[e.star] };
    // the page's way for a lift: how its atoms lie off its star against their lifts
    let vx = 0;
    let vy = 0;
    let ll = 0;
    for (const a of own) {
      const l = lifts.get(a) ?? 0;
      vx += l * (x[a] - s.x);
      vy += l * (y[a] - s.y);
      ll += l * l;
    }
    if (ll < 1e-12) continue;
    const v = { x: vx / ll, y: vy / ll };
    // (+y is up the page: a lift is nearer where it goes down it)
    const down = Math.abs(v.y) < 1e-6 * ownMath.hypot(v.x, v.y) ? 1 : -Math.sign(v.y);
    const bare = e.ring.length === own.size && e.ring.every((a) => mol.neighbours[a].every((b) => own.has(b) || b === e.star));
    if (bare) {
      const u = { x: -v.y / ownMath.hypot(v.x, v.y), y: v.x / ownMath.hypot(v.x, v.y) };
      // in its plane: along its axis's square, and across
      const flat = e.ring.map((a) => ({ a, w: (x[a] - s.x) * u.x + (y[a] - s.y) * u.y, l: lifts.get(a) ?? 0 }));
      const front = ownMath.atan2(down, 0);
      const corner = flat.some(({ w, l }) => Math.abs(ownMath.atan2(ownMath.sin(ownMath.atan2(l, w) - front), ownMath.cos(ownMath.atan2(l, w) - front))) < 1e-3);
      if (corner) {
        const t = Math.PI / e.ring.length;
        for (const { a, w, l } of flat) {
          const w2 = w * ownMath.cos(t) - l * ownMath.sin(t);
          const l2 = w * ownMath.sin(t) + l * ownMath.cos(t);
          x[a] = s.x + u.x * w2 + v.x * l2;
          y[a] = s.y + u.y * w2 + v.y * l2;
          lifts.set(a, l2);
        }
      }
    }
    for (const a of e.atoms) depth[a] = (lifts.get(a) ?? 0) * down;
    if (e.metal >= 0) depth[e.metal] ??= 0;
  }
  // a tub, as near as it was built to be (placeTub)
  for (const d of mol.dienes) {
    for (const a of d.atoms) depth[a] = lifts.get(a) ?? 0;
    depth[d.metal] ??= 0;
  }
  // a cluster, as near as it was seen (placeCluster); four carboxylates on two metals, one before and one behind (placeLantern)
  for (const u of mol.units) {
    if (!u.cluster && !u.lantern) continue;
    for (const a of u.cluster ? [...u.cluster.metals, ...u.cluster.bridges] : mol.systems[u.system].atoms) depth[a] = lifts.get(a) ?? 0;
  }
  // two metals' bridges: their ring seen a little from above, the lower
  // bridge the nearer (placePair)
  for (const u of mol.units) {
    if (!u.pair) continue;
    depth[u.metal] ??= 0;
    depth[u.pair.metal] ??= 0;
    const [p, q] = u.pair.bridges;
    const lower = y[p] < y[q] ? p : q;
    for (const b of [p, q]) depth[b] = b === lower ? PAIR_DEPTH : -PAIR_DEPTH;
  }
  // a group off a solid, its first atom at the depth of the solid's atom it
  // leaves: where its bond crosses one of the solid's further back, that one
  // is drawn broken, as in front of it (aconitine's N-ethyl), and a centre
  // of the solid with a group on it reads by where that group is. An atom
  // that leaves more than one such atom - of a ring fused flat onto the
  // solid too, at its depth there - is at the mean of theirs, whichever
  // comes first.
  const groupDepth = groupDepths(mol, depth, solid);
  groupDepth.forEach((z, d) => (depth[d] = z));
  // (and every further atom of a group off a system drawn by its forms at the depth of the system's atom the group hangs from: a bond of
  // the group that crosses one of the system's is drawn broken, or over it, by that depth)
  for (const si of formsOf.keys()) {
    const inSys = new Set(mol.systems[si].atoms);
    for (const s0 of inSys)
      for (const first of mol.neighbours[s0]) {
        if (inSys.has(first) || mol.systemOf[first] >= 0) continue;
        const todo = [first];
        const seen = new Set([s0, first]);
        while (todo.length) {
          const u = todo.pop()!;
          for (const w of mol.neighbours[u]) {
            if (seen.has(w) || inSys.has(w) || mol.systemOf[w] >= 0) continue;
            seen.add(w);
            if (depth[w] == null) depth[w] = depth[s0];
            todo.push(w);
          }
        }
      }
  }
  // a ring in perspective - bound face-on, or turned on its bond - drawn as
  // Haworth drew rings: a bond with both its atoms near, bold; one running
  // from the far half to the near one, a wedge toward the viewer, narrow at
  // its far end; the rest plain
  const bold: [number, number][] = [];
  const toward: [number, number][] = [];
  const near = (a: number) => depth[a]! > 1e-6;
  const perspective = (a: number, b: number) => {
    if (near(a) && near(b)) bold.push([a, b]);
    else if (near(a) !== near(b)) toward.push(near(a) ? [b, a] : [a, b]);
  };
  for (const e of mol.eta) {
    const here = new Set(e.atoms);
    for (const [k] of mol.bondIndex) {
      const [a, b] = k.split(",").map(Number);
      if (here.has(a) && here.has(b) && a !== e.star && b !== e.star) perspective(a, b);
    }
  }
  for (const side of turned) {
    const here = new Set(side);
    for (const k of mol.ringBonds) {
      const [a, b] = k.split(",").map(Number);
      if (here.has(a) && here.has(b)) perspective(a, b);
    }
  }
  for (const d of mol.dienes) d.ring.forEach((a, i) => perspective(a, d.ring[(i + 1) % d.ring.length]));
  // each atom of a system drawn flat with a bridge across it, at its depth
  // (none with a metal in it or a ring bound face-on to one, whose depth is
  // set otherwise): a bridgehead's wedge goes on its bond into the bridge
  // (placeStereo)
  const bridged = new Map<number, number>();
  for (const i of bridgedFlat) {
    const atoms = asAlone.has(i) ? mol.systems[i].atoms.filter((a) => depth[a] != null) : mol.systems[i].atoms;
    if (atoms.some((a) => depth[a] == null || solid[a] || faceOn.has(a) || isMetal(mol.el[a]))) continue;
    for (const a of atoms) bridged.set(a, depth[a]!);
  }
  // a stereocentre of a solid drawn in perspective shows itself there,
  // with no wedge, wherever the drawing read with its depth, as Meno reads
  // one (drawn.ts), says it as given: the way its bonds go says which way
  // round it is. A wedge there, read flat, can say otherwise - tetrodotoxin's
  // C4, the nearest atom, its OH and its H both toward the viewer (the
  // maintainer, 2026-10-17, as R/S is read from the perspective). Any other
  // centre of a solid carries a wedge.
  // (and only where it reads so for sure, to a person's eye too: its bonds out of the solid each turned 10 degrees either way, it still
  // reads as given - a bond drawn between the two corners the solid leaves free says nothing. Ten, as no group of the cages measured has
  // between 7.5 and 12.25 left: below stand a methyl on twistane 1, bicyclo[4.4.1]undecane C2 0.5, cineole 1.5, bispidine C3 4,
  // 6,8-dioxabicyclo[3.2.1]octane and levoglucosan 5.75 and 7.5, bicyclo[3.2.1]octane C2 6.5; above, read by their places with no mark,
  // bicyclo[4.2.2]decane 12.25, epibatidine's pyridyl 12.75, granatane 13.75, camphor 14.75)
  const tetra = new Map<number, Tetrahedral>();
  mol.systems.forEach((sys, i) => {
    const own = sys.atoms.filter((a) => solid[a]);
    if (!own.some((a) => input.atoms[a].tetra)) return;
    // (a system drawn by its forms shows its centres its own way: cageForms)
    if (formsOf.has(i)) return;
    // (a sugar's chair: its groups on the chair's own places, which the reader takes as they are - read as given there, it shows them)
    const centres = own.filter((a) => input.atoms[a].tetra);
    const unsure = byAHair(input, mol, x, y, depth, centres, groupDepth, centres, chairs?.has(i) ? [] : [-10, 10]);
    for (const a of own) if (input.atoms[a].tetra && unsure.has(a)) solid[a] = false;
  });
  input.atoms.forEach((a, i) => a.tetra && !solid[i] && tetra.set(i, a.tetra));
  const final = new Map(x.map((v, i) => [i, { x: v, y: y[i] }]));
  // and an axis of chirality, by a wedge at an end of it
  // (a centre its wedge does not say as Meno reads wedges - left unread, or read only by luck - its
  // H drawn in the widest gap and wedged instead: ./wedgesForFlat hydrogensWhereUnread)
  const drawnAtoms: DrawnAtom[] = input.atoms.map((a, i) => ({ x: x[i], y: y[i], el: a.el, hs: mol.hs[i], ...(a.charge ? { charge: a.charge } : {}) }));
  // (and of a bridge drawn inside its ring, the bridgeheads marked on their bonds into it first: bridgeInside.ts)
  const insideHeads = new Set([...bridgedFlat].flatMap((i) => (bridged.has(mol.systems[i].atoms[0]) ? insideUnits(mol, mol.systems[i]).flatMap((u) => u.heads) : [])));
  const stereo = hydrogensWhereUnread(drawnAtoms, input.bonds.map(({ a, b, order }) => ({ a, b, order })), tetra, bridgeheadsMarked(input, mol, x, y, depth, solid, final, tetra, bridged, insideHeads, marksInto, headPairs), 1);
  // (none for an allene's axis that sets nothing - an end of two alike groups, 2-methylpenta-2,3-diene's, given by a SMILES or
  //  read from 3D: such a wedge states nothing, and Meno reads none there - chem/perception/symmetry `settingCisTrans`)
  for (const axis of settingAxes(input)) {
    const w = axisWedge(mol, final, axis);
    if (w) stereo.wedges.push(w);
  }
  // (in a system drawn by its forms no wedge and no H but its own: a wedge or hashes on each centre to be marked)
  if (formsOf.size) {
    const inForms = new Set([...formsOf.keys()].flatMap((si) => mol.systems[si].atoms));
    stereo.wedges = stereo.wedges.filter((w) => !inForms.has(w.from));
    stereo.hydrogens = stereo.hydrogens.filter((h) => !inForms.has(h.on));
    for (const rule of formsOf.values()) for (const w of rule.wedges) stereo.wedges.push({ from: w.from, to: w.to, stereo: w.stereo });
  }
  // (an H the page refers to, at a centre shown by its solid or its forms, which draw none: drawn all the same, plain, where an H drawn
  //  there goes - placeStereo's place for it, clear of what is drawn already - perceive `LayoutAtom.hydrogenDrawn`)
  const unkept = input.atoms.flatMap((a, i) => (a.hydrogenDrawn && a.tetra?.neighbours.includes(-1) && !stereo.hydrogens.some((h) => h.on === i) ? [[i, a.tetra] as const] : []));
  if (unkept.length) stereo.hydrogens.push(...placeStereo(mol, final, new Map(unkept), undefined, { stereo }).hydrogens);
  // a cluster's metals in contact, dashed
  const dashed: [number, number][] = [];
  for (const u of mol.units) {
    if (!u.cluster) continue;
    const ms = u.cluster.metals;
    for (const a of ms) for (const b of mol.neighbours[a]) if (a < b && ms.includes(b)) dashed.push([a, b]);
  }
  const wavy = chairs ? [...chairs.values()].flatMap((c) => c.wavy) : [];
  const reads = chairReads.slice(0, input.atoms.length);
  const out: Layout2D = { x, y, depth, solid, bold, toward, dashed, ...stereo, ...(wavy.length ? { wavy } : {}), ...(reads.some((r) => r) ? { reads } : {}) };
  if (formsOf.size) drawnByForms.set(out, [...formsOf].map(([si, rule]) => ({ atoms: mol.systems[si].atoms, rule })));
  return { out, mol, solidToo, wholeToo, chairs: chairs ? [...chairs.keys()] : [], chairFaults, ruled, laidFlat, ringsOpened: [...ringsOpened], picked };
}

/**
 * The centres' wedges and H's as `placeStereo` puts them, a bridgehead's wedge on its bond into the bridge drawn across its flat
 * rings (`bridged`) - kept only where no centre then reads otherwise than with the marks put with no bridge known, as Meno reads the
 * drawing (`misreadCentres`), with its depth and with every depth taken as 0 (a cage's centres, shown by its depth alone, are read
 * flat as neither); else those marks. `pairs`: the two bridgeheads of an N, O or S inside its ring where flat is asked, marked in one way:
 * where one has its mark on the bridge and the other on an H drawn for it - a tropane's - both have it on the bridge (ST-1.3.3).
 */
function bridgeheadsMarked(
  input: LayoutInput,
  mol: Molecule,
  x: number[],
  y: number[],
  depth: (number | null)[],
  solid: boolean[],
  pos: Map<number, Point>,
  tetra: ReadonlyMap<number, Tetrahedral>,
  bridged: ReadonlyMap<number, number>,
  insideHeads: ReadonlySet<number> = new Set(),
  into: ReadonlyMap<number, readonly number[]> = new Map(),
  pairs: readonly (readonly number[])[] = [],
): Stereo {
  if (!bridged.size) return placeStereo(mol, pos, tetra);
  const intoBridgeAt = ({ from, to }: Wedge) => to >= 0 && bridged.has(from) && bridged.has(to) && bridged.get(from) !== bridged.get(to);
  const placed = (heads: ReadonlySet<number>) => placeStereo(mol, pos, tetra, undefined, undefined, bridged, heads, into);
  let marked = placed(insideHeads);
  // (one bridgehead on its bond into the bridge and the other on an H drawn for it: both on the bridge)
  const has = (c: number, on: (w: Wedge) => boolean) => marked.wedges.some((w) => w.from === c && on(w));
  const uneven = pairs.filter((heads) => heads.some((c) => has(c, intoBridgeAt)) && heads.some((c) => has(c, (w) => w.to === -1)));
  if (uneven.length) marked = placed(new Set([...insideHeads, ...uneven.flat()]));
  if (!marked.wedges.some(intoBridgeAt)) return marked;
  const plain = placeStereo(mol, pos, tetra);
  const misread = (z: (number | null)[], stereo: Stereo) => misreadCentres(input, { x, y, depth: z, solid, bold: [], toward: [], dashed: [], ...stereo });
  const reads = [depth, depth.map((z) => (z == null ? null : 0))].every((z) => {
    const before = new Set(misread(z, plain));
    return misread(z, marked).every((m) => before.has(m));
  });
  return reads ? marked : plain;
}

/**
 * `input`'s axes that set something: an allene's with an end of two alike groups taken out (chem/perception/symmetry
 * `settingCisTrans`, asked only where there is an allene's axis - its ends not bonded to each other - to ask of).
 */
function settingAxes(input: LayoutInput): readonly NonNullable<LayoutInput["axes"]>[number][] {
  const axes = input.axes ?? [];
  const bonded = (u: number, v: number) => input.bonds.some((b) => (b.a === u && b.b === v) || (b.a === v && b.b === u));
  if (!axes.some((x) => !bonded(x.atoms[0], x.atoms[1]))) return axes;
  const kept = settingCisTrans(input).axes ?? [];
  return axes.filter((x) => kept.includes(x));
}

/** Whether a drawing, `at`, has a system's atoms the other way round than its own frame `L` has: by the way round the widest triangle of them goes in each. */
function turnedOver(atoms: readonly number[], L: ReadonlyMap<number, Point>, at: (a: number) => Point): boolean {
  const [o, ...rest] = atoms;
  const turn = (p: (a: number) => Point, a: number, b: number) => {
    const u = sub(p(a), p(o));
    const v = sub(p(b), p(o));
    return u.x * v.y - u.y * v.x;
  };
  let widest: [number, number] = [rest[0], rest[1]];
  for (const a of rest) {
    for (const b of rest) {
      if (Math.abs(turn((v) => L.get(v)!, a, b)) > Math.abs(turn((v) => L.get(v)!, ...widest))) widest = [a, b];
    }
  }
  return Math.sign(turn((v) => L.get(v)!, ...widest)) !== Math.sign(turn(at, ...widest));
}

/** Each group's first atom off a solid, at the mean depth of the solid's atoms it leaves (`laidOut`). */
function groupDepths(mol: Molecule, depth: readonly (number | null)[], solid: readonly boolean[]): Map<number, number> {
  const withSolid = new Set(mol.systemOf.filter((sys, a) => sys >= 0 && solid[a]));
  const out = new Map<number, number>();
  for (let d = 0; d < mol.n; d++) {
    if (depth[d] != null) continue;
    const from = mol.neighbours[d].filter((c) => withSolid.has(mol.systemOf[c]) && depth[c] != null && mol.systemOf[d] !== mol.systemOf[c]);
    if (from.length) out.set(d, from.reduce((sum, c) => sum + depth[c]!, 0) / from.length);
  }
  return out;
}

/**
 * Of the `centres` of a solid, drawn at `x`, `y` and `depth` with no wedge,
 * those that read as given only by a hair, as Meno reads a drawing
 * (drawn.ts): one of their bonds out of the solid (to a group's first atom,
 * as near as the atom it leaves, too) turned 15 degrees either way, they
 * read otherwise, or not at all.
 */
function byAHair(
  input: LayoutInput,
  mol: Molecule,
  x: readonly number[],
  y: readonly number[],
  depth: readonly (number | null)[],
  centres: readonly number[],
  /** Groups' first atoms, as near as the solid's atoms they leave: still bonds out of the solid, turned as the rest. */
  groups: ReadonlyMap<number, number> = new Map(),
  /** Which of the centres to test: all, unless given (the rest are read as centres still). */
  test: readonly number[] = centres,
  /** How far each bond out is turned either way, in degrees, and must still read as given: none for a sugar's chair, set on its places. */
  turns: readonly number[] = [-15, 15],
): Set<number> {
  const out = new Set<number>();
  if (!centres.length) return out;
  const atoms: DrawnAtom[] = input.atoms.map((a, i) => ({
    x: x[i],
    y: y[i],
    el: a.el,
    hs: a.tetra ? Number(a.tetra.neighbours.includes(-1)) : mol.hs[i],
    ...(a.charge ? { charge: a.charge } : {}),
    ...(depth[i] != null ? { z: depth[i]! } : {}),
    ...(a.tetra && centres.includes(i) ? { centre: true } : {}),
  }));
  const bonds: DrawnBond[] = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
  for (const c of test) {
    const t = input.atoms[c].tetra!;
    const reads = (as: DrawnAtom[]) => {
      const u = readStereo(as, bonds).tetra.get(c);
      return !!u && sameConfiguration(t, u);
    };
    if (!reads(atoms)) {
      out.add(c);
      continue;
    }
    for (const n of mol.neighbours[c]) {
      if ((depth[n] != null && !groups.has(n)) || out.has(c)) continue;
      for (const deg of turns) {
        const r = (deg * Math.PI) / 180;
        const v = { x: x[n] - x[c], y: y[n] - y[c] };
        const turned = atoms.map((a, i) =>
          i === n ? { ...a, x: x[c] + v.x * ownMath.cos(r) - v.y * ownMath.sin(r), y: y[c] + v.x * ownMath.sin(r) + v.y * ownMath.cos(r) } : a,
        );
        if (!reads(turned)) out.add(c);
      }
    }
  }
  return out;
}

/**
 * The ring systems drawn as a solid, by index, with a stereocentre the
 * drawing does not show as given, read as Meno reads a drawing (drawn.ts).
 */
function misread(input: LayoutInput, mol: Molecule, out: Layout2D): Set<number> {
  const wrong = new Set<number>();
  const centres = input.atoms.flatMap((a, i) => (a.tetra && out.solid[i] && mol.systemOf[i] >= 0 ? [i] : []));
  if (!centres.length) return wrong;
  const atoms: DrawnAtom[] = input.atoms.map((a, i) => ({
    x: out.x[i],
    y: out.y[i],
    el: a.el,
    // (a centre's H as its configuration has it, however many the input gives)
    hs: a.tetra ? Number(a.tetra.neighbours.includes(-1)) : mol.hs[i],
    ...(a.charge ? { charge: a.charge } : {}),
    ...(out.depth[i] != null ? { z: out.depth[i]! } : {}),
    ...(out.solid[i] && a.tetra ? { centre: true } : {}),
  }));
  const bonds: DrawnBond[] = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
  const drawnH = new Map<number, number>();
  for (const h of out.hydrogens) {
    atoms.push({ ...h.at, el: "H", hs: 0 });
    atoms[h.on] = { ...atoms[h.on], hs: atoms[h.on].hs - 1 };
    bonds.push({ a: h.on, b: atoms.length - 1, order: 1 });
    drawnH.set(h.on, atoms.length - 1);
  }
  for (const w of out.wedges) {
    const to = w.to === -1 ? drawnH.get(w.from) : w.to;
    const bond = bonds.find((b) => (b.a === w.from && b.b === to) || (b.b === w.from && b.a === to));
    if (bond) bond.wedge = { narrow: w.from, stereo: w.stereo };
  }
  const read = readStereo(atoms, bonds);
  for (const c of centres) {
    const t = read.tetra.get(c);
    const h = drawnH.get(c);
    if (!t || !sameConfiguration(input.atoms[c].tetra!, t, (n) => (n === h ? -1 : n))) wrong.add(mol.systemOf[c]);
  }
  return wrong;
}

/**
 * A piece with a ring bound face-on to a metal, turned so that the first
 * such ring is above its metal: a half-sandwich's legs below; a sandwich -
 * bent or not - with its rings one above the other (section 7). One with a
 * tub (cod) turned so that its C=C stand upright, the metal beside them, as
 * the tub was seen. Two metals bridged by two atoms: the line through them
 * level, the first on the left; held by four carboxylates, that line upright
 * (and the piece mirrored where the one before is to the right, if it is `mirrorable`: no solid in it).
 */
function standUp(mol: Molecule, piece: number[], pos: Grown, mirrorable: boolean): void {
  const here = new Set(piece);
  // a cluster upright, as it was seen
  const cluster = mol.units.find((u) => u.cluster && here.has(u.metal));
  if (cluster) {
    const mid = (ms: number[]) => {
      const ps = ms.map((m) => pos.get(m)!);
      return { x: ps.reduce((t, p) => t + p.x, 0) / ps.length, y: ps.reduce((t, p) => t + p.y, 0) / ps.length };
    };
    const c = mid(cluster.cluster!.metals);
    const up = cluster.cluster!.up;
    const from = up?.from.length ? mid(up.from) : c;
    const t = up?.to.length ? mid(up.to) : pos.get(cluster.metal)!;
    const turn = Math.PI / 2 - ownMath.atan2(t.y - from.y, t.x - from.x);
    const cs = ownMath.cos(turn);
    const sn = ownMath.sin(turn);
    for (const a of piece) {
      const p = sub(pos.get(a)!, c);
      pos.set(a, { x: c.x + p.x * cs - p.y * sn, y: c.y + p.x * sn + p.y * cs });
    }
    return;
  }
  // two metals held by four carboxylates: the line through them upright, the one laid out above on top
  const lantern = mol.units.find((u) => u.lantern && here.has(u.metal));
  if (lantern) {
    const { metals, held } = lanternOrder(mol, lantern);
    const [m, o] = metals.map((a) => pos.get(a)!);
    const turn = Math.PI / 2 - ownMath.atan2(m.y - o.y, m.x - o.x);
    for (const a of piece) pos.set(a, add(m, rotate(sub(pos.get(a)!, m), turn)));
    // (the carboxylate before the others by the lower left corner, whichever way round the frame was set down)
    if (mirrorable && pos.get(held[2][1])!.x > m.x) for (const a of piece) pos.set(a, { x: 2 * m.x - pos.get(a)!.x, y: pos.get(a)!.y });
    return;
  }
  const pair = mol.units.find((u) => (u.pair || u.twice) && here.has(u.metal));
  if (pair) {
    const twice = pair.twice && twiceOrder(mol, pair);
    const [m, o] = (twice ? twice.metals : [pair.metal, pair.pair!.metal]).map((a) => pos.get(a)!);
    const turn = -ownMath.atan2(o.y - m.y, o.x - m.x);
    const c = ownMath.cos(turn);
    const sn = ownMath.sin(turn);
    for (const a of piece) {
      const p = sub(pos.get(a)!, m);
      pos.set(a, { x: m.x + p.x * c - p.y * sn, y: m.y + p.x * sn + p.y * c });
    }
    // (the carboxylate laid out above on top, whichever way round the frame was set down)
    if (twice && mirrorable && pos.get(twice.held[0][1])!.y < m.y) for (const a of piece) pos.set(a, { x: pos.get(a)!.x, y: 2 * m.y - pos.get(a)!.y });
    return;
  }
  const e = mol.eta.find((r) => here.has(r.star) && r.metal >= 0);
  if (!e) {
    const d = mol.dienes.find((r) => here.has(r.metal));
    if (!d) return;
    const [u, v] = d.stars[0].pi.map((a) => pos.get(a)!);
    const m = pos.get(d.metal)!;
    // (either way up: the nearer to how it lies now)
    const now = ownMath.atan2(v.y - u.y, v.x - u.x);
    const up = ownMath.cos(now - Math.PI / 2) >= 0 ? Math.PI / 2 : -Math.PI / 2;
    const turn = up - now;
    const c = ownMath.cos(turn);
    const sn = ownMath.sin(turn);
    for (const a of piece) {
      const p = sub(pos.get(a)!, m);
      pos.set(a, { x: m.x + p.x * c - p.y * sn, y: m.y + p.x * sn + p.y * c });
    }
    return;
  }
  const m = pos.get(e.metal)!;
  const second = mol.eta.find((r) => r !== e && r.metal === e.metal);
  const s = pos.get(e.star)!;
  const under = second ? pos.get(second.star)! : m;
  // (+y is up the page)
  const turn = Math.PI / 2 - ownMath.atan2(s.y - under.y, s.x - under.x);
  const c = ownMath.cos(turn);
  const sn = ownMath.sin(turn);
  for (const a of piece) {
    const p = sub(pos.get(a)!, m);
    pos.set(a, { x: m.x + p.x * c - p.y * sn, y: m.y + p.x * sn + p.y * c });
  }
}

/**
 * A ring system in its own frame: flat, by its rings; or, where it will not
 * lie flat - a bridge crowding or crossing the ring it spans, the faces of
 * cubane - as the cage it is, in perspective: whichever reads better.
 */
type SystemLayout = {
  /** A system of a structure typed with no configuration (openSolid.ts): its flat drawings, each to be tried with what hangs from it. */
  flats?: Map<number, Point>[];
  pos: Map<number, Point>;
  depth?: Map<number, number>;
  hints?: Map<number, Map<number, Point>>;
  solid?: boolean;
  /** Drawn in perspective, these alone: a cage's core, the rings fused to it flat. */
  solidAtoms?: number[];
  other?: Omit<CageView, "other">;
  /** A cage's views to choose among by what hangs from it, the best first. */
  views?: CageView[];
  /** The system is drawn as a cage (`drawnAsCage`): its own drawing, with nothing else looked for. */
  asCage?: true;
  /** Drawn flat with a fault, where a solid would do as well: to be tried as that. */
  solidToo?: boolean;
  /** A cage with rings fused to it, not drawn as one whole solid where it could be: to be tried as that. */
  wholeToo?: boolean;
  /** Drawn ring by ring in its forms (cageForms): what that drawing says. */
  rule?: FormsInfo;
  /** Groups' first bonds held as the drawing set them, each its direction (`hints`) and length: on a one-atom bridge inside its ring (bridgeInside.ts). */
  exits?: HeldExit[];
  /** A cage and the small rings joined to it drawn as they are alone, the system's large ring closed round from them (`cageAsAlone`): turned and mirrored as a flat system is, whole. */
  asAlone?: true;
  /** A cage laid flat (cageFlat.ts): the bonds its centres' marks go on. */
  marks?: ReadonlyMap<number, readonly number[]>;
  /** Laid flat because asked: the two bridgeheads of each of its bridges of one N, O or S inside their rings, to be marked in one way. */
  heads?: readonly (readonly number[])[];
  /** The atoms of one of its rings in order, where the system is to be seen from the side they run round from as laid. */
  facing?: readonly number[];
};

/**
 * A system with a cage in it that its one large ring runs through (cageInRing.ts `cageBlock`), the cage and the small rings joined to it
 * laid out as they are with that ring cut open, by their own rule, and the rest of the system, the large ring last, closed round from
 * them; null for any other.
 */
function cageAsAlone(mol: Molecule, i: number): SystemLayout | null {
  const found = cageBlock(mol, i);
  if (!found) return null;
  const { block } = found;
  const open = drawnRingSets(found.open, layoutFlat, found.open.systems.flatMap((_, s) => (s === block ? [] : [s])));
  const onto = (pos: ReadonlyMap<number, Point>) => {
    const all = new Map(pos);
    extendRingSystem(mol, mol.systems[i], all);
    return all;
  };
  const laid = layoutSystem(open, block);
  const views = (clearerSides(open, open.systems[block], laid) ?? laid.views)?.map((v) => ({ ...v, pos: onto(v.pos), other: undefined }));
  const { hints, depth } = views?.[0] ?? laid;
  const solidAtoms = laid.solid ? open.systems[block].atoms : laid.solidAtoms;
  return { pos: views?.[0].pos ?? onto(laid.pos), hints, depth, exits: laid.exits, rule: laid.rule, views, solidAtoms, marks: laid.marks, facing: laid.facing, asAlone: true };
}

/**
 * The sides a cage is seen from with fewer bonds passing behind others than as it is drawn alone (`laid`), the best of each side of each
 * of its solids (cage.ts `cageSides`) with the fewest: halichondrin C's, whose OH settles its solid as another shape than its family's,
 * the pyran end-on across the cage. Null where none is clearer, and for a cage not drawn by the template.
 */
function clearerSides(mol: Molecule, sys: RingSystem, laid: SystemLayout): Omit<CageView, "other">[] | null {
  if (!laid.solid || laid.views) return null;
  const behind = (v: { pos: Map<number, Point> }) => systemCrossings(mol, sys, v.pos);
  const now = behind(laid);
  // (one bond behind another is what a bridge across a ring is: nothing clearer is looked for)
  if (now < 2) return null;
  const sides = cageSides(mol, sys).map((side) => side.filter((v) => behind(v) < now && keepsConfigurations(mol, sys.atoms, v.pos, v.depth)));
  const fewest = Math.min(...sides.flat().map(behind));
  const clearer = sides.flatMap((side) => side.find((v) => behind(v) === fewest) ?? []);
  return clearer.length ? clearer : null;
}

/** A system drawn as a cage (`layoutSystem`): one the engine takes for a cage (`isCage`), or a polyhedron drawn as its ideal solid up to twenty atoms - dodecahedrane. */
function drawnAsCage(mol: Molecule, sys: RingSystem): boolean {
  return isCage(mol, sys) || idealPolyhedron(mol, sys) != null;
}

/**
 * A ring system laid out (`usualSystem`) - and, where the first drawing of a system is from its solid and has bonds of the system
 * crossing, the system as its solid is seen, in the forms' directions (cageForms `seenFormsView`), where that has fewer crossings:
 * kept, as every drawing by forms is, only where the finished drawing has no fault (`layout2D`). Not a system drawn as a cage (a
 * lone cage, a closed surface: each has its own drawing), nor one too large for a solid, nor one with a ring fused onto its cage
 * (cageSeen `ringsFusedOn`: such a ring keeps its regular polygon, never drawn as seen from a side). A structure that leaves its centres open
 * never comes here with a solid (`usualSystem` draws it flat first).
 */
function layoutSystem(mol: Molecule, i: number, asSolid = false, asWhole = false): SystemLayout {
  const held = mol.input.cageAsAlone ? cageAsAlone(mol, i) : null;
  if (held) return held;
  const usual = usualSystem(mol, i, asSolid, asWhole);
  const sys = mol.systems[i];
  // (only where the system's first drawing is from its solid, no flat drawing kept: a flat drawing stays, and so does what is tried
  // in its place - nothing is looked for there. What costs least to ask is asked first)
  if (!byForms.on || asSolid || asWhole || usual.rule || usual.asCage || !(usual.solid || usual.solidAtoms)) return usual;
  const now = systemCrossings(mol, sys, usual.pos);
  if (now === 0) return usual;
  const rings = sys.rings.map((r) => mol.rings[r]);
  if (!solidSized(mol.el, sys.atoms, rings, WHOLE_SOLID_MOST_ATOMS) || ringsFusedOn(rings).some((r) => r.length > 3)) return usual;
  const seen = seenFormsView(mol, sys, now);
  return seen ? { ...seen, solid: true } : usual;
}

/**
 * Whether a ring system drawn flat is so with a fault, the room its bonds out of it have counted: a flat drawing that leaves a substituent
 * none is not one without. Not where its bonds are only a little uneven and a bond or two passes behind another where a bridge crosses a
 * ring - no atom on another or on a bond, no bond crossing one in front of it: how morphine and strychnine are drawn, flat with their
 * bridges across.
 */
function flatAtFault(mol: Molecule, sys: RingSystem, pos: Map<number, Point>, depth?: Map<number, number>): boolean {
  const faults = flatCost(mol, sys, pos, depth, true);
  return faults >= 1 && (faults >= 3 || flatCost(mol, sys, pos, depth, true, true) >= 1);
}

/** The bonds of a ring system drawn flat that cross with neither said to be behind the other: each two, by their atoms. */
function crossedInFlat(mol: Molecule, sys: RingSystem, pos: ReadonlyMap<number, Point>, depth?: ReadonlyMap<number, number>): string[] {
  const own = new Set(sys.atoms);
  const bonds = sys.atoms.flatMap((a) => mol.neighbours[a].flatMap((b) => (a < b && own.has(b) ? [[a, b] as const] : [])));
  const middle = ([a, b]: readonly [number, number]) => (depth!.get(a)! + depth!.get(b)!) / 2;
  return bonds.flatMap((p, i) =>
    bonds.slice(i + 1).flatMap((q) => {
      if (p.some((a) => q.includes(a)) || (depth && Math.abs(middle(p) - middle(q)) > 0.25)) return [];
      return segmentsCross(pos.get(p[0])!, pos.get(p[1])!, pos.get(q[0])!, pos.get(q[1])!) ? [`${p.join("-")} ${q.join("-")}`] : [];
    }),
  );
}

/**
 * A cage laid flat, its bridges inside its outline (cageFlat.ts): one with a stereocentre given, whose solid would show it by depth alone,
 * where one bond at the most passes over another and nothing else is at fault; null for any other. To be tried as its solid too, where
 * the whole drawing has a fault with it flat.
 */
function cageLaidFlat(mol: Molecule, sys: RingSystem): SystemLayout | null {
  if (mol.input.cagesAsSolids || !sys.atoms.some((a) => mol.tetra.has(a)) || solidStatesOpen(mol, sys)) return null;
  const laid = cageFlat(mol, sys);
  if (!laid || laid.crossings > 1 || flatCost(mol, sys, laid.pos, laid.depth, true, true) >= 1) return null;
  return { pos: laid.pos, depth: laid.depth, marks: laid.marks, ...(laid.facing ? { facing: laid.facing } : {}), solidToo: true };
}

/**
 * A cage with a three-membered ring on its one-atom bridge laid flat with that ring clear of the cage (cageFlat.ts `cageRoundRing`) - a
 * trichothecene's epoxide -, where nothing in it is at fault; null for any other. To be tried as its solid too, as `cageLaidFlat`.
 */
function ringLaidClear(mol: Molecule, sys: RingSystem): SystemLayout | null {
  if (mol.input.cagesAsSolids) return null;
  const laid = cageRoundRing(mol, sys);
  if (!laid || laid.crossings || flatCost(mol, sys, laid.pos, undefined, true, true) >= 1) return null;
  return { pos: laid.pos, marks: laid.marks, solidToo: true };
}

/** How much a centre that no mark can show weighs among a flat drawing's faults (`flatCost`): as an atom on a bond. */
const CENTRE_NOT_SHOWN = 5;

/** A ring system laid out flat, as a cage, by its forms, as its whole solid or as its cage in perspective with the rest flat onto it. */
function usualSystem(mol: Molecule, i: number, asSolid = false, asWhole = false): SystemLayout {
  const sys = mol.systems[i];
  // (a cage that would be seen as its solid laid flat instead where it can be, its centres marked: cageFlat.ts)
  const laidFlat = () => (asSolid || asWhole ? null : cageLaidFlat(mol, sys));
  // a cage - norbornane, tropane, quinuclidine, adamantane, cubane - is drawn in
  // perspective, the way it always is; anything else flat
  if (drawnAsCage(mol, sys)) {
    const laid = laidFlat();
    if (laid) return laid;
    const cage = projectCage(mol, sys);
    // (and the next best of its textbook views, to try with what hangs from it)
    const views = [cage, ...[1, 2].flatMap((rank) => projectCage(mol, sys, rank) ?? [])];
    return { ...cage, solid: true, views, asCage: true };
  }
  // a closed surface too large for a cage - C60 - seen through one face (schlegel.ts)
  const faces = schlegelFaces(mol, sys);
  if (faces) return { pos: schlegel(mol, sys, faces) };
  // A system of a structure typed with no configuration at all that a solid would state one of - aconitine typed without its centres -
  // is drawn flat, with or without a fault: the whole projected, its cage in perspective, chairs or forms would each show every centre
  // in it by depth (openSolid.ts).
  if (solidStatesOpen(mol, sys)) return openFlat(mol, sys);
  const flat = layoutFlat(mol, sys);
  // (an atom with its four bonds in the system all on one side of it - an epoxide drawn inside the angle of the two ring bonds it stands
  // on: no mark says which way round it is, and the ring is turned out of that angle where the cage can be opened for it. In a large ring
  // that is the cage's as drawn alone to do: `cageAsAlone`)
  const oneSided = onOneSide(mol, sys, flat.pos);
  if (oneSided.length && !asSolid && !asWhole) {
    const clear = ringLaidClear(mol, sys);
    if (clear) return clear;
  }
  const unshown = cageBlock(mol, i) ? 0 : oneSided.filter((a) => mol.tetra.has(a)).length;
  // (the room the system's bonds out of it have counted: a flat drawing that leaves a substituent none is not one without a fault)
  const flatFaults = flatCost(mol, sys, flat.pos, flat.depth, true) + CENTRE_NOT_SHOWN * unshown;
  if (!unshown && !flatAtFault(mol, sys, flat.pos, flat.depth)) return flat;
  const laid = laidFlat();
  if (laid) return laid;
  // Where it will not lie flat without a fault, it is drawn as the solid it
  // is, by the cage's own way - its atoms set in space by how far apart the
  // bonds put them, seen from the side that reads best (cage.ts) - however
  // its rings are joined: bridged across one another, or fused round a
  // middle they close off (ginkgolide B, gibberellic acid, paeoniflorin's
  // cage), up to twenty atoms (WHOLE_SOLID_MOST_ATOMS). Or, it having a cage in it with rings fused
  // to the cage on a side - an indole joined to ibogaine's isoquinuclidine
  // by a seven-membered ring, tetrodotoxin's guanidine ring - the cage so,
  // and the rings fused to it flat onto it. Whichever has the fewest faults,
  // where that is clearly fewer than flat.
  const rings = sys.rings.map((r) => mol.rings[r]);
  const wholeFits = solidSized(mol.el, sys.atoms, rings, WHOLE_SOLID_MOST_ATOMS);
  // Such a system, with a chair in it and no planar ring, is drawn ring by ring in its forms where every ring of five and six takes one
  // (cageForms) - a chair lying, the rings on it each a chair lying or upright, a flat six-ring or an envelope - and kept so only where
  // the finished drawing has no fault (layout2D). Not a lone cage with three-rings fused on single bonds of it: drawn as the cage is.
  // Nor, where a large ring runs through it, one with a ring of seven or eight in it (`cageAsAlone`): such a ring takes no form of its
  // own, and the forms of the others round it took longer to look for than all the rest of halichondrin B.
  const noForms = !!mol.input.cageAsAlone && rings.some((r) => r.length > 6);
  if (byForms.on && wholeFits && !noForms && !planarRingIn(mol, sys) && !loneCageWithThrees(mol, sys)) {
    const ruled = formsView(mol, sys);
    if (ruled) return { ...ruled, solid: true };
  }
  // (and only a solid with every stereocentre in it as given)
  const projected = wholeFits ? projectCage(mol, sys) : null;
  const whole = projected && keepsConfigurations(mol, sys.atoms, projected.pos, projected.depth) ? projected : null;
  const wholeFaults = whole ? flatCost(mol, sys, whole.pos, whole.depth, true) : Infinity;
  const core = cageCore(mol, sys);
  if (!core) return whole && (asSolid || wholeFaults < flatFaults - 1) ? { ...whole, solid: true } : { ...flat, solidToo: !!whole };
  const view = projectCage(mol, core);
  // (the rings fused flat at the depth of the cage's atoms they are fused
  // to: each atom one bond further out than the last at the mean depth of
  // its neighbours set before it - all of a round from the round before,
  // so that the order of the atoms never decides)
  const depthOnto = (given: Map<number, number>) => {
    const depth = new Map(given);
    for (let pass = 0; pass < sys.atoms.length && depth.size < sys.atoms.length; pass++) {
      const round = sys.atoms.flatMap((a) => {
        if (depth.has(a)) return [];
        const near = mol.neighbours[a].filter((b) => depth.has(b)).map((b) => depth.get(b)!);
        return near.length ? [[a, near.reduce((s, d) => s + d, 0) / near.length] as const] : [];
      });
      if (!round.length) break;
      for (const [a, d] of round) depth.set(a, d);
    }
    return depth;
  };
  const onto = (v: Omit<CageView, "other">) => {
    const pos = new Map(v.pos);
    extendRingSystem(mol, sys, pos);
    return { pos, depth: depthOnto(v.depth), hints: v.hints, cost: v.cost };
  };
  // (and a ring fused onto the cage on a bond that the solid has as a chair
  // or a boat, with no double bond in it, drawn as one by the template -
  // decalin's second chair beside its first, trans or cis as the solid has
  // it - not flat; the rest flat as before)
  const solid3 = solidOf(mol, sys);
  const ontoChairs = (v: Omit<CageView, "other">) => {
    const fit = affineFit(
      core.atoms.map((a) => solid3.get(a)!),
      core.atoms.map((a) => v.pos.get(a)!),
    );
    const proj = (a: number) => {
      const p = solid3.get(a)!;
      return { x: fit.x[0] * p[0] + fit.x[1] * p[1] + fit.x[2] * p[2] + fit.x[3], y: fit.y[0] * p[0] + fit.y[1] * p[1] + fit.y[2] * p[2] + fit.y[3] };
    };
    const pos = new Map(v.pos);
    const chairs: { ring: number[]; up: Point }[] = [];
    let any = false;
    for (let grew = true; grew; ) {
      grew = false;
      for (const r of rings) {
        if (r.length !== 6 || r.every((a) => pos.has(a)) || r.some((a, k) => orderOf(mol, a, r[(k + 1) % 6]) === 2)) continue;
        const shape = ringShape(mol, r, (a) => solid3.get(a)!);
        if (shape.kind !== "chair" && shape.kind !== "boat") continue;
        const placed = r.flatMap((a, k) => (pos.has(a) ? [k] : []));
        if (placed.length !== 2 || (placed[1] - placed[0] !== 1 && placed[1] - placed[0] !== 5)) continue;
        const [k0, k1] = placed[1] - placed[0] === 1 ? placed : [placed[1], placed[0]];
        const step = (k1 - k0 + 6) % 6 === 1 ? 1 : -1;
        const seq = [0, 1, 2, 3, 4, 5].map((k) => r[(k0 + step * k + 12) % 6]);
        const at = templateOnBond(shape.kind, pos.get(seq[0])!, pos.get(seq[1])!, seq.slice(2).map(proj), [...pos.values()]);
        if (!at) continue;
        at.at.forEach((p, j) => pos.set(seq[j + 2], p));
        chairs.push({ ring: r, up: at.up });
        any = grew = true;
      }
    }
    if (!any) return null;
    extendRingSystem(mol, sys, pos);
    const depth = depthOnto(v.depth);
    // (a group axial to such a chair upright, up or down as the solid has it)
    const hints = new Map(v.hints);
    for (const { ring: r, up } of chairs)
      for (const { from, to, dir } of axialOut(mol, sys, r, solid3)) {
        const seen = { x: fit.x[0] * dir[0] + fit.x[1] * dir[1] + fit.x[2] * dir[2], y: fit.y[0] * dir[0] + fit.y[1] * dir[1] + fit.y[2] * dir[2] };
        const sign = seen.x * up.x + seen.y * up.y >= 0 ? 1 : -1;
        const here = pos.get(from)!;
        hints.set(from, new Map([...(hints.get(from) ?? new Map()), [to, { x: here.x + up.x * sign, y: here.y + up.y * sign }]]));
      }
    return { pos, depth, hints, cost: v.cost };
  };
  // (and only one that shows every stereocentre in the system as given, as
  // it is drawn: the cage's own, and those of the atoms where a ring fused
  // flat onto it joins it - laid beside the bond it shares with the cage, a
  // ring stands on one face of the cage there or the other, and only one is
  // the molecule: scopolamine's epoxide laid towards its three-carbon
  // bridge, not its N, was another)
  const inSys = new Set(sys.atoms);
  const coreAtoms = new Set(core.atoms);
  const solidAtoms = core.atoms.filter((a) => mol.neighbours[a].every((b) => !inSys.has(b) || coreAtoms.has(b)));
  const shows = (v: Omit<CageView, "other">) =>
    sys.atoms.every((a) => v.pos.has(a)) && keepsConfigurations(mol, sys.atoms, v.pos, v.depth);
  // (the cage seen from each of its best few sides, the rings fused flat
  // onto it: the one that reads best - a cage alike from several sides,
  // ibogaine's isoquinuclidine, leaves the rest room from one of them)
  let persp = onto(view);
  let perspFaults = Infinity;
  let perspChairs = false;
  let seen: CageView = view;
  let rankedBy = Infinity;
  const tried: { v: CageView; p: NonNullable<ReturnType<typeof onto>>; chairs: boolean; by: number }[] = [];
  const keyOf = (v: Omit<CageView, "other">) => core.atoms.map((a) => `${Math.round(v.pos.get(a)!.x * 20)},${Math.round(v.pos.get(a)!.y * 20)}`).join(";");
  const looked = new Set<string>();
  const ranked = [view, ...[1, 2, 3].flatMap((rank) => projectCage(mol, core, rank) ?? [])];
  // (and, where it has views as good as its best from its other side too -
  // adamantane - those, to choose among by what hangs from them)
  const alike = tiedViews(mol, core);
  for (const v of [...ranked, ...alike]) {
    const key = keyOf(v);
    if (looked.has(key)) continue;
    looked.add(key);
    const rank = ranked.indexOf(v);
    let flatShows = false;
    for (const chairs of [false, true]) {
      const p = chairs ? ontoChairs(v) : onto(v);
      if (!p) continue;
      // (the chairs taken unless they read clearly worse: a fusion drawn as
      // it is - a preference among these, not against flat or the whole;
      // and only from a view the rings laid flat read as given from too)
      if (!chairs) flatShows = shows(p);
      if (chairs && !flatShows) continue;
      const f = shows(p) ? flatCost(mol, sys, p.pos, p.depth, true) : Infinity;
      const by = f - (chairs ? 1 : 0);
      if (f < Infinity) tried.push({ v, p, chairs, by });
      if (rank < 0) continue;
      if (by < rankedBy - 1e-9) [seen, persp, perspFaults, perspChairs, rankedBy] = [v, p, f, chairs, by];
    }
  }
  // (the cage alone in perspective before the whole, its fused rings flat
  // and wedged as a chemist draws them, unless the whole reads far better)
  // (a ring with a double bond in it is drawn flat: where the cage alone
  // can be drawn so, such rings flat onto it, the whole is no solid -
  // gelsemine's oxindole, its benzene ring otherwise foreshortened)
  const flatOutside = rings.some((r) => !r.every((a) => coreAtoms.has(a)) && r.some((a, k) => orderOf(mol, a, r[(k + 1) % r.length]) === 2));
  const wholeAllowed = !(flatOutside && perspFaults < Infinity);
  if (whole && wholeAllowed && (asWhole || ((asSolid || wholeFaults < flatFaults - 1) && wholeFaults < perspFaults - 3))) return { ...whole, solid: true };
  // (and not where a ring fused onto the cage is drawn as the chair the
  // solid has it as: that is how the fusion is drawn)
  const wholeToo = !!whole && wholeAllowed && !perspChairs;
  if (perspFaults >= flatFaults - 1 && !(asSolid && perspFaults < Infinity)) {
    if (asSolid && whole && wholeAllowed) return { ...whole, solid: true };
    return { ...flat, solidToo: !!whole || perspFaults < Infinity, wholeToo };
  }
  // (an atom of the cage bonded to a ring fused flat onto it shows its
  // configuration by a wedge, as a flat ring's atoms do: its bond into that
  // ring lies where the flat ring puts it, not where the solid would - and
  // seen from its other side, for a mirrored frame, only so too)
  // (seen from its other side the same way, its fused rings chairs where they were)
  const other = seen.other && ((perspChairs && ontoChairs(seen.other)) || onto(seen.other));
  // (and each other view as good by the system's own measure, to choose
  // among by what hangs from it: adamantane alike from its sides, a ring
  // fused on it leaves the gem-dimethyl room from some of them only; and
  // each within CAGE_VIEW_MARGIN of it, taken only where what hangs from
  // it reads better by that much, as a cage's next textbook views are -
  // the system's own measure sees none of the H's and labels round it:
  // ibogaine's isoquinuclidine from its best side by that measure put the
  // H at its junction against the indole's NH)
  const otherOf = (t: (typeof tried)[number]) => {
    const o = t.v.other && ((t.chairs && ontoChairs(t.v.other)) || onto(t.v.other));
    return o && shows(o) ? { other: o } : {};
  };
  const ties = tried.filter((t) => t.v !== seen && t.by < rankedBy + CAGE_VIEW_MARGIN);
  const views: CageView[] = [
    { ...persp, ...(other && shows(other) ? { other } : {}) },
    ...ties.map((t) => ({ ...t.p, ...otherOf(t), ...(Math.abs(t.by - rankedBy) < 1e-6 ? { tied: true as const } : {}) })),
  ];
  return { pos: persp.pos, depth: persp.depth, hints: persp.hints, solidAtoms, ...(other && shows(other) ? { other } : {}), ...(ties.length ? { views } : {}), wholeToo };
}

/** A ring system laid flat, by its rings - or, a bridge crowding or crossing the ring it spans, the bridge across that ring's face. */
/**
 * A macrocycle bridged across small rings, laid out from each of those
 * small rings in turn - each regular, the macrocycle round it - eased, and
 * the one that reads best of those that keep its double bonds as given; or
 * none. Its macrocycle laid round a small ring takes no shape of its own
 * (`ringSystemVariants`), so it is worked out once for the system and
 * offered for each shape that crowds or stretches it.
 */
function fromSmallRings(mol: Molecule, sys: RingSystem): Map<number, Point> | null {
  // (a copy each time: what is set from it may be moved)
  if (smallRingsFirst.has(sys)) {
    const kept = smallRingsFirst.get(sys)!;
    return kept && new Map(kept);
  }
  const rings = sys.rings.map((r) => mol.rings[r]);
  const cost = (pos: Map<number, Point>) => flatCost(mol, sys, pos) + 20 * misshapen(mol, sys, pos) + 3 * narrowGap(mol, sys, pos);
  let best: Map<number, Point> | null = null;
  let least = Infinity;
  for (let k = 0; k < sys.rings.length; k++) {
    const ring = rings[k];
    if (ring.length >= 9 || !rings.some((q) => q.length >= 9 && sharesThreeAtoms(q, ring))) continue;
    const trial = placeRingSystem(mol, sys, 0, sys.rings[k]);
    if (flatCost(mol, sys, trial) >= 1 || narrowGap(mol, sys, trial)) {
      const eased = new Map(trial);
      regularize(mol, sys, eased);
      if (cost(eased) < cost(trial) - 1e-9) for (const [a, p] of eased) trial.set(a, p);
    }
    if (!keepsDoubleBonds(mol, trial)) continue;
    const c = cost(trial);
    if (c < least - 1e-9) {
      least = c;
      best = trial;
    }
    // (the first with nothing crowded or stretched will do)
    if (flatCost(mol, sys, trial) < 1) break;
  }
  smallRingsFirst.set(sys, best);
  return best && new Map(best);
}

/** Each bridged system's drawing from its small rings (`fromSmallRings`), once worked out. */
const smallRingsFirst = new WeakMap<RingSystem, Map<number, Point> | null>();

/** Whether each double bond given as cis or trans, its ends and refs all placed in `pos`, is drawn so. */
function keepsDoubleBonds(mol: Molecule, pos: ReadonlyMap<number, Point>): boolean {
  return mol.bonds.every((b) => {
    const st = b.stereo;
    if (!st || b.order !== 2) return true;
    const [r0, r1] = st.refs;
    const p = [b.a, b.b, r0, r1].map((a) => pos.get(a));
    if (p.some((q) => !q)) return true;
    const [a, c] = [p[0]!, p[1]!];
    const side = (q: Point) => Math.sign((c.x - a.x) * (q.y - a.y) - (c.y - a.y) * (q.x - a.x));
    return (side(p[2]!) === side(p[3]!)) === st.cis;
  });
}

/**
 * A system of a structure typed with no configuration drawn flat (openSolid.ts): with no depth - a bridge laid across a ring crosses it
 * plain - and, where it is bridged, each flat drawing `layoutFlat` weighs offered, to be chosen among with what hangs from it.
 */
function openFlat(mol: Molecule, sys: RingSystem): SystemLayout {
  const tried: Map<number, Point>[] = [];
  const laid = layoutFlat(mol, sys, undefined, tried);
  const clear = onOneSide(mol, sys, laid.pos).length ? ringLaidClear(mol, sys) : null;
  if (clear) return { pos: clear.pos };
  if (laid.hints || laid.exits) return laid;
  const flats = distinctFlats([laid.pos, ...tried], sys.atoms);
  return flats.length > 1 ? { pos: flats[0], flats } : { pos: laid.pos };
}

/**
 * The atoms from which a ring has no shape a reader knows by sight. A ring of five is an envelope, one of six a chair or a boat, one of
 * seven a chair, and a cage of such rings is read in space by them, its centres by where their bonds stand. A ring of eight or more has
 * several shapes and none that is its own: drawn in space, nothing in it says which bond comes forward.
 */
const UNFAMILIAR_RING = 8;

/**
 * Whether a system is one a reader takes in flat, not as a solid: with a ring of `UNFAMILIAR_RING` atoms or more in it, or with a ring
 * fused by a side beside its cage (cageSeen `ringsFusedOn`). A cage alone - camphor, cocaine, adamantane, whatever hangs from it - is one
 * shape, known as a whole, as is one whose rings all share more than a side with the rest (aconitine); with rings fused on beside it, it is
 * part of a skeleton whose other rings are read flat, and seen in space each of them is seen from a side.
 */
function readFlat(mol: Molecule, sys: RingSystem): boolean {
  const rings = sys.rings.map((r) => mol.rings[r]);
  return rings.some((r) => r.length >= UNFAMILIAR_RING) || ringsFusedOn(rings).length > 0;
}

/**
 * Whether a system drawn as a solid is asked for its flat drawing at all (`solidsOpened`): one a reader takes in flat (`readFlat`), with a
 * stereocentre given in it, and not one drawn as a cage (`drawnAsCage`), its every ring bridged - that one is left in space however clear
 * its flat drawing would be.
 */
export function askedFlat(mol: Molecule, sys: RingSystem): boolean {
  return !mol.input.cagesAsSolids && !drawnAsCage(mol, sys) && readFlat(mol, sys) && sys.atoms.some((a) => mol.tetra.has(a));
}

/**
 * The first flat drawing (`openFlat`) of a system with nothing at fault and no bond crossing another; null where it has none. The room
 * its bonds out of it have is not asked here: the finished drawing says (`solidsOpened`).
 */
function clearFlat(mol: Molecule, sys: RingSystem): SystemLayout | null {
  const { flats, ...laid } = openFlat(mol, sys);
  const pos = (flats ?? [laid.pos]).find((f) => flatCost(mol, sys, f, undefined, false, true) < 1);
  return pos ? { ...laid, pos } : null;
}

export function layoutFlat(given: Molecule, sys: RingSystem, variant?: number, tried?: Map<number, Point>[]): SystemLayout {
  // (as laid out already in choosing its rings)
  const kept = variant == null ? keptFlat(given, sys) : null;
  if (kept) return kept;
  // (a one-atom bridge across a ring of five or six drawn inside it, the ring round it regular: bridgeInside.ts)
  const mol = bridgedInside(given, sys);
  const units = insideUnits(mol, sys);
  if (units.length) return laidInside(mol, sys, units, variant);
  let flat = placeRingSystem(mol, sys, variant ?? 0);
  const rings = sys.rings.map((r) => mol.rings[r]);
  const bridged = bridgedRings(rings);
  // how it reads, flat - its rings' shapes counted as well as its faults,
  // and each gap too narrow for the groups either side of it (narrowGap) -
  // and, with a fault in it (a crowded atom, a stretched bond, such a gap),
  // tried eased toward rings of their own shape, atoms kept clear, where
  // that is better
  const cost = (pos: Map<number, Point>) =>
    flatCost(mol, sys, pos) + 20 * misshapen(mol, sys, pos) + 3 * narrowGap(mol, sys, pos);
  const eased = (pos: Map<number, Point>) => {
    if (flatCost(mol, sys, pos) < 1 && !narrowGap(mol, sys, pos)) return pos;
    const trial = new Map(pos);
    regularize(mol, sys, trial);
    return cost(trial) < cost(pos) - 1e-9 ? trial : pos;
  };
  // a fused system too (two rings fused on neighbouring sides of a third,
  // meeting at their shared atom closer than their own angles allow -
  // saxitoxin's five-membered rings - the gap between them opened)
  if (!bridged && !rings.some((r) => isMacrocycle(mol, r))) flat = eased(flat);
  // a macrocycle bridged across a small ring - a 2,5-bridged
  // tetrahydropyran, a paracyclophane - that crowds or stretches it as
  // placed: laid from each of its rings in turn, the small ring regular and
  // the macrocycle round it taking the strain (GR-3.3.4), where that reads
  // better and keeps its double bonds as given
  const large = rings.some((r) => r.length >= 9);
  // a bridged system laid flat from each of its rings in turn: which ring
  // stays regular and which arcs round it decides whether it reads
  if (bridged && !large) {
    flat = eased(flat);
    tried?.push(flat);
    // (which ring stays regular counting the room its bonds out of it leave, as well)
    const roomed = (pos: Map<number, Point>) => cost(pos) + flatCost(mol, sys, pos, undefined, true) - flatCost(mol, sys, pos);
    let least = roomed(flat);
    for (const r of sys.rings) {
      const trial = eased(placeRingSystem(mol, sys, variant ?? 0, r));
      tried?.push(trial);
      const c = roomed(trial);
      if (c < least - 1e-9) {
        least = c;
        flat = trial;
      }
    }
    // where that crowds or stretches it (morphine, artemisinin): the fused
    // rings flat and regular, the bridge across the face of one
    if (least >= 1) {
      const across = bridgeAcross(mol, sys);
      if (across) tried?.push(across.pos);
      if (across && flatCost(mol, sys, across.pos, across.depth) < least) return across;
    }
  }
  // (a large ring closed round from two small ones: the two groups that would meet there turned apart)
  const ways = roundFromSmall(mol, sys)?.[variant ?? 0].ways;
  return ways?.size ? { pos: flat, hints: ways } : { pos: flat };
}

/**
 * Whether the bond from `from` to `to` keeps the length the drawing of its ring system gave it while the rest is moved clear: a
 * group's first bond off a one-atom bridge drawn inside its ring, held straight out across the ring (bridgeInside `insideExits`).
 */
function lengthHeld(mol: Molecule, from: number, to: number): boolean {
  return heldExits.get(to) === from && exitLengths.has(to) && insideBridges(mol).has(from);
}

/**
 * The molecule with the system's rings those it is drawn from with each one-atom bridge across a ring of five or six inside that ring
 * (bridgeInside `onMainRings`): where such bridges are drawn so - not in a system drawn as a cage - and the system has one; else the
 * molecule as it is.
 */
function bridgedInside(mol: Molecule, sys: RingSystem): Molecule {
  if (!inside.on || insideUnits(mol, sys).length || (!mol.input.ringsFlat && drawnAsCage(mol, sys))) return mol;
  const units = bridgesInside(mol, sys);
  if (units.length) inside.engaged = true;
  return onMainRings(mol, sys, units);
}

/** The molecule with every system that has a one-atom bridge to draw inside its ring given its main ring (`bridgedInside`), each system's flat drawing kept for it. */
function withBridgesInside(mol: Molecule): Molecule {
  const out = mol.systems.reduce((m, sys) => bridgedInside(m, sys), mol);
  if (out !== mol) keptFlatsFor(mol, out);
  return out;
}

/**
 * A system with one-atom bridges across rings of five or six laid flat with each inside its ring (bridgeInside.ts): from each of its
 * rings but the small ones inside in turn - which ring the rest is fused onto decides whether it reads - the main rings regular,
 * each bridge `BRIDGE_IN` inside, eased where it has a fault, the one that reads best kept, its rings' shapes and the room its bonds
 * out leave counted, as a bridged system's. Each bridge in front of its ring or behind it as its stereocentres say, and a group on
 * one held straight out from it across the ring.
 */
function laidInside(mol: Molecule, sys: RingSystem, units: readonly BridgeInside[], variant?: number): SystemLayout {
  const cost = (pos: Map<number, Point>) => flatCost(mol, sys, pos) + 20 * misshapen(mol, sys, pos) + 3 * narrowGap(mol, sys, pos);
  const roomed = (pos: Map<number, Point>) => cost(pos) + flatCost(mol, sys, pos, undefined, true) - flatCost(mol, sys, pos);
  // (a bicycle on its own has nothing to give to: its main ring stays regular)
  const eased = (pos: Map<number, Point>) => {
    if (sys.rings.length === 2 || (flatCost(mol, sys, pos) < 1 && !narrowGap(mol, sys, pos))) return pos;
    const trial = new Map(pos);
    regularize(mol, sys, trial);
    setInside(units, trial);
    return cost(trial) < cost(pos) - 1e-9 ? trial : pos;
  };
  const inner = new Set(units.map((u) => u.kept));
  const mains = units.map((u) => mainRingIndex(mol, sys, u));
  let flat: Map<number, Point> | null = null;
  let least = Infinity;
  for (const r of [...mains, ...sys.rings.filter((r) => !inner.has(r) && !mains.includes(r))]) {
    const trial = eased(setInside(units, placeRingSystem(mol, sys, variant ?? 0, r)));
    const c = roomed(trial);
    if (c < least - 1e-9) [flat, least] = [trial, c];
  }
  const { hints, exits } = insideExits(mol, sys, units, flat!);
  return { pos: flat!, depth: insideDepth(mol, sys, units, flat!, exits), hints, exits };
}

/**
 * How far an atom's ink reaches to its left and right, in bond lengths, as
 * the drawing sets it: a carbon's nowhere (its bonds end at it); a label's
 * first letter centred on it, about 0.45 across, and the rest of its symbol
 * after it; an H beside it - where the drawing puts it (`hydrogenSpot`),
 * half a bond off - 0.2 beyond that, and its count after it; a charge's
 * circle to the right. (An H under or over it reaches no further across.)
 */
export function inkReach(mol: Molecule, a: number, pos: ReadonlyMap<number, Point>): { left: number; right: number } {
  // (a star at a pi system's centre is drawn as nothing)
  const labelled = (mol.el[a] !== "C" && mol.el[a] !== "*") || mol.charge[a] !== 0;
  if (!labelled) return { left: 0, right: 0 };
  // (a charged carbon is a bare vertex, its charge beside it)
  const symbol = mol.el[a] === "C" ? 0 : mol.el[a].length;
  let left = symbol ? 0.25 : 0;
  let right = symbol ? 0.25 + 0.4 * (symbol - 1) : 0;
  if (symbol && mol.hs[a] > 0) {
    const at = pos.get(a)!;
    const h = mol.neighbours[a].length
      ? hydrogenSpot(
          mol.neighbours[a].map((b) => {
            const p = pos.get(b)!;
            const d = dist(p, at) || 1;
            return { x: (p.x - at.x) / d, y: (p.y - at.y) / d };
          }),
          mol.input.atoms[a]?.labelSide,
        )
      : { x: 0.5, y: 0 };
    const beyond = Math.abs(h.x) + 0.2 + (mol.hs[a] > 1 ? 0.3 : 0);
    if (h.x < 0) left = Math.max(left, beyond);
    else if (h.x > 0) right = Math.max(right, beyond);
    // (under or over it, its count follows it)
    else right = Math.max(right, 0.2 + (mol.hs[a] > 1 ? 0.3 : 0));
  }
  if (mol.charge[a] !== 0) right += 0.4;
  return { left, right };
}

/**
 * Tries each single bond the other way round, and the two groups on a ring
 * atom (`swaps`: the atom, then each group's first atom) each the other's
 * way, keeping what scores better, until nothing does - erythromycin's
 * tertiary OH turned up out of its sugar's way, its methyl across. Each
 * round tries every move from the drawing as it stands and takes the best
 * (`bestMove`). Then, `deep`, each small side turned over is tried with
 * each bond within it turned back as well: what hangs on it - a
 * carboxyl's C=O, up - set right again, where turning the side alone would
 * put it wrong; and if that helps, single bonds again.
 */
export function improve(
  mol: Molecule,
  start: Grown,
  startScore: number,
  flips: [number, number][],
  sides: Map<string, number>,
  score: Score,
  deep = false,
  swaps: [number, number, number][] = [],
): { pos: Grown; score: number } {
  let pos = start;
  let current = startScore;
  const order = byMove(mol);
  const pair = pairByStructure(mol);
  const flipKeys = flips.map(([a, b]) => ({ kind: 0, atoms: pair(a, b), step: 0 }));
  const swapKeys = swaps.map(([a, b, c]) => ({ kind: 1, atoms: [a, ...pair(b, c)], step: 0 }));
  const singly = () => {
    for (let round = 0; round < MOVE_ROUNDS; round++) {
      const best = bestMove(order);
      flips.forEach(([a, b], k) => {
        const trial = new Map(pos);
        flip(mol, trial, a, b, sides);
        const s = score(trial, Math.min(current - 1e-6, best.under()));
        if (s < current - 1e-6) best.offer(trial, s, flipKeys[k]);
      });
      swaps.forEach(([a, b, c], k) => {
        const trial = new Map(pos);
        const at = trial.get(a)!;
        const tb = angleOf(sub(trial.get(b)!, at));
        const tc = angleOf(sub(trial.get(c)!, at));
        const sb = sideAtoms(mol, a, b);
        const sc = sideAtoms(mol, a, c);
        turnSide(trial, sb, at, tc - tb);
        turnSide(trial, sc, at, tb - tc);
        const s = score(trial, Math.min(current - 1e-6, best.under()));
        if (s < current - 1e-6) best.offer(trial, s, swapKeys[k]);
      });
      const found = best.found();
      if (!found) break;
      pos = found.pos;
      current = found.score;
    }
  };
  // a side turned over and a bond within it turned back: the best pair
  const doubly = () => {
    const best = bestMove(order);
    flips.forEach(([a, b], k) => {
      const beyondB = sides.get(`${a}>${b}`) ?? 0;
      const beyondA = sides.get(`${b}>${a}`) ?? 0;
      if (Math.min(beyondA, beyondB) > SMALL_SIDE) return;
      const [from, to] = beyondB <= beyondA ? [a, b] : [b, a];
      const moved = new Set(sideAtoms(mol, from, to));
      const trial = new Map(pos);
      flip(mol, trial, a, b, sides);
      flips.forEach(([c, d], j) => {
        if ((c === a && d === b) || !moved.has(c) || !moved.has(d)) return;
        const again = new Map(trial);
        flip(mol, again, c, d, sides);
        const s = score(again, Math.min(current - 1e-6, best.under()));
        if (s < current - 1e-6) best.offer(again, s, { kind: 2, atoms: [...flipKeys[k].atoms, ...flipKeys[j].atoms], step: 0 });
      });
    });
    const found = best.found();
    if (found) {
      pos = found.pos;
      current = found.score;
    }
    return found != null;
  };
  singly();
  for (let round = 0; deep && round < 2 && doubly(); round++) singly();
  return { pos, score: current };
}

/** How many moves a drawing is set right by at most, one a round (`improve`, `rejoin`, `untangle`, `faceSugars`, `roomForHydrogens`, `settleFans`). */
const MOVE_ROUNDS = 60;

/** How much two scores may differ and still be as good: a drawing measures the same in any order of its atoms only to rounding. */
const AS_GOOD = 1e-9;

/**
 * A move by what it does, to tell moves as good apart: its kind, the atoms
 * it moves about (a bond's two either way round sorted by structure; the
 * end turned about first, where it matters), and the step it takes.
 */
type MoveKey = { kind: number; atoms: readonly number[]; step: number };

/**
 * Moves as good compared by what they do: their kind, then their atoms'
 * classes (ranks.ts), then their step, and last their atoms' canonical
 * ranks - never by the order the bonds and atoms are listed in.
 */
function byMove(mol: Molecule): (p: MoveKey, q: MoveKey) => number {
  const c = atomClasses(mol);
  let canon: number[] | null = null;
  return (p, q) => {
    if (p.kind !== q.kind) return p.kind - q.kind;
    if (p.atoms.length !== q.atoms.length) return p.atoms.length - q.atoms.length;
    for (let i = 0; i < p.atoms.length; i++) if (c[p.atoms[i]] !== c[q.atoms[i]]) return c[p.atoms[i]] - c[q.atoms[i]];
    if (p.step !== q.step) return p.step - q.step;
    canon ??= canonicalRanks(mol);
    for (let i = 0; i < p.atoms.length; i++) if (canon[p.atoms[i]] !== canon[q.atoms[i]]) return canon[p.atoms[i]] - canon[q.atoms[i]];
    return 0;
  };
}

/** Two atoms either way round, sorted by structure. */
function pairByStructure(mol: Molecule): (a: number, b: number) => [number, number] {
  const same = byStructure(mol);
  return (a, b) => (same(a, b) <= 0 ? [a, b] : [b, a]);
}

/**
 * The best of the moves tried from one drawing: the one that scores
 * lowest, moves as good by `order` - each round of a step that sets a
 * drawing right takes it, rather than the first that helps, which would
 * go by the order the bonds are listed in.
 */
function bestMove(order: (p: MoveKey, q: MoveKey) => number) {
  let found: { pos: Grown; score: number; key: MoveKey } | null = null;
  const beats = (score: number, key: MoveKey) =>
    !found || score < found.score - AS_GOOD || (score <= found.score + AS_GOOD && order(key, found.key) < 0);
  return {
    offer(pos: Grown, score: number, key: MoveKey): void {
      if (beats(score, key)) found = { pos, score, key };
    },
    /**
     * Whether a move would be taken over the best so far: a costlier test
     * of it (the bonds it crosses) need only be made then - the best that
     * passes it is the same, whatever order the moves are tried in.
     */
    wouldTake: beats,
    /** What a move's score must not lie above to be taken over the best so far (`Score`'s `under`). */
    under: () => (found ? found.score + AS_GOOD : Infinity),
    found: () => found,
  };
}

/** A turn by `t` degrees as a move's step: the smaller first, then the way round against the clock before the other. */
function turnStep(t: number): number {
  return 2 * Math.abs(t) + (t < 0 ? 1 : 0);
}

/** How many bonds cross in a drawing of `bonds` (`segmentsCross`, each bond's ends read once). */
function crossingsOf(bonds: readonly [number, number][], p: Grown): number {
  const at = new Float64Array(4 * bonds.length);
  bonds.forEach(([a, b], i) => {
    const [u, v] = [p.get(a)!, p.get(b)!];
    at[4 * i] = u.x;
    at[4 * i + 1] = u.y;
    at[4 * i + 2] = v.x;
    at[4 * i + 3] = v.y;
  });
  let count = 0;
  for (let i = 0; i < bonds.length; i++) count += crossedAfter(bonds, at, i);
  return count;
}

/** How many of the bonds after the `i`th cross it, each bond's ends at `at` (`crossingsOf`). */
function crossedAfter(bonds: readonly [number, number][], at: Float64Array, i: number): number {
  const [a, b] = bonds[i];
  const ax = at[4 * i];
  const ay = at[4 * i + 1];
  const bx = at[4 * i + 2];
  const by = at[4 * i + 3];
  let count = 0;
  for (let j = i + 1; j < bonds.length; j++) {
    const cx = at[4 * j];
    const cy = at[4 * j + 1];
    const dx = at[4 * j + 2];
    const dy = at[4 * j + 3];
    // (its two ends on the two sides of this one's line, as few bonds' are; then this one's on the two sides of its)
    const c = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const d = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
    if (!((c > 0 && d < 0) || (c < 0 && d > 0))) continue;
    const u = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
    const v = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
    if (!((u > 0 && v < 0) || (u < 0 && v > 0))) continue;
    const [e, f] = bonds[j];
    if (a !== e && a !== f && b !== e && b !== f) count++;
  }
  return count;
}

/**
 * A move tried from a drawing (`roomForHydrogens`): its score, measured no further than shows it to lie above `under`; the drawing
 * it leaves, where that scores lower than the one moved from (none else: it is not taken); and, once asked, how many bonds cross in
 * it and whether a bond runs through a label it carries.
 */
type Tried = { trial: Grown | null; s: number; under: number; crossings?: number; through?: boolean };

/** What `of` reads of a drawing, read once of each: a step that sets a drawing right comes back to the same ones. */
function readOnce<T>(of: (pos: Grown) => T): (pos: Grown) => T {
  const had = new WeakMap<Grown, { value: T }>();
  return (pos) => {
    let was = had.get(pos);
    if (!was) had.set(pos, (was = { value: of(pos) }));
    return was.value;
  };
}

/** The most atoms a side turned over may have and still be set right within. */
const SMALL_SIDE = 10;

/** How little a main chain turns at an atom, to run straight on through it. */
const STRAIGHT_ON = rad(1);

/**
 * A piece turned so that its peptide main chain (`levelChainOf`, in order from its N end) runs level, left to right: the longest stretch
 * of its bonds that touch no ring - the zigzag grown, proline's ring left out - by the line through its first bond's middle and its
 * last's, a zigzag's axis - of the longest part of it that is one zigzag, where the chain runs straight on through an atom of four
 * bonds (semaglutide's second residue's alpha carbon) and its line steps up or down there. Not a cyclic peptide's: its ring is never
 * turned for its tail (`tailLaid`).
 */
function setLevel(mol: Molecule, chain: readonly number[], pos: Grown): void {
  const stretch = levelStretch(mol, chain);
  if (!stretch) return;
  const way = (k: number) => angleOf(sub(pos.get(chain[k + 1])!, pos.get(chain[k])!));
  let best = stretch;
  let parts = 0;
  for (let k = stretch[0] + 1, from = stretch[0]; k <= stretch[1]; k++) {
    if (k < stretch[1] && Math.abs(wrap(way(k) - way(k - 1))) > STRAIGHT_ON) continue;
    if (k - from >= 2 && k - from > parts) [best, parts] = [[from, k], k - from];
    from = k;
  }
  const mid = (k: number) => {
    const p = pos.get(chain[k])!;
    const q = pos.get(chain[k + 1])!;
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  };
  const turn = -angleOf(sub(mid(best[1] - 1), mid(best[0])));
  if (Math.abs(turn) < 1e-12) return;
  const c = ownMath.cos(turn);
  const sn = ownMath.sin(turn);
  for (const [a, p] of pos) pos.set(a, { x: p.x * c - p.y * sn, y: p.x * sn + p.y * c });
}

/**
 * The longest stretch of a peptide's main chain on no ring, two bonds long or more, by the places along the chain of its first and last
 * atoms; where there is none - every residue a proline - the two bonds of the carbonyl carbon nearest the chain's middle, from one
 * proline's ring to the next's.
 */
function levelStretch(mol: Molecule, chain: readonly number[]): [number, number] | null {
  let best: [number, number] | null = null;
  for (let i = 0, from = 0; i <= chain.length - 1; i++) {
    const ok = i + 1 < chain.length && mol.systemOf[chain[i]] < 0 && mol.systemOf[chain[i + 1]] < 0;
    if (ok) continue;
    if (i - from >= 2 && (!best || i - from > best[1] - best[0])) best = [from, i];
    from = i + 1;
  }
  if (best) return best;
  const off = (k: number) => Math.abs(k - (chain.length - 1) / 2);
  const between = [...chain.keys()].slice(1, -1).filter((k) => mol.systemOf[chain[k]] < 0);
  const middle = between.sort((p, q) => off(p) - off(q) || p - q)[0];
  return middle == null ? null : [middle - 1, middle + 1];
}

/**
 * A peptide's main chain through a proline laid level on both sides of it (`laidOutOnce`, as grown, before `setLevel`): its longest
 * stretch on no ring (`levelStretch`) kept as grown, and the chain on from it, on either side where a proline is, laid on as a zigzag
 * in the same phase (`zigzagOn`): the proline's N-to-alpha-carbon bond along the zigzag's axis, 150 degrees at both, its ring on the
 * side away from the chain's turns there - and so from the C=O's on either side of it; a proline the chain ends on, its bond out on
 * its pentagon's bisector. A side with no proline is left as grown, and so is one with a ring other than a pentagon on two atoms
 * along the chain, or with an atom held where it is.
 */
function prolineLaid(mol: Molecule, chain: readonly number[], pos: Grown, held: (atoms: readonly number[]) => boolean): void {
  const stretch = levelStretch(mol, chain);
  if (!stretch) return;
  const [from, to] = stretch;
  const at = (v: number) => pos.get(v)!;
  const way = (a: number, b: number) => angleOf(sub(at(b), at(a)));
  // (the rings two atoms next to each other along a part of the chain share: a proline's pentagon)
  const shared = (part: readonly number[]) => part.slice(1).flatMap((v, i) => mol.ringsOf[part[i]].filter((q) => mol.ringsOf[v].includes(q)));
  const sides: [number, number[], number][] = [
    [chain[to - 1], chain.slice(to), chain[to - 2]],
    [chain[from + 1], chain.slice(0, from + 1).reverse(), chain[from + 2]],
  ];
  for (const [r, tail, before] of sides) {
    const rings = shared(tail);
    if (tail.length < 2 || !rings.length || rings.some((q) => mol.rings[q].length !== 5) || held(sideAtoms(mol, r, tail[0]))) continue;
    // (the N end's N laid on the zigzag as the rest: the chain's left end)
    const on = zigzagOn(mol, r, tail, pos, false);
    if (!on) continue;
    // (the first atom turning the other way from the stretch's last, as a zigzag runs on)
    const turned = Math.sign(wrap(way(r, tail[0]) - way(before, r))) || 1;
    for (const [a, p] of on.lay(-turned)) pos.set(a, p);
  }
}

/** How near 30 degrees above or below level a bond of a peptide's main chain lies, grown in a frame, to count as level (`laidOutOnce`). */
const LEVEL_WITHIN = rad(1);

/**
 * A cyclic peptide's tail laid as a regular zigzag (`laidOutOnce`), its ring and all on the ring's side where the drawing set them.
 * The tail is the piece's peptide main chain (`levelChainOf`, `chain`) where it leaves a macrocycle at one end by a bond on no ring,
 * and all on its side of that bond: oxytocin's Pro-Leu-Gly-NH2, a lipopeptide's acylated end. On from that bond, kept as drawn, each
 * atom along the chain turns the chain by 60 degrees, the other way from the atom before, a proline's N-to-alpha-carbon bond along
 * the zigzag's axis (`zigzagOn`). Of the two ways the zigzag can start - its first atom turning one way or the other - those that add
 * no fault, crowd no label more, leave no centre's marks stating less (`drawnFlaws`), bend no atom more by either angle instrument
 * (`trigonalBends`, `bisectorMisses`, which leaves a proline's N and alpha carbon on the chain unread) and lay the tail's backbone,
 * residue by residue, no further from level on average than it lay are kept, and of those the one whose tail runs nearest the line it
 * ran along before is taken; where neither is kept, the tail stays as drawn. The tail is not laid level: the ring's own drawing sets
 * the line it leaves by, and a tail that would leave it steeper than it lay stays as it was. But where the bond it leaves by lies off
 * its ring atom's bisector (a turn there gave it room, every bond of it then off the lattice: oxytocin's, 20 degrees), the tail is
 * also laid on from that bond set on the bisector, either way; one of those that passes as above, however steep, is taken first, the
 * more level of the two.
 */
function tailLaid(mol: Molecule, chain: readonly number[], pos: Grown, flaws: Flaws, bend: BendMeter, held: (atoms: readonly number[]) => boolean): void {
  const onChain = new Set(chain);
  const macro = (v: number) => mol.ringsOf[v].some((r) => mol.rings[r].length >= MACROCYCLE);
  // (a bond out of the chain at one of its ends, on no ring, with a macrocycle on its far side)
  const anchorOf = (end: number) =>
    mol.neighbours[end].find((r) => {
      if (onChain.has(r)) return false;
      const far = new Set(sideAtoms(mol, end, r));
      return !mol.linked[end].some((v) => v !== r && far.has(v)) && [...far].some(macro);
    });
  const anchors = [chain[0], chain[chain.length - 1]].map(anchorOf);
  if ((anchors[0] == null) === (anchors[1] == null)) return;
  const tail = anchors[0] != null ? [...chain] : [...chain].reverse();
  const r = (anchors[0] ?? anchors[1])!;
  const side = sideAtoms(mol, r, tail[0]);
  if (side.some((v) => !pos.has(v) || macro(v)) || held(side)) return;
  const on = zigzagOn(mol, r, tail, pos);
  if (!on) return;
  const { lay: laid, turnedBefore } = on;
  // (and where the bond it leaves the ring by lies off its ring atom's bisector, the tail turned onto the bisector first and laid on
  // from there, either way)
  const fromRing = mol.neighbours[r].filter((v) => !side.includes(v) && mol.ringBonds.has(r < v ? `${r},${v}` : `${v},${r}`));
  const square: Grown[] = [];
  if (fromRing.length === 2) {
    const at = pos.get(r)!;
    const [u, v] = fromRing.map((q) => sub(pos.get(q)!, at)).map((d) => ({ x: d.x / ownMath.hypot(d.x, d.y), y: d.y / ownMath.hypot(d.x, d.y) }));
    const off = wrap(angleOf({ x: -(u.x + v.x), y: -(u.y + v.y) }) - angleOf(sub(pos.get(tail[0])!, at)));
    if (Math.abs(off) > rad(BENT)) {
      const turned = new Map(pos);
      for (const w of side) turned.set(w, add(at, rotate(sub(pos.get(w)!, at), off)));
      const onBisector = zigzagOn(mol, r, tail, turned);
      if (onBisector) square.push(onBisector.lay(1), onBisector.lay(-1));
    }
  }
  // (and laid on from its own first bond, that bond and the one it leaves the ring by kept as drawn: a tail the ring's drawing set
  // level already, but for its far end, hung there as grown - teixobactin's N-methyl end on its alpha carbon's bisector)
  const own = tail.length > 2 ? zigzagOn(mol, tail[0], tail.slice(1), pos) : null;
  const ownTrials = own ? [own.turnedBefore[0], -own.turnedBefore[0]].map(own.lay) : [];
  const worse = (f: readonly number[], than: readonly number[]) => [0, 1, 3].some((i) => f[i] > than[i] + 1e-9);
  const bentMore = (now: Map<number, number>, was: Map<number, number>) => [...now].some(([a, by]) => by > (was.get(a) ?? 0) + 1e-6);
  // how far the tail's backbone runs from level: residue by residue, from each alpha carbon to the next (from the ring's, where it
  // leaves from one), by the line through the middles of the first and last bonds between - a zigzag's axis, as the measure reads a
  // strand - on average
  const path = [r, ...tail];
  const alphas = path.flatMap((v, i) => (mol.residues.has(v) ? [i] : []));
  const tilt = (p: Grown) => {
    let sum = 0;
    for (let k = 1; k < alphas.length; k++) {
      const [i, j] = [alphas[k - 1], alphas[k]];
      const [a, b, c, d] = [p.get(path[i])!, p.get(path[i + 1])!, p.get(path[j - 1])!, p.get(path[j])!];
      const t = Math.abs(ownMath.atan2(c.y + d.y - a.y - b.y, c.x + d.x - a.x - b.x));
      sum += Math.min(t, Math.PI - t);
    }
    return alphas.length > 1 ? sum / (alphas.length - 1) : 0;
  };
  // (each read as drawn once, and only when a trial comes to it: the quicker first, the marks placed last)
  const tilted = tilt(pos);
  let bendsWere: [Map<number, number>, Map<number, number>] | null = null;
  let roughWas: readonly number[] | null = null;
  let was: readonly number[] | null = null;
  const moved = (trial: Grown) => [...side].some((v) => dist(trial.get(v)!, pos.get(v)!) > 1e-6);
  // (of the two that pass, the one whose tail runs nearest the line it ran along before, from its first atom to its last)
  const line = (p: Grown) => angleOf(sub(p.get(tail[tail.length - 1])!, p.get(tail[0])!));
  const passing = [...[turnedBefore[0], -turnedBefore[0]].map(laid), ...square, ...ownTrials]
    .filter((trial) => {
      if (!moved(trial) || (!square.includes(trial) && tilt(trial) > tilted + 1e-6)) return false;
      const [bends, misses] = (bendsWere ??= bend.eachAt(pos));
      const [b, m] = bend.eachAt(trial);
      if (bentMore(b, bends) || bentMore(m, misses)) return false;
      return !worse(flaws.rough(trial), (roughWas ??= flaws.rough(pos))) && !worse(flaws(trial), (was ??= flaws(pos)));
    })
    // (on the bisector before off it; then as level as it lay, or more)
    .sort((p, q) => Number(square.includes(q)) - Number(square.includes(p)) || tilt(p) - tilt(q) || Math.abs(wrap(line(p) - line(pos))) - Math.abs(wrap(line(q) - line(pos))));
  if (passing.length) for (const [a, p] of passing[0]) pos.set(a, p);
}

/**
 * A peptide's main chain laid on from a bond as a regular zigzag (`tailLaid`, `prolineLaid`): on from the bond `r`-`tail[0]`, kept as
 * drawn, each atom of `tail` turns the chain by 60 degrees, the other way from the atom before - but a proline's N and alpha carbon,
 * two atoms along the chain on one ring, turn it the same way, by 30 degrees each, so that the bond between them lies along the
 * zigzag's axis and the chain runs on beyond them along the same line, in the same phase (their bonds along the chain 24 degrees off
 * a regular pentagon's bisectors). Where the chain ends on the two, or their ring is not a pentagon, each turns it by half the ring's
 * angle there instead, the chain's bonds on the ring's bisectors. What hangs from each atom of the chain is carried with it, rigidly, as it hung off the chain before
 * (mirrored where the chain now turns the other way there): a lone group's first bond on its atom's bisector; at the chain's far end,
 * its groups at 120 degrees, carrying the zigzag on - but a free NH2 there, the N end's, hangs on its alpha carbon's bisector, its side
 * chain carrying the zigzag on, as grown, where `hangsFreeEnd` (a cyclic peptide's tail, `tailLaid`; a peptide's main chain laid
 * level runs on to its N end's N, `prolineLaid`); proline's ring with its N-to-alpha-carbon bond, on the side away from the chain's
 * turns there. `lay` lays it with the first atom turning anticlockwise (1) or clockwise (-1); `turnedBefore`, the way each atom turned
 * as drawn. Null where what hangs off the tail reaches back to `r`, or hangs from more than two atoms along it, or from two not next to
 * each other.
 */
function zigzagOn(
  mol: Molecule,
  r: number,
  tail: readonly number[],
  pos: Grown,
  hangsFreeEnd = true,
): { lay: (first: number) => Grown; turnedBefore: readonly number[] } | null {
  // what hangs off the chain, each by the chain atoms it is bonded to: one, or proline's N and alpha carbon
  const groups: { at: number[]; atoms: number[] }[] = [];
  const taken = new Set<number>([...tail, r]);
  for (const c of tail) {
    for (const s of mol.linked[c]) {
      if (taken.has(s)) continue;
      const atoms = [s];
      taken.add(s);
      for (let h = 0; h < atoms.length; h++) {
        for (const v of mol.linked[atoms[h]]) {
          if (v === r) return null;
          if (taken.has(v)) continue;
          taken.add(v);
          atoms.push(v);
        }
      }
      groups.push({ at: tail.filter((t) => atoms.some((v) => mol.linked[t].includes(v))), atoms });
    }
  }
  const k = (v: number) => tail.indexOf(v);
  const paired = groups.filter((g) => g.at.length === 2);
  if (groups.some((g) => g.at.length > 2 || (g.at.length === 2 && Math.abs(k(g.at[0]) - k(g.at[1])) !== 1))) return null;
  const pairAt = (i: number) => paired.find((g) => g.at.includes(tail[i]) && g.at.includes(tail[i + 1]));
  const onPair = (i: number) => (i + 1 < tail.length && pairAt(i)) || (i > 0 && pairAt(i - 1));
  const at = (v: number) => pos.get(v)!;
  const way = (from: number, to: number) => angleOf(sub(at(to), at(from)));
  // each atom's turn: by 60 degrees; by 30 at a proline's N and alpha carbon where the chain runs on beyond them; and at a pair the
  // chain ends on, or on a ring other than a pentagon, by half the ring's angle there as drawn, the chain's bonds on its bisectors
  const turn = tail.map((c, i) => {
    const g = onPair(i);
    if (!g) return Math.PI / 3;
    const p = Math.min(k(g.at[0]), k(g.at[1]));
    const other = tail[p] === c ? tail[p + 1] : tail[p];
    const ring = mol.ringsOf[c].map((q) => mol.rings[q]).find((q) => q.includes(other));
    if (ring?.length === 5 && p + 2 < tail.length) return Math.PI / 6;
    const s = mol.linked[c].find((v) => v !== other && ring?.includes(v));
    return s == null ? Math.PI / 3 : Math.abs(wrap(way(c, other) - way(c, s))) / 2;
  });
  // the way each atom turned as drawn: the way the chain turns there, or, at its far end, the way the zigzag would carry on
  const before = tail.map((c, i) => (i === 0 ? way(r, c) : way(tail[i - 1], c)));
  const turnedBefore: number[] = [];
  for (let i = 0; i < tail.length; i++) {
    if (i + 1 < tail.length) turnedBefore.push(Math.sign(wrap(way(tail[i], tail[i + 1]) - before[i])) || 1);
    else turnedBefore.push(pairAt(i - 1) ? turnedBefore[i - 1] : -turnedBefore[i - 1]);
  }
  const bond = tail.slice(1).reduce((sum, c, i) => sum + dist(at(tail[i]), at(c)), 0) / (tail.length - 1);
  const end = tail[tail.length - 1];
  const freeEnd =
    hangsFreeEnd &&
    tail.length > 1 &&
    mol.el[end] === "N" &&
    !groups.some((g) => g.at.includes(end)) &&
    [...mol.residues.values()].some((res) => res.n === end && res.alpha === tail[tail.length - 2] && res.previous < 0);
  const laid = (first: number): Grown => {
    const out = new Map(pos);
    const turns: number[] = [];
    for (let i = 0; i < tail.length; i++) turns.push(i === 0 ? first : pairAt(i - 1) ? turns[i - 1] : -turns[i - 1]);
    const ways: number[] = [];
    let w = before[0];
    for (let i = 0; i < tail.length; i++) {
      ways.push(w);
      if (i + 1 === tail.length) break;
      w += turns[i] * turn[i];
      const p = out.get(tail[i])!;
      out.set(tail[i + 1], { x: p.x + bond * ownMath.cos(w), y: p.y + bond * ownMath.sin(w) });
    }
    // a point carried from one frame to another: from an atom's place, the way into it and the way it turns as drawn, to the same
    // as laid
    const carry = (v: Point, from: Point, fromWay: number, fromTurn: number, to: Point, toWay: number, toTurn: number): Point => {
      const dx = v.x - from.x;
      const dy = v.y - from.y;
      const lx = dx * ownMath.cos(-fromWay) - dy * ownMath.sin(-fromWay);
      let ly = dx * ownMath.sin(-fromWay) + dy * ownMath.cos(-fromWay);
      if (fromTurn !== toTurn) ly = -ly;
      return { x: to.x + lx * ownMath.cos(toWay) - ly * ownMath.sin(toWay), y: to.y + lx * ownMath.sin(toWay) + ly * ownMath.cos(toWay) };
    };
    const swing = (atoms: readonly number[], about: Point, by: number) => {
      for (const v of atoms) {
        const p = out.get(v)!;
        const dx = p.x - about.x;
        const dy = p.y - about.y;
        out.set(v, { x: about.x + dx * ownMath.cos(by) - dy * ownMath.sin(by), y: about.y + dx * ownMath.sin(by) + dy * ownMath.cos(by) });
      }
    };
    for (const g of paired) {
      const [i, j] = [k(g.at[0]), k(g.at[1])].sort((p, q) => p - q);
      const [from, to] = [at(tail[i]), out.get(tail[i])!];
      const fromWay = way(tail[i], tail[j]);
      const toWay = angleOf(sub(out.get(tail[j])!, to));
      for (const v of g.atoms) out.set(v, carry(at(v), from, fromWay, turnedBefore[i], to, toWay, turns[i]));
    }
    tail.forEach((c, i) => {
      const own = groups.filter((g) => g.at.length === 1 && g.at[0] === c);
      if (!own.length) return;
      const to = out.get(c)!;
      for (const g of own) for (const v of g.atoms) out.set(v, carry(at(v), at(c), before[i], turnedBefore[i], to, ways[i], turns[i]));
      const firsts = own.map((g) => g.atoms.filter((v) => mol.linked[c].includes(v)));
      if (firsts.some((f) => f.length !== 1)) return;
      const towards = (g: number) => angleOf(sub(out.get(firsts[g][0])!, to));
      const back = ways[i] + Math.PI;
      if (i + 1 < tail.length) {
        // a lone group: its first bond on the bisector of the larger angle between the chain's two bonds
        if (own.length !== 1 || onPair(i)) return;
        const on = way2(back, angleOf(sub(out.get(tail[i + 1])!, to)));
        swing(own[0].atoms, to, wrap(on - towards(0)));
      } else if (own.length <= 2) {
        // at the far end: the zigzag carried on, and the other group 120 degrees from it
        const on = ways[i] + turns[i] * turn[i];
        const off = ways[i] - turns[i] * (Math.PI / 3);
        const order = own.length === 2 && Math.abs(wrap(towards(1) - on)) < Math.abs(wrap(towards(0) - on)) ? [1, 0] : [0, 1];
        swing(own[order[0]].atoms, to, wrap(on - towards(order[0])));
        if (own.length === 2) swing(own[order[1]].atoms, to, wrap(off - towards(order[1])));
      }
    });
    // (a free NH2 at the far end - the N end's, bonded to its alpha carbon alone - hangs on that carbon's bisector, as grown, and the
    // side chain carries the zigzag on in its place)
    const [c, n] = tail.slice(-2);
    const own = groups.filter((g) => g.at.length === 1 && g.at[0] === c);
    const root = own.length === 1 ? own[0].atoms.filter((v) => mol.linked[c].includes(v)) : [];
    if (freeEnd && root.length === 1 && !onPair(tail.length - 2)) {
      const to = out.get(c)!;
      const along = angleOf(sub(out.get(n)!, to));
      const across = angleOf(sub(out.get(root[0])!, to));
      const length = dist(out.get(n)!, to);
      swing(own[0].atoms, to, wrap(along - across));
      out.set(n, { x: to.x + length * ownMath.cos(across), y: to.y + length * ownMath.sin(across) });
    }
    return out;
  };
  return { lay: laid, turnedBefore };
}

/** How many atoms a side off a tetrapyrrole's ring has, at least, to be laid as a zigzag (`tetrapyrroleChains`). */
const TETRAPYRROLE_CHAIN = 6;

/**
 * A tetrapyrrole's long chains - chlorophyll's phytyl ester on its propionate - each laid as a regular zigzag, as the usual
 * drawings have them. A chain is the longest path on from a ring atom's bond into a side of `TETRAPYRROLE_CHAIN` atoms or more
 * with no ring; it is laid on from its first bond as drawn (`zigzagOn`), what hangs off it on its atoms' bisectors. Of the two
 * ways it can start, a way is kept only where it brings no atom of the side nearer another than 0.8 bond where it was not,
 * crosses no more bonds, and keeps each double bond along the chain cis or trans as drawn; of those, the one whose chain hangs
 * furthest down, then the one that runs most away from the square's middle.
 */
function tetrapyrroleChains(mol: Molecule, piece: readonly number[], pos: Grown, middle: Point): void {
  const here = new Set(piece);
  const inRing = (a: number) => mol.ringsOf[a].length > 0;
  const bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([u, v]) => here.has(u) && here.has(v));
  for (const a of piece) {
    if (!inRing(a)) continue;
    for (const b of mol.linked[a]) {
      if (inRing(b) || !here.has(b)) continue;
      const side = sideAtoms(mol, a, b);
      if (side.length < TETRAPYRROLE_CHAIN || side.some(inRing)) continue;
      // the longest path on from b (the lower-numbered atom where two are as long)
      const inSide = new Set(side);
      const depth = new Map<number, number>();
      const deep = (u: number, from: number): number => {
        let d = 0;
        for (const v of mol.linked[u]) if (v !== from && inSide.has(v)) d = Math.max(d, deep(v, u) + 1);
        depth.set(u, d);
        return d;
      };
      deep(b, a);
      const tail = [b];
      for (let u = b, from = a; ; ) {
        const next = mol.linked[u].filter((v) => v !== from && inSide.has(v)).sort((p, q) => depth.get(q)! - depth.get(p)! || p - q)[0];
        if (next == null) break;
        tail.push(next);
        [from, u] = [u, next];
      }
      if (tail.length < TETRAPYRROLE_CHAIN) continue;
      const on = zigzagOn(mol, a, tail, pos);
      if (!on) continue;
      const others = piece.filter((v) => !inSide.has(v) && v !== a);
      const near = (p: Grown) => {
        let k = 0;
        for (const u of side) for (const v of others) if (dist(p.get(u)!, p.get(v)!) < 0.8) k++;
        return k;
      };
      // (each double bond along the chain: whether the chain atoms on either side of it lie on one side of its line)
      const doubles = tail.flatMap((u, i) => (i + 3 < tail.length && orderOf(mol, tail[i + 1], tail[i + 2]) === 2 ? [[u, tail[i + 1], tail[i + 2], tail[i + 3]]] : []));
      const cis = (p: Grown) =>
        doubles.map(([u, v, w, z]) => {
          const [pu, pv, pw, pz] = [u, v, w, z].map((q) => p.get(q)!);
          const s1 = (pw.x - pv.x) * (pu.y - pv.y) - (pw.y - pv.y) * (pu.x - pv.x);
          const s2 = (pw.x - pv.x) * (pz.y - pv.y) - (pw.y - pv.y) * (pz.x - pv.x);
          return Math.sign(s1) === Math.sign(s2);
        });
      const was = { near: near(pos), crossings: crossingsOf(bonds, pos), cis: cis(pos) };
      const out = angleOf(sub(pos.get(a)!, middle));
      const ways = [1, -1]
        .map((first) => on.lay(first))
        .filter((t) => near(t) <= was.near && crossingsOf(bonds, t) <= was.crossings && cis(t).every((v, i) => v === was.cis[i]))
        .map((t) => {
          const axis = angleOf(sub(t.get(tail[tail.length - 1])!, t.get(tail[0])!));
          return { t, down: -ownMath.sin(axis), away: ownMath.cos(axis - out) };
        })
        .sort((p, q) => q.down - p.down || q.away - p.away);
      if (!ways.length) continue;
      for (const v of side) pos.set(v, ways[0].t.get(v)!);
    }
  }
}

/** The way of the bisector of the larger angle between two ways out of an atom. */
function way2(p: number, q: number): number {
  const bx = -(ownMath.cos(p) + ownMath.cos(q));
  const by = -(ownMath.sin(p) + ownMath.sin(q));
  return ownMath.hypot(bx, by) > 1e-9 ? ownMath.atan2(by, bx) : p + Math.PI / 2;
}

/**
 * A piece with no ring that can lie square - its rings all five-membered,
 * say, or none - has nothing setting it on the lattice but its other bonds:
 * turn it the little way that brings them nearest, as they lie in `ref`
 * (the drawing before its last small moves). One drawn as its own mirror
 * image - an N-substituted succinimide, its N between the two C=O - is
 * square by its own shape instead: turned the little way that sets that
 * mirror level or upright, never tilted off it to bring one more bond onto
 * the lattice. `chain`: a peptide's main chain is on the piece, and a ring
 * sets it square only where the ring is on the lattice; given as bonds (a
 * cyclic peptide's tail, `tailBonds`), those bonds alone set it square.
 */
function squareUp(mol: Molecule, piece: number[], pos: Grown, ref: Grown = pos, chain: boolean | readonly [number, number][] = false): void {
  const here = new Set(piece);
  // A six-bond atom drawn as three lines through it is stood with one of them upright, as the text draws an octahedron (Brecher 2006,
  // ST-2.11; its own samples, SF6 and PCl6-): the piece turned the least way that does it, before anything else would set it.
  if (octahedronUpright(mol, piece, pos)) return;
  // (a metal the chemist drew as the X: the piece turned so that its four bonds lie on the diagonals exactly - its ligands' rings
  // set off the lattice as they come, a pyridine's, a phosphine's phenyls - whatever way it was grown; the X is what was drawn)
  const four = (form: "x" | "cross") => piece.filter((a) => mol.fourForm.get(a) === form && mol.neighbours[a].length === 4 && isMetal(mol.el[a]));
  const held = four("x")[0];
  if (held != null) {
    turnBack(piece, pos, offForm(mol, held, pos, Math.PI / 4));
    return;
  }
  // (and one drawn upright, grown a step or two of the lattice round from it - large ligands leave no other room: turned those steps back,
  // its rings on the lattice as they were. Not one bound to a pi system's centre or to another metal, whose cross stands on any step)
  const [upright, another] = four("cross");
  if (upright != null && another == null && !mol.neighbours[upright].some((v) => mol.el[v] === "*" || isMetal(mol.el[v]))) {
    const turn = offForm(mol, upright, pos, 0);
    const steps = Math.round(turn / (Math.PI / 6));
    if (steps && Math.abs(turn - (steps * Math.PI) / 6) < rad(0.5)) {
      turnBack(piece, pos, turn);
      return;
    }
  }
  const onLattice = (r: readonly number[]) =>
    r.every((a, i) => {
      const p = ref.get(a)!;
      const q = ref.get(r[(i + 1) % r.length])!;
      const u = ownMath.atan2(q.y - p.y, q.x - p.x);
      return Math.abs(u - (Math.PI / 6) * Math.round(u / (Math.PI / 6))) < rad(0.5);
    });
  // (a six-membered ring with a one-atom bridge drawn inside it, regular, as well: bridgeInside.ts)
  const square = mol.rings.some(
    (r) =>
      here.has(r[0]) &&
      (r.length === 4 || r.length === 6) &&
      mol.rings.every((q) => q === r || q.filter((a) => r.includes(a)).length <= 2) &&
      (!chain || onLattice(r)),
  );
  const dirs: number[] = [];
  const steps: number[] = [];
  if (typeof chain !== "boolean") {
    // (by the tail alone: the little way that lays its bonds nearest the lattice)
    const ways = chain.map(([a, b]) => angleOf(sub(ref.get(b)!, ref.get(a)!)));
    const off = (turn: number) => ways.reduce((sum, t) => sum + Math.abs(wrap(t - turn) - (Math.PI / 6) * Math.round(wrap(t - turn) / (Math.PI / 6))), 0);
    let turn = 0;
    for (let i = -150; i < 150; i++) if (off(rad(i / 10)) < off(turn) - 1e-9) turn = rad(i / 10);
    if (Math.abs(turn) < 1e-9) return;
    for (const a of piece) pos.set(a, rotate(pos.get(a)!, -turn));
    return;
  }
  if (square) return;
  // (a centre drawn as the X - XeF4, PtCl3(NH3)- - its bonds measured 45 degrees round, a right angle apart: on its own lattice
  // so, not turned off it)
  const xs = new Set(piece.filter((a) => squareXAt(mol, a)));
  // (and a pair on the tip of a three-membered ring fused on another, 90 degrees apart about straight out (assemble
  // `TIP_PAIR_HALF`): each 15 degrees off the lattice where straight out is on it - measured so, as the metrics measure them)
  const tips = new Set(piece.filter((a) => threeRingTip(mol, a) && mol.neighbours[a].filter((v) => !mol.ringBonds.has(key(a, v))).length === 2));
  for (const [k] of mol.bondIndex) {
    const [a, b] = k.split(",").map(Number);
    if (!here.has(a) || mol.ringBonds.has(k)) continue;
    const p = ref.get(a)!;
    const q = ref.get(b)!;
    const x = xs.has(a) || xs.has(b);
    const tip = tips.has(a) || tips.has(b);
    dirs.push(ownMath.atan2(q.y - p.y, q.x - p.x) - (x ? Math.PI / 4 : tip ? Math.PI / 12 : 0));
    steps.push(x ? Math.PI / 2 : Math.PI / 6);
  }
  if (!dirs.length) return;
  const off = (turn: number) =>
    dirs.reduce((sum, t, i) => {
      const u = t - turn;
      return sum + Math.abs(u - steps[i] * Math.round(u / steps[i]));
    }, 0);
  let turn = 0;
  let least = off(0);
  for (let i = -150; i < 150; i++) {
    const t = (i / 10) * (Math.PI / 180);
    const e = off(t);
    if (e < least - 1e-9) {
      least = e;
      turn = t;
    }
  }
  // (a mirror the little way from level or upright: the turn that sets it so,
  // and of two, the one that leaves its bonds nearer the lattice)
  const at = new Map(piece.map((a, i) => [a, i]));
  const mirrors = mirrorLines(
    piece.map((a) => ref.get(a)!),
    piece.map((a) => `${mol.el[a]}${mol.charge[a] || ""}`),
    mol.bonds.filter((b) => here.has(b.a)).map((b) => [at.get(b.a)!, at.get(b.b)!, `${b.order}`] as const),
    MIRROR_TOL,
  );
  const squaring = mirrors
    .flatMap((t) => [t, t - Math.PI / 2, t - Math.PI, t + Math.PI / 2])
    .filter((t) => Math.abs(t) <= rad(15) + 1e-9);
  if (squaring.length) turn = squaring.reduce((best, t) => (off(t) < off(best) - 1e-9 ? t : best));
  if (Math.abs(turn) < 1e-9) return;
  const c = ownMath.cos(-turn);
  const sn = ownMath.sin(-turn);
  for (const a of piece) {
    const p = pos.get(a)!;
    pos.set(a, { x: p.x * c - p.y * sn, y: p.x * sn + p.y * c });
  }
}

/** `piece` turned back by `turn` about the page's origin. */
function turnBack(piece: readonly number[], pos: Grown, turn: number): void {
  if (Math.abs(turn) < 1e-9) return;
  const cs = ownMath.cos(-turn);
  const sn = ownMath.sin(-turn);
  for (const a of piece) {
    const p = pos.get(a)!;
    pos.set(a, { x: p.x * cs - p.y * sn, y: p.x * sn + p.y * cs });
  }
}

/**
 * How far a metal's four bonds, as they are drawn in `pos`, are turned off the form that has one of them at `from`: the X's diagonals or the
 * upright cross's axes. It is what the most of them are off, so that those lie on the form exactly: all four, a right angle apart as they are
 * grown, or three beside a large carbene, where two donors stand 30 degrees nearer to each other. A mean of the four is no such turn: the
 * fourth is then halfway between two lines of the form, 45 degrees off either, and which of the two it is taken from is a rounding's to say.
 */
function offForm(mol: Molecule, metal: number, pos: Grown, from: number): number {
  const c = pos.get(metal)!;
  const ways = mol.neighbours[metal].map((v) => angleOf(sub(pos.get(v)!, c)) - from);
  const off = (t: number) => t - (Math.PI / 2) * Math.round(t / (Math.PI / 2) - 1e-6);
  const left = (turn: number) => ways.reduce((s, t) => s + Math.abs(off(t - turn)), 0);
  return ways.map(off).reduce((best, t) => (left(t) < left(best) - 1e-6 || (left(t) < left(best) + 1e-6 && Math.abs(t) < Math.abs(best) - 1e-6) ? t : best));
}

/** How far from 60 degrees apart a six-bond metal's neighbours may stand and still be three lines through it, as laid out. */
const SPOKES_EVEN = rad(10);
/** How long a six-bond metal's bond to a chelate's labelled donor is drawn where the donors' labels would meet (`chelatesOpened`). */
export const CHELATE_OPENED = 1.8;

/** How far off its spoke a donor of such a metal may lie and still count as on it, its slip turned back (`onSpokes`). */
const SPOKES_SNAP = rad(15);
/**
 * How near its spoke a donor stands where the three lines set it, or a step after moved it a little: four such show the metal laid out
 * so (`onSpokes`). A square's donors stand 15 degrees off every spoke, whichever way it is turned: never taken for three lines.
 */
const SPOKES_ON = rad(10);

/**
 * A six-bond atom of `piece` - a metal, or SF6's S - whose neighbours
 * stand round it 60 degrees apart - three lines through it - turned the
 * least way that stands one of them upright, the whole piece with it (the
 * first such atom by its place in the molecule). Whether it did.
 */
function octahedronUpright(mol: Molecule, piece: number[], pos: Grown): boolean {
  for (const m of piece) {
    if (mol.neighbours[m].length !== 6) continue;
    const at = pos.get(m);
    if (!at || mol.neighbours[m].some((v) => !pos.has(v))) continue;
    const spokes = mol.neighbours[m].map((v) => ownMath.atan2(pos.get(v)!.y - at.y, pos.get(v)!.x - at.x)).sort((p, q) => p - q);
    const even = spokes.every((t, i) => {
      const next = i + 1 < spokes.length ? spokes[i + 1] : spokes[0] + 2 * Math.PI;
      return Math.abs(next - t - Math.PI / 3) <= SPOKES_EVEN;
    });
    if (!even) continue;
    // (the turn that brings the spoke nearest upright onto it: within half a spoke's step either way)
    const turn = spokes
      .map((t) => ownMath.atan2(ownMath.sin(Math.PI / 2 - t), ownMath.cos(Math.PI / 2 - t)))
      .reduce((best, u) => (Math.abs(u) < Math.abs(best) ? u : best));
    const turnAbout = (atoms: Iterable<number>, t: number) => {
      const c = ownMath.cos(t);
      const sn = ownMath.sin(t);
      for (const a of atoms) {
        const p = pos.get(a)!;
        const [dx, dy] = [p.x - at.x, p.y - at.y];
        pos.set(a, { x: at.x + dx * c - dy * sn, y: at.y + dx * sn + dy * c });
      }
    };
    if (Math.abs(turn) > 1e-9) turnAbout(piece, turn);
    // (and each donor a little off its spoke - moved there to give room - turned back onto it with all it carries, where that is a
    // donor of its own: a spoke is never off its line, Brecher 2006 ST-2.11's form)
    const here = new Set(piece);
    for (const v of mol.neighbours[m]) {
      const p = pos.get(v)!;
      const t = ownMath.atan2(p.y - at.y, p.x - at.x);
      const spoke = Math.PI / 2 + (Math.PI / 3) * Math.round((t - Math.PI / 2) / (Math.PI / 3));
      const off = ownMath.atan2(ownMath.sin(spoke - t), ownMath.cos(spoke - t));
      if (Math.abs(off) < 1e-6) continue;
      const side = sideAtoms(mol, m, v);
      if (side.some((a) => a !== v && mol.neighbours[m].includes(a)) || side.some((a) => !here.has(a))) continue;
      turnAbout(side, off);
    }
    return true;
  }
  return false;
}

/**
 * Where a part with rings of its own hangs from the rest by a single bond
 * - a sugar on its glycosidic oxygen, taxol's side chain on its ester -
 * each part is drawn well on its own and then joined: the part may be
 * turned a little about the atom it hangs from, or about its own atom at
 * the join, where the whole reads better for it, though the angle there
 * then gives a little from 120 degrees. A sugar's ring may be turned
 * right round about its own atom, or seen from its other face, to face
 * the way a sugar is drawn; any other ring keeps its bond in along its
 * own line but for that little. Each round tries every such move from the
 * drawing as it stands and takes the best (`bestMove`).
 */
function rejoin(
  mol: Molecule,
  piece: number[],
  start: Grown,
  startScore: number,
  score: Score,
  fixed: (atoms: readonly number[]) => boolean = () => false,
  /** Where given, a ring atom with one group out is not held (`ringOpener`): each one a move taken opens is noted here instead. */
  opened?: Set<number>,
): { pos: Grown; score: number } {
  let pos = start;
  let current = startScore;
  const here = new Set(piece);
  const order = byMove(mol);
  // (and no turn that opens a ring atom's one group out past 150 degrees from its ring: `ringOpener` - a chain turned about its ring
  // atom to clear the rest; or, with `opened`, noted there)
  const opens = ringOpener(mol, piece);
  const joins = [...mol.bondIndex.entries()]
    .filter(([k, i]) => !mol.ringBonds.has(k) && mol.bonds[i].order === 1)
    .map(([k]) => k.split(",").map(Number) as [number, number])
    .filter(([a]) => here.has(a));
  // each part a little turned, about either end of its join, or turned
  // over: the best of every such move from the drawing as it stands, a
  // round at a time (`bestMove`)
  for (let round = 0; round < MOVE_ROUNDS; round++) {
    const best = bestMove(order);
    const tried: { trial: Grown; key: MoveKey }[] = [];
    for (const [a, b] of joins) {
      for (const [from, to] of [
        [a, b],
        [b, a],
      ]) {
        const side = sideAtoms(mol, from, to);
        if (side.length < 4 || side.length > piece.length / 2) continue;
        // a part with rings of its own; or a long chain hung from a branch
        // (a lipid's acyl chain on its glycerol), drawn straight on its own
        const chain = side.length >= 8 && mol.neighbours[from].length >= 3;
        if (!chain && !side.some((v) => mol.systemOf[v] >= 0)) continue;
        const beyond = side.filter((v) => v !== to);
        // a little either way about either end of the join; and the part
        // turned right round about its own atom there, in steps of the
        // lattice, where it is a ring that has a way it should face (a
        // sugar: its oxygen up, its anomeric carbon right) - not any other
        // ring, whose bond in would then come in askew
        const moves: [number, number[], number][] = [];
        for (const t of [20, -20, 30, -30]) {
          moves.push([t, side, from], [t, beyond, to]);
        }
        const facing = inSugarRing(mol, to);
        if (facing) {
          for (const t of [60, -60, 90, -90, 120, -120, 150, -150, 180]) moves.push([t, beyond, to]);
        }
        // and, for such a ring, the same seen from its other face: mirrored
        // across the join first - a turn alone cannot change which way round
        // it is
        const faces = facing ? [false, true] : [false];
        for (const mirrored of faces) {
          for (const [t, group, pivot] of mirrored ? moves.filter(([, g]) => g === beyond) : moves) {
            // an upright cage is not turned
            if (fixed(group)) continue;
            const trial = new Map(pos);
            if (mirrored) {
              const p0 = trial.get(from)!;
              const p1 = trial.get(to)!;
              for (const v of beyond) trial.set(v, mirror(trial.get(v)!, p0, p1));
            }
            turnSide(trial, group, trial.get(pivot)!, (t * Math.PI) / 180);
            tried.push({ trial, key: { kind: (mirrored ? 2 : 0) + (pivot === from ? 0 : 1), atoms: [from, to], step: turnStep(t) } });
          }
        }
      }
    }
    offerBest(best, tried, current, score, opened ? undefined : (trial) => !opens(pos, trial).length);
    const found = best.found();
    if (!found) break;
    for (const a of opened ? opens(pos, found.pos) : []) opened!.add(a);
    pos = found.pos;
    current = found.score;
  }
  return { pos, score: current };
}

/** What a name's letters running into something count for while a layout sets its parts (metrics' `nameRoom`). */
const NAME_ROOM_FIRST = 0.3;

/** The bonds of a piece, each by its two atoms, in the molecule's order: kept with the piece, asked at every step that sets it right. */
function bondsIn(mol: Molecule, piece: readonly number[]): readonly [number, number][] {
  let of = bondsOfPieces.get(mol);
  if (!of) bondsOfPieces.set(mol, (of = new Map()));
  let bonds = of.get(piece);
  if (!bonds) {
    const here = new Set(piece);
    of.set(piece, (bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([a]) => here.has(a))));
  }
  return bonds;
}
const bondsOfPieces = new WeakMap<Molecule, Map<readonly number[], readonly [number, number][]>>();

/** Atoms in the way of each other: on top of one another, on a bond, at the ends of crossing bonds, or under a name's letters. */
function clashing(mol: Molecule, piece: number[], pos: Grown): Set<number> {
  const out = new Set<number>();
  const bonds = bondsIn(mol, piece);
  // (a ring bound face-on and its star - and so its metal's bond to the
  // star - are meant to lie over each other)
  const together = (a: number, b: number) =>
    mol.linked[a].includes(b) ||
    mol.eta.some((e) => e.atoms.includes(a) && e.atoms.includes(b)) ||
    mol.dienes.some((d) => d.atoms.includes(a) && d.atoms.includes(b));
  for (let i = 0; i < piece.length; i++) {
    for (let j = i + 1; j < piece.length; j++) {
      const a = piece[i];
      const b = piece[j];
      const p = pos.get(a)!;
      const q = pos.get(b)!;
      // (further apart one way alone: most are)
      if (Math.abs(p.x - q.x) > 0.81 || Math.abs(p.y - q.y) > 0.81) continue;
      if (mol.neighbours[a].includes(b) || together(a, b)) continue;
      const d = dist(p, q);
      // labels need more room than bare carbons
      const labelled = mol.el[a] !== "C" && mol.el[b] !== "C";
      if (d < 0.6 || (labelled && d < 0.8)) out.add(a).add(b);
    }
  }
  for (let i = 0; i < bonds.length; i++) {
    const [a, b] = bonds[i];
    const p = pos.get(a)!;
    const q = pos.get(b)!;
    for (let j = i + 1; j < bonds.length; j++) {
      const [c, d] = bonds[j];
      if (a === c || a === d || b === c || b === d) continue;
      if (!segmentsCross(p, q, pos.get(c)!, pos.get(d)!)) continue;
      if (together(a, c) || together(a, d) || together(b, c) || together(b, d)) continue;
      out.add(a).add(b).add(c).add(d);
    }
  }
  for (const [a, hits] of namesInTheWay(mol, piece, pos)) {
    out.add(a);
    hits.forEach((b) => out.add(b));
  }
  return out;
}

/** A benzene ring's: six atoms, its bonds three double and three single. */
function isAryl(mol: Molecule, ring: number[]): boolean {
  if (ring.length !== 6) return false;
  const orders = ring.map((a, i) => orderOf(mol, a, ring[(i + 1) % 6]));
  return orders.filter((o) => o === 2).length === 3 && orders.filter((o) => o === 1).length === 3;
}

/** The angles a crowded ring is tried turned on its bond out of the page: 45, 60 and 70 degrees. */
const PROPELLER = [Math.PI / 4, Math.PI / 3, (7 * Math.PI) / 18];

/**
 * Aryl rings crowded round one atom - PPh3's phenyls round a metal - each
 * turned on its bond out of the page, all the same way round
 * (a propeller), and so seen in perspective: foreshortened across its bond,
 * what hangs from it with it, its near half nearer (section 7). Done for
 * an atom with two rings or more hanging from it by single bonds, any of
 * them crowded; at the angle that reads best by the benchmark's measures
 * (the rings turned measured as a drawing in perspective is) - none, where
 * turning reads no better. The rings turned, by their atoms, go to
 * `turned`; their depth to `depth`.
 */
function propellers(
  mol: Molecule,
  piece: number[],
  pos: Grown,
  depth: (number | null)[],
  solid: readonly boolean[],
  turned: number[][],
): void {
  let crowded = clashing(mol, piece, pos);
  if (!crowded.size) return;
  // (not a hub whose blades were turned already, as the piece was drawn)
  const hubs = bladeHubs(mol, piece).filter((h) => !h.rings.some((c) => turned.some((side) => side.includes(c))));
  // (every crowded hub tried at every angle from the drawing as it stands,
  // and the best taken, a round at a time (`bestMove`) - not the first that
  // helps, which would go by the order the atoms come in)
  const seen = [...depth];
  const persp = [...solid];
  let current = scorer(mol, piece, seen, persp)(pos);
  const order = byMove(mol);
  const left = new Set(hubs.map((_, k) => k));
  while (left.size) {
    const best = bestMove(order);
    const lifts = new Map<Grown, Map<number, number>>();
    const hubOf = new Map<Grown, number>();
    for (const k of left) {
      const { x, rings } = hubs[k];
      const sides = rings.map((c) => sideAtoms(mol, x, c));
      if (!sides.some((side) => side.some((v) => crowded.has(v)))) continue;
      PROPELLER.forEach((phi, step) => {
        const trial = new Map(pos);
        const lift = new Map<number, number>();
        turnBlades(mol, hubs[k], phi, trial, lift);
        const d = [...seen];
        const q = [...persp];
        for (const [v, l] of lift) {
          d[v] = l;
          q[v] = true;
        }
        const score = scorer(mol, piece, d, q)(trial);
        if (score < current - 1e-6) {
          lifts.set(trial, lift);
          hubOf.set(trial, k);
          best.offer(trial, score, { kind: 0, atoms: [x], step });
        }
      });
    }
    const found = best.found();
    if (!found) return;
    const k = hubOf.get(found.pos)!;
    for (const [v, p] of found.pos) pos.set(v, p);
    for (const [v, l] of lifts.get(found.pos)!) {
      depth[v] = l;
      seen[v] = l;
      persp[v] = true;
    }
    current = found.score;
    turned.push(...hubs[k].rings.map((c) => sideAtoms(mol, hubs[k].x, c)));
    left.delete(k);
    crowded = clashing(mol, piece, pos);
    if (!crowded.size) return;
  }
}

/**
 * The atoms with aryl rings hanging from them that can be turned as a
 * propeller's blades: two or more, each by a single bond, nothing else
 * joining it to the atom's side, and each less than half the piece (PPh3's
 * phenyls on its P; not BINAP's naphthalene, the rest of the molecule
 * beyond its P). By structure alone.
 */
function bladeHubs(mol: Molecule, piece: number[]): { x: number; rings: number[] }[] {
  const faceOn = new Set(mol.eta.flatMap((e) => e.atoms));
  return piece
    .map((x) => {
      const rings = mol.neighbours[x].filter((c) => {
        const s = mol.systemOf[c];
        if (s < 0 || s === mol.systemOf[x] || faceOn.has(c) || orderOf(mol, x, c) !== 1) return false;
        if (!mol.ringsOf[c].some((r) => isAryl(mol, mol.rings[r]))) return false;
        const side = sideAtoms(mol, x, c);
        if (side.length * 2 >= piece.length) return false;
        // (a ring with any group of its own besides its bond to the hub is never turned: so drawn it would state a
        // configuration of hindered rotation, which IUPAC rules out on such a ring (Brecher 2008, GR-4.3.6; Brecher 2006,
        // ST-1.7) - a tolyl's, a mesityl's; its crowding is cleared the other ways the layout has)
        if (side.some((v) => mol.systemOf[v] !== mol.systemOf[c])) return false;
        return !side.some((v) => v !== c && mol.neighbours[x].includes(v));
      });
      return { x, rings };
    })
    .filter((h) => h.rings.length >= 2 && !faceOn.has(h.x));
}

/**
 * A hub's blades turned on their bonds out of the page by `phi`, all the
 * same way round, as `pos` has them: written into `trial`, and how far
 * each atom turned stands out of the page into `lift`.
 */
function turnBlades(mol: Molecule, hub: { x: number; rings: number[] }, phi: number, trial: Grown, lift: Map<number, number>): void {
  const at = trial.get(hub.x)!;
  for (const c of hub.rings) {
    const side = sideAtoms(mol, hub.x, c);
    const u = sub(trial.get(c)!, at);
    const len = ownMath.hypot(u.x, u.y) || 1;
    const ux = u.x / len;
    const uy = u.y / len;
    for (const v of side) {
      const p = sub(trial.get(v)!, at);
      const along = p.x * ux + p.y * uy;
      const across = -p.x * uy + p.y * ux;
      trial.set(v, { x: at.x + along * ux - across * ownMath.cos(phi) * uy, y: at.y + along * uy + across * ownMath.cos(phi) * ux });
      lift.set(v, across * ownMath.sin(phi));
    }
  }
}

/**
 * How a piece reads with its stereochemistry drawn as `placeStereo` puts
 * it - the H's it draws as atoms, its wedges - by the benchmark's measure,
 * room made for H's (as `scorer`'s with `hydrogenRoom` 1). For choosing
 * between drawings alike without it.
 */
function stereoScore(
  mol: Molecule,
  piece: number[],
  pos: Grown,
  lift: Map<number, number> | null,
  depth: readonly (number | null)[],
  solid: readonly boolean[],
  centres: readonly number[],
): number {
  const index = new Map(piece.map((a, i) => [a, i]));
  const stereo = placeStereo(mol, new Map(piece.map((a) => [a, pos.get(a)!])), new Map(centres.map((c) => [c, mol.tetra.get(c)!])));
  const x = piece.map((a) => pos.get(a)!.x);
  const y = piece.map((a) => pos.get(a)!.y);
  const edges: [number, number][] = [];
  const orders: number[] = [];
  for (const [k, i] of mol.bondIndex) {
    const [a, b] = k.split(",").map(Number);
    if (!index.has(a)) continue;
    edges.push([index.get(a)!, index.get(b)!]);
    orders.push(mol.bonds[i].order);
  }
  const elements = piece.map((a) => mol.el[a]);
  const hydrogens = piece.map((a) => mol.hs[a]);
  const labelled = piece.map((a) => (mol.el[a] !== "C" && mol.el[a] !== "*") || mol.charge[a] !== 0);
  const perspective = piece.map((a) => solid[a] || lift?.has(a) || false);
  const depths = piece.map((a) => lift?.get(a) ?? depth[a] ?? null);
  const drawnH = new Map<number, number>();
  for (const h of stereo.hydrogens) {
    const on = index.get(h.on)!;
    x.push(h.at.x);
    y.push(h.at.y);
    elements.push("H");
    hydrogens.push(0);
    labelled.push(true);
    perspective.push(false);
    depths.push(null);
    edges.push([on, x.length - 1]);
    orders.push(1);
    hydrogens[on] = Math.max(0, hydrogens[on] - 1);
    drawnH.set(on, x.length - 1);
  }
  const wedged = stereo.wedges.flatMap((w) => {
    const from = index.get(w.from)!;
    const to = w.to === -1 ? drawnH.get(from) : index.get(w.to);
    const e = edges.findIndex(([a, b]) => (a === from && b === to) || (b === from && a === to));
    return e >= 0 ? [e] : [];
  });
  const tetra = [
    ...piece.map((a) => {
      const t = mol.tetra.get(a);
      return t && { neighbours: t.neighbours.map((b) => (b < 0 ? -1 : index.get(b)!)), volume: t.volume };
    }),
    ...stereo.hydrogens.map(() => undefined),
  ];
  // (a straight end measured as `scorer` measures it: the drawings put to this are
  // tied by `scorer`, the straight end counted alike in each, so it keeps the
  // measure the same rather than deciding between them - no test can tell it apart)
  const straight = piece.map((a) => mol.straight.has(a));
  const charges = piece.map((a) => mol.charge[a]);
  const fourForm = piece.map((a) => mol.fourForm.get(a));
  const onward = piece.map((a) => mol.onward.has(a));
  const longChain = piece.map((a) => mol.longChain.get(a));
  const sides = piece.map((a) => mol.input.atoms[a]?.labelSide);
  const reads = readingsChosen({ x, y, edges, elements, hydrogens, sides, labelled, perspective, depth: depths });
  return layoutMetrics({ x, y, edges, orders, straight, wedged, elements, hydrogens, charges, fourForm, onward, longChain, sides, reads, labelled, perspective, depth: depths, tetra, hydrogenRoom: 1, sugars: sugarsIn(mol, index), bends: false }).score;
}

/** A drawing's score; where only one under `under` is of use, one that is not may come out as any other number that is not (`scoreUnder`). */
type Score = ((pos: Grown, under?: number) => number) & {
  /** What a drawing's score is no less than, quickly read (`scoreAtLeast`): of many moves, the likeliest first, and those it rules out not scored. */
  atLeast?: (pos: Grown) => number;
};

/** `score` with `more` to it, never less than nothing. */
const withMore = (score: Score, more: (pos: Grown) => number): Score =>
  Object.assign((pos: Grown, under?: number) => score(pos, under) + more(pos), { atLeast: score.atLeast });

/**
 * The best of the moves tried in a round (`bestMove`) under `current`: those that leave the fewest of the faults known first, so that the
 * rest are measured against a good one, and those whose faults left there show them no better not measured at all. `taken`, what a move
 * must pass besides.
 */
function offerBest(best: ReturnType<typeof bestMove>, tried: readonly { trial: Grown; key: MoveKey }[], current: number, score: Score, taken?: (trial: Grown) => boolean): void {
  const under = () => Math.min(current - 1e-6, best.under());
  const least = tried.map(({ trial }) => score.atLeast?.(trial) ?? 0);
  for (const k of [...least.keys()].sort((p, q) => least[p] - least[q])) {
    if (least[k] >= under() + AS_GOOD) return;
    const { trial, key } = tried[k];
    if (taken && !taken(trial)) continue;
    const s = score(trial, under());
    if (s < current - 1e-6) best.offer(trial, s, key);
  }
}

/** The measures a piece is drawn by, as it has its depth: blades turned as a propeller's (`lift`) or none. */
type Measures = {
  score: Score;
  /** What it misstates, then its faults (`flawsIn`), as the drawing has its depth. */
  flaws: (pos: Grown) => number;
  scoreH: Score;
  scoreFan: Score;
  /** As scoreH, with a label on a bare vertex counted too (`roomForHydrogens`). */
  scoreRoom: Score;
  /** Which way each label on an upright bond reads best, by the piece's order (`readingsChosen`). */
  readings: (pos: Grown) => (LabelSide | undefined)[];
  lift: Map<number, number> | null;
};

/** How many of a piece's best drawings are each rejoined and untangled, the best of them kept (of a piece of up to eighty atoms). */
const FINALISTS = 3;

/** How far a point is from the segment p-q. */
function toSegment(h: Point, p: Point, q: Point): number {
  const vx = q.x - p.x;
  const vy = q.y - p.y;
  const len2 = vx * vx + vy * vy;
  const t = len2 ? Math.max(0, Math.min(1, ((h.x - p.x) * vx + (h.y - p.y) * vy) / len2)) : 0;
  return ownMath.hypot(h.x - (p.x + t * vx), h.y - (p.y + t * vy));
}

/**
 * Where parts are still in each other's way: turn a branch off its ideal
 * angle, a little and then more, and at last stretch the bond it hangs
 * from - each kept only if the drawing scores better for it. Each round
 * tries every such move from the drawing as it stands and takes the best
 * (`bestMove`). With `branchesHeld` (a cyclic peptide's piece), no turn
 * opens a branch point (in no ring smaller than nine) flat or folds it
 * (`openedFlat`) where it was not so. With `lengthsHeld` (a piece with a
 * ring drawn with a bridge across it), no bond is stretched: only turned.
 */
export function untangle(
  mol: Molecule,
  piece: number[],
  start: Grown,
  startScore: number,
  score: Score,
  fixed: (atoms: readonly number[]) => boolean = () => false,
  /** Atoms held where they are, a bond to them not stretched either: a group on a sugar's chair, on the chair's place for it. */
  held: ReadonlySet<number> = new Set(),
  branchesHeld = false,
  /** Where given, a ring atom with one group out is not held (`ringOpener`): each one a move taken opens is noted here instead. */
  opened?: Set<number>,
  /** Whether no bond is drawn longer: the piece holds a ring drawn with a bridge across it (`drawnAcross`). */
  lengthsHeld = false,
): { pos: Grown; score: number } {
  // (with no bond stretched, a pair of heavy atoms nearer than 0.75 bond weighs the more the nearer it lies - `nearShortfall`: a turn
  // that clears it is taken where a stretch would have cleared it - alpha-amanitin's methyl off its proline)
  const judge: Score = lengthsHeld ? withMore(score, (p) => NEAR_HELD * nearShortfall(mol, piece, p)) : score;
  let pos = start;
  let current = lengthsHeld ? judge(start) : startScore;
  const acyclic = [...mol.bondIndex.entries()]
    .filter(([k, i]) => !mol.ringBonds.has(k) && mol.bonds[i].order === 1)
    .map(([k]) => k.split(",").map(Number) as [number, number])
    .filter(([a]) => pos.has(a));
  // and a carbonyl's O, turned off its line where it lies on an atom and
  // nothing else will clear it (a macrocycle's amide against a ring of it)
  const carbonyls = [...mol.bondIndex.entries()]
    .filter(([k, i]) => !mol.ringBonds.has(k) && mol.bonds[i].order === 2)
    .map(([, i]) => mol.bonds[i])
    .flatMap(({ a, b }) =>
      mol.el[a] === "C" && mol.neighbours[b].length === 1
        ? [[a, b] as [number, number]]
        : mol.el[b] === "C" && mol.neighbours[a].length === 1
          ? [[b, a] as [number, number]]
          : [],
    )
    .filter(([a]) => pos.has(a));
  // (and it ends with no more bonds crossing than it began with, however
  // much else a crossing would clear - nothing is hidden first of all: a
  // crossing made on the way and not undone, the best drawing without it
  // is kept instead)
  const bonds = [...mol.bondIndex.keys()]
    .map((k) => k.split(",").map(Number) as [number, number])
    .filter(([a]) => pos.has(a));
  const crossed = crossingsOf(bonds, pos);
  let safe = { pos, score: current };
  // (what hangs from a ring bound face-on points straight out from it, as
  // the ring is seen: moved out along its bond, not turned - Cp*'s methyls)
  const faceOn = new Set(mol.eta.flatMap((e) => e.atoms));
  // the best of every move from the drawing as it stands, a round at a
  // time (`bestMove`)
  const order = byMove(mol);
  // (nor one that opens a ring atom's one group out past 150 degrees from its ring: `ringOpener` - or, with `opened`, noted there)
  const opens = ringOpener(mol, piece);
  for (let round = 0; round < MOVE_ROUNDS; round++) {
    const hit = clashing(mol, piece, pos);
    if (!hit.size) break;
    const onAtom = (o: number) =>
      piece.some((v) => v !== o && !mol.neighbours[o].includes(v) && dist(pos.get(v)!, pos.get(o)!) < 0.6);
    const turnable = [...acyclic, ...carbonyls.filter(([, o]) => onAtom(o))];
    const best = bestMove(order);
    const tried: { trial: Grown; key: MoveKey }[] = [];
    for (const [a, b] of turnable) {
      for (const [from, to] of [
        [a, b],
        [b, a],
      ]) {
        const side = sideAtoms(mol, from, to);
        if (side.length > piece.length / 2 || !side.some((v) => hit.has(v))) continue;
        const moves: [MoveKey, (p: Grown) => void][] = [];
        // (an upright cage is moved, not turned; and no turn that opens a saturated branch point flat - an isopropyl's two methyls
        // straight across its CH, the third bond square to them - or folds it: `openedFlat`)
        const wasFlat = !branchesHeld || openedFlat(mol, pos, from);
        for (const t of fixed(side) || (faceOn.has(from) && !faceOn.has(to)) ? [] : [15, -15, 30, -30, 45, -45, 60, -60, 90, -90]) {
          moves.push([{ kind: 0, atoms: [from, to], step: turnStep(t) }, (p) => turnSide(p, side, p.get(from)!, (t * Math.PI) / 180)]);
        }
        if (!wasFlat) {
          for (let k = moves.length - 1; k >= 0; k--) {
            const trial = new Map(pos);
            moves[k][1](trial);
            if (openedFlat(mol, trial, from)) moves.splice(k, 1);
          }
        }
        // (a bond drawn at most 0.6 longer than its own length, however
        // many rounds stretch it)
        const own = isMetal(mol.el[from]) !== isMetal(mol.el[to]) && mol.el[from] !== "*" && mol.el[to] !== "*" ? METAL_BOND : 1;
        const now = dist(pos.get(from)!, pos.get(to)!);
        for (const by of lengthsHeld || side.some((v) => held.has(v)) || lengthHeld(mol, from, to) ? [] : UNTANGLE_STRETCHES) {
          if (now + by > own + UNTANGLE_STRETCHES[UNTANGLE_STRETCHES.length - 1] + 1e-6) continue;
          moves.push([{ kind: 1, atoms: [from, to], step: by }, (p) => stretchSide(p, side, p.get(from)!, p.get(to)!, by)]);
        }
        for (const [key, move] of moves) {
          const trial = new Map(pos);
          move(trial);
          tried.push({ trial, key });
        }
      }
    }
    offerBest(best, tried, current, judge, opened ? undefined : (trial) => !opens(pos, trial).length);
    const found = best.found();
    if (!found) break;
    for (const a of opened ? opens(pos, found.pos) : []) opened!.add(a);
    pos = found.pos;
    current = found.score;
    if (crossingsOf(bonds, pos) <= crossed) safe = { pos, score: current };
  }
  const kept = crossingsOf(bonds, pos) > crossed ? safe : { pos, score: current };
  return lengthsHeld ? { pos: kept.pos, score: score(kept.pos) } : kept;
}

/** What a pair of heavy atoms drawn one on the other weighs while `untangle` holds every bond's length, as in the score (`SCORE_WEIGHTS.overlaps`); a pair nearer than 0.75 bond, its share (`nearShortfall`). */
const NEAR_HELD = 10;

/** How far apart, at most, two bonds of a saturated branch point are drawn by a move (`openedFlat`), or of a ring atom with one group out (`ringOpener`). */
const FLAT_OPEN = rad(150) + 1e-6;

/**
 * Whether atom `a` - in no ring smaller than nine, single bonds only, three or more heavy neighbours, no metal - is drawn opened flat
 * or folded: two of its bonds more than 150 degrees apart - with three neighbours, any such pair (a T: an isopropyl's methyls straight
 * across its CH); with four, such a pair with the other two on one side of it (a cross, two straight pairs, is a quaternary atom's
 * own drawing) - or every bond in one half round it (a fan: an isopropyl's methyls 60 degrees apart, both to one side). An atom of
 * a large ring is held the same (microcystin-LR's D-Glu alpha carbon, its COOH once turned 165 degrees off a ring bond). A small
 * ring's atom's bonds are its ring's to set; one with one group out is held by `ringOpener`.
 */
function openedFlat(mol: Molecule, pos: Grown, a: number): boolean {
  if (isMetal(mol.el[a]) || mol.el[a] === "H" || !pos.has(a) || mol.ringsOf[a].some((r) => mol.rings[r].length < MACROCYCLE)) return false;
  const round = mol.neighbours[a].filter((b) => mol.el[b] !== "H" && pos.has(b));
  if (round.length < 3 || mol.neighbours[a].some((b) => orderOf(mol, a, b) !== 1 || isMetal(mol.el[b]))) return false;
  const p = pos.get(a)!;
  const way = round.map((b) => ownMath.atan2(pos.get(b)!.y - p.y, pos.get(b)!.x - p.x));
  const sorted = [...way].sort((u, v) => u - v);
  const gaps = sorted.map((w, k) => (k + 1 < sorted.length ? sorted[k + 1] : sorted[0] + 2 * Math.PI) - w);
  if (Math.max(...gaps) > Math.PI + 1e-6) return true;
  for (let i = 0; i < way.length; i++)
    for (let j = i + 1; j < way.length; j++) {
      if (Math.abs(wrap(way[i] - way[j])) <= FLAT_OPEN) continue;
      if (round.length === 3) return true;
      const [ux, uy] = [ownMath.cos(way[i]) - ownMath.cos(way[j]), ownMath.sin(way[i]) - ownMath.sin(way[j])];
      const sides = way.filter((_, k) => k !== i && k !== j).map((w) => Math.sign(ux * ownMath.sin(w) - uy * ownMath.cos(w)));
      if (sides.every((t) => t > 0) || sides.every((t) => t < 0)) return true;
    }
  return false;
}

/**
 * Whether atom `a` is a ring atom with one group out, its bonds kept 150 degrees apart at most by every step after it is placed
 * (`ringOpener`): in a ring system with no ring of nine or more and none bound to a metal, its bonds single, three of them to
 * heavy atoms - two in its ring and one out of the ring system. Its bond out belongs on the outward bisector of its ring bonds (IUPAC 2008
 * GR-4.2.1; at a fusion atom GR-4.2.2): 120 degrees from each on a six-membered ring, 126 on a five-membered one. Turned further,
 * two of its bonds run nearly straight on and the group reads as part of the ring's outline (an anthracycline's daunosamine
 * turned round its anomeric carbon to face the way a sugar is drawn, its glycosidic O then straight on from a ring bond).
 */
function oneGroupOut(mol: Molecule, a: number): boolean {
  const s = mol.systemOf[a];
  if (s < 0 || mol.el[a] === "H" || isMetal(mol.el[a])) return false;
  if (mol.systems[s].rings.some((r) => mol.rings[r].length >= MACROCYCLE)) return false;
  // (nor a ring system bound to a metal: a ligand's ring is set about its metal, section 7 - an NHC's N-aryl beside a square
  // planar Pd)
  if (mol.systems[s].atoms.some((v) => mol.neighbours[v].some((b) => isMetal(mol.el[b])))) return false;
  const heavy = mol.neighbours[a].filter((b) => mol.el[b] !== "H");
  if (heavy.length !== 3 || mol.neighbours[a].some((b) => orderOf(mol, a, b) !== 1 || isMetal(mol.el[b]))) return false;
  const inRing = heavy.filter((b) => mol.ringBonds.has(a < b ? `${a},${b}` : `${b},${a}`));
  return inRing.length === 2 && heavy.some((b) => mol.systemOf[b] !== s);
}

/**
 * The ring atoms of `piece` with one group out (`oneGroupOut`), each with its two ring bonds' atoms and its bond out's, as `roomWithin`
 * reads them - not a sugar's ring atom where the piece has a macrolide's ring, which its own steps turn to its face (`ringOpener`).
 */
function groupsOut(mol: Molecule, piece: readonly number[]): Map<number, { ring: number[]; o: number }> {
  const macrolide = piece.some((a) => mol.ringsOf[a].some((r) => mol.rings[r].length >= 12));
  const out = new Map<number, { ring: number[]; o: number }>();
  for (const a of piece) {
    if (!oneGroupOut(mol, a) || (macrolide && inSugarRing(mol, a))) continue;
    const heavy = mol.neighbours[a].filter((b) => mol.el[b] !== "H");
    const ring = heavy.filter((b) => mol.ringBonds.has(a < b ? `${a},${b}` : `${b},${a}`));
    out.set(a, { ring, o: heavy.find((b) => !ring.includes(b))! });
  }
  return out;
}

/**
 * The widest gap round atom `a` between two of its bonds to heavy atoms next to each other, as `pos` draws them: more than 150
 * degrees where two of them run nearly straight on (a T), more than 180 where all of them lie to one side (a fan).
 */
function widestGap(mol: Molecule, pos: Grown, a: number): number {
  const at = pos.get(a);
  if (!at) return 0;
  const ways = mol.neighbours[a]
    .filter((b) => mol.el[b] !== "H" && pos.has(b))
    .map((b) => angleOf(sub(pos.get(b)!, at)))
    .sort((u, v) => u - v);
  return ways.length < 2 ? 0 : Math.max(...ways.map((w, k) => (k + 1 < ways.length ? ways[k + 1] : ways[0] + 2 * Math.PI) - w));
}

/**
 * Whether a move after placement, from the drawing `was` to `now`, opens a ring atom with one group out of `piece` (`oneGroupOut`)
 * to a gap of more than 150 degrees between two of its bonds next to each other (`widestGap`: two of them nearly straight on, or
 * all to one side) where it was not so - the rule `openedFlat` keeps for chain atoms, for these ring atoms. Where such atoms are
 * held (`laidOut`) such a move is not taken, but where it takes away a crossing of bonds that is there: a crowded cage may need one opened (bilobalide's C9, its OH
 * turned off the groups of the tert-butyl's carbon across the narrow gap between them). Not a sugar's ring atom where the piece
 * has a macrolide's ring: those sugars are turned to their face and set on their roots by their own steps (`faceSugars`), which
 * may take a sugar through such a turn on the way.
 */
function ringOpener(mol: Molecule, piece: readonly number[]): (was: Grown, now: Grown) => number[] {
  const macrolide = piece.some((a) => mol.ringsOf[a].some((r) => mol.rings[r].length >= 12));
  const held = piece.filter((a) => oneGroupOut(mol, a) && !(macrolide && inSugarRing(mol, a)));
  const here = new Set(piece);
  const bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([a]) => here.has(a));
  return (was, now) => {
    const opened = held.filter((a) => widestGap(mol, now, a) > FLAT_OPEN && widestGap(mol, was, a) <= FLAT_OPEN);
    return opened.length && crossingsOf(bonds, now) >= crossingsOf(bonds, was) ? opened : [];
  };
}

/** Whether ring atom `a` is drawn opened past 150 degrees in the finished drawing `out` (`widestGap`). */
function drawnOpened(mol: Molecule, out: Layout2D, a: number): boolean {
  const pos: Grown = new Map(mol.neighbours[a].filter((b) => b < out.x.length).map((b) => [b, { x: out.x[b], y: out.y[b] }]));
  pos.set(a, { x: out.x[a], y: out.y[a] });
  return widestGap(mol, pos, a) > FLAT_OPEN;
}

/** How much longer `untangle` draws a bond at a time, and in all at most the last. */
const UNTANGLE_STRETCHES = [0.3, 0.6];

/**
 * What each name's letters (OTBS, NHBz) run into, as the metrics count it:
 * an atom under them, or beside them with less than a space between, a
 * bond through them, another name's letters.
 */
function namesInTheWay(mol: Molecule, piece: number[], p: Grown): Map<number, number[]> {
  // (most drawings have none)
  if (!piece.some((a) => isName(mol.el[a]))) return new Map();
  const index = new Map(piece.map((a, i) => [a, i]));
  const edges = [...mol.bondIndex.keys()]
    .map((k) => k.split(",").map(Number) as [number, number])
    .filter(([a, b]) => index.has(a) && index.has(b));
  const named = namesLaid(
    {
      x: piece.map((a) => p.get(a)!.x),
      y: piece.map((a) => p.get(a)!.y),
      edges: edges.map(([a, b]) => [index.get(a)!, index.get(b)!] as const),
      elements: piece.map((a) => mol.el[a]),
      hydrogens: piece.map((a) => mol.hs[a]),
      sides: piece.map((a) => mol.input.atoms[a]?.labelSide),
    },
    1,
  );
  const out = new Map<number, number[]>();
  for (const [i, { box }] of named) {
    const a = piece[i];
    const hits: number[] = [];
    for (const b of piece) {
      if (b === a || mol.neighbours[a].includes(b)) continue;
      const other = named.get(index.get(b)!);
      const deep = other ? boxesDepth(box, other.box, 1) : atomDepth(box, p.get(b)!, mol.el[b] !== "C" && mol.el[b] !== "*", 1);
      if (deep > 0) hits.push(b);
    }
    for (const [b, c] of edges) {
      if (b === a || c === a) continue;
      if (segmentMeetsBox(p.get(b)!, p.get(c)!, box)) hits.push(b, c);
    }
    if (hits.length) out.set(a, [...new Set(hits)]);
  }
  return out;
}

/**
 * A label's H that runs into another label, an atom or a bond: the bond to
 * its atom turned a little, or drawn a little longer or shorter (an OH, an
 * SH), or the same done to what it runs into - a C=O's O, a small branch -
 * until the H has room beside its symbol. The drawing writes OH or HO as the bond has
 * it; the H is never moved under the symbol to make room. A name's letters
 * (OTBS, NHBz) are given room the same way. A move that crosses bonds is
 * not taken. Each round tries every move for every H in the way, from the
 * drawing as it stands, and takes the best (`bestMove`). With
 * `lengthsHeld` (a piece with a ring drawn with a bridge across it), a
 * bond is only turned, never drawn longer or shorter.
 */
export function roomForHydrogens(
  mol: Molecule,
  piece: number[],
  start: Grown,
  startScore: number,
  score: Score,
  fixed: (atoms: readonly number[]) => boolean = () => false,
  centre: (a: number) => boolean = () => false,
  shows: (pos: Grown, centre: number) => boolean = () => true,
  /** Which way each label on an upright bond reads, by the piece's order (`readingsChosen`): its H measured there. */
  readings?: (pos: Grown) => readonly (LabelSide | undefined)[],
  /** What the drawing gets wrong (`flawsIn`): a ring moved whole is moved only where it adds nothing to it. */
  flaws?: (pos: Grown) => number,
  /** And the same as the finished drawing will be measured, with the H's drawn on its centres (`drawnFlaws`, its first): a move
   * taken in place of the best for bending less only where it adds no more to it than the best would. */
  finished?: Flaws,
  /** Where the labels land as the page will draw them, the H's on its centres drawn with them (`labelsLanding`): the moves made for
   * two labels' H's that meet kept only where no glyph of any label lands where it does without them, and a move that bends less
   * taken in place of the best only where it lands none where the best does not. */
  landing?: (pos: Grown) => ReadonlySet<string>,
  /** Whether two labels' H's that meet are given room: they are, but for the drawing made without those moves to judge them by. */
  meets = true,
  /** Whether the piece has a sugar drawn as a chair, which a label left in the way draws flat (`chairsPlaced`, its faults). */
  chaired = false,
  /** Whether every bond keeps its length, moves only turning: the piece holds a ring drawn with a bridge across it (`drawnAcross`). */
  lengthsHeld = false,
  /** Where the labels of the atoms `carried` land, with the room the page keeps round a label (`carriedThrough`): no move runs a
   * bond through a label it carries where none ran before it. */
  through?: (pos: Grown, carried?: ReadonlySet<number>) => ReadonlySet<string>,
  /** The moves tried from each drawing, by the bond and the move: the drawing made without the moves for two labels' H's that meet
   * goes the same way as the one made with them until the first of those is taken, and tries most of the same moves after it. */
  tried = new WeakMap<Grown, Map<string, Tried>>(),
): { pos: Grown; score: number } {
  if (landing) landing = readOnce(landing);
  if (finished) finished = Object.assign(readOnce(finished), { rough: finished.rough });
  if (through) {
    const [some, all] = [through, readOnce(through)];
    through = (p, carried) => (carried ? some(p, carried) : all(p));
  }
  const attempt = (from: Grown, move: string, under: number, make: (trial: Grown) => void): Tried => {
    let moves = tried.get(from);
    if (!moves) tried.set(from, (moves = new Map()));
    let was = moves.get(move);
    // (one that scored past a lower limit than is now asked, and so was not measured whole, is measured again)
    if (!was || (was.s > was.under && was.under < under)) {
      const trial = new Map(from);
      make(trial);
      const s = score(trial, under);
      moves.set(move, (was = { trial: s < current - 1e-6 ? trial : null, s, under }));
    }
    return was;
  };
  const here = new Set(piece);
  const bonds = [...mol.bondIndex.keys()]
    .map((k) => k.split(",").map(Number) as [number, number])
    .filter(([a]) => here.has(a));
  // what each label's H runs into, where the drawing sets it (and how many H's run into something, and which labels' H's meet
  // another's)
  const at = new Map(piece.map((a, i) => [a, i]));
  const bondsHere = bonds.map(([a, b]) => [at.get(a)!, at.get(b)!] as const);
  const elements = piece.map((a) => mol.el[a]);
  const hydrogens = piece.map((a) => mol.hs[a]);
  const labelled = elements.map((el) => el !== "C" && el !== "*");
  const neighbours = piece.map((a) => mol.neighbours[a].flatMap((b) => (at.has(b) ? [at.get(b)!] : [])));
  const bonded = (i: number, j: number) => mol.neighbours[piece[i]].includes(piece[j]);
  const blocked = (p: Grown): Map<number, number[]> & { hydrogens: number; meets: Set<number> } => {
    const out = Object.assign(new Map<number, number[]>(), { hydrogens: 0, meets: new Set<number>() });
    const read = readings?.(p);
    const x = piece.map((a) => p.get(a)!.x);
    const y = piece.map((a) => p.get(a)!.y);
    // (what is near each, found by the cells of the page it lies in, in the order of the piece: `cellsOf`)
    const cells = cellsOf(x, y, bondsHere, 1);
    // (each label's H where the drawing writes it, with its count)
    const spots = new Map<number, { x: number; y: number; count: boolean }>();
    for (const [i, a] of piece.entries()) {
      if (mol.el[a] === "C" || !(mol.hs[a] > 0) || !mol.neighbours[a].length) continue;
      const at = p.get(a)!;
      const off = hydrogenSpot(
        mol.neighbours[a].map((b) => {
          const v = sub(p.get(b)!, at);
          const d = ownMath.hypot(v.x, v.y) || 1;
          return { x: v.x / d, y: v.y / d };
        }),
        // (the side the chemist set; else, its one bond upright, the way it reads best)
        mol.input.atoms[a]?.labelSide ?? read?.[i],
      );
      const w = hydrogenWritten(off, mol.hs[a]);
      spots.set(a, { x: at.x + w.x, y: at.y + w.y, count: w.count });
    }
    for (const [a, h] of spots) {
      const count = h.count;
      const hits: number[] = [];
      for (let k = 0, near = cells.atomsNear(h.x, h.y, INTO_ACROSS, INTO_UP); k < near; k++) {
        const b = piece[cells.found[k]];
        if (b === a) continue;
        if (hydrogenRunsInto(sub(p.get(b)!, h), mol.el[b] !== "C", count)) hits.push(b);
      }
      // (and another label's H: what it runs into is that label)
      for (const [b, o] of spots) {
        if (b === a || !meets || !hydrogensMeet(h, o)) continue;
        hits.push(b);
        out.meets.add(a);
      }
      for (let k = 0, near = cells.bondsNear(h.x, h.y, 0.3); k < near; k++) {
        const [b, c] = bonds[cells.found[k]];
        if (b === a || c === a) continue;
        if (toSegment(h, p.get(b)!, p.get(c)!) < 0.3) hits.push(b, c);
      }
      if (hits.length) {
        out.set(a, [...new Set(hits)]);
        out.hydrogens++;
      }
    }
    // and each name's letters, likewise
    for (const [a, hits] of namesInTheWay(mol, piece, p)) out.set(a, [...new Set([...(out.get(a) ?? []), ...hits])]);
    // and a label on a bare vertex (an acid's O on the corner of a ring)
    const onVertices = labelsOnVertices(x, y, 1, labelled, bonded, undefined, cells);
    for (const [i, { vertex }] of onVertices) out.set(piece[i], [...new Set([...(out.get(piece[i]) ?? []), piece[vertex]])]);
    // and two labels whose ink, H's and all, comes near (two HO's one over the other)
    const near = labelsCrowding(x, y, 1, elements, hydrogens, labelled, neighbours, bonded, piece.map((a, i) => mol.input.atoms[a]?.labelSide ?? read?.[i]), cells);
    for (const { a: i, b: j } of near) {
      out.set(piece[i], [...new Set([...(out.get(piece[i]) ?? []), piece[j]])]);
      out.set(piece[j], [...new Set([...(out.get(piece[j]) ?? []), piece[i]])]);
    }
    return out;
  };
  // the small moves of an atom, or of a branch hung from a bond - larger
  // for a name, whose letters reach further
  const turns = (wide: boolean) => [0, 10, -10, 20, -20, 30, -30, ...(wide ? [45, -45, 60, -60] : [])];
  const stretches = lengthsHeld ? [0] : [0, -0.15, 0.15, 0.3, 0.45];
  // the best of every move for every H in the way, from the drawing as it
  // stands, a round at a time (`bestMove`)
  const order = byMove(mol);
  // (and none that opens a ring atom's one group out past 150 degrees from its ring: `ringOpener`)
  const opens = ringOpener(mol, piece);
  let pos = start;
  let current = startScore;
  // (the moves made for a label whose H meets another's, and whether one was taken)
  const meetMoves = new WeakSet<Grown>();
  let met = false;
  let crossings = crossingsOf(bonds, pos);
  for (let round = 0; round < MOVE_ROUNDS; round++) {
    const now = blocked(pos);
    if (!now.size) break;
    // each branch moved once, by the bond it hangs from - however many H's
    // it is in the way of - and widely where it is a name's own
    const branches = new Map<string, { side: number[]; from: number; to: number; own: boolean; wide: boolean; whole: boolean; plain: boolean; meet: boolean }>();
    const offer = (side: number[], from: number, to: number, own: boolean, wide: boolean, whole = false, meet = false) => {
      // (nor a bond of a stereocentre's four, drawn as its configuration is
      // best shown: turned, it is no longer that form - `isFourCentre`)
      if (fixed(side) || isFourCentre(mol, from)) return;
      const k = `${from}>${to}`;
      const was = branches.get(k);
      branches.set(k, {
        side,
        from,
        to,
        own: own || !!was?.own,
        wide: wide || !!was?.wide,
        whole: whole || !!was?.whole,
        plain: !whole || !!was?.plain,
        meet: meet || !!was?.meet,
      });
    };
    // (moved whole, about the one bond it hangs from, so that the angles at its own atoms stay as they are: a small ring with the
    // label's atom or the atom its H runs into among its atoms - a histidine's imidazole NH - or the group such an atom ends, on a
    // carbon with three bonds on no ring - an acid's C=O, its OH with it. Hung from that bond: the smaller side of it, never the rest
    // of the piece turned about the atom beyond - a Co's Cl, all the rest turned round it, is the whole drawing turned, its chelate
    // rings off the three lines through the metal)
    const hung = (b: { side: number[] }) => 2 * b.side.length < piece.length;
    const wholeBranches = (o: number) => {
      const s = mol.systemOf[o];
      if (s >= 0) {
        const inSys = new Set(mol.systems[s].atoms);
        return mol.systems[s].atoms
          .flatMap((r) => mol.neighbours[r].filter((p) => here.has(p) && !inSys.has(p)).map((p) => ({ side: sideAtoms(mol, p, r), from: p, to: r })))
          .filter(hung);
      }
      const c = mol.neighbours[o].length === 1 ? mol.neighbours[o][0] : -1;
      if (c < 0 || mol.systemOf[c] >= 0 || mol.neighbours[c].length !== 3) return [];
      return mol.neighbours[c]
        .filter((q) => q !== o && here.has(q) && mol.neighbours[q].length > 1)
        .map((q) => ({ side: sideAtoms(mol, q, c), from: q, to: c }))
        .filter(hung);
    };
    for (const [a, hits] of now) {
      // (a move made for a label whose H meets another's, marked so: `landing` judges it)
      const meet = now.meets.has(a);
      // its own bond, where it ends there (an OH, an SH, an NH2, an OTBS)
      const named = isName(mol.el[a]);
      if (mol.neighbours[a].length === 1 && mol.systemOf[a] < 0) offer([a], mol.neighbours[a][0], a, true, named, false, meet);
      // or the small ring or group it is on
      for (const b of wholeBranches(a)) if (b.side.length <= 12 && !b.side.some((v) => hits.includes(v))) offer(b.side, b.from, b.to, false, false, true, meet);
      // or what it runs into: an end atom (a C=O's O), or a small branch
      // out of the rest at it, or the small ring or group it is on
      for (const o of hits) {
        for (const b of wholeBranches(o)) if (b.side.length <= 12 && !b.side.includes(a)) offer(b.side, b.from, b.to, false, false, true, meet);
        for (const p of mol.neighbours[o]) {
          if (mol.ringBonds.has(p < o ? `${p},${o}` : `${o},${p}`)) continue;
          const side = sideAtoms(mol, p, o);
          // (not one that carries the H's own atom along with it)
          if (side.length > 12 || side.includes(a)) continue;
          offer(side, p, o, false, named && side.length === 1, false, meet);
        }
      }
    }
    // (the moves that keep every angle drawn by rule - a trigonal atom's 120 degrees, a ring atom's bond out on its bisector - and
    // turn a bond about a chain atom only to open an angle there, to `OPENED_TO` at most, before any that bends a chain atom's
    // angle further, and those before any that bends an angle drawn by rule: the chain atom next out gives way before the ring or
    // trigonal atom does. A bond drawn a little longer or shorter bends nothing, and is among the first)
    // (by how much each kind of move bends: none, a chain atom's angle, an angle drawn by rule, one past 30 degrees off)
    const best = [bestMove(order), bestMove(order), bestMove(order), bestMove(order)];
    // (a bond turned about a trigonal atom, or about a ring atom with two ring bonds - its bond out, on the bisector, as the
    // instruments read them: `trigonalBends`, `bisectorMisses`)
    const ruled = (from: number, to: number) => {
      const nb = mol.neighbours[from];
      if (nb.length === 3 && nb.some((w) => orderOf(mol, from, w) === 2)) return true;
      const inRing = nb.filter((w) => mol.ringBonds.has(from < w ? `${from},${w}` : `${w},${from}`));
      return inRing.length === 2 && !inRing.includes(to);
    };
    const anglesAt = (p: Grown, from: number, to: number) => {
      const at = p.get(from)!;
      const u = angleOf(sub(p.get(to)!, at));
      return mol.neighbours[from].filter((w) => w !== to && p.has(w)).map((w) => Math.abs(wrap(angleOf(sub(p.get(w)!, at)) - u)));
    };
    // (how far off its rule the atom a bond turns about lies: a trigonal atom's largest angle off 120 degrees, a ring atom's bonds
    // out off its bisector)
    const offRule = (p: Grown, v: number) => {
      const at = p.get(v)!;
      const way = (w: number) => angleOf(sub(p.get(w)!, at));
      const nb = mol.neighbours[v].filter((w) => p.has(w));
      const inRing = nb.filter((w) => mol.ringBonds.has(v < w ? `${v},${w}` : `${w},${v}`));
      if (inRing.length === 2 && nb.length > 2) {
        const out = nb.filter((w) => !inRing.includes(w));
        const mean = angleOf(out.reduce((m, w) => ({ x: m.x + ownMath.cos(way(w)), y: m.y + ownMath.sin(way(w)) }), { x: 0, y: 0 }));
        const [r1, r2] = inRing.map(way);
        const bisector = angleOf({ x: -(ownMath.cos(r1) + ownMath.cos(r2)), y: -(ownMath.sin(r1) + ownMath.sin(r2)) });
        return Math.abs(wrap(mean - bisector));
      }
      const ways = nb.map(way).sort((u, w) => u - w);
      return Math.max(...ways.map((u, i) => Math.abs((i + 1 < ways.length ? ways[i + 1] : ways[0] + 2 * Math.PI) - u - rad(120))));
    };
    const bends = (trial: Grown, from: number, to: number) => {
      if (ruled(from, to)) return 2;
      if (mol.ringsOf[from].length) return 0;
      const was = anglesAt(pos, from, to);
      return anglesAt(trial, from, to).some((t, i) => t < Math.min(was[i], rad(120)) - 1e-6 || t > Math.max(was[i], OPENED_TO) + 1e-6) ? 1 : 0;
    };
    // (and none that runs a bond through a label it carries, as the page draws it with the room it keeps round a label, where none
    // ran through that label before it: `through` - a hemiketal's OH in the pocket a macrocycle leaves between two rings it runs through,
    // joined by one CH2, else shortened and turned into that CH2's bond)
    let throughNow: ReadonlySet<string> | undefined;
    const runsThrough = (trial: Grown) => {
      if (!through) return false;
      const carried = new Set(
        piece.flatMap((v, i) => {
          const [p, q] = [pos.get(v)!, trial.get(v)!];
          return p.x !== q.x || p.y !== q.y ? [i] : [];
        }),
      );
      for (const k of through(trial, carried)) if (!(throughNow ??= through(pos)).has(k)) return true;
      return false;
    };
    // (what a move's score must not lie above to be taken over any of them, however little it bends)
    const worthwhile = () => Math.min(current - 1e-6, Math.max(...best.map((m) => m.under())));
    const take = (move: Tried, key: MoveKey, turned: boolean, from: number, to: number, meet: boolean, whole: boolean) => {
      const { trial, s } = move;
      if (!trial || s >= current - 1e-6 || opens(pos, trial).length) return;
      let tier = turned ? bends(trial, from, to) : 0;
      if (tier === 2 && offRule(trial, from) > Math.max(offRule(pos, from), rad(30)) + 1e-6) tier = 3;
      const into = best.slice(tier);
      if (!into.some((m) => m.wouldTake(s, key))) return;
      // (no move that crosses more bonds)
      if ((move.crossings ??= crossingsOf(bonds, trial)) > crossings || !keeps(trial, from) || !clean(trial, whole)) return;
      if ((move.through ??= runsThrough(trial))) return;
      if (meet) meetMoves.add(trial);
      for (const m of into) if (m.wouldTake(s, key)) m.offer(trial, s, key);
    };
    // (a group off a stereocentre of a solid drawn in perspective, which
    // the drawing shows for sure: no move that leaves it unsure - the way
    // the group's bond goes is what shows it)
    const sure = new Map<number, boolean>();
    const keeps = (trial: Grown, from: number) => {
      if (!centre(from)) return true;
      if (!sure.has(from)) sure.set(from, shows(pos, from));
      return !sure.get(from) || shows(trial, from);
    };
    // (a ring or group moved whole only where that adds no fault: it lies on no atom or bond it was clear of)
    let flawsNow: number | undefined;
    const clean = (trial: Grown, whole: boolean) => !whole || !flaws || flaws(trial) <= (flawsNow ??= flaws(pos));
    for (const { side, from, to, own, wide, whole, plain, meet } of branches.values()) {
      // the branch on the other side of the chain it hangs from, where that
      // is a chain atom with nothing else on it: the other way a zigzag
      // goes (a CH2OH's HO turned off the HO a bond under it)
      const before = mol.neighbours[from].length === 2 ? mol.neighbours[from].find((v) => v !== to)! : -1;
      if (before >= 0 && here.has(before) && !mol.ringBonds.has(from < before ? `${from},${before}` : `${before},${from}`)) {
        const move = attempt(pos, `${from}>${to} over`, worthwhile(), (trial) => {
          const pa = trial.get(before)!;
          const pb = trial.get(from)!;
          for (const v of side) trial.set(v, mirror(trial.get(v)!, pa, pb));
        });
        // (offered after every turn: a turn past 60 degrees is none of them)
        const key = { kind: own ? 0 : 1, atoms: [from, to], step: (2 * 61 + 1) * stretches.length };
        take(move, key, false, from, to, meet, !plain);
      }
      // a ring or group turned over about the bond it hangs from: the same, its atoms the other way round it (a histidine's NH
      // across the ring from where it was, an acid's OH where its C=O was) - and turned a little as well, as any branch is
      for (const t of whole ? turns(false) : []) {
        const move = attempt(pos, `${from}>${to} whole ${t}`, worthwhile(), (trial) => {
          const pa = trial.get(from)!;
          const pb = trial.get(to)!;
          for (const v of side) if (v !== to) trial.set(v, mirror(trial.get(v)!, pa, pb));
          if (t) turnSide(trial, side, pa, (t * Math.PI) / 180);
        });
        const key = { kind: 1, atoms: [from, to], step: ((2 * 61 + 2) * 61 + turnStep(t)) * stretches.length };
        take(move, key, t !== 0, from, to, meet, whole);
      }
      for (const t of turns(wide)) {
        for (const [i, by] of stretches.entries()) {
          // (a ring or group moved whole keeps the bond it hangs from as it is)
          if ((!t && !by) || (!plain && by) || (by && lengthHeld(mol, from, to))) continue;
          const move = attempt(pos, `${from}>${to} ${t} ${by}`, worthwhile(), (trial) => {
            if (t) turnSide(trial, side, trial.get(from)!, (t * Math.PI) / 180);
            if (by) stretchSide(trial, side, trial.get(from)!, trial.get(to)!, by);
          });
          const key = { kind: own ? 0 : 1, atoms: [from, to], step: turnStep(t) * stretches.length + i };
          take(move, key, t !== 0, from, to, meet, !plain);
        }
      }
    }
    // (the faults a move leaves, as the finished drawing will have them: an H drawn on a centre counts)
    const faults = (p: Grown) => (finished ? finished(p)[0] : (flaws?.(p) ?? 0));
    let any = best[3].found();
    // (one that bends an angle drawn by rule past 30 degrees off only where it leaves fewer H's written into something, or where
    // the best that bends less would add a fault it does not - or, on a piece with a sugar drawn as a chair, which a label left in
    // the way draws flat, where it leaves fewer labelled atoms with something in the way and no move that bends less betters the
    // drawing at all: N-acetylglucosamine's acetamide, turned to clear the labels round it on its chair)
    const ruledBest = best[2].found();
    if (any && any.pos !== ruledBest?.pos && blocked(any.pos).hydrogens >= now.hydrogens) {
      if (!ruledBest) {
        if (!chaired || blocked(any.pos).size >= now.size) break;
      } else if (faults(ruledBest.pos) <= faults(any.pos)) any = ruledBest;
    }
    if (!any) break;
    // (and where the best move clears a label - fewer labelled atoms with something in the way, or fewer H's written into
    // something - one that bends taken only where none that bends less leaves as few labels and H's in the way, with no more
    // faults and no label ink, as the page will draw it, where the best leaves none: romidepsin's stacked NH, left on a side
    // chain's bond by a move that bent only a chain atom's angle where the best, bending an angle drawn by rule, clears it; a move
    // that only eases the crowding round the labels is taken by its score alone, as it always was)
    let found = any;
    const after = blocked(any.pos);
    if (after.size < now.size || after.hydrogens < now.hydrogens) {
      let most: number | undefined;
      let landed: ReadonlySet<string> | undefined;
      const landsNoMore = (p: Grown) => {
        if (!landing) return true;
        landed ??= landing(any.pos);
        for (const k of landing(p)) if (!landed.has(k)) return false;
        return true;
      };
      for (const tier of [2, 1, 0]) {
        const less = best[tier].found();
        if (!less || less.pos === found.pos) continue;
        const left = blocked(less.pos);
        if (left.size <= after.size && left.hydrogens <= after.hydrogens && faults(less.pos) <= (most ??= faults(any.pos)) && landsNoMore(less.pos)) found = less;
      }
    }
    met ||= meetMoves.has(found.pos);
    pos = found.pos;
    current = found.score;
    crossings = crossingsOf(bonds, pos);
  }
  // (the moves for two labels' H's that meet kept only where, as the page will draw the drawing they leave, no glyph of any label -
  // symbol, H or count - lands on a bond or on another label where none does without them: else the drawing as it is without them.
  // Judged on the drawing they leave, not move by move: bacitracin's imidazole, turned over to clear its NH of the NH beside it,
  // sends its other NH onto a phenyl the next move clears; gramicidin S's H2N, cleared of its neighbour's H, would leave its 2 on a
  // hashed bond)
  if (!meets || !landing || !met) return { pos, score: current };
  const without = roomForHydrogens(mol, piece, start, startScore, score, fixed, centre, shows, readings, flaws, finished, landing, false, chaired, lengthsHeld, through, tried);
  const landed = landing(without.pos);
  for (const k of landing(pos)) if (!landed.has(k)) return without;
  return { pos, score: current };
}

/**
 * Each tert-butyl (or other trident, `tridentEnds`) turned about the bond into it, a few degrees at a time,
 * to where the drawing reads best: its fan of methyls is compact, and its
 * best place often lies between the coarser turns that cleared it of the
 * rest (untangle) - ginkgolide B's, turned off its ring until a methyl
 * touched the corner of the H of the OH beside it. No turn that crosses
 * bonds is taken. Each round tries every turn of every fan and takes the
 * best (`bestMove`).
 */
function settleFans(
  mol: Molecule,
  piece: number[],
  start: Grown,
  startScore: number,
  score: Score,
  fixed: (atoms: readonly number[]) => boolean,
): { pos: Grown; score: number } {
  let pos = start;
  let current = startScore;
  const bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([a]) => pos.has(a));
  const fans = piece.flatMap((a) => {
    const ends = tridentEnds(mol, a);
    if (!ends) return [];
    const end = mol.neighbours[a].find((v) => !ends.includes(v))!;
    const side = sideAtoms(mol, end, a);
    return fixed(side) ? [] : [{ a, end, side }];
  });
  if (!fans.length) return { pos, score: current };
  // the best turn of any fan from the drawing as it stands, a round at a
  // time (`bestMove`)
  const order = byMove(mol);
  // (none turned so that the ring atom it hangs from opens past 150 degrees: `ringOpener`)
  const opens = ringOpener(mol, piece);
  for (let round = 0; round < MOVE_ROUNDS; round++) {
    const crossings = crossingsOf(bonds, pos);
    const best = bestMove(order);
    for (const { a, end, side } of fans) {
      for (let t = -45; t <= 45; t += 5) {
        if (!t) continue;
        const trial = new Map(pos);
        turnSide(trial, side, trial.get(end)!, (t * Math.PI) / 180);
        if (opens(pos, trial).length) continue;
        const s = score(trial, Math.min(current - 1e-6, best.under()));
        const key = { kind: 0, atoms: [end, a], step: turnStep(t) };
        if (s < current - 1e-6 && best.wouldTake(s, key) && crossingsOf(bonds, trial) <= crossings) best.offer(trial, s, key);
      }
    }
    const found = best.found();
    if (!found) break;
    pos = found.pos;
    current = found.score;
  }
  return { pos, score: current };
}

/** The largest macrocycle of a piece where it is a cyclic peptide's drawn by its class (`drawnByClass`), else null. */
function peptideRingOf(mol: Molecule, piece: readonly number[]): number[] | null {
  const here = new Set(piece);
  const ring = mol.rings.filter((r) => r.length >= MACROCYCLE && here.has(r[0])).sort((p, q) => q.length - p.length)[0];
  return ring && drawnByClass(mol, ring) ? ring : null;
}

/**
 * The peptide rings of a piece of twelve atoms or more drawn by their class (`drawnByClass`), whose side chains are set by
 * `sideRingsSquare` and `sideChainsApart`.
 */
function peptideRings(mol: Molecule, piece: readonly number[]): number[][] {
  const here = new Set(piece);
  return mol.rings.filter((r) => r.length >= 12 && here.has(r[0]) && drawnByClass(mol, r));
}

/** A cyclic peptide's tail's bonds that set it square (`squareUp`): its main chain's longest stretch on no ring (`levelStretch`). */
function tailBonds(mol: Molecule, chain: readonly number[]): [number, number][] {
  const stretch = levelStretch(mol, chain);
  if (!stretch) return [];
  return chain.slice(stretch[0], stretch[1]).map((a, k) => [a, chain[stretch[0] + k + 1]] as [number, number]);
}

/** How much more level a turn must set a peptide ring than another to be taken over it (`ringLevelled`), in height for width. */
const LEVEL_BY = 0.05;

/**
 * A cyclic peptide with no tail - no residue off its ring - with its ring's long axis level: the piece turned by a multiple of 30
 * degrees (its bonds stay on the lattice) to the least height for width of its ring; of turns as level as that within `LEVEL_BY`, the
 * least, and none where no turn is more level than as it lies by `LEVEL_BY`. Null where it is not turned. A cyclic peptide with a
 * tail is set by its tail (`tailLaid`); any other piece as ever (`squareUp`).
 */
function ringLevelled(mol: Molecule, piece: number[], pos: Grown): Grown | null {
  const ring = peptideRingOf(mol, piece);
  if (!ring) return null;
  const here = new Set(piece);
  if ([...mol.residues.values()].some((r) => here.has(r.alpha) && !ring.includes(r.alpha))) return null;
  const centre = { x: ring.reduce((t, a) => t + pos.get(a)!.x, 0) / ring.length, y: ring.reduce((t, a) => t + pos.get(a)!.y, 0) / ring.length };
  const hwAt = (turn: number) => {
    const at = ring.map((a) => rotate(sub(pos.get(a)!, centre), turn));
    const xs = at.map((p) => p.x);
    const ys = at.map((p) => p.y);
    return (greatest(ys) - least(ys)) / (greatest(xs) - least(xs));
  };
  let best = 0;
  for (let k = 1; k < 12; k++) {
    const turn = ((k > 6 ? k - 12 : k) * Math.PI) / 6;
    const [hw, bestHw] = [hwAt(turn), hwAt(best)];
    if (hw < bestHw - LEVEL_BY || (Math.abs(hw - bestHw) <= LEVEL_BY && Math.abs(turn) < Math.abs(best) && hw <= hwAt(0) - LEVEL_BY)) best = turn;
  }
  if (!best) return null;
  const out = new Map(pos);
  turnSide(out, piece, centre, best);
  return out;
}

/**
 * An aromatic side chain on a cyclic peptide - a ring hung from the macrocycle by a CH2: Phe's, Tyr's, Trp's, His's - laid as it is
 * always drawn: the ring's axis running on from the CH2's bond to it, 120 degrees at the CH2, its bonds on the lattice. An earlier
 * step may have turned it a little to clear a neighbour (`rejoin`), leaving the ring askew on its bond. It is set back in each way
 * that can be - the CH2 on the alpha carbon's bisector, or turned 30 degrees either side of it (the whole side chain square on its
 * own bonds), its bond on to the ring either way, the ring from either face - and of those that cross no more bonds and bring no
 * more atoms near each other than the tilt does, the one on the bisector first, then the fewest crossings and near atoms, then the
 * best measure.
 */
function sideRingsSquare(mol: Molecule, piece: number[], start: Grown, startScore: number, score: (pos: Grown) => number): { pos: Grown; score: number } {
  const here = new Set(piece);
  const macro = peptideRings(mol, piece);
  if (!macro.length) return { pos: start, score: startScore };
  const onMacro = new Set(macro.flat());
  const ringNb = (c: number) => mol.neighbours[c].filter((n) => mol.ringBonds.has(c < n ? `${c},${n}` : `${n},${c}`));
  const outward = (p: Grown, c: number, nb: readonly number[]) => {
    const at = p.get(c)!;
    const [u, v] = nb.map((n) => angleOf(sub(p.get(n)!, at)));
    return ownMath.atan2(ownMath.sin(u) + ownMath.sin(v), ownMath.cos(u) + ownMath.cos(v)) + Math.PI;
  };
  // (how far a way lies off the lattice's bond directions, 30 degrees and every 60 on)
  const lattice = (t: number) => {
    const r = (((t - Math.PI / 6) % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3);
    return Math.min(r, Math.PI / 3 - r);
  };
  const bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([a]) => here.has(a));
  const DEG = Math.PI / 180;
  let pos = start;
  let current = startScore;
  for (const r of mol.rings) {
    if ((r.length !== 5 && r.length !== 6) || !r.every((a) => here.has(a))) continue;
    for (const ip of r) {
      const exo = mol.neighbours[ip].filter((b) => !r.includes(b) && mol.el[b] !== "H");
      if (exo.length !== 1) continue;
      const ch2 = exo[0];
      const heavy = mol.neighbours[ch2].filter((b) => mol.el[b] !== "H");
      if (mol.el[ch2] !== "C" || mol.ringsOf[ch2].length || heavy.length !== 2) continue;
      const ca = heavy.find((b) => b !== ip)!;
      const caNb = ringNb(ca);
      const ipNb = mol.neighbours[ip].filter((b) => r.includes(b));
      if (!onMacro.has(ca) || caNb.length !== 2 || ipNb.length !== 2) continue;
      const side = sideAtoms(mol, ca, ch2);
      if (side.some((v) => onMacro.has(v))) continue;
      const ringSide = sideAtoms(mol, ch2, ip);
      const dirOf = (p: Grown, a: number, b: number) => angleOf(sub(p.get(b)!, p.get(a)!));
      const rootOff = (p: Grown) => Math.abs(wrap(dirOf(p, ip, ch2) - outward(p, ip, ipNb)));
      const atCH2 = (p: Grown) => Math.abs(Math.abs(wrap(dirOf(p, ch2, ca) - dirOf(p, ch2, ip))) - (2 * Math.PI) / 3);
      if (rootOff(pos) < DEG && atCH2(pos) < DEG && lattice(dirOf(pos, ca, ch2)) < DEG) continue;
      const len1 = dist(pos.get(ca)!, pos.get(ch2)!);
      const len2 = dist(pos.get(ch2)!, pos.get(ip)!);
      const bis = outward(pos, ca, caNb);
      const ip0 = pos.get(ip)!;
      const b0 = outward(pos, ip, ipNb);
      const tip = add(ip0, { x: ownMath.cos(b0), y: ownMath.sin(b0) });
      const was = { crossings: crossingsOf(bonds, pos), near: nearPairs(mol, piece, pos) };
      const ways: { t: Grown; off: number; crossings: number; near: number }[] = [];
      for (const off of [0, 30, -30]) {
        const theta = bis + off * DEG;
        const ch2At = add(pos.get(ca)!, { x: len1 * ownMath.cos(theta), y: len1 * ownMath.sin(theta) });
        for (const way of [1, -1]) {
          const toIp = theta + (way * Math.PI) / 3;
          const ipAt = add(ch2At, { x: len2 * ownMath.cos(toIp), y: len2 * ownMath.sin(toIp) });
          for (const over of [false, true]) {
            const trial = new Map(pos);
            trial.set(ch2, ch2At);
            const turn = toIp + Math.PI - b0;
            for (const v of ringSide) {
              const q = over ? mirror(pos.get(v)!, ip0, tip) : pos.get(v)!;
              trial.set(v, add(ipAt, rotate(sub(q, ip0), turn)));
            }
            ways.push({ t: trial, off: Math.abs(off), crossings: crossingsOf(bonds, trial), near: nearPairs(mol, piece, trial) });
          }
        }
      }
      const best = ways
        .filter((w) => w.crossings <= was.crossings && w.near <= was.near)
        .map((w) => ({ ...w, score: score(w.t) }))
        .sort((p, q) => p.off - q.off || p.crossings - q.crossings || p.near - q.near || p.score - q.score)[0];
      if (best) {
        pos = best.t;
        current = best.score;
      }
    }
  }
  return { pos, score: current };
}

/** How much nearer than 0.75 bond the pairs of a piece's heavy atoms, not bonded, lie, in all, each as a share of 0.75: a pair on each other counts one. */
function nearShortfall(mol: Molecule, piece: readonly number[], p: Grown): number {
  const heavy = piece.filter((a) => mol.el[a] !== "H");
  let k = 0;
  for (let i = 0; i < heavy.length; i++)
    for (let j = i + 1; j < heavy.length; j++) {
      const [u, v] = [heavy[i], heavy[j]];
      if (!mol.neighbours[u].includes(v)) k += Math.max(0, 1 - dist(p.get(u)!, p.get(v)!) / 0.75);
    }
  return k;
}

/** How many pairs of a piece's heavy atoms, not bonded, lie nearer than 0.75 bond. */
function nearPairs(mol: Molecule, piece: readonly number[], p: Grown): number {
  const heavy = piece.filter((a) => mol.el[a] !== "H");
  let k = 0;
  for (let i = 0; i < heavy.length; i++)
    for (let j = i + 1; j < heavy.length; j++) {
      const [u, v] = [heavy[i], heavy[j]];
      if (!mol.neighbours[u].includes(v) && dist(p.get(u)!, p.get(v)!) < 0.75) k++;
    }
  return k;
}

/**
 * Side chains of a cyclic peptide that meet - two alpha carbons a bond and a half apart on the shoulders of a notch in the ring, their
 * bisectors running together (tyrocidine A's Val and Tyr: the Val's methyl on the Tyr's CH2) - turned apart: each side chain with an
 * atom nearer than 0.75 bond to another's is turned whole about its alpha carbon, 30 degrees either way off the bisector, and kept
 * where that leaves fewer atoms near each other and crosses no more bonds; of two such, the one that leaves the fewest, then the
 * better measure. Nothing inside a side chain is bent: its own angles stay as drawn - no branch point is opened flat to clear such a
 * meeting (`openedFlat`).
 */
function sideChainsApart(mol: Molecule, piece: number[], start: Grown, startScore: number, score: (pos: Grown) => number): { pos: Grown; score: number } {
  const here = new Set(piece);
  const macro = peptideRings(mol, piece);
  if (!macro.length) return { pos: start, score: startScore };
  const onMacro = new Set(macro.flat());
  const ringNb = (c: number) => mol.neighbours[c].filter((n) => onMacro.has(n) && mol.ringBonds.has(c < n ? `${c},${n}` : `${n},${c}`));
  const bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([a]) => here.has(a));
  const heavy = piece.filter((a) => mol.el[a] !== "H");
  const meeting = (p: Grown) => {
    const out: [number, number][] = [];
    for (let i = 0; i < heavy.length; i++)
      for (let j = i + 1; j < heavy.length; j++) {
        const [u, v] = [heavy[i], heavy[j]];
        if (!mol.neighbours[u].includes(v) && dist(p.get(u)!, p.get(v)!) < 0.75) out.push([u, v]);
      }
    return out;
  };
  let pos = start;
  let current = startScore;
  for (const ca of [...onMacro].sort((p, q) => p - q)) {
    const nb = ringNb(ca);
    const exo = mol.neighbours[ca].filter((b) => !onMacro.has(b) && mol.el[b] !== "H");
    if (nb.length !== 2 || exo.length !== 1 || orderOf(mol, ca, exo[0]) !== 1) continue;
    const root = exo[0];
    const side = sideAtoms(mol, ca, root);
    if (side.some((v) => onMacro.has(v)) || side.length > piece.length / 2) continue;
    const inSide = new Set(side);
    const near = meeting(pos);
    if (!near.some(([u, v]) => inSide.has(u) !== inSide.has(v))) continue;
    const at = pos.get(ca)!;
    const [u, v] = nb.map((n) => angleOf(sub(pos.get(n)!, at)));
    const bis = ownMath.atan2(ownMath.sin(u) + ownMath.sin(v), ownMath.cos(u) + ownMath.cos(v)) + Math.PI;
    const now = angleOf(sub(pos.get(root)!, at));
    const crossed = crossingsOf(bonds, pos);
    let best: { t: Grown; near: number; s: number } | null = null;
    for (const off of [30, -30]) {
      const trial = new Map(pos);
      turnSide(trial, side, at, wrap(bis + rad(off) - now));
      if (crossingsOf(bonds, trial) > crossed) continue;
      const k = meeting(trial).length;
      if (k >= near.length) continue;
      const s = score(trial);
      if (!best || k < best.near || (k === best.near && s < best.s)) best = { t: trial, near: k, s };
    }
    if (best) {
      pos = best.t;
      current = best.s;
    }
  }
  return { pos, score: current };
}

/** The best turn, or turn and mirror, of the plane taking each `from` to its `to`, and how far off it leaves them (root mean square). */
function isometryFit(from: readonly Point[], to: readonly Point[], mirrored: boolean): { map: (p: Point) => Point; off: number } {
  const m = from.length;
  const flip = (p: Point) => (mirrored ? { x: p.x, y: -p.y } : p);
  const a = from.map(flip);
  const ca = a.reduce((s, p) => add(s, p), { x: 0, y: 0 });
  const cb = to.reduce((s, p) => add(s, p), { x: 0, y: 0 });
  const [ax, ay, bx, by] = [ca.x / m, ca.y / m, cb.x / m, cb.y / m];
  let [sc, ss] = [0, 0];
  for (let i = 0; i < m; i++) {
    const [px, py, qx, qy] = [a[i].x - ax, a[i].y - ay, to[i].x - bx, to[i].y - by];
    sc += px * qx + py * qy;
    ss += px * qy - py * qx;
  }
  const t = ownMath.atan2(ss, sc);
  const map = (p: Point) => {
    const f = flip(p);
    const r = rotate({ x: f.x - ax, y: f.y - ay }, t);
    return { x: r.x + bx, y: r.y + by };
  };
  const off = Math.sqrt(from.reduce((s, p, i) => s + ownMath.sq(dist(map(p), to[i])), 0) / Math.max(m, 1));
  return { map, off };
}

/** How far off a turn or mirror of the drawing's rings may leave them and still be the one their symmetry takes them by (bond lengths). */
const SYMMETRY_OFF = 0.15;

/**
 * A molecule whose large ring is the same all round - gramicidin S's two Val-Orn-Leu-D-Phe-Pro, valinomycin's and enniatin B's
 * three repeats - drawn so that is plain. Where a symmetry of the molecule (one that keeps every configuration) is one of the drawn
 * large ring too - a turn of the plane, or a mirror, taking each of its atoms where the symmetry takes it - each part hung on the
 * ring is drawn as the one it is taken from, turned or mirrored the same: of the parts the symmetry takes into each other, the one
 * drawn best is the one drawn again, kept where that crosses no more bonds, leaves no more atoms near each other, splays no atom
 * more (`splayedOf`) and adds no fault and crowds no label more (`drawnFlaws`). The ring, and
 * what the symmetry takes onto itself, are left as drawn; the wedges follow the new places.
 */
function symmetryCopied(mol: Molecule, piece: number[], start: Grown, score: (pos: Grown) => number, flaws: Flaws, own: (a: number) => boolean): Grown {
  const here = new Set(piece);
  const large = mol.rings.filter((r) => r.length >= 12 && here.has(r[0]));
  if (!large.length) return start;
  const ring = new Set(large.flat());
  // (not a ring of sugars - a cyclodextrin: each sugar is drawn by the sugar's rule, and alpha-cyclodextrin is kept as it is drawn)
  if (mol.sugarRings.some((r) => r.atoms.some((a) => ring.has(a)))) return start;
  const heavy = piece.filter((a) => mol.el[a] !== "H");
  const { automorphisms } = symmetryOrbits(mol.input);
  const bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([a]) => start.has(a));
  const nearOf = (p: Grown) => {
    let k = 0;
    for (let i = 0; i < heavy.length; i++)
      for (let j = i + 1; j < heavy.length; j++) {
        const [u, v] = [heavy[i], heavy[j]];
        if (!mol.neighbours[u].includes(v) && dist(p.get(u)!, p.get(v)!) < 0.75) k++;
      }
    return k;
  };
  const onRing = [...ring];
  // (the symmetry that moves the most and is one of the drawn ring's, with its turn or mirror)
  let pick: { s: number[]; map: (p: Point) => Point; order: number } | null = null;
  for (const s of automorphisms) {
    if (!piece.every((a) => here.has(s[a]))) continue;
    const moved = heavy.filter((a) => s[a] !== a).length;
    if (moved < heavy.length / 4) continue;
    let order = 1;
    for (let q = s.map((v) => v); order <= 12 && q.some((v, i) => v !== i); order++) q = q.map((v) => s[v]);
    if (order > 12) continue;
    const fit = [false, true].map((m) => isometryFit(onRing.map((a) => start.get(a)!), onRing.map((a) => start.get(s[a])!), m)).find((f) => f.off <= SYMMETRY_OFF);
    if (!fit) continue;
    if (!pick || order > pick.order) pick = { s, map: fit.map, order };
  }
  if (!pick) return start;
  const { s, map, order } = pick;
  // the parts hung on the ring: what is left joined once the ring is taken out
  const partOf = new Map<number, number>();
  const parts: number[][] = [];
  for (const a of piece) {
    if (ring.has(a) || partOf.has(a)) continue;
    const part: number[] = [];
    const stack = [a];
    partOf.set(a, parts.length);
    while (stack.length) {
      const v = stack.pop()!;
      part.push(v);
      for (const w of mol.neighbours[v])
        if (here.has(w) && !ring.has(w) && !partOf.has(w)) {
          partOf.set(w, parts.length);
          stack.push(w);
        }
    }
    parts.push(part);
  }
  let pos = new Map(start);
  const crossed = crossingsOf(bonds, start);
  const nearStart = nearOf(start);
  const splayedStart = splayedOf(mol, start, heavy);
  // (nor any fault the drawing had not, nor a label crowded more: as the finished drawing is measured, `drawnFlaws`)
  const worse = worseThan(flaws.rough(start));
  const done = new Set<number>();
  for (let k = 0; k < parts.length; k++) {
    if (done.has(k)) continue;
    // (the parts the symmetry takes into each other, in the order it takes them)
    const run: number[] = [k];
    for (let q = partOf.get(s[parts[k][0]])!; q !== k && run.length <= order; q = partOf.get(s[parts[q][0]])!) run.push(q);
    run.forEach((q) => done.add(q));
    if (run.length !== order || run.some((q) => parts[q].some(own))) continue;
    let best: { t: Grown; near: number; score: number } | null = null;
    for (const from of run) {
      const trial = new Map(pos);
      // (each other part is the one drawn again taken i times by the symmetry, placed where the turn or mirror takes it i times)
      let atoms = parts[from];
      let at = atoms.map((a) => pos.get(a)!);
      for (let i = 1; i < order; i++) {
        atoms = atoms.map((a) => s[a]);
        at = at.map(map);
        atoms.forEach((a, j) => trial.set(a, at[j]));
      }
      if (!cisTransKept(mol, trial) || crossingsOf(bonds, trial) > crossed) continue;
      if ([...splayedOf(mol, trial, heavy)].some((a) => !splayedStart.has(a))) continue;
      const near = nearOf(trial);
      if (near > nearStart) continue;
      if (worse(flaws.rough(trial))) continue;
      const sc = score(trial);
      if (!best || near < best.near || (near === best.near && sc < best.score)) best = { t: trial, near, score: sc };
    }
    if (best) pos = best.t;
  }
  return pos;
}

/** Whether every double bond given cis or trans is drawn so at `pos` (its two atoms named on the same side of it, or not). */
function cisTransKept(mol: Molecule, pos: Grown): boolean {
  for (const b of mol.input.bonds) {
    if (!b.stereo) continue;
    const [u, w] = b.stereo.refs;
    if (![b.a, b.b, u, w].every((v) => v >= 0 && pos.has(v))) continue;
    const [pa, pb] = [pos.get(b.a)!, pos.get(b.b)!];
    const side = (v: number) => {
      const q = pos.get(v)!;
      return Math.sign((pb.x - pa.x) * (q.y - pa.y) - (pb.y - pa.y) * (q.x - pa.x));
    };
    if ((side(u) === side(w)) !== b.stereo.cis) return false;
  }
  return true;
}

/** Whether a drawing's faults or its labels' crowding (`drawnFlaws`'s rough measure: its first two) are more than `before`'s. */
const worseThan = (before: readonly number[]) => (now: readonly number[]) => now[0] > before[0] || now[1] > before[1];

/**
 * The atoms of `atoms` drawn splayed at `pos`: with single bonds only, three or more heavy neighbours and no metal, two bonds more than
 * 150 degrees apart - with four or more, the others on one side of that pair - in a ring or not; or a chain's branch point opened flat
 * or folded (`openedFlat`). The symmetry steps draw none that was not so before them: a part drawn again as another's image takes
 * its bonds' directions with it, and the bond it hangs by too (an aryl on an imidazole's N, straight on from the ring bond).
 */
function splayedOf(mol: Molecule, pos: Grown, atoms: Iterable<number>): Set<number> {
  const out = new Set<number>();
  for (const a of atoms) {
    if (openedFlat(mol, pos, a)) {
      out.add(a);
      continue;
    }
    if (isMetal(mol.el[a]) || mol.el[a] === "H" || !pos.has(a)) continue;
    const round = mol.neighbours[a].filter((b) => mol.el[b] !== "H" && pos.has(b));
    if (round.length < 3 || mol.neighbours[a].some((b) => orderOf(mol, a, b) !== 1 || isMetal(mol.el[b]))) continue;
    const p = pos.get(a)!;
    const way = round.map((b) => ownMath.atan2(pos.get(b)!.y - p.y, pos.get(b)!.x - p.x));
    for (let i = 0; i < way.length && !out.has(a); i++)
      for (let j = i + 1; j < way.length; j++) {
        if (Math.abs(wrap(way[i] - way[j])) <= FLAT_OPEN) continue;
        const [ux, uy] = [ownMath.cos(way[i]) - ownMath.cos(way[j]), ownMath.sin(way[i]) - ownMath.sin(way[j])];
        const sides = way.filter((_, k) => k !== i && k !== j).map((w) => Math.sign(ux * ownMath.sin(w) - uy * ownMath.cos(w)));
        if (round.length === 3 || sides.every((t) => t > 0) || sides.every((t) => t < 0)) {
          out.add(a);
          break;
        }
      }
  }
  return out;
}

/** How many heavy atoms each of two parts alike has at least, for the drawing to show them as each other's mirror image (`symmetryShown`). */
const ALIKE_LEAST = 8;
/** How many atoms in no ring, one after another, make a long chain, whose lie comes before a mirror image (`symmetryShown`). */
const CHAIN_LEAST = 8;
/** How far a bond of a level zigzag may rise for its run: that of 32 degrees, its own being 30. */
const LEVEL_RISE = 0.625;
/** How near an atom lies to where the other part's image has it, for the two parts to be drawn as each other's image already (bond lengths). */
const DRAWN_AS_IMAGE = 0.05;

/**
 * Parts of a piece alike in every way - their atoms, bonds and configuration - each hung from the rest by a single bond out of any
 * ring: the sides of such bonds written as graphs of their own, the atom they hang by marked, and compared. Of those that come
 * two or more times without sharing an atom, the largest; each with its bond's two atoms (`root` in the rest, `top` in the part)
 * and its atoms in the order of the first one's (`atoms[k][i]` is alike to `atoms[0][i]`). Null where there are none.
 */
export function partsAlike(mol: Molecule, piece: number[]): { roots: number[]; tops: number[]; atoms: number[][] } | null {
  const here = new Set(piece);
  const heavyIn = (atoms: readonly number[]) => atoms.filter((a) => mol.el[a] !== "H").length;
  const most = heavyIn(piece) / 2;
  const seen = new Map<string, { root: number; top: number; atoms: number[]; ranks: number[] }[]>();
  for (const [k, i] of mol.bondIndex) {
    if (mol.ringBonds.has(k) || mol.bonds[i].order !== 1) continue;
    const [a, b] = k.split(",").map(Number);
    if (!here.has(a) || !here.has(b)) continue;
    for (const [root, top] of [
      [a, b],
      [b, a],
    ]) {
      const atoms = sideAtoms(mol, root, top);
      const size = heavyIn(atoms);
      if (size < ALIKE_LEAST || size > most) continue;
      const index = new Map(atoms.map((v, j) => [v, j]));
      const mark = atoms.length;
      const at = (v: number) => (v < 0 ? v : v === root ? mark : index.get(v)!);
      const graph = {
        atoms: [
          ...atoms.map((v) => {
            const src = mol.input.atoms[v];
            return { el: src.el, charge: src.charge, hs: src.hs, ...(src.tetra ? { tetra: { neighbours: src.tetra.neighbours.map(at), volume: src.tetra.volume } } : {}) };
          }),
          { el: "\u0001root", hs: 0 },
        ],
        bonds: [
          ...mol.input.bonds
            .filter((x) => index.has(x.a) && index.has(x.b))
            .map((x) => ({ a: index.get(x.a)!, b: index.get(x.b)!, order: x.order, ...(x.stereo ? { stereo: { refs: [at(x.stereo.refs[0]), at(x.stereo.refs[1])] as [number, number], cis: x.stereo.cis } } : {}) })),
          { a: index.get(top)!, b: mark, order: 1 },
        ],
      };
      const found = canonicalSearched(graph);
      const list = seen.get(found.text) ?? [];
      list.push({ root, top, atoms, ranks: found.ranks.slice(0, atoms.length) });
      seen.set(found.text, list);
    }
  }
  let best: { root: number; top: number; atoms: number[]; ranks: number[] }[] | null = null;
  for (const list of seen.values()) {
    // (those of a kind that share no atom, in the order met)
    const apart: typeof list = [];
    for (const p of list) if (!apart.some((q) => q.atoms.some((v) => p.atoms.includes(v)))) apart.push(p);
    if (apart.length < 2) continue;
    if (!best || apart[0].atoms.length > best[0].atoms.length) best = apart;
  }
  if (!best) return null;
  const first = best[0];
  const byRank = best.map((p) => new Map(p.ranks.map((r, j) => [r, p.atoms[j]])));
  return {
    roots: best.map((p) => p.root),
    tops: best.map((p) => p.top),
    atoms: best.map((_, k) => first.ranks.map((r) => byRank[k].get(r)!)),
  };
}

/**
 * The long chains of a piece, each as the bonds of its line: of the carbons in no ring joined to each other, the longest way through
 * them, of `CHAIN_LEAST` or more - the stretch of it that all ways as long share (an isopropyl's two methyls at an end are none's) - a
 * silyl ether on its end is no part of it. Where there is none, of all heavy atoms in no ring: a polyether's, a disulfide's.
 */
function longChains(mol: Molecule, piece: readonly number[]): [number, number][][] {
  const ofCarbons = chainsOf(mol, piece, (a) => mol.el[a] === "C" && !mol.ringsOf[a].length);
  return ofCarbons.length ? ofCarbons : chainsOf(mol, piece, (a) => mol.el[a] !== "H" && !mol.ringsOf[a].length);
}

/** The long chains (`longChains`) of the atoms that are `open`. */
function chainsOf(mol: Molecule, piece: readonly number[], open: (a: number) => boolean): [number, number][][] {
  // (how many atoms the longest way from `a` on has, away from `from`)
  const known = new Map<string, number>();
  const onFrom = (a: number, from: number): number => {
    const key = `${a},${from}`;
    const was = known.get(key);
    if (was != null) return was;
    const deepest = 1 + Math.max(0, ...mol.neighbours[a].filter((b) => b !== from && open(b)).map((b) => onFrom(b, a)));
    known.set(key, deepest);
    return deepest;
  };
  const seen = new Set<number>();
  const out: [number, number][][] = [];
  for (const s of piece) {
    if (seen.has(s) || !open(s)) continue;
    const joined = new Set([s]);
    for (const v of joined) for (const w of mol.neighbours[v]) if (open(w)) joined.add(w);
    for (const v of joined) seen.add(v);
    const bonds = [...joined].flatMap((a) => mol.neighbours[a].filter((b) => a < b && open(b)).map((b) => ({ a, b, ends: [onFrom(a, b), onFrom(b, a)] })));
    const longest = Math.max(0, ...bonds.map(({ ends }) => ends[0] + ends[1]));
    if (longest < CHAIN_LEAST) continue;
    // (a bond of a longest way, as far from its nearer end as no more than one other is, the one toward the other end: on them all)
    const nearer = (ends: readonly number[]) => Math.min(...ends);
    const along = bonds.filter(({ ends }) => ends[0] + ends[1] === longest);
    out.push(along.filter((x) => along.filter((y) => nearer(y.ends) === nearer(x.ends)).length <= (2 * nearer(x.ends) === longest ? 1 : 2)).map(({ a, b }) => [a, b]));
  }
  return out;
}

/** Whether each bond of the long chains (`longChains`) lies in a level zigzag at `pos`. */
const liesLevel = (chains: readonly (readonly (readonly [number, number])[])[], pos: Grown): boolean =>
  chains.every((bonds) => bonds.every(([a, b]) => Math.abs(pos.get(a)!.y - pos.get(b)!.y) <= LEVEL_RISE * Math.abs(pos.get(a)!.x - pos.get(b)!.x)));

/**
 * Whether the long chains (`longChains`) lie level at `pos` but for steps at cis double bonds, one at least: each bond off the level is next
 * to a double bond whose two neighbours in the chain are on one side of it, one bond for each such.
 */
function liesInSteps(mol: Molecule, chains: readonly (readonly (readonly [number, number])[])[], pos: Grown): boolean {
  const bonds = chains.flat();
  const besideOf = (a: number, b: number) => bonds.filter(([u, v]) => (u === a || v === a) && u !== b && v !== b);
  const stepsAt = bonds.flatMap(([a, b]) => {
    if (orderOf(mol, a, b) !== 2) return [];
    const beside = [besideOf(a, b), besideOf(b, a)];
    const [p, q] = beside.map(([bond], k) => bond?.find((v) => v !== (k ? b : a)));
    if (p == null || q == null) return [];
    const [at, along] = [pos.get(a)!, sub(pos.get(b)!, pos.get(a)!)];
    return cross(along, sub(pos.get(p)!, at)) * cross(along, sub(pos.get(q)!, at)) > 0 ? [beside.flat()] : [];
  });
  const off = bonds.filter((bond) => !liesLevel([[bond]], pos));
  return off.length > 0 && off.every((bond) => stepsAt.some((beside) => beside.includes(bond))) && stepsAt.every((beside) => beside.filter((bond) => off.includes(bond)).length < 2);
}

/**
 * Whether the second of two parts alike is drawn as the first one's image already: each heavy atom of the one lies where the image has
 * one of its element of the other. Which bond is the double one is not asked: an acid's =O and its OH lie as the acid's own rule has
 * them, its C=O up at either end of a chain.
 */
function drawnAsImage(mol: Molecule, pos: Grown, [one, other]: readonly (readonly number[])[], image: (p: Point) => Point): boolean {
  const heavy = (atoms: readonly number[]) => atoms.filter((a) => mol.el[a] !== "H");
  const free = new Set(heavy(other));
  return heavy(one).every((a) => {
    const at = image(pos.get(a)!);
    const b = [...free].find((v) => mol.el[v] === mol.el[a] && dist(pos.get(v)!, at) < DRAWN_AS_IMAGE);
    return b != null && free.delete(b);
  });
}

/**
 * A molecule with two parts alike (`partsAlike`) - actinomycin D's two pentapeptide lactones on its phenoxazinone - drawn with its
 * symmetry plain: the rest's rings as drawn are mirrored onto themselves by a line that takes the one part's root onto the
 * other's (the phenoxazinone's, through its O and N), so the one part is drawn again as its mirror image in that line, and the
 * whole turned with the line upright, the parts above the rest. Each part is tried as the one drawn again, with each link from
 * the rest to its first ring (its bond to the rest, the amide on from it, the bond into its ring) turned over or not and drawn
 * longer or not, by as much as `untangle` may; of those that cross no more bonds, leave no more atoms near each other, splay no
 * atom more (`splayedOf`) and add no fault and crowd no label more (`drawnFlaws`) than the drawing as it stands, the one that
 * brings the fewest labels near what was not near them before, then fewest crossings, fewest atoms near, the best measure; not
 * turned upright where that puts a label on something. Left as it stands where the rest is not so drawn, or no such drawing is
 * clear. The parts' own
 * shapes, and everything else, are as the steps before drew them; the wedges are chosen afresh from each configuration for the
 * new places, never copied - the mirrored part's are its mirror image's, as a configuration drawn in a mirror must be.
 */
function symmetryShown(mol: Molecule, piece: number[], start: Grown, score: (pos: Grown) => number, flaws: Flaws, own: (a: number) => boolean): Grown {
  const parts = partsAlike(mol, piece);
  if (!parts || parts.atoms.length !== 2) return start;
  // (not where an atom of a part is drawn by a rule of its own - a cage, a chair, a pi system on a metal: it stands as that rule puts it)
  if (parts.atoms.flat().some(own)) return start;
  const inPart = new Set(parts.atoms.flat());
  const rest = piece.filter((a) => !inPart.has(a) && mol.el[a] !== "H");
  const ringed = rest.filter((a) => mol.ringsOf[a].length);
  const shape = ringed.length >= 3 ? ringed : rest;
  const [r1, r2] = parts.roots;
  const p1 = start.get(r1)!;
  const p2 = start.get(r2)!;
  if (dist(p1, p2) < 1e-6) return start;
  // the mirror line: through the middle of the two roots, across the line between them; or, where the rest is drawn so, the half
  // turn about that middle (a chain between the two, as a polyene's)
  const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  const along = angleOf(sub(p2, p1)) + Math.PI / 2;
  const lineB = add(mid, { x: ownMath.cos(along), y: ownMath.sin(along) });
  const reflect = (p: Point) => mirror(p, mid, lineB);
  const halfTurn = (p: Point) => ({ x: 2 * mid.x - p.x, y: 2 * mid.y - p.y });
  const onShape = (p: Point) => shape.some((c) => dist(start.get(c)!, p) < 0.1);
  const mirrored = shape.every((c) => onShape(reflect(start.get(c)!)));
  const turned = shape.every((c) => onShape(halfTurn(start.get(c)!)));
  if (!mirrored && !turned) return start;
  // (with a long chain, drawn symmetric already by the one or the other: left as it is - a plain chain of an even number of carbons, level,
  // is its own copy turned half round. The chain's lie comes first, a mirror line lying level then no reason to turn the chains upright)
  const chains = longChains(mol, piece);
  if (chains.length && ((mirrored && drawnAsImage(mol, start, parts.atoms, reflect)) || (turned && drawnAsImage(mol, start, parts.atoms, halfTurn)))) return start;
  // (nor folded at a cis double bond in its middle, or given a second bend to answer one beyond it: a step there, as oleic acid's is)
  if (chains.length && liesInSteps(mol, chains, start)) return start;
  const bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([a]) => start.has(a));
  const heavy = piece.filter((a) => mol.el[a] !== "H");
  // (atoms a label is written at - not a plain carbon - kept a bond apart from what the drawing did not have so near)
  const labelled = (a: number) => mol.el[a] !== "C" || (mol.charge?.[a] ?? 0) !== 0;
  // (the pairs of heavy atoms looked at, found once: those not bonded, for atoms near each other; and of those, the ones not bonded to
  // one atom both, with how near a label lets them be)
  const unbonded: [number, number][] = [];
  const unjoined: [number, number, number][] = [];
  for (let i = 0; i < heavy.length; i++)
    for (let j = i + 1; j < heavy.length; j++) {
      const [u, v] = [heavy[i], heavy[j]];
      if (mol.neighbours[u].includes(v)) continue;
      unbonded.push([u, v]);
      if (!mol.neighbours[u].some((c) => mol.neighbours[v].includes(c))) unjoined.push([u, v, labelled(u) || labelled(v) ? 0.95 : 0.75]);
    }
  // (a trial moves the parts' atoms alone: the crossings of the bonds that touch neither part are counted once, from the drawing as it
  // stands, and each trial's places are read into arrays - `crossingsOf`'s count, and the same pairs near, found faster)
  const X = new Float64Array(mol.n);
  const Y = new Float64Array(mol.n);
  const read = (p: Grown) => {
    for (const [a, q] of p) [X[a], Y[a]] = [q.x, q.y];
  };
  const still = bonds.filter(([a, b]) => !inPart.has(a) && !inPart.has(b));
  const moving = bonds.filter(([a, b]) => inPart.has(a) || inPart.has(b));
  const crossedStill = crossingsOf(still, start);
  const side = (p: number, q: number, r: number) => Math.sign((X[q] - X[p]) * (Y[r] - Y[p]) - (Y[q] - Y[p]) * (X[r] - X[p]));
  const crosses = ([a, b]: readonly [number, number], [c, d]: readonly [number, number]) => {
    if (a === c || a === d || b === c || b === d) return false;
    if (Math.max(X[a], X[b]) < Math.min(X[c], X[d]) || Math.max(X[c], X[d]) < Math.min(X[a], X[b])) return false;
    if (Math.max(Y[a], Y[b]) < Math.min(Y[c], Y[d]) || Math.max(Y[c], Y[d]) < Math.min(Y[a], Y[b])) return false;
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  };
  const crossings = () => {
    let count = crossedStill;
    for (let i = 0; i < moving.length; i++) {
      for (let j = i + 1; j < moving.length; j++) if (crosses(moving[i], moving[j])) count++;
      for (const b of still) if (crosses(moving[i], b)) count++;
    }
    return count;
  };
  const near = () => {
    let k = 0;
    for (const [u, v] of unbonded) if (ownMath.hypot(X[u] - X[v], Y[u] - Y[v]) < 0.75) k++;
    return k;
  };
  // (the atoms whose bonds a trial may turn: the parts' and the roots they hang by)
  const turning = [...inPart, ...parts.roots].filter((a) => mol.el[a] !== "H");
  const splayedStart = splayedOf(mol, start, turning);
  // (nor any fault the drawing had not, nor a label crowded more: as the finished drawing is measured, `drawnFlaws`)
  const worse = worseThan(flaws.rough(start));
  read(start);
  const crossed = crossings();
  const nearStart = near();
  const closeStart = new Set(unjoined.filter(([u, v, d]) => ownMath.hypot(X[u] - X[v], Y[u] - Y[v]) < d).map(([u, v]) => `${u},${v}`));
  // (how many pairs are brought nearer than they may be that were not so near before)
  const fresh = () => {
    let k = 0;
    for (const [u, v, d] of unjoined) if (ownMath.hypot(X[u] - X[v], Y[u] - Y[v]) < d && !closeStart.has(`${u},${v}`)) k++;
    return k;
  };
  /** The best drawing with the one part the other's image: each part in turn the one drawn again, its links turned over and drawn longer as `untangle` may. */
  const drawnBy = (image: (p: Point) => Point): Grown | null => {
    let best: { pos: Grown; crossings: number; near: number; fresh: number; score: number } | null = null;
    for (const [from, to] of [
      [0, 1],
      [1, 0],
    ]) {
      const [src, dst] = [parts.atoms[from], parts.atoms[to]];
      const [root, top] = [parts.roots[from], parts.tops[from]];
      // (the links from the rest to the part's first ring: its bond to the rest, and on to the nearest atom on a ring, each a single
      // bond out of any ring)
      const inPartNow = new Set(src);
      const back = new Map<number, number>([[top, root]]);
      const queue = [top];
      let entry = -1;
      while (queue.length && entry < 0) {
        const v = queue.shift()!;
        if (v !== top && mol.ringsOf[v].length) entry = v;
        else
          for (const w of mol.neighbours[v])
            if (inPartNow.has(w) && !back.has(w)) {
              back.set(w, v);
              queue.push(w);
            }
      }
      const links: [number, number][] = [];
      for (let v = entry; v >= 0 && back.has(v); v = back.get(v)!) links.unshift([back.get(v)!, v]);
      if (!links.length) links.push([root, top]);
      const free = links.filter(([u, w]) => !mol.ringBonds.has(u < w ? `${u},${w}` : `${w},${u}`) && orderOf(mol, u, w) === 1).slice(0, 4);
      const beyond = free.map(([u, w]) => sideAtoms(mol, u, w).filter((v) => inPartNow.has(v) || v === w));
      // (each link turned over or not - the part beyond it mirrored in its line - and drawn longer or not, by as much as `untangle` may)
      const lens = [0, ...UNTANGLE_STRETCHES];
      const ways: { flips: number; code: number }[] = [];
      for (let flips = 0; flips < 1 << free.length; flips++) for (let code = 0; code < ownMath.powInt(lens.length, free.length); code++) ways.push({ flips, code });
      for (const { flips, code } of ways) {
        const trial = new Map(start);
        free.forEach(([u, w], k) => {
          if (!(flips & (1 << k))) return;
          const [pu, pw] = [trial.get(u)!, trial.get(w)!];
          for (const v of beyond[k]) trial.set(v, mirror(trial.get(v)!, pu, pw));
        });
        for (let k = 0, c = code; k < free.length; k++, c = Math.floor(c / lens.length)) {
          const amount = lens[c % lens.length];
          const [u, w] = free[k];
          if (!amount || lengthHeld(mol, u, w)) continue;
          stretchSide(trial, beyond[k], trial.get(u)!, trial.get(w)!, amount);
        }
        src.forEach((v, i) => trial.set(dst[i], image(trial.get(v)!)));
        if (!cisTransKept(mol, trial)) continue;
        read(trial);
        const k = near();
        if (k > nearStart) continue;
        const crossing = crossings();
        if (crossing > crossed) continue;
        if ([...splayedOf(mol, trial, turning)].some((a) => !splayedStart.has(a))) continue;
        const brought = fresh();
        // (the measure, the dearest, only where the counts before it leave the trial level with the best so far)
        const by = best ? brought - best.fresh || crossing - best.crossings || k - best.near : -1;
        if (by > 0) continue;
        if (worse(flaws.rough(trial))) continue;
        const s = score(trial);
        if (by < 0 || s < best!.score) best = { pos: trial, crossings: crossing, near: k, fresh: brought, score: s };
      }
    }
    return best?.pos ?? null;
  };
  /** `pos`, mirrored, turned with its mirror line upright (the layout's y runs up), the parts above the rest. */
  const uprightBy = (pos: Grown): Grown => {
    const centre = (atoms: readonly number[]) => {
      const s = atoms.reduce((t, v) => add(t, pos.get(v)!), { x: 0, y: 0 });
      return { x: s.x / atoms.length, y: s.y / atoms.length };
    };
    const up = sub(centre(parts.atoms.flat()), centre(rest));
    const lineAt = angleOf(sub(lineB, mid));
    const toward = ownMath.cos(lineAt) * up.x + ownMath.sin(lineAt) * up.y >= 0 ? lineAt : lineAt + Math.PI;
    const turn = wrap(Math.PI / 2 - toward);
    const out = new Map<number, Point>();
    for (const [a, p] of pos) out.set(a, add(mid, rotate(sub(p, mid), turn)));
    // (left as it was turned where turning it upright puts a label on something: the labels are written level, whichever way it turns)
    return worseThan(flaws.rough(pos))(flaws.rough(out)) ? pos : out;
  };
  // (where both can be had, the one that keeps the long chains level: turned half round, a chain goes on through its middle; mirrored it is
  // folded there)
  const half = turned && (!mirrored || chains.length) ? drawnBy(halfTurn) : null;
  if (!mirrored) return half ?? start;
  if (half && liesLevel(chains, half)) return half;
  const upright = drawnBy(reflect);
  return upright ? uprightBy(upright) : start;
}

/**
 * A sugar hung on a macrolide seen from the face its carbons number
 * clockwise from, the aglycone staying as it is: turned over on one side or
 * the other of its glycosidic O, and swung round that link as far as it
 * must be to clear the rest. No move that crosses bonds is taken. Each
 * round tries every sugar's moves and takes the best (`bestMove`). And a
 * sugar hung on a ring of a small-ring system (`sugarRoots`) set with its
 * anomeric carbon's bond to the O on that carbon's bisector.
 */
function faceSugars(
  mol: Molecule,
  piece: number[],
  start: Grown,
  startScore: number,
  score: (pos: Grown) => number,
  sides: Map<string, number>,
  /** Atoms held where they are: a sugar drawn as a chair. */
  fixed: (atoms: readonly number[]) => boolean = () => false,
): { pos: Grown; score: number } {
  let pos = start;
  let current = startScore;
  const here = new Set(piece);
  const links = sugarLinks(mol).filter(([a]) => here.has(a));
  const roots = sugarRoots(mol).filter(([c]) => here.has(c));
  if (!links.length && !roots.length) return { pos, score: current };
  const bonds = [...mol.bondIndex.keys()]
    .map((k) => k.split(",").map(Number) as [number, number])
    .filter(([a]) => here.has(a));
  // the best of every sugar's moves from the drawing as it stands, a round
  // at a time (`bestMove`)
  const order = byMove(mol);
  const pair = pairByStructure(mol);
  let crossings = crossingsOf(bonds, pos);
  for (let round = 0; round < MOVE_ROUNDS; round++) {
    const best = bestMove(order);
    for (const [a, b] of links) {
      const side = sideAtoms(mol, a, b);
      // (turned over across the link's line, the sugar's ring lies askew:
      // the turns that set it square on the lattice again, and others)
      const flipped = new Map(pos);
      flip(mol, flipped, a, b, sides);
      // (the ring's bond to square up by, the same in any order: the one
      // whose atoms come first by structure)
      const ringBonds = bonds.filter(
        ([u, v]) => side.includes(u) && side.includes(v) && mol.ringBonds.has(u < v ? `${u},${v}` : `${v},${u}`),
      );
      const ringBond = ringBonds.length ? ringBonds.map(([u, v]) => pair(u, v)).sort((p, q) => order({ kind: 0, atoms: p, step: 0 }, { kind: 0, atoms: q, step: 0 }))[0] : null;
      const turns = [0, 15, -15, 30, -30, 45, -45, 60, -60];
      if (ringBond) {
        const t = (angleOf(sub(flipped.get(ringBond[1])!, flipped.get(ringBond[0])!)) * 180) / Math.PI;
        const square = 30 + 60 * Math.round((t - 30) / 60) - t;
        turns.push(square, square + 60, square - 60);
      }
      for (const t of turns) {
        const trial = new Map(flipped);
        if (t) turnSide(trial, side, trial.get(a)!, (t * Math.PI) / 180);
        const s = score(trial);
        const key = { kind: 0, atoms: [a, b], step: turnStep(t) };
        // (no move that crosses more bonds)
        if (s < current - 1e-6 && best.wouldTake(s, key) && crossingsOf(bonds, trial) <= crossings) best.offer(trial, s, key);
      }
    }
    const found = best.found();
    if (!found) break;
    pos = found.pos;
    current = found.score;
    crossings = crossingsOf(bonds, pos);
  }
  // Then each root of a link - the macrolide's ring atom, the sugar's anomeric carbon - left with its bond to the glycosidic O more
  // than 30 degrees off its ring bonds' outward bisector is set on it, so that its three bonds stand near 120 degrees apart and a
  // wedge on the C-O bond says its configuration (Brecher 2006, ST-1.2.1); swung further, its bonds lie in a half of the page and
  // its H is drawn instead. At the ring atom the O and the sugar are turned about it; at the anomeric carbon the sugar's ring, the
  // O staying - each also turned over its link, the one that crosses and crowds least kept, and only where it crosses no more
  // bonds and brings no more atoms near each other than before.
  const ringOf = (c: number) => mol.neighbours[c].filter((n) => mol.ringBonds.has(c < n ? `${c},${n}` : `${n},${c}`));
  const bisector = (p: Grown, c: number) => {
    const at = p.get(c)!;
    const [u, v] = ringOf(c).map((n) => angleOf(sub(p.get(n)!, at)));
    return ownMath.atan2(ownMath.sin(u) + ownMath.sin(v), ownMath.cos(u) + ownMath.cos(v)) + Math.PI;
  };
  const offRoot = (p: Grown, c: number, o: number) => (ringOf(c).length === 2 ? wrap(angleOf(sub(p.get(o)!, p.get(c)!)) - bisector(p, c)) : 0);
  const ROOT_OFF = rad(30) + 1e-6;
  const near = (p: Grown) => {
    let k = 0;
    for (let i = 0; i < piece.length; i++) {
      for (let j = i + 1; j < piece.length; j++) {
        const [u, v] = [piece[i], piece[j]];
        if (mol.el[u] === "H" || mol.el[v] === "H" || mol.neighbours[u].includes(v)) continue;
        if (dist(p.get(u)!, p.get(v)!) < 0.75) k++;
      }
    }
    return k;
  };
  for (const [a, b] of links) {
    const [c, o] = mol.el[a] === "O" ? [b, a] : [a, b];
    const off = offRoot(pos, c, o);
    if (Math.abs(off) <= ROOT_OFF) continue;
    const turned = new Map(pos);
    if (mol.ringsOf[c].some((r) => mol.rings[r].length >= 12)) turnSide(turned, sideAtoms(mol, c, o), turned.get(c)!, -off);
    else turnSide(turned, sideAtoms(mol, o, c).filter((v) => v !== c), turned.get(c)!, off);
    const over = new Map(turned);
    flip(mol, over, c, o, sides);
    const was = { crossings: crossingsOf(bonds, pos), near: near(pos) };
    const best = [turned, over]
      .filter((t) => Math.abs(offRoot(t, c, o)) <= ROOT_OFF)
      .map((t) => ({ t, crossings: crossingsOf(bonds, t), near: near(t) }))
      .filter((t) => t.crossings <= was.crossings && t.near <= was.near)
      .map((t) => ({ ...t, score: score(t.t) }))
      .sort((p, q) => p.crossings - q.crossings || p.near - q.near || p.score - q.score)[0];
    if (best) {
      pos = best.t;
      current = best.score;
    }
  }
  // And a flat sugar hung by its O on a ring of a small-ring system that is no sugar's (doxorubicin's daunosamine, ouabain's
  // rhamnose): its anomeric carbon's bond to the O set on its ring bonds' outward bisector, where it lies more than 5 degrees off
  // (IUPAC 2008 GR-4.2.1), the sugar's ring turned about that carbon, the O staying - not turned over (that is the macrolide's
  // sugar's), and only where it crosses no more bonds and brings no more atoms near each other than before. The wedge then goes on
  // that bond and no H is drawn there (IUPAC 2006 ST-1.2.1).
  const ROOT_SET = rad(5) + 1e-6;
  for (const [c, o] of roots) {
    const sugar = sideAtoms(mol, o, c).filter((v) => v !== c);
    if (!sugar.every((v) => pos.has(v)) || fixed([c, ...sugar])) continue;
    const off = offRoot(pos, c, o);
    if (Math.abs(off) <= ROOT_SET) continue;
    const turned = new Map(pos);
    turnSide(turned, sugar, turned.get(c)!, off);
    if (crossingsOf(bonds, turned) > crossingsOf(bonds, pos) || near(turned) > near(pos)) continue;
    pos = turned;
    current = score(turned);
  }
  // Last, each sugar's ring set square on the lattice, as the aglycone's ring is: a step before may have turned it a little to
  // clear something (clarithromycin's cladinose, by its aglycone's methyl), which leaves the angle at the glycosidic O off 120 and
  // the ring askew. The sugar is set back with both roots on their bisectors and 120 degrees at the O - its ring then lies square -
  // in either of the two ways that can be (the O's other bond either way, the ring kept on the face it was turned to), and the one
  // that crosses and crowds least taken, only where it crosses no more bonds, brings no more atoms near each other and reads no
  // worse (`score`) than the tilt does; else the tilt stays.
  const latticeOff = (p: Grown, ring: readonly number[]) => {
    let sum = 0;
    for (let i = 0; i < ring.length; i++) {
      const t = (angleOf(sub(p.get(ring[(i + 1) % ring.length])!, p.get(ring[i])!)) * 180) / Math.PI;
      const r = (((t - 30) % 60) + 60) % 60;
      // (a bond 30 degrees off, as far off as one can be, counts +30 - as in exact arithmetic - whichever side of 30 the last bits
      // put it: a ring laid 30 degrees off reads 30 off in every engine, not some of its bonds +30 and some -30, cancelling)
      sum += r > 30 + TIE ? r - 60 : r;
    }
    return sum / ring.length;
  };
  for (const o of [...new Set(links.map(([a, b]) => (mol.el[a] === "O" ? a : b)))]) {
    const [p0, q0] = mol.neighbours[o];
    const [ag, an] = mol.ringsOf[p0].some((r) => mol.rings[r].length >= 12) ? [p0, q0] : [q0, p0];
    const ring = mol.sugarRings.find((r) => r.atoms.includes(an));
    if (!ring || !ring.atoms.every((a) => pos.has(a)) || ringOf(ag).length !== 2 || ringOf(an).length !== 2) continue;
    if (Math.abs(latticeOff(pos, ring.atoms)) < 0.5) continue;
    const sugar = sideAtoms(mol, o, an);
    const toO = dist(pos.get(ag)!, pos.get(o)!);
    const toAn = dist(pos.get(o)!, pos.get(an)!);
    const out = bisector(pos, ag);
    const oAt = add(pos.get(ag)!, { x: toO * ownMath.cos(out), y: toO * ownMath.sin(out) });
    const was = { crossings: crossingsOf(bonds, pos), near: near(pos) };
    const ways: { t: Grown; near: number; crossings: number }[] = [];
    for (const way of [1, -1]) {
      const along = out + Math.PI + way * ((2 * Math.PI) / 3);
      const anAt = add(oAt, { x: toAn * ownMath.cos(along), y: toAn * ownMath.sin(along) });
      const trial = new Map(pos);
      trial.set(o, oAt);
      const c0 = pos.get(an)!;
      const turn = along + Math.PI - bisector(pos, an);
      for (const v of sugar) trial.set(v, add(anAt, rotate(sub(pos.get(v)!, c0), turn)));
      if (Math.abs(latticeOff(trial, ring.atoms)) > 0.5) continue;
      ways.push({ t: trial, near: near(trial), crossings: crossingsOf(bonds, trial) });
    }
    const best = ways
      .filter((w) => w.crossings <= was.crossings && w.near <= was.near)
      .map((w) => ({ ...w, score: score(w.t) }))
      .filter((w) => w.score <= current + 1e-9)
      .sort((p, q) => p.crossings - q.crossings || p.near - q.near || p.score - q.score)[0];
    if (best) {
      pos = best.t;
      current = best.score;
    }
  }
  return { pos, score: current };
}

/** Each side of the glycosidic O of a sugar hung on a macrolide: aglycone side first. */
function sugarLinks(mol: Molecule): [number, number][] {
  const out: [number, number][] = [];
  const macro = (a: number) => mol.ringsOf[a].some((r) => mol.rings[r].length >= 12);
  for (let o = 0; o < mol.n; o++) {
    if (mol.el[o] !== "O" || mol.systemOf[o] >= 0 || mol.neighbours[o].length !== 2) continue;
    const [p, q] = mol.neighbours[o];
    if (macro(p) && inSugarRing(mol, q)) out.push([p, o], [o, q]);
    else if (macro(q) && inSugarRing(mol, p)) out.push([q, o], [o, p]);
  }
  return out;
}

/**
 * Each sugar's anomeric carbon hung by its glycosidic O on a ring atom of a system with no ring of nine or more that is no sugar's
 * own (an anthracycline's daunosamine, a cardiac glycoside's rhamnose; not a sugar on a sugar, nor on a macrolide): [the anomeric
 * carbon, the O] - one with one group out (`oneGroupOut`).
 */
function sugarRoots(mol: Molecule): [number, number][] {
  const out: [number, number][] = [];
  for (let o = 0; o < mol.n; o++) {
    if (mol.el[o] !== "O" || mol.systemOf[o] >= 0 || mol.neighbours[o].length !== 2) continue;
    const [p, q] = mol.neighbours[o];
    for (const [ag, c] of [
      [p, q],
      [q, p],
    ]) {
      const s = mol.systemOf[ag];
      if (s < 0 || !inSugarRing(mol, c) || mol.systems[s].atoms.some((v) => inSugarRing(mol, v)) || !oneGroupOut(mol, c)) continue;
      if (mol.systems[s].rings.some((r) => mol.rings[r].length >= MACROCYCLE)) continue;
      out.push([c, o]);
    }
  }
  return out;
}

/** The rings drawn as a sugar's ring of a piece, by its own atoms (`index`): the core's, asked once with the structure. */
function sugarsIn(mol: Molecule, index: ReadonlyMap<number, number>): RingDrawnAsSugar[] {
  return mol.sugarRings
    .filter((r) => r.atoms.every((a) => index.has(a)))
    .map((r) => ({ ...r, atoms: r.atoms.map((a) => index.get(a)!), o: index.get(r.o)!, acetal: r.acetal.map((a) => index.get(a)!) }));
}

/** Whether an atom is in a sugar unit's ring (the core's `Facts.sugars`). */
function inSugarRing(mol: Molecule, a: number): boolean {
  return mol.sugars.unitAt.has(a);
}

/** The benchmark's score for a piece as laid out. */
/**
 * How bent a drawing of `piece` is, as the angle instruments read it (`trigonalBends`, `bisectorMisses`): the degrees off at each
 * atom they read, summed over the atoms `counted`; and, by `bentAt`, each such atom with its degrees off (both instruments' where
 * both read it). A move that adds to this bends the drawing; one that leaves it, or lessens it, does not.
 */
export function bendMeter(
  mol: Molecule,
  piece: readonly number[],
  depth: readonly (number | null)[],
  solid: readonly boolean[],
  counted: (a: number) => boolean,
): BendMeter {
  const index = new Map(piece.map((a, i) => [a, i]));
  const edges: [number, number][] = [];
  const orders: number[] = [];
  for (const [k, i] of mol.bondIndex) {
    const [a, b] = k.split(",").map(Number);
    if (!index.has(a) || !index.has(b)) continue;
    edges.push([index.get(a)!, index.get(b)!]);
    orders.push(mol.bonds[i].order);
  }
  const rings = mol.rings.filter((r) => r.every((a) => index.has(a))).map((r) => r.map((a) => index.get(a)!));
  const elements = piece.map((a) => mol.el[a]);
  const perspective = piece.map((a) => solid[a] ?? false);
  const depths = piece.map((a) => depth[a] ?? null);
  // (the same arrays each time: the instruments read the structure once)
  const geometry = (pos: Grown): Geometry => ({ x: piece.map((a) => pos.get(a)!.x), y: piece.map((a) => pos.get(a)!.y), edges, orders, elements, rings, perspective, depth: depths });
  const read = (atoms: readonly { atom: number; by: number }[], out: Map<number, number>) => {
    for (const t of atoms) if (counted(piece[t.atom])) out.set(piece[t.atom], (out.get(piece[t.atom]) ?? 0) + t.by);
    return out;
  };
  const bentAt = (pos: Grown) => {
    const g = geometry(pos);
    return read([...trigonalBends(g).atoms, ...bisectorMisses(g).atoms], new Map());
  };
  const eachAt = (pos: Grown): [Map<number, number>, Map<number, number>] => {
    const g = geometry(pos);
    return [read(trigonalBends(g).atoms, new Map()), read(bisectorMisses(g).atoms, new Map())];
  };
  return Object.assign((pos: Grown) => [...bentAt(pos).values()].reduce((sum, by) => sum + by, 0), { bentAt, eachAt });
}

/**
 * How bent a drawing is, in degrees summed (`bendMeter`), and each atom bent: both instruments' together (`bentAt`), or each
 * instrument's on its own (`eachAt`: `trigonalBends`, then `bisectorMisses`).
 */
export type BendMeter = ((pos: Grown) => number) & {
  bentAt: (pos: Grown) => Map<number, number>;
  eachAt: (pos: Grown) => [Map<number, number>, Map<number, number>];
};

/**
 * What the last step (`straightened`) may not make worse, as a piece's finished drawing will be measured (`measureDrawing`): its
 * faults (`faultsRead`), its labels' crowding and how far it reads against the way a drawing is read (`readingOrder`) - with the
 * H's its flat stereocentres will be drawn with (`placeStereo`) as atoms on their bonds, its wedges, and each label on an upright
 * bond read the way it reads best (`readingsChosen`): an H drawn on a centre counts as the ink it will be. And last, how many of its
 * flat stereocentres its wedges and drawn H's no longer state as given, read back as Clean-up reads a drawing (./drawn `readStereo`):
 * a centre with two of its bonds in line or on top of each other states none, and Clean-up would leave the structure as drawn. Each
 * Infinity for a drawing that turns a biaryl's groups beside its bond syn (`keepsAnti`).
 */
export function drawnFlaws(mol: Molecule, piece: readonly number[], depth: readonly (number | null)[], solid: readonly boolean[], keepsAnti: (pos: Grown) => boolean, marksAt = marksOn(mol, piece, solid)): Flaws {
  const index = new Map(piece.map((a, i) => [a, i]));
  const edges: [number, number][] = [];
  const orders: number[] = [];
  const cisTrans: { bond: number; refs: [number, number]; cis: boolean }[] = [];
  for (const [k, i] of mol.bondIndex) {
    const [a, b] = k.split(",").map(Number);
    if (!index.has(a) || !index.has(b)) continue;
    const st = mol.bonds[i].stereo;
    if (st && mol.bonds[i].order === 2) cisTrans.push({ bond: edges.length, refs: [index.get(st.refs[0])!, index.get(st.refs[1])!], cis: st.cis });
    edges.push([index.get(a)!, index.get(b)!]);
    orders.push(mol.bonds[i].order);
  }
  const tetra = new Map([...mol.tetra].filter(([a]) => index.has(a) && !solid[a]));
  const n = piece.length;
  const structure = (on: readonly number[]) => {
    const hydrogens = piece.map((a) => mol.hs[a]);
    const hEdges: [number, number][] = [...edges];
    on.forEach((a, k) => {
      hEdges.push([index.get(a)!, n + k]);
      hydrogens[index.get(a)!] = Math.max(0, hydrogens[index.get(a)!] - 1);
    });
    const more = <T,>(list: T[], v: T) => [...list, ...on.map(() => v)];
    return {
      edges: hEdges,
      orders: more(orders, 1),
      straight: more(piece.map((a) => mol.straight.has(a)), false),
      labelled: more(piece.map((a) => (mol.el[a] !== "C" && mol.el[a] !== "*") || mol.charge[a] !== 0), true),
      elements: more(piece.map((a) => mol.el[a]), "H"),
      hydrogens: more(hydrogens, 0),
      charges: more(piece.map((a) => mol.charge[a]), 0),
      fourForm: more(piece.map((a) => mol.fourForm.get(a)), undefined),
      onward: more(piece.map((a) => mol.onward.has(a)), false),
      longChain: more(piece.map((a) => mol.longChain.get(a)), undefined),
      sides: more(piece.map((a) => mol.input.atoms[a]?.labelSide), undefined),
      cisTrans,
      perspective: more(piece.map((a) => solid[a] ?? false), false),
      depth: more(piece.map((a) => depth[a] ?? null), null),
      tetra: more(
        piece.map((a) => {
          const t = mol.tetra.get(a);
          return t && { neighbours: t.neighbours.map((b) => (b < 0 ? -1 : (index.get(b) ?? -1))), volume: t.volume };
        }),
        undefined,
      ),
      sugars: sugarsIn(mol, index),
      labelRoom: 0,
      inkRoom: 0,
    };
  };
  // (the arrays for one set of centres drawn with an H, kept while it is the same: the measure reads a structure once)
  let kept: { key: string; g: ReturnType<typeof structure> } | null = null;
  const read = (g: Geometry) => {
    const m = layoutMetrics({ ...g, reads: readingsChosen(g) });
    return [faultsRead(m), m.crowdedLabels, m.readingOrder];
  };
  // (how many of the flat centres the drawing does not state as given, by its wedges and its drawn H's: read as Clean-up reads a
  //  drawing - ./drawn `readStereo`, a centre it leaves unread at a wedge being one Clean-up leaves as drawn - none read, or the other)
  const unstated = (g: ReturnType<typeof structure>, x: readonly number[], y: readonly number[], marks: readonly Mark[], drawnOn: readonly number[]) => {
    const atoms: DrawnAtom[] = x.map((_, i) => ({
      x: x[i],
      y: y[i],
      el: g.elements[i],
      hs: g.hydrogens[i],
      ...(g.charges[i] ? { charge: g.charges[i] } : {}),
      ...(g.depth[i] != null ? { z: g.depth[i]! } : {}),
      ...(g.perspective[i] && g.tetra[i] ? { centre: true } : {}),
    }));
    const bonds: DrawnBond[] = g.edges.map(([a, b], e) => ({ a, b, order: g.orders[e] }));
    for (const m of marks) bonds[m.e].wedge = { narrow: m.narrow, stereo: m.stereo };
    const read = readStereo(atoms, bonds).tetra;
    return [...tetra.keys()].filter((c) => {
      const i = index.get(c)!;
      const u = read.get(i);
      const h = drawnOn.indexOf(c);
      return !u || !sameConfiguration(g.tetra[i]!, u, (m) => (h >= 0 && m === n + h ? -1 : m));
    }).length;
  };
  const bare = structure([]);
  const at = (pos: Grown) => ({ x: piece.map((a) => pos.get(a)!.x), y: piece.map((a) => pos.get(a)!.y) });
  const rough = (pos: Grown) => (keepsAnti(pos) ? read({ ...bare, ...at(pos), wedged: [] }) : [Infinity, Infinity, Infinity]);
  const flaws = (pos: Grown) => {
    if (!keepsAnti(pos)) return [Infinity, Infinity, Infinity, Infinity];
    const stereo = marksAt(pos);
    const drawn = stereo.hydrogens.filter((h) => index.has(h.on));
    const drawnOn = drawn.map((h) => h.on);
    const key = drawnOn.join(",");
    if (kept?.key !== key) kept = { key, g: structure(drawnOn) };
    const g = kept.g;
    const marks: Mark[] = stereo.wedges.flatMap((w) => {
      const from = index.get(w.from);
      const to = w.to === -1 ? n + drawnOn.indexOf(w.from) : index.get(w.to);
      if (from == null || to == null || to < 0) return [];
      const e = g.edges.findIndex(([p, q]) => (p === from && q === to) || (q === from && p === to));
      return e >= 0 ? [{ e, narrow: from, stereo: w.stereo }] : [];
    });
    const { x, y } = at(pos);
    const [xs, ys] = [[...x, ...drawn.map((h) => h.at.x)], [...y, ...drawn.map((h) => h.at.y)]];
    return [...read({ ...g, x: xs, y: ys, wedged: marks.map((m) => m.e) }), tetra.size ? unstated(g, xs, ys, marks, drawnOn) : 0];
  };
  return Object.assign(flaws, { rough });
}

/** The wedges and the H's a piece's flat stereocentres will be drawn with at `pos` (`placeStereo`), a cage's laid flat on the bonds `into` has. */
function marksOn(mol: Molecule, piece: readonly number[], solid: readonly boolean[], into?: ReadonlyMap<number, readonly number[]>): (pos: Grown) => Pick<ReturnType<typeof placeStereo>, "wedges" | "hydrogens"> {
  const here = new Set(piece);
  const tetra = new Map([...mol.tetra].filter(([a]) => here.has(a) && !solid[a]));
  return (pos) => (tetra.size ? placeStereo(mol, pos as Map<number, Point>, tetra, undefined, undefined, undefined, undefined, into) : { wedges: [], hydrogens: [] });
}

/**
 * Where a piece's labels land (`labelsLanding`) as the page will draw it at `pos`: each flat stereocentre's wedge and drawn H
 * placed as they will be (`placeStereo`), each label on an upright bond read as `readings` puts it.
 */
function landingIn(mol: Molecule, piece: readonly number[], solid: readonly boolean[], readings: (pos: Grown) => readonly (LabelSide | undefined)[], marksAt = marksOn(mol, piece, solid)): (pos: Grown) => ReadonlySet<string> {
  const index = new Map(piece.map((a, i) => [a, i]));
  const bonds = [...mol.bondIndex].flatMap(([k, i]) => {
    const [a, b] = k.split(",").map(Number);
    return index.has(a) && index.has(b) ? [{ a: index.get(a)!, b: index.get(b)!, order: mol.bonds[i].order }] : [];
  });
  const atoms = piece.map((a) => ({ el: mol.el[a], hs: mol.hs[a], charge: mol.charge[a], labelSide: mol.input.atoms[a]?.labelSide, behind: mol.input.atoms[a]?.behind }));
  return (pos) => {
    const stereo = marksAt(pos);
    return landingOf(
      atoms,
      bonds,
      (i) => pos.get(piece[i])!,
      {
        wedges: stereo.wedges.flatMap((w) => (index.has(w.from) && (w.to === -1 || index.has(w.to)) ? [{ from: index.get(w.from)!, to: w.to === -1 ? -1 : index.get(w.to)!, stereo: w.stereo }] : [])),
        hydrogens: stereo.hydrogens.flatMap((h) => (index.has(h.on) ? [{ on: index.get(h.on)!, at: h.at }] : [])),
      },
      readings(pos),
    );
  };
}

/**
 * Where a bond runs through an atom's label in a piece at `pos`, with the room the page keeps round a label (`LABEL_CLEARANCE`, as
 * `labelsCrossed`): `a/b-c`, by the atoms' places in the piece; of the labels of the atoms `carried` only, where given, every atom
 * still drawn as it is. Read as `readings` puts each label, and without the wedges and H's drawn on centres, which placing would cost
 * a move tried far more than the reading: what it guards is a move's own label (`roomForHydrogens`).
 */
function carriedThrough(mol: Molecule, piece: readonly number[], readings: (pos: Grown) => readonly (LabelSide | undefined)[]): (pos: Grown, carried?: ReadonlySet<number>) => ReadonlySet<string> {
  const index = new Map(piece.map((a, i) => [a, i]));
  const bonds = [...mol.bondIndex].flatMap(([k, i]) => {
    const [a, b] = k.split(",").map(Number);
    return index.has(a) && index.has(b) ? [{ a: index.get(a)!, b: index.get(b)!, order: mol.bonds[i].order }] : [];
  });
  const atoms = piece.map((a) => ({ el: mol.el[a], hs: mol.hs[a], charge: mol.charge[a], labelSide: mol.input.atoms[a]?.labelSide, behind: mol.input.atoms[a]?.behind }));
  return (pos, carried) => {
    const landed = landingOf(atoms, bonds, (i) => pos.get(piece[i])!, { wedges: [], hydrogens: [] }, readings(pos), LABEL_CLEARANCE, carried);
    return new Set([...landed].filter((k) => k.includes("/")));
  };
}

/**
 * What the last step may not make worse (`drawnFlaws`), and the same measured roughly, without the H's drawn on centres or the
 * wedges (`rough`, its first three only): far quicker, as placing them is what takes the time, and a move that makes it worse is not
 * tried further.
 */
export type Flaws = ((pos: Grown) => readonly number[]) & { rough: (pos: Grown) => readonly number[] };

/** A wedge as `drawnFlaws` measures it: its bond, by its place among the piece's edges, and its narrow end, by its place in the piece. */
type Mark = { e: number; narrow: number; stereo: "up" | "down" };

/** How many degrees off an atom must be before the last step tries to set it right: the instruments' own threshold. */
const BENT = 0.5;

/** How many times the last step goes over a drawing's bent atoms (`straightened`): a move taken can free another. */
const STRAIGHT_ROUNDS = 3;

/** How many of the moves that restore an atom's angles are tried, the straightest first (`straightened`). */
const STRAIGHT_TRIES = 16;

/**
 * The last step of a piece's drawing, after the passes have set it right as they always have (`rejoin`, `untangle`,
 * `faceSugars`, `roomForHydrogens`, `settleFans`): each atom whose angles the instruments read (`bendMeter`) and find more than
 * half a degree off, the most bent first, has its angles restored where that brings nothing into the way. A trigonal atom (a
 * double bond's, outside a ring of eight or fewer) keeps 120 degrees; a ring atom with two ring bonds keeps its one or two bonds
 * out on the bisector of the larger angle between them. The moves (`restoring`): the smaller side turned about the atom to the
 * way the rule sets it, or both smaller sides; its two branches swapped as they are set so; and each side so turned flipped over
 * its own bond. A move is taken only where the drawing is less bent after it and its faults (`flaws`: atoms on atoms, crossings,
 * atoms on bonds, a label's H in the way, and before them what it misstates) are no more - avoiding them comes first, as the
 * maintainer ruled - measured with the H's drawn on centres and without (`Flaws.rough`), nor its labels' crowding or how far it reads against the way a drawing is read (a sugar's ring O, its
 * anomeric carbon on the right, an acid's C=O up), nor the stereocentres its wedges no longer state (one left with two of its bonds
 * in line, read as Clean-up reads it): so a bend stays only where every move that would set it right adds one. The way the piece is turned is
 * left as it is: the largest side of an atom never moves (`movable` says which sides may).
 */
export function straightened(
  mol: Molecule,
  piece: readonly number[],
  start: Grown,
  flaws: Flaws,
  bend: BendMeter,
  movable: (side: readonly number[]) => boolean,
): Grown {
  const here = new Set(piece);
  let pos: Grown = start;
  let bent = bend.bentAt(pos);
  if (![...bent.values()].some((by) => by > BENT)) return pos;
  // (measured roughly first, and in full only where a move passes that: placing the H's drawn on centres takes the time)
  const worse = (f: readonly number[], than: readonly number[]) => f.some((v, i) => v > than[i] + 1e-9);
  let roughNow = flaws.rough(pos);
  let now: readonly number[] | null = null;
  let total = bend(pos);
  for (let round = 0; round < STRAIGHT_ROUNDS; round++) {
    let taken = false;
    const atoms = [...bent].filter(([, by]) => by > BENT).sort((p, q) => q[1] - p[1] || p[0] - q[0]);
    for (const [a] of atoms) {
      const offered = restoring(mol, here, pos, a, movable);
      const tries = offered
        .map((trial) => ({ trial, bend: bend(trial) }))
        .filter((t) => t.bend < total - 1e-6)
        // (the straightest first; as straight, as they were offered: the fewest atoms moved, unflipped)
        .sort((p, q) => p.bend - q.bend)
        .slice(0, STRAIGHT_TRIES);
      for (const t of tries) {
        const r = flaws.rough(t.trial);
        if (worse(r, roughNow)) continue;
        now ??= flaws(pos);
        const f = flaws(t.trial);
        if (worse(f, now)) continue;
        pos = t.trial;
        now = f;
        roughNow = r;
        total = t.bend;
        taken = true;
        break;
      }
    }
    if (!taken) break;
    bent = bend.bentAt(pos);
  }
  return pos;
}

/**
 * The moves that restore atom `a`'s angles in `pos`, as trial drawings (`straightened`): `a`'s neighbours parted into the sides
 * they hang on (a ring through `a` is one side), the largest kept where it is and each other side that may move (`movable`) turned
 * about `a` rigidly - one side alone to the bisector of the larger angle the rest leaves it, or two, set 120 degrees off the
 * largest in their own order or swapped; at a ring atom, its bonds out turned together onto the bisector of its ring bonds, or one
 * of two set across the bisector from the other. Then each of those with a side so turned flipped over its own bond, too.
 */
function restoring(mol: Molecule, here: ReadonlySet<number>, pos: Grown, a: number, movable: (side: readonly number[]) => boolean): Grown[] {
  const at = pos.get(a)!;
  const nb = mol.neighbours[a].filter((b) => here.has(b));
  if (nb.length < 2 || nb.length > 4) return [];
  const way = (b: number) => ownMath.atan2(pos.get(b)!.y - at.y, pos.get(b)!.x - at.x);
  // the sides: each neighbour's, those that meet one
  const sides: { nb: number[]; atoms: number[] }[] = [];
  for (const b of nb) {
    if (sides.some((s) => s.nb.includes(b))) continue;
    const atoms = sideAtoms(mol, a, b);
    sides.push({ nb: nb.filter((c) => atoms.includes(c)), atoms });
  }
  if (sides.length < 2) return [];
  const largest = sides.reduce((m, s) => (s.atoms.length > m.atoms.length ? s : m));
  const sideOf = (b: number) => sides.find((s) => s.nb.includes(b))!;
  const free = (s: (typeof sides)[number]) => s !== largest && movable(s.atoms);
  // the bisector of the larger angle between two bonds (on the side of `toward` where they lie in one line)
  const bisector = (p: number, q: number, toward: number) => {
    const bx = -(ownMath.cos(p) + ownMath.cos(q));
    const by = -(ownMath.sin(p) + ownMath.sin(q));
    if (ownMath.hypot(bx, by) > 1e-6) return ownMath.atan2(by, bx);
    return ownMath.sin(toward - p) >= 0 ? p + Math.PI / 2 : p - Math.PI / 2;
  };
  // each set of turns: a side's turn, by side
  const plans: Map<(typeof sides)[number], number>[] = [];
  const plan = (turns: [(typeof sides)[number], number][]) => {
    const moved = turns.filter(([, t]) => Math.abs(wrap(t)) > 1e-9);
    if (!moved.length || moved.some(([s]) => !free(s))) return;
    plans.push(new Map(moved.map(([s, t]) => [s, wrap(t)])));
  };
  const ringBonds = nb.filter((b) => mol.ringBonds.has(a < b ? `${a},${b}` : `${b},${a}`));
  const outs = nb.filter((b) => !ringBonds.includes(b) && mol.el[b] !== "H");
  // (a ring atom's one bond out set on its bisector with the angle at the chain atom next out opened to make room: tried last)
  const opened: Grown[] = [];
  if (ringBonds.length === 2 && outs.length === 1) opened.push(...openedNextOut(mol, here, pos, a, ringBonds, outs[0], movable));
  if (ringBonds.length === 2 && outs.length >= 1 && outs.length <= 2) {
    // a ring atom: its bonds out on the bisector of the larger angle between its ring bonds
    const [p, q] = ringBonds.map(way);
    const mean = ownMath.atan2(outs.reduce((s, b) => s + ownMath.sin(way(b)), 0), outs.reduce((s, b) => s + ownMath.cos(way(b)), 0));
    const bis = bisector(p, q, mean);
    const ring = sideOf(ringBonds[0]);
    if (outs.every((b) => sideOf(b) !== ring)) {
      plan(outs.map((b) => [sideOf(b), bis - mean]));
      if (outs.length === 2 && sideOf(outs[0]) !== sideOf(outs[1])) {
        plan([[sideOf(outs[0]), 2 * bis - way(outs[1]) - way(outs[0])]]);
        plan([[sideOf(outs[1]), 2 * bis - way(outs[0]) - way(outs[1])]]);
      }
      // (or the ring turned whole about it, where the ring is the smaller side)
      plan([[ring, mean - bis]]);
    }
  }
  if (nb.length === 3) {
    // a trigonal atom: 120 degrees between each two of its bonds
    const k = sideOf(nb[0]) === largest ? nb[0] : sideOf(nb[1]) === largest ? nb[1] : nb[2];
    const [o1, o2] = nb.filter((b) => b !== k);
    // (the other two in their order round the atom from it)
    const ccw = (b: number) => (((way(b) - way(k)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const [first, second] = ccw(o1) <= ccw(o2) ? [o1, o2] : [o2, o1];
    const [s1, s2] = [sideOf(first), sideOf(second)];
    if (s1 !== s2 && s1 !== largest && s2 !== largest) {
      const ideal = way(k);
      plan([
        [s1, ideal + (2 * Math.PI) / 3 - way(first)],
        [s2, ideal + (4 * Math.PI) / 3 - way(second)],
      ]);
      plan([
        [s1, ideal + (4 * Math.PI) / 3 - way(first)],
        [s2, ideal + (2 * Math.PI) / 3 - way(second)],
      ]);
    }
    for (const [o, rest] of [
      [first, [k, second]],
      [second, [k, first]],
    ] as const) {
      const s = sideOf(o);
      if (rest.some((b) => sideOf(b) === s)) continue;
      plan([[s, bisector(way(rest[0]), way(rest[1]), way(o)) - way(o)]]);
    }
    // (a side holding two of its bonds - a ring through it - turned whole: the third bond onto the bisector of its two)
    for (const s of sides) {
      if (s.nb.length !== 2) continue;
      const o = nb.find((b) => !s.nb.includes(b))!;
      plan([[s, way(o) - bisector(way(s.nb[0]), way(s.nb[1]), way(o))]]);
    }
  }
  const out: Grown[] = [];
  const flipped: Grown[] = [];
  for (const turns of plans) {
    const trial = new Map(pos);
    for (const [s, t] of turns) turnSide(trial, s.atoms, at, t);
    out.push(trial);
    // (and each side turned that hangs on one bond, flipped over it: one, or both)
    const flippable = [...turns.keys()].filter((s) => s.nb.length === 1 && s.atoms.length > 1);
    for (let mask = 1; mask < 1 << flippable.length; mask++) {
      const f = new Map(trial);
      flippable.forEach((s, i) => {
        if (!(mask & (1 << i))) return;
        const pb = f.get(s.nb[0])!;
        for (const v of s.atoms) if (v !== s.nb[0]) f.set(v, mirror(f.get(v)!, at, pb));
      });
      flipped.push(f);
    }
  }
  return [...out, ...flipped, ...opened];
}

/** The angle the chain atom next out of a ring atom is opened to, where that makes room for the ring atom's bond out on its bisector (`openedNextOut`). */
export const OPENED_TO = rad(150);

/**
 * The moves that set ring atom `a`'s one bond out, to `c`, on the bisector of its ring bonds (`ringBonds`) and open the angle at `c`
 * to `OPENED_TO` - a methylene between the ring and the rest, a benzyl's CH2 - so that what the bisector alone would lay on something
 * is carried clear (`restoring`, tried after the moves that keep 120 degrees at `c`). `c` is a carbon on no ring, its two bonds single
 * and to heavy atoms, and the angle between them under `OPENED_TO`. Where the ring is the smaller side at `a`, the ring and all on it
 * turn about `c`, opening the angle there, and then about `a` onto its bisector; where the rest beyond `c` is, `c` and all beyond it
 * turn about `a` onto the bisector, and then what lies beyond `c` turns about `c`, opening the angle there. The side so turned about
 * `c` may also lie flipped over its own bond, its other face out. The side that never moves is the largest at each atom (`movable`).
 */
function openedNextOut(
  mol: Molecule,
  here: ReadonlySet<number>,
  pos: Grown,
  a: number,
  ringBonds: readonly number[],
  c: number,
  movable: (side: readonly number[]) => boolean,
): Grown[] {
  const heavy = mol.neighbours[c].filter((v) => here.has(v) && mol.el[v] !== "H");
  if (mol.el[c] !== "C" || mol.charge[c] !== 0 || mol.ringsOf[c].length || heavy.length !== 2 || mol.linked[c].length !== mol.neighbours[c].length) return [];
  if (heavy.some((v) => orderOf(mol, c, v) !== 1)) return [];
  const d = heavy[0] === a ? heavy[1] : heavy[0];
  const way = (p: Grown, from: number, to: number) => angleOf(sub(p.get(to)!, p.get(from)!));
  // (the bisector of the larger angle between `a`'s two ring bonds, as they lie in `p`)
  const bisectorAt = (p: Grown) => way2(way(p, a, ringBonds[0]), way(p, a, ringBonds[1]));
  const ringSide = sideAtoms(mol, a, ringBonds[0]);
  const outSide = sideAtoms(mol, a, c);
  const aSide = sideAtoms(mol, c, a);
  const dSide = sideAtoms(mol, c, d);
  // (the angle at `c` opened: the side `turning` turned about `c` away from the other bond there, `other`)
  const open = (p: Grown, turning: readonly number[], other: number, moving: number) => {
    const t = wrap(way(p, c, moving) - way(p, c, other));
    if (Math.abs(t) >= OPENED_TO - 1e-6) return false;
    turnSide(p, turning, p.get(c)!, Math.sign(t) * (OPENED_TO - Math.abs(t)));
    return true;
  };
  // (and that side flipped over its own bond from `c`)
  const flippedOver = (p: Grown, turning: readonly number[], first: number) => {
    const f = new Map(p);
    for (const v of turning) if (v !== first) f.set(v, mirror(f.get(v)!, p.get(c)!, p.get(first)!));
    return f;
  };
  const out: Grown[] = [];
  if (ringSide.length < outSide.length && aSide.length < dSide.length && !ringSide.includes(c) && movable(aSide)) {
    // the ring the smaller side: turned about `c`, then onto its bisector at `a`
    const trial = new Map(pos);
    if (open(trial, aSide, d, a)) {
      turnSide(trial, ringSide, trial.get(a)!, wrap(way(trial, a, c) - bisectorAt(trial)));
      out.push(trial, flippedOver(trial, aSide, a));
    }
  } else if (outSide.length < ringSide.length && !outSide.includes(a) && movable(outSide)) {
    // the rest beyond `c` the smaller side: `c` onto the bisector at `a`, then the angle at `c` opened
    const trial = new Map(pos);
    turnSide(trial, outSide, pos.get(a)!, wrap(bisectorAt(trial) - way(trial, a, c)));
    if (open(trial, dSide, a, d)) out.push(trial, flippedOver(trial, dSide, d));
  }
  return out;
}

export function scorer(
  mol: Molecule,
  piece: number[],
  depth: readonly (number | null)[] = [],
  solid: readonly boolean[] = [],
  hydrogenRoom?: number,
  sugarFaces?: boolean,
  hydrogenInk?: boolean,
  labelRoom?: number,
  inkRoom?: number,
): Scorer {
  const index = new Map(piece.map((a, i) => [a, i]));
  const edges: [number, number][] = [];
  const orders: number[] = [];
  const cisTrans: { bond: number; refs: [number, number]; cis: boolean }[] = [];
  for (const [k, i] of mol.bondIndex) {
    const [a, b] = k.split(",").map(Number);
    if (!index.has(a)) continue;
    const st = mol.bonds[i].stereo;
    if (st && mol.bonds[i].order === 2) {
      // (the bond's ends in the same order as the edge, the refs with them)
      cisTrans.push({ bond: edges.length, refs: [index.get(st.refs[0])!, index.get(st.refs[1])!], cis: st.cis });
    }
    edges.push([index.get(a)!, index.get(b)!]);
    orders.push(mol.bonds[i].order);
  }
  const rings = mol.rings
    .filter((r) => index.has(r[0]))
    .map((r) => r.map((a) => index.get(a)!));
  const elements = piece.map((a) => mol.el[a]);
  const hydrogens = piece.map((a) => mol.hs[a]);
  const charges = piece.map((a) => mol.charge[a]);
  const fourForm = piece.map((a) => mol.fourForm.get(a));
  const onward = piece.map((a) => mol.onward.has(a));
  const longChain = piece.map((a) => mol.longChain.get(a));
  // (a star at a pi system's centre is drawn as nothing)
  const labelled = piece.map((a) => (mol.el[a] !== "C" && mol.el[a] !== "*") || mol.charge[a] !== 0);
  const perspective = piece.map((a) => solid[a] ?? false);
  const depths = piece.map((a) => depth[a] ?? null);
  const sugars = sugarsIn(mol, index);
  const tetra = piece.map((a) => {
    const t = mol.tetra.get(a);
    return t && { neighbours: t.neighbours.map((b) => (b < 0 ? -1 : index.get(b)!)), volume: t.volume };
  });
  const sides = piece.map((a) => mol.input.atoms[a]?.labelSide);
  const straight = piece.map((a) => mol.straight.has(a));
  const placed = (pos: Grown) => {
    const at = piece.map((a) => pos.get(a)!);
    return { x: at.map((p) => p.x), y: at.map((p) => p.y) };
  };
  // (each label on an upright bond read the way it runs into less - HO, or OH - as the drawing will be: `readingsChosen`)
  const readings = (pos: Grown, at = placed(pos), cells?: Cells) =>
    readingsChosen({ ...at, edges, elements, hydrogens, sides, labelled, perspective, depth: depths }, cells);
  const geometry = (at: ReturnType<typeof placed>) => ({
    ...at,
    edges,
    orders,
    straight,
    elements,
    hydrogens,
    charges,
    fourForm,
    onward,
    longChain,
    sides,
    labelled,
    rings,
    cisTrans,
    perspective,
    depth: depths,
    tetra,
    hydrogenRoom,
    hydrogenInk,
    // (names' letters counted lightly while the parts are set - the way
    // a molecule is turned comes first - and made room for last, with
    // the H's)
    ...(hydrogenRoom === 0 ? { nameRoom: NAME_ROOM_FIRST } : {}),
    // (and labels near a vertex or each other, only where asked: made room for last)
    labelRoom: labelRoom ?? 0,
    inkRoom: inkRoom ?? 0,
    sugarFaces,
    sugars,
    // (the angle instruments weigh nothing: not read among the search's candidates)
    bends: false,
  });
  const metrics = (pos: Grown) => {
    const at = placed(pos);
    return layoutMetrics({ ...geometry(at), reads: readings(pos, at) });
  };
  const score = (pos: Grown, under = Infinity) => {
    const at = placed(pos);
    return scoreUnder(geometry(at), under, (cells) => readings(pos, at, cells));
  };
  return Object.assign(score, { metrics, readings: (pos: Grown) => readings(pos), atLeast: (pos: Grown) => scoreAtLeast(geometry(placed(pos))) });
}

/** A piece's measure, as one number, and as each of its measures; and which way its labels read (`readingsChosen`, by the piece's order). */
type Scorer = Score & { metrics: (pos: Grown) => LayoutMetrics; readings: (pos: Grown) => (LabelSide | undefined)[] };

/**
 * A drawing's faults: atoms on each other, bonds crossing, an atom on a
 * bond. Never acceptable (GR-4.3): where finished drawings are chosen
 * between, the one with fewer always wins, whatever else it costs, and
 * those with as many are chosen between as before (the maintainer,
 * 2026-10-29). Only there - inside the search, a drawing part made has
 * clashes the passes after it clear, and weighed above all else they
 * steer it off.
 */
const faultsIn = (m: LayoutMetrics) => m.overlaps + m.crossings + m.clashes;

/**
 * A drawing's faults as the instruments count them (scripts/layout/compare.ts): its `faultsIn` and each label's H in the way
 * (`LayoutMetrics.hydrogensInTheWay`) - and before all of them what it misstates (`flawsIn`). Read only where the drawing is
 * read so (`drawnFlaws`).
 */
const faultsRead = (m: LayoutMetrics) => flawsIn(m) + m.hydrogensInTheWay;

/**
 * What a drawing gets wrong, in order: first what it misstates - a double
 * bond drawn the other way round, a different molecule - then its faults
 * (`faultsIn`). One number, lower better, a misstatement outweighing any
 * count of faults: no drawing that reads as another molecule is chosen
 * over one that reads as this one, for fewer faults or anything else.
 */
const flawsIn = (m: LayoutMetrics) => MISSTATES * m.wrongDoubles + faultsIn(m);

/** What one misstatement counts for in `flawsIn`: more than any drawing's faults. */
const MISSTATES = 1_000_000;

/** Whether a system is a lone cage with three-rings fused on single bonds of it, each sharing exactly two atoms with the rest. */
function loneCageWithThrees(mol: Molecule, sys: RingSystem): boolean {
  const threes = sys.rings.filter((r) => mol.rings[r].length === 3);
  if (!threes.length) return false;
  const rest = sys.rings.filter((r) => mol.rings[r].length !== 3);
  const restAtoms = [...new Set(rest.flatMap((r) => mol.rings[r]))];
  if (!threes.every((r) => mol.rings[r].filter((a) => restAtoms.includes(a)).length === 2)) return false;
  return rest.length >= 2 && isCage(mol, { atoms: restAtoms, rings: rest });
}

/**
 * The centres of a system drawn by its forms that Meno's reader (drawn.ts) reads otherwise, or not at all, in a drawing at `pos` with its
 * groups set: the system's atoms at their depth, a group's first atom at the depth of the system's atom it leaves, the drawing's own wedges
 * and hashes - each centre read with its depth, as Meno reads a drawing in perspective.
 */
function formsMisread(
  input: LayoutInput,
  mol: Molecule,
  pos: ReadonlyMap<number, Point>,
  depth: readonly (number | null)[],
  sysAtoms: readonly number[],
  wedges: FormsInfo["wedges"],
): number[] {
  const inSys = new Set(sysAtoms);
  const z = (a: number): number | null => {
    if (depth[a] != null) return depth[a];
    const from = mol.neighbours[a].filter((c) => inSys.has(c) && depth[c] != null);
    return from.length ? from.reduce((t, c) => t + depth[c]!, 0) / from.length : null;
  };
  const atoms: DrawnAtom[] = input.atoms.map((a, i) => {
    const p = pos.get(i) ?? { x: 1e4 + i, y: 1e4 };
    const d = z(i);
    return { x: p.x, y: p.y, el: a.el, hs: a.hs ?? 0, ...(d != null ? { z: d } : {}), ...(inSys.has(i) && a.tetra ? { centre: true } : {}) };
  });
  const bonds: DrawnBond[] = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
  for (const w of wedges) {
    const bond = bonds.find((b) => (b.a === w.from && b.b === w.to) || (b.b === w.from && b.a === w.to));
    if (bond) bond.wedge = { narrow: w.from, stereo: w.stereo };
  }
  const read = readStereo(atoms, bonds);
  return sysAtoms.filter((c) => {
    const t = input.atoms[c].tetra;
    const u = t && read.tetra.get(c);
    return !!t && (!u || !sameConfiguration(t, u));
  });
}

/**
 * Why a finished drawing with systems drawn by their forms (`ruled`) is not taken, if it is not: a ring of five or six of such a system
 * with no form a reader knows; a stereocentre of it shown by none of the forms' means; a stereocentre Meno reads back otherwise or not at
 * all (readBack `misreadCentres`), or otherwise read flat as the drawing is written for a reader of wedges alone (`misreadFlat`); and in the drawing at bond length 1 (cageForms `formFaults`) a label on a bond, a label or an atom, two
 * labels too near to read apart, an atom on an atom or a bond, a group's bond over another
 * group's bond or wedge, or a group's bond across a ring bond where no break could be seen. Empty: the drawing is taken.
 */
function ruleFaults(input: LayoutInput, out: Layout2D, ruled: readonly { atoms: readonly number[]; rule: FormsInfo }[]): string[] {
  const mol = perceive(input);
  const lengths = input.bonds.map(({ a, b }) => ownMath.hypot(out.x[a] - out.x[b], out.y[a] - out.y[b])).filter((l) => l > 1e-6).sort((p, q) => p - q);
  const L = lengths.length ? lengths[lengths.length >> 1] : 1;
  const pos = new Map(out.x.map((x, i) => [i, { x: x / L, y: out.y[i] / L }]));
  const all = [...pos.keys()];
  const why: string[] = [];
  const said = (f: FormFault) => `${f.kind}: ${f.atoms.join(", ")}`;
  for (const { atoms, rule } of ruled) {
    for (const f of rule.forms) if (/other/.test(f.kind)) why.push(`no form: ${f.ring.join("-")}`);
    // (a stereocentre of the system shown by none of the forms' means - a chair's position, a chair fused on, a mark of its own)
    for (const r of rule.read) if (r.how === "none") why.push(`centre shown by no means: ${r.atom}`);
    why.push(...formFaults(mol, all, pos, atoms, { wedges: rule.wedges, depth: out.depth }).faults.map(said));
  }
  why.push(...misreadCentres(input, out));
  why.push(...misreadFlat(input, out));
  return why;
}

/**
 * The stereocentres a drawing does not show as given to a reader of the page flat, its depth dropped: the drawing as written for such a
 * reader (./wedgesForFlat: a wedge, or an H wedged, at each centre shown by its depth), read with no depth - each mark read
 * flat, as a reader of wedges alone reads it.
 */
function misreadFlat(input: LayoutInput, out: Layout2D): string[] {
  const { atoms, bonds, drawnH } = drawnOf(input, out);
  const given = new Map(input.atoms.flatMap((a, i) => (a.tetra ? [[i, a.tetra] as const] : [])));
  const added = wedgesForFlat(atoms, bonds, given);
  const flat: DrawnAtom[] = atoms.map(({ z: _z, centre: _centre, ...a }) => a);
  const flatBonds: DrawnBond[] = bonds.map((b) => ({ ...b }));
  const hOf = new Map(drawnH);
  for (const h of added.hydrogens) {
    flat.push({ ...h.at, el: "H", hs: 0 });
    flat[h.on] = { ...flat[h.on], hs: flat[h.on].hs - 1 };
    flatBonds.push({ a: h.on, b: flat.length - 1, order: 1 });
    hOf.set(h.on, flat.length - 1);
  }
  for (const w of added.wedges) {
    const to = w.to === -1 ? hOf.get(w.from) : w.to;
    const bond = flatBonds.find((b) => (b.a === w.from && b.b === to) || (b.b === w.from && b.a === to));
    if (bond) bond.wedge = { narrow: w.from, stereo: w.stereo };
  }
  const read = readStereo(flat, flatBonds).tetra;
  return [...given].flatMap(([c, t]) => {
    const u = read.get(c);
    return u && sameConfiguration(t, u, (n) => (n === hOf.get(c) ? -1 : n)) ? [] : [`${input.atoms[c].el}${c}: read flat, ${u ? "the other configuration" : "no configuration shown"}`];
  });
}
