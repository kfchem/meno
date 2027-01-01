import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

const written = (smiles: string) => writeName(smilesInput(smiles));

describe("bridged rings by the rules of von Baeyer", () => {
  // (their bridged fused names, "1,4-methanonaphthalene", come first, P-25.4 and P-52.2.4.1: these are not said to be preferred)
  it.each([
    ["tricyclo[5.2.1.0^2,6]decane", "C1CC2C(C1)C1CCC2C1"],
    ["tricyclo[6.2.1.0^2,7]undeca-2,4,6-triene", "C1CC2CC1c1ccccc12"],
    ["11-oxatricyclo[6.2.1.0^2,7]undeca-2,4,6-triene", "C1CC2OC1c1ccccc12"],
    ["(1R,8S)-tricyclo[6.2.1.0^2,7]undeca-2,4,6,9-tetraene", "C1[C@@H]2C=C[C@H]1c1ccccc12"],
  ])("writes %s, whose rings are fused too", (name, smiles) => {
    expect(written(smiles)).toEqual({ name, preferred: false });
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
