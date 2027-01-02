/**
 * Anions whose charge is on no ending of a neutral class (P-72.2.2.1, P-72.2.2.2, P-72.3): each is written as the uncharged compound that has the
 * same parent and the same places, and the word of that one's ending or parent is changed. Every name is read back before it is given.
 */
import type { IdentityInput } from "../identity";
import { inAlphabet } from "./alphabet";
import { ringedOf } from "./amidinium";
import { bracketed } from "./brackets";
import { ACYL_OF_AMIDINE, AMINEDIIDE, AMINOXIDE, AZINATE, ETHYNEDIIDE, SELENO_FOR_THIO, UIDE } from "./table/ions";
import { TABLE } from "./table/index";
import { nearOf } from "./writeMultiplied";
import { chargedFirst, type Likeness } from "./writeSalts";

type Made = { name: string; sure: boolean } | { none: string };
type Draft = (input: IdentityInput, fourOnN?: boolean, seen?: Likeness) => Made;
type Reads = (word: string) => boolean;
type Named = { word: string; sure: boolean };

const full = (w: string) => w.replace(/\((\w)\)/g, "$1");
const hydride = (structure: string): string => full(TABLE.find((r) => r.kind === "parent" && !r.ion && r.status === "preferred" && r.structure === structure)!.word);
const WORD: Readonly<Record<string, string>> = { P: hydride("P"), As: hydride("[AsH3]"), Sb: hydride("[SbH3]"), Si: hydride("[SiH4]"), Ge: hydride("[GeH4]"), Sn: hydride("[SnH4]"), Pb: hydride("[PbH4]"), B: hydride("B") };
const AZANE = full(TABLE.find((r) => r.kind === "parent" && !r.ion && r.structure === "N" && full(r.word).endsWith(WORD.P.slice(-3)))!.word);
const CARBONYL = TABLE.find((r) => r.kind === "prefix" && r.needs && r.structure === "*C=O")!.word;
const THIOL = TABLE.find((r) => r.kind === "suffix" && r.structure === "*S")!.word;
const IDE = full(TABLE.find((r) => r.kind === "ion" && r.value === -1)!.word);
const noE = (w: string) => w.replace(/e$/, "");

/** The structure without these atoms and their bonds; what was held by them gets the atoms of `more`, each in the place of the one that went. */
function without(m: IdentityInput, out: readonly number[], more: readonly { on: number; el: string; hs: number }[] = []): { m: IdentityInput; at: readonly number[] } | null {
  const kept = m.atoms.flatMap((_, i) => (out.includes(i) ? [] : [i]));
  const near = nearOf(m);
  const to = (x: number) => (x < 0 ? x : kept.indexOf(x));
  // (a hand that one of them is part of would be another's, but where a new atom stands in its place)
  const instead = (on: number) => { const gone = near[on].filter((n) => out.includes(n.to)); const k = more.findIndex((a) => a.on === on); return gone.length === 1 && k >= 0 && more.every((a, i) => i === k || a.on !== on) ? { gone: gone[0].to, now: kept.length + k } : null; };
  const placed = (on: number, x: number) => { const i = out.includes(x) ? instead(on) : null; return i && i.gone === x ? i.now : to(x); };
  if (out.some((x) => near[x].some((n) => m.atoms[n.to].tetra && !out.includes(n.to) && !instead(n.to)))) return null;
  const bonds = m.bonds.filter((b) => !out.includes(b.a) && !out.includes(b.b)).map((b) => ({ ...b, a: to(b.a), b: to(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: b.stereo.refs.map(to) as [number, number] } } : {}) }));
  if (bonds.some((b) => b.stereo?.refs.some((r) => r === -1))) return null;
  const atoms: IdentityInput["atoms"][number][] = kept.map((i) => { const a = m.atoms[i]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((x) => placed(i, x)) } } : a; });
  const at = more.map(({ on, el, hs }) => { atoms.push({ el, hs }); bonds.push({ a: to(on), b: atoms.length - 1, order: 1 }); return atoms.length - 1; });
  return { m: { ...m, atoms, bonds }, at };
}
const withAtom = (m: IdentityInput, i: number, atom: Partial<IdentityInput["atoms"][number]>): IdentityInput => ({ ...m, atoms: m.atoms.map((a, k) => (k === i ? { ...a, ...atom } : a)) });

/** The name of a hydride of one atom with all that it holds before it. */
function onHydride(m: IdentityInput, at: number, draft: Draft): { before: string; sure: boolean } | null {
  const { seen = m, all } = chargedFirst(m, [at], ringedOf(m));
  const made = draft(m, false, { ...seen, within: [at], prefixed: true });
  const word = WORD[m.atoms[at].el];
  return "none" in made || !made.name.endsWith(word) ? null : { before: made.name.slice(0, -word.length), sure: made.sure && all };
}

/** A carbanion, whose carbon is on the parent and has the low place as that of an ending has (P-31.1.4.3.1, P-72.2.2.1): the thiol there, with "ide" for its ending. */
function onCarbon(m: IdentityInput, charged: readonly number[], draft: Draft, reads: Reads): Named | null {
  if (charged.some((i) => m.atoms[i].tetra)) return null;
  const plain = { ...m, atoms: m.atoms.map((a, i) => (charged.includes(i) ? { ...a, charge: 0 } : a)) };
  const thiols = without(plain, [], charged.map((on) => ({ on, el: "S", hs: 1 })))!;
  const { seen, all } = chargedFirst(thiols.m, thiols.at, ringedOf(thiols.m));
  // (an ester of phosphorus or boron is senior to a thiol, but not to an anion, P-41)
  const made = draft(thiols.m, false, { ...(seen ?? thiols.m), onCarbon: true });
  if ("none" in made || !made.name.endsWith(THIOL)) return null;
  const stem = made.name.slice(0, -THIOL.length);
  const word = (charged.length > 1 ? stem : stem.replace(/e(?=(?:-\d+[a-z]?'*-)?$)/, "")) + IDE;
  return reads(word) ? { word, sure: made.sure && all && charged.length === 1 } : null;
}

/** An amine's N with both its hydrons gone, by the thiol's name as above (P-72.2.2.2.3): "methanaminediide", "benzenaminediide". */
function aminediide(m: IdentityInput, at: number, draft: Draft, reads: Reads): Named | null {
  const thiol = withAtom(m, at, { el: "S", charge: 0, hs: 1 });
  const { seen, all } = chargedFirst(thiol, [at], ringedOf(thiol));
  const made = draft(thiol, false, seen ?? thiol);
  if ("none" in made || !made.name.endsWith(THIOL)) return null;
  const word = made.name.slice(0, -THIOL.length).replace(/e(?=(?:-\d+[a-z]?'*-)?$)/, "") + AMINEDIIDE;
  return reads(word) ? { word, sure: made.sure && all } : null;
}

/** A group on nitrogen: its word, and whether it has groups of its own. */
type Held = { text: string; own: boolean };
/** What a nitrogen holds, each group by its word: as the hydride of antimony has it, and the acyl groups of imidic (P-65.1.7.2.2, P-66.4.1.2.1.3) and carbonic acids (P-65.6.3.2.3), which no hydride shows. */
function heldBy(m: IdentityInput, at: number, x: number, draft: Draft): Held[] {
  const near = nearOf(m);
  const side = new Set([x]);
  for (const y of side) for (const n of near[y]) if (n.to !== at) side.add(n.to);
  if (side.has(at)) return [];
  const others = m.atoms.flatMap((_, i) => (side.has(i) ? [] : [i]));
  const [double, ...doubles] = near[x].filter((n) => n.order === 2);
  const imidic = m.atoms[x].el === "C" && !!double && m.atoms[double.to].el === "N";
  const own = without(m, others, [{ on: x, el: "Sb", hs: 2 }]);
  const plain = own && !imidic ? onHydride(own.m, own.at[0], draft) : null;
  if (plain) return [/^[([{]/.test(plain.before) ? { text: plain.before.slice(1, -1), own: true } : { text: plain.before, own: false }];
  if (m.atoms[x].el !== "C" || !double || doubles.length) return [];
  if (imidic) {
    const amide = without(m, others, [{ on: x, el: "N", hs: 2 }]);
    const made = amide && draft(amide.m);
    if (!made || "none" in made) return [];
    return ACYL_OF_AMIDINE.flatMap(({ amidine, acyl }) => (made.name.endsWith(amidine) ? [made.name.slice(0, -amidine.length) + acyl] : [])).flatMap((w) => [w, w.replace(/N''/g, "N'"), w.replace(/N''?/g, "N")]).map((text) => ({ text, own: /[^a-z]|carbox/.test(text) }));
  }
  const [oxygen, more] = near[x].filter((n) => n.order === 1 && n.to !== at);
  if (m.atoms[double.to].el !== "O" || !oxygen || more || m.atoms[oxygen.to].el !== "O") return [];
  const [oxy] = heldBy(m, x, oxygen.to, draft);
  return oxy ? [{ text: (oxy.own ? bracketed(oxy.text) : oxy.text) + CARBONYL, own: true }] : [];
}

/** An anion of nitrogen outside rings, by the words of what it holds (P-72.2.2.2.4). */
function azanide(m: IdentityInput, at: number, parent: string, draft: Draft, reads: Reads): Named | null {
  const near = nearOf(m)[at];
  const whole = onHydride(withAtom(m, at, { el: "Sb", charge: 0, hs: (m.atoms[at].hs ?? 0) + 1 }), at, draft);
  if (whole && reads(whole.before + parent)) return { word: whole.before + parent, sure: false };
  if (near.some((n) => n.order !== 1) || near.length > 2) return null;
  const [p = [], q] = near.map((n) => heldBy(withAtom(m, at, { charge: 0 }), at, n.to, draft));
  const said = (g: Held, first: boolean) => (g.own || !first ? bracketed(g.text) : g.text);
  for (const a of p) for (const b of q ?? [null]) {
    const both = b && [a, b].sort((u, v) => inAlphabet(u.text, v.text));
    const word = (!both ? said(a, true) : a.text === b!.text ? (a.own ? `bis${bracketed(a.text)}` : `di${a.text}`) : said(both[0], true) + said(both[1], false)) + parent;
    if (reads(word)) return { word, sure: false };
  }
  return null;
}

/** The anion of a hydroxylamine or an oxime on its oxygen (P-72.2.2.2.2). */
function aminoxide(m: IdentityInput, at: number, n: number, draft: Draft, reads: Reads): Named | null {
  if (m.bonds.some((b) => b.stereo && (b.a === n || b.b === n))) return oximate(m, at, draft, reads);
  const kept = without(m, [at]);
  const near = kept && nearOf(m)[n].filter((b) => b.to !== at);
  if (!near || m.atoms[n].charge || near.some((b) => m.atoms[b.to].el === "N")) return null;
  const i = n - Number(at < n);
  const on = onHydride(withAtom(kept.m, i, { el: "Sb", hs: (m.atoms[n].hs ?? 0) + 1 }), i, draft);
  const word = on ? on.before + AMINOXIDE : "";
  if (word && reads(word)) return { word, sure: on!.sure && near.length === 2 && near.every((b) => b.order === 1 && m.atoms[b.to].el === "C") };
  return azanide(kept.m, i, AMINOXIDE, draft, reads);
}

/** The anion of an oxime drawn as E or Z: the word of its N as its ether has it, "{[(E)-(butan-2-ylidene)amino]oxy}methanol". */
function oximate(m: IdentityInput, at: number, draft: Draft, reads: Reads): Named | null {
  const ether = without(withAtom(m, at, { charge: 0 }), [], [{ on: at, el: "C", hs: 2 }])!;
  const made = draft(without(ether.m, [], [{ on: ether.at[0], el: "O", hs: 1 }])!.m);
  const inner = "none" in made ? null : /^[[({]{2}(.+)amino[\])}]oxy[\])}]methanol$/.exec(made.name);
  const word = inner ? inner[1] + AMINOXIDE : "";
  return word && reads(word) ? { word, sure: false } : null;
}

/** The anion of an aci-nitro compound (P-67.1.6): R=N(O)-O-. */
function azinate(m: IdentityInput, n: number, draft: Draft, reads: Reads): Named | null {
  const near = nearOf(m)[n];
  const oxygens = near.filter((b) => m.atoms[b.to].el === "O" && m.atoms[b.to].charge === -1).map((b) => b.to);
  const kept = oxygens.length === 2 && near.length === 3 && near.some((b) => b.order === 2 && m.atoms[b.to].el === "C") && m.atoms.every((a, i) => !a.charge || i === n || oxygens.includes(i)) ? without(m, oxygens) : null;
  if (!kept) return null;
  const i = n - oxygens.filter((o) => o < n).length;
  const on = onHydride(withAtom(kept.m, i, { el: "Sb", charge: 0, hs: 1 }), i, draft);
  const word = on ? on.before + AZINATE : "";
  return word && reads(word) ? { word, sure: on!.sure } : null;
}

/** An anion with its charge on the chalcogen of an acid that has no other name here, by its ester, whose alkyl word goes (P-65.6.3.3.5, P-65.6.3.3.7, P-67.1.3.2): "O-ethyl carbonothioate". */
function asEster(m: IdentityInput, charged: readonly number[], draft: Draft, reads: Reads): Named | null {
  const near = nearOf(m);
  // (one that the acid has not as well: "O,O-dimethyl" would not say which of the two was added)
  for (const [alkyl, carbons] of [["methyl", 1], ["ethyl", 2], ["propyl", 3]] as const) {
    const plain = { ...m, atoms: m.atoms.map((a, i) => (charged.includes(i) ? { ...a, charge: 0 } : a)) };
    const on = without(plain, [], charged.map((x) => ({ on: x, el: "C", hs: carbons === 1 ? 3 : 2 })))!;
    let ester = on;
    for (let k = 2; k <= carbons; k++) ester = without(ester.m, [], ester.at.map((x) => ({ on: x, el: "C", hs: k === carbons ? 3 : 2 })))!;
    const made = draft(ester.m);
    if ("none" in made) continue;
    const word = made.name.replace(new RegExp(`(?<=^| )(?:(?:S|O|Se)'*(?:,(?:S|O|Se)'*)*-)?(?:di|tri)?${alkyl} `), "");
    if (word !== made.name && reads(word)) return { word, sure: false };
  }
  // (-CO-Se(-) as the thio acid's ion, -SO2-S(-) as the sulfonate: their esters are not written)
  if (charged.length !== 1) return null;
  const [at] = charged, [acid] = near[at];
  if (m.atoms[acid.to].el === "C") {
    const se = near[acid.to].find((n) => m.atoms[n.to].el === "Se")?.to;
    return se == null ? null : likeIon(m, se, "S", SELENO_FOR_THIO.acid, draft, reads);
  }
  return m.atoms[at].el === "S" && m.atoms[acid.to].el === "S" ? likeIon(m, at, "O", SELENO_FOR_THIO.sulfonate, draft, reads) : null;
}
/** An ion by that of its like with another element for one atom, `to` for the ending `from`. */
function likeIon(m: IdentityInput, at: number, el: string, [from, to]: readonly [string, string], draft: Draft, reads: Reads): Named | null {
  const made = draft(withAtom(m, at, { el }));
  const word = "none" in made || !made.name.endsWith(from) ? "" : made.name.slice(0, -from.length) + to;
  return word && reads(word) ? { word, sure: false } : null;
}

/** Ethyne without its two hydrons. */
export const isEthynediide = (m: IdentityInput): boolean => m.atoms.length === 2 && m.bonds[0].order === 3 && m.atoms.every((a) => a.el === "C" && a.charge === -1);

/** An anion of the kinds above by its name, or null. `reads`: whether a name, as it stands or with the charge behind it, is the ion's. */
export function anionNamed(m: IdentityInput, draft: Draft, reads: Reads): Named | null {
  const near = nearOf(m);
  const ringed = ringedOf(m);
  const net = m.atoms.reduce((n, a) => n + (a.charge ?? 0), 0);
  if (net === -1) {
    const aci = m.atoms.findIndex((a, i) => a.el === "N" && a.charge === 1 && near[i].filter((b) => m.atoms[b.to].el === "O" && m.atoms[b.to].charge === -1).length === 2);
    if (aci >= 0) return azinate(m, aci, draft, reads);
  }
  if (net === -2) {
    if (isEthynediide(m)) return reads(ETHYNEDIIDE) ? { word: ETHYNEDIIDE, sure: true } : null;
    const twice = m.atoms.findIndex((a, i) => a.el === "N" && a.charge === -2 && near[i].length === 1 && near[i][0].order === 1 && m.atoms[near[i][0].to].el === "C");
    if (twice >= 0 && m.atoms.every((a, i) => !a.charge || i === twice)) return aminediide(m, twice, draft, reads);
  }
  // (a nitro group's two charges cancel each other, and a carbanion beside it has its own)
  const nitro = new Set(m.atoms.flatMap((a, i) => {
    const o = a.el === "N" && a.charge === 1 && near[i].some((b) => b.order === 2 && m.atoms[b.to].el === "O") ? near[i].filter((b) => m.atoms[b.to].el === "O" && m.atoms[b.to].charge === -1) : [];
    return o.length === 1 ? [i, o[0].to] : [];
  }));
  const charged = m.atoms.flatMap((a, i) => (a.charge && !nitro.has(i) && !near[i].some((b) => m.atoms[b.to].charge && !nitro.has(b.to)) ? [i] : []));
  if (!charged.length || net !== -charged.length || charged.some((i) => m.atoms[i].charge !== -1)) return null;
  const el = m.atoms[charged[0]].el;
  if (charged.every((i) => m.atoms[i].el === "C")) return charged.length < 3 ? onCarbon(m, charged, draft, reads) : null;
  if (charged.every((i) => /^(?:O|S|Se)$/.test(m.atoms[i].el) && near[i].length === 1)) {
    const on = near[charged[0]][0].to;
    if (charged.length === 1 && el === "O" && m.atoms[on].el === "N" && !ringed[on]) return aminoxide(m, charged[0], on, draft, reads);
    const acid = near[on].some((b) => b.order === 2 && /^(?:O|S|Se)$/.test(m.atoms[b.to].el));
    if (acid) return charged.every((i) => near[i][0].to === on) ? asEster(m, charged, draft, reads) : null;
    return charged.length === 1 && el === "Se" && m.atoms[on].el === "C" ? likeIon(m, charged[0], "S", SELENO_FOR_THIO.thiolate, draft, reads) : null;
  }
  const [at] = charged;
  if (charged.length > 1 || ringed[at]) return null;
  if (el === "N") return near[at].some((b) => m.atoms[b.to].el === "N") ? null : azanide(m, at, noE(AZANE) + IDE, draft, reads);
  const bonds = near[at].reduce((n, b) => n + b.order, 0) + (m.atoms[at].hs ?? 0);
  // (a hydride ion added to boron, P-72.3: what it holds, as a hydride of four places has it)
  const added = el === "B" && bonds === 4;
  if (!added && !(el in WORD && el !== "B" && bonds === (/^(?:P|As|Sb)$/.test(el) ? 2 : 3))) return null;
  const on = onHydride(withAtom(m, at, added ? { el: "Si", charge: 0 } : { charge: 0, hs: (m.atoms[at].hs ?? 0) + 1 }), at, draft);
  const word = on ? on.before + noE(WORD[el]) + (added ? UIDE : IDE) : "";
  return word && reads(word) ? { word, sure: on!.sure } : null;
}
