import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

/**
 * A part joined by two sides or more is cited without the places of its own fusion carbon atoms (P-25.3.8.4). Where such an atom is the first or the last
 * of the run the text has no example but for one side (naphtho[1,8a-b]azirine), and "[3a,3,2-ef]" is in use as well: the name is not said to be preferred.
 */
describe("a fusion carbon atom at the end of the run two parts share", () => {
  it("is not said to be preferred without its place", () =>
    expect(writeName(smilesInput("C1=CC23CCNCc4cccc(c42)OC3CC1"))).toEqual({ name: "5,6,9,10,11,12-hexahydro-4aH-[1]benzofuro[3,2-ef][2]benzazepine", preferred: false }));
  it("stays preferred where the atom stands between two others", () =>
    expect(writeName(smilesInput("O1Sc2cccc3cccc1c23"))).toEqual({ name: "naphtho[1,8-cd][1,2]oxathiole", preferred: true }));
});
