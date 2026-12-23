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
