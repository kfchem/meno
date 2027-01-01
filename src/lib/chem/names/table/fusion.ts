/** What rings are called before the one they are fused to, where it is not the ring's own name with "o" at its end (P-25.3.2.2). */

/** Rings of carbon alone (P-25.3.2.2.1, P-25.3.2.2.3); the last vowel is left out in older names before the brackets ("benz[a]anthracene"). */
export const HYDROCARBONS: readonly { word: string; size: number }[] = [
  { word: "benzo", size: 6 },
  { word: "cyclopropa", size: 3 },
  { word: "cyclobuta", size: 4 },
  { word: "cyclopenta", size: 5 },
  { word: "cyclohepta", size: 7 },
  { word: "cycloocta", size: 8 },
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

/** A ring of carbon that others are fused to, its size in brackets before it (P-25.3.2.1.1). */
export const ANNULENE = "annulene";

/** What two ring systems alike that share an atom are called before their name (P-24.3.1). */
export const SPIROBI = "spirobi";
