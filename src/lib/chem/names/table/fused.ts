import { benzoBuiltWord, benzoWord, placesOf } from "../rings";
import type { Row, Status } from "../table";
import { NUMBERS } from "./numbers";

const fused = (word: string, more: Partial<Row>): Row => ({ word, kind: "parent", mancude: true, fused: true, rule: "P-25.2.1", status: "preferred", source: "read", ...more });
const HYDROCARBON = { rule: "P-25.1.1" } as const;
/** A parent with an entry in perception/locantParents, by its name there. */
const entered = (word: string, skeleton: string, more: Partial<Row> = {}): Row => fused(word, { skeleton, ...more });
const general = { status: "general" as Status };

const at = (side: readonly string[]) => side.flatMap((el, i) => (el === "C" ? [] : [i])).join();
/** Of two ends with the same places the one that gives the senior atom the lower (table 2.4). */
const SENIOR = ["O", "S", "Se", "N"];
/** Atoms after those, one of them in a ring at the most: "1,3,2-benzodioxaborol(e)", "1,3,2-benzodioxaphosphinin(e)". */
const JUNIOR = ["P", "Si", "B"];
const kinds = (side: readonly string[]) => [...SENIOR, ...JUNIOR].map((e) => side.flatMap((el, i) => (el === e ? [i] : [])).join()).join("|");
/** Whether a side is numbered from the lower end. */
function lowest(side: readonly string[]): boolean {
  const back = side.slice().reverse();
  return at(side) < at(back) || (at(side) === at(back) && kinds(side) <= kinds(back));
}

/** The sides of a ring fused to benzene: its atoms between the two it shares, one to three of them not carbon, numbered from the lower end. */
function sides(): string[][] {
  const out: string[][] = [];
  const grow = (side: string[], size: number) => {
    if (side.length === size) {
      const count = side.filter((el) => el !== "C").length;
      if (count && count < 4 && lowest(side)) out.push(side);
      return;
    }
    for (const el of ["C", "N", "O", "S", "Se"]) grow([...side, el], size);
  };
  for (const size of [3, 4, 5]) grow([], size);
  const beside = (one: string, side: string[], size: number, others: number): void => {
    // (phosphorus alone in a ring of five or six has the name of its own of table 2.8: phosphindole, phosphinoline)
    if (side.length === size) {
      if (side.includes(one) && lowest(side) && (one !== "P" || others || size > 4)) out.push(side);
      return;
    }
    for (const el of ["C", one, "N", "O", "S"]) {
      if (el === one && side.includes(one)) continue;
      const more = others + Number(el !== "C" && el !== one);
      if (more < 3) beside(one, [...side, el], size, more);
    }
  };
  for (const one of JUNIOR) for (const size of [3, 4, 5]) beside(one, [], size, 0);
  // (a ring with nitrogen only that has a name of its own in table 2.8, with benzene: indole, quinoline and their kin)
  return out.filter((s) => s.some((el) => el !== "C" && el !== "N") || s.length === 5 || (s.length === 3 && s[0] === "N" && s[2] === "N") || s.filter((el) => el === "N").length > 2);
}

/** A ring of five to seven atoms fused to benzene (P-25.2.2.4), by its word, the places of its atoms before it: 1,3-benzothiazole. */
function benzo(): Row[] {
  // (the one meant where the name does not say, in general use)
  const usual = new Set(["1-benzofuran", "1-benzothiophen(e)", "1,3-benzoxazol(e)", "1,3-benzothiazol(e)", "1,3-benzodioxol(e)"]);
  const words = new Map<string, Row>();
  for (const side of sides()) {
    const word = benzoWord(side, many);
    if (!word) continue;
    const structure = besideBenzene(side);
    const places = placesOf(side, side.map((_, i) => String(i + 1)));
    const row = words.get(word) ?? fused(word, { isomers: {}, rule: "P-25.2.2.4", source: "calculated" });
    words.set(word, { ...row, isomers: { ...row.isomers, [places]: structure }, ...(usual.has(`${places}-${word}`) ? { structure } : {}) });
  }
  return [...words.values()];
}

const many = (n: number) => NUMBERS.find((r) => r.kind === "numeral" && r.value === n)!.word;
const besideBenzene = (side: readonly string[]) => `${side.map((el, i) => (el.length > 1 ? `[${el}]` : el) + (i ? "" : "1")).join("")}C2C1CCCC2`;
/** Whether the rows of `benzo` leave a side out: it makes a ring of eight to ten, or has more than three atoms that are not carbon. */
const further = (side: readonly string[]) => side.length > 5 || side.filter((el) => el !== "C").length > 3;

/** The same for the sides `further` tells: a row for each choice of atoms, the places they can have worked out when they are first asked for. */
function benzoFurther(): Row[] {
  const out: Row[] = [];
  const choose = (els: string[], from: number, size: number) => {
    const side = [...els, ...Array.from({ length: size - els.length }, () => "C")];
    const word = els.length && further(side) ? benzoBuiltWord(side, many) : null;
    if (word) {
      let made: Record<string, string> | null = null;
      out.push(Object.defineProperty(fused(word, { rule: "P-25.2.2.4", source: "calculated", late: true }), "isomers", { enumerable: true, get: () => (made ??= placed(side)) }));
    }
    if (els.length < size) SENIOR.forEach((el, i) => i >= from && choose([...els, el], i, size));
  };
  for (const size of [4, 5, 6, 7, 8]) choose([], 0, size);
  return out;
}
/** Every order of a side's atoms, by the places it is named with. */
function placed(atoms: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const grow = (side: string[], left: readonly string[]) => {
    if (!left.length) {
      if (lowest(side)) out[placesOf(side, side.map((_, i) => String(i + 1)))] = besideBenzene(side);
      return;
    }
    for (const el of new Set(left)) grow([...side, el], left.filter((_, i) => i !== left.indexOf(el)));
  };
  grow([], atoms);
  return out;
}
/** The word of benzene and such a ring by their atoms and bonds in the order of their locants, the places of its atoms before it: "1,5-benzoxazocin(e)". */
export function benzoFurtherWord(els: readonly string[], bonds: readonly { a: number; b: number }[]): string | null {
  const side = els.slice(0, -6);
  const last = els.length - 1;
  const round = bonds.filter((b) => [1, last].includes(Math.abs(b.a - b.b))).length;
  if (side.length < 4 || bonds.length !== els.length + 1 || round !== els.length || els.slice(-6).some((el) => el !== "C") || !further(side)) return null;
  if (side.some((el) => el !== "C" && !SENIOR.includes(el)) || !bonds.some((b) => Math.max(b.a, b.b) === last && Math.min(b.a, b.b) === last - 5)) return null;
  const word = side.some((el) => el !== "C") && benzoBuiltWord(side, many);
  return word ? `${placesOf(side, side.map((_, i) => String(i + 1)))}-${word}` : null;
}

const closing = (n: number) => (n > 9 ? `%${n}` : String(n));
/** Rings of six one after the other: of each but the first and the last, whether the next is straight on ("s") or to one side ("l", "r"). */
function chain(turns: string): string {
  const next = (left: string, n: number): string => {
    if (!left) return "CCCC";
    const on = `C${closing(n)}${next(left.slice(1), n + 1)}C${closing(n)}`;
    return left[0] === "s" ? `C${on}C` : left[0] === "l" ? `${on}CC` : `CC${on}`;
  };
  return `C12${next(turns, 3)}C1CCCC2`;
}
/** Parts alike joined in a ring, each by two atoms side by side (P-25.1.2.4, P-25.1.2.5); `part`: the atoms of one between those two. */
const about = (n: number, part: string) => `C12${part}C1${`C3${part}C3`.repeat(n - 2)}C3${part}C32`;
/** Two benzene rings on a ring of six with an atom of each kind between them (P-25.2.2.2, P-25.2.2.3). */
const between = (one: string, other: string) => `C12${one}C3CCCCC3${other}C1CCCC2`;

/** The hydrocarbons of table 2.7 that have no entry in perception/locantParents: their numbers are the rule's (P-25.3.3.1). */
const LAID: [string, string, string?][] = [
  ["ovalen(e)", "C1C2CCC3CCC4CCC5CC6CCC7CCC8CCC1C9C8C7C6C%10C5C4C3C2C9%10"],
  ["pyranthren(e)", "C1CC2CC3C4CCCCC4CC5CCC6CC7C8CCCCC8CC1C7C2C6C35"],
  ["coronen(e)", "C1CC2CCC3CCC4CCC5CCC6CCC1C7C2C3C4C5C67"],
  ["rubicen(e)", "C1CCC2C3C1C1CCCCC1C3C1CCCC3C1C2C1CCCCC13"],
  ["picen(e)", chain("lrl")],
  ["pleiaden(e)", "C1CC2CC3CCCCC3CC4CCCC(C1)C24"],
  ["fluoranthen(e)", "C1CC2C3CCCCC3C4CCCC(C1)C24"],
  ["s-indacen(e)", "C1CC2CC3CCCC3CC2C1"],
  ["as-indacen(e)", "C1CC2CCC3CCCC3C2C1"],
  ["biphenylen(e)", "C12CCCCC1C3CCCCC32", "P-25.1.2.4"],
  ["aceanthrylen(e)", "C1CC2CCCC3CC4CCCCC4C1C23", "P-25.1.2.7"],
  ["acephenanthrylen(e)", "C1CC2CCCC3C4CCCCC4CC1C23", "P-25.1.2.7"],
];

/** "Tetraphenyl" and "pentaphenyl" without a place are so many phenyl groups: the group of the ring has its place, "tetraphen-5-yl" (P-29.3.4). */
export const AS_PHENYLS = /aphen\(e\)$/;

/** The series of P-25.1.2, by the numeral before the ending: pentacene, pentaphene, heptalene, tetraphenylene, trinaphthylene. */
function series(): Row[] {
  const word = (n: number, end: string) => (NUMBERS.find((r) => r.kind === "numeral" && r.value === n)!.word + end).replace("(a)", "a").replace("aa", "a");
  const many = (from: number, to: number, make: (n: number) => [string, string, string]) => Array.from({ length: to - from + 1 }, (_, i) => make(from + i));
  return [
    ...many(5, 9, (n) => [word(n, "acen(e)"), chain("s".repeat(n - 2)), "P-25.1.2.1"]),
    ...many(4, 9, (n) => [word(n, "phen(e)"), chain(`${"s".repeat(Math.floor(n / 2) - 1)}l${"s".repeat(n - 2 - Math.floor(n / 2))}`), "P-25.1.2.2"]),
    ...[5, 7, 8].map((n) => [word(n, "alen(e)"), `C12${"C".repeat(n - 2)}C1${"C".repeat(n - 3)}C2`, "P-25.1.2.3"]),
    ...many(4, 4, (n) => [word(n, "phenylen(e)"), about(n, "CCCC"), "P-25.1.2.4"]),
    ...many(3, 3, (n) => [word(n, "naphthylen(e)"), about(n, "CC4CCCCC4C"), "P-25.1.2.5"]),
  ].map(([w, structure, rule]) => fused(w, { structure, rule, source: "calculated" }));
}

/** Phosphorus and arsenic in place of nitrogen (table 2.9); two atoms between two benzene rings (P-25.2.2.2, P-25.2.2.3), and the older words. */
function others(): Row[] {
  const swapped = ([["P", "phosphin", "phosphind", "acridophosphin(e)", "phosphanthridin(e)"], ["[As]", "arsin", "arsind", "acridarsin(e)", "arsanthridin(e)"]] as const).flatMap(([el, six, five, acridine, phenanthridine]): [string, string, string?][] => [
    [`${six}olin(e)`, `${el}1CCCC2C1CCCC2`],
    [`iso${six}olin(e)`, `C1${el}CCC2C1CCCC2`],
    [`${six}olizin(e)`, `C1CCCC2${el}1CCCC2`, "4"],
    [`${five}ol(e)`, `${el}1CCC2C1CCCC2`, "1"],
    [`iso${five}ol(e)`, `C1${el}CC2C1CCCC2`, "2"],
    [`${five}olizin(e)`, `C1CC${el}2C1CCCC2`],
    [acridine, between(el, "C")],
    [phenanthridine, `C1CCCC2${el}CC3CCCCC3C12`],
  ]);
  const alike = [["ox", "O"], ["thi", "S"], ["selen", "[Se]"], ["tellur", "[Te]"], ["phosph", "P"], ["ars", "[As]"], ["bor", "B"], ["sil", "[Si]"]].map(([w, el]): [string, string] => [`${w}anthren(e)`, between(el, el)]);
  const unlike: [string, string, string, string?, string?][] = [
    ["phenoselenazin(e)", "[Se]", "N", "10"], ["phenotellurazin(e)", "[Te]", "N", "10"],
    ["phenazaphosphinin(e)", "N", "P", undefined, "phenophosphazin(e)"], ["phenazarsinin(e)", "N", "[As]", undefined, "phenarsazin(e)"],
    ["phenoxathiin(e)", "O", "S"], ["phenoxaselenin(e)", "O", "[Se]"], ["phenoxatellurin(e)", "O", "[Te]"],
    ["phenoxaphosphinin(e)", "O", "P", "10", "phenoxaphosphin(e)"], ["phenoxarsinin(e)", "O", "[As]", "10", "phenoxarsin(e)"],
    ["phenoxastibinin(e)", "O", "[Sb]", "10", "phenoxantimonin(e)"], ["phenothiarsinin(e)", "S", "[As]", "10", "phenothiarsin(e)"],
  ];
  return [
    ...swapped.map(([w, structure, hydrogen]) => fused(w, { structure, ...(hydrogen ? { hydrogen } : {}) })),
    ...alike.map(([w, structure]) => fused(w, { structure, rule: "P-25.2.2.2" })),
    ...unlike.flatMap(([w, one, other, hydrogen, older]) => [w, ...(older ? [older] : [])].map((word) => fused(word, { structure: between(one, other), rule: "P-25.2.2.3", ...(hydrogen ? { hydrogen } : {}), ...(word === w ? {} : general) }))),
  ];
}
/** The places of the nitrogens of the phenanthrolines (table 2.8). */
const PHENANTHROLINES = ["1,7", "1,8", "1,9", "1,10", "2,7", "2,8", "2,9", "3,7", "3,8", "4,7"];
const phenanthroline = (places: string) => {
  const [a, b, c, d, e, f, g, h] = [1, 2, 3, 4, 7, 8, 9, 10].map((n) => (places.split(",").includes(String(n)) ? "N" : "C"));
  return `${a}1${b}${c}${d}C2CCC3${e}${f}${g}${h}C3C12`;
};

/** Rings fused together with a name of their own (tables 2.7 and 2.8, P-25.1.2, P-25.2.2.4), and the older names beside them. */
export const FUSED: Row[] = [
  ...["anthracen(e)", "phenanthren(e)", "pyren(e)", "chrysen(e)", "perylen(e)"].map((w) => entered(w, w.replace(/[()]/g, ""), HYDROCARBON)),
  entered("phenalen(e)", "1H-phenalene", { ...HYDROCARBON, hydrogen: "1" }),
  entered("fluoren(e)", "9H-fluorene", { ...HYDROCARBON, hydrogen: "9" }),
  entered("tetracen(e)", "tetracene", { rule: "P-25.1.2.1" }),
  entered("triphenylen(e)", "triphenylene", { rule: "P-25.1.2.4" }),
  entered("acenaphthylen(e)", "acenaphthylene", { rule: "P-25.1.2.7" }),
  fused("azulen(e)", { ...HYDROCARBON, structure: "C1CCC2CCCC2CC1" }),
  fused("naphthalen(e)", { ...HYDROCARBON, structure: "C1CCC2CCCCC2C1" }),
  fused("inden(e)", { ...HYDROCARBON, structure: "C1CCC2CCCCC12", hydrogen: "1" }),
  entered("phenazin(e)", "phenazine"),
  ...LAID.map(([w, structure, rule]) => fused(w, { ...HYDROCARBON, structure, ...(rule ? { rule } : {}) })),
  ...series(),
  ...[6, 7].flatMap((n) => {
    const kept = `${NUMBERS.find((r) => r.kind === "numeral" && r.value === n)!.word.replace(/[()]/g, "")}helicene`;
    return [entered(kept.replace(/e$/, "(e)"), kept, { rule: "P-25.1.2.6" }), entered(`(${n})helicen(e)`, kept, { rule: "P-25.1.2.6", status: "read" })];
  }),
  entered("naphthacen(e)", "tetracene", { rule: "P-25.1.2.1", status: "read" }),
  ...others(),
  fused("perimidin(e)", { structure: "N1CNC2CCCC3CCCC1C23", hydrogen: "1" }),
  fused("phenanthrolin(e)", { isomers: Object.fromEntries(PHENANTHROLINES.map((p) => [p, phenanthroline(p)])) }),
  entered("acridin(e)", "acridine"),
  entered("phenanthridin(e)", "phenanthridine"),
  entered("carbazol(e)", "9H-carbazole", { hydrogen: "9", heldBy: "9" }),
  entered("phenoxazin(e)", "10H-phenoxazine", { hydrogen: "10", rule: "P-25.2.2.3" }),
  entered("phenothiazin(e)", "10H-phenothiazine", { hydrogen: "10", rule: "P-25.2.2.3" }),
  fused("pteridin(e)", { structure: "N1CNCC2C1NCCN2" }),
  fused("cinnolin(e)", { structure: "N1NCCC2C1CCCC2" }),
  fused("quinazolin(e)", { structure: "N1CNCC2C1CCCC2" }),
  fused("quinoxalin(e)", { structure: "N1CCNC2C1CCCC2" }),
  fused("naphthyridin(e)", { isomers: { "1,5": "N1CCCC2C1CCCN2", "1,6": "N1CCCC2C1CCNC2", "1,7": "N1CCCC2C1CNCC2", "1,8": "N1CCCC2C1NCCC2", "2,6": "C1NCCC2C1CCNC2", "2,7": "C1NCCC2C1CNCC2" } }),
  fused("phthalazin(e)", { structure: "C1NNCC2C1CCCC2" }),
  fused("quinolin(e)", { structure: "N1CCCC2C1CCCC2" }),
  fused("isoquinolin(e)", { structure: "C1NCCC2C1CCCC2" }),
  fused("quinolizin(e)", { structure: "C1CCCC2N1CCCC2", hydrogen: "4" }),
  entered("purin(e)", "7H-purine"),
  // (carbazole with one more nitrogen, by its letter; the numbers are those of the pyridoindole: B-2.11 of 1979, only read)
  ...([["alpha", "\u03b1", "N1CCCC2C1NC1CCCCC12", "9"], ["beta", "\u03b2", "C1NCCC2C1NC1CCCCC12", "9"], ["gamma", "\u03b3", "C1NCCC2C1C1CCCCC1N2", "5"], ["delta", "\u03b4", "N1CCCC2C1C1CCCCC1N2", "5"]] as const).flatMap(([spelled, letter, structure, hydrogen]) =>
    [spelled, letter].map((l) => fused(`${l}-carbolin(e)`, { structure, hydrogen, status: "read", rule: "P-25.2.2.4" })),
  ),
  fused("indazol(e)", { structure: "N1NCC2C1CCCC2", hydrogen: "1" }),
  fused("indol(e)", { structure: "N1CCC2C1CCCC2", hydrogen: "1", heldBy: "3" }),
  fused("isoindol(e)", { structure: "C1NCC2C1CCCC2", hydrogen: "2" }),
  fused("indolizin(e)", { structure: "C1CCN2C1CCCC2" }),
  fused("pyrrolizin(e)", { structure: "C1CCN2C1CCC2", hydrogen: "1" }),
  ...["xanthen(e)", "thioxanthen(e)", "selenoxanthen(e)", "telluroxanthen(e)"].map((w) => entered(w, `9H-${w.replace(/[()]/g, "")}`, { hydrogen: "9" })),
  ...([["chromen(e)", "O"], ["thiochromen(e)", "S"], ["selenochromen(e)", "[Se]"], ["tellurochromen(e)", "[Te]"]] as const).flatMap(([w, el]) => [fused(w, { structure: `${el}1CCCC2C1CCCC2`, ...general }), fused(`iso${w}`, { structure: `C1${el}CCC2C1CCCC2`, ...general })]),
  fused("isobenzofuran", { structure: "C1OCC2C1CCCC2", rule: "P-25.2.2.4", ...general }),
  ...benzo(),
  ...benzoFurther(),
  // (the one way two benzene rings can be on the ring, so that it is said without letters)
  entered("dibenzofuran", "dibenzo[b,d]furan", { rule: "P-25.3.6", status: "read" }),
  entered("dibenzothiophen(e)", "dibenzo[b,d]thiophene", { rule: "P-25.3.6", status: "read" }),
  ...["dibenzo-p-dioxin", "dibenzo-1,4-dioxin"].map((w) => fused(w, { structure: between("O", "O"), rule: "P-25.2.2.2", status: "read" })),
  // (attached by the place that stands before them)
  ...([["naphthyl", "C1CCC2CCCCC2C1"], ["quinolyl", "N1CCCC2C1CCCC2"], ["isoquinolyl", "C1NCCC2C1CCCC2"]] as const).map(([w, structure]) => fused(w, { structure, attached: true, rule: "P-29.6.2.3", ...general })),
];
