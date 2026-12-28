/**
 * Where the hydrogens of a molecule's atoms stand, from where its other
 * atoms are, its bonds and how many hydrogens each atom is to have
 * (docs/WORKSPACE.md, *Where its hydrogens stand*): each at the length and
 * the ideal angle of its atom's element and shape (./placeHydrogens), in
 * the room the atom's neighbours leave. What turns about a single bond is
 * staggered, or lies in the plane of a flat group it is conjugated with; of
 * the places a hydroxyl's hydrogen or an amine's could have, those with
 * room. A metal's hydrides stand where its other atoms leave the most room
 * (`hydridesOn`): no geometry of the metal's is known here, nor made up.
 * No atom that is there is moved, and how many hydrogens an atom has
 * is not asked here: it is told.
 *
 * Pure: over points and bonds.
 */
import { surroundings } from "./chainHydrogens";
import type { Radical } from "./molecule";
import { metal } from "./perception/elements";
import { linearMiddle } from "./perception/stereo/runs";
import { angleOf, lengthOf, opposite, pairOn, staggered, THIOL, TETRAHEDRAL, turned, type Point, type Shape } from "./placeHydrogens";

/** An atom with its place, as this reads it. */
export type ShapedAtom = Point & { el: string; charge?: number; radical?: Radical };
/** A bond by its atoms' places in the list, and its order: 2 and 3 a double and a triple bond's, any other - a coordination bond's - a single one's. */
export type ShapedBond = { a1: number; a2: number; order: number };
/** A hydrogen put on an atom (`on`, its place in the list). */
export type HydrogenAt = Point & { on: number };

/** Nearer than this to an atom it is not bonded to, in ångströms, a hydrogen that can turn away does: no two atoms with no bond between them come so near in a molecule at rest, but for a strong hydrogen bond's. */
export const CLASH = 1.6;
/** How far a group is turned at a time, in degrees, where every staggered place has it nearer than that. */
const STEP = 15;

/** The elements whose hydrogens stand near right angles to its other bonds wherever it keeps a lone pair, as a thiol's do: a phosphine's (93.5° in PH3, 97.5° in methylphosphine), an arsine's, a selenol's. */
const NEAR_RIGHT: ReadonlySet<string> = new Set(["P", "S", "As", "Se", "Sb", "Te"]);
/** Those whose two bonds of a pair of them stand about at right angles to one another, seen along the bond between them. */
const CHALCOGENS: ReadonlySet<string> = new Set(["O", "S", "Se", "Te"]);

/** The angle between two hydrogens of an atom with nothing else on it, in degrees: ammonia's, water's, phosphine's and hydrogen sulfide's by measurement; a borane's and a carbocation's flat; else a tetrahedron's. */
function hydrideAngle(el: string, count: number, charge: number): number {
  if (count > 3 || charge > 0) return el === "C" && count === 3 ? 120 : TETRAHEDRAL;
  if (el === "B" || (el === "C" && !charge)) return 120;
  if (NEAR_RIGHT.has(el)) return 92.5;
  return el === "N" ? 106.7 : el === "O" ? 104.5 : TETRAHEDRAL;
}

/** A water's O-H, in ångströms, one by itself: as measured in the gas. */
const WATER_BOND = 0.96;

/** The cosine of the angle, 165 degrees, past which three atoms are taken to be in a line. */
const IN_LINE = 0.966;

const RADIANS = Math.PI / 180;
const cos = (degrees: number) => Math.cos(degrees * RADIANS);
/** Three bonds alike at an atom, each at `angle` to the others: how far apart two of them stand seen along the third, in degrees. */
const turnBetween = (angle: number) => Math.acos(cos(angle) / (1 + cos(angle))) / RADIANS;

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const plus = (a: Point, ...by: readonly (readonly [Point, number])[]): Point =>
  by.reduce((s, [v, k]) => ({ x: s.x + v.x * k, y: s.y + v.y * k, z: s.z + v.z * k }), a);
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const size = (a: Point) => Math.hypot(a.x, a.y, a.z);
const unit = (a: Point): Point => plus({ x: 0, y: 0, z: 0 }, [a, 1 / (size(a) || 1)]);
const between = (a: Point, b: Point) => size(sub(a, b));

/** The two places at `angle` to both of an atom's two neighbours - none, where the two stand too far apart for one. */
function atAngle(at: Point, near: readonly [Point, Point], angle: number, length: number): Point[] {
  const [a, b] = near.map((p) => unit(sub(p, at)));
  const along = cos(angle) / (1 + dot(a, b));
  const up = 1 - along * along * (2 + 2 * dot(a, b));
  const side = cross(a, b);
  if (!(up > 0) || size(side) < 1e-3) return [];
  return [1, -1].map((s) => plus(at, [a, along * length], [b, along * length], [unit(side), s * Math.sqrt(up) * length]));
}

/** Two hydrogens half way between two pairs of places for them, each from the nearer of the other pair. */
function bentFrom(at: Point, pair: readonly Point[], other: readonly Point[], length: number): Point[] {
  const crossed = between(pair[0], other[0]) + between(pair[1], other[1]) > between(pair[0], other[1]) + between(pair[1], other[0]);
  return pair.map((p, k) => plus(at, [unit(plus(sub(p, at), [sub(other[crossed ? 1 - k : k], at), 1])), length]));
}

/** Points spread evenly over a sphere of radius 1, along a spiral. */
function overSphere(n: number): Point[] {
  return Array.from({ length: n }, (_, k) => {
    const z = 1 - (2 * k + 1) / n;
    const r = Math.sqrt(1 - z * z);
    const t = k * Math.PI * (3 - Math.sqrt(5));
    return { x: r * Math.cos(t), y: r * Math.sin(t), z };
  });
}

/** `count` hydrogens where an atom's other bonds leave the most room - as bonds that push one another apart, the nearer the harder - one after another: on an atom of more bonds than a tetrahedron has corners. */
function whereRoom(at: Point, near: readonly Point[], count: number, length: number): Point[] {
  const ways = near.map((p) => unit(sub(p, at)));
  const all = overSphere(200);
  const push = (p: Point) => ways.reduce((sum, w) => sum + 1 / (1.001 - dot(w, p)) ** 3, 0);
  const roomiest = (of: readonly Point[]) => of.reduce((best, p) => (push(p) < push(best) ? p : best));
  for (let k = 0; k < count; k++) {
    let best = roomiest(all);
    // (then about that, by ever smaller steps)
    for (let step = 0.15; step > 0.001; step *= 0.7) best = roomiest([best, ...all.map((p) => unit(plus(best, [p, step])))]);
    ways.push(best);
  }
  return ways.slice(near.length).map((w) => plus(at, [w, length]));
}

/** How far from a metal, in ångströms, an atom still takes room from its hydrides: past a ring's or a phosphine's own atoms. */
const ROUND_METAL = 4.5;

/**
 * `count` hydrides on a metal, where the atoms about it (`about`, bonded to it or not) leave the most room: each is pushed off by every
 * one of them, the harder the nearer it would stand, and moved in turn until all of them rest. So a place left open - an octahedron's
 * sixth, a square's fourth, the one between two rings that lean apart - is taken, and hydrides alone stand as far apart as they can. It
 * is a start for an optimisation, and says nothing of where a hydride is.
 */
function hydridesOn(at: Point, about: readonly Point[], count: number, length: number): Point[] {
  const near = about.filter((p) => between(p, at) < ROUND_METAL);
  const all = overSphere(200);
  const put: Point[] = [];
  const push = (way: Point, k: number) => {
    const p = plus(at, [way, length]);
    const off = (q: Point) => 1 / Math.max(between(p, q), 0.1) ** 6;
    return near.reduce((sum, q) => sum + off(q), 0) + put.reduce((sum, q, j) => (j === k ? sum : sum + off(plus(at, [q, length]))), 0);
  };
  const roomiest = (ways: readonly Point[], k: number) => {
    let [best, least] = [ways[0], push(ways[0], k)];
    for (const w of ways) {
      const p = push(w, k);
      if (p < least) [best, least] = [w, p];
    }
    return best;
  };
  const settle = (from: readonly Point[], k: number) => {
    let best = roomiest(from, k);
    for (let step = 0.3; step > 0.001; step *= 0.7) best = roomiest([best, ...all.map((p) => unit(plus(best, [p, step])))], k);
    return best;
  };
  for (let k = 0; k < count; k++) put.push(settle(all, k));
  // (the first of several stood before the others were there)
  for (let round = 0; count > 1 && round < 12; round++) for (let k = 0; k < count; k++) put[k] = settle([put[k]], k);
  return put.map((w) => plus(at, [w, length]));
}

/** The hydrogens of an atom with nothing else on it, every way it is tried: a pyramid's, a bent molecule's, a tetrahedron's, turned about the atom. */
function alone(at: Point, count: number, angle: number, length: number): Point[][] {
  // (round an axis, each at one angle to it: two half their angle, three so that each two make theirs, a fourth on the axis itself)
  const round = Math.min(count, 3);
  const off = count === 1 ? 0 : count === 2 ? angle / 2 : Math.asin(Math.min(1, Math.sin((angle / 2) * RADIANS) / Math.sin(60 * RADIANS))) / RADIANS;
  return overSphere(24).flatMap((axis) => {
    const first = plus(at, [axis, -1]);
    return (count === 1 ? [0] : [0, 60]).map((t) => [
      ...Array.from({ length: round }, (_, k) => turned(at, first, null, 180 - off, t + (360 / round) * k, length)),
      ...(count > 3 ? [plus(at, [axis, -length])] : []),
    ]);
  });
}

/** The hydrogens each atom of a molecule is given, `counts` by atom, where they stand - clear of `others` too, the atoms about it that are not among its own: in the atoms' order. */
export function hydrogensByShape(atoms: readonly ShapedAtom[], bonds: readonly ShapedBond[], counts: readonly number[], others: readonly (Point & { el: string })[] = []): HydrogenAt[] {
  const all: (Point & { el: string })[] = [...atoms];
  const near: { j: number; order: number }[][] = atoms.map(() => []);
  for (const { a1, a2, order: said } of bonds) {
    if (a1 === a2) continue;
    const order = said === 2 || said === 3 ? said : 1;
    near[a1].push({ j: a2, order });
    near[a2].push({ j: a1, order });
  }
  // (a metal that holds a carbon and its neighbour both - a ring's, an alkene's - is over the bond between them, not at a corner of the carbon's)
  const over = near.map((its, i) =>
    atoms[i].el === "C" ? its.filter(({ j }) => metal.has(atoms[j].el) && its.some((n) => n.j !== j && !metal.has(atoms[n.j].el) && near[n.j].some((f) => f.j === j))).map((n) => n.j) : [],
  );
  over.forEach((metals, i) => {
    if (metals.length) near[i] = near[i].filter((n) => !metals.includes(n.j));
  });

  const multiple = near.map((its) => its.some((n) => n.order >= 2));
  const bondsOf = (i: number) => near[i].length + (counts[i] ?? 0);
  const inThreeRing = (i: number) => near[i].some(({ j }) => near[j].some((n) => n.j !== i && near[i].some((k) => k.j === n.j)));
  const shapes = atoms.map((a, i): Shape => {
    const its = near[i];
    const charge = a.charge ?? 0;
    if (metal.has(a.el)) return "tetrahedral";
    if (its.some((n) => n.order === 3) || linearMiddle(a, its.map((n) => n.order))) return "linear";
    if (bondsOf(i) > 3 || NEAR_RIGHT.has(a.el)) return "tetrahedral";
    if (multiple[i] || over[i].length || a.el === "B" || (a.el === "C" && (charge > 0 || a.radical))) return "flat";
    // (a lone pair beside a double bond, or beside an empty orbital: an amide's nitrogen, an aniline's, a pyrrole's, an enolate's carbon - not in a ring of three, which holds it a pyramid)
    const beside = its.some(({ j }) => (multiple[j] && (atoms[j].el === "C" || atoms[j].el === "N")) || (atoms[j].el === "B" && bondsOf(j) <= 3) || (atoms[j].el === "C" && (atoms[j].charge ?? 0) > 0));
    return (a.el === "N" || a.el === "C") && charge <= 0 && beside && !inThreeRing(i) ? "flat" : "tetrahedral";
  });

  const lengthAt = (i: number): number => {
    const { el } = atoms[i];
    if (el === "O" && counts[i] === 2 && !near[i].length) return WATER_BOND;
    // (a charged group's nitrogens are alike, whichever atom of it its charge is drawn on)
    const charged = [i, ...near[i].flatMap((n) => [n.j, ...near[n.j].map((f) => f.j)])].some((j) => (atoms[j]?.charge ?? 0) > 0 && atoms[j].el !== "H" && !metal.has(atoms[j].el));
    return lengthOf(el, shapes[i], charged);
  };

  /** What an atom's hydrogens are turned by: the atom at the far end of its one bond - or of the line its bond begins, an alkyne's or an allene's - what else that atom has, and how many double bonds in a row lead to it. */
  const beyond = (i: number) => {
    let [from, at, order] = [i, near[i][0].j, near[i][0].order];
    let [steps, doubles] = [1, order === 2 ? 1 : 0];
    while (at < atoms.length && shapes[at] === "linear") {
      const on = near[at].find((n) => n.j !== from);
      if (!on || on.j === i) break;
      [from, at, order] = [at, on.j, on.order];
      steps++;
      if (order === 2) doubles++;
    }
    // (an atom across a metal from it, in the line of their bond, says nothing of a turn about it)
    const back = unit(sub(all[from], all[at]));
    const aside = near[at].filter((n) => n.j !== from && n.j !== i && Math.abs(dot(unit(sub(all[n.j], all[at])), back)) < IN_LINE);
    return { at, others: aside, doubles: doubles === steps ? doubles : 0 };
  };

  /** Every way an atom's hydrogens can stand, the first of them first where all have room; whether they turn about their bond besides. */
  const ways = (i: number): { sets: Point[][]; turn?: (by: number) => Point[] } => {
    const count = counts[i];
    const at = atoms[i];
    const shape = shapes[i];
    const length = lengthAt(i);
    const its = near[i].map((n) => all[n.j]);
    if (metal.has(at.el)) return { sets: [hydridesOn(at, [...all.filter((_, j) => j !== i), ...others], count, length)] };
    if (!its.length) return { sets: alone(at, count, hydrideAngle(at.el, count, at.charge ?? 0), length) };
    if (shape === "linear" && count === 1 && its.length === 1) return { sets: [[opposite(at, its, length)]] };
    const rightAngled = NEAR_RIGHT.has(at.el) && bondsOf(i) <= 3;
    if (its.length > 1) {
      if (count === 1 && its.length === 2 && shape === "tetrahedral") {
        const two = rightAngled ? atAngle(at, [its[0], its[1]], THIOL, length) : pairOn(at, [its[0], its[1]], length);
        return { sets: (two.length ? two : pairOn(at, [its[0], its[1]], length)).map((p) => [p]) };
      }
      if (count === 1 && its.length <= 3) return { sets: [[opposite(at, its, length)]] };
      if (count === 2 && its.length === 2) return { sets: [pairOn(at, [its[0], its[1]], length)] };
      return { sets: [whereRoom(at, its, count, length)] };
    }
    if (count > 3) return { sets: [whereRoom(at, its, count, length)] };

    const [next] = its;
    const end = beyond(i);
    const angle = rightAngled ? THIOL : angleOf(at.el, shape);
    const by = (ref: Point | null) => (torsion: number) => turned(at, next, ref, angle, torsion, length);
    const double = end.others.find((n) => n.order >= 2 && atoms[n.j]?.el === "O") ?? end.others.find((n) => n.order >= 2);
    const endFlat = shapes[end.at] === "flat";
    if (shape === "flat") {
      // (in the plane of what is at the other end - across it, over an even number of double bonds: an allene's; an alkene's on a metal, across the metal)
      const ref = end.others[0]?.j ?? over[i][0];
      const first = (end.doubles && end.doubles % 2 === 0) || (!end.others.length && over[i].length) ? 90 : 0;
      const put = by(ref == null ? null : all[ref]);
      if (count === 1) return { sets: [[put(first + 180)], [put(first)]] };
      const pair = [put(first), put(first + 180)];
      // (an allyl's or a diene's end on a metal: half way from flat to a tetrahedron's, the metal at its fourth corner - its anti hydrogen
      //  bent away from the metal, its syn one turned a little to it)
      if (over[i].length && end.others.some((n) => all[n.j].el !== "H")) return { sets: [bentFrom(at, pair, pairOn(at, [next, all[over[i][0]]], length), length)] };
      return { sets: [pair] };
    }
    if (count === 1 && endFlat && (double || atoms[end.at].el === "B")) {
      // (over its C=O as an acid's stands, or its C=C, an enol's and a phenol's; away from its C=N, an oxime's)
      const put = by(all[(double ?? end.others[0])?.j] ?? null);
      return { sets: (atoms[end.at].el === "N" && end.others.length === 1 ? [180, 0] : [0, 180]).map((t) => [put(t)]) };
    }
    const besides = end.others.map((n) => all[n.j]);
    if (count === 1 && end.at === near[i][0].j && end.others.length === 1 && CHALCOGENS.has(at.el) && CHALCOGENS.has(atoms[end.at].el)) {
      const put = by(besides[0]);
      const apart = at.el === "O" && atoms[end.at].el === "O" ? 115 : 90;
      return { sets: [[put(apart)], [put(-apart)]], turn: (t) => [put(apart + t)] };
    }
    // (a methyl on a flat carbon: by the atom on its single bond, so that one hydrogen lies over the double bond, as propene's)
    const single = endFlat && double ? end.others.find((n) => n.order === 1) : undefined;
    const put = by(single ? all[single.j] : (besides[0] ?? null));
    const first = single ? 180 : staggered(at, next, besides);
    const three = [first, first + 120, first + 240];
    if (count === 3) return { sets: [three.map(put)], turn: (t) => three.map((s) => put(s + t)) };
    if (count === 1) return { sets: three.map((s) => [put(s)]), turn: (t) => [put(first + t)] };
    // (two of the three: the third left to the lone pair)
    const half = turnBetween(angle) / 2;
    const about = (pair: number) => [put(pair + 180 - half), put(pair + 180 + half)];
    return { sets: three.map(about), turn: (t) => about(first + t) };
  };

  const around = surroundings();
  all.forEach((a, i) => around.put(a, a.el, i));
  others.forEach((a) => around.put(a, a.el, -1));
  const placed = new Map<number, Point[]>();
  const put = (i: number, points: readonly Point[]) => {
    placed.set(i, [...points]);
    for (const p of points) {
      const h = all.length;
      all.push({ ...p, el: "H" });
      near.push([{ j: i, order: 1 }]);
      near[i].push({ j: h, order: 1 });
      around.put(p, "H", h);
    }
  };
  /** The nearest a set of an atom's hydrogens comes to any atom but it and its neighbour. */
  const clearance = (points: readonly Point[], about: readonly Point[]) => Math.min(...points.flatMap((p) => about.map((q) => between(p, q))));
  const settle = (i: number) => {
    const { sets, turn } = ways(i);
    if (sets.length === 1 && !turn) return put(i, sets[0]);
    const apart = [i, ...near[i].map((n) => n.j)];
    let best = sets[0];
    let least = Infinity;
    for (const s of sets) {
      const c = s.reduce((sum, p) => sum + around.crowding(p, apart), 0);
      if (c < least) [best, least] = [s, c];
      if (!least) break;
    }
    if (least && turn) {
      const about = [...all, ...others].filter((q, j) => !apart.includes(j) && between(q, atoms[i]) < 2 * CLASH + 1);
      let clear = clearance(best, about);
      for (let t = STEP; clear < CLASH && t < 360; t += STEP) {
        const s = turn(t);
        const c = clearance(s, about);
        if (c > clear) [best, clear] = [s, c];
      }
    }
    put(i, best);
  };

  /** Whether an atom's hydrogens could stand in several places, by its own neighbours and what lies beyond. */
  const several = (i: number) => {
    const n = near[i].length;
    if (n > 1) return n === 2 && counts[i] === 1 && shapes[i] === "tetrahedral";
    return !n || (shapes[i] !== "linear" && counts[i] < (shapes[i] === "flat" ? 2 : 3));
  };
  const turns = (i: number) => near[i].length === 1 && shapes[i] !== "linear";
  const asked = atoms.flatMap((_, i) => (counts[i] > 0 ? [i] : []));
  const [free, one] = [asked.filter(several), asked.filter((i) => !several(i))];
  // (first what stands one way by its atom's own neighbours; then what is turned by what lies beyond - where nothing does yet, last, as two methyls of ethane: the first says how the second stands; then what could stand in several places, in what room all of those leave)
  one.filter((i) => !turns(i)).forEach(settle);
  const [by, last] = [one.filter((i) => turns(i) && beyond(i).others.length), one.filter((i) => turns(i) && !beyond(i).others.length)];
  by.forEach(settle);
  last.forEach(settle);
  free.forEach(settle);
  return asked.flatMap((i) => placed.get(i)!.map((p) => ({ on: i, x: p.x, y: p.y, z: p.z })));
}
