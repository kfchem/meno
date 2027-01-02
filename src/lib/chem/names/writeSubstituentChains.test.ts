// The chain of a substituent, where its chains differ in nothing but isotopes and hands (P-46.2, P-46.3): each name worked out by hand from the rule.
import { describe, expect, it } from "vitest";
import type { IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { writeName } from "./write";

// (with its isotopes)
const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i], ...(b.cisTrans ? { stereo: { refs: b.cisTrans.refs, cis: b.cisTrans.cis } } : {}) })),
  } as IdentityInput;
};

describe("of a substituent's chains alike but for isotopes and hands", () => {
  it.each([
    // P-46.3.2: the one with more R, also before one with two like centres (that is asked of a parent, P-44.4.1.12.2)
    ["OC(=O)c1ccc(cc1)C(C[C@@H](F)C)(C[C@@H](F)C)C[C@H](F)C", "4-{(2R,6S)-2,6-difluoro-4-[(2S)-2-fluoropropyl]heptan-4-yl}benzoic acid"],
    ["OC(=O)c1ccc(cc1)C(C[C@H](F)C)(C[C@H](F)C)C[C@@H](F)C", "4-{(2R,6R)-2,6-difluoro-4-[(2S)-2-fluoropropyl]heptan-4-yl}benzoic acid"],
    // P-46.3.1: the one with more Z
    ["OC(=O)c1ccc(cc1)C(C/C=C/C)(C/C=C\\C)C/C=C/C", "4-{(2Z,7E)-5-[(2E)-but-2-en-1-yl]nona-2,7-dien-5-yl}benzoic acid"],
    // P-46.2.1: the one with more atoms that are isotopically modified, before its hands are asked
    ["OC(=O)c1ccc(cc1)C(C[C@H](F)C)(C[C@H](F)C)C[C@@H](F)[13CH3]", "4-{(2R,6S)-2,6-difluoro-4-[(2R)-2-fluoropropyl](7-13C)heptan-4-yl}benzoic acid"],
    ["OC(=O)c1ccc(cc1)C(CCC)(CC[13CH3])CCC", "4-[4-propyl(1-13C)heptan-4-yl]benzoic acid"],
    // P-46.2.2: of as many, the one with the heavier nuclide, wherever it stands, and before the hands
    ["OC(=O)c1ccccc1OCCC(C[2H])[14CH3]", "2-[3-(2H1)methyl(4-14C)butoxy]benzoic acid"],
    ["OC(=O)c1ccc(cc1)C(CCC)([13CH2]CC)[14CH2]CC", "4-[4-propyl(5-13C,3-14C)heptan-4-yl]benzoic acid"],
    ["OC(=O)c1ccc(cc1)OCCC([14CH2]C)[13CH2]C", "4-{[3-(1-13C)ethyl(4-14C)pentyl]oxy}benzoic acid"],
    ["OC(=O)c1ccc(cc1)OCCC(C[C@H](F)[13CH3])C[C@@H](F)[14CH3]", "4-({(5S)-5-fluoro-3-[(2R)-2-fluoro(3-13C)propyl](6-14C)hexyl}oxy)benzoic acid"],
    ["OC(=O)c1ccc(cc1)OCCC(C[C@@H](F)[13CH3])C[C@H](F)[14CH3]", "4-({(5R)-5-fluoro-3-[(2S)-2-fluoro(3-13C)propyl](6-14C)hexyl}oxy)benzoic acid"],
  ])("%s", (smiles, name) => {
    const w = writeName(input(smiles));
    expect("name" in w ? w.name : w).toBe(name);
  });
});
