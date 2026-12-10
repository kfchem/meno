/**
 * The rings at an atom, as drawing by hand asks of them (docs/EDITOR-2D.md,
 * *A small ring fused on a ring's bond* and *A bond where there is room*):
 *
 * - **A small ring fused on a ring's bond.** A bond led out of an atom of a
 *   ring snaps to the next corner of a regular three- or four-membered ring
 *   on one of the ring's bonds there, on the side away from that ring: the
 *   apex of the equilateral triangle on the bond (60 degrees from it), or
 *   the corner of the square (90 degrees). From a corner so placed, the
 *   next bond snaps on round the same small ring - to the square's next
 *   corner, or back onto the ring's other atom - so that the ring closes
 *   regular and outside, whatever the larger ring's size and however it is
 *   turned on the page (`smallRingCorners`).
 * - **A bond where there is room** out of an atom of a ring goes into the
 *   widest room the rings leave at the atom, on its bisector, as Clean-up
 *   places a ring atom's group: never into a ring while there is room
 *   outside them (`roomOutsideRings`).
 *
 * Pure geometry on the drawing's atoms and bonds: no store, no DOM.
 */
import type { Pt } from "./extendSnap";

type Atoms = readonly { id: number; x: number; y: number }[];
type Bonds = readonly { a: number; b: number }[];

/** The drawing as these rules read it: where each atom is, and what it is bonded to. */
export type RingGraph = {
  at: (id: number) => Pt | undefined;
  bonded: (id: number) => readonly number[];
};

/** The largest ring looked for through a bond: a ring larger than this is no ring to these rules. */
export const RING_MOST = 30;
/** How many atoms a search for a ring may visit before it gives up (a drawing of thousands of atoms is never walked whole). */
const VISIT_MOST = 2000;
/** The small rings fused by hand: three and four members. */
const SMALL = [3, 4] as const;

const graphs = new WeakMap<object, { bonds: object; graph: RingGraph }>();

/** The graph of a drawing's atoms and bonds, made once for each pair of arrays. */
export function ringGraph(atoms: Atoms, bonds: Bonds): RingGraph {
  const known = graphs.get(atoms);
  if (known && known.bonds === bonds) return known.graph;
  const byId = new Map<number, Pt>();
  for (const a of atoms) byId.set(a.id, a);
  const bonded = new Map<number, number[]>();
  for (const b of bonds) {
    (bonded.get(b.a) ?? bonded.set(b.a, []).get(b.a)!).push(b.b);
    (bonded.get(b.b) ?? bonded.set(b.b, []).get(b.b)!).push(b.a);
  }
  const graph: RingGraph = { at: (id) => byId.get(id), bonded: (id) => bonded.get(id) ?? [] };
  graphs.set(atoms, { bonds, graph });
  return graph;
}

/**
 * The smallest ring through the bond u-v: its atoms in order, u first and v last (the bond v-u closes it), or null where the bond is in no
 * ring of up to `most` atoms.
 */
export function ringThrough(g: RingGraph, u: number, v: number, most = RING_MOST): number[] | null {
  // (an atom with one bond ends a chain: no ring runs through it)
  if (g.bonded(u).length < 2 || g.bonded(v).length < 2) return null;
  const parent = new Map<number, number>([[u, u]]);
  let level = [u];
  for (let depth = 1; depth < most && level.length; depth++) {
    const next: number[] = [];
    for (const p of level) {
      for (const q of g.bonded(p)) {
        // (not along the bond itself)
        if ((p === u && q === v) || parent.has(q)) continue;
        parent.set(q, p);
        if (q === v) {
          const path = [v];
          for (let at = p; at !== u; at = parent.get(at)!) path.push(at);
          path.push(u);
          return path.reverse();
        }
        next.push(q);
      }
      if (parent.size > VISIT_MOST) return null;
    }
    level = next;
  }
  return null;
}

/** Twice the signed area of a polygon: positive where its corners run anticlockwise (y up). */
function signedArea(poly: readonly Pt[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    s += p.x * q.y - q.x * p.y;
  }
  return s;
}

/** Whether `p` lies inside a polygon (crossings of a ray). */
function inside(p: Pt, poly: readonly Pt[]): boolean {
  let within = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
  }
  return within;
}

type Ring = { ids: number[]; poly: Pt[] };

/** The smallest ring through each bond of atom `id` that is in one, each once. */
export function ringsAt(g: RingGraph, id: number): Ring[] {
  const rings: Ring[] = [];
  const seen = new Set<string>();
  for (const n of g.bonded(id)) {
    const ids = ringThrough(g, id, n);
    if (!ids) continue;
    const key = [...ids].sort((p, q) => p - q).join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    const poly = ids.map((i) => g.at(i));
    if (poly.every((p): p is Pt => !!p)) rings.push({ ids, poly });
  }
  return rings;
}

/**
 * The corners of the regular `n`-membered ring on the bond a-x, on the side `side` of the way from a to x (+1 left, -1 right), in order
 * round it: a, x, and then the new corners.
 */
export function regularOn(a: Pt, x: Pt, n: number, side: 1 | -1): Pt[] {
  const ux = x.x - a.x;
  const uy = x.y - a.y;
  const s = Math.hypot(ux, uy);
  const off = s / 2 / Math.tan(Math.PI / n);
  const c = { x: (a.x + x.x) / 2 - (side * uy * off) / s, y: (a.y + x.y) / 2 + (side * ux * off) / s };
  const rx = a.x - c.x;
  const ry = a.y - c.y;
  return Array.from({ length: n }, (_, k) => {
    const t = (side * 2 * Math.PI * k) / n;
    return { x: c.x + rx * Math.cos(t) - ry * Math.sin(t), y: c.y + rx * Math.sin(t) + ry * Math.cos(t) };
  });
}

/** A place a bond out of the tip may snap to: a corner of a small ring fused on a ring's bond, and the atom already there, if any. */
export type RingCorner = Pt & { atomId?: number };

/**
 * Where a bond led out of atom `tip` may snap, to draw a small ring fused on a ring's bond: for each bond of a ring at the tip - or, the tip
 * a corner already laid of such a small ring, at the ring's atom it was begun from - the regular three- and four-membered rings on that bond on the
 * side away from its ring, and of each, the corners next to the tip round it that it is not bonded to yet. A corner inside a ring, or
 * crowding an atom that is none of its ring's, is none.
 */
export function smallRingCorners(g: RingGraph, tip: number): RingCorner[] {
  const at = g.at(tip);
  if (!at) return [];
  const bondedToTip = new Set(g.bonded(tip));
  // (the tip's own ring bonds; and where the tip is in no ring, at the end of one or two bonds out of a ring's atom, that atom's - the tip
  //  may be a corner laid from it: a triangle's apex, or a square's second or third corner)
  const tipRings = ringsAt(g, tip);
  const from: { a: number; rings: Ring[] }[] = [{ a: tip, rings: tipRings }];
  if (!tipRings.length && g.bonded(tip).length === 1) {
    let prev = tip;
    let cur: number | undefined = g.bonded(tip)[0];
    for (let step = 0; cur != null && step < SMALL.length; step++) {
      const rings = ringsAt(g, cur);
      if (rings.length) {
        from.push({ a: cur, rings });
        break;
      }
      const onward: number[] = g.bonded(cur).filter((n) => n !== prev);
      prev = cur;
      cur = onward.length === 1 ? onward[0] : undefined;
    }
  }
  const corners: RingCorner[] = [];
  for (const { a, rings } of from) {
    const pa = g.at(a);
    if (!pa || !rings.length) continue;
    for (const ring of rings) {
      const k = ring.ids.indexOf(a);
      // (the ring's two bonds at a: to the atom before it round the ring and the one after)
      for (const x of [ring.ids[(k + 1) % ring.ids.length], ring.ids[(k - 1 + ring.ids.length) % ring.ids.length]]) {
        const px = g.at(x);
        if (!px) continue;
        // (a bond two rings share - a ring fused on it already - has no outside)
        if (rings.filter((r) => holdsBond(r, a, x)).length > 1) continue;
        const s = Math.hypot(px.x - pa.x, px.y - pa.y);
        if (s < 1e-9) continue;
        // (outside the ring: the side of a->x its corners do not lie on)
        const order = ring.ids[(k + 1) % ring.ids.length] === x ? 1 : -1;
        const side = (signedArea(ring.poly) * order > 0 ? -1 : 1) as 1 | -1;
        for (const n of SMALL) {
          const poly = regularOn(pa, px, n, side);
          const ids: (number | undefined)[] = [a, x];
          // which corner the tip is: a or x themselves, or a corner laid there before
          let i = tip === a ? 0 : tip === x ? 1 : -1;
          for (let j = 2; i < 0 && j < n; j++) if (Math.hypot(poly[j].x - at.x, poly[j].y - at.y) < 0.02 * s) i = j;
          if (i < 0) continue;
          ids[i] = tip;
          for (const j of [(i + 1) % n, (i - 1 + n) % n]) {
            const corner = poly[j];
            const there = ids[j] ?? atomAt(g, from, corner, 0.02 * s);
            if (there != null && bondedToTip.has(there)) continue;
            if (there == null && blocked(g, corner, s, [...rings, ...tipRings], poly, from)) continue;
            corners.push(there != null ? { x: corner.x, y: corner.y, atomId: there } : { x: corner.x, y: corner.y });
          }
        }
      }
    }
  }
  return corners;
}

/** Whether a ring has the bond a-x among its own. */
function holdsBond(r: Ring, a: number, x: number): boolean {
  const n = r.ids.length;
  return r.ids.some((id, k) => (id === a && r.ids[(k + 1) % n] === x) || (id === x && r.ids[(k + 1) % n] === a));
}

/** The atom at a point, among those near the atoms the corners were found from, or undefined. */
function atomAt(g: RingGraph, from: readonly { a: number }[], p: Pt, within: number): number | undefined {
  for (const { a } of from) {
    for (const id of [a, ...g.bonded(a), ...g.bonded(a).flatMap((n) => g.bonded(n))]) {
      const q = g.at(id);
      if (q && Math.hypot(q.x - p.x, q.y - p.y) < within) return id;
    }
  }
  return undefined;
}

/** Whether a free corner lies inside a ring, or crowds an atom near it that is none of its small ring's corners. */
function blocked(g: RingGraph, corner: Pt, s: number, rings: readonly Ring[], poly: readonly Pt[], from: readonly { a: number }[]): boolean {
  if (rings.some((r) => inside(corner, r.poly))) return true;
  const near = new Set<number>();
  for (const { a } of from) for (const id of [a, ...g.bonded(a)]) for (const m of [id, ...g.bonded(id)]) near.add(m);
  for (const id of near) {
    const q = g.at(id);
    if (!q || poly.some((c) => Math.hypot(c.x - q.x, c.y - q.y) < 0.02 * s)) continue;
    if (Math.hypot(q.x - corner.x, q.y - corner.y) < 0.5 * s) return true;
  }
  return false;
}

const TAU = 2 * Math.PI;
const norm = (t: number) => ((t % TAU) + TAU) % TAU;
const between = (p: number, q: number) => {
  const d = Math.abs(norm(p) - norm(q));
  return d > Math.PI ? TAU - d : d;
};

/**
 * The direction a bond out of atom `id` where there is room takes when the atom is in a ring: the bisector of the widest room between its
 * bonds that lies in none of its rings (a ring counted where its corner at the atom is convex: a macrocycle's corner turned in is room as
 * any), the room nearer `toward` on a tie. Null where the atom is in no ring, or every room at it lies in one.
 */
export function roomOutsideRings(g: RingGraph, id: number, toward?: Pt): number | null {
  const at = g.at(id);
  if (!at) return null;
  const rings = ringsAt(g, id).filter((r) => convexAt(r, id));
  if (!rings.length) return null;
  const angles = g
    .bonded(id)
    .map((n) => g.at(n))
    .filter((p): p is Pt => !!p && Math.hypot(p.x - at.x, p.y - at.y) > 1e-9)
    .map((p) => norm(Math.atan2(p.y - at.y, p.x - at.x)))
    .sort((p, q) => p - q);
  if (angles.length < 2) return null;
  const reach = Math.min(...g.bonded(id).map((n) => g.at(n)).filter((p): p is Pt => !!p).map((p) => Math.hypot(p.x - at.x, p.y - at.y))) * 0.3;
  const want = toward && Math.hypot(toward.x - at.x, toward.y - at.y) > 1e-9 ? Math.atan2(toward.y - at.y, toward.x - at.x) : null;
  let best: { mid: number; width: number } | null = null;
  for (let i = 0; i < angles.length; i++) {
    const start = angles[i];
    const width = norm(angles[(i + 1) % angles.length] - start) || TAU;
    const mid = norm(start + width / 2);
    const probe = { x: at.x + reach * Math.cos(mid), y: at.y + reach * Math.sin(mid) };
    if (rings.some((r) => inside(probe, r.poly))) continue;
    const wider = !best || width > best.width + 1e-6;
    const tie = !!best && Math.abs(width - best.width) <= 1e-6;
    if (wider || (tie && want != null && between(mid, want) < between(best!.mid, want))) best = { mid, width };
  }
  return best ? best.mid : null;
}

/** Whether a ring's corner at atom `id` is convex: the ring's inside spans less than half a turn there. */
function convexAt(r: Ring, id: number): boolean {
  const n = r.ids.length;
  const k = r.ids.indexOf(id);
  const p = r.poly[(k - 1 + n) % n];
  const a = r.poly[k];
  const q = r.poly[(k + 1) % n];
  // the turn at a, going round the ring in its own order, is the way the ring winds: a convex corner turns with it
  const turn = (a.x - p.x) * (q.y - a.y) - (a.y - p.y) * (q.x - a.x);
  return turn * signedArea(r.poly) > 0;
}
