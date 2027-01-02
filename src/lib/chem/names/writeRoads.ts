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

/** Kinds by the rule they stand on: a rule is listed for a kind only where its text marks a name with a part of this very kind as preferred, or settles it in a plain sentence. */
type Roads = Readonly<Record<string, readonly string[]>>;
/** (see `prefixKind`) */
const PREFIX: Roads = {
  "P-13.2.2.2": ["C-C(=O)"],
  "P-14.3.4.4": ["Si-Cl()", "Si=C()"],
  "P-14.6": ["C-Si(C)", "C-Si(C,N)", "Si-N()"],
  "P-15.2.1.1": ["Cl-C(=O)"],
  "P-15.2.2": ["N-O()"],
  "P-15.2.3": ["C-C(#N)"],
  "P-16.2.5": ["C-S(=O,C)"],
  "P-44.1.1": ["C-Si()"],
  "P-44.1.2.1": ["N-Si(C,C,C)", "P-Si()", "Si-O(C)"],
  "P-45.2.1": ["N-C ring", "N-C()"],
  "P-45.2.3": ["Se-C ring"],
  "P-51.2.1": ["N-Cl()"],
  "P-59.1.9": ["C-N(=O)"],
  "P-61.2.2": ["C-C ring"],
  "P-61.2.3": ["C-C()", "C=C()"],
  "P-61.3.1": ["C-Br()", "C-Cl()", "C-F()", "C-I()"],
  "P-61.3.2.1": ["B-Cl()", "Ge-F()", "Ge=C()"],
  "P-61.5.1": ["C-N(=O,=O)", "C-N+(=O,O-)", "Si-N+(=O,O-)"],
  "P-61.7": ["C-N(=N+)"],
  "P-61.8": ["C-N(=C)", "Cl-S(=O,=O,C)", "Si-N(=C)"],
  "P-61.9": ["C-N+(#C-)"],
  "P-62.2.3": ["C-N(C)", "C-N(C,C)"],
  "P-62.2.4.1.3": ["C-N()"],
  "P-62.3.1.1": ["N=C()"],
  "P-62.3.1.2": ["C=N()"],
  "P-62.4": ["N-O(C)"],
  "P-63.1.4": ["C-O()", "C-P(OH)", "P-O()"],
  "P-63.1.5": ["C-S()"],
  "P-63.2.2.1.1": ["C-O(Si)"],
  "P-63.2.4.1": ["C-O(C)"],
  "P-63.2.5": ["C-S(C)", "C-Se(C)", "S-C ring", "Se-C()"],
  "P-63.3.1": ["C-O(O)", "C-S(S)"],
  "P-63.4.2.2": ["C-O(OH)"],
  "P-63.7": ["C-Si(O,O,O)"],
  "P-64.2.2.4": ["C=C ring"],
  "P-64.3.2": ["C-N ring", "C-Si(C,C,C)"],
  "P-64.5.1": ["C=O()"],
  "P-64.6.1": ["C=S()"],
  "P-65.1.2.2.3": ["C-C(=O,OH)"],
  "P-65.1.3.3.2": ["C=N(OH)"],
  "P-65.1.5.1": ["C-C(=O,S)"],
  "P-65.3.2.1": ["C-S(=O,=O,OH)"],
  "P-65.4.1": ["C-S(=O,=O,C)"],
  "P-65.5.1": ["Br-C(=O)", "Cl-S(=O,C)", "F-C(=O)", "F-S(=O,=O,C)", "I-C(=O)"],
  "P-65.6.3.1.2": ["O-Si(C,C,C)"],
  "P-65.6.3.2.3": ["O-C(=O,O)"],
  "P-65.6.3.3.2.1": ["O-C()"],
  "P-65.6.3.3.5": ["C-C(=O,O)"],
  "P-65.6.3.3.6": ["O-C(=O)"],
  "P-65.6.3.3.7.1": ["S-C()"],
  "P-65.6.3.4.1": ["O-N ring"],
  "P-65.7.6.4.2": ["S-C(=O)"],
  "P-66.1.1.4.1.1": ["C-C(=O,N)"],
  "P-66.1.1.4.2": ["C-S(=O,=O,N)"],
  "P-66.1.1.4.3": ["As-C ring", "C-N(S)"],
  "P-66.1.1.4.4": ["C=N(S)", "N-C(=O)", "N-S(=O,=O,C)"],
  "P-66.1.1.4.5.1": ["C=N(C)"],
  "P-66.1.6.1.1.3": ["N-C(=O,N)"],
  "P-66.2.1": ["N-Br()"],
  "P-66.4.1.2.1.3": ["N-C(=N,N)"],
  "P-66.4.1.3.1": ["C-C(=N,N)"],
  "P-67.1.1.2": ["P-C()"],
  "P-67.1.2.5.1": ["P-C ring"],
  "P-67.1.2.5.2": ["B-Br()", "B-C ring"],
  "P-67.1.3.2": ["O-C ring"],
  "P-67.1.4.1.1.2": ["C-P(=O,C)"],
  "P-67.1.4.1.1.3": ["C-P(=O,C,C)"],
  "P-67.1.4.1.1.5": ["C-P(=O,O,O)", "C-P(=O,O,OH)", "O-P(=O,O,O)"],
  "P-67.1.4.1.1.6": ["O-P(O,O)"],
  "P-67.1.4.1.3": ["C-O(P)", "C-S(P)", "O-P(=O,OH,OH)", "P-O(C)", "S-P(=O,O,O)"],
  "P-67.1.4.3.3": ["N-N+(=O,O-)"],
  "P-67.1.4.4.2": ["C-O(S)", "O-S(=O,=O,N)", "O-S(=O,=O,OH)"],
  "P-67.1.5.1": ["C-P(=O,OH,OH)"],
  "P-68.1.4.1": ["B-C()"],
  "P-68.1.5.2.1": ["B-S(C)"],
  "P-68.1.5.2.3": ["B-F()", "C-B ring", "C-B(C,C)", "C-B(OH,OH)", "Si-B(F,F)"],
  "P-68.2.5": ["Si-N(C)"],
  "P-68.2.6.1": ["Ge-C()", "Si-C ring", "Si-C()"],
  "P-68.2.6.2": ["C-Ge(C,C,C)", "C-Ge(O,O,O)", "Ge-O(C)", "Sn-C()"],
  "P-68.3.1.1.1.5": ["C-N(OH)", "C-O(N)", "O-N()"],
  "P-68.3.1.1.1.6": ["N-S()"],
  "P-68.3.1.1.2": ["C-C(=N)", "C=N(O)"],
  "P-68.3.1.2.3.2": ["N=C ring"],
  "P-68.3.2.3.2.1": ["As-C()", "Sb-C()"],
  "P-68.3.2.3.2.2": ["C-P()", "C-P(C,C)"],
  "P-68.4.3.8": ["S=N(C)"],
  "P-69.1": ["Pb-C()"],
  "P-73.1.2.1": ["P=C()"],
  "P-73.7": ["C-N+()", "C-S+(C,C)"],
  "P-92.2.1.1.1": ["C-Ge()"],
};
/** A retained parent stands on the rule of its own row in ./table. */
const PARENT: Roads = {
  "P-13.2.1.1": ["ring large"],
  "P-14.7.2": ["fused added", "ring hetero added"],
  "P-22.2.1": ["ring hetero"],
  "P-22.2.3.1": ["ring hetero large"],
  "P-23.2.3": ["cage"],
  "P-23.3.1": ["cage hetero"],
  "P-25.1.1": ["fused"],
  "P-25.2.1": ["fused hetero"],
  "P-28.2.1": ["rings in a row"],
  "P-28.2.3": ["rings in a row hetero"],
  "P-31.1.5.2.1": ["rings at one atom", "rings at one atom hetero"],
  "P-31.2.3.1": ["ring hetero hydro"],
  "P-31.2.3.3.1": ["fused hetero hydro"],
  "P-31.2.3.3.2": ["fused hydro"],
  "P-31.2.3.3.3": ["rings at one atom hetero hydro", "rings at one atom hydro"],
  "P-31.2.3.3.5.1": ["rings in a row hydro"],
  "P-54.3": ["rings in a row hetero hydro"],
  "P-61.2.2": ["ring"],
  "P-61.2.3": ["chain"],
  "P-64.2.2.3": ["fused hydro added"],
  "P-64.3.1": ["fused hetero added"],
  "P-64.3.2": ["fused hetero hydro added"],
  "P-68.3.1.2.1": ["chain hetero"],
};
/** (see `endKind`) */
const END: Roads = {
  "P-15.5.3.4.1": ["thioAcid on ring"],
  "P-56.1": ["hydroperoxide on chain"],
  "P-62.2.1.2": ["amine on chain", "amine on ring"],
  "P-62.3.1.1": ["imine on chain", "imine on ring"],
  "P-63.1.2": ["hydroxy on chain", "hydroxy on ring"],
  "P-63.1.5": ["thiol on chain", "thiol on ring"],
  "P-63.4.1": ["hydroperoxide on ring"],
  "P-64.2.2.1": ["ketone on chain"],
  "P-64.2.2.2.1": ["ketone on ring"],
  "P-64.6.1": ["thioketone on chain", "thioketone on ring"],
  "P-65.1.2": ["carboxylicAcid on chain"],
  "P-65.1.2.2.2": ["carboxylicAcid on ring"],
  "P-65.1.3.1.1": ["imidicAcid on chain", "imidicAcid on ring"],
  "P-65.1.4.1": ["peroxyAcid on chain", "peroxyAcid on ring"],
  "P-65.1.5.1": ["thioAcid on chain"],
  "P-65.2.1.1": ["carbonicAcid on chain"],
  "P-65.3.1": ["sulfinicAcid on chain", "sulfonicAcid on chain", "sulfonicAcid on ring"],
  "P-65.3.1.5": ["sulfinamide on chain"],
  "P-65.6.2.1": ["sulfinicAcid on ring"],
  "P-65.6.3.2.1": ["carboxylicEster on chain", "carboxylicEster on ring", "sulfonateEster on chain", "sulfonateEster on ring"],
  "P-65.6.3.3.7.1": ["imidicEster on chain", "imidicEster on ring", "peroxyEster on chain", "peroxyEster on ring", "thioEster on chain", "thioEster on ring"],
  "P-65.6.3.3.7.2.1": ["carbonicEster on chain"],
  "P-66.1.1.1.1.1": ["carboxamide on chain"],
  "P-66.1.1.1.1.3": ["carboxamide on ring"],
  "P-66.1.1.2": ["sulfonamide on chain"],
  "P-66.1.1.3.1.1": ["sulfonamide on ring"],
  "P-66.1.4.1.1": ["thioAmide on ring"],
  "P-66.1.6.1.1.2": ["urea on chain"],
  "P-66.3.1.1": ["hydrazide on chain", "hydrazide on ring", "sulfonohydrazide on chain", "sulfonohydrazide on ring", "sulfinohydrazide on chain", "sulfinohydrazide on ring"],
  "P-66.4.1.1": ["amidine on chain", "amidine on ring"],
  "P-66.4.1.2.1.2": ["guanidine on chain"],
  "P-66.5.1.1.1": ["nitrile on chain"],
  "P-66.5.1.1.3": ["nitrile on ring"],
  "P-66.6.1.1.1": ["aldehyde on chain"],
  "P-66.6.1.1.3": ["aldehyde on ring"],
  "P-68.3.1.2.5": ["thioAmide on chain"],
  "P-93.3.4.1": ["sulfinateEster on ring"],
};
/** (see `chargeKind`) */
const CHARGE: Roads = {
  "P-13.3.5": ["C-(#O+)", "O+(#C-)"],
  "P-16.2.5": ["Na+()"],
  "P-51.2.1": ["N+(=C,Cl,O-)"],
  "P-61.5.1": ["N+(=O,C,O-)", "N+(=O,O-,Si)", "O-(N+=O)"],
  "P-61.7": ["N+(=N,=N-)", "N-(=N+=N)"],
  "P-61.9": ["C-(#N+)", "N+(#C-,C)"],
  "P-62.5": ["N+(C,C,C,O-)", "O-(N+)"],
  "P-62.6.1": ["Br-()", "Cl-()", "I-()", "N+(=C,C)", "N+(C)", "N+(C,C)", "N+(C,C,C)"],
  "P-63.8.1": ["Li+()", "O-(C)"],
  "P-63.8.3": ["S-(C)"],
  "P-65.1.2.2.3": ["N+(=C,C,C)"],
  "P-65.6.2.1": ["Ca+2()", "K+()", "N+()", "S-(C=S)"],
  "P-67.1.2.6.3": ["N+(=O,N,O-)"],
  "P-67.1.3.1": ["O-(As=O)"],
  "P-67.1.3.2": ["N+(=O,O,O-)"],
  "P-68.1.4.1": ["O-(B)"],
  "P-68.3.1.3.3.1": ["N+(=N,C,O-)", "O-(N+=N)"],
  "P-72.2.1": ["C-()", "N-(C)"],
  "P-72.2.2.1": ["C-(#C)", "C-(C)", "C-(C,C)", "C-(C,C,C)", "P-(C)", "P-(C,C)"],
  "P-72.2.2.2.1.1": ["O-(C=N)", "O-(C=S)", "O-(O)", "O-(S=O)", "S-(C=O)"],
  "P-72.2.2.2.1.2": ["O-(C=O)", "O-(P=O)"],
  "P-72.2.2.2.2": ["O-(N)", "O-(N=C)"],
  "P-72.2.2.2.3": ["N-(C,C)"],
  "P-72.3": ["B-(C,C,C)", "B-(C,C,C,C)"],
  "P-73.1.1.1": ["N+(C,C,C,C)", "P+(C,C,C,Cl)", "S+(C,C)"],
  "P-73.1.1.2": ["O+(C,C,C)", "S+(C,C,C)"],
  "P-73.1.2.1": ["N+(=C)", "O+(=C)", "O+(=C,C)"],
  "P-73.2.2.3": ["N+(#N,C)"],
  "P-73.3.2": ["S+(=C,C)"],
  "P-73.4": ["As+(C,C,C,C)"],
  "P-73.5.1.1": ["P+(C)"],
  "P-74.2.2.1.9": ["N+(=C,C,O-)"],
  "P-93.5.4.1": ["P+(C,C,C,C)"],
};
/** Centres by their atom, double bonds by their two. */
const HAND: Roads = {
  "P-31.2.4.3": ["C=N"],
  "P-93.2.2": ["N+", "P+"],
  "P-93.2.4": ["P"],
  "P-93.2.6": ["Si"],
  "P-93.3.4.1": ["S"],
  "P-93.4.2.1.1": ["C=C"],
  "P-93.4.2.1.3": ["N=N"],
  "P-93.5.1.1.1": ["C"],
};
/** How the whole name is put together; a parent of P, S and their kin stands by its word. */
const WHOLE: Roads = {
  "P-12.1": ["atom parent phosphite"],
  "P-12.2": ["atom parent phosphate"],
  "P-13.2.2.1": ["atom parent phosphinate", "atom parent phosphonic acid"],
  "P-16.3.6": ["several esters of an oxoacid"],
  "P-16.5.1.3.1": ["atom parent phosphinic acid"],
  "P-16.7.1": ["atom parent disiloxane"],
  "P-31.1.4.1": ["no suffix"],
  "P-51.3.1": ["multiplied"],
  "P-61.3.2.2": ["atom parent phosphinous chloride"],
  "P-62.5": ["oxide of the whole"],
  "P-64.2.2.1": ["suffix"],
  "P-64.4.1": ["atom parent λ5-phosphanone"],
  "P-65.5.1": ["halide", "imidoyl halide", "two halides"],
  "P-65.5.2.1": ["pseudohalide"],
  "P-65.6.2.1": ["salt"],
  "P-65.6.3.2.1": ["ester ester", "ester sulfur acid"],
  "P-65.6.3.3.3.1": ["esters of one diol"],
  "P-65.6.3.3.3.2": ["different esters of one diol"],
  "P-65.6.3.3.7.1": ["ester imidic", "ester peroxy acid", "ester thio"],
  "P-65.6.3.3.7.2.1": ["ester carbonic"],
  "P-65.7.1": ["anhydride of acids"],
  "P-66.1.1.4.3": ["atom parent arsonic acid"],
  "P-67.1.1.1": ["atom parent arsonous acid"],
  "P-67.1.2.4.1": ["atom parent phosphonocyanidic acid", "atom parent phosphorocyanidic acid"],
  "P-67.1.2.4.1.1": ["atom parent phosphonochloridic acid"],
  "P-67.1.2.5.1": ["atom parent phosphinic chloride", "atom parent phosphonamidic chloride", "atom parent phosphonic dichloride", "atom parent phosphonous dichloride", "atom parent phosphorodiamidic chloride"],
  "P-67.1.2.6.1": ["atom parent phosphinic amide", "atom parent phosphonic diamide", "atom parent phosphoramidic dichloride", "atom parent phosphoric triamide", "atom parent phosphorous triamide", "atom parent sulfuric diamide"],
  "P-67.1.2.6.3": ["atom parent nitramide", "atom parent nitrous amide"],
  "P-67.1.3.1": ["atom parent arsinic acid"],
  "P-67.1.3.2": ["atom parent borate", "atom parent borinate", "atom parent boronate", "atom parent phosphonamidate", "atom parent phosphonate", "atom parent phosphonochloridate", "atom parent phosphonocyanidate", "atom parent phosphonothioate", "atom parent phosphoramidate", "atom parent phosphorochloridate", "atom parent phosphorocyanidate", "atom parent phosphorodiamidate", "atom parent phosphorodichloridate", "atom parent sulfamate", "atom parent sulfate"],
  "P-67.1.4.1.1.4": ["atom parent phosphoramidic acid"],
  "P-67.2.5.2": ["atom parent diphosphate", "atom parent triphosphate"],
  "P-68.1.4.1": ["atom parent boronic acid"],
  "P-68.3.1.1.1.2": ["atom parent hydroxylamine"],
  "P-68.4.3.8": ["atom parent λ4-sulfanimine", "atom parent λ4-sulfanone", "atom parent λ6-sulfanedione", "atom parent λ6-sulfanone"],
  "P-72.2.2.2.1.1": ["ion"],
  "P-82.2.1": ["isotopes"],
  "P-93.1.3": ["racemate"],
  "P-93.2.4": ["atom parent phosphorothioate"],
};

export const ROADS = { prefix: PREFIX, parent: PARENT, end: END, charge: CHARGE, hand: HAND, whole: WHOLE };
const RULES: Readonly<Record<keyof typeof ROADS, ReadonlyMap<string, string>>> = Object.fromEntries(Object.entries(ROADS).map(([table, roads]) => [table, new Map(Object.entries(roads).flatMap(([rule, kinds]) => kinds.map((k) => [k, rule])))])) as never;

/** The rule a part of this kind stands on, or none: then the name is not said to be the preferred one. */
export const onRoad = (table: keyof typeof ROADS, kind: string): boolean => RULES[table].has(kind);
