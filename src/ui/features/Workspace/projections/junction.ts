/**
 * The ring junction of a pair of chairs the tool fused, changed by a drag (docs/EDITOR-2D.md, *Projections*): the lone group at a ring-fusion
 * atom, let go on the place the other ring's bond holds there, changes places with that bond - the configuration at that atom turned, and at
 * no other - and the pair is drawn again as the pair of chairs this compound has, every other group on its own face. Guarded: read again as
 * the page and the step to 3D read it, only that one centre turned, or nothing is moved and Meno says so. Pure: the model in, the places out.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { fragmentOf } from "../chem/pieces";
import { partOf } from "../chem/structuresIn";
import { identityInputOf } from "../chem/identityOf";
import { blockOf } from "../chem/blocks3d";
import { blocksRead } from "../chem/menoIsomers";
import { marksOnly } from "../configuration/kept";
import type { Atom, Bond, Model } from "../store/types";
import { chairOf, chairsIn, depthRings, flipFound, groupsByFace, placeHeld, type FoundChair, type Moves } from "./chair";
import { fusedRingsOn, pairDrawing, type FusedRing, type FuseHow } from "./fuse";
import { bridgedRing } from "./rings";

/** What the change is: every atom that moves, and where - or, refused, what is in the way, in words. */
export type JunctionChange = { moves: { id: number; x: number; y: number; z?: number }[] } | { refused: string };

/** A pair of chairs the tool fused that atom `at` is a ring-fusion atom of: its first ring (a chair of the tool's, `found`) and its second. */
export function pairAt(model: { atoms: Atom[]; bonds: Bond[] }, at: number): { first: number[]; found: FoundChair; second: FusedRing } | null {
  const rings = depthRings(model);
  const chairs = chairsIn(model, new Set(model.atoms.map((a) => a.id)));
  const same = (p: readonly number[], q: readonly number[]) => p.length === q.length && p.every((id) => q.includes(id));
  // (as ./rings `projectionsIn` finds a pair: the second ring lies on a chair's picture too, and is found as the first ring's second)
  const fits = chairs.map((first) => {
    const found = chairOf(model, first)!;
    return { first, found, pairs: bridgedRing(model, first) ? [] : fusedRingsOn(model, first, found, rings.filter((r) => !same(r, first))) };
  });
  const seconds = fits.flatMap((f) => f.pairs.map((p) => p.ring));
  for (const { first, found, pairs } of fits) {
    if (!first.includes(at) || seconds.some((r) => same(r, first))) continue;
    if (pairs.length !== 1 || !pairs[0].ring.includes(at)) return null;
    return { first, found, second: pairs[0] };
  }
  return null;
}

/**
 * The way the pair is fused after the group at a ring-fusion atom changes places with the other ring's bond there, and whether the first
 * ring is drawn flipped for it. trans: cis on the face of the group's place. cis, the group equatorial in the first ring: trans. cis, the
 * group axial: trans on the first ring flipped - kept, the first ring would need the second on two axial bonds, which no pair of chairs has.
 */
export function junctionAfter(how: FuseHow, place: { kind: string; face: 1 | -1 }): { how: FuseHow; flip: boolean } {
  if (how === "trans") return { how: { cis: place.face }, flip: false };
  return { how: "trans", flip: place.kind === "axial" };
}

/**
 * The pair drawn again after group `group` (its first atom) at ring-fusion atom `at` of a pair of chairs the tool fused changes places with
 * the other ring's bond at `at` (`junctionAfter`): the second ring - and, where the first is flipped, the first - at the places of the new
 * drawing (`pairDrawing`), each group of a ring that moves at the place of its own face (`groupsByFace`), the group at `at` at the place of the
 * other. `refused`, in words, where a group of a ring that moves stands off its places (drawn by hand), where more than lone groups is joined
 * to one (a ring drawn on it by hand, a bridge, a chain closed back), where another atom stands where an atom of a redrawn ring would go, and
 * where the drawing after would read otherwise than with that one centre turned - a fault of Meno's, said as one. None where `at` is no
 * ring-fusion atom of such a pair or the group stands at none of its places.
 */
export function junctionChanged(model: Model, at: number, group: number): JunctionChange | null {
  const pair = pairAt(model, at);
  if (!pair) return null;
  const { first, found, second } = pair;
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const was = second.drawing;
  const k = second.index.get(at)!;
  const here = byId.get(at)!;
  const g = byId.get(group);
  if (!g || !model.bonds.some((b) => (b.a === at && b.b === group) || (b.b === at && b.a === group))) return null;
  // (the place the group stands on as the drawing holds it - a group turned clear of a label on its place still - as the drag offers it)
  const place = placeHeld(was, k, here, g);
  if (!place) return null;
  const after = junctionAfter(second.how, place.free);
  const now = pairDrawing(after.flip ? flipFound(found) : found, second.bond, after.how);
  if (!now) return null;
  // (each atom of the pair, by its place in the pair's solid: the first ring's six, then the second's four)
  const index = new Map([...found.index, ...second.index]);
  const inPair = new Set(index.keys());
  const redrawn = [...index].filter(([, j]) => after.flip || j >= 6);
  const moves: Moves = new Map(redrawn.map(([id, j]) => [id, { x: now.atoms[j].x, y: now.atoms[j].y, z: now.atoms[j].z }]));
  // (the groups of the rings that move - the second's, both ring-fusion atoms', and the first's where it flips - each to its own face's place)
  const shared = first.filter((id) => second.ring.includes(id));
  const moving = new Map([...index].filter(([id, j]) => after.flip || j >= 6 || shared.includes(id)));
  const carried = groupsByFace(model, inPair, moving, was, now, moves, { otherFace: new Set([at]) });
  if (carried === "off") return { refused: "A group on the rings is drawn off its atom's places, so the rings were not redrawn." };
  if (carried === "joined") return { refused: "Something more than single groups is joined to the rings, so they were not redrawn." };
  // (a first ring that keeps its place keeps its groups where they are, but for a place the new drawing draws at another length)
  if (!after.flip) groupsByFace(model, inPair, new Map([...index].filter(([id]) => !moving.has(id))), was, now, moves, { still: true });
  // (another atom of the drawing where an atom of a redrawn ring goes, in the depth too - as `fusedOn` asks; the pair's own and what moves left out)
  for (const [id] of redrawn) {
    const p = moves.get(id)!;
    if (model.atoms.some((o) => !inPair.has(o.id) && !moves.has(o.id) && Math.hypot(o.x - p.x, o.y - p.y, (o.z ?? 0) - (p.z ?? 0)) < 0.5 * NOMINAL_BOND_LENGTH)) {
      return { refused: "Another atom stands where the redrawn ring would go." };
    }
  }
  const placed: Model = { ...model, atoms: model.atoms.map((a) => (moves.has(a.id) ? { ...a, ...moves.get(a.id)! } : a)) };
  if (!turnedAtOnly(model, placed, at) || !pairedAs(placed, at, after.how)) {
    return { refused: "Changing the ring junction would have changed more than that atom, so nothing was moved. That is a fault in Meno, not in the drawing." };
  }
  return { moves: [...moves].map(([id, m]) => ({ id, ...m })) };
}

/** Whether `after` is again a pair of chairs of the tool's at `at`, fused `how`. */
function pairedAs(after: Model, at: number, how: FuseHow): boolean {
  const pair = pairAt(after, at);
  return !!pair && JSON.stringify(pair.second.how) === JSON.stringify(how);
}

/**
 * Whether the structure of `at` reads, after, with the configuration at `at` turned and every other centre's as before, and nothing unread
 * that was read: as the page reads it (chem/identityOf) and as the step to 3D does (chem/make3d `blockOf`, read back by chem/menoIsomers).
 * Both drawings read by their marks and depth alone, what they keep set aside (configuration/kept `marksOnly`): the change is one of
 * places, and what is kept is written again from the drawing after it, in the change's own step (configuration/watch). Read with what the
 * drawing before keeps, the drawing after would read as before at every centre - `at` too - and nothing could ever pass.
 */
function turnedAtOnly(before: Model, after: Model, at: number): boolean {
  const ids = fragmentOf(before, at);
  const senses = (m: Model) => {
    const part = partOf(marksOnly(m), ids);
    const page = identityInputOf(part);
    const made = blocksRead([blockOf(part).molblock]);
    if (!made) return null;
    return {
      unread: new Set(page.unread),
      page: new Map(part.atoms.map((a, i) => [a.id, page.input.atoms[i].tetra?.volume ?? 0])),
      made: new Map(part.atoms.map((a, i) => [a.id, made.input.atoms[i]?.tetra?.volume ?? 0])),
    };
  };
  const [was, now] = [senses(before), senses(after)];
  if (!was || !now) return false;
  if ([...now.unread].some((id) => !was.unread.has(id))) return false;
  for (const id of ids) {
    const want = id === at ? -1 : 1;
    for (const how of ["page", "made"] as const) {
      const [p, q] = [was[how].get(id) ?? 0, now[how].get(id) ?? 0];
      if (p === 0 && q === 0 && id !== at) continue;
      if (p === 0 || q !== want * p) return false;
    }
  }
  return true;
}
