// Isotopes written in names (P-82): each structure and its name worked out by hand from the rule, and each name read back with its mass numbers.
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i], ...(b.cisTrans ? { stereo: { refs: b.cisTrans.refs, cis: b.cisTrans.cis } } : {}) })),
  } as never;
};
const written = (smiles: string) => {
  const made = writeName(input(smiles));
  if ("none" in made) return made.none;
  const read = readName(made.name);
  expect("readings" in read && read.readings.map((r) => r.identity), made.name).toEqual([identity(input(smiles)).text]);
  return made.name;
};

describe("isotopes written before the part that holds them", () => {
  it.each([
    ["[2H]C([2H])([2H])O", "(2H3)methanol", "P-82.2.1"],
    ["C[18O][2H]", "methan(2H,18O)ol", "P-82.3.1"],
    ["[2H]C(Cl)(Cl)Cl", "trichloro(2H)methane", "P-82.2.1"],
    ["[2H]C([2H])(Cl)Cl", "dichloro(2H2)methane", "P-82.2.1"],
    ["[13CH3]CO", "(2-13C)ethan-1-ol", "P-82.6.1.1"],
    ["CCO[2H]", "ethan(2H)ol", "P-82.6.1.1"],
    // (the places of the groups and of the nuclide, and none of the double bond, as without it: P-14.3.4.2 (d))
    ["Cc1ccc(cc1)[15N]=Nc1ccccc1", "1-(4-methylphenyl)-2-phenyl(1-15N)diazene", "P-82.6.3.3"],
    ["C[14CH2]CC", "(2-14C)butane", "P-82.5.2"],
    ["CC(=O)[13CH2]CC", "(3-13C)pentan-2-one", "P-82.2.1"],
    ["Clc1c([2H])c([2H])c(Cl)c([2H])c1[2H]", "1,4-dichloro(2,3,5,6-2H4)benzene", "P-82.6.2"],
    ["[13CH3][13CH](O)[13CH3]", "(1,2,3-13C3)propan-2-ol", "P-82.6.2"],
    ["FC(F)(F)CC[2H]", "1,1,1-trifluoro(3-2H1)propane", "P-82.5.1"],
    ["CC(Cl)(Cl)[2H]", "1,1-dichloro(1-2H)ethane", "P-82.6.1.1"],
    ["[2H]c1c([2H])c([2H])c([2H])c([2H])c1[2H]", "(2H6)benzene", "P-82.6.1.3"],
    ["c1cc[15n]cc1", "(15N)pyridine", "P-82.6.1.2"],
    ["[2H]c1cccc(O)c1", "(3-2H)phenol", "P-82.5.2"],
    ["CCCC[14C](=O)O", "(1-14C)pentanoic acid", "P-82.2.4"],
    ["O[13C](=O)c1ccccc1", "benzene(13C)carboxylic acid", "P-82.6.3.2"],
    ["[13CH3]c1ncccc1C", "2-(13C)methyl-3-methylpyridine", "P-82.2.2.1"],
    ["[13CH3]c1c([13CH3])cccc1", "1,2-di[(13C)methyl]benzene", "P-82.2.1"],
    ["[2H]C([2H])([2H])Oc1ccccc1", "(2H3)methoxybenzene", "P-82.2.1"],
    ["CC(=O)Nc1ccc2c(c1)Cc1cc([131I])ccc12", "N-[7-(131I)iodo-9H-fluoren-2-yl]acetamide", "P-82.2.1"],
    ["CC(=O)N[2H]", "(N-2H1)acetamide", "P-82.2.5"],
    ["[2H]C([2H])([2H])C#N", "(2H3)acetonitrile", "P-82.6.1.1"],
    ["OC(=O)CCCc1ccc(C[14CH3])cc1", "4-[4-(2-14C)ethylphenyl]butanoic acid", "P-82.2.4"],
  ])("%s: %s (%s)", (smiles, name) => expect(written(smiles)).toBe(name));

  it.each([
    ["C[C@H](O)[2H]", "(1R)-(1-2H1)ethan-1-ol"],
    ["CC[C@](C)(O)[2H]", "(2S)-(2-2H)butan-2-ol"],
    ["[2H]/C=C/C", "(1E)-(1-2H1)prop-1-ene"],
    // (the heavier nuclide low before R: P-14.4 (i) and (j))
    ["CC[C@H]([3H])CC[C@H]([2H])CC", "(3S,6R)-(6-2H1,3-3H1)octane"],
    // (and a centre there is without the isotopes before them, P-82.5.1)
    ["[2H]C[C@H](O)CC[C@@H](C)O", "(2R,5S)-(6-2H1)hexane-2,5-diol"],
  ])("hands, %s: %s (P-82.4)", (smiles, name) => expect(written(smiles)).toBe(name));

  it.each([
    ["CC(C)(C)N[2H]", "2-methyl(N-2H1)propan-2-amine"],
    ["CCC(=O)N([2H])[2H]", "(N,N-2H2)propanamide"],
  ])("on the N of an ending it is not said to be the preferred name: the rules show two forms (P-82.2.5, P-45.2.2), %s", (smiles, name) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));

  it("is not called preferred where no rule decides the form", () => {
    expect(writeName(input("[13CH3]C"))).toEqual({ name: "(1-13C)ethane", preferred: false });
    expect(writeName(input("[13CH3]CO"))).toEqual({ name: "(2-13C)ethan-1-ol", preferred: true });
  });

  it("is not called preferred where only a letter is a place and the nuclides say none (P-82.6.2)", () =>
    expect(writeName(input("CN[13C](=O)[13CH3]"))).toEqual({ name: "N-methyl(13C2)acetamide", preferred: false }));

  it("is refused in words where the isotopes cannot be said", () =>
    expect(written("CC(=O)O[2H]")).toBe("Meno does not yet know how to say in a name where the isotopes of this structure are."));

  it("heavy water has no name, and not that of water", () =>
    expect(writeNames(input("[2H]O[2H]"))).toEqual({ none: "Meno does not yet know how to say in a name where the isotopes of this structure are." }));
});

describe("ions and salts with isotopes, each ion by itself (P-82.2.1, P-65.6.2)", () => {
  it.each([
    ["[Na+].[2H]C(=O)[O-]", "sodium (2H)formate"],
    ["C[13C](=O)[O-]", "(1-13C)acetate"],
    ["[Na+].[2H]C([2H])([2H])C(=O)[O-]", "sodium (2,2,2-2H3)acetate"],
    ["[I-].[2H]C([2H])([2H])[N+](C([2H])([2H])[2H])(C([2H])([2H])[2H])C([2H])([2H])[2H]", "N,N,N-tri[(2H3)methyl](2H3)methanaminium iodide"],
    ["[Cl-].OCC[N+](C([2H])([2H])[2H])(C([2H])([2H])[2H])C([2H])([2H])[2H]", "2-hydroxy-N,N,N-tri[(2H3)methyl]ethan-1-aminium chloride"],
  ])("%s", (smiles, name) => {
    expect(written(smiles)).toBe(name);
    expect(writeName(input(smiles))).toEqual({ name, preferred: false });
    expect("names" in writeNames(input(smiles))).toBe(true);
  });

  it("an ion that has them on the atom with the charge has no name, and does not stop the others", () =>
    expect("none" in writeNames(input("[Na+].[2H][C-]([2H])[2H]"))).toBe(true));
});
