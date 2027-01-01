/** Esters of an acid of two carboxyl groups by the places of both, and half esters without the word "hydrogen", against structures written by hand (P-65.6.3.3.2, P-65.6.3.3.5). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const by = (smiles: string) => identity(smilesInput(smiles)).text;

describe("esters by the places of a kept acid's two groups", () => {
  it.each([
    ["1-ethyl 3-methyl malonate", "CCOC(=O)CC(=O)OC"],
    ["4-tert-butyl 1-methyl 2-methylsuccinate", "COC(=O)C(C)CC(=O)OC(C)(C)C"],
    ["1-tert-butyl 4-methyl 2-methylsuccinate", "COC(=O)CC(C)C(=O)OC(C)(C)C"],
    ["1-ethyl 2-methyl 4-nitrophthalate", "CCOC(=O)c1ccc([N+](=O)[O-])cc1C(=O)OC"],
    ["1-methyl 2-aminoterephthalate", "COC(=O)c1ccc(C(=O)O)cc1N"],
    ["1-ethyl 4-methyl maleate", "CCOC(=O)/C=C\\C(=O)OC"],
    ["1-ethyl 4-methyl fumarate", "CCOC(=O)/C=C/C(=O)OC"],
    ["1-O-ethyl 2-O-methyl oxalate", "CCOC(=O)C(=O)OC"],
    // (the number is the acid's: pentyl and no pentan-2-yl)
    ["2-O-pentyl 1-O-propyl oxalate", "CCCCCOC(=O)C(=O)OCCC"],
    ["3-O-ethyl 5-O-methyl 2-methylpyridine-3,5-dicarboxylate", "CCOC(=O)c1cc(C(=O)OC)cnc1C"],
    ["O3-ethyl O5-methyl 2-methylpyridine-3,5-dicarboxylate", "CCOC(=O)c1cc(C(=O)OC)cnc1C"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([by(smiles)]));
});

describe("half esters", () => {
  it.each([
    ["monomethyl succinate", "COC(=O)CCC(=O)O"],
    ["mono-methyl succinate", "COC(=O)CCC(=O)O"],
    ["mono(2-ethylhexyl) phthalate", "CCCCC(CC)COC(=O)c1ccccc1C(=O)O"],
    ["mono-2-hexyl phthalate", "CCCCC(C)OC(=O)c1ccccc1C(=O)O"],
    ["succinic acid monomethyl ester", "COC(=O)CCC(=O)O"],
    ["phthalic acid mono-2-hexyl ester", "CCCCC(C)OC(=O)c1ccccc1C(=O)O"],
    ["benzoic acid monomethyl ester", "COC(=O)c1ccccc1"],
    ["phosphoric acid monoethyl ester", "CCOP(=O)(O)O"],
    ["monoethyl phosphate", "CCOP(=O)(O)O"],
    ["monoprenyl diphosphate", "CC(C)=CCOP(=O)(O)OP(=O)(O)O"],
    ["1-methyl (2S)-2-aminobutanedioate", "COC(=O)[C@@H](N)CC(=O)O"],
  ])("%s", (name, smiles) => expect(all(name)[0]).toBe(by(smiles)));
  // (the number is the group's own, and the acid's other half is not said; an acid of one group has no half)
  it.each(["1-naphthyl succinate", "monomethyl acetate"])("%s stays refused", (name) => expect("stopped" in readName(name)).toBe(true));
});
