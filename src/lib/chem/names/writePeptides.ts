/**
 * The name of a chain of amino acids written (P-103.3): each residue as the acyl group of its amino acid, from the N end, with its hand, and the last
 * as the acid, its ester or its amide. Null where a part is no amino acid of the table, a centre is not stated, or the chain closes on itself.
 *
 * The hand is said of every residue, L too, as the rule's own example has it in full (P-103.3.4), and the acid group that acylates where it is not the first.
 */
import type { IdentityInput } from "../identity";
import { fragmentOf, type Row } from "./table";
import { ACID_SIDES, AMINO_ACIDS, AMINO_ACYLS } from "./table/amino";

/** What the writer of names gives for a group: its name as a prefix, and several of them cited with their places. */
export type Groups = { name: (x: number, from: number) => string; cited: (items: { locant: string; x: number; from: number; text?: string }[]) => string };
type Named = { text: string; residues: number };
type Item = { locant: string; x: number; from: number; text?: string };

export function peptideWritten(m: IdentityInput, groups: Groups): string | null {
  const near = m.atoms.map((): { to: number; order: number }[] => []);
  for (const b of m.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) near[p].push({ to: q, order: b.order });
  const carboxyl = (i: number) => m.atoms[i].el === "C" && near[i].some((n) => n.order === 2 && m.atoms[n.to].el === "O");
  if (!m.atoms.some((a, i) => a.el === "N" && near[i].some((n) => carboxyl(n.to))) || m.groups?.length) return null;

  /** Every way `row`'s atoms but `but` lie on the structure, its atom `at` on `on`. */
  const laid = (row: Row, at: number, on: number, but: number): Map<number, number>[] => {
    const { atoms, bonds } = fragmentOf(row);
    const order = [at];
    for (const i of order) for (const b of bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) if (p === i && q !== but && !order.includes(q)) order.push(q);
    const double = (i: number) => bonds.some((b) => b.order === 2 && (b.a === i || b.b === i)) && atoms[i].el !== "O";
    let ways = [new Map([[at, on]])];
    for (const i of order.slice(1)) ways = ways.flatMap((way) => {
      const held = bonds.flatMap((b) => (b.a === i && way.has(b.b) ? [{ to: way.get(b.b)!, b }] : b.b === i && way.has(b.a) ? [{ to: way.get(b.a)!, b }] : []));
      const taken = new Set(way.values());
      // (the double bonds of a ring may be drawn the other way round)
      const fits = (x: number) => !taken.has(x) && m.atoms[x].el === atoms[i].el && !m.atoms[x].charge && !m.atoms[x].isotope && held.every(({ to, b }) => near[x].some((n) => n.to === to && (n.order === b.order || (double(b.a) && double(b.b)))));
      return near[held[0].to].flatMap(({ to }) => (fits(to) ? [new Map([...way, [i, to]])] : []));
    });
    return ways;
  };

  /** The hand of a residue as it lies: "" where it has no centre, null where a centre is not stated or stands neither way. */
  const handOf = (row: Row, way: Map<number, number>): string | null => {
    const hands = (fragmentOf(row).centres ?? []).map((c) => {
      const is = m.atoms[way.get(c.atom)!].tetra;
      if (!is) return 0;
      const mine = c.neighbours.map((n) => way.get(n) ?? -1);
      const now = is.neighbours.map((n) => mine.indexOf(mine.includes(n) ? n : -1));
      return now.reduce((v, a, i) => now.slice(i + 1).reduce((w, b) => (b < a ? -w : w), v), is.volume * c.volume);
    });
    return !hands.length ? "" : hands.every((h) => h === 1) ? "L-" : hands.every((h) => h === -1) ? "D-" : null;
  };

  /** The residue whose carboxyl carbon is `c`: an acyl group on `from`, or (`from` null) the last of the chain with its end. */
  const known = new Map<string, Named | null>();
  const residue = (c: number, from: number | null, above: ReadonlySet<number>): Named | null => {
    // (each once: every row that lies on a residue asks for all before it, and a long chain would never end)
    const key = `${c} ${from}`;
    if (!known.has(key)) known.set(key, residueOf(c, from, above));
    return known.get(key)!;
  };
  const residueOf = (c: number, from: number | null, above: ReadonlySet<number>): Named | null => {
    let best: (Named & { size: number; rank: string }) | null = null;
    for (const row of AMINO_ACIDS) {
      if (row.status === "read" || (from != null && (row.ester || !AMINO_ACYLS.some((a) => a.acid === row.word)))) continue;
      const { atoms } = fragmentOf(row);
      const first = atoms.length - 3;
      for (const by of from == null ? ["1"] : Object.values(ACID_SIDES[row.word] ?? { "": "1" })) {
        const at = by === "1" ? first : atoms.findIndex((a) => a.locant === by);
        for (const way of laid(row, at, c, from == null ? -1 : at + 2)) {
          const named = ofRow(row, by, way, from, above);
          const size = way.size;
          if (named && (!best || size > best.size || (size === best.size && named.rank < best.rank))) best = { ...named, size };
        }
      }
    }
    return best;
  };

  const ofRow = (row: Row, by: string, way: Map<number, number>, from: number | null, above: ReadonlySet<number>): (Named & { rank: string }) | null => {
    const { atoms } = fragmentOf(row);
    const own = new Set(way.values());
    if ([...own].some((i) => above.has(i))) return null;
    const hand = handOf(row, way);
    if (hand == null) return null;
    const seen = new Set([...above, ...own]);
    const items: Item[] = [];
    const end = atoms.length - 1;
    const alpha = atoms.findIndex((a) => a.el === "N");
    let before = "";
    let head = "";
    let residues = 1;
    for (const [i, x] of way) for (const { to, order } of near[x]) {
      if (own.has(to) || to === from) continue;
      if (order !== 1 || above.has(to)) return null;
      if (from == null && i === end && row.ester) {
        head = `${groups.name(to, x)} `;
        continue;
      }
      if (from == null && i === end && atoms[i].el === "O") return null;
      const acyl = atoms[i].el === "N" && carboxyl(to) ? residue(to, x, seen) : null;
      if (acyl) residues += acyl.residues;
      if (acyl && i === alpha && !before) before = acyl.text;
      else if (!atoms[i].locant) return null;
      else items.push({ locant: atoms[i].locant, x: to, from: x, ...(acyl ? { text: acyl.text } : {}) });
    }
    if (from == null && row.ester && !head) return null;
    // (a group on the chain of a row that has no centre makes one that no hand would say)
    if (!fragmentOf(row).centres?.length && items.some((i) => /^\d/.test(i.locant) && atoms.some((a) => a.locant === i.locant && a.el === "C"))) return null;
    const text = groups.cited(items);
    const letter = by === "1" ? "" : `${Object.entries(ACID_SIDES[row.word]).find(([, l]) => l === by)![0]}-`;
    const word = from == null ? row.word.replace("(e)", "e") : AMINO_ACYLS.find((a) => a.acid === row.word && !a.front && !a.by)!.word;
    const whole = `${text}${text && /^(?:[LD]-|beta)/.test(hand + word) ? "-" : ""}${hand}${letter}${word}`;
    const rank = (AMINO_ACYLS.some((a) => a.common && a.acid === row.word) ? "" : "~") + items.map((i) => i.locant).sort().join(" ");
    return { text: `${head}${before}${before && /^(?:[A-Z\d]|beta)/.test(whole) ? "-" : ""}${whole}`, residues, rank };
  };

  let most: Named | null = null;
  m.atoms.forEach((_, c) => {
    const named = carboxyl(c) ? residue(c, null, new Set()) : null;
    if (named && named.residues > (most?.residues ?? 1)) most = named;
  });
  return (most as Named | null)?.text ?? null;
}
