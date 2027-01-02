/**
 * The parents of terpenes and alkaloids a name is read on (P-101.2.7, Appendix 3): the word, and the entry of perception/classSkeletons that has
 * its atoms, numbers and hands. Left out: ibogamine, whose nitrogen's hand the source's figure does not settle.
 */
import type { Row } from "../table";

const parent = (word: string, skeleton: string, more: Partial<Row> = {}): Row => ({ word, kind: "stereoparent", stereoparent: skeleton, rule: "P-101.2.7", status: "general", source: "read", ...more });
export const NATURAL_PARENTS: readonly Row[] = [
  ...["abiet", "born", "cadin", "car", "caryophyll", "cedr", "dammar", "eudesm", "germacr", "guai", "hop", "humul", "kaur", "labd", "lanost", "lup", "olean", "pimar", "pin", "tax", "thuj", "trichothec", "urs", "aconit", "solanid", "spirosol", "trop"].map((w) => parent(w, `${w}ane`)),
  ...["cinchon", "coryn", "crin", "cur", "emet", "formosan", "galanth", "morphin", "senecion", "yohimb"].map((w) => parent(w, `${w}an`, { tail: "" })),
  // (a name with the heteroatom's own ending: its last e goes before a vowel, and its double bonds are "didehydro")
  ...["aporphin", "aspidospermidin", "berbin", "ergolin", "matridin", "spartein", "strychnidin"].map((w) => parent(w, `${w}e`, { tail: "e" })),
];
/**
 * The centres said though they stand as the parent's figure has them (P-101.2.7, Appendix 3). The one of aporphine and of berbine: the words of
 * the rules do not give it, and a reader that has no hand for the word alone takes a silent name as open there. 14 of bufanolide: the steroid
 * recommendations of 1989 have its hydrogen on the beta side (3S-3.2), the figure of Appendix 3 on the alpha side, so a silent name is two compounds.
 */
export const HAND_ALWAYS_SAID: Readonly<Record<string, readonly string[]>> = { aporphine: ["6a"], berbine: ["13a"], bufanolide: ["14"] };
const TRITERPENE = { a: [1, 2, 3, 4, 5, 10], b: [5, 6, 7, 8, 9, 10], c: [8, 14, 13, 12, 11, 9], d: [13, 14, 15, 16, 17, 18] };
/** The rings a side is said of, each anticlockwise seen from the beta side, where they are not those of a steroid. Of an alkaloid and of taxane the way round is that in which the parent's own hydrogens and methyls have the sides they are known by. */
export const RINGS_OF: Readonly<Record<string, Readonly<Record<string, readonly (number | string)[]>>>> = {
  oleanane: { ...TRITERPENE, e: [17, 22, 21, 20, 19, 18] },
  ursane: { ...TRITERPENE, e: [17, 22, 21, 20, 19, 18] },
  lupane: { ...TRITERPENE, e: [17, 22, 21, 19, 18] },
  hopane: { ...TRITERPENE, e: [17, 21, 20, 19, 18] },
  taxane: { a: [12, 13, 14, 1, 15, 11], b: [9, 10, 11, 15, 1, 2, 3, 8], c: [3, 4, 5, 6, 7, 8] },
  tropane: { a: [7, 6, 5, 4, 3, 2, 1] },
  morphinan: { c: [5, 6, 7, 8, 14, 13], b: [13, 14, 9, 10, 11, 12] },
  yohimban: { d: [21, 4, 3, 14, 15, 20], e: [15, 16, 17, 18, 19, 20], c: [2, 3, 4, 5, 6, 7] },
  // (the hydrogen of 6a is on the alpha side in the parent, 6aS: apomorphine is the 6a-beta compound)
  aporphine: { b: ["?2", "11b", "11a", "?3", 7, "6a"], c: ["?2", "6a", 6, 5, 4, "?1"] },
  ergoline: { d: [5, 6, 7, 8, 9, 10], c: [4, 5, 10, 11, 16, 3] },
};
/** The parents written with "nor" too. */
export const TRITERPENES = ["oleanane", "ursane", "lupane", "hopane"];
/** The parents whose rings are numbered and stand as the steroids' do. */
export const AS_STEROIDS = ["abietane", "pimarane", "kaurane", "labdane", "eudesmane", "lanostane", "dammarane", "solanidane", "spirosolane"];
/** A centre whose letter is not that of a group on those rings, and the side it has in the figure: 8 of cinchonan is off them, and 8 and 13 of kaurane are said by the bridge between them, carbon 14, drawn on the beta side. */
export const DRAWN_SIDE: Readonly<Record<string, Readonly<Record<string, string>>>> = { cinchonan: { "8": "\u03b2" }, kaurane: { "8": "\u03b2", "13": "\u03b2" } };
/** The two ends of a parent's bridge, too short to be turned at one of them alone: where a name turns one, the other goes with it. */
export const BRIDGE_ENDS: Readonly<Record<string, readonly [string, string]>> = { kaurane: ["8", "13"] };
/** One more bond between two neighbours of the parent, by pairs of places (P-101.6). */
export const DEHYDRO: Readonly<Record<string, number>> = { didehydro: 2, tetradehydro: 4, hexadehydro: 6 };
export const MIRROR = "ent-";
/** The parents read by their figure alone, no known compound having proved their hands yet: read, not written. */
export const UNPROVED = ["aconitane", "aspidospermidine", "crinan", "formosanan", "galanthan", "trichothecane"];
