/**
 * A ring system with a ring of eight atoms or more, or with a ring fused by a side beside its cage, drawn flat with its centres marked where
 * a solid would be drawn and the finished flat drawing is clear (engine.ts `solidsOpened`; docs/LAYOUT-2D.md, *A system read flat, laid
 * flat*).
 * The known answers: the configuration given, read from the marks alone (`readFromMarks`: neither the layout nor Meno's reader is asked);
 * and which drawings stay solids - the cages read in space, and those whose flat drawing has a bond crossing another.
 */
import { describe, expect, it } from "vitest";
import kept from "../../../scripts/layout/heldout.json";
import { measured } from "../../testing/timeouts";
import { askedFlat, clearBeside, forgetLaidOut, layout2D, measureLaidOut, type Layout2D } from "./engine";
import { formFaults } from "./cageForms";
import { segmentsCross } from "./geometry";
import { perceive, type LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { readFromMarks } from "./testdata/readFromMarks";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

const BIELSCHOWSKYSIN = "CC1=C[C@]23[C@H]4[C@H]5[C@]2([C@@H](C[C@@H]6[C@@H]([C@]1(O3)O)O[C@@H](C6=C)O)OC(=O)C)C(=O)O[C@H]5C[C@]4(C)O";
const BERKELEYDIONE = "[C@@H]12C[C@]3(C)C(=C)[C@@](C(=O)OC)(C(=O)[C@@](C)(O)C3=O)[C@@]1(C)CC=C1C(=C2C)CC(=O)OC1(C)C";
const APHIDICOLIN = "[C@@H]12CC[C@@H]3[C@](C)(CC[C@@H](O)[C@@]3(C)CO)[C@]13CC[C@](O)(CO)[C@H](C2)C3";
const ANISATIN = "C[C@@H]1C[C@@H](O)[C@@]2(O)[C@@]13C[C@@H](OC(=O)[C@@H]3O)[C@](C)(O)[C@@]21COC1=O";
const GLAUCARUBINONE = "[C@@H]12[C@@H](OC(=O)[C@@](C)(O)CC)C(=O)O[C@@H]3C[C@H]4C(C)=CC(=O)[C@@H](O)[C@]4(C)[C@@H]4[C@]13CO[C@@]4(O)[C@H](O)[C@@H]2C";
const ACONITINE = (kept as { molecules: { name: string; smiles: string }[] }).molecules.find((m) => m.name === "Aconitine")!.smiles;
const mirrored = (smiles: string) => smiles.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));

const drawn = (input: LayoutInput) => {
  forgetLaidOut();
  return layout2D(input);
};
const given = (input: LayoutInput) => input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
const inSpace = (d: Layout2D) => d.x.filter((_, a) => d.solid[a] || d.marked?.[a] || d.depth[a] != null).length;
const crossings = ({ bonds }: LayoutInput, d: Layout2D) => {
  const at = (a: number) => ({ x: d.x[a], y: d.y[a] });
  return bonds.flatMap((p, i) =>
    bonds.slice(i + 1).filter((q) => p.a !== q.a && p.a !== q.b && p.b !== q.a && p.b !== q.b && segmentsCross(at(p.a), at(p.b), at(q.a), at(q.b))),
  ).length;
};

describe("a system read flat, laid flat", () => {
  it.each([["as given", BIELSCHOWSKYSIN], ["mirrored", mirrored(BIELSCHOWSKYSIN)]])("bielschowskysin %s: no atom in space, a mark at each of its eleven centres that says what is given, no bond crossing another", (_, smiles) => {
    const input = fromSmiles(smiles);
    const d = drawn(input);
    expect(given(input).length).toBe(11);
    expect(inSpace(d)).toBe(0);
    expect(given(input).filter((a) => !d.wedges.some((w) => w.from === a))).toEqual([]);
    expect(readFromMarks(input, d)).toEqual([]);
    expect(notAsGiven(input, d)).toEqual([]);
    expect(crossings(input, d)).toBe(0);
    expect(measureLaidOut(input, d)).toMatchObject({ overlaps: 0, crossings: 0, misshapenRings: 0 });
  }, measured(3000));

  it("is the same drawing with its atoms in any order", () => {
    const input = fromSmiles(BIELSCHOWSKYSIN);
    const as = asSeen(input, drawn(input));
    for (const seed of SHUFFLE_SEEDS.slice(0, 3)) {
      const s = shuffled(input, seed);
      expect(asSeen(s, drawn(s))).toEqual(as);
    }
  }, measured(8000));

  it("stays a solid where the flat drawing has a bond crossing another: nodusmicin, a ring of ten in it", () => {
    const d = drawn(fromSmiles("C[C@@H]1/C=C(\\[C@]23[C@@H](C[C@H](C(=O)O[C@@H]1[C@@H](C)O)OC)C=C[C@@H]4[C@H]2[C@@H]([C@H]([C@H]([C@@H]4O3)O)C)O)/C"));
    expect(d.solid.filter(Boolean).length).toBeGreaterThan(0);
  }, measured(2000));

  // (its rings lie flat with nothing at fault, and no bond crosses: in the finished drawing an H drawn at a centre lands on an OH)
  it("stays a solid where something drawn lands on another atom: brachialactone, a ring of eight in it", () => {
    const d = drawn(fromSmiles("[C@H]12C[C@@]3(C)CC[C@H](C(C)C)[C@@H]3C/C=C3/C(=O)O[C@H](C[C@H]31)[C@]2(O)CO"));
    expect(d.solid.filter(Boolean).length).toBeGreaterThan(0);
  }, measured(1500));

  // (a ring fused by a side beside the cage: aphidicolin's two rings of six, berkeleydione's lactone and ring of seven, anisatin's of five)
  it.each([
    ["aphidicolin", APHIDICOLIN, 8],
    ["berkeleydione", BERKELEYDIONE, 5],
    ["anisatin", ANISATIN, 8],
  ])("%s: no atom in space, every centre marked as given, no bond crossing another", (_, smiles, centres) => {
    const input = fromSmiles(smiles);
    const d = drawn(input);
    expect(given(input).length).toBe(centres);
    expect(inSpace(d)).toBe(0);
    expect(given(input).filter((a) => !d.wedges.some((w) => w.from === a))).toEqual([]);
    expect(readFromMarks(input, d)).toEqual([]);
    expect(notAsGiven(input, d)).toEqual([]);
    expect(crossings(input, d)).toBe(0);
    expect(measureLaidOut(input, d)).toMatchObject({ overlaps: 0, crossings: 0, misshapenRings: 0 });
  }, measured(2500));

  // (its rings lie flat with none crossing; in that drawing, finished, an OH stands on another)
  it("leaves a drawing as it was where the flat one has a label on a label: glaucarubinone, a bridge of it passing behind", () => {
    const d = drawn(fromSmiles(GLAUCARUBINONE));
    expect(d.depth.some((z) => !!z)).toBe(true);
  }, measured(3000));

  // (a cage alone, whatever hangs from it, and one whose rings all share more than a side with the rest)
  it.each([
    ["cocaine", "COC(=O)[C@H]1[C@@H](OC(=O)c2ccccc2)C[C@@H]2CC[C@H]1N2C"],
    ["quinine", "COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O"],
    ["aconitine", ACONITINE],
    ["camphor", "C[C@]12CC[C@H](CC1=O)C2(C)C"],
  ])("a system that is all one cage is a solid as before: %s", (_, smiles) => {
    expect(drawn(fromSmiles(smiles)).solid.filter(Boolean).length).toBeGreaterThan(0);
  }, measured(1500));
});

// (the conditions themselves: over the compounds measured, no drawing changes with one of them taken out alone)
describe("which systems are asked for their flat drawing, and which drawing is clear", () => {
  const asked = (smiles: string) => {
    const mol = perceive(fromSmiles(smiles));
    return mol.systems.some((sys) => askedFlat(mol, sys));
  };

  it.each([
    ["cocaine", "COC(=O)[C@H]1[C@@H](OC(=O)c2ccccc2)C[C@@H]2CC[C@H]1N2C"],
    ["quinine", "COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O"],
    ["camphor", "C[C@]12CC[C@H](CC1=O)C2(C)C"],
    ["bicyclo[4.2.2]decan-7-ol, a ring of eight in it", "O[C@@H]1C[C@H]2CC[C@H]1CCCC2"],
    ["aconitine, no ring of it fused by a side alone", ACONITINE],
    ["the ethylene ketal of bicyclo[4.3.1]decan-3-one, whose largest ring has seven atoms", "C1CC[C@@H]2CCC3(C[C@H]1C2)OCCO3"],
    ["aphidicolin with no centre given", APHIDICOLIN.replace(/\[(C)@+H?\]/g, "$1")],
  ])("not asked: %s", (_, smiles) => {
    expect(asked(smiles)).toBe(false);
  });

  it.each([
    ["aphidicolin, rings fused by a side beside its cage", APHIDICOLIN],
    ["bielschowskysin", BIELSCHOWSKYSIN],
    ["the ethylene ketal of bicyclo[5.2.1]decan-3-one, whose largest ring has eight atoms", "C1C[C@@H]2CCCC3(C[C@H]1C2)OCCO3"],
  ])("asked: %s", (_, smiles) => {
    expect(asked(smiles)).toBe(true);
  });

  it("a drawing with bonds crossing is not clear, nothing else being at fault in it: decalin, two neighbours exchanged", () => {
    const input = fromSmiles("C1CC[C@H]2CCCC[C@@H]2C1");
    const mol = perceive(input);
    const d = drawn(input);
    const crossed = { x: [d.x[1], d.x[0], ...d.x.slice(2)], y: [d.y[1], d.y[0], ...d.y.slice(2)] };
    expect(clearBeside(mol, mol.systems[0], d, d)).toBe(true);
    expect(formFaults(mol, mol.pieces[0], new Map(crossed.x.map((x, a) => [a, { x, y: crossed.y[a] }])), mol.systems[0].atoms)).toMatchObject({ faults: [], crossings: 1 });
    expect(clearBeside(mol, mol.systems[0], crossed, d)).toBe(false);
  });
});
