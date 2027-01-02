import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

/** The name written, and that it is read as the compound it was written of. */
const both = (smiles: string, name: string) => {
  expect(writeName(smilesInput(smiles) as never)).toMatchObject({ name });
  const r = readName(name);
  expect("readings" in r ? r.readings.map((x) => x.identity) : r).toEqual([identity(smilesInput(smiles) as never).text]);
};

describe("a row of like rings before the ending of a charge (P-16.5.2.1)", () => {
  it("stands in square brackets, with no hyphen after a group (P-16.2.4.1)", () => {
    both("CCC[n+]1ccc(cc1)-c1cc[n+](CCC)cc1", "1,1'-dipropyl[4,4'-bipyridine]-1,1'-diium");
    both("CCC[n+]1cccc(c1)-c1ccncc1", "1-propyl[3,4'-bipyridin]-1-ium");
    both("CC[N+]1(CC)CCC(CC1)C1CC[N+](CC)(CC)CC1", "1,1,1',1'-tetraethyl[4,4'-bipiperidine]-1,1'-diium");
    both("CC[n+]1c(ccc2ccccc12)-c1ccc2ccccc2n1", "1-ethyl[2,2'-biquinolin]-1-ium");
  });

  it("is left alone where the charge is on another ring", () => {
    both("CC[n+]1ccc(cc1)-c1ccc(cc1)-c1ccccc1", "4-([1,1'-biphenyl]-4-yl)-1-ethylpyridin-1-ium");
  });
});
