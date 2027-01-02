import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

/** Fused systems that have no name as one here are named by von Baeyer's descriptor (P-23.2), never said to be preferred. Structures made for this test, names worked out by the rules. */
const input = (smiles: string) => smilesInput(smiles) as never;
const written = (smiles: string) => writeName(input(smiles));
const reads = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };
const same = (name: string, smiles: string) => expect(reads(name)).toEqual([identity(input(smiles)).text]);

describe("a fused system that has no name as one", () => {
  it.each([
    // (all eighteen atoms in the main ring, its bridge a bond, divided 13 and 3; the other bond at 4,8 and not at 8,12: P-23.2.5.1)
    ["a large ring with two of five on it", "tricyclo[13.3.0.0^4,8]octadecane", "C12CCC3CCCC3CCCCCCC1CCC2"],
    // (the atom inside is the main bridge, the ring round it divided 6 and 6, the other bonds at 2,6,12,15 and not at 3,7,11,15)
    ["numbers, but no word for its parts", "3,5,14-trioxatetracyclo[6.6.1.0^2,6.0^12,15]pentadecane", "C1CC2CC3C(C4C2C(C1)CO4)OCO3"],
  ])("%s: %s", (_, name, smiles) => {
    expect(written(smiles)).toEqual({ name, preferred: false });
    same(name, smiles);
  });
  it("keeps its own name where it has one", () => expect(written("C1Cc2cccc3cccc1c23")).toMatchObject({ name: "1,2-dihydroacenaphthylene" }));
});

describe("a part of a spiro name", () => {
  it.each([
    // (an atom inside it, 3a^1, has no need to be said: P-25.3.3.3)
    ["P-24.5.1", "spiro[cyclohexane-1,2'-naphtho[1,8-de][1,3]dioxine]", "C1CC2(CCC1)Oc1cccc3cccc(c13)O2"],
    // (each place of a double bond has the primes of its part, as in "[1,1'-bi...]-1(1')-ene")
    ["P-31.1.4.2.4", "spiro[cyclopentane-1,4'-tricyclo[6.2.1.0^2,6]undecan]-2'(6')-ene", "C1CCC2(C1)CC1=C(CC3CCC1C3)C2"],
  ])("%s: %s", (_, name, smiles) => {
    expect(written(smiles)).toMatchObject({ name });
    same(name, smiles);
  });
  it("is not read with a double bond between places that have no bond", () => expect(typeof reads("spiro[cyclopentane-1,4'-tricyclo[6.2.1.0^2,6]undecan]-2'(7')-ene")).toBe("string"));
});
