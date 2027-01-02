/**
 * More names as they stand on bottles, read and never written: small compounds by one word, the ions of salts, amides of acetoacetic and
 * salicylic acid, peroxy acids, and organomagnesium halides.
 */
import type { Row } from "../table";
import { none, old } from "./everyday";

const RING = "C1=CC=CC=C1";
const SIX = ["1", "2", "3", "4", "5", "6"];
const HALIDES = [["fluorid(e)", "F"], ["chlorid(e)", "Cl"], ["bromid(e)", "Br"], ["iodid(e)", "I"]] as const;
const whole = (word: string, structure: string, rule: string, more: Partial<Row> = {}) => old(word, "functional", structure, rule, undefined, { ...none, ...more });
const ion = (word: string, charge: "cation" | "anion", structure: string, rule: string, more: Partial<Row> = {}) => old(word, "salt", structure, rule, undefined, { ion: charge, apart: true, ...more });

const COMPOUNDS: Row[] = [
  // (two atoms of the element, IR-3.4.3 of the inorganic names, with the numerical word of P-14.2.1: "-ium" is the element's and no cation's)
  whole("diselenium", "[Se]=[Se]", "P-14.2.1"),
  whole("ditellurium", "[Te]=[Te]", "P-14.2.1"),
  whole("triphosgen(e)", "O=C(OC(Cl)(Cl)Cl)OC(Cl)(Cl)Cl", "P-65.6.3.2.3"),
  whole("diphosgen(e)", "O=C(Cl)OC(Cl)(Cl)Cl", "P-65.6.3.2.3"),
  whole("chloral", "O=CC(Cl)(Cl)Cl", "P-66.6.1.2.1"),
  // (the water is on the carbonyl group, not beside it)
  whole("chloral hydrat(e)", "OC(O)C(Cl)(Cl)Cl", "P-63.1.2"),
  whole("crotonaldehyd(e)", "O=CC=CC", "P-66.6.1.2.1", { marks: "2E", locants: ["", "1", "2", "3", "4"] }),
  whole("epichlorohydrin", "ClCC1CO1", "P-61.3.1"),
  whole("epibromohydrin", "BrCC1CO1", "P-61.3.1"),
  whole("monoglym(e)", "COCCOC", "P-63.2.4.1"),
  whole("diglym(e)", "COCCOCCOC", "P-63.2.4.1"),
  whole("triglym(e)", "COCCOCCOCCOC", "P-63.2.4.1"),
  whole("tetraglym(e)", "COCCOCCOCCOCCOC", "P-63.2.4.1"),
  // (one acyl group named, where the compound has two)
  whole("benzoyl peroxid(e)", `O=C(${RING})OOC(=O)${RING}`, "P-63.3.1"),
  whole("betain(e)", "C[N+](C)(C)CC(=O)[O-]", "P-74.1.2"),
  // (the acid as it is, its oxygen on the iodine; the words alone say the open form, read beside it)
  ...["2-", "o-"].map((l) => whole(`${l}iodoxybenzoic acid`, "O=C1OI(=O)(O)C2=CC=CC=C12", "P-67.1.4.5")),
];

const AMIDES: Row[] = [
  whole("salicylamid(e)", "NC(=O)C1=C(O)C=CC=C1", "P-66.1.1.1.2", { substitution: undefined, locants: ["N", "", "", "1", "2", "", "3", "4", "5", "6"] }),
  whole("salicylanilid(e)", `N(${RING})C(=O)C1=C(O)C=CC=C1`, "P-66.1.1.3.4", { substitution: undefined, locants: ["N", ...SIX.map((l) => `${l}'`), "", "", "1", "2", "", "3", "4", "5", "6"] }),
  whole("acetoacetamid(e)", "NC(=O)CC(=O)C", "P-66.1.1.1.2", { substitution: undefined, locants: ["N", "", "", "2", "3", "", "4"] }),
  // (the numbers without primes are the ring's on most bottles and the chain's by the rule: a name is read by both)
  whole("acetoacetanilid(e)", `N(${RING})C(=O)CC(=O)C`, "P-66.1.1.3.4", { substitution: undefined, locants: ["N", ...SIX, "", "", "", "", "", ""], otherLocants: ["N", ...SIX.map((l) => `${l}'`), "", "", "2", "3", "", "4"] }),
];

/** The esters and salts of the peroxy acids (P-65.1.4): what a group takes the place of is the hydrogen on the outer oxygen. */
const PEROXY: Row[] = [
  ...["peroxybenzoat(e)", "perbenzoat(e)"].map((w) => old(w, "functional", `OOC(=O)${RING}`, "P-65.1.4", ["", "", "", "", ...SIX], { ester: true })),
  ...["peroxyacetat(e)", "peracetat(e)"].map((w) => old(w, "functional", "OOC(=O)C", "P-65.1.4", ["", "", "", "", "2"], { ester: true })),
];

const IODINE: Row[] = [old("iodoxy", "prefix", "*I(=O)=O", "P-67.1.4.5"), ...["iodosyl", "iodoso"].map((w) => old(w, "prefix", "*I=O", "P-67.1.4.5"))];

/** A group on magnesium with a halogen, one molecule and no salt, as Meno draws "PhMgBr"; without a group the words are the salt's. */
const MAGNESIUM: Row[] = HALIDES.slice(1).map(([w, x]) => old(`magnesium ${w}`, "functional", `[MgH]${x}`, "P-69.3", ["*", ""], { needs: "a group" }));

const TRIFLYL = "S(=O)(=O)C(F)(F)F";
const IONS: Row[] = [
  old("sulfoxonium", "functional", "[SH3+]=O", "P-73.1.1.1", ["S", ""], { ion: "cation" }),
  whole("cholin(e)", "OCC[N+](C)(C)C", "P-73.1.1.1", { ion: "cation" }),
  whole("acetylcholin(e)", "CC(=O)OCC[N+](C)(C)C", "P-73.1.1.1", { ion: "cation" }),
  ...["hydrogensulfat(e)", "bisulfat(e)"].map((w) => ion(w, "anion", "OS(=O)(=O)[O-]", "P-77.1.1")),
  ion("hydrogenphosphat(e)", "anion", "OP(=O)([O-])[O-]", "P-67.1.3.1"),
  ion("dihydrogenphosphat(e)", "anion", "OP(=O)(O)[O-]", "P-67.1.3.1"),
  // (by how many of its hydrogens are gone)
  ...([["tribasic", "[O-]P(=O)([O-])[O-]"], ["dibasic", "OP(=O)([O-])[O-]"], ["monobasic", "OP(=O)(O)[O-]"]] as const).flatMap(([w, s]) => ["phosphate ", "phosphate, "].map((p) => ion(p + w, "anion", s, "P-67.1.3.1"))),
  ...["aluminium hydride", "aluminum hydride", "aluminium tetrahydride", "aluminum tetrahydride"].map((w) => ion(w, "anion", "[AlH4-]", "P-77.1.1")),
  ion("chlorochromat(e)", "anion", "[O-][Cr](=O)(=O)Cl", "P-77.1.1"),
  ion("dichromat(e)", "anion", "[O-][Cr](=O)(=O)O[Cr](=O)(=O)[O-]", "P-77.1.1"),
  ion("picrat(e)", "anion", "[O-]C1=C([N+](=O)[O-])C=C([N+](=O)[O-])C=C1[N+](=O)[O-]", "P-72.2.2.2.2"),
  ...["bis(trifluoromethylsulfonyl)imide", "bis(trifluoromethanesulfonyl)imide", "bis((trifluoromethyl)sulfonyl)imide", "bistriflimide", "triflimide"].map((w) => ion(w, "anion", `[N-](${TRIFLYL})${TRIFLYL}`, "P-72.2.2.2.3")),
  ion("bis(fluorosulfonyl)imide", "anion", "[N-](S(=O)(=O)F)S(=O)(=O)F", "P-72.2.2.2.3"),
];

export const BOTTLES: Row[] = [...COMPOUNDS, ...AMIDES, ...PEROXY, ...IODINE, ...MAGNESIUM, ...IONS];
