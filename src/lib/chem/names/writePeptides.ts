/**
 * The name of a chain of amino acids written (P-103.3): each residue as the acyl group of its amino acid, from the N end, with its hand, and the last
 * as the acid, its ester, its amide, its alcohol or its aldehyde (P-103.2.8). Null where a part is no amino acid of the table, a residue has one centre
 * stated and another not, or the chain closes on itself.
 * One amino acid alone is written by the same residues (P-103.1, P-103.2): `aminoAcidWritten`. Its word without a hand is taken for the L form by many, so
 * an acid that leaves the hand of one of its own carbons open has none here, nor has anything named on it: its systematic name alone is given.
 *
 * The hand is said of every residue, L too, as the rule's own example has it in full, and ξ of one whose hand is not known (P-103.3.4); and the acid group
 * that acylates where it is not the first.
 */
import type { IdentityInput } from "../identity";
import { fragmentOf, type Row } from "./table";
import { ACID_SIDES, AMINO_ACIDS, AMINO_ACYLS, BOTH_HANDS, HYDRAZIDE_END, NO_ACID_END, UNKNOWN_HAND } from "./table/amino";

/** What the writer of names gives for a group: its name as a prefix, and several of them cited with their places, and whether such places are the lower ones in the order they are cited; the R or S of a centre, whether an atom is a centre that the drawing leaves open, the word for so many alike, and whether the structure is a part cut out of another. */
export type Groups = {
  name: (x: number, from: number) => string;
  cited: (items: { locant: string; x: number; from: number; text?: string }[]) => { text: string; order: string[] };
  lower: (p: readonly string[], q: readonly string[]) => number;
  centre: (x: number) => string | undefined;
  open: (x: number) => boolean;
  times: (n: number) => string;
  cut: boolean;
};
type Named = { text: string; residues: number; size?: number };
/** With the places of its groups: all together, and as they are cited. */
type Ranked = Named & { rank: string; order: string[]; groups: number };
type Item = { locant: string; x: number; from: number; text?: string };

const ofWrittenAcid = (word: string) => AMINO_ACIDS.some((a) => a.status !== "read" && a.word.replace(/e$/, "") === word);
/** The alcohols and aldehydes that are written, each with a centre: what is on the nitrogen of a 2-hydroxyethyl amide is no residue. */
const ENDINGS: ReadonlySet<string> = new Set(AMINO_ACIDS.filter((r) => NO_ACID_END.test(r.word) && fragmentOf(r).centres?.length && ofWrittenAcid(r.word.slice(0, -2))).map((r) => r.word));
/** The atoms of glycine's nitrile. */
const GLYCINE = 4;
/** The alcohols and nitriles of amino acids that are written as they stand, with nothing on them: of glycine, which has no centre, the nitrile only, the rule's own example. */
const BARE: readonly Row[] = AMINO_ACIDS.filter((r) => (ENDINGS.has(r.word) && /ol$/.test(r.word)) || (/onitrile$/.test(r.word) && ofWrittenAcid(r.word.replace(/onitrile$/, "")) && (!!fragmentOf(r).centres?.length || fragmentOf(r).atoms.length === GLYCINE)));
const OXO = /^prolin/;

export const peptideWritten = (m: IdentityInput, groups: Groups): string | null => (m.groups?.length ? null : chainWritten(m, groups, false));
/** An amino acid that is no part of a peptide, or its ester, its amide, or any of them with groups on it (P-103.2.3, P-103.2.6, P-103.2.7). */
export const aminoAcidWritten = (m: IdentityInput, groups: Groups): string | null => chainWritten(m, groups, true);

type Near = readonly (readonly { to: number; order: number }[])[];
const nearOf = (m: IdentityInput): Near => {
  const near = m.atoms.map((): { to: number; order: number }[] => []);
  for (const b of m.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) near[p].push({ to: q, order: b.order });
  return near;
};

/** Every way `row`'s atoms but `but` lie on a structure, its atom `at` on `on`. */
const laidOn = (m: IdentityInput, near: Near) => (row: Row, at: number, on: number, but: number): Map<number, number>[] => {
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
  // (a cyclohexyl group is no phenyl group with its double bonds drawn the other way)
  return ways.filter((way) => {
    const own = new Set(way.values());
    return [...way].every(([i, x]) => !double(i) || near[x].some((n) => n.order === 2 && own.has(n.to)));
  });
};

/** The ways the whole of a structure lies on the alcohol or the nitrile of an amino acid (P-103.2.8), whatever is said of its hand. */
const bareEnds = (m: IdentityInput, near: Near): { row: Row; way: Map<number, number> }[] =>
  m.atoms.flatMap((a, c) => (a.el !== "C" || near[c].length !== 2 ? [] : BARE.flatMap((row) => {
    const { atoms, bonds } = fragmentOf(row);
    // (as many bonds too: one more closes a ring, and 2-oxa-5-azabicyclo[2.2.1]heptane is no prolinol)
    return atoms.length === m.atoms.length && bonds.length === m.bonds.length ? laidOn(m, near)(row, atoms.length - 2, c, -1).map((way) => ({ row, way })) : [];
  })));
/** Whether a structure is the alcohol or the nitrile of an amino acid and nothing more: two names of it may be used, and the rule prefers neither (P-103.2.8, P-100). */
export const endOfAminoAcid = (m: IdentityInput): boolean => bareEnds(m, nearOf(m)).length > 0;

function chainWritten(m: IdentityInput, groups: Groups, alone: boolean): string | null {
  const near = nearOf(m);
  const laid = laidOn(m, near);
  const carboxyl = (i: number) => m.atoms[i].el === "C" && near[i].some((n) => n.order === 2 && m.atoms[n.to].el === "O");
  if (!alone && !m.atoms.some((a, i) => a.el === "N" && near[i].some((n) => carboxyl(n.to)))) return null;
  const leaf = (i: number, el: string, order: number) => near[i].filter((n) => n.order === order && m.atoms[n.to].el === el && near[n.to].length === 1);
  /** Whether a carbon ends a chain as an alcohol or an aldehyde: one O and one carbon on it. */
  const ending = (i: number) => m.atoms[i].el === "C" && near[i].length === 2 && leaf(i, "O", 1).length + leaf(i, "O", 2).length === 1 && near[i].some((n) => m.atoms[n.to].el === "C");
  const mixed = m.groups?.[0];
  if (mixed && (mixed.kind !== "and" || m.groups!.length > 1 || m.atoms.some((a, i) => a.tetra && !mixed.atoms.includes(i)))) return null;

  /** What hangs on an amino acid by `to`. */
  const hanging = (to: number, own: ReadonlySet<number>): Set<number> => {
    const seen = new Set([to]);
    for (const a of seen) for (const n of near[a]) if (!own.has(n.to)) seen.add(n.to);
    return seen;
  };
  /** Whether a group has an acid, or beside an ester or an amide an ester, on carbon: the amino acid is then not the one the name ends in. */
  const senior = (inside: ReadonlySet<number>, acid: boolean) => [...inside].some((a) => near[a].some((n) => n.order === 2 && m.atoms[n.to].el === "O") && near[a].some((n) => n.order === 1 && m.atoms[n.to].el === "O" && (near[n.to].length === 1 || (!acid && carboxyl(a)))) && near[a].some((n) => m.atoms[n.to].el === "C") && (carboxyl(a) || !acid));

  /** The hand of a residue as it lies: "" where it has no centre, null where a centre is not stated or stands neither way. */
  const handOf = (row: Row, way: Map<number, number>): string | null => {
    const hands = (fragmentOf(row).centres ?? []).flatMap((c): number | [] => {
      const is = m.atoms[way.get(c.atom)!].tetra;
      // (a carbon with two groups alike is no centre: 2-methylalanine)
      if (!is) return groups.open(way.get(c.atom)!) ? 0 : [];
      const mine = c.neighbours.map((n) => way.get(n) ?? -1);
      const now = is.neighbours.map((n) => mine.indexOf(mine.includes(n) ? n : -1));
      return now.reduce((v, a, i) => now.slice(i + 1).reduce((w, b) => (b < a ? -w : w), v), is.volume * c.volume);
    });
    if (!hands.length) return "";
    if (mixed && hands.every((h) => h === hands[0])) return BOTH_HANDS;
    // (of two centres the word alone says how one stands to the other: isoleucine, threonine)
    if (hands.length === 1 && hands[0] === 0) return UNKNOWN_HAND;
    return hands.every((h) => h === 1) ? "L-" : hands.every((h) => h === -1) ? "D-" : null;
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
    const other = from == null && ending(c);
    const lying = AMINO_ACIDS.flatMap((row) => {
      const changed = NO_ACID_END.test(row.word) && !/ /.test(row.word);
      if (other !== changed || (row.status === "read" && !(changed && ENDINGS.has(row.word))) || (from != null && (row.ester || !AMINO_ACYLS.some((a) => a.acid === row.word)))) return [];
      const { atoms } = fragmentOf(row);
      const first = atoms.length - (changed ? 2 : HYDRAZIDE_END.test(row.word) ? 4 : 3);
      return (from == null ? ["1"] : Object.values(ACID_SIDES[row.word] ?? { "": "1" })).flatMap((by) => {
        const at = by === "1" ? first : atoms.findIndex((a) => a.locant === by);
        return laid(row, at, c, from == null ? -1 : at + 2).map((way) => ({ row, by, way }));
      });
    }).sort((p, q) => q.way.size - p.way.size);
    // (the largest row that has a name: what would hang on a smaller one is never named, which for a long chain takes long)
    let best: (Ranked & { size: number; row: Row }) | null = null;
    for (const { row, by, way } of lying) {
      if (best && way.size < best.size) break;
      const named = ofRow(row, by, way, from, above);
      // (the OH of a side chain with an O on it is a hydroperoxide or a peroxide, no group of that acid or of a smaller one: P-63.4.1)
      if (named === "stop") return best;
      // (the ring of tyrosine, or of two nitrogens on one carbon either as the acid's own: all places low, then those of the group cited first, P-45.2.3)
      // (alanine with two alkyl groups on its carbon 2 either way round: on the one that leaves more groups, P-45.2.1, whatever is on its nitrogen)
      const more = named && best && row === best.row ? named.groups - best.groups : 0;
      const first = !best || more > 0 || (named && more === 0 && (named.rank < best.rank || (named.rank === best.rank && row === best.row && (groups.lower(named.order, best.order) || (named.text < best.text ? -1 : 0)) < 0)));
      if (named && first) best = { ...named, size: way.size, row };
    }
    return best;
  };

  const ofRow = (row: Row, by: string, way: Map<number, number>, from: number | null, above: ReadonlySet<number>): Ranked | "stop" | null => {
    const { atoms } = fragmentOf(row);
    const own = new Set(way.values());
    if ([...own].some((i) => above.has(i))) return null;
    // (P-103.1.3: the word alone says no hand, and is read as the L form's; no smaller acid's word is taken for it either)
    if (alone && [...own].some((x) => m.atoms[x].el === "C" && !m.atoms[x].tetra && groups.open(x))) return "stop";
    const hand = handOf(row, way);
    if (hand == null) return null;
    const seen = new Set([...above, ...own]);
    const items: Item[] = [];
    // (the esters of an acid with two carboxyl groups, by the number of each, P-103.2.6)
    const sides = alone ? Object.values(ACID_SIDES[row.word] ?? ACID_SIDES[AMINO_ACIDS.find((a) => a.amino && row.ester && a.word === row.word.replace("at(e)", "ic acid"))?.word ?? ""] ?? {}) : [];
    const heads: { side: string; text: string }[] = [];
    const end = atoms.length - 1;
    const alpha = atoms.findIndex((a) => a.el === "N");
    const hydrazide = HYDRAZIDE_END.test(row.word);
    // (on tryptophan and histidine "N1" is the ring's own nitrogen, 3AA-2.2: an amide with a group on its nitrogen is not named by them)
    const ringN1 = atoms.some((a, k) => a.el === "N" && k !== alpha && k !== end && /^(?:1|N\u03c4)$/.test(a.locant));
    let before = "";
    let head = "";
    let residues = 1;
    for (const [i, x] of way) for (const { to, order } of near[x]) {
      if (own.has(to) || to === from) continue;
      // (the ring of 5-oxoproline, 3AA-15.2.6)
      const oxo = order === 2 && m.atoms[to].el === "O" && atoms[i].el === "C" && !alone && OXO.test(row.word) && atoms[i].locant === "5";
      // (a group on the nitrogen of a side chain by a double bond: arginine with its double bond drawn at the chain is a group on N-5 of ornithine)
      const twice = order === 2 && m.atoms[to].el === "C" && atoms[i].el === "N" && !alone && i !== alpha && (i !== end || hydrazide);
      if ((order !== 1 && !oxo && !twice) || above.has(to)) return null;
      if (from == null && atoms[end].el === "N") {
        // (an amide with an N on its N is a hydrazide, P-66.3.1.1, and no "N1-amino" amide; a nitroso group or a diazene is none)
        if (!hydrazide && i === end && m.atoms[to].el === "N" && !m.atoms[to].charge && !near[to].some((n) => n.order > 1 && m.atoms[n.to].el !== "C")) return null;
        // (no number is said for the nearer N of one hydrazide beside an amine's N2, and of two hydrazides on one N-N the senior is not looked for: P-66.3.3.2, P-66.3.3.3)
        if (hydrazide && (i === end - 1 || (i === end && m.atoms[to].el === "N"))) return null;
        // (an amide goes before a hydrazide, P-41)
        if (hydrazide && (alone || i === end) && [...hanging(to, own)].some((a) => m.atoms[a].el !== "N" && near[a].some((n) => n.order === 2 && /^(?:O|S|Se)$/.test(m.atoms[n.to].el)))) return null;
      }
      if (alone) {
        if (senior(hanging(to, own), !row.ester && atoms[end].el === "O")) return null;
        // (a hydrazine is no amino acid: 3-hydrazinylpropanoic acid)
        if (atoms[i].el === "N" && m.atoms[to].el === "N") return null;
        // (lidocaine is no more than an acetamide: without a hand only the plain amide goes by the amino acid)
        if (i === end && atoms[i].el === "N" && !fragmentOf(row).centres?.length) return null;
      }
      // (a peroxy acid or its ester is not named on the amino acid, P-65.1.4.1, nor is a peroxide of a side chain)
      if (atoms[i].el === "O" && m.atoms[to].el === "O") return near[x].some((n) => carboxyl(n.to)) ? null : "stop";
      // (on an N outside a ring the acyl group is a pseudoketone's and no ester's, "not azanyl benzoate": P-65.6.3.4.1, P-68.3.1.1.1.2)
      if (atoms[i].el === "O" && m.atoms[to].el === "N" && near[x].some((n) => carboxyl(n.to)) && !near[to].some((n) => n.to !== x && near[to].some((o) => o.to !== x && o.to !== n.to && hanging(n.to, new Set([to])).has(o.to)))) return null;
      if (from == null && i === end && row.ester) {
        head = `${groups.name(to, x)} `;
        heads.push({ side: "1", text: groups.name(to, x) });
        continue;
      }
      const side = sides.find((l) => atoms[i].locant === `O${l}`);
      if (side) {
        if (!row.ester) return null;
        heads.push({ side, text: groups.name(to, x) });
        continue;
      }
      if (from == null && (i === end || (i === end - 1 && NO_ACID_END.test(row.word))) && atoms[end].el === "O") return null;
      const acyl = atoms[i].el === "N" && carboxyl(to) ? residue(to, x, seen) : null;
      // (a group held twice closes a ring with the residue: the naphthyl of an alanine is no group on phenylalanine)
      if (!acyl && [...hanging(to, own)].reduce((n, a) => n + near[a].filter((b) => own.has(b.to)).length, 0) > 1) return null;
      if (i === end && ringN1 && !hydrazide) return null;
      if (acyl) residues += acyl.residues;
      if (acyl && i === alpha && !before) before = acyl.text;
      else if (!atoms[i].locant) return null;
      else items.push({ locant: atoms[i].locant, x: to, from: x, ...(acyl ? { text: acyl.text } : {}) });
    }
    if (from == null && row.ester && !head && !heads.length) return null;
    if (sides.length && heads.length) {
      const same = heads.length > 1 && heads[0].text === heads[1].text;
      const letters = (t: string) => t.replace(/[^a-z]/g, "");
      head = same ? `${groups.times(2)}${/^[a-z]+$/.test(heads[0].text) ? heads[0].text : `(${heads[0].text})`} ` : `${heads.sort((p, q) => (letters(p.text) < letters(q.text) ? -1 : 1)).map((h) => `${h.side}-${/^[a-z]+$/.test(h.text) ? h.text : `(${h.text})`}`).join(" ")} `;
    }
    // (a group on the chain of a row that has no centre makes one that no hand would say)
    if (!fragmentOf(row).centres?.length && items.some((i) => /^\d/.test(i.locant) && atoms.some((a) => a.locant === i.locant && a.el === "C"))) return null;
    const centres = new Set((fragmentOf(row).centres ?? []).map((c) => c.atom));
    // (the other centres of a residue have letters, P-103.1.3.2.1)
    const marks = [...way].flatMap(([i, x]) => (m.atoms[x].tetra && !centres.has(i) && groups.centre(x) ? [`${atoms[i].locant}${groups.centre(x)}`] : [])).sort();
    const { text: put, order } = groups.cited(items);
    const text = (marks.length ? `(${marks.join()})-` : "") + put;
    const letter = by === "1" ? "" : `${Object.entries(ACID_SIDES[row.word]).find(([, l]) => l === by)![0]}-`;
    const word = from == null ? row.word.replace("(e)", "e") : AMINO_ACYLS.find((a) => a.acid === row.word && !a.front && !a.by)!.word;
    const whole = `${text}${text && /^(?:[LD]+-|[\u03b1-\u03c9])/.test(hand + letter + word) ? "-" : ""}${hand}${letter}${word}`;
    const rank = (AMINO_ACYLS.some((a) => a.common && a.acid === row.word) ? "" : "~") + items.map((i) => i.locant).sort().join(" ");
    return { text: `${head}${before}${before && /^(?:[A-Z\d(]|[\u03b1-\u03c9])/.test(whole) ? "-" : ""}${whole}`, residues, rank, order, groups: items.length };
  };

  if (alone) {
    const all = m.atoms.flatMap((_, c) => { const r = carboxyl(c) ? residue(c, null, new Set()) : null; return r && r.residues === 1 ? [r] : []; });
    // (with a group on it, or as a part of a drug, such an alcohol has the systematic name alone)
    if (!all.length && !groups.cut) for (const { row, way } of bareEnds(m, near)) {
      const named = ofRow(row, "1", way, null, new Set());
      if (named && named !== "stop") all.push({ ...named, size: way.size });
    }
    return all.sort((p, q) => q.size! - p.size! || p.text.length - q.text.length || (p.text < q.text ? -1 : 1))[0]?.text ?? null;
  }
  let most: Named | null = null as Named | null;
  // (a carboxyl group that acylates the next residue, or its alcohol or aldehyde, ends the chain only where that one has no name; an acid, an ester or an amide goes before these two)
  const inside = (c: number) => near[c].some((n) => m.atoms[n.to].el === "N" && near[n.to].some((a) => a.to !== c && near[a.to].some((x) => x.to !== n.to && (carboxyl(x.to) || ending(x.to)))));
  const end = (c: number) => carboxyl(c) && !ending(c);
  for (const last of [(c: number) => end(c) && !inside(c), ending, (c: number) => end(c) && inside(c)]) if (!most) m.atoms.forEach((_, c) => {
    const named = last(c) ? residue(c, null, new Set()) : null;
    // (two chains of as many residues, parted by what is none: no rule is followed here, the shorter name is taken, then the first by the alphabet)
    const more = named && (named.residues - (most?.residues ?? 1) || (most ? most.text.length - named.text.length || (named.text < most.text ? 1 : -1) : 0));
    if (named && more! > 0) most = named;
  });
  return (most as Named | null)?.text ?? null;
}
