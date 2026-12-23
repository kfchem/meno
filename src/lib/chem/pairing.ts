/**
 * Which atom of one molecule in 3D is which of another, by their bonds: what one is laid on the other by (./superpose; docs/WORKSPACE.md,
 * *Superposition*).
 *
 * - **One constitution** (`basis` "same"): every atom but the hydrogens paired, whatever order each file lists them in. A symmetric
 *   molecule can be paired in several ways - a phenyl turned over, a carboxylate's two O, a tert-butyl's methyls round - and the way of
 *   least RMSD is taken, so that none of these makes two alike structures look apart. All ways are tried up to `MOST_WAYS`; past it the best
 *   found from several starts is taken, and said not to be sure (`searched` false).
 * - **A part in common** (`basis` "shared"): the largest connected part the two have alike - the same elements, bonds of the same order,
 *   ring atoms on ring atoms - found by growing it bond by bond and going back (J. J. McGregor, Software Pract. Exper. 12, 23 (1982)), within
 *   `MOST_STEPS`: past it, the largest found. Of the ways it lies as well, the one that brings what is outside it nearest.
 * - **Which way round**: a centre that holds its arrangement in space - a carbon with four groups, a sulfoxide's S - is paired so that its
 *   groups run the same way round in both. So an isopropyl's two methyls, or a CH2's two hydrogens, are never exchanged to make a number
 *   smaller: beside a stereocentre they are two kinds of group. Centres the two molecules hold opposite (`opposite`) are as few as can be:
 *   none for two conformers, every stereocentre for two enantiomers. Double bonds whose groups lie on the other side in one than in the
 *   other are named likewise (`otherWayRound`): two E/Z isomers are one constitution, and can be laid on each other.
 *
 * Bond orders are compared where both molecules have them: a Kekulé structure as its aromatic form, a carboxylate's (a nitro's, a
 * phosphate's, an amidinium's) two bonds as one kind, a bond to a metal as a bond of whatever order. Where one has none (an XYZ file, a PDB
 * entry), atoms are alike by element and, where both molecules have their hydrogens, by how many atoms are bonded to them. Charges are not
 * compared. Pure.
 */
import { COORDINATION_BOND } from "./molecule";
import { aromaticForm } from "./perception/aromatic";
import { notMetal } from "./perception/elements";
import { ringParts } from "./perception/rings";
import { CENTRE_ELEMENTS } from "./perception/stereo/candidates";
import { signedVolume } from "./perception/stereo/geometry";
import { lonePairCentres } from "./perception/stereo/lonePairs";
import { carried, centred, fitted, fixesTurn, rmsdCentred, type Fit, type Point } from "./rigidFit";

/** A molecule in 3D as pairing reads it: its atoms, and its bonds by their places in the list, of CTfile bond types; `ordersUnknown` where its file gave no orders. */
export type PairedStructure = {
  atoms: readonly (Point & { el: string; charge?: number })[];
  bonds: readonly { a1: number; a2: number; order: number }[];
  ordersUnknown?: boolean;
};

/** Atoms paired: each pair an atom of the first molecule and its partner in the second, by their places in the lists - those the fit is of, and the rest (`rest`), paired but not chosen; what they were paired by; the second's centres the first holds the other way round; and whether every way there is was looked at. */
export type Paired = { pairs: [number, number][]; rest: [number, number][]; basis: "same" | "shared"; opposite: number[]; searched: boolean };

/** What the first of two molecules, its atoms paired with the second's, holds the other way round than it: centres, and double bonds whose groups lie on the other side - as the second's atoms, by their places in its list. */
export type OtherWayRound = { centres: number[]; doubles: [number, number][] };

/** The most ways of pairing two molecules of one constitution that are all tried: the number a molecule's own ways onto itself are held to elsewhere. */
const MOST_WAYS = 1000;
/** The most parts of one size, of different atoms, that are kept to choose from. */
const MOST_PARTS = 100;
/** How many bonds out two atoms' surroundings are compared, for the likeliest partner to be tried first. */
const ALIKE_ROUNDS = 6;
/** The most steps - an atom tried as another's partner - a search takes before what it has found by then is taken. */
const MOST_STEPS = 200_000;
/** The most atoms two molecules' shared part is looked for among, hydrogens left out. */
const SHARED_MOST_ATOMS = 400;
/** Ways a shared part lies that differ by no more than this in RMSD, in ångströms, fit as well as each other: what is outside the part then says which is taken. */
const FIT_ALIKE = 0.1;
/** The least a centre's three bonds, each taken as long as 1, must span for it to be read as going one way round: a tetrahedral centre's span 0.77, a flat one's nought, and three at 116 degrees to each other this. */
const ONE_WAY_ROUND = 0.5;

/** The kinds of bond that are no order of their own: to a metal; one of a group's that share their orders (a carboxylate's); and what is added where a bond is in a ring. */
const TO_A_METAL = 0;
const SHARED_ORDER = 5;
const IN_A_RING = 10;
const HYDROGEN_BOND = 10;
/** The kinds of bond of an atom that three groups lie flat about: double, aromatic, one of a group's that share their orders. */
const FLAT: ReadonlySet<number> = new Set([2, 4, SHARED_ORDER]);
/** Elements whose lone pair can hold three groups in a pyramid; N's only where Meno's rule says so (`lonePairCentres`). */
const HOLDS_A_PYRAMID: ReadonlySet<string> = new Set(["P", "As", "Sb", "S", "Se", "Te"]);
/** Of the elements a centre may be, those whose lone pair takes a fourth group's place: three groups on any other leave room for a hydrogen, and are flat where there is none. */
const CARRIES_A_PAIR: ReadonlySet<string> = new Set(["N", "P", "As", "Sb", "Bi", "S", "Se", "Te"]);

type V3 = [number, number, number];

/** A molecule's atoms that take part, by their own numbers here: `of`, each one's place in the molecule's list. */
type Graph = {
  of: number[];
  el: string[];
  /** How many atoms are bonded to each, hydrogens counted. */
  bonded: number[];
  inRing: boolean[];
  near: Map<number, number>[];
  at: V3[];
  /** Whether each could be a centre that holds its arrangement, its geometry not asked. */
  holds: boolean[];
};

const isHydrogen = (el: string) => el === "H" || el === "D" || el === "T";

/** The bonds of groups that share their orders made one kind: atoms of one element at the ends of one atom's bonds, one of them double and one single with the charge that goes round - a carboxylate, a nitro group, a phosphate, a sulfonate, an amidinium. */
function shareOrders(atoms: readonly { el: string; charge: number; hs: number }[], bonds: { a: number; b: number; order: number }[], bare: boolean): void {
  const ends = atoms.map((): { atom: number; bond: number }[] => []);
  bonds.forEach((b, k) => {
    ends[b.a].push({ atom: b.b, bond: k });
    ends[b.b].push({ atom: b.a, bond: k });
  });
  for (const around of ends) {
    for (const el of ["O", "S", "Se", "N"]) {
      const group = around.filter((e) => atoms[e.atom].el === el && ends[e.atom].length === 1);
      if (group.length < 2) continue;
      const [least, most] = [Math.min(...group.map((e) => atoms[e.atom].hs)), Math.max(...group.map((e) => atoms[e.atom].hs))];
      const order = (e: { bond: number }) => bonds[e.bond].order;
      const charge = (e: { atom: number }) => atoms[e.atom].charge;
      const alike = el !== "N";
      if (el === "N" && least !== most) continue;
      // (without its hydrogens - an entry's - an acid's two O cannot be told apart either)
      const single = group.filter((e) => order(e) === 1 && atoms[e.atom].hs === (alike ? 0 : least) && (alike ? charge(e) < 0 || (bare && charge(e) === 0) : charge(e) === 0));
      const double = group.filter((e) => order(e) === 2 && atoms[e.atom].hs === (alike ? 0 : least) && (alike ? charge(e) === 0 : charge(e) > 0 || bare));
      if (single.length && double.length) for (const e of [...single, ...double]) bonds[e.bond].order = SHARED_ORDER;
    }
  }
}

function graphOf(s: PairedStructure, atoms: readonly number[], hydrogens: boolean, orders: boolean): Graph {
  const of = atoms.filter((i) => s.atoms[i].el !== "*" && (hydrogens || !isHydrogen(s.atoms[i].el)));
  const place = new Map(of.map((i, k) => [i, k]));
  const hs = s.atoms.map(() => 0);
  const bonded = s.atoms.map(() => 0);
  let bare = true;
  const bonds: { a: number; b: number; order: number }[] = [];
  const joined = new Set<string>();
  for (const { a1, a2, order } of s.bonds) {
    if (order === HYDROGEN_BOND || a1 === a2) continue;
    bonded[a1]++;
    bonded[a2]++;
    if (isHydrogen(s.atoms[a2].el)) hs[a1]++;
    if (isHydrogen(s.atoms[a1].el)) hs[a2]++;
    const [a, b] = [place.get(a1), place.get(a2)];
    const key = `${Math.min(a1, a2)} ${Math.max(a1, a2)}`;
    if (a === undefined || b === undefined || joined.has(key)) continue;
    joined.add(key);
    bonds.push({ a, b, order: orders ? order : 1 });
  }
  if (s.atoms.some((a) => isHydrogen(a.el))) bare = false;
  const el = of.map((i) => s.atoms[i].el);
  const metal = (k: number) => !notMetal.has(el[k]);
  const holdsByPair = lonePairCentres(
    of.map((i) => ({ el: s.atoms[i].el, ...(s.atoms[i].charge ? { charge: s.atoms[i].charge } : {}), hs: hydrogens ? 0 : hs[i] })),
    bonds,
  );
  if (orders) {
    const form = aromaticForm({ atoms: of.map((i) => ({ el: s.atoms[i].el, ...(s.atoms[i].charge ? { charge: s.atoms[i].charge } : {}) })), bonds });
    form.bonds.forEach((b, k) => (bonds[k].order = b.order));
    shareOrders(
      of.map((i) => ({ el: s.atoms[i].el, charge: s.atoms[i].charge ?? 0, hs: hs[i] })),
      bonds,
      bare,
    );
  }
  for (const b of bonds) if (metal(b.a) || metal(b.b) || b.order === COORDINATION_BOND) b.order = TO_A_METAL;
  const near = of.map(() => new Map<number, number>());
  const inRing = of.map(() => false);
  const rings = ringParts(
    of.length,
    bonds.map((b) => [b.a, b.b] as const),
  );
  for (const part of rings) {
    for (const k of part.edges) bonds[k].order += IN_A_RING;
    for (const a of part.atoms) inRing[a] = true;
  }
  for (const b of bonds) {
    near[b.a].set(b.b, b.order);
    near[b.b].set(b.a, b.order);
  }
  // (flat by what it is, and not by how it stands: a coordinate entry can give a carboxylate's carbon as steep a pyramid as a tetrahedral one's. By its bonds' orders - or, where a file has none, by two O, S or N that end on it)
  const flat = (k: number) => {
    const around = [...near[k]];
    if (orders) return around.some(([, o]) => FLAT.has(o % IN_A_RING));
    const ends = around.filter(([j]) => near[j].size === 1).map(([j]) => el[j]);
    return ["O", "S", "N"].some((x) => ends.filter((e) => e === x).length > 1);
  };
  const holds = of.map((_, k) => {
    if (!CENTRE_ELEMENTS.has(el[k])) return false;
    const n = near[k].size;
    if (n === 4) return true;
    if (n !== 3) return false;
    if (el[k] === "N") return holdsByPair(k);
    return HOLDS_A_PYRAMID.has(el[k]) || (!CARRIES_A_PAIR.has(el[k]) && !flat(k));
  });
  return { of, el, bonded: of.map((i) => bonded[i]), inRing, near, at: of.map((i): V3 => [s.atoms[i].x, s.atoms[i].y, s.atoms[i].z]), holds };
}

/** Which way round three neighbours of an atom go, seen from it: 0 where it is too flat to say. */
function wayRound(g: Graph, centre: number, three: readonly number[]): 1 | -1 | 0 {
  const c = g.at[centre];
  const units = three.map((k): V3 => {
    const v: V3 = [g.at[k][0] - c[0], g.at[k][1] - c[1], g.at[k][2] - c[2]];
    const l = Math.hypot(...v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  });
  const v = signedVolume(units[0], units[1], units[2]);
  return Math.abs(v) < ONE_WAY_ROUND ? 0 : v > 0 ? 1 : -1;
}

/** The centres of `p` a pairing takes onto centres of `t` that go the other way round: `map`, each atom of `p`'s partner, -1 for one without. */
function oppositeIn(p: Graph, t: Graph, map: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let c = 0; c < p.of.length; c++) {
    if (map[c] < 0 || !p.holds[c]) continue;
    const three = [...p.near[c].keys()].filter((k) => map[k] >= 0).slice(0, 3);
    if (three.length < 3) continue;
    const w = wayRound(p, c, three);
    if (w && w * wayRound(t, map[c], three.map((k) => map[k])) < 0) out.push(c);
  }
  return out;
}

/** How nearly in one plane the groups at the two ends of a double bond must lie, on one side or on opposite ones, for the side to be told: the cosine of the angle between them, seen along the bond - 60 degrees. */
const ONE_SIDE = 0.5;

/** Whether an atom at one end of a bond and one at the other lie on one side of it (1) or on opposite ones (-1), seen along it; 0 where that cannot be told. */
function sideOf(g: Graph, [a, b]: readonly [number, number], x: number, y: number): 1 | -1 | 0 {
  const way = (from: number, to: number): V3 => [g.at[to][0] - g.at[from][0], g.at[to][1] - g.at[from][1], g.at[to][2] - g.at[from][2]];
  const dot = (u: V3, v: V3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const axis = way(a, b);
  const off = (v: V3): V3 => {
    const k = dot(v, axis) / (dot(axis, axis) || 1);
    return [v[0] - k * axis[0], v[1] - k * axis[1], v[2] - k * axis[2]];
  };
  const [u, v] = [off(way(a, x)), off(way(b, y))];
  const [lu, lv] = [Math.sqrt(dot(u, u)), Math.sqrt(dot(v, v))];
  // (a group in line with the bond - an allene's, an alkyne's - is on neither side)
  if (lu < 0.3 || lv < 0.3) return 0;
  const cos = dot(u, v) / (lu * lv);
  return Math.abs(cos) < ONE_SIDE ? 0 : cos > 0 ? 1 : -1;
}

/** The double bonds of `p` whose groups a pairing takes onto groups of `t` on the other side: none where an end holds two groups alike, which are on both. */
function doublesOpposite(p: Graph, t: Graph, map: ArrayLike<number>): [number, number][] {
  const out: [number, number][] = [];
  let kinds: Int32Array | undefined;
  const groupAt = (end: number, other: number): number | null => {
    const groups = [...p.near[end].keys()].filter((k) => k !== other);
    if (groups.length > 1) {
      kinds ??= kindsOf(p, p, false)!.p;
      if (kinds[groups[0]] === kinds[groups[1]]) return null;
    }
    return groups.find((k) => map[k] >= 0) ?? null;
  };
  for (let a = 0; a < p.of.length; a++) {
    if (map[a] < 0) continue;
    for (const [b, order] of p.near[a]) {
      if (b < a || map[b] < 0 || order % IN_A_RING !== 2 || t.near[map[a]].get(map[b])! % IN_A_RING !== 2) continue;
      const [x, y] = [groupAt(a, b), groupAt(b, a)];
      if (x === null || y === null) continue;
      if (sideOf(p, [a, b], x, y) * sideOf(t, [map[a], map[b]], map[x], map[y]) < 0) out.push([a, b]);
    }
  }
  return out;
}

const point = ([x, y, z]: V3): Point => ({ x, y, z });

/** How far apart a pairing leaves the atoms measured, `t`'s laid on `p`'s. */
function apartBy(p: Graph, t: Graph, map: ArrayLike<number>, measured: readonly number[]): number {
  const a: number[] = [];
  const b: number[] = [];
  for (const k of measured) {
    if (map[k] < 0) continue;
    a.push(...p.at[k]);
    b.push(...t.at[map[k]]);
  }
  return rmsdCentred(centred(a), centred(b));
}

/** The move that lays `t` on `p` by a pairing's atoms measured. */
function fitBy(p: Graph, t: Graph, map: ArrayLike<number>, measured: readonly number[]): Fit {
  const by = measured.filter((k) => map[k] >= 0);
  return fitted(
    by.map((k) => point(t.at[map[k]])),
    by.map((k) => point(p.at[k])),
  );
}

/** How many bonds away, at most, atoms are told apart by what stands there: enough for any but a polymer's chain, whose middle the search itself tells. */
const KIND_ROUNDS = 40;

/** The two graphs' atoms sorted into kinds alike by what they are and, step by step, what they are bonded to: each atom's kind, one numbering for both. Null where the two do not have as many of each: not one constitution. */
function kindsOf(p: Graph, t: Graph, byBonded: boolean): { p: Int32Array; t: Int32Array } | null {
  const n = p.of.length;
  if (n !== t.of.length || p.near.reduce((s, m) => s + m.size, 0) !== t.near.reduce((s, m) => s + m.size, 0)) return null;
  let names = new Map<string, number>();
  const named = (s: string) => names.get(s) ?? names.set(s, names.size).get(s)!;
  const first = (g: Graph) => Int32Array.from(g.of, (_, k) => named(`${g.el[k]} ${g.near[k].size} ${g.inRing[k] ? 1 : 0} ${byBonded ? g.bonded[k] : 0}`));
  let [a, b] = [first(p), first(t)];
  const alike = () => {
    const count = new Int32Array(names.size);
    for (const k of a) count[k]++;
    for (const k of b) count[k]--;
    return count.every((c) => c === 0);
  };
  if (!alike()) return null;
  for (let size = names.size, round = 0; ; size = names.size, round++) {
    if (round >= KIND_ROUNDS) return { p: a, t: b };
    names = new Map();
    const next = (g: Graph, was: Int32Array) =>
      Int32Array.from(g.of, (_, k) => named(`${was[k]}|${[...g.near[k]].map(([j, o]) => `${was[j]}:${o}`).sort().join()}`));
    [a, b] = [next(p, a), next(t, b)];
    if (!alike()) return null;
    if (names.size === size) return { p: a, t: b };
  }
}

type Kinds = { p: Int32Array; t: Int32Array };
type Asked = {
  /** The most ways wanted, and the most steps taken for them. */
  most: number;
  steps: number;
  /** The most centres that may be opposite. */
  opposite: number;
  /** Atoms whose partners tell one way from another; the rest are paired as they come. All, where none are given. */
  telling?: ReadonlySet<number>;
  /** The atom to begin with, and its partner. */
  start?: readonly [number, number];
  /** The move under which each atom's partner is looked for nearest it first; else in the lists' order, its own place first. */
  under?: Fit;
  /** A pairing whose partners are tried before any other. */
  prefer?: ArrayLike<number>;
};

/**
 * The ways `p`'s atoms are `t`'s, one constitution: searched for atom by atom, each after one bonded to it, each taken only to an atom of
 * its kind bonded to the partners of those before it by bonds of the same kinds, and no centre more than `opposite` going the other way
 * round. Without recursion: a long chain would overflow the stack.
 */
function waysOnto(p: Graph, t: Graph, kinds: Kinds, asked: Asked): { ways: Int32Array[]; complete: boolean; steps: number } {
  const n = p.of.length;
  const order: number[] = [];
  const from = new Int32Array(n).fill(-1);
  const turn = new Int32Array(n).fill(-1);
  const add = (k: number, by: number) => {
    turn[k] = order.length;
    from[k] = by;
    order.push(k);
  };
  // (a part at a time, each from its atom of the rarest kind - or from where it is asked to start)
  const many = new Map<number, number>();
  for (const k of kinds.p) many.set(k, (many.get(k) ?? 0) + 1);
  const starts = p.of.map((_, k) => k).sort((x, y) => many.get(kinds.p[x])! - many.get(kinds.p[y])! || p.near[y].size - p.near[x].size || x - y);
  if (asked.start) starts.unshift(asked.start[0]);
  for (const s of starts) {
    if (turn[s] >= 0) continue;
    for (let q = (add(s, -1), order.length - 1); q < order.length; q++) for (const k of p.near[order[q]].keys()) if (turn[k] < 0) add(k, order[q]);
  }
  // (at each atom's turn: its bonds to those before it, and the centres whose groups are all paired then)
  const before = order.map((k, i) => [...p.near[k]].filter(([j]) => turn[j] < i));
  const whole: { centre: number; three: number[]; way: 1 | -1 }[][] = order.map(() => []);
  for (let c = 0; c < n; c++) {
    if (!p.holds[c]) continue;
    const three = [...p.near[c].keys()].slice(0, 3);
    if (three.length < 3) continue;
    const way = wayRound(p, c, three);
    if (way) whole[Math.max(turn[c], ...three.map((k) => turn[k]))].push({ centre: c, three, way });
  }
  const last = asked.telling ? Math.max(-1, ...[...asked.telling].map((k) => turn[k])) : n - 1;
  const byKind = new Map<number, number[]>();
  kinds.t.forEach((k, j) => (byKind.get(k) ?? byKind.set(k, []).get(k)!).push(j));
  const map = new Int32Array(n).fill(-1);
  const taken = new Uint8Array(n);
  const flipped = new Int32Array(n + 1);
  const wanted = (i: number): number[] => {
    const k = order[i];
    if (asked.start && k === asked.start[0]) return [asked.start[1]];
    const among = from[k] >= 0 ? [...t.near[map[from[k]]].keys()].filter((j) => kinds.t[j] === kinds.p[k]) : [...(byKind.get(kinds.p[k]) ?? [])];
    if (asked.under) {
      const near = new Map(among.map((j) => {
        const q = carried(asked.under!, point(t.at[j]));
        return [j, (q.x - p.at[k][0]) ** 2 + (q.y - p.at[k][1]) ** 2 + (q.z - p.at[k][2]) ** 2];
      }));
      const first = asked.prefer ? asked.prefer[k] : -1;
      return among.sort((x, y) => Number(y === first) - Number(x === first) || near.get(x)! - near.get(y)!);
    }
    const own = among.indexOf(k);
    if (own > 0) among.unshift(...among.splice(own, 1));
    return among;
  };
  const ways: Int32Array[] = [];
  let steps = 0;
  const choices: { list: number[]; next: number }[] = [];
  if (n) choices.push({ list: wanted(0), next: 0 });
  while (choices.length) {
    const i = choices.length - 1;
    const k = order[i];
    const top = choices[i];
    if (map[k] >= 0) {
      taken[map[k]] = 0;
      map[k] = -1;
    }
    if (top.next >= top.list.length) {
      choices.pop();
      continue;
    }
    if (++steps > asked.steps) return { ways, complete: false, steps };
    const j = top.list[top.next++];
    if (taken[j] || kinds.t[j] !== kinds.p[k]) continue;
    let bonds = 0;
    for (const q of t.near[j].keys()) if (taken[q]) bonds++;
    if (bonds !== before[i].length || !before[i].every(([q, o]) => t.near[j].get(map[q]) === o)) continue;
    map[k] = j;
    taken[j] = 1;
    let other = flipped[i];
    for (const w of whole[i]) if (w.way * wayRound(t, map[w.centre], w.three.map((q) => map[q])) < 0) other++;
    if (other > asked.opposite) continue;
    flipped[i + 1] = other;
    if (i + 1 < n) {
      choices.push({ list: wanted(i + 1), next: 0 });
      continue;
    }
    ways.push(map.slice());
    if (ways.length >= asked.most) return { ways, complete: false, steps };
    // (what comes after the last atom that tells one way from another is one way however it is paired)
    while (choices.length - 1 > last) {
      const at = order[choices.length - 1];
      taken[map[at]] = 0;
      map[at] = -1;
      choices.pop();
    }
  }
  return { ways, complete: true, steps };
}

/** One constitution's atoms paired at the least RMSD over `measured`, within about `steps` steps of each kind of search - and, `alike`, each way found that comes within `FIT_ALIKE` of it. Null where the two are not one. */
function sameOnto(p: Graph, t: Graph, byBonded: boolean, measured: readonly number[], steps = MOST_STEPS): { map: Int32Array; alike: Int32Array[]; searched: boolean } | null {
  const kinds = kindsOf(p, t, byBonded);
  if (!kinds) return null;
  const n = p.of.length;
  const one = waysOnto(p, t, kinds, { most: 1, steps: MOST_STEPS, opposite: n }).ways[0];
  if (!one) return null;
  const telling = measured.length < n ? new Set(measured) : undefined;
  // (as few centres opposite as can be: none, then one, up to what the first way has)
  const top = oppositeIn(p, t, one).length;
  let found = { ways: [one], complete: false };
  let opposite = 0;
  for (; opposite <= top; opposite++) {
    found = waysOnto(p, t, kinds, { most: MOST_WAYS + 1, steps, opposite, telling });
    if (found.ways.length || !found.complete) break;
  }
  if (!found.ways.length) {
    found = { ways: [one], complete: false };
    opposite = top;
  }
  type Way = { map: Int32Array; rmsd: number };
  const least = (ways: readonly Way[], searched: boolean) => {
    const best = ways.reduce((x, y) => (y.rmsd < x.rmsd - 1e-6 ? y : x));
    return { map: best.map, alike: ways.filter((w) => w.rmsd <= best.rmsd + FIT_ALIKE).map((w) => w.map), searched };
  };
  const told = found.ways.map((map): Way => ({ map, rmsd: apartBy(p, t, map, measured) }));
  if (found.complete) return least(told, true);

  // Too many ways to try them all: from a few starts, each atom's partner taken as the nearest under the fit made so far, and the fit
  // made anew, until it settles; then, from the best of those on, each atom given another atom bonded to its neighbour's partner in turn - a
  // methyl the next methyl, a phenyl's carbon the one across -, the rest following only as they must, for as long as that comes nearer.
  let left = 10 * steps;
  const near = (under: Fit, start: readonly [number, number], prefer?: Int32Array): Way | null => {
    const w = waysOnto(p, t, kinds, { most: 1, steps: 20 * n + 1000, opposite, start, under, prefer });
    left -= w.steps;
    return w.ways.length ? { map: w.ways[0], rmsd: apartBy(p, t, w.ways[0], measured) } : null;
  };
  const settled = new Map<string, Way>();
  const settle = (under: Fit, start: readonly [number, number]) => {
    let way: Way | null = null;
    for (let round = 0; round < 8 && left > 0; round++) {
      const next = near(under, start);
      if (!next || (way && next.rmsd >= way.rmsd - 1e-6)) break;
      way = next;
      under = fitBy(p, t, way.map, measured);
    }
    if (way) settled.set(way.map.join(), way);
  };
  const members = new Map<number, number[]>();
  kinds.t.forEach((k, j) => (members.get(k) ?? members.set(k, []).get(k)!).push(j));
  const roots = p.of.map((_, k) => k).filter((k) => p.near[k].size >= 2);
  const root = roots.sort((x, y) => members.get(kinds.p[x])!.length - members.get(kinds.p[y])!.length || p.near[y].size - p.near[x].size || x - y)[0];
  if (root !== undefined) {
    const [a, b] = [...p.near[root].keys()];
    for (const r of members.get(kinds.p[root])!)
      for (const x of t.near[r].keys())
        for (const y of t.near[r].keys()) {
          if (x === y || kinds.t[x] !== kinds.p[a] || kinds.t[y] !== kinds.p[b] || left <= 5 * steps) continue;
          const three = new Int32Array(n).fill(-1);
          [three[root], three[a], three[b]] = [r, x, y];
          settle(fitBy(p, t, three, [root, a, b]), [root, r]);
        }
  }
  const nearest: Way[] = [];
  for (let way of [...settled.values(), told.reduce((x, y) => (y.rmsd < x.rmsd ? y : x))].sort((x, y) => x.rmsd - y.rmsd)) {
    for (let better = true; better && left > 0; ) {
      better = false;
      for (let k = 0; k < n && left > 0; k++) {
        const others = new Set([...p.near[k].keys()].flatMap((q) => [...t.near[way.map[q]].keys()]));
        for (const j of others) {
          if (j === way.map[k] || kinds.t[j] !== kinds.p[k]) continue;
          const next = near(fitBy(p, t, way.map, measured), [k, j], way.map);
          if (!next || next.rmsd >= way.rmsd - 1e-6) continue;
          way = next;
          better = true;
        }
      }
    }
    nearest.push(way);
  }
  return least(nearest, false);
}

/** A graph's connected parts, each its atoms in order. */
function partsOf(g: Graph): number[][] {
  const seen = g.of.map(() => false);
  const out: number[][] = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s]) continue;
    seen[s] = true;
    const part = [s];
    for (let q = 0; q < part.length; q++)
      for (const k of g.near[part[q]].keys())
        if (!seen[k]) {
          seen[k] = true;
          part.push(k);
        }
    out.push(part.sort((x, y) => x - y));
  }
  return out;
}

/** The atoms `keep` of a graph and the bonds between them, as a graph of its own; what each atom is, rings and bonded atoms too, stays the whole's. */
function within(g: Graph, keep: readonly number[]): Graph {
  const place = new Map(keep.map((k, i) => [k, i]));
  return {
    of: keep.map((k) => g.of[k]),
    el: keep.map((k) => g.el[k]),
    bonded: keep.map((k) => g.bonded[k]),
    inRing: keep.map((k) => g.inRing[k]),
    near: keep.map((k) => new Map([...g.near[k]].flatMap(([j, o]) => (place.has(j) ? [[place.get(j)!, o] as const] : [])))),
    at: keep.map((k) => g.at[k]),
    holds: keep.map((k) => g.holds[k]),
  };
}

/**
 * The largest connected parts two graphs have alike found within `steps` steps, each as one way it lies: from each pair of atoms alike, one
 * atom at a time along the bonds, every bond between atoms of the part in one a bond of the same kind in the other and no more; a branch is
 * given up as soon as it cannot outgrow the largest found, of `least` atoms at the least. Ends alike on one atom - a tert-butyl's methyls,
 * a CF3's F - are as good as one another here, and one of them is taken for all; which lies where is asked after (`wayTaken`).
 */
function largestShared(p: Graph, t: Graph, byBonded: boolean, least: number, steps: number): { size: number; ways: Int32Array[]; complete: boolean; steps: number } {
  const [n, m] = [p.of.length, t.of.length];
  let names = new Map<string, number>();
  const named = (s: string) => names.get(s) ?? names.set(s, names.size).get(s)!;
  const kind = (g: Graph) => Int32Array.from(g.of, (_, k) => named(`${g.el[k]} ${g.inRing[k] ? 1 : 0} ${byBonded ? g.bonded[k] : 0}`));
  const [a, b] = [kind(p), kind(t)];
  const freeP = new Int32Array(names.size);
  const freeT = new Int32Array(names.size);
  for (const k of a) freeP[k]++;
  for (const k of b) freeT[k]++;
  // (how far out from two atoms their surroundings are alike: the partner tried first is the one most like)
  const rounds: [Int32Array, Int32Array][] = [[a, b]];
  for (let r = 0; r < ALIKE_ROUNDS; r++) {
    names = new Map();
    const next = (g: Graph, was: Int32Array) => Int32Array.from(g.of, (_, k) => named(`${was[k]}|${[...g.near[k]].map(([j, o]) => `${was[j]}:${o}`).sort().join()}`));
    const [x, y] = rounds[r];
    rounds.push([next(p, x), next(t, y)]);
  }
  const likeness = (k: number, j: number) => {
    let r = 0;
    while (r < rounds.length && rounds[r][0][k] === rounds[r][1][j]) r++;
    return r;
  };
  const room = () => {
    let s = 0;
    for (let k = 0; k < freeP.length; k++) s += Math.min(freeP[k], freeT[k]);
    return s;
  };
  const map = new Int32Array(n).fill(-1);
  const back = new Int32Array(m).fill(-1);
  const out = new Uint8Array(n);
  const part: number[] = [];
  let size = least - 1;
  let ways = new Map<string, Int32Array>();
  let taken = 0;
  let limit = steps;
  let cut = false;
  let more = false;
  const fits = (k: number, j: number) => {
    if (back[j] >= 0 || a[k] !== b[j]) return false;
    let bonds = 0;
    for (const [q, o] of p.near[k])
      if (map[q] >= 0) {
        if (t.near[j].get(map[q]) !== o) return false;
        bonds++;
      }
    for (const q of t.near[j].keys()) if (back[q] >= 0) bonds--;
    return bonds === 0;
  };
  const joined = (k: number, j: number) => {
    map[k] = j;
    back[j] = k;
    part.push(k);
    freeP[a[k]]--;
    freeT[b[j]]--;
    grow(true);
    part.pop();
    map[k] = -1;
    back[j] = -1;
    freeP[a[k]]++;
    freeT[b[j]]++;
  };
  const keep = () => {
    if (part.length > size) {
      size = part.length;
      ways = new Map();
    }
    // (which atoms of each, not which on which)
    const atoms = `${part.slice().sort((x, y) => x - y).join()}|${part.map((k) => map[k]).sort((x, y) => x - y).join()}`;
    if (ways.has(atoms)) return;
    if (ways.size >= MOST_PARTS) more = true;
    else ways.set(atoms, map.slice());
  };
  const grow = (grew: boolean) => {
    if (++taken > limit) {
      cut = true;
      return;
    }
    if (grew && part.length >= size) keep();
    const could = part.length + room();
    if (could < size || (could === size && more)) return;
    let k = -1;
    for (const q of part) for (const j of p.near[q].keys()) if (map[j] < 0 && !out[j] && (k < 0 || j < k)) k = j;
    if (k < 0) return;
    const among: number[] = [];
    let end = -1;
    for (const q of p.near[k].keys())
      if (map[q] >= 0)
        for (const j of t.near[map[q]].keys()) {
          if (among.includes(j) || !fits(k, j)) continue;
          if (t.near[j].size > 1) among.push(j);
          else if (end < 0) among.push((end = j));
        }
    // (an end on an end: no way with either left out, or on another, is larger)
    if (end >= 0 && p.near[k].size === 1) return joined(k, end);
    if (among.length > 1) among.sort((x, y) => likeness(k, y) - likeness(k, x) || x - y);
    for (const j of among) {
      if (cut) return;
      joined(k, j);
    }
    if (cut) return;
    out[k] = 1;
    freeP[a[k]]--;
    grow(false);
    freeP[a[k]]++;
    out[k] = 0;
  };
  // (the atoms of the rarest kinds first, and of those the most bonded; each that has been begun with is in no part after)
  const count = Int32Array.from(freeP);
  const seeds = p.of.map((_, k) => k).sort((x, y) => count[a[x]] - count[a[y]] || p.near[y].size - p.near[x].size || x - y);
  const partners = (s: number) => t.of.flatMap((_, j) => (fits(s, j) ? [j] : [])).sort((x, y) => likeness(s, y) - likeness(s, x) || x - y);
  // A quick look from every atom first, at the partners most like it, so that a large part is known early and the rest is cut short by it.
  for (const s of seeds) {
    for (const j of partners(s).slice(0, 2)) {
      if (taken > steps / 4) break;
      limit = taken + 2 * n + 50;
      joined(s, j);
      cut = false;
    }
  }
  limit = steps;
  for (const s of seeds) {
    for (const j of partners(s)) if (!cut) joined(s, j);
    if (cut) break;
    out[s] = 1;
    freeP[a[s]]--;
  }
  return { size: ways.size ? size : 0, ways: [...ways.values()], complete: !cut && !more, steps: taken };
}

/** How far what is outside a shared part lies from what is outside it in the other, once the part is laid on the other's: the sum over `p`'s atoms outside it of the square of the distance to the nearest of `t`'s. */
function outsideApart(p: Graph, t: Graph, map: ArrayLike<number>, fit: Fit): number {
  const used = new Set(Array.from(map));
  const rest = t.of.flatMap((_, j) => (used.has(j) ? [] : [carried(fit, point(t.at[j]))]));
  if (!rest.length) return 0;
  let sum = 0;
  p.of.forEach((_, k) => {
    if (map[k] >= 0) return;
    const [x, y, z] = p.at[k];
    sum += Math.min(...rest.map((q) => (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2));
  });
  return sum;
}

/** A shared part with other ends of its own taken for those it has: for each atom of it that has ends alike both in the part and out of it - a CF3 on a CHF2 - each choice of them. One atom's at a time. */
function otherEnds(p: Graph, t: Graph, map: Int32Array): Int32Array[] {
  const back = new Int32Array(t.of.length).fill(-1);
  map.forEach((j, k) => j >= 0 && (back[j] = k));
  const out: Int32Array[] = [];
  const kind = (g: Graph, at: number, k: number) => `${g.el[k]} ${g.near[at].get(k)} ${g.bonded[k]}`;
  map.forEach((j, k) => {
    if (j < 0) return;
    for (const end of p.near[k].keys()) {
      if (map[end] < 0 || p.near[end].size > 1 || t.near[map[end]].size > 1) continue;
      for (const other of p.near[k].keys())
        if (map[other] < 0 && p.near[other].size === 1 && kind(p, k, other) === kind(p, k, end)) {
          const next = map.slice();
          [next[other], next[end]] = [map[end], -1];
          out.push(next);
        }
      for (const other of t.near[j].keys())
        if (back[other] < 0 && t.near[other].size === 1 && kind(t, j, other) === kind(t, j, map[end])) {
          const next = map.slice();
          next[end] = other;
          out.push(next);
        }
    }
  });
  return out;
}

/** Of the parts shared, the one taken, and the way it lies: the fewest centres opposite; then the least RMSD; and of those within `FIT_ALIKE` of it, what is outside the part nearest. */
function wayTaken(p: Graph, t: Graph, ways: readonly Int32Array[], byBonded: boolean, measured: readonly number[]): { map: Int32Array; searched: boolean } {
  const counted = new Set(measured);
  const steps = Math.max(5000, Math.floor(MOST_STEPS / ways.length));
  let searched = true;
  type Laid = { map: Int32Array; opposite: number; rmsd: number };
  const told = (map: Int32Array): Laid => ({ map, opposite: oppositeIn(p, t, map).length, rmsd: apartBy(p, t, map, measured) });
  const nearer = (x: Laid, y: Laid) => x.opposite < y.opposite || (x.opposite === y.opposite && x.rmsd < y.rmsd - 1e-6);
  // (the part of the one onto the part of the other as one constitution onto itself: every way, by its symmetry, the nearest first)
  const laid = (way: Int32Array): Laid[] => {
    const mine = p.of.flatMap((_, k) => (way[k] >= 0 ? [k] : []));
    const theirs = mine.map((k) => way[k]).sort((x, y) => x - y);
    const by = mine.flatMap((k, i) => (counted.has(k) ? [i] : []));
    const same = sameOnto(within(p, mine), within(t, theirs), byBonded, by, steps);
    if (!same?.searched) searched = false;
    if (!same) return [told(way)];
    return [same.map, ...same.alike].map((some) => {
      const map = new Int32Array(p.of.length).fill(-1);
      some.forEach((j, i) => (map[mine[i]] = theirs[j]));
      return told(map);
    });
  };
  const all = ways.flatMap((way) => {
    let best = laid(way);
    for (let better = true; better; ) {
      better = false;
      for (const other of otherEnds(p, t, best[0].map)) {
        const next = laid(other);
        if (nearer(next[0], best[0])) {
          best = next;
          better = true;
          break;
        }
      }
    }
    return best;
  });
  const fewest = Math.min(...all.map((w) => w.opposite));
  const some = all.filter((w) => w.opposite === fewest);
  const least = Math.min(...some.map((w) => w.rmsd));
  const alike = some.filter((w) => w.rmsd <= least + FIT_ALIKE).map((w) => ({ ...w, outside: outsideApart(p, t, w.map, fitBy(p, t, w.map, measured)) }));
  const { map } = alike.reduce((x, y) => (y.outside < x.outside - 1e-6 || (y.outside < x.outside + 1e-6 && y.rmsd < x.rmsd - 1e-6) ? y : x));
  return { map, searched };
}

/** What of each molecule takes part - the atoms not a chain's or water's, in an entry - and the atoms of the second the fit is to be of, where the chemist chose some. */
export type PairedBy = { first?: readonly number[]; second?: readonly number[]; on?: readonly number[] };

/**
 * The atoms of two molecules paired by their bonds (the header says how), `on` those of the second the fit is of: every atom but the
 * hydrogens where none are chosen - and the hydrogens too, where one is. Null where the two have fewer than three atoms in common; whether
 * the pairs fix a turn is the caller's to ask.
 */
export function boundAlike(first: PairedStructure, second: PairedStructure, by: PairedBy = {}): Paired | null {
  const orders = !first.ordersUnknown && !second.ordersUnknown;
  const has = (s: PairedStructure) => s.atoms.some((a) => isHydrogen(a.el));
  const byBonded = !orders && has(first) && has(second);
  const all = (s: PairedStructure) => s.atoms.map((_, i) => i);
  const [mine, theirs] = [by.first ?? all(first), by.second ?? all(second)];
  const chosen = by.on && new Set(by.on);
  const withHydrogens = !!by.on?.some((i) => isHydrogen(second.atoms[i].el));
  const graphs = (h: boolean) => [graphOf(second, theirs, h, orders), graphOf(first, mine, h, orders)] as const;
  const measuredOf = (g: Graph) => g.of.flatMap((i, k) => (!chosen || chosen.has(i) ? [k] : []));
  const fixes = (g: Graph, map: ArrayLike<number>, measured: readonly number[]) => fixesTurn(measured.filter((k) => map[k] >= 0).map((k) => point(g.at[k])));
  const said = (p: Graph, t: Graph, map: ArrayLike<number>, measured: readonly number[], basis: Paired["basis"], searched: boolean): Paired => ({
    pairs: measured.flatMap((k): [number, number][] => (map[k] >= 0 ? [[t.of[map[k]], p.of[k]]] : [])),
    rest: chosen ? p.of.flatMap((j, k): [number, number][] => (map[k] >= 0 && !chosen.has(j) ? [[t.of[map[k]], j]] : [])) : [],
    basis,
    opposite: oppositeIn(p, t, map).map((k) => p.of[k]),
    searched,
  });

  {
    const [p, t] = graphs(withHydrogens);
    const measured = measuredOf(p);
    const same = p.of.length ? sameOnto(p, t, byBonded, measured) : null;
    if (same) return said(p, t, same.map, measured, "same", same.searched);
  }

  // (not one constitution: the part in common - of all there is, or where that holds none of the atoms chosen, of those alone)
  const [p, t] = graphs(false);
  const tried = (whole: Graph): Paired | null => {
    const pairs = partsOf(whole)
      .filter((x) => x.length <= SHARED_MOST_ATOMS)
      .flatMap((x) => partsOf(t).filter((y) => y.length <= SHARED_MOST_ATOMS).map((y) => ({ x, y, most: Math.min(x.length, y.length) })))
      .filter(({ x }) => !chosen || x.some((k) => chosen.has(whole.of[k])))
      .sort((u, v) => v.most - u.most);
    let left = MOST_STEPS;
    let complete = true;
    let size = 3;
    let found: { p: Graph; t: Graph; map: ArrayLike<number>; measured: number[]; line: boolean; opposite: number; rmsd: number }[] = [];
    for (const { x, y, most } of pairs) {
      if (most < size) break;
      const [pp, tt] = [within(whole, x), within(t, y)];
      const measured = measuredOf(pp);
      // (a part alike as a whole is paired as one constitution is, all its ways looked at)
      const same = sameOnto(pp, tt, byBonded, measured);
      const part = same ? null : largestShared(pp, tt, byBonded, size, left);
      if (part) {
        left -= part.steps;
        complete &&= part.complete;
      }
      const way = same ?? (part!.ways.length ? wayTaken(pp, tt, part!.ways, byBonded, measured) : null);
      if (!way) {
        if (left <= 0) break;
        continue;
      }
      complete &&= way.searched;
      const { map } = way;
      const its = same ? x.length : part!.size;
      // (atoms in a line - an alkyne's - fix no turn: taken only where no other part is)
      const line = !fixes(pp, map, measured);
      if (line && found.length) continue;
      if (its > size || found[0]?.line) found = [];
      size = Math.max(size, its);
      found.push({ p: pp, t: tt, map, measured, line, opposite: oppositeIn(pp, tt, map).length, rmsd: apartBy(pp, tt, map, measured) });
    }
    if (!found.length) return null;
    const best = found.reduce((u, v) => (v.opposite < u.opposite || (v.opposite === u.opposite && v.rmsd < u.rmsd - 1e-6) ? v : u));
    return said(best.p, best.t, best.map, best.measured, "shared", complete);
  };
  const whole = tried(p);
  const chosenHeavy = chosen ? p.of.flatMap((i, k) => (chosen.has(i) ? [k] : [])) : [];
  if (!chosen || (whole && whole.pairs.length === chosenHeavy.length)) return whole;
  const alone = tried(within(p, chosenHeavy));
  return alone && (!whole || alone.pairs.length > whole.pairs.length) ? alone : whole;
}

/**
 * What the first of two molecules holds the other way round than the second, its atoms paired with the second's as `pairs` say: as they
 * stand in the coordinates given, so that a molecule changed since it was paired is judged as it is now. Double bonds are known where both
 * have their bonds' orders. `among`, the atoms of each that take part, as `PairedBy` has them.
 */
export function otherWayRound(first: PairedStructure, second: PairedStructure, pairs: readonly (readonly [number, number])[], among: Omit<PairedBy, "on"> = {}): OtherWayRound {
  const orders = !first.ordersUnknown && !second.ordersUnknown;
  const hydrogens = pairs.some(([, j]) => isHydrogen(second.atoms[j].el));
  const all = (s: PairedStructure) => s.atoms.map((_, i) => i);
  const [p, t] = [graphOf(second, among.second ?? all(second), hydrogens, orders), graphOf(first, among.first ?? all(first), hydrogens, orders)];
  const [inP, inT] = [new Map(p.of.map((i, k) => [i, k])), new Map(t.of.map((i, k) => [i, k]))];
  const map = new Int32Array(p.of.length).fill(-1);
  for (const [i, j] of pairs) {
    const [k, l] = [inP.get(j), inT.get(i)];
    if (k !== undefined && l !== undefined) map[k] = l;
  }
  return { centres: oppositeIn(p, t, map).map((k) => p.of[k]), doubles: orders ? doublesOpposite(p, t, map).map(([a, b]): [number, number] => [p.of[a], p.of[b]]) : [] };
}
