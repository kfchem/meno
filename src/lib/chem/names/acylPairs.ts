/**
 * Two acyl groups in one compound: anhydrides and peroxyanhydrides of two acids with one acid group each (P-65.7.1, P-65.7.2, P-65.7.4), written as
 * their acids are, and the halides of an acid with two acid groups (P-65.5.1), read and written by that acid's name. A centre whose letter is another
 * one in the acid than in the compound has no name here, as the name would say the acid's.
 */
import { cipLabels } from "../cip";
import type { IdentityInput } from "../identity";
import { CLASS, groupsOf } from "../perception/locantGroups";
import { DIACYL, DIHALIDES, PSEUDOHALIDES } from "./table/acylWords";
import { ANHYDRIDE, MADE_WITH, PEROXYANHYDRIDE, THIOANHYDRIDE } from "./table/everyday";

type Draft = (m: IdentityInput) => { name: string; sure: boolean } | { none: string };
type Written = { name: string; sure: boolean } | null;
const CHLORIDE = " chloride";
const ACID = /^(\S+) acid$/;
const near = (m: IdentityInput, i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));

/** Whether `c` is the C of R-CO- or the S of R-SO2- or R-SO- beside `x`, with R on carbon or, on C=O, a hydrogen. */
function acyl(m: IdentityInput, c: number, x: number): boolean {
  const on = near(m, c).filter((n) => n.to !== x);
  const oxo = on.filter((n) => n.order === 2 && m.atoms[n.to].el === "O").length;
  const rest = on.filter((n) => n.order !== 2);
  if (m.atoms[c].charge || oxo + rest.length !== on.length || rest.some((n) => n.order !== 1 || m.atoms[n.to].el !== "C")) return false;
  return m.atoms[c].el === "C" ? oxo === 1 && rest.length + (m.atoms[c].hs ?? 0) === 1 : m.atoms[c].el === "S" && (oxo === 1 || oxo === 2) && rest.length === 1;
}

/** The groups senior to those of `rank`, or as senior, that hold none of the atoms `but`; phosphorus, arsenic, boron, selenium and tellurium are taken for one. */
function seniorTo(m: IdentityInput, rank: number, but: readonly number[]): boolean {
  const ring = m.atoms.map((_, a) => near(m, a).some((n) => reached(m, n.to, [a, n.to]).includes(a)));
  return m.atoms.some((a) => /^(P|As|B|Se|Te)$/.test(a.el)) || groupsOf(m.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), m.bonds, ring).some((g) => g.rank <= rank && !g.atoms.some((a) => but.includes(a)));
}

/** The atoms reached from `from` without the bond `cut`. */
function reached(m: IdentityInput, from: number, [p, q]: readonly number[]): number[] {
  const all = new Set([from]);
  for (const a of all) for (const n of near(m, a)) if (!((a === p && n.to === q) || (a === q && n.to === p))) all.add(n.to);
  return [...all];
}

/** Whether every centre and double bond of `part` has the letter it has in `m`; `from`: which atom of `m` each of its atoms is. */
export function sameLetters(m: IdentityInput, part: IdentityInput, from: readonly number[]): boolean {
  if (!part.atoms.some((a) => a.tetra) && !part.bonds.some((b) => b.stereo)) return true;
  const [whole, own] = [cipLabels(m), cipLabels(part)];
  const said = (l: unknown) => JSON.stringify(l && typeof l === "object" && "label" in l ? l.label : null);
  const bond = new Map(m.bonds.map((b, i) => [[b.a, b.b].sort((p, q) => p - q).join(), i]));
  return part.atoms.every((a, i) => !a.tetra || said(own.centres.get(i)) === said(whole.centres.get(from[i])))
    && part.bonds.every((b, i) => !b.stereo || said(own.bonds.get(i)) === said(whole.bonds.get(bond.get([from[b.a], from[b.b]].sort((p, q) => p - q).join())!)));
}

/** The acid of one acyl group: its atoms, with the atom `o` beside `c` as its OH, or as what `as` says. */
function acidOf(m: IdentityInput, c: number, o: number, as: Partial<IdentityInput["atoms"][number]> = { el: "O", hs: 1 }): { acid: IdentityInput; from: number[] } {
  const other = near(m, o).find((n) => n.to !== c)!.to;
  const from = reached(m, c, [o, other]).sort((p, q) => p - q);
  const at = (i: number) => (i < 0 ? i : from.indexOf(i));
  const atoms = from.map((i) => { const a = m.atoms[i]; return { ...a, ...(i === o ? as : {}), ...(a.tetra ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) } } : {}) }; });
  const bonds = m.bonds.filter((b) => from.includes(b.a) && from.includes(b.b)).map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) }));
  return { acid: { atoms, bonds }, from };
}

/** "Acetic benzoic anhydride", "benzoic peroxyanhydride", "benzoic thioanhydride" (P-65.7.3): null where there is no such group, more than one, or one senior to it. `order`: which of two names is first by the alphabet. */
export function anhydrideWritten(m: IdentityInput, draft: Draft, order: (p: string, q: string) => number): Written {
  const bare = (i: number, el = "O") => m.atoms[i].el === el && !m.atoms[i].charge && near(m, i).length === 2 && near(m, i).every((n) => n.order === 1);
  const links = m.atoms.flatMap((_, o) => {
    const thio = bare(o, "S");
    if (!thio && !bare(o)) return [];
    const [p, q] = near(m, o).map((n) => n.to);
    if (acyl(m, p, o) && acyl(m, q, o)) return [[p, o, o, q]];
    if (thio) return [];
    const far = bare(q) ? q : bare(p) ? p : -1;
    const [c, d] = far < o ? [-1, -1] : [far === q ? p : q, near(m, far).find((n) => n.to !== o)!.to];
    return c >= 0 && acyl(m, c, o) && acyl(m, d, far) ? [[c, o, far, d]] : [];
  }).filter(([p, o, x, q]) => !reached(m, p, [p, o]).includes(o) && p !== q && o <= x);
  if (links.length !== 1) return null;
  const [p, o, x, q] = links[0];
  if (seniorTo(m, CLASS.anhydride, [p, o, x, q])) return null;
  const made = [acidOf(m, p, o), acidOf(m, q, x)].map(({ acid, from }) => (sameLetters(m, acid, from) ? draft(acid) : { none: "" }));
  const names = made.flatMap((n) => ("name" in n && ACID.test(n.name) ? [n.name.replace(ACID, "$1")] : []));
  if (names.length < 2) return null;
  return { name: `${[...new Set(names.sort(order))].join(" ")} ${(m.atoms[o].el === "S" ? THIOANHYDRIDE : o === x ? ANHYDRIDE : PEROXYANHYDRIDE).word}`, sure: made.every((n) => "sure" in n && n.sure) };
}

/** The two halogens alike of an acid's two acyl groups with an OH in the place of each, or the other way round. */
const exchanged = (m: IdentityInput, at: readonly number[], el: string): IdentityInput => ({ ...m, atoms: m.atoms.map((a, i) => (at.includes(i) ? { ...a, el, hs: el === "O" ? 1 : 0 } : a)) });

/** "Butanedioyl dichloride": null where there are not two such groups alike, or one senior to them, or where the acid's name does not say both. */
export function dihalideWritten(m: IdentityInput, draft: Draft): Written {
  const on = m.atoms.flatMap((a, i) => (DIHALIDES[a.el] && near(m, i).length === 1 && acyl(m, near(m, i)[0].to, i) ? [i] : []));
  const [p, q] = on.map((i) => m.atoms[near(m, i)[0].to].el);
  if (on.length !== 2 || p !== q || m.atoms[on[0]].el !== m.atoms[on[1]].el || seniorTo(m, p === "C" ? CLASS.carboxylicHalide : CLASS.sulfinylHalide, on)) return null;
  const acid = exchanged(m, on, "O");
  const made = sameLetters(m, acid, m.atoms.map((_, i) => i)) ? draft(acid) : null;
  const ends = made && "name" in made ? DIACYL.find(([end]) => made.name.endsWith(end)) : null;
  return made && "name" in made && ends ? { name: `${made.name.slice(0, -ends[0].length)}${ends[1]} ${DIHALIDES[m.atoms[on[0]].el]}`, sure: made.sure } : null;
}

/** The acid a name of two halides is made from, and the halogen: "oxalyl dichloride" is oxalic acid's. */
export function dihalideSaid(name: string): { acid: string; halogen: string } | null {
  const halogen = Object.keys(DIHALIDES).find((el) => name.toLowerCase().endsWith(` ${DIHALIDES[el]}`));
  const group = halogen ? name.slice(0, -DIHALIDES[halogen].length - 1) : "";
  const ends = DIACYL.find(([, end]) => group.toLowerCase().endsWith(end));
  return halogen && ends ? { acid: group.slice(0, -ends[1].length) + ends[0], halogen } : null;
}

/** An acid with the halogen in the place of both its OH; null where it has not two on acyl groups, or where a letter of its name would be another one. */
export function dihalideOf(m: IdentityInput, halogen: string): IdentityInput | null {
  const on = m.atoms.flatMap((a, i) => (a.el === "O" && a.hs === 1 && near(m, i).length === 1 && acyl(m, near(m, i)[0].to, i) ? [i] : []));
  const made = on.length === 2 ? exchanged(m, on, halogen) : null;
  return made && sameLetters(made, m, m.atoms.map((_, i) => i)) ? made : null;
}

/** The word of the pseudohalogen that begins with `x`, seen from the acyl group's `c`; null where it is none that stands there to its end. */
function pseudohalogen(m: IdentityInput, c: number, x: number): string | null {
  const row = [x];
  const orders: number[] = [];
  for (let [before, at] = [c, x]; ; ) {
    const on = near(m, at).filter((n) => n.to !== before);
    if (!on.length) break;
    if (on.length > 1 || row.length > 2) return null;
    [before, at] = [at, on[0].to];
    row.push(at);
    orders.push(on[0].order);
  }
  const bare = row.every((i) => !m.atoms[i].hs && !m.atoms[i].isotope);
  return bare ? (PSEUDOHALIDES[row.map((i, k) => `${k ? "-=#"[orders[k - 1] - 1] : ""}${m.atoms[i].el}${m.atoms[i].charge ? (m.atoms[i].charge! > 0 ? "+" : "-") : ""}`).join("")] ?? null) : null;
}

/** "Benzoyl azide", "4-methylbenzene-1-sulfonyl isocyanate" (P-65.5.2.1): the chloride's name with the other class word. Null where there is no such group, more than one, or one senior to it. */
export function pseudohalideWritten(m: IdentityInput, draft: Draft): Written {
  const on = m.bonds.flatMap((b) => [[b.a, b.b], [b.b, b.a]]).flatMap(([c, x]) => {
    const word = acyl(m, c, x) ? pseudohalogen(m, c, x) : null;
    return word ? [{ c, x, word }] : [];
  });
  if (on.length !== 1) return null;
  const [{ c, x, word }] = on;
  if (seniorTo(m, m.atoms[c].el === "C" ? CLASS.carboxylicHalide : CLASS.sulfinylHalide, [c, x])) return null;
  const { acid, from } = acidOf(m, c, x, { el: "Cl", hs: 0, charge: 0 });
  const made = sameLetters(m, acid, from) ? draft(acid) : null;
  return made && "name" in made && made.name.endsWith(CHLORIDE) ? { name: `${made.name.slice(0, -CHLORIDE.length)} ${word}`, sure: made.sure } : null;
}

/**
 * "Propan-2-one O-acetyloxime": the ketone's or aldehyde's name and the acyl group's, as it stands on the O of hydroxylamine (P-68.3.1.1.2), a name for
 * general use: by P-65.6.3.4.1 the acyl group's ketone is senior to the imine. Null where there is no such group, more than one, or a ketone or a senior group beside it.
 */
export function oximeEsterWritten(m: IdentityInput, draft: Draft): Written {
  const on = m.bonds.flatMap((b, at) => (b.order === 2 ? [[b.a, b.b], [b.b, b.a]] : []).flatMap(([c, n]) => {
    if (m.atoms[c].el !== "C" || m.atoms[n].el !== "N" || m.atoms[n].charge || near(m, n).length !== 2) return [];
    const o = near(m, n).find((x) => x.to !== c)!.to;
    const far = near(m, o).find((x) => x.to !== n)?.to;
    return m.atoms[o].el === "O" && far != null && acyl(m, far, o) && !reached(m, c, [n, o]).includes(o) ? [{ at, c, n, o, far }] : [];
  }));
  if (on.length !== 1) return null;
  const [{ at, c, n, o, far }] = on;
  if (seniorTo(m, CLASS.ketone, [n, far])) return null;
  const open = { ...m, bonds: m.bonds.map((b, i) => (i === at ? { ...b, stereo: undefined } : b)) };
  const [ketone, amine] = ([[c, n, { el: "O", hs: 0 }], [o, n, { el: "N", hs: 2 }]] as const).map(([from, to, as]) => {
    const part = acidOf(open, from, to, as);
    return sameLetters(m, part.acid, part.from) ? draft(part.acid) : null;
  });
  const { oxime } = MADE_WITH;
  if (!ketone || !amine || !("name" in ketone && "name" in amine) || !amine.name.endsWith(oxime.of)) return null;
  const label = m.bonds[at].stereo ? cipLabels(m).bonds.get(at) : null;
  return { name: `${label && "label" in label ? `(${label.label})-` : ""}${ketone.name} ${amine.name.slice(0, -oxime.of.length)}oxime`, sure: false };
}
