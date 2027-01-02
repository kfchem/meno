/** The ends of sugars' names as they are written (P-102.5.6), each after the stem; `%` is the ring's word, or nothing for a chain. */
export const SUGAR_ENDS = {
  ose: "%ose", oside: "%oside", osyl: "%osyl", itol: "itol", en: (at: number) => `-${at}-en`, ulose: "-2-ul", diulo: (at: number, other: number) => `o-${at},${other}-diul`, dialdo: (closes: number) => (closes ? `odialdo-1,${closes}-` : "odiald"),
  onicAcid: "onic acid", onate: "onate", onamide: "onamide", lactone: (to: number) => `ono-1,${to}-lactone`,
  uronicAcid: "%uronic acid", uronate: "%uronate", uronamide: "%uronamide",
  osiduronicAcid: "%osiduronic acid", osid: "%osid", uronateAfter: "uronate", osiduronamide: "%osiduronamide",
  // (the groups of the acids, 2-Carb-22.2, and the acids of ketoses, 2-Carb-21)
  osyluronicAcid: "%osyluronic acid", osylonicAcid: "%osylonic acid", osyluronate: "%osyluronate", osylonate: "%osylonate", osyluronamide: "%osyluronamide", osylonamide: "%osylonamide",
  osonicAcid: "%osonic acid", osonate: "%osonate", osonamide: "%osonamide", osidonicAcid: "%osidonic acid", osidonamide: "%osidonamide",
  open: ["aldehydo-", "keto-"],
} as const;
/** An acetal's carbon by the groups on it, as the rules for sugars name it (2-Carb-28). */
export const ACETAL_WORDS: Readonly<Record<string, string>> = { "": "methylene", methyl: "ethylidene", "methyl methyl": "isopropylidene", phenyl: "benzylidene" };
/** Alditols that keep the name of their deoxy sugar (P-102.5.6.5.1). */
export const KEPT_ALDITOLS = ["fuc", "rhamn"];
export const ANOMERS = { alpha: "\u03b1-", beta: "\u03b2-" };
/** Before the name of a chain that is its own mirror image, where the name without it may be read as a ring too (2-Carb-11.1). */
export const MESO = "meso-";
export const ARROW = "\u2192";
/** N-Acetylneuraminic acid: the name made by the rule up to its end, and the kept one (2-Carb-14.2). */
export const NEU5AC = { rule: (anomer: string) => `5-acetamido-3,5-dideoxy-D-glycero-${anomer}D-galacto-non-2-ul`, before: "N-acetyl-", ring: "opyran", group: "neuraminyl", acid: "neuraminic acid" };
