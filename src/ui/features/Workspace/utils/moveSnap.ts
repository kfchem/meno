import { isMetal, METAL_BOND } from "../../../../lib/layout/perceive";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { insidePolygon } from "../../../../lib/layout/geometry";
import type { Model } from "../store";
import { readAs } from "../chem/drawing";
import { bondLengthFrom } from "./magnified";
import { DROP_REACH, SNAP_CLEAR } from "./dropMerge";

export type Point = { x: number; y: number };
export type MoveSnapResult = { px: number; py: number; center: Point | null };

const TAU = Math.PI * 2;
const STEP = Math.PI / 6; // 30°
const norm = (a: number) => ((a % TAU) + TAU) % TAU;

/**
 * Whether `at` is on another atom than the one moving - a place a drag must
 * not put it: dropped there, it would merge the two or all but (utils/dropMerge).
 * `clear` is how near, in bond lengths, counts as on.
 */
export function onAnotherAtom(model: Model, movingId: number, at: Point, L: number, clear: number = DROP_REACH): boolean {
  const reach = L * clear;
  return model.atoms.some((a) => a.id !== movingId && Math.hypot(at.x - a.x, at.y - a.y) <= reach);
}

/**
 * How far from its one neighbour an atom dragged is kept: one bond length
 * `L` - from a metal, as long as its bond is drawn, up to the length a
 * ligand's is laid at (`METAL_BOND`): a ligand pulled goes round its metal,
 * never drawn in toward it, onto the metal's own letters.
 */
export function reachAbout(model: Model, movingId: number, nb: { x: number; y: number; el: string; abbrev?: unknown }, L: number): number {
  const at = isMetal(readAs(nb)) && model.atoms.find((a) => a.id === movingId);
  return at ? Math.min(Math.max(Math.hypot(at.x - nb.x, at.y - nb.y), L), METAL_BOND * L) : L;
}

/** The rings each metal of a drawing is in, by its id, each as its atoms' ids: found once for the drawing's bonds, as a drag asks at every move. */
const metalRings = new WeakMap<Model["bonds"], Map<number, number[][]>>();

/** The chelate rings of the metal the atom moving is bonded to by its one bond, as they are drawn; none where that is no metal. */
function chelatesAbout(model: Model, movingId: number): Point[][] {
  const b = model.bonds.find((x) => x.a === movingId || x.b === movingId);
  const nb = b && model.atoms.find((a) => a.id === (b.a === movingId ? b.b : b.a));
  if (!nb || !isMetal(readAs(nb))) return [];
  let of = metalRings.get(model.bonds);
  if (!of) metalRings.set(model.bonds, (of = new Map()));
  let rings = of.get(nb.id);
  if (!rings) {
    const at = new Map(model.atoms.map((a, i) => [a.id, i]));
    const facts = factsOf({ atoms: model.atoms.map((a) => ({ el: readAs(a) })), bonds: model.bonds.flatMap((x) => (at.has(x.a) && at.has(x.b) ? [{ a: at.get(x.a)!, b: at.get(x.b)!, order: x.order }] : [])) });
    rings = facts.ringsAt[at.get(nb.id)!].map((k) => facts.rings[k].map((i) => model.atoms[i].id));
    of.set(nb.id, rings);
  }
  const pos = new Map(model.atoms.map((a) => [a.id, a]));
  return rings.map((r) => r.flatMap((id) => pos.get(id) ?? []));
}

/**
 * The angle (a multiple of 30 degrees) an atom with one bond snaps to about
 * its neighbour `nb`, `reach` from it: the one nearest the pointer's
 * direction where no atom stands, or that nearest one where every place is
 * taken. About a metal, none inside a chelate's ring, between its two
 * donors, where there is another.
 */
export function snapAngleAbout(model: Model, movingId: number, nb: Point, pointer: Point, L: number, reach: number = L): number {
  const at = Math.atan2(pointer.y - nb.y, pointer.x - nb.x) / STEP;
  const near = Math.round(at);
  // (the nearest first, then outwards alternately: the side the pointer is on first)
  const side = at >= near ? 1 : -1;
  const chelates = chelatesAbout(model, movingId);
  // (the places clear of every atom first, then those not on one; and inside a chelate last of all: a porphyrin's metal has no other)
  for (const within of chelates.length ? [false, true] : [true]) {
    for (const clear of [SNAP_CLEAR, DROP_REACH]) {
      for (let k = 0; k <= 12; k++) {
        const turn = k === 0 ? 0 : (k % 2 ? side : -side) * Math.ceil(k / 2);
        const ang = (near + turn) * STEP;
        const at = { x: nb.x + reach * Math.cos(ang), y: nb.y + reach * Math.sin(ang) };
        if (!within && chelates.some((ring) => insidePolygon(at, ring))) continue;
        if (!onAnotherAtom(model, movingId, at, L, clear)) return ang;
      }
    }
  }
  return near * STEP;
}

/**
 * The pairs of the atom's neighbours (indices into `nbrIds`, "i|j", i < j)
 * that close a three-, four- or five-membered ring with it: the two bonded
 * (`both`: either side of them is regular), or joined through one other atom
 * or two (`away`: the middle of those, the regular place being on the side
 * of the two neighbours away from it).
 */
function smallRingPairs(model: Model, movingId: number, nbrIds: readonly number[]): Map<string, { both: boolean; away: Point[] }> {
  const around = new Map<number, Set<number>>();
  for (const b of model.bonds) {
    if (!around.has(b.a)) around.set(b.a, new Set());
    if (!around.has(b.b)) around.set(b.b, new Set());
    around.get(b.a)!.add(b.b);
    around.get(b.b)!.add(b.a);
  }
  const pos = new Map(model.atoms.map((a) => [a.id, a]));
  const none = new Set<number>();
  const pairs = new Map<string, { both: boolean; away: Point[] }>();
  for (let i = 0; i < nbrIds.length; i++) {
    for (let j = i + 1; j < nbrIds.length; j++) {
      const u = nbrIds[i];
      const v = nbrIds[j];
      const nu = around.get(u) ?? none;
      const nv = around.get(v) ?? none;
      const both = nu.has(v);
      const away: Point[] = [];
      for (const x of nu) {
        if (x === movingId || x === v) continue;
        const px = pos.get(x);
        if (!px) continue;
        // (a four-membered ring: u - x - v)
        if (nv.has(x)) away.push({ x: px.x, y: px.y });
        // (a five-membered ring: u - x - y - v)
        for (const y of around.get(x) ?? none) {
          if (y === movingId || y === u || y === v || !nv.has(y)) continue;
          const py = pos.get(y);
          if (py) away.push({ x: (px.x + py.x) / 2, y: (px.y + py.y) / 2 });
        }
      }
      if (both || away.length > 0) pairs.set(`${i}|${j}`, { both, away });
    }
  }
  return pairs;
}

export function computeMoveSnap(
  model: Model,
  movingId: number,
  pointer: Point
): MoveSnapResult {
  const L = bondLengthFrom(model.atoms, movingId);
  const moving = model.atoms.find((a) => a.id === movingId);
  if (!moving) return { px: pointer.x, py: pointer.y, center: null };
  // neighbors
  const nbrIds: number[] = [];
  for (const b of model.bonds) {
    if (b.a === movingId) nbrIds.push(b.b);
    else if (b.b === movingId) nbrIds.push(b.a);
  }
  const deg = nbrIds.length;
  if (deg <= 0) {
    return { px: pointer.x, py: pointer.y, center: null };
  }
  if (deg === 1) {
    const nb = model.atoms.find((a) => a.id === nbrIds[0]);
    if (!nb) return { px: pointer.x, py: pointer.y, center: null };
    const reach = reachAbout(model, movingId, nb, L);
    const snap = snapAngleAbout(model, movingId, nb, pointer, L, reach);
    return {
      px: nb.x + reach * Math.cos(snap),
      py: nb.y + reach * Math.sin(snap),
      center: { x: nb.x, y: nb.y },
    };
  }
  // deg >= 2
  const { places: usable, hub } = snapPlaces(model, movingId, nbrIds, pointer, L);
  // pick nearest to pointer
  let best: SnapPlace | null = null;
  let bestD = Infinity;
  for (const cd of usable) {
    const d = Math.hypot(cd.px - pointer.x, cd.py - pointer.y);
    if (d < bestD) {
      bestD = d;
      best = cd;
    }
  }
  if (best)
    return { px: best.px, py: best.py, center: { x: best.cx, y: best.cy } };
  // fallback: simple centroid snap
  const ang = Math.atan2(pointer.y - hub.y, pointer.x - hub.x);
  const snap = Math.round(ang / STEP) * STEP;
  return {
    px: hub.x + L * Math.cos(snap),
    py: hub.y + L * Math.sin(snap),
    center: { x: hub.x, y: hub.y },
  };
}

/** A place an atom dragged may snap to (`snapPlaces`): where it goes, and the centre its preview springs about. */
export type SnapPlace = { px: number; py: number; cx: number; cy: number };

/**
 * The places an atom with two bonds or more, those to `nbrIds`, snaps to as it is dragged toward `pointer` - `computeMoveSnap` takes the
 * one nearest the pointer: one bond length `L` from the middle of its neighbours on the drawing's steps, the bisectors of the gaps between
 * them, the places 120 degrees from two of them, and in a three-, four- or five-membered ring only the places where that ring is regular;
 * none on another atom where there are others, and those with a bond of length `L` or two bonds alike where there are such. `hub`: the
 * middle of its neighbours.
 */
export function snapPlaces(model: Model, movingId: number, nbrIds: readonly number[], pointer: Point, L: number): { places: SnapPlace[]; hub: Point } {
  const deg = nbrIds.length;
  // hub = centroid
  let hubX = 0,
    hubY = 0,
    kcnt = 0;
  const nbrPos: { x: number; y: number }[] = [];
  const nbrFound: number[] = [];
  const nbrAngles: number[] = [];
  for (const id of nbrIds) {
    const na = model.atoms.find((a) => a.id === id);
    if (!na) continue;
    hubX += na.x;
    hubY += na.y;
    kcnt++;
    nbrPos.push({ x: na.x, y: na.y });
    nbrFound.push(id);
  }
  const smallRing = smallRingPairs(model, movingId, nbrFound);
  if (kcnt > 0) {
    hubX /= kcnt;
    hubY /= kcnt;
  }
  type Cand = {
    cx: number;
    cy: number;
    r: number;
    ang: number;
    px: number;
    py: number;
  };
  const posKey = (x: number, y: number) =>
    `${(Math.round(x * 1000) / 1000).toFixed(3)}|${(
      Math.round(y * 1000) / 1000
    ).toFixed(3)}`;
  const cset = new Set<string>();
  const cands: Cand[] = [];
  const pushCandPos = (cx: number, cy: number, r: number, angVal: number) => {
    const a = norm(angVal);
    const px = cx + r * Math.cos(a);
    const py = cy + r * Math.sin(a);
    const key = posKey(px, py);
    if (!cset.has(key)) {
      cset.add(key);
      cands.push({ cx, cy, r, ang: a, px, py });
    }
  };
  const angPtrHub = Math.atan2(pointer.y - hubY, pointer.x - hubX);
  // (an atom of a three- or four-membered ring: only the places where those rings are regular, below - never a strained one)
  if (smallRing.size === 0) {
    // 30° grid around pointer direction
    for (let kk = -6; kk <= 6; kk++)
      pushCandPos(hubX, hubY, L, Math.round(angPtrHub / STEP + kk) * STEP);
    // 15° phase-shifted grid
    const half = STEP * 0.5;
    for (let kk = -6; kk <= 6; kk++)
      pushCandPos(
        hubX,
        hubY,
        L,
        Math.round((angPtrHub + half) / STEP + kk) * STEP - half
      );
    // bisectors of neighbor gaps
    for (const na of nbrPos) nbrAngles.push(Math.atan2(na.y - hubY, na.x - hubX));
    const sorted = [...nbrAngles].sort((a, b) => norm(a) - norm(b));
    for (let i = 0; i < sorted.length; i++) {
      const a0 = sorted[i];
      const a1 = sorted[(i + 1) % sorted.length];
      let d = norm(a1) - norm(a0);
      if (d <= 0) d += TAU;
      const mid = norm(a0 + d / 2);
      pushCandPos(hubX, hubY, L, Math.round(mid / STEP) * STEP);
    }
    // uniform sectors based on (deg+1)-gon
    const sector = TAU / (deg + 1);
    for (let kk = -deg - 2; kk <= deg + 2; kk++)
      pushCandPos(hubX, hubY, L, Math.round(angPtrHub / sector + kk) * sector);
    // offsets from neighbors by exterior angles
    const exts = [120, 90, 72, 60, 45, 30].map((d) => (d * Math.PI) / 180);
    for (const a of sorted) {
      for (const ex of exts) {
        pushCandPos(hubX, hubY, L, a + ex);
        pushCandPos(hubX, hubY, L, a - ex);
      }
    }
  }
  // 120° circle loci from neighbor pairs
  if (smallRing.size === 0 && nbrPos.length >= 2) {
    const wrapPiArc = (t: number) => {
      let v = (t + Math.PI) % (2 * Math.PI);
      if (v < 0) v += 2 * Math.PI;
      return v - Math.PI;
    };
    for (let i = 0; i < nbrPos.length; i++) {
      for (let j = i + 1; j < nbrPos.length; j++) {
        const U = nbrPos[i];
        const V = nbrPos[j];
        const mx = (U.x + V.x) * 0.5;
        const my = (U.y + V.y) * 0.5;
        const dx2 = V.x - U.x;
        const dy2 = V.y - U.y;
        const c2 = Math.hypot(dx2, dy2);
        if (c2 <= 1e-6) continue;
        const R2 = c2 / Math.sqrt(3);
        const h2 = c2 / (2 * Math.sqrt(3));
        const ux2 = -dy2 / c2;
        const uy2 = dx2 / c2;
        const centers2 = [
          { x: mx + ux2 * h2, y: my + uy2 * h2 },
          { x: mx - ux2 * h2, y: my - uy2 * h2 },
        ];
        for (const C of centers2) {
          const aU = Math.atan2(U.y - C.y, U.x - C.x);
          const aV = Math.atan2(V.y - C.y, V.x - C.x);
          const dUV = wrapPiArc(aV - aU);
          const steps2 = Math.max(
            4,
            Math.round(Math.abs(dUV) / (Math.PI / 12))
          );
          for (let k = 0; k <= steps2; k++) {
            const t = k / steps2;
            const angC = aU + dUV * t;
            pushCandPos(C.x, C.y, R2, angC);
          }
        }
      }
    }
  }
  // the places one bond length from both of two neighbours that close a three-, four- or five-membered ring with the atom - a
  // three-membered ring's equilateral place on either side, a four- or five-membered ring's corner on the side away from the ring
  // (the other side dents it) - about one of them, at one bond length, as the preview springs to them
  for (let i = 0; i < nbrPos.length; i++) {
    for (let j = i + 1; j < nbrPos.length; j++) {
      const ring = smallRing.get(`${i}|${j}`);
      if (!ring) continue;
      const U = nbrPos[i];
      const V = nbrPos[j];
      const c = Math.hypot(V.x - U.x, V.y - U.y);
      if (c <= 1e-6 || c > 2 * L) continue;
      const toV = Math.atan2(V.y - U.y, V.x - U.x);
      const apex = Math.acos(Math.min(1, c / (2 * L)));
      if (ring.both) {
        pushCandPos(U.x, U.y, L, toV + apex);
        pushCandPos(U.x, U.y, L, toV - apex);
      }
      // ((toV + apex) lies to the left of U -> V: the side whose normal is (-dy, dx))
      const mx = (U.x + V.x) / 2;
      const my = (U.y + V.y) / 2;
      for (const G of ring.away) {
        const left = -(V.y - U.y) * (G.x - mx) + (V.x - U.x) * (G.y - my) > 0;
        pushCandPos(U.x, U.y, L, left ? toV - apex : toV + apex);
      }
    }
  }
  // (an atom of two such rings, a spiro or fused one: the places regular for all of them, where there are any)
  if (smallRing.size > 1) {
    const ringTol = Math.max(1e-4, L * 0.01);
    const regularForAll = cands.filter((cd) =>
      [...smallRing.keys()].every((key) => {
        const [i, j] = key.split("|").map(Number);
        return [nbrPos[i], nbrPos[j]].every((n) => Math.abs(Math.hypot(cd.px - n.x, cd.py - n.y) - L) <= ringTol);
      })
    );
    if (regularForAll.length > 0) cands.splice(0, cands.length, ...regularForAll);
  }
  // no place on another atom, or all but: dropped there, the drag would merge the two (the places clear of every atom first)
  for (const clear of [SNAP_CLEAR, DROP_REACH]) {
    const free = cands.filter((cd) => !onAnotherAtom(model, movingId, { x: cd.px, y: cd.py }, L, clear));
    if (free.length > 0) {
      cands.splice(0, cands.length, ...free);
      break;
    }
  }
  // optional filter: length parity to neighbors
  const TOL = Math.max(1e-4, L * 0.01);
  const filtered: Cand[] = [];
  for (const cd of cands) {
    const distances: number[] = [];
    for (const np of nbrPos)
      distances.push(Math.hypot(cd.px - np.x, cd.py - np.y));
    const okA = distances.some((d) => Math.abs(d - L) <= TOL);
    let okB = false;
    for (let i = 0; i < distances.length && !okB; i++) {
      for (let j = i + 1; j < distances.length; j++) {
        if (Math.abs(distances[i] - distances[j]) <= TOL) okB = true;
      }
    }
    if (okA || okB) filtered.push(cd);
  }
  const usable = filtered.length > 0 ? filtered : cands;
  return { places: usable.map((cd) => ({ px: cd.px, py: cd.py, cx: cd.cx, cy: cd.cy })), hub: { x: hubX, y: hubY } };
}

/**
 * How far, in bond lengths, from where the pointer's way would put a dragged bond a place regular at both its ends still takes it, before
 * a nearer place regular at one end: a ring's bond pulled a little slides back into the ring. A chosen value: a little more than half the
 * way to the next place an end of a ring's bond snaps to (two 15-degree halves of a step, 0.52 bond lengths apart).
 */
export const BOTH_ENDS_REACH = 0.35;
/** How far, in bond lengths, a place of the drawing's on the one axis Shift keeps a dragged bond on takes it, before it follows the pointer along the axis. A chosen value: half the 0.52 bond lengths between two places an end snaps to. */
export const AXIS_REACH = 0.25;
/** Two places of a dragged bond within this many bond lengths are one: as `computeMoveSnap`'s bonds of one length. */
const SAME = 0.01;

/** The way a drag goes, kept across or up and down - the way it has gone most - while Shift is held. */
export function onOneAxis(way: Point, shift: boolean): Point {
  if (!shift) return way;
  return Math.abs(way.x) >= Math.abs(way.y) ? { x: way.x, y: 0 } : { x: 0, y: way.y };
}

/** Where a bond dragged goes (`bondMoveSnap`): the shift its two atoms go by, and whether that is the pointer's own way (`follows`) rather than a place of the drawing's. */
export type BondMoveSnap = { shift: Point; follows: boolean };

/**
 * The way a bond `a` to `b` held from one side only - a ring's bond, or a cis chain's, with no other bond at either end going the other way -
 * is pulled straight out (docs/EDITOR-2D.md, *A bond dragged*): across the bond, to the side none of its ends' other bonds goes to. Neither
 * end can follow round its neighbour that way, for the neighbours lie behind it. None where an end has no other bond (it goes round as an
 * atom does), where the other bonds go to both sides - a zigzag chain's bond, one two rings share, an end bearing a bond out of the ring -
 * or where they all lie along the bond.
 */
export function heldFromOneSide(model: Model, a: { id: number; x: number; y: number }, b: { id: number; x: number; y: number }, L: number): Point | null {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len <= SAME * L) return null;
  // (the left of a -> b: a quarter turn anticlockwise from it)
  const n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  let left = false;
  let right = false;
  for (const [end, far] of [
    [a, b.id],
    [b, a.id],
  ] as const) {
    let held = false;
    for (const bd of model.bonds) {
      const other = bd.a === end.id && bd.b !== far ? bd.b : bd.b === end.id && bd.a !== far ? bd.a : null;
      const o = other == null ? undefined : model.atoms.find((x) => x.id === other);
      if (!o) continue;
      held = true;
      // (a bond along the bond, as far as a hair, goes to neither side)
      const side = (o.x - end.x) * n.x + (o.y - end.y) * n.y;
      if (side > SAME * L) left = true;
      else if (side < -SAME * L) right = true;
    }
    if (!held) return null;
  }
  if (left === right) return null;
  return left ? { x: -n.x, y: -n.y } : n;
}

/**
 * The shifts that put `end`, one end of a dragged bond, where it snaps to as if it were dragged alone toward where the pointer's `way` takes
 * it, the bond's other end `far` left out of its neighbours: about its one other neighbour at one bond length `L` on the drawing's 30-degree
 * steps, or among two or more as an atom with those bonds snaps (`snapPlaces`). None where it has no other bond.
 */
function endShifts(model: Model, end: { id: number; x: number; y: number }, far: number, way: Point, L: number): Point[] {
  const nbrIds: number[] = [];
  for (const b of model.bonds) {
    if (b.a === end.id && b.b !== far) nbrIds.push(b.b);
    else if (b.b === end.id && b.a !== far) nbrIds.push(b.a);
  }
  if (!nbrIds.length) return [];
  if (nbrIds.length === 1) {
    const nb = model.atoms.find((a) => a.id === nbrIds[0]);
    if (!nb) return [];
    return Array.from({ length: 12 }, (_, k) => ({ x: nb.x + L * Math.cos(k * STEP) - end.x, y: nb.y + L * Math.sin(k * STEP) - end.y }));
  }
  const without: Model = { atoms: model.atoms.filter((a) => a.id !== far), bonds: model.bonds.filter((b) => b.a !== far && b.b !== far) };
  return snapPlaces(without, end.id, nbrIds, { x: end.x + way.x, y: end.y + way.y }, L).places.map((p) => ({ x: p.px - end.x, y: p.py - end.y }));
}

/**
 * Where a bond dragged by itself goes (docs/EDITOR-2D.md, *A bond dragged*), the pointer gone `way` from where it took the bond: the shift
 * both its atoms go by, so that the bond keeps its length and its direction and the bonds to its neighbours stretch and turn.
 * - Each end asks where it would snap to, dragged alone with the other end left out of its neighbours (`endShifts`); the bond takes the
 *   place nearest the pointer's way of all those - one end's other bonds at the drawing's lengths and angles - and a place where both ends
 *   are so, a ring's bond back in its ring, where there is one within `BOTH_ENDS_REACH`.
 * - A bond held from one side only - a ring's bond, a cis chain's (`heldFromOneSide`) - has places of its own on the other side too, out
 *   of its ring: straight out from where it is, every bond length (`L`, `2L`, ...), the bonds to its neighbours stretched alike where the
 *   ring is regular - a benzene's then on the drawing's 15-degree half steps, a square's at right angles.
 * - Never an end on another atom: the places clear of every atom first, then those not on one (as an atom's: `SNAP_CLEAR`, `DROP_REACH`);
 *   none left, it stays where it is.
 * - `shift` (Shift held): kept across or up and down, the way it has gone most (`onOneAxis`) - to a place of the drawing's on that line
 *   within `AXIS_REACH` (or `BOTH_ENDS_REACH`, regular at both ends), else along it as the pointer goes, up against an atom in its way.
 * - `free` (a pause, or the key that holds the guides off): the pointer's own way, as an atom freed - unless that puts an end on an atom,
 *   where it keeps to the places. A bond with no other bond at either end - a whole structure - goes the pointer's way, up against an
 *   atom in its way.
 */
export function bondMoveSnap(model: Model, bondId: number, way: Point, how: { free: boolean; shift: boolean }): BondMoveSnap {
  const stay: BondMoveSnap = { shift: { x: 0, y: 0 }, follows: false };
  const bond = model.bonds.find((b) => b.id === bondId);
  const A = bond && model.atoms.find((a) => a.id === bond.a);
  const B = bond && model.atoms.find((a) => a.id === bond.b);
  if (!bond || !A || !B) return stay;
  const L = bondLengthFrom(model.atoms, A.id);
  const goal = onOneAxis(way, how.shift);
  // (the atoms an end could come near: those about the bond, as far as its places reach - every place is within a few bond lengths of it -
  //  and as far again as the pointer has gone)
  const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  const reach = 5 * L + Math.hypot(goal.x, goal.y);
  const others = model.atoms.filter((o) => o.id !== A.id && o.id !== B.id && Math.hypot(o.x - mid.x, o.y - mid.y) <= reach);
  const clearAt = (s: Point, clear: number) =>
    !others.some((o) => Math.hypot(A.x + s.x - o.x, A.y + s.y - o.y) <= clear * L || Math.hypot(B.x + s.x - o.x, B.y + s.y - o.y) <= clear * L);
  // (where it is, as reckoned from a neighbour: where it is - not a hair from it, which a drop would make a step of)
  const exact = (s: Point) => (Math.hypot(s.x, s.y) <= 1e-9 * L ? { x: 0, y: 0 } : s);
  const fromA = endShifts(model, A, B.id, way, L).map(exact);
  const fromB = endShifts(model, B, A.id, way, L).map(exact);
  const same = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y) <= SAME * L;
  // (each place once, and whether it is regular at both ends)
  const places = [
    ...fromA.map((s) => ({ ...s, both: fromB.some((t) => same(s, t)) })),
    ...fromB.filter((s) => !fromA.some((t) => same(s, t))).map((s) => ({ ...s, both: false })),
  ];
  // (a bond held from one side only, pulled out to the other - a ring's bond out of its ring: no end can follow round its neighbour that
  //  way, so the bond has places of its own there, straight out every bond length, as far as the pointer has gone)
  const out = heldFromOneSide(model, A, B, L);
  if (out) {
    const steps = Math.max(1, Math.ceil(Math.hypot(way.x, way.y) / L));
    for (let k = 1; k <= steps; k++) {
      const s = { x: k * L * out.x, y: k * L * out.y };
      if (!places.some((p) => same(p, s))) places.push({ ...s, both: false });
    }
  }
  // (as far along the pointer's way as it goes with no end on an atom: up against the one in its way)
  const upTo = (to: Point): BondMoveSnap => {
    const n = Math.min(200, Math.ceil(Math.hypot(to.x, to.y) / (0.05 * L)));
    for (let k = n; k > 0; k--) {
      const s = { x: (to.x * k) / n, y: (to.y * k) / n };
      if (clearAt(s, DROP_REACH)) return { shift: s, follows: true };
    }
    return stay;
  };
  if (how.free || !places.length) {
    if (clearAt(goal, DROP_REACH)) return { shift: goal, follows: true };
    if (!places.length) return upTo(goal);
  }
  let usable: typeof places = [];
  for (const clear of [SNAP_CLEAR, DROP_REACH]) {
    usable = places.filter((s) => clearAt(s, clear));
    if (usable.length) break;
  }
  const nearest = <T extends Point>(list: readonly T[], to: Point, within = Infinity): T | null => {
    let best: T | null = null;
    let bestD = within;
    for (const s of list) {
      const d = Math.hypot(s.x - to.x, s.y - to.y);
      if (d <= bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  };
  const at = (s: Point | null): BondMoveSnap | null => (s ? { shift: { x: s.x, y: s.y }, follows: false } : null);
  if (how.shift) {
    const across = Math.abs(way.x) >= Math.abs(way.y);
    const along = usable.filter((s) => Math.abs(across ? s.y : s.x) <= SAME * L);
    const onAxis =
      at(nearest(along.filter((s) => s.both), goal, BOTH_ENDS_REACH * L)) ?? at(nearest(along, goal, AXIS_REACH * L));
    if (onAxis) return onAxis;
    return upTo(goal);
  }
  return at(nearest(usable.filter((s) => s.both), way, BOTH_ENDS_REACH * L)) ?? at(nearest(usable, way)) ?? stay;
}
