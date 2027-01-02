import { ETHER_CHAINS } from "./lipids";

/**
 * Older words and ways of writing that are tried only where a name is not read as it stands, one after another: the name is read with the word of today in
 * its place. None says more than the older one did.
 */
export type Older = readonly [at: RegExp, as: string | ((...m: string[]) => string)];

const CHAINS = ["", "", "", "prop", "but", "pent", "hex", "hept", "oct", "non", "dec", "undec", "dodec", "tridec", "tetradec", "pentadec", "hexadec"];
const STEMS = CHAINS.slice(3).join("|");
/** A ring with one oxygen by the number of its atoms (P-22.2.2.1). */
const WITH_OXYGEN: Readonly<Record<number, string>> = { 4: "oxet", 5: "oxol", 6: "ox", 7: "oxep", 8: "oxoc", 9: "oxon", 10: "oxec" };
const LETTERS: Readonly<Record<string, number>> = { beta: 3, gamma: 4, delta: 5, epsilon: 6 };

/** The lactone of a chain's acid with the oxygen on a place, as the ring it is (P-65.6.3.5.1); the name itself where there is no such place. */
function lactone(name: string, stem: string, place: number): string {
  const size = CHAINS.indexOf(stem.toLowerCase()), ring = WITH_OXYGEN[place + 1] ?? `1-oxacyclo${CHAINS[place + 1]}`;
  if (place < 3 || place > size || (!WITH_OXYGEN[place + 1] && !CHAINS[place + 1])) return name;
  const rest = ["", "meth", "eth", ...CHAINS.slice(3)][size - place];
  return `${rest ? `${place + 1}-${rest}yl` : ""}${ring}an-2-one`;
}

/** A lactone of an unbranched chain with groups on it: the acid's carbon 1 is 2 of the ring, and so each place is one higher. */
function lactoneWithGroups(name: string, hand: string, groups: string, stem: string, place: number): string {
  const ring = lactone(name, stem, place);
  if (CHAINS.indexOf(stem.toLowerCase()) !== place || ring === name) return name;
  const number = (l: string) => String((({ alpha: 2, ...LETTERS } as Record<string, number>)[l.toLowerCase()] ?? Number(l)) + 1);
  return `${hand}${groups.replace(/(?:alpha|beta|gamma|delta|epsilon|\d)(?=[,-])/gi, number)}${ring}`;
}
const IN_LACTONE = "((?:\\([RS]\\)-)?)((?:PLACE(?:,PLACE)*-[a-z]+-?)+?)";
const OF_LETTER: Readonly<Record<string, string>> = { butyro: "but", valero: "pent", capro: "hex" };

/** What a word can follow: nothing, a space, a bracket or a hyphen. */
const START = "(^|[-\\s([])";
const HAND = "((?:[dl]|dl)-)";

/** The acids of two carboxyl groups by the names that have a number for each of them (P-65.1.2.1, P-65.1.2.2), as an ester's groups are said by place. */
const BY_BOTH_ENDS: readonly (readonly [end: string, rule: string])[] = [
  ["oxal", "ethanedio"], ["malon", "propanedio"], ["succin", "butanedio"], ["glutar", "pentanedio"], ["adip", "hexanedio"], ["pimel", "heptanedio"], ["suber", "octanedio"], ["azela", "nonanedio"], ["sebac", "decanedio"],
  ["isophthal", "benzene-1,3-dicarboxyl"], ["terephthal", "benzene-1,4-dicarboxyl"], ["(?<!iso|tere)phthal", "benzene-1,2-dicarboxyl"],
];
const TWO_ENDS = `(?:dio|dicarboxyl|phthal|fumar|male|${BY_BOTH_ENDS.map(([end]) => end).join("|")})ate`;
/** Groups that have no number of their own: one before them is the acid's. */
const NO_NUMBER = "(?:(?:tert|sec)-?|iso|neo|n-)?(?:meth|eth|prop|but|pent|hex|hept|oct|non|dec|benz|all|prenyl|tr[iy]t)yl";

/** A chain by its number of carbons, and that chain with double bonds and nothing between: "hexadecadien", "deca-2,4-dien". */
const CHAIN = "(?:but|pent|hex|hept|oct|non|(?:un|do|tri|tetra|penta|hexa|hepta|octa|nona)?dec|(?:hen|do|tri|tetra|penta|hexa|hepta|octa|nona)?(?:e?i)?cos|triacont)";
const WITH_DOUBLES = `${CHAIN}a?(?:-[\\d,]+-)?(?:di|tri|tetra|penta|hexa)?en(?:e|o|al|am|yl|-)`;
/** At each double bond of such a chain there is one hydrogen on either carbon, so that trans is E and cis Z (P-31.1.4.3.4). */
const LETTER_OF: Readonly<Record<string, string>> = { cis: "Z", trans: "E" };
const SIDE = "(?:cis|trans|[EZ])";
const letterAt = (place: string, side: string) => place + (LETTER_OF[side.toLowerCase()] ?? side.toUpperCase());
/** Acids with a methyl group on the last carbon but one, by all their carbons (P-65.1.1.2.2). Those of 8 to 10 are names of mixtures in commerce and not read. */
const BRANCHED = [...CHAINS, "heptadec", "octadec", "nonadec", "icos"];
const ISO = BRANCHED.flatMap((stem, n) => (n > 3 && (n < 8 || n > 10) ? [stem] : [])).sort((a, b) => b.length - a.length).join("|");

export const OLDER_WORDS: readonly Older[] = [
  // (groups on amino acids by words the rules no longer have: today benzyloxycarbonyl, carbamoyl, carbamimidoyl, methanimidoyl, P-65.2.1.5, P-66.4.1.3.1)
  [/(?<![a-z])carbobenz(?:yl)?oxy-?(?=[a-z(])/i, "benzyloxycarbonyl"],
  [/(?<![a-z])carbamyl(?=-|[a-z])/i, "carbamoyl"],
  [/amidino(?=-|[a-z)\]])/i, "carbamimidoyl"],
  [/(?<![a-z])guanyl(?=-?(?:L-)?glycin)/i, "carbamimidoyl"],
  [/(?<![a-z])formimi(?:no|doyl)(?=-?(?:L-)?(?:glycin|glutam))/i, "methanimidoyl"],
  [/(?:trans-|\(E\)-)vaccenoyl/i, "(11E)-octadec-11-enoyl"],
  [/^O-\(2E\)-(?:2-)?butenoyl(?=-)/, "O-[(2E)-but-2-enoyl]"],
  [/isobutanoyl/i, "isobutyryl"],
  [/isopentanoyl/i, "isovaleryl"],
  [/(?<![a-z])salicyloyl(?=-?glycin)/i, "(2-hydroxybenzoyl)"],
  // (the place before the nitrogen on it, "2-N-", "1-N'-", each of a list with its own: N2, N'1 of P-62.2.4.1.2; "4-N,N-dimethylamino" has the 4 of the whole group)
  [/(?<![\d'^a-z])(\d+[a-z]?'*)-N('*)(?=-(?!oxide)|,\d+[a-z]?'*-N)/g, "N$2$1"],
  // (P-62.2.4.1.1, P-29.6.2.3: phenylene with groups on it is benzene with their places, as "2-nitro-1,4-phenylenediamine" and "4-methyl-m-phenylene diacetate"; o and p on a phenylenediamine where that is one place)
  [/(^|[^a-z])(ortho|meta|para)-?phenylene/gi, (_, before, side) => `${before}${side[0].toLowerCase()}-phenylene`],
  [/(^|[^a-z])o-([a-z]+)-?p-phenylenediamin/i, "$12-$2-p-phenylenediamin"],
  [/(^|[^a-z])([op])-([a-z]+)-?o-phenylenediamin/i, (_, before, side, group) => `${before}${side === "o" ? 3 : 4}-${group}-o-phenylenediamin`],
  [/(^|[a-z)\]]-)(\d),(\d)-phenylene-?diamin/i, (_, before, one, two) => `${before.replace(/-$/, "")}benzene-${one},${two}-diamin`],
  [/([a-z)\]])-(?:([1-6],[1-6])|([omp]))-phenylene(?!-?diamin)/gi, (_, before, places, side) => `${before}benzene-${places ?? ({ o: "1,2", m: "1,3", p: "1,4" } as Record<string, string>)[side.toLowerCase()]}-diyl`],
  // (the letters of double bonds without their brackets)
  [/^((?:\d+)?[EZ](?:,\d+[EZ])*)-(?=[\da-z])/, "($1)-"],
  // ("2-trans,4-cis-decadienoic acid", "trans-2,cis-4-", "trans,cis-2,4-": each side with its place)
  [new RegExp(`^\\(?(\\d+-?${SIDE}(?:[-,]\\d+-?${SIDE})*)\\)?-(?=${WITH_DOUBLES})`, "i"), (_, said) => `(${[...said.matchAll(/(\d+)-?([A-Za-z]+)/g)].map((m) => letterAt(m[1], m[2])).join(",")})-`],
  [new RegExp(`^\\(?(${SIDE}-\\d+(?:[-,]${SIDE}-\\d+)+)\\)?-(?=${WITH_DOUBLES})`, "i"), (_, said) => `(${[...said.matchAll(/([A-Za-z]+)-(\d+)/g)].map((m) => letterAt(m[2], m[1])).join(",")})-`],
  [new RegExp(`^\\(?((?:${SIDE},)+${SIDE})\\)?-(\\d+(?:,\\d+)+)-(?=${WITH_DOUBLES})`, "i"), (all, sides, places) => { const s = sides.split(","), p = places.split(","); return s.length === p.length ? `(${p.map((n, i) => letterAt(n, s[i])).join(",")})-${places}-` : all; }],
  // (the letters stand before the groups on the chain, P-91.2.1.1)
  [new RegExp(`^((?:\\d+(?:,\\d+)*-[a-z]+-)+)(\\(\\d+[EZ](?:,\\d+[EZ])*\\)-)(?=${WITH_DOUBLES})`, "i"), "$2$1"],
  // (P-31.1.4.2.4: the "a" before two double bonds and more)
  [new RegExp(`(cyclo${CHAIN})(?=-\\d+(?:,\\d+)+-(?:di|tri|tetra)en)`, "i"), "$1a"],
  [new RegExp(`(^|[-)a-z])iso(${ISO})(?=(?:an|-\\d+-en)o(?:ic acid|ate|yl))`, "i"), (_, before, stem) => { const n = BRANCHED.indexOf(stem.toLowerCase()); return `${before}${/[a-z)]/i.test(before) ? "-" : ""}${n - 2}-methyl${BRANCHED[n - 1]}`; }],
  [/(^|[-)a-z])isostear(?:o(?=yl)|(?=ic acid|ate))/i, (_, before) => `${before}${/[a-z)]/i.test(before) ? "-" : ""}16-methylheptadecano`],
  // (an alkyl group, as stearyl is)
  [/(^|[-)a-z])isostearyl/i, (_, before) => `${before}${/[a-z)]/i.test(before) ? "-" : ""}16-methylheptadecyl`],
  // (the steroids' acids without the place of the acid group: the end of the side chain, P-101.7.4)
  [/(cholest(?:an|-\d+-en|a-\d+,\d+-dien))-?(?=o(?:ic acid|ate|yl))/i, "$1-26-"],
  [/(chol(?:an|-\d+-en|a-\d+,\d+-dien))-?(?=o(?:ic acid|ate|yl)|amide)/i, "$1-24-"],
  [/acroyl/i, "acryloyl"],
  // (the acid with its nitrogen on the carbon that bears the ring)
  [/^((?:\([RS\d,]+\)-)?)(?:beta-|\u03b2-)phenylalan(?:(ine)|(?:o|in)?(yl|ate))(?=$|[- ])/i, (_, hand, acid, end) => `${hand}3-amino-3-phenylpropano${acid ? "ic acid" : end}`],
  // (the small letter of older names, where it is the D of today: of mannitol, as its bottles and its nitrate have it)
  [/^d-(?=mannitol(?: |$))/, "D-"],
  // (a space after a hyphen, as a line break leaves it, before a place, a bracket or a sugar: it says nothing; a name turned round has a comma, and keeps its own)
  [/^(?!.*, )(.*[a-z\d)\]]-) +(?=\d[\d,'a-z]*-|[([{]|[a-z]+(?:pyranos|furanos))/i, "$1"],
  // (the trans acids whose word is the trans form by itself, P-65.1.1.2.2: said once more after a group on their oxygen)
  [/^(.*\d-O-.*)-(?:trans-|\(?E\)?-)(?=(?:caffe|ferul|sinap|[4p]-coumar)(?:ic acid|ate)$)/i, "$1-"],
  // (a sugar's group on the side chain of an amino acid, its brackets left out, P-102.5.6.2)
  [/^((?:\d-)?[OS]-)((?:alpha|beta)-[DL]-[a-z]+(?:pyranosyl|furanosyl))-(?=[DL]-(?:serine|threonine|tyrosine|cysteine|4-hydroxyproline)$)/i, "$1($2)-"],
  // (P-65.6.3.3.5: a half ester names the hydrogen that is left; "mono" before the group, and the place of one group on an acid of two, say the same)
  [/(^|acid,? )mono-?(\d[^\s(]*-.+yl)(?= )/i, "$1mono($2)"],
  [/^(phosph|sulf)(?:or|ur)ic acid,? (mono-?.+yl\)?) ester$/i, "$2 $1ate"],
  [/^mono-?(.+yl\)?) (\S*(?:phosphate|arsenate|citrate))$/i, (_, group, acid) => `${group} ${/^tri/i.test(acid) ? "tetra" : /^di/i.test(acid) ? "tri" : "di"}hydrogen ${acid}`],
  [/^mono-?(.+yl\)?) (?!hydrogen )(\S+ate)$/i, "$1 hydrogen $2"],
  [/^(.+)ic acid,? mono-?(.+yl\)?) ester$/i, "$2 hydrogen $1ate"],
  [/^(.+ic acid),? mono-?(.+yl\)?) ester$/i, "$1 $2 ester"],
  [new RegExp(`^(\\d+-${NO_NUMBER}) (\\S*${TWO_ENDS})$`, "i"), "$1 hydrogen $2"],
  // (P-65.6.3.3.2.2: the groups by the numbers of the carboxyl groups, said with their oxygen or without)
  [/^O?(\d+)-(?:O-)?(\S+yl\)?) O?(\d+)-(?:O-)?(\S+yl\)?) (?=\S+(?:dioate|dicarboxylate|phthalate|[a-z]{3}ate)$)/i, (_, one, a, two, b) => [[one, a], [two, b]].map(([at, group]) => `${at}-${/^\(/.test(group) ? group : `(${group})`} `).join("")],
  ...BY_BOTH_ENDS.map(([end, rule]): Older => [new RegExp(`^(\\d+-.+yl\\)? (?:hydrogen |\\d+-.+yl\\)? )\\S*?)${end}ate$`, "i"), `$1${rule}ate`]),
  ...([["male", "(2Z)"], ["fumar", "(2E)"]] as const).map(([end, hand]): Older => [new RegExp(`^(\\d+-.+yl\\)? \\d+-.+yl\\)? )${end}ate$`, "i"), `$1${hand}-but-2-enedioate`]),
  // (P-31.1.2.1: with groups on them the two are ethene and prop-1-ene, each place the same; "oxyethylene" and "polyethylene" are no such molecules)
  [/^(?!poly)(.*[a-z\d)\]]-?)(?<!(?:^|poly|di|[-\s(])oxy-?|m)ethylene$/i, "$1ethene"],
  [/^(?!poly)(.*[a-z\d)\]]-?)(?<!(?:^|poly|di|[-\s(])oxy-?)propylene$/i, "$1prop-1-ene"],
  // (the letters of the three triazines and of their kin: symmetrical, asymmetrical and vicinal, P-22.2.1)
  [new RegExp(`${START}(?:s|sym)-triazin`, "i"), "$11,3,5-triazin"],
  [/([\])])-as-triazin/i, "$1[1,2,4]triazin"],
  [new RegExp(`${START}as-triazin`, "i"), "$11,2,4-triazin"],
  [new RegExp(`${START}v-triazin`, "i"), "$11,2,3-triazin"],
  [new RegExp(`${START}s-tetrazin`, "i"), "$11,2,4,5-tetrazin"],
  // ("n-": the chain has no branch, which its word says by itself, P-29.3.2.1)
  [new RegExp(`([a-z)\\]])-n-(?=(?:${STEMS})[a-z-])`), "$1"],
  [new RegExp(`(^|[\\s([]|\\d-)n-(?=(?:${STEMS})[a-z-])`), "$1"],
  // (P-63.6, P-93.2.5: the letter before a sulfoxide's first group is the sulfur's)
  [/^(\((?:RS|[RS])\)-)(\S+yl\)?) (\S+yl\)?) sulfoxide$/i, (_, hand, a, b) => `${hand}(${a})(${b})-lambda4-sulfanone`],
  // (in general use, of 2-methylpropane-2-sulfinic acid)
  [/tert-?but(?:ane|yl ?)sulfinamide$/i, "2-methylpropane-2-sulfinamide"],
  // (P-93.1.3, P-93.1.2: said of the whole, whose first word is in brackets of its own, "rel-[(1R,2R)-2-methylcyclohexyl] acetate")
  [/^((?:rel|rac)-)[[(]([^[\]]+(?:\[[^[\]]*\][^[\]]*)*yl)[\])](?= \S)/i, "$1$2"],
  // (P-64.2.2.1)
  [/([a-z)]yl)-?((?:di)?ketone)$/i, "$1 $2"],
  // (P-64.3: the quinones by their rings' places)
  [/-?(benzo|naphtho|anthra)-(\d+,\d+)-quinone/i, (_, ring, places) => `-${places}-${ring}quinone`],
  [/-?9,10-anthraquinone/i, "anthraquinone"],
  [/-?1,2-benzoquinone$/i, "cyclohexa-3,5-diene-1,2-dione"],
  // (P-68.3.1.1.1.2)
  [/di(?:\(hydroxylamino\)|hydroxylamino)/i, "bis(hydroxyamino)"],
  [/\((?:N-)?hydroxylamino\)|hydroxylamino/i, "(hydroxyamino)"],
  // (P-103.2, P-65.3.2.3: a phosphate is on the oxygen of the side chain; with the acid at its end it is the mixed anhydride)
  [new RegExp(`(^|-)(?:o|3|3-o|o\\(?3\\)?)-phospho(?:no)?-${HAND}(?=(?:serin|threonin))`, "i"), "$1O-phosphono-$2"],
  [new RegExp(`(^|-)(?:o|4|4-o|o\\(?4\\)?)-phospho(?:no)?-${HAND}(?=(?:tyrosin|homoserin))`, "i"), "$1O-phosphono-$2"],
  [/^4-phospho-L-aspartic acid$/i, "(2S)-2-amino-4-oxo-4-(phosphonooxy)butanoic acid"],
  [/^5-phospho-L-glutamic acid$/i, "(2S)-2-amino-5-oxo-5-(phosphonooxy)pentanoic acid"],
  // (P-65.6.3.5.1)
  [new RegExp(`^(${STEMS})an-(\\d+)-olide$`, "i"), (m, stem, place) => lactone(m, stem, +place)],
  [new RegExp(`^(\\d+)-(${STEMS})ano(?:lide|lactone)$`, "i"), (m, place, stem) => lactone(m, stem, +place)],
  [new RegExp(`^(${STEMS})ano-(?:1,)?(\\d+)-lactone$`, "i"), (m, stem, place) => lactone(m, stem, +place)],
  [new RegExp(`^(beta|gamma|delta|epsilon)-(${STEMS})anolactone$`, "i"), (m, letter, stem) => lactone(m, stem, LETTERS[letter.toLowerCase()])],
  [new RegExp(`^${IN_LACTONE.replace(/PLACE/g, "\\d")}(\\d+)-(${STEMS})ano(?:lide|lactone)$`, "i"), (m, hand, groups, place, stem) => lactoneWithGroups(m, hand, groups, stem, +place)],
  [new RegExp(`^${IN_LACTONE.replace(/PLACE/g, "(?:alpha|beta|gamma|delta|epsilon)")}(beta|gamma|delta|epsilon)-(butyro|valero|capro)lactone$`, "i"), (m, hand, groups, letter, acid) => lactoneWithGroups(m, hand, groups, OF_LETTER[acid.toLowerCase()], LETTERS[letter.toLowerCase()])],
  // (a chain of so many CH2 with a hydroxy group at each end, P-63.1.2)
  [/^(tri|tetra|penta|hexa|hepta|octa|nona|deca)methylene glycol$/i, (_, many) => { const n = ["tri", "tetra", "penta", "hexa", "hepta", "octa", "nona", "deca"].indexOf(many.toLowerCase()) + 3; return `${CHAINS[n]}ane-1,${n}-diol`; }],
  // (an ester's alcohol by the word of its acid, "palmityl palmitate": on oxygen it is the chain)
  ...Object.entries(ETHER_CHAINS).flatMap(([word, chain]): Older[] => [
    [new RegExp(`^(.+(?:ic acid,?|ate)) ${word} ?ester$`, "i"), `$1 ${chain} ester`],
    [new RegExp(`^${word} (?=\\S+ate$)`, "i"), `${chain} `],
  ]),
  // (P-65.6.3.3: an ester by its acid, the group after it)
  [/^(.+)ic acid,? (.+yl\)?) ?ester$/i, "$2 $1ate"],
  [/^(.+ate),? (.+yl\)?) ester$/i, "$2 $1"],
  // (P-15.3.2: the parent without its brackets)
  [/^(.*(?:thio|seleno|sulfanediyl)(?:bis|di))-?((?:[LD]-)?(?:alanine|valine|pyridine|ethylamine|methane))$/, (_, before, parent) => `${before.replace(/di$/, "bis")}(${parent})`],
];
