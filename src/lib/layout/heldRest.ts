/**
 * The ways a part's own drawing goes onto a rest that is held where the chemist drew it (docs/LAYOUT-2D.md, *The rest held*):
 * Clean-up of a part (around.ts `layoutAround`, `held`), nothing outside the part moving.
 *
 * The part is drawn by the engine; what is open is how it goes on. It leaves the rest's atom the way the engine would draw a bond
 * there, whatever the rest's own angles (`openingsAt`); it may be turned over at its bond to the rest, and at each single bond of its
 * own (`flipsOf`) - a chain's other side. Of the ways, the one with the fewest faults, then the nearest to how the engine draws it, then
 * the nearest to how the part lay. Between two atoms of the rest or more that its drawing does not fit, a part gives a little at every
 * angle, its rings and its bonds' lengths kept (`givenAt`).
 */
import { assign, isCross, isFourCentre, sideAtoms, sidesOf, tridentEnds } from "./assemble";
import { add, angleOf, cross, deg, dir, dist, dot, mirror, rad, rotate, scale, segmentsCross, splitOutside, splitWidestGap, sub, TIP_PAIR_HALF, wrap, centroid, type Point } from "./geometry";
import { LABEL_ON_BOND, LABEL_VERTEX, pointToSegment, SCORE_WEIGHTS } from "./metrics";
import { backboneOnward } from "../chem/perception/residues";
import { orderOf, straightThrough, threeRingTip, type Molecule } from "./perceive";
import { isMacrocycle } from "./ringSystem";
import * as ownMath from "../ownMath";

/** A part and the rest it goes onto, atoms by their own index in the whole structure. */
export type HeldPart = {
  /** The whole structure. */
  mol: Molecule;
  /** The part alone, each bond to the rest a stub after its own atoms. */
  sub: Molecule;
  /** The part's atoms, in the order `sub` has them. */
  atoms: readonly number[];
  /** Its bonds to the rest, in the order of `sub`'s stubs: the part's atom, and the rest's. */
  joins: readonly { a: number; f: number }[];
  /** Where each atom is drawn, a bond as 1; the part's own, how it lay. */
  at: readonly (Point | null)[];
  /** The atoms of other parts that have not been drawn yet: nothing is kept clear of them. */
  pending: ReadonlySet<number>;
  /** The rest's atoms drawn in perspective. */
  deep: ReadonlySet<number>;
  /** The H's drawn on the rest. */
  hydrogens: readonly { on: number; at: Point }[];
};

/** A way the part goes on: where each of its atoms is put, and how far, in bonds, its stubs were from the rest's atoms before it gave. */
export type HeldWay = { places: Point[]; mismatch: number };

/** A direction a bond may leave the rest's atom by, and what it costs beside the one the engine takes. */
type Opening = { t: number; cost: number };

/** How far, in radians, the rest's own bonds at an atom may be off the engine's directions for the atom still to be read as drawn by them. */
const OFF_USUAL = rad(15);
/** What a chain that turns back on itself costs, and the other side of a chain from the one it would run on by: less than any fault (`SCORE_WEIGHTS`). */
const TURNED_BACK = 1;
/** The angle a bond into a cross drawn square to the page, or out of one, gives way to (assemble.ts `assign`). */
const GIVING_WAY = rad(150);
/** What another place about an atom of four bonds costs than the one the engine gives a branch there: the chain turned at it, not straight through. */
const OTHER_PLACE = 0.4;
/** Ways this near the best are as good: the one nearest how the part lay is taken. */
const AS_GOOD = 0.5;
/** A part that lies as the engine draws one is left so where that is no worse than the best by this: one turn of a chain, which the whole structure's drawing makes too. */
const LEFT_SO = TURNED_BACK + 0.05;
/** How many ways of turning a part's own bonds over are compared, at most. */
const WAYS_TRIED = 1024;
/** Where no way is free: the bond to the rest turned off its direction, in degrees, and drawn longer, and what each costs. */
const TURNS = [15, -15, 30, -30];
const LONGER = [1.25, 1.5];
const TURN_COST = 0.6 / 15;
const LONGER_COST = 3;
/** What a bond to the rest off its length by a bond, or a degree off its angle, costs. */
const LENGTH_COST = 8;
const ANGLE_COST = 1 / 12;
/** How many of the ways that do not fit are made to give. */
const GIVEN = 6;
/** A part lies as the engine draws one with its bonds this near their length, or drawn longer up to `LONGEST`; its own angles off by no more than `TURNED_ASIDE`; and what a degree off an angle costs it then. */
const AS_DRAWN = 0.01;
const LONGEST = 1.6;
const TURNED_ASIDE = rad(45);
const AS_LIES_COST = 0.03;
/** A bond to the rest is at the standard within these (around.ts `AT_STANDARD_LENGTH`, `AT_STANDARD_ANGLE`). */
const AT_LENGTH = 1e-3;
const AT_ANGLE = rad(0.5);

/** The slots left once each of `taken` has the nearest one to itself, or null where one is further than `OFF_USUAL` from any left. */
function slotsLeft(slots: readonly number[], taken: readonly number[]): number[] | null {
  const free = [...slots];
  for (const t of taken) {
    const near = free.reduce((b, u, i) => (b < 0 || Math.abs(wrap(u - t)) < Math.abs(wrap(free[b] - t)) ? i : b), -1);
    if (near < 0 || Math.abs(wrap(free[near] - t)) > OFF_USUAL) return null;
    free.splice(near, 1);
  }
  return free;
}

/** Every way of giving `count` things a different one each of `slots`, by index. */
function given(count: number, slots: number): number[][] {
  let out: number[][] = [[]];
  for (let i = 0; i < count; i++) out = out.flatMap((g) => Array.from({ length: slots }, (_, s) => s).filter((s) => !g.includes(s)).map((s) => [...g, s]));
  return out;
}

/** The directions, about an atom `f` in no ring with two bonds drawn or more, the engine's way of drawing it leaves for one more; null where those drawn are not as it draws them. */
function byForm(mol: Molecule, f: number, drawn: readonly number[], ways: readonly number[]): number[] | null {
  const n = mol.neighbours[f].length;
  const ends = tridentEnds(mol, f);
  const form = ends ? [0, 120, 180, 240] : isFourCentre(mol, f) ? [0, 120, 210, 270] : n === 3 ? [0, 120, 240] : n === 4 ? [0, 90, 180, 270] : null;
  if (!form) return null;
  const slots = form.map(rad);
  let best = OFF_USUAL;
  let left: { t: number; off: number }[] = [];
  for (const g of given(drawn.length, n)) {
    // (a trident's bond out is its lone one)
    if (ends && drawn.some((v, i) => ends.includes(v) === (g[i] === 0))) continue;
    if (ends && !g.includes(0) && ends.length === drawn.length) continue;
    const offs = ways.map((t, i) => t - slots[g[i]]);
    const turn = offs[0] + offs.reduce((t, o) => t + wrap(o - offs[0]), 0) / offs.length;
    const off = Math.max(...offs.map((o) => Math.abs(wrap(o - turn))));
    if (off > best + rad(1)) continue;
    best = Math.min(best, off);
    slots.forEach((s, i) => {
      if (!g.includes(i)) left.push({ t: s + turn, off });
    });
  }
  left = left.filter((x) => x.off <= best + rad(1));
  return left.length ? left.map((x) => x.t) : null;
}

/**
 * The directions a bond from the rest's atom `f` to `a` may go, the rest as it is drawn (`pos`): as the engine draws a bond there -
 * straight out of a ring, its pair 60 degrees apart; on along a chain, or its other side; the place its form leaves - turned with the
 * rest's own bonds where those are at odd angles, and the middle of the widest gap where they are as no form has them. None at an atom
 * bonded to nothing else.
 */
function openingsAt(mol: Molecule, sides: Map<string, number>, f: number, a: number, pos: ReadonlyMap<number, Point>): Opening[] {
  const drawn = mol.neighbours[f].filter((v) => pos.has(v));
  if (!drawn.length) return [];
  const at = pos.get(f)!;
  const way = (v: number) => angleOf(sub(pos.get(v)!, at));
  const ways = drawn.map(way);
  const left = mol.neighbours[f].filter((v) => !pos.has(v));
  const system = mol.systemOf[f];
  if (system >= 0) {
    const ring = drawn.filter((v) => mol.systemOf[v] === system);
    const centres = mol.ringsOf[f].filter((r) => !isMacrocycle(mol, mol.rings[r])).map((r) => angleOf(sub(centroid(mol.rings[r].map((v) => pos.get(v)!)), at)));
    const slots = splitOutside(ring.map(way), centres, mol.neighbours[f].length - ring.length, threeRingTip(mol, f) ? TIP_PAIR_HALF : undefined);
    const free = slotsLeft(slots, drawn.filter((v) => !ring.includes(v)).map(way));
    return (free ?? splitOutside(ways, centres, 1)).map((t) => ({ t, cost: 0 }));
  }
  if (drawn.length === 1) {
    const out = assign(mol, pos as Map<number, Point>, sides, f, drawn, ways, left).map(([v, t]) => ({ t, cost: v === a ? 0 : OTHER_PLACE }));
    if (left.length > 1 || Math.abs(wrap(out[0].t - ways[0])) > Math.PI - 1e-6) return out;
    // (one bond on: the chain's other side too - `foldsOf` tells which carries it on; and beside a cross, the join giving way only where the rest lies on the lattice)
    const gives = Math.abs(Math.abs(wrap(out[0].t - ways[0])) - GIVING_WAY) < AT_ANGLE ? [GIVING_WAY] : [];
    return [...gives, (2 * Math.PI) / 3].flatMap((by) => [ways[0] + by, ways[0] - by]).map((t) => ({ t, cost: 0 }));
  }
  return (byForm(mol, f, drawn, ways) ?? splitWidestGap(ways, left.length)).map((t) => ({ t, cost: 0 }));
}

/** The directions a part's bond on the rest may go (`openingsAt`): from an atom drawn in perspective, as it was drawn. */
function openingsOf(part: HeldPart, sides: Map<string, number>, { a, f }: { a: number; f: number }, pos: ReadonlyMap<number, Point>): Opening[] {
  const [on, was] = [part.at[f]!, part.at[a]];
  return part.deep.has(f) && was ? [{ t: angleOf(sub(was, on)), cost: 0 }] : openingsAt(part.mol, sides, f, a, pos);
}

/** A single bond of the part's own a side of which may be turned over, and that side's atoms. */
type Flip = { from: number; to: number; side: number[] };
/** Two branches about an atom of four bonds that may change places. */
type Swap = { at: number; one: number[]; other: number[] };
type Change = Flip | Swap;

/** The part's own bonds that can be turned over (`Flip`), by its drawing `p`: single, in no ring, the side turned not the same turned over - its bonds too: a phenyl's double bonds change places. */
function flipsOf(mol: Molecule, p: readonly Point[], own: number): Flip[] {
  const out: Flip[] = [];
  for (const b of mol.bonds) {
    if (b.order !== 1 || b.a >= own || b.b >= own || (mol.systemOf[b.a] >= 0 && mol.systemOf[b.a] === mol.systemOf[b.b])) continue;
    // (the side that does not hold the first bond to the rest)
    const one = sideAtoms(mol, b.a, b.b);
    const [from, to, side] = one.includes(own) ? [b.b, b.a, sideAtoms(mol, b.b, b.a)] : [b.a, b.b, one];
    const over = new Map(side.map((v) => [v, mirror(p[v], p[from], p[to])]));
    const onto = new Map(side.map((v) => [v, side.find((w) => mol.el[w] === mol.el[v] && dist(over.get(v)!, p[w]) < 1e-3)]));
    const inside = mol.bonds.filter((x) => side.includes(x.a) && side.includes(x.b));
    if (side.every((v) => onto.get(v) != null) && inside.every((x) => orderOf(mol, onto.get(x.a)!, onto.get(x.b)!) === x.order)) continue;
    out.push({ from, to, side });
  }
  return out;
}

/**
 * The branches that may change places at the part's own atoms of four bonds in no ring drawn at right angles - a silyl ether's Si, a
 * carbon in a chain: the one straight on from the first bond to the rest with each of the others, but one drawn just as it is.
 */
function swapsOf(mol: Molecule, p: readonly Point[], own: number): Swap[] {
  const out: Swap[] = [];
  for (let v = 0; v < own; v++) {
    if (mol.neighbours[v].length !== 4 || mol.systemOf[v] >= 0 || tridentEnds(mol, v) || isFourCentre(mol, v)) continue;
    const sides = mol.neighbours[v].map((w) => sideAtoms(mol, v, w));
    const back = sides.find((s) => s.includes(own))!;
    const way = (s: readonly number[]) => angleOf(sub(p[s[0]], p[v]));
    const on = sides.filter((s) => s !== back).sort((s, t) => Math.abs(wrap(way(t) - way(back))) - Math.abs(wrap(way(s) - way(back))));
    const end = (s: readonly number[]) => (s.length === 1 && !mol.onward.has(s[0]) ? `${mol.el[s[0]]} ${mol.charge[s[0]]} ${orderOf(mol, v, s[0])}` : null);
    for (const s of on.slice(1)) if (end(s) == null || end(s) !== end(on[0])) out.push({ at: v, one: on[0], other: s });
  }
  return out;
}

/** The drawing `p` with each of `changes` made. */
function changed(p: readonly Point[], changes: readonly Change[]): Point[] {
  const q = [...p];
  for (const c of changes) {
    if ("side" in c) {
      const [u, v] = [q[c.from], q[c.to]];
      for (const s of c.side) if (s !== c.to) q[s] = mirror(q[s], u, v);
      continue;
    }
    const o = q[c.at];
    const by = angleOf(sub(q[c.other[0]], o)) - angleOf(sub(q[c.one[0]], o));
    for (const s of c.one) q[s] = add(o, rotate(sub(q[s], o), by));
    for (const s of c.other) q[s] = add(o, rotate(sub(q[s], o), -by));
  }
  return q;
}

/** The ways of making some of the changes a part's drawing `p` allows (`flipsOf`, `swapsOf`), those of the fewest first, at most `WAYS_TRIED`; and what each costs beside the engine's own. */
function choices(mol: Molecule, p: readonly Point[], own: number): { changes: Change[]; cost: number }[] {
  const all: Change[] = [...flipsOf(mol, p, own), ...swapsOf(mol, p, own)];
  let out: { changes: Change[]; next: number }[] = [{ changes: [], next: 0 }];
  let round = out;
  while (round.length && out.length < WAYS_TRIED) {
    round = round.flatMap((c) =>
      all.slice(c.next).flatMap((f, i) => {
        // (one change of places at an atom is every one: the rest are flips)
        if ("at" in f && c.changes.some((x) => "at" in x && x.at === f.at)) return [];
        return [{ changes: [...c.changes, f], next: c.next + i + 1 }];
      }),
    );
    out = [...out, ...round].slice(0, WAYS_TRIED);
  }
  return out.map(({ changes }) => ({ changes, cost: changes.some((c) => "at" in c) ? OTHER_PLACE : 0 }));
}

/** What a part put at given places runs into, of the rest or of itself, weighed as the engine weighs it (`SCORE_WEIGHTS`). */
function runsInto(part: HeldPart, reach: number): (places: readonly Point[]) => number {
  const { mol, sub: own, atoms, joins, at, pending, hydrogens } = part;
  const n = atoms.length;
  const inPart = new Set(atoms);
  const near = (p: Point) => joins.some(({ f }) => dist(p, at[f]!) < reach);
  const labelledIn = (m: Molecule, a: number) => (m.el[a] !== "C" && m.el[a] !== "*") || m.charge[a] !== 0;
  type Fixed = { p: Point; label: boolean; of: number };
  const fixed: Fixed[] = [];
  const bars: { p: Point; q: Point; a: number; b: number }[] = [];
  const isRest = (a: number) => !inPart.has(a) && !pending.has(a);
  at.forEach((p, a) => {
    if (p && isRest(a) && near(p)) fixed.push({ p, label: labelledIn(mol, a), of: a });
  });
  for (const b of mol.bonds) if (isRest(b.a) && isRest(b.b) && (near(at[b.a]!) || near(at[b.b]!))) bars.push({ p: at[b.a]!, q: at[b.b]!, a: b.a, b: b.b });
  for (const h of hydrogens) {
    if (!isRest(h.on) || !near(h.at)) continue;
    fixed.push({ p: h.at, label: true, of: -1 });
    bars.push({ p: at[h.on]!, q: h.at, a: h.on, b: -1 });
  }
  const label = atoms.map((a) => labelledIn(mol, a));
  const joined = new Map(joins.map(({ f }, k) => [n + k, f]));
  const bonds = own.bonds.map(({ a, b }) => ({ a, b }));
  const bonded = new Set(bonds.flatMap(({ a, b }) => [`${a},${b}`, `${b},${a}`]));
  const W = SCORE_WEIGHTS;
  const pair = (d: number, l1: boolean, l2: boolean) => {
    if (d < 0.5) return W.overlaps;
    if (l1 && l2) return d < 0.8 ? W.crowdedLabels : 0;
    return (l1 || l2) && d < LABEL_VERTEX ? W.crowdedLabels * 0.5 * Math.min(1, (LABEL_VERTEX - d) / 0.1) : 0;
  };
  const lies = (p: Point, l: boolean, u: Point, v: Point) => {
    const r = l ? LABEL_ON_BOND : 0.3;
    if (Math.min(u.x, v.x) - r > p.x || Math.max(u.x, v.x) + r < p.x || Math.min(u.y, v.y) - r > p.y || Math.max(u.y, v.y) + r < p.y) return 0;
    return pointToSegment(p.x, p.y, u.x, u.y, v.x, v.y) < r ? W.clashes : 0;
  };
  return (places) => {
    const place = (i: number) => (i < n ? places[i] : at[joined.get(i)!]!);
    let cost = 0;
    for (let i = 0; i < n; i++) {
      const p = places[i];
      for (const o of fixed) {
        const [dx, dy] = [p.x - o.p.x, p.y - o.p.y];
        if (Math.abs(dx) > 0.8 || Math.abs(dy) > 0.8 || joins.some((j) => j.f === o.of && j.a === atoms[i])) continue;
        cost += pair(ownMath.hypot(dx, dy), label[i], o.label);
      }
      for (let j = i + 1; j < n; j++) if (!bonded.has(`${i},${j}`)) cost += pair(dist(p, places[j]), label[i], label[j]);
      for (const b of bars) cost += lies(p, label[i], b.p, b.q);
    }
    bonds.forEach(({ a, b }, k) => {
      const [u, v] = [place(a), place(b)];
      const [fa, fb] = [joined.get(a), joined.get(b)];
      for (const o of fixed) if (o.of < 0 || (o.of !== fa && o.of !== fb)) cost += lies(o.p, o.label, u, v);
      for (let i = 0; i < n; i++) if (i !== a && i !== b) cost += lies(places[i], label[i], u, v);
      for (const c of bars) if (fa !== c.a && fa !== c.b && fb !== c.a && fb !== c.b && segmentsCross(u, v, c.p, c.q)) cost += W.crossings;
      for (const c of bonds.slice(k + 1)) if (c.a !== a && c.a !== b && c.b !== a && c.b !== b && segmentsCross(u, v, place(c.a), place(c.b))) cost += W.crossings;
    });
    return cost;
  };
}

/**
 * How far a part put at given places lies from how it lay, the squares of the distances summed; of ends alike on one atom - a
 * tert-butyl's methyls - each given the place nearest its own, `places` changed so. Null where how it lay is not known.
 */
function fromLay(part: HeldPart): ((places: Point[]) => number) | null {
  const { sub: own, atoms, at } = part;
  if (atoms.some((a) => !at[a])) return null;
  const lay = atoms.map((a) => at[a]!);
  const alike: number[][] = [];
  atoms.forEach((_, i) => {
    if (own.tetra.has(i)) return;
    const kinds = new Map<string, number[]>();
    for (const v of own.neighbours[i]) {
      if (v >= atoms.length || own.neighbours[v].length !== 1) continue;
      const k = `${own.el[v]} ${own.hs[v]} ${own.charge[v]} ${orderOf(own, i, v)}`;
      kinds.set(k, [...(kinds.get(k) ?? []), v]);
    }
    for (const vs of kinds.values()) if (vs.length > 1) alike.push(vs);
  });
  const off = (p: Point, i: number) => ownMath.sq(p.x - lay[i].x) + ownMath.sq(p.y - lay[i].y);
  return (places) => {
    for (const vs of alike) {
      const spots = vs.map((v) => places[v]);
      const sums = given(vs.length, vs.length).map((g) => ({ g, sum: g.reduce((t, s, i) => t + off(spots[s], vs[i]), 0) }));
      const { g } = sums.reduce((b, c) => (c.sum < b.sum - 1e-9 ? c : b));
      vs.forEach((v, i) => (places[v] = spots[g[i]]));
    }
    return places.reduce((t, p, i) => t + off(p, i), 0);
  };
}

/**
 * What it costs that chains turn back on themselves in the part put at given places: at each single bond in no ring of its own or to the
 * rest, the way on from one end - a peptide's main chain, else the heaviest branch - on the same side as the way on from the other,
 * where the engine carries a chain on as a zigzag (assemble.ts `assign`). `TURNED_BACK` each; where a branch nearly as long takes the
 * chain's place - a pivalate's C=O and its tert-butyl - `OTHER_PLACE`, once. None at an atom drawn straight through, or with two
 * branches as heavy.
 */
function foldsOf(part: HeldPart, sides: Map<string, number>): (places: readonly Point[]) => number {
  const { mol, atoms, at, pending } = part;
  const index = new Map(atoms.map((a, i) => [a, i]));
  // (how many bonds on a branch runs, from `u` out by `v`)
  const runs = (u: number, v: number) => {
    const steps = new Map([[u, 0], [v, 1]]);
    const todo = [v];
    let most = 1;
    for (let h = 0; h < todo.length; h++) {
      for (const w of mol.neighbours[todo[h]]) {
        if (steps.has(w)) continue;
        steps.set(w, (most = steps.get(todo[h])! + 1));
        todo.push(w);
      }
    }
    return most;
  };
  const wayOn = (u: number, from: number): { on: number; sure: boolean } | null => {
    const main = backboneOnward(mol.residues, u, from);
    if (main != null) return { on: main, sure: true };
    const weight = (v: number) => sides.get(`${u}>${v}`) ?? 1;
    const [first, second] = mol.neighbours[u].filter((v) => v !== from).sort((p, q) => weight(q) - weight(p));
    if (first == null || (second != null && weight(second) === weight(first))) return null;
    return { on: first, sure: second == null || runs(u, first) > runs(u, second) + 1 };
  };
  const chains: { atoms: [number, number, number, number]; sure: boolean }[] = [];
  for (const { a, b, order } of mol.bonds) {
    if (order !== 1 || mol.systemOf[a] >= 0 || mol.systemOf[b] >= 0 || straightThrough(mol, a) || straightThrough(mol, b)) continue;
    const [g, c] = [wayOn(a, b), wayOn(b, a)];
    if (!g || !c) continue;
    const four: [number, number, number, number] = [g.on, a, b, c.on];
    if (four.some((v) => index.has(v)) && !four.some((v) => pending.has(v))) chains.push({ atoms: four, sure: g.sure && c.sure });
  }
  return (places) => {
    const place = (v: number) => (index.has(v) ? places[index.get(v)!] : at[v]!);
    let [folds, other] = [0, 0];
    for (const { atoms: [g, a, b, c], sure } of chains) {
      const [pa, along] = [place(a), sub(place(b), place(a))];
      if (cross(along, sub(place(g), pa)) * cross(along, sub(place(c), pa)) <= 1e-3) continue;
      if (sure) folds += TURNED_BACK;
      else other = OTHER_PLACE;
    }
    return folds + other;
  };
}

/** `places` turned about its atom joined to the rest where the engine's way on from there is neither straight nor a third of a turn: beside a cross drawn square to the page. */
function besideCross(part: HeldPart, sides: Map<string, number>, places: Point[]): Point[] {
  const { mol, atoms, joins, at } = part;
  const { a, f } = joins[0];
  if (mol.neighbours[a].length !== 2 || mol.systemOf[a] >= 0) return places;
  const c = mol.neighbours[a].find((v) => v !== f)!;
  if (!isCross(mol, f) && !isCross(mol, c)) return places;
  const [i, j] = [atoms.indexOf(a), atoms.indexOf(c)];
  const pos = new Map<number, Point>([[f, at[f]!], [a, places[i]]]);
  const back = angleOf(sub(at[f]!, places[i]));
  const [[, t]] = assign(mol, pos, sides, a, [f], [back], [c]);
  if (Math.abs(Math.abs(wrap(t - back)) - GIVING_WAY) > AT_ANGLE) return places;
  const now = angleOf(sub(places[j], places[i]));
  const by = [wrap(t - now), wrap(2 * back - t - now)].reduce((p, q) => (Math.abs(q) < Math.abs(p) - 1e-9 ? q : p));
  return Math.abs(by) < 1e-6 || Math.abs(by) > Math.PI / 4 ? places : places.map((p) => add(places[i], rotate(sub(p, places[i]), by)));
}

type Scored = { places: Point[]; mismatch: number; cost: number };

/** The ways of a part on one bond to the rest, each scored (`Scored`). */
function onOne(part: HeldPart, drawings: readonly Point[][], sides: Map<string, number>, pos: ReadonlyMap<number, Point>): Scored[] {
  const { atoms, joins, at } = part;
  const { a, f } = joins[0];
  const n = atoms.length;
  const [i, onto] = [atoms.indexOf(a), at[f]!];
  const reach = Math.max(...drawings[0].map((p) => dist(p, drawings[0][n]))) + 1.6;
  const faults = runsInto(part, reach);
  const openings = openingsOf(part, sides, joins[0], pos);
  const starts = drawings.flatMap((p) => {
    const along = angleOf(sub(p[i], p[n]));
    // (on an atom bonded to nothing else, as the part lay)
    const ways = openings.length ? openings : [{ t: at[a] ? angleOf(sub(at[a]!, onto)) : along, cost: 0 }];
    return ways.map(({ t, cost }) => ({ t, cost, drawn: p.map((q) => add(onto, rotate(sub(q, p[n]), t - along))) }));
  });
  const out: Scored[] = [];
  let best = Infinity;
  const folds = foldsOf(part, sides);
  const ways = choices(part.sub, drawings[0], n).flatMap(({ changes, cost: other }) =>
    starts.map(({ drawn, cost }) => {
      const places = besideCross(part, sides, changed(drawn, changes)).slice(0, n);
      return { places, plain: Math.max(cost, other, 0) + folds(places) };
    }),
  );
  for (const { places, plain } of ways.sort((p, q) => p.plain - q.plain)) {
    if (plain > best + AS_GOOD) break;
    const cost = plain + faults(places);
    best = Math.min(best, cost);
    out.push({ places, mismatch: 0, cost });
  }
  if (best < SCORE_WEIGHTS.clashes) return out;
  // (no way is free: the bond turned off its direction, or drawn longer, where that clears more than it costs)
  for (const s of [...out].sort((p, q) => p.cost - q.cost).slice(0, 2 * GIVEN)) {
    const plain = s.cost - faults(s.places);
    const along = dir(angleOf(sub(s.places[i], onto)));
    for (const turn of [0, ...TURNS]) {
      for (const longer of [1, ...LONGER]) {
        const extra = Math.abs(turn) * TURN_COST + (longer - 1) * LONGER_COST;
        if (!extra || plain + extra > best) continue;
        const places = s.places.map((p) => add(onto, rotate(add(sub(p, onto), scale(along, longer - 1)), rad(turn))));
        const cost = plain + extra + faults(places);
        if (cost < s.cost - 1e-6) out.push({ places, mismatch: 0, cost });
      }
    }
  }
  return out;
}

/** The turn and shift that put the points `from` nearest `onto`, the squares of the distances summed. */
export function nearest(from: readonly Point[], onto: readonly Point[]): (q: Point) => Point {
  const [pc, qc] = [centroid(from), centroid(onto)];
  let [c, s] = [0, 0];
  from.forEach((p, k) => {
    const [u, v] = [sub(p, pc), sub(onto[k], qc)];
    c += dot(u, v);
    s += cross(u, v);
  });
  const turn = ownMath.atan2(s, c);
  return (q) => add(qc, rotate(sub(q, pc), turn));
}

/** How far off its angle, in radians, the bond from the rest's atom to a point is: from the nearest of the directions open there. */
const offOpening = (openings: readonly Opening[], from: Point, to: Point): { t: number; off: number } => {
  const t = angleOf(sub(to, from));
  return openings.reduce((b, o) => (Math.abs(wrap(o.t - t)) < b.off - 1e-9 ? { t: o.t, off: Math.abs(wrap(o.t - t)) } : b), openings.length ? { t, off: Infinity } : { t, off: 0 });
};

/**
 * A part's drawing `p`, put nearest the rest's atoms as `places`, made to end on them, every ring its own shape: the way there taken up
 * a little at every angle, every bond as long as the drawing has it (`firm`), or a little of it by the bonds too - a sulfone's S between
 * two atoms a little nearer each other than two bonds. What it gives, in bonds and degrees, costs.
 */
function givenAt(part: HeldPart, p: readonly Point[], places: readonly Point[], openings: readonly (readonly Opening[])[], firm: boolean): { places: Point[]; cost: number } {
  const { sub: own, joins, at } = part;
  const n = part.atoms.length;
  const q = [...places.slice(0, n), ...joins.map(({ f }) => at[f]!)];
  const rings = own.systems.map((s) => s.atoms).filter((s) => s.every((a) => a < n));
  const inOneRing = (a: number, b: number) => own.systemOf[a] >= 0 && own.systemOf[a] === own.systemOf[b];
  const bonds = own.bonds.filter((b) => !inOneRing(b.a, b.b)).map(({ a, b }) => ({ a, b, l: dist(p[a], p[b]) }));
  const across: { a: number; b: number; l: number; v: number }[] = [];
  for (let v = 0; v < n; v++) {
    const around = own.neighbours[v];
    around.forEach((a, k) => {
      for (const b of around.slice(k + 1)) if (!inOneRing(a, b)) across.push({ a, b, v, l: dist(p[a], p[b]) });
    });
  }
  const pull = ({ a, b, l }: { a: number; b: number; l: number }, k: number) => {
    const d = sub(q[b], q[a]);
    const now = ownMath.hypot(d.x, d.y);
    if (now < 1e-9) return;
    const [wa, wb] = [a < n ? 1 : 0, b < n ? 1 : 0];
    if (!(wa + wb)) return;
    const by = scale(d, (k * (now - l)) / now / (wa + wb));
    if (wa) q[a] = add(q[a], by);
    if (wb) q[b] = sub(q[b], by);
  };
  const kept = () => {
    for (const ring of rings) {
      const move = nearest(ring.map((a) => p[a]), ring.map((a) => q[a]));
      for (const a of ring) q[a] = move(p[a]);
    }
  };
  const ends = joins.map(({ f }, k) => ({ k: n + k, on: own.neighbours[n + k][0], f, l: dist(p[n + k], p[own.neighbours[n + k][0]]) }));
  for (let round = 0; round < 240; round++) {
    if (!firm || round < 160) {
      for (const x of across) pull(x, 0.2);
      ends.forEach(({ on, f, l }, k) => {
        if (!openings[k].length) return;
        const to = add(at[f]!, scale(dir(offOpening(openings[k], at[f]!, q[on]).t), l));
        q[on] = add(q[on], scale(sub(to, q[on]), 0.15));
      });
    }
    for (const b of bonds) pull(b, firm ? 1 : 0.5);
    kept();
  }
  const long = Math.max(0, ...bonds.map(({ a, b, l }) => Math.abs(dist(q[a], q[b]) - l)));
  const angle = (r: readonly Point[], x: { a: number; b: number; v: number }) => wrap(angleOf(sub(r[x.b], r[x.v])) - angleOf(sub(r[x.a], r[x.v])));
  const offs = [...across.map((x) => Math.abs(wrap(angle(q, x) - angle(p, x)))), ...ends.map(({ on, f }, k) => offOpening(openings[k], at[f]!, q[on]).off)];
  return { places: q.slice(0, n), cost: (long > AT_LENGTH ? LENGTH_COST * long : 0) + deg(Math.max(0, ...offs)) * ANGLE_COST };
}

/** The ways of a part between two atoms of the rest or more, each scored (`Scored`); none where every one ends further than `limit` from them. */
function between(part: HeldPart, drawings: readonly Point[][], sides: Map<string, number>, pos: ReadonlyMap<number, Point>, limit: number): Scored[] {
  const { atoms, joins, at } = part;
  const n = atoms.length;
  const reach = Math.max(...drawings[0].map((p) => Math.min(...joins.map((_, k) => dist(p, drawings[0][n + k]))))) + 2.6;
  const faults = runsInto(part, reach);
  const openings = joins.map((j) => openingsOf(part, sides, j, pos));
  const on = joins.map(({ a }) => atoms.indexOf(a));
  const onto = joins.map(({ f }) => at[f]!);
  const all = joins.map((_, k) => k);
  const sets = [all, ...(all.length > 2 ? all.flatMap((i) => all.slice(i + 1).map((j) => [i, j])) : [])];
  const fits: Scored[] = [];
  const gives: (Scored & { drawn: Point[]; plain: number })[] = [];
  let best = Infinity;
  const folds = foldsOf(part, sides);
  for (const { changes, cost: other } of choices(part.sub, drawings[0], n)) {
    for (const d of drawings) {
      const drawn = changed(d, changes);
      for (const ks of sets) {
        const move = nearest(ks.map((k) => drawn[n + k]), ks.map((k) => onto[k]));
        const places = drawn.map(move);
        const stubs = all.map((k) => dist(places[n + k], onto[k]));
        const mismatch = Math.max(...stubs);
        if (mismatch > limit + 1e-9) continue;
        // (a bond at the standard: as long as the part's drawing has it and the way it has it)
        let [exact, off] = [0, 0];
        for (const k of all) {
          const [long, usual] = [dist(places[on[k]], onto[k]), dist(places[on[k]], places[n + k])];
          const turned = Math.abs(wrap(angleOf(sub(onto[k], places[on[k]])) - angleOf(sub(places[n + k], places[on[k]]))));
          if (Math.abs(long - usual) <= AT_LENGTH && turned <= AT_ANGLE) exact++;
          else off += LENGTH_COST * Math.abs(long - usual) + deg(turned) * ANGLE_COST;
          const at0 = offOpening(openings[k], onto[k], places[on[k]]).off;
          if (at0 > AT_ANGLE) off += deg(at0) * ANGLE_COST;
        }
        const mine = places.slice(0, n);
        const plain = other + folds(mine);
        if (plain + Math.min(off, 4 * mismatch) > best + AS_GOOD) continue;
        const run = faults(mine);
        fits.push({ places: mine, mismatch, cost: plain + run + off });
        if (exact >= 2) best = Math.min(best, plain + run + off);
        else gives.push({ places, mismatch, cost: plain + run + 4 * mismatch, drawn, plain });
      }
    }
  }
  for (const g of gives.sort((p, q) => p.cost - q.cost).slice(0, GIVEN)) {
    for (const firm of [true, false]) {
      const r = givenAt(part, g.drawn, g.places, openings, firm);
      fits.push({ places: r.places, mismatch: g.mismatch, cost: g.plain + faults(r.places) + r.cost });
    }
  }
  return fits;
}

/**
 * The part as it lies, scored as its ways are, where it lies as the engine leaves one: every ring its own shape, every bond of its
 * length or drawn longer, no angle of its own off by more than an eighth of a turn - a whole Clean-up turns a branch or draws a bond
 * longer to keep it clear.
 * `exact`: every angle and length as the engine draws them. Null where it lies otherwise.
 */
function asItLies(part: HeldPart, p: readonly Point[], sides: Map<string, number>, pos: ReadonlyMap<number, Point>): (Scored & { exact: boolean }) | null {
  const { mol, sub: own, atoms, joins, at } = part;
  if (atoms.some((a) => !at[a])) return null;
  const n = atoms.length;
  const q = [...atoms.map((a) => at[a]!), ...joins.map(({ f }) => at[f]!)];
  let [off, longer] = [0, 0];
  for (const { a, b } of own.bonds) {
    const by = dist(q[a], q[b]) / dist(p[a], p[b]);
    const ring = own.systemOf[a] >= 0 && own.systemOf[a] === own.systemOf[b];
    if (by < 1 - AS_DRAWN || by > (ring ? 1 + AS_DRAWN : LONGEST)) return null;
    longer = Math.max(longer, by - 1);
  }
  // (at an atom of two bonds beside one of four, the engine gives way as far as straight: an ether's O beside a sulfone's S, a silyl's Si)
  const wide = (v: number) => mol.systemOf[v] < 0 && mol.neighbours[v].length === 2 && mol.neighbours[v].some((w) => mol.neighbours[w].length === 4);
  const turn = (v: Point, p1: Point, p2: Point) => Math.abs(wrap(angleOf(sub(p1, v)) - angleOf(sub(p2, v))));
  const givesWay = (v: Point, p1: Point, p2: Point) => turn(v, p1, p2) > (2 * Math.PI) / 3 - AT_ANGLE;
  const angles = (r: readonly Point[], v: number, ring: boolean) => {
    const round = own.neighbours[v].filter((w) => !ring || own.systemOf[w] === own.systemOf[v]);
    return round.flatMap((a, i) => round.slice(i + 1).map((b) => turn(r[v], r[a], r[b]))).sort((t, u) => t - u);
  };
  for (let v = 0; v < n; v++) {
    if (wide(atoms[v]) && givesWay(q[v], q[own.neighbours[v][0]], q[own.neighbours[v][1]])) continue;
    for (const ring of own.systemOf[v] >= 0 ? [true, false] : [false]) {
      const [now, usual] = [angles(q, v, ring), angles(p, v, ring)];
      const most = Math.max(0, ...now.map((t, i) => Math.abs(t - usual[i])));
      if (most > (ring ? AT_ANGLE : TURNED_ASIDE)) return null;
      off = Math.max(off, most);
    }
  }
  for (const j of joins) {
    const other = wide(j.f) ? pos.get(mol.neighbours[j.f].find((v) => v !== j.a)!) : undefined;
    if (other && givesWay(at[j.f]!, at[j.a]!, other)) continue;
    off = Math.max(off, offOpening(openingsOf(part, sides, j, pos), at[j.f]!, at[j.a]!).off);
  }
  const places = q.slice(0, n);
  const reach = Math.max(...places.map((x) => Math.min(...joins.map(({ f }) => dist(x, at[f]!))))) + 1.6;
  return { places, mismatch: 0, exact: off <= AT_ANGLE && longer <= AT_LENGTH, cost: foldsOf(part, sides)(places) + runsInto(part, reach)(places) + deg(off) * AS_LIES_COST + (longer > AT_LENGTH ? longer : 0) };
}

/**
 * The ways the part goes onto the rest, the best first: of those with the fewest faults that are as good, the one nearest how the part
 * lay - so that a part already drawn so is put back as it was, a chain of it turned once or not, and one just cleaned up stays as it is.
 * `drawings`: the part's own drawing, stubs after its atoms, and its other ways to go on (mirrored; its stubs alike the other way
 * round); `limit`, how far from the rest's atoms its stubs may end.
 */
export function waysHeld(part: HeldPart, drawings: readonly Point[][], limit: number): HeldWay[] {
  const { mol, atoms, joins, at, pending } = part;
  const sides = sidesOf(mol);
  const inPart = new Set(atoms);
  const pos = new Map<number, Point>();
  at.forEach((p, a) => {
    if (p && !inPart.has(a) && !pending.has(a)) pos.set(a, p);
  });
  const ways = joins.length === 1 ? onOne(part, drawings, sides, pos) : between(part, drawings, sides, pos, limit);
  if (!ways.length) return [];
  const lay = fromLay(part);
  const cut = (v: number) => Math.round(v * 1e6);
  // (as it lies, only where the way nearest to it is no better: a chain a little off its angles is put right)
  const lies = lay && asItLies(part, drawings[0], sides, pos);
  if (lies) {
    const nearby = ways.map((w) => ({ w, far: lay(w.places) })).reduce((p, q) => (q.far < p.far - 1e-9 ? q : p));
    if (lies.exact || nearby.w.cost > lies.cost) ways.push(lies);
  }
  const best = Math.min(...ways.map((w) => w.cost));
  const good = (w: Scored) => w.cost <= best + (w === lies && lies.exact ? LEFT_SO : AS_GOOD);
  const seen = (w: Scored) => atoms.map((a, i) => `${mol.el[a]}@${w.places[i].x.toFixed(6)},${w.places[i].y.toFixed(6)}`).sort().join(" ");
  return ways
    .map((w) => ({ ...w, near: good(w) ? 0 : cut(w.cost), far: lay ? cut(lay(w.places)) : 0, cost: cut(w.cost), seen: "" }))
    .sort((p, q) => p.near - q.near || p.far - q.far || p.cost - q.cost || ((p.seen ||= seen(p)) < (q.seen ||= seen(q)) ? -1 : 1))
    .map(({ places, mismatch }) => ({ places, mismatch }));
}
