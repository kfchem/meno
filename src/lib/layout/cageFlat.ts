/**
 * A cage laid flat, its bridges inside its outline (docs/LAYOUT-2D.md, *A cage laid flat*): halichondrin B's ketal of four rings.
 *
 * One ring of five or six of the cage is the base, regular, and what is fused on it regular with it. The rest of the cage is one larger
 * ring laid against the base - the outline, sharing one bond or two of it - and every atom left over a one-atom bridge between two
 * atoms of that outline, inside it. The base is where a flat drawing puts it; the outline and the bridges are set by a measure of what
 * a reader needs: bonds near one length and corners even in the outline, each bridge clear of every bond and label, one bond crossing
 * another at the most, near square and away from the atoms. Each stereocentre then has a bond to carry its mark - into its bridge, or
 * out of the base - and which of two crossing bonds is in front is the solid's to say.
 *
 * Pure: found from the molecule's graph and its configurations alone.
 */
import { solidOf } from "./cage";
import type { Point } from "./geometry";
import { isMetal, key, type Molecule, type RingSystem } from "./perceive";
import { extendRingSystem } from "./ringSystem";
import { smallestSets } from "../chem/perception/cages";
import { sharesThreeAtoms } from "../chem/perception/rings";
import * as ownMath from "../ownMath";

/** A cage laid flat: its places, how near each of its atoms is, and for each stereocentre with one the bond its mark goes on, and the one the opposite mark goes on beside it. */
export type CageFlat = {
  pos: Map<number, Point>;
  depth: Map<number, number>;
  marks: ReadonlyMap<number, readonly number[]>;
  /** Where bonds cross, the base's atoms in order, the way round they are to be seen running: from the other side the crossing reads worse. */
  facing: readonly number[] | null;
  /** How many bonds pass over another. */
  crossings: number;
  /** How far it is from what is wanted of it (`Measure`). */
  cost: number;
};

/** A way to lay a cage flat: its base, the outline laid against it, and the bridges inside. */
type Plan = {
  /** The base ring, in order round, from one end of the bonds the outline shares with it to the other and on. */
  base: number[];
  /** How many bonds of the base the outline shares: the base's atoms 0 to `shared` are on it. */
  shared: number;
  /** The outline's own atoms, in order from the base's atom `shared` round to its atom 0. */
  path: number[];
  /** Each one-atom bridge and the two atoms of the outline it joins. */
  bridges: { at: number; ends: [number, number] }[];
  /** A three-membered ring on the base's atom 1, a corner that points into the outline: its two other atoms, the one on the side of the base's atom 0 first (`cageRoundRing`); none otherwise. */
  standing: number[];
};

/** The ring system's one cage laid flat, the rings joined to it round it; null where it is no such cage or cannot be laid so. */
export function cageFlat(mol: Molecule, sys: RingSystem): CageFlat | null {
  return leastOf(mol, sys, false, found);
}

/**
 * The ring system's one cage laid flat round a three-membered ring that stands on its one-atom bridge - the epoxide of a trichothecene:
 * the ring turned out of the base, on the open side of its atom's two bonds in the cage, and the outline opened to go round it. That
 * atom's four bonds then point all round it, and a mark on one of them says which way the ring goes. Null for any other cage.
 */
export function cageRoundRing(mol: Molecule, sys: RingSystem): CageFlat | null {
  return leastOf(mol, sys, true, foundRound);
}

/** The atoms of a ring system with four bonds in it all on one side of them as laid, within half a turn: no mark on one of them can say which way round such an atom is. */
export function onOneSide(mol: Molecule, sys: RingSystem, pos: ReadonlyMap<number, Point>): number[] {
  const inSys = new Set(sys.atoms);
  return sys.atoms.filter((a) => {
    const near = mol.neighbours[a].filter((b) => inSys.has(b));
    if (near.length !== 4) return false;
    const o = pos.get(a)!;
    const ways = near.map((b) => ownMath.atan2(pos.get(b)!.y - o.y, pos.get(b)!.x - o.x)).sort((p, q) => p - q);
    return ways.some((t, k) => (k ? t - ways[k - 1] : t + 2 * Math.PI - ways[3]) > Math.PI - 1e-6);
  });
}

/** The best of the system's plans, laid out, with a ring standing in the outline or bridges in it. */
function leastOf(mol: Molecule, sys: RingSystem, standing: boolean, known: WeakMap<RingSystem, CageFlat | null>): CageFlat | null {
  if (known.has(sys)) return known.get(sys)!;
  let best: { plan: Plan; pos: Map<number, Point>; cost: number } | null = null;
  for (const either of plansOf(mol, sys, standing)) {
    const plan = oneWayRound(mol, either);
    const laid = laidOut(mol, plan);
    // (round a ring standing in it, the larger ring of the cage is the base: a six regular, the five opened)
    const wider = standing && best ? plan.base.length - best.plan.base.length : 0;
    if (!best || wider > 0 || (!wider && laid.cost < best.cost - 1e-9)) best = { plan, ...laid };
  }
  const out = best && finished(mol, sys, best.plan, best.pos, best.cost);
  known.set(sys, out);
  return out;
}

/** Each system's flat cage, once worked out, and its flat cage round a ring. */
const found = new WeakMap<RingSystem, CageFlat | null>();
const foundRound = new WeakMap<RingSystem, CageFlat | null>();

/**
 * Every way to lay the system's cage flat: each ring of five or six of it as the base, each path of its other atoms from it and back that
 * leaves nothing but one-atom bridges - or, `standing`, nothing at all, a three-membered ring on the base's corner in the outline.
 */
function plansOf(mol: Molecule, sys: RingSystem, standing: boolean): Plan[] {
  if (sys.atoms.some((a) => isMetal(mol.el[a]))) return [];
  // (every ring of every smallest set the system has: which of them the molecule was given with never decides)
  const here = [...new Map(smallestSets(mol, sys).flat().map((r) => [[...r].sort((p, q) => p - q).join(","), r] as const)).values()];
  const cages = cagesOf(here);
  if (cages.length !== 1) return [];
  const [cage] = cages;
  const next = new Map<number, number[]>();
  for (const b of cage) {
    const [p, q] = b.split(",").map(Number);
    next.set(p, [...(next.get(p) ?? []), q]);
    next.set(q, [...(next.get(q) ?? []), p]);
  }
  for (const list of next.values()) list.sort((p, q) => p - q);
  const inCage = (r: readonly number[]) => ringBonds(r).every((b) => cage.has(b));
  const beside = here.filter((r) => !inCage(r));
  const plans: Plan[] = [];
  for (const base of here.filter((r) => inCage(r) && (r.length === 5 || r.length === 6))) {
    const inBase = new Set(base);
    // (the rings joined to the cage are laid out from the base: each with a bond of it, none on the side the outline takes)
    for (const start of base)
      for (const path of pathsFrom(start, next, inBase)) {
        const end = path.pop()!;
        const from = base.indexOf(start);
        for (const way of [1, -1]) {
          const round = base.map((_, k) => base[(from + way * k + base.length * 2) % base.length]);
          // (round from the path's end to its start: the shared bonds first)
          const shared = round.indexOf(end);
          if (shared < 1 || shared > MOST_SHARED || (shared * 2 === base.length && way < 0)) continue;
          const stands = standing && shared === 2 ? standingOn(mol, round[1], beside, next) : [];
          const plan = planOf(round, shared, path, next, stands);
          if (!plan || !!stands.length !== standing || !plan.bridges.every((b) => letterAlone(mol, b.at))) continue;
          const taken = new Set(round.slice(0, shared + 1));
          if (beside.some((r) => r.filter((a) => taken.has(a)).length > 1)) continue;
          plans.push(plan);
        }
      }
  }
  return plans;
}

/** The two other atoms of a three-membered ring on atom `a` of a cage, with nothing on them but H: none where there is none. */
function standingOn(mol: Molecule, a: number, beside: readonly (readonly number[])[], inCage: ReadonlyMap<number, number[]>): number[] {
  const ring = beside.find((r) => r.length === 3 && r.includes(a) && r.every((b) => b === a || (!inCage.has(b) && mol.neighbours[b].length === 2)));
  return ring ? ring.filter((b) => b !== a) : [];
}

/** The most bonds of the base the outline shares: with two, one corner of the base points into it. */
const MOST_SHARED = 2;
/** The most atoms an outline has of its own. */
const MOST_PATH = 7;

/** The cages of a system's rings, each as its bonds: two rings or more joined by sharing three atoms, one through the next. */
function cagesOf(rings: readonly (readonly number[])[]): Set<string>[] {
  let cages: (readonly number[])[][] = [];
  for (const ring of rings) {
    const onto = cages.filter((cage) => cage.some((r) => sharesThreeAtoms(r, ring)));
    cages = [...cages.filter((cage) => !onto.includes(cage)), [ring, ...onto.flat()]];
  }
  return cages.filter((cage) => cage.length > 1).map((cage) => new Set(cage.flatMap(ringBonds)));
}

function ringBonds(ring: readonly number[]): string[] {
  return ring.map((a, k) => key(a, ring[(k + 1) % ring.length]));
}

/** Every path of the cage's atoms outside the base from its atom `start` back to another atom of it of a later place in the molecule's order: each its atoms, then the base's atom it ends at. */
function pathsFrom(start: number, next: ReadonlyMap<number, number[]>, inBase: ReadonlySet<number>): number[][] {
  const out: number[][] = [];
  const walk = (at: number, path: number[]) => {
    for (const n of next.get(at)!) {
      if (path.includes(n) || n === start) continue;
      if (inBase.has(n)) {
        if (path.length > 1 && n > start) out.push([...path, n]);
      } else if (path.length < MOST_PATH) walk(n, [...path, n]);
    }
  };
  walk(start, []);
  return out;
}

/** The plan with `path` laid against the base's first `shared` bonds, from its atom 0 to its atom `shared`; null where something is left over that is not a one-atom bridge of that outline, or an outline bond is left out. */
function planOf(base: number[], shared: number, path: readonly number[], next: ReadonlyMap<number, number[]>, standing: number[]): Plan | null {
  const outline = [...base.slice(0, shared + 1), ...[...path].reverse()];
  const on = new Set(outline);
  const round = new Set(ringBonds(outline));
  const placed = new Set([...base, ...path]);
  const bridges: Plan["bridges"] = [];
  for (const [a, near] of next) {
    if (placed.has(a)) continue;
    if (near.length !== 2 || !near.every((n) => on.has(n))) return null;
    bridges.push({ at: a, ends: [near[0], near[1]] });
  }
  if (standing.length ? bridges.length : !bridges.length || bridges.length > MOST_BRIDGES) return null;
  // (no bond of the cage from the path but along it or to a bridge)
  const bridge = new Set(bridges.map((b) => b.at));
  if (path.some((a) => next.get(a)!.some((n) => !bridge.has(n) && !round.has(key(a, n))))) return null;
  return { base, shared, path: [...path].reverse(), bridges, standing };
}

/**
 * The plan, or the same one read round the other way, whichever its shape alone puts first - the bridges by where they join the outline -
 * so that its places never go by the order of the atoms. Where it reads alike both ways, its two drawings are each other's mirror image.
 */
function oneWayRound(mol: Molecule, { base, shared, path, bridges, standing }: Plan): Plan {
  const [first, other] = [[...base.slice(0, shared + 1), ...path], [...base.slice(shared + 1)]];
  const ways = [false, true].map((back) => {
    const outline = back ? [...first.slice(0, shared + 1).reverse(), ...first.slice(shared + 1).reverse()] : first;
    const place = new Map(outline.map((a, i) => [a, i]));
    const joined = bridges.map(({ at, ends }) => ({ at, ends: [...ends].sort((p, q) => place.get(p)! - place.get(q)!) as [number, number] }));
    joined.sort((p, q) => place.get(p.ends[0])! - place.get(q.ends[0])! || place.get(p.ends[1])! - place.get(q.ends[1])!);
    const plan: Plan = { base: [...outline.slice(0, shared + 1), ...(back ? [...other].reverse() : other)], shared, path: outline.slice(shared + 1), bridges: joined, standing: [] };
    plan.standing = lettersApart(mol, plan.base, standing);
    const { bonds, letter } = measureOf(mol, plan);
    return { plan, says: JSON.stringify([letter, bonds]) };
  });
  return ways[ways[1].says < ways[0].says ? 1 : 0].plan;
}

/** The two atoms of a ring standing on the base's atom 1, the one for the side of its atom 0 first: a letter among them on the side with the fewer of the base's letters. */
function lettersApart(mol: Molecule, base: readonly number[], standing: readonly number[]): number[] {
  const weight = (a: number) => Number(mol.el[a] !== "C");
  const [near, far] = [[0, base.length - 1], [2, 3]].map((side) => side.reduce((s, k) => s + weight(base[k]), 0));
  const first = [...standing].sort((p, q) => weight(q) - weight(p) || p - q);
  return near <= far ? first : first.reverse();
}

/** Whether an atom is written as its one letter with nothing on it - an O, an S. A bridge with an H or a group on it has no room inside for them, and a bare carbon there reads as a bend in one bond. */
function letterAlone(mol: Molecule, a: number): boolean {
  return mol.el[a] !== "C" && !mol.hs[a] && !mol.charge[a] && mol.neighbours[a].length === 2;
}

/** The sides of a three-membered ring standing in the outline, in bonds: a little short, so that the outline is opened less for it. */
const STANDING = 0.8;

/** The most bridges laid inside one outline: a reader takes in two, side by side. */
const MOST_BRIDGES = 2;

/** What the outline and the bridges of a plan are set by: the places of the atoms, two numbers each, by their index in `atoms`. */
type Measure = {
  atoms: number[];
  /** The atoms that move, by index: the outline's own and the bridges. */
  free: number[];
  bonds: { a: number; b: number; kind: "base" | "outline" | "bridge" }[];
  /** The outline, in order round. */
  outline: number[];
  /** Whether each atom is written with a letter. */
  letter: boolean[];
  /** The corner wanted of the outline, in radians. */
  corner: number;
  /** The corners of the outline that are not its own to set: the base's, with a bond to a bridge or a ring standing on them. */
  given: number[];
  /** How firmly atoms are kept apart and off the bonds. */
  firm: number;
  /** The base's corner that points into the outline and has a bond to a bridge, with its two neighbours in the base and the bridge. */
  corners: [number, number, number, number][];
  /** Each atom's bonds, as its neighbours. */
  near: number[][];
  /** What is asked of the drawing over and over, listed once: the two bonds at an atom that are to stand apart, the two atoms not bonded, the atom and the bond not its own - each with how far. */
  angles: [number, number, number][];
  apart: [number, number, number][];
  off: [number, number, number, number][];
};

function measureOf(mol: Molecule, { base, shared, path, bridges, standing }: Plan): Measure {
  const atoms = [...base, ...path, ...bridges.map((b) => b.at), ...standing];
  const at = new Map(atoms.map((a, i) => [a, i]));
  const outline = [...base.slice(0, shared + 1), ...path].map((a) => at.get(a)!);
  const bonds: Measure["bonds"] = base.map((_, i) => ({ a: i, b: at.get(base[(i + 1) % base.length])!, kind: "base" as const }));
  for (let k = shared; k < outline.length; k++) bonds.push({ a: outline[k], b: outline[(k + 1) % outline.length], kind: "outline" });
  for (const { at: x, ends } of bridges) for (const e of ends) bonds.push({ a: at.get(e)!, b: at.get(x)!, kind: "bridge" });
  const [first, end] = [atoms.length - standing.length, atoms.length - 1];
  if (standing.length) bonds.push({ a: 1, b: first, kind: "base" }, { a: first, b: end, kind: "base" }, { a: end, b: 1, kind: "base" });
  const near = atoms.map(() => [] as number[]);
  for (const { a, b } of bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const corners: Measure["corners"] = [];
  for (let k = 1; k < shared; k++) for (const n of near[k]) if (n >= base.length && n < first) corners.push([k, k - 1, k + 1, n]);
  const letter = atoms.map((a) => mol.el[a] !== "C");
  const moves = (i: number) => i >= base.length && i < first;
  const angles = near.flatMap((ns, i) => ns.flatMap((j, k) => ns.slice(0, k).flatMap((l): [number, number, number][] => (moves(j) || moves(l) ? [[i, j, l]] : []))));
  const apart = atoms.flatMap((_, i) => atoms.slice(0, i).flatMap((__, j): [number, number, number][] => ((moves(i) || moves(j)) && !near[i].includes(j) ? [[i, j, i >= first ? STANDING_APART : letter[i] && letter[j] ? LETTERS_APART : ATOMS_APART]] : [])));
  const off = atoms.flatMap((_, i) => bonds.flatMap(({ a, b }): [number, number, number, number][] => (a !== i && b !== i && [i, a, b].some(moves) ? [[i, a, b, i >= first ? STANDING_OFF_BOND : letter[i] ? LETTER_OFF_BOND : ATOM_OFF_BOND]] : [])));
  // (the corner a ring stands on points into the outline: the others share evenly what it leaves of the outline's turn)
  const within = 2 * Math.PI - (1 - 2 / base.length) * Math.PI;
  const corner = standing.length ? Math.min(CORNER, ((outline.length - 2) * Math.PI - within) / (outline.length - 1)) : CORNER;
  const given = standing.length ? [1] : corners.map(([i]) => i);
  return { atoms, free: atoms.map((_, i) => i).filter(moves), bonds, outline, letter, corner, given, firm: standing.length ? 10 : 1, corners, near, angles, apart, off };
}

/** How long the outline's bonds and a bridge's are wanted, a little more than a bond: room for what is inside. */
const [OUTLINE_BOND, BRIDGE_BOND] = [1.05, 1.1];
/** The corner wanted of the outline, in radians: between a hexagon's and an octagon's. */
const CORNER = (125 * Math.PI) / 180;
/** How far apart two atoms not bonded are kept, and two letters. */
const [ATOMS_APART, LETTERS_APART] = [0.85, 1];
/** How far a bare atom and a letter are kept from a bond not theirs. */
const [ATOM_OFF_BOND, LETTER_OFF_BOND] = [0.45, 0.55];
/** And each atom of a ring standing in the outline from the outline's atoms and its bonds, all round alike: clear of them, the outline no wider for it than need be. */
const [STANDING_APART, STANDING_OFF_BOND] = [0.72, 0.47];
/** How far from a bare atom and from a letter, along a bond, another bond may cross it: the wedge under the crossing is seen on both its sides. */
const [ATOM_OFF_CROSSING, LETTER_OFF_CROSSING] = [0.45, 0.85];
/** The narrowest two bonds may leave one atom without cost, in radians. */
const NARROW = (42 * Math.PI) / 180;

const under = (v: number, least: number) => (v < least ? ownMath.sq(least - v) : 0);

/** How far places `P` are from what is wanted: the lower the better. */
function costOf(m: Measure, P: Float64Array): number {
  let cost = 0;
  const len = (i: number, j: number) => Math.sqrt(ownMath.sq(P[2 * i] - P[2 * j]) + ownMath.sq(P[2 * i + 1] - P[2 * j + 1]));
  const lens = m.bonds.map(({ a, b }) => len(a, b));
  m.bonds.forEach(({ kind }, k) => {
    if (kind === "outline") cost += 4 * ownMath.sq(lens[k] - OUTLINE_BOND);
    else if (kind === "bridge") cost += 1.2 * ownMath.sq(lens[k] - BRIDGE_BOND) + 20 * under(lens[k], 1);
  });
  // the outline's corners even
  const n = m.outline.length;
  let area = 0;
  for (let k = 0; k < n; k++) {
    const [i, j] = [m.outline[k], m.outline[(k + 1) % n]];
    area += P[2 * i] * P[2 * j + 1] - P[2 * j] * P[2 * i + 1];
  }
  const turn = area < 0 ? -1 : 1;
  for (let k = 0; k < n; k++) {
    const i = m.outline[k];
    if (m.given.includes(i)) continue;
    const [p, q] = [m.outline[(k + n - 1) % n], m.outline[(k + 1) % n]];
    const [ux, uy, vx, vy] = [P[2 * q] - P[2 * i], P[2 * q + 1] - P[2 * i + 1], P[2 * p] - P[2 * i], P[2 * p + 1] - P[2 * i + 1]];
    let t = turn * ownMath.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    if (t < 0) t += 2 * Math.PI;
    cost += 2.4 * ownMath.sq(t - m.corner);
  }
  // two bonds at one atom wide enough apart for a mark on one of them
  const angle = (i: number, j: number, k: number) => {
    const [ux, uy, vx, vy] = [P[2 * j] - P[2 * i], P[2 * j + 1] - P[2 * i + 1], P[2 * k] - P[2 * i], P[2 * k + 1] - P[2 * i + 1]];
    return Math.abs(ownMath.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
  };
  for (const [i, j, k] of m.angles) {
    const [ux, uy, vx, vy] = [P[2 * j] - P[2 * i], P[2 * j + 1] - P[2 * i + 1], P[2 * k] - P[2 * i], P[2 * k + 1] - P[2 * i + 1]];
    // (the angle itself only where it is narrow at all: its cosine more than nothing)
    if (ux * vx + uy * vy > 0) cost += 100 * under(angle(i, j, k), NARROW);
  }
  // a corner of the base in the outline sends its bridge straight on
  for (const [i, p, q, x] of m.corners) cost += 1.2 * ownMath.sq(angle(i, p, x) - angle(i, q, x));
  // atoms and letters apart, and off the bonds
  for (const [i, j, least] of m.apart) {
    const [dx, dy] = [P[2 * i] - P[2 * j], P[2 * i + 1] - P[2 * j + 1]];
    const d = dx * dx + dy * dy;
    if (d < least * least) cost += 20 * m.firm * under(Math.sqrt(d), least);
  }
  for (const [i, a, b, least] of m.off) {
    const [vx, vy, wx, wy] = [P[2 * b] - P[2 * a], P[2 * b + 1] - P[2 * a + 1], P[2 * i] - P[2 * a], P[2 * i + 1] - P[2 * a + 1]];
    const t = Math.max(0, Math.min(1, (vx * wx + vy * wy) / (vx * vx + vy * vy)));
    const [ex, ey] = [wx - t * vx, wy - t * vy];
    const d = ex * ex + ey * ey;
    if (d < least * least) cost += 20 * m.firm * under(Math.sqrt(d), least);
  }
  // bonds crossing: as few as can be, square to each other and away from the atoms
  for (const { k, l, s, t } of crossed(m, P)) {
    const [p, q] = [m.bonds[k], m.bonds[l]];
    cost += p.kind === "bridge" && q.kind === "bridge" ? 1.8 : 18;
    const [ux, uy, vx, vy] = [P[2 * p.b] - P[2 * p.a], P[2 * p.b + 1] - P[2 * p.a + 1], P[2 * q.b] - P[2 * q.a], P[2 * q.b + 1] - P[2 * q.a + 1]];
    cost += 40 * ownMath.sq(1 - Math.abs(ux * vy - uy * vx) / (lens[k] * lens[l]));
    for (const [along, b, long] of [[s, p, lens[k]], [t, q, lens[l]]] as const) {
      cost += 15 * under(along * long, m.letter[b.a] ? LETTER_OFF_CROSSING : ATOM_OFF_CROSSING) + 15 * under((1 - along) * long, m.letter[b.b] ? LETTER_OFF_CROSSING : ATOM_OFF_CROSSING);
    }
  }
  return cost;
}

/** The pairs of bonds that cross, by index, and how far along each the other crosses it. */
function crossed(m: Measure, P: Float64Array): { k: number; l: number; s: number; t: number }[] {
  const out: { k: number; l: number; s: number; t: number }[] = [];
  m.bonds.forEach((p, k) => {
    if (p.kind === "base") return;
    m.bonds.forEach((q, l) => {
      if ((q.kind !== "base" && l >= k) || p.a === q.a || p.a === q.b || p.b === q.a || p.b === q.b) return;
      const [ax, ay, cx, cy] = [P[2 * p.a], P[2 * p.a + 1], P[2 * q.a], P[2 * q.a + 1]];
      const [ux, uy, vx, vy] = [P[2 * p.b] - ax, P[2 * p.b + 1] - ay, P[2 * q.b] - cx, P[2 * q.b + 1] - cy];
      const den = ux * vy - uy * vx;
      if (Math.abs(den) < 1e-12) return;
      const s = ((cx - ax) * vy - (cy - ay) * vx) / den;
      const t = ((cx - ax) * uy - (cy - ay) * ux) / den;
      if (s > 0 && s < 1 && t > 0 && t < 1) out.push({ k, l, s, t });
    });
  });
  return out;
}

/** A plan laid out: the base regular, the rest where the measure is least, from each way of setting its bridges near the one end or the other. */
function laidOut(mol: Molecule, plan: Plan): { pos: Map<number, Point>; cost: number } {
  const m = measureOf(mol, plan);
  const { base, shared, path, bridges, standing } = plan;
  const P = new Float64Array(2 * m.atoms.length);
  const put = (Q: Float64Array, i: number, p: Point) => ([Q[2 * i], Q[2 * i + 1]] = [p.x, p.y]);
  const at = (Q: Float64Array, i: number): Point => ({ x: Q[2 * i], y: Q[2 * i + 1] });
  // the base with the middle of the shared bonds at its foot, the outline under it
  const R = 1 / (2 * ownMath.sin(Math.PI / base.length));
  base.forEach((_, k) => {
    const t = -Math.PI / 2 + ((k - shared / 2) * 2 * Math.PI) / base.length;
    put(P, k, { x: R * ownMath.cos(t), y: R * ownMath.sin(t) });
  });
  // the outline's own atoms round the circle its bonds close from the one end to the other
  const [from, to] = [at(P, shared), at(P, 0)];
  const half = (from.x - to.x) / 2;
  const round = (r: number) => 2 * (path.length + 1) * ownMath.asin(Math.min(1, 1 / (2 * r))) + 2 * ownMath.asin(Math.min(1, half / r));
  let [low, high] = [Math.max(0.5, half), 10];
  for (let k = 0; k < 50; k++) {
    const mid = (low + high) / 2;
    if (round(mid) > 2 * Math.PI) low = mid;
    else high = mid;
  }
  const c = { x: 0, y: from.y - Math.sqrt(Math.max(0, high * high - half * half)) };
  const first = ownMath.atan2(from.y - c.y, from.x - c.x);
  const whole = 2 * Math.PI - (Math.PI - 2 * first);
  path.forEach((_, k) => {
    const t = first - (whole * (k + 1)) / (path.length + 1);
    // (round a ring standing on the base's corner, from below it)
    put(P, base.length + k, { x: c.x + high * ownMath.cos(t), y: (c.y + high * ownMath.sin(t)) * (standing.length ? 2 : 1) });
  });
  // the ring standing on the base's corner straight out of the base
  if (standing.length) {
    const on = at(P, 1);
    standing.forEach((_, k) => put(P, base.length + path.length + k, { x: on.x + (k ? 0.5 : -0.5) * STANDING, y: on.y - Math.sqrt(0.75) * STANDING }));
  }
  const index = new Map(m.atoms.map((a, i) => [a, i]));
  const ways: { P: Float64Array; cost: number }[] = [];
  for (let way = 0; way < 1 << bridges.length; way++) {
    const Q = P.slice();
    bridges.forEach(({ ends }, k) => {
      const [p, q] = ends.map((e) => at(P, index.get(e)!));
      const f = (way >> k) & 1 ? 0.7 : 0.3;
      put(Q, base.length + path.length + k, { x: p.x + f * (q.x - p.x), y: p.y + f * (q.y - p.y) });
    });
    ways.push({ P: Q, cost: settled(m, Q, 0.32, 0.03) });
  }
  // (each in rough steps, the best of them in fine ones)
  const best = ways.reduce((p, q) => (q.cost < p.cost - 1e-9 ? q : p));
  const cost = settled(m, best.P, 0.02, 0.004);
  return { pos: new Map(m.atoms.map((a, i) => [a, at(best.P, i)])), cost };
}

/** The atoms free to move each moved a step while that lowers the measure, the steps ever smaller from `most` to more than `least`; the measure then. `P` itself, changed. */
function settled(m: Measure, P: Float64Array, most: number, least: number): number {
  let cost = costOf(m, P);
  for (let h = most; h > least; h /= 2) {
    for (let pass = 0, moved = true; moved && pass < 40; pass++) {
      moved = false;
      for (const i of m.free) {
        for (const [dx, dy] of EIGHT) {
          const [x, y] = [P[2 * i], P[2 * i + 1]];
          P[2 * i] = x + h * dx;
          P[2 * i + 1] = y + h * dy;
          const now = costOf(m, P);
          if (now < cost - 1e-9) {
            cost = now;
            moved = true;
          } else [P[2 * i], P[2 * i + 1]] = [x, y];
        }
      }
    }
  }
  return cost;
}

const EIGHT: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, -Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2],
];

/** A cage as laid, with the rings joined to it, seen from the side its crossing reads best from: its depth as its solid has it, and the bond each centre's mark goes on. */
function finished(mol: Molecule, sys: RingSystem, plan: Plan, laid: ReadonlyMap<number, Point>, cost: number): CageFlat {
  const pos = new Map(laid);
  const m = measureOf(mol, plan);
  const P = new Float64Array(m.atoms.flatMap((a) => [laid.get(a)!.x, laid.get(a)!.y]));
  const over = crossed(m, P);
  extendRingSystem(mol, sys, pos);
  // (nothing passes over anything, and each centre's bonds point all round it: marked as a flat drawing's are)
  if (plan.standing.length) return { pos, depth: new Map(), marks: new Map(), facing: null, crossings: over.length, cost };
  // how near each atom is: its height over the base's plane in the solid, the base seen the way round it is laid
  const solid = solidOf(mol, sys);
  const way = Math.sign(areaOf(plan.base, laid));
  const height = heightsOver(plan.base.map((a) => solid.get(a)!), way);
  const depth = new Map(sys.atoms.map((a) => [a, plan.base.includes(a) || !laid.has(a) ? 0 : height(solid.get(a)!)]));
  // the bond a centre's mark goes on: into its bridge; else, at an end of the outline's bonds of its own, out of the base; never to another centre
  const free = (n: number) => !mol.tetra.has(n);
  const marks = new Map<number, number[]>();
  for (const { at: b, ends } of plan.bridges) if (free(b)) for (const e of ends) marks.set(e, [b]);
  const ends: [number, number][] = [
    [plan.base[plan.shared], plan.path[0]],
    [plan.base[0], plan.path[plan.path.length - 1]],
  ];
  for (const [e, n] of ends) if (!marks.has(e) && free(n)) marks.set(e, [n]);
  // (a centre with no H of its own - a ketal's carbon - shows the bond beside its bridge's the other way too)
  plan.path.forEach((a, k) => {
    const own = marks.get(a);
    if (!own || mol.hs[a]) return;
    const beside = [plan.path[k - 1] ?? plan.base[plan.shared], plan.path[k + 1] ?? plan.base[0]].filter((n) => free(n) && mol.el[n] === mol.el[own[0]]);
    if (beside.length === 1) own.push(beside[0]);
  });
  // Of two bonds that cross, the one in front is to carry a wedge, not a hash: the cage seen from the side where it does. Both hashed, the
  // one behind is lost among the other's strokes.
  let turned = false;
  if (over.length) {
    const { k, l, s, t } = over[0];
    const rise = (b: number, f: number) => depth.get(m.atoms[m.bonds[b].a])! * (1 - f) + depth.get(m.atoms[m.bonds[b].b])! * f;
    const front = m.bonds[rise(k, s) >= rise(l, t) ? k : l];
    // (an outline's bond in front carries no mark into a bridge: either side is as good)
    turned = front.kind === "bridge" && raised(m.atoms[front.a], m.atoms[front.b], m, laid, solid) < 0;
  }
  if (turned) {
    pos.forEach((q, a) => pos.set(a, { x: -q.x, y: q.y }));
    depth.forEach((d, a) => depth.set(a, d && -d));
  }
  return { pos, depth, marks, facing: over.length ? plan.base : null, crossings: over.length, cost };
}

/** How far, the least way, a flat cage's base as drawn is to be turned for its bonds to lie on the page's lattice (six ways round, and between them), in radians. */
export function offLatticeBy(ring: readonly number[], at: (a: number) => Point): number {
  const [p, q] = [at(ring[0]), at(ring[1])];
  const t = ownMath.atan2(q.y - p.y, q.x - p.x);
  return (Math.PI / 6) * Math.round(t / (Math.PI / 6)) - t;
}

/** Twice the area `ring` runs round as laid: more than nothing where it runs counterclockwise. */
function areaOf(ring: readonly number[], pos: ReadonlyMap<number, Point>): number {
  return ring.reduce((sum, a, k) => {
    const [p, q] = [pos.get(a)!, pos.get(ring[(k + 1) % ring.length])!];
    return sum + p.x * q.y - p.y * q.x;
  }, 0);
}

type Vec = readonly number[];
const minus = (p: Vec, q: Vec) => p.map((v, k) => v - q[k]);
const cross = (p: Vec, q: Vec) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const dot = (p: Vec, q: Vec) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

/** How high a place lies over the plane of a ring, seen from the side the ring runs counterclockwise from (`way` 1) or clockwise (-1). */
function heightsOver(ring: readonly Vec[], way: number): (p: Vec) => number {
  const middle = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / ring.length);
  const up = [0, 0, 0];
  ring.forEach((p, i) => cross(minus(p, middle), minus(ring[(i + 1) % ring.length], middle)).forEach((v, k) => (up[k] += v * way)));
  const long = Math.sqrt(dot(up, up)) || 1;
  return (p) => dot(minus(p, middle), up) / long;
}

/** Which way the bond from a centre to its bridge goes, its two other bonds as laid in the paper: toward the viewer (1) or away (-1), as the centre's configuration has it. */
function raised(centre: number, bridge: number, m: Measure, pos: ReadonlyMap<number, Point>, solid: ReadonlyMap<number, Vec>): number {
  const [p, q] = m.near[m.atoms.indexOf(centre)].map((i) => m.atoms[i]).filter((a) => a !== bridge);
  const to = (a: number) => minus(solid.get(a)!, solid.get(centre)!);
  const [o, u, v] = [pos.get(centre)!, pos.get(p)!, pos.get(q)!];
  return Math.sign(dot(cross(to(p), to(q)), to(bridge))) * Math.sign((u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x));
}
