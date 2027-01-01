import { describe, expect, it } from "vitest";
import { ABBREVIATIONS } from "../abbreviations";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { PROTECTING } from "./table/protecting";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [];
};
const FMOC = "O=C(OCC1c2ccccc2-c2ccccc21)";

describe("protecting groups by their letters", () => {
  it("has each from the labels' table", () => {
    const labels = new Set(ABBREVIATIONS.flatMap((a) => [a.label, ...(a.also ?? [])]).map((l) => l.toLowerCase()));
    expect(PROTECTING.filter((r) => !labels.has(r.word))).toEqual([]);
    expect(PROTECTING.length).toBeGreaterThan(20);
  });

  it.each([
    ["N-Alloc-L-alanine", "C=CCOC(=O)N[C@@H](C)C(=O)O"],
    ["N-Teoc-L-alanine", "C[Si](C)(C)CCOC(=O)N[C@@H](C)C(=O)O"],
    ["N-Troc-L-serine", "ClC(Cl)(Cl)COC(=O)N[C@@H](CO)C(=O)O"],
    ["S-Acm-L-cysteine", "N[C@@H](CSCNC(C)=O)C(=O)O"],
    ["O-tBu-L-serine", "N[C@@H](COC(C)(C)C)C(=O)O"],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it.each([
    ["N-epsilon-Boc-L-lysine", "N[C@@H](CCCCNC(=O)OC(C)(C)C)C(=O)O"],
    ["N\u03b5-Boc-L-lysine", "N[C@@H](CCCCNC(=O)OC(C)(C)C)C(=O)O"],
    ["Nepsilon-Boc-L-lysine", "N[C@@H](CCCCNC(=O)OC(C)(C)C)C(=O)O"],
    ["N-alpha-Boc-L-lysine", "NCCCC[C@H](NC(=O)OC(C)(C)C)C(=O)O"],
    ["N(alpha)-Boc-L-phenylalanine", "CC(C)(C)OC(=O)N[C@@H](Cc1ccccc1)C(=O)O"],
    ["N-alpha-Fmoc-N-epsilon-Boc-L-lysine", `${FMOC}N[C@@H](CCCCNC(=O)OC(C)(C)C)C(=O)O`],
    ["N-delta-Boc-L-ornithine", "N[C@@H](CCCNC(=O)OC(C)(C)C)C(=O)O"],
    ["N-gamma-trityl-L-asparagine", "N[C@@H](CC(=O)NC(c1ccccc1)(c1ccccc1)c1ccccc1)C(=O)O"],
    ["N-alpha-Fmoc-N-omega-Pbf-L-arginine", `${FMOC}N[C@@H](CCCNC(=N)NS(=O)(=O)c1c(C)c(C)c2OC(C)(C)Cc2c1C)C(=O)O`],
    ["N-alpha-Boc-N-omega-Mtr-L-arginine", "CC(C)(C)OC(=O)N[C@@H](CCCNC(=N)NS(=O)(=O)c1c(C)c(C)c(OC)cc1C)C(=O)O"],
    ["N-omega-Pmc-L-arginine", "N[C@@H](CCCNC(=N)NS(=O)(=O)c1c(C)c(C)c2OC(C)(C)CCc2c1C)C(=O)O"],
    ["N-tau-trityl-L-histidine", "N[C@@H](Cc1cn(C(c2ccccc2)(c2ccccc2)c2ccccc2)cn1)C(=O)O"],
  ])("puts a group on the nitrogen of its letter: %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("refuses a letter the acid has no nitrogen by, and the short letters away from an amino acid", () => {
    for (const name of ["N-epsilon-Boc-L-alanine", "N-omega-Boc-L-lysine", "N-epsilon-methylaniline", "4-Pbf-benzene"]) expect(read(name), name).toEqual([]);
  });
});
