/**
 * Known answers for a C=C on two metals and a metallacyclocumulene drawn with a line to each carbon
 * (lib/chem/perception/faceOn): the hydrogens each carbon has by its own four bonds, worked out by hand; the same by
 * the formula, the SMILES and the MOL files read back, and the block a plugin is asked with.
 */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { overBondedDrawn, writeMolfile } from "../../../../lib/chem/molWriter";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readOf } from "../workflow/checkStructures";
import { drawnSmiles } from "./drawnSmiles";
import { blockOf } from "./make3d";
import { formulaByHand, Hand } from "./testdata/handDrawn";

type Order = 1 | 2 | 3;
const CP: Order[] = [2, 1, 2, 1, 1];

/** Two metals with an M-M bond and two carbons over it, joined by `order`; `on` the carbons each metal has a line to, `groups` the groups of each. */
const overTwo = (el: string, order: Order, on: [number[], number[]], groups: [number, number] = [0, 0], more: object = {}) => (): Model => {
  const h = new Hand();
  const metals = [h.at(el, -1.4, 0), h.at(el, 1.4, 0)];
  const c = [h.at("C", -0.5, 1.6), h.at("C", 0.7, 1.9)];
  h.bond(metals[0], metals[1]).bond(c[0], c[1], order);
  metals.forEach((m, k) => h.on(m, on[k].map((i) => c[i]), false, k ? more : {}));
  c.forEach((a, i) => Array.from({ length: groups[i] }, (_, n) => h.bond(a, h.at("C", (i ? 1.6 : -1.4) + n * 0.8, 2.6 + n))));
  return h.model;
};
/** Cp2Zr with the four carbons of a chain, a line to each or to its two ends, and a methyl on each end. */
const zirconacycle = (orders: Order[], lines: number[]) => (): Model => {
  const h = new Hand();
  const zr = h.at("Zr", 0, 0);
  const c = [h.at("C", -1.5, 1), h.at("C", -0.6, 1.9), h.at("C", 0.6, 1.9), h.at("C", 1.5, 1)];
  orders.forEach((o, i) => h.bond(c[i], c[i + 1], o));
  h.bond(c[0], h.at("C", -2.8, 1.4)).bond(c[3], h.at("C", 2.8, 1.4));
  h.on(zr, lines.map((i) => c[i]), false);
  for (const y of [-3, -5]) h.on(zr, h.ring(zr, CP, y), true);
  return h.model;
};
/** Each compound and its formula. */
const KNOWN: [string, () => Model, string][] = [
  // (H-C with the other carbon twice and one bond to the cobalts; with a methyl, no hydrogen)
  ["ethyne across two cobalts", overTwo("Co", 2, [[0, 1], [0, 1]]), "C2H2Co2"],
  ["but-2-yne across two cobalts", overTwo("Co", 2, [[0, 1], [0, 1]], [1, 1]), "C4H6Co2"],
  ["ethyne across two cobalts, drawn with a single bond: two bonds to them from each carbon", overTwo("Co", 1, [[0, 1], [0, 1]]), "C2H2Co2"],
  ["ethyne across two cobalts, the pair of lines to one of them lent", overTwo("Co", 2, [[0, 1], [0, 1]], [0, 0], { coordination: true }), "C2H2Co2"],
  ["a trimethylethene over two metals: its one carbon has no room for a bond to them, and the other has its hydrogen", overTwo("Co", 2, [[0, 1], [0, 1]], [2, 1]), "C5H10Co2"],
  // (mu-CH=CH2: the first carbon has its bond to one iron and one hydrogen, the second two hydrogens)
  ["a vinyl on one iron, its C=C on the other", overTwo("Fe", 2, [[0], [0, 1]]), "C2H3Fe2"],
  ["the same, the lines of its C=C dashed", overTwo("Fe", 2, [[0], [0, 1]], [0, 0], { coordination: true }), "C2H3Fe2"],
  ["a prop-1-en-2-yl so", overTwo("Fe", 2, [[0], [0, 1]], [1, 0]), "C3H5Fe2"],
  // (CH3-C=C=C=C-CH3 with a bond to zirconium at each end: no hydrogen but the methyls' and the rings')
  ["a zirconacyclocumulene, four lines", zirconacycle([2, 2, 2], [0, 1, 2, 3]), "C16H16Zr"],
  ["the same, two lines", zirconacycle([2, 2, 2], [0, 3]), "C16H16Zr"],
  // (CH3-CH-C#C-CH-CH3, each CH on zirconium)
  ["a zirconacyclopentyne, four lines", zirconacycle([1, 3, 1], [0, 1, 2, 3]), "C16H18Zr"],
  // (CH3-C=C=CH-CH-CH3: the one end has its double bond, a methyl and the zirconium)
  ["a zirconacyclopenta-2,3-diene, four lines", zirconacycle([2, 2, 1], [0, 1, 2, 3]), "C16H18Zr"],
  // (an s-cis diene is on the metal by its two C=C)
  ["a hexa-2,4-diene on zirconium, four lines", zirconacycle([2, 1, 2], [0, 1, 2, 3]), "C16H20Zr"],
];

describe("a pi ligand on two metals, or in a metal's plane", () => {
  it.each(KNOWN)("%s: its formula, no atom with a bond too many, and the SMILES and the MOL files read back to it", (_, drawn, known) => {
    const m = drawn();
    expect(formulaByHand(m)).toBe(known);
    expect([...overBondedDrawn(m)]).toEqual([]);
    expect(readOf(m).over).toEqual([]);
    expect(formulaByHand(drawnFromSmiles(drawnSmiles(m), "flat", true))).toBe(known);
    for (const version of ["V2000", "V3000"] as const) expect(formulaByHand(moleculesToEditorModel(readMoleculesFromText(writeMolfile(m, { version }), "mol")).model as Model), version).toBe(known);
  }, 60_000);

  it.each(KNOWN)("%s: a plugin is asked about the same hydrogens", (_, drawn, known) => {
    expect(formulaByHand(moleculesToEditorModel(readMoleculesFromText(blockOf(drawn()).molblock, "mol")).model as Model)).toBe(known);
  });
});
