/** Ions with cations of several kinds, one of them on a ring, and with three unlike ones on rings (P-73.5.3, P-73.6, P-73.7). The names were worked out by hand first; none is said to be the preferred one. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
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
const ORDERS = [[1, 3], [3, 1], [5, 2], [7, 4], [11, 0], [2, 5], [13, 1], [4, 3], [6, 7], [9, 2]];

const IONS: [name: string, smiles: string][] = [
  // (three rings with a charge each: the lower place for what joins them, P-45.2.2; the most groups, P-45.2.1)
  ["1-methyl-2-{3-(1-methylpyridin-1-ium-4-yl)-2-[(1-methylpyridin-1-ium-4-yl)methyl]propyl}pyridin-1-ium", "C[n+]1ccccc1CC(Cc1cc[n+](C)cc1)Cc1cc[n+](C)cc1"],
  ["1-methyl-3-[(1-methylpyridin-1-ium-2-yl)methyl]-5-[(1-methylpyridin-1-ium-4-yl)methyl]pyridin-1-ium", "C[n+]1cc(Cc2cc[n+](C)cc2)cc(Cc2cccc[n+]2C)c1"],
  // (the ring with its charge on N before one on P, O or S, P-73.7 (c))
  ["1-methyl-2-[2-(trimethylphosphaniumyl)ethyl]pyridin-1-ium", "C[n+]1ccccc1CC[P+](C)(C)C"],
  ["2-[2-(dimethylsulfaniumyl)ethyl]-1-methylpyridin-1-ium", "C[n+]1ccccc1CC[S+](C)C"],
  ["1,1-dimethyl-2-[2-(trimethylphosphaniumyl)ethyl]pyrrolidin-1-ium", "C[N+]1(C)CCCC1CC[P+](C)(C)C"],
  ["2-{2-[(dimethylsulfaniumyl)methyl]-3-(trimethylphosphaniumyl)propyl}-1-methylpyridin-1-ium", "C[n+]1ccccc1CC(C[S+](C)C)C[P+](C)(C)C"],
  // (the indicated hydrogen has the low place, then the charge, P-14.4 (b), (c))
  ["1-ethyl-3-[2-(trimethylphosphaniumyl)ethyl]-1H-imidazol-3-ium", "CCn1cc[n+](CC[P+](C)(C)C)c1"],
  ["6-[2-(dimethylsulfaniumyl)ethyl]-1-methylpyrimidin-1-ium", "C[n+]1cnccc1CC[S+](C)C"],
  ["3-[2-(dimethylsulfaniumyl)ethyl]pyrazin-1-ium", "C[S+](C)CCc1c[nH+]ccn1"],
  ["3-[2-(dimethylsulfaniumyl)ethyl]-1-methylpyrazin-1-ium", "C[S+](C)CCc1c[n+](C)ccn1"],
  ["3-[2-(dimethylsulfaniumyl)ethyl]-5-methylphenazin-5-ium", "C[n+]1c2cc(CC[S+](C)C)ccc2nc2ccccc12"],
  // (before a ring with its charge on S)
  ["1-[2-(1-methylthiophen-1-ium-2-yl)ethyl]pyridin-1-ium", "C[s+]1cccc1CC[n+]1ccccc1"],
  // (two rings and S)
  ["2-{2-[2-(dimethylsulfaniumyl)ethyl]-4-(1-methylpyridin-1-ium-4-yl)butyl}-1-methylpyridin-1-ium", "C[n+]1ccc(CCC(CC[S+](C)C)Cc2cccc[n+]2C)cc1"],
  // (the ending of an amine before the ring, and before P)
  ["N,N-dimethyl-N-[(1-methylpyridin-1-ium-4-yl)methyl]-3-(trimethylphosphaniumyl)propan-1-aminium", "C[n+]1ccc(C[N+](C)(C)CCC[P+](C)(C)C)cc1"],
  // (and before that of an imine, P-73.7 (d), P-41)
  ["3-(dimethylazaniumylidene)-N,N,N-trimethylpropan-1-aminium", "C[N+](C)(C)CCC=[N+](C)C"],
  ["4-{[4-(dimethylamino)phenyl][4-(dimethylazaniumylidene)cyclohexa-2,5-dien-1-ylidene]methyl}-N,N,N-trimethylanilinium", "CN(C)c1ccc(cc1)C(c1ccc(cc1)[N+](C)(C)C)=C1C=CC(C=C1)=[N+](C)C"],
];

describe("cations of several kinds, one on a ring, or three on unlike rings", () => {
  it.each(IONS)("%s", (name, smiles) => {
    const m = input(smiles), r = readName(name);
    expect(said(m)).toBe(name);
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(m).text]);
  });
  it.each(IONS)("%s, in ten orders of the atoms", (name, smiles) => {
    const m = input(smiles);
    for (const [step, from] of ORDERS) expect(said(reordered(m, step, from))).toBe(name);
  }, 30_000);
  it("beside their anions", () => expect(said(input("C[n+]1ccccc1CC[S+](C)C.[Cl-].[Cl-]"))).toBe("2-[2-(dimethylsulfaniumyl)ethyl]-1-methylpyridin-1-ium dichloride"));
  it("and where one of two rings shares its charge, from each drawing", () => {
    for (const s of ["C[n+]1ccc(NCCNc2cccc[n+]2C)cc1", "CN1C=CC(=[NH+]CCNc2cccc[n+]2C)C=C1", "C[n+]1ccc(NCC[NH+]=C2C=CC=CN2C)cc1"]) expect(said(input(s))).toBe("1-methyl-2-({2-[(1-methylpyridin-1-ium-4-yl)amino]ethyl}amino)pyridin-1-ium");
  });
});
