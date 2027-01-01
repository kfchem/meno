import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const is = (smiles: string) => identity(smilesInput(smiles) as never).text;
const readings = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const formula = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) return r.stopped.said;
  const { atoms } = r.readings[0].input;
  return `C${atoms.filter((a) => a.el === "C").length}H${atoms.reduce((n, a) => n + (a.hs ?? 0), 0)}N${atoms.filter((a) => a.el === "N").length}`;
};

describe("porphyrins with hydro prefixes have the hydrogens the name says, and no more (P-31.1.4.2.4)", () => {
  // (porphyrin is C20H14N4)
  it.each([
    ["2,3-dihydroporphyrin", "C20H16N4"],
    ["2,3,7,8-tetrahydroporphyrin", "C20H18N4"],
    ["5,10-dihydroporphyrin", "C20H16N4"],
    ["5,22-dihydroporphyrin", "C20H16N4"],
    ["5,10,12,13,20,24-hexahydroporphyrin", "C20H20N4"],
    ["5,10,15,20,22,24-hexahydroporphyrin", "C20H20N4"],
  ])("%s is %s", (name, of) => expect(formula(name)).toBe(of));
  // (the rings between two CH2 have hydrogen on nitrogen, and the one with 12 and 13 reduced has its double bond to 11)
  it("where 21 and 23 do not fit, other nitrogens have the two", () =>
    expect(readings("5,10,12,13,20,24-hexahydroporphyrin")).toEqual([is("C1c2ccc([nH]2)Cc2ccc([nH]2)CC2=NC(CC2)=Cc2ccc1[nH]2")]));
  it("one hydro prefix alone is refused", () => expect(readings("5-hydroporphyrin")[0]).toMatch(/does not fit the double bonds/));
});
