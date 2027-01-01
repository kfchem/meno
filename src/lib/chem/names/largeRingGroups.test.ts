import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const check = (rows: [name: string, smiles: string][]) =>
  it.each(rows)("%s", (name, smiles) => {
    expect(read(name)[0]).toBe(of(smiles));
  });

// P-29.2, P-22.2.3, P-31.1.4: the older form of a group leaves "ane" out before a place as well as without one
describe("groups of large rings and chains with the place before yl and no an", () => {
  check([
    ["N-(1,4,7-triazacyclododec-9-yl)acetamide", "CC(=O)NC1CNCCNCCNCCC1"],
    ["N-(1,4,7-triazacyclododecan-9-yl)acetamide", "CC(=O)NC1CNCCNCCNCCC1"],
    ["N-(2,5-dioxo-6-propan-2-yl-1,4-diazacyclotridec-3-yl)acetamide", "CC(=O)NC1NC(=O)C(C(C)C)CCCCCCCNC1=O"],
    ["azacyclotridec-13-yl acetate", "CC(=O)OC1CCCCCCCCCCCN1"],
    ["1-oxa-4-azacyclododec-3-yl acetate", "CC(=O)OC1COCCCCCCCCN1"],
    ["pent-2-yl acetate", "CCCC(C)OC(C)=O"],
    ["4-(1-methoxybut-2-yl)phenol", "COCC(CC)c1ccc(O)cc1"],
    ["3-oxapent-1-yl acetate", "CCOCCOC(C)=O"],
  ]);
  it("keeps the place of a ring that has nothing else in it at 1", () => expect(read("cyclododec-3-yl acetate")[0]).toMatch(/^Locant 3 is not on/));
});

// P-15.3.1.2.2, P-15.3.2.1: what stands on each end of a centre, its places from the centre outwards
describe("centres whose ends are groups or rows of groups", () => {
  check([
    ["oxydi(ethane-2,1-diyl) diacetate", "CC(=O)OCCOCCOC(C)=O"],
    ["oxydiethane-2,1-diyl diacetate", "CC(=O)OCCOCCOC(C)=O"],
    ["1,1'-(iminodioctane-8,1-diyl)diguanidine", "NC(=N)NCCCCCCCCNCCCCCCCCNC(N)=N"],
    ["N,N'-[oxybis(propane-2,1-diyl)]diacetamide", "CC(=O)NCC(C)OC(C)CNC(C)=O"],
    ["N,N'-[oxybis(propane-1,2-diyl)]diacetamide", "CC(=O)NC(C)COCC(C)NC(C)=O"],
    ["2,2'-[methylenebis(4,1-phenyleneoxymethylene)]bis(oxirane)", "C1OC1COc1ccc(cc1)Cc1ccc(cc1)OCC1CO1"],
    ["piperazine-1,4-diyldipropane-3,1-diyl diacetate", "CC(=O)OCCCN1CCN(CC1)CCCOC(C)=O"],
    ["4,4'-[(2-hydroxypropane-1,3-diyl)bis(oxy)]dibenzoic acid", "OC(=O)c1ccc(cc1)OCC(O)COc1ccc(cc1)C(=O)O"],
    ["4,4'-{butane-1,4-diylbis[oxy(2-oxoethane-2,1-diyl)]}dibenzoic acid", "OC(=O)c1ccc(cc1)CC(=O)OCCCCOC(=O)Cc1ccc(cc1)C(=O)O"],
    ["4,4'-{[oxybis(ethane-2,1-diyl)]bis(oxy)}dibenzoic acid", "OC(=O)c1ccc(cc1)OCCOCCOc1ccc(cc1)C(=O)O"],
    ["N,N'-hexamethylenebis(acetamide)", "CC(=O)NCCCCCCNC(C)=O"],
    ["trimethylene diacetate", "CC(=O)OCCCOC(C)=O"],
  ]);
});

// P-16.3.3, P-16.5.1: the number and its group in brackets of their own say no more than without them
describe("a counted group alone in brackets", () => {
  check([
    ["2-hydroxyethyl(trimethyl)azanium", "OCC[N+](C)(C)C"],
    ["benzyl(dimethyl)amine", "CN(C)Cc1ccccc1"],
    ["tert-butyl(dimethyl)silanol", "CC(C)(C)[Si](C)(C)O"],
    ["(tetradecyl)benzene", "CCCCCCCCCCCCCCc1ccccc1"],
    ["(dimethylamino)benzene", "CN(C)c1ccccc1"],
  ]);
});
