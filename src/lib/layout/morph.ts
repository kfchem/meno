/**
 * One drawing becoming another (docs/WORKSPACE.md, *Stacks of drawings*):
 * which atom of one is which of the other, and how the one is turned to lie
 * on the other - what a stack of records lines up by as it is opened, and
 * what its records move by as one is let go of and the next comes. Two
 * drawings of one constitution are matched atom for atom (scaffold.ts
 * `coreMatches`); analogues on the largest core they share (`commonAtoms`),
 * where it is most of them: of those as large, the one the fewest bonds
 * break and form by (`changesOf`), then the one that moves its atoms least,
 * as of the ways a symmetric structure matches. Two that share too little
 * are not matched.
 */
import { bareGraph, coreMatches, graphText } from "./scaffold";
import { alikeFar, coreGrown } from "./coreGrown";
import type { LayoutInput } from "./perceive";
import * as ownMath from "../ownMath";

/** An atom of a drawing as a match reads it: its element and charge, the label it is drawn with where it is one (a group), and where it stands. */
export type MatchAtom = { el: string; charge?: number; label?: string; x: number; y: number };
/** A bond of a drawing as a match reads it: its atoms, by their places in the drawing's list, and its order. */
export type MatchBond = { a: number; b: number; order: number };
export type MatchDrawing = { atoms: readonly MatchAtom[]; bonds: readonly MatchBond[] };

/** The most atoms a drawing may have and still be matched: past it, a stack's records go over without moving. */
export const MATCH_MOST_ATOMS = 300;
/** The most ways a symmetric structure is matched that are looked at for the one that moves its atoms least. */
export const MATCH_MOST_WAYS = 240;

type Point = { x: number; y: number };

/** A rigid fit of points onto others: turned by `cos`/`sin` about the middle of the first, mirrored first where `mirror` is -1, and moved so that middle lies on the second's; `off`, the sum of the squared distances left. */
export type Fit = { mirror: 1 | -1; cos: number; sin: number; from: Point; to: Point; off: number };

const input = (d: MatchDrawing): LayoutInput => ({ atoms: d.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) })), bonds: d.bonds });

/**
 * The fit of points `p` onto points `q`, pair for pair (least squares - Kabsch's, in the plane, as `laidOnto`): turned only,
 * or mirrored too where `mirror` allows it and that fits better.
 */
export function fitOnto(p: readonly Point[], q: readonly Point[], mirror = false): Fit {
  const n = p.length;
  const mid = (v: readonly Point[]) => ({ x: v.reduce((s, a) => s + a.x, 0) / Math.max(1, n), y: v.reduce((s, a) => s + a.y, 0) / Math.max(1, n) });
  const from = mid(p);
  const to = mid(q);
  const fit = (m: 1 | -1): Fit => {
    let c = 0;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const u = m * (p[i].x - from.x);
      const v = p[i].y - from.y;
      const X = q[i].x - to.x;
      const Y = q[i].y - to.y;
      c += u * X + v * Y;
      s += u * Y - v * X;
    }
    const t = ownMath.atan2(s, c);
    const [cos, sin] = [ownMath.cos(t), ownMath.sin(t)];
    let off = 0;
    for (let i = 0; i < n; i++) {
      const u = m * (p[i].x - from.x);
      const v = p[i].y - from.y;
      off += ownMath.sq(cos * u - sin * v - (q[i].x - to.x)) + ownMath.sq(sin * u + cos * v - (q[i].y - to.y));
    }
    return { mirror: m, cos, sin, from, to, off };
  };
  const plain = fit(1);
  if (!mirror) return plain;
  const flipped = fit(-1);
  return flipped.off < plain.off - 1e-9 ? flipped : plain;
}

/** Where a fit takes a point. */
export function fitted(f: Fit, a: Point): Point {
  const u = f.mirror * (a.x - f.from.x);
  const v = a.y - f.from.y;
  return { x: f.to.x + f.cos * u - f.sin * v, y: f.to.y + f.sin * u + f.cos * v };
}

/**
 * Which atom of `from` each atom of `to` is, where the two are one constitution - the same atoms, elements, charges and
 * labels, bonded alike (each bond in its aromatic form, so two Kekulé structures are one) - of the ways it matches (a
 * symmetric structure's, at most `MATCH_MOST_WAYS`) the one that moves its atoms least, their middles laid on each
 * other: so a ring turns the least it can.
 * Null where they are not one constitution, or either has more than `MATCH_MOST_ATOMS` atoms.
 */
export function sameAtoms(from: MatchDrawing, to: MatchDrawing): number[] | null {
  const n = from.atoms.length;
  // (shortcuts only - the search below finds no way for these either: a different count of atoms or bonds, or another graph)
  if (!n || n !== to.atoms.length || n > MATCH_MOST_ATOMS || from.bonds.length !== to.bonds.length) return null;
  const a = input(from);
  const b = input(to);
  const all = [...Array(n).keys()];
  if (graphText(bareGraph(a, all)) !== graphText(bareGraph(b, all))) return null;
  // (each way `to` is found in `from`: for each atom of `to`, its atom in `from` - the same element; its charge and label
  //  too, within the search, so a symmetric structure's ways kept are all ways that match those)
  const alike = (i: number, j: number) => (to.atoms[i].charge ?? 0) === (from.atoms[j].charge ?? 0) && (to.atoms[i].label ?? "") === (from.atoms[j].label ?? "");
  const ways = coreMatches(b, a, MATCH_MOST_WAYS, alike);
  // (how far its atoms go, their middles laid on each other but not turned: of a ring's ways, the one turned least - every
  //  way pairs all the atoms, so laying the middles on each other changes every way's sum alike; it is done for clarity)
  const mid = (v: readonly Point[]) => ({ x: v.reduce((s, p) => s + p.x, 0) / n, y: v.reduce((s, p) => s + p.y, 0) / n });
  const p = mid(to.atoms);
  const q = mid(from.atoms);
  let best: number[] | null = null;
  let least = Infinity;
  for (const w of ways) {
    let off = 0;
    for (let i = 0; i < n; i++) off += ownMath.sq(to.atoms[i].x - p.x - (from.atoms[w[i]].x - q.x)) + ownMath.sq(to.atoms[i].y - p.y - (from.atoms[w[i]].y - q.y));
    if (off < least - 1e-9) {
      least = off;
      best = w;
    }
  }
  return best;
}

/**
 * Where atom `i` of a drawing coming in stands at `t` (0 to 1) of its going over from another's places: at 0 on the place
 * it is matched to (`was`), at 1 on its own (`now`), between them turned as one - by the fit of the one onto the other,
 * the shorter way round, never mirrored - and moved, with what the turn leaves of each atom's way taken in a straight
 * line. `f` is the fit of `now` onto `was` (`fitOnto`, not mirrored).
 */
export function morphAt(f: Fit, was: Point, now: Point, t: number): Point {
  const angle = ownMath.atan2(f.sin, f.cos) * (1 - t);
  const [cos, sin] = [ownMath.cos(angle), ownMath.sin(angle)];
  const u = now.x - f.from.x;
  const v = now.y - f.from.y;
  const turned = fitted(f, now);
  const left = { x: was.x - turned.x, y: was.y - turned.y };
  const mid = { x: f.from.x + (f.to.x - f.from.x) * (1 - t), y: f.from.y + (f.to.y - f.from.y) * (1 - t) };
  return { x: mid.x + cos * u - sin * v + left.x * (1 - t), y: mid.y + sin * u + cos * v + left.y * (1 - t) };
}

/** The most atoms other than hydrogens a drawing may have for its common core with another to be looked for on the thread the drawing runs on; and in a worker, where one of so many takes half a second. */
export const CORE_MOST_ATOMS = 120;
export const CORE_MOST_ATOMS_OFF = 500;
/** How much of the smaller drawing - its atoms other than hydrogens - a common core must hold for the two to be gone over by it. */
export const CORE_LEAST_SHARE = 0.6;
/** The most steps a search for a common core takes, unless told otherwise: the largest found by then is taken. */
export const CORE_MOST_STEPS = 20000;

/** For how many steps of the search one core is grown before it, by how far the two drawings are alike about each atom - so none where it has few, as for a file of many records -, and how many of the largest are grown again by how they then lie. */
const GROWN_EACH = 1000;
const GROWN_AGAIN = 8;

/** A drawing's bonds in their aromatic form, by atom pair, and each atom's neighbours; hydrogens left out. */
function heavyGraph(d: MatchDrawing) {
  const g = bareGraph(input(d), [...d.atoms.keys()]);
  const order = new Map<number, number>();
  const near: number[][] = d.atoms.map(() => []);
  const bonds: { a: number; b: number }[] = [];
  for (const b of g.bonds) {
    if (d.atoms[b.a].el === "H" || d.atoms[b.b].el === "H") continue;
    order.set(b.a * d.atoms.length + b.b, b.order);
    order.set(b.b * d.atoms.length + b.a, b.order);
    near[b.a].push(b.b);
    near[b.b].push(b.a);
    bonds.push(b);
  }
  return { bond: (p: number, q: number) => order.get(p * d.atoms.length + q), near, bonds };
}

/**
 * What a match changes, the first number first: the bonds broken and made; the hydrogens its atoms lose and gain; by how much else what is
 * bonded to its atoms differs; and how strong the bonds broken and made are.
 */
export type Changes = readonly [bonds: number, hydrogens: number, about: number, strong: number];

/** Which of two matches changes less: below 0, the first. */
export const lessChanged = (a: Changes, b: Changes): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3];

/**
 * What a match of two drawings changes (`of`: which atom of `from` each atom of `to` is, -1 for none). The bonds broken and made are those
 * of the one, with an atom both have, that the other has not between the same two atoms. A hydrogen is told by the bonds an atom has
 * without it, so a diene keeps the CH2 of its ends where a dienophile adds to it. What else is about an atom: the elements it is bonded
 * to, and by what order. And of the bonds broken and made, one between two carbons is stronger than another, the more so at an atom of a
 * double bond or of an aromatic ring: such a bond parts last. Hydrogens drawn are left out.
 */
export function changesOf(from: MatchDrawing, to: MatchDrawing): (of: readonly number[]) => Changes {
  const [A, B] = [heavyGraph(to), heavyGraph(from)];
  // (each atom's bonds: how many of each element and order, and what they add up to as they are drawn)
  const around = (d: MatchDrawing, g: typeof A) => {
    const all = g.near.map((near, i) => {
      const kinds = new Map<string, number>();
      for (const k of near) {
        const kind = `${d.atoms[k].el} ${g.bond(i, k)}`;
        kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
      }
      return { kinds, sum: 0, single: true };
    });
    for (const b of d.bonds) {
      if (d.atoms[b.a].el === "H" || d.atoms[b.b].el === "H") continue;
      for (const i of [b.a, b.b]) {
        all[i].sum += b.order;
        if (b.order > 1) all[i].single = false;
      }
    }
    return all;
  };
  const [inA, inB] = [around(to, A), around(from, B)];
  return (of) => {
    const back = new Array<number>(from.atoms.length).fill(-1);
    let [bonds, hydrogens, about, strong] = [0, 0, 0, 0];
    of.forEach((j, i) => {
      if (j < 0) return;
      back[j] = i;
      if (to.atoms[i].el === "H") return;
      const [p, q] = [inA[i], inB[j]];
      for (const [kind, n] of p.kinds) about += Math.abs(n - (q.kinds.get(kind) ?? 0));
      for (const [kind, n] of q.kinds) if (!p.kinds.has(kind)) about += n;
      hydrogens += Math.abs(p.sum - q.sum);
    });
    const count = (d: MatchDrawing, mine: typeof A, its: typeof inA, theirs: typeof A, map: readonly number[]) => {
      for (const b of mine.bonds) {
        const [p, q] = [map[b.a], map[b.b]];
        if ((p < 0 && q < 0) || (p >= 0 && q >= 0 && theirs.bond(p, q) !== undefined)) continue;
        bonds++;
        if (d.atoms[b.a].el === "C" && d.atoms[b.b].el === "C") strong += its[b.a].single && its[b.b].single ? 1 : 2;
      }
    };
    count(to, A, inA, B, of);
    count(from, B, inB, A, back);
    return [bonds, hydrogens, about, strong];
  };
}

/**
 * The largest cores two drawings share of those grown from their pairs of atoms alike the farthest (./coreGrown), each pair not in one
 * grown before; and these again, laid on each other as the first has them, so that a ring that lies as well either way about lies as it
 * is drawn.
 */
function coresGrown(from: MatchDrawing, to: MatchDrawing, A: ReturnType<typeof heavyGraph>, B: ReturnType<typeof heavyGraph>, most: number, taken?: ReadonlySet<number>): number[][] {
  if (!most) return [];
  const kind = (a: MatchAtom) => (a.el === "H" ? null : `${a.el} ${a.charge ?? 0} ${a.label ?? ""}`);
  const alike = alikeFar(A, B, to.atoms.map((a, i) => (taken?.has(i) ? null : kind(a))), from.atoms.map(kind));
  const had = new Set<number>();
  let out: number[][] = [];
  let tried = 0;
  for (const [i, j] of alike.pairs) {
    if (had.has(i * from.atoms.length + j)) continue;
    if (tried++ >= most) break;
    const w = coreGrown(A, B, alike, [i, j]);
    w.forEach((k, l) => k >= 0 && had.add(l * from.atoms.length + k));
    const more = out.length ? sizeOf(w) - sizeOf(out[0]) : 1;
    if (more > 0) out = [w];
    else if (!more) out.push(w);
  }
  for (const w of out.slice(0, GROWN_AGAIN)) {
    const pairs = w.flatMap((j, i) => (j >= 0 ? [[i, j] as const] : []));
    const f = fitOnto(
      pairs.map(([i]) => to.atoms[i]),
      pairs.map(([, j]) => from.atoms[j]),
    );
    const at = to.atoms.map((a) => fitted(f, a));
    const off = (i: number, j: number) => ownMath.sq(at[i].x - from.atoms[j].x) + ownMath.sq(at[i].y - from.atoms[j].y);
    // (from the pair that lies nearest of those alike the farthest)
    const seed = pairs.reduce((x, y) => ((alike.far(...y) - alike.far(...x) || off(...x) - off(...y)) > 0 ? y : x));
    const again = coreGrown(A, B, alike, seed, off);
    if (sizeOf(again) === sizeOf(w)) out.push(again);
    else if (sizeOf(again) > sizeOf(w)) out = [again];
  }
  return out;
}

/**
 * Which atom of `from` each atom of `to` is, where the two share a core - analogues, a group changed or added - or -1 for
 * an atom outside it. The core is the largest part the two have in common found within `steps` steps, or at once by how far
 * around them their atoms are alike (`coresGrown`: in a large molecule, whose ways to begin are too many to try; searched as
 * McGregor's backtracking does, from each pair of atoms alike, one atom at a time along the bonds, a branch given up as
 * soon as it cannot outgrow the largest found): connected; its atoms alike - element, charge and label - and every bond
 * between them in one bonded alike in the other (each in its aromatic form), and no bond in one where the other has none.
 * Hydrogens drawn are never in it. Of the cores as large, and the ways each lies, the one that changes least (`change`: of the core
 * alone, or of the match it is taken on to); of those alike in that, the one that moves its atoms least, as `sameAtoms`.
 * Null where the core holds less than `CORE_LEAST_SHARE` of the smaller drawing's atoms, fewer than two, or either has
 * more than `most` atoms (`CORE_MOST_ATOMS`).
 */
export function commonAtoms(from: MatchDrawing, to: MatchDrawing, steps = CORE_MOST_STEPS, change: (of: readonly number[]) => Changes = changesOf(from, to), most = CORE_MOST_ATOMS): number[] | null {
  const [ha, hb] = [heavyOf(to), heavyOf(from)];
  const ways = coreWays(from, to, { steps, most, least: Math.max(2, Math.ceil(CORE_LEAST_SHARE * Math.min(ha.length, hb.length))) });
  if (!ways.length) return null;
  // (of the ways the core lies, those that change least; of these: the one that lies best on the other, turned onto it, with what is outside it nearest what
  //  is outside the other's - so a group on one side of a ring goes to the group on that side - and of those alike, the
  //  one that moves its atoms least, their middles laid on each other, as a ring turns the least it can)
  const n = sizeOf(ways[0]);
  const outside = (w: readonly number[]) => {
    const taken = new Set(w);
    return hb.filter((j) => !taken.has(j));
  };
  const changes = ways.map(change);
  const leastChanged = changes.reduce((a, b) => (lessChanged(b, a) < 0 ? b : a));
  const those = ways.filter((_, k) => lessChanged(changes[k], leastChanged) === 0);
  let pick = those[0];
  let fewest = [Infinity, Infinity];
  for (const w of those) {
    const pairs = w.flatMap((j, i) => (j >= 0 ? [[i, j] as const] : []));
    if (pairs.length !== n) continue;
    const f = fitOnto(
      pairs.map(([i]) => to.atoms[i]),
      pairs.map(([, j]) => from.atoms[j]),
    );
    const theirs = outside(w);
    let lies = f.off;
    for (const i of ha) {
      if (w[i] >= 0 || !theirs.length) continue;
      const p = fitted(f, to.atoms[i]);
      lies += Math.min(...theirs.map((j) => ownMath.sq(from.atoms[j].x - p.x) + ownMath.sq(from.atoms[j].y - p.y)));
    }
    const p = { x: pairs.reduce((s, [i]) => s + to.atoms[i].x, 0) / n, y: pairs.reduce((s, [i]) => s + to.atoms[i].y, 0) / n };
    const q = { x: pairs.reduce((s, [, j]) => s + from.atoms[j].x, 0) / n, y: pairs.reduce((s, [, j]) => s + from.atoms[j].y, 0) / n };
    let off = 0;
    for (const [i, j] of pairs) off += ownMath.sq(to.atoms[i].x - p.x - (from.atoms[j].x - q.x)) + ownMath.sq(to.atoms[i].y - p.y - (from.atoms[j].y - q.y));
    if (lies < fewest[0] - 1e-6 || (lies < fewest[0] + 1e-6 && off < fewest[1] - 1e-9)) {
      fewest = [Math.min(lies, fewest[0]), off];
      pick = w;
    }
  }
  return pick;
}

/** The atoms of a drawing other than hydrogens, by their places; and how many atoms a match has. */
const heavyOf = (d: MatchDrawing): number[] => d.atoms.flatMap((a, i) => (a.el === "H" ? [] : [i]));
const sizeOf = (of: readonly number[]): number => of.reduce((n, j) => n + (j >= 0 ? 1 : 0), 0);

/**
 * The ways the largest core two drawings share lies (`commonAtoms`: what a core is, `steps` and `most`), each as which atom of `from`
 * each atom of `to` is; none, where it holds fewer than `least` atoms. `taken`: atoms of `to` that are no part of it, being others' already.
 */
export function coreWays(from: MatchDrawing, to: MatchDrawing, { steps = CORE_MOST_STEPS, most = CORE_MOST_ATOMS, least = 1, taken }: { steps?: number; most?: number; least?: number; taken?: ReadonlySet<number> } = {}): number[][] {
  const [ha, hb] = [heavyOf(to).filter((i) => !taken?.has(i)), heavyOf(from)];
  if (Math.max(ha.length, hb.length) > most) return [];
  const A = heavyGraph(to);
  const B = heavyGraph(from);
  const alike = (i: number, j: number) =>
    to.atoms[i].el === from.atoms[j].el && (to.atoms[i].charge ?? 0) === (from.atoms[j].charge ?? 0) && (to.atoms[i].label ?? "") === (from.atoms[j].label ?? "");
  const map = new Array<number>(to.atoms.length).fill(-1);
  const back = new Array<number>(from.atoms.length).fill(-1);
  const out = to.atoms.map((_, i) => !!taken?.has(i));
  const mapped: number[] = [];
  // (how many of each element are free on each side - neither in the core nor left out: how many more could join at most)
  const elements = [...new Set([...ha.map((i) => to.atoms[i].el), ...hb.map((j) => from.atoms[j].el)])];
  const kind = (el: string) => elements.indexOf(el);
  const ka = to.atoms.map((a) => kind(a.el));
  const kb = from.atoms.map((a) => kind(a.el));
  const freeA = elements.map(() => 0);
  const freeB = elements.map(() => 0);
  for (const i of ha) freeA[ka[i]]++;
  for (const j of hb) freeB[kb[j]]++;
  const room = () => {
    let n = 0;
    for (let k = 0; k < elements.length; k++) n += Math.min(freeA[k], freeB[k]);
    return n;
  };
  const join = (u: number, v: number) => {
    map[u] = v;
    back[v] = u;
    mapped.push(u);
    freeA[ka[u]]--;
    freeB[kb[v]]--;
  };
  const part = (u: number, v: number) => {
    mapped.pop();
    map[u] = -1;
    back[v] = -1;
    freeA[ka[u]]++;
    freeB[kb[v]]++;
  };
  // (whether `u` may join as `v`: every bond `u` has to the core, `v` has to its atoms, bonded alike - and no more)
  const fits = (u: number, v: number) => {
    let bonds = 0;
    for (const w of A.near[u])
      if (map[w] >= 0) {
        if (B.bond(v, map[w]) !== A.bond(u, w)) return false;
        bonds++;
      }
    for (const x of B.near[v]) if (back[x] >= 0) bonds--;
    return bonds === 0;
  };
  // (what is grown at once, by how far the two are alike about each atom: the largest is what the search has to outgrow)
  const grown = coresGrown(from, to, A, B, Math.floor(steps / GROWN_EACH), taken);
  let best = grown.length ? sizeOf(grown[0]) : 0;
  let ways: number[][] = [];
  let left = steps;
  const tried = new Array<number>(from.atoms.length).fill(-1);
  let stamp = 0;
  // (`grew`: an atom has just joined - a way the core lies, kept where it is as large as the largest; one left out has not)
  const grow = (grew: boolean) => {
    if (left-- <= 0) return;
    if (grew && mapped.length > best) {
      best = mapped.length;
      ways = [map.slice()];
    } else if (grew && mapped.length === best && ways.length < MATCH_MOST_WAYS) ways.push(map.slice());
    const most = mapped.length + room();
    if (most < best || (most === best && ways.length >= MATCH_MOST_WAYS)) return;
    // (the next atom to decide: the first beside the core that is neither in it nor left out)
    let u = -1;
    for (const i of mapped) for (const w of A.near[i]) if (map[w] < 0 && !out[w] && (u < 0 || w < u)) u = w;
    if (u < 0) return;
    const mark = ++stamp;
    for (const w of A.near[u]) {
      if (map[w] < 0) continue;
      for (const v of B.near[map[w]]) {
        if (tried[v] === mark) continue;
        tried[v] = mark;
        if (back[v] >= 0 || from.atoms[v].el === "H" || !alike(u, v) || !fits(u, v)) continue;
        join(u, v);
        grow(true);
        part(u, v);
        if (left <= 0) return;
      }
    }
    out[u] = true;
    freeA[ka[u]]--;
    grow(false);
    freeA[ka[u]]++;
    out[u] = false;
  };
  // (from each pair alike - the atoms with fewest of their element and most bonds first - each atom seeding no core after its own)
  const count = (el: string) => ha.filter((i) => to.atoms[i].el === el).length;
  const seeds = ha.slice().sort((p, q) => count(to.atoms[p].el) - count(to.atoms[q].el) || A.near[q].length - A.near[p].length || p - q);
  for (const s of seeds) {
    for (const t of hb) {
      if (!alike(s, t) || left <= 0) continue;
      join(s, t);
      grow(true);
      part(s, t);
    }
    out[s] = true;
    freeA[ka[s]]--;
  }
  // (all the ways it lies have been seen where the search came to its end, short of the most it keeps)
  if (left <= 0 || !ways.length || ways.length >= MATCH_MOST_WAYS) {
    const known = new Set(ways.map((w) => w.join(" ")));
    ways.push(...grown.filter((w) => sizeOf(w) === best && !known.has(w.join(" "))));
  }
  return best < least ? [] : ways;
}

/** Where `fitted` came from: the point a fit takes to `q`. */
export function unfitted(f: Fit, q: Point): Point {
  const x = q.x - f.to.x;
  const y = q.y - f.to.y;
  const u = f.cos * x + f.sin * y;
  const v = -f.sin * x + f.cos * y;
  return { x: f.from.x + f.mirror * u, y: f.from.y + v };
}

/**
 * Which atom of `from` each atom of `to` is: atom for atom where the two are one constitution (`sameAtoms`), else on the
 * core they share (`commonAtoms`, within `steps`, `change` and `most` as it takes them; -1 for an atom outside it). Null where they share too little.
 */
export function matchedAtoms(from: MatchDrawing, to: MatchDrawing, steps = CORE_MOST_STEPS, change?: (of: readonly number[]) => Changes, most?: number): number[] | null {
  return sameAtoms(from, to) ?? commonAtoms(from, to, steps, change, most);
}
