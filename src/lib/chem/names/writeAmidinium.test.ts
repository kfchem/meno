/**
 * The cation of a guanidine or an amidine has one name whichever N its charge is drawn on, with the lowest places that any drawing gives
 * (P-73.1.2.1, P-14.4).
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { chargeWays, sameButForCharge } from "./amidinium";
import { writeName, writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as never;
const named = (smiles: string) => { const w = writeNames(input(smiles)); return "names" in w ? [w.names[0].name, w.names[0].preferred] : [w.none]; };

const WRITTEN: [name: string, preferred: boolean, ...drawings: string[]][] = [
  ["N,N-dimethylguanidinium", true, "CN(C)C(N)=[NH2+]", "CN(C)C(=[NH2+])N", "C[N+](C)=C(N)N"],
  ["N-methylguanidinium", true, "CNC(N)=[NH2+]", "C[NH+]=C(N)N"],
  ["N-phenylguanidinium", true, "NC(=[NH2+])Nc1ccccc1", "NC(N)=[NH+]c1ccccc1"],
  // (senior to an acid, P-41)
  ["N-(carboxymethyl)-N-methylguanidinium", false, "CN(CC(=O)O)C(N)=[NH2+]", "C[N+](CC(=O)O)=C(N)N"],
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

describe("the charge that two N of one ring share, or one of a ring and one outside (P-73.1.2.1): one name however it is drawn", () => {
  const written = (smiles: string) => { const w = writeName(input(smiles)); return "name" in w ? [w.name, w.preferred] : w; };
  it.each([
    // (indicated hydrogen, then the cation, then the groups together and as they are cited, P-14.4 (c), (d), (f), (g))
    ["CCC[n+]1ccn(C)c1", "CCCn1cc[n+](C)c1", "1-methyl-3-propyl-1H-imidazol-3-ium", true],
    ["CCC[n+]1cn(C)c2cc(F)ccc12", "CCCn1c[n+](C)c2cc(F)ccc12", "5-fluoro-3-methyl-1-propyl-1H-1,3-benzimidazol-3-ium", true],
    ["C[N+]1=CN(CC)CC1", "CN1C=[N+](CC)CC1", "1-ethyl-3-methyl-4,5-dihydro-1H-imidazol-3-ium", true],
    ["CCC[n+]1cnn(C)c1", "CCCn1cn[n+](C)c1", "1-methyl-4-propyl-1H-1,2,4-triazol-4-ium", false],
    // (the parent with the ending of an imine, P-73.7 (d), or the one that has a name: which is preferred is not said)
    ["CCN(CC)C=[N+]1CCOCC1", "CC[N+](CC)=CN1CCOCC1", "N,N-diethyl-1-(morpholin-4-yl)methaniminium", false],
    ["CN(C)C(=[N+]1CCCCC1)N(C)C", "C[N+](C)=C(N1CCCCC1)N(C)C", "1-[bis(dimethylamino)methylidene]piperidin-1-ium", false],
    // (two such charges: the like rings are found however each is drawn)
    ["CC[n+]1ccn(c1)CCCC[n+]1ccn(CC)c1.[Br-].[Br-]", "CCn1cc[n+](c1)CCCC[n+]1ccn(CC)c1.[Br-].[Br-]", "1,1'-(butane-1,4-diyl)bis(3-ethyl-1H-imidazol-3-ium) dibromide", false],
    ["OC(=O)CC[n+]1ccn(C)c1", "OC(=O)CCn1cc[n+](C)c1", "1-(2-carboxyethyl)-3-methyl-1H-imidazol-3-ium", true],
  ])("%s, %s", (one, other, name, preferred) => {
    expect(sameButForCharge(input(one), input(other))).toBe(true);
    expect([written(one), written(other)]).toEqual([[name, preferred], [name, preferred]]);
  });
});

describe("the charge that an N of a ring and one on that ring share: on the one in the ring, not said to be preferred", () => {
  // (the ion is one in both drawings; no rule was found that says which N has the charge in the preferred name)
  it.each([
    ["C[n+]1ccccc1N", "CN1C=CC=CC1=[NH2+]", "2-amino-1-methylpyridin-1-ium"],
    ["C[n+]1ccc(N(C)C)cc1", "CN1C=CC(=[N+](C)C)C=C1", "4-(dimethylamino)-1-methylpyridin-1-ium"],
    ["C[n+]1ccc(N)c2ccccc12.[I-]", "CN1C=CC(=[NH2+])c2ccccc12.[I-]", "4-amino-1-methylquinolin-1-ium iodide"],
    // (two N of the ring, and one on it)
    ["CN1C=C[N+](C)=C1N", "CN1C=CN(C)C1=[NH2+]", "2-amino-1,3-dimethyl-1H-imidazol-3-ium"],
    // (a ring without other double bonds too)
    ["C[N+]1=C(N)CCC1", "CN1CCCC1=[NH2+]", "5-amino-1-methyl-3,4-dihydro-2H-pyrrol-1-ium"],
    // (two N of the ring, apart)
    ["CN1C=CC(N)=[NH+]C1=O", "CN1C=CC(=[NH2+])NC1=O", "4-amino-1-methyl-2-oxo-2,3-dihydropyrimidin-1-ium"],
    // (over three rings)
    ["C[n+]1c2cc(N(C)C)ccc2cc2ccc(N(C)C)cc12", "CN1c2cc(N(C)C)ccc2C=C2C=CC(=[N+](C)C)C=C12", "3,6-bis(dimethylamino)-10-methylacridin-10-ium"],
    // (beside an anion)
    ["C[n+]1ccccc1NCCCC([O-])=O", "CN1C=CC=CC1=[NH+]CCCC([O-])=O", "4-[(1-methylpyridin-1-ium-2-yl)amino]butanoate"],
    // (two such rings)
    ["C[n+]1ccccc1NCCNc1cccc[n+]1C", "C[n+]1ccccc1NCC[NH+]=C1C=CC=CN1C", "2,2'-[ethane-1,2-diylbis(azanediyl)]bis(1-methylpyridin-1-ium)"],
  ])("%s, %s", (one, other, name) => {
    expect(sameButForCharge(input(one), input(other))).toBe(true);
    expect([named(one), named(other)]).toEqual([[name, false], [name, false]]);
  });
  it("is no matter of an N that the double bonds do not reach", () => {
    expect(named("C[n+]1cccc(N)c1")).toEqual(["3-amino-1-methylpyridin-1-ium", true]);
    expect(sameButForCharge(input("C[n+]1ccccc1N"), input("C[n+]1cccc(N)c1"))).toBe(false);
  });
});

describe("a charge that an atom of another ring or of a chain can have as well: which one the preferred name has it on is not said", () => {
  const written = (smiles: string) => { const w = writeName(input(smiles)); return "name" in w ? [w.name, w.preferred] : w; };
  it.each([
    ["C[n+]1ccc(cc1)-c1ccc(N(C)C)cc1", "4-[4-(dimethylamino)phenyl]-1-methylpyridin-1-ium", false],
    ["CN(C)c1ccc(cc1)C=Cc1cc[n+](C)cc1", "4-{2-[4-(dimethylamino)phenyl]ethen-1-yl}-1-methylpyridin-1-ium", false],
    ["CN(C)C=Cc1cc[n+](C)cc1.[I-]", "4-[2-(dimethylamino)ethen-1-yl]-1-methylpyridin-1-ium iodide", false],
    ["CN(C)c1ccc(cc1)C1=[N+](C)c2ccccc2C1(C)C", "2-[4-(dimethylamino)phenyl]-1,3,3-trimethyl-3H-indol-1-ium", false],
    ["NC(=[NH2+])c1ccc(cc1)N(C)C", "4-(dimethylamino)benzene-1-carboximidamidium", false],
    // (O and S give it to N, and to one of their own kind, P-73.7 (c))
    ["CN(C)c1cc[o+]cc1", "4-(dimethylamino)pyrylium", false],
    ["CSc1cc[s+]cc1", "4-(methylsulfanyl)thiopyrylium", false],
    // (where it meets that of an anion the compound can be drawn without charges)
    ["C[n+]1ccc(cc1)-c1ccc([O-])cc1", "4-(1-methylpyridin-1-ium-4-yl)phenoxide", false],
    ["C[n+]1ccc(cc1)-c1cccc([O-])c1", "3-(1-methylpyridin-1-ium-4-yl)phenoxide", true],
    // (where no double bonds lead to the other N)
    ["C[n+]1ccc(cc1)-c1cccc(N(C)C)c1", "4-[3-(dimethylamino)phenyl]-1-methylpyridin-1-ium", true],
    ["C[n+]1ccc(cc1)Cc1ccc(N(C)C)cc1", "4-{[4-(dimethylamino)phenyl]methyl}-1-methylpyridin-1-ium", true],
    ["CN(C)c1ccc(cc1)-[n+]1ccccc1", "1-[4-(dimethylamino)phenyl]pyridin-1-ium", true],
    // (and N keeps it from O and S)
    ["COc1cc[n+](C)cc1", "4-methoxy-1-methylpyridin-1-ium", true],
    ["COc1ccc(cc1)C=Cc1cc[n+](C)cc1", "4-[2-(4-methoxyphenyl)ethen-1-yl]-1-methylpyridin-1-ium", true],
  ])("%s is %s, preferred %s", (smiles, name, preferred) => expect(written(smiles)).toEqual([name, preferred]));
});

describe("the charge that two N of one ring share over its double bonds: one name however it is drawn (P-73.1.2.1, P-14.4)", () => {
  const written = (smiles: string) => { const w = writeName(input(smiles)); return "name" in w ? w.name : w; };
  it.each([
    ["CCn1ccc[n+]1C", "CC[n+]1cccn1C", "1-ethyl-2-methyl-1H-pyrazol-2-ium"],
    ["CCn1cc[n+](C)n1", "CC[n+]1ccn(C)n1", "1-ethyl-3-methyl-1H-1,2,3-triazol-3-ium"],
    ["CCn1c2ccccc2c[n+]1C", "CC[n+]1c2ccccc2cn1C", "1-ethyl-2-methyl-1H-indazol-2-ium"],
    ["C[n+]1ccn2ccccc12", "Cn1cc[n+]2ccccc12", "1-methylimidazo[1,2-a]pyridin-1-ium"],
    // (between rings the one that leaves a ring of six its three double bonds)
    ["C[n+]1ccc2c(c1)[nH]c1ccccc12", "CN1C=CC2=C3C=CC=CC3=[NH+]C2=C1", "2-methyl-9H-pyrido[3,4-b]indol-2-ium"],
    ["Cn1cnc2c1nc[n+](C)c2N", "Cn1cnc2c1ncn(C)c2=[NH2+]", "6-amino-1,9-dimethyl-9H-purin-1-ium"],
  ])("%s, %s", (one, other, name) => {
    expect(sameButForCharge(input(one), input(other))).toBe(true);
    expect([written(one), written(other)]).toEqual([name, name]);
  });
});

describe("whether such a name is said to be the preferred one", () => {
  it("does not hang on where the double bonds of the rings are drawn", () => {
    const both = ["C[N+]1=C2NC=CC2=CC=C1", "C[N+]1=CC=CC2=C1NC=C2"].map(named);
    expect(both).toEqual([["7-methyl-1H-pyrrolo[2,3-b]pyridin-7-ium", false], ["7-methyl-1H-pyrrolo[2,3-b]pyridin-7-ium", false]]);
  });
});
