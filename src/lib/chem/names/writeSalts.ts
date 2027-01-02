/**
 * The name of a salt (P-65.6.2, P-77.1). An organic ion is named as the neutral compound it comes from, its ending changed for the ion's
 * (the rows of ./table/ions), and that name stands only where it is read back as the ion.
 */
import { inAlphabet } from "./alphabet";
import { OXALIC_GROUP } from "./table/ions";
import { hydrogensFolded, identity, type IdentityAtom, type IdentityInput } from "../identity";
import { CLASS, groupsOf } from "../perception/locantGroups";
import { readName } from "./read";
import * as say from "./refusals";
import { amidiniumAt, anionElsewhereToo, chargeWays, ringedOf, sameOnLikeAtoms } from "./amidinium";
import { bracketed } from "./brackets";
import { bondsOf } from "./rings";
import { beside, chargeOf, structureOf } from "./salts";
import { TABLE } from "./table/index";
import { KEPT_HYDROGEN } from "./table/others";
import { LAMBDA } from "./table/rings";
import { ADDUCT, namedAsMetal, HYDRATES } from "./table/simple";
import { HALF_HYDRATES } from "./table/everyday";
import { ANOMERS, NEU5AC, SUGAR_ENDS } from "./table/sugarEnds";
import { anionOf } from "./writeAcids";
import { anionNamed, isEthynediide } from "./writeAnions";
import { nearOf } from "./writeMultiplied";
import { symbolOf } from "./isotopes";
import { placesNeeded, symbols, withoutIsotopes } from "./writeIsotopes";
import { withoutHydrogens } from "./writeNucleosides";
import { PARENT_ELEMENTS } from "../perception/locants";
import type { Row } from "./table";
import { ACID_SIDES, AMINO_ACIDS } from "./table/amino";

/** What an ion is named by: nitrogen with four bonds and no charge on it, and beside that cations as they are. */
export type Charges = boolean | "cations";
/** A structure as the choice of a parent sees it: `within`, the ring that is the parent whatever the others are; `prefixed`, every group of it said before the parent, for a class that stands before them all; `only`, the nitrogen whose amine or imine alone has the ending; `placed`, an atom whose unit has the place of every group said. */
export type Likeness = IdentityInput & { within?: readonly number[]; /** The atom of the parent that holds the charge: its place is low before those of groups. */ low?: number; /** The parent is of carbon, whatever acid of phosphorus or boron is beside it: a carbanion's. */ onCarbon?: true; prefixed?: boolean; only?: number; placed?: number; /** The atom of a like part its middle hangs from; the last atom is there in the middle's place, and is not said. */ linked?: number };
type Times = (n: number, grouped?: boolean) => string;
type Draft = (input: IdentityInput, fourOnN?: Charges, seen?: Likeness) => { name: string; sure: boolean; of?: string; /** The parent: a chain or a ring, and its atoms. */ way?: { kind: string; atoms: readonly number[] } } | { none: string };
type Named = { word: string; row?: Row; sure: boolean };

const full = (w: string) => w.replace(/\((\w)\)/g, "$1");
const neutral = (s = "") => s.replace(/\[O-\]/g, "O").replace(/\[S-\]/g, "S").replace(/\[Se-\]/g, "[SeH]").replace(/\[NH(?:[23]\+|-)\]/g, "N");
/** The letters of a thio acid as they are written: "thioic S-acid" (P-65.1.5.1). */
export const lettersUp = (word: string): string => word.replace(/ [so](?:,[so])*(?=-acid$)/, (l) => l.toUpperCase());

/** The structure with every charge that the O and the S of one thio acid group share drawn on the S: CH3-CS-O(-) and CH3-CO-S(-) are one ion (P-72.2.2.2.1.1). */
function onSulfur(m: IdentityInput): IdentityInput {
  const near = m.atoms.map((_, i) => m.bonds.flatMap((b, bond) => (b.a === i ? [{ to: b.b, order: b.order, bond }] : b.b === i ? [{ to: b.a, order: b.order, bond }] : [])));
  const [atoms, bonds] = [m.atoms.slice(), m.bonds.slice()];
  m.atoms.forEach((a, c) => {
    const ends = a.el === "C" ? near[c].filter((n) => near[n.to].length === 1 && /^(?:O|S|Se)$/.test(m.atoms[n.to].el) && !m.atoms[n.to].hs) : [];
    const o = ends.find((n) => n.order === 1 && m.atoms[n.to].el === "O" && m.atoms[n.to].charge === -1);
    const s = ends.find((n) => n.order === 2 && m.atoms[n.to].el !== "O" && !m.atoms[n.to].charge);
    if (ends.length !== 2 || !o || !s) return;
    atoms[o.to] = { ...atoms[o.to], charge: 0 };
    atoms[s.to] = { ...atoms[s.to], charge: -1 };
    bonds[o.bond] = { ...bonds[o.bond], order: 2 };
    bonds[s.bond] = { ...bonds[s.bond], order: 1 };
  });
  return { ...m, atoms, bonds };
}
/** Whether two readings are one ion, its charge drawn on the one or the other atom of its thio acid group, and `input` is that ion: then the name says one ion, this one. */
export function drawnTwoWays(readings: readonly { input: IdentityInput; identity: string }[], input: IdentityInput): boolean {
  if (readings.length !== 2 || !input.atoms.some((a) => a.charge === -1 && /^(?:O|S|Se)$/.test(a.el))) return false;
  // (of two such groups the drawing may have one charge on O and one on S: that ion too)
  const own = identity(onSulfur(input)).text;
  return readings.every((r) => identity(onSulfur(r.input)).text === own);
}

const SALT = TABLE.filter((r) => r.kind === "salt" && r.status !== "read");
const HALIDES = TABLE.filter((r) => r.kind === "hydrohalide");
/** The word of each neutral ending or parent, and the ion's: the rows that differ by a hydron only. */
const ENDINGS = TABLE.filter((r) => r.status === "preferred" && (r.kind === "ester" || r.ester || (r.ion && r.kind !== "salt" && r.structure))).flatMap((to) =>
  TABLE.filter((from) => (from.kind === "suffix" || from.kind === "functional") && from !== to && !from.ester && !from.ion && (from.structure === neutral(to.structure) || (to.kind === "ester" && to.swapped?.some((s) => from.structure === neutral(s.structure))))).flatMap((from) => [{ from: lettersUp(full(from.word)), to }, ...(from.apart ? [{ from: `(${lettersUp(full(from.word))})`, to: { ...to, word: `(${to.word})` } }] : [])]),
).sort((p, q) => q.from.length - p.from.length);
/** An amino acid with two acids and the word of its dianion, and what stands before the ending of an amino acid's cation. */
export const TWO_ACIDS = AMINO_ACIDS.filter((r) => ACID_SIDES[r.word]).flatMap((from) => AMINO_ACIDS.filter((to) => to.ester && to.structure === from.structure).map((to) => ({ from: from.word, to: full(to.word) })));
const PROBE = (charge: number) => SALT.find((r) => chargeOf(structureOf(r)) === charge)!.word;
const AMINIUM = TABLE.find((r) => r.kind === "ion" && r.structure === "*[NH3+]")!.word;
const IDE = full(TABLE.find((r) => r.kind === "ion" && r.value === -1)!.word);
const PHOSPHANE = full(TABLE.find((r) => r.kind === "parent" && !r.ion && r.status === "preferred" && r.structure === "P")!.word);
const AZANE = full(TABLE.find((r) => r.kind === "parent" && !r.ion && r.structure === "N" && full(r.word).endsWith(PHOSPHANE.slice(-3)))!.word);
const identities = new Map<Row, string>();
/** What a row of the table is, kept: it is asked for with every ion. */
const identityOf = (row: Row): string => { const known = identities.get(row) ?? identity(structureOf(row)).text; identities.set(row, known); return known; };
const WATER = identity(structureOf(TABLE.find((r) => r.kind === "parent" && !r.ion && r.structure === "O")!)).text;
const HYDRON = TABLE.find((r) => r.kind === "ion" && r.value === 1)!;
const AMINO_CATIONS = AMINO_ACIDS.filter((r) => r.ion === "cation").map((r) => r.word.replace(/\(\d\+\)$/, "").slice(0, -HYDRON.word.length));
/** The e that an ending which begins with a vowel or y takes away (P-16.7.1), in a spiro name inside its bracket: "...-1'-pyrrolidin]-8-ylium". */
const LAST_E = /e(?=\]?$)/;
const YLIUM = TABLE.find((r) => r.kind === "ion" && r.value === 0)!;
const RAISED = new RegExp(`(?<=\\d)${LAMBDA}[45]`, "g");
/**
 * The ending of a charge at place `k` of a name: "ylium" on an atom that the name gives one bond more in its rings than it has there without a
 * charge, "5\u03bb5-azaspiro[4.4]nonan-5-ylium" (P-73.3.1), else "ium".
 */
const chargeAt = (name: string, k: number): string => (new RegExp(`(?:^|[^\\d'])${k}${LAMBDA}[45]`).test(name) ? YLIUM : HYDRON).word;
/** A name whose rings share an N, and the same without its bonding number, "5-azaspiro[4.4]nonan-5-ium": in use, and where charges of both kinds stand on one parent the form that is read. */
/** A row of like rings at the end of a name, with the places it is joined at: "4,4'-bipyridine", "2,2':6',2''-terpyridine", "2,3'-bi(1H-indole)". */
const ROW_OF_RINGS = /(^|.)-?(\d+[a-z]?'*,\d+[a-z]?'+(?::\d+[a-z]?'*,\d+[a-z]?'+)*-(?:bi|ter|quater)(?:\([^()]+\)|[a-z]+))$/;
/** The name with such a row in square brackets, as it is where an ending for the charge follows (P-16.5.2.1); no hyphen stands between a group and the bracket (P-16.2.4.1). */
const beforeEnding = (name: string): string => name.replace(ROW_OF_RINGS, (_, before: string, row: string) => `${before}${/^$|[a-z)\]}]/.test(before) ? "" : "-"}[${row}]`);
/** The place that the last ring of a part of a name has its bonding number at, which is where its charge is (P-73.3.1). */
const raisedIn = (part: string): number | null => { const at = RAISED_LAST.exec(part); return at && parseInt(at[1], 10); };
const RAISED_LAST = new RegExp(`(\\d+)${LAMBDA}[45][^(){}]*$`);
const withAndWithout = (name: string): string[] => (name.search(RAISED) < 0 ? [name] : [name, name.replace(RAISED, "")]);

/** The prefix of each acid's group, and of a thiol's, and the ion's (P-72.6.1, P-72.6.2): "-" before the word where it is a part of other prefixes too. A thiol's is none beside "carbonyl": that is a thio acid, whose ion has a word of its own. */
const PREFIXES = TABLE.filter((r) => r.kind === "prefix" && r.status === "preferred" && r.structure !== "*[O-]" && /\[[OS]-\]/.test(r.structure ?? "")).flatMap((to) =>
  TABLE.filter((from) => from.kind === "prefix" && from.status === "preferred" && from.structure === neutral(to.structure)).map((from) => ({ at: new RegExp(`${from.apart ? "(^|[-([{])" : "()"}${from.word}(?!${to.word.startsWith(from.word) ? `${to.word[from.word.length]}|` : ""}idene${from.structure === "*S" ? "|carbon" : ""})`, "g"), as: `$1${to.word}`, from: from.word, to: to.word })),
);
/** A prefix that stands behind the acid's or thiol's word and before the ion's: "5-sulfanyl-3-sulfanylidene" is "3-sulfanylidene-5-sulfido" (P-14.5). */
const LATER = PREFIXES.flatMap(({ from, to }) =>
  TABLE.filter((r) => r.kind === "prefix" && r.status === "preferred" && r.word !== from && r.word.startsWith(from) && r.word < to).map((r) => ({ at: new RegExp(`(\\d[\\d,]*-[a-z]*)${to}-(\\d[\\d,]*-(?:[a-z]+(?=${r.word}))?${r.word})`, "g"), as: `$2-$1${to}` })),
);
/** What is left of oxalic acid has no word for its ion in the rules: it is said by its two parts, in brackets, "2-[(carboxylatocarbonyl)amino]benzoate". Left as it is, and so without a name, behind a group that would then stand after it. */
const OXALO = {
  at: new RegExp(`\\(${OXALIC_GROUP.acid}([a-z]+)\\)|${OXALIC_GROUP.acid}`, "g"),
  as: (all: string, more: string | undefined, at: number, name: string) =>
    /[a-z]{3}/.test(name.slice(0, at)) && !/^[^a-z]*[ab]/.test(name) ? all : more ? `[(${OXALIC_GROUP.ion})${more}]` : `(${OXALIC_GROUP.ion})`,
};
const NEU5AC_GROUP = new RegExp(`${NEU5AC.before}(${Object.values(ANOMERS).join("|")})${NEU5AC.group}`, "g");
const ACIDS_IN_ROW = /osyl(ur|)onic acid\)/g;
/** A name with every acid's group on the parent said as its anion: "3-sulfopropanoate" as "3-sulfonatopropanoate". */
const withAnions = (name: string) => LATER.reduce((w, { at, as }) => w.replace(at, as), PREFIXES.reduce((w, { at, as }) => w.replace(at, as), name.replace(OXALO.at, OXALO.as)));
/** The same with the acids of one kind alone as anions, each kind in turn, where there are several: a "5-carboxypentyl" beside a "5-sulfonato" (P-72.6.1). Only words that stand at the same place among the others (P-14.5). */
function withOneKind(name: string): string[] {
  const kinds = PREFIXES.flatMap(({ at, as, from, to }) => { const w = name.replace(at, as); return w === name ? [] : [{ w, stays: from[0] === to[0] }]; });
  return kinds.length < 2 ? [] : kinds.flatMap(({ w, stays }) => (stays ? [LATER.reduce((x, later) => x.replace(later.at, later.as), w)] : []));
}

/** The parts of a structure that hang together, each with its atoms numbered anew. */
export function partsOf(m: IdentityInput): IdentityInput[] {
  const of = m.atoms.map(() => -1);
  const parts: number[][] = [];
  m.atoms.forEach((_, i) => {
    if (of[i] >= 0) return;
    const seen = new Set([i]);
    for (const x of seen) for (const b of m.bonds) if (b.a === x || b.b === x) seen.add(b.a === x ? b.b : b.a);
    for (const x of seen) of[x] = parts.length;
    parts.push([...seen].sort((a, b) => a - b));
  });
  return parts.map((atoms, k) => {
    const at = (x: number) => (x < 0 ? x : atoms.indexOf(x));
    return {
      atoms: atoms.map((x) => { const a = m.atoms[x]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) } } : a; }),
      bonds: m.bonds.filter((b) => of[b.a] === k).map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })),
    };
  });
}

/** Whether a charge is held by a thio acid's group, which has no name here (P-65.1.5, P-65.2.1.5): a thiolate or an olate beside =S would be no name of it. */
const ofThioAcid = (plain: IdentityInput, charged: readonly number[], ringed: readonly boolean[]): boolean =>
  groupsOf(plain.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), plain.bonds, ringed)
    .some((g) => g.rank === CLASS.thioAcid && plain.bonds.some((b) => (b.a === g.at && charged.includes(b.b)) || (b.b === g.at && charged.includes(b.a))));

/** Whether the first of two rows of places is the lower, all together and then as they are cited (P-14.4 (f), (g)); null where they are one. */
function firstLower(a: readonly number[], b: readonly number[]): boolean | null {
  const sorted = (v: readonly number[]) => [...v].sort((x, y) => x - y);
  for (const [v, w] of [[sorted(a), sorted(b)], [a, b]]) { const i = v.findIndex((x, k) => x !== w[k]); if (i >= 0) return v[i] < w[i]; }
  return null;
}
/** The atoms that hold a charge by themselves, none beside another's: a nitro group's two cancel each other. */
const holders = (m: IdentityInput): number[] => { const near = nearOf(m); return m.atoms.flatMap((a, i) => (a.charge && !near[i].some((n) => m.atoms[n.to].charge) ? [i] : [])); };
/**
 * The structure with the charges of these atoms gone, each by the hydrons that it takes or gives. One that an anion takes is `lent`: the ion has
 * none there, so that no place tells isotopes elsewhere from one on it, "(2H3)acetate" (P-82.6.1.4).
 */
export const discharged = (m: IdentityInput, off: readonly number[]): IdentityInput => ({ ...m, atoms: m.atoms.map((a, i) => (off.includes(i) ? ({ ...a, charge: 0, hs: Math.max(0, (a.hs ?? 0) - a.charge!), ...(a.charge === -1 ? { lent: true } : {}) } as IdentityAtom) : a)) });
/** The hydrogen of an atom that the structure to be named has itself. */
export const ownHydrogen = (a: IdentityAtom & { lent?: true }): number => (a.hs ?? 0) - Number(!!a.lent);
/** Of two names of one ion, whether the first has the lower places on N (P-14.4 (f), (g)). */
function lowerOnN(p: string, q: string): boolean {
  const [a, b] = [p, q].map((w) => (w.match(/(?<![A-Za-z])N'*(?=[,-])/g) ?? []).map((x) => x.length));
  return firstLower(a, b) ?? false;
}

/**
 * An ion is senior to every class of neutral groups (P-41), and the parent is the one with the charge (P-73.7 (a)): a likeness of the
 * structure in which only the groups that hold a charge belong to a class. `all`: whether every other group could be put out of sight.
 */
export function chargedFirst(m: IdentityInput, charged: readonly number[], ringed: readonly boolean[]): { seen?: IdentityInput; all: boolean } {
  const every = groupsOf(m.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), m.bonds, ringed);
  // (the nitrogen of carbamic acid is the acid's own, and no amine beside it)
  const own = new Set(every.flatMap((g) => (g.rank === CLASS.carbonicAcid && g.atoms.some((x) => charged.includes(x)) ? g.atoms : [])));
  const others = every.filter((g) => !g.atoms.some((x) => charged.includes(x) || own.has(x)));
  // (each N on the carbon of an amidine or a guanidine is of that group)
  const fellows = new Set(charged.flatMap((n) => amidiniumAt(m, n, ringed)?.others.map((o) => o.n) ?? []));
  const out = new Set(others.flatMap((g) => g.atoms.filter((x) => !ringed[x] && !fellows.has(x) && (m.atoms[x].el !== "C" || (x === g.carbon && (g.rank === CLASS.carboxylicAcid || g.rank === CLASS.nitrile))))));
  let unsettled = false;
  // (the hydroxy of an oxime goes with its N: "(hydroxyimino)methyl", P-68.3.1.1.2)
  for (const b of m.bonds) for (const [n, o] of [[b.a, b.b], [b.b, b.a]]) if (out.has(n) && m.atoms[n].el === "N" && m.atoms[o].el === "O" && !ringed[o] && !charged.includes(o)) {
    out.add(o);
    // (of an amide with a hydroxy on its N the prefix, "hydroxycarbamoyl", is not settled here)
    if (!m.bonds.some((d) => d.order === 2 && (d.a === n || d.b === n))) unsettled = true;
  }
  const more = m.atoms.map(() => 0);
  // (carboxy and cyano are groups with their carbon, P-65.1.2.2.3: that one is out of the chain too)
  // (a =O on a ring changes where the ring has its hydrogen, which the likeness does not show)
  let all = !unsettled && others.every((g) => g.rank > CLASS.imine || g.atoms.some((x) => out.has(x) || fellows.has(x)));
  for (const b of m.bonds) for (const [x, c] of [[b.a, b.b], [b.b, b.a]]) if (out.has(x) && !out.has(c)) { more[c] += b.order - 1; if (b.order > 1 && ringed[c]) all = false; }
  // (an amino acid's ion has a name of its own, P-103.2.4.2)
  const near = nearOf(m), beside = (x: number) => near[x].map((n) => n.to);
  if (others.some((g) => g.rank === CLASS.carboxylicAcid && g.carbon != null && beside(g.carbon).some((c) => beside(c).some((n) => charged.includes(n) && m.atoms[n].el === "N")))) all = false;
  if (!out.size) return { all };
  return { all, seen: { atoms: m.atoms.map((a, i) => (out.has(i) ? { el: "F", hs: 0 } : { ...a, hs: (a.hs ?? 0) + more[i] })), bonds: m.bonds.map((b) => (out.has(b.a) || out.has(b.b) ? { ...b, order: 1 } : b)) } };
}

/** The same cation with its charge drawn on the other N of N-C=N+, where a ring has both. */
function drawnOtherWay(m: IdentityInput, n: number, ringed: readonly boolean[]): IdentityInput | null {
  const of = (x: number, order: number) => m.bonds.filter((b) => (b.a === x || b.b === x) && b.order === order);
  const twice = of(n, 2)[0];
  const c = twice && (twice.a === n ? twice.b : twice.a);
  const once = c == null ? undefined : of(c, 1).find((b) => { const x = b.a === c ? b.b : b.a; return m.atoms[x].el === "N" && ringed[x] && !m.atoms[x].charge; });
  if (!once) return null;
  const other = once.a === c ? once.b : once.a;
  return { ...m, atoms: m.atoms.map((a, i) => (i === n ? { ...a, charge: 0 } : i === other ? { ...a, charge: 1 } : a)), bonds: m.bonds.map((b) => (b === twice ? { ...b, order: 1 } : b === once ? { ...b, order: 2 } : b)) };
}
/** Of two names with the same words, whether the first has the lower locants (P-14.4 (f), (g)), or both the same. */
function lower(p: string, q: string): boolean {
  if (p.replace(/\d+/g, "#") !== q.replace(/\d+/g, "#")) return false;
  const [a, b] = [p, q].map((w) => (w.match(/\d+/g) ?? []).map(Number));
  return firstLower(a, b) ?? true;
}

/** The names of an anion whose charges are at the ending and on groups of the parent, `charges` in all. */
function endedAsAnions(name: string, charges: number, times: Times): string[] {
  if (withAnions(name) === name) return [];
  const ends = ENDINGS.flatMap(({ from, to }) => (name.endsWith(from) && to.ion !== "cation" ? [name.slice(0, -from.length) + full(to.word)] : []));
  for (let k = charges - 1; k > 0; k--) for (const word of [anionOf(name, k, times), withoutHydrogens(name, k)]) if (word) ends.push(word);
  return [...ends.map(withAnions), ...ends.flatMap(withOneKind)];
}

/** The acids of a sugar's name as their anions: the groups on its oxygens and nitrogen (2-Carb-24.2, 2-Carb-24.3), the acids in its row (2-Carb-37.2) and the one at its end, all of a kind or none. */
function sugarAnions(name: string): string[] {
  const inRow = name.replace(NEU5AC_GROUP, (_, anomer: string) => `(${NEU5AC.rule(anomer)}${SUGAR_ENDS.osylonate.replace("%", NEU5AC.ring)})`).replace(ACIDS_IN_ROW, (_, w: string) => (w === "ur" ? SUGAR_ENDS.osyluronate : SUGAR_ENDS.osylonate).replace("%", "") + ")");
  // (a glycoside's in brackets, "(methyl ...osid)uronate", 2-Carb-22.2)
  const ended = (w: string) => [w.replace(/^(.+osid)uronic acid$/, (_, glycoside: string) => bracketed(glycoside) + SUGAR_ENDS.uronateAfter).replace(/onic acid$/, SUGAR_ENDS.onate)];
  const made = [inRow, name].flatMap((w) => [...ended(w), w]);
  return [...new Set([...made.map(withAnions), ...made])].filter((w) => w !== name);
}

/** An amino acid's own word as its cation's or, of one with two acids, as its dianion's, which without a number means both (P-103.2.4.2, P-103.2.4.3): "glycinium", "L-lysinium(2+)", "L-glutamate". */
function ofAmino(name: string, charges: number, net: number): string[] {
  if (net === -2) return TWO_ACIDS.flatMap(({ from, to }) => (name.endsWith(from) ? [name.slice(0, -from.length) + to] : []));
  const one = net === charges ? name.replace(LAST_E, "") : "";
  return AMINO_CATIONS.some((w) => one.endsWith(w)) ? [one + HYDRON.word, `${one}${HYDRON.word}(${net}+)`] : [];
}

/** The words of amino acids with a second base, and of their cations that have one charge in all. */
const ONE_CHARGE = `${HYDRON.word}(1+)`;
const SECOND_BASE = AMINO_ACIDS.flatMap((r) => (r.ion === "cation" && r.word.endsWith(ONE_CHARGE) ? [{ from: `${r.word.slice(0, -ONE_CHARGE.length)}e`, to: r.word }] : []));
/** An amino acid with two bases or two acids as its ion of one charge in all, strictly two of the one sign and one of the other (P-103.2.4.3): "L-lysinium(1+)", "hydrogen L-glutamate". Null for every other, and for one with a group on it. */
export function ofOneCharge(acid: string, net: number): string | null {
  const hand = (from: string) => acid.endsWith(from) && /^(?:D|L|DL)-$|^$/.test(acid.slice(0, -from.length));
  const is = (net === 1 ? SECOND_BASE : TWO_ACIDS).find(({ from }) => hand(from));
  return is ? `${net === 1 ? "" : `${KEPT_HYDROGEN} `}${acid.slice(0, -is.from.length)}${is.to}` : null;
}

/** The atoms of the ring system that `at` is in, or null. */
export function systemOf(m: IdentityInput, at: number): number[] | null {
  const inRing = m.bonds.map((b, i) => {
    const seen = new Set([b.a]);
    for (const x of seen) m.bonds.forEach((d, k) => { if (k !== i && (d.a === x || d.b === x)) seen.add(d.a === x ? d.b : d.a); });
    return seen.has(b.b);
  });
  const seen = new Set([at]);
  for (const x of seen) m.bonds.forEach((b, i) => { if (inRing[i] && (b.a === x || b.b === x)) seen.add(b.a === x ? b.b : b.a); });
  return seen.size > 1 ? [...seen] : null;
}

type ReadsAs = (ion: IdentityInput, word: string, exact?: true) => boolean;
/** An ion's name, and whether it is the preferred one. `readsAs`: whether a name is that of an ion. */
export const ionNamed = (m: IdentityInput, draft: Draft, readsAs: ReadsAs, times: Times, turned = false): Named | null => byOwnWord(m, ionOfOneSign(m, draft, readsAs, times, turned), draft, (word) => readsAs(m, word));
function ionOfOneSign(m: IdentityInput, draft: Draft, readsAs: ReadsAs, times: Times, turned: boolean): Named | null {
  const only = m.atoms.flatMap((a, i) => (a.charge ? [i] : []));
  const ways = only.length === 1 && !turned ? chargeWays(m, only[0]) : [m];
  if (ways.length > 1) {
    const made = ways.map((w) => ionBy(w, draft, readsAs, times, false));
    const first = made.reduce((p, q) => (p && q ? (lowerOnN(q.word, p.word) ? q : p) : p ?? q), null);
    if (first) return { ...first, sure: first.sure && made.every(Boolean) };
  }
  const usual = ionBy(m, draft, readsAs, times, turned) ?? asDiazonium(m, draft, (word) => readsAs(m, word), times);
  const charged = holders(m);
  if (!usual && charged.length > 1) {
    // (beside a senior ring without a charge the parent is one of those with one, P-73.7 (a))
    const rings = charged.map((i) => (m.atoms[i].charge === 1 ? systemOf(m, i) : null));
    const among = rings.every(Boolean) ? ionBy(m, draft, readsAs, times, turned, [...new Set(rings.flatMap((r) => r!))]) : null;
    return among ?? cationsOfKinds(m, charged, draft, (word) => readsAs(m, word, true), times);
  }
  if (usual || charged.length !== 1 || m.atoms[charged[0]].charge !== 1) return usual;
  // (the one cation is the parent whatever the other rings are, P-73.7 (a))
  const ring = systemOf(m, charged[0]);
  if (!ring) return onOnium(m, charged[0], draft, (word) => readsAs(m, word));
  return ionBy(m, draft, readsAs, times, turned, ring);
}

/** The cations of one atom with its hydrogens, and the hydride that stands in for each: as many bonds, no charge, and senior to every chain and ring of carbon (P-41). */
const ONIUMS = TABLE.flatMap((to) => {
  if (to.ion !== "cation" || to.kind !== "functional" || to.status !== "preferred") return [];
  const { el, hs = 0 } = structureOf(to).atoms[0];
  if (structureOf(to).atoms.length > 1 || el === "N") return [];
  const as = hs === 4 ? "Si" : "P";
  const from = TABLE.find((r) => r.kind === "parent" && !r.ion && r.status === "preferred" && r.structure === (as === "P" ? "P" : "[SiH4]"));
  return from ? [{ el, hs, as, from: full(from.word), to }] : [];
});
/** A cation with its charge on a phosphorus, sulfur or oxygen outside rings (P-73.1.1.2): written as the hydride that stands in for it, and that one's word changed. */
function onOnium(m: IdentityInput, at: number, draft: Draft, reads: (word: string) => boolean, others?: Charges): Named | null {
  const bonds = m.bonds.reduce((n, b) => n + (b.a === at || b.b === at ? b.order : 0), m.atoms[at].hs ?? 0);
  const row = ONIUMS.find((o) => o.el === m.atoms[at].el && o.hs === bonds);
  if (!row) return null;
  const plain = { ...m, atoms: m.atoms.map((a, i) => (i === at ? { ...a, el: row.as, charge: 0 } : a)) };
  const { seen = plain, all } = chargedFirst(plain, [at], ringedOf(m));
  const made = draft(plain, others ?? false, { ...seen, within: [at] });
  if ("none" in made || !made.name.endsWith(row.from)) return null;
  const word = made.name.slice(0, -row.from.length) + row.to.word;
  return reads(word) ? { word, sure: made.sure && all } : null;
}

/**
 * The name of a compound with cations of several kinds, or of one kind in unlike parts: the senior one is the parent and every other a prefix,
 * "6-(dimethylsulfaniumyl)-N,N,N-trimethylhexan-1-aminium" (P-73.6, P-73.7 (c)); the ring with a charge on its N where no N outside rings has one, "1-methyl-2-[2-(trimethylphosphaniumyl)ethyl]pyridin-1-ium". Of several parents of one atom each the first name by the alphabet is written,
 * and that is not said to be settled.
 */
function cationsOfKinds(m: IdentityInput, charged: readonly number[], draft: Draft, reads: (word: string) => boolean, times: Times): Named | null {
  const ringed = ringedOf(m);
  if (charged.some((i) => m.atoms[i].charge !== 1 || !PARENT_ELEMENTS.includes(m.atoms[i].el))) return null;
  // (the atoms that hold a charge have the order of the classes, P-73.7 (c))
  const el = PARENT_ELEMENTS.find((e) => charged.some((i) => m.atoms[i].el === e))!;
  const first = charged.filter((i) => m.atoms[i].el === el);
  if (el !== "N") {
    if (charged.some((i) => ringed[i])) return null;
    const named = first.flatMap((at) => onOnium(m, at, draft, reads, "cations") ?? []).sort((p, q) => inAlphabet(p.word, q.word));
    return named.length ? { ...named[0], sure: named[0].sure && first.length === 1 && charged.length === 2 } : null;
  }
  // (the others are no cations to the choice of the parent, only to the words)
  const neutral = discharged(m, charged);
  const inRings = charged.filter((i) => ringed[i]), outside = first.filter((i) => !ringed[i]);
  // (of N outside rings those of the senior class, amidium before aminium before iminium, P-73.7 (d); only rings where there are none)
  const classes = groupsOf(neutral.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), neutral.bonds, ringed);
  const rank = (i: number) => Math.min(...classes.filter((g) => g.atoms.includes(i)).map((g) => g.rank));
  const senior = outside.length ? outside.filter((i) => rank(i) === Math.min(...outside.map(rank))) : first;
  const { seen = neutral, all } = chargedFirst(neutral, senior, ringed);
  const plain = discharged(m, [...senior, ...inRings]);
  const usual = draft(plain, "cations", outside.length ? seen : { ...seen, within: [...new Set(first.flatMap((i) => systemOf(m, i)!))] });
  // (the charge of the one ring has the low place behind the indicated hydrogen, P-14.4 (b), (c))
  const low = outside.length || first.length > 1 ? usual : draft(plain, "cations", { ...seen, within: systemOf(m, first[0])!, low: first[0] });
  const made = "none" in low || "none" in usual || hydrogenAt(low.name) > hydrogenAt(usual.name) ? usual : low;
  if ("none" in made) return null;
  if (!outside.length) {
    const names = withAndWithout(made.name);
    if (inRings.length > 1) { const word = names.reduce<string | null>((found, name) => found ?? cationsIn(name, inRings.length, true, reads, times), null); return word ? { word, sure: false } : null; }
    // (a place that only the charge makes one of several is left out of the name without it: "3-[2-(dimethylsulfaniumyl)ethyl]pyrazin-1-ium")
    if (/^[a-z([{]/.test(made.name)) names.push(...[1, 2, 3, 4, 5, 6].map((k) => `${k}-${made.name}`));
    for (let k = 1; k <= 10; k++) for (const name of names) { const word = `${beforeEnding(name.replace(LAST_E, ""))}-${k}-${chargeAt(name, k)}`; if (reads(word)) return { word, sure: false }; }
    return null;
  }
  for (const { from, to } of ENDINGS) {
    const word = to.ion === "cation" && made.name.endsWith(from) ? endedAs(made.name.slice(0, -from.length), to, senior.length, times) : "";
    if (word && inRings.length) {
      for (const way of hydronated(word)) if (reads(way.word)) return { word: way.word, sure: false };
      for (const way of ringsCharged(word, inRings.length, false)) if (reads(way)) return { word: way, sure: false };
    } else if (word && reads(word)) return { word, sure: made.sure && all && senior.length === first.length && to.structure === "*[NH3+]" };
  }
  return null;
}

const SULFONIC = TABLE.find((r) => r.kind === "suffix" && r.structure === "*S(=O)(=O)O")!.word;
const DIAZONIUM = TABLE.find((r) => r.kind === "ion" && r.structure === "*[N+]#N")!.word;
/** A diazonium ion (P-73.2.2.3): a suffix on the whole parent as that of a sulfonic acid is, so written as that acid and the suffix changed. */
function asDiazonium(m: IdentityInput, draft: Draft, reads: (word: string) => boolean, times: Times): Named | null {
  const ends = m.bonds.flatMap((b) => (b.order !== 3 ? [] : [[b.a, b.b], [b.b, b.a]].filter(([n, x]) => m.atoms[n].el === "N" && m.atoms[n].charge === 1 && m.atoms[x].el === "N" && !m.atoms[x].charge)));
  if (!ends.length || m.atoms.filter((a) => a.charge).length !== ends.length) return null;
  const [inner, outer] = [ends.map((e) => e[0]), ends.map((e) => e[1])];
  const more = ends.flatMap(([n], k) => [{ n, x: m.atoms.length + 2 * k, order: 2, hs: 0 }, { n, x: m.atoms.length + 2 * k + 1, order: 1, hs: 1 }]);
  const acid: IdentityInput = {
    ...m,
    atoms: [...m.atoms.map((a, i) => (inner.includes(i) ? { ...a, el: "S", charge: 0 } : outer.includes(i) ? { ...a, el: "O" } : a)), ...more.map(({ hs }) => ({ el: "O", hs }))],
    bonds: [...m.bonds.map((b) => (inner.includes(b.a) && outer.includes(b.b) || inner.includes(b.b) && outer.includes(b.a) ? { ...b, order: 2 } : b)), ...more.map(({ n, x, order }) => ({ a: n, b: x, order }))],
  };
  const { seen, all } = chargedFirst(acid, inner, ringedOf(acid));
  const made = draft(acid, false, seen);
  const said = (ends.length > 1 ? times(ends.length) : "") + SULFONIC;
  if ("none" in made || !made.name.endsWith(said)) return null;
  const word = made.name.slice(0, -said.length) + (ends.length > 1 ? `${times(ends.length, true)}(${DIAZONIUM})` : DIAZONIUM);
  return reads(word) ? { word, sure: made.sure && all } : null;
}

/** The words of the table for a ring with its charge on O, S or Se (P-73.3.2) that have been asked for by their bonding number, "10\u03bb4-xanthen-10-ylium". */
const numbered = new Map<Row, RegExp>();
/** The same ion with the ring's own word where there is one, "2-(3,6-diaminoxanthylium-9-yl)benzoate": a ring has the same places by both (P-73.3.1, P-73.3.2). */
function byOwnWord(m: IdentityInput, named: Named | null, draft: Draft, reads: (word: string) => boolean): Named | null {
  if (!named || !LIKE_OXYGEN.test(named.word)) return named;
  let single = false;
  const word = TABLE.reduce((now, row) => {
    if (row.ion !== "cation" || row.kind !== "parent" || row.status === "read") return now;
    const ring = structureOf(row);
    if (!numbered.has(row)) {
      const made = draft(discharged(ring, [ring.atoms.findIndex((a) => a.charge === 1)]), "cations");
      // (flavylium has a group on its ring, and no such word)
      const [, place, stem] = "none" in made ? [] : new RegExp(`^(\\d+)${LAMBDA}4-([a-z]+?)e?$`).exec(made.name) ?? [];
      if (!place) return now;
      numbered.set(row, new RegExp(`-?(?<!\\d)${place}${LAMBDA}4-${stem}-${place}-${YLIUM.word}`, "g"));
    }
    const said = now.replace(numbered.get(row)!, full(row.word));
    if (said !== now) single = ring.atoms.length === 6;
    return said;
  }, named.word);
  if (word === named.word || !reads(word)) return named;
  // (of these words only those of one ring are said to be kept in preferred names, and there as the same ring with N in that place has its name)
  const at = m.atoms.findIndex((a) => a.charge), plain = { ...m, atoms: m.atoms.map((a, i) => (i === at ? { ...a, el: "N", charge: 0 } : a)) };
  if (!single || m.atoms.some((a, i) => a.charge && i !== at)) return { word, sure: false };
  const { seen = plain, all } = chargedFirst(plain, [at], ringedOf(m)), made = draft(plain, false, { ...seen, within: systemOf(m, at)! });
  return { word, sure: all && !("none" in made) && made.sure };
}
const LIKE_OXYGEN = new RegExp(`${LAMBDA}4-[a-z]+-\\d+-${YLIUM.word}`);

/** Whether every N that can have the charge of an imine's N has been asked for its name: those of its own carbon, outside rings, and no other N beside a double bond. */
function chargeSettled(m: IdentityInput, charged: readonly number[], ringed: readonly boolean[]): boolean {
  const at = charged.length === 1 ? amidiniumAt(m, charged[0], ringed) : null;
  const own = [charged[0], ...(at?.others.map((o) => o.n) ?? [])];
  const around = nearOf(m), near = (x: number) => around[x].map((n) => n.to);
  return charged.length === 1 && (at?.others ?? []).every((o) => o.free) && m.atoms.every((a, i) => a.el !== "N" || own.includes(i) || (at && near(i).every((x) => m.bonds.every((b) => b.order === 1 || (b.a !== x && b.b !== x)))));
}

/** The place of the indicated hydrogen, which comes before that of a charge (P-14.4 (b)). */
const hydrogenAt = (name: string) => Number([...name.matchAll(/(\d+)[a-z]?'*H-/g)].pop()?.[1] ?? 0);

/**
 * An ion with isotopes whose name without them is one word, "ammonium", "cyanide", "boranuide": that word and the symbols before it (P-82.2.1),
 * no place said, for the word has none; where the name could then be another ion's too, as of "(18O)nitrite" with one O charged, it is not given.
 */
function markedWord(m: IdentityInput, reads: (word: string) => boolean): Named | null {
  const light = withoutIsotopes(hydrogensFolded(m));
  if (!light) return null;
  const key = identity(light.plain).text;
  const row = SALT.find((r) => identity(structureOf(r)).text === key) ?? TABLE.find((r) => r.ion && /^(?:functional|parent)$/.test(r.kind) && r.status !== "read" && r.structure && !/[*?]/.test(r.structure) && identity(structureOf(r)).text === key);
  if (!row) return null;
  // (before the word that holds them: "hydrogen (13C)carbonate", P-82.2.4)
  const word = full(row.word), last = word.lastIndexOf(" ") + 1;
  const spots = light.plain.atoms.map((a, atom) => ({ atom, locant: "", el: a.el, room: a.hs ?? 0 }));
  const said = word.slice(0, last) + symbols(light.heavy, spots, false, () => 0) + word.slice(last);
  // (some of the atoms of a row that has places: the lowest that are the ion's, "(1-15N)azide", P-82.6.2)
  const all = [...light.heavy.at.values()].flat();
  if (row.locants && !last && all[0].el !== "H" && all.every((x) => symbolOf(x) === symbolOf(all[0])) && placesNeeded(light.heavy, spots)) {
    const places = structureOf(row).atoms.flatMap((a, i) => (a.el === all[0].el && row.locants![i] ? [row.locants![i]] : []));
    const some = (from: number, n: number): string[][] => (n ? places.slice(from).flatMap((l, i) => some(from + i + 1, n - 1).map((rest) => [l, ...rest])) : [[]]);
    const placed = some(0, all.length).map((at) => `(${at.join(",")}-${symbolOf(all[0])}${at.length > 1 ? at.length : ""})${word}`).find(reads);
    return placed ? { word: placed, row, sure: false } : null;
  }
  return (!last || !/\dH/.test(said)) && reads(said) ? { word: said, row, sure: false } : null;
}

function ionBy(m: IdentityInput, draft: Draft, readsAs: ReadsAs, times: Times, turned: boolean, within?: readonly number[]): Named | null {
  const reads = (word: string) => readsAs(m, word);
  const same = identity(m).text;
  const row = SALT.find((r) => identityOf(r) === same) ?? TABLE.find((r) => r.ion && r.kind === "functional" && r.status === "preferred" && identityOf(r) === same);
  if (row) return { word: full(row.word), row, sure: row.status === "preferred" };
  const marked = markedWord(m, reads);
  if (marked) return marked;
  const charged = holders(m);
  const four = charged.some((i) => m.atoms[i].charge === 1 && !m.atoms[i].hs);
  const ringed = ringedOf(m);
  const plain = discharged(m, charged);
  const ofThio = ofThioAcid(plain, charged, ringed);
  const { seen, all: hidden } = chargedFirst(plain, charged, ringed);
  const usual = draft(plain, four, within ? { ...(seen ?? plain), within } : seen);
  // (a ring's charge has the low place before that of an ending with one, P-73.5.3.2: "N,N,N,2-tetramethyl-2,6-naphthyridin-2-ium-5-aminium")
  const inRings = charged.filter((i) => ringed[i]);
  const first = charged.length > 1 && inRings.length === 1 && !("none" in usual) ? draft(plain, four, { ...(seen ?? plain), ...(within ? { within } : {}), low: inRings[0] }) : usual;
  const chosen = "none" in first || "none" in usual || hydrogenAt(first.name) > hydrogenAt(usual.name) ? usual : first;
  // (an acid without carbon has its name whole, "diphosphoric acid", and no parent to choose)
  const made = "none" in chosen && !m.atoms.some((a) => a.el === "C") ? draft(plain) : chosen;
  // (rings of one kind joined in a row are one parent, P-28.2.1, which the one ring is not)
  const all = hidden && !(within && m.bonds.some((b) => within.includes(b.a) !== within.includes(b.b) && ringed[b.a] && ringed[b.b] && systemOf(m, within.includes(b.a) ? b.b : b.a)?.length === within.length));
  if ("none" in made) return null;
  const anion = !ofThio && charged.every((i) => m.atoms[i].el === "O" && m.atoms[i].charge === -1) ? anionOf(made.name, charged.length, times) : null;
  if (anion && reads(anion)) return { word: anion, sure: made.sure && all };
  const phosphate = !ofThio && withoutHydrogens(made.name, charged.length);
  if (phosphate && reads(phosphate)) return { word: phosphate, sure: false };
  // (an ester of carbonic acid with one group, its hydrogen gone: "ethyl carbonate" beside sodium, P-65.6.3.3.5)
  const half = made.name.split(` ${KEPT_HYDROGEN} `);
  if (charged.length === 1 && half.length === 2 && reads(half.join(" "))) return { word: half.join(" "), sure: false };
  // (where acids of two kinds have lost their hydrons, those on the parent are prefixes, P-72.6.1)
  for (const word of ofThio ? [] : endedAsAnions(made.name, charged.length, times)) if (readsAs(m, word, true)) return { word, sure: false };
  for (const word of ofAmino(made.name, charged.length, chargeOf(m))) if (readsAs(m, word, true)) return { word, sure: false };
  if (made.of === "sugar") for (const word of sugarAnions(made.name)) if (readsAs(m, word, true)) return { word, sure: false };
  for (const { from, to } of ENDINGS) {
    // (the ion of a thio acid has its acid's word only, never that of a thiol or a hydroxy compound beside =S)
    if (!made.name.endsWith(from) || (ofThio && to.kind !== "ester" && !to.ester)) continue;
    const stem = made.name.slice(0, -from.length);
    const word = endedAs(stem, to, charged.length, times);
    // (an alkoxide of a short chain with groups has a second way, and several such endings are written with brackets: neither is settled here)
    // (as many amines as charges, all on the parent: "propane-1,2-bis(aminium)", P-73.7 (a))
    // (a charge that an imine shares with another N can be drawn on either, and which one the name has is not settled here)
    const shared = to.structure!.includes("=[NH2+]") && !chargeSettled(m, charged, ringed);
    if (reads(word)) return { word, sure: made.sure && all && !shared && (to.kind !== "ion" || (charged.length === 1 ? to.structure !== "*[O-]" : to.structure === "*[NH3+]")) };
  }
  for (const name of withAndWithout(made.name)) for (const at of charged.length === 2 && chargeOf(m) === 2 && charged.every((i) => ringed[i]) ? pairsOn(made.name) : []) {
    const shared = at.split(",").every((k) => chargeAt(name, parseInt(k, 10)) === YLIUM.word);
    const word = `${beforeEnding(name)}-${at}-${shared ? `${times(2, true)}(${YLIUM.word})` : times(2) + HYDRON.word}`;
    if (reads(word)) return { word, sure: false };
  }
  if (charged.length > 1 && charged.every((i) => m.atoms[i].charge === 1 && m.atoms[i].el === "N")) for (const name of withAndWithout(made.name)) {
    const word = cationsIn(name, charged.length, charged.every((i) => ringed[i]), reads, times);
    if (word) return { word, sure: false };
  }
  // (the low place to the charge, and only then to the groups, P-73.5.3.2: "6-chloro-1-methylpyrimidin-1-ium"; so it is in a row of like atoms, where each group has its place said then,
  // which the charge makes unlike the others: "2-ethyl-1-methyldiazen-1-ium", "3-methyltriaz-2-en-1-ium", P-73.1.1.2, P-14.4 (c))
  const inRow = charged.length === 1 && !ringed[charged[0]] && made.way?.kind === "chain" && made.way.atoms.length > 1 && made.way.atoms.includes(charged[0]);
  const low = inRow || (charged.length === 1 && ringed[charged[0]]) ? draft(plain, four, { ...(seen ?? plain), ...(within ? { within } : {}), low: charged[0], ...(inRow ? { placed: charged[0] } : {}) }) : made;
  const names = [low, made].flatMap((d) => ("none" in d || hydrogenAt(d.name) > hydrogenAt(made.name) ? [] : withAndWithout(d.name)));
  // (a place that only the charge makes one of several: "methylpyrazine", and "1-methylpyrazin-1-ium")
  if (/^[a-z([{]/.test(made.name)) for (let k = 1; k <= 6; k++) names.push(`${k}-${made.name}`);
  // (a ring's bonding number says the place, P-73.3.1: that one first)
  const raised = [...new Set(names.flatMap((name) => raisedIn(name) ?? []))];
  for (const k of chargeOf(m) === 1 ? new Set([...raised, ...m.atoms.map((_, i) => i + 1)]) : []) for (const name of names) {
    const word = `${beforeEnding(name.replace(LAST_E, ""))}-${k}-${chargeAt(name, k)}`;
    if (!reads(word)) continue;
    const others = m.atoms.filter((a, i) => a.el === "N" && ringed[i] && !charged.includes(i)).length;
    // (a charge that two N of a ring share is drawn on one of them: the preferred name has it where the locants are lowest)
    const way = others === 1 && !turned && charged.length === 1 ? drawnOtherWay(m, charged[0], ringed) : null;
    const back = way && ionNamed(way, draft, readsAs, times, true);
    // (an atom with one bond more in its rings than it has without a charge, as where two rings share it, is named by its bonding number: "5λ5-...-5-ylium", P-73.3.1;
    // where its four bonds are single, no other N can have the charge)
    const shares = charged.some((i) => { const own = ringed[i] && systemOf(m, i); return !!own && m.bonds.reduce((n, b) => n + ((b.a === i && own.includes(b.b)) || (b.b === i && own.includes(b.a)) ? b.order : 0), 0) > bondsOf(m.atoms[i].el); });
    if (shares) return { word, sure: word.endsWith(YLIUM.word) && made.sure && all && charged.length === 1 && (!others || !m.bonds.some((b) => charged.some((i) => b.a === i || b.b === i) && b.order > 1)) };
    return { word, sure: made.sure && all && charged.length === 1 && (!others || turned || (!!back && back.sure && lower(word, back.word))) };
  }
  return null;
}

/** How many names are read back to find the place of a charge. */
const MOST_TRIED = 80;

/** A name with the ending of an ion, `most` at the most: several of one kind are "bis(aminium)", "bis(olate)" (P-72.2.2.2.2, P-73.1.2.1). */
function endedAs(stem: string, to: Row, most: number, times: Times): string {
  for (let n = to.kind === "ion" ? most : 1; n > 1; n--) if (stem.endsWith(times(n))) return `${stem.slice(0, -times(n).length)}${times(n, true)}(${full(to.word)})`;
  return stem + full(to.word);
}

const AMINO = TABLE.find((r) => r.kind === "prefix" && r.status === "preferred" && r.structure === "*N")!.word;
const AZANIUMYL = TABLE.find((r) => r.kind === "prefix" && r.status === "preferred" && r.structure === "*[NH3+]")!.word;
/**
 * The name of a compound with several charges on nitrogen, not all on one parent (P-73.5.3, P-73.6): as many as there are of the senior ending
 * as its ion's, the others as prefixes, and one of a ring on that ring's name. Which of several ways is the preferred one is not settled here.
 */
function cationsIn(name: string, charges: number, allInRings: boolean, reads: (word: string) => boolean, times: Times): string | null {
  // (an amine beside rings with all the charges has none; "diamino" has no such word: two of them stand in brackets, which is not written)
  const said = allInRings ? name : name.replace(new RegExp(`(${times(2)}|${times(3)})?${AMINO}`, "g"), (all, several) => (several ? all : AZANIUMYL));
  const ends = ENDINGS.flatMap(({ from, to }) => (to.ion === "cation" && said.endsWith(from) ? [endedAs(said.slice(0, -from.length), to, charges, times)] : []));
  for (const word of ends) if (reads(word)) return word;
  for (const word of ends) for (const way of hydronated(word)) if (reads(way.word)) return way.word;
  let tried = 0;
  for (let k = 1; k <= 10; k++) {
    const word = `${beforeEnding(said.replace(LAST_E, ""))}-${k}-${chargeAt(said, k)}`;
    if (reads(word)) return word;
    for (const way of hydronated(word)) {
      if ((way.k > 8 && !way.raised) || ++tried > MOST_TRIED) break;
      // (two on one parent are "1,4-diium")
      if (way.at && reads(way.word)) return way.word;
    }
  }
  for (const word of charges > 2 ? (allInRings ? [said] : ends) : []) for (const way of ringsCharged(word, charges - 1, allInRings)) if (reads(way)) return way;
  return null;
}

/**
 * A name with the charges of two of its rings or more said, `most` beside the parent's, each way they can stand, the low places first: "1-methyl-2-{3-(1-methylpyridin-1-ium-4-yl)-2-[...]propyl}pyridin-1-ium".
 * `parent`: one is the parent's own too.
 */
function* ringsCharged(word: string, most: number, parent: boolean): Generator<string> {
  const ends = [...word.matchAll(/[a-z]-\d+(?:,\d+)*-(?=[a-z])/g)].map((x) => x.index! + 1);
  const some = (from: readonly number[], n: number): number[][] => (n ? from.flatMap((x, i) => some(from.slice(i + 1), n - 1).map((more) => [x, ...more])) : [[]]);
  const places = (n: number, sum: number): number[][] => (n === 1 ? [[sum]] : Array.from({ length: Math.max(0, sum - n + 1) }, (_, k) => k + 1).flatMap((k) => places(n - 1, sum - k).map((more) => [k, ...more])));
  let tried = 0;
  for (let n = 2; n <= Math.min(most, ends.length); n++) for (let sum = n + +parent; sum <= 6 * n; sum++) for (const at of some(ends, n)) {
    const all = parent ? [...at, word.length] : at;
    // (a ring with a bonding number has its charge there)
    const raised = all.map((to, i) => raisedIn(word.slice(i ? all[i - 1] : 0, to))), open = raised.filter((k) => k == null).length;
    for (const left of open ? places(open, sum - all.length + open) : sum === all.length ? [[]] : []) {
    if (++tried > MOST_TRIED) return;
    const ks = raised.map((k) => k ?? left.shift()!);
    yield all.map((to, i) => { const part = word.slice(i ? all[i - 1] : 0, to); return `${(to === word.length ? beforeEnding(part) : part).replace(LAST_E, "")}-${ks[i]}-${chargeAt(part, ks[i])}`; }).join("") + word.slice(all[all.length - 1]);
    }
  }
}

/** The pairs of places that two charges of one parent can have, the lowest first: of a ring, or of two like rings joined (P-73.5.1.1). */
function pairsOn(name: string): string[] {
  const out: string[] = [];
  const places = Array.from({ length: 10 }, (_, k) => k + 1);
  if (/\d'/.test(name)) for (const k of places) for (const l of places) if (l >= k) out.push(`${k},${l}'`);
  for (const k of places) for (const l of places) if (l > k) out.push(`${k},${l}`);
  return out.slice(0, MOST_TRIED);
}

/** A name with the charge of one of its rings said, each way it can stand: "pyridine-3-carboxylate" as "pyridin-1-ium-3-carboxylate". */
function* hydronated(word: string): Generator<{ word: string; k: number; at: number; raised?: true }> {
  const all = [...word.matchAll(/[a-z]-\d+(?:,\d+)*-(?=[a-z])/g)].map((x) => x.index! + 1).reverse();
  // (where an ending or a free valence follows a ring's word may have it: those first)
  const ending = (at: number) => at === all[0] || /^-[\d,]+-(?:di|tri)?yl/.test(word.slice(at));
  const ends = [...all.filter(ending), ...all.filter((at) => !ending(at))];
  const way = (k: number, at: number) => ({ word: `${word.slice(0, at).replace(LAST_E, "")}-${k}-${chargeAt(word.slice(0, at), k)}${word.slice(at)}`, k, at: ends[0] - at });
  for (const at of ends) { const k = raisedIn(word.slice(0, at)); if (k != null) yield { ...way(k, at), raised: true }; }
  for (let k = 1, n = 0; n < MOST_TRIED; k++) for (const at of ends.length ? ends : [0]) {
    if (!at || ++n > MOST_TRIED) return;
    yield way(k, at);
  }
}

/** Whether these atoms are in one ring system, or in rings joined by single bonds only, as bipyridine's are. */
function inOneRow(m: IdentityInput, charged: readonly number[], ringed: readonly boolean[]): boolean {
  const met = new Set([charged[0]]);
  for (const x of met) for (const b of m.bonds) if ((b.a === x || b.b === x) && ringed[b.a] && ringed[b.b]) met.add(b.a === x ? b.b : b.a);
  return charged.every((i) => met.has(i));
}

/** A name with two charges of its rings said, both on one ring or a row of them, "piperazine-1,4-diium-2-carboxylate", or each on its own. */
function* twiceHydronated(word: string, times: Times, together: boolean): Generator<string> {
  if (!together) { yield* ringsCharged(word, 2, false); return; }
  const ends = [...word.matchAll(/[a-z]\]?-\d+'*(?:,\d+'*)*-(?=[a-z])/g)].map((x) => x.index! + x[0].indexOf("-"));
  // (the e that "-yl" took away is there again before "di", P-16.7.1)
  for (const at of ends) { const before = word.slice(0, at); for (const pair of pairsOn(before)) yield `${beforeEnding(before.replace(/([^e\]])(\]?)$/, "$1e$2"))}-${pair}-${times(2)}${HYDRON.word}${word.slice(at)}`; }
}

/**
 * A zwitterion: named as the anion (P-41, P-74.1.2, P-74.1.3), its cations as prefixes, or, where the charge is a ring's, on that ring's name.
 */
function zwitterionNamed(m: IdentityInput, draft: Draft, reads: (word: string, exact?: true) => boolean, times: Times): Named | null {
  const held = holders(m);
  const ringed = ringedOf(m);
  const of = (charge: number) => held.filter((i) => m.atoms[i].charge === charge);
  const [minus, plus] = [of(-1), of(1)];
  const inRing = plus.filter((i) => ringed[i]);
  if (!minus.length) return null;
  const plain = discharged(m, [...minus, ...inRing]);
  if (ofThioAcid(plain, minus, ringed)) return null;
  const { seen = plain, all } = chargedFirst(plain, minus, ringed);
  // (the cations outside rings are prefixes only: out of sight for the parent, as any other group is)
  const cations = new Set(plus.filter((i) => !ringed[i]));
  const freed = (x: number) => seen.bonds.reduce((n, b) => n + ((b.a === x && cations.has(b.b)) || (b.b === x && cations.has(b.a)) ? b.order - 1 : 0), 0);
  const likeness = { atoms: seen.atoms.map((a, i) => (cations.has(i) ? { el: "F", hs: 0 } : { ...a, hs: (a.hs ?? 0) + freed(i) })), bonds: seen.bonds.map((b) => (cations.has(b.a) || cations.has(b.b) ? { ...b, order: 1 } : b)) };
  const usual = draft(plain, "cations", likeness);
  if ("none" in usual) return null;
  // (the charge of a ring has the low place before the anions on that ring, P-74.1.2: "1-methylpyrimidin-1-ium-6-carboxylate")
  const low = inRing.length === 1 ? draft(plain, "cations", { ...likeness, low: inRing[0] }) : usual;
  const near = nearOf(m), beside = (x: number) => near[x].map((n) => n.to);
  // (an amino acid has a name of its own, P-103.1; a cation with groups has two, P-73.6)
  const amino = minus.some((o) => beside(o).some((c) => beside(c).some((x) => beside(x).some((n) => plus.includes(n)) && !m.bonds.some((b) => b.order > 1 && (b.a === x || b.b === x)))));
  const simple = plus.length <= minus.length && inRing.length < 2 && plus.every((i) => inRing.includes(i) || m.atoms[i].hs === 3);
  const anions = (x: IdentityInput) => { const at = nearOf(x); return x.atoms.flatMap((a, i) => (a.charge === -1 ? [a.el + at[i].map((n) => x.atoms[n.to].el).sort().join()] : [])).sort().join(" "); };
  const otherAnions = (word: string) => { const r = readOnce(word); return "readings" in r && r.readings.every((x) => anions(x.input) !== anions(m)); };
  const settled = (made: { sure: boolean }, to?: Row) => made.sure && all && !amino && simple && (!to || to.kind !== "ion" || (minus.length === 1 && to.structure !== "*[O-]"));
  // (two of one ring have the lowest places there are as its atoms do)
  for (const made of new Set(inRing.length > 1 ? [usual] : [low, usual])) {
    if ("none" in made || hydrogenAt(made.name) > hydrogenAt(usual.name)) continue;
    const words: { word: string; to?: Row }[] = [anionOf(made.name, minus.length, times), withoutHydrogens(made.name, minus.length)].flatMap((word) => (word ? [{ word }] : []));
    for (const { from, to } of ENDINGS) if (made.name.endsWith(from) && to.ion !== "cation") words.push({ word: made.name.slice(0, -from.length) + full(to.word), to });
    const ended = new Set(endedAsAnions(made.name, minus.length, times));
    for (const { word, to } of [...words, ...[...ended].map((word) => ({ word, to: undefined }))]) {
      // (a number of charges behind the name would take one of a prefix's away again)
      const exact = ended.has(word) || undefined;
      if (!inRing.length) { if (reads(word, exact)) return { word, sure: !ended.has(word) && settled(made, to) }; continue; }
      if (inRing.length === 2 && inRing.every((i) => m.atoms[i].el === "N")) for (const way of twiceHydronated(word, times, inOneRow(m, inRing, ringed))) if (reads(way, exact)) return { word: way, sure: false };
      let tried = 0;
      for (const said of withAndWithout(word)) for (const way of hydronated(said)) {
        if (reads(way.word, exact)) return { word: way.word, sure: said === word && !ended.has(word) && settled(made, to) && way.k === 1 && !way.at && inRing.length === 1 };
        // (read with the charge at another place, it says which anions it has: no place helps where they are others)
        if (++tried <= 3 && otherAnions(way.word)) break;
      }
      if (inRing.length > 1) for (const said of withAndWithout(word)) for (const way of ringsCharged(said, inRing.length, false)) if (reads(way, exact)) return { word: way, sure: false };
      // (two like rings joined, a charge on each: "3-(1'-methyl[4,4'-bipyridine]-1,1'-diium-1-yl)propanoate")
      const row = inRing.length === 2 ? /^(.*\[\d[^[\]]*[a-z])\](-\d+'*(?:,\d+'*)*-[a-z].*)$/.exec(word) : null;
      if (row) for (const at of pairsOn(row[1])) { const way = `${row[1]}${row[1].endsWith("in") ? "e" : ""}]-${at}-${times(2)}${HYDRON.word}${row[2]}`; if (reads(way, exact)) return { word: way, sure: false }; }
    }
  }
  return null;
}

/**
 * An anion, or a zwitterion, whose charges are on groups of more than one kind (P-72.6, P-72.7, P-74.1.3): one kind is the ending, and every
 * other charge is said where it is, "oxido", "phosphonato", "azaniumyl". The kinds are tried in the order of their classes (P-41);
 * which parent is the preferred one hangs on more (P-72.7 (a)) and is not settled here. `alone`: a name of a class, whose parent may have no such ending.
 */
function severalKinds(m: IdentityInput, draft: Draft, reads: (word: string, exact?: true) => boolean, times: Times, alone: boolean): Named | null {
  const held = holders(m);
  const ringed = ringedOf(m);
  const minus = held.filter((i) => m.atoms[i].charge === -1);
  const others = held.filter((i) => m.atoms[i].charge !== -1);
  if (!minus.length || others.some((i) => m.atoms[i].charge !== 1)) return null;
  if (others.some((i) => ringed[i])) {
    // (beside an acid's anion the ring of a charged N is a prefix, as every cation, P-74.1.3: of such a parent no name)
    if (others.every((i) => !ringed[i] || m.atoms[i].el === "N")) return null;
    // (the ring with its charge is the parent, and every acid on it is said as its anion)
    const made = draft(discharged(m, minus));
    for (const word of "none" in made ? [] : [withAnions(made.name), ...withOneKind(made.name)]) if (reads(word, true)) return { word, sure: false };
    return null;
  }
  const neutral = discharged(m, held);
  if (ofThioAcid(neutral, minus, ringed)) return null;
  const all = groupsOf(neutral.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), neutral.bonds, ringed);
  // (the acids of phosphorus come after those of carbon and sulfur, P-41)
  const onPhosphorus = (i: number) => m.bonds.some((b) => (b.a === i && m.atoms[b.b].el === "P") || (b.b === i && m.atoms[b.a].el === "P"));
  const kinds = new Map<number, number[]>();
  for (const i of minus) { const g = all.find((x) => x.atoms.includes(i)); const rank = g?.rank ?? (onPhosphorus(i) ? CLASS.oxoacid : null); if (rank != null) kinds.set(rank, [...(kinds.get(rank) ?? []), i]); }
  const ended = (ending: readonly number[]): (Named & { parent: readonly number[] }) | null => {
    const plain = discharged(m, ending);
    const { seen = neutral } = ending.length ? chargedFirst(neutral, ending, ringed) : {};
    const made = draft(plain, "cations", seen);
    if ("none" in made) return null;
    // (a ring before a chain, then the longer: P-44.1.2.2, P-44.3.2)
    const parent = made.way ? [made.way.kind === "chain" ? 1 : 0, -made.way.atoms.length] : [2, 0];
    const words = ending.length ? ENDINGS.flatMap(({ from, to }) => (made.name.endsWith(from) && to.ion !== "cation" ? [endedAs(made.name.slice(0, -from.length), to, ending.length, times)] : [])) : [made.name];
    for (const word of [...words, ...endedAsAnions(made.name, ending.length, times)]) if (reads(word, true)) return { word, sure: false, parent };
    // (two acids of phosphorus, one the parent and the other on it: the charge of both is said behind the ester's word)
    const behind = ending.some(onPhosphorus) ? [...endedAsAnions(made.name, ending.length, times), anionOf(made.name, ending.length, times), withoutHydrogens(made.name, ending.length)] : [];
    for (const word of behind) if (word && reads(word)) return { word, sure: false, parent };
    return null;
  };
  // (where acids of one kind have lost their hydrons and others like them have not, one ion at a time is the ending and the others are prefixes, P-72.6.1:
  // the one on the senior parent, and of several such the shortest name, then the first by the alphabet, whatever the order of the atoms)
  const eachEnded = (ending: readonly number[]): Named | null => {
    const centre = (i: number) => m.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []))[0];
    const units = [...new Set(ending.map(centre))].map((c) => ending.filter((i) => centre(i) === c));
    if (units.length < 2) return null;
    return units.flatMap((u) => ended(u) ?? []).sort((p, q) => p.parent[0] - q.parent[0] || p.parent[1] - q.parent[1] || p.word.length - q.word.length || (p.word < q.word ? -1 : 1))[0] ?? null;
  };
  for (const [, ending] of [...kinds].sort(([p], [q]) => p - q)) {
    const named = ended(ending) ?? eachEnded(ending);
    if (named) return named;
  }
  return alone ? ended([]) : null;
}

/** The anion of a ring's dihydro form, its charge at the one of the two places and the hydrogen at the other: "pyridin-1(2H)-ide" (P-72.2.2.1.1), none for a ring with more hydro or a hydrogen of its own. */
function withAddedHydrogen(name: string): string[] {
  const [, before, p, q, ring] = /^(.*?)-?(\d+),(\d+)-dihydro([a-z].*)$/.exec(name) ?? [];
  if (!ring || /hydro/.test(before + ring)) return [];
  return [[p, q], [q, p]].map(([k, h]) => `${before}${ring.replace(LAST_E, "")}-${k}(${h}H)-${IDE}`);
}

/**
 * An anion with its charge on nitrogen (P-72.2.2.1): outside a ring an azanide, written as the hydride that stands in for it and that one's word
 * changed; in a ring the ring's name with "ide", every other group before it.
 */
function onNitride(m: IdentityInput, at: number, draft: Draft, reads: (word: string) => boolean): Named | null {
  const ringed = ringedOf(m);
  // (two N in a row are hydrazine, P-68.3.1.2)
  if (!ringed[at] && m.bonds.some((b) => (b.a === at && m.atoms[b.b].el === "N") || (b.b === at && m.atoms[b.a].el === "N"))) return null;
  const plain = { ...m, atoms: m.atoms.map((a, i) => (i === at ? { ...a, el: ringed[at] ? "N" : "P", charge: 0, hs: (a.hs ?? 0) + 1 } : a)) };
  const { seen = plain } = chargedFirst(plain, [at], ringed);
  const likeness = { ...seen, within: ringed[at] ? systemOf(m, at)! : [at] };
  const made = draft(plain, false, likeness);
  if ("none" in made) return null;
  if (!ringed[at]) {
    const word = made.name.endsWith(PHOSPHANE) ? made.name.slice(0, -PHOSPHANE.length) + AZANE.slice(0, -1) + IDE : "";
    return word && reads(word) ? { word, sure: false } : null;
  }
  // (the low place to the charge before "hydro" and the groups, P-14.4 (c), P-72.5.2: "5-methyl-2,4-dioxoimidazolidin-1-ide")
  const low = draft(plain, false, { ...likeness, low: at });
  const names = [low, made].flatMap((d) => ("none" in d || hydrogenAt(d.name) > hydrogenAt(made.name) ? [] : [d.name]));
  for (const name of new Set(names)) {
    const word = withAddedHydrogen(name).find(reads);
    if (word) return { word, sure: false };
  }
  for (const name of new Set(names)) for (let k = 1; k <= m.atoms.length; k++) {
    const word = `${name.replace(LAST_E, "")}-${k}-${IDE}`;
    if (reads(word)) return { word, sure: false };
  }
  return null;
}

/** The charges beside each atom. */
const chargesBeside = (m: IdentityInput): number[][] => m.atoms.map((_, i) => m.bonds.flatMap((b) => (b.a === i ? [m.atoms[b.b].charge ?? 0] : b.b === i ? [m.atoms[b.a].charge ?? 0] : [])));
/** A charge beside another that it does not cancel, as on a metal and what it holds, or in a peroxide: no one atom has it. Of ethyne's two each has its own. */
const chargeShared = (m: IdentityInput): boolean => { if (isEthynediide(m)) return false; const near = chargesBeside(m); return m.atoms.some((a, i) => a.charge && !near[i].includes(-a.charge) && near[i].some((c) => c !== 0)); };

/**
 * What is left of an acid that keeps some of its hydrons, where the free acid has no prefix on the anion: the word of the ion without any, and how many are left
 * before it, "hydrogen oxalate" (P-65.6.2.3.1, method (2)).
 */
function withHydrogens(m: IdentityInput, draft: Draft, reads: (word: string, exact?: true) => boolean, times: Times): Named | null {
  const lost = holders(m);
  const left = m.atoms.filter((a, i) => a.el === "O" && a.hs === 1 && m.bonds.some((b) => (b.a === i || b.b === i) && m.bonds.some((d) => d.order === 2 && [d.a, d.b].includes(b.a === i ? b.b : b.a) && [d.a, d.b].some((x) => m.atoms[x].el === "O")))).length;
  if (!lost.length || !left || lost.some((i) => m.atoms[i].el !== "O" || m.atoms[i].charge !== -1)) return null;
  const made = draft(discharged(m, lost));
  if ("none" in made) return null;
  const whole = ENDINGS.filter(({ from }) => made.name.endsWith(from)).map(({ from, to }) => `${left > 1 ? times(left) : ""}${KEPT_HYDROGEN} ${made.name.slice(0, -from.length)}${full(to.word)}`);
  const word = whole.find((w) => reads(w, true));
  return word ? { word, sure: false } : null;
}

/** Whether these anions are one small acid's with more or fewer of its hydrons. */
const ofOneAcid = (ions: readonly IdentityInput[]): boolean => {
  const bare = ions.map((m) => identity({ atoms: m.atoms.map((a) => ({ ...a, charge: a.el === "O" && a.hs ? -1 : a.charge, hs: 0 })), bonds: m.bonds }).text);
  return ions.every((m) => m.atoms.length <= 5 && m.atoms.every((a) => a.el === "O" || !a.hs)) && new Set(bare).size === 1;
};

/** An ion by every way there is, in the order in which they are tried; `reads` with "exact" takes no number of the charge behind the word. */
function anyIon(m: IdentityInput, draft: Draft, reads: (word: string, exact?: true) => boolean, readsAs: ReadsAs, times: Times, ofClass: boolean): Named | null {
  if (chargeShared(m)) return null;
  const near = chargesBeside(m);
  const charge = chargeOf(m);
  // (two O- on one N+, as in a nitronate, are an acid's anion, which is senior to every neutral parent, P-41: of no other way a name; a carbanion beside a nitro group so)
  if (charge !== holders(m).reduce((n, i) => n + m.atoms[i].charge!, 0)) return markedWord(m, reads) ?? anionNamed(m, draft, reads);
  const signs = new Set(m.atoms.map((a, i) => (near[i].some((c) => c !== 0) ? 0 : Math.sign(a.charge ?? 0))));
  const nitride = m.atoms.findIndex((a, i) => a.el === "N" && a.charge === -1 && near[i].every((c) => !c));
  return (signs.has(1) && signs.has(-1) ? byOwnWord(m, zwitterionNamed(m, draft, reads, times), draft, reads) : ionNamed(m, draft, readsAs, times)) ?? (near.every((_, i) => !m.atoms[i].charge || i === nitride || near[i].includes(-m.atoms[i].charge!)) && nitride >= 0 ? onNitride(m, nitride, draft, (word) => reads(word, true)) : null) ?? severalKinds(m, draft, reads, times, ofClass) ?? anionNamed(m, draft, reads) ?? withHydrogens(m, draft, reads, times);
}

type Written = { name: string; sure: boolean } | { none: string };
/** One name for both drawings of a thio acid's ion (P-72.2.2.2.1.1), where it says neither; a name that says which atom has the charge, "4-oxo-4-sulfidobutanoate", is given to its own drawing only. */
function asOneIon(m: IdentityInput, written: (m: IdentityInput) => Written): Written {
  const one = onSulfur(m);
  if (one.atoms.every((a, i) => a.charge === m.atoms[i].charge)) return written(m);
  const made = written(one), read = "name" in made ? readName(made.name) : null;
  return read && "readings" in read && drawnTwoWays(read.readings, m) ? made : written(m);
}

/** The names read back while one structure is named: the drawings of its ion, and the ways tried for each, ask for the same ones again. */
const asked = new Map<string, ReturnType<typeof readName>>();
const readOnce = (word: string): ReturnType<typeof readName> => {
  const known = asked.get(word);
  if (known) return known;
  const read = readName(word);
  asked.set(word, read);
  return read;
};
/** They are kept no longer than the structure is named. */
export const forgetAsked = (): void => asked.clear();

/** An ion alone, or a zwitterion, by a name that is read back as it. */
export const ionWritten = (m: IdentityInput, draft: Draft, times: Times, ofClass = false): Written => asOneIon(m, (of) => ionAsDrawn(of, draft, times, ofClass));
function ionAsDrawn(m: IdentityInput, draft: Draft, times: Times, ofClass: boolean): Written {
  if (m.groups?.length) return { none: say.noConfiguration };
  if (chargeShared(m)) return { none: say.noIons };
  const key = identity(m).text;
  const same = (word: string) => { const r = readOnce(word); return "readings" in r && ((r.readings.length === 1 && (r.readings[0].identity === key || sameOnLikeAtoms(r.readings[0].input, m))) || drawnTwoWays(r.readings, m)); };
  const charge = chargeOf(m);
  // (the word for an ester's anion is a part of many names: the charge is said behind it, P-65.6.2.3.2)
  const number = charge && `(${Math.abs(charge)}${charge < 0 ? "-" : "+"})`;
  const reads = (word: string, exact?: true) => same(word) || (!exact && charge < 0 && same(word + number));
  const ion = anyIon(m, draft, reads, (_, word, exact) => reads(word, exact), times, ofClass);
  if (!ion) return { none: say.noIons };
  return same(ion.word) ? { name: ion.word, sure: ion.sure && (!!ion.row || !anionElsewhereToo(m)) } : same(ion.word + number) ? { name: ion.word + number, sure: false } : { none: say.noIons };
}

/** The name of an ion's class, `read` where it is known to be read as the ion. */
type OfClass = (ion: IdentityInput) => { name: string; sure: boolean; read?: true } | null;
/** How an ion of a salt is named, `by` giving its name from the drafts it is handed: by one way of naming throughout, for two in one ion say a parent that neither has. */
export type OfIon = (by: (draft: Draft) => Named | null) => Named | null;
/** The word of a cation that has one of its own, "sodium", "ammonium". */
export const wordOfCation = (ion: IdentityInput): string | null => { const key = identity(ion).text; return SALT.find((r) => chargeOf(structureOf(r)) > 0 && identity(structureOf(r)).text === key)?.word ?? null; };
export const saltWritten = (m: IdentityInput, draft: Draft, times: Times, ofClass?: OfClass, ofIon?: OfIon): Written => asOneIon(m, (of) => saltAsDrawn(of, draft, times, ofClass, ofIon));
function saltAsDrawn(m: IdentityInput, draft: Draft, times: Times, ofClass?: OfClass, ofIon?: OfIon): Written {
  if (m.groups?.length) return { none: say.noConfiguration };
  const kinds = new Map<string, { m: IdentityInput; n: number }>();
  for (const p of partsOf(m)) {
    const key = identity(p).text;
    kinds.set(key, { m: p, n: (kinds.get(key)?.n ?? 0) + 1 });
  }
  const all = [...kinds].map(([key, k]) => ({ ...k, key, charge: chargeOf(k.m) }));
  const organic = (k: { m: IdentityInput }) => k.m.atoms.some((a) => a.el === "C");
  // (a metal that is no ion beside other compounds is the middle of a complex, and water beside an ion of one atom is on it)
  const alone = all.filter((k) => k.m.atoms.length === 1);
  if (alone.some((k) => !k.charge && namedAsMetal(k.m.atoms[0].el)) || (all.length === 2 && all.some((k) => k.key === WATER) && alone.some((k) => k.charge))) return { none: say.noSeveral };
  // (water beside one compound or salt: its hydrate)
  const water = all.find((k) => k.key === WATER);
  const others = all.filter((k) => k !== water);
  if (water && others.length && (others.some((k) => k.charge) || others.filter((k) => !HALIDES.some((r) => identityOf(r) === k.key)).length === 1)) {
    // (as many of the compound or salt as there are: one, or two that share the water, "hemihydrate", "sesquihydrate")
    const units = [1, 2, 3, 4, 5, 6].reduce((most, d) => (others.every((k) => k.n % d === 0) ? d : most), 1);
    const said = units === 1 ? (water.n === 1 ? HYDRATES[0] : times(water.n, false)) + HYDRATES[1] : units === 2 ? HALF_HYDRATES.find((h) => h.water === water.n)?.row.word : null;
    if (said) {
      const one = others.flatMap((k) => Array.from({ length: k.n / units }, () => k.m));
      const dry = one.length === 1 ? draft(one[0]) : saltWritten(beside(one), draft, times, ofClass, ofIon);
      return "none" in dry ? dry : { name: `${dry.name} ${said}`, sure: false };
    }
  }
  if (all.length === 2 && all.every((k) => !k.charge)) {
    const acid = all.flatMap((k) => HALIDES.filter((r) => identityOf(r) === k.key).map((r) => ({ k, r })))[0];
    const base = all.find((k) => k !== acid?.k)!;
    const made = acid && base.n === 1 && base.m.atoms.length > 1 && base.m.atoms.some((a) => a.el === "N") ? draft(base.m) : null;
    if (made && !("none" in made)) return { name: `${made.name} ${times(acid!.k.n, false)}${acid!.r.word}`, sure: false };
  }
  // (compounds whose hydrons are not said to have moved: an adduct, the senior class first and what is not organic last, P-14.8.1)
  if (all.every((k) => !k.charge)) {
    const named = all.map((k) => {
      const made = draft(k.m);
      const ranks = groupsOf(k.m.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), k.m.bonds, ringedOf(k.m)).map((g) => g.rank);
      return { name: "none" in made ? "" : made.name, n: k.n, rank: organic(k) ? Math.min(1e6, ...ranks) : Infinity };
    });
    if (named.some((p) => !p.name)) return { none: say.noSeveral };
    named.sort((p, q) => (p.rank === q.rank ? (p.name < q.name ? -1 : 1) : p.rank - q.rank));
    return { name: `${named.map((p) => p.name).join(ADDUCT)} (${named.map((p) => p.n).join("/")})`, sure: false };
  }
  const plus = all.filter((k) => k.charge > 0);
  const minus = all.filter((k) => k.charge < 0);
  // (several kinds of anions beside one cation that holds them all; beside several cations they may as well be two salts, but not where one acid has lost
  // now more and now fewer of its hydrons: that is an acid salt, "trisodium carbonate hydrogencarbonate")
  if (!minus.length || (minus.length > 1 && (plus.length > 1 || (plus[0]?.n !== 1 && !ofOneAcid(minus.map((k) => k.m))))) || plus.length + minus.length !== all.length || chargeOf(m)) return { none: say.noSeveral };
  const named = all.map((k) => {
    // (read beside a simple ion of the other sign: as many as cancel it)
    const reads = (ion: IdentityInput, word: string) => {
      const key = identity(ion).text;
      const [c, a] = k.charge > 0 ? [word, PROBE(-1)] : [PROBE(1), word];
      let r = readOnce(`${c} ${a}`);
      // (an amino acid's with two acids beside one sodium ion has lost one hydron, P-103.2.4.3.1: as many are said as cancel it)
      if (k.charge < -1 && (!("readings" in r) || r.readings.length > 1)) r = readOnce(`${times(-k.charge, false)}${c} ${a}`);
      if (!("readings" in r)) return false;
      if (r.readings.length === 1) return partsOf(r.readings[0].input).some((p) => identity(p).text === key || sameOnLikeAtoms(p, ion));
      const ions = r.readings.flatMap((x) => partsOf(x.input).filter((p) => chargeOf(p) === k.charge).slice(0, 1)).map((input) => ({ input, identity: identity(input).text }));
      return drawnTwoWays(ions, ion);
    };
    const own = ofClass?.(k.m);
    const by = (of: Draft) => (organic(k) ? anyIon(k.m, of, (word) => reads(k.m, word), reads, times, false) : ionNamed(k.m, of, reads, times));
    return { k, ion: own && (own.read || reads(k.m, own.name)) ? { word: own.name, sure: own.sure } : ofIon ? ofIon(by) : by(draft) };
  });
  if (named.some((x) => !x.ion)) return { none: say.noIons };
  // (beside another anion its hydrogen is in one word with it, and so no cation: "carbonate hydrogencarbonate")
  const held = minus.length > 1 ? new RegExp(`(?<=^(?:di)?${KEPT_HYDROGEN}) `) : null;
  const said = named.map(({ k, ion: made }) => {
    const ion = held ? { ...made!, word: made!.word.replace(held, "") } : made;
    const plain = ion!.row ? !ion!.row.apart : TABLE.some((r) => r.ester && full(r.word) === ion!.word);
    // (bis(methanaminium), P-77.1.1, and tris(3-carboxypropanoate), P-65.6.2.3.1; a plain word of an acid would have "di", P-65.6.3.2.2)
    const brackets = /^\(*\d/.test(ion!.word) || (k.charge > 0 && ion!.word.endsWith(AMINIUM));
    return { charge: k.charge, word: ion!.word, text: k.n === 1 ? ion!.word : plain ? times(k.n, false) + (/^\(/.test(ion!.word) ? bracketed(ion!.word) : ion!.word) : times(k.n, true) + bracketed(ion!.word), sure: ion!.sure && (!!ion!.row || (!anionElsewhereToo(k.m) && !k.m.atoms.some((a, i) => a.el === "C" && a.charge === -1 && k.m.bonds.every((b) => (b.a !== i && b.b !== i) || !(k.m.atoms[b.a].charge! > 0 || k.m.atoms[b.b].charge! > 0))))) && (k.n === 1 || plain || brackets) };
  });
  // (several anions in the order of the alphabet, as P-65.6.2.1 has it for cations: of anions beside one cation the text has no example, and the name is not said to be preferred)
  const inOrder = said.sort((p, q) => Number(p.charge < 0) - Number(q.charge < 0) || inAlphabet(p.word, q.word));
  return { name: inOrder.map((s) => s.text).join(" "), sure: minus.length === 1 && all.some(organic) && said.every((s) => s.sure) };
}
