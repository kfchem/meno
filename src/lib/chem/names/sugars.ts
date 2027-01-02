/**
 * A sugar read by its name (P-102): the chain and its hands from the configurational prefixes, then the ring, the anomer and what stands in place of H or OH.
 * The structure is put together as a line of SMILES with each centre as its Fischer projection has it: neighbours top, left, right and bottom in that
 * order are "@" (D-glyceraldehyde, P-102.3.2, is O=C[C@H](O)CO). Groups on it are read by the names' own reader, on an atom that no sugar has.
 */
import { identity, type IdentityInput } from "../identity";
import { inputOf, lineFrom } from "./letters";
import * as say from "./refusals";
import { closedRings, ownRing, ownRings } from "./ringNumbers";
import { ACETO, ACETOHALO, ANHYDRO, ASCORBIC, ASCORBIC_NAME, AT_ANOMER, BRIDGING_N, CHAINS, CHAIN_ONLY, COMMON_RINGS, DISACCHARIDES, ETHER, GLUCITOL, GLYCALS, GLYCOSYL_GROUP, HOLDER, HOLDERS, HOW_OFTEN, INORGANIC, IN_PLACE_OF_O, KEPT_SUGARS, NEURAMINIC, NEURAMINIC_ENDS, NEURAMINIC_NAME, OSULOSE, PENTOSE_OF_NUCLEOSIDES, PHOSPHATE, PREFIXES, SIX_IN_CHAINS, SUGAR_ESTERS, SUGAR_RINGS, TIMES, TOO_MANY_HYDROGENS, TRIOSE_WORD, TWO_IN_GLYCOSIDES, URONIDES, WITHOUT_2H, WITHOUT_O, type Holder } from "./table/sugars";
import { BASES, NUCLEOSIDES } from "./table/nucleosides";
import { ACID_OF, ALCOHOLS_ACIDS, HOW_MANY } from "./table/ketals";
import { textOf } from "./words";

export type Read = { ways: IdentityInput[] } | { stopped: { said: string; at: number; to: number } };
type Side = "L" | "R";
export type Of = (text: string) => Read | null;

const oneOf = (words: Readonly<Record<string, unknown>>) => Object.keys(words).sort((a, b) => b.length - a.length).join("|");
const ANOMER = "(?:(alpha|beta|[\u03b1\u03b2ab])[- ]?|(?:alpha|\u03b1),(?:beta|\u03b2)-)?";
const HANDED = `[DL][- ]?(?:${oneOf(PREFIXES)})-`;
/** An alditol's end (P-102.5.6.5), and those of the acids (P-102.5.6.6) with their salts, esters, amides and lactones; "ic_acid" is one word here. */
const ACID_ENDS = "osyl(?:ur)?on(?:ic_acid|ate|amide)|(?:os)?(?:ur)?onosyl|itol|(?:osid)?uron(?:ic_acid|ate|amide)|uronide|(?:os(?:id)?)?on(?:ic_acid|ate|amide)|ono-1,\\d-lactone|ar(?:ic_acid|ate)";
const ENDS = `(?:o(${oneOf(SUGAR_RINGS)}))?(os(?:e|ide|yl(?:amine)?)|osamin(?:e|ide|yl)|${ACID_ENDS})`;
const END = `${ENDS}$`;
/** An acid's group, by the name of the rule and by the shorter one (the acids: P-102.5.6.6.3, P-102.5.6.6.4): "glucopyranosyluronic acid" and "glucopyranuronosyl". */
const ACID_GROUP = /^(?:osyl(?:ur)?on(?:ic_acid|ate|amide)|(?:os)?(?:ur)?onosyl)$/;
const KEPT = new RegExp(`(?:^|[- ])${ANOMER}([DL])[- ]?(${oneOf(KEPT_SUGARS)})${END}`);
const MADE = new RegExp(`(?:^|[- ])((?:${HANDED})*?)${ANOMER}((?:${HANDED})+)(${oneOf(CHAINS)})(?:-(\\d)-en)?(?:-(\\d)-ul|(ul))?${END}`);
const ESTERS: Readonly<Record<string, string>> = { ...SUGAR_ESTERS, ...INORGANIC };
/** An ester of phosphoric or sulfuric acid after the sugar's name, with the acid's own hydrogens said or not (P-102.5.6.1.2, P-102.5.6.1.3). */
const INORGANIC_ESTER = new RegExp(`^(.+?(?:ose|osamine|itol|osyl|oside))[ -](\\d+(?:,\\d+)*-)?(bis|tris)?\\(?(?:(?:di|tri|tetra)?hydrogen )?(${oneOf(INORGANIC)})\\)?$`);
const GLYCAL = new RegExp(`(?:^|[- ])([DL])-(${GLYCALS.join("|")})al$`);
/** A kept name's stem where D or L may be missing before it; and groups after D or L, "beta-D-1-thiogalacto-". */
const PLAIN = oneOf(KEPT_SUGARS).split("|").filter((w) => !w.startsWith(WITHOUT_O)).join("|");
const STEM = new RegExp(`(${oneOf(KEPT_SUGARS)})(?=${ENDS}(?![a-z]))`);
/** A configurational prefix before its chain, where D or L may be missing: "altro-heptulose", "3-deoxy-arabino-hexonic acid". */
const UNHANDED = new RegExp(`(?:${oneOf(PREFIXES)})-(?=(?:${oneOf(CHAINS)})(?:-\\d-en)?(?:os-\\d-ulose|odialdo(?:se|-)|o-\\d,\\d-diulo(?:se|-)|(?:-\\d-ul|ul)?${ENDS})(?![a-z]))`);
const AFTER_HAND = new RegExp(`(^|[- ])((?:(?:alpha|beta|[\u03b1\u03b2ab])[- ]?)?[DL]-)((?:\\d+(?:[,:]\\d+)*-|${oneOf(IN_PLACE_OF_O)})(?:(?![DL]-)[^ >])*?)-?(?=(?:${PLAIN})${ENDS}(?![a-z]))`);
const TRIOSE = new RegExp(`(?:^|-)([DL])[- ]?${TRIOSE_WORD}$`);
/** A place of a CHOH that is C=O, among the prefixes. */
const DEHYDRO = new RegExp(`(?:^|-)\\d(?:,\\d-di)?-?${WITHOUT_2H}(?=-|$)`);
/** A ring that has a second carbonyl group, as it is without that (P-102.5.2.4): "hexopyranos-2-ulose", "hexopyranosid-3-ulose", "hexopyranosyl-3-ulose". */
const KETO_OPEN = new RegExp(`^(.+-(?:${oneOf(CHAINS)})os)-(\\d)-ulose$`);
/** Two ketone groups (2-Carb-11), the ring said by the place of its anomeric atom and the one it closes at: "hexo-2,5-diulose", "hexo-2,4-diulo-2,5-furanose", "hexo-2,5-diulosonic acid". */
const DIKETO = new RegExp(`^(.+-(?:${oneOf(CHAINS)}))o-(\\d),(\\d)-diul(?:o-(\\d),(\\d)-(${oneOf(SUGAR_RINGS)}))?(os(?:e|ide|yl)|${ACID_ENDS})$`);
/** A second aldehyde group at the other end (2-Carb-9), the ring said by the place of its anomeric atom and the one it closes at: "hexodialdose", "hexodialdo-1,5-pyranoside". */
const DIALDO = new RegExp(`^(.+-(?:${oneOf(CHAINS)})o)dialdo(?:se|-1,(\\d)-(${oneOf(SUGAR_RINGS)})(os(?:e|ide|yl)))$`);
const KETO = /^(.+(?:pyran|furan)os)(id|yl)?-(\d)-ulos(e|yl)$/;
/** An ester's or a group's place on a sugar said as in general use: "1,5-diphosphate" is two phosphates, "5-phospho" the phosphono group on O. */
const IN_USE: readonly (readonly [RegExp, string | ((...found: string[]) => string)])[] = [
  [/([ -]\d,\d-)diphosphate$/, "$1bisphosphate"],
  [/([ -](?:\d-)?)monophosphate$/, "$1phosphate"],
  [new RegExp(`(^|[-(])(\\d)-(?:O-)?phospho(?:no)?(-|nato-)(?=(?:(?:\\d-(?:${WITHOUT_2H}|${WITHOUT_O})|alpha|beta|[\u03b1\u03b2])-)*[DL]-)`, "g"), (_, before: string, at: string, end: string) => `${before}${at}-O-phospho${end === "-" ? "no-" : end}`],
  // (the acid's anion in words of its own: "4-O-(beta-D-galactopyranosyl uronate)-")
  [/osyl uronate(?=\)?-)/g, "osyluronate"],
  [new RegExp(`(-(?:${oneOf(CHAINS)}))${OSULOSE}$`), "$1os-2-ulose"],
  [/\((\d)-> (?=\d\))/g, "($1->"],
  // (a link without its hyphens: "-(1->4)2-acetamido-", "pyranosyl(1->6)-")
  [/(yl)?(-?)(\(\d(?:->|\u2192)\d\))(?=[\da-z(])/g, (link, yl, _, arrow) => (yl ? `yl-${arrow}-` : `${link}-`)],
  [/yl(?=\(\d(?:->|\u2192)\d\)-)/g, "yl-"],
  // ("L-xylo-2-hexulose", "5-desoxy-", "O(6)-methyl-", "6-O-acetyl beta-D-glucose")
  [new RegExp(`((?:${oneOf(PREFIXES)})-)(\\d)-(${oneOf(CHAINS)})ul(?=os|opyran|ofuran)`, "g"), "$1$3-$2-ul"],
  [/desoxy/g, WITHOUT_O],
  [/(^|[-(])([OS])\((\d)\)-/g, "$1$3-$2-"],
  [/((?:^|\()\d-O-[a-z]+) (?=(?:alpha|beta)-[DL]-)/g, "$1-"],
  // (an ester by its acid, "ferulic acid beta-D-glucopyranosyl ester", "D-glucopyranuronic acid methyl ester")
  [/^(.+)ic acid ([^ ]+(?:pyran|furan)osyl) ester$/, "$2 $1ate"],
  [/^([^ ]+uron)ic acid ([a-z]+yl) ester$/, "$2 $1ate"],
  // (a group on the N of the one amino group, "N-octanoyl-2-amino-1,3,4-octadecanetriol")
  [/(^|-)N-([a-z]+oyl)-((?:(?!amino).)*-)?(\d)-amino-?(?=[\da-z,-]+ol$)/, "$1$3$4-($2amino)-"],
  // (the name of an index, its parent first: "beta-D-glucopyranose, 2-amino-2-deoxy-")
  [/^([^ ]+(?:ose|oside|ic_acid)), (.+-)$/, "$2$1"],
];
/** A word of the name begun with a capital: at the head, in brackets, after D and L and after a prefix, "L-threo-Pentulose", "1-(2-Deoxy-...". */
const CAPITAL = new RegExp(`((?:^|[([{])(?:\\d+(?:,\\d+)*-)?|[DL]-(?:(?:${oneOf(PREFIXES)})-(?:\\d-)?)?)([A-Z])(?=[a-z]{2})`, "g");
const NUCLEOSIDE_STEMS = oneOf(NUCLEOSIDES).replace(/e(?=\||$)/g, "");
/** A nucleoside with something at a place of its sugar, which another reader than the groups' has: "5'-deoxy-5'-...adenosine". */
export const PLACED_NUCLEOSIDE = new RegExp(`^\\d'-.*(?:${oneOf(NUCLEOSIDES)})$`);
/** Where a sugar's group ends within a name; before a space it is an ester's: "beta-D-glucopyranosyl benzoate". */
const GROUPS = new RegExp(`osyluron(?:ic_acid|ate)(?=\\))|osyl(?:-\\d-ulose(?=\\)))?(?! |$|-\\d-ulose\\))|osyl(?= [^ ]+ate$)|(?:os-\\d|(?:${NUCLEOSIDE_STEMS})-\\d')-yl(?! |$)`, "g");
const ARROWS = /->|\u2192/;
const DIESTER = /^([^ ]+yl) ([^ ]+yl)(?: hydrogen)?$/;
const LINK = /-\((\d)(?:->|\u2192|-)(\d)\)-/g;
/** Hands by letters for centres that the prefixes do not speak of (P-102.5.3.4): "(1S)-1,5-anhydro-1-phenyl-D-glucitol". */
const LETTERED = /^\((\d+[RS](?:,\d+[RS])*)\)-/;
/** The side of a sugar's one double bond, before the whole name (2-Carb-17.2); its place may be said. */
const SIDED = /^\((\d*)([EZ])\)-/;
const PLACES = "(\\d+(?:[,:]\\d+)*)";

const other = (s: Side): Side => (s === "R" ? "L" : "R");
export class NoSugar extends Error {}
export const fault = (said: string): never => {
  throw new NoSugar(said);
};

/** Whether the name is a group's, joined by its anomeric atom. */
const isGroup = (s: Sugar) => /yl$/.test(s.end) || ACID_GROUP.test(s.end);

/** What is at one place of the chain: its oxygen (or what is in place of it) with a group, or groups on the carbon; `free`, an OH not yet spoken for. */
type Place = { o: string; on: string; free: boolean; bare: boolean; groups: string[]; held?: string; /** In place of its hydrogen, "2-C-methyl". */ c?: string; /** The class of its letter in a line (letters.ts), 1 for R and 2 for S, 5 for E and 6 for Z of the double bond to the next place. */ letter?: number };
type Ended = { carbonyl: number; acids: readonly number[]; lactone: number };
type Sugar = Ended & { text: string; front: string; chain: number; hands: (Side | null)[]; reference: number; anomer: string; ring: string; end: string; deoxy: readonly number[]; amine: boolean; kept: boolean; six?: boolean; en: number; anhydro: readonly number[]; /** A second carbonyl group, in the ring: "hexopyranos-3-ulose" (P-102.5.2.4). */ oxo?: number };

/** The sugar's own word at the end of `text`, or null. */
function parent(text: string): Sugar | null {
  const sided = (hand: string, prefix: string) => [...PREFIXES[prefix]].map((s) => (hand === "D" ? s : other(s as Side)) as Side);
  // (the alditol with a ring of six, a double bond at 1 and no OH at 2, 2-Carb-17.2)
  const glycal = GLYCAL.exec(text);
  if (glycal) {
    const s = parent(`${text.slice(0, -2)}itol`)!;
    return { ...s, text, hands: s.hands.map((h, i) => (i === 2 ? null : h)), deoxy: [...s.deoxy, 2], en: 1, anhydro: [1, 5] };
  }
  const keto = KETO.exec(text);
  if (keto) {
    const s = parent(`${keto[1]}${keto[2] === "yl" ? "yl" : `${keto[2] ?? ""}${keto[4]}`}`);
    return s && s.ring && +keto[3] > s.carbonyl && +keto[3] < s.carbonyl + SUGAR_RINGS[s.ring] ? { ...s, text, oxo: +keto[3] } : null;
  }
  const dialdo = DIALDO.exec(text);
  if (dialdo) {
    const [, stem, closes, ring, end] = dialdo;
    const s = parent(stem + (ring ? ring + end : "se"));
    return s && (!ring || (+closes === 1 + SUGAR_RINGS[ring] && +closes < s.chain)) ? { ...s, text, ring: ring ?? "none", oxo: s.chain } : null;
  }
  const two = DIKETO.exec(text);
  if (two) {
    const [, stem, at, oxo, from, closes, ring, end] = two;
    const s = parent(`${stem}-${at}-ul${ring ? `o${ring}` : ""}${end}`);
    const closed = !ring || (from === at && +closes === +at + SUGAR_RINGS[ring] && closes !== oxo);
    return s && closed && +oxo > s.carbonyl && +oxo < s.chain ? { ...s, text, oxo: +oxo } : null;
  }
  const chain2 = KETO_OPEN.exec(text);
  if (chain2) {
    const s = parent(`${chain2[1]}e`);
    const oxo = +chain2[2];
    return s && oxo > s.carbonyl && oxo < s.chain ? { ...s, text, oxo } : null;
  }
  const triose = TRIOSE.exec(text);
  const k = triose ? null : KEPT.exec(text);
  const m = triose || k ? null : MADE.exec(text);
  const found = triose ?? k ?? m;
  if (!found) return null;
  const front = text.slice(0, found.index + (/^[- ]/.test(found[0]) ? 1 : 0));
  const hands: (Side | null)[] = [];
  if (triose) return { text, front, chain: 3, carbonyl: 1, hands: [null, null, null, ...sided(triose[1], "glycero")].slice(1), reference: 2, anomer: "", ring: "none", end: "ose", deoxy: [], amine: false, kept: true, acids: [], lactone: 0, en: 0, anhydro: [] };
  if (k) {
    const row = KEPT_SUGARS[k[3]];
    const made = ended(k[5], row.chain, row.carbonyl);
    if (!made || (!made.carbonyl && (k[4] || row.carbonyl !== 1))) return null;
    sided(k[2], row.prefix).forEach((s, i) => (hands[row.carbonyl + 1 + i] = s));
    return { text, front, ...row, ...made, hands, reference: hands.length - 1, anomer: k[1] ?? "", ring: k[4] ?? "", end: k[5], deoxy: row.deoxy ?? [], amine: /^osamin/.test(k[5]), kept: true, six: SIX_IN_CHAINS.includes(k[3]), en: 0, anhydro: [] };
  }
  const [, far, anomer, near, chain, en, placed, ul, ring, end] = m!;
  // ("heptulose" without a place is the 2-ulose, as in the kept names)
  const made = ended(end, CHAINS[chain], placed ? +placed : ul ? 2 : 1);
  if (/^osamin/.test(end) || !made || (!made.carbonyl && (ring || ul || placed))) return null;
  // (the farthest group is cited first, and the nearest has four centres where there is another, P-102.5.1.1.2)
  const sets = [...(far + near).matchAll(/([DL])[- ]?([a-z]+)-/g)].reverse().map((s) => sided(s[1], s[2]));
  if (sets.slice(0, -1).some((s) => s.length !== 4)) fault(say.sugarPrefixes(text));
  return { text, front, chain: CHAINS[chain], ...made, hands: sets.flat(), reference: sets[0].length, anomer: anomer ?? "", ring: ring ?? "", end, deoxy: [], amine: false, kept: false, en: en ? +en : 0, anhydro: [] };
}

/** What the name's end makes of the chain: where its carbonyl group stays (0, none), which of its ends are acids, and the place a lactone closes at. */
function ended(end: string, chain: number, carbonyl: number): Ended | null {
  const made = (at: number, acids: readonly number[], lactone = 0) => ({ carbonyl: at, acids, lactone });
  if (end === "itol") return made(0, []);
  if (ACID_GROUP.test(end)) return /ur/.test(end) ? (carbonyl === 1 ? made(1, [chain]) : null) : carbonyl > 1 ? made(carbonyl, [1]) : null;
  if (/^ar/.test(end)) return made(0, [1, chain]);
  if (/^(?:osid)?uron/.test(end)) return carbonyl === 1 ? made(1, [chain]) : null;
  if (/^os(?:id)?on/.test(end)) return carbonyl > 1 ? made(carbonyl, [1]) : null;
  if (/^on/.test(end)) return carbonyl === 1 ? made(0, [1], +(/,(\d)/.exec(end)?.[1] ?? 0)) : null;
  return made(carbonyl, []);
}

/** So many sugars without a ring said, and each that is met in rings of six has that one only: else the readings double with every one. */
const MANY_SUGARS = 4;
const UNRINGED = new RegExp(`(?:${oneOf(KEPT_SUGARS)})os(?:yl|amin)`, "g");
let many = false;
/** What a finished line says. */
const readOf = (line: string): IdentityInput => inputOf(closedRings(line));
/** Lines, or null where there is none: what this reader has no line for, another may read. */
const some = (lines: string[]) => (lines.length ? lines : null);

/** `anion`: the name is that of a salt's anion, "D-gluconate"; `plain` reads what has no sugar in it, "4-hydroxybenzoate". */
export function sugarNamed(typed: string, of: Of, anion = false, plain: Of = of): Read | null {
  // (a name as it begins a line, "D-Glucose", "Sucrose": D, L, O and N stay as they are)
  let text = sialic(textOf(typed).as.replace(/^\(([DL])\)-/, "$1-").replace(CAPITAL, (_, before: string, c: string) => before + c.toLowerCase()).replace(/ic acid(?=$|\)?-\(\d->|\)?-\(\d\u2192)|(?<=osyluron)ic acid(?=\))/g, "ic_acid").replace(new RegExp(`-?(?:([DL])-)?${GLUCITOL}$`), (_, hand: string | undefined, at: number) => `${at ? "-" : ""}${hand ?? "D"}-glucitol`));
  text = esterGroups(IN_USE.reduce((t, [as, is]) => t.replace(as, is as string), text));
  many = (text.match(UNRINGED) ?? []).length >= MANY_SUGARS;
  try {
    const meso = text.startsWith("meso-") ? text.slice(5) : null;
    const lines = meso === null ? whole(inOrder(text), of, anion) ?? eitherHand(text, of, anion) ?? within(text, plain, of) : symmetric(meso, of);
    return lines && { ways: lines.map(readOf) };
  } catch (e) {
    if (e instanceof NoSugar) return { stopped: { said: e.message, at: 0, to: typed.length } };
    throw e;
  }
}

/** The kept name of the nine-carbon amino acid and of its group (2-Carb-14.2), as the name made by the rule. */
export const sialic = (text: string) => text.replace(NEURAMINIC, (_, at: string | undefined, anomer: string | undefined, end: string) =>
  `${at ?? ""}${NEURAMINIC_NAME[0]}${anomer ?? ""}${NEURAMINIC_NAME[1]}${NEURAMINIC_ENDS[end === "yl" ? "group" : anomer ? "ring" : "open"]}`);

/** Groups said after D or L, put before alpha and beta where the rule has them: "beta-D-1-thiogalacto-" is "1-thio-beta-D-galacto-". */
const inOrder = (text: string) =>
  text.replace(AFTER_HAND, (_, before: string, hand: string, groups: string) => `${before}${groups}-${hand}`);

/**
 * A kept name without D or L, as both: the rules ask for the letter (P-102.3.2), and only the short symbols of a sequence may leave it out
 * (2-Carb-38.4). D is first, but for the few that are met as L (KeptSugar `found`).
 */
function eitherHand(text: string, of: Of, anion = false): string[] | null {
  const all = ARROWS.test(text) || [...text.matchAll(new RegExp(STEM.source, "g"))].length > 1 ? openHands(text) : bothHands(text);
  if (!all) return null;
  try {
    const lines = all.map((name) => whole(name, of, anion));
    return lines.every((l) => l) ? lines.flatMap((l) => l!) : null;
  } catch (e) {
    if (e instanceof NoSugar) return null;
    throw e;
  }
}

/** The name with D and with L before its kept stem, the likelier first; null where a letter stands in it. */
export function bothHands(text: string): string[] | null {
  if (/(?:^|[^A-Za-z])[DL]+-/.test(text)) return null;
  const m = STEM.exec(text);
  const made = m ? null : UNHANDED.exec(text);
  if (made) return ["D", "L"].map((hand) => `${text.slice(0, made.index)}${/[^- ]$/.test(text.slice(0, made.index)) ? "-" : ""}${hand}-${text.slice(made.index)}`);
  if (!m) return null;
  // ("2-deoxyribose" has its place said: the group is before the name, not in it)
  const inside = m[1].startsWith(WITHOUT_O) && /\d-$/.test(text.slice(0, m.index)) ? WITHOUT_O.length : 0;
  const before = text.slice(0, m.index + inside);
  return (KEPT_SUGARS[m[1]].found === "L" ? ["L", "D"] : ["D", "L"]).map((hand) => `${before}${/[^- ]$/.test(before) ? "-" : ""}${hand}-${text.slice(m.index + inside)}`);
}

/** So many sugars of a chain may be without D and L: each doubles the readings. */
const MOST_OPEN = 3;
/** A chain's sugars without D or L, each as both, all by the likelier hand first: "beta-galactopyranosyl-(1->4)-glucopyranose". */
function openHands(text: string): string[] | null {
  const open = [...text.matchAll(new RegExp(STEM.source, "g"))].filter((m) => !/[DL]-$/.test(text.slice(0, m.index)) && !m[1].startsWith(WITHOUT_O));
  if (!open.length || open.length > MOST_OPEN) return null;
  return open.reduceRight<string[]>((names, m) => (KEPT_SUGARS[m[1]].found === "L" ? ["L", "D"] : ["D", "L"]).flatMap((hand) =>
    names.map((name) => `${name.slice(0, m.index)}${/[a-z]$/.test(name.slice(0, m.index)) ? "-" : ""}${hand}-${name.slice(m.index)}`)), [text]);
}

/** An alditol or aldaric acid said to be its own mirror image (P-102.5.6.5.2, P-102.5.6.6.5.1): read only where it is. */
function symmetric(text: string, of: Of): string[] | null {
  const open = /(?:odialdo|-diulo)se$/.test(text);
  if (!open && !/(?:itol|aric_acid)$/.test(text)) return null;
  // (it is the chain that is its own mirror image: a ring is not)
  if (open) return symmetricLines(`${CHAIN_ONLY[1]}-${text}`, of);
  return symmetricLines(text, of);
}
function symmetricLines(text: string, of: Of): string[] | null {
  const mirrored = text.replace(/(^|-)([DL])(?=-)/g, (_, before: string, hand: string) => `${before}${hand === "D" ? "L" : "D"}`);
  const sides = mirrored === text ? [eitherHand(text, of)] : [whole(text, of), whole(mirrored, of)];
  const kinds = new Set(sides.flatMap((lines) => (lines ?? [""]).map((l) => l && identity(readOf(l)).text)));
  return kinds.size === 1 ? sides[0] : null;
}

/** Every line of a whole compound's name, the form first that the name is the text's word for. */
function whole(text: string, of: Of, anion = false): string[] | null {
  const ascorbic = ASCORBIC.exec(text);
  if (ascorbic) return whole(`${ascorbic[1] ?? "L"}-${ASCORBIC_NAME}`, of, anion);
  const acid = acids(text, of, anion);
  if (acid || anion) return acid;
  const two = new RegExp(`^(?:(alpha|beta|[\u03b1\u03b2ab])-)?(${oneOf(DISACCHARIDES)})$`).exec(text.toLowerCase());
  if (two) return two[1] && !DISACCHARIDES[two[2]].includes("?") ? null : whole(DISACCHARIDES[two[2]].replace("?", two[1] ? `${two[1]}-` : ""), of);
  const halo = new RegExp(`^${ACETO}(${oneOf(ACETOHALO)})-(.*os)e$`).exec(text);
  if (halo) {
    const ringed = `${halo[2].replace(new RegExp(`(?:o${COMMON_RINGS[0]})?os$`), `o${COMMON_RINGS[0]}os`)}yl ${ACETOHALO[halo[1]]}`;
    const s = parent(ringed.split(" ")[0]);
    return s && forms(s, `per-O-${SUGAR_ESTERS.acetate}-${s.front}`, of, { exo: AT_ANOMER[ACETOHALO[halo[1]]] });
  }
  // ("6-(dihydrogen phosphate)" is one word of two, and a hyphen may stand before the place)
  if (TOO_MANY_HYDROGENS.test(text)) return null;
  const acid2 = INORGANIC_ESTER.exec(text);
  const space = acid2 ? acid2[1].length : text.lastIndexOf(" ");
  const last = acid2 ? `${acid2[2] ?? ""}${acid2[3] ?? ""}${acid2[4]}` : text.slice(space + 1);
  const before = text.slice(0, Math.max(0, space));
  // (the other ester group of a phosphate at the anomeric atom, "beta-D-mannopyranosyl octyl hydrogen phosphate", P-65.6.3.3.2)
  const diester = last === PHOSPHATE ? DIESTER.exec(before) : null;
  for (const [sugar, rest] of diester ? [[diester[1], diester[2]], [diester[2], diester[1]]] : []) {
    const s = parent(sugar);
    if (s && /yl$/.test(s.end)) return some((group(rest, 1, of) ?? []).flatMap((g) => forms(s, s.front, of, { exo: `O=P(O)(O${g})O` }) ?? []));
  }
  const ester = new RegExp(`^(?:${PLACES}-)?(${oneOf(TIMES)})??(${oneOf(ESTERS)})$`).exec(last);
  // (on a glycoside it is the same as the group on that oxygen before the sugar's name)
  const glycoside = ester?.[1] ? /^([^ ]+) ([^ ]+oside)$/.exec(before) : null;
  if (ester && glycoside) return whole(`${glycoside[1]} ${ester[1]}-${ester[2] ? `${ester[2]}-` : ""}O-${ESTERS[ester[3]]}-${glycoside[2]}`, of);
  if (ester && before && !/osyl$/.test(before)) {
    const s = parent(before);
    return s && !s.acids.length && /(?:e|itol)$/.test(s.end) ? forms(s, `${s.front.replace(/([^-])$/, "$1-")}${ester[1] ? `${ester[1]}-` : ""}${ester[2] ?? ""}-O-${ESTERS[ester[3]]}`, of, {}) : null;
  }
  const at = Object.keys(AT_ANOMER).includes(last) ? AT_ANOMER[last] : null;
  const s = parent(at ? before : text);
  if (!s) return at ? null : onAglycone(text, of);
  if (s.acids.length) return null;
  if (at) return /yl$/.test(s.end) ? forms(s, s.front, of, { exo: at }) : null;
  if (/ide$/.test(s.end)) {
    const word = s.front.lastIndexOf(" ");
    const groups = word > 0 ? group(s.front.slice(0, word), 1, of) : null;
    if (groups) return some(groups.flatMap((g) => forms(s, s.front.slice(word + 1), of, { group: g }) ?? []));
    return onAglycone(text, of);
  }
  if (s.front.includes(" ") || /yl$/.test(s.end)) return null;
  return /amine$/.test(s.end) && /yl/.test(s.end) ? amines(s, of) : forms(s, s.front, of, {});
}

/** The nitrogen of a sugar's amine or amide with the groups that its "N-" says, a line for each way, and the prefixes that are left. */
function nitrogen(front: string, of: Of): { lines: string[]; rest: string } | null {
  const parts = split(front.replace(/-$/, "").replace(/^N,N-/, "N-N,N-"));
  const own = parts.filter((p) => /^N-/.test(p));
  // (another nitrogen in the name may be meant)
  if (!own.length || parts.some((p) => /amino$/.test(p))) return { lines: ["N"], rest: front };
  const lines = own.reduce<string[] | null>((made, p) => {
    const [, two, word] = /^N-(N,N-di)?(.+)$/.exec(p)!;
    const ways = group(word, 1, of);
    return made && ways && made.flatMap((n) => ways.map((l) => `${n}${branch(l)}${two ? branch(l) : ""}`));
  }, ["N"]);
  return lines && { lines, rest: parts.filter((p) => !own.includes(p)).join("-") };
}

/** A glycosylamine, with the groups that its "N-" says: "N-phenyl-beta-D-glucopyranosylamine" (P-102.5.6.2). */
function amines(s: Sugar, of: Of): string[] | null {
  const n = nitrogen(s.front, of);
  return n && some(n.lines.flatMap((exo) => forms(s, n.rest, of, { exo }) ?? []));
}

/**
 * A sugar's acid, or its ester, salt's anion, amide or lactone. What stands before the name is its glycoside's group where the name is a
 * glycoside's, and the ester's group where it is not; both where the glycoside is in brackets, "ethyl (methyl ...pyranosid)uronate" (P-102.5.6.6.4.3).
 */
function acids(text: string, of: Of, anion: boolean): string[] | null {
  // (the ester's group is the first word; the glycoside's own, and those of a row, stand in the brackets)
  const alone = /^(\(.+osid\))((?:ur)?on(?:ate|amide))$/.exec(text);
  const inside = alone && unwrapped(alone[1]);
  const held = inside && inside !== alone[1] ? [text, "", inside, alone[2]] : /^(.+?) \((.+osid)\)((?:ur)?on(?:ate|amide))$/.exec(text);
  const s = parent(held ? held[2] + held[3] : text);
  if (!s || !(s.acids.length || s.lactone) || ACID_GROUP.test(s.end)) return null;
  const word = s.front.lastIndexOf(" ");
  const before = s.front.slice(0, Math.max(0, word));
  const glycoside = /^(?:osid|uronide)/.test(s.end);
  const salted = /ate$/.test(s.end);
  const said = held ? held[1] : glycoside ? "" : before;
  if (salted ? !said !== anion : said || anion) return null;
  if (glycoside ? !before : held) return null;
  const ester = s.acids.length === 2 && said ? /^(?:di|bis)(.+)$/.exec(said)?.[1] : said;
  const n = /amide$/.test(s.end) ? nitrogen(s.front.slice(word + 1), of) : { lines: ["O"], rest: s.front.slice(word + 1) };
  if (!n) return null;
  const acyls = anion ? ["[O-]"] : ester ? group(ester, 1, of)?.map((l) => `O${branch(l)}`) : salted ? null : n.lines;
  const aglycones = glycoside ? group(before, 1, of) : [undefined];
  if (!acyls || !aglycones) return null;
  return some(aglycones.flatMap((g) => acyls.flatMap((acyl) => forms(s, n.rest, of, { acyl, ...(g === undefined ? {} : { group: g }) }) ?? [])));
}

/** The ester's word of an acid that is a group in a row, one word with it: "(methyl beta-D-glucopyranosyluronate)-(1->4)-" (2-Carb-22.2, 2-Carb-37.2). */
function esterGroups(text: string): string {
  let made = text;
  for (const m of text.matchAll(/osyl(?:ur)?onate\)(?=-\(\d(?:->|\u2192)\d\))/g)) {
    let depth = 1;
    for (let i = m.index - 1; i >= 0 && depth; i--) {
      depth += made[i] === ")" ? 1 : made[i] === "(" ? -1 : 0;
      if (made[i] === " " && depth === 1) made = `${made.slice(0, i)}_${made.slice(i + 1)}`;
    }
  }
  return made;
}

/** A row whose last sugar is an acid in brackets, with these opened, "(...)-(1->4)-(methyl ...osyluronate)" (2-Carb-37.2), and the group of that acid's ester. */
function opened(text: string): { text: string; ester: string } {
  const plain = unwrapped(text);
  let from = 0;
  if (plain.endsWith(")")) {
    let depth = 0;
    for (from = plain.length; from > 0;) {
      from--;
      depth += plain[from] === ")" ? 1 : plain[from] === "(" ? -1 : 0;
      if (!depth) break;
    }
    if (!plain.slice(0, from).endsWith(")-")) return { text: plain, ester: "" };
  }
  const own = from ? plain.slice(from + 1, -1) : plain;
  const word = /^([^_]+)_(.+onate)$/.exec(own);
  // (a branch's brackets hold its bond too, 2-Carb-37.3: around a sugar alone within a row they say a branch or nothing, and only an acid's two words ask for them)
  if (from && !word && !own.endsWith("ic_acid") && ARROWS.test(plain.slice(0, from))) fault(say.sugarBranch(text));
  return { text: plain.slice(0, from) + (word ? word[2] : own), ester: word ? word[1] : "" };
}

/** A text without the brackets that hold all of it. */
function unwrapped(text: string): string {
  let depth = 0;
  const closed = [...text].findIndex((c) => (depth += c === "(" ? 1 : c === ")" ? -1 : 0) === 0);
  return text.startsWith("(") && closed === text.length - 1 ? text.slice(1, -1) : text;
}

/** A nucleobase as a group, "adenin-9-yl": its word is read with a stand-in at the place. */
const BASE_GROUP = new RegExp(`^(${oneOf(Object.fromEntries(BASES.map((b) => [b.word.replace("(e)", ""), b])))})-(\\d)-yl$`);
/** The lines of what a stand-in is on, from the atom that holds it. */
const fromHolder = (ways: readonly IdentityInput[], holder: Holder) => some(ways.map((w) => ownRings(lineFrom(w, w.atoms.findIndex((a) => a.el === holder.el)).replace(`[${holder.el}H${holder.h}]`, ""))));

/** A group's line from the atom that is joined, `bonds` of it free: a sugar without its OH, or any other by the names' reader. */
export function group(text: string, bonds: 1 | 2, of: Of): string[] | null {
  const plain = unwrapped(text);
  const row = opened(text);
  const s = bonds === 1 ? parent(row.text) : null;
  if (s && isGroup(s)) {
    const acyls = row.ester ? group(row.ester, 1, of)?.map((l) => `O${branch(l)}`) : /amide$/.test(s.end) ? ["N"] : null;
    return row.ester && !acyls ? null : acyls ? some(acyls.flatMap((acyl) => forms(s, s.front, of, { exo: "", acyl }) ?? [])) : forms(s, s.front, of, { exo: "" });
  }
  const base = bonds === 1 ? BASE_GROUP.exec(plain) : null;
  if (base) {
    const word = BASES.some((b) => b.word === `${base[1]}(e)`) ? `${base[1]}e` : base[1];
    const held = of(`${base[2]}-${HOLDERS[1].group}${word}`);
    return held && "ways" in held ? fromHolder(held.ways, HOLDERS[1]) : null;
  }
  const read = of(`(${plain})${HOLDER.word}`);
  if (!read || "stopped" in read) return null;
  const lines = read.ways.flatMap((w) => {
    const line = lineFrom(w, w.atoms.findIndex((a) => a.el === HOLDER.el));
    const cut = new RegExp(`^\\[${HOLDER.el}H${4 - bonds}\\]${bonds === 2 ? "=" : "(?![=#])"}`).exec(line);
    return cut ? [ownRings(line.slice(cut[0].length))] : [];
  });
  return lines.length ? lines : null;
}

const TWO_WORDS = new RegExp(`(?:beta-)?(?:D-)?(${oneOf(TWO_IN_GLYCOSIDES)})(?=ide$)`);
/** The places, how often, the letter of the atom, and a sugar's word, "...oside"; or, in the second, what else is on the oxygens: an ether, an acid's ester, a uronic acid's glycoside. */
const AT_PLACES = `^(.+?)[ -](\\d+'*(?:,\\d+'*)*)-(?:(${oneOf(HOW_OFTEN)})-?)?(?:([OC])-)?`;
const ON_AGLYCONE = new RegExp(`${AT_PLACES}([^ ]+os)ide(\\)?)$`);
const ON_OXYGENS = new RegExp(`${AT_PLACES}(?:([^ ]+yl) ${ETHER}|([^ ]+)(${oneOf(URONIDES)})|\\(?((?:mono|di)?hydrogen )?([^ ]+)ate\\)?)$`);

/** The lines of what an acid leaves on an oxygen, "sulfate", "gallate": the acid without its one OH, or without one of an inorganic acid's. */
function acidsGroup(stem: string, times: string | undefined, of: Of, kept = false): string[] | null {
  const own = ALCOHOLS_ACIDS[`${stem}ate`];
  const acid = of(own ?? `${stem}${ACID_OF}`);
  // ("3-nitrobenzoate" leaves the place of the nitro group unsaid, or that of the ester)
  if (!acid || "stopped" in acid || (!own && acid.ways.length > 1)) return null;
  // ("3,5-dichloroacetate" does not say of what there are two)
  if (!own && times && times in HOW_MANY) {
    const both = of(`${times}${stem}${ACID_OF}`);
    if (both && !("stopped" in both)) return null;
  }
  const lines = acid.ways.flatMap((w) => {
    const oh = w.atoms.flatMap((a, i) => (a.el === "O" && a.hs === 1 && !a.charge && w.bonds.some((b) => (b.a === i || b.b === i) && w.bonds.some((c) => c !== b && c.order === 2 && [c.a, c.b].includes(b.a === i ? b.b : b.a) && w.atoms[w.atoms[c.a].el === "O" ? c.a : c.b].el === "O")) ? [i] : []));
    // (a hydrogen said to stay is one of an acid with two or more)
    return oh.length > (kept ? 1 : 0) && (own || oh.length === 1) ? [ownRings(lineFrom(w, oh[0]).replace(/^O/, ""))] : [];
  });
  return some(lines);
}

/** What stands after a compound's name and the places of its oxygens: the name, the places, how often, the letter, and the lines of one group; null for any other text. */
function atPlaces(text: string, of: Of): { name: string; places: string; times?: string; link?: string; lines: string[] | null } | null {
  const sugar = ON_AGLYCONE.exec(text);
  if (sugar) {
    const [, name, places, times, link, own, closed] = sugar;
    // (the whole sugar may be in brackets)
    const word = unwrapped(`${own}ide${closed}`).replace(TWO_WORDS, (_, w: string) => TWO_IN_GLYCOSIDES[w]);
    return { name, places, times, link, lines: glycosyl(word.replace(/ide$/, "yl"), of) };
  }
  const m = ON_OXYGENS.exec(text);
  if (!m || m[4] === "C" || TOO_MANY_HYDROGENS.test(text)) return null;
  const [, name, places, times, link, ether, acid, uronide, kept, stem] = m;
  return { name, places, times, link, lines: ether ? group(ether, 1, of) : uronide ? glycosyl(`${acid}${URONIDES[uronide]}`, of) : acidsGroup(stem, times, of, !!kept) };
}

/** "Quercetin 3-sulfate", "quercetin 3,7-dimethyl ether", "kaempferol 3-glucoside 7-sulfate": a compound's own name with groups on its oxygens, where no other way reads it. */
export function groupsAfterName(typed: string, of: Of, whole: Of): Read | null {
  const text = textOf(typed).as.replace(/^((?:\([^()]*\)-)*)([A-Z])(?=[a-z]{2})/, (_, before: string, c: string) => before + c.toLowerCase()).replace(/(sul)ph(?=ate)/g, "$1f");
  const lines = ON_OXYGENS.test(text) ? quietly(() => onAglycone(text, (word) => {
    const read = of(word);
    // (a steroid's kept name has the place before the oxygen: "3-O-")
    const placed = word.replace(/^O(\d+)-/, "$1-O-");
    return (!read || "stopped" in read) && placed !== word ? whole(placed) : read;
  })) : null;
  return lines && { ways: lines.map(readOf) };
}

/**
 * A glycoside of a compound that has a name of its own, by the place of the OH (or, after "C-", of the carbon) each sugar is on: "quercetin
 * 3-O-beta-D-glucoside", "quercetin 3-glucoside", "3,7-di-O-", "8-C-". The name is read with stand-ins for the sugars, which are then put there.
 */
function onAglycone(text: string, of: Of, holders: readonly Holder[] = HOLDERS): string[] | null {
  const said = atPlaces(text, of);
  const [holder, ...others] = holders;
  if (!said?.lines || !holder) return null;
  const { name, times, link, lines } = said;
  const places = said.places.split(",");
  // (one group more may be said after the first: "3-O-...oside 7-O-...oside")
  if (places.length !== (times ? HOW_OFTEN[times] : 1) || new Set(places).size !== places.length) return null;
  // (a hand by letter stands before the whole, and a sign right before the compound's own word)
  const [, hand, rest] = /^((?:\([^()]*[RSEZ]\)-)?)(.*)$/.exec(name)!;
  const standing = `${hand}${places.map((p) => `${link === "C" ? "" : "O"}${p}`).join(",")}-${Object.keys(TIMES).find((w) => TIMES[w] === places.length) ?? ""}${holder.group}${/^(?:[(\d]|O\d)/.test(rest) ? "-" : ""}${rest}`;
  const more = others.length ? onAglycone(standing, of, others) : null;
  const read = more ? { ways: more.map(readOf) } : of(standing);
  if (!read || "stopped" in read) return null;
  const leaf = `[${holder.el}H3]`;
  // (a word right after the stand-in's can take it as a part of its own, "...methyl", "...oxy": then it is not on the oxygen of its place)
  const near = (w: IdentityInput, i: number) => w.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  const onPlace = (w: IdentityInput) => link === "C" || w.atoms.every((a, i) => a.el !== holder.el || near(w, i).every((o) => w.atoms[o].el === "O" && near(w, o).every((x) => x === i || w.atoms[x].el !== "O")));
  const found = read.ways.filter(onPlace).map((w) => lineFrom(w, w.atoms.findIndex((a) => HOLDERS.every((h) => a.el !== h.el)))).filter((l) => l.split(leaf).length === places.length + 1);
  return found.length ? found.flatMap((w) => lines.map((l) => w.split(leaf).join(l))) : null;
}

/**
 * Sugars' groups within another compound's name (P-102.6.1), "4-(beta-D-glucopyranosyloxy)benzoic acid": the name is read with a stand-in for
 * a group, a leaf that no such name has, and the group is put where the stand-in is, as often as the name has it ("1,4-bis(...)"). Another
 * group in the same name has the next stand-in.
 */
function within(text: string, plain: Of, of: Of, holders: readonly Holder[] = HOLDERS, after = 0, known = new Map<string, string[] | null>()): string[] | null {
  const [holder, ...others] = holders;
  let why: NoSugar | null = null;
  for (const m of text.matchAll(GROUPS)) {
    const end = m.index + m[0].length;
    // (the groups are taken from the left, each set once)
    if (end <= after) continue;
    let open = end;
    for (let depth = 0; open > 0 && (depth || text[open - 1] !== "("); open--) depth += text[open - 1] === ")" ? 1 : text[open - 1] === "(" ? -1 : 0;
    // (the group begins at its bracket, or after the place it stands at)
    const inner = text.slice(open, end);
    for (const from of [0, ...[...inner.matchAll(/(?:^|-)\d+-(?:[OC]-)?/g)].flatMap((x) => [x.index + x[0].replace(/[OC]-/, "").length, x.index + x[0].length])]) {
      const said = inner.slice(from);
      const lines = known.get(said) ?? (known.has(said) ? null : quietly(() => glycosyl(said, of), (e) => (why = why ?? e)));
      known.set(said, lines);
      const rest = `${text.slice(0, open + from)}${holder.group}${text.slice(end)}`;
      const more = lines && others.length ? quietly(() => within(rest, plain, of, others, open + from + holder.group.length, known)) : null;
      // (an arrow left is a link between sugars that no stand-in has taken: no other name has one)
      const read = lines && (more ? { ways: more.map(readOf) } : ARROWS.test(rest) ? null : plain(rest.replace("ic_acid", "ic acid")));
      if (!lines || !read || "stopped" in read) continue;
      const leaf = `[${holder.el}H${holder.h}]`;
      const ways = read.ways.map((w) => lineFrom(w, w.atoms.findIndex((a) => HOLDERS.every((h) => a.el !== h.el)))).filter((l) => l.includes(leaf));
      const ringsOfFive = PENTOSE_OF_NUCLEOSIDES.test(said) && read.ways.every((w) => onBase(w, w.atoms.findIndex((a) => a.el === holder.el))) ? glycosyl(said.replace(PENTOSE_OF_NUCLEOSIDES, "$1ofuranosyl"), of) ?? [] : [];
      if (ways.length) return [...ringsOfFive, ...lines].flatMap((l) => ways.map((w) => w.split(leaf).join(l)));
    }
  }
  if (why) throw why as NoSugar;
  return null;
}

/** Whether the atom `at` stands on a nitrogen of a ring beside a double bond, as in the bases and the azoles. */
function onBase(m: IdentityInput, at: number): boolean {
  const near = (x: number) => m.bonds.flatMap((b) => (b.a === x ? [b.b] : b.b === x ? [b.a] : []));
  const n = near(at)[0];
  const beside = near(n).filter((x) => x !== at);
  const double = (x: number) => m.bonds.some((b) => b.order === 2 && (b.a === x || b.b === x));
  const seen = new Set([beside[0]]);
  for (const x of seen) for (const y of near(x)) if (y !== n) seen.add(y);
  return m.atoms[n].el === "N" && beside.length === 2 && beside.every(double) && seen.has(beside[1]);
}

/** What is made, or null where its parts are no sugar: the text may be parted elsewhere. `told` is what was wrong. */
function quietly<T>(make: () => T, told: (e: NoSugar) => void = () => {}): T | null {
  try {
    return make();
  } catch (e) {
    if (!(e instanceof NoSugar)) throw e;
    told(e);
    return null;
  }
}

/** A group by another carbon than the anomeric one, whose OH "deoxy" has taken: "1-deoxy-D-fructos-1-yl", "5'-deoxyadenosin-5'-yl". */
const BY_CARBON = new RegExp(`^(.*(?:os|${NUCLEOSIDE_STEMS}))-(\\d)('?)-yl$`);
/** Its lines from that carbon: the sugar or the nucleoside is read with a stand-in there (2-Carb-31.2). */
function byCarbon(text: string, of: Of): string[] | null {
  const m = BY_CARBON.exec(text);
  const before = m && new RegExp(`(?:^|[-,(])${m[2]}${m[3]}(?:,\\d'?)*-(?:${oneOf(TIMES)})?${WITHOUT_O}|(?:^|-)\\d'?(?:,\\d'?)*,${m[2]}${m[3]}(?:,\\d'?)*-(?:${oneOf(TIMES)})${WITHOUT_O}`).test(m[1]);
  if (!m || !before) return null;
  const holder = HOLDERS[1];
  const name = `${m[2]}${m[3]}-${holder.group}-${m[1]}e`;
  const read = m[3] ? of(name) : null;
  const lines = m[3] ? (read && "ways" in read ? read.ways : []) : (whole(name, of) ?? eitherHand(name, of) ?? []).map(readOf);
  return fromHolder(lines, holder);
}

/** The lines of a sugar's group from its anomeric atom; without D or L, as both. */
function glycosyl(text: string, of: Of): string[] | null {
  const carbon = byCarbon(text, of);
  if (carbon) return carbon;
  const lines = [text, ...(bothHands(text) ?? [])].flatMap((name) => {
    const s = parent(name);
    return s && isGroup(s) && !s.front.includes(" ") ? (forms(s, s.front, of, { exo: "" }) ?? []) : [];
  });
  return lines.length ? lines : null;
}

/** What is at the anomeric atom, or its oxygen's group; what an acid's C=O holds. */
type Made = { /** A line that ends with the atom on the anomeric one. */ exo?: string; /** A line that begins with it, `exo` being empty. */ leaf?: string; group?: string; acyl?: string };

/** The link that ends the main row of what stands before a sugar, the last outside brackets: what is before it is the next sugar's, prefixes too (P-102.7.2). */
function lastLink(front: string): RegExpExecArray | undefined {
  const depth = (at: number) => [...front.slice(0, at)].reduce((n, c) => n + (c === "(" ? 1 : c === ")" ? -1 : 0), 0);
  return [...`${front}-`.matchAll(LINK)].filter((l) => !depth(l.index)).pop();
}

/** A group in place of the anomeric OH that "deoxy" has taken, and the prefixes without the two: "1-(adenin-9-yl)-1-deoxy-beta-D-ribofuranose". */
function inPlaceOfAnomer(s: Sugar, front: string): { word: string; rest: string } | null {
  if (!s.carbonyl || !(s.ring || s.anomer)) return null;
  const at = String(s.carbonyl);
  const link = lastLink(front);
  const own = link ? link.index + link[0].length : 0;
  const parts = split(front.slice(own).replace(/-$/, ""));
  const freed = new RegExp(`^(\\d(?:,\\d)*)-(?:${oneOf(TIMES)})?${WITHOUT_O}$`);
  const mine = parts.filter((p) => p.startsWith(`${at}-`) && !/^\d-[OCNS]-/.test(p) && !freed.test(p) && !(p.slice(2) in IN_PLACE_OF_O));
  if (mine.length !== 1 || !parts.some((p) => freed.exec(p)?.[1].split(",").includes(at))) return null;
  const left = parts.filter((p) => p !== mine[0]).flatMap((p) => {
    const places = freed.exec(p)?.[1].split(",").filter((i) => i !== at);
    return !places ? [p] : places.length ? [`${places.join(",")}-${WITHOUT_O}`] : [];
  });
  return { word: mine[0].slice(2), rest: front.slice(0, own) + left.join("-") };
}

/** The lines of a sugar in each form its name can be of: as it says; else the rings of six and of five (P-102.3.4), then the chain, which has a name of its own. */
function forms(s: Sugar, front: string, of: Of, made: Made): string[] | null {
  const instead = made.exo === undefined && made.group === undefined ? inPlaceOfAnomer(s, front) : null;
  if (instead) return some((group(instead.word, 1, of) ?? []).flatMap((leaf) => forms(s, instead.rest, of, { ...made, exo: "", leaf }) ?? []));
  const closed = made.exo !== undefined || made.group !== undefined || !!s.anomer;
  const open = new RegExp(`(?:^|-)(?:${CHAIN_ONLY.join("|")})-(?=$|[^(])`).exec(front);
  const rest = open ? `${front.slice(0, open.index)}${open.index ? "-" : ""}${front.slice(open.index + open[0].length)}` : front;
  if (open && (closed || s.ring)) fault(say.sugarOpen(s.text));
  if (!s.carbonyl && (open || s.anomer)) return null;
  const rings = !s.carbonyl ? ["none"] : s.ring ? [s.ring] : open ? ["none"] : closed ? (many && s.six ? COMMON_RINGS.slice(0, 1) : COMMON_RINGS) : s.en || s.oxo || DEHYDRO.test(rest) ? ["none", ...COMMON_RINGS] : [...COMMON_RINGS, "none"];
  const lines: string[] = [];
  let why: NoSugar | null = null;
  for (const ring of rings) {
    try {
      const places = placed(s, rest, ring === "none" ? null : SUGAR_RINGS[ring], of, made);
      if (!places) return null;
      lines.push(...places.map((p) => line(s, p, ring === "none" ? null : SUGAR_RINGS[ring], made)));
    } catch (e) {
      if (!(e instanceof NoSugar)) throw e;
      why = why ?? e;
    }
  }
  if (!lines.length && why) throw why;
  return lines;
}

/** The chain's places with all the prefixes on them, one for each way a group can be read; null where a prefix is no group. */
function placed(s: Sugar, front: string, size: number | null, of: Of, made: Made): Place[][] | null {
  const { chain, carbonyl } = s;
  const start = Array.from({ length: chain + 1 }, (): Place => ({ o: "O", on: "", free: true, bare: false, groups: [] }));
  // (a glycoside, a halide and a glycosyl group have used the anomeric OH up)
  const used = made.exo !== undefined || made.group !== undefined;
  if (size === null || used) start[carbonyl].free = false;
  const closes = size === null ? 0 : carbonyl + size;
  if (closes > chain || s.acids.includes(closes) || s.deoxy.includes(closes)) fault(say.sugarRing(s.text));
  if (closes) start[closes].free = false;
  const bare = (p: Place) => ((p.bare = true), (p.free = false));
  for (const i of s.deoxy) bare(start[i]);
  for (const i of s.acids) start[i].free = false;
  if (s.en >= chain) fault(say.noPlace(String(s.en), s.text));
  if (s.lactone) {
    const ring = ownRing();
    onOxygen(s, start, s.lactone, ring);
    start[1].held = `${ring}(=O)`;
  }
  if (s.amine) {
    bare(start[2]);
    start[2].groups.push("N");
  }
  let ways: Place[][] = [start];
  const each = (lines: readonly string[], put: (w: Place[], line: string) => void) => {
    ways = ways.flatMap((w) => lines.map((l) => {
      const copy = w.map((p) => ({ ...p, groups: [...p.groups] }));
      put(copy, l);
      return copy;
    }));
  };
  if (s.oxo) for (const w of ways) {
    if (!w[s.oxo].free) fault(say.noPlace(String(s.oxo), s.text));
    bare(w[s.oxo]);
    w[s.oxo].held = "(=O)";
  }
  let text = front.replace(/-$/, "");
  // (the letters of this sugar stand right before its own groups: before a link they are those of the sugar that is linked)
  let said: string[] = [];
  const letters = () => {
    const side = s.en ? SIDED.exec(text) : null;
    if (side) {
      if (side[1] && +side[1] !== s.en) fault(say.notACentre(side[2], side[1]));
      text = text.slice(side[0].length);
      start[s.en].letter = side[2] === "E" ? 5 : 6;
    }
    const m = LETTERED.exec(text);
    if (m) said = m[1].split(",");
    if (m) text = text.slice(m[0].length);
    return !!m;
  };
  const items: RegExpExecArray[] = [];
  const joined = (donor: string, from: string, to: string): boolean => {
    const own = parent(opened(donor).text);
    const lines = own && own.carbonyl === +from ? group(donor, 1, of) : null;
    if (lines) each(lines, (w, l) => onOxygen(s, w, +to, l));
    return !!lines;
  };
  // (the main row's link is the last outside brackets; after it, the branches in theirs, P-102.7.2)
  const depth = (at: number) => [...text.slice(0, at)].reduce((n, c) => n + (c === "(" ? 1 : c === ")" ? -1 : 0), 0);
  const link = lastLink(text);
  if (link) {
    if (!joined(text.slice(0, link.index), link[1], link[2])) return null;
    text = text.slice(link.index + link[0].length);
  }
  while (!letters() && text.startsWith("(")) {
    let end = 1;
    while (end < text.length && depth(end)) end++;
    const row = [...`${text.slice(1, end - 1)}-`.matchAll(LINK)].pop();
    if (!row || row.index + row[0].length !== end - 1 || !joined(text.slice(1, 1 + row.index), row[1], row[2])) return null;
    text = text.slice(end).replace(/^-/, "");
  }
  const item = new RegExp(`^(?:${PLACES}-)?(?:(${oneOf(TIMES)}|per)(?=[-(]|[a-z]))?-?(?:([ONCS])-)?(.+)$`);
  for (const part of text ? split(text) : []) {
    const m = item.exec(part);
    if (!m) return null;
    // ("tri" of trityl and the like is no number)
    const places = m[1] ? m[1].split(/[,:]/).length : 0;
    const number = m[2] === "per" ? 0 : TIMES[m[2]] ?? 1;
    const fits = !m[2] || !places || places === number || places === 2 * number;
    items.push(fits ? m : ([m[0], m[1], undefined, m[3], `${m[2]}${m[4]}`] as unknown as RegExpExecArray));
  }
  for (const [, at, , letter, word] of items) if (word === WITHOUT_O && !letter) for (const i of at?.split(/[,:]/) ?? []) {
    if (!start[+i] || !ways[0][+i].free || +i === carbonyl) fault(say.noPlace(i, s.text));
    for (const w of ways) bare(w[+i]);
  }
  for (const [, at, times, letter, word] of items) if (word === WITHOUT_2H && !letter) {
    const spots = at?.split(/[,:]/).map(Number) ?? [];
    // (at two places side by side it may be a double bond: 2-Carb-17.3)
    if (spots.length !== (TIMES[times ?? ""] ?? 1) || spots.some((i) => spots.includes(i + 1))) fault(say.sugarPlaces(word, s.text));
    for (const i of spots) for (const w of ways) {
      if (!w[i]?.free || i <= 1 || i >= chain || i === carbonyl) fault(say.noPlace(String(i), s.text));
      bare(w[i]);
      w[i].held = "(=O)";
    }
  }
  /** Two OH groups less water (P-102.5.6.7.1): the oxygen stays on the first, or on the anomeric atom of a ring. */
  const bridged = (pair: readonly number[]) => {
    const [a, b] = pair[1] === carbonyl ? [pair[1], pair[0]] : pair;
    const ring = ownRing();
    for (const w of ways) {
      if (a === b || !w[b]?.free || !b) unplaced(s, w[b], `O${b}`);
      onOxygen(s, w, a, ring);
      w[b].free = false;
      w[b].held = ring;
    }
  };
  if (s.anhydro.length) bridged(s.anhydro);
  for (const [, at, times, letter, word] of items) if (word === ANHYDRO && !letter) {
    const spots = at?.split(/[,:]/).map(Number) ?? [];
    if (spots.length !== 2 * (TIMES[times ?? ""] ?? 1)) fault(say.sugarPlaces(word, s.text));
    for (let i = 0; i < spots.length; i += 2) bridged(spots.slice(i, i + 2));
  }
  // (an "N-" speaks of the nitrogen that another prefix may bring, an "S-" of the sulfur that "thio" puts in place of oxygen)
  const turn = ([, , , letter, word]: RegExpExecArray) => (letter === "N" ? 2 : IN_PLACE_OF_O[word] && !letter ? 0 : 1);
  for (const [, at, times, letter, word] of [0, 1, 2].flatMap((n) => items.filter((m) => turn(m) === n))) {
    if ((word === WITHOUT_O || word === ANHYDRO || word === WITHOUT_2H) && !letter) continue;
    const spots = at?.split(/[,:]/).map(Number) ?? [];
    const number = times === "per" ? 0 : TIMES[times ?? ""] ?? 1;
    const element = IN_PLACE_OF_O[word];
    if (element && !letter) {
      // ("thiogalactoside": the one oxygen that a glycoside is named for)
      for (const i of spots.length || !/(?:ide|yl)$/.test(s.end) ? spots : [carbonyl]) for (const w of ways) {
        if (!w[i] || w[i].bare || w[i].o !== "O" || !(w[i].free || i === closes || (i === carbonyl && made.group !== undefined))) unplaced(s, w[i], String(i));
        w[i].o = element;
      }
      if (!spots.length && !/(?:ide|yl)$/.test(s.end)) return null;
      continue;
    }
    if (letter === "N") {
      const n = ways[0].findIndex((p) => p.groups.length === 1 && /^N(?:%\(?\d+\)?)?$/.test(p.groups[0]));
      const lines = n < 0 || at || times ? null : group(word, 1, of);
      if (!lines) return null;
      each(lines, (w, l) => (w[n].groups[0] += branch(l)));
      continue;
    }
    if (letter === "S" && (!spots.length || spots.some((i) => ways.some((w) => w[i]?.o !== IN_PLACE_OF_O.thio)))) return null;
    if (letter === "O" || letter === "S") {
      const free = ways[0].flatMap((p, i) => (i && p.free ? [i] : []));
      const on = spots.length ? spots : free;
      if (!spots.length && times && number && number !== free.length) fault(say.sugarPlaces(word, s.text));
      if (!spots.length && !times) return null;
      if (spots.length && on.length === 2 * number) {
        const lines = group(word, 2, of);
        if (!lines) return null;
        for (let i = 0; i < on.length; i += 2) {
          const ring = ownRing();
          each(lines, (w, l) => {
            onOxygen(s, w, on[i], l.replace(/^(\[[^\]]*\]|[A-Z])/, `$1${ring}`));
            onOxygen(s, w, on[i + 1], ring);
          });
        }
        continue;
      }
      if (spots.length && on.length !== number) fault(say.sugarPlaces(word, s.text));
      const lines = group(word, 1, of);
      if (!lines) return null;
      each(lines, (w, l) => on.forEach((i) => onOxygen(s, w, i, l)));
      continue;
    }
    // (the nitrogen between two places that "deoxy" has freed: "1,5-dideoxy-1,5-imino-D-glucitol")
    if (word === BRIDGING_N && !letter && spots.length === 2 * number) {
      for (let i = 0; i < spots.length; i += 2) {
        const ring = ownRing();
        for (const w of ways) [spots[i], spots[i + 1]].forEach((k, n) => (w[k]?.bare && !w[k].groups.length ? w[k].groups.push(n ? ring : `N${ring}`) : fault(say.sugarDeoxy(word, String(k), s.text))));
      }
      continue;
    }
    if (!spots.length || spots.length !== number) return null;
    // (on carbon: in place of a hydrogen, P-102.5.3.4; without the letter only where no OH can be meant, at the end of an alditol's ring)
    const end = (i: number) => i === 1 && !carbonyl && !s.acids.length && !ways[0][1].free && !ways[0][1].bare;
    if (letter === "C" || (!parent(word) && spots.every(end))) {
      const lines = group(word, 1, of);
      if (!lines) return null;
      each(lines, (w, l) => spots.forEach((i) => {
        if (!w[i] || !i || i === carbonyl || w[i].c || w[i].bare || (i === closes && i === chain) || s.acids.includes(i)) unplaced(s, w[i], String(i));
        w[i].c = l;
      }));
      continue;
    }
    const lines = group(word, 1, of);
    if (!lines) return null;
    // (a sugar's own group by a place alone is on the oxygen there, as the links of sugars are; on carbon "C-" is said, P-102.5.3.4)
    const sugars = GLYCOSYL_GROUP.test(word);
    each(lines, (w, l) => spots.forEach((i) => (sugars && !w[i]?.bare ? onOxygen(s, w, i, l) : (w[i]?.bare && w[i].groups.length < (i === chain ? 3 : 2)) || (closes && i === closes && (i < chain || !!s.ring) && !w[i].c && !w[i].groups.length) ? w[i].groups.push(l) : fault(say.sugarDeoxy(word, String(i), s.text)))));
  }
  for (const one of said) for (const w of ways) {
    const p = w[parseInt(one, 10)];
    const i = parseInt(one, 10);
    // (only where there is a centre, and no prefix speaks of it)
    if (!p || spoken(s, w, i) || i === carbonyl || (p.c ? 1 : 0) + (i === chain && i === closes ? p.groups.length : 0) !== 1) fault(say.notACentre(one, s.text));
    p.letter = one.endsWith("R") ? 1 : 2;
  }
  for (const w of ways) checked(s, w);
  return ways;
}

export const branch = (line: string) => (line.startsWith("%") ? line : `(${line})`);

/** Nothing can stand there: the place has lost its oxygen or never was, or something has it already. */
const unplaced = (s: Sugar, p: Place | undefined, locant: string) => fault(p && !p.bare && !/^O?0$/.test(locant) ? say.taken(locant.replace("O", ""), s.text) : say.noPlace(locant, s.text));

function onOxygen(s: Sugar, w: Place[], i: number, line: string): void {
  if (!w[i]?.free || i === 0) unplaced(s, w[i], `O${i}`);
  w[i].on = branch(line);
  w[i].free = false;
}

/** The prefixes before the sugar, each with its places: a hyphen parts two of them where a place or a letter follows, outside brackets. */
export function split(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "-" && !depth && /^(?:\d+(?:[,:]\d+)*-|N-|per-)/.test(text.slice(i + 1)) && !/(?:^|-)O$/.test(text.slice(from, i)) && !/^\d-(?:en|ul)o/.test(text.slice(i + 1))) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  return [...parts, text.slice(from)];
}

/** Whether carbon `i` is a centre that the prefixes speak of: beside the carbonyl group and the chain's ends, with one thing on it. */
const spoken = (s: Sugar, w: readonly Place[], i: number) => i > 1 && i < s.chain && i !== s.carbonyl && i !== s.oxo && !(s.en && (i === s.en || i === s.en + 1)) && (!w[i].bare || w[i].groups.length === 1);

/** As many centres as the prefixes have hands: a kept name has one for each of its own places, a systematic name for those there are (P-102.5.3.4). */
function checked(s: Sugar, w: readonly Place[]): void {
  if (s.kept) return;
  if (w.slice(1).filter((_, i) => spoken(s, w, i + 1)).length !== s.hands.length) fault(say.sugarPrefixes(s.text));
}

/** What a name puts on a place of the sugar is in the line made of it, or the name is not read: `written` is what of the place is. */
function kept(s: Sugar, p: Place, i: number, ...written: ("o" | "on" | "held" | "groups")[]): void {
  const lost = (["o", "on", "held", "groups"] as const).filter((k) => !written.includes(k) && (k === "o" ? p.o !== "O" : p[k]?.length));
  if (lost.length) fault(say.taken(String(i), s.text));
}

/**
 * The line of one form. In a ring the anomeric atom has the ring's oxygen at the top and the chain going on at the bottom; alpha has its own
 * oxygen on the side of the reference atom's, beta on the other (P-102.3.4.2.2, P-102.5.1.1.4).
 */
function line(s: Sugar, w: readonly Place[], size: number | null, made: Made): string {
  const { chain, carbonyl } = s;
  const centres = w.map((_, i) => i).filter((i) => spoken(s, w, i));
  const side = (i: number): Side | null => (s.kept ? s.hands[i] ?? null : s.hands[centres.indexOf(i)] ?? null);
  // (the configurational atom of a kept name, P-102.3.3; of a systematic one, the last of the set next to the anomeric centre)
  const reference = s.kept ? centres.find((i) => i === s.reference) : centres[s.reference - 1];
  const ring = size === null ? "" : ownRing();
  const closes = size === null ? 0 : carbonyl + size;
  // (the double bond's marks: on the bond before it and the one after, or on what an end of the chain has; which side is turned to the letter afterwards)
  const sided = s.en > 0 && !!w[s.en].letter;
  if (sided && (s.en < carbonyl || closes > s.en || s.anhydro.length || [s.en, s.en + 1].some((i) => (i === 1 || i === chain) && !(w[i].bare ? w[i].groups.length : w[i].o)))) fault(say.notACentre(w[s.en].letter === 5 ? "E" : "Z", String(s.en)));
  const marked = (i: number, text: string) => {
    if (!sided) return text;
    const before = (i === s.en && i > 1) || i === s.en + 2 ? "/" : "";
    return before + ((i === s.en && i === 1) || (i === s.en + 1 && i === chain) ? text.replace("(", "(/") : text);
  };
  const at = (i: number, down: boolean): string => {
    const p = w[i];
    kept(s, p, i, ...(i === closes ? ["o" as const, "groups" as const] : i === s.oxo ? ["held" as const] : p.held !== undefined ? ["held" as const] : s.acids.includes(i) ? [] : p.bare ? ["groups" as const] : ["o" as const, "on" as const]));
    const held = i === closes ? `${ring}${p.groups.map((g) => `(${g})`).join("")}` : p.held !== undefined ? p.held : s.acids.includes(i) ? `(=O)(${made.acyl ?? (ACID_GROUP.test(s.end) && s.end.endsWith("ate") ? "[O-]" : "O")})` : p.bare ? p.groups.map(branch).join("") : `(${p.o}${p.on})`;
    const more = p.c ? `(${p.c})` : "";
    const double = s.en && i === (down ? s.en + 1 : s.en) ? "=" : "";
    if (sided && i === s.en) return marked(i, `[C${held ? (i === 1 ? "H" : "") : "H"}:${p.letter}]${held}${more}`);
    if (!spoken(s, w, i) || !side(i)) return marked(i, `${double}${p.letter ? `[C@H:${p.letter}]` : "C"}${held}${more}`);
    // (a group in place of the hydrogen where the ring closes stands after the ring's bond, not before it)
    const ringed = held.startsWith("%");
    const instead = (i === closes && p.groups.length > 0) || (!!more && ringed);
    return marked(i, `[C@${((side(i) === "R") === down) === instead ? "@" : ""}${instead || more ? "" : "H"}]${ringed ? "" : more}${held}${ringed ? more : ""}`);
  };
  const run = (from: number, to: number) => (from <= to ? Array.from({ length: to - from + 1 }, (_, i) => at(from + i, true)).join("") : "");
  const up = Array.from({ length: carbonyl - 1 }, (_, i) => at(carbonyl - 1 - i, false)).join("");
  if (!carbonyl) return run(1, chain);
  kept(s, w[carbonyl], carbonyl, ...(!closes ? ["o" as const] : made.exo !== undefined ? [] : made.group ? ["o" as const] : ["o" as const, "on" as const]));
  if (!closes) return `${run(1, carbonyl - 1)}C(=${w[carbonyl].o})${run(carbonyl + 1, chain)}`;
  const alpha = /^[a\u03b1]/.test(s.anomer);
  if (s.anomer && !reference) fault(say.sugarAnomer(s.text));
  const right = s.anomer ? alpha === (side(reference!) === "R") : null;
  // (from its own oxygen: that, H or the chain above, the ring's oxygen, the chain below)
  const mark = right === null ? "" : right ? "@@" : "@";
  // (a line begun with the anomeric atom has its H before the group: the other mark)
  if (made.leaf !== undefined) {
    const turned = right === null ? "" : right === !up ? "@" : "@@";
    return `${turned ? `[C${turned}${up ? "" : "H"}]` : "C"}${branch(made.leaf)}${up ? `(${up})` : ""}(${w[closes].o}${ring})${run(carbonyl + 1, chain)}`;
  }
  const first = up ? (mark ? `[C${mark}](${up})` : `C(${up})`) : mark ? `[C${mark}H]` : "C";
  const rest = `${first}(${w[closes].o}${ring})${run(carbonyl + 1, chain)}`;
  if (made.exo !== undefined) return `${made.exo}${rest}`;
  return `${w[carbonyl].o}${made.group ? branch(made.group) : w[carbonyl].on}${rest}`;
}
