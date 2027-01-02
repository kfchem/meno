/**
 * Whether a structure is built on a skeleton the chapter on natural products names (P-101.2.7), or is an amide, a nitrile or the like of an amino
 * acid (P-103.2.7, P-103.2.8): there a systematic name and one on the natural parent stand side by side, and neither is said to be the preferred one (P-100).
 */
import type { IdentityInput } from "../identity";
import { stereoparentOf } from "./stereoparents";
import { END_GROUPS } from "./table/carotenes";
import { NAMED_SKELETONS } from "./table/lactamsAndProstanes";
import { CHAIN_OF_CAROTENE, ENDS_LEFT_OUT, MORE_SKELETONS, SMALL } from "./table/namedSkeletons";
import { NATURAL_PARENTS } from "./table/naturalParents";

type Near = { to: number; order: number }[][];
const nearOf = (m: IdentityInput): Near => {
  const near: Near = m.atoms.map(() => []);
  for (const b of m.bonds) { near[b.a].push({ to: b.b, order: b.order }); near[b.b].push({ to: b.a, order: b.order }); }
  return near;
};
/** The atoms reached from one, by the steps allowed. */
function reached(near: Near, from: number, by: (a: number, b: number) => boolean): Set<number> {
  const seen = new Set([from]);
  for (const x of seen) for (const n of near[x]) if (by(x, n.to)) seen.add(n.to);
  return seen;
}
/** Whether a bond is in a ring of the atoms let through. */
const ringBond = (near: Near, a: number, b: number, through: (x: number) => boolean = () => true) => reached(near, a, (x, y) => through(y) && !(x === a && y === b) && !(x === b && y === a)).has(b);

type Skeleton = { els: string[]; near: number[][]; /** Its atoms, each after one it is bound to. */ order: number[]; inRing: (a: number, b: number) => boolean; menthane?: boolean; /** The bonds of a flavan's ring with O that are in no other ring of carbon: with a benzene ring there it is a xanthene. */ alone?: [number, number][] };
function skeletonOf(els: string[], bonds: readonly { a: number; b: number }[]): Skeleton {
  const near: Near = els.map(() => []);
  for (const { a, b } of bonds) { near[a].push({ to: b, order: 1 }); near[b].push({ to: a, order: 1 }); }
  const most = near.reduce((best, n, i) => (n.length > near[best].length ? i : best), 0);
  const rings = new Set(bonds.filter(({ a, b }) => ringBond(near, a, b)).flatMap(({ a, b }) => [`${a} ${b}`, `${b} ${a}`]));
  return { els, near: near.map((n) => n.map((x) => x.to)), order: [...reached(near, most, () => true)], inRing: (a, b) => rings.has(`${a} ${b}`) };
}
function byWords(words: string): Skeleton {
  const at = new Map<string, number>();
  const put = (l: string) => at.get(l) ?? (at.set(l, at.size), at.size - 1);
  const bonds = words.split(" ").map((w) => w.split(/[-=]/)).map(([a, b]) => ({ a: put(a), b: put(b) }));
  return { ...skeletonOf([...at.keys()].map((l) => /^[A-Z][a-z]?/.exec(l)?.[0] ?? "C"), bonds), ...(at.has("8a") ? { alone: [[at.get("2")!, at.get("3")!], [at.get("3")!, at.get("4")!]] as [number, number][] } : {}) };
}
function named(name: string, out: readonly string[] = []): Skeleton {
  const p = stereoparentOf(name, [])!;
  const kept = p.els.flatMap((_, i) => (out.includes(p.locants[i]) ? [] : [i]));
  return skeletonOf(kept.map((i) => p.els[i]), p.bonds.filter((b) => kept.includes(b.a) && kept.includes(b.b)).map((b) => ({ a: kept.indexOf(b.a), b: kept.indexOf(b.b) })));
}
let all: Skeleton[] | null = null;
const skeletons = () => (all ??= [
  ...Object.entries(MORE_SKELETONS).map(([name, words]) => ({ ...byWords(words), menthane: name === "menthane" })),
  ...NATURAL_PARENTS.map((r) => named(r.stereoparent!)),
  ...NAMED_SKELETONS.flatMap(([name]) => (ENDS_LEFT_OUT[name] ?? [[]]).map((out) => named(name, out))),
  ...Object.values(END_GROUPS).map((e) => byWords(`${e.bonds.join(" ")} ${e.ring ? CHAIN_OF_CAROTENE.withRing : CHAIN_OF_CAROTENE.open}`)),
]);

export function onNamedSkeleton(m: IdentityInput): boolean {
  const near = nearOf(m);
  const count = (els: readonly string[], el: string) => els.filter((e) => e === el).length;
  const have = m.atoms.map((a) => a.el);
  // (an oxygen between two places is a bridge of its own on the parent, P-101.5.2: a ring through it is none of the skeleton's)
  const closed = new Map<string, boolean>();
  const inRing = (a: number, b: number) => {
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    if (!closed.has(key)) closed.set(key, ringBond(near, a, b, (x) => have[x] !== "O"));
    return closed.get(key)!;
  };
  return skeletons().some((s) => {
    if ([...new Set(s.els)].some((el) => count(have, el) < count(s.els, el))) return false;
    const on = new Map<number, number>();
    const fits = () => {
      const image = new Set(on.values());
      if (s.alone?.some(([x, y]) => reached(near, on.get(x)!, (p, q) => !(p === on.get(x) && q === on.get(y)) && (q === on.get(y) || (!image.has(q) && have[q] !== "O"))).has(on.get(y)!))) return false;
      if (s.els.length > SMALL) return true;
      const ring = s.order.filter((x) => s.near[x].some((y) => s.inRing(x, y))).map((x) => on.get(x)!);
      if (s.menthane && m.bonds.filter((b) => b.order !== 1 && ring.includes(b.a) && ring.includes(b.b)).length > 2) return false;
      return [...reached(near, ring[0], (x, y) => ringBond(near, x, y))].every((x) => image.has(x));
    };
    const lay = (k: number): boolean => {
      if (k === s.order.length) return fits();
      const x = s.order[k];
      const laid = s.near[x].filter((y) => on.has(y));
      const used = new Set(on.values());
      for (const a of laid.length ? near[on.get(laid[0])!].map((n) => n.to) : m.atoms.map((_, i) => i)) {
        if (used.has(a) || have[a] !== s.els[x] || near[a].length < s.near[x].length) continue;
        if (!laid.every((y) => near[a].some((n) => n.to === on.get(y)) && (s.inRing(x, y) || !inRing(a, on.get(y)!)))) continue;
        on.set(x, a);
        if (lay(k + 1)) return true;
        on.delete(x);
      }
      return false;
    };
    return lay(0);
  });
}

/** An amide, hydrazide, halide, lactone, nitrile or aldehyde of an amino acid with its N beside the acid's carbon, or of beta-alanine, or an ester of aspartic or glutamic acid; not where an acid or ester of another part is the senior one. */
export function ofAminoAcid(m: IdentityInput): boolean {
  const near = nearOf(m);
  const el = (i: number) => m.atoms[i].el;
  const acyl = (i: number) => el(i) === "C" && near[i].some((n) => n.order === 2 && el(n.to) === "O");
  const carbons = (i: number) => near[i].filter((n) => el(n.to) === "C");
  const looped = (i: number) => near[i].some((n) => ringBond(near, i, n.to));
  const amine = (i: number) => el(i) === "N" && !m.atoms[i].charge && near[i].every((n) => n.order === 1 && el(n.to) !== "N");
  return m.atoms.some((_, c) => {
    if (carbons(c).length !== 1 || !(acyl(c) || (el(c) === "C" && near[c].some((n) => n.order === 3 && el(n.to) === "N")))) return false;
    const a = carbons(c)[0].to;
    // (the acid itself and its open esters have names of their own, said where these are built; but the esters of aspartic and glutamic acid, P-103.2.6)
    if (near[c].some((n) => n.order === 1 && el(n.to) === "O" && !ringBond(near, c, n.to))) {
      const chain = (x: number, from: number) => (near[x].every((n) => n.order === 1) ? carbons(x).map((n) => n.to).filter((y) => y !== from) : []);
      const acid = (x: number) => acyl(x) && near[x].some((n) => n.order === 1 && el(n.to) === "O");
      return !looped(a) && near[a].some((n) => amine(n.to)) && chain(a, c).some((b) => chain(b, a).some((g) => acid(g) || chain(g, b).some(acid)));
    }
    if (near[a].some((n) => n.order !== 1)) return false;
    // (proline's ring and homoserine's lactone are the rings with a name of their own, Tables 10.4 and 10.5)
    const five = (from: number, without: number) => near[from].some((n) => n.to !== without && near[n.to].some((o) => o.to !== from && carbons(o.to).some((p) => p.to !== n.to && near[p.to].some((q) => q.to === a && p.to !== from))));
    const beside = near[a].filter((n) => amine(n.to)).some(({ to: n }) => {
      if (ringBond(near, a, n)) return !ringBond(near, a, c) && carbons(n).some((x) => x.to !== a && carbons(x.to).some((y) => carbons(y.to).some((z) => z.to !== x.to && z.to !== a && near[z.to].some((w) => w.to === a))));
      return !looped(n) && (!looped(a) || (ringBond(near, a, c) && near[c].some((o) => el(o.to) === "O" && o.order === 1) && five(c, a)));
    });
    const beta = near[a].length === 2 && !looped(a) && carbons(a).some(({ to: b }) => b !== c && near[b].length === 2 && near[b].some((n) => amine(n.to) && !looped(n.to)));
    if (!beside && !beta) return false;
    const own = reached(near, a, (_x, y) => el(y) === "C");
    return m.atoms.every((_a, x) => own.has(x) || !acyl(x) || !near[x].some((n) => n.order === 1 && el(n.to) === "O" && !near[x].some((o) => el(o.to) === "N")));
  });
}
