import type { Found, Row } from "../table";
import { SUFFIXES } from "./groups";

/**
 * Amides, hydrazides and their kin with another atom or group for an =O of their acid: S, Se or Te (P-66.1.4.1.1, P-66.3.4), =NH (P-66.4.1.1) and
 * =N-NH2 (P-66.4.2.1, P-66.4.3.1); of carbon acids, and of those of sulfur, selenium and tellurium (P-66.1.1.2). Each as the ending of a compound
 * and, with its last "e" turned into "o", as a group held by the nitrogen of the amide, or by the outer one of the hydrazide (P-66.1.1.4.3, P-66.3.2.3).
 * Their nitrogens are N, N' and N'' in the order of `structure`: that of the amide or the two of the hydrazide, and then the one held twice.
 */
const ON_CARBON = [["", "O"], ["thio", "S"], ["seleno", "[Se]"], ["telluro", "[Te]"], ["imido", "N"], ["hydrazono", "NN"]] as const;
const ENDS = [["amid", "N"], ["hydrazid", "NN"]] as const;
/** An infix before the next word: only "imido" and "hydrazono" lose their "o", and only before a vowel (P-66.4.1.1). */
const before = (infix: string, next: string) => (/^(?:di)?(?:imido|hydrazono)$/.test(infix) && /^[aeiou]/.test(next) ? infix.slice(0, -1) : infix) + next;
const ruleOf = (infixes: string, end: string) =>
  infixes.includes("hydrazono") ? (end === "amid" ? "P-66.4.2.1" : "P-66.4.3.1") : infixes.includes("imido") ? (end === "amid" ? "P-66.4.1.1" : "P-66.4.2.1") : end === "hydrazid" ? "P-66.3.4" : infixes ? "P-66.1.4.1.1" : "P-66.1.1.2";

/** What the table has already, here and (the hydrazide of a sulfonic acid) in ./everyday. */
const own = new Set([...SUFFIXES.map((r) => `${r.kind} ${r.word}`), "suffix sulfonohydrazide"]);
function both(word: string, structure: string, rule: string, more: Partial<Row> = {}): Row[] {
  const row = (w: string, kind: Row["kind"]): Row => ({ word: w, kind, structure, rule, status: "read", source: "read", ...more });
  return [row(`${word}e`, "suffix"), row(`${word}o`, "acyl")].filter((r) => !own.has(`${r.kind} ${r.word}`));
}

/** The pairs of what is for the two =O of a sulfonic acid, with the infixes in the order of the alphabet; =NH and =N-NH2 together leave open which has N' and are not read. */
const PAIRS: readonly (readonly [string, string, string])[] = [
  ["", "O", "O"], ["thio", "O", "S"], ["dithio", "S", "S"], ["seleno", "O", "[Se]"], ["imido", "O", "N"], ["diimido", "N", "N"], ["hydrazono", "O", "NN"], ["dihydrazono", "NN", "NN"],
  ["imidothio", "S", "N"], ["hydrazonothio", "S", "NN"],
];
const SINGLES: readonly (readonly [string, string])[] = [["", "O"], ["thio", "S"], ["seleno", "[Se]"], ["imido", "N"], ["hydrazono", "NN"]];
/** "sulfono" before a consonant and "sulfon" before a vowel. */
const acidStem = (stem: string, next: string) => (/^[aeiou]/.test(next) ? stem : `${stem}o`) + next;

export const AMIDE_KINDS: Row[] = ENDS.flatMap(([end, n]) => [
  ...ON_CARBON.flatMap(([infix, x]) => {
    const last = before(infix, end);
    const ring = /^[aeiou]/.test(last) && last !== "amid" ? `carbox${last}` : last === "amid" ? "carboxamid" : `carbo${last}`;
    return [...both(last, `*(${n})=${x}`, ruleOf(infix, end), { at: "end" }), ...both(ring, `*C(${n})=${x}`, ruleOf(infix, end))];
  }),
  ...([["sulf", "S"], ["selen", "[Se]"], ["tellur", "[Te]"]] as const).flatMap(([stem, el]) => [
    ...PAIRS.flatMap(([infix, x, y]) => both(acidStem(`${stem}on`, before(infix, end)), `*${el}(${n})(=${x})=${y}`, ruleOf(infix, end))),
    ...SINGLES.flatMap(([infix, x]) => both(acidStem(`${stem}in`, before(infix, end)), `*${el}(${n})=${x}`, ruleOf(infix, end))),
  ]),
]);

const group = (word: string, structure: string, rule: string, locants?: readonly string[]): Row => ({ word, kind: "prefix", structure, rule, status: "read", source: "read", ...(locants ? { locants } : {}) });
const end = (word: string, structure: string, rule: string, at?: Row["at"]): Row => ({ word, kind: "suffix", structure, rule, status: "read", source: "read", ...(at ? { at } : {}) });
/** The groups of the same by words of their own, and the amides of cyanic and of an acid of nitrogen. */
export const AMIDE_GROUPS: Row[] = [
  // (without places: a group named before it can be on its carbon as well)
  group("formohydrazido", "*NNC=O", "P-66.3.2.3"),
  group("acetohydrazido", "*NNC(C)=O", "P-66.3.2.3", ["N'", "N", "", "2", ""]),
  group("benzohydrazido", "*NNC(=O)C1=CC=CC=C1", "P-66.3.2.3", ["N'", "N", "", "", "1", "2", "3", "4", "5", "6"]),
  group("carbamohydrazonoyl", "*C(=NN)N", "P-66.4.2.3.2", ["", "", "N'", "N"]),
  { word: "cyanamid(e)", kind: "functional", structure: "N#CN", rule: "P-66.1.6.2", status: "read", source: "read", locants: ["", "", "N"] },
  { word: "carbonohydrazonic diamid(e)", kind: "functional", structure: "NC(=NN)N", rule: "P-66.4.2.2", status: "read", source: "read", locants: ["N", "", "", "", "N'"] },
  // (S, Se and Te for the O of an aldehyde, P-66.6.3, and of an alcohol and a ketone, P-63.1.5, P-64.6.1)
  ...([["thi", "S", "S"], ["selen", "[Se]", "[SeH]"], ["tellur", "[Te]", "[TeH]"]] as const).flatMap(([w, x, xh]): Row[] => [
    end(`carbo${w}aldehyde`, `*C=${x}`, "P-66.6.3"),
    ...(w === "thi" ? [] : [end(`${w}al`, `*=${x}`, "P-66.6.3", "end"), end(`${w}one`, `*=${x}`, "P-64.6.1", "within"), end(`${w}ol`, `*${xh}`, "P-63.1.5")]),
  ]),
];

/**
 * Diamides and dihydrazides of the chains of carbonic acids (P-66.1.6.3, P-66.1.6.1.4, P-66.4.1.2.2, P-66.3.5.2): the atoms are numbered along the chain,
 * with a carbon at each odd place and at each even one an O, or what a prefix says; a prefix at an odd place is for the =O there. Without places the
 * prefix is for every O between, and only where it is as many.
 */
const CHAIN = /((?:(?:\d(?:,\d)*-)?(?:di|tri|tetra|penta)?(?:imido|thio|seleno)-?)*)(di|tri)carbon(ic|imidic|ohydrazonic) (diamide|dihydrazide)(?![a-z])/y;
const SAID = /(?:(\d(?:,\d)*)-)?(di|tri|tetra|penta)?(imido|thio|seleno)/g;
const TIMES = ["", "di", "tri", "tetra", "penta"];
const ATOM: Readonly<Record<string, string>> = { imido: "N", thio: "S", seleno: "[Se]" };
const KNOWN = new Map<string, Row | null>();
function chainOf(word: string, [, prefixes, many, kind, end]: RegExpExecArray): Row | null {
  const units = many === "di" ? 2 : 3, last = 2 * units - 1;
  const at = new Map<number, string>();
  for (const [, places, times, w] of prefixes.matchAll(SAID)) {
    const n = TIMES.indexOf(times ?? "") + 1;
    const all = places ? places.split(",").map(Number) : n === units - 1 ? Array.from({ length: n }, (_, i) => 2 * i + 2) : [];
    if (all.length !== n || all.some((p) => p < 1 || p > last || at.has(p))) return null;
    all.forEach((p) => at.set(p, ATOM[w]));
  }
  const held = kind === "ic" ? "O" : kind === "imidic" ? "N" : "NN";
  // (the ending says of every =O what it is, and a prefix there would say it again)
  if (held !== "O" && [...at.keys()].some((p) => p % 2)) return null;
  const amide = end === "diamide";
  let structure = amide ? "N" : "NN";
  const locants: string[] = amide ? ["N1"] : ["", ""];
  for (let p = 1; p <= last; p++) {
    const x = at.get(p);
    if (p % 2 === 0) { structure += x ?? "O"; locants.push(""); continue; }
    const on = x ?? held;
    structure += `C(=${on})`;
    locants.push("", ...(on === "N" ? [amide ? `N'${p}` : ""] : on === "NN" ? ["", ""] : [""]));
  }
  structure += amide ? "N" : "NN";
  locants.push(...(amide ? [`N${last}`] : ["", ""]));
  return { word, kind: "functional", structure, locants, rule: amide ? "P-66.1.6.3" : "P-66.3.5.2", status: "read", source: "calculated" };
}
export function carbonicChainAt(text: string, at: number): Found[] {
  CHAIN.lastIndex = at;
  const m = CHAIN.exec(text);
  if (!m) return [];
  let row = KNOWN.get(m[0]);
  if (row === undefined) KNOWN.set(m[0], (row = chainOf(m[0], m)));
  return row ? [{ row, end: at + m[0].length, elided: false }] : [];
}
