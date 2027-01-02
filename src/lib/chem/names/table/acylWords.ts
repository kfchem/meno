/** Words made from the name of an acid with two acid groups. */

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

/** The class words of the halogens on an acyl group (P-65.5.1). */
export const HALIDES: Readonly<Record<string, string>> = { F: "fluoride", Cl: "chloride", Br: "bromide", I: "iodide" };

/** The class words of the pseudohalogens on an acyl group (P-65.5.2.1, Table 6.3), by their atoms from the acyl group on. */
export const PSEUDOHALIDES: Readonly<Record<string, string>> = { "N=N+=N-": "azide", "C#N": "cyanide", "N+#C-": "isocyanide", "N=C=O": "isocyanate", "N=C=S": "isothiocyanate", "N=C=Se": "isoselenocyanate" };

/** In front of the class word where both groups are alike. */
export const TWO_ALIKE = "di";
