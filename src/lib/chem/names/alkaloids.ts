/** An alkaloid's own name, or that of another natural product or drug, alone or with a hydrogen halide after it, said as the name it stands for: the text the reader then reads. */
import { ALKALOIDS, WITHOUT_N_METHYL } from "./table/alkaloids";
import { COENZYMES } from "./table/coenzymes";
import { KNOWN_NAMES, KNOWN_TOO } from "./table/knownNames";
import { HYDROHALIDES } from "./table/ions";

const WITHOUT = new Map<string, string>(Object.entries(WITHOUT_N_METHYL).flatMap(([word, [at, name]]) => ["", "n-", `${at}-`].map((lead) => [`${lead}nor${word}`, name] as const)));
const NAMES = new Map<string, string>([...Object.entries(ALKALOIDS), ...Object.entries(KNOWN_NAMES), ...Object.entries(COENZYMES), ...Object.entries(KNOWN_TOO).map(([word, as]) => [word, KNOWN_NAMES[as] ?? as] as const)]);
const SALT = new RegExp(` (?:(?:mono|di)?(?:${HYDROHALIDES.map((r) => r.word).join("|")}))$`);

/** Null where the name is not one of these. */
export function alkaloidSaid(typed: string): string | null {
  const low = typed.trim().toLowerCase().replace(/\u03b1/g, "alpha").replace(/\u03b2/g, "beta").replace(/\s+/g, " ");
  const salt = SALT.exec(low)?.[0] ?? "";
  const word = low.slice(0, low.length - salt.length);
  const name = NAMES.get(word) ?? WITHOUT.get(word);
  return name ? name + salt : null;
}

/** The alkaloid's name a text begins with, a space after it, and the name it is read as. */
export function alkaloidBefore(low: string): { word: string; name: string } | null {
  const word = low.slice(0, Math.max(0, low.indexOf(" ")));
  const name = alkaloidSaid(word);
  return name ? { word, name } : null;
}
