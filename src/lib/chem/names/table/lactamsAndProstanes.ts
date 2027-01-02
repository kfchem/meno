/**
 * The bicyclic lactams and the prostaglandins (P-101.2.7, Appendix 3, "Miscellaneous"): penam, cepham, prostane and thromboxane, each with its
 * own numbers and hands. Names are read on them, and none is written; the page's numbers (perception/classLocants) do not know them.
 */
import type { Row } from "../table";

/** Made as perception/classSkeletons is, from two readings of each figure, and with its columns: the O of penam's and cepham's C=O and the one in thromboxane's ring have no number. */
export const NAMED_SKELETONS: readonly (readonly [name: string, kind: string, atoms: string, bonds: string, hands: string])[] = [
  ["cepham", "lactam", "?1:O 1:S 2 3 4 5:N 6 7 8", "?1=8 1-2 1-6 2-3 3-4 4-5 5-6 5-8 6-7 7-8", "6:1,5,7-"],
  ["penam", "lactam", "?1:O 1:S 2 3 4:N 5 6 7", "?1=7 1-2 1-5 2-3 3-4 4-5 4-7 5-6 6-7", "5:1,4,6-"],
  ["prostane", "prostanoid", "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20", "1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 8-12 9-10 10-11 11-12 12-13 13-14 14-15 15-16 16-17 17-18 18-19 19-20", "8:7,9,12- 12:8,11,13+"],
  ["thromboxane", "prostanoid", "?1:O 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20", "?1-11 ?1-12 1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 8-12 9-10 10-11 12-13 13-14 14-15 15-16 16-17 17-18 18-19 19-20", "8:7,9,12- 12:?1,8,13-"],
];
/** The rings a side is said of, each anticlockwise as the figure stands: the side towards the reader is beta. */
export const NAMED_RINGS: Readonly<Record<string, Readonly<Record<string, readonly (number | string)[]>>>> = {
  cepham: { a: [6, 5, 4, 3, 2, 1], b: [6, 7, 8, 5] },
  penam: { a: [5, 4, 3, 2, 1], b: [5, 6, 7, 4] },
  prostane: { a: [8, 9, 10, 11, 12] },
  thromboxane: { a: [8, 9, 10, 11, "?1", 12] },
};
const parent = (word: string, skeleton: string, more: Partial<Row> = {}): Row => ({ word, kind: "stereoparent", stereoparent: skeleton, rule: "P-101.2.7", status: "general", source: "read", ...more });
/**
 * Their words. "Penem" is 2,3-didehydropenam, and a cephem's number says where its double bond is: "cephem" without one is not read. A
 * carbapenam has carbon in place of the sulfur, 1 (P-101.4.3), whether the 1 is said or not.
 */
export const LACTAMS_AND_PROSTANES: readonly Row[] = [
  ...["penam", "cepham"].map((w) => parent(w, w, { lactam: {} })),
  ...["penem", "pen-2-em", "2-penem"].map((w) => parent(w, "penam", { lactam: { double: "2" }, status: "read" })),
  ...["2", "3"].flatMap((at) => [`ceph-${at}-em`, `${at}-cephem`].map((w) => parent(w, "cepham", { lactam: { double: at }, status: "read" }))),
  parent("carbapenam", "penam", { lactam: { carba: "1" }, status: "read" }),
  ...["carbapenem", "carbapen-2-em"].map((w) => parent(w, "penam", { lactam: { carba: "1", double: "2" }, status: "read" })),
  // (the acid's carbon is 1 where the name does not say it: "prostanoic acid", "prost-5-enoate")
  ...["prost", "thrombox"].map((w) => parent(w, `${w}ane`, { acidAt: "1" })),
];
