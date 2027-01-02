/**
 * Words of the older rules and of everyday use that other names are made with ("4-methylumbelliferyl acetate", "n-amyl alcohol", "triphenylcarbinol"):
 * read, and never written.
 */
import { AS_WRITTEN } from "./asWritten";
import { ESTERS_APART } from "./estersApart";
import type { Row } from "../table";
import { none, old } from "./everyday";
import type { Understood } from "./understood";
import { WORDS_APART } from "./wordsApart";
import { WORDS_OF_USE } from "./wordsOfUse";

const places = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));

/**
 * Rings of five with one double bond, by the number of the atom it begins at: kept with these endings in the rules of 1979 (B-2.12), hydro prefixes today
 * (P-31.2.2). Without a number the one meant is that of C=N between the two atoms, or beside them; of the pyrrolines none is.
 */
const ONE_DOUBLE_BOND: Row[] = ([
  ["pyrrol", ["N1=CCCC1", "N1C=CCC1", "N1CC=CC1"], 1, false],
  ["imidazol", ["N1C=NCC1", "N1CN=CC1", "N1CNC=C1"], 2, true],
  ["pyrazol", ["N1N=CCC1", "N1NC=CC1", "N1NCC=C1"], 2, true],
  ["oxazol", ["O1C=NCC1", "O1CN=CC1", "O1CNC=C1"], 2, true],
  ["thiazol", ["S1C=NCC1", "S1CN=CC1", "S1CNC=C1"], 2, true],
] as const).flatMap(([ring, structures, from, alone]) =>
  structures.flatMap((structure, i) => [`${from + i}-`, ...(alone && !i ? [""] : [])].map((place) => old(`${place}${ring}in(e)`, "parent", structure, "P-31.2.2", places(1, 5)))));

/** Pteroic acid and what has hydrogens on its ring of pteridine: what says them, the ring from carbon 6 on, and its places ("-" has none). */
const PTEROIC = ([
  [[""], "C1=CN=C2N=C(N)NC(=O)C2=N1", "6 7 8 8a 1 2 - 3 4 - 4a 5"],
  [["dihydro", "7,8-dihydro"], "C1=NC2=C(NC1)N=C(N)NC2=O", "6 5 4a 8a 8 7 1 2 - 3 4 -"],
  [["tetrahydro", "5,6,7,8-tetrahydro"], "C1CNC2=C(N1)C(=O)NC(N)=N2", "6 7 8 8a 4a 5 4 - 3 2 - 1"],
] as const).flatMap(([said, ring, locants]) => said.map((hydrogens) => [hydrogens, ring, locants] as const));

export const OLDER_WORDS: Row[] = [
  ...ONE_DOUBLE_BOND,
  // (umbelliferone is 7-hydroxycoumarin, and the group is held by 7: P-65.6.3.5.1 for the lactone)
  old("umbelliferyl", "prefix", "*C1=CC2=C(C=C1)C=CC(=O)O2", "P-65.6.3.5.1", ["7", "8", "8a", "4a", "5", "6", "4", "3", "2", "", "1"]),
  // (the groups of the amyl alcohols; "amyl" by itself is the one without a branch)
  old("amyl", "prefix", "*CCCCC", "P-29.6.3", places(1, 5)),
  old("isoamyl", "prefix", "*CCC(C)C", "P-29.6.3", undefined, none),
  old("sec-amyl", "prefix", "*C(C)CCC", "P-29.6.3", undefined, none),
  old("tert-amyl", "prefix", "*C(C)(C)CC", "P-29.6.3", undefined, none),
  // (numbered as 1,2-dihydrocyclobutabenzene)
  old("benzocyclobuten(e)", "parent", "C1CC2=CC=CC=C12", "P-31.2.3.3.1", ["1", "2", "2a", "3", "4", "5", "6", "6a"]),
  // (numbered from one end to the other)
  old("biguanid(e)", "functional", "NC(=N)NC(=N)N", "P-66.4.1.2.1", ["1", "", "", "3", "", "", "5"], { also: { N: "1", N1: "1", N5: "5", "N'": "5" } }),
  old("ureido", "prefix", "*NC(=O)N", "P-66.1.6.1.1.3", ["1", "", "", "3"], { also: { N: "1", "N'": "3" } }),
  // (one word: a group before it is on its nitrogen, not on a "thio" of its own)
  old("thioureido", "prefix", "*NC(=S)N", "P-66.1.6.1.3.3", ["1", "", "", "3"], { also: { N: "1", "N'": "3" }, united: true }),
  ...PTEROIC.flatMap(([hydrogens, ring, locants]): Row[] => {
    const places = ["", "", "1'", "2'", "3'", "4'", "5'", "6'", "10", "9", ...locants.split(" ").map((l) => l.replace("-", ""))];
    const on = `C(=O)C1=CC=C(C=C1)NC${ring}`;
    return [
      old(`${hydrogens}pteroic acid`, "functional", `O${on}`, "P-65.1.1.1", ["", ...places]),
      old(`${hydrogens}pteroyl`, "prefix", `*${on}`, "P-65.1.7.4.1", places),
    ];
  }),
];

/** A group by one word, without a place. */
const GROUP = "(?:n-|iso|cyclo)?(?:meth|eth|prop|but|pent|am|hex|hept|oct|non|dec|undec|dodec|tridec|tetradec|pentadec|hexadec|heptadec|octadec|vin|all|phen|benz|benzo|acet)yl";
/** What is before "carbinol" is on its one carbon, each group a word of its own or all in one; "diphenylene" is one group held twice, and no such name. */
const CARBINOLS: Understood[] = ([
  // (two groups alike and a third: each on the one carbon, as in "dimethylvinylcarbinol")
  ["(di(?:methyl|ethyl|propyl|butyl|phenyl))([a-z]+yl) ?", "$1($2)methanol"],
  [`(${GROUP})-?(${GROUP}) ?`, "($1)($2)methanol"],
  [`(${GROUP})-?(${GROUP})-?(${GROUP}) ?`, "($1)($2)($3)methanol"],
  ["((?:di|tri)\\S*yl) ", "$1methanol"],
  ["((?:di|tri)\\S*yl) (\\S*yl) ", "$1($2)methanol"],
  ["(\\S*yl) ", "($1)methanol"],
  ["(\\S*yl) (\\S*yl) ", "($1)($2)methanol"],
  ["(\\S*yl) (\\S*yl) (\\S*yl) ", "($1)($2)($3)methanol"],
  ["((?:\\S*[a-z)\\]-])?)", "$1methanol"],
] as const).map(([before, as]) => ({ at: new RegExp(`^${before}carbinol(?=$| [a-z]+ate$)`, "i"), as: [as] }));

/** Older ways to say a word, each as the name it stands for. */
export const OLDER_WAYS: readonly Understood[] = [
  // (its one place in use, that of the methyl of ethyl acetoacetate it is made from)
  { at: /(^|[\s([])(?:beta-|\u03b2-)?methylumbellifer(?=yl|one)/i, as: ["$14-methylumbellifer"] },
  // (the alcohol yeast makes from benzaldehyde has both groups on the one carbon)
  { at: /phenyl-?acetyl ?carbinol/i, as: ["phenyl(acetyl)methanol"] },
  ...CARBINOLS,
  // (without a branch; the capital is a place on nitrogen)
  { at: /(^|[\s([-])n-(?=amyl)/, as: ["$1"] },
  { at: /benzocyclobutenone/i, as: ["benzocyclobuten-1-one"] },
  // (these imides' groups are held by nitrogen, and say so once more; "hydroxy" is the oxygen the acid's ester already has)
  { at: /(^|[\s([-])N-(?:hydroxy)?(?=(?:succinimid|maleimid|phthalimid)yl )/i, as: ["$1"] },
  // (without a place on the nitrogen of an end, and two small groups on the same one, as in the medicines named so)
  { at: /^di(meth|eth)ylbiguanide/i, as: ["1,1-di$1ylbiguanide"] },
  { at: /^(\([^()]+\))biguanide/i, as: ["1-$1biguanide"] },
  { at: /^((?!di|tri)(?:[omp]-)?[a-z]+yl)biguanide/i, as: ["1-($1)biguanide"] },
  // (folic acid is pteroyl-L-glutamic acid, and its hydrogens and groups are those of pteroyl)
  { at: /^(?:(\S+?)-?)?pteroyl-?(?:L-)?(?:mono)?glutam(ic acid|ate)$/i, as: ["N-($1pteroyl)-L-glutam$2"] },
  { at: /^folate$/i, as: ["N-(pteroyl)-L-glutamate"] },
  { at: /^(\S*(?:di|tetra)hydro)fol(ic acid|ate)$/i, as: ["N-($1pteroyl)-L-glutam$2"] },
];

/**
 * Spaces beside a hyphen, a comma between places or a bracket, as copied text has them: none of these marks stands at the end of a word, so that no ester's or
 * salt's space is one. A hyphen with a space on either side stands between two names too ("water - methanol"), and is taken only after a place or a hand.
 */
const SPACES: Understood[] = [
  { at: /([[(])\s+(?=\S)/, as: ["$1"] },
  { at: /(\S)\s+(?=[\])])/, as: ["$1"] },
  { at: /((?:^|[\s([,-])(?:\d+[a-z]?|[NOSP])'*)\s+,\s*(?=(?:\d|[NOSP]\b))/, as: ["$1,"] },
  { at: /((?:^|[\s([,-])(?:\d+[a-z]?|[NOSP])'*|^\([^()]*\))\s+-\s+(?=[\da-z([])/i, as: ["$1-"] },
  { at: /(\S)-\s+(?=[\da-z([])/i, as: ["$1-"] },
  { at: /([\da-z)\]'])\s+-(?=[\da-z([])/i, as: ["$1-"] },
];

/** What an acid's or an ion's name ends with, or a word for a class: after a group and a space it has the group on its oxygen, or is a second part. */
const SECOND_WORD = "\\S*(?:ate|ite|(?<![ai]m)ide|ium|ether|ester|ketone|alcohol|acid|glycol|salt)(?:\\s|$)";
/** Parents that take a group as one word and make no ester with it. */
const TAKES_A_GROUP = "(?:benzen|toluen|xylen|naphthalen|biphenyl|anthracen|pyridin|piperidin|piperazin|pyrrolidin|morpholin|quinolin|indol|imidazol|pyrazol|pyrrol|thiazol|furan|thiophen|silan|hydrazin|guanidin|acetylen|(?:cyclo)?(?:meth|eth|prop|but|pent|hex|hept|oct)an)(?:e|ol|one|amine)?|phenol|aniline|urea|amine";

/**
 * A space inside one word (P-16.2 has one only between the words of an ester, a salt, an acid and the like), where no such name can be meant:
 * "phenyl acetate" and "ethyl glycine" stay as they are.
 */
const INSIDE_A_WORD: Understood[] = [
  // (an ending is no word by itself: "benzene sulfonic acid", "methyl benzene sulfonate")
  { at: /([a-z]{3}(?:ene|ane|ine|ole|an)) (?=(?:di|tri)?(?:sulf|sulph)(?:on|in)(?:ic acid|ate|amide|yl)|(?:di|tri)?carbo(?:x(?:ylic acid|ylate|amide)|nitrile|hydrazide)|(?:di)?carbaldehyde)/i, as: ["$1"] },
  // (nor is a group that no ester's name begins with: "2-chloro ethanol", "amino acetic acid", "methyl 4-amino benzoate")
  { at: /((?:chloro|bromo|fluoro|iodo|nitro|nitroso|amino|hydroxy|methoxy|ethoxy|phenoxy|acetoxy|cyano|mercapto|acetamido)) (?=[a-z]{4})/i, as: ["$1"] },
  // (on nitrogen the group is the word's own)
  { at: new RegExp(`^((?:N|N,N|N\\(?alpha\\)?)-[a-z]+yl) (?!${SECOND_WORD})(?=[a-z-]+$)`, "i"), as: ["$1"] },
  { at: new RegExp(`((?:^|[-\\s\\])])(?:di|tri|tetra)?(?:iso)?(?:meth|eth|prop|but|pent|hex|hept|oct|non|dec|phen|benz|all|vin)yl) (?=(?:${TAKES_A_GROUP})(?: (?:di)?hydrochloride)?$)`, "i"), as: ["$1"] },
  // (of the acids those of a chain with an aromatic ring at its end, whose esters are said otherwise)
  { at: /((?:phenyl|naphthyl|tolyl|indolyl|pyridyl|thienyl)) (?=(?:acetic|propionic|propanoic|butyric|butanoic|acrylic|glyoxylic|pyruvic|phosphonic|boronic) acid$)/i, as: ["$1"] },
];

/** A Greek letter spelled or not, and the number it stands for on a group's chain, on naphthalene and on a chain of carbon alone. */
const LETTERS_AS_PLACES: Understood[] = ([["alpha", "\u03b1", 1], ["beta", "\u03b2", 2], ["gamma", "\u03b3", 3], ["delta", "\u03b4", 4]] as const).flatMap(([word, letter, place]): Understood[] => {
  const said = `(^|[^a-z])(?:${word}|${letter})`;
  const on = ["", "ethyl|propyl|butyl", "propyl|butyl", "butyl"][place - 1];
  return [
    // (both kinds of place of naphthalene, P-25.2.1: those beside the shared atoms and the others)
    ...(place < 3 ? [{ at: new RegExp(`${said}-naphth(?=yl|o[li]|al[ad]|am|onitrile)`, "i"), as: [`$1${place}-naphth`] }, { at: new RegExp(`${said}-([a-z]+)(?=naphthalene$)`, "i"), as: [`$1${place}-$2`] }] : []),
    // (the carbon a group is held by is the first, P-29.2)
    { at: new RegExp(`${said}-((?:hydroxy|chloro|bromo|fluoro|iodo|amino|cyano|methoxy|ethoxy|mercapto|phenyl|nitro|di(?:m)?ethylamino)(?:${on || "ethyl|propyl|butyl"})(?![a-z]*(?:amine|alcohol)))`, "i"), as: [`$1${place}-$2`] },
  ];
}).concat([
  { at: /^(?:alpha|\u03b1),(?:beta|\u03b2)-(?=di[a-z]+(?:eth|prop|but|pent|hex)ane$)/i, as: ["1,2-"] },
  { at: /^(?:alpha|\u03b1),(?:gamma|\u03b3)-(?=di[a-z]+(?:prop|but|pent|hex)ane$)/i, as: ["1,3-"] },
  // (the double bond at the end of a chain)
  { at: /^(?:alpha|\u03b1)-(?=(?:but|pent|hex|hept|oct|non|(?:un|do|tri|tetra|penta|hexa|hepta|octa|nona)?dec|e?icos)ene$)/i, as: ["1-"] },
  // (L as in L-lactic acid and L-alanine, P-103.1.3.1: on an acid with a chain of carbon alone beside that place it is S)
  ...([["L", "(2S)"], ["D", "(2R)"], ["DL", "rac-(2R)"]] as const).map(([hand, hands]): Understood => ({ at: new RegExp(`^${hand}-(?:alpha|\u03b1|2)-(?=(?:hydroxy|amino)-?(?:(?:prop|but|pent|hex|hept|oct|non|dec)ano|propion|butyr|(?:iso)?valer|(?:iso)?capro)(?:ic acid|ate)$)`), as: [`${hands}-2-`] })),
  // (the methyl carbon of toluene, which has no number)
  { at: /^((?:.*[a-z)]-)?)(?:(?:alpha|\u03b1),){2}(?:alpha|\u03b1)-tri(fluoro|chloro|bromo)-?(.*)toluene$/i, as: ["1-(tri$2methyl)-$1$3benzene"] },
  { at: /^((?:.*[a-z)]-)?)(?:alpha|\u03b1),(?:alpha|\u03b1)-di(fluoro|chloro|bromo)-?(.*)toluene$/i, as: ["1-(di$2methyl)-$1$3benzene"] },
  { at: /^((?:.*[a-z)]-)?)(?:alpha|\u03b1)-(fluoro|chloro|bromo|iodo|hydroxy|cyano|amino|nitro)-?(.*)toluene$/i, as: ["1-($2methyl)-$1$3benzene"] },
]);

/** The same, for a name that is not read as it stands: what it says otherwise comes first. */
export const WHERE_UNREAD: readonly Understood[] = [
  // (the charge or the oxidation number stands right after the metal: P-65.6.2.1)
  { at: /^([a-z]{3,}) (?=\((?:i{1,3}|iv|[1-4]\+)\) [a-z])/i, as: ["$1"] },
  ...SPACES,
  ...INSIDE_A_WORD,
  ...WORDS_APART,
  ...ESTERS_APART,
  ...LETTERS_AS_PLACES,
  // (the benzopyrones by the places of the ring's oxygen and its C=O: P-25.2.2.4 names the ring chromene)
  { at: /(?:2H-)?(?:1,2-|2-|alpha-|\u03b1-)benzopyrone/i, as: ["chromen-2-one"] },
  { at: /(?:4H-)?(?:1,4-|4-|gamma-|\u03b3-)benzopyrone/i, as: ["chromen-4-one"] },
  // (hydrogens said before a ring's group are the ring's where what follows has no room for them: P-16.5.1.1 puts brackets about both)
  { at: /((?:\d+[a-z]?(?:,\d+[a-z]?)*-)?(?:di|tetra|hexa|octa|deca)hydro(?!xy)(?:[^()[\]{}\s]|\[[^\]\s]*\])*?yl)(?=[a-z\s(]|-[a-z(])/i, as: ["($1)"] },
  // (and its hands, by its own numbers)
  { at: /(\((?:\d+[a-z]?[RS],?)+\)-(?:\d+[a-z]?(?:,\d+[a-z]?)*-)?(?:di|tetra|hexa|octa|deca)hydro(?!xy)(?:[^()[\]{}\s]|\[[^\]\s]*\])*?yl)(?=[a-z\s(]|-[a-z(])/i, as: ["($1)"] },
  // (two C=O's oxygens on one sulfur: its bonding number is six, P-14.1.3, and the older names leave that to the reader)
  { at: /(\d),\1-dioxo-(\d,)?\1((?:,\d)*)-(?=\S*thi)/i, as: ["$1,$1-dioxo-$2$1\u03bb6$3-"] },
  { at: /(\d),\1-dioxo-?((?:\d(?:,\d)*-)?(?:di|tetra|hexa)hydro-?)?(?=(?:iso)?thi(?:[aeiou]|morph))/i, as: ["$1,$1-dioxo-$2$1\u03bb6-"] },
  // (on a ring of its own places the sulfur's number is said where the ring is named by its parts)
  { at: /1,1-dioxo-1,2-benzothiazol/i, as: ["1,1-dioxo-1\u03bb6-benzo[d]isothiazol"] },
  { at: /1,1-dioxo-1-benzothiophen/i, as: ["1,1-dioxo-1\u03bb6-benzo[b]thiophen"] },
  // (the places of the other ring's atoms, which need no side of it: P-25.2.2.4 has them before the whole word)
  { at: /([a-z)\]])benzo[[(](1,[2-4])[\])](?=(?:diox|oxaz|thiaz|dithi|oxathi)(?:in|ol)(?:$|[-e\s)]|yl))/i, as: ["$1-$2-benzo"] },
  { at: /benzo[[(](1,[2-4])[\])](?=(?:diox|oxaz|thiaz|dithi|oxathi)(?:in|ol)(?:$|[-e\s)]|yl))/i, as: ["$1-benzo"] },
  // (the ring of 1,4-benzodioxine with its two hydrogens, by an ending of its own)
  { at: /1,4-benzodioxan(?=e|-|yl)/i, as: ["2,3-dihydro-1,4-benzodioxin"] },
  // (the acids of the cholane skeleton, P-101.2.2, whose carbon is 24)
  { at: /(^|[a-z]-|[a-z]|\d[a-z]?,)(\d+)-choleno?(?=(?:ic acid|ate)$)/i, as: ["$1chol-$2-en-24-o"] },
  { at: /([a-z]-?|^)cholano?(?=(?:ic acid|ate)$)/i, as: ["$1cholan-24-o"] },
  // (the last "e" of a ring's or a chain's name left out, as other languages have it, or one too many: P-16.7 asks for it at the end of a word and before a consonant)
  { at: /([a-z](?<!fur|pyr|phen|glyc)(?:in|an|en|yn|ol|on))(?<!\bdiazinon)(?=$|\s)/i, as: ["$1e"] },
  // (of the words whose own end that is, the others: else each would be made of the other without an end)
  { at: /(furan|pyran|phenol|glycol)e(?=$|\s)/i, as: ["$1"] },
  { at: /([a-z-](?<!fur|pyr|phen|glyc)(?:an|en|yn|in|ol))(?=-\d+[a-z]?(?:[,:]\d+[a-z]?)+-(?:di|tri|tetra|penta|hexa)(?!hydro))/i, as: ["$1e"] },
  { at: /(furan|pyran)e(?=-?\d|yl)/i, as: ["$1"] },
  // (the place of the sulfur or selenium, which the word has already)
  { at: /2-(?=(?:thio|seleno)urea(?:$|\s))/i, as: [""] },
  { at: /^(?:O-)?(.+)-\(R\)-(?=carnitine$)/i, as: ["O-$1-L-"] },
  { at: /^(?:O-)?(.+)-\(S\)-(?=carnitine$)/i, as: ["O-$1-D-"] },
  // (esters of choline and thiocholine, by their acyl group)
  { at: /^(?:O-)?(.*(?:oyl|acetyl|butyryl|valeryl|propionyl))choline?$/i, as: ["2-($1oxy)-N,N,N-trimethylethan-1-aminium"] },
  { at: /^(?:S-)?(.*(?:oyl|acetyl|butyryl|valeryl|propionyl))thiocholine?$/i, as: ["2-($1sulfanyl)-N,N,N-trimethylethan-1-aminium"] },
  ...WORDS_OF_USE,
  ...AS_WRITTEN,
];
