/**
 * A ring of nine whose three donors all hold one metal - 1,4,7-triazacyclononane's three N, 1,4,7-trithiacyclononane's three S - as a crown
 * on one side of it, seen from the side (docs/LAYOUT-2D.md, *A metal with six bonds*). The layout runs such a ring round the metal, as it does a porphyrin,
 * and the metal's other three ligands then stand across it; but the ring is too small to go round: it caps one face. Here the metal keeps
 * its three lines, 60 degrees apart, the ring's donors on three neighbouring spokes above and each of the others across from the donor it was
 * across from, below. Two of the ring's three bridges stand over the spokes they join; the third, between the outer two, crosses the bond to
 * the donor in the middle, and one of the two is drawn broken there (`crownBehind`).
 *
 * Pure.
 */
import type { Layout2D, LayoutInput } from "../../../../lib/layout/engine";
import { isMetal, perceive } from "../../../../lib/layout/perceive";
import { byStructure } from "../../../../lib/layout/ranks";
import * as ownMath from "../../../../lib/ownMath";
import { onto, reached } from "./shapesLaid";

type Pt = { x: number; y: number };
const RAD = Math.PI / 180;
const way = (r: number, deg: number): Pt => ({ x: r * ownMath.cos(deg * RAD), y: r * ownMath.sin(deg * RAD) });
/** How long the metal's bonds to the three donors are, in bonds: the most at which the bridge between the outer two still spans them with its own bonds one long. */
const SPOKE = 1.7;
/** The outer donors' height over the metal, and how far aside of it they are. */
const BESIDE = way(SPOKE, 30);
/** The ring from the metal, in order: the donor on the left, the two atoms to the one in the middle, that one; mirrored, the rest; the two of the bridge between the outer two, from the right. */
const CROWN: readonly Pt[] = (() => {
  // (a bridge of two over two spokes 60 degrees apart, every bond of the ring one long: its middle bond along the line of the donors)
  const up = Math.sqrt(1 - (SPOKE / 2 - 0.5) ** 2);
  const [mid, along, out] = [way(SPOKE * ownMath.cos(30 * RAD), 120), way(0.5, 30), way(up, 120)];
  const [a, b] = [-1, 1].map((s) => ({ x: mid.x + s * along.x + out.x, y: mid.y + s * along.y + out.y }));
  const e = { x: 0.5, y: BESIDE.y + Math.sqrt(1 - (BESIDE.x - 0.5) ** 2) };
  const mirror = (p: Pt) => ({ x: -p.x, y: p.y });
  return [mirror(BESIDE), a, b, way(SPOKE, 90), mirror(b), mirror(a), BESIDE, e, mirror(e)];
})();
/** Which way what each donor carries goes, in degrees: left, middle, right. */
const CARRIED = [200, 90, -20];

/** The rings of nine by which three donors of `m` each hold it, from one of them round: a ring's other six atoms carry nothing, and nothing else of its ligand holds `m`. */
function crownRings(near: readonly (readonly number[])[], m: number): number[][] {
  const rings: number[][] = [];
  for (const d of near[m]) {
    const unit = reached(near, d, new Set([m]));
    const donors = near[m].filter((v) => unit.has(v));
    if (donors.length !== 3 || donors[0] !== d) continue;
    const ring = [d];
    // (from donor to donor by two atoms of two bonds each)
    for (const want of [1, 2, 3]) {
      const from = ring[ring.length - 1];
      const step = near[from].flatMap((p) => (p === m || ring.includes(p) || near[p].length !== 2 ? [] : near[p].flatMap((q) => (q === from || near[q].length !== 2 ? [] : near[q].filter((e) => e !== p && (want < 3 ? donors.includes(e) && !ring.includes(e) : e === d)).map((e) => [p, q, e])))));
      if (!step.length) break;
      ring.push(...step[0]);
    }
    if (ring.length === 10) rings.push(ring.slice(0, 9));
  }
  return rings;
}

const neighbours = (input: LayoutInput): number[][] => {
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  return near;
};

/** `laid` with the ring of nine that caps `m` drawn as a crown over it and `m`'s other three ligands - or a second such ring, turned half round - below, or null where there is no such ring, the others are one ligand of another kind, or a ring is drawn in depth or with a configuration of its own. `drawn`, which donor of `m` is across from which in the chemist's drawing: kept; else as `laid` has them. */
export function crownOnMetal(input: LayoutInput, laid: Layout2D, m: number, drawn?: ReadonlyMap<number, number>): Layout2D | null {
  const near = neighbours(input);
  const rings = near[m].length === 6 && isMetal(input.atoms[m].el) ? crownRings(near, m) : [];
  const held = (a: number) => laid.depth[a] != null || laid.hydrogens.some((h) => h.on === a) || laid.wedges.some((w) => w.from === a && rings.some((r) => r.includes(a) && r.includes(w.to)));
  if (!rings.length || rings.flat().some(held)) return null;
  const others = (ring: readonly number[]) => near[m].filter((v) => !ring.includes(v));
  // (a chelate of two below it, a bipyridine: its donors on two neighbouring spokes, so one of them across from the donor in the middle)
  const pairs = rings.length > 1 ? [] : others(rings[0]).flatMap((v) => others(rings[0]).flatMap((o) => (v < o && reached(near, v, new Set([m])).has(o) ? [[v, o]] : [])));
  if (pairs.length > 1) return null;
  const pair = pairs[0] ?? [];
  const chelate = pair.length ? reached(near, pair[0], new Set([m])) : new Set<number>();
  // (one with rings turned out of the page, a diphosphine's phenyls, or with wedges of its own is turned about the metal, never over)
  const oneWay = [...chelate].some((a) => laid.depth[a] != null) || laid.wedges.some((w) => chelate.has(w.from));
  const angle = (v: number) => ownMath.atan2(laid.y[v] - laid.y[m], laid.x[v] - laid.x[m]);
  // (undrawn, each of the ring's three has one of the other three across: the way that is straightest over all, not the nearest of each, which two may share)
  const facing = new Map(drawn);
  if (!drawn && rings.length === 1) {
    const [a, b, c] = others(rings[0]);
    const ways = [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]].map((o) => ({ o, straight: o.reduce((t, v, i) => t + ownMath.cos(angle(v) - angle(rings[0][3 * i])), 0) }));
    const { o } = ways.reduce((p, q) => (q.straight < p.straight - 1e-9 ? q : p));
    o.forEach((v, i) => facing.set(rings[0][3 * i], v).set(v, rings[0][3 * i]));
  }
  const across = (d: number) => facing.get(d) ?? near[m].reduce((p, q) => (ownMath.cos(angle(q) - angle(d)) < ownMath.cos(angle(p) - angle(d)) ? q : p));
  if (rings.some((ring) => [0, 3, 6].some((i) => ring.includes(across(ring[i]))))) return null;
  // (which donor is in the middle and which way round the ring goes, by the structure alone: what is across from it, then what it is itself)
  const order = byStructure(perceive(input));
  const rank = (v: number) => near[m].filter((o) => order(o, v) < 0).length;
  const waysOf = (ring: readonly number[]) => [0, 3, 6].flatMap((k) => [1, -1].map((s) => ring.map((_, i) => ring[(k + s * i + 9) % 9])));
  const cost = (r: number[]) => [r[3], r[0], r[6]].flatMap((d) => [rank(across(d)), rank(d)]);
  const from = (a: number): Pt => ({ x: laid.x[a], y: laid.y[a] });
  const centre = from(m);
  const at = (p: Pt): Pt => ({ x: centre.x + p.x, y: centre.y + p.y });
  /** Where the chelate goes below the crown `r`: as wide as it is, its two donors as far out as they are apart, and the rest of it away from the metal; null where that would turn it over and it may not be. */
  const chelateBelow = (r: readonly number[]): ((p: Pt) => Pt) | null => {
    const [p, q] = pair.map(from);
    const [P, Q] = pair.map((d) => at(way(ownMath.hypot(p.x - q.x, p.y - q.y), [-30, -90, -150][[0, 3, 6].findIndex((i) => across(r[i]) === d)])));
    const far = (to: (a: Pt) => Pt) => [...chelate].reduce((t, a) => t + ownMath.hypot(to(from(a)).x - centre.x, to(from(a)).y - centre.y), 0);
    const [asIs, over] = [false, true].map((mirror) => onto(p, q, P, Q, mirror));
    return far(over) <= far(asIs) ? asIs : oneWay ? null : over;
  };
  const ways = rings.flatMap(waysOf).filter((r) => !pair.length || (pair.includes(across(r[3])) && !!chelateBelow(r)));
  if (!ways.length) return null;
  const chosen = ways.reduce((p, q) => {
    const [a, b] = [cost(p), cost(q)];
    const k = a.findIndex((c, i) => c !== b[i]);
    return k >= 0 && b[k] < a[k] ? q : p;
  });

  const x = [...laid.x];
  const y = [...laid.y];
  let hydrogens = laid.hydrogens;
  const put = (which: ReadonlySet<number>, to: (p: Pt) => Pt) => {
    for (const a of which) ({ x: x[a], y: y[a] } = to(from(a)));
    hydrogens = hydrogens.map((h) => (which.has(h.on) ? { ...h, at: to(h.at) } : h));
  };
  /** `r` as the crown, `turn`ed half round for one below. */
  const crowned = (r: readonly number[], turn: 1 | -1) => {
    const placed = r.map((_, i) => at({ x: turn * CROWN[i].x, y: turn * CROWN[i].y }));
    r.forEach((a, i) => ({ x: x[a], y: y[a] } = placed[i]));
    [0, 3, 6].forEach((i, k) => {
      const own = near[r[i]].filter((v) => v !== m && !r.includes(v));
      own.forEach((v, j) => {
        const to = way(turn, CARRIED[k] + (j - (own.length - 1) / 2) * 60);
        put(reached(near, v, new Set([r[i]])), onto(from(r[i]), from(v), placed[i], { x: placed[i].x + to.x, y: placed[i].y + to.y }, false));
      });
    });
  };
  crowned(chosen, 1);
  const below = rings.find((r) => !r.includes(chosen[0]));
  if (below) crowned(waysOf(below).find((r) => [0, 3, 6].every((i) => r[i] === across(chosen[i])))!, -1);
  else [0, 3, 6].forEach((i, k) => pair.includes(across(chosen[i])) || put(reached(near, across(chosen[i]), new Set([m])), onto(centre, from(across(chosen[i])), centre, at(way(1, [-30, -90, -150][k])), false)));
  if (pair.length) put(chelate, chelateBelow(chosen)!);
  return { ...laid, x, y, hydrogens };
}

/**
 * Of two crossing bonds of the layout's, `p` and `q`, the one behind where the one is the bond of a metal to a donor of the ring that caps it
 * and the other a bond of that ring, or null: by the metal's wedges (`wedges`), the ring's bridge is on the side the two donors it joins are on;
 * with none, the donor in the middle is before it, as on the form a stated arrangement is drawn in, its upper two bonds hashed.
 */
export function crownBehind(input: LayoutInput, wedges: readonly { from: number; to: number; stereo: string }[], p: number, q: number): number | null {
  const near = neighbours(input);
  for (const [k, l] of [[p, q], [q, p]]) {
    const { a, b } = input.bonds[k];
    const [m, d] = isMetal(input.atoms[a].el) ? [a, b] : [b, a];
    const ring = near[m].length === 6 && isMetal(input.atoms[m].el) ? crownRings(near, m).find((r) => r.includes(d)) : undefined;
    if (!ring || !ring.includes(input.bonds[l].a) || !ring.includes(input.bonds[l].b)) continue;
    const high = (v: number) => ({ up: 1, down: -1 })[wedges.find((w) => w.from === m && w.to === v)?.stereo ?? ""] ?? 0;
    const outer = [ring[0], ring[3], ring[6]].filter((v) => v !== d);
    return 2 * high(d) < high(outer[0]) + high(outer[1]) ? k : l;
  }
  return null;
}
