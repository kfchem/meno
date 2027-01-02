import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const every = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => identity(fromSmiles(smiles) as never).text;

/** Worked by hand from the Fischer projections; beta-D-glucose is OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O. */
const GLUCOSYL = (on: string) => `OC[C@H]1O[C@@H](${on})[C@H](O)[C@@H](O)[C@@H]1O`;
const FIRST: [string, string][] = [
  // the ketoses of fucose and rhamnose, 6-deoxy-L-tagatose and 6-deoxy-L-fructose (2-Carb-10, 2-Carb-4)
  // a capital after a prefix and after a bracket
  ["(D)-Glucopyranose", "OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O"],
  // the other ester group of a phosphate at the anomeric atom, before it or after it (P-65.6.3.3.2)
  ["beta-D-glucopyranosyl octyl hydrogen phosphate", GLUCOSYL("OP(=O)(O)OCCCCCCCC")],
  ["beta-D-glucopyranosyl 3-aminopropyl hydrogen phosphate", GLUCOSYL("OP(=O)(O)OCCCN")],
  ["ethyl beta-D-glucopyranosyl hydrogen phosphate", GLUCOSYL("OP(=O)(O)OCC")],
  // an ester by its acid (P-65.6.3.2)
  ["4-methoxybenzoic acid beta-D-glucopyranosyl ester", GLUCOSYL("OC(=O)c2ccc(OC)cc2")],
  ["beta-D-glucopyranuronic acid ethyl ester", "CCOC(=O)[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
  // the group of a uronic acid with the acid said after it (2-Carb-22)
  ["ethyl 6-O-(beta-D-glucopyranosyluronic acid)-beta-D-glucopyranoside", "CCO[C@@H]1O[C@H](CO[C@@H]2O[C@@H]([C@@H](O)[C@H](O)[C@H]2O)C(O)=O)[C@@H](O)[C@H](O)[C@H]1O"],
  // a group on the N of the one amino group (P-62.2.4.1)
  ["1-O-(beta-D-glucopyranosyl)-N-hexanoyl-2-amino-1,3-octadecanediol", GLUCOSYL("OCC(NC(=O)CCCCC)C(O)CCCCCCCCCCCCCCC")],
];

describe("sugars' names as they are met", () => {
  // (D-tagatose is 3S,4S,5R and D-fructose 3S,4R,5R; the L sugars' letters are the others, and without the OH at 6 none changes)
  it.each([["keto-L-fuculose", "(3R,4R,5S)-1,3,4,5-tetrahydroxyhexan-2-one"], ["keto-L-rhamnulose", "(3R,4S,5S)-1,3,4,5-tetrahydroxyhexan-2-one"]])("%s is %s", (name, systematic) => expect(every(name)).toEqual(every(systematic)));

  it.each(FIRST)("%s", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));

  it.each([
    ["L-threo-Pentulose", "L-threo-pentulose"], ["L-xylo-Hex-2-ulosonic acid", "L-xylo-hex-2-ulosonic acid"], ["1-(2-Deoxy-beta-D-ribofuranosyl)-5-iodouracil", "1-(2-deoxy-beta-D-ribofuranosyl)-5-iodouracil"],
    ["L-fuculose", "6-deoxy-L-tagatose"], ["L-rhamnulose", "6-deoxy-L-fructose"],
  ])("%s is %s", (name, plain) => {
    expect(every(plain).length).toBeGreaterThan(0);
    expect(every(name)).toEqual(every(plain));
  });

  it("a chain's sugars without D or L are read as both, all by the likelier hand first", () => {
    const open = every("beta-galactopyranosyl-(1->4)-beta-glucopyranose");
    const said = (a: string, b: string) => every(`beta-${a}-galactopyranosyl-(1->4)-beta-${b}-glucopyranose`)[0];
    expect(open).toHaveLength(4);
    expect(open[0]).toBe(said("D", "D"));
    expect(new Set(open)).toEqual(new Set([said("D", "D"), said("D", "L"), said("L", "D"), said("L", "L")]));
    // (one that says its letter keeps it)
    expect(every("beta-D-galactopyranosyl-(1->4)-beta-glucopyranose")).toEqual([said("D", "D"), said("D", "L")]);
  });
});
