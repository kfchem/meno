/**
 * How a group or a part that is there several times is said, where "di" and "tri" before its bare word could be taken for something else: with "bis" and "tris" (P-16.3.5, P-16.3.6), or with "di" and
 * brackets (P-16.3.4).
 */
import { NUMBER_FIRST } from "./table/lipids";
import { ATOMS, STEMS } from "./table/rings";
import { TABLE } from "./table/index";

const oneOf = (words: readonly string[]): string => [...new Set(words)].sort((p, q) => q.length - p.length).join("|");
const cut = (w: string) => w.replace(/\(\w\)/, "");
/** The places, indicated hydrogen and bonding numbers in front of a word. */
const PLACES = "(?:[\\d(][\\d,'^()H\u03bb]*-)?";
const ATOM = oneOf(ATOMS.map((r) => cut(r.word)));

/**
 * - The group of one atom whose chains are named by their number: "diphosphanyl" is H2P-PH- (P-16.3.6 (a)).
 * - A word that begins with "di" itself: "disulfanyl", "diazenyl" (e).
 * - An atom in place of carbon at the head, in the name of a ring or by replacement: "di" would count it, as "diazetidine" and "dioxazole" do (c). One that is counted, "1,3,5-triazin-2-yl", is not taken so.
 * - A ring fused to the one named after it: "dibenzo[a]anthracene" has two (d).
 */
const ANOTHER = [
  new RegExp(`^(?:${oneOf(TABLE.filter((r) => r.kind === "atom stem").map((r) => cut(r.word)))})anyl$`),
  /^di/,
  new RegExp(`^${PLACES}(?:(?:${ATOM})a?)+(?:(?:${oneOf(STEMS.map((r) => cut(r.word)))})(?:e?$|yl|-)|[a-z]*(?:cyclo|spiro))`),
  new RegExp(`^${PLACES}[a-z]+\\[[\\d',:a-z-]*[a-z]'*\\]`),
];
/** Hydrogen added to a ring is a group on it: "bis(4,5-dihydrofuran-2-yl)" (P-16.3.5 (a), P-68.2.6.1). */
const WITH_HYDRO = new RegExp(`^${PLACES}[a-z]*hydro(?!peroxy|xy)`);

/** Whether several of it are "bis", "tris" though it has no groups of its own. */
export const saidBis = (text: string): boolean => ANOTHER.some((w) => w.test(text)) || WITH_HYDRO.test(text);

/** Whether its word begins with a number, that of its carbon atoms: "di(dodecyl)", "tri(decyl)" (P-16.3.4 (c), (d)); "pentyl" to "nonyl" have none that is whole. */
export const numberAtHead = (text: string): boolean => NUMBER_FIRST.test(text) && !/^(?:pent|hex|hept|oct|non)[^a]/.test(text);
