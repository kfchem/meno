/**
 * The ends of an allyl on a metal in a drawing (lib/chem/perception/allylEnds): which side each group on them is drawn on, and Clean-up
 * keeping it there.
 */
import { allylEndsSet, allylSides, allylsBound, OFF_LINE, type AllylSide } from "../../../../lib/chem/perception/allylEnds";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { isMetal } from "../../../../lib/layout/perceive";
import * as ownMath from "../../../../lib/ownMath";
import type { Model } from "../store/types";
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

/** An allyl's chain laid out straighter than this, as an angle, is bent to `BENT` first: a straight one has no sides. */
const STRAIGHT = (150 * Math.PI) / 180;
const BENT = (120 * Math.PI) / 180;

/**
 * `atoms`, laid out for `part`, with each group on an allyl's end on the side `part` draws it on, and one drawn on neither on the line of the
 * end's bond, where it says neither: turned whole about the end carbon, the hydrogens `added` on it with it, so that a configuration in it
 * stays. Changed in place. What a group is joined to the rest by - a ring, the metal by another way - it is not turned from. False where a
 * side drawn is not shown then, or one shown that is not drawn. `given`: the sides a structure not drawn yet states (`allylEndsStated`),
 * in place of a drawing's.
 */
export function allylEndsKept(atoms: (Place & { id: number })[], added: (Place & { on: number })[], part: Model, drawing: ReturnType<typeof drawingOf>, pi: ReadonlyMap<number, number[]>, given?: ReadonlyMap<number, AllylSide>): boolean {
  const g = boundIn(part, drawing, pi);
  const allyls = allylsBound(g);
  if (!allyls.length) return true;
  const placeOf = new Map(atoms.map((a, k) => [a.id, k]));
  const at = (i: number): Place => atoms[placeOf.get(part.atoms[i].id) ?? -1] ?? drawing.atoms[i];
  const was = given ?? allylSides(g, (i) => drawing.atoms[i]);
  const around = g.atoms.map((): number[] => []);
  for (const b of g.bonds) if (b.a !== b.b) (around[b.a].push(b.b), around[b.b].push(b.a));
  /** What hangs from `end` by `root`, or null where it leads back to `end`'s allyl or its metal. */
  const hanging = (end: number, root: number, own: ReadonlySet<number>): Set<number> | null => {
    const seen = new Set([root]);
    for (const i of seen)
      for (const j of [...around[i], ...(pi.get(i) ?? [])]) {
        if (j === end && i === root) continue;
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
  for (const { metal, chain, star } of allyls) {
    const own = new Set([metal, ...chain, ...(star != null ? [star] : [])]);
    const [p, m, q] = chain;
    const told = [p, q].filter((end) => set.has(end));
    if (!told.length) continue;
    const bend = wrapped(way(at(m), at(q)) - way(at(m), at(p)));
    if (Math.abs(bend) > STRAIGHT) {
      // (laid out straight it says no side of either end: left so where none is drawn, else bent, its ends toward the metal)
      const arm = g.bonds.some((b, k) => was.has(k) && (told.includes(b.a) || told.includes(b.b))) ? hanging(m, q, new Set([...own].filter((i) => i !== q))) : null;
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
      for (const { k, i, hung } of groups) {
        const off = wrapped(way(at(end), at(i)) - line);
        const side = was.get(k);
        // (on the line where no side is drawn: of one group alone, its hydrogen understood)
        // (an anti group of more than one atom half as far from the line, clear of the metal)
        const by = side === "anti" && hung!.size > 1 ? Math.PI / 6 : Math.PI / 3;
        const want = !side ? (groups.length === 1 ? 0 : off) : (side === "anti" ? anti : -anti) * by;
        if (Math.abs(want - off) > 1e-9) turn(hung!, at(end), want - off);
      }
    }
  }
  const now = allylSides(g, at);
  return g.bonds.every((b, k) => (!set.has(b.a) && !set.has(b.b)) || was.get(k) === now.get(k));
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
