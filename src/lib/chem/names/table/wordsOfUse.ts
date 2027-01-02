/**
 * Words of the older rules and of laboratory use, each as the word the rules have for it today. They are tried only where a name is not read as it
 * stands, after the other older spellings, so that no name read without them is read otherwise.
 */
import type { Understood } from "./understood";

const word = (at: RegExp, as: string): Understood => ({ at, as: [as] });

/** Chains whose aldehyde is said by the whole word "aldehyde" (P-66.6.1.1.1 has "-al"). */
const CHAIN = "(?:prop|but|pent|hex|hept|oct|non|dec|undec|dodec|tridec|tetradec|pentadec|hexadec|heptadec|octadec)";
/** Acyl groups with "oxy" that are there several times: P-16.3.4 and P-16.5.1.1 ask for "bis(acetyloxy)" and its kind. */
const ACYLOXY = "((?:acet|benzo|propion|butyr|(?:prop|but|pent|hex|hept|oct|dec|dodec|tetradec|hexadec|octadec)ano)yloxy)";
const SEVERAL = ([["di", "bis", 2], ["tri", "tris", 3], ["tetra", "tetrakis", 4], ["penta", "pentakis", 5]] as const).map(([said, as, n]) =>
  word(new RegExp(`((?:^|[^\\d,'])\\d+[a-z]?'*(?:,\\d+[a-z]?'*){${n - 1}}-)${said}${ACYLOXY}`, "i"), `$1${as}($2)`));
/** The sides of double bonds said at their places: "deca-2E,4Z-dien-1-ol" (P-93.4.2.1.1 has them before the name). */
const SIDES: Understood[] = [
  word(/^([a-zA-Z]+)-(\d+)([EZ])-en/, "($2$3)-$1-$2-en"),
  word(/^([a-zA-Z]+)-(\d+)([EZ]),(\d+)([EZ])-dien/, "($2$3,$4$5)-$1-$2,$4-dien"),
  word(/^([a-zA-Z]+)-(\d+),(\d+)([EZ])-dien/, "($3$4)-$1-$2,$3-dien"),
  word(/^([a-zA-Z]+)-(\d+)([EZ]),(\d+)([EZ]),(\d+)([EZ])-trien/, "($2$3,$4$5,$6$7)-$1-$2,$4,$6-trien"),
  word(/^([a-zA-Z]+)-(\d+)([EZ]),(\d+)([EZ]),(\d+)([EZ]),(\d+)([EZ])-tetraen/, "($2$3,$4$5,$6$7,$8$9)-$1-$2,$4,$6,$8-tetraen"),
];
/** The places of toluene's derivatives: the other group is at 1, the methyl at 2, 3 or 4 (P-22.1.3, P-63.1.1.2). */
const ON_TOLUENE = ([["o", "2"], ["m", "3"], ["p", "4"]] as const).flatMap(([letter, place]): Understood[] => [
  word(new RegExp(`(^|[^\\d,'])${place}-tolyl(?!ene)`, "i"), `$1${letter}-tolyl`),
  word(new RegExp(`^${place}-cresol`, "i"), `${place}-methylphenol`),
  word(new RegExp(`alpha,alpha,alpha-trifluoro-${letter}-cresol`, "i"), `${place}-(trifluoromethyl)phenol`),
  word(new RegExp(`alpha,alpha,alpha-trifluoro-${letter}-tolyl`, "i"), `${place}-(trifluoromethyl)phenyl`),
  word(new RegExp(`alpha,alpha,alpha-trifluoro-${letter}-toluidine`, "i"), `${place}-(trifluoromethyl)aniline`),
  word(new RegExp(`^((?!.*alpha).*[a-z)\\]])-${letter}-cresol$`, "i"), `$1-${place}-methylphenol`),
]);

export const WORDS_OF_USE: readonly Understood[] = [
  ...SEVERAL,
  ...SIDES,
  ...ON_TOLUENE,
  word(/(\d,\d)-xylyl(?!ene)/i, "($1-dimethylphenyl)"),
  word(/(\d,\d)-xylidine/i, "$1-dimethylaniline"),
  // (the letters before the branched groups, P-29.6)
  word(/(^|[^a-z])t-?(?=but(?:yl|ox|anol))/i, "$1tert-"),
  word(/(^|[^a-z])s-(?=but(?:yl|ox|anol))/i, "$1sec-"),
  word(/(^|[^a-z])i-(?=(?:prop|but)(?:yl|ox|anol))/i, "$1iso"),
  // ("mono" of a group says nothing more, P-14.2.1; of an ester's group or a metal it says what is left of the acid, and is not taken away)
  word(/(^|[^a-z])mono-?(?=(?:fluoro|chloro|bromo|iodo|nitro(?!gen)|hydroxy|amino|(?:meth|eth|prop|but|pent|hex|benz|phen|acet)yl)[^\s])/i, "$1"),
  word(/guanidino/i, "carbamimidamido"),
  word(/(^|[^a-z])hydroxylamino/i, "$1(hydroxyamino)"),
  word(/carbamothioyl/i, "thiocarbamoyl"),
  word(/carbomethoxy/i, "(methoxycarbonyl)"),
  word(/carbo?ethoxy/i, "(ethoxycarbonyl)"),
  word(/(^|[^a-z\d,'])styryl/i, "$1(2-phenylethenyl)"),
  word(/^styryl/i, "2-phenylethenyl"),
  word(new RegExp(`(?<!cyclo)(${CHAIN})(?:an)?aldehyde$`, "i"), "$1anal"),
  word(/^(.*)benzeneacetaldehyde$/i, "($1phenyl)acetaldehyde"),
  word(/^glyoxal$/i, "ethanedial"),
  // (two groups with no bracket can be one on the other, or one on each carbon)
  word(/^(\(\S+yl\)|(?:(?!yl)\S)+yl)glyoxal$/i, "2-($1)-2-oxoacetaldehyde"),
  word(/cyclo(prop|but|pent|hex|hept)ylcarbox(?=ylic acid|ylate|amide)/i, "cyclo$1anecarbox"),
  word(/(?<=[a-z\d)\]][a-z)\]])-phenylamine$/i, "aniline"),
  word(/^(.*)carboxanilide$/i, "N-phenyl-$1carboxamide"),
  word(/^(.+)benzanilide$/i, "$1-N-phenylbenzamide"),
  // (an amine's cation by its groups: P-73.1.2.1 has "ammonium" for these, and "aminium" on the parent's name)
  word(/yl(\)?)aminium/i, "yl$1ammonium"),
  word(/^bibenzyl$/i, "1,2-diphenylethane"),
  word(/^(\d),\1'-di([a-z]+)bibenzyl$/i, "1,1'-(ethane-1,2-diyl)bis($1-$2benzene)"),
  word(/(\d+)-phenanthrol$/i, "phenanthren-$1-ol"),
  word(/(\d+)-phenanthryl/i, "phenanthren-$1-yl"),
  word(/(\d)-acenaphthen(?=ol|amine|yl)/i, "1,2-dihydroacenaphthylen-$1-"),
  word(/([a-z)])acenaphthene$/i, "$1-1,2-dihydroacenaphthylene"),
  word(/^acenaphthene$/i, "1,2-dihydroacenaphthylene"),
  word(/phloroglucinol$/i, "benzene-1,3,5-triol"),
  word(/pyrocatechol$/i, "benzene-1,2-diol"),
  word(/([24])-quinolone$/i, "quinolin-$1(1H)-one"),
  word(/^(meth|eth|prop|isoprop|but|isobut|benz)yl ?paraben$/i, "$1yl 4-hydroxybenzoate"),
  word(/([a-z])benzol$/i, "$1benzene"),
  word(/toluol$/i, "toluene"),
  word(/^cis,cis-muconate$/i, "(2Z,4Z)-hexa-2,4-dienedioate"),
  word(/^trans,trans-muconate$/i, "(2E,4E)-hexa-2,4-dienedioate"),
  word(/^(.*[a-z])?muconate$/i, "$1hexa-2,4-dienedioate"),
  // (rings of benzene and one of five by their older words: P-25.2.2.4 has both places before "benzo")
  word(/1,2-benziso(xazol|thiazol)ine?-3-one/i, "1,2-benzo$1-3(2H)-one"),
  word(/(1,2|2,1)-benziso(?=(?:xazol|thiazol)(?!in))/i, "$1-benzo"),
  word(/^benziso(?=(?:xazol|thiazol)e)/i, "1,2-benzo"),
  word(/1,3-benzodiazol/i, "benzimidazol"),
  // (the amino acid of the thyroid, its second ring's places primed; without places the three iodines are those of the hormone)
  word(/^(?:3,3',5|3,5,3')-triiodo-(L-|D-|DL-)?thyronine$/i, "O-(4-hydroxy-3-iodophenyl)-3,5-diiodo-$1tyrosine"),
  word(/^(L-|D-|DL-)?triiodothyronine$/i, "O-(4-hydroxy-3-iodophenyl)-3,5-diiodo-$1tyrosine"),
  word(/^(3,5-diiodo-)?(L-|D-|DL-)?thyronine$/i, "O-(4-hydroxyphenyl)-$1$2tyrosine"),
  word(/^([DL])\(([+-])\)-/i, "$1-($2)-"),
];
