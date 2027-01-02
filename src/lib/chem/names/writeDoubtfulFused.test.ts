import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { nameItalics } from "./italics";
import { readName } from "./read";
import { writeName } from "./write";

/** Fused systems whose numbers are in doubt are named by von Baeyer's descriptor (P-23.2), and an atom inside a system is read by its raised figure (P-25.3.3.3). Structures made for this test, names worked out by the rules. */
const input = (smiles: string) => smilesInput(smiles) as never;
const written = (smiles: string) => writeName(input(smiles));
const reads = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };

describe("a fused system with a carbon that three rings share by four bonds", () => {
  it.each([
    // (all fourteen atoms in the main ring, halved 7 and 5; the other bridges at 1,4,8,13 and not at 2,6,9,11: P-23.2.5.1)
    ["tetracyclo[7.5.0.0^1,13.0^4,8]tetradecane", "C1CC2CC23CCC4CCCC4C3C1"],
  ])("%s, its numbers in doubt, by the descriptor", (name, smiles) => {
    expect(written(smiles)).toEqual({ name, preferred: false });
    expect(reads(name)).toEqual([identity(input(smiles)).text]);
  });
  it("is not numbered from its parts with six rings or more", () => {
    const made = written("c1ccc2c(c1)OC1c3[nH]c4ccccc4c3CC3CCNCC213");
    expect(made).toMatchObject({ preferred: false });
    expect("name" in made && made.name).toMatch(/^[\d,]+-oxa-[\d,]+-diazahexacyclo\[/);
  });
  it("is named from its parts where its numbers are not in doubt, and not said to be preferred", () => {
    expect(written("C1CC2NCCC23c2ccccc2NC3C1")).toEqual({ name: "2,3,3a,4,5,6,6a,7-octahydro-1H-pyrrolo[2,3-d]carbazole", preferred: false });
  });
});

describe("an atom inside a fused system", () => {
  const smiles = "O[C@]12[C@H]3COC(=O)[C@@H]1CCC[C@@H]2CC3";
  it("is written and read with its configuration and its group", () => {
    const made = written(smiles);
    expect("name" in made ? made.name : made.none).toMatch(/^\(3a[RS],3a\^1[RS],5a[RS],8a[RS]\)-3a\^1-hydroxy.*indeno\[1,7-cd\]pyran-/);
    expect(reads("name" in made ? made.name : "")).toEqual([identity(input(smiles)).text]);
  });
  it("has its group read before the parent: 3a^1-hydroxy", () => {
    const at = reads("3a^1-hydroxydecahydro-1H-indeno[1,7-cd]pyran-1-one");
    expect(at).toEqual([identity(input("OC12C3COC(=O)C1CCCC2CC3")).text]);
  });
  it("has the letter of its configuration in italics, the place upright", () => {
    const name = "(3aR,3a^1S)-x";
    expect(nameItalics(name).map((m) => name.slice(m.from, m.to))).toEqual(["R", "S"]);
  });
});
