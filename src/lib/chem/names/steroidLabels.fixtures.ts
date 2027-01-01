/** Steroid drugs by the long names of their labels, and a side said in front of a name of a place with a chain and a group, each with its SMILES, written by hand from the sides before the name was read; two with " | " where it has two readings, in their order; "-" is not read. */
export const CHAIN_OR_GROUP: readonly (readonly [string, string])[] = [
  ["(17alpha)-17-hydroxypregn-4-ene-3,20-dione", "SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@]2(C(C)=O)O)CCC4=CC(=O)CC[C@]34C | SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@]2(C(C)=O)O)CCC4=CC(=O)CC[C@]34C"],
  ["(17alpha)-17-(acetyloxy)pregn-4-ene-3,20-dione", "SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@]2(C(C)=O)OC(C)=O)CCC4=CC(=O)CC[C@]34C | SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@]2(C(C)=O)OC(C)=O)CCC4=CC(=O)CC[C@]34C"],
  ["(17beta)-17-hydroxypregn-4-ene-3,20-dione", "SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@]2(C(C)=O)O)CCC4=CC(=O)CC[C@]34C | SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@]2(C(C)=O)O)CCC4=CC(=O)CC[C@]34C"],
  ["17alpha-hydroxypregn-4-ene-3,20-dione", "SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@]2(C(C)=O)O)CCC4=CC(=O)CC[C@]34C"],
  ["(17alpha)-pregn-4-ene-3,20-dione", "SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@H]2C(C)=O)CCC4=CC(=O)CC[C@]34C"],
  ["(17alpha)-17-hydroxypregn-4-en-20-yn-3-one", "SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@]2(C#C)O)CCC4=CC(=O)CC[C@]34C"],
  ["(17beta)-17-hydroxyandrost-4-en-3-one", "SMILES C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=CC(=O)CC[C@]34C"],
];
