import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { layout2D, type Layout2D } from "./engine";
import { perceive, type LayoutInput } from "./perceive";
import { misreadCentres } from "./readBack";
import { smilesInput } from "./smilesInput";
import { fromSmiles } from "./testdata/fromSmiles";

// How few of its stereocentres' own H's a drawing draws, as *Clean up with options*, *Hydrogens* asks (perceive
// `LayoutInput.stereoHydrogens`; docs/LAYOUT-2D.md, *Fewer H's, or none*): Auto, the rules as ever; Fewer, an H only at a ring atom
// whose every bond is in a ring, every other centre on a bond out of its rings or on its chain where one reads surely; None, no H, a
// centre whose every bond is in a ring wedged on a ring bond - an H only where nothing else states the centre. Every drawing reads back
// as given under each. Known answers, measured.

const root = fileURLToPath(new URL("../../../", import.meta.url));
const bench = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const benchInput = (name: string) => fromSmiles(bench.find((m) => m.name === name)!.smiles!);

type Level = "auto" | "fewer" | "none";
const laid = (input: LayoutInput, level: Level) => {
  const asked: LayoutInput = level === "auto" ? input : { ...input, stereoHydrogens: level };
  return { asked, out: layout2D(asked) };
};

/** The centres an H is drawn on, in order. */
const hydrogensOn = (out: Layout2D) => out.hydrogens.map((h) => h.on).sort((p, q) => p - q);

/** Whether every bond of `c` is in a ring. */
const allInRings = (input: LayoutInput, c: number) => {
  const mol = perceive(input);
  return mol.neighbours[c].every((n) => mol.ringsOf[c].some((r) => mol.rings[r].includes(n)));
};

/** Each wedge at a centre whose every bond is in a ring: on a ring bond, its wide end an atom of how many rings. */
function fusionWedges(input: LayoutInput, out: Layout2D): { from: number; ringBond: boolean; ringsAtEnd: number }[] {
  const mol = perceive(input);
  return out.wedges
    .filter((w) => allInRings(input, w.from))
    .map((w) => ({ from: w.from, ringBond: w.to >= 0 && mol.ringsOf[w.from].some((r) => mol.rings[r].includes(w.to)), ringsAtEnd: w.to < 0 ? 0 : mol.ringsOf[w.to].length }));
}

describe("Hydrogens: Auto, Fewer, None", () => {
  it("testosterone: Auto and Fewer draw the three ring-fusion H's, C17 wedged on its OH; None draws none, each fusion centre wedged on a bond of one ring; all read back", () => {
    const input = smilesInput("C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=CC(=O)CC[C@]34C");
    // (atoms 4, 5 and 6 are C9, C8 and C14 - every bond in a ring; 9 is C17, 10 its O)
    for (const level of ["auto", "fewer"] as const) {
      const { asked, out } = laid(input, level);
      expect(hydrogensOn(out), level).toEqual([4, 5, 6]);
      expect(out.wedges.filter((w) => w.from === 9).map((w) => w.to), level).toEqual([10]);
      expect(misreadCentres(asked, out), level).toEqual([]);
    }
    const { asked, out } = laid(input, "none");
    expect(out.hydrogens).toEqual([]);
    expect(out.wedges.some((w) => w.to === -1)).toBe(false);
    expect(fusionWedges(input, out)).toEqual([
      { from: 5, ringBond: true, ringsAtEnd: 1 },
      { from: 4, ringBond: true, ringsAtEnd: 1 },
      { from: 6, ringBond: true, ringsAtEnd: 1 },
    ]);
    expect(out.wedges.filter((w) => w.from === 9).map((w) => w.to)).toEqual([10]);
    expect(misreadCentres(asked, out)).toEqual([]);
  });

  it("cis- and trans-decalin: Auto and Fewer draw both fusion H's; None none, each fusion centre wedged on a bond of one ring; all read back", () => {
    // (cis, then trans: measured, Auto draws the first's two H's both hashed, the second's one hashed and one wedged)
    for (const smiles of ["C1CC[C@H]2CCCC[C@H]2C1", "C1CC[C@H]2CCCC[C@@H]2C1"]) {
      const input = smilesInput(smiles);
      for (const level of ["auto", "fewer"] as const) {
        const { asked, out } = laid(input, level);
        expect(hydrogensOn(out), `${smiles} ${level}`).toEqual([3, 8]);
        expect(misreadCentres(asked, out), `${smiles} ${level}`).toEqual([]);
      }
      const { asked, out } = laid(input, "none");
      expect(out.hydrogens, smiles).toEqual([]);
      expect(fusionWedges(input, out), smiles).toEqual([
        { from: 3, ringBond: true, ringsAtEnd: 1 },
        { from: 8, ringBond: true, ringsAtEnd: 1 },
      ]);
      expect(misreadCentres(asked, out), smiles).toEqual([]);
    }
  });

  it("menthol: no H under any of the three, each centre wedged on its group, the drawing the same", () => {
    const input = smilesInput("C[C@@H]1CC[C@H]([C@@H](C1)O)C(C)C");
    const drawn = (["auto", "fewer", "none"] as const).map((level) => {
      const { asked, out } = laid(input, level);
      expect(out.hydrogens, level).toEqual([]);
      expect(misreadCentres(asked, out), level).toEqual([]);
      return JSON.stringify([out.x, out.y, out.wedges]);
    });
    expect(new Set(drawn).size).toBe(1);
  });

  it("L-proline and kainic acid: the H Auto draws at a ring atom with a bond out of the ring goes under Fewer and None, the centre wedged on that bond", () => {
    for (const [name, c, on] of [["L-Proline", 2, 5], ["Kainic acid", 6, 12]] as const) {
      const input = benchInput(name);
      expect(hydrogensOn(layout2D(input)), name).toEqual([c]);
      for (const level of ["fewer", "none"] as const) {
        const { asked, out } = laid(input, level);
        expect(out.hydrogens, `${name} ${level}`).toEqual([]);
        expect(out.wedges.filter((w) => w.from === c).map((w) => w.to), `${name} ${level}`).toEqual([on]);
        expect(misreadCentres(asked, out), `${name} ${level}`).toEqual([]);
      }
    }
  });

  it("cocaine: drawn in perspective under all three - its bridgeheads shown by the drawing, no H, no wedge - and read back", () => {
    const input = benchInput("Cocaine");
    for (const level of ["auto", "fewer", "none"] as const) {
      const { asked, out } = laid(input, level);
      expect(out.depth.filter((d) => d != null).length, level).toBe(11);
      expect([out.hydrogens, out.wedges], level).toEqual([[], []]);
      expect(misreadCentres(asked, out), level).toEqual([]);
    }
  });

  it("an H Fewer keeps at a centre with a bond out of its rings - bilobalide's atom 9, two of its bonds left in one line (section 6), its H wedged instead - and None keeps too", () => {
    const input = benchInput("Bilobalide");
    expect(allInRings(input, 9)).toBe(false);
    expect(hydrogensOn(laid(input, "fewer").out)).toEqual([6, 9, 13]);
    expect(hydrogensOn(laid(input, "none").out)).toEqual([9]);
  });

  it("None keeps an H only where nothing else states the centre: sparteine's two bridgeheads, phorbol's one - every other H gone; read back", () => {
    for (const [name, auto, kept] of [["Sparteine", [5, 7, 8, 12], [5, 7]], ["Phorbol", [4, 8, 10], [4]]] as const) {
      const input = benchInput(name);
      expect(hydrogensOn(layout2D(input)), name).toEqual(auto);
      const { asked, out } = laid(input, "none");
      expect(hydrogensOn(out), name).toEqual(kept);
      expect(misreadCentres(asked, out), name).toEqual([]);
    }
  });

  it("every configuration read back as given under Fewer and None: each bench structure whose H's either changes", () => {
    // (measured over the bench and the held-out list, 122 structures with a stereocentre: 0 misread under each level - the one-door
    //  gate reads them all, H1 and H2; here those that change and draw quickly)
    const names = ["Benzylpenicillin", "Cholesterol", "Reserpine", "Yohimbine", "Lysergic acid", "Gibberellic acid", "Cholic acid", "Ecdysterone", "Withaferin A", "Ingenol", "Epothilone B"];
    for (const name of names) {
      const input = benchInput(name);
      const auto = layout2D(input).hydrogens.length;
      const counts = (["fewer", "none"] as const).map((level) => {
        const { asked, out } = laid(input, level);
        expect(misreadCentres(asked, out), `${name} ${level}`).toEqual([]);
        return out.hydrogens.length;
      });
      // (never more H's for fewer asked)
      expect(counts[0], name).toBeLessThanOrEqual(auto);
      expect(counts[1], name).toBeLessThanOrEqual(counts[0]);
    }
  }, 120000);
});
