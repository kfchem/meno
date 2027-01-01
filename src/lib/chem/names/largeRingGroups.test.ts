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
