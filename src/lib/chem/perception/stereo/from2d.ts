/**
 * The stereochemistry a drawing shows, read back out of it: each
 * stereocentre's configuration and the side each double bond's groups are
 * on, in the form the layout engine takes them (lib/layout/perceive).
 *
 * - A centre drawn flat shows its configuration by its wedges: a neighbour
 *   on a wedge stands out of the page, one on hashes behind it (as
 *   `drawnVolume` reads it).
 * - A centre in a structure drawn in perspective - a cage, as the engine
 *   draws one - shows it by the drawing itself (`centre`). Its atoms have a
 *   depth, so the bonds between them are known in three dimensions; a bond
 *   out of the cage points one of the ways the centre's other bonds leave
 *   free, and which one is read from the way it is drawn. Turn a
 *   substituent the other way - from one side of a chair to the other - and
 *   the configuration turns with it.
 * - Any other centre shows it by its wedges, depth or none: a ring laid
 *   across the face of another (morphine's piperidine, gibberellic acid's
 *   lactone) is drawn in front of it or behind, its depth a layer and not a
 *   place in space, and a ring fused flat onto a cage is flat.
 * - A double bond's groups are on the side they are drawn on - but in a
 *   ring of seven atoms or fewer, which has them as its ring does (cis),
 *   however it is drawn: a benzene ring's bonds say nothing. With both
 *   groups of an end on one side of the bond's line and well off it, the
 *   drawing says neither; with one of the two about on the line, the other
 *   is read. At an end in a ring, whose bonds stand as the ring has them,
 *   the further of the two is read. Nor does one
 *   with an end whose two other groups are alike, however it is drawn:
 *   turned over, it is the same molecule (2-methylbut-2-ene's, a prenyl's,
 *   a cyclohexylidene's), so none is read there - and an odd cumulene's
 *   likewise - by the symmetry's one test (perception/symmetry
 *   `settingCisTrans`), the rest of what the drawing shows kept. Nor one
 *   with an end that is no trigonal-planar centre (an ylide's S or P, a
 *   sulfoximine's S, a metal), by the same test.
 * - An axis of chirality - a single bond in no ring, each end with two
 *   other neighbours (a biaryl's) - shows how it turns by a wedge out of an
 *   end, narrow there: that neighbour out of the page (or behind it, on
 *   hashes), the other end's neighbours in it. Not a wedge out of an
 *   allene's end: that states the allene's axis (ST-1.6) and nothing else,
 *   so a single bond from there is read only from wedges at its other end
 *   (ST-1.7's form, by analogy). An allene with an end whose two other
 *   groups are alike has no axis, however it is wedged - its mirror image is
 *   the molecule itself (2-methylpenta-2,3-diene's): none is read there, by
 *   the same test, and `unreadWhy` says so. An amide's N-C(=O) bond (an
 *   amide's, a carbamate's, a urea's, an imide's) is read as an axis only
 *   where a wedge and hashes are both drawn at its ends, stating one sense:
 *   one wedge alone there is about the ring or cage its N is in. A wedge on
 *   the own bond of a ring bound face-on is of that ring's edge, and states
 *   an axis only where it shows no face of the ring by it and the groups
 *   beside the bond hold it (`heldByGroups`): a biferrocene's turns freely.
 *
 * The rules it follows (Brecher 2006, by rule number):
 * - ST-0.3: a wedge is narrow at its stereocentre, and is read there only
 *   (`lift`); a bond's hashed look with no wedge states no centre but where
 *   the text grades it acceptable: a hashed line, or a hashed wedge drawn
 *   the wrong way round, from a stereocentre to an end group, read as the
 *   hashed wedge it states (`linesRead`) - and, beside the text, to an atom
 *   that is no place for a stereocentre at all, which end it belongs to not
 *   in doubt. A bold bond with no wedge from a stereocentre to such an end
 *   is read on the same terms as the solid
 *   wedge it stands for - a departure from ST-0.3, which does not accept
 *   it, for a notation in very common use (the maintainer, 2026-12-03);
 *   a bold ring bond is a ring's near edge in perspective (ST-3.3). And a
 *   ring of three whose two bonds to one atom - its hetero atom, or a
 *   cyclopropane's carbon - are both hashed lines, or both bold: that atom
 *   read as behind both other atoms, or in front of both (`threeRings`), a
 *   departure from ST-0.3 and ST-3.3 of the same kind (the maintainer,
 *   2026-12-03).
 * - ST-0.1, ST-1.2.12: two plain bonds in line with one wedge are a T, not a
 *   tetrahedral centre: "in line" within `IN_LINE`; such a centre is unread
 *   and `unreadWhy` says why.
 * - ST-0.4, ST-4.4: a wavy bond, a double bond's "either": that centre or
 *   bond is open.
 * - ST-4.1: an end's two groups are not to be drawn on one side of the
 *   bond's line. The text does not say how such a drawing is read: Meno's
 *   own rule, whichever group is listed first (`groupRead`).
 * - ST-3.1 to ST-3.3: depth and crossings (`volumeInSpace`; a cage's solid
 *   fitted to the drawing is the layout's, handed in as `fit`).
 * - ST-1.1.9 to 1.1.11, four-bond depictions the text calls ambiguous: read
 *   as drawn, as before this file moved here (a change of its own).
 *
 * The core's (lib/chem/perception): it imports nothing of the layout's. The
 * layout's `lib/layout/drawn` reads through it with its cage fit handed in.
 */
import { lonePairCentres, pyramidal } from "./lonePairs";
import { AROMATIC_BOND, valenceOrders } from "../kekule";
import { ELEMENTS } from "../../elements";
import { drawnAxisSense, drawnVolume, freeCorners } from "./senses";
import type { Axial, CisTrans, Cumulated, Tetrahedral } from "./types";
import { parity } from "./geometry";
import { runsOf } from "./runs";
import { factsOf, OPEN_RING } from "../facts";
import { settingCisTrans, type SymmetryInput } from "../symmetry";
import { ofTheStructure } from "../graph";
import { candidates, notCandidate } from "./candidates";
import { openIn, type Places } from "./open";
import { alikeIn } from "./alike";
import { metal } from "../elements";
import { drawnSolid, type DrawnSolid } from "../projection/drawnSolid";
import * as ownMath from "../../../ownMath";

/**
 * The drawing as the core's candidates read a structure (./candidates): each H drawn as an atom of one bond, plain - no charge,
 * no isotope - counted among its atom's hydrogens, as identity reads it. Its atoms by the drawing's index, an H so counted with
 * no bonds.
 */
function candidateGraph(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): SymmetryInput {
  const degree = atoms.map(() => 0);
  for (const b of bonds) if (b.a !== b.b) [b.a, b.b].forEach((i) => degree[i]++);
  const plainH = (i: number) => atoms[i].el === "H" && degree[i] === 1 && !atoms[i].charge && atoms[i].isotope == null && !atoms[i].radical;
  const hs = atoms.map((a) => a.hs);
  const kept = bonds.filter((b) => {
    if (b.a === b.b) return false;
    if (plainH(b.a) && !plainH(b.b)) return hs[b.b]++, false;
    if (plainH(b.b) && !plainH(b.a)) return hs[b.a]++, false;
    return true;
  });
  const groups = atoms.map(() => 0);
  for (const b of kept) [b.a, b.b].forEach((i) => groups[i]++);
  return {
    // (an atom bound face-on: three groups at most - `DrawnAtom.faceOn`)
    atoms: atoms.map((a, i) => ({ el: a.el ?? "C", ...(a.charge ? { charge: a.charge } : {}), hs: a.faceOn ? Math.max(0, Math.min(hs[i], 3 - groups[i])) : hs[i] })),
    bonds: kept.map((b) => ({ a: b.a, b: b.b, order: b.order })),
  };
}

/** Whether atom `i` of the drawing can be a centre: one of the core's candidates (./candidates, `candidateGraph`). */
function candidateCentres(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): (i: number) => boolean {
  const at = new Set(candidates(candidateGraph(atoms, bonds)).flatMap((c) => (c.kind === "centre" ? [c.at] : [])));
  return (i) => at.has(i);
}

/**
 * Whether atom `i` of the drawing is a centre as a line's ends are read against (`linesRead`): a centre the core's open places put there
 * with nothing read (./open `openIn`), whatever the drawing states - a candidate whose configuration would say something. Its groups are
 * asked alike with each atom as identity writes it (`writtenEl`: a CD3 is no CH3), its hydrogens as `candidateGraph` counts them. So an
 * isopropyl's CH, a tert-butyl's C, a cyclohexyl's C1 and norbornane's bridgeheads are none, and a sulfoxide's S, a centre by its lone
 * pair, is one. Asked of the atom's own piece alone, and only of a piece an atom is asked of: a place is open or not by its own
 * structure, and a drawing of many structures, some alike, is never searched whole for its symmetry.
 */
function lineCentres(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): (i: number) => boolean {
  const g = candidateGraph(atoms, bonds);
  const pieces = factsOf(g).pieces;
  const pieceAt = new Map(pieces.flatMap((p, k) => p.map((i) => [i, k] as const)));
  const asked = new Map<number, { places: Places; at: Map<number, number> }>();
  const piece = (k: number) => {
    const had = asked.get(k);
    if (had) return had;
    const at = new Map(pieces[k].map((i, j) => [i, j]));
    const sub = { atoms: pieces[k].map((i) => g.atoms[i]), bonds: g.bonds.flatMap((b) => (at.has(b.a) && at.has(b.b) ? [{ ...b, a: at.get(b.a)!, b: at.get(b.b)! }] : [])) };
    const made = { places: openIn(sub, { ...sub, atoms: pieces[k].map((i) => ({ ...g.atoms[i], el: writtenEl(atoms[i]) })) }), at };
    asked.set(k, made);
    return made;
  };
  return (i) => {
    const k = pieceAt.get(i);
    if (k == null) return false;
    const { places, at } = piece(k);
    return places.centre(at.get(i)!) !== null;
  };
}

/** Whether each atom of a drawing is a stereocentre, by the structure's own bonds, whatever the drawing states: `structureCentre`'s `is`, for asking of many atoms. */
export const stereocentresIn = (atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): ((at: number) => boolean) => lineCentres(atoms, structureOf(bonds).bonds);

/**
 * Atom `at` of a drawing, by the structure's own bonds (a hydrogen bond drawn is none of them), whatever the drawing states:
 * - `is`: whether it is a stereocentre - the one answer a line's ends are read against (`lineCentres`). An isopropyl's CH, a
 *   tert-butyl's C and a cyclohexyl's C1 are none; a 4-tert-butylcyclohexanol's C1 and C4 are, cis or trans to each other.
 * - `can`: whether it can be one, the rest of the structure as it may be: a stereocentre, or one of the core's candidates (four groups,
 *   ./candidates) no two of whose groups that hang from it alone - cut from it, no way back but through it - are alike (./alike), as a
 *   tert-butyl's three methyls are, an isopropyl's two and a benzhydryl's two phenyls, whatever else the structure holds. A cyclohexyl's
 *   C1 can: its two ring branches are alike only while the ring is. An aryl ring's carbon and a methyl cannot, as no candidates.
 * Where a wedge freshly given to a bond is narrow asks it of the bond's two ends (the editor's chem/drawing `freshNarrowEnd`).
 */
export function structureCentre(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], at: number): { is: boolean; can: boolean } {
  const own = structureOf(bonds).bonds;
  const g = candidateGraph(atoms, own);
  if (!candidates(g).some((c) => c.kind === "centre" && c.at === at)) return { is: false, can: false };
  if (lineCentres(atoms, own)(at)) return { is: true, can: true };
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    if (b.a === b.b) continue;
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  // (whether the group `root` begins hangs from `at` alone: no other of `at`'s groups reached from it but through `at` - an H not drawn, -1, always)
  const hangs = (root: number) => {
    if (root < 0) return true;
    const seen = new Set([root]);
    for (const todo = [root]; todo.length; )
      for (const m of around[todo.pop()!]) {
        if (m === at || seen.has(m)) continue;
        if (around[at].includes(m)) return false;
        seen.add(m);
        todo.push(m);
      }
    return true;
  };
  // (groups asked alike with each atom as identity writes it, as `lineCentres` asks them: a CD3 is no CH3)
  const alike = alikeIn({ ...g, atoms: g.atoms.map((a, i) => ({ ...a, el: writtenEl(atoms[i]) })) });
  return { is: false, can: !alike.pairs(at).some(([x, y]) => hangs(x) && hangs(y)) };
}

/** An atom's element as identity writes it: its mass number and unpaired electrons with it, where it has them. */
const writtenEl = (a: DrawnAtom): string => `${a.el ?? "C"}${a.isotope ? `^${a.isotope}` : ""}${a.radical ? `.${a.radical}` : ""}`;

/** A pair of atoms as one key, the lower first. */
const key = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);

export type DrawnAtom = {
  x: number;
  y: number;
  /** What it is: C unless said, for where an H drawn beside it can go. */
  el?: string;
  /** Its charge, where it has one: for whether it has a lone pair (lib/chem/lonePairCentres). */
  charge?: number;
  /**
   * Its mass number, where it is one isotope in particular, and its unpaired electrons, where it has them: what else tells two
   * groups apart - a CD3 from a CH3 - for whether a double bond's end has two alike (`readStereo`). Where not given, the
   * element alone.
   */
  isotope?: number;
  radical?: string;
  /** Its depth where the structure is drawn in perspective: nearer the viewer is larger. */
  z?: number;
  /** Hydrogens it carries but are not drawn as atoms. */
  hs: number;
  /**
   * A stereocentre whose configuration the drawing shows without a wedge:
   * one in a structure drawn in perspective. False where a group was put
   * at it by hand and its place shows nothing: open, and marked so, till a
   * wedge says it.
   */
  centre?: boolean;
  /**
   * An atom of a ring or chain bound to a metal through all its atoms, by one bond to its middle (../faceOn): it has three groups at
   * most, whatever valence a file states for it, and is no tetrahedral centre. Two unlike groups on such a ring give the ring's face a
   * hand (../faceHands), its atoms none.
   */
  faceOn?: true;
};

export type DrawnBond = {
  a: number;
  b: number;
  order: number;
  /** A wedge (up) or hashes (down), narrow at `narrow`, the stereocentre. */
  wedge?: { narrow: number; stereo: "up" | "down" };
  /** Its wedge or hashes are of the edge, in front or behind, that shows which face of a ring bound face-on its metal is on (../faceHands): no axis's. */
  ofFace?: boolean;
  /** A wavy bond: either configuration, so none is read at its ends. */
  either?: boolean;
  /**
   * Hashes drawn as a line, not a wedge: read as "below" only as IUPAC grades it acceptable, and with another so from one atom of a ring of
   * three (`linesRead`); else it states nothing.
   */
  hashed?: boolean;
  /**
   * A bond drawn bold, or as a near edge: in a ring, the edge of a ring in perspective that is the nearer; out of a stereocentre to an
   * end group, or to an atom that is no place for a stereocentre, with no wedge, read as the solid wedge it stands for, and with another so
   * from one atom of a ring of three (`linesRead`); else it states nothing.
   */
  bold?: boolean;
  /** Drawn broken where another bond passes in front of it: each such bond, by its two atoms. In a cage drawn in perspective with no depth, which way it is seen (projection/depth). */
  behind?: readonly (readonly [number, number])[];
  /** A hydrogen bond: no bond of the structure (perception/graph `ofTheStructure`), so read as if it were not there. */
  hydrogen?: boolean;
};

export type DrawnStereo = {
  tetra: Map<number, Tetrahedral>;
  /** By bond index. */
  cisTrans: Map<number, CisTrans>;
  /** Each axis's refs the lower-numbered neighbour at each end: a biaryl's, an allene's. */
  axes: Axial[];
  /** Each odd cumulene set cis or trans, by its ends (a butatriene's). */
  cumulated: Cumulated[];
};

/** A point or a direction in three dimensions. */
export type Vec3 = [number, number, number];
type V3 = Vec3;
const sub3 = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot3 = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross3 = (p: V3, q: V3): V3 => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];
const unit3 = (p: V3): V3 => {
  const l = ownMath.hypot(p[0], p[1], p[2]) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
};
const det3 = (p: V3, q: V3, r: V3) => dot3(p, cross3(q, r));

/** Half the tetrahedral angle, and how far a free bond leans off the bisector. */
const HALF_TETRAHEDRAL = ownMath.acos(-1 / 3) / 2;
/** How far out of the page a wedge is taken to stand, as a share of its length. */
const WEDGE_LIFT = 0.8;
/**
 * How far, as a share of a bond, each of the four atoms that say which way round a bridgehead goes - it and its three neighbours in the cage -
 * may be moved, any way, with the drawing still saying the same: drawn with less to spare (`toFlat`), its bonds lie all but in one plane, and
 * the drawing alone does not read it.
 */
const STEADY = 0.05;
/**
 * The most atoms three bridges have between them for a bicycle to have only one shape at its bridgeheads, both pointing out: norbornane's five,
 * bicyclo[2.2.2]octane's and tropane's six. One bridgehead in and one out is known only with longer bridges.
 */
const SMALL_BICYCLE = 6;
/**
 * How far a group of a perspective centre is drawn from half way between two free positions, as seen, to be unread there: the drawing says neither (by convention, as UNSURE_TURN; no text gives a number). Two free positions seen less than twice this apart leave a group between them unread, however it is drawn.
 */
const BETWEEN = (12 * Math.PI) / 180;
/**
 * The same at an atom of a cage in perspective, whose two places are the solid's own, known from the whole drawing of it: only a group on the very
 * middle of the two is not read, where the width of a line decides - and none where the two are seen less than `BETWEEN` apart.
 */
const BETWEEN_IN_CAGE = (2 * Math.PI) / 180;
/** A bond is seen end-on where its length on the page is less than this share of its depth: a Newman projection's central bond. */
const END_ON = 0.1;

/**
 * How near two bonds' directions are taken to be one line, either way - in
 * line, or on top of each other: a twentieth of a degree under 10. Brecher
 * 2006, ST-0.1: two bonds between 170 and 190 degrees apart are in line, and
 * two that look nearly in line are taken as exactly in line. A drawing at the
 * edge itself is read: large rings are laid out with corners of 170 degrees
 * exactly, and a file keeps four decimals, which turn a bond of ordinary
 * length by up to a hundredth of a degree - at a limit of 10 the rounding
 * would choose which corners of one ring state something. The twentieth holds
 * that rounding, for two bonds as short as 0.4 in the file's units, and a
 * corner at 170.1 is in line as before. Drawn so, a centre's bonds state no
 * configuration - two of three in line are a T, not a tetrahedral centre
 * (ST-1.2.12), two on top of each other cannot be told apart -
 * and a double bond's group straight on from it states neither cis nor
 * trans (ST-4.4, the linear depiction of a double bond of unspecified
 * configuration).
 */
export const IN_LINE = (9.95 * Math.PI) / 180;

/** How far apart two directions are, 0 to pi. */
const apart = (t: number, u: number) => Math.abs(ownMath.atan2(ownMath.sin(t - u), ownMath.cos(t - u)));

/** Why a centre drawn in space with no wedge is not read (`volumeInSpace`), in words that follow "No R or S:" - its group's bond half way between two places. */
const BETWEEN_WHY = "its bond is drawn between its two free positions";
/** - or the two places seen in about one direction, as on a ring drawn all but flat. */
const ONE_WAY_WHY = "its two free positions are seen in one direction, so a plain bond says neither";
/** - or a bridgehead's three bonds all but in one plane, and nothing else sure of it. */
const FLAT_WHY = "its bonds in the cage are drawn all but in one plane";
/** - or the drawing of its rings no picture of a solid. */
const NO_SOLID_WHY = "its rings are not drawn as a solid seen from one side";
/** - or the two ends of a ring of three to five closed by hand over a bond of the drawing, each at a place, that no such ring can join (`endsNoRingJoins`). */
const ACROSS_WHY = "the small ring at it is drawn joined to opposite sides";
/** - or its group put, by hand or typed, at a place said to show nothing (`DrawnAtom.centre` false): one of a cage's with no word. */
const NO_PLACE_WHY = "a plain bond at it does not show which of its two free positions it takes";
/** - or anything else: a Newman projection's groups on one line, too few of its bonds with a depth. */
const NOT_SAID_WHY = "its bonds as drawn say neither way round";

/** Two bonds in line, or on top of each other: which of them is which cannot be told, or the drawing is a T. */
const IN_LINE_WHY = "two of its bonds in line or on top of each other";

/**
 * Why a centre drawn flat with four bonds states no configuration - or null where it states one - by the forms Brecher 2006 (ST-1.1) calls
 * ambiguous or the picture of another shape (read as open, never guessed), `lifts` each bond's
 * +1 (a wedge narrow at the centre), -1 (hashes) or 0. "Half a turn" with `IN_LINE`'s tolerance either way (ST-0.1): a deciding gap in that band
 * says nothing either. Open:
 * - all four bonds within half the page - the largest gap between neighbours half a turn or more - whatever their kinds: a tetrahedron's four
 *   bonds add up to nought, so their pictures never all point into one half (ST-1.1.12's figure, every drawing of it);
 * - four wedges of one kind (ST-1.1.20);
 * - three of one kind and one other, the other in the space of half a turn or more between two of the three (ST-1.1.9);
 * - two plain, a wedge and hashes: the plain bonds not next to each other (ST-1.1.10, 1.1.15), or next to each other and half a turn or more
 *   apart (ST-1.1.13, 1.1.14);
 * - two of one kind of wedge and two plain, like next to like: every gap under half a turn (ST-1.1.11) or the plain bonds more than half a turn
 *   apart (ST-1.1.19);
 * - three plain and a wedge, two plain bonds next to each other half a turn or more apart and the wedge not in that space (ST-1.1.16);
 * - two wedges and two hashes, like next to like (ST-1.1.17, 1.1.18).
 * Read as before: the forms the text gives a configuration with bonds on both sides of the centre, ST-1.1.4's cross (three plain, two half a
 * turn or more apart, the wedge in that space) and the upright cross with two like wedges across from each other among them.
 */
export function fourBondsSayNothing(at: { x: number; y: number }, around: readonly { x: number; y: number }[], lifts: readonly number[]): string | null {
  const t = around.map((p) => ownMath.atan2(p.y - at.y, p.x - at.x));
  const turn = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const order = [0, 1, 2, 3].sort((a, b) => turn(t[a]) - turn(t[b]));
  // (each gap from a bond to the next round the centre)
  const gaps = order.map((k, m) => ({ from: k, to: order[(m + 1) % 4], size: turn(t[order[(m + 1) % 4]] - t[k]) }));
  const atLeastHalf = (g: number) => g > Math.PI - IN_LINE;
  const next = (a: number, b: number) => gaps.some((g) => (g.from === a && g.to === b) || (g.from === b && g.to === a));
  const kinds = [0, 1, -1].map((k) => [0, 1, 2, 3].filter((i) => lifts[i] === k));
  const [plain, up, down] = kinds;
  const WHY = "its four bonds are not drawn as a tetrahedral centre's: draw two of them in the page side by side, a wedge and hashes on the far side";
  // (all four within half the page)
  if (atLeastHalf(Math.max(...gaps.map((g) => g.size)))) return WHY;
  if (up.length === 4 || down.length === 4) return WHY;
  // (three of one wedge kind and one other: the other in the wide space between two of the three)
  for (const three of [up, down]) {
    if (three.length !== 3) continue;
    const odd = [0, 1, 2, 3].find((i) => !three.includes(i))!;
    const m = order.indexOf(odd);
    const [before, after] = [order[(m + 3) % 4], order[(m + 1) % 4]];
    if (atLeastHalf(turn(t[after] - t[before]))) return WHY;
  }
  if (plain.length === 2 && up.length === 1 && down.length === 1) {
    if (!next(plain[0], plain[1])) return WHY;
    const between = gaps.find((g) => plain.includes(g.from) && plain.includes(g.to))!;
    if (atLeastHalf(between.size)) return WHY;
  }
  if (plain.length === 2 && (up.length === 2 || down.length === 2)) {
    const like = up.length === 2 ? up : down;
    if (next(plain[0], plain[1]) && next(like[0], like[1])) {
      const between = gaps.find((g) => plain.includes(g.from) && plain.includes(g.to))!;
      if (gaps.every((g) => g.size < Math.PI + IN_LINE) || atLeastHalf(between.size)) return WHY;
    }
  }
  if (plain.length === 3) {
    const wide = gaps.find((g) => plain.includes(g.from) && plain.includes(g.to) && atLeastHalf(g.size));
    if (wide) return WHY;
  }
  if (up.length === 2 && down.length === 2 && next(up[0], up[1])) return WHY;
  return null;
}

/**
 * Why a centre drawn flat with three bonds, its H (or lone pair) left out, states no configuration - or null where it states one - by the
 * forms the figures of Brecher 2006 (ST-1.2) draw and grade, `lifts` each bond's +1 (a wedge narrow at the centre), -1 (hashes) or 0:
 * - two bonds on top of each other, within `IN_LINE` (ST-0.1): nothing, whatever is wedged;
 * - one wedged: read (ST-1.2.1, 1.2.3; ST-1.2.4 with the wedge in line with a plain bond, its H in the widest gap opposite), but two plain
 *   bonds in line with the wedge between them are a T (ST-1.2.12);
 * - two wedged alike and one plain: read by the drawn volume (ST-1.2.5; nought, so nothing, where the two mirror each other);
 * - a wedge, hashes and a plain bond: read only where the plain bond stands half a turn or more from one of them (ST-1.2.2), not where it lies
 *   between them (ST-1.2.10, a trigonal planar picture);
 * - three wedged alike: read only where every gap is under half a turn (ST-1.2.6), not with one of half a turn or more (ST-1.2.9);
 * - two alike and one other: read only where the two alike are half a turn or more apart, the other between them on the narrower side
 *   (ST-1.2.7); not where every gap is under half a turn (ST-1.2.11) nor where the wide gap is between the unlike pair (ST-1.2.8).
 * A deciding gap within `IN_LINE` of half a turn says nothing: which side of the rule it is on cannot be told from the figures.
 */
function threeBondsSayNothing(at: { x: number; y: number }, around: readonly { x: number; y: number }[], lifts: readonly number[]): string | null {
  const t = around.map((p) => ownMath.atan2(p.y - at.y, p.x - at.x));
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (apart(t[i], t[j]) < IN_LINE) return IN_LINE_WHY;
  const wedged = [0, 1, 2].filter((k) => lifts[k] !== 0);
  const turn = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  // (the bonds in order round the centre, and each gap from one to the next)
  const order = [0, 1, 2].sort((a, b) => turn(t[a]) - turn(t[b]));
  const gaps = order.map((k, m) => ({ from: k, to: order[(m + 1) % 3], size: turn(t[order[(m + 1) % 3]] - t[k]) }));
  const halfTurn = (g: number) => Math.abs(g - Math.PI) <= IN_LINE;
  if (wedged.length === 1) {
    // (two plain bonds in line, the wedge between them: a T)
    const plain = [0, 1, 2].filter((k) => !lifts[k]);
    return apart(t[plain[0]], t[plain[1]]) > Math.PI - IN_LINE ? IN_LINE_WHY : null;
  }
  if (wedged.length === 2) {
    if (lifts[wedged[0]] === lifts[wedged[1]]) return null;
    const p = [0, 1, 2].find((k) => !lifts[k])!;
    const wide = Math.max(...gaps.filter((g) => g.from === p || g.to === p).map((g) => g.size));
    if (halfTurn(wide)) return IN_LINE_WHY;
    return wide > Math.PI ? null : "its plain bond lies between its wedge and its hashes: draw it across from them";
  }
  if (wedged.length === 3) {
    const wide = gaps.reduce((w, g) => (g.size > w.size ? g : w));
    if (halfTurn(wide.size)) return IN_LINE_WHY;
    const alike = lifts[0] === lifts[1] && lifts[1] === lifts[2];
    if (alike) return wide.size < Math.PI ? null : "its three wedges leave half a turn or more open: draw one of them plain";
    if (wide.size < Math.PI) return "its wedges and hashes are spread all round it: draw one of them plain";
    return lifts[wide.from] === lifts[wide.to] ? null : "its wedge and its hashes are half a turn or more apart: draw one of them plain";
  }
  return null;
}

/** How far a group of a double bond's end is turned from straight on from the bond, -pi to pi: its sign, the side of the bond's line it is on. */
const offTheLine = (atoms: readonly { x: number; y: number }[], end: number, other: number, n: number) => {
  const t = ownMath.atan2(atoms[n].y - atoms[end].y, atoms[n].x - atoms[end].x) - ownMath.atan2(atoms[end].y - atoms[other].y, atoms[end].x - atoms[other].x);
  return ownMath.atan2(ownMath.sin(t), ownMath.cos(t));
};

/** How far a group turned so is from the bond's line, which runs on both ways: straight on from the bond, and back along it. */
const fromTheLine = (turn: number) => Math.min(Math.abs(turn), Math.PI - Math.abs(turn));

/**
 * How near a double bond's line one of an end's two groups is taken to be on it, so that the other, on the same side and clearly off it, says
 * which side is which: 20 degrees. A group on the line moved off it by a third of a bond is 19.5 degrees from it, and the page's own steps
 * set a group at 30 (by convention: no text gives a number).
 */
const ON_THE_LINE = (20 * Math.PI) / 180;

/**
 * Two groups of a double bond's end drawn on one side of its line, where they belong on either side (the text has no such drawing of an end
 * that is in no ring, and does not say how to read one: ST-4.1): the one read, 0 or 1 - clearly off the line, the other about on it
 * (`ON_THE_LINE`), and further off than it by `IN_LINE` - or `null`, neither cis nor trans, where both are off the line or both about on it.
 * So a group led round the end never takes the bond from cis to trans without the drawing saying neither between.
 */
function offTheLineOnOneSide(t: number, u: number): 0 | 1 | null {
  const [f, g] = [fromTheLine(t), fromTheLine(u)];
  const read = (p: number, q: number) => p >= ON_THE_LINE && q < ON_THE_LINE && p - q >= IN_LINE;
  return read(f, g) ? 0 : read(g, f) ? 1 : null;
}

/**
 * The same at an end held by a ring - a ring of eight or more through the double bond, or a cage seen in perspective, whose bonds stand as the
 * ring has them: the one further from the line, 0 or 1, is where it is drawn and the other has strayed over; `null` where neither is further,
 * within `within`. Further from the line both ways: more turned from straight on, and further from the line carried on through the bond as
 * well - a group drawn back along the bond is near its line too, and may as well be the one that strayed.
 */
function furtherOnOneSide(t: number, u: number, within = IN_LINE): 0 | 1 | null {
  const [p, q] = [Math.abs(t), Math.abs(u)];
  const [f, g] = [fromTheLine(t), fromTheLine(u)];
  if (p > q && f - g >= within) return 0;
  if (q > p && g - f >= within) return 1;
  return null;
}

/** Whether an end's two groups, turned so, are on one side of the bond's line: one exactly straight on is on neither, one exactly back along the bond on both. */
const onOneSide = (t: number, u: number) => {
  const back = (x: number) => Math.PI - Math.abs(x) < 1e-6;
  const on = (x: number) => Math.abs(x) < 1e-6;
  return back(t) || back(u) || (t > 0 === u > 0 && !on(t) && !on(u));
};

/**
 * The group of a double bond's end (`from`, the bond's other atom, or the run's next one) that its cis or trans is read from, of `groups`; -1
 * where the drawing says neither there. One off the bond's line: straight on from it, within `IN_LINE`, a group states neither, nor drawn
 * back along the bond itself. Of two on one side of the line, whichever is listed first, `offTheLineOnOneSide`'s. At an end `held` by a ring
 * the ring says where its bonds go: only straight on states neither, and of two on one side the further is read (`furtherOnOneSide`).
 */
export function groupRead(atoms: readonly { x: number; y: number }[], end: number, from: number, groups: readonly number[], held: boolean): number {
  const turns = groups.map((n) => offTheLine(atoms, end, from, n));
  if (groups.length === 2 && onOneSide(turns[0], turns[1]) && turns.some((t) => Math.abs(t) >= IN_LINE)) {
    const one = held ? furtherOnOneSide(turns[0], turns[1]) : offTheLineOnOneSide(turns[0], turns[1]);
    return one === null ? -1 : groups[one];
  }
  return groups.find((_, k) => (held ? Math.abs(turns[k]) : fromTheLine(turns[k])) >= IN_LINE) ?? -1;
}

/**
 * Whether what is read at a double bond's end - an odd cumulene's likewise - is read, or not read, only as its groups happen to fall, so that
 * the page marks the bond (`unsureStereo`): a group within `UNSURE_TURN` of the line; and every end whose groups say neither side, but one
 * whose only group stands exactly straight on - the way a double bond of no known configuration is drawn (ST-4.4). At an end held by a ring,
 * only two groups on one side with neither further by `UNSURE_TURN`, and, the end drawn flat, one so near straight on.
 */
function endByLuck(atoms: readonly DrawnAtom[], end: number, from: number, groups: readonly number[], held: boolean): boolean {
  const turns = groups.map((n) => offTheLine(atoms, end, from, n));
  const exact = (t: number) => Math.abs(t) <= 1e-3;
  if (atoms[end].z == null && turns.some((t) => !exact(t) && (held ? Math.abs(t) : fromTheLine(t)) < UNSURE_TURN)) return true;
  if (held) return turns.length === 2 && onOneSide(turns[0], turns[1]) && furtherOnOneSide(turns[0], turns[1], UNSURE_TURN) === null;
  return groupRead(atoms, end, from, groups, held) < 0 && !(turns.length === 1 && exact(turns[0]));
}

/**
 * The ends of the double bonds a drawing draws straight - an end's one group
 * straight on from it, within `IN_LINE` - so that it states neither cis nor
 * trans though the bond could have either (IUPAC 2006, ST-4.4: the linear
 * depiction of a double bond of unspecified configuration): each such end,
 * by atom index. Not a double bond with nothing on an end, in a ring of
 * seven atoms or fewer, cumulated, or with a wavy bond at an end - none of
 * those has a cis or trans to leave unsaid - nor an end with two groups,
 * whose other group states it. And the ends of an odd cumulene's run so
 * drawn (a butatriene's), by the same tests. Clean-up keeps these ends
 * straight (`LayoutAtom.linear`), so that what it lays out leaves the bond
 * unsaid too.
 */
export function straightEnds(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): Set<number> {
  return straightEndsOf(atoms, structureOf(bonds).bonds);
}

function straightEndsOf(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): Set<number> {
  const neighbours: number[][] = atoms.map(() => []);
  const bondOf = new Map<string, DrawnBond>();
  bonds.forEach((b) => {
    if (b.a === b.b || bondOf.has(key(b.a, b.b))) return;
    neighbours[b.a].push(b.b);
    neighbours[b.b].push(b.a);
    bondOf.set(key(b.a, b.b), b);
  });
  const inRingUnder = ringsOfDrawing(atoms, bonds);
  // (its runs of cumulated double bonds: perception/stereo/runs, the reader's rule of what a run goes on through)
  const runs = runsOf({ atoms, bonds });
  const out = new Set<number>();
  const straightOn = (end: number, other: number, n: number) =>
    apart(ownMath.atan2(atoms[n].y - atoms[end].y, atoms[n].x - atoms[end].x), ownMath.atan2(atoms[end].y - atoms[other].y, atoms[end].x - atoms[other].x)) < IN_LINE;
  for (const bond of bonds) {
    if (bond.order !== 2 || bondOf.get(key(bond.a, bond.b)) !== bond) continue;
    const { a, b } = bond;
    const groups = (end: number, other: number) => neighbours[end].filter((n) => n !== other);
    if (!groups(a, b).length || !groups(b, a).length || inRingUnder(a, b, OPEN_RING) || runs.cumulatedAt(a, b) || runs.cumulatedAt(b, a)) continue;
    if ([a, b].some((x) => neighbours[x].some((n) => bondOf.get(key(x, n))!.either))) continue;
    for (const [end, other] of [
      [a, b],
      [b, a],
    ]) {
      const g = groups(end, other);
      if (g.length === 1 && straightOn(end, other, g[0])) out.add(end);
    }
  }
  // (and the ends of an odd cumulene's run - a butatriene's: its cis or trans across the run, read from its ends' groups as a double
  //  bond's are - by the same tests, an end's group straight on from the run)
  const { middle, from: runFrom } = runs;
  atoms.forEach((_, i) => {
    if (middle(i)) return;
    for (const m of neighbours[i]) {
      if (bondOf.get(key(i, m))!.order !== 2 || !middle(m)) continue;
      const run = runFrom(i, m);
      const j = run[run.length - 1];
      if (j <= i || run.length % 2 === 1) continue;
      const ends = [
        [i, m],
        [j, run[run.length - 2]],
      ];
      const groups = (end: number, other: number) => neighbours[end].filter((n) => n !== other);
      // (each end with two groups, an H among them at most, as the run is read)
      if (ends.some(([e, t]) => !groups(e, t).length || groups(e, t).length + atoms[e].hs !== 2) || inRingUnder(i, m, OPEN_RING)) continue;
      if (ends.some(([e]) => neighbours[e].some((n) => bondOf.get(key(e, n))!.either))) continue;
      for (const [e, t] of ends) {
        const g = groups(e, t);
        if (g.length === 1 && straightOn(e, t, g[0])) out.add(e);
      }
    }
  });
  return out;
}

/**
 * The centres a drawing shows, and what each was read against: the atoms, their bonds, and for each atom of a bridged system or a cage the
 * solid fitted to it (`fit`, the layout's: asked once, and again with the centres the first reading fixed held). `readStereo` and
 * `groupDepths` both read from this, so a group's depth is the very choice that read its centre.
 */
function readCentres(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fitter: CageFitter) {
  const fit = eachOnItsOwn(fitter);
  const neighbours: number[][] = atoms.map(() => []);
  const bondOf = new Map<string, DrawnBond>();
  bonds.forEach((b) => {
    if (b.a === b.b || bondOf.has(key(b.a, b.b))) return;
    neighbours[b.a].push(b.b);
    neighbours[b.b].push(b.a);
    bondOf.set(key(b.a, b.b), b);
  });
  // how a bond out of a centre stands: +1 on a wedge, -1 on hashes, 0 in
  // the page (a wedge narrow at the other end says nothing about this one)
  const lift = (c: number, n: number) => {
    const w = bondOf.get(key(c, n))?.wedge;
    return w && w.narrow === c ? (w.stereo === "up" ? 1 : -1) : 0;
  };
  // (which atoms of three bonds keep a configuration by their lone pair: Meno's rule, lib/chem/lonePairCentres)
  const keepsPyramid = lonePairCentres(atoms, [...bondOf.values()]);
  // (where a configuration can be: the core's candidates - never a metal of the d or f block, nor an N+ with an H)
  const candidate = candidateCentres(atoms, [...bondOf.values()]);

  // (each centre drawn in space with no wedge that is not read, and why)
  let open = new Map<number, string>();
  const centres = (fits: ReadonlyMap<number, CageRead>) => {
    const found = new Map<number, Tetrahedral>();
    open = new Map();
    atoms.forEach((atom, c) => {
      const around = neighbours[c];
      // (a centre where the core's candidates put one: of four groups; or a sulfoxide's S, a phosphine's P, an aziridine's N,
      // three groups and a lone pair for the fourth, undrawn, where the lone pair keeps its configuration - read, its three
      // drawn, as a centre with its H left out is, its configuration the volume of the three, as the SMILES reader keeps one)
      if (!candidate(c)) return;
      const lonePair = atom.hs === 0 && around.length === 3 && keepsPyramid(c);
      if (!lonePair && (atom.hs > 1 || around.length + atom.hs !== 4)) return;
      if (around.some((n) => bondOf.get(key(c, n))!.either)) return;
      const wedged = around.some((n) => lift(c, n) !== 0);
      if (!wedged && atom.centre === false && atom.z != null) open.set(c, NO_PLACE_WHY);
      if (!wedged && !atom.centre) return;
      const inSpace = atom.centre && atom.z != null;
      // (drawn flat, its H left out, two of its bonds in line or on top of each other: no configuration stated)
      if (!inSpace && (atom.hs === 1 || lonePair) && around.length === 3 && threeBondsSayNothing(atom, around.map((n) => atoms[n]), around.map((n) => lift(c, n)))) return;
      if (!inSpace && around.length === 4 && fourBondsSayNothing(atom, around.map((n) => atoms[n]), around.map((n) => lift(c, n)))) return;
      const order = atom.hs ? [...around, -1] : around;
      const volume = inSpace ? volumeInSpace(atoms, c, around, lift, fits.get(c), undefined, (why) => !wedged && open.set(c, why)) : 0;
      const v =
        volume ||
        drawnVolume(
          atom,
          order.map((n) => (n === -1 ? null : atoms[n])),
          order.map((n) => (n === -1 ? 0 : lift(c, n))),
        );
      if (v) found.set(c, { neighbours: order, volume: v > 0 ? 1 : -1 });
    });
    // (each read by itself, the two ends of a small ring closed by hand can say what no molecule is: neither is then read - but one with a wedge)
    for (const c of endsNoRingJoins(atoms, neighbours, found, fits)) {
      if (neighbours[c].some((n) => lift(c, n) !== 0)) continue;
      found.delete(c);
      open.set(c, ACROSS_WHY);
    }
    return found;
  };
  // (and a cage's solid shaped as the centres it fixes itself have it -
  // each with three bonds into the cage, read from those bonds as drawn -
  // where the drawing is the nearer picture of that one, and the centres
  // read again from it: a solid with no configuration at all can be
  // another isomer's, its free corners elsewhere - tetrodotoxin's C4, its
  // two corners drawn on one side, read by a hair)
  const own = [...bondOf.values()];
  const first = fit(atoms, bonds);
  let fits = withDrawnSolids(atoms, own, first);
  let tetra = centres(fits);
  const fixed = new Map(
    [...tetra].filter(([c]) => {
      const fit = first.get(c);
      return !!fit && atoms[c].centre && atoms[c].z != null && neighbours[c].filter((n) => fit.solid.has(n) && !lift(c, n)).length >= 3;
    }),
  );
  if (fixed.size) {
    const second = fit(atoms, bonds, fixed);
    const nearer = new Map([...first].map(([a, f]) => [a, (second.get(a)?.miss ?? Infinity) < f.miss ? second.get(a)! : f]));
    if ([...nearer].some(([a, f]) => f !== first.get(a))) {
      fits = withDrawnSolids(atoms, own, nearer);
      const doubted = [...open].filter(([, why]) => why === FLAT_WHY);
      tetra = centres(fits);
      // (a bridgehead drawn all but flat, which the first solid had the other way, stays unread: the second was free to take it either way)
      for (const [c, why] of doubted) if (tetra.delete(c)) open.set(c, why);
    }
  }
  return { neighbours, bondOf, lift, keepsPyramid, tetra, fits, open };
}

/**
 * The stereochemistry a drawing shows (this file's header). A drawing with depth is read by its bonds with depth; `fit`, where given, says
 * for each atom of a bridged system or a cage the solid it is drawn from, fitted to the drawing (the layout's `cageFits`).
 */
export function readStereo(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fit: CageFitter = () => new Map()): DrawnStereo {
  const kept = structureOf(bonds);
  const read = readStereoOf(atoms, linesRead(atoms, kept.bonds).bonds, fit);
  return { ...read, cisTrans: new Map([...read.cisTrans].map(([i, c]) => [kept.at(i), c])) };
}

/**
 * The solid each atom of a bridged system or a cage in perspective is read against, by atom: `fit`'s, or its second, the centres of the first
 * reading held, where that is the nearer picture of the drawing (`readCentres`) - the very one `readStereo` reads the atom's centre from.
 */
export function fitsRead(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fit: CageFitter = () => new Map()): ReadonlyMap<number, CageRead> {
  return readCentres(atoms, linesRead(atoms, structureOf(bonds).bonds).bonds, fit).fits;
}

function readStereoOf(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fit: CageFitter): DrawnStereo {
  const { neighbours, bondOf, lift, keepsPyramid, tetra } = readCentres(atoms, bonds, fit);
  const inRingUnder = ringsOfDrawing(atoms, bonds);

  // (the group an end is read by, a ring at the end holding its bonds or not)
  const endRead = (end: number, from: number, groups: readonly number[]) => groupRead(atoms, end, from, groups, groups.some((n) => inRingUnder(end, n, Infinity)));
  const cisTrans = new Map<number, CisTrans>();
  // (its runs of cumulated double bonds: perception/stereo/runs, the reader's rule of what a run goes on through)
  const runs = runsOf({ atoms, bonds });
  bonds.forEach((bond, i) => {
    if (bond.order !== 2 || bondOf.get(key(bond.a, bond.b)) !== bond) return;
    const { a, b } = bond;
    // (each end's group off the bond's line, and of two on one side of it `groupRead`'s)
    if (inRingUnder(a, b, OPEN_RING)) return;
    const [ra, rb] = [[a, b], [b, a]].map(([end, other]) => endRead(end, other, neighbours[end].filter((n) => n !== other)));
    if (ra < 0 || rb < 0) return;
    // (an end with a second double bond, or a triple one - an azide's
    // middle N, an allene's middle C - is straight through, and the bond
    // has no cis or trans of its own, however the drawing bends it)
    if (runs.cumulatedAt(a, b) || runs.cumulatedAt(b, a)) return;
    // a wavy bond at either end: either configuration
    if ([a, b].some((x) => neighbours[x].some((n) => bondOf.get(key(x, n))!.either))) return;
    const along = { x: atoms[b].x - atoms[a].x, y: atoms[b].y - atoms[a].y };
    const side = (r: number, from: number) => {
      const v = { x: atoms[r].x - atoms[from].x, y: atoms[r].y - atoms[from].y };
      const s = along.x * v.y - along.y * v.x;
      return Math.abs(s) < 1e-6 * (ownMath.hypot(along.x, along.y) * ownMath.hypot(v.x, v.y) || 1) ? 0 : Math.sign(s);
    };
    const sa = side(ra, a);
    const sb = side(rb, b);
    if (!sa || !sb) return;
    cisTrans.set(i, { refs: [ra, rb], cis: sa === sb });
  });

  // a run of cumulated double bonds
  const { middle, from: runFrom } = runs;
  // (an end of a run of an even number of double bonds - an allene's, a ketenimine's: a wedge out of it is the run's)
  const endsAnAllene = (i: number) =>
    !middle(i) && neighbours[i].some((m) => bondOf.get(key(i, m))!.order === 2 && middle(m) && runFrom(i, m).length % 2 === 1);

  // (each bond's order with the aromatic ones written out as a Kekule structure, worked out once and only where one is asked of)
  let kekule: Map<DrawnBond, number> | null = null;
  const kekuleOrder = (b: DrawnBond): number => {
    if (b.order !== AROMATIC_BOND) return b.order;
    kekule ??= new Map(valenceOrders(atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs, charge: a.charge ?? 0 })), bonds).map((o, k) => [bonds[k], o]));
    return kekule.get(b) ?? 1;
  };
  const axes: Axial[] = [];
  const ofWords = (el = "C") => el !== "*" && !ELEMENTS.some((e) => e.symbol === el);
  // (whether a mark at end `i` of the bond to `j` can be read as the bond's axis's)
  const axisEnd = (i: number, j: number) => {
    const near = neighbours[i].filter((n) => n !== j);
    const far = neighbours[j].filter((n) => n !== i);
    if (near.length !== 2 || far.length !== 2 || atoms[i].hs || atoms[j].hs || tetra.has(i)) return false;
    // (an atom of words - CF, R - is no end of one: what it is, is not known, and its wedge is the group's in it)
    if (ofWords(atoms[i].el) || ofWords(atoms[j].el)) return false;
    // (a wedge out of an allene's end states the allene's axis and nothing else - ST-1.6: with the far end in the page,
    // it has the double bond in the page, which the single bond's axis would need behind it. The single bond's own axis
    // is still read from its other end's wedges, as a hindered biaryl's is - ST-1.7, by analogy)
    if (endsAnAllene(i)) return false;
    // (read as an axis's, the wedge from a sulfoxide's S to its methyl
    // turned the S over: laid out, the axis was kept and the centre not.
    // A wedge at a pyramid of three is about the pyramid, whether or not
    // that keeps a configuration - no axis's end)
    // (by a Kekule structure's orders - perception/kekule `valenceOrders` - not an aromatic bond as 1.5: a 1-arylphosphole's P,
    //  1 + 1 + 1 so, keeps its lone pair and is a pyramid, where 1.5 + 1.5 + 1 left it none and offered its P-aryl bond as an axis)
    const orders = neighbours[i].reduce((sum, n) => sum + kekuleOrder(bondOf.get(key(i, n))!), 0);
    return !(keepsPyramid(i) || pyramidal(atoms[i].el ?? "C", atoms[i].charge ?? 0, 3, orders, atoms[i].hs));
  };
  /**
   * Whether the groups in the four places beside the bond of `i` and `j`, each in a ring, hold it from turning: a large one at each end; or,
   * between two rings of six, a group of any size but F in three of the four. Round a ring of five a group leans away from the other ring - one bond
   * long and all in the page, two such groups pass each other 2.2 A apart, where two rings of six have them pass at 1.4 (worked out from
   * regular rings) - so there small ones pass, however many. Large: its first atom no flat one, with two atoms or more on it other than H (a
   * phosphino, a silyl, a tert-butyl; not a methyl, a carbonyl, a phenyl). An atom of words is taken for large: what it is, is not known.
   */
  const heldByGroups = (i: number, j: number): boolean => {
    const heavy = (n: number, but: number) => neighbours[n].filter((o) => o !== but && atoms[o].el !== "H");
    const flat = (o: number) =>
      !!atoms[o].faceOn ||
      (["B", "N"].includes(atoms[o].el ?? "C") ? neighbours[o].length + atoms[o].hs < 4 : (atoms[o].el ?? "C") === "C" && neighbours[o].some((k) => kekuleOrder(bondOf.get(key(o, k))!) > 1));
    const large = (o: number, n: number) => ofWords(atoms[o].el) || (!flat(o) && heavy(o, n).length > 1);
    const ends = [[i, j], [j, i]].map(([e, f]) => neighbours[e].filter((n) => n !== f).map((n) => ({ ringed: inRingUnder(e, n, AXIS_RING), five: inRingUnder(e, n, 6), n, on: heavy(n, e) })));
    if (!ends.flat().every((p) => p.ringed)) return false;
    // (the ring's own next atom is among them, a flat one)
    if (ends.every((e) => e.some(({ n, on }) => on.some((o) => large(o, n))))) return true;
    return !ends.flat().some((p) => p.five) && ends.flat().filter((p) => p.on.filter((o) => atoms[o].el !== "F").length > 1).length > 2;
  };
  // (whether the mark from the end `i` of the bond to `j` on that to `n` can be the axis's: on a ring bound face-on, only where `heldByGroups`)
  const ofAxis = (i: number, j: number, n: number) => !(atoms[i].faceOn && atoms[n].faceOn) || (!bondOf.get(key(i, n))!.ofFace && heldByGroups(i, j));
  // (an amide's N-C(=O) bond - an amide's, a carbamate's, a urea's, an imide's: an N bonded to a C that carries =O)
  const isN = (k: number) => atoms[k].el === "N";
  const carbonyl = (k: number) => (atoms[k].el ?? "C") === "C" && neighbours[k].some((n) => atoms[n].el === "O" && kekuleOrder(bondOf.get(key(k, n))!) === 2);
  const amideBond = (a: number, b: number) => (isN(a) && carbonyl(b)) || (isN(b) && carbonyl(a));
  bonds.forEach((bond) => {
    if (bond.order !== 1 || bondOf.get(key(bond.a, bond.b)) !== bond) return;
    const ends: [number, number][] = [
      [bond.a, bond.b],
      [bond.b, bond.a],
    ];
    // (an amide's N-C(=O) bond is drawn flat, its rotamers turning over fast: a wedge at an end of it is most often about the
    //  ring or the cage the N is in - an N-Cbz azacage's, wedged from its N into the cage - and states no axis. A chemist who
    //  means an amide's axis draws a wedge and hashes at its ends, so the axis is read only where both are drawn among the marks
    //  narrow at its two ends, each stating the same sense; one mark alone, or wedges alone, or hashes alone, state none)
    if (amideBond(bond.a, bond.b)) {
      if (inRingUnder(bond.a, bond.b, AXIS_RING)) return;
      const marks = ends.flatMap(([i, j]) =>
        axisEnd(i, j) ? neighbours[i].filter((n) => n !== j && lift(i, n) !== 0).map((n) => ({ end: i, n, up: lift(i, n) as 1 | -1 })) : [],
      );
      if (!marks.some((m) => m.up === 1) || !marks.some((m) => m.up === -1)) return;
      const [i, j] = marks[0].end === bond.a ? ends[0] : ends[1];
      const refs: [number, number] = [Math.min(...neighbours[i].filter((n) => n !== j)), Math.min(...neighbours[j].filter((n) => n !== i))];
      // (each mark read from its own end: the torsion from the far end the same, its sign the same)
      const senses = marks.map((m) =>
        m.end === i
          ? drawnAxisSense((k) => atoms[k], { atoms: [i, j], refs }, m.n, m.up)
          : drawnAxisSense((k) => atoms[k], { atoms: [j, i], refs: [refs[1], refs[0]] }, m.n, m.up),
      );
      const sense = senses[0];
      if (sense && senses.every((s) => s === sense)) axes.push({ atoms: [i, j], refs, sense });
      return;
    }
    for (const [i, j] of ends) {
      const near = neighbours[i].filter((n) => n !== j);
      const far = neighbours[j].filter((n) => n !== i);
      if (!axisEnd(i, j)) continue;
      const lifted = near.find((n) => lift(i, n) !== 0 && ofAxis(i, j, n));
      // (an axis in a ring only where the ring is of seven atoms or more - a 2,2'-bridged biphenyl's, a BINOL phosphoric
      // acid's: in five or six the rings are held all but flat, or turn over fast - fluorene, 9,10-dihydrophenanthrene)
      // (a metal counted as any ring atom: BINAP's chelate ring through its axis is of seven, read; a 2,2'-bipyridine's on a
      // metal, of five, held flat)
      if (lifted == null || inRingUnder(i, j, AXIS_RING)) continue;
      const refs: [number, number] = [Math.min(...near), Math.min(...far)];
      const sense = drawnAxisSense((k) => atoms[k], { atoms: [i, j], refs }, lifted, lift(i, lifted) as 1 | -1);
      if (sense) axes.push({ atoms: [i, j], refs, sense });
      return;
    }
  });

  // an allene's axis and an odd cumulene's cis or trans: each run of
  // cumulated double bonds, end to end, drawn straight through
  const odd: Cumulated[] = [];
  atoms.forEach((_, i) => {
    if (middle(i)) return;
    for (const m of neighbours[i]) {
      if (bondOf.get(key(i, m))!.order !== 2 || !middle(m)) continue;
      const run = runFrom(i, m);
      const j = run[run.length - 1];
      if (j < i) continue;
      const [ti, tj] = [run[1], run[run.length - 2]];
      const near = neighbours[i].filter((n) => n !== ti);
      const far = neighbours[j].filter((n) => n !== tj);
      // (each end with two groups, an H among them at most)
      if (!near.length || !far.length || near.length + (atoms[i].hs ?? 0) !== 2 || far.length + (atoms[j].hs ?? 0) !== 2) continue;
      // a wavy bond at an end: either
      if ([i, j].some((x) => neighbours[x].some((n) => bondOf.get(key(x, n))!.either))) continue;
      if (run.length % 2 === 1) {
        // an allene's (an even number of double bonds): a wedge out of one end
        // to a group of it, the other end's groups in the page, read as a
        // biaryl's axis is - its ends not bonded, the turn the same; wedged at
        // both ends, the two read alike, else none (unreadWhy says why)
        const read = ([e, f, en, fn]: readonly [number, number, number[], number[]]) => {
          const lifted = en.find((n) => lift(e, n) !== 0);
          if (lifted == null) return null;
          const refs: [number, number] = [Math.min(...en), Math.min(...fn)];
          return { atoms: [e, f] as [number, number], refs, sense: drawnAxisSense((k) => atoms[k], { atoms: [e, f], refs }, lifted, lift(e, lifted) as 1 | -1) };
        };
        const [one, two] = [read([i, j, near, far]), read([j, i, far, near])];
        const first = one ?? two;
        // (read from the other end, against the same two groups, an axis turns the same way)
        const agree = !one || !two || one.sense === two.sense;
        if (first && first.sense && agree) axes.push({ atoms: first.atoms, refs: first.refs, sense: first.sense });
        continue;
      }
      // an odd cumulene's (an odd number of double bonds): each end's group
      // off the line through the run, on one side of it or the other, as a
      // double bond's are read
      const along = { x: atoms[j].x - atoms[i].x, y: atoms[j].y - atoms[i].y };
      const side = (r: number, from: number) => {
        const v = { x: atoms[r].x - atoms[from].x, y: atoms[r].y - atoms[from].y };
        const t = along.x * v.y - along.y * v.x;
        return Math.abs(t) < 1e-6 * (ownMath.hypot(along.x, along.y) * ownMath.hypot(v.x, v.y) || 1) ? 0 : Math.sign(t);
      };
      const [ri, rj] = [endRead(i, ti, near), endRead(j, tj, far)];
      if (ri < 0 || rj < 0) continue;
      const [si, sj] = [side(ri, i), side(rj, j)];
      if (si && sj) odd.push({ atoms: [i, j], refs: [ri, rj], cis: si === sj });
    }
  });

  // (none where it sets nothing - an end of two alike groups: perception/symmetry `settingCisTrans`, asked of the molecule as
  //  read, its atoms as identity writes them, every other configuration kept; an allene's axis likewise, a biaryl's as read.
  //  Asked when first wanted: a reader that wants only the centres - the layout's checks of each centre it draws, many times
  //  over - asks nothing of the symmetry)
  let setting: { cisTrans: Map<number, CisTrans>; axes: Axial[]; cumulated: Cumulated[] } | null = null;
  const settled = () => {
    if (setting) return setting;
    const { graph: read, bondAt: unique } = drawnGraph(atoms, bonds, { tetra, cisTrans, axes, cumulated: odd });
    const kept = settingCisTrans(read);
    const set = new Set(unique.filter((_, j) => kept.bonds[j].stereo));
    setting =
      kept === read
        ? { cisTrans, axes, cumulated: odd }
        : {
            cisTrans: new Map([...cisTrans].filter(([k]) => set.has(k))),
            axes: axes.filter((x) => kept.axes!.includes(x)),
            cumulated: odd.filter((x) => kept.cumulated.includes(x)),
          };
    return setting;
  };
  return {
    tetra,
    get axes() {
      return settled().axes;
    },
    get cisTrans() {
      return settled().cisTrans;
    },
    get cumulated() {
      return settled().cumulated;
    },
  };
}

/**
 * A drawing with what is read of it, as the core's graph (`SymmetryInput`): each atom as identity writes it - its element,
 * mass number and unpaired electrons - with its charge and H count, each bond once (the first of a pair drawn twice; none
 * from an atom to itself), and the configurations `read` gives; `bondAt`, each of the graph's bonds' place among `bonds`.
 * What `settingCisTrans` is asked of, by `readStereo` and by a caller that asks it of a cis or trans of its own.
 */
export function drawnGraph(
  atoms: readonly DrawnAtom[],
  bonds: readonly DrawnBond[],
  read: { tetra: ReadonlyMap<number, Tetrahedral>; cisTrans: ReadonlyMap<number, CisTrans>; axes: readonly Axial[]; cumulated: readonly Cumulated[] },
): { graph: SymmetryInput & { cumulated: readonly Cumulated[] }; bondAt: number[] } {
  const seen = new Set<string>();
  const bondAt = bonds.flatMap((b, k) => {
    if (b.a === b.b || seen.has(key(b.a, b.b))) return [];
    seen.add(key(b.a, b.b));
    return [k];
  });
  return {
    graph: {
      atoms: atoms.map((a, i) => ({
        el: writtenEl(a),
        hs: a.hs,
        ...(a.charge ? { charge: a.charge } : {}),
        ...(read.tetra.has(i) ? { tetra: read.tetra.get(i)! } : {}),
      })),
      bonds: bondAt.map((k) => ({ a: bonds[k].a, b: bonds[k].b, order: bonds[k].order, ...(read.cisTrans.has(k) ? { stereo: read.cisTrans.get(k)! } : {}) })),
      axes: read.axes,
      cumulated: read.cumulated,
    },
    bondAt,
  };
}

/** How far a bond in the page is turned, either way, to ask whether what the drawing says of a centre or a double bond stays the same. */
const UNSURE_TURN = (12 * Math.PI) / 180;

const turned = (p: { x: number; y: number }, c: { x: number; y: number }, t: number) => ({
  x: c.x + (p.x - c.x) * ownMath.cos(t) - (p.y - c.y) * ownMath.sin(t),
  y: c.y + (p.x - c.x) * ownMath.sin(t) + (p.y - c.y) * ownMath.cos(t),
});

/**
 * Why the wedges at atom `c` - three bonds or more, an H at most, read as
 * no centre (`readStereo`) - say no configuration, in words that follow
 * "the wedges at C do not say its configuration (...)": a wavy bond at it,
 * saying either; more groups round it than a tetrahedral centre's four; an
 * atom with three bonds that keeps no configuration of its own, where a
 * wedge states none (an amine's N, a plain N-alkyl aziridine's, a B: Meno's
 * rule, lib/chem/lonePairCentres); a centre by its lone pair drawn with
 * two bonds, its H carried (a secondary phosphine's P), its H and its lone
 * pair both left out; two of its bonds in line or on top of each other (a T, ST-1.2.12);
 * or else wedges and hashes that cancel, saying neither way round. At an
 * allene's end: its other end with fewer than two different groups, an end
 * of two alike groups (`settingCisTrans`), or wedges at its two ends that
 * say opposite ways.
 */
export function unreadWhy(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], c: number, fit: CageFitter = () => new Map()): string {
  const read = linesRead(atoms, structureOf(bonds).bonds);
  return read.why.get(c) ?? unreadInSpace(atoms, read.bonds, fit).get(c) ?? unreadWhyOf(atoms, read.bonds, c);
}

/** The centres drawn in space with no wedge that are not read, and why, in words that follow "No R or S:" (`volumeInSpace`). */
function unreadInSpace(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fit: CageFitter): ReadonlyMap<number, string> {
  return atoms.some((a) => a.centre != null && a.z != null) ? readCentres(atoms, bonds, fit).open : new Map();
}

function unreadWhyOf(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], c: number): string {
  const mine = bonds.filter((b) => b.a !== b.b && (b.a === c || b.b === c));
  const around = [...new Set(mine.map((b) => (b.a === c ? b.b : b.a)))];
  const atom = atoms[c];
  if (mine.some((b) => b.either)) return "a wavy bond at it says it is either";
  // (an allene's end: its wedge says how the allene turns - or, wedged at both ends, the two say opposite ways)
  const doubles = (x: number) => bonds.filter((b) => b.order === 2 && (b.a === x || b.b === x));
  const run = doubles(c).map((b) => (b.a === c ? b.b : b.a)).find((m) => doubles(m).length === 2);
  if (run != null) {
    // (its other end with one group - a ketenimine's N: the run has no axis, so the wedge has none to state)
    const path = [c, run];
    while (doubles(path[path.length - 1]).length === 2 && path.length <= atoms.length) {
      const [prev, at] = [path[path.length - 2], path[path.length - 1]];
      const next = doubles(at).map((b) => (b.a === at ? b.b : b.a)).find((x) => x !== prev);
      if (next == null) break;
      path.push(next);
    }
    const end = path[path.length - 1];
    const onEnd = bonds.filter((b) => b.a !== b.b && (b.a === end || b.b === end) && b.a !== path[path.length - 2] && b.b !== path[path.length - 2]).map((b) => (b.a === end ? b.b : b.a));
    const hs = atoms[end].hs + onEnd.filter((n) => atoms[n].el === "H").length;
    // (a ketene's O, with no group; a ketenimine's N, with one; a terminal allene's CH2, with two H: no axis for the wedge to state)
    if (onEnd.length + atoms[end].hs < 2 || hs >= 2) return "the other end of these double bonds does not carry two different groups, so there is no axis for a wedge to state";
    // (an end of two alike groups - 2-methylpenta-2,3-diene's two methyls: the axis, given either way, sets nothing - perception/symmetry
    //  `settingCisTrans`, asked as readStereo asks it, every other configuration as read)
    const near = bonds.filter((b) => b.a !== b.b && (b.a === c || b.b === c) && b.a !== run && b.b !== run).map((b) => (b.a === c ? b.b : b.a));
    if (near.length && onEnd.length) {
      const read = readStereo(atoms, bonds);
      const axis: Axial = { atoms: [c, end], refs: [near[0], onEnd[0]], sense: 1 };
      const { graph } = drawnGraph(atoms, bonds, { ...read, axes: [...read.axes, axis] });
      if (!settingCisTrans(graph).axes!.includes(axis)) return "an end of these double bonds carries two alike groups, so there is no axis for a wedge to state";
    }
    return "the wedges at the allene's two ends say it turns opposite ways, or its groups are in line with it";
  }
  const groups = around.length + atom.hs;
  if (groups > 4) return `it has ${groups} groups round it, more than the four of a tetrahedral centre`;
  if (around.length === 3 && atom.hs === 0 && !lonePairCentres(atoms, bonds)(c)) return "it has three bonds and keeps no configuration of its own, so a wedge at it states none";
  // (no centre where the core's candidates put none - a metal of the d or f block, an N+ with an H: their words)
  const not = notCandidate(candidateGraph(atoms, bonds), { kind: "centre", at: c });
  if (not) return `${not}, so a wedge at it states none`;
  // (a centre by its lone pair, two bonds drawn and its H carried: the two corners left are each other's mirror image, and
  //  which holds the H, which the lone pair, is not drawn)
  if (around.length === 2 && atom.hs === 1 && lonePairCentres(atoms, bonds)(c)) return "its H and its lone pair are both left out, so which way each points is not drawn: draw its H as an atom";
  // (as readStereo has it: a centre drawn with three bonds - its H, or its lone pair, left out)
  const liftOf = (n: number) => {
    const w = mine.find((b) => b.wedge && b.wedge.narrow === c && (b.a === n || b.b === n))?.wedge;
    return w ? (w.stereo === "up" ? 1 : -1) : 0;
  };
  const why =
    around.length === 3 ? threeBondsSayNothing(atom, around.map((n) => atoms[n]), around.map(liftOf)) : around.length === 4 ? fourBondsSayNothing(atom, around.map((n) => atoms[n]), around.map(liftOf)) : null;
  if (why) return why;
  return "they are drawn crossed, saying neither way round";
}

/**
 * What the drawing says of its stereochemistry only by luck, by index: the
 * stereocentres drawn flat with a wedge whose reading changes with one of
 * their bonds in the page turned a little either way, or with every bond
 * in one half of the page (ibogaine's bridgehead, bilobalide's carbon,
 * drawn so); and the double bonds whose cis or trans changes so, a group
 * on one in line with it, or both groups of an end on one side of its line -
 * a butatriene's among them, its end's own bond the one marked. Whoever
 * reads the drawing may take either the other way (docs/LAYOUT-2D-TUNING.md, *A wedge that reads by luck*).
 * A centre with a lone pair for its fourth group - a sulfoxide's S, a
 * phosphine's P (lib/chem/lonePairCentres) - is asked so too: its
 * configuration read as readStereo reads it, from its three groups. A
 * double bond with no cis or trans to show - an end of two alike groups -
 * is none, however it is drawn. And, by atom, the stereocentres drawn in
 * space with no wedge that are not read, `said` why; `fit` as `readStereo`'s.
 */
export function unsureStereo(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fit: CageFitter = () => new Map()): { atoms: number[]; bonds: number[]; said: Map<number, string> } {
  const kept = structureOf(bonds);
  const read = linesRead(atoms, kept.bonds);
  const unsure = unsureStereoOf(atoms, read.bonds);
  // (and a centre a line leaves open, saying why in `lineOpenSaid`'s sentence: `linesRead` - but not one a bold ring bond alone leaves
  //  so, a ring's near edge drawn bold, which is no line out of the centre; a bold bond of a ring of three - to its hetero atom, or any
  //  of a cyclopropane's - is marked, a ring of three having no near edge to be read)
  const open = [...read.why].filter(([c, words]) => (words !== BOLD_RING || read.boldMarked.has(c)) && !unsure.atoms.includes(c));
  // (and a stereocentre drawn in space, shown by its place with no wedge, whose place does not say it - `lineCentres`: a ring's tool shows
  //  every one of its atoms by its place, methylcyclohexane's C1 too, whose configuration would say nothing)
  const unread = [...unreadInSpace(atoms, read.bonds, fit)].filter(([c]) => !unsure.atoms.includes(c) && !open.some(([o]) => o === c));
  const centre = unread.length ? lineCentres(atoms, read.bonds) : () => false;
  const inSpace = unread.filter(([c]) => centre(c));
  return {
    atoms: [...unsure.atoms, ...open.map(([c]) => c), ...inSpace.map(([c]) => c)],
    bonds: unsure.bonds.map(kept.at),
    said: new Map([...open.map(([c, words]): [number, string] => [c, lineOpenSaid(words)]), ...inSpace.map(([c, words]): [number, string] => [c, `No R or S: ${words}.`])]),
  };
}

function unsureStereoOf(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): { atoms: number[]; bonds: number[] } {
  const neighbours: number[][] = atoms.map(() => []);
  const bondOf = new Map<string, DrawnBond>();
  bonds.forEach((b) => {
    if (b.a === b.b || bondOf.has(key(b.a, b.b))) return;
    neighbours[b.a].push(b.b);
    neighbours[b.b].push(b.a);
    bondOf.set(key(b.a, b.b), b);
  });
  const inRingUnder = ringsOfDrawing(atoms, bonds);
  const runs = runsOf({ atoms, bonds });
  const lift = (c: number, n: number) => {
    const w = bondOf.get(key(c, n))?.wedge;
    return w && w.narrow === c ? (w.stereo === "up" ? 1 : -1) : 0;
  };
  // (which atoms of three bonds keep a configuration by their lone pair: Meno's rule, as readStereo asks it - and where the core's
  // candidates put a centre)
  const keepsPyramid = lonePairCentres(atoms, [...bondOf.values()]);
  const candidate = candidateCentres(atoms, [...bondOf.values()]);
  const centres: number[] = [];
  atoms.forEach((atom, c) => {
    const around = neighbours[c];
    const lonePair = atom.hs === 0 && around.length === 3 && keepsPyramid(c);
    if (atom.centre || !candidate(c) || (!lonePair && (atom.hs > 1 || around.length + atom.hs !== 4))) return;
    if (around.some((n) => bondOf.get(key(c, n))!.either)) return;
    if (!around.some((n) => lift(c, n) !== 0)) return;
    // (as readStereo reads it: an H left out a fourth group, a lone pair none - the volume of its three)
    const order = atom.hs ? [...around, -1] : around;
    const lifts = order.map((n) => (n === -1 ? 0 : lift(c, n)));
    const at = (n: number) => (n === -1 ? null : atoms[n]);
    const read = (pts: ({ x: number; y: number } | null)[]) => drawnVolume(atom, pts, lifts);
    const pts = order.map(at);
    const v = read(pts);
    const steady = pts.every((p, i) => !p || lifts[i] !== 0 || [-UNSURE_TURN, UNSURE_TURN].every((t) => read(pts.map((q, j) => (j === i && q ? turned(q, atom, t) : q))) === v));
    const angles = around.map((n) => ownMath.atan2(atoms[n].y - atom.y, atoms[n].x - atom.x)).sort((p, q) => p - q);
    const widest = Math.max(...angles.map((t, k) => (k + 1 < angles.length ? angles[k + 1] : angles[0] + 2 * Math.PI) - t));
    const spread = around.length < 4 || widest < Math.PI - UNSURE_TURN;
    if (!v || !steady || !spread) centres.push(c);
  });
  const groupsAt = (end: number, from: number) => neighbours[end].filter((n) => n !== from);
  const either = (x: number) => neighbours[x].some((n) => bondOf.get(key(x, n))!.either);
  // (whether the end's groups say one side only as they happen to fall, or neither: `endByLuck`)
  const lucky = (end: number, from: number) => {
    const groups = groupsAt(end, from);
    return endByLuck(atoms, end, from, groups, groups.some((n) => inRingUnder(end, n, Infinity)));
  };
  const doubles: number[] = [];
  bonds.forEach((bond, i) => {
    if (bond.order !== 2 || bondOf.get(key(bond.a, bond.b)) !== bond) return;
    const { a, b } = bond;
    // (nor one cumulated with another, which has none: readStereo)
    if (inRingUnder(a, b, OPEN_RING) || either(a) || either(b) || runs.cumulatedAt(a, b) || runs.cumulatedAt(b, a)) return;
    if (groupsAt(a, b).length && groupsAt(b, a).length && (lucky(a, b) || lucky(b, a))) doubles.push(i);
  });
  // (and an odd cumulene's, a butatriene's, whose cis or trans is read at the run's two ends: the mark on the end's own double bond)
  const ended: { bond: number; ends: [number, number]; refs: [number, number] }[] = [];
  for (const { atoms: run, odd } of runs.all) {
    const [i, j] = [run[0], run[run.length - 1]];
    const ends = [[i, run[1]], [j, run[run.length - 2]]] as const;
    // (each end with two groups, an H among them at most: as readStereo reads one)
    if (!odd || ends.some(([end, from]) => !groupsAt(end, from).length || groupsAt(end, from).length + atoms[end].hs !== 2 || either(end))) continue;
    const refs: [number, number] = [groupsAt(i, run[1])[0], groupsAt(j, run[run.length - 2])[0]];
    for (const [end, from] of ends) if (lucky(end, from)) ended.push({ bond: bonds.indexOf(bondOf.get(key(end, from))!), ends: [i, j], refs });
  }
  // (none at a double bond that has no cis or trans to show - an end of two alike groups: perception/symmetry
  //  `settingCisTrans`, asked as readStereo asks it, with the bond given one, every other configuration as read)
  if (!doubles.length && !ended.length) return { atoms: centres, bonds: [] };
  const read = readStereo(atoms, bonds);
  const unit = doubles.filter((i) => {
    const { a, b } = bonds[i];
    const refs: [number, number] = [groupsAt(a, b)[0], groupsAt(b, a)[0]];
    const { graph, bondAt } = drawnGraph(atoms, bonds, { ...read, cisTrans: new Map(read.cisTrans).set(i, { refs, cis: true }) });
    return !!settingCisTrans(graph).bonds[bondAt.indexOf(i)].stereo;
  });
  const run = ended.filter(({ ends, refs }) => {
    const given: Cumulated = { atoms: ends, refs, cis: true };
    const others = read.cumulated.filter((c) => !(c.atoms[0] === ends[0] && c.atoms[1] === ends[1]));
    const { graph } = drawnGraph(atoms, bonds, { ...read, cumulated: [...others, given] });
    return !!settingCisTrans(graph).cumulated?.includes(given);
  });
  return { atoms: centres, bonds: [...unit, ...run.map((r) => r.bond)] };
}

/**
 * A cage drawn in perspective, as the solid it is drawn from: the solid
 * the engine takes it to be (lib/layout/cage), and the map that takes that solid to
 * where its atoms are drawn, their depth as the third coordinate - fitted,
 * as the engine may draw a cage the way textbooks do rather than exactly
 * as it is seen.
 */
export type CageFit = {
  solid: Map<number, Vec3>;
  map: (v: Vec3) => Vec3;
  /** How far the drawing is from the solid so mapped: the mean square of its atoms' misses, depth among them. */
  miss: number;
};

/**
 * What an atom of a cage in perspective is read against: `drawn`, the solid the drawing itself shows (../projection/drawnSolid), which says
 * where the atom's free corners are; `whole`, the structure's solid fitted to the drawing, which a bridgehead whose three bonds are drawn all
 * but in one plane must agree with to be read; and `bonded`, each of the cage's atoms' neighbours in it. No `drawn` where the drawing is no
 * solid's picture: nothing is then read by a group's place.
 *
 * The corners are never the structure's solid's: it is found anew from the structure with every group on it, and with a methyl added it can be
 * a boat where the drawing has a chair - the methyl read at the other place, or another centre of the cage turned.
 */
export type CageRead = { drawn: DrawnSolid | null; whole: CageFit; bonded: ReadonlyMap<number, readonly number[]> };

/** Each cage of `fits` with the solid its drawing shows, one object for all its atoms. */
function withDrawnSolids(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fits: ReadonlyMap<number, CageFit>): Map<number, CageRead> {
  const out = new Map<number, CageRead>();
  for (const whole of new Set(fits.values())) {
    const at = new Map([...whole.solid.keys()].map((i): [number, V3] => [i, [atoms[i].x, atoms[i].y, atoms[i].z!]]));
    const own = bonds.flatMap((b): [number, number][] => (at.has(b.a) && at.has(b.b) ? [[b.a, b.b]] : []));
    const bonded = new Map([...at.keys()].map((i): [number, number[]] => [i, own.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))]));
    const read: CageRead = { drawn: drawnSolid(at, own), whole, bonded };
    for (const i of at.keys()) out.set(i, read);
  }
  return out;
}

/** How a cage's solid is fitted to a drawing, atom by atom (the layout's `cageFits`): the atoms, the bonds, and the centres it holds as read. */
export type CageFitter = (atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], held?: ReadonlyMap<number, Tetrahedral>) => Map<number, CageFit>;

/**
 * `fit` asked of each structure of a drawing - its atoms joined by bonds - on its own, those with no depth not at all: the solid of a cage
 * is found in the order of all it is given (projection/embed), so that asked of two structures at once, one could be read by another solid
 * than it is alone.
 */
function eachOnItsOwn(fit: CageFitter): CageFitter {
  return (atoms, bonds, held = new Map()) => {
    const own = structuresOf(atoms, bonds);
    if (own.length < 2) return fit(atoms, bonds, held);
    const out = new Map<number, CageFit>();
    for (const ids of own) {
      if (!ids.some((i) => atoms[i].z != null)) continue;
      const at = new Map(ids.map((i, k) => [i, k]));
      const inside = (n: number) => at.get(n) ?? -1;
      const found = fit(
        ids.map((i) => atoms[i]),
        bonds.flatMap((b) => (at.has(b.a) ? [{ ...b, a: inside(b.a), b: inside(b.b), ...(b.wedge ? { wedge: { ...b.wedge, narrow: inside(b.wedge.narrow) } } : {}) }] : [])),
        new Map([...held].flatMap(([c, t]) => (at.has(c) ? [[at.get(c)!, { ...t, neighbours: t.neighbours.map(inside) }] as const] : []))),
      );
      // (one fit for all the atoms of a solid, as `fit` gives it)
      const back = new Map<CageFit, CageFit>();
      for (const [k, one] of found) {
        if (!back.has(one)) back.set(one, { ...one, solid: new Map([...one.solid].map(([a, p]) => [ids[a], p])) });
        out.set(ids[k], back.get(one)!);
      }
    }
    return out;
  };
}

/** The structures of a drawing (../facts `pieces`: the atoms its bonds join), each its atoms' indices in their order in the drawing. */
const structuresOf = (atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): number[][] =>
  factsOf({ atoms: atoms.map((a) => ({ el: a.el ?? "C" })), bonds }).pieces.map((piece) => [...piece].sort((p, q) => p - q));

/** The linear part of the affine map that best takes `from` to `to`, or null where `from` is flat. */
export function fitLinear(from: readonly V3[], to: readonly V3[]): ((v: V3) => V3) | null {
  const n = from.length;
  const mean = (ps: readonly V3[]): V3 => [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k], 0) / n) as V3;
  const pf = mean(from);
  const pt = mean(to);
  const P = [0, 1, 2].map(() => [0, 0, 0]);
  const Q = [0, 1, 2].map(() => [0, 0, 0]);
  for (let i = 0; i < n; i++) {
    const p = sub3(from[i], pf);
    const q = sub3(to[i], pt);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        P[r][c] += p[r] * p[c];
        Q[r][c] += q[r] * p[c];
      }
    }
  }
  const d = det3(P[0] as V3, P[1] as V3, P[2] as V3);
  if (Math.abs(d) < 1e-9) return null;
  // P's inverse, by its cofactors (P is symmetric)
  const cof = (r: number, c: number) => {
    const [r1, r2] = [0, 1, 2].filter((k) => k !== r);
    const [c1, c2] = [0, 1, 2].filter((k) => k !== c);
    return ((r + c) % 2 ? -1 : 1) * (P[r1][c1] * P[r2][c2] - P[r1][c2] * P[r2][c1]);
  };
  const inv = [0, 1, 2].map((r) => [0, 1, 2].map((c) => cof(c, r) / d));
  const L = [0, 1, 2].map((r) => [0, 1, 2].map((c) => Q[r][0] * inv[0][c] + Q[r][1] * inv[1][c] + Q[r][2] * inv[2][c]));
  return (v) => [0, 1, 2].map((r) => L[r][0] * v[0] + L[r][1] * v[1] + L[r][2] * v[2]) as V3;
}

/** How far each of four points must at the least be moved for all four to lie in one plane: half the narrowest gap between two parallel planes that hold them, over one of their faces or between two edges across from each other. */
function toFlat([p, q, r, s]: readonly V3[]): number {
  const [pq, pr, ps] = [q, r, s].map((x) => sub3(x, p));
  const [qr, qs, rs] = [sub3(r, q), sub3(s, q), sub3(s, r)];
  const across = [cross3(pq, pr), cross3(pq, ps), cross3(pr, ps), cross3(qr, qs), cross3(pq, rs), cross3(pr, qs), cross3(ps, qr)];
  const widest = Math.max(...across.map((v) => ownMath.hypot(v[0], v[1], v[2])));
  return widest < 1e-12 ? 0 : Math.abs(det3(pq, pr, ps)) / widest / 2;
}

/**
 * The sign of the volume a bridgehead's bonds to `three`, its neighbours in the cage, span where it can only be the one: the bridgehead of a
 * bicycle of three bridges with `SMALL_BICYCLE` atoms between them at most, as norbornane's, points away from the other bridgehead - neither
 * can point in - so `three` lie between the two, and the other, drawn clearly to one side of them, says on which side it is. 0 where it is in
 * no such bicycle, or the other is not clearly to one side (`toFlat`, `steady` at the least), or two such bicycles say otherwise.
 */
function awayFromTheOther(atoms: readonly DrawnAtom[], c: number, three: readonly number[], bonded: ReadonlyMap<number, readonly number[]>, steady: number): number {
  // (each way from one of the three on, by the atom it comes to: the bridges, c left out)
  const bridges = three.map((first) => {
    const to = new Map<number, number[][]>();
    const walk = (bridge: number[]) => {
      for (const n of bonded.get(bridge[bridge.length - 1]) ?? []) {
        if (n === c || three.includes(n) || bridge.includes(n)) continue;
        to.set(n, [...(to.get(n) ?? []), bridge]);
        if (bridge.length < SMALL_BICYCLE - 2) walk([...bridge, n]);
      }
    };
    walk([first]);
    return to;
  });
  const place = (i: number): V3 => [atoms[i].x, atoms[i].y, atoms[i].z!];
  const said = new Set<number>();
  for (const [other, first] of bridges[0]) {
    const [second, third] = [bridges[1].get(other), bridges[2].get(other)];
    const apartFrom = (p: readonly number[], q: readonly number[]) => !p.some((n) => q.includes(n));
    const joined = first.some((p) => second?.some((q) => apartFrom(p, q) && third?.some((r) => p.length + q.length + r.length <= SMALL_BICYCLE && apartFrom(p, r) && apartFrom(q, r))));
    if (!joined) continue;
    const ways = three.map((n) => sub3(place(n), place(other)));
    said.add(toFlat([[0, 0, 0], ...ways]) < steady ? 0 : -Math.sign(det3(ways[0], ways[1], ways[2])));
  }
  return said.size === 1 ? [...said][0] : 0;
}

/** The most atoms of a ring closed over a bond of a drawing with depth whose two ends are asked whether it can join them (`endsNoRingJoins`). */
const JOINS_ASKED = 5;

/**
 * The ends of each ring of three to five that atoms with no depth close over a bond of a ring drawn in space - an epoxide's O drawn by hand on a
 * cage - where the two, as `read` each by the place its bond is at, are such as no such ring can join:
 * - a ring of three, on opposite sides of the ring it is closed on: it is cis there, always, but on a ring of `OPEN_RING` atoms or more,
 *   which can hold a trans one;
 * - any of them, the two ways out more than a quarter turn apart about the bond, as two axial places next to each other are, or two trans ones
 *   of norbornane's C2 and C3: a ring of four cannot turn so far about one of its bonds, nor one of five at a carbon's angles. (Closer than
 *   that, trans as cis, both are compounds: trans-hydrindane.)
 */
function endsNoRingJoins(atoms: readonly DrawnAtom[], neighbours: readonly (readonly number[])[], read: ReadonlyMap<number, Tetrahedral>, fits: ReadonlyMap<number, CageRead>): Set<number> {
  const out = new Set<number>();
  const deep = (i: number) => atoms[i].z != null;
  const inRing = (c: number) => fits.get(c)?.bonded.get(c) ?? neighbours[c].filter(deep);
  const place = (c: number, n: number): V3 => fits.get(c)?.drawn?.solid.get(n) ?? [atoms[n].x, atoms[n].y, atoms[n].z!];
  /** The ring over the bond of `i` and `j`, by its first atom from `i` and its last before `j`. */
  const over = (i: number, j: number): { size: number; first: number; last: number } | null => {
    let ends = neighbours[i].filter((n) => !deep(n)).map((n) => ({ first: n, last: n }));
    for (let size = 3; size <= JOINS_ASKED; size++) {
      const closed = ends.find(({ last }) => neighbours[last].includes(j));
      if (closed) return { size, ...closed };
      ends = ends.flatMap(({ first, last }) => neighbours[last].filter((n) => !deep(n)).map((n) => ({ first, last: n })));
    }
    return null;
  };
  /** Whether the bond of `i` and `j` is in a ring of the drawing in space of fewer than `OPEN_RING` atoms, `p` and `q` their other neighbours in it. */
  const inSmall = (i: number, j: number, p: number, q: number) => {
    let at = new Set([p]);
    for (let size = 3; size < OPEN_RING; size++) {
      if (at.has(q)) return true;
      at = new Set([...at].flatMap((n) => inRing(n).filter((x) => x !== i && x !== j)));
    }
    return false;
  };
  for (const i of read.keys()) {
    if (!deep(i) || inRing(i).length !== 2) continue;
    for (const j of inRing(i)) {
      if (j < i || !read.has(j) || inRing(j).length !== 2) continue;
      const ring = over(i, j);
      if (!ring) continue;
      // (each end's bond to the small ring: which side of the drawn ring it is on, and its way out in space)
      const end = (c: number, other: number, group: number) => {
        const back = inRing(c).find((n) => n !== other)!;
        const t = read.get(c)!;
        const up = sameConfiguration(t, { neighbours: [other, back, group, ...t.neighbours.filter((n) => ![other, back, group].includes(n))], volume: 1 });
        const [u, v] = [other, back].map((n) => unit3(sub3(place(c, n), place(c, c))));
        const way = freeCorners([u, v]).find((w) => det3(u, v, w) > 0 === up) ?? u;
        const along = dot3(way, u);
        return { back, up, across: sub3(way, [along * u[0], along * u[1], along * u[2]]) };
      };
      const [p, q] = [end(i, j, ring.first), end(j, i, ring.last)];
      // (one side seen from the one end and from the other: turned the one way at one, the other way at the other)
      const trans = p.up === q.up;
      if (dot3(p.across, q.across) < 0 || (trans && ring.size === 3 && inSmall(i, j, p.back, q.back))) [i, j].forEach((c) => out.add(c));
    }
  }
  return out;
}

/**
 * The sign of the volume a perspective centre's first three bonds span, or
 * 0 where the drawing does not give enough of it in three dimensions. Bonds
 * to atoms with a depth are known; a wedge stands out of the page, hashes
 * behind it; the rest take the ways the known ones leave free, whichever
 * each is drawn nearer to - the ways the cage's solid leaves free, where
 * the centre is in one, as the drawing shows them. A centre with three
 * bonds into the cage is read from those three alone, the fourth being
 * where they leave it - and where they are drawn all but in one plane, as
 * a textbook's chair can draw a bridgehead, from the cage as a whole, its
 * solid as fitted to the drawing.
 */
function volumeInSpace(
  atoms: readonly DrawnAtom[],
  c: number,
  around: readonly number[],
  lift: (c: number, n: number) => number,
  cage?: CageRead,
  /** Filled, where the centre is read, with the way each of its groups out of the ring (no depth, no wedge) was read to go: for `groupDepths`. */
  chosen?: Map<number, V3>,
  /** Told why, where the centre is not read. */
  unread: (why: string) => void = () => {},
): number {
  const none = (why: string) => (unread(why), 0);
  const at: V3 = [atoms[c].x, atoms[c].y, atoms[c].z!];
  const inCage = (n: number) => (cage ? cage.whole.solid.has(n) : atoms[n].z != null);
  const dirs = new Map<number, V3>();
  const unknown: number[] = [];
  for (const n of around) {
    const p = atoms[n];
    const flat: V3 = [p.x - at[0], p.y - at[1], 0];
    const l = lift(c, n);
    if (inCage(n) && !l) dirs.set(n, sub3([p.x, p.y, p.z!], at));
    else if (l) dirs.set(n, [flat[0], flat[1], l * WEDGE_LIFT * ownMath.hypot(flat[0], flat[1])]);
    else unknown.push(n);
  }
  const caged = around.filter((n) => inCage(n) && !lift(c, n));
  if (caged.length >= 3) {
    // (the volume of three, as the volume of the first three says it: the
    // same, or the other way, by which one is left out)
    const out = around.findIndex((n) => !caged.includes(n));
    const left = around.length === 4 && out >= 0 ? out : 3;
    // (four of them - in no cage's solid, a group is given its atom's own depth -: all four asked, never the first three listed)
    const three = caged.length === 4 ? caged : around.filter((_, k) => k !== left).slice(0, 3);
    const sign = left % 2 === 1 ? 1 : -1;
    const volume = (w: V3[]) => (w.length === 4 ? det3(sub3(w[0], w[3]), sub3(w[1], w[3]), sub3(w[2], w[3])) / 4 : det3(w[0], w[1], w[2]));
    // (a fourth group the three leave where they leave it: away from all three, as they were read)
    const fourth = (ways: V3[]) => {
      const group = unknown.length === 1 ? unknown[0] : null;
      if (chosen && group != null) chosen.set(group, unit3(ways.reduce((s, u) => sub3(s, unit3(u)), [0, 0, 0] as V3)));
    };
    const d = volume(three.map((n) => unit3(dirs.get(n)!)));
    const drawn = Math.abs(d) < 1e-6 ? 0 : Math.sign(d);
    const byDrawing = () => fourth(caged.map((n) => dirs.get(n)!));
    const ways = three.map((n) => dirs.get(n)!);
    const long = ways.reduce((sum, w) => sum + ownMath.hypot(w[0], w[1], w[2]), 0) / ways.length;
    if (!cage || toFlat(ways.length === 4 ? ways : [[0, 0, 0], ...ways]) >= STEADY * long) {
      if (!drawn) return none(FLAT_WHY);
      byDrawing();
      return drawn * sign;
    }
    // (all but in one plane: which way a matter of a hair. In a small bicycle a bridgehead can only point away from the other, wherever that is
    //  drawn; else the cage as a whole must say the same as the drawing does, or the centre is not read)
    const outward = three.length === 3 ? awayFromTheOther(atoms, c, three, cage.bonded, STEADY * long) : 0;
    const { solid, map } = cage.whole;
    const s = solid.get(c)!;
    const f = volume(three.map((n) => unit3(map(sub3(solid.get(n)!, s)))));
    const whole = Math.abs(f) < 1e-6 ? 0 : Math.sign(f);
    const said = outward || (drawn === whole ? drawn : 0);
    if (!said) return none(FLAT_WHY);
    if (said === whole) fourth(caged.map((n) => map(sub3(solid.get(n)!, s))));
    else byDrawing();
    return said * sign;
  }
  // a Newman projection's atom (docs/EDITOR-2D.md, *Drawn in perspective*): its one known bond end-on - the atom behind it, or before it, in the same place on the page - and its groups drawn about it at angles of their own: each leaves it away from that atom, at the angle it is drawn at, as a staggered or an eclipsed projection says
  if (dirs.size === 1 && unknown.length >= 2) {
    const d0 = [...dirs.values()][0];
    if (ownMath.hypot(d0[0], d0[1]) >= END_ON * Math.abs(d0[2])) return none(NOT_SAID_WHY);
    const away = d0[2] > 0 ? -1 : 1;
    const t = ownMath.acos(-1 / 3);
    const angles = unknown.map((n) => ownMath.atan2(atoms[n].y - at[1], atoms[n].x - at[0]));
    // (two groups drawn on one line, or all but, say nothing of which is which)
    for (let i = 0; i < angles.length; i++) for (let j = i + 1; j < angles.length; j++) if (apart(angles[i], angles[j]) < 2 * BETWEEN) return none(NOT_SAID_WHY);
    unknown.forEach((n, i) => dirs.set(n, [ownMath.sin(t) * ownMath.cos(angles[i]), ownMath.sin(t) * ownMath.sin(angles[i]), away * -ownMath.cos(t)]));
    unknown.length = 0;
  }
  if (dirs.size < 2) return none(NOT_SAID_WHY);
  if (unknown.length) {
    let free: V3[];
    if (cage) {
      // the free corners at the centre in the solid the drawing shows, as the drawing has them - and none, nothing read, where it shows no solid
      if (!cage.drawn) return none(NO_SOLID_WHY);
      const { solid, map } = cage.drawn;
      const s = solid.get(c)!;
      const us = around.filter(inCage).map((n) => unit3(sub3(solid.get(n)!, s)));
      if (us.length < 2) return none(NOT_SAID_WHY);
      free = freeCorners(us).map((corner) => map(corner));
      // (both seen in about one direction, as on a ring drawn all but flat: a plain bond says neither, wherever it is led)
      if (free.length === 2 && apart(...(free.map((d) => ownMath.atan2(d[1], d[0])) as [number, number])) < BETWEEN) return none(ONE_WAY_WHY);
    } else if (dirs.size >= 3) {
      free = [unit3([...dirs.values()].reduce((s, u) => sub3(s, unit3(u)), [0, 0, 0] as V3))];
    } else {
      const [u1, u2] = [...dirs.values()].map(unit3);
      const mid = unit3([-(u1[0] + u2[0]), -(u1[1] + u2[1]), -(u1[2] + u2[2])]);
      const across = unit3(cross3(u1, u2));
      const c0 = ownMath.cos(HALF_TETRAHEDRAL);
      const s0 = ownMath.sin(HALF_TETRAHEDRAL);
      free = [1, -1].map((s): V3 => [
        mid[0] * c0 + s * across[0] * s0,
        mid[1] * c0 + s * across[1] * s0,
        mid[2] * c0 + s * across[2] * s0,
      ]);
    }
    // how near a free way is to where a bond is drawn, seen from the front
    const fitTo = (n: number, d: V3) => {
      const p = atoms[n];
      const vx = p.x - at[0];
      const vy = p.y - at[1];
      const lv = ownMath.hypot(vx, vy) || 1;
      const ld = ownMath.hypot(d[0], d[1]);
      return ld < 1e-9 ? 0 : (vx * d[0] + vy * d[1]) / (lv * ld);
    };
    /** How far `m` and `n` are drawn, together, from the first and the second of two free ways, as seen. */
    const turnsTo = (m: number, n: number, [d, e]: V3[]) => [[m, d], [n, e]].reduce((sum, [k, w]) => {
      const { x, y } = atoms[k as number];
      return sum + apart(ownMath.atan2(y - at[1], x - at[0]), ownMath.atan2((w as V3)[1], (w as V3)[0]));
    }, 0);
    if (unknown.length === 1) {
      const [n] = unknown;
      // (drawn half way between its two nearest free ways, as seen, or between two seen close together: neither is said)
      if (free.length >= 2) {
        const within = cage ? BETWEEN_IN_CAGE : BETWEEN;
        const seen = free.filter((d) => ownMath.hypot(d[0], d[1]) > 1e-9).map((d) => ownMath.atan2(d[1], d[0]));
        const group = ownMath.atan2(atoms[n].y - at[1], atoms[n].x - at[0]);
        const near = [...seen].sort((p, q) => apart(group, p) - apart(group, q)).slice(0, 2);
        if (near.length === 2) {
          const mid = ownMath.atan2(ownMath.sin(near[0]) + ownMath.sin(near[1]), ownMath.cos(near[0]) + ownMath.cos(near[1]));
          const between = apart(near[0], near[1]) < Math.PI && apart(group, near[0]) + apart(group, near[1]) <= apart(near[0], near[1]) + 1e-9;
          if (apart(near[0], near[1]) < 2 * within && between) return none(BETWEEN_WHY);
          if (apart(group, mid) < within && apart(near[0], near[1]) > 1e-9) return none(BETWEEN_WHY);
          // (and straight across from the middle, as far from the one as from the other)
          if (apart(group, mid + Math.PI) < within && apart(near[0], near[1]) > 1e-9) return none(BETWEEN_WHY);
        }
      }
      dirs.set(n, free.reduce((best, d) => (fitTo(n, d) > fitTo(n, best) ? d : best)));
    } else if (unknown.length === 2 && free.length === 2) {
      const [m, n] = unknown;
      // (a ring alone: led past the other, or the two of them as far from the one way round as from the other - which is at which is not said)
      if (!cage && Math.abs(turnsTo(m, n, free) - turnsTo(n, m, free)) < 2 * BETWEEN) return none(BETWEEN_WHY);
      const straight = fitTo(m, free[0]) + fitTo(n, free[1]);
      const crossed = fitTo(m, free[1]) + fitTo(n, free[0]);
      dirs.set(m, straight >= crossed ? free[0] : free[1]);
      dirs.set(n, straight >= crossed ? free[1] : free[0]);
    } else {
      return none(NOT_SAID_WHY);
    }
  }
  const [p, q, r] = around.slice(0, 3).map((n) => unit3(dirs.get(n)!));
  const d = det3(p, q, r);
  if (Math.abs(d) < 1e-6) return none(NOT_SAID_WHY);
  if (chosen) for (const n of around) if (!lift(c, n) && !inCage(n)) chosen.set(n, unit3(dirs.get(n)!));
  return Math.sign(d);
}

/**
 * The depth of each group drawn out of a ring in perspective, worked out for where its bond passes behind another (lib/chem/layout2d
 * `brokenBehind`; Brecher 2006, ST-3.1): the way its centre is read to send it (`volumeInSpace`, the very choice that reads the centre - the
 * ring's bonds as drawn, or a bridged system's or a cage's solid fitted to it) says how far before or behind its ring atom it lies: that way's
 * depth, as a part of a bond one long, times the bond's length as drawn. The atoms further out along the same group lie at its first atom's
 * depth: a group is drawn flat, before or behind its ring as its first atom is. None where the ring atom is not read there - a group drawn half
 * way between two places, a wavy bond at it - nor for an atom reached from two atoms with depth, nor where nothing in the drawing has depth.
 * Nothing is kept: the drawing asks again as it is drawn, so a group dragged round has its depth, and its gap, follow it. By atom index.
 */
export function groupDepths(drawnAtoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fit: CageFitter = () => new Map()): Map<number, number> {
  return groupDepthsOf(drawnAtoms, structureOf(bonds).bonds, fit);
}

function groupDepthsOf(drawnAtoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], fit: CageFitter): Map<number, number> {
  const out = new Map<number, number>();
  const deep = (i: number) => drawnAtoms[i].z != null;
  // (no atom with depth that has a group without and two bonds with depth, or one seen end-on as a Newman projection's: nothing to work out,
  //  and nothing read - an engine's cage gives its groups' first atoms depth already)
  const near = drawnAtoms.map((): number[] => []);
  for (const b of bonds) {
    if (b.a === b.b) continue;
    near[b.a].push(b.b);
    near[b.b].push(b.a);
  }
  const endOn = (c: number, n: number) => ownMath.hypot(drawnAtoms[n].x - drawnAtoms[c].x, drawnAtoms[n].y - drawnAtoms[c].y) < END_ON * Math.abs(drawnAtoms[n].z! - drawnAtoms[c].z!);
  const anchors = (c: number) => deep(c) && near[c].some((n) => !deep(n)) && (near[c].filter(deep).length >= 2 || near[c].some((n) => deep(n) && endOn(c, n)));
  if (!drawnAtoms.some((_, c) => anchors(c))) return out;
  const atoms = drawnAtoms;
  // (asked of each structure on its own: one with no such atom has nothing to work out, whatever is beside it)
  const asked = new Set(structuresOf(atoms, bonds).filter((own) => own.some(anchors)).flat());
  const { neighbours, bondOf, lift, fits } = readCentres(atoms, bonds, fit);
  const first = new Map<number, number>();
  const twice = new Set<number>();
  atoms.forEach((atom, c) => {
    if (!deep(c) || !asked.has(c)) return;
    const around = neighbours[c];
    if (around.length > 4 || around.length + atom.hs > 4 || around.some((n) => bondOf.get(key(c, n))!.either)) return;
    const groups = around.filter((n) => !deep(n) && !lift(c, n));
    if (!groups.length) return;
    const chosen = new Map<number, V3>();
    if (!volumeInSpace(atoms, c, around, lift, fits.get(c), chosen)) return;
    for (const n of groups) {
      const way = chosen.get(n);
      if (!way) continue;
      if (first.has(n)) twice.add(n);
      first.set(n, atoms[c].z! + way[2] * ownMath.hypot(atoms[n].x - atom.x, atoms[n].y - atom.y));
    }
  });
  // (an atom bonded to two atoms with depth is between them, not out of either)
  for (const [n] of first) if (twice.has(n) || neighbours[n].filter(deep).length > 1) first.delete(n);
  // each group's further atoms at its first atom's depth; one reached from two groups, neither's
  const from = new Map<number, number>();
  for (const [g] of first) {
    const seen = new Set([g]);
    const queue = [g];
    while (queue.length) {
      const i = queue.shift()!;
      for (const n of neighbours[i]) {
        if (deep(n) || seen.has(n) || first.has(n)) continue;
        seen.add(n);
        queue.push(n);
        if (from.has(n) && from.get(n) !== g) twice.add(n);
        from.set(n, g);
      }
    }
  }
  for (const [g, z] of first) out.set(g, z);
  for (const [n, g] of from) if (!twice.has(n)) out.set(n, first.get(g)!);
  return out;
}

/**
 * Whether two readings of a centre say the same: the same neighbours, in
 * orders an even number of swaps apart with the same volume, or an odd
 * number with the opposite one. Neighbours are matched through `as` where
 * one reading names an atom the other counts as its implicit H (-1).
 */
export function sameConfiguration(
  p: Tetrahedral,
  q: Tetrahedral,
  as: (n: number) => number = (n) => n,
): boolean {
  const a = p.neighbours.map(as);
  const b = q.neighbours.map(as);
  if (a.length !== b.length || a.some((n) => !b.includes(n))) return false;
  // (the parity of the permutation taking one order to the other: geometry's)
  return (parity(a.map((n) => b.indexOf(n))) === 1) === (p.volume === q.volume);
}

/**
 * The drawing's bonds of the structure (perception/graph `ofTheStructure`: a hydrogen bond is none), which every reading here takes in place
 * of the caller's, and `at`, which gives a kept bond's index in the caller's list back - so what is said of bonds is said in its numbering.
 */
function structureOf(bonds: readonly DrawnBond[]): { bonds: readonly DrawnBond[]; at: (i: number) => number } {
  if (bonds.every(ofTheStructure)) return { bonds, at: (i) => i };
  const at: number[] = [];
  bonds.forEach((b, i) => {
    if (ofTheStructure(b)) at.push(i);
  });
  return { bonds: at.map((i) => bonds[i]), at: (i) => at[i] };
}

/**
 * Why each centre a line leaves open is left open (`linesRead`), by the centre's index, in words that follow "the wedges at C do not say
 * its configuration (...)" as `unreadWhy`'s do: the `HASHED_` and `BOLD_` words. Whether the centre is read some other way - from a
 * drawing in perspective, its depth - is the reading's to say (`readStereo`).
 */
export function linesOpen(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): Map<number, string> {
  return linesRead(atoms, structureOf(bonds).bonds).why;
}

/**
 * The end each bond of a drawing states, and how, as it is read (`linesRead`): by the bond's index in the caller's list, a wedge or
 * hashed wedge narrow at the end it is read at - a hashed wedge the wrong way round, or hashes drawn as a line, read at the centre they
 * state. A bond that is no wedge, or a line that states nothing, is left out. (Whether that end is a stereocentre is the reading's to tell.)
 */
export function wedgesRead(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): Map<number, NonNullable<DrawnBond["wedge"]>> {
  const kept = structureOf(bonds);
  const out = new Map<number, NonNullable<DrawnBond["wedge"]>>();
  linesRead(atoms, kept.bonds).bonds.forEach((b, i) => {
    if (b.wedge) out.set(kept.at(i), b.wedge);
  });
  return out;
}

export const HASHED_BETWEEN = "a hashed line between two stereocentres states neither";
export const HASHED_TO_LARGE = "a hashed line to a group of this size does not say which end it belongs to";
export const HASHED_TWO = "two hashed lines at one atom";
export const HASHED_RING = "a hashed line along a ring bond states neither end";
export const BOLD_BETWEEN = "a bold bond between two stereocentres states neither";
export const BOLD_TO_LARGE = "a bold bond to a group of this size does not say which end it belongs to";
export const BOLD_TWO = "two bold bonds at one atom";
export const BOLD_RING = "a bold bond along a ring bond states neither end";

/**
 * What is said at a centre a line leaves open, from `linesRead`'s words for why (the `HASHED_` and `BOLD_` words): one sentence, which a
 * structure read from a figure notes at the centre and the page's mark on it gives.
 */
export function lineOpenSaid(words: string): string {
  return `${words[0].toUpperCase()}${words.slice(1)}: none is read here.`;
}

/**
 * Lines read as the wedges they stand for: hashes drawn as a line, and a hashed wedge drawn the wrong way round, as IUPAC grades them
 * (Brecher 2006, ST-0.3): acceptable, and read as "below" at the centre, only where the line runs from a stereocentre to an end group - an
 * atom with at most one other group not a hydrogen (an H, a halogen, OH, NH2, a methyl, an ethyl, an ethoxy, a CHO) - the centre with no
 * wedge of its own and no other such line. Beside the text, the line is read so too where its other end is no stereocentre whatever its
 * size (`lineCentres`: the core's open places, nothing read) - a trigonal carbon (an isopropenyl's, a vinyl's, an aryl ring's, a
 * carbonyl's), a triply bonded carbon, an amide's or an amine's N, and an atom of four groups two of which are alike (an isopropyl's CH,
 * a tert-butyl's C, a cyclohexyl's C1) - which end the line belongs to is then not in doubt; a stereocentre by its lone pair (a
 * sulfoxide's S) is one as any other. And a bold single bond with no wedge, on the same terms, read as "above" - the solid wedge it
 * stands for (the maintainer, 2026-12-03: a notation in very common use, which ST-0.3 does not accept for drawing a configuration; Meno
 * reads it, and draws a wedge itself). Each such bond comes back as the wedge it states, narrow at the centre: one bold line and one
 * hashed line at a centre are both read, a quaternary centre with one group up and one down. A centre with a wedge narrow at it is read
 * from the wedge, the line not looked at. In every other case the line states nothing, and a centre with no wedge of its own is open,
 * saying why (`why`, by the centre): between two stereocentres; to an allene's end, which end it belongs to not said; or two lines of one
 * kind at it; or along a ring bond - a hashed one a ring's far edge in perspective, no configuration of either
 * end, nor a hashed wedge so. A bold ring bond is the near edge of a ring in perspective (ST-3.3), never a wedge: at a centre with a
 * depth the reading in perspective reads it, and nothing is said here; at one with none it states neither end, and in a ring of five or
 * six it is only bold, no second line at the atom: a bold line to a group there is read as any. The end of a cumulated
 * double bond (an allene's) is no end group: a wedge out of it states the allene's axis. A solid wedge the wrong way round stays unread,
 * as ever. A ring of three is the one ring read (`threeRings`; the maintainer, 2026-12-03): its two bonds to its apex - its hetero atom, or
 * a cyclopropane's carbon - both hashed lines or both bold, each comes back as the wedge it states at the ring's other atom, narrow there
 * (the apex behind it, or in front), after every line to a group: a wedge narrow at that atom, or a line to a group read as one, has the
 * say there; a second line of the kind at it leaves it open in those words; one with a depth is as any ring bond's end; the apex is read
 * only from a wedge narrow at it. A bold bond of a ring of three that states nothing is marked, as a hashed one is (`boldMarked`): there
 * is no near edge there to be read. (A stereocentre here: a centre the core's open places put there with nothing read, `lineCentres` -
 * whatever the drawing states, so a line between two stereocentres states neither however the rest is drawn.)
 */
function linesRead(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): { bonds: readonly DrawnBond[]; why: Map<number, string>; boldMarked: Set<number> } {
  const why = new Map<number, string>();
  const boldMarked = new Set<number>();
  if (!bonds.some((b) => b.hashed || boldLine(b) || b.wedge?.stereo === "down")) return { bonds, why, boldMarked };
  const around: number[][] = atoms.map(() => []);
  for (const b of bonds) {
    if (b.a === b.b) continue;
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const isH = (i: number) => atoms[i].el === "H";
  // (an end of a cumulated double bond - a double bond to an atom with a double bond of its own: an allene's - is no end group)
  const doubled = (i: number) => bonds.filter((b) => b.order === 2 && (b.a === i || b.b === i)).map((b) => (b.a === i ? b.b : b.a));
  const cumulatedEnd = (i: number) => doubled(i).some((m) => doubled(m).length >= 2);
  // (the size of the smallest ring a bond is in, by the shortest other way round from one end to the other; 0, in none)
  const ringOf = (b: DrawnBond) => {
    const far = new Map([[b.a, 1]]);
    for (const [n, size] of far)
      for (const m of around[n]) {
        if ((n === b.a && m === b.b) || far.has(m)) continue;
        if (m === b.b) return size + 1;
        far.set(m, size + 1);
      }
    return 0;
  };
  const ringBond = (b: DrawnBond) => ringOf(b) > 0;
  // (a bold bond of a ring of five or six, at an atom of it with no depth: only bold there, one made in a step, say - no line of the atom's)
  const onlyBold = (b: DrawnBond, i: number) => boldLine(b) && atoms[i].z == null && (ringOf(b) === 5 || ringOf(b) === 6);
  // (the core's one answer for where a stereocentre is - perception/stereo/open, nothing read)
  const centre = lineCentres(atoms, bonds);
  // (its other groups not hydrogens, the bond to `from` aside)
  const others = (i: number, from: number) => around[i].filter((n) => n !== from && !isH(n)).length;
  const endGroup = (i: number, from: number) => others(i, from) <= 1 && !cumulatedEnd(i);
  // (an end the line is read from: an end group, or an atom that is no stereocentre whatever its size - a trigonal or a triply bonded
  //  carbon, an amide's or an amine's N, an isopropyl's CH - so that which end the line belongs to is not in doubt; an allene's end stays none)
  const readFrom = (i: number, from: number) => endGroup(i, from) || (!centre(i) && !cumulatedEnd(i));
  const wedged = (i: number) => bonds.some((b) => b.wedge && b.wedge.narrow === i && (b.a === i || b.b === i));
  const out = [...bonds];
  // (a centre's words, whatever order its bonds are listed in: a line along a ring bond's first - the centre is open either way)
  const say = (c: number, words: string) => {
    if (why.get(c) !== HASHED_RING && why.get(c) !== BOLD_RING) why.set(c, words);
  };
  const KINDS = [
    { is: (b: DrawnBond) => !!b.hashed, stereo: "down" as const, between: HASHED_BETWEEN, large: HASHED_TO_LARGE, two: HASHED_TWO, ring: HASHED_RING },
    { is: boldLine, stereo: "up" as const, between: BOLD_BETWEEN, large: BOLD_TO_LARGE, two: BOLD_TWO, ring: BOLD_RING },
  ];
  const hashedAt = (i: number) => bonds.filter((b) => b.hashed && (b.a === i || b.b === i));
  // (a three-membered ring's bonds from its apex to its carbons, by bond, the apex; those of a pair - both hashed lines, or both bold -
  //  read below, after every line to a group, and at the apex stating nothing)
  const rings3 = threeRings(atoms, bonds);
  const toApex = new Map(rings3.flatMap((r) => r.carbons.map(([, k]) => [k, r.x] as const)));
  const pairBond = new Set(rings3.flatMap((r) => (r.pair ? r.carbons.map(([, k]) => k) : [])));
  const marking = new Set(rings3.flatMap((r) => r.marks.map(([k, c]) => `${k}:${c}`)));
  bonds.forEach((b, k) => {
    // (a hashed wedge the wrong way round: narrow at an end group that is no centre, wide at a centre with no wedge nor hashed line of its own)
    if (b.wedge?.stereo === "down" && !b.hashed) {
      const narrow = b.wedge.narrow;
      const wide = narrow === b.a ? b.b : b.a;
      if (!centre(narrow) && readFrom(narrow, wide) && centre(wide) && !wedged(wide) && !hashedAt(wide).length && !ringBond(b)) out[k] = { ...b, wedge: { narrow: wide, stereo: "down" } };
      return;
    }
    const kind = KINDS.find((x) => x.is(b));
    if (!kind || pairBond.has(k)) return;
    // (at a three-membered ring's apex, its pair's lines are no lines of its own)
    const linesAt = (i: number) => bonds.filter((x, j) => kind.is(x) && (x.a === i || x.b === i) && !(pairBond.has(j) && toApex.get(j) === i) && !onlyBold(x, i));
    const ends = [b.a, b.b].filter((c) => centre(c) && !wedged(c));
    const inRing = ends.length > 0 && ringBond(b);
    for (const c of ends) {
      const far = c === b.a ? b.b : b.a;
      if (inRing) {
        // (a bold ring bond at a centre with a depth: the near edge of a ring in perspective, which that reading reads - nothing said)
        if (kind.stereo === "up" && atoms[c].z != null) continue;
        why.set(c, kind.ring);
        // (a bold bond of a ring of three at a carbon - to the hetero atom, or any of a cyclopropane's: no near edge there to be read,
        //  so marked as a hashed one is)
        if (kind.stereo === "up" && marking.has(`${k}:${c}`)) boldMarked.add(c);
        continue;
      }
      if (linesAt(c).length > 1) {
        say(c, kind.two);
        continue;
      }
      if (readFrom(far, c) && !(centre(far) && !wedged(far) && endGroup(c, far))) {
        out[k] = { ...b, hashed: undefined, bold: undefined, wedge: { narrow: c, stereo: kind.stereo } };
        continue;
      }
      // (else a stereocentre at the far end - by its lone pair too, a sulfoxide's S - the line between two; else an allene's end, which
      //  end the line belongs to not said)
      if (!readFrom(far, c)) say(c, centre(far) ? kind.between : kind.large);
    }
  });
  // (such a bond at a centre a line to a group says: nothing is open there)
  const lineAt = (c: number) => out.some((x, k) => x !== bonds[k] && x.wedge?.narrow === c);
  for (const [c, words] of why) if (words === BOLD_RING && lineAt(c) && !boldMarked.has(c)) why.delete(c);
  // (a three-membered ring's pair, after every line to a group: each carbon a centre read from its bond to the apex - the apex behind
  //  it on a hashed line, in front of it on a bold one - unless a wedge, or a line read as one, has the say there, or it is
  //  open already, a second line of the kind at it; a carbon with a depth as any line along a ring bond is, a hashed one's words said)
  for (const r of rings3) {
    if (!r.pair) continue;
    const kind = KINDS[r.pair === "hashed" ? 0 : 1];
    for (const [c, k] of r.carbons) {
      if (!centre(c) || wedged(c)) continue;
      if (atoms[c].z != null) {
        if (kind.stereo === "down") why.set(c, kind.ring);
        continue;
      }
      if (out.some((x) => x.wedge?.narrow === c && (x.a === c || x.b === c)) || why.has(c)) continue;
      out[k] = { ...bonds[k], hashed: undefined, bold: undefined, wedge: { narrow: c, stereo: kind.stereo } };
    }
  }
  return { bonds: out, why, boldMarked };
}

/** A bold single bond with no wedge and no hashes: a bold line, read as the solid wedge it stands for where `linesRead` reads it. */
const boldLine = (b: DrawnBond): boolean => !!b.bold && b.order === 1 && !b.wedge && !b.hashed && !b.either;

/**
 * The hetero atom a three-membered ring's two lines may run from (`threeRings`): one that is no carbon, no H and no metal - an epoxide's O,
 * an aziridine's N, a thiirane's S, a halonium's Br.
 */
const threeRingHetero = (el: string): boolean => el !== "C" && el !== "H" && !metal.has(el);

/** The look a bond of a three-membered ring's pair has (`threeRings`): a plain hashed line, or a bold line - a wedge, either way, makes none. */
const pairLook = (b: DrawnBond): "hashed" | "bold" | null => (b.order !== 1 || b.wedge || b.either ? null : b.hashed ? "hashed" : boldLine(b) ? "bold" : null);

/** A ring of three, as `threeRings` gives it. */
type ThreeRing = {
  /** Its apex, where it has a pair: the atom the pair's two bonds share. */
  x: number | null;
  /** The other two atoms, each with its bond to the apex (by index in the bonds), where it has a pair. */
  carbons: [number, number][];
  /** The look its pair's two bonds share: the apex behind both carbons (hashed), or in front of both (bold). */
  pair: "hashed" | "bold" | null;
  /** Each bond of it, with the end at which a bold bond there that states nothing is marked (a ring of three has no near edge to be read). */
  marks: [number, number][];
};

/**
 * The drawing's three-membered rings whose two bonds to one atom - the apex - may be read as the wedges they state at the ring's two other
 * atoms, its carbons (`linesRead`), the apex in no other ring of three:
 * - a ring of one hetero atom (`threeRingHetero`) and two carbons: the apex is the hetero atom, and its two bonds a pair where both are
 *   single and drawn alike, both a plain hashed line or both a bold line, and the bond between the carbons single and neither;
 * - a ring of three carbons: the apex is the carbon whose two ring bonds are drawn so, the third ring bond single and neither (the
 *   maintainer, 2026-12-03: a cyclopropane's drawing, common in terpenes, read the same way).
 * Any other ring of three is none.
 */
function threeRings(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): ThreeRing[] {
  const bondAt = new Map<string, number>();
  const around: number[][] = atoms.map(() => []);
  bonds.forEach((b, k) => {
    if (b.a === b.b || bondAt.has(key(b.a, b.b))) return;
    bondAt.set(key(b.a, b.b), k);
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  });
  const triangles: number[][] = [];
  // (each ring of three once: its third atom the highest-numbered)
  for (const k of bondAt.values()) {
    const { a, b } = bonds[k];
    for (const c of around[a]) if (c > Math.max(a, b) && bondAt.has(key(b, c))) triangles.push([a, b, c]);
  }
  const el = (i: number) => atoms[i].el ?? "C";
  const plain = (b: DrawnBond) => b.order === 1 && !b.hashed && !b.bold;
  // (the ring with `x` its apex: a pair where its two bonds share a look and the third bond is plain, `x` in no other ring of three)
  const withApex = (t: number[], x: number): Omit<ThreeRing, "marks"> | null => {
    const [ca, cb] = t.filter((i) => i !== x);
    const toA = bondAt.get(key(x, ca))!;
    const toB = bondAt.get(key(x, cb))!;
    const look = pairLook(bonds[toA]);
    if (!look || pairLook(bonds[toB]) !== look || !plain(bonds[bondAt.get(key(ca, cb))!])) return null;
    if (triangles.filter((u) => u.includes(x)).length > 1) return null;
    return { x, carbons: [[ca, toA], [cb, toB]], pair: look };
  };
  const out: ThreeRing[] = [];
  for (const t of triangles) {
    const hetero = t.filter((i) => el(i) !== "C");
    if (hetero.length === 1 && threeRingHetero(el(hetero[0]))) {
      const x = hetero[0];
      const [ca, cb] = t.filter((i) => i !== x);
      const marks: [number, number][] = [[bondAt.get(key(x, ca))!, ca], [bondAt.get(key(x, cb))!, cb]];
      out.push({ ...(withApex(t, x) ?? { x: null, carbons: [], pair: null }), marks });
    } else if (hetero.length === 0) {
      const marks = t.flatMap((a, i): [number, number][] => {
        const b = t[(i + 1) % 3];
        const k = bondAt.get(key(a, b))!;
        return [[k, a], [k, b]];
      });
      const found = t.map((x) => withApex(t, x)).find((r) => r);
      out.push({ ...(found ?? { x: null, carbons: [], pair: null }), marks });
    }
  }
  return out;
}

/**
 * The bonds of a drawing that are a three-membered ring's pair (`threeRings`), each as its carbon and the ring's apex: read as the wedge it
 * states at its carbon, never a ring's near edge in perspective (projection/depth).
 */
export function threeRingPairs(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): [number, number][] {
  return threeRings(atoms, structureOf(bonds).bonds).flatMap((r) => (r.pair && r.x != null ? r.carbons.map(([c]): [number, number] => [c, r.x!]) : []));
}

/** The smallest ring a drawn axis may be in: seven atoms. */
const AXIS_RING = 7;

/**
 * Whether the bond a-b of a drawing is in a ring of fewer than `n` atoms (perception/facts `inRingSmallerThan`): the rings of every drawn
 * bond, as the reader takes them, a metal's too; false for a bond in no ring.
 */
function ringsOfDrawing(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): (a: number, b: number, n: number) => boolean {
  const facts = factsOf({ atoms: atoms.map((x) => ({ el: x.el ?? "C" })), bonds: bonds.map(({ a, b, order }) => ({ a, b, order })) });
  return (a, b, n) => facts.inRingSmallerThan(facts.bondBetween(a, b), n);
}

