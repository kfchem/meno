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

/**
 * An acyl group before a nucleoside's monophosphate is on the phosphate, as an acid is activated ("acetyl-AMP", "glycyl adenylate"): a mixed
 * anhydride (P-65.7.2). On the base or the sugar a place is said, as in "N6-acetyladenosine 5'-phosphate".
 */
const ACYL = "(?:oyl|acetyl|formyl|propionyl|butyryl|valeryl|glycyl|alanyl|valyl|leucyl|seryl|prolyl|tyrosyl|tryptophyl|histidyl|lysyl|arginyl|aspartyl|glutamyl|asparaginyl|glutaminyl|threonyl|methionyl|cysteinyl)";
const ELSEWHERE = "(?:n\\(?\\d|n-(?=[a-z]+yl-?aden|[a-z]+yl-?cyt)|o-|\\d+'|[258]-(?:acetyl|formyl|benzoyl|(?:prop|but|pent|hex)anoyl)|(?:bis|di|tri|tetra)[a-z(])";
const ACTIVATED: Understood[] = ([["adenosine", "(?:amp$|adenylate)"], ["cytidine", "(?:cmp$|cytidylate)"], ["guanosine", "(?:gmp$|guanylate)"], ["uridine", "(?:ump$|uridylate)"]] as const).map(([nucleoside, short]) => ({
  at: new RegExp(`^(?!${ELSEWHERE})(.*${ACYL})[- ]?(?:${nucleoside}[- ](?:5'-)?(?:mono)?phosphate|${short})$`, "i"),
  as: [`5'-O-[($1oxy)(hydroxy)phosphoryl]${nucleoside}`],
}));

/** Riboflavin with each of its four hydroxy groups an ester; the medicine called "riboflavin butyrate" is this one of butyric acid. */
const RIBOFLAVIN = ["10-[(2S,3S,4R)-2,3,4,5-tetrakis($1", "oxy)pentyl]-7,8-dimethylbenzo[g]pteridine-2,4(3H,10H)-dione"];
const ESTERS_OF_RIBOFLAVIN: Understood[] = [
  { at: /^riboflavine? (butyr)ate$/i, as: [RIBOFLAVIN.join("yl")] },
  { at: /^riboflavine? (?:2',3',4',5'-)?tetra-?(acet|propion|butyr)ate$/i, as: [RIBOFLAVIN.join("yl")] },
  { at: /^riboflavine? (?:2',3',4',5'-)?tetra-?((?:but|prop|pent|hex|oct|dec)an|nicotin|palmit|benz|laur|stear)oate$/i, as: [RIBOFLAVIN.join("oyl")] },
  // (at 5', as FMN has it)
  { at: /^riboflavine? (?:5'-)?(?:mono)?phosphate$/i, as: ["10-[(2S,3S,4R)-2,3,4-trihydroxy-5-(phosphonooxy)pentyl]-7,8-dimethylbenzo[g]pteridine-2,4(3H,10H)-dione"] },
];

/** The oxo- and thioxopurines in use: each C=O or C=S has its hydrogen on the nitrogens beside it, and the ring of five has its own. */
const PURINES: Understood[] = ([
  ["6", "ox", "1,9-dihydro-6H-purin-6-one"],
  ["2", "ox", "1,9-dihydro-2H-purin-2-one"],
  ["8", "ox", "7,9-dihydro-8H-purin-8-one"],
  ["6", "thiox", "1,9-dihydro-6H-purine-6-thione"],
  ["2", "thiox", "1,9-dihydro-2H-purine-2-thione"],
  ["8", "thiox", "7,9-dihydro-8H-purine-8-thione"],
  ["6,8", "diox", "7,9-dihydro-1H-purine-6,8-dione"],
  ["2,8", "diox", "7,9-dihydro-1H-purine-2,8-dione"],
] as const).map(([places, word, as]) => ({ at: new RegExp(`^${places}-${word}opurine$`, "i"), as: [as] }));

/** A sugar's group that begins a name and has no place: on a phenol or an alcohol it is on oxygen, as the glycosides are; on carbon "C-" is said. */
export const GLYCOSYL = /^[([]*(?:(?:alpha|beta|[\u03b1\u03b2])-)?(?:[DL]-)?(?:gluc|galact|mann|xyl|rhamn|fuc|arabin|rib)(?:opyran|ofuran)?(?:uron)?osyl(?=[-)\]]*[a-z\d(])/i;
/** "...glucoside" after a compound's own name, without a place. */
export const GLYCOSIDE = /^(\S*[a-z]) ((?:(?:alpha|beta|[\u03b1\u03b2])-)?(?:[DL]-)?(?:gluc|galact|mann|xyl|rhamn|fuc|arabin|rib)(?:opyran|ofuran)?os)ide$/i;
/** Esters of a compound with several hydroxy groups, none of which the name says. */
export const ESTER_OF_SEVERAL = /^(riboflavine?) (?!(?:di|tri|tetra))[a-z]+ate$/i;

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
  ...ACTIVATED,
  ...ESTERS_OF_RIBOFLAVIN,
  ...PURINES,
];

/** The groups of terpenes: two of them in one word are a longer row only where that has a name in use (./naturalNames). */
export const TERPENYLS = /(?:geran|ner|farnes)yl(?:geran|ner|farnes)yl/g;
