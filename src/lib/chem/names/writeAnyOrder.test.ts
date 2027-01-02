/** A structure has one name, whatever order its atoms come in: a place the rules leave to a choice is settled by what is there, not by the drawing. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { measured } from "../../../testing/timeouts";
import { identity, type IdentityInput } from "../identity";
import { writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;

/** The same structure with its atoms and bonds in another order: every `step`th, from the `from`th. */
function reordered(m: IdentityInput, step: number, from: number): IdentityInput {
  const order = (n: number) => {
    const left = [...Array(n).keys()];
    return left.slice().map((_, k) => left.splice((from + k * step) % left.length, 1)[0]);
  };
  const atoms = order(m.atoms.length);
  const at = (a: number) => (a < 0 ? a : atoms.indexOf(a));
  return {
    ...m,
    atoms: atoms.map((i) => { const { tetra, ...a } = m.atoms[i]; return tetra ? { ...a, tetra: { ...tetra, neighbours: tetra.neighbours.map(at) } } : a; }),
    bonds: order(m.bonds.length).map((i) => m.bonds[i]).map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })),
  };
}
const said = (m: IdentityInput) => {
  const w = writeNames(m);
  return "none" in w ? [] : w.names.map(({ name, preferred }) => (preferred ? `${name} (preferred)` : name));
};

describe("one name in every order of the atoms", () => {
  it.each([
    // (the places are alike in the acid: P-15.2.1.2)
    ["COC(=O)c1ccc(cc1)C(=O)OCC", ["ethyl methyl benzene-1,4-dicarboxylate (preferred)"]],
    ["COC(=O)c1ccc(C(=O)OCC)c(Cl)c1", ["1-ethyl 4-methyl 2-chlorobenzene-1,4-dicarboxylate (preferred)"]],
    // (three of them, or hands in the acid: numbered, the low place to the group cited first, P-14.4 (g))
    ["COC(=O)c1cc(cc(c1)C(=O)OCC)C(=O)OC", ["1-ethyl 3,5-dimethyl benzene-1,3,5-tricarboxylate (preferred)"]],
    ["COC(=O)[C@H]1CC[C@@H](C1)C(=O)OCC", ["1-ethyl 3-methyl (1S,3S)-cyclopentane-1,3-dicarboxylate"]],
    // (two acids alike)
    ["CC(=O)OCC(C)OC(C)=O", ["propane-1,2-diyl diacetate (preferred)"]],
    ["CS(=O)(=O)OCC(C)OS(C)(=O)=O", ["propane-1,2-diyl dimethanesulfonate (preferred)"]],
    // (two nitrogens on one carbon)
    ["NCNCNC", ["N-(aminomethyl)-N'-methylmethanediamine"]],
    ["CNCN", ["N-methylmethanediamine"]],
    // (a parent that is its own mirror image)
    ["CN1[C@@H]2CC[C@H]1CC(=O)C2", ["tropan-3-one", "(1R,5S)-8-methyl-8-azabicyclo[3.2.1]octan-3-one"]],
    // (a parent numbered alike from either side, with a hand in what it carries; and one that is a mirror image in each way)
    ["CN1[C@@H]2CC[C@H]1C[C@@H](C2)OC(=O)[C@@H](O)C", ["tropan-3β-yl (2S)-2-hydroxypropanoate", "(1R,3s,5S)-8-methyl-8-azabicyclo[3.2.1]octan-3-yl (2S)-2-hydroxypropanoate"]],
    ["CN1[C@H]2C[C@H](O)[C@@H]1CC(=O)C2", ["ent-6α-hydroxytropan-3-one", "(1S,5S,6S)-6-hydroxy-8-methyl-8-azabicyclo[3.2.1]octan-3-one"]],
    // (more small rings than a smallest set has)
    ["C12CC3CCC1CC3CC2", ["tricyclo[4.4.0.0^3,8]decane (preferred)"]],
    ["C12C3C1C4C2C5C3C45", ["pentacyclo[3.3.0.0^2,4.0^3,7.0^6,8]octane (preferred)"]],
    ["C1CC2(CC3)CCC3(CC2)CCCCCCCCC1", ["tricyclo[11.2.2.2^1,13]nonadecane (preferred)"]],
  ])("%s", (smiles, names) => {
    const m = input(smiles);
    expect(said(m)).toEqual(names);
    for (const [step, from] of [[1, 3], [3, 1], [5, 2], [7, 4], [11, 0], [2, 5]]) {
      const other = reordered(m, step, from);
      expect(identity(other).text).toBe(identity(m).text);
      expect(said(other)).toEqual(names);
    }
  }, measured(600));
});
