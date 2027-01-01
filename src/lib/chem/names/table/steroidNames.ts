/**
 * The kept names of steroids (table 2 of 3S-4.9 and table 3 of 3S-9.1 of the recommendations of 1989), each as the parts of the semisystematic name
 * it stands for: what is read is that name, never a structure entered here.
 */
export type SteroidName = {
  /** What stands before the whole name: E, Z, R and S. A name with it takes no more groups, which could turn a letter (note 3 of 3S-9.1). */
  lead?: string;
  /** The hydroxy groups that such a name takes all the same, because they stand where they turn no letter. */
  takes?: RegExp;
  hydroxy: readonly string[];
  oxo?: readonly string[];
  /** The sides of the parent and what else is said of its rings, then the parent with its double bonds, without a final e. */
  before?: string;
  parent: string;
  /** The place its acetate has where none is said, though there are several (3S-4.9, table 2). */
  acetate?: string;
};
const s = (parent: string, hydroxy: string, oxo = "", more: Partial<SteroidName> = {}): SteroidName => ({ parent, hydroxy: hydroxy ? hydroxy.split(" ") : [], ...(oxo ? { oxo: oxo.split(" ") } : {}), ...more });
// (at 1 with its side, and at 25: neither changes which side of 5(6), 7(8) or 22(23) comes first)
const VITAMIN_TAKES = /^(?:1-?alpha|25|1-?alpha,25-di)-?hydroxy-?$/;
const calciol = (words: string[], hydroxy: string, lead: string, parent = "9,10-secocholesta-5,7,10(19)-trien", more: Partial<SteroidName> = {}) => Object.fromEntries(words.map((w) => [w, s(parent, hydroxy, "", { lead, ...more })]));
const D2 = "9,10-secoergosta-5,7,10(19),22-tetraen";
const A = { before: "5alpha-" };
const B = { before: "5beta-" };
const ESTRA = "estra-1,3,5(10)-trien";

export const STEROID_NAMES: Readonly<Record<string, SteroidName>> = {
  // corticoids, sex hormones, sterols and aglycones by the names on their bottles (P-101.1)
  prednisolone: s("pregna-1,4-dien", "11beta 17 21", "3 20", { acetate: "21" }),
  prednisone: s("pregna-1,4-dien", "17 21", "3 11 20", { acetate: "21" }),
  dexamethasone: s("pregna-1,4-dien", "11beta 17 21", "3 20", { before: "9-fluoro-16alpha-methyl", acetate: "21" }),
  betamethasone: s("pregna-1,4-dien", "11beta 17 21", "3 20", { before: "9-fluoro-16beta-methyl", acetate: "21" }),
  triamcinolone: s("pregna-1,4-dien", "11beta 16alpha 17 21", "3 20", { before: "9-fluoro" }),
  fludrocortisone: s("pregn-4-en", "11beta 17 21", "3 20", { before: "9-fluoro", acetate: "21" }),
  ...Object.fromEntries(["methylprednisolone", "6alpha-methylprednisolone"].map((w) => [w, s("pregna-1,4-dien", "11beta 17 21", "3 20", { before: "6alpha-methyl", acetate: "21" })])),
  ...Object.fromEntries(["cortodoxone", "11-deoxycortisol"].map((w) => [w, s("pregn-4-en", "17 21", "3 20")])),
  ...Object.fromEntries(["dehydroepiandrosterone", "prasterone", "dhea"].map((w) => [w, s("androst-5-en", "3beta", "17")])),
  pregnenolone: s("pregn-5-en", "3beta", "20"),
  androstenedione: s("androst-4-en", "", "3 17"),
  ...Object.fromEntries(["dihydrotestosterone", "5alpha-dihydrotestosterone", "androstanolone", "stanolone"].map((w) => [w, s("androstan", "17beta", "3", A)])),
  nandrolone: s("estr-4-en", "17beta", "3"),
  medroxyprogesterone: s("pregn-4-en", "17", "3 20", { before: "6alpha-methyl" }),
  ...Object.fromEntries(["beta-sitosterol", "sitosterol"].map((w) => [w, s("stigmast-5-en", "3beta")])),
  stigmasterol: s("stigmasta-5,22-dien", "3beta", "", { lead: "(22E)-" }),
  campesterol: s("campest-5-en", "3beta"),
  "7-dehydrocholesterol": s("cholesta-5,7-dien", "3beta"),
  cholestanol: s("cholestan", "3beta", "", A),
  // (the sterols hydrogenated, 5alpha, and the one of 5beta; without its places the ending alone would say any carbon)
  campestanol: s("campestan", "3beta", "", A),
  ...Object.fromEntries(["stigmastanol", "sitostanol", "beta-sitostanol"].map((w) => [w, s("stigmastan", "3beta", "", A)])),
  ergostanol: s("ergostan", "3beta", "", A),
  coprostanol: s("cholestan", "3beta", "", B),
  // (the 16-enes by the names they are known by)
  androstenone: s("androst-16-en", "", "3", A),
  androstenol: s("androst-16-en", "3alpha", "", A),
  androstadienone: s("androsta-4,16-dien", "", "3"),
  // (the lactol, as the table has it: not the aldehyde it opens to)
  aldosterone: s("pregn-4-en", "18 21", "3 20", { before: "11beta,18-epoxy-" }),
  androsterone: s("androstan", "3alpha", "17", A),
  cholesterol: s("cholest-5-en", "3beta"),
  corticosterone: s("pregn-4-en", "11beta 21", "3 20"),
  cortisol: s("pregn-4-en", "11beta 17 21", "3 20", { acetate: "21" }),
  hydrocortisone: s("pregn-4-en", "11beta 17 21", "3 20", { acetate: "21" }),
  cortisone: s("pregn-4-en", "17 21", "3 11 20", { acetate: "21" }),
  deoxycorticosterone: s("pregn-4-en", "21", "3 20"),
  ecdysone: s("cholest-7-en", "2beta 3beta 14alpha 22 25", "6", { ...B, lead: "(22R)-" }),
  ergosterol: s("ergosta-5,7,22-trien", "3beta", "", { lead: "(22E)-" }),
  "estradiol-17alpha": s(ESTRA, "3 17alpha"),
  "estradiol-17beta": s(ESTRA, "3 17beta"),
  // (without a side: the hormone, whose older names have none)
  estradiol: s(ESTRA, "3 17beta"),
  estriol: s(ESTRA, "3 16alpha 17beta"),
  estrone: s(ESTRA, "3", "17"),
  lanosterol: s("lanosta-8,24-dien", "3beta"),
  progesterone: s("pregn-4-en", "", "3 20"),
  pseudotigogenin: s("furost-20(22)-en", "3beta 26", "", { ...A, lead: "(25R)-" }),
  sarsasapogenin: s("spirostan", "3beta", "", { ...B, lead: "(25S)-" }),
  smilagenin: s("spirostan", "3beta", "", { ...B, lead: "(25R)-" }),
  testosterone: s("androst-4-en", "17beta", "3"),
  tigogenin: s("spirostan", "3beta", "", { ...A, lead: "(25R)-" }),
  // (the D vitamins, table 3 of 3S-9.1, with the other names its first column has)
  ...calciol(["calciol", "cholecalciferol", "vitamin d3"], "3beta", "(5Z,7E)-", undefined, { takes: VITAMIN_TAKES }),
  ...calciol(["calcidiol"], "3beta 25", "(5Z,7E)-"),
  ...calciol(["calcitriol", "1,25-dihydroxycholecalciferol", "1,25-dihydroxyvitamin d3"], "1alpha 3beta 25", "(5Z,7E)-"),
  ...calciol(["alfacalcidol"], "1alpha 3beta", "(5Z,7E)-"),
  ...calciol(["ercalciol", "ergocalciferol", "vitamin d2"], "3beta", "(5Z,7E,22E)-", D2, { takes: VITAMIN_TAKES }),
  // (table 3 prints both 1S,3S and calcitriol 1S,3R; they have calcitriol's ring A, and the chain is too far from it to turn a letter)
  ...calciol(["ercalcitriol"], "1alpha 3beta 25", "(5Z,7E,22E)-", D2),
  ...calciol(["calcitetrol"], "1alpha 3beta 24 25", "(5Z,7E)-(24R)-"),
  ...calciol(["tacalciol"], "3", "(6E)-(3S)-", "9,10-secocholesta-5(10),6,8-trien"),
  ...calciol(["(6z)-tacalciol"], "3", "(6Z)-(3S)-", "9,10-secocholesta-5(10),6,8-trien"),
};
/** The acids, by what stands before "ic acid" and "ate". The two deoxy ones are no rows of the table: they are cholic acid without the OH at 7, and at 12. */
export const STEROID_ACIDS: Readonly<Record<string, SteroidName>> = {
  chol: s("cholan-24-o", "3alpha 7alpha 12alpha", "", B),
  deoxychol: s("cholan-24-o", "3alpha 12alpha", "", B),
  ursodeoxychol: s("cholan-24-o", "3alpha 7beta", "", B),
  chenodeoxychol: s("cholan-24-o", "3alpha 7alpha", "", B),
  hyodeoxychol: s("cholan-24-o", "3alpha 6alpha", "", B),
  lithochol: s("cholan-24-o", "3alpha", "", B),
};
/** The group a sterol's name makes (note 2 of 3S-4.3), and the sterol. */
export const STERYLS: Readonly<Record<string, string>> = { cholesteryl: "cholesterol", ergosteryl: "ergosterol", lanosteryl: "lanosterol" };
/** A word for an ester's acid that these names alone are met with, and the acid's own. */
export const ESTER_WORDS: Readonly<Record<string, string>> = { enanthate: "heptanoate", oenanthate: "heptanoate", caproate: "hexanoate" };
/** What takes atoms, hydrogen or bonds away or puts them in, before a kept name: not read there, but for "nor" and "epi". */
export const CHANGES_PARENT = /hydro(?!xy|per)|deoxy|homo|seco|cyclo(?!prop|but|pent|hex|hept|oct)|abeo|keto|iso(?!prop|but|pent|hex)|ent-|des-|retro/;
/** The words the semisystematic name is put together with: how many, the groups, and the ester whose place the table has. */
export const MANY = ["", "", "di", "tri", "tetra", "penta"];
export const GROUPS = { oh: "hydroxy", o: "oxo", acid: "sulfo" };
export const PLACED_ESTER = "acetate";
export const OLDER_SPELLING: [RegExp, string] = [/oestr(?=adiol|iol|one)/g, "estr"];
export const INVERTED = "epi";
