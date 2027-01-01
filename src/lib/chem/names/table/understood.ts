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

/** Like chains about a centre (P-15.3.1.2.1), each held by the end its own group is not on: the chain's word and that end's number. */
const ENDS_HELD: Understood[] = ([["ethan", 2], ["propan|propion", 3], ["butan|butyr", 4]] as const).map(([chain, end]) => ({
  at: new RegExp(`^((?:di)?thio|imino)(di(?:${chain})(?:ol|ic acid|oic acid|ate|oate|enitrile|itrile|onitrile|amide))$`, "i"),
  as: [`${end},${end}'-$1$2`],
}));

/** The rings whose word has its own number before it. */
const NUMBERED = `([1-8]-(?:${[...Object.keys(RING_ENDS), "indolyl"].join("|")}))`;

export const UNDERSTOOD: readonly Understood[] = [
  // (in general use the methyl derivatives of benzotriazole that are sold together, and no tolyl group on triazole)
  { at: /^tolyltriazole$/i, as: ["4-methyl-1H-benzotriazole", "5-methyl-1H-benzotriazole"] },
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
