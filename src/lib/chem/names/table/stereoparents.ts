/**
 * The parents of steroids (P-101.2.7, table 10.1): the word before its ending, and the entry of perception/classSkeletons that has its atoms,
 * numbers and hands. What the steroid recommendations of 1989 (3S-1 to 3S-7) say beside the figures is here too.
 */
import type { Row } from "../table";

const parent = (word: string, skeleton: string, more: Partial<Row> = {}): Row => ({ word, kind: "stereoparent", stereoparent: skeleton, rule: "P-101.2.7", status: "general", source: "read", ...more });
export const STEREOPARENTS: readonly Row[] = [
  ...["gon", "estr", "androst", "pregn", "chol", "cholest", "campest", "ergost", "stigmast", "poriferast", "gorgost"].map((w) => parent(w, `${w}ane`)),
  parent("oestr", "estrane", { status: "read" }),
  ...["furost", "spirost"].map((w) => parent(w, `${w}an`, { tail: "" })),
  ...["card", "buf"].map((w) => parent(w, w === "buf" ? "bufanolide" : "cardanolide", { tail: "olide" })),
];
/** A word of a steroid's own, before its ending. */
export const STEROIDS_ONLY = `(?:${STEREOPARENTS.map((r) => r.word).join("|")})(?:an|a?-\\d)`;
/** The rings A to D as the steroid stands in its figure, each anticlockwise seen from above, the beta side (P-101.2.6). */
export const STEROID_RINGS = { a: [1, 2, 3, 4, 5, 10], b: [5, 6, 7, 8, 9, 10], c: [8, 14, 13, 12, 11, 9], d: [13, 14, 15, 16, 17] };
/** The atom a ring loses by "A-nor", and after which it gains one by "D-homo" (3S-7.1, 3S-7.3). */
export const LAST_OF_RING = { a: 4, b: 7, c: 12, d: 17 };
/** A hand the figure leaves out and table 1 of 3S-2.4 states: 20R of poriferastane, as the other parents of its kind have it. */
export const HAND_AS: Readonly<Record<string, { centre: string; of: string }>> = { poriferastane: { centre: "20", of: "stigmastane" } };
/** The numbers before 1989 of a chain's carbons on 24. */
export const OLDER_NUMBERS: Readonly<Record<string, string>> = { "24^1": "28", "24^2": "29" };
/** The sides, by sign and as typed; a letter alone is read where the parent has no such atom. */
export const SIDES: Readonly<Record<string, string>> = { alpha: "\u03b1", beta: "\u03b2", xi: "\u03be", a: "\u03b1", b: "\u03b2" };
/** What joins two atoms of a steroid, or stands twice on one (3S-10, 3S-4), by its words: the atoms between. */
export const BRIDGES: Readonly<Record<string, string>> = {
  epoxy: "*O*",
  epidioxy: "*OO*",
  "(methylenedioxy)": "*OCO*",
  // (one carbon between two places, 3S-10.1, and its older word)
  methano: "*C*",
  methylene: "*C*",
  "(methylenebis(oxy))": "*OCO*",
  methylenedioxy: "*OCO*",
  "methylenebis(oxy)": "*OCO*",
  "(butylidenebis(oxy))": "*OC(CCC)O*",
  ...Object.fromEntries(["(isopropylidenedioxy)", "isopropylidenedioxy", "(propane-2,2-diyldioxy)", "((1-methylethylidene)bis(oxy))"].map((w) => [w, "*OC(C)(C)O*"])),
  ...Object.fromEntries(["(ethylenedioxy)", "ethylenedioxy", "(ethane-1,2-diyldioxy)"].map((w) => [w, "*OCCO*"])),
};
/** Those of them, two oxygen atoms and carbon between, that close a ring over two neighbouring places of any parent: "3,4-(methylenedioxy)phenyl" (P-31.1.4.2.4). */
export const DIOXY: readonly string[] = Object.keys(BRIDGES).filter((w) => /^\*OC.*O\*$/.test(BRIDGES[w]));
/** An atom in place of another of the parent, which keeps its number (P-101.4.2 to P-101.4.4). */
export const IN_PLACE: Readonly<Record<string, string>> = { aza: "N", oxa: "O", thia: "S", carba: "C" };
export const TAKEN_OUT = "nor";
export const PUT_IN = "homo";
/** A ring opened (3S-8.1), a ring at the end taken off (3S-7.2), and one more bond (3S-2.10). */
export const OPENED = "seco";
/** The bond opened in the vitamins D, whose ring A is named with the sides it had in the steroid. */
export const AS_CLOSED = ["9", "10"];
export const OFF = "des";
export const CLOSED = "cyclo";
/** The methyls between two rings, on the beta side (P-101.2.6): what goes from one of them to a ring goes there from that side. */
export const ANGULAR = ["18", "19"];
/** Of two parents that differ in the hand at 24 alone, the one a name is made on where that carbon has none comes first: "ergosta-5,24(28)-diene" (3S-2.4). */
export const LATER_AT_24 = ["ergostane", "stigmastane", "campestane", "poriferastane"];

/** The places general use has a steroid's ketones at, where a name says "-one" of one of them and not which: testosterone's and estrone's, progesterone's, cholestenone's. */
export const KETONES_IN_USE: readonly { of: RegExp; at: readonly string[] }[] = [
  { of: /androst|estr/, at: ["3", "17"] },
  { of: /pregn/, at: ["3", "20"] },
  { of: /cholest|campest|ergost|stigmast/, at: ["3"] },
];
/** The ending of a ketone, where it has no place of its own. */
export const KETONE = "one";
