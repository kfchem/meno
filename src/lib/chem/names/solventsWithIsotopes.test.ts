// The solvents of NMR with all their hydrogens replaced, and with one left: each name by the rules of P-82, worked through by hand, written in ten orders of the atoms and read back.
// Where a part has places for other groups, or some of its hydrogen stays, every place is said (P-82.6.1.1, P-82.6.2); where all of a part is replaced and the unmarked name has no place, none is (P-82.6.1.3).
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })),
  } as never;
};
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** The atoms in another order, the bonds too. */
function reordered(m: IdentityInput, k: number): IdentityInput {
  const order = (n: number) => { let s = k + 1; while (gcd(s, n) > 1) s++; return Array.from({ length: n }, (_, i) => (i * s + k) % n); };
  const atoms = order(m.atoms.length), at = (x: number) => atoms.indexOf(x);
  return { ...m, atoms: atoms.map((i) => m.atoms[i]), bonds: order(m.bonds.length).map((i) => m.bonds[i]).map((b) => ({ ...b, a: at(b.a), b: at(b.b) })) };
}
const name = (m: IdentityInput) => { const made = writeName(m); return "none" in made ? made.none : made.name; };
const read = (of: string) => { const r = readName(of); return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said; };

describe("solvents with isotopes", () => {
  it.each([
    ["[2H]C(Cl)(Cl)Cl", "trichloro(2H)methane"],
    ["[2H]C([2H])(Cl)Cl", "dichloro(2H2)methane"],
    ["[2H]C(Cl)Cl", "dichloro(2H1)methane"],
    ["[2H]C([2H])([2H])S(=O)C([2H])([2H])[2H]", "[(2H3)methanesulfinyl](2H3)methane"],
    ["[2H]C([2H])S(=O)C([2H])([2H])[2H]", "[(2H2)methanesulfinyl](2H3)methane"],
    ["[2H]C([2H])([2H])C(=O)C([2H])([2H])[2H]", "(1,1,1,3,3,3-2H6)propan-2-one"],
    ["[2H]C([2H])C(=O)C([2H])([2H])[2H]", "(1,1,1,3,3-2H5)propan-2-one"],
    ["[2H]C([2H])([2H])C#N", "(2H3)acetonitrile"],
    ["[2H]C([2H])C#N", "(2H2)acetonitrile"],
    ["[2H]C([2H])([2H])O[2H]", "(2H3)methan(2H)ol"],
    ["[2H]C([2H])O[2H]", "(2H2)methan(2H)ol"],
    ["[2H]C([2H])([2H])O", "(2H3)methanol"],
    ["[2H]C([2H])([2H])C([2H])([2H])O[2H]", "(2H5)ethan(2H)ol"],
    ["[2H]C([2H])C([2H])([2H])O[2H]", "(1,1,2,2-2H4)ethan-1-(2H)ol"],
    ["[2H]c1c([2H])c([2H])c([2H])c([2H])c1[2H]", "(2H6)benzene"],
    ["[2H]c1cc([2H])c([2H])c([2H])c1[2H]", "(1,2,3,4,5-2H5)benzene"],
    ["[2H]c1c([2H])c([2H])c(C([2H])([2H])[2H])c([2H])c1[2H]", "(2H3)methyl(2H5)benzene"],
    ["[2H]c1c([2H])c([2H])c(C([2H])[2H])c([2H])c1[2H]", "(2H2)methyl(2H5)benzene"],
    ["[2H]c1nc([2H])c([2H])c([2H])c1[2H]", "(2H5)pyridine"],
    ["[2H]c1nc([2H])c([2H])cc1[2H]", "(2,3,5,6-2H4)pyridine"],
    ["[2H]C([2H])([2H])N(C([2H])([2H])[2H])C([2H])=O", "di[(2H3)methyl](2H)formamide"],
    ["[2H]C([2H])N(C([2H])([2H])[2H])C([2H])=O", "N-(2H2)methyl-N-(2H3)methyl(2H)formamide"],
    ["[2H]C1([2H])OC([2H])([2H])C([2H])([2H])C1([2H])[2H]", "(2H8)oxolane"],
    ["[2H]C1OC([2H])([2H])C([2H])([2H])C1([2H])[2H]", "(2,2,3,3,4,4,5-2H7)oxolane"],
    ["[2H]C1([2H])OC([2H])([2H])C([2H])([2H])OC1([2H])[2H]", "(2,2,3,3,5,5,6,6-2H8)-1,4-dioxane"],
    ["[2H]C1OC([2H])([2H])C([2H])([2H])OC1([2H])[2H]", "(2,2,3,3,5,5,6-2H7)-1,4-dioxane"],
    ["[2H]C([2H])([2H])C(=O)O[2H]", "(2H4)acetic acid"],
    ["[2H]C([2H])C(=O)O[2H]", "(O,2,2-2H3)acetic acid"],
    ["[2H]OC(=O)C(F)(F)F", "trifluoro(2H)acetic acid"],
    ["[2H]O[2H]", "(2H2)water"],
    ["[2H]C1([2H])C([2H])([2H])C([2H])([2H])C([2H])([2H])C([2H])([2H])C1([2H])[2H]", "(2H12)cyclohexane"],
    ["[2H]C1C([2H])([2H])C([2H])([2H])C([2H])([2H])C([2H])([2H])C1([2H])[2H]", "(1,1,2,2,3,3,4,4,5,5,6-2H11)cyclohexane"],
    ["[2H]C([2H])(Cl)C([2H])([2H])Cl", "1,2-dichloro(1,1,2,2-2H4)ethane"],
    ["[2H]C([2H])(Cl)C([2H])Cl", "1,2-dichloro(1,1,2-2H3)ethane"],
    ["[2H]C(Cl)(Cl)C([2H])(Cl)Cl", "1,1,2,2-tetrachloro(1,2-2H2)ethane"],
    ["[2H]C([2H])([2H])OC([2H])([2H])C([2H])([2H])OC([2H])([2H])[2H]", "1,2-di[(2H3)methoxy](1,1,2,2-2H4)ethane"],
    ["[2H]C([2H])([2H])[N+](=O)[O-]", "nitro(2H3)methane"],
    ["[2H]C([2H])([2H])C([2H])(O[2H])C([2H])([2H])[2H]", "(1,1,1,2,3,3,3-2H7)propan-2-(2H)ol"],
    ["[2H]c1c([2H])c([2H])c(Br)c([2H])c1[2H]", "bromo(2H5)benzene"],
    ["[2H]c1c([2H])c([2H])c(Cl)c(Cl)c1[2H]", "1,2-dichloro(3,4,5,6-2H4)benzene"],
    ["[2H]c1c([2H])c([2H])c([N+](=O)[O-])c([2H])c1[2H]", "nitro(2H5)benzene"],
    ["[2H]C([2H])([2H])C([2H])([2H])OC([2H])([2H])C([2H])([2H])[2H]", "(2H5)ethoxy(2H5)ethane"],
    ["[2H]OC([2H])([2H])C(F)(F)F", "2,2,2-trifluoro(1,1-2H2)ethan-1-(2H)ol"],
    ["[2H]OC([2H])(C(F)(F)F)C(F)(F)F", "1,1,1,3,3,3-hexafluoro(2-2H)propan-2-(2H)ol"],
    ["[2H]c1c([2H])c(C([2H])([2H])[2H])c([2H])c(C([2H])([2H])[2H])c1[2H]", "1,3-di[(2H3)methyl](2,4,5,6-2H4)benzene"],
    ["[2H]C([2H])([2H])N1C(=O)C([2H])([2H])C([2H])([2H])C1([2H])[2H]", "1-(2H3)methyl(3,3,4,4,5,5-2H6)pyrrolidin-2-one"],
    ["[2H]C([2H])([2H])[Si](C([2H])([2H])[2H])(C([2H])([2H])[2H])C([2H])([2H])[2H]", "tetra[(2H3)methyl]silane"],
    ["ClC([2H])([2H])c1c([2H])c([2H])c([2H])c([2H])c1[2H]", "[chloro(2H2)methyl](2H5)benzene"],
  ])("%s: %s", (smiles, wanted) => {
    const m = input(smiles);
    expect(name(m)).toBe(wanted);
    for (let k = 1; k <= 10; k++) expect(name(reordered(m, k))).toBe(wanted);
    expect(read(wanted)).toEqual([identity(m).text]);
  }, 30_000);

  it.each([
    ["chloroform-d", "trichloro(2H)methane"], ["dimethyl sulfoxide-d6", "[(2H3)methanesulfinyl](2H3)methane"], ["acetone-d6", "(1,1,1,3,3,3-2H6)propan-2-one"], ["methanol-d4", "(2H3)methan(2H)ol"],
    ["toluene-d8", "(2H3)methyl(2H5)benzene"], ["N,N-dimethylformamide-d7", "di[(2H3)methyl](2H)formamide"], ["tetrahydrofuran-d8", "(2H8)oxolane"], ["acetic acid-d4", "(2H4)acetic acid"], ["deuterium oxide", "(2H2)water"], ["2-propanol-d8", "(1,1,1,2,3,3,3-2H7)propan-2-(2H)ol"],
  ])("%s on a bottle is %s", (bottle, rule) => expect(read(bottle)).toEqual(read(rule)));
});
