import type { Row } from "../table";

/** Words about the configuration that stand before a name; R, S, E and Z are letters in the brackets there (P-91.2.1.1, ../words `marksAt`). */
export const STEREO: Row[] = [
  { word: "rac-", kind: "stereo", rule: "P-93.1.3", status: "preferred", source: "read" },
  { word: "rel-", kind: "stereo", rule: "P-93.1.2.1", status: "preferred", source: "read" },
  { word: "cis-", kind: "stereo", rule: "P-91.2.1.2.1", status: "general", source: "read" },
  { word: "trans-", kind: "stereo", rule: "P-91.2.1.2.1", status: "general", source: "read" },
];
