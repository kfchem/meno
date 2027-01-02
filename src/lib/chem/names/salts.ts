/**
 * The names of salts (P-65.6.2, P-77.1): the cations, each a word, then the anion, or each of several, and how many there are of each, their charges cancelling;
 * or a base by its unaltered name and the acid of a halogen beside it. Each ion is read as a name of its own and the parts are set side by side.
 */
import type { IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import type { Row } from "./table";
import { alkaloidBefore, alkaloidSaid } from "./alkaloids";
import { esterified, onlyBase } from "./derive";
import { isotopesAt, onWhole, type Isotope } from "./isotopes";
import * as say from "./refusals";
import { AMINOXIDE, CHOLINE, CHOLINE_ESTERS, WITH_HYDRIDE_IONS } from "./table/ions";
import { BASES_ON_ACID } from "./table/alkaloids";
import { BITARTRATE } from "./table/everyday";
import { LEAVES_ONE_ACID } from "./table/amino";
import { MONO } from "./table/numbers";
import { textOf, Words } from "./words";

/** Whether what stands from `from` to `to` begins and ends with two marks of a kind: "bis(3-carboxypropanoate)", "bis[4-(methylcarbamoyl)benzoate]" (P-16.5.4). */
const inMarks = (name: string, from: number, to: number): boolean => { const k = "([{".indexOf(name[from] ?? " "); return k >= 0 && name[to - 1] === ")]}"[k]; };

/** Beside the name of a base "aminoxide" is the older word for its oxide, "atropine aminoxide" (P-62.5), and no salt of hydroxylamine. */
const isOxideWord = (name: string): boolean => name.toLowerCase().endsWith(AMINOXIDE);

export type Role = "compound" | "cation" | "anion";
type Stop = { said: string; at: number; to: number };
type Part = { n: number; counted: boolean; ways: IdentityInput[]; kind: string };
export type Salt = { ways: IdentityInput[] } | { stopped: Stop };

export const chargeOf = (m: IdentityInput) => m.atoms.reduce((n, a) => n + (a.charge ?? 0), 0);

export function structureOf(row: Row): IdentityInput {
  const s = readSmiles(row.structure!);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })) };
}

/** An ion of one word with isotopes at its places, "(1-15N)azide" (P-82.6.2); null where the word has no such place. */
export function onPlacesOfWord(row: Row, isotopes: readonly Isotope[]): IdentityInput[] | null {
  const m = structureOf(row), atoms = m.atoms.map((a) => ({ ...a }));
  for (const { el, mass, n, locants } of isotopes) {
    const at = locants.map((l) => row.locants?.indexOf(l) ?? -1);
    if (!at.length || (n ?? 1) !== at.length || at.some((i) => i < 0 || el === "H" || atoms[i].el !== el || atoms[i].isotope)) return null;
    for (const i of at) atoms[i].isotope = mass;
  }
  return [{ ...m, atoms }];
}

/** Structures side by side as one. */
export function beside(all: readonly IdentityInput[]): IdentityInput {
  const out = { atoms: [] as IdentityInput["atoms"][number][], bonds: [] as IdentityInput["bonds"][number][], groups: [] as NonNullable<IdentityInput["groups"]>[number][] };
  for (const m of all) {
    const k = out.atoms.length;
    out.atoms.push(...m.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((n) => (n < 0 ? n : n + k)) } } : a)));
    out.bonds.push(...m.bonds.map((b) => ({ ...b, a: b.a + k, b: b.b + k, ...(b.stereo ? { stereo: { ...b.stereo, refs: [b.stereo.refs[0] + k, b.stereo.refs[1] + k] as [number, number] } } : {}) })));
    out.groups.push(...(m.groups ?? []).map((g) => ({ ...g, atoms: g.atoms.map((a) => a + k) })));
  }
  const { groups, ...rest } = out;
  return groups.length ? { ...rest, groups } : rest;
}

const near = (m: IdentityInput, i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
const acyl = (m: IdentityInput, i: number) => m.atoms[i].el === "C" && near(m, i).some((n) => n.order === 2 && m.atoms[n.to].el === "O");
/** With a hydrogen on these atoms in place of their charges. */
export const hydronated = (m: IdentityInput, at: readonly number[]): IdentityInput => ({ ...m, atoms: m.atoms.map((a, i) => { if (!at.includes(i)) return a; const { charge: _, ...rest } = a; return { ...rest, hs: (a.hs ?? 0) + 1 }; }) });

/**
 * A carboxylic acid's anion with `left` of its acid groups whole, each way these can be; none where it has no more than that. An amino acid's
 * acid beside its amino group is the strongest, and the last to be whole; `amino`: of such an acid only.
 */
function acidsLeft(m: IdentityInput, left: number, amino = false): IdentityInput[] {
  const acids = m.atoms.flatMap((a, i) => (a.el === "O" && a.charge === -1 && near(m, i).some((c) => acyl(m, c.to)) ? [{ i, c: near(m, i)[0].to }] : []));
  const amine = (i: number) => m.atoms[i].el === "N" && !m.atoms[i].charge && !near(m, i).some((n) => acyl(m, n.to));
  const first = acids.filter(({ c }) => near(m, c).some((a) => near(m, a.to).some((n) => amine(n.to))));
  const others = acids.filter((a) => !first.includes(a));
  const from = (others.length >= left ? others : acids).map(({ i }) => i);
  const sets = from.reduce<number[][]>((all, i) => [...all, ...all.map((s) => [...s, i])], [[]]);
  return left < acids.length && (first.length || !amino) ? sets.filter((s) => s.length === left).map((s) => hydronated(m, s)) : [];
}

/** An ion with the charge its name gives: an anion of an acid with more hydrogens keeps some, each way it can ("ethyl phosphate(1-)"). */
export function withCharge(m: IdentityInput, charge: number): IdentityInput[] {
  const more = charge - chargeOf(m);
  if (more === 0) return [m];
  const at = m.atoms.flatMap((a, i) => (a.charge === -1 && /^[OS]$/.test(a.el) ? [i] : []));
  if (charge >= 0 || more < 0 || more > at.length) return [];
  const sets = at.reduce<number[][]>((all, i) => [...all, ...all.map((s) => [...s, i])], [[]]);
  return sets.filter((s) => s.length === more).map((s) => hydronated(m, s));
}

/** The acid an anion comes from: a hydrogen on as many of its oxygen or sulfur atoms as it has charges. */
function acidOf(m: IdentityInput): IdentityInput | null {
  const at = m.atoms.flatMap((a, i) => (a.charge === -1 && /^[OS]$/.test(a.el) ? [i] : [])).slice(0, -chargeOf(m));
  return at.length && at.length === -chargeOf(m) ? hydronated(m, at) : null;
}

const ESTER_CATION = /ium.*ate$/;
const MOST_WAYS = 64;
/** "Aniline maleate (1:1)", "calcium citrate (3:2)": how many there are of each, the base or the metal first. */
const RATIO = / \(([1-9])[:/]([1-9])\)$/;
/** How many parts no bond joins. */
function partsOf(m: IdentityInput): number {
  const of = m.atoms.map((_, i) => i);
  for (const { a, b } of m.bonds) if (of[a] !== of[b]) { const [to, from] = [of[a], of[b]]; of.forEach((x, i) => { if (x === from) of[i] = to; }); }
  return new Set(of).size;
}

const across = (parts: readonly Part[]): IdentityInput[] =>
  parts.reduce<IdentityInput[][]>((all, p) => all.flatMap((a) => p.ways.map((w) => [...a, ...Array.from({ length: p.n }, () => w)])).slice(0, MOST_WAYS), [[]]).map(beside);

/** The salt a name is of, or null where it is no salt's name. `read`: a name on its own, with the structures it can be of. */
export function saltRead(name: string, read: (text: string, role: Role, whole?: true) => { ways: IdentityInput[] } | { stopped: Stop }, ratio?: readonly [number, number]): Salt | null {
  const after = ratio ? null : RATIO.exec(name);
  if (after) {
    const [bases, acids] = [+after[1], +after[2]];
    const made = saltRead(name.slice(0, after.index), read, [bases, acids]);
    // (the numbers in the words may say another ratio: "disodium oxalate (1:3)")
    return made && "ways" in made && made.ways.some((w) => partsOf(w) !== bases + acids) ? { stopped: { said: say.otherRatio(after[0].trim(), name.slice(0, after.index)), at: after.index + 1, to: name.length } } : made;
  }
  const text = textOf(name).as;
  const last = text.lastIndexOf(" ") + 1;
  if (!last) return null;
  /** The numbers at the front; "mono" is one of them here alone, where it says that no more are there. */
  const counts = (words: Words): { n: number; end: number }[] => [...(words.text.low.startsWith(MONO) ? [{ n: 1, end: MONO.length }] : []), ...words.times(0)];
  /** A word that is a row's, with its number before it. */
  const rowAt = (from: number, to: number, kind: "salt" | "hydrohalide"): Part | null => {
    const words = new Words(textOf(name.slice(from, to)));
    for (const t of [{ n: 1, end: 0 }, ...counts(words)]) {
      const held = t.n > 1 && inMarks(name, from + t.end, to) ? 1 : 0;
      // (isotopes of the whole word before it, "(13C)cyanide", P-82.2.1)
      const marks = isotopesAt(words.text.as, t.end + held);
      const f = words.at(marks?.end ?? t.end + held, kind).find((x) => x.end === to - from - held && !(x.row.apart && t.n > 1 && !held));
      const ways = f && (marks ? (marks.isotopes.some((i) => i.locants.length) ? onPlacesOfWord(f.row, marks.isotopes) : onWhole(structureOf(f.row), marks.isotopes)) : [structureOf(f.row)]);
      if (ways) return { n: t.n, counted: t.end > 0, ways, kind: f!.row.ion ?? kind };
    }
    return null;
  };
  const acid = rowAt(last, name.length, "hydrohalide");
  if (acid) {
    const base = read(name.slice(0, last - 1), "compound");
    if ("stopped" in base) return base;
    return { ways: across([{ n: ratio?.[0] ?? 1, counted: false, ways: base.ways, kind: "base" }, ratio && !acid.counted ? { ...acid, n: ratio[1] } : acid]) };
  }
  /** An ion by its name, or its number and its name: in brackets where it has groups of its own. */
  const ionAt = (from: number, to: number, role: "cation" | "anion"): Part | { stopped: Stop } => {
    const grapes = role === "anion" ? BITARTRATE.word.exec(name.slice(from, to)) : null;
    if (grapes) {
      const whole = read(BITARTRATE.hands[(grapes[1]?.toUpperCase() ?? BITARTRATE.bySign[grapes[2] as "+"] ?? BITARTRATE.plain) as "L"], "anion");
      const [half] = "stopped" in whole ? [] : acidsLeft(whole.ways[0], 1);
      if (half) return { n: 1, counted: false, ways: [half], kind: role };
    }
    const row = rowAt(from, to, "salt");
    if (row) return row.kind === role ? row : { stopped: { said: say.notAnIon(name.slice(from, to), role), at: from, to } };
    const one = read(name.slice(from, to), role);
    if (!("stopped" in one)) return { n: 1, counted: false, ways: one.ways, kind: role };
    for (const t of counts(new Words(textOf(name.slice(from, to))))) {
      const held = inMarks(name, from + t.end, to) ? 1 : 0;
      const many = read(name.slice(from + t.end + held, to - held), role, ...(held ? [] : [true as const]));
      if (!("stopped" in many)) return { n: t.n, counted: true, ways: many.ways, kind: role };
    }
    return { stopped: { ...one.stopped, at: one.stopped.at + from, to: one.stopped.to + from } };
  };
  const cations: Part[] = [];
  let at = 0;
  for (let end = text.indexOf(" "); end >= 0; end = text.indexOf(" ", at)) {
    // (an anion of several words whose first is a metal's too: "lithium aluminium hydride")
    if (cations.length && !("stopped" in ionAt(at, name.length, "anion"))) break;
    const whole = text.lastIndexOf(" ");
    // (a cation with a sugar on it is of several words too: "cyanidin 3-O-beta-D-glucopyranoside chloride")
    const sweet = !cations.length && whole > end && /oside\)?$/.test(text.slice(end, whole)) ? ionAt(at, whole, "cation") : null;
    let c = sweet && !("stopped" in sweet) ? sweet : ionAt(at, end, "cation");
    if (c === sweet) end = whole;
    // (an ester with a cation in its acid is of several words: "methyl 1-methylpyridin-1-ium-3-carboxylate iodide")
    if ("stopped" in c && !cations.length && whole > end && ESTER_CATION.test(text.slice(end, whole))) c = ionAt(at, (end = whole), "cation");
    if ("stopped" in c) break;
    cations.push(c);
    at = end + 1;
  }
  const alkaloid = cations.length ? null : alkaloidBefore(text.toLowerCase());
  if (alkaloid) {
    // (with its acid it is a known name by itself: "pyridoxal phosphate" in its hydrate)
    const known = alkaloidSaid(text);
    const one = known && read(known, "compound");
    if (one && !("stopped" in one)) return { ways: one.ways };
    const from = alkaloid.word.length + 1;
    const beside = { stopped: { said: say.notBeside(alkaloid.word), at: 0, to: alkaloid.word.length } };
    // (a place is that of an ester: "morphine 6-sulfate")
    if (/\d/.test(text[from])) return beside;
    const [base, acid] = [read(alkaloid.name, "compound"), ionAt(from, name.length, "anion")];
    if ("stopped" in acid) return acid;
    if ("stopped" in base || acid.counted || isOxideWord(name)) return beside;
    // (a known compound without a nitrogen is no base: with an acid's name after it, it is the ester, as "testosterone acetate")
    if (base.ways.every((w) => !w.atoms.some((a) => a.el === "N"))) {
      const esters = base.ways.flatMap((b) => acid.ways.flatMap((w) => acidOf(w) ?? []).flatMap((a) => esterified(b, a, 1) ?? []));
      return esters.length ? { ways: esters } : beside;
    }
    const ways = acid.ways.flatMap((w) => acidOf(w) ?? []);
    const most = -chargeOf(acid.ways[0]);
    const word = text.slice(from).toLowerCase().replace(/^.*-/, "");
    const made = (ratio ? [ratio[0]] : BASES_ON_ACID[word] ?? (most > 1 ? [1, most] : [1])).flatMap((n) => across([{ n, counted: false, ways: base.ways, kind: "base" }, { ...acid, n: ratio?.[1] ?? acid.n, ways }]));
    return made.length ? { ways: made } : beside;
  }
  if (!cations.length) {
    // (the name of a base and that of an acid's anion, as on labels: "guanidine acetate" is the salt with one of each, P-77.1.1 has "guanidinium")
    const acid = ionAt(last, name.length, "anion");
    if ("stopped" in acid || isOxideWord(name) || /^(?:di|pyro|tri)phosphate$/i.test(name.slice(last))) return null;
    const base = read(name.slice(0, last - 1), "compound");
    if ("stopped" in base || !base.ways.every(onlyBase)) return null;
    const acids = acid.ways.flatMap((w) => acidOf(w) ?? []);
    const most = -chargeOf(acid.ways[0]);
    const amines = base.ways[0].atoms.filter((a) => a.el === "N").length;
    // (an acid of two groups takes one base or two: on sulfuric acid a base with one nitrogen is there twice, on the acids of carbon and on phosphoric acid once)
    const bases = ratio ? [ratio[0]] : acid.counted || most !== 2 ? [1] : /sul(?:f|ph)ate$/i.test(name.slice(last)) && amines < 2 ? [2, 1] : [1, 2];
    const made = bases.flatMap((n) => across([{ n, counted: false, ways: base.ways, kind: "base" }, { ...acid, n: ratio?.[1] ?? acid.n, ways: acids }]));
    return acids.length && made.length ? { ways: made } : null;
  }
  const anion = ionAt(at, name.length, "anion");
  if ("stopped" in anion) {
    // (anions of several kinds, a word each, as the cations before them: "calcium bromide chloride"; their numbers are those that are said)
    const words = [...name.slice(at).matchAll(/\S+/g)].map((w) => ionAt(at + w.index!, at + w.index! + w[0].length, "anion"));
    const anions = words.flatMap((w) => ("stopped" in w ? [] : [w]));
    const hydride = anions.some((a) => a.ways.some((w) => w.atoms.length === 1 && w.atoms[0].el === "H"));
    const ways = ratio || hydride || words.length < 2 || anions.length < words.length ? [] : across([...cations, ...anions]).filter((m) => chargeOf(m) === 0);
    return ways.length ? { ways } : anion;
  }
  // (alumane and the hydridoaluminates have rows of their own, P-68.1 and P-72.3)
  const bonded = (w: IdentityInput) => w.atoms.length === 1 && !WITH_HYDRIDE_IONS.includes(w.atoms[0].el);
  if (anion.ways.some((w) => w.atoms.length === 1 && w.atoms[0].el === "H") && cations.some((c) => c.ways.some(bonded))) return { stopped: { said: say.boundHydride(name), at: 0, to: name.length } };
  const parts = [...cations, anion];
  const first: IdentityInput[] = [];
  // (the cations first and then the anions: "tripotassium phosphate (3:1)", not "(1:3)")
  if (ratio && parts.some((p) => p.counted) && (anion.n !== ratio[1] || cations.reduce((n, c) => n + c.n, 0) !== ratio[0])) return { stopped: { said: say.otherRatio(`(${ratio.join(":")})`, name), at: 0, to: name.length } };
  if (ratio && cations.length === 1 && !parts.some((p) => p.counted)) {
    [cations[0].n, anion.n] = ratio;
    const left = -chargeOf(anion.ways[0]) * anion.n - chargeOf(cations[0].ways[0]) * cations[0].n;
    // (what the metal leaves of one acid's groups keeps its hydrogen: "carbonic acid sodium salt (1:1)")
    if (left > 0 && anion.n === 1) anion.ways = anion.ways.flatMap((w) => acidsLeft(w, left));
  } else if (cations.length === 1 && !anion.counted) {
    const [plus, minus] = parts.map((p) => Math.abs(chargeOf(p.ways[0])));
    const said = cations[0].n * plus;
    // (a number of metal ions that leaves acid groups over: "monosodium", "disodium citrate")
    if (cations[0].counted && said < minus) anion.ways = anion.ways.flatMap((w) => acidsLeft(w, minus - said));
    // (glutamate and aspartate without a number are on bottles with one acid group whole: that salt first, then the one the ending says)
    else if (!cations[0].counted && minus === 2 && LEAVES_ONE_ACID.test(text.slice(at))) first.push(...across([cations[0], { ...anion, n: plus, ways: anion.ways.flatMap((w) => acidsLeft(w, 1, true)) }]));
  }
  // (where no number is given and there is one kind of each, the charges alone say how many: "calcium acetate")
  if (!ratio && cations.length === 1 && !parts.some((p) => p.counted)) {
    const [plus, minus] = parts.map((p) => Math.abs(chargeOf(p.ways[0])));
    for (let k = 1; k <= plus; k++)
      if (minus && (k * minus) % plus === 0) {
        [cations[0].n, anion.n] = [(k * minus) / plus, k];
        break;
      }
  }
  const ways = [...first, ...across(parts)].filter((m) => chargeOf(m) === 0);
  // (a cation before an anion is a salt, P-65.6.2.1, and is what bottles hold; the ester of choline's own OH is meant as often in biochemistry, and comes after it)
  if (ways.length && cations.length === 1 && !parts.some((p) => p.counted) && text.slice(0, at).toLowerCase() === `${CHOLINE} `) {
    const ester = CHOLINE_ESTERS[text.slice(at).toLowerCase()];
    ways.push(...(ester ? [structureOf({ structure: ester } as Row)] : anion.ways.flatMap((w) => acidOf(w) ?? []).flatMap((a) => esterified(cations[0].ways[0], a, 1) ?? [])));
  }
  const ions = parts.every((p) => p.ways.every((w) => (p === anion ? chargeOf(w) < 0 : chargeOf(w) > 0)));
  return ways.length && ions ? { ways } : { stopped: { said: say.unbalanced, at: 0, to: name.length } };
}
