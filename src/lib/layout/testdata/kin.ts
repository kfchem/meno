/**
 * Structures near the ones the rules are written on - bridged systems and cages beside adamantane and camphor, sugars and their edge
 * cases beside glucose - each named in a test of what Clean-up draws and how a drawing of it is read. Each SMILES is written by hand
 * from the compound's systematic name (in the comment above it, where the name alone does not say it); its formula (Hill order) and
 * the number of centres the SMILES states, a configuration written at an atom, are counted by hand beside it and checked against Meno's
 * reading of the SMILES.
 */
export type Kin = { name: string; smiles: string; formula: string; centres: number };

export const KIN: readonly Kin[] = [
  { name: "bicyclo[3.3.1]nonane", smiles: "C1CC2CC(C1)CCC2", formula: "C9H16", centres: 0 },
  // ((1R,5S)-8-methyl-8-azabicyclo[3.2.1]octan-3-one: the two bridgeheads, the N bridge on one face)
  { name: "tropinone", smiles: "CN1[C@@H]2CC[C@H]1CC(=O)C2", formula: "C8H13NO", centres: 2 },
  // ((1R,3r,5S)-8-methyl-8-azabicyclo[3.2.1]octan-3-yl 3-hydroxy-2-phenylpropanoate: the acid's centre unstated, a racemate)
  { name: "atropine", smiles: "CN1[C@@H]2CC[C@H]1C[C@H](C2)OC(=O)C(CO)c1ccccc1", formula: "C17H23NO3", centres: 3 },
  // (1,6-anhydro-beta-D-glucopyranose: (1R,2S,3S,4R,5R)-6,8-dioxabicyclo[3.2.1]octane-2,3,4-triol)
  { name: "levoglucosan", smiles: "O2C[C@H]1O[C@@H]2[C@H](O)[C@@H](O)[C@@H]1O", formula: "C6H10O5", centres: 5 },
  // (1-azabicyclo[2.2.2]octane)
  { name: "quinuclidine", smiles: "C1CN2CCC1CC2", formula: "C7H13N", centres: 0 },
  // (1,3,3-trimethyl-2-oxabicyclo[2.2.2]octane)
  { name: "1,8-cineole", smiles: "CC1(C)OC2(C)CCC1CC2", formula: "C10H18O", centres: 0 },
  // ((1R,2S,4R)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-ol: (+)-borneol, its OH endo)
  { name: "borneol", smiles: "C[C@@]12CC[C@@H](C1(C)C)C[C@@H]2O", formula: "C10H18O", centres: 3 },
  // (2,6,6-trimethylbicyclo[3.1.1]hept-2-ene, either hand)
  { name: "alpha-pinene", smiles: "CC1=CCC2CC1C2(C)C", formula: "C10H16", centres: 0 },
  // (6,6-dimethyl-2-methylidenebicyclo[3.1.1]heptane, either hand)
  { name: "beta-pinene", smiles: "C=C1CCC2CC1C2(C)C", formula: "C10H16", centres: 0 },
  { name: "methyl beta-D-glucopyranoside", smiles: "OC[C@H]1O[C@@H](OC)[C@H](O)[C@@H](O)[C@@H]1O", formula: "C7H14O6", centres: 5 },
  { name: "cyclohexanol", smiles: "OC1CCCCC1", formula: "C6H12O", centres: 0 },
  // (the two fusion H's on opposite faces)
  { name: "trans-decalin", smiles: "C1CC[C@@H]2CCCC[C@H]2C1", formula: "C10H18", centres: 2 },
  { name: "bicyclo[2.2.2]octane", smiles: "C1CC2CCC1CC2", formula: "C8H14", centres: 0 },
  // (3beta-[beta-D-digitoxopyranosyl-(1->4)-beta-D-digitoxopyranosyl-(1->4)-beta-D-digitoxopyranosyloxy]-14-hydroxy-5beta,14beta-card-20(22)-
  //  enolide: the aglycone (3S,5R,8R,9S,10S,13R,14S,17R); each sugar 2,6-dideoxy-beta-D-ribo-hexopyranose, written from C-1)
  {
    name: "digitoxin",
    smiles:
      "C[C@]12CC[C@H](O[C@H]6C[C@H](O)[C@H](O[C@H]7C[C@H](O)[C@H](O[C@H]8C[C@H](O)[C@H](O)[C@@H](C)O8)[C@@H](C)O7)[C@@H](C)O6)C[C@H]1CC[C@@H]3[C@@H]2CC[C@@]4(C)[C@]3(O)CC[C@@H]4C5=CC(=O)OC5",
    formula: "C41H64O13",
    centres: 20,
  },
  // (apigenin 8-C-beta-D-glucopyranoside: 8-beta-D-glucopyranosyl-5,7-dihydroxy-2-(4-hydroxyphenyl)-4H-chromen-4-one, a C-glycoside)
  { name: "vitexin", smiles: "OC[C@H]1O[C@@H](c2c(O)cc(O)c3c(=O)cc(-c4ccc(O)cc4)oc23)[C@H](O)[C@@H](O)[C@@H]1O", formula: "C21H20O10", centres: 5 },
  // (a tetrahydropyranyl ether, either hand)
  { name: "2-methoxyoxane", smiles: "COC1CCCCO1", formula: "C6H12O2", centres: 0 },
  // (a spiroketal, either hand)
  { name: "1,7-dioxaspiro[5.5]undecane", smiles: "C1CCOC2(C1)CCCCO2", formula: "C9H16O2", centres: 0 },
  // (the acetal carbon unstated)
  { name: "methyl 4,6-O-benzylidene-alpha-D-glucopyranoside", smiles: "C2(c3ccccc3)OC[C@H]1O[C@H](OC)[C@H](O)[C@@H](O)[C@@H]1O2", formula: "C14H18O6", centres: 5 },
  // (1,5-anhydro-2-deoxy-D-arabino-hex-1-enitol: (2R,3S,4R)-2-(hydroxymethyl)-3,4-dihydro-2H-pyran-3,4-diol)
  { name: "D-glucal", smiles: "OC[C@H]1OC=C[C@@H](O)[C@@H]1O", formula: "C6H10O4", centres: 3 },
  // ([2]staffane diacid: [3,3'-bi(bicyclo[1.1.1]pentane)]-1,1'-dicarboxylic acid, two cages on one bond)
  { name: "[2]staffane diacid", smiles: "OC(=O)C12CC(C1)(C2)C12CC(C1)(C2)C(=O)O", formula: "C12H14O4", centres: 0 },
];

/** The member of the list named `name`. */
export function kin(name: string): Kin {
  const k = KIN.find((m) => m.name === name);
  if (!k) throw new Error(`no ${name} in the kin list`);
  return k;
}
