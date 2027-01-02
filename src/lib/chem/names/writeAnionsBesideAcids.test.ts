// Anions of oximes drawn as E or Z and of amines with a centre (P-72.2.2.2.2, P-72.2.2.2.4), carbanions beside an ester of phosphorus (P-72.2.2.1, P-41), ions with two charges on one N or on ethyne
// (P-72.2.2.2.3, P-72.2.2.1), esters of phosphorothioic acid with unlike groups (P-67.1.3.2) and salts of one acid with more and fewer of its hydrons: in ten orders of the atoms, and read back.
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i], ...(b.cisTrans ? { stereo: { refs: b.cisTrans.refs, cis: b.cisTrans.cis } } : {}) })),
  } as never;
};
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** The atoms in another order, the bonds too. */
function reordered(m: IdentityInput, k: number): IdentityInput {
  const order = (n: number) => { let s = k + 1; while (gcd(s, n) > 1) s++; return Array.from({ length: n }, (_, i) => (i * s + k) % n); };
  const atoms = order(m.atoms.length), at = (x: number) => atoms.indexOf(x);
  return { ...m, atoms: atoms.map((i) => { const a = m.atoms[i]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((x) => (x < 0 ? x : at(x))) } } : a; }), bonds: order(m.bonds.length).map((i) => m.bonds[i]).map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: b.stereo.refs.map(at) as [number, number] } } : {}) })) };
}
const name = (m: IdentityInput) => { const made = writeName(m); return "none" in made ? made.none : made.name; };
const read = (of: string) => { const r = readName(of); return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said; };

describe("anions", () => {
  it.each([
    ["[Na+].CC/C(C)=N/[O-]", "sodium (E)-(butan-2-ylidene)aminoxide"],
    ["[Na+].CC/C(C)=N\\[O-]", "sodium (Z)-(butan-2-ylidene)aminoxide"],
    ["[Na+].c1ccccc1/C=N/[O-]", "sodium (E)-benzylideneaminoxide"],
    ["[Na+].C[C@H](CC)/C=N/[O-]", "sodium (E)-[(2R)-2-methylbutylidene]aminoxide"],
    ["[Na+].CCC[C@H](C)[N-]C(N)=N", "sodium carbamimidoyl[(2S)-pentan-2-yl]azanide"],
    ["[Li+].[CH2-]P(=O)(OCC)OCC", "lithium (diethoxyphosphoryl)methanide"],
    ["[Na+].CCOC(=O)[CH-]P(=O)(OCC)OCC", "sodium 1-(diethoxyphosphoryl)-2-ethoxy-2-oxoethan-1-ide"],
    ["[Na+].N#C[CH-]P(=O)(OCC)OCC", "sodium cyano(diethoxyphosphoryl)methanide"],
    ["[Li+].C[CH-]P(=O)(OCC)OCC", "lithium 1-(diethoxyphosphoryl)ethan-1-ide"],
    ["[Li+].[CH2-]P(=O)(c1ccccc1)c1ccccc1", "lithium (diphenylphosphinoyl)methanide"],
    ["[C-]#[C-]", "ethynediide"],
    ["[Ca+2].[C-]#[C-]", "calcium ethynediide"],
    ["C[N-2]", "methanaminediide"],
    ["[Li+].[Li+].[N-2]c1ccccc1", "dilithium benzenaminediide"],
    ["[Li+].[Li+].CC(C)(C)[N-2]", "dilithium 2-methylpropan-2-aminediide"],
    ["[Na+].COP(=S)([O-])OCC", "sodium O-ethyl O-methyl phosphorothioate"],
    ["[Na+].COP(=S)([S-])OCC", "sodium O-ethyl O-methyl phosphorodithioate"],
    ["[Na+].[Na+].[Na+].OC(=O)[O-].[O-]C(=O)[O-]", "trisodium carbonate hydrogencarbonate"],
    ["[Na+].[Na+].[Na+].OC(=O)[O-].[O-]C(=O)[O-].O.O", "trisodium carbonate hydrogencarbonate dihydrate"],
    ["[K+].[K+].[K+].OS(=O)(=O)[O-].[O-]S(=O)(=O)[O-]", "tripotassium hydrogensulfate sulfate"],
    ["[Mg+2].OC(=O)[O-].[Cl-]", "magnesium chloride hydrogencarbonate"],
  ])("%s: %s", (smiles, wanted) => {
    const m = input(smiles);
    expect(name(m)).toBe(wanted);
    for (let k = 1; k <= 10; k++) expect(name(reordered(m, k))).toBe(wanted);
    expect(read(wanted)).toEqual([identity(m).text]);
  }, 30_000);

  it("a chloride beside a sulfate of several sodium ions may be two salts, and has no name", () => expect(name(input("[Na+].[Na+].[Na+].[Cl-].[O-]S(=O)(=O)[O-]"))).toMatch(/^Meno does not/));
  it("E and Z of an oxime's anion are read with a place too", () => expect(read("sodium [(2E)-butan-2-ylidene]aminoxide")).toEqual(read("sodium (E)-(butan-2-ylidene)aminoxide")));
});
