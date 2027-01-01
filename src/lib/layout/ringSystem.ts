/**
 * A ring system laid out on its own, in a frame of its own: its rings as
 * regular polygons on the lattice, one after another.
 *
 * The first ring is set square on the lattice - a six-membered ring with two
 * sides upright - or, where the system has a macrocycle, the macrocycle is
 * first, drawn as a chain closed on itself. Each ring after it has some of
 * its atoms placed already, by the rings before it; the rest of the ring is
 * a run of atoms between two placed ones, laid on the arc of the ring's own
 * regular polygon between them. On a shared side, that is the regular
 * polygon fused on that side. Where more of the ring is placed - a ring
 * fused on two sides at once, as in pyrene, or a bridge - it is the part of
 * the polygon the placed atoms leave, on whichever side has room.
 */
import {
  add,
  angleOf,
  centroid,
  cross,
  dir,
  dist,
  len,
  mirror,
  norm,
  rad,
  scale,
  segmentsCross,
  splitWidestGap,
  sub,
  type Point,
} from "./geometry";
import { drawnRegular, keepsDoubles, macrocycleKeeping, macrocycleShapes, type RingDouble } from "./macrocycle";
import { sharesThreeAtoms } from "../chem/perception/rings";
import { isMetal, type Molecule, type RingSystem } from "./perceive";
import { byStructure, ringKey, ringRank } from "./ranks";
import { flatCost } from "./cage";
import { closedAgain, closedBetween, closedRound, closedWhole, FREE, type Bend } from "./closedRound";
import { acrossOf, acrossOutlines, roundCosts } from "./ringClasses";
import { acrossStretched } from "./ringAcross";
import { tetrapyrroleLaid } from "./tetrapyrrole";
import { anglesOwn, carbonylsOnRing, carbonylsOutOutlines, carbonylsTurnedIn, carbonylsWantOut, cornersHeld, groupsTurnedIn, heldOutlines, isTrigonal, lactoneTurnedIn, oddMacrolideOutlines, outlinesByClass } from "./ringClasses";
import { askedWay, deepestDent, type Outlined } from "./carbonylsOut";
import { insideRings } from "./bridgeInside";
import { bondAngles, type OutlineCosts } from "./outline";
import * as ownMath from "../ownMath";
import { MACROCYCLE } from "../chem/perception/rings";

/** Macrocycles are drawn as a closed zigzag - all but those drawn regular (`isMacrocycle`). */
export { MACROCYCLE };

const regularRings = new WeakMap<Molecule, Map<string, boolean>>();

/**
 * Whether a ring of the molecule's is drawn as a macrocycle, a closed
 * zigzag: nine atoms or more, and not one whose double bonds, all cis, no
 * zigzag of its size keeps, which is drawn as a regular polygon and laid out
 * as a ring of three to eight is - first or fused on to the rest by a side,
 * its groups hanging outside it (macrocycle `drawnRegular`).
 */
export function isMacrocycle(mol: Molecule, ring: readonly number[]): boolean {
  if (ring.length < MACROCYCLE) return false;
  let known = regularRings.get(mol);
  if (!known) regularRings.set(mol, (known = new Map()));
  const key = [...ring].sort((p, q) => p - q).join(",");
  let regular = known.get(key);
  if (regular == null) {
    regular = drawnRegular(ring, mol.rings, fixedDoubles(mol, ring));
    known.set(key, regular);
  }
  return !regular;
}

/** The circumradius of a regular polygon of `n` sides of length 1. */
const radius = (n: number) => 1 / (2 * ownMath.sin(Math.PI / n));

/**
 * The angle of a regular ring's first atom, round from its centre, that sets
 * it square: a triangle, pentagon, hexagon or heptagon with an apex at the
 * top; a square or octagon with a side level at the top.
 */
function squareStart(n: number): number {
  return n === 4 || n === 8 ? Math.PI / 2 + Math.PI / n : Math.PI / 2;
}

/** How many ways a ring system can be laid out: one per macrocycle shape offered. */
/**
 * A system of macrocycles strung through six-membered rings with chains
 * between (vancomycin) starts from the ring the most of them run through:
 * the macrocycles are then chains drawn between rings already regular.
 * That ring, or null for any other system.
 */
function hubOf(mol: Molecule, rings: number[][]): number[] | null {
  const macro = rings.filter((r) => isMacrocycle(mol, r));
  const runsThrough = (r: number[]) => macro.filter((m) => sharesThreeAtoms(r, m)).length;
  if (macro.length === 1) return blockHub(mol, rings, macro[0]);
  if (macro.length < 2) return null;
  const hubs = rings.filter((r) => r.length === 6 && runsThrough(r) >= 2);
  // (rings alike in that by their atoms, then by the canonical rank: never the one listed first)
  return hubs.sort((p, q) => runsThrough(q) - runsThrough(p) || byRing(mol)(p, q))[0] ?? null;
}

/** Two rings compared by their atoms as the structure has them (`ringKey`), then by the canonical rank (`ringRank`). */
function byRing(mol: Molecule): (p: readonly number[], q: readonly number[]) => number {
  return (p, q) => {
    const kp = ringKey(mol, p);
    const kq = ringKey(mol, q);
    return kp < kq ? -1 : kp > kq ? 1 : ringRank(mol, p) - ringRank(mol, q);
  };
}

/**
 * A macrocycle that runs through a block of rings fused to each other -
 * rifampicin's ansa chain through its naphthofuranone - starts from the
 * block, which stays regular: the macrocycle is then a chain drawn round
 * from it, as an ansa bridge is. The six-membered ring of the block it
 * runs through by the most atoms, then fused to the most others, or null.
 */
function blockHub(mol: Molecule, rings: number[][], macro: number[]): number[] | null {
  const small = rings.filter((r) => r.length < MACROCYCLE);
  const fused = (r: number[]) => small.filter((q) => q !== r && q.filter((a) => r.includes(a)).length === 2).length;
  const shared = (r: number[]) => r.filter((a) => macro.includes(a)).length;
  const hubs = small.filter((r) => r.length === 6 && sharesThreeAtoms(r, macro) && fused(r) >= 1);
  // (the one the macrocycle shares the most atoms with, then the most
  // fused, then by its atoms: rings tied in how fused they are went to the
  // one listed first)
  return hubs.sort((p, q) => shared(q) - shared(p) || fused(q) - fused(p) || byRing(mol)(p, q))[0] ?? null;
}

/** Where a large ring and two small ones meet at an atom: the small ring fused on a side of the large one, the small ring beside it, which meets the large one there alone, and the large ring from that atom along that side. */
type Meeting = { hub: number[]; beside: number[]; round: number[] };

/**
 * An atom in a large ring and in two small ones - where a cytochalasan's eleven-membered ring, its six and its lactam meet - the two
 * small rings sharing a side, one end of it that atom. Of several, the one whose fused ring has six atoms, then by the rings' atoms.
 * Null where there is none, or the system has more than one large ring. Two small rings each with a side on the large ring
 * (an avermectin's) are not such a pair: the corner they share is the large ring's own.
 */
function meetingIn(mol: Molecule, rings: number[][]): Meeting | null {
  const large = rings.filter((r) => isMacrocycle(mol, r));
  if (large.length !== 1) return null;
  const macro = large[0];
  const n = macro.length;
  const small = rings.filter((r) => r.length < MACROCYCLE);
  const found: Meeting[] = [];
  for (const beside of small) {
    const on = macro.filter((a) => beside.includes(a));
    if (on.length !== 1) continue;
    for (const hub of small) {
      const side = macro.filter((a) => hub.includes(a));
      if (hub === beside || side.length !== 2 || !side.includes(on[0]) || hub.filter((a) => beside.includes(a)).length !== 2) continue;
      const at = macro.indexOf(on[0]);
      const step = side.includes(macro[(at + 1) % n]) ? 1 : -1;
      if (!side.includes(macro[(at + step + n) % n])) continue;
      found.push({ hub, beside, round: macro.map((_, k) => macro[(((at + step * k) % n) + n) % n]) });
    }
  }
  const by = byRing(mol);
  return found.sort((p, q) => Number(q.hub.length === 6) - Number(p.hub.length === 6) || by(p.hub, q.hub) || by(p.beside, q.beside))[0] ?? null;
}

/** A system drawn with its large ring closed round from two small ones (`roundFromSmall`). */
export type Rounded = {
  pos: Map<number, Point>;
  /** Which way the two groups go that would lie on each other where the rings meet (`groupsMeeting`): by ring atom, then by the group's first atom, a point out along its bond. */
  ways: Map<number, Map<number, Point>>;
  /** How many heavy atoms the groups pointing into the large ring have. */
  inside: number;
};

/**
 * A system whose large ring and two small ones meet at an atom (`meetingIn`), laid from the small rings: the two regular, fused on
 * the side they share; the large ring then closed round from the side it has, taking the angle they leave at that atom
 * (closedRound.ts); any other ring after them, as on any system. The best few ways of closing it (`ROUNDS_TRIED`), the
 * drawing with what hangs from it choosing among them; null where there is no such atom, or no way closes. Kept for the system.
 */
export function roundFromSmall(mol: Molecule, sys: RingSystem): Rounded[] | null {
  const known = roundsKept.get(sys);
  if (known !== undefined) return known;
  const rings = sys.rings.map((i) => mol.rings[i]);
  const meeting = hubOf(mol, rings) ? null : meetingIn(mol, rings);
  const found = meeting && roundsOf(mol, rings, meeting);
  roundsKept.set(sys, found?.length ? found : null);
  return roundsKept.get(sys)!;
}

function roundsOf(mol: Molecule, rings: number[][], { hub, beside, round }: Meeting): Rounded[] {
  const pos = new Map<number, Point>();
  hub.forEach((a, i) => pos.set(a, scale(dir(squareStart(hub.length) - (i * 2 * Math.PI) / hub.length), radius(hub.length))));
  placeRing(beside, pos, rings);
  const [meet, next] = [pos.get(round[0])!, pos.get(round[1])!];
  const { costs, never, trigonal, inside } = roundCosts(mol, round, rings, fixedDoubles(mol, round));
  const half = 180 / hub.length + 180 / beside.length;
  const atMeeting: Bend = { best: half, least: Math.min(MEET_LEAST, half), most: half + MEET_WIDER, gives: MEET_GIVES };
  const shapes = closedRound(
    {
      size: round.length,
      meet,
      next,
      side: cross(sub(next, meet), sub(centroid(hub.map((a) => pos.get(a)!)), meet)) > 0 ? -1 : 1,
      bends: trigonal.map((t, i) => (!i ? atMeeting : t ? TRIGONAL : FREE)),
      costs,
      never,
      clear: [...pos].filter(([a]) => !round.includes(a)).map(([, p]) => p),
    },
    ROUNDS_TRIED,
  );
  return shapes.map((pts) => ({
    pos: new Map([...pos, ...round.slice(2).map((a, i) => [a, pts[i + 2]] as const)]),
    ways: groupsMeeting(mol, { hub, beside, round }, pos, pts),
    inside: inside(pts),
  }));
}

/**
 * The groups either side of the gap between a large ring and the small ring beside it, at the atom where they meet: the one on the
 * small ring's next atom - a lactam's C=O - and the one on the large ring's last - an ester's O. The gap is some 50 degrees, and each
 * on its own line the two would lie on each other; so the two are turned apart alike, by as much as sets their first atoms
 * `GROUPS_APART`, at most `GROUPS_TURN`. Where each is turned to; none where they stand apart, or where either atom has no group, or two.
 */
function groupsMeeting(mol: Molecule, { hub, beside, round }: Meeting, pos: ReadonlyMap<number, Point>, pts: readonly Point[]): Rounded["ways"] {
  const x = round[round.length - 1];
  const c = beside.find((a) => !round.includes(a) && !hub.includes(a) && mol.neighbours[a].includes(round[0]))!;
  const groupsOf = (a: number, ring: readonly number[]) => (mol.ringsOf[a].length === 1 ? mol.neighbours[a].filter((b) => mol.el[b] !== "H" && !ring.includes(b)) : []);
  const [onC, onX] = [groupsOf(c, beside), groupsOf(x, round)];
  if (onC.length !== 1 || onX.length !== 1) return new Map();
  const [at, pc, px] = [pos.get(round[0])!, pos.get(c)!, pts[pts.length - 1]];
  const lineC = angleOf(sub(pc, centroid(beside.map((a) => pos.get(a)!))));
  // (off the bisector of the ring's angle there, on its wider side: into the ring where its corner points in)
  const lineX = angleOf(scale(add(norm(sub(at, px)), norm(sub(pts[pts.length - 2], px))), -1));
  const way = cross(sub(pc, at), sub(px, at)) > 0 ? 1 : -1;
  for (let by = 0; ; by++) {
    const [tc, tx] = [add(pc, dir(lineC - way * rad(by))), add(px, dir(lineX + way * rad(by)))];
    if (by < GROUPS_TURN && dist(tc, tx) < GROUPS_APART) continue;
    return by ? new Map([[c, new Map([[onC[0], tc]])], [x, new Map([[onX[0], tx]])]]) : new Map();
  }
}

/**
 * The large ring's angle at the atom where it meets the small ones: best as wide as the gap left beside it, no less than 60 degrees -
 * its two neighbours there a bond apart - nor much wider than the gap; and it gives there more readily than at another atom.
 */
const MEET_LEAST = 60;
const MEET_WIDER = 12;
const MEET_GIVES = 2;
/** A trigonal atom's angle on it: 120 degrees, or near. */
const TRIGONAL: Bend = { best: 120, least: 115, most: 125, gives: 0.25 };

/** How far apart the first atoms of two groups side by side where rings meet are set, in bonds (`groupsMeeting`). */
const GROUPS_APART = 0.95;
/** The furthest either of them is turned off its line, in degrees: on a ring's corner of 138 degrees its bond then stands 150 from the nearer ring bond, short of where an atom reads as opened (151). */
const GROUPS_TURN = 39;

/** How many ways of closing a large ring round from the small rings it meets are each grown, the drawing that reads best kept (`roundFromSmall`). */
const ROUNDS_TRIED = 4;
const roundsKept = new WeakMap<RingSystem, Rounded[] | null>();

export function ringSystemVariants(mol: Molecule, sys: RingSystem): number {
  const rings = sys.rings.map((i) => mol.rings[i]);
  const macro = rings.filter((r) => isMacrocycle(mol, r));
  const big = Math.max(0, ...macro.map((r) => r.length));
  // (a metal two chelates or more close at: each way of setting them round it)
  if (!macro.length) return metalHub(mol, rings)?.orders.length ?? 1;
  if (hubOf(mol, rings)) return 1;
  const round = roundFromSmall(mol, sys);
  if (round) return round.length;
  const across = acrossDrawn(mol, sys);
  if (across) return across.length;
  return Math.max(...macro.filter((r) => r.length === big).map((r) => macrocycleVariants(mol, r, rings).length));
}

/**
 * Two rings of nine or more sharing a path, drawn as one ring and a bridge
 * across its inside (`acrossOf`): for each of the ring's outlines
 * (`acrossOutlines`), the ways of laying the bridge inside it on the
 * lattice, a few of the ring's bonds drawn longer where its inside is too
 * small (`acrossStretched`) - each the places of the ring's atoms and the
 * bridge's; the ring's groups pointing in kept clear of everything where
 * any outline has room for that, else of the bridge alone. Of all the outlines, only those whose ways draw the fewest
 * bonds longer, the best few (`ACROSS_TRIED`), each with its best few ways
 * (`BRIDGES_TRIED`). Null where the system is not so drawn: no such pair,
 * or no outline the bridge can be laid across. Kept for the system.
 */
function acrossDrawn(mol: Molecule, sys: RingSystem): Map<number, Point>[][] | null {
  if (acrossKept.has(sys)) return acrossKept.get(sys)!;
  const rings = sys.rings.map((i) => mol.rings[i]);
  const across = acrossOf(mol, rings);
  const outlines = across && acrossOutlines(mol, across, rings, fixedDoubles(mol, across.ring));
  const cis = chainCis(mol);
  // (with the ring's groups pointing in clear of all; where no outline has room for that, clear of the bridge alone)
  const waysIn = (groupsClear: boolean) => (outlines ?? []).map((shape) => acrossStretched(mol, across!, shape, rings, cis, groupsClear)).filter((w) => w.length);
  const clear = waysIn(true);
  const ways = clear.length ? clear : waysIn(false);
  const fewest = Math.min(...ways.map((w) => w[0].longer.length));
  const kept = ways
    .filter((w) => w[0].longer.length === fewest)
    .sort((p, q) => p[0].cost - q[0].cost)
    .slice(0, ACROSS_TRIED)
    .map((w) => w.slice(0, BRIDGES_TRIED).map((way) => way.pos));
  const found = kept.length ? kept : null;
  acrossKept.set(sys, found);
  return found;
}

/**
 * Whether a ring system is drawn as one ring and a bridge across its inside (`acrossDrawn`), as `placeRingSystem` draws it. Then
 * only the ring's bonds chosen for room are drawn longer: nothing set after draws any other bond of its piece longer or shorter, a
 * group in the way only turned (`untangle`, `roomForHydrogens`).
 */
export function drawnAcross(mol: Molecule, sys: RingSystem): boolean {
  const rings = sys.rings.map((i) => mol.rings[i]);
  return !hubOf(mol, rings) && acrossDrawn(mol, sys) !== null;
}

/** How many of a ring's outlines, and how many ways of laying its bridge across each, are each grown, the system that reads best kept (`acrossDrawn`). */
const ACROSS_TRIED = 3;
const BRIDGES_TRIED = 3;

const acrossKept = new WeakMap<RingSystem, Map<number, Point>[][] | null>();

/**
 * The shapes a macrocycle is tried in: those offered for its size - or,
 * where none of them can keep its double bonds' cis or trans as given
 * (two of them a few bonds apart want corners and zigzags at places no
 * offered shape has together), the best few of the size that can, as
 * many as are offered (`macrocycleKeeping`, looked for only then).
 */
function shapesFor(mol: Molecule, ring: number[]): Point[][] {
  const offered = macrocycleShapes(ring.length);
  const fixed = fixedDoubles(mol, ring);
  if (!fixed.length || offered.some((shape) => keepsDoubles(shape, fixed))) return offered;
  const keeping = macrocycleKeeping(ring.length, fixed, offered.length);
  return keeping.length ? keeping : offered;
}

/** A way a macrocycle is tried: a shape, and which of its places the ring's atom `i` takes. */
type Way = { shape: Point[]; at: (i: number) => number };

/** The runs of a molecule's macrocycles closed so far from a block of rings, by where that stands (`placeHeldRun`), null where none closes. */
type Runs = Map<string, Point[] | null>;
const runsFor = new WeakMap<Molecule, Runs>();
function runsOf(mol: Molecule): Runs {
  let runs = runsFor.get(mol);
  if (!runs) runsFor.set(mol, (runs = new Map()));
  return runs;
}

/**
 * The ways a macrocycle is tried: each of its shapes, its atoms set round
 * it as the groups on them want (`macrocycleFit`) - weighed by the group,
 * a methyl as much as a short chain and a little more for each atom on;
 * and, where that sets them otherwise, weighed by the atom, a chain by its
 * length: an allyl run across the ring's inside crowds it more than a
 * C=O and a methyl there (tacrolimus's). Each grown, the drawing that
 * reads best kept. A cyclic peptide is tried in its class's outlines
 * instead, found for its own atoms, which stand round each in ring order
 * (`outlinesByClass`); an odd macrolide in its own outlines too, after the
 * shapes, each turned to fit its lactone as the shapes are fitted
 * (`oddMacrolideOutlines`).
 * One of twelve or more that runs through a smaller ring, or has one fused
 * on a side, holds that ring to its shape (`cornersHeld`): where a way it
 * is tried turns a corner of that ring the other way - bending the ring in
 * there - only the ways that turn them all as the rings want are kept; and
 * outlines found for it with those corners held (`heldOutlines`) join them
 * where each of those turns its lactone's C=O into it, or none is left.
 */
export function macrocycleVariants(mol: Molecule, ring: number[], rings: number[][]): Way[] {
  let kept = waysKept.get(mol);
  if (!kept) waysKept.set(mol, (kept = new Map()));
  const asked = [ring, ...rings].map((r) => r.join()).join(";");
  const ways = kept.get(asked) ?? macrocycleWays(mol, ring, rings);
  kept.set(asked, ways);
  return ways;
}

/** The ways each macrocycle of a molecule is tried (`macrocycleVariants`), by the ring and the rings about it as they are asked for: worked out once, though every way placed asks again. */
const waysKept = new WeakMap<Molecule, Map<string, Way[]>>();

/** The ways `macrocycleVariants` tries where it is asked for none (`macrocycleWays`). */
function waysAsGiven(mol: Molecule, ring: number[], rings: number[][]): Way[] {
  const fixed = fixedDoubles(mol, ring);
  const byClass = outlinesByClass(mol, ring, rings, fixed);
  if (byClass) return byClass.map((shape) => ({ shape, at: (i: number) => i }));
  const n = ring.length;
  const shapes = shapesFor(mol, ring).flatMap((shape) => {
    const byGroup = macrocycleFit(mol, ring, shape, rings, 0.5);
    const byAtom = macrocycleFit(mol, ring, shape, rings, 1);
    const fits = byGroup.shift === byAtom.shift && byGroup.way === byAtom.way ? [byGroup] : [byGroup, byAtom];
    return fits.map(({ shift, way }) => ({ shape, at: (i: number) => (((shift + way * i) % n) + n) % n }));
  });
  const lactone = macrolactone(mol, ring, rings);
  const lying = (shape: Point[]) => ({ shape: lactone ? fittedToLactone(shape, lactone) : shape, at: (i: number) => i });
  const beside = (oddMacrolideOutlines(mol, ring, rings, fixed) ?? []).map(lying);
  const tried = [...shapes, ...beside];
  // (the rings it runs through held to their shape; where no way holds them and none can be found, the ways as they are)
  const held = cornersHeld(ring, rings);
  const holds = ({ shape, at }: Way) => !held || heldMisses(shape, at, held) === 0;
  // (where it gives to them (`LayoutInput.largeRingGives`), those regular on each way; one no way draws right joined by its outlines closed whole)
  const gives = !!mol.input.largeRingGives;
  const drawnRight = (way: Way) => holds(way) && !wrongDoubles(way.shape, fixed, way.at(0), (way.at(1) - way.at(0) + n) % n === 1 ? 1 : -1);
  const given = (ways: Way[]) => {
    if (!held || !gives) return ways;
    const regular = smallRegular(mol, ring, rings, ways);
    return regular.some(drawnRight) ? regular : [...(regular.length ? regular : ways), ...closedHolding(mol, ring, rings).map(lying)];
  };
  if (held && !tried.every(holds)) {
    // (outlines found for it join where each way that holds them turns its lactone's C=O into it, its groups mostly in with it)
    const holding = tried.filter(holds);
    const fair = holding.some(({ shape, at }) => {
      const out = cornersOut(shape);
      return !lactoneTurnedIn(mol, ring, ring.map((_, i) => out[at(i)]));
    });
    const found = fair ? [] : (heldOutlines(mol, ring, rings, fixed, held) ?? []).map(lying);
    if (holding.length || found.length) return given([...holding, ...found]);
  }
  return given(tried);
}

/** The ways `macrocycleVariants` tries, worked out: those it has, or the one outline it is asked in (`askedWay`). */
function macrocycleWays(mol: Molecule, ring: number[], rings: number[][]): Way[] {
  const asked = askedWay.of(ring);
  if (!asked) return waysAsGiven(mol, ring, rings);
  const way: Way[] = [{ shape: asked, at: (i) => i }];
  // (where it gives to the smaller rings on it, those regular on this way too)
  const regular = mol.input.largeRingGives ? smallRegular(mol, ring, rings, way) : [];
  return regular.length ? regular : way;
}

/**
 * A ring system's large ring whose C=O are to point out, and the outlines found for it (`carbonylsOutOutlines`; `turned`: a double bond
 * of it is drawn turned as it is), the best first: by the double bonds they turn, the corners held for a small ring they miss, the C=O
 * they lay on a ring atom, the C=O they turn in, how deep they are dented (to a quarter of a bond), and what the other groups pointing
 * in cost; each arrangement of corners once. Null where it has no such ring, or its drawing is settled otherwise.
 */
export function carbonylWaysOf(mol: Molecule, sys: RingSystem): { ring: number[]; ways: (turned: boolean) => Outlined[] } | null {
  const rings = sys.rings.map((i) => mol.rings[i]);
  const all = rings.filter((r) => isMacrocycle(mol, r));
  // (of several, the largest: the system is laid round it)
  const macro = all.filter((r) => all.every((q) => q.length <= r.length));
  if (macro.length !== 1 || !carbonylsWantOut(mol, macro[0]) || hubOf(mol, rings) || roundFromSmall(mol, sys) || acrossDrawn(mol, sys)) return null;
  const ring = macro[0];
  const fixed = fixedDoubles(mol, ring);
  const ways = (turned: boolean) => {
    const held = cornersHeld(ring, rings);
    const seen = new Set<string>();
    return carbonylsOutOutlines(mol, ring, rings, fixed, held, turned)
      .map((shape) => {
        const convex = cornersOut(shape);
        const outlined: Outlined = {
          shape,
          convex,
          turned: wrongDoubles(shape, fixed, 0, 1),
          missed: held ? heldMisses(shape, (i) => i, held) : 0,
          near: carbonylsOnRing(mol, ring, shape, convex),
          carbonyls: carbonylsTurnedIn(mol, ring, convex),
          dent: deepestDent(shape),
          opened: ring.length % 2 === 0 && !onLattice(shape),
        };
        const { missed, near, carbonyls, dent } = outlined;
        return { outlined, order: [outlined.turned, missed, near, carbonyls, Math.round(dent * 4), groupsTurnedIn(mol, ring, rings, convex)] };
      })
      .sort((p, q) => p.order.map((c, k) => c - q.order[k]).find((c) => c) ?? 0)
      .map(({ outlined }) => outlined)
      .filter(({ convex, opened }) => ((corners) => !seen.has(corners) && seen.add(corners))(`${convex.map(Number).join("")}${opened}`));
  };
  return { ring, ways };
}

/** Whether a closed shape's bonds all lie along the lattice's three directions. */
function onLattice(shape: readonly Point[]): boolean {
  const way = (i: number) => ownMath.atan2(shape[(i + 1) % shape.length].y - shape[i].y, shape[(i + 1) % shape.length].x - shape[i].x);
  return shape.every((_, i) => {
    const sixth = (way(i) - way(0)) / (Math.PI / 3);
    return Math.abs(sixth - Math.round(sixth)) < 0.01;
  });
}

/** How many outlines a macrocycle closed whole is tried in (`closedHolding`). */
const WHOLE_TRIED = 4;

/**
 * The outlines of a macrocycle none of whose ways holds the smaller rings on it to their shape with every double bond as given - a
 * ring of fifteen with a six and a five fused two atoms apart: closed whole, bent where it must be (closedRound.ts `closedWhole`), from
 * a corner a ring is held outside at, the first by structure. Each its atoms in ring order.
 */
function closedHolding(mol: Molecule, ring: number[], rings: number[][]): Point[][] {
  const held = heldAt(ring, rings)!;
  const n = ring.length;
  const by = byStructure(mol);
  const from = ring.flatMap((v, i) => (held.out.get(v) === true ? [1, -1].map((way) => ring.map((_, k) => ring[(((i + way * k) % n) + n) % n])) : []));
  const first = from.reduce((p, q) => {
    const k = p.findIndex((v, i) => by(v, q[i]) !== 0);
    return k >= 0 && by(p[k], q[k]) > 0 ? q : p;
  });
  const { costs, never } = roundCosts(mol, first, rings, fixedDoubles(mol, first));
  const bends = bendsFor(first, held, (v) => isTrigonal(mol, v), (v) => mol.neighbours[v].length > 2);
  const at = new Map(first.map((v, i) => [v, i]));
  // (its bonds up and at 30 degrees, as every outline's)
  return closedWhole(bends, costs, never, WHOLE_TRIED).map((pts) => ring.map((v) => rotateBy(pts[at.get(v)!], Math.PI / 6)));
}

/** How far a macrocycle's angle may be from the one a smaller ring on it wants before that ring is out of shape to the eye, in degrees. */
const RING_BENT = 5;

/**
 * The ways a macrocycle is tried, each with the smaller rings it runs through regular (`anglesOwn`): a way that has them so - a
 * pyran's 120 degrees lie on the lattice - is kept as it is; one that bends such a ring more than `RING_BENT` is closed again with its
 * corners turned alike and its angle there the small ring's own, bending at as few of its other atoms as close it (closedRound.ts
 * `closedAgain`), and turned to lie as it did. A way that does not close so is left out.
 */
function smallRegular(mol: Molecule, ring: number[], rings: number[][], ways: Way[]): Way[] {
  const held = heldAt(ring, rings);
  if (!held) return ways;
  const bent = ways.map(({ shape, at }) => {
    const angles = bondAngles(shape);
    return ring.some((v, i) => held.own.has(v) && Math.abs(angles[at(i)] - held.own.get(v)!) > RING_BENT);
  });
  if (!bent.some((b) => b)) return ways;
  const bends = bendsFor(ring, held, (v) => isTrigonal(mol, v), (v) => mol.neighbours[v].length > 2);
  const kept: Way[] = [];
  const again: Way[] = [];
  ways.forEach((way, k) => {
    if (!bent[k]) return void kept.push(way);
    const laid = ring.map((_, i) => way.shape[way.at(i)]);
    const out = cornersOut(laid);
    // (closed counterclockwise: an outline laid clockwise is closed as its mirror image and turned back over)
    const over = signedArea(laid) < 0;
    const found = closedAgain(out, bends);
    if (!found) return;
    const pts = over ? found.pts.map((p) => ({ x: p.x, y: -p.y })) : found.pts;
    again.push({ shape: laidAs(pts, laid), at: (i) => i });
  });
  return [...kept, ...again];
}

/** How much more readily a macrocycle bends beside an atom whose angle a smaller ring says, off the lattice, than elsewhere: what that angle asks is taken there first. */
const BESIDE_GIVES = 4;

/**
 * How each atom of a macrocycle bends (closedRound.ts): not at all where the smaller rings on it say its angle (`own`); a trigonal one
 * near 120 degrees; and where an atom stands between one a smaller ring is held outside at and another with a ring or a group, none of
 * the three so that the two lean into each other.
 */
function bendsFor(ring: readonly number[], { own, out }: Pick<Held, "own" | "out">, trigonal: (v: number) => boolean, bears: (v: number) => boolean): Bend[] {
  const n = ring.length;
  const at = (i: number) => ring[(i + n) % n];
  const offLattice = (v: number) => own.has(v) && Math.abs(own.get(v)! - 120) > 1;
  /** Whether the ring's place `i` lies between two such atoms. */
  const between = (i: number) => !own.has(at(i)) && out.get(at(i)) === undefined && [i - 1, i + 1].some((j) => out.get(at(j)) === true && bears(at(2 * i - j)));
  return ring.map((v, i) => {
    const angle = own.get(v);
    if (angle !== undefined) return { best: angle, least: angle, most: angle, gives: 0 };
    const bend = { ...(trigonal(v) ? TRIGONAL : FREE) };
    if (between(i)) bend.least = 120;
    if (between(i - 1) || between(i + 1)) bend.most = 120;
    if (offLattice(at(i - 1)) || offLattice(at(i + 1))) bend.gives *= BESIDE_GIVES;
    return bend;
  });
}

/** An outline turned and moved to lie as another of the same corners does: the most of its bonds along the other's exactly, the middles of the two on each other. */
function laidAs(pts: readonly Point[], as: readonly Point[]): Point[] {
  const n = pts.length;
  const way = (ps: readonly Point[], i: number) => angleOf(sub(ps[(i + 1) % n], ps[i]));
  const by = pts.map((_, i) => {
    const t = way(as, i) - way(pts, i);
    return t - 2 * Math.PI * Math.round(t / (2 * Math.PI));
  });
  // (told from the first, so that turns either side of half a turn are not taken as far apart)
  const near = by.map((t) => t - 2 * Math.PI * Math.round((t - by[0]) / (2 * Math.PI)));
  const mean = near.reduce((s, t) => s + t, 0) / n;
  const along = (t: number) => near.filter((v) => Math.abs(v - t) < 1e-3).length;
  const turn = near.reduce((b, t) => {
    const more = along(t) - along(b);
    return more > 0 || (more === 0 && Math.abs(t - mean) < Math.abs(b - mean) - 1e-6) ? t : b;
  }, near[0]);
  const turned = pts.map((p) => rotateBy(p, turn));
  const move = sub(centroid([...as]), centroid(turned));
  return turned.map((p) => add(p, move));
}

/**
 * How many of the corners a macrocycle's shape must turn for the rings it runs through (`cornersHeld`) it turns the other way, its
 * atom `i` at the shape's `at(i)`.
 */
function heldMisses(shape: readonly Point[], at: (i: number) => number, held: readonly (boolean | undefined)[]): number {
  const out = cornersOut(shape);
  return held.reduce((k: number, c, i) => k + (c !== undefined && c !== out[at(i)] ? 1 : 0), 0);
}

/** Twice a closed shape's area, more than nothing where it runs counterclockwise. */
function signedArea(shape: readonly Point[]): number {
  return shape.reduce((s, p, i) => s + cross(p, shape[(i + 1) % shape.length]), 0);
}

/** Each corner of a closed shape, whether it points out: turns the way the whole shape turns round. */
function cornersOut(shape: readonly Point[]): boolean[] {
  const n = shape.length;
  const area = signedArea(shape);
  return shape.map((p, i) => Math.sign(cross(sub(p, shape[(i - 1 + n) % n]), sub(shape[(i + 1) % n], p))) * Math.sign(area) > 0);
}

/**
 * A ring's double bonds whose cis or trans is given, by place in the ring:
 * taken against the ring atoms either side of each (a substituent is on the
 * other side from its ring neighbour, so a configuration given against it
 * is turned round).
 */
function fixedDoubles(mol: Molecule, ring: readonly number[]): RingDouble[] {
  const n = ring.length;
  const fixed: RingDouble[] = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const bi = mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`);
    const st = bi != null ? mol.bonds[bi].stereo : undefined;
    if (!st || mol.bonds[bi!].order !== 2) continue;
    const before = ring[(i - 1 + n) % n];
    const after = ring[(i + 2) % n];
    const onA = mol.neighbours[a].includes(st.refs[0]) && st.refs[0] !== b ? st.refs[0] : st.refs[1];
    const onB = onA === st.refs[0] ? st.refs[1] : st.refs[0];
    fixed.push({ i, cis: st.cis !== (onA !== before) !== (onB !== after) });
  }
  return fixed;
}

/** How many of a ring's fixed double bonds a shape, its atoms placed from `shift` round `way`, draws the other way round. */
function wrongDoubles(shape: Point[], fixed: RingDouble[], shift: number, way: number): number {
  const n = shape.length;
  const at = (k: number) => shape[(((shift + way * k) % n) + n) % n];
  let wrong = 0;
  for (const { i, cis } of fixed) {
    const pa = at(i);
    const pb = at(i + 1);
    const side = (k: number) => Math.sign(cross(sub(pb, pa), sub(at(k), pa)));
    if ((side(i - 1) === side(i + 2)) !== cis) wrong++;
  }
  return wrong;
}

export function placeRingSystem(
  mol: Molecule,
  sys: RingSystem,
  variant = 0,
  start?: number,
): Map<number, Point> {
  const pos = new Map<number, Point>();
  const rings = sys.rings.map((i) => mol.rings[i]);
  rings.forEach((r, i, all) => {
    if (r.length >= MACROCYCLE) all[i] = alongOuterSides(r, all);
  });
  const placedRing = new Set<number>();

  // first: the largest macrocycle; else a six-membered ring, or a four,
  // among the most fused; else the largest ring
  const fusedCount = (r: number[]) =>
    rings.filter((q) => q !== r && q.filter((a) => r.includes(a)).length >= 2).length;
  // (a ring that can lie square on the lattice - six, then four - sets the
  // system square)
  const fit = (r: number[]) => (r.length === 6 ? 2 : r.length === 4 ? 1 : 0);
  // and a ring a larger one is bridged across (sharing three atoms or more)
  // before others: it stays regular, and the larger ring arcs round from it,
  // the bridge inside - taxol's A ring, and its eight-membered B
  const bridgedFrom = (r: number[]) =>
    rings.some((q) => q !== r && q.length > r.length && sharesThreeAtoms(q, r)) ? 1 : 0;
  // (by structure: the ring with the most bonds out of the system - the
  // one the rest hangs from - then by its atoms)
  const inSys = new Set(sys.atoms);
  const outs = (r: readonly number[]) => r.reduce((n, a) => n + mol.neighbours[a].filter((b) => !inSys.has(b)).length, 0);
  const byKey = (p: readonly number[], q: readonly number[]) => {
    const o = outs(q) - outs(p);
    if (o) return o;
    const kp = ringKey(mol, p);
    const kq = ringKey(mol, q);
    return kp < kq ? -1 : kp > kq ? 1 : 0;
  };
  const byOrder = (p: number[], q: number[]) => {
    const pm = isMacrocycle(mol, p) ? p.length : 0;
    const qm = isMacrocycle(mol, q) ? q.length : 0;
    if (pm !== qm) return qm - pm;
    if (fit(p) !== fit(q)) return fit(q) - fit(p);
    if (bridgedFrom(p) !== bridgedFrom(q)) return bridgedFrom(q) - bridgedFrom(p);
    return fusedCount(q) - fusedCount(p) || q.length - p.length;
  };
  // (rings alike in all that by their atoms, never by which is listed first)
  const ordered = [...rings].sort((p, q) => byOrder(p, q) || byKey(p, q));
  // (or the ring asked for: a bridged system is tried from each)
  const hub = start != null ? null : hubOf(mol, rings);
  // (or a large ring closed round from two small ones it meets at an atom, below)
  const round = start != null || hub ? null : roundFromSmall(mol, sys);
  // (or two large rings sharing a path: one ring and a bridge across it, below)
  const across = start != null || hub ? null : round ? [[round[variant % round.length].pos]] : acrossDrawn(mol, sys);
  // (or a metal that two chelates or more close at: from the metal, below)
  const metal = start != null || hub || across ? null : metalHub(mol, rings);
  // rings alike in all that each tried first, the system that reads best
  // kept: which was listed first is no reason
  if (start == null && !hub && !metal && !across) {
    const tied = ordered.filter((r) => !isMacrocycle(mol, r) && byOrder(r, ordered[0]) === 0);
    if (tied.length > 1) {
      const layouts = tied
        .sort((p, q) => byKey(p, q) || ringRank(mol, p) - ringRank(mol, q))
        .map((r) => placeRingSystem(mol, sys, variant, sys.rings[rings.indexOf(r)]));
      return bestOf(mol, sys, layouts);
    }
  }
  const first = start != null ? mol.rings[start] : hub ?? ordered[0];
  const firstAt = rings.indexOf(first);

  // a macrocycle that runs mostly through other rings is a ring of rings,
  // round a circle; one that runs through a ring or two on its way
  // (sirolimus's pyran) is still a chain closed on itself, never round
  const through = new Set(
    rings
      .filter((r) => r !== first && sharesThreeAtoms(r, first))
      .flatMap((r) => r.filter((a) => first.includes(a))),
  );
  const macroFirst = isMacrocycle(mol, first);
  // (the ring in its outline and the bridge across it: both rings of the
  // pair down at once, the rest fused on them after - each way of laying
  // the bridge grown, below)
  const laid = across ? across[variant % across.length].map((p) => new Map(p)) : [];
  const shapes = macroFirst && !laid.length ? macrocycleVariants(mol, first, rings) : [];
  if (laid.length) {
    // (both rings of the pair: their atoms are all placed)
    rings.forEach((r, i) => r.every((a) => laid[0].has(a)) && placedRing.add(i));
  } else if (macroFirst && through.size >= 0.4 * first.length && shortLinks(first, through)) {
    // (run along the side of each ring that carries the fewest groups,
    // where two sides are as long: the groups on that side face into the
    // ring of rings)
    const barer = alongBarerSides(mol, sys, first, rings);
    rings[firstAt] = barer;
    ringOfBlocks(mol, barer, rings, pos).forEach((i) => placedRing.add(i));
  } else if (macroFirst) {
    const { shape, at } = shapes[variant % shapes.length];
    first.forEach((a, i) => pos.set(a, shape[at(i)]));
  } else {
    const r = radius(first.length);
    const t0 = squareStart(first.length);
    first.forEach((a, i) => pos.set(a, scale(dir(t0 - (i * 2 * Math.PI) / first.length), r)));
  }
  dentForTrans(mol, first, pos);
  placedRing.add(firstAt);

  // A bridged pair of rings has three bridges between its bridgeheads: the
  // path they share and each one's own. The shortest is drawn inside the
  // other two (taxol's gem-dimethyl carbon, artemisinin's peroxide). Where
  // it is one ring's own path, that ring waits until the other is down, so
  // the other is laid out whole and the bridge crosses it.
  const waitsFor = new Map<number, number>();
  rings.forEach((r, i) =>
    rings.forEach((q, j) => {
      if (i === j) return;
      const shared = r.filter((a) => q.includes(a));
      if (shared.length < 3) return;
      const own = r.filter((a) => !q.includes(a));
      const theirs = q.filter((a) => !r.includes(a));
      const ends = shared.filter((a) => {
        const k = r.indexOf(a);
        return !shared.includes(r[(k + 1) % r.length]) || !shared.includes(r[(k - 1 + r.length) % r.length]);
      });
      const inner = shared.filter((a) => !ends.includes(a));
      // on a tie, the bridge that is fused to nothing else goes inside
      const elsewhere = (path: number[]) =>
        path.filter((a) => rings.some((o) => o !== r && o !== q && o.includes(a))).length;
      const weigh = (path: number[]) => path.length + 0.1 * elsewhere(path);
      if (weigh(own) < weigh(theirs) && weigh(own) < weigh(inner)) waitsFor.set(i, j);
    }),
  );

  const rules = chainRules(mol, sys);
  // (how many orders of the rings left are tried at most, where rings alike
  // could each go next)
  let orders = RING_ORDERS;
  const placeRest = (pos: Map<number, Point>, placedRing: Set<number>): Map<number, Point> => {
    while (placedRing.size < rings.length) {
      // next: the ring most fused to what is placed - on a side before a
      // bridge, a bridge before one touching at an atom (spiro)
      let next: number[] = [];
      let nextRank = -Infinity;
      rings.forEach((r, i) => {
        if (placedRing.has(i)) return;
        const shared = r.filter((a) => pos.has(a)).length;
        if (!shared) return;
        const waiting = waitsFor.has(i) && !placedRing.has(waitsFor.get(i)!);
        const rank =
          (waiting ? -5000 : 0) +
          (shared === 2 ? 1000 : shared > 2 ? 500 : 0) +
          (r.length === 6 ? 50 : 0) +
          (isMacrocycle(mol, r) ? 0 : 20) -
          r.length;
        if (rank > nextRank) [nextRank, next] = [rank, [i]];
        else if (rank === nextRank) next.push(i);
      });
      if (!next.length) break;
      next.sort((i, j) => byKey(rings[i], rings[j]) || ringRank(mol, rings[i]) - ringRank(mol, rings[j]));
      // rings alike in that could each go next: each tried, the system that
      // reads best kept (once the orders tried run out, the first by their
      // atoms, then by the canonical rank)
      if (next.length > 1 && orders > next.length) {
        orders -= next.length;
        return bestOf(
          mol,
          sys,
          next.map((i) => {
            const p = new Map(pos);
            placeRing(rings[i], p, rings, rules);
            dentForTrans(mol, rings[i], p);
            return placeRest(p, new Set([...placedRing, i]));
          }),
        );
      }
      placeRing(rings[next[0]], pos, rings, rules);
      dentForTrans(mol, rings[next[0]], pos);
      placedRing.add(next[0]);
    }
    return pos;
  };
  if (metal) {
    // the metal first, its donors round it as its own geometry has them,
    // and each chelate's ring drawn between two of them - the ways of
    // setting its chelates round it are the system's variants, each tried
    // with what hangs from it (`ringSystemVariants`)
    const order = metal.orders[variant % metal.orders.length];
    const p = new Map<number, Point>([[metal.at, { x: 0, y: 0 }]]);
    const n = order.length;
    // (a six-bond metal's spokes from straight down, round, a free spoke's place left; a four-bond one with a free spoke, as the X: from
    //  45 degrees off straight down)
    const start = metal.spokes === 6 ? -Math.PI / 2 : metal.spokes === 4 && order.length === 4 && order.includes(-1) ? -Math.PI / 2 - Math.PI / 4 : -Math.PI / 2 - ((n - 1) / 2) * metal.step;
    order.forEach((d, k) => d >= 0 && p.set(d, dir(start + k * metal.step)));
    return placeRest(p, new Set());
  }
  // (the ring and its bridge as laid, every angle and direction there kept and only the bonds drawn longer long: no easing, which
  // would round the ring - what is fused on the bridge, amanitin's indole, placed on it as any fused ring is)
  if (laid.length)
    return bestOf(
      mol,
      sys,
      laid.map((p) => placeRest(p, new Set(placedRing))),
    );
  return placeRest(pos, placedRing);
}

/**
 * A metal that two chelate rings or more close at - a salen's Mn, its
 * three rings through it; a bisphosphine's and a cyclometallated
 * benzoate's on one Ir - is drawn as a metal is, not as an atom shared by
 * rings each regular: its donors round it as its own geometry has them, a
 * square angle apart (a square planar or an octahedral metal, seen as
 * chemists draw one), or evenly round where five or more, or three in a
 * ring of their own, close round it. Each chelate then gives at the
 * metal, not the metal at its chelates (three rings regular round Mn left
 * a salen's two O 35 degrees apart, Cl drawn over one).
 *
 * The metal (in the most rings, then by its structure), the step round it,
 * and each order of its donors round it to try: the donors of one chelate
 * next to each other, chelates sharing a donor in their chain, and every
 * arrangement of separate chains round the metal (the first kept as it is:
 * the rest are the same turned or mirrored). Null where no metal has two
 * rings through it, or a ring through it is a macrocycle, or two rings
 * close between the same two donors. `spokes`: 6 where a six-bond metal's
 * donors are set on three lines through it, from straight down; 4 where a
 * four-bond metal's are set a right angle apart; 0 where they go round it
 * as before, centred below.
 */
export function metalHub(mol: Molecule, rings: number[][]): { at: number; step: number; orders: number[][]; spokes: number } | null {
  const through = (a: number) => rings.filter((r) => r.includes(a));
  const metals = [...new Set(rings.flat())]
    // (a six-bond metal with a chelate; a four-bond one with a chelate of a small ring - six atoms or fewer, as an en's, a bpy's, an
    // acac's: a larger one, BINAP's of seven, is laid out as before)
    .filter((a) => isMetal(mol.el[a]) && (through(a).length >= 2 || (mol.neighbours[a].length === 6 && through(a).length >= 1) || (mol.neighbours[a].length === 4 && through(a).length >= 1 && through(a).every((r) => r.length <= 6))))
    .sort((p, q) => through(q).length - through(p).length || byStructure(mol)(p, q));
  const at = metals[0];
  if (at == null) return null;
  const mine = through(at);
  if (mine.some((r) => r.length >= MACROCYCLE)) return null;
  // the two donors each chelate binds by
  const links = new Map<number, number[]>();
  const pairs = new Set<string>();
  for (const r of mine) {
    const i = r.indexOf(at);
    const [p, q] = [r[(i + r.length - 1) % r.length], r[(i + 1) % r.length]];
    const k = p < q ? `${p},${q}` : `${q},${p}`;
    if (pairs.has(k)) return null;
    pairs.add(k);
    links.set(p, [...(links.get(p) ?? []), q]);
    links.set(q, [...(links.get(q) ?? []), p]);
  }
  if ([...links.values()].some((l) => l.length > 2)) return null;
  const by = byStructure(mol);
  // each chain of donors, from its end first by structure (a closed one,
  // from its donor first by structure)
  const chains: number[][] = [];
  const seen = new Set<number>();
  const donors = [...links.keys()].sort(by);
  let closed = false;
  for (const end of [...donors.filter((d) => links.get(d)!.length === 1), ...donors]) {
    if (seen.has(end)) continue;
    const chain = [end];
    seen.add(end);
    for (;;) {
      const last = chain[chain.length - 1];
      const next = links.get(last)!.filter((v) => !seen.has(v)).sort(by)[0];
      if (next == null) break;
      chain.push(next);
      seen.add(next);
    }
    if (links.get(end)!.length === 2) closed = true;
    chains.push(chain);
  }
  const n = donors.length;
  // (a metal of six bonds: its six spokes three lines through it, 60 degrees apart, as the text draws an octahedron - Brecher 2006,
  // ST-2.11 - its chelates' donors on spokes side by side and the spokes between them left to its other ligands)
  // (not where its donors close a ring round it - a macrocycle's, cyclam's or a porphyrin's four N: those cannot stand on spokes side by
  // side, and keep the square they are drawn in)
  const six = mol.neighbours[at].length === 6 && !closed;
  // (a metal of four bonds with one chelate - Pt(en)Cl2: its four spokes a right angle apart, the chelate's two ends side by side and
  // its other two ligands on the spokes left, as a square-planar metal is drawn)
  const four = mol.neighbours[at].length === 4 && n < 4 && !closed && through(at).every((r) => r.length <= 6);
  const spokes = six ? 6 : four ? 4 : 0;
  const step = six ? Math.PI / 3 : closed && chains.length === 1 ? (2 * Math.PI) / n : n <= 4 ? Math.PI / 2 : (2 * Math.PI) / n;
  // the first chain as it is; the others in every order, each either way round
  const orders: number[][] = [];
  const go = (left: number[][], acc: number[]) => {
    if (!left.length) return void orders.push(acc);
    left.forEach((c, i) => {
      const rest = left.filter((_, j) => j !== i);
      go(rest, [...acc, ...c]);
      if (c.length > 1) go(rest, [...acc, ...[...c].reverse()]);
    });
  };
  if (chains.length > 4) return null;
  if (spokes && n < spokes) {
    // (each order of the chains round the six spokes, each but the first either way round, with the free spokes - the metal's other
    // ligands' - shared out among the gaps between them in every way: the arrangement that reads best kept, and Clean-up's own
    // check keeping which donors are opposite as drawn; -1 a free spoke)
    // (a chain of three - a tridentate - also meridional: its two outer donors on one line, a free spoke between its middle donor and
    // one end, so that the middle stands 60 degrees from one end and 120 from the other; laid flat round the metal, a terpyridine or a
    // pincer has no other way)
    const waysOf = (c: number[]): number[][] => {
      const turned = c.length > 1 ? [c, [...c].reverse()] : [c];
      if (c.length !== 3 || !six) return turned;
      return turned.flatMap((w) => [w, [w[0], w[1], -1, w[2]]]);
    };
    const spread = (left: number[][], acc: number[], free: number) => {
      if (!left.length) return void orders.push([...acc, ...Array<number>(free).fill(-1)]);
      left.forEach((c, i) => {
        const rest = left.filter((_, j) => j !== i);
        for (const way of waysOf(c)) {
          const uses = way.filter((d) => d < 0).length;
          if (uses > free) continue;
          for (let g = 0; g <= free - uses; g++) spread(rest, [...acc, ...Array<number>(g).fill(-1), ...way], free - uses - g);
        }
      });
    };
    for (const first of waysOf(chains[0])) {
      const uses = first.filter((d) => d < 0).length;
      if (uses <= spokes - n) spread(chains.slice(1), first, spokes - n - uses);
    }
    // (where the input says which donors are across - a drawing Clean-up lays out again, its tridentate meridional or facial as drawn:
    // `LayoutInput.arrangements` - only the orders that put each pair given on one line and no other two of the chains' donors on one;
    // none such, all of them, and Clean-up's own check refuses what does not keep the drawing)
    const given = six ? mol.input.arrangements?.find((x) => x.metal === at) : undefined;
    if (given) {
      const across = new Set(given.pairs.map(([p, q]) => (p < q ? `${p},${q}` : `${q},${p}`)));
      const keeps = (o: number[]) =>
        o.every((p, i) => p < 0 || o.every((q, j) => q < 0 || j <= i || (j - i === 3) === across.has(p < q ? `${p},${q}` : `${q},${p}`)));
      const kept = orders.filter(keeps);
      if (kept.length) return { at, step, orders: kept, spokes };
    }
    return { at, step, orders, spokes };
  }
  go(chains.slice(1), chains[0]);
  return { at, step, orders, spokes: six ? 6 : 0 };
}

/** How many layouts of a ring system are tried at most where rings alike could each go next (`placeRingSystem`). */
const RING_ORDERS = 8;

/**
 * Of a ring system's layouts, the one that reads best flat - its faults,
 * the room its bonds out have, its rings' shapes - the first of those as
 * good.
 */
function bestOf(mol: Molecule, sys: RingSystem, layouts: Map<number, Point>[]): Map<number, Point> {
  let best = layouts[0];
  let least = Infinity;
  for (const pos of layouts) {
    if (sys.atoms.some((a) => !pos.has(a))) continue;
    const c = flatCost(mol, sys, pos, undefined, true) + 20 * misshapen(mol, sys, pos);
    if (c < least - 1e-9) [best, least] = [pos, c];
  }
  return best;
}

/**
 * A macrocycle run along the barer side of each ring it passes by two or
 * more atoms where the ring's two sides between them are as long: the
 * smallest set of rings holds one side by the order of the atoms, and the
 * groups on the side it holds face into the macrocycle. Of the two, the
 * side whose atoms carry fewer groups out of the ring system (a glucose's
 * ring O and C5, its CH2OH, not its C2 and C3 with their OHs: an
 * alpha-cyclodextrin's twelve OHs crowded inside it, in one order), the
 * same in any order; sides alike in that are left as they are.
 */
function alongBarerSides(mol: Molecule, sys: RingSystem, macro: number[], rings: number[][]): number[] {
  const inSys = new Set(sys.atoms);
  return alongLighterSides(macro, rings, (atoms) => atoms.reduce((s, a) => s + mol.neighbours[a].filter((b) => !inSys.has(b)).length, 0));
}

/**
 * A macrocycle run along the outer side of each ring it passes where two
 * sides are as long: the side whose atoms are in fewer of the system's other
 * rings, not through a fusion - rifampicin's ansa chain along its
 * naphthalene's free edge, not across the junction into the next ring,
 * which the smallest set held in some orders of the atoms.
 */
function alongOuterSides(macro: number[], rings: number[][]): number[] {
  return alongLighterSides(macro, rings, (atoms) => atoms.reduce((s, a) => s + rings.filter((q) => q !== macro && q.length < MACROCYCLE && q.includes(a)).length, 0));
}

/** A macrocycle run along the side of each ring it passes that `weigh` finds lighter, where two sides are as long; sides as heavy are left. */
function alongLighterSides(macro: number[], rings: number[][], weigh: (atoms: readonly number[]) => number): number[] {
  const groups = weigh;
  let m = macro;
  for (const r of rings) {
    if (r === macro || r.length > 8) continue;
    const n = m.length;
    const shared = r.filter((a) => m.includes(a));
    if (shared.length < 3 || shared.length === r.length) continue;
    // the passage in the macrocycle's order: its first atom, the ones
    // inside, its last - one run of the ring's atoms
    const at = m.findIndex((a, t) => r.includes(a) && !r.includes(m[(t - 1 + n) % n]));
    if (at < 0) continue;
    const run: number[] = [];
    for (let k = 0; k < n && r.includes(m[(at + k) % n]); k++) run.push(m[(at + k) % n]);
    if (run.length !== shared.length) continue;
    const inner = run.slice(1, -1);
    // the ring's other way from the passage's first atom to its last
    const k = r.length;
    const ia = r.indexOf(run[0]);
    const step = r[(ia + 1) % k] === run[1] ? -1 : 1;
    const other: number[] = [];
    for (let j = 1; j < k; j++) {
      const v = r[(((ia + step * j) % k) + k) % k];
      if (v === run[run.length - 1]) break;
      other.push(v);
    }
    if (other.length !== inner.length || other.some((v) => m.includes(v))) continue;
    if (groups(other) >= groups(inner)) continue;
    m = m.map((v, t) => {
      const j = (t - at + n) % n;
      return j >= 1 && j <= inner.length ? other[j - 1] : v;
    });
  }
  return m;
}

/**
 * The rings of a system not yet placed, placed onto those that are - fused
 * on a side first, then bridged, then touching at an atom - as
 * `placeRingSystem` places them all: the rings fused to a cage's core once
 * the core is drawn in perspective (engine `layoutSystem`).
 */
export function extendRingSystem(mol: Molecule, sys: RingSystem, pos: Map<number, Point>): void {
  const rings = sys.rings.map((i) => mol.rings[i]);
  const placed = new Set(rings.flatMap((r, i) => (r.every((a) => pos.has(a)) ? [i] : [])));
  while (placed.size < rings.length) {
    let next = -1;
    let nextRank = -Infinity;
    rings.forEach((r, i) => {
      if (placed.has(i)) return;
      const shared = r.filter((a) => pos.has(a)).length;
      if (!shared) return;
      const rank = (shared === 2 ? 1000 : shared > 2 ? 500 : 0) + (r.length === 6 ? 50 : 0) + (isMacrocycle(mol, r) ? 0 : 20) - r.length;
      if (rank > nextRank) {
        nextRank = rank;
        next = i;
      }
    });
    if (next < 0) break;
    placeRing(rings[next], pos, rings, chainRules(mol, sys));
    dentForTrans(mol, rings[next], pos);
    placed.add(next);
  }
}

/**
 * Whether the rings a macrocycle runs through are each linked to the next
 * by no more than two atoms - a porphyrin's meso carbons, a cyclodextrin's
 * glycosidic oxygens - so that it is rings strung together, and nothing
 * else, rather than a chain with rings in it (vancomycin's peptide).
 */
function shortLinks(ring: number[], through: Set<number>): boolean {
  const start = ring.findIndex((a) => through.has(a));
  if (start < 0) return false;
  let run = 0;
  for (let k = 1; k <= ring.length; k++) {
    if (through.has(ring[(start + k) % ring.length])) run = 0;
    else if (++run > 2) return false;
  }
  return true;
}

/**
 * A macrocycle that runs through other rings, not along their sides - the
 * pyrroles of a porphyrin, the glucoses of a cyclodextrin, the aromatic
 * rings of vancomycin: a ring of rings. Each group of those rings is laid
 * out on its own, and stands in the macrocycle as one straight side from
 * where the macrocycle enters it to where it leaves; the macrocycle, so
 * shortened, is set round a circle, and each group hung on its side with
 * the rest of it outside - except a tetrapyrrole's, which is a square with
 * a pyrrole at each corner (`tetrapyrroleLaid`). Returns the rings it
 * placed, by index.
 */
function ringOfBlocks(
  mol: Molecule,
  macro: number[],
  rings: number[][],
  pos: Map<number, Point>,
): number[] {
  // (a tetrapyrrole's: a square, its pyrroles at the corners - `tetrapyrroleLaid`)
  const square = tetrapyrroleLaid(mol, macro, rings, pos);
  if (square) return square;
  const n = macro.length;
  const others = rings.map((_, i) => i).filter((i) => rings[i] !== macro);
  // groups: rings fused to each other
  const group = new Map<number, number>();
  others.forEach((i) => group.set(i, i));
  const find = (i: number): number => (group.get(i) === i ? i : find(group.get(i)!));
  for (const i of others) {
    for (const j of others) {
      if (i < j && rings[i].filter((a) => rings[j].includes(a)).length >= 2) group.set(find(j), find(i));
    }
  }
  const blocks = new Map<number, number[]>();
  for (const i of others) blocks.set(find(i), [...(blocks.get(find(i)) ?? []), i]);
  const inMacro = new Set(macro);
  type Block = { rings: number[]; path: number[]; local: Map<number, Point> };
  const threads: Block[] = [];
  for (const members of blocks.values()) {
    const atoms = new Set(members.flatMap((i) => rings[i]));
    const shared = macro.map((a, i) => (atoms.has(a) ? i : -1)).filter((i) => i >= 0);
    if (shared.length < 3) continue;
    // the run of the macrocycle through the block, in the macrocycle's order
    const start = shared.find((i) => !atoms.has(macro[(i - 1 + n) % n]));
    if (start == null) continue;
    const path: number[] = [];
    for (let k = 0; k < n && atoms.has(macro[(start + k) % n]); k++) path.push(macro[(start + k) % n]);
    if (path.length !== shared.length) continue;
    const sub = { atoms: [...atoms], rings: members.map((i) => mol.rings.indexOf(rings[i])) };
    threads.push({ rings: members, path, local: placeRingSystem(mol, sub) });
  }
  // the macrocycle's sides: a bond, or a block from its first atom to its last
  const blockAt = new Map<number, Block>();
  for (const b of threads) blockAt.set(b.path[0], b);
  const corners: number[] = [];
  const sides: number[] = [];
  const firstCorner = macro.findIndex((a, i) => {
    const prev = macro[(i - 1 + n) % n];
    return !threads.some((b) => b.path.includes(a) && b.path.includes(prev) && a !== b.path[0]);
  });
  for (let k = 0; k < n; ) {
    const a = macro[(firstCorner + k) % n];
    corners.push(a);
    const b = blockAt.get(a);
    if (b) {
      sides.push(dist(b.local.get(b.path[0])!, b.local.get(b.path[b.path.length - 1])!));
      k += b.path.length - 1;
    } else {
      sides.push(1);
      k += 1;
    }
  }
  // round a circle: the radius at which the sides' angles close the ring
  const turns = (r: number) => sides.reduce((sum, l) => sum + 2 * ownMath.asin(Math.min(1, l / (2 * r))), 0);
  let lo = Math.max(...sides) / 2;
  let hi = sides.reduce((sum, l) => sum + l, 0);
  for (let it = 0; it < 60; it++) {
    const mid = (lo + hi) / 2;
    if (turns(mid) > 2 * Math.PI) lo = mid;
    else hi = mid;
  }
  const r = (lo + hi) / 2;
  let t = Math.PI / 2;
  corners.forEach((a, i) => {
    pos.set(a, scale(dir(t), r));
    t -= 2 * ownMath.asin(Math.min(1, sides[i] / (2 * r)));
  });
  // each block on its side, the rest of it outside the circle
  for (const b of threads) {
    const p0 = pos.get(b.path[0])!;
    const p1 = pos.get(b.path[b.path.length - 1])!;
    const l0 = b.local.get(b.path[0])!;
    const l1 = b.local.get(b.path[b.path.length - 1])!;
    const rest = [...b.local.keys()].filter((a) => !b.path.includes(a));
    let best: Map<number, Point> | null = null;
    let bestOut = -Infinity;
    for (const flipped of [false, true]) {
      const src = (p: Point) => (flipped ? { x: p.x, y: -p.y } : p);
      const a0 = src(l0);
      const a1 = src(l1);
      const turn = angleOf(sub(p1, p0)) - angleOf(sub(a1, a0));
      const place = (p: Point) => {
        const q = sub(src(p), a0);
        const c = ownMath.cos(turn);
        const sn = ownMath.sin(turn);
        return add(p0, { x: q.x * c - q.y * sn, y: q.x * sn + q.y * c });
      };
      const placed = new Map<number, Point>();
      for (const [a, p] of b.local) placed.set(a, place(p));
      const out = rest.length ? rest.reduce((sum, a) => sum + len(placed.get(a)!), 0) / rest.length : 0;
      if (out > bestOut) {
        bestOut = out;
        best = placed;
      }
    }
    for (const [a, p] of best!) if (!inMacro.has(a) || !pos.has(a)) pos.set(a, p);
  }
  return [rings.indexOf(macro), ...threads.flatMap((b) => b.rings)];
}

/**
 * An eight-membered ring, drawn regular, with its trans double bonds drawn
 * trans: in a regular polygon every double bond is cis, its ring neighbours
 * both inside. Of each trans bond one end is dented in - reflected across
 * the line between its two neighbours - and its own bond, or H, points out
 * through the dent: the end in this ring alone (a ring fused there keeps
 * its place), with less hanging from it, and away from another dent; never
 * two atoms side by side, which would fold the ring over. (A ring of nine
 * or more is a macrocycle, whose shapes have corners either way; a smaller
 * one is never trans.)
 */
function dentForTrans(mol: Molecule, ring: readonly number[], pos: Map<number, Point>): void {
  const n = ring.length;
  if (n !== 8 || !ring.every((a) => pos.has(a))) return;
  const dented: number[] = [];
  const apart = (k: number) => Math.min(3, ...dented.map((d) => Math.min((k - d + n) % n, (d - k + n) % n)));
  const outside = (k: number) => mol.neighbours[ring[k]].filter((v) => !ring.includes(v)).length;
  for (const { i, cis } of fixedDoubles(mol, ring as number[])) {
    if (cis) continue;
    const ends = [i, (i + 1) % n]
      .filter((k) => mol.ringsOf[ring[k]].length === 1 && apart(k) > 1)
      .sort((p, q) => apart(q) - apart(p) || outside(p) - outside(q));
    if (ends.length) dented.push(ends[0]);
  }
  const at = (j: number) => pos.get(ring[(j + n) % n])!;
  for (const k of dented) pos.set(ring[k], mirror(at(k), at(k - 1), at(k + 1)));
}

/**
 * Which corner of the macrocycle's shape each of its atoms takes (as a map
 * from the atom's place in the ring to the shape's). A zigzag's corners
 * alternate: one points out, with room for what hangs there; the next points
 * in, with room for nothing. So the atoms that carry something - a branch, a
 * ring fused on - take the corners that point out, the bare CH2s the ones
 * that point in: of every way round the shape, and either direction, the
 * one that leaves the least on corners pointing in. A group weighs one,
 * a C=O one and a half, and `perAtom` more for each atom on it, a few
 * deep (`macrocycleVariants`).
 */
function macrocycleFit(
  mol: Molecule,
  ring: number[],
  shape: Point[],
  rings: number[][],
  perAtom: number,
): { shift: number; way: number } {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += cross(shape[i], shape[(i + 1) % n]);
  const inward = shape.map((p, i) => {
    const prev = shape[(i - 1 + n) % n];
    const next = shape[(i + 1) % n];
    // a turn against the way round is a corner pointing in
    return Math.sign(cross(sub(p, prev), sub(next, p))) * Math.sign(area) < 0;
  });
  const inRing = new Set(ring);
  // how much hangs off each atom of the ring, a few atoms deep
  const load = ring.map((a) => {
    let weight = 0;
    for (const b of mol.neighbours[a]) {
      if (inRing.has(b)) continue;
      const seen = new Set([a, b]);
      const todo = [b];
      while (todo.length && seen.size < 8) {
        const u = todo.pop()!;
        for (const v of mol.neighbours[u]) {
          if (!seen.has(v) && !inRing.has(v)) {
            seen.add(v);
            todo.push(v);
          }
        }
      }
      // (a double-bonded O as much as a methyl and a half: a C=O inside
      // the ring crowds it more than a methyl does)
      const double = mol.bonds[mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`)!].order === 2;
      weight += (double ? 1.5 : 1) + perAtom * (seen.size - 2);
    }
    return weight;
  });
  // A ring the macrocycle runs through (three atoms or more of it): through
  // three, across a corner of it, the ring stands outside the macrocycle
  // where that corner points in - its middle atom on a corner pointing in;
  // through more, the ring can only lie inside a corner pointing out.
  // A ring fused on a side: a regular ring there needs both ends of that
  // side to be corners pointing out - at one pointing in, its next side
  // would run along the macrocycle's own bond. Along a zigzag the corners
  // alternate, so fused rings go where the shape turns, at its corners.
  const pointIn: number[] = [];
  const pointOut: number[] = [];
  for (const r of rings) {
    if (r === ring) continue;
    const shared = ring.map((a, i) => (r.includes(a) ? i : -1)).filter((i) => i >= 0);
    if (shared.length === 2) pointOut.push(...shared);
    if (shared.length < 3) continue;
    for (const i of shared) {
      if (!r.includes(ring[(i - 1 + n) % n]) || !r.includes(ring[(i + 1) % n])) continue;
      (shared.length === 3 ? pointIn : pointOut).push(i);
    }
  }
  // a double bond in the ring keeps its cis or trans
  const fixed = fixedDoubles(mol, ring);
  // A macrolide's lactone fitted at the shape's lower left as the shape is
  // given, the ring running counterclockwise from its carbonyl carbon: among
  // fits that put the heavy groups outside as well, the one that does. A
  // fit only - the frames turn and mirror the whole drawing after, and
  // where the lactone lies on the page is set there (./lactoneFrame)
  const lactone = macrolactone(mol, ring, rings);
  const at = (shift: number, way: number, k: number) => shape[(((shift + way * k) % n) + n) % n];
  let best = { shift: 0, way: 1 };
  let bestCost = Infinity;
  for (const way of [1, -1]) {
    for (let shift = 0; shift < n; shift++) {
      let cost = 1000 * wrongDoubles(shape, fixed, shift, way);
      for (let i = 0; i < n; i++) {
        if (inward[(((shift + way * i) % n) + n) % n]) cost += load[i];
      }
      for (const i of pointIn) {
        if (!inward[(((shift + way * i) % n) + n) % n]) cost += 20;
      }
      for (const i of pointOut) {
        if (inward[(((shift + way * i) % n) + n) % n]) cost += 20;
      }
      if (lactone) cost += lactoneAway(at(shift, way, lactone.c1), at(shift, way, lactone.c2));
      if (cost < bestCost - 1e-9) {
        bestCost = cost;
        best = { shift, way };
      }
    }
  }
  return best;
}

/**
 * How far a macrolide's lactone lies from the lower left of its shape as the
 * shape is given, the shape centred: its carbonyl carbon `c1` right of or
 * above the middle (by half a bond) 2 each, and the ring running from it to
 * C2, `c2`, clockwise 4. Where the lactone lies on the page is not this:
 * the frames turn and mirror the drawing after (./lactoneFrame).
 */
function lactoneAway(c1: Point, c2: Point): number {
  return (c1.x > -0.5 ? 2 : 0) + (c1.y > -0.5 ? 2 : 0) + (cross(c1, c2) < 0 ? 4 : 0);
}

/**
 * A macrolide's outline (`oddMacrolideOutlines`), centred: as it lies,
 * turned half round, or mirrored across either axis - each as wide as it
 * was - whichever first fits its lactone as the shapes are fitted
 * (`lactoneAway`).
 */
function fittedToLactone(shape: Point[], lactone: { c1: number; c2: number }): Point[] {
  let best = shape;
  let bestCost = Infinity;
  for (const [sx, sy] of [
    [1, 1],
    [-1, -1],
    [-1, 1],
    [1, -1],
  ]) {
    const turned = shape.map((p) => ({ x: sx * p.x, y: sy * p.y }));
    const cost = lactoneAway(turned[lactone.c1], turned[lactone.c2]);
    if (cost < bestCost) {
      bestCost = cost;
      best = turned;
    }
  }
  return best;
}

/**
 * A macrocycle's one lactone, where it is a plain one - its carbonyl carbon
 * and the next atom on in no other ring: their places in the ring.
 */
function macrolactone(mol: Molecule, ring: number[], rings: number[][]): { c1: number; c2: number } | null {
  const n = ring.length;
  const found: { c1: number; c2: number }[] = [];
  ring.forEach((c, i) => {
    if (mol.el[c] !== "C") return;
    const oxo = mol.neighbours[c].some(
      (o) => !ring.includes(o) && mol.el[o] === "O" && mol.bonds[mol.bondIndex.get(c < o ? `${c},${o}` : `${o},${c}`)!].order === 2,
    );
    if (!oxo) return;
    const [before, after] = [(i - 1 + n) % n, (i + 1) % n];
    if (mol.el[ring[before]] === "O") found.push({ c1: i, c2: after });
    else if (mol.el[ring[after]] === "O") found.push({ c1: i, c2: before });
  });
  if (found.length !== 1) return null;
  const { c1, c2 } = found[0];
  if (rings.some((q) => q !== ring && (q.includes(ring[c1]) || q.includes(ring[c2])))) return null;
  return found[0];
}

/**
 * Whether a chain's neighbours either side of its double bond `u`=`v` -
 * `x` bonded to `u`, `y` to `v` - are to be cis, as the bond's given cis or
 * trans says; null where it says nothing.
 */
type ChainCis = (x: number, u: number, v: number, y: number) => boolean | null;

/**
 * What a macrocycle's chain, drawn round from what is placed, keeps to: its
 * double bonds' cis or trans (`cis`), each atom's neighbours to read them
 * by at the chain's ends (`neighbours`); and the groups hanging from the
 * placed atoms, by how big each is, to leave outside the ring it closes
 * rather than shut in it (`loads`, read when the chain is drawn).
 */
type ChainRules = {
  cis: ChainCis;
  neighbours: readonly (readonly number[])[];
  loads: (pos: Map<number, Point>) => { at: Point; weight: number }[];
  /** Two atoms by their structure (`byStructure`): which end a run is drawn from, where nothing else tells. */
  before: (p: number, q: number) => number;
  /** Whether a ring is drawn as a macrocycle (`isMacrocycle`), its runs chains, or regular, as a ring of up to eight is. */
  macrocycle: (ring: readonly number[]) => boolean;
  /** Whether an atom is a stereocentre as given: its configuration to be read from the drawing. */
  centre: (v: number) => boolean;
  /** Whether an atom has a double bond and two more bonds: near 120 degrees wherever it can be. */
  trigonal: (v: number) => boolean;
  /** What each turn of a macrocycle's outline costs, its corners held and its double bonds as given (`roundCosts`). */
  costs: (ring: readonly number[]) => { costs: OutlineCosts; never: number };
  /** Whether a macrocycle gives to the smaller rings on it (`LayoutInput.largeRingGives`). */
  gives: boolean;
  /** The runs of a macrocycle closed so far (`placeHeldRun`). */
  runs: Runs;
};

function chainRules(mol: Molecule, sys: RingSystem): ChainRules {
  const inSys = new Set(sys.atoms);
  const loads = (pos: Map<number, Point>) =>
    sys.atoms.flatMap((a) => {
      if (!pos.has(a)) return [];
      let weight = 0;
      for (const b of mol.neighbours[a]) {
        if (inSys.has(b)) continue;
        // (a branch's size, a dozen atoms at most)
        const seen = new Set([a, b]);
        const todo = [b];
        while (todo.length && seen.size < 14) {
          const u = todo.pop()!;
          for (const v of mol.neighbours[u]) {
            if (seen.has(v) || inSys.has(v)) continue;
            seen.add(v);
            todo.push(v);
          }
        }
        weight += seen.size - 1;
      }
      return weight ? [{ at: pos.get(a)!, weight }] : [];
    });
  return { cis: chainCis(mol), neighbours: mol.neighbours, loads, before: byStructure(mol), macrocycle: (ring) => isMacrocycle(mol, ring), centre: (v) => mol.tetra.has(v), trigonal: (v) => isTrigonal(mol, v), costs: (ring) => roundCosts(mol, ring, sys.rings.map((i) => mol.rings[i]), fixedDoubles(mol, ring)), runs: runsOf(mol), gives: !!mol.input.largeRingGives };
}

function chainCis(mol: Molecule): ChainCis {
  return (x, u, v, y) => {
    const i = mol.bondIndex.get(u < v ? `${u},${v}` : `${v},${u}`);
    const st = i != null ? mol.bonds[i].stereo : undefined;
    if (!st || mol.bonds[i!].order !== 2) return null;
    // (the given refs, the one on u's end first)
    const [ru, rv] = mol.neighbours[u].includes(st.refs[0]) && st.refs[0] !== v ? st.refs : [st.refs[1], st.refs[0]];
    // (a ref that is not the chain's neighbour is across from it)
    return st.cis !== (ru !== x) !== (rv !== y);
  };
}

/** Places the atoms of a ring not yet placed, given those that are. */
function placeRing(ring: number[], pos: Map<number, Point>, rings: number[][] = [], rules?: ChainRules): void {
  const n = ring.length;
  const placed = ring.map((a) => pos.has(a));
  const count = placed.filter(Boolean).length;
  if (count === 1) {
    placeSpiro(ring, pos);
    return;
  }
  const macro = rules ? rules.macrocycle(ring) : n >= MACROCYCLE;
  // A small ring its neighbours have fixed three atoms or more of (a
  // furan fused between rings, as morphine's): the rest of it where the
  // regular polygon that best fits those atoms puts it - its shape kept,
  // its bonds giving a little, rather than squeezed round an arc.
  if (n >= 5 && !macro && count >= 3 && count < n && fitPolygon(ring, pos)) return;
  // the runs of unplaced atoms, each between two placed ones
  for (let i = 0; i < n; i++) {
    if (!placed[i] || placed[(i + 1) % n]) continue;
    const run: number[] = [];
    let j = (i + 1) % n;
    while (!placed[j]) {
      run.push(ring[j]);
      j = (j + 1) % n;
    }
    // a macrocycle's run is a chain, drawn as one: a zigzag, never an arc
    if (macro && run.length >= 3) placeChainFrom(ring[i], ring[j], run, pos, rings, rules, heldAt(ring, rings));
    else placeRun(ring[i], ring[j], run, n, pos, rings.some((r) => (rules ? rules.macrocycle(r) : r.length >= MACROCYCLE)));
  }
}

/** Whether a macrocycle of the molecule has smaller rings on it that hold its corners (`cornersHeld`): one that can give to them (`LayoutInput.largeRingGives`). */
export function largeRingHolds(mol: Molecule): boolean {
  return mol.systems.some((sys) => {
    const rings = sys.rings.map((i) => mol.rings[i]);
    return rings.some((r) => isMacrocycle(mol, r) && cornersHeld(r, rings));
  });
}

/** What a macrocycle holds for the smaller rings it runs through or has fused on a side, by atom: its corners, true out (`cornersHeld`), and its angles, in degrees (`anglesOwn`). */
type Held = { ring: readonly number[]; out: ReadonlyMap<number, boolean>; own: ReadonlyMap<number, number> };

function heldAt(ring: readonly number[], rings: readonly (readonly number[])[]): Held | undefined {
  const [out, own] = [cornersHeld(ring, rings), anglesOwn(ring, rings)];
  if (!out || !own) return undefined;
  const byAtom = <T>(at: readonly (T | undefined)[]) => new Map(ring.flatMap((a, i) => (at[i] === undefined ? [] : [[a, at[i]] as [number, T]])));
  return { ring, out: byAtom(out), own: byAtom(own) };
}

/**
 * A macrocycle's run between placed atoms `p` and `q` drawn as a chain
 * (`placeChainRun`), from one end or the other. The search sets the
 * chain's first bond where it likes and closes onto the far end where it
 * must, its angles giving there. So it starts from the end whose atom has
 * more bonds of its own still to place - a group hung from it, a ring yet
 * to come - which need the room the closing would take: rifampicin's ansa
 * chain from its ketal carbon, which carries a methyl, not from the
 * naphthalene carbon its amide closes onto. Ends alike in that are each
 * searched from and the better kept; searches as good go by the ends'
 * structure. The order of the ring's atoms never decides.
 */
function placeChainFrom(p: number, q: number, run: number[], pos: Map<number, Point>, rings: number[][], rules?: ChainRules, held?: Held): void {
  const back = [...run].reverse();
  // (from the end first by structure: the ways it closes are the same from either)
  if (held && rules?.gives && run.some((v) => held.out.has(v)) && (rules.before(p, q) <= 0 ? placeHeldRun(p, q, run, pos, rings, rules, held) : placeHeldRun(q, p, back, pos, rings, rules, held))) return;
  const own = (end: number, first: number) => (rules ? rules.neighbours[end].filter((v) => v !== first && !pos.has(v)).length : 0);
  const fromP = own(p, run[0]);
  const fromQ = own(q, back[0]);
  if (fromP !== fromQ) {
    if (fromP > fromQ) placeChainRun(p, q, run, pos, rings, rules, held);
    else placeChainRun(q, p, back, pos, rings, rules, held);
    return;
  }
  const there = new Map(pos);
  const other = new Map(pos);
  const thereCost = placeChainRun(p, q, run, there, rings, rules, held);
  const otherCost = placeChainRun(q, p, back, other, rings, rules, held);
  const first = Math.abs(thereCost - otherCost) > 1e-9 ? thereCost < otherCost : !rules || rules.before(p, q) <= 0;
  const kept = first ? there : other;
  for (const v of run) pos.set(v, kept.get(v)!);
}

/**
 * The regular polygon of a ring's size best fitted - turned, scaled and
 * moved, either way round - to the given places of some of its atoms (by
 * their places round it): where it puts each of its places, and how far,
 * in all, it misses the given ones.
 */
function regularFit(
  n: number,
  known: readonly (readonly [number, Point])[],
  scaleWithin: readonly [number, number] = [0, Infinity],
): { place: (k: number) => Point; error: number } {
  let best: { place: (k: number) => Point; error: number } | null = null;
  for (const way of [1, -1] as const) {
    const corners = cornersOf(n, way);
    const ideal = (k: number) => corners[k];
    const ci = centroid(known.map(([k]) => ideal(k)));
    const cp = centroid(known.map(([, p]) => p));
    let dotSum = 0;
    let crossSum = 0;
    let norm2 = 0;
    for (const [k, p] of known) {
      const u = sub(ideal(k), ci);
      const w = sub(p, cp);
      dotSum += u.x * w.x + u.y * w.y;
      crossSum += u.x * w.y - u.y * w.x;
      norm2 += u.x * u.x + u.y * u.y;
    }
    const k0 = Math.min(scaleWithin[1], Math.max(scaleWithin[0], ownMath.hypot(dotSum, crossSum) / (norm2 || 1)));
    const turn = ownMath.atan2(crossSum, dotSum);
    const [cos, sin] = [ownMath.cos(turn), ownMath.sin(turn)];
    const place = (k: number) => {
      const p = sub(ideal(k), ci);
      return add(cp, scale({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos }, k0));
    };
    const error = known.reduce((sum, [k, p]) => sum + ownMath.sq(dist(place(k), p)), 0);
    if (!best || error < best.error) best = { place, error };
  }
  return best!;
}

/** The corners of the regular polygon of `n` sides a bond long about the origin, one way round or the other: each kept, asked at every step of an easing. */
function cornersOf(n: number, way: 1 | -1): readonly Point[] {
  const key = way * n;
  let at = corners.get(key);
  if (!at) corners.set(key, (at = Array.from({ length: n }, (_, k) => scale(dir((way * k * 2 * Math.PI) / n), radius(n)))));
  return at;
}
const corners = new Map<number, readonly Point[]>();

/**
 * A ring system whose rings came out bent - pulled this way and that by
 * rings fused and bridged round them (strychnine) - eased toward rings of
 * their own shape: each ring drawn to the regular polygon that best fits
 * it, a little larger or smaller as it must, its bonds giving before its
 * shape does, and atoms kept clear of each other. The larger ring of a
 * bridged pair, which arcs round the bridge, is left to its bonds. A
 * system whose rings are already regular is left as it is.
 */
export function regularize(mol: Molecule, sys: RingSystem, pos: Map<number, Point>): void {
  const { shaped, misfit } = shapesOf(mol, sys, pos);
  // (regular rings, but two atoms on each other, as two rings meeting at an atom put them: eased as well)
  const crowded = sys.atoms.some((a, i) =>
    sys.atoms.slice(i + 1).some((b) => !mol.neighbours[a].includes(b) && dist(pos.get(a)!, pos.get(b)!) < 0.6),
  );
  if (!crowded && !narrowGap(mol, sys, pos) && !shaped.some((r) => misfit(r) > 0.002)) return;
  easeRings(mol, sys, pos, shaped, misfit);
}

/**
 * How many pairs of a ring system's atoms, each with a bond out of the
 * system, a bond apart from an atom they share, are closer than what hangs
 * from them needs: under 0.8 of a bond, where three five-membered rings
 * round one atom leave a gap of 36 degrees between two of them
 * (bilobalide's C4 and C9, each with its groups out of that gap). Easing
 * the rings (`easeRings`) holds them 0.85 apart.
 */
export function narrowGap(mol: Molecule, sys: RingSystem, pos: Map<number, Point>): number {
  const inSys = new Set(sys.atoms);
  const out = (a: number) => mol.neighbours[a].some((b) => !inSys.has(b));
  let gaps = 0;
  for (const c of sys.atoms) {
    const near = mol.neighbours[c].filter((a) => inSys.has(a) && out(a));
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++) {
        const [a, b] = [near[i], near[j]];
        if (!mol.neighbours[a].includes(b) && dist(pos.get(a)!, pos.get(b)!) < 0.8) gaps++;
      }
  }
  return gaps;
}

/**
 * How far a ring system's rings are from their own shapes: each ring's
 * miss from the regular polygon that best fits it, per atom, summed - the
 * larger ring of a bridged pair, which arcs round the bridge, not counted.
 */
export function misshapen(mol: Molecule, sys: RingSystem, pos: Map<number, Point>): number {
  const { shaped, misfit } = shapesOf(mol, sys, pos);
  return shaped.reduce((sum, r) => sum + misfit(r), 0);
}

function shapesOf(mol: Molecule, sys: RingSystem, pos: Map<number, Point>) {
  const rings = sys.rings.map((i) => mol.rings[i]);
  // of a bridged pair, the larger arcs round the bridge; of two alike, the
  // one fused to fewer other rings
  const fused = (r: number[]) => rings.filter((q) => q !== r && q.filter((a) => r.includes(a)).length === 2).length;
  const arcs = new Set(
    rings.filter((r) =>
      rings.some(
        (q) =>
          q !== r &&
          sharesThreeAtoms(q, r) &&
          (q.length < r.length || (q.length === r.length && fused(q) > fused(r))),
      ),
    ),
  );
  // (and a chelate's ring at a metal two or more close at: its shape the
  // metal's geometry gives it, a square angle there, not a regular polygon)
  const metal = metalHub(mol, rings)?.at;
  const shaped = rings.filter((r) => !isMacrocycle(mol, r) && !arcs.has(r) && (metal == null || !r.includes(metal)));
  const misfit = (r: number[]) =>
    regularFit(r.length, r.map((a, k) => [k, pos.get(a)!] as const)).error / r.length;
  return { shaped, misfit };
}

function easeRings(
  mol: Molecule,
  sys: RingSystem,
  pos: Map<number, Point>,
  shaped: number[][],
  misfit: (r: number[]) => number,
): void {
  // (a one-atom bridge drawn inside its ring is left out: set again inside the ring as eased - bridgeInside `setInside`)
  const inside = new Set(insideRings(mol, sys).map((u) => u.bridge));
  const atoms = sys.atoms.filter((a) => !inside.has(a));
  const bonds: [number, number][] = [];
  for (const [k] of mol.bondIndex) {
    const [a, b] = k.split(",").map(Number);
    if (pos.has(a) && pos.has(b) && atoms.includes(a) && atoms.includes(b)) bonds.push([a, b]);
  }
  // (a metal two chelates or more close at, and its donors, held where its
  // geometry put them: the chelates' rings give round them)
  const hub = metalHub(mol, sys.rings.map((i) => mol.rings[i]));
  const held = new Set(hub ? [hub.at, ...hub.orders[0].filter((d) => d >= 0)] : []);
  for (let it = 0; it < 300; it++) {
    const pull = new Map<number, { x: number; y: number; w: number }>();
    const add2 = (a: number, d: Point, w: number) => {
      const m = pull.get(a) ?? { x: 0, y: 0, w: 0 };
      m.x += d.x * w;
      m.y += d.y * w;
      m.w += w;
      pull.set(a, m);
    };
    for (const r of shaped) {
      const fit = regularFit(r.length, r.map((a, k) => [k, pos.get(a)!] as const), [0.95, 1.35]);
      r.forEach((a, k) => add2(a, sub(fit.place(k), pos.get(a)!), 1));
    }
    for (const [a, b] of bonds) {
      const d = sub(pos.get(b)!, pos.get(a)!);
      const l = len(d) || 1e-9;
      const f = (l - 1) / l / 2;
      add2(a, scale(d, f), 0.3);
      add2(b, scale(d, -f), 0.3);
    }
    const at = atoms.map((a) => pos.get(a)!);
    for (let i = 0; i < atoms.length; i++) {
      for (let j = i + 1; j < atoms.length; j++) {
        // (further apart one way alone: most are)
        if (Math.abs(at[i].x - at[j].x) > 0.86 || Math.abs(at[i].y - at[j].y) > 0.86) continue;
        const a = atoms[i];
        const b = atoms[j];
        if (mol.neighbours[a].includes(b)) continue;
        const d = sub(at[j], at[i]);
        const l = len(d);
        if (l >= 0.85 || l < 1e-9) continue;
        const f = (l - 0.85) / l / 2;
        add2(a, scale(d, f), 1);
        add2(b, scale(d, -f), 1);
      }
    }
    for (const [a, m] of pull) {
      if (held.has(a)) continue;
      const p = pos.get(a)!;
      pos.set(a, { x: p.x + (0.3 * m.x) / m.w, y: p.y + (0.3 * m.y) / m.w });
    }
  }
  // and set square again by its most regular six-membered ring
  const six = shaped
    .filter((r) => r.length === 6)
    .sort((p, q) => misfit(p) - misfit(q))[0];
  if (!six) return;
  let off = 0;
  six.forEach((a, k) => {
    const t = (angleOf(sub(pos.get(six[(k + 1) % 6])!, pos.get(a)!)) * 180) / Math.PI - 30;
    off += t - 60 * Math.round(t / 60);
  });
  const turn = (-off / 6) * (Math.PI / 180);
  const c = centroid(atoms.map((a) => pos.get(a)!));
  for (const a of atoms) pos.set(a, add(c, rotateBy(sub(pos.get(a)!, c), turn)));
}

/**
 * Places a ring's unplaced atoms at the vertices of the regular polygon
 * fitted (turned, scaled and moved, either way round) to its placed ones;
 * false, placing nothing, where that puts one on another atom or asks
 * too much of a bond.
 */
function fitPolygon(ring: number[], pos: Map<number, Point>): boolean {
  const n = ring.length;
  const r = radius(n);
  const others = [...pos.entries()].filter(([v]) => !ring.includes(v)).map(([, p]) => p);
  let best: Map<number, Point> | null = null;
  let bestError = Infinity;
  for (const way of [1, -1]) {
    const ideal = ring.map((_, k) => scale(dir((way * k * 2 * Math.PI) / n), r));
    const known = ring.map((v, k) => [k, pos.get(v)] as const).filter((e): e is readonly [number, Point] => !!e[1]);
    const ci = centroid(known.map(([k]) => ideal[k]));
    const cp = centroid(known.map(([, p]) => p));
    let dotSum = 0;
    let crossSum = 0;
    let norm2 = 0;
    for (const [k, p] of known) {
      const u = sub(ideal[k], ci);
      const w = sub(p, cp);
      dotSum += u.x * w.x + u.y * w.y;
      crossSum += u.x * w.y - u.y * w.x;
      norm2 += u.x * u.x + u.y * u.y;
    }
    const k0 = ownMath.hypot(dotSum, crossSum) / norm2;
    const turn = ownMath.atan2(crossSum, dotSum);
    const place = (k: number) => add(cp, scale(rotateBy(sub(ideal[k], ci), turn), k0));
    const error = known.reduce((sum, [k, p]) => sum + ownMath.sq(dist(place(k), p)), 0);
    if (error >= bestError) continue;
    const out = new Map<number, Point>();
    ring.forEach((v, k) => {
      if (!pos.has(v)) out.set(v, place(k));
    });
    bestError = error;
    best = out;
  }
  if (!best) return false;
  // (clear of other atoms, and every bond of the ring within reason)
  for (const p of best.values()) if (others.some((o) => dist(o, p) < 0.5)) return false;
  const at = (v: number) => best!.get(v) ?? pos.get(v)!;
  for (let k = 0; k < n; k++) {
    const l = dist(at(ring[k]), at(ring[(k + 1) % n]));
    if (l < 0.75 || l > 1.5) return false;
  }
  for (const [v, p] of best) pos.set(v, p);
  return true;
}

function rotateBy(p: Point, t: number): Point {
  return { x: p.x * ownMath.cos(t) - p.y * ownMath.sin(t), y: p.x * ownMath.sin(t) + p.y * ownMath.cos(t) };
}

/**
 * A run of a macrocycle between two atoms already placed, drawn as a chain:
 * each bond turned sixty degrees from the last, zigzag where it can be and
 * cornering where it must, clear of what is placed and crossing none of
 * it, bulging away from it - and the last atom set a bond from both its
 * neighbours to close onto the far end. Found by a beam search over the
 * ways each bond can turn.
 */
function placeChainRun(
  from: number,
  to: number,
  run: number[],
  pos: Map<number, Point>,
  rings: number[][] = [],
  rules?: ChainRules,
  held?: Held,
): number {
  const cis = rules?.cis;
  const loads = rules ? rules.loads(pos) : [];
  // the six-membered rings the run passes through, yet to be drawn: where
  // it does, it turns as the hexagon does, the same way at each atom
  const hexagon = (u: number, v: number, w: number) =>
    rings.findIndex((r) => r.length === 6 && r.includes(u) && r.includes(v) && r.includes(w));
  const a = pos.get(from)!;
  const b = pos.get(to)!;
  const k = run.length;
  const placed = [...pos.entries()].filter(([v]) => v !== from && v !== to).map(([, p]) => p);
  const middle = placed.length ? centroid(placed) : scale(add(a, b), 0.5);
  const bonds: [Point, Point][] = [];
  // (the bonds among placed atoms are those a bond's length apart)
  const pts = [...pos.values()];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (Math.abs(dist(pts[i], pts[j]) - 1) < 0.05) bonds.push([pts[i], pts[j]]);
    }
  }
  // (whether a point is nearer than 0.9: most are far off, and seen to be by one coordinate)
  const within = (p: Point, q: Point) => Math.abs(p.x - q.x) < 0.901 && Math.abs(p.y - q.y) < 0.901 && dist(p, q) < 0.9;
  const crowd = (p: Point) => {
    let c = 0;
    for (const o of placed) {
      if (!within(p, o)) continue;
      const d = dist(p, o);
      c += d < 0.6 ? 50 : 10 * (0.9 - d);
    }
    return c;
  };
  const crosses = (p: Point, q: Point) => {
    let c = 0;
    for (const [u, v] of bonds) if (segmentsCross(p, q, u, v)) c++;
    return c;
  };
  // Where the rest of a hexagon the run enters will fall, once drawn round
  // from three of its atoms, u, v and w in order along the run: those of
  // its atoms neither on the run nor placed.
  const rest = (r: number, u: Point, v: Point, w: Point, vAtom: number, wAtom: number): Point[] => {
    const ring = rings[r];
    const c = add(v, norm(add(sub(u, v), sub(w, v))));
    const iv = ring.indexOf(vAtom);
    const step = ring[(iv + 1) % 6] === wAtom ? 1 : -1;
    const turnTo = Math.sign(cross(sub(v, c), sub(w, c)));
    const out: Point[] = [];
    for (let d = 1; d < 6; d++) {
      const atom = ring[(iv + step * d + 6) % 6];
      if (run.includes(atom) || atom === from || atom === to || pos.has(atom)) continue;
      out.push(add(c, dir(angleOf(sub(v, c)) + turnTo * d * (Math.PI / 3))));
    }
    return out;
  };
  type State = { at: Point[]; t: number; turn: number; ring: number; ghosts: Point[]; cost: number };
  let beam: State[] = [];
  for (let s = 0; s < 12; s++) {
    const t = (s * Math.PI) / 6;
    const p = add(a, dir(t));
    beam.push({ at: [p], t, turn: 0, ring: -1, ghosts: [], cost: crowd(p) + 5 * crosses(a, p) });
  }
  // (a point too near where a hexagon's rest will fall)
  const onGhost = (p: Point, ghosts: Point[]) => ghosts.reduce((c, g) => c + (within(p, g) ? 20 : 0), 0);
  const WIDTH = 400;
  for (let step = 1; step < k - 1; step++) {
    const next: State[] = [];
    const left = k - step; // bonds still to go after this atom, to b
    // the turn made at run[step - 1], between the atoms either side of it
    const before = step >= 2 ? run[step - 2] : from;
    const ring = hexagon(before, run[step - 1], run[step]);
    for (const st of beam) {
      for (const turn of [1, -1]) {
        // (inside a hexagon, the same way as the turn before it there)
        if (ring >= 0 && st.ring === ring && turn !== st.turn) continue;
        const t = st.t + (turn * Math.PI) / 3;
        const last = st.at[st.at.length - 1];
        const p = add(last, dir(t));
        // (still able to reach the far end)
        if (dist(p, b) > left + 1e-9) continue;
        let cost = st.cost + crowd(p) + 5 * crosses(last, p) + onGhost(p, st.ghosts);
        // (nor onto either end of the run, which the placed atoms' crowding
        // leaves out: the far end only while the run is still bonds from it)
        if (within(p, a)) cost += 20;
        for (let j = 0; j < st.at.length - 1; j++) if (within(p, st.at[j])) cost += 20;
        if (left >= 2 && dist(p, b) < 0.9) cost += 20;
        // a zigzag turns each way in turn; a corner is two turns alike
        if (turn === st.turn && ring < 0) cost += 0.3;
        // (a double bond's cis or trans as given: its chain neighbours cis
        // where the turns at its two ends are alike, trans where they are
        // not - a macrocycle's E double bonds, rifampicin's)
        if (cis && step >= 2) {
          const want = cis(step >= 3 ? run[step - 3] : from, run[step - 2], run[step - 1], run[step]);
          if (want != null && (turn === st.turn) !== want) cost += 1000;
        }
        // entering a hexagon: room for the rest of it, kept from then on
        let ghosts = st.ghosts;
        if (ring >= 0 && st.ring !== ring) {
          const u = step >= 2 ? st.at[step - 2] : a;
          const fresh = rest(ring, u, last, p, run[step - 1], run[step]);
          for (const g of fresh) {
            // (the run's two ends crowded as placed atoms are: the rest of a
            // hexagon is bonded to neither)
            cost += crowd(g) + (dist(g, a) < 0.6 ? 50 : 0) + (dist(g, b) < 0.6 ? 50 : 0);
            for (const q of [a, ...st.at, p]) if (within(q, g)) cost += 20;
          }
          ghosts = [...ghosts, ...fresh];
        }
        next.push({ at: [...st.at, p], t, turn, ring, ghosts, cost });
      }
    }
    next.sort((p, q) => p.cost - q.cost);
    beam = next.slice(0, WIDTH);
    if (!beam.length) break;
  }
  // the double bonds along a whole line from a to b drawn the other way
  // round than given, each read by where its neighbours lie - at the ends,
  // those already placed there
  const ids = [from, ...run, to];
  const side = (p: Point, u: Point, v: Point) => Math.sign(cross(sub(v, u), sub(p, u)));
  const wrongAlong = (line: Point[]) => {
    if (!cis) return 0;
    let wrong = 0;
    for (let i = 0; i + 1 < ids.length; i++) {
      const [u, v] = [ids[i], ids[i + 1]];
      const x = i > 0 ? ids[i - 1] : rules!.neighbours[u].find((w) => w !== v && pos.has(w));
      const y = i + 2 < ids.length ? ids[i + 2] : rules!.neighbours[v].find((w) => w !== u && pos.has(w));
      if (x == null || y == null) continue;
      const want = cis(x, u, v, y);
      if (want == null) continue;
      const px = i > 0 ? line[i - 1] : pos.get(x)!;
      const py = i + 2 < ids.length ? line[i + 2] : pos.get(y)!;
      if ((side(px, line[i], line[i + 1]) === side(py, line[i], line[i + 1])) !== want) wrong++;
    }
    return wrong;
  };
  // (the corners held for the smaller rings the macrocycle runs through, or has fused on a side, yet to be drawn (`cornersHeld`):
  // each atom of the run held turns into the loop the run closes or out of it as held - a middle one in, so its ring lies outside
  // the loop, its corner there as its polygon has it; one at an end out, so the ring has room)
  const holdAt = ids.map((v, i) => (i > 0 && i < ids.length - 1 ? held?.out.get(v) : undefined));
  const holding = holdAt.some((h) => h !== undefined);
  const misses = (loop: Point[]) => {
    if (!holding) return 0;
    let area = 0;
    for (let i = 0; i < loop.length; i++) area += cross(loop[i], loop[(i + 1) % loop.length]);
    return holdAt.filter((h, i) => h !== undefined && (Math.sign(cross(sub(loop[i], loop[i - 1]), sub(loop[i + 1], loop[i]))) === Math.sign(area)) !== h).length;
  };
  let best: Point[] | null = null;
  let bestCost = Infinity;
  const angle = (u: Point, v: Point, w: Point) => {
    const x1 = sub(u, v);
    const x2 = sub(w, v);
    return ownMath.acos(Math.max(-1, Math.min(1, (x1.x * x2.x + x1.y * x2.y) / (len(x1) * len(x2)))));
  };
  for (const st of beam) {
    const last = st.at[st.at.length - 1];
    const closes = k === 1 ? [] : apexOf(last, b);
    for (const p of closes) {
      const at = [...st.at, p];
      let cost = st.cost + crowd(p) + 5 * (crosses(last, p) + crosses(p, b)) + onGhost(p, st.ghosts);
      for (let j = 0; j < at.length - 2; j++) if (within(p, at[j])) cost += 20;
      // (away from what is placed: the one term that takes off, so a run already dearer than the best with it is done with)
      const away = 0.3 * len(sub(centroid(at), middle));
      if (cost - away > bestCost + 1e-6) continue;
      // the angles the closing bends, against 120 degrees
      const prev = at.length >= 3 ? at[at.length - 3] : a;
      for (const [u, v, w] of [
        [prev, last, p],
        [last, p, b],
      ]) {
        cost += ownMath.sq((angle(u, v, w) - (2 * Math.PI) / 3) / (Math.PI / 6));
      }
      // room at each end among the bonds already there
      for (const [end, first] of [
        [a, at[0]],
        [b, p],
      ] as const) {
        for (const o of placed) {
          if (Math.abs(dist(o, end) - 1) > 0.05) continue;
          const t = angle(o, end, first);
          if (t < (100 * Math.PI) / 180) cost += 3 * ((100 * Math.PI) / 180 - t);
        }
      }
      cost -= away;
      if (cost >= bestCost) continue;
      // (the groups on what is placed left outside the ring it closes, the
      // bigger the more: rifampicin's hydrazone and piperazine, not its OHs)
      const loop = [a, ...at, b];
      // (a load on an end is on the loop, neither in it nor out)
      for (const { at: q, weight } of loads) if (q !== a && q !== b && insidePolygon(q, loop)) cost += 0.5 * weight;
      // and the double bonds the turns did not see, as given: at the run's
      // two ends - read with the neighbours placed there - and the last
      // two, whose far neighbours are only now set
      cost += 1000 * wrongAlong([a, ...at, b]);
      cost += 1000 * misses(loop);
      cost += 1000 * ((oneSided(from, at[0], pos, rules) ? 1 : 0) + (oneSided(to, p, pos, rules) ? 1 : 0));
      if (cost < bestCost) {
        bestCost = cost;
        best = at;
      }
    }
  }
  if (!best) {
    placeRun(from, to, run, run.length + 2, pos);
    return Infinity;
  }
  // the strain of closing it shared out along the chain: bonds 1, each
  // chain atom's neighbours a 120-degree angle apart, clear of what is
  // placed - the rings the run passes through left as they are
  const line = [a, ...best.map((p) => ({ ...p })), b];
  const free = ids.map((v, i) => i > 0 && i < ids.length - 1 && !rings.some((r) => r.length < MACROCYCLE && r.includes(v)));
  const pull = (i: number, j: number, target: number, k: number) => {
    if (!free[i] && !free[j]) return;
    const d = sub(line[j], line[i]);
    const l = len(d) || 1e-9;
    const f = ((l - target) / l) * k;
    const [wi, wj] = free[i] && free[j] ? [0.5, 0.5] : free[i] ? [1, 0] : [0, 1];
    line[i] = add(line[i], scale(d, f * wi));
    line[j] = sub(line[j], scale(d, f * wj));
  };
  for (let it = 0; it < 300; it++) {
    for (let i = 0; i + 1 < line.length; i++) pull(i, i + 1, 1, 0.5);
    for (let i = 0; i + 2 < line.length; i++) if (free[i + 1]) pull(i, i + 2, Math.sqrt(3), 0.15);
    for (let i = 0; i < line.length; i++) {
      if (!free[i]) continue;
      for (const o of placed) {
        const d = sub(line[i], o);
        const l = len(d);
        if (l < 0.9 && l > 1e-9) line[i] = add(line[i], scale(d, ((0.9 - l) / l) * 0.3));
      }
    }
  }
  // (kept as found where easing it turns a double bond the other way: the
  // last chain atom eased off a ring atom across that atom's bond)
  const found = [a, ...best, b];
  const kept = wrongAlong(line) > wrongAlong(found) ? found : line;
  run.forEach((atom, i) => pos.set(atom, kept[i + 1]));
  return bestCost;
}

/**
 * Whether a stereocentre with four bonds at an end of a macrocycle's run has them, the run's first (at `first`) among them, all on one
 * side of a line through it: no wedge on it reads, its configuration lost to the page - its bonds by structure, a long one across a
 * cage among them. With three, its H stands in the room they leave and reads.
 */
function oneSided(end: number, first: Point, pos: ReadonlyMap<number, Point>, rules?: ChainRules): boolean {
  if (!rules?.centre(end)) return false;
  const at = pos.get(end)!;
  const ways = [...rules.neighbours[end].flatMap((v) => (pos.has(v) ? [angleOf(sub(pos.get(v)!, at))] : [])), angleOf(sub(first, at))].sort((p, q) => p - q);
  if (ways.length < 4) return false;
  const gaps = ways.map((t, i) => (i + 1 < ways.length ? ways[i + 1] - t : ways[0] + 2 * Math.PI - t));
  return Math.max(...gaps) > Math.PI + 1e-9;
}

/** What a row of rings standing askew on a macrocycle's run costs, against what the run is bent further for it to stand point up. */
const ASKEW = 15;

/**
 * A run of a macrocycle between two atoms already placed where smaller rings on it have corners held: walked on the lattice as an
 * outline of the whole ring is, then closed exactly onto both ends with those rings' own angles (closedRound.ts `closedBetween`), so
 * that a tetrahydrofuran it passes through is regular, as one alone is. Of the ways it closes, the one that costs least with the atoms
 * placed that the large ring would go round - the block it runs from lies outside it; none that leaves a stereocentre at an end
 * unread (`oneSided`). False, and nothing placed, where none closes with every double bond as given.
 */
function placeHeldRun(from: number, to: number, run: number[], pos: Map<number, Point>, rings: number[][], rules: ChainRules, held: Held): boolean {
  // (a block drawn the same in two ways of drawing the rest has the same run, wherever it stands)
  const o = pos.get(from)!;
  const stands = [...pos].sort(([v], [w]) => v - w).map(([v, p]) => `${v}:${(p.x - o.x).toFixed(9)},${(p.y - o.y).toFixed(9)}`);
  const key = [[from, ...run, to], ...rings].map((r) => r.join(",")).concat(stands).join(";");
  let pts = rules.runs.get(key);
  if (pts === undefined) rules.runs.set(key, (pts = heldRun(from, to, run, pos, rings, rules, held)?.map((p) => sub(p, o)) ?? null));
  if (!pts) return false;
  run.forEach((v, i) => pos.set(v, add(pts[i], o)));
  return true;
}

/** Where that run's atoms stand, in order; null where none closes. */
function heldRun(from: number, to: number, run: number[], pos: ReadonlyMap<number, Point>, rings: number[][], rules: ChainRules, held: Held): Point[] | null {
  const n = held.ring.length;
  const [a, b] = [pos.get(from)!, pos.get(to)!];
  // (the ring from `from` along the run and on)
  const at = held.ring.indexOf(from);
  const way = held.ring[(at + 1) % n] === run[0] ? 1 : -1;
  const ring = held.ring.map((_, i) => held.ring[(((at + way * i) % n) + n) % n]);
  const inRing = new Set(ring);
  const { costs, never } = rules.costs(ring);
  const bends = bendsFor(ring, held, rules.trigonal, (v) => rules.neighbours[v].length > 2).slice(1, 1 + run.length);
  const room = (end: number, p: Point) => {
    const taken = rules.neighbours[end].flatMap((v) => (pos.has(v) ? [angleOf(sub(pos.get(v)!, p))] : []));
    return splitWidestGap(taken, rules.neighbours[end].length - taken.length).map(dir);
  };
  const placed = [...pos].filter(([v]) => v !== from && v !== to).map(([, p]) => p);
  // (a six-membered ring fused on a side of the run that other rings are fused or joined on, the most of them: it stands point up, as
  // the block's six does, and all it carries with it)
  const carried = (r: readonly number[]) => {
    const all = new Set([r]);
    for (const q of all) for (const o of rings) if (o.length <= 8 && !all.has(o) && o.some((v) => q.includes(v) && !inRing.has(v))) all.add(o);
    return all.size - 1;
  };
  const sides = rings.flatMap((r) => {
    const i = run.findIndex((v, j) => r.includes(v) && j + 1 < run.length && r.includes(run[j + 1]));
    const more = r.length === 6 && i >= 0 && r.filter((v) => inRing.has(v)).length === 2 && !r.some((v) => pos.has(v)) ? carried(r) : 0;
    return more ? [{ i, more }] : [];
  });
  const most = sides.reduce<{ i: number; more: number } | undefined>((p, q) => (!p || q.more > p.more ? q : p), undefined);
  // (a six standing point up, as every ring system's first is laid - `squareStart` - has its sides at 30 degrees and sixties more)
  const levels = most
    ? [{ i: most.i, way: 30 }]
    : // (and with no such row, a six the run goes through at three atoms: its sides on the lattice, standing point up or on a side)
      rings.flatMap((r) => {
        const i = run.findIndex((v, j) => j + 2 < run.length && [v, run[j + 1], run[j + 2]].every((u) => r.includes(u)));
        return r.length === 6 && i >= 0 && !r.some((v) => pos.has(v)) ? [30].map((way) => ({ i, way })) : [];
      });
  let best: Point[] | null = null;
  let least = Infinity;
  const besides = (pts: readonly Point[]): number => {
    if (oneSided(from, pts[0], pos, rules) || oneSided(to, pts[pts.length - 1], pos, rules)) return Infinity;
    const byRun = new Map(run.map((v, i) => [v, pts[i]] as const));
    const outline = ring.map((v) => byRun.get(v) ?? pos.get(v)!);
    return [...pos].filter(([v, p]) => !inRing.has(v) && insidePolygon(p, outline)).length;
  };
  const closing = (side: 1 | -1, level?: { i: number; way: number }) => {
    const closed = closedBetween({ from: a, to: b, leaves: room(from, a), arrives: room(to, b), side, size: n, costs, never, bends, level, clear: placed, besides }, least);
    if (closed) [best, least] = [closed.pts, closed.cost];
  };
  // (the way that costs least as it comes; and one with that row standing point up instead, for no more than `ASKEW` beyond it)
  for (const side of [1, -1] as const) closing(side);
  least += ASKEW;
  for (const level of levels) for (const side of [1, -1] as const) closing(side, level);
  return best;
}

/** Whether a point lies inside a polygon, its corners in order. */
function insidePolygon(p: Point, poly: readonly Point[]): boolean {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [u, v] = [poly[i], poly[j]];
    if (u.y > p.y !== v.y > p.y && p.x < ((v.x - u.x) * (p.y - u.y)) / (v.y - u.y) + u.x) odd = !odd;
  }
  return odd;
}

/** The points a bond's length from both `p` and `q`. */
function apexOf(p: Point, q: Point): Point[] {
  const d = dist(p, q);
  if (d > 2 || d < 1e-9) return [];
  const m = scale(add(p, q), 0.5);
  const h = Math.sqrt(Math.max(0, 1 - ownMath.sq(d / 2)));
  const u = { x: -(q.y - p.y) / d, y: (q.x - p.x) / d };
  return [add(m, scale(u, h)), add(m, scale(u, -h))];
}

/** A ring touching what is placed at one atom: set on the far side of it. */
function placeSpiro(ring: number[], pos: Map<number, Point>): void {
  const n = ring.length;
  const i0 = ring.findIndex((a) => pos.has(a));
  const at = pos.get(ring[i0])!;
  // the way out from the atom: away from the placed atoms near it
  const near = [...pos.entries()].filter(([a, p]) => a !== ring[i0] && dist(p, at) < 1.5);
  const taken = near.map(([, p]) => angleOf(sub(p, at)));
  const [out] = splitWidestGap(taken, 1);
  const r = radius(n);
  const c = add(at, scale(dir(out), r));
  const start = out + Math.PI; // the shared atom, seen from the centre
  for (let k = 1; k < n; k++) {
    pos.set(ring[(i0 + k) % n], add(c, scale(dir(start - (k * 2 * Math.PI) / n), r)));
  }
}

/** Two placed atoms this near, in bonds, are bonded; and an arc between them whose bonds are shorter than this is squeezed flat on that bond (`placeRun`). */
const FUSED_ON = 1.2;
const SQUEEZED = 0.75;

/**
 * Places `run`, the atoms of an `n`-membered ring between placed atoms `from`
 * and `to`, on an arc of the ring's regular polygon between them - of the
 * four such arcs (two circles, the short way round or the long), the one
 * whose bonds come nearest 1 and that keeps clear of what is placed. In a
 * system with a macrocycle (`whole`) a ring fused on one bond is never
 * squeezed flat on it: the arc the short way round, its bonds a quarter of
 * their length, kept clear of all but the bond itself and so won.
 */
function placeRun(from: number, to: number, run: number[], n: number, pos: Map<number, Point>, whole = false): void {
  const a = pos.get(from)!;
  const b = pos.get(to)!;
  const d = dist(a, b);
  const steps = run.length + 1;
  let r = radius(n);
  if (d > 2 * r) r = d / 2;
  const mid = scale(add(a, b), 0.5);
  const across = norm({ x: -(b.y - a.y), y: b.x - a.x });
  // across a diameter (para atoms of a ring fused on two sides) the centre
  // is the midpoint itself: rounding must not move it off
  const h = d > 2 * r * (1 - 1e-6) ? 0 : Math.sqrt(Math.max(0, r * r - (d * d) / 4));
  const others = [...pos.entries()].filter(([k]) => k !== from && k !== to).map(([, p]) => p);
  const middle = others.length ? centroid(others) : mid;

  let best: Point[] | null = null;
  let bestCost = Infinity;
  for (const side of [1, -1]) {
    const c = add(mid, scale(across, side * h));
    const ta = angleOf(sub(a, c));
    const tb = angleOf(sub(b, c));
    for (const way of [1, -1]) {
      // from a to b going `way` round the circle
      let sweep = (tb - ta) * way;
      while (sweep <= 0) sweep += 2 * Math.PI;
      const pts: Point[] = [];
      for (let k = 1; k < steps; k++) pts.push(add(c, scale(dir(ta + (way * sweep * k) / steps), r)));
      const step = 2 * r * ownMath.sin(sweep / steps / 2);
      let cost = 40 * Math.abs(step - 1) + (whole && d < FUSED_ON && step < SQUEEZED ? 1000 : 0);
      pts.forEach((p, i) => {
        // (beside a neighbour of an end it leaves from - two rings fused on
        // neighbouring sides of a third, meeting at that end, as saxitoxin's
        // two five-membered rings meet at their shared carbon - it comes
        // close by the rings' own angles: the gap between them is opened
        // later, not the ring squeezed flat)
        const end = i === 0 ? a : i === pts.length - 1 ? b : null;
        for (const o of others) {
          const dd = dist(p, o);
          const besideEnd = !!end && Math.abs(dist(end, o) - 1) < 0.15;
          if (dd < (besideEnd ? 0.3 : 0.55)) cost += 100;
          else if (dd < 0.9) cost += 5 * (0.9 - dd);
        }
      });
      // outward, away from the middle of what is placed
      const bulge = centroid(pts);
      cost -= 0.5 * len(sub(bulge, middle));
      // a convex ring: the run on the far side of the line from the placed
      // atoms' middle
      const sideOfRun = Math.sign(cross(sub(b, a), sub(bulge, a)));
      const sideOfRest = Math.sign(cross(sub(b, a), sub(middle, a)));
      if (others.length && sideOfRun === sideOfRest) cost += 2;
      if (cost < bestCost) {
        bestCost = cost;
        best = pts;
      }
    }
  }
  run.forEach((atom, i) => pos.set(atom, best![i]));
}
