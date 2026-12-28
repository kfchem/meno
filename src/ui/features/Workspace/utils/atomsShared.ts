/**
 * Which atom of one structure is which of another it becomes (./becoming): what a chemist sees stay as the one goes over into the other.
 * Pure, and worked out off the thread the drawing runs on where it takes long (./atomsSharedOff).
 */
import { aromaticForm } from "../../../../lib/chem/perception/aromatic";
import { readAs } from "../../../../lib/layout/drawingOf";
import { changesOf, commonAtoms, CORE_LEAST_SHARE, CORE_MOST_ATOMS, CORE_MOST_STEPS, fitOnto, fitted, lessChanged, matchedAtoms, sameAtoms, type Fit, type MatchDrawing } from "../../../../lib/layout/morph";
import type { Atom, Bond } from "../store/types";
import { matchedTogether } from "./atomsTogether";

/** A structure, or a few, as they are drawn. `each`, of several that become one together: which of them each atom is of, from 0. */
export type Part = { atoms: readonly Atom[]; bonds: readonly Bond[]; each?: readonly number[] };

/** Several structures as they become one together. */
export const together = (parts: readonly Part[]): Part =>
  parts.length === 1 ? parts[0] : { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds), each: parts.flatMap((p, k) => p.atoms.map(() => k)) };

export const drawing = (p: Part): MatchDrawing => {
  const at = new Map(p.atoms.map((a, i) => [a.id, i]));
  return {
    atoms: p.atoms.map((a) => ({ el: readAs(a), ...(a.charge ? { charge: a.charge } : {}), x: a.x, y: a.y })),
    bonds: p.bonds.flatMap((b) => (at.has(b.a) && at.has(b.b) ? [{ a: at.get(b.a)!, b: at.get(b.b)!, order: b.order }] : [])),
  };
};

/** A drawing with every bond single: which atoms are joined, and by how much not said. */
const single = (d: MatchDrawing): MatchDrawing => ({ ...d, bonds: d.bonds.map((b) => ({ ...b, order: 1 })) });

/** What is read of a drawing once, however many ways of matching it are looked at: which atoms are beside each, and which are an acyl's carbon. */
type Read = { near: number[][]; acyl: boolean[] };
const reads = new WeakMap<MatchDrawing, Read>();
const readOnce = (d: MatchDrawing): Read => {
  const had = reads.get(d);
  if (had) return had;
  const near: number[][] = d.atoms.map(() => []);
  const acyl = d.atoms.map(() => false);
  for (const b of d.bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
    if (b.order === 2) for (const [c, x] of [[b.a, b.b], [b.b, b.a]]) if (d.atoms[c].el === "C" && ["O", "S"].includes(d.atoms[x].el)) acyl[c] = true;
  }
  const now = { near, acyl };
  reads.set(d, now);
  return now;
};
const neighbours = (d: MatchDrawing) => readOnce(d).near;

/** The fit of the second's atoms onto their atoms in the first. */
export const fitOf = (a: MatchDrawing, b: MatchDrawing, of: readonly number[]): Fit => {
  const pairs = of.flatMap((i, j) => (i >= 0 ? [[i, j] as const] : []));
  return fitOnto(
    pairs.map(([, j]) => b.atoms[j]),
    pairs.map(([i]) => a.atoms[i]),
  );
};

/** What has no atom in the second goes nowhere. */
const STAYS: Fit = { mirror: 1, cos: 1, sin: 0, from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, off: 0 };

/** `fitOf`, of each of several structures (`each`) by itself: every one goes to its own part of the second its own way. */
export const fitsOf = (a: MatchDrawing, b: MatchDrawing, of: readonly number[], each?: readonly number[]): Fit[] =>
  each
    ? [...new Set(each)].map((k) => {
        const its = of.map((i) => (i >= 0 && each[i] === k ? i : -1));
        return its.some((i) => i >= 0) ? fitOf(a, b, its) : STAYS;
      })
    : [fitOf(a, b, of)];

/** Every bond of a drawing by its two atoms, either first: its order, one of a ring whose double bonds are drawn either way as such (lib/chem/identity `aromaticForm`). */
export function ordersOf(d: MatchDrawing): Map<string, number> {
  const form = aromaticForm(d);
  return new Map(form.bonds.flatMap((b) => [[`${b.a} ${b.b}`, b.order] as const, [`${b.b} ${b.a}`, b.order] as const]));
}

/** How far from each other two atoms may lie and still be in one place, in bonds; and how many ways of laying the one drawing on the other are looked at. */
const ONE_PLACE = 0.1;
const LAID_WAYS = 8;

/**
 * Which atom of `p` each atom of `q` is as the two lie: those in one place - the one drawing moved whole, not turned, to where most are
 * - of one element, and bonded alike to another such. So a copy that was edited keeps all that was left as it was, whatever became of a
 * bond in the middle of it, and however long a chain it is. Of ways as good, the one that moves the least.
 */
function asTheyLie(p: MatchDrawing, q: MatchDrawing): number[] | null {
  const long = p.bonds.map((b) => Math.hypot(p.atoms[b.a].x - p.atoms[b.b].x, p.atoms[b.a].y - p.atoms[b.b].y)).sort((x, y) => x - y)[p.bonds.length >> 1];
  if (!long) return null;
  const off = ONE_PLACE * long;
  const ways = new Map<string, { n: number; x: number; y: number }>();
  for (const v of q.atoms)
    for (const u of p.atoms) {
      if (u.el !== v.el || u.el === "H") continue;
      const [x, y] = [v.x - u.x, v.y - u.y];
      const key = `${Math.round(x / off)} ${Math.round(y / off)}`;
      const way = ways.get(key);
      if (way) way.n++;
      else ways.set(key, { n: 1, x, y });
    }
  const far = (w: { x: number; y: number }) => Math.hypot(w.x, w.y);
  const [had, has] = [ordersOf(p), ordersOf(q)];
  const near = neighbours(q);
  let best: { of: number[]; n: number; far: number } | null = null;
  for (const w of [...ways.values()].sort((x, y) => y.n - x.n || far(x) - far(y)).slice(0, LAID_WAYS)) {
    const under = q.atoms.map((v) => p.atoms.findIndex((u) => u.el === v.el && Math.hypot(u.x + w.x - v.x, u.y + w.y - v.y) < off));
    const of = under.map((i, j) => (i >= 0 && near[j].some((k) => under[k] >= 0 && had.get(`${i} ${under[k]}`) === has.get(`${j} ${k}`)) && under.indexOf(i) === j ? i : -1));
    const n = of.filter((i) => i >= 0).length;
    if (!best || n > best.n || (n === best.n && far(w) < best.far - 1e-9)) best = { of, n, far: far(w) };
  }
  return best && best.of;
}

/** Two structures as their match reads them: each as it lies, and which atom of the first each of the second's is said to be, by their places, -1 for one of which nothing is said (`said`; null: of none). The first may be several structures (`each`, as `Part` has it). Plain data, as a worker is sent it. */
export type SharedAsked = { p: MatchDrawing; q: MatchDrawing; said: number[] | null; each?: readonly number[] };

/** Two parts as they are matched: `said`, the atom of `a` an atom of `b` is, by id. */
export function sharedAsked(a: Part, b: Part, said?: ReadonlyMap<number, number> | null): SharedAsked {
  const at = new Map(a.atoms.map((x, i) => [x.id, i]));
  const taken = new Set<number>();
  return {
    p: drawing(a),
    q: drawing(b),
    ...(a.each ? { each: a.each } : {}),
    said: said?.size
      ? b.atoms.map((x) => {
          const i = at.get(said.get(x.id) ?? NaN) ?? -1;
          if (i < 0 || taken.has(i)) return -1;
          taken.add(i);
          return i;
        })
      : null,
  };
}

/**
 * Which atom of `a` each atom of `b` is, by their places in the two lists, -1 for one that `a` has none for; null where the two share
 * too little (lib/layout/morph `CORE_LEAST_SHARE` of the smaller) to become one another atom for atom. What the chemist said of them
 * comes first (`said`: the atom of `a` an atom of `b` is, by id - an atom map between the two); else Meno's match (lib/layout/morph
 * `matchedAtoms`; where that is too little, all of them, the same atoms joined alike but by other bonds - an alkyne and its alkene), or
 * what lies in one place in both (`asTheyLie`) where that is as much and changes no more bonds, nothing of it moving. And from either an atom
 * on: beside two that are one, two of one element left over are one too - the O of a C=O and of the C-OH it becomes -, those nearest one
 * another first. And where a bond is broken, or made, between two atoms both have, it is the one the reaction breaks (`asReacts`).
 * Of several that become one together, all their atoms are matched at once (./atomsTogether), and what they share is told as of one.
 */
export const atomsShared = (a: Part, b: Part, said?: ReadonlyMap<number, number> | null): number[] | null => sharedIn(sharedAsked(a, b, said));

/** `atomsShared`, of two as they are matched: a core looked for in structures of up to `most` atoms other than hydrogens, so many as there is time for where it is worked out. */
export function sharedIn({ p, q, said, each }: SharedAsked, most = CORE_MOST_ATOMS): number[] | null {
  const heavy = (d: MatchDrawing) => d.atoms.filter((x) => x.el !== "H").length;
  const least = Math.max(2, CORE_LEAST_SHARE * Math.min(heavy(p), heavy(q)));
  const enough = (of: number[] | null) => (of && of.filter((i) => i >= 0 && p.atoms[i].el !== "H").length >= least ? of : null);
  if (each) return enough(matchedTogether(p, q, each, said ?? [], (of) => asReacts(p, q, withLeftOver(p, q, of, each), said ?? [], each), most));
  const told = enough(said);
  if (told) return asReacts(p, q, withLeftOver(p, q, told), told);
  const many = (of: number[] | null) => of?.filter((i) => i >= 0).length ?? 0;
  const whole = (of: readonly number[]) => asReacts(p, q, withLeftOver(p, q, of));
  const changes = changesOf(p, q);
  const ofWhole = (of: readonly number[]) => changes(whole(of));
  const lying = enough(asTheyLie(p, q));
  const still = lying && whole(lying);
  if (still && many(still) === Math.min(p.atoms.length, q.atoms.length) && !changes(still)[0]) return still;
  const matched = matchedAtoms(p, q, CORE_MOST_STEPS, ofWhole, most);
  let moved = matched && whole(matched);
  // (joined alike but by other bonds: all of them, where they share too little else; or as many as so, where fewer bonds change - a diene
  //  in the ring it is closed into, whose double bond is between the two it had)
  if (!moved || changes(moved)[0]) {
    const [one, other] = [single(p), single(q)];
    const joined = moved ? commonAtoms(one, other, CORE_MOST_STEPS, ofWhole, most) : sameAtoms(one, other);
    const all = joined && whole(joined);
    if (all && (!moved || (many(all) === many(moved) && lessChanged(changes(all), changes(moved)) < 0))) moved = all;
  }
  if (!still || !moved) return still ?? moved;
  if (many(still) !== many(moved)) return many(still) > many(moved) ? still : moved;
  // (what lies still gives way only where fewer bonds change, or its atoms keep more of what they had)
  const [[a0, a1, a2], [b0, b1, b2]] = [changes(still), changes(moved)];
  return lessChanged([b0, b1, b2, 0], [a0, a1, a2, 0]) < 0 ? moved : still;
}

/** And what is left over beside those `of` that are one, of one element. */
function withLeftOver(p: MatchDrawing, q: MatchDrawing, of: readonly number[], each?: readonly number[]): number[] {
  const out = [...of];
  const [nearA, nearB] = [neighbours(p), neighbours(q)];
  let fits: Fit[] | null = null;
  const taken = new Set(out.filter((i) => i >= 0));
  for (let more = true; more; ) {
    more = false;
    const pairs: { i: number; j: number; off: number }[] = [];
    out.forEach((i0, j0) => {
      if (i0 < 0) return;
      for (const j of nearB[j0]) {
        if (out[j] >= 0 || !nearA[i0].some((i) => !taken.has(i))) continue;
        const at = fitted((fits ??= fitsOf(p, q, of, each))[each?.[i0] ?? 0], q.atoms[j]);
        for (const i of nearA[i0]) if (!taken.has(i) && p.atoms[i].el === q.atoms[j].el) pairs.push({ i, j, off: Math.hypot(at.x - p.atoms[i].x, at.y - p.atoms[i].y) });
      }
    });
    for (const { i, j } of pairs.sort((x, y) => x.off - y.off)) {
      if (out[j] >= 0 || taken.has(i)) continue;
      out[j] = i;
      taken.add(i);
      more = true;
    }
  }
  return out;
}

/** The elements that part from a carbon, or join one, as another of their kind comes to it or leaves it. */
const PARTING: ReadonlySet<string> = new Set(["O", "S", "Se", "Te", "N"]);

/** Each atom's place in the first's `count`, by its place in the second (`of`), the other way round. */
const turned = (of: readonly number[], count: number): number[] => {
  const back = Array<number>(count).fill(-1);
  of.forEach((i, j) => {
    if (i >= 0) back[i] = j;
  });
  return back;
};

/**
 * `of` with each O, S or N that joined two atoms of `p`, apart in `q` with one of its element at each, as the one the reaction leaves it:
 * where most of what it was bonded to still is; else away from an acyl carbon, whose bond a nucleophile breaks - a lactone's O stays with
 * its alkyl carbon, an amide's N with the amine -; else, of two alike in that - an anhydride's, an epoxide's -, the one with nothing new
 * on it, for the other came with the nucleophile. Not one that was said (`told`), nor to one that is an atom of `p` already.
 */
function parted(p: MatchDrawing, q: MatchDrawing, of: readonly number[], told: ReadonlySet<number>): number[] {
  const out = [...of];
  const [nearA, nearB] = [neighbours(p), neighbours(q)];
  const { acyl } = readOnce(p);
  const back = turned(out, p.atoms.length);
  p.atoms.forEach((x, i) => {
    const j = back[i];
    if (j < 0 || told.has(i) || !PARTING.has(x.el)) return;
    const ends = nearA[i].flatMap((c) => (back[c] >= 0 ? [{ c, near: nearB[back[c]] }] : []));
    const stand = (k: number) => {
      const kept = ends.filter((e) => e.near.includes(k));
      return [-kept.length, kept.filter((e) => acyl[e.c]).length, nearB[k].filter((n) => out[n] < 0 && q.atoms[n].el !== "H").length];
    };
    let best = { k: j, at: stand(j) };
    for (const k of new Set(ends.flatMap((e) => e.near))) {
      if (out[k] >= 0 || q.atoms[k].el !== x.el) continue;
      const at = stand(k);
      const first = at.findIndex((n, r) => n !== best.at[r]);
      if (first >= 0 && at[first] < best.at[first]) best = { k, at };
    }
    out[j] = -1;
    out[best.k] = i;
    back[i] = best.k;
  });
  return out;
}

/** `of` as the reaction between the two has it, whichever way it is written (`parted`), and what is left over then beside those that are one; `told`: as it was said, which stays. */
function asReacts(p: MatchDrawing, q: MatchDrawing, of: readonly number[], told: readonly number[] = [], each?: readonly number[]): number[] {
  const saidOf = (all: readonly number[]) => new Set(all.filter((i) => i >= 0));
  const there = parted(p, q, of, saidOf(told));
  const back = parted(q, p, turned(there, p.atoms.length), saidOf(turned(told, p.atoms.length).filter((j) => j >= 0)));
  return withLeftOver(p, q, turned(back, q.atoms.length), each);
}
