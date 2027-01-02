import type { Row } from "../table";
import { byLetter, namedAfter } from "./acidWords";
import { SEVERAL } from "./naturalNames";

const RING = "C1=CC=CC=C1";
const SIX = ["1", "2", "3", "4", "5", "6"];
type More = Partial<Row>;
/** Words of the older rules and of everyday use: read, and never written. */
export const old = (word: string, kind: Row["kind"], structure: string, rule: string, locants?: readonly string[], more: More = {}): Row => ({ word, kind, structure, rule, status: "read", source: "calculated", ...(locants ? { locants } : {}), ...more });
export const none = { substitution: "none" } as const;

/** Drugs that are a base on a sugar, the sugar's places primed: the base's places take no group here. */
const ON_SUGAR: Row[] = [
  old("cytarabin(e)", "functional", "NC1=NC(=O)N(C=C1)C1OC(CO)C(O)C1O", "P-101.1", ["", "", "", "", "", "", "", "", "1'", "", "4'", "5'", "", "3'", "", "2'", ""], { marks: "1'R,2'S,3'S,4'R", ...none }),
  old("gemcitabin(e)", "functional", "NC1=NC(=O)N(C=C1)C1OC(CO)C(O)C1(F)F", "P-101.1", ["", "", "", "", "", "", "", "", "1'", "", "4'", "5'", "", "3'", "", "2'", "", ""], { marks: "1'R,3'R,4'R", ...none }),
  old("ribavirin", "functional", "NC(=O)C1=NN(C=N1)C1OC(CO)C(O)C1O", "P-101.1", ["", "", "", "", "", "", "", "", "1'", "", "4'", "5'", "", "3'", "", "2'", ""], { marks: "1'R,2'R,3'S,4'R", ...none }),
];

const HYDROCARBONS: Row[] = [
  old("ethylen(e)", "functional", "C=C", "P-31.1.2.1", undefined, none),
  old("propylen(e)", "functional", "C=CC", "P-31.1.2.1", undefined, none),
  old("chloroform", "functional", "C(Cl)(Cl)Cl", "P-61.3.1", undefined, none),
  old("carbon tetrachloride", "functional", "C(Cl)(Cl)(Cl)Cl", "P-61.3.1", undefined, none),
  old("cumen(e)", "functional", "CC(C)C1=CC=CC=C1", "P-22.1.3", undefined, none),
  old("p-cymen(e)", "functional", "CC1=CC=C(C(C)C)C=C1", "P-22.1.3", undefined, none),
  old("isobuten(e)", "functional", "CC(=C)C", "P-31.1.2.1", undefined, none),
  old("p-terphenyl", "functional", "C1=CC=CC=C1C1=CC=C(C=C1)C1=CC=CC=C1", "P-28.3.2", undefined, none),
  old("methylene chlorid(e)", "functional", "C(Cl)Cl", "P-61.3.1", undefined, none),
  old("ethylene dichlorid(e)", "functional", "ClCCCl", "P-61.3.1", undefined, none),
  old("trichloroethylen(e)", "functional", "ClC=C(Cl)Cl", "P-61.3.1", undefined, none),
  old("ethyl ether", "functional", "CCOCC", "P-63.2.4.1", undefined, none),
  old("carbon tetrabromide", "functional", "C(Br)(Br)(Br)Br", "P-61.3.1", undefined, none),
];

const AROUND = (...first: string[]) => (...last: string[]) => [...first, "5", "6", "7", "8", "8a", ...last];
const FIVE = (...first: string[]) => (...last: string[]) => [...first, "3a", "4", "5", "6", "7", "7a", ...last];
/** Rings with some of their hydrogen in the name: the fused names with hydro prefixes are the preferred ones. */
const PART: Row[] = [
  old("tetralin", "parent", "C1CCC2=CC=CC=C2C1", "P-31.2.3", AROUND("2", "3", "4", "4a")("1")),
  old("decalin", "parent", "C1CCC2CCCCC2C1", "P-31.2.3", AROUND("2", "3", "4", "4a")("1")),
  old("indan(e)", "parent", "C1CC2=CC=CC=C2C1", "P-31.2.3.3.1", FIVE("2", "3")("1")),
  old("indolin(e)", "parent", "C1CC2=CC=CC=C2N1", "P-31.2.3.3.1", FIVE("2", "3")("1")),
  old("isoindolin(e)", "parent", "C1NCC2=CC=CC=C12", "P-31.2.3.3.1", FIVE("1", "2", "3")()),
  old("chroman(e)", "parent", "C1CC2=CC=CC=C2OC1", "P-31.2.3.3.1", AROUND("3", "4", "4a")("1", "2")),
  old("isochroman(e)", "parent", "C1CC2=CC=CC=C2CO1", "P-31.2.3.3.1", AROUND("3", "4", "4a")("1", "2")),
  old("1-tetralone", "functional", "O=C1CCCC2=CC=CC=C12", "P-14.7.2", AROUND("", "1", "2", "3", "4", "4a")()),
  old("2-tetralone", "functional", "O=C1CCC2=CC=CC=C2C1", "P-14.7.2", AROUND("", "2", "3", "4", "4a")("1")),
  old("1-indanone", "functional", "O=C1CCC2=CC=CC=C12", "P-14.7.2", FIVE("", "1", "2", "3")()),
  old("2-indanone", "functional", "O=C1CC2=CC=CC=C2C1", "P-14.7.2", FIVE("", "2", "3")("1")),
];
/** Two toluenes joined: the places of the join and of the methyl groups are the same two, whichever ring carbon is 1. */
const BITOLYL: Row = { word: "bitolyl", kind: "functional", isomers: { "2,2'": "CC1=C(C=CC=C1)C1=C(C)C=CC=C1", "3,3'": "CC1=CC(=CC=C1)C1=CC(C)=CC=C1", "4,4'": "CC1=CC=C(C=C1)C1=CC=C(C)C=C1" }, ...none, rule: "P-28.2.1", status: "read", source: "calculated" };

/** Alcohols, phenols and a thiol. */
const ALCOHOLS: Row[] = [
  old("isopropanol", "functional", "CC(O)C", "P-63.1.2", undefined, none),
  old("isobutanol", "functional", "CC(C)CO", "P-63.1.2", undefined, none),
  old("sec-butanol", "functional", "CCC(O)C", "P-63.1.2", undefined, none),
  old("tert-butanol", "functional", "CC(C)(O)C", "P-63.1.2", undefined, none),
  old("t-butanol", "functional", "CC(C)(O)C", "P-63.1.2", undefined, none),
  old("propylene glycol", "functional", "CC(O)CO", "P-63.1.1.2", undefined, none),
  old("catechol", "functional", "OC1=C(O)C=CC=C1", "P-63.1.1.2", ["", "1", "2", "", "3", "4", "5", "6"]),
  old("1-naphthol", "functional", "OC1=CC=CC2=CC=CC=C12", "P-63.1.1.2", ["", "1", "2", "3", "4", "", "5", "6", "7", "8", ""]),
  old("2-naphthol", "functional", "OC1=CC2=CC=CC=C2C=C1", "P-63.1.1.2", ["", "2", "1", "", "8", "7", "6", "5", "", "4", "3"]),
  // (with their anions: not the rings of thiophene and selenophene with an "ol" or "olate" at a place left out)
  ...([["thio", "S"], ["seleno", "Se"], ["telluro", "Te"]] as const).flatMap(([word, el]) => [
    old(`${word}phenol`, "functional", `${el === "S" ? el : `[${el}H]`}${RING}`, "P-63.1.5", ["", ...SIX]),
    ...["olate", "oxide"].map((end) => old(`${word}phen${end}`, "functional", `[${el}-]${RING}`, "P-72.2.2.2.2", ["", ...SIX], { ion: "anion" })),
  ]),
];

/** Amines and the bases made of them; a group on nitrogen has the letter. */
const AMINES: Row[] = [
  old("o-toluidin(e)", "functional", `N${RING}C`, "P-62.2.1.1.2", ["N", "1", "6", "5", "4", "3", "2", ""]),
  old("m-toluidin(e)", "functional", "NC1=CC=CC(C)=C1", "P-62.2.1.1.2", ["N", "1", "6", "5", "4", "3", "", "2"]),
  old("p-toluidin(e)", "functional", "NC1=CC=C(C)C=C1", "P-62.2.1.1.2", ["N", "1", "2", "3", "4", "", "5", "6"]),
  old("o-anisidin(e)", "functional", `N${RING}OC`, "P-62.2.1.1.2", ["N", "1", "6", "5", "4", "3", "2", "", ""]),
  old("m-anisidin(e)", "functional", "NC1=CC=CC(OC)=C1", "P-62.2.1.1.2", ["N", "1", "6", "5", "4", "3", "", "", "2"]),
  old("p-anisidin(e)", "functional", "NC1=CC=C(OC)C=C1", "P-62.2.1.1.2", ["N", "1", "2", "3", "4", "", "", "5", "6"]),
  old("o-phenylenediamin(e)", "functional", `N${RING}N`, "P-62.2.4.1.1", ["N", "1", "6", "5", "4", "3", "2", "N'"]),
  old("m-phenylenediamin(e)", "functional", "NC1=CC=CC(N)=C1", "P-62.2.4.1.1", ["N", "1", "6", "5", "4", "3", "N'", "2"]),
  old("p-phenylenediamin(e)", "functional", "NC1=CC=C(N)C=C1", "P-62.2.4.1.1", ["N", "1", "2", "3", "4", "N'", "5", "6"]),
  old("ethylenediamin(e)", "functional", "NCCN", "P-62.2.4.1.1", ["N", "1", "2", "N'"]),
  old("hexamethylenediamin(e)", "functional", "NCCCCCCN", "P-62.2.4.1.1", ["N", "1", "2", "3", "4", "5", "6", "N'"]),
  old("ethanolamin(e)", "functional", "NCCO", "P-62.2.1.2", ["N", "", "", ""]),
  old("diethanolamin(e)", "functional", "N(CCO)CCO", "P-62.2.1.2", ["N", "", "", "", "", "", ""]),
  old("triethanolamin(e)", "functional", "N(CCO)(CCO)CCO", "P-62.2.1.2", undefined, none),
  old("hydrazin(e)", "functional", "NN", "P-68.3.1.2.1", ["1", "2"], { also: { N: "1", "N'": "2" } }),
  old("carbodiimid(e)", "functional", "N=C=N", "P-62.3.1.4", ["N", "", "N'"], { also: { "1": "N", "3": "N'" } }),
  { word: "lutidin(e)", kind: "functional", isomers: { "2,3": "CC1=C(C)C=CC=N1", "2,4": "CC1=CC(C)=CC=N1", "2,5": "CC1=CC=C(C)C=N1", "2,6": "CC1=CC=CC(C)=N1", "3,4": "CC1=C(C)C=NC=C1", "3,5": "CC1=CC(C)=CN=C1" }, ...none, rule: "P-25.2.1", status: "read", source: "calculated" },
  { word: "picolin(e)", kind: "functional", isomers: { "2": "CC1=CC=CC=N1", "3": "CC1=CC=CN=C1", "4": "CC1=CC=NC=C1" }, ...none, rule: "P-25.2.1", status: "read", source: "calculated" },
];

const CARBONYL: Row[] = [
  old("vanillin", "functional", "O=CC1=CC(OC)=C(O)C=C1", "P-66.6.1.2.1", ["", "", "1", "2", "3", "", "", "4", "", "5", "6"], none),
  old("propionaldehyd(e)", "functional", "O=CCC", "P-66.6.1.2.1", ["", "1", "2", "3"]),
  old("butyraldehyd(e)", "functional", "O=CCCC", "P-66.6.1.2.1", ["", "1", "2", "3", "4"]),
  old("isobutyraldehyd(e)", "functional", "O=CC(C)C", "P-66.6.1.2.1", undefined, none),
  old("salicylaldehyd(e)", "functional", "O=CC1=C(O)C=CC=C1", "P-66.6.1.2.1", ["", "", "1", "2", "", "3", "4", "5", "6"]),
  ...([["o", `O=C${RING}OC`], ["m", "O=CC1=CC=CC(OC)=C1"], ["p", "O=CC1=CC=C(OC)C=C1"]] as const).map(([l, s]) => old(`${l}-anisaldehyd(e)`, "functional", s, "P-66.6.1.2.1", undefined, none)),
  old("o-benzoquinon(e)", "functional", "O=C1C(=O)C=CC=C1", "P-64.2.1.2", undefined, none),
  old("p-benzoquinon(e)", "functional", "O=C1C=CC(=O)C=C1", "P-64.2.1.2", ["", "1", "2", "3", "4", "", "5", "6"]),
  old("anthraquinon(e)", "functional", "O=C1C2=CC=CC=C2C(=O)C2=CC=CC=C12", "P-64.2.1.2", ["", "9", "", "1", "2", "3", "4", "", "10", "", "", "5", "6", "7", "8", ""]),
  // (a ring's ketone by the older word: the place before it is the ketone's)
  { word: "pyrrolidon(e)", kind: "functional", isomers: { "2": "O=C1NCCC1", "3": "O=C1CNCC1" }, rule: "P-64.3.1", status: "read", source: "calculated", substitution: "none" },
  { word: "piperidon(e)", kind: "functional", isomers: { "2": "O=C1NCCCC1", "3": "O=C1CNCCC1", "4": "O=C1CCNCC1" }, rule: "P-64.3.1", status: "read", source: "calculated", substitution: "none" },
  old("2-pyrrolidon(e)", "functional", "O=C1NCCC1", "P-64.3.1", ["", "2", "1", "5", "4", "3"]),
  old("2-piperidon(e)", "functional", "O=C1NCCCC1", "P-64.3.1", ["", "2", "1", "6", "5", "4", "3"]),
  old("4-piperidon(e)", "functional", "O=C1CCNCC1", "P-64.3.1", ["", "4", "3", "2", "1", "6", "5"]),
  old("2-pyridon(e)", "functional", "O=C1NC=CC=C1", "P-64.3.1", ["", "2", "1", "6", "5", "4", "3"]),
  old("4-pyridon(e)", "functional", "O=C1C=CNC=C1", "P-64.3.1", ["", "4", "3", "2", "1", "6", "5"]),
  old("acetanilid(e)", "functional", `N(${RING})C(=O)C`, "P-66.1.1.3.4", ["N", ...SIX.map((l) => `${l}'`), "", "", "2"]),
  old("succinimid(e)", "functional", "O=C1NC(=O)CC1", "P-66.2.1", ["", "2", "1", "5", "", "4", "3"], { also: { N: "1" } }),
  old("maleimid(e)", "functional", "O=C1NC(=O)C=C1", "P-66.2.1", ["", "2", "1", "5", "", "4", "3"], { also: { N: "1" } }),
  // (as groups they are held by nitrogen, where no number says a carbon)
  ...["o", "yl"].flatMap((end) => [
    old(`succinimid${end}`, "prefix", "*N1C(=O)CCC1=O", "P-66.2.1", ["1", "2", "", "3", "4", "5", ""]),
    old(`maleimid${end}`, "prefix", "*N1C(=O)C=CC1=O", "P-66.2.1", ["1", "2", "", "3", "4", "5", ""]),
    old(`phthalimid${end}`, "prefix", "*N1C(=O)C2=CC=CC=C2C1=O", "P-66.2.1", ["2", "1", "", "", "7", "6", "5", "4", "", "3", ""]),
  ]),
  old("phthalimid(e)", "functional", "O=C1NC(=O)C2=CC=CC=C21", "P-66.2.1", ["", "1", "2", "3", "", "", "4", "5", "6", "7", ""], {
    also: { N: "2" },
    // (the places of phthalic acid, as its anhydride has them, P-65.7.7.1: the rules show this word with a group on nitrogen only, so both are read)
    otherLocants: ["", "", "N", "", "", "", "3", "4", "5", "6", ""],
  }),
  old("diazoaminobenzen(e)", "functional", `N(${RING})N=N${RING}`, "P-68.3.1.4.2", ["N", ...Array<string>(14).fill("")]),
  old("acrylonitril(e)", "functional", "N#CC=C", "P-66.5.1.2.1", ["", "", "2", "3"]),
  old("propionitril(e)", "functional", "N#CCC", "P-66.5.1.2.1", ["", "", "2", "3"]),
  old("malononitril(e)", "functional", "N#CCC#N", "P-66.5.1.2.1", ["", "", "2", "", ""]),
  old("succinonitril(e)", "functional", "N#CCCC#N", "P-66.5.1.2.1", ["", "", "2", "3", "", ""]),
  old("acrylamid(e)", "functional", "NC(=O)C=C", "P-66.1.1.1.2.1", ["N", "", "", "2", "3"]),
  old("caprolactam", "functional", "O=C1NCCCCC1", "P-66.1.5.1", ["", "", "N", "", "", "", "", ""]),
  old("selenourea", "functional", "NC(=[Se])N", "P-66.1.6.1.3", ["N", "", "", "N'"], { also: { "1": "N", "3": "N'" } }),
  old("thioformamide", "functional", "NC=S", "P-66.1.4.1.2", ["N", "", ""]),
  old("thioacetamide", "functional", "NC(=S)C", "P-66.1.4.1.2", ["N", "", "", "2"]),
  old("thiobenzamide", "functional", "NC(=S)c1ccccc1", "P-66.1.4.1.2", ["N", "", "", "1", "2", "3", "4", "5", "6"]),
  old("semicarbazide", "functional", "NNC(=O)N", "P-68.3.1.2.4", ["1", "2", "3", "", "4"]),
  old("thiosemicarbazide", "functional", "NNC(=S)N", "P-68.3.1.2.4", ["1", "2", "3", "", "4"]),
  old("oxalyl chlorid(e)", "functional", "ClC(=O)C(=O)Cl", "P-65.5.1", undefined, none),
  old("tosyl chlorid(e)", "functional", "ClS(=O)(=O)C1=CC=C(C)C=C1", "P-65.5.1", undefined, none),
  // (drawn from its middle carbon, where a group without a number is first meant)
  old("acetylaceton(e)", "functional", "C(C(=O)C)C(=O)C", "P-64.2.2.1", ["3", "2", "", "1", "4", "", "5"], { begins: true }),
  old("hexafluoroacetylaceton(e)", "functional", "FC(F)(F)C(=O)CC(=O)C(F)(F)F", "P-64.2.2.1", undefined, none),
  old("acetylsalicylic acid", "functional", "OC(=O)C1=C(OC(=O)C)C=CC=C1", "P-65.1.1.2.2", ["", "", "", "1", "2", "", "", "", "", "3", "4", "5", "6"]),
  // (no group goes on these: "5-bromoacetylsalicylamide" is the bromoacetyl group's)
  old("acetylsalicylat(e)", "functional", "OC(=O)C1=C(OC(=O)C)C=CC=C1", "P-65.6.3.2.1", undefined, { ...none, ester: true }),
  old("acetylsalicyloyl", "prefix", "*C(=O)C1=C(OC(=O)C)C=CC=C1", "P-65.1.7.3.1", ["", "", "1", "2", "", "", "", "", "3", "4", "5", "6"], { acyl: true }),
  old("acetylsalicylamid(e)", "functional", "NC(=O)C1=C(OC(=O)C)C=CC=C1", "P-66.1.1.1.2", undefined, none),
  old("acetylsalicyloyl chlorid(e)", "functional", "ClC(=O)C1=C(OC(=O)C)C=CC=C1", "P-65.5.1", ["", "", "", "1", "2", "", "", "", "", "3", "4", "5", "6"]),
  old("sulfolan(e)", "functional", "O=S1(=O)CCCC1", "P-63.6", ["", "1", "", "2", "3", "4", "5"]),
  old("saccharin", "functional", "O=C1NS(=O)(=O)C2=CC=CC=C12", "P-66.2.1", ["", "3", "2", "1", "", "", "", "7", "6", "5", "4", ""], { also: { N: "2" } }),
  old("ethylene carbonat(e)", "functional", "O=C1OCCO1", "P-65.6.3.5", undefined, none),
  old("propylene carbonat(e)", "functional", "O=C1OC(C)CO1", "P-65.6.3.5", undefined, none),
];

/** Words that have a row of their own. */
const NO_MORE: Readonly<Record<string, readonly string[]>> = { isobutyr: ["aldehyd"], salicyl: ["amid", "aldehyd"], acetoacet: ["amid"] };
/** Acids by what is on the hydroxy group, with their esters and, where there is one in use, the acyl group. */
const ACIDS: Row[] = (
  [
    ["pival", "C(=O)C(C)(C)C", "P-65.1.1.2.2", "pivaloyl", ["", "", "2", "3", "", ""]],
    ["isobutyr", "C(=O)C(C)C", "P-65.1.1.2.2", "isobutyryl", ["", "", "2", "3", ""]],
    ["salicyl", "C(=O)C1=C(O)C=CC=C1", "P-65.1.1.2.3", null, ["", "", "1", "2", "", "3", "4", "5", "6"]],
    ["2-furo", "C(=O)C1=CC=CO1", "P-65.1.1.2.1", "2-furoyl", ["", "", "2", "3", "4", "5", "1"]],
    ["1-naphtho", "C(=O)C1=CC=CC2=CC=CC=C12", "P-65.1.1.2.2", "1-naphthoyl", ["", "", "1", "2", "3", "4", "", "5", "6", "7", "8", ""]],
    ["2-naphtho", "C(=O)C1=CC2=CC=CC=C2C=C1", "P-65.1.1.2.2", "2-naphthoyl", ["", "", "2", "1", "", "8", "7", "6", "5", "", "4", "3"]],
    ["o-tolu", "C(=O)C1=C(C)C=CC=C1", "P-65.1.1.2.2", "o-toluoyl", ["", "", "1", "2", "", "3", "4", "5", "6"]],
    ["m-tolu", "C(=O)C1=CC=CC(C)=C1", "P-65.1.1.2.2", "m-toluoyl", ["", "", "1", "6", "5", "4", "3", "", "2"]],
    ["p-tolu", "C(=O)C1=CC=C(C)C=C1", "P-65.1.1.2.2", "p-toluoyl", ["", "", "1", "2", "3", "4", "", "5", "6"]],
    ["o-anis", "C(=O)C1=C(OC)C=CC=C1", "P-65.1.1.2.2", null],
    ["p-anis", "C(=O)C1=CC=C(OC)C=C1", "P-65.1.1.2.2", null],
    ["acetoacet", "C(=O)CC(=O)C", "P-65.1.1.2.3", "acetoacetyl", ["", "", "2", "3", "", "4"]],
    ["chloroform", "C(=O)Cl", "P-65.2.1.4", null],
    ["dicarbon", "C(=O)OC(=O)O", "P-65.2.3.1", null],
    ["carbaz", "C(=O)NN", "P-65.2.1.3", null, ["", "", "2", "3"]],
    ["acetylenedicarboxyl", "C(=O)C#CC(=O)O", "P-65.1.2.4", null],
    ["azodicarboxyl", "C(=O)N=NC(=O)O", "P-65.2.1.3", null],
  ] as [string, string, string, string | null, string[]?][]
).flatMap(([stem, rest, rule, acyl, locants]) => {
  // (dicarbonic acid is the name it has: P-65.2.3)
  const more = { ...(locants ? byLetter(locants) : none), ...(stem === "dicarbon" ? { status: "preferred" as const } : {}) };
  const on = locants && ["", ...locants];
  return [old(`${stem}ic acid`, "functional", `O${rest}`, rule, on, more), old(`${stem}at(e)`, "functional", `O${rest}`, rule, on, { ...more, ester: true }), ...(acyl ? [old(acyl, "prefix", `*${rest}`, rule, locants, more)] : []), ...(locants && stem !== "carbaz" ? namedAfter(stem.replace(/o$/, ""), rest, locants, {}, NO_MORE[stem]) : [])];
});

/** Acids with one oxygen atom more (P-65.1.4), by the older prefix too; an acid of boron. */
const OTHER_ACIDS: Row[] = [
  ...["peroxybenzoic acid", "perbenzoic acid"].map((w) => old(w, "functional", `OOC(=O)${RING}`, "P-65.1.4", ["", "", "", "", ...SIX])),
  ...["peroxyacetic acid", "peracetic acid"].map((w) => old(w, "functional", "OOC(=O)C", "P-65.1.4", ["", "", "", "", "2"])),
  ...["peroxyformic acid", "performic acid"].map((w) => old(w, "functional", "OOC=O", "P-65.1.4.1")),
  old("monoperoxyphthalic acid", "functional", "OOC(=O)C1=CC=CC=C1C(=O)O", "P-65.1.4.2"),
];

/** Parents whose atom is not carbon (P-21.1.1), and the metal a group is on (P-69.3). */
const OTHER_PARENTS: Row[] = [
  old("phosphoramid(e)", "functional", "NP(=O)(N)N", "P-67.1.2.6", ["N", "", "", "N'", "N''"]),
  old("lithium", "functional", "[LiH]", "P-69.3", ["*"], { needs: "a group" }),
];

const GROUPS: Row[] = [
  old("vinyl", "prefix", "*C=C", "P-32.3", ["1", "2"]),
  old("allyl", "prefix", "*CC=C", "P-32.3", ["1", "2", "3"]),
  // (P-65.3.2.3)
  old("sulfino", "prefix", "*S(=O)O", "P-65.3.2.3"),
  old("selenino", "prefix", "*[Se](=O)O", "P-65.3.2.3"),
  ...["ethylenimino", "ethyleneimino"].map((w) => old(w, "prefix", "*N1CC1", "P-29.3.3", ["1", "2", "3"])),
  ...["gamma,gamma-dimethylallyl", "\u03b3,\u03b3-dimethylallyl"].map((w) => old(w, "prefix", "*CC=C(C)C", "P-32.3", ["1", "2", "3", "4", ""])),
  old("dimethylallyl", "prefix", "*CC=C(C)C", "P-32.3", ["1", "2", "3", "4", ""], { united: true }),
  old("prenyl", "prefix", "*CC=C(C)C", "P-32.3", ["1", "2", "3", "4", ""]),
  old("propargyl", "prefix", "*CC#C", "P-32.3", undefined, none),
  old("hydrazino", "prefix", "*NN", "P-68.3.1.2.1", ["1", "2"]),
  old("diazo", "prefix", "*=[N+]=[N-]", "P-61.4"),
];

/** Class names beside those of P-15.2: esters of acids that have no carbon, or whose acid is not known by itself. */
const CLASSES: Row[] = [
  old("cyanid(e)", "class", "*C#N", "P-15.2"),
  old("hydrazid(e)", "class", "*NN", "P-66.3.1.1"),
  old("hydroperoxid(e)", "class", "*OO", "P-63.4.1"),
  old("sulfat(e)", "class", "*OS(=O)(=O)O*", "P-67.1.3.2", undefined, { fewer: ["*OS(=O)(=O)O"] }),
  old("phosphat(e)", "class", "*OP(=O)(O*)O*", "P-67.1.3.2", undefined, { fewer: ["*OP(=O)(O)O*", "*OP(=O)(O)O"] }),
  old("diphosphat(e)", "class", "*OP(=O)(O*)OP(=O)(O*)O*", "P-67.1.3.2", undefined, { fewer: ["*OP(=O)(O)OP(=O)(O)O"] }),
  // (two groups on it: the compound with its hydrogen on phosphorus, and the one with an OH: the name does not say which)
  old("phosphit(e)", "class", "*OP(O*)O*", "P-67.1.3.2", undefined, { fewer: ["*O[PH](=O)O*", "*OP(O)O*"] }),
  old("orthoformat(e)", "class", "*OC(O*)O*", "P-15.2"),
  old("orthoacetat(e)", "class", "*OC(C)(O*)O*", "P-15.2"),
];

const IONS: Row[] = [
  old("bitartrat(e)", "salt", "OC(=O)C(O)C(O)C(=O)[O-]", "P-65.6.2.3.2", undefined, { ion: "anion" }),
  ...["hydrogencarbonat(e)", "bicarbonat(e)"].map((w) => old(w, "salt", "[O-]C(=O)O", "P-65.6.2.3.2", undefined, { ion: "anion" })),
  old("hydrid(e)", "salt", "[H-]", "P-77.1.1", undefined, { ion: "anion", status: "general" }),
  ...([["deuterid(e)", "[2H-]"], ["tritid(e)", "[3H-]"]] as const).map(([w, s]) => old(w, "salt", s, "P-81.3", undefined, { ion: "anion", status: "general" })),
  old("dodecyl sulfat(e)", "salt", "[O-]S(=O)(=O)OCCCCCCCCCCCC", "P-77.1.1", undefined, { ion: "anion" }),
  old("azid(e)", "salt", "[N-]=[N+]=[N-]", "P-77.1.1", ["1", "2", "3"], { ion: "anion", status: "general" }),
  old("cyanid(e)", "salt", "[C-]#N", "P-77.1.1", undefined, { ion: "anion", status: "general" }),
  old("thiocyanat(e)", "salt", "[S-]C#N", "P-77.1.1", undefined, { ion: "anion", apart: true, status: "general" }),
  // (a hydride added to the parent hydride, P-72.3, and the same by its ligands, IR-7.1.4)
  ...([["boranuid(e)", "[BH4-]", "general"], ["alumanuid(e)", "[AlH4-]", "general"], ["tetrahydridoborat(e)", "[BH4-]", "read"], ["tetrahydridoaluminat(e)", "[AlH4-]", "read"]] as const).map(([w, s, status]) => old(w, "salt", s, "P-72.3", undefined, { ion: "anion", status })),
  old("borohydrid(e)", "salt", "[BH4-]", "P-77.1.1", undefined, { ion: "anion" }),
  old("cyanoborohydrid(e)", "salt", "[BH3-]C#N", "P-77.1.1", undefined, { ion: "anion" }),
  // (four groups on boron leave no ester of boric acid to be meant; "tetraphenylboranuide" by P-72.3)
  ...([["tetraphenylborat(e)", "C1=CC=CC=C1"], ["tetrakis(pentafluorophenyl)borat(e)", "C1=C(F)C(F)=C(F)C(F)=C1F"]] as const).map(([w, ring]) => old(w, "salt", `[B-](${ring})(${ring})(${ring})${ring}`, "P-72.3", undefined, { ion: "anion" })),
  ...["triflimid(e)", "bistriflimid(e)"].map((w) => old(w, "salt", "FC(F)(F)S(=O)(=O)[N-]S(=O)(=O)C(F)(F)F", "P-72.2.2.2.4", undefined, { ion: "anion" })),
  old("phenylacetylid(e)", "salt", "[C-]#CC1=CC=CC=C1", "P-72.2.2.1", undefined, { ion: "anion" }),
  ...([["ethyl", "CC"], ["isopropyl", "CC(C)"], ["butyl", "CCCC"], ["isobutyl", "CC(C)C"]] as const).flatMap(([w, s]) => [`${w} xanthat(e)`, `${w}xanthat(e)`].map((x) => old(x, "salt", `${s}OC(=S)[S-]`, "P-65.6.3.3.5", undefined, { ion: "anion" }))),
  old("triacetoxyborohydrid(e)", "salt", "[BH-](OC(C)=O)(OC(C)=O)OC(C)=O", "P-77.1.1", undefined, { ion: "anion" }),
  old("phthalimid(e)", "salt", "[N-]1C(=O)C2=CC=CC=C2C1=O", "P-72.2.2.2.3", undefined, { ion: "anion" }),
  old("amid(e)", "functional", "[NH2-]", "P-72.2.2.2.3", ["N"], { ion: "anion" }),
  old("phosphonium", "functional", "[PH4+]", "P-73.1.1.1", ["P"], { ion: "cation" }),
  old("sulfonium", "functional", "[SH3+]", "P-73.1.1.1", ["S"], { ion: "cation" }),
];

/** Words that by themselves are a kind of compound, or two different ones (a dye and a ring of nine; urea with a sulfo group and thiourea). */
export const UNCLEAR: ReadonlySet<string> = new Set(["amine", "sulfourea", "thionine", "siloxane", "silazane", ...SEVERAL]);
const ETHANOLS = ["chloro", "bromo", "fluoro", "iodo", "mercapto", "methoxy", "ethoxy", "butoxy", "phenoxy", "amino"].map((w) => [`${w}ethanol`, `2-${w}ethan-1-ol`]);
const TRIHALO = ["fluoro", "chloro", "bromo"].map((w) => [`tri${w}ethanol`, `2,2,2-tri${w}ethan-1-ol`]);
/**
 * As many places as groups before "hydroxymethyl" and its like, and the methyl with none ("4,5-dihydroxymethylpyridine"): each place holds the
 * whole group, bis(hydroxymethyl), and nothing is left out (P-14.3.4). Not "diaminomethyl" or "difluoromethyl", which are as often two groups
 * and a methyl, or one group.
 */
export const WHOLE_ON_EACH = /(^|[^\d,'])(\d+'*,\d+'*-di|\d+'*,\d+'*,\d+'*-tri)((?:hydroxy|chloro|bromo|iodo)methyl)(?=-\d|(?!amino|oxy|thio(?!ph)|sulf|idene|ene|phen(?!ol))[a-z])/i;
/** The end of a name whose methyl is at 1, where the name says nothing else to be there. */
export const TOLUENE = /methylbenzene$/i;

/**
 * Names without places that are in general use for one of the compounds they can mean (P-14.3.4): that one is given first, and the others after it. And
 * words of the rules for rings that are better known as something else: "thioxolone" is the drug first, and then the ketones of oxathiole.
 */
export const MEANT_FIRST: Readonly<Record<string, string>> = {
  // (the drug of this name)
  hexylresorcinol: "4-hexylresorcinol",
  ...Object.fromEntries([...ETHANOLS, ...TRIHALO]),
  "deuterium oxide": "(2H2)oxidane", "tritium oxide": "(3H2)oxidane",
  ethanediol: "ethane-1,2-diol", ethanedithiol: "ethane-1,2-dithiol", ethanediamine: "ethane-1,2-diamine", dimethoxyethane: "1,2-dimethoxyethane", dichloroethane: "1,2-dichloroethane", dibromoethane: "1,2-dibromoethane", tetrachloroethane: "1,1,2,2-tetrachloroethane",
  butanediol: "butane-1,4-diol", hexanediol: "hexane-1,6-diol", methylpentanediol: "2-methylpentane-2,4-diol", butanediamine: "butane-1,4-diamine", diaminobutane: "butane-1,4-diamine", hexanediamine: "hexane-1,6-diamine", diaminohexane: "hexane-1,6-diamine",
  methoxypropanol: "1-methoxypropan-2-ol", dimethoxypropane: "2,2-dimethoxypropane", dihydroxyacetone: "1,3-dihydroxyacetone", trimethylpentane: "2,2,4-trimethylpentane", methylbutadiene: "2-methylbuta-1,3-diene",
  dinitrophenol: "2,4-dinitrophenol", trinitrophenol: "2,4,6-trinitrophenol", dinitrotoluene: "2,4-dinitrotoluene", trinitrotoluene: "2,4,6-trinitrotoluene", trinitrobenzene: "1,3,5-trinitrobenzene", dinitrophenylhydrazine: "(2,4-dinitrophenyl)hydrazine", dinitrofluorobenzene: "1-fluoro-2,4-dinitrobenzene", fluorodinitrobenzene: "1-fluoro-2,4-dinitrobenzene",
  "dichlorophenoxyacetic acid": "(2,4-dichlorophenoxy)acetic acid", "trichlorophenoxyacetic acid": "(2,4,5-trichlorophenoxy)acetic acid", hydroxyquinoline: "quinolin-8-ol", dimethylaminopyridine: "4-(dimethylamino)pyridine", tetramethylpiperidine: "2,2,6,6-tetramethylpiperidine",
  dioxin: "1,4-dioxin", dioxine: "1,4-dioxine", dithiin: "1,4-dithiin", oxathiin: "1,4-oxathiin", oxathiane: "1,4-oxathiane",
  "diaminopropionic acid": "2,3-diaminopropionic acid", "diaminobutyric acid": "2,4-diaminobutyric acid", "diaminopimelic acid": "2,6-diaminopimelic acid", diaminopimelate: "2,6-diaminopimelate", ureidoglycine: "2-ureidoglycine",
  dioxolane: "1,3-dioxolane", dioxane: "1,4-dioxane", trioxane: "1,3,5-trioxane", trithiane: "1,3,5-trithiane", trichlorotriazine: "2,4,6-trichloro-1,3,5-triazine", triaminotriazine: "1,3,5-triazine-2,4,6-triamine",
  aminotriazole: "1H-1,2,4-triazol-3-amine", aminotetrazole: "1H-tetrazol-5-amine", phenylmercaptotetrazole: "1-phenyl-1H-tetrazole-5-thiol", "triphenyltetrazolium chloride": "2,3,5-triphenyl-2H-tetrazol-3-ium chloride",
  methylthioadenosine: "5'-S-methyl-5'-thioadenosine", ribosylthymidine: "5-methyluridine",
  methyllysine: "N6-methyllysine", dimethyllysine: "N6,N6-dimethyllysine", acetyllysine: "N6-acetyllysine", nitroarginine: "Nomega-nitroarginine", farnesylcysteine: "S-farnesylcysteine", geranylgeranylcysteine: "S-geranylgeranylcysteine",
  trimethylglycine: "betaine", trifluoromethionine: "S-(trifluoromethyl)homocysteine", methyldibromoglutaronitrile: "2-bromo-2-(bromomethyl)pentanedinitrile",
  // (made from resorcinol's ring, on which the halogens go; "4,5,6,7-" is said of the other one)
  tetrabromofluorescein: "2',4',5',7'-tetrabromofluorescein", tetraiodofluorescein: "2',4',5',7'-tetraiodofluorescein", dibromofluorescein: "4',5'-dibromofluorescein", diiodofluorescein: "4',5'-diiodofluorescein", dichlorofluorescein: "2',7'-dichlorofluorescein",
  "4-hydroxyphenylethanolamine": "4-(2-amino-1-hydroxyethyl)phenol", "p-hydroxyphenylethanolamine": "4-(2-amino-1-hydroxyethyl)phenol",
  "2-methyl-4-chlorophenoxyacetic acid": "(4-chloro-2-methylphenoxy)acetic acid",
  phenylethanolamine: "2-amino-1-phenylethan-1-ol", "n-methylphenylethanolamine": "2-(methylamino)-1-phenylethan-1-ol", chloroethylcyclohexylnitrosourea: "lomustine", phenylmethylpyrazolone: "5-methyl-2-phenyl-2,4-dihydro-3H-pyrazol-3-one", "octyl methoxycinnamate": "2-ethylhexyl 4-methoxycinnamate",
  diethylthiourea: "1,3-diethylthiourea", dibutylthiourea: "1,3-dibutylthiourea", diphenylthiourea: "1,3-diphenylthiourea",
  methamphetamine: "(S)-methamphetamine", "methamphetamine hydrochloride": "(S)-methamphetamine hydrochloride",
  trioxazine: "trimetozine", thioxolone: "tioxolone", dithianone: "dithianon",
  methylumbelliferone: "4-methylumbelliferone", "2,6-dioxopurine": "xanthine", "2,6,8-trioxopurine": "uric acid",
  // (a pentose's phosphate at place 1, as the cell makes it, is the furanose's)
  ...Object.fromEntries(["", "d-"].flatMap((d) => [[`${d}ribose 1-phosphate`, "D-ribofuranose 1-phosphate"], [`deoxy-${d}ribose 1-phosphate`, "2-deoxy-D-ribofuranose 1-phosphate"], [`2-deoxy-${d}ribose 1-phosphate`, "2-deoxy-D-ribofuranose 1-phosphate"]])),
  "deoxyribose 1-phosphate": "2-deoxy-D-ribofuranose 1-phosphate", "2-deoxyribose 1-phosphate": "2-deoxy-D-ribofuranose 1-phosphate",
  // (made from glyoxylate and the thioester, whose own carbonyl group keeps the CoA)
  "malyl-coa": "(3-carboxy-3-hydroxypropanoyl)-CoA", "beta-methylmalyl-coa": "(3-carboxy-3-hydroxy-2-methylpropanoyl)-CoA",
  "dibutyryladenosine 3',5'-cyclic monophosphate": "N6,2'-O-dibutyryladenosine 3',5'-cyclic monophosphate",
};
/**
 * The same for a word inside a name, whatever stands beside it: what is written, and what is meant first. "Tiglyl" is the acyl group, and before an
 * ester's acid or "alcohol" the alcohol's; an alcohol that is a base as well gives with these acids its esters, not salts; (-)-kaurane compounds are
 * those of the ent series; and a trichothecene has the double bond and the epoxide they all have.
 */
export const WORDS_MEANT_FIRST: readonly (readonly [written: RegExp, meant: string])[] = [
  // (the medicine and the haem's first step: its amine is at the end)
  [/(^| )aminolevulin(?=ic|ate)/i, "$15-aminolevulin"],
  [/^azetylcholin(?=e?$)/i, "acetylcholin"],
  [/^tiglyl (?=alcohol$|\S+ate$)/i, "(2E)-2-methylbut-2-en-1-yl "],
  [/^tropine (?=(?:benzo|mandel|trop|benzil|cinnam|tigl|phenylacet|diphenylacet)ate$)/i, "tropan-3alpha-yl "],
  [/^abiraterone (?=\S+anoate$)/i, "17-(pyridin-3-yl)androsta-5,16-dien-3beta-yl "],
  // (made from a hydrazine and a 3-oxo ester, the aryl group is on the nitrogen beside the C=O, which bears no hydrogen)
  [/^(?:1-)?((?:\([^\s()]+\)|(?!\d)[^\s()]*)phenyl\)?|\([^\s()]*phenyl\))-3-methyl-?(?:5-)?pyrazolone$/i, "1-$1-3-methyl-2-pyrazolin-5-one"],
  [/^3-methyl-1-(\S*phenyl\)?)-?(?:5-)?pyrazolone$/i, "1-$1-3-methyl-2-pyrazolin-5-one"],
  // (the NH2 group takes the acyl group)
  [/^(acetyl|formyl|benzoyl|tosyl)phenylhydrazine$/i, "1-$1-2-phenylhydrazine"],
  [/^\(-\)-kaur-16-en/i, "ent-kaur-16-en"],
  [/^trichothecene$/i, "12,13-epoxytrichothec-9-ene"],
  [/(yl|oxy|hydroxy|oxo)trichothecene$/i, "$1-12,13-epoxytrichothec-9-ene"],
  [/(^|[a-z(]|[a-z)]-|(?:^|-)[NOS]\d*-)dinitrophenyl/i, "$1(2,4-dinitrophenyl)"],
  [/(^|[a-z(]|[a-z)]-|(?:^|-)[NOS]\d*-)trinitrophenyl/i, "$1(2,4,6-trinitrophenyl)"],
];
/** "3-Mercaptothiol": the ring of one sulfur is "thiole" (P-22.2.2.1.1), and what the SH group of "thiol" is on is not said. */
export const THIOL_OF_NOTHING = /(?:^|yl|thio|mercapto|sulfanyl|amino|hydroxy|oxy|nitro|cyano|fluoro|chloro|bromo|iodo)-?thiol$/;
/** A group and "thio" with no bracket, before a name whose oxygen "thio" changes too: "propylthiouracil" is propyl on thiouracil, and could be propylthio on uracil (P-16.5.1.1). */
export const THIO_EITHER_WAY = /(?:yl|amino|fluoro|chloro|bromo|iodo|hydroxy)thiouracil/;
/** Names of their own that begin with "thio" (P-66.1.4.1.2, P-66.1.6.1.3): a group before one is on it, as another on its "thio" would have brackets (P-16.5.1.1). */
export const THIO_WORDS = /^(?:thio|seleno)(?:urea|carbam(?:oyl|ate)|formamide|acetamide|benzamide|(?:iso)?nicotinamide|semicarbazide|barbituric)/;
/** An acid, an aldehyde or a ketone with "thio" or "seleno" before its word, which is its own (P-65.1.5.2, P-66.6.3): a group before that which is held by no carbon, "4-chlorothiobenzoic acid", is the compound's, as on the sulfur it would have brackets (P-16.5.1.1). */
export const THIO_BEFORE_OXO = /^(?:thio|seleno)(?:benz(?:o[iy]|oate|ald|ophenon)|acet(?:ic|yl|ate|ald|ophenon)|propio|butyr|valer|cinnam|formic|nicotinic|salicyl)/;
/** ... and the one group held by its carbon that is no chain or ring either. */
export const THIO_CYANO = /cyano$/;
/** ... and the one that begins with "azo": "4-methylazobenzene" has its methyl on a ring, as "phenylazobenzene" with another ring before it has not. */
export const AZO_WORD = /^azobenzen/;
/** The one of them that is a chain an alkyl group would make longer. */
export const THIO_CHAIN = /acetamide$/;
/** A ring's group without the place it is held by, where "thio" and phenyl say a whole compound: "4-methylthiophenyl" is 4-(methylthio)phenyl. */
export const THIOPHENYL = "thiophenyl";

/** What an acid and an alcohol, or an aldehyde or a ketone and two of an alcohol, give, the alcohol's group before the word. */
export const ESTER = old("ester", "derivative", "*O*", "P-65.6.3.3.1");
const ACETALS = ["acetal", "ketal"].map((w) => old(w, "derivative", "*O*", "P-66.6.5.1.1"));
export const isAcetal = (r: Row) => ACETALS.includes(r);
/** The word after an alcohol's group that makes it a compound of its own. */
/** In general use the salt of the acid of grapes, L-(+)-tartaric acid, unless the name says another hand of it. */
export const BITARTRATE = { word: /^(?:(DL|[DL])-)?(?:\((\+\/-|[+-])\)-)?[Bb]itartrate$/, hands: { L: "L-tartrate", D: "D-tartrate", DL: "DL-tartrate" }, bySign: { "+": "L", "-": "D", "+/-": "DL" }, plain: "L" } as const;

export const ALCOHOL = "alcohol";
/** "phenyl pinacol boronate": the group's boronic acid (P-68.1.4.1) with the diol, as its name ends and as the acid's does. */
export const PINACOL_ESTER = { ends: " pinacol boronate", acid: "boronic acid" };
/** Water beside a compound, as often as the number before the word says. */
export const HYDRATE = old("hydrate", "derivative", "O", "P-14.8.2");
export const MONOHYDRATE = old("monohydrate", "derivative", "O", "P-14.8.2");
/** Water that two of the compound or salt share, and how many of it those two hold. */
export const HALF_HYDRATES: readonly { row: Row; water: number }[] = [["hemihydrate", 1] as const, ["sesquihydrate", 3] as const].map(([word, water]) => ({ row: old(word, "derivative", "O", "P-14.8.2"), water }));
export const OXIDE = old("oxide", "derivative", "*=O", "P-63.5");
export const N_OXIDE = old("n-oxide", "derivative", "*[O-]", "P-62.5");
export const ANHYDRIDE = old("anhydride", "derivative", "*O*", "P-65.7.1");
export const PEROXYANHYDRIDE = old("peroxyanhydride", "derivative", "*OO*", "P-65.7.4");
export const THIOANHYDRIDE = old("thioanhydride", "derivative", "*S*", "P-65.7.3");
/** The other anhydrides whose two acyl groups are held by one or two chalcogen atoms (P-65.7.3, P-65.7.4). */
const OTHER_ANHYDRIDES = ([["selenoanhydride", "*[Se]*", "P-65.7.3"], ["telluroanhydride", "*[Te]*", "P-65.7.3"], ["thioperoxyanhydride", "*SO*", "P-65.7.4"], ["dithioperoxyanhydride", "*SS*", "P-65.7.4"]] as const).map(([w, s, rule]) => old(w, "derivative", s, rule));
export const ANHYDRIDES: readonly Row[] = [ANHYDRIDE, PEROXYANHYDRIDE, THIOANHYDRIDE, ...OTHER_ANHYDRIDES];
/** What is named after the compound it is made from, as a word of its own: `structure` takes the place of a ketone's or an aldehyde's oxygen. */
export const DERIVATIVES: Row[] = [
  old("oxime", "derivative", "*=NO", "P-68.3.1.1.2"),
  old("hydrazone", "derivative", "*=NN", "P-68.3.1.2.2"),
  old("semicarbazone", "derivative", "*=NNC(=O)N", "P-68.3.1.2.5"),
  old("thiosemicarbazone", "derivative", "*=NNC(=S)N", "P-68.3.1.2.5"),
  OXIDE,
  N_OXIDE,
  ANHYDRIDE,
  PEROXYANHYDRIDE,
  THIOANHYDRIDE,
  ...OTHER_ANHYDRIDES,
  ESTER,
  ...ACETALS,
  HYDRATE,
  MONOHYDRATE,
  ...HALF_HYDRATES.map((h) => h.row),
];

/** The compound an oxime or a hydrazone with groups of its own is made with, by its name's end, and the atom those groups are on where none is said (P-68.3.1.1.2, P-68.3.1.2.2): "acetone O-methyloxime". */
export const MADE_WITH: Readonly<Record<string, { of: string; on: string }>> = { oxime: { of: "hydroxylamine", on: "O-" }, hydrazone: { of: "hydrazine", on: "" } };
/** Older ends of names, each with what stands there today, the first that is a name taken: "pyridine-2-aldoxime", "benzaldoxime", "octanaldoxime". */
export const ENDS_TODAY: readonly (readonly [end: string, ...today: string[]])[] = [
  ["-aldoxime", "-carbaldehyde oxime"],
  ["aldoxime", "aldehyde oxime", "al oxime"],
  ["ketoxime", "ketone oxime"],
];
/** An acid's anion, said by the acid's name, and the anion's own ending (P-72.2.2.2.1.1): "decanoic acid anion". */
export const ANION_OF_ACID = { end: "ic acid anion", today: "ate" } as const;
/** An acid named after its amide, whose nitrogen has an OH (P-65.1.3.4): the end of the name, and the amide's. */
export const HYDROXAMIC: readonly (readonly [end: string, amide: string])[] = [["carbohydroxamic acid", "carboxamide"], ["o?hydroxamic acid", "amide"]];

export const EVERYDAY: Row[] = [...ON_SUGAR, ...HYDROCARBONS, BITOLYL, ...PART, ...ALCOHOLS, ...AMINES, ...CARBONYL, ...ACIDS, ...OTHER_ACIDS, ...OTHER_PARENTS, ...GROUPS, ...CLASSES, ...IONS, ...DERIVATIVES];
