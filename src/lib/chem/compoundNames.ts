/**
 * The names a compound is asked for by, typed in Quick Add or pasted on the page (docs/EDITOR-2D.md, *Quick Add*): water, ether, acetic
 * acid, in any case. Each is a label the dictionary reads already - H2O, Et2O, AcOH -, so that a name draws what its label draws; and
 * the names the dictionary's own reagents and ligands have (tetrahydrofuran, THF's) are found the same way. Only names of one compound:
 * xylene, propanol and dichloroethane are several, and none is chosen.
 *
 * And which words in small letters are formulas (`wordNoFormula`): nearly any word can be cut into elements and groups - water into W,
 * At and Er, home into H, O and Me -, so that a word is a formula only where chemists write that one so: nacl, meoh, tbscl.
 */
import { labelUnitNames } from "./abbreviations";
import { ligandOf, LIGANDS } from "./ligands";
import { reagentOf, REAGENTS } from "./reagents";

/** A label the dictionary reads, and the names it is asked for by beside those the dictionary gives it. */
export const COMPOUND_NAMES: readonly (readonly [label: string, ...names: string[]])[] = [
  ["H2O", "water"],
  ["Et2O", "diethyl ether", "ether", "ethyl ether"],
  ["NH3", "ammonia"],
  ["CHCl3", "chloroform", "trichloromethane"],
  ["CCl4", "carbon tetrachloride", "tetrachloromethane"],
  ["DCM", "methylene chloride"],
  ["MeOH", "methanol", "methyl alcohol"],
  ["EtOH", "ethanol", "ethyl alcohol"],
  ["IPA", "isopropanol", "isopropyl alcohol", "propan-2-ol"],
  ["n-BuOH", "n-butanol", "1-butanol", "butan-1-ol"],
  ["t-BuOH", "tert-butanol", "t-butanol", "tert-butyl alcohol"],
  ["EtOAc", "ethyl acetate"],
  ["AcOH", "acetic acid"],
  ["HCO2H", "formic acid"],
  ["DMF", "dimethylformamide"],
  ["DMA", "dimethylacetamide"],
  ["DMSO", "dimethylsulfoxide", "dimethyl sulphoxide"],
  ["DME", "dimethoxyethane"],
  ["Et3N", "triethylamine"],
  ["Et2NH", "diethylamine"],
  ["DIPEA", "diisopropylethylamine"],
  ["PhNH2", "aniline"],
  ["PhOH", "phenol"],
  ["PhOMe", "anisole"],
  ["PhCHO", "benzaldehyde"],
  ["PhCO2H", "benzoic acid"],
  ["PhCN", "benzonitrile"],
  ["PhNO2", "nitrobenzene"],
  ["PhCl", "chlorobenzene"],
  ["PhBr", "bromobenzene"],
  ["PhI", "iodobenzene"],
  ["BnOH", "benzyl alcohol"],
  ["BnBr", "benzyl bromide"],
  ["BnCl", "benzyl chloride"],
  ["MeI", "methyl iodide", "iodomethane"],
  ["MeNO2", "nitromethane"],
  ["AcCl", "acetyl chloride"],
  ["Ac2O", "acetic anhydride"],
  ["(COCl)2", "oxalyl chloride"],
  ["HCl", "hydrochloric acid", "hydrogen chloride"],
  ["H2SO4", "sulphuric acid"],
  ["NaCl", "sodium chloride"],
  ["NaOH", "sodium hydroxide"],
  ["KOH", "potassium hydroxide"],
  ["LiOH", "lithium hydroxide"],
  ["NaH", "sodium hydride"],
  ["NaBH4", "sodium borohydride"],
  ["LAH", "lithium aluminum hydride", "lithium aluminium hydride"],
  ["Na2CO3", "sodium carbonate"],
  ["K2CO3", "potassium carbonate"],
  ["Cs2CO3", "cesium carbonate", "caesium carbonate"],
  ["NaHCO3", "sodium bicarbonate", "sodium hydrogencarbonate", "sodium hydrogen carbonate"],
  ["n-BuLi", "n-butyllithium", "butyllithium"],
  ["Br2", "bromine"],
  ["I2", "iodine"],
];

/** A name as it is looked up: its case, its dashes and its spaces aside. */
const key = (name: string) => name.normalize("NFKC").trim().toLowerCase().replace(/[\u2010-\u2015]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ");

let known: Map<string, { label: string; name: string }> | null = null;
function names(): Map<string, { label: string; name: string }> {
  if (known) return known;
  known = new Map();
  const put = (said: string, label: string, name: string) => {
    if (!known!.has(key(said))) known!.set(key(said), { label, name });
  };
  for (const [label, ...said] of COMPOUND_NAMES) for (const name of said) put(name, label, name);
  // (a reagent before a ligand, and names before labels: a label in another case only where it is no name)
  for (const r of [...REAGENTS, ...LIGANDS]) put(r.name, r.label, r.name);
  for (const r of [...REAGENTS, ...LIGANDS]) for (const l of [r.label, ...(r.also ?? [])]) if (l.length > 2) put(l, r.label, r.name);
  return known;
}

/** The compound a text names, in any case - Water, TOLUENE, tetrahydrofuran, tfa -: the dictionary's label of it, and its name. */
export const compoundNamed = (text: string): { label: string; name: string } | null => names().get(key(text)) ?? null;

const ALKYL = "(?:n-|s-|t-|sec-|tert-|i)?(?:Me|Et|Pr|Bu|Pent|Hex)|Ph|Bn|Cy";
const ACYL = "Ac|Bz|Piv|Ts|Ms|Tf|Ns|TMS|TES|TBS|TIPS|TBDPS|MOM|MEM|SEM|PMB|Boc|Cbz|Fmoc|Alloc|Troc";
const SALT_OF = "Li|Na|K|Rb|Cs|Ag|Cu|Tl";
/** The formulas of letters alone that are written in small ones: an alkyl's or an aryl's, an acid's or a protecting group's reagent, a salt, an acid; and a group on an O, an S or an NH. */
const WRITTEN_SMALL = new RegExp(
  `^(?:(?:${ALKYL})(?:OH|SH|Cl|Br|I|CN|Li|Mg(?:Cl|Br|I)|Zn(?:Cl|Br|I)|NCO|NCS|CHO|OMe|OAc|OTf|O(?:Li|Na|K))` +
    `|Ph(?:H|Me)|(?:${ACYL})(?:OH|Cl|Br|I|F|CN|OTf|OMe|O(?:Na|K))` +
    `|(?:${SALT_OF})(?:H|F|Cl|Br|I|OH|CN|SCN|NCO|OCN|OMe|OEt|Oi-?Pr|Ot-?Bu|OAc|OTf|OPh|OBn|SH|SMe|SPh|HMDS)` +
    `|H(?:Cl|Br|F|CN|OAc|OTf|OBt|OAt|OSu)` +
    `|(?:O|S|NH)(?:H|${ALKYL}|${ACYL})|NH|CHO|CN)$`,
);
/** Everyday words that would read as one of them: SBu, OMEM. */
const WORDS = new Set(["bus", "bush", "memo", "ons", "sac", "set"]);

/** Whether the formula a word of letters alone reads as (`label`) is one chemists write in small letters: NaCl of nacl, MeOH of meoh. */
export const writtenSmall = (word: string, label: string): boolean => WRITTEN_SMALL.test(label) && !WORDS.has(word.toLowerCase());

/**
 * Whether `typed` is a word, and no formula, though it reads as `label` once letters of it are made capitals: letters alone - no digit,
 * bracket or charge -, small but for the first, and `label` neither a name the dictionary or the chemist has (thf, boc, hex) nor
 * written small (`writtenSmall`). What reads as it is typed is that.
 */
export function wordNoFormula(typed: string, label: string): boolean {
  const word = typed.normalize("NFKC").trim();
  if (word === label || !/^\p{L}[\p{Ll}\s'-]+$/u.test(word)) return false;
  return !writtenSmall(word, label) && !labelUnitNames().includes(label) && !reagentOf(label) && !ligandOf(label, true);
}
