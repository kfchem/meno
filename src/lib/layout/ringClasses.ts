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
 */
import { type Point } from "./geometry";
import type { RingDouble } from "./macrocycle";
import { latticeOutlines, oddOutlines, rerank, rotationOrder, symmetricOutlines, type Outline, type OutlineCosts, type OutlineTerms } from "./outline";
import { isMetal, type Molecule } from "./perceive";
import { atomClasses, ringKey, ringRank } from "./ranks";

export type RingClass = "peptide" | "crown" | "macrolide" | "other";

/**
 * How many outlines a peptide ring is offered in, each grown by the engine and the drawing that reads best kept. Three: one alone
 * leaves gramicidin S, polymyxin B1 and daptomycin a worse drawing (each takes its second or third outline).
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

/**
 * Two rings of nine or more sharing a path, read as one ring and a bridge across its inside (`acrossOf`): `ring` the cycle drawn as
 * the ring, its atoms in order from the bridge's first end; `bridge` the third path between the two atoms where the paths part, from
 * one end on the ring to the other; `pair` the two rings it is read from.
 */
export type Across = { ring: number[]; bridge: number[]; pair: [readonly number[], readonly number[]] };

/** What a bridge's end pointing out of its ring costs (`acrossOutlines`): it points in, its bridge across the ring's inside. */
const END_OUT = 20;

/** What a crown's O (N, S) costs pointing out of its ring (`acrossOutlines`). */
const CROWN_HETERO_OUT = 2;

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
  const inP = new Set(p);
  const inQ = new Set(q);
  const shared = p.filter((a) => inQ.has(a));
  if (shared.length < 3) return null;
  if (rings.some((r) => r !== p && r !== q && (r.filter((a) => inP.has(a)).length >= 3 || r.filter((a) => inQ.has(a)).length >= 3))) return null;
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
const zigzagSpan = (m: number) => Math.hypot((m * Math.sqrt(3)) / 2, (m % 2) / 2);

/**
 * The outlines of a ring with a bridge across its inside (`acrossOf`), each its atoms in ring order, clockwise: found as its class
 * finds them - a cyclic peptide's, its side chains out (`peptideOutlines`); a crown's, its O, N and S in - with one cost more: the
 * bridge's two ends point into the ring, and stand about as far apart as the bridge reaches laid as a zigzag, so that it can be laid
 * across as a chain (`place`). The bridge's atoms are not counted as groups on the ring. Null where none keeps every held wish (a
 * double bond's cis or trans, a ring fused on a side pointing out), or the ring is read as neither.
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
  const base = peptideCosts(mol, ring, near, fixed);
  const costs: OutlineCosts = {
    atom: (i, convex) => base.atom(i, convex) + (convex ? (ends.includes(i) ? END_OUT : cls === "crown" && hetero(mol.el[ring[i]]) ? CROWN_HETERO_OUT : 0) : 0),
    pair: base.pair,
    place: (i, at) => (i === end ? SPAN * (Math.hypot(at.x, at.y) - span) ** 2 : 0),
  };
  const classesAll = atomClasses(mol);
  const classes = ring.map((a) => classesAll[a]);
  let terms: OutlineTerms;
  if (cls === "peptide") {
    const stiff = ring.map((a) => carbonylOut(mol, ring, a));
    const level = [...mol.residues.values()]
      .filter((r) => inRing.has(r.alpha) && ((!inRing.has(r.n) && r.previous >= 0) || (!inRing.has(r.carbonyl) && r.next >= 0)))
      .map((r) => ring.indexOf(r.alpha))
      .filter((i) => !ends.includes(i));
    terms = { area: 1, aspect: 2, target: 0.55, symmetry: 0.5, classes, groups: groupsOf(mol, ring, near), crowd: CROWD, crowdLeast: CROWD_LEAST, tieBreak: { at: stiff, weight: CO_OUT }, stiff, level };
  } else if (cls === "crown") terms = { area: 1, aspect: 0.5, target: 1, symmetry: 2, classes };
  else return null;
  let outlines: Outline[];
  if (n % 2) {
    // (an end never bends: its bridge leaves it along its bisector)
    const hinge = hingeCostFor(mol, ring, sides);
    outlines = oddOutlines(n, costs, (i) => (ends.includes(i) ? Infinity : hinge(i)), terms, OFFERED);
  } else {
    const pool = latticeOutlines(n, costs, terms.area, 40);
    // (those the same at each unit, all of them, each with its ends' place costed as the search does)
    const k = rotationOrder(classes);
    const placed = (o: Outline): Outline => ({ ...o, cost: o.cost + costs.place!(end, { x: o.pts[end].x - o.pts[0].x, y: o.pts[end].y - o.pts[0].y }) });
    for (const kk of [2, 3, 6]) if (k % kk === 0) pool.push(...symmetricOutlines(n, kk, costs, terms.area, Infinity).map(placed));
    outlines = rerank(pool, terms, OFFERED);
  }
  const kept = outlines.filter((o) => o.cost < HELD / 2);
  return kept.length ? kept.map((o) => o.pts) : null;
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
