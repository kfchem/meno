/**
 * Room for the chelates of a metal the layout has set on three lines through it (docs/LAYOUT-2D.md, *A metal with six bonds*): two donors
 * of one ligand stand on neighbouring spokes, 60 degrees apart, and with bonds of the usual length to the metal the ring they close is
 * squeezed out of shape - an acetylacetonate's, a glycinate's, whose NH2 meets the next one - and two rings of a 2,2'-bipyridine lie on
 * those of the next. Those donors go out along their own spokes (Brecher 2008, GR-4.3.5: of rings sharing an atom, the bonds to it
 * lengthened; GR-4.3.7: no further than needed), and what joins them is closed again between them, every ring of the ligand's own as it was
 * and every other bond of the chelate one long. The engine does so for two donors that carry H (lib/layout/engine `chelatesOpened`).
 *
 * Pure.
 */
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import { CHELATE_OPENED, layout2D, type Layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { segmentsCross } from "../../../../lib/layout/geometry";
import { isMetal } from "../../../../lib/layout/perceive";
import * as ownMath from "../../../../lib/ownMath";
import { crownOnMetal } from "./crownOnMetal";
import { onto, reached, turnedRound } from "./shapesLaid";

type Pt = { x: number; y: number };
/** The bonds to donors that lie in rings of their own - a bipyridine's - in bonds: its rings are then regular, and clear of the next ligand's. */
const RINGS_OPENED = 2;
/** The same where a group on one ligand would lie on the next, the first that parts them: longer than these the rings no longer close between their donors. */
const RINGS_WIDER = [2.5, 2.75];
/** How near two atoms of two ligands lie on each other, in bonds: two bonds of one length that cross have two of their ends within 0.71 of each other. */
const MEET = 0.75;
/** The same of two groups written by name, a CF3 on each: their other atoms, a bond further out, would lie on each other. */
const NAMES_MEET = 1.5;
/** How far from 60 degrees apart, in radians, six donors may stand and still be on three lines. */
const EVEN = (10 * Math.PI) / 180;
/** How far from its metal's bond a donor's group beside that bond is turned where ligands lie on each other, and how far from each other its groups and its ring stay at least. */
const BESIDE_METAL = (2 * Math.PI) / 3;
const LEAST_BETWEEN = Math.PI / 3;
const RAD = Math.PI / 180;

/** `laid`, each ligand holding two donors of a six-bond metal on three lines, in a ring of five or six with it, given its room. */
export function chelatesRoom(input: LayoutInput, laid: Layout2D): Layout2D {
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  let out = laid;
  near.forEach((round, m) => {
    if (round.length !== 6 || !isMetal(input.atoms[m].el) || [m, ...round].some((v) => laid.depth[v] != null || input.atoms[v].el === "*")) return;
    const way = (v: number) => ownMath.atan2(laid.y[v] - laid.y[m], laid.x[v] - laid.x[m]);
    const ways = round.map(way).sort((p, q) => p - q);
    if (!ways.every((t, i) => Math.abs((i + 1 < 6 ? ways[i + 1] : ways[0] + 2 * Math.PI) - t - Math.PI / 3) <= EVEN)) return;
    const given = out;
    out = pairsOpened(input, near, given, m, round);
    // (what still lies on itself then: from the drawing as it was, every chelate opened)
    const whole = [...reached(near, m, new Set())].filter((a) => a !== m);
    const left = lyingOn(input, near, out, whole);
    const wider = left ? squeezedOpened(input, near, given, m, round) : null;
    if (wider && lyingOn(input, near, wider, whole) < left) out = wider;
  });
  return out;
}

/**
 * `laid` with each ring of nine that caps a metal drawn as a crown over it (./crownOnMetal), before anything asks how the metal's donors lie:
 * run round the metal, as the layout has it, it is crossed by what else the metal holds. `drawn`: which donor of a metal is across from which
 * in the chemist's drawing, to be kept, or none.
 */
export function crownsRoom(input: LayoutInput, laid: Layout2D, drawn: (m: number, donors: readonly number[]) => ReadonlyMap<number, number> | undefined): Layout2D {
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  let out = laid;
  near.forEach((round, m) => {
    if (round.length !== 6 || [m, ...round].some((v) => laid.depth[v] != null || input.atoms[v].el === "*")) return;
    const kept = drawn(m, round);
    const crown = crownOnMetal(input, out, m, kept);
    if (!crown) return;
    const whole = [...reached(near, m, new Set())].filter((a) => a !== m);
    // (a chelate below it is judged as it will be drawn, given its room)
    const on = lyingOn(input, near, chelatesRoom(input, crown), whole);
    // (each cap has its one crossing; what else would lie on it, only where more did before - or as much, where the donors across from each other
    //  are drawn, which the crown keeps and the ring run round the metal need not)
    const before = lyingOn(input, near, out, whole);
    if (on <= 1 || on < before || (kept && on === before)) out = crown;
  });
  return out;
}

/** `given` with each ligand of `m` that holds two of its donors `round`, in a ring of five or six with it, given its room. */
function pairsOpened(input: LayoutInput, near: readonly (readonly number[])[], given: Layout2D, m: number, round: readonly number[]): Layout2D {
  const pairs = round.flatMap((p) => {
    const unit = reached(near, p, new Set([m]));
    const others = round.filter((d) => d !== p && unit.has(d));
    return others.length !== 1 || others[0] < p ? [] : [[p, others[0]]];
  });
  if (!pairs.length) return given;
  const drawn = new Map<number, Layout2D>();
  const openedTo = (rings: number) => pairs.reduce((l, [p, q]) => opened(input, near, l, m, p, q, rings, drawn) ?? l, given);
  const ligands = pairs.map(([p]) => reached(near, p, new Set([m])));
  const names = new Set(ligands.flatMap((l) => [...l].filter((a) => near[a].length === 1 && (abbreviationStructure(input.atoms[a].el)?.atoms.length ?? 0) > 1)));
  const out = openedTo(RINGS_OPENED);
  if (!onEachOther(out, ligands, names)) return out;
  // (a group that reaches onto the next ligand - a tert-butyl at position 5 of a bipyridine, the CF3 of two ppy: the bonds longer yet, the first length that parts them; where none does, as they were)
  for (const rings of RINGS_WIDER) {
    const wider = openedTo(rings);
    if (!onEachOther(wider, ligands, names)) return wider;
  }
  return out;
}

/**
 * `laid` with every chelate of `m` opened - of four or seven atoms too (a dppm's, a dppb's), and each of the two that a ligand of three
 * donors in a row closes (triphos's) - for a drawing that lies on itself without; null where it has none to open,
 * or its donors close on each other. A donor with two groups has the one beside the metal's bond up to 120 degrees from that bond, as far as leaves
 * 60 between the rest, the other halfway from it to the ring: turned outward from the next ligand. The middle donor of three has its one group straight out.
 */
function squeezedOpened(input: LayoutInput, near: readonly (readonly number[])[], laid: Layout2D, m: number, round: readonly number[]): Layout2D | null {
  const drawn = new Map<number, Layout2D>();
  const rings = round.flatMap((p) => round.flatMap((q) => (q > p && reached(near, p, new Set([m, ...round.filter((d) => d !== p && d !== q)])).has(q) ? [[p, q] as const] : [])));
  // (three donors that close on each other - a triazacyclononane's - stand on no three spokes side by side)
  const closes = (d: number) => rings.filter((r) => r.includes(d)).length;
  if (!rings.length || round.some((d) => closes(d) > 2) || (rings.length > 2 && round.every((d) => closes(d) !== 1))) return null;
  let out = laid;
  for (const [p, q] of rings) out = opened(input, near, out, m, p, q, RINGS_OPENED, drawn, true) ?? out;
  out = groupsOutward(near, out, m, round, rings);
  // (two chlorides across the metal from each other, the one set out further to clear what lay on it: both as near as the nearer)
  const alone = round.filter((d) => near[d].length === 1);
  const from = (d: number) => ({ x: out.x[d] - out.x[m], y: out.y[d] - out.y[m] });
  const far = (d: number) => ownMath.hypot(from(d).x, from(d).y);
  const [x, y] = [[...out.x], [...out.y]];
  for (const d of alone) {
    const across = alone.find((o) => from(o).x * from(d).x + from(o).y * from(d).y < -0.99 * far(o) * far(d));
    const to = across == null ? 1 : Math.min(1, far(across) / far(d));
    [x[d], y[d]] = [out.x[m] + from(d).x * to, out.y[m] + from(d).y * to];
  }
  return levelled({ ...out, x, y }, m, rings);
}

/**
 * `laid` turned about `m`, by the least there is, so that its one chelate - or its two, across `m` from each other - stands level with it, as
 * one laid out alone does; three donors in a row on neighbouring spokes with the middle one up on the left, from whatever drawing they were
 * opened; as it is with chelates another way.
 */
function levelled(laid: Layout2D, m: number, rings: readonly (readonly [number, number])[]): Layout2D {
  const way = (x: number, y: number) => ownMath.atan2(y - laid.y[m], x - laid.x[m]) / RAD;
  const off = (deg: number, every: number) => deg - every * Math.round(deg / every);
  const middle = rings.length === 2 ? rings[0].find((d) => rings[1].includes(d)) : undefined;
  if (middle != null) {
    const at = way(laid.x[middle], laid.y[middle]);
    const beside = rings.flat().filter((d) => d !== middle).every((d) => Math.abs(Math.abs(off(way(laid.x[d], laid.y[d]) - at, 360)) - 60) <= 1);
    return beside && Math.abs(off(150 - at, 360)) > 1 ? turnedRound(laid, m, off(150 - at, 360)) : laid;
  }
  const ways = rings.map(([p, q]) => way((laid.x[p] + laid.x[q]) / 2, (laid.y[p] + laid.y[q]) / 2));
  if (ways.some((w) => Math.abs(off(w - ways[0], 180)) > 1)) return laid;
  return Math.abs(off(ways[0], 180)) > 1 ? turnedRound(laid, m, -off(ways[0], 180)) : laid;
}

/** How many pairs of `atoms`, not bound to each other, lie on each other - nearer than `MEET` where both are written, than half a bond else - and how many bonds of them cross. */
function lyingOn(input: LayoutInput, near: readonly (readonly number[])[], laid: Layout2D, atoms: readonly number[]): number {
  const at = (a: number): Pt => ({ x: laid.x[a], y: laid.y[a] });
  let n = 0;
  atoms.forEach((a, i) => {
    for (const b of atoms.slice(i + 1)) if (!near[a].includes(b) && ownMath.hypot(laid.x[a] - laid.x[b], laid.y[a] - laid.y[b]) < (input.atoms[a].el !== "C" && input.atoms[b].el !== "C" ? MEET : 0.5)) n++;
  });
  const bonds = atoms.flatMap((a) => near[a].flatMap((b) => (b > a || !atoms.includes(b) ? [[a, b] as const] : [])));
  bonds.forEach(([a, b], i) => {
    for (const [c, d] of bonds.slice(i + 1)) if (a !== c && a !== d && b !== c && b !== d && segmentsCross(at(a), at(b), at(c), at(d))) n++;
  });
  return n;
}

/** `laid` with the groups each donor of the chelates `rings` of `m` carries out of them turned as `squeezedOpened` says. */
function groupsOutward(near: readonly (readonly number[])[], laid: Layout2D, m: number, round: readonly number[], rings: readonly (readonly [number, number])[]): Layout2D {
  const x = [...laid.x];
  const y = [...laid.y];
  let hydrogens = laid.hydrogens;
  const way = (a: number, d: number) => ownMath.atan2(y[a] - y[d], x[a] - x[d]);
  for (const d of new Set(rings.flat())) {
    const others = new Set([m, ...round.filter((v) => v !== d)]);
    const inRing = near[d].filter((v) => v !== m && [...others].some((o) => o !== m && reached(near, v, new Set([m, d])).has(o)));
    const groups = near[d].filter((v) => v !== m && !inRing.includes(v));
    const turned = new Map<number, number>();
    if (inRing.length === 2 && groups.length === 1) turned.set(groups[0], way(m, d) + Math.PI);
    else if (inRing.length === 1 && groups.length === 2) {
      // (round from the metal's bond on the side away from the ring: `room` to the ring's own bond)
      const t = ownMath.atan2(ownMath.sin(way(inRing[0], d) - way(m, d)), ownMath.cos(way(inRing[0], d) - way(m, d)));
      const sign = t > 0 ? -1 : 1;
      const room = 2 * Math.PI - Math.abs(t);
      const beside = Math.max(room / 3, Math.min(BESIDE_METAL, room - 2 * LEAST_BETWEEN));
      const from = (v: number) => {
        const a = sign * (way(v, d) - way(m, d));
        return ownMath.atan2(ownMath.sin(a - Math.PI), ownMath.cos(a - Math.PI));
      };
      const [one, two] = [...groups].sort((p, q) => from(p) - from(q));
      turned.set(one, way(m, d) + sign * beside);
      turned.set(two, way(m, d) + (sign * (beside + room)) / 2);
    }
    for (const [v, to] of turned) {
      const by = to - way(v, d);
      const [c, s, o] = [ownMath.cos(by), ownMath.sin(by), { x: x[d], y: y[d] }];
      // (a bond drawn out to give its group room there is one long again)
      const back = Math.max(0, ownMath.hypot(x[v] - o.x, y[v] - o.y) - 1);
      const move = (p: Pt): Pt => ({ x: o.x + (p.x - o.x) * c - (p.y - o.y) * s - back * ownMath.cos(to), y: o.y + (p.x - o.x) * s + (p.y - o.y) * c - back * ownMath.sin(to) });
      const own = reached(near, v, new Set([d]));
      for (const a of own) ({ x: x[a], y: y[a] } = move({ x: x[a], y: y[a] }));
      hydrogens = hydrogens.map((h) => (own.has(h.on) ? { ...h, at: move(h.at) } : h));
    }
  }
  return { ...laid, x, y, hydrogens };
}

/** Whether an atom of one of the `ligands` lies on one of another, or a bond of the one across a bond of the other: two atoms nearer than `MEET`, two of the `names` than `NAMES_MEET`. */
const onEachOther = (laid: Layout2D, ligands: readonly ReadonlySet<number>[], names: ReadonlySet<number>): boolean =>
  ligands.some((one, i) => ligands.slice(i + 1).some((other) => [...one].some((a) => [...other].some((b) => ownMath.hypot(laid.x[a] - laid.x[b], laid.y[a] - laid.y[b]) < (names.has(a) && names.has(b) ? NAMES_MEET : MEET)))));

/** The shortest way from `p` to `q` in `near`, not through `m`: its atoms, both ends among them. */
function wayRound(near: readonly (readonly number[])[], m: number, p: number, q: number): number[] {
  const from = new Map([[p, p]]);
  for (const todo = [p]; todo.length && !from.has(q); ) {
    const u = todo.shift()!;
    for (const v of near[u])
      if (v !== m && !from.has(v)) {
        from.set(v, u);
        todo.push(v);
      }
  }
  const way = [q];
  while (way[0] !== p) way.unshift(from.get(way[0])!);
  return way;
}

/**
 * `laid` with the ligand of `m` holding its donors `p` and `q` as it is drawn alone, on the side of the two it was on: its rings regular, where
 * they were drawn out of shape to stand on two spokes. `laid` itself where it holds a configuration to keep, or hydrogens drawn. `drawn`, the
 * ligands drawn alone so far, by their first donor: one tried at several lengths is laid out once.
 */
function asAlone(input: LayoutInput, near: readonly (readonly number[])[], laid: Layout2D, m: number, p: number, q: number, drawn: Map<number, Layout2D>): Layout2D {
  const unit = reached(near, p, new Set([m]));
  const atoms = [...unit].sort((a, b) => a - b);
  const bonds = input.bonds.filter((b) => unit.has(b.a) && unit.has(b.b));
  if (bonds.some((b) => b.stereo) || laid.wedges.some((w) => unit.has(w.from)) || laid.hydrogens.some((h) => unit.has(h.on)) || atoms.some((a) => laid.depth[a] != null)) return laid;
  const place = new Map(atoms.map((a, i) => [a, i]));
  const alone = drawn.get(p) ?? layout2D({ atoms: atoms.map((a) => input.atoms[a]), bonds: bonds.map((b) => ({ ...b, a: place.get(b.a)!, b: place.get(b.b)! })) });
  drawn.set(p, alone);
  if (alone.depth.some((z) => z != null)) return laid;
  const own = (a: number): Pt => ({ x: alone.x[place.get(a)!], y: alone.y[place.get(a)!] });
  const was = (a: number): Pt => ({ x: laid.x[a], y: laid.y[a] });
  // (which side of the line of its donors most of it is on)
  const side = (at: (a: number) => Pt) => atoms.reduce((s, a) => s + (at(q).x - at(p).x) * (at(a).y - at(p).y) - (at(q).y - at(p).y) * (at(a).x - at(p).x), 0) > 0;
  const move = onto(own(p), own(q), was(p), was(q), side(own) !== side(was));
  const x = [...laid.x];
  const y = [...laid.y];
  for (const a of atoms) ({ x: x[a], y: y[a] } = move(own(a)));
  return { ...laid, x, y };
}

/** `given` with the donors `p` and `q` of `m` out along their spokes - to `rings` bonds where they lie in rings of their own - and the ring between them closed again, or null where it is as wide already, or is a ring of another size. */
function opened(input: LayoutInput, near: readonly (readonly number[])[], given: Layout2D, m: number, p: number, q: number, rings: number, drawn: Map<number, Layout2D>, anySize = false): Layout2D | null {
  const ring = wayRound(near, m, p, q);
  if (ring.length < (anySize ? 3 : 4) || ring.length > (anySize ? 6 : 5)) return null;
  // (a ligand's third donor is no part of what these two carry)
  const third = anySize ? near[m].filter((d) => d !== p && d !== q) : [];
  // (the runs of the ring's atoms that a ring of the ligand's own holds together: each moves as one)
  const runs: number[][] = [[p]];
  for (let k = 1; k < ring.length; k++) {
    const [u, v] = [ring[k - 1], ring[k]];
    const without = near.map((ns, a) => (a === u ? ns.filter((b) => b !== v) : a === v ? ns.filter((b) => b !== u) : ns));
    if (reached(without, u, new Set([m])).has(v)) runs[runs.length - 1].push(v);
    else runs.push([v]);
  }
  // (a ligand that is one such run - 1,10-phenanthroline - is as wide as its own rings set its donors; and a bipyridine's rings are regular)
  const laid = runs.some((r) => r.length > 1) ? asAlone(input, near, given, m, p, q, drawn) : given;
  const from = (a: number): Pt => ({ x: laid.x[a], y: laid.y[a] });
  const apart = (a: number, b: number) => ownMath.hypot(from(a).x - from(b).x, from(a).y - from(b).y);
  const centre = from(m);
  const out = (d: number) => ownMath.hypot(given.x[d] - centre.x, given.y[d] - centre.y);
  const reach = Math.min(out(p), out(q));
  const wide = runs.length === 1 ? apart(p, q) : runs[0].length > 1 || runs[runs.length - 1].length > 1 ? rings : CHELATE_OPENED;
  if (reach >= wide - 1e-6) return null;
  const spoke = (d: number): Pt => ({ x: centre.x + (wide * (given.x[d] - centre.x)) / out(d), y: centre.y + (wide * (given.y[d] - centre.y)) / out(d) });
  const [P, Q] = [spoke(p), spoke(q)];
  const half = ownMath.hypot(Q.x - P.x, Q.y - P.y) / 2;
  const along = { x: (Q.x - P.x) / (2 * half), y: (Q.y - P.y) / (2 * half) };
  const mid = { x: (P.x + Q.x) / 2, y: (P.y + Q.y) / 2 };
  const far = ownMath.hypot(mid.x - centre.x, mid.y - centre.y);
  const away = { x: (mid.x - centre.x) / far, y: (mid.y - centre.y) / far };
  const at = (aside: number, up: number): Pt => ({ x: mid.x + aside * along.x + up * away.x, y: mid.y + aside * along.y + up * away.y });

  // (the atoms between the donors, even about the middle: two, a bond apart; three, at a regular hexagon's corners)
  // (a bond that no ring of the ligand's own holds is one long, as the layout has every bond: it was stretched where the ring was squeezed)
  const long = (k: number) => (runs.some((r) => r.includes(ring[k]) && r.includes(ring[k + 1])) ? apart(ring[k], ring[k + 1]) : 1);
  const first = (long(0) + long(ring.length - 2)) / 2;
  const next = ring.length === 3 ? 0 : ring.length === 4 ? long(1) : (long(1) + long(ring.length - 3)) / 2;
  // (of four, the two in the middle as a regular hexagon's side, the two beside them at its next corners)
  const aside = ring.length === 6 ? long(2) / 2 + next / 2 : ring.length === 5 ? next * ownMath.sin(Math.PI / 3) : next / 2;
  if (Math.abs(half - aside) >= first) return null;
  const up = Math.sqrt(first * first - (half - aside) * (half - aside));
  const to = new Map([[p, P], [q, Q], [ring[1], at(-aside, up)], [ring[ring.length - 2], at(aside, up)]]);
  if (ring.length === 5) to.set(ring[2], at(0, up + next / 2));
  if (ring.length === 6) for (const [k, s] of [[2, -1], [3, 1]]) to.set(ring[k], at((s * long(2)) / 2, up + next * ownMath.sin(Math.PI / 3)));

  const x = [...laid.x];
  const y = [...laid.y];
  let hydrogens = laid.hydrogens;
  const corner = (o: Pt, a: Pt, b: Pt): Pt => {
    const [r, s] = [ownMath.hypot(a.x - o.x, a.y - o.y), ownMath.hypot(b.x - o.x, b.y - o.y)];
    return { x: o.x + (a.x - o.x) / r + (b.x - o.x) / s, y: o.y + (a.y - o.y) / r + (b.y - o.y) / s };
  };
  /** Whether `own` lies on the other side of the line from `u` to `v` than it did: a ligand alone is drawn with its rings turned about the bond between them. */
  const turned = (own: ReadonlySet<number>, u: number, v: number) => {
    const side = (l: Layout2D) => [...own].reduce((s, a) => s + (l.x[v] - l.x[u]) * (l.y[a] - l.y[u]) - (l.y[v] - l.y[u]) * (l.x[a] - l.x[u]), 0) > 0;
    return side(laid) !== side(given);
  };
  for (const run of runs) {
    const own = reached(near, run[0], new Set([m, ...third, ...ring.filter((v) => !run.includes(v))]));
    // (the other ring of a donor of two is set by its own turn, not carried round with this one)
    for (const v of near[run[0]]) if (own.has(v) && !run.includes(v) && third.some((t) => reached(near, v, new Set([m, run[0]])).has(t))) for (const a of reached(near, v, new Set([m, run[0], ...third]))) own.delete(a);
    const [u, v] = [run[0], run[run.length - 1]];
    const k = ring.indexOf(u);
    // (an atom alone, turned with the corner the ring makes at it; more, as the line from the first to the last goes)
    const [before, after] = [k ? ring[k - 1] : m, k + 1 < ring.length ? ring[k + 1] : m];
    const place = (a: number) => to.get(a) ?? centre;
    const move = u === v ? onto(from(u), corner(from(u), from(before), from(after)), place(u), corner(place(u), place(before), place(after)), false) : onto(from(u), from(v), place(u), place(v), turned(own, u, v));
    for (const a of own) ({ x: x[a], y: y[a] } = move(from(a)));
    hydrogens = hydrogens.map((h) => (own.has(h.on) ? { ...h, at: move(h.at) } : h));
  }
  return { ...laid, x, y, hydrogens };
}
