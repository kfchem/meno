import { describe, expect, it } from "vitest";
import { forgetLaidOut, layout2D, type Layout2D, type NotFlat } from "./engine";
import type { LayoutInput } from "./perceive";
import { misreadCentres, turnedDoubleBonds } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

// Every ring system drawn flat because it is asked (`LayoutInput.ringsFlat`; docs/LAYOUT-2D.md, *Drawn flat because asked*). Known
// answers: no atom is drawn as part of a solid, and with every stored depth taken out the marks alone read every centre as given - or
// the drawing says why there is no flat one.

const flat = (smiles: string): { input: LayoutInput; out: Layout2D } => {
  const input: LayoutInput = fromSmiles(smiles);
  return { input, out: layout2D({ ...input, ringsFlat: true }) };
};
const marksAlone = (out: Layout2D): Layout2D => ({ ...out, depth: out.depth.map(() => null) as Layout2D["depth"] });

/** Structures drawn in space without being asked flat, by class. */
const IN_SPACE: [string, string][] = [
  ["cocaine, a tropane", "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC"],
  ["tropinone, a tropane with no centre given", "CN1C2CCC1CC(=O)C2"],
  ["scopolamine, a tropane with an epoxide", "CN1[C@@H]2CC(C[C@H]1[C@H]3[C@@H]2O3)OC(=O)[C@H](CO)C4=CC=CC=C4"],
  ["norcocaine, an NH inside a ring of seven", "COC(=O)[C@H]1[C@H](C[C@@H]2CC[C@H]1N2)OC(=O)c1ccccc1"],
  ["epibatidine, an NH across a ring of six", "C1C[C@@H]2[C@H](C[C@H]1N2)c1ccc(Cl)nc1"],
  ["quinine, a quinuclidine", "COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O"],
  ["DABCO", "C1CN2CCN1CC2"],
  ["camphor", "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2"],
  ["borneol", "C[C@@]12CC[C@@H](C1(C)C)C[C@@H]2O"],
  ["alpha-pinene", "CC1=CC[C@H]2C[C@@H]1C2(C)C"],
];
/** And those flat already. */
const FLAT_ALREADY: [string, string][] = [
  ["morphine", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O"],
  ["strychnine", "C1CN2CC3=CCO[C@H]4CC(=O)N5[C@H]6[C@H]4[C@H]3C[C@H]2[C@@]61C7=CC=CC=C75"],
  ["penicillin G", "CC1([C@@H](N2[C@H](S1)[C@@H](C2=O)NC(=O)CC3=CC=CC=C3)C(=O)O)C"],
  ["testosterone", "C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=CC(=O)CC[C@]34C"],
];

describe("every ring system drawn flat because asked", () => {
  for (const [name, smiles] of IN_SPACE)
    it(`${name}: seen in space unasked, flat asked, every centre read from its marks alone`, () => {
      const { input, out } = flat(smiles);
      expect(layout2D(input).solid.some(Boolean)).toBe(true);
      expect(out.notFlat).toBeUndefined();
      expect(out.solid.some(Boolean)).toBe(false);
      expect(misreadCentres(input, marksAlone(out))).toEqual([]);
      expect(turnedDoubleBonds(input, marksAlone(out))).toEqual([]);
    }, 60000);

  for (const [name, smiles] of FLAT_ALREADY)
    it(`${name}: flat already, the same drawing asked and unasked`, () => {
      const { input, out } = flat(smiles);
      expect(out).toEqual(layout2D(input));
      expect(misreadCentres(input, marksAlone(out))).toEqual([]);
    }, 60000);

  it("a sugar's chair is no ring system of two rings: phenyl beta-D-glucopyranoside the same asked and unasked, its chair kept", () => {
    const { input, out } = flat("OC[C@H]1O[C@@H](Oc2ccccc2)[C@H](O)[C@@H](O)[C@@H]1O");
    expect(out).toEqual(layout2D(input));
    expect(out.solid.filter(Boolean).length).toBeGreaterThan(0);
  }, 60000);

  it("is asked of that drawing alone: the one unasked is the same after it as before", () => {
    const input = fromSmiles("CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2");
    const before = layout2D(input);
    layout2D({ ...input, ringsFlat: true });
    expect(layout2D(input)).toEqual(before);
    forgetLaidOut();
    expect(layout2D(input)).toEqual(before);
  }, 60000);

  for (const [name, smiles] of IN_SPACE)
    it(`${name}: the same drawing with its atoms in any order`, () => {
      const { input, out } = flat(smiles);
      for (const seed of SHUFFLE_SEEDS.slice(0, 3)) {
        const other: LayoutInput = shuffled(input, seed);
        expect(asSeen(other, layout2D({ ...other, ringsFlat: true }))).toEqual(asSeen(input, out));
      }
    }, 120000);
});

describe("a structure with no flat drawing that reads says why", () => {
  const refused: [string, string, NotFlat][] = [
    ["adamantane", "C1C2CC3CC1CC(C2)C3", "crossed"],
    ["cubane", "C12C3C4C1C5C2C3C45", "crossed"],
    ["twistane", "C1CC2CC3CC1CC2C3", "crossed"],
    // (by what is drawn, not by whether it has a centre: one outside the cage changes nothing)
    ["1-(1-adamantyl)ethanol, one hand", "C[C@H](O)C12CC3CC(CC(C3)C1)C2", "crossed"],
    // (no room inside the ring for its N's methyl and the letters of its NH+)
    ["cocaine protonated", "C[NH+]1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC", "covered"],
    // (no two of its ring bonds need cross; its groups fall across its rings)
    ["tetrodotoxin", "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O", "covered"],
  ];
  for (const [name, smiles, why] of refused)
    it(`${name}: ${why}`, () => {
      const { input, out } = flat(smiles);
      expect(out.notFlat).toBe(why);
      expect(layout2D(input).notFlat).toBeUndefined();
    }, 120000);
});
