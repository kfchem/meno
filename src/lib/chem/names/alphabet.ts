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
