/**
 * The atoms of a drawing matched to those of another drawing of the same structure (docs/LAYOUT-2D.md, *A complex put down*): what lays a
 * complex the chemist has on the page as the drawing kept of it (./cleanUp `asKept`) needs to know which atom is which. Pure.
 */
import { canonicalPlaces } from "../../../../lib/chem/identity";
import type { Model } from "../store/types";
import { readAs, undrawnHydrogens } from "./drawing";
import { structureInputOf } from "./identityOf";

/** Each atom of the one drawing, by id, to the atom of the other it is. */
export type Matched = ReadonlyMap<number, number>;

/** How many atoms are tried before a match by how the drawings lie is given up: many times the atoms of any complex kept. */
const MOST_TRIED = 5000;

/** A drawing read for matching: its atoms by place, those bonded to each - a haptic bond's star to every atom it stands for -, and what each is. */
type Read = { ids: number[]; near: number[][]; of: string[]; at: { x: number; y: number }[] };

function readFor(m: Model): Read {
  const index = new Map(m.atoms.map((a, i) => [a.id, i]));
  const near = m.atoms.map((): number[] => []);
  const join = (p: number | undefined, q: number | undefined) => {
    if (p == null || q == null || near[p].includes(q)) return;
    near[p].push(q);
    near[q].push(p);
  };
  for (const b of m.bonds) {
    join(index.get(b.a), index.get(b.b));
    const star = m.atoms[index.get(b.a) ?? -1]?.el === "*" ? b.a : b.b;
    for (const e of b.endpoints ?? []) join(index.get(star), index.get(e));
  }
  const hs = undrawnHydrogens(m);
  const mid = (of: (a: Model["atoms"][number]) => number) => m.atoms.reduce((t, a) => t + of(a), 0) / m.atoms.length;
  const [x, y] = [mid((a) => a.x), mid((a) => a.y)];
  return {
    ids: m.atoms.map((a) => a.id),
    near,
    of: m.atoms.map((a, i) => [readAs(a), a.charge ?? 0, a.isotope ?? 0, a.radical ?? "", hs.get(a.id) ?? 0, near[i].length].join()),
    at: m.atoms.map((a) => ({ x: a.x - x, y: a.y - y })),
  };
}

/** What each atom of the two is, told by what is round it, and round that, until nothing more is told: the same number, the same surroundings. Null where the two do not have as many of each. */
function toldApart(p: Read, q: Read): [number[], number[]] | null {
  const known = new Map<string, number>();
  const number = (said: string) => known.get(said) ?? (known.set(said, known.size), known.size - 1);
  let [a, b] = [p.of.map(number), q.of.map(number)];
  const alike = () => [...a].sort((u, v) => u - v).join() === [...b].sort((u, v) => u - v).join();
  for (let kinds = 0; ; ) {
    if (!alike()) return null;
    const now = new Set(a).size;
    if (now === kinds) return [a, b];
    kinds = now;
    const on = (r: Read, of: number[]) => r.near.map((n, i) => number(`${of[i]}:${n.map((j) => of[j]).sort((u, v) => u - v).join()}`));
    [a, b] = [on(p, a), on(q, b)];
  }
}

/** Each atom of `p` to one of `q` with the same atoms round it, the nearest first where several would do. Null where none is found in so many tries. */
function nearest(p: Read, q: Read): number[] | null {
  const told = toldApart(p, q);
  if (!told) return null;
  const [kind, other] = told;
  const count = new Map<number, number>();
  for (const k of kind) count.set(k, (count.get(k) ?? 0) + 1);
  // (from the atom least like another on, each next to one already matched; a part joined to none of them, from its own such atom)
  const order: number[] = [];
  const taken = new Set<number>();
  const rarest = kind.map((_, i) => i).sort((i, j) => count.get(kind[i])! - count.get(kind[j])! || i - j);
  for (const start of rarest) {
    if (taken.has(start)) continue;
    taken.add(start);
    order.push(start);
    for (let k = order.length - 1; k < order.length; k++) {
      for (const j of p.near[order[k]]) {
        if (taken.has(j)) continue;
        taken.add(j);
        order.push(j);
      }
    }
  }
  const to: number[] = kind.map(() => -1);
  const used = new Set<number>();
  const off = (i: number, j: number) => (p.at[i].x - q.at[j].x) ** 2 + (p.at[i].y - q.at[j].y) ** 2;
  let tries = 0;
  const next = (k: number): boolean => {
    if (k === order.length) return true;
    const i = order[k];
    const beside = p.near[i].filter((j) => to[j] >= 0);
    const from = beside.length ? q.near[to[beside[0]]] : other.map((_, j) => j);
    const fits = from.filter((j) => other[j] === kind[i] && !used.has(j) && beside.every((b) => q.near[to[b]].includes(j)));
    for (const j of fits.sort((u, v) => off(i, u) - off(i, v))) {
      if (++tries > MOST_TRIED) return false;
      to[i] = j;
      used.add(j);
      if (next(k + 1)) return true;
      used.delete(j);
      to[i] = -1;
    }
    return false;
  };
  return next(0) ? to : null;
}

/** Each atom of `p` to the one of `q` identity writes in its place, every configuration that of the other; of the ways the structure's own symmetry gives, one near how the two lie. Null where identity does not say. */
function byIdentity(m: Model, n: Model, p: Read, q: Read): number[] | null {
  const [a, b] = [canonicalPlaces(structureInputOf(m).input), canonicalPlaces(structureInputOf(n).input)];
  if (!a || !b || a.text !== b.text) return null;
  const there = new Map(b.places.map((place, j) => [place, j]));
  let to = a.places.map((place) => there.get(place) ?? -1);
  const own = p.ids.map((_, i) => i);
  if (own.some((i) => !(to[i] >= 0 && to[i] < q.ids.length))) return null;
  const off = (by: number[]) => own.reduce((t, i) => t + (p.at[i].x - q.at[by[i]].x) ** 2 + (p.at[i].y - q.at[by[i]].y) ** 2, 0);
  for (let far = off(to), nearer = true; nearer; ) {
    nearer = false;
    for (const g of a.automorphisms) {
      const turned = to.map((_, i) => to[g[i]]);
      if (own.some((i) => turned[i] >= q.ids.length) || off(turned) >= far - 1e-9) continue;
      [to, far, nearer] = [turned, off(turned), true];
    }
  }
  return to.slice(0, own.length);
}

/**
 * The ways the atoms of `m` may be those of `n`, two drawings of one structure with every group drawn out, the likeliest first: as the two lie, each atom
 * to one near it with the same atoms round it - so that what stands as `n` has it stays where it is -, and as identity writes both, which keeps every
 * configuration. Which of them says the configurations is for who asks to see.
 */
export function* matchesOf(m: Model, n: Model): Generator<Matched> {
  if (m.atoms.length !== n.atoms.length) return;
  const [p, q] = [readFor(m), readFor(n)];
  const ids = (to: number[] | null): Matched[] => (to ? [new Map(to.map((j, i) => [p.ids[i], q.ids[j]]))] : []);
  yield* ids(nearest(p, q));
  yield* ids(byIdentity(m, n, p, q));
}
