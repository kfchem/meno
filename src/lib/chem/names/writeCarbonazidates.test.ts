import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

/** Carbonic acid with the azido group for one OH, carbonazidic acid, and its esters (P-65.2.1.4): read, and the esters written. */
const key = (smiles: string) => identity(smilesInput(smiles)).text;
const read = (name: string) => { const r = readName(name); return "readings" in r ? r.readings.map((x) => key(x.smiles)) : r.stopped.said; };

describe("esters of carbonazidic acid", () => {
  it.each([
    ["tert-butyl carbonazidate", "CC(C)(C)OC(=O)N=[N+]=[N-]"],
    ["2-methoxyethyl carbonazidate", "COCCOC(=O)N=[N+]=[N-]"],
    ["cyclopentyl carbonazidate", "[N-]=[N+]=NC(=O)OC1CCCC1"],
  ])("%s is written and read back", (name, smiles) => {
    const written = writeName(smilesInput(smiles));
    expect("name" in written ? written.name : written.none).toBe(name);
    expect(read(name)).toEqual([key(smiles)]);
  });

  it("the acid is read, and an acyl azide and an azide keep their names", () => {
    expect(read("carbonazidic acid")).toEqual([key("OC(=O)N=[N+]=[N-]")]);
    expect(writeName(smilesInput("CCCC(=O)N=[N+]=[N-]"))).toMatchObject({ name: "butanoyl azide" });
    expect(writeName(smilesInput("CCCCN=[N+]=[N-]"))).toMatchObject({ name: "1-azidobutane" });
  });
});
