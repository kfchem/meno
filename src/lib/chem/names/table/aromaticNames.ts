/**
 * Flavonoids, coumarins, phenethylamines and other compounds of aromatic rings by the names they are known by: read, and never written. A class's own name
 * (flavone, xanthone) takes groups at the places in general use, and its phenols (quercetin) are that parent with their groups on it, so that
 * both are numbered alike. Chalcone alone is a name the rules keep (P-64.2.1.1): E, and primed on the benzoyl ring. A hand is there as in ./naturalNames.
 */
import type { Row } from "../table";

type Parent = { structure: string; locants: readonly string[] };
const parent = (structure: string, locants: string): Parent => ({ structure, locants: locants.split(" ").map((l) => (l === "-" ? "" : l)) });
/** The parent with OH at some places, and OCH3 at others: "3 5 7", "4'". */
const bearing = (p: Parent, hydroxy: string, methoxy = ""): Parent => {
  const locants: string[] = [];
  const at = (said: string, l: string) => l !== "" && said.split(" ").includes(l);
  let i = 0;
  const structure = p.structure.replace(/[CNO]\d*/g, (atom) => {
    const l = p.locants[i++];
    const group = at(hydroxy, l) ? "O" : at(methoxy, l) ? "OC" : "";
    // (an OH is named by its own place: "3-O-methylquercetin")
    locants.push(l, ...(group === "O" ? [`O${l}`] : group ? ["", ""] : []));
    return group ? `${atom}(${group})` : atom;
  });
  return { structure, locants };
};
const whole = (word: string, p: Parent, more: Partial<Row> = {}): Row => ({ word, kind: "functional", structure: p.structure, locants: p.locants, rule: "P-101.1", status: "read", source: "calculated", ...more });
/** The hand of each sign, (-)- being the mirror image of (+)-. */
const mirror = (hand: string) => hand.replace(/[RS]/g, (c) => (c === "R" ? "S" : "R"));
const signs = (plus: string): Partial<Row> => ({ hands: { "+": plus, "-": mirror(plus) } });
/** ... of a word whose centres stand to each other in one way, and the sign of the one met in nature. */
const met = (sign: "+" | "-", plus: string): Partial<Row> => ({ ...signs(plus), related: sign === "+" ? plus : mirror(plus) });
/** E where the name is alone. */
const trans = (place: string): Partial<Row> => ({ marks: `${place}E`, hands: { "trans-": `${place}E`, "cis-": `${place}Z`, "(E)-": `${place}E`, "(Z)-": `${place}Z` } });

const PHENYL = "C1=CC=CC=C1";
const PRIMED = "1' 2' 3' 4' 5' 6'";
const FLAVONE = parent(`O=C1C=C(OC2=CC=CC=C12)${PHENYL}`, `- 4 3 2 1 8a 8 7 6 5 4a ${PRIMED}`);
const FLAVANONE = parent(`O=C1CC(OC2=CC=CC=C12)${PHENYL}`, `- 4 3 2 1 8a 8 7 6 5 4a ${PRIMED}`);
const ISOFLAVONE = parent("O=C1C(C3=CC=CC=C3)=COC2=CC=CC=C12", `- 4 3 ${PRIMED} 2 1 8a 8 7 6 5 4a`);
const FLAVAN = parent(`C1CC(OC2=CC=CC=C12)${PHENYL}`, `4 3 2 1 8a 8 7 6 5 4a ${PRIMED}`);
const COUMARIN = parent("O=C1C=CC2=CC=CC=C2O1", "- 2 3 4 4a 5 6 7 8 8a 1");
const STILBENE = parent(`C(=C${PHENYL})${PHENYL}`, `\u03b1' \u03b1 1 2 3 4 5 6 ${PRIMED}`);
const CATECHIN = bearing(FLAVAN, "3 5 7 3' 4'");
const GALLOCATECHIN = bearing(FLAVAN, "3 5 7 3' 4' 5'");

const CLASSES: Row[] = [
  whole("flavone", FLAVONE),
  whole("isoflavone", ISOFLAVONE),
  whole("flavanone", FLAVANONE),
  whole("flavan", FLAVAN, { rule: "P-101.2.7" }),
  whole("flavan-3-ol", bearing(FLAVAN, "3"), { rule: "P-101.2.7" }),
  whole("chalcone", parent(`O=C(C=C${PHENYL})${PHENYL}`, `- - \u03b1 \u03b2 1 2 3 4 5 6 ${PRIMED}`), { rule: "P-64.2.1.1", source: "read", ...trans("\u03b1") }),
  // (two compounds, Z and E: the name alone says neither)
  whole("aurone", parent(`O=C1C(=C${PHENYL.replace(/1/g, "2")})OC2=CC=CC=C12`, `- 3 2 - ${PRIMED} 1 7a 7 6 5 4 3a`)),
  whole("isocoumarin", parent("O=C1OC=CC2=CC=CC=C12", "- 1 2 3 4 4a 5 6 7 8 8a")),
  whole("chromone", parent("O=C1C=COC2=CC=CC=C12", "- 4 3 2 1 8a 8 7 6 5 4a")),
  whole("xanthone", parent("O=C1C2=CC=CC=C2OC2=CC=CC=C12", "- 9 9a 1 2 3 4 4a 10 10a 5 6 7 8 8a")),
  whole("acridone", parent("O=C1C2=CC=CC=C2NC2=CC=CC=C12", "- 9 9a 1 2 3 4 4a 10 10a 5 6 7 8 8a"), { also: { N: "10" } }),
  whole("stilbene", STILBENE, { rule: "P-31.1.3.4", source: "read" }),
];

const PHENOLS: Row[] = [
  whole("quercetin", bearing(FLAVONE, "3 5 7 3' 4'")),
  whole("kaempferol", bearing(FLAVONE, "3 5 7 4'")),
  whole("luteolin", bearing(FLAVONE, "5 7 3' 4'")),
  whole("apigenin", bearing(FLAVONE, "5 7 4'")),
  whole("chrysin", bearing(FLAVONE, "5 7")),
  whole("myricetin", bearing(FLAVONE, "3 5 7 3' 4' 5'")),
  whole("galangin", bearing(FLAVONE, "3 5 7")),
  whole("naringenin", bearing(FLAVANONE, "5 7 4'"), signs("2R")),
  whole("hesperetin", bearing(FLAVANONE, "5 7 3'", "4'"), signs("2R")),
  whole("taxifolin", bearing(FLAVANONE, "3 5 7 3' 4'"), met("+", "2R,3R")),
  whole("catechin", CATECHIN, met("+", "2R,3S")),
  whole("epicatechin", CATECHIN, met("-", "2S,3S")),
  whole("gallocatechin", GALLOCATECHIN, met("+", "2R,3S")),
  whole("epigallocatechin", GALLOCATECHIN, met("-", "2S,3S")),
  whole("genistein", bearing(ISOFLAVONE, "5 7 4'")),
  whole("daidzein", bearing(ISOFLAVONE, "7 4'")),
  whole("resveratrol", bearing(STILBENE, "3 5 4'"), trans("\u03b1")),
  whole("umbelliferone", bearing(COUMARIN, "7")),
  whole("scopoletin", bearing(COUMARIN, "7", "6")),
  // (numbered as the coumarin it is, the furan ring's two carbons 4' and 5')
  whole("psoralen", parent("O=C1C=CC2=CC3=C(C=C2O1)OC=C3", "- 2 3 4 4a 5 6 7 8 8a 1 1' 5' 4'")),
  whole("curcumin", parent("O=C(CC(=O)C=CC1=CC(OC)=C(O)C=C1)C=CC1=CC(OC)=C(O)C=C1", "- 3 4 5 - 6 7 - - - - - - - - - 2 1 - - - - - - - - -"), { marks: "1E,6E" }),
];

const CYCLOHEXENE = "C1=CCC(CC1)C(C)=C";
const THUJONE = parent("CC1C(=O)CC2(C(C)C)CC12", "- 4 3 - 2 1 - - - 6 5");
const thujone = (letter: string, spelled: string, hand: string, sign: "+" | "-"): Row[] =>
  [letter, spelled].map((l) => whole(`${l}-thujone`, THUJONE, { marks: hand, hands: { [sign]: hand, [sign === "+" ? "-" : "+"]: mirror(hand) } }));
const OTHERS: Row[] = [
  whole("capsaicin", parent("O=C(CCCCC=CC(C)C)NCC1=CC(OC)=C(O)C=C1", "- 1 2 3 4 5 6 7 8 - - - - - - - - - - - - -"), { marks: "6E" }),
  whole("piperine", parent("O=C(C=CC=CC1=CC2=C(C=C1)OCO2)N1CCCCC1", "- 1 2 3 4 5 - - - - - - - - - - - - - - -"), { marks: "2E,4E" }),
  whole("estragole", parent("COC1=CC=C(CC=C)C=C1", "- - - - - - - - - - -")),
  whole("isopulegol", parent("CC1CCC(C(C)=C)C(O)C1", "- 5 4 3 2 - - - 1 - 6"), met("-", "1S,2R,5S")),
  whole("perillyl alcohol", parent(`OC${CYCLOHEXENE}`, "- 7 1 2 3 4 5 6 8 9 10"), signs("4R")),
  whole("perillyl", parent(`*C${CYCLOHEXENE}`, "7 1 2 3 4 5 6 8 9 10"), { kind: "prefix" }),
  whole("perillaldehyde", parent(`O=C${CYCLOHEXENE}`, "- 7 1 2 3 4 5 6 8 9 10"), signs("4R")),
  ...thujone("\u03b1", "alpha", "1S,4R,5R", "-"),
  ...thujone("\u03b2", "beta", "1S,4S,5R", "+"),
];

const ON_RING = "1 2 3 4 5 6";
const TRYPTAMINE = "\u03b1 \u03b2 3 2 1 7a 7 6 5 4";
/** Amines of a phenyl or indolyl group two carbons away: \u03b1 is the carbon that holds the nitrogen, and the numbers are the ring's. */
const AMINES: Row[] = [
  whole("phenethylamin(e)", parent(`NCC${PHENYL}`, `N \u03b1 \u03b2 ${ON_RING}`)),
  whole("amphetamin(e)", parent(`NC(C)C${PHENYL}`, `N \u03b1 - \u03b2 ${ON_RING}`), signs("\u03b1S")),
  whole("methamphetamin(e)", parent(`N(C)C(C)C${PHENYL}`, `N - \u03b1 - \u03b2 ${ON_RING}`), signs("\u03b1S")),
  whole("mescalin(e)", bearing(parent(`NCC${PHENYL}`, `N \u03b1 \u03b2 ${ON_RING}`), "", "3 4 5")),
  whole("tyramin(e)", bearing(parent(`NCC${PHENYL}`, `N \u03b1 \u03b2 ${ON_RING}`), "4")),
  whole("synephrin(e)", bearing(parent(`N(C)CC${PHENYL}`, `N - \u03b1 \u03b2 ${ON_RING}`), "\u03b2 4"), signs("\u03b2S")),
  whole("psilocin", parent("N(C)(C)CCC1=CNC2=CC=CC(O)=C12", `N - - ${TRYPTAMINE} O4 -`)),
  whole("psilocybin", parent("N(C)(C)CCC1=CNC2=CC=CC(OP(=O)(O)O)=C12", `N - - ${TRYPTAMINE} - - - - - -`)),
];

export const AROMATIC_NAMES: readonly Row[] = [...CLASSES, ...PHENOLS, ...OTHERS, ...AMINES];
