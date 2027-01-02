/** What is said after a steroid's name of a ring on its oxygens: a ketone's ketal by its alcohol, a diol's by its ketone or aldehyde. */
/** By the alcohol's word, what takes the place of the ketone's oxygen: a chain between two bonds of its carbon, or a group twice. */
export const KETALS: Readonly<Record<string, { carbons: string[]; ring: boolean }>> = {
  ...Object.fromEntries(["ethylene", "1,2-ethanediyl", "ethane-1,2-diyl"].map((w) => [w, { carbons: ["C", "C"], ring: true }])),
  ...Object.fromEntries(["trimethylene", "1,3-propanediyl", "propane-1,3-diyl"].map((w) => [w, { carbons: ["C", "C", "C"], ring: true }])),
  dimethyl: { carbons: ["C"], ring: false },
  diethyl: { carbons: ["C", "C"], ring: false },
};
/** By the word after "with", the chains on the carbon between the two oxygens, by their lengths. */
export const ON_DIOLS: Readonly<Record<string, readonly number[]>> = { acetone: [1, 1], formaldehyde: [], butyraldehyde: [3] };
/** Acids of sulfur and phosphorus after an alcohol's name, as its esters: "phenol sulfate", "cyclohexanol dihydrogen phosphate", "ethane-1,2-diol bis(hydrogen sulfate)" (the esters of P-67.1.3.2 by the older way of naming). */
export const ON_ALCOHOL = /^(.*ol) (?:(mono|bis|tris|(?:di|tri)(?!hydrogen))?\(?(?:(?:hydrogen )?(?=sul)|(?:(?:di)?hydrogen )?(?=phos)|(?=[afpb]))(sulfate|sulphate|phosphate|acetate|formate|propionate|butyrate|benzoate))\)?$/i;
/** How many of them a word before the acid's says. */
export const ACIDS_SAID: Readonly<Record<string, number>> = { mono: 1, di: 2, bis: 2, tri: 3, tris: 3 };
/** "quinine methyl carbonate": the half ester of carbonic acid, which has no salts to be met, on a compound's one hydroxy group (P-65.6.3.3.1). */
export const ALKYL_CARBONATE = /^(\S.*) ((?:meth|eth|prop|isoprop|but|isobut|benz|phen)yl) carbonate$/i;
export const ALCOHOLS_ACIDS: Readonly<Record<string, string>> = { sulfate: "sulfuric acid", sulphate: "sulfuric acid", phosphate: "phosphoric acid", acetate: "acetic acid", formate: "formic acid", propionate: "propionic acid", butyrate: "butyric acid", benzoate: "benzoic acid" };
/** Acids on hydroxy groups of the places said, after the whole name: "17,21-dipropionate", "17-(2-furoate)". */
export const PLACED_ESTERS = "(\\d+(?:,\\d+)*)-(di|tri)?(?:\\(([\\da-z,-]+)ate\\)|([a-z]+)ate)";
export const ACID_OF = "ic acid";
export const HOW_MANY: Readonly<Record<string, number>> = { di: 2, tri: 3 };
/** The lactone of an acid whose carbon is on one place and its oxygen on another, and of one on the third carbon from its own. */
export const CARBOLACTONE = "carbolactone";
export const GAMMA_LACTONE = "(?:gamma|\u03b3)-lactone";
export const KETAL_WORDS = "(?:acetal|ketal)";
export const CYCLIC = "cyclic";
export const TWICE = "bis";
export const WITH = "with";
