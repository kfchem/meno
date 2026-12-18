/**
 * The solid of a structure's rings: where a ring system's atoms stand in three dimensions, found from the bonds alone - the angle each atom's
 * bonding gives (tetrahedral, flat at 120 degrees beside a double bond, straight through a triple one, a small ring's own), atoms a bond
 * apart 1 apart and two bonds apart as far as that angle puts them, a double bond's atoms and all their neighbours in one plane; placed
 * in three dimensions to fit those distances (classical scaling, then stress majorisation) and eased with every stereocentre held the way
 * round it is given (`embed`). Which ring is a chair and which a boat (./ringShape) is read from it: what the structure is, so the core's.
 * The layout draws these solids (lib/layout/cage: the views, the forms, the fit) and asks them of this file.
 *
 * Every choice between atoms the structure leaves alike is made by an order the caller hands in (`Order`: the structure's own, by the
 * symmetry classes and canonical ranks - lib/chem/perception/symmetry), so the same solid comes out in any order of the atoms. Pure
 * arithmetic on the bonds: no drawing, no page.
 */
import { SHARED_WITH_A_DOUBLE_BOND } from "../stereo/lonePairs";
import { freeCorners } from "../stereo/senses";
import { parity, volumeSign } from "../stereo/geometry";
import type { Tetrahedral } from "../stereo/types";
import * as ownMath from "../../../ownMath";

type Vec3 = [number, number, number];

/** Two atoms compared: negative when the first comes first. */
export type Order = (p: number, q: number) => number;

/**
 * What a solid is found from: a structure's atoms and bonds, its rings, and the configurations given (the layout's `Molecule` is one).
 * Nothing of a drawing: no place, no wedge.
 */
export type SolidMolecule = {
  el: string[];
  bonds: readonly { a: number; b: number; order: number; stereo?: { refs: readonly number[]; cis: boolean } }[];
  neighbours: number[][];
  /** The bond between two atoms, by `a,b` with the smaller index first. */
  bondIndex: Map<string, number>;
  rings: number[][];
  /** For each atom, the rings it is in. */
  ringsOf: number[][];
  /** Each stereocentre's configuration, as given. */
  tetra: Map<number, Tetrahedral>;
  /** The atoms asked to be drawn straight through. */
  straight: Set<number>;
};

/** The order of the bond between two atoms: 0 where they are not bonded. */
export function orderBetween(mol: Pick<SolidMolecule, "bondIndex" | "bonds">, a: number, b: number): number {
  const i = mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`);
  return i == null ? 0 : mol.bonds[i].order;
}

/** Graph distances between the system's atoms, through its own bonds. */
function hops(mol: SolidMolecule, atoms: number[]): number[][] {
  const index = new Map(atoms.map((a, i) => [a, i]));
  return atoms.map((s) => {
    const d = new Array<number>(atoms.length).fill(Infinity);
    d[index.get(s)!] = 0;
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (const v of mol.neighbours[u]) {
        const j = index.get(v);
        if (j == null || d[j] !== Infinity) continue;
        d[j] = d[index.get(u)!] + 1;
        q.push(v);
      }
    }
    return d;
  });
}

/** The distance two atoms `k` bonds apart keep in a cage. */
export const span = (k: number) => (k === 0 ? 0 : k === 1 ? 1 : k === 2 ? 1.63 : 1.63 + 0.8 * (k - 2));

/** Three dimensions that fit the distances `D` best, by classical scaling. */
function classical(D: number[][]): Vec3[] {
  const n = D.length;
  const sq = D.map((row) => row.map((v) => v * v));
  const rowMean = sq.map((row) => row.reduce((s, v) => s + v, 0) / n);
  const all = rowMean.reduce((s, v) => s + v, 0) / n;
  const B = sq.map((row, i) => row.map((v, j) => -0.5 * (v - rowMean[i] - rowMean[j] + all)));
  const out: Vec3[] = Array.from({ length: n }, () => [0, 0, 0]);
  const found: number[][] = [];
  for (let k = 0; k < 3; k++) {
    // the next eigenvector by power iteration, the earlier ones taken out
    let v = Array.from({ length: n }, (_, i) => ownMath.sin(1 + i * (k + 1.7)));
    let value = 0;
    for (let it = 0; it < 200; it++) {
      let w = B.map((row) => row.reduce((s, b, j) => s + b * v[j], 0));
      for (const f of found) {
        const d = w.reduce((s, x, i) => s + x * f[i], 0);
        w = w.map((x, i) => x - d * f[i]);
      }
      const norm = ownMath.hypotOf(w) || 1;
      value = norm;
      v = w.map((x) => x / norm);
    }
    found.push(v);
    const scale = Math.sqrt(Math.max(value, 0));
    v.forEach((x, i) => (out[i][k] = x * scale));
  }
  return out;
}

/** Stress majorisation: moves the points to fit `D`, weighting near pairs most. */
function majorise(X: Vec3[], D: number[][]): Vec3[] {
  const n = X.length;
  let P = X.map((p) => [...p] as Vec3);
  for (let it = 0; it < 300; it++) {
    const next: Vec3[] = [];
    for (let i = 0; i < n; i++) {
      const acc: Vec3 = [0, 0, 0];
      let wsum = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const w = 1 / (D[i][j] * D[i][j]);
        const dx = P[i][0] - P[j][0];
        const dy = P[i][1] - P[j][1];
        const dz = P[i][2] - P[j][2];
        const d = ownMath.hypot(dx, dy, dz) || 1e-9;
        const f = D[i][j] / d;
        acc[0] += w * (P[j][0] + f * dx);
        acc[1] += w * (P[j][1] + f * dy);
        acc[2] += w * (P[j][2] + f * dz);
        wsum += w;
      }
      next.push([acc[0] / wsum, acc[1] / wsum, acc[2] / wsum]);
    }
    P = next;
  }
  return P;
}

/**
 * The distances a solid keeps between its atoms (`embed`): each pair's own
 * where its bonds fix one - a bond's, the angle's across two bonds, across
 * a double bond to a neighbour on each side - with how hard it is held;
 * otherwise the least it may come to.
 */
type Targets = {
  d: (number | null)[][];
  w: number[][];
  least: number[][];
  /** The atoms that lie in one plane: each double bond's two and those bonded to them. */
  planes: number[][];
};

/**
 * The solid as it really is: the distances its bonds fix, and nothing else
 * nearer than it may come - eased in from the rough placement until those
 * hold.
 */
function settle(X: Vec3[], T: Targets, hold: readonly Held[] = []): Vec3[] {
  const n = X.length;
  const P = X.map((p) => [...p] as Vec3);
  const pull = (i: number, j: number, target: number, k: number, onlyApart: boolean) => {
    const d: Vec3 = [P[j][0] - P[i][0], P[j][1] - P[i][1], P[j][2] - P[i][2]];
    const l = ownMath.hypotOf(d) || 1e-9;
    if (onlyApart && l >= target) return;
    const f = ((l - target) / l) * 0.5 * k;
    for (let c = 0; c < 3; c++) {
      P[i][c] += d[c] * f;
      P[j][c] -= d[c] * f;
    }
  };
  for (let it = 0; it < 400; it++) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = T.d[i][j];
        if (d != null) pull(i, j, d, T.w[i][j], false);
        else pull(i, j, T.least[i][j], 0.3, true);
      }
    }
    // (a double bond's atoms and their neighbours drawn into their plane)
    for (const group of T.planes) {
      const c: Vec3 = [0, 1, 2].map((k) => group.reduce((sum, g) => sum + P[g][k], 0) / group.length) as Vec3;
      const nrm = leastAxis(group.map((g) => subV(P[g], c)));
      for (const g of group) {
        const k = 0.5 * dotV(subV(P[g], c), nrm);
        P[g] = [P[g][0] - k * nrm[0], P[g][1] - k * nrm[1], P[g][2] - k * nrm[2]];
      }
    }
    // (a centre held the way round it is given, put back through the plane
    // of its three neighbours whenever the easing turns it)
    for (const { c, three, sign } of hold) {
      const [a, b, d] = three.map((k) => P[k]);
      const v = [a, b, d].map((q) => subV(q, P[c]));
      if (Math.sign(dotV(v[0], crossV(v[1], v[2]))) === sign) continue;
      const nrm = normalise(crossV(subV(b, a), subV(d, a)));
      const k = 2 * dotV(subV(P[c], a), nrm);
      P[c] = [P[c][0] - k * nrm[0], P[c][1] - k * nrm[1], P[c][2] - k * nrm[2]];
    }
  }
  return P;
}

/** The direction points about their middle spread least along: the normal of the plane that fits them best. */
function leastAxis(us: readonly Vec3[]): Vec3 {
  const C = [0, 1, 2].map((i) => [0, 1, 2].map((j) => us.reduce((sum, u) => sum + u[i] * u[j], 0)));
  const s = C[0][0] + C[1][1] + C[2][2] + 1e-9;
  // (power iteration on s - C, whose largest is C's least)
  let v: Vec3 = [0.577, 0.578, 0.576];
  for (let it = 0; it < 40; it++) {
    const w: Vec3 = [0, 1, 2].map((i) => s * v[i] - (C[i][0] * v[0] + C[i][1] * v[1] + C[i][2] * v[2])) as Vec3;
    v = normalise(w);
  }
  return v;
}

/**
 * A stereocentre's configuration with its neighbours in the order the
 * structure gives (the order handed in, `same`), an H last, and its volume turned with
 * them: which three of them a solid is checked and held by is then the
 * same in any order of the atoms.
 */
function orderedCentre(mol: SolidMolecule, c: number, same: Order): { neighbours: number[]; volume: number } | undefined {
  const t = mol.tetra.get(c);
  if (!t) return undefined;
  const at = t.neighbours.map((_, k) => k).sort((p, q) => {
    const [a, b] = [t.neighbours[p], t.neighbours[q]];
    return a < 0 || b < 0 ? (a < 0 ? 1 : 0) - (b < 0 ? 1 : 0) : same(a, b);
  });
  return { neighbours: at.map((k) => t.neighbours[k]), volume: t.volume * parity(at) };
}

/** A stereocentre held the way round it is given while a solid is eased: its index, three neighbours' and the sign of the volume they span from it. */
type Held = { c: number; three: [number, number, number]; sign: number };

/**
 * The angle an atom's bonds keep, by how it bonds: straight through a
 * triple bond or two double ones; 120 degrees with a double bond, or
 * beside one with a lone pair to share - an amide's or a guanidine's N,
 * an ester's O; tetrahedral otherwise.
 */
export function bondAngle(mol: SolidMolecule, a: number): number {
  const orders = mol.neighbours[a].map((b) => orderBetween(mol, a, b));
  if (orders.includes(3) || orders.filter((o) => o === 2).length >= 2 || mol.straight.has(a)) return Math.PI;
  if (orders.includes(2)) return (2 * Math.PI) / 3;
  const lonePair = SHARED_WITH_A_DOUBLE_BOND.has(mol.el[a]) && mol.neighbours[a].length <= 3;
  if (lonePair && mol.neighbours[a].some((b) => mol.neighbours[b].some((c) => orderBetween(mol, b, c) === 2))) return (2 * Math.PI) / 3;
  return ownMath.acos(-1 / 3);
}

/**
 * The angle between bonds `a`-`j` and `a`-`k`: a three-, four- or
 * five-membered ring's own where the two run round one (60, 90, and 108
 * flat or 104 puckered); otherwise the atom's, and where a flat atom has
 * a small ring's angle among its three, the rest of the turn shared by
 * its other two.
 */
function angleAt(mol: SolidMolecule, a: number, j: number, k: number, inside: (v: number) => boolean): number {
  const small = (p: number, q: number) => {
    let n = Infinity;
    for (const r of mol.ringsOf[a]) {
      const ring = mol.rings[r];
      const i = ring.indexOf(a);
      const m = ring.length;
      const nb = [ring[(i + 1) % m], ring[(i - 1 + m) % m]];
      if (nb.includes(p) && nb.includes(q)) n = Math.min(n, m);
    }
    return n;
  };
  const own = bondAngle(mol, a);
  const flat = Math.abs(own - (2 * Math.PI) / 3) < 1e-6;
  const ringAngle = (n: number) => (n === 3 ? Math.PI / 3 : n === 4 ? Math.PI / 2 : n === 5 ? ((flat ? 108 : 104) * Math.PI) / 180 : null);
  const here = ringAngle(small(j, k));
  if (here != null) return here;
  const near = mol.neighbours[a].filter(inside);
  if (!flat || near.length !== 3) return own;
  const third = near.find((v) => v !== j && v !== k)!;
  const fixed = [ringAngle(small(j, third)), ringAngle(small(k, third))].filter((t): t is number => t != null);
  if (fixed.length !== 1) return own;
  return (2 * Math.PI - fixed[0]) / 2;
}

/** How near two atoms either side of a bond between tetrahedral atoms may come: 50 degrees round from eclipsed (1.67 apart; gauche, at 60, 1.92). */
const STAGGERED = 1.85;

/** The distances a ring system's bonds fix between its atoms, and the least the rest may come to (`Targets`). */
function targetsOf(mol: SolidMolecule, atoms: readonly number[], index: Map<number, number>, hop: number[][]): Targets {
  const n = atoms.length;
  const d: (number | null)[][] = Array.from({ length: n }, () => new Array<number | null>(n).fill(null));
  const w: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const least: number[][] = hop.map((row) => row.map((h) => (h <= 2 ? 0 : h === 3 ? 1.6 : 1.7)));
  const inside = (v: number) => index.has(v);
  const set = (i: number, j: number, v: number, k: number) => {
    d[i][j] = d[j][i] = v;
    w[i][j] = w[j][i] = k;
  };
  atoms.forEach((a, i) => {
    const near = mol.neighbours[a].filter(inside);
    for (const b of near) set(i, index.get(b)!, 1, 1);
    for (let p = 0; p < near.length; p++)
      for (let q = p + 1; q < near.length; q++) {
        const [j, k] = [index.get(near[p])!, index.get(near[q])!];
        if (hop[j][k] !== 2) continue;
        set(j, k, 2 * ownMath.sin(angleAt(mol, a, near[p], near[q], inside) / 2), 0.6);
      }
  });
  // across a bond between two tetrahedral atoms, the atoms either side
  // staggered, not eclipsed - a ring a chair rather than a boat where it
  // can be: at least as far apart as 50 degrees round puts them
  const tetrahedral = (v: number) => Math.abs(bondAngle(mol, v) - ownMath.acos(-1 / 3)) < 1e-6;
  for (const bond of mol.bonds) {
    const [a, b] = [bond.a, bond.b];
    if (bond.order !== 1 || !inside(a) || !inside(b) || !tetrahedral(a) || !tetrahedral(b)) continue;
    for (const x of mol.neighbours[a])
      for (const y of mol.neighbours[b]) {
        if (x === b || y === a || x === y || !inside(x) || !inside(y)) continue;
        const [i, j] = [index.get(x)!, index.get(y)!];
        if (hop[i][j] === 3) least[i][j] = least[j][i] = Math.max(least[i][j], STAGGERED);
      }
  }
  // a double bond flat: its atoms and those bonded to them in one plane,
  // each neighbour of one end a cis or trans distance from each of the
  // other's - cis where a ring runs through all four
  const planes: number[][] = [];
  for (const bond of mol.bonds) {
    if (bond.order !== 2 || !inside(bond.a) || !inside(bond.b)) continue;
    const [a, b] = [bond.a, bond.b];
    const group = [...new Set([a, b, ...mol.neighbours[a], ...mol.neighbours[b]])]
      .filter(inside)
      .map((v) => index.get(v)!)
      .sort((p, q) => p - q);
    if (group.length >= 4) planes.push(group);
    for (const x of mol.neighbours[a]) {
      if (x === b || !inside(x)) continue;
      for (const y of mol.neighbours[b]) {
        if (y === a || y === x || !inside(y)) continue;
        const cis = mol.rings.some((r) => {
          if (r.length > 8 || ![x, a, b, y].every((v) => r.includes(v))) return false;
          const m = r.length;
          const at = (v: number) => r.indexOf(v);
          const next = (u: number, v: number) => Math.abs(at(u) - at(v)) === 1 || Math.abs(at(u) - at(v)) === m - 1;
          return next(x, a) && next(b, y);
        });
        const ta = angleAt(mol, a, x, b, inside);
        const tb = angleAt(mol, b, y, a, inside);
        const px = { x: ownMath.cos(ta), y: ownMath.sin(ta) };
        const py = { x: 1 - ownMath.cos(tb), y: (cis ? 1 : -1) * ownMath.sin(tb) };
        const [i, j] = [index.get(x)!, index.get(y)!];
        if (hop[i][j] === 3) set(i, j, ownMath.hypot(px.x - py.x, px.y - py.y), 0.4);
      }
    }
  }
  // (drawn into their planes one after another in the order of their
  // atoms, not of the bonds)
  planes.sort((p, q) => {
    for (let k = 0; k < Math.min(p.length, q.length); k++) if (p[k] !== q[k]) return p[k] - q[k];
    return p.length - q.length;
  });
  return { d, w, least, planes };
}

/**
 * A ring system's solid: placed roughly by its distances (classical
 * scaling, stress majorisation), taken the way round its stereocentres
 * say rather than as its mirror image, each centre the wrong way put
 * through the plane of its three neighbours (`rightCentres`), and eased -
 * all with its atoms in the order the structure gives, so the same solid
 * comes out in any order of the atoms.
 */
export function embed(mol: SolidMolecule, atoms: number[], own: boolean, same: Order): Vec3[] {
  // (found once for a ring system: it is asked for again and again - and
  // by what it is found from, not by the molecule object, since a drawing
  // read back is perceived anew, its cage the same: tetrodotoxin's solid
  // found anew for each of its read-backs was half its Clean-up)
  const key = `${own ? "own|" : ""}${contentOf(mol)}|${[...atoms].sort((p, q) => p - q).join(",")}`;
  let solid = solids.get(key);
  if (!solid) {
    // (found with the atoms in the order the structure gives - its scatter
    // starts and its easing go atom by atom - and handed back in the
    // caller's: the same solid whatever order the atoms come in. `own`: in
    // the order the system's own structure gives (`bySystem`), so that what
    // hangs from it - a group written out or as its label - finds the same solid)
    const canon = [...atoms].sort(own ? bySystem(mol, atoms, same) : same);
    const found = embedAnew(mol, canon, new Map(canon.map((a, i) => [a, i])), own ? OWN_STARTS : STARTS, same);
    solid = new Map(canon.map((a, i) => [a, found[i]]));
    solids.set(key, solid);
    if (solids.size > KEPT_SOLIDS) solids.delete(solids.keys().next().value!);
  }
  return atoms.map((a) => solid.get(a)!);
}

/**
 * Two atoms of a ring system compared by the system's own structure: each atom's element, its bonds within the system and its bonds in
 * all, refined round the system's bonds until the classes no longer split; then by the whole structure's order (`whole`) only where the
 * system leaves two atoms alike. What hangs from the system - a group written out or as its label - does not change this order.
 */
export function bySystem(mol: SolidMolecule, atoms: readonly number[], whole: Order): Order {
  const inside = new Set(atoms);
  const within = (a: number) => mol.neighbours[a].filter((b) => inside.has(b));
  const classesOf = (keys: Map<number, string>) => {
    const sorted = [...new Set(keys.values())].sort();
    return new Map([...keys].map(([a, k]) => [a, sorted.indexOf(k)]));
  };
  let cls = classesOf(new Map(atoms.map((a) => [a, `${mol.el[a]}|${within(a).length}|${mol.neighbours[a].length}`])));
  for (let count = new Set(cls.values()).size; ; ) {
    const c = cls;
    const next = classesOf(new Map(atoms.map((a) => [a, `${c.get(a)}|${within(a).map((b) => c.get(b)!).sort((x, y) => x - y).join(",")}`])));
    const now = new Set(next.values()).size;
    cls = next;
    if (now === count) break;
    count = now;
  }
  return (p, q) => cls.get(p)! - cls.get(q)! || whole(p, q);
}

/** The solids found so far, by what each is found from (`contentOf`) and its system's atoms; the oldest let go first. */
const solids = new Map<string, Map<number, Vec3>>();

/** How many solids are kept (`solids`). */
export const KEPT_SOLIDS = 64;

/** Everything a solid is found from, as a key: each atom's element, each bond and its order, each centre's configuration, the atoms asked to be straight. */
export function contentOf(mol: SolidMolecule): string {
  let content = contents.get(mol);
  if (content == null) {
    const bond = (b: SolidMolecule["bonds"][number]) => `${b.a}-${b.b}:${b.order}${b.stereo ? `:${b.stereo.refs.join(".")}${b.stereo.cis ? "c" : "t"}` : ""}`;
    const centre = ([a, t]: [number, { neighbours: readonly number[]; volume: number }]) => `${a}:${t.neighbours.join(".")}:${t.volume}`;
    content = [mol.el.join(","), mol.bonds.map(bond).join(","), [...mol.tetra].map(centre).join(","), [...mol.straight].join(",")].join("|");
    contents.set(mol, content);
  }
  return content;
}

const contents = new WeakMap<SolidMolecule, string>();

function embedAnew(mol: SolidMolecule, atoms: number[], index: Map<number, number>, starts: number, same: Order): Vec3[] {
  const hop = hops(mol, atoms);
  const T = targetsOf(mol, atoms, index, hop);
  const D = hop.map((row, i) => row.map((h, j) => T.d[i][j] ?? span(h)));
  const rough = majorise(classical(D), D);
  // (eased from the rough placement and from a few others, the atoms
  // scattered through a ball the solid's size - the rough placement lays
  // atoms far apart in the graph far apart in space, and a ring left a boat
  // from it may come out the chair it is from another - the one that keeps
  // its distances best taken)
  let best: Vec3[] = rough;
  let bestMiss = Infinity;
  const size = ownMath.cbrt(atoms.length);
  for (let k = 0; k < starts; k++) {
    const scatter = (i: number, c: number) => size * ownMath.sin(12.9898 * (i + 1) + 78.233 * (c + 1) + 37.719 * k) * ownMath.cos(4.1414 * (i + 1) * (k + 1) + c);
    let X = k ? rough.map((_, i) => [0, 1, 2].map((c) => scatter(i, c)) as Vec3) : rough;
    // the solid is found from distances, which cannot tell a shape from
    // its mirror image: the one whose stereocentres are as given is taken
    if (handedVote(mol, atoms, index, X, same) < 0) X = X.map(([x, y, z]) => [x, y, -z] as Vec3);
    X = rightCentres(mol, atoms, index, settle(X, T, holds(mol, atoms, index, same)), T, same);
    const m = miss(X, T);
    if (m < bestMiss - 1e-9) {
      bestMiss = m;
      best = X;
    }
  }
  return best;
}

/** How many placements a solid is eased from (`embed`). */
const STARTS = 7;

/**
 * How many placements a solid found in its system's own order (`embed`'s `own`) is eased from: enough that the one that keeps its
 * distances best is found from them, not a nearly as good one a start happens to fall into - the solid a system is drawn by in its
 * forms (cageForms) is then the same whatever hangs from it.
 */
const OWN_STARTS = 21;

/** How far a solid misses its distances: each fixed one's miss squared, as hard as it is held, and each pair nearer than it may come. */
function miss(X: Vec3[], T: Targets): number {
  let sum = 0;
  for (let i = 0; i < X.length; i++)
    for (let j = i + 1; j < X.length; j++) {
      const l = ownMath.hypot(X[i][0] - X[j][0], X[i][1] - X[j][1], X[i][2] - X[j][2]);
      const d = T.d[i][j];
      sum += d != null ? T.w[i][j] * ownMath.sq(l - d) : 0.3 * ownMath.sq(Math.max(0, T.least[i][j] - l));
    }
  return sum;
}

/** The solid a cage system is taken to be: its atoms' places in three dimensions - `own`, as found for a system drawn by its forms (`embed`). */
export function solidOf(mol: SolidMolecule, atoms: number[], own: boolean, same: Order): Map<number, Vec3> {
  const X = embed(mol, atoms, own, same);
  return new Map(atoms.map((a, i) => [a, X[i]]));
}

/**
 * The solid with each stereocentre it has the wrong way that three of its
 * bonds in the system fix turned the right way: from how far apart the
 * bonds put the atoms, a ring fusion can come out trans where it is cis
 * (tetrodotoxin's C4a, where its guanidine ring joins the cage). The
 * centre is put through the plane of those three neighbours - its bonds to
 * them keep their lengths - and the solid eased again from there, every
 * centre so fixed held the way round it is given; taken where that leaves
 * fewer wrong.
 */
function rightCentres(mol: SolidMolecule, atoms: readonly number[], index: Map<number, number>, X: Vec3[], T: Targets, same: Order): Vec3[] {
  const fixed = (c: number) => {
    const t = orderedCentre(mol, c, same);
    if (!t) return null;
    const known = t.neighbours.map((n, k) => [n, k] as const).filter(([n]) => n >= 0 && index.has(n));
    return known.length >= 3 ? { t, known } : null;
  };
  const wrong = (Y: Vec3[]) =>
    atoms.filter((c) => {
      const f = fixed(c);
      if (!f) return false;
      const three = f.known.slice(0, 3);
      const left = [0, 1, 2, 3].find((k) => !three.some(([, q]) => q === k))!;
      const p = Y[index.get(c)!];
      const v = three.map(([n]) => subV(Y[index.get(n)!], p));
      return Math.sign(dotV(v[0], crossV(v[1], v[2]))) !== f.t.volume * (left % 2 === 1 ? 1 : -1);
    });
  const bad = wrong(X);
  if (!bad.length) return X;
  const next = X.map((p) => [...p] as Vec3);
  for (const c of bad) {
    const [a, b, d] = fixed(c)!.known.slice(0, 3).map(([n]) => X[index.get(n)!]);
    const nrm = normalise(crossV(subV(b, a), subV(d, a)));
    const p = X[index.get(c)!];
    const k = 2 * dotV(subV(p, a), nrm);
    next[index.get(c)!] = [p[0] - k * nrm[0], p[1] - k * nrm[1], p[2] - k * nrm[2]];
  }
  const settled = settle(next, T, holds(mol, atoms, index, same));
  return wrong(settled).length < bad.length ? settled : X;
}

/** Every stereocentre with three bonds or more in the system, to be held the way round it is given while the solid eases. */
function holds(mol: SolidMolecule, atoms: readonly number[], index: Map<number, number>, same: Order): Held[] {
  return atoms.flatMap((c) => {
    const t = orderedCentre(mol, c, same);
    if (!t) return [];
    const known = t.neighbours.map((n, k) => [n, k] as const).filter(([n]) => n >= 0 && index.has(n));
    if (known.length < 3) return [];
    const three = known.slice(0, 3);
    const left = [0, 1, 2, 3].find((k) => !three.some(([, q]) => q === k))!;
    return [{ c: index.get(c)!, three: three.map(([n]) => index.get(n)!) as [number, number, number], sign: t.volume * (left % 2 === 1 ? 1 : -1) }];
  });
}

/**
 * Whether the solid's stereocentres at its bridgeheads - those whose four
 * bonds the cage itself fixes, three of them inside it - are as their
 * configurations say (+1), the mirror image (-1), or have none to say (0).
 */
export function handedVote(mol: SolidMolecule, atoms: number[], index: Map<number, number>, X: Vec3[], same: Order): number {
  let vote = 0;
  atoms.forEach((a, i) => {
    const t = orderedCentre(mol, a, same);
    if (!t) return;
    const inside = mol.neighbours[a].filter((b) => index.has(b));
    if (inside.length < 3) return;
    const out = mol.neighbours[a].filter((b) => !index.has(b));
    const dirs = outward(mol, a, i, X, index, out, same);
    const v = t.neighbours.slice(0, 3).map((n): Vec3 => {
      if (index.has(n)) {
        const q = X[index.get(n)!];
        return [q[0] - X[i][0], q[1] - X[i][1], q[2] - X[i][2]];
      }
      const k = out.indexOf(n);
      return k >= 0 ? dirs[k] : dirs[0];
    });
    vote += volumeSign(v[0], v[1], v[2]) === t.volume ? 1 : -1;
  });
  return Math.sign(vote);
}

/** Straight away from bonds given as unit vectors: where their sum points the other way. */
export function awayFrom(us: readonly Vec3[]): Vec3 {
  const sum: Vec3 = [0, 1, 2].map((c) => us.reduce((s, u) => s + u[c], 0)) as Vec3;
  return normalise([-sum[0], -sum[1], -sum[2]]);
}


/**
 * The directions, in the solid, of an atom's bonds out of the cage: the
 * tetrahedron's free corners (or, beside a double bond, the plane's), the
 * one a stereocentre's configuration asks for where there is a choice.
 */
export function outward(
  mol: SolidMolecule,
  a: number,
  i: number,
  X: Vec3[],
  index: Map<number, number>,
  out: number[],
  same: Order,
): Vec3[] {
  const inside = mol.neighbours[a].filter((b) => index.has(b));
  const unit = (b: number): Vec3 => {
    const q = X[index.get(b)!];
    return normalise([q[0] - X[i][0], q[1] - X[i][1], q[2] - X[i][2]]);
  };
  const us = inside.map(unit);
  const corners = freeCorners(us);
  const away = awayFrom(us);
  if (corners.length < 2) return out.map(() => away);
  const k = ownMath.cos((54.75 * Math.PI) / 180);
  const double = out.some((b) => {
    const bi = mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`);
    return bi != null && mol.bonds[bi].order === 2;
  });
  if (double) return out.map(() => away);
  if (out.length >= 2) {
    // (which goes to which corner by the structure - the corners told apart
    // by which side of the plane of its first two neighbours inside they
    // lie - and, at a stereocentre, as its configuration asks)
    const [p, q] = [...inside].sort(same).map(unit);
    const [c1, c2] = [...corners].sort((u, v) => Math.sign(dotV(crossV(p, q), v)) - Math.sign(dotV(crossV(p, q), u)));
    const [o1, o2] = [...out].sort(same);
    let pick = new Map([
      [o1, c1],
      [o2, c2],
    ]);
    const t = orderedCentre(mol, a, same);
    if (t && out.length === 2) {
      const dirOf = (n: number): Vec3 => (pick.has(n) ? pick.get(n)! : unit(n));
      const v = t.neighbours.slice(0, 3).map(dirOf);
      if (Math.sign(dotV(v[0], crossV(v[1], v[2]))) !== t.volume) pick = new Map([
        [o1, c2],
        [o2, c1],
      ]);
    }
    return out.map((b) => pick.get(b) ?? away);
  }
  // one bond out and an H: the corner the configuration asks for
  const t = mol.tetra.get(a);
  if (!t) return [away];
  const at = (n: number, corner: Vec3): Vec3 =>
    n === out[0] ? corner : n === -1 ? [0, 1, 2].map((c) => -corner[c] + 2 * away[c] * k) as Vec3 : unit(n);
  for (const corner of corners) {
    const other = corners.find((c) => c !== corner)!;
    const v = t.neighbours.slice(0, 3).map((n) => (n === -1 ? other : at(n, corner)));
    const vol = dotV(v[0], crossV(v[1], v[2]));
    if (Math.sign(vol) === t.volume) return [corner];
  }
  return [away];
}

export const dotV = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const crossV = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const subV = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const normalise = (a: Vec3): Vec3 => {
  const l = ownMath.hypotOf(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
