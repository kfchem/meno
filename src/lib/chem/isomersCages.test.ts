/**
 * Beside isomers.test.ts (its `count` style): a ring system of two cages, counted cage by cage, and the centres side by side that
 * the small rings through their bond hold one way round to each other (`bondTies`) - each count worked out by hand in the comments,
 * from the rings alone. The structures are real molecules as the layout's held-out set writes them; a centre is turned by its
 * chirality mark in the SMILES, counted from the left.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import type { IdentityInput } from "./identity";
import { isomersOf, NOT_COUNTED_TIED } from "./isomers";

const answer = (smiles: string): number | string => {
  const r = isomersOf(smilesInput(smiles) as unknown as IdentityInput);
  if ("tooMany" in r) return `tooMany ${r.tooMany}`;
  if ("notCounted" in r) return r.notCounted;
  return r.isomers.length;
};
/** `smiles` with its chirality marks `ks` (counted from 0) turned over. */
const turned = (smiles: string, ...ks: number[]) => {
  let i = -1;
  return smiles.replace(/@@?/g, (m) => (ks.includes(++i) ? (m === "@" ? "@@" : "@") : m));
};
const open = (smiles: string) => smiles.replace(/@/g, "");

// (its marks in order: C4 C3 C1 C11 C5 C6 C7 C17 C8 C9 C10 C13 C14 C16 C15, numbered as the alkaloids' skeleton is)
const ACONITINE =
  "CCN1C[C@@]2([C@@H](C[C@@H]([C@@]34[C@@H]2[C@H]([C@@H]([C@H]31)[C@@]5([C@@H]6[C@H]4C[C@@]([C@@H]6OC(=O)C7=CC=CC=C7)([C@H]([C@@H]5O)OC)O)OC(=O)C)OC)OC)O)COC";
// (C20, C14, C16, C21)
const IBOGAINE = "CC[C@H]1C[C@@H]2C[C@@H]3[C@H]1N(C2)CCC4=C3NC5=C4C=C(C=C5)OC";
// (C20, C16, C14, C7, C5, C21, C15 - its spiro carbon, C7, the fourth)
const GELSEMINE = "CN1C[C@]2([C@@H]3C[C@@H]4[C@]5([C@H]2[C@H]1[C@H]3CO4)C6=CC=CC=C6NC5=O)C=C";
// (C4, C3, C10, C5, C6, C8, C9, C13)
const GIBBERELLIC_ACID = "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O";

describe("a ring system of two cages, counted cage by cage", () => {
  it("aconitine drawn with no configuration: 256, eight places of two ways and no symmetry", { timeout: 30_000 }, () => {
    // (its fifteen centres. The upper cage - rings A, E, F with B - ties C4 to C11 and C11 to C7 across its bridges, and C5 to C17;
    //  the bond C5-C11 lies in rings A, F and E, which leave only one way of pairing C5's groups with C11's, so the two sets are one:
    //  C4, C5, C7, C11, C17, one place. The lower cage, the C/D bicyclo[3.2.1], ties C9 to C13; C8 and C10 sit beside its bridgehead
    //  C9, and the seven-ring C8-C9-C10-C12-C13-C16-C15 with rings B, C and D holds both to it: C8, C9, C10, C13, one place. The two
    //  cages share no ring of three common atoms - only ring B, fused on a side - and no bond's rings tie C7 to C8 or C10 to C11: two
    //  places. C1, C3, C6, C14, C15 and C16 each bear a methoxy, a hydroxy, a benzoate or a hydrogen on a ring carbon whose other
    //  ring bonds stay as they are either way: six places. 2^8 = 256, each way a different compound)
    expect(answer(open(ACONITINE))).toBe(256);
  });

  it("aconitine as given is one; turned at a free centre (C1, C3, C6, C14, C15, C16), another compound, one", () => {
    expect(answer(ACONITINE)).toBe(1);
    for (const k of [1, 2, 5, 12, 13, 14]) expect(answer(turned(ACONITINE, k)), `mark ${k}`).toBe(1);
  });

  it("aconitine turned at any centre of either cage alone, or its C5 and C17 together, is a form the cages cannot take: no count, said", () => {
    // (C4, C11, C5, C7, C17, C8, C9, C10, C13 each alone: a bridge in,out, or a small ring through a bond that could not close)
    for (const k of [0, 3, 4, 6, 7, 8, 9, 10, 11]) expect(answer(turned(ACONITINE, k)), `mark ${k}`).toBe(NOT_COUNTED_TIED);
    // (the C5-C17 bridge turned as a whole, its own bridgeheads still out,out: the bond C5-C11 would need ring A, F or E to set the
    //  two atoms beside it across from each other, which no ring of five or six atoms can)
    expect(answer(turned(ACONITINE, 4, 7))).toBe(NOT_COUNTED_TIED);
    // (and the C4-C11-C7 set turned as a whole, against C5 and C17, the same)
    expect(answer(turned(ACONITINE, 0, 3, 6))).toBe(NOT_COUNTED_TIED);
  });

  it("gibberellic acid drawn with no configuration: 64, its two cages a place each and four free centres", () => {
    // (eight centres. The lactone across ring A makes a bicyclo[3.2.1]: C4 and C10 tied, one place. Rings C and D, another: C8 and
    //  C13 tied, one place. The five-ring B joins the two on a side; the rings through C5-C10 and C8-C9 leave pairings of both kinds,
    //  so C5 and C9 are free, as are C3 and C6: four places. 2^6 = 64)
    expect(answer(open(GIBBERELLIC_ACID))).toBe(64);
    expect(answer(GIBBERELLIC_ACID)).toBe(1);
  });
});

describe("centres side by side held one way round by the small rings through their bond", () => {
  it("ibogaine: four, its C16 held to its bridgehead C21 by the seven-ring through N; turned there, no count, said", () => {
    // (C14 and C21 tied across the isoquinuclidine. Along C16-C21, the indole carbon on C16 cannot stand across from N4, or the
    //  seven-ring through both could not close, and the two six-rings of the bicycle rule out two more pairings: one way left, C16
    //  tied to C21. C20, the ethyl's carbon, is free: ibogaine and its 20-epimer, each with its mirror image, 2^2 = 4)
    expect(answer(open(IBOGAINE))).toBe(4);
    expect(answer(IBOGAINE)).toBe(1);
    expect(answer(turned(IBOGAINE, 0))).toBe(1);
    expect(answer(turned(IBOGAINE, 2))).toBe(NOT_COUNTED_TIED);
  });

  it("gelsemine: four, its cage of six centres one place and its spiro carbon C7 free (the oxindole either way round)", () => {
    // (ties across its bridges make two sets, C20-C21 and C14-C5-C15-C16; the bond C20-C15 lies in a five-ring and two six-rings
    //  that leave one pairing, so the six are one place. At C7 the rings through C7-C6 leave both kinds: the oxindole's aryl and
    //  carbonyl may change places. 2^2 = 4)
    expect(answer(open(GELSEMINE))).toBe(4);
    expect(answer(GELSEMINE)).toBe(1);
    expect(answer(turned(GELSEMINE, 3))).toBe(1);
    for (const k of [0, 1, 2, 4, 5, 6]) expect(answer(turned(GELSEMINE, k)), `mark ${k}`).toBe(NOT_COUNTED_TIED);
  });

  it("leaves a bond whose rings rule out less free: norbornane-2,3-diol's exo and endo hydroxy groups, cis- and trans-decalin", () => {
    // (C2-C3 of norbornane lies in its five-ring and its six-ring, which rule out the same pairing - C1 across from C4 - so pairings
    //  of both kinds are left: exo,exo and endo,endo, each its own mirror image, and exo,endo with its mirror image: four)
    expect(answer("OC1C2CCC(C2)C1O")).toBe(4);
    // (a ring-fusion bond lies in two rings, which leave both kinds as well)
    expect(answer("C1CC[C@H]2CCCC[C@@H]2C1")).toBe(1);
    expect(answer("C1CC[C@H]2CCCC[C@H]2C1")).toBe(1);
  });
});
