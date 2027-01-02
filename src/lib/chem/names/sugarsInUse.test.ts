import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const every = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const stops = (name: string) => "stopped" in readName(name);

/** The first reading, worked by hand from the Fischer projection; beta-D-glucose is OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O. */
const FIRST: [string, string][] = [
  // sugars' groups in an anion, and in the group of a glycoside (P-102.6.1)
  ["4-(beta-D-glucopyranosyloxy)benzoate", "OC[C@H]1O[C@@H](Oc2ccc(cc2)C([O-])=O)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["4-[(6-deoxy-alpha-L-mannopyranosyl)oxy]phenyl beta-D-glucopyranoside", "OC[C@H]1O[C@@H](Oc2ccc(cc2)O[C@H]3[C@@H]([C@@H]([C@H]([C@@H](O3)C)O)O)O)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["beta-D-glucopyranosyl benzoate", "OC[C@H]1O[C@@H](OC(=O)c2ccccc2)[C@H](O)[C@@H](O)[C@@H]1O"],
  // a group in place of hydrogen, with a letter where the prefixes say nothing (P-102.5.3.4, P-102.5.6.7.1)
  ["(1S)-1,5-anhydro-1-phenyl-D-glucitol", "OC[C@H]1O[C@@H](c2ccccc2)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["(1R)-1,5-anhydro-1-C-phenyl-D-glucitol", "OC[C@H]1O[C@H](c2ccccc2)[C@H](O)[C@@H](O)[C@@H]1O"],
  // (with its OH gone the same end takes the group as it always did)
  ["1-deoxy-1-phenyl-D-ribitol", "c1ccccc1C[C@H](O)[C@H](O)[C@H](O)CO"],
  ["2-C-methyl-D-erythritol", "C[C@](CO)([C@@H](CO)O)O"],
  // a second carbonyl group in the ring (P-102.5.2.4)
  ["D-lyxo-hexopyranos-2-ulose", "OC[C@H]1OC(O)C(=O)[C@@H](O)[C@H]1O"],
];

describe("sugars' names as they are met", () => {
  it.each(FIRST)("%s", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));
  it("has the 2-ulose where the chain's name has no place, the open chain last", () => {
    expect(every("1-deoxy-D-threo-pentulose").slice(-1)).toEqual([known("CC(=O)[C@H]([C@@H](CO)O)O")]);
    expect(every("D-arabino-hexulose")).toEqual(every("D-arabino-hex-2-ulose"));
  });
  it("has a sugar on an oxygen of glycerol", () => {
    expect(every("3-O-beta-D-galactopyranosyl-sn-glycerol")).toEqual(every("(2R)-2,3-dihydroxypropyl beta-D-galactopyranoside"));
    expect(every("3-O-(beta-D-galactosyl)-sn-glycerol")[0]).toBe(every("3-O-beta-D-galactopyranosyl-sn-glycerol")[0]);
  });
  it.each([
    ["alpha-D-ribose 1,5-diphosphate", "alpha-D-ribose 1,5-bis(phosphate)"],
    ["D-arabinofuranose 5-monophosphate", "D-arabinofuranose 5-phosphate"],
    ["beta-D-glucopyranose, 2-amino-2-deoxy-", "2-amino-2-deoxy-beta-D-glucopyranose"],
    ["5-deoxy-aldehydo-D-ribose", "aldehydo-5-deoxy-D-ribose"],
    ["beta-D-galactopyranosyl-(1-> 4)-D-glucose", "beta-D-galactopyranosyl-(1->4)-D-glucose"],
  ])("%s is %s", (name, same) => {
    expect(stops(same)).toBe(false);
    expect(every(name)).toEqual(every(same));
  });
  it.each([
    // (no letter where a prefix speaks of the centre, nor where there is none)
    "(2S)-2-C-methyl-D-glucopyranose", "(1S)-1,5-anhydro-D-glucitol",
    // (an O may be meant)
    "6-methyl-D-glucose", "5-acetyl-D-ribose", "1-phenyl-D-glucitol",
    "D-lyxo-hexopyranos-5-ulose",
  ])("%s is not read", (name) => expect(stops(name)).toBe(true));
});

describe("a hand with a place on a chain whose double bond has none (P-31.1.4.3.4)", () => {
  it.each([
    ["(9Z)-octadecenoic acid", "CCCCCCCC/C=C\\CCCCCCCC(=O)O"],
    ["(9Z)-octadecenoyl chloride", "CCCCCCCC/C=C\\CCCCCCCC(=O)Cl"],
    ["(9Z,12Z)-octadecadienoic acid", "CCCCC/C=C\\C/C=C\\CCCCCCCC(=O)O"],
    ["(3E)-hexene", "CC/C=C/CC"],
  ])("%s has its double bond there, and no other reading", (name, smiles) => expect(every(name)).toEqual([known(smiles)]));
});
