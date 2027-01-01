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
