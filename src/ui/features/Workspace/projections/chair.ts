/**
 * The chair tool's drawing (docs/EDITOR-2D.md, *Projections*): a chair of the solids (lib/chem/perception/projection) drawn
 * as the textbook draws one (`drawn`: its bonds on four directions, each one bond long, with the depth of its true view), as ordinary atoms and
 * bonds that carry their depth (`z`, nearer larger), the flag that their configuration is the drawing's (`stereoCentre`) and R and S shown where a
 * group makes a centre (`stereoShown`). Every bond plain: a ring in perspective is drawn with plain bonds (Brecher 2006, ST-3.3). Pure: nothing
 * here knows a page or a store; the tool puts what it makes where the pointer was.
 * After it is made it is a drawing like any other: nothing remembers that a tool made it.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { chair, flipped, type FreePosition, type Solid } from "../../../../lib/chem/perception/projection/solids";
import { drawn, type Drawn } from "../../../../lib/chem/perception/projection/views";
import type { Atom, Bond } from "../store/types";

/** The drawing a tool makes: its atoms and bonds, the ring atoms' ids in the solid's order (atom 0 first), the solid as drawn (`drawn`), and how long a bond is drawn. */
export type ChairDrawing = { atoms: Atom[]; bonds: Bond[]; ring: number[]; solid: Solid; scale: number; drawing: Drawn };

/**
 * The form a chair is first drawn in: form 1, the view from above and from the right, which the text prefers (Brecher 2006, ST-3.1). Form 0,
 * "from the left", which the text accepts, is the icon's second click (`putChair`).
 */
export const FIRST_FORM = 1;

/**
 * A chair in one of its two forms (`form` 0 or 1, `drawn`), or its ring flip (`flip`), its ring's middle at `at`, each bond `length` long (the
 * style's bond length): atom k of the solid is `firstId + k`, its bond k `firstBondId + k`.
 */
export function chairDrawing(opts: { at: { x: number; y: number }; form?: 0 | 1; flip?: boolean; firstId: number; firstBondId: number; length?: number }): ChairDrawing {
  const base = chair();
  const solid = opts.flip ? flipped(base) : base;
  const drawing = drawn(solid, opts.form ?? FIRST_FORM)!;
  const scale = opts.length ?? NOMINAL_BOND_LENGTH;
  const atoms: Atom[] = drawing.atoms.map((p, k) => ({
    id: opts.firstId + k,
    el: "C",
    r: 0.9,
    x: opts.at.x + p.x * scale,
    y: opts.at.y + p.y * scale,
    z: p.z * scale,
    stereoCentre: true,
    // (R and S shown at once on a centre a group makes: the chemist's check that the drawing says what is meant; none where there is none)
    stereoShown: true,
  }));
  const bonds: Bond[] = solid.bonds.map(([a, b], k) => ({ id: opts.firstBondId + k, a: opts.firstId + a, b: opts.firstId + b, order: 1 }));
  return { atoms, bonds, ring: atoms.map((a) => a.id), solid, drawing, scale };
}

/** A free position as the page sees it from atom `k` of a drawing: where a group's atom goes (page units), and what the position is. */
export type SeenPlace = { place: { x: number; y: number }; direction: { x: number; y: number; z: number }; free: FreePosition };

/**
 * The free positions of atom `k` of a drawing, each as the page has it: the group's atom along its drawn direction (`drawn`: a chair's axial
 * one vertical and its equatorial one parallel to the ring bonds one removed; a Haworth ring's straight up or down, at its drawn length),
 * scaled as the ring is, with its depth.
 */
export function seenPlaces(d: ChairDrawing, k: number): SeenPlace[] {
  const atom = d.atoms[k];
  return d.drawing.free
    .filter((f) => f.free.at === k)
    .map((f) => ({ place: { x: atom.x + f.x * d.scale, y: atom.y + f.y * d.scale }, direction: { x: f.x, y: f.y, z: f.z }, free: f.free }));
}

/**
 * The free position of atom `k` a bond dragged to `pointer` (page units) is taken to: the one whose seen direction is nearest the pointer's, by
 * angle; one already holding a group (`taken`: the free positions of that atom's, by kind) is not offered. None where both are taken.
 */
export function snapTo(d: ChairDrawing, k: number, pointer: { x: number; y: number }, taken: readonly FreePosition["kind"][] = []): SeenPlace | null {
  const atom = d.atoms[k];
  const want = Math.atan2(pointer.y - atom.y, pointer.x - atom.x);
  let best: { place: SeenPlace; off: number } | null = null;
  for (const place of seenPlaces(d, k)) {
    if (taken.includes(place.free.kind)) continue;
    let off = Math.abs(Math.atan2(place.place.y - atom.y, place.place.x - atom.x) - want);
    if (off > Math.PI) off = 2 * Math.PI - off;
    if (!best || off < best.off) best = { place, off };
  }
  return best?.place ?? null;
}

/** A chair found on a page: which of its two forms and whether flipped, how long its bonds are drawn and where its middle is, and each ring atom's place in the solid. */
export type FoundChair = { form: 0 | 1; flip: boolean; scale: number; at: { x: number; y: number }; index: Map<number, number> };

/** The rings of `size` of a drawing whose atoms all carry a depth, each as atom ids in order round it. */
export function depthRings(model: Pick<{ atoms: Atom[]; bonds: Bond[] }, "atoms" | "bonds">, size = 6): number[][] {
  const deep = new Set(model.atoms.filter((a) => a.z != null).map((a) => a.id));
  const near = new Map<number, number[]>();
  for (const b of model.bonds) {
    if (!deep.has(b.a) || !deep.has(b.b)) continue;
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  const found = new Map<string, number[]>();
  const walk = (path: number[]) => {
    const last = path[path.length - 1];
    for (const n of near.get(last) ?? []) {
      if (path.length === size && n === path[0]) found.set([...path].sort((p, q) => p - q).join(","), [...path]);
      else if (path.length < size && n > path[0] && !path.includes(n)) walk([...path, n]);
    }
  };
  for (const id of near.keys()) walk([id]);
  return [...found.values()];
}

/**
 * The chair a ring is, where its atoms' places and depths are those of one of the solid's four pictures - either standard view, either flip - to
 * within a part in a million of a bond: none where they are not (a ring drawn by hand, in another view, or a boat).
 */
export function chairOf(model: { atoms: Atom[] }, ring: readonly number[]): FoundChair | null {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const atoms = ring.map((id) => at.get(id));
  if (atoms.length !== 6 || atoms.some((a) => !a || a.z == null)) return null;
  const places = atoms as Atom[];
  const middle = { x: places.reduce((s, a) => s + a.x, 0) / 6, y: places.reduce((s, a) => s + a.y, 0) / 6 };
  const length = Math.hypot(places[0].x - places[1].x, places[0].y - places[1].y);
  for (const form of [0, 1] as const) {
    for (const flip of [false, true]) {
      const d = chairDrawing({ at: middle, form, flip, firstId: 1, firstBondId: 1, length });
      for (let turn = 0; turn < 6; turn++) {
        for (const way of [1, -1]) {
          const mine = places.map((_, i) => d.atoms[(turn + way * i + 6) % 6]);
          const ok = places.every((a, i) => Math.hypot(a.x - mine[i].x, a.y - mine[i].y, (a.z ?? 0) - (mine[i].z ?? 0)) < 1e-6 * NOMINAL_BOND_LENGTH * 100);
          if (ok) return { form, flip, scale: d.scale, at: middle, index: new Map(ring.map((id, i) => [id, (turn + way * i + 6) % 6])) };
        }
      }
    }
  }
  return null;
}

/** Where each atom goes: its new x, y and, a ring atom, its new depth. */
export type Moves = Map<number, { x: number; y: number; z?: number }>;

/**
 * Where a group's atom goes when its first atom moves from `was` to `now` and its ring atom from `from` to `to`: the group turned about its
 * first atom as its bond to the ring turns, and carried with it - a turn, never a mirror, so every centre in the group, its bond to the ring
 * among its bonds, reads from its wedges as it read before.
 */
export function turnedWith(from: { x: number; y: number }, was: { x: number; y: number }, to: { x: number; y: number }, now: { x: number; y: number }) {
  const angle = Math.atan2(now.y - to.y, now.x - to.x) - Math.atan2(was.y - from.y, was.x - from.x);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return (p: { x: number; y: number }) => {
    const [dx, dy] = [p.x - was.x, p.y - was.y];
    return { x: now.x + c * dx - s * dy, y: now.y + s * dx + c * dy };
  };
}

/**
 * The chair a chair found on a page (`found`) becomes in its ring flip (`flipped`): the other picture, in the form whose end atoms - 0 and 3 -
 * are nearest where they were, so that the chair stays where it is; each ring atom keeps its place in the solid.
 */
export function flipFound(found: FoundChair): FoundChair {
  const was = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 1, length: found.scale });
  const ends = (d: ChairDrawing) => [0, 3].reduce((sum, k) => sum + Math.hypot(d.atoms[k].x - was.atoms[k].x, d.atoms[k].y - was.atoms[k].y), 0);
  const form = ([0, 1] as const)
    .map((form) => ({ form, d: chairDrawing({ at: found.at, form, flip: !found.flip, firstId: 1, firstBondId: 1, length: found.scale }) }))
    .sort((p, q) => ends(p.d) - ends(q.d))[0].form;
  return { ...found, form, flip: !found.flip };
}

/**
 * The ring flip of a chair on a page (`flipped`): every ring atom takes the other picture's place and depth - drawn in the form whose end atoms
 * are the ends they were, so the chair stays where it is - and each group moves from axial to equatorial or back **on the same face**, a group
 * and everything beyond it carried by the same step. None where the ring is no chair of the tool's, or where a group of it stands at neither of
 * its atom's free positions (drawn by hand: nothing is guessed).
 */
export function flipChairMoves(model: { atoms: Atom[]; bonds: Bond[] }, ring: readonly number[]): Moves | null {
  const found = chairOf(model, ring);
  if (!found) return null;
  const was = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 1, length: found.scale });
  const turned = flipFound(found);
  const now = chairDrawing({ at: turned.at, form: turned.form, flip: turned.flip, firstId: 1, firstBondId: 1, length: turned.scale });
  const moves: Moves = new Map();
  for (const id of ring) {
    const k = found.index.get(id)!;
    moves.set(id, { x: now.atoms[k].x, y: now.atoms[k].y, z: now.atoms[k].z });
  }
  const groups = groupsByFace(model, new Set(ring), found.index, was, now, moves);
  return typeof groups === "string" ? null : moves;
}

/**
 * The groups of ring atoms `atoms` (each id with its atom's place in the drawings) carried, each to its atom's free position **of the same
 * face** in the drawing `now` as it stands at in `was` - or of the other face, at an atom of `otherFace` - its ring atom where `moves` puts it
 * (where it is, if `moves` has it not), the rest of the group turned with its bond (`turnedWith`): added to `moves`. `inRing`: the atoms that
 * are no group's - the ring's, or a fused pair's both rings'. `"off"` where a group stands at none of its atom's free positions (drawn by
 * hand: nothing is guessed) and `"joined"` where what hangs from one comes back to `inRing` (a ring drawn on it by hand, a bridge, a chain
 * closed back), unless `still`: then such a group is left where it is, and so is one whose place is where it was - a ring that keeps its own
 * place leaves its groups there.
 */
export function groupsByFace(
  model: { atoms: Atom[]; bonds: Bond[] },
  inRing: ReadonlySet<number>,
  atoms: ReadonlyMap<number, number>,
  was: ChairDrawing,
  now: ChairDrawing,
  moves: Moves,
  opts: { otherFace?: ReadonlySet<number>; still?: boolean } = {},
): Moves | "off" | "joined" {
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const beyond = (from: number, through: number): number[] | null => {
    // (the atoms reached from a group's atom without passing the ring; none where they come back to it)
    const out = [through];
    const seen = new Set([from, through]);
    for (let h = 0; h < out.length; h++) {
      for (const b of model.bonds) {
        const other = b.a === out[h] ? b.b : b.b === out[h] ? b.a : null;
        if (other == null || seen.has(other)) continue;
        if (inRing.has(other)) {
          if (out[h] === through && other === from) continue;
          return null;
        }
        seen.add(other);
        out.push(other);
      }
    }
    return out;
  };
  const near = 1e-6 * NOMINAL_BOND_LENGTH * 100;
  for (const [id, k] of atoms) {
    const here = byId.get(id)!;
    const goes = moves.get(id) ?? here;
    for (const b of model.bonds) {
      const g = b.a === id ? b.b : b.b === id ? b.a : null;
      if (g == null || inRing.has(g)) continue;
      const atom = byId.get(g)!;
      // (which of its free positions the group stands at, by where it is drawn: the group's bond as the page has it)
      const place = seenPlaces(was, k).find((p) => Math.hypot(atom.x - here.x - (p.place.x - was.atoms[k].x), atom.y - here.y - (p.place.y - was.atoms[k].y)) < near);
      if (!place) {
        if (opts.still) continue;
        return "off";
      }
      const face = opts.otherFace?.has(id) ? -place.free.face : place.free.face;
      const target = seenPlaces(now, k).find((p) => p.free.face === face);
      if (!target) return "off";
      const to = { x: target.place.x - now.atoms[k].x + goes.x, y: target.place.y - now.atoms[k].y + goes.y };
      if (opts.still && Math.hypot(to.x - atom.x, to.y - atom.y) < near && Math.hypot(goes.x - here.x, goes.y - here.y) < near) continue;
      const hanging = beyond(id, g);
      if (!hanging) {
        if (opts.still) continue;
        return "joined";
      }
      // (the group's own atom to where it goes, relative to its ring atom, the rest of it turned with its bond: a centre in it reads as before)
      const turned = turnedWith(here, atom, goes, to);
      for (const m of hanging) moves.set(m, turned(byId.get(m)!));
    }
  }
  return moves;
}

/**
 * Whether a ring of a drawing stands alone: nothing off it comes back to it another way - no ring fused on it, no bridge across it, no chain
 * from one of its atoms to another. What the tool flips and fuses on is a chair that stands alone (a fused pair is not one chair of the tool's).
 */
export function ringAlone(model: { atoms: Atom[]; bonds: Bond[] }, ring: readonly number[]): boolean {
  const inRing = new Set(ring);
  const near = new Map<number, number[]>();
  for (const b of model.bonds) {
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  for (const from of ring) {
    for (const first of near.get(from) ?? []) {
      if (inRing.has(first)) continue;
      // (everything reached from this neighbour but by its own bond to the ring atom: the ring atom among it - by another ring atom, round the
      // ring, or straight back - and the ring is not alone)
      const seen = new Set([from, first]);
      const todo = [first];
      while (todo.length) {
        const at = todo.pop()!;
        for (const n of near.get(at) ?? []) {
          if (n === from && at === first) continue;
          if (n === from) return false;
          if (seen.has(n)) continue;
          seen.add(n);
          todo.push(n);
        }
      }
    }
  }
  return true;
}

/** The chairs among the atoms `ids` (a structure's) of a drawing: the rings of it that are the tool's chair, each as atom ids in order round it. */
export function chairsIn(model: { atoms: Atom[]; bonds: Bond[] }, ids: ReadonlySet<number>): number[][] {
  const part = { atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
  return depthRings(part).filter((ring) => chairOf(part, ring) != null);
}
