/**
 * Names whose words stand apart or together otherwise than by the rule (P-51.1.5, P-65.5.1, P-65.6.2.1), each as the name it stands for. They are tried
 * only where a name is not read as it stands.
 */
import type { Understood } from "./understood";

/** A group by one word, without a place, that can be a word of its own before another group's. */
const ALKYL = "(?:n-|iso|cyclo)?(?:meth|eth|prop|but|pent|hex|hept|oct|non|dec|vin|all)yl";
const PLAIN = `(?:${ALKYL}|phenyl|benzyl)`;
/** A metal or ammonium, with its number or its charge: "disodium", "iron(III)". */
const METAL = "([a-z]+(?:\\([ivx]+\\))?)";
/** What two groups stand on. */
const ON_TWO = "(?:sulfide|disulfide|thioether|sulfoxide|sulfone|ether|ketone)";

/** The glycols made of ethylene glycol n times over, and a chain of n of them with what stands at each end: an ether of both its ends, or of one. */
const GLYCOLS = ["", "di", "tri", "tetra", "penta", "hexa", "hepta", "octa"].flatMap((times, i): Understood[] => {
  const chain = (end: string) => Array.from({ length: i }).reduce<string>((inner) => `[2-${inner}ethoxy]`, `(${end}oxy)`);
  const glycol = `^${times}ethylene ?glycol,? `;
  return [
    { at: new RegExp(`${glycol}di-?(${PLAIN}) ?ether$`, "i"), as: [`1-${chain("$1")}-2-($1oxy)ethane`] },
    // (without a number one end is meant: both are "di")
    { at: new RegExp(`${glycol}(?:mono-?)?((?!di|mono)\\S*yl) ?ether$`, "i"), as: [`2-${chain("$1")}ethan-1-ol`] },
  ];
});

export const WORDS_APART: readonly Understood[] = [
  // (an acid and its metal: "benzoic acid sodium salt"; the numbers after it are those of the acid first, and of the metal first in the salt's own name)
  ...([["sulfuric", "sulfate"], ["phosphoric", "phosphate"], ["ic", "ate"]] as const).flatMap(([acid, anion]): Understood[] => [
    { at: new RegExp(`^(.*)${acid} acid,? ${METAL} salt \\((\\d+)[:/](\\d+)\\)$`, "i"), as: [`$2 $1${anion} ($4:$3)`] },
    { at: new RegExp(`^(.*)${acid} acid,? ${METAL} salt((?: [a-z]*hydrate)?)$`, "i"), as: [`$2 $1${anion}$3`] },
  ]),
  { at: /ic acid,? anhydride$/i, as: ["ic anhydride"] },
  // (the formula of the acid for its word)
  { at: / HCl$/, as: [" hydrochloride"] },
  { at: / HBr$/, as: [" hydrobromide"] },
  { at: / (?:2 ?|di)HCl$/, as: [" dihydrochloride"] },
  // (one group said where there is room for two is both of them, as in "ethyl ether"; two run together are two words)
  { at: new RegExp(`^(${ALKYL})-?(${PLAIN}) ?(${ON_TWO})$`, "i"), as: ["$1 $2 $3"] },
  { at: new RegExp(`^((?:di|bis)\\S*?[a-z)])(${ON_TWO})$`, "i"), as: ["$1 $2"] },
  { at: new RegExp(`^((?!di|bis|${PLAIN}-?${PLAIN})\\S*yl) (${ON_TWO})$`, "i"), as: ["bis($1) $2"] },
  { at: new RegExp(`^(${PLAIN}) ?(${ON_TWO})$`, "i"), as: ["di$1 $2"] },
  { at: /thioether$/i, as: ["sulfide"] },
  { at: /yl(?=(?:iso(?:thio)?cyanate|mercaptan)$)/i, as: ["yl "] },
  ...(["o", "m", "p"] as const).map((place, i): Understood => ({ at: new RegExp(`(^|[\\s([-])${i + 2}-(?=tolyl)`, "i"), as: [`$1${place}-`] })),
  // (the sulfur of thiourea is on carbon 2, P-66.1.6.1.3, and there is no other place for it)
  { at: /^2-(?=thiourea$)/i, as: [""] },
  { at: /^((?:1|1,1|1,3|N|N,N'?)-\S*[a-z)\]])-2-(?=thiourea$)/i, as: ["$1"] },
  // (the amides of ethanolamine and the esters of choline)
  { at: /^(N-\S*yl\)?) (?=(?:di)?ethanolamine$)/i, as: ["$1"] },
  { at: /^(?:O-)?\(?((?!thio)\S*(?:o|et)yl)\)? ?choline$/i, as: ["2-[($1)oxy]-N,N,N-trimethylethan-1-aminium"] },
  ...GLYCOLS,
];

/** A group held by its O, N or S, with brackets of two kinds within it at the most. */
const HELD_BY_HETERO = "(?:(?:meth|eth|prop|but|pent|hex|phen|benzyl|tert-but)oxy|(?:(?:di)?(?:meth|eth|prop|but)yl|phenyl|benzyl)?amino|anilino|morpholino|piperidino|(?:\\[[^[\\]]*\\]|\\((?:[^()]|\\([^()]*\\))*\\)|[a-z]+yl)(?:oxy|amino|thio|sulfanyl)|[[(](?:[^()[\\]]|\\([^()]*\\))*(?:oxy|amino|thio|sulfanyl)[\\])])";
/** "Ethoxy-2-oxoethyl": without a place such a group is meant on the C=O at the chain's end, as an ester or an amide (P-65.6.3.2.3, P-66.1.1.4.3); elsewhere after it. */
export const ON_THE_OXO: readonly Understood[] = ["eth", "prop", "but", "pent", "hex"].map((chain, i) => ({ at: new RegExp(`(^|[\\s([{])(${HELD_BY_HETERO})-${i + 2}-oxo${chain}(?=yl|oxy|an)`, "i"), as: [`$1${i + 2}-$2-${i + 2}-oxo${chain}`], others: true }));
