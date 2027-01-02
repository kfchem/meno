/**
 * The cation of a guanidine or an amidine has one name whichever N its charge is drawn on, with the lowest places that any drawing gives
 * (P-73.1.2.1, P-31.1.4.2.4).
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { chargeWays, sameButForCharge } from "./amidinium";
import { writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as never;
const named = (smiles: string) => { const w = writeNames(input(smiles)); return "names" in w ? [w.names[0].name, w.names[0].preferred] : [w.none]; };

const WRITTEN: [name: string, preferred: boolean, ...drawings: string[]][] = [
  ["N,N-dimethylguanidinium", true, "CN(C)C(N)=[NH2+]", "CN(C)C(=[NH2+])N", "C[N+](C)=C(N)N"],
  ["N-methylguanidinium", true, "CNC(N)=[NH2+]", "C[NH+]=C(N)N"],
  ["N-phenylguanidinium", true, "NC(=[NH2+])Nc1ccccc1", "NC(N)=[NH+]c1ccccc1"],
  // (senior to an acid, P-41)
  ["N-(carboxymethyl)-N-methylguanidinium", true, "CN(CC(=O)O)C(N)=[NH2+]", "C[N+](CC(=O)O)=C(N)N"],
  ["N,N'-dimethylguanidinium", false, "CNC(NC)=[NH2+]", "C[NH+]=C(NC)N"],
  // (the one with two groups is N twice; then the first cited is lower)
  ["N'-ethyl-N,N-dimethyl-N''-propylguanidinium", false, "CCC[NH+]=C(NCC)N(C)C", "CCNC(N(C)C)=[NH+]CCC", "CCNC(NCCC)=[N+](C)C"],
  ["N-ethyl-N,N',N',N''-tetramethylguanidinium", false, "CCN(C)C(NC)=[N+](C)C", "CC[N+](C)=C(NC)N(C)C"],
  ["benzenecarboximidamidium", true, "NC(=[NH2+])c1ccccc1"],
  ["N,N-dimethylethanimidamidium", false, "CC(=[NH2+])N(C)C", "CC(N)=[N+](C)C"],
  ["N,N-dimethylguanidinium chloride", true, "CN(C)C(N)=[NH2+].[Cl-]", "C[N+](C)=C(N)N.[Cl-]"],
];

describe("the cation of a guanidine or an amidine", () => {
  it.each(WRITTEN)("is %s, preferred %s, however it is drawn", (name, preferred, ...drawings) => {
    for (const s of drawings) expect([s, ...named(s)]).toEqual([s, name, preferred]);
  });

  it("is one structure in each drawing, and no other", () => {
    expect(sameButForCharge(input("CN(C)C(N)=[NH2+]"), input("C[N+](C)=C(N)N"))).toBe(true);
    expect(sameButForCharge(input("CN(C)C(N)=[NH2+]"), input("CNC(NC)=[NH2+]"))).toBe(false);
    // (an N of a ring keeps its charge, and one with a double bond of its own has none to give)
    expect(chargeWays(input("NC(=[NH2+])N1CCCCC1"), 2)).toHaveLength(2);
    expect(chargeWays(input("NC(=[NH2+])N=CC"), 2)).toHaveLength(2);
  });
});
