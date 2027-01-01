/**
 * The oxides of a ring's nitrogen atoms by the class name "oxide" after the name without them: pyridine 1-oxide (P-62.5 (1), P-74.2.1.2). Two or
 * more are written the same way and not said to be preferred (P-62.5 (2) has a prefix there). An oxide stands before every other class (P-62.5,
 * P-41): its ring is the parent, and an acid or an amine beside it is a prefix, 3-carboxypyridine 1-oxide. Two that are not in one parent are
 * not built.
 */
import { cipLabels } from "../cip";
import { symmetryOrbits, type IdentityInput } from "../identity";
import type { Way } from "../perception/locants";
import { OXIDE } from "./table/everyday";
import { partsOf } from "./writeSalts";
import * as say from "./refusals";

/** The name of `m`; `within`: the atoms of the ring that is its parent whatever the others are, every group then a prefix. */
type Draft = (m: IdentityInput, within?: readonly number[]) => { name: string; sure: boolean; way?: Way } | { none: string };

/** The atoms joined to `x` by bonds in rings, and theirs in turn: its ring system. */
function systemOf(m: IdentityInput, x: number): number[] {
  const near = (a: number, but = -1) => m.bonds.flatMap((b, i) => (i === but ? [] : b.a === a ? [{ to: b.b, i }] : b.b === a ? [{ to: b.a, i }] : []));
  const ringed = (a: number, to: number, i: number) => {
    const seen = new Set([a]);
    for (const y of seen) for (const n of near(y, i)) seen.add(n.to);
    return seen.has(to);
  };
  const out = new Set([x]);
  for (const a of out) for (const n of near(a)) if (!out.has(n.to) && ringed(a, n.to, n.i)) out.add(n.to);
  return [...out];
}

/** The pairs of a ring's nitrogen and the oxygen on it that `m` has, each by index. */
function oxidesIn(m: IdentityInput): { n: number; o: number }[] {
  return m.bonds.flatMap((b) => [[b.a, b.b], [b.b, b.a]].flatMap(([n, o]) => {
    const [N, O] = [m.atoms[n], m.atoms[o]];
    const pair = b.order === 1 && N.el === "N" && N.charge === 1 && !N.hs && O.el === "O" && O.charge === -1 && !O.hs && m.bonds.filter((x) => x.a === o || x.b === o).length === 1;
    return pair && systemOf(m, n).length > 2 ? [{ n, o }] : [];
  }));
}

/** The name of a structure with oxides on nitrogen atoms of its rings; null where it has none. */
export function oxideWritten(m: IdentityInput, draft: Draft, many: (n: number) => string, byLocant: (p: string, q: string) => number): { name: string; sure: boolean } | { none: string } | null {
  const oxides = oxidesIn(m);
  if (!oxides.length) return null;
  const gone = new Set(oxides.map((x) => x.o));
  const kept = m.atoms.flatMap((_, i) => (gone.has(i) ? [] : [i]));
  const held = oxides.map((x) => kept.indexOf(x.n));
  const bare: IdentityInput = { ...m, atoms: m.atoms.map((a, i) => (gone.has(i) || oxides.some((x) => x.n === i) ? { ...a, charge: 0 } : a)), bonds: m.bonds.filter((b) => !gone.has(b.a) && !gone.has(b.b)) };
  const rest = partsOf(bare).find((p) => p.atoms.length === kept.length);
  if (!rest || m.groups?.length || m.atoms.some((a, i) => a.tetra && oxides.some((x) => x.n === i))) return { none: say.noConfiguration };
  // (a centre whose letter is another without the oxygen: the name would say the wrong one)
  const letters = (x: IdentityInput) => cipLabels({ ...x, groups: undefined });
  const [all, own] = [letters(m), letters(rest)];
  const label = (r: { label?: string } | object | undefined) => (r && "label" in r ? r.label : undefined);
  if (kept.some((a, i) => label(all.centres.get(a)) !== label(own.centres.get(i)))) return { none: say.noConfiguration };
  const first = draft(rest);
  const has = (d: typeof first) => "name" in d && !!d.way && held.every((i) => d.way!.atoms.includes(i));
  const plain = has(first) && "way" in first && !first.way!.principal.length;
  const ring = plain ? first : draft(rest, systemOf(rest, held[0]));
  const made = has(ring) ? ring : first;
  if ("none" in made) return made;
  if (!has(made)) return { none: say.noRing };
  const way = made.way!;
  const at = (i: number) => way.locants[way.atoms.indexOf(i)];
  // (of two places that are alike without the oxygen the lower is said)
  const { orbit } = symmetryOrbits(rest);
  const lowest = way.atoms.filter((a) => orbit[a] === orbit[held[0]]).map(at).sort(byLocant)[0];
  const places = held.length === 1 ? [lowest] : held.map(at).sort(byLocant);
  // (beside another nitrogen of the parent with a lower number: whether the oxide or the groups have the low numbers is not settled here)
  const lowestN = way.atoms.filter((a) => rest.atoms[a].el === "N").map(at).sort(byLocant)[0] === places[0];
  return { name: `${made.name} ${places.join(",")}-${held.length === 1 ? "" : many(held.length)}${OXIDE.word}`, sure: made.sure && held.length === 1 && lowestN && !way.principal.length };
}
