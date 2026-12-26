// Complexes with a pair lent to their metal, typed as an arrow in a SMILES (./arrowsTyped.test, ./copiedPasted.test).
const LIGANDS: Record<string, string> = {
  XPhos: "CC(C)c1cc(C(C)C)cc(C(C)C)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)",
  SPhos: "COc1cccc(OC)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)",
  RuPhos: "CC(C)Oc1cccc(OC(C)C)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)",
};
const PALLADACYCLES: Record<string, string> = {
  G1: "[Pd]%11(Cl)c%12ccccc%12CC[NH2]->%11",
  G2: "[Pd]%11(Cl)c%12ccccc%12-c%13ccccc%13[NH2]->%11",
  G3: "[Pd]%11(OS(C)(=O)=O)c%12ccccc%12-c%13ccccc%13[NH2]->%11",
  G4: "[Pd]%11(OS(C)(=O)=O)c%12ccccc%12-c%13ccccc%13[NH]->%11C",
};

/** Each complex, its formula by hand with every hydrogen, and what lends its metal a pair, by the donor's element. */
export const COMPLEXES: [string, string, string, string][] = [
  // (XPhos C33H49P, SPhos C26H35O2P, RuPhos C30H43O2P; the chelates' rest C8H10N, C12H10N and C13H12N, Cl or CH3SO3)
  ["XPhos Pd G1", `${LIGANDS.XPhos}->${PALLADACYCLES.G1}`, "C41H59Cl1N1P1Pd1", "N P"],
  ["XPhos Pd G2", `${LIGANDS.XPhos}->${PALLADACYCLES.G2}`, "C45H59Cl1N1P1Pd1", "N P"],
  ["XPhos Pd G3", `${LIGANDS.XPhos}->${PALLADACYCLES.G3}`, "C46H62N1O3P1Pd1S1", "N P"],
  ["XPhos Pd G4", `${LIGANDS.XPhos}->${PALLADACYCLES.G4}`, "C47H64N1O3P1Pd1S1", "N P"],
  ["SPhos Pd G1", `${LIGANDS.SPhos}->${PALLADACYCLES.G1}`, "C34H45Cl1N1O2P1Pd1", "N P"],
  ["SPhos Pd G2", `${LIGANDS.SPhos}->${PALLADACYCLES.G2}`, "C38H45Cl1N1O2P1Pd1", "N P"],
  ["SPhos Pd G3", `${LIGANDS.SPhos}->${PALLADACYCLES.G3}`, "C39H48N1O5P1Pd1S1", "N P"],
  ["SPhos Pd G4", `${LIGANDS.SPhos}->${PALLADACYCLES.G4}`, "C40H50N1O5P1Pd1S1", "N P"],
  ["RuPhos Pd G1", `${LIGANDS.RuPhos}->${PALLADACYCLES.G1}`, "C38H53Cl1N1O2P1Pd1", "N P"],
  ["RuPhos Pd G2", `${LIGANDS.RuPhos}->${PALLADACYCLES.G2}`, "C42H53Cl1N1O2P1Pd1", "N P"],
  ["RuPhos Pd G3", `${LIGANDS.RuPhos}->${PALLADACYCLES.G3}`, "C43H56N1O5P1Pd1S1", "N P"],
  ["RuPhos Pd G4", `${LIGANDS.RuPhos}->${PALLADACYCLES.G4}`, "C44H58N1O5P1Pd1S1", "N P"],
  ["a P,N-chelate of PdCl2", "Cl[Pd]1(Cl)<-P(c2ccccc2)(c2ccccc2)CCN->1(C)C", "C16H20Cl2N1P1Pd1", "N P"],
  ["(bpy)PdCl2", "Cl[Pd]1(Cl)<-n2ccccc2-c2ccccn2->1", "C10H8Cl2N2Pd1", "N N"],
  ["a carbene's and a pyridine's PdCl2", "Cl[Pd](Cl)(<-[C]1N(C)C=CN1C)<-n1ccccc1", "C10H13Cl2N3Pd1", "C N"],
  ["cis-PdCl2(PPh3)2", "c1ccccc1P(c1ccccc1)(c1ccccc1)->[Pd](Cl)(Cl)<-P(c1ccccc1)(c1ccccc1)c1ccccc1", "C36H30Cl2P2Pd1", "P P"],
  ["[Ru(bpy)3]2+", "[Ru+2]123(<-n4ccccc4-c4ccccn->14)(<-n1ccccc1-c1ccccn->21)<-n1ccccc1-c1ccccn->31", "C30H24N6Ru1 2+", "N N N N N N"],
];
