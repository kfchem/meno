// Small molecules and ions with isotopes: written by their own word with the symbols of the nuclides before it, and read by the words in use; each worked out by hand from the rule named.
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeNames } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })),
  } as never;
};
/** The atoms turned round by `k`, the bonds the other way. */
const turned = (m: IdentityInput, k: number): IdentityInput => {
  const n = m.atoms.length, at = (i: number) => (i + k) % n;
  const atoms = [...m.atoms];
  m.atoms.forEach((a, i) => { atoms[at(i)] = a; });
  return { ...m, atoms, bonds: [...m.bonds].reverse().map((b) => ({ ...b, a: at(b.a), b: at(b.b) })) };
};
const names = (m: IdentityInput) => { const made = writeNames(m); return "none" in made ? [] : made.names.map((x) => x.name); };
const read = (name: string) => { const r = readName(name); return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said; };
const key = (smiles: string) => identity(input(smiles)).text;

describe("a small compound with isotopes is written by its own word", () => {
  it.each([
    // P-82.2.1: the number of hydrogen atoms is said, one too, where one place has room for more
    ["[2H]O[2H]", "(2H2)water"], ["[2H]O", "(2H1)water"], ["[18OH2]", "(18O)water"], ["[2H][15N]([2H])[2H]", "(2H3,15N)ammonia"], ["[2H]N", "(2H1)ammonia"], ["[2H]O[3H]", "(2H1,3H1)water"],
    ["[2H][2H]", "(2H2)dihydrogen"], ["[H][3H]", "(3H1)dihydrogen"], ["[15N]#[15N]", "(15N2)dinitrogen"], ["[2H][Si]([2H])([2H])[2H]", "(2H4)silane"], ["[2H]N([2H])N([2H])[2H]", "(2H4)hydrazine"],
    ["[2H]OS(=O)(=O)O[2H]", "(2H2)sulfuric acid"], ["[2H]O[N+](=O)[O-]", "(2H)nitric acid"],
    // P-82.2.4: of two words each has its own element's
    ["[2H]Cl", "(2H)hydrogen chloride"], ["[36ClH]", "hydrogen (36Cl)chloride"], ["[2H][81Br]", "(2H)hydrogen (81Br)bromide"], ["[2H]OO[2H]", "(2H2)hydrogen peroxide"], ["[18OH][18OH]", "hydrogen (18O2)peroxide"], ["O=[13C]=O", "(13C)carbon dioxide", "dioxo(13C)methane"],
    // Table 8.1 (P-81.3): the ions of the isotopes of hydrogen
    ["[Na+].[2H-]", "sodium deuteride"], ["[2H+]", "deuteron"], ["[Na+].[2H][O-]", "sodium (2H)hydroxide"], ["[Li+].[2H][Al-]([2H])([2H])[2H]", "lithium (2H4)alumanuide"],
    // P-82.6.1.3, P-82.6.2: no places where all are replaced, and the lowest where some are
    ["[Na+].[15N-]=[15N+]=[15N-]", "sodium (15N3)azide"], ["[Na+].[N-]=[N+]=[15N-]", "sodium (1-15N)azide"], ["[Na+].[N-]=[15N+]=[N-]", "sodium (2-15N)azide"], ["[15N-]=[15N+]=[N-]", "(1,2-15N2)azide"],
  ])("%s", (smiles, ...wanted) => {
    const m = input(smiles);
    expect(names(m)).toEqual(wanted);
    for (let k = 1; k <= 10; k++) expect(names(turned(m, k))).toEqual(wanted);
    for (const name of wanted) expect(read(name), name).toEqual([key(smiles)]);
  });

  it("a compound whose word does not say which atom has the isotope has no name by it", () => {
    expect(names(input("[2H]ON"))).toEqual([]);
    expect(names(input("[18O]=P(O)(O)O"))).toEqual([]);
  });
});

describe("the words of deuterium and tritium in general use are read (P-81.3)", () => {
  it.each([
    ["heavy water", "[2H]O[2H]"], ["semiheavy water", "[2H]O"], ["deuterium chloride", "[2H]Cl"], ["deuterium bromide", "[2H]Br"], ["deuterium peroxide", "[2H]OO[2H]"], ["tritium fluoride", "[3H]F"],
    ["hydrogen deuteride", "[H][2H]"], ["deuterium tritide", "[2H][3H]"], ["(2H2)hydrogen", "[2H][2H]"],
    ["sodium deuteroxide", "[Na+].[2H][O-]"], ["potassium deuterioxide", "[K+].[2H][O-]"], ["sodium deuteride", "[Na+].[2H-]"],
    ["lithium aluminium deuteride", "[Li+].[2H][Al-]([2H])([2H])[2H]"], ["lithium aluminum deuteride", "[Li+].[2H][Al-]([2H])([2H])[2H]"], ["sodium borodeuteride", "[Na+].[2H][B-]([2H])([2H])[2H]"], ["sodium borotritide", "[Na+].[3H][B-]([3H])([3H])[3H]"],
    ["sodium tetradeuteridoborate", "[Na+].[2H][B-]([2H])([2H])[2H]"], ["sodium cyanoborodeuteride", "[Na+].[2H][B-]([2H])([2H])C#N"], ["tributyltin deuteride", "[2H][Sn](CCCC)(CCCC)CCCC"], ["diisobutylaluminium deuteride", "[2H][Al](CC(C)C)CC(C)C"],
    ["(1,2,3-15N3)azide", "[15N-]=[15N+]=[15N-]"], ["sodium (1,2,3-15N3)azide", "[Na+].[15N-]=[15N+]=[15N-]"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("an isotope before a word that does not hold its element, or at a place that is none, is not read", () => {
    for (const name of ["hydrogen (2H)chloride", "carbon (13C)dioxide", "sodium (4-15N)azide", "sodium (1,2-15N)azide"]) expect(typeof read(name), name).toBe("string");
  });
});
