import type { Model } from "../store";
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
 * The angle (a multiple of 30 degrees) an atom with one bond snaps to about
 * its neighbour `nb`: the one nearest the pointer's direction where no atom
 * stands, or that nearest one where every place is taken.
 */
export function snapAngleAbout(model: Model, movingId: number, nb: Point, pointer: Point, L: number): number {
  const at = Math.atan2(pointer.y - nb.y, pointer.x - nb.x) / STEP;
  const near = Math.round(at);
  // (the nearest first, then outwards alternately: the side the pointer is on first)
  const side = at >= near ? 1 : -1;
  // (the places clear of every atom first, then those not on one)
  for (const clear of [SNAP_CLEAR, DROP_REACH]) {
    for (let k = 0; k <= 12; k++) {
      const turn = k === 0 ? 0 : (k % 2 ? side : -side) * Math.ceil(k / 2);
      const ang = (near + turn) * STEP;
      if (!onAnotherAtom(model, movingId, { x: nb.x + L * Math.cos(ang), y: nb.y + L * Math.sin(ang) }, L, clear)) return ang;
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
    const snap = snapAngleAbout(model, movingId, nb, pointer, L);
    return {
      px: nb.x + L * Math.cos(snap),
      py: nb.y + L * Math.sin(snap),
      center: { x: nb.x, y: nb.y },
    };
  }
  // deg >= 2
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
  // pick nearest to pointer
  let best: Cand | null = null;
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
  const ang = Math.atan2(pointer.y - hubY, pointer.x - hubX);
  const snap = Math.round(ang / STEP) * STEP;
  return {
    px: hubX + L * Math.cos(snap),
    py: hubY + L * Math.sin(snap),
    center: { x: hubX, y: hubY },
  };
}
