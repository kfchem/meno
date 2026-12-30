/**
 * What of a drawing is one: the atoms bonded together, and those of a structure of several parts. In a file of its own that asks for
 * nothing of the page's, so that whatever needs it (./cleanUp, ../utils/joinedParts, ../workflow/entries) is not loaded round in a circle.
 *
 * Pure: no DOM, no store.
 */
import { factsOf } from "../../../../lib/chem/perception/facts";
import { readAs } from "../../../../lib/layout/drawingOf";
import type { Model } from "../store/types";
import { greatest } from "../../../../lib/chem/lists";

/**
 * An atom and every atom bonded to it, however far along - a haptic bond
 * joining a metal to every atom of its pi system (a Cp ring is one
 * structure with its metal) - and every atom of a structure of several parts
 * it is in (`Atom.joined`).
 */
export function fragmentOf(model: Model, atomId: number): Set<number> {
  return reached(neighboursIn(model), atomId);
}

/**
 * The atoms each atom is bonded to: through a haptic bond, every atom of the
 * pi system and its metal - and, `joined`, every atom that shares its
 * structure of several parts, bonded or not (docs/EDITOR-2D.md, *One
 * structure of several parts*).
 */
export function neighboursIn(model: Model, joined = true): Map<number, number[]> {
  const next = new Map<number, number[]>();
  const join = (u: number, v: number) => {
    for (const [from, to] of [[u, v], [v, u]]) {
      const here = next.get(from);
      if (here) here.push(to);
      else next.set(from, [to]);
    }
  };
  for (const b of model.bonds) {
    join(b.a, b.b);
    for (const e of b.endpoints ?? []) join(b.a, e);
  }
  if (joined) {
    // (each of a number's atoms to the first of it: enough for them to be reached from one another)
    const first = new Map<number, number>();
    for (const a of model.atoms) {
      if (a.joined == null) continue;
      const f = first.get(a.joined);
      if (f == null) first.set(a.joined, a.id);
      else join(f, a.id);
    }
  }
  return next;
}

/**
 * The pieces of a drawing, by ids: atoms bonded together, a haptic bond's pi system with its star - as the core finds them
 * (lib/chem/perception/facts `pieces`), a lone atom a piece of its own. What Clean-up lays out: each piece as it is, the parts of a
 * structure of several parts keeping where they stand.
 */
export function piecesOf(model: Model): number[][] {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const pi: number[][] = model.atoms.map(() => []);
  const bonds: { a: number; b: number; order: number }[] = [];
  for (const b of model.bonds) {
    const [u, v] = [index.get(b.a), index.get(b.b)];
    if (u == null || v == null) continue;
    bonds.push({ a: u, b: v, order: b.order });
    for (const e of b.endpoints ?? []) {
      const w = index.get(e);
      if (w != null) pi[u].push(w);
    }
  }
  const { pieces } = factsOf({ atoms: model.atoms.map((a, i) => ({ el: readAs(a), ...(pi[i].length ? { pi: pi[i] } : {}) })), bonds });
  return pieces.map((p) => p.map((i) => model.atoms[i].id));
}

/** An atom and every atom `next` leads to from it, however far along. */
function reached(next: Map<number, number[]>, atomId: number): Set<number> {
  const seen = new Set([atomId]);
  const todo = [atomId];
  while (todo.length) {
    for (const n of next.get(todo.pop()!) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        todo.push(n);
      }
    }
  }
  return seen;
}

/**
 * The structures on the canvas, each the atoms bonded together, a lone atom
 * not among them - or, `joined`, each structure of several parts as one, a
 * lone ion in one with the rest (Clean-up asks for the pieces).
 */
export function fragmentsOf(model: Model, joined = true): Set<number>[] {
  const bonded = new Set(model.bonds.flatMap((b) => [b.a, b.b]));
  if (!joined) return piecesOf(model).flatMap((p) => (p.some((id) => bonded.has(id)) ? [new Set(p)] : []));
  const seen = new Set<number>();
  const out: Set<number>[] = [];
  for (const a of model.atoms) if (a.joined != null) bonded.add(a.id);
  // (the bonds gone over once for them all, not again for each: a thousand
  // structures took 17 s)
  const next = neighboursIn(model, joined);
  for (const a of model.atoms) {
    if (seen.has(a.id) || !bonded.has(a.id)) continue;
    const f = reached(next, a.id);
    f.forEach((id) => seen.add(id));
    out.push(f);
  }
  return out;
}

/** The fragments that hold any of `atoms`, each once - a structure of several parts as one, unless not `joined` (Clean-up's pieces). */
export function fragmentsHolding(model: Model, atoms: Iterable<number>, joined = true): Set<number>[] {
  if (!joined) {
    const pieceOf = new Map<number, Set<number>>();
    for (const p of piecesOf(model)) {
      const set = new Set(p);
      for (const id of p) pieceOf.set(id, set);
    }
    const held = new Set<Set<number>>();
    for (const id of atoms) {
      const p = pieceOf.get(id);
      if (p) held.add(p);
    }
    return [...held];
  }
  const out: Set<number>[] = [];
  const next = neighboursIn(model, joined);
  const there = new Set(model.atoms.map((a) => a.id));
  const taken = new Set<number>();
  for (const id of atoms) {
    if (taken.has(id) || !there.has(id)) continue;
    const f = reached(next, id);
    f.forEach((x) => taken.add(x));
    out.push(f);
  }
  return out;
}

/**
 * The structures drawn on the page, each its atoms' ids, as their bonds join them - and a structure of several parts (`Atom.joined`) as
 * one, as Combine makes one entry of its parts. A hydrogen bond is no bond of a structure: what it alone joins - an enol and a water, a
 * salt's ion - is two structures, two entries (./make3d `blocksOf` likewise, CTFILE.md *Bonds*). `asDrawn`, it joins them, as the
 * pieces of ink they are: what moves a structure, or keeps clear of one, takes them together.
 */
export function structuresOf(model: Model, asDrawn = false): number[][] {
  const around = new Map<number, number[]>();
  const near = (p: number, q: number) => {
    const here = around.get(p);
    if (here) here.push(q);
    else around.set(p, [q]);
  };
  const join = (p: number, q: number) => {
    near(p, q);
    near(q, p);
  };
  for (const b of model.bonds) {
    if (b.hydrogen && !asDrawn) continue;
    join(b.a, b.b);
    // (a haptic bond's ring with its metal and star, as fragmentOf has them:
    // walked by its bonds alone, the metal and the star were a structure
    // without the ring)
    for (const e of b.endpoints ?? []) join(b.a, e);
  }
  // (a structure of several parts: each of its atoms joined to the first of them - `neighboursIn` likewise)
  const first = new Map<number, number>();
  for (const a of model.atoms) {
    if (a.joined == null) continue;
    const f = first.get(a.joined);
    if (f == null) first.set(a.joined, a.id);
    else join(f, a.id);
  }
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const a of model.atoms) {
    if (seen.has(a.id)) continue;
    const part: number[] = [];
    const todo = [a.id];
    seen.add(a.id);
    while (todo.length) {
      const id = todo.pop()!;
      part.push(id);
      for (const n of around.get(id) ?? []) {
        if (!seen.has(n)) {
          seen.add(n);
          todo.push(n);
        }
      }
    }
    out.push(part);
  }
  return out;
}

/** `model`'s structures, each the atoms its bonds join - and those that are one structure of several parts - in the drawing's own order. */
export function structuresApart(model: Model): Model[] {
  const next = neighboursIn(model);
  const at = new Map<number, Model>();
  const out: Model[] = [];
  for (const a of model.atoms) {
    if (at.has(a.id)) continue;
    const one: Model = { atoms: [], bonds: [] };
    out.push(one);
    at.set(a.id, one);
    const edge = [a.id];
    for (let id = edge.pop(); id != null; id = edge.pop())
      for (const n of next.get(id) ?? []) {
        if (at.has(n)) continue;
        at.set(n, one);
        edge.push(n);
      }
  }
  for (const a of model.atoms) at.get(a.id)!.atoms.push(a);
  for (const b of model.bonds) at.get(b.a)?.bonds.push(b);
  return out;
}

/**
 * Of each of `sets` - structures, each its atoms' ids - its atoms, and every bond one of them is an end of or a haptic bond's one of
 * many (`Bond.endpoints`), in the page's order. In one walk through the page, however many they are: one for each of a page of hundreds
 * held it still.
 */
export function eachOn(model: Model, sets: readonly ReadonlySet<number>[]): Model[] {
  const inSets = new Map<number, number[]>();
  sets.forEach((ids, k) => {
    for (const id of ids) {
      const of = inSets.get(id);
      if (of) of.push(k);
      else inSets.set(id, [k]);
    }
  });
  const out = sets.map((): Model => ({ atoms: [], bonds: [] }));
  for (const a of model.atoms) for (const k of inSets.get(a.id) ?? []) out[k].atoms.push(a);
  for (const b of model.bonds) for (const k of new Set([b.a, b.b, ...(b.endpoints ?? [])].flatMap((id) => inSets.get(id) ?? []))) out[k].bonds.push(b);
  return out;
}

/** The first id no atom or bond of `model` has. */
export function nextFree(model: Model): number {
  return Math.max(0, greatest(model.atoms.map((a) => a.id)), greatest(model.bonds.map((b) => b.id))) + 1;
}
