/**
 * Simple molecules and reagents by name: elements, compounds of two elements by the general rule of the nomenclature of inorganic compounds
 * (IR-5: the element, its oxidation number or the number of the others, and the others), and small molecules with a word of their own.
 * Read as the whole of a name, and never written. What is a molecule is drawn with its bonds; the salts of metals at one to three charges are ions.
 */
import { CHARGES } from "./reagents";

/** Names of one molecule, each with its other names. Nitrogen and oxygen with charges where no form without them has every atom's valence. */
const MOLECULES: readonly (readonly [structure: string, ...names: string[]])[] = [
  // (the gas or the liquid that the element's name means in a laboratory; sulfur, phosphorus and carbon are of several forms)
  ["[H][H]", "hydrogen", "dihydrogen"], ["N#N", "nitrogen", "dinitrogen"], ["O=O", "oxygen", "dioxygen"], ["[O-][O+]=O", "ozone", "trioxygen"],
  ["FF", "fluorine", "difluorine"], ["ClCl", "chlorine", "dichlorine"], ["BrBr", "bromine", "dibromine"], ["II", "iodine", "diiodine"],
  ["[He]", "helium"], ["[Ne]", "neon"], ["[Ar]", "argon"], ["[Kr]", "krypton"], ["[Xe]", "xenon"],
  ["O", "water"], ["N", "ammonia"], ["OO", "hydrogen peroxide"], ["NN.O", "hydrazine hydrate"],
  ["F", "hydrogen fluoride", "hydrofluoric acid"], ["Cl", "hydrogen chloride", "hydrochloric acid"], ["Br", "hydrogen bromide", "hydrobromic acid"], ["I", "hydrogen iodide", "hydroiodic acid", "hydriodic acid"],
  ["C#N", "hydrogen cyanide", "hydrocyanic acid", "prussic acid"], ["S", "hydrogen sulfide", "dihydrogen sulfide"], ["[SeH2]", "hydrogen selenide"], ["N=[N+]=[N-]", "hydrogen azide", "hydrazoic acid"],
  ["[C-]#[O+]", "carbon monoxide"], ["O=C=O", "carbon dioxide"], ["S=C=S", "carbon disulfide"], ["O=C=S", "carbonyl sulfide", "carbon oxysulfide"],
  ["[N]=O", "nitric oxide", "nitrogen monoxide"], ["[N-]=[N+]=O", "nitrous oxide", "dinitrogen monoxide"], ["[O-][N+]=O", "nitrogen dioxide"],
  ["[O-][N+](=O)N=O", "dinitrogen trioxide"], ["[O-][N+](=O)[N+](=O)[O-]", "dinitrogen tetroxide", "dinitrogen tetraoxide"], ["[O-][N+](=O)O[N+](=O)[O-]", "dinitrogen pentoxide", "dinitrogen pentaoxide"],
  ["N#CC#N", "cyanogen"], ["FC#N", "cyanogen fluoride"], ["ClC#N", "cyanogen chloride"], ["BrC#N", "cyanogen bromide"], ["IC#N", "cyanogen iodide"],
  ["O=C(Cl)Cl", "phosgene", "carbonyl chloride", "carbonyl dichloride"], ["O=C(F)F", "carbonyl fluoride", "carbonyl difluoride"],
  ["O=S=O", "sulfur dioxide"], ["O=S(=O)=O", "sulfur trioxide"], ["O=[Se]=O", "selenium dioxide"],
  ["O=S(F)F", "thionyl fluoride"], ["O=S(=O)(F)F", "sulfuryl fluoride"], ["ClSSCl", "disulfur dichloride", "sulfur monochloride"], ["O=[Se](Cl)Cl", "seleninyl chloride", "selenium oxychloride"],
  ["O=P(Cl)(Cl)Cl", "phosphorus oxychloride"], ["O=P(Br)(Br)Br", "phosphoryl bromide", "phosphoryl tribromide", "phosphorus oxybromide"], ["O=P(F)(F)F", "phosphoryl fluoride", "phosphoryl trifluoride"], ["S=P(Cl)(Cl)Cl", "thiophosphoryl chloride"],
  // (the molecule is of four phosphorus atoms, whatever the name counts)
  ["O=P12OP3(=O)OP(=O)(O1)OP(=O)(O2)O3", "phosphorus pentoxide", "phosphorus pentaoxide", "diphosphorus pentoxide", "diphosphorus pentaoxide", "phosphorus(v) oxide", "tetraphosphorus decoxide", "tetraphosphorus decaoxide"],
  ["S=P12SP3(=S)SP(=S)(S1)SP(=S)(S2)S3", "phosphorus pentasulfide", "diphosphorus pentasulfide", "tetraphosphorus decasulfide"],
  ["O=I(=O)OI(=O)=O", "iodine pentoxide", "diiodine pentoxide", "diiodine pentaoxide"], ["O=BOB=O", "boron trioxide", "diboron trioxide", "boric oxide", "boric anhydride"], ["O=[Si]=O", "silicon dioxide"],
  ["O=S(O)O", "sulfurous acid"], ["O=S(=O)(O)Cl", "chlorosulfonic acid", "chlorosulfuric acid"], ["O=S(=O)(O)F", "fluorosulfonic acid", "fluorosulfuric acid"], ["O=[PH2]O", "hypophosphorous acid"], ["O=NO", "nitrous acid"],
  ["OF", "hypofluorous acid"], ["OCl", "hypochlorous acid"], ["OBr", "hypobromous acid"], ["OI", "hypoiodous acid"], ["O=ClO", "chlorous acid"], ["O=Cl(=O)O", "chloric acid"], ["O=Cl(=O)(=O)O", "perchloric acid"], ["O=Br(=O)O", "bromic acid"], ["O=I(=O)O", "iodic acid"],
  ["O=I(=O)(=O)O", "metaperiodic acid"], ["O=I(O)(O)(O)(O)O", "orthoperiodic acid"],
  ["[AlH3]", "alane", "aluminium hydride"],
  // (salts with a word of their own, or with an ion of two atoms)
  ["[Na+].[NH2-]", "sodamide"], ["[K+].[F-].F", "potassium bifluoride", "potassium hydrogen fluoride"],
  ...([["Li", "lithium"], ["Na", "sodium"], ["K", "potassium"]] as const).map(([m, w]) => [`[${m}+].[${m}+].[O-][O-]`, `${w} peroxide`] as const),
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
const OXIDES_OF_TWO: readonly (readonly [structure: string, ...names: string[]])[] = [
  ["O=[V](=O)O[V](=O)=O", "vanadium pentoxide", "divanadium pentoxide", "divanadium pentaoxide", "vanadium(v) oxide"],
  ["O=[Re](=O)(=O)O[Re](=O)(=O)=O", "rhenium heptoxide", "dirhenium heptoxide", "dirhenium heptaoxide", "rhenium(vii) oxide"],
  ...([["[Li+]", "lithium oxide"], ["[Na+]", "sodium oxide"], ["[K+]", "potassium oxide"], ["[Ag+]", "silver oxide", "silver(i) oxide"], ["[Cu+]", "copper(i) oxide", "dicopper oxide"]] as const).map(([m, ...names]) => [`${m}.${m}.[O-2]`, ...names] as const),
  ...([["Mg", "magnesium"], ["Ca", "calcium"], ["Sr", "strontium"], ["Ba", "barium"]] as const).map(([m, w]) => [`[${m}+2].[O-2]`, `${w} oxide`] as const),
  ...([["Al", "aluminium oxide", "aluminium(iii) oxide", "dialuminium trioxide"], ["Fe", "iron(iii) oxide", "diiron trioxide"], ["Cr", "chromium(iii) oxide", "dichromium trioxide"]] as const).map(([m, ...names]) => [`[${m}+3].[${m}+3].[O-2].[O-2].[O-2]`, ...names] as const),
  ...([["Li", "lithium"], ["Na", "sodium"], ["K", "potassium"]] as const).flatMap(([m, w]) => [[`[${m}+].[${m}+].[S-2]`, `${w} sulfide`], [`[${m}+].[SH-]`, `${w} hydrosulfide`, `${w} hydrogen sulfide`]] as const),
];

const ROMAN = ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii"];
/** The numbers before a halide, and before an oxide, whose "a" may be left out there. */
const COUNTS = [[""], ["mono"], ["di"], ["tri"], ["tetra"], ["penta"], ["hexa"], ["hepta"]];
const OXIDE = [[""], ["oxide", "monoxide"], ["dioxide"], ["trioxide"], ["tetroxide", "tetraoxide"]];

function simpleNames(): Map<string, string> {
  const all = new Map<string, string>();
  for (const [structure, ...names] of [...MOLECULES, ...OXIDES_OF_TWO]) for (const name of names) all.set(name, structure);
  for (const [word, el, ...numbers] of HALIDES_OF)
    Object.entries(HALIDES).forEach(([halide, x], i) => {
      for (const n of numbers[i]) {
        const structure = `[${el}]${`(${x})`.repeat(+n - 1)}${x}`;
        all.set(`${word}(${ROMAN[+n]}) ${halide}`, structure);
        all.set(`${word} ${COUNTS[+n][0]}${halide}`, structure);
        if (ONE_MEANT[word] === n) all.set(`${word} ${halide}`, structure);
      }
    });
  for (const [word, el, numbers] of OXIDES)
    for (const n of numbers) {
      const structure = `O=[${el}]${"(=O)".repeat(Math.max(0, +n - 2))}${+n > 1 ? "=O" : ""}`;
      all.set(`${word}(${ROMAN[2 * +n]}) oxide`, structure);
      for (const oxide of OXIDE[+n]) if (oxide !== "oxide" || ["zinc", "cadmium", "nickel"].includes(word)) all.set(`${word} ${oxide}`, structure);
    }
  return all;
}
export const SIMPLE: ReadonlyMap<string, string> = simpleNames();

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
/** The compounds without carbon that are written beside an organic one in an adduct. */
export const BESIDE_ORGANIC: readonly string[] = ["water", "ammonia", "hydrogen fluoride", "hydrogen chloride", "hydrogen bromide", "hydrogen iodide", "hydrogen peroxide", "sulfuric acid", "phosphoric acid", "nitric acid"];
