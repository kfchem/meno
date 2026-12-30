/**
 * Growing a structure out from its frame: each bond placed by the rules for
 * the atom it leaves, and the choices those rules leave free - which way a
 * chain turns, which side a branch goes, which way round a ring system is
 * hung - settled first by the rules of reading order, then by trying the
 * other way wherever it would do better.
 */
import {
  add,
  angleOf,
  centroid,
  cross,
  dir,
  dist,
  mirror,
  rotate,
  splitOutside,
  splitWidestGap,
  sub,
  TIP_PAIR_HALF,
  wrap,
  type Point,
} from "./geometry";
import { metalSlots } from "./hapto";
import { chainCarries, endsOnChain } from "./mainChain";
import { isMetal, key, METAL_BOND, orderOf, squarePlanarMetal, straightThrough, threeRingTip, twoLonePairsOnFour, type Molecule } from "./perceive";
import { valencesAt } from "../chem/molecule";
import { arrangementOpen } from "../chem/identity";
import { isMacrocycle, MACROCYCLE } from "./ringSystem";
import { bridgedRings } from "../chem/perception/cages";
import { byStructure, ringKey, ringRank } from "./ranks";
import { backbone, backboneOnward, residueRuns, type Residue, type Residues } from "../chem/perception/residues";
import * as ownMath from "../ownMath";

/** How the frame is set: turned by a multiple of 60 degrees, and mirrored or not. */
/**
 * A way of setting a piece's frame down: turned, mirrored, and - where
 * the piece's root could be either of two ring systems alike in how
 * central and large they are - which one (`rootSystems`).
 */
export type Frame = {
  turn: number;
  mirrored: boolean;
  root?: number;
  /** For a root system that lies on the lattice no way round: its atom set straight up before the turn (`framesFor`). */
  ref?: number;
};

export const FRAMES: Frame[] = [false, true].flatMap((mirrored) =>
  [0, 1, 2, 3, 4, 5].map((k) => ({ turn: (k * Math.PI) / 3, mirrored })),
);


/** For each acyclic bond (by key, and which end), how many atoms lie beyond it - what an atom standing for the structure a group goes on into stands for among them (`LayoutAtom.beyond`). */
export function sidesOf(mol: Molecule): Map<string, number> {
  const out = new Map<string, number>();
  for (const [k] of mol.bondIndex) {
    if (mol.ringBonds.has(k)) continue;
    const [a, b] = k.split(",").map(Number);
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      const seen = new Set([from, to]);
      const todo = [to];
      while (todo.length) {
        const u = todo.pop()!;
        for (const v of mol.linked[u]) {
          if (!seen.has(v)) {
            seen.add(v);
            todo.push(v);
          }
        }
      }
      let past = 0;
      for (const [a, more] of mol.beyond) if (a !== from && seen.has(a)) past += more;
      out.set(`${from}>${to}`, seen.size - 1 + past);
    }
  }
  return out;
}

/**
 * Whether a longest path (`path`) goes on by three carbons at least on either side of the straight run its atom `i` is in, the first of
 * them no four-bonded one, nor the end of a row of double bonds with a branch on it, whose two groups lie alike about a level run: an
 * alkyne's two chains, or an allene's.
 */
function zigzagsPast(mol: Molecule, path: readonly number[], i: number): boolean {
  const past = (step: 1 | -1) => {
    let run = 0;
    while (straightThrough(mol, path[i + step * run])) run++;
    let carbons = 0;
    while (mol.el[path[i + step * (run + carbons)]] === "C") carbons++;
    const first = path[i + step * run];
    return { carbons, bonds: mol.neighbours[first].length, most: orderOf(mol, first, path[i + step * (run - 1)]) === 2 ? 2 : 3 };
  };
  return [past(-1), past(1)].every(({ carbons, bonds, most }) => carbons >= 3 && bonds <= most);
}

/**
 * The middle atom of a piece's longest path: where a structure with no ring
 * starts (a peptide's by its main chain instead: `mainChainOf`). Of paths as long, the one with carbon chain ends before a
 * heteroatom's, then by its ends' structure - never by which atom is listed
 * first; walked from its carbon end, else the end the structure puts first.
 */
function middleOfLongestPath(mol: Molecule, piece: number[]): { middle: number; path: number[] } {
  const bfs = (s: number) => {
    const d = new Map([[s, 0]]);
    const parent = new Map<number, number>();
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      for (const v of mol.neighbours[q[h]]) {
        if (!d.has(v)) {
          d.set(v, d.get(q[h])! + 1);
          parent.set(v, q[h]);
          q.push(v);
        }
      }
    }
    return { d, parent };
  };
  const same = byStructure(mol);
  const carbon = (v: number) => (mol.el[v] === "C" ? 1 : 0);
  // (an atom standing for what a group goes on into is no end: the chain runs on through it, before one as long that ends)
  const on = (v: number) => (mol.beyond.has(v) ? 1 : 0);
  let best: { a: number; b: number; length: number; parent: Map<number, number> } | null = null;
  for (const u of piece) {
    const { d, parent } = bfs(u);
    for (const [v, steps] of d) {
      if (v === u) continue;
      const length = steps + on(u) + on(v);
      // (each pair once, from a carbon end, as a chain is read - then the
      // end the structure puts first)
      const [a, b] = carbon(u) - carbon(v) > 0 || (carbon(u) === carbon(v) && same(u, v) < 0) ? [u, v] : [v, u];
      if (a !== u) continue;
      const better =
        !best ||
        length > best.length ||
        (length === best.length &&
          (carbon(a) + carbon(b) - carbon(best.a) - carbon(best.b) || same(best.a, a) || same(best.b, b)) > 0);
      if (better) best = { a, b, length, parent };
    }
  }
  if (!best) return { middle: piece[0], path: [piece[0]] };
  const path = [best.b];
  while (best.parent.has(path[path.length - 1])) path.push(best.parent.get(path[path.length - 1])!);
  path.reverse();
  return { middle: path[Math.floor((path.length - 1) / 2)], path };
}

export type Grown = Map<number, Point>;

/**
 * Lays out one connected piece with its frame set as `frame`: the largest
 * ring system (or, with no ring, the middle of the longest chain) placed
 * first, and everything else grown out from it.
 */
export function grow(
  mol: Molecule,
  piece: number[],
  local: Map<number, Map<number, Point>>,
  frame: Frame,
  sides: Map<string, number>,
  hints: Map<number, Map<number, Point>> = new Map(),
  upright: ReadonlySet<number> = new Set(),
  /** Groups set exactly where their hint puts them, not a bond off along it: a group on a sugar's chair, on the chair's place for it. */
  exact: ReadonlySet<number> = new Set(),
): Grown {
  const pos: Grown = new Map();
  const queue: number[] = [];
  // a ring's atom bound face-on: what hangs from it lies in the ring's plane,
  // foreshortened as the ring is - where its hint puts it, not a bond off
  const faceOn = new Set(mol.eta.flatMap((e) => e.atoms));
  // how each ring system's own frame was set down: to carry its hints over
  const transforms = new Map<number, (p: Point) => Point>();
  const setFrame = (p: Point): Point => {
    const q = frame.mirrored ? { x: -p.x, y: p.y } : p;
    return rotate(q, frame.turn);
  };

  // a complex is grown from its metal, its ligands round it as the metal's
  // slots have them (section 7)
  const centre = metalCentre(mol, piece);
  const root = centre == null ? (frame.root ?? rootSystem(mol, piece)) : -1;
  if (centre != null) {
    pos.set(centre, { x: 0, y: 0 });
    const weight = (l: number) => sides.get(`${centre}>${l}`) ?? 1;
    const [first, ...rest] = [...mol.neighbours[centre]].sort((p, q) => weight(q) - weight(p) || byStructure(mol)(p, q));
    // (a centre held as the X - drawn so, or surely square planar - its first bond 45 degrees round: the X grown as the X)
    const start = setFrameAngle(frame, squareXAt(mol, centre) ? Math.PI / 4 : 0);
    const placed: [number, number][] = [[first, start], ...atMetal(mol, sides, centre, first, start, rest)];
    for (const [child, t] of placed) placeChild(mol, pos, local, queue, centre, child, t, transforms, hints, upright);
    queue.push(centre);
  } else if (root >= 0) {
    const L = local.get(root)!;
    const c = centroid([...L.values()]);
    // (a frame that lies on the lattice no way round turned first so that
    // the atom the frame names points straight up, not wherever its ring's
    // first atom was put: the frames are turned from there)
    const ref = frame.ref ?? -1;
    const base = ref >= 0 ? Math.PI / 2 - angleOf(sub(L.get(ref)!, c)) : 0;
    // a cage drawn in perspective stays upright, as it was drawn
    const set = upright.has(root) ? (p: Point) => p : (p: Point) => setFrame(rotate(p, base));
    transforms.set(root, (p) => set(sub(p, c)));
    for (const [a, p] of L) pos.set(a, set(sub(p, c)));
    queue.push(...mol.systems[root].atoms);
  } else {
    // (a chain compound with its rings on its side chains grown from the middle of its main chain, as one with none is from its longest)
    const chain = mainChainOf(mol, piece);
    const { middle, path } = chain ? { middle: middleOffRings(mol, chain), path: chain } : middleOfLongestPath(mol, piece);
    pos.set(middle, { x: 0, y: 0 });
    // the longest chain level through the middle, the middle at a peak;
    // anything else on it straight up
    const i = path.indexOf(middle);
    const along = [path[i - 1], path[i + 1]].filter((v) => v != null);
    const others = mol.neighbours[middle].filter((v) => !along.includes(v));
    const deg = mol.neighbours[middle].length;
    // (a cross, or the O between two, square to the page, the chain straight
    // through it and a double-bonded O above)
    const cross = isCross(mol, middle);
    // (a main-group centre of four single bonds and two lone pairs, square planar - XeF4: the X, its bonds 45 degrees off the axes)
    const squareX = deg === 4 && squareXAt(mol, middle);
    const between = deg === 2 && along.length === 2 && along.every((v) => isCross(mol, v));
    // (an atom straight through - between two double bonds that leave it no
    // lone pair, or by a triple one: an allene's, a ketene's, CO2's middle -
    // as it is in a chain; SO2's S, with its lone pair, bent)
    const linear = along.length === 2 && straightThrough(mol, middle);
    // (in a long chain that goes on either side of it as a zigzag, along one of the zigzag's bonds, so that the chain lies level)
    const aslant = linear && zigzagsPast(mol, path, i);
    // (a trident fanned, the bond into it level to the right)
    const fanEnds = tridentEnds(mol, middle);
    const fan = fanEnds ? mol.neighbours[middle].find((v) => !fanEnds.includes(v))! : -1;
    const slots =
      deg === 1
        ? [0]
        : fan >= 0
          ? [0, Math.PI, (2 * Math.PI) / 3, (4 * Math.PI) / 3]
          : between || linear
            ? aslant
              ? [(5 * Math.PI) / 6, -Math.PI / 6]
              : [Math.PI, 0]
            : cross && along.length === 2
              ? [Math.PI, 0, Math.PI / 2, -Math.PI / 2]
              : deg === 2
                ? [(-150 * Math.PI) / 180, (-30 * Math.PI) / 180]
                : deg === 3
                  ? [(-150 * Math.PI) / 180, (-30 * Math.PI) / 180, Math.PI / 2]
                  : squareX
                    ? splitWidestGap([], deg, (5 * Math.PI) / 4)
                    : splitWidestGap([], deg, Math.PI);
    if (cross) others.sort((u, v) => orderOf(mol, middle, v) - orderOf(mol, middle, u));
    let order = fan >= 0 ? [fan, ...mol.neighbours[middle].filter((v) => v !== fan)] : [...along, ...others];
    let ways = order.map((_, k) => setFrameAngle(frame, slots[k] ?? slots[slots.length - 1]));
    if (deg === 4 && isFourCentre(mol, middle)) {
      // a stereocentre's four bonds (ST-1.1.1): the two in the page below,
      // a third of a turn apart, the two to be wedged above, a sixth apart;
      // turned the least way, a twelfth of a turn at a time, that keeps
      // all four off the page's axes as the frame sets them
      const { plain, wedged } = centreRoles(mol, sides, middle);
      order = [...plain, ...wedged];
      ways = fourCentreRoot((t) => setFrameAngle(frame, t));
    }
    order.forEach((v, k) => placeChild(mol, pos, local, queue, middle, v, ways[k], transforms, hints, upright));
    queue.push(...order);
  }

  // (a peptide's main chain as it is laid level (`levelChainOf`) carried on through each of its alpha carbons, from whichever atom of the
  // chain it is reached by: glutathione's through its glutamate, from its side chain on to its N)
  const levelHere = levelChainOf(mol, piece)?.chain ?? [];
  const onward = (a: number, from: number): number | null => {
    const i = levelHere.indexOf(a);
    if (!mol.residues.has(a) || i <= 0 || i + 1 >= levelHere.length) return null;
    return levelHere[i - 1] === from ? levelHere[i + 1] : levelHere[i + 1] === from ? levelHere[i - 1] : null;
  };

  for (let h = 0; h < queue.length; h++) {
    const a = queue[h];
    const children = mol.neighbours[a].filter((v) => !pos.has(v));
    if (!children.length) continue;
    const placed = mol.neighbours[a].filter((v) => pos.has(v));
    const at = pos.get(a)!;
    const taken = placed.map((v) => angleOf(sub(pos.get(v)!, at)));
    // a cage's bonds out go where the solid puts them
    const hinted = hints.get(a);
    const T = transforms.get(mol.systemOf[a]);
    const byHint: [number, number][] = [];
    if (hinted && T) {
      for (const c of children) {
        const h = hinted.get(c);
        if (h) byHint.push([c, angleOf(sub(T(h), at))]);
      }
    }
    // an upright cage hung from here comes in along its own bond out, as
    // it is drawn: that bond's way is set by the cage, not by this atom
    for (const c of children) {
      const s = mol.systemOf[c];
      const back = hints.get(c)?.get(a);
      if (s < 0 || !upright.has(s) || !back || byHint.some(([h]) => h === c)) continue;
      byHint.push([c, angleOf(sub(local.get(s)!.get(c)!, back))]);
    }
    // a metal bonded to another atom placed already - a chelate closing
    // through it (dppf's P and P on Pd): at the apex over the two, its bonds
    // as long as a square angle there asks, a bond at least, on the side
    // away from what is placed
    const closing: [number, number][] = [];
    for (const c of children) {
      const other = mol.neighbours[c].find((v) => v !== a && pos.has(v));
      if (!isMetal(mol.el[c]) || mol.systemOf[c] >= 0 || other == null || byHint.some(([h]) => h === c)) continue;
      const p2 = pos.get(other)!;
      const mid = { x: (at.x + p2.x) / 2, y: (at.y + p2.y) / 2 };
      const half = dist(at, p2) / 2;
      const height = half >= Math.SQRT1_2 ? half : Math.sqrt(Math.max(0, 1 - half * half));
      const across = rotate(sub(p2, at), Math.PI / 2);
      const unit = { x: across.x / (2 * half || 1), y: across.y / (2 * half || 1) };
      const rest = [...pos.values()];
      const centre = centroid(rest);
      const toward = (p: Point) => (p.x - centre.x) * unit.x + (p.y - centre.y) * unit.y;
      const sign = toward(add(mid, unit)) >= toward(add(mid, { x: -unit.x, y: -unit.y })) ? 1 : -1;
      const apex = { x: mid.x + sign * unit.x * height, y: mid.y + sign * unit.y * height };
      pos.set(c, apex);
      queue.push(c);
      closing.push([c, angleOf(sub(apex, at))]);
    }
    const rest = children.filter((c) => !byHint.some(([h]) => h === c) && !closing.some(([h]) => h === c));
    const assigned = rest.length
      ? assign(mol, pos, sides, a, placed, [...taken, ...byHint.map(([, t]) => t), ...closing.map(([, t]) => t)], rest, onward)
      : [];
    for (const [child, t] of [...byHint, ...assigned]) {
      const h = (faceOn.has(a) || exact.has(child)) && mol.systemOf[child] < 0 && T ? hinted?.get(child) : undefined;
      if (h) {
        pos.set(child, T!(h));
        queue.push(child);
        continue;
      }
      placeChild(mol, pos, local, queue, a, child, t, transforms, hints, upright, sides);
    }
  }
  return pos;
}

/**
 * The metal a complex is grown from, its ligands round it: the most-bonded
 * metal, where there are several - where no ring runs through the metal (a
 * chelate through a ferrocene, dppf's, is closed at the metal instead);
 * undefined for a piece with none.
 */
function metalCentre(mol: Molecule, piece: number[]): number | undefined {
  const open = (m: number) =>
    mol.neighbours[m].every((l) => !sideAtoms(mol, m, l).some((v) => v !== l && mol.neighbours[m].includes(v)));
  return piece
    .filter((a) => isMetal(mol.el[a]) && mol.systemOf[a] < 0 && mol.neighbours[a].length >= 2 && open(a))
    .sort((p, q) => mol.neighbours[q].length - mol.neighbours[p].length || byStructure(mol)(p, q))[0];
}

/**
 * The ring system a piece is built round, its frame: the one nearest all
 * the rest of it (atorvastatin's pyrrole, not one of its phenyls), and of
 * those the largest; -1 for a piece with no ring.
 */
export function rootSystem(mol: Molecule, piece: number[]): number {
  return rootSystems(mol, piece)[0] ?? -1;
}

/**
 * The ring systems a piece may be grown from: the one nearest all the
 * rest, then the largest - and, where two or more are as near and as
 * large and not alike (`ringKey`), each of them, the frames tried from
 * each (`framesFor`); of systems alike, the one first by canonical rank.
 */
export function rootSystems(mol: Molecule, piece: number[]): number[] {
  const systemsHere = [...new Set(piece.map((a) => mol.systemOf[a]).filter((s) => s >= 0))];
  if (!systemsHere.length || mainChainOf(mol, piece)) return [];
  const reach = (s: number) => {
    const d = new Map<number, number>();
    const q = [...mol.systems[s].atoms];
    q.forEach((a) => d.set(a, 0));
    for (let h = 0; h < q.length; h++) {
      for (const v of mol.neighbours[q[h]]) {
        if (!d.has(v)) {
          d.set(v, d.get(q[h])! + 1);
          q.push(v);
        }
      }
    }
    return Math.max(...d.values());
  };
  const far = new Map(systemsHere.map((s) => [s, reach(s)]));
  const rank = (p: number, q: number) =>
    far.get(p)! - far.get(q)! ||
    mol.systems[q].atoms.length - mol.systems[p].atoms.length ||
    mol.systems[q].rings.length - mol.systems[p].rings.length;
  const keyOf = (s: number) => ringKey(mol, mol.systems[s].atoms);
  const sorted = systemsHere.sort(
    (p, q) => rank(p, q) || (keyOf(p) < keyOf(q) ? -1 : keyOf(p) > keyOf(q) ? 1 : ringRank(mol, mol.systems[p].atoms) - ringRank(mol, mol.systems[q].atoms)),
  );
  const out: number[] = [];
  for (const s of sorted) {
    if (rank(s, sorted[0]) !== 0) break;
    if (!out.some((o) => keyOf(o) === keyOf(s))) out.push(s);
  }
  return out;
}

/**
 * The main chain a chain compound is grown from, rather than from a ring
 * or the middle of its longest line:
 * a peptide's longest run of residues, two or more (the core's, lib/chem/
 * perception/residues), N, alpha carbon and C(=O) of each in turn, where
 * none of them is in a ring but a proline's (`onProlineRing`) and every
 * other ring of the piece is a small one on a side chain - aspartame's
 * phenyl on its phenylalanine - so that the main chain carries the zigzag,
 * level, through its prolines, and the rings hang from it, as a peptide is
 * drawn. A peptide with no ring at all by the main chain it is laid level
 * by (`levelChainOf`: glutathione's through its glutamate's side chain) -
 * its longest line may run out through a lipidated lysine's side chain,
 * and grown along that half the main chain is a branch and folds into the
 * other half's side chains. Null for any other piece: an amino acid alone
 * (tryptophan is drawn from its indole, its backbone hung from it as an
 * amino acid's is), a cyclic peptide, a ring of another size on the main
 * chain (pipecolic acid's), a ring on no side chain.
 */
function mainChainOf(mol: Molecule, piece: number[]): number[] | null {
  const ringed = piece.filter((v) => mol.systemOf[v] >= 0);
  if (!ringed.length) return levelChainOf(mol, piece)?.chain ?? null;
  const here = new Set(piece);
  const runs = residueRuns(mol.residues).filter((run) => here.has(run[0]) && run.length >= 2);
  if (!runs.length) return null;
  const run = runs.reduce((best, r) => (r.length > best.length ? r : best));
  const chain = run.flatMap((alpha) => {
    const r = mol.residues.get(alpha)!;
    return [r.n, alpha, r.carbonyl];
  });
  // (no ring on it but a proline's, on its own N and alpha carbon)
  const prolines = new Set(run.map((alpha) => mol.residues.get(alpha)!).flatMap((r) => (onProlineRing(mol, r) ? [r.n, r.alpha] : [])));
  if (chain.some((v) => mol.systemOf[v] >= 0 && !prolines.has(v))) return null;
  // (what hangs from the run's side chains, not passing through the chain)
  const onChain = new Set(chain);
  const side = new Set<number>();
  const q = run.flatMap((alpha) => mol.residues.get(alpha)!.side);
  q.forEach((v) => side.add(v));
  for (let h = 0; h < q.length; h++) {
    for (const v of mol.neighbours[q[h]]) {
      if (side.has(v) || onChain.has(v)) continue;
      side.add(v);
      q.push(v);
    }
  }
  const small = (v: number) => mol.ringsOf[v].every((r) => mol.rings[r].length < MACROCYCLE);
  return ringed.every((v) => (side.has(v) || prolines.has(v)) && small(v)) ? chain : null;
}

/**
 * Whether a residue is on a proline's ring: its N and its alpha carbon side by side on one pentagon, the only ring of each, its carbonyl
 * carbon off it - proline, hydroxyproline.
 */
export function onProlineRing(mol: Molecule, r: Residue): boolean {
  const [ring, ...more] = mol.ringsOf[r.alpha];
  return (
    ring != null &&
    !more.length &&
    mol.rings[ring].length === 5 &&
    mol.ringsOf[r.n].length === 1 &&
    mol.ringsOf[r.n][0] === ring &&
    !mol.ringsOf[r.carbonyl].includes(ring)
  );
}

/**
 * The atom of a main chain (`mainChainOf`) a peptide is grown from: its middle one, or where that is on a proline's ring or has four
 * bonds to heavy atoms (alpha-aminoisobutyric acid's alpha carbon) the nearest to it that is and has neither, the N end's side first -
 * the carbonyl carbon of every residue. Grown from an atom of the ring, the chain's bonds were set there as on any chain atom, and the
 * ring laid to fit them, its pentagon lost; grown from an atom of four bonds, the chain's two were set at a right angle, as two arms of
 * the cross its four make, not straight through it.
 */
function middleOffRings(mol: Molecule, chain: readonly number[]): number {
  const middle = Math.floor((chain.length - 1) / 2);
  const from = (k: number) => Math.abs(k - middle);
  const starts = (v: number) => mol.systemOf[v] < 0 && mol.neighbours[v].length < 4;
  return chain[[...chain.keys()].filter((k) => starts(chain[k])).sort((p, q) => from(p) - from(q) || p - q)[0]];
}

/**
 * A peptide's main chain as the layout lays it level (engine's `laidOutOnce`; on a piece with a macrocycle, as a zigzag on from the
 * ring, not level: `tailLaid`): of the piece's peptides' main chains (the core's `backbone`, lib/chem/perception/residues: from the N
 * end's N to the C end's carbonyl carbon through every alpha carbon - glutathione's from its glutamate's N, along its side chain), the
 * longest stretch that lies on no ring closing the chain on itself - a macrocycle, or a ring through a peptide bond (a
 * diketopiperazine's) - with two alpha carbons on it or more: a linear peptide's whole main chain, its N end's N and its C end's
 * carbonyl carbon its ends, each side chain a branch however long; the tail of a cyclic one (oxytocin's Pro-Leu-Gly-NH2). Proline's N
 * and alpha carbon, on a small ring of their own, are on it. Null where there is none: an amino acid alone, a cyclic peptide with no
 * tail of two residues.
 */
export function levelChainOf(mol: Molecule, piece: number[]): { chain: number[] } | null {
  if (!mol.residues.size) return null;
  const here = new Set(piece);
  let best: { chain: number[]; alphas: number } | null = null;
  for (const run of residueRuns(mol.residues)) {
    if (!here.has(run[0])) continue;
    const chain = levelStretchOf(mol.residues, run, (v) => mol.ringsOf[v].map((r) => mol.rings[r]));
    const alphas = chain ? chain.filter((a) => mol.residues.has(a)).length : 0;
    if (chain && (!best || alphas > best.alphas)) best = { chain, alphas };
  }
  return best && { chain: best.chain };
}

/**
 * Of a run's main chain (`backbone`), the longest stretch on no ring closing the chain on itself - a ring of `MACROCYCLE` atoms or more,
 * or one through a bond joining two residues along it, a peptide bond or a side chain's to the next residue's N (a diketopiperazine's, a
 * beta-lactam's) - by its alpha carbons, two or more (`levelChainOf`; the reading order's measure of an amino acid's NH2, metrics). Null
 * where none has two. Each atom's rings, as atom lists, by `ringsAt`.
 */
export function levelStretchOf(residues: Residues, run: readonly number[], ringsAt: (v: number) => readonly (readonly number[])[]): number[] | null {
  const core = backbone(residues, run);
  // (each bond joining two residues along it, by its C(=O) and its N)
  const links = core.flatMap((c, i) => (i > 0 && [...residues.values()].some((r) => r.n === c && r.alpha === core[i + 1]) ? [[core[i - 1], c]] : []));
  const closing = (ring: readonly number[]) => ring.length >= MACROCYCLE || links.some(([c, n]) => ring.includes(c) && ring.includes(n));
  const off = (v: number) => ringsAt(v).some(closing);
  let best: { chain: number[]; alphas: number } | null = null;
  let from = 0;
  for (let i = 0; i <= core.length; i++) {
    if (i < core.length && !off(core[i])) continue;
    const chain = core.slice(from, i);
    from = i + 1;
    const alphas = chain.filter((a) => residues.has(a)).length;
    if (alphas < 2 || (best && alphas <= best.alphas)) continue;
    best = { chain, alphas };
  }
  return best && best.chain;
}

/** The residue of a piece that is an amino acid alone (the core's `alone`: lib/chem/perception/residues) - its only residue; null for none. */
function aloneIn(mol: Molecule, piece: number[]): Residue | null {
  if (!mol.residues.size) return null;
  const here = new Set(piece);
  const residues = [...mol.residues.values()].filter((r) => here.has(r.alpha));
  return residues.length === 1 && residues[0].alone ? residues[0] : null;
}

/**
 * An amino acid alone laid with its backbone level, as a peptide's main chain is (engine's `laidOutOnce`): where its N, alpha carbon and
 * carbonyl carbon are on no ring and its one side chain, on no ring at its first atom, carries a ring system - the ring the piece is
 * grown from - that first atom, the alpha carbon and the carbonyl carbon, in order: laid level, the alpha carbon low, its NH2 straight
 * down and its C=O up, as the amino acids grown along their chains lie; the ring turned to fit the backbone, not the backbone to the
 * ring's way out (tryptophan's indole, which lies on the lattice by its six-ring, its bond out of the five-ring off it). Null for any
 * other piece: an amino acid with no ring, which its own chain lays level, or one with its alpha carbon on a ring or bonded to one.
 */
export function loneBackboneOf(mol: Molecule, piece: number[]): number[] | null {
  const r = aloneIn(mol, piece);
  if (!r || r.side.length !== 1 || [r.n, r.alpha, r.carbonyl, r.side[0]].some((v) => mol.systemOf[v] >= 0)) return null;
  return piece.some((v) => mol.systemOf[v] >= 0) ? [r.side[0], r.alpha, r.carbonyl] : null;
}

/**
 * An amino acid alone on a ring of its own (engine's `laidOutOnce`): its N and alpha carbon on one small ring, the piece's only one, with
 * nothing on it but the carboxyl and single atoms (proline, pipecolic acid; not kainic acid, with its side chains on the ring): drawn as
 * a lone amino acid is, its carboxyl on the right, 30 degrees above level from the alpha carbon, its C=O up, and its ring on the left
 * with its N low. Null for any other piece.
 */
export function ringAminoAcidOf(mol: Molecule, piece: number[]): Residue | null {
  const r = aloneIn(mol, piece);
  if (!r || mol.systemOf[r.alpha] < 0 || mol.systemOf[r.carbonyl] >= 0 || mol.systemOf[r.n] !== mol.systemOf[r.alpha]) return null;
  const sys = mol.systems[mol.systemOf[r.alpha]];
  if (sys.rings.length !== 1 || mol.rings[sys.rings[0]].length >= MACROCYCLE) return null;
  const ring = new Set(sys.atoms);
  const carboxyl = new Set([r.carbonyl, ...mol.neighbours[r.carbonyl]]);
  // (each atom off the ring the carboxyl's, or a single atom on it: bonded to the ring alone)
  return piece.every((v) => ring.has(v) || carboxyl.has(v) || mol.el[v] === "H" || mol.neighbours[v].every((w) => ring.has(w))) &&
    mol.systems.every((s) => s === sys || !s.atoms.some((v) => piece.includes(v)))
    ? r
    : null;
}

/**
 * Whether a piece's root system lies on the lattice no way round - its
 * rings all fives and sevens, proline's pyrrolidine - with no metal to
 * set it (`framesFor`).
 */
function offLattice(mol: Molecule, piece: number[], root: number): boolean {
  const sys = mol.systems[root];
  return (
    sys.rings.every((r) => mol.rings[r].length === 5 || mol.rings[r].length === 7) &&
    metalCentre(mol, piece) == null &&
    !sys.atoms.some((a) => isMetal(mol.el[a]) || mol.el[a] === "*")
  );
}


/**
 * The ways of setting a piece's frame down: turned by sixty degrees at a
 * time, and mirrored - and, for a frame of squares and no hexagons (a
 * penam), by thirty degrees at a time, the square's sides able to lie
 * level and upright either way round. So too for a frame of rings that
 * lie on the lattice no way round - fives and sevens, proline's
 * pyrrolidine - set on it only by its bonds out: the bonds out of one
 * atom alone can lie on the lattice, so it is set with each atom that has
 * bonds out in turn straight up (`ref`), and turned by thirty degrees from
 * there - not from where its ring's first atom was put, which went by the
 * order of the atoms (proline's carboxyl, off another atom, never lay
 * level). (Not where a metal sets the frame: a complex grown from its
 * metal, or a frame with a metal in it - PdCl2(dppf)'s.) And from each
 * root system there may be (`rootSystems`).
 */
export function framesFor(mol: Molecule, piece: number[]): Frame[] {
  const roots = rootSystems(mol, piece);
  if (!roots.length) return FRAMES;
  return roots.flatMap((root) => {
    const sys = mol.systems[root];
    const sizes = sys.rings.map((r) => mol.rings[r].length);
    const squares = sizes.includes(4) && !sizes.includes(6);
    // (a three lies on the lattice as a six does; an eight and a macrocycle are shaped on it)
    const off = offLattice(mol, piece, root);
    const frames =
      squares || off
        ? [false, true].flatMap((mirrored) => Array.from({ length: 12 }, (_, k) => ({ turn: (k * Math.PI) / 6, mirrored })))
        : FRAMES;
    // (a frame that lies on the lattice no way round set with each atom
    // that has bonds out of it in turn straight up - the bonds out of one
    // atom alone can lie on the lattice - rather than wherever its ring's
    // first atom was put)
    const inSys = new Set(sys.atoms);
    const refs = off ? sys.atoms.filter((a) => mol.neighbours[a].some((v) => !inSys.has(v))) : [];
    const each = refs.length ? refs.flatMap((ref) => frames.map((f) => ({ ...f, ref }))) : off ? frames.map((f) => ({ ...f, ref: [...sys.atoms].sort(byStructure(mol))[0] })) : frames;
    return roots.length > 1 ? each.map((f) => ({ ...f, root })) : each;
  });
}

function setFrameAngle(frame: Frame, t: number): number {
  const v = dir(t);
  const q = frame.mirrored ? { x: -v.x, y: v.y } : v;
  return angleOf(q) + frame.turn;
}

/**
 * The ways out of ring atom `a` (`slots`), turned together, within the room
 * outside its rings, away from an atom of its own ring system it is not
 * bonded to that one of them would end by - as at a narrow gap between
 * rings, three five-membered rings round one atom leaving 36 degrees
 * (bilobalide's C4 and C9, either side of theirs): each centre's groups
 * leaning out of the gap, as chemists draw them, not into each other.
 */
function leanAway(mol: Molecule, pos: Grown, a: number, taken: readonly number[], slots: number[]): number[] {
  const at = pos.get(a)!;
  // (not in a bridged system laid flat, its gaps where a bridge was pressed
  // into the page - tetrodotoxin's)
  const rings = mol.systems[mol.systemOf[a]].rings.map((r) => mol.rings[r]);
  if (bridgedRings(rings)) return slots;
  // (an atom across a narrow gap: bonded with `a` to one atom, the two
  // bonds under 45 degrees apart)
  const near: Point[] = [];
  for (const c of mol.neighbours[a]) {
    const pc = pos.get(c);
    if (!pc || mol.systemOf[c] !== mol.systemOf[a]) continue;
    for (const b of mol.neighbours[c]) {
      const pb = pos.get(b);
      if (b === a || !pb || mol.systemOf[b] !== mol.systemOf[a] || mol.neighbours[a].includes(b)) continue;
      const apart = Math.abs(wrap(angleOf(sub(pb, pc)) - angleOf(sub(at, pc))));
      if (apart < (45 * Math.PI) / 180) near.push(pb);
    }
  }
  if (!near.length) return slots;
  const room = (ts: readonly number[]) => Math.min(...ts.flatMap((t) => near.map((p) => dist(p, add(at, dir(t))))));
  if (room(slots) >= 0.9) return slots;
  // (each way kept 35 degrees clear of the atom's own bonds)
  const clear = (t: number) => taken.every((u) => Math.abs(wrap(t - u)) >= (35 * Math.PI) / 180);
  let best = slots;
  let bestRoom = room(slots);
  for (const deg of [10, -10, 20, -20, 30, -30, 40, -40]) {
    const turned = slots.map((t) => t + (deg * Math.PI) / 180);
    if (!turned.every(clear)) continue;
    const r = room(turned) - 0.005 * Math.abs(deg);
    if (r > bestRoom + 1e-9) {
      best = turned;
      bestRoom = r;
    }
  }
  return best;
}

/**
 * The pi system a star stands for, where it is bound to a metal and makes
 * no ring - an alkene's two atoms, an allyl's three, in no ring (`open`),
 * the atom the star is bonded to first - or null.
 */
function openPi(mol: Molecule, star: number): number[] | null {
  const pi = mol.open?.get(star);
  if (!pi || mol.systemOf[star] >= 0 || pi.length > 3 || pi.some((v) => mol.systemOf[v] >= 0)) return null;
  return mol.neighbours[star].some((v) => isMetal(mol.el[v])) ? pi : null;
}

/** Which child goes which way from atom `a`. */
export function assign(
  mol: Molecule,
  pos: Grown,
  sides: Map<string, number>,
  a: number,
  placed: number[],
  taken: number[],
  children: number[],
  /** Which neighbour carries a peptide's main chain laid level on through an alpha carbon on it, from the one it was reached by; null off it. */
  onward: (a: number, from: number) => number | null = () => null,
): [number, number][] {
  const at = pos.get(a)!;
  const k = children.length;
  const weight = (c: number) => sides.get(`${a}>${c}`) ?? 1;
  // (the heaviest first; of branches as heavy, by structure - a single bond
  // before a double one, then by what the atoms are - never by which is
  // listed first: improve tries the other way round)
  const same = byStructure(mol);
  const byWeight = [...children].sort((p, q) => weight(q) - weight(p) || orderOf(mol, a, p) - orderOf(mol, a, q) || same(p, q));

  if (isMetal(mol.el[a]) && mol.systemOf[a] < 0 && placed.length === 1) {
    return atMetal(mol, sides, a, placed[0], taken[0], children);
  }

  // A pi system bound to a metal that makes no ring - an alkene's C=C, an
  // allyl - across the metal's bond, its centre where the star is: a C=C
  // square to the bond, as chemists draw an alkene's complex, an allyl
  // bent round with its middle atom away from the metal - not hung from
  // the star end on, a chain, the metal's bond drawn to its far middle
  // (Karstedt's catalyst's lines from Pt across its vinyl groups).
  if (placed.length === 1 && openPi(mol, a) && k === 1 && isMetal(mol.el[placed[0]])) {
    const p = taken[0];
    return [[children[0], openPi(mol, a)!.length === 2 ? p + Math.PI / 2 : p + Math.PI]];
  }
  const pi = placed.length === 1 ? openPi(mol, placed[0]) : null;
  if (pi && pi[0] === a) {
    const p = taken[0];
    const metal = mol.neighbours[placed[0]].find((v) => v !== a && pos.has(v));
    // (what the pi system's atoms carry, away from the metal)
    const away = (t: number) => (metal == null ? 0 : -dist(add(at, dir(t)), pos.get(metal)!));
    const ends = pi.slice(1).filter((v) => children.includes(v));
    const rest = byWeight.filter((c) => !ends.includes(c));
    if (pi.length === 2) {
      const slots = [p + Math.PI + Math.PI / 3, p + Math.PI - Math.PI / 3].sort((u, v) => away(u) - away(v));
      return [...ends.map((e): [number, number] => [e, p]), ...rest.map((c, i): [number, number] => [c, slots[i % 2]])];
    }
    return [
      ...ends.map((e, i): [number, number] => [e, p + (i ? -1 : 1) * (Math.PI / 3)]),
      ...rest.map((c, i): [number, number] => [c, p + Math.PI + (i - (rest.length - 1) / 2) * (Math.PI / 3)]),
    ];
  }

  if (mol.systemOf[a] >= 0 || placed.length !== 1) {
    // a ring atom: the room outside the rings split evenly, the heaviest
    // branch nearest straight out
    // (a macrocycle's centre is not counted: at a zigzag corner the
    // substituent takes the wider side, inside the macrocycle or out)
    const centres = mol.ringsOf[a]
      .filter((r) => !isMacrocycle(mol, mol.rings[r]))
      .map((r) => angleOf(sub(centroid(mol.rings[r].map((v) => pos.get(v)!)), at)));
    // A metal in a ring (a chelate's): its ligands out of the ring evenly
    // over the room outside it, the one it was reached by among them - not
    // the rest crowded into the widest gap that one leaves (Hoveyda-Grubbs
    // II's two Cl together on one side of its carbene, by the mesityl's
    // methyl, the other side bare).
    const own = placed.filter((v) => mol.systemOf[v] === mol.systemOf[a]);
    // (a six-bond metal whose chelates' donors stand on its spokes - three lines through it, 60 degrees apart (ringSystem metalHub) -
    // has its other ligands on the spokes left free: the heaviest first, nearest the middle of those left;
    // (and a four-bond one with a chelate - Pt(en)Cl2 - its other two on the right angles left)
    const nSpokes = mol.neighbours[a].length;
    if (isMetal(mol.el[a]) && mol.systemOf[a] >= 0 && (nSpokes === 6 || nSpokes === 4) && own.length >= 2) {
      const grid = (2 * Math.PI) / nSpokes;
      const ownAt = own.map((v) => angleOf(sub(pos.get(v)!, at)));
      const onGrid = ownAt.every((t) => Math.abs(wrap(t - ownAt[0] - grid * Math.round(wrap(t - ownAt[0]) / grid))) < 1e-3);
      if (onGrid) {
        const taken = placed.map((v) => angleOf(sub(pos.get(v)!, at)));
        const spokes = Array.from({ length: nSpokes }, (_, k) => ownAt[0] + k * grid).filter((t) => taken.every((u) => Math.abs(wrap(t - u)) > grid / 2));
        if (spokes.length >= k) {
          const mid = ownMath.atan2(
            spokes.reduce((t, u) => t + ownMath.sin(u), 0),
            spokes.reduce((t, u) => t + ownMath.cos(u), 0),
          );
          const byCentre = [...spokes].sort((p, q) => Math.abs(wrap(p - mid)) - Math.abs(wrap(q - mid)));
          return acrossAsGiven(mol, pos, a, byWeight.map((c, i) => [c, byCentre[i]]));
        }
      }
    }
    if (isMetal(mol.el[a]) && mol.systemOf[a] >= 0 && own.length >= 2 && own.length < placed.length) {
      const ownAt = own.map((v) => angleOf(sub(pos.get(v)!, at)));
      // (two evenly as well, a third of the room apart - not a
      // gem-dimethyl's pair, 60 degrees apart: from three quarters' split)
      const total = k + placed.length - own.length;
      const q = total === 2 ? splitOutside(ownAt, centres, 3) : null;
      const all = q ? [q[0] + (q[1] - q[0]) / 3, q[2] - (q[1] - q[0]) / 3] : splitOutside(ownAt, centres, total);
      const inAt = placed.filter((v) => !own.includes(v)).map((v) => angleOf(sub(pos.get(v)!, at)));
      const free = [...all];
      for (const t of inAt) free.splice(free.reduce((b, u, i) => (Math.abs(wrap(u - t)) < Math.abs(wrap(free[b] - t)) ? i : b), 0), 1);
      const mid = all.reduce((sum, t) => sum + t, 0) / all.length;
      const byCentre = [...free].sort((p, q) => Math.abs(wrap(p - mid)) - Math.abs(wrap(q - mid)));
      return acrossAsGiven(mol, pos, a, byWeight.map((c, i) => [c, byCentre[i]]));
    }
    // (a pair on the tip of a three-membered ring fused on another: 90 degrees apart, `TIP_PAIR_HALF`)
    const even = mol.systemOf[a] >= 0 ? splitOutside(taken, centres, k, threeRingTip(mol, a) ? TIP_PAIR_HALF : undefined) : splitWidestGap(taken, k);
    const slots = mol.systemOf[a] >= 0 ? leanAway(mol, pos, a, taken, even) : even;
    const mid = slots.reduce((s, t) => s + t, 0) / slots.length;
    const byCentre = [...slots].sort((p, q) => Math.abs(wrap(p - mid)) - Math.abs(wrap(q - mid)));
    return acrossAsGiven(mol, pos, a, byWeight.map((c, i) => [c, byCentre[i]]));
  }

  const parent = placed[0];
  const p = taken[0];
  const deg = k + 1;
  // a donor bonded to a metal (a phosphine's P): what it carries spread
  // away from the metal, as a tripod's legs - 75 degrees apart, the
  // heaviest straight out - clear of the metal's other ligands
  if (isMetal(mol.el[parent]) && k >= 2) {
    const legs = Array.from({ length: k }, (_, i) => p + Math.PI + (i - (k - 1) / 2) * ((5 * Math.PI) / 12));
    const mid = p + Math.PI;
    const byCentre = [...legs].sort((u, v) => Math.abs(wrap(u - mid)) - Math.abs(wrap(v - mid)));
    return byWeight.map((c, i) => [c, byCentre[i]]);
  }
  // (straight through - and the O of a P-O-P, so that a run of crosses is one line)
  const straight = deg === 2 && (straightThrough(mol, a) || (isCross(mol, parent) && isCross(mol, children[0])));
  if (straight) return [[children[0], p + Math.PI]];
  if (deg === 4 && isFourCentre(mol, a)) {
    // a stereocentre's four bonds (ST-1.1.1), from the bond into it: the
    // two in the page a third of a turn apart, the two to be wedged a sixth
    // apart opposite them, the way round that keeps them off the page's axes
    const { plain, wedged } = centreRoles(mol, sides, a);
    const inPage = plain.includes(parent);
    const [t1, t2, t3] = fourCentreWays(p, inPage);
    const out: [number, number][] = inPage
      ? [[plain.find((v) => v !== parent)!, t1], [wedged[0], t2], [wedged[1], t3]]
      : [[wedged.find((v) => v !== parent)!, t1], [plain[0], t2], [plain[1], t3]];
    return out.filter(([c]) => children.includes(c));
  }
  if (deg === 4) {
    const slots = [p + Math.PI, p + Math.PI / 2, p - Math.PI / 2];
    if (isCross(mol, a)) {
      // a cross: the chain straight through it - a single bond before a
      // double one where it ends - and a double-bonded O above it
      const order = (c: number) => orderOf(mol, a, c);
      const [first, ...rest] = [...children].sort((u, v) => weight(v) - weight(u) || order(u) - order(v) || same(u, v));
      const [hi, lo] = rest.sort((u, v) => order(v) - order(u) || same(u, v));
      const up = ownMath.sin(slots[1]) >= ownMath.sin(slots[2]) ? slots[1] : slots[2];
      return [
        [first, slots[0]],
        [hi, up],
        [lo, up === slots[1] ? slots[2] : slots[1]],
      ];
    }
    // a tert-butyl, a CF3: its three ends fanned 60 degrees apart about the
    // line of the bond into it, as it is drawn, not a cross - grown from
    // one of its ends, that one the fan's middle one
    const ends = tridentEnds(mol, a);
    if (ends) {
      const end = children.find((c) => !ends.includes(c));
      if (end == null) return children.map((c, i) => [c, p + Math.PI + ((i - 1) * Math.PI) / 3]);
      const [m1, m2] = children.filter((c) => c !== end);
      return [
        [end, p + Math.PI],
        [m1, p + Math.PI / 3],
        [m2, p - Math.PI / 3],
      ];
    }
    // (a peptide's main chain straight on through its alpha carbon, however light it is that way: on to the N end's NH2)
    const next = onward(a, parent);
    const inTurn = next != null && children.includes(next) ? [next, ...byWeight.filter((c) => c !== next)] : byWeight;
    return inTurn.map((c, i) => [c, slots[i]]);
  }
  if (deg > 4) {
    const slots = splitWidestGap(taken, k);
    return byWeight.map((c, i) => [c, slots[i]]);
  }

  // two or three bonds at 120 degrees: which side each child goes
  const both = [p + (2 * Math.PI) / 3, p - (2 * Math.PI) / 3];
  const bond = sub(at, pos.get(parent)!);
  const sideOf = (t: number) => Math.sign(cross(bond, dir(t)));

  // a stereo double bond to the parent decides
  const required = stereoSides(mol, pos, parent, a, children);
  if (required) {
    const out: [number, number][] = [];
    for (const c of children) {
      const want = required.get(c);
      const t = want != null ? both.find((s) => sideOf(s) === want) ?? both[0] : both[0];
      out.push([c, t]);
    }
    if (k === 2 && out[0][1] === out[1][1]) out[1][1] = both.find((s) => s !== out[0][1])!;
    return out;
  }

  // the chain carries on as a zigzag: trans to what the parent came from
  const grand = mol.neighbours[parent].filter((v) => v !== a && pos.has(v));
  let carryOn: number | null = null;
  if (mol.systemOf[parent] < 0 && grand.length === 1) {
    const g = pos.get(grand[0])!;
    const gSide = Math.sign(cross(bond, sub(g, pos.get(parent)!)));
    if (gSide !== 0) carryOn = both.find((s) => sideOf(s) === -gSide) ?? null;
  }
  if (carryOn == null) {
    // free: the way that runs the chain nearest level
    const level = (t: number) => {
      const axis = add(dir(angleOf(bond)), dir(t));
      return Math.abs(ownMath.sin(angleOf(axis)));
    };
    carryOn = level(both[0]) <= level(both[1]) + 1e-9 ? both[0] : both[1];
  }
  // Two bonds past a cis double bond the chain takes up again the line it
  // ran along before it: the double bond a step in a straight chain, as a
  // fatty acid's is drawn - not a bend it runs off along.
  const resumed = resume(mol, pos, a, parent, grand);
  if (resumed) {
    const along = (t: number) => {
      const axis = add(dir(angleOf(bond)), dir(t));
      return ownMath.cos(angleOf(axis) - angleOf(resumed));
    };
    carryOn = along(both[0]) >= along(both[1]) ? both[0] : both[1];
  }
  const other = both.find((s) => s !== carryOn)!;
  const angleAt = (t: number) => Math.abs(wrap(t - p));
  const opens = (t: number) => angleAt(t) > (2 * Math.PI) / 3 - 1e-6 && angleAt(t) < Math.PI - 1e-6;
  if (k === 1 && isCross(mol, children[0])) {
    // a cross set square to the page: the bond into it level where the
    // angle here allows (150 degrees, the join giving way), else upright,
    // else straight on
    const turns = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2);
    const open = turns.filter(opens);
    const level = open.find((t) => Math.abs(ownMath.cos(t)) > 0.5);
    const into = level ?? open[0] ?? turns.find((t) => angleAt(t) > Math.PI - 1e-6);
    if (into != null) return [[children[0], into]];
  }
  if (k === 1 && isCross(mol, parent)) {
    // and out of a cross back onto the lattice, the join giving way again,
    // the zigzag turning the way it would have
    const lattice = [0, 1, 2, 3, 4, 5].map((i) => Math.PI / 6 + (i * Math.PI) / 3);
    const open = lattice.filter(opens).sort((u, v) => Math.abs(wrap(u - carryOn!)) - Math.abs(wrap(v - carryOn!)));
    if (open.length) return [[children[0], open[0]]];
  }
  if (k === 1) return [[children[0], carryOn]];
  // At an alpha carbon the backbone carries on, N to C(=O) or back, and the
  // side chain branches off - however much heavier the side chain is; reached
  // from its side chain, on to its C(=O), its N branching. Which carbon is an
  // alpha carbon, and which neighbour carries the backbone on from whichever
  // it was reached by, is the core's (lib/chem/perception/residues) - on a
  // main chain laid level, its own: glutathione's glutamate's N carries it
  // on from its side chain, its acid branching.
  const next = onward(a, parent) ?? backboneOnward(mol.residues, a, parent);
  const first = next != null && children.includes(next) ? next : byWeight[0];
  const second = children.find((c) => c !== first)!;
  return [
    [first, carryOn],
    [second, other],
  ];
}

/**
 * Which way each child of a metal goes, the bond in from `parent` fixed:
 * the metal's slots (`metalSlots`) turned to put that bond in one of its
 * kind, rings to rings, and the rest given the others so that the bulkiest
 * are furthest apart - two bulky ligands trans to each other, the small
 * ones (Cl, H, CO) between.
 */
function atMetal(
  mol: Molecule,
  sides: Map<string, number>,
  a: number,
  parent: number,
  p: number,
  children: number[],
): [number, number][] {
  const etaSystem = new Map(mol.eta.map((e) => [e.star, mol.systems[e.system].atoms.length]));
  const isRing = (l: number) => etaSystem.has(l);
  // (a ring's bulk is its system's; another ligand's, what lies beyond it)
  const weight = (l: number) => etaSystem.get(l) ?? sides.get(`${a}>${l}`) ?? 1;
  const all = [parent, ...children];
  const slots = metalSlots(all.filter(isRing).length, all.filter((l) => !isRing(l)).length);
  let best: { cost: number; out: [number, number][] } | null = null;
  for (const [j, s] of slots.entries()) {
    if (s.ring !== isRing(parent)) continue;
    const turn = p - s.angle;
    const free = slots.filter((_, i) => i !== j).map((t) => ({ ...t, angle: t.angle + turn }));
    for (const out of placements(children, free, isRing)) {
      const placedAt: [number, number][] = [[parent, p], ...out];
      // bulky pairs near each other cost the most
      let cost = 0;
      for (let u = 0; u < placedAt.length; u++) {
        for (let v = u + 1; v < placedAt.length; v++) {
          cost += weight(placedAt[u][0]) * weight(placedAt[v][0]) * ownMath.cos(placedAt[u][1] - placedAt[v][1]);
        }
      }
      if (!best || cost < best.cost - 1e-9) best = { cost, out };
    }
  }
  return best?.out ?? children.map((c, i) => [c, p + ((i + 1) * 2 * Math.PI) / (children.length + 1)]);
}

/** Each way of giving `children` the free slots, a ring's to a ring (all of them, for up to six; else in order). */
function placements(
  children: number[],
  free: { angle: number; ring: boolean }[],
  isRing: (l: number) => boolean,
): [number, number][][] {
  if (children.length > 6) {
    const left = [...free];
    return [
      children.map((c) => {
        const i = Math.max(0, left.findIndex((s) => s.ring === isRing(c)));
        return [c, left.splice(i, 1)[0]?.angle ?? 0] as [number, number];
      }),
    ];
  }
  const out: [number, number][][] = [];
  const go = (i: number, used: boolean[], acc: [number, number][]) => {
    if (i === children.length) return void out.push([...acc]);
    free.forEach((s, j) => {
      if (used[j] || s.ring !== isRing(children[i])) return;
      used[j] = true;
      acc.push([children[i], s.angle]);
      go(i + 1, used, acc);
      acc.pop();
      used[j] = false;
    });
  };
  go(0, free.map(() => false), []);
  return out;
}

/**
 * A centre drawn as the X, its four bonds 45 degrees off the axes: a main-group one with two lone pairs, or a metal surely square
 * planar - or a four-bond metal the chemist drew as the X, kept so (`LayoutAtom.fourForm`); not one drawn upright.
 */
export function squareXAt(mol: Molecule, a: number): boolean {
  const drawn = mol.fourForm.get(a);
  if (drawn) return drawn === "x";
  return mainGroupSquare(mol, a) || metalSquareX(mol, a);
}

/** A main-group centre of four single bonds and two lone pairs - XeF4, ICl4-: square planar, drawn as the X (GR-4.1.3). */
function mainGroupSquare(mol: Molecule, a: number): boolean {
  return mol.neighbours[a].length === 4 && mol.neighbours[a].every((v) => orderOf(mol, a, v) === 1) && twoLonePairsOnFour(mol.el[a], mol.charge[a]);
}

/** A metal surely square planar whose four end donors lie round it one way only - PtCl4 2-, PtCl3(NH3)-, as identity's own test has it (lib/chem/identity `arrangementOpen`): drawn as the X (metrics `metalFour`). */
function metalSquareX(mol: Molecule, a: number): boolean {
  const sq = squarePlanarMetal(
    { el: (i) => mol.el[i], charge: (i) => mol.charge[i], hs: (i) => mol.hs[i], neighbours: (i) => mol.neighbours[i], order: (p, q) => orderOf(mol, p, q) },
    a,
    (el, charge) => valencesAt(el, charge)[0],
  );
  if (!sq || !sq.sure || !sq.ends) return false;
  return !arrangementOpen({ atoms: mol.el.map((el, i) => ({ el, charge: mol.charge[i], hs: mol.hs[i], ...(mol.tetra.has(i) ? { tetra: mol.tetra.get(i)! } : {}) })), bonds: mol.bonds }, a);
}

/**
 * A stereocentre of four bonds in no ring - CH3-CFClBr's carbon, a
 * quaternary carbon in a chain - or an atom of four single bonds that a long
 * chain runs through with two ends on it (`endsOnChain`): drawn as its configuration is best shown
 * (Brecher 2006, ST-1.1.1; Brecher 2008, GR-4.1.3), two bonds in the page
 * a third of a turn apart and, opposite them, the two that will carry a
 * solid and a hashed wedge, a sixth of a turn apart - never as a cross,
 * which with one wedge is the form ST-1.1.4 rules out for four acyclic
 * groups, and on the page's axes reads as a Fischer projection.
 */
export function isFourCentre(mol: Molecule, a: number): boolean {
  return (
    (mol.tetra.has(a) || onLongChain(mol, a)) &&
    mol.systemOf[a] < 0 &&
    mol.neighbours[a].length === 4 &&
    !isMetal(mol.el[a]) &&
    !mol.neighbours[a].some((v) => isMetal(mol.el[v])) &&
    !isCross(mol, a)
  );
}

/** Whether a long chain runs through an atom of four single bonds with two ends on it (`endsOnChain`). */
export function onLongChain(mol: Molecule, a: number): boolean {
  if (mol.neighbours[a].length !== 4 || mol.neighbours[a].some((b) => orderOf(mol, a, b) !== 1)) return false;
  const inRing = { has: (b: number) => mol.ringsOf[b].length > 0 };
  const chain = {
    neighbours: mol.neighbours,
    carbon: (b: number) => chainCarries((c) => mol.el[c], mol.neighbours, b),
    inRing,
    heavy: (b: number) => mol.el[b] !== "H",
    straight: (b: number) => straightThrough(mol, b),
    onward: (b: number) => mol.onward.has(b),
    said: (b: number) => mol.longChain.get(b),
  };
  return endsOnChain(chain, a) != null;
}

/**
 * Of a four-bond stereocentre's neighbours, the two in the page and the two
 * to be wedged: a double bond never wedged (a phosphine oxide's P=O, a
 * sulfoximine's S=O and S=N: ST-1.5, the wedges on two singly bonded
 * ligands), then the wedges on the two smaller groups - an end before a
 * group that goes on, of ends a heteroatom before a carbon (GR-4.1.3: a
 * carbon end at the third of a turn from the chain), then the one written
 * smaller - so that the chain runs on through the two in the page and no
 * wedge joins two centres.
 */
export function centreRoles(mol: Molecule, sides: Map<string, number>, a: number): { plain: [number, number]; wedged: [number, number] } {
  const weight = (v: number) => sides.get(`${a}>${v}`) ?? 1;
  const written = (v: number) => mol.el[v].length + (mol.hs[v] > 0 ? (mol.hs[v] > 1 ? 2 : 1) : 0);
  const same = byStructure(mol);
  const larger = [...mol.neighbours[a]].sort(
    (p, q) =>
      Number(orderOf(mol, a, q) > 1) - Number(orderOf(mol, a, p) > 1) ||
      weight(q) - weight(p) ||
      Number(mol.tetra.has(q)) - Number(mol.tetra.has(p)) ||
      Number(mol.el[q] === "C") - Number(mol.el[p] === "C") ||
      written(q) - written(p) ||
      same(q, p),
  );
  return { plain: [larger[0], larger[1]], wedged: [larger[2], larger[3]] };
}

/**
 * The directions of a four-bond stereocentre's other three bonds, from the
 * direction `p` of the bond into it: where that bond is one of the two in
 * the page (`inPage`), the other in the page a third of a turn from it and
 * the two to be wedged; else the other to be wedged a sixth of a turn from
 * it and the two in the page. Of the two ways round, the one whose four
 * bonds keep further off the page's axes (`onAxes`): a picture on them
 * reads as a Fischer projection.
 */
export function fourCentreWays(p: number, inPage: boolean): [number, number, number] {
  const ways = (s: number): [number, number, number] =>
    inPage
      ? [p + (s * 2 * Math.PI) / 3, p + (s * 7 * Math.PI) / 6, p + (s * 3 * Math.PI) / 2]
      : [p + (s * Math.PI) / 3, p + (s * 5 * Math.PI) / 6, p + (s * 3 * Math.PI) / 2];
  const [one, two] = [ways(1), ways(-1)];
  return onAxes([p, ...one]) <= onAxes([p, ...two]) ? one : two;
}

/**
 * A four-bond stereocentre's four directions where it is the first atom
 * placed (a chain's middle): the two in the page below, a third of a turn
 * apart, the two to be wedged above, a sixth apart - turned the least way,
 * a twelfth of a turn at a time, that keeps all four off the page's axes
 * as `set` (the frame's turn and mirror) puts them.
 */
export function fourCentreRoot(set: (t: number) => number): number[] {
  const at = [(-150 * Math.PI) / 180, (-30 * Math.PI) / 180, (60 * Math.PI) / 180, (120 * Math.PI) / 180];
  const turns = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((k) => (k * Math.PI) / 6);
  const turned = (r: number) => at.map((t) => set(t + r));
  return turned(turns.find((r) => onAxes(turned(r)) < 1) ?? 0);
}

/** How near the page's axes a set of directions comes: the count within a twelfth of a right angle of one, then how near the nearest is. */
function onAxes(ts: readonly number[]): number {
  let count = 0;
  let nearest = Math.PI / 4;
  for (const t of ts) {
    const q = Math.PI / 2;
    const off = Math.abs(t / q - Math.round(t / q)) * q;
    if (off < Math.PI / 24) count++;
    nearest = Math.min(nearest, off);
  }
  return count + (Math.PI / 4 - nearest) / Math.PI;
}

/**
 * A phosphorus or sulfur with four bonds, in no ring - a phosphate, a
 * sulfonyl: drawn as a cross, square to the page. Not one that is a
 * stereocentre: that is drawn as its configuration is best shown
 * (`isFourCentre`; Brecher 2006, ST-1.5).
 */
export function isCross(mol: Molecule, a: number): boolean {
  return (mol.el[a] === "P" || mol.el[a] === "S") && mol.neighbours[a].length === 4 && mol.systemOf[a] < 0 && !mol.tetra.has(a);
}

/**
 * The three ends of a group drawn as a trident, from its middle atom `a`:
 * a tert-butyl's methyls, a trimethylsilyl's, a trimethylammonium's
 * (choline's), a CF3's or a CCl3's halogens. Its middle a carbon, a
 * silicon or a nitrogen in no ring, with four bonds - three to like ends,
 * each bonded to nothing else, and the fourth to an atom that goes on: a
 * group on a skeleton. The carbon for a group's bond out, laid out alone
 * (`LayoutAtom.onward`), goes on: never one of its ends. Four ends, alike
 * or not - neopentane's middle carbon, CF4, tert-butanol, CFCl3,
 * chlorotrimethylsilane - are a molecule's upright cross, not a trident
 * (GR-4.1.3). Null for any other atom.
 */
export function tridentEnds(mol: Molecule, a: number): number[] | null {
  if (!TRIDENT_MIDDLES.has(mol.el[a]) || mol.systemOf[a] >= 0 || mol.neighbours[a].length !== 4) return null;
  const kind = (v: number) => (mol.neighbours[v].length === 1 && !mol.onward.has(v) && TRIDENT_ENDS.has(mol.el[v]) ? mol.el[v] : null);
  for (const el of TRIDENT_ENDS) {
    const ends = mol.neighbours[a].filter((v) => kind(v) === el);
    const on = mol.neighbours[a].find((v) => !ends.includes(v))!;
    if (ends.length === 3) return mol.neighbours[on].length > 1 || mol.onward.has(on) ? ends : null;
  }
  return null;
}

/** What a trident's middle atom may be, and its ends. */
const TRIDENT_MIDDLES = new Set(["C", "Si", "N"]);
const TRIDENT_ENDS = new Set(["C", "F", "Cl", "Br", "I"]);

/**
 * The line a chain ran along before a cis double bond two bonds back from
 * `a` - parent, then the double bond's near end (`grand`), then its far
 * end - as the chain's own zigzag had it there; null where there is none.
 */
function resume(mol: Molecule, pos: Grown, a: number, parent: number, grand: number[]): Point | null {
  if (grand.length !== 1 || mol.systemOf[a] >= 0 || mol.systemOf[parent] >= 0) return null;
  const g = grand[0];
  const placedBeside = (u: number, not: number) =>
    mol.neighbours[u].filter((v) => v !== not && pos.has(v) && mol.systemOf[v] < 0);
  const [far] = placedBeside(g, parent);
  if (far == null) return null;
  const bi = mol.bondIndex.get(key(g, far));
  const b = bi != null ? mol.bonds[bi] : null;
  if (!b || b.order !== 2 || !b.stereo?.cis) return null;
  const [before] = placedBeside(far, g);
  if (before == null) return null;
  const [twoBefore] = placedBeside(before, far);
  if (twoBefore == null) return null;
  return sub(pos.get(far)!, pos.get(twoBefore)!);
}

/**
 * Where the bond parent=a is a stereo double bond, which side of it (as seen
 * along parent to a) each of a's children must go.
 */
function stereoSides(
  mol: Molecule,
  pos: Grown,
  parent: number,
  a: number,
  children: number[],
): Map<number, number> | null {
  const i = mol.bondIndex.get(key(parent, a));
  if (i == null) return null;
  const bond = mol.bonds[i];
  // (an odd cumulene's far end, its run drawn straight: its groups set against the near end's reference, across the run)
  const run = bond.order === 2 ? mol.cumulated?.find((x) => x.atoms.includes(a) && pos.has(x.atoms[x.atoms[0] === a ? 1 : 0])) : undefined;
  if (run) {
    const k = run.atoms[0] === a ? 1 : 0;
    const pp = pos.get(run.refs[k]);
    if (!pp) return null;
    const line = sub(pos.get(a)!, pos.get(parent)!);
    const refSide = Math.sign(cross(line, sub(pp, pos.get(run.atoms[k])!)));
    if (!refSide) return null;
    const wantRef = run.cis ? refSide : -refSide;
    const out = new Map<number, number>();
    for (const c of children) out.set(c, c === run.refs[1 - k] ? wantRef : -wantRef);
    return out;
  }
  if (bond.order !== 2 || !bond.stereo) return null;
  const [r1, r2] = bond.stereo.refs;
  const onParent = mol.neighbours[parent].includes(r1) && r1 !== a ? r1 : r2;
  const onA = onParent === r1 ? r2 : r1;
  const pp = pos.get(onParent);
  if (!pp) return null;
  const line = sub(pos.get(a)!, pos.get(parent)!);
  const refSide = Math.sign(cross(line, sub(pp, pos.get(parent)!)));
  if (!refSide) return null;
  const wantRef = bond.stereo.cis ? refSide : -refSide;
  const out = new Map<number, number>();
  for (const c of children) out.set(c, c === onA ? wantRef : -wantRef);
  return out;
}

/** Places `child`, bonded to placed `a`, in direction `t` - an atom, or its whole ring system. */
function placeChild(
  mol: Molecule,
  pos: Grown,
  local: Map<number, Map<number, Point>>,
  queue: number[],
  a: number,
  child: number,
  t: number,
  transforms: Map<number, (p: Point) => Point>,
  hints: Map<number, Map<number, Point>>,
  upright: ReadonlySet<number> = new Set(),
  sides?: Map<string, number>,
): void {
  // (a metal's bond to a ligand drawn longer, as it is: room for the
  // ligands; a pi system across a metal's bond, its centre at the star)
  const pi = openPi(mol, a);
  // (a group's first bond off a ring system drawn by its forms, as long as that drawing set it)
  const length =
    heldExits.get(child) === a && exitLengths.has(child)
      ? exitLengths.get(child)!
      : pi && pi[0] === child
      ? pi.length === 2
        ? 0.5
        : 1 / 3
      : isMetal(mol.el[a]) !== isMetal(mol.el[child]) && mol.el[a] !== "*" && mol.el[child] !== "*"
        ? METAL_BOND
        : 1;
  const at = add(pos.get(a)!, { x: ownMath.cos(t) * length, y: ownMath.sin(t) * length });
  const s = mol.systemOf[child];
  if (s < 0) {
    pos.set(child, at);
    queue.push(child);
    return;
  }
  const L = local.get(s)!;
  const c0 = L.get(child)!;
  if (upright.has(s)) {
    transforms.set(s, (p) => add(at, sub(p, c0)));
    for (const [v, p] of L) {
      if (pos.has(v)) continue;
      pos.set(v, add(at, sub(p, c0)));
      queue.push(v);
    }
    return;
  }
  // the way out of the ring system at `child`, in its own frame
  const ringNb = mol.neighbours[child].filter((v) => L.has(v));
  const out = mol.neighbours[child].filter((v) => !L.has(v));
  const slots = splitOutside(
    ringNb.map((v) => angleOf(sub(L.get(v)!, c0))),
    mol.ringsOf[child]
      .filter((r) => !isMacrocycle(mol, mol.rings[r]))
      .map((r) => angleOf(sub(centroid(mol.rings[r].map((v) => L.get(v)!)), c0))),
    out.length,
    // (hung from the tip of a three-membered ring fused on another, the bond in one of its pair, 90 degrees apart)
    threeRingTip(mol, child) ? TIP_PAIR_HALF : undefined,
  );
  const mid = slots.reduce((sum, x) => sum + x, 0) / slots.length;
  const hinted = hints.get(child)?.get(a);
  // (a chelate's metal reached from a ligand given across from one of its donors: the way out furthest from that one)
  const across = L.get(acrossInChelate(mol, child, a) ?? -1);
  const off = across ? (p: number) => -Math.abs(wrap(p - angleOf(sub(across, c0)))) : (p: number) => Math.abs(wrap(p - mid));
  const slot = hinted ? angleOf(sub(hinted, c0)) : [...slots].sort((p, q) => off(p) - off(q))[0];
  const turn = t + Math.PI - slot;
  // hung from a ring's atom (a biaryl's bond), the ring system the way round
  // that puts what hangs beside the bond on its side opposite what hangs
  // beside it on the parent's - BINOL's OH, BINAP's PPh2, anti - where both
  // have something there; mirrored across the bond, if not
  const place = (p: Point) => add(at, rotate(sub(p, c0), turn));
  const mirrored = (p: Point) => add(at, rotate(reflect(sub(p, c0), slot), turn));
  // (and otherwise the way round the structure gives - its first ring
  // neighbour of `child` on the left of the bond in - not the way the ring
  // system happened to be laid out, by the order of its atoms: a phenyl's
  // double bonds, a ring's groups either side of the bond)
  const from = pos.get(a)!;
  const leftOf = (T: (p: Point) => Point, v: number) => cross(sub(at, from), sub(T(L.get(v)!), at));
  const lead = [...ringNb].sort(byStructure(mol)).find((v) => Math.abs(leftOf(place, v)) > 1e-6);
  const [base, other] = lead == null || leftOf(place, lead) > 0 ? [place, mirrored] : [mirrored, place];
  const T = sides && biarylSyn(mol, pos, sides, a, child, L, base) ? other : base;
  transforms.set(s, T);
  for (const [v, p] of L) {
    if (pos.has(v)) continue;
    pos.set(v, T(p));
    queue.push(v);
  }
}

/** The donor of four-bond metal `m`'s chelate that its ligand `v`, on no ring with it, is across from, where the input says (`LayoutInput.arrangements`). */
export function acrossInChelate(mol: Molecule, m: number, v: number): number | undefined {
  if (mol.systemOf[m] < 0 || mol.neighbours[m].length !== 4) return undefined;
  const pair = mol.input.arrangements?.find((x) => x.metal === m)?.pairs.find((p) => p.includes(v));
  const o = pair && pair[pair[0] === v ? 1 : 0];
  return o != null && mol.systemOf[v] !== mol.systemOf[m] && mol.systemOf[o] === mol.systemOf[m] ? o : undefined;
}

/** Whether a drawing keeps each such ligand plainly across from its donor, within 30 degrees of a line, as it is set down: the steps that set a drawing right keep it so (engine, with `antiKept`). */
export function acrossKept(mol: Molecule): (pos: Grown) => boolean {
  const held = (mol.input.arrangements ?? []).flatMap(({ metal, pairs }) => pairs.flat().flatMap((v) => (acrossInChelate(mol, metal, v) != null ? [[metal, v, acrossInChelate(mol, metal, v)!]] : [])));
  return (pos) =>
    held.every((atoms) => {
      const [m, v, o] = atoms.map((a) => pos.get(a));
      return !m || !v || !o || Math.abs(wrap(angleOf(sub(v, m)) - angleOf(sub(o, m)))) > (5 * Math.PI) / 6 - 1e-3;
    });
}

/** `set` - the two ligands of metal `a` out of its chelate, each with its bond's way - changed over where so each lies across from the donor it is given across from (`acrossInChelate`). */
function acrossAsGiven(mol: Molecule, pos: Grown, a: number, set: [number, number][]): [number, number][] {
  if (set.length !== 2) return set;
  const [[c, t], [d, u]] = set;
  const [p, q] = [c, d].map((v) => pos.get(acrossInChelate(mol, a, v) ?? -1));
  if (!p || !q) return set;
  const off = (way: number, o: Point) => Math.abs(wrap(way - angleOf(sub(o, pos.get(a)!))));
  return off(t, p) + off(u, q) < off(u, p) + off(t, q) ? [[c, u], [d, t]] : set;
}

/** `v` reflected across the line through the origin at angle `t`. */
function reflect(v: Point, t: number): Point {
  const u = rotate(v, -t);
  return rotate({ x: u.x, y: -u.y }, t);
}

/**
 * Whether a ring system hung from ring atom `a` by its atom `child`, set
 * down by `place`, has the heavier of what hangs beside `child` on the same
 * side of the bond as the heavier of what hangs beside `a`: false where
 * either has nothing there, or two things as heavy (`besideBond`), or `a`
 * is in no ring.
 */
function biarylSyn(
  mol: Molecule,
  pos: Grown,
  sides: Map<string, number>,
  a: number,
  child: number,
  L: Map<number, Point>,
  place: (p: Point) => Point,
): boolean {
  const sa = mol.systemOf[a];
  if (sa < 0) return false;
  const ha = besideBond(mol, sides, a, child, (v) => mol.systemOf[v] === sa);
  const hc = besideBond(mol, sides, child, a, (v) => L.has(v));
  if (ha == null || hc == null || !pos.has(ha)) return false;
  const pa = pos.get(a)!;
  const along = sub(place(L.get(child)!), pa);
  const side = (p: Point) => Math.sign(along.x * (p.y - pa.y) - along.y * (p.x - pa.x));
  return side(pos.get(ha)!) === side(place(L.get(hc)!));
}

/**
 * The ring neighbour of `x` (not `other`, in its system by `inSystem`)
 * with the most hanging beside it outside the system - null where none
 * has anything, or two have as much: then neither side of the bond is the
 * heavier, whichever neighbour is listed first.
 */
function besideBond(mol: Molecule, sides: Map<string, number>, x: number, other: number, inSystem: (v: number) => boolean): number | null {
  let best: number | null = null;
  let most = 0;
  let tied = false;
  for (const n of mol.neighbours[x]) {
    if (n === other || !inSystem(n)) continue;
    const out = mol.neighbours[n].filter((v) => v !== x && !inSystem(v));
    const w = out.reduce((t, v) => t + (sides.get(`${n}>${v}`) ?? 1), 0);
    if (w > most) {
      most = w;
      best = n;
      tied = false;
    } else if (w > 0 && w === most) tied = true;
  }
  return tied ? null : best;
}

/**
 * Whether a drawing keeps each biaryl's groups beside its bond anti, as
 * the structure sets them when the second ring is hung (`placeChild`,
 * `biarylSyn`): BINOL's OH, BINAP's PPh2 either side of the bond. The
 * steps that set a drawing right after it is grown keep them so.
 */
export function antiKept(mol: Molecule, sides: Map<string, number>): (pos: Grown) => boolean {
  const pairs: [number, number, number, number][] = [];
  for (const b of mol.bonds) {
    const [a, c] = [b.a, b.b];
    const [sa, sc] = [mol.systemOf[a], mol.systemOf[c]];
    if (b.order !== 1 || sa < 0 || sc < 0 || sa === sc) continue;
    const ha = besideBond(mol, sides, a, c, (v) => mol.systemOf[v] === sa);
    const hc = besideBond(mol, sides, c, a, (v) => mol.systemOf[v] === sc);
    if (ha != null && hc != null) pairs.push([a, c, ha, hc]);
  }
  return (pos) =>
    pairs.every(([a, c, ha, hc]) => {
      const pa = pos.get(a);
      const pc = pos.get(c);
      if (!pa || !pc) return true;
      const along = sub(pc, pa);
      const side = (p: Point) => Math.sign(along.x * (p.y - pa.y) - along.y * (p.x - pa.x));
      return side(pos.get(ha)!) !== side(pos.get(hc)!);
    });
}

/**
 * Mirrors the smaller side of an acyclic single bond across the bond's own
 * line - the one free choice a single bond leaves.
 */
export function flip(mol: Molecule, pos: Grown, a: number, b: number, sides: Map<string, number>): void {
  const beyondB = sides.get(`${a}>${b}`) ?? 0;
  const beyondA = sides.get(`${b}>${a}`) ?? 0;
  const [from, to] = beyondB <= beyondA ? [a, b] : [b, a];
  const pa = pos.get(from)!;
  const pb = pos.get(to)!;
  const seen = new Set([from, to]);
  const todo = [to];
  while (todo.length) {
    const u = todo.pop()!;
    for (const v of mol.linked[u]) {
      if (seen.has(v)) continue;
      seen.add(v);
      todo.push(v);
      pos.set(v, mirror(pos.get(v)!, pa, pb));
    }
  }
}

/** The atoms on `to`'s side of the bond from-to (acyclic), `to` among them. */
export function sideAtoms(mol: Molecule, from: number, to: number): number[] {
  const seen = new Set([from, to]);
  const out = [to];
  for (let h = 0; h < out.length; h++) {
    for (const v of mol.linked[out[h]]) {
      if (!seen.has(v)) {
        seen.add(v);
        out.push(v);
      }
    }
  }
  return out;
}

/** Turns the atoms `side` about the atom at `pivot` by `angle`. */
export function turnSide(pos: Grown, side: readonly number[], pivot: Point, angle: number): void {
  // (a group's first bond off a ring system drawn by its forms keeps the direction that drawing gave it: never turned about the system's
  // atom)
  for (const v of side) {
    const from = heldExits.get(v);
    if (from == null || side.includes(from)) continue;
    const at = pos.get(from);
    if (at && ownMath.hypot(at.x - pivot.x, at.y - pivot.y) < 1e-9) return;
  }
  for (const v of side) pos.set(v, add(pivot, rotate(sub(pos.get(v)!, pivot), angle)));
}

/**
 * While a molecule is laid out (engine `laidOut`), each group's first atom off a ring system drawn by its forms (cageForms), with the
 * system's atom it hangs from - its bond held in the direction the drawing gave it - and, where that drawing set the bond longer or
 * shorter than one, its length. Empty between layouts.
 */
export const heldExits = new Map<number, number>();
export const exitLengths = new Map<number, number>();

/** Moves the atoms `side` along the bond from `from` to `to` by `by`: stretching it. */
export function stretchSide(pos: Grown, side: readonly number[], from: Point, to: Point, by: number): void {
  const d = dir(angleOf(sub(to, from)));
  for (const v of side) pos.set(v, add(pos.get(v)!, { x: d.x * by, y: d.y * by }));
}

/** The bonds whose smaller side can be mirrored and change the drawing. */
export function flippable(mol: Molecule, sides: Map<string, number>): [number, number][] {
  const out: [number, number][] = [];
  for (const [k, i] of mol.bondIndex) {
    if (mol.ringBonds.has(k) || mol.bonds[i].order !== 1) continue;
    const [a, b] = k.split(",").map(Number);
    // (an atom standing for what a group goes on into is alone in the drawing, whatever lies past it)
    if (mol.beyond.has(a) || mol.beyond.has(b)) continue;
    const small = Math.min(sides.get(`${a}>${b}`) ?? 0, sides.get(`${b}>${a}`) ?? 0);
    // one atom beyond is on the line itself; two or more can move
    if (small >= 2) out.push([a, b]);
  }
  return out;
}

