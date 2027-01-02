import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const said = (m: IdentityInput) => { const w = writeNames(m); return "names" in w ? w.names.map((n) => n.name + (n.preferred ? " (preferred)" : "")) : [w.none]; };
/** The same structure with its atoms and bonds in another order: every `step`th, from the `from`th. */
function reordered(m: IdentityInput, step: number, from: number): IdentityInput {
  const order = (n: number) => { const left = [...Array(n).keys()]; return left.slice().map((_, k) => left.splice((from + k * step) % left.length, 1)[0]); };
  const atoms = order(m.atoms.length), at = (a: number) => (a < 0 ? a : atoms.indexOf(a));
  return {
    ...m,
    atoms: atoms.map((i) => { const { tetra, ...a } = m.atoms[i]; return tetra ? { ...a, tetra: { ...tetra, neighbours: tetra.neighbours.map(at) } } : a; }),
    bonds: order(m.bonds.length).map((i) => m.bonds[i]).map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })),
  };
}
const ORDERS = [[1, 3], [3, 1], [5, 2], [7, 4], [11, 0], [2, 5], [4, 7], [13, 1], [6, 2], [9, 6]];

/** P-74.0, P-74.1.2, P-74.1.3: an anion's centre is senior to a cation's, so the acid's anion is the parent and every cation a prefix, whatever the net charge; worked by hand. */
const MORE_CATIONS: [smiles: string, name: string][] = [
  ["[NH3+][C@@H](Cc1c[nH]c[nH+]1)C(=O)[O-]", "(2S)-2-azaniumyl-3-(1H-imidazol-3-ium-4-yl)propanoate"],
  ["[NH3+]C(c1ccc[nH+]c1)C(=O)[O-]", "azaniumyl(pyridin-1-ium-3-yl)acetate"],
  ["[NH3+]CCC[n+]1ccccc1C(=O)[O-]", "1-(3-azaniumylpropyl)pyridin-1-ium-2-carboxylate"],
  ["[NH3+]c1c[nH+]ccc1C(=O)[O-]", "3-azaniumylpyridin-1-ium-4-carboxylate"],
  ["[NH3+]CC(CS(=O)(=O)[O-])c1cc[nH+]cc1", "3-azaniumyl-2-(pyridin-1-ium-4-yl)propane-1-sulfonate"],
  ["[NH3+]C(Cc1cc[nH+]cc1)P(=O)(O)[O-]", "hydrogen [1-azaniumyl-2-(pyridin-1-ium-4-yl)ethyl]phosphonate"],
  ["[NH3+]Cc1cc([O-])ccc1-c1cc[nH+]cc1", "3-(azaniumylmethyl)-4-(pyridin-1-ium-4-yl)phenoxide"],
  ["[O-]c1c(C[NH3+])cc[nH+]c1", "4-(azaniumylmethyl)pyridin-1-ium-3-olate"],
  ["[O-]C(=O)C[N+](C)(C)CC[n+]1ccccc1", "{dimethyl[2-(pyridin-1-ium-1-yl)ethyl]azaniumyl}acetate"],
  // (two charges on one ring: the e that "-1-yl" took away stands again before "di", P-16.7.1)
  ["[O-]C(=O)CC[NH+]1CC[NH2+]CC1", "3-(piperazine-1,4-diium-1-yl)propanoate"],
  ["[O-]C(=O)C1C[NH2+]CC[NH2+]1", "piperazine-1,4-diium-2-carboxylate"],
  // (and each on its own)
  ["[O-]C(=O)C(c1ccc[nH+]c1)c1cc[nH+]cc1", "(pyridin-1-ium-3-yl)(pyridin-1-ium-4-yl)acetate"],
];

describe("a zwitterion with more cations than anions, one of them a ring's", () => {
  it.each(MORE_CATIONS)("%s", (smiles, name) => {
    const m = input(smiles), names = said(m);
    // (histidine's has the word of its class first, P-103.2.4.3)
    expect(names).toEqual(/imidazol/.test(name) ? ["L-histidinium(1+)", name] : [name]);
    const read = readName(name);
    expect("readings" in read && read.readings.some((r) => r.identity === identity(m).text)).toBe(true);
    for (const [step, from] of ORDERS) expect(said(reordered(m, step, from))).toEqual(names);
    // (eleven names each)
  }, 30000);
});
