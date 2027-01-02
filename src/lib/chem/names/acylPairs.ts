/**
 * Two acyl groups in one compound: anhydrides and peroxyanhydrides of two acids with one acid group each (P-65.7.1, P-65.7.2, P-65.7.4), written as
 * their acids are, dianhydrides of a chain of three acids (P-65.7.6.1), and the halides and pseudohalides of an acid with two acid groups (P-65.5.1,
 * P-65.5.2.1), read and written by that acid's name; the imidoyl halides and the esters of oximes, made from an acid's or a ketone's name the same
 * way. A centre whose letter is another one in the acid than in the compound has no name here, as the name would say the acid's.
 */
import { cipLabels } from "../cip";
import type { IdentityInput } from "../identity";
import { CLASS, groupsOf } from "../perception/locantGroups";
import { BENZOIC, DIACYL, HALIDES, IMIDIC, PSEUDOHALIDES, TWO_ALIKE, TWO_GROUPED } from "./table/acylWords";
import { ANHYDRIDE, MADE_WITH, PEROXYANHYDRIDE, THIOANHYDRIDE } from "./table/everyday";

type Draft = (m: IdentityInput) => { name: string; sure: boolean } | { none: string };
type Written = { name: string; sure: boolean } | null;
const CHLORIDE = ` ${HALIDES.Cl}`;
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
  const other = near(m, o).find((n) => n.to !== c)?.to ?? -1;
  const from = reached(m, c, [o, other]).sort((p, q) => p - q);
  const at = (i: number) => (i < 0 ? i : from.indexOf(i));
  const atoms = from.map((i) => { const a = m.atoms[i]; return { ...a, ...(i === o ? as : {}), ...(a.tetra ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) } } : {}) }; });
  const bonds = m.bonds.filter((b) => from.includes(b.a) && from.includes(b.b)).map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) }));
  return { acid: { atoms, bonds }, from };
}

/** The acid of two acyl groups, each `c` with its `x` as the OH. */
function acidOfTwo(m: IdentityInput, [p, q]: readonly { c: number; x: number }[]): { acid: IdentityInput; from: number[] } {
  const one = acidOf(m, p.c, p.x, { el: "O", hs: 1, charge: 0 });
  const two = acidOf(one.acid, one.from.indexOf(q.c), one.from.indexOf(q.x), { el: "O", hs: 1, charge: 0 });
  return { acid: two.acid, from: two.from.map((i) => one.from[i]) };
}

/** "Acetic benzoic anhydride", "benzoic peroxyanhydride", "benzoic thioanhydride" (P-65.7.3), "diacetic butanedioic dianhydride": null where there is no such group, more than two, or one senior to it. `order`: which of two names is first by the alphabet. */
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
  if (links.length === 2) return dianhydrideWritten(m, links, draft, order);
  if (links.length !== 1) return null;
  const [p, o, x, q] = links[0];
  if (seniorTo(m, CLASS.anhydride, [p, o, x, q])) return null;
  const made = [acidOf(m, p, o), acidOf(m, q, x)].map(({ acid, from }) => (sameLetters(m, acid, from) ? draft(acid) : { none: "" }));
  const names = made.flatMap((n) => ("name" in n && ACID.test(n.name) ? [n.name.replace(ACID, "$1")] : []));
  if (names.length < 2) return null;
  return { name: `${[...new Set(names.sort(order))].join(" ")} ${(m.atoms[o].el === "S" ? THIOANHYDRIDE : o === x ? ANHYDRIDE : PEROXYANHYDRIDE).word}`, sure: made.every((n) => "sure" in n && n.sure) };
}

/**
 * "Diacetic butanedioic dianhydride", "acetic methanedisulfonic propanoic dianhydride" (P-65.7.6.1): the acids in their order in the chain, from the
 * end that is first by the alphabet. Two ends alike with groups or places of their own stand in brackets after "bis", and that name is not said to be preferred.
 */
function dianhydrideWritten(m: IdentityInput, links: readonly number[][], draft: Draft, order: (p: string, q: string) => number): Written {
  if (links.some(([, o, x]) => o !== x || m.atoms[o].el !== "O") || seniorTo(m, CLASS.anhydride, links.flat())) return null;
  const sides = links.map(([p, o, , q], i) => [p, q].map((c) => ({ c, x: o, middle: reached(m, c, [c, o]).includes(links[1 - i][1]) })));
  const middle = sides.flatMap((two) => two.filter((s) => s.middle));
  const ends = sides.flatMap((two) => two.filter((s) => !s.middle));
  if (middle.length !== 2 || ends.length !== 2) return null;
  const parts = [acidOfTwo(m, middle), ...ends.map((e) => acidOf(m, e.c, e.x))];
  const made = parts.map(({ acid, from }) => (sameLetters(m, acid, from) ? draft(acid) : { none: "" }));
  const names = made.flatMap((n) => ("name" in n && ACID.test(n.name) ? [n.name.replace(ACID, "$1")] : []));
  if (names.length < 3) return null;
  const [first, last] = names.slice(1).sort(order);
  const { acid } = parts[1];
  // ("di" before an open chain without branches or groups, and before "benzoic")
  const plain = first === BENZOIC || (/^[a-z]+$/.test(first) && acid.atoms.filter((a) => a.el !== "C").length === 2 && acid.atoms.every((_, i) => near(acid, i).filter((n) => acid.atoms[n.to].el === "C").length < 3));
  const [open, close] = first.includes("[") ? "{}" : first.includes("(") ? "[]" : "()";
  const row = first !== last ? [first, names[0], last] : [plain ? `${TWO_ALIKE}${first}` : `${TWO_GROUPED}${open}${first}${close}`, names[0]];
  // (chlorobutanedioic acid needs no place, P-14.3.4.3; the rules' example of such an anhydride has one all the same)
  const inside = parts[0].acid;
  const bare = inside.atoms.every((a, i) => "CO".includes(a.el) && near(inside, i).filter((n) => inside.atoms[n.to].el === "C").length < 3) && inside.atoms.filter((a) => a.el === "O").length === 4;
  const unplaced = names[0].endsWith("dioic") && !/\d/.test(names[0]) && !bare;
  return { name: `${row.join(" ")} ${TWO_ALIKE}${ANHYDRIDE.word}`, sure: made.every((n) => "sure" in n && n.sure) && !row[0].startsWith(TWO_GROUPED) && !unplaced };
}

/** The acids of the name of a dianhydride in their order in the chain: "diacetic butanedioic dianhydride" has acetic acid at both ends. */
export function dianhydrideSaid(name: string): string[] | null {
  const end = ` ${TWO_ALIKE}${ANHYDRIDE.word}`;
  if (!name.toLowerCase().endsWith(end)) return null;
  const words = name.slice(0, -end.length).split(" ");
  const [, bare, held] = (words.length === 2 && new RegExp(`^(?:${TWO_ALIKE}([a-z].*)|${TWO_GROUPED}[([{](.+)[)\\]}])$`, "i").exec(words[0])) || [];
  const alike = bare ?? held;
  const acids = alike ? [alike, words[1], alike] : words.length === 3 ? words : null;
  return acids && acids.map((w) => `${w} acid`);
}

/** The class words of what stands on an acyl group, by its atoms. */
const ON_ACYL: Readonly<Record<string, string>> = { ...HALIDES, ...PSEUDOHALIDES };

/** The class word of the halogen or pseudohalogen that begins with `x`, seen from the acyl group's `c`; null where it is none that stands there to its end. */
function classWord(m: IdentityInput, c: number, x: number): string | null {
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
  return bare ? (ON_ACYL[row.map((i, k) => `${k ? "-=#"[orders[k - 1] - 1] : ""}${m.atoms[i].el}${m.atoms[i].charge ? (m.atoms[i].charge! > 0 ? "+" : "-") : ""}`).join("")] ?? null) : null;
}

/** The halogens and pseudohalogens on acyl groups: the acyl group's C or S, the first atom on it and the class word. */
const onAcyls = (m: IdentityInput) => m.bonds.flatMap((b) => [[b.a, b.b], [b.b, b.a]]).flatMap(([c, x]) => {
  const word = acyl(m, c, x) ? classWord(m, c, x) : null;
  return word ? [{ c, x, word }] : [];
});

/** "Butanedioyl dichloride", "butanedioyl bromide chloride", "oxalyl diazide", the two words by the alphabet: null where there are not two such groups, both halogens or both pseudohalogens, or one senior to them, or where the acid's name does not say both. Where two that differ could stand the other way round too, the name reads as both, and is not given. */
export function dihalideWritten(m: IdentityInput, draft: Draft): Written {
  const on = onAcyls(m);
  if (on.length !== 2) return null;
  const [p, q] = on;
  const halogens = on.filter((g) => HALIDES[m.atoms[g.x].el]).length;
  if (m.atoms[p.c].el !== m.atoms[q.c].el || halogens === 1 || seniorTo(m, m.atoms[p.c].el === "C" ? CLASS.carboxylicHalide : CLASS.sulfinylHalide, on.flatMap((g) => [g.c, g.x]))) return null;
  const { acid, from } = acidOfTwo(m, on);
  const made = sameLetters(m, acid, from) ? draft(acid) : null;
  const ends = made && "name" in made ? DIACYL.find(([end]) => made.name.endsWith(end)) : null;
  if (!made || !("name" in made) || !ends) return null;
  const words = [p.word, q.word].sort();
  return { name: `${made.name.slice(0, -ends[0].length)}${ends[1]} ${p.word === q.word ? `${TWO_ALIKE}${p.word}` : words.join(" ")}`, sure: made.sure };
}

/** The acid a name of two halides or pseudohalides is made from, and their class words: "oxalyl dichloride" is oxalic acid's. */
export function dihalideSaid(name: string): { acid: string; words: string[] } | null {
  const [last, before] = name.toLowerCase().split(" ").reverse();
  const known = Object.values(ON_ACYL);
  const alike = known.find((w) => last === `${TWO_ALIKE}${w}`);
  const words = alike ? [alike, alike] : before !== last && known.includes(last) && known.includes(before) ? [before, last] : null;
  const group = name.slice(0, -(alike ? last : `${before} ${last}`).length - 1);
  const ends = DIACYL.find(([, end]) => group.toLowerCase().endsWith(end));
  return words && ends ? { acid: group.slice(0, -ends[1].length) + ends[0], words } : null;
}

/** An acid with what two class words say in the place of its two OH, each way round; none where it has not two on acyl groups, or where a letter of its name would be another one. */
export function dihalideOf(m: IdentityInput, words: readonly string[]): IdentityInput[] {
  const on = m.atoms.flatMap((a, i) => (a.el === "O" && a.hs === 1 && near(m, i).length === 1 && acyl(m, near(m, i)[0].to, i) ? [i] : []));
  if (on.length !== 2) return [];
  return (words[0] === words[1] ? [on] : [on, [on[1], on[0]]]).map((places) => places.reduce((made, at, k) => withClass(made, at, words[k]), m)).filter((made) => sameLetters(made, m, m.atoms.map((_, i) => i)));
}

/** The group a class word says with its first atom in the place of `at`, the others behind all atoms there are. */
function withClass(m: IdentityInput, at: number, word: string): IdentityInput {
  const atoms = Object.keys(ON_ACYL).find((k) => ON_ACYL[k] === word)!;
  const row = [...atoms.matchAll(/([=#]?)([A-Z][a-z]?)([+-]?)/g)].map(([, order, el, sign]) => ({ order: order === "#" ? 3 : 2, atom: { el, hs: 0, charge: sign ? (sign === "+" ? 1 : -1) : 0 } }));
  const place = (k: number) => (k ? m.atoms.length + k - 1 : at);
  return { ...m, atoms: [...m.atoms.map((a, i) => (i === at ? { ...a, ...row[0].atom } : a)), ...row.slice(1).map((r) => r.atom)], bonds: [...m.bonds, ...row.slice(1).map((r, k) => ({ a: place(k), b: place(k + 1), order: r.order }))] };
}

/** "Benzoyl azide", "4-methylbenzene-1-sulfonyl isocyanate" (P-65.5.2.1): the chloride's name with the other class word. Null where there is no such group, a second one or a halide's beside it, or one senior to it, as the chloride is then not the principal one either. */
export function pseudohalideWritten(m: IdentityInput, draft: Draft): Written {
  const on = onAcyls(m);
  // (of two such groups none is taken alone: beside a halide's, which is the senior one, the name would say both as its class words)
  if (on.length !== 1 || HALIDES[m.atoms[on[0].x].el]) return null;
  const [{ c, x, word }] = on;
  const { acid, from } = acidOf(m, c, x, { el: "Cl", hs: 0, charge: 0 });
  const made = sameLetters(m, acid, from) ? draft(acid) : null;
  return made && "name" in made && made.name.endsWith(CHLORIDE) ? { name: `${made.name.slice(0, -CHLORIDE.length)} ${word}`, sure: made.sure } : null;
}

/**
 * "N-phenylethanimidoyl chloride", "N-hydroxybenzenecarboximidoyl chloride" (P-65.5.1, P-65.1.7.2.2, P-65.1.3.3.1): the name of the imidic acid, its
 * acyl group's ending and the halide's word. Null where there is no such group, more than one, or one senior to it or of the same class.
 */
export function imidoylHalideWritten(m: IdentityInput, draft: Draft): Written {
  const inRing = (a: number, b: number) => reached(m, a, [a, b]).includes(b);
  const on = m.atoms.flatMap((a, c) => {
    if (a.el !== "C" || a.charge) return [];
    const about = near(m, c);
    const x = about.find((n) => n.order === 1 && HALIDES[m.atoms[n.to].el])?.to, n = about.find((y) => y.order === 2 && m.atoms[y.to].el === "N")?.to;
    if (x == null || n == null || m.atoms[n].charge || inRing(c, n)) return [];
    // (a third atom that is no carbon would make it an acid of the carbonic family, as would the C of a nitrile, P-65.2.1)
    const rest = about.filter((y) => y.to !== x && y.to !== n);
    const held = near(m, n).filter((y) => y.to !== c);
    return rest.every((y) => y.order === 1 && m.atoms[y.to].el === "C" && near(m, y.to).every((z) => z.order !== 3 || m.atoms[z.to].el !== "N")) && held.every((y) => /^[CO]$/.test(m.atoms[y.to].el)) ? [{ c, x, n }] : [];
  });
  if (on.length !== 1) return null;
  const [{ c, x, n }] = on;
  if (seniorTo(m, CLASS.carboxylicHalide, [c, x, n])) return null;
  const { acid, from } = acidOf(m, c, x, { el: "O", hs: 1, charge: 0 });
  const made = sameLetters(m, acid, from) ? draft(acid) : null;
  return made && "name" in made && made.name.endsWith(IMIDIC.acid) ? { name: `${made.name.slice(0, -IMIDIC.acid.length)}${IMIDIC.acyl} ${HALIDES[m.atoms[x].el]}`, sure: made.sure } : null;
}

/** "Butane-2,3-dione bis(O-acetyloxime)", both oximes of one compound and their acyl groups alike, as "pentane-2,4-dione bis(O-phenyloxime)" (P-68.3.1.1.2), a name for general use; without letters for the double bonds, which the text shows on no such name. */
function twoOximeEsters(m: IdentityInput, on: readonly { at: number; c: number; n: number; o: number; far: number }[], draft: Draft, bracketed: (text: string) => string): Written {
  if (on.some((x) => m.bonds[x.at].stereo) || seniorTo(m, CLASS.ketone, on.flatMap((x) => [x.n, x.far]))) return null;
  const [p, q] = on;
  const one = acidOf(m, p.c, p.n, { el: "O", hs: 0 });
  // (one acid's two groups on two compounds, or a ring of them all: the second is not left with the first)
  const [c, n] = [one.from.indexOf(q.c), one.from.indexOf(q.n)];
  if (c < 0 || n < 0 || one.from.includes(p.far)) return null;
  const two = acidOf(one.acid, c, n, { el: "O", hs: 0 });
  const from = two.from.map((i) => one.from[i]);
  if (from.includes(q.far)) return null;
  const { oxime } = MADE_WITH;
  const words = on.map((x) => {
    const part = acidOf(m, x.o, x.n, { el: "N", hs: 2 });
    const made = sameLetters(m, part.acid, part.from) ? draft(part.acid) : null;
    return made && "name" in made && made.name.endsWith(oxime.of) ? made.name.slice(0, -oxime.of.length) : null;
  });
  const ketone = words[0] && words[0] === words[1] && sameLetters(m, two.acid, from) ? draft(two.acid) : null;
  return ketone && "name" in ketone ? { name: `${ketone.name} ${TWO_GROUPED}${bracketed(`${words[0]}oxime`)}`, sure: false } : null;
}

/**
 * "Propan-2-one O-acetyloxime": the ketone's or aldehyde's name and the acyl group's, as it stands on the O of hydroxylamine (P-68.3.1.1.2), a name for
 * general use: by P-65.6.3.4.1 the acyl group's ketone is senior to the imine. Null where there is no such group, more than two, or a ketone or a senior group beside it.
 */
export function oximeEsterWritten(m: IdentityInput, draft: Draft, bracketed: (text: string) => string): Written {
  const on = m.bonds.flatMap((b, at) => (b.order === 2 ? [[b.a, b.b], [b.b, b.a]] : []).flatMap(([c, n]) => {
    if (m.atoms[c].el !== "C" || m.atoms[n].el !== "N" || m.atoms[n].charge || near(m, n).length !== 2) return [];
    const o = near(m, n).find((x) => x.to !== c)!.to;
    const far = near(m, o).find((x) => x.to !== n)?.to;
    return m.atoms[o].el === "O" && far != null && acyl(m, far, o) && !reached(m, c, [n, o]).includes(o) ? [{ at, c, n, o, far }] : [];
  }));
  if (on.length === 2) return twoOximeEsters(m, on, draft, bracketed);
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
