import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeNames } from "./write";

/** A hydroperoxide or a peroxide of an amino acid, a sugar or its kin: the systematic name alone, no "O-hydroxy" on the class's OH (P-63.4.1, P-63.3.1). */
const SYSTEMATIC: [smiles: string, name: string][] = [
  ["N[C@@H](COO)C(=O)O", "(2S)-2-amino-3-hydroperoxypropanoic acid"],
  ["N[C@@H](CCOO)C(=O)O", "(2S)-2-amino-4-hydroperoxybutanoic acid"],
  ["N[C@@H](COOCC)C(=O)O", "(2S)-2-amino-3-(ethylperoxy)propanoic acid"],
  ["OC[C@H]1O[C@@H](OO)[C@H](O)[C@@H](O)[C@@H]1O", "(2S,3R,4S,5S,6R)-2-hydroperoxy-6-(hydroxymethyl)oxane-3,4,5-triol"],
  ["Nc1ncnc2c1ncn2[C@@H]1O[C@H](COO)[C@@H](O)[C@H]1O", "(2R,3R,4S,5R)-2-(6-amino-9H-purin-9-yl)-5-(hydroperoxymethyl)oxolane-3,4-diol"],
];

/** On carbon the group is said as any other, and a group on the class's own OH stays. */
const BY_CLASS: [smiles: string, name: string][] = [
  ["OC(=O)[C@@H]1C[C@@H](OO)CN1", "(4R)-4-hydroperoxy-L-proline"],
  ["N[C@@H](COC)C(=O)O", "O-methyl-L-serine"],
  ["N[C@@H](CCON)C(=O)O", "O-amino-L-homoserine"],
  ["OC[C@H]1O[C@@H](OC)[C@H](O)[C@@H](O)[C@@H]1OC", "methyl 4-O-methyl-β-D-glucopyranoside"],
];

const names = (smiles: string) => { const made = writeNames(smilesInput(smiles)); return "names" in made ? made.names.map((n) => `${n.kind}: ${n.name}`) : [made.none]; };

describe("peroxides of amino acids and sugars", () => {
  it.each(SYSTEMATIC)("%s is %s alone", (smiles, name) => expect(names(smiles)).toEqual([`systematic: ${name}`]));
  it.each(BY_CLASS)("%s is %s by its class", (smiles, name) => expect(names(smiles)).toContain(`class: ${name}`));
});
