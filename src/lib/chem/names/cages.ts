/**
 * Bridged skeletons by their descriptor (P-23.2): "bicyclo[2.2.1]", "tricyclo[3.3.1.1^3,7]" - what is in the brackets made into bonds, and
 * the bonds of a numbered skeleton made into the descriptor again. Rings joined through single atoms the same way (P-24.2): "spiro[4.5]".
 */
import type { Face, Stereoparent } from "./stereoparents";
import { vonBaeyer } from "../perception/vonBaeyer";
import { fragmentOf, type Row } from "./table";
import { TABLE } from "./table/index";

/** A skeleton that has a name and numbers of its own (kind "skeleton"). */
export function skeletonNamed(row: Row): Cage {
  const { atoms, bonds } = fragmentOf(row);
  const at = (i: number) => Number(atoms[i].locant) - 1;
  return { size: atoms.length, bonds: bonds.map((b) => ({ a: at(b.a), b: at(b.b) })), last: Number(row.last![0]) - 1 };
}

/** A skeleton with its atoms in the order of their locants. */
export type Cage = { size: number; bonds: { a: number; b: number }[]; /** A steroid's parent, and the sides its name gives its own atoms. */ parent?: Stereoparent; faces?: Face[]; /** The last atom of its ring, from 0, where a double bond said by it alone goes back to 1. */ last?: number };

const key = (bonds: readonly { a: number; b: number }[]) => bonds.map((b) => `${Math.min(b.a, b.b)}-${Math.max(b.a, b.b)}`).sort().join(" ");

/**
 * The main ring from a main bridgehead by its longer way to the other and back, then the main bridge from the first (P-23.2.3), then the
 * secondary bridges, each from its bridgehead of the higher number (P-23.2.6.3).
 */
function byBridges(main: number[], more: { n: number; ends: [number, number] }[]): Cage | null {
  const [long, short, over] = main;
  if (long < short || short < over || !short) return null;
  const ring = long + short + 2;
  const bonds = Array.from({ length: ring }, (_, i) => ({ a: i, b: (i + 1) % ring }));
  let size = ring;
  const bridge = (n: number, from: number, to: number) => {
    let last = from;
    for (let k = 0; k < n; k++) {
      bonds.push({ a: last, b: size });
      last = size++;
    }
    bonds.push({ a: last, b: to });
  };
  bridge(over, 0, long + 1);
  // (their atoms are numbered by where they are, not as the name cites them: the one at the highest bridgehead first, then by its other end,
  // then the longer; those that stand on another secondary bridge after all it stands on, P-23.2.6.3, P-23.2.6.4)
  let left = more.map(({ n, ends }) => ({ n, low: Math.min(...ends), high: Math.max(...ends) }));
  if (left.some(({ low, high }) => low === high || low < 1)) return null;
  while (left.length) {
    const reach = size;
    const here = left.filter((b) => b.high <= reach).sort((p, q) => q.high - p.high || q.low - p.low || q.n - p.n);
    if (!here.length) return null;
    for (const { n, low, high } of here) bridge(n, high - 1, low - 1);
    left = left.filter((b) => b.high > reach);
  }
  return new Set(key(bonds).split(" ")).size === bonds.length ? { size, bonds } : null;
}

/**
 * The skeletons a descriptor can be, without its brackets. Superscripts are written "0^2,6", "0(2,6)" or, their form lost, "02,6": then
 * every way the digits part is given, and the number of atoms the name says tells them apart.
 */
export function cagesOf(text: string, rings: number): Cage[] {
  const parts = text.split(".");
  if (parts.length !== rings + 1 || parts.slice(0, 3).some((p) => !/^\d{1,2}$/.test(p))) return [];
  let ways: { n: number; ends: [number, number] }[][] = [[]];
  for (const part of parts.slice(3)) {
    const m = /^(\d{1,2})(?:\^|(?=\())\(?(\d+),(\d+)\)?$/.exec(part);
    const flat = m ? null : /^(\d+),(\d+)$/.exec(part);
    const here = m ? [{ n: Number(m[1]), ends: [Number(m[2]), Number(m[3])] as [number, number] }] : flat ? [1, 2].flatMap((k) => (flat[1].length > k && flat[1][k] !== "0" && !(k > 1 && flat[1][0] === "0") ? [{ n: Number(flat[1].slice(0, k)), ends: [Number(flat[1].slice(k)), Number(flat[2])] as [number, number] }] : [])) : [];
    ways = ways.flatMap((w) => here.map((h) => [...w, h]));
  }
  return ways.flatMap((w) => byBridges(parts.slice(0, 3).map(Number), w) ?? []);
}

/** One number of a spiro descriptor: how many atoms up to the next spiro atom, or back to one met before, its locant raised (P-24.2.2). */
type Run = { n: number; back?: number };

/** Round the first ring to its spiro atom, and from each spiro atom on to the next or back; rings that branch are made too (P-24.2.3). */
function joinedAtAtoms(runs: Run[], spiros: number): Cage | null {
  const bonds: Cage["bonds"] = [];
  const met: number[] = [];
  const closed = new Set<number>();
  let size = 0;
  let last = -1;
  for (const { n, back } of runs) {
    const from = last;
    for (let k = 0; k < n; k++) {
      if (last >= 0) bonds.push({ a: last, b: size });
      last = size++;
    }
    if (back != null && (!met.includes(back - 1) || closed.has(back - 1))) return null;
    // (a ring at an end has two atoms more than its spiro atom, and none is smaller than the first, P-24.2.1)
    if ((from < 0 || back === from + 1) && n < (from < 0 ? 2 : Math.max(2, runs[0].n))) return null;
    const to = back != null ? back - 1 : size++;
    bonds.push({ a: last, b: to });
    if (from < 0) bonds.push({ a: 0, b: to });
    if (back != null) closed.add(to);
    else met.push(to);
    last = to;
  }
  return met.length === spiros && closed.size === spiros && new Set(key(bonds).split(" ")).size === bonds.length && bonds.every((b) => b.a !== b.b) ? { size, bonds } : null;
}

/**
 * The skeletons a spiro descriptor can be. Where no number is raised (names before 1999) the rings are in a row, or the raised ones have lost
 * their form, "5.2.59.26": the number of atoms the name says tells these apart.
 */
function spirosOf(text: string, rings: number): Cage[] {
  const parts = text.split(".");
  const spiros = rings - 1;
  if (parts.length !== 2 * spiros) return [];
  const plain = parts.every((p) => /^\d{1,2}$/.test(p)) ? parts.map(Number) : null;
  const at = plain ? plain.slice(0, spiros).map((_, k, all) => all.slice(0, k + 1).reduce((n, x) => n + x + 1, 0)) : [];
  const row = plain && joinedAtAtoms(plain.map((n, k) => (k < spiros ? { n } : { n, back: at[2 * spiros - 1 - k] })), spiros);
  if (spiros === 1) return row ? [row] : [];
  let ways: Run[][] = [[]];
  for (const part of parts) {
    const m = /^(\d{1,2})(?:\^|(?=\())\(?(\d+)\)?$/.exec(part);
    const here: Run[] = m ? [{ n: Number(m[1]), back: Number(m[2]) }] : /^\d+$/.test(part) ? [...(part.length < 3 ? [{ n: Number(part) }] : []), ...[1, 2].flatMap((k) => (part.length > k && part[k] !== "0" ? [{ n: Number(part.slice(0, k)), back: Number(part.slice(k)) }] : []))] : [];
    ways = ways.flatMap((w) => here.map((h) => [...w, h])).slice(0, 4096);
  }
  return [...(row ? [row] : []), ...ways.flatMap((w) => joinedAtAtoms(w, spiros) ?? [])];
}

/** The skeletons the word of `row` and the descriptor after it can be. */
export const skeletonsOf = (row: Row, text: string): Cage[] => (row.spiro ? spirosOf : cagesOf)(text, row.value!);

const WORDS = TABLE.filter((r) => r.kind === "cage");

/** The word and descriptor of rings in a row joined through single atoms, numbered as they stand; or null. */
function spiroWord({ size, bonds }: Cage, near: number[][]): string | null {
  const spiros = near.flatMap((n, i) => (n.length === 4 ? [i] : []));
  const row = WORDS.find((r) => r.spiro && r.value === spiros.length + 1);
  if (!row || near.some((n) => n.length !== 2 && n.length !== 4)) return null;
  const runs = spiros.map((s, k) => String(s - (k ? spiros[k - 1] + 1 : 0)));
  let from = spiros[spiros.length - 1] + 1;
  for (let i = from; i < size; i++)
    if (!near[i].includes(i + 1)) {
      const to = spiros[2 * spiros.length - 1 - runs.length];
      runs.push(`${i + 1 - from}${spiros.length > 1 ? `^${to + 1}` : ""}`);
      from = i + 1;
    }
  const inside = runs.join(".");
  return spirosOf(inside, row.value!).some((c) => c.size === size && key(c.bonds) === key(bonds)) ? `${row.word}[${inside}]` : null;
}

/** The word and descriptor of a bridged or spiro skeleton whose atoms stand in the order of their locants, or null where it is no such numbering. */
export function cageWord({ size, bonds }: Cage): string | null {
  // (by their places: like ways to number a ring have the same bonds, and are then numbered once)
  const near = Array.from({ length: size }, (_, i) => bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])).sort((p, q) => p - q));
  if (near.some((n) => n.length > 2) && near.every((n) => n.length !== 3) && near[0].length === 2) return spiroWord({ size, bonds }, near);
  const row = WORDS.find((r) => !r.spiro && r.value === bonds.length - size + 1);
  const found = row && vonBaeyer(near.map((_, i) => i), (i) => near[i])?.find((f) => !f.open && f.order.every((a, i) => a === i));
  if (!row || !found) return null;
  const inside = /\[(.*)\]/.exec(found.descriptor)![1].replace(/\((\d+,\d+)\)/g, "^$1");
  // (the descriptor is made into bonds again: it is this skeleton or no name)
  return cagesOf(inside, row.value!).some((c) => c.size === size && key(c.bonds) === key(bonds)) ? `${row.word}[${inside}]` : null;
}
