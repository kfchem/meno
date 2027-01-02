import { describe, expect, it } from "vitest";
import type { IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { heavyOrbits } from "../../../ui/features/Workspace/chem/atomMap";
import { descriptorsAsked } from "../cip/asked";
import { handsDrawn, moleculeLocants } from "../perception/classLocants";
import { readName } from "./read";
import { writeName } from "./write";

// (with its isotopes)
const smilesInput = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i], ...(b.cisTrans ? { stereo: { refs: b.cisTrans.refs, cis: b.cisTrans.cis } } : {}) })),
  } as IdentityInput;
};
const said = (smiles: string) => { const w = writeName(smilesInput(smiles)); return "name" in w ? [w.name, w.preferred] : w; };
const again = (name: string) => { const r = readName(name); if ("stopped" in r) throw new Error(name); const w = writeName(r.readings[0].input); return "name" in w ? [w.name, w.preferred] : w; };

describe("like parents: isotopes before the number of groups (P-44.4.1.11, P-45.2.1)", () => {
  it.each([
    // .1: one modified atom before none, whatever hangs on the other ring
    ["[2H]c1ccc(Oc2ccc(Cl)c(Cl)c2)cc1", "1-(3,4-dichlorophenoxy)(4-2H)benzene"],
    // .3: of one element the heavier nuclide
    ["[14CH3]CCCCOCCCC[13CH3]", "1-[(5-13C)pentyloxy](5-14C)pentane"],
    // .4: the lower place
    ["CCCC([2H])OCC([2H])CC", "1-(2-2H1)butoxy(1-2H1)butane"],
  ])("%s", (smiles, name) => expect(said(smiles)).toEqual([name, true]));
});

describe("like parents: their hands before the number of groups (P-44.4.1.12)", () => {
  it.each([
    // Z before E, then more of it in the parent (.1); the text's marked ones
    "(2Z,5Z,7S,11Z)-5-[(2E)-but-2-en-1-yl]-9-[(2Z)-but-2-en-1-yl]trideca-2,5,8,11-tetraen-7-ol",
    // R before S (.2)
    "(2s,3R)-3-hydroxy-2-[(1S)-1-hydroxyethyl]butanoic acid",
    "(2R,3r,4R,5s,6R)-2,6-dichloro-3,5-bis[(1S)-1-chloroethyl]heptan-4-ol",
  ])("%s", (name) => expect(again(name)).toEqual([name, true]));
  it("two parents with the same place, R and S", () => expect(said("C[C@H](Cl)CCOCC[C@@H](C)Cl")).toEqual(["(3R)-3-chloro-1-[(3S)-3-chlorobutoxy]butane", true]));
  it("a parent with a centre before one without, not said to be preferred: the examples are of parents alike but for their hands", () => {
    expect(said("C[C@H](O)CCOCCC(C)(C)O")).toEqual(["(2S)-4-(3-hydroxy-3-methylbutoxy)butan-2-ol", false]);
    expect(said("CC(O)CCOCCC(C)(C)O")).toEqual(["4-(3-hydroxybutoxy)-2-methylbutan-2-ol", true]);
  });
  it("a centre that is not drawn is not counted (P-45.2.2, example 5)", () => {
    const name = "3-[5-(3-amino-2-methyl-3-oxopropyl)-2-methylphenyl]-N-methylpropanamide";
    expect(again(name)).toEqual([name, true]);
  });
});

describe("like rings: the places of their double bonds and of hydro (P-44.4.1.10)", () => {
  it.each([
    ["CC1=C(C)CC=C(C2=CC=CCC2)C1", "1-(4,5-dimethylcyclohexa-1,4-dien-1-yl)cyclohexa-1,3-diene"],
    ["C1=CC=CCC1CC1(C)C=CCC=C1", "5-[(1-methylcyclohexa-2,5-dien-1-yl)methyl]cyclohexa-1,3-diene"],
    ["C1=Cc2ccccc2CC1OC1(C)C=CCc2ccccc12", "2-[(1-methyl-1,4-dihydronaphthalen-1-yl)oxy]-1,2-dihydronaphthalene"],
  ])("%s", (smiles, name) => expect((said(smiles) as unknown[])[0]).toBe(name));
});

describe("the numbers on the page follow the same parent", () => {
  const numbers = (smiles: string) => {
    const input = smilesInput(smiles);
    const atoms = input.atoms.map((a) => ({ el: a.el, hs: a.hs, ...(a.isotope ? { isotope: a.isotope } : {}) }));
    const bonds = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
    return moleculeLocants({ atoms, bonds, orbits: heavyOrbits({ atoms, bonds }), descriptorsAsked: descriptorsAsked(input) }, handsDrawn(input)).locant.map((l) => l?.base ?? "-").join(" ");
  };
  it("of two like chains the one whose centre is R", () => {
    expect(numbers("C[C@H](Cl)CCOCC[C@@H](C)Cl")).toBe("- - - - - - 1 2 3 4 -");
    expect(numbers("C[C@@H](Cl)CCOCC[C@H](C)Cl")).toBe("4 3 - 2 1 - - - - - -");
  });
  it("of two like rings the one with the isotope", () => {
    expect(numbers("c1ccccc1Oc1ccc([2H])cc1")).toBe("- - - - - - - 1 2 3 4 - 5 6");
  });
});
