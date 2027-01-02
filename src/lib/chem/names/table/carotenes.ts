/**
 * The words of a carotenoid's parent (carotenoid nomenclature, rules approved 1974, Car-2 to Car-10): a chain with two end groups of nine carbons,
 * each by its Greek letter. In a file of its own, since the letters and places a name says are part of its parent here. Read, and never written.
 */
export const CAROTENE = "caroten";
/** An end group (Car-3.2) by the bonds of its atoms 1 to 6, the two methyl groups on 1 (16 and 17) and the one on 5 (18); "=" where a bond is double. */
export type EndGroup = { bonds: readonly string[]; /** How many of 1 to 6 are its ring. */ ring: number; /** Atoms whose own number is not settled here. */ unnamed?: readonly string[] };
const GEM = ["1-16", "1-17"];
const SIX = ["1-2", "2-3", "3-4", "1-6", "5-18", ...GEM];
/** (chi is not here: its methyl groups' places are in a figure that is not at hand) */
export const END_GROUPS: Readonly<Record<string, EndGroup>> = {
  beta: { bonds: [...SIX, "4-5", "5=6"], ring: 6 },
  gamma: { bonds: [...SIX.filter((b) => b !== "5-18"), "4-5", "5-6", "5=18"], ring: 6 },
  epsilon: { bonds: [...SIX, "4=5", "5-6"], ring: 6 },
  kappa: { bonds: ["1-2", "2-3", "3-4", "4-5", "1-5", "5-6", "5-18", ...GEM], ring: 5 },
  phi: { bonds: ["1=2", "2-3", "3=4", "4-5", "5=6", "1-6", "1-16", "2-17", "5-18"], ring: 6, unnamed: ["16", "17"] },
  psi: { bonds: ["1=2", "2-3", "3-4", "4-5", "5=6", "5-18", ...GEM], ring: 0 },
};
export const GREEK: Readonly<Record<string, string>> = { "\u03b1": "alpha", "\u03b2": "beta", "\u03b3": "gamma", "\u03b4": "delta", "\u03b5": "epsilon", "\u03b6": "zeta", "\u03ba": "kappa", "\u03c6": "phi", "\u03c8": "psi" };
/** The carotenes known by one letter (Car-3.3, Car-13): their end groups, and the places with hydrogen added. */
export const ONE_LETTER: Readonly<Record<string, { ends: readonly [string, string]; hydro?: readonly string[] }>> = {
  alpha: { ends: ["beta", "epsilon"] },
  beta: { ends: ["beta", "beta"] },
  gamma: { ends: ["beta", "psi"] },
  delta: { ends: ["epsilon", "psi"] },
  epsilon: { ends: ["epsilon", "epsilon"] },
  zeta: { ends: ["psi", "psi"], hydro: ["7", "8", "7'", "8'"] },
};
/** What is said of the chain right before the letters: carbons left out (Car-5.1), a bond opened (Car-5.2), the double bonds shifted (Car-9), all beyond a place cut off (Car-10). */
export const CHANGED = { nor: "nor", seco: "seco", retro: "retro", apo: "apo" } as const;
/** All double bonds trans, or the ones that are cis, said before the rest (Car-12.3). */
export const ALL_TRANS = "all-trans-";
export const CIS = "cis-";
export const CAROTENE_RULES = { parent: "Car-3", apo: "Car-10" } as const;
