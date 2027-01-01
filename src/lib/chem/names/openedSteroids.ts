/** A steroid's parent with a ring opened ("9,10-seco", 3S-8.1), taken off ("des-A", 3S-7.2) or closed by one more bond ("3alpha,5-cyclo", 3S-2.10). */
import { ANGULAR, AS_CLOSED, CLOSED, OFF, OPENED, SIDES } from "./table/stereoparents";
import type { Stereoparent } from "./stereoparents";

export type Opening = { cut: [string, string] } | { off: string } | { join: [string, string]; sides: (string | undefined)[] };
/** A new bond's ends, each with the atom it goes to and the side it has there. */
export type Closed = { atom: number; next: number; side: string };

const END = "(\\d+)((?:-?(?:alpha|beta))|[\u03b1\u03b2])?";
const OPENING = new RegExp(`(?:${OFF}-([ad])|(\\d+),(\\d+)-${OPENED}|${END},${END}-${CLOSED}(?!prop|but|pent|hex|hept|oct))-?`, "y");
/** What is said at `at` of a ring opened, off or closed, and where it ends. */
export function openingAt(low: string, at: number): { change: Opening; end: number } | null {
  OPENING.lastIndex = at;
  const m = OPENING.exec(low);
  if (!m) return null;
  const side = (s: string | undefined) => s && (SIDES[s.replace("-", "")] ?? s);
  const change: Opening = m[1] ? { off: m[1] } : m[2] ? { cut: [m[2], m[3]] } : { join: [m[4], m[6]], sides: [side(m[5]), side(m[7])] };
  return { change, end: at + m[0].length };
}

/** The parts of the parent after it, and the atoms that went (`gone`) or stand in the opened ring (`open`); null where the rules do not say what is meant. */
export function opened(p: Stereoparent, c: Opening, steroid: boolean): (Stereoparent & { gone: number[]; open: number[] }) | null {
  const at = (l: string) => p.locants.indexOf(l);
  const near = (i: number) => p.bonds.flatMap(({ a, b }) => (a === i ? [b] : b === i ? [a] : []));
  const kept = { ...p, gone: [], open: [] };
  if ("off" in c) {
    if (!steroid || p.rings.length !== 4) return null;
    const ring = c.off === "a" ? 0 : 3;
    const gone = p.rings[ring].filter((x) => p.rings.filter((r) => r.includes(x)).length === 1);
    // (a methyl on it goes with it; a side chain would be left alone: no name says what becomes of it)
    for (const x of [...gone]) for (const n of near(x)) if (!p.rings[ring].includes(n)) { if (near(n).length > 1) return null; gone.push(n); }
    const hands = p.hands.filter((h) => !gone.includes(h.atom)).map((h) => ({ ...h, neighbours: h.neighbours.map((n) => (gone.includes(n) ? -1 : n)) }));
    return { ...kept, locants: p.locants.map((l, i) => (gone.includes(i) ? "" : l)), bonds: p.bonds.filter((b) => !gone.includes(b.a) && !gone.includes(b.b)), hands, rings: p.rings.filter((_, i) => i !== ring), gone };
  }
  if ("cut" in c) {
    const [a, b] = c.cut.map(at);
    const is = (x: { a: number; b: number }) => (x.a === a && x.b === b) || (x.a === b && x.b === a);
    const of = p.rings.flatMap((r, i) => (r.includes(a) && r.includes(b) ? [i] : []));
    if (a < 0 || b < 0 || !of.length || !p.bonds.some((x) => is(x) && x.order === 1)) return null;
    // (of a steroid's four rings the rule says which keep alpha and beta, 3S-8.2; of five, only where the one at the end is opened)
    if (p.rings.length < 4 || (!steroid && of.some((i) => i))) return null;
    const without = new Set(of.flatMap((i) => (i === 1 ? [0, 1] : i === 2 ? [2, 3] : [i])));
    // (ring A of a 9,10-seco steroid has its sides from the steroid before it was opened, as the names in use mean them, where 3S-8.2 asks for R and S)
    const meant = steroid && AS_CLOSED.every((l) => c.cut.includes(l));
    return { ...kept, bonds: p.bonds.filter((x) => !is(x)), hands: p.hands.filter((h) => h.atom !== a && h.atom !== b), rings: p.rings.filter((_, i) => !without.has(i) || (meant && !i)), open: [...new Set([...without].flatMap((i) => p.rings[i]))] };
  }
  const ends = c.join.map(at);
  const [a, b] = ends;
  if (!steroid || p.closed || a < 0 || b < 0 || a === b || near(a).includes(b) || ends.some((x) => near(x).length > 3)) return null;
  const angular = ends.findIndex((_, k) => ANGULAR.includes(c.join[k]));
  const inRing = (x: number) => p.rings.some((r) => r.includes(x));
  // (across one ring both ends are on one side of it; a methyl between two rings stands on the beta side)
  const side = angular < 0 ? (c.sides[0] ?? c.sides[1]) : SIDES.beta;
  if (!side || c.sides.some((s) => s && s !== side)) return null;
  if (angular < 0 ? !p.rings.some((r) => r.includes(a) && r.includes(b)) : !inRing(ends[1 - angular])) return null;
  return { ...kept, bonds: [...p.bonds, { a, b, order: 1 }], hands: p.hands.filter((h) => h.atom !== a && h.atom !== b), closed: ends.flatMap((atom, k) => (k === angular ? [] : [{ atom, next: ends[1 - k], side }])) };
}
