/**
 * Made-up molecules written in two ways that are one: a double bond, and a
 * charge with it, at another place of one system of bonds, for the tests of
 * the matching (./writtenForms, ./atomOrder) and of the steps that use it.
 */
import { inOneOrder } from "./atomOrder";
import { standing } from "./geometries.fixtures";
import type { Molecule } from "./molecule";

/** `m`, its atoms where they are, with the bonds' orders and the charges `smiles` writes them with: the same atoms, listed alike. */
export function writtenAs(m: Molecule, smiles: string): Molecule {
  const as = standing(smiles);
  if (!inOneOrder(m, as)) throw new Error(`${smiles} lists its atoms otherwise`);
  const orders = new Map(as.bonds.map((b) => [[b.a1, b.a2].sort((x, y) => x - y).join(), b.order]));
  return {
    atoms: m.atoms.map(({ charge: _, ...a }, i) => ({ ...a, ...(as.atoms[i].charge ? { charge: as.atoms[i].charge } : {}) })),
    bonds: m.bonds.map((b) => ({ ...b, order: orders.get([b.a1, b.a2].sort((x, y) => x - y).join())! })),
  };
}

/** `m` with only those of its hydrogens listed that are on an atom `on` says, by its element. */
export function hydrogensOn(m: Molecule, on: (el: string) => boolean): Molecule {
  const stay = m.atoms.flatMap((a, i) => {
    const b = m.bonds.find((x) => x.a1 === i || x.a2 === i);
    return a.el !== "H" || (b && on(m.atoms[b.a1 === i ? b.a2 : b.a1].el)) ? [i] : [];
  });
  const now = new Map(stay.map((a, i) => [a, i]));
  return { atoms: stay.map((i) => m.atoms[i]), bonds: m.bonds.flatMap((b) => (now.has(b.a1) && now.has(b.a2) ? [{ ...b, a1: now.get(b.a1)!, a2: now.get(b.a2)! }] : [])) };
}
/** Which hydrogens a record lists: none, those on carbon, every one. */
export const LISTED: readonly (readonly [string, (el: string) => boolean])[] = [["no hydrogen listed", () => false], ["those on carbon alone", (el) => el === "C"], ["every hydrogen listed", () => true]];

/** `m` with each bond to an end - an atom that no other but hydrogens is on - as long as `lengths` says, in angstroms, by the bond's elements in the alphabet's order and its order: "CO2", a C=O. The end's hydrogens go along. */
export function asLong(m: Molecule, lengths: Readonly<Record<string, number>>): Molecule {
  const atoms = m.atoms.map((a) => ({ ...a }));
  const near = m.atoms.map((_, i) => m.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])));
  const hydrogens = (i: number) => near[i].filter((x) => m.atoms[x].el === "H");
  const isEnd = (i: number) => m.atoms[i].el !== "H" && near[i].length - hydrogens(i).length === 1;
  for (const { a1, a2, order } of m.bonds) {
    const long = lengths[`${[m.atoms[a1].el, m.atoms[a2].el].sort().join("")}${order}`];
    if (!long || isEnd(a1) === isEnd(a2)) continue;
    const [on, end] = isEnd(a2) ? [atoms[a1], a2] : [atoms[a2], a1];
    const by = long / Math.hypot(atoms[end].x - on.x, atoms[end].y - on.y, atoms[end].z - on.z) - 1;
    const [x, y, z] = [(atoms[end].x - on.x) * by, (atoms[end].y - on.y) * by, (atoms[end].z - on.z) * by];
    for (const i of [end, ...hydrogens(end)]) atoms[i] = { ...atoms[i], x: atoms[i].x + x, y: atoms[i].y + y, z: atoms[i].z + z };
  }
  return { atoms, bonds: m.bonds };
}
/** `m` with every bond, a ring's too, as long as `lengths` says, by the same names, and any other as long as it is: each atom moved as little as brings them there. */
export function allAsLong(m: Molecule, lengths: Readonly<Record<string, number>>): Molecule {
  const at = m.atoms.map((a) => [a.x, a.y, a.z]);
  const off = (a: number, b: number) => at[b].map((v, k) => v - at[a][k]);
  const want = m.bonds.map(({ a1, a2, order }) => lengths[`${[m.atoms[a1].el, m.atoms[a2].el].sort().join("")}${order}`] ?? Math.hypot(...off(a1, a2)));
  for (let round = 0; round < 2000; round++)
    m.bonds.forEach(({ a1, a2 }, i) => {
      const v = off(a1, a2);
      const by = (1 - want[i] / Math.hypot(...v)) / 2;
      v.forEach((x, k) => { at[a1][k] += by * x; at[a2][k] -= by * x; });
    });
  return { atoms: m.atoms.map((a, i) => ({ ...a, x: at[i][0], y: at[i][1], z: at[i][2] })), bonds: m.bonds };
}
/** An acid's lengths, and its like's: as they are worked out, and as a crystal has them, a C=O and a C-OH only 0.07 apart. */
export const ACID_LENGTHS = { computed: { CO2: 1.21, CO1: 1.34, CN2: 1.27, CN1: 1.36, OP2: 1.48, OP1: 1.58, OS2: 1.43, OS1: 1.57 }, crystal: { CO2: 1.23, CO1: 1.3, CN2: 1.28, CN1: 1.34, OP2: 1.49, OP1: 1.55, OS2: 1.43, OS1: 1.54 } };
/** An ion's: each two that one double bond is written at, all but alike. */
export const ION_LENGTHS = { CO2: 1.25, CO1: 1.26, CN2: 1.32, CN1: 1.33, CS2: 1.68, CS1: 1.69, NO2: 1.22, NO1: 1.23, OP2: 1.49, OP1: 1.5, OS2: 1.45, OS1: 1.46 };

/** Acids and their like: each with a double bond and a single one to ends that are alike where the O-H hydrogen is not listed. */
export const ACIDS: readonly (readonly [name: string, smiles: string])[] = [
  ["3-chloropropanoic acid", "OC(=O)CCCl"],
  ["trifluoroacetic acid", "FC(F)(F)C(=O)O"],
  ["oxalic acid", "OC(=O)C(=O)O"],
  ["2-chloropropanoic acid", "CC(Cl)C(=O)O"],
  ["alanine", "CC(N)C(=O)O"],
  ["aspartic acid", "NC(CC(=O)O)C(=O)O"],
  ["methylcarbamic acid", "CNC(=O)O"],
  ["methyl carbamate", "COC(N)=O"],
  ["methyl dihydrogen phosphate", "COP(=O)(O)O"],
  ["dimethyl hydrogen phosphate", "COP(=O)(O)OC"],
  ["methanesulfonic acid", "CS(=O)(=O)O"],
];
/** Those with an N-H beside a =N, their two bonds nearly as long: a proton on the one is none on the other. */
export const N_H: readonly (readonly [name: string, smiles: string])[] = [
  ["2-(1-chloroethyl)imidazole", "CC(Cl)C1=NC=CN1"],
  ["4-(1-chloroethyl)pyrazole", "CC(Cl)C1=CNN=C1"],
  ["2-(1-chloroethyl)benzimidazole", "CC(Cl)C1=NC2=CC=CC=C2N1"],
  ["5-(1-chloroethyl)tetrazole", "CC(Cl)C1=NN=NN1"],
  ["an amidine", "CC(Cl)C(=N)N"],
  ["an amidine, a methyl on each N", "CC(Cl)C(=NC)NC"],
];
/** Two structures that differ by where a hydrogen is, or by two: listed alike but for these. */
export const TWO: readonly (readonly [name: string, one: string, other: string])[] = [
  ["acetamide and its imidic acid", "CC(=O)N", "CC(O)=N"],
  ["2-pyridone and 2-hydroxypyridine", "O=C1C=CC=CN1", "OC1=CC=CC=N1"],
  ["benzoquinone and hydroquinone", "O=C1C=CC(=O)C=C1", "OC1=CC=C(O)C=C1"],
];

/** Each written one way and another, its atoms listed alike. */
export const MOVED: [name: string, one: string, other: string][] = [
  ["acetate", "CC(=O)[O-]", "CC([O-])=O"],
  ["benzoate, its ring written the other way round too", "C1=CC=CC=C1C(=O)[O-]", "C=1C=CC=CC=1C([O-])=O"],
  ["2-chloropropanoate", "CC(Cl)C(=O)[O-]", "CC(Cl)C([O-])=O"],
  ["alanine, a zwitterion", "CC([NH3+])C(=O)[O-]", "CC([NH3+])C([O-])=O"],
  ["malonate", "[O-]C(=O)CC(=O)[O-]", "O=C([O-])CC([O-])=O"],
  ["methyl carbonate", "COC(=O)[O-]", "COC([O-])=O"],
  ["nitroethane", "CC[N+](=O)[O-]", "CC[N+]([O-])=O"],
  ["2-nitropropane", "CC(C)[N+](=O)[O-]", "CC(C)[N+]([O-])=O"],
  ["4-chloronitrobenzene", "ClC1=CC=C(C=C1)[N+](=O)[O-]", "ClC1=CC=C(C=C1)[N+]([O-])=O"],
  ["dinitromethanide", "[O-][N+](=O)[CH-][N+](=O)[O-]", "O=[N+]([O-])[CH-][N+]([O-])=O"],
  ["ethyl nitrate", "CCO[N+](=O)[O-]", "CCO[N+]([O-])=O"],
  ["ethanesulfonate", "CCS(=O)(=O)[O-]", "CCS([O-])(=O)=O"],
  ["ethanesulfinate", "CCS(=O)[O-]", "CCS([O-])=O"],
  ["dimethyl phosphate", "COP(=O)([O-])OC", "COP([O-])(=O)OC"],
  ["methyl methylphosphonate", "CP(=O)([O-])OC", "CP([O-])(=O)OC"],
  ["dithioacetate", "CC(=S)[S-]", "CC([S-])=S"],
  ["acetamidinium", "CC(N)=[NH2+]", "CC(=[NH2+])N"],
  ["guanidinium", "NC(N)=[NH2+]", "NC(=[NH2+])N"],
  ["N,N'-dimethylformamidinium", "CNC=[NH+]C", "C[NH+]=CNC"],
  ["a cyanine of three carbons", "CN(C)C=CC=[N+](C)C", "C[N+](C)=CC=CN(C)C"],
  ["acetylacetonate", "CC(=O)C=C(C)[O-]", "CC([O-])=CC(C)=O"],
  ["1,3-dimethylallyl anion", "CC=C[CH-]C", "C[CH-]C=CC"],
  ["1,3-dimethylallyl cation", "CC=C[CH+]C", "C[CH+]C=CC"],
  ["cyclopentadienide", "[CH-]1C=CC=C1", "C1=C[CH-]C=C1"],
  ["tropolonate", "O=C1C=CC=CC=C1[O-]", "[O-]C1=CC=CC=CC1=O"],
  ["squarate", "[O-]C1=C([O-])C(=O)C1=O", "O=C1C([O-])=C([O-])C1=O"],
  ["squarate, both its charges moved", "[O-]C1=C([O-])C(=O)C1=O", "O=C1C(=O)C([O-])=C1[O-]"],
];
