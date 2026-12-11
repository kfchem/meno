/**
 * A ring and the bridge across its inside (`acrossOf`), both on the lattice: the ring in an outline its class's search found
 * (`acrossOutlines`), every angle there as found; the bridge laid inside it as a chain, each bond a sixth of a turn from the last;
 * and room for the bridge and what it carries made by drawing a few of the ring's bonds longer, each straight on along its own
 * direction - never by bending the ring (`acrossStretched`).
 */
import { add, cross, dist, dot, insidePolygon, len, norm, rotate, scale, sub, type Point } from "./geometry";
import type { Molecule } from "./perceive";
import type { Across } from "./ringClasses";

/** Whether a chain's neighbours either side of its double bond `u`=`v` are to be cis, as given; null where nothing is given. */
type Cis = (x: number, u: number, v: number, y: number) => boolean | null;

/** A way of laying a ring and its bridge (`acrossStretched`). */
export type Stretched = {
  /** The places of the ring's atoms and the bridge's. */
  pos: Map<number, Point>;
  /** The ring's bonds drawn longer - bond i from the ring's atom i to the next - and by how much each, in bonds. */
  longer: { bond: number; by: number }[];
  /** What it costs besides how many bonds are drawn longer and by how much: how near it crowds, its bends and its double bonds. */
  cost: number;
};

/** A sixth of a turn: the lattice's angle between one bond and the next, seen as a turn. */
const SIXTH = Math.PI / 3;
/** How near, in bonds, two atoms not bonded may stand at least, and an atom to a bond not its own. */
const CLEAR = 1.2;
const OFF_BOND = 0.8;
/** How much longer a bond may be drawn, at most, in bonds; and the step room is made by. */
const LONGEST = 6;
const ROOM_STEP = 0.25;
/** How many of the ring's bonds may be drawn longer, at most. */
const MOST_LONGER = 4;
/** How many ways with the fewest bonds drawn longer are found before the search stops, the best of them kept. */
const WAYS_FOUND = 12;
/**
 * Where the bridge's two halves cannot meet on the lattice (the two rings it parts the ring into are odd): its three bends' least and
 * most angle. The three together miss 120 degrees by a sixth of a turn, so each by 20 degrees where they share it alike.
 */
const BEND_LEAST = (99 * Math.PI) / 180;
const BEND_MOST = (141 * Math.PI) / 180;
/** What a double bond of the bridge given cis or trans and drawn the other way round costs. */
const HELD = 1000;

/**
 * The ways of laying a ring in `shape` (its atoms in ring order, clockwise, each bond 1, the bridge's first end atom 0) and its bridge
 * across its inside, best first.
 *
 * - The bridge's two ends point into the ring - a corner pointing in, the bridge leaving along its bisector at 120 degrees to both
 *   ring bonds - or no way is found.
 * - The bridge is grown from both ends, each next bond a sixth of a turn either way, and met by one atom a bond from both halves. On
 *   the lattice, the halves meet at 120 degrees where the far half stands a lattice step off; where the two rings the bridge parts
 *   the ring into are odd, they cannot, and the meeting atom and its two neighbours bend instead, each 105 to 135 degrees.
 * - The far half and the far end stand where the meeting puts them: the ring's bonds on either side of the far end are drawn longer,
 *   each along its own direction, so that the ring closes onto it - on each side, one bond pointing that way, or two that sum to it.
 * - Then, where the bridge, a ring fused on it, a group on it, or a group of the ring pointing in comes nearer the ring than
 *   `CLEAR` (`OFF_BOND` to a bond), or outside it, room is made: two of the ring's bonds on one side of the bridge, pointing opposite
 *   ways, drawn longer by as much each, move the run of the ring between them away - by the least that clears it.
 * - Ways that draw the fewest bonds longer, then by the least in all, then that crowd least, bend least and keep the bridge's double
 *   bonds as given, first; no more than `MOST_LONGER` bonds longer, none by more than `LONGEST`.
 */
export function acrossStretched(mol: Molecule, across: Across, shape: readonly Point[], rings: readonly (readonly number[])[], cis: Cis): Stretched[] {
  const { ring, bridge } = across;
  const n = ring.length;
  const m = bridge.length - 1;
  const end = ring.indexOf(bridge[m]);
  if (m < 2 || end <= 0 || shape.length !== n) return [];
  const u = shape.map((p, i) => sub(shape[(i + 1) % n], p));
  const unit = u.map(norm);
  const inward = (k: number): Point => {
    const p = shape[k];
    return norm(scale(add(norm(sub(shape[(k - 1 + n) % n], p)), norm(sub(shape[(k + 1) % n], p))), -1));
  };
  // (each end a corner pointing in, at 120 degrees)
  for (const k of [0, end]) {
    const [p, q] = [shape[(k - 1 + n) % n], shape[(k + 1) % n]].map((r) => norm(sub(r, shape[k])));
    if (Math.abs(dot(p, q) + 0.5) > 0.02 || !insidePolygon(add(shape[k], scale(inward(k), 0.25)), shape)) return [];
  }
  const a = shape[0];
  const b = shape[end];
  const inRing = new Set(ring);
  const inBridge = new Set(bridge);
  const heavy = (x: number) => mol.el[x] !== "H";
  const groupsOf = (x: number) => mol.neighbours[x].filter((y) => heavy(y) && !inRing.has(y) && !inBridge.has(y));
  // (the ring's atoms other than the ends whose groups point into it, at a corner pointing in)
  const pointingIn = ring
    .map((_, k) => k)
    .filter((k) => k !== 0 && k !== end && groupsOf(ring[k]).length && insidePolygon(add(shape[k], scale(inward(k), 0.25)), shape));
  const small = rings.filter((r) => r.length < 9);

  // every chain of k atoms from `from`, its first bond along d, each next turned a sixth either way, no two not bonded within CLEAR
  type Half = { pts: Point[]; v: Point };
  const grown = (from: Point, d: Point, k: number): Half[] => {
    let halves: Half[] = [{ pts: [], v: d }];
    for (let j = 0; j < k; j++) {
      halves = halves.flatMap(({ pts, v }) =>
        (j === 0 ? [v] : [rotate(v, SIXTH), rotate(v, -SIXTH)]).flatMap((t) => {
          const p = add(pts.length ? pts[pts.length - 1] : from, t);
          const before = [from, ...pts].slice(0, -1);
          return before.every((q) => dist(q, p) >= CLEAR) ? [{ pts: [...pts, p], v: t }] : [];
        }),
      );
    }
    return halves;
  };
  const angle = (p: Point, o: Point, q: Point) => Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(p, o)), norm(sub(q, o))))));

  // the chains: the bridge's places, the far end's shift, and what its bends cost
  type Chain = { pts: Point[]; shift: Point; bends: number };
  const chains: Chain[] = [];
  const seen = new Set<string>();
  const keep = (pts: Point[], shift: Point, bends: number) => {
    for (let i = 0; i < pts.length; i++) for (let j = i + 2; j < pts.length; j++) if (dist(pts[i], pts[j]) < CLEAR) return;
    const k = pts.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(";");
    if (seen.has(k)) return;
    seen.add(k);
    chains.push({ pts, shift, bends });
  };
  const halvesOf = (bent: boolean) => {
    const out: { hA: Half; hB: Half; x: Point; y: Point }[] = [];
    for (let k1 = bent ? 1 : 0; k1 <= m - 2 - (bent ? 1 : 0); k1++) {
      const fromB = grown(b, inward(end), m - 2 - k1);
      for (const hA of grown(a, inward(0), k1))
        for (const hB of fromB) out.push({ hA, hB, x: hA.pts.length ? hA.pts[hA.pts.length - 1] : a, y: hB.pts.length ? hB.pts[hB.pts.length - 1] : b });
    }
    return out;
  };
  const chainOf = (hA: Half, hB: Half, apex: Point, shift: Point) => [a, ...hA.pts, apex, ...[...hB.pts].reverse().map((p) => add(p, shift)), add(b, shift)];
  for (const { hA, hB, x, y } of halvesOf(false)) {
    const ws1 = hA.pts.length ? [rotate(hA.v, SIXTH), rotate(hA.v, -SIXTH)] : [hA.v];
    const ws2 = hB.pts.length ? [rotate(hB.v, SIXTH), rotate(hB.v, -SIXTH)] : [hB.v];
    for (const w1 of ws1)
      for (const w2 of ws2) {
        // (120 degrees at the atom the halves meet at)
        if (Math.abs(dot(w1, w2) + 0.5) > 1e-6) continue;
        const apex = add(x, w1);
        const shift = sub(sub(apex, w2), y);
        if (len(shift) > 2 * LONGEST) continue;
        keep(chainOf(hA, hB, apex, shift), shift, 0);
      }
  }
  if (!chains.length) {
    // (the halves cannot meet on the lattice: the meeting atom and its two neighbours bend, the far end shifted along one of the ring's
    // bond directions on its near side - the least bend for each)
    const ways = [...new Map(unit.slice(0, end).map((w) => [`${w.x.toFixed(4)},${w.y.toFixed(4)}`, w])).values()];
    for (const { hA, hB, x, y } of halvesOf(true)) {
      const xPrev = hA.pts.length > 1 ? hA.pts[hA.pts.length - 2] : a;
      const yPrev = hB.pts.length > 1 ? hB.pts[hB.pts.length - 2] : b;
      for (const w of ways) {
        let best: { pts: Point[]; shift: Point; bends: number } | null = null;
        for (let s = 0; s <= LONGEST + 1e-9; s += 0.05) {
          const shift = scale(w, s);
          const y2 = add(y, shift);
          const yPrev2 = add(yPrev, shift);
          for (const apex of apexOf(x, y2)) {
            const t = [angle(xPrev, x, apex), angle(x, apex, y2), angle(apex, y2, yPrev2)];
            if (t.some((v) => v < BEND_LEAST || v > BEND_MOST)) continue;
            const bends = t.reduce((sum, v) => sum + ((v - (2 * Math.PI) / 3) * 3) ** 2, 0);
            if (!best || bends < best.bends - 1e-9) best = { pts: chainOf(hA, hB, apex, shift), shift, bends };
          }
        }
        if (best) keep(best.pts, best.shift, best.bends);
      }
    }
  }

  // the bonds on one side, from lo to hi, that sum to `target`: one pointing that way, or two
  const summing = (lo: number, hi: number, target: Point): Map<number, number>[] => {
    if (len(target) < 1e-6) return [new Map()];
    const out: Map<number, number>[] = [];
    const t = norm(target);
    for (let i = lo; i < hi; i++) if (dot(unit[i], t) > 1 - 1e-9) out.push(new Map([[i, len(target)]]));
    for (let i = lo; i < hi; i++)
      for (let j = i + 1; j < hi; j++) {
        const det = cross(unit[i], unit[j]);
        if (Math.abs(det) < 1e-6) continue;
        const [ei, ej] = [cross(target, unit[j]) / det, cross(unit[i], target) / det];
        if (ei > 1e-6 && ej > 1e-6 && ei <= LONGEST && ej <= LONGEST) out.push(new Map([[i, ei], [j, ej]]));
      }
    return out;
  };
  // the ring's places with some bonds longer
  const ringAt = (longer: Map<number, number>): Point[] => {
    const r: Point[] = [a];
    for (let k = 1; k < n; k++) r.push(add(add(r[k - 1], u[k - 1]), scale(unit[k - 1], longer.get(k - 1) ?? 0)));
    return r;
  };
  const sound = (r: Point[]) => {
    for (let i = 0; i < n; i++)
      for (let j = i + 2; j < n; j++) if ((i || j !== n - 1) && dist(r[i], r[j]) < CLEAR) return false;
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++) {
        const i2 = (i + 1) % n;
        if (k !== i && k !== i2 && offBond(r[k], r[i], r[i2]) < OFF_BOND) return false;
      }
    return true;
  };

  type Fault = { q: Point; ks: number[]; out?: boolean };
  const found: { longer: Map<number, number>; chain: Chain; r: Point[]; free: Point[] }[] = [];
  let fewest = MOST_LONGER + 1;
  const total = (l: Map<number, number>) => [...l.values()].reduce((s, v) => s + v, 0);
  // (shifts the far end least first, so the fewest bonds are found early)
  const tasks: { chain: Chain; base: Map<number, number>; free: Point[] }[] = [];
  for (const chain of chains) {
    const free = sitesOf(mol, bridge, chain.pts, small, groupsOf);
    if (!free) continue;
    for (const s1 of summing(0, end, chain.shift))
      for (const s2 of summing(end, n, scale(chain.shift, -1))) {
        const base = new Map([...s1, ...s2]);
        if (base.size <= MOST_LONGER) tasks.push({ chain, base, free: [...chain.pts.slice(1, -1), ...free] });
      }
  }
  tasks.sort((p, q) => p.base.size - q.base.size || total(p.base) - total(q.base));
  for (const { chain, base, free } of tasks) {
    if (base.size > fewest || (base.size === fewest && found.filter((f) => f.longer.size === fewest).length >= WAYS_FOUND)) break;
    const chainAtoms = m - 1;
    // (what is at fault: each a free place and the ring's atoms it is too near, or the ring's bond it is outside of - all of them, or
    // only whether there is one that `stop` takes)
    const faults = (r: Point[], stop?: (f: Fault) => boolean): Fault[] => {
      const out: Fault[] = [];
      const push = (f: Fault) => {
        if (!stop || stop(f)) out.push(f);
        return !!stop && out.length > 0;
      };
      for (let j = 0; j < free.length; j++) {
        const q = free[j];
        const first = j === 0;
        const last = j === chainAtoms - 1;
        if (!insidePolygon(q, r)) {
          // (the ring's bond nearest it, to move out past it)
          let near = 0;
          for (let i = 1; i < n; i++) if (offBond(q, r[i], r[(i + 1) % n]) < offBond(q, r[near], r[(near + 1) % n])) near = i;
          if (push({ q, ks: [near, (near + 1) % n], out: true })) return out;
          continue;
        }
        for (let k = 0; k < n; k++) {
          if ((first && k === 0) || (last && k === end)) continue;
          if (dist(q, r[k]) < CLEAR && push({ q, ks: [k] })) return out;
        }
        for (let i = 0; i < n; i++) {
          const i2 = (i + 1) % n;
          if ((first && (i === 0 || i2 === 0)) || (last && (i === end || i2 === end))) continue;
          if (offBond(q, r[i], r[i2]) < OFF_BOND && push({ q, ks: [i, i2] })) return out;
        }
      }
      for (const k of pointingIn) {
        const s = add(r[k], inward(k));
        for (const q of free) if (dist(s, q) < CLEAR && push({ q, ks: [k] })) return out;
      }
      return out;
    };
    // (room on each side of the bridge: where the ring's atoms on that side are at fault, two of its bonds there pointing opposite
    // ways, either side of every such atom, drawn longer by the least that clears them all - bare ones first)
    const r0 = ringAt(base);
    const fs0 = sound(r0) ? faults(r0) : null;
    const sideOf = (k: number) => (k > 0 && k < end ? 1 : k > end ? 2 : 0);
    let longer: Map<number, number> | null = fs0 && !fs0.some((f) => f.ks.some((k) => !sideOf(k))) ? new Map(base) : null;
    for (const side of [1, 2]) {
      if (!longer) break;
      const mine = (f: Fault) => f.ks.every((k) => sideOf(k) === side);
      const at = fs0!.filter(mine).flatMap((f) => f.ks);
      if (!at.length) continue;
      if (longer.size + 2 > Math.min(fewest, MOST_LONGER)) {
        longer = null;
        break;
      }
      const [lo, hi] = [Math.min(...at), Math.max(...at)];
      const [from, to] = side === 1 ? [0, end] : [end, n];
      let best: { i: number; j: number; by: number; groups: number } | null = null;
      for (let i = from; i < lo; i++)
        for (let j = hi; j < to; j++) {
          if (longer.has(i) || longer.has(j) || dot(unit[i], unit[j]) > -1 + 1e-9) continue;
          const groups = groupsOf(ring[i]).length + groupsOf(ring[i + 1]).length + groupsOf(ring[j]).length + groupsOf(ring[(j + 1) % n]).length;
          for (let by = ROOM_STEP; by <= LONGEST + 1e-9; by += ROOM_STEP) {
            if (best && (by > best.by + 1e-9 || (by > best.by - 1e-9 && groups >= best.groups))) break;
            const r = ringAt(new Map(longer).set(i, by).set(j, by));
            if (faults(r, mine).length) continue;
            best = { i, j, by, groups };
            break;
          }
        }
      if (best) longer.set(best.i, best.by).set(best.j, best.by);
      else longer = null;
    }
    if (longer && (longer.size > fewest || !sound(ringAt(longer)) || faults(ringAt(longer), () => true).length)) longer = null;
    if (!longer) continue;
    fewest = Math.min(fewest, longer.size);
    found.push({ longer, chain, r: ringAt(longer), free });
  }

  // the best first, each way once
  const crowding = (r: Point[], free: Point[]) => {
    let c = 0;
    for (const q of free) for (const p of r) c += Math.max(0, 1.75 - dist(p, q));
    return c;
  };
  const doubles = (pts: Point[]) => {
    let c = 0;
    for (let j = 1; j + 2 <= m; j++) {
      const wanted = cis(bridge[j - 1], bridge[j], bridge[j + 1], bridge[j + 2]);
      if (wanted == null) continue;
      const side = (p: Point) => Math.sign(cross(sub(pts[j + 1], pts[j]), sub(p, pts[j])));
      if ((side(pts[j - 1]) === side(pts[j + 2])) !== wanted) c += HELD;
    }
    return c;
  };
  const bare = (l: Map<number, number>) => [...l.keys()].reduce((s, i) => s + groupsOf(ring[i]).length + groupsOf(ring[(i + 1) % n]).length, 0);
  return found
    .filter((f) => f.longer.size === fewest)
    .map(({ longer, chain, r, free }) => ({
      longer,
      chain,
      r,
      cost: 2 * total(longer) + crowding(r, free) + chain.bends + doubles(chain.pts) + 0.5 * bare(longer),
    }))
    .sort((p, q) => p.cost - q.cost)
    .map(({ longer, chain, r, cost }) => {
      const pos = new Map<number, Point>(ring.map((x, k) => [x, r[k]]));
      bridge.forEach((x, j) => pos.set(x, chain.pts[j]));
      return { pos, longer: [...longer].sort((p, q) => p[0] - q[0]).map(([bond, by]) => ({ bond, by })), cost };
    });
}

/** How far a point stands from the bond p-q. */
function offBond(x: Point, p: Point, q: Point): number {
  const d = sub(q, p);
  const t = Math.max(0, Math.min(1, dot(sub(x, p), d) / (dot(d, d) || 1)));
  return dist(x, add(p, scale(d, t)));
}

/** The points a bond's length from both `p` and `q`. */
function apexOf(p: Point, q: Point): Point[] {
  const d = dist(p, q);
  if (d > 2 || d < 1e-9) return [];
  const mid = scale(add(p, q), 0.5);
  const h = Math.sqrt(Math.max(0, 1 - (d / 2) ** 2));
  const w = { x: -(q.y - p.y) / d, y: (q.x - p.x) / d };
  return [add(mid, scale(w, h)), add(mid, scale(w, -h))];
}

/**
 * Where what the bridge carries stands, laid as `chain` places its atoms: a ring fused on two of its atoms as its regular polygon,
 * on the side away from the bridge's atoms either side - which must both be on the other side, or null - and a ring fused on that as
 * its own, further out; a group on the bridge a bond out along its atom's bisector, and one on such a ring a bond out from its centre.
 */
function sitesOf(
  mol: Molecule,
  bridge: readonly number[],
  chain: readonly Point[],
  small: readonly (readonly number[])[],
  groupsOf: (x: number) => number[],
): Point[] | null {
  const m = bridge.length - 1;
  const at = new Map<number, Point>(bridge.map((x, j) => [x, chain[j]]));
  const sites: Point[] = [];
  const laid: { ring: readonly number[]; centre: Point }[] = [];
  // (a regular polygon of k atoms on p-q, turning toward `side` of it: +1 to the left)
  const polygon = (p: Point, q: Point, k: number, side: number): Point[] => {
    const pts = [p, q];
    let w = norm(sub(q, p));
    const turn = side * (Math.PI - (Math.PI * (k - 2)) / k);
    for (let i = 2; i < k; i++) {
      w = rotate(w, turn);
      pts.push(add(pts[pts.length - 1], w));
    }
    return pts;
  };
  // (a ring placed from two of its atoms already placed, next to each other in it: its other atoms in its order from the first to the second)
  const lay = (r: readonly number[], x: number, y: number, side: number) => {
    const k = r.length;
    const ix = r.indexOf(x);
    const step = r[(ix + 1) % k] === y ? 1 : -1;
    const order = Array.from({ length: k }, (_, i) => r[(ix + step * i + k) % k]);
    const pts = polygon(at.get(x)!, at.get(y)!, k, side);
    order.forEach((v, i) => {
      if (!at.has(v)) {
        at.set(v, pts[i]);
        sites.push(pts[i]);
      }
    });
    laid.push({ ring: r, centre: scale(pts.reduce((s, p) => add(s, p), { x: 0, y: 0 }), 1 / k) });
  };
  for (let j = 1; j + 1 < m; j++) {
    const fused = small.find((r) => r.includes(bridge[j]) && r.includes(bridge[j + 1]));
    if (!fused) continue;
    const [p, q] = [chain[j], chain[j + 1]];
    const sideOf = (x: Point) => Math.sign(cross(sub(q, p), sub(x, p)));
    if (sideOf(chain[j - 1]) !== sideOf(chain[j + 2])) return null;
    lay(fused, bridge[j], bridge[j + 1], -sideOf(chain[j - 1]));
  }
  // (rings fused on those, further out)
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of small) {
      if (laid.some((l) => l.ring === r)) continue;
      const shared = r.filter((x) => at.has(x));
      const from = laid.find((l) => shared.length === 2 && shared.every((x) => l.ring.includes(x)));
      if (!from) continue;
      const [x, y] = shared;
      const side = Math.sign(cross(sub(at.get(y)!, at.get(x)!), sub(from.centre, at.get(x)!)));
      lay(r, x, y, -side);
      grew = true;
    }
  }
  // (groups: on the bridge along the bisector, on a ring laid out from its centre)
  for (let j = 1; j < m; j++) {
    const x = bridge[j];
    if (!groupsOf(x).some((y) => !at.has(y))) continue;
    sites.push(add(chain[j], norm(scale(add(norm(sub(chain[j - 1], chain[j])), norm(sub(chain[j + 1], chain[j]))), -1))));
  }
  for (const l of laid)
    for (const x of l.ring) {
      if (bridge.includes(x) || !mol.neighbours[x].some((y) => mol.el[y] !== "H" && !at.has(y) && !small.some((r) => r.includes(y)))) continue;
      sites.push(add(at.get(x)!, norm(sub(at.get(x)!, l.centre))));
    }
  return sites;
}
