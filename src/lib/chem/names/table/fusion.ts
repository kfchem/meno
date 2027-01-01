/** What rings are called before the one they are fused to, where it is not the ring's own name with "o" at its end (P-25.3.2.2). */

/** Rings of carbon alone (P-25.3.2.2.1, P-25.3.2.2.3); the last vowel is left out in older names before the brackets ("benz[a]anthracene"). */
export const HYDROCARBONS: readonly { word: string; size: number }[] = [
  { word: "benzo", size: 6 },
  { word: "cyclopropa", size: 3 },
  { word: "cyclobuta", size: 4 },
  { word: "cyclopenta", size: 5 },
  { word: "cyclohepta", size: 7 },
  { word: "cycloocta", size: 8 },
  { word: "cyclonona", size: 9 },
  { word: "cyclodeca", size: 10 },
  { word: "cycloundeca", size: 11 },
  { word: "cyclododeca", size: 12 },
  { word: "cyclotrideca", size: 13 },
  { word: "cyclotetradeca", size: 14 },
  { word: "cyclopentadeca", size: 15 },
  { word: "cyclohexadeca", size: 16 },
  { word: "cycloheptadeca", size: 17 },
  { word: "cyclooctadeca", size: 18 },
];

/** The shortened ones, by the ring's name (P-25.3.2.2.3). */
export const CONTRACTED: Readonly<Record<string, readonly string[]>> = {
  furan: ["furo"],
  thiophene: ["thieno"],
  imidazole: ["imidazo"],
  pyridine: ["pyrido"],
  pyrimidine: ["pyrimido"],
  naphthalene: ["naphtho", "naphth"],
  anthracene: ["anthra"],
  phenanthrene: ["phenanthro"],
  quinoline: ["quino"],
  isoquinoline: ["isoquino"],
  acenaphthylene: ["acenaphtho"],
  perylene: ["perylo"],
};
/** Of these, the ones kept for other than preferred names (P-25.3.2.2.3). */
export const CONTRACTED_ELSE: ReadonlySet<string> = new Set(["quinoline", "isoquinoline", "acenaphthylene", "perylene"]);

/** Systems in use with other numbers than the shapes of their rings give (P-25.3.2.3.1): which are meant a name does not say, and none of them is read. */
export const NUMBERED_TWO_WAYS: ReadonlySet<string> = new Set([
  "cyclopropa[5',6']benzo[1',2':7,8]azuleno[5,6-b]oxirene",
  "furo[3,2-b]furo[3'',2'':1',2']indeno[4',5':5,6]cyclohepta[1,2-c]furan",
]);

/** A ring of carbon that others are fused to, its size in brackets before it (P-25.3.2.1.1). */
export const ANNULENE = "annulene";

const UNITS = ["hen", "do", "tri", "tetra", "penta", "hexa", "hepta", "octa", "nona"];
/** A ring of more than ten atoms not all carbon, as one of the rings that are fused: its atoms, then this (P-25.2.2.1, "oxacyclododecine"); up to 39 atoms. */
export const LARGE_STEMS: readonly { word: string; size: number }[] = ["undec", "dodec", "tridec", "tetradec", "pentadec", "hexadec", "heptadec", "octadec", "nonadec", "icos", ...UNITS.map((u) => `${u}${u === "hen" ? "i" : ""}cos`), "triacont", ...UNITS.map((u) => `${u}triacont`)].map((w, i) => ({ word: `cyclo${w}in`, size: i + 11 }));

/** What two ring systems alike that share an atom are called before their name (P-24.3.1). */
export const SPIROBI = "spirobi";

/** The bridge of one oxygen. */
export const EPOXY = "epoxy";

/**
 * Bridges between two places of a fused system (P-25.4.2): `els` from the first place on, `free`: its atoms may hold a double bond ("etheno",
 * and "metheno", -CH=, whose second place has it), `inside`: the word is of a bridge in brackets only, where "epi" is left out (P-25.4.2.3.1),
 * `general`: another word is the preferred one (P-25.4.2.1.4), so that this is read and not written.
 */
export const FUSED_BRIDGES: readonly { word: string; els: readonly string[]; free?: true; inside?: true; general?: true }[] = [
  { word: "methano", els: ["C"] },
  { word: "ethano", els: ["C", "C"] },
  { word: "propano", els: ["C", "C", "C"] },
  { word: "butano", els: ["C", "C", "C", "C"] },
  { word: "etheno", els: ["C", "C"], free: true },
  { word: "metheno", els: ["C"], free: true },
  { word: "epimethanylylidene", els: ["C"], free: true, general: true },
  { word: "methanylylidene", els: ["C"], free: true, inside: true, general: true },
  { word: EPOXY, els: ["O"] },
  { word: "epidioxy", els: ["O", "O"] },
  { word: "epithio", els: ["S"], general: true },
  { word: "sulfano", els: ["S"] },
  { word: "epidithio", els: ["S", "S"], general: true },
  { word: "disulfano", els: ["S", "S"] },
  { word: "episeleno", els: ["Se"], general: true },
  { word: "selano", els: ["Se"] },
  { word: "epimino", els: ["N"], general: true },
  { word: "azano", els: ["N"] },
  { word: "diazano", els: ["N", "N"] },
  { word: "diazeno", els: ["N", "N"], free: true },
  { word: "silano", els: ["Si"] },
  { word: "oxy", els: ["O"], inside: true },
  { word: "thio", els: ["S"], inside: true, general: true },
  { word: "imino", els: ["N"], inside: true, general: true },
];
/** The bridge that is a ring of benzene, the places it is held by in brackets before it: "[1,2]benzeno" (P-25.4.2.1.2). */
export const BENZENO = "benzeno";
