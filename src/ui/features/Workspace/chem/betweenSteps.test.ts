/** Which step a structure between two arrows is of, by its atoms (chem/betweenSteps), against steps whose balance a chemist knows. */
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import type { Model } from "../store/types";
import { alike, heavyAtoms, shareOf, stepOf, together, type HeavyAtoms } from "./betweenSteps";
import { drawnAt } from "./testdata/reactionStep";

const of = (...smiles: string[]): HeavyAtoms => together(...smiles.map((s) => heavyAtoms(drawnAt(fromSmiles(s), 1, 0, 0))));
const [ESTER, ACID, CHLORIDE, AMIDE] = ["COC(=O)c1ccccc1", "OC(=O)c1ccccc1", "ClC(=O)c1ccccc1", "CCNC(=O)c1ccccc1"];
const [KETONE, ALCOHOL] = ["CC(=O)c1ccccc1", "CC(O)c1ccccc1"];

/** `x`, after `from` -> `main`, with `over` over that arrow; then the next step to `gives`. */
const step = (x: string, s: { from: string[]; over?: string[]; main: string; beside?: string[]; overNext?: string[]; gives: string | null }) =>
  stepOf(of(x), { from: s.from.map((one) => of(one)), over: (s.over ?? []).map((one) => of(one)), main: of(s.main), beside: of(...(s.beside ?? [])), overNext: of(...(s.overNext ?? [])), gives: s.gives === null ? null : of(s.gives) });

describe("heavy atoms", () => {
  it("are counted with no hydrogen, a label's drawn out", () => {
    expect([...of(ESTER)].sort()).toEqual([["C", 8], ["O", 2]]);
    const label = { atoms: [{ id: 1, x: 0, y: 0, r: 1, el: "OMe" }], bonds: [] } as Model;
    expect([...heavyAtoms(label)].sort()).toEqual([["C", 1], ["O", 1]]);
  });
  it("two isomers have the same; a part of a structure's could make so much of another", () => {
    expect(alike(of(ALCOHOL), of("OCCc1ccccc1"))).toBe(true);
    expect(alike(of(ALCOHOL), of(KETONE, "C"))).toBe(false);
    expect(shareOf(of(ACID), of(ESTER))).toBe(1);
    expect(shareOf(of("CO"), of("C"))).toBe(0.5);
  });
});

describe("which step a structure between two is of", () => {
  it("made by the first: methanol from an ester and an amine, hydrogen chloride from an acid chloride, sulfur dioxide from what is over the arrow", () => {
    expect(step("CO", { from: [ESTER, "CCN"], main: AMIDE, gives: "CC#N" })).toBe("made");
    expect(step("Cl", { from: [CHLORIDE, "CCN"], main: AMIDE, gives: null })).toBe("made");
    expect(step("O=S=O", { from: [ACID], over: ["O=S(Cl)Cl"], main: CHLORIDE, gives: KETONE })).toBe("made");
    // (a water of a condensation, though the next step takes one up nowhere)
    expect(step("O", { from: [KETONE, "CCN"], main: "CCN=C(C)c1ccccc1", gives: "CCNC(C)c1ccccc1" })).toBe("made");
  });
  it("the next's: an amine for an acid chloride, though a solvent over the first arrow holds an N", () => {
    expect(step("CCN", { from: [ACID], main: CHLORIDE, gives: AMIDE })).toBe("starts");
    expect(step("CCN", { from: [ACID], over: ["O=S(Cl)Cl", "CN(C)C=O"], main: CHLORIDE, gives: AMIDE })).toBe("starts");
    expect(step("O", { from: [CHLORIDE, "CO"], main: ESTER, gives: ACID })).toBe("starts");
  });
  it("either's: the first could have made it, and the next needs it", () => {
    expect(step("CO", { from: [ESTER, "O"], main: ACID, gives: ESTER })).toBe("either");
    expect(step("O", { from: [ACID, "CO"], main: ESTER, gives: ACID })).toBe("either");
  });
  it("either's: an O that may come from the air or from words; a structure beside one made of atoms that are drawn nowhere", () => {
    expect(step("O", { from: [ALCOHOL], main: KETONE, gives: "C=C(C)c1ccccc1" })).toBe("either");
    expect(step("O=S=O", { from: [ACID], main: CHLORIDE, gives: KETONE })).toBe("either");
    // (the methanol in words, the solvent drawn: the water of the esterification, or for the hydrolysis after it)
    expect(step("O", { from: [ACID], over: ["C1CCOC1"], main: ESTER, gives: ACID })).toBe("either");
    expect(step("O", { from: [CHLORIDE, "CO"], over: ["C1CCOC1"], main: ESTER, gives: ACID })).toBe("starts");
  });
  it("neither's: the first had no atoms for it and the next gives none of it - nor made by the first, where the very same went in", () => {
    expect(step("CCN(CC)CC", { from: [ESTER], main: ACID, gives: "O=Cc1ccccc1" })).toBe("neither");
    expect(step("CCN", { from: [CHLORIDE, "CCN"], main: AMIDE, gives: KETONE })).toBe("neither");
    expect(step("CCN", { from: ["CC(C)CC(=O)O"], over: ["CCN", "CCO"], main: ESTER, gives: ACID })).toBe("neither");
  });
});
