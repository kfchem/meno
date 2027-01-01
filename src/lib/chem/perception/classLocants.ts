/**
 * The numbers a natural product's class gives its atoms (docs/ATOM-MAPPING.md, *A natural product's own numbers*): taxane's 1 to 20,
 * cinchonan's 1 to 11 and 1' on, a steroid's with 18, 19 and the side chain. `moleculeLocants` is what the page numbers a molecule by -
 * *Locants*, *Renumber atoms*, and an atom's name in what is said of its configuration: the class's numbers where the molecule has a parent
 * skeleton of ./classSkeletons, else the systematic parent's (./locants). Names are made from ./locants alone and never ask here.
 *
 * Found by the graph: the whole skeleton, its atoms by element and its bonds of any order, in the molecule; lying in the molecule's largest
 * ring system and covering it, or two thirds of it and more where the rest is a bridge of one O, N or S, a ring fused on one bond, or a
 * ring on one atom. A bond the skeleton has not, between two of its atoms, only as the third side of a three-membered ring (9,19-cyclo).
 */
import type { ChemBond } from "./graph";
import { factsOf } from "./facts";
import { locants, locantsGiven, type Locant, type Locants, type LocantsInput } from "./locants";
import { volumeSign } from "./stereo/geometry";
import { volumeOfThree } from "./stereo/ties";
import type { Tetrahedral } from "./stereo/types";
import { CLASS_SKELETONS } from "./classSkeletons";

/** The configurations of a molecule's centres, by atom: as drawn, or as its atoms stand in 3D (`handsInSpace`). */
export type Hands = ReadonlyMap<number, Tetrahedral>;

type Skeleton = {
  name: string;
  els: string[];
  locant: (Locant | null)[];
  around: number[][];
  ring: boolean[];
  /** How many rings it has, and the atoms of its largest ring system. */
  rings: number;
  largest: number;
  /** Its atoms on a double bond, as the source draws it. */
  double: number[];
  hands: { at: number; three: number[]; volume: number }[];
  /** The order it is laid on in: each atom with its neighbours laid before it. */
  walk: { atom: number; earlier: number[] }[];
  /** Two ends alike on one atom: a gem-dimethyl, an isopropyl. */
  pairs: { at: number; ends: [number, number] }[];
};

/** Steps of the search one molecule may take, all skeletons together: past them it has the systematic numbers. */
const STEPS_BUDGET = 40_000;
/** Layings of one skeleton kept. */
const LAYINGS_KEPT = 256;
/** How much of the largest ring system the skeleton covers at least. */
const COVERED = 2 / 3;

/** The sign of the volume `three` span at a centre, seen from it, in that order; null where one of them is not its neighbour. */
export function threeFirst(t: Tetrahedral, three: readonly number[]): 1 | -1 | null {
  if (t.neighbours.length > 4 || three.some((x) => !t.neighbours.includes(x))) return null;
  return volumeOfThree(t.neighbours, t.volume, three);
}

/** Each centre's configuration as identity's input holds it: what the drawing says. */
export const handsDrawn = (input: { atoms: readonly { tetra?: Tetrahedral }[] }): Hands => new Map(input.atoms.flatMap((a, i) => (a.tetra ? [[i, a.tetra] as const] : [])));

/** Each centre's configuration as its atoms stand: every atom of four neighbours, by the volume its first three span. */
export function handsInSpace(places: readonly { x: number; y: number; z: number }[], bonds: readonly { a: number; b: number }[]): Hands {
  const around: number[][] = places.map(() => []);
  for (const b of bonds) {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const out = new Map<number, Tetrahedral>();
  around.forEach((ns, c) => {
    if (ns.length !== 4) return;
    const [p, q, r, from] = [...ns.slice(0, 3), c].map((n): [number, number, number] => [places[n].x, places[n].y, places[n].z]);
    const volume = volumeSign(p, q, r, from, 1e-3);
    if (volume) out.set(c, { neighbours: ns, volume });
  });
  return out;
}

function skeletonOf([name, , atomText, bondText, handText]: (typeof CLASS_SKELETONS)[number]): Skeleton {
  const words = atomText.split(" ").map((w) => w.split(":"));
  const at = new Map(words.map(([n], i) => [n, i]));
  const bonds: ChemBond[] = bondText.split(" ").map((w) => {
    const [a, b] = w.split(/[-=]/);
    return { a: at.get(a)!, b: at.get(b)!, order: w.includes("=") ? 2 : 1 };
  });
  const els = words.map(([, el]) => el ?? "C");
  const facts = factsOf({ atoms: els.map((el) => ({ el })), bonds });
  const around = facts.around.map((ns) => [...ns]);
  const ring = els.map((_, i) => facts.ringsAt[i].length > 0);
  const laid = new Set<number>();
  const walk: Skeleton["walk"] = [];
  const earlier = (i: number) => around[i].filter((j) => laid.has(j));
  while (walk.length < els.length) {
    // (the next: an atom most bound to those laid - a ring closed early - then of the ring, then of the most bonds)
    let best = -1;
    const better = (i: number, j: number) => earlier(i).length - earlier(j).length || Number(ring[i]) - Number(ring[j]) || around[i].length - around[j].length;
    for (let i = 0; i < els.length; i++) if (!laid.has(i) && (best < 0 || better(i, best) > 0)) best = i;
    walk.push({ atom: best, earlier: earlier(best) });
    laid.add(best);
  }
  const ends = (i: number) => around[i].filter((j) => around[j].length === 1 && els[j] === "C");
  return {
    name,
    els,
    locant: words.map(([n]) => (n.startsWith("?") ? null : n.includes("^") ? { base: n.split("^")[0], sup: n.split("^")[1] } : { base: n })),
    around,
    ring,
    rings: bonds.length - els.length + 1,
    largest: Math.max(...facts.ringSystems.map((s) => s.atoms.length)),
    double: [...new Set(bonds.flatMap((b) => (b.order === 2 ? [b.a, b.b] : [])))],
    hands: !handText ? [] : handText.split(" ").map((w) => {
      const [c, rest] = w.split(":");
      return { at: at.get(c)!, three: rest.slice(0, -1).split(",").map((n) => at.get(n)!), volume: rest.endsWith("+") ? 1 : -1 };
    }),
    walk,
    pairs: els.flatMap((_, i) => (ends(i).length === 2 ? [{ at: i, ends: ends(i) as [number, number] }] : [])),
  };
}

let made: Skeleton[] | null = null;
/** The skeletons, the largest first, in the order of the table among those of one size. */
const skeletons = (): Skeleton[] => (made ??= CLASS_SKELETONS.map(skeletonOf).sort((p, q) => q.els.length - p.els.length));

/** Lists of places compared as IUPAC's sets of locants are: at the first point of difference the lower is first; a place more before none. */
function lower(p: readonly number[], q: readonly number[]): number {
  for (let i = 0; i < Math.max(p.length, q.length); i++) {
    const d = (p[i] ?? Infinity) - (q[i] ?? Infinity);
    if (d && !Number.isNaN(d)) return d;
  }
  return 0;
}

/** Of `all`, those no other is better than, by `compare` (below 0: the first is better). */
function bestOf<T>(all: readonly T[], compare: (p: T, q: T) => number): T[] {
  let out: T[] = [];
  for (const x of all) {
    const d = out.length ? compare(x, out[0]) : 0;
    if (d < 0) out = [x];
    else if (d === 0) out.push(x);
  }
  return out;
}

/** The class numbers of one connected molecule's atoms, by atom: null for a skeleton's atom that has none, or is not told from another; null, where no skeleton is its parent. */
export function classNumbers(input: LocantsInput, hands: Hands = new Map()): ReadonlyMap<number, Locant | null> | null {
  const facts = factsOf(input);
  const heavy = input.atoms.map((a) => a.el !== "H");
  const count = heavy.filter(Boolean).length;
  const size = Math.max(0, ...facts.ringSystems.map((s) => s.atoms.length));
  const rings = facts.rings.length;
  const possible = skeletons().filter((s) => s.els.length <= count && s.rings <= rings && s.largest <= size && s.els.length >= COVERED * size);
  if (!possible.length) return null;
  const els = new Map<string, number>();
  input.atoms.forEach((a) => els.set(a.el, (els.get(a.el) ?? 0) + 1));
  const around = facts.around.map((ns, i) => (heavy[i] ? ns.filter((j) => heavy[j]) : []));
  const inRing = input.atoms.map((_, i) => facts.ringsAt[i].length > 0);
  let steps = 0;

  const layings = (s: Skeleton): number[][] => {
    const out: number[][] = [];
    const image = s.els.map(() => -1);
    const used = new Set<number>();
    const lay = (k: number): void => {
      if (out.length >= LAYINGS_KEPT || steps > STEPS_BUDGET) return;
      if (k === s.walk.length) {
        if (covers(s, image, used)) out.push([...image]);
        return;
      }
      const { atom, earlier } = s.walk[k];
      const from = earlier.length ? around[image[earlier[0]]] : input.atoms.map((_, i) => i);
      for (const a of from) {
        steps++;
        if (used.has(a) || input.atoms[a].el !== s.els[atom] || around[a].length < s.around[atom].length || (s.ring[atom] && !inRing[a])) continue;
        if (!earlier.every((e) => around[a].includes(image[e]))) continue;
        image[atom] = a;
        used.add(a);
        lay(k + 1);
        used.delete(a);
      }
      image[atom] = -1;
    };
    lay(0);
    return out;
  };

  /** Whether a laying covers the largest ring system, as the header says. */
  const covers = (s: Skeleton, image: readonly number[], used: ReadonlySet<number>): boolean => {
    if (!facts.ringSystems.some((y) => y.atoms.length === size && y.atoms.filter((a) => used.has(a)).length >= COVERED * size)) return false;
    const place = new Map(image.map((a, i) => [a, i]));
    for (const a of image) {
      for (const b of around[a]) {
        if (b < a || !used.has(b) || s.around[place.get(a)!].includes(place.get(b)!)) continue;
        if (!around[a].some((x) => used.has(x) && around[b].includes(x))) return false;
      }
    }
    for (const system of facts.ringSystems) {
      if (!system.atoms.some((a) => used.has(a))) continue;
      const rest = new Set(system.atoms.filter((a) => !used.has(a)));
      while (rest.size) {
        const first = rest.values().next().value!;
        rest.delete(first);
        const part = [first];
        const on = new Set<number>();
        for (let k = 0; k < part.length; k++) {
          for (const b of around[part[k]]) {
            if (used.has(b)) on.add(b);
            else if (rest.delete(b)) part.push(b);
          }
        }
        if (on.size < 2 || (part.length === 1 && ["O", "N", "S"].includes(input.atoms[first].el))) continue;
        const [p, q] = [...on];
        if (on.size > 2 || !around[p].includes(q)) return false;
      }
    }
    return true;
  };

  /** How many centres stand as the skeleton's do, or as its mirror image's, whichever are more. */
  const alike = (s: Skeleton, image: readonly number[]): number => {
    let [same, other] = [0, 0];
    for (const h of s.hands) {
      const t = hands.get(image[h.at]);
      const v = t ? threeFirst(t, h.three.map((i) => image[i])) : null;
      if (v) v === h.volume ? same++ : other++;
    }
    return Math.max(same, other);
  };

  let found: { s: Skeleton; all: number[][]; score: number } | null = null;
  for (const s of possible) {
    if (found && s.els.length < found.s.els.length) break;
    if (["N", "O"].some((el) => s.els.filter((e) => e === el).length > (els.get(el) ?? 0))) continue;
    const all = layings(s);
    if (steps > STEPS_BUDGET) return null;
    if (!all.length) continue;
    const score = Math.max(...all.map((x) => alike(s, x)));
    if (!found || score > found.score) found = { s, all, score };
  }
  if (!found) return null;
  const { s } = found;
  const ringAtoms = s.els.map((_, i) => i).filter((i) => s.ring[i]);
  const ringSet = (x: readonly number[]) => new Set(ringAtoms.map((i) => x[i]));
  // (the skeleton twice in one molecule: two parents, of which neither leads)
  const first = ringSet(found.all[0]);
  if (found.all.some((x) => ringAtoms.every((i) => !first.has(x[i])))) return null;

  const order = new Map<string, number>();
  for (const b of input.bonds) for (const k of [`${b.a},${b.b}`, `${b.b},${b.a}`]) order.set(k, b.order);
  const unsaturated = (a: number) => around[a].some((b) => order.get(`${a},${b}`) !== 1);
  const hetero = (a: number) => around[a].some((b) => input.atoms[b].el !== "C");
  /** The places, low first, of the skeleton's atoms that `has`. */
  const places = (x: readonly number[], has: (a: number, used: ReadonlySet<number>) => boolean) => {
    const used = new Set(x);
    return ringAtoms.filter((i) => has(x[i], used));
  };
  const double = (x: readonly number[]) => s.double.filter((i) => unsaturated(x[i])).length;
  let best = bestOf(found.all, (p, q) => alike(s, q) - alike(s, p));
  best = bestOf(best, (p, q) => double(q) - double(p));
  best = bestOf(best, (p, q) => lower(places(p, (a, used) => around[a].some((b) => !used.has(b) && input.atoms[b].el !== "C")), places(q, (a, used) => around[a].some((b) => !used.has(b) && input.atoms[b].el !== "C"))));
  best = bestOf(best, (p, q) => lower(places(p, unsaturated), places(q, unsaturated)));
  best = bestOf(best, (p, q) => lower(places(p, (a, used) => around[a].some((b) => !used.has(b))), places(q, (a, used) => around[a].some((b) => !used.has(b)))));
  const x = best[0];
  const mine = ringSet(x);
  // (on two sets of ring atoms, and nothing to choose by)
  if (best.some((y) => ringAtoms.some((i) => !mine.has(y[i])))) return null;

  const pairOf = new Map(s.pairs.flatMap((p) => [[p.ends[0], p.ends[1]], [p.ends[1], p.ends[0]]] as const));
  const untold = new Set<number>();
  for (const y of best) {
    const turned = ringAtoms.some((i) => x[i] !== y[i]);
    // (the ring system the other way round: either is right where the molecule is symmetrical so, and not told where it is not)
    if (turned && input.orbits && ringAtoms.every((i) => input.orbits![x[i]] === input.orbits![y[i]])) continue;
    const at = new Map(y.map((a, i) => [a, i]));
    x.forEach((a, i) => at.get(a) !== i && at.get(a) !== pairOf.get(i) && untold.add(i));
  }
  for (const { at, ends } of s.pairs) {
    const [p, q] = ends;
    const swapped = [...x];
    [swapped[p], swapped[q]] = [x[q], x[p]];
    if (alike(s, swapped) < alike(s, x)) continue;
    // (an isopropyl of a side chain, which the class has in no hand: the double bond low, then the substituent)
    const said = (i: number) => (order.get(`${x[at]},${x[i]}`) === 2 ? 2 : hetero(x[i]) ? 1 : 0);
    const chain = !s.ring[at] && !s.hands.some((h) => h.at === at);
    if (!chain || said(p) === said(q)) ends.forEach((i) => untold.add(i));
    else if (said(q) > said(p)) [x[p], x[q]] = [x[q], x[p]];
  }
  return new Map(x.map((a, i) => [a, untold.has(i) ? null : s.locant[i]]));
}

/** The numbers of one connected molecule: its class's where it has a parent skeleton, else its systematic parent's, the principal group leading. */
export function moleculeLocants(input: LocantsInput, hands?: Hands): Locants {
  const own = classNumbers(input, hands);
  return own ? locantsGiven(input, own) : locants(input, 2);
}
