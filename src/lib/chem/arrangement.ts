/**
 * Which of a metal's four or six donors are across from each other
 * (lib/layout/perceive `Arranged`), read from a drawing or from places in 3D:
 * one reading for Clean-up, which keeps a drawing's pairs across, and for
 * identity, which tells cisplatin from transplatin by them - and the same of
 * a main-group atom's six bonds (`arrangedCentre`: cis- and trans-SF4Cl2),
 * whose bonded atoms are called donors here too.
 *
 * In a drawing (Brecher 2006, ST-2.6 and ST-2.11) the pairing is the one
 * nearest straight lines through the metal, however far from straight the
 * drawing is - a transplatin put down with its N-Pt-N at 145 degrees is
 * trans still - and none where another pairing is about as near
 * (`DRAWN_TIE`): the drawing does not say it.
 *
 * In 3D two donors are across where the angle at the metal between them is
 * at least `ACROSS_FOUR` (four donors) or `ACROSS_SIX` (six) degrees and no
 * other donor is within `ACROSS_MARGIN` of that angle; a value only where
 * every donor has such a partner. A flattened tetrahedron, a trigonal prism
 * and a place half-way between two arrangements have none.
 */
import { identityKey, type IdentityAtom, type IdentityInput } from "./identity";
import { AROMATIC_BOND, kekuleOrders } from "./kekulize";
import { isMetal, type Arranged } from "../layout/perceive";
import { lonePairsIn3d } from "./lonePairsIn3d";
import { acrossOfFive, cornersOf, standingOf, type Direction } from "./donorShape";
import { allylSides } from "./perception/allylEnds";
import { arrangedCentre, cagesCorner, shapedCentre } from "./perception/elements";
import { fiveEndsAlike } from "./perception/fold";
import type { Polyhedral } from "./perception/polyhedral";
import { cisAt, senseAt } from "./perception/stereo/from3d";
import * as ownMath from "../ownMath";

// (whether an atom is a centre whose arrangement says which compound it is: the core's one test, under the name its importers use)
export { arrangedCentre };

/** How near, in degrees, the next pairing's pairs may each come to the straightest's before a drawing says neither (`pairingDrawn`). */
export const DRAWN_TIE = 20;
/**
 * How near, in degrees, two donors must be drawn to a straight line through the metal to stand plainly across: a line of the
 * earlier picture (`earlierPicture`), as Clean-up's layout reads its own lines (ui chem/engineLayout `oppositesKept`).
 */
export const ACROSS_DRAWN = 30;
/** Whether two donors `off` radians off a straight line stand plainly across: less than ACROSS_DRAWN - one at it exactly, as the earlier picture's two side by side lie from the corners across from them, does not. */
const acrossDrawn = (off: number) => off < (ACROSS_DRAWN * Math.PI) / 180 - 1e-6;
/**
 * Whether a pair of a pairing drawn (`pairingDrawn`) says its two are across: less than a right angle off straight, as Clean-up
 * reads it (ui chem/engineLayout `oppositesKept`: a transplatin put down bent is trans still). Two of six drawn a right angle or
 * more off straight - side by side - say they are not (found in the chemistry check).
 */
export function pairsDrawnAcross(angle: readonly number[], partner: readonly number[]): boolean {
  const off = (i: number, j: number) => Math.abs(Math.PI - Math.abs(ownMath.atan2(ownMath.sin(angle[i] - angle[j]), ownMath.cos(angle[i] - angle[j]))));
  return partner.every((j, i) => off(i, j) < Math.PI / 2);
}
/** The least angle at the metal, in degrees, between two of four donors across in 3D: lower would take a flattened tetrahedron's (found in the chemistry check). */
export const ACROSS_FOUR = 150;
/** The least angle at the metal, in degrees, between two of six donors across in 3D: a terpyridine's outer donors are held short of 180 (found in the chemistry check). */
export const ACROSS_SIX = 135;
/** How far, in degrees, every other donor must stay from a donor's partner's angle in 3D: a trigonal prism's donors each have two at about 136 (found in the chemistry check). */
export const ACROSS_MARGIN = 15;

/**
 * The drawing's pairing of donors at the angles `angle` (radians, round
 * the metal, in the donors' order): each donor's partner by its index, in
 * the pairing whose straightest pair is straightest - then its next, and
 * with six its last - or null where the next pairing is, pair by pair,
 * within `DRAWN_TIE` degrees of it. Four or six donors.
 */
export function pairingDrawn(angle: readonly number[]): number[] | null {
  const off = (i: number, j: number) => Math.abs(Math.PI - Math.abs(ownMath.atan2(ownMath.sin(angle[i] - angle[j]), ownMath.cos(angle[i] - angle[j]))));
  const all: { partner: number[]; offs: number[] }[] = [];
  const pair = (left: number[], partner: number[], offs: number[]) => {
    if (!left.length) return void all.push({ partner: [...partner], offs: [...offs].sort((p, q) => p - q) });
    const [i, ...rest] = left;
    for (const j of rest) {
      partner[i] = j;
      partner[j] = i;
      pair(
        rest.filter((k) => k !== j),
        partner,
        [...offs, off(i, j)],
      );
    }
  };
  pair(
    angle.map((_, i) => i),
    angle.map(() => -1),
    [],
  );
  const before = (p: number[], q: number[]) => {
    for (let k = 0; k < p.length; k++) if (p[k] !== q[k]) return p[k] - q[k];
    return 0;
  };
  all.sort((p, q) => before(p.offs, q.offs));
  const told = all[0].offs.some((v, k) => all[1].offs[k] - v > (DRAWN_TIE * Math.PI) / 180);
  return told ? all[0].partner : null;
}

/**
 * Six donors at `angle` (radians, round the metal) drawn as Meno's layout drew a six-donor metal before its three lines: four as an
 * X - two lines across, each within ACROSS_DRAWN of straight - and two side by side, less than a right angle apart. Read as
 * drawn so: one of the two lines truly across, the other's two ends each across one of the two side by side. Each such way
 * (`partner`, as `pairingDrawn` gives one): which line is across, and which end goes with which. None for any other drawing.
 */
export function earlierPicture(angle: readonly number[]): number[][] | null {
  if (angle.length !== 6) return null;
  const off = (i: number, j: number) => Math.abs(Math.PI - Math.abs(ownMath.atan2(ownMath.sin(angle[i] - angle[j]), ownMath.cos(angle[i] - angle[j]))));
  const straight: [number, number][] = [];
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if (acrossDrawn(off(i, j))) straight.push([i, j]);
  // (two lines, apart, and the two left side by side)
  if (straight.length !== 2 || straight[0].some((i) => straight[1].includes(i))) return null;
  const side = [0, 1, 2, 3, 4, 5].filter((i) => !straight.flat().includes(i));
  if (Math.PI - off(side[0], side[1]) >= Math.PI / 2) return null;
  const ways: number[][] = [];
  for (const [across, other] of [straight, [...straight].reverse()]) {
    for (const [s0, s1] of [side, [...side].reverse()]) {
      const partner = angle.map(() => -1);
      const join = (p: number, q: number) => ((partner[p] = q), (partner[q] = p));
      join(across[0], across[1]);
      join(other[0], s0);
      join(other[1], s1);
      ways.push(partner);
    }
  }
  return ways;
}

/**
 * The pairing of four or six donors at places `donors` ([x, y, z] each)
 * round a metal at `metal`, read in 3D: each donor's partner by its index,
 * or null where the places give none (above). A donor at the metal's own
 * place, or placed nowhere, gives none.
 */
export function pairingIn3d(metal: readonly number[], donors: readonly (readonly number[])[]): number[] | null {
  const n = donors.length;
  if (n !== 4 && n !== 6) return null;
  const v = donors.map((d) => d.map((x, k) => x - metal[k]));
  if (v.some((p) => p.some((x) => !Number.isFinite(x)) || ownMath.hypotOf(p) === 0)) return null;
  const angle = (i: number, j: number) => {
    const cos = (v[i][0] * v[j][0] + v[i][1] * v[j][1] + v[i][2] * v[j][2]) / (ownMath.hypotOf(v[i]) * ownMath.hypotOf(v[j]));
    return (ownMath.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  };
  const least = n === 4 ? ACROSS_FOUR : ACROSS_SIX;
  const partner = v.map((_, i) => {
    const others = v.map((_, j) => j).filter((j) => j !== i);
    const widest = others.reduce((p, q) => (angle(i, q) > angle(i, p) ? q : p));
    const a = angle(i, widest);
    if (a < least || others.some((j) => j !== widest && angle(i, j) > a - ACROSS_MARGIN)) return -1;
    return widest;
  });
  return partner.every((j, i) => j >= 0 && partner[j] === i) ? partner : null;
}

/** A pairing (each donor's partner by its index) as the pairs of `donors`' atoms, each lower first. */
export function pairsOf(donors: readonly number[], partner: readonly number[]): [number, number][] {
  return partner.flatMap((j, i) => (i < j ? [[Math.min(donors[i], donors[j]), Math.max(donors[i], donors[j])] as [number, number]] : []));
}

/** An atom and a bond of a molecule in 3D, as lib/chem/lonePairsIn3d reads them. */
type AtomIn3d = { el: string; charge?: number; isotope?: number };
type BondIn3d = { a1: number; a2: number; order: number };

/**
 * Which of each metal's four or six donors, or of a main-group atom's six
 * bonds (`arrangedCentre`), are across from each other in a molecule in 3D
 * (`pairingIn3d`), by atom number from 0: the centres whose places give a
 * pairing. One whose places give none - a tetrahedral metal, a trigonal
 * prism - is not among them. A hydrogen on it is a donor as any other.
 */
export function arrangementsIn3d(atoms: readonly AtomIn3d[], bonds: readonly BondIn3d[], xyz: readonly number[]): Arranged[] {
  const around = aroundOf(atoms.length, bonds);
  const at = (i: number) => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
  return atoms.flatMap((a, m): Arranged[] => {
    const donors = around[m];
    if (!arrangedCentre(a.el, donors.length) || (!isMetal(a.el) && cagesCorner(donors, (i) => around[i]))) return [];
    const partner = pairingIn3d(at(m), donors.map(at));
    return partner ? [{ metal: m, pairs: pairsOf(donors, partner) }] : [];
  });
}

/**
 * How the donors of each centre of five or six (`shapedCentre`) stand in a molecule in 3D, by the corners of its shape
 * (./perception/polyhedral) - places always say the hand: six by which are across (`arrangements`, `arrangementsIn3d`'s), five by the one
 * ideal shape they are nearest (./donorShape). `unread`: the centres whose places are of no shape held, or half-way between two. A
 * centre with two donors bonded to each other, a ligand side on, is in neither: its places are not told apart.
 */
export function shapedIn3d(atoms: readonly AtomIn3d[], bonds: readonly BondIn3d[], xyz: readonly number[], arrangements: readonly Arranged[]): { shaped: Polyhedral[]; unread: number[] } {
  const around = aroundOf(atoms.length, bonds);
  const at = (i: number) => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
  const shaped: Polyhedral[] = [];
  const unread: number[] = [];
  atoms.forEach((a, m) => {
    const donors = around[m];
    if (!shapedCentre(a.el, donors.length) || donors.some((d) => around[d].some((x) => donors.includes(x)))) return;
    const place = (d: number) => donors.indexOf(d);
    const across = donors.length === 6 ? arrangements.find((x) => x.metal === m)?.pairs.map(([p, q]) => [place(p), place(q)] as const) : null;
    const five = donors.length === 5 ? standingOf(at(m), donors.map((d) => ({ at: at(d), id: d })), () => false) : null;
    const pairs = across ?? (five && acrossOfFive(five));
    const ways = donors.map((d): Direction => {
      const v = at(d).map((x, k) => x - at(m)[k]);
      return v.map((x) => x / ownMath.hypotOf(v)) as unknown as Direction;
    });
    const corners = pairs && cornersOf(ways, pairs);
    if (corners) shaped.push({ metal: m, shape: corners.shape, sites: corners.sites.map((i) => donors[i]) });
    else unread.push(m);
  });
  return { shaped, unread };
}

/**
 * The same for two molecules in 3D exactly when their constitution and
 * their metals' donors across (`arrangementsIn3d`) are, and how the donors
 * of a centre of five or six stand (`shapedIn3d`: the two hands of an
 * octahedron, the axial and equatorial places of a bipyramid), with the
 * configurations of their ligands where those are (`configurationsIn3d`)
 * and the side of each group on an allyl's end (./perception/allylEnds),
 * whatever order their atoms are in: lib/chem/identity's key of the
 * molecule with those pairs and those configurations, a metal whose places give none filled
 * in where every pairing would write it the same (NiCl4 2- tetrahedral and
 * planar), and left open where they would not - and, a centre of five or six,
 * said not to be read there, so that it is the same as none that is read.
 * None for a molecule with no such centre: no metal of four, five or six
 * donors, and no main-group atom of five or six bonds but those one compound
 * however they lie (`fiveEndsAlike`).
 */
export function arrangementKey(atoms: readonly AtomIn3d[], bonds: readonly BondIn3d[], xyz: readonly number[]): string | null {
  const read = arrangedInput(atoms, bonds, xyz);
  if (!read) return null;
  const { input, key } = read;
  // (a centre not read: said so where another arrangement of its donors is another compound)
  const says = read.unread.filter((m) => unreadDecides(input, key, m, read.around[m]));
  return says.length ? `${key}|not read at ${says.map((m) => atoms[m].el).sort().join(", ")}` : key;
}

/** Whether how the donors `sites` of a centre of five or six whose places do not show it stand decides which compound it is: any arrangement stated there is written in the key. */
const unreadDecides = (input: IdentityInput, key: string, m: number, sites: readonly number[]): boolean =>
  identityKey({ ...input, shaped: [...(input.shaped ?? []), { metal: m, shape: sites.length === 6 ? "OC-6" : "TBPY-5", sites }] }) !== key;

/**
 * The centres of `arrangementKey` at which another arrangement of the same donors is another compound, by atom number from 0 - cisplatin's
 * Pt, not PtCl4 2-'s, and not one a chelate leaves one way: those whose arrangement, left out, identity does not fill in as it is. What a
 * key that says nothing of a metal's arrangement leaves out of which stereoisomer a molecule is.
 */
export function arrangementDecides(atoms: readonly AtomIn3d[], bonds: readonly BondIn3d[], xyz: readonly number[]): number[] {
  const read = arrangedInput(atoms, bonds, xyz);
  if (!read) return [];
  const { input, key } = read;
  const without = (m: number): IdentityInput => ({ ...input, arrangements: input.arrangements?.filter((x) => x.metal !== m), shaped: input.shaped?.filter((x) => x.metal !== m) });
  const given = new Set([...(input.arrangements ?? []), ...(input.shaped ?? [])].map((x) => x.metal));
  return [...[...given].filter((m) => identityKey(without(m)) !== key), ...read.unread.filter((m) => unreadDecides(input, key, m, read.around[m]))].sort((p, q) => p - q);
}

/** What `arrangementKey` is made of, and it as far as its places are read; `unread` as `shapedIn3d` gives it. None for a molecule with no such centre. */
function arrangedInput(atoms: readonly AtomIn3d[], bonds: readonly BondIn3d[], xyz: readonly number[]): { input: IdentityInput; key: string; unread: number[]; around: readonly number[][] } | null {
  const around = aroundOf(atoms.length, bonds);
  const near = (i: number) => around[i];
  if (!atoms.some((a, m) => (arrangedCentre(a.el, around[m].length) || shapedCentre(a.el, around[m].length)) && (isMetal(a.el) || !(cagesCorner(around[m], near) || fiveEndsAlike(atoms, near, m))))) return null;
  const arrangements = arrangementsIn3d(atoms, bonds, xyz);
  // (bonds marked aromatic written out as a Kekulé structure first, as lib/chem/lonePairsIn3d does: identity takes the
  //  aromatic form of any one)
  const written = bonds.some((b) => b.order === AROMATIC_BOND) ? kekuleOrders(atoms.map((a) => ({ el: a.el, hs: 0, ...(a.charge ? { charge: a.charge } : {}) })), bonds) : bonds.map((b) => b.order);
  // (and the configurations of its ligands as the places give them, in the same key: which ligand is across which donor and
  //  the hand of each are one fact - PtCl(L)3 with two L of one hand and one of the other, the odd one across Cl or not, is two
  //  compounds, which a key of the pairs beside a key of the hands would make one)
  const { tetra, sides } = configurationsIn3d(atoms, bonds, xyz, around, written);
  const { shaped, unread } = shapedIn3d(atoms, bonds, xyz, arrangements);
  // (a group on the end of an allyl on a metal: syn or anti, two compounds)
  const ends = allylSides({ atoms, bonds: bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: written[k] })) }, (i) => ({ x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] }));
  const input: IdentityInput = {
    atoms: atoms.map((a, i): IdentityAtom => ({ el: a.el, hs: 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(tetra.has(i) ? { tetra: tetra.get(i)! } : {}) })),
    bonds: bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: written[k], ...(sides.has(k) ? { stereo: sides.get(k)! } : {}), ...(ends.has(k) ? { allyl: ends.get(k)! } : {}) })),
    ...(arrangements.length ? { arrangements } : {}),
    ...(shaped.length ? { shaped } : {}),
  };
  return { input, key: identityKey(input), unread, around };
}

/**
 * The configurations a molecule's places in 3D give besides its metals' pairs, as identity takes them: each centre of four
 * bonds that is no metal and has no two bonds across (`ACROSS_FOUR`: a square-planar XeF2Cl2 has no hand), by the sign of the
 * volume its first three neighbours span; each centre of three bonds and a lone pair the rule keeps (lib/chem/lonePairsIn3d: a
 * sulfoxide's S); and each double bond's cis or trans, by its first neighbour at each end. One flat - a volume or a side of
 * none - is left out. Identity's own fill sets aside every one that sets nothing (a CH2, a ring's double bond).
 */
function configurationsIn3d(
  atoms: readonly AtomIn3d[],
  bonds: readonly BondIn3d[],
  xyz: readonly number[],
  around: readonly number[][],
  written: readonly number[],
): { tetra: Map<number, { neighbours: number[]; volume: 1 | -1 }>; sides: Map<number, { refs: [number, number]; cis: boolean }> } {
  const at = (i: number) => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
  const placed = (i: number) => at(i).every(Number.isFinite);
  const tetra = new Map<number, { neighbours: number[]; volume: 1 | -1 }>();
  atoms.forEach((a, c) => {
    const nb = around[c];
    if (isMetal(a.el) || nb.length !== 4 || !placed(c) || nb.some((d) => !placed(d))) return;
    const v = nb.map((d) => at(d).map((x, k) => x - at(c)[k]));
    const wide = v.some((p, i) => v.some((q, j) => j > i && angleOf(p, q) >= ACROSS_FOUR));
    const volume = wide ? 0 : senseAt([0, 0, 0], v);
    if (volume) tetra.set(c, { neighbours: [...nb], volume });
  });
  const three = atoms.flatMap((_, c) => (around[c].length === 3 ? [c] : []));
  for (const [c, t] of lonePairsIn3d(atoms, bonds, xyz, three).read) tetra.set(c, t);
  const sides = new Map<number, { refs: [number, number]; cis: boolean }>();
  bonds.forEach((b, k) => {
    if (written[k] !== 2) return;
    const p = around[b.a1].find((d) => d !== b.a2);
    const q = around[b.a2].find((d) => d !== b.a1);
    if (p == null || q == null || ![b.a1, b.a2, p, q].every(placed)) return;
    const cis = cisAt(at(b.a1), at(b.a2), at(p), at(q));
    if (cis != null) sides.set(k, { refs: [p, q], cis });
  });
  return { tetra, sides };
}

/** The angle between two bonds from one atom, in degrees. */
function angleOf(p: readonly number[], q: readonly number[]): number {
  const cos = (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (ownMath.hypotOf(p) * ownMath.hypotOf(q));
  return (ownMath.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

function aroundOf(n: number, bonds: readonly BondIn3d[]): number[][] {
  const around: number[][] = Array.from({ length: n }, () => []);
  for (const b of bonds) {
    if (b.a1 === b.a2 || !around[b.a1] || !around[b.a2]) continue;
    around[b.a1].push(b.a2);
    around[b.a2].push(b.a1);
  }
  return around;
}
