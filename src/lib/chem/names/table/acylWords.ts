/** Words made from the name of an acid with two acid groups. */
import { HALIDES as ANIONS_OF_HALOGENS } from "./simple";

/** How the name of an acid with two acid groups ends, and how its acyl group does (P-65.1.7.2, P-65.1.7.3). The first that fits is taken. */
export const DIACYL: readonly (readonly [acid: string, acyl: string])[] = [
  ["dicarboxylic acid", "dicarbonyl"],
  ["disulfonic acid", "disulfonyl"],
  ["disulfinic acid", "disulfinyl"],
  ["dioic acid", "dioyl"],
  ["oxalic acid", "oxalyl"],
  ["malonic acid", "malonyl"],
  ["succinic acid", "succinyl"],
  ["glutaric acid", "glutaryl"],
  ["phthalic acid", "phthaloyl"],
];

/** The ending of an acid with =N for its =O, and of its acyl group (P-65.1.3.1, P-65.1.7.2.2). */
export const IMIDIC = { acid: "imidic acid", acyl: "imidoyl" };

/** The class words of the halogens on an acyl group (P-65.5.1), by their atoms. */
export const HALIDES: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(ANIONS_OF_HALOGENS).map(([word, el]) => [el, word]));

/** The class words of the pseudohalogens on an acyl group (P-65.5.2.1, Table 6.3), by their atoms from the acyl group on. */
export const PSEUDOHALIDES: Readonly<Record<string, string>> = { "N=N+=N-": "azide", "C#N": "cyanide", "N+#C-": "isocyanide", "N=C=O": "isocyanate", "N=C=S": "isothiocyanate", "N=C=Se": "isoselenocyanate" };

/** In front of a word said of two alike, and of one in brackets (P-14.2). */
export const TWO_ALIKE = "di";
export const TWO_GROUPED = "bis";

/** The ring's acid whose kept name has no group of its own (P-65.1.1.1). */
export const BENZOIC = "benzoic";
