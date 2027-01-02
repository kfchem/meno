/** Places that a written name leaves out, and how those of fusion atoms with primes are written and put in order. Structures made for this file, names worked out by the rule. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as IdentityInput;
const written = (smiles: string) => {
  const w = writeNames(input(smiles));
  return "names" in w ? w.names.map((n) => `${n.name}${n.preferred ? "" : " (not said to be preferred)"}`) : [w.none];
};
const named = (smiles: string, name: string) => {
  expect(written(smiles)).toEqual([name]);
  const r = readName(name);
  expect("readings" in r ? r.readings.map((x) => x.identity) : [r.stopped.said]).toEqual([identity(input(smiles)).text]);
};

// P-14.3.4.3: one group on a parent with one kind of hydrogen has no place
describe("one group on a fused ring whose CH are all alike", () => {
  it.each([
    ["Brc1cc2ccc3ccc4ccc5ccc6ccc1c1c2c3c4c5c61", "bromocoronene"],
    ["Cc1cnc2nccnc2n1", "methylpyrazino[2,3-b]pyrazine"],
    // two groups have their places, and so has one where there are two kinds of hydrogen
    ["Brc1c(Br)c2ccc3ccc4ccc5ccc6ccc1c1c2c3c4c5c61", "1,2-dibromocoronene"],
    ["Brc1ccc2c3ccccc3c3ccccc3c2c1", "2-bromotriphenylene"],
  ])("%s", (smiles, name) => named(smiles, name));
});

// P-14.3.4.4, P-14.3.4.5: no isomer by moving a group of the one CH2 there is
describe("groups on ethenone", () => {
  it.each([
    ["FC(F)=C=O", "difluoroethenone"],
    ["BrC(Cl)=C=O", "bromo(chloro)ethenone"],
  ])("%s", (smiles, name) => named(smiles, name));
});

// P-14.3.5: 3'a and not 3a', and 5' before 7
describe("places with primes", () => {
  it.each([
    ["C(CC)C=1C=CC2(C=CC=CC12)C12C=CC=CC2=CC=C1", "1-propyl-3a,3'a-biindene"],
    ["N1C(=CC2C1C=CC=C2)C=1NC2C(C1)C=CC=C2", "3a,3'a,7a,7'a-tetrahydro-1H,1'H-2,2'-biindole"],
    ["C12C3(NCC(CC=C1)C2)C1CC=CC(CC3)C1", "3-aza-2,2'-spirobi[bicyclo[3.3.1]nonane]-6',7-diene"],
  ])("%s", (smiles, name) => named(smiles, name));
});
