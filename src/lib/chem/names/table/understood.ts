import { RING_ENDS } from "./others";

/**
 * Words whose places general use leaves out or has on another atom than the rules would: what each stands for, in the order it is meant. A name is
 * read with the word replaced; `others`, where the readings of the name as it stands come after those, and else only where none of these is one.
 */
export type Understood = { at: RegExp; as: readonly string[]; others?: true };

/** What a group's name can end with right before "triazole"; after another word ("benzotriazole") it is part of a fused ring. */
const AFTER_GROUP = "^|\\s|[([]|[a-z)\\]]-|[)\\]]|yl|oxy|thio|amino|mercapto|hydro|nitro|cyano|chloro|bromo|fluoro|iodo";

/** O-phosphono acids by the older word (P-65.1.2.4, P-67.1.4.1.1): on a hydroxy acid "phospho" is on the oxygen of the place it has. */
const ON_OXYGEN: Understood[] = ([
  ["(?:2-)?", "glycol", "", "acet", ""],
  ["(?:2-)?", "lact", "2-", "propano", ""],
  ["3-", "glycer", "2-hydroxy-3-", "propano", ""],
  ["2-", "glycer", "3-hydroxy-2-", "propano", ""],
  ["3-", "-d-glycer", "2-hydroxy-3-", "propano", "(2R)-"],
  ["2-", "-d-glycer", "3-hydroxy-2-", "propano", "(2R)-"],
  ["", "enolpyruv", "2-", "prop-2-eno", ""],
] as const).flatMap(([place, acid, before, chain, hand]) => [
  { at: new RegExp(`^${place}phospho${acid}ic acid`, "i"), as: [`${hand}${before}(phosphonooxy)${chain}ic acid`] },
  // (how many hydrogens the phosphoric group keeps the name does not say)
  { at: new RegExp(`^${place}phospho${acid}ate`, "i"), as: ["phosphonooxy", "phosphonatooxy"].map((w) => `${hand}${before}(${w})${chain}ate`) },
  { at: new RegExp(`^${place}phosphonato${acid}ate`, "i"), as: [`${hand}${before}(phosphonatooxy)${chain}ate`] },
]);

/** Like chains about a centre (P-15.3.1.2.1), each held by the end its own group is not on: the chain's word and that end's number. */
const ENDS_HELD: Understood[] = ([["ethan", 2], ["propan|propion", 3], ["butan|butyr", 4]] as const).map(([chain, end]) => ({
  at: new RegExp(`^((?:di)?thio|imino)(di(?:${chain})(?:ol|ic acid|oic acid|ate|oate|enitrile|itrile|onitrile|amide))$`, "i"),
  as: [`${end},${end}'-$1$2`],
}));

/** The rings whose word has its own number before it. */
const NUMBERED = `([1-8]-(?:${[...Object.keys(RING_ENDS), "indolyl"].join("|")}))`;

export const UNDERSTOOD: readonly Understood[] = [
  // (the ring is in the place of phenylalanine's, P-103.2.1, and on the carbon of acetamide: on nitrogen "N" is said)
  { at: new RegExp(`(^|[\\s([])${NUMBERED}(-(?:[dl]|dl)-)?alanine`, "i"), as: ["$13-($2)$3alanine"], others: true },
  { at: new RegExp(`(^|[\\s([])${NUMBERED}acetamide`, "i"), as: ["$12-($2)acetamide"], others: true },
  // (P-22.2.1 asks for the places; without them 1,2,4-triazole is meant more often than 1,2,3-triazole)
  { at: new RegExp(`(${AFTER_GROUP})triazol(?=e|yl|-\\d)`, "i"), as: ["1,2,4", "1,2,3"].map((places) => `$1-${places}-triazol`) },
  // (P-15.6.1: indole's acids met in nature have the chain on 3)
  { at: /^((?!.*(?:^|[-,(])3(?:,\d+)*-).*)indole(?=(?:acetic|propionic|butyric|pyruvic|lactic|acetonitrile|acetamide|acetate|propionate|butyrate|pyruvate|lactate))/i, as: ["$1indole-3-"], others: true },
  ...ON_OXYGEN,
  // (P-65.6.3.3.7.2.1 asks an ester for the letter: with none both are meant, and where the space is left out too the group is on nitrogen first)
  { at: /^([a-z]+yl)((?:di)?)thiocarbamate$/i, as: ["N-$1$2thiocarbamate", "O-$1 $2thiocarbamate", "S-$1 $2thiocarbamate"] },
  { at: /^(?![NOS]-)(.*yl) ((?:\S*yl)?(?:thiocarbamate|carbamothioate))$/i, as: ["O-$1 $2", "S-$1 $2"] },
  // (P-16.5.1.1 asks for brackets: of two places on nitrogen each has the whole group, and two hydroxy groups there are hardly met)
  { at: /^N,N-dihydroxy(ethyl|propyl)(?=[a-z-])/i, as: ["N,N-bis(2-hydroxy$1)"], others: true },
  // (theophylline is alkylated on 7, where its hydrogen is; its medicines made so have the word without the number)
  { at: /^(hydroxy(?:ethyl|propyl)|carboxymethyl)(?=theophylline)/i, as: ["7-($1)"], others: true },
  { at: /^dihydroxypropyl(?=theophylline)/i, as: ["7-(2,3-dihydroxypropyl)"], others: true },
  // (P-15.3.2.1: no place is said, and the chain's other end is meant)
  ...ENDS_HELD,
  // (P-25.2.1, P-25.3.1.3: a ring of seven or more carbons was "cycloheptene" where it is "[7]annulene" today; with one way to be fused it has no letter)
  ...(["hept", "oct", "non", "dec"] as const).map((size, i) => ({ at: new RegExp(`((?:benzo|naphtho|cyclopenta|cyclohexa|cyclohepta)(?:[[(][a-z](?:,[a-z])*[\\])])?)cyclo${size}en(?=e|-\\d)`, "i"), as: [`$1[${i + 7}]annulen`] })),
  // (P-22.2.2.1.1: without nitrogen the ring of seven had no "e")
  { at: /((?:ox|thi)epin)(?=$|\s)/i, as: ["$1e"] },
];

/** The groups of terpenes: two of them in one word are a longer row only where that has a name in use (./naturalNames). */
export const TERPENYLS = /(?:geran|ner|farnes)yl(?:geran|ner|farnes)yl/g;
