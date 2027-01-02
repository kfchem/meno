/**
 * Zwitterions, and ions with an anion in them, whose cation is a ring's: the anion is the parent and the ring a prefix (P-74.1.3, P-73.6), or both stand on one ring (P-74.1.2); and a charge in a
 * row of N, which has the low place (P-14.4 (c), P-73.5.3.2). The names were worked out by hand first.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { sameButForCharge } from "./amidinium";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const said = (m: IdentityInput) => { const w = writeName(m); return "none" in w ? w.none : w.name + (w.preferred ? " (preferred)" : ""); };
/** The same with its atoms and bonds in another order. */
function reordered(m: IdentityInput, step: number, from: number): IdentityInput {
  const order = (n: number) => { const left = [...Array(n).keys()]; return left.slice().map((_, k) => left.splice((from + k * step) % left.length, 1)[0]); };
  const atoms = order(m.atoms.length);
  return { ...m, atoms: atoms.map((i) => m.atoms[i]), bonds: order(m.bonds.length).map((i) => m.bonds[i]).map((b) => ({ ...b, a: atoms.indexOf(b.a), b: atoms.indexOf(b.b) })) };
}
const ORDERS = [[1, 3], [3, 1], [5, 2], [7, 4], [11, 0]];

const IONS: [name: string, ...drawings: string[]][] = [
  // (the anion before a ring with its charge on O or S, P-41, P-74.1.3; the ring's own word as a prefix too, P-73.3.2)
  ["2-[3,6-bis(diethylamino)xanthylium-9-yl]benzoate", "CCN(CC)c1ccc2c(-c3ccccc3C(=O)[O-])c3ccc(=[N+](CC)CC)cc3oc2c1", "CCN(CC)c1ccc2c(-c3ccccc3C(=O)[O-])c3ccc(N(CC)CC)cc3[o+]c2c1"],
  ["4-(4,6-diphenylpyrylium-2-yl)benzoate", "[O-]C(=O)c1ccc(cc1)-c1cc(-c2ccccc2)cc(-c2ccccc2)[o+]1"],
  ["3-(thioxanthylium-9-yl)propanoate", "[O-]C(=O)CCc1c2ccccc2[s+]c2ccccc12"],
  ["[7-(diethylamino)chromenylium-3-yl]methanesulfonate", "CCN(CC)c1ccc2cc(CS(=O)(=O)[O-])c[o+]c2c1", "CC[N+](CC)=c1ccc2cc(CS(=O)(=O)[O-])coc2c1"],
  ["4-(isochromenylium-4-yl)phenoxide", "[O-]c1ccc(cc1)-c1c[o+]cc2ccccc12"],
  // (without a word of its own by the bonding number, P-73.3.1)
  ["{[7-(dimethylamino)-5λ4-phenothiazin-5-ylium-3-yl](methyl)amino}acetate", "CN(C)c1ccc2nc3ccc(cc3[s+]c2c1)N(C)CC(=O)[O-]", "CN(C)c1ccc2nc3ccc(=[N+](C)CC(=O)[O-])cc3sc2c1"],
  // (the acid on the ring itself, P-74.1.2)
  ["7-(dimethylamino)chromenylium-3-carboxylate", "CN(C)c1ccc2cc(C(=O)[O-])c[o+]c2c1"],
  ["3,7-bis(dimethylamino)-5λ4-phenothiazin-5-ylium-1-carboxylate", "CN(C)c1ccc2nc3c(C(=O)[O-])cc(=[N+](C)C)cc3sc2c1"],
  // (with a cation more than anions, P-41: anions before cations)
  ["3,5-di(pyridin-1-ium-1-yl)benzoate", "[O-]C(=O)c1cc(cc(c1)-[n+]1ccccc1)-[n+]1ccccc1"],
  ["3-(pyrylium-4-yl)-4-(pyridin-1-ium-1-yl)butanoate", "[O-]C(=O)CC(C[n+]1ccccc1)c1cc[o+]cc1"],
  ["2-[(1-methylpyridin-1-ium-3-yl)methyl]-3-(trimethylazaniumyl)propanoate", "C[n+]1cccc(c1)CC(C(=O)[O-])C[N+](C)(C)C"],
  // (two rings joined, a charge on each, P-73.5.1.1)
  ["3-(1'-methyl[4,4'-bipyridine]-1,1'-diium-1-yl)propanoate", "[O-]C(=O)CC[n+]1ccc(cc1)-c1cc[n+](C)cc1"],
  ["3-[1'-(3-sulfonatopropyl)[4,4'-bipyridine]-1,1'-diium-1-yl]propane-1-sulfonate", "[O-]S(=O)(=O)CCC[n+]1ccc(cc1)-c1cc[n+](CCCS(=O)(=O)[O-])cc1"],
  // (a cation alone: the ring with N before the one with O, P-73.7 (c), and the ending of an amine before both, P-73.7 (d))
  ["4-{2-[3,6-bis(dimethylamino)xanthylium-9-yl]ethyl}-1-methylpyridin-1-ium", "CN(C)c1ccc2c(CCc3cc[n+](C)cc3)c3ccc(=[N+](C)C)cc3oc2c1", "CN(C)c1ccc2c(CCc3cc[n+](C)cc3)c3ccc(N(C)C)cc3[o+]c2c1"],
  ["4-[3,6-bis(dimethylamino)xanthylium-9-yl]-N,N,N-trimethylbutan-1-aminium", "CN(C)c1ccc2c(CCCC[N+](C)(C)C)c3ccc(=[N+](C)C)cc3oc2c1"],
  // (the free valence of a prefix has the low place before its charge, P-73.6 (1))
  ["N,N,N-trimethyl-2-(pyrazin-4-ium-2-yl)ethan-1-aminium", "C[N+](C)(C)CCc1c[nH+]ccn1"], ["N,N,N-trimethyl-2-(pyrazin-1-ium-2-yl)ethan-1-aminium", "C[N+](C)(C)CCc1cncc[nH+]1"],
  ["N,N,N-trimethyl-2-(3-methylpyrimidin-3-ium-4-yl)ethan-1-aminium", "C[N+](C)(C)CCc1ccnc[n+]1C"],
  // (an acid with its hydrogen beside the anions of others stays an acid, P-72.6.1)
  ["2-{5-[1-(5-carboxypentyl)-3,3-dimethyl-5-sulfonato-1,3-dihydro-2H-indol-2-ylidene]penta-1,3-dien-1-yl}-1-ethyl-3,3-dimethyl-3H-indol-1-ium-5-sulfonate",
    "CC1(C)C(=CC=CC=CC2=[N+](CCCCCC(=O)O)c3ccc(cc3C2(C)C)S(=O)(=O)[O-])N(CC)c2ccc(cc12)S(=O)(=O)[O-]", "CC1(C)C(C=CC=CC=C2N(CCCCCC(=O)O)c3ccc(cc3C2(C)C)S(=O)(=O)[O-])=[N+](CC)c2ccc(cc12)S(=O)(=O)[O-]"],
  // (a charge in a row of N: low before the groups, each of which has its place said)
  ["2-ethyl-1-methyldiazen-1-ium", "C[NH+]=NCC"], ["1-ethyl-2-methyldiazen-1-ium", "CC[NH+]=NC"], ["1,2-diphenyldiazen-1-ium", "c1ccccc1[NH+]=Nc1ccccc1"],
  ["2-[4-(dimethylamino)phenyl]-1-phenyldiazen-1-ium", "C[N+](C)=C1C=CC(C=C1)=NNc1ccccc1", "CN(C)c1ccc(cc1)N=[NH+]c1ccccc1"],
  ["2-ethyl-1-methylhydrazin-1-ium", "CCN[NH2+]C"], ["3-methyltriaz-2-en-1-ium", "CN=N[NH3+]"],
];

describe("an anion beside a ring's cation, and a charge in a row of N", () => {
  it.each(IONS)("%s", (name, ...drawings) => {
    for (const s of drawings) expect([s, said(input(s))]).toEqual([s, name]);
    const r = readName(name);
    expect("readings" in r && r.readings.length === 1 && drawings.every((s) => r.readings[0].identity === identity(input(s)).text || sameButForCharge(r.readings[0].input, input(s)))).toBe(true);
  });
  it.each(IONS)("%s, in five orders of the atoms", (name, ...drawings) => {
    for (const [step, from] of ORDERS) expect(said(reordered(input(drawings[drawings.length - 1]), step, from))).toBe(name);
  }, 30_000);
  it("and the acid of the same ion has its drawing", () => expect(said(input("CCN(CC)c1ccc2c(-c3ccccc3C(=O)O)c3ccc(=[N+](CC)CC)cc3oc2c1"))).toBe("9-(2-carboxyphenyl)-3,6-bis(diethylamino)xanthylium"));
  it("and with an acid kept beside a metal", () => expect(said(input("CC1(C)C(=CC=CC=CC2=[N+](CCCCCC(=O)O)c3ccc(cc3C2(C)C)S(=O)(=O)[O-])N(CC)c2ccc(cc12)S(=O)(=O)[O-].[Na+]"))).toBe(`sodium ${IONS.find(([name]) => name.includes("carboxypentyl"))![0]}`), 30_000);
  it("and beside a metal", () => expect(said(input("CCN(CC)c1ccc2c(-c3ccc(cc3S(=O)(=O)[O-])S(=O)(=O)[O-])c3ccc(=[N+](CC)CC)cc3oc2c1.[Na+]"))).toBe("sodium 4-[3,6-bis(diethylamino)xanthylium-9-yl]benzene-1,3-disulfonate"));
});
