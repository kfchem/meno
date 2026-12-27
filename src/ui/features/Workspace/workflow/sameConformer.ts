/**
 * The one definition of the same conformer (the maintainer, 2026-10-21; the
 * RDKit plugin's `Sameness` is the same): two geometries of one molecule are
 * one conformer where all its atoms, hydrogens included, lie within
 * `SAME_CONFORMER` RMSD of each other - at its least over the ways the
 * molecule maps onto itself, each laid over the other by turning and moving
 * it, never by reflecting it, so that a conformer and its mirror image stay
 * two. Its mirror image is asked for apart (`mirrorOf`).
 *
 * The ways are those of its atoms but the hydrogens that hang on one atom,
 * at most `ALIKE_WAYS` of them, searched for atom by atom (`waysOf`), each
 * bond taken onto one of its order - a Hückel ring's all of one (`huckelBonds`:
 * which of a benzene ring's bonds a Kekulé structure makes double is no part
 * of its shape); those hydrogens are matched each to the nearest of their
 * kind on the atom it is taken to, once the rest are laid over. Past
 * `ALIKE_WAYS`, so are its atoms at the end of a chain; past that again,
 * atoms are taken in their own order alone. A molecule with fewer than three
 * other atoms not in a line - water, ethyne - has nothing to lay over by
 * them: the ways of all its atoms are tried instead.
 *
 * In how many ways one conformer can be turned to lie as it lay, its
 * rotational symmetry number (`ontoItself`), is by the same limit, but asks
 * for no ways listed: the few turns there can be are found from where its
 * atoms stand (`turnsOf`), so that a molecule of any number of ways is told.
 */
import { canonicalSearched, symmetryClasses } from "../../../../lib/layout/canonical";
import { BOND_REACH, bondingDistance, bondRadii, pairsInReach, REACH_FLOOR } from "../../../../utils/structureParsers";
import { huckelBonds } from "../../../../lib/chem/huckel";
import { bestTurn, rmsd } from "../../../../lib/chem/rigidFit";

/** The most two geometries of one conformer lie apart, in ångströms: all atoms, hydrogens included (the maintainer, 2026-10-21: keeps OH and NH rotamers apart). */
export const SAME_CONFORMER = 0.01;
/**
 * The most ways of mapping a molecule onto itself tried as two geometries are laid over each other; past it, fewer atoms are mapped, or none. Each way tried
 * costs some 6 µs a pair of conformers laid every way (tetraphenylmethane, 384 ways, 2.5 ms a pair; Apple M4,
 * 2026-11-01), so a pair costs some 6 ms at most here, and most pairs are told apart by the bound before any.
 */
export const ALIKE_WAYS = 1000;

/** What a step says where `n` entries had more pairs near a bond's reach than `OPEN_MOST`: each bonded as its distances say, so a duplicate could be missed - never two made one. */
export const openSaid = (n: number) =>
  `${n} entr${n === 1 ? "y has" : "ies have"} more than ${OPEN_MOST} bonds half made: duplicates of ${n === 1 ? "it" : "them"} could be missed`;

/** What a step says where `n` compounds' ways passed `ALIKE_WAYS`: their atoms were taken atom against atom, so a duplicate could be missed - never two made one. */
export const cappedSaid = (n: number) =>
  `${n} compound${n === 1 ? " has" : "s have"} more than ${ALIKE_WAYS.toLocaleString("en")} symmetric ways: duplicates of ${n === 1 ? "it" : "them"} could be missed`;

type Atom = { el: string; charge?: number; isotope?: number };
type Bond = { a1: number; a2: number; order: number };

/** How far off one line an atom of a molecule's core stands at least, in ångströms, for the core to say how the whole is turned about it (`ontoItself`). */
const OFF_LINE = 0.1;
/** How far, in ångströms, an atom turned onto another may lie from it by a turn that two atoms alone say (`turnsOf`): about half of what two atoms of one kind stand apart. What it is taken to is then laid over as a whole, and held to `SAME_CONFORMER`. */
const TURNED_ONTO = 0.8;

/** What two geometries are, laid over each other at their best: their RMSD, and where each atom of the first is taken in the second. */
export type Laid = { rmsd: number; to: number[] };

export class Sameness {
  readonly n: number;
  private readonly core: number[];
  private readonly ways: number[][];
  /** Each core atom's kind - an atom is only ever taken to one of its kind - and its bonds within the core, by their order (`waysOf`), both by its place there. */
  private readonly kind: readonly string[];
  private readonly near: readonly ReadonlyMap<number, number>[];
  /** What hangs on each atom of the core, by its kind: element, charge, isotope and bond. */
  private readonly hanging: Map<number, Map<string, number[]>>;
  /** Each element's atoms: the bound sorts their distances from the centre. */
  private readonly elements: number[][];
  /** Whether the ways were too many to try, and its atoms are taken in their own order alone. */
  readonly capped: boolean;
  /** `ways`, those that move the fewest atoms first: put in order when first asked for (`onto`). */
  private fewestMoved?: number[][];
  /** The ways of all its atoms, for a geometry whose core stands in a line: worked out when first asked for (`ontoItself`). */
  private ofAll?: Sameness;

  constructor(
    private readonly atoms: readonly Atom[],
    private readonly bonds: readonly Bond[],
    first?: readonly number[],
    /** Every atom's ways, those of the hydrogens too. */
    all = false,
  ) {
    const n = atoms.length;
    this.n = n;
    const near: number[][] = atoms.map(() => []);
    for (const b of bonds) {
      near[b.a1].push(b.a2);
      near[b.a2].push(b.a1);
    }
    // (a hydrogen on one atom that is no hydrogen - not one of H2, nor a lone one)
    const hangs = new Set(atoms.flatMap((a, i) => (a.el === "H" && near[i].length === 1 && atoms[near[i][0]].el !== "H" ? [i] : [])));
    let found = waysOf(atoms, bonds, hangs);
    let hung = hangs;
    if (!found.complete) {
      const ends = new Set([...hangs, ...atoms.flatMap((a, i) => (a.el !== "H" && near[i].length === 1 ? [i] : []))]);
      const fewer = waysOf(atoms, bonds, ends);
      if (fewer.complete && fewer.core.length >= 3) {
        found = fewer;
        hung = ends;
      }
    }
    if (all || found.core.length < 3 || (first && !spread(first, found.core))) {
      found = waysOf(atoms, bonds, new Set());
      hung = new Set();
    }
    this.capped = !found.complete;
    this.core = found.core;
    this.kind = found.kind;
    this.near = found.near;
    this.ways = this.capped ? [found.core.map((_, k) => k)] : found.ways;
    this.hanging = new Map();
    for (const i of hung) {
      const on = near[i][0];
      const bond = bonds.find((b) => (b.a1 === i && b.a2 === on) || (b.a2 === i && b.a1 === on))!;
      const kind = `${atoms[i].el}|${atoms[i].charge ?? 0}|${atoms[i].isotope ?? 0}|${bond.order}`;
      const kinds = this.hanging.get(on) ?? new Map<string, number[]>();
      kinds.set(kind, [...(kinds.get(kind) ?? []), i]);
      this.hanging.set(on, kinds);
    }
    const by = new Map<string, number[]>();
    atoms.forEach((a, i) => by.set(a.el, [...(by.get(a.el) ?? []), i]));
    this.elements = [...by.keys()].sort().map((el) => by.get(el)!);
  }

  /** What `bound` compares of a geometry: each element's atoms' distances from its centre, in order. */
  signature(xyz: readonly number[]): Float64Array {
    const c = centreOf(xyz, this.n);
    const out = new Float64Array(this.n);
    let k = 0;
    for (const e of this.elements) {
      const r = e.map((i) => Math.hypot(xyz[3 * i] - c[0], xyz[3 * i + 1] - c[1], xyz[3 * i + 2] - c[2])).sort((a, b) => a - b);
      for (const v of r) out[k++] = v;
    }
    return out;
  }

  /**
   * The least two geometries of signatures `a` and `b` can lie apart: laid
   * over at their best, their centres are one, so each atom's distance from
   * it moves no more than the atom does; and of the ways of pairing atoms of
   * one element, distances sorted pair the closest.
   */
  bound(a: Float64Array, b: Float64Array): number {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
    return Math.sqrt(sum / this.n);
  }

  /** Geometry `a` laid over `b` at its least over the ways tried - all of them, or `ways` alone - or null, where no way could bring it within `most`. */
  apart(a: readonly number[], b: readonly number[], most = SAME_CONFORMER, ways: readonly number[][] = this.ways): Laid | null {
    const m = this.core.length;
    const ca = centreOf(a, this.n, this.core);
    const P = new Float64Array(3 * m);
    let gp = 0;
    this.core.forEach((i, k) => {
      for (let d = 0; d < 3; d++) {
        P[3 * k + d] = a[3 * i + d] - ca[d];
        gp += P[3 * k + d] ** 2;
      }
    });
    // (each way: its core's RMSD, turned and moved, over all n atoms - a bound on the whole - least first)
    const tried = ways.map((w) => {
      const to = w.map((k) => this.core[k]);
      const cb = centreOf(b, this.n, to);
      const Q = new Float64Array(3 * m);
      let gq = 0;
      to.forEach((j, k) => {
        for (let d = 0; d < 3; d++) {
          Q[3 * k + d] = b[3 * j + d] - cb[d];
          gq += Q[3 * k + d] ** 2;
        }
      });
      const { lambda, turn } = bestTurn(P, Q);
      return { to, cb, turn, least: Math.sqrt(Math.max(0, gp + gq - 2 * lambda) / this.n) };
    });
    tried.sort((x, y) => x.least - y.least);
    let best: Laid | null = null;
    for (const t of tried) {
      if (t.least > most || (best && t.least >= best.rmsd)) break;
      const laid = new Float64Array(3 * this.n);
      for (let i = 0; i < this.n; i++) {
        const v = [a[3 * i] - ca[0], a[3 * i + 1] - ca[1], a[3 * i + 2] - ca[2]];
        for (let d = 0; d < 3; d++) laid[3 * i + d] = t.turn[d][0] * v[0] + t.turn[d][1] * v[1] + t.turn[d][2] * v[2] + t.cb[d];
      }
      const to = Array.from({ length: this.n }, (_, i) => i);
      this.core.forEach((i, k) => (to[i] = t.to[k]));
      if (!this.hang(laid, b, to)) continue;
      const r = rmsd(a, to.map((j) => [b[3 * j], b[3 * j + 1], b[3 * j + 2]]).flat());
      if (r <= most && (!best || r < best.rmsd)) best = { rmsd: r, to };
    }
    return best;
  }

  /** Whether geometries `a` and `b` are one conformer. */
  same(a: readonly number[], b: readonly number[]): boolean {
    return this.apart(a, b) != null;
  }

  /**
   * Whether `b` is the mirror image of `a` - `a` reflected and laid over it
   * within `SAME_CONFORMER` - and, where it is, where each atom of `a` is
   * taken in it: `a`'s atom i plays in `b` the part of its atom `to[i]`.
   */
  mirrorOf(a: readonly number[], b: readonly number[]): Laid | null {
    return this.apart(
      a.map((v, k) => (k % 3 === 0 ? -v : v)),
      b,
    );
  }

  /**
   * The ways that lay geometry `xyz` on itself by turning it alone, within
   * `SAME_CONFORMER` - each as where its atoms are taken, its atoms as they
   * are the first: as many as its rotational symmetry number, methane 12,
   * benzene 12, a molecule without symmetry 1. A way that takes reflecting is
   * none of them, but a flat molecule's, and a linear one's, that turning
   * comes to as well.
   *
   * Those of a geometry not quite symmetric could be some of a symmetry's
   * and not others - two of three twofold axes, whose turns one after the
   * other come to one that is not within reach: taken are those that lie
   * nearest first, with all they come to one after another, so that what is
   * counted is always a symmetry's own number.
   */
  ontoItself(xyz: readonly number[]): number[][] {
    // (its core in a line: how the rest is turned about it is said by the rest alone)
    if (this.hanging.size && !spread(xyz, this.core, OFF_LINE)) return (this.ofAll ??= new Sameness(this.atoms, this.bonds, xyz, true)).ontoItself(xyz);
    const c = centreOf(xyz, this.n, this.core);
    const far = this.core.map((i) => Math.hypot(xyz[3 * i] - c[0], xyz[3 * i + 1] - c[1], xyz[3 * i + 2] - c[2]));
    const most = this.n * SAME_CONFORMER ** 2;
    const found: Laid[] = [];
    for (const w of this.turnsOf(xyz)) {
      // (each atom taken to one as far from the middle, or it cannot lie there)
      let off = 0;
      for (let k = 0; k < w.length && off <= most; k++) off += (far[k] - far[w[k]]) ** 2;
      if (off > most) continue;
      const laid = this.apart(xyz, xyz, SAME_CONFORMER, [w]);
      if (laid) found.push(laid);
    }
    return turnsTogether(found.sort((p, q) => p.rmsd - q.rmsd).map((l) => l.to), this.n);
  }

  /**
   * The ways of the core that turning geometry `xyz` about its middle could lay it on itself by, found from where its atoms stand.
   *
   * A turn is said by where it takes two atoms that stand on no line with the middle. Of a turn that lays the whole within
   * `SAME_CONFORMER`, no atom lies further off than `most`, were all the difference in that one: so each of the two goes to an atom of its
   * kind as far from the middle, and the two as far from each other. The two chosen are those with the fewest such atoms: of a molecule
   * without symmetry often themselves alone. Each turn so said is laid over all the core's atoms, each taken to the nearest of its kind
   * there, and is a way where every atom is taken once and every bond onto one of its order.
   *
   * The two stand at least a third as far out as any, along and across, so that what they lie off by puts no other atom more than some 4.5
   * times as far off: within `TURNED_ONTO` for certain up to some 300 atoms. Of a larger one a turn could be missed only where one of the
   * two themselves lies 0.2 A off in a whole that lies within 0.01.
   */
  private turnsOf(xyz: readonly number[]): number[][] {
    const m = this.core.length;
    const c = centreOf(xyz, this.n, this.core);
    const at = this.core.map((i): V3 => [xyz[3 * i] - c[0], xyz[3 * i + 1] - c[1], xyz[3 * i + 2] - c[2]]);
    const far = at.map((p) => Math.hypot(...p));
    const most = SAME_CONFORMER * Math.sqrt(this.n) + 1e-9;
    const byKind = new Map<string, number[]>();
    this.kind.forEach((kind, k) => byKind.set(kind, [...(byKind.get(kind) ?? []), k]));
    for (const g of byKind.values()) g.sort((p, q) => far[p] - far[q]);
    /** Where atom `k` could go: those of its kind as far from the middle. */
    const alike = (k: number): number[] => {
      const g = byKind.get(this.kind[k])!;
      const first = (least: number) => {
        let [lo, hi] = [0, g.length];
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (far[g[mid]] < least) lo = mid + 1;
          else hi = mid;
        }
        return lo;
      };
      return g.slice(first(far[k] - most), first(far[k] + most + 1e-9));
    };
    const goes = at.map((_, k) => alike(k));
    const found = new Map<string, number[]>();
    /** A turn: each atom, where `turned` puts it, taken to the nearest it could go to - a way, where every one has one there of its own, and every bond too. */
    const tried = (turned: (p: V3) => V3): void => {
      work.turns++;
      const to: number[] = [];
      for (let k = 0; k < m; k++) {
        const p = turned(at[k]);
        let least = TURNED_ONTO;
        let on = -1;
        for (const j of goes[k]) {
          const d = Math.hypot(p[0] - at[j][0], p[1] - at[j][1], p[2] - at[j][2]);
          if (d <= least) [least, on] = [d, j];
        }
        if (on < 0) return;
        to.push(on);
      }
      if (new Set(to).size === m && this.keepsBonds(to)) found.set(to.join(), to);
    };
    const outmost = far.reduce((w, r) => Math.max(w, r), 0);
    const [first] = fewest(at.map((_, k) => k).filter((k) => far[k] >= outmost / 3), goes);
    const off = (k: number, on: number) => (far[on] ? Math.hypot(...crossed(at[k], at[on])) / far[on] : 0);
    const widest = first == null ? 0 : at.reduce((w, _, k) => Math.max(w, off(k, first)), 0);
    // (all in a line, or nearly: as it stands, or its ends changed)
    if (widest < 3 * OFF_LINE) for (const way of [1, -1]) tried((p) => [way * p[0], way * p[1], way * p[2]]);
    if (widest < 1e-3) return [...found.values()];
    const [second] = fewest(at.map((_, k) => k).filter((k) => off(k, first) >= widest / 3), goes);
    const apart = (p: number, q: number) => Math.hypot(at[p][0] - at[q][0], at[p][1] - at[q][1], at[p][2] - at[q][2]);
    const from = axesOf(at[first], at[second]);
    const between = apart(first, second);
    for (const p of goes[first])
      for (const q of goes[second]) {
        if (p === q || Math.abs(apart(p, q) - between) > Math.SQRT2 * most) continue;
        const onto = axesOf(at[p], at[q]);
        if (!onto) continue;
        tried((v) => {
          const [x, y, z] = from!.map((axis) => axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2]);
          return [0, 1, 2].map((d) => x * onto[0][d] + y * onto[1][d] + z * onto[2][d]) as V3;
        });
      }
    return [...found.values()];
  }

  /** Whether taking each core atom to the one `to` says takes every bond of the core onto one of its order, and none from elsewhere. */
  private keepsBonds(to: readonly number[]): boolean {
    return this.near.every((mine, k) => {
      const theirs = this.near[to[k]];
      if (theirs.size !== mine.size) return false;
      for (const [j, order] of mine) if (theirs.get(to[j]) !== order) return false;
      return true;
    });
  }

  /**
   * Which atom of geometry `b` each of `a` is, the two laid over each other however far apart they lie, at the least over the ways
   * tried that `stands` lets be - it is given each as found, and may take what hangs on one atom each to another of its kind; none,
   * where it lets no way be.
   */
  over(a: readonly number[], b: readonly number[], stands: (to: number[]) => boolean): number[] | null {
    const m = this.core.length;
    const about = (xyz: readonly number[], atoms: readonly number[]) => {
      const c = centreOf(xyz, this.n, atoms);
      return { c, at: Float64Array.from(atoms.flatMap((i) => [xyz[3 * i] - c[0], xyz[3 * i + 1] - c[1], xyz[3 * i + 2] - c[2]])) };
    };
    const { c: ca, at: P } = about(a, this.core);
    const tried = this.ways.map((w) => {
      const to = w.map((k) => this.core[k]);
      const { c: cb, at: Q } = about(b, to);
      return { to, cb, ...bestTurn(P, Q) };
    });
    // (each way's own atoms are all of them: the larger what they have in common, the less they lie apart)
    tried.sort((x, y) => y.lambda - x.lambda);
    for (const t of tried) {
      const laid = new Float64Array(3 * this.n);
      for (let i = 0; i < this.n; i++) for (let d = 0; d < 3; d++) laid[3 * i + d] = t.cb[d] + [0, 1, 2].reduce((s, e) => s + t.turn[d][e] * (a[3 * i + e] - ca[e]), 0);
      const to = Array.from({ length: this.n }, (_, i) => i);
      for (let k = 0; k < m; k++) to[this.core[k]] = t.to[k];
      if (this.hang(laid, b, to) && stands(to)) return to;
    }
    return null;
  }

  /**
   * The first way the molecule maps onto itself that `stands` lets be at every atom, those that take the fewest of its atoms
   * (but what hangs on them) elsewhere first: where each atom is taken, `to`. What hangs on an atom is tried in every order on the
   * atom that one is taken to, until it stands there; `stands` is told which atoms' own are settled by then. None, where no way
   * tried stands. Asked of a molecule whose ways are not `capped`: else only its atoms' own order is tried.
   */
  onto(stands: (at: number, to: readonly number[], settled: (i: number) => boolean) => boolean): number[] | null {
    this.fewestMoved ??= [...this.ways].map((w) => ({ w, moved: w.filter((t, k) => t !== k).length })).sort((p, q) => p.moved - q.moved).map(({ w }) => w);
    const bare = this.core.filter((i) => !this.hanging.has(i));
    for (const w of this.fewestMoved) {
      const to = Array.from({ length: this.n }, (_, i) => i);
      this.core.forEach((i, k) => (to[i] = this.core[w[k]]));
      const settled = new Set(bare);
      const known = (i: number) => settled.has(i);
      if (!bare.every((i) => stands(i, to, known))) continue;
      // (those with one order alone first: what a choice is held to is settled before it)
      const hung = [...this.hanging].map(([i, kinds]) => ({ i, orders: ordersOnto(kinds, this.hanging.get(to[i])) })).sort((p, q) => p.orders.length - q.orders.length);
      const fits = hung.every(({ i, orders }) => {
        settled.add(i);
        return orders.some((pairs) => {
          for (const [x, y] of pairs) to[x] = y;
          return stands(i, to, known);
        });
      });
      if (fits) return to;
    }
    return null;
  }

  /**
   * Each atom that hangs on one of the core taken to the nearest free one of its kind on the atom that one is taken
   * to (`to`, filled in); false where those do not hang alike. (Greedy, not the best match: it can only find two
   * conformers apart that are the same, never make two different ones the same.)
   */
  private hang(laid: Float64Array, b: readonly number[], to: number[]): boolean {
    for (const [i, kinds] of this.hanging) {
      const theirs = this.hanging.get(to[i]);
      for (const [kind, mine] of kinds) {
        const other = theirs?.get(kind) ?? [];
        if (other.length !== mine.length) return false;
        const pairs: [number, number, number][] = [];
        for (const x of mine)
          for (const y of other) pairs.push([Math.hypot(laid[3 * x] - b[3 * y], laid[3 * x + 1] - b[3 * y + 1], laid[3 * x + 2] - b[3 * y + 2]), x, y]);
        pairs.sort((p, q) => p[0] - q[0]);
        const usedA = new Set<number>();
        const usedB = new Set<number>();
        for (const [, x, y] of pairs) {
          if (usedA.has(x) || usedB.has(y)) continue;
          to[x] = y;
          usedA.add(x);
          usedB.add(y);
        }
      }
    }
    return true;
  }
}

type V3 = [number, number, number];
const crossed = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
/** Three axes at right angles that two places from the middle say: towards the first, towards the second across it, and across both; none, where the two are in a line with the middle. */
function axesOf(p: V3, q: V3): [V3, V3, V3] | null {
  const across = crossed(p, q);
  const [long, wide] = [Math.hypot(...p), Math.hypot(...across)];
  if (long < 1e-6 || wide / long < 1e-6) return null;
  const x = p.map((v) => v / long) as V3;
  const z = across.map((v) => v / wide) as V3;
  return [x, crossed(z, x), z];
}
/** Of atoms `among`, the one with the fewest it could go to (`goes`), the first of several alike. */
const fewest = (among: readonly number[], goes: readonly (readonly number[])[]): number[] => (among.length ? [among.reduce((b, k) => (goes[k].length < goes[b].length ? k : b))] : []);

/** Of ways of taking a molecule's `n` atoms onto each other, its atoms as they are and those that come to one another: each taken in its turn with all that it and those taken come to, where every one of these is among them. */
export function turnsTogether(ways: readonly number[][], n: number): number[][] {
  const among = new Set(ways.map(String));
  let group = [Array.from({ length: n }, (_, i) => i)];
  for (const w of ways) {
    if (group.some((g) => String(g) === String(w))) continue;
    const grown = [...group, w];
    const keys = new Set(grown.map(String));
    let whole = true;
    for (let i = 0; whole && i < grown.length; i++)
      for (let j = 0; whole && j < grown.length; j++) {
        const both = grown[j].map((to) => grown[i][to]);
        const key = String(both);
        if (keys.has(key)) continue;
        if (!(whole = among.has(key))) break;
        keys.add(key);
        grown.push(both);
      }
    if (whole) group = grown;
  }
  return group;
}

/** Every order in which what hangs on one atom (`mine`, by its kind) can be taken onto what hangs on another (`theirs`), each to one of its kind, as pairs of atoms; none, where the two do not hang alike. */
function ordersOnto(mine: ReadonlyMap<string, readonly number[]>, theirs: ReadonlyMap<string, readonly number[]> | undefined): [number, number][][] {
  let orders: [number, number][][] = [[]];
  for (const [kind, xs] of mine) {
    const ys = theirs?.get(kind) ?? [];
    if (ys.length !== xs.length) return [];
    const own = (left: readonly number[]): number[][] => (left.length ? left.flatMap((y, k) => own(left.filter((_, j) => j !== k)).map((rest) => [y, ...rest])) : [[]]);
    const each = own(ys);
    orders = orders.flatMap((o) => each.map((e) => [...o, ...e.map((y, k): [number, number] => [xs[k], y])]));
  }
  return orders;
}

/**
 * How far, in ångströms, a pair's distance may lie from the reach of a
 * bond (`bondingDistance`) and the bond be taken both as made and as not
 * (`AlikeWhereTheyStand`), for a molecule of `n` atoms. Two geometries
 * within `SAME_CONFORMER` RMSD of each other, laid over at their best, have
 * their atoms' moves' squares sum to at most n x SAME_CONFORMER²; a distance
 * between two atoms changes by no more than their two moves together, at
 * most √(2n) x SAME_CONFORMER (all the difference in those two atoms). Half
 * that either side of the reach: one geometry's distance taken as made
 * only (below the band) and the other's as not made only (above it) are
 * then further apart than the rule lets them be - so two geometries one by
 * the rule always share one way of being bonded (15 atoms: 0.027 Å; 100
 * atoms: 0.071 Å).
 */
export const openBand = (n: number): number => (SAME_CONFORMER * Math.sqrt(2 * n)) / 2;
/** The most bonds left open (`openBand`) tried both ways: 2^4 = 16 numberings of a geometry at most. Past it, each is taken as its distance says - a duplicate can then be missed, never two made one. */
export const OPEN_MOST = 4;
/** The numberings worked out (`AlikeWhereTheyStand`), and of how many geometries - counted so that a test can tell how the work grows, which time cannot. */
export const numbered = { geometries: 0, numberings: 0 };

type Way = { text: string; ranks: number[]; bonds: Bond[] };

/**
 * Whether geometries of the same atoms are one structure in 3D - the same
 * conformer (`Sameness`) - by where their atoms stand, not by the numbers
 * or bonds they came with: a saddle point found from both directions is
 * numbered and bonded by each side's own map. Each is bonded by distance
 * alone (`pairsInReach`, all single, a metal's to every atom so near:
 * what is asked is whether the two stand alike, not what the metal binds)
 * and numbered in its own order
 * (`canonicalSearched`); a pair near the reach (`openBand`) - a bond half
 * made, as at a saddle point - is taken both as made and as not, a
 * numbering for each way (at most `OPEN_MOST` such pairs). Two geometries
 * written alike in any of their ways are laid over each other in that
 * numbering, which atoms are which given by it, and judged by `Sameness`:
 * all atoms within `SAME_CONFORMER`, turned and moved, never reflected,
 * one-to-one and element to element. Each geometry's ways are worked out
 * once, when it is first asked about, so that work can be done one
 * geometry at a time.
 */
export class AlikeWhereTheyStand {
  private readonly ways = new Map<number, Way[]>();
  private readonly sames = new Map<string, Sameness>();
  /** Geometries whose ways onto themselves were too many to try (`Sameness.capped`): a duplicate of one could be missed. */
  readonly capped = new Set<number>();
  /** Geometries with more pairs near the reach than `OPEN_MOST`, each taken as its distance says: a duplicate of one could be missed. */
  readonly opened = new Set<number>();

  constructor(private readonly given: readonly { atoms: readonly Atom[]; xyz: readonly number[] }[]) {}

  /** Geometry `i`'s ways worked out now, where they are not yet: a turn's work, one geometry at a time. */
  prepare(i: number): void {
    this.waysOf(i);
  }

  private waysOf(i: number): Way[] {
    const known = this.ways.get(i);
    if (known) return known;
    const { atoms, xyz } = this.given[i];
    const n = atoms.length;
    const radii = bondRadii(atoms.map((a) => a.el));
    const band = openBand(n);
    // (the least two radii together: the reach widened by the band over it reaches every pair's own reach and band)
    const [r0, r1] = [...radii].sort((x, y) => x - y);
    const least = r0 + r1;
    // (every pair within the reach and the band beyond it: at least as far as each pair's own reach, the band added)
    const pairs = n > 1 ? pairsInReach(xyz, radii, BOND_REACH + band / least, REACH_FLOOR + band) : [];
    const made: Bond[] = [];
    const open: Bond[] = [];
    for (let k = 0; k < pairs.length; k += 2) {
      const [a, b] = [pairs[k], pairs[k + 1]];
      const d = Math.hypot(xyz[3 * a] - xyz[3 * b], xyz[3 * a + 1] - xyz[3 * b + 1], xyz[3 * a + 2] - xyz[3 * b + 2]);
      const reach = bondingDistance(radii[a], radii[b]);
      if (d < reach - band) made.push({ a1: a, a2: b, order: 1 });
      else if (d <= reach + band) open.push({ a1: a, a2: b, order: 1 });
    }
    // (past OPEN_MOST open, each as its distance says: the plain bonds by distance)
    const tried = open.length > OPEN_MOST ? [] : open;
    if (open.length > OPEN_MOST) {
      this.opened.add(i);
      for (const b of open) if (Math.hypot(xyz[3 * b.a1] - xyz[3 * b.a2], xyz[3 * b.a1 + 1] - xyz[3 * b.a2 + 1], xyz[3 * b.a1 + 2] - xyz[3 * b.a2 + 2]) < bondingDistance(radii[b.a1], radii[b.a2])) made.push(b);
    }
    const out: Way[] = [];
    for (let mask = 0; mask < 1 << tried.length; mask++) {
      const bonds = [...made, ...tried.filter((_, k) => mask & (1 << k))];
      // (an isotope is part of what an atom is; a charge is not - each side's map may give the same atoms charges of its own, the whole's charge compared apart)
      const { text, ranks } = canonicalSearched({
        atoms: atoms.map((a) => ({ el: a.isotope ? `${a.isotope}${a.el}` : a.el, hs: 0 })),
        bonds: bonds.map((b) => ({ a: b.a1, b: b.a2, order: 1 })),
      });
      numbered.numberings++;
      // (a numbering not one place for each atom: no way of its own, compared with none)
      if (ranks.length === n && new Set(ranks).size === n && ranks.every((r) => r >= 0 && r < n)) out.push({ text, ranks, bonds });
    }
    numbered.geometries++;
    this.ways.set(i, out);
    return out;
  }

  private sameOf(i: number, w: Way): Sameness {
    const key = `${i}|${w.text}`;
    let s = this.sames.get(key);
    if (!s) {
      const { atoms, xyz } = this.given[i];
      s = new Sameness(atoms.map((a) => ({ el: a.el, ...(a.isotope ? { isotope: a.isotope } : {}) })), w.bonds, xyz);
      if (s.capped) this.capped.add(i);
      this.sames.set(key, s);
    }
    return s;
  }

  /** Each way geometry `j` is written as `i` is in one of `i`'s: `i`'s atom k is `j`'s atom from[k]. */
  private *shared(i: number, j: number): Generator<{ same: Sameness; from: number[] }> {
    const theirs = new Map(this.waysOf(j).map((w) => [w.text, w]));
    for (const w of this.waysOf(i)) {
      const t = theirs.get(w.text);
      if (!t) continue;
      const atPlace = new Array<number>(t.ranks.length);
      t.ranks.forEach((r, k) => (atPlace[r] = k));
      yield { same: this.sameOf(i, w), from: w.ranks.map((r) => atPlace[r]) };
    }
  }

  private inOrder(j: number, from: readonly number[]): number[] {
    const xyz = this.given[j].xyz;
    return from.flatMap((k) => [xyz[3 * k], xyz[3 * k + 1], xyz[3 * k + 2]]);
  }

  /** What `Sameness.bound` compares of geometry `i`, by its own atoms: each element's atoms' distances from its centre, in order - whatever order they are numbered in. */
  signature(i: number): Float64Array {
    const { atoms, xyz } = this.given[i];
    const n = atoms.length;
    const c = centreOf(xyz, n);
    const by = new Map<string, number[]>();
    atoms.forEach((a, k) => by.set(a.el, [...(by.get(a.el) ?? []), Math.hypot(xyz[3 * k] - c[0], xyz[3 * k + 1] - c[1], xyz[3 * k + 2] - c[2])]));
    return Float64Array.from([...by.keys()].sort().flatMap((el) => by.get(el)!.sort((p, q) => p - q)));
  }

  /** Whether geometries `i` and `j` are one conformer, by where their atoms stand. */
  same(i: number, j: number): boolean {
    for (const { same, from } of this.shared(i, j)) if (same.same(this.given[i].xyz, this.inOrder(j, from))) return true;
    return false;
  }

  /** Where `j` is the mirror image of `i` (`Sameness.mirrorOf`), where each atom of `i` is taken in it, by `j`'s own numbers: `i`'s atom k plays in `j` the part of its atom to[k]. */
  mirrorOf(i: number, j: number): number[] | null {
    for (const { same, from } of this.shared(i, j)) {
      const laid = same.mirrorOf(this.given[i].xyz, this.inOrder(j, from));
      if (laid) return laid.to.map((k) => from[k]);
    }
    return null;
  }
}


/**
 * The most steps the search for a molecule's ways takes - an atom tried as
 * the image of another - before it gives up, its ways then taken as too many
 * to try, as past `ALIKE_WAYS`. Pd(PPh3)4, whose ways are millions, passes
 * `ALIKE_WAYS` in some 40,000 (`work`), its two searches 12 ms in all (Apple
 * M4, 2026-11-01).
 */
export const WAY_STEPS = 200_000;
/** The steps the searches for ways have taken, and the turns tried of conformers laid on themselves (`turnsOf`) - counted so that a test can tell bounded work from work that is not, which time on a busy machine cannot. */
export const work = { steps: 0, turns: 0 };

/**
 * The ways a molecule without `hangs` maps onto itself (each a way's k-th
 * entry: where the k-th of `core` goes, by its place there) - complete where
 * there are at most `ALIKE_WAYS`. They are searched for atom by atom, each
 * after one bonded to it where it has one, each taken only to an atom of its
 * kind - element, charge, isotope, the hydrogens hanging on it, its symmetry
 * class - whose bonds to those already taken are those its own are, of the
 * same orders; the search stops at `ALIKE_WAYS` + 1 ways, or `WAY_STEPS`.
 * The class only spares the search tries: the bonds checked both ways make
 * each way taken one of the molecule's own without it.
 */
function waysOf(atoms: readonly Atom[], bonds: readonly Bond[], hangs: ReadonlySet<number>): { core: number[]; ways: number[][]; complete: boolean; kind: string[]; near: Map<number, number>[] } {
  const core = atoms.flatMap((_, i) => (hangs.has(i) ? [] : [i]));
  const place = new Map(core.map((i, k) => [i, k]));
  const n = core.length;
  const hs = core.map(() => 0);
  for (const b of bonds) {
    if (hangs.has(b.a1) && place.has(b.a2)) hs[place.get(b.a2)!]++;
    if (hangs.has(b.a2) && place.has(b.a1)) hs[place.get(b.a1)!]++;
  }
  const kept = bonds.filter((b) => place.has(b.a1) && place.has(b.a2)).map((b) => ({ a: place.get(b.a1)!, b: place.get(b.a2)!, order: b.order }));
  // (a way takes a bond only to one of its order - a Hückel ring's bonds all of one: a phenyl turned half about its
  //  bond is the same conformer)
  const huckel = huckelBonds(n, kept);
  const orders = kept.map((b) => ({ ...b, order: huckel.has(pairKey(b.a, b.b)) ? IN_TURN : b.order }));
  const near: Map<number, number>[] = core.map(() => new Map());
  for (const b of orders) {
    near[b.a].set(b.b, b.order);
    near[b.b].set(b.a, b.order);
  }
  const classes = symmetryClasses({
    atoms: core.map((i, k) => ({ el: atoms[i].el, ...(atoms[i].charge ? { charge: atoms[i].charge } : {}), hs: hs[k] })),
    bonds: orders.map((b) => ({ ...b, order: b.order === IN_TURN ? AROMATIC : b.order })),
  });
  const kind = core.map((i, k) => `${atoms[i].el}|${atoms[i].charge ?? 0}|${atoms[i].isotope ?? 0}|${hs[k]}|${classes[k]}|${near[k].size}`);
  // (atoms in turn: each after one bonded to it, a part at a time)
  const sequence: number[] = [];
  const from = new Array<number>(n).fill(-1);
  const seen = new Array<boolean>(n).fill(false);
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    seen[s] = true;
    sequence.push(s);
    for (let q = sequence.length - 1; q < sequence.length; q++)
      for (const t of near[sequence[q]].keys())
        if (!seen[t]) {
          seen[t] = true;
          from[t] = sequence[q];
          sequence.push(t);
        }
  }
  const image = new Array<number>(n).fill(-1);
  const taken = new Array<number>(n).fill(-1);
  const ways: number[][] = [];
  let steps = 0;
  let cut = false;
  const fits = (a: number, t: number) => {
    if (kind[a] !== kind[t]) return false;
    for (const [b, o] of near[a]) if (image[b] >= 0 && near[t].get(image[b]) !== o) return false;
    for (const u of near[t].keys()) if (taken[u] >= 0 && !near[a].has(taken[u])) return false;
    return true;
  };
  // (the atoms in turn, each with those still to be tried as its image; one with none left gives the one before it back. In a list of
  //  its own, not a function calling itself: a protein has more atoms than calls go deep)
  const amongOf = (a: number) => (from[a] >= 0 ? near[image[from[a]]].keys() : kind.keys());
  const left: IterableIterator<number>[] = n ? [amongOf(sequence[0])] : [];
  if (!n) ways.push([]);
  while (left.length && !cut && ways.length <= ALIKE_WAYS) {
    const a = sequence[left.length - 1];
    if (image[a] >= 0) {
      taken[image[a]] = -1;
      image[a] = -1;
    }
    const next = left[left.length - 1].next();
    if (next.done) {
      left.pop();
      continue;
    }
    const t = next.value;
    if (taken[t] >= 0) continue;
    if (++steps > WAY_STEPS) {
      cut = true;
      break;
    }
    if (!fits(a, t)) continue;
    image[a] = t;
    taken[t] = a;
    if (left.length === n) ways.push([...image]);
    else left.push(amongOf(sequence[left.length]));
  }
  work.steps += steps;
  return { core, ways, complete: !cut && ways.length <= ALIKE_WAYS, kind, near };
}

const pairKey = (x: number, y: number) => (x < y ? `${x},${y}` : `${y},${x}`);

/** The order a Hückel ring's bonds are all taken as (`huckelBonds`): none a bond is given. */
const IN_TURN = 1.5;
/** A bond's order where it lies on a Hückel ring (`huckelBonds`, the aromatic form for geometry), as the symmetry classes take it: 4, as both aromatic forms give it. */
const AROMATIC = 4;
/** Whether `atoms` of a geometry lie other than in a line: else they could be turned about that line and lay over all the same. */
function spread(xyz: readonly number[], atoms: readonly number[], least = 1e-3): boolean {
  const c = centreOf(xyz, xyz.length / 3, atoms);
  const v = atoms.map((i) => [xyz[3 * i] - c[0], xyz[3 * i + 1] - c[1], xyz[3 * i + 2] - c[2]]);
  const far = v.reduce((m, p) => (Math.hypot(...p) > Math.hypot(...m) ? p : m), [0, 0, 0]);
  const len = Math.hypot(...far);
  if (len < 1e-3) return false;
  const u = far.map((x) => x / len);
  // (any atom off the line through the centre along the farthest)
  return v.some((p) => {
    const along = p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
    return Math.hypot(p[0] - along * u[0], p[1] - along * u[1], p[2] - along * u[2]) > least;
  });
}

function centreOf(xyz: readonly number[], n: number, atoms?: readonly number[]): [number, number, number] {
  const of = atoms ?? Array.from({ length: n }, (_, i) => i);
  const c: [number, number, number] = [0, 0, 0];
  for (const i of of) for (let d = 0; d < 3; d++) c[d] += xyz[3 * i + d] / of.length;
  return c;
}
