// Ions, salts and zwitterions of amino acids by the amino acid's own word (P-103.2.4), each name worked out by hand from the rule.
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })),
  } as never;
};
/** The atoms in another order, the bonds too. */
const turned = (m: IdentityInput, k: number): IdentityInput => {
  const n = m.atoms.length;
  const step = [7, 11, 13, 17, 19, 23].find((s) => s > k && n % s !== 0 && s % n !== 0)!;
  const at = m.atoms.map((_, i) => (i * step + k) % n);
  const atoms = [...m.atoms];
  const to = (x: number) => (x < 0 ? x : at[x]);
  m.atoms.forEach((a, i) => { atoms[at[i]] = a.tetra ? { ...a, tetra: Object.fromEntries(Object.entries(a.tetra).map(([key, v]) => [key, Array.isArray(v) ? v.map(to) : v])) as never } : a; });
  return { ...m, atoms, bonds: [...m.bonds].reverse().map((b) => ({ ...b, a: at[b.a], b: at[b.b] })) };
};
const names = (m: IdentityInput) => { const made = writeNames(m); return "none" in made ? [made.none] : made.names.map((x) => x.name); };
const GLU = "N[C@@H](CCC(=O)[O-])C(=O)[O-]";

describe("an amino acid's ions and salts have its own word first (P-103.2.4)", () => {
  it.each([
    [`[Na+].[Na+].${GLU}`, "disodium L-glutamate", "disodium (2S)-2-aminopentanedioate"],
    [GLU, "L-glutamate", "(2S)-2-aminopentanedioate"],
    ["[Na+].[Na+].N[C@H](CC(=O)[O-])C(=O)[O-]", "disodium D-aspartate", "disodium (R)-aminobutanedioate"],
    ["[Na+].[Na+].CC(=O)N[C@@H](CCC(=O)[O-])C(=O)[O-]", "disodium N-acetyl-L-glutamate", "disodium (2S)-2-acetamidopentanedioate"],
    ["[Na+].N[C@@H](CCC(=O)O)C(=O)[O-]", "monosodium L-glutamate", "sodium (2S)-2-amino-4-carboxybutanoate"],
    ["[NH3+]CC(=O)O.[Cl-]", "glycinium chloride", "1-carboxymethanaminium chloride"],
    ["[NH3+][C@@H](CCCC[NH3+])C(=O)O.[Cl-].[Cl-]", "L-lysinium(2+) dichloride", "(1S)-1-carboxypentane-1,5-bis(aminium) dichloride"],
    ["[NH3+][C@@H](Cc1c[nH]c[nH+]1)C(=O)O", "L-histidinium(2+)", "(1S)-1-carboxy-2-(1H-imidazol-3-ium-4-yl)ethan-1-aminium"],
    ["[NH3+][C@@H](CO)C(=O)[O-]", "L-serine zwitterion", "(2S)-2-azaniumyl-3-hydroxypropanoate"],
    ["[NH3+][C@@H](Cc1c[nH]c2ccccc12)C(=O)[O-]", "L-tryptophan zwitterion", "(2S)-2-azaniumyl-3-(1H-indol-3-yl)propanoate"],
    ["[Na+].NCC(=O)N[C@@H](C)C(=O)[O-]", "sodium glycyl-L-alaninate", "sodium (2S)-2-(2-aminoacetamido)propanoate"],
  ])("%s", (smiles, own, system) => {
    const m = input(smiles);
    expect(names(m)).toEqual([own, system]);
    for (let k = 1; k <= 10; k++) {
      expect(identity(turned(m, k)).text).toBe(identity(m).text);
      expect(names(turned(m, k))).toEqual([own, system]);
    }
    for (const name of [own, system]) { const read = readName(name); expect("readings" in read && read.readings.map((r) => r.identity), name).toEqual([identity(m).text]); }
  }, 30_000);

  it("where the word does not say which of two acids or amines has the charge, the systematic name stands alone", () => {
    expect(names(input("[Na+].N[C@@H](CCC(=O)[O-])C(=O)O"))).toEqual(["sodium (4S)-4-amino-4-carboxybutanoate"]);
    expect(names(input("[NH3+][C@@H](CCCCN)C(=O)[O-]"))).toEqual(["(2S)-6-amino-2-azaniumylhexanoate"]);
    expect("stopped" in readName("L-lysine zwitterion")).toBe(true);
  });

  it("a salt whose ion has no word of the class has its systematic name, and is not called the class's", () =>
    expect(writeNames(input("[Na+].[Na+].N[C@@H](C[S-])C(=O)[O-]"))).toEqual({ names: [{ name: "disodium (2R)-2-amino-3-sulfidopropanoate", preferred: false, kind: "systematic" }] }));

  it("no name of an amino acid's ion is said to be the preferred one, as none of the acid is (P-100)", () => {
    expect(writeName(input("N[C@@H](CCCC[NH3+])C(=O)O"))).toEqual({ name: "(5S)-5-amino-5-carboxypentan-1-aminium", preferred: false });
    expect(writeName(input("[Cl-].[NH3+]Cc1ccccc1"))).toEqual({ name: "1-phenylmethanaminium chloride", preferred: true });
  });
});
