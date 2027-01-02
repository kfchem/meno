import type { Row, Status } from "../table";

const row = (word: string, kind: Row["kind"], structure: string, rule: string, status: Status, locants?: readonly string[], more: Partial<Row> = {}): Row => ({ word, kind, structure, rule, status, source: "read", ...(locants ? { locants } : {}), ...more });
/** The hydrides that names are written with too: the others are only read. */
const written = (el: string): Status => (/^(Si|Ge|Sn|Pb|P|As|Sb|B)$/.test(el) ? "preferred" : "general");

/** Hydrides of one atom that is not carbon (P-21.1.1.1; of silicon and its kin the atom is 1 where a suffix brings places of its own, "1,1,1-trimethylsilanamine", P-62.2.1.2, P-68.2.5), and the word of each one's group where it is not made by the rule (P-29.3.1). */
const HYDRIDES: Row[] = [
  ...([["silan(e)", "[SiH4]", "Si"], ["german(e)", "[GeH4]", "Ge"], ["stannan(e)", "[SnH4]", "Sn"], ["plumban(e)", "[PbH4]", "Pb"], ["phosphan(e)", "P", "P"], ["arsan(e)", "[AsH3]", "As"], ["stiban(e)", "[SbH3]", "Sb"], ["boran(e)", "B", "B"]] as const).map(([w, s, l]) => ({ ...row(w, "parent", s, "P-21.1.1.1", written(l), [l]), ...(/^(Si|Ge|Sn|Pb)$/.test(l) ? { also: { 1: l } } : {}) })),
  ...([["silyl", "*[SiH3]", "Si"], ["germyl", "*[GeH3]", "Ge"], ["stannyl", "*[SnH3]", "Sn"], ["plumbyl", "*[PbH3]", "Pb"], ["phosphanyl", "*P", "P"], ["boranyl", "*B", "B"]] as const).map(([w, s, l]) => row(w, "prefix", s, "P-29.3.1", written(l), [l])),
  ...(["phosphin(e)", "arsin(e)"] as const).map((w, i) => row(w, "functional", i ? "[AsH3]" : "P", "P-68.3.2.2", "read", [i ? "As" : "P"])),
  row("phosphino", "prefix", "*P", "P-68.3.2.3.2.2", "read", ["P"]),
  // (the one with a bonding number that is written; every other is read from its parts, P-14.1, P-21.1.2.1)
  row("\u03bb5-phosphan(e)", "parent", "[PH5]", "P-21.1.2.1", "preferred", ["P"]),
  ...([["azan(e)", "N", "N"], ["oxidan(e)", "O", "O"], ["sulfan(e)", "S", "S"], ["selan(e)", "[SeH2]", "Se"], ["tellan(e)", "[TeH2]", "Te"], ["bismuthan(e)", "[BiH3]", "Bi"], ["chloran(e)", "Cl", "Cl"], ["broman(e)", "Br", "Br"], ["iodan(e)", "I", "I"]] as const).map(([w, s, l]) => row(w, "parent", s, "P-21.1.1.1", "general", [l])),
];

/**
 * Rings of phosphorus(V) and nitrogen in turn (P-22.2.6, P-22.2.7) by the names in general use, with a double bond at each phosphorus: the even places, and all the hydrogen, are
 * those of phosphorus. By the letters the word has one double bond, and P(III): `other`, after it.
 */
const PHOSPHAZENES: Row[] = ([["cyclotriphosphazen(e)", 3], ["cyclotetraphosphazen(e)", 4]] as const).map(([w, n]) =>
  row(w, "functional", `N1=[PH2]${"N=[PH2]".repeat(n - 2)}N=[PH2]1`, "P-22.2.6", "read", Array.from({ length: 2 * n }, (_, i) => String(i + 1)), { other: `P1=N${"PN".repeat(n - 2)}PN1` }));
/** What makes, with a number before it, a chain of like atoms (P-21.2.2): "triazane", "tetrasulfane". */
const CHAINED: Row[] = ([["az", "N"], ["phosph", "P"], ["ars", "As"], ["stib", "Sb"], ["bismuth", "Bi"], ["sil", "Si"], ["germ", "Ge"], ["stann", "Sn"], ["plumb", "Pb"], ["oxid", "O"], ["sulf", "S"], ["sel", "Se"], ["tell", "Te"]] as const).map(([w, el]) => row(w, "atom stem", el.length > 1 ? `[${el}]` : el, "P-21.2.2", "general"));
/**
 * The atoms at both ends of a chain of two elements in turn, and those between them (P-21.2.3.1): "disiloxane", "trisilazane", "dithioxane". The ends are of the element that comes later in the
 * order of table 2.4, the other way round from a ring, whose senior atom is said first (P-22.2.2.1.3): so "dithioxane" is no ring, and "oxadithiane" is one.
 */
export const IN_TURN = { ends: ["S", "Se", "Te", "Si", "Ge", "Sn", "Pb", "P", "As", "Sb", "Bi", "B", "Al", "Ga", "In", "Tl"], between: ["O", "S", "Se", "Te", "N"] } as const;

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
  ["arsonic acid", "arsonat(e)", "O=[AsH](O)O", ["", "As", "", ""]],
  ["arsinic acid", "arsinat(e)", "O=[AsH2]O", ["", "As", ""]],
  ["arsonous acid", "arsonit(e)", "[AsH](O)O", ["As", "", ""]],
  ["phosphoric acid", "", "O=P(O)(O)O", undefined],
  ["phosphorous acid", "", "P(O)(O)O", undefined],
  ["sulfuric acid", "", "O=S(=O)(O)O", undefined],
  ["nitric acid", "", "O=[N+]([O-])O", undefined],
  ["boric acid", "borat(e)", "B(O)(O)O", undefined],
  // (one or more OH replaced, P-67.1.2.4)
  ["phosphorochloridic acid", "phosphorochloridat(e)", "O=P(O)(O)Cl", undefined],
  ["phosphorodichloridic acid", "phosphorodichloridat(e)", "O=P(O)(Cl)Cl", undefined],
  ["phosphorocyanidic acid", "phosphorocyanidat(e)", "O=P(O)(O)C#N", undefined],
  ["phosphonocyanidic acid", "phosphonocyanidat(e)", "O=[PH](O)C#N", ["", "P", "", "", ""]],
  ["phosphorofluoridic acid", "phosphorofluoridat(e)", "O=P(O)(O)F", undefined],
  ["phosphorodifluoridic acid", "phosphorodifluoridat(e)", "O=P(O)(F)F", undefined],
  ["phosphonofluoridic acid", "phosphonofluoridat(e)", "O=[PH](O)F", ["", "P", "", ""]],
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
  ["diphosphoric acid", "diphosphat(e)", "O=P(O)(O)OP(=O)(O)O", ["", "", "O1", "O1", "", "", "", "O3", "O3"]],
  ["triphosphoric acid", "triphosphat(e)", "O=P(O)(O)OP(=O)(O)OP(=O)(O)O", ["", "", "O1", "O1", "", "", "", "O3", "", "", "", "O5", "O5"]],
] as [string, string, string, string[] | undefined][]).flatMap(([acid, ester, s, l]) => [
  // (the places of oxygens are for the words of an ester)
  ...(acid ? [row(acid, "functional", s, acid.startsWith("bor") ? "P-68.1.4.1" : acid.startsWith("di") ? "P-67.2.1" : /^sulfam|^phosphor(o|a)|^phosphon(o|a)[a-z]+idic/.test(acid) && acid !== "phosphorous acid" ? "P-67.1.2.4" : "P-67.1.1", "general", l?.some((x) => /^O\d/.test(x)) ? undefined : l)] : []),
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
  ["phosphorochloridothioat(e)", [["S=P(O)(O)Cl", " - - O O -"], ["O=P(O)(S)Cl", " - - O S -"]]],
  ["phosphoramidodithioat(e)", [["S=P(O)(S)N", " - - O S N"], ["O=P(S)(S)N", " - - S S N"]]],
  ["phosphoramidothioat(e)", [["S=P(O)(O)N", " - - O O N"], ["O=P(O)(S)N", " - - O S N"]]],
  ["carbamothioat(e)", [["OC(=S)N", " O - - N"], ["SC(=O)N", " S - - N"]]],
  ["carbamodithioat(e)", [["SC(=S)N", " S - - N"]]],
  ["thiocarbamat(e)", [["OC(=S)N", " O - - N"], ["SC(=O)N", " S - - N"]]],
  ["dithiocarbamat(e)", [["SC(=S)N", " S - - N"]]],
  ["carbonothioat(e)", [["OC(=S)O", " O - - O"], ["OC(=O)S", " O - - S"]]],
  ["carbonodithioat(e)", [["OC(=S)S", " O - - S"], ["SC(=O)S", " S - - S"]]],
  ["carbonotrithioat(e)", [["SC(=S)S", " S - - S"]]],
] as const).map(([w, forms]) => {
  const [first, ...rest] = forms.map(([structure, l]) => ({ structure, locants: l.trim().split(" ").map((x) => (x === "-" ? "" : x)) }));
  return row(w, "functional", first.structure, w.includes("carb") ? "P-65.6.3.3.7.2.1" : "P-67.1.3.2", /^(?:di)?thio/.test(w) ? "read" : w.startsWith("carb") ? "preferred" : "general", first.locants, { ester: true, ...(rest.length ? { swapped: rest } : {}) });
});

/** Carbonic and carbamic acid with sulfur for oxygen (P-65.2.1.2, P-65.2.1.4): a letter says on which element each hydrogen is where it can be on two, and without it the acid is given both ways. */
const CARBON_THIOIC: Row[] = [
  row("carbonazidic acid", "functional", "OC(=O)N=[N+]=[N-]", "P-65.2.1.4", "preferred"),
  // (=NH for the =O, P-65.2.1.3: of the amide's two N the one with the double bond is N', P-66.1.6.1.2.1, P-66.1.6.1.3.2; the names with "iso" are no longer recommended)
  ...([["carbamimidic acid", "carbamimidat(e)", "isoure(a)", "O"], ["carbamimidothioic acid", "carbamimidothioat(e)", "isothioure(a)", "S"]] as const).flatMap(([acid, ester, older, x]) => [
    row(acid, "functional", `${x}C(=N)N`, x === "O" ? "P-66.1.6.1.2.1" : "P-66.1.6.1.3.2", "preferred", ["", "", "N'", "N"]),
    row(ester, "functional", `${x}C(=N)N`, x === "O" ? "P-66.1.6.1.2.1" : "P-66.1.6.1.3.2", "preferred", [x, "", "N'", "N"], { ester: true }),
    row(older, "functional", `${x}C(=N)N`, x === "O" ? "P-66.1.6.1.2.1" : "P-66.1.6.1.3.2", "read", [x, "", "N'", "N"], { also: { "1": "N", "2": x, "3": "N'" } }),
  ]),
  // (and of carbonic acid, its one N the place N: P-65.2.1.3)
  ...([["carbonimidat(e)", "O", "O"], ["carbonimidothioat(e)", "O", "S"], ["carbonimidodithioat(e)", "S", "S"]] as const).map(([w, x, y]) => row(w, "functional", `${x}C(=N)${y}`, "P-65.6.3.3.7.2.1", "preferred", [x, "", "N", y], { ester: true })),
  row("carbonazidat(e)", "functional", "OC(=O)N=[N+]=[N-]", "P-65.2.1.4", "preferred", ["O", "", "", "", "", ""], { ester: true }),
  row("carbamodithioic acid", "functional", "SC(=S)N", "P-65.2.1.2", "preferred", ["", "", "", "N"]),
  row("carbamothioic s-acid", "functional", "SC(=O)N", "P-65.2.1.4", "preferred", ["", "", "", "N"]),
  row("carbamothioic o-acid", "functional", "OC(=S)N", "P-65.2.1.2", "preferred", ["", "", "", "N"]),
  row("carbamothioic acid", "functional", "SC(=O)N", "P-65.2.1.2", "read", ["", "", "", "N"], { swapped: [{ structure: "OC(=S)N" }] }),
  row("carbonothioic s-acid", "functional", "OC(=O)S", "P-65.2.1.2", "preferred"),
  row("carbonothioic o,o-acid", "functional", "OC(=S)O", "P-65.2.1.5", "preferred"),
  row("carbonothioic acid", "functional", "OC(=O)S", "P-65.2.1.2", "read", undefined, { swapped: [{ structure: "OC(=S)O" }] }),
  row("carbonodithioic s,s-acid", "functional", "SC(=O)S", "P-65.2.1.2", "preferred"),
  row("carbonodithioic acid", "functional", "SC(=O)S", "P-65.2.1.2", "read", undefined, { swapped: [{ structure: "OC(=S)S" }] }),
  row("carbonotrithioic acid", "functional", "SC(=S)S", "P-65.2.1.2", "preferred"),
];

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
  row("nitrous amid(e)", "functional", "O=NN", "P-67.1.2.6.3", "general", ["", "", "N"]),
  row("nitramid(e)", "functional", "O=[N+]([O-])N", "P-67.1.2.6.3", "general", ["", "", "", "N"]),
  row("phosphoric triamid(e)", "functional", "O=P(N)(N)N", "P-67.1.2.6", "general", ["", "", "N", "N'", "N''"]),
  row("phosphorous triamid(e)", "functional", "P(N)(N)N", "P-67.1.2.6", "general", ["", "N", "N'", "N''"]),
  row("phosphono", "prefix", "*P(=O)(O)O", "P-67.1.4.1.1", "preferred"),
  row("phosphoryl", "prefix", "*[PH2]=O", "P-67.1.4.1.1", "preferred", ["P", ""], { filled: 2 }),
  row("phosphinoyl", "prefix", "*[PH2]=O", "P-67.1.4.1.1", "preferred", ["P", ""]),
  row("phosphinyl", "prefix", "*[PH2]=O", "P-67.1.4.1.1", "read", ["P", ""]),
  row("phosphorothioyl", "prefix", "*[PH2]=S", "P-67.1.4.1.1.4", "general", ["P", ""], { filled: 2 }),
  row("borono", "prefix", "*B(O)O", "P-67.1.4.2", "preferred"),
];

/** Groups of acids of arsenic, antimony and the halogens (P-67.1.4.1.1, P-67.1.4.5), and esters of acids of silicon, nitrogen and the halogens (P-67.1.3.2), S for an O said before the acid's name (P-67.1.2.4.1.2). */
const MORE_OF_ATOMS: Row[] = [
  row("arsono", "prefix", "*[As](=O)(O)O", "P-67.1.4.1.1", "read"),
  row("stibono", "prefix", "*[Sb](=O)(O)O", "P-67.1.4.1.1", "read"),
  row("arsoryl", "prefix", "*[AsH2]=O", "P-67.1.4.1.1", "read", ["As", ""], { filled: 2 }),
  row("stiboryl", "prefix", "*[SbH2]=O", "P-67.1.4.1.1", "read", ["Sb", ""], { filled: 2 }),
  ...(["Cl", "Br", "I"] as const).flatMap((x, i) => [["osyl", "=O"], ["yl", "(=O)=O"]].map(([w, s]) => row(["chlor", "brom", "iod"][i] + w, "prefix", `*${x}${s}`, "P-67.1.4.5", "read"))).filter((r) => r.word !== "iodosyl"),
  row("silicic acid", "functional", "O[Si](O)(O)O", "P-67.1.1", "read"),
  row("silicat(e)", "functional", "O[Si](O)(O)O", "P-67.1.3.2", "read", undefined, { ester: true }),
  row("thionitrat(e)", "functional", "S[N+](=O)[O-]", "P-67.1.3.2", "read", ["S", "", "", ""], { ester: true }),
  row("thionitrit(e)", "functional", "SN=O", "P-67.1.3.2", "read", ["S", "", ""], { ester: true }),
  ...(["F", "Cl", "Br", "I"] as const).map((x, i) => row(`hypo${["fluor", "chlor", "brom", "iod"][i]}it(e)`, "functional", `O${x}`, "P-67.1.3.2", "read", undefined, { ester: true })),
];

/** Parents, groups and acids built on an atom that is not carbon. */
/** The elements of hydrogen's isotopes (P-82.2.1). */
const HEAVY_HYDROGEN: Row[] = [["deuterium", "[2H][2H]"], ["tritium", "[3H][3H]"]].map(([word, structure]) => row(word, "functional", structure, "P-82.2.1", "read", undefined, { substitution: "none" }));

export const OTHERS: Row[] = [...HYDRIDES, ...HEAVY_HYDROGEN, ...CHAINED, ...PHOSPHAZENES, ...OLDER_METAL_NAMES, ...ACIDS, ...THIO_ESTERS, ...CARBON_THIOIC, ...DERIVED, ...MORE_OF_ATOMS];

/** The words a name of one such atom is written with, by the atom, its =O, its -O-, its N and its Cl: the acid, and its esters' (P-67.1.1, P-67.1.2.4, P-67.1.3.2, P-68.1.4.1). */
export const ATOM_ACIDS: Record<string, readonly [string, string]> = {
  "P 1 3 0 0": ["phosphoric acid", "phosphate"],
  "P 1 2 0 0": ["phosphonic acid", "phosphonate"],
  "P 1 1 0 0": ["phosphinic acid", "phosphinate"],
  "P 0 3 0 0": ["phosphorous acid", "phosphite"],
  "B 0 3 0 0": ["boric acid", "borate"],
  "B 0 2 0 0": ["boronic acid", "boronate"],
  "B 0 1 0 0": ["borinic acid", "borinate"],
  "As 1 2 0 0": ["arsonic acid", "arsonate"],
  "As 1 1 0 0": ["arsinic acid", "arsinate"],
  "As 0 2 0 0": ["arsonous acid", "arsonite"],
  "S 2 2 0 0": ["sulfuric acid", "sulfate"],
  "S 2 1 1 0": ["sulfamic acid", "sulfamate"],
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
  "S 2 0 2 0": "sulfuric diamide",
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
/** What these words say of Cl, and what they say of another halogen in its place (P-67.1.2.3.2). */
export const HALIDIC: Readonly<Record<string, string>> = { Cl: "chlorid", F: "fluorid" };
/** The word of an ester with `n` of its O replaced by S (P-67.1.2.4, P-67.1.3.2): "phosphate", "phosphorodithioate". */
export const THIO_ACIDS = (ester: string, n: number): string => `${ester === "phosphate" ? "phosphor" : ester.slice(0, -3)}o${["", "di", "tri", "tetra"][n - 1]}thioate`;
/** The acids with two and more phosphorus in a row with O, by how many there are, and their esters' (P-67.2.1, P-67.2.5.2, P-106.2). */
export const POLYPHOSPHORIC: Readonly<Record<number, readonly [string, string]>> = { 2: ["diphosphoric acid", "diphosphate"], 3: ["triphosphoric acid", "triphosphate"], 4: ["tetraphosphoric acid", "tetraphosphate"] };
/** What the phosphorus of a group with =O holds beside it where the group has this word: two oxygens, or carbon and hydrogen only (P-67.1.4.1.1.2, P-67.1.4.1.1.3, P-67.1.4.1.1.5). */
export const PHOSPHORUS_GROUPS: Readonly<Record<string, string>> = { phosphoryl: "O", phosphinoyl: "C" };
/** What an ester or an anion says of the OH it keeps, with its number before it (P-67.1.3.1, P-67.1.3.2). */
export const KEPT_HYDROGEN = "hydrogen";
/** An oxide of phosphane, with the ending of a ketone (P-74.2.1.4), and the row Si-O-Si (P-21.2.3.1), as they are written. */
export const PHOSPHANE_OXIDE = "\u03bb5-phosphanone";
export const ARSANE_OXIDE = "\u03bb5-arsanone";
/** Sulfur with =N-, by its =O and =N-: the ending of a ketone where there is an O (P-68.4.3.4, P-68.4.3.6), and of an imine where there is none (P-68.4.3.3, P-68.4.3.5). */
export const SULFUR_IMINES: Readonly<Record<string, string>> = { "1 1 4": "\u03bb4-sulfanone", "1 1 6": "\u03bb6-sulfanone", "2 1 6": "\u03bb6-sulfanedione", "0 1 4": "\u03bb4-sulfanimine", "0 2 6": "\u03bb6-sulfanediimine" };
/** The amides of nitrous and of nitric acid, parents of their own (P-67.1.2.6.3). */
export const NITROUS_AMIDE = "nitrous amide", NITRAMIDE = "nitramide";
export const SILOXANE = "disiloxane";
/** Acids that one group may hold several of, by element, =O, -OH and what the group is joined to: the word for one of them after "bis" (P-65.6.3.3.3.1, P-67.1.1.2). */
export const ALIKE_ACIDS: Readonly<Record<string, string>> = { "P 1 2 O": "dihydrogen phosphate", "S 2 1 O": "hydrogen sulfate", "P 1 2 C": "phosphonic acid", "As 1 2 C": "arsonic acid", "B 0 2 C": "boronic acid" };
/** A sulfonic acid's ending, in the place of which a group held several times has "-yl" (P-29.2), and the two groups with words of their own: methylene and phenylene (P-29.6.1). */
export const SULFONIC_ENDING = "sulfonic acid";
export const HELD_TWICE: readonly (readonly [RegExp, string])[] = [[/^methanediyl$/, "methylene"], [/^benzene-(1,[234])-diyl$/, "$1-phenylene"], [/benzene-(1,[234])-diyl$/, "-$1-phenylene"]];
/** ... and methylene with groups on it, "phenylmethylene". */
export const METHYLENE_WITH_GROUPS: readonly [RegExp, string] = [/methanediyl$/, "methylene"];
/** What joins two places of any parent (P-63.5 (4), P-63.2.2.1.3), or is one more bond between them (P-31.2.4.1). */
export const ON_ANY_PARENT: readonly string[] = ["epoxy", "didehydro"];
/** The numbers a ring's own word takes right before it (P-29.6.2.3), which are then no places of what it stands on: "2-naphthylmyristate". */
export const RING_ENDS: Readonly<Record<string, readonly string[]>> = { naphthyl: ["1", "2"], pyridyl: ["2", "3", "4"], furyl: ["2", "3"], thienyl: ["2", "3"], quinolyl: ["2", "3", "4", "5", "6", "7", "8"], isoquinolyl: ["1", "3", "4", "5", "6", "7", "8"] };
/** ... and what has one place for a ring, the number before which is then the ring's: "1-naphthylacetate". */
export const ONE_PLACE_FOR_RING: readonly string[] = ["acetate", "acetic acid", "acetonitrile", "acetamide", "acetaldehyde"];
/** Groups and compounds with one place for a group, as the words are run together: "1-naphthalenylamino", "1-propylamine", "1,3-benzodioxol-5-ylmethanol". */
export const ONE_PLACE: readonly string[] = ["oxy", "amino", "thio", "sulfanyl", "sulfinyl", "sulfonyl", "carbonyl", "methyl", "methoxy", "amine", "methanol"];
/** Before a name: fluorine in place of every hydrogen on carbon that is not part of the group the name ends in. General use; the rules name each fluorine. */
export const PERFLUORO = "perfluoro";
