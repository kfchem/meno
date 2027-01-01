import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const last = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[r.readings.length - 1].identity;
};
const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? 0 : r.readings.length;
};

/** Worked by hand from the Fischer projection, each centre's OH right ("@" going down the chain) or left. */
const HAND: [string, string][] = [
  ["D-glyceraldehyde", "O=C[C@H](O)CO"],
  ["L-glyceraldehyde", "O=C[C@@H](O)CO"],
  ["D-erythrose", "O=C[C@H](O)[C@H](O)CO"],
  ["D-threose", "O=C[C@@H](O)[C@H](O)CO"],
  ["L-threose", "O=C[C@H](O)[C@@H](O)CO"],
  ["D-ribose", "O=C[C@H](O)[C@H](O)[C@H](O)CO"],
  ["D-arabinose", "O=C[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["L-arabinose", "O=C[C@H](O)[C@@H](O)[C@@H](O)CO"],
  ["D-xylose", "O=C[C@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-lyxose", "O=C[C@@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-allose", "O=C[C@H](O)[C@H](O)[C@H](O)[C@H](O)CO"],
  ["D-altrose", "O=C[C@@H](O)[C@H](O)[C@H](O)[C@H](O)CO"],
  ["D-glucose", "O=C[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["aldehydo-D-glucose", "O=C[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-gluco-hexose", "O=C[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["L-glucose", "O=C[C@@H](O)[C@H](O)[C@@H](O)[C@@H](O)CO"],
  ["D-mannose", "O=C[C@@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-gulose", "O=C[C@H](O)[C@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-idose", "O=C[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-galactose", "O=C[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-talose", "O=C[C@@H](O)[C@@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-erythrulose", "OCC(=O)[C@H](O)CO"],
  ["D-ribulose", "OCC(=O)[C@H](O)[C@H](O)CO"],
  ["D-xylulose", "OCC(=O)[C@@H](O)[C@H](O)CO"],
  ["D-psicose", "OCC(=O)[C@H](O)[C@H](O)[C@H](O)CO"],
  ["D-fructose", "OCC(=O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-arabino-hex-2-ulose", "OCC(=O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-sorbose", "OCC(=O)[C@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-tagatose", "OCC(=O)[C@@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-glycero-D-gluco-heptose", "O=C[C@H](O)[C@@H](O)[C@H](O)[C@H](O)[C@H](O)CO"],
  ["D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["alpha-D-glucopyranose", "O1[C@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["\u03b2-D-glucopyranose", "O1[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["b-D-glucopyranose", "O1[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["alpha-L-glucopyranose", "O1[C@@H](O)[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1CO"],
  ["alpha-D-glucofuranose", "O1[C@H](O)[C@H](O)[C@@H](O)[C@H]1[C@H](O)CO"],
  ["beta-D-ribofuranose", "O1[C@@H](O)[C@H](O)[C@H](O)[C@H]1CO"],
  ["beta-D-fructofuranose", "O1[C@@](CO)(O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["beta-D-fructopyranose", "O1[C@@](CO)(O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["beta-D-glucoseptanose", "O1[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["2-deoxy-D-erythro-pentose", "O=CC[C@H](O)[C@H](O)CO"],
  ["2-deoxy-D-ribose", "O=CC[C@H](O)[C@H](O)CO"],
  ["2-deoxy-beta-D-erythro-pentofuranose", "O1[C@@H](O)C[C@H](O)[C@H]1CO"],
  ["2-deoxy-D-ribo-hexose", "O=CC[C@H](O)[C@H](O)[C@H](O)CO"],
  ["6-deoxy-L-galactose", "O=C[C@@H](O)[C@H](O)[C@H](O)[C@@H](O)C"],
  ["L-fucose", "O=C[C@@H](O)[C@H](O)[C@H](O)[C@@H](O)C"],
  ["alpha-L-rhamnopyranose", "O1[C@@H](O)[C@H](O)[C@H](O)[C@@H](O)[C@@H]1C"],
  ["beta-D-quinovopyranose", "O1[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C"],
  ["D-glucosamine", "O=C[C@H](N)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-galactosamine", "O=C[C@H](N)[C@@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-mannosamine", "O=C[C@@H](N)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["N-acetyl-D-glucosamine", "O1C(O)[C@H](NC(C)=O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["2-acetamido-2-deoxy-D-glucopyranose", "O1C(O)[C@H](NC(C)=O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["2-azido-2-deoxy-D-galactopyranose", "O1C(O)[C@H](N=[N+]=[N-])[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["2-deoxy-2-fluoro-alpha-D-glucopyranose", "O1[C@H](O)[C@H](F)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["2,3,4,6-tetra-O-methyl-beta-D-glucopyranose", "O1[C@@H](O)[C@H](OC)[C@@H](OC)[C@H](OC)[C@H]1COC"],
  ["3-O-benzyl-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](OCC2=CC=CC=C2)[C@H](O)[C@H]1CO"],
  ["6-O-trityl-beta-D-glucopyranose 2,4-diacetate", "O1[C@@H](O)[C@H](OC(C)=O)[C@@H](O)[C@H](OC(C)=O)[C@H]1COC(C2=CC=CC=C2)(C3=CC=CC=C3)C4=CC=CC=C4"],
  ["beta-D-glucopyranose pentaacetate", "O1[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["1,2:5,6-di-O-isopropylidene-alpha-D-glucofuranose", "O1[C@@H]2OC(C)(C)O[C@@H]2[C@@H](O)[C@H]1[C@H]3COC(C)(C)O3"],
  ["methyl 4,6-O-benzylidene-alpha-D-glucopyranoside", "O1[C@H](OC)[C@H](O)[C@@H](O)[C@@H]2OC(C3=CC=CC=C3)OC[C@@H]12"],
  ["acetobromo-alpha-D-glucose", "O1[C@H](Br)[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["2,3,4,6-tetra-O-acetyl-alpha-D-glucopyranosyl bromide", "O1[C@H](Br)[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["methyl alpha-D-glucopyranoside", "O1[C@H](OC)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["ethyl beta-D-fructopyranoside", "O1[C@@](CO)(OCC)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["phenyl 1-thio-beta-D-glucopyranoside", "O1[C@@H](SC2=CC=CC=C2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["4-nitrophenyl beta-D-galactopyranoside", "O1[C@@H](OC2=CC=C([N+](=O)[O-])C=C2)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["ethyl 2,3,4,6-tetra-O-benzyl-1-thio-beta-D-glucopyranoside", "O1[C@@H](SCC)[C@H](OCC2=CC=CC=C2)[C@@H](OCC2=CC=CC=C2)[C@H](OCC2=CC=CC=C2)[C@H]1COCC2=CC=CC=C2"],
  ["5-thio-beta-D-galactopyranose", "S1[C@@H](O)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["beta-D-galactopyranosyl-(1->4)-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O[C@H]2[C@H](O)[C@@H](O)[C@@H](O)[C@@H](CO)O2)[C@H]1CO"],
  ["sucrose", "O1[C@H](O[C@@]2(CO)[C@@H](O)[C@H](O)[C@@H](CO)O2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["alpha-D-arabino-hex-3-ulofuranose", "O1[C@]([C@H](O)CO)(O)[C@H](O)[C@H](O)C1"],
];

/** Names beside the systematic name the recommendations give, or that is known, with its R and S: read by the rules for chains and rings. */
const SAME: [string, string][] = [
  ["alpha-D-glucopyranose", "(2S,3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol"],
  ["beta-D-glucopyranose", "(2R,3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol"],
  ["alpha-L-glucopyranose", "(2R,3S,4R,5R,6S)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol"],
  ["D-glycero-D-gluco-heptose", "(2R,3S,4R,5R,6R)-2,3,4,5,6,7-hexahydroxyheptanal"],
  ["L-glycero-alpha-D-manno-heptopyranose", "(2S,3S,4S,5S,6R)-6-[(1S)-1,2-dihydroxyethyl]oxane-2,3,4,5-tetrol"],
  ["3,6-dideoxy-L-threo-L-talo-decose", "(2R,4S,5R,7R,8S,9S)-2,4,5,7,8,9,10-heptahydroxydecanal"],
  ["3,6,10-trideoxy-L-threo-L-talo-decose", "(2R,4S,5R,7R,8R,9S)-2,4,5,7,8,9-hexahydroxydecanal"],
  ["L-glycero-D-manno-oct-2-ulose", "(3S,4S,5R,6R,7S)-1,3,4,5,6,7,8-heptahydroxyoctan-2-one"],
  ["1-deoxy-L-glycero-D-altro-oct-2-ulose", "(3S,4R,5R,6R,7S)-3,4,5,6,7,8-hexahydroxyoctan-2-one"],
  ["D-arabino-hex-3-ulose", "(2R,4R,5R)-1,2,4,5,6-pentahydroxyhexan-3-one"],
  ["L-threo-D-allo-non-3-ulose", "(2S,4R,5R,6R,7R,8S)-1,2,4,5,6,7,8,9-octahydroxynonan-3-one"],
  ["L-gluco-hept-4-ulose", "(2R,3S,5S,6S)-1,2,3,5,6,7-hexahydroxyheptan-4-one"],
  ["L-erythro-L-gluco-non-5-ulose", "(2R,3S,4R,6S,7S,8S)-1,2,3,4,6,7,8,9-octahydroxynonan-5-one"],
  ["4-deoxy-beta-D-xylo-hexopyranose", "(2R,3R,4S,6S)-6-(hydroxymethyl)oxane-2,3,4-triol"],
  ["2-deoxy-D-ribo-hexose", "(3S,4S,5R)-3,4,5,6-tetrahydroxyhexanal"],
  ["2,6-dideoxy-alpha-L-arabino-hexopyranose", "(2R,4S,5R,6S)-6-methyloxane-2,4,5-triol"],
  ["3,4,6-trideoxy-3-(dimethylamino)-D-xylo-hexose", "(2R,3S,5R)-3-(dimethylamino)-2,5-dihydroxyhexanal"],
];

describe("sugars", () => {
  // (the lines without a ring are the chain's; a name that says no ring has it as its last reading)
  it.each(HAND)("%s", (name, smiles) => expect(/^[A-Z]1/.test(smiles) ? first(name) : last(name)).toBe(identity(fromSmiles(smiles) as never).text));
  it.each(SAME)("%s is the systematic name's compound", (name, systematic) => expect([first(name), last(name)]).toContain(first(systematic)));
  it("gives the rings and then the chain where no ring is said", () => {
    expect([all("D-glucose"), all("aldehydo-D-glucose"), all("D-glucopyranose"), all("2,3,4,5,6-penta-O-acetyl-D-glucose")]).toEqual([3, 1, 1, 1]);
  });
  it("reads a name with a capital at its beginning", () => {
    expect([first("D-Glucose"), first("Methyl \u03b1-D-glucopyranoside")]).toEqual([first("D-glucose"), first("methyl alpha-D-glucopyranoside")]);
    expect(first("Sucrose")).toBe(first("sucrose"));
  });
  it("reads disaccharides by their kept names and by the rule as one compound", () => {
    expect(first("lactose")).toBe(first("4-O-beta-D-galactopyranosyl-D-glucopyranose"));
    expect(first("alpha-maltose")).toBe(first("alpha-D-glucopyranosyl-(1\u21924)-alpha-D-glucopyranose"));
  });
  it.each(["D-gluco-pentose", "D-ribo-hexose", "beta-D-erythropyranose", "5-O-methyl-D-glucopyranose", "2-fluoro-D-glucopyranose", "2,3-tri-O-acetyl-D-glucopyranose", "aldehydo-D-glucopyranose", "7-deoxy-D-glucose", "5-deoxy-alpha-D-glucofuranose"])("does not read %s", (name) => expect(all(name)).toBe(0));
});
