import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (smiles: string) => identity(smilesInput(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [`stopped: ${r.stopped.said}`] : r.readings.map((x) => x.identity);
};

/** Each structure worked out by hand from the rule named. */
const ONE: readonly (readonly [rule: string, name: string, smiles: string])[] = [
  ["3AA-2.2.1, the chain's carbons by letters", "beta-bromo-L-alanine", "N[C@@H](CBr)C(=O)O"],
  ["3AA-2.2.1", "gamma-chloro-L-norvaline", "N[C@@H](CC(Cl)C)C(=O)O"],
  ["P-103.1.3.1, the hand before all", "L-beta-nitroalanine", "N[C@@H](CN(=O)=O)C(=O)O"],
  ["P-103.1.3.1", "D-N-propanoylvaline", "N([C@H](C(C)C)C(=O)O)C(=O)CC"],
  ["P-103.1.3.1", "L-p-bromophenylalanine", "N[C@@H](Cc1ccc(Br)cc1)C(=O)O"],
  ["P-103.1.2, near the side chain", "N(pi)-ethyl-L-histidine", "N[C@@H](Cc1cncn1CC)C(=O)O"],
  ["P-103.2.8", "L-tryptophanol", "N[C@@H](Cc1c[nH]c2ccccc12)CO"],
  ["P-103.2.8", "N-acetyl-L-valinal", "CC(=O)N[C@@H](C(C)C)C=O"],
  ["P-103.2.8", "L-prolinol", "N1CCC[C@H]1CO"],
  ["P-103.2.8", "L-valinonitrile", "N[C@@H](C(C)C)C#N"],
  ["P-103.2.8, P-103.3", "N-acetyl-L-valyl-L-lysinal", "CC(=O)N[C@@H](C(C)C)C(=O)N[C@@H](CCCCN)C=O"],
  ["P-103.2.4.2", "L-valinium", "[NH3+][C@@H](C(C)C)C(=O)O"],
  ["P-103.2.4.3.2", "L-lysinium(2+)", "[NH3+][C@@H](CCCC[NH3+])C(=O)O"],
  ["3AA, Addendum 2", "L-selenocysteinylglycine", "N[C@@H](C[SeH])C(=O)NCC(=O)O"],
  ["3AA-2.3", "L-homophenylalanine", "N[C@@H](CCc1ccccc1)C(=O)O"],
  ["3AA-15", "L-isoasparagine", "N[C@@H](CC(=O)O)C(=O)N"],
  ["3AA-16.3", "L-pyroglutamic acid", "N1C(=O)CC[C@H]1C(=O)O"],
  ["3AA-17.2", "L-methionine sulfone", "N[C@@H](CCS(=O)(=O)C)C(=O)O"],
  ["P-103.2.5", "3-(gamma-L-glutamylamino)propanoic acid", "N[C@@H](CCC(=O)NCCC(=O)O)C(=O)O"],
  ["P-66.1.1.3.4", "L-valine-2-naphthylamide", "N[C@@H](C(C)C)C(=O)Nc1ccc2ccccc2c1"],
  ["P-31.1.4.3.4", "N-L-valyl-2-aminonaphthalene", "N[C@@H](C(C)C)C(=O)Nc1ccc2ccccc2c1"],
  ["P-65.2.1.5", "carbobenzoxy-L-valine", "C(=O)(OCc1ccccc1)N[C@@H](C(C)C)C(=O)O"],
  ["P-66.4.1.3.1", "N(5)-(N-ethylcarbamimidoyl)-L-ornithine", "N[C@@H](CCCNC(=N)NCC)C(=O)O"],
  ["P-31.1.4.3.4, 2S,4R", "N-propanoyl-trans-4-hydroxy-L-proline", "CCC(=O)N1C[C@H](O)C[C@H]1C(=O)O"],
  ["general use, the amine on the letter's carbon", "(3S)-beta-phenylalanine", "N[C@@H](CC(=O)O)c1ccccc1"],
];

describe("amino acids and peptides by older words", () => {
  it.each(ONE)("%s: %s", (_, name, smiles) => {
    expect(read(name)[0]).toBe(id(smiles));
  });

  it("gives both nitrogens of histidine's ring for a number, the biochemists' first (3AA-2.2.4)", () => {
    const [near, far] = ["N[C@@H](Cc1cncn1CC)C(=O)O", "N[C@@H](Cc1cn(CC)cn1)C(=O)O"].map(id);
    expect(read("1-ethyl-L-histidine")).toEqual([near, far]);
    expect(read("3-ethyl-L-histidine")).toEqual([far, near]);
  });

  it("keeps histidine itself one compound, drawn as before", () => {
    expect(read("L-histidine")).toEqual([id("N[C@@H](Cc1c[nH]cn1)C(=O)O")]);
    expect(read("glycyl-L-histidine")).toHaveLength(1);
  });

  it("says no charge for a cation that can have two (P-103.2.4.3.2), and no hand for a beta amino acid", () => {
    expect(read("L-lysinium")[0]).toMatch(/^stopped/);
    expect(read("L-beta-leucine")[0]).toMatch(/^stopped/);
  });
});
