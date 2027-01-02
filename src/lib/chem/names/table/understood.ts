import { AMINO_ACYLS } from "./amino";
import { ON_AMINO_PREFIX } from "./asWritten";
import { KNOWN_NAMES } from "./knownNames";
import { OLDER_WAYS } from "./olderSpellings";
import { RING_ENDS } from "./others";
import { ON_THE_OXO } from "./wordsApart";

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
const ACTIVATED: Understood[] = ([["adenosine", "(?:amp|adenylate)"], ["cytidine", "(?:cmp|cytidylate)"], ["guanosine", "(?:gmp|guanylate)"], ["uridine", "(?:ump|uridylate)"]] as const).flatMap(([nucleoside, short]) =>
  ([["", "hydroxy"], ["\\(1-\\)", "oxido"]] as const).map(([charge, left]) => ({
    at: new RegExp(`^(?!${ELSEWHERE})(.*${ACYL})[- ]?(?:${nucleoside}[- ](?:5'-)?(?:mono)?phosphate|${short})${charge}$`, "i"),
    as: [`5'-O-[($1oxy)(${left})phosphoryl]${nucleoside}`],
  })));

/**
 * An acyl group without a place, before an acid whose hydroxy group has one, is the ester of that group (P-65.6.3.3.1; by the letter O,
 * P-102.5.6.1.1): on carbon it would have a number, as in "2-acetyl-3-hydroxybutanoic acid".
 */
const CHAIN = "(?:eth|prop|but|pent|hex|hept|oct|non|dec|undec|dodec|tridec|tetradec|pentadec|hexadec|heptadec|octadec)an";
const ESTERS_OF_HYDROXY: Understood[] = [
  { at: new RegExp(`^((?:\\([RS]\\)-)?(?:\\d+-(?:hydroxy|oxo|methyl))?(?:${CHAIN}oyl|acetyl|benzoyl))-(\\d+)-hydroxy(${CHAIN}o(?:ic acid|ate))`, "i"), as: ["$2-($1oxy)$3"], others: true },
];

/** Three fluorine atoms without a place on an amino acid are its methyl group's: on nitrogen or beside it none would stand. */
const TRIFLUORO: Understood[] = ([["alanine", "3,3,3-trifluoro-", ""], ["valine", "4,4,4-trifluoro-", ""], ["leucine", "5,5,5-trifluoro-", ""], ["threonine", "4,4,4-trifluoro-", ""], ["methionine", "S-(trifluoromethyl)-", "homocysteine"]] as const)
  .map(([acid, as, other]) => ({ at: new RegExp(`^trifluoro-?((?:[dl]|dl)-)?${acid}$`, "i"), as: [`${as}$1${other || acid}`] }));

/**
 * A ketose's group before the nitrogen of an amino acid: in general use what the sugar and the amine become, the 1-amino-1-deoxyketose
 * ("fructosyllysine"). The glycosyl group at place 2 that the word is by the rules comes after it.
 */
const KETOSE = (sugar: string, as: string): Understood => ({ at: new RegExp(`^(?:n-?\\(?(?:6|epsilon|\u03b5)\\)?-)?\\(?(?:d-)?${sugar}osyl\\)?-?((?:[dl]|dl)-)?lysine$`, "i"), as: [`N6-[${as}]-$1lysine`], others: true });
const KETOSYLS: Understood[] = [
  KETOSE("fruct", "(3S,4R,5R)-3,4,5,6-tetrahydroxy-2-oxohexyl"),
  KETOSE("ribul", "(3R,4R)-3,4,5-trihydroxy-2-oxopentyl"),
  KETOSE("3-O-phospho-D-ribul", "(3R,4R)-4,5-dihydroxy-3-(phosphonooxy)-2-oxopentyl"),
];

/** ... and its phosphate at 6, which the cell takes apart again. */
const KETOSYL_PHOSPHATE: Understood = { at: /^(?:n-?\(?(?:6|epsilon|\u03b5)\)?-)?\(?(?:d-)?fructosyl\)?-?((?:[dl]|dl)-)?lysine[- ]6-phosphate$/i, as: ["N6-[(3S,4R,5R)-3,4,5-trihydroxy-2-oxo-6-(phosphonooxy)hexyl]-$1lysine"], others: true };

/**
 * A ring and an acid with a space between them are the acid on the ring (P-65.1.2.4, the conjunctive names): indole is no base that gives a salt.
 * Imidazole is one, and its salt comes after; its acetate is as often the salt, and stays it.
 */
const ON_CHAIN = { acet: ["(", ")acetate"], propion: ["3-(", ")propanoate"], butyr: ["4-(", ")butanoate"], lact: ["2-hydroxy-3-(", ")propanoate"], pyruv: ["3-(", ")-2-oxopropanoate"] } as const;
const RING_AND_ACID: Understood[] = Object.entries(ON_CHAIN).flatMap(([acid, [before, after]]) => [
  { at: new RegExp(`^indole ${acid}ate$`, "i"), as: [`${before}1H-indol-3-yl${after}`] },
  ...(acid === "acet" ? [] : [{ at: new RegExp(`^imidazole ${acid}ate$`, "i"), as: [`${before}1H-imidazol-4-yl${after}`], others: true as const }]),
]);

/** A carotenoid cut off at one end or both (Car-10.1, Car-10.4): its acid, aldehyde or alcohol is at the end that is left, as often as there are ends; and an epoxide of its double bond has the two hydrogens that bond gives up (Car-7.3, Car-7.4). */
const CAROTENOIDS: Understood[] = [
  { at: /(\d+,\d+')(-diapo-?(?:[a-z\u03b1-\u03c9]+,[a-z\u03b1-\u03c9]+-)?caroten)e?(?=di(?:al|ol|oic acid|oate)$)/i, as: ["$1$2e-$1-"] },
  { at: /(\d+')(-apo-?(?:[a-z\u03b1-\u03c9]+-)?caroten)(?=(?:al|ol|oic acid|oate)$)/i, as: ["$1$2-$1-"] },
  { at: /(5,6|5',6'|15,15')-epoxy-(?!.*\1-(?:di|tetra)hydro)(?!.*hydro-)(?=.*caroten)/i, as: ["$1-epoxy-$1-dihydro-"] },
];

/**
 * Older words for amino acids. The ring of histidine was numbered both ways (3AA-2.2.4): biochemists call the nitrogen near to the side chain 1 and the
 * far one 3, organic chemists the other way round, which is the second reading.
 */
const HAND = "((?:(?:DL|[DL])-)?)";
const OF_AMINO_ACIDS: Understood[] = [
  ...([["1", "\u03c0", "\u03c4"], ["3", "\u03c4", "\u03c0"]] as const).map(([said, first, second]) => ({
    at: new RegExp(`(?<![\\d,a-z'])${said}-((?:[a-z]+yl|phosphono|\\([^()]*\\))-?${HAND}histidin)`, "i"), as: [`N${first}-$1`, `N${second}-$1`],
  })),
  ...([["trans", "R"], ["cis", "S"]] as const).map(([said, letter]) => ({ at: new RegExp(`^((?:.*-)?)${said}-(4-hydroxy-L-prolin)`, "i"), as: [`(4${letter})-$1$2`] })),
  { at: new RegExp(`(?<![\\d,]-?)${HAND}diiodo-?tyrosin`, "i"), as: ["3,5-diiodo-$1tyrosin"] },
  // (with the amine on the carbon the letter says, not the group; no "L-", whose meaning there is not settled)
  ...([["phenylalan", "phenylpropano"], ["leuc", "-4-methylpentano"]] as const).flatMap(([acid, as]) => ([["ine", "ic acid"], ["inate", "ate"]] as const).map(([end, by]) => ({
    at: new RegExp(`^((?:\\(3?[RS]\\)-)?)(?:beta|\u03b2)-${acid}${end}$`, "i"), as: [`$1${as.startsWith("-") ? "3-amino" : "3-amino-3-"}${as}${by}`], others: true as const,
  }))),
  // (hippuric acid's own carbon, where the letter and the acyl group stand side by side)
  { at: /^(?:alpha|\u03b1)-hydroxy-?benzoylglycin/i, as: ["N-benzoyl-2-hydroxyglycin"] },
  { at: /^deoxycarnitine$/i, as: ["4-(trimethylazaniumyl)butanoate"] },
  // (the amine that the amino acid makes its amide with, by the older word and with a hyphen for the space)
  { at: /((?:ine|tryptophan))-(?=(?:[12]|alpha|beta)-naphthylamide$)/i, as: ["$1 "] },
  { at: /^N-(.*yl)-([12])-aminonaphthalene$/i, as: ["N-($1)-$2-naphthylamine"] },
];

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
/** A phenol with its OH group's oxygen replaced, which has no hydroxy group for a sugar; "thiophenol" is no hydroxythiophene there. */
export const NO_HYDROXY = /(?:thio|seleno|telluro)phenol/i;
/** Esters of a compound with several hydroxy groups, none of which the name says. */
export const ESTER_OF_SEVERAL = /^(riboflavine?) (?!(?:di|tri|tetra))[a-z]+ate$/i;

/** Like chains about a centre (P-15.3.1.2.1), each held by the end its own group is not on: the chain's word and that end's number. */
const ENDS_HELD: Understood[] = ([["ethan", 2], ["propan|propion", 3], ["butan|butyr", 4]] as const).map(([chain, end]) => ({
  at: new RegExp(`^((?:di)?thio|imino)(di(?:${chain})(?:ol|ic acid|oic acid|ate|oate|enitrile|itrile|onitrile|amide))$`, "i"),
  as: [`${end},${end}'-$1$2`],
}));

/** The rings whose word has its own number before it. */
const NUMBERED = `([1-8]-(?:${[...Object.keys(RING_ENDS), "indolyl"].join("|")}))`;

const RESIDUE = `(?:${AMINO_ACYLS.map((a) => a.word).sort((a, b) => b.length - a.length).join("|")})`;
/** A name that ends with an amino acid's acyl group. */
const ACYLATING = `^(\\S*${RESIDUE})`;
/** "Threonylcarbamoyl", "carbamoylthreonyl" on adenosine and its phosphate: the nitrogen of the amino acid carries the C=O, and its acid is free, as in the bases of transfer RNA. */
const CARBAMOYLATED: Understood[] = ([["threonyl", "[(1S,2R)-1-carboxy-2-hydroxypropyl]"], ["glyc(?:in)?yl", "(carboxymethyl)"]] as const).flatMap(([acyl, as]) => [
  { at: new RegExp(`(?:L-)?(?:${acyl}-?carbamoyl|carbamoyl-?(?:L-)?${acyl})-?(?=adenosine(?! 5'-(?:mono)?phosphate))`, "i"), as: [`{${as}carbamoyl}`] },
  { at: new RegExp(`^(?:L-)?(?:${acyl}-?carbamoyl|carbamoyl-?(?:L-)?${acyl})(?=[- ]?(?:amp$|adenylate$|adenosine 5'-(?:mono)?phosphate$))`, "i"), as: [`${as}carbamoyl`] },
]);

/** What may stand before a name read otherwise: its sign, or its hand as the rules write it. */
const SIGNED = "((?:\\((?:[+-]|[RS]|RS|\\+/-)\\)-)?)";
const ACYLS = "(?:[a-z]+oyl|acetyl|formyl|propionyl|butyryl|succinyl|malonyl)";
/** Amino and hydroxy acids whose groups have no place, or only a letter. */
const ACIDS_IN_USE: Understood[] = [
  // (P-103.2.1: the ring is in the place of phenylalanine's; the letter before "naphthyl" is the ring's own, and beta is its place 2)
  { at: new RegExp(`^(?:beta|\u03b2)-naphthyl-?${HAND}alanine$`, "i"), as: ["3-(naphthalen-2-yl)-$1alanine", "3-(naphthalen-1-yl)-$1alanine"] },
  { at: new RegExp(`^(?:alpha|\u03b1)-naphthyl-?${HAND}alanine$`, "i"), as: ["3-(naphthalen-1-yl)-$1alanine"], others: true },
  // (glycine's carbon has both groups: of the methyl group the letter says it, and the aryl group is on no nitrogen then)
  { at: new RegExp(`^${SIGNED}(?:alpha|\u03b1)-methyl-?((?:\\d-[a-z]+)?phenyl)glycine$`, "i"), as: ["$12-amino-2-($2)propanoic acid"], others: true },
  // (what tyrosine becomes, and its salt's hands)
  { at: new RegExp(`^${HAND}dihydroxyphenylalanine$`, "i"), as: ["3,4-dihydroxy-$1phenylalanine"], others: true },
  // (the ring at the chain's end, as phenylalanine has it)
  { at: new RegExp(`^${HAND}((?:(?:\\d(?:,\\d)*|[omp])-[a-z]+)?phenyl)-?lact(ic acid|ate)$`, "i"), as: ["$13-($2)lact$3"], others: true },
  // (3AA-4: of two nitrogens the letter says which one has the acyl group; on carbon none is meant)
  ...([["alpha|\u03b1", "alpha", "lys|ornith|argin"], ["delta|\u03b4", "delta", "ornith"], ["epsilon|\u03b5", "epsilon", "lys"]] as const).map(([said, letter, acids]) => ({
    at: new RegExp(`^(?:${said})-(${ACYLS})-?${HAND}((?:${acids})in(?:e|ate))`, "i"), as: [`N${letter}-$1-$2$3`],
  })),
  // (the first letter is the acyl group's own, and the group is on nitrogen in an ion as in the acid)
  { at: /^((?:alpha|beta|gamma|[\u03b1-\u03b3])-(?:[DL]-)?(?:glutam|aspart)yl)(-?(?:[DL]-)?(?:[a-z]+inate|glutamate|aspartate|tryptophanate)\(\d-\))$/i, as: ["N-($1)$2"] },
];

/** Cholesterol's esters by an acyl group in front: one hydroxy group, and the one place there is for it. */
const ACYL_STEROLS: Understood[] = [{ at: new RegExp(`^(?:\\(([a-z-]*${ACYLS})\\)|(${ACYLS}))-?(cholesterol)$`, "i"), as: ["3-O-($1$2)$3"] }];

/** The phosphates of medicines that are nucleosides, or stand for one: on the hydroxy group of the chain's end, the only one each has. */
const ONE_HYDROXY = { zidovudine: "zidovudine|azidothymidine|azt", lamivudine: "lamivudine|3tc", stavudine: "stavudine", didanosine: "didanosine", acyclovir: "acyclovir|aciclovir" } as const;
const PHOSPHATED = [["(?:mono)?", "(phosphonooxy)"], ["di", "{[hydroxy(phosphonooxy)phosphoryl]oxy}"], ["tri", "[(hydroxy{[hydroxy(phosphonooxy)phosphoryl]oxy}phosphoryl)oxy]"]] as const;
const PHOSPHATES_OF_MEDICINES: Understood[] = Object.entries(ONE_HYDROXY).flatMap(([known, said]) => PHOSPHATED.map(([count, group]) => ({
  at: new RegExp(`^(?:${said})[- ](?:5'-)?${count}phosphate$`, "i"),
  as: [KNOWN_NAMES[known].replace("(hydroxymethyl)", `[${group}methyl]`).replace("(2-hydroxyethoxy)", `[2-${group}ethoxy]`).replace("3'-deoxythymidine", `3'-deoxy-5'-O-${group.slice(1, -1).replace(/oxy$/, "")}thymidine`)],
})));

/** An acyl group with two places or more and no brackets, before a ring with one nitrogen: the places are its own, for the ring's would ask for one of its own too (P-14.3.4). */
const ACYL_ON_RING: Understood[] = [{ at: new RegExp(`^${SIGNED}(\\d[\\d,]*-[^()\\s]*-[2-9]-[a-z]+(?:butyryl|propionyl|valeryl|anoyl))(pyrrolidine|piperidine)$`, "i"), as: ["$11-($2)$3"], others: true }];

/** Names whose letters can be parted in two ways, each as good a compound (P-16.5.1): the one more often meant first, and the other after it. */
const PARTED_TWICE: readonly Understood[] = [
  // (nitrooxy on resveratrol, or nitro on the compound called oxyresveratrol)
  { at: /(?<=^|-)nitrooxyresveratrol$/i, as: ["(nitrooxy)resveratrol"], others: true },
  // (on the oxygen, as the word "acetylsalicylamide" has it, or on nitrogen or a place of the ring that is not said)
  { at: /^(?:2-)?((?:di|tri)?(?:fluoro|chloro|bromo|iodo)acetyl)salicylamide$/i, as: ["2-[($1)oxy]benzamide"], others: true },
  // (a methylthio group on benzoic acid, or the thio acid of 4-methylbenzoic acid; of selenium as well, P-65.1.5)
  { at: /^([2-4]-)((?:meth|eth|prop|but)yl)(thio|seleno)benzoic acid$/i, as: ["$1($2$3)benzoic acid", "$1$2benzene-1-carbo$3ic acid"] },
  // (the other groups are on no sulfur without brackets: "4-chlorothiobenzoic acid")
  { at: /^((?:\d[\d,]*-(?:di|tri)?(?:fluoro|chloro|bromo|iodo|nitro|hydroxy|methoxy|ethoxy|amino|cyano))?)(thio|seleno)benzoic ((?:s-|se-|o-)?acid)$/i, as: ["$1benzene-1-carbo$2ic $3"] },
  // (two places and two groups: each of them the whole word)
  { at: /^(\d,\d-)di((?:phenyl|fluoro|chloro|bromo|iodo)acetyl|phenylglycyl|geranylneryl|geranylgeranyl|farnesylgeranyl)benzene$/i, as: ["$1bis($2)benzene"], others: true },
  // (one group of the dihydro acid, or two of the word without "di")
  { at: /^dihydro((?:sinap|cinnam|ferul|caffe|coumar)oyl)(?=phosphane$)/i, as: ["(dihydro$1)"], others: true },
  // (an acid's ester is no ion: the other OH stays)
  { at: /^(phosphorazid)ic acid,? (?!di|tri|bis)(?:mono-?)?(\S+yl\)?) ester$/i, as: ["$2 hydrogen $1ate"] },
];

export const UNDERSTOOD: readonly Understood[] = [
  ...ON_AMINO_PREFIX,
  ...ACIDS_IN_USE,
  ...PARTED_TWICE,
  // (the document on lipids gives vaccenic acid no side, Lip-1 appendix A: by itself the word is the trans acid, on glycerol the cis one of membranes first)
  { at: /^(?=.*glycer)(?!.*vaccen.*vaccen)(.*)(?<!cis-|trans-|[EZ]-|[EZ]\)-)vaccenoyl/i, as: ["$1[(11Z)-octadec-11-enoyl]", "$1[(11E)-octadec-11-enoyl]"] },
  ...ACYL_STEROLS,
  ...PHOSPHATES_OF_MEDICINES,
  ...ACYL_ON_RING,
  // (a group before "thiol" is on the SH group, P-63.1.5: no ring of five atoms, whose name would end in "e")
  { at: /^2-propenyl-1-(thiol)$/i, as: ["prop-2-ene-1-$1"] },
  { at: /^(\S*yl|nitroso)-?thiol$/i, as: ["($1)sulfane"] },
  { at: /^(\(.*yl\))-?thiol$/i, as: ["$1sulfane"] },
  // (on the far nitrogen, as an isocyanate and an amine give it; a group on the near one has its place)
  { at: /\(([a-z]+yl)(thio)?ureido\)/i, as: ["(3-($1)$2ureido)"], others: true },
  // (a mercaptopurine's group is on its sulfur, as azathioprine has it)
  { at: /^6-(\([^ ]+yl\))-?mercaptopurine$/i, as: ["6-[$1sulfanyl]purine"] },
  { at: /^(\S*yl)-?selenol$/i, as: ["($1)selane"] },
  ...CARBAMOYLATED,
  // (two residues and the ring of six they close to, P-103.3.5.4)
  { at: new RegExp(`^((?:[DL]-)?${RESIDUE})-?((?:[DL]-)?${RESIDUE})[- ]?diketopiperazine$`, "i"), as: ["cyclo($1-$2)"] },
  // (on a fatty acid cysteine is by its sulfur, as its thiol opens an epoxide)
  { at: /((?:^|-)\d+-)(?:S-)?L-cysteinyl(?=-\S*en(?:oic acid|oate))/i, as: ["$1{[(2R)-2-amino-2-carboxyethyl]sulfanyl}"] },
  { at: /((?:^|-)\d+-)(?:S-)?cysteinyl(?=-\S*en(?:oic acid|oate))/i, as: ["$1[(2-amino-2-carboxyethyl)sulfanyl]"] },
  // (on the guanidine's nitrogen in use; on the amino acid's own after it)
  { at: new RegExp(`^N-nitro-?${HAND}arginin`, "i"), as: ["Nomega-nitro-$1arginin"], others: true },
  { at: new RegExp(`^N,N-dimethyl-?${HAND}arginin`, "i"), as: ["Nomega,Nomega-dimethyl-$1arginin"], others: true },
  // (the medicine: an amino group in place of the oxo group of folic acid)
  { at: /^(?:4-)?aminopteroyl-?(?:L-)?glutamic acid$/i, as: ["aminopterin"] },
  // (an ester with its words the other way round)
  { at: /^((?:\d|[omp])-\S*(?:oxy|amino|nitro|chloro|bromo|fluoro|iodo)) (m?ethyl)benzoate$/i, as: ["$2 $1benzoate"] },
  { at: /^acetylvanillin$/i, as: ["4-formyl-2-methoxyphenyl acetate"] },
  // (made with a dithiol both ways round, and neither the disulfide)
  { at: /^dithiane$/i, as: ["1,3-dithiane", "1,4-dithiane"], others: true },
  // (the nitrogen between two chains, by its older words: today azaniumdiyl, P-73.6)
  { at: /\(dimethyl(?:ammonio|iminio)\)(?=-?(?:\d,\d-)?(?:eth|prop|but)ane-?(?:\d,\d-)?diyl)/i, as: ["(dimethylazaniumdiyl)"] },
  // (the C=O of the residue is the ketone's own, as in the inhibitors of proteases)
  { at: new RegExp(`${ACYLATING} chloromethyl ketone$`, "i"), as: ["($1)chloromethane"] },
  // (two groups with a hyphen between them are the ketone's two, P-64.2.2.2)
  { at: /^((?:\S*[a-z)\]])?phenyl|methyl|ethyl)-((?:[\d,]+|[omp]|alpha|beta)-\S*yl) ketone$/i, as: ["$1 $2 ketone"] },
  // (in general use the methyl derivatives of benzotriazole that are sold together, and no tolyl group on triazole)
  { at: /^tolyltriazole$/i, as: ["4-methyl-1H-benzotriazole", "5-methyl-1H-benzotriazole"] },
  // (the ring is in the place of phenylalanine's, P-103.2.1, and on the carbon of acetamide: on nitrogen "N" is said)
  { at: new RegExp(`(^|[\\s([])${NUMBERED}(-(?:[dl]|dl)-)?alanine`, "i"), as: ["$13-($2)$3alanine"], others: true },
  // (the same with the hand in front, and the groups that bear no number of their own)
  { at: new RegExp(`^((?:[dl]|dl)-)(${NUMBERED}|cyclohexyl|thienyl|naphthyl|pyridyl)alanine(?= |$)`, "i"), as: ["3-($2)-$1alanine"] },
  { at: /^(cyclohexylalan|phenylser)ine(?= |$)/i, as: ["3-$1ine"], others: true },
  // (amino acids in general use, the group on glycine's carbon; on its nitrogen "N-" is said)
  { at: /^((?:\d-(?:hydroxy|fluoro|chloro|bromo|methoxy|methyl|nitro))?phenyl|allyl|vinyl|propargyl|cyclohexyl|cyclopentyl|cyclopropyl|tert-butyl)glycine(?= |$)/i, as: ["2-($1)glycine"], others: true },
  { at: new RegExp(`(^|[\\s([])${NUMBERED}acetamide`, "i"), as: ["$12-($2)acetamide"], others: true },
  // (P-22.2.1 asks for the places; without them 1,2,4-triazole is meant more often than 1,2,3-triazole)
  { at: new RegExp(`(${AFTER_GROUP})triazol(?=e|yl|-\\d)`, "i"), as: ["1,2,4", "1,2,3"].map((places) => `$1-${places}-triazol`) },
  // (P-15.6.1: indole's acids met in nature have the chain on 3)
  { at: /^((?!.*(?:^|[-,(])3(?:,\d+)*-).*)indole(?=(?:acetic|propionic|butyric|pyruvic|lactic|acetonitrile|acetamide|acetate|propionate|butyrate|pyruvate|lactate))/i, as: ["$1indole-3-"], others: true },
  ...OLDER_WAYS,
  ...ON_OXYGEN,
  ...ACTIVATED,
  ...ESTERS_OF_RIBOFLAVIN,
  ...ESTERS_OF_HYDROXY,
  ...TRIFLUORO,
  ...KETOSYLS,
  // (the diterpene, linalool's own chain made longer at its end by the geranyl group)
  { at: /^(?:\((?:6?E,(?:10)?E)\)-)?geranyllinalool$/i, as: ["(6E,10E)-3,7,11,15-tetramethylhexadeca-1,6,10,14-tetraen-3-ol"] },
  // (the ring made from toluene's kin: the methyl group is on it, and on nitrogen "N" is said)
  { at: /^methylhippur(ic acid|ate)$/i, as: ["2", "3", "4"].map((place) => `${place}-methylhippur$1`), others: true },
  // (one word, P-66.1.6.1.3, though a hyphen stands in it)
  { at: /thio-(?=urea)/i, as: ["thio"] },
  // (the ring's own number, as in "2-pyridylacetic acid"; 1 and 2 are nitrogen's)
  { at: /^([125])-tetrazolyl(?=acet(?:ic acid|ate|amide|onitrile))/i, as: ["(tetrazol-$1-yl)"], others: true },
  ...PURINES,
  ...RING_AND_ACID,
  ...CAROTENOIDS,
  KETOSYL_PHOSPHATE,
  // (its ethynyl is a part of the word, and the ether has a name of its own)
  { at: /^(?:17alpha-)?eth[iy]nyl-?(?:o?estradiol) 3-(?:O-)?methyl ether$/i, as: ["mestranol"] },
  // (the medicine; prenyl on the nitrogen after it)
  { at: /^prenylamine(?=$| )/i, as: ["N-(3,3-diphenylpropyl)-1-phenylpropan-2-amine"], others: true },
  // (a halogen on tyrosine is on its ring, beside the OH)
  { at: /^((?:[dl]|dl)-)?di(iodo|bromo)-?((?:[dl]|dl)-)?tyrosine$/i, as: ["3,5-di$2-$1$3tyrosine"] },
  // (an older name of benzoylacetic acid and its like: the C=O is beside the ring)
  { at: /^([a-z\d',-]*phenyl)[- ]?(?:beta|\u03b2)-ketopropion(?=yl|ic acid|ate)/i, as: ["3-($1)-3-oxopropano"] },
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
  ...ON_THE_OXO,
  ...OF_AMINO_ACIDS,
];

/** The groups of terpenes: two of them in one word are a longer row only where that has a name in use (./naturalNames). */
export const TERPENYLS = /(?:geran|ner|farnes)yl(?:geran|ner|farnes)yl/g;
