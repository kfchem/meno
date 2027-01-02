// Isotopes on the O, S or N of acids and amides (P-82.2.4, P-82.2.5), and on acids of phosphorus and boron: each name worked out by hand from the rule, written in ten orders of the atoms and read back.
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })),
  } as never;
};
const ORDERS = [[1, 3], [3, 1], [5, 2], [7, 4], [11, 0], [2, 5], [4, 7], [13, 1], [6, 2], [9, 6]];
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** The atoms in another order, the bonds too: every `step`-th from `from`. */
function reordered(m: IdentityInput, step: number, from: number): IdentityInput {
  const order = (n: number) => { let s = step; while (gcd(s, n) > 1) s++; return Array.from({ length: n }, (_, i) => (i * s + from) % n); };
  const atoms = order(m.atoms.length), at = (x: number) => atoms.indexOf(x);
  return { ...m, atoms: atoms.map((i) => m.atoms[i]), bonds: order(m.bonds.length).map((i) => m.bonds[i]).map((b) => ({ ...b, a: at(b.a), b: at(b.b) })) };
}
const name = (m: IdentityInput) => { const made = writeName(m); return "none" in made ? made.none : made.name; };

describe("isotopes of an acid's hydrogen", () => {
  it.each([
    // P-82.2.4: the letter of the O in a kept name, and before the ending of one made by rule
    ["CC(=O)O[2H]", "(O-2H)acetic acid"], ["OC(=O)c1ccccc1O[2H]", "2-(2H)hydroxybenzoic acid"], ["[2H]OC(=O)c1ccccc1O", "2-hydroxy(O-2H)benzoic acid"], ["C(=O)O[2H]", "(O-2H)formic acid"],
    ["[2H]CC(=O)O[2H]", "(O,2-2H2)acetic acid"], ["ClCC(=O)O[2H]", "2-chloro(O-2H)acetic acid"], ["[2H]C([2H])([2H])C(=O)O[2H]", "(2H4)acetic acid"], ["FC(F)(F)C(=O)O[2H]", "trifluoro(2H)acetic acid"],
    ["CCCCC(=O)O[3H]", "pentan(3H)oic acid"], ["[2H]OC(=O)C1CCCCC1", "cyclohexane(2H)carboxylic acid"], ["C=CC(=O)O[2H]", "prop-2-en(2H)oic acid"], ["CC(=O)OO[2H]", "ethane(2H)peroxoic acid"], ["CC(=O)S[2H]", "ethane(2H)thioic S-acid"],
    // P-82.2.2.2: two like endings with like isotopes
    ["[2H]OC(=O)CCC(=O)O[2H]", "butanedi[(2H)oic acid]"], ["[2H]OC(=O)C([2H])([2H])C(=O)O[2H]", "(2H2)propanedi[(2H)oic acid]"],
    ["CS(=O)(=O)O[2H]", "methane(2H)sulfonic acid"],
    // P-82.6.1.4: a place where there is an isomer
    ["[2H]C(=O)O", "(1-2H)formic acid"], ["[2H]C(=O)N", "(1-2H)formamide"],
    // P-82.2.5
    ["CC(=O)N([2H])[2H]", "(N,N-2H2)acetamide"], ["c1ccccc1O[2H]", "(O-2H)phenol"],
    // the part with the isotopes is the acid's word, one of its two hydrogens by the letter (P-82.2.1, P-82.6.2)
    ["CP(=O)(O[2H])O[2H]", "methyl(2H2)phosphonic acid"], ["CP(=O)(O)O[2H]", "methyl(O-2H)phosphonic acid"], ["c1ccccc1B(O[2H])O[2H]", "phenyl(2H2)boronic acid"], ["[2H]C([2H])([2H])P(=O)(O)O", "(2H3)methylphosphonic acid"],
    // P-82.2.1: several groups with isotopes in brackets, of an ester too
    ["[2H]C([2H])([2H])OC(=O)OC([2H])([2H])[2H]", "di[(2H3)methyl] carbonate"], ["[2H]C([2H])([2H])OP(=O)(OC([2H])([2H])[2H])OC([2H])([2H])[2H]", "tri[(2H3)methyl] phosphate"],
  ])("%s: %s", (smiles, wanted) => {
    const m = input(smiles);
    for (const of of [m, ...ORDERS.map(([step, from]) => reordered(m, step, from))]) expect(name(of)).toBe(wanted);
    const read = readName(wanted);
    expect("readings" in read && read.readings.map((r) => r.identity)).toEqual([identity(m).text]);
  }, 30_000);

  it("the one of the rule's own example is the preferred name, the others with a letter are not said to be (P-82.6.3.2)", () => {
    expect(writeName(input("CC(=O)O[2H]"))).toEqual({ name: "(O-2H)acetic acid", preferred: true });
    for (const smiles of ["c1ccccc1O[2H]", "C(=O)O[2H]", "[2H]C(=O)O", "CP(=O)(O[2H])O[2H]"]) expect(writeName(input(smiles))).toMatchObject({ preferred: false });
  });
  it("one O-18 of an acid, of which no place is said, has no name", () => expect("none" in writeName(input("CC(=O)[18OH]"))).toBe(true));
});
