/**
 * *Draw flat* on some rings of a structure that keeps another projection (docs/EDITOR-2D.md, *Projections*): each ring drawn with depth -
 * a chair, a Haworth ring - laid flat with wedges as the one door lays the whole structure out flat (chem/cleanUp `drawnAfresh`,
 * `DRAWN_FLAT`, every group drawn out), and only that: the piece of the structure the rings are in, up to the projections that stay, put
 * down whole as the door draws it - turned and moved, never mirrored, so every wedge of it reads as the door drew it - beside them. The
 * projection holding the most stays where it is, the piece turned about its atom bound to it (a sugar's link O, kept on its chair's place);
 * any other moves along with its own atom of the piece, never turned. Of the turns, the one whose links keep a link's angles (lib/layout/
 * chairTurns `LINK_ANGLE`), then the one meeting fewest of the rest, then the one nearest the door's own; read again, the compound the same,
 * or the next. Pure (`flatBeside`): the structure, its rings and the door's drawing in, what changes out; `drawnFlatOn` asks the door and
 * makes the change on the page, one step.
 */
import { atTrueSize } from "../../../../lib/chem/magnified2d";
import { styleOf } from "../../../../lib/chem/style";
import { parity } from "../../../../lib/chem/perception/stereo/geometry";
import { linkAngleHeld, LINK_ANGLE } from "../../../../lib/layout/chairTurns";
import type { LaidAnew, Relayout } from "../document";
import { laidOnFreeIds, watchStructures } from "../chem/meanwhile";
import { drawnAfresh, freeIdsOf, tiesOf, type CleanUpPage } from "../chem/cleanUp";
import { partOf } from "../chem/structuresIn";
import { DRAWN_FLAT } from "../chem/cleanUpSaid";
import { gapsOfAll, gapsWithin } from "../chem/crossings";
import { identityOfDrawn } from "../chem/identityOf";
import { stereoOf } from "../chem/stereoOf";
import type { Atom, Bond, Model } from "../store/types";
import { flatSplit, heldBeside, ranksOf } from "./onRings";

/** What is said where the rings cannot be laid flat beside what the structure keeps: nothing moved. */
export const FLAT_NOT_BESIDE = "These rings could not be laid flat while the rest stays as drawn, so nothing was moved.";

/** Turns tried about the atom the piece is turned about, in degrees from the door's own, nearest first. */
const TURNS = [0, ...Array.from({ length: 36 }, (_, k) => [5 * (k + 1), -5 * (k + 1)]).flat()].filter((d) => d > -180);

type P = { x: number; y: number };

/** A side of the piece: the atoms beyond it (a projection that stays, and what hangs from it), the bond to it, and how many of its atoms are held. */
type Side = { atoms: number[]; inPiece: number; out: number; holds: number };

/** The median of some lengths. */
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

/** Whether segments p-q and r-s cross, away from their ends. */
function crossing(p: P, q: P, r: P, s: P): boolean {
  const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const [d1, d2, d3, d4] = [side(r, s, p), side(r, s, q), side(p, q, r), side(p, q, s)];
  return d1 * d2 < -1e-9 && d3 * d4 < -1e-9;
}

/** The angle between two directions, in degrees, 0 to 180. */
const between = (u: P, v: P) => (Math.abs(Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y)) * 180) / Math.PI;

/**
 * The rings `rings` (each drawn with depth) of the structure `part` laid flat beside every other projection it keeps (`heldBeside`, not
 * empty), from the door's drawing of the whole structure flat (`laid`: its edits of `part`, no group written by name): the edits to make,
 * or `refused` where it cannot be done - a projection bound to a piece by more than one bond, or no turn that keeps the compound.
 */
export function flatBeside(part: Model, rings: readonly (readonly number[])[], laid: Relayout): Relayout | { refused: string } {
  const held = heldBeside(part, rings);
  const ranks = ranksOf(part);
  const door = new Map(laid.atoms.map((a) => [a.id, a]));
  const gone = new Set(laid.removed ?? []);
  const near = new Map<number, number[]>(part.atoms.map((a) => [a.id, []]));
  for (const b of part.bonds) {
    near.get(b.a)?.push(b.b);
    near.get(b.b)?.push(b.a);
  }
  // (the pieces: what the rings reach without passing an atom held - each ring, its groups, the links up to the projections that stay)
  const pieces: Set<number>[] = [];
  for (const ring of rings) {
    if (pieces.some((p) => p.has(ring[0]))) continue;
    const piece = new Set([ring[0]]);
    const queue = [ring[0]];
    for (let h = 0; h < queue.length; h++) {
      for (const n of near.get(queue[h]) ?? []) {
        if (piece.has(n) || held.has(n)) continue;
        piece.add(n);
        queue.push(n);
      }
    }
    pieces.push(piece);
  }
  // (one after another, the piece whose lowest atom ranks lowest first: by the structure, never the atoms' ids)
  const rankOf = (piece: Set<number>) => Math.min(...[...piece].map((id) => ranks.get(id) ?? Infinity));
  pieces.sort((p, q) => rankOf(p) - rankOf(q));
  const was = identityOfDrawn(part).text;
  let m = part;
  const atoms = new Map<number, Relayout["atoms"][number]>();
  const bonds = new Map<number, Relayout["bonds"][number]>();
  const added: { h: NonNullable<Relayout["added"]>[number]; on: P }[] = [];
  const removed: number[] = [];
  for (const piece of pieces) {
    if ([...piece].some((id) => !door.has(id) && !gone.has(id))) return { refused: FLAT_NOT_BESIDE };
    const step = pieceLaid(m, piece, held, door, laid, ranks, was);
    if (!step) return { refused: FLAT_NOT_BESIDE };
    for (const a of step.atoms) atoms.set(a.id, a);
    for (const b of step.bonds) bonds.set(b.id, b);
    for (const h of step.added) added.push({ h, on: step.atoms.find((a) => a.id === h.on)! });
    removed.push(...step.removed);
    m = step.model;
  }
  // (an H the door adds goes with its atom where a later piece moved that atom along)
  const ends = new Map(m.atoms.map((a) => [a.id, a]));
  return {
    atoms: [...atoms.values()],
    bonds: [...bonds.values()],
    added: added.map(({ h, on }) => ({ ...h, x: h.x + ends.get(h.on)!.x - on.x, y: h.y + ends.get(h.on)!.y - on.y })),
    removed,
    // (never mirrored, so what passes behind in the door's drawing of a piece passes behind here: chem/crossings)
    ...(laid.gaps ? { gaps: gapsWithin(part, laid.gaps, pieces) } : {}),
  };
}

/**
 * One piece laid flat beside the rest of `m` (`pieceLaid`): its atoms where the door draws them, turned and moved onto the side kept, the
 * other sides moved along; the edits, and the drawing after them (its added H's left out, its removed atoms kept). None where a side is
 * bound to the piece by more than one bond, or no turn reads as `was`.
 */
function pieceLaid(
  m: Model,
  piece: ReadonlySet<number>,
  held: ReadonlySet<number>,
  door: ReadonlyMap<number, Relayout["atoms"][number]>,
  laid: Relayout,
  ranks: ReadonlyMap<number, number>,
  was: string,
): { atoms: Relayout["atoms"]; bonds: Relayout["bonds"]; added: NonNullable<Relayout["added"]>; removed: number[]; model: Model } | null {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const near = new Map<number, number[]>(m.atoms.map((a) => [a.id, []]));
  for (const b of m.bonds) {
    near.get(b.a)?.push(b.b);
    near.get(b.b)?.push(b.a);
  }
  // (the sides: what is left, each part of it apart from the others - every one a projection that stays, with what hangs from it)
  const sides: Side[] = [];
  const seen = new Set<number>();
  for (const a of m.atoms) {
    if (piece.has(a.id) || seen.has(a.id)) continue;
    const side = [a.id];
    seen.add(a.id);
    for (let h = 0; h < side.length; h++) {
      for (const n of near.get(side[h]) ?? []) {
        if (piece.has(n) || seen.has(n)) continue;
        seen.add(n);
        side.push(n);
      }
    }
    const joins = side.flatMap((s) => (near.get(s) ?? []).filter((n) => piece.has(n)).map((n) => ({ inPiece: n, out: s })));
    if (joins.length !== 1) return null;
    sides.push({ atoms: side, ...joins[0], holds: side.filter((s) => held.has(s)).length });
  }
  if (!sides.length) return null;
  const kept = sides.reduce((k, s) => (s.holds > k.holds || (s.holds === k.holds && (ranks.get(s.inPiece) ?? 0) < (ranks.get(k.inPiece) ?? 0)) ? s : k));
  // (the door's drawing at the page's scale: its bonds as long as the structure's are drawn)
  const pieceBonds = m.bonds.filter((b) => piece.has(b.a) && piece.has(b.b) && door.has(b.a) && door.has(b.b));
  const doorLength = median(pieceBonds.map((b) => Math.hypot(door.get(b.a)!.x - door.get(b.b)!.x, door.get(b.a)!.y - door.get(b.b)!.y)));
  const pageLength = median(m.bonds.map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y)));
  if (!(doorLength > 0) || !(pageLength > 0)) return null;
  const scale = pageLength / doorLength;
  // (turned about the piece's atom bound to the side kept, which stays where it is: the door's own turn the one that draws the bond to
  //  the side as the door drew it)
  const pivot = kept.inPiece;
  const o = at.get(pivot)!;
  const e = door.get(pivot)!;
  const own =
    Math.atan2(at.get(kept.out)!.y - o.y, at.get(kept.out)!.x - o.x) - (door.has(kept.out) ? Math.atan2(door.get(kept.out)!.y - e.y, door.get(kept.out)!.x - e.x) : 0);
  const ids = [...piece].filter((id) => door.has(id));
  const rest = m.atoms.filter((a) => !piece.has(a.id)).map((a) => a.id);
  const sideOf = new Map(sides.flatMap((s) => s.atoms.map((id) => [id, s] as const)));
  const restBonds = m.bonds.filter((b) => !piece.has(b.a) && !piece.has(b.b));
  const tries = TURNS.map((d) => {
    const turn = own + (d * Math.PI) / 180;
    const [c, s] = [Math.cos(turn) * scale, Math.sin(turn) * scale];
    const to = new Map<number, P>(ids.map((id) => {
      const p = door.get(id)!;
      const [dx, dy] = [p.x - e.x, p.y - e.y];
      return [id, { x: o.x + c * dx - s * dy, y: o.y + s * dx + c * dy }];
    }));
    const shifts = new Map(sides.map((side) => [side, side === kept ? { x: 0, y: 0 } : { x: to.get(side.inPiece)!.x - at.get(side.inPiece)!.x, y: to.get(side.inPiece)!.y - at.get(side.inPiece)!.y }]));
    const where = (id: number): P => {
      const p = to.get(id);
      if (p) return p;
      const a = at.get(id)!;
      const sh = shifts.get(sideOf.get(id)!) ?? { x: 0, y: 0 };
      return { x: a.x + sh.x, y: a.y + sh.y };
    };
    // (each link's angle: at a piece's atom bound to a side, between that bond - kept as drawn - and each of its bonds into the piece)
    let links = 0;
    for (const side of sides) {
      const j = where(side.inPiece);
      const out = where(side.out);
      const u = { x: out.x - j.x, y: out.y - j.y };
      const into = (near.get(side.inPiece) ?? []).filter((n) => piece.has(n) && to.has(n));
      for (const n of into) {
        const deg = between(u, { x: where(n).x - j.x, y: where(n).y - j.y });
        if ((near.get(side.inPiece)!.length === 2 && !linkAngleHeld(deg)) || deg < LINK_ANGLE.least - 1e-6) links++;
      }
    }
    // (the piece clear of the rest as it will lie: its atoms within half a bond of one of the rest, and its bonds across one of the rest's)
    let meets = 0;
    for (const id of ids) {
      const p = to.get(id)!;
      for (const r of rest) {
        const q = where(r);
        if (Math.hypot(p.x - q.x, p.y - q.y) < pageLength / 2) meets++;
      }
    }
    for (const b of pieceBonds) for (const r of restBonds) if (crossing(where(b.a), where(b.b), where(r.a), where(r.b))) meets++;
    return { d, to, where, key: [links, meets, Math.abs(d)] };
  });
  tries.sort((p, q) => {
    for (let i = 0; i < p.key.length; i++) if (p.key[i] !== q.key[i]) return p.key[i] - q.key[i];
    return 0;
  });
  const patchOf = new Map(laid.bonds.map((b) => [b.id, b]));
  for (const t of tries) {
    const edits = pieceEdits(m, piece, sides, kept, t.to, t.where, door, patchOf, laid);
    const after = withEdits(m, edits);
    // (read again: the compound the same, every configuration as it was, or the next turn)
    if (identityOfDrawn(after).text !== was || !stereoKept(m, after, piece)) continue;
    return { ...edits, model: after };
  }
  return null;
}

/** Whether every configuration `m` states is stated alike in `after`, by atom id: a centre's or a double bond's turned is none kept. */
function stereoKept(m: Model, after: Model, piece: ReadonlySet<number>): boolean {
  const [p, q] = [stereoOf(m), stereoOf(after)];
  for (const [id, c] of p.centres) {
    if (piece.has(id)) continue;
    const now = q.centres.get(id);
    if (!now) return false;
    // (the same centre: its neighbours in the same order, its sense the same - or one swap and the other sense)
    if (c.neighbours.length !== now.neighbours.length || c.neighbours.some((x) => !now.neighbours.includes(x))) return false;
    const odd = parity(c.neighbours.map((x) => now.neighbours.indexOf(x))) < 0;
    if ((odd ? -now.volume : now.volume) !== c.volume) return false;
  }
  return true;
}

/** The edits that lay `piece` where `to` puts it - its depth gone, the door's wedges on it - and move every other side along. */
function pieceEdits(
  m: Model,
  piece: ReadonlySet<number>,
  sides: readonly Side[],
  kept: Side,
  to: ReadonlyMap<number, P>,
  where: (id: number) => P,
  door: ReadonlyMap<number, Relayout["atoms"][number]>,
  patchOf: ReadonlyMap<number, Relayout["bonds"][number]>,
  laid: Relayout,
): { atoms: Relayout["atoms"]; bonds: Relayout["bonds"]; added: NonNullable<Relayout["added"]>; removed: number[] } {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const bound = new Set(sides.map((s) => s.inPiece));
  const atoms: Relayout["atoms"] = [];
  for (const id of piece) {
    const p = to.get(id);
    if (!p) continue;
    const a = at.get(id)!;
    const d = door.get(id)!;
    // (an atom bound to a side drawn with depth is that side's group as much as the piece's: its depth kept)
    const z = bound.has(id) && a.z != null ? { z: a.z } : {};
    atoms.push({ id, x: p.x, y: p.y, ...z, ...(d.stereoCentre === false ? { stereoCentre: false } : {}), ...(d.reads ? { reads: d.reads } : {}), ...(d.configurationOpen ? { configurationOpen: d.configurationOpen } : {}) });
  }
  for (const side of sides) {
    if (side === kept) continue;
    for (const id of side.atoms) {
      const a = at.get(id)!;
      const p = where(id);
      atoms.push({ id, x: p.x, y: p.y, ...(a.z != null ? { z: a.z } : {}), ...(a.stereoCentre != null ? { stereoCentre: a.stereoCentre } : {}), ...(a.reads ? { reads: a.reads } : {}) });
    }
  }
  // (the piece's bonds as the door draws them - a wedge where it draws one, plain where it draws none; a bond to a side wedged only at the
  //  piece's atom, a centre of the piece - a side's centre read from its depth as before)
  const bonds: Relayout["bonds"] = [];
  for (const b of m.bonds) {
    const inside = piece.has(b.a) && piece.has(b.b);
    const across = piece.has(b.a) !== piece.has(b.b);
    if (!inside && !across) continue;
    const p = patchOf.get(b.id);
    if (inside) {
      if (p) bonds.push(p);
      else if (b.stereo || b.narrow != null) bonds.push({ id: b.id, stereo: undefined, narrow: undefined });
    } else if (p && (p.stereo === "up" || p.stereo === "down" || p.stereo === "wavy") && p.narrow != null && piece.has(p.narrow)) bonds.push(p);
  }
  const added = (laid.added ?? []).flatMap((h) => {
    if (!piece.has(h.on) || !to.has(h.on)) return [];
    const e = door.get(h.on)!;
    const on = to.get(h.on)!;
    // (as its atom is turned and moved: the door's bond from it, turned as the piece is)
    const pivotTurn = turnOf(door, to, piece);
    const [dx, dy] = [h.x - e.x, h.y - e.y];
    return [{ ...h, x: on.x + pivotTurn.c * dx - pivotTurn.s * dy, y: on.y + pivotTurn.s * dx + pivotTurn.c * dy }];
  });
  const removed = (laid.removed ?? []).filter((id) => piece.has(id));
  return { atoms, bonds, added, removed };
}

/** The turn and scale the piece was put down with, as a cosine and a sine (scaled): read from two of its atoms. */
function turnOf(door: ReadonlyMap<number, Relayout["atoms"][number]>, to: ReadonlyMap<number, P>, piece: ReadonlySet<number>): { c: number; s: number } {
  const [a, b] = [...piece].filter((id) => to.has(id) && door.has(id));
  const [u, v] = [
    { x: door.get(b)!.x - door.get(a)!.x, y: door.get(b)!.y - door.get(a)!.y },
    { x: to.get(b)!.x - to.get(a)!.x, y: to.get(b)!.y - to.get(a)!.y },
  ];
  const k = Math.hypot(v.x, v.y) / Math.hypot(u.x, u.y);
  const t = Math.atan2(v.y, v.x) - Math.atan2(u.y, u.x);
  return { c: Math.cos(t) * k, s: Math.sin(t) * k };
}

/** `m` with the edits made: atoms moved - their depth and flags as the edits give them - bonds patched, removed atoms kept (added H's left out). */
function withEdits(m: Model, edits: { atoms: Relayout["atoms"]; bonds: Relayout["bonds"] }): Model {
  const to = new Map(edits.atoms.map((a) => [a.id, a]));
  const patch = new Map(edits.bonds.map((b) => [b.id, b]));
  const atoms = m.atoms.map((a): Atom => {
    const p = to.get(a.id);
    if (!p) return a;
    const { z: _z, stereoCentre: _c, reads: _r, ...rest } = a;
    return { ...rest, x: p.x, y: p.y, ...(p.z != null ? { z: p.z } : {}), ...(p.stereoCentre ? { stereoCentre: true } : {}), ...(p.reads ? { reads: p.reads } : {}) };
  });
  const bonds = m.bonds.map((b): Bond => {
    const p = patch.get(b.id);
    if (!p) return b;
    const { stereo: _s, narrow: _n, ...rest } = b;
    return { ...rest, ...(p.stereo ? { stereo: p.stereo } : {}), ...(p.narrow != null ? { narrow: p.narrow } : {}), ...("display" in p ? (p.display ? { display: p.display } : {}) : b.display ? { display: b.display } : {}) } as Bond;
  });
  return { ...m, atoms, bonds };
}

/**
 * *Draw flat* on the rings `rings` of the page `store` (those drawn with depth): each structure that keeps no other projection laid out flat
 * whole through the one door, as Clean-up's *Draw flat* lays it out; in each that keeps one, the rings laid flat beside it (`flatBeside`) -
 * all of it one step (store `relayout`), at true size as every layout is. What is said where it cannot be done, nothing moved; null where it
 * was. A structure edited while it was worked out stays as the chemist made it, the others go on (chem/meanwhile). Throws
 * `CleanUpSuperseded` where every one was, `CleanUpStopped` where `stop` ended (nothing moved,
 * nothing said): what is asked of the engine is let go of then.
 */
export async function drawnFlatOn(store: CleanUpPage, rings: readonly (readonly number[])[], stop?: AbortSignal): Promise<string | null> {
  const held = store.getState().model;
  const model = atTrueSize(held);
  const { whole, beside } = flatSplit(model, rings);
  const style = styleOf(store.getState().docStyle);
  const expanded = store.getState().justExpanded();
  // (each H something on the page refers to drawn again, the same atom, as Clean-up draws it: chem/cleanUp `hydrogensReferredTo`)
  // (and no group written that an arrow or an atom map on the page has atoms of)
  const { referred, tied } = tiesOf(store.getState());
  const firstFree = store.getState().nextId;
  const ids = freeIdsOf({ nextId: firstFree });
  const all = [...whole.map((atoms) => ({ ids: atoms, rings: null })), ...beside];
  const watched = watchStructures(store, all.map((s) => s.ids), stop);
  const { signal, over } = watched;
  /** The `k`th laid out: its changes, or what is said where it cannot be. */
  const laidFlat = async (k: number): Promise<LaidAnew | string> => {
    const { ids: atoms, rings: on } = all[k];
    const part = partOf(model, atoms);
    const from = { kind: "drawn", expanded, ids, referred, tied, signal: watched.signalOf(k) } as const;
    if (!on) return drawnAfresh(part, from, DRAWN_FLAT, style);
    // (every group drawn out to be laid out: no label is written on what is laid flat beside what stays as drawn, and one written there
    //  already stays as it is, moved with its atom - so nothing drawn out of a label goes on the page)
    const c = await drawnAfresh(part, from, { ...DRAWN_FLAT, labels: "drawnOut" }, style);
    if (c.labels.length) return FLAT_NOT_BESIDE;
    const made = flatBeside(part, on, c.change);
    return "refused" in made ? made.refused : { change: made, labels: [], drawnOut: [] };
  };
  const laid: (LaidAnew | null)[] = [];
  try {
    for (let k = 0; k < all.length; k++) {
      const one = await laidFlat(k).catch((e: unknown) => (watched.stands(k) ? Promise.reject(e) : null));
      if (typeof one === "string" && watched.stands(k)) return one;
      laid.push(typeof one === "string" ? null : one);
    }
    // (on the page between two of the chemist's steps, never into one: chem/meanwhile)
    await watched.free();
  } catch (e) {
    throw signal.aborted ? over() : e;
  } finally {
    watched.end();
  }
  if (signal.aborted) throw over();
  const still = laid.flatMap((l, k) => (l && watched.stands(k) ? [l] : []));
  const changes = still.map((l) => l.change);
  store.getState().relayout(
    laidOnFreeIds(
      {
        change: {
          atoms: changes.flatMap((c) => c.atoms),
          bonds: changes.flatMap((c) => c.bonds),
          added: changes.flatMap((c) => c.added ?? []),
          removed: changes.flatMap((c) => c.removed ?? []),
          eta: changes.flatMap((c) => c.eta ?? []),
          ...gapsOfAll(changes),
        },
        labels: still.flatMap((l) => l.labels),
        drawnOut: still.flatMap((l) => l.drawnOut),
        step: "draw flat",
      },
      firstFree,
      store.getState().nextId - firstFree,
    ),
  );
  return null;
}
