/**
 * Phosphates, and esters named after the alcohol or the phenol, by words of general use, each as the name it stands for (P-65.6.3.3, P-67.1.3). They are
 * tried only where a name is not read as it stands.
 */
import type { Understood } from "./understood";

const ONE_PLUS = "(sodium|potassium|lithium|rubidium|c(?:a?)esium|ammonium)";
const TWO_PLUS = "(calcium|magnesium|barium|strontium)";
const PHOSPHATE = "(?:mono|ortho)?phosphate";
const ALKYL = "(?:n-|iso|tert-)?(?:meth|eth|prop|but|pent|hex|oct)yl";
/** An acid's word on a diol or a phenol: one word in -ate, which does not say that it is there twice. */
const ONE_ACID = "((?:hydrogen )?)(?:mono)?((?!di|bis|tri|mono|carbon|phosph|nitrate)[a-z]+ate)";

/** How often a group is there, in letters, and as it is said of a group with a part of its own (P-16.3.5). */
const TIMES = [["di", "bis", 2], ["tri", "tris", 3], ["tetra", "tetrakis", 4], ["penta", "pentakis", 5]] as const;

export const ESTERS_APART: readonly Understood[] = [
  // (the older words of phosphoric and diphosphoric acid, P-67.2.1)
  { at: /orthophosphate/i, as: ["phosphate"] },
  { at: /pyrophosphate/i, as: ["diphosphate"] },
  // (the metals or the ammonium counted say how many hydrogens are left, where the name does not)
  { at: new RegExp(`^mono-?${ONE_PLUS} ${PHOSPHATE}$`, "i"), as: ["$1 dihydrogen phosphate"] },
  { at: new RegExp(`^di-?${ONE_PLUS} ${PHOSPHATE}$`, "i"), as: ["di$1 hydrogen phosphate"] },
  { at: new RegExp(`^${ONE_PLUS} monohydrogen ?${PHOSPHATE}$`, "i"), as: ["di$1 hydrogen phosphate"] },
  // (of calcium alone these are settled words: one metal to one phosphate is meant by others too)
  { at: new RegExp(`^mono-?calcium ${PHOSPHATE}$`, "i"), as: ["calcium dihydrogen phosphate"] },
  { at: new RegExp(`^di-?calcium ${PHOSPHATE}$`, "i"), as: ["calcium hydrogen phosphate"] },
  { at: new RegExp(`^tri-?${TWO_PLUS} (?:di)?${PHOSPHATE}$`, "i"), as: ["$1 phosphate"] },
  { at: /hydro(?:gen)?phosphate$/i, as: ["hydrogen phosphate"] },
  { at: /monofluorophosphate$/i, as: ["fluorophosphate"] },
  // (the hydrogens before the group, "mono" of a group that is there once, and the letters of an ester that has oxygen alone say nothing more)
  { at: new RegExp(`^((?:di)?hydrogen) (${ALKYL}) phosphate$`, "i"), as: ["$2 $1 phosphate"] },
  { at: new RegExp(`^mono-?(${ALKYL}) (?=dihydrogen phosphate$)`, "i"), as: ["$1 "] },
  { at: /^(?:O,)*O-((?!.*\bS-).*\bO(?:,O)*-)(?=.* phosphate$)/, as: ["$1"] },
  { at: /^((?!.*\bS-).*?)(?:O,)*O-(?=.* phosphate$)/, as: ["$1"] },
  // (phosphorothioates: two sulfurs or more only where a letter says what is on them; without letters the groups are on oxygen)
  { at: /\bO-([omp]-\(?[a-z]+\)?[a-z]*yl)(?= )/, as: ["O-($1)"] },
  { at: /^(.*\bS-.*) dithiophosphate$/, as: ["$1 phosphorodithioate"] },
  { at: /^(.*\bS,S,S-.*) trithiophosphate$/, as: ["$1 phosphorotrithioate"] },
  { at: /^(.*\bO-.*) (?:thiono|thio)phosphate$/, as: ["$1 phosphorothioate"] },
  { at: /^((?!.*\b[OS]-)\S+) (di(?:meth|eth)yl) (?:thiono|thio)phosphate$/i, as: ["O,O-$2 O-($1) phosphorothioate"] },
  { at: /^O,O-(di(?:meth|eth)yl) ((?![OS]-)\S+) (?=phosphorothioate$|thio(?:no)?phosphate$)/, as: ["O,O-$1 O-($2) "] },
  { at: /^(di(?:meth|eth)yl) (?:O-)?((?![OS]-)\S+) (?:thiono|thio)phosphate$/i, as: ["O,O-$1 O-($2) phosphorothioate"] },
  { at: /amidothiophosphate$/i, as: ["phosphoramidothioate"] },
  { at: /amidophosphate$/i, as: ["phosphoramidate"] },
  // (as many places as groups: each is one phosphonooxy)
  ...TIMES.map(([di, bis, n]): Understood => ({ at: new RegExp(`((?:^|[^\\d,])\\d+(?:,\\d+){${n - 1}}-)${di}phosphonooxy`, "i"), as: [`$1${bis}(phosphonooxy)`] })),
  { at: /\bisopentenyl(?= (?:(?:di|tri)?hydrogen )?(?:mono|di|tri)?phosphate$)/i, as: ["3-methylbut-3-en-1-yl"] },
  { at: /^(pyridox(?:al|ine|amine))-(?=5'-phosphate$)/i, as: ["$1 "] },
  // (the carbamates of phenols and alcohols, after the hydroxy compound; that of a thiophenol is on its sulfur, and no ester of thiophene, nor is one of its like with selenium or tellurium)
  { at: /^(.*(?<!thio|seleno|telluro))phenol (?=(?:N-)?(?:(?:di)?(?:meth|eth|but)yl|isopropyl|phenyl)?carbamate$)/i, as: ["$1phenyl "] },
  { at: /^([12])-naphthol (?=(?:N-)?(?:(?:di)?(?:meth|eth)yl)?carbamate$)/i, as: ["naphthalen-$1-yl "] },
  { at: /^((?!.*(?:di|tri)ol).*-\d+)-ol (?=(?:N-)?(?:(?:di)?(?:meth|eth)yl|isopropyl)?carbamate$)/i, as: ["$1-yl "] },
  // (one acid on a compound with two like hydroxy groups; on glycerol, with its three)
  { at: new RegExp(`^ethylene ?glycol ${ONE_ACID}$`, "i"), as: ["2-hydroxyethyl $1$2"] },
  ...([["resorcinol", "3"], ["(?:pyro)?catechol", "2"], ["hydroquinone", "4"]] as const).map(([diol, at]): Understood => ({ at: new RegExp(`^${diol} ${ONE_ACID}$`, "i"), as: [`${at}-hydroxyphenyl $1$2`] })),
  { at: /^1,2,3-propanetriol (?=tri[a-z]+ate$)/i, as: ["glycerol "] },
];
