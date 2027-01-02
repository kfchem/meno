/**
 * Names as they stand on bottles and in experimental parts, where no rule makes them from their words or the rule's name has gone out of use:
 * read, and never written but for the anions without a mark of `OLDER_ANION`.
 */
import type { Row } from "../table";
import { none, old } from "./everyday";

const RING = "C1=CC=CC=C1";
const whole = (word: string, structure: string, rule: string, locants?: readonly string[], more: Partial<Row> = {}): Row => old(word, "functional", structure, rule, locants, locants ? more : { ...none, ...more });
const HALOGENS = [["fluorid(e)", "F"], ["chlorid(e)", "Cl"], ["bromid(e)", "Br"], ["iodid(e)", "I"]] as const;
/** A word with the letter of an older numbering before it, spelled out and as it is. */
const greek = (letter: string, sign: string, word: string, ...rest: [structure: string, rule: string, locants?: readonly string[], more?: Partial<Row>]) => [`${letter}-`, `${sign}-`].map((l) => whole(l + word, ...rest));

/** Halides of an atom that is not carbon, each a compound by itself. */
const HALIDES: Row[] = [
  ...HALOGENS.map(([w, x]) => whole(`phosphorus tri${w}`, `P(${x})(${x})${x}`, "P-68.3.2.2")),
  ...HALOGENS.slice(0, 3).map(([w, x]) => whole(`phosphorus penta${w}`, `P(${x})(${x})(${x})(${x})${x}`, "P-68.3.2.2")),
  ...HALOGENS.map(([w, x]) => whole(`boron tri${w}`, `B(${x})(${x})${x}`, "P-68.1.2")),
  ...["boron trifluoride diethyl etherate", "boron trifluoride etherate"].map((w) => whole(w, "F[B-](F)(F)[O+](CC)CC", "P-68.1.2")),
  ...HALOGENS.slice(1, 3).map(([w, x]) => whole(`thionyl ${w}`, `O=S(${x})${x}`, "P-67.1.2.5")),
];

const SILICON_BORON: Row[] = [
  whole("hexamethyldisilazan(e)", "C[Si](C)(C)N[Si](C)(C)C", "P-68.2.2"),
  whole("boc anhydride", "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C", "P-65.7.1"),
  whole("bis(pinacolato)diboron", "CC1(C)OB(OC1(C)C)B1OC(C)(C)C(C)(C)O1", "P-68.1.4.1"),
  whole("pinacolboran(e)", "CC1(C)OBOC1(C)C", "P-68.1.4.1"),
];

const AROUND = ["3", "3a", "4", "5", "6", "7", "7a"];
/** Rings by a word of their own. */
const RINGS: Row[] = [
  whole("oxindol(e)", "O=C1CC2=CC=CC=C2N1", "P-64.3.1", ["", "2", ...AROUND, "1"]),
  whole("isatin", "O=C1C(=O)C2=CC=CC=C2N1", "P-64.3.1", ["", "2", "3", "", ...AROUND.slice(1), "1"]),
  whole("coumarin", "O=C1C=CC2=CC=CC=C2O1", "P-65.6.3.5.1", ["", "2", "3", "4", "4a", "5", "6", "7", "8", "8a", "1"]),
  ...greek("alpha", "\u03b1", "tetralon(e)", "O=C1CCCC2=CC=CC=C12", "P-64.3.1"),
  ...greek("beta", "\u03b2", "tetralon(e)", "O=C1CCC2=CC=CC=C2C1", "P-64.3.1"),
  ...greek("beta", "\u03b2", "propiolacton(e)", "O=C1CCO1", "P-65.6.3.5.1"),
  ...greek("gamma", "\u03b3", "butyrolacton(e)", "O=C1CCCO1", "P-65.6.3.5.1"),
  ...greek("gamma", "\u03b3", "valerolacton(e)", "O=C1CCC(C)O1", "P-65.6.3.5.1"),
  ...greek("delta", "\u03b4", "valerolacton(e)", "O=C1CCCCO1", "P-65.6.3.5.1"),
  ...greek("epsilon", "\u03b5", "caprolacton(e)", "O=C1CCCCCO1", "P-65.6.3.5.1"),
  ...greek("epsilon", "\u03b5", "caprolactam", "O=C1NCCCCC1", "P-66.1.5.1"),
  // (two rings on one bond: both hydrogens of it on one side, or not)
  ...([["cis", "s"], ["trans", "r"]] as const).map(([w, l]) =>
    old(`${w}-decalin`, "parent", "C1CCC2CCCCC2C1", "P-31.2.3", ["2", "3", "4", "4a", "5", "6", "7", "8", "8a", "1"], { marks: `4a${l},8a${l}` }),
  ),
  ...([["1", "NC1=CC=CC2=CC=CC=C12", ["N", "1", "2", "3", "4", "4a", "5", "6", "7", "8", "8a"]], ["2", "NC1=CC2=CC=CC=C2C=C1", ["N", "2", "1", "8a", "8", "7", "6", "5", "4a", "4", "3"]]] as const).map(([l, s, on]) =>
    whole(`${l}-naphthylamin(e)`, s, "P-62.2.1.1.2", on),
  ),
  // (the acid of a side chain on a ring, both by their own names: P-15.6.1)
  ...([["acet", "C"], ["propion", "CC"], ["butyr", "CCC"]] as const).map(([w, chain]) =>
    whole(`indole-3-${w}ic acid`, `OC(=O)${chain}C1=CNC2=CC=CC=C12`, "P-15.6.1", ["", "", "", ...Array<string>(chain.length).fill(""), "3", "2", "1", "7a", "7", "6", "5", "4", "3a"]),
  ),
  whole("indole-3-acetonitril(e)", "N#CCC1=CNC2=CC=CC=C12", "P-15.6.1", ["", "", "", "3", "2", "1", "7a", "7", "6", "5", "4", "3a"]),
];

/** Indole with N in place of the CH at a place of its six-membered ring, by indole's numbers (P-15.4); the fused name has the same ones. */
const AZAINDOLES: Row[] = ([["4", "C1CNC2CCCNC12"], ["5", "C1CNC2CCNCC12"], ["6", "C1CNC2CNCCC12"], ["7", "C1CNC2NCCCC12"]] as const).map(([l, s]) =>
  old(`${l}-azaindol(e)`, "parent", s, "P-15.4", undefined, { mancude: true, fused: true, hydrogen: "1" }),
);

const OTHERS: Row[] = [
  // (older: boronic acid as an ending, P-68.1.4.1)
  old("boronic acid", "suffix", "*B(O)O", "P-68.1.4.1"),
  whole("phosphonoacetic acid", "OC(=O)CP(=O)(O)O", "P-65.1.2.4", ["", "", "", "2", "", "", "", ""], { onAcid: true }),
  whole("2-phosphonopropionat(e)", "OC(=O)C(C)P(=O)(O)O", "P-65.6.3.3.2", ["", "", "", "2", "3", "", "", "", ""], { ester: true, onAcid: true }),
  whole("dansyl chlorid(e)", "CN(C)C1=CC=CC2=C1C=CC=C2S(=O)(=O)Cl", "P-65.5.1"),
  whole("phosphonoacetat(e)", "OC(=O)CP(=O)(O)O", "P-65.6.3.3.2", ["", "", "", "2", "", "", "", ""], { ester: true, onAcid: true }),
  // (on a bottle the ester of diphenyl phosphate; by its words, two phenyl groups on phosphorus: both are read)
  whole("diphenylphosphoryl azid(e)", `O=P(N=[N+]=[N-])(O${RING})O${RING.replace(/1/g, "2")}`, "P-67.1.2.5"),
  whole("diphenylphosphoryl chlorid(e)", `O=P(Cl)(O${RING})O${RING.replace(/1/g, "2")}`, "P-67.1.2.5"),
  ...["n-phenylbis(trifluoromethanesulfonimid(e))", "n-phenyltriflimid(e)"].map((w) => whole(w.replace("(e)", "e"), `N(${RING})(S(=O)(=O)C(F)(F)F)S(=O)(=O)C(F)(F)F`, "P-66.1.1.1.2.1")),
  ...["", "2,2'-"].map((l) => whole(`${l}azobisisobutyronitril(e)`, "N#CC(C)(C)N=NC(C)(C)C#N", "P-66.5.1.2.1")),
];

const GROUPS: Row[] = [
  old("neopentyl glycol", "functional", "CC(C)(CO)CO", "P-63.1.1.2", undefined, none),
  old("benzoylformic acid", "functional", `OC(=O)C(=O)${RING}`, "P-65.1.1.2.2", ["", "", "", "", "", "1", "2", "3", "4", "5", "6"]),
  old("benzoylformat(e)", "functional", `OC(=O)C(=O)${RING}`, "P-65.6.3.2.1", ["", "", "", "", "", "1", "2", "3", "4", "5", "6"], { ester: true }),
  // (one group, the acid chloride's, never chlorine beside a formyl group)
  old("chloroformyl", "prefix", "*C(=O)Cl", "P-65.2.1.5", undefined, { ...none, united: true }),
  old("mesyl", "prefix", "*S(=O)(=O)C", "P-65.3.2.2.2", undefined, none),
  old("tosyl", "prefix", "*S(=O)(=O)C1=CC=C(C)C=C1", "P-65.3.2.2.2", undefined, none),
  old("9-fluorenylmethyl", "prefix", "*CC1C2=CC=CC=C2C2=CC=CC=C12", "P-29.6.3", undefined, none),
];

/** Esters and salts of sulfonic acids by the short words of their acyl groups. */
const SULFONATES: Row[] = ([["triflat(e)", "S(=O)(=O)C(F)(F)F"], ["mesylat(e)", "S(=O)(=O)C"], ["tosylat(e)", "S(=O)(=O)C1=CC=C(C)C=C1"]] as const).flatMap(([w, s]) => [
  old(w, "class", `*O${s}`, "P-65.6.3.3.1", undefined, none),
  old(w, "salt", `[O-]${s}`, "P-77.1.1", undefined, { ion: "anion", apart: true }),
]);

/** Metals and the charges their ions of one atom have in salts; of mercury(1+) there is a pair, and those of four charges and more are in no simple salt. */
export const CHARGES: readonly (readonly [string, readonly number[]])[] = [
  ["lithium:Li sodium:Na potassium:K rubidium:Rb caesium:Cs cesium:Cs silver:Ag", [1]],
  ["beryllium:Be magnesium:Mg calcium:Ca strontium:Sr barium:Ba zinc:Zn cadmium:Cd nickel:Ni tin:Sn lead:Pb", [2]],
  ["aluminium:Al aluminum:Al gallium:Ga indium:In scandium:Sc yttrium:Y lanthanum:La cerium:Ce praseodymium:Pr neodymium:Nd samarium:Sm gadolinium:Gd terbium:Tb dysprosium:Dy holmium:Ho erbium:Er thulium:Tm lutetium:Lu bismuth:Bi", [3]],
  ["copper:Cu", [1, 2]],
  ["thallium:Tl", [1, 3]],
  ["iron:Fe cobalt:Co manganese:Mn chromium:Cr vanadium:V europium:Eu ytterbium:Yb", [2, 3]],
];

/** Metals whose bonds in their simple compounds are to the atoms beside them ("mercury(II) chloride"): an ion is there only where the name says its charge. */
export const ONLY_CHARGED: typeof CHARGES = [
  ["mercury:Hg palladium:Pd platinum:Pt", [2]],
  ["rhodium:Rh ruthenium:Ru", [3]],
  ["gold:Au", [1, 3]],
];

/** What is written too, and not said to be preferred. */
const general = { status: "general" } as const;
/** Metals whose ion has one charge only, which the name of a salt then leaves out: first in the list, as the first word is the one written. Of every other the charge is written, "iron(3+)" (IR-5.4.2.2). */
const ONE_CHARGE: ReadonlyMap<string, string> = new Map([["rubidium", "[Rb+]"], ["silver", "[Ag+]"], ["barium", "[Ba+2]"], ["strontium", "[Sr+2]"], ["cadmium", "[Cd+2]"], ["zinc", "[Zn+2]"], ["aluminium", "[Al+3]"]]);

/** The anions that have a newer word, or are written by another rule. */
const OLDER_ANION = /^(?:bi|metabi|pyro|hydro|per)sulf|^(?:ortho|pyro)phosph|^edet/;
const IONS: Row[] = [
  ...[...ONE_CHARGE].map(([w, s]) => old(w, "salt", s, "P-65.6.2.1", undefined, { ion: "cation", ...general })),
  ...([["aluminum", "[Al+3]"], ["ferrous", "[Fe+2]"], ["ferric", "[Fe+3]"], ["cuprous", "[Cu+]"], ["cupric", "[Cu+2]"]] as const).map(([w, s]) =>
    old(w, "salt", s, "P-77.1.1", undefined, { ion: "cation" }),
  ),
  // (a metal with its charge, or with the oxidation number that is the same for an ion of one atom: "iron(3+)", "iron(iii)")
  ...[...CHARGES, ...ONLY_CHARGED].flatMap(([metals, charges], row) => metals.split(" ").flatMap((m) => {
    const [word, el] = m.split(":");
    return charges.flatMap((n) => [...(row < CHARGES.length ? [`${word}(${"i".repeat(n)})`] : []), `${word}(${n}+)`].map((w) => old(w, "salt", `[${el}+${n > 1 ? n : ""}]`, "P-77.1.1", undefined, { ion: "cation", ...(w.endsWith("+)") ? general : {}) })));
  })),
  ...([["thiosulfat(e)", "[O-]S(=O)(=S)[O-]"], ["sulfit(e)", "[O-]S(=O)[O-]"], ["hydrogen sulfit(e)", "OS(=O)[O-]"], ["selenat(e)", "[O-][Se](=O)(=O)[O-]"], ["selenit(e)", "[O-][Se](=O)[O-]"], ["sulfid(e)", "[S-2]"],
    ["arsenat(e)", "[O-][As](=O)([O-])[O-]"], ["hydrogen arsenat(e)", "O[As](=O)([O-])[O-]"], ["dihydrogen arsenat(e)", "O[As](=O)(O)[O-]"]] as const).map(([w, s]) =>
    old(w, "salt", s, "P-77.1.1", undefined, { ion: "anion", apart: true, ...general }),
  ),
  // ("bisulfite" and the like are in the nomenclature of inorganic compounds "hydrogen sulfite", IR-8.5; "pyro" and "meta" are older words for the acid less water)
  ...([["bisulfit(e)", "OS(=O)[O-]"], ["disulfit(e)", "[O-]S(=O)S(=O)(=O)[O-]"], ["metabisulfit(e)", "[O-]S(=O)S(=O)(=O)[O-]"], ["pyrosulfit(e)", "[O-]S(=O)S(=O)(=O)[O-]"],
    ["dithionit(e)", "[O-]S(=O)S(=O)[O-]"], ["hydrosulfit(e)", "[O-]S(=O)S(=O)[O-]"], ["persulfat(e)", "[O-]S(=O)(=O)OOS(=O)(=O)[O-]"], ["peroxydisulfat(e)", "[O-]S(=O)(=O)OOS(=O)(=O)[O-]"], ["chromat(e)", "[O-][Cr](=O)(=O)[O-]"], ["permanganat(e)", "[O-][Mn](=O)(=O)=O"],
    ["hypochlorit(e)", "[O-]Cl"], ["chlorit(e)", "[O-]Cl=O"], ["chlorat(e)", "[O-]Cl(=O)=O"], ["bromat(e)", "[O-]Br(=O)=O"], ["iodat(e)", "[O-]I(=O)=O"], ["periodat(e)", "[O-]I(=O)(=O)=O"], ["cyanat(e)", "[O-]C#N"], ["nitrit(e)", "[O-]N=O"],
    ["orthophosphat(e)", "[O-]P(=O)([O-])[O-]"], ["pyrophosphat(e)", "[O-]P(=O)([O-])OP(=O)([O-])[O-]"], ["edetat(e)", "[O-]C(=O)CN(CCN(CC(=O)[O-])CC(=O)[O-])CC(=O)[O-]"]] as const).map(([w, s]) =>
    old(w, "salt", s, "P-77.1.1", undefined, { ion: "anion", apart: true, status: OLDER_ANION.test(w) ? "read" : "general" }),
  ),
  old("phosphat(e)", "salt", "[O-]P(=O)([O-])[O-]", "P-67.1.3.1", undefined, { ion: "anion", apart: true, ...general }),
  old("hydrogen phosphat(e)", "salt", "OP(=O)([O-])[O-]", "P-67.1.3.1", undefined, { ion: "anion", apart: true, ...general }),
  old("dihydrogen phosphat(e)", "salt", "OP(=O)(O)[O-]", "P-67.1.3.1", undefined, { ion: "anion", apart: true, ...general }),
];

export const REAGENTS: Row[] = [...HALIDES, ...SILICON_BORON, ...RINGS, ...AZAINDOLES, ...OTHERS, ...GROUPS, ...SULFONATES, ...IONS];
