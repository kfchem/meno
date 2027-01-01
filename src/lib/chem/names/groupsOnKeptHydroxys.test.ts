import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
type Row = [string, string];
/** One reading, this one. */
const only = (rows: Row[]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
const refused = (names: string[]) => it.each(names)("%s is refused", (name) => expect("stopped" in readName(name)).toBe(true));

const glc = (x: string) => `OC[C@H]1O[C@@H](${x})[C@H](O)[C@@H](O)[C@@H]1O`;
const aMan = (x: string) => `OC[C@H]1O[C@H](${x})[C@@H](O)[C@@H](O)[C@@H]1O`;
const aGal = (x: string) => `OC[C@H]1O[C@H](${x})[C@H](O)[C@@H](O)[C@H]1O`;

// P-102.5.6.1.1: "O-" with the place of the hydroxy group a group stands on
describe("a group on the hydroxy group of a kept word", () => {
  only([
    ["4-O-methylcaffeic acid", "OC(=O)/C=C/c1ccc(OC)c(O)c1"],
    ["3-O-methylgallic acid", "OC(=O)c1cc(O)c(O)c(OC)c1"],
    ["4-O-ethylvanillin", "O=Cc1ccc(OCC)c(OC)c1"],
    ["(2R)-2-O-methylglyceric acid", "OC(=O)[C@H](OC)CO"],
    ["4-O-(beta-D-glucopyranosyl)caffeic acid", glc("Oc2ccc(/C=C/C(=O)O)cc2O")],
    ["2-O-(beta-D-glucopyranosyl)salicylic acid", glc("Oc2ccccc2C(=O)O")],
    ["(2R)-2-O-(alpha-D-mannopyranosyl)glyceric acid", aMan("O[C@H](CO)C(=O)O")],
  ]);
  // (an acid's own OH is no such group, and a place without one has none)
  refused(["1-O-methylcaffeic acid", "5-O-methylcaffeic acid", "3-O-methylvanillin"]);
});

// P-65.1.1.2.3: the word is the trans acid by itself
describe("trans said again between a group and the acid", () => {
  only([
    ["4-O-(beta-D-glucopyranosyl)-trans-ferulic acid", glc("Oc2ccc(/C=C/C(=O)O)cc2OC")],
    ["4-O-(beta-D-glucopyranosyl)-(E)-caffeic acid", glc("Oc2ccc(/C=C/C(=O)O)cc2O")],
  ]);
  refused(["4-O-(beta-D-glucopyranosyl)-cis-trans-ferulic acid"]);
});

// P-102.5.6.2, without the brackets round the sugar's group
describe("a sugar on an amino acid's side chain, without brackets", () => {
  only([
    ["S-beta-D-glucopyranosyl-L-cysteine", glc("SC[C@H](N)C(=O)O")],
    ["3-O-beta-D-glucopyranosyl-L-serine", glc("OC[C@H](N)C(=O)O")],
    ["O-alpha-D-mannopyranosyl-L-threonine", aMan("O[C@H](C)[C@H](N)C(=O)O")],
  ]);
});

describe("a space that a line break left after a hyphen", () => {
  only([
    ["4-(beta-D- glucopyranosyloxy)benzoic acid", glc("Oc2ccc(C(=O)O)cc2")],
    ["3-[(alpha-D-galactopyranosyloxy)methyl]- 4,5-dihydroxybenzoic acid", aGal("OCc2cc(C(=O)O)cc(O)c2O")],
    ["3-[(alpha-D-galactopyranosyloxy)methyl]- 4-hydroxybenzoic acid", aGal("OCc2cc(C(=O)O)ccc2O")],
  ]);
  // (a name turned round has its groups after a comma, and its spaces are its own)
  refused(["acetic acid, chloro- 2-"]);
});

const ado = (x: string) => `Nc1ncnc2c1ncn2[C@@H]1O[C@H](C${x})[C@@H](O)[C@H]1O`;
// The adenosyl amino acids: the hand of the L-amino acid where none is said, that of the sulfonium sulfur left open
describe("an adenosyl group on the sulfur or selenium of an amino acid", () => {
  const acid = (x: string) => ado(`${x}CC[C@H](N)C(=O)O`);
  only([
    ["S-adenosylhomocysteine", acid("S")],
    ["S-(5'-adenosyl)-L-homocysteine", acid("S")],
    ["S-adenosylcysteine", ado("SC[C@H](N)C(=O)O")],
    ["S-adenosylmethionine", acid("[S+](C)")],
    ["S-adenosylmethioninamine", ado("[S+](C)CCCN")],
    ["Se-adenosyl-L-selenomethionine", acid("[Se+](C)")],
    ["Se-adenosylselenohomocysteine", acid("[Se]")],
  ]);
});

describe("a small d before mannitol, and nitric acid by itself", () => {
  only([
    ["d-mannitol", "OC[C@@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
    ["nitric acid", "O=[N+]([O-])O"], // P-67.1.1.1
  ]);
});
