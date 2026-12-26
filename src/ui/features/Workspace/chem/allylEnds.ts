/**
 * The ends of an allyl on a metal in a drawing (lib/chem/perception/allylEnds): which side each group on them is drawn on, and Clean-up
 * keeping it there.
 */
import { allylEndsSet, allylEndsWavy, allylSides, allylsBound, OFF_LINE, type AllylSide } from "../../../../lib/chem/perception/allylEnds";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { isMetal } from "../../../../lib/layout/perceive";
import * as ownMath from "../../../../lib/ownMath";
import type { Bond, Model } from "../store/types";
import { readAs, readIn, type drawingOf } from "./drawing";

type Place = { x: number; y: number; z?: number };

/** A drawing as `allylsBound` reads it, `pi` its stars (engineLayout `piSystems`). */
const boundIn = (part: Model, drawing: ReturnType<typeof drawingOf>, pi: ReadonlyMap<number, number[]>) => {
  const el = readIn(part);
  return { atoms: part.atoms.map((a, i) => ({ el: el(a), hs: drawing.atoms[i].hs, ...(pi.has(i) ? { pi: pi.get(i)! } : {}) })), bonds: drawing.bonds.map((b) => (ofTheStructure(b) ? b : { ...b, a: b.b })) };
};

/** The side of each group on an allyl's end as `part` draws it, or with its atoms `at` other places: by the bond's place in the drawing. */
export function allylEndsDrawn(part: Model, drawing: ReturnType<typeof drawingOf>, pi: ReadonlyMap<number, number[]>, at: (i: number) => Place = (i) => drawing.atoms[i]): Map<number, AllylSide> {
  return allylSides(boundIn(part, drawing, pi), at);
}

/** What a layout's configuration is given at, by the drawing's atoms' places: its centres and axes' ends, and its double bonds' ends (lib/chem/perception/allylEnds `allylEndsWavy`). */
export type StatedAt = { centres: ReadonlySet<number>; doubles: ReadonlySet<number> };

/** What is configured of a structure, as the layout's input has it. */
type Configured = {
  atoms: readonly { tetra?: unknown }[];
  bonds: readonly { a: number; b: number; stereo?: unknown }[];
  axes?: readonly { atoms: readonly number[] }[];
  cumulated?: readonly { atoms: readonly number[] }[];
};

/** Where `input` gives a configuration, its atoms by `placeIn`: its centres and axes' ends, and the ends of its double bonds and cumulenes. */
export function statedAt(input: Configured, placeIn: (i: number) => number = (i) => i): StatedAt {
  const places = (is: readonly number[]) => new Set(is.map(placeIn));
  return {
    centres: places([...input.atoms.flatMap((a, i) => (a.tetra ? [i] : [])), ...(input.axes ?? []).flatMap((x) => [...x.atoms])]),
    doubles: places([...input.bonds.flatMap((b) => (b.stereo ? [b.a, b.b] : [])), ...(input.cumulated ?? []).flatMap((x) => [...x.atoms])]),
  };
}

/**
 * An allyl's chain laid out this straight, as an angle, or straighter is bent to `BENT` first: a straight one has no sides. The layout lays
 * some at 150 degrees, a cinnamyl's beside a PPh3: they are bent, and told from a chain less straight by more than rounding (`ROUNDING`),
 * which hangs on where the structure stands on the page.
 */
const STRAIGHT = (150 * Math.PI) / 180;
const ROUNDING = 1e-6;
const BENT = (120 * Math.PI) / 180;

/** How a bond of the drawing is to be drawn, by its id: wavy from an allyl's end, or no longer marked, the wavy bond saying it. */
type Look = Pick<Bond, "id" | "stereo" | "narrow">;

/**
 * `atoms`, laid out for `part`, with each group on an allyl's end on the side `part` draws it on, and one drawn on neither where a syn one
 * goes, clear of the metal, its bond to be drawn wavy, or on the line of the end's bond where that would unsay a configuration (`stated`):
 * turned whole about the end carbon, the hydrogens `added` on it with it, so that a configuration in it
 * stays. Changed in place. What a group is joined to the rest by - a ring, the metal by another way - it is not turned from. The bonds that
 * look otherwise then; null where a side drawn is not shown, or one shown that is not drawn. `given`: the sides a structure not drawn yet
 * states (`allylEndsStated`), in place of a drawing's.
 */
export function allylEndsKept(atoms: (Place & { id: number })[], added: (Place & { on: number })[], part: Model, drawing: ReturnType<typeof drawingOf>, pi: ReadonlyMap<number, number[]>, stated: StatedAt, given?: ReadonlyMap<number, AllylSide>): Look[] | null {
  const g = boundIn(part, drawing, pi);
  const allyls = allylsBound(g);
  if (!allyls.length) return [];
  const placeOf = new Map(atoms.map((a, k) => [a.id, k]));
  const at = (i: number): Place => atoms[placeOf.get(part.atoms[i].id) ?? -1] ?? drawing.atoms[i];
  const was = given ?? allylSides(g, (i) => drawing.atoms[i]);
  const around = g.atoms.map((): number[] => []);
  for (const b of g.bonds) {
    if (b.a === b.b) continue;
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  /** What hangs from `end` by `root`, or null where it leads back to `end`'s allyl or its metal: `bound`, the metal `root` itself is drawn bonded to. */
  const hanging = (end: number, root: number, own: ReadonlySet<number>, bound?: number): Set<number> | null => {
    const seen = new Set([root]);
    for (const i of seen)
      for (const j of [...around[i], ...(pi.get(i) ?? [])]) {
        if (i === root && (j === end || j === bound)) continue;
        if (own.has(j)) return null;
        seen.add(j);
      }
    return seen;
  };
  /** The atoms `those` turned about `centre` by `angle`. */
  const turn = (those: ReadonlySet<number>, centre: Place, angle: number) => {
    const [c, s, { x: cx, y: cy }] = [ownMath.cos(angle), ownMath.sin(angle), centre];
    const to = (p: Place) => ({ x: cx + (p.x - cx) * c - (p.y - cy) * s, y: cy + (p.x - cx) * s + (p.y - cy) * c });
    const ids = new Set([...those].map((i) => part.atoms[i].id));
    for (const id of ids) {
      const k = placeOf.get(id);
      if (k != null) atoms[k] = { ...atoms[k], ...to(atoms[k]) };
    }
    for (const h of added) if (ids.has(h.on)) Object.assign(h, to(h));
  };
  const way = (p: Place, q: Place) => ownMath.atan2(q.y - p.y, q.x - p.x);
  const wrapped = (a: number) => ownMath.atan2(ownMath.sin(a), ownMath.cos(a));
  const set = allylEndsSet(g, was);
  const wavy = allylEndsWavy(g, was, stated.centres, stated.doubles);
  for (const { metal, chain, star } of allyls) {
    const own = new Set([metal, ...chain, ...(star != null ? [star] : [])]);
    const [p, m, q] = chain;
    const told = [p, q].filter((end) => set.has(end));
    const bend = wrapped(way(at(m), at(q)) - way(at(m), at(p)));
    if (Math.abs(bend) > STRAIGHT - ROUNDING) {
      // (laid out straight it is no allyl to look at and says no side of either end: bent, its ends toward the metal)
      const arm = hanging(m, q, new Set([...own].filter((i) => i !== q)), metal);
      if (!arm && Math.abs(ownMath.sin(bend)) < OFF_LINE) continue;
      const [u, v] = [at(q), at(metal)].map((z) => ({ x: z.x - at(m).x, y: z.y - at(m).y }));
      if (arm) turn(arm, at(m), wrapped((u.x * v.y - u.y * v.x > 0 ? -BENT : BENT) - bend));
    }
    for (const [end, other] of [[p, q], [q, p]]) {
      if (!told.includes(end)) continue;
      const groups = g.bonds.flatMap((b, k) => {
        const i = b.a === end ? b.b : b.b === end ? b.a : -1;
        return i < 0 || own.has(i) || g.atoms[i].pi ? [] : [{ k, i, hung: hanging(end, i, own) }];
      });
      if (groups.some((x) => !x.hung)) continue;
      const line = way(at(m), at(end));
      const anti = Math.sign(wrapped(way(at(m), at(other)) - way(at(m), at(end))));
      // (where no side is drawn, on a wavy bond: the group where a syn one goes, clear of the metal, and of two the smaller across from it)
      const open = groups.some(({ k }) => wavy.has(k) || g.bonds[k].either);
      const [outer, inner] = [...groups].sort((x, y) => y.hung!.size - x.hung!.size);
      for (const { k, i, hung } of groups) {
        const off = wrapped(way(at(end), at(i)) - line);
        const side = was.get(k) ?? (open ? (k === outer.k ? "syn" : k === inner.k ? "anti" : undefined) : undefined);
        // (on the line where none is drawn and the bond cannot be wavy: of one group alone, its hydrogen understood)
        // (an anti group of more than one atom half as far from the line, clear of the metal)
        const by = side === "anti" && hung!.size > 1 ? Math.PI / 6 : Math.PI / 3;
        const want = !side ? (groups.length === 1 ? 0 : off) : (side === "anti" ? anti : -anti) * by;
        if (Math.abs(want - off) > 1e-9) turn(hung!, at(end), want - off);
      }
    }
  }
  const now = allylSides({ ...g, bonds: g.bonds.map((b, k) => (wavy.has(k) ? { ...b, either: true } : b)) }, at);
  if (!g.bonds.every((b, k) => (!set.has(b.a) && !set.has(b.b)) || was.get(k) === now.get(k))) return null;
  const idOf = (i: number) => part.atoms[i].id;
  const between = (p: number, q: number) => part.bonds.filter((b) => (b.a === idOf(p) && b.b === idOf(q)) || (b.a === idOf(q) && b.b === idOf(p)));
  // (its bond to the middle carbon marked of either configuration says no more than the wavy bond: drawn, it would have one of its own)
  const marked = allyls.flatMap(({ chain: [p, m, q] }) => [p, q].flatMap((end) => ([...wavy.values()].includes(end) ? between(end, m).filter((b) => b.stereo === "either") : [])));
  return [...[...wavy].flatMap(([k, end]) => between(g.bonds[k].a, g.bonds[k].b).map((b): Look => ({ id: b.id, stereo: "wavy", narrow: idOf(end) }))), ...marked.map((b): Look => ({ id: b.id, stereo: "none" }))];
}

/**
 * The sides a structure not drawn yet states, by its `bonds` (by the drawing's atoms' places): a text's by the cis and trans it gives the
 * bonds of an allyl's ends, a molecule's in 3D by the groups' own (`allyl`). By each group's bond, as `allylEndsDrawn`.
 */
export function allylEndsStated(part: Model, drawing: ReturnType<typeof drawingOf>, pi: ReadonlyMap<number, number[]>, bonds: readonly { a: number; b: number; stereo?: { refs: readonly [number, number]; cis: boolean }; allyl?: AllylSide }[]): Map<number, AllylSide> {
  const g = boundIn(part, drawing, pi);
  const pair = (b: { a: number; b: number }) => `${Math.min(b.a, b.b)},${Math.max(b.a, b.b)}`;
  const own = new Map(bonds.flatMap((b) => (b.allyl ? [[pair(b), b.allyl] as const] : [])));
  const out = new Map(own.size ? g.bonds.flatMap((b, k) => (own.has(pair(b)) ? [[k, own.get(pair(b))!] as const] : [])) : []);
  if (out.size) return out;
  for (const { chain } of allylsBound(g))
    for (const [end, m, other] of [chain, [chain[2], chain[1], chain[0]]]) {
      const b = bonds.find((x) => x.stereo && ((x.a === end && x.b === m) || (x.b === end && x.a === m)));
      if (!b?.stereo) continue;
      const [group, across] = b.a === end ? b.stereo.refs : [b.stereo.refs[1], b.stereo.refs[0]];
      const anti = b.stereo.cis === (across === other);
      g.bonds.forEach((x, k) => {
        const i = x.a === end ? x.b : x.b === end ? x.a : -1;
        if (i >= 0 && i !== m && i !== end && drawing.atoms[i] && !pi.has(i) && !isMetal(readAs(part.atoms[i]))) out.set(k, (i === group) === anti ? "anti" : "syn");
      });
    }
  return out;
}
