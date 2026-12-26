/** Which step a structure between two arrows is of, by its atoms (chem/betweenSteps), against steps whose balance a chemist knows. */
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import type { Model } from "../store/types";
import { alike, goesOn, shareOf, stepsOf, together, type HeavyAtoms, type Steps } from "../../../../lib/chem/betweenSteps";
import { heavyAtoms } from "./heavyAtoms";
import { drawnAt } from "./testdata/reactionStep";

const of = (...smiles: string[]): HeavyAtoms => together(...smiles.map((s) => heavyAtoms(drawnAt(fromSmiles(s), 1, 0, 0))));
const [ESTER, ACID, CHLORIDE, AMIDE] = ["COC(=O)c1ccccc1", "OC(=O)c1ccccc1", "ClC(=O)c1ccccc1", "CCNC(=O)c1ccccc1"];
const [KETONE, ALCOHOL] = ["CC(=O)c1ccccc1", "CC(O)c1ccccc1"];

describe("heavy atoms", () => {
  it("are counted with no hydrogen, a label's drawn out", () => {
    expect([...of(ESTER)].sort()).toEqual([["C", 8], ["O", 2]]);
    const label = { atoms: [{ id: 1, x: 0, y: 0, r: 1, el: "OMe" }], bonds: [] } as Model;
    expect([...heavyAtoms(label)].sort()).toEqual([["C", 1], ["O", 1]]);
    // (and one written as a formula, that is no group of a structure's)
    const formula = { atoms: [{ id: 1, x: 0, y: 0, r: 1, el: "CO2" }], bonds: [] } as Model;
    expect([...heavyAtoms(formula)].sort()).toEqual([["C", 1], ["O", 2]]);
  });
  it("two isomers have the same; a part of a structure's could make so much of another", () => {
    expect(alike(of(ALCOHOL), of("OCCc1ccccc1"))).toBe(true);
    expect(alike(of(ALCOHOL), of(KETONE, "C"))).toBe(false);
    expect(shareOf(of(ACID), of(ESTER))).toBe(1);
    expect(shareOf(of("CO"), of("C"))).toBe(0.5);
  });
});

/** A step to `main`, from what is drawn before its arrow and `over` it; then the next step to `gives`. */
type Drawn = { from: string[]; unsure?: string[]; over?: string[]; main: string; overNext?: string[]; gives: string | null };
const steps = (s: Drawn): Steps => ({ from: s.from.map((one) => of(one)), unsure: (s.unsure ?? []).map((one) => of(one)), over: (s.over ?? []).map((one) => of(one)), overNext: (s.overNext ?? []).map((one) => of(one)), gives: s.gives === null ? null : of(s.gives) });
/** Which step each of `rest`, drawn beside `main`, is of. */
const read = (rest: string | string[], s: Drawn) => {
  const all = typeof rest === "string" ? [rest] : rest;
  const said = stepsOf(of(s.main), all.map((one) => of(one)), steps(s));
  return typeof rest === "string" ? said[0] : said;
};
const [AMINE, BOC_AMINE, BOC2O] = ["NCc1ccccc1", "CC(C)(C)OC(=O)NCc1ccccc1", "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C"];

describe("which step a structure between two is of: made by the first", () => {
  it("the acid of an acid chloride and an amine, the methanol of an ester, where the next step has no use for it", () => {
    expect(read("Cl", { from: [CHLORIDE, "CCN"], main: AMIDE, gives: "CCNCc1ccccc1" })).toBe("made");
    expect(read("CO", { from: [ESTER, "O"], main: ACID, gives: CHLORIDE, overNext: ["O=S(Cl)Cl"] })).toBe("made");
    expect(read("CO", { from: [ESTER, "CCN"], main: AMIDE, gives: "CCNCc1ccccc1" })).toBe("made");
    expect(read("Cl", { from: [CHLORIDE, "CCN"], main: AMIDE, gives: null })).toBe("made");
  });
  it("what becomes of a reagent over the arrow: sulfur dioxide, a phosphine's oxide, a carbodiimide's urea", () => {
    expect(read("O=S=O", { from: [ACID], over: ["O=S(Cl)Cl"], main: CHLORIDE, gives: AMIDE })).toBe("made");
    expect(read("O=P(c1ccccc1)(c1ccccc1)c1ccccc1", { from: [ALCOHOL, ACID], over: ["c1ccc(cc1)P(c1ccccc1)c1ccccc1"], main: "CC(OC(=O)c1ccccc1)c1ccccc1", gives: ALCOHOL })).toBe("made");
    expect(read("O=C(NC1CCCCC1)NC1CCCCC1", { from: [ACID, "CCN"], over: ["C(=NC1CCCCC1)=NC1CCCCC1"], main: AMIDE, gives: "CCNCc1ccccc1" })).toBe("made");
  });
  it("the salt of a halide exchanged; the water of a condensation, or of an oxidation, that the next step takes up nowhere", () => {
    expect(read("[Na]Cl", { from: ["ClCc1ccccc1", "[Na]I"], main: "ICc1ccccc1", gives: "CNCc1ccccc1" })).toBe("made");
    expect(read("O", { from: [KETONE, "CCN"], main: "CCN=C(C)c1ccccc1", gives: "CCNC(C)c1ccccc1" })).toBe("made");
    expect(read("O", { from: [ALCOHOL], main: KETONE, gives: "C=C(C)c1ccccc1" })).toBe("made");
  });
});

describe("which step a structure between two is of: the next's", () => {
  it("an amine for an acid chloride, though a solvent over the first arrow holds an N", () => {
    expect(read("CCN", { from: [ACID], main: CHLORIDE, gives: AMIDE })).toBe("starts");
    expect(read("CCN", { from: [ACID], over: ["O=S(Cl)Cl", "CN(C)C=O"], main: CHLORIDE, gives: AMIDE })).toBe("starts");
  });
  it("the water or the hydroxide of a hydrolysis, after a step that gives no water", () => {
    expect(read("O", { from: [CHLORIDE, "CO"], main: ESTER, gives: ACID })).toBe("starts");
    expect(read("[Na]O", { from: [ACID, "CO"], main: ESTER, gives: ACID })).toBe("starts");
  });
  it("a silyl chloride after a silyl ether is taken off: its silicon might be the first step's, its chlorine is not", () => {
    const [SILYL_ETHER, SILYL_CHLORIDE] = ["CC(C)(C)[Si](C)(C)OCc1ccccc1", "CC(C)(C)[Si](C)(C)Cl"];
    expect(read(SILYL_CHLORIDE, { from: [SILYL_ETHER, "O"], main: "OCc1ccccc1", gives: SILYL_ETHER })).toBe("starts");
  });
  it("the acid that takes a Boc off, after the step that put it on, and the acid of the coupling after that", () => {
    expect(read("Cl", { from: [AMINE, BOC2O], main: BOC_AMINE, gives: AMINE })).toBe("starts");
    expect(read(ACID, { from: [BOC_AMINE, "Cl"], main: AMINE, gives: "O=C(NCc1ccccc1)c1ccccc1" })).toBe("starts");
  });
  it("a base with no atom of what the first step had left over", () => {
    expect(read("CCN(CC)CC", { from: [ESTER], main: ACID, gives: "O=Cc1ccccc1" })).toBe("starts");
  });
  it("a hydride, a base, an organometallic, whose atoms the product does not show", () => {
    for (const one of ["[Na][BH4]", "[Na]O", "[K]OC(C)(C)C", "C[Mg]Br", "[Li]CCCC"]) expect(read(one, { from: ["O=Cc1ccccc1"], main: KETONE, gives: ALCOHOL }), one).toBe("starts");
  });
});

describe("which step a structure between two is of: either's, to be said", () => {
  it("the first could have made it, and the next needs it, or might take a group off with it", () => {
    expect(read("CO", { from: [ESTER, "O"], main: ACID, gives: ESTER })).toBe("either");
    expect(read("O", { from: [ACID, "CO"], main: ESTER, gives: ACID })).toBe("either");
    expect(read("Cl", { from: [CHLORIDE, "CCN"], main: AMIDE, gives: ACID })).toBe("either");
    // (glycine's Boc amide, the HCl of its making or for its taking off)
    expect(read("Cl", { from: ["ClC(=O)CNC(=O)OC(C)(C)C", AMINE], main: "O=C(NCc1ccccc1)CNC(=O)OC(C)(C)C", gives: "O=C(NCc1ccccc1)CN" })).toBe("either");
  });
  it("a structure beside one made of atoms that are drawn nowhere", () => {
    expect(read("O=S=O", { from: [ACID], main: CHLORIDE, gives: KETONE })).toBe("either");
    // (the methanol in words, the solvent drawn: the water of the esterification, or for the hydrolysis after it)
    expect(read("O", { from: [ACID], over: ["C1CCOC1"], main: ESTER, gives: ACID })).toBe("either");
    // (and one over the arrow with an O to lose)
    expect(read("O", { from: [CHLORIDE, "CO"], over: ["C1CCOC1"], main: ESTER, gives: ACID })).toBe("either");
  });
  it("two the same, one made and one put in", () => {
    expect(read(["O", "O"], { from: [ACID, "CO"], main: ESTER, gives: ACID })).toEqual(["either", "either"]);
  });
  it("one that the step made only if what is in doubt went into it", () => {
    // (the water of the step before, or this one's own)
    expect(read("CO", { from: [ESTER], unsure: ["O"], main: ACID, gives: ESTER })).toBe("either");
  });
});

it("neither's: the first had no atoms for it but in the very same that went in, and the next gives none of it", () => {
  expect(read("CCN", { from: ["CC(C)CC(=O)O"], over: ["CCN", "CCO"], main: ESTER, gives: ACID })).toBe("neither");
});

describe("which of the structures between two steps goes on", () => {
  const on = (between: string[], s: Omit<Drawn, "main">) => goesOn(between.map((one) => of(one)), steps({ ...s, main: "" }));
  it("the first drawn, as a rule", () => {
    expect(on([AMIDE, "Cl"], { from: [CHLORIDE, "CCN"], gives: "CCNCc1ccccc1" })).toEqual({ at: 0, doubt: false });
    expect(on([CHLORIDE, "CCN"], { from: [ACID], gives: AMIDE })).toEqual({ at: 0, doubt: false });
  });
  it("the other, where a by-product is drawn first and the two are all that the step gives", () => {
    expect(on(["Cl", AMIDE], { from: [CHLORIDE, "CCN"], gives: "CCNCc1ccccc1" })).toEqual({ at: 1, doubt: false });
  });
  it("the other, where what the next step takes in is drawn first and has an atom that went in nowhere", () => {
    expect(on(["CCN", CHLORIDE], { from: [ACID], gives: AMIDE }).at).toBe(1);
  });
  it("the other, in doubt, where a small one is drawn first whose atoms are in anything and the other's are most of what stood in the row", () => {
    // (the methanol of an esterification written before the acid that takes it)
    expect(on(["CO", ACID], { from: [ALCOHOL], gives: ESTER })).toEqual({ at: 1, doubt: true });
    // (the carbon monoxide that a phenol's triflate takes up, half the triflate's atoms being the anhydride's, in words)
    expect(on(["[C-]#[O+]", "O=S(=O)(Oc1ccccc1)C(F)(F)F"], { from: ["Oc1ccccc1"], gives: ESTER })).toEqual({ at: 1, doubt: true });
    // (not what became of a reagent over the arrow: the phosphine's oxide beside an alkyl bromide)
    expect(on(["BrCCc1ccccc1", "O=P(c1ccccc1)(c1ccccc1)c1ccccc1"], { from: ["OCCc1ccccc1"], over: ["BrC(Br)(Br)Br", "c1ccccc1P(c1ccccc1)c1ccccc1"], gives: "N#CCCc1ccccc1" }).at).toBe(0);
  });
});
