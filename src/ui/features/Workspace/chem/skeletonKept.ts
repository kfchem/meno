/**
 * What *Skeleton* *As it lies* leaves where it is (docs/EDITOR-2D.md, *Clean up with options*): a structure's rings, its longest chain and
 * what joins them, as the chemist drew them - every other atom a group on them, laid out afresh round them (chem/cleanUp `groupsLaid`).
 *
 * Pure: no page, no layout.
 */
import { factsOf } from "../../../../lib/chem/perception/facts";
import type { LayoutInput } from "../../../../lib/layout/engine";
import { isMetal } from "../../../../lib/layout/perceive";
import type { Model } from "../store/types";
import { heavyGraph, longestChain } from "./wayRound";

/**
 * The atoms of `part`'s skeleton, by id: its rings, its longest chain in no ring - beside a ring, only one that has as many atoms as the
 * largest ring or more, a shorter one being a group on it: a cholesterol's side chain is skeleton, an anisole's methoxy is not - and the
 * atoms on the way from one of these to another. A group is no end of a chain, and no ring of it is a ring of the skeleton: one written
 * as a label, or just drawn out of one (`group`, by id). None, where that is fewer than two atoms: nothing lies one way or another.
 */
export function skeletonOf(part: Model, group: (id: number) => boolean = () => false): Set<number> {
  const { ids, facts } = heavyGraph(part);
  const rings = facts.rings.filter((r) => !r.some((i) => group(ids[i])));
  const inRing = new Set(facts.rings.flat());
  const free = (i: number) => !inRing.has(i) && !group(ids[i]);
  let chain: number[] = [];
  const seen = new Set<number>();
  ids.forEach((_, i) => {
    if (!free(i) || seen.has(i)) return;
    const todo = [i];
    seen.add(i);
    for (const u of todo) for (const v of facts.around[u]) if (free(v) && !seen.has(v)) todo.push((seen.add(v), v));
    const c = longestChain(facts.around, i, free);
    if (c.length > chain.length) chain = c;
  });
  if (chain.length < Math.max(0, ...rings.map((r) => r.length))) chain = [];
  const seeds = new Set([...rings.flat(), ...chain]);
  if (!seeds.size) return new Set();
  // (and what lies between them: the way from the first to each other)
  const [first] = seeds;
  const back = new Map<number, number>([[first, -1]]);
  const todo = [first];
  for (const u of todo) for (const v of facts.around[u]) if (!back.has(v)) todo.push((back.set(v, u), v));
  const kept = new Set(seeds);
  for (const s of seeds) for (let at = back.get(s) ?? -1; at !== -1 && at !== first; at = back.get(at)!) kept.add(at);
  return kept.size < 2 ? new Set() : new Set([...kept].map((i) => ids[i]));
}

/** Whether a structure has a skeleton and a group on it that could be laid out afresh round it (*Skeleton*). */
export function groupsOnSkeleton(part: Model): boolean {
  const kept = skeletonOf(part);
  return kept.size > 0 && heavyGraph(part).ids.some((id) => !kept.has(id));
}

/**
 * The groups on a skeleton as the layout takes them: every atom of `input` (its first `n`) but the skeleton's (`kept`) and those that say
 * how the skeleton itself lies - a metal and what is bound to it, and the atoms an axis of chirality or a double bond's two sides are told
 * by, where the skeleton holds one of its ends - which stay where they are with it; and `input` with each bond of order two or three
 * from a group to the skeleton a single one: a part is set down on single bonds (lib/layout/around), and where a ketone's O stands
 * is the same.
 */
export function groupsRound(input: LayoutInput, kept: ReadonlySet<number>, n: number): { groups: number[]; input: LayoutInput } {
  const stays = new Set(kept);
  const stay = (atoms: readonly number[]) => atoms.forEach((a) => stays.add(a));
  input.atoms.forEach((a, i) => {
    if (a.pi) stay([i, ...a.pi]);
    if (a.el === "*") stay([i]);
    if (isMetal(a.el)) stay([i, ...input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []))]);
  });
  for (const x of input.axes ?? []) if (x.atoms.some((a) => stays.has(a))) stay(x.atoms);
  for (const b of input.bonds) if (b.stereo && stays.has(b.a) !== stays.has(b.b)) stay([b.a, b.b, ...b.stereo.refs]);
  // (what stays, and the way from it to the skeleton: none of it an island a group would lie between)
  const { around } = factsOf({ atoms: input.atoms.map((a) => ({ el: a.el })), bonds: input.bonds.map(({ a, b, order }) => ({ a, b, order })) });
  const [first] = kept;
  const back = new Map<number, number>([[first, -1]]);
  const todo = [first];
  for (const u of todo) for (const v of around[u]) if (!back.has(v)) todo.push((back.set(v, u), v));
  for (const s of [...stays]) for (let at = back.get(s) ?? -1; at !== -1; at = back.get(at)!) stays.add(at);
  return {
    groups: input.atoms.flatMap((_, i) => (i < n && !stays.has(i) ? [i] : [])),
    input: { ...input, bonds: input.bonds.map((b) => (b.order !== 1 && stays.has(b.a) !== stays.has(b.b) ? { a: b.a, b: b.b, order: 1 as const } : b)) },
  };
}
