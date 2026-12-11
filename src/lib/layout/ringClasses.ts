/**
 * A macrocycle read by its class, and its outlines found from what its atoms want (`outline.ts`; docs/LAYOUT-2D.md, *Macrocycles*):
 * a cyclic peptide or depsipeptide, a crown, a macrolide, or none of those. A cyclic peptide is drawn from its class's outlines:
 *
 * - its side chains, and every other group on its ring, stand outside it (Brecher 2008, GR-3.3.2 and GR-4.2.7: as many substituents
 *   outside as can be; the side chains always);
 * - its C=O follow the shape, with a slight tie-break for pointing out, which the shape's own symmetry outranks;
 * - its amides lie along a zigzag where they can;
 * - a ring fused on a side keeps both its atoms pointing out, and a double bond given cis or trans is drawn so;
 * - an odd ring is closed bending at four atoms, a proline's first (`oddOutlines`).
 *
 * Any other ring keeps the shapes it has (`macrocycleShapes`).
 * An odd macrolide with no other ring on two of its atoms is offered outlines of its own beside them, its groups out (`oddMacrolideOutlines`).
 */
import { type Point } from "./geometry";
import type { RingDouble } from "./macrocycle";
import { latticeOutlines, oddOutlines, rerank, rotationOrder, symmetricOutlines, type Outline, type OutlineCosts, type OutlineTerms } from "./outline";
import { isMetal, type Molecule } from "./perceive";
import { atomClasses } from "./ranks";

export type RingClass = "peptide" | "crown" | "macrolide" | "other";

/**
 * How many outlines a peptide ring is offered in, each grown by the engine and the drawing that reads best kept. Three: one alone
 * leaves gramicidin S, polymyxin B1 and daptomycin a worse drawing (each takes its second or third outline). An odd macrolide is
 * offered as many at most, beside the shapes it has (`oddMacrolideOutlines`).
 */
const OFFERED = 3;

/** What a peptide C=O pointing into its ring costs: at most a slight tie-break, the shape's own symmetry before it (`rerank`). */
const CO_OUT = 0.05;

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
 */
export function ringClass(mol: Molecule, ring: readonly number[]): RingClass {
  const inRing = new Set(ring);
  const residues = [...mol.residues.values()].filter((r) => inRing.has(r.alpha) && inRing.has(r.carbonyl));
  if (residues.length >= 3) return "peptide";
  const n = ring.length;
  const at = ring.map((a, i) => (hetero(mol.el[a]) ? i : -1)).filter((i) => i >= 0);
  const bare = (a: number) => mol.neighbours[a].every((b) => inRing.has(b) || mol.el[b] === "H" || isMetal(mol.el[b]));
  // (a double bond out of the ring to an atom on no ring: a C=O, a =CH2 - not a fused benzene's)
  const exoDouble = ring.some((a) => mol.neighbours[a].some((b) => !inRing.has(b) && !mol.ringsOf[b].length && bondOrder(mol, a, b) === 2));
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
 * What each atom of a peptide ring wants, and each two neighbours together: the cost of each turn.
 * - A group off an atom costs its heavy atoms (to 12) where the atom is a corner pointing in; an alpha carbon's side chain six more.
 * - A C=O costs `CO_OUT` pointing in: it follows the shape.
 * - A ring fused on a side wants both its atoms pointing out; a ring run through by three atoms its middle one pointing in, by more
 *   pointing out.
 * - A double bond given cis or trans is kept.
 * - An amide wants its two ring atoms turning apart, a little, so the backbone zigzags.
 */
function peptideCosts(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[]): OutlineCosts {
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
      out[i] += double ? CO_OUT : sideSize(mol, inRing, a, b, GROUP_MOST) + (alphas.has(a) ? SIDE_CHAIN : 0);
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
  return {
    atom: (i, convex) => (convex ? wantIn[i] : out[i] + wantOut[i]),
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
  return (i) => {
    const a = ring[i];
    const fused = rings.filter((r) => r !== ring && r.includes(a) && r.filter((v) => inRing.has(v)).length >= 2);
    if (fused.some((r) => r.length !== 5)) return Infinity;
    if (fused.length) return 0;
    const exo = mol.neighbours[a].filter((b) => !inRing.has(b) && mol.el[b] !== "H" && !isMetal(mol.el[b]));
    if (!exo.length) return 1;
    if (exo.length === 1 && carbonyl(mol, ring, a)) return 3;
    if (alphas.has(a)) return Infinity;
    return 6;
  };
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
  // (its lactone's C=O never in: the lactone stands at the ring's lower left, its C=O pointing out of it)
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

const cache = new WeakMap<Molecule, Map<string, Point[][] | null>>();

/**
 * The outlines a macrocycle is offered in by its class, each its atoms in ring order, clockwise; null where it keeps the shapes it
 * has - every ring but a cyclic peptide's, and a peptide ring that shares three atoms or more with another large ring (two rings
 * sharing a path, as amanitin's). Kept for the molecule and ring.
 */
export function outlinesByClass(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[]): Point[][] | null {
  let known = cache.get(mol);
  if (!known) cache.set(mol, (known = new Map()));
  const key = ring.join(",");
  if (known.has(key)) return known.get(key)!;
  const found = drawnByClass(mol, ring, rings) ? peptideOutlines(mol, ring, rings, fixed) : null;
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
  return !rings.some((r) => r.length >= 9 && !same(r) && r.filter((a) => inRing.has(a)).length >= 3);
}

/** A cyclic peptide's outlines (`outlinesByClass`), the best `OFFERED`. */
function peptideOutlines(mol: Molecule, ring: readonly number[], rings: readonly (readonly number[])[], fixed: readonly RingDouble[]): Point[][] | null {
  const n = ring.length;
  const classesAll = atomClasses(mol);
  const classes = ring.map((a) => classesAll[a]);
  const costs = peptideCosts(mol, ring, rings, fixed);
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
  if (n % 2) outlines = oddOutlines(n, costs, hingeCostFor(mol, ring, rings), terms, OFFERED);
  else {
    const pool = latticeOutlines(n, costs, terms.area, 40);
    const k = rotationOrder(classes);
    for (const kk of [2, 3, 6]) if (k % kk === 0) pool.push(...symmetricOutlines(n, kk, costs, terms.area, 20));
    outlines = rerank(pool, terms, OFFERED);
  }
  return outlines.length ? outlines.map((o) => o.pts) : null;
}
