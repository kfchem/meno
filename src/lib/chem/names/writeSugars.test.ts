/** Names of carbohydrates written (P-102): each structure by hand from its Fischer projection, and the name worked out by hand before. */
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeClassName } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;
const written = (smiles: string) => {
  const w = writeClassName(input(smiles));
  return "name" in w ? w.name : `none: ${w.none}`;
};
const KNOWN: readonly (readonly [name: string, smiles: string])[] = [
  ["\u03b1-D-glucopyranose", "O1[C@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["\u03b2-D-glucopyranose", "O1[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["aldehydo-D-glucose", "O=C[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["\u03b2-D-galactofuranose", "O1[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1[C@H](O)CO"],
  ["\u03b2-D-fructofuranose", "O1[C@@](CO)(O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["keto-D-fructose", "OCC(=O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["\u03b2-D-fructopyranose", "O1[C@@](CO)(O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["\u03b1-D-mannopyranose", "O1[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["\u03b2-D-ribofuranose", "O1[C@@H](O)[C@H](O)[C@H](O)[C@H]1CO"],
  ["\u03b1-D-xylopyranose", "O1[C@H](O)[C@H](O)[C@@H](O)[C@H](O)C1"],
  ["\u03b2-L-arabinofuranose", "O1[C@H](O)[C@H](O)[C@@H](O)[C@@H]1CO"],
  ["D-glyceraldehyde", "O=C[C@H](O)CO"],
  ["D-erythrofuranose", "O1C(O)[C@H](O)[C@H](O)C1"],
  ["2-deoxy-\u03b2-D-erythro-pentofuranose", "O1[C@@H](O)C[C@H](O)[C@H]1CO"],
  ["2-deoxy-D-arabino-hexopyranose", "O1C(O)C[C@@H](O)[C@H](O)[C@H]1CO"],
  ["\u03b1-L-fucopyranose", "O1[C@@H](O)[C@@H](O)[C@H](O)[C@H](O)[C@@H]1C"],
  ["L-rhamnopyranose", "O1C(O)[C@H](O)[C@H](O)[C@@H](O)[C@@H]1C"],
  ["2,6-dideoxy-\u03b2-D-ribo-hexopyranose", "O1[C@@H](O)C[C@H](O)[C@H](O)[C@H]1C"],
  ["4-deoxy-\u03b2-D-xylo-hexopyranose", "O1[C@@H](O)[C@H](O)[C@@H](O)C[C@H]1CO"],
  ["L-glycero-\u03b1-D-manno-heptopyranose", "O1[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)[C@H]1[C@@H](O)CO"],
  ["2-acetamido-2-deoxy-\u03b2-D-glucopyranose", "O1[C@@H](O)[C@H](NC(C)=O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["2-amino-2-deoxy-D-galactopyranose", "O1C(O)[C@H](N)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["6-azido-6-deoxy-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CN=[N+]=[N-]"],
  ["1,2,3,4,6-penta-O-acetyl-\u03b2-D-glucopyranose", "O1[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["2,3,5-tri-O-benzyl-D-arabinofuranose", "O1C(O)[C@@H](OCC9=CC=CC=C9)[C@H](OCC9=CC=CC=C9)[C@H]1COCC9=CC=CC=C9"],
  ["3-O-methyl-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](OC)[C@H](O)[C@H]1CO"],
  ["1-thio-\u03b2-D-glucopyranose", "O1[C@@H](S)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["5-thio-\u03b1-D-glucopyranose", "S1[C@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["methyl \u03b1-D-glucopyranoside", "O1[C@H](OC)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["4-nitrophenyl \u03b2-D-galactopyranoside", "O1[C@@H](OC2=CC=C([N+](=O)[O-])C=C2)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["propan-2-yl 1-thio-\u03b2-D-galactopyranoside", "O1[C@@H](SC(C)C)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["phenyl 2,3,4,6-tetra-O-acetyl-1-thio-\u03b2-D-glucopyranoside", "O1[C@@H](SC2=CC=CC=C2)[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["2,3,4,6-tetra-O-acetyl-\u03b1-D-glucopyranosyl bromide", "O1[C@H](Br)[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["2,3,4,6-tetra-O-acetyl-\u03b2-D-galactopyranosyl azide", "O1[C@@H](N=[N+]=[N-])[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["\u03b2-D-glucopyranosyl fluoride", "O1[C@@H](F)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["1,2:5,6-di-O-isopropylidene-\u03b1-D-glucofuranose", "O1[C@H](O2)[C@H](OC2(C)C)[C@@H](O)[C@H]1[C@H](O3)COC3(C)C"],
  ["methyl 4,6-O-benzylidene-\u03b1-D-glucopyranoside", "O1[C@H](OC)[C@H](O)[C@@H](O)[C@H](OC(C3=CC=CC=C3)O2)[C@H]1C2"],
  ["1,6-anhydro-\u03b2-D-glucopyranose", "O1[C@@H](O2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C2"],
  ["3,4,6-tri-O-acetyl-1,5-anhydro-2-deoxy-D-arabino-hex-1-enitol", "O1C=C[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["1,5-anhydro-D-glucitol", "O1C[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-glucitol", "OC[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["galactitol", "OC[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-arabinitol", "OC[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["L-fucitol", "OC[C@@H](O)[C@H](O)[C@H](O)[C@@H](O)C"],
  ["5-O-methyl-D-galactitol", "OC[C@H](O)[C@@H](O)[C@@H](O)[C@H](OC)CO"],
  ["2,3,5-tri-O-methyl-D-mannitol", "OC[C@@H](OC)[C@@H](OC)[C@H](O)[C@H](OC)CO"],
  ["D-gluconic acid", "OC(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["methyl D-gluconate", "COC(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-glucono-1,5-lactone", "O1C(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-ribono-1,4-lactone", "O1C(=O)[C@H](O)[C@H](O)[C@H]1CO"],
  ["\u03b2-D-glucopyranuronic acid", "O1[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)O"],
  ["methyl D-glucopyranuronate", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)OC"],
  ["phenyl \u03b2-D-glucopyranosiduronic acid", "O1[C@@H](OC2=CC=CC=C2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)O"],
  ["ethyl (methyl \u03b2-D-glucopyranosid)uronate", "O1[C@@H](OC)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)OCC"],
  ["\u03b2-D-galactopyranosyl-(1\u21924)-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O[C@H](O2)[C@H](O)[C@@H](O)[C@@H](O)[C@H]2CO)[C@H]1CO"],
  ["\u03b1-D-glucopyranosyl-(1\u21924)-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O[C@@H](O2)[C@H](O)[C@@H](O)[C@H](O)[C@H]2CO)[C@H]1CO"],
  ["methyl \u03b2-D-galactopyranosyl-(1\u21924)-\u03b2-D-glucopyranoside", "O1[C@@H](OC)[C@H](O)[C@@H](O)[C@H](O[C@H](O2)[C@H](O)[C@@H](O)[C@@H](O)[C@H]2CO)[C@H]1CO"],
  ["\u03b2-D-fructofuranosyl \u03b1-D-glucopyranoside", "O1[C@H](O[C@](CO)(O2)[C@@H](O)[C@H](O)[C@H]2CO)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["\u03b1-D-glucopyranosyl \u03b1-D-glucopyranoside", "O1[C@H](O[C@@H](O2)[C@H](O)[C@@H](O)[C@H](O)[C@H]2CO)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["1,3,4,6-tetra-O-acetyl-\u03b2-D-fructofuranosyl 2,3,4,6-tetra-O-acetyl-\u03b1-D-glucopyranoside", "O1[C@H](O[C@](COC(C)=O)(O2)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]2COC(C)=O)[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["\u03b1-D-glucopyranosyl-(1\u21924)-\u03b1-D-glucopyranosyl-(1\u21924)-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O[C@@H](O2)[C@H](O)[C@@H](O)[C@H](O[C@@H](O3)[C@H](O)[C@@H](O)[C@H](O)[C@H]3CO)[C@H]2CO)[C@H]1CO"],
];
const NONE: readonly (readonly [says: string, smiles: string])[] = [
  ["states the configuration at 3", "O1C(O)[C@H](O)C(O)[C@H](O)[C@H]1CO"],
  ["N-glycosides", "O1[C@@H](N2C=CC(=O)NC2=O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["senior group", "O1[C@@H](OC2=CC=C(C(C)=O)C=C2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["acetal", "O1[C@H](OC)[C@H](O)[C@@H](O)[C@H](O[C@H](C3=CC=CC=C3)O2)[C@H]1C2"],
  ["finds neither a steroid", "C1CCCCC1CC(C)CO"],
];
describe("a sugar's name written", () => {
  it.each(KNOWN)("%s", (name, smiles) => {
    expect(written(smiles)).toBe(name);
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(input(smiles)).text]);
  });
  it.each(NONE)("is none, with the reason: %s", (says, smiles) => expect(written(smiles)).toMatch(new RegExp(`^none: .*${says}`)));
});
