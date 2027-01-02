import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })) };
};

/** Worked by hand from the rule named, before the program was asked; each is said to be the preferred name. */
const PREFERRED: [name: string, smiles: string][] = [
  ["1-ethyl-3-methyl-1H-imidazol-3-ium chloride", "CC[n+]1ccn(C)c1.[Cl-]"], // the charge drawn on the other N: P-14.4 (g)
  ["1,3,4-trimethyl-1H-imidazol-3-ium chloride", "Cc1c[n+](C)cn1C.[Cl-]"], // and there 1,3,5: P-14.4 (f)
  ["1-methylpyridin-1-ium iodide", "C[n+]1ccccc1.[I-]"], // P-73.1.1.2
  ["1-ethyl-3-methyl-1H-imidazol-3-ium chloride", "CCn1cc[n+](C)c1.[Cl-]"], // P-73.1.1.2, P-14.4 (g)
  ["4-carboxy-1-methylpyridin-1-ium chloride", "C[n+]1ccc(cc1)C(=O)O.[Cl-]"], // P-65.1.2.2.3
  ["N,N,N-tributylbutan-1-aminium bromide", "CCCC[N+](CCCC)(CCCC)CCCC.[Br-]"], // P-73.1.2.1
  ["N-benzyl-N,N-diethylethanaminium chloride", "CC[N+](CC)(CC)Cc1ccccc1.[Cl-]"], // P-73.1.2.1
  ["N,N,N-trimethylanilinium iodide", "C[N+](C)(C)c1ccccc1.[I-]"], // P-73.1.2.1
  ["2-hydroxy-N,N,N-trimethylethan-1-aminium chloride", "C[N+](C)(C)CCO.[Cl-]"], // P-41
  ["3-ethoxy-N,N,N-trimethyl-3-oxopropan-1-aminium bromide", "CCOC(=O)CC[N+](C)(C)C.[Br-]"], // P-65.6.3.2.3
  ["2-aminoethan-1-aminium chloride", "[NH3+]CCN.[Cl-]"], // P-77.1.2
  ["bis(methanaminium) sulfate", "C[NH3+].C[NH3+].[O-]S(=O)(=O)[O-]"], // P-77.1.1
  ["ammonium 3-carboxypropanoate", "OC(=O)CCC(=O)[O-].[NH4+]"], // P-65.6.2.3.1
  ["disodium carbonate", "[Na+].[Na+].[O-]C(=O)[O-]"], // P-65.6.2.1
  ["sodium hydrogen carbonate", "[Na+].OC(=O)[O-]"], // P-65.6.2.3.2
  ["lithium N-(propan-2-yl)propan-2-aminide", "[Li+].CC(C)[N-]C(C)C"], // P-72.2.2.2.3
];
/** Written, and no rule that Meno has says that it is the preferred name. */
const SAID: [name: string, smiles: string][] = [
  // (the other N could have the charge as well: writeAmidinium.test.ts)
  ["4-(dimethylamino)pyridin-1-ium chloride", "CN(C)c1cc[nH+]cc1.[Cl-]"], // P-41
  ["1-butyl-3-methyl-1H-imidazol-3-ium hexafluorophosphate", "CCCCn1cc[n+](C)c1.F[P-](F)(F)(F)(F)F"], // the anion's word is a general one
  ["calcium bis(propanoate)", "CCC(=O)[O-].CCC(=O)[O-].[Ca+2]"],
  ["potassium 2-hydroxyethan-1-olate", "[K+].OCC[O-]"],
];

describe("names of salts as they are written", () => {
  it.each(PREFERRED)("%s", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: true }));
  it.each(SAID)("%s, not said to be preferred", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
  it("an amino acid's ion is not said to have its preferred name (P-103.2.4.2)", () => expect(writeName(input("[NH3+]CC(=O)O.[Cl-]"))).toMatchObject({ preferred: false }));
  // (an acid without carbon, by the whole of its name: P-67.1.3.1, P-67.2.1)
  it.each([
    ["sodium trihydrogen diphosphate", "[Na+].OP(=O)([O-])OP(=O)(O)O"],
    ["tetrasodium diphosphate", "[Na+].[Na+].[Na+].[Na+].[O-]P(=O)([O-])OP(=O)([O-])[O-]"],
    ["ammonium sulfamate", "[NH4+].NS(=O)(=O)[O-]"],
  ])("%s", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
  it("two hydrogens of a diphosphate may be on one phosphorus or on both, and no name says which", () => expect(writeName(input("[Na+].[Na+].OP(=O)([O-])OP(=O)([O-])O"))).toHaveProperty("none"));
  it("a boranuide with groups (P-72.3)", () => expect(writeName(input("[Na+].[BH-](OC(C)=O)(OC(C)=O)OC(C)=O"))).toEqual({ name: "sodium tris(acetyloxy)boranuide", preferred: false }));
  it("an aminide is read", () => {
    const r = readName("sodium benzenaminide");
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(input("[NH-]c1ccccc1.[Na+]")).text]);
  });
});
