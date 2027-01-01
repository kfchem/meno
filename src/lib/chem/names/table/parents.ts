import type { Row } from "../table";

const SIX = ["1", "2", "3", "4", "5", "6"];

/** Parents and what changes them. A chain of five carbon atoms or more has its stem from the numerical terms (P-21.2.1). */
export const PARENTS: Row[] = [
  ...["meth", "eth", "prop", "but"].map((word, i): Row => ({ word, kind: "stem", value: i + 1, rule: "P-21.2.1", status: "preferred", source: "read" })),
  { word: "cyclo", kind: "ring", rule: "P-22.1.1", status: "preferred", source: "read" },
  ...["bi", "ter", "quater", "quinque", "sexi"].map((word, i): Row => ({ word, kind: "assembly", value: i + 2, rule: i ? "P-28.3.1" : "P-28.2.1", status: "preferred", source: "read" })),
  { word: "a", kind: "joiner", rule: "P-16.8.2", status: "preferred", source: "read" },
  { word: "an(e)", kind: "saturated", rule: "P-21.2.1", status: "preferred", source: "read" },
  { word: "en(e)", kind: "unsaturated", value: 2, rule: "P-31.1.1.1", status: "preferred", source: "read" },
  { word: "yn(e)", kind: "unsaturated", value: 3, rule: "P-31.1.1.1", status: "preferred", source: "read" },
  { word: "benzen(e)", kind: "parent", structure: "C1=CC=CC=C1", locants: SIX, rule: "P-22.1.2", status: "preferred", source: "read" },
  { word: "amine", kind: "parent", structure: "N", locants: ["N"], rule: "P-62.2.1.2", status: "general", source: "read" },
];

/** Free valences (P-29.2), and the contracted names of a chain on oxygen (P-63.2.2.2). */
export const FREE_VALENCES: Row[] = [
  { word: "yl", kind: "valence", value: 1, rule: "P-29.2", status: "preferred", source: "read" },
  { word: "ylidene", kind: "valence", value: 2, rule: "P-29.2", status: "preferred", source: "read" },
  { word: "ylidyne", kind: "valence", value: 3, rule: "P-29.2", status: "preferred", source: "read" },
  { word: "oxy", kind: "valence", value: 1, structure: "*O", rule: "P-63.2.2.2", status: "preferred", source: "read" },
];
