/**
 * Terpenes, bases and scents by the names they are known by (P-101.1): read, and never written. Each structure is the compound's own, drawn from
 * its systematic name. A hand is there where the name itself is one compound's (geraniol's 2E, phytol's three), and otherwise only where a word
 * before the name says it and it is settled which hand that word is (`hands`); "carvone" alone leaves its
 * centre open. A word that says how its centres stand to each other ("menthol" beside "neomenthol") is both hands when alone (`related`).
 */
import type { Row } from "../table";

/** The places of lycopene, each methyl after the carbon it is on. */
const LYCOPENE = [...[16, 1, 17, 2, 3, 4, 5, 18, 6, 7, 8, 9, 19, 10, 11, 12, 13, 20, 14, 15].map(String), ...[15, 14, 13, 20, 12, 11, 10, 9, 19, 8, 7, 6, 5, 18, 4, 3, 2, 1, 17, 16].map((n) => `${n}'`)];
const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const row = (word: string, kind: "functional" | "prefix", structure: string, locants: readonly string[] | null, more: Partial<Row> = {}): Row => ({ word, kind, structure, rule: "P-101.1", status: "read", source: "calculated", ...(locants ? { locants } : { substitution: "none" as const }), ...more });
const whole = (word: string, structure: string, locants: readonly string[] | null = null, more: Partial<Row> = {}) => row(word, "functional", structure, locants, more);
const group = (word: string, structure: string, locants: readonly string[], more: Partial<Row> = {}) => row(word, "prefix", structure, locants, more);
/** A name with a Greek letter before it, as the letter and spelled. */
const lettered = (letter: string, spelled: string, r: Row): Row[] => [letter, spelled].map((l) => ({ ...r, word: `${l}-${r.word}` }));
const mirror = (hand: string) => hand.replace(/[RS]/g, (c) => (c === "R" ? "S" : "R"));
/** The two hands by the sign of (+)- and the other one. */
const signs = (plus: string): Partial<Row> => ({ hands: { "+": plus, "-": mirror(plus) } });
/** ... of a word whose centres stand to each other in one way, and the sign of the one met in nature. */
const met = (sign: "+" | "-", plus: string): Partial<Row> => ({ ...signs(plus), related: sign === "+" ? plus : mirror(plus) });

/** Nerolidol's two hands by a sign, before or after the word for its double bond: "(+)-trans-", "trans-(+)-". */
const signedBefore = (word: string, marks: string) =>
  Object.fromEntries([["+", "3S"], ["-", "3R"]].flatMap(([sign, hand]) => [`(${sign})-${word}`, `${word}(${sign})-`].map((said) => [said, `${hand},${marks}`])));

const C10 = "CCC=C(C)C";
const NEROL = ["1", "2", "3", "", "4", "5", "6", "7", "", "8"];
const C15 = [...NEROL.slice(0, 9), "8", "9", "10", "11", "", "12"];
const C20 = [...C15.slice(0, 14), "12", "13", "14", "15", "", "16"];
const C25 = [...C20.slice(0, 19), "16", "17", "18", "19", "", "20"];
/** An acid with its ester and acyl group. */
const acid = (stem: string, rest: string, locants: readonly string[], more: Partial<Row> = {}): Row[] => [
  whole(`${stem}ic acid`, `OC(=O)${rest}`, ["", "", "", ...locants], more), whole(`${stem}at(e)`, `OC(=O)${rest}`, ["", "", "", ...locants], { ...more, ester: true }), group(`${stem}oyl`, `*C(=O)${rest}`, ["", "", ...locants], { ...more, acyl: true }),
];
const ALL_TRANS = ["(E,E)-", "trans,trans-", "all-trans-"];
const allTrans = (marks: string): Partial<Row> => ({ marks, hands: { ...Object.fromEntries(ALL_TRANS.map((w) => [w, marks])), "2Z-": marks.replace("2E", "2Z") } });
const FARNESOL: Partial<Row> = { hands: Object.fromEntries(ALL_TRANS.map((w) => [w, "2E,6E"])) };

/** Open chains. Farnesol, nerolidol and citral are sold as mixtures of E and Z, and say neither. */
const CHAINS: Row[] = [
  ...(["geran 2E", "ner 2Z"] as const).flatMap((w) => {
    const [stem, marks] = w.split(" ");
    return [whole(`${stem}iol`.replace("neriol", "nerol"), `OCC=C(C)${C10}`, ["", ...NEROL], { marks }), group(`${stem}yl`, `*CC=C(C)${C10}`, NEROL, { marks }), whole(stem === "ner" ? "neral" : "geranial", `O=CC=C(C)${C10}`, ["", ...NEROL], { marks })];
  }),
  ...acid("geran", `C=C(C)${C10}`, NEROL.slice(1), { marks: "2E", marksYield: true }), ...acid("ner", `C=C(C)${C10}`, NEROL.slice(1), { marks: "2Z" }),
  whole("citral", `O=CC=C(C)${C10}`, ["", ...NEROL]),
  whole("citronellol", `OCCC(C)${C10}`, ["", ...NEROL], signs("3R")),
  whole("citronellal", `O=CCC(C)${C10}`, ["", ...NEROL], signs("3R")),
  // (no hand by a sign: the bromide of (-)-citronellol turns light the other way)
  group("citronellyl", `*CCC(C)${C10}`, NEROL),
  whole("linalool", `OC(C)(C=C)${C10}`, ["", "3", "", "2", "1", ...NEROL.slice(4)], signs("3S")),
  group("linalyl", `*C(C)(C=C)${C10}`, ["3", "", "2", "1", ...NEROL.slice(4)], { ...signs("3S"), signedWith: ["acetate"] }),
  whole("farnesol", `OCC=C(C)CCC=C(C)${C10}`, ["", ...C15], FARNESOL),
  group("farnesyl", `*CC=C(C)CCC=C(C)${C10}`, C15, FARNESOL),
  ...acid("farneso", `C=C(C)CCC=C(C)${C10}`, C15.slice(1), FARNESOL).map((r) => ({ ...r, word: r.word.replace("oo", "o") })),
  // (castor oil's: of the hydroxy group beside the double bond one hand)
  ...acid("ricinole", "CCCCCCCC=CCC(O)CCCCCC", [...upTo(2, 12), "", ...upTo(13, 18)], { marks: "9Z,12R" }),
  whole("nerolidol", `OC(C)(C=C)CCC=C(C)${C10}`, ["", "3", "", "2", "1", ...C15.slice(4)], { hands: { "trans-": "6E", "cis-": "6Z", "+": "3S", "-": "3R", ...signedBefore("trans-", "6E"), ...signedBefore("cis-", "6Z") } }),
  whole("geranylgeraniol", `OCC=C(C)CCC=C(C)CCC=C(C)${C10}`, ["", ...C20], { ...allTrans("2E,6E,10E"), begins: true }),
  group("geranylgeranyl", `*CC=C(C)CCC=C(C)CCC=C(C)${C10}`, C20, { ...allTrans("2E,6E,10E"), united: true }),
  ...acid("geranylgeran", `C=C(C)CCC=C(C)CCC=C(C)${C10}`, C20.slice(1), { marks: "2E,6E,10E" }),
  // (a row head to tail by the names of its parts, the last of which has the free valence: nerylneryl is the all-cis one)
  ...[["nerylneryl", "2Z,6Z,10Z"], ["geranylneryl", "2Z,6E,10E"]].map(([w, marks]) => group(w, `*CC=C(C)CCC=C(C)CCC=C(C)${C10}`, C20, { marks, united: true })),
  ...["geranylfarnesyl", "farnesylgeranyl"].map((w) => group(w, `*CC=C(C)CCC=C(C)CCC=C(C)CCC=C(C)${C10}`, C25, { ...allTrans("2E,6E,10E,14E"), united: true })),
  ...["geranylfarnesol", "farnesylgeraniol"].map((w) => whole(w, `OCC=C(C)CCC=C(C)CCC=C(C)CCC=C(C)${C10}`, ["", ...C25], { ...allTrans("2E,6E,10E,14E"), begins: true })),
  whole("phytol", "OCC=C(C)CCCC(C)CCCC(C)CCCC(C)C", ["", ...C20], { marks: "2E,7R,11R" }),
  group("phytyl", "*CC=C(C)CCCC(C)CCCC(C)CCCC(C)C", C20, { marks: "2E,7R,11R" }),
  whole("squalen(e)", "CC(C)=CCCC(C)=CCCC(C)=CCCC=C(C)CCC=C(C)CCC=C(C)C", ["1", "2", "", "3", "4", "5", "6", "", ...upTo(7, 10), "", ...upTo(11, 15), "", ...upTo(16, 19), "", ...upTo(20, 23), "", "24"], { marks: "6E,10E,14E,18E" }),
  // (the places are a carotenoid's: 1 is the carbon that has the two methyls, 16 and 17)
  whole("lycopen(e)", "CC(C)=CCCC(C)=CC=CC(C)=CC=CC(C)=CC=CC=C(C)C=CC=C(C)C=CC=C(C)CCC=C(C)C", LYCOPENE, { marks: [5, 7, 9, 11, 13].flatMap((i) => [`${i}E`, `${i}'E`]).join() + ",15E", marksYield: true }),
  whole("myrcen(e)", "CC(C)=CCCC(=C)C=C"),
];

const RING_END = "C=C(C)C=CC=C(C)C=CC1=C(C)CCCC1(C)C";
const AFTER = ["14", "13", "20", "12", "11", "10", "9", "19", "8", "7", "6", "5", "18", "4", "3", "2", "1", "16", "17"];
const RETINOID: Partial<Row> = { marks: "7E,9E,11E,13E", marksYield: true, hands: { "all-trans-": "7E,9E,11E,13E", "9-cis-": "7E,9Z,11E,13E", "11-cis-": "7E,9E,11Z,13E", "13-cis-": "7E,9E,11E,13Z" } };
/** Vitamin A's, all-trans where the name does not say, and beta-carotene, its chain between the rings numbered from 7 to 7' (P-101.1). */
const POLYENES: Row[] = [
  whole("retinol", `OC${RING_END}`, ["", "15", ...AFTER], RETINOID),
  whole("retinal", `O=C${RING_END}`, ["", "15", ...AFTER], RETINOID),
  whole("retinoic acid", `OC(=O)${RING_END}`, ["", "15", "", ...AFTER], RETINOID),
  whole("retinoat(e)", `OC(=O)${RING_END}`, ["", "15", "", ...AFTER], { ...RETINOID, ester: true }),
  group("retinyl", `*C${RING_END}`, ["15", ...AFTER], RETINOID),
];

/** Of a ring with a methyl and an isopropyl group. Menthol, menthone and carvone have the places of their systematic names, and 8 is the isopropyl group's. */
const RINGED: Row[] = [
  whole("limonen(e)", "CC1=CCC(CC1)C(C)=C", ["7", "1", "2", "3", "4", "5", "6", "8", "10", "9"], signs("4R")),
  whole("carvone", "CC1=CCC(CC1=O)C(C)=C", ["", "2", "3", "4", "5", "6", "1", "", "", "", ""], signs("5S")),
  ...([["menthol", "-", "1S,2R,5S"], ["neomenthol", "+", "1S,2S,5R"], ["isomenthol", "+", "1S,2R,5R"], ["neoisomenthol", "+", "1R,2R,5R"]] as const).map(([w, sign, plus]) => whole(w, "CC1CCC(C(C)C)C(O)C1", ["", "5", "4", "3", "2", "8", "", "", "1", "", "6"], met(sign, plus))),
  group("menthyl", "*C1CC(C)CCC1C(C)C", ["1", "6", "5", "", "4", "3", "2", "8", "", ""], { ...met("-", "1S,2R,5S"), signedWith: ["acetate", "benzoate", "chloride", "chloroformate"] }),
  ...([["menthone", "-", "2R,5S"], ["isomenthone", "+", "2R,5R"]] as const).map(([w, sign, plus]) => whole(w, "CC1CCC(C(C)C)C(=O)C1", ["", "5", "4", "3", "2", "8", "", "", "1", "", "6"], met(sign, plus))),
  whole("pulegone", "CC1CCC(=C(C)C)C(=O)C1", ["", "5", "4", "3", "2", "", "", "", "1", "", "6"], signs("5R")),
  ...lettered("\u03b1", "alpha", whole("terpineol", "CC1=CCC(CC1)C(C)(C)O", ["7", "1", "2", "3", "4", "5", "6", "8", "9", "10", ""], signs("4R"))),
  whole("terpinen-4-ol", "CC1=CCC(CC1)(O)C(C)C", ["7", "1", "2", "3", "4", "5", "6", "", "8", "9", "10"], signs("4S")),
  ...lettered("\u03b1", "alpha", whole("terpinen(e)", "CC1=CC=C(CC1)C(C)C")),
  ...lettered("\u03b3", "gamma", whole("terpinen(e)", "CC1=CCC(=CC1)C(C)C")),
  whole("terpinolen(e)", "CC1=CCC(CC1)=C(C)C"),
  whole("carvacrol", "OC1=C(C)C=CC(C(C)C)=C1", null, { rule: "P-63.1.1.2", source: "read" }),
  whole("eucalyptol", "CC12CCC(CC1)C(C)(C)O2"),
  { word: "cineol(e)", kind: "functional", isomers: { "1,8": "CC12CCC(CC1)C(C)(C)O2", "1,4": "CC12CCC(CC1)(O2)C(C)C" }, rule: "P-101.1", status: "read", source: "calculated", substitution: "none" },
];

/** The place the ketone of these has in p-menthane (P-101.2.7), by which they are named as well: p-menthan-3-one. */
export const MENTHANE_KETONES: readonly (readonly [word: string, place: string])[] = [["menthone", "3"], ["pulegone", "3"], ["carvone", "2"]];

/** Of two rings, and a ring of fifteen and one of five. */
const BRIDGED: Row[] = [
  ...lettered("\u03b1", "alpha", whole("pinen(e)", "CC1=CCC2CC1C2(C)C", ["10", "2", "3", "4", "5", "7", "1", "6", "8", "9"], signs("1R,5R"))),
  ...lettered("\u03b2", "beta", whole("pinen(e)", "C=C1CCC2CC1C2(C)C", ["10", "2", "3", "4", "5", "7", "1", "6", "8", "9"], signs("1R,5R"))),
  whole("camphen(e)", "C=C1C2CCC(C2)C1(C)C", ["", "3", "4", "5", "6", "1", "7", "2", "", ""], signs("1R,4S")),
  whole("camphor", "CC1(C)C2CCC1(C)C(=O)C2", ["8", "7", "9", "4", "5", "6", "1", "10", "2", "", "3"], signs("1R,4R")),
  whole("fenchone", "CC1(C)C(=O)C2(C)CCC1C2", ["", "3", "", "2", "", "1", "", "6", "5", "4", "7"], signs("1S,4R")),
  ...([["borneol", "+", "1R,2S,4R"], ["isoborneol", "-", "1S,2S,4S"]] as const).map(([w, sign, plus]) => whole(w, "OC1CC2CCC1(C)C2(C)C", ["", "2", "3", "4", "5", "6", "1", "10", "7", "8", "9"], met(sign, plus))),
  // (the acetate of (+)-borneol is (+); of isobornyl's compounds no sign is known here)
  ...([["bornyl", "+", "1R,2S,4R", ["acetate"]], ["isobornyl", "-", "1S,2S,4S", []]] as const).map(([w, sign, plus, signedWith]) => group(w, "*C1CC2CCC1(C)C2(C)C", ["2", "3", "4", "5", "6", "1", "10", "7", "8", "9"], { ...met(sign, plus), signedWith })),
  whole("muscone", `CC1${"C".repeat(12)}C(=O)C1`, ["", ...upTo(3, 15), "1", "", "2"], signs("3S")),
  whole("jasmone", "CC1=C(CC=CCC)C(=O)CC1"),
];

const PHENYL = "C1=CC=CC=C1";
const DIOL = "C1=CC(O)=C(O)C=C1";
const INDOLE = ["3", "2", "1", "", "7", "6", "5"];
const BASES: Row[] = [
  whole("nicotin(e)", "CN1CCCC1C1=CN=CC=C1", ["", "1'", "5'", "4'", "3'", "2'", "3", "2", "1", "6", "5", "4"], signs("2'R")),
  whole("papaverin(e)", "COC1=C(OC)C=C2C(=C1)C=CN=C2CC1=CC(OC)=C(OC)C=C1"),
  whole("caffein(e)", "CN1C=NC2=C1C(=O)N(C)C(=O)N2C", ["", "7", "8", "9", "4", "5", "6", "", "1", "", "2", "", "3", ""]),
  whole("theophyllin(e)", "CN1C(=O)C2=C(N=CN2)N(C)C1=O", ["", "1", "6", "", "5", "4", "9", "8", "7", "3", "", "2", ""]),
  whole("theobromin(e)", "CN1C=NC2=C1C(=O)NC(=O)N2C", ["", "7", "8", "9", "4", "5", "6", "", "1", "2", "", "3", ""]),
  whole("ephedrin(e)", `CNC(C)C(O)${PHENYL}`, ["", "N", "2", "3", "1", "", "", "", "", "", "", ""], met("-", "1S,2R")),
  whole("pseudoephedrin(e)", `CNC(C)C(O)${PHENYL}`, ["", "N", "2", "3", "1", "", "", "", "", "", "", ""], met("+", "1S,2S")),
  ...["adrenalin(e)", "epinephrin(e)"].map((w) => whole(w, `CNCC(O)${DIOL}`, ["", "N", "2", "1", "", "", "", "", "", "", "", "", ""], signs("1S"))),
  ...["noradrenalin(e)", "norepinephrin(e)"].map((w) => whole(w, `NCC(O)${DIOL}`, ["N", "2", "1", "", "", "", "", "", "", "", "", ""], signs("1S"))),
  whole("dopamin(e)", `NCC${DIOL}`, ["N", "", "", "", "", "", "", "", "", "", ""]),
  whole("serotonin", "NCCC1=CNC2=CC=C(O)C=C12", ["N", "\u03b1", "\u03b2", ...INDOLE, "", "4", ""]),
  whole("tryptamin(e)", "NCCC1=CNC2=CC=CC=C12", ["N", "\u03b1", "\u03b2", ...INDOLE, "4", ""]),
  whole("melatonin", "CC(=O)NCCC1=CNC2=CC=C(OC)C=C12"),
  whole("histamin(e)", "NCCC1=CNC=N1", ["N", "\u03b1", "\u03b2", "", "", "", "", ""]),
];

const SCENTS: Row[] = [
  whole("eugenol", "OC1=C(OC)C=C(CC=C)C=C1"),
  whole("isoeugenol", "OC1=C(OC)C=C(C=CC)C=C1"),
  whole("anethol(e)", "COC1=CC=C(C=CC)C=C1"),
  whole("safrol(e)", "C=CCC1=CC2=C(C=C1)OCO2"),
  whole("piperonal", "O=CC1=CC2=C(C=C1)OCO2"),
];

/**
 * The menthanes: 1 to 6 are the ring, 7 the methyl group on 1, 8 to 10 the isopropyl group. The rules held name p-menthane only; m- and o- are
 * numbered the same way in general use. "para-", "meta-" and "ortho-" are the letters in full.
 */
const MENTHANES: Row[] = (
  [
    ["p", "para", "CC1CCC(CC1)C(C)C", ["7", "1", "2", "3", "4", "5", "6", "8", "9", "10"]],
    ["m", "meta", "CC1CCCC(C1)C(C)C", ["7", "1", "6", "5", "4", "3", "2", "8", "9", "10"]],
    ["o", "ortho", "CC1CCCCC1C(C)C", ["7", "1", "6", "5", "4", "3", "2", "8", "9", "10"]],
  ] as const
).flatMap(([letter, spelled, structure, locants]) => [letter, spelled].map((l): Row => ({ word: `${l}-menth`, kind: "skeleton", structure, locants, last: ["6"], rule: "P-101.2.7", status: "read", source: "calculated" })));

export const NATURAL_NAMES: readonly Row[] = [...MENTHANES, ...CHAINS, ...POLYENES, ...RINGED, ...BRIDGED, ...BASES, ...SCENTS];
/** Words that are several compounds until a Greek letter before them says which. */
export const SEVERAL = ["pinene", "terpineol", "terpinene"];

/**
 * The words that say one of two hands by the way it turns light; a small d and l are the same sign, and before these names the capitals are used
 * for them too. Only where a name's own row has `hands` do they say a configuration.
 */
export const SIGNS: Readonly<Record<string, readonly string[]>> = { "+": ["(+)-", "d-", "d-(+)-"], "-": ["(-)-", "l-", "l-(-)-"] };
