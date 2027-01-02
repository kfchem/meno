import type { Understood } from "./understood";

/**
 * Names as they stand on bottles and in experimental sections, where the rules have another spelling: a hyphen or a full stop after "iso" or "tert"
 * (P-29.6.2.2 has "isopropyl" and "tert-butyl"), a space inside one word (P-16.2), one letter for a Greek one, and older names of a few compounds.
 * Each is asked only where the name is not read as it stands.
 */
const BRANCHED = "(?:prop|but|pent|am|hex|hept|oct|non|dec)";
const ALKYL = "(?:n-|i-|t-|s-|sec-|tert-|iso|cyclo)?(?:meth|eth|prop|but|pent|am|hex|hept|oct|non|dec|dodec|cet|hexadec|vin|all|phen|benz)yl";
const ACYL = "(?:acet|form|benzo|propion|butyr|tos|mes)yl";
const AMINO_ACID = "(?:(?:[DL]|DL)-)?(?:glycine|alanine|valine|leucine|isoleucine|proline|serine|threonine|cysteine|methionine|phenylalanine|tyrosine|tryptophan|histidine|lysine|arginine|glutamine|asparagine)";
/** Parents that an acyl group makes one word with; before any other it may be an acid's or an ester's word. */
const AFTER_ACYL = `(?:hydrazine|amine|aniline|imidazole|pyridine|pyrrole|indole|piperidine|piperazine|morpholine|pyrrolidine|acetone|choline|aminophenol|salicylic acid|${AMINO_ACID})`;
/** An atom that groups stand on in one word. */
const CENTRE = "(?:ammonium|phosphonium|sulfonium|phosphine|phosphane|arsine|stibine|borane|lithium|zinc|magnesium|alumin(?:i)?um|tin|germane|silyl|(?:di|tri)?(?:chloro|methoxy|ethoxy)silane)";

const PLACES = { o: "1,2", m: "1,3", p: "1,4" } as const;
const xylylenes = (Object.keys(PLACES) as (keyof typeof PLACES)[]).flatMap((letter): Understood[] => [
  { at: new RegExp(`^${letter}-xylyl?ene di(chlor|brom|iod)ide$`, "i"), as: [`${PLACES[letter]}-bis($1omethyl)benzene`] },
  { at: new RegExp(`^(?:alpha|\u03b1|a),(?:alpha|\u03b1|a)'-di(chloro|bromo|iodo|hydroxy|methoxy|amino)-?${letter}-xylene$`, "i"), as: [`${PLACES[letter]}-bis($1methyl)benzene`] },
]);

/** What two phenyl groups stand on in one word, or in two. */
const ON_TWO_PHENYLS = "(methane|methanol|amine|ether|sulfide|disulfide|sulfoxide|sulfone|ketone)";

/** What stands on silicon, or tin, three times. */
const ON_SILICON = "(?:tri(?:meth|eth|-?n-?prop|prop|-?n-?but|but|hex|phen|benz|isoprop)yl|tert-butyldi(?:meth|phen)yl|(?:eth|isoprop|phen|benz|vin|all)yldimethyl|dimethyl(?:eth|isoprop|phen|benz|vin|all)yl|methyldiphenyl|diphenylmethyl|diethylisopropyl|trifluoro|trichloro|trimethoxy|triethoxy)";

/** A protecting group's short name right before "amino", after a place: the two are one group, as in "4-(Boc-amino)piperidine", since it has no place of its own. */
const PROTECTED = "(Boc|Cbz|Fmoc|Alloc|Troc|Teoc)-?amino";
export const ON_AMINO_PREFIX: readonly Understood[] = [
  // (three groups and the silicon they are on, before a parent without a place, are one group: no compound is named so that has a SiH3 group and three others)
  { at: new RegExp(`^(${ON_SILICON}(?:silyl|germyl|stannyl|plumbyl))(?=[a-z]|-[DL]-)(?!(?:idene|ene|ium|ate|ite))`, "i"), as: ["($1)"] },
  { at: new RegExp(`\\((?:N-)?${PROTECTED}-?methyl\\)`, "i"), as: ["(($1-amino)methyl)"] },
  { at: new RegExp(`(^|[^a-z\\d,])(\\d+[a-z]?-)(?:N-)?${PROTECTED}-?methyl-?(?=[a-z(])`, "i"), as: ["$1$2(($3-amino)methyl)"] },
  { at: new RegExp(`(^|[^a-z\\d,])(\\d+[a-z]?-)(?:N-)?${PROTECTED}(?:-?(?=[a-z(])|(?=-\\d))`, "i"), as: ["$1$2($3-amino)"] },
  // (a hyphen parts a place from a word and no two words: "4-acetyl-amino-benzoic acid" is the one with "4-acetylamino", "4-methyl-amino-phenol" that with "4-(methylamino)")
  { at: /((?:^|[-([ ])\d+-)((?:di)?(?:[a-z]*oyl|acetyl|formyl|propionyl|butyryl|tosyl|mesyl|[a-z]+sulfonyl))-amino(?:-?(?=[a-z])|(?=-\d))/i, as: ["$1$2amino"] },
  { at: /((?:^|[-([ ])\d+-)([a-z]+yl)-amino(?:-(?=[a-z])|(?=-\d))/i, as: ["$1($2amino)"], others: true },
  // (the same of a methyl group and what it bears; before an ester's word it is the ester's own)
  { at: /((?:^|[-([ ])\d+-)(hydroxy|amino|mercapto|cyano|fluoro|chloro|bromo|iodo)-methyl-(?=[a-z])(?!\S*(?:ate|ite)(?:\s|$))/i, as: ["$1($2methyl)"], others: true },
  // (the amine of sulfanilamide first, then the amide: the medicines are named so for either)
  { at: /^(?:N-)?((?:acet|benzo|propion|form)yl)sulfanilamide$/i, as: ["N4-$1sulfanilamide", "N1-$1sulfanilamide"] },
];

export const AS_WRITTEN: readonly Understood[] = [
  { at: new RegExp(`((?:^|[^a-z])(?:di|tri|tetra)?)iso-(?=${BRANCHED}|val|phthal)`, "i"), as: ["$1iso"] },
  ...([["t(?:ert(?:iary)?)?", "tert-"], ["s(?:ec(?:ondary)?)?", "sec-"]] as const).map(([said, as]): Understood => ({ at: new RegExp(`((?:^|[^a-z])(?:di|tri|tetra)?-?)${said}(?:\\.-?|\\s)\\s*(?=${BRANCHED})`, "i"), as: [`$1${as}`] })),
  { at: /^racemic[ -]/i, as: ["rac-"] },
  { at: /\s?[.\u00b7\u2022]\s?(\d)?\s?HCl$/, as: [" $1HCl"] },
  ...(([["a", "alpha"], ["b", "beta"], ["g", "gamma"], ["e", "epsilon"]] as const).map(([letter, word]): Understood => ({ at: new RegExp(`^${letter}-(?=[a-zDL])`), as: [`${word}-`] }))),
  { at: /^d-(?=valerolact)/, as: ["delta-"] },
  // (spaces inside one word)
  { at: new RegExp(`(${ALKYL}) (?=(?:(?:di|tri)?${ALKYL} ?)?${CENTRE}(?:\\s|$))`, "i"), as: ["$1"] },
  { at: new RegExp(`((?:^|-)${ACYL}) (?=${AFTER_ACYL}(?: hydrochloride)?$)`, "i"), as: ["$1"] },
  { at: /^((?:N|N,N)-(?:[a-z][a-z-]*yl|Boc|Cbz|Fmoc|Alloc)) (?!\S*(?:ate|ite)(?:\s|$))(?=\d|[omp]-)/i, as: ["$1-"] },
  { at: /^(N-(?:Boc|Cbz|Fmoc|Alloc)) (?=[a-z]{4})/i, as: ["$1-"] },
  // (phthalic acid is the ortho one by its name, P-65.1.1.2.1)
  { at: /^o-(?=phthal)/i, as: [""] },
  { at: /^m-(?=phthal)/i, as: ["iso"] },
  { at: /^p-(?=phthal)/i, as: ["tere"] },
  { at: /phthaldialdehyde/i, as: ["phthalaldehyde"] },
  { at: /phthalodinitrile/i, as: ["phthalonitrile"] },
  // (the place is that of the methyl group, in the group's own word: P-14.3.1)
  { at: /^([omp]|[2-4])-tolyl-?(?=boronic|boronate|hydrazine|acetic|acetonitrile|acetate)/i, as: ["($1-tolyl)"] },
  { at: /^N,N'-(?=(?:carbonyl|thiocarbonyl|sulfuryl|sulfonyl|thionyl|sulfinyl|oxalyl)di(?:imidazole|benzimidazole|pyrazole|triazole|benzotriazole|piperidine|pyrrolidine|morpholine)$)/i, as: ["1,1'-"] },
  // (two rings with the same place each, told apart by a prime: P-14.3.1)
  ...(["di([a-z]+?)", "bis[([]([a-z]+)[)\\]]"]).map((twice): Understood => ({ at: new RegExp(`^([2-4]),\\1'-${twice}-?diphenyl${ON_TWO_PHENYLS}$`, "i"), as: ["bis[$1-($2)phenyl]$3"] })),
  ...(["di([a-z]+?)", "bis[([]([a-z]+)[)\\]]"]).map((twice): Understood => ({ at: new RegExp(`^([2-4]),\\1'-${twice}-?diphenyl ${ON_TWO_PHENYLS}$`, "i"), as: ["bis[$1-($2)phenyl] $3"] })),
  { at: /^([2-4])-([a-z]+?)-?diphenyl(amine|methane|methanol)$/i, as: ["($1-($2)phenyl)(phenyl)$3"] },
  { at: /^([2-4])-([a-z]+?)-?diphenyl (ether|sulfide|sulfoxide|sulfone)$/i, as: ["($1-($2)phenyl) phenyl $3"] },
  ...xylylenes,
  { at: /^(mono|di|tri|tetra)-(?=(?:sodium|potassium|lithium|ammonium|calcium|magnesium) )/i, as: ["$1"] },
  // (older names: benzidine is the 4,4'-diamine of biphenyl, tolidine and dianisidine have their groups beside each amine)
  { at: /^o-tolidine/i, as: ["3,3'-dimethylbiphenyl-4,4'-diamine"] },
  { at: /^m-tolidine/i, as: ["2,2'-dimethylbiphenyl-4,4'-diamine"] },
  { at: /^(?:o-)?dianisidine/i, as: ["3,3'-dimethoxybiphenyl-4,4'-diamine"] },
  { at: /benzidine(?=$|\s)/i, as: ["biphenyl-4,4'-diamine"] },
  ...(["chlor", "brom", "fluor"].flatMap((x): Understood[] => [
    { at: new RegExp(`^(?:p-)?${x}anil$`, "i"), as: [`2,3,5,6-tetra${x}ocyclohexa-2,5-diene-1,4-dione`] },
    { at: new RegExp(`^o-${x}anil$`, "i"), as: [`3,4,5,6-tetra${x}ocyclohexa-3,5-diene-1,2-dione`] },
  ])),
  { at: /^(?:o|ortho)-vanillin$/i, as: ["2-hydroxy-3-methoxybenzaldehyde"] },
  { at: /^(?:p-|4-)acetaminophenol$/i, as: ["4-acetamidophenol"] },
  // (a hyphen between a group and the word it stands on, as the older indexes have it)
  { at: /([a-z]{2}[)\]]|yl|oxy|chloro|bromo|fluoro|iodo|nitro|amino|cyano|oxo)-(?=[a-z]{5})/i, as: ["$1"] },
];
