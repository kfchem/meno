/**
 * The name of a fused system with one bridge of atoms in a row over it, "1,4-methanonaphthalene" (P-25.4): which atoms are the bridge
 * (P-25.4.3.4.2), its word (P-25.4.2), its places as low as the system's own numbers allow (P-25.4.3.3), and its atoms after the highest of
 * these, from the end at the higher place (P-25.4.4). One bridge of this kind always leaves the most rings (a), so that bridges that are
 * rings or held at three places need no comparison; where no single one leaves a fused system there is no name here.
 */
import { FUSED_BRIDGES } from "./table/fusion";
import type { BridgedSystem, SystemAlone } from "../perception/locants";

type Bond = { a: number; b: number; order: number };
type Word = { word: string; sure: boolean };
type Found = { rank: number[][]; /** Null where it has no name here. */ said: { system: string; sure: boolean; order: number[][]; made: BridgedSystem } | null };

/** The order of P-25.4.2.3.1 (a), and that of P-44.2.1 (c) and (g). */
const ELEMENTS = ["O", "S", "Se", "Te", "N", "P", "As", "Sb", "Bi", "Si", "Ge", "Sn", "Pb", "B", "Al", "Ga", "In", "Tl"];
const key = (l: string) => parseInt(l, 10) * 100 + (/[a-z]$/.test(l) ? l.charCodeAt(l.length - 1) - 96 : 0);
function order(p: readonly number[], q: readonly number[]): number {
  for (let i = 0; i < Math.min(p.length, q.length); i++) if (p[i] !== q[i]) return p[i] - q[i];
  return p.length - q.length;
}
const inOrder = (p: readonly number[][], q: readonly number[][]) => p.reduce((n, x, i) => n || order(x, q[i]), 0);
const sorted = (p: readonly number[]) => p.slice().sort((a, b) => a - b);

/** `number`: a part of the system numbered alone, null where it is no fused system; `wordOf`: the word of one, its atoms in the order of their places. */
export function bridgedOver(atoms: readonly number[], el: (a: number) => string, bonds: readonly Bond[], number: (atoms: readonly number[]) => SystemAlone | null, wordOf: (atoms: readonly number[]) => Word | null): BridgedSystem | null {
  const near = new Map(atoms.map((a) => [a, bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : []))]));
  const orderOf = (a: number, b: number) => bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!.order;
  const rows = new Map<string, number[]>();
  for (const from of atoms) {
    if (near.get(from)!.length < 3) continue;
    for (const first of near.get(from)!) {
      const row = [from, first];
      while (near.get(row[row.length - 1])!.length === 2) row.push(near.get(row[row.length - 1])!.find((a) => a !== row[row.length - 2])!);
      const inside = row.slice(1, -1);
      if (inside.length && row[row.length - 1] !== from) rows.set(sorted(inside).join(), row);
    }
  }
  const found = [...rows.values()].flatMap((row) => candidate(row) ?? []).sort((p, q) => inOrder(p.rank, q.rank));
  const named = found.filter((f) => f.said);
  if (!named.length) return null;
  const level = named.filter((f) => inOrder(f.rank, named[0].rank) === 0);
  // (between systems that differ in more than what is compared here, and beside one that has no name here, the choice is not settled)
  const settled = !found.some((f) => !f.said && inOrder(f.rank, named[0].rank) <= 0) && level.every((f) => f.said!.system === level[0].said!.system);
  const { made, sure, order: lowest } = level.sort((p, q) => inOrder(p.said!.order, q.said!.order))[0].said!;
  // (two rows alike, as in bicyclo[2.2.2]octane: either is the bridge, and which one it is hangs on the lowest places of all that is on the system, P-31.1.4)
  const ways = level.flatMap(({ said }) => (said!.made.word === made.word && inOrder(said!.order, lowest) === 0 ? said!.made.ways : []));
  return { ...made, ways, sure: sure && settled };

  function candidate(row: readonly number[]): Found | null {
    const inside = row.slice(1, -1);
    const of = atoms.filter((a) => !inside.includes(a));
    const alone = number(of);
    if (!alone) return null;
    const has = of.map(el).filter((e) => e !== "C");
    // (P-25.4.3.4.2 (b), (c), then (d) by P-44.2.1 (b), (c), (g) and P-44.2.2.2.3 (a))
    const rank = [[inside.length], [has.length], [has.includes("N") ? 0 : 1], [Math.min(ELEMENTS.length, ...has.map((e) => ELEMENTS.indexOf(e)))], ELEMENTS.map((e) => -has.filter((h) => h === e).length), alone.sizes.map((n) => -n).sort((a, b) => a - b)];
    const bridge = bridgeWord(row);
    const word = alone.ways.length ? wordOf(alone.ways[0].atoms) : null;
    if (!bridge || !word) return { rank, said: null };
    const all = alone.ways.flatMap((way) => bridge.rows.map((r) => {
      const ends = [r[0], r[r.length - 1]].map((a) => way.locants[way.atoms.indexOf(a)]);
      const at = ends.map(key);
      return { way, of, ends, order: [sorted(at), at], bridge: at[1] > at[0] ? r.slice(1, -1).reverse() : r.slice(1, -1) };
    })).sort((p, q) => inOrder(p.order, q.order));
    const first = all.filter((w) => inOrder(w.order, all[0].order) === 0);
    // (P-44.4.1 for the system's own atoms, then (i) and (j): the lowest places of the bridge, the most double bonds in the system)
    const hetero = sorted(first[0].way.locants.filter((_, i) => el(first[0].way.atoms[i]) !== "C").map(key));
    return { rank, said: { system: word.word, sure: word.sure && !alone.open, order: [hetero, ...first[0].order, [-bonds.filter((b) => b.order > 1 && of.includes(b.a) && of.includes(b.b)).length]], made: { word: `${first[0].ends.join()}-${bridge.word}${/^(?:\d|as-|s-)/.test(word.word) ? "-" : ""}${word.word}`, of, ways: first, sure: true } } };
  }

  /** The word of a bridge and the ways it is read, from its first place to its second: both where it is the same from either end. */
  function bridgeWord(row: readonly number[]): { word: string; rows: number[][] } | null {
    const [p, q] = [row.slice(), row.slice().reverse()].map((r) => ({ row: r, pieces: piecesOf(r) }));
    if (!p.pieces || !q.pieces) return null;
    // (P-25.4.2.3.1 (a), (c), (d), piece by piece from the end)
    const rank = (pieces: readonly { el: string; n: number; word: string }[]) => pieces.map((x) => [x.el === "C" ? ELEMENTS.length : ELEMENTS.indexOf(x.el), -x.n]);
    const by = inOrder(rank(p.pieces), rank(q.pieces));
    const first = by > 0 ? q : p;
    const text = first.pieces!.map((x) => x.word).join("");
    return { word: first.pieces!.length > 1 ? `(${text})` : text, rows: by ? [first.row] : [p.row, q.row] };
  }
  /** Its atoms, alike ones that follow each other together; null where a double bond or a run of them has no word. */
  function piecesOf(row: readonly number[]): { el: string; n: number; word: string }[] | null {
    const runs: number[][] = [];
    for (const a of row.slice(1, -1)) {
      const last = runs[runs.length - 1];
      if (last && el(last[0]) === el(a)) last.push(a);
      else runs.push([a]);
    }
    const double = row.slice(1).filter((a, i) => orderOf(row[i], a) > 1).length;
    const held = runs.map((r) => r.length === 2 && orderOf(r[0], r[1]) === 2);
    if (double !== held.filter((h) => h).length) return null;
    const words = runs.map((r, i) => {
      const fits = FUSED_BRIDGES.filter((b) => !b.general && !!b.free === held[i] && b.els.join() === r.map(el).join());
      return ((i > 0 && fits.find((b) => b.inside)) || fits.find((b) => !b.inside))?.word;
    });
    return words.every((w) => w) ? runs.map((r, i) => ({ el: el(r[0]), n: r.length, word: words[i]! })) : null;
  }
}
