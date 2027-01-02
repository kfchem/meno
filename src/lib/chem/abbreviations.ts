/**
 * Abbreviations: the labels that stand for a group of atoms - Me, Ph, Boc,
 * OTBS, CO2Me - and what each stands for, so that a structure drawn with
 * them can be expanded, counted and written out whole.
 *
 * The list is Meno's own, from what organic chemists commonly write; it is
 * not taken from any program's table. IUPAC's recommendations for
 * structure diagrams (2008, GR-2.2, Table II) name the ones that may be used
 * without explanation - Me, Et, Pr, iPr, Bu, iBu, s-Bu, t-Bu, Ac, Ph, Ms,
 * Ts, Cp - marked `free` here; the rest are the protecting groups and
 * substituents of everyday use. Each structure is SMILES (./smiles), the
 * group's attachment first, after a "*".
 *
 * The list holds groups and contracted labels only. What is written by
 * putting them together is read by rule, not listed: a group behind O, S
 * or NH (OTBS, SPh, NHBoc), an ester (CO2Me), and a substituted aryl group
 * (2,6-diMeBz, 4-MeOC6H4: ./substitutedAryl).
 */
import { metalNotStated } from "./ligandsNotStated";
import { readSmiles, smilesWritten, type Smiles, type SmilesRead } from "./smiles";
import { substitutedAryl } from "./substitutedAryl";
import { anionStructure, condensedStructure, anionsOnMetal, metalSaltStructure } from "./condensed";
import { chainGroup, chainsInward, type GroupsAt } from "./chain";
import { complexStructure, DONOR_TEXT_METAL, forgetComplexReadings, LIGAND_UNITS, ligandStructure, namedLigand, takesTert, type GroupStructure } from "./ligands";
import { isCommonCompound, precatalystPicture, precatalystStructure, REAGENT_UNITS, reagentOf, reagentStructure } from "./reagents";
import { kekuleOrders } from "./kekulize";
import { chargeText } from "./molecule";
import type { TextRun } from "./layout2d";
import { ELEMENTS as TABLE } from "./elements";
import { notMetal } from "./perception/elements";
import { chargeWritten, elementHasCharge, ionsBeside, ionsSpaced } from "./chargeWritten";
import { countPastMost } from "./countsWritten";
import { chargedBrackets, countWithin, HIGHEST_STATE, VALENCE } from "./formula";
import { forgetNamesHeld, holdsFormula } from "./formulaWhole";
import { ionsWritten } from "./ions";
import { CARRIERS, implicitHydrogens } from "./perception/hydrogens";
import { movedAtom, movedBond, OUTSIDE } from "./structureBonds";
import { residueEnded, residueRead } from "./residueTable";

export type Abbreviation = {
  /** How it is written when its bond comes in from the left: OTBS, CO2Me. */
  label: string;
  /** Other ways of writing the same group: TBDMS for TBS. */
  also?: string[];
  /** Its structure: SMILES starting "*", the atom it is attached by next. */
  smiles: string;
  /** What it is, in words. */
  name: string;
  /** In IUPAC's Table II: may be used without explanation. */
  free?: boolean;
  /**
   * Put on to protect a site, or to make it leave or react, and taken off
   * again - a protecting group, an activating or leaving group (TBS, Boc,
   * Ts, Tf, Bpin, OSu): written by its name by Clean-up wherever it does
   * that work, as chemists write it (./contract).
   */
  role?: "protecting";
  /**
   * A ligand (./ligands), a complex's formula, or a whole molecule - a
   * reagent (./reagents), or a simple formula read by rule (./condensed) -
   * rather than a group: its structure is made, not read from `smiles`.
   */
  kind?: "ligand" | "complex" | "reagent";
  /** An atom carrying a group, its other bonds the drawing's (NBoc, ONa): put together by rule, after a reagent's or a ligand's name. */
  carrying?: boolean;
  /** An ion, or ions side by side, written with their charges and no brackets about them (`ionsTyped`): SO42-, Cu(NH3)4 2+, Na+ Cl-. */
  ions?: true;
};

/** These groups, each a protecting, activating or leaving group (`role`). */
function protecting(groups: Abbreviation[]): Abbreviation[] {
  return groups.map((g) => ({ ...g, role: "protecting" as const }));
}

/** Groups attached by one bond. */
export const GROUPS: Abbreviation[] = [
  { label: "Me", smiles: "*C", name: "methyl", free: true },
  { label: "Et", smiles: "*CC", name: "ethyl", free: true },
  { label: "Pr", also: ["n-Pr", "nPr"], smiles: "*CCC", name: "propyl", free: true },
  { label: "iPr", also: ["i-Pr"], smiles: "*C(C)C", name: "isopropyl", free: true },
  { label: "Bu", also: ["n-Bu", "nBu"], smiles: "*CCCC", name: "butyl", free: true },
  { label: "iBu", also: ["i-Bu"], smiles: "*CC(C)C", name: "isobutyl", free: true },
  { label: "s-Bu", also: ["sBu", "sec-Bu"], smiles: "*C(C)CC", name: "sec-butyl", free: true },
  { label: "t-Bu", also: ["tBu", "tert-Bu"], smiles: "*C(C)(C)C", name: "tert-butyl", free: true },
  { label: "Ac", smiles: "*C(C)=O", name: "acetyl", free: true },
  { label: "Ph", also: ["C6H5"], smiles: "*c1ccccc1", name: "phenyl", free: true },
  { label: "Ms", smiles: "*S(=O)(=O)C", name: "methanesulfonyl (mesyl)", free: true, role: "protecting" },
  { label: "Ts", also: ["p-Ts", "Tos"], smiles: "*S(=O)(=O)c1ccc(C)cc1", name: "4-toluenesulfonyl (tosyl)", free: true, role: "protecting" },
  // (IUPAC: only where it is bonded to a metal - and so never behind O, S or NH here)
  { label: "Cp", smiles: "*C1C=CC=C1", name: "cyclopentadienyl", free: true },
  { label: "Bn", also: ["Bzl"], smiles: "*Cc1ccccc1", name: "benzyl" },
  // (IUPAC discourages Bz, once used for benzyl too; it is benzoyl here)
  { label: "Bz", smiles: "*C(=O)c1ccccc1", name: "benzoyl" },
  { label: "Piv", also: ["Pv"], smiles: "*C(=O)C(C)(C)C", name: "pivaloyl" },
  { label: "Boc", smiles: "*C(=O)OC(C)(C)C", name: "tert-butoxycarbonyl", role: "protecting" },
  { label: "Cbz", also: ["Z"], smiles: "*C(=O)OCc1ccccc1", name: "benzyloxycarbonyl", role: "protecting" },
  { label: "Fmoc", smiles: "*C(=O)OCC1c2ccccc2-c2ccccc21", name: "9-fluorenylmethoxycarbonyl", role: "protecting" },
  { label: "Alloc", also: ["Aloc"], smiles: "*C(=O)OCC=C", name: "allyloxycarbonyl", role: "protecting" },
  { label: "Troc", smiles: "*C(=O)OCC(Cl)(Cl)Cl", name: "2,2,2-trichloroethoxycarbonyl", role: "protecting" },
  { label: "Teoc", smiles: "*C(=O)OCC[Si](C)(C)C", name: "2-(trimethylsilyl)ethoxycarbonyl", role: "protecting" },
  { label: "Tf", smiles: "*S(=O)(=O)C(F)(F)F", name: "trifluoromethanesulfonyl (triflyl)", role: "protecting" },
  { label: "Ns", smiles: "*S(=O)(=O)c1ccccc1[N+](=O)[O-]", name: "2-nitrobenzenesulfonyl (nosyl)", role: "protecting" },
  { label: "TMS", smiles: "*[Si](C)(C)C", name: "trimethylsilyl", role: "protecting" },
  { label: "TES", smiles: "*[Si](CC)(CC)CC", name: "triethylsilyl", role: "protecting" },
  { label: "TBS", also: ["TBDMS"], smiles: "*[Si](C)(C)C(C)(C)C", name: "tert-butyldimethylsilyl", role: "protecting" },
  { label: "TIPS", smiles: "*[Si](C(C)C)(C(C)C)C(C)C", name: "triisopropylsilyl", role: "protecting" },
  { label: "TBDPS", smiles: "*[Si](c1ccccc1)(c1ccccc1)C(C)(C)C", name: "tert-butyldiphenylsilyl", role: "protecting" },
  { label: "PMB", also: ["MPM", "Mob"], smiles: "*Cc1ccc(OC)cc1", name: "4-methoxybenzyl", role: "protecting" },
  { label: "MOM", smiles: "*COC", name: "methoxymethyl", role: "protecting" },
  { label: "MEM", smiles: "*COCCOC", name: "(2-methoxyethoxy)methyl", role: "protecting" },
  { label: "SEM", smiles: "*COCC[Si](C)(C)C", name: "[2-(trimethylsilyl)ethoxy]methyl", role: "protecting" },
  { label: "THP", smiles: "*C1CCCCO1", name: "tetrahydropyran-2-yl", role: "protecting" },
  { label: "Tr", also: ["Trt"], smiles: "*C(c1ccccc1)(c1ccccc1)c1ccccc1", name: "triphenylmethyl (trityl)", role: "protecting" },
  { label: "Cy", smiles: "*C1CCCCC1", name: "cyclohexyl" },
  { label: "Mes", smiles: "*c1c(C)cc(C)cc1C", name: "2,4,6-trimethylphenyl (mesityl)" },
  { label: "Tol", also: ["p-Tol"], smiles: "*c1ccc(C)cc1", name: "4-methylphenyl (p-tolyl)" },
  { label: "Bpin", smiles: "*B1OC(C)(C)C(C)(C)O1", name: "pinacolatoboryl", role: "protecting" },

  // --- in peptide synthesis -------------------------------------------------
  ...protecting([
  { label: "Pbf", smiles: "*S(=O)(=O)c1c(C)c(C)c2OC(C)(C)Cc2c1C", name: "2,2,4,6,7-pentamethyl-2,3-dihydrobenzofuran-5-sulfonyl" },
  { label: "Pmc", smiles: "*S(=O)(=O)c1c(C)c(C)c2OC(C)(C)CCc2c1C", name: "2,2,5,7,8-pentamethylchroman-6-sulfonyl" },
  { label: "Mtr", smiles: "*S(=O)(=O)c1c(C)c(C)c(OC)cc1C", name: "4-methoxy-2,3,6-trimethylbenzenesulfonyl" },
  { label: "Mts", smiles: "*S(=O)(=O)c1c(C)cc(C)cc1C", name: "mesitylenesulfonyl" },
  { label: "Mtt", smiles: "*C(c1ccccc1)(c1ccccc1)c1ccc(C)cc1", name: "4-methyltrityl" },
  { label: "Mmt", also: ["MMTr"], smiles: "*C(c1ccccc1)(c1ccccc1)c1ccc(OC)cc1", name: "4-methoxytrityl" },
  { label: "DMTr", also: ["DMT"], smiles: "*C(c1ccccc1)(c1ccc(OC)cc1)c1ccc(OC)cc1", name: "4,4'-dimethoxytrityl" },
  { label: "Clt", also: ["2-ClTrt"], smiles: "*C(c1ccccc1)(c1ccccc1)c1ccccc1Cl", name: "2-chlorotrityl" },
  { label: "Dde", smiles: "*C(C)=C1C(=O)CC(C)(C)CC1=O", name: "1-(4,4-dimethyl-2,6-dioxocyclohexylidene)ethyl" },
  { label: "ivDde", smiles: "*C(CC(C)C)=C1C(=O)CC(C)(C)CC1=O", name: "1-(4,4-dimethyl-2,6-dioxocyclohexylidene)-3-methylbutyl" },
  { label: "Dmab", smiles: "*Cc1ccc(NC(CC(C)C)=C2C(=O)CC(C)(C)CC2=O)cc1", name: "4-{N-[1-(4,4-dimethyl-2,6-dioxocyclohexylidene)-3-methylbutyl]amino}benzyl" },
  { label: "Acm", smiles: "*CNC(C)=O", name: "acetamidomethyl" },
  { label: "Xan", smiles: "*C1c2ccccc2Oc2ccccc21", name: "9H-xanthen-9-yl" },
  { label: "Dmb", smiles: "*Cc1ccc(OC)cc1OC", name: "2,4-dimethoxybenzyl" },
  { label: "Hmb", smiles: "*Cc1ccc(OC)cc1O", name: "2-hydroxy-4-methoxybenzyl" },
  { label: "Tmob", smiles: "*Cc1c(OC)cc(OC)cc1OC", name: "2,4,6-trimethoxybenzyl" },
  { label: "Meb", smiles: "*Cc1ccc(C)cc1", name: "4-methylbenzyl" },
  { label: "Bom", also: ["BOM"], smiles: "*COCc1ccccc1", name: "benzyloxymethyl" },
  { label: "Dnp", smiles: "*c1ccc([N+](=O)[O-])cc1[N+](=O)[O-]", name: "2,4-dinitrophenyl" },
  { label: "Npys", smiles: "*Sc1ncccc1[N+](=O)[O-]", name: "3-nitro-2-pyridinesulfenyl" },
  { label: "Nps", smiles: "*Sc1ccccc1[N+](=O)[O-]", name: "2-nitrophenylsulfenyl" },
  { label: "Moz", also: ["MeOZ"], smiles: "*C(=O)OCc1ccc(OC)cc1", name: "4-methoxybenzyloxycarbonyl" },
  { label: "2-Cl-Z", also: ["Cl-Z", "ClZ"], smiles: "*C(=O)OCc1ccccc1Cl", name: "2-chlorobenzyloxycarbonyl" },
  { label: "2-Br-Z", also: ["Br-Z", "BrZ"], smiles: "*C(=O)OCc1ccccc1Br", name: "2-bromobenzyloxycarbonyl" },
  { label: "Bpoc", smiles: "*C(=O)OC(C)(C)c1ccc(-c2ccccc2)cc1", name: "2-(4-biphenylyl)-2-propoxycarbonyl" },
  { label: "Ddz", smiles: "*C(=O)OC(C)(C)c1cc(OC)cc(OC)c1", name: "2-(3,5-dimethoxyphenyl)-2-propoxycarbonyl" },
  { label: "Nsc", smiles: "*C(=O)OCCS(=O)(=O)c1ccc([N+](=O)[O-])cc1", name: "2-(4-nitrophenylsulfonyl)ethoxycarbonyl" },
  { label: "Msc", smiles: "*C(=O)OCCS(C)(=O)=O", name: "2-(methylsulfonyl)ethoxycarbonyl" },
  { label: "Fm", smiles: "*CC1c2ccccc2-c2ccccc21", name: "9-fluorenylmethyl" },
  { label: "Pac", smiles: "*CC(=O)c1ccccc1", name: "phenacyl" },
  { label: "Tfa", smiles: "*C(=O)C(F)(F)F", name: "trifluoroacetyl" },
  // the active esters' leaving groups, written behind O: OSu, OPfp, OBt, OAt
  { label: "Su", smiles: "*N1C(=O)CCC1=O", name: "succinimidyl" },
  { label: "Pfp", also: ["C6F5"], smiles: "*c1c(F)c(F)c(F)c(F)c1F", name: "pentafluorophenyl" },
  // (in Kekulé form: the triazole's ring, given aromatic, is not kekulized the way it is bonded)
  { label: "Bt", smiles: "*N1N=NC2=C1C=CC=C2", name: "benzotriazol-1-yl" },
  { label: "At", smiles: "*N1N=NC2=C1N=CC=C2", name: "7-azabenzotriazol-1-yl" },
  ]),

  // --- other protecting groups ---------------------------------------------
  ...protecting([
  { label: "NAP", smiles: "*Cc1ccc2ccccc2c1", name: "2-naphthylmethyl" },
  { label: "DMPM", smiles: "*Cc1ccc(OC)c(OC)c1", name: "3,4-dimethoxybenzyl" },
  { label: "PMP", smiles: "*c1ccc(OC)cc1", name: "4-methoxyphenyl" },
  { label: "MTM", smiles: "*CSC", name: "methylthiomethyl" },
  { label: "POM", smiles: "*COC(=O)C(C)(C)C", name: "pivaloyloxymethyl" },
  { label: "EE", smiles: "*C(C)OCC", name: "1-ethoxyethyl" },
  { label: "Lev", smiles: "*C(=O)CCC(C)=O", name: "levulinoyl" },
  { label: "DEIPS", smiles: "*[Si](CC)(CC)C(C)C", name: "diethylisopropylsilyl" },
  { label: "TDS", smiles: "*[Si](C)(C)C(C)(C)C(C)C", name: "thexyldimethylsilyl" },
  { label: "Bs", smiles: "*S(=O)(=O)c1ccc(Br)cc1", name: "4-bromobenzenesulfonyl (brosyl)" },
  { label: "p-Ns", smiles: "*S(=O)(=O)c1ccc([N+](=O)[O-])cc1", name: "4-nitrobenzenesulfonyl" },
  { label: "Ses", smiles: "*S(=O)(=O)CC[Si](C)(C)C", name: "2-(trimethylsilyl)ethanesulfonyl" },
  { label: "Tces", smiles: "*S(=O)(=O)OCC(Cl)(Cl)Cl", name: "2,2,2-trichloroethoxysulfonyl" },
  ]),

  // --- substituents ---------------------------------------------------------
  { label: "All", also: ["allyl"], smiles: "*CC=C", name: "allyl" },
  { label: "Vin", also: ["vinyl"], smiles: "*C=C", name: "vinyl" },
  { label: "Pent", also: ["n-Pent"], smiles: "*CCCCC", name: "pentyl" },
  { label: "Hex", also: ["n-Hex"], smiles: "*CCCCCC", name: "hexyl" },
  { label: "Hept", also: ["n-Hept"], smiles: "*CCCCCCC", name: "heptyl" },
  { label: "Oct", also: ["n-Oct"], smiles: "*CCCCCCCC", name: "octyl" },
  { label: "Ad", smiles: "*C12CC3CC(CC(C3)C1)C2", name: "1-adamantyl" },
  { label: "Dipp", smiles: "*c1c(C(C)C)cccc1C(C)C", name: "2,6-diisopropylphenyl" },
  { label: "Tipp", also: ["Trip"], smiles: "*c1c(C(C)C)cc(C(C)C)cc1C(C)C", name: "2,4,6-triisopropylphenyl" },
  { label: "1-Naph", smiles: "*c1cccc2ccccc12", name: "1-naphthyl" },
  { label: "2-Naph", smiles: "*c1ccc2ccccc2c1", name: "2-naphthyl" },
];

/** Contracted labels written out letter by letter, and some that are not O, S or NH and a group. */
const CONTRACTED: Abbreviation[] = [
  { label: "CO2H", also: ["COOH"], smiles: "*C(=O)O", name: "carboxy" },
  { label: "CHO", smiles: "*C=O", name: "formyl" },
  { label: "CN", smiles: "*C#N", name: "cyano" },
  // (read outward from the bond, as every label is: its first symbol bonded - N, the iso form; OCN, O bonded, is composed. No NC: typed,
  //  it is CN as drawn on a bond's left, a nitrile - the maintainer, 2026-10-11)
  { label: "NCO", smiles: "*N=C=O", name: "isocyanato" },
  // (and NCSe, N=C=Se, as NCS bonded is read - SeCN, Se bonded, is composed, as SCN is; no reagent of its letters, so alone too)
  { label: "NCSe", smiles: "*N=C=[Se]", name: "isoselenocyanato" },
  { label: "NO2", smiles: "*[N+](=O)[O-]", name: "nitro" },
  { label: "N3", smiles: "*N=[N+]=[N-]", name: "azido" },
  { label: "CF3", smiles: "*C(F)(F)F", name: "trifluoromethyl" },
  { label: "CCl3", smiles: "*C(Cl)(Cl)Cl", name: "trichloromethyl" },
  { label: "CONH2", smiles: "*C(N)=O", name: "carbamoyl" },
  { label: "SO3H", smiles: "*S(=O)(=O)O", name: "sulfo" },
  { label: "NMe2", smiles: "*N(C)C", name: "dimethylamino" },
  { label: "NEt2", smiles: "*N(CC)CC", name: "diethylamino" },
  { label: "NHNH2", smiles: "*NN", name: "hydrazinyl" },
  { label: "NPhth", smiles: "*N1C(=O)c2ccccc2C1=O", name: "phthalimido" },
];

/** The dictionary: groups, then contracted labels. */
export const ABBREVIATIONS: Abbreviation[] = [...GROUPS, ...CONTRACTED];

const BY_LABEL = new Map<string, Abbreviation>();
for (const a of ABBREVIATIONS) {
  for (const l of [a.label, ...(a.also ?? [])]) if (!BY_LABEL.has(l)) BY_LABEL.set(l, a);
}
const GROUP_LABELS = new Set(GROUPS.flatMap((g) => [g.label, ...(g.also ?? [])]));
/** The user's own, by each of their names (setCustomAbbreviations). */
const custom = new Map<string, Abbreviation>();
let customList: readonly Abbreviation[] = [];

/**
 * How labels are put together from a group, by rule: the letters written
 * before it, the atoms they stand for, and the word its name takes. A
 * group behind O, S or NH may be any group or contracted label but Cp
 * (bonded to a metal only, IUPAC GR-2.2) and the hydrazinyl; an ester's
 * any group.
 */
const COMPOSED: { prefix: string; smiles: string; word: string; takes: (a: Abbreviation) => boolean }[] = [
  { prefix: "CO2", smiles: "*C(=O)O", word: "oxycarbonyl", takes: (a) => GROUP_LABELS.has(a.label) && a.label !== "Cp" },
  { prefix: "NH", smiles: "*N", word: "amino", takes: (a) => a.label !== "Cp" && a.label !== "NHNH2" },
  { prefix: "O", smiles: "*O", word: "oxy", takes: (a) => a.label !== "Cp" && a.label !== "NHNH2" },
  { prefix: "S", smiles: "*S", word: "sulfanyl", takes: (a) => a.label !== "Cp" && a.label !== "NHNH2" },
];

/**
 * A put-together group's name: the group's, without what it is also called,
 * and the word - an alkyl's and phenyl's as their oxy names are written
 * (methoxy, tert-butoxy, phenoxy; methoxycarbonyl), any other's in full
 * (benzyloxy, trimethylsilyloxy).
 */
function composedName(group: string, word: string): string {
  const name = group.replace(/ \(.*\)$/, "");
  if (word.startsWith("oxy")) {
    const alkyl = /^(.*(?:meth|eth|prop|but))yl$/.exec(name);
    if (alkyl) return alkyl[1] + word;
    if (name === "phenyl") return "phen" + word;
  }
  return name + word;
}

/**
 * A label put together by rule (OTBS, NHBoc, CO2Me, 2,6-diMeBz) - or a
 * ligand (PPh3, dppf, (S,S)-DPEN), a reagent (DMP, (R)-CBS), a complex's
 * formula (Pd(PPh3)4) or a simple formula (Et3N, BF3·OEt2) - or none.
 */
function composedOf(label: string): Abbreviation | undefined {
  const ligand = namedLigand(label);
  if (ligand) {
    const { ligand: l, descriptor } = ligand;
    const d = descriptor ? `${descriptor}-` : "";
    return { label: d + l.label, ...(l.also ? { also: l.also.map((x) => d + x) } : {}), name: d + l.name, smiles: l.smiles, kind: "ligand" };
  }
  const reagent = reagentOf(label);
  if (reagent) {
    const { reagent: r, descriptor } = reagent;
    const d = descriptor ? `${descriptor}-` : "";
    return { label: d + r.label, ...(r.also ? { also: r.also.map((x) => d + x) } : {}), name: d + r.name, smiles: r.smiles ?? "", kind: "reagent" };
  }
  const group = composedGroupOf(label);
  if (group) return group;
  // (a metal's salt of an oxoanion - AgNO3, Cu(NO3)2, CuSO4 - read as its ions, before a complex's formula would read its O across: ./condensed)
  const salt = metalSaltStructure(label, groupStructure);
  if (salt === "unread") return undefined;
  if (salt) return allOf(label, salt) ? { label, name: salt.name, smiles: "", kind: "reagent" } : undefined;
  // (a metal oxoacid, as HnMOm or with its hydroxo written out - H2CrO4, CrO2(OH)2 - read as (HO)n-M(=O)(m-n), before a complex's formula
  // would read its H as groups on the metal and every O as oxo)
  const acid = metalOxoacid(label);
  if (acid === "refused") return undefined;
  if (acid) return allOf(label, acid) ? { label, name: acid.name, smiles: "", kind: "reagent" } : undefined;
  const complex = complexStructure(label, groupStructure);
  if (complex && (refusedForOO(label, complex) || oxoPastHighest(label, complex) || !allOf(label, complex))) return undefined;
  if (complex) return { label, name: complex.name, smiles: "", kind: "complex" };
  const made = madeStructure(label);
  // (each molecule of an adduct was asked by itself: a peroxide listed as one, NaBO3, is one with its waters too)
  if (made && adductPieces(label).length === 1 && refusedForOO(label, made)) return undefined;
  // (a precatalyst by its phosphine and generation - XPhos Pd G3 - is a name, no formula)
  if (made && !precatalystStructure(label, groupStructure) && !allOf(label, made)) return undefined;
  if (made) return { label, name: made.name, smiles: "", kind: "reagent" };
  // (a main-group metal of groups 1, 2 and 13 with the groups written on it, where nothing above reads it - MgBr, AlCl2, BrMg on a
  //  carbon: the metal, bonded where the label is, with its halides - as a transition metal's formula is read; MgBr2, n-BuLi, MeMgBr
  //  read as before, above)
  const donor = complexStructure(label, groupStructure, {}, DONOR_TEXT_METAL);
  if (donor && !refusedForOO(label, donor) && !oxoPastHighest(label, donor) && allOf(label, donor)) return { label, name: donor.name, smiles: "", kind: "complex" };
  // (last of all, after every group and every formula read whole: an atom with its H and the groups it carries,
  // its other bonds the drawing's - SiH(COOH), CH(CO2Me), N(CO2Me), Si(Me)(OMe))
  return atomCarryingGroups(label);
}

/** Whether a formula's reading is all of it, every atom and charge it writes (./formulaWhole): what any reading by rule is asked before it is one. */
const allOf = (label: string, s: GroupStructure): boolean => holdsFormula(label, s, groupStructure);

/** A generation of Buchwald's precatalysts drawn with its phosphine as L (`precatalystPicture`), or null. */
export function precatalystDrawn(generation: string): GroupStructure | null {
  return precatalystPicture(generation, groupStructure);
}

/** A whole molecule a label stands for: a residue's symbol's compound, one of the reagents, or one made by rule (`byRule`). */
function madeStructure(label: string): (GroupStructure & { name: string }) | null {
  const residue = residueRead(label);
  if (residue && !residue.side) return { ...wholeOf(residue.smiles), name: residue.name };
  const reagent = reagentStructure(label, groupStructure);
  if (reagent) return reagent;
  const acid = metalOxoacid(label);
  return (acid !== "refused" ? acid : null) ?? byRule(label);
}

/**
 * A label's parts as an adduct's: split at a middle dot (BF3·OEt2) - or,
 * written with none, at a full stop typed in its place between two parts
 * of a formula (Na2SO4.10H2O, BF3.OEt2): after a letter, a count or a
 * bracket and before a count, a capital or a bracket. A number's decimal
 * point (0.5) is none: nothing but digits before it. A hyphen or a dash is
 * one too beside a boron's, an aluminium's, a gallium's or an indium's
 * three halides, hydrides or groups (BF3-OEt2, Me2S-BH3): its three bonds
 * are made, and what stands behind the hyphen can only lend it a pair.
 */
const ACID = "(?:B|Al|Ga|In)(?:H|F|Cl|Br|I|Me|Et|Ph|Bn|\\([A-Za-z][A-Za-z0-9-]*\\))3";
const ACID_FIRST = new RegExp(`^(${ACID})[-\u2013\u2212](.+)$`);
const ACID_LAST = new RegExp(`^(.+)[-\u2013\u2212](${ACID})$`);
function adductPieces(label: string): string[] {
  const dotted = label.split(/[·•∙]/);
  if (dotted.length > 1) return dotted;
  const lent = ACID_FIRST.exec(label) ?? ACID_LAST.exec(label);
  if (lent) return [lent[1], lent[2]];
  if (!label.includes(".")) return dotted;
  const parts = label.split(".");
  const joins = parts.slice(1).every((p, k) => /[A-Za-z)\]]\d*$/.test(parts[k]) && /[A-Za-z]/.test(parts[k]) && /^[\d(A-Z]/.test(p));
  return joins ? parts : [label];
}

/** The parts of `adductPieces` as molecules, each its label and how many: CeCl3·7H2O's CeCl3 and seven H2O. Null where one is nothing but a count. */
function countedPieces(pieces: readonly string[]): { label: string; count: number }[] | null {
  const read = pieces.flatMap((piece) => {
    const m = /^(\d*)(.+)$/.exec(piece.trim());
    return m ? [{ label: m[2], count: m[1] ? Number(m[1]) : 1 }] : [];
  });
  return read.length === pieces.length ? read : null;
}

/** The molecules a label writes with a dot between them, each with how many, as `byRule` reads them (CuCl·ZnCl2, CeCl3·7H2O). Null for any other label, and for a reagent listed whole (SO3·py), which is the structure listed. */
export function adductOf(label: string): { label: string; count: number }[] | null {
  const l = label.trim();
  const pieces = adductPieces(l);
  return pieces.length > 1 && abbreviationOf(l)?.kind === "reagent" && !reagentOf(l) ? countedPieces(pieces) : null;
}

/**
 * A whole molecule a label stands for by rule alone - what the reagent
 * dictionary need not hold: a Buchwald precatalyst (XPhos Pd G3,
 * ./reagents), an adduct of known parts joined by a middle dot (BF3·OEt2,
 * CeCl3·7H2O, each part counted), a simple formula (./condensed), or ions in
 * brackets and a salt of them (./ions). Null for any other label.
 */
export function byRule(label: string): (GroupStructure & { name: string }) | null {
  const precatalyst = precatalystStructure(label, groupStructure);
  if (precatalyst) return precatalyst;
  const pieces = adductPieces(label);
  if (pieces.length > 1) {
    const atoms: GroupStructure["atoms"] = [];
    const bonds: GroupStructure["bonds"] = [];
    const names: string[] = [];
    const axes: NonNullable<GroupStructure["axes"]> = [];
    let untold = false;
    const counted = countedPieces(pieces);
    if (!counted) return null;
    for (const { label: one, count } of counted) {
      const s = moleculeOf(one);
      if (!s) return null;
      untold ||= !!s.untold;
      for (let k = 0; k < count; k++) {
        const at = atoms.length;
        atoms.push(...s.atoms.map((a) => movedAtom(a, (i) => i + at)));
        bonds.push(...s.bonds.map((b) => movedBond(b, (i) => i + at)));
        for (const ax of s.axes ?? []) {
          axes.push({ atoms: [ax.atoms[0] + at, ax.atoms[1] + at], refs: [ax.refs[0] + at, ax.refs[1] + at], sense: ax.sense });
        }
      }
      names.push(`${count === 1 ? "" : `${count} `}${abbreviationOf(one)?.name ?? one}`);
    }
    return { atoms, bonds, attach: [], ...(axes.length ? { axes } : {}), ...(untold ? { untold } : {}), name: names.join(" · ") };
  }
  const ion = ionStructure(label);
  if (ion) return ion;
  const salt = metalSaltStructure(label, groupStructure);
  if (salt === "unread") return null;
  // (last the ions in brackets, and the salts written of them: [BF4]-, K2[PtCl4])
  const read = salt ?? condensedStructure(label, groupLabels(), groupStructure) ?? ringOnNoMetal(label) ?? ionsWritten(label, groupStructure);
  return read && refusedForOO(label, read) ? null : read;
}

/**
 * Ligands a metal holds by their ring that are a group on an atom that is no metal: Cp* on a silicon, a carbon, a boron or an H, on an R
 * or a star, is bound by one carbon, the sp3 one, which bears its methyl (1,2,3,4,5-pentamethylcyclopenta-2,4-dien-1-yl), as Cp there is
 * by its CH.
 */
export const RING_TOO: Readonly<Record<string, string>> = { "Cp*": "*C1(C)C(C)=C(C)C(C)=C1C", C5Me5: "*C1(C)C(C)=C(C)C(C)=C1C" };

/** A compound of such a ring and no metal, written as a formula - Cp*SiMe3, Cp*-SiMe3, Cp*H -, as the same of Cp is read; null for any other: on tin or lead the name does not say how the ring is held. */
function ringOnNoMetal(label: string): (GroupStructure & { name: string }) | null {
  if (!Object.keys(RING_TOO).some((l) => label.includes(l))) return null;
  const read = condensedStructure(label, [...Object.keys(RING_TOO), ...groupLabels()], (l) => (RING_TOO[l] ? smilesGroup(RING_TOO[l]) : groupStructure(l)));
  return read && read.atoms.every((a) => notMetal.has(a.el)) ? read : null;
}

/**
 * Why a label's formula is not read as written, where one of its readers refused it: it would bond two O the label does not write
 * together, take its metal past its highest oxidation state (by so many oxo and other groups), or - a metal oxoacid - give its metal a
 * state other than the one `HIGHEST_STATE` holds for it (`metalOxoacid`). The chemist is told only that it is
 * not read as written (`labelRefused`, the label's notice): what the formula would have been read as is no structure they wrote.
 */
export type LabelRefusal =
  | { why: "two O bonded" }
  | { why: "past the highest state"; metal: string; oxo: number; others: number; state: number; highest: number }
  | { why: "a state not held"; metal: string; oxo: number; hydroxo: number; state: number; held: number };

/** Each label refused, by label. */
const REFUSED = new Map<string, LabelRefusal>();

/**
 * Whether a structure read from a label's formula bonds two O that the label does not write together - "OO" (OOH, OOtBu) or O2 as a
 * peroxo ligand in brackets ((O2), (η2-O2)). MoO2NO3 is no compound; read across it is three O-O-N=O. A peroxide, a superoxide or a
 * peracid from the tables (H2O2, mCPBA, TBHP) is no formula's reading, so never asked. Asked of a complex's, a made formula's and a
 * condensed formula's reading; of today's readers only the complex's ever bonds two O, so the others are asked for a reader yet to come,
 * as is a label that does write its O-O, which no reader yet reads with one.
 */
export function bondsUnwrittenOO(label: string, s: GroupStructure): boolean {
  if (!s.bonds.some((b) => s.atoms[b.a1]?.el === "O" && s.atoms[b.a2]?.el === "O")) return false;
  return !/OO|\((?:[μη]2?-)?O2\)/.test(label);
}

/**
 * Whether a reading bonds two O its label does not write together, or reads across the end of its oxides and of its nitrate, as so many
 * nitrates (MoO2NO3 is no Mo(O2NO)3): so, it is recorded as refused.
 */
function refusedForOO(label: string, s: GroupStructure): boolean {
  if (!/O2NO[2-9]/.test(label) && !bondsUnwrittenOO(label, s)) return false;
  REFUSED.set(label, { why: "two O bonded" });
  return true;
}

/**
 * Whether a complex's formula read takes one of `HIGHEST_STATE`'s metals past its highest oxidation state - two for each oxo (O on it by
 * a double bond and on nothing else), one for each other group bound to it by a single bond of its own, not lent: CrO5 read as five oxo
 * would be Cr +10, MoO3Cl2 Mo +8. Not read as written: CrO5 is a compound, CrO(O2)2 with two peroxo ligands, which a formula's O count
 * does not say. (A metal oxoacid, H2CrO4, is read before a complex's formula is: `metalOxoacid`.)
 */
function oxoPastHighest(label: string, s: GroupStructure): boolean {
  for (const [i, a] of s.atoms.entries()) {
    const most = HIGHEST_STATE.get(a.el);
    if (most == null) continue;
    const oxo = s.bonds.filter((b) => {
      if (b.order !== 2 || (b.a1 !== i && b.a2 !== i)) return false;
      const o = b.a1 === i ? b.a2 : b.a1;
      return s.atoms[o].el === "O" && s.bonds.filter((c) => c.a1 === o || c.a2 === o).length === 1;
    }).length;
    // (each other group by a single bond of its own: a halide, an alkyl, an alkoxide - never a donor's lent bond)
    const single = s.bonds.filter((b) => b.order === 1 && !b.coordination && (b.a1 === i || b.a2 === i)).length;
    const state = 2 * oxo + single;
    if (oxo && state > most) {
      REFUSED.set(label, { why: "past the highest state", metal: a.el, oxo, others: single, state, highest: most });
      return true;
    }
  }
  return false;
}

/** Greek multiplying prefixes, by count: an additive name's. */
const MULTIPLIER = ["", "", "di", "tri", "tetra", "penta", "hexa"];

/**
 * A metal oxoacid typed as a label - as HnMOm (H2CrO4, HMnO4, HReO4) or with its hydroxo written out (CrO2(OH)2, MoO2(OH)2, ReO3(OH),
 * ReO3OH, VO(OH)3) - as the molecule (HO)n-M(=O)(m-n): each H on an O of its own, that O bound to the metal by a single bond, and the
 * rest of the O oxo, by a double bond. Only of `HIGHEST_STATE`'s metals, with one oxo or more, and only where the oxidation state the
 * formula gives the metal - two for each oxo, one for each hydroxo - is the one that table holds for it: H2CrO4 Cr(VI), HMnO4 Mn(VII),
 * VO(OH)3 V(V). A formula of this shape at any other state (H2CrO3, Cr(IV); H2MnO4, Mn(VI)) is refused, never read at a state guessed:
 * "refused", and recorded so. Named additively, its ligands in alphabetical order: dihydroxidodioxidochromium (IUPAC, Nomenclature of
 * Inorganic Chemistry, Recommendations 2005, chapter IR-8). Null for any other label: a main-group acid (H2SO4, HNO3) is no such reading.
 */
function metalOxoacid(label: string): (GroupStructure & { name: string }) | "refused" | null {
  const acid = /^H(\d*)([A-Z][a-z]?)O(\d*)$/.exec(label);
  const hydroxo = acid ? null : /^([A-Z][a-z]?)O(\d*)(?:\(OH\)(\d*)|OH)$/.exec(label);
  const metal = acid?.[2] ?? hydroxo?.[1];
  const held = metal == null ? undefined : HIGHEST_STATE.get(metal);
  if (metal == null || held == null) return null;
  const count = (n: string | undefined) => (n ? Number(n) : 1);
  // (HnMOm: n of the O carry the n H, the rest are oxo; MOx(OH)y as written)
  const oh = acid ? count(acid[1]) : count(hydroxo![3]);
  const oxo = acid ? count(acid[3]) - oh : count(hydroxo![2]);
  // (an O count of none, or no oxo left: a hydroxide - H4TiO4, Ti(OH)4 - is no metal oxo form, and not this reader's)
  if (oh < 1 || oxo < 1 || oh >= MULTIPLIER.length || oxo >= MULTIPLIER.length) return null;
  const state = 2 * oxo + oh;
  if (state !== held) {
    REFUSED.set(label, { why: "a state not held", metal, oxo, hydroxo: oh, state, held });
    return "refused";
  }
  const smiles = `[${metal}]${"(O)".repeat(oh)}${"(=O)".repeat(oxo)}`;
  const prefix = (n: number) => MULTIPLIER[n];
  return { ...wholeOf(smiles), name: `${prefix(oh)}hydroxido${prefix(oxo)}oxido${TABLE.find((e) => e.symbol === metal)?.name ?? metal}` };
}

/** Why `label`, typed, is not read as written - where a reader refused it rather than finding nothing - or undefined. */
export function labelRefused(label: string): LabelRefusal | undefined {
  abbreviationOf(label);
  return REFUSED.get(label.trim());
}

/**
 * An ion written as one, a counter-ion set beside a complex or a salt: an
 * anion as one is read in a salt, its charge written (PF6-, BF4-, SbF6-,
 * AlCl4-, ClO4-: ./condensed); a group bound by an O or an S with the
 * charge there (OTf-, OAc-) - and any of these in parentheses, counted, an
 * element's own ion too ((Cl-)2: two; Cl- alone is read as an element is).
 * Null for any other label.
 */
function ionStructure(label: string): (GroupStructure & { name: string }) | null {
  const counted = /^\((.+)\)(\d+)$/.exec(label);
  if (counted) {
    const n = Number(counted[2]);
    const one = n >= 2 && n <= 6 ? oneIon(counted[1], true) : null;
    if (!one) return null;
    const atoms: GroupStructure["atoms"] = [];
    const bonds: GroupStructure["bonds"] = [];
    for (let k = 0; k < n; k++) {
      const at = atoms.length;
      atoms.push(...one.atoms.map((a) => movedAtom(a, (i) => i + at)));
      bonds.push(...one.bonds.map((b) => movedBond(b, (i) => i + at)));
    }
    return { atoms, bonds, attach: [], name: `${n} ${counted[1]}` };
  }
  const one = oneIon(label, false);
  return one && { ...one, attach: [], name: label };
}

/** One ion, as `ionStructure` reads its label - an element alone only where `element` (counted: one alone is read as an element is) - or null. */
function oneIon(label: string, element: boolean): GroupStructure | null {
  const m = /^(.+?)([+\-\u2212])$/.exec(label);
  if (!m) return null;
  const sign = m[2] === "+" ? "+" : "-";
  if (ELEMENTS.has(m[1])) return element ? wholeOf(`[${m[1]}${sign}]`) : null;
  if (sign === "-") {
    const anion = anionStructure(label, groupLabels(), groupStructure);
    if (anion) return anion;
  }
  // (as it is written from the atom with the charge, or to it, as an alkoxide mostly is: OMe- and MeO-, OPh- and PhO-, SPh- and PhS-)
  const byAtom = (text: string) => {
    const group = abbreviationOf(text);
    return group && !group.kind && /^\*[OS]/.test(group.smiles) ? group : null;
  };
  // (turned by its last letter alone, not as a label is turned, unit by unit: that asks for the names read here, and two that ask for each
  //  other keep every table of them in a worker that reads no label)
  const g = byAtom(m[1]) ?? (sign === "-" && /[OS]$/.test(m[1]) ? byAtom(m[1].slice(-1) + m[1].slice(0, -1)) : null);
  const first = g && /^\*([OS])/.exec(g.smiles);
  return first ? wholeOf(`[${first[1]}${sign}]${g.smiles.slice(2)}`) : null;
}

/**
 * An ion written with its charge behind it and no brackets about it - SO42-, H3O+, Cu(NH3)4 2+ - as the same ion in brackets is read
 * (./chargeWritten, ./ions), or ions side by side, each with how many there are of it (Ca2+ 2Cl-): the last way a label is read. Null of
 * any other: a formula no ion has, and a group's letters with a sign, which a metal's symbol may spell too (NiPr- is no nickel's).
 */
function ionsTyped(label: string): { s: GroupStructure; kind: "complex" | "reagent" } | null {
  const beside = ionsBeside(label);
  if (beside && beside.every(({ ion }) => wholeIon(ion))) {
    const atoms: GroupStructure["atoms"] = [];
    const bonds: GroupStructure["bonds"] = [];
    const haptic: NonNullable<GroupStructure["haptic"]> = [];
    const axes: NonNullable<GroupStructure["axes"]> = [];
    let untold = false;
    for (const { ion, before } of beside) {
      const s = wholeIon(ion)!;
      untold ||= !!s.untold;
      for (let k = 0; k < Number(before || 1); k++) {
        const at = atoms.length;
        atoms.push(...s.atoms.map((a) => movedAtom(a, (i) => i + at)));
        bonds.push(...s.bonds.map((b) => movedBond(b, (i) => i + at)));
        for (const h of s.haptic ?? []) haptic.push({ star: h.star + at, atoms: h.atoms.map((i) => i + at) });
        for (const x of s.axes ?? []) axes.push({ atoms: [x.atoms[0] + at, x.atoms[1] + at], refs: [x.refs[0] + at, x.refs[1] + at], sense: x.sense });
      }
    }
    return { s: { atoms, bonds, attach: [], ...(haptic.length ? { haptic } : {}), ...(axes.length ? { axes } : {}), ...(untold ? { untold: true as const } : {}) }, kind: "reagent" };
  }
  const said = chargeWritten(label);
  if (!said || ELEMENTS.has(said.body)) return null;
  // (hydroxide and hydrogensulfide, one atom each; typed HO-, it is kept as OH- - ./smartLabel)
  const one = said.charge === -1 && /^([OS])H$/.exec(said.body);
  if (one) return { s: { atoms: [{ el: one[1], hs: 1, charge: -1 }], bonds: [], attach: [] }, kind: "reagent" };
  const n = Math.abs(said.charge);
  const inBrackets = `${/^\[.*\]$/.test(said.body) ? said.body : `[${said.body}]`}${n > 1 ? n : ""}${said.charge > 0 ? "+" : "-"}`;
  if (inBrackets === label) return null;
  const kind = abbreviationOf(inBrackets)?.kind;
  if (!kind || kind === "ligand") return null;
  const group = kind === "complex" ? abbreviationOf(said.body) : undefined;
  if (group && !group.kind) return null;
  const s = abbreviationStructure(inBrackets);
  return s && !s.attach.length ? { s, kind } : null;
}

/** One of several ions side by side, whole: an element's own (Na+, Ca2+, O2-), or one read as a compound is (NH4+, SO42-). Null of a group's, NMe3+, and of an element's that would have an electron unpaired nobody wrote: O-, S-. */
export function wholeIon(text: string): GroupStructure | null {
  const said = chargeWritten(text);
  if (said && ELEMENTS.has(said.body)) return elementHasCharge(said.body, said.charge) && !implicitHydrogens(said.body, 0, said.charge) ? { atoms: [{ el: said.body, hs: 0, charge: said.charge }], bonds: [], attach: [] } : null;
  const kind = abbreviationOf(text)?.kind;
  const s = kind && kind !== "ligand" ? abbreviationStructure(text) : null;
  return s && !s.attach.length ? s : null;
}

/** An ion as `ionsTyped` reads it, named by its label. */
function ionNamed(label: string): Abbreviation | undefined {
  const read = ionsTyped(label);
  return read ? { label, name: label, smiles: "", kind: read.kind, ions: true } : undefined;
}

/** A whole molecule's structure from its SMILES: attached by none. */
function wholeOf(smiles: string): GroupStructure {
  return { ...smilesGroup(smiles), attach: [] };
}

/** What a label stands for as a whole molecule - a ligand on its own, a complex, a reagent - or null for a group. */
function moleculeOf(label: string): GroupStructure | null {
  // (hydroxylamine, in a salt of it: alone it is read on the drawing - ./labelOnBonds `moleculeAlone` -, on a bond as no group)
  if (label === "NH2OH" || label === "H2NOH" || label === "HONH2") return wholeOf("NO");
  const a = abbreviationOf(label);
  if (!a?.kind) return null;
  const s = abbreviationStructure(label);
  return s && { ...s, attach: [] };
}

/**
 * Atoms that carry halogens as a group, by the valence each is read at -
 * its bond out, its H and its halogens - and what the group is called after
 * it: CF3 trifluoromethyl, SiCl3 trichlorosilyl, SF5 pentafluoro-λ6-sulfanyl.
 */
const HALIDED: Record<string, Record<number, string>> = {
  C: { 4: "methyl" },
  Si: { 4: "silyl" },
  Ge: { 4: "germyl" },
  Sn: { 4: "stannyl" },
  B: { 3: "boranyl" },
  N: { 3: "amino" },
  P: { 3: "phosphanyl", 5: "λ5-phosphanyl" },
  S: { 4: "λ4-sulfanyl", 6: "λ6-sulfanyl" },
  Se: { 4: "λ4-selanyl", 6: "λ6-selanyl" },
  I: { 3: "λ3-iodanyl", 5: "λ5-iodanyl" },
};
const HALO_WORD: Record<string, string> = { F: "fluoro", Cl: "chloro", Br: "bromo", I: "iodo" };
const TIMES = ["", "", "di", "tri", "tetra", "penta", "hexa", "hepta"];

/**
 * An atom and the halogens on it, two or more - CF3, CHF2, CF2Cl, SF5,
 * SiCl3 - its H after it, then each halogen and its count; or none, where
 * the bond out, the H and the halogens make no valence the atom has (PCl3
 * and SiCl4 are molecules).
 */
function halidedGroupOf(label: string): Abbreviation | undefined {
  const m = /^([A-Z][a-z]?)(?:H(\d*))?((?:(?:F|Cl|Br|I)\d*)+)$/.exec(label);
  const parents = m && HALIDED[m[1]];
  if (!m || !parents) return undefined;
  const hs = m[2] == null ? 0 : m[2] === "" ? 1 : Number(m[2]);
  const counts = new Map<string, number>();
  for (const [, x, n] of m[3].matchAll(/(F|Cl|Br|I)(\d*)/g)) counts.set(x, (counts.get(x) ?? 0) + (n ? Number(n) : 1));
  const halogens = [...counts.values()].reduce((t, n) => t + n, 0);
  const parent = parents[1 + hs + halogens];
  if (halogens < 2 || !parent || [...counts.values()].some((n) => n >= TIMES.length)) return undefined;
  const smiles = `*[${m[1]}${hs ? `H${hs > 1 ? hs : ""}` : ""}]` + [...counts].map(([x, n]) => `(${x})`.repeat(n)).join("");
  // (the halogens' prefixes in the order of their names, multiplied)
  const prefix = [...counts]
    .sort(([a], [b]) => HALO_WORD[a].localeCompare(HALO_WORD[b]))
    .map(([x, n]) => TIMES[n] + HALO_WORD[x])
    .join("");
  return { label, smiles, name: parent.startsWith("λ") ? `${prefix}-${parent}` : prefix + parent };
}

/** An atom and as many of one group as fill its valence but its bond out - PPh2, PCy2, NBn2 - or none. */
function carriedGroupOf(label: string): Abbreviation | undefined {
  const m = /^([A-Z][a-z]?)(.+?)([2-3])$/.exec(label);
  const carrier = m && CARRIERS[m[1]];
  if (!m || !carrier || carrier.valence - 1 !== Number(m[3])) return undefined;
  const g = BY_LABEL.get(m[2]) ?? custom.get(m[2]);
  if (!g || g.kind || !g.smiles.startsWith("*") || g.label === "Cp" || CONTRACTED.includes(g)) return undefined;
  const n = Number(m[3]);
  const name = g.name.replace(/ \(.*\)$/, "");
  // (di- and tri- before a plain name, di-tert-butyl; bis() and tris() round any other)
  const times = /^[a-z]+$/.test(name)
    ? (n === 2 ? "di" : "tri") + name
    : /^(tert|sec)-(butyl|pentyl)$/.test(name)
      ? (n === 2 ? "di-" : "tri-") + name
      : `${n === 2 ? "bis" : "tris"}(${name})`;
  return {
    label: m[1] + g.label + m[3],
    smiles: `*[${m[1]}]` + `(${g.smiles.slice(1)})`.repeat(n),
    name: times + carrier.word,
  };
}

/** Atoms that take more than one bond and may carry one group besides, their other bonds the drawing's: each one's name as a diyl. */
const CARRYING: Record<string, string> = { N: "azanediyl", P: "phosphanediyl", B: "boranediyl" };
/** The alkali metals, bound to an O or an S as ions (as NaOMe's sodium is: ./condensed). */
const ALKALI: Record<string, string> = { Li: "lithium", Na: "sodium", K: "potassium", Rb: "rubidium", Cs: "caesium" };

/**
 * An atom that takes more than one bond, written with one group it
 * carries, its other bonds the drawing's - an N in a ring with its
 * protecting group (NBoc, NMOM, NTs, NMe), a P; or an O or an S with
 * an alkali metal on it, bound as an ion as NaOMe's is (ONa, OK, SLi). As
 * drawn on a bond's left (BocN, MOMN, NaO) it is read turned round, as
 * any label is. None for any other label.
 */
function carryingGroupOf(label: string): Abbreviation | undefined {
  // (an N, a P or a B and an isopropyl or a butyl written with its prefix is that, not the metal or the group its letters are too: NiPr is
  //  N(iPr), no Ni and Pr, PtBu P(tBu), as NiPr2 and PtBu2 are N(iPr)2 and P(tBu)2 - a label stands for what hangs at its place)
  const m = /^([NPB])((?:[inst]|sec|tert)-?[A-Z][a-z]+)$/.exec(label) ?? /^([A-Z][a-z]?)([A-Z].*)$/.exec(label);
  if (!m) return undefined;
  if ((m[1] === "O" || m[1] === "S") && ALKALI[m[2]]) {
    return { label, smiles: `*[${m[1]}-].[${m[2]}+]`, name: `${ALKALI[m[2]]} ${m[1] === "O" ? "oxido" : "sulfido"}`, carrying: true };
  }
  if (!CARRYING[m[1]]) return undefined;
  const g = BY_LABEL.get(m[2]) ?? custom.get(m[2]);
  // (a group's name of two letters or more: Z, of one, only in a structure, as typed - NZ is no zinc)
  if (!g || g.kind || !g.smiles.startsWith("*") || g.label === "Cp" || m[2].length < 2 || CONTRACTED.includes(g)) return undefined;
  return { label, smiles: `*${m[1]}(${g.smiles.slice(1)})`, name: `(${g.name.replace(/ \(.*\)$/, "")})${CARRYING[m[1]]}`, carrying: true };
}

/**
 * A group put together by rule, as `groupBy` puts it together, kept: a
 * complex's formula is tried part by part, and a long label's parts over
 * and over (forgotten as the user's own change).
 */
function composedGroupOf(label: string): Abbreviation | undefined {
  if (!GROUP_SEEN.has(label)) GROUP_SEEN.set(label, groupBy(label));
  return GROUP_SEEN.get(label);
}

const GROUP_SEEN = new Map<string, Abbreviation | undefined>();

/** A group put together by rule - a substituted aryl group, a group behind O, S or NH, an ester, an atom and the groups or halogens on it - or none. */
function groupBy(label: string): Abbreviation | undefined {
  const aryl = substitutedAryl(label);
  if (aryl) return { label, smiles: aryl.smiles, name: aryl.name };
  const carried = carriedGroupOf(label);
  if (carried) return carried;
  const carrying = carryingGroupOf(label);
  if (carrying) return carrying;
  const halided = halidedGroupOf(label);
  if (halided) return halided;
  const prefixed = prefixedGroupOf(label);
  if (prefixed) return prefixed;
  const turned = turnedOxo(label);
  if (turned) {
    const g = composedGroupOf(turned);
    return g && !g.carrying ? { ...g, also: [label] } : undefined;
  }
  // (last, a condensed formula: OCH3, CH2OH, COMe, SO2Me, NO - ./chain)
  const chain = chainGroup(label, GROUPS_IN_CHAINS);
  if (chain) return { label, smiles: chain, name: label };
  return undefined;
}

/** Whether a label is a group bound by one bond, for a longer label it ends (./formula `countWithin`). */
const oneBondGroup = (label: string): boolean => groupStructure(label)?.attach.length === 1;

/** The groups a condensed formula is read with (./chain): each by its name, whole - no Cp, which is only on a metal. */
const GROUPS_IN_CHAINS: GroupsAt = {
  // (a thiocyanate at a group's end is one group, with its count: PSCN2 is P(SCN)2, no P with an =S and two CN)
  at: (text, i) => (i > 0 ? /^(?:SCN|SeCN)(?=\d|\)|$)/.exec(text.slice(i))?.[0] : undefined) ?? (countWithin(text, i, oneBondGroup) ? undefined : groupLabels().find((l) => l.length > 1 && l !== "Cp" && nameAt(text, i, l))),
  smiles: (l) => {
    const smiles = (BY_LABEL.get(l) ?? custom.get(l) ?? prefixedGroupOf(l))?.smiles;
    // (one not written from its "*" is no piece of a chain: `starFirst`)
    return smiles?.startsWith("*") ? smiles : undefined;
  },
};

/**
 * A condensed formula (./chain) in which some pieces are given as SMILES, "*" first: each stands in the text as one character, the code of
 * its place in `pieces` and one more. The group, or null where it reads as none.
 */
export function chainWith(text: string, pieces: readonly string[]): string | null {
  const given = (c: string) => pieces[c.charCodeAt(0) - 1];
  const read = chainGroup(text, {
    at: (t, i) => (given(t[i]) ? t[i] : GROUPS_IN_CHAINS.at(t, i)),
    smiles: (l) => (given(l) ? `*${l}` : GROUPS_IN_CHAINS.smiles(l)),
  });
  return read && [...read].map((c) => given(c)?.slice(1) ?? c).join("");
}

/** Whether a name stands at `i` in a text: its letters, its last one no capital of an element's symbol - ClZn is Cl and Zn, no ClZ (a protecting group) and n; POMe no POM. */
function nameAt(text: string, i: number, name: string): boolean {
  if (!text.startsWith(name, i)) return false;
  const end = text.slice(i + name.length - 1, i + name.length + 1);
  return !takesTert(name, text.slice(i + name.length)) && !(/^[A-Z][a-z]$/.test(end) && (ELEMENTS.has(end) || BY_LABEL.has(end)));
}

/** The groups written the other way round on a bond's left, each by its letters there: NCO is N-C-O to the bond, a cyanate, as OCN is an isocyanate. CN so is an isocyanide, and what it is typed for as often a cyanide: read as neither. */
export const LEFT_OF_BOND: Readonly<Record<string, string>> = { NCSe: "SeCN", SeCN: "NCSe", NCO: "OCN", OCN: "NCO", NCS: "SCN", SCN: "NCS", NC: "CN" };
const GROUPS_INWARD: GroupsAt = {
  // (the N and C of H2NCH2 and H2NC(O) are an amine's and its carbon, no cyanide)
  at: (text, i) => Object.keys(LEFT_OF_BOND).find((l) => l.length > 2 && text.startsWith(l, i)) ?? (/^NC(?![H(])/.test(text.slice(i)) ? "NC" : /^(?:CN|NC)/.test(text.slice(i)) ? undefined : GROUPS_IN_CHAINS.at(text, i)),
  smiles: (l) => (LEFT_OF_BOND[l] ? (BONDED.get(LEFT_OF_BOND[l]) ?? abbreviationOf(LEFT_OF_BOND[l]))?.smiles : GROUPS_IN_CHAINS.smiles(l)),
};

/**
 * What a label is written as on a bond's left, read as the groups it may be, the likeliest first: the SMILES of each, "*" first
 * (./chain `chainsInward`). A group before the rest may itself be written as it is there - the MeO2C of MeO2CNH, the O2N of O2NCH2 -
 * where the whole reads as none otherwise; and the OOC of MeOOC is an ester's, no peroxide.
 */
export function readsInward(label: string): string[] {
  const read = /OOC(?![Ha-z])/.test(label) ? [] : chainsInward(label, GROUPS_INWARD);
  if (read.length) return read;
  const units = labelUnits(label);
  for (let k = 1; k < units.length; k++) {
    const head = units.slice(0, k).join("");
    if (head === "CN" || chainsInward(head, GROUPS_INWARD).length) continue;
    const g = abbreviationOf(writtenFromBond(reversedLabel(head)));
    const rest = g && !g.kind && g.smiles.startsWith("*") && !g.smiles.includes(".") ? chainsInward(units.slice(k).join(""), GROUPS_INWARD, g.smiles) : [];
    if (rest.length) return rest;
  }
  return [];
}

/** A label with its O's first (`turnedOxo`) as it is written from its bond - SO2Ph for O2SPh, ONO2 for O2NO -, where that is what it reads as; else the label. */
export function writtenFromBond(label: string): string {
  const turned = BY_LABEL.has(label) || custom.has(label) ? null : turnedOxo(label);
  return turned && abbreviationOf(label)?.smiles && abbreviationOf(label)?.smiles === abbreviationOf(turned)?.smiles ? turned : label;
}

/**
 * A label whose O's come first, with their count, and then the S, the P or the N they are on, as that group is written from its bond:
 * O2SPh is the sulfone SO2Ph, O3SMe and OO2SMe the sulfonate OSO2Me, O2NO the nitrate ONO2, O2PPh2 the phosphinate OP(O)Ph2. Letter by
 * letter they are PhSO2, MeSO3, MeSO2O, O2NO and Ph2PO2 turned round, as pages keep them; read as a chain, O to O to S, they would be a
 * compound nobody means. The S of a sulfone is the atom bound: O2S is no sulfinate's O. Never with an H behind the S or the P (O2SH: a
 * sulfinic acid is SO2H). Null for any other label; OSPh, with one O, is what it says, a sulfenate.
 */
function turnedOxo(label: string): string | null {
  const nitro = /^O2N([OS])$/.exec(label);
  if (nitro) return `${nitro[1]}NO2`;
  const m = /^(O2|O3|OO2)(Se?|P)(?!H(?![a-z]))(\D.*)$/.exec(label);
  if (!m || (m[2] === "P" && m[1] !== "O2")) return null;
  if (m[2] === "P") return `OP(O)${m[3]}`;
  return `${m[1] === "O2" ? "" : "O"}${m[2]}O2${m[3]}`;
}

/** A group behind O, S, NH or in an ester (`COMPOSED`) - OMe, SPh, NHBoc, CO2Me - or none. */
function prefixedGroupOf(label: string): Abbreviation | undefined {
  for (const c of COMPOSED) {
    if (!label.startsWith(c.prefix) || label.length === c.prefix.length) continue;
    const rest = label.slice(c.prefix.length);
    const g = BY_LABEL.get(rest) ?? custom.get(rest);
    // (one of the user's own is a group like any other)
    if (!g || !(c.takes(g) || custom.get(rest) === g)) continue;
    // (one that is not written from its "*" stands only by itself: `starFirst`)
    if (!g.smiles.startsWith("*")) return undefined;
    // (named by the group's own label: OTBDMS is OTBS)
    const own = c.prefix + g.label;
    return { label: own, ...(own !== label ? { also: [label] } : {}), smiles: c.smiles + g.smiles.slice(1), name: composedName(g.name, c.word) };
  }
  return undefined;
}

/**
 * How many an atom carries - its H and its groups together - where it is
 * written with the groups it carries, its other two bonds the drawing's
 * (`atomCarryingGroups`): its valence (./formula `VALENCE`) but those two -
 * an Si's or a C's two, an N's or a P's one. Only an atom that is no metal
 * and takes three bonds or more; none for any other.
 */
function carriesOf(el: string): number | null {
  const v = VALENCE[el];
  const e = TABLE.find((x) => x.symbol === el);
  if (v == null || v < 3 || !e || !notMetal.has(el)) return null;
  return v - 2;
}

const ALKYL: Record<string, string> = { CH3: "Me", CH2CH3: "Et", C2H5: "Et", CH2Ph: "Bn" };

/** A label with its alkyls written out given by their names: PO(CH3)2 is PO(Me)2, POCH3 POMe. */
export const alkylsNamed = (label: string): string =>
  label.replace(/\((CH3|CH2CH3|C2H5|CH2Ph)\)(?!\d)|(CH3|CH2CH3|C2H5|CH2Ph)(?!\d)/g, (_, held: string, bare: string) => (held ? `(${ALKYL[held]})` : ALKYL[bare]));

/**
 * An atom written with its H, if it has any, and then the groups it
 * carries, one or more, each a group Meno reads of two letters or more -
 * its other bonds the drawing's: SiHCOOH is Si with an H and a carboxy
 * group, CHCO2Me a CH with a methoxycarbonyl, NCO2Me an N with one,
 * SiMeOMe an Si with a methyl and a methoxy (the maintainer, 2026-10-18: a
 * ring's Si labelled SiHCOOH was read as nothing, and its letters then as
 * S and I). By rule, not by a list: any atom that is no metal and takes
 * three bonds or more, carrying exactly as many - its H and its groups
 * together - as its valence leaves but two bonds (`carriesOf`): an Si's or
 * a C's two, an N's or a P's one; BH2Ph and CH2CO2Me read as they did,
 * whole. None for any other label - one that reads otherwise is read so
 * first - and no part of a formula (`groupStructure`: BPh4 is an anion).
 */
function atomCarryingGroups(label: string): Abbreviation | undefined {
  // (a group's prefix after the H as well: CHiPr, CHt-Bu)
  const m = /^([A-Z][a-z]?)H(\d*)((?:[inst]|sec|tert)-?[A-Z].*)$/.exec(label) ?? /^([A-Z][a-z]?)(?:H(\d*))?([A-Z(].*)$/.exec(label);
  const carries = m ? carriesOf(m[1]) : null;
  if (!m || carries == null) return undefined;
  const hs = m[2] == null ? 0 : m[2] === "" ? 1 : Number(m[2]);
  const groupAt = (text: string): Abbreviation | undefined => {
    // (a group named - Meno's, the user's own, one behind O, S or NH: not one put together of bare elements, ICl2 - so that nicl2 is still NiCl2)
    const g = BY_LABEL.get(text) ?? custom.get(text) ?? prefixedGroupOf(text);
    // (a contracted group - CO2H, CN, NO2 - is carried as any other: SiH(COOH))
    return g && !g.kind && !g.carrying && g.smiles.startsWith("*") && g.label !== "Cp" && text.length >= 2 ? g : undefined;
  };
  // (the groups, one after another, each the longest that leaves the rest readable - three at most)
  const split = (text: string, left: number): Abbreviation[] | null => {
    if (!text) return [];
    if (left === 0) return null;
    // (one in brackets, as it is also written: SiH(COOH), Si(Me)(OMe))
    const held = /^\(([^()]+)\)/.exec(text);
    if (held) {
      const g = groupAt(held[1]);
      const rest = g ? split(text.slice(held[0].length), left - 1) : null;
      return g && rest ? [g, ...rest] : null;
    }
    for (let k = text.length; k >= 2; k--) {
      const g = groupAt(text.slice(0, k));
      if (!g) continue;
      const rest = split(text.slice(k), left - 1);
      if (rest) return [g, ...rest];
    }
    return null;
  };
  const element = TABLE.find((x) => x.symbol === m[1])!.name;
  const plain = (g: Abbreviation) => g.name.replace(/ \(.*\)$/, "");
  // (an O or an S in brackets right after a P or an As is its =O or =S: P(O)Ph; and so is one before a group in brackets, PO(Me), as in
  //  PO(OEt)2. So is one before an N, an O or an S, which nobody writes bonded to it - PONMe2 is P(=O)NMe2, POOMe P(=O)OMe - and an O
  //  between a P and an aryl, POPh, as in POPh2. Before an alkyl it is the ester's, OMe on P - POMe, POCH3, PSEt - as before what is
  //  written by one name with its O, a protecting group or an acyl - POTBS, POAc -, and as in PSPh and AsOPh)
  const onP = hs === 0 && (m[1] === "P" || m[1] === "As") && /^\(?[OS]/.test(m[3]);
  const carried = onP ? alkylsNamed(m[3]) : m[3];
  const oxo = onP ? /^(?:\(([OS])\)|([OS]))(.+)$/.exec(carried) : null;
  const on = oxo && split(oxo[3], 1)?.[0];
  const ofItsOwn = (g: Abbreviation) => !g.role && (/^\*\[?[NOS]/.test(g.smiles) || (m[1] === "P" && oxo?.[2] === "O" && g.smiles.startsWith("*c")));
  if (oxo && on && (oxo[1] || oxo[3].startsWith("(") || ofItsOwn(on))) {
    const atom = m[1] === "P" ? "P" : `[${m[1]}]`;
    return { label, smiles: `*${atom}(=${oxo[1] ?? oxo[2]})(${on.smiles.slice(1)})`, name: `${plain(on)} and ${(oxo[1] ?? oxo[2]) === "O" ? "oxo" : "thioxo"} on ${element}`, carrying: true };
  }
  const groups = split(carried, 3);
  if (!groups?.length) return undefined;
  // (exactly as many as fill its valence with two bonds of the drawing's - a ring's: BH2Ph, CH2CO2Me read as they were, whole)
  if (hs + groups.length !== carries) return undefined;
  const atom = hs ? `[${m[1]}H${hs > 1 ? hs : ""}]` : m[1].length > 1 || !"BCNP".includes(m[1]) ? `[${m[1]}]` : m[1];
  const smiles = `*${atom}` + groups.map((g) => `(${g.smiles.slice(1)})`).join("");
  // (named for what it is: the groups, and the H, on the atom - SiHCOOH, carboxy and H on silicon)
  const names = [...groups.map(plain), ...(hs ? [hs > 1 ? `${hs} H` : "H"] : [])];
  return { label, smiles, name: `${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]} on ${element}`, carrying: true };
}

const COMPOSED_SEEN = new Map<string, Abbreviation | undefined>();

/** Groups read by their whole name alone, no part of another label: ONp, an active ester's as OPfp is - Np is neptunium in any other. */
export const NAMED_WHOLE: ReadonlyMap<string, Abbreviation> = new Map([["ONp", { label: "ONp", smiles: "*Oc1ccc(cc1)[N+](=O)[O-]", name: "4-nitrophenoxy" }]]);

/**
 * The compound, or the group of it, a residue's symbol names (./residueTable), written in its very letters: Cys, cysteine, before
 * anything its letters put together would be - CyS is cyclohexylsulfanyl. After the dictionary's own labels and the user's.
 */
function residueNamed(label: string): Abbreviation | undefined {
  const r = residueRead(label);
  if (r) return { label, smiles: r.smiles, name: r.name, ...(r.side ? {} : { kind: "reagent" as const }) };
  const parts = residueParts(label);
  const ended = parts && residueEnded(parts.symbol, parts.end.smiles);
  return ended ? { label, smiles: ended.smiles, name: `${ended.name}, ${parts.end.name} on its C=O` } : undefined;
}

/** The ends of a peptide that are no labels of their own: an amide's NH2, an acid's OH. */
export const ENDS: ReadonlyMap<string, Abbreviation> = new Map([
  ["NH2", { label: "NH2", smiles: "*N", name: "amino" }],
  ["OH", { label: "OH", smiles: "*O", name: "hydroxy" }],
]);

/**
 * A residue bonded by its N with what its C=O bears written after it, as the end of a peptide is: -Phe-OMe, -Ala-NH2 - the residue's symbol
 * by the residue's own rule, and a group bonded by an O, an N or an S. Null for any other label: a line of residues (-Phe-Ala) too.
 */
function residueParts(label: string): { symbol: string; end: Abbreviation; written: string } | null {
  for (let at = label.indexOf("-", 1); at > 0; at = label.indexOf("-", at + 1)) {
    const symbol = label.slice(0, at);
    const residue = residueRead(symbol);
    if (residue?.side !== "before") continue;
    const written = label.slice(at + 1);
    const end = residue.residue.kind === "amino acid" ? (abbreviationOf(written) ?? ENDS.get(written)) : undefined;
    if (!end?.smiles || end.kind || end.carrying) return null;
    const { atoms, attach } = smilesGroup(end.smiles);
    const on = atoms[attach[0]];
    return ["O", "N", "S"].includes(on.el) && !on.charge ? { symbol, end, written } : null;
  }
  return null;
}

/** Whether a label is read as a residue's symbol, with its hyphen or without: one name, its letters and figures never set apart or turned round. */
export const readsAsResidue = (label: string): boolean => {
  const l = label.trim();
  return !BY_LABEL.has(l) && !custom.has(l) && (residueRead(l) ?? residueParts(l)) != null;
};

/**
 * The abbreviation a label is, as written (OTBS, or OTBDMS): the
 * dictionary's, the user's own, or one put together by rule. None, for any
 * other.
 */
export function abbreviationOf(label: string): Abbreviation | undefined {
  // (a full stop typed for a middle dot read as one: Na2SO4.10H2O, NaBO3.4H2O - `adductPieces`)
  const pieces = adductPieces(label.trim());
  const l = pieces.join("·");
  const listed = BY_LABEL.get(l) ?? custom.get(l);
  if (listed) return listed;
  // (one that counts more than a formula has is none: ./countsWritten)
  if (!COMPOSED_SEEN.has(l)) COMPOSED_SEEN.set(l, countPastMost(l) ? undefined : (NAMED_WHOLE.get(l) ?? residueNamed(l) ?? composedOf(l) ?? ionNamed(l)));
  return COMPOSED_SEEN.get(l);
}

// --- the user's own ------------------------------------------------------------

/**
 * An abbreviation of the user's own (Settings), as one of Meno's: a group,
 * which may stand behind O, S or NH and in an ester as Meno's own may.
 */
export type CustomAbbreviation = Abbreviation;

/** The user's own abbreviations, from now on known as Meno's own are. */
export function setCustomAbbreviations(list: readonly CustomAbbreviation[]): void {
  if (list === customList) return;
  customList = list;
  custom.clear();
  for (const a of list) {
    const own = starFirst(a);
    for (const l of [a.label, ...(a.also ?? [])]) if (!BY_LABEL.has(l) && !custom.has(l)) custom.set(l, own);
  }
  COMPOSED_SEEN.clear();
  GROUP_SEEN.clear();
  NOTHING_SEEN.clear();
  READ_SEEN.clear();
  forgetComplexReadings();
  forgetNamesHeld();
  GROUP_LABELS_SORTED = null;
  setUnits();
}

/**
 * One of the user's own with its SMILES written from its "*", as Meno's own are and as whatever puts a group behind O, S, NH, an ester
 * or a chain's letters takes it: CC[C@H](*)C is *[C@@H](CC)C. What cannot be written so whole stays as it was typed, for the label by itself.
 */
function starFirst(a: Abbreviation): Abbreviation {
  if (a.smiles.startsWith("*")) return a;
  try {
    const read = readSmiles(a.smiles);
    const star = read.atoms.findIndex((x) => x.el === "*");
    if (star < 0 || read.axes?.length || read.cumulated?.length) return a;
    const atoms = read.atoms.map(({ aromatic: _aromatic, cls: _cls, ...x }, i) => ({ ...x, hs: read.hydrogens[i] }));
    const { text, unwritten } = smilesWritten(atoms, read.bonds.map((b, i) => ({ ...b, order: read.orders[i] })), star);
    return unwritten.centres.length || unwritten.bonds.length ? a : { ...a, smiles: text };
  } catch {
    // (one a file of an earlier version holds that is no longer read: as it was)
    return a;
  }
}

/** The user's own abbreviations, as last given. */
export function customAbbreviations(): readonly CustomAbbreviation[] {
  return customList;
}

/** Whether a label, as it is written, is one of the user's own. */
export const isOwnLabel = (label: string): boolean => custom.has(label);

/** The label of the user's own that a common compound's name (./commonCompounds) spells in other capitals, and which goes before it: Menthol, of menthol. None where the name as it is written is one of theirs. */
export function ownForCompound(name: string): string | undefined {
  if (!custom.size || custom.has(name) || !isCommonCompound(name)) return undefined;
  const small = name.toLowerCase();
  return [...custom.keys()].find((l) => l.toLowerCase() === small);
}

/**
 * Why a label cannot be one of the user's own, or null if it can: it must
 * be written without spaces, and be neither an element's symbol nor a label
 * that already means something - IUPAC (GR-2.2) does not accept an
 * abbreviation written as an element or as another in common use.
 * `except` is the abbreviation being edited, which may keep its names.
 */
export function labelProblem(label: string, except?: CustomAbbreviation): string | null {
  const l = label.trim();
  if (!l) return "Give it a label.";
  if (/\s/.test(l)) return "A label has no spaces.";
  if (l.length > 24) return "A label is at most 24 characters.";
  if (/^[\d,]/.test(l) || /^[+−-]|[+−-]$/.test(l)) return "A label starts with a letter and ends without a charge.";
  return labelTaken(l, except);
}

/**
 * What a label means already, as why it cannot be given to anything else of
 * the user's own - an abbreviation (`labelProblem`), or a template by its
 * name (Workspace/utils/templates): an element's symbol, a generic one, one
 * of the user's own abbreviations but `except`, or a label the dictionary or
 * its grammar has. Null where it means nothing, and for a common compound's
 * name (./commonCompounds): menthol may be the user's own, which goes first.
 */
export function labelTaken(l: string, except?: CustomAbbreviation): string | null {
  if (ELEMENTS.has(l)) return `${l} is an element's symbol.`;
  if (GENERIC_SYMBOLS.has(l)) return `${l} already means ${GENERIC_SYMBOLS.get(l)}.`;
  const own = custom.has(l) ? customList.find((a) => [a.label, ...(a.also ?? [])].includes(l)) : undefined;
  if (own && own !== except) return `${l} is already one of yours: ${own.name || own.label}.`;
  if (!own) {
    const known = BY_LABEL.get(l) ?? NAMED_WHOLE.get(l) ?? residueNamed(l) ?? composedOf(l);
    if (known && !(known.kind === "reagent" && isCommonCompound(l))) return `${l} already means ${known.name}.`;
  }
  return null;
}

/**
 * Why a structure cannot be an abbreviation's, or null if it can: SMILES
 * Meno reads, with one "*" - where it is attached - bonded to one atom; and
 * its aromatic rings given single and double bonds as written, never by an
 * H nobody wrote (./smiles `readSmiles` refuses them).
 */
export function structureProblem(smiles: string): string | null {
  let read: SmilesRead;
  try {
    // (read as typed, spaces before and after it too, so that a place said is counted in the text the person sees)
    read = readSmiles(smiles);
  } catch (e) {
    return `The SMILES cannot be read: ${e instanceof Error ? e.message : String(e)}`;
  }
  // (a metal's arrangement is not kept with a group: refused, never dropped unsaid)
  if (read.marks.some((m) => m.class === "SP" || m.class === "OH" || m.class === "TB")) return "A group keeps no arrangement at a metal (@SP, @OH or @TB): leave the mark out.";
  const stars = read.atoms.flatMap((a, i) => (a.el === "*" ? [i] : []));
  if (stars.length !== 1) return 'Mark where it is attached with one "*".';
  if (read.atoms.length < 2) return "Give it at least one atom besides the *.";
  if (read.bonds.filter((b) => b.a1 === stars[0] || b.a2 === stars[0]).length !== 1) {
    return 'The "*" is bonded to the one atom the group is attached by.';
  }
  return null;
}

/**
 * Whether a label names its ring's substituents before the ring - 2,6-diMeBz,
 * 4-MeOC6H4 - and so is attached at its end as written: it is not read
 * outward, whichever side its bond comes in from.
 */
export function namesRingFirst(label: string): boolean {
  return substitutedAryl(label.trim()) != null;
}

/**
 * The structure an abbreviation stands for: its atoms and bonds, an
 * aromatic ring's in Kekulé form, without the "*" - and where it is
 * attached: a group by one atom, a ligand by its donors (each an atom, or
 * the star at the centre of a pi system), a complex by none.
 */
export function abbreviationStructure(label: string): GroupStructure | null {
  const a = abbreviationOf(label);
  if (!a) return null;
  if (a.ions) return ionsTyped(label.trim())!.s;
  if (a.kind === "ligand") {
    // a label bonded to a metal as drawn: neutral where it binds, as the
    // drawing is - an anionic donor, a pi system's ring, an iron bound
    // within it (dppf's), each charge left to the bonds drawn (only a
    // complex's formula balances a Cp*- against its metal); a charge apart
    // from where it binds is the ligand's own and kept, as sSPhos's
    // sulfonate O- and its Na+
    const named = namedLigand(label.trim()) ?? namedLigand(a.label)!;
    const { anionic, double, ...s } = ligandStructure(named.ligand, named.descriptor);
    const binds = new Set([...s.attach, ...(s.haptic ?? []).flatMap((h) => h.atoms), ...s.bonds.flatMap((b) => (b.endpoints?.length ? [b.a1, b.a2] : []))]);
    // (a neutral donor lends its pair: the bond to it, a coordination bond)
    const pi = new Set((s.haptic ?? []).map((h) => h.star));
    const lends = s.attach.map((at, k) => !anionic[k] && !double[k] && !pi.has(at));
    return {
      ...s,
      atoms: s.atoms.map(({ charge, ...atom }, i) => (charge && !binds.has(i) ? { ...atom, charge } : atom)),
      ...(lends.some(Boolean) ? { lends } : {}),
    };
  }
  if (a.kind === "reagent") {
    const made = madeStructure(label.trim());
    if (!made) return null;
    const { name: _name, ...s } = made;
    return s;
  }
  if (a.kind === "complex") {
    const c = complexStructure(label.trim(), groupStructure) ?? complexStructure(label.trim(), groupStructure, {}, DONOR_TEXT_METAL);
    if (!c) return null;
    const { name: _name, ...s } = c;
    return s;
  }
  return smilesGroup(a.smiles);
}

let GROUP_LABELS_SORTED: string[] | null = null;
/** The labels of the groups (and the user's own), longest first: what a simple formula is read into. */
function groupLabels(): string[] {
  GROUP_LABELS_SORTED ??= [...new Set([...BY_LABEL.keys(), ...custom.keys()])].sort((x, y) => y.length - x.length);
  return GROUP_LABELS_SORTED;
}

/** A group bound by one bond (OAc, OTf, Me) - inside a complex's formula - or null. */
function groupStructure(label: string): GroupStructure | null {
  const a = BY_LABEL.get(label) ?? custom.get(label) ?? composedGroupOf(label);
  // (an atom carrying groups, its other bonds the drawing's, is no part of a formula: BPh4 is an anion, no BPh four times)
  return a && !a.carrying ? smilesGroup(a.smiles) : null;
}

/**
 * Labels read otherwise where they are bonded than alone: NCS, bonded by one bond, the isothiocyanato group - read outward from its
 * bond, its N bonded, as NCO and NC are - and alone, N-chlorosuccinimide, the reagent.
 */
const BONDED: ReadonlyMap<string, Abbreviation> = new Map([["NCS", { label: "NCS", smiles: "*N=C=S", name: "isothiocyanato" }]]);

/**
 * The abbreviation a label is where it is bonded (`BONDED`): NCS, isothiocyanato; a residue's symbol bonded one way only, that group -
 * Glc, glucosyl; MePro, by its C=O - but Xyl, which chemists write for xylyl too: Xyl- says the sugar. None where it reads the same bonded or alone.
 */
export function bondedAbbreviationOf(label: string): Abbreviation | undefined {
  const l = label.trim();
  const residue = readsAsResidue(l) ? residueRead(l) : null;
  if (residue && !residue.side && residue.residue.symbol !== "Xyl") {
    const ways = [`-${l}`, `${l}-`].filter((w) => residueRead(w));
    if (ways.length === 1) return residueNamed(ways[0]);
  }
  return BONDED.get(l);
}

/** The structure a label stands for where it is bonded (`BONDED`; a group 2 metal's salt, ions alone, with its anions on it: MgBr2, Mg(OTf)2), or null where it reads the same bonded or alone. */
export function bondedAbbreviationStructure(label: string): GroupStructure | null {
  const a = bondedAbbreviationOf(label);
  if (a) return smilesGroup(a.smiles);
  const alone = METAL_HALIDE.test(label) ? abbreviationStructure(label) : null;
  return alone && anionsOnMetal(alone);
}
/** A metal and two halides, or the halides first: MgBr2, CaCl2, Cl2Ca; or a metal and a group twice: Mg(OTf)2. */
const METAL_HALIDE = /^\s*(?:(?:Mg|Ca|Sr|Ba)(?:(?:F|Cl|Br|I)2|(?:F|Cl|Br|I){2}|\([A-Za-z0-9-]+\)2)|(?:(?:F|Cl|Br|I)2|(?:F|Cl|Br|I){1,2})(?:Mg|Ca|Sr|Ba)(?:F|Cl|Br|I)?)\s*$/;

/**
 * A group's SMILES as its structure, the "*" taken out of it wherever it is
 * written: every atom, and every neighbour a stereocentre or a double bond's
 * cis or trans names, by its number without it - and a centre the "*" is
 * bonded to with the atom outside (`OUTSIDE`) in its place.
 */
export function smilesGroup(smiles: string): GroupStructure {
  const read = readSmiles(smiles);
  const star = read.atoms.findIndex((x) => x.el === "*");
  const orders = kekuleOrders(read.atoms, read.bonds);
  const keep = read.atoms.map((_, i) => i).filter((i) => i !== star);
  const index = new Map(keep.map((old, i) => [old, i]));
  let attach = 0;
  const bonds: Smiles["bonds"] = [];
  const around = read.atoms.map(() => [] as number[]);
  for (const b of read.bonds) {
    around[b.a1].push(b.a2);
    around[b.a2].push(b.a1);
  }
  read.bonds.forEach((b, i) => {
    if (b.a1 === star || b.a2 === star) {
      attach = index.get(b.a1 === star ? b.a2 : b.a1) ?? 0;
      return;
    }
    // (a double bond's cis or trans kept: a ref on the "*" moved to its end's other neighbour, the sense turned - or, where
    //  the end has none, -1, the atom outside it is attached to)
    let cisTrans: Smiles["bonds"][number]["cisTrans"];
    if (b.cisTrans) {
      let cis = b.cisTrans.cis;
      const refs = b.cisTrans.refs.map((r, k) => {
        if (r !== star) return index.get(r)!;
        const end = k === 0 ? b.a1 : b.a2;
        const other = around[end].find((n) => n !== star && n !== (k === 0 ? b.a2 : b.a1));
        if (other == null) return -1;
        cis = !cis;
        return index.get(other)!;
      });
      cisTrans = { refs: [refs[0], refs[1]], cis };
    }
    // (a lent bond kept: a coordination bond, lent by its a1)
    bonds.push({ a1: index.get(b.a1)!, a2: index.get(b.a2)!, order: orders[i], ...(b.coordination ? { coordination: true as const } : {}), ...(b.quadruple ? { quadruple: true as const } : {}), ...(cisTrans ? { cisTrans } : {}) });
  });
  return {
    atoms: keep.map((i) => {
      const { aromatic: _aromatic, cls: _cls, ...atom } = read.atoms[i];
      return movedAtom(atom, (n) => (n === star ? OUTSIDE : index.get(n)));
    }),
    bonds,
    attach: [attach],
  };
}

// --- writing a label ---------------------------------------------------------

const ELEMENTS = new Set(TABLE.map((e) => e.symbol));
/**
 * The symbols for a kind of group rather than a group, and what each stands
 * for (the maintainer, 2026-10-13): names, as TBS is - read whole, so never
 * turned round on a bond's left (OPG is PGO there, not GPO), written so
 * however typed (pg is PG), and no label of the user's own - but holding no
 * structure.
 */
export const GENERIC_SYMBOLS: ReadonlyMap<string, string> = new Map([
  ["PG", "a protecting group"],
  ["LG", "a leaving group"],
  ["EWG", "an electron-withdrawing group"],
  ["EDG", "an electron-donating group"],
  ["Nu", "a nucleophile"],
  ["E", "an electrophile"],
  ["Hal", "a halogen"],
  ["Het", "a heteroatom"],
]);
/**
 * The names of a point of variability, as a drawing writes one (Brecher 2008, GR-9.1 and GR-9.2 with Table GR-9.1): a number set after one is part
 * of the name - X1 and X2 are two variables, as R1 and R2 are - never an atom's number. R (with its primes), X, Z and G are GR-9.1's, Alk, Alkyl,
 * Ar, Aryl, E, EWG, M, Nu and Q Table GR-9.1's; PG, LG, EDG, Hal and Het are Meno's own class symbols; Y, A, L and HetAr are a judgement (common
 * use: no text read names them). The figure reader asks of a label only its LAST capital with its small letters (the Ar of OAr, the G of EWG, the Ar
 * of HetAr), so the compound names - EWG, EDG, PG, LG, HetAr - are listed for the record: it is their last capital that decides. B and P are left out: they stay elements (a nucleobase B1, a protecting group P1 are read as boron and
 * phosphorus - a stated limit).
 */
export const VARIABLE_NAMES: ReadonlySet<string> = new Set(["R", "X", "Y", "Z", "G", "A", "L", "M", "Q", "E", "Ar", "Aryl", "Alk", "Alkyl", "Nu", "EWG", "EDG", "PG", "LG", "Hal", "Het", "HetAr"]);

/**
 * What a label is read into: the groups the abbreviations name, longest
 * first - and "pin", for pinacolato - before element symbols.
 */
let UNITS: string[] = [];
/** The units by their first letter, each letter's longest first: what a label is read into at a letter, looked up by it. */
let UNITS_AT = new Map<string, string[]>();
/** The units labels are read into: the groups', the user's own among them, and the symbols for a kind of group. */
function setUnits(): void {
  UNITS = [...new Set([...[...GROUPS, ...custom.values()].flatMap((g) => [g.label, ...(g.also ?? [])]), ...LIGAND_UNITS, ...REAGENT_UNITS, ...GENERIC_SYMBOLS.keys(), "pin", "Phth"])]
    // (Bpin is B and pin, and so on the left pinB; a capital alone - E - is a
    // unit as it is, and here would come before Eu)
    .filter((u) => u.length > 1 && u !== "Bpin")
    .sort((x, y) => y.length - x.length);
  UNITS_AT = new Map();
  for (const u of UNITS) {
    const at = UNITS_AT.get(u[0]);
    if (at) at.push(u);
    else UNITS_AT.set(u[0], [u]);
  }
  UNITS_READ.clear();
  WHOLE_READ.clear();
  NAME_ATOMS.clear();
}

/**
 * Whether a label reads as nothing - no element, no group, ligand, reagent or complex Meno knows (the dictionary, the label
 * grammar, the user's own), no Rgroup, no symbol for a kind of group or a point of variability: words, kept as typed and drawn
 * in the order typed (docs/EDITOR-2D.md, *Labels read as they are meant*, rule 5).
 */
export function readsAsNothing(label: string): boolean {
  const seen = NOTHING_SEEN.get(label);
  if (seen != null) return seen;
  const nothing =
    !TABLE.some((e) => e.symbol === label) &&
    label !== "R#" &&
    !/^R\^?\d+(?:,\d+)*$/.test(label) &&
    !GENERIC_SYMBOLS.has(label) &&
    !VARIABLE_NAMES.has(label) &&
    // (a metal with its ligands not stated - LnPd, MgX - is the metal: ./ligandsNotStated)
    !metalNotStated(label) &&
    // (a name the dictionary does not have reads as nothing at once; one it has is asked for its structure)
    (abbreviationOf(label) == null || abbreviationStructure(label) == null);
  NOTHING_SEEN.set(label, nothing);
  return nothing;
}
/** What `readsAsNothing` has answered, by label: asked again as a drawing is laid out, and forgotten as the user's own change. */
const NOTHING_SEEN = new Map<string, boolean>();

/** The names labels are read into - the groups', the user's own among them, ligands', reagents' and the symbols for a kind of group - as they are written. */
export function labelUnitNames(): readonly string[] {
  return UNITS;
}

/** One letter as a reader sees it: both halves of a letter of two code units, its accents and selectors with it, and the parts of a flag or of an emoji joined of several. */
const WHOLE_LETTER = "(?:\\p{Regional_Indicator}{2}|[^])(?:[\\p{M}\\p{Emoji_Modifier}]|\\u200D[^])*";
const WHOLE_LETTERS = new RegExp(WHOLE_LETTER, "gu");
const LETTER_AT = new RegExp(WHOLE_LETTER, "uy");

/** `text` letter by letter, none cut in two. */
export function wholeLetters(text: string): string[] {
  return text.match(WHOLE_LETTERS) ?? [];
}

/** The letter of `text` that begins at `i`. */
function letterAt(text: string, i: number): string {
  // (as nearly all are: one code unit, with nothing after it that could be a part of it)
  if (text[i] < "\uD800" && !(text[i + 1] >= "\u0300")) return text[i];
  LETTER_AT.lastIndex = i;
  return LETTER_AT.exec(text)![0];
}

/**
 * The unit a label's letters at `i` make, where no group's name begins: a
 * capital and the small letters after it - an element, Cl, or a word that
 * names nothing Meno knows, Nu, Hal, Het, read whole (letter by letter, Nu
 * was written uN on a bond's left) - up to a group's name (Bpin is B and
 * pin) or a prefix (Ot-Bu), past an element's own two letters; any other
 * letter on its own, whole.
 */
function letters(text: string, i: number): string {
  const one = letterAt(text, i);
  if (one.length > 1 || !/[A-Z]/.test(one)) return one;
  // (an element's two letters first: SnBu3 is Sn and Bu3, not S and nBu3)
  let j = ELEMENTS.has(text.slice(i, i + 2)) && /[a-z]/.test(text[i + 1] ?? "") ? i + 2 : i + 1;
  const prefix = (k: number) => text[k + 1] === "-" && /[A-Za-z(]/.test(text[k + 2] ?? "");
  while (/[a-z]/.test(text[j] ?? "") && !prefix(j) && !UNITS.some((u) => text.startsWith(u, j))) j++;
  return text.slice(i, j);
}

/** A parenthesis at `i` and what it holds. */
function bracketed(text: string, i: number): string {
  let depth = 0;
  let j = i;
  for (; j < text.length; j++) {
    if (text[j] === "(") depth++;
    if (text[j] === ")" && --depth === 0) break;
  }
  return text.slice(i, j + 1);
}

/** The names that may stand at `i`, longest first - a symbol for a kind of group only where its word ends: NHallyl is NH and allyl, PGe P and Ge. */
const namesAt = (text: string, i: number): string[] =>
  (UNITS_AT.get(text[i]) ?? []).filter((u) => nameAt(text, i, u) && !(GENERIC_SYMBOLS.has(u) && /[a-z]/.test(text[i + u.length] ?? "")));

/** `unit`, which begins at `i`, with its count - after a letter or a bracket, not a ring's position (2,6-). */
const counted = (text: string, i: number, unit: string): string => unit + (/[A-Za-z)\]*]$/.test(unit) ? (/^\d+/.exec(text.slice(i + unit.length))?.[0] ?? "") : "");

/**
 * A label's units, as a chemist reads it: each element or group with its
 * count - CO2Me is C, O2, Me - parentheses with what they hold, a word
 * Meno does not know whole, and any other character on its own. Each the
 * longest name that stands there - but in a label Meno reads as a group,
 * never one whose atoms are not the group's: the NHS of NHSO2Me is an N, an
 * H and an S, no N-hydroxysuccinimide (`unitsRead`). `whole`, a molecule
 * read whole is split by its atoms too: Pt-Bu3 as P and t-Bu3.
 */
export function labelUnits(text: string, whole = false): string[] {
  const out = longestUnits(text);
  // (a name alone is its own unit; else a list of its own each time: a caller turns it round in place)
  return out.length < 2 && !/\d$/.test(text) ? out : [...(unitsRead(text, out, whole) ?? out)];
}

/** A label split by its letters alone, each unit the longest name that stands there: NiPr2 is Ni and Pr2, as an eye may take it. */
export function longestUnits(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    const unit = counted(text, i, text[i] === "(" ? bracketed(text, i) : (namesAt(text, i)[0] ?? letters(text, i)));
    i += unit.length;
    out.push(unit);
  }
  return out;
}

/** How many of each element, but H, something holds. */
type Atoms = ReadonlyMap<string, number>;
const sumOf = (all: readonly Atoms[]): Atoms => {
  const sum = new Map<string, number>();
  for (const atoms of all) for (const [el, n] of atoms) sum.set(el, (sum.get(el) ?? 0) + n);
  return sum;
};
const atomsIn = (s: GroupStructure): Atoms => sumOf(s.atoms.filter((a) => a.el !== "H" && a.el !== "*").map((a) => new Map([[a.el, 1]])));
const alike = (a: Atoms, b: Atoms) => a.size === b.size && [...a].every(([el, n]) => b.get(el) === n);

/** The names bonded at two atoms, read within a label alone (Bpin, NPhth). */
const HELD_AT_TWO: ReadonlyMap<string, string> = new Map([
  ["pin", "*OC(C)(C)C(C)(C)O"],
  ["Phth", "*C(=O)c1ccccc1C=O"],
]);

/** Whether Meno reads `text` as a group: no reagent, ligand or complex, and not nothing. */
const isGroup = (text: string): boolean => {
  const a = abbreviationOf(text);
  return a != null && !a.kind;
};

/** Whether `unit` is an element's symbol, or deuterium's. */
const isAtom = (unit: string) => ELEMENTS.has(unit) || unit === "D";

/** The atoms of a unit without its count: a name's, an element's, a parenthesis's; none of a hyphen; null of anything else. */
function atomsOf(unit: string): Atoms | null {
  if (unit === "-") return new Map();
  if (!NAME_ATOMS.has(unit)) NAME_ATOMS.set(unit, read());
  return NAME_ATOMS.get(unit)!;
  function read(): Atoms | null {
    const two = HELD_AT_TWO.get(unit);
    const s = two ? smilesGroup(two) : abbreviationStructure(unit);
    if (s) return atomsIn(s);
    if (isAtom(unit)) return /^[HD]$/.test(unit) ? new Map() : new Map([[unit, 1]]);
    return unit[0] === "(" ? atomsOfAll(labelUnits(unit.slice(1, -1))) : null;
  }
}
/** The atoms of units, each with its count; null where one of them has none to say. */
function atomsOfAll(units: readonly string[]): Atoms | null {
  const each = units.map((u) => {
    // (a name's own digits kept: C6F5)
    const whole = /\d$/.test(u) && UNITS.includes(u) ? atomsOf(u) : null;
    const [, name, n] = /^(.*?)(\d*)$/.exec(u)!;
    const one = whole ?? atomsOf(name);
    return one && (whole || !n ? one : new Map([...one].map(([el, k]) => [el, k * Number(n)])));
  });
  return each.every((x) => x != null) ? sumOf(each) : null;
}

/**
 * The units of a label Meno reads as a group, where `longest` - each the
 * longest name that stands there - are not its atoms: the first split, the
 * longest name tried first at each place, then the shorter ones, then an
 * element, whose units' atoms are the group's. NHSO2CF3 is N, H, S, O2, C,
 * F3, no NHS; COsBu is C, O, sBu, no osmium. Null for any other label, and
 * where there is no such split (SCN3, read as three CN on an S). `whole`,
 * of anything Meno reads, not of a group alone.
 */
function unitsRead(text: string, longest: readonly string[], whole: boolean): string[] | null {
  const seen = whole ? WHOLE_READ : UNITS_READ;
  if (!seen.has(text)) seen.set(text, read());
  return seen.get(text)!;
  function read(): string[] | null {
    // (an acid's ion, its sign written or not, is split as its acid: NHSO3- as NHSO3H)
    const signed = /^(.+O\d?)([+\u2212-])$/.exec(text);
    if (signed) {
      const bare = unitsRead(signed[1], longestUnits(signed[1]), whole);
      return bare && [...bare, signed[2]];
    }
    const read = whole || isGroup(text) ? text : /O\d?$/.test(text) && isGroup(`${text}H`) ? `${text}H` : null;
    const s = read && abbreviationStructure(read);
    if (!s) return null;
    // (the 2 of NH2-ClTrt is where the group on the N has its chlorine, no count: the N has its bond, one H and the group. The atoms do
    //  not tell the two apart, an H being none of them)
    const placed = /^(.*NH)(\d-.+)$/.exec(text);
    if (placed && namesAt(placed[2], 0).some((name) => /^\d-/.test(name))) return [...labelUnits(placed[1]), ...labelUnits(placed[2])];
    const holds = atomsIn(s);
    const has = atomsOfAll(longest);
    if (has && alike(has, holds)) return null;
    // (a place reached again with the same atoms left is not tried again)
    const tried = new Set<string>();
    const from = (i: number, left: Atoms): string[] | null => {
      if (i === text.length) return [...left.values()].every((n) => n === 0) ? [] : null;
      const key = `${i} ${[...left].join(" ")}`;
      if (tried.has(key)) return null;
      tried.add(key);
      const names = text[i] === "(" ? [bracketed(text, i)] : [...namesAt(text, i), ...[2, 1].map((n) => text.slice(i, i + n)).filter((el) => isAtom(el) || el === "-")];
      const here = names.map((name) => counted(text, i, name));
      // (tried last, a count without its last digit, that one a ring's position: NH2-Naph is N, H and 2-Naph)
      const short = here.filter((u, k) => u !== names[k]).map((u) => u.slice(0, -1));
      for (const unit of [...here, ...short]) {
        const atoms = atomsOfAll([unit]);
        if (!atoms || [...atoms].some(([el, n]) => (left.get(el) ?? 0) < n)) continue;
        const rest = from(i + unit.length, new Map([...left].map(([el, n]) => [el, n - (atoms.get(el) ?? 0)])));
        if (rest) return [unit, ...rest];
      }
      return null;
    };
    return from(0, holds);
  }
}
/** What `unitsRead`, of a group and of anything read, and `atomsOf` have answered (forgotten as the user's own change: `setUnits`). */
const UNITS_READ = new Map<string, string[] | null>();
const WHOLE_READ = new Map<string, string[] | null>();
const NAME_ATOMS = new Map<string, Atoms | null>();
setUnits();

/**
 * A label as written when its bond comes in from the right: read outward
 * from the bond, each unit keeping its count (IUPAC GR-2.3.3, GR-2.1.6) - OTBS as TBSO,
 * CO2Me as MeO2C, NHBoc as BocHN - and what parentheses hold the same way.
 */
export function reversedLabel(text: string): string {
  return labelUnits(text)
    .reverse()
    .map((u) => {
      const m = /^\((.*)\)(\d*)$/.exec(u);
      return m ? `(${reversedLabel(m[1])})${m[2]}` : u;
    })
    .join("");
}

/**
 * A label's units as written when its bond comes in from the right: its
 * own units turned round (`reversedLabel`'s, not read again from the
 * turned text, where SCN's N, C, S would be NCS, one name) - and a label
 * of element symbols alone that is one name read otherwise bonded
 * (`BONDED`: NCS, the isothiocyanato group) or whose units split a symbol
 * (an NCS and an e; where Meno reads no group, an iPr too: NHSiPr2) turned
 * symbol by symbol: NCS as S, C, N, so that the symbol bonded stands at
 * the bond (IUPAC GR-2.1.6).
 */
export function reversedUnits(text: string): string[] {
  const units = labelUnits(text);
  const symbols = text.match(/[A-Z][a-z]?\d*/g);
  const bySymbol =
    symbols != null &&
    symbols.join("") === text &&
    symbols.length > 1 &&
    symbols.every((u) => ELEMENTS.has(u.replace(/\d+$/, ""))) &&
    (BONDED.has(text) || units.some((u) => /^[a-z]/.test(u) && !(UNITS.includes(u.replace(/\d+$/, "")) && isGroup(text))));
  if (bySymbol) return symbols.reverse();
  // (a prefix never turned away from its group: P(o-Tol)3 is (o-Tol)3P)
  return turnedUnits(units);
}

/**
 * The units a label is drawn in: those it is read in. A label the reader
 * reads as one atom with its H and the groups on it - a group or a ligand
 * attached by that atom - is that atom, its H and each group with its
 * count: PtBu3 (read as tri-tert-butylphosphine) is P and tBu3, NiPr2 N and
 * iPr2, NHs-Bu N, H and s-Bu - so that turned round at a left end it is
 * tBu3P, iPr2N, s-BuHN, never Bu3Pt. Typed with that atom last - Ph3P,
 * tBu3P, as written on a bond's left - the typed order is the left end's,
 * and turned round it is the right end's: PPh3, PtBu3. `turned` gives the
 * units with the atom last, what parentheses hold turned as
 * `turnedLabel` turns it; else with the atom first. Null for any other
 * label - a metal with its ligands, a formula, a reagent, words - drawn in
 * its `labelUnits`.
 */
export function readUnits(text: string, turned = false): string[] | null {
  if (!READ_SEEN.has(text)) READ_SEEN.set(text, atomAndGroupUnits(text));
  const read = READ_SEEN.get(text);
  if (!read) return null;
  return turned === read.atomLast ? read.units : turnedUnits(read.units);
}
/** What `readUnits` has answered, by label (forgotten as the user's own change). */
const READ_SEEN = new Map<string, { units: string[]; atomLast: boolean } | null>();

/** Units in the other order, what parentheses hold turned as `turnedLabel` turns it, a prefix kept before its group. */
const turnedUnits = (units: readonly string[]) =>
  withPrefixes(units)
    .reverse()
    .flat()
    .map((u) => {
      const m = /^\((.*)\)(\d*)$/.exec(u);
      return m ? `(${turnedLabel(m[1])})${m[2]}` : u;
    });

/** Units as blocks, an italic prefix and its hyphen with the group it belongs to: o, -, Tol as one. */
function withPrefixes(units: readonly string[]): string[][] {
  const out: string[][] = [];
  for (let k = 0; k < units.length; k++) {
    const next = units[k + 1] ?? "";
    if (ITALIC_PREFIX.test(units[k]) && next === "-" && /^[A-Za-z(]/.test(units[k + 2] ?? "")) {
      out.push(units.slice(k, k + 3));
      k += 2;
    } else if (ITALIC_PREFIX.test(units[k]) && /^-[A-Za-z(]/.test(next)) {
      out.push(units.slice(k, k + 2));
      k += 1;
    } else out.push([units[k]]);
  }
  return out;
}

/**
 * A label as drawn where its bond comes in from the right: as
 * `reversedLabel` turns it, but a prefix is never turned away from its
 * group - P(o-Tol)3 is (o-Tol)3P, never (Tol-o)3P.
 */
export function turnedLabel(text: string): string {
  // (a prefixed name, as parentheses hold it - o-Tol, o-tol - one word)
  if (/^(?:sec|tert|[nistomp])-[A-Za-z]+$/.test(text)) return text;
  return withPrefixes(labelUnits(text))
    .reverse()
    .map((block) =>
      block
        .map((u) => {
          const m = /^\((.*)\)(\d*)$/.exec(u);
          return m ? `(${turnedLabel(m[1])})${m[2]}` : u;
        })
        .join(""),
    )
    .join("");
}

/** The heavy atoms of a structure. */
const heavyAtoms = (s: GroupStructure) => s.atoms.filter((x) => x.el !== "H").length;

/**
 * A label read as one atom with its H and groups, split as it is read, in
 * the order typed: the atom the reader attaches it by, first in the label
 * (`atomLast` false) or last (true, the H then before it), an H and its
 * count, the groups, each one the reader reads, with its count - their
 * atoms with the atom's exactly the reader's. Null for any other.
 */
function atomAndGroupUnits(text: string): { units: string[]; atomLast: boolean } | null {
  const a = abbreviationOf(text);
  if (!a || (a.kind && a.kind !== "ligand")) return null;
  const s = abbreviationStructure(text);
  if (!s || s.attach.length !== 1 || s.haptic?.length) return null;
  const el = s.atoms[s.attach[0]]?.el;
  if (!el) return null;
  const groupOf = (unit: string): GroupStructure | null => {
    const g = abbreviationOf(unit);
    const gs = g && !g.kind && !g.carrying ? abbreviationStructure(unit) : null;
    return gs && gs.attach.length === 1 ? gs : null;
  };
  // the groups, each read with its count, their atoms and the atom's the reader's - or null (what parentheses hold written as on
  // a bond's left where the atom is typed last: (MeO)3P, (PhO)3P)
  const groupsOf = (rest: string, atomLast = false): string[] | null => {
    const groups = labelUnits(rest);
    let heavy = 1;
    for (const unit of groups) {
      // (a group with its count, or in parentheses with it: tBu3, (t-Bu)3 - a name's own digits kept, C6F5)
      const m = /^(?:\((.+)\)|(.*?\D))(\d*)$/.exec(unit);
      // (a group in parentheses read with its prefix, read alone or not: (o-Tol)3)
      const prefixed = (held: string) => {
        const p = /^(?:sec|tert|[nistomp])-([A-Z].*)$/.exec(held);
        return p ? groupOf(p[1]) : null;
      };
      const named = (held: string) => groupOf(held) ?? prefixed(held) ?? (atomLast ? groupOf(reversedLabel(held)) : null);
      const [g, n] = groupOf(unit) ? [groupOf(unit), 1] : m ? [m[1] !== undefined ? named(m[1]) : groupOf(m[2]), m[3] ? Number(m[3]) : 1] : [null, 0];
      if (!g) return null;
      heavy += heavyAtoms(g) * n;
    }
    return heavy === heavyAtoms(s) ? groups : null;
  };
  if (text.startsWith(el)) {
    const after = text.slice(el.length);
    const hs = /^H\d*/.exec(after)?.[0];
    // (the H read with the atom, or no H at all: NHex is N and Hex)
    for (const h of [undefined, hs]) {
      if (h === undefined && hs !== undefined && hs.length === after.length) continue;
      const rest = after.slice(h?.length ?? 0);
      const groups = rest ? groupsOf(rest) : null;
      if (groups) return { units: [el, ...(h ? [h] : []), ...groups], atomLast: false };
    }
  }
  // (typed with the atom last, as on a bond's left: Ph3P, tBu3P, and an H before it, tBuHN - not where its element is the first
  // too: NMeCN is bonded at its first N, not at the cyanide's)
  if (text.endsWith(el) && text.length > el.length) {
    const before = text.slice(0, -el.length);
    const firstToo = labelUnits(text)[0] === el;
    const hs = /H\d*$/.exec(before)?.[0];
    for (const h of firstToo ? [] : [undefined, hs]) {
      if (h === undefined && hs !== undefined && hs.length === before.length) continue;
      const rest = before.slice(0, before.length - (h?.length ?? 0));
      const groups = rest ? groupsOf(rest, true) : null;
      if (groups) return { units: [...groups, ...(h ? [h] : []), el], atomLast: true };
    }
    // (or a formula before it, unit by unit: a group the reader reads, or an atom with its count and the H after it - MeCN is Me,
    // C, N; CH3CN CH3, C, N - so that turned round it is NCMe, NCCH3)
    const formula = formulaUnits(before);
    if (formula && labelUnits(text).slice(-1)[0] === el) {
      let heavy = 1;
      for (const u of formula) {
        const atom = /^([A-Z][a-z]?)(\d*)(?:H\d*)?$/.exec(u);
        const g = groupOf(u);
        if (g) heavy += heavyAtoms(g);
        else if (atom && ELEMENTS.has(atom[1]) && atom[1] !== "H") heavy += atom[2] ? Number(atom[2]) : 1;
        else return null;
      }
      // (the same both ways, either atom may stand at the bond: OCHO)
      const units = [...formula, el];
      if (heavy === heavyAtoms(s) && (!firstToo || units.join(" ") === [...units].reverse().join(" "))) return { units, atomLast: true };
    }
  }
  return null;
}

/** A formula's units, each H and its count with the atom before it: CH3C as CH3, C. Null where an H stands first. */
function formulaUnits(text: string): string[] | null {
  const out: string[] = [];
  for (const u of labelUnits(text)) {
    if (/^H\d*$/.test(u)) {
      if (!out.length) return null;
      out[out.length - 1] += u;
    } else out.push(u);
  }
  return out.length ? out : null;
}

/**
 * The prefixes set in italics, as IUPAC's Table II sets them and names have
 * them: n-, s-, t-, sec-, tert- and i- before a hyphen (t-Bu, but iPr
 * upright, as isopropyl is), and o-, m-, p- (p-Ts, p-MeOPh).
 */
const ITALIC_PREFIX = /^(sec|tert|[nistomp])$/;

/** A stereodescriptor before a label, whose R and S are set in italics: (S,S)-DPEN, (1S)-CSA. */
const DESCRIPTOR_UNIT = /^\((\d*[RS](?:,\d*[RS])*)\)$/;

/**
 * Which of a label's units are such a prefix, or a stereodescriptor: on
 * its own, before a hyphen.
 */
export function italicUnits(units: readonly string[]): boolean[] {
  return units.map((u, k) => (ITALIC_PREFIX.test(u) || DESCRIPTOR_UNIT.test(u)) && (units[k + 1] ?? "").startsWith("-"));
}

/**
 * A label's runs for the drawing: the counts after an element, a group or a
 * parenthesis set as subscripts (CO2Me, CH(CH3)2), a prefix such as the t
 * of t-Bu and a stereodescriptor's R and S in italics, and a charge at its
 * end raised with the figure that goes with it (NMe3+: the 3 is the methyls'
 * count; Fe3+, SO42-, [Ru(bpy)3]2+: the charge's - ./chargeWritten). Ions side
 * by side (Ca2+ 2Cl-) are each set so. Split into its units by `split`, what a
 * parenthesis holds set by `held`.
 */
export function labelRuns(text: string, split: (text: string) => string[] = labelUnits, held: (text: string) => TextRun[] = labelRuns): TextRun[] {
  // (a residue's symbol is one word: Neu5Ac's 5 no count, the hyphen of Cys- no charge
  //  - and what is written at its end a label of its own: -Ala-NH2's 2 a count)
  if (readsAsResidue(text)) {
    const [l, end] = [text.trim(), residueParts(text.trim())?.written];
    return end ? [{ text: l.slice(0, -end.length) }, ...labelRuns(end)] : [{ text: l }];
  }
  const ion = chargedBrackets(text);
  if (ion) return [...labelRuns(ion.body, split, held), { text: chargeText(ion.charge), sup: true }];
  const beside = ionsSpaced(text);
  if (beside)
    return beside.flatMap(({ ion: one, before }, k) => {
      const [first, ...rest] = labelRuns(one, split, held);
      return [...(k ? [{ text: " " }] : []), { ...first, text: before + first.text }, ...rest];
    });
  const body = chargeWritten(text)?.body ?? /^(.+)[+\u2212-]$/.exec(text)?.[1] ?? text;
  const units = split(body);
  return [...unitRuns(units, italicUnits(units), held), ...(body === text ? [] : raisedCharge(text.slice(body.length)))];
}

/** What says a label's charge, as typed behind its formula - `-`, `2-`, ` 2-`, `(2-)`, `^2-` -, raised, a minus as the minus sign. A sign alone behind a space leaves that space on the line. */
export function raisedCharge(written: string): TextRun[] {
  const text = written.replace("^", "").replace(/-/g, "\u2212");
  return /^\s.$/.test(text) ? [{ text: " " }, { text: text.slice(1), sup: true }] : [{ text, sup: true }];
}

/** Whether the sign that ends a label is a charge of one: BF4-, NMe3+, [Cu(MeCN)4]+ - not SO4 2-, SO42-, Fe3+, [SiF6]2-, SO4^2- or SO4--. */
export function chargeOfOne(text: string): boolean {
  return Math.abs((chargedBrackets(text) ?? chargeWritten(text))?.charge ?? 0) === 1;
}

/** Another charge written in a label before its last sign, on its line and in no parentheses: a plus or a minus sign, or a hyphen after a count (CO2-Na+). */
const signWithin = (text: string) => /[+\u2212]|[\p{L})\]]\d+-/u.test(text.slice(0, -1).replace(/\([^()]*\)/g, "()"));

/**
 * A label's `runs` as they are drawn where the style circles charges: the sign that ends `text`, a charge of one, a mark in its circle as an
 * atom's is (./layout2d `TextRun`); any other raised as it was. Of ions side by side (NMe3+ Cl-) each sign of one is. Plain where another
 * charge is written on the label's line with nothing between them, one that is no charge to Meno (CO2-Na+): the two one way.
 */
export function chargeCircled(runs: TextRun[], text: string): TextRun[] {
  const ofOne = (r: TextRun) => !!r.sup && !r.part && /^[+\u2212]$/.test(r.text);
  if (ionsSpaced(text)) return runs.map((r) => (ofOne(r) ? { text: r.text, mark: "charge" } : r));
  const k = runs.findIndex(ofOne);
  if (k < 0 || !chargeOfOne(text) || signWithin(text)) return runs;
  return runs.map((r, i) => (i === k ? { text: r.text, mark: "charge" } : r));
}

/** `labelRuns` as a drawing whose style circles charges has them (`chargeCircled`), a charge in the label's parentheses too: CH(NH3+)CO2-. */
export const circledRuns = (text: string): TextRun[] => chargeCircled(labelRuns(text, labelUnits, circledRuns), text);

const REAGENT_NAMES = new Set(REAGENT_UNITS);
const LIGAND_NAMES = new Set(LIGAND_UNITS);

/** The runs `units` are set in, those `italic` marks in italics, what a parenthesis holds as `held` sets it. */
export function unitRuns(units: readonly string[], italic: readonly boolean[] = [], held: (text: string) => TextRun[] = labelRuns): TextRun[] {
  const runs: TextRun[] = [];
  const push = (t: string, sub = false, it = false) => {
    const last = runs[runs.length - 1];
    if (last && !!last.sub === sub && !!last.italic === it && !last.sup && !last.mark) last.text += t;
    else runs.push({ text: t, ...(sub ? { sub: true } : {}), ...(it ? { italic: true } : {}) });
  };
  units.forEach((unit, k) => {
    // a stereodescriptor: its R and S in italics, its locants and commas not
    const descriptor = italic[k] ? DESCRIPTOR_UNIT.exec(unit) : null;
    if (descriptor) {
      push("(");
      for (const ch of descriptor[1]) push(ch, false, ch === "R" || ch === "S");
      push(")");
      return;
    }
    if (italic[k]) return push(unit, false, true);
    const group = /^\((.*)\)(\d*)$/.exec(unit);
    if (group) {
      push("(");
      for (const r of held(group[1])) {
        if (r.mark) runs.push(r);
        else push(r.text, !!r.sub, !!r.italic);
      }
      push(")");
      if (group[2]) push(group[2], true);
      return;
    }
    // a group's own prefix, or a reagent's: the t of t-Bu, the p of p-Ts, the m of m-CPBA
    const prefixed = /^(sec|tert|[nistomp])(-.+)$/.exec(unit);
    // a reagent's name: its digits are no counts (T3P, XPhos Pd G3), but for a deuterated solvent's last
    if (REAGENT_NAMES.has(unit) && !HEAVY_SOLVENT.test(unit)) {
      if (prefixed) push(prefixed[1], false, true);
      return push(prefixed ? prefixed[2] : unit);
    }
    if (prefixed) {
      push(prefixed[1], false, true);
      unit = prefixed[2];
    }
    for (const part of LIGAND_NAMES.has(unit.replace(/\d+$/, "")) ? ligandApart(unit) : apartAtCounts(unit)) {
      const m = /^(.*?)(\d+)$/.exec(part);
      // (a count after something, not a label that is a number)
      if (m && m[1]) {
        push(m[1]);
        push(m[2], true);
      } else push(part);
    }
  });
  return runs;
}

/** A deuterated solvent by its short name: DMSO-d6. */
const HEAVY_SOLVENT = /^(.+)(-)(d\d+)$/;

/**
 * A unit split at its counts where it is a group's name that is itself a formula - C6H5, C6F5, C5Me5 -, so that each of them is set low
 * as those of C6H4 are, and a deuterated solvent's before its hyphen - DMSO-d6 - as toluene-d8 is, which is no unit; any other, a name
 * that holds a digit and is no formula (T3P) with them, is whole.
 */
export function apartAtCounts(unit: string): string[] {
  const heavy = HEAVY_SOLVENT.exec(unit);
  if (heavy) return heavy.slice(1);
  if (!/\d\D/.test(unit) || !/^(?:\p{Lu}\p{Ll}?\d*){2,}$/u.test(unit)) return [unit];
  const parts = unit.match(/\p{Lu}\p{Ll}?\d*/gu)!;
  const counts = (name: string) => isAtom(name) || name === "R" || name === "X" || UNITS.includes(name);
  return parts.every((p) => counts(p.replace(/\d+$/, ""))) ? parts : [unit];
}

/**
 * A ligand's name split at the counts of the formulas in it, each set low too - the Me4 of Me4tBuXPhos, the SO3 of SPhos-SO3Na, the CF3 of
 * dF(CF3)ppy, and its own count: a formula starts where the name does, or after a parenthesis or a hyphen.
 */
function ligandApart(name: string): string[] {
  const ends = [...name.matchAll(/(?<=^|[(-])(?:\p{Lu}\p{Ll}?\d*)+/gu)].flatMap((m) =>
    [...m[0].matchAll(/\d+/g)].map((t) => m.index + t.index + t[0].length),
  );
  return [0, ...ends].map((from, k) => name.slice(from, ends[k])).filter(Boolean);
}
