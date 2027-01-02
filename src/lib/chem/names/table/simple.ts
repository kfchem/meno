/**
 * Simple molecules and reagents by name: elements, compounds of two elements by the general rule of the nomenclature of inorganic compounds
 * (IR-5: the element, its oxidation number or the number of the others, and the others), and small molecules with a word of their own.
 * Read as the whole of a name; the first name of a row is the one that is written (`WRITTEN`), but for those of `ONLY_READ`. What is a molecule is drawn
 * with its bonds; the salts of metals at one to three charges are ions.
 */
import type { Row } from "../table";
import { SIMPLE_IONS } from "./ions";
import { CHARGES, ONLY_CHARGED, REAGENTS } from "./reagents";

type Named = readonly [structure: string, ...names: string[]];
/** Compounds of one carbon atom whose first name the rules give as the preferred one: carbon monoxide (P-13.3.5), the halides of carbonic and cyanic acid (P-65.5.3.1, P-65.5.3.3), these acids (P-65.2.1, P-65.2.2) and cyanamide (P-66.1.6.2). */
const PREFERRED: readonly Named[] = [
  ["[C-]#[O+]", "carbon monoxide"], ["O=C(Cl)Cl", "carbonyl dichloride", "phosgene", "carbonyl chloride"], ["O=C(F)F", "carbonyl difluoride", "carbonyl fluoride"], ["O=C(Br)Br", "carbonyl dibromide"],
  ["OC(=O)O", "carbonic acid"], ["OC#N", "cyanic acid"], ["SC#N", "thiocyanic acid"], ["NC#N", "cyanamide"],
  ["FC#N", "carbononitridic fluoride"], ["ClC#N", "carbononitridic chloride"], ["BrC#N", "carbononitridic bromide"], ["IC#N", "carbononitridic iodide"],
];
/** The names that are written after the preferred one, which is in the table above or made by rule (formonitrile, oxalonitrile, P-66.5.1.2.1). */
const SECOND: readonly Named[] = [
  ["C#N", "hydrogen cyanide", "hydrocyanic acid", "prussic acid"], ["N#CC#N", "cyanogen"], ["FC#N", "cyanogen fluoride"], ["ClC#N", "cyanogen chloride"], ["BrC#N", "cyanogen bromide"], ["IC#N", "cyanogen iodide"],
];
/** Names of one molecule, each with its other names. Nitrogen and oxygen with charges where no form without them has every atom's valence. No name of a compound without carbon is the preferred one: the rules leave that open (P-12.2, P-21.1.1.2). */
const MOLECULES: readonly Named[] = [
  // (the gas or the liquid that the element's name means in a laboratory; sulfur, phosphorus and carbon are of several forms)
  ["[H][H]", "dihydrogen", "hydrogen"], ["N#N", "dinitrogen", "nitrogen"], ["O=O", "dioxygen", "oxygen"], ["[O-][O+]=O", "ozone", "trioxygen"],
  ["FF", "difluorine", "fluorine"], ["ClCl", "dichlorine", "chlorine"], ["BrBr", "dibromine", "bromine"], ["II", "diiodine", "iodine"],
  ["[He]", "helium"], ["[Ne]", "neon"], ["[Ar]", "argon"], ["[Kr]", "krypton"], ["[Xe]", "xenon"], ["[Rn]", "radon"],
  ["O", "water"], ["N", "ammonia"], ["OO", "hydrogen peroxide"],
  ["F", "hydrogen fluoride", "hydrofluoric acid"], ["Cl", "hydrogen chloride", "hydrochloric acid"], ["Br", "hydrogen bromide", "hydrobromic acid"], ["I", "hydrogen iodide", "hydroiodic acid", "hydriodic acid"],
  ["S", "hydrogen sulfide", "dihydrogen sulfide"], ["[SeH2]", "hydrogen selenide"], ["N=[N+]=[N-]", "hydrogen azide", "hydrazoic acid"],
  ["O=C=O", "carbon dioxide"], ["S=C=S", "carbon disulfide"], ["O=C=S", "carbonyl sulfide", "carbon oxysulfide"], ["N=C=O", "isocyanic acid"], ["N=C=S", "isothiocyanic acid"],
  ["[N]=O", "nitrogen monoxide", "nitric oxide"], ["[N-]=[N+]=O", "dinitrogen oxide", "nitrous oxide", "dinitrogen monoxide"], ["[O-][N+]=O", "nitrogen dioxide"],
  ["[O-][N+](=O)N=O", "dinitrogen trioxide"], ["[O-][N+](=O)[N+](=O)[O-]", "dinitrogen tetraoxide", "dinitrogen tetroxide"], ["[O-][N+](=O)O[N+](=O)[O-]", "dinitrogen pentaoxide", "dinitrogen pentoxide"],
  ["O=S=O", "sulfur dioxide"], ["O=S(=O)=O", "sulfur trioxide"], ["O=[Se]=O", "selenium dioxide"],
  // (P-67.1.2.5.1 and table IR-8.2, where the first is "sulfurous dichloride" too)
  ["O=S(F)F", "thionyl difluoride", "thionyl fluoride"], ["O=S(Cl)Cl", "thionyl dichloride", "sulfurous dichloride"], ["O=S(Br)Br", "thionyl dibromide"], ["O=S(=O)(F)F", "sulfuryl difluoride", "sulfuryl fluoride"],
  ["ClSSCl", "disulfur dichloride", "sulfur monochloride"], ["O=[Se](Cl)Cl", "selenous dichloride", "seleninyl chloride", "selenium oxychloride"],
  ["O=P(Br)(Br)Br", "phosphoryl tribromide", "phosphoryl bromide", "phosphorus oxybromide"], ["O=P(F)(F)F", "phosphoryl trifluoride", "phosphoryl fluoride"], ["S=P(Cl)(Cl)Cl", "phosphorothioic trichloride", "thiophosphoryl chloride"],
  // (the molecule is of four phosphorus atoms, whatever the name counts)
  ["O=P12OP3(=O)OP(=O)(O1)OP(=O)(O2)O3", "tetraphosphorus decaoxide", "tetraphosphorus decoxide", "phosphorus pentoxide", "phosphorus pentaoxide", "diphosphorus pentoxide", "diphosphorus pentaoxide", "phosphorus(v) oxide"],
  ["S=P12SP3(=S)SP(=S)(S1)SP(=S)(S2)S3", "tetraphosphorus decasulfide", "phosphorus pentasulfide", "diphosphorus pentasulfide"],
  ["O=I(=O)OI(=O)=O", "diiodine pentaoxide", "diiodine pentoxide", "iodine pentoxide"], ["O=BOB=O", "diboron trioxide", "boron trioxide", "boric oxide", "boric anhydride"], ["O=[Si]=O", "silicon dioxide"],
  ["O=S(O)O", "sulfurous acid"], ["O=S(=O)(O)Cl", "sulfurochloridic acid", "chlorosulfonic acid", "chlorosulfuric acid"], ["O=S(=O)(O)F", "sulfurofluoridic acid", "fluorosulfonic acid", "fluorosulfuric acid"], ["O=S(=O)(O)OS(=O)(=O)O", "disulfuric acid"], ["O=NO", "nitrous acid"],
  ["OF", "hypofluorous acid"], ["OCl", "hypochlorous acid"], ["OBr", "hypobromous acid"], ["OI", "hypoiodous acid"], ["O=ClO", "chlorous acid"], ["O=Cl(=O)O", "chloric acid"], ["O=Cl(=O)(=O)O", "perchloric acid"], ["O=Br(=O)O", "bromic acid"], ["O=I(=O)O", "iodic acid"],
  ["O=I(=O)(=O)O", "metaperiodic acid"], ["O=I(O)(O)(O)(O)O", "orthoperiodic acid"],
  ["[AlH3]", "alumane", "alane", "aluminium hydride", "aluminium trihydride"],
  // (salts with an ion that is in no other table: the hydrides of nitrogen and sulfur less a hydron, P-72.2.2.1)
  ...([["Li", "lithium"], ["Na", "sodium"], ["K", "potassium"]] as const).flatMap(([m, w]) => [
    [`[${m}+].[${m}+].[O-][O-]`, `di${w} peroxide`, `${w} peroxide`], [`[${m}+].[NH2-]`, `${w} azanide`],
    [`[${m}+].[${m}+].[S-2]`, `di${w} sulfide`, `${w} sulfide`], [`[${m}+].[SH-]`, `${w} sulfanide`, `${w} hydrosulfide`, `${w} hydrogen sulfide`],
  ] as const),
];
/** What has its name from another table, or none that is written. */
const ONLY_READ: readonly Named[] = [
  ["NN.O", "hydrazine hydrate"], ["O=P(Cl)(Cl)Cl", "phosphorus oxychloride"], ["O=[PH2]O", "hypophosphorous acid"], ["[Na+].[NH2-]", "sodamide"], ["[K+].[F-].F", "potassium bifluoride", "potassium hydrogen fluoride"],
];

export const HALIDES: Readonly<Record<string, string>> = { fluoride: "F", chloride: "Cl", bromide: "Br", iodide: "I" };
/** How many halogen atoms the molecules of an element have, in the order fluorine, chlorine, bromine, iodine: those that are known. */
const HALIDES_OF: readonly (readonly [element: string, symbol: string, fluorine: string, chlorine: string, bromine: string, iodine: string])[] = [
  ["boron", "B", "3", "3", "3", "3"], ["aluminium", "Al", "", "3", "3", "3"],
  ["carbon", "C", "4", "4", "4", "4"], ["silicon", "Si", "4", "4", "4", "4"], ["germanium", "Ge", "4", "4", "4", "4"], ["tin", "Sn", "4", "4", "4", "4"], ["lead", "Pb", "4", "4", "", ""],
  ["nitrogen", "N", "3", "3", "3", "3"], ["phosphorus", "P", "35", "35", "35", "3"], ["arsenic", "As", "35", "3", "3", "3"], ["antimony", "Sb", "35", "35", "3", "3"],
  ["oxygen", "O", "2", "", "", ""], ["sulfur", "S", "46", "2", "", ""], ["selenium", "Se", "46", "4", "4", ""], ["tellurium", "Te", "46", "4", "4", "4"],
  ["chlorine", "Cl", "135", "", "", ""], ["bromine", "Br", "135", "1", "", ""], ["iodine", "I", "57", "13", "1", ""], ["krypton", "Kr", "2", "", "", ""], ["xenon", "Xe", "246", "", "", ""],
  ["titanium", "Ti", "34", "34", "34", "4"], ["zirconium", "Zr", "4", "4", "4", "4"], ["hafnium", "Hf", "4", "4", "4", "4"],
  ["vanadium", "V", "5", "4", "", ""], ["niobium", "Nb", "5", "5", "5", "5"], ["tantalum", "Ta", "5", "5", "5", "5"],
  ["molybdenum", "Mo", "6", "5", "", ""], ["tungsten", "W", "6", "6", "", ""], ["rhenium", "Re", "67", "5", "", ""], ["osmium", "Os", "6", "", "", ""], ["uranium", "U", "46", "4", "", ""],
  ["ruthenium", "Ru", "", "3", "", ""], ["rhodium", "Rh", "", "3", "", ""], ["iridium", "Ir", "6", "3", "", ""], ["platinum", "Pt", "6", "24", "24", "2"], ["palladium", "Pd", "", "2", "2", "2"],
  ["gold", "Au", "", "13", "3", "1"], ["mercury", "Hg", "2", "2", "2", "2"], ["samarium", "Sm", "", "2", "2", "2"],
];
/** A halide without a number, where one is meant: the element is there with that many halogen atoms only, or the name is in use for that one. */
const ONE_MEANT: Readonly<Record<string, string>> = { boron: "3", aluminium: "3", palladium: "2", iodine: "1", bromine: "1" };

/** Oxides by their names, with bonds where the metal is at four and more, and where the oxide of one atom each is no salt of an alkaline earth metal. */
const OXIDES: readonly (readonly [element: string, symbol: string, oxygens: string])[] = [
  ["titanium", "Ti", "2"], ["zirconium", "Zr", "2"], ["hafnium", "Hf", "2"], ["tin", "Sn", "2"], ["lead", "Pb", "12"], ["germanium", "Ge", "2"], ["tellurium", "Te", "2"],
  ["chromium", "Cr", "3"], ["molybdenum", "Mo", "3"], ["tungsten", "W", "3"], ["manganese", "Mn", "12"], ["ruthenium", "Ru", "24"], ["osmium", "Os", "4"], ["platinum", "Pt", "2"], ["iridium", "Ir", "2"], ["cerium", "Ce", "2"],
  ["zinc", "Zn", "1"], ["cadmium", "Cd", "1"], ["copper", "Cu", "1"], ["iron", "Fe", "1"], ["nickel", "Ni", "1"], ["cobalt", "Co", "1"], ["mercury", "Hg", "1"], ["palladium", "Pd", "1"],
];
const OXIDES_OF_TWO: readonly Named[] = [
  ["O=[V](=O)O[V](=O)=O", "divanadium pentaoxide", "divanadium pentoxide", "vanadium pentoxide", "vanadium(v) oxide"],
  ["O=[Re](=O)(=O)O[Re](=O)(=O)=O", "dirhenium heptaoxide", "dirhenium heptoxide", "rhenium heptoxide", "rhenium(vii) oxide"],
  ...([["[Li+]", "dilithium oxide", "lithium oxide"], ["[Na+]", "disodium oxide", "sodium oxide"], ["[K+]", "dipotassium oxide", "potassium oxide"], ["[Ag+]", "disilver oxide", "silver oxide", "silver(i) oxide"], ["[Cu+]", "dicopper oxide", "copper(i) oxide"]] as const).map(([m, ...names]) => [`${m}.${m}.[O-2]`, ...names] as const),
  ...([["Mg", "magnesium"], ["Ca", "calcium"], ["Sr", "strontium"], ["Ba", "barium"]] as const).map(([m, w]) => [`[${m}+2].[O-2]`, `${w} oxide`] as const),
  ...([["Al", "dialuminium trioxide", "aluminium oxide", "aluminium(iii) oxide"], ["Fe", "diiron trioxide", "iron(iii) oxide"], ["Cr", "dichromium trioxide", "chromium(iii) oxide"]] as const).map(([m, ...names]) => [`[${m}+3].[${m}+3].[O-2].[O-2].[O-2]`, ...names] as const),
];

/** Ions by themselves that no salt has its word from, or that are named otherwise beside a metal (table IX of the nomenclature of inorganic compounds, IR-5.3.3); the first name is the one that is written. */
const IONS_ALONE: readonly Named[] = [
  ["[H+]", "hydron", "hydrogen(1+)"], ["[H-]", "hydride"], ["[2H-]", "deuteride"], ["[3H-]", "tritide"], ["[2H+]", "deuteron"], ["[3H+]", "triton"], ["[O-2]", "oxide", "oxide(2-)"], ["[S-2]", "sulfide", "sulfide(2-)"], ["[N-3]", "nitride", "nitride(3-)"],
  ["[NH2-]", "azanide"], ["[SH-]", "sulfanide"], ["[BH4-]", "boranuide", "tetrahydridoborate(1-)"],
  ["[O][O-]", "superoxide", "dioxide(1-)"], ["[O-][O-]", "dioxide(2-)", "peroxide"], ["I[I-]I", "triiodide", "triiodide(1-)"], ["[N-]=[N+]=[N-]", "azide", "trinitride(1-)"], ["[C-]#N", "cyanide"],
];
/** The anions of salts, each by its word there; of those that are read only the word is read here too. */
const ANIONS: readonly { structure: string; name: string; read: boolean }[] = [...SIMPLE_IONS, ...REAGENTS]
  .filter((r: Row) => r.kind === "salt" && r.ion === "anion" && !!r.structure)
  .map((r) => ({ structure: r.structure!, name: r.word.replace(/\((\w)\)/g, "$1"), read: r.status === "read" }));

/** The metals: an atom alone is the element's name (IR-3.1, IR-3.4), its ion that name and the charge in brackets, "iron(3+)" (IR-5.3.2.2). */
const METAL_WORDS: ReadonlyMap<string, string> = new Map(
  [...[...CHARGES, ...ONLY_CHARGED].map(([metals]) => metals), "titanium:Ti zirconium:Zr hafnium:Hf niobium:Nb tantalum:Ta molybdenum:Mo tungsten:W rhenium:Re osmium:Os iridium:Ir thorium:Th uranium:U radium:Ra"]
    .flatMap((metals) => metals.split(" ").map((m) => m.split(":") as [string, string]))
    // (of two spellings the first)
    .filter(([, el], i, all) => all.findIndex(([, other]) => other === el) === i)
    .map(([word, el]) => [el, word] as const),
);
/** The most charges a metal's ion of one atom is named with. */
const MOST_CHARGES = 4;
/** Whether the element is a metal: an atom of one beside other compounds is the middle of a complex, which has no name here. */
export const namedAsMetal = (el: string): boolean => METAL_WORDS.has(el);

const ROMAN = ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii"];
/** The numbers before a halide, and before an oxide, whose "a" may be left out there. */
const COUNTS = [[""], ["mono"], ["di"], ["tri"], ["tetra"], ["penta"], ["hexa"], ["hepta"]];
const OXIDE = [[""], ["oxide", "monoxide"], ["dioxide"], ["trioxide"], ["tetroxide", "tetraoxide"]];

/** The halides of boron and silicon are written on their hydrides (P-67.1.2.5.2), "trifluoroborane"; those of carbon are organic compounds. */
const ON_HYDRIDE: Readonly<Record<string, string>> = { boron: "borane", silicon: "silane" };
/** A name that is written, of the compound `structure`; `second`, one that stands after the preferred name. */
type Written = { structure: string; name: string; preferred?: true; second?: true };
const written: Written[] = [
  ...PREFERRED.map(([structure, name]) => ({ structure, name, preferred: true as const })),
  ...SECOND.map(([structure, name]) => ({ structure, name, second: true as const })),
  ...[...MOLECULES, ...OXIDES_OF_TWO, ...IONS_ALONE].map(([structure, name]) => ({ structure, name })),
  ...ANIONS.filter((r) => !r.read).map(({ structure, name }) => ({ structure, name })),
];

function simpleNames(): Map<string, string> {
  const all = new Map<string, string>(ANIONS.map((r) => [r.name, r.structure]));
  for (const [structure, ...names] of [...PREFERRED, ...SECOND, ...MOLECULES, ...ONLY_READ, ...OXIDES_OF_TWO, ...IONS_ALONE]) for (const name of names) all.set(name, structure);
  for (const [word, el, ...numbers] of HALIDES_OF)
    Object.entries(HALIDES).forEach(([halide, x], i) => {
      for (const n of numbers[i]) {
        const structure = `[${el}]${`(${x})`.repeat(+n - 1)}${x}`;
        all.set(`${word}(${ROMAN[+n]}) ${halide}`, structure);
        all.set(`${word} ${COUNTS[+n][0]}${halide}`, structure);
        if (ONE_MEANT[word] === n) all.set(`${word} ${halide}`, structure);
        if (word !== "carbon") written.push({ structure, name: ON_HYDRIDE[word] ? `${COUNTS[+n][0]}${halide.replace(/ide$/, "o")}${ON_HYDRIDE[word]}` : `${word} ${COUNTS[+n][0]}${halide}` });
      }
    });
  for (const [word, el, numbers] of OXIDES)
    for (const n of numbers) {
      const structure = `O=[${el}]${"(=O)".repeat(Math.max(0, +n - 2))}${+n > 1 ? "=O" : ""}`;
      all.set(`${word}(${ROMAN[2 * +n]}) oxide`, structure);
      for (const oxide of OXIDE[+n]) if (oxide !== "oxide" || ["zinc", "cadmium", "nickel"].includes(word)) all.set(`${word} ${oxide}`, structure);
      if (+n > 1) written.push({ structure, name: `${word} ${OXIDE[+n][OXIDE[+n].length - 1]}` });
    }
  for (const [el, word] of METAL_WORDS)
    for (let n = 0; n <= MOST_CHARGES; n++) {
      const [structure, name] = n ? [`[${el}+${n > 1 ? n : ""}]`, `${word}(${n}+)`] : [`[${el}]`, word];
      all.set(name, structure);
      written.push({ structure, name });
    }
  return all;
}
export const SIMPLE: ReadonlyMap<string, string> = simpleNames();
/** The names that are written of these, each of one compound: with the numbers of atoms (IR-5.2), no letter of a number left out. */
export const WRITTEN: readonly Written[] = written;

/** Spellings of one element, as they are and as the names above have them. */
export const SPELLINGS: readonly (readonly [RegExp, string])[] = [[/sulph/g, "sulf"], [/aluminum/g, "aluminium"], [/\bcesium/g, "caesium"]];

/** The older words of a metal at its lower and its higher charge, and the name with the number that each is. */
export const BY_CHARGE: Readonly<Record<string, string>> = {
  stannous: "tin(ii)", stannic: "tin(iv)", plumbous: "lead(ii)", plumbic: "lead(iv)", ferrous: "iron(ii)", ferric: "iron(iii)", cuprous: "copper(i)", cupric: "copper(ii)", mercuric: "mercury(ii)", aurous: "gold(i)", auric: "gold(iii)",
  nickelous: "nickel(ii)", cobaltous: "cobalt(ii)", manganous: "manganese(ii)", chromous: "chromium(ii)", chromic: "chromium(iii)", cerous: "cerium(iii)", thallous: "thallium(i)", titanic: "titanium(iv)",
};

/** A metal without its charge before these, where one salt is meant: "cobalt chloride", "copper sulfate"; iron and tin are as often at either of two. */
export const CHARGE_MEANT: readonly (readonly [metal: RegExp, anion: RegExp, number: string])[] = [
  [/^(?:nickel|cobalt|manganese|lead)$/, /^(?:di)?(?:fluoride|chloride|bromide|iodide|sulfate|nitrate|carbonate|acetate)$/, "ii"],
  [/^(?:aluminium|gallium|indium|scandium|yttrium|lanthanum|bismuth)$/, /^(?:tri)?(?:fluoride|chloride|bromide|iodide|sulfate|nitrate)$/, "iii"],
  [/^copper$/, /^(?:sulfate|nitrate|carbonate|acetate)$/, "ii"],
  [/^copper$/, /^(?:cyanide|iodide)$/, "i"],
];

/** The metals that have an ion of so many charges: "iron trichloride" is the salt that "iron(III) chloride" is. */
export const ION_OF: ReadonlyMap<string, readonly number[]> = new Map(CHARGES.flatMap(([metals, charges]) => metals.split(" ").map((m) => [m.split(":")[0], charges] as const)));
export const COUNT_WORDS: readonly string[] = COUNTS.map(([w]) => w);
export const NUMERALS: readonly string[] = ROMAN;

/** What is written between the parts of an adduct, its numbers behind them: "4-nitrobenzoic acid\u2014quinolin-8-ol (1/1)" (P-14.8.1). */
export const ADDUCT = "\u2014";
/** One water of a hydrate, and the word. */
export const HYDRATES = ["mono", "hydrate"] as const;
