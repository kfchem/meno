/**
 * How the centres of a cage drawn in perspective point, from which of its bonds passes in front where two cross - whoever drew it.
 *
 * A cage drawn in space with plain bonds says how its centres point by how it lies, and a bond drawn broken where another crosses it says
 * which of the two is nearer. Two ways round of its centres are told apart by asking of each whether there is a cage so made that looks like
 * the drawing: a model whose bonds are as long and as far open as bonds are, no two atoms on one another, seen from the front, with the same
 * bond in front at every gap. Nothing is asked of how Meno would draw either. A drawing is not a photograph - its bonds are drawn about as
 * long as one another, however they run, and its atoms are moved clear of one another - so a model fits by how little the drawing has to be
 * moved for it (`misfit`), and a centre is read only where the best model with that centre the other way round fits clearly worse
 * (`MARGIN`): two that fit about as well say nothing, and it stays unread. A drawing that no model fits (`MOST_MISFIT`) says nothing here
 * either, nor does a cage drawn flat, its rings regular (`REGULAR`): its marks are read by the rules for a flat drawing.
 *
 * What a model may be is bounds alone, no form it should take (`boundsOf`): bond lengths from the elements' covalent radii, the range of
 * angles rings of each size and each atom's bonding have, how near two atoms not bonded come, a double bond's atoms in one plane. The
 * bounds with the sign of the volume each centre's bonds span are those of distance geometry (Crippen and Havel, Distance Geometry and
 * Molecular Conformation, 1988); here they are not embedded but minimised as one sum of squares with the drawing's own, by the
 * limited-memory BFGS method (Nocedal 1980, Math. Comput. 35, 773) with a backtracking step (Armijo 1966, Pacific J. Math. 16, 1), from many
 * starts: the drawing's places, each atom at a depth drawn by lot (the "minimal standard" generator of Park and Miller 1988, Commun. ACM 31,
 * 1192), so that the same drawing always gives the same answer. Only sums, products and square roots go into it, the same in every engine.
 *
 * How far it can be trusted is measured, not derived: the numbers are in docs/PDF.md, *A cage read by which bond passes in front*.
 */
import { singleBondRadius } from "../../elements";
import * as ownMath from "../../../ownMath";
import { bridgedRings, isCage, solidSized } from "../cages";
import { ofTheStructure } from "../graph";
import { markedInCages } from "./cageMarks";
import { ringSystemsOf, smallestRings } from "../rings";
import { sameConfiguration, type DrawnAtom, type DrawnBond } from "../stereo/from2d";
import type { Tetrahedral } from "../stereo/types";

/** What the models kept of one ring system say: each of its atoms' depth, nearer larger, in the drawing's units; and each centre asked after that all of them have one way round. */
export type ModelledCage = { z: Map<number, number>; centres: Map<number, Tetrahedral> };

/**
 * How much worse, at the least, the best model with a centre the other way round fits for the centre to be read, in squared bond lengths:
 * as one atom moved half a bond. By trial, on models drawn from every side, their atoms moved about (docs/PDF.md): none of 4044 centres read
 * was wrong at 0.25, 9 of 1642 at 0.1.
 */
const MARGIN = 0.25;
/**
 * The most a drawing may miss its best model by, for each atom, in squared bond lengths: a sixth of a bond off in the mean. By trial, most
 * cages drawn in space miss by 0.002 to 0.03; one that misses by more is not read. It does not tell a flat drawing (`REGULAR` does): one with
 * a mark left out may miss by as little as 0.01.
 */
const MOST_MISFIT = 0.03;
/** The most atoms - the ring system's and those bonded to it - and the most centres asked after that are looked at: the time goes by both. */
const MOST_ATOMS = 40;
const MOST_ASKED = 16;
/** Starts for each atom, of the first search and of that for each centre the other way round: at one for each atom the nearest other model was missed by none of ten lots in every cage tried but the largest. */
const STARTS = 2;

/** How strongly each bound is held, against the drawing's 1: lengths and angles, atoms apart, a plane, a centre's volume, a gap. */
const HELD = 40;
const APART = 10;
/** The least volume a centre's three bonds span (0.77 at the tetrahedral angle, 0 in a plane): no centre is flat. */
const LEAST_VOLUME = 0.45;
/** How much nearer the bond in front is than the broken one, at the least, in bonds. */
const LEAST_GAP = 0.4;
/** How long the drawing draws a bond in the page, against the mean of its bonds: from all as drawn (1) to all as seen from anywhere (4/pi). */
const SCALE: readonly [number, number] = [0.95, 1.3];
/** How much a group's place counts, against a cage's atom: a group is moved clear of the cage more often. */
const GROUP = 0.5;

type Bound = { i: number; j: number; lo: number; hi: number; k: number };
/** Four atoms' volume, `a`, `b` and `d` seen from `c`: `s` its sign, or 0 for a plane. */
type Volume = readonly [c: number, a: number, b: number, d: number, s: number];
type Gap = { back: readonly [number, number]; front: readonly [number, number]; t: number; u: number };
type Asked = { n: number; at: readonly { x: number; y: number; w: number }[]; bounds: readonly Bound[]; planes: readonly Volume[]; gaps: readonly Gap[] };
/** An atom of a model with three or four bonds, tetrahedral: its neighbours in the model. */
type Corner = { at: number; near: readonly number[] };

/**
 * What the models of each bridged ring system and cage of a drawing say, that has no depth yet: `held` the centres read by their marks (each
 * held that way round), `asked` whether an atom is a centre to be read, `partly` whether something drawn at an atom is not in its bonds. None
 * of a system in which nothing is read: no bond of it drawn broken behind another (`DrawnBond.behind`), an atom of it `partly` known - a model
 * short of a bond is another cage's - no model that fits, or none of its centres sure.
 */
export function modelledCages(atoms: readonly DrawnAtom[], drawn: readonly DrawnBond[], held: ReadonlyMap<number, Tetrahedral>, asked: (i: number) => boolean, partly: (i: number) => boolean = () => false): ModelledCage[] {
  const bonds = drawn.filter(ofTheStructure);
  const neighbours: number[][] = atoms.map(() => []);
  for (const { a, b } of bonds) {
    neighbours[a].push(b);
    neighbours[b].push(a);
  }
  const tetrahedral = (i: number) => neighbours[i].length + atoms[i].hs === 4;
  const el = atoms.map((a) => a.el ?? "C");
  const rings = smallestRings(atoms.length, bonds.map((b) => [b.a, b.b] as const));
  return ringSystemsOf(atoms.length, rings).flatMap((sys) => {
    const own = sys.rings.map((r) => rings[r]);
    if (sys.atoms.some((i) => atoms[i].z != null || partly(i)) || !solidSized(el, sys.atoms, own, MOST_ATOMS) || !(bridgedRings(own) || isCage({ el, rings, neighbours }, sys))) return [];
    if (!bonds.some((b) => b.behind?.length && sys.atoms.includes(b.a) && sys.atoms.includes(b.b))) return [];
    // (rings drawn regular lie flat on the page: two of them at one atom of four bonds are a flat drawing's, no view of a cage, and only a
    //  mark says anything there - as at an atom on such a ring alone, and at those the core has a cage's drawing mark, ./cageMarks)
    const level = own.filter((r) => offRegular(r.map((i) => atoms[i])) < REGULAR);
    const flatAt = (i: number) => level.filter((r) => r.includes(i)).length;
    if (sys.atoms.some((i) => tetrahedral(i) && flatAt(i) > 1)) return [];
    // (and so is one such ring alone, two in three of its atoms tetrahedral, with a bridge drawn across a bond of it - not one that is flat
    //  for the arene or the indole in it, as ibogaine's ring of seven)
    const uneven = unevenness(bonds.flatMap(({ a, b }) => (sys.atoms.includes(a) && sys.atoms.includes(b) ? [ownMath.hypot(atoms[a].x - atoms[b].x, atoms[a].y - atoms[b].y)] : [])));
    const least = (r: readonly number[]) => (r.length < 6 ? REGULAR_FIVE : Math.min(ROUGH, Math.max(REGULAR, UNEVEN * uneven)));
    if (own.some((r) => r.length > 4 && 3 * r.filter(tetrahedral).length >= 2 * r.length && offRegular(r.map((i) => atoms[i])) < least(r) && crossed(r, bonds))) return [];
    const byMark = markedInCages({ atoms: atoms.map((a, i) => ({ el: el[i], hs: a.hs })), bonds: bonds.map(({ a, b, order }) => ({ a, b, order })) }, (i) => atoms[i], (i) => sys.atoms.includes(i));
    const said = (i: number) => asked(i) && !byMark.has(i) && !(flatAt(i) && own.every((r) => !r.includes(i) || level.includes(r)));
    return modelledCage(atoms, bonds, neighbours, rings, sys.atoms, held, said) ?? [];
  });
}

/**
 * How far a ring may be from a regular one to be drawn lying flat, `offRegular`. By trial, a flat drawing's rings are 0.00 to 0.02 off, its
 * rings of five up to 0.12; a cage's drawn in space mostly 0.14 and more, though one of them may lie flat by chance: it is two at one atom
 * that tell, or one with a bridge across it (below).
 */
const REGULAR = 0.12;

/**
 * The same for one ring alone with a bridge across it. A larger ring's limit rises with how uneven the cage's bonds are drawn (`unevenness`),
 * up to a most: a flat drawing's ring is off by its roughness alone, which its bonds show as well - by trial, by at most 1.6 times as much, its
 * atoms moved by up to 0.1 of a bond - and a ring seen from the side by far more: 3.8 and 16 times in cages whose bonds are drawn even. A ring
 * of five is held to less: some cages drawn in space show one all but regular (0.07 off).
 */
const REGULAR_FIVE = 0.05;
const UNEVEN = 2.5;
const ROUGH = 0.2;

/** How uneven lengths are: their standard deviation against their mean. */
function unevenness(lengths: readonly number[]): number {
  const mean = lengths.reduce((s, l) => s + l, 0) / lengths.length;
  return Math.sqrt(lengths.reduce((s, l) => s + ownMath.sq(l - mean), 0) / lengths.length) / mean;
}

/** Whether a bond of a ring and one not of it cross where one of the two is drawn broken. */
function crossed(ring: readonly number[], bonds: readonly DrawnBond[]): boolean {
  const of = (a: number, b: number) => ((k) => k >= 0 && (ring[(k + 1) % ring.length] === b || ring[(k + ring.length - 1) % ring.length] === b))(ring.indexOf(a));
  return bonds.some((b) => b.behind?.some(([p, q]) => of(b.a, b.b) !== of(p, q)));
}

/** How far a drawn ring's corners are from the regular ring that fits them best, against its size: 0 for a regular one. */
function offRegular(ring: readonly { x: number; y: number }[]): number {
  const n = ring.length;
  const [x, y] = [ring.reduce((s, p) => s + p.x, 0) / n, ring.reduce((s, p) => s + p.y, 0) / n];
  const size = ring.reduce((s, p) => s + ownMath.sq(p.x - x) + ownMath.sq(p.y - y), 0);
  // (its corners turned back each by its share of the way round, one way and the other: for a regular ring all in one place)
  const fit = [1, -1].map((way) => {
    let [c, d] = [0, 0];
    ring.forEach((p, k) => {
      const turn = (way * 2 * Math.PI * k) / n;
      c += (p.x - x) * ownMath.cos(turn) + (p.y - y) * ownMath.sin(turn);
      d += (p.y - y) * ownMath.cos(turn) - (p.x - x) * ownMath.sin(turn);
    });
    return (c * c + d * d) / n;
  });
  return Math.sqrt(Math.max(0, 1 - Math.max(...fit) / size));
}

/** What the models of one ring system say (`modelledCages`), or null. */
function modelledCage(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], near: readonly number[][], rings: readonly number[][], system: readonly number[], held: ReadonlyMap<number, Tetrahedral>, asked: (i: number) => boolean): ModelledCage | null {
  const inside = new Set(system);
  // (the ring system's atoms, and those bonded to them, each by its place here)
  const all = [...new Set([...system, ...system.flatMap((i) => near[i])])];
  const place = new Map(all.map((a, i) => [a, i]));
  const own = bonds.filter((b) => (inside.has(b.a) && place.has(b.b)) || (inside.has(b.b) && place.has(b.a)));
  const inner = own.filter((b) => inside.has(b.a) && inside.has(b.b));
  const long = inner.reduce((s, b) => s + ownMath.hypot(atoms[b.a].x - atoms[b.b].x, atoms[b.a].y - atoms[b.b].y), 0) / inner.length;
  // (a group on a wedge or hashes is drawn as a mark has it, not as it is seen: its place says nothing)
  const onMark = new Set(own.flatMap((b) => (b.wedge ? [b.a, b.b] : [])));
  const at = all.map((a) => ({ x: atoms[a].x / long, y: atoms[a].y / long, w: inside.has(a) ? 1 : onMark.has(a) ? 0 : GROUP }));
  const gaps = own.flatMap((b) =>
    (b.behind ?? []).flatMap(([p, q]): Gap[] => {
      const four = [b.a, b.b, p, q].map((i) => place.get(i));
      if (four.some((i) => i == null)) return [];
      const [i, j, k, l] = four as number[];
      const [dx, dy, ex, ey, fx, fy] = [at[j].x - at[i].x, at[j].y - at[i].y, at[l].x - at[k].x, at[l].y - at[k].y, at[k].x - at[i].x, at[k].y - at[i].y];
      const den = dx * ey - dy * ex;
      const [t, u] = [(fx * ey - fy * ex) / den, (fx * dy - fy * dx) / den];
      return t > 0 && t < 1 && u > 0 && u < 1 ? [{ back: [i, j], front: [k, l], t, u }] : [];
    }),
  );
  const corners = system.flatMap((a): Corner[] => {
    const ns = near[a].filter((n) => place.has(n));
    const plain = bonds.every((b) => (b.a !== a && b.b !== a) || b.order === 1);
    return plain && ns.length > 2 && ns.length + atoms[a].hs === 4 ? [{ at: place.get(a)!, near: ns.map((n) => place.get(n)!) }] : [];
  });
  const marks = new Map<number, number>();
  const open: number[] = [];
  const turned = ({ near: ns }: Corner, volume: 1 | -1): Tetrahedral => ({ neighbours: [...ns.map((n) => all[n]), ...(ns.length < 4 ? [-1] : [])], volume });
  corners.forEach((c, k) => {
    const given = held.get(all[c.at]);
    if (given) marks.set(k, sameConfiguration(given, turned(c, 1)) ? 1 : -1);
    else if (asked(all[c.at])) open.push(k);
  });
  if (!gaps.length || !open.length || all.length > MOST_ATOMS || open.length > MOST_ASKED) return null;
  const what: Asked = { n: all.length, at, gaps, ...boundsOf(atoms, bonds, near, rings, all, place) };
  const got = searched(what, corners, marks, open);
  if (!got) return null;
  const s = ((got.v[3 * what.n] + got.v[3 * what.n + 1]) / 2) * long;
  const mean = system.reduce((sum, a) => sum + got.v[3 * place.get(a)! + 2], 0) / system.length;
  return {
    z: new Map(system.map((a) => [a, (got.v[3 * place.get(a)! + 2] - mean) * s])),
    centres: new Map(got.sure.map((k) => [all[corners[k].at], turned(corners[k], got.signs[k] as 1 | -1)])),
  };
}

const CARBON = singleBondRadius("C")!;
const radians = (deg: number) => (deg * Math.PI) / 180;

/** What any model of these atoms keeps: the bounds on how far each two are apart, and the atoms in one plane (this file's header). */
function boundsOf(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], near: readonly number[][], rings: readonly number[][], all: readonly number[], place: ReadonlyMap<number, number>): Pick<Asked, "bounds" | "planes"> {
  const el = (a: number) => atoms[a].el ?? "C";
  const radius = (a: number) => singleBondRadius(el(a)) ?? CARBON;
  const order = new Map(bonds.flatMap((b) => [[`${b.a},${b.b}`, b.order] as const, [`${b.b},${b.a}`, b.order] as const]));
  // (a carbon-carbon single bond one long, a double bond an eighth shorter)
  const length = (a: number, b: number) => ((radius(a) + radius(b)) / (2 * CARBON)) * (order.get(`${a},${b}`)! > 1 ? 0.88 : 1);
  const beside = (r: readonly number[], a: number, b: number) => ((k) => k >= 0 && (r[(k + 1) % r.length] === b || r[(k + r.length - 1) % r.length] === b))(r.indexOf(a));
  const ringOf = (...path: number[]) => Math.min(...rings.filter((r) => path.every((a, i) => !i || beside(r, path[i - 1], a))).map((r) => r.length));
  const flat = all.map((a) => near[a].some((n) => order.get(`${a},${n}`)! > 1));
  const bounds: Bound[] = [];
  const planes: Volume[] = [];
  const done = new Set<number>();
  const add = (i: number, j: number, lo: number, hi: number, k = HELD) => {
    const key = i < j ? i * all.length + j : j * all.length + i;
    if (done.has(key)) return;
    done.add(key);
    bounds.push({ i, j, lo, hi, k });
  };
  const here = all.map((a) => near[a].flatMap((n) => place.get(n) ?? []));
  here.forEach((ns, i) => ns.forEach((j) => ((l) => add(i, j, l - 0.04, l + 0.04))(length(all[i], all[j]))));
  here.forEach((ns, i) => {
    const a = all[i];
    const small = rings.some((r) => r.length < 5 && r.includes(a));
    const heavy = radius(a) > 1;
    for (const p of ns) {
      for (const q of ns) {
        if (p >= q) continue;
        const ring = ringOf(all[p], a, all[q]);
        // (the angles a ring of three, four and five has, and any other atom's; a sulfur's are closer, and an O, an N or an atom of a small ring opens further)
        const straight = near[a].filter((n) => order.get(`${a},${n}`)! > 1).length > 1 || near[a].some((n) => order.get(`${a},${n}`)! > 2);
        const [lo, hi] = ring === 3 ? [56, 64] : ring === 4 ? [82, 96] : ring === 5 ? (flat[i] ? [104, 116] : [heavy ? 88 : 96, 110]) : straight ? [165, 180] : flat[i] ? [112, 132] : [heavy ? 92 : 103, small || el(a) !== "C" ? 126 : 118];
        const [l, m] = [length(a, all[p]), length(a, all[q])];
        const apart = (deg: number) => Math.sqrt(l * l + m * m - 2 * l * m * ownMath.cos(radians(deg)));
        add(p, q, apart(lo), apart(hi));
      }
    }
    if (flat[i] && ns.length === 3) planes.push([i, ns[0], ns[1], ns[2], 0]);
    // (a double bond's atoms and all their neighbours in one plane, on one side of it within a ring)
    for (const j of ns) {
      if (j < i || order.get(`${a},${all[j]}`) !== 2) continue;
      for (const p of ns) {
        for (const q of here[j]) {
          if (p === j || q === i || p === q) continue;
          planes.push([i, p, j, q, 0]);
          if (ringOf(all[p], a, all[j], all[q]) < 8) add(p, q, 1.8, 2.2);
        }
      }
    }
  });
  const three = (i: number, j: number) => here[i].some((p) => here[j].some((q) => here[p].includes(q)));
  all.forEach((_, i) => all.forEach((__, j) => j > i && add(i, j, three(i, j) ? 1.6 : 1.8, Infinity, APART)));
  return { bounds, planes };
}

type Found = { misfit: number; v: Float64Array; signs: number[] };

/**
 * The best model of all, and the corners of `open` it has one way round and every other model that fits about as well has too; null where
 * the best misses the drawing by too much, or none is so. Each corner's other way round is looked for by itself, that corner held so and the
 * others free, till one is found that fits about as well or the starts are used.
 */
function searched(what: Asked, corners: readonly Corner[], marks: ReadonlyMap<number, number>, open: readonly number[]): (Found & { sure: number[] }) | null {
  let lot = 1;
  const next = () => (lot = (lot * 16807) % 2147483647) / 2147483647 - 0.5;
  let best: Found | null = null;
  // (the least misfit found with each corner turned each way: by 1 and -1)
  const least = corners.map(() => new Map<number, number>());
  const start = (hold: ReadonlyMap<number, number>, from: Found | null) => {
    const got = settled(what, corners, hold, (i) => (from ? from.v[3 * i + 2] + next() : 2.4 * next()));
    if (!best || got.misfit < best.misfit) best = got;
    got.signs.forEach((s, k) => least[k].set(s, Math.min(least[k].get(s) ?? Infinity, got.misfit)));
  };
  const starts = STARTS * what.n;
  for (let i = 0; i < starts; i++) start(marks, null);
  const weight = what.at.reduce((s, p) => s + p.w, 0);
  const fits = () => best!.misfit <= MOST_MISFIT * weight;
  const other = (k: number) => least[k].get(-best!.signs[k]) ?? Infinity;
  const looked = new Set<string>();
  for (;;) {
    if (!fits()) return null;
    // (one not yet looked for the way it is not in the best so far: a better model found meanwhile may have turned it)
    const k = open.find((c) => other(c) > best!.misfit + MARGIN && !looked.has(`${c} ${-best!.signs[c]}`));
    if (k == null) break;
    const turned = -best!.signs[k];
    looked.add(`${k} ${turned}`);
    for (let i = 0; i < starts && (least[k].get(turned) ?? Infinity) > best!.misfit + MARGIN; i++) start(new Map([...marks, [k, turned]]), i % 2 ? best : null);
  }
  const sure = open.filter((k) => other(k) > best!.misfit + MARGIN);
  return sure.length ? { ...best!, sure } : null;
}

/** One model from one start: the corners free but those held, then - once it has taken a form - every corner kept the way round it came to. */
function settled(what: Asked, corners: readonly Corner[], hold: ReadonlyMap<number, number>, depth: (i: number) => number): Found {
  const { n, at } = what;
  // (each atom's place, then how the drawing lays the model on the page: its scale each way and its slant, and where)
  const v = new Float64Array(3 * n + 5);
  at.forEach((p, i) => v.set([p.x / 1.1, p.y / 1.1, depth(i)], 3 * i));
  v[3 * n] = v[3 * n + 1] = 1.1;
  const volumes = (signs: ReadonlyMap<number, number>) =>
    corners.flatMap(({ at: c, near: [a, b, d, e] }, k): Volume[] => {
      const s = signs.get(k);
      return !s ? [] : e == null ? [[c, a, b, d, s]] : [[c, a, b, d, s], [c, a, b, e, -s], [c, a, d, e, s], [c, b, d, e, -s]];
    });
  const free = volumes(hold);
  minimised((x, g) => misfit(what, free, 0.3, x, g), v, 40);
  const signs = corners.map(({ at: c, near: [a, b, d] }, k) => hold.get(k) ?? (volume(v, c, a, b, d) < 0 ? -1 : 1));
  const kept = volumes(new Map(signs.map((s, k) => [k, s])));
  return { misfit: minimised((x, g) => misfit(what, kept, 1, x, g), v, 250), v, signs };
}

/** The volume three atoms span seen from a fourth. */
function volume(v: Float64Array, c: number, a: number, b: number, d: number): number {
  const [ax, ay, az, bx, by, bz, dx, dy, dz] = [a, b, d].flatMap((p) => [0, 1, 2].map((k) => v[3 * p + k] - v[3 * c + k]));
  return ax * (by * dz - bz * dy) + ay * (bz * dx - bx * dz) + az * (bx * dy - by * dx);
}

/** How far a model is from what it must keep and from the drawing, the drawing's part weighed by `drawn`: a sum of squares, its slope put into `g`. */
function misfit({ n, at, bounds, planes, gaps }: Asked, volumes: readonly Volume[], drawn: number, v: Float64Array, g: Float64Array): number {
  let sum = 0;
  g.fill(0);
  for (const { i, j, lo, hi, k } of bounds) {
    const [I, J] = [3 * i, 3 * j];
    const x = v[I] - v[J];
    const y = v[I + 1] - v[J + 1];
    const z = v[I + 2] - v[J + 2];
    const d = Math.sqrt(x * x + y * y + z * z) || 1e-9;
    const off = d < lo ? d - lo : d > hi ? d - hi : 0;
    if (!off) continue;
    sum += k * off * off;
    const f = (2 * k * off) / d;
    g[I] += f * x;
    g[I + 1] += f * y;
    g[I + 2] += f * z;
    g[J] -= f * x;
    g[J + 1] -= f * y;
    g[J + 2] -= f * z;
  }
  const solid = ([c, a, b, d, s]: Volume) => {
    const [C, A, B, D] = [3 * c, 3 * a, 3 * b, 3 * d];
    const ax = v[A] - v[C];
    const ay = v[A + 1] - v[C + 1];
    const az = v[A + 2] - v[C + 2];
    const bx = v[B] - v[C];
    const by = v[B + 1] - v[C + 1];
    const bz = v[B + 2] - v[C + 2];
    const dx = v[D] - v[C];
    const dy = v[D + 1] - v[C + 1];
    const dz = v[D + 2] - v[C + 2];
    const ux = by * dz - bz * dy;
    const uy = bz * dx - bx * dz;
    const uz = bx * dy - by * dx;
    const V = ax * ux + ay * uy + az * uz;
    const off = s ? Math.min(0, s * V - LEAST_VOLUME) : V;
    if (!off) return;
    sum += APART * off * off;
    const f = 2 * APART * off * (s || 1);
    const slope = (p: number, x: number, y: number, z: number) => {
      g[p] += f * x;
      g[p + 1] += f * y;
      g[p + 2] += f * z;
      g[C] -= f * x;
      g[C + 1] -= f * y;
      g[C + 2] -= f * z;
    };
    slope(A, ux, uy, uz);
    slope(B, dy * az - dz * ay, dz * ax - dx * az, dx * ay - dy * ax);
    slope(D, ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
  };
  planes.forEach(solid);
  volumes.forEach(solid);
  const o = 3 * n;
  const [across, up, slant, left, foot] = [v[o], v[o + 1], v[o + 2], v[o + 3], v[o + 4]];
  at.forEach((p, i) => {
    const w = drawn * p.w;
    const [x, y] = [v[3 * i], v[3 * i + 1]];
    const ex = across * x + slant * y + left - p.x;
    const ey = slant * x + up * y + foot - p.y;
    sum += w * (ex * ex + ey * ey);
    const [a, b] = [2 * w * ex, 2 * w * ey];
    g[3 * i] += a * across + b * slant;
    g[3 * i + 1] += a * slant + b * up;
    g[o] += a * x;
    g[o + 1] += b * y;
    g[o + 2] += a * y + b * x;
    g[o + 3] += a;
    g[o + 4] += b;
  });
  // (drawn about as large each way, and no larger or smaller than a drawing draws a bond)
  const squeeze = across - up;
  sum += 0.3 * drawn * (squeeze * squeeze + 4 * slant * slant);
  g[o] += 0.6 * drawn * squeeze;
  g[o + 1] -= 0.6 * drawn * squeeze;
  g[o + 2] += 2.4 * drawn * slant;
  const scale = (across + up) / 2;
  const over = scale - Math.min(Math.max(scale, SCALE[0]), SCALE[1]);
  sum += 5 * drawn * over * over;
  g[o] += 5 * drawn * over;
  g[o + 1] += 5 * drawn * over;
  for (const { back: [a, b], front: [c, d], t, u } of gaps) {
    const off = Math.min(0, v[3 * c + 2] * (1 - u) + v[3 * d + 2] * u - v[3 * a + 2] * (1 - t) - v[3 * b + 2] * t - LEAST_GAP);
    sum += APART * off * off;
    const f = 2 * APART * off;
    g[3 * c + 2] += f * (1 - u);
    g[3 * d + 2] += f * u;
    g[3 * a + 2] -= f * (1 - t);
    g[3 * b + 2] -= f * t;
  }
  return sum;
}

/** The last steps the limited-memory BFGS method goes by, as many as it is commonly run with. */
const REMEMBERED = 8;

/** Takes `v` down the slope of `f` to where it lies level, or `most` steps far: the value there (this file's header names the method). */
function minimised(f: (v: Float64Array, g: Float64Array) => number, v: Float64Array, most: number): number {
  const n = v.length;
  const dot = (a: Float64Array, b: Float64Array) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += a[i] * b[i];
    return s;
  };
  const go = (to: Float64Array, by: number, way: Float64Array) => {
    for (let i = 0; i < n; i++) to[i] += by * way[i];
  };
  let g = new Float64Array(n);
  let value = f(v, g);
  let kept: { s: Float64Array; y: Float64Array; r: number }[] = [];
  for (let step = 0; step < most; step++) {
    const way = g.map((x) => -x);
    const parts = kept.map(() => 0);
    for (let k = kept.length - 1; k >= 0; k--) go(way, -(parts[k] = kept[k].r * dot(kept[k].s, way)), kept[k].y);
    const last = kept.length ? kept[kept.length - 1] : null;
    if (last) {
      const by = 1 / (last.r * dot(last.y, last.y));
      for (let i = 0; i < n; i++) way[i] *= by;
    }
    kept.forEach((m, k) => go(way, parts[k] - m.r * dot(m.y, way), m.s));
    const down = dot(g, way);
    const far = way.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    if (far < 1e-7) break;
    let by = Math.min(1, 0.5 / far);
    let moved: Float64Array | null = null;
    const slope = new Float64Array(n);
    let to = value;
    for (let tries = 0; down < 0 && tries < 20 && !moved; tries++, by *= 0.4) {
      const at = v.slice();
      go(at, by, way);
      to = f(at, slope);
      if (to <= value + 1e-4 * by * down) moved = at;
    }
    if (!moved) {
      // (no step down that way: the steps kept are of no more use, and straight down the slope is tried)
      if (!kept.length) break;
      kept = [];
      continue;
    }
    const s = moved.map((x, i) => x - v[i]);
    const y = slope.map((x, i) => x - g[i]);
    const sy = dot(s, y);
    if (sy > 1e-12) kept = [...kept.slice(1 - REMEMBERED), { s, y, r: 1 / sy }];
    const gained = value - to;
    v.set(moved);
    g = slope;
    value = to;
    if (gained < 1e-6 * (1 + value)) break;
  }
  return value;
}
