/**
 * Single rings: where atoms that are not carbon stand in them (P-22.2.2.1.3), and where the double bonds of a ring with as many as it can have
 * go, by the hydrogen that is given (P-14.7, P-31.2.2).
 */
import { fragmentOf } from "./table";
import { ATOMS } from "./table/rings";

const ORDER = ATOMS.map((r) => fragmentOf(r).atoms[0].el);
const BONDS = new Map(ATOMS.map((r, i) => [ORDER[i], r.value!]));
/** The bonds an atom has in its standard state. */
export const bondsOf = (el: string): number => BONDS.get(el) ?? 4;

/** Whether the numbering is the one the rules give: lowest locants to all such atoms together, then to each kind in the order of table 2.4. */
function numberedByRule(ring: string[]): boolean {
  const key = (r: string[]) => [...r.flatMap((el, i) => (el === "C" ? [] : [i])), ...ORDER.flatMap((o) => r.flatMap((el, i) => (el === o ? [i] : [])))];
  const senior = ORDER.find((o) => ring.includes(o));
  if (ring[0] !== senior) return false;
  const own = key(ring);
  const lower = (a: number[]) => {
    const k = a.findIndex((x, i) => x !== own[i]);
    return k >= 0 && a[k] < own[k];
  };
  return ring.every((_, turn) => {
    const turned = [...ring.slice(turn), ...ring.slice(0, turn)];
    return [turned, [turned[0], ...turned.slice(1).reverse()]].every((r) => r[0] !== senior || !lower(key(r)));
  });
}

/** Every ring of `size` with these atoms and no locants given, each numbered by the rules. */
export function arrangements(size: number, els: string[]): string[][] {
  const out: string[][] = [];
  const put = (ring: string[], left: string[], from: number) => {
    if (!left.length) {
      if (numberedByRule(ring)) out.push(ring);
      return;
    }
    for (let i = from; i < size; i++) {
      if (ring[i] !== "C") continue;
      const next = ring.slice();
      next[i] = left[0];
      put(next, left.slice(1), left[1] === left[0] ? i + 1 : 0);
    }
  };
  if (els.length <= size) put(Array.from({ length: size }, () => "C"), els, 0);
  return out;
}

/** Double bonds that leave none of the atoms `on` without one: the first such set, or null. */
export function paired(on: ReadonlySet<number>, bonds: readonly { a: number; b: number }[]): number[] | null {
  const first = on.values().next();
  if (first.done) return [];
  const a = first.value;
  for (let i = 0; i < bonds.length; i++) {
    const b = bonds[i].a === a ? bonds[i].b : bonds[i].b === a ? bonds[i].a : -1;
    if (!on.has(b)) continue;
    const rest = paired(new Set([...on].filter((x) => x !== a && x !== b)), bonds);
    if (rest) return [i, ...rest];
  }
  return null;
}
