import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

const written = (smiles: string) => writeName(smilesInput(smiles));

describe("bridged rings by the rules of von Baeyer", () => {
  // (where two of its rings are fused the bridged fused name comes first, P-25.4 and P-52.2.4.1: ./writeBridgedFused)
  it.each([
    ["octahydro-1H-4,7-methanoindene", "C1CC2C(C1)C1CCC2C1"],
    ["1,2,3,4-tetrahydro-1,4-methanonaphthalene", "C1CC2CC1c1ccccc12"],
    ["1,2,3,4-tetrahydro-1,4-epoxynaphthalene", "C1CC2OC1c1ccccc12"],
    ["(1R,4S)-1,4-dihydro-1,4-methanonaphthalene", "C1[C@@H]2C=C[C@H]1c1ccccc12"],
  ])("writes %s, whose rings are fused too", (name, smiles) => {
    expect(written(smiles)).toEqual({ name, preferred: true });
  });
  it("numbers each of two bridges alike between the same atoms, the senior atom low (P-23.2.6.4, P-23.3.2.2)", () => {
    const name = "17-oxa-18-thiatetracyclo[7.4.3.1^3,7.1^3,7]octadecane";
    expect(written("C12CC3(O4)CCCC4(S3)CC(CCCC1)CCC2")).toMatchObject({ name });
    expect(written("C12CC3(S4)CCCC4(O3)CC(CCCC1)CCC2")).toMatchObject({ name });
  });
  it("leaves rings that are fused only to their own names (P-52.2.4.1)", () => {
    expect(written("C1CCC2C(C1)CCCC2")).toMatchObject({ name: "decahydronaphthalene" });
  });
});
