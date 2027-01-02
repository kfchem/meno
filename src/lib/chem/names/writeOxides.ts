/**
 * The oxides of a ring's nitrogen atoms by the class name "oxide" after the name without them: pyridine 1-oxide (P-62.5 (1), P-74.2.1.2). None is
 * said to be preferred: the rules show such a name as the preferred one on amines, imines and diazenes outside rings only. An oxide stands before every other class (P-62.5,
 * P-41): its ring is the parent, and an acid or an amine beside it is a prefix, 3-carboxypyridine 1-oxide. Two that are not in one parent are
 * not built. Outside rings one oxide is written, of an amine, an imine or a diazene.
 */
import { cipLabels } from "../cip";
import { identity, symmetryOrbits, type IdentityInput } from "../identity";
import type { Way } from "../perception/locants";
import { ringParts } from "../perception/rings";
import { OXIDE } from "./table/everyday";
import { nearOf } from "./writeMultiplied";
import { partsOf } from "./writeSalts";
import * as say from "./refusals";

/** The name of `m`; `within`: an atom of the ring system (or the chain) that is its parent whatever the others are, every group then a prefix; `only`: the nitrogen whose amine or imine has the ending. */
type Draft = (m: IdentityInput, within?: readonly number[], only?: number) => { name: string; sure: boolean; way?: Way } | { none: string };

/** The pairs of a ring's nitrogen and the oxygen on it that `m` has, each by index. */
function oxidesIn(m: IdentityInput): { n: number; o: number }[] {
  const ringed = new Set(ringParts(m.atoms.length, m.bonds.map((b) => [b.a, b.b] as const)).flatMap((r) => r.atoms));
  return m.bonds.flatMap((b) => [[b.a, b.b], [b.b, b.a]].flatMap(([n, o]) => {
    const [N, O] = [m.atoms[n], m.atoms[o]];
    const pair = b.order === 1 && N.el === "N" && N.charge === 1 && !N.hs && O.el === "O" && O.charge === -1 && !O.hs && m.bonds.filter((x) => x.a === o || x.b === o).length === 1;
    return pair && ringed.has(n) ? [{ n, o }] : [];
  }));
}

/** The letter a centre or a double bond has, if it has one. */
const label = (r: { label?: string } | object | undefined) => (r && "label" in r ? r.label : undefined);

/** The one nitrogen outside rings that has an oxide: of an amine, of an imine, or of a diazene (`other`, its second nitrogen). Null where there is none, or more than one. */
function looseIn(m: IdentityInput): { n: number; o: number; other?: number } | null {
  const near = nearOf(m);
  const charged = (i: number, el: string, charge: number) => m.atoms[i].el === el && m.atoms[i].charge === charge;
  const found = m.atoms.flatMap((_, n) => {
    const o = charged(n, "N", 1) ? near[n].filter((x) => x.order === 1 && charged(x.to, "O", -1) && near[x.to].length === 1 && !m.atoms[x.to].hs) : [];
    const rest = near[n].filter((x) => x.to !== o[0]?.to);
    const twice = rest.filter((x) => x.order === 2).map((x) => x.to);
    if (o.length !== 1 || twice.length > 1 || rest.some((x) => x.order > 2 || (!/^(C|F|Cl|Br|I)$/.test(m.atoms[x.to].el) && x.to !== twice[0]))) return [];
    const other = twice.length && m.atoms[twice[0]].el !== "C" ? twice[0] : undefined;
    // (the second nitrogen has one carbon: no diazo compound, and nothing with the oxygen of an acid or a third nitrogen on it)
    if (other != null && (m.atoms[other].el !== "N" || m.atoms[other].charge || near[other].length !== 2 || near[other].some((x) => x.to !== n && m.atoms[x.to].el !== "C"))) return [];
    return [{ n, o: o[0].to, ...(other != null ? { other } : {}) }];
  });
  return found.length === 1 ? found[0] : null;
}

/** The name with the oxide of a nitrogen outside rings: "N-oxide" after an amine or an imine, whatever other groups there are (P-62.5 (1)), and after a diazene "1-oxide", or "oxide" where its two halves are alike (P-68.3.1.3.3.1). Null where that is not built. */
function looseWritten(m: IdentityInput, draft: Draft): { name: string; sure: boolean } | null {
  const loose = looseIn(m);
  if (!loose || m.groups?.length || m.atoms[loose.n].tetra) return null;
  const kept = m.atoms.flatMap((_, i) => (i === loose.o ? [] : [i]));
  const rest = partsOf({ ...m, atoms: m.atoms.map((a, i) => (i === loose.n ? { ...a, charge: 0 } : a)), bonds: m.bonds.filter((b) => b.a !== loose.o && b.b !== loose.o) }).find((p) => p.atoms.length === kept.length);
  if (!rest) return null;
  // (the letters are those of the whole compound: where the oxygen turns one, at the nitrogen's own double bond above all, no name is given)
  const [all, own] = [cipLabels(m), cipLabels(rest)];
  const bondOf = (a: number, b: number) => rest.bonds.findIndex((x) => (kept[x.a] === a && kept[x.b] === b) || (kept[x.a] === b && kept[x.b] === a));
  if (kept.some((a, i) => label(all.centres.get(a)) !== label(own.centres.get(i)))) return null;
  if (m.bonds.some((b, i) => b.a !== loose.o && b.b !== loose.o && label(all.bonds.get(i)) !== label(own.bonds.get(bondOf(b.a, b.b))))) return null;
  const n = kept.indexOf(loose.n);
  const first = draft(rest);
  if (loose.other == null) {
    const has = (d: typeof first) => "name" in d && d.way?.principal.length === 1 && d.way.principal[0].atoms.includes(n);
    const made = has(first) ? first : draft(rest, undefined, n);
    return "name" in made && has(made) ? { name: `${made.name} N-${OXIDE.word}`, sure: made.sure && made === first } : null;
  }
  const pair = [n, kept.indexOf(loose.other)];
  const has = (d: typeof first) => "name" in d && !!d.way && !d.way.principal.length && pair.every((i) => d.way!.atoms.includes(i));
  const { orbit } = symmetryOrbits(rest);
  const alike = orbit[pair[0]] === orbit[pair[1]];
  // (unlike halves: the place of each group is said, or the oxide's would say nothing)
  const made = alike && has(first) ? first : draft(rest, pair);
  if (!("name" in made) || !has(made)) return null;
  return { name: `${made.name} ${alike ? "" : `${made.way!.locants[made.way!.atoms.indexOf(n)]}-`}${OXIDE.word}`, sure: made.sure && has(first) };
}

/** The name of a structure with oxides on nitrogen atoms of its rings; null where it has none. */
export function oxideWritten(m: IdentityInput, draft: Draft, many: (n: number) => string, byLocant: (p: string, q: string) => number): { name: string; sure: boolean } | { none: string } | null {
  const oxides = oxidesIn(m);
  if (!oxides.length) return looseWritten(m, draft);
  const gone = new Set(oxides.map((x) => x.o));
  const kept = m.atoms.flatMap((_, i) => (gone.has(i) ? [] : [i]));
  const held = oxides.map((x) => kept.indexOf(x.n));
  const bare: IdentityInput = { ...m, atoms: m.atoms.map((a, i) => (gone.has(i) || oxides.some((x) => x.n === i) ? { ...a, charge: 0 } : a)), bonds: m.bonds.filter((b) => !gone.has(b.a) && !gone.has(b.b)) };
  const rest = partsOf(bare).find((p) => p.atoms.length === kept.length);
  if (!rest || m.groups?.length || m.atoms.some((a, i) => a.tetra && oxides.some((x) => x.n === i))) return { none: say.noConfiguration };
  // (a centre whose letter is another without the oxygen: the name would say the wrong one)
  const letters = (x: IdentityInput) => cipLabels({ ...x, groups: undefined });
  const [all, left] = [letters(m), letters(rest)];
  if (kept.some((a, i) => label(all.centres.get(a)) !== label(left.centres.get(i)))) return { none: say.noConfiguration };
  const first = draft(rest);
  const has = (d: typeof first) => "name" in d && !!d.way && held.every((i) => d.way!.atoms.includes(i));
  const plain = has(first) && "way" in first && !first.way!.principal.length;
  const ring = plain ? first : draft(rest, held.slice(0, 1));
  const made = has(ring) ? ring : first;
  if ("none" in made) return made;
  if (!has(made)) return { none: say.noRing };
  const way = made.way!;
  const at = (i: number) => way.locants[way.atoms.indexOf(i)];
  // (of places that are alike without the oxygens the lowest are said, all together: those that give this compound, for 1,5 and 1,8 of four like nitrogens are two, P-14.4)
  const { orbit } = symmetryOrbits(rest);
  const rows = held.reduce<number[][]>((all, h) => all.flatMap((row) => way.atoms.filter((a) => orbit[a] === orbit[h] && !row.includes(a)).map((a) => [...row, a])), [[]]);
  const sorted = (row: readonly number[]) => row.map(at).sort(byLocant);
  const moved = (row: readonly number[]): IdentityInput => {
    const on = new Map(oxides.map((x, k) => [x.o, kept[row[k]]])), charged = new Set(on.values());
    return {
      ...m,
      atoms: m.atoms.map((a, i) => (charged.has(i) ? { ...a, charge: 1 } : oxides.some((x) => x.n === i) ? { ...a, charge: 0 } : a)),
      bonds: m.bonds.map((b) => (on.has(b.a) ? { ...b, b: on.get(b.a)! } : on.has(b.b) ? { ...b, a: on.get(b.b)! } : b)),
    };
  };
  const own = rows.length > 1 ? identity(m).text : "";
  const ways = rows.map((row) => ({ row, places: sorted(row) })).sort((p, q) => p.places.map((x, i) => byLocant(x, q.places[i])).find((d) => d) ?? 0);
  const places = (ways.find(({ row }) => !own || identity(moved(row)).text === own) ?? { places: sorted(held) }).places;
  return { name: `${made.name} ${places.join(",")}-${held.length === 1 ? "" : many(held.length)}${OXIDE.word}`, sure: false };
}
