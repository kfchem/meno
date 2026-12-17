/**
 * *Draw as chair*, *Flip chair* and *Draw flat* on the rings a menu is on (docs/EDITOR-2D.md, *Projections*): the ring right-clicked inside,
 * or the rings a selection holds whole - every ring outside them keeping its form. Each ring is drawn by the tool that draws one ring
 * (`chairFromFlat`, `flipBeside`, ./flatBeside), one after another on the drawing as the last left it, and what they change is one change:
 * one step to undo. Pure: the drawing and the rings in, what changes out; the window runs what is chosen.
 */
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { canonicalRanks } from "../../../../lib/layout/canonical";
import { fragmentOf, fragmentsHolding, partOf } from "../chem/cleanUp";
import { drawingOf } from "../chem/drawing";
import { sameStereo } from "../chem/engineLayout";
import { identityInputOf } from "../chem/identityOf";
import type { Atom, Bond, Model } from "../store/types";
import { ringsOf } from "../utils/rings";
import { chairOf, depthRings, ringAlone, type Moves } from "./chair";
import { flipBeside, FLIP_CHANGED, type Flip } from "./flip";
import { chairAsked, chairFromFlat, graphOf, withChair, type FromFlat } from "./fromFlat";
import { newmansIn } from "./newman";
import { isProjection, projectedAtoms } from "./projection";

/** A ring's atoms, ascending, joined: the same ring whichever atom it is read from. */
const keyOf = (ring: readonly number[]) => [...ring].sort((a, b) => a - b).join(",");

/** The rings of five or six atoms of a drawing all of whose atoms are among `atoms` (a selection's, or a ring right-clicked inside), each as atom ids in order round it. */
export function ringsAmongAtoms(model: Model, atoms: ReadonlySet<number>): number[][] {
  return ringsOf(model)
    .filter((r) => (r.ids.length === 6 || r.ids.length === 5) && r.ids.every((id) => atoms.has(id)))
    .map((r) => r.ids);
}

/**
 * The atoms of a structure (`part`, its atoms and bonds alone) that hold a projection other than the rings `rings`: the ring atoms of every
 * other ring drawn with depth (a chair, a Haworth ring, a ring of a cage), a Newman pair's two atoms, and every atom of a ring system drawn in
 * perspective by hand (lib/chem/perception/projection/depth `recognisedSaid`) not among the rings. What a ring drawn afresh beside them moves
 * along whole, never turned - a group drawn with depth beside a chair is its chair's, moved with it.
 */
export function heldBeside(part: Model, rings: readonly (readonly number[])[]): Set<number> {
  const mine = new Set(rings.map(keyOf));
  const inMine = new Set(rings.flat());
  const out = new Set<number>();
  for (const ring of [...depthRings(part, 6), ...depthRings(part, 5)]) if (!mine.has(keyOf(ring))) for (const id of ring) out.add(id);
  for (const n of newmansIn(part)) {
    out.add(n.front);
    out.add(n.back);
  }
  if (part.bonds.length) {
    const { atoms, bonds } = drawingOf(part);
    for (const i of recognisedSaid(atoms, bonds).keys()) {
      const id = part.atoms[i]?.id;
      if (id != null && !inMine.has(id)) out.add(id);
    }
  }
  return out;
}

/** Each atom's canonical rank in its structure (`part`), by id: which of two alike goes first, by the structure - never by the atoms' ids. */
export function ranksOf(part: Model): Map<number, number> {
  const rank = canonicalRanks(identityInputOf(part).input);
  return new Map(part.atoms.map((a, i) => [a.id, rank[i]]));
}

/**
 * The structures holding the rings `rings`, each its atoms with its rings, in the order of their first ring - each piece of a structure of
 * several parts on its own where `pieces`, as Clean-up lays them out (chem/cleanUp `fragmentsHolding`).
 */
function byStructure(model: Model, rings: readonly (readonly number[])[], pieces = false): { ids: Set<number>; rings: number[][] }[] {
  const out: { ids: Set<number>; rings: number[][] }[] = [];
  for (const ring of rings) {
    const have = out.find((s) => s.ids.has(ring[0]));
    if (have) have.rings.push([...ring]);
    else out.push({ ids: pieces ? (fragmentsHolding(model, [ring[0]], false)[0] ?? new Set(ring)) : fragmentOf(model, ring[0]), rings: [[...ring]] });
  }
  return out;
}

/**
 * The rings `rings` of one structure (`part`) in the order they are drawn one after another: a sugar's units from its chain's reducing end
 * outward, link by link (lib/chem/perception/sugars) - the order Clean-up's own chairs are the chairs drawn by hand in - and every other ring
 * after them; of two alike, the one whose lowest atom ranks lowest in the canonical order.
 */
function inOrder(part: Model, rings: readonly number[][]): number[][] {
  const ranks = ranksOf(part);
  const { graph, index } = graphOf(part);
  const sugars = factsOf(graph).sugars;
  // (each unit's steps from its chain's reducing end, link by link)
  const steps = new Map<number, number>();
  for (const chain of sugars.chains) {
    steps.set(chain.reducing, 0);
    const queue = [chain.reducing];
    for (let h = 0; h < queue.length; h++) {
      for (const l of chain.links) {
        const other = l.from === queue[h] ? l.to : l.to === queue[h] ? l.from : -1;
        if (other < 0 || steps.has(other)) continue;
        steps.set(other, steps.get(queue[h])! + 1);
        queue.push(other);
      }
    }
  }
  const keyed = rings.map((ring) => {
    const u = sugars.unitAt.get(index.get(ring[0])!);
    const unit = u != null && ring.every((id) => sugars.units[u].atoms.includes(index.get(id)!)) ? u : null;
    return { ring, step: unit != null ? (steps.get(unit) ?? Infinity) : Infinity, rank: Math.min(...ring.map((id) => ranks.get(id) ?? Infinity)) };
  });
  return keyed.sort((p, q) => p.step - q.step || p.rank - q.rank).map((k) => k.ring);
}

/**
 * *Draw as chair* on every flat six-ring among `rings` that the tool draws (`chairFromFlat`), one after another - each ring drawn before, and
 * every other projection of its structure, moved along whole beside the next - as one change. `refused`, the first ring's reason, where none
 * of them can be drawn and one says why (its configuration not drawn); none where none of them is one the tool draws.
 */
export function chairsOn(model: Model, rings: readonly (readonly number[])[]): FromFlat | { refused: string } | null {
  let m = model;
  const atoms = new Map<number, Atom>();
  const bonds = new Map<number, Bond>();
  let why: string | null = null;
  for (const s of byStructure(model, rings.filter((r) => r.length === 6))) {
    for (const ring of inOrder(partOf(model, s.ids), s.rings)) {
      const ids = fragmentOf(m, ring[0]);
      const part = partOf(m, ids);
      const made = isProjection(m, ids) ? chairFromFlat(part, ring[0], projectedAtoms(part)) : chairFromFlat(part, ring[0]);
      if (!made) continue;
      if ("refused" in made) {
        why ??= made.refused;
        continue;
      }
      m = withChair(m, made);
      for (const a of made.atoms) atoms.set(a.id, a);
      for (const b of made.bonds) bonds.set(b.id, b);
    }
  }
  if (atoms.size) return { atoms: [...atoms.values()], bonds: [...bonds.values()] };
  return why ? { refused: why } : null;
}

/**
 * Whether *Draw as chair* is offered on the rings `rings` (`chairAsked`, what `chairsOn` asks of each ring before it draws it): where one
 * flat six-ring of them is one the tool draws; else the first one's reason where one says why not (its configuration not drawn); else none.
 * What a menu reads as it opens - the chairs drawn only once the row is chosen.
 */
export function chairsAsked(model: Model, rings: readonly (readonly number[])[]): true | { refused: string } | null {
  let why: string | null = null;
  for (const s of byStructure(model, rings.filter((r) => r.length === 6))) {
    const part = partOf(model, s.ids);
    const held = isProjection(model, s.ids) ? projectedAtoms(part) : undefined;
    for (const ring of s.rings) {
      const asked = chairAsked(part, ring[0], held);
      if (!asked) continue;
      if (!("refused" in asked)) return true;
      why ??= asked.refused;
    }
  }
  return why ? { refused: why } : null;
}

/** Whether *Flip chair* is offered on the rings `rings`: where one of them is a chair of the tool's that stands alone (`flipBeside`). */
export function flipsAsked(model: Model, rings: readonly (readonly number[])[]): boolean {
  return rings.some((r) => r.length === 6 && chairOf(model, r) != null && ringAlone(model, r));
}

/**
 * *Flip chair* on every chair of the tool's among `rings`, one after another, each beside every other projection of its structure
 * (`flipBeside`): one change, guarded - the compound the same after it, or nothing moved and Meno says so. None where none of them is a
 * chair that can be flipped.
 */
export function flipsOn(model: Model, rings: readonly (readonly number[])[]): Flip | null {
  let m = model;
  const moved = new Set<number>();
  for (const s of byStructure(model, rings.filter((r) => r.length === 6 && chairOf(model, r)))) {
    const ordered = inOrder(partOf(model, s.ids), s.rings);
    for (const ring of ordered) {
      const part = partOf(m, s.ids);
      const moves = flipBeside(m, ring, heldBeside(part, [ring]), ranksOf(part));
      if (!moves) continue;
      m = placed(m, moves);
      for (const id of moves.keys()) moved.add(id);
    }
  }
  if (!moved.size) return null;
  if (!sameStereo(model, m)) return { refused: FLIP_CHANGED };
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  return { moves: [...moved].map((id) => ({ id, x: at.get(id)!.x, y: at.get(id)!.y, ...(at.get(id)!.z != null ? { z: at.get(id)!.z } : {}) })) };
}

/** `model` with the atoms moved as `moves` says - a depth where it gives one. */
function placed(model: Model, moves: Moves): Model {
  return { ...model, atoms: model.atoms.map((a) => (moves.has(a.id) ? { ...a, ...moves.get(a.id)! } : a)) };
}

/** The rings among `rings` drawn with depth - a chair, a Haworth ring - that *Draw flat* lays flat. */
export function deepRings(model: Model, rings: readonly (readonly number[])[]): number[][] {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  return rings.filter((r) => r.every((id) => at.get(id)?.z != null)).map((r) => [...r]);
}

/**
 * Which structures *Draw flat* on the rings `rings` (those drawn with depth) lays out whole and which it lays flat beside what they keep:
 * a structure none of whose other projections stays (`heldBeside` empty) is laid out flat whole, through the one door as Clean-up lays it out
 * (chem/cleanUp `DRAWN_FLAT`); one that keeps another has its rings laid flat beside it (./flatBeside). Each by its atoms, each piece of a
 * structure of several parts on its own, as Clean-up lays them out.
 */
export function flatSplit(model: Model, rings: readonly (readonly number[])[]): { whole: Set<number>[]; beside: { ids: Set<number>; rings: number[][] }[] } {
  const whole: Set<number>[] = [];
  const beside: { ids: Set<number>; rings: number[][] }[] = [];
  for (const s of byStructure(model, deepRings(model, rings), true)) {
    if (heldBeside(partOf(model, s.ids), s.rings).size) beside.push(s);
    else whole.push(s.ids);
  }
  return { whole, beside };
}
