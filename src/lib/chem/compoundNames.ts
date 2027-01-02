/**
 * The names a compound is asked for by, typed in Quick Add or pasted on the page (docs/EDITOR-2D.md, *Quick Add*): water, ether, acetic
 * acid, in any case. Each is a label the dictionary reads already - H2O, Et2O, AcOH -, so that a name draws what its label draws; and
 * the names the dictionary's own reagents and ligands have (tetrahydrofuran, THF's) are found the same way. Only names of one compound:
 * xylene, propanol and dichloroethane are several, and none is chosen.
 *
 * And which words in small letters are formulas (`wordNoFormula`): nearly any word can be cut into elements and groups - water into W,
 * At and Er, home into H, O and Me -, so that a word is a formula only where chemists write that one so: nacl, meoh, tbscl.
 */
import { GENERIC_SYMBOLS, labelUnitNames, labelUnits } from "./abbreviations";
import { isConditionWord } from "./conditionWords";
import { ligandOf, LIGANDS } from "./ligands";
import { metal, notMetal } from "./perception/elements";
import { reagentOf, REAGENTS } from "./reagents";
import { SHORT_FOR } from "./shortNames";

/** A label the dictionary reads, and the names it is asked for by beside those the dictionary gives it. */
export const COMPOUND_NAMES: readonly (readonly [label: string, ...names: string[]])[] = [
  ["H2O", "water"],
  ["Et2O", "diethyl ether", "ether", "ethyl ether"],
  ["NH3", "ammonia"],
  ["CH4", "methane"],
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
  ["H3PO4", "orthophosphoric acid"],
  ["HF", "hydrofluoric acid", "hydrogen fluoride"],
  ["HBr", "hydrobromic acid", "hydrogen bromide"],
  ["HI", "hydroiodic acid", "hydriodic acid", "hydrogen iodide"],
  ["HBF4", "fluoroboric acid"],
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
  ["Na2SO4", "sodium sulfate", "sodium sulphate"],
  ["MgSO4", "magnesium sulfate", "magnesium sulphate"],
  ["Na2S2O3", "sodium thiosulphate"],
  ["NaIO4", "sodium periodate", "sodium metaperiodate"],
  ["POCl3", "phosphorus oxychloride"],
  ["BBr3", "boron tribromide"],
  ["n-BuLi", "n-butyllithium", "butyllithium"],
  ["Br2", "bromine"],
  ["I2", "iodine"],
  ["Cl2", "chlorine"],
  ["F2", "fluorine", "difluorine"],
  ["H2", "hydrogen", "dihydrogen"],
  ["N2", "nitrogen", "dinitrogen"],
  ["O2", "oxygen", "dioxygen"],
  ["CO", "carbon monoxide"],
  ["CO2", "carbon dioxide"],
  ["SO2", "sulfur dioxide", "sulphur dioxide"],
  ["SO3", "sulfur trioxide", "sulphur trioxide"],
  ["NO", "nitric oxide", "nitrogen monoxide"],
  ["NO2", "nitrogen dioxide"],
  ["NOCl", "nitrosyl chloride"],
  ["NOBr", "nitrosyl bromide"],
  ["NOF", "nitrosyl fluoride"],
  ["N2O", "nitrous oxide", "dinitrogen monoxide"],
  ["H2S", "hydrogen sulfide", "hydrogen sulphide"],
  ["CS2", "carbon disulfide", "carbon disulphide"],
  ["N2H4", "hydrazine"],
  ["NH2OH", "hydroxylamine"],
  ["NH4HCO3", "ammonium hydrogencarbonate", "ammonium hydrogen carbonate"],
  ["(NH4)2SO4", "ammonium sulphate"],
  ["PCl3", "phosphorus trichloride"],
  ["SO2Cl2", "sulphuryl chloride"],
  ["CaCl2", "calcium chloride"],
  ["NaNO2", "sodium nitrite"],
  ["AgNO3", "silver nitrate"],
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
  for (const [label, name, ...letters] of SHORT_FOR) for (const said of [name, ...letters]) put(said, label, name);
  // (a reagent before a ligand, and names before labels: a label in another case only where it is no name)
  for (const r of [...REAGENTS, ...LIGANDS]) put(r.name, r.label, r.name);
  for (const r of [...REAGENTS, ...LIGANDS]) for (const l of [r.label, ...(r.also ?? [])]) if (l.length > 2) put(l, r.label, r.name);
  return known;
}

/**
 * The compound a text names, in any case - Water, TOLUENE, tetrahydrofuran, tfa -: the dictionary's label of it, and its name. Not one whose
 * letters, as they are written, are a metal's formula: TiS is no TIS, NiS no NIS.
 */
export function compoundNamed(text: string): { label: string; name: string } | null {
  const found = names().get(key(text)) ?? null;
  return found && found.label !== text.trim() && formulaWithMetal(text.trim()) ? null : found;
}

/** Whether a text is element symbols alone, one of them a metal's of two letters: NiS. */
function formulaWithMetal(text: string): boolean {
  const symbols = text.match(/[A-Z][a-z]?/g) ?? [];
  return symbols.join("") === text && symbols.every((s) => metal.has(s) || notMetal.has(s)) && symbols.some((s) => s.length === 2 && metal.has(s));
}

/** The labels the names above are of. */
const NAMED_LABELS: ReadonlySet<string> = new Set(COMPOUND_NAMES.map(([label]) => label));
/** The formulas read by rule that chemists write in the letters a SMILES has: a cyanogen halide, and two halogens. */
const HALIDES_SO = /^(?:(?:F|Cl|Br|I)CN|CN(?:Cl|Br|I)|I(?:Cl|Br|F)|Br(?:Cl|F)|ClF)$/;

/**
 * Whether a label is one chemists write for a compound - CO, NO, NBS, PCC, BrCN, ICl -, so that a text that is that and a SMILES too
 * is the compound before it: a compound of the dictionary's own, or a formula of `HALIDES_SO`. None else read by rule: ClOI.
 */
export const writtenForCompound = (label: string): boolean => NAMED_LABELS.has(label) || !!reagentOf(label) || !!ligandOf(label) || HALIDES_SO.test(label);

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

/** The elements a group written in small letters is made of, beside the names of groups; and the letters that stand for one. */
const IN_GROUPS = new Set("H B C N O F Si P S Cl Se Br I R X Z".split(" "));
/** Those that stand only first, on the bond - mgbr, snbu -, and those that stand last, an acid's or an alcohol's salt - cook, ona. */
const FIRST_IN_GROUPS = new Set("Li Mg Al Zn Ge As Sn Sb Te Hg".split(" "));
const LAST_IN_GROUPS = new Set("Li Na K Rb Cs".split(" "));
/** The names of groups that are elements' symbols too. */
const GROUP_AND_ELEMENT = new Set(["Ac", "Pr", "Ts", "Ar"]);
const HALOGENS = new Set(["F", "Cl", "Br", "I"]);
/** The whole molecules written small on an atom beside those of `WRITTEN_SMALL`, unit by unit: an acid (hotf, hocl), a hydride or a halide of a metal and an organometallic (nih, clzn, znbu), what a phenyl carries (phio, phts), an amine of two groups, a carbon with its H and an O (choh, choac). `M` stands for a metal, `G` for a group's name. */
const WHOLE_ON_ATOM = new RegExp(`^(?:H (?:${ACYL}|F|Cl|Br|I)|H O (?:G|F|Cl|Br|I)|M H(?: (?:G|F|Cl|Br|I))?|M (?:F|Cl|Br|I)|(?:Mg|Zn|Hg) .*|Sn G|Ph (?:I O|G)|N H G G|C H O (?:H|G))$`);
/** An everyday word that spells one of them, HOMe. */
const HOME = /^home$/i;

/**
 * Whether `typed`, typed on an atom, is a word and no label, though it reads as `label` once letters of it are made capitals (./smartLabel
 * rule 8): letters alone, three or more, small but for the first; and `label` a row no chemist writes so - an element no group holds
 * (water, W, At and Er; bath, B, At and H), a metal inside it, an electrophile's E, iodine or an O's H with more behind it (snip, hopi) -
 * or a whole molecule (`whole`) not among those written small (home, name, know) or a word of a scheme's conditions (hv, ./conditionWords). What is a group in small letters is one, whatever
 * word it spells: come, cook, set.
 */
export function wordOnAtom(typed: string, label: string, whole: boolean): boolean {
  const word = typed.normalize("NFKC").trim();
  if (whole && word !== label && isConditionWord(word)) return true;
  if (word.length < 3 || word === label || !/^\p{L}\p{Ll}+$/u.test(word)) return false;
  const names = labelUnitNames();
  if (names.includes(label) || reagentOf(label) || ligandOf(label, true) || writtenSmall(word, label)) return false;
  const units = labelUnits(label);
  // (a metal's own hydride, read as the metal with its H: nih)
  if (units.length === 1 || (units.length === 2 && metal.has(units[0]) && units[1] === "H")) return false;
  const named = (u: string) => u.length > 1 && (GROUP_AND_ELEMENT.has(u) || (names.includes(u) && !GENERIC_SYMBOLS.has(u)));
  if (whole) {
    const said = [units.join(" "), units.map((u, k) => (k === 0 && metal.has(u) ? "M" : k > 0 && named(u) ? "G" : u)).join(" "), units.map((u, k) => (k > 0 && named(u) ? "G" : u)).join(" ")];
    if (HOME.test(word) || !said.some((s) => WHOLE_ON_ATOM.test(s))) return true;
  }
  const last = units.length - 1;
  return !units.every((u, k) => {
    if (GENERIC_SYMBOLS.has(u) && u.length > 1) return k === last;
    if (GROUP_AND_ELEMENT.has(u)) return true;
    // (OAt, azabenzotriazolyloxy: no astatine)
    if (u === "At") return k === last && units[k - 1] === "O";
    if ((k === 0 && (whole ? metal.has(u) : FIRST_IN_GROUPS.has(u))) || (k === last && LAST_IN_GROUPS.has(u))) return true;
    if (!IN_GROUPS.has(u)) return named(u);
    if (u === "I" || u === "X" || u === "Z") return k === last || label === "PhIO";
    if (HALOGENS.has(u)) return units.slice(k).every((v) => HALOGENS.has(v));
    if (u === "H" && /^[OS]$/.test(units[k - 1] ?? "")) return !/^[HNOS]$/.test(units[k + 1] ?? "");
    return true;
  });
}
