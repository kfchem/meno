/** Salts as they are sold: acid salts, mixed salts, a base with two acids, and water that two units share (P-65.6.2, P-77.1, P-14.8.2); worked by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const said = (m: IdentityInput) => { const w = writeNames(m); return "names" in w ? w.names[0].name : w.none; };
const turned = (m: IdentityInput): IdentityInput => {
  const n = m.atoms.length, at = (x: number) => (x < 0 ? x : n - 1 - x);
  return { ...m, atoms: m.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) } } : a)).reverse(), bonds: m.bonds.map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })).reverse() };
};
const check = (smiles: string, name: string) => {
  const m = input(smiles), read = readName(name);
  expect([said(m), said(turned(m))]).toEqual([name, name]);
  expect("readings" in read && read.readings.some((r) => r.identity === identity(m).text)).toBe(true);
};

describe("water that two of a compound or salt share (P-14.8.2)", () => {
  it.each([
    ["C[NH3+].C[NH3+].[Cl-].[Cl-].O", "methanaminium chloride hemihydrate"],
    ["C[NH3+].C[NH3+].[Cl-].[Cl-].O.O.O", "methanaminium chloride sesquihydrate"],
    ["CN(C)CCO.CN(C)CCO.Cl.Cl.O", "2-(dimethylamino)ethan-1-ol hydrochloride hemihydrate"],
    ["[Ca+2].[O-]S(=O)(=O)[O-].[Ca+2].[O-]S(=O)(=O)[O-].O", "calcium sulfate hemihydrate"],
    ["CC(=O)Nc1ccccc1.CC(=O)Nc1ccccc1.O", "N-phenylacetamide hemihydrate"],
    // (three units and two are no halves)
    ["[Ca+2].[Ca+2].[Ca+2].[O-]P(=O)([O-])[O-].[O-]P(=O)([O-])[O-].O", "tricalcium bis(phosphate) monohydrate"],
  ])("%s", check);
  it("has no word where two units share four or three share one", () => {
    for (const s of ["CN.CN.Cl.Cl.O.O.O.O.O", "CN.CN.CN.Cl.Cl.Cl.O"]) expect(said(input(s))).not.toMatch(/hydrate/);
  });
});

describe("an acid that keeps a hydron (P-65.6.2.3)", () => {
  it.each([
    // (method (2) where the free acid has no prefix on the anion)
    ["[K+].OC(=O)C(=O)[O-]", "potassium hydrogen oxalate"],
    ["[Ca+2].OC(=O)C(=O)[O-].OC(=O)C(=O)[O-]", "calcium bis(hydrogen oxalate)"],
    ["C[NH3+].OC(=O)C(=O)[O-].O", "methanaminium hydrogen oxalate monohydrate"],
    // (method (1), the preferred one)
    ["[K+].O[C@H]([C@@H](O)C(=O)O)C(=O)[O-]", "potassium (2R,3R)-3-carboxy-2,3-dihydroxypropanoate"],
    ["[Na+].[Na+].OC(CC(=O)O)(CC(=O)[O-])C(=O)[O-]", "disodium 2-(carboxymethyl)-2-hydroxybutanedioate"],
    ["[Ca+2].OP(=O)(O)[O-].OP(=O)(O)[O-]", "calcium bis(dihydrogen phosphate)"],
    ["[Na+].[K+].OP(=O)([O-])[O-]", "potassium sodium hydrogen phosphate"],
  ])("%s", check);
});

describe("salts of two cations or two anions (P-65.6.2.1)", () => {
  it.each([
    ["[NH4+].[NH4+].[Fe+2].[O-]S(=O)(=O)[O-].[O-]S(=O)(=O)[O-]", "diammonium iron(2+) bis(sulfate)"],
    ["C[NH3+].CC[NH3+].[O-]S(=O)(=O)[O-]", "ethanaminium methanaminium sulfate"],
    ["[NH3+]CC[NH3+].CC(=O)[O-].[Cl-]", "ethane-1,2-bis(aminium) acetate chloride"],
  ])("%s", check);
});
