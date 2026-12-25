/**
 * A macrocycle read by its class, and its outlines found from what its atoms want (`outline.ts`; docs/LAYOUT-2D.md, *Macrocycles*):
 * a cyclic peptide or depsipeptide, a crown, a macrolide, or none of those. A cyclic peptide is drawn from its class's outlines:
 *
 * - its side chains, and every other group on its ring, stand outside it (Brecher 2008, GR-3.3.2 and GR-4.2.7: as many substituents
 *   outside as can be; the side chains always);
 * - its C=O follow the shape, with a slight tie-break for pointing out, which the shape's own symmetry outranks;
 * - its amides lie along a zigzag where they can;
 * - a ring fused on a side keeps both its atoms pointing out, and a double bond given cis or trans is drawn so;
 * - an odd ring is closed bending at four atoms, a proline's first (`oddOutlines`); one of fifteen atoms or more with no two corners
 *   side by side pointing in, where its groups leave it that, and of those rings the ones with the fewest C=O pointing in.
 *
 * A crown is drawn from its class's outline too: every O, N and S pointing into the ring and the ring the same at each of its units,
 * read by those atoms alone - on the lattice where a unit turns a sixth of the ring or a third or half (18-crown-6), evened round off
 * it where not (12-crown-4, 15-crown-5) - and stood on a mirror line (`ringStood`). A bare ring of twelve or fourteen carbons takes the
 * preferred outline for its size (`bareOutline`).
 *
 * Any other ring keeps the shapes it has (`macrocycleShapes`).
 * An odd macrolide with no other ring on two of its atoms is offered outlines of its own beside them, its groups out (`oddMacrolideOutlines`).
 */
import { type Point } from "./geometry";
import type { RingDouble } from "./macrocycle";
import { evenedOutline, latticeOutlines, oddOutlines, openedAtFour, outlinesOpenedTwice, pocketed, rerank, rotationOrder, symmetricOutlines, turnsOutline, type Outline, type OutlineCosts, type OutlineTerms } from "./outline";
import { groupsCost, O_TO_RING } from "./carbonylsOut";
import { isMetal, type Molecule } from "./perceive";
import { sharesThreeAtoms } from "../chem/perception/rings";
import { atomClasses, ringKey, ringRank } from "./ranks";
import * as ownMath from "../ownMath";

export type RingClass = "peptide" | "crown" | "macrolide" | "other";

/**
 * How many outlines a peptide ring is offered in, each grown by the engine and the drawing that reads best kept. Three: one alone
 * leaves gramicidin S, polymyxin B1 and daptomycin a worse drawing (each takes its second or third outline). An odd macrolide is
 * offered as many at most, beside the shapes it has (`oddMacrolideOutlines`).
 */
const OFFERED = 3;

/** What a peptide C=O pointing into its ring costs: at most a slight tie-break, the shape's own symmetry before it (`rerank`). */
const CO_OUT = 0.05;

/** What it costs while an odd ring without a dent is looked for (`OutlineTerms.pairOut`), its C=O pointing out: near an amide's zigzag, 0.5. */
const CO_OUT_FIRST = 0.4;

/** The smallest odd ring of a cyclic peptide drawn without a dent: inside a smaller one the N-H's then pointing in face each other. */
const PAIR_OUT_LEAST = 15;

/** What an alpha carbon's side chain costs pointing into its ring, more than its atoms: a side chain always stands outside. */
const SIDE_CHAIN = 6;

/** The most heavy atoms a group is counted by, pointing in. */
const GROUP_MOST = 12;

/** Weight of two groups pointing out coming near each other (`crowding`). */
const CROWD = 1;

/** Two groups count in `crowding` only where one of them is a long side chain, this many heavy atoms or more (ciclosporin's MeBmt; not two isopropyls). */
const CROWD_LEAST = 4;

/** A broken wish that is never traded: a double bond's cis or trans, a ring fused on a side pointing in. */
const HELD = 1000;

/** What a crown's O (N, S) costs pointing out of its ring: more than a ring's atoms all pointing as the area would have them. */
const HETERO_OUT = 2;

/** The preferred outline of a bare ring of twelve and of fourteen (`bareOutline`): one unit's turns, true a corner pointing out. */
const PREFERRED: Readonly<Record<number, readonly boolean[]>> = {
  // (three lobes, each three corners out and one in between)
  12: [true, true, true, false],
  // (two halves, each two corners out, one in, two out, one in, one out: a cross stood upright)
  14: [true, true, false, true, true, false, true],
};

const bondOrder = (mol: Molecule, a: number, b: number) => mol.bonds[mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`)!]?.order ?? 0;

const hetero = (el: string) => el === "O" || el === "N" || el === "S";

/** Whether ring atom `a` carries a C=O (C=S) off the ring, its O (S) on nothing else. */
function carbonylOut(mol: Molecule, ring: readonly number[], a: number): boolean {
  return mol.neighbours[a].some((b) => !ring.includes(b) && bondOrder(mol, a, b) === 2 && mol.neighbours[b].length === 1 && (mol.el[b] === "O" || mol.el[b] === "S"));
}

/** Whether ring atom `c` is a carbonyl carbon: a C with a double-bonded O off the ring. */
function carbonyl(mol: Molecule, ring: readonly number[], c: number): boolean {
  return mol.el[c] === "C" && mol.neighbours[c].some((o) => !ring.includes(o) && mol.el[o] === "O" && bondOrder(mol, c, o) === 2);
}

/**
 * The class of a ring of nine or more, in this order:
 * - a peptide: three residues or more with both their alpha carbon and their C=O carbon on it (a depsipeptide, a lactone too, is a
 *   peptide first);
 * - a crown: three O, N or S or more on it, each bare and three ring bonds or more from the next, and no double bond off it to an atom
 *   on no ring;
 * - a macrolide: a lactone in it (a ring O beside a ring C=O);
 * - any other.
 *
 * `across`: the atoms of a bridge across the ring's inside (`acrossOf`), counted as the ring's own, not as groups on it - cryptand
 * [2.2.2]'s N, each with a third chain to the other, are bare.
 */
export function ringClass(mol: Molecule, ring: readonly number[], across: readonly number[] = []): RingClass {
  const inRing = new Set(ring);
  const residues = [...mol.residues.values()].filter((r) => inRing.has(r.alpha) && inRing.has(r.carbonyl));
  if (residues.length >= 3) return "peptide";
  const n = ring.length;
  const own = new Set([...ring, ...across]);
  const at = ring.map((a, i) => (hetero(mol.el[a]) ? i : -1)).filter((i) => i >= 0);
  const bare = (a: number) => mol.neighbours[a].every((b) => own.has(b) || mol.el[b] === "H" || isMetal(mol.el[b]));
  // (a double bond out of the ring to an atom on no ring: a C=O, a =CH2 - not a fused benzene's)
  const exoDouble = ring.some((a) => mol.neighbours[a].some((b) => !own.has(b) && !mol.ringsOf[b].length && bondOrder(mol, a, b) === 2));
  if (at.length >= 3 && !exoDouble && at.every((i) => bare(ring[i])) && at.every((i, k) => ((at[(k + 1) % at.length] - i + n) % n || n) >= 3)) return "crown";
  const lactone = ring.some((c, i) => carbonyl(mol, ring, c) && (mol.el[ring[(i + 1) % n]] === "O" || mol.el[ring[(i - 1 + n) % n]] === "O"));
  return lactone ? "macrolide" : "other";
}

/** How many atoms lie on `b`'s side of the bond from ring atom `a`, off the ring, at most `cap`. */
function sideSize(mol: Molecule, inRing: ReadonlySet<number>, a: number, b: number, cap: number): number {
  const seen = new Set([a, b]);
  const todo = [b];
  let count = 1;
  while (todo.length && count < cap) {
    const u = todo.pop()!;
    for (const v of mol.neighbours[u]) {
      if (seen.has(v) || inRing.has(v) || mol.el[v] === "H") continue;
      seen.add(v);
      todo.push(v);
      count++;
    }
  }
  return Math.min(count, cap);
}

/** The atoms of the rings fused on a ring, sharing two of its atoms or more. */
function fusedOn(ring: readonly number[], rings: readonly (readonly number[])[]): Set<number> {
  const inRing = new Set(ring);
  const fused = new Set<number>();
  for (const r of rings) if (r !== ring && r.filter((a) => inRing.has(a)).length >= 2) r.forEach((a) => fused.add(a));
  return fused;
}

/**
 * What each atom of a peptide's or a crown's ring wants, and each two neighbours together: the cost of each turn.
 * - A group off an atom costs its heavy atoms (to 12) where the atom is a corner pointing in; an alpha carbon's side chain six more.
 * - A C=O costs `carbonylIn` pointing in: `CO_OUT`, it follows the shape.
 * - A crown's O, N and S (`crown`), each bare, cost `HETERO_OUT` pointing out: they point in.
 * - A ring fused on a side wants both its atoms pointing out; a ring run through by three atoms its middle one pointing in, by more
 *   pointing out.
 * - A double bond given cis or trans is kept.
 * - An amide wants its two ring atoms turning apart, a little, so the backbone zigzags.
 */
function classCosts(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[], crown = false, carbonylIn = CO_OUT): OutlineCosts {
  const n = ring.length;
  const inRing = new Set(ring);
  const alphas = new Set([...mol.residues.values()].filter((r) => inRing.has(r.alpha)).map((r) => r.alpha));
  const others = rings.filter((r) => r !== ring && !(r.length === n && r.every((a) => inRing.has(a))));
  const fused = fusedOn(ring, rings);
  const out = new Array<number>(n).fill(0);
  ring.forEach((a, i) => {
    for (const b of mol.neighbours[a]) {
      if (inRing.has(b) || mol.el[b] === "H" || isMetal(mol.el[b]) || fused.has(b)) continue;
      // (a C=O; a =CH2 on an alpha carbon is the residue's side chain, out as any)
      const double = bondOrder(mol, a, b) === 2 && mol.neighbours[b].length === 1 && (mol.el[b] === "O" || mol.el[b] === "S");
      out[i] += double ? carbonylIn : sideSize(mol, inRing, a, b, GROUP_MOST) + (alphas.has(a) ? SIDE_CHAIN : 0);
    }
  });
  const wantIn = new Array<number>(n).fill(0);
  const wantOut = new Array<number>(n).fill(0);
  const fusedSide = new Set<number>();
  for (const r of others) {
    const shared = ring.map((a, i) => (r.includes(a) ? i : -1)).filter((i) => i >= 0);
    if (shared.length === 2) {
      const [p, q] = shared;
      if ((p + 1) % n === q) fusedSide.add(p);
      else if ((q + 1) % n === p) fusedSide.add(q);
      continue;
    }
    if (shared.length < 3) continue;
    for (const i of shared) {
      if (!r.includes(ring[(i - 1 + n) % n]) || !r.includes(ring[(i + 1) % n])) continue;
      (shared.length === 3 ? wantIn : wantOut)[i] = 20;
    }
  }
  const fixedAt = new Map(fixed.map((d) => [d.i, d.cis]));
  const amide = new Set<number>();
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    if ((carbonyl(mol, ring, a) && (mol.el[b] === "N" || mol.el[b] === "O")) || (carbonyl(mol, ring, b) && (mol.el[a] === "N" || mol.el[a] === "O"))) amide.add(i);
  }
  const heteroOut = ring.map((a) => (crown && hetero(mol.el[a]) ? HETERO_OUT : 0));
  return {
    atom: (i, convex) => (convex ? wantIn[i] + heteroOut[i] : out[i] + wantOut[i]),
    pair: (i, here, next) => {
      let c = 0;
      if (fusedSide.has(i) && !(here && next)) c += HELD;
      const cis = fixedAt.get(i);
      if (cis != null && (here === next) !== cis) c += HELD;
      if (amide.has(i) && here === next) c += 0.5;
      return c;
    },
  };
}

/**
 * Where an odd ring may bend, by its atom: a proline's N or alpha carbon first (an atom of a five-membered ring fused on), then a
 * bare atom, then a C=O's carbon, then another substituted atom; never an alpha carbon with its side chain, nor an atom of a ring
 * fused on that is not a five.
 */
function hingeCostFor(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[]): (i: number) => number {
  const inRing = new Set(ring);
  const alphas = new Set([...mol.residues.values()].map((r) => r.alpha));
  const bends = ring.map((a) => {
    const fused = rings.filter((r) => r !== ring && r.includes(a) && r.filter((v) => inRing.has(v)).length >= 2);
    if (fused.some((r) => r.length !== 5)) return Infinity;
    if (fused.length) return 0;
    const exo = mol.neighbours[a].filter((b) => !inRing.has(b) && mol.el[b] !== "H" && !isMetal(mol.el[b]));
    if (!exo.length) return 1;
    if (exo.length === 1 && carbonyl(mol, ring, a)) return 3;
    if (alphas.has(a)) return Infinity;
    return 6;
  });
  return (i) => bends[i];
}

/** Each ring atom's groups out of the ring and off any ring fused on, by their size in heavy atoms (each to 6; a C=O's O: 1). */
function groupsOf(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[]): number[] {
  const inRing = new Set(ring);
  const fused = fusedOn(ring, rings);
  return ring.map((a) =>
    mol.neighbours[a].filter((b) => !inRing.has(b) && !fused.has(b) && mol.el[b] !== "H" && !isMetal(mol.el[b])).reduce((s, b) => s + sideSize(mol, inRing, a, b, 6), 0),
  );
}

/**
 * What each atom of an odd macrolide's ring costs pointing into it: its groups their heavy atoms (to 12), a C=O one - as many
 * substituents outside as can be (Brecher 2008, GR-3.3.2 (3), GR-4.2.7) - and its lactone's C=O never, nor a double bond given cis or
 * trans broken. Nothing is fused on it (`oddMacrolideOutlines`).
 */
function oddMacrolideCosts(mol: Molecule, ring: readonly number[], fixed: readonly RingDouble[]): OutlineCosts {
  const inRing = new Set(ring);
  const out = ring.map((a) =>
    mol.neighbours[a]
      .filter((b) => !inRing.has(b) && mol.el[b] !== "H" && !isMetal(mol.el[b]))
      .reduce((s, b) => s + (bondOrder(mol, a, b) === 2 && mol.neighbours[b].length === 1 && (mol.el[b] === "O" || mol.el[b] === "S") ? 1 : sideSize(mol, inRing, a, b, GROUP_MOST)), 0),
  );
  // (its lactone's C=O never in: the lactone stands on the ring's left, its C=O pointing out of it)
  const n = ring.length;
  ring.forEach((c, i) => {
    if (carbonyl(mol, ring, c) && (mol.el[ring[(i + 1) % n]] === "O" || mol.el[ring[(i - 1 + n) % n]] === "O")) out[i] += HELD;
  });
  const fixedAt = new Map(fixed.map((d) => [d.i, d.cis]));
  return {
    atom: (i, convex) => (convex ? 0 : out[i]),
    pair: (i, here, next) => {
      const cis = fixedAt.get(i);
      return cis != null && (here === next) !== cis ? HELD : 0;
    },
  };
}

/** Each atom of a closed ring's outline, whether it is a corner pointing out of the ring. */
function turnsOf(pts: readonly Point[]): boolean[] {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += pts[i].x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * pts[i].y;
  return pts.map((q, i) => {
    const [p, r] = [pts[(i - 1 + n) % n], pts[(i + 1) % n]];
    return Math.sign((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x)) === Math.sign(area);
  });
}

const oddMacrolideCache = new WeakMap<Molecule, Map<string, Point[][] | null>>();

/**
 * The outlines an odd macrolide is offered in beside the shapes it has (`macrocycleVariants`), each its atoms in ring order, centred:
 * found on the lattice as a peptide's odd ring is (`oddOutlines`: one atom larger, closed bending at four atoms, or five where four
 * are pressed), its groups and C=O pointing out where they can, and the best three, each grown with the shapes and the drawing that
 * reads best kept - the shapes' places, with groups in among them, can still win. Null for any other ring: an even macrolide keeps
 * the shapes it has (erythromycin's groups in, by the maintainer's convention), and so does one with another ring on two of its atoms
 * or more (brefeldin A's cyclopentane, tacrolimus's and sirolimus's pyrans: the shapes there already turn as that ring wants). Kept
 * for the molecule and ring.
 */
export function oddMacrolideOutlines(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[]): Point[][] | null {
  let known = oddMacrolideCache.get(mol);
  if (!known) oddMacrolideCache.set(mol, (known = new Map()));
  const key = ring.join(",");
  if (known.has(key)) return known.get(key)!;
  const n = ring.length;
  const inRing = new Set(ring);
  const same = (r: readonly number[]) => r.length === n && r.every((a) => inRing.has(a));
  const alone = rings.every((r) => same(r) || r.filter((a) => inRing.has(a)).length < 2);
  let found: Point[][] | null = null;
  if (n % 2 && alone && ringClass(mol, ring) === "macrolide") {
    const classesAll = atomClasses(mol);
    // (lying wide, about half as tall as wide, held to that more than a peptide is; its symmetry counted little)
    const terms: OutlineTerms = {
      area: 1,
      aspect: 4,
      target: 0.55,
      symmetry: 0.1,
      classes: ring.map((a) => classesAll[a]),
      groups: groupsOf(mol, ring, rings),
      crowd: CROWD,
      crowdLeast: CROWD_LEAST,
    };
    const costs = oddMacrolideCosts(mol, ring, fixed);
    // (each costed again by its turns as closed - the two atoms either side of the one taken out may bend either way - and none offered
    // that turns its lactone's C=O in or breaks a double bond's cis or trans: the shapes keep those)
    const held = (pts: readonly Point[]) => {
      const convex = turnsOf(pts);
      return convex.some((c, i) => costs.atom(i, c) + costs.pair(i, c, convex[(i + 1) % n]) >= HELD);
    };
    const outlines = oddOutlines(n, costs, hingeCostFor(mol, ring, rings), terms, OFFERED).filter((o) => !held(o.pts));
    found = outlines.length ? outlines.map((o) => o.pts) : null;
  }
  known.set(key, found);
  return found;
}

/**
 * The size from which a macrocycle holds the smaller rings it runs through to their shape (`cornersHeld`): twelve, where a ring is a
 * chain closed on itself. One of nine to eleven sharing three atoms with a smaller ring is a bridged pair of rings, drawn as one.
 */
export const HOLDS_RINGS = 12;

/**
 * The corners a macrocycle of twelve or more turns at the atoms it shares with a ring of up to eight, for that ring to keep its
 * own shape - regular, convex - by place round the macrocycle: true a corner pointing out, false one pointing in, undefined free.
 * - A ring it runs through by three atoms, across a corner of the ring: the middle one pointing in - the ring stands outside the
 *   macrocycle, in the room that corner leaves - and the two either side pointing out, the ring's next bonds there clear of the
 *   macrocycle's own. At the middle pointing out, the ring would be bent in there, or squeezed inside.
 * - A ring of five or more fused on a side: both atoms of the side pointing out. At one pointing in, the ring's next side would run
 *   along the macrocycle's bond, or all but (a pentagon's 108 degrees in the 120 the corner leaves). A ring of three or four fits
 *   there, and holds none (an epoxide on a polyene macrolide's side).
 * Null for a smaller macrocycle, for one with no such ring, and where two rings want one atom turned both ways.
 */
export function cornersHeld(ring: readonly number[], rings: readonly (readonly number[])[], from = HOLDS_RINGS): (boolean | undefined)[] | null {
  const n = ring.length;
  if (n < from) return null;
  const inRing = new Set(ring);
  const held: (boolean | undefined)[] = new Array(n).fill(undefined);
  let clash = false;
  let any = false;
  const want = (i: number, out: boolean) => {
    if (held[i] !== undefined && held[i] !== out) clash = true;
    held[i] = out;
    any = true;
  };
  for (const r of rings) {
    if (r.length > 8) continue;
    const shared = ring.map((a, i) => (r.includes(a) ? i : -1)).filter((i) => i >= 0);
    if (shared.length === 2) {
      const [p, q] = shared;
      if (r.length >= 5 && ((p + 1) % n === q || (q + 1) % n === p)) [p, q].forEach((i) => want(i, true));
      continue;
    }
    if (shared.length !== 3) continue;
    const middle = shared.find((i) => r.includes(ring[(i - 1 + n) % n]) && r.includes(ring[(i + 1) % n]));
    if (middle == null || !r.every((a) => !inRing.has(a) || shared.includes(ring.indexOf(a)))) continue;
    want(middle, false);
    want((middle - 1 + n) % n, true);
    want((middle + 1) % n, true);
  }
  return any && !clash ? held : null;
}

/**
 * The angle a macrocycle must have at an atom it shares with smaller rings for those to be regular, in degrees, by place round it: at
 * the middle atom of a ring it runs through by three, that ring's own angle (a tetrahydrofuran's 108, a pyran's 120); at an atom where
 * two rings on sides of it next to each other meet, what the two leave (an avermectin's hexahydrobenzofuran, 360 - 120 - 108 = 132);
 * at an atom that two rings share and nothing else (a spiroketal's), both outside the macrocycle, half of what the two leave, the
 * other half the gap between them on the far side (two pyrans, 60 degrees and 60).
 * Undefined at any other atom, which takes any angle. Null where it holds no corner (`cornersHeld`).
 */
export function anglesOwn(ring: readonly number[], rings: readonly (readonly number[])[]): (number | undefined)[] | null {
  if (!cornersHeld(ring, rings)) return null;
  const n = ring.length;
  const inRing = new Set(ring);
  const inside = (r: readonly number[]) => 180 - 360 / r.length;
  const on = (r: readonly number[]) => r.filter((v) => inRing.has(v)).length;
  const small = rings.filter((r) => r.length <= 8);
  return ring.map((a, i) => {
    const [before, after] = [ring[(i - 1 + n) % n], ring[(i + 1) % n]];
    const at = small.filter((r) => r.includes(a));
    const through = at.find((r) => r.includes(before) && r.includes(after));
    if (through) return on(through) === 3 ? inside(through) : undefined;
    const [p, q] = [before, after].map((v) => at.find((r) => r.includes(v) && on(r) === 2));
    if (p && q && at.length === 2 && p.filter((v) => q.includes(v)).length === 2) return 360 - inside(p) - inside(q);
    const [from, to] = [before, after].map((v) => at.find((r) => r.includes(v)));
    return from && to && at.length === 2 && from.filter((v) => to.includes(v)).length === 1 ? (360 - inside(from) - inside(to)) / 2 : undefined;
  });
}

/** Whether a macrocycle's corners, each pointing out or not (`convex`), turn its lactone's C=O into it: its C a corner pointing in. */
export function lactoneTurnedIn(mol: Molecule, ring: readonly number[], convex: readonly boolean[]): boolean {
  const n = ring.length;
  return ring.some((c, i) => !convex[i] && carbonyl(mol, ring, c) && (mol.el[ring[(i + 1) % n]] === "O" || mol.el[ring[(i - 1 + n) % n]] === "O"));
}

/** What a C=O pointing into a large ring costs where its outline is searched for (`carbonylsOutOutlines`): more than anything but what is held. */
const CARBONYL_IN = 60;

/** How many times over its other groups cost there what they cost by their first atoms (`groupsCost`). */
const GROUPS_IN = 2;

/** How many outlines are offered of it: more than are laid out (carbonylsOut `WAYS_TRIED`), the best by the ring's own measure first. */
const CARBONYLS_OFFERED = 12;

/** What two neighbouring corners both pointing in cost there. */
const DENT_IN = 1.5;

/** Whether a large ring's C=O are to point out of it (`carbonylsOutOutlines`): any ring but a cyclic peptide's - two residues or more on it - with a C=O on it. */
export function carbonylsWantOut(mol: Molecule, ring: readonly number[]): boolean {
  const inRing = new Set(ring);
  const residues = [...mol.residues.values()].filter((r) => inRing.has(r.alpha) && inRing.has(r.carbonyl)).length;
  return residues < 2 && ring.some((a) => carbonylOut(mol, ring, a));
}

/** How many of a large ring's C=O its corners, each pointing out or not (`convex`), turn into it. */
export function carbonylsTurnedIn(mol: Molecule, ring: readonly number[], convex: readonly boolean[]): number {
  return ring.filter((a, i) => !convex[i] && carbonylOut(mol, ring, a)).length;
}

/** What a large ring's corners in cost by its other groups (`groupsCost`), what is fused on it apart. */
export function groupsTurnedIn(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], convex: readonly boolean[]): number {
  const fused = fusedOn(ring, rings);
  return ring.reduce((s, a, i) => s + (convex[i] || fused.has(a) || carbonylOut(mol, ring, a) ? 0 : groupsCost(mol, ring, a)), 0);
}

/** How many of a closed shape's C=O pointing in, each corner pointing out or not (`convex`), lay their O nearer than 0.95 of a bond to a ring atom not its own. */
export function carbonylsOnRing(mol: Molecule, ring: readonly number[], pts: readonly Point[], convex: readonly boolean[]): number {
  return pocketed(pts, ring.map((a, i) => !convex[i] && carbonylOut(mol, ring, a)), O_TO_RING);
}

/**
 * Outlines found for a large ring with as few of its C=O pointing in as its double bonds (`fixed`) and the small rings on it (`held`)
 * leave: on the lattice, or an odd one closed off it (`oddOutlines`). Its other groups as they are weighed elsewhere, a methyl in
 * costing little.
 */
export function carbonylsOutOutlines(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[], held: readonly (boolean | undefined)[] | null, off: boolean): Point[][] {
  const n = ring.length;
  const base = oddMacrolideCosts(mol, ring, fixed);
  const stiff = ring.map((a) => carbonylOut(mol, ring, a));
  const groups = ring.map((a) => groupsCost(mol, ring, a));
  const costs: OutlineCosts = {
    atom: (i, convex) => (held && held[i] !== undefined && held[i] !== convex ? HELD : 0) + (convex ? 0 : stiff[i] ? CARBONYL_IN : GROUPS_IN * groups[i]),
    pair: (i, here, next) => base.pair(i, here, next) + (!here && !next ? DENT_IN : 0),
  };
  const classesAll = atomClasses(mol);
  const terms: OutlineTerms = {
    area: 1,
    aspect: 4,
    target: 0.55,
    symmetry: 0.1,
    classes: ring.map((a) => classesAll[a]),
    groups: groups.map((c, i) => (stiff[i] ? 1 : c)),
    crowd: CROWD,
    crowdLeast: CROWD_LEAST,
    everyGap: true,
  };
  const hinge = hingeCostFor(mol, ring, rings);
  const hingeCost = (i: number) => (held && held[i] !== undefined ? Infinity : hinge(i));
  const breaks = (pts: readonly Point[]) => {
    const convex = turnsOf(pts);
    return convex.some((c, i) => costs.atom(i, c) + costs.pair(i, c, convex[(i + 1) % n]) >= HELD);
  };
  const holding = (outlines: Outline[]) => outlines.filter((o) => !breaks(o.pts));
  if (n % 2) return holding(oddOutlines(n, costs, hingeCost, terms, CARBONYLS_OFFERED)).map((o) => o.pts);
  const kept = holding(rerank(latticeOutlines(n, costs, terms.area, 40), terms, CARBONYLS_OFFERED));
  if (kept.length || !off) return kept.map((o) => o.pts);
  // (none of its size on the lattice: opened off it, as an outline held for the rings on it is (`heldOutlines`))
  for (const o of holding(rerank(latticeOutlines(n, costs, terms.area, 40, 1), terms, CARBONYLS_OFFERED))) {
    const pts = openedAtFour(o.pts, (i) => hingeCost(i) < Infinity, (i) => held?.[i] !== undefined, TOUCH_OPENED_TO);
    if (pts) kept.push({ ...o, pts });
    if (pts) break;
  }
  return [...holding(kept), ...holding(outlinesOpenedTwice(n, costs, hingeCost, terms, CARBONYLS_OFFERED))].map((o) => o.pts);
}

const heldCache = new WeakMap<Molecule, Map<string, Point[][] | null>>();

/**
 * How far apart, in bonds, the two atoms of a macrocycle's outline that touches itself are opened (`heldOutlines`): half a bond more
 * than a bond, the gap read as open, not as a bond left out.
 */
const TOUCH_OPENED_TO = 1.5;

/**
 * The outlines a macrocycle is offered in beside its shapes where they turn the rings it runs through in (ringSystem
 * `macrocycleVariants`): found for its own atoms with the corners those rings want held (`cornersHeld`), a double bond's cis or trans
 * kept and a lactone's C=O never pointing in, and its groups pointing out where they can, a group pointing in costing its heavy atoms.
 * On the lattice where it has a ring of the size that holds them all; an odd one closed off it bending at four atoms or five
 * (`oddOutlines`), an even one the lattice cannot hold so at two gaps (`outlinesOpenedTwice`) - never bending at an atom whose corner
 * is held, so each ring it runs through keeps its polygon and the macrocycle takes the difference at its bare atoms, a ring's shape
 * before its bonds. Lying wide, as an odd macrolide's do. The best three, each its atoms in ring order, centred; null where none
 * holds them all. Kept for the molecule and ring.
 */
export function heldOutlines(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[], held: readonly (boolean | undefined)[]): Point[][] | null {
  let known = heldCache.get(mol);
  if (!known) heldCache.set(mol, (known = new Map()));
  const key = ring.join(",");
  if (known.has(key)) return known.get(key)!;
  const n = ring.length;
  const base = oddMacrolideCosts(mol, ring, fixed);
  const costs: OutlineCosts = {
    atom: (i, convex) => (held[i] !== undefined && held[i] !== convex ? HELD : 0) + base.atom(i, convex),
    pair: base.pair,
  };
  const classesAll = atomClasses(mol);
  const terms: OutlineTerms = {
    area: 1,
    aspect: 4,
    target: 0.55,
    symmetry: 0.1,
    classes: ring.map((a) => classesAll[a]),
    groups: groupsOf(mol, ring, rings),
    crowd: CROWD,
    crowdLeast: CROWD_LEAST,
  };
  // (an atom whose turn is held never bends off the lattice: its ring keeps its angle there)
  const hinge = hingeCostFor(mol, ring, rings);
  const hingeCost = (i: number) => (held[i] !== undefined ? Infinity : hinge(i));
  // (each read again by its turns as closed: an odd ring's hinges may bend either way)
  const breaks = (pts: readonly Point[]) => {
    const convex = turnsOf(pts);
    return convex.some((c, i) => costs.atom(i, c) + costs.pair(i, c, convex[(i + 1) % n]) >= HELD);
  };
  const holding = (outlines: Outline[]) => outlines.filter((o) => !breaks(o.pts));
  let kept: Outline[];
  if (n % 2) kept = holding(oddOutlines(n, costs, hingeCost, terms, OFFERED));
  else {
    // (on the lattice where it has a ring of the size that holds them; else opened at two gaps and closed off it at bare atoms - and,
    // first among those, the cheapest on the lattice that holds them but touches itself at one place, opened there by bending it at
    // four atoms not held (`openedAtFour`): the rings it runs through left on the lattice, only those four angles bent)
    kept = holding(rerank(latticeOutlines(n, costs, terms.area, 40), terms, OFFERED));
    if (!kept.length) {
      let opened: Outline | undefined;
      for (const o of holding(rerank(latticeOutlines(n, costs, terms.area, 40, 1), terms, OFFERED))) {
        const pts = openedAtFour(o.pts, (i) => hingeCost(i) < Infinity, (i) => held[i] !== undefined, TOUCH_OPENED_TO);
        if (!pts) continue;
        opened = { ...o, pts };
        break;
      }
      kept = [...(opened ? holding([opened]) : []), ...holding(outlinesOpenedTwice(n, costs, hingeCost, terms, OFFERED))];
    }
  }
  const found = kept.length ? kept.map((o) => o.pts) : null;
  known.set(key, found);
  return found;
}

/**
 * How a large ring closed round from two small rings it meets at an atom is judged (closedRound.ts), as an outline held for the rings
 * it runs through is (`heldOutlines`): what each atom's turn costs, the corners at any other ring on it held whatever its size; which
 * of its atoms are trigonal, a double bond and two more bonds at them; and, of an outline, how many heavy atoms its groups pointing
 * in have.
 */
export function roundCosts(
  mol: Molecule,
  ring: readonly number[],
  rings: readonly (readonly number[])[],
  fixed: readonly RingDouble[],
): { costs: OutlineCosts; never: number; trigonal: boolean[]; inside: (pts: readonly Point[]) => number } {
  const base = oddMacrolideCosts(mol, ring, fixed);
  const held = cornersHeld(ring, rings, 0);
  return {
    costs: { atom: (i, convex) => (held && held[i] !== undefined && held[i] !== convex ? HELD : 0) + base.atom(i, convex), pair: base.pair },
    never: HELD / 2,
    trigonal: ring.map((a) => isTrigonal(mol, a)),
    inside: (pts) => turnsOf(pts).reduce((sum, convex, i) => sum + base.atom(i, convex), 0),
  };
}

/** Whether an atom is trigonal: a double bond and two more bonds at it. */
export function isTrigonal(mol: Molecule, a: number): boolean {
  return mol.neighbours[a].length === 3 && mol.neighbours[a].some((b) => bondOrder(mol, a, b) === 2);
}

const cache = new WeakMap<Molecule, Map<string, Point[][] | null>>();

/**
 * The outlines a macrocycle is offered in by its class, each its atoms in ring order, clockwise: a cyclic peptide's
 * (`peptideOutlines`), a crown's (`crownOutlines`), a bare ring's of twelve or fourteen (`bareOutline`). Null where it keeps the
 * shapes it has - every other ring, a peptide ring that shares three atoms or more with another large ring (two rings sharing a
 * path, as amanitin's, drawn as one ring and a bridge instead: `acrossOf`), and a crown sharing atoms with another ring other than by
 * a side (a cryptand's, drawn so too). Kept for the molecule and ring.
 */
export function outlinesByClass(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[]): Point[][] | null {
  let known = cache.get(mol);
  if (!known) cache.set(mol, (known = new Map()));
  const key = ring.join(",");
  if (known.has(key)) return known.get(key)!;
  const bare = bareRing(mol, ring, rings) ? bareOutline(ring.length) : null;
  const found = drawnByClass(mol, ring, rings)
    ? peptideOutlines(mol, ring, rings, fixed)
    : crownByClass(mol, ring, rings)
      ? crownOutlines(mol, ring, rings, fixed)
      : bare && [bare];
  known.set(key, found);
  return found;
}

/**
 * Whether a ring is drawn by its class (`outlinesByClass`, and the engine's steps for a cyclic peptide's side chains and tail): a
 * cyclic peptide's ring sharing at most two atoms with each other ring of nine or more. One sharing more - alpha-amanitin's,
 * romidepsin's - keeps the shapes it has, and the steps any ring has.
 */
export function drawnByClass(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[] = mol.rings): boolean {
  if (ringClass(mol, ring) !== "peptide") return false;
  const inRing = new Set(ring);
  const same = (r: readonly number[]) => r.length === ring.length && r.every((a) => inRing.has(a));
  return !rings.some((r) => r.length >= 9 && !same(r) && sharesThreeAtoms(r, ring));
}

/**
 * Two rings of nine or more sharing a path, read as one ring and a bridge across its inside (`acrossOf`): `ring` the cycle drawn as
 * the ring, its atoms in order from the bridge's first end; `bridge` the third path between the two atoms where the paths part, from
 * one end on the ring to the other; `pair` the two rings it is read from.
 */
export type Across = { ring: number[]; bridge: number[]; pair: [readonly number[], readonly number[]] };

/** What a bridge's end pointing out of its ring costs (`acrossOutlines`): as much as a held wish broken - it points in, its bridge across the ring's inside. */
const END_OUT = HELD;

/** How many outlines a ring with a bridge across it is offered (`acrossOutlines`): each is tried for room for its bridge, and few have it. */
const ACROSS_OFFERED = 12;

/** Weight of the square of how far, in bonds, a bridge's two ends miss the span of the bridge laid as a zigzag (`acrossOutlines`). */
const SPAN = 1;

/**
 * Of a ring system, its two rings of nine or more where they share a path - alpha-amanitin's and phalloidin's two rings sharing the
 * Trp-Cys link, romidepsin's sharing a run of its backbone, cryptand [2.2.2]'s sharing a chain from N to N - read as one ring and a
 * bridge across it. Of the three paths between the two atoms where the paths part, any two make a cycle and the third is its bridge;
 * the cycle taken as the ring is the one its class reads best, as chemists draw these - the bridge inside:
 * - a cyclic peptide's with the most residues on it - the backbone, the link across it;
 * - else a crown's, its bridge's atoms counted as its own (cryptand [2.2.2]: any of its three, alike - by their structure, then by
 *   their atoms' canonical rank).
 *
 * Null for any other system: more or fewer large rings, a path that is not one run along both, a smaller ring run through by either
 * (vancomycin's rings strung through its benzenes), or no cycle read as a peptide or a crown.
 */
export function acrossOf(mol: Molecule, rings: readonly (readonly number[])[]): Across | null {
  const large = rings.filter((r) => r.length >= 9);
  if (large.length !== 2) return null;
  const [p, q] = large;
  if (!sharesThreeAtoms(p, q)) return null;
  if (rings.some((r) => r !== p && r !== q && (sharesThreeAtoms(r, p) || sharesThreeAtoms(r, q)))) return null;
  const inQ = new Set(q);
  const shared = p.filter((a) => inQ.has(a));
  const sharedSet = new Set(shared);
  // (the shared atoms one run along each ring: its first and last atom are where the paths part)
  const runOf = (r: readonly number[]): number[] | null => {
    const n = r.length;
    const s = r.findIndex((a, i) => sharedSet.has(a) && !sharedSet.has(r[(i - 1 + n) % n]));
    if (s < 0) return null;
    const run: number[] = [];
    for (let k = 0; k < n && sharedSet.has(r[(s + k) % n]); k++) run.push(r[(s + k) % n]);
    return run.length === shared.length ? run : null;
  };
  const run = runOf(p);
  if (!run || !runOf(q)) return null;
  const [a, b] = [run[0], run[run.length - 1]];
  // (each ring's own path from a to b, the shared one left out)
  const ownPath = (r: readonly number[]): number[] => {
    const n = r.length;
    const ia = r.indexOf(a);
    const step = sharedSet.has(r[(ia + 1) % n]) ? -1 : 1;
    const path = [a];
    for (let k = 1; path[path.length - 1] !== b; k++) path.push(r[(((ia + step * k) % n) + n) % n]);
    return path;
  };
  const paths = [run, ownPath(p), ownPath(q)];
  const readings = paths.map((bridge, k) => {
    const [u, v] = paths.filter((_, j) => j !== k);
    const ring = [...u, ...[...v].reverse().slice(1, -1)];
    const inRing = new Set(ring);
    const cls = ringClass(mol, ring, bridge.slice(1, -1));
    const residues = [...mol.residues.values()].filter((x) => inRing.has(x.alpha) && inRing.has(x.carbonyl)).length;
    return { ring, bridge, weight: cls === "peptide" ? 1 + residues : cls === "crown" ? 1 : 0 };
  });
  const byBridge = (x: (typeof readings)[number], y: (typeof readings)[number]) => {
    const [kx, ky] = [ringKey(mol, x.bridge), ringKey(mol, y.bridge)];
    return kx < ky ? -1 : kx > ky ? 1 : ringRank(mol, x.bridge) - ringRank(mol, y.bridge);
  };
  const best = readings.filter((x) => x.weight > 0).sort((x, y) => y.weight - x.weight || byBridge(x, y))[0];
  return best ? { ring: best.ring, bridge: best.bridge, pair: [p, q] } : null;
}

/** How far a chain of `m` bonds reaches laid as a zigzag, each bond 30 degrees off its line, in bonds. */
const zigzagSpan = (m: number) => ownMath.hypot((m * Math.sqrt(3)) / 2, (m % 2) / 2);

/**
 * The outlines of a ring with a bridge across its inside (`acrossOf`), each its atoms in ring order, clockwise: found as its class
 * finds them - a cyclic peptide's, its side chains out (`peptideOutlines`); a crown's, its O, N and S in - with two costs more: the
 * bridge's two ends point into the ring (`END_OUT`), and stand about as far apart as the bridge reaches laid as a zigzag, so that it
 * can be laid across as a chain (`place`). The bridge's atoms are not counted as groups on the ring. More are offered
 * (`ACROSS_OFFERED`), none set aside for a C=O into a pocket or for how its shape repeats: which has room for the bridge chooses
 * (`acrossStretched`). Null where none keeps every held wish (a double bond's cis or trans, a ring fused on a side pointing out, an
 * end pointing in), or the ring is read as neither.
 */
export function acrossOutlines(mol: Molecule, across: Across, rings: readonly (readonly number[])[], fixed: readonly RingDouble[]): Point[][] | null {
  const { ring, bridge } = across;
  const n = ring.length;
  const cls = ringClass(mol, ring, bridge.slice(1, -1));
  const inRing = new Set(ring);
  // (the rings on its sides, and the bridge as one more, whose atoms are then on no group)
  const sides = rings.filter((r) => r.filter((a) => inRing.has(a)).length <= 2);
  const near = [...sides, bridge];
  // (the ring runs from the bridge's first end, atom 0 of every walk: its other end's place is how far apart they stand)
  const end = ring.indexOf(bridge[bridge.length - 1]);
  const ends = [0, end];
  const span = zigzagSpan(bridge.length - 1);
  const base = classCosts(mol, ring, near, fixed, cls === "crown");
  const costs: OutlineCosts = {
    atom: (i, convex) => base.atom(i, convex) + (convex && ends.includes(i) ? END_OUT : 0),
    pair: base.pair,
    place: (i, at) => (i === end ? SPAN * ownMath.sq(ownMath.hypot(at.x, at.y) - span) : 0),
  };
  const classesAll = atomClasses(mol);
  const classes = ring.map((a) => classesAll[a]);
  let terms: OutlineTerms;
  if (cls === "peptide") {
    const level = [...mol.residues.values()]
      .filter((r) => inRing.has(r.alpha) && ((!inRing.has(r.n) && r.previous >= 0) || (!inRing.has(r.carbonyl) && r.next >= 0)))
      .map((r) => ring.indexOf(r.alpha))
      .filter((i) => !ends.includes(i));
    // (no outline set aside for a C=O into a pocket or for how its shape repeats: the room for the bridge chooses among them)
    terms = { area: 1, aspect: 2, target: 0.55, symmetry: 0.5, classes, groups: groupsOf(mol, ring, near), crowd: CROWD, crowdLeast: CROWD_LEAST, level };
  } else if (cls === "crown") terms = { area: 1, aspect: 0.5, target: 1, symmetry: 2, classes };
  else return null;
  let outlines: Outline[];
  if (n % 2) {
    // (an end never bends: its bridge leaves it along its bisector)
    const hinge = hingeCostFor(mol, ring, sides);
    outlines = oddOutlines(n, costs, (i) => (ends.includes(i) ? Infinity : hinge(i)), terms, ACROSS_OFFERED);
  } else {
    const pool = latticeOutlines(n, costs, terms.area, 40);
    // (those the same at each unit, all of them, each with its ends' place costed as the search does)
    const k = rotationOrder(classes);
    const placed = (o: Outline): Outline => ({ ...o, cost: o.cost + costs.place!(end, { x: o.pts[end].x - o.pts[0].x, y: o.pts[end].y - o.pts[0].y }) });
    for (const kk of [2, 3, 6]) if (k % kk === 0) pool.push(...symmetricOutlines(n, kk, costs, terms.area, Infinity).map(placed));
    outlines = rerank(pool, terms, ACROSS_OFFERED);
  }
  const kept = outlines.filter((o) => o.cost < HELD / 2);
  return kept.length ? kept.map((o) => o.pts) : null;
}

/**
 * A cyclic peptide's outlines (`outlinesByClass`), the best `OFFERED`. An odd ring of `PAIR_OUT_LEAST` atoms or more is one with no two
 * corners side by side pointing in (`OutlineTerms.pairOut`): the two that must point the same way point out, so that the ring is not
 * dented and has more room inside. Where its groups leave none (ciclosporin), it is closed as any other odd ring.
 */
function peptideOutlines(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[]): Point[][] | null {
  const n = ring.length;
  const classesAll = atomClasses(mol);
  const classes = ring.map((a) => classesAll[a]);
  const costs = classCosts(mol, ring, rings, fixed);
  const hingeCost = hingeCostFor(mol, ring, rings);
  const stiff = ring.map((a) => carbonylOut(mol, ring, a));
  // (where the main chain leaves the ring as a tail: an alpha carbon on it whose N or C=O carbon is off it, bonded on to the next residue)
  const inRing = new Set(ring);
  const level = [...mol.residues.values()]
    .filter((r) => inRing.has(r.alpha) && ((!inRing.has(r.n) && r.previous >= 0) || (!inRing.has(r.carbonyl) && r.next >= 0)))
    .map((r) => ring.indexOf(r.alpha));
  const terms: OutlineTerms = {
    area: 1,
    aspect: 2,
    target: 0.55,
    symmetry: 0.5,
    classes,
    groups: groupsOf(mol, ring, rings),
    crowd: CROWD,
    crowdLeast: CROWD_LEAST,
    tieBreak: { at: stiff, weight: CO_OUT },
    stiff,
    level,
  };
  let outlines: Outline[];
  if (n % 2) {
    // (its C=O counted one by one, no tie-break among them)
    const undented = () => oddOutlines(n, classCosts(mol, ring, rings, fixed, false, CO_OUT_FIRST), hingeCost, { ...terms, tieBreak: undefined, pairOut: true }, OFFERED);
    outlines = n < PAIR_OUT_LEAST ? [] : undented();
    if (!outlines.length) outlines = oddOutlines(n, costs, hingeCost, terms, OFFERED);
  } else {
    const pool = latticeOutlines(n, costs, terms.area, 40);
    const k = rotationOrder(classes);
    for (const kk of [2, 3, 6]) if (k % kk === 0) pool.push(...symmetricOutlines(n, kk, costs, terms.area, 20));
    outlines = rerank(pool, terms, OFFERED);
  }
  return outlines.length ? outlines.map((o) => o.pts) : null;
}

/**
 * Whether a ring is drawn as a crown (`crownOutlines`, `ringStood`): read as one (`ringClass`), and sharing atoms with no other ring
 * but one fused on a side - two neighbours on it (benzo-15-crown-5's benzene). A cryptand's rings, sharing a path, are drawn as one
 * ring and a bridge instead (`acrossOf`).
 */
export function crownByClass(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[] = mol.rings): boolean {
  if (ring.length < 9 || ringClass(mol, ring) !== "crown") return false;
  const n = ring.length;
  const inRing = new Set(ring);
  const same = (r: readonly number[]) => r.length === n && r.every((a) => inRing.has(a));
  return rings.every((r) => {
    if (same(r)) return true;
    const shared = ring.map((a, i) => (r.includes(a) ? i : -1)).filter((i) => i >= 0);
    return !shared.length || (shared.length === 2 && ((shared[0] + 1) % n === shared[1] || (shared[1] + 1) % n === shared[0]));
  });
}

/**
 * A crown's outline (`outlinesByClass`), one alone - the next best turns an O, N or S out of the ring. Its units are read by those
 * atoms alone, so a ring fused on a unit's C-C counts as its plain crown (benzo-15-crown-5 as 15-crown-5): where k units repeat
 * round it and the lattice has no walk that does - a unit a quarter, a fifth, a seventh of the ring, or a ring of odd size - its
 * units are evened round (`evenedOutline`), every O, N and S pointing in; else the outline is searched for on the lattice, those
 * the same at each unit among those looked at, and the best taken for its symmetry and for lying about as tall as wide. Null where
 * every outline found breaks a held wish (a double bond's cis or trans, a ring fused on a side pointing in).
 */
function crownOutlines(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[]): Point[][] | null {
  const n = ring.length;
  const costs = classCosts(mol, ring, rings, fixed, true);
  const k = rotationOrder(ring.map((a) => (hetero(mol.el[a]) ? 1 : 0)));
  if (k >= 3 && (n % 2 || 6 % k)) {
    const unit = ring.slice(0, n / k).map((a) => !hetero(mol.el[a]));
    const evened = evenedOutline(n, k, unit);
    // (not where its turns would break a held wish: a double bond's cis or trans, a ring fused on a side pointing in)
    const convex = ring.map((_, i) => unit[i % unit.length]);
    const held = convex.some((c, i) => costs.pair(i, c, convex[(i + 1) % n]) >= HELD);
    if (evened && !held) return [evened];
  }
  const classesAll = atomClasses(mol);
  const terms: OutlineTerms = { area: 1, aspect: 0.5, target: 1, symmetry: 2, classes: ring.map((a) => classesAll[a]) };
  let outlines: Outline[];
  if (n % 2) outlines = oddOutlines(n, costs, hingeCostFor(mol, ring, rings), terms, 1);
  else {
    const pool = latticeOutlines(n, costs, terms.area, 40);
    for (const kk of [2, 3, 6]) if (k % kk === 0) pool.push(...symmetricOutlines(n, kk, costs, terms.area, 20));
    outlines = rerank(pool, terms, 1);
  }
  // (none that breaks a held wish - a double bond's cis or trans no outline of its size on the lattice keeps: the ring then keeps the
  // shapes it has, which are not held to the lattice)
  const kept = outlines.filter((o) => o.cost < HELD / 2);
  return kept.length ? kept.map((o) => o.pts) : null;
}

/** Whether a ring is bare: carbons alone, joined by single bonds, nothing on them but H, and no atom on another ring. */
function bareRing(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[]): boolean {
  const n = ring.length;
  const inRing = new Set(ring);
  const same = (r: readonly number[]) => r.length === n && r.every((a) => inRing.has(a));
  return (
    ring.every((a, i) => mol.el[a] === "C" && !mol.charge[a] && bondOrder(mol, a, ring[(i + 1) % n]) === 1 && mol.neighbours[a].every((b) => inRing.has(b) || mol.el[b] === "H")) &&
    rings.every((r) => same(r) || !r.some((a) => inRing.has(a)))
  );
}

/**
 * The preferred outline of a bare ring of `n` atoms (`PREFERRED`), as its size is drawn where nothing on it asks for another: twelve
 * in three lobes, fourteen a cross. Null for other sizes. It is stood upright on the page by `ringStood`.
 */
export function bareOutline(n: number): Point[] | null {
  const unit = PREFERRED[n];
  return unit ? turnsOutline(Array.from({ length: n }, (_, i) => unit[i % unit.length])) : null;
}

/**
 * The turn that stands a piece's large ring as its class draws it, about the ring's middle, where the piece is that ring (with the
 * rings fused on its sides, for a crown) and its H's alone; null for any other piece.
 * - A crown drawn by its class (`crownByClass`) on one of its mirror lines: a ring fused on its side at the left (benzo-15-crown-5's
 *   benzene; dibenzo-18-crown-6's, left and right), else an atom of the rarer of its O, N and S at the bottom (an aza crown's N), else
 *   an O (N, S) at the top - the least turn that does it.
 * - A bare ring drawn in its preferred outline (`bareOutline`) as that outline stands: of its turns by 60 degrees, which keep it on the
 *   lattice, the tallest with one atom alone at the top - twelve with a lobe at the top, fourteen a cross stood upright; the least
 *   turn of those.
 */
export function ringStood(mol: Molecule, piece: readonly number[], at: (a: number) => Point): { centre: Point; turn: number } | null {
  const here = new Set(piece);
  const ring = mol.rings.filter((r) => r.length >= 9 && here.has(r[0])).sort((p, q) => q.length - p.length)[0];
  if (!ring) return null;
  const crown = crownByClass(mol, ring);
  if (!crown && !(PREFERRED[ring.length] && bareRing(mol, ring, mol.rings))) return null;
  const fused = mol.rings.filter((r) => r !== ring && r.some((a) => ring.includes(a)));
  const drawn = new Set([...ring, ...fused.flat()]);
  if (piece.some((a) => !drawn.has(a) && mol.el[a] !== "H")) return null;
  const middle = (atoms: readonly number[]) => ({ x: atoms.reduce((t, a) => t + at(a).x, 0) / atoms.length, y: atoms.reduce((t, a) => t + at(a).y, 0) / atoms.length });
  const centre = middle(ring);
  const least = (turns: readonly number[]) => turns.reduce((b, t) => (Math.abs(t) < Math.abs(b) - 1e-9 ? t : b));
  if (!crown) {
    // (each turn by its height for width, and whether one atom alone is at the top: the tallest of those with one, the least turn)
    const stood = [0, 1, 2, 3, -2, -1].map((k) => {
      const turn = (k * Math.PI) / 3;
      const q = ring.map((a) => rotated(at(a), centre, turn));
      const top = Math.max(...q.map((p) => p.y));
      const alone = q.filter((p) => p.y > top - 0.1 * bondOf(ring, at)).length === 1;
      return { turn, alone, hw: heightForWidthOf(q) };
    });
    const tallest = Math.max(...stood.filter((s) => s.alone).map((s) => s.hw));
    const best = stood.filter((s) => s.alone && s.hw > tallest - 1e-6);
    return best.length ? { centre, turn: least(best.map((s) => s.turn)) } : null;
  }
  const heteroatoms = ring.filter((a) => hetero(mol.el[a]));
  const count = (el: string) => heteroatoms.filter((a) => mol.el[a] === el).length;
  const rare = [...new Set(heteroatoms.map((a) => mol.el[a]))].sort((p, q) => count(p) - count(q) || (p < q ? -1 : 1))[0];
  const [anchors, toward] = fused.length
    ? [fused.map(middle), Math.PI]
    : count(rare) < heteroatoms.length
      ? [heteroatoms.filter((a) => mol.el[a] === rare).map(at), -Math.PI / 2]
      : [heteroatoms.map(at), Math.PI / 2];
  const wrap = (t: number) => ownMath.atan2(ownMath.sin(t), ownMath.cos(t));
  return { centre, turn: least(anchors.map((p) => wrap(toward - ownMath.atan2(p.y - centre.y, p.x - centre.x)))) };
}

/** A point turned about `centre` by `turn`. */
function rotated(p: Point, centre: Point, turn: number): Point {
  const [c, s] = [ownMath.cos(turn), ownMath.sin(turn)];
  const [dx, dy] = [p.x - centre.x, p.y - centre.y];
  return { x: centre.x + dx * c - dy * s, y: centre.y + dx * s + dy * c };
}

/** A ring's bond length as drawn: its first bond's. */
const bondOf = (ring: readonly number[], at: (a: number) => Point) => ownMath.hypot(at(ring[1]).x - at(ring[0]).x, at(ring[1]).y - at(ring[0]).y);

/** Points' height for width, as they lie. */
function heightForWidthOf(ps: readonly Point[]): number {
  const xs = ps.map((p) => p.x);
  const ys = ps.map((p) => p.y);
  return (Math.max(...ys) - Math.min(...ys)) / Math.max(1e-9, Math.max(...xs) - Math.min(...xs));
}
