/**
 * Which rings MMFF94 takes as aromatic: for its atom types alone, never shown (Meno's own rule, lib/chem/perception/aromatic, is what the app shows).
 *
 * The types know rings of five and six only (table 3), and "aromatic systems may be supplied in any constituent Kekule form" (paper I, p. 513).
 * So: a ring of six of six pi electrons, or of five of six, one of its atoms giving a lone pair. An atom gives one electron by its double bond to
 * an atom of the ring, or of another aromatic ring they are both in (naphthalene's second ring); two by its lone pair, where it has no double bond.
 */
import { ringsAlike, smallestRings } from "../../perception/rings";
import type { Drawn } from "./molecule";

export type TypingRings = {
  /** The size of the smallest ring each atom is in; 0 for none. */
  smallest: number[];
  /** Whether each atom is in a ring of four. */
  inFour: boolean[];
  /** The aromatic rings, each its atoms in order. */
  aromatic: (readonly number[])[];
};

/** Whether an atom without a double bond gives the ring a lone pair. */
function givesPair(d: Drawn, i: number): boolean {
  const n = d.links[i].length;
  if (d.el[i] === "O" || d.el[i] === "S") return n === 2 && d.charge[i] === 0;
  return d.el[i] === "N" && ((n === 3 && d.charge[i] === 0) || (n === 2 && d.charge[i] === -1));
}

/** The elements whose atoms have an aromatic type with a double bond (table 3); an O+ or S+ in a ring of six has none. */
const DOUBLY = new Set(["C", "N"]);

/**
 * Draws `ring`, of six, with its three double bonds inside it, where another form of the same structure has them so (a biphenylene's may be drawn
 * between its rings): the atoms its double bonds went out to are paired anew with each other, atoms of `kept` left as they are. False where none does.
 */
function drawnInside(d: Drawn, ring: readonly number[], kept: ReadonlySet<number>): boolean {
  const mate = new Map(d.links.flatMap((ls, i) => { const two = ls.filter((l) => l.order === 2); return two.length === 1 ? [[i, two[0].to] as const] : []; }));
  if (ring.some((i) => !mate.has(i) || kept.has(i) || d.links[i].length > 3 || !DOUBLY.has(d.el[i]))) return false;
  const held = new Set([...kept, ...ring]);
  const free = new Set(ring.map((i) => mate.get(i)!).filter((j) => !ring.includes(j)));
  const pair = (i: number, j: number) => { mate.set(i, j); mate.set(j, i); };
  const reach = (from: number, seen: Set<number>): boolean => {
    for (const { to, order } of d.links[from]) {
      if (order === 3 || held.has(to) || seen.has(to) || !DOUBLY.has(d.el[to])) continue;
      const next = mate.get(to);
      if (free.has(to)) free.delete(to);
      else if (next === undefined || held.has(next) || seen.has(next) || !reach(next, seen.add(to).add(next))) continue;
      pair(from, to);
      return true;
    }
    return false;
  };
  for (const i of free) {
    free.delete(i);
    if (held.has(i) || !reach(i, new Set([i]))) return false;
  }
  for (let k = 0; k < 6; k += 2) pair(ring[k], ring[k + 1]);
  d.links.forEach((ls, i) => ls.forEach((l) => { if (mate.has(i) && mate.has(l.to)) l.order = mate.get(i) === l.to ? 2 : 1; }));
  return true;
}

export function typingRings(d: Drawn): TypingRings {
  const n = d.el.length;
  const edges = d.links.flatMap((ls, i) => ls.filter((l) => l.to > i).map((l) => [i, l.to] as const));
  const near = d.links.map((ls) => ls.map((l) => l.to));
  const all = ringsAlike(smallestRings(n, edges), near);
  const smallest = d.el.map(() => 0);
  const inFour = d.el.map(() => false);
  for (const r of all)
    for (const i of r) {
      if (!smallest[i] || r.length < smallest[i]) smallest[i] = r.length;
      if (r.length === 4) inFour[i] = true;
    }
  const open = all.filter((r) => r.length === 5 || r.length === 6);
  const aromatic: (readonly number[])[] = [];
  const doublesTo = () => d.links.map((ls) => ls.filter((l) => l.order === 2).map((l) => l.to));
  let doubleTo = doublesTo();
  const electrons = (r: readonly number[], i: number): number => {
    if (d.links[i].length > 3 || d.links[i].some((l) => l.order === 3)) return NaN;
    if (!doubleTo[i].length) return r.length === 5 && givesPair(d, i) ? 2 : NaN;
    if (doubleTo[i].length > 1 || !DOUBLY.has(d.el[i])) return NaN;
    const [j] = doubleTo[i];
    return r.includes(j) || aromatic.some((s) => s.includes(i) && s.includes(j)) ? 1 : NaN;
  };
  for (let found = true; found; ) {
    found = false;
    for (const r of open) {
      if (aromatic.includes(r) || r.reduce((s, i) => s + electrons(r, i), 0) !== 6) continue;
      aromatic.push(r);
      found = true;
    }
    if (found) continue;
    found = open.some((r) => r.length === 6 && !aromatic.includes(r) && drawnInside(d, r, new Set(aromatic.flat())));
    doubleTo = doublesTo();
  }
  return { smallest, inFour, aromatic };
}
