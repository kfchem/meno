import type { Row } from "../table";

/**
 * Acids, and two amides and a few compounds named after them, by names in general use: one line for an acid, from which its name, its ester and anion, its acyl
 * group, amide, nitrile and aldehyde are made. They are read and never written. Places are those of the systematic name, which stands beside each
 * in `acidWords.test.ts`.
 */
const RULE = { acid: "P-65.1.1.2.2", ester: "P-65.6.3.2.1", acyl: "P-65.1.7.3.1", amide: "P-66.1.1.1.2", nitrile: "P-66.5.1.2.1", aldehyde: "P-66.6.1.2.1" } as const;
const row = (word: string, kind: Row["kind"], structure: string, rule: string, locants: readonly string[] | undefined, more: Partial<Row> = {}): Row => ({ word, kind, structure, rule, status: "read", source: "calculated", ...(locants ? { locants } : {}), ...more });
const GREEK = ["\u03b1", "\u03b2", "\u03b3", "\u03b4"];
/** The Greek letters of a chain's places, \u03b1 the carbon beside the acid group: "alpha-aminopropionic acid". */
export const byLetter = (locants: readonly string[]): Partial<Row> => {
  const also = Object.fromEntries(GREEK.map((l, i) => [l, String(i + 2)]).filter(([, n]) => locants.includes(n)));
  return Object.keys(also).length && !locants.includes("1") ? { also } : {};
};

const TWO = "C(=O)O";
/**
 * What is named after an acid beside its esters. `rest` is what is on its first OH, and `locants` its places; an acid of two carboxyl groups gives the
 * diamide, the dinitrile and the dialdehyde (P-65.1.2.4).
 */
export function namedAfter(stem: string, rest: string, locants: readonly string[], more: Partial<Row> = {}, but: readonly string[] = []): Row[] {
  const at = rest.lastIndexOf(TWO), two = at > 0;
  const end = (group: string) => (two ? rest.slice(0, at) + group + rest.slice(at + TWO.length) : rest).replace(/^C\(=O\)/, "");
  // (the atoms of the second group are the last three but what stands after it in `rest`)
  const after = two ? rest.slice(at + TWO.length).replace(/[^A-Z]/g, "").length : 0;
  const k = locants.length - after;
  const places = (n: number, last = "") => (two ? [...locants.slice(0, k - 3), ...Array<string>(n - 1).fill(""), last, ...locants.slice(k)] : [...locants]);
  const short = (l: string[]) => ["", l[0], ...l.slice(2)];
  const on = { ...byLetter(locants), ...more };
  return [
    row(`${stem}amid(e)`, "functional", `NC(=O)${end("C(=O)N")}`, RULE.amide, ["N", ...places(3, "N'")], on),
    row(`${stem}onitril(e)`, "functional", `N#C${end("C#N")}`, RULE.nitrile, short(places(2)), on),
    row(`${stem}aldehyd(e)`, "functional", `O=C${end("C=O")}`, RULE.aldehyde, short(places(2)), on),
  ].filter((r) => !but.some((b) => r.word.startsWith(stem + b)));
}

type Acid = [stems: string, rest: string, locants: string, acyl: string, more?: Partial<Row> & { but?: string[]; short?: string }];
const chain = (n: number): [string, string] => [`C(=O)${"C".repeat(n - 1)}`, ["-", "-", ...Array.from({ length: n - 1 }, (_, i) => String(i + 2))].join(" ")];
const two = (n: number): [string, string] => [`C(=O)${"C".repeat(n - 2)}C(=O)O`, ["-", "-", ...Array.from({ length: n - 2 }, (_, i) => String(i + 2)), "-", "-", "-"].join(" ")];
const TRANS = { marks: "\u03b1E" };
/** A dash in `locants`: an atom without a place. `short`: the stem of the amide, the nitrile and the aldehyde where it is not the acid's. */
const ACIDS: Acid[] = [
  ["valer", ...chain(5), "valeryl"],
  ["capro", ...chain(6), "caproyl", { but: ["onitril"] }],
  ["enanth", ...chain(7), "enanthoyl"],
  ["capryl", ...chain(8), "capryloyl caprylyl"],
  ["pelargon", ...chain(9), "pelargonoyl"],
  ["capr", ...chain(10), "", { but: ["amid", "onitril", "aldehyd"] }],
  ["margar", ...chain(17), "margaroyl"],
  ["cerot", ...chain(26), "cerotoyl"],
  ["montan", ...chain(28), "montanoyl"],
  ["meliss", ...chain(30), "melissoyl"],
  ["laccero", ...chain(32), "lacceroyl", { but: ["amid", "onitril", "aldehyd"] }],
  // (the centres of the two are not said by their names, which are those of the mixture at 3 as well)
  ["phytan", "C(=O)CC(C)CCCC(C)CCCC(C)CCCC(C)C", "- - 2 3 - 4 5 6 7 - 8 9 10 11 - 12 13 14 15 - 16", "phytanoyl"],
  ["pristan", "C(=O)C(C)CCCC(C)CCCC(C)CCCC(C)C", "- - 2 - 3 4 5 6 - 7 8 9 10 - 11 12 13 14 - 15", "pristanoyl"],
  ["citramal", "C(=O)C(C)(O)CC(=O)O", "- - 2 - - 3 - - -", "", { but: ["amid", "onitril", "aldehyd"] }],
  ["malonam", "C(=O)CC(=O)N", "- - 2 - - N", "malonamoyl", { but: ["amid", "onitril", "aldehyd"] }],
  ["isovaler", "C(=O)CC(C)C", "- - 2 3 4 -", "isovaleryl"],
  ["isocapro", "C(=O)CCC(C)C", "- - 2 3 4 5 -", "isocaproyl", { but: ["onitril"] }],
  ["croton", "C(=O)C=CC", "- - 2 3 4", "crotonoyl crotonyl", { marks: "2E", but: ["aldehyd"] }],
  ["isocroton", "C(=O)C=CC", "- - 2 3 4", "isocrotonoyl isocrotonyl", { marks: "2Z" }],
  ["tigl", "C(=O)C(C)=CC", "- - 2 - 3 4", "tigloyl tiglyl", { marks: "2E" }],
  ["angel", "C(=O)C(C)=CC", "- - 2 - 3 4", "angeloyl", { marks: "2Z" }],
  ["seneci", "C(=O)C=C(C)C", "- - 2 3 4 -", "senecioyl"],
  ["sorb", "C(=O)C=CC=CC", "- - 2 3 4 5 6", "sorboyl", { marks: "2E,4E" }],
  ["pimel", ...two(7), ""],
  ["suber", ...two(8), ""],
  ["azela", ...two(9), "", { but: ["amid", "onitril", "aldehyd"] }],
  ["sebac", ...two(10), ""],
  ["itacon", "C(=O)C(=C)CC(=O)O", "- - 2 - 3 - - -", ""],
  ["citracon", "C(=O)C(C)=CC(=O)O", "- - 2 - 3 - - -", "", { marks: "2Z" }],
  ["mesacon", "C(=O)C(C)=CC(=O)O", "- - 2 - 3 - - -", "", { marks: "2E" }],
  ["levulin", "C(=O)CCC(=O)C", "- - 2 3 4 - 5", "levulinoyl levulinyl"],
  ["glyoxyl", "C(=O)C=O", "- - 2 -", "glyoxyloyl glyoxylyl", { but: ["onitril", "aldehyd"] }],
  ["glycol", "C(=O)CO", "- - 2 O", "glycoloyl glycolyl"],
  ["picolin", "C(=O)C1=NC=CC=C1", "- - 2 1 6 5 4 3", "picolinoyl"],
  ["pipecol", "C(=O)C1NCCCC1", "- - 2 1 6 5 4 3", "pipecoloyl"],
  ["nipecot", "C(=O)C1CNCCC1", "- - 3 2 1 6 5 4", "nipecotoyl"],
  ["isonipecot", "C(=O)C1CCNCC1", "- - 4 3 2 1 6 5", "isonipecotoyl"],
  ["3-furo", "C(=O)C1=COC=C1", "- - 3 2 1 5 4", "3-furoyl", { short: "3-fur" }],
  ["anthranil", "C(=O)C1=C(N)C=CC=C1", "- - 1 2 N 3 4 5 6", "anthraniloyl anthranilyl", { but: ["aldehyd"] }],
  ["gall", "C(=O)C1=CC(O)=C(O)C(O)=C1", "- - 1 2 3 - 4 - 5 - 6", "galloyl"],
  ["vanill", "C(=O)C1=CC(OC)=C(O)C=C1", "- - 1 2 3 - - 4 - 5 6", "vanilloyl", { but: ["aldehyd"] }],
  ["isovanill", "C(=O)C1=CC(O)=C(OC)C=C1", "- - 1 2 3 - 4 - - 5 6", "isovanilloyl", { but: ["aldehyd"] }],
  ["syring", "C(=O)C1=CC(OC)=C(O)C(OC)=C1", "- - 1 2 3 - - 4 - 5 - - 6", "syringoyl"],
  ["veratr", "C(=O)C1=CC(OC)=C(OC)C=C1", "- - 1 2 3 - - 4 - - 5 6", "veratroyl"],
  ["protocatechu", "C(=O)C1=CC(O)=C(O)C=C1", "- - 1 2 3 - 4 - 5 6", "protocatechuoyl"],
  ["gentis", "C(=O)C1=C(O)C=CC(O)=C1", "- - 1 2 - 3 4 5 - 6", "gentisoyl"],
  ["orsellin", "C(=O)C1=C(O)C=C(O)C=C1C", "- - 1 2 - 3 4 - 5 6 -", "orsellinoyl"],
  ["caffe", "C(=O)C=CC1=CC(O)=C(O)C=C1", "- - \u03b1 \u03b2 1 2 3 - 4 - 5 6", "caffeoyl", { ...TRANS, short: "caffe" }],
  ["ferul", "C(=O)C=CC1=CC(OC)=C(O)C=C1", "- - \u03b1 \u03b2 1 2 3 - - 4 - 5 6", "feruloyl", TRANS],
  ...["hydro", "dihydro"].flatMap((less): Acid[] => [
    [`${less}caffe`, "C(=O)CCC1=CC(O)=C(O)C=C1", "- - \u03b1 \u03b2 1 2 3 - 4 - 5 6", `${less}caffeoyl`],
    [`${less}ferul`, "C(=O)CCC1=CC(OC)=C(O)C=C1", "- - \u03b1 \u03b2 1 2 3 - - 4 - 5 6", `${less}feruloyl`],
    [`${less}sinap`, "C(=O)CCC1=CC(OC)=C(O)C(OC)=C1", "- - \u03b1 \u03b2 1 2 3 - - 4 - 5 - - 6", `${less}sinapoyl`],
  ]),
  ["isoferul", "C(=O)C=CC1=CC(O)=C(OC)C=C1", "- - \u03b1 \u03b2 1 2 3 - 4 - - 5 6", "isoferuloyl", TRANS],
  ["sinap", "C(=O)C=CC1=CC(OC)=C(O)C(OC)=C1", "- - \u03b1 \u03b2 1 2 3 - - 4 - 5 - - 6", "sinapoyl", TRANS],
  ...["p", "4"].map((l): Acid => [`${l}-coumar`, "C(=O)C=CC1=CC=C(O)C=C1", "- - \u03b1 \u03b2 1 2 3 4 - 5 6", `${l}-coumaroyl`, TRANS]),
  ...["m", "3"].map((l): Acid => [`${l}-coumar`, "C(=O)C=CC1=CC(O)=CC=C1", "- - \u03b1 \u03b2 1 2 3 - 4 5 6", `${l}-coumaroyl`, TRANS]),
  ...["o", "2"].map((l): Acid => [`${l}-coumar`, "C(=O)C=CC1=C(O)C=CC=C1", "- - \u03b1 \u03b2 1 2 - 3 4 5 6", `${l}-coumaroyl`, TRANS]),
  ["hippur", "C(=O)CNC(=O)C1=CC=CC=C1", "- - \u03b1 N - - 1 2 3 4 5 6", "hippuroyl hippuryl", { but: ["aldehyd"] }],
  ["orot", "C(=O)C1=CC(=O)NC(=O)N1", "- - 6 5 4 - 3 2 - 1", "orotoyl orotyl"],
  ["trop", "C(=O)C(CO)C1=CC=CC=C1", "- - \u03b1 \u03b2 - 1 2 3 4 5 6", "tropoyl"],
  ["hydratrop", "C(=O)C(C)C1=CC=CC=C1", "- - \u03b1 \u03b2 1 2 3 4 5 6", "hydratropoyl"],
];

const all = (text: string) => text.split(" ").map((l) => (l === "-" ? "" : l));
const KEPT: Row[] = ACIDS.flatMap(([stem, rest, places, acyl, { but, short = stem, ...more } = {}]) => {
  const locants = all(places), on = { ...byLetter(locants), ...more };
  return [
    row(`${stem}ic acid`, "functional", `O${rest}`, RULE.acid, ["", ...locants], on),
    row(`${stem}at(e)`, "functional", `O${rest}`, RULE.ester, ["", ...locants], { ...on, ester: true }),
    ...acyl.split(" ").filter((w) => w).map((w) => row(w, "prefix", `*${rest}`, RULE.acyl, locants, { ...on, acyl: true })),
    ...namedAfter(short, rest, locants, more, but),
  ];
});

/** The aminobenzenesulfonic acids: in the amide, N1 is the amide's nitrogen and N4 (N3, N2) the amine's. */
const SULFANILIC: Row[] = ([["sulfanil", "4", "C1=CC=C(N)C=C1", "1 2 3 4 N 5 6"], ["metanil", "3", "C1=CC(N)=CC=C1", "1 2 3 N 4 5 6"], ["orthanil", "2", "C1=C(N)C=CC=C1", "1 2 N 3 4 5 6"]] as const).flatMap(([stem, n, ring, places]) => {
  const on = all(places), rule = "P-65.3.1";
  return [
    row(`${stem}ic acid`, "functional", `OS(=O)(=O)${ring}`, rule, ["", "", "", "", ...on]),
    row(`${stem}at(e)`, "functional", `OS(=O)(=O)${ring}`, rule, ["", "", "", "", ...on], { ester: true }),
    row(`${stem}yl`, "prefix", `*S(=O)(=O)${ring}`, rule, ["", "", "", ...on]),
    row(`${stem}amid(e)`, "functional", `NS(=O)(=O)${ring}`, "P-66.1.1.1.2", ["N1", "", "", "", ...on.map((l) => (l === "N" ? `N${n}` : l))]),
  ];
});

/** Alcohols' groups by the acid with as many carbons. */
const FATTY: Row[] = ([["lauryl", 12], ["myristyl", 14], ["cetyl", 16], ["stearyl", 18], ["arachidyl", 20], ["behenyl", 22]] as const).map(([w, n]) => row(w, "prefix", `*${"C".repeat(n)}`, "P-29.6.3", Array.from({ length: n }, (_, i) => String(i + 1))));

const CARNITINE = (centre: string) => `C[N+](C)(C)C${centre}(O)CC(=O)[O-]`;
const AT = ["", "N", "", "", "4", "3", "O", "2", "1", "", ""];
const OTHERS: Row[] = [
  row("capronitril(e)", "functional", "N#CCCCCC", RULE.nitrile, ["", "1", "2", "3", "4", "5", "6"]),
  row("caprinoyl", "prefix", ...[`*${chain(10)[0]}`, RULE.acyl, all(chain(10)[1])] as const, { acyl: true }),
  row("acrolein", "functional", "O=CC=C", RULE.aldehyde, ["", "1", "2", "3"]),
  row("methacrolein", "functional", "O=CC(C)=C", RULE.aldehyde, ["", "1", "2", "", "3"]),
  row("taurin(e)", "functional", "OS(=O)(=O)CCN", "P-65.3.1", ["", "", "", "", "1", "2", "N"]),
  row("homotaurin(e)", "functional", "OS(=O)(=O)CCCN", "P-65.3.1", ["", "", "", "", "1", "2", "3", "N"]),
  row("hypotaurin(e)", "functional", "OS(=O)CCN", "P-65.3.1", ["", "", "", "1", "2", "N"]),
  row("hydantoin", "functional", "O=C1CNC(=O)N1", "P-66.2.1", ["", "4", "5", "1", "2", "", "3"]),
  row("barbituric acid", "functional", "O=C1CC(=O)NC(=O)N1", "P-66.2.1", ["", "6", "5", "4", "", "3", "2", "", "1"]),
  row("1,4-naphthoquinon(e)", "functional", "O=C1C=CC(=O)C2=CC=CC=C12", "P-64.2.1.2", ["", "1", "2", "3", "4", "", "", "5", "6", "7", "8", ""]),
  row("1,2-naphthoquinon(e)", "functional", "O=C1C(=O)C=CC2=CC=CC=C12", "P-64.2.1.2", ["", "1", "2", "", "3", "4", "", "5", "6", "7", "8", ""]),
  row("glutathion(e)", "functional", "N[C@@H](CCC(=O)N[C@@H](CS)C(=O)NCC(=O)O)C(=O)O", "P-103.3", ["N", "", "", "", "", "", "", "", "", "S"].concat(Array<string>(10).fill("")), { spatial: true }),
  row("carnitin(e)", "functional", CARNITINE("C"), "P-74.1.1", AT),
  row("l-carnitin(e)", "functional", CARNITINE("[C@H]"), "P-74.1.1", AT, { spatial: true }),
  row("d-carnitin(e)", "functional", CARNITINE("[C@@H]"), "P-74.1.1", AT, { spatial: true }),
  // (the amine in place of its hydroxy group, not a second group beside it)
  row("aminocarnitin(e)", "functional", "C[N+](C)(C)CC(N)CC(=O)[O-]", "P-74.1.1", ["", "", "", "", "4", "3", "N", "2", "1", "", ""]),
  row("keto", "prefix", "*=O", "P-64.5", undefined),
  row("mercaptan", "class", "*S", "P-63.1.5", undefined),
  ...[["fluoranyl", "F"], ["chloranyl", "Cl"], ["bromanyl", "Br"], ["iodanyl", "I"]].map(([w, el]) => row(w, "prefix", `*${el}`, "P-29.3.1", undefined)),
  row("oxidanyl", "prefix", "*O", "P-29.3.1", undefined),
];

export const ACID_WORDS: Row[] = [...KEPT, ...SULFANILIC, ...FATTY, ...OTHERS];
