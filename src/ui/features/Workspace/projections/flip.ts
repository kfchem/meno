/**
 * *Flip chair* on a page (docs/EDITOR-2D.md, *Projections*): the ring flip of a chair of the tool's as a change to make, guarded - the compound is
 * the same after it, or nothing is moved and Meno says so. Pure: the model in, the places out.
 */
import { sameStereo } from "../chem/engineLayout";
import { heldSaying } from "../chem/heldGroup";
import type { Model } from "../store/types";
import { chairDrawing, chairOf, chairsIn, flipChairMoves, groupsByFace, placeHeld, ringAlone, seenPlaces, type Moves } from "./chair";
import { linkHeld } from "./fromFlat";

export type Flip = { moves: { id: number; x: number; y: number; z?: number }[] } | { refused: string };

/**
 * The flip of the one chair in the structure `ids`: every ring atom's place and depth as the flipped solid has them, each group from axial to
 * equatorial or back on its own face. None where the structure holds no chair or more than one, or its chair does not stand alone (`ringAlone`:
 * a fused pair - cis flips as a whole, trans not, and the tool does not offer either yet), or a group stands at neither of its atom's free
 * positions (drawn by hand: nothing is guessed). `refused`
 * where the flip would have changed the compound - a fault of Meno's, said as one and nothing moved.
 */
export function flipOf(model: Model, ids: ReadonlySet<number>): Flip | null {
  const rings = chairsIn(model, ids);
  if (rings.length !== 1 || !ringAlone(model, rings[0])) return null;
  const moved = flipChairMoves(model, rings[0]);
  if (!moved) return null;
  const after: Model = { atoms: model.atoms.map((a) => (moved.has(a.id) ? { ...a, ...moved.get(a.id)! } : a)), bonds: model.bonds };
  // (the groups labels hold given back what they said, as they are where it is put on the page: chem/heldGroup)
  if (!sameStereo(model, heldSaying(model, after))) return { refused: "Flipping the chair would have changed the compound, so nothing was moved. That is a fault in Meno, not in the drawing." };
  return { moves: [...moved].map(([id, m]) => ({ id, ...m })) };
}

/** What is said where flipping the chairs asked would have changed the compound: Meno's fault, nothing moved. */
export const FLIP_CHANGED = "Flipping the chair would have changed the compound, so nothing was moved. That is a fault in Meno, not in the drawing.";

/** A group of a chair whose side holds another projection: its ring atom, its first atom, every atom hanging from it, how many of them are held, and its face. */
type HeldSide = { at: number; first: number; atoms: number[]; holds: number; face: 1 | -1 };

/**
 * The ring flip of chair `ring` of a structure that holds other projections beside it (`held`: their atoms - another chair, a Haworth ring, a
 * Newman pair, a ring drawn in perspective by hand): as `flipChairMoves`, every group from axial to equatorial or back on its own face - but a
 * group whose side holds a projection is moved along whole, never turned, so that what it holds stays the projection it is. The side holding
 * the most stays where it is, the flipped chair set beside it with its bond to it on the chair's place; any other such side moves along with
 * its first atom. Of the flipped chair's two forms the one whose links keep their angles (fromFlat `linkHeld`: a glycosidic O's within a
 * link's bounds), then the one whose atoms meet fewest of the sides, then the one with fewest of its atoms nearer than a bond to a side's
 * (not bound to it), then the one whose end atoms are nearest where they were - the rule a lone chair is flipped by (`flipFound`). A plain
 * chain turned onto its face that comes nearer than a bond to a side (a CH2OH's O beside the link O) is drawn mirrored across its bond to the
 * ring where that leaves it clearer. `ranks`: each atom's canonical rank, which of two sides holding as much stays. None where the ring is no
 * chair of the tool's, does not stand alone, or a group of it stands at neither of its free positions (drawn by hand: nothing is guessed). With
 * nothing held beside it, the lone chair's flip.
 */
export function flipBeside(model: Model, ring: readonly number[], held: ReadonlySet<number>, ranks: ReadonlyMap<number, number> = new Map()): Moves | null {
  const found = chairOf(model, ring);
  if (!found || !ringAlone(model, ring)) return null;
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const inRing = new Set(ring);
  const near = (x: number) => model.bonds.flatMap((b) => (b.a === x ? [b.b] : b.b === x ? [b.a] : []));
  // (what hangs from a group's first atom, the ring left out)
  const hanging = (from: number, first: number): number[] => {
    const out = [first];
    const seen = new Set([from, first]);
    for (let h = 0; h < out.length; h++) {
      for (const n of near(out[h])) {
        if (seen.has(n) || inRing.has(n)) continue;
        seen.add(n);
        out.push(n);
      }
    }
    return out;
  };
  const was = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 1, length: found.scale });
  const sides: HeldSide[] = [];
  for (const r of ring) {
    for (const g of near(r)) {
      if (inRing.has(g)) continue;
      const atoms = hanging(r, g);
      const holds = atoms.filter((h) => held.has(h)).length;
      if (!holds) continue;
      const place = placeHeld(was, found.index.get(r)!, at.get(r)!, at.get(g)!);
      if (!place) return null;
      sides.push({ at: r, first: g, atoms, holds, face: place.free.face });
    }
  }
  if (!sides.length) return flipChairMoves(model, ring);
  const kept = sides.reduce((m, s) => (s.holds > m.holds || (s.holds === m.holds && (ranks.get(s.first) ?? 0) < (ranks.get(m.first) ?? 0)) ? s : m));
  const still = new Set([...ring, ...sides.map((s) => s.first)]);
  const length = found.scale;
  const ways = ([0, 1] as const).flatMap((form) => {
    const now = chairDrawing({ at: found.at, form, flip: !found.flip, firstId: 1, firstBondId: 1, length });
    // (the place of a side's first atom on the flipped chair, its face kept)
    const placeOf = (s: HeldSide) => seenPlaces(now, found.index.get(s.at)!).find((p) => p.free.face === s.face)?.place;
    const keptPlace = placeOf(kept);
    if (!keptPlace) return [];
    const shift = { x: at.get(kept.first)!.x - keptPlace.x, y: at.get(kept.first)!.y - keptPlace.y };
    const moves: Moves = new Map();
    for (const id of ring) {
      const k = found.index.get(id)!;
      moves.set(id, { x: now.atoms[k].x + shift.x, y: now.atoms[k].y + shift.y, z: now.atoms[k].z });
    }
    // (every other group turned onto its own face's place, as a lone chair's are)
    if (typeof groupsByFace(model, still, found.index, was, now, moves) === "string") return [];
    const mine = new Set(moves.keys());
    let links = 0;
    for (const s of sides) {
      const p = placeOf(s);
      if (!p) return [];
      const to = { x: p.x + shift.x, y: p.y + shift.y };
      const first = at.get(s.first)!;
      if (s !== kept) for (const h of s.atoms) moves.set(h, { x: at.get(h)!.x + to.x - first.x, y: at.get(h)!.y + to.y - first.y });
      if (!linkHeld(s.first, to, moves.get(s.at)!, near, at, s.at)) links++;
    }
    // (the flipped chair and its own groups clear of every side as it will lie: the fewest of its atoms within half a bond of one; then the
    //  fewest pairs of one of them and one of a side's, not bound, nearer than a bond - a label beside a label)
    const theirs = sides.flatMap((s) => s.atoms.map((h) => ({ id: h, p: moves.get(h) ?? at.get(h)! })));
    const gap = (id: number, q: { x: number; y: number }) => Math.hypot(moves.get(id)!.x - q.x, moves.get(id)!.y - q.y);
    const bound = (a: number, b: number) => near(a).includes(b);
    const crowdOf = (ids: Iterable<number>) => [...ids].reduce((n, id) => n + theirs.filter((t) => !bound(id, t.id) && gap(id, t.p) < length).length, 0);
    // (a group turned with its bond that comes nearer than a bond to a side - a CH2OH's O beside a sugar's link O - drawn the other way
    //  round its first atom, mirrored across its bond to the ring, where that states nothing: a chain of single bonds, no atom of it with
    //  more than two atoms bound - no centre, no double bond - and no wedge on it)
    for (const r of ring) {
      for (const g of near(r)) {
        if (inRing.has(g) || sides.some((s) => s.first === g)) continue;
        const beyond = hanging(r, g).filter((h) => h !== g);
        const part = new Set([g, ...beyond]);
        if (!beyond.length || ![...part].every((h) => moves.has(h) && near(h).length <= 2)) continue;
        if (model.bonds.some((b) => (part.has(b.a) || part.has(b.b)) && (b.order !== 1 || (b.stereo && b.stereo !== "none")))) continue;
        const was0 = crowdOf(beyond);
        if (!was0) continue;
        const [o, f] = [moves.get(r)!, moves.get(g)!];
        const [ux, uy] = [f.x - o.x, f.y - o.y];
        const uu = ux * ux + uy * uy || 1;
        const kept = new Map(beyond.map((h) => [h, moves.get(h)!]));
        for (const h of beyond) {
          const p = moves.get(h)!;
          const t = ((p.x - o.x) * ux + (p.y - o.y) * uy) / uu;
          const [fx, fy] = [o.x + t * ux, o.y + t * uy];
          moves.set(h, { ...p, x: 2 * fx - p.x, y: 2 * fy - p.y });
        }
        if (crowdOf(beyond) >= was0) for (const [h, p] of kept) moves.set(h, p);
      }
    }
    const meets = [...mine].filter((id) => theirs.some((t) => gap(id, t.p) < length / 2)).length;
    const crowds = crowdOf(mine);
    const ends = [0, 3].reduce((sum, k) => sum + Math.hypot(now.atoms[k].x - was.atoms[k].x, now.atoms[k].y - was.atoms[k].y), 0);
    return [{ moves, key: [links, meets, crowds, Math.round(ends * 1e9) / 1e9, form] }];
  });
  ways.sort((p, q) => {
    for (let i = 0; i < p.key.length; i++) if (p.key[i] !== q.key[i]) return p.key[i] - q.key[i];
    return 0;
  });
  return ways[0]?.moves ?? null;
}
