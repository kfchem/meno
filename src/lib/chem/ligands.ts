import type { Axial } from "../layout/stereo";
import { WRITTEN_OUT_MOST } from "./countsWritten";
import { axesWith, shownAs, splitDescriptor, withConfiguration, type Enantiomers } from "./enantiomers";
import { anionOf, chargedBrackets, longestGroup, partsOf } from "./formula";
import { kekuleOrders } from "./kekulize";
import { chargeLeftOut, roomForHalides, usualStates } from "./metalStates";
import { chargeText } from "./molecule";
import { hydrogenCounts, implicitHydrogens } from "./perception/hydrogens";
import { readSmiles, type MarkedArrangement, type SmilesAtom, type SmilesBond } from "./smiles";
import { ELEMENTS } from "./elements";
import { bindsRingNamed, coordinatedByDonors, drawnRoundMetal, labelNotElement, mainGroupMetal } from "./perception/elements";
import { movedAtom, movedBond } from "./structureBonds";

/**
 * The ligands of transition-metal chemistry, and the complexes written with
 * them - Pd(PPh3)4, Pd2(dba)3, PdCl2(dppf), [Ir(cod)Cl]2, [Rh(cod)2]BF4 -
 * read as the structures they stand for.
 *
 * Meno's own list, from what chemists commonly write. Each ligand is the
 * molecule it is, in SMILES, its donor atoms marked by atom class: [P:1],
 * [P:2] for a chelating diphosphine; several atoms of one class for a pi
 * system bound through all of them (η²: cod's two C=C, η⁵: Cp*). A donor is
 * neutral (an L ligand, bound by a coordination bond from it to the metal)
 * unless it is listed as anionic (an X ligand, bound by a covalent bond) or
 * as bound by a double bond (an alkylidene), and a ligand written as an
 * anion (Cp*⁻) leaves its charge on the metal it is bound to. A chiral one
 * is given as one enantiomer, its @ and @@ and the descriptors that name it
 * and its mirror image: (S,S)-DPEN, (R,R)-DPEN.
 */

/** A bond of a group's structure: as in SMILES, and a coordination bond or a haptic one. */
export type StructureBond = SmilesBond & {
  /** A coordination bond, from `a1`, the donor, to `a2`. */
  coordination?: boolean;
  /** A haptic bond's pi system: from the metal (`a1`) to a star (`a2`) at its centre. */
  endpoints?: number[];
  attach?: "all";
};


/**
 * Six metals as an octahedron, by their places 0 to 5 round it seen down
 * one of its threefold axes - 0, 2 and 4 the near face, 1, 3 and 5 the far
 * one: its twelve edges, each a pair of places. Opposite corners (0 and 3,
 * 1 and 4, 2 and 5) are joined by none.
 */
export const OCTAHEDRON_EDGES: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
  [0, 2], [2, 4], [4, 0],
  [1, 3], [3, 5], [5, 1],
];


/**
 * What a label stands for, as atoms and bonds (Kekulé): where it is attached
 * (`attach`: an atom, or the star at the centre of a pi system bound through
 * all its atoms - `haptic` says which), and its stars' pi systems. A group
 * is attached by one atom; a chelating ligand by several; a complex by none.
 * A stereocentre's neighbours (`tetra`) are these atoms' indices, -1 its H -
 * and, at the atom a group is attached by, `OUTSIDE` (./structureBonds) for
 * the atom outside, which only what the group is put on knows.
 */
export type GroupStructure = {
  atoms: SmilesAtom[];
  bonds: StructureBond[];
  attach: number[];
  haptic?: { star: number; atoms: number[] }[];
  /** For each atom it is attached by: whether that atom lends its pair - a neutral donor's - the bond to it a coordination bond. */
  lends?: boolean[];
  /** Its axes of chirality, with the configuration it has (BINAP's, a descriptor before it said). */
  axes?: Axial[];
  /** A piece of a chain between two atoms (./labelBetween), OCH2O: its atoms from the one end to the other. */
  chain?: number[];
  /** Which of a metal's donors lie across from each other, where the name of one known compound says so (./reagents `across`): PEPPSI-IPr's two Cl. */
  arrangements?: MarkedArrangement[];
  /** Its formula is one compound's of several metals and does not say which ligands hold them together: here in pieces, one round each metal, to be counted by, never drawn so (`metalsUntold`). */
  untold?: true;
};

/** Whether two groups are one: every atom the same, its H and its charge too, and what is round it, out to all of the group. */
export function sameStructure(a: GroupStructure, b: GroupStructure): boolean {
  // (what is round an atom, as one number for one text, the two groups' alike)
  const seen = new Map<string, number>();
  const one = (text: string) => seen.get(text) ?? (seen.set(text, seen.size), seen.size - 1);
  const atomsOf = ({ atoms, bonds, attach }: GroupStructure): string => {
    const near = atoms.map((_, i) => bonds.flatMap((x) => (x.a1 === i ? [{ to: x.a2, order: x.order }] : x.a2 === i ? [{ to: x.a1, order: x.order }] : [])));
    let is = atoms.map(({ el, isotope = "", charge = 0, hs }, i) => {
      const bound = near[i].reduce((sum, x) => sum + x.order, attach.includes(i) ? 1 : 0);
      return one([el, isotope, charge, hs ?? implicitHydrogens(el, bound, charge), attach.includes(i)].join());
    });
    for (let round = 0; round < atoms.length; round++) is = is.map((own, i) => one(`${own}:${near[i].map((x) => `${x.order}-${is[x.to]}`).sort()}`));
    return is.sort((x, y) => x - y).join();
  };
  return atomsOf(a) === atomsOf(b);
}

export type Ligand = {
  label: string;
  also?: string[];
  name: string;
  /** The ligand, its donors marked by atom class. */
  smiles: string;
  /** The donor classes that bind as anions (X), by covalent bonds. */
  anionic?: number[];
  /** The donor classes bound by a double bond: an alkylidene's carbon. */
  double?: number[];
  /** Its enantiomers, for a chiral one: the descriptors read before its label. */
  enantiomers?: Enantiomers;
  /**
   * An axially chiral one's axis, by its SMILES's atoms, as the enantiomer
   * `enantiomers.as` names has it: its refs the carbons bearing its P (the
   * neighbours CIP ranks first), turned - (R) - as M is.
   */
  axis?: Axial;
  /** A metal inside the ligand and the pi systems bound to it - dppf's iron: [metal class, ring class]. */
  inner?: [number, number][];
  /** Written as a formula, PPh3 or MeCN, not as a name: read into its elements when a label is written. */
  formula?: boolean;
  /** Read only inside a complex's formula: CO, H2O, NH3 mean other things on their own. */
  inComplex?: boolean;
};

// (ring number 9, used nowhere else: a phenyl written inside a ring that
// is open must not close it)
const PH = "c9ccccc9";
const CY = "C9CCCCC9";
const TBU = "C(C)(C)C";
const DTBM = "c9cc(C(C)(C)C)c(OC)c(C(C)(C)C)c9";
/** 1-Adamantyl, by its bridgehead (ring numbers 6 to 8, used nowhere else). */
const AD = "C78CC6CC(CC(C6)C7)C8";
/** The 2,4,6-triisopropylphenyl of XPhos and its kin. */
const TRIP = "c1c(C(C)C)cc(C(C)C)cc1C(C)C";
/** An axially chiral ligand's: (R) and (S), its axis's (`Ligand.axis`). */
const AXIAL: Enantiomers = { as: ["(R)", "(Ra)"], mirror: ["(S)", "(Sa)"], axial: true };

// --- Meno's ligands, by family ----------------------------------------------

/** Phosphines, an arsine and phosphites. */
const PHOSPHINES: Ligand[] = [
  { label: "PPh3", also: ["Ph3P"], smiles: `[P:1](${PH})(${PH})${PH}`, name: "triphenylphosphine", formula: true },
  { label: "PCy3", also: ["Cy3P"], smiles: `[P:1](${CY})(${CY})${CY}`, name: "tricyclohexylphosphine", formula: true },
  { label: "P(t-Bu)3", also: ["PtBu3", "P(tBu)3", "t-Bu3P", "tBu3P"], smiles: `[P:1](${TBU})(${TBU})${TBU}`, name: "tri-tert-butylphosphine", formula: true },
  { label: "P(o-Tol)3", also: ["P(o-tol)3", "(o-Tol)3P"], smiles: "[P:1](c1ccccc1C)(c1ccccc1C)c1ccccc1C", name: "tri(o-tolyl)phosphine", formula: true },
  { label: "PMe3", also: ["Me3P"], smiles: "[P:1](C)(C)C", name: "trimethylphosphine", formula: true },
  { label: "PEt3", also: ["Et3P"], smiles: "[P:1](CC)(CC)CC", name: "triethylphosphine", formula: true },
  { label: "PBu3", also: ["P(n-Bu)3", "Bu3P"], smiles: "[P:1](CCCC)(CCCC)CCCC", name: "tributylphosphine", formula: true },
  { label: "P(OPh)3", also: ["(PhO)3P"], smiles: `[P:1](O${PH})(O${PH})O${PH}`, name: "triphenyl phosphite", formula: true },
  { label: "P(OMe)3", also: ["(MeO)3P"], smiles: "[P:1](OC)(OC)OC", name: "trimethyl phosphite", formula: true },
  { label: "TFP", also: ["P(2-furyl)3"], smiles: "[P:1](c1ccco1)(c1ccco1)c1ccco1", name: "tri(2-furyl)phosphine" },
  { label: "AsPh3", also: ["Ph3As"], smiles: `[As:1](${PH})(${PH})${PH}`, name: "triphenylarsine", formula: true },
];

/** Buchwald's dialkylbiaryl phosphines, bound by their P (a precatalyst is named by one: XPhos Pd G3). */
const BUCHWALD: Ligand[] = [
  { label: "XPhos", smiles: `[P:1](${CY})(${CY})c1ccccc1-c1c(C(C)C)cc(C(C)C)cc1C(C)C`, name: "2-dicyclohexylphosphino-2',4',6'-triisopropylbiphenyl" },
  { label: "SPhos", smiles: `[P:1](${CY})(${CY})c1ccccc1-c1c(OC)cccc1OC`, name: "2-dicyclohexylphosphino-2',6'-dimethoxybiphenyl" },
  { label: "RuPhos", smiles: `[P:1](${CY})(${CY})c1ccccc1-c1c(OC(C)C)cccc1OC(C)C`, name: "2-dicyclohexylphosphino-2',6'-diisopropoxybiphenyl" },
  { label: "BrettPhos", smiles: `[P:1](${CY})(${CY})c1c(OC)ccc(OC)c1-c1c(C(C)C)cc(C(C)C)cc1C(C)C`, name: "2-dicyclohexylphosphino-3,6-dimethoxy-2',4',6'-triisopropylbiphenyl" },
  { label: "tBuXPhos", also: ["t-BuXPhos"], smiles: `[P:1](${TBU})(${TBU})c1ccccc1-c1c(C(C)C)cc(C(C)C)cc1C(C)C`, name: "2-di-tert-butylphosphino-2',4',6'-triisopropylbiphenyl" },
  { label: "DavePhos", smiles: `[P:1](${CY})(${CY})c1ccccc1-c1ccccc1N(C)C`, name: "2-dicyclohexylphosphino-2'-(dimethylamino)biphenyl" },
  { label: "JohnPhos", smiles: `[P:1](${TBU})(${TBU})c1ccccc1-c1ccccc1`, name: "(2-biphenyl)di-tert-butylphosphine" },
  { label: "CyJohnPhos", smiles: `[P:1](${CY})(${CY})c1ccccc1-c1ccccc1`, name: "(2-biphenyl)dicyclohexylphosphine" },
  { label: "MePhos", smiles: `[P:1](${CY})(${CY})c1ccccc1-c1ccccc1C`, name: "2-dicyclohexylphosphino-2'-methylbiphenyl" },
  { label: "tBuMePhos", also: ["t-BuMePhos"], smiles: `[P:1](${TBU})(${TBU})c1ccccc1-c1ccccc1C`, name: "2-di-tert-butylphosphino-2'-methylbiphenyl" },
  { label: "tBuDavePhos", also: ["t-BuDavePhos"], smiles: `[P:1](${TBU})(${TBU})c1ccccc1-c1ccccc1N(C)C`, name: "2-di-tert-butylphosphino-2'-(dimethylamino)biphenyl" },
  { label: "PhDavePhos", smiles: `[P:1](${PH})(${PH})c1ccccc1-c1ccccc1N(C)C`, name: "2-diphenylphosphino-2'-(dimethylamino)biphenyl" },
  { label: "CPhos", smiles: `[P:1](${CY})(${CY})c1ccccc1-c1c(N(C)C)cccc1N(C)C`, name: "2-dicyclohexylphosphino-2',6'-bis(dimethylamino)biphenyl" },
  { label: "tBuBrettPhos", also: ["t-BuBrettPhos"], smiles: `[P:1](${TBU})(${TBU})c1c(OC)ccc(OC)c1-${TRIP}`, name: "2-di-tert-butylphosphino-3,6-dimethoxy-2',4',6'-triisopropylbiphenyl" },
  { label: "AdBrettPhos", smiles: `[P:1](${AD})(${AD})c1c(OC)ccc(OC)c1-${TRIP}`, name: "2-di(1-adamantyl)phosphino-3,6-dimethoxy-2',4',6'-triisopropylbiphenyl" },
  { label: "RockPhos", smiles: `[P:1](${TBU})(${TBU})c1c(OC)ccc(C)c1-${TRIP}`, name: "2-di-tert-butylphosphino-3-methoxy-6-methyl-2',4',6'-triisopropylbiphenyl" },
  { label: "Me4tBuXPhos", also: ["Me4t-BuXPhos"], smiles: `[P:1](${TBU})(${TBU})c1c(C)c(C)c(C)c(C)c1-${TRIP}`, name: "2-di-tert-butylphosphino-3,4,5,6-tetramethyl-2',4',6'-triisopropylbiphenyl" },
  { label: "EPhos", smiles: `[P:1](${CY})(${CY})c1c(OC(C)C)cccc1-${TRIP}`, name: "2-dicyclohexylphosphino-3-isopropoxy-2',4',6'-triisopropylbiphenyl" },
  { label: "GPhos", smiles: `[P:1](${CY})(${CY})c1c(OC(C)(C)C)ccc(OC)c1-c1c(C(C)C)cccc1C(C)C`, name: "2-dicyclohexylphosphino-3-tert-butoxy-6-methoxy-2',6'-diisopropylbiphenyl" },
  {
    label: "sSPhos",
    also: ["SPhos-SO3Na"],
    smiles: `[P:1](${CY})(${CY})c1ccccc1-c1c(OC)ccc(S(=O)(=O)[O-])c1OC.[Na+]`,
    name: "sodium 2'-dicyclohexylphosphino-2,6-dimethoxybiphenyl-3-sulfonate",
  },
];

/** Chelating diphosphines. */
const DIPHOSPHINES: Ligand[] = [
  { label: "dppm", smiles: `[P:1](${PH})(${PH})C[P:2](${PH})${PH}`, name: "1,1-bis(diphenylphosphino)methane" },
  { label: "dppe", smiles: `[P:1](${PH})(${PH})CC[P:2](${PH})${PH}`, name: "1,2-bis(diphenylphosphino)ethane" },
  { label: "dppp", smiles: `[P:1](${PH})(${PH})CCC[P:2](${PH})${PH}`, name: "1,3-bis(diphenylphosphino)propane" },
  { label: "dppb", smiles: `[P:1](${PH})(${PH})CCCC[P:2](${PH})${PH}`, name: "1,4-bis(diphenylphosphino)butane" },
  {
    label: "dppf",
    // ferrocene as its iron(II) and two cyclopentadienides, each ring bound to the iron through all five atoms
    smiles: `[Fe+2:9].[C-:7]1([P:1](${PH})${PH})[CH:7]=[CH:7][CH:7]=[CH:7]1.[C-:8]1([P:2](${PH})${PH})[CH:8]=[CH:8][CH:8]=[CH:8]1`,
    inner: [
      [9, 7],
      [9, 8],
    ],
    name: "1,1'-bis(diphenylphosphino)ferrocene",
  },
  {
    label: "BINAP",
    smiles: `[P:1](${PH})(${PH})c1ccc2ccccc2c1-c1c([P:2](${PH})${PH})ccc2ccccc12`,
    name: "2,2'-bis(diphenylphosphino)-1,1'-binaphthyl",
    enantiomers: AXIAL,
    // (C1-C1', turned from C2 to C2')
    axis: { atoms: [22, 23], refs: [13, 24], sense: -1 },
  },
  {
    label: "SEGPHOS",
    smiles: `[P:1](${PH})(${PH})c1ccc2OCOc2c1-c1c([P:2](${PH})${PH})ccc2OCOc12`,
    name: "5,5'-bis(diphenylphosphino)-4,4'-bi-1,3-benzodioxole",
    enantiomers: AXIAL,
    // (C4-C4', turned from C5 to C5')
    axis: { atoms: [21, 22], refs: [13, 23], sense: -1 },
  },
  {
    label: "DTBM-SEGPHOS",
    smiles: `[P:1](${DTBM})(${DTBM})c1ccc2OCOc2c1-c1c([P:2](${DTBM})${DTBM})ccc2OCOc12`,
    name: "5,5'-bis[di(3,5-di-tert-butyl-4-methoxyphenyl)phosphino]-4,4'-bi-1,3-benzodioxole",
    enantiomers: AXIAL,
    axis: { atoms: [41, 42], refs: [33, 43], sense: -1 },
  },
  { label: "Xantphos", smiles: `CC1(C)c2cccc([P:1](${PH})${PH})c2Oc2c([P:2](${PH})${PH})cccc21`, name: "4,5-bis(diphenylphosphino)-9,9-dimethylxanthene" },
  { label: "DPEphos", smiles: `[P:1](${PH})(${PH})c1ccccc1Oc1ccccc1[P:2](${PH})${PH}`, name: "bis[2-(diphenylphosphino)phenyl] ether" },
];

/** N donors: pyridines, amines, chiral diamines, salen, nitriles. */
const NITROGEN: Ligand[] = [
  { label: "bpy", also: ["bipy"], smiles: "c1cc[n:1]c(c1)-c1cccc[n:2]1", name: "2,2'-bipyridine" },
  // (cyclometalated, by the pyridine's N and the phenyl's carbon next to the ring between them - as an anion, its H gone:
  // King, Spellane, Watts, J. Am. Chem. Soc. 1985, 107, 1431, for Ir(ppy)3; the free compounds as BLD Pharm and PubChem have them)
  { label: "ppy", smiles: "[c:1]1ccccc1-c1cccc[n:2]1", anionic: [1], name: "2-phenylpyridinato" },
  // (its F at the phenyl's 2' and 4', its CF3 at the pyridine's 5, bound by the phenyl's 6': Lowry et al., Chem. Mater. 2005, 17, 5712)
  { label: "dF(CF3)ppy", smiles: "FC(F)(F)c1ccc([n:2]c1)-c1c(F)cc(F)c[c:1]1", anionic: [1], name: "2-(2,4-difluorophenyl)-5-(trifluoromethyl)pyridinato" },
  { label: "dtbpy", also: ["dtbbpy"], smiles: "CC(C)(C)c1cc[n:1]c(c1)-c1cc(C(C)(C)C)cc[n:2]1", name: "4,4'-di-tert-butyl-2,2'-bipyridine" },
  { label: "phen", smiles: "c1c[n:1]c2c(c1)ccc1ccc[n:2]c12", name: "1,10-phenanthroline" },
  { label: "py", smiles: "c1cc[n:1]cc1", name: "pyridine" },
  { label: "TMEDA", smiles: "C[N:1](C)CC[N:2](C)C", name: "N,N,N',N'-tetramethylethylenediamine" },
  { label: "en", smiles: "[NH2:1]CC[NH2:2]", name: "ethylenediamine" },
  // chiral diamines, each given as its (S,S) or (R,R) form
  {
    label: "DPEN",
    smiles: `[NH2:1][C@@H](${PH})[C@@H]([NH2:2])${PH}`,
    name: "1,2-diphenylethylenediamine",
    enantiomers: { as: ["(S,S)", "(1S,2S)"], mirror: ["(R,R)", "(1R,2R)"] },
  },
  {
    label: "TsDPEN",
    also: ["Ts-DPEN"],
    // (bound by its sulfonamide's nitrogen, as an anion, and its amine)
    smiles: `Cc9ccc(cc9)S(=O)(=O)[N:1][C@@H](${PH})[C@@H]([NH2:2])${PH}`,
    anionic: [1],
    name: "N-(p-toluenesulfonyl)-1,2-diphenylethylenediamine",
    enantiomers: { as: ["(S,S)", "(1S,2S)"], mirror: ["(R,R)", "(1R,2R)"] },
  },
  {
    label: "DACH",
    smiles: "[NH2:1][C@@H]1CCCC[C@H]1[NH2:2]",
    name: "1,2-diaminocyclohexane",
    enantiomers: { as: ["(R,R)", "(1R,2R)"], mirror: ["(S,S)", "(1S,2S)"] },
  },
  {
    label: "salen",
    smiles: "[O:1]c1ccccc1C=[N:2]CC[N:3]=Cc1ccccc1[O:4]",
    anionic: [1, 4],
    name: "N,N'-bis(salicylidene)ethylenediamine",
  },
  { label: "MeCN", also: ["CH3CN"], smiles: "CC#[N:1]", name: "acetonitrile", formula: true },
  { label: "NH3", smiles: "[NH3:1]", name: "ammonia", formula: true, inComplex: true },
];

/** N-heterocyclic carbenes, bound by their carbene carbon. */
const CARBENES: Ligand[] = [
  { label: "IPr", smiles: "CC(C)c1cccc(C(C)C)c1N1C=CN(c2c(C(C)C)cccc2C(C)C)[C:1]1", name: "1,3-bis(2,6-diisopropylphenyl)imidazol-2-ylidene" },
  { label: "IMes", smiles: "Cc1cc(C)c(N2C=CN(c3c(C)cc(C)cc3C)[C:1]2)c(C)c1", name: "1,3-bis(2,4,6-trimethylphenyl)imidazol-2-ylidene" },
  { label: "SIPr", smiles: "CC(C)c1cccc(C(C)C)c1N1CCN(c2c(C(C)C)cccc2C(C)C)[C:1]1", name: "1,3-bis(2,6-diisopropylphenyl)imidazolidin-2-ylidene" },
  { label: "SIMes", smiles: "Cc1cc(C)c(N2CCN(c3c(C)cc(C)cc3C)[C:1]2)c(C)c1", name: "1,3-bis(2,4,6-trimethylphenyl)imidazolidin-2-ylidene" },
];

/** Pi ligands, bound through all the atoms of each pi system. */
const PI: Ligand[] = [
  { label: "cod", also: ["COD"], smiles: "C1C[CH:1]=[CH:1]CC[CH:2]=[CH:2]1", name: "1,5-cyclooctadiene" },
  { label: "nbd", also: ["NBD"], smiles: "[CH:1]1=[CH:1][CH]2[CH:2]=[CH:2][CH]1C2", name: "norbornadiene" },
  { label: "dba", smiles: `O=C(C=C${PH})[CH:1]=[CH:1]${PH}`, name: "dibenzylideneacetone" },
  { label: "p-cymene", smiles: "C[c:1]1[cH:1][cH:1][c:1](C(C)C)[cH:1][cH:1]1", name: "4-isopropyltoluene" },
  { label: "Cp*", also: ["C5Me5"], smiles: "C[C-:1]1[C:1](C)=[C:1](C)[C:1](C)=[C:1]1C", name: "pentamethylcyclopentadienyl" },
  { label: "Cp", also: ["C5H5"], smiles: "[CH-:1]1[CH:1]=[CH:1][CH:1]=[CH:1]1", name: "cyclopentadienyl", inComplex: true },
  // (allyl alone is the group, bound by one bond; in a complex, through all three atoms)
  { label: "allyl", also: ["C3H5"], smiles: "[CH2:1]=[CH:1][CH2:1]", name: "allyl", inComplex: true },
  {
    label: "dvtms",
    also: ["dvds"],
    smiles: "C[Si](C)([CH:1]=[CH2:1])O[Si](C)(C)[CH:2]=[CH2:2]",
    name: "1,3-divinyl-1,1,3,3-tetramethyldisiloxane",
  },
];

/** Alkylidenes, bound by a double bond. */
const ALKYLIDENES: Ligand[] = [
  { label: "=CHPh", smiles: `[CH:1]${PH}`, double: [1], name: "benzylidene", inComplex: true },
  { label: "=CH2", smiles: "[CH2:1]", double: [1], name: "methylidene", inComplex: true },
];

/** O donors, and carbon monoxide. */
const OTHERS: Ligand[] = [
  { label: "acac", smiles: "CC(=[O:2])C=C(C)[O:1]", anionic: [1], name: "acetylacetonato" },
  { label: "THF", smiles: "[O:1]1CCCC1", name: "tetrahydrofuran" },
  { label: "H2O", smiles: "[OH2:1]", name: "water", formula: true, inComplex: true },
  // and carbon monoxide
  { label: "CO", smiles: "[C-:1]#[O+]", name: "carbon monoxide", formula: true, inComplex: true },
];

/** Meno's ligands by family, as Settings › Dictionary lists them. */
export const LIGAND_FAMILIES: { title: string; ligands: Ligand[] }[] = [
  { title: "Phosphines", ligands: PHOSPHINES },
  { title: "Buchwald ligands", ligands: BUCHWALD },
  { title: "Diphosphines", ligands: DIPHOSPHINES },
  { title: "Nitrogen ligands", ligands: NITROGEN },
  { title: "N-heterocyclic carbenes", ligands: CARBENES },
  { title: "Pi ligands", ligands: PI },
  { title: "Alkylidenes", ligands: ALKYLIDENES },
  { title: "Other ligands", ligands: OTHERS },
];

export const LIGANDS: Ligand[] = LIGAND_FAMILIES.flatMap((f) => f.ligands);

const LIGAND_BY_LABEL = new Map<string, Ligand>();
for (const l of LIGANDS) for (const name of [l.label, ...(l.also ?? [])]) LIGAND_BY_LABEL.set(name, l);

/** The ligand a label is, read on its own (not CO, H2O, NH3), or none. */
export function ligandOf(label: string, inComplex = false): Ligand | undefined {
  const l = LIGAND_BY_LABEL.get(label);
  return l && (inComplex || !l.inComplex) ? l : undefined;
}

/**
 * The ligand a label names, and the descriptor before it, where there is
 * one that names one of its enantiomers: (S,S)-DPEN, (R)-BINAP. None for
 * any other label.
 */
export function namedLigand(label: string, inComplex = false): { ligand: Ligand; descriptor: string | null } | undefined {
  const l = ligandOf(label, inComplex);
  if (l) return { ligand: l, descriptor: null };
  const d = splitDescriptor(label);
  const named = d && ligandOf(d.rest, inComplex);
  if (!d || !named || !withConfiguration([], named.enantiomers, d.descriptor)) return undefined;
  return { ligand: named, descriptor: d.descriptor };
}

/**
 * Whether a label on a `metal` that names a ligand only in a complex names it there: on a transition metal any; on a metal of groups 1 and 2
 * cyclopentadienyl alone (perception/elements `bindsRingNamed`), as Cp* is bound on any metal - an allyl on magnesium is the group.
 */
export const boundByName = (label: string, metal: string): boolean => drawnRoundMetal.has(metal) || (bindsRingNamed.has(metal) && namedLigand(label.trim(), true)?.ligand.label === "Cp");

/**
 * The ligand `label` names, as it is bound on a `metal` by its ring, its chain or its C=C (`boundByName`): Cp, allyl, cod. Neutral, as a label
 * on a metal is drawn: whoever counts electrons counts the ring's charge. Null for any other label, and where the name does not say it is bound
 * so - Cp on tin, an allyl on magnesium -: there it is the group, by one bond. The one rule for every reader of a label on its bond
 * (./labelOnBonds `readOnBonds`), so that a label drawn out, written in a file, counted or compared is one compound.
 */
export function ligandByFace(label: string, metal: string): GroupStructure | null {
  const named = boundByName(label, metal) ? namedLigand(label.trim(), true) : undefined;
  const s = named && ligandAsBound(named);
  return s?.haptic?.length && s.haptic.some((h) => h.star === s.attach[0]) ? s : null;
}

/** A ligand named as it is bound in a complex, neutral where its binding atoms' charge is its anion's (Cp's), each neutral donor lending its pair. */
export function ligandAsBound({ ligand, descriptor }: { ligand: Ligand; descriptor: string | null }): GroupStructure {
  const { anionic, double, ...s } = ligandStructure(ligand, descriptor);
  const net = s.atoms.reduce((q, x) => q + (x.charge ?? 0), 0);
  const atoms = net ? s.atoms.map(({ charge: _charge, ...atom }) => atom) : s.atoms;
  const pi = new Set((s.haptic ?? []).map((h) => h.star));
  const lends = s.attach.map((at, k) => !anionic[k] && !double[k] && !pi.has(at));
  return { ...s, atoms, ...(lends.some(Boolean) ? { lends } : {}) };
}

/** The ligands' labels that are names, not formulas: each read as one unit of a label (dppf, not d, p, p, f). */
export const LIGAND_UNITS = LIGANDS.filter((l) => !l.formula && !l.inComplex).flatMap((l) => [l.label, ...(l.also ?? [])]);

/**
 * A ligand as atoms and bonds, its donors where it is attached, each an
 * atom or a pi system's star - and for each, whether it binds as an anion
 * or by a double bond. With the configuration `descriptor` names, for a
 * chiral one: without one, none.
 */
export function ligandStructure(l: Ligand, descriptor: string | null = null): GroupStructure & { anionic: boolean[]; double: boolean[] } {
  const read = readSmiles(l.smiles, { attachmentClasses: true });
  const orders = kekuleOrders(read.atoms, read.bonds);
  const atoms: SmilesAtom[] = withConfiguration(
    read.atoms.map(({ aromatic: _aromatic, cls: _cls, ...a }) => a),
    l.enantiomers,
    descriptor,
  ) ?? read.atoms.map(({ aromatic: _aromatic, cls: _cls, tetra: _tetra, ...a }) => a);
  const bonds: StructureBond[] = read.bonds.map((b, i) => ({ a1: b.a1, a2: b.a2, order: orders[i] }));
  const axes = axesWith(l.axis ? [l.axis] : undefined, l.enantiomers, descriptor);
  const byClass = new Map<number, number[]>();
  read.atoms.forEach((a, i) => {
    if (a.cls != null) byClass.set(a.cls, [...(byClass.get(a.cls) ?? []), i]);
  });
  const haptic: { star: number; atoms: number[] }[] = [];
  const star = (ring: number[]) => {
    atoms.push({ el: "*", hs: 0 });
    haptic.push({ star: atoms.length - 1, atoms: ring });
    return atoms.length - 1;
  };
  const insideClasses = new Set<number>();
  for (const [metal, ring] of l.inner ?? []) {
    insideClasses.add(metal);
    insideClasses.add(ring);
    const at = byClass.get(metal)![0];
    const s = star(byClass.get(ring)!);
    bonds.push({ a1: at, a2: s, order: 1, coordination: true, endpoints: byClass.get(ring)!, attach: "all" });
  }
  const donors = [...byClass.keys()].filter((c) => !insideClasses.has(c)).sort((a, b) => a - b);
  const attach = donors.map((c) => {
    const at = byClass.get(c)!;
    return at.length === 1 ? at[0] : star(at);
  });
  return {
    atoms,
    bonds,
    attach,
    ...(haptic.length ? { haptic } : {}),
    ...(axes ? { axes } : {}),
    anionic: donors.map((c) => !!l.anionic?.includes(c)),
    double: donors.map((c) => !!l.double?.includes(c)),
  };
}

/**
 * A ligand for a picture: the molecule - a chiral one as its SMILES has it
 * (enantiomers.shownAs) - each donor atom marked by a "*" bonded to it, as
 * a group's attachment is, and each pi system it binds through by the "*"
 * at its centre. A donor binds its star as it binds a metal: an anion by a
 * bond, an alkylidene by a double bond, a neutral donor by a coordination
 * bond, which takes none of its H.
 */
export function ligandPicture(l: Ligand): GroupStructure {
  const s = ligandStructure(l, shownAs(l.enantiomers));
  const atoms = [...s.atoms];
  const bonds: StructureBond[] = [...s.bonds];
  s.attach.forEach((at, k) => {
    if (s.haptic?.some((h) => h.star === at)) return;
    atoms.push({ el: "*", hs: 0 });
    const star = atoms.length - 1;
    if (s.double[k]) bonds.push({ a1: star, a2: at, order: 2 });
    else if (s.anionic[k]) bonds.push({ a1: star, a2: at, order: 1 });
    else bonds.push({ a1: at, a2: star, order: 1, coordination: true });
  });
  return { atoms, bonds, attach: [], ...(s.haptic ? { haptic: s.haptic } : {}), ...(s.axes ? { axes: s.axes } : {}) };
}

/**
 * A structure's molecular formula, in Hill order (C, H, then the rest
 * alphabetically; alphabetically throughout where there is no carbon): its
 * hydrogens as its atoms say or by valence, by the core's one count
 * (perception/hydrogens `hydrogenCounts`) - stars not counted.
 */
export function structureFormula(s: GroupStructure): string {
  // (the core's one count: perception/hydrogens `hydrogenCounts`)
  const hs = hydrogenCounts(
    s.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.hs != null ? { hs: a.hs } : {}) })),
    s.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, ...(b.coordination ? { coordination: true } : {}), ...(b.quadruple ? { quadruple: true } : {}) })),
  );
  const count = new Map<string, number>();
  const add = (el: string, n: number) => n && count.set(el, (count.get(el) ?? 0) + n);
  s.atoms.forEach((a, i) => {
    if (a.el === "*") return;
    // (deuterium as D, after H: CDCl3)
    add(a.el === "H" && a.isotope === 2 ? "D" : a.el, 1);
    add("H", hs[i]);
  });
  const others = [...count.keys()].filter((e) => e !== "C" && e !== "H" && e !== "D").sort();
  const order = count.has("C") ? ["C", "H", "D", ...others] : [...count.keys()].sort();
  return order.filter((e) => count.has(e)).map((e) => `${e}${count.get(e)! > 1 ? count.get(e) : ""}`).join("");
}

// --- complexes ---------------------------------------------------------------

const NAME = new Map(ELEMENTS.map((e) => [e.symbol, e.name]));

/**
 * The metals a label's text names: the core's `drawnRoundMetal`, but for a label's own groups named as elements (`labelNotElement`) - Ac
 * in HoAc is acetyl, Pr in Pr2N propyl - as a label typed is read (the maintainer, 2026-10-10).
 */
const TEXT_METAL: ReadonlySet<string> = new Set([...drawnRoundMetal].filter((m) => !labelNotElement.has(m)));

/**
 * The metals a label's formula is read for where no other reading reads it (./abbreviations `composedOf`): `TEXT_METAL` and the
 * main-group metals a donor's bond to is a coordination (`coordinatedByDonors`, groups 1, 2 and 13) - MgBr, AlCl2, BrMg on a carbon, a
 * Grignard's or an organoaluminium's metal with the halides written on it (a ruling of 2026-11-20). Not tin, lead nor bismuth.
 */
export const DONOR_TEXT_METAL: ReadonlySet<string> = new Set([
  ...TEXT_METAL,
  ...[...coordinatedByDonors].filter((m) => mainGroupMetal.has(m) && !labelNotElement.has(m)),
]);

/** Whether one of `metals` is written anywhere in `text`: what any complex's formula has. */
function hasMetal(text: string, metals: ReadonlySet<string>): boolean {
  for (const m of metals) if (text.includes(m)) return true;
  return false;
}

/**
 * The longest a part of a formula outside brackets is tried as one ligand,
 * group or counter-anion - longer than any of them is written: past it, a
 * label of a metal and a long run of letters was tried at every length.
 */
const LONGEST_PART = 32;

const BARF = {
  smiles: "[B-](c1cc(C(F)(F)F)cc(C(F)(F)F)c1)(c1cc(C(F)(F)F)cc(C(F)(F)F)c1)(c1cc(C(F)(F)F)cc(C(F)(F)F)c1)c1cc(C(F)(F)F)cc(C(F)(F)F)c1",
  name: "tetrakis[3,5-bis(trifluoromethyl)phenyl]borate",
};
/**
 * A complex's counter-anions, written after its brackets, that no rule
 * reads: BArF names its aryl groups by no formula, nor does BArF24, by its
 * fluorines, or BArF4, by its aryls. BF4, PF6, SbF6, ClO4
 * and their like are read by rule (`counterIon`).
 */
export const COUNTER_IONS: Record<string, { smiles: string; name: string }> = { BArF: BARF, BArF24: BARF, BArF4: BARF };

/** One of COUNTER_IONS as the structure it is, its rings Kekulé; null for any other label. */
export function counterIonStructure(label: string): GroupStructure | null {
  if (!Object.prototype.hasOwnProperty.call(COUNTER_IONS, label)) return null;
  const read = readSmiles(COUNTER_IONS[label].smiles);
  const orders = kekuleOrders(read.atoms, read.bonds);
  const atoms = read.atoms.map(({ aromatic: _a, ...a }) => a);
  return { atoms, bonds: read.bonds.map((b, i) => ({ ...b, order: orders[i] })), attach: [] };
}

/**
 * A counter-anion written after a complex's brackets, of one charge: one
 * of COUNTER_IONS, or one ./formula reads - BF4, PF6, SbF6, AsF6, BPh4,
 * ClO4, NO3 - named as it is written. Null for any other text.
 */
function counterIon(t: string, groupOf: (label: string) => GroupStructure | null): { ion: GroupStructure; name: string } | null {
  const listed = counterIonStructure(t);
  if (listed) return { ion: listed, name: COUNTER_IONS[t].name };
  // (its elements first: NO3 is a nitrate, no three nitroso)
  for (const group of [() => undefined, longestGroup(groupOf)]) {
    const parts = partsOf(t, group, groupOf);
    const ion = parts && anionOf(parts, 1);
    if (ion) return { ion, name: `${t}⁻` };
  }
  return null;
}

/** Where a text may name an anion that is never bound to a metal: only a label with one is read for a salt with no brackets about its ion. */
const APART = /BF4|PF6|AsF6|SbF6|BPh4|BArF/;

/** The anion of one charge that `text` names and that stands apart from any metal (`standsApart`): BF4, PF6, SbF6, BPh4, BArF. Null of any other text. */
export function apartAnion(text: string, groupOf: (label: string) => GroupStructure | null): GroupStructure | null {
  const ion = APART.test(text) ? counterIon(text, groupOf)?.ion : null;
  return ion && standsApart(ion) ? ion : null;
}

/** A group bound by an O or an N whose other bonds are all to sulfonyls, as the anion it is beside an ion in brackets - OTf, OTs, NTf2 -, or null of any other. */
function sulfonylAnion(s: GroupStructure): GroupStructure | null {
  const near = (i: number) => s.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : []));
  const oxo = (i: number) => s.bonds.filter((b) => b.order === 2 && (b.a1 === i || b.a2 === i) && s.atoms[b.a1 === i ? b.a2 : b.a1].el === "O").length;
  const [at] = s.attach;
  if (s.attach.length !== 1 || !["O", "N"].includes(s.atoms[at].el) || s.atoms[at].hs || near(at).length !== (s.atoms[at].el === "O" ? 1 : 2)) return null;
  if (!near(at).every((i) => s.atoms[i].el === "S" && oxo(i) === 2)) return null;
  return { ...s, atoms: s.atoms.map((a, i) => (i === at ? { ...a, charge: -1 } : a)), attach: [] };
}

type Item =
  | { kind: "metal"; el: string; n: number }
  | { kind: "ligand"; ligand: Ligand; descriptor: string | null; n: number; bridging?: boolean }
  | { kind: "x"; label: string; n: number; bridging?: boolean }
  | { kind: "counter"; ion: GroupStructure; name: string; n: number }
  | { kind: "unit"; items: Item[]; n: number };

/**
 * The most groups bound to one metal in a compound: twelve, as the six chelating nitrates of [Ce(NO3)6]2- bind by their O's. The formula of
 * more - Ni(CO)99 - is no compound, and how its donors would stand took the longer the more there were.
 */
const BOUND_MOST = 12;

/** Whether a part of a formula counts more ligands and groups than its metals can hold. */
const boundPastMost = (items: readonly Item[]): boolean => {
  const counted = (kinds: readonly Item["kind"][]) => items.reduce((sum, it) => sum + (kinds.includes(it.kind) ? it.n : 0), 0);
  return counted(["ligand", "x"]) > BOUND_MOST * Math.max(1, counted(["metal"])) || items.some((it) => it.kind === "unit" && boundPastMost(it.items));
};

/** The index of the bracket that closes the one opened at `i`, or -1. */
function closing(text: string, i: number): number {
  const open = text[i];
  const close = open === "(" ? ")" : "]";
  let depth = 0;
  for (let j = i; j < text.length; j++) {
    if (text[j] === open) depth++;
    if (text[j] === close && --depth === 0) return j;
  }
  return -1;
}

/**
 * What a complex's formula may name: groups bound by one bond (OAc, OTf,
 * Me), ligands of its own, and counter-anions where they may be read
 * (`counters`) - with, where it has no ligands of its own, what each text
 * was read as before by the same groups (`seen`).
 */
type Names = {
  groupOf: GroupOf;
  local: Readonly<Record<string, Ligand>>;
  counters: boolean;
  seen: Readings | null;
  /** Inside a transition metal's square brackets, where all that is written is on the metal: a hydroxide is, `(OH)`. So is it in a metal's hydroxide (`METAL_HYDROXIDE`). */
  sphere?: boolean;
  /** The symbols read as a metal (`TEXT_METAL`, or `DONOR_TEXT_METAL`). */
  metals: ReadonlySet<string>;
};

type GroupOf = (label: string) => GroupStructure | null;
/** The halides a complex's formula may have as counter-anions after its brackets: [Ru(bpy)3]Cl2, [Co(NH3)6]Br3. */
const HALIDE_IONS = new Set(["F", "Cl", "Br", "I"]);

/** A metal's hydroxide, nothing else in it: Cu(OH)2, Al(OH)3. */
const METAL_HYDROXIDE = /^([A-Z][a-z]?)\(OH\)([1-6])$/;

/** Dimethyl sulfoxide on a metal by its sulfur, as it is on platinum(II); on another it may be by its oxygen, which the formula does not say. */
const SULFOXIDE: Ligand = { label: "DMSO", smiles: "C[S:1](C)=O", name: "dimethyl sulfoxide", formula: true };

/** A hydroxide on a metal, as a part of a complex: by no name of the dictionary's, whose OH is the element with its hydrogen. */
const HYDROXIDE = "OH";
/** What is on a metal by one bond and is no group of the dictionary's: a halide, a hydride, an oxo, a hydroxide. */
const OF_ONE_ATOM = new Set(["F", "Cl", "Br", "I", "H", "O", HYDROXIDE]);

/** A halide's ion, as a counter-anion. */
function halideIon(el: string): GroupStructure {
  return { atoms: [{ el, charge: -1 }], bonds: [], attach: [] };
}

/** What texts were read as: each as a metal, a ligand, a halide or a group (`plain`); each as a counter-anion. */
type Readings = { plain: Map<string, Item | null>; counters: Map<string, Item | null> };
/**
 * What each text was read as, by the groups it was read with. A label is
 * read in many writings as it is typed (./smartLabel), and each part of
 * each tried at every length: the same texts again and again. Forgotten as
 * the user's own abbreviations change (`forgetComplexReadings`).
 */
let readings = new WeakMap<GroupOf, Readings>();
/** The most texts kept for one way of reading groups, before they are forgotten and read again. */
const MOST_READINGS = 20_000;

/** Forgets what each text of a complex's formula was read as: the groups read in it may have changed. */
export function forgetComplexReadings(): void {
  readings = new WeakMap();
}

/** What texts were read as with `groupOf`, kept from now on. */
function readingsOf(groupOf: GroupOf): Readings {
  let seen = readings.get(groupOf);
  if (!seen || seen.plain.size + seen.counters.size >= MOST_READINGS) readings.set(groupOf, (seen = { plain: new Map(), counters: new Map() }));
  return seen;
}

/** `read()`, kept in `seen` - where there is one - and given from it after. */
function kept(seen: Map<string, Item | null> | undefined, t: string, read: () => Item | null): Item | null {
  if (!seen) return read();
  if (!seen.has(t)) seen.set(t, read());
  return seen.get(t)!;
}

/**
 * What a complex's formula is made of, in order, or null where any of it
 * is not a metal, a ligand, a halide, a hydride, a group bound by one bond
 * or a counter-ion.
 */
function itemsOf(text: string, names: Names): Item[] | null {
  const out: Item[] = [];
  // (O2SPh, O3SMe, O2PPh2 in no brackets; MoO2NO3 is refused by ./abbreviations `refusedForOO`)
  let countedO = false;
  let i = 0;
  while (i < text.length) {
    let item: Item | null = null;
    const at = i;
    if (text[i] === "[" || text[i] === "(") {
      const j = closing(text, i);
      if (j < 0) return null;
      const inner = text.slice(i + 1, j);
      // (square brackets around a ligand with its descriptor: RuCl[(S,S)-TsDPEN](p-cymene))
      const named = text[i] === "[" ? token(inner, names) : null;
      // (or around a counter-anion: [Cu(MeCN)4][PF6])
      if (named && (named.kind === "ligand" || (named.kind === "counter" && !hasMetal(inner, names.metals)))) item = named;
      else if (text[i] === "[") {
        const items = itemsOf(inner, { ...names, sphere: names.metals === TEXT_METAL });
        if (!items) return null;
        item = { kind: "unit", items, n: 1 };
        // (a hydroxide in the brackets is on the metal, [OsO2(OH)4]2-; with none about it and more in the formula, the formula does not say)
      } else item = names.sphere && inner === "OH" ? { kind: "x", label: HYDROXIDE, n: 1 } : token(inner, names);
      i = j + 1;
    } else {
      // the longest token from here, up to the next bracket - but an O counted, or before a halide, a bracket or the end, is an oxo
      // (MoO2Cl2, WOCl4, VO(acac)2), as an inorganic formula writes each element with its count: never a group read across it, O2Cl
      // (F3C first is CF3 as drawn on a bond's left, no three F and a C of what follows)
      const turned = i === 0 ? /^(F|Cl|Br|I)3C(?![a-z])/.exec(text) : null;
      if (turned) {
        item = token(`C${turned[1]}3`, names);
        if (!item) return null;
        i = turned[0].length;
      }
      const stop = text.slice(i).search(/[[(]/);
      const rest = stop < 0 ? text.slice(i) : text.slice(i, i + stop);
      if (!item && OXO.test(text.slice(i))) {
        item = token("O", names);
        if (item) i += 1;
      }
      for (let len = Math.min(rest.length, LONGEST_PART); len > 0 && !item; len--) {
        // (never a Cbz's name across Zn or Zr: ClZn is Cl and Zn, no ClZ - a protecting group - and an n)
        if ((len > 1 && /^Z[nr]/.test(rest.slice(len - 1, len + 1))) || takesTert(rest.slice(0, len), rest.slice(len))) continue;
        const t = token(rest.slice(0, len), names);
        if (t) {
          countedO ||= /^O\d(?:Se?|P)(?![a-z])/.test(rest.slice(0, len));
          item = t;
          i += len;
        }
      }
    }
    if (!item) return null;
    // (a group, an O and a metal after it is the metal's alkoxide or carboxylate as drawn on a bond's left - AcOHg, MeOZn -: no oxo. Not a
    //  cyanate's or its like's, whose other end is the O's so)
    if (item.kind === "x" && !/^(?:NC|CN|OCN|SCN|SeCN)/.test(item.label) && text[i] === "O" && names.groupOf(`O${item.label}`) && metalAt(text, i + 1, names)) {
      item = { ...item, label: `O${item.label}` };
      i += 1;
    }
    const count = /^\d+/.exec(text.slice(i));
    // (CO2 in no brackets is a carboxylate's or carbon dioxide, never two carbon monoxides; nor is the CO right before a metal one, first
    //  or behind a group - MeCOCu, an acyl -, nor one with an H at the end, a formyl's: none is read)
    if (item.kind === "ligand" && item.ligand.label === "CO" && text[i - 1] === "O" && (count?.[0] === "2" || text.slice(i) === "H" || (!count && (!out.length || out[out.length - 1]?.kind === "x") && metalAt(text, i, names)))) return null;
    // (a listed counter-anion's name with a number behind it is another's - BArF20 -, no count of it: that wants its parentheses)
    if (count && item.kind === "counter" && counterIonStructure(text.slice(at, i))) return null;
    // (the count of a phosphate's or a sulfate's last O - OPO3Na2, no metal with three O-P=O: a group on its atom, read by its own rule)
    if (count && item.kind === "x" && /^O[SP]O$/.test(text.slice(at, i))) return null;
    if (count) {
      // (more than a formula has: ./countsWritten)
      if (Number(count[0]) > WRITTEN_OUT_MOST) return null;
      // (a copy counted: what a text was read as is kept as it was read)
      item = { ...item, n: Number(count[0]) };
      i += count[0].length;
    }
    const last = out[out.length - 1] as Item | undefined;
    if (item.kind === "x" && /^(?:Se?|P)(?![a-z])/.test(item.label) && last?.kind === "x" && last.label === "O" && last.n > 1 && text[at] !== "(") countedO = true;
    out.push(item);
  }
  // (MoO2SPh, ReO3SPh, MoO2PPh2: a dioxido's thiolate or the sulfinate's O2S, and nothing says which)
  if (countedO && out.some((it) => it.kind === "metal" && TAKES_OXO.has(it.el))) return null;
  return out;
}

/** The metals whose MO2 and MO3 are parts of their own, each O by a double bond: the O2 written after one is as well its two oxo as the O2 of a sulfinate. */
const TAKES_OXO = new Set(["Ti", "V", "Nb", "Ta", "Cr", "Mo", "W", "Mn", "Tc", "Re", "Fe", "Ru", "Os", "Ir", "U", "Np", "Pu"]);

/** Whether a name would take the t of a tBu written after it: Bt of BtBu2, Clt of BCltBu - a tert-butyl on a boron, and beside a chlorine. */
export const takesTert = (name: string, after: string): boolean => /^(?:B|Cl)t$/.test(name) && after.startsWith("Bu");

/** Whether a metal's symbol stands at `i` in a formula. */
const metalAt = (text: string, i: number, names: Names): boolean => [1, 2].some((k) => names.metals.has(text.slice(i, i + k)) && !/[a-z]/.test(text[i + k] ?? ""));

/** The metals no oxo is on beside a group or a halide: O-Hg-CF3 is no Hg=O. */
const NO_OXO = new Set(["Mg", "Ni", "Pd", "Pt", "Cu", "Ag", "Au", "Zn", "Cd", "Hg"]);

/** The metals no carbon monoxide is on. */
const NO_CARBONYL = new Set(["Mg", "Zn", "Cd", "Hg"]);

/**
 * An oxo where a formula's text has an O with its count - MoO2Cl2, UO2Cl2, MeReO3, ReO3Me - but for the O2C of a carboxylate, an O2N or
 * an O2S, which begin a group; or an O before a halide, a bracket or the end - WOCl4, VO(acac)2: never the O of a group, OAc, OMe.
 */
const OXO = /^O(?:\d+(?!C(?!l)|N|S)|(?=(?:F|Cl|Br|I)(?![a-z])|[[(]|$))/;

/** A bridging ligand's mark: μ-Cl, μ-dvtms. */
const MU = /^(?:μ|mu)2?-(.+)$/;

/** What `t` is in a complex's formula, or null: a counter-anion only where one may be read. */
function token(t: string, names: Names): Item | null {
  const plain = kept(names.seen?.plain, t, () => plainToken(t, names));
  if (plain || !names.counters || MU.test(t)) return plain;
  return kept(names.seen?.counters, t, () => {
    const counter = counterIon(t, names.groupOf);
    return counter ? { kind: "counter", ...counter, n: 1 } : null;
  });
}

/** What `t` is as a metal, a ligand, a halide, a hydride or a group bound by one bond - a bridging one marked so - or null. */
function plainToken(t: string, names: Names): Item | null {
  // a bridging ligand: μ-Cl, μ-dvtms
  const mu = MU.exec(t);
  if (mu) {
    const bridge = plainToken(mu[1], names);
    return bridge && (bridge.kind === "ligand" || bridge.kind === "x") ? { ...bridge, bridging: true } : null;
  }
  if (names.metals.has(t)) return { kind: "metal", el: t, n: 1 };
  const own = Object.prototype.hasOwnProperty.call(names.local, t) ? names.local[t] : undefined;
  // (a formula's own ligand as its SMILES has it: whose configuration it is, the reagent says)
  if (own) return { kind: "ligand", ligand: { ...own, enantiomers: own.enantiomers ?? { as: [], mirror: [], plain: true } }, descriptor: null, n: 1 };
  const ligand = namedLigand(t, true);
  if (ligand) return { kind: "ligand", ...ligand, n: 1 };
  // (TFA on a metal is its trifluoroacetate, not the acid: Pd(TFA)2 - but a main-group metal's, which would be ions or bonds, is not read)
  if (t === "TFA" && names.metals === TEXT_METAL) return { kind: "x", label: "OCOCF3", n: 1 };
  // (and its sulfoxide is no solvent beside it)
  if (t === "DMSO" && names.metals === TEXT_METAL) return { kind: "ligand", ligand: SULFOXIDE, descriptor: null, n: 1 };
  // (O2CCF3, O2CMe: a carboxylate by its formula, OCOCF3 as it is bound)
  if (/^O2C[A-Z]/.test(t) && names.metals === TEXT_METAL && !names.groupOf(t) && names.groupOf(`OCO${t.slice(3)}`)) return { kind: "x", label: `OCO${t.slice(3)}`, n: 1 };
  // (no PO alone on a metal: the phosphorus and the oxygen of what stands before it, Ph2POHg)
  if (["F", "Cl", "Br", "I", "H"].includes(t) || (t !== "PO" && names.groupOf(t))) return { kind: "x", label: t, n: 1 };
  // (an O alone: an oxo, by a double bond to its metal - or, marked μ, a single bond to each it bridges)
  if (t === "O") return { kind: "x", label: "O", n: 1 };
  return null;
}

/** Metals two of which four carboxylates hold together, by the bond between the two: quadruple, single, or none, as between copper(II)s. */
const LANTERNS: Readonly<Record<string, Pick<StructureBond, "order" | "quadruple"> | null>> = { Cr: { order: 3, quadruple: true }, Mo: { order: 3, quadruple: true }, Rh: { order: 1 }, Cu: null };

/** Halides M2X6 that are two MX4 sharing an edge: two of the halides bridge. */
const EDGE_SHARED: Readonly<Record<string, readonly string[]>> = { Al: ["Cl", "Br", "I"], Ga: ["Cl", "Br", "I"], Fe: ["Cl"], Au: ["Cl"] };

/** Carbonyls M2(CO)10 that are two M(CO)5 joined by a bond, no CO bridging. */
const JOINED_PENTACARBONYLS: ReadonlySet<string> = new Set(["Mn", "Tc", "Re"]);

/** A carboxylate's other O, that of its C=O, where a group is one bound by its O (OAc, OBz, OPiv): -1 of any other. */
function carbonylO(s: GroupStructure): number {
  const near = (i: number) => s.bonds.flatMap((b) => (b.a1 === i ? [{ i: b.a2, order: b.order }] : b.a2 === i ? [{ i: b.a1, order: b.order }] : []));
  const o = s.attach[0];
  const c = s.attach.length === 1 && s.atoms[o].el === "O" ? near(o).filter((x) => s.atoms[x.i]?.el === "C") : [];
  const oxygens = c.length === 1 ? near(c[0].i).filter((x) => s.atoms[x.i]?.el === "O") : [];
  // (no carbonate's nor carbamate's: a carbon or an H besides)
  if (oxygens.length !== 2 || near(c[0].i).some((x) => !["C", "O"].includes(s.atoms[x.i]?.el))) return -1;
  return oxygens.find((x) => x.i !== o && x.order === 2)?.i ?? -1;
}

/** How a formula's part of two metals of one element is held together, where that is known of the compound; null of any other part. */
function heldPair(unit: readonly Item[], groupOf: GroupOf): "lantern" | "edge" | "bond" | null {
  const metals = unit.filter((it) => it.kind === "metal");
  const el = metals[0]?.kind === "metal" ? metals[0].el : "";
  if (metals.length !== 1 || metals[0].n !== 2) return null;
  const rest = unit.filter((it) => it.kind !== "metal");
  if (rest.some((it) => (it.kind !== "x" && it.kind !== "ligand") || it.bridging)) return null;
  const xs = rest.filter((it) => it.kind === "x");
  const ligands = rest.filter((it) => it.kind === "ligand");
  const count = (its: readonly Item[]) => its.reduce((n, it) => n + it.n, 0);
  if (el in LANTERNS && count(xs) === 4 && xs.every((it) => !OF_ONE_ATOM.has(it.label) && carbonylO(groupOf(it.label)!) >= 0)) {
    // (at the ends, one neutral donor to each metal at most)
    const single = ligands.every(({ ligand }) => {
      const s = ligandStructure(ligand);
      return s.attach.length === 1 && !s.anionic[0] && !s.double[0] && !s.haptic?.length;
    });
    return single && count(ligands) <= 2 ? "lantern" : null;
  }
  if (!ligands.length && xs.length === 1 && xs[0].n === 6 && EDGE_SHARED[el]?.includes(xs[0].label)) return "edge";
  if (!xs.length && ligands.length === 1 && ligands[0].ligand.label === "CO" && ligands[0].n === 10 && JOINED_PENTACARBONYLS.has(el)) return "bond";
  return null;
}

/** Whether an anion is one that stands apart from a metal: a centre with fluorines alone round it (BF4, PF6, SbF6) or aryls alone (BPh4, BArF). */
function standsApart(ion: GroupStructure): boolean {
  const near = (i: number) => ion.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : []));
  const centre = ion.atoms.findIndex((a) => a.charge === -1);
  const round = centre < 0 || ion.atoms[centre].hs ? [] : near(centre);
  return round.length > 3 && (round.every((i) => ion.atoms[i].el === "F") || round.every((i) => ion.atoms[i].el === "C" && near(i).length > 2));
}

/**
 * Which donors of a complex's one metal lie across from each other, where the word before its formula says all of it: trans, two of a
 * kind with two chelates that are alike, each the same from either end - trans-[Co(en)2Cl2]+; and cis or trans of four donors, each a
 * ligand of its own, two of them alike - cis-PtCl2(NH3)2, trans-IrCl(CO)(PPh3)2: the word is of the two alike (`ofFour`). Null of any
 * other: a cis one of six places is two mirror images, and fac and mer do not say of a chelate which end is where.
 */
function acrossAsSaid(s: GroupStructure, word: string): [number, number][] | null {
  if (!["cis", "trans"].includes(word) || s.haptic?.length || s.untold) return null;
  const near = (i: number) => s.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])).filter((j) => j !== 0);
  const donors = near(0);
  /** The ligand that `d` is a donor of, attached there: its atoms, and where they were. */
  const ligand = (d: number): { s: GroupStructure; atoms: number[] } => {
    const atoms = [d];
    for (const i of atoms) atoms.push(...near(i).filter((j) => !atoms.includes(j)));
    const at = new Map(atoms.map((i, k) => [i, k]));
    const bonds = s.bonds.flatMap((b) => (at.has(b.a1) && at.has(b.a2) ? [{ ...b, a1: at.get(b.a1)!, a2: at.get(b.a2)! }] : []));
    return { s: { atoms: atoms.map((i) => s.atoms[i]), bonds, attach: [0] }, atoms };
  };
  const held = donors.map((d) => ({ d, ...ligand(d) }));
  const others = (x: (typeof held)[number]) => held.filter((y) => y.d !== x.d && x.atoms.includes(y.d));
  const single = held.filter((x) => !others(x).length);
  const chelate = held.filter((x) => others(x).length === 1);
  if (single.length === 4 && held.length === 4) return ofFour(single, word === "trans");
  if (word !== "trans" || single.length !== 2 || chelate.length !== 4 || !sameStructure(single[0].s, single[1].s) || !chelate.every((x) => sameStructure(x.s, chelate[0].s))) return null;
  const [first, ...rest] = chelate;
  const mate = others(first)[0];
  const [p, q] = rest.filter((x) => x.d !== mate.d);
  return [[single[0].d, single[1].d], [first.d, p.d], [mate.d, q.d]];
}

/**
 * The donors across of four, each of a ligand of its own, by the two that are alike: across from each other where `trans`, else each from
 * one of the other two. Null where no two are alike, or three, or four: the word does not say which it is of.
 */
function ofFour(donors: readonly { d: number; s: GroupStructure }[], trans: boolean): [number, number][] | null {
  const two = donors.filter((x) => donors.filter((y) => sameStructure(x.s, y.s)).length === 2);
  if (!two.length) return null;
  const [a, b] = [two[0], two.find((x) => x !== two[0] && sameStructure(x.s, two[0].s))!];
  const [c, e] = donors.filter((x) => x !== a && x !== b);
  return trans ? [[a.d, b.d], [c.d, e.d]] : [[a.d, c.d], [b.d, e.d]];
}

/** Whether all of `metals` are in one piece by `bonds`. */
function inOnePiece(metals: readonly number[], bonds: readonly StructureBond[]): boolean {
  const seen = new Set([metals[0]]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const b of bonds) {
      const ends = [b.a1, b.a2, ...(b.endpoints ?? [])];
      if (!ends.some((e) => seen.has(e)) || ends.every((e) => seen.has(e))) continue;
      for (const e of ends) seen.add(e);
      grown = true;
    }
  }
  return metals.every((m) => seen.has(m));
}

/** How many donors a complex's part has on its one metal; 0 where it has several, or none. */
function donorsIn(items: readonly Item[]): number {
  if (items.reduce((n, it) => n + (it.kind === "metal" ? it.n : 0), 0) !== 1) return 0;
  return items.reduce((n, it) => n + (it.kind === "ligand" ? it.n * ligandStructure(it.ligand).attach.length : it.kind === "x" ? it.n : 0), 0);
}

/** Whether a complex's part has as many groups by one bond as only an ion has whose charge is not written (`chargeLeftOut`); `brackets`, the part is one in square brackets, by itself. An oxo's metal is judged by its own (./abbreviations `oxoPastHighest`), a nitrosyl is counted with none. */
function ionOfItems(items: readonly Item[], brackets: boolean, groupOf: (label: string) => GroupStructure | null): boolean {
  const metals = items.filter((it) => it.kind === "metal");
  const on = items.filter((it): it is Extract<Item, { kind: "x" }> => it.kind === "x" && it.label !== "NO");
  // (an acid, its hydrogens written first, says its charge: H2PtCl6)
  if (on[0]?.label === "H" && items[0] === on[0]) return false;
  if (metals.length !== 1 || metals[0].n !== 1 || !on.length || on.some((it) => it.label === "O" || it.bridging)) return false;
  const el = metals[0].kind === "metal" ? metals[0].el : "";
  // (nothing else on it, and what these are by: heavier halides, cyanides and thiocyanates, or those and groups bound by a carbon)
  const alone = items.length === on.length + 1;
  const carbon = (label: string) => {
    const s = OF_ONE_ATOM.has(label) ? null : groupOf(label);
    return !!s && s.atoms[s.attach[0] ?? 0].el === "C";
  };
  const only = !alone ? null : on.every((it) => ION_MAKERS.has(it.label)) ? "halides" : on.every((it) => ION_MAKERS.has(it.label) || carbon(it.label)) ? "carbons" : null;
  return chargeLeftOut(el, on.reduce((n, it) => n + it.n, 0), brackets && alone, only);
}

/** The halides, cyanide and thiocyanate a metal's complex ion is of ([PdCl4]2-, [Au(CN)2]-): of each as many as are no compound's (./metalStates `chargeLeftOut`). */
const ION_MAKERS: ReadonlySet<string> = new Set(["Cl", "Br", "I", "CN", "SCN", "NCS"]);

/**
 * How `halides` written behind the brackets of a complex are, where its one metal, flat square in that state, has room for them beside its
 * neutral donors (./metalStates `roomForHalides`): `on` of them on the metal - one of the two of [Pt(NH3)3]Cl2, the other its anion -, and
 * `told` where only one arrangement is - one ligand holding all the other donors ([Rh(cod)]Cl, [Pd(dppe)]Cl2), or three alike
 * ([Rh(PPh3)3]Cl). Null where they are all its anions.
 */
function halidesBehind(items: readonly Item[], halides: Extract<Item, { kind: "x" }>): { on: number; told: boolean } | null {
  const metal = items.find((it) => it.kind === "metal");
  const donors = donorsIn(items);
  if (metal?.kind !== "metal" || !HALIDE_IONS.has(halides.label)) return null;
  const room = roomForHalides(metal.el, donors, halides.n);
  if (!room) return null;
  const on = items.filter((it): it is Extract<Item, { kind: "ligand" }> => it.kind === "ligand");
  if (on.length + 1 !== items.length || on.some((it) => ligandStructure(it.ligand).anionic.some(Boolean) || ligandStructure(it.ligand).haptic?.some((h) => h.atoms.length > 2))) return null;
  return { on: room, told: on.length === 1 && donors > 1 && (on[0].n === 1 || on[0].n === 3) };
}

/**
 * A complex's formula - Pd(PPh3)4, Pd2(dba)3, PdCl2(dppf), Cp2ZrCl2,
 * [Ir(cod)Cl]2, [Rh(cod)2]BF4 - as the structure it stands for, or null for
 * a label that is not one. `groupOf` gives a group bound by one bond (OAc,
 * OTf, Me) as its structure.
 *
 * Each ligand is bound to the metal: a neutral donor by a coordination bond
 * from it, an anionic one, a halide or a group by a covalent bond, a pi
 * system by a haptic bond to its centre. Where there are several metals in
 * one part, the ligands are shared among them in turn: which ligands bridge
 * them, the formula does not say (`untold`: counted by, never drawn so) -
 * unless it is known of the compound (`heldPair`: Mo2(OAc)4, Al2Cl6,
 * Mn2(CO)10), or it marks one with μ: a bridging
 * ligand's donors are bound to the metals in turn, and a bridging halide or
 * group to each of them. A part in brackets is made as many times as its
 * count; what follows the brackets is its counter-anions, each leaving a
 * positive charge on the part's metal. A part of one metal and a halide or
 * group made twice, with no counter-anion - [Ir(cod)Cl]2, [RuCl2(p-cymene)]2,
 * [Pd(allyl)Cl]2 - is the dimer bridged by them: each copy's first halide
 * (or group) bound to the other's metal as well, a carboxylate by its other
 * O - [Pd(OAc)(ppy)]2: each on both metals, as in Mo2(OAc)4. `local` names ligands of
 * the formula's own (a reagent's).
 *
 * A part in brackets with its charge behind them - [Ru(bpy)3]2+, [PtCl4]2- (./formula `chargedBrackets`) - is that ion, its charge on
 * the metal, where a counter-ion leaves it. Of several metals the formula does not say which has it (`untold`); an oxoanion, [MnO4]-,
 * which has it on an O, is read by ./ions.
 *
 * A counter-anion may be written in the brackets with the rest: [Cu(MeCN)4(PF6)] is [Cu(MeCN)4]PF6, where the anion is one that stands
 * apart from a metal (`standsApart`). Any other - a nitrate, a borohydride - may be bound to it, which the formula does not say (`untold`).
 * Such an anion makes what stands before it an ion with no brackets written too: Cu(MeCN)4PF6, Rh(cod)2BF4. Behind the brackets, a triflate
 * or a triflimide is a counter-anion as a halide is ([Cu(MeCN)4]OTf); with none written it is bonded (Cu(MeCN)4OTf), as it may be. Behind a
 * metal of one donor each is on the metal, [Au(PPh3)]Cl being AuCl(PPh3); and so are halides behind a flat square's metal with room for
 * them, [Rh(cod)]Cl being RhCl(cod) - or, where how they lie beside its donors is not told, [Pt(NH3)2]Cl2, the formula stays its words.
 *
 * More groups than the metal has in any compound are a complex ion's, its charge left out - ZnCl4, [Al(OMe)4], PdCl4, [CuCl2] (./metalStates
 * `chargeLeftOut`): the formula stays its words (`untold`). So does a sulfoxide on any metal but platinum, by S or by O, and an ion of a
 * metal and nitrates alone, [Ce(NO3)6]2-, each by one O or by two.
 *
 * How the ligands lie, written first, is kept where it says all of it (`acrossAsSaid`: trans-[Co(en)2Cl2]+), else the formula stays its
 * words (`untold`: cis-[Co(en)2Cl2]+).
 */
export function complexStructure(
  label: string,
  groupOf: (label: string) => GroupStructure | null,
  local: Readonly<Record<string, Ligand>> = {},
  metals: ReadonlySet<string> = TEXT_METAL,
): (GroupStructure & { name: string }) | null {
  // (no metal's symbol in it, no complex: a long label - OTBS forty times,
  // a long chain written out - was read at every length of every part of it,
  // for seconds, before it was found to be none)
  if (!hasMetal(label, metals)) return null;
  const lie = /^(trans|cis|fac|mer)-(.+)$/.exec(label);
  if (lie) {
    const made = complexStructure(lie[2], groupOf, local, metals);
    const pairs = made && acrossAsSaid(made, lie[1]);
    return made && { ...made, ...(pairs ? { arrangements: [{ metal: 0, pairs }] } : { untold: true as const }), name: `${lie[1]}-${made.name}` };
  }
  const ion = chargedBrackets(label);
  const text = ion?.body ?? label;
  // (no part in brackets, no counter-anion it may have: read first with none
  // tried - most of the cost of reading what is no complex - and, where it
  // reads so, again as it always was, a counter-anion making it none)
  // (what each text was read as is kept for the formulas of `TEXT_METAL` alone: Mg is no metal there)
  const names: Names = { groupOf, local, counters: text.includes("[") || APART.test(text), seen: Object.keys(local).length || metals !== TEXT_METAL ? null : readingsOf(groupOf), metals };
  // (a metal's hydroxide, as many as the metal takes)
  const hydroxide = METAL_HYDROXIDE.exec(text);
  if (hydroxide && usualStates(hydroxide[1]).includes(Number(hydroxide[2]))) names.sphere = true;
  let items = itemsOf(text, names);
  if (items && !names.counters) items = itemsOf(text, { ...names, counters: true });
  if (!items || boundPastMost(items)) return null;
  const atoms: SmilesAtom[] = [];
  const bonds: StructureBond[] = [];
  const haptic: { star: number; atoms: number[] }[] = [];
  const axes: Axial[] = [];
  const parts: string[] = [];

  /** Adds `s`'s atoms and bonds, attached to the atom `outside` where it is a group; the index its first atom has now. */
  const add = (s: GroupStructure, outside?: number): number => {
    const at = atoms.length;
    // (a centre's neighbours by index, moved with it)
    atoms.push(...s.atoms.map((a) => movedAtom(a, (i) => i + at, outside)));
    // (a double bond's cis or trans to the metal with it: an alkenyl's)
    for (const b of s.bonds) bonds.push(movedBond(b, (i) => i + at, outside));
    for (const h of s.haptic ?? []) haptic.push({ star: h.star + at, atoms: h.atoms.map((e) => e + at) });
    for (const ax of s.axes ?? []) {
      axes.push({ atoms: [ax.atoms[0] + at, ax.atoms[1] + at], refs: [ax.refs[0] + at, ax.refs[1] + at], sense: ax.sense });
    }
    return at;
  };
  /** `at` bound to the metal: haptically where it is a pi system's star, else as anion, alkylidene or donor. */
  const bind = (metal: number, at: number, anionic: boolean, double = false) => {
    const pi = haptic.find((x) => x.star === at);
    if (pi) bonds.push({ a1: metal, a2: at, order: 1, coordination: true, endpoints: pi.atoms, attach: "all" });
    else if (double) bonds.push({ a1: metal, a2: at, order: 2 });
    else if (anionic) bonds.push({ a1: metal, a2: at, order: 1 });
    else bonds.push({ a1: at, a2: metal, order: 1, coordination: true });
  };

  // each part's first halide or group bound by one bond, by its first metal: the atom of it that a second metal is bound to (a
  // carboxylate's other O)
  const firstX = new Map<number, number>();
  let untold = false;
  /** One part, its metals first: the index of its first metal, or -1. Its words go to `parts` once. */
  const build = (unit: Item[], named: boolean): number => {
    const named0 = parts.length;
    const metals: number[] = [];
    for (const it of unit) {
      if (it.kind !== "metal") continue;
      for (let k = 0; k < it.n; k++) {
        atoms.push({ el: it.el, hs: 0 });
        metals.push(atoms.length - 1);
      }
      parts.push(`${it.n > 1 ? `${it.n} ` : ""}${NAME.get(it.el) ?? it.el}`);
    }
    if (!metals.length) return -1;
    // (an oxo not marked μ in a part of several metals: which metal holds it and which O bridge, the formula does not say - Re2O7 is
    //  O3Re-O-ReO3 - and shared in turn they would give a metal more double bonds than it has: not read)
    if (metals.length > 1 && unit.some((it) => it.kind === "x" && it.label === "O" && !it.bridging)) return -1;
    // (nor a carbon monoxide on one with none known: TsZnCO is an acyl's)
    if (unit.some((it) => it.kind === "metal" && NO_CARBONYL.has(it.el)) && unit.some((it) => it.kind === "ligand" && it.ligand.label === "CO")) return -1;
    if (unit.some((it) => it.kind === "metal" && NO_OXO.has(it.el)) && unit.some((it) => it.kind === "x" && it.label === "O" && !it.bridging) && unit.some((it) => it.kind === "x" && it.label !== "O")) return -1;
    // (two metals held as is known of the compound: four carboxylates each on both, two halides on both, or a bond)
    const held = heldPair(unit, groupOf);
    const between = held === "lantern" ? LANTERNS[atoms[metals[0]].el] : held === "bond" ? { order: 1 } : null;
    if (between) bonds.push({ a1: metals[0], a2: metals[1], ...between });
    let carboxylates = 0;
    let turn = 0;
    for (const it of unit) {
      if (it.kind === "ligand" || it.kind === "x") {
        for (let k = 0; k < it.n; k++) {
          if (held === "lantern" && it.kind === "x") {
            const s = groupOf(it.label)!;
            const [mine, other] = carboxylates++ % 2 ? [metals[1], metals[0]] : metals;
            const at = add(s, mine);
            bind(mine, s.attach[0] + at, true);
            bind(other, carbonylO(s) + at, false);
            continue;
          }
          const first = turn++;
          const metal = metals[first % metals.length];
          if (it.kind === "ligand") {
            const s = ligandStructure(it.ligand, it.descriptor);
            const at = add(s);
            // a bridging one's donors to the metals in turn, from this one
            s.attach.forEach((d, j) =>
              bind(it.bridging ? metals[(first + j) % metals.length] : metal, d + at, s.anionic[j], s.double[j]),
            );
            // a ligand written as an anion (Cp*-) leaves its charge on the metal
            const charge = s.atoms.reduce((q, a) => q + (a.charge ?? 0), 0);
            if (charge && !it.ligand.inner) atoms[metal].charge = (atoms[metal].charge ?? 0) - charge;
          } else {
            const s: GroupStructure = OF_ONE_ATOM.has(it.label)
              ? { atoms: [it.label === HYDROXIDE ? { el: "O", hs: 1 } : { el: it.label, hs: 0 }], bonds: [], attach: [0] }
              : groupOf(it.label)!;
            // (a bridging one is on several metals: a centre on them all states nothing)
            const at = add(s, it.bridging ? undefined : metal);
            const oxo = it.label === "O";
            // (an oxo: M=O - uranyl's O=U=O - or a μ-oxo, M-O-M: bound singly to each)
            bind(metal, s.attach[0] + at, true, oxo && !it.bridging);
            const lends = carbonylO(s);
            if (!oxo && !firstX.has(metals[0])) firstX.set(metals[0], (lends >= 0 ? lends : s.attach[0]) + at);
            // bridging: to each of the others too, as a donor - a μ-oxo by a bond of its own
            if (held === "edge" && k < 2) bind(metals[1 - k], s.attach[0] + at, false);
            if (it.bridging) for (const other of metals) if (other !== metal) bind(other, s.attach[0] + at, oxo);
          }
        }
        const word = it.kind === "ligand" ? `${it.descriptor ? `${it.descriptor}-` : ""}${it.ligand.name}` : it.label === "O" ? "oxo" : it.label === HYDROXIDE ? "hydroxo" : it.label;
        parts.push(`${it.n > 1 ? `${it.n} ` : ""}${it.bridging || (held === "lantern" && it.kind === "x") ? "μ-" : ""}${word}`);
      }
    }
    // (mercury(I): two Hg and two groups each bound by one bond, one on each - Hg2Cl2, Hg2(OAc)2 - is X-Hg-Hg-X, the Hg2 2+ pair bonded,
    //  as a salt of it is read: ./condensed `metalSaltStructure`)
    const xs = unit.filter((it) => it.kind === "x");
    if (
      metals.length === 2 &&
      metals.every((m) => atoms[m].el === "Hg") &&
      unit.every((it) => it.kind === "metal" || it.kind === "x") &&
      xs.reduce((n, it) => n + it.n, 0) === 2 &&
      xs.every((it) => it.kind === "x" && it.label !== "O" && !it.bridging)
    )
      bonds.push({ a1: metals[0], a2: metals[1], order: 1 });
    if (metals.length > 1 && !inOnePiece(metals, bonds)) untold = true;
    if (!named) parts.length = named0;
    return metals[0];
  };

  // (after its brackets, a halide is a counter-anion, the halide's ion: [Ru(bpy)3]Cl2 - not one bound to a metal, read as it is inside them)
  // (and so is a triflate, a sulfonate like it, or a triflimide: [Cu(MeCN)4]OTf - but any of them behind a metal with a single donor, which
  //  holds two: [Au(PPh3)]NTf2 is Au(PPh3)NTf2, bonded, and [Au(PPh3)]Cl, its donor a ligand, AuCl(PPh3))
  const [first, behind] = items;
  if (items.length === 2 && first.kind === "unit" && first.n === 1 && behind.kind === "x" && behind.n === 1 && donorsIn(first.items) === 1 && (!HALIDE_IONS.has(behind.label) || first.items.some((it) => it.kind === "ligand")))
    items = [{ ...first, items: [...first.items, behind] }];
  // (and a halide behind a flat square's metal with room for it: [Rh(cod)]Cl is RhCl(cod), [Rh(cod)2]Cl a salt, and [Pt(NH3)3]Cl2 is [PtCl(NH3)3]Cl)
  const room = items.length === 2 && first.kind === "unit" && first.n === 1 && behind.kind === "x" ? halidesBehind(first.items, behind) : null;
  if (room && first.kind === "unit") {
    items = [{ ...first, items: [...first.items, { ...behind, n: room.on }] }, ...(room.on < behind.n ? [{ ...behind, n: behind.n - room.on }] : [])];
    if (!room.told) untold = true;
  }
  const units = items.filter((it): it is Extract<Item, { kind: "unit" }> => it.kind === "unit");
  if (units.length)
    items = items.map((it) => {
      if (it.kind !== "x") return it;
      const anion = HALIDE_IONS.has(it.label) ? halideIon(it.label) : OF_ONE_ATOM.has(it.label) ? null : sulfonylAnion(groupOf(it.label)!);
      return anion ? { kind: "counter", ion: anion, name: `${it.label}\u207b`, n: it.n } : it;
    });
  const loose = items.filter((it) => it.kind !== "unit" && it.kind !== "counter");
  const counters = items.filter((it): it is Extract<Item, { kind: "counter" }> => it.kind === "counter");
  // in brackets: the part, and after them its counter-anions only
  if (units.length && loose.length) return null;
  // (or a complex ion written with no brackets about it, a ligand on its one metal, beside no more anions than the metal's charge may be, of a
  //  kind no metal binds: Cu(MeCN)4PF6, Pd(MeCN)4(BF4)2)
  if (counters.length && !units.length) {
    const metal = loose.find((it) => it.kind === "metal");
    if (ion || metal?.kind !== "metal" || !donorsIn(loose) || !loose.some((it) => it.kind === "ligand") || !counters.every((c) => standsApart(c.ion))) return null;
    if (counters.reduce((n, c) => n + c.n, 0) > Math.max(...usualStates(metal.el))) return null;
  }
  // a metal on its own, or metals only, is no complex
  const holds = (its: Item[]): boolean => its.some((it) => it.kind === "ligand" || it.kind === "x" || (it.kind === "unit" && holds(it.items)));
  // (or an ion of a metal and nitrates alone, its charge written: [Ce(NO3)6]2-)
  const anionsAlone = !!ion && units.length === 1 && units[0].items.every((it) => it.kind === "metal" || it.kind === "counter") && units[0].items.some((it) => it.kind === "counter") && units[0].items.some((it) => it.kind === "metal");
  if (!holds(items) && !anionsAlone) return null;
  if (anionsAlone) untold = true;
  if (!ion && !counters.length) for (const part of units.length ? units.map((u) => u.items) : [loose]) if (ionOfItems(part, units.length === 1 && units[0].n === 1, groupOf)) untold = true;
  const sulfoxides = [...loose, ...units.flatMap((u) => u.items)];
  if (sulfoxides.some((it) => it.kind === "ligand" && it.ligand === SULFOXIDE) && sulfoxides.some((it) => it.kind === "metal" && it.el !== "Pt")) untold = true;
  // (a counter-anion in the brackets, beside the ion as one behind them is)
  const inside = units.flatMap((u) => u.items.flatMap((it) => (it.kind === "counter" ? [{ ...it, n: it.n * u.n }] : [])));
  if (inside.length && (units.length > 1 || units[0].n > 1 || !inside.every((c) => standsApart(c.ion)))) untold = true;
  counters.push(...inside);
  const firsts: number[] = [];
  for (const written of units.length ? units : [{ kind: "unit" as const, items: loose, n: 1 }]) {
    // ([Rh(OAc)2]2 is Rh2(OAc)4: a part made twice, written as one of two metals where it is known how those are held)
    const twice = written.n === 2 && !counters.length ? written.items.map((it) => ({ ...it, n: it.n * 2 })) : null;
    const u = twice && heldPair(twice, groupOf) ? { ...written, items: twice, n: 1 } : written;
    const at = parts.length;
    const made: number[] = [];
    for (let k = 0; k < u.n; k++) {
      const first = build(u.items, k === 0);
      if (first < 0) return null;
      made.push(first);
    }
    firsts.push(...made);
    // a dimer of one metal each, a halide or group on it and no
    // counter-anion: bridged by those, each copy's first to the other's metal
    const oneMetal = u.items.filter((it) => it.kind === "metal").reduce((n, it) => n + it.n, 0) === 1;
    const bridged = u.n === 2 && oneMetal && !counters.length && made.every((m) => firstX.has(m));
    if (bridged) {
      bind(made[1], firstX.get(made[0])!, false);
      bind(made[0], firstX.get(made[1])!, false);
    }
    // a hexamer of one metal each, a hydride on it and no counter-anion -
    // [CuH(PPh3)]6, Stryker's reagent - the octahedral cluster such
    // hydrides make: the metals its corners, in contact along its edges,
    // each copy's hydride bridging an edge of the face its metal is on,
    // from its metal to the next on that face (μ2-H): the edges of two
    // opposite faces, as neutron diffraction places them (Bennett et al.,
    // Inorg. Chem. 2014, 53, 2963, Figure 1)
    const cluster =
      u.n === 6 && oneMetal && !counters.length && made.every((m) => firstX.has(m) && atoms[firstX.get(m)!].el === "H");
    if (cluster) {
      for (const [p, q] of OCTAHEDRON_EDGES) bonds.push({ a1: made[p], a2: made[q], order: 1 });
      made.forEach((m, k) => bind(made[(k + 2) % 6], firstX.get(m)!, false));
    }
    // (copies with a counter-ion beside them are as many ions, as they are written)
    if (u.n > 1 && units.length === 1 && !counters.length && !inOnePiece(made, bonds)) untold = true;
    // a part made twice: 2 × (its words), and what bridges them
    if (u.n > 1) {
      const x = u.items.find((it): it is Extract<Item, { kind: "x" }> => it.kind === "x" && it.label !== "O");
      const how = cluster ? ", an octahedron bridged by H" : bridged && x ? ` bridged by ${x.label}` : "";
      parts.splice(at, parts.length - at, `${u.n} × (${parts.slice(at).join(", ")})${how}`);
    }
  }
  if (ion) {
    // (one metal, or none is said to have the charge; an oxoanion's is on its O)
    const held = units[0].items;
    if (ion.charge < 0 && held.every((it) => it.kind === "metal" || (it.kind === "x" && it.label === "O"))) return null;
    if (held.reduce((n, it) => n + (it.kind === "metal" ? it.n : 0), 0) > 1) untold = true;
    atoms[firsts[0]].charge = (atoms[firsts[0]].charge ?? 0) + ion.charge;
    parts.push(chargeText(ion.charge));
  }
  let turn = 0;
  for (const c of counters) {
    for (let k = 0; k < c.n; k++) {
      add(c.ion);
      const metal = firsts[turn++ % firsts.length];
      atoms[metal].charge = (atoms[metal].charge ?? 0) + 1;
    }
    parts.push(`${c.n > 1 ? `${c.n} ` : ""}${c.name}`);
  }
  return { atoms, bonds, attach: [], ...(haptic.length ? { haptic } : {}), ...(axes.length ? { axes } : {}), ...(untold ? { untold } : {}), name: parts.join(", ") };
}
