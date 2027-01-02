import { CLASS } from "../perception/locantGroups";
import type { IdentityInput } from "../identity";

/**
 * The roads to a preferred name: each kind of parent, ending, prefix, charge, hand and whole name that is known to give the form the recommendations prefer, with its rule.
 * A name is said to be the preferred one only where every part of it was written by one of them. The key of a part is read from the structure, so a kind nobody thought
 * of has a key that stands nowhere here, and its name is given without the claim.
 */
type Links = readonly { to: number; order: number }[];
type Atoms = IdentityInput["atoms"];

const BOND = ["", "-", "=", "#"];
const sign = (charge?: number) => (charge ? (charge > 0 ? "+" : "-") : "");

/** The kind of a prefix held by atom x: what it hangs on, the bond, its atom, and what that atom holds (of a carbon only what it has a double or triple bond to, and the heteroatoms beside that). */
export function prefixKind(atoms: Atoms, near: readonly Links[], x: number, from: number, ring: boolean): string {
  const at = atoms[x];
  const start = `${atoms[from].el}${BOND[near[x].find((n) => n.to === from)!.order]}${at.el}${sign(at.charge)}`;
  if (ring) return `${start} ring`;
  const others = near[x].filter((n) => n.to !== from);
  const held = at.el !== "C" || others.some((n) => n.order > 1 && atoms[n.to].el !== "C") ? others.filter((n) => at.el !== "C" || atoms[n.to].el !== "C") : [];
  return `${start}(${held.map((n) => `${n.order > 1 ? BOND[n.order] : ""}${atoms[n.to].el}${sign(atoms[n.to].charge)}${atoms[n.to].el === "O" && n.order === 1 && atoms[n.to].hs ? "H" : ""}`).sort().join()})`;
}

/** The kind of an atom with a charge: its bonds, and what its one neighbour has a double bond to. */
export function chargeKind(atoms: Atoms, near: readonly Links[], x: number): string {
  const [only, more] = near[x];
  const behind = only && !more ? near[only.to].filter((n) => n.to !== x && n.order > 1 && atoms[n.to].el !== "C").map((n) => `${BOND[n.order]}${atoms[n.to].el}`).sort()[0] ?? "" : "";
  return `${atoms[x].el}${sign(atoms[x].charge)}${Math.abs(atoms[x].charge ?? 0) > 1 ? Math.abs(atoms[x].charge!) : ""}(${near[x].map((n) => `${n.order > 1 ? BOND[n.order] : ""}${atoms[n.to].el}${sign(atoms[n.to].charge)}`).sort().join()}${behind})`;
}

const NAMES = new Map(Object.entries(CLASS).map(([name, rank]) => [rank as number, name]));
export const endKind = (rank: number, ring: boolean): string => `${NAMES.get(rank) ?? rank} on ${ring ? "ring" : "chain"}`;

/** Kinds by the rule they stand on. */
type Roads = Readonly<Record<string, readonly string[]>>;
/** (see `prefixKind`) */
const PREFIX: Roads = {
  "P-44.1.2.1": ["Si-O(C)"],
  "P-61.3.2.1": ["B-Cl()"],
  "P-15.2.1.1": ["F-C(=O)", "Cl-C(=O)", "Br-C(=O)", "I-C(=O)"],
  "P-61.8": ["F-S(=O,=O,C)", "Cl-S(=O,=O,C)"],
  "P-15.2.2": ["N-O()"],
  "P-62.4": ["N-O(C)"],
  "P-51.2.1": ["N-Cl()"],
  "P-35.2.1": ["C-N(=C)"],
  "P-59.1.9": ["C-N(=O)"],
  "P-61.4": ["C-Si(C,C,C)", "O-Si(C,C,C)"],
  "P-68.1.5.2.3": ["C-B(OH,OH)"],
  "P-14.3.4.4": ["Si-Cl()"],
  "P-67.1.2.4.1.1": ["B-C()", "B-C ring"],
  "P-63.2.2.1.1": ["C-O(Si)"],
  "P-61.3.1": ["C-F()", "C-Cl()", "C-Br()", "C-I()"],
  "P-29.3.2.1": ["C-C()", "C=C()"],
  "P-29.3.4": ["C-C ring", "C=C ring"],
  "P-29.3.3": ["C-N ring"],
  "P-15.2.3": ["C-C(#N)"],
  "P-34.2.1.1": ["C-C(=N,N)"],
  "P-13.2.2.2": ["C-C(=O)"],
  "P-34.2.1.3": ["C-C(=O,N)", "N-C(=O,N)"],
  "P-65.6.3.2.3": ["C-C(=O,O)"],
  "P-65.1.2.2.3": ["C-C(=O,OH)"],
  "P-62.2": ["C-N()", "C-N(C)", "C-N(C,C)"],
  "P-66.1.1.4.3": ["C-N(S)", "C-N(C,S)"],
  "P-73.6": ["C-N+()", "C-N+(C)", "C-N+(C,C)", "C-N+(C,C,C)"],
  "P-61.5.1": ["C-N+(=O,O-)", "C-N(=O,=O)"],
  "P-63.1": ["C-O()"],
  "P-63.2.2.2": ["C-O(C)"],
  "P-63.4.2": ["C-O(OH)"],
  "P-65.3.2.3": ["C-S(=O,=O,N)"],
  "P-16.2.5": ["C-S(=O,C)"],
  "P-65.3.2.2.2": ["C-S(=O,=O,C)"],
  "P-63.2.5": ["C-S(C)"],
  "P-63.1.5": ["C-S()"],
  "P-62.3.1.3": ["C=N(C)"],
  "P-62.3.1.2": ["C=N()"],
  "P-65.1.3.3.2": ["C=N(OH)"],
  "P-64.5": ["C=O()"],
  "P-64.6.1": ["C=S()"],
  "P-45.2.1": ["N-C()", "N-C ring", "N=C()", "N=C ring"],
  "P-16.2.4.1": ["N-C(=O)"],
  "P-66.1.1.3.1": ["N-S(=O,=O,C)"],
  "P-65.6.3.3.2.1": ["O-C()", "O-C ring"],
  "P-65.6.3.3.6": ["O-C(=O)", "O-C(=O,N)"],
  "P-13.1": ["P-C()", "P-C ring"],
  "P-67.1.2.6": ["P-N ring", "P-N(C)", "P-N(C,C)"],
  "P-68.2.2": ["Pb-C()", "Si-C()", "Si-C ring", "Sn-C()", "Ge-C()"],
  "P-65.6.3.3.7.1": ["S-C()", "S-C ring"],
  "P-35.5.1": ["S-C(=O)"],
};
/** A retained parent stands on the rule of its own row in ./table. */
const PARENT: Roads = {
  "P-13.2.1.1": ["ring large"],
  "P-31.1.4": ["chain"],
  "P-51.4.1": ["chain hetero"],
  "P-22.1": ["ring"],
  "P-22.2": ["ring hetero"],
  "P-31.2.3.3.1": ["ring hetero hydro", "ring hydro"],
  "P-31.1.4.3.4": ["ring hetero added", "ring hetero hydro added", "fused added", "fused hydro added", "fused hetero added", "fused hetero hydro added", "spiro hetero added"],
  "P-22.2.3": ["ring hetero large"],
  "P-25.1": ["fused"],
  "P-25.2.1": ["fused hetero"],
  "P-31.1.4.2.4": ["fused hydro", "fused hetero hydro"],
  "P-23.2": ["cage"],
  "P-23.3": ["cage hetero"],
  "P-24.2": ["spiro"],
  "P-24.2.4": ["spiro hetero", "spiro hetero hydro"],
  "P-28.2.1": ["rings in a row"],
  "P-28.2.3": ["rings in a row hetero", "rings in a row hydro", "rings in a row hetero hydro"],
  "P-68.2.2": ["atom Si", "atom Ge", "atom Sn", "atom Pb"],
  "P-21.1.1.1": ["atom C", "atom N", "atom P", "atom S", "atom O"],
};
/** (see `endKind`) */
const END: Roads = {
  "P-65.1.2": ["carboxylicAcid on chain", "carboxylicAcid on ring"],
  "P-65.1.4": ["peroxyAcid on chain", "peroxyAcid on ring"],
  "P-65.1.3.1": ["imidicAcid on chain", "imidicAcid on ring"],
  "P-65.3.1": ["sulfonicAcid on chain", "sulfonicAcid on ring", "sulfinicAcid on chain", "sulfinicAcid on ring"],
  "P-65.2.1": ["carbonicAcid on chain", "carbonicAcid on ring"],
  "P-65.6.3.2.1": ["carboxylicEster on chain", "carboxylicEster on ring", "sulfonateEster on chain", "sulfonateEster on ring"],
  "P-65.6.3.3.7.1": ["thioEster on chain", "thioEster on ring"],
  "P-65.6.3.3.7.2.1": ["carbonicEster on chain", "carbonicEster on ring"],
  "P-66.1.1.1": ["carboxamide on chain", "carboxamide on ring"],
  "P-66.1.4.1.1": ["thioAmide on chain", "thioAmide on ring"],
  "P-66.3.1": ["hydrazide on chain", "hydrazide on ring"],
  "P-66.1.1.2": ["sulfonamide on chain", "sulfonamide on ring"],
  "P-66.1.6.1.1": ["urea on chain", "urea on ring"],
  "P-66.4.1.1": ["amidine on chain", "amidine on ring"],
  "P-66.5.1.1": ["nitrile on chain", "nitrile on ring"],
  "P-66.6.1.1.1": ["aldehyde on chain", "aldehyde on ring"],
  "P-64.2.2.1": ["ketone on chain", "ketone on ring"],
  "P-64.6.1": ["thioketone on chain", "thioketone on ring"],
  "P-63.1.2": ["hydroxy on chain", "hydroxy on ring"],
  "P-63.1.5": ["thiol on chain", "thiol on ring"],
  "P-62.2.1.2": ["amine on chain", "amine on ring"],
  "P-62.3.1.1": ["imine on chain", "imine on ring"],
};
/** (see `chargeKind`) */
const CHARGE: Roads = {
  "P-16.2.5": ["Na+()"],
  "P-62.6.1 ": ["Cl-()", "Br-()", "I-()"],
  "P-67.1.3.2": ["N+(=O,O,O-)"],
  "P-73.1.1.1": ["N+()", "N+(C)", "N+(C,C)", "N+(C,C,C)", "N+(C,C,C,C)", "P+(C,C,C,C)", "S+(C,C,C)"],
  "P-73.1.2.1": ["N+(=C,C)"],
  "P-62.6.1": ["N+(=C)", "Cl-()", "Br-()", "I-()"],
  "P-65.1.2.2.3": ["N+(=C,C,C)"],
  "P-61.5.1": ["N+(=O,C,O-)", "O-(N+=O)"],
  "P-62.5": ["N+(C,C,C,O-)", "O-(N+)"],
  "P-63.8.1": ["O-(C)", "S-(C)", "K+()", "Li+()", "Ca+2()", "Mg+2()"],
  "P-72.2.2.2": ["O-(C=O)", "O-(S=O)", "O-(P=O)", "S-(C=S)"],
};
/** Centres by their atom, double bonds by their two. */
const HAND: Roads = {
  "P-93.3.1": ["C"],
  "P-93.4.2.1.1": ["C=C"],
  "P-93.4.2.1.3": ["N=N"],
  "P-93.4.2.1.2": ["C=N"],
  "P-93.3.4.1": ["S"],
  "P-93.2.4": ["P"],
};
/** How the whole name is put together; a parent of P, S and their kin stands by its word. */
const WHOLE: Roads = {
  "P-12.2": ["atom parent phosphate"],
  "P-13.2.2.1": ["atom parent phosphinate", "atom parent phosphonic acid"],
  "P-16.5.1.3.1": ["atom parent phosphinic acid"],
  "P-65.6.2.3.2": ["atom parent phosphonate"],
  "P-12.1": ["atom parent phosphite"],
  "P-67.1.1.1": ["atom parent boronic acid"],
  "P-21.2.3.1": ["atom parent disiloxane"],
  "P-67.1.2.6.1": ["atom parent phosphoric triamide", "atom parent sulfuric diamide"],
  "P-93.2.4": ["atom parent phosphorothioate"],
  "P-67.1.3.2": ["atom parent sulfate"],
  "P-14.8.1": ["atom parent λ5-phosphanone"],
  "P-65.7.1": ["anhydride"],
  "P-65.5.1": ["two halides", "halide"],
  "P-65.5.2.1": ["pseudohalide"],
  "P-65.1.7.2.2": ["imidoyl halide"],
  "P-65.6.3.3.3.1": ["esters of one diol"],
  "P-65.6.3.3.3.2": ["different esters of one diol"],
  "P-51.3": ["multiplied"],
  "P-62.5": ["oxide"],
  "P-31.1.4.1": ["no suffix"],
  "P-31.1.3": ["suffix"],
  "P-65.6.3.2.1": ["ester ester", "ester sulfur acid"],
  "P-65.6.3.3.7.1": ["ester thio"],
  "P-65.6.3.3.7.2.1": ["ester carbonic"],
  "P-73.1": ["ion"],
  "P-65.6.2": ["salt"],
  "P-93.1.3": ["racemate"],
  "P-82.2.1": ["isotopes"],
};

export const ROADS = { prefix: PREFIX, parent: PARENT, end: END, charge: CHARGE, hand: HAND, whole: WHOLE };
const RULES: Readonly<Record<keyof typeof ROADS, ReadonlyMap<string, string>>> = Object.fromEntries(Object.entries(ROADS).map(([table, roads]) => [table, new Map(Object.entries(roads).flatMap(([rule, kinds]) => kinds.map((k) => [k, rule])))])) as never;

/** The rule a part of this kind stands on, or none: then the name is not said to be the preferred one. */
export const onRoad = (table: keyof typeof ROADS, kind: string): boolean => RULES[table].has(kind);
