/** The order of the words in a name (P-14.5), here by itself: the groups of a compound, those of an ion and the ions of a salt all ask it. */
import { SYMBOLS } from "./writeIsotopes";

/** The configuration before a part, "(2R,3'aS)-": of no account in the order of groups. */
export const HANDS_BEFORE = /\((?:(?:\d+(?:\^\d+)?'*[a-z]?'*)?[RSrsEZ],?)+\)-/g;
/** The letters in the brackets of a fused ring's word, "[1,2-a]", "[b,d]"; those of a place, "4a", "3'a". */
const OF_FUSION = /\[(?:[\d',:-]|(?<![a-z])[a-z]{1,4}(?![a-z]))*\]/g;
const OF_PLACES = /(\d'*)[a-z](?=[-,')^H])/g;
/** What a word is put in order by (P-14.5): its Roman letters, then the italic ones of its fusion (P-14.5.3), then its numbers; the letter of a place, a configuration, an isotope's symbol and "tert" do not count. */
export function alphabetical(word: string): string {
  const text = word.replace(SYMBOLS, "").replace(HANDS_BEFORE, "").replace(/tert-/g, "");
  const italic = (text.match(OF_FUSION) ?? []).join("").replace(/[^a-z]/g, "");
  return text.replace(OF_FUSION, "").replace(OF_PLACES, "$1").replace(/[^a-z]/g, "") + (italic && `\u0001${italic}`);
}

/** The places in a word, each by its number and its primes; a letter before any number (P-14.3.5). */
const placesIn = (word: string): number[] =>
  (word.replace(HANDS_BEFORE, "").match(/(?:\d+|(?<![A-Za-z])[A-Z](?![A-Za-z]))'*/g) ?? []).flatMap((l) => [Number(/\d+/.exec(l)?.[0] ?? 0), /'*$/.exec(l)![0].length]);

/** Which of two words stands first: by their letters, and of the same letters the one with the lower place at the first difference (P-14.5.4). */
export function inAlphabet(p: string, q: string): number {
  const [a, b] = [alphabetical(p), alphabetical(q)];
  if (a !== b) return a < b ? -1 : 1;
  const [x, y] = [placesIn(p), placesIn(q)];
  const at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && at < y.length ? x[at] - y[at] : x.length - y.length || (p < q ? -1 : Number(p > q));
}
