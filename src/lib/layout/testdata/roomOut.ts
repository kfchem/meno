import type { Layout2D } from "../engine";
import { segmentsCross } from "../geometry";
import { LABEL_ON_BOND } from "../metrics";
import { perceive, type LayoutInput } from "../perceive";

/** How far apart two bonds of a ring atom with an OH out may stand where the OH has room (docs/LAYOUT-2D.md, *Not opened past 150 degrees*, *An OH out of room*), in degrees. */
export const WITHIN = 150;

/** Where it has none: how far apart two of the atom's bonds may then stand at most, the shorter way round, in degrees. */
export const OUT_AT_MOST = 165;

/** And how near another bond of the atom its OH may then stand, in degrees. */
export const OUT_CLEAR_OF = 30;

/** How finely the places within `WITHIN` are tried: every tenth of a degree, and both ends. */
const STEP = 0.1;

/**
 * A ring atom's OH, by the drawing alone (`roomOut`): its O; how widely the atom's bonds stand apart as drawn (the widest pair, the
 * shorter way round) and how near the OH's bond stands to another of them, in degrees; whether all its bonds lie to one side of
 * it; how many places within `WITHIN` there are for the OH and which of them - by their direction, in degrees - leave it clear;
 * and whether it is clear where it is drawn.
 */
export type RoomOut = {
  o: number;
  widest: number;
  nearest: number;
  oneSide: boolean;
  places: number;
  clear: number[];
  clearAsDrawn: boolean;
};

const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;
// (the angle between two directions, the shorter way round, in degrees)
const apart = (s: number, t: number) => Math.abs(deg(Math.atan2(Math.sin(s - t), Math.cos(s - t))));
// (whether all the directions lie within half a turn: one gap between them wider than that)
const toOneSide = (ways: readonly number[]) => {
  const s = ways.map((w) => ((w % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((p, q) => p - q);
  return s.some((w, k) => (k + 1 < s.length ? s[k + 1] - w : s[0] + 2 * Math.PI - w) > Math.PI);
};
const toSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

/**
 * Ring atom `i`'s OH, where it has one (`RoomOut`): `i` with single bonds to three heavy atoms, two of them on a ring of eight or
 * fewer through it and the third an O with no other heavy neighbour and an H. The places within `WITHIN` are those of its bond
 * swung round `i` on the outside of its ring bonds, its length as drawn, with no two of `i`'s bonds more than `WITHIN` apart and
 * not all to one side. Clear is as the layout's measure has it (`layoutMetrics`): the O not on another atom (half a bond) nor
 * on a bond (`LABEL_ON_BOND`), no atom on the OH's bond (0.3 of a bond, a label 0.4), that bond crossing none, and the O's label
 * not crowding another's (under 0.8 of a bond) - the H's the drawing's wedges stand on drawn as atoms, as measured.
 */
export function roomOut(
  input: LayoutInput,
  out: Pick<Layout2D, "x" | "y" | "hydrogens">,
  i: number,
  rings: readonly (readonly number[])[] = perceive(input).rings,
): RoomOut | null {
  const heavy = (v: number) => input.atoms[v].el !== "H";
  const around = (v: number) => input.bonds.flatMap((b) => (b.a === v ? [b.b] : b.b === v ? [b.a] : []));
  const round = around(i).filter(heavy);
  if (round.length !== 3 || input.bonds.some((b) => (b.a === i || b.b === i) && b.order !== 1)) return null;
  const o = round.find((v) => input.atoms[v].el === "O" && around(v).filter(heavy).length === 1 && (input.atoms[v].hs ?? 0) > 0);
  if (o === undefined) return null;
  const [p, q] = round.filter((v) => v !== o);
  if (!rings.some((r) => r.length <= 8 && [i, p, q].every((v) => r.includes(v)))) return null;

  // (the drawing as measured: its atoms, the H's its wedges stand on among them, and its bonds; an atom with its own H drawn has
  // four bonds, not one group out)
  if (out.hydrogens.some((h) => h.on === i)) return null;
  const x = [...out.x];
  const y = [...out.y];
  const labelled = input.atoms.map((a) => (a.el !== "C" && a.el !== "*") || (a.charge ?? 0) !== 0);
  const edges: [number, number][] = input.bonds.map(({ a, b }) => [a, b]);
  for (const h of out.hydrogens) {
    x.push(h.at.x);
    y.push(h.at.y);
    labelled.push(true);
    edges.push([h.on, x.length - 1]);
  }
  const lengths = edges.map(([a, b]) => Math.hypot(x[a] - x[b], y[a] - y[b])).sort((s, t) => s - t);
  const L = lengths.length % 2 ? lengths[lengths.length >> 1] : (lengths[lengths.length / 2 - 1] + lengths[lengths.length / 2]) / 2;
  const r = Math.hypot(x[o] - x[i], y[o] - y[i]);

  const clearAt = (t: number) => {
    const [ox, oy] = [x[i] + r * Math.cos(t), y[i] + r * Math.sin(t)];
    for (let k = 0; k < x.length; k++) {
      if (k === i || k === o) continue;
      const d = Math.hypot(x[k] - ox, y[k] - oy);
      if (d < 0.5 * L || (labelled[k] && d < 0.8 * L)) return false;
      if (toSegment(x[k], y[k], x[i], y[i], ox, oy) < (labelled[k] ? LABEL_ON_BOND : 0.3) * L) return false;
    }
    for (const [a, b] of edges) {
      if (a === o || b === o) continue;
      if (toSegment(ox, oy, x[a], y[a], x[b], y[b]) < LABEL_ON_BOND * L) return false;
      if (a !== i && b !== i && segmentsCross({ x: x[i], y: y[i] }, { x: ox, y: oy }, { x: x[a], y: y[a] }, { x: x[b], y: y[b] })) return false;
    }
    return true;
  };

  // (the places on the outside of its ring bonds: from straight out, its ring bonds' outward bisector, either way, every STEP
  // while within, and the last place within found to the last bit by halving)
  const [wp, wq] = [p, q].map((v) => Math.atan2(y[v] - y[i], x[v] - x[i]));
  const outward = Math.atan2(-(Math.sin(wp) + Math.sin(wq)), -(Math.cos(wp) + Math.cos(wq)));
  const half = Math.PI - rad(apart(wp, wq)) / 2;
  const widestAt = (t: number) => Math.max(apart(t, wp), apart(t, wq), apart(wp, wq));
  const within = (t: number) => widestAt(t) <= WITHIN && !toOneSide([t, wp, wq]);
  const tried: number[] = [];
  if (within(outward)) {
    tried.push(outward);
    for (const side of [1, -1]) {
      let last = 0;
      for (let k = 1; rad(k * STEP) < half && within(outward + side * rad(k * STEP)); k++) tried.push(outward + side * (last = rad(k * STEP)));
      let [inn, past] = [last, Math.min(last + rad(STEP), half)];
      for (let n = 0; n < 60; n++) {
        const mid = (inn + past) / 2;
        if (within(outward + side * mid)) inn = mid;
        else past = mid;
      }
      if (inn > last) tried.push(outward + side * inn);
    }
  }

  const drawn = Math.atan2(y[o] - y[i], x[o] - x[i]);
  return {
    o,
    widest: widestAt(drawn),
    nearest: Math.min(apart(drawn, wp), apart(drawn, wq)),
    oneSide: toOneSide([drawn, wp, wq]),
    places: tried.length,
    clear: tried.filter(clearAt).map(deg),
    clearAsDrawn: clearAt(drawn),
  };
}

/**
 * Whether a ring atom's OH stands as it may (`roomOut`): its atom's bonds no more than `WITHIN` apart and not all to one side;
 * or, only where every place within that crowds it, clear where it is drawn, at least `OUT_CLEAR_OF` from each other bond of its
 * atom, no two of them more than `OUT_AT_MOST` apart, all to one side or not. The second stays only where no room within `WITHIN`
 * is made by moving the group in the way either (`roomWithin`), which the drawing alone does not show.
 */
export function standsAsItMay(c: RoomOut): boolean {
  if (c.widest <= WITHIN && !c.oneSide) return true;
  return outOfRoom(c);
}

/** Whether a ring atom's OH stands out of `WITHIN` as it may there (`standsAsItMay`): no room within, and clear as drawn. */
export function outOfRoom(c: RoomOut): boolean {
  return c.places > 0 && c.clear.length === 0 && c.clearAsDrawn && c.nearest >= OUT_CLEAR_OF && c.widest <= OUT_AT_MOST;
}
