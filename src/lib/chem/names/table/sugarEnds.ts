/** The ends of sugars' names as they are written (P-102.5.6), each after the stem; `%` is the ring's word, or nothing for a chain. */
export const SUGAR_ENDS = {
  ose: "%ose", oside: "%oside", osyl: "%osyl", itol: "itol", enitol: "-1-enitol", ulose: "-2-ul",
  onicAcid: "onic acid", onate: "onate", onamide: "onamide", lactone: (to: number) => `ono-1,${to}-lactone`,
  uronicAcid: "%uronic acid", uronate: "%uronate", uronamide: "%uronamide",
  osiduronicAcid: "%osiduronic acid", osid: "%osid", uronateAfter: "uronate", osiduronamide: "%osiduronamide",
  open: ["aldehydo-", "keto-"],
} as const;
/** An acetal's carbon by the groups on it, as the rules for sugars name it (2-Carb-28). */
export const ACETAL_WORDS: Readonly<Record<string, string>> = { "": "methylene", methyl: "ethylidene", "methyl methyl": "isopropylidene", phenyl: "benzylidene" };
/** Alditols that keep the name of their deoxy sugar (P-102.5.6.5.1). */
export const KEPT_ALDITOLS = ["fuc", "rhamn"];
export const ANOMERS = { alpha: "\u03b1-", beta: "\u03b2-" };
export const ARROW = "\u2192";
