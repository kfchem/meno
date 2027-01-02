import type { Row } from "../table";

/** Words about the configuration that stand before a name; R, S, E and Z are letters in the brackets there (P-91.2.1.1, ../words `marksAt`). */
export const STEREO: Row[] = [
  { word: "rac-", kind: "stereo", rule: "P-93.1.3", status: "preferred", source: "read" },
  { word: "rel-", kind: "stereo", rule: "P-93.1.2.1", status: "preferred", source: "read" },
  { word: "cis-", kind: "stereo", rule: "P-91.2.1.2.1", status: "general", source: "read" },
  { word: "trans-", kind: "stereo", rule: "P-91.2.1.2.1", status: "general", source: "read" },
  // (the sense in which light is turned says nothing of the configuration: none is given)
  ...["(+)-", "(-)-", "(\u00b1)-"].map((word): Row => ({ word, kind: "stereo", rule: "P-101.8.3", status: "read", source: "read" })),
];

/** Two or more of them in front of a name, one for each double bond: "cis,cis-9,12-...". */
export const SIDES_IN_ROW = /^(?:(?:cis|trans),)+(?:cis|trans)(?=-)/;

/** The words for a racemate before a name, as they are typed (P-93.1.3, P-103.1.3.1), and the sign that is read before any name; the word for a compound that is its own mirror image (P-102.5.6.5.2). */
export const RACEMIC: readonly string[] = ["DL", "D,L", "dl", "d,l", "rac", "(\u00b1)", "(+-)", "(+/-)"];
export const RACEMIC_SIGN = "(\u00b1)";
export const MESO = "meso-";

/** The words of a name set in italics, before a hyphen (P-16.6.4). */
export const ITALIC: { word: string; rule: string }[] = [
  { word: "tert", rule: "P-29.6.3" },
  { word: "sec", rule: "P-29.6.3" },
  { word: "cis", rule: "P-91.2.1.2.1" },
  { word: "trans", rule: "P-91.2.1.2.1" },
  { word: "rac", rule: "P-93.1.3" },
  { word: "rel", rule: "P-93.1.2.1" },
];
