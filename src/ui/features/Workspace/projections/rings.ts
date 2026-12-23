/**
 * The projections of a drawing: the rings of it that are a tool's - a chair, a Haworth ring - each as the drawing the tool would make of it, so that
 * what is done to a projection (its groups led out, Clean-up leaving it, *Draw flat*) is done to any of them alike. Pure.
 */
import { factsOf } from "../../../../lib/chem/perception/facts";
import { ofTheStructure, type ChemGraph } from "../../../../lib/chem/perception/graph";
import { sharesThreeAtoms } from "../../../../lib/chem/perception/rings";
import type { Atom, Bond } from "../store/types";
import { chairOf, chairsIn, chairDrawing, depthRings, type ChairDrawing } from "./chair";
import { fusedRingsOn } from "./fuse";
import { haworthDrawing, haworthOf, haworthsIn } from "./haworth";

/**
 * A projection found: what it is, its ring's atoms in order round it, the tool's drawing of it where it stands, and each atom's place in that
 * drawing; `bridged`, a chair that is a ring of a bridged system or a cage (`bridgedRing`), which is not flipped and has nothing fused on it.
 */
export type FoundProjection = { kind: "chair" | "haworth"; ring: number[]; drawing: ChairDrawing; index: Map<number, number>; bridged?: true };

/** The projections of a whole drawing, found once for each drawing (its atoms and bonds as they are): every frame of a stroke asks again. */
const found = new WeakMap<readonly Atom[], { bonds: readonly Bond[]; out: FoundProjection[] }>();

/** The ring projections among the atoms `only` (a structure's) of a drawing, or among all of it. */
export function projectionsIn(model: { atoms: Atom[]; bonds: Bond[] }, only?: ReadonlySet<number>): FoundProjection[] {
  // (nothing drawn with depth: nothing to look for, at every frame of every drag)
  if (!model.atoms.some((a) => a.z != null)) return [];
  const hit = only ? undefined : found.get(model.atoms);
  if (hit && hit.bonds === model.bonds) return hit.out;
  const ids = only ?? new Set(model.atoms.map((a) => a.id));
  const out: FoundProjection[] = [];
  const part = only ? { atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) } : model;
  const rings = depthRings(part);
  const chairs = chairsIn(model, ids);
  const same = (p: readonly number[], q: readonly number[]) => p.length === q.length && p.every((id) => q.includes(id));
  // (a chair the tool fused on it: both rings drawn as the pair is - its second ring's places on the pair's four lines, and the places of
  // either ring that would land on an atom or another place drawn short - the first ring by the same drawing, its own atoms' places in it.
  // The second ring lies on a chair's picture too, its depths in the picture's order: found as the first ring's second, not on its own)
  const fits = chairs.map((ring) => {
    const c = chairOf(model, ring)!;
    // (a ring of a bridged system: no pair of the tool's is looked for, its drawing the chair where it lies)
    const bridged = bridgedRing(model, ring);
    return { ring, c, bridged, pairs: bridged ? [] : fusedRingsOn(model, ring, c, rings.filter((r) => !same(r, ring))) };
  });
  const seconds = fits.flatMap((f) => f.pairs.map((p) => p.ring));
  for (const { ring, c, bridged, pairs } of fits) {
    if (seconds.some((r) => same(r, ring))) continue;
    const drawing = pairs.length === 1 ? pairs[0].drawing : chairDrawing({ at: c.at, form: c.form, flip: c.flip, firstId: 1, firstBondId: 1, length: c.scale });
    out.push({ kind: "chair", ring, drawing, index: c.index, ...(bridged ? { bridged: true as const } : {}) });
    for (const second of pairs) out.push({ kind: "chair", ring: second.ring, drawing: second.drawing, index: second.index });
  }
  for (const ring of haworthsIn(model, ids)) {
    const h = haworthOf(model, ring)!;
    out.push({ kind: "haworth", ring, drawing: haworthDrawing({ at: h.at, size: h.size, firstId: 1, firstBondId: 1, length: h.scale }), index: h.index });
  }
  if (!only) found.set(model.atoms, { bonds: model.bonds, out });
  return out;
}

/** The graph of a drawing for the core's ring facts, its atoms by their place in the drawing: made once for each drawing. */
const graphs = new WeakMap<readonly Atom[], { bonds: readonly Bond[]; graph: ChemGraph; index: Map<number, number> }>();

/**
 * Whether a ring of a drawing (atom ids) is a ring of a bridged system or a cage: it shares three atoms or more with another ring of its ring
 * system - every ring of it (lib/chem/perception/facts `everyRing`), whatever the order the atoms are drawn in.
 */
export function bridgedRing(model: { atoms: Atom[]; bonds: Bond[] }, ring: readonly number[]): boolean {
  const { facts, index } = graphOf(model);
  const mine = ring.map((id) => index.get(id));
  if (mine.some((i) => i == null)) return false;
  const system = facts.ringSystems.findIndex((s) => s.atoms.includes(mine[0]!));
  if (system < 0) return false;
  return facts.everyRing(system).some((r) => !(r.length === mine.length && r.every((i) => mine.includes(i))) && sharesThreeAtoms(r, mine as number[]));
}

/**
 * Whether a ring of a drawing is a ring of a bridged system drawn in perspective as a whole (`bridgedRing`, and every atom of its ring system
 * carries a depth), as Clean-up draws a cage: laid out flat or not, such a system is drawn so. A chair of the tool's with a bridge drawn
 * across it by hand is none.
 */
export function cageInPerspective(model: { atoms: Atom[]; bonds: Bond[] }, ring: readonly number[]): boolean {
  if (!bridgedRing(model, ring)) return false;
  const { facts, index } = graphOf(model);
  const system = facts.ringSystems.find((s) => s.atoms.includes(index.get(ring[0])!));
  return !!system && system.atoms.every((i) => model.atoms[i].z != null);
}

/** Every ring of six of a drawing through atom `id` (`everyRing` of its ring system), each as atom ids in order round it. */
export function sixRingsAt(model: { atoms: Atom[]; bonds: Bond[] }, id: number): number[][] {
  const { facts, index } = graphOf(model);
  const i = index.get(id);
  const system = i == null ? -1 : facts.ringSystems.findIndex((s) => s.atoms.includes(i));
  if (system < 0) return [];
  return facts.everyRing(system).filter((r) => r.length === 6 && r.includes(i!)).map((r) => r.map((k) => model.atoms[k].id));
}

/** The structure of a drawing atom `id` is in: every atom its bonds lead to, and the bonds between them, in the drawing's order. */
export function structureWith(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, id: number): { atoms: Atom[]; bonds: Bond[] } {
  const { facts, index } = graphOf(model);
  const inIt = new Set(facts.pieces.find((p) => p.includes(index.get(id)!))?.map((i) => model.atoms[i].id));
  return { atoms: model.atoms.filter((a) => inIt.has(a.id)), bonds: model.bonds.filter((b) => inIt.has(b.a) && inIt.has(b.b)) };
}

function graphOf(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }) {
  let made = graphs.get(model.atoms);
  if (!made || made.bonds !== model.bonds) {
    const index = new Map(model.atoms.map((a, i) => [a.id, i]));
    const bonds = model.bonds.filter((b) => ofTheStructure(b) && index.has(b.a) && index.has(b.b)).map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: 1 }));
    made = { bonds: model.bonds, graph: { atoms: model.atoms.map((a) => ({ el: a.el })), bonds }, index };
    graphs.set(model.atoms, made);
  }
  return { facts: factsOf(made.graph), index: made.index };
}
