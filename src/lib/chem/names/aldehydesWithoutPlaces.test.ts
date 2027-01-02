import { expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as never).text;

// (an aldehyde's carbon has one hydrogen and no bond to spare: a group there makes a ketone or an acid's halide, a double bond a ketene,
//  and neither is what a name that gives no place says, P-66.6.1.1.1)
it.each([
  ["phenylethanal", ["O=CCc1ccccc1"]],
  ["chloroethanal", ["O=CCCl"]],
  ["trichloroethanal", ["O=CC(Cl)(Cl)Cl"]],
  ["methylpropanal", ["CC(C)C=O"]],
  ["chloropropanal", ["CC(Cl)C=O", "O=CCCCl"]],
  ["propenal", ["C=CC=O"]],
  ["butenal", ["CC=CC=O", "C=CCC=O"]],
  ["butenedial", ["O=CC=CC=O"]],
  ["phenylpropenal", ["C=C(C=O)c1ccccc1", "O=CC=Cc1ccccc1"]],
])("a group or a double bond that %s gives no place leaves the aldehyde one", (name, smiles) => {
  const r = readName(name);
  expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual(smiles.map(of));
});

it("puts either there where nothing else has room, or where the name says so", () => {
  const first = (name: string) => {
    const r = readName(name);
    return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
  };
  expect(first("phenylmethanal")).toEqual([of("O=Cc1ccccc1")]);
  expect(first("1-phenylethanal")).toEqual([of("CC(=O)c1ccccc1")]);
  expect(first("prop-1-enal")).toEqual([of("CC=C=O")]);
  expect(first("ethenal")).toContain("no place");
});
