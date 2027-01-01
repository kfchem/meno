import type { Row, Status } from "../table";

const row = (word: string, kind: Row["kind"], structure: string, rule: string, status: Status, locants?: readonly string[], more: Partial<Row> = {}): Row => ({ word, kind, structure, rule, status, source: "read", ...(locants ? { locants } : {}), ...more });
/** The hydrides that names are written with too: the others are only read. */
const written = (el: string): Status => (/^(Si|Ge|Sn|P|B)$/.test(el) ? "preferred" : "general");
const upTo = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));

/** Hydrides of one atom that is not carbon (P-21.1.1.1), and the word of each one's group where it is not made by the rule (P-29.3.1). */
const HYDRIDES: Row[] = [
  ...([["silan(e)", "[SiH4]", "Si"], ["german(e)", "[GeH4]", "Ge"], ["stannan(e)", "[SnH4]", "Sn"], ["plumban(e)", "[PbH4]", "Pb"], ["phosphan(e)", "P", "P"], ["arsan(e)", "[AsH3]", "As"], ["stiban(e)", "[SbH3]", "Sb"], ["boran(e)", "B", "B"]] as const).map(([w, s, l]) => row(w, "parent", s, "P-21.1.1.1", written(l), [l])),
  ...([["silyl", "*[SiH3]", "Si"], ["germyl", "*[GeH3]", "Ge"], ["stannyl", "*[SnH3]", "Sn"], ["plumbyl", "*[PbH3]", "Pb"], ["phosphanyl", "*P", "P"], ["boranyl", "*B", "B"]] as const).map(([w, s, l]) => row(w, "prefix", s, "P-29.3.1", written(l), [l])),
  ...(["phosphin(e)", "arsin(e)"] as const).map((w, i) => row(w, "functional", i ? "[AsH3]" : "P", "P-68.3.2.2", "read", [i ? "As" : "P"])),
  row("phosphino", "prefix", "*P", "P-68.3.2.3.2.2", "read", ["P"]),
  // (the bonding number, where it is not the usual one, stands before the word: P-14.1, P-21.1.2.1)
  ...["\u03bb5-", "\u03bb^5-", "lambda5-", "lambda^5-"].map((l, i) => row(`${l}phosphan(e)`, "parent", "[PH5]", "P-21.1.2.1", i ? "general" : "preferred", ["P"])),
  ...["\u03bb3-", "\u03bb^3-", "lambda3-", "lambda^3-"].map((l) => row(`${l}iodan(e)`, "parent", "[IH3]", "P-21.1.2.1", "general", ["I"])),
];

/** Rows of like atoms (P-21.2.2), and of such atoms with O or N between each two (P-21.2.3.1). */
/** Chains of two elements in turn, the one named first at both ends: "disiloxane", "tetrasilazane", "distannathiane". */
const ALTERNATING = [["sil", "Si"], ["germ", "Ge"], ["stann", "Sn"]].flatMap(([stem, end]) =>
  [["oxan(e)", "O"], ["azan(e)", "N"], ["athian(e)", "S"]].flatMap(([word, between]) =>
    ["di", "tri", "tetra", "penta", "hexa", "hepta", "octa", "nona", "deca"].map((many, i) => [`${many}${stem}${word}`, `[${end}H3]${between}${`[${end}H2]${between}`.repeat(i)}[${end}H3]`, 2 * i + 3] as const)));
const ROWS: Row[] = [
  ...([["disilan(e)", "[SiH3][SiH3]", 2], ["trisilan(e)", "[SiH3][SiH2][SiH3]", 3], ["digerman(e)", "[GeH3][GeH3]", 2], ["distannan(e)", "[SnH3][SnH3]", 2], ["diphosphan(e)", "PP", 2], ["disulfan(e)", "SS", 2], ["trisulfan(e)", "SSS", 3]] as const).map(([w, s, n]) => row(w, "parent", s, "P-21.2.2", "general", upTo(n))),
  ...ALTERNATING.map(([w, s, n]) => row(w, "parent", s, "P-21.2.3.1", "general", upTo(n))),
];

/** Older names of tin and aluminium compounds, two words that are read as one: each with as many groups as its atom has left. */
const OLDER_METAL_NAMES: Row[] = ([["tin", "Sn", 4], ["aluminium", "Al", 3], ["aluminum", "Al", 3]] as const).flatMap(([w, el, bonds]) => [
  row(`${w} hydrid(e)`, "functional", `[${el}H${bonds}]`, el === "Sn" ? "P-68.2.6.1" : "P-68.1.5.2.1", "read", [el], { filled: bonds - 1 }),
  ...([["chlorid(e)", "Cl"], ["bromid(e)", "Br"], ["iodid(e)", "I"]] as const).flatMap(([x, hal]) =>
    ["", "di", "tri"].slice(0, bonds - 1).map((many, k) => row(`${w} ${many}${x}`, "functional", `[${el}H${bonds - 1 - k}]${`(${hal})`.repeat(k)}${hal}`, el === "Sn" ? "P-68.2.6.1" : "P-68.1.5.2.1", "read", [el, ...Array.from({ length: k + 1 }, () => "")], { filled: bonds - 1 - k })),
  ),
]);

/** Acids of phosphorus, sulfur and boron (P-67.1.1, P-68.1.4.1): the acid, and the word its esters end with (P-67.1.3.2). Groups on the atom itself have its letter. */
const ACIDS: Row[] = ([
  ["phosphonic acid", "phosphonat(e)", "O=[PH](O)O", ["", "P", "", ""]],
  ["phosphinic acid", "phosphinat(e)", "O=[PH2]O", ["", "P", ""]],
  ["phosphonous acid", "phosphonit(e)", "[PH](O)O", ["P", "", ""]],
  ["phosphinous acid", "phosphinit(e)", "[PH2]O", ["P", ""]],
  ["boronic acid", "boronat(e)", "OBO", ["", "B", ""]],
  ["borinic acid", "borinat(e)", "BO", ["B", ""]],
  ["phosphoric acid", "", "O=P(O)(O)O", undefined],
  ["phosphorous acid", "", "P(O)(O)O", undefined],
  ["sulfuric acid", "", "O=S(=O)(O)O", undefined],
  ["boric acid", "borat(e)", "B(O)(O)O", undefined],
  // (one or more OH replaced, P-67.1.2.4)
  ["phosphorochloridic acid", "phosphorochloridat(e)", "O=P(O)(O)Cl", undefined],
  ["phosphorodichloridic acid", "phosphorodichloridat(e)", "O=P(O)(Cl)Cl", undefined],
  ["phosphorocyanidic acid", "phosphorocyanidat(e)", "O=P(O)(O)C#N", undefined],
  ["phosphonocyanidic acid", "phosphonocyanidat(e)", "O=[PH](O)C#N", ["", "P", "", "", ""]],
  ["phosphorofluoridic acid", "phosphorofluoridat(e)", "O=P(O)(O)F", undefined],
  ["phosphorazidic acid", "phosphorazidat(e)", "O=P(O)(O)N=[N+]=[N-]", undefined],
  ["phosphoramidic acid", "phosphoramidat(e)", "O=P(O)(O)N", ["", "", "", "", "N"]],
  ["phosphorodiamidic acid", "phosphorodiamidat(e)", "O=P(O)(N)N", ["", "", "", "N", "N'"]],
  ["phosphonochloridic acid", "phosphonochloridat(e)", "O=[PH](O)Cl", ["", "P", "", ""]],
  ["phosphonamidic acid", "phosphonamidat(e)", "O=[PH](O)N", ["", "P", "", "N"]],
  // (the halogen as a prefix, as in older names; only read)
  ["", "chlorophosphat(e)", "O=P(O)(O)Cl", undefined],
  ["", "dichlorophosphat(e)", "O=P(O)(Cl)Cl", undefined],
  ["", "fluorophosphat(e)", "O=P(O)(O)F", undefined],
  ["sulfamic acid", "sulfamat(e)", "O=S(=O)(O)N", ["", "", "", "", "N"]],
  ["diphosphoric acid", "diphosphat(e)", "O=P(O)(O)OP(=O)(O)O", undefined],
] as [string, string, string, string[] | undefined][]).flatMap(([acid, ester, s, l]) => [
  ...(acid ? [row(acid, "functional", s, acid.startsWith("bor") ? "P-68.1.4.1" : acid.startsWith("di") ? "P-67.2.1" : /^sulfam|^phosphor(o|a)|^phosphon(o|a)[a-z]+idic/.test(acid) && acid !== "phosphorous acid" ? "P-67.1.2.4" : "P-67.1.1", "general", l)] : []),
  ...(ester ? [row(ester, "functional", s, "P-67.1.3.2", "general", l, { ester: true })] : []),
]);

/**
 * Esters of acids with S for O, of phosphorus and sulfur (P-67.1.3.2) and of carbonic acid and its amide (P-65.6.3.3.7.2.1). Each place of a group
 * has its letter, and of the structures of one word the one is meant whose letters are those of the name.
 */
const THIO_ESTERS: Row[] = ([
  ["phosphorothioat(e)", [["S=P(O)(O)O", " - - O O O"], ["O=P(O)(O)S", " - - O O S"]]],
  ["thiophosphat(e)", [["S=P(O)(O)O", " - - O O O"], ["O=P(O)(O)S", " - - O O S"]]],
  ["phosphorodithioat(e)", [["S=P(O)(O)S", " - - O O S"], ["O=P(O)(S)S", " - - O S S"]]],
  ["phosphorotrithioat(e)", [["O=P(S)(S)S", " - - S S S"], ["S=P(O)(S)S", " - - O S S"]]],
  ["phosphonothioat(e)", [["S=[PH](O)O", " - P O O"], ["O=[PH](O)S", " - P O S"]]],
  ["phosphonodithioat(e)", [["S=[PH](O)S", " - P O S"], ["O=[PH](S)S", " - P S S"]]],
  ["phosphinothioat(e)", [["S=[PH2]O", " - P O"], ["O=[PH2]S", " - P S"]]],
  ["phosphinodithioat(e)", [["S=[PH2]S", " - P S"]]],
  ["phosphoramidothioat(e)", [["S=P(O)(O)N", " - - O O N"], ["O=P(O)(S)N", " - - O S N"]]],
  ["carbamothioat(e)", [["OC(=S)N", " O - - N"], ["SC(=O)N", " S - - N"]]],
  ["carbamodithioat(e)", [["SC(=S)N", " S - - N"]]],
  ["carbonothioat(e)", [["OC(=S)O", " O - - O"], ["OC(=O)S", " O - - S"]]],
  ["carbonodithioat(e)", [["OC(=S)S", " O - - S"], ["SC(=O)S", " S - - S"]]],
  ["carbonotrithioat(e)", [["SC(=S)S", " S - - S"]]],
] as const).map(([w, forms]) => {
  const [first, ...rest] = forms.map(([structure, l]) => ({ structure, locants: l.trim().split(" ").map((x) => (x === "-" ? "" : x)) }));
  return row(w, "functional", first.structure, w.startsWith("carb") ? "P-65.6.3.3.7.2.1" : "P-67.1.3.2", w.startsWith("thio") ? "read" : "general", first.locants, { ester: true, ...(rest.length ? { swapped: rest } : {}) });
});

/** Their halides (P-67.1.2.5) and amides (P-67.1.2.6), and the acids as groups (P-67.1.4.1.1). */
const DERIVED: Row[] = [
  row("phosphinic chlorid(e)", "functional", "O=[PH2]Cl", "P-67.1.2.5", "general", ["", "P", ""]),
  row("phosphonic dichlorid(e)", "functional", "O=[PH](Cl)Cl", "P-67.1.2.5", "general", ["", "P", "", ""]),
  row("phosphonamidic chlorid(e)", "functional", "O=[PH](N)Cl", "P-67.1.2.5", "general", ["", "P", "N", ""]),
  row("phosphoramidic dichlorid(e)", "functional", "O=P(N)(Cl)Cl", "P-67.1.2.6", "general", ["", "", "N", "", ""]),
  row("phosphorodiamidic chlorid(e)", "functional", "O=P(N)(N)Cl", "P-67.1.2.6", "general", ["", "", "N", "N'", ""]),
  row("phosphinous chlorid(e)", "functional", "[PH2]Cl", "P-67.1.2.5", "general", ["P", ""]),
  row("phosphonous dichlorid(e)", "functional", "[PH](Cl)Cl", "P-67.1.2.5", "general", ["P", "", ""]),
  ...(["phosphoryl trichlorid(e)", "phosphoryl chlorid(e)", "phosphorus oxychlorid(e)"] as const).map((w, i) => row(w, "functional", "O=P(Cl)(Cl)Cl", "P-67.1.2.5", i ? "read" : "general")),
  ...(["sulfuryl dichlorid(e)", "sulfuryl chlorid(e)"] as const).map((w, i) => row(w, "functional", "O=S(=O)(Cl)Cl", "P-67.1.2.5", i ? "read" : "general")),
  ...["sulfuric diamid(e)", "sulfamid(e)"].map((w, i) => row(w, "functional", "O=S(=O)(N)N", "P-67.1.2.6.1", i ? "read" : "general", ["", "", "", "N", "N'"])),
  row("phosphinic amid(e)", "functional", "O=[PH2]N", "P-67.1.2.6", "general", ["", "P", "N"]),
  row("phosphonic diamid(e)", "functional", "O=[PH](N)N", "P-67.1.2.6", "general", ["", "P", "N", "N'"]),
  row("phosphoric triamid(e)", "functional", "O=P(N)(N)N", "P-67.1.2.6", "general", ["", "", "N", "N'", "N''"]),
  row("phosphorous triamid(e)", "functional", "P(N)(N)N", "P-67.1.2.6", "general", ["", "N", "N'", "N''"]),
  row("phosphono", "prefix", "*P(=O)(O)O", "P-67.1.4.1.1", "preferred"),
  row("phosphoryl", "prefix", "*[PH2]=O", "P-67.1.4.1.1", "preferred", ["P", ""], { filled: 2 }),
  row("phosphinoyl", "prefix", "*[PH2]=O", "P-67.1.4.1.1", "preferred", ["P", ""]),
  row("phosphinyl", "prefix", "*[PH2]=O", "P-67.1.4.1.1", "read", ["P", ""]),
  row("phosphorothioyl", "prefix", "*[PH2]=S", "P-67.1.4.1.1.4", "general", ["P", ""], { filled: 2 }),
  row("borono", "prefix", "*B(O)O", "P-67.1.4.2", "preferred"),
];

/** Parents, groups and acids built on an atom that is not carbon. */
export const OTHERS: Row[] = [...HYDRIDES, ...ROWS, ...OLDER_METAL_NAMES, ...ACIDS, ...THIO_ESTERS, ...DERIVED];

/** The words a name of one such atom is written with, by the atom, its =O, its -O-, its N and its Cl: the acid, and its esters' (P-67.1.1, P-67.1.2.4, P-67.1.3.2, P-68.1.4.1). */
export const ATOM_ACIDS: Record<string, readonly [string, string]> = {
  "P 1 3 0 0": ["phosphoric acid", "phosphate"],
  "P 1 2 0 0": ["phosphonic acid", "phosphonate"],
  "P 1 1 0 0": ["phosphinic acid", "phosphinate"],
  "P 0 3 0 0": ["phosphorous acid", "phosphite"],
  "B 0 3 0 0": ["boric acid", "borate"],
  "B 0 2 0 0": ["boronic acid", "boronate"],
  "S 2 2 0 0": ["sulfuric acid", "sulfate"],
  "P 1 2 1 0": ["phosphoramidic acid", "phosphoramidate"],
  "P 1 1 2 0": ["phosphorodiamidic acid", "phosphorodiamidate"],
  "P 1 1 1 0": ["phosphonamidic acid", "phosphonamidate"],
  "P 1 2 0 1": ["phosphorochloridic acid", "phosphorochloridate"],
  "P 1 1 0 2": ["phosphorodichloridic acid", "phosphorodichloridate"],
  "P 1 1 0 1": ["phosphonochloridic acid", "phosphonochloridate"],
};
/** The same with -CN where those have Cl (P-67.1.2.3.2). */
export const CYANIDIC: Record<string, readonly [string, string]> = {
  "P 1 2 0 1": ["phosphorocyanidic acid", "phosphorocyanidate"],
  "P 1 1 0 1": ["phosphonocyanidic acid", "phosphonocyanidate"],
};
/** The same where no -O- is left: a chloride, and without Cl an amide (P-67.1.2.5.1, P-67.1.2.6.1). */
export const ATOM_DERIVED: Readonly<Record<string, string>> = {
  "P 1 0 3 0": "phosphoric triamide",
  "P 1 0 2 0": "phosphonic diamide",
  "P 1 0 1 0": "phosphinic amide",
  "P 1 0 1 2": "phosphoramidic dichloride",
  "P 1 0 2 1": "phosphorodiamidic chloride",
  "P 1 0 1 1": "phosphonamidic chloride",
  "P 1 0 0 2": "phosphonic dichloride",
  "P 1 0 0 1": "phosphinic chloride",
  "P 0 0 3 0": "phosphorous triamide",
  "P 0 0 0 2": "phosphonous dichloride",
  "P 0 0 0 1": "phosphinous chloride",
};
/** Three esters about P=S (P-67.1.3.2). */
export const THIO_ESTER = "phosphorothioate";
/** What the phosphorus of a group with =O holds beside it where the group has this word: two oxygens, or carbon and hydrogen only (P-67.1.4.1.1.2, P-67.1.4.1.1.3, P-67.1.4.1.1.5). */
export const PHOSPHORUS_GROUPS: Readonly<Record<string, string>> = { phosphoryl: "O", phosphinoyl: "C" };
/** What an ester or an anion says of the OH it keeps, with its number before it (P-67.1.3.1, P-67.1.3.2). */
export const KEPT_HYDROGEN = "hydrogen";
/** An oxide of phosphane, with the ending of a ketone (P-74.2.1.4), and the row Si-O-Si (P-21.2.3.1), as they are written. */
export const PHOSPHANE_OXIDE = "\u03bb5-phosphanone";
export const SILOXANE = "disiloxane";
