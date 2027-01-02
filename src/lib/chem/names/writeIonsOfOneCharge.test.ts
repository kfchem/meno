// Ions of amino acids with two bases or two acids that have one charge in all (P-103.2.4.3), strictly two of the one sign and one of the other: each name worked out by hand from the rule.
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeNames } from "./write";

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
/** The compound without its hydrons, and the charge of each ion: what such a word says. */
const said = (m: IdentityInput) => {
  const acids = m.atoms.map((a) => ({ ...a, charge: 0, hs: /^[NO]$/.test(a.el) ? 0 : a.hs }));
  return `${identity({ ...m, atoms: acids, bonds: m.bonds.map((b) => (m.atoms[b.a].el === "C" && m.atoms[b.b].el === "C" ? b : { ...b, order: 1 })) }).text} ${m.atoms.reduce((n, a) => n + (a.charge ?? 0), 0)}`;
};
const LYS = "[O-]C(=O)[C@@H]([NH3+])CCCC[NH3+]", ARG = "[O-]C(=O)[C@@H]([NH3+])CCCNC(N)=[NH2+]", HIS = "[O-]C(=O)[C@@H]([NH3+])Cc1c[nH]c[nH+]1", GLU = "[O-]C(=O)CC[C@H]([NH3+])C(=O)[O-]";

describe("an amino acid's ion of one charge in all has the word that says so, whichever of its atoms hold the hydrons (P-103.2.4.3)", () => {
  it.each([
    ["the lysine salt of the rule, with two cations and one anion", `${LYS}.[Cl-]`, ["L-lysinium(1+) chloride"]],
    ["the same with the hydron at N2, as the rule draws it", "OC(=O)[C@@H]([NH3+])CCCCN.[Cl-]", ["L-lysinium(1+) chloride", "(1S)-5-amino-1-carboxypentan-1-aminium chloride"]],
    ["the same with the hydron at N6", "OC(=O)[C@@H](N)CCCC[NH3+].[Cl-]", ["L-lysinium(1+) chloride", "(5S)-5-amino-5-carboxypentan-1-aminium chloride"]],
    ["the ion alone", LYS, ["L-lysinium(1+)", "(2S)-2,6-bis(azaniumyl)hexanoate"]],
    ["of the other hand", "[O-]C(=O)[C@H]([NH3+])CCCC[NH3+].[Br-]", ["D-lysinium(1+) bromide"]],
    ["an acetate", `${LYS}.CC(=O)[O-]`, ["L-lysinium(1+) acetate"]],
    ["two cations beside a sulfate", `${LYS}.${LYS}.[O-]S(=O)(=O)[O-]`, ["bis[L-lysinium(1+)] sulfate"]],
    ["ornithine", "[O-]C(=O)[C@@H]([NH3+])CCC[NH3+].[Cl-]", ["L-ornithinium(1+) chloride"]],
    ["arginine", `${ARG}.[Cl-]`, ["L-argininium(1+) chloride"]],
    ["arginine, the charge drawn on the other N of its guanidine", "[O-]C(=O)[C@@H]([NH3+])CCC[NH+]=C(N)N.[Cl-]", ["L-argininium(1+) chloride"]],
    ["histidine, with water", `${HIS}.[Cl-].O`, ["L-histidinium(1+) chloride monohydrate"]],
    ["histidine, the charge drawn on the other N of its ring", "[O-]C(=O)[C@@H]([NH3+])Cc1c[nH+]c[nH]1.[Cl-]", ["L-histidinium(1+) chloride"]],
    ["sodium beside an acid with its N+", `[Na+].${GLU}`, ["monosodium L-glutamate", "sodium (2S)-2-azaniumylpentanedioate"]],
    ["the same with the hydron on the acid beside the centre", "[Na+].N[C@@H](CCC(=O)[O-])C(=O)O", ["monosodium L-glutamate", "sodium (4S)-4-amino-4-carboxybutanoate"]],
    ["two such anions beside magnesium", "[Mg+2].[O-]C(=O)C[C@H]([NH3+])C(=O)[O-].[O-]C(=O)C[C@H]([NH3+])C(=O)[O-]", ["magnesium bis(hydrogen L-aspartate)", "magnesium bis[(S)-azaniumylbutanedioate]"]],
    ["both in one salt", `${ARG}.${GLU}`, ["L-argininium(1+) hydrogen L-glutamate"]],
  ])("%s", (_, smiles, wanted) => {
    const m = input(smiles);
    expect(names(m)).toEqual(wanted);
    for (let k = 1; k <= 10; k++) expect(names(turned(m, k))).toEqual(wanted);
    const read = readName(wanted[0]);
    expect("readings" in read && [...new Set(read.readings.map((r) => said(r.input)))]).toEqual([said(m)]);
  }, 30_000);

  it.each([
    ["L-argininium(1+) chloride", `${ARG}.[Cl-]`], ["L-histidinium(1+) chloride", `${HIS}.[Cl-]`], ["L-ornithinium(1+) bromide", "[O-]C(=O)[C@@H]([NH3+])CCC[NH3+].[Br-]"],
    ["L-lysinium(1+) chloride", "OC(=O)[C@@H]([NH3+])CCCCN.[Cl-]"], ["L-lysine monohydrochloride", "OC(=O)[C@@H](N)CCCCN.Cl"],
  ])("%s is read", (name, smiles) => { const read = readName(name); expect("readings" in read && read.readings.map((r) => r.identity)).toEqual([identity(input(smiles)).text]); });

  it("two whole molecules, and the ion with two charges, keep their names", () => {
    expect(names(input("OC(=O)[C@@H](N)CCCCN.Cl"))[0]).toBe("L-lysine hydrochloride");
    expect(names(input("OC(=O)[C@@H]([NH3+])CCCC[NH3+].[Cl-].[Cl-]"))[0]).toBe("L-lysinium(2+) dichloride");
  });
});
