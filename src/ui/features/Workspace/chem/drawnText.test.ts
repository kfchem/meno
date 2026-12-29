// A drawing shown in a page given as text: what Export and Copy as SMILES write of it, held to files and SMILES known by hand.
import { expect, it } from "vitest";
import sampleRxn from "../../../../samples/diels-alder.rxn?raw";
import { measured } from "../../../../testing/timeouts";
import { shownFrom } from "../../../../web/workspace/element";
import { structureFileText } from "../fileActions";
import type { Drawn } from "../store/types";
import { PLACED_MOL } from "../testdata/picturedStructures";
import { drawnText } from "./drawnText";

const drawnFrom = async (text: string): Promise<Drawn> => {
  const shown = await shownFrom(text, {});
  if (shown.svg === null) throw new Error(shown.why);
  return shown.drawn;
};

const GIVEN: [name: string, text: string, smiles: string][] = [
  ["ethanol", "CCO", "CCO"],
  ["alanine, its centre stated", "C[C@H](N)C(=O)O", "C[C@H](N)C(=O)O"],
  ["nitromethane, charges", "C[N+](=O)[O-]", "C[N+](=O)[O-]"],
  ["sodium acetate, a salt", "CC(=O)[O-].[Na+]", "CC(=O)[O-].[Na+]"],
  ["butan-2-ol from its file", PLACED_MOL, "C[C@H](CC)O"],
  ["butadiene and maleic anhydride, a reaction", sampleRxn, "C=CC=C.C1=CC(=O)OC1=O>>O=C1OC(=O)C2CC=CCC12"],
];

it.each(GIVEN)("gives %s as SMILES, a reaction never as a mixture", async (_, text, smiles) => {
  expect(drawnText(await drawnFrom(text), "smiles")).toBe(smiles);
}, measured(1_000));

it.each(GIVEN)("gives %s in the files Export writes of it, with no title", async (_, text) => {
  const drawn = await drawnFrom(text);
  const exported = (as: string) => structureFileText(drawn, `untitled.${as}`).replace(/^untitled$/m, "");
  expect(drawnText(drawn, "molfile")).toBe(exported("mol"));
  expect(drawnText(drawn, "sdf")).toBe(exported("sdf"));
  if (text === sampleRxn) expect(drawnText(drawn, "rxn")).toBe(exported("rxn"));
  else expect(() => drawnText(drawn, "rxn")).toThrow(/^An RXN file holds a reaction/);
}, measured(1_000));

it("gives ethanol's file: three atoms in a chain at 120 degrees, 1.5 to the bond", async () => {
  expect(drawnText(await drawnFrom("CCO"), "molfile").split("\n").slice(3)).toEqual([
    "  3  2  0  0  0  0  0  0  0  0999 V2000",
    "   -1.2990   -0.2500    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
    "    0.0000    0.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
    "    1.2990   -0.2500    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0",
    "  1  2  1  0  0  0  0",
    "  2  3  1  0  0  0  0",
    "M  END",
    "",
  ]);
});

it("says why where there is no SMILES, and gives none", async () => {
  const drawn = await drawnFrom("CCO");
  expect(() => drawnText({ ...drawn, atoms: [{ ...drawn.atoms[0], el: "Pd2(dba)3" }], bonds: [] }, "smiles")).toThrow(/^This drawing has no SMILES: .*Pd2\(dba\)3.*\.$/);
});
