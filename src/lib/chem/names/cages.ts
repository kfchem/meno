/**
 * Bridged skeletons by their descriptor (P-23.2): "bicyclo[2.2.1]", "tricyclo[3.3.1.1^3,7]" - what is in the brackets made into bonds, and
 * the bonds of a numbered skeleton made into the descriptor again.
 */
import { vonBaeyer } from "../perception/vonBaeyer";
import { TABLE } from "./table/index";

/** A skeleton with its atoms in the order of their locants. */
export type Cage = { size: number; bonds: { a: number; b: number }[] };

const key = (bonds: readonly { a: number; b: number }[]) => bonds.map((b) => `${Math.min(b.a, b.b)}-${Math.max(b.a, b.b)}`).sort().join(" ");

/**
 * The main ring from a main bridgehead by its longer way to the other and back, then the main bridge from the first (P-23.2.3), then each
 * secondary bridge from its bridgehead of the higher number (P-23.2.6.3).
 */
function bridged(main: number[], more: { n: number; ends: [number, number] }[]): Cage | null {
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
  for (const { n, ends } of more) {
    const [low, high] = ends[0] < ends[1] ? ends : [ends[1], ends[0]];
    if (low === high || low < 1 || high > size) return null;
    bridge(n, high - 1, low - 1);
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
  return ways.flatMap((w) => bridged(parts.slice(0, 3).map(Number), w) ?? []);
}

const WORDS = TABLE.filter((r) => r.kind === "cage");

/** The word and descriptor of a bridged skeleton whose atoms stand in the order of their locants, or null where it is no such numbering. */
export function cageWord({ size, bonds }: Cage): string | null {
  const near = Array.from({ length: size }, (_, i) => bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])));
  const row = WORDS.find((r) => r.value === bonds.length - size + 1);
  const found = row && vonBaeyer(near.map((_, i) => i), (i) => near[i])?.find((f) => f.order.every((a, i) => a === i));
  if (!row || !found) return null;
  const inside = /\[(.*)\]/.exec(found.descriptor)![1].replace(/\((\d+,\d+)\)/g, "^$1");
  // (the descriptor is made into bonds again: it is this skeleton or no name)
  return cagesOf(inside, row.value!).some((c) => c.size === size && key(c.bonds) === key(bonds)) ? `${row.word}[${inside}]` : null;
}
